import * as THREE from 'three';
import { DynamicTrafficBody } from './physics';
import { MapId } from './types';
import {
  getGroundHeight,
  getMapWindingRoadX,
  getNearestHighwayLine,
  HIGHWAY_GRID_SPACING,
  queryRoad,
  queryWater,
} from './worldData';

type TrafficKind = 'sedan' | 'coupe' | 'truck' | 'bus' | 'supercar';

interface TrafficAgent extends DynamicTrafficBody {
  kind: TrafficKind;
  isSupercar: boolean;
  axis: 'ns' | 'ew';
  laneOffset: number;
  dir: 1 | -1;
  baseSpeedMs: number;
  baseYaw: number;
  color: THREE.Color;
  y: number;
  vy: number;
  lastGroundSampleX: number;
  lastGroundSampleZ: number;
  cachedGroundY: number;
}

const BASE_TRAFFIC_AT_100_PCT = 40;
const MAX_TRAFFIC = 120; // Supports up to 300% density (3.0 * 40 = 120)
export const NPC_SUPERCAR_SPEED_KMH = 500;
export const NPC_SUPERCAR_SPEED_MS = NPC_SUPERCAR_SPEED_KMH / 3.6;

export interface TrafficSpeedTierResult {
  tier: 'normal' | '500' | '1000' | '10000';
  speedKmh: number;
  speedMs: number;
  isSupercar: boolean;
}

/**
 * Exact NPC spawn speed distribution:
 * - 0.1% -> 10,000 km/h (roll < 0.001)
 * - 2.5% -> 1,000 km/h  (0.001 <= roll < 0.026)
 * - 5.0% -> 500 km/h    (0.026 <= roll < 0.076)
 * - 92.4% -> normal traffic (roll >= 0.076)
 */
export function pickTrafficSpeedTier(
  roll: number,
  normalSpeedKmh = 95,
): TrafficSpeedTierResult {
  const r = Math.max(0, Math.min(0.9999999, Number.isFinite(roll) ? roll : 0.5));
  if (r < 0.001) {
    return { tier: '10000', speedKmh: 10000, speedMs: 10000 / 3.6, isSupercar: true };
  }
  if (r < 0.026) {
    return { tier: '1000', speedKmh: 1000, speedMs: 1000 / 3.6, isSupercar: true };
  }
  if (r < 0.076) {
    return { tier: '500', speedKmh: 500, speedMs: 500 / 3.6, isSupercar: true };
  }
  return { tier: 'normal', speedKmh: normalSpeedKmh, speedMs: normalSpeedKmh / 3.6, isSupercar: false };
}
const _mat = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3(1, 1, 1);
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');

function writeNpcYMatrix(
  out: Float32Array,
  idx: number,
  x: number,
  y: number,
  z: number,
  cosY: number,
  sinY: number,
  sx: number,
  sy: number,
  sz: number,
): void {
  const o = idx * 16;
  out[o] = cosY * sx;
  out[o + 1] = 0;
  out[o + 2] = -sinY * sx;
  out[o + 3] = 0;
  out[o + 4] = 0;
  out[o + 5] = sy;
  out[o + 6] = 0;
  out[o + 7] = 0;
  out[o + 8] = sinY * sz;
  out[o + 9] = 0;
  out[o + 10] = cosY * sz;
  out[o + 11] = 0;
  out[o + 12] = x;
  out[o + 13] = y;
  out[o + 14] = z;
  out[o + 15] = 1;
}

const TRAFFIC_COLORS = [
  0xe4e4e7, 0x334155, 0x1d4ed8, 0xb91c1c, 0x0f766e, 0xd97706, 0x52525b, 0xfafaf9, 0x7c3aed,
];

const SUPERCAR_COLORS = [0x00f0ff, 0xf43f5e, 0xf59e0b, 0xa855f7, 0x10b981];

/** Traffic signal phase: returns true when North-South expressways have GREEN light. */
export function isNsGreenLight(elapsedSeconds: number): boolean {
  const cycle = ((elapsedSeconds % 24) + 24) % 24;
  return cycle < 11.5;
}

function buildNpcBodyGeometry(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-2.22, -0.32);
  s.lineTo(-2.14, 0.08);
  s.lineTo(-1.12, 0.24);
  s.lineTo(1.22, 0.26);
  s.lineTo(2.18, 0.28);
  s.lineTo(2.22, -0.30);
  s.lineTo(-2.22, -0.32);
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 1.88,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.04,
    bevelThickness: 0.04,
  });
  geo.rotateY(-Math.PI / 2);
  geo.translate(0.94, 0, 0);
  geo.computeVertexNormals();
  return geo;
}

function buildNpcCabinGeometry(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-1.08, -0.28);
  s.lineTo(-0.46, 0.28);
  s.lineTo(0.68, 0.28);
  s.lineTo(1.28, -0.24);
  s.lineTo(-1.08, -0.28);
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 1.54,
    bevelEnabled: true,
    bevelSegments: 1,
    steps: 1,
    bevelSize: 0.03,
    bevelThickness: 0.03,
  });
  geo.rotateY(-Math.PI / 2);
  geo.translate(0.77, 0, 0);
  geo.computeVertexNormals();
  return geo;
}

export class TrafficSystem {
  private bodyMesh: THREE.InstancedMesh;
  private cabinMesh: THREE.InstancedMesh;
  private wheelMesh: THREE.InstancedMesh;
  private rimMesh: THREE.InstancedMesh;
  private headlightMesh: THREE.InstancedMesh;
  private taillightMesh: THREE.InstancedMesh;
  private agents: TrafficAgent[] = [];
  private activeBodies: DynamicTrafficBody[] = [];
  private elapsed = 0;

  constructor(scene: THREE.Scene) {
    const bodyGeo = buildNpcBodyGeometry();
    const bodyMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    this.bodyMesh = new THREE.InstancedMesh(bodyGeo, bodyMat, MAX_TRAFFIC);
    this.bodyMesh.frustumCulled = false;
    scene.add(this.bodyMesh);

    const cabinGeo = buildNpcCabinGeometry();
    const cabinMat = new THREE.MeshLambertMaterial({ color: 0x0f172a });
    this.cabinMesh = new THREE.InstancedMesh(cabinGeo, cabinMat, MAX_TRAFFIC);
    this.cabinMesh.frustumCulled = false;
    scene.add(this.cabinMesh);

    const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.26, 12);
    wheelGeo.rotateZ(Math.PI / 2);
    const wheelMat = new THREE.MeshLambertMaterial({ color: 0x111827 });
    this.wheelMesh = new THREE.InstancedMesh(wheelGeo, wheelMat, MAX_TRAFFIC * 4);
    this.wheelMesh.frustumCulled = false;
    scene.add(this.wheelMesh);

    const rimGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.28, 10);
    rimGeo.rotateZ(Math.PI / 2);
    const rimMat = new THREE.MeshLambertMaterial({ color: 0xd4d4d8 });
    this.rimMesh = new THREE.InstancedMesh(rimGeo, rimMat, MAX_TRAFFIC * 4);
    this.rimMesh.frustumCulled = false;
    scene.add(this.rimMesh);

    const lightGeo = new THREE.BoxGeometry(1.64, 0.12, 0.10);
    const lightMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    this.headlightMesh = new THREE.InstancedMesh(lightGeo, lightMat, MAX_TRAFFIC);
    this.headlightMesh.frustumCulled = false;
    scene.add(this.headlightMesh);

    const tailGeo = new THREE.BoxGeometry(1.66, 0.11, 0.10);
    const tailMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    this.taillightMesh = new THREE.InstancedMesh(tailGeo, tailMat, MAX_TRAFFIC);
    this.taillightMesh.frustumCulled = false;
    scene.add(this.taillightMesh);

    // Seed NPC fleet using exact stratified distribution (5.0% 500km/h, 2.5% 1,000km/h, plus 0.1% 10,000km/h on respawn)
    for (let i = 0; i < MAX_TRAFFIC; i++) {
      // Exact 6/120 = 5.0% @ 500 km/h, 3/120 = 2.5% @ 1,000 km/h initial distribution
      const initTier =
        i % 40 === 7
          ? pickTrafficSpeedTier(0.01) // 2.5% -> 1,000 km/h
          : i % 20 === 0
            ? pickTrafficSpeedTier(0.05) // 5.0% -> 500 km/h
            : pickTrafficSpeedTier(0.5); // 92.5% normal
      const isSupercar = initTier.isSupercar;
      const kind: TrafficKind = isSupercar
        ? 'supercar'
        : i % 8 === 0
          ? 'bus'
          : i % 5 === 0
            ? 'truck'
            : i % 3 === 0
              ? 'coupe'
              : 'sedan';
      const axis: 'ns' | 'ew' = i % 3 !== 2 ? 'ns' : 'ew';
      const dir: 1 | -1 = i % 2 === 0 ? 1 : -1;
      const laneIdx = isSupercar ? 14.4 : i % 2 === 0 ? 5.2 : 10.6;
      const laneOffset = dir === 1 ? laneIdx : -laneIdx;
      const baseSpeed = isSupercar
        ? initTier.speedMs
        : kind === 'bus'
          ? 18
          : kind === 'truck'
            ? 21
            : kind === 'coupe'
              ? 32 + (i % 4) * 3
              : 25 + (i % 5) * 2.5;
      const posAlong = ((i * 210) % 3600) - 1800;

      const baseYaw =
        axis === 'ns'
          ? dir === 1
            ? Math.PI
            : 0
          : dir === 1
            ? -Math.PI / 2
            : Math.PI / 2;

      const x = axis === 'ns' ? laneOffset : posAlong;
      const z = axis === 'ns' ? posAlong : laneOffset;
      const vx = axis === 'ew' ? dir * baseSpeed : 0;
      const vz = axis === 'ns' ? dir * baseSpeed : 0;

      this.agents.push({
        kind,
        isSupercar,
        axis,
        laneOffset,
        dir,
        x,
        z,
        y: 0,
        vy: 0,
        vx,
        vz,
        yaw: baseYaw,
        baseYaw,
        yawRate: 0,
        mass: isSupercar
          ? 1350
          : kind === 'bus'
            ? 6800
            : kind === 'truck'
              ? 4400
              : kind === 'coupe'
                ? 1420
                : 1550,
        baseSpeedMs: baseSpeed,
        color: new THREE.Color(
          initTier.tier === '10000'
            ? 0xfacc15
            : initTier.tier === '1000'
              ? 0xf43f5e
              : isSupercar
                ? SUPERCAR_COLORS[Math.floor(i / 10) % SUPERCAR_COLORS.length]
                : TRAFFIC_COLORS[i % TRAFFIC_COLORS.length],
        ),
        halfW: kind === 'sedan' || kind === 'coupe' || kind === 'supercar' ? 1.04 : 1.22,
        halfD: kind === 'bus' ? 4.45 : kind === 'truck' ? 3.35 : 2.35,
        hitTimer: 0,
        lastGroundSampleX: 999999,
        lastGroundSampleZ: 999999,
        cachedGroundY: 0.11,
      });

      this.bodyMesh.setColorAt(i, this.agents[i].color);
    }
    if (this.bodyMesh.instanceColor) {
      this.bodyMesh.instanceColor.needsUpdate = true;
    }
  }

  public static computeActiveCount(density: number, mapId: MapId): number {
    const clampedDensity = Math.max(0, Math.min(3.0, Number.isFinite(density) ? density : 0.5));
    const rawCount = Math.round(BASE_TRAFFIC_AT_100_PCT * clampedDensity);
    const isWindingMap =
      mapId === 'tropical_jungle' ||
      mapId === 'alpine_coast' ||
      mapId === 'mountain' ||
      mapId === 'endless_cave' ||
      mapId === 'serpent_canyon' ||
      mapId === 'neon_pass';
    const mapCap =
      mapId === 'mountain'
        ? 24
        : mapId === 'endless_cave'
          ? 28
          : isWindingMap
            ? 45
            : MAX_TRAFFIC;
    return Math.max(0, Math.min(mapCap, rawCount));
  }

  public realignForMap(mapId: MapId, playerX: number, playerZ: number): void {
    const isWindingMap =
      mapId === 'tropical_jungle' ||
      mapId === 'alpine_coast' ||
      mapId === 'mountain' ||
      mapId === 'endless_cave' ||
      mapId === 'serpent_canyon' ||
      mapId === 'neon_pass';
    const nearestNs = getNearestHighwayLine(playerX);
    const nearestEw = getNearestHighwayLine(playerZ);
    for (let i = 0; i < this.agents.length; i++) {
      const a = this.agents[i];
      a.hitTimer = 0;
      a.y = 0;
      a.vy = 0;
      a.yawRate = 0;
      a.lastGroundSampleX = 999999;
      a.lastGroundSampleZ = 999999;
      a.cachedGroundY = 0.11;
      const along = -1400 + ((i * 2800) / Math.max(1, this.agents.length));
      if (isWindingMap) {
        a.z = playerZ + along;
        const laneSpan = mapId === 'mountain' ? 2.6 : mapId === 'endless_cave' ? 3.8 : 4.4;
        const laneW = a.dir === 1 ? laneSpan : -laneSpan;
        const rx = getMapWindingRoadX(a.z, mapId);
        const rxNext = getMapWindingRoadX(a.z + a.dir * 8, mapId);
        const slope = (rxNext - rx) / (a.dir * 8);
        a.x = rx + laneW;
        a.yaw = (a.dir === 1 ? Math.PI : 0) + Math.atan(slope);
        a.vx = -Math.sin(a.yaw) * a.baseSpeedMs;
        a.vz = -Math.cos(a.yaw) * a.baseSpeedMs;
      } else if (a.axis === 'ns') {
        a.x = nearestNs + a.laneOffset;
        a.z = playerZ + along;
        a.yaw = a.baseYaw;
        a.vx = 0;
        a.vz = a.dir * a.baseSpeedMs;
      } else {
        a.x = playerX + along;
        a.z = nearestEw + a.laneOffset;
        a.yaw = a.baseYaw;
        a.vx = a.dir * a.baseSpeedMs;
        a.vz = 0;
      }
    }
  }

  public step(
    playerX: number,
    playerZ: number,
    density: number,
    dt: number,
    mapId: MapId = 'horizon_valley',
  ): DynamicTrafficBody[] {
    this.elapsed += dt;
    const isWindingMap =
      mapId === 'tropical_jungle' ||
      mapId === 'alpine_coast' ||
      mapId === 'mountain' ||
      mapId === 'endless_cave' ||
      mapId === 'serpent_canyon' ||
      mapId === 'neon_pass';
    const activeCount = TrafficSystem.computeActiveCount(density, mapId);

    this.bodyMesh.count = activeCount;
    this.cabinMesh.count = activeCount;
    this.wheelMesh.count = activeCount * 4;
    this.rimMesh.count = activeCount * 4;
    this.headlightMesh.count = activeCount;
    this.taillightMesh.count = activeCount;

    this.activeBodies.length = 0;
    if (activeCount === 0) return this.activeBodies;

    const nearestNsSpine =
      mapId === 'desert_frontier'
        ? Math.abs(playerX - 1200) < Math.abs(playerX)
          ? 1200
          : 0
        : getNearestHighwayLine(playerX);
    const nearestEwSpine = getNearestHighwayLine(playerZ);
    const nsGreen = isNsGreenLight(this.elapsed);

    for (let i = 0; i < activeCount; i++) {
      const a = this.agents[i];
      const effectiveAxis: 'ns' | 'ew' = isWindingMap ? 'ns' : a.axis;

      if (a.hitTimer > 0) {
        a.hitTimer = Math.max(0, a.hitTimer - dt);
        a.x += a.vx * dt;
        a.z += a.vz * dt;
        a.yaw += a.yawRate * dt;

        a.y += a.vy * dt;
        a.vy -= 26 * dt;
        if (a.y <= 0) {
          a.y = 0;
          a.vy = Math.abs(a.vy) > 4.2 ? -a.vy * 0.36 : 0;
        }

        const horizDrag = a.y > 0.15 ? 0.45 : 1.35;
        a.vx *= Math.max(0, 1 - horizDrag * dt);
        a.vz *= Math.max(0, 1 - horizDrag * dt);
        a.yawRate *= Math.max(0, 1 - 2.4 * dt);

        if (a.hitTimer <= 0) {
          a.y = 0;
          a.vy = 0;
          a.yaw = a.baseYaw;
          a.yawRate = 0;
        }
      } else {
        a.y = 0;
        a.vy = 0;

        let desiredCross = 0;
        let desiredHeading = a.baseYaw;

        if (isWindingMap) {
          const roadX = getMapWindingRoadX(a.z, mapId);
          const roadXNext = getMapWindingRoadX(a.z + a.dir * 8, mapId);
          const dxSlope = (roadXNext - roadX) / (a.dir * 8);
          const laneSpan = mapId === 'mountain' ? 2.6 : mapId === 'endless_cave' ? 3.8 : 4.4;
          const laneW = a.dir === 1 ? laneSpan : -laneSpan;
          desiredCross = roadX + laneW;
          desiredHeading = (a.dir === 1 ? Math.PI : 0) + Math.atan(dxSlope);
        } else {
          const spineCoord = effectiveAxis === 'ns' ? nearestNsSpine : nearestEwSpine;
          desiredCross = spineCoord + a.laneOffset;
          desiredHeading = a.baseYaw;
        }

        let targetSpeed = a.baseSpeedMs;

        // Traffic light braking at 5 km highway intersections in Horizon Valley
        if (mapId === 'horizon_valley') {
          const isGreen = effectiveAxis === 'ns' ? nsGreen : !nsGreen;
          if (!isGreen) {
            const coord = effectiveAxis === 'ns' ? a.z : a.x;
            const nearestCross = Math.round(coord / HIGHWAY_GRID_SPACING) * HIGHWAY_GRID_SPACING;
            const signedDistToLine = (nearestCross - coord) * a.dir;
            if (signedDistToLine > 24 && signedDistToLine < 78) {
              targetSpeed = signedDistToLine < 36 ? 0 : a.baseSpeedMs * 0.25;
            }
          }
        }

        // Ahead-vehicle spacing check (skip distant off-screen agents > 480m away for O(1) perf at 300% density)
        if (Math.abs(a.x - playerX) < 480 && Math.abs(a.z - playerZ) < 480) {
          for (let j = 0; j < activeCount; j++) {
            if (i === j) continue;
            const b = this.agents[j];
            if (b.hitTimer > 0 || b.dir !== a.dir) continue;
            const otherAxis = isWindingMap ? 'ns' : b.axis;
            if (otherAxis !== effectiveAxis) continue;
            if (Math.abs(b.laneOffset - a.laneOffset) > 2.5) continue;

            const aheadDist =
              effectiveAxis === 'ns' ? (b.z - a.z) * a.dir : (b.x - a.x) * a.dir;
            if (aheadDist > 0 && aheadDist < 28) {
              const bSpd = Math.hypot(b.vx, b.vz);
              targetSpeed = Math.min(targetSpeed, aheadDist < 13 ? 0 : bSpd * 0.9);
            }
          }
        }

        const distToPlayer = Math.hypot(a.x - playerX, a.z - playerZ);
        if (distToPlayer < 22 && Math.hypot(a.vx, a.vz) > 1) {
          targetSpeed = Math.min(targetSpeed, a.baseSpeedMs * 0.65);
        }

        if (isWindingMap) {
          const roadDirX = -Math.sin(desiredHeading);
          const roadDirZ = -Math.cos(desiredHeading);
          const targetVx = roadDirX * targetSpeed + (desiredCross - a.x) * 3.0;
          const targetVz = roadDirZ * targetSpeed;
          a.vx += (targetVx - a.vx) * Math.min(1, 4.0 * dt);
          a.vz += (targetVz - a.vz) * Math.min(1, 4.0 * dt);
          let diffY = desiredHeading - a.yaw;
          while (diffY > Math.PI) diffY -= Math.PI * 2;
          while (diffY < -Math.PI) diffY += Math.PI * 2;
          a.yaw += diffY * Math.min(1, 6.0 * dt);
        } else {
          const targetVx =
            effectiveAxis === 'ew' ? a.dir * targetSpeed : (desiredCross - a.x) * 2.5;
          const targetVz =
            effectiveAxis === 'ns' ? a.dir * targetSpeed : (desiredCross - a.z) * 2.5;
          a.vx += (targetVx - a.vx) * Math.min(1, 3.8 * dt);
          a.vz += (targetVz - a.vz) * Math.min(1, 3.8 * dt);
          a.yaw += (desiredHeading - a.yaw) * Math.min(1, 4.5 * dt);
        }

        a.x += a.vx * dt;
        a.z += a.vz * dt;
      }

      // Recycle seamlessly around player within ±2,000m (gives 500 km/h supercars ample runway)
      const playerAlong = effectiveAxis === 'ns' ? playerZ : playerX;
      const agentAlong = effectiveAxis === 'ns' ? a.z : a.x;
      const diff = agentAlong - playerAlong;
      const spineCoord = effectiveAxis === 'ns' ? nearestNsSpine : nearestEwSpine;

      if (diff > 2000 || diff < -2000 || Math.hypot(a.x - playerX, a.z - playerZ) > 2400) {
        const tier = pickTrafficSpeedTier(Math.random(), 78 + (i % 6) * 8);
        a.isSupercar = tier.isSupercar;
        if (tier.isSupercar) {
          a.kind = 'supercar';
          a.baseSpeedMs = tier.speedMs;
          a.laneOffset = a.dir === 1 ? 14.4 : -14.4;
          a.color.setHex(
            tier.tier === '10000'
              ? 0xfacc15
              : tier.tier === '1000'
                ? 0xf43f5e
                : SUPERCAR_COLORS[i % SUPERCAR_COLORS.length],
          );
          this.bodyMesh.setColorAt(i, a.color);
          if (this.bodyMesh.instanceColor) this.bodyMesh.instanceColor.needsUpdate = true;
        } else {
          a.kind = i % 8 === 0 ? 'bus' : i % 5 === 0 ? 'truck' : i % 3 === 0 ? 'coupe' : 'sedan';
          a.baseSpeedMs =
            a.kind === 'bus' ? 18 : a.kind === 'truck' ? 21 : a.kind === 'coupe' ? 32 + (i % 4) * 3 : 25 + (i % 5) * 2.5;
          a.laneOffset = a.dir === 1 ? (i % 2 === 0 ? 5.2 : 10.6) : -(i % 2 === 0 ? 5.2 : 10.6);
        }

        const wrappedAlong =
          diff > 2000
            ? agentAlong - 4000
            : diff < -2000
              ? agentAlong + 4000
              : playerAlong + (a.dir === 1 ? -1600 : 1600);

        if (isWindingMap) {
          a.z = wrappedAlong;
          const laneSpan = mapId === 'mountain' ? 2.6 : mapId === 'endless_cave' ? 3.8 : 4.4;
          a.x = getMapWindingRoadX(a.z, mapId) + (a.dir === 1 ? laneSpan : -laneSpan);
          a.vx = 0;
          a.vz = a.dir * a.baseSpeedMs;
        } else if (effectiveAxis === 'ns') {
          a.x = spineCoord + a.laneOffset;
          a.z = wrappedAlong;
          a.vx = 0;
          a.vz = a.dir * a.baseSpeedMs;
        } else {
          a.x = wrappedAlong;
          a.z = spineCoord + a.laneOffset;
          a.vx = a.dir * a.baseSpeedMs;
          a.vz = 0;
        }
        a.y = 0;
        a.vy = 0;
        a.yaw = a.baseYaw;
        a.yawRate = 0;
        a.hitTimer = 0;
      }

      if (Math.abs(a.x - playerX) < 160 && Math.abs(a.z - playerZ) < 160) {
        this.activeBodies.push(a);
      }
    }

    return this.activeBodies;
  }

  public summonNpcAtSpeed(
    speedKmh: number,
    playerX: number,
    playerZ: number,
    playerHeading: number,
    density: number,
    mapId: MapId = 'horizon_valley',
  ): boolean {
    const activeCount = Math.max(1, TrafficSystem.computeActiveCount(Math.max(0.25, density), mapId));
    let targetIdx = 0;
    let bestDistSq = -1;
    for (let i = 0; i < Math.min(this.agents.length, activeCount); i++) {
      const ag = this.agents[i];
      const dSq = (ag.x - playerX) ** 2 + (ag.z - playerZ) ** 2;
      if (dSq > bestDistSq) {
        bestDistSq = dSq;
        targetIdx = i;
      }
    }
    const a = this.agents[targetIdx];
    if (!a) return false;

    const clampedKmh = Math.max(10, Math.min(360_000_000, speedKmh));
    const spdMs = clampedKmh / 3.6;
    const isWindingMap =
      mapId === 'tropical_jungle' ||
      mapId === 'alpine_coast' ||
      mapId === 'mountain' ||
      mapId === 'endless_cave' ||
      mapId === 'serpent_canyon' ||
      mapId === 'neon_pass';
    const fwdZ = -Math.cos(playerHeading);
    const dir: 1 | -1 = fwdZ >= 0 ? 1 : -1;

    a.kind = 'supercar';
    a.isSupercar = true;
    a.axis = 'ns';
    a.dir = dir;
    a.laneOffset = dir === 1 ? 8.2 : -8.2;
    a.baseSpeedMs = spdMs;
    a.baseYaw = dir === 1 ? Math.PI : 0;
    a.hitTimer = 0;
    a.y = 0;
    a.vy = 0;
    a.yawRate = 0;
    a.color.setHex(clampedKmh >= 5000 ? 0xfacc15 : 0x00f0ff);
    this.bodyMesh.setColorAt(targetIdx, a.color);
    if (this.bodyMesh.instanceColor) this.bodyMesh.instanceColor.needsUpdate = true;

    const spawnAheadZ = playerZ - dir * Math.min(480, Math.max(120, spdMs * 0.45));
    if (isWindingMap) {
      a.z = spawnAheadZ;
      a.x = getMapWindingRoadX(spawnAheadZ, mapId) + (dir === 1 ? 3.8 : -3.8);
    } else {
      const spine = mapId === 'desert_frontier' ? 0 : getNearestHighwayLine(playerX);
      a.x = spine + a.laneOffset;
      a.z = spawnAheadZ;
    }
    a.yaw = a.baseYaw;
    a.vx = 0;
    a.vz = dir * spdMs;
    return true;
  }

  public applySonicBoomShockwave(
    originX: number,
    originZ: number,
    radiusMeters = 6.0,
  ): number {
    const rSq = radiusMeters * radiusMeters;
    let knocked = 0;
    for (let i = 0; i < this.agents.length; i++) {
      const a = this.agents[i];
      const dx = a.x - originX;
      const dz = a.z - originZ;
      const dSq = dx * dx + dz * dz;
      if (dSq > rSq) continue;
      const dist = Math.max(0.25, Math.sqrt(dSq));
      const nx = dx / dist;
      const nz = dz / dist;
      const strength = 1 - dist / Math.max(1, radiusMeters);
      const launchSpeed = 28 + strength * 36;
      a.vx += nx * launchSpeed;
      a.vz += nz * launchSpeed * 0.65;
      a.vy = Math.max(a.vy ?? 0, 5.5 + strength * 7.5);
      a.yawRate += (nx >= 0 ? 1 : -1) * (4.5 + strength * 5.0);
      a.hitTimer = Math.max(a.hitTimer, 2.8);
      knocked++;
    }
    return knocked;
  }

  public getNearbyTrafficTargets(
    px: number,
    pz: number,
    maxDistSq: number,
    density: number,
    mapId: MapId,
    outFlatXYZ: Float32Array,
    maxCount: number,
    startIdx = 0,
  ): number {
    let written = Math.max(0, startIdx);
    const activeCount = TrafficSystem.computeActiveCount(density, mapId);
    for (let i = 0; i < activeCount && written < maxCount; i++) {
      const a = this.agents[i];
      const dx = a.x - px;
      const dz = a.z - pz;
      const dSq = dx * dx + dz * dz;
      if (dSq > 2.25 && dSq <= maxDistSq) {
        const wOff = written * 3;
        outFlatXYZ[wOff] = a.x;
        outFlatXYZ[wOff + 1] = a.cachedGroundY + Math.max(0, a.y) + 0.9;
        outFlatXYZ[wOff + 2] = a.z;
        written++;
      }
    }
    return written;
  }

  public getNearestTrafficAudioSample(
    listenerX: number,
    listenerZ: number,
    density: number,
    mapId: MapId = 'horizon_valley',
  ): { distM: number; speedMs: number; closingMs: number; isSupercar: boolean } {
    const activeCount = TrafficSystem.computeActiveCount(density, mapId);
    const maxAudioRangeSq = 125 * 125;
    let bestDistSq = maxAudioRangeSq;
    let bestSpeed = 0;
    let bestClosing = 0;
    let bestSupercar = false;
    for (let i = 0; i < activeCount; i++) {
      const a = this.agents[i];
      const dx = a.x - listenerX;
      const dz = a.z - listenerZ;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestSpeed = Math.hypot(a.vx, a.vz);
        const d = Math.sqrt(dSq) || 1;
        bestClosing = -(dx * a.vx + dz * a.vz) / d;
        bestSupercar = a.kind === 'supercar';
      }
    }
    return {
      distM: bestDistSq < maxAudioRangeSq ? Math.sqrt(bestDistSq) : 999,
      speedMs: bestSpeed,
      closingMs: bestClosing,
      isSupercar: bestSupercar,
    };
  }

  private lastSyncedActiveCount = -1;
  private lastSyncPx = 999999;
  private lastSyncPz = 999999;
  private lastSyncMapId: MapId | null = null;

  public setHiddenForSpaceTravel(hidden: boolean): void {
    this.bodyMesh.visible = !hidden;
    this.cabinMesh.visible = !hidden;
    this.wheelMesh.visible = !hidden;
    this.rimMesh.visible = !hidden;
    this.headlightMesh.visible = !hidden;
    this.taillightMesh.visible = !hidden;
    if (hidden) {
      this.bodyMesh.count = 0;
      this.cabinMesh.count = 0;
      this.wheelMesh.count = 0;
      this.rimMesh.count = 0;
      this.headlightMesh.count = 0;
      this.taillightMesh.count = 0;
      this.activeBodies.length = 0;
      this.lastSyncedActiveCount = -1;
    } else {
      this.lastSyncedActiveCount = -1;
      this.lastSyncPx = 999999;
      this.lastSyncPz = 999999;
    }
  }

  public syncMeshes(
    density: number,
    mapId: MapId = 'horizon_valley',
    playerX = 0,
    playerZ = 0,
    envDt = 0.016,
  ): void {
    const isWindingMap =
      mapId === 'tropical_jungle' ||
      mapId === 'alpine_coast' ||
      mapId === 'mountain' ||
      mapId === 'endless_cave';
    const activeCount = TrafficSystem.computeActiveCount(density, mapId);
    if (
      envDt <= 0.0001 &&
      activeCount === this.lastSyncedActiveCount &&
      mapId === this.lastSyncMapId &&
      Math.abs(playerX - this.lastSyncPx) < 1 &&
      Math.abs(playerZ - this.lastSyncPz) < 1
    ) {
      return;
    }
    this.lastSyncedActiveCount = activeCount;
    this.lastSyncPx = playerX;
    this.lastSyncPz = playerZ;
    this.lastSyncMapId = mapId;

    if (activeCount === 0) {
      if (this.bodyMesh.count !== 0) {
        this.bodyMesh.count = 0;
        this.cabinMesh.count = 0;
        this.wheelMesh.count = 0;
        this.rimMesh.count = 0;
        this.headlightMesh.count = 0;
        this.taillightMesh.count = 0;
      }
      return;
    }

    this.bodyMesh.count = activeCount;
    this.cabinMesh.count = activeCount;

    const bodyArr = this.bodyMesh.instanceMatrix.array as Float32Array;
    const cabinArr = this.cabinMesh.instanceMatrix.array as Float32Array;
    const wheelArr = this.wheelMesh.instanceMatrix.array as Float32Array;
    const rimArr = this.rimMesh.instanceMatrix.array as Float32Array;
    const headArr = this.headlightMesh.instanceMatrix.array as Float32Array;
    const tailArr = this.taillightMesh.instanceMatrix.array as Float32Array;

    let nearDetailCount = 0;
    const DETAIL_RANGE_SQ = 240 * 240;

    for (let i = 0; i < activeCount; i++) {
      const a = this.agents[i];
      const wx = a.x;
      const wz = a.z;
      let wy = 0.11 + Math.max(0, a.y);
      if (isWindingMap || a.hitTimer > 0) {
        if (
          a.hitTimer > 0 ||
          Math.abs(wx - a.lastGroundSampleX) >= 2.0 ||
          Math.abs(wz - a.lastGroundSampleZ) >= 2.0
        ) {
          const onWater = mapId === 'desert_frontier' ? false : queryWater(wx, wz, mapId).inWater;
          const rq = queryRoad(wx, wz, mapId);
          const roadOff = rq.onRoad ? 0.12 : 0;
          const groundY = onWater && mapId !== 'mountain' ? 0 : getGroundHeight(wx, wz, mapId);
          a.cachedGroundY = groundY + roadOff;
          a.lastGroundSampleX = wx;
          a.lastGroundSampleZ = wz;
        }
        wy = a.cachedGroundY + Math.max(0, a.y);
      }

      const cosY = Math.cos(a.yaw);
      const sinY = Math.sin(a.yaw);
      const airborne = a.y > 0.12;
      if (airborne) {
        const airPitch = Math.max(-0.45, Math.min(0.45, a.vy * 0.032));
        const airRoll = Math.max(-0.45, Math.min(0.45, a.yawRate * 0.045));
        _euler.set(airPitch, a.yaw, airRoll);
        _quat.setFromEuler(_euler);
      }

      const scaleX =
        a.kind === 'supercar'
          ? 1.08
          : a.kind === 'coupe'
            ? 0.98
            : a.kind === 'sedan'
              ? 1.0
              : 1.22;
      const scaleY =
        a.kind === 'bus'
          ? 2.15
          : a.kind === 'truck'
            ? 1.65
            : a.kind === 'supercar'
              ? 0.78
              : a.kind === 'coupe'
                ? 0.88
                : 1.0;
      const scaleZ =
        a.kind === 'bus'
          ? 2.02
          : a.kind === 'truck'
            ? 1.48
            : a.kind === 'supercar'
              ? 1.06
              : a.kind === 'coupe'
                ? 0.96
                : 1.0;

      if (airborne) {
        _pos.set(wx, wy + 0.68 * scaleY, wz);
        _scale.set(scaleX, scaleY, scaleZ);
        _mat.compose(_pos, _quat, _scale);
        bodyArr.set(_mat.elements, i * 16);
      } else {
        writeNpcYMatrix(bodyArr, i, wx, wy + 0.68 * scaleY, wz, cosY, sinY, scaleX, scaleY, scaleZ);
      }

      const fwdX = -sinY;
      const fwdZ = -cosY;

      let cabX = wx;
      let cabY = wy + 1.22;
      let cabZ = wz;
      let cabSx = 1;
      let cabSy = 1;
      let cabSz = 1;

      if (a.kind === 'bus') {
        cabY = wy + 1.56;
        cabSx = 1.18;
        cabSy = 1.42;
        cabSz = 3.35;
      } else if (a.kind === 'truck') {
        cabX = wx + fwdX * 1.38;
        cabY = wy + 1.46;
        cabZ = wz + fwdZ * 1.38;
        cabSx = 1.15;
        cabSy = 1.36;
        cabSz = 0.92;
      } else if (a.kind === 'supercar') {
        cabX = wx - fwdX * 0.18;
        cabY = wy + 1.02;
        cabZ = wz - fwdZ * 0.18;
        cabSx = 0.96;
        cabSy = 0.72;
        cabSz = 0.9;
      } else if (a.kind === 'coupe') {
        cabX = wx - fwdX * 0.15;
        cabY = wy + 1.12;
        cabZ = wz - fwdZ * 0.15;
        cabSx = 0.92;
        cabSy = 0.82;
        cabSz = 0.85;
      }

      if (airborne) {
        _pos.set(cabX, cabY, cabZ);
        _scale.set(cabSx, cabSy, cabSz);
        _mat.compose(_pos, _quat, _scale);
        cabinArr.set(_mat.elements, i * 16);
      } else {
        writeNpcYMatrix(cabinArr, i, cabX, cabY, cabZ, cosY, sinY, cabSx, cabSy, cabSz);
      }

      const dxP = wx - playerX;
      const dzP = wz - playerZ;
      if (dxP * dxP + dzP * dzP <= DETAIL_RANGE_SQ || airborne) {
        const dIdx = nearDetailCount++;
        if (airborne) {
          _pos.set(wx + fwdX * (2.18 * scaleZ), wy + 0.62, wz + fwdZ * (2.18 * scaleZ));
          _scale.set(scaleX, 1, 1);
          _mat.compose(_pos, _quat, _scale);
          headArr.set(_mat.elements, dIdx * 16);

          _pos.set(wx - fwdX * (2.22 * scaleZ), wy + 0.72, wz - fwdZ * (2.22 * scaleZ));
          _mat.compose(_pos, _quat, _scale);
          tailArr.set(_mat.elements, dIdx * 16);
        } else {
          writeNpcYMatrix(
            headArr,
            dIdx,
            wx + fwdX * (2.18 * scaleZ),
            wy + 0.62,
            wz + fwdZ * (2.18 * scaleZ),
            cosY,
            sinY,
            scaleX,
            1,
            1,
          );
          writeNpcYMatrix(
            tailArr,
            dIdx,
            wx - fwdX * (2.22 * scaleZ),
            wy + 0.72,
            wz - fwdZ * (2.22 * scaleZ),
            cosY,
            sinY,
            scaleX,
            1,
            1,
          );
        }

        // 4 Wheels + Alloy Rims (packed for near NPCs only)
        const rightX = cosY * 0.95 * scaleX;
        const rightZ = -sinY * 0.95 * scaleX;
        const wFwdX = fwdX * 1.45 * scaleZ;
        const wFwdZ = fwdZ * 1.45 * scaleZ;
        const wheelY = wy + 0.36;
        const baseWIdx = dIdx * 4;
        if (airborne) {
          _scale.set(1, 1, 1);
          _pos.set(wx - rightX + wFwdX, wheelY, wz - rightZ + wFwdZ);
          _mat.compose(_pos, _quat, _scale);
          wheelArr.set(_mat.elements, baseWIdx * 16);
          rimArr.set(_mat.elements, baseWIdx * 16);

          _pos.set(wx + rightX + wFwdX, wheelY, wz + rightZ + wFwdZ);
          _mat.compose(_pos, _quat, _scale);
          wheelArr.set(_mat.elements, (baseWIdx + 1) * 16);
          rimArr.set(_mat.elements, (baseWIdx + 1) * 16);

          _pos.set(wx - rightX - wFwdX, wheelY, wz - rightZ - wFwdZ);
          _mat.compose(_pos, _quat, _scale);
          wheelArr.set(_mat.elements, (baseWIdx + 2) * 16);
          rimArr.set(_mat.elements, (baseWIdx + 2) * 16);

          _pos.set(wx + rightX - wFwdX, wheelY, wz + rightZ - wFwdZ);
          _mat.compose(_pos, _quat, _scale);
          wheelArr.set(_mat.elements, (baseWIdx + 3) * 16);
          rimArr.set(_mat.elements, (baseWIdx + 3) * 16);
        } else {
          writeNpcYMatrix(wheelArr, baseWIdx, wx - rightX + wFwdX, wheelY, wz - rightZ + wFwdZ, cosY, sinY, 1, 1, 1);
          writeNpcYMatrix(rimArr, baseWIdx, wx - rightX + wFwdX, wheelY, wz - rightZ + wFwdZ, cosY, sinY, 1, 1, 1);
          writeNpcYMatrix(wheelArr, baseWIdx + 1, wx + rightX + wFwdX, wheelY, wz + rightZ + wFwdZ, cosY, sinY, 1, 1, 1);
          writeNpcYMatrix(rimArr, baseWIdx + 1, wx + rightX + wFwdX, wheelY, wz + rightZ + wFwdZ, cosY, sinY, 1, 1, 1);
          writeNpcYMatrix(wheelArr, baseWIdx + 2, wx - rightX - wFwdX, wheelY, wz - rightZ - wFwdZ, cosY, sinY, 1, 1, 1);
          writeNpcYMatrix(rimArr, baseWIdx + 2, wx - rightX - wFwdX, wheelY, wz - rightZ - wFwdZ, cosY, sinY, 1, 1, 1);
          writeNpcYMatrix(wheelArr, baseWIdx + 3, wx + rightX - wFwdX, wheelY, wz + rightZ - wFwdZ, cosY, sinY, 1, 1, 1);
          writeNpcYMatrix(rimArr, baseWIdx + 3, wx + rightX - wFwdX, wheelY, wz + rightZ - wFwdZ, cosY, sinY, 1, 1, 1);
        }
      }
    }

    this.wheelMesh.count = nearDetailCount * 4;
    this.rimMesh.count = nearDetailCount * 4;
    this.headlightMesh.count = nearDetailCount;
    this.taillightMesh.count = nearDetailCount;

    const mainSpan = activeCount * 16;
    this.bodyMesh.instanceMatrix.clearUpdateRanges();
    this.bodyMesh.instanceMatrix.addUpdateRange(0, mainSpan);
    this.bodyMesh.instanceMatrix.needsUpdate = true;

    this.cabinMesh.instanceMatrix.clearUpdateRanges();
    this.cabinMesh.instanceMatrix.addUpdateRange(0, mainSpan);
    this.cabinMesh.instanceMatrix.needsUpdate = true;

    if (nearDetailCount > 0) {
      const wheelSpan = nearDetailCount * 4 * 16;
      const lightSpan = nearDetailCount * 16;
      this.wheelMesh.instanceMatrix.clearUpdateRanges();
      this.wheelMesh.instanceMatrix.addUpdateRange(0, wheelSpan);
      this.wheelMesh.instanceMatrix.needsUpdate = true;

      this.rimMesh.instanceMatrix.clearUpdateRanges();
      this.rimMesh.instanceMatrix.addUpdateRange(0, wheelSpan);
      this.rimMesh.instanceMatrix.needsUpdate = true;

      this.headlightMesh.instanceMatrix.clearUpdateRanges();
      this.headlightMesh.instanceMatrix.addUpdateRange(0, lightSpan);
      this.headlightMesh.instanceMatrix.needsUpdate = true;

      this.taillightMesh.instanceMatrix.clearUpdateRanges();
      this.taillightMesh.instanceMatrix.addUpdateRange(0, lightSpan);
      this.taillightMesh.instanceMatrix.needsUpdate = true;
    }
  }

  public dispose(): void {
    this.bodyMesh.geometry.dispose();
    (this.bodyMesh.material as THREE.Material).dispose();
    this.cabinMesh.geometry.dispose();
    (this.cabinMesh.material as THREE.Material).dispose();
    this.wheelMesh.geometry.dispose();
    (this.wheelMesh.material as THREE.Material).dispose();
    this.rimMesh.geometry.dispose();
    (this.rimMesh.material as THREE.Material).dispose();
    this.headlightMesh.geometry.dispose();
    (this.headlightMesh.material as THREE.Material).dispose();
    this.taillightMesh.geometry.dispose();
    (this.taillightMesh.material as THREE.Material).dispose();
  }
}
