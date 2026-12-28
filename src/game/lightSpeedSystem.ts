import { LightSpeedMode, LightSpeedStage, SpaceDestinationId, SpaceTravelTelemetry, LightSpeedTelemetry } from './types';

export const LIGHT_SPEED_KMS = 300_000;
export const LIGHT_SPEED_KMH = LIGHT_SPEED_KMS * 3600; // 1,080,000,000 km/h
export const DEEP_SPACE_BLACK_HOLE_KM = 100_000_000;
export const DEEP_SPACE_BLACK_HOLE_COORDS_KM: [number, number, number] = [
  0,
  0,
  -DEEP_SPACE_BLACK_HOLE_KM,
];

export const LIGHT_SPEED_STAGE1_SEC = 2.2; // Energy Charging
export const LIGHT_SPEED_STAGE2_SEC = 4.2; // Transformation -> Stage 3 Maximum Speed

export interface SpaceDestinationMeta {
  id: SpaceDestinationId;
  name: string;
  subtitle: string;
  distanceFromEarthKm: number;
  coordsKm: [number, number, number];
  planetRadiusVisual: number;
  accentHex: string;
}

export const SPACE_DESTINATIONS: Record<SpaceDestinationId, SpaceDestinationMeta> = {
  earth: {
    id: 'earth',
    name: 'Earth',
    subtitle: 'Homeworld blue marble, swirling cloud deck & orbital atmosphere',
    distanceFromEarthKm: 0,
    coordsKm: [0, 0, 0],
    planetRadiusVisual: 95,
    accentHex: '#38bdf8',
  },
  moon: {
    id: 'moon',
    name: 'Moon',
    subtitle: 'Lunar cratered sphere — 384,400 km (~1.28s at c)',
    distanceFromEarthKm: 384_400,
    coordsKm: [120_000, 28_000, -364_000],
    planetRadiusVisual: 34,
    accentHex: '#e2e8f0',
  },
  sun: {
    id: 'sun',
    name: 'Sun',
    subtitle: 'Radiant solar photosphere — 149,600,000 km (~8m 19s at c)',
    distanceFromEarthKm: 149_600_000,
    coordsKm: [-22_000_000, 4_500_000, -147_900_000],
    planetRadiusVisual: 190,
    accentHex: '#facc15',
  },
  saturn: {
    id: 'saturn',
    name: 'Saturn',
    subtitle: 'Banded gas giant & crystalline ice rings — 1.28B km',
    distanceFromEarthKm: 1_280_000_000,
    coordsKm: [420_000_000, -35_000_000, -1_208_000_000],
    planetRadiusVisual: 120,
    accentHex: '#fbbf24',
  },
  deep_space: {
    id: 'deep_space',
    name: 'Deep Space',
    subtitle: 'Infinite cosmos exploration · Cosmic Black Hole at 100,000,000 km',
    distanceFromEarthKm: DEEP_SPACE_BLACK_HOLE_KM,
    coordsKm: DEEP_SPACE_BLACK_HOLE_COORDS_KM,
    planetRadiusVisual: 140,
    accentHex: '#a855f7',
  },
};

export const SPACE_DESTINATION_LIST: SpaceDestinationMeta[] = [
  SPACE_DESTINATIONS.earth,
  SPACE_DESTINATIONS.moon,
  SPACE_DESTINATIONS.sun,
  SPACE_DESTINATIONS.saturn,
  SPACE_DESTINATIONS.deep_space,
];

export interface LightSpeedRuntime {
  authorized: boolean;
  active: boolean;
  mode: LightSpeedMode;
  constantTargetKms: number;
  stage: LightSpeedStage;
  elapsedSec: number;
  currentSpeedKms: number;
  distanceTravelledKm: number;
}

export interface SpaceTravelRuntime {
  active: boolean;
  destination: SpaceDestinationId;
  coordsKm: [number, number, number];
  yaw: number;
  pitch: number;
  throttlePct: number; // 0..100 (% of c)
  manualSpeedRatio: number; // -0.45..1.0 (% of c when piloted manually)
  cruiseAssist: boolean;
  arrived: boolean;
  deepSpaceDistanceKm: number;
}

export function createInitialLightSpeedRuntime(authorized = false): LightSpeedRuntime {
  return {
    authorized,
    active: false,
    mode: 'momentum',
    constantTargetKms: LIGHT_SPEED_KMS,
    stage: 'idle',
    elapsedSec: 0,
    currentSpeedKms: 0,
    distanceTravelledKm: 0,
  };
}

export function setLightSpeedMode(
  runtime: LightSpeedRuntime,
  mode: LightSpeedMode,
): LightSpeedRuntime {
  return { ...runtime, mode };
}

export function setLightSpeedConstantTarget(
  runtime: LightSpeedRuntime,
  targetKms: number,
): LightSpeedRuntime {
  const clamped = Math.max(10_000, Math.min(LIGHT_SPEED_KMS, Number.isFinite(targetKms) ? targetKms : LIGHT_SPEED_KMS));
  return { ...runtime, constantTargetKms: clamped };
}

export function createInitialSpaceTravelRuntime(): SpaceTravelRuntime {
  return {
    active: false,
    destination: 'moon',
    coordsKm: [0, 0, -12_000],
    yaw: 0,
    pitch: 0,
    throttlePct: 100,
    manualSpeedRatio: 0,
    cruiseAssist: true,
    arrived: false,
    deepSpaceDistanceKm: 0,
  };
}

export function activateLightSpeed(runtime: LightSpeedRuntime): LightSpeedRuntime {
  if (!runtime.authorized) return runtime;
  if (runtime.active) return runtime;
  return {
    ...runtime,
    active: true,
    stage: 'charging',
    elapsedSec: 0,
    currentSpeedKms: 0,
  };
}

export function deactivateLightSpeed(runtime: LightSpeedRuntime): LightSpeedRuntime {
  return {
    ...runtime,
    active: false,
    stage: 'idle',
    elapsedSec: 0,
    currentSpeedKms: 0,
  };
}

/**
 * Manual Light Speed progression:
 * - Never auto-charges or self-accelerates without driver throttle (`accelerating === true`).
 * - Holding throttle advances Stage 1 (charging) -> Stage 2 (transforming) -> Stage 3 (max_speed 300,000 km/s).
 * - Releasing throttle coasts smoothly toward 0 km/s; braking slows down rapidly.
 */
export function stepLightSpeedRuntime(
  runtime: LightSpeedRuntime,
  dt: number,
  accelerating = false,
  braking = false,
): LightSpeedRuntime {
  if (!runtime.authorized || !runtime.active) {
    return runtime.stage === 'idle' ? runtime : deactivateLightSpeed(runtime);
  }
  const safeDt = Math.max(0, Math.min(0.1, dt));
  let nextElapsed = runtime.elapsedSec;
  let stage: LightSpeedStage =
    nextElapsed < LIGHT_SPEED_STAGE1_SEC
      ? 'charging'
      : nextElapsed < LIGHT_SPEED_STAGE2_SEC
        ? 'transforming'
        : 'max_speed';
  let currentSpeedKms = runtime.currentSpeedKms;

  if (braking) {
    currentSpeedKms = Math.max(0, currentSpeedKms - LIGHT_SPEED_KMS * 0.92 * safeDt);
  } else if (runtime.mode === 'constant') {
    const target = Math.max(10_000, Math.min(LIGHT_SPEED_KMS, runtime.constantTargetKms || LIGHT_SPEED_KMS));
    if (accelerating) {
      nextElapsed = Math.min(LIGHT_SPEED_STAGE2_SEC, runtime.elapsedSec + safeDt);
      stage = nextElapsed < LIGHT_SPEED_STAGE1_SEC ? 'charging' : 'max_speed';
      const rampRate = LIGHT_SPEED_KMS * 2.1 * safeDt;
      if (currentSpeedKms < target) {
        currentSpeedKms = Math.min(target, currentSpeedKms + rampRate);
      } else {
        currentSpeedKms = Math.max(target, currentSpeedKms - rampRate);
      }
    } else if (currentSpeedKms > 5) {
      // Constant Speed Mode cruises smoothly at held target when engaged above threshold, or coasts gently if nearly stopped
      const holdErr = target - currentSpeedKms;
      currentSpeedKms = Math.max(0, Math.min(LIGHT_SPEED_KMS, currentSpeedKms + holdErr * Math.min(1, safeDt * 1.6)));
      stage = 'max_speed';
    } else {
      currentSpeedKms = 0;
    }
  } else if (accelerating) {
    nextElapsed = Math.min(LIGHT_SPEED_STAGE2_SEC, runtime.elapsedSec + safeDt);
    if (nextElapsed < LIGHT_SPEED_STAGE1_SEC) {
      stage = 'charging';
      const t = nextElapsed / LIGHT_SPEED_STAGE1_SEC;
      currentSpeedKms = Math.min(15_000, 120 + t * t * 14_880);
    } else if (nextElapsed < LIGHT_SPEED_STAGE2_SEC) {
      stage = 'transforming';
      const t =
        (nextElapsed - LIGHT_SPEED_STAGE1_SEC) /
        (LIGHT_SPEED_STAGE2_SEC - LIGHT_SPEED_STAGE1_SEC);
      const eased = 1 - Math.pow(1 - t, 3);
      currentSpeedKms = 15_000 + eased * (LIGHT_SPEED_KMS - 15_000);
    } else {
      stage = 'max_speed';
      currentSpeedKms = Math.min(
        LIGHT_SPEED_KMS,
        Math.max(currentSpeedKms, 6_000) + LIGHT_SPEED_KMS * 1.65 * safeDt,
      );
    }
  } else {
    // Idle in Momentum Mode: never auto-charge or force forward motion; coast naturally down to 0
    if (currentSpeedKms <= 5) {
      currentSpeedKms = 0;
    } else {
      const coastDecel = currentSpeedKms * 0.72 * safeDt + 900 * safeDt;
      currentSpeedKms = Math.max(0, currentSpeedKms - coastDecel);
    }
  }

  const nextDistKm = runtime.distanceTravelledKm + currentSpeedKms * safeDt;
  return {
    ...runtime,
    stage,
    elapsedSec: nextElapsed,
    currentSpeedKms,
    distanceTravelledKm: nextDistKm,
  };
}

export interface SpaceManualDriveInputs {
  accelerate?: boolean;
  reverse?: boolean;
  brake?: boolean;
}

export function stepSpaceTravelRuntime(
  space: SpaceTravelRuntime,
  ls: LightSpeedRuntime,
  dt: number,
  steerX = 0,
  pitchY = 0,
  throttleUp = false,
  throttleDown = false,
  manualDrive?: SpaceManualDriveInputs,
): { space: SpaceTravelRuntime; distanceStepKm: number } {
  if (!space.active || !ls.authorized) {
    return { space, distanceStepKm: 0 };
  }
  const safeDt = Math.max(0, Math.min(0.1, dt));
  let throttlePct = space.throttlePct;
  if (throttleUp) throttlePct = Math.min(100, throttlePct + 45 * safeDt);
  if (throttleDown) throttlePct = Math.max(1, throttlePct - 45 * safeDt);

  const isDeepSpace = space.destination === 'deep_space';
  const dest = SPACE_DESTINATIONS[space.destination] ?? SPACE_DESTINATIONS.moon;
  const target = dest.coordsKm;
  let [px, py, pz] = space.coordsKm;
  let yaw = space.yaw - steerX * 1.45 * safeDt;
  let pitch = Math.max(-1.25, Math.min(1.25, space.pitch + pitchY * 1.15 * safeDt));

  const dx = target[0] - px;
  const dy = target[1] - py;
  const dz = target[2] - pz;
  const distToDest = Math.hypot(dx, dy, dz);

  // In Deep Space, player steering always takes precedence over cruise assist for free 360 exploration
  const manualSteering = Math.abs(steerX) > 0.02 || Math.abs(pitchY) > 0.02;
  if (space.cruiseAssist && !isDeepSpace && distToDest > 1200) {
    const desiredYaw = Math.atan2(-dx, -dz);
    let yawErr = desiredYaw - yaw;
    while (yawErr > Math.PI) yawErr -= Math.PI * 2;
    while (yawErr < -Math.PI) yawErr += Math.PI * 2;
    yaw += yawErr * Math.min(1, 3.8 * safeDt);

    const horizDist = Math.hypot(dx, dz);
    const desiredPitch = Math.atan2(dy, Math.max(1, horizDist));
    pitch += (desiredPitch - pitch) * Math.min(1, 3.8 * safeDt);
  } else if (space.cruiseAssist && isDeepSpace && !manualSteering && distToDest > 1200 && pz > target[2]) {
    // Gentle alignment toward 100M km Cosmic Black Hole only if cruiseAssist is enabled and not past it
    const desiredYaw = Math.atan2(-dx, -dz);
    let yawErr = desiredYaw - yaw;
    while (yawErr > Math.PI) yawErr -= Math.PI * 2;
    while (yawErr < -Math.PI) yawErr += Math.PI * 2;
    yaw += yawErr * Math.min(1, 2.2 * safeDt);
  }

  let manualSpeedRatio = space.manualSpeedRatio ?? 0;
  const maxRatio = throttlePct / 100;
  if (!space.cruiseAssist && manualDrive) {
    if (manualDrive.brake) {
      manualSpeedRatio += (0 - manualSpeedRatio) * Math.min(1, 3.2 * safeDt);
    } else if (manualDrive.reverse) {
      manualSpeedRatio += (-0.45 * maxRatio - manualSpeedRatio) * Math.min(1, 2.2 * safeDt);
    } else if (manualDrive.accelerate) {
      manualSpeedRatio += (maxRatio - manualSpeedRatio) * Math.min(1, 2.2 * safeDt);
    } else {
      manualSpeedRatio += (0 - manualSpeedRatio) * Math.min(1, 0.55 * safeDt);
    }
    if (Math.abs(manualSpeedRatio) < 0.002 && !manualDrive.accelerate && !manualDrive.reverse) {
      manualSpeedRatio = 0;
    }
  } else {
    manualSpeedRatio = maxRatio;
  }

  const speedKms = LIGHT_SPEED_KMS * manualSpeedRatio;
  const signedStepKm = speedKms * safeDt;
  let stepKm = Math.abs(signedStepKm);
  const stopRadiusKm = dest.id === 'sun' ? 950_000 : 12_000;
  let arrived = false;

  if (!isDeepSpace && space.cruiseAssist && distToDest <= stopRadiusKm + stepKm) {
    const ratio = Math.max(0, distToDest - stopRadiusKm) / Math.max(1, distToDest);
    px += dx * ratio;
    py += dy * ratio;
    pz += dz * ratio;
    stepKm = Math.max(0, distToDest - stopRadiusKm);
    arrived = true;
  } else {
    const cosP = Math.cos(pitch);
    const dirX = -Math.sin(yaw) * cosP;
    const dirY = Math.sin(pitch);
    const dirZ = -Math.cos(yaw) * cosP;
    px += dirX * signedStepKm;
    py += dirY * signedStepKm;
    pz += dirZ * signedStepKm;
    arrived =
      !isDeepSpace &&
      Math.hypot(target[0] - px, target[1] - py, target[2] - pz) <= stopRadiusKm;
  }

  return {
    distanceStepKm: stepKm,
    space: {
      ...space,
      coordsKm: [px, py, pz],
      yaw,
      pitch,
      throttlePct,
      manualSpeedRatio,
      arrived,
      deepSpaceDistanceKm: isDeepSpace
        ? space.deepSpaceDistanceKm + stepKm
        : space.deepSpaceDistanceKm,
    },
  };
}

export function buildLightSpeedTelemetry(rt: LightSpeedRuntime): LightSpeedTelemetry {
  let stageProgress = 0;
  let bannerText: string | null = null;
  if (rt.active) {
    if (rt.stage === 'charging') {
      stageProgress = Math.min(1, rt.elapsedSec / LIGHT_SPEED_STAGE1_SEC);
      bannerText = 'ENERGY CHARGING';
    } else if (rt.stage === 'transforming') {
      stageProgress = Math.min(
        1,
        (rt.elapsedSec - LIGHT_SPEED_STAGE1_SEC) / (LIGHT_SPEED_STAGE2_SEC - LIGHT_SPEED_STAGE1_SEC),
      );
      bannerText = 'LIGHT SPEED TRANSFORMATION';
    } else if (rt.stage === 'max_speed') {
      stageProgress = 1;
      bannerText = 'LIGHT SPEED ACTIVATED';
    }
  }
  return {
    authorized: rt.authorized,
    active: rt.active,
    mode: rt.mode,
    constantTargetKms: Math.round(rt.constantTargetKms),
    stage: rt.stage,
    stageProgress: Number(stageProgress.toFixed(3)),
    chargeElapsedSec: Number(rt.elapsedSec.toFixed(2)),
    currentSpeedKms: Math.round(rt.currentSpeedKms),
    maxSpeedKms: LIGHT_SPEED_KMS,
    maxSpeedKmh: LIGHT_SPEED_KMH,
    distanceTravelledKm: Number(rt.distanceTravelledKm.toFixed(1)),
    bannerText,
    spaceTravelUnlocked: rt.authorized && rt.active && rt.stage === 'max_speed',
  };
}

export function buildSpaceTravelTelemetry(
  space: SpaceTravelRuntime,
  ls: LightSpeedRuntime,
): SpaceTravelTelemetry {
  const dest = SPACE_DESTINATIONS[space.destination] ?? SPACE_DESTINATIONS.moon;
  const distKm = Math.hypot(
    dest.coordsKm[0] - space.coordsKm[0],
    dest.coordsKm[1] - space.coordsKm[1],
    dest.coordsKm[2] - space.coordsKm[2],
  );
  const blackHoleDistanceKm = Math.hypot(
    DEEP_SPACE_BLACK_HOLE_COORDS_KM[0] - space.coordsKm[0],
    DEEP_SPACE_BLACK_HOLE_COORDS_KM[1] - space.coordsKm[1],
    DEEP_SPACE_BLACK_HOLE_COORDS_KM[2] - space.coordsKm[2],
  );
  const isDeepSpace = space.destination === 'deep_space';
  const effectiveSpeedKms = Math.max(1, (LIGHT_SPEED_KMS * space.throttlePct) / 100);
  const stopRadiusKm = dest.id === 'sun' ? 950_000 : isDeepSpace ? 0 : 12_000;
  const remKm = Math.max(0, distKm - stopRadiusKm);
  const etaSeconds = space.arrived || isDeepSpace ? 0 : remKm / effectiveSpeedKms;
  return {
    active: space.active && ls.authorized,
    destination: space.destination,
    destinationName: dest.name,
    targetDistanceKm: dest.distanceFromEarthKm,
    distanceRemainingKm: Math.round(remKm),
    etaSeconds: Number(etaSeconds.toFixed(1)),
    cruiseAssist: space.cruiseAssist,
    throttlePct: Math.round(space.throttlePct),
    arrived: isDeepSpace ? false : space.arrived,
    coordsKm: [
      Math.round(space.coordsKm[0]),
      Math.round(space.coordsKm[1]),
      Math.round(space.coordsKm[2]),
    ],
    deepSpaceDistanceKm: Math.round(space.deepSpaceDistanceKm),
    blackHoleDistanceKm: Math.round(blackHoleDistanceKm),
    nearBlackHole: isDeepSpace && blackHoleDistanceKm <= 12_000_000,
  };
}

/**
 * Exact astronomical distance between two players across terrestrial world (meters -> km)
 * and Space Travel mode (km coordinates). Supports up to billions of km.
 */
export function computeAstronomicalDistanceKm(
  a: { worldX: number; worldY: number; worldZ: number; spaceMode?: boolean; spaceCoordsKm?: [number, number, number] },
  b: { worldX: number; worldY: number; worldZ: number; spaceMode?: boolean; spaceCoordsKm?: [number, number, number] },
): number {
  const ax = a.spaceMode && a.spaceCoordsKm ? a.spaceCoordsKm[0] : a.worldX / 1000;
  const ay = a.spaceMode && a.spaceCoordsKm ? a.spaceCoordsKm[1] : a.worldY / 1000;
  const az = a.spaceMode && a.spaceCoordsKm ? a.spaceCoordsKm[2] : a.worldZ / 1000;
  const bx = b.spaceMode && b.spaceCoordsKm ? b.spaceCoordsKm[0] : b.worldX / 1000;
  const by = b.spaceMode && b.spaceCoordsKm ? b.spaceCoordsKm[1] : b.worldY / 1000;
  const bz = b.spaceMode && b.spaceCoordsKm ? b.spaceCoordsKm[2] : b.worldZ / 1000;
  return Math.hypot(ax - bx, ay - by, az - bz);
}

export function formatAstronomicalDistance(km: number): string {
  if (!Number.isFinite(km) || km < 0) return '0 m';
  if (km < 1) return `${Math.round(km * 1000)} m`;
  if (km < 1000) return `${km.toFixed(1)} km`;
  if (km < 1_000_000) return `${Math.round(km).toLocaleString()} km`;
  if (km < 1_000_000_000) return `${(km / 1_000_000).toFixed(2)}M km`;
  return `${(km / 1_000_000_000).toFixed(2)}B km`;
}
