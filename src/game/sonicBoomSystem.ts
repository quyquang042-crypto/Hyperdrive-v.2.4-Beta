import * as THREE from 'three';

export const SONIC_BOOM_MP3_URL =
  '/assets/aistudio/universfield-epic-cinematic-explosion-454857_29004b4e.mp3';

export const DEFAULT_SONIC_BOOM_THRESHOLD_KMH = 1235;
export const DEFAULT_SONIC_BOOM_HYSTERESIS_KMH = 60;

/**
 * Escalating Sonic Boom speed milestones (km/h).
 * Each milestone triggers the Sonic Boom audio & adds a denser stacked air-wave layer (up to 3 simultaneous layers).
 */
export const SONIC_MILESTONES_KMH: readonly number[] = [
  1235,
  10000,
  20000,
  30000,
  60000,
  80000,
  90000,
  100000,
];

export const MAX_SONIC_WAVE_LAYERS = 3;

export interface SonicBoomDetectorState {
  armed: boolean;
  thresholdKmh: number;
  hysteresisKmh: number;
  totalBooms: number;
  lastBoomTimestampMs: number;
}

export function createSonicBoomState(
  thresholdKmh = DEFAULT_SONIC_BOOM_THRESHOLD_KMH,
  hysteresisKmh = DEFAULT_SONIC_BOOM_HYSTERESIS_KMH,
): SonicBoomDetectorState {
  return {
    armed: true,
    thresholdKmh,
    hysteresisKmh: Math.max(15, hysteresisKmh),
    totalBooms: 0,
    lastBoomTimestampMs: 0,
  };
}

/**
 * Hysteresis-guarded Mach 1 Sonic Boom trigger.
 * Fires exactly once when crossing thresholdKmh upward, and only re-arms
 * after speed drops below (thresholdKmh - hysteresisKmh).
 */
export function evaluateSonicBoom(
  state: SonicBoomDetectorState,
  speedKmh: number,
  enabled = true,
  nowMs = Date.now(),
): { triggered: boolean; state: SonicBoomDetectorState } {
  const safeSpeed = Number.isFinite(speedKmh) ? Math.max(0, speedKmh) : 0;
  const rearmFloor = Math.max(0, state.thresholdKmh - state.hysteresisKmh);

  if (!enabled) {
    return {
      triggered: false,
      state: {
        ...state,
        armed: safeSpeed < rearmFloor ? true : state.armed,
      },
    };
  }

  if (state.armed && safeSpeed >= state.thresholdKmh) {
    return {
      triggered: true,
      state: {
        ...state,
        armed: false,
        totalBooms: state.totalBooms + 1,
        lastBoomTimestampMs: nowMs,
      },
    };
  }

  if (!state.armed && safeSpeed < rearmFloor) {
    return {
      triggered: false,
      state: {
        ...state,
        armed: true,
      },
    };
  }

  return { triggered: false, state };
}

export interface SonicMilestoneState {
  armed: boolean[];
  totalBooms: number;
  lastMilestoneKmh: number;
  lastMilestoneTier: number;
  lastBoomTimestampMs: number;
}

export interface SonicMilestoneEvalResult {
  triggered: boolean;
  milestoneKmh: number;
  tier: number;
  approachingMilestoneKmh: number | null;
  approachProgress: number;
  state: SonicMilestoneState;
}

export function createSonicMilestoneState(): SonicMilestoneState {
  return {
    armed: SONIC_MILESTONES_KMH.map(() => true),
    totalBooms: 0,
    lastMilestoneKmh: 0,
    lastMilestoneTier: 0,
    lastBoomTimestampMs: 0,
  };
}

/**
 * Evaluates all Sonic Boom speed milestones with per-milestone hysteresis.
 * Also reports an approaching air barrier progress in [0..1] when speed is in [78%..100%)
 * of the next armed milestone so a distant air wall rushes into the player on crossing.
 */
export function evaluateSonicMilestones(
  state: SonicMilestoneState,
  speedKmh: number,
  enabled = true,
  nowMs = Date.now(),
): SonicMilestoneEvalResult {
  const safeSpeed = Number.isFinite(speedKmh) ? Math.max(0, speedKmh) : 0;
  let triggered = false;
  let milestoneKmh = 0;
  let tier = 0;
  let nextArmed = state.armed;
  let totalBooms = state.totalBooms;
  let lastMilestoneKmh = state.lastMilestoneKmh;
  let lastMilestoneTier = state.lastMilestoneTier;
  let lastBoomTimestampMs = state.lastBoomTimestampMs;

  // Check milestones from highest downward so jumping across multiple tiers fires the strongest crossed milestone once
  for (let i = 0; i < SONIC_MILESTONES_KMH.length; i++) {
    const m = SONIC_MILESTONES_KMH[i];
    const hyst = Math.max(60, m * 0.06);
    const rearmFloor = Math.max(0, m - hyst);

    if (!nextArmed[i] && safeSpeed < rearmFloor) {
      if (nextArmed === state.armed) nextArmed = state.armed.slice();
      nextArmed[i] = true;
    } else if (enabled && nextArmed[i] && safeSpeed >= m) {
      if (nextArmed === state.armed) nextArmed = state.armed.slice();
      nextArmed[i] = false;
      triggered = true;
      milestoneKmh = m;
      tier = i + 1;
    }
  }

  if (triggered) {
    totalBooms += 1;
    lastMilestoneKmh = milestoneKmh;
    lastMilestoneTier = tier;
    lastBoomTimestampMs = nowMs;
  }

  // Compute approaching distant air barrier for milestones above Mach 1 (1,235 km/h)
  let approachingMilestoneKmh: number | null = null;
  let approachProgress = 0;
  if (enabled) {
    for (let i = 0; i < SONIC_MILESTONES_KMH.length; i++) {
      if (!nextArmed[i]) continue;
      const m = SONIC_MILESTONES_KMH[i];
      if (m <= 1235) continue;
      const startKmh = m * 0.78;
      if (safeSpeed >= startKmh && safeSpeed < m) {
        approachingMilestoneKmh = m;
        approachProgress = Math.max(0, Math.min(1, (safeSpeed - startKmh) / Math.max(1, m - startKmh)));
        break;
      }
      if (safeSpeed < startKmh) break;
    }
  }

  const nextState =
    nextArmed === state.armed && !triggered
      ? state
      : {
          armed: nextArmed,
          totalBooms,
          lastMilestoneKmh,
          lastMilestoneTier,
          lastBoomTimestampMs,
        };

  return {
    triggered,
    milestoneKmh,
    tier,
    approachingMilestoneKmh,
    approachProgress,
    state: nextState,
  };
}

interface ShockwaveLayer {
  group: THREE.Group;
  ringOuter: THREE.Mesh;
  ringInner: THREE.Mesh;
  domeShell: THREE.Mesh;
  ringOuterMat: THREE.MeshBasicMaterial;
  ringInnerMat: THREE.MeshBasicMaterial;
  domeMat: THREE.MeshBasicMaterial;
  active: boolean;
  elapsed: number;
  duration: number;
  heading: number;
  density: number;
}

/**
 * Pooled 3D expanding translucent Mach shockwave layers (max 3 stacked simultaneously)
 * plus a distant approaching air barrier wall that rushes toward the player before each milestone.
 * Zero per-frame allocations.
 */
export class SonicBoomShockwaveVisual {
  private layers: ShockwaveLayer[] = [];
  private nextSlot = 0;
  private approachGroup: THREE.Group;
  private approachRingMat: THREE.MeshBasicMaterial;
  private approachConeMat: THREE.MeshBasicMaterial;
  private approachWallMat: THREE.MeshBasicMaterial;
  private disposables: { dispose: () => void }[] = [];

  constructor(scene: THREE.Scene) {
    const ringOuterGeo = new THREE.TorusGeometry(2.2, 0.24, 10, 32);
    const ringInnerGeo = new THREE.RingGeometry(1.5, 2.65, 32);
    // Tip points forward (-Z), wide circular shock fan trails backward (+Z)
    const domeGeo = new THREE.ConeGeometry(3.3, 5.2, 22, 1, true);
    domeGeo.rotateX(-Math.PI / 2);

    this.disposables.push(ringOuterGeo, ringInnerGeo, domeGeo);

    for (let i = 0; i < MAX_SONIC_WAVE_LAYERS; i++) {
      const group = new THREE.Group();
      group.visible = false;

      const ringOuterMat = new THREE.MeshBasicMaterial({
        color: 0xe0f2fe,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const ringOuter = new THREE.Mesh(ringOuterGeo, ringOuterMat);

      const ringInnerMat = new THREE.MeshBasicMaterial({
        color: 0xfef3c7,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const ringInner = new THREE.Mesh(ringInnerGeo, ringInnerMat);

      const domeMat = new THREE.MeshBasicMaterial({
        color: 0xbae6fd,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const domeShell = new THREE.Mesh(domeGeo, domeMat);
      domeShell.position.z = 1.6;

      group.add(ringOuter, ringInner, domeShell);
      scene.add(group);
      this.disposables.push(ringOuterMat, ringInnerMat, domeMat);

      this.layers.push({
        group,
        ringOuter,
        ringInner,
        domeShell,
        ringOuterMat,
        ringInnerMat,
        domeMat,
        active: false,
        elapsed: 0,
        duration: 1.05,
        heading: 0,
        density: 1,
      });
    }

    // Distant approaching compressed air barrier wall ahead of player
    this.approachGroup = new THREE.Group();
    this.approachGroup.visible = false;

    const appRingGeo = new THREE.TorusGeometry(6.2, 0.42, 8, 32);
    this.approachRingMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const appRing = new THREE.Mesh(appRingGeo, this.approachRingMat);

    const appWallGeo = new THREE.RingGeometry(1.8, 7.6, 32);
    this.approachWallMat = new THREE.MeshBasicMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const appWall = new THREE.Mesh(appWallGeo, this.approachWallMat);

    const appConeGeo = new THREE.ConeGeometry(6.5, 11.0, 20, 1, true);
    appConeGeo.rotateX(-Math.PI / 2);
    this.approachConeMat = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const appCone = new THREE.Mesh(appConeGeo, this.approachConeMat);
    appCone.position.z = 5.2;

    this.approachGroup.add(appRing, appWall, appCone);
    scene.add(this.approachGroup);
    this.disposables.push(
      appRingGeo,
      this.approachRingMat,
      appWallGeo,
      this.approachWallMat,
      appConeGeo,
      this.approachConeMat,
    );
  }

  public trigger(x: number, y: number, z: number, heading: number, tier = 1): void {
    const layer = this.layers[this.nextSlot];
    this.nextSlot = (this.nextSlot + 1) % MAX_SONIC_WAVE_LAYERS;

    const clampedTier = Math.max(1, Math.min(SONIC_MILESTONES_KMH.length, tier));
    const density = 1.0 + (clampedTier - 1) * 0.28;

    layer.heading = heading;
    layer.elapsed = 0;
    layer.duration = 0.95 + (clampedTier - 1) * 0.08;
    layer.density = Math.min(2.8, density);
    layer.active = true;
    layer.group.visible = true;
    layer.group.position.set(x, y + 1.05, z);
    layer.group.rotation.set(0, heading, 0);
    layer.group.scale.setScalar(1);

    // Denser tint escalation across high-Mach milestones
    if (clampedTier >= 6) {
      layer.ringOuterMat.color.setHex(0xfef08a);
      layer.ringInnerMat.color.setHex(0xfb923c);
      layer.domeMat.color.setHex(0xfde68a);
    } else if (clampedTier >= 3) {
      layer.ringOuterMat.color.setHex(0xffffff);
      layer.ringInnerMat.color.setHex(0x7dd3fc);
      layer.domeMat.color.setHex(0x38bdf8);
    } else {
      layer.ringOuterMat.color.setHex(0xe0f2fe);
      layer.ringInnerMat.color.setHex(0xfef3c7);
      layer.domeMat.color.setHex(0xbae6fd);
    }
  }

  /**
   * Updates up to 3 stacked shockwave layers and positions the approaching air wall ahead of the player.
   * Returns camera shake amplitude in [0..1] while active.
   */
  public update(
    dt: number,
    followX: number,
    followY: number,
    followZ: number,
    heading = 0,
    approachProgress = 0,
  ): number {
    let shake = 0;

    // 1. Update up to 3 stacked active shockwave layers
    for (let i = 0; i < this.layers.length; i++) {
      const layer = this.layers[i];
      if (!layer.active) continue;
      layer.elapsed += dt;
      if (layer.elapsed >= layer.duration) {
        layer.active = false;
        layer.group.visible = false;
        layer.ringOuterMat.opacity = 0;
        layer.ringInnerMat.opacity = 0;
        layer.domeMat.opacity = 0;
        continue;
      }

      const t = layer.elapsed / layer.duration;
      const eased = 1 - Math.pow(1 - t, 3);
      const expand = (0.85 + eased * (13.5 + layer.density * 3.0)) * (1 + i * 0.08);
      const fade = Math.max(0, 1 - t) * (1 - t * 0.35);
      const denseAlpha = Math.min(1.0, 0.72 + (layer.density - 1) * 0.22);

      // Anchor slightly behind vehicle so waves expand clearly past camera (offset per layer for clear stacking)
      const backDist = t * 6.5 + i * 1.4;
      layer.group.position.set(
        followX + Math.sin(layer.heading) * backDist,
        followY + 1.05,
        followZ + Math.cos(layer.heading) * backDist,
      );
      layer.group.rotation.set(0, layer.heading, 0);
      layer.ringOuter.scale.setScalar(expand);
      layer.ringInner.scale.setScalar(expand * 0.92);
      layer.domeShell.scale.set(
        expand * 0.74,
        expand * 0.74,
        1.0 + eased * (2.8 + layer.density * 0.65),
      );

      layer.ringOuterMat.opacity = denseAlpha * fade;
      layer.ringInnerMat.opacity = Math.min(0.85, 0.52 * layer.density) * fade;
      layer.domeMat.opacity = Math.min(0.62, 0.34 * layer.density) * fade;

      const layerShake = Math.max(0, Math.pow(1 - t, 2.5));
      if (layerShake > shake) shake = layerShake;
    }

    // 2. Distant approaching air barrier wall rushing inward ahead along heading (-Z)
    if (approachProgress > 0.01 && approachProgress < 1.0) {
      this.approachGroup.visible = true;
      const fwdX = -Math.sin(heading);
      const fwdZ = -Math.cos(heading);
      // Starts far ahead (195m) and rushes swiftly straight into player as progress -> 1.0
      const distAhead = 195 * Math.pow(1 - approachProgress, 1.35) + 4.5;
      this.approachGroup.position.set(
        followX + fwdX * distAhead,
        followY + 1.15,
        followZ + fwdZ * distAhead,
      );
      this.approachGroup.rotation.set(0, heading, 0);
      const wallScale = 2.4 - approachProgress * 1.05;
      this.approachGroup.scale.setScalar(Math.max(0.95, wallScale));
      const vis = Math.min(1, approachProgress * 1.35);
      this.approachRingMat.opacity = 0.24 + vis * 0.64;
      this.approachWallMat.opacity = 0.1 + vis * 0.38;
      this.approachConeMat.opacity = 0.08 + vis * 0.3;
    } else if (this.approachGroup.visible) {
      this.approachGroup.visible = false;
      this.approachRingMat.opacity = 0;
      this.approachWallMat.opacity = 0;
      this.approachConeMat.opacity = 0;
    }

    return shake;
  }

  public getActiveLayerCount(): number {
    let count = 0;
    for (let i = 0; i < this.layers.length; i++) {
      if (this.layers[i].active) count++;
    }
    return count;
  }

  public dispose(): void {
    for (const layer of this.layers) {
      layer.group.parent?.remove(layer.group);
    }
    this.approachGroup.parent?.remove(this.approachGroup);
    for (const d of this.disposables) d.dispose();
  }
}
