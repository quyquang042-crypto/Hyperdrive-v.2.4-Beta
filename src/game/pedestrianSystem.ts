import * as THREE from 'three';
import { MapId, VehicleDynamicState } from './types';
import { getGroundHeight, getMapWindingRoadX } from './worldData';

const MAX_PEDESTRIANS = 44;

const OUTFIT_COLORS = [
  0xef4444, // crimson jacket
  0x3b82f6, // denim blue
  0x10b981, // emerald hoodie
  0xf59e0b, // amber vest
  0xa855f7, // violet tee
  0xe2e8f0, // pearl coat
  0x06b6d4, // cyan windbreaker
  0xf97316, // sunset orange
];

const SKIN_COLORS = [0xf1c27d, 0xe0ac69, 0xc68642, 0x8d5524, 0xffdbac];

interface PedestrianAgent {
  active: boolean;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  baseSpeed: number;
  side: 1 | -1; // strictly on sidewalk side outside road edge
  state: 'walk' | 'idle' | 'avoid' | 'turn';
  stateTimer: number;
  walkPhase: number;
  roadOffset: number;
  turnTargetYaw: number;
  updateAccum: number;
}

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

/**
 * Sidewalk-aware pooled Pedestrian NPC System.
 * - Uses 3 InstancedMeshes (head, torso, legs) -> max 3 draw calls regardless of density!
 * - Strictly places pedestrians on outer sidewalk shoulders (never middle of road).
 * - Distance-tiered updates (full anim < 110m, low-freq 110..260m, recycled > 320m).
 * - Reacts to approaching vehicles by stepping sideways/stopping.
 */
export class PedestrianSystem {
  private group: THREE.Group;
  private headMesh: THREE.InstancedMesh;
  private torsoMesh: THREE.InstancedMesh;
  private legMesh: THREE.InstancedMesh;
  private agents: PedestrianAgent[] = [];
  private activeCount = 0;
  private density = 0.5;
  private enabled = true;
  private currentMapId: MapId = 'horizon_valley';

  constructor(scene: THREE.Scene) {
    this.group = new THREE.Group();
    this.group.name = 'pedestrian_system';

    const headGeo = new THREE.SphereGeometry(0.18, 7, 6);
    const headMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    this.headMesh = new THREE.InstancedMesh(headGeo, headMat, MAX_PEDESTRIANS);
    this.headMesh.frustumCulled = false;

    const torsoGeo = new THREE.BoxGeometry(0.42, 0.62, 0.24);
    const torsoMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    this.torsoMesh = new THREE.InstancedMesh(torsoGeo, torsoMat, MAX_PEDESTRIANS);
    this.torsoMesh.frustumCulled = false;

    const legGeo = new THREE.BoxGeometry(0.32, 0.68, 0.2);
    const legMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });
    this.legMesh = new THREE.InstancedMesh(legGeo, legMat, MAX_PEDESTRIANS);
    this.legMesh.frustumCulled = false;

    for (let i = 0; i < MAX_PEDESTRIANS; i++) {
      this.agents.push({
        active: false,
        x: 0,
        y: -500,
        z: 0,
        yaw: 0,
        speed: 0,
        baseSpeed: 1.2 + Math.random() * 1.1,
        side: i % 2 === 0 ? 1 : -1,
        state: 'walk',
        stateTimer: 1 + Math.random() * 4,
        walkPhase: Math.random() * Math.PI * 2,
        roadOffset: 15.5 + Math.random() * 4.2,
        turnTargetYaw: 0,
        updateAccum: 0,
      });
      this.headMesh.setColorAt(i, _color.setHex(SKIN_COLORS[i % SKIN_COLORS.length]));
      this.torsoMesh.setColorAt(i, _color.setHex(OUTFIT_COLORS[i % OUTFIT_COLORS.length]));
      _dummy.position.set(0, -500, 0);
      _dummy.scale.setScalar(0.001);
      _dummy.updateMatrix();
      this.headMesh.setMatrixAt(i, _dummy.matrix);
      this.torsoMesh.setMatrixAt(i, _dummy.matrix);
      this.legMesh.setMatrixAt(i, _dummy.matrix);
    }
    if (this.headMesh.instanceColor) this.headMesh.instanceColor.needsUpdate = true;
    if (this.torsoMesh.instanceColor) this.torsoMesh.instanceColor.needsUpdate = true;
    this.headMesh.instanceMatrix.needsUpdate = true;
    this.torsoMesh.instanceMatrix.needsUpdate = true;
    this.legMesh.instanceMatrix.needsUpdate = true;

    this.group.add(this.headMesh, this.torsoMesh, this.legMesh);
    scene.add(this.group);
  }

  public setDensity(density: number): void {
    this.density = Math.max(0, Math.min(1, Number.isFinite(density) ? density : 0.5));
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    this.group.visible = enabled && this.density > 0.02;
  }

  public getActiveCount(): number {
    return this.enabled ? this.activeCount : 0;
  }

  private getMapAllowed(): boolean {
    return (
      this.currentMapId !== 'cosmic_frontier' &&
      this.currentMapId !== 'endless_cave' &&
      this.currentMapId !== 'mountain'
    );
  }

  private spawnNear(agent: PedestrianAgent, anchorX: number, anchorZ: number): void {
    const zOff = (Math.random() - 0.5) * 380;
    const z = anchorZ + zOff;
    const roadCenter =
      this.currentMapId === 'horizon_valley' || this.currentMapId === 'desert_frontier'
        ? 0
        : getMapWindingRoadX(z, this.currentMapId);
    const roadEdgeOffset = Math.max(15.2, agent.roadOffset);
    // Keep strictly on left/right sidewalk shoulder — NEVER middle of the road!
    const x = roadCenter + agent.side * roadEdgeOffset;
    const y = getGroundHeight(x, z, this.currentMapId);

    agent.active = true;
    agent.x = x;
    agent.y = y;
    agent.z = z;
    agent.yaw = Math.random() > 0.5 ? 0 : Math.PI;
    agent.state = Math.random() > 0.2 ? 'walk' : 'idle';
    agent.stateTimer = 2 + Math.random() * 6;
    agent.speed = agent.state === 'walk' ? agent.baseSpeed : 0;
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
      if (!a.active) continue;
      const dx = a.x - originX;
      const dz = a.z - originZ;
      const dSq = dx * dx + dz * dz;
      if (dSq > rSq) continue;
      const dist = Math.max(0.25, Math.sqrt(dSq));
      const nx = dx / dist;
      const nz = dz / dist;
      const pushDist = 9 + (1 - dist / Math.max(1, radiusMeters)) * 8;
      a.x += nx * pushDist;
      a.z += nz * pushDist * 0.55;
      a.state = 'avoid';
      a.stateTimer = 3.2;
      a.speed = 0;
      knocked++;
    }
    return knocked;
  }

  public update(
    vehicle: VehicleDynamicState,
    dt: number,
    mapId: MapId,
    spaceActive = false,
  ): void {
    this.currentMapId = mapId;
    const allowed = this.enabled && !spaceActive && this.getMapAllowed() && this.density > 0.02 && vehicle.speedKmh < 2400;
    this.group.visible = allowed;
    if (!allowed) {
      this.activeCount = 0;
      return;
    }

    const desiredCount = Math.round(MAX_PEDESTRIANS * this.density);
    let visibleCount = 0;

    for (let i = 0; i < MAX_PEDESTRIANS; i++) {
      const a = this.agents[i];
      if (i >= desiredCount) {
        if (a.active) {
          a.active = false;
          _dummy.position.set(0, -500, 0);
          _dummy.scale.setScalar(0.001);
          _dummy.updateMatrix();
          this.headMesh.setMatrixAt(i, _dummy.matrix);
          this.torsoMesh.setMatrixAt(i, _dummy.matrix);
          this.legMesh.setMatrixAt(i, _dummy.matrix);
        }
        continue;
      }

      const distSq = (a.x - vehicle.x) ** 2 + (a.z - vehicle.z) ** 2;
      if (!a.active || distSq > 320 * 320) {
        this.spawnNear(a, vehicle.x, vehicle.z);
      }

      // Distance-tiered AI tick rate for high FPS
      a.updateAccum += dt;
      const interval = distSq < 110 * 110 ? 0.0 : distSq < 210 * 210 ? 0.08 : 0.2;
      if (a.updateAccum >= interval) {
        const stepDt = Math.min(0.25, a.updateAccum);
        a.updateAccum = 0;

        // Avoid approaching vehicle if close
        const closeDist = Math.sqrt(distSq);
        if (closeDist < 14 && vehicle.speedKmh > 18) {
          a.state = 'avoid';
          a.stateTimer = 1.4;
          const pushDir = a.side;
          a.x += pushDir * 3.4 * stepDt;
          a.speed = 0.2;
        } else {
          a.stateTimer -= stepDt;
          if (a.stateTimer <= 0) {
            const roll = Math.random();
            if (roll < 0.62) {
              a.state = 'walk';
              a.stateTimer = 3.5 + Math.random() * 6;
            } else if (roll < 0.84) {
              a.state = 'idle';
              a.stateTimer = 1.8 + Math.random() * 3.2;
            } else {
              a.state = 'turn';
              a.turnTargetYaw = a.yaw + Math.PI;
              a.stateTimer = 1.0;
            }
          }

          if (a.state === 'walk') {
            a.speed += (a.baseSpeed - a.speed) * Math.min(1, stepDt * 5);
            a.z += Math.cos(a.yaw) * a.speed * stepDt;
            a.walkPhase += stepDt * (4.2 + a.speed * 2.2);
          } else if (a.state === 'turn') {
            a.yaw += (a.turnTargetYaw - a.yaw) * Math.min(1, stepDt * 5);
            a.speed *= Math.max(0, 1 - stepDt * 6);
          } else {
            a.speed *= Math.max(0, 1 - stepDt * 6);
          }
        }

        // Re-clamp outside road center edge so pedestrian never drifts onto asphalt
        const roadCenter =
          this.currentMapId === 'horizon_valley' || this.currentMapId === 'desert_frontier'
            ? 0
            : getMapWindingRoadX(a.z, this.currentMapId);
        const minEdge = 14.6;
        if (Math.abs(a.x - roadCenter) < minEdge) {
          a.x = roadCenter + a.side * minEdge;
        }
        a.y = getGroundHeight(a.x, a.z, this.currentMapId);
      }

      const bob = a.state === 'walk' ? Math.abs(Math.sin(a.walkPhase)) * 0.06 : 0;
      const tilt = a.state === 'walk' ? Math.sin(a.walkPhase) * 0.05 : 0;

      // Legs
      _dummy.position.set(a.x, a.y + 0.34, a.z);
      _dummy.rotation.set(0, a.yaw, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      this.legMesh.setMatrixAt(i, _dummy.matrix);

      // Torso
      _dummy.position.set(a.x, a.y + 0.99 + bob, a.z);
      _dummy.rotation.set(0, a.yaw, tilt);
      _dummy.updateMatrix();
      this.torsoMesh.setMatrixAt(i, _dummy.matrix);

      // Head
      _dummy.position.set(a.x, a.y + 1.48 + bob, a.z);
      _dummy.rotation.set(0, a.yaw, 0);
      _dummy.updateMatrix();
      this.headMesh.setMatrixAt(i, _dummy.matrix);

      visibleCount++;
    }

    this.activeCount = visibleCount;
    this.headMesh.instanceMatrix.needsUpdate = true;
    this.torsoMesh.instanceMatrix.needsUpdate = true;
    this.legMesh.instanceMatrix.needsUpdate = true;
  }

  public dispose(): void {
    this.headMesh.geometry.dispose();
    (this.headMesh.material as THREE.Material).dispose();
    this.torsoMesh.geometry.dispose();
    (this.torsoMesh.material as THREE.Material).dispose();
    this.legMesh.geometry.dispose();
    (this.legMesh.material as THREE.Material).dispose();
  }
}
