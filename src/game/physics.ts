import {
  getEffectiveHorsepower,
  getEffectiveMaxSpeedKmh,
} from './adminSystem';
import {
  AdminSpeedTier,
  ControlInputs,
  MapId,
  VehicleDynamicState,
  VehicleSpec,
  WeatherType,
} from './types';
import {
  getGroundHeight,
  getMapWindingRoadX,
  queryCaveWallCollision,
  queryRoad,
  queryWater,
} from './worldData';
import {
  getCosmicDeckElevation,
  getCosmicRoadCenterX,
  queryCosmicBoostPad,
  queryCosmicLowGravity,
} from './cosmicFrontier';
import { VehicleController } from './vehicleController';
import { getNitroLevelStats } from './nitroSystem';

export const SONIC_THRESHOLD_KMH = 1235;
export const THERMAL_THRESHOLD_KMH = 3000;
export const WIND_TRAIL_THRESHOLD_KMH = 500;
export const FIRE_AURA_THRESHOLD_KMH = 50000;
export const FIRE_SMOKE_VORTEX_THRESHOLD_KMH = 80000;
export const SPACE_WARP_THRESHOLD_KMH = 98000;

export interface ObstacleBox {
  x: number;
  z: number;
  halfW: number;
  halfD: number;
  minY?: number;
  maxY?: number;
  /** Optional exact rotated cone hitbox metadata for mountains so hits match the visible ridge at any angle/height. */
  isMountain?: boolean;
  radX?: number;
  radZ?: number;
  yaw?: number;
  baseY?: number;
  topY?: number;
}

export interface PhysicsStepOptions {
  spec: VehicleSpec;
  inputs: ControlInputs;
  weather: WeatherType;
  adminEnabled: boolean;
  adminSpeedTier?: AdminSpeedTier;
  powerBoosted?: boolean;
  mapId?: MapId;
  steeringSensitivity: number;
  drivingAssist: boolean;
  absEnabled: boolean;
  extremePhysics?: boolean;
  collisionEnabled?: boolean;
  cruiseTargetKmh?: number | null;
  obstacles?: ObstacleBox[];
  superHumanHpStacks?: number;
  lockedHp?: number | null;
  lockedMaxSpeedKmh?: number | null;
  shopSpeedBonusKmh?: number;
  shopHpBonus?: number;
  modeMaxSpeedKmh?: number | null;
  gravityScale?: number | null;
  godMode?: boolean;
  nitroLevel?: number;
  speedUpgradePct?: number; // 0..100 per-vehicle Garage upgrade
  steeringUpgradePct?: number; // 0..100 per-vehicle Garage upgrade
  hpUpgradePct?: number; // 0..100 per-vehicle Garage upgrade
}

export function calculateSpeedMs(vx: number, vz: number): number {
  return Math.hypot(vx, vz);
}

export function calculateSpeedKmh(vx: number, vz: number): number {
  return Math.hypot(vx, vz) * 3.6;
}

export function kmhToMs(kmh: number): number {
  return kmh / 3.6;
}

export function createInitialVehicleState(
  x = 0,
  z = 120,
  heading = 0,
  mapId: MapId = 'horizon_valley',
): VehicleDynamicState {
  const y = getGroundHeight(x, z, mapId);
  return {
    x,
    y,
    z,
    vx: 0,
    vy: 0,
    vz: 0,
    heading,
    angularVelocity: 0,
    speedMs: 0,
    speedKmh: 0,
    forwardSpeedMs: 0,
    lateralSpeedMs: 0,
    steerAngle: 0,
    gear: 1,
    rpm: 950,
    throttle: 0,
    brakeAmount: 0,
    nitroEnergy: 100,
    nitroActive: false,
    isDrifting: false,
    driftScore: 0,
    currentDriftChain: 0,
    wheelRotation: 0,
    bodyPitch: 0,
    bodyRoll: 0,
    airPitch: 0,
    airRoll: 0,
    airPitchRate: 0,
    airRollRate: 0,
    doorsOpen: false,
    hyperdriveActive: false,
    suspensionOffset: [0, 0, 0, 0],
    distanceMeters: 0,
    grounded: true,
    surface: 'highway',
    activeHorsepower: 500,
    topSpeedReachedKmh: 0,
    collisionImpulse: 0,
    isSupersonic: false,
    thermalHeat: 0,
    underwater: false,
    steerHoldTime: 0,
    lastSteerDir: 0,
    emergencyStopTimer: 0,
    airborneJumpCooldown: 0,
    driftDurationSec: 0,
    driftCombo: 1,
    driftAngleDeg: 0,
    bestDriftScore: 0,
    speedForceActive: false,
    speedForceRemainingSec: 0,
    speedForceCooldownSec: 0,
  };
}

/**
 * Steps vehicle physics by dt (seconds).
 * - Normal mode enforces each car's calibrated limit (500 km/h default, 650 km/h garage hypercars); Admin mode reaches 100,000 km/h.
 * - Uses speed-attenuated non-linear steering via VehicleController.
 * - Matches exact 40m triangle barycentric getGroundHeight(x, z, mapId).
 */
export function stepVehiclePhysics(
  state: VehicleDynamicState,
  rawDt: number,
  opts: PhysicsStepOptions,
): VehicleDynamicState {
  const dt = Math.min(Math.max(rawDt, 0.0001), 0.10);
  const { spec, inputs, weather, adminEnabled } = opts;
  const extremePhysics = opts.extremePhysics ?? true;
  const godMode = Boolean(adminEnabled && opts.godMode);
  const collisionEnabled = godMode ? false : (opts.collisionEnabled ?? true);
  const adminTier: AdminSpeedTier = opts.adminSpeedTier ?? 'admin';
  const mapId: MapId = opts.mapId ?? 'horizon_valley';
  const powerBoosted = Boolean(adminEnabled && opts.powerBoosted);
  const superHumanHpStacks = Math.max(1, opts.superHumanHpStacks ?? 1);
  const shopSpeedBonusKmh = Math.max(0, opts.shopSpeedBonusKmh ?? 0);
  const shopHpBonus = Math.max(0, opts.shopHpBonus ?? 0);
  const speedUpgradePct = Math.max(0, Math.min(100, opts.speedUpgradePct ?? 0));
  const steeringUpgradePct = Math.max(0, Math.min(100, opts.steeringUpgradePct ?? 0));
  const hpUpgradePct = Math.max(0, Math.min(100, opts.hpUpgradePct ?? 0));
  const lockedHpVal =
    opts.lockedHp !== null && opts.lockedHp !== undefined && Number.isFinite(opts.lockedHp) && opts.lockedHp > 0
      ? opts.lockedHp
      : null;
  const isHuman = spec.id === 'super_human';
  const isLightning = spec.id === 'sam_set';
  const isFlash = spec.id === 'the_flash';
  const isSpeedster = isLightning || isFlash;

  // The Flash Speed Force timer & cooldown (6.5s active, 12s cooldown)
  let sfRem = Math.max(0, state.speedForceRemainingSec ?? 0);
  let sfCd = Math.max(0, state.speedForceCooldownSec ?? 0);
  let sfActive = false;
  if (isFlash) {
    if (sfCd > 0 && sfRem <= 0) {
      sfCd = Math.max(0, sfCd - dt);
    }
    if (inputs.speedForce && sfRem <= 0 && sfCd <= 0) {
      sfRem = 6.5;
      sfCd = 12.0;
    }
    if (sfRem > 0) {
      sfRem = Math.max(0, sfRem - dt);
      sfActive = true;
    }
  } else {
    sfRem = 0;
    sfCd = 0;
  }

  const baseMaxSpeedKmh = getEffectiveMaxSpeedKmh(spec.maxSpeedKmh, adminEnabled, adminTier, spec.id);
  const upgradedBaseMaxSpeedKmh =
    isLightning || adminEnabled
      ? baseMaxSpeedKmh
      : baseMaxSpeedKmh * (1 + speedUpgradePct / 100);
  const naturalMaxSpeedKmh =
    isLightning || adminEnabled ? baseMaxSpeedKmh : upgradedBaseMaxSpeedKmh + shopSpeedBonusKmh;
  const lockedMaxSpeedVal =
    opts.lockedMaxSpeedKmh !== null &&
    opts.lockedMaxSpeedKmh !== undefined &&
    Number.isFinite(opts.lockedMaxSpeedKmh) &&
    opts.lockedMaxSpeedKmh > 0
      ? Math.min(naturalMaxSpeedKmh, opts.lockedMaxSpeedKmh)
      : null;
  const modeCapKmh =
    !adminEnabled &&
    opts.modeMaxSpeedKmh !== null &&
    opts.modeMaxSpeedKmh !== undefined &&
    Number.isFinite(opts.modeMaxSpeedKmh) &&
    opts.modeMaxSpeedKmh > 0
      ? opts.modeMaxSpeedKmh
      : null;
  const bothLocksCombined = lockedHpVal !== null && lockedMaxSpeedVal !== null;
  const nitroStats = getNitroLevelStats(opts.nitroLevel ?? 1);
  const preNitroActive =
    !(inputs.reverse && inputs.brake) &&
    Boolean(inputs.nitro || (spec.id === 'ssc_thrust' && inputs.rocketBoost) || sfActive) &&
    (adminEnabled || isHuman || isSpeedster || state.nitroEnergy > 1);
  const nitroBoostActiveMult = preNitroActive ? nitroStats.speedMultiplier : 1.0;

  const unclampedMaxSpeedKmh =
    lockedMaxSpeedVal !== null ? lockedMaxSpeedVal : naturalMaxSpeedKmh * nitroBoostActiveMult;
  const maxSpeedKmh =
    modeCapKmh !== null ? Math.min(unclampedMaxSpeedKmh, modeCapKmh) : unclampedMaxSpeedKmh;
  const maxSpeedMs = kmhToMs(maxSpeedMsKmhClamp(maxSpeedKmh));
  const baseActiveHp = getEffectiveHorsepower(
    spec.horsepower,
    adminEnabled,
    powerBoosted,
    adminTier,
    superHumanHpStacks,
    spec.id,
  );
  const naturalHp =
    (baseActiveHp * (1 + hpUpgradePct / 100) + shopHpBonus) *
    (preNitroActive ? nitroStats.hpMultiplier : 1.0);
  const activeHp = lockedHpVal !== null ? lockedHpVal : naturalHp;
  const hpAccelScale = Math.max(
    0.25,
    Math.min(bothLocksCombined ? 60 : 25, Math.sqrt(Math.max(1, activeHp) / Math.max(1, baseActiveHp))),
  );
  const combinedLockDriveBoost = bothLocksCombined ? 1.35 : 1.0;

  const currentSpeed = Math.hypot(state.vx, state.vz);
  const speedSubsteps = Math.ceil((currentSpeed * dt) / 2.6);
  const substeps =
    adminEnabled || isSpeedster || isHuman
      ? Math.min(
          6,
          Math.max(
            2,
            currentSpeed > 500000
              ? 6
              : currentSpeed > 25000
                ? 5
                : speedSubsteps,
          ),
        )
      : Math.min(8, Math.max(1, speedSubsteps));
  const subDt = dt / substeps;

  let x = state.x;
  let y = state.y;
  let z = state.z;
  let vx = state.vx;
  let vy = state.vy;
  let vz = state.vz;
  let heading = state.heading;
  let angularVelocity = state.angularVelocity;
  let steerAngle = state.steerAngle;
  let nitroEnergy = state.nitroEnergy;
  let wheelRotation = state.wheelRotation;
  let distanceMeters = state.distanceMeters;
  let driftScore = state.driftScore;
  let currentDriftChain = state.currentDriftChain;
  let bodyPitch = state.bodyPitch;
  let bodyRoll = state.bodyRoll;
  let airPitch = isHuman ? 0 : extremePhysics ? (state.airPitch ?? 0) : 0;
  let airRoll = isHuman ? 0 : extremePhysics ? (state.airRoll ?? 0) : 0;
  let airPitchRate = isHuman ? 0 : extremePhysics ? (state.airPitchRate ?? 0) : 0;
  let airRollRate = isHuman ? 0 : extremePhysics ? (state.airRollRate ?? 0) : 0;
  let maxCollisionImpulse = 0;

  // Simultaneous Reverse + Brake -> guaranteed instant full stop (< 0.5s, exact zero by 0.36s)
  const EMERGENCY_STOP_DURATION = 0.36;
  const emergencyStopActive = Boolean(inputs.reverse && inputs.brake);
  const prevStopTimer = state.emergencyStopTimer ?? 0;
  const nextStopTimer = emergencyStopActive
    ? Math.min(EMERGENCY_STOP_DURATION, prevStopTimer + dt)
    : 0;
  let jumpCooldown = Math.max(0, (state.airborneJumpCooldown ?? 0) - dt);

  const cruiseActive =
    !emergencyStopActive &&
    opts.cruiseTargetKmh !== null &&
    opts.cruiseTargetKmh !== undefined &&
    opts.cruiseTargetKmh >= 0 &&
    !inputs.brake &&
    !inputs.reverse;
  const clampedCruiseKmh = cruiseActive
    ? Math.min(maxSpeedKmh, Math.max(0, opts.cruiseTargetKmh!))
    : 0;
  const cruiseTargetMs = kmhToMs(clampedCruiseKmh);

  const handbrake = Boolean(inputs.handbrake);
  const driftHeld = Boolean(inputs.drift || handbrake);
  const isSscThrust = spec.id === 'ssc_thrust';
  const rocketBoostRequested = Boolean(isSscThrust && !emergencyStopActive && inputs.rocketBoost);
  const nitroRequested = !emergencyStopActive && (inputs.nitro || rocketBoostRequested || sfActive);
  const canFreeSteerAir = adminEnabled || isHuman || isSpeedster;
  const nitroActive = nitroRequested && (canFreeSteerAir || rocketBoostRequested || nitroEnergy > 1);
  const throttleInput = emergencyStopActive
    ? 0
    : inputs.accelerate || nitroActive
      ? 1
      : cruiseActive && cruiseTargetMs > 0.5
        ? 0.65
        : 0;
  const brakeInput = inputs.brake ? 1 : 0;
  const reverseInput = emergencyStopActive ? 0 : inputs.reverse ? 1 : 0;

  if (nitroActive && !canFreeSteerAir) {
    // Exact drain: 1000..10000 energy drained at 100/s => 10s..100s duration
    nitroEnergy = Math.max(0, nitroEnergy - nitroStats.drainPctPerSec * dt);
  } else {
    const rechargeRate = adminEnabled || isSpeedster ? 50 : Math.max(3.5, 100 / Math.max(12, nitroStats.durationSec * 1.15));
    nitroEnergy = Math.min(100, nitroEnergy + rechargeRate * dt);
  }

  const steerDir = (inputs.left ? 1 : 0) - (inputs.right ? 1 : 0);
  const steerStep = VehicleController.computeNonLinearSteerStep({
    currentSteerAngle: steerAngle,
    steerHoldTime: state.steerHoldTime ?? 0,
    lastSteerDir: state.lastSteerDir ?? 0,
    steerDir,
    speedMs: currentSpeed,
    steerResponse: spec.steerResponse,
    userSensitivity: opts.steeringSensitivity,
    steeringUpgradePct,
    adminEnabled: adminEnabled || isHuman || isSpeedster,
    dt,
  });
  steerAngle = steerStep.steerAngle;

  let lastSurface = state.surface;
  let lastOnRoad = false;
  let lastGroundY = state.y;
  let grounded = state.grounded;
  let anySubmerged = false;
  let forwardSpeed = 0;
  let lateralSpeed = 0;
  let isDrifting = false;
  let longAccel = 0;

  const isAdminSSS = (adminEnabled && adminTier === 'adminsss') || isLightning;
  const isAdminS = adminEnabled && adminTier === 'admins';

  for (let step = 0; step < substeps; step++) {
    const fwdX = -Math.sin(heading);
    const fwdZ = -Math.cos(heading);
    const rightX = Math.cos(heading);
    const rightZ = -Math.sin(heading);

    forwardSpeed = vx * fwdX + vz * fwdZ;
    lateralSpeed = vx * rightX + vz * rightZ;

    const road = queryRoad(x, z, mapId);
    const wq = queryWater(x, z, mapId);
    const isSubmerged = wq.inWater && !wq.onBridge && y < wq.waterY + 0.45;
    if (isSubmerged) anySubmerged = true;
    lastSurface = isSubmerged ? 'underwater' : road.surface;
    lastOnRoad = road.onRoad && !isSubmerged;

    const weatherGrip =
      weather === 'thunderstorm' || weather === 'night_storm'
        ? 0.74
        : weather === 'rain'
          ? 0.80
          : weather === 'fog'
            ? 0.94
            : 1.0;
    const surfaceGrip =
      road.surface === 'highway' || road.surface === 'runway'
        ? 1.04
        : road.surface === 'asphalt' || road.surface === 'wood'
          ? 1.0
          : road.surface === 'gravel'
            ? 0.84
            : road.surface === 'sand'
              ? 0.72
              : road.surface === 'mountain'
                ? 0.76
                : 0.82;
    const cosPitch = Math.cos(airPitch);
    const cosRoll = Math.cos(airRoll);
    const wheelTractionMult = grounded
      ? extremePhysics
        ? Math.max(0, Math.min(1, cosPitch * cosRoll))
        : 1.0
      : 0;
    const effectiveGrip =
      spec.tireGrip * weatherGrip * surfaceGrip * (adminEnabled ? 2.1 : 1.0);

    let accel = 0;
    const speedRatioNormal = Math.min(1, Math.abs(forwardSpeed) / Math.max(1, maxSpeedMs));

    if (emergencyStopActive) {
      // Bring forward, lateral & angular velocity to exact zero within < 0.5s (0.36s target)
      const stepProgress = prevStopTimer + ((step + 1) / substeps) * dt;
      const timeRem = Math.max(0.015, EMERGENCY_STOP_DURATION - stepProgress);
      const dampPerSec = 9.0 / timeRem;
      const dampFactor = Math.max(0, Math.exp(-dampPerSec * subDt));
      forwardSpeed *= dampFactor;
      lateralSpeed *= dampFactor;
      angularVelocity *= dampFactor;
      if (
        stepProgress >= EMERGENCY_STOP_DURATION - 0.03 ||
        (Math.abs(forwardSpeed) < 0.2 && Math.abs(lateralSpeed) < 0.2)
      ) {
        forwardSpeed = 0;
        lateralSpeed = 0;
        angularVelocity = 0;
      }
      longAccel = 0;
    } else {
      if ((isHuman || isSpeedster) && grounded && (inputs.jump || inputs.handbrake) && jumpCooldown <= 0) {
        vy = isSpeedster ? 19.5 : 17.5;
        y = Math.max(y, getGroundHeight(x, z, mapId) + 0.14);
        grounded = false;
        jumpCooldown = 0.28;
      }

      if (cruiseActive && !inputs.accelerate) {
        const err = cruiseTargetMs - forwardSpeed;
        const gain = isLightning ? 48.0 : isAdminSSS ? 34.0 : isAdminS ? 22.0 : adminEnabled || isHuman ? 16.0 : 5.5;
        const maxCruiseAccel = isLightning
          ? 95_000_000
          : isAdminSSS
            ? powerBoosted
              ? 20000000
              : 11000000
            : isAdminS
              ? powerBoosted
                ? 145000
                : 85000
              : adminEnabled || isHuman
                ? powerBoosted
                  ? 15000
                  : 9500
                : 44;
        const maxCruiseDecel = isLightning
          ? spec.brakeDecel * 750000
          : isAdminSSS
            ? spec.brakeDecel * 180000
            : isAdminS
              ? spec.brakeDecel * 1400
              : adminEnabled || isHuman
                ? spec.brakeDecel * 180
                : spec.brakeDecel * 1.6;
        accel += Math.max(-maxCruiseDecel, Math.min(maxCruiseAccel, err * gain)) * Math.max(0.05, wheelTractionMult);
      } else if ((inputs.accelerate || nitroActive || rocketBoostRequested || sfActive) && (grounded || adminEnabled || isHuman || isSpeedster || isSscThrust)) {
        const hpBoostScale =
          (powerBoosted ? (isAdminSSS ? 2.0 : isAdminS ? 1.85 : 1.48) : 1.0) *
          hpAccelScale *
          combinedLockDriveBoost;
        const rocketSurge = rocketBoostRequested ? 2.35 : 1.0;
        const sfSurge = sfActive ? 2.2 : 1.0;
        const nitroMult = (nitroActive ? Math.max(nitroStats.speedMultiplier, adminEnabled || isSpeedster ? 1.85 : 1.0) : 1.0) * rocketSurge * sfSurge;
        if (isHuman) {
          // +65% faster responsive start -> escalating sprint up to 100,000+ km/h
          const hpBonus = Math.min(3.5, Math.sqrt(Math.max(1, superHumanHpStacks)));
          const slowToFast = (0.28 + Math.pow(speedRatioNormal, 0.68) * 360.0) * 1.65;
          accel += spec.accelForce * slowToFast * hpBonus * hpBoostScale * nitroMult;
        } else if (isSpeedster) {
          // Instant electric/Speed Force surge up to 100,000 km/s (100,000,000 m/s)
          const surge = 950.0 + Math.pow(speedRatioNormal, 0.78) * 365000.0;
          accel += spec.accelForce * surge * hpBoostScale * nitroMult * (1 - Math.pow(speedRatioNormal, 2.5) * 0.4);
        } else {
          const adminBaseScale = isAdminSSS ? 215000.0 : isAdminS ? 2450.0 : 395.0;
          const powerFactor = adminEnabled || bothLocksCombined
            ? (adminEnabled ? adminBaseScale : Math.max(1.0, combinedLockDriveBoost)) *
              hpBoostScale *
              (1 - Math.pow(speedRatioNormal, 2.2) * 0.42)
            : (1.0 - Math.pow(speedRatioNormal, 2.2) * 0.42) * hpAccelScale;
          accel += spec.accelForce * Math.max(0.24, powerFactor) * nitroMult * Math.max(0.1, wheelTractionMult);
        }
      }

      if (brakeInput > 0) {
        if (forwardSpeed > 0.5) {
          const absFactor = opts.absEnabled ? 1.08 : 0.94;
          const rainBrakeFactor = weather === 'rain' ? 0.82 : 1.0;
          const adminBrakeScale =
            adminEnabled || isLightning || isHuman
              ? isLightning || isAdminSSS
                ? Math.max(240, Math.min(950000, Math.abs(forwardSpeed) * 0.045 + 240))
                : Math.max(28, Math.min(2200, Math.abs(forwardSpeed) * 0.02 + 24))
              : 1.0;
          accel -= spec.brakeDecel * absFactor * rainBrakeFactor * adminBrakeScale;
        } else {
          forwardSpeed *= Math.max(0, 1 - 12 * subDt);
        }
      }

      if (reverseInput > 0) {
        if (forwardSpeed > 1.0) {
          const revScale = adminEnabled || isLightning || isHuman ? (isLightning || isAdminSSS ? 65000 : isAdminS ? 680 : 95) : 1;
          accel -= spec.brakeDecel * revScale;
        } else if (forwardSpeed > -28) {
          accel -= 14.5;
        }
      }

      if (handbrake && !inputs.drift && !isHuman && !isSpeedster) {
        if (Math.abs(forwardSpeed) > 1.5) {
          const hbDecel = adminEnabled ? (isAdminSSS ? 90000 : isAdminS ? 920 : 140) : 14.0;
          accel -= Math.sign(forwardSpeed) * hbDecel;
        }
      }

      if (!cruiseActive || inputs.accelerate) {
        const isInvertedBodyScrape = grounded && extremePhysics && !isHuman && (cosPitch < 0.28 || cosRoll < 0.28);
        const baseRollingDrag = isInvertedBodyScrape
          ? 1.45
          : !grounded
            ? 0.015
            : isSubmerged
              ? 5.2
              : road.onRoad
                ? 0.028
                : 0.12;
        const rollingDrag = forwardSpeed * baseRollingDrag;
        const aeroDragFactor = isLightning
          ? 0.00000000012
          : isAdminSSS
            ? 0.0000000014
            : isAdminS
              ? 0.000000018
              : adminEnabled || isHuman
                ? 0.00000018
                : !grounded
                  ? 0.00038 * spec.dragCoeff
                  : 0.00056 * spec.dragCoeff;
        const aeroDrag = forwardSpeed * Math.abs(forwardSpeed) * aeroDragFactor;
        accel -= rollingDrag + aeroDrag;
      }

      if (mapId === 'cosmic_frontier' && grounded) {
        const pad = queryCosmicBoostPad(x, z, z - vz * subDt);
        if (pad.hit) {
          accel += Math.max(95, Math.abs(forwardSpeed) * 0.45 + pad.boostSpeedMs * 0.85);
          forwardSpeed = Math.max(forwardSpeed, pad.boostSpeedMs * 0.55);
        }
      }

      longAccel = accel;
      forwardSpeed += accel * subDt;
    }

    const effectiveMaxMs = isSubmerged ? maxSpeedMs * 0.1 : maxSpeedMs;

    if (cruiseActive && !inputs.accelerate && Math.abs(cruiseTargetMs - forwardSpeed) < 0.25) {
      forwardSpeed = Math.min(effectiveMaxMs, cruiseTargetMs);
    }

    if (forwardSpeed > effectiveMaxMs) {
      if (isSubmerged) {
        // Rapidly decelerate down toward 10% underwater speed cap when plunging into river/sea
        forwardSpeed = Math.max(
          effectiveMaxMs,
          forwardSpeed * Math.exp(-6.5 * subDt) - 18 * subDt,
        );
      } else {
        forwardSpeed = effectiveMaxMs;
      }
    } else if (forwardSpeed < (isSubmerged ? -8 : -30)) {
      forwardSpeed = isSubmerged ? -8 : -30;
    }

    if (
      throttleInput === 0 &&
      reverseInput === 0 &&
      brakeInput === 0 &&
      !cruiseActive &&
      Math.abs(forwardSpeed) < 0.08
    ) {
      forwardSpeed = 0;
    }

    const absFwd = Math.abs(forwardSpeed);
    const lowSpeedAuthority = Math.min(1, absFwd / 6.0);
    const downforceGripBonus = 1 + (absFwd / 111.11) * spec.downforceCoeff * 0.35;

    // When reversing (forwardSpeed < 0), rawYawRate naturally negates so steering left swings the nose right
    // and steering right swings the nose left (matching real Ackermann car dynamics).
    const rawYawRate =
      (forwardSpeed / spec.wheelBase) *
      Math.tan(steerAngle) *
      (driftHeld ? 1.98 : 0.78);
    const maxYawRate = adminEnabled
      ? (absFwd > 50000 ? 0.32 : driftHeld ? 1.38 : 0.95)
      : driftHeld
        ? 2.48
        : 1.75;
    const desiredYawRate = Math.max(-maxYawRate, Math.min(maxYawRate, rawYawRate));

    const airControlMult = grounded ? 1.0 : 0.12;
    const yawResponse = (driftHeld ? 12.8 : 9.2) * effectiveGrip * airControlMult;
    angularVelocity +=
      (desiredYawRate * lowSpeedAuthority - angularVelocity) *
      Math.min(1, yawResponse * subDt);
    heading += angularVelocity * subDt;

    const lateralGripCoeff =
      (driftHeld
        ? 1.28 / spec.driftSlipFactor
        : (opts.drivingAssist ? 11.5 : 8.5) * effectiveGrip * downforceGripBonus) *
      (grounded ? 1.0 : 0.08);

    const turnCentrifugal =
      (driftHeld ? 0.88 : 0.11 * spec.driftSlipFactor) *
      angularVelocity *
      absFwd *
      0.16 *
      (grounded ? 1.0 : 0.1);
    lateralSpeed += turnCentrifugal * subDt;
    lateralSpeed *= Math.max(0, 1 - lateralGripCoeff * subDt);

    const nFwdX = -Math.sin(heading);
    const nFwdZ = -Math.cos(heading);
    const nRightX = Math.cos(heading);
    const nRightZ = -Math.sin(heading);

    vx = nFwdX * forwardSpeed + nRightX * lateralSpeed;
    vz = nFwdZ * forwardSpeed + nRightZ * lateralSpeed;

    const effectivePostMaxMs = isSubmerged ? maxSpeedMs * 0.1 : maxSpeedMs;
    const postSpeed = Math.hypot(vx, vz);
    if (postSpeed > effectivePostMaxMs) {
      const targetCap = isSubmerged
        ? Math.max(effectivePostMaxMs, postSpeed * Math.exp(-6.0 * subDt))
        : effectivePostMaxMs;
      if (postSpeed > targetCap) {
        const scale = targetCap / postSpeed;
        vx *= scale;
        vz *= scale;
        forwardSpeed *= scale;
        lateralSpeed *= scale;
      }
    }

    const prevX = x;
    const prevZ = z;
    x += vx * subDt;
    z += vz * subDt;

    if (collisionEnabled && !adminEnabled && mapId === 'endless_cave') {
      const cave = queryCaveWallCollision(x, z);
      const maxLateral = Math.max(4, cave.halfWidthM - 1.6);
      const offset = x - cave.roadX;
      if (Math.abs(offset) > maxLateral) {
        const sign = offset >= 0 ? 1 : -1;
        x = cave.roadX + sign * maxLateral;
        const nx = -sign;
        const vn = vx * nx;
        if (vn < 0) {
          maxCollisionImpulse = Math.max(maxCollisionImpulse, Math.min(60, -vn * 0.65));
          vx = nx * Math.min(24, Math.max(2.5, -vn * 0.42));
          vz *= 0.88;
          forwardSpeed = vx * nFwdX + vz * nFwdZ;
          lateralSpeed = vx * nRightX + vz * nRightZ;
        }
      }
    }

    if (mapId === 'cosmic_frontier') {
      const roadX = getCosmicRoadCenterX(z);
      const deckY = getCosmicDeckElevation(z);
      const maxLateral = 14.8;
      const offset = x - roadX;
      if (collisionEnabled && !adminEnabled && Math.abs(offset) > maxLateral && y <= deckY + 3.5) {
        const sign = offset >= 0 ? 1 : -1;
        x = roadX + sign * maxLateral;
        const nx = -sign;
        const vn = vx * nx;
        if (vn < 0) {
          maxCollisionImpulse = Math.max(maxCollisionImpulse, Math.min(50, -vn * 0.55));
          vx = nx * Math.min(18, Math.max(2.0, -vn * 0.38));
          vz *= 0.92;
          forwardSpeed = vx * nFwdX + vz * nFwdZ;
          lateralSpeed = vx * nRightX + vz * nRightZ;
        }
      }
      // Hard safety recovery: if vehicle ever drops beneath cosmic deck, snap cleanly back onto orbital highway
      if (y < deckY - 8.5) {
        x = roadX + Math.max(-12, Math.min(12, offset));
        y = deckY + 0.3;
        vy = Math.max(0, vy);
        grounded = true;
      }
    }

    if (collisionEnabled && !adminEnabled && (mapId === 'serpent_canyon' || mapId === 'neon_pass')) {
      const roadX = getMapWindingRoadX(z, mapId);
      const roadSlope = (getMapWindingRoadX(z + 1, mapId) - getMapWindingRoadX(z - 1, mapId)) * 0.5;
      const slopeScale = Math.hypot(1, roadSlope);
      const maxLateral = (mapId === 'serpent_canyon' ? 12.6 : 12.1) * slopeScale;
      const offset = x - roadX;
      if (Math.abs(offset) > maxLateral && y <= getGroundHeight(roadX, z, mapId) + 3.2) {
        const sign = offset >= 0 ? 1 : -1;
        x = roadX + sign * maxLateral;
        const nx = -sign / slopeScale;
        const vn = vx * nx;
        if (vn < 0) {
          maxCollisionImpulse = Math.max(maxCollisionImpulse, Math.min(48, -vn * 0.5));
          vx = nx * Math.min(16, Math.max(1.8, -vn * 0.34));
          vz *= 0.91;
          forwardSpeed = vx * nFwdX + vz * nFwdZ;
          lateralSpeed = vx * nRightX + vz * nRightZ;
        }
      }
    }

    if (collisionEnabled && !adminEnabled && opts.obstacles && opts.obstacles.length > 0) {
      const carRadius = 1.4;
      for (let i = 0; i < opts.obstacles.length; i++) {
        const ob = opts.obstacles[i];
        if ((ob.maxY !== undefined && y > ob.maxY) || (ob.minY !== undefined && y + 1.8 < ob.minY)) {
          continue;
        }
        const dx = x - ob.x;
        const dz = z - ob.z;

        let nx = 0;
        let nz = 0;
        let pushDist = 0;
        let collided = false;

        if (ob.isMountain && ob.radX && ob.radZ) {
          const baseY = ob.baseY ?? ob.minY ?? -24;
          const topY = ob.topY ?? ob.maxY ?? baseY + 200;
          const heightFrac = Math.max(0, Math.min(1, (y - baseY) / Math.max(1, topY - baseY)));
          // Solid craggy skirt radius tapers linearly upward with ConeGeometry
          const slopeScale = Math.max(0.28, (1 - heightFrac * 0.88) * 0.94);
          const effRx = Math.max(18, ob.radX * slopeScale);
          const effRz = Math.max(18, ob.radZ * slopeScale);
          const yaw = ob.yaw ?? 0;
          const cosY = Math.cos(yaw);
          const sinY = Math.sin(yaw);
          // Transform world delta into mountain's local unrotated space
          const lx = dx * cosY - dz * sinY;
          const lz = dx * sinY + dz * cosY;
          const nxL = lx / (effRx + carRadius);
          const nzL = lz / (effRz + carRadius);
          const ellipDist = Math.hypot(nxL, nzL);
          if (ellipDist < 1.0) {
            collided = true;
            const safeDist = Math.max(0.0001, ellipDist);
            const uxL = nxL / safeDist;
            const uzL = nzL / safeDist;
            const targetLx = uxL * (effRx + carRadius);
            const targetLz = uzL * (effRz + carRadius);
            const pushLx = targetLx - lx;
            const pushLz = targetLz - lz;
            // Rotate outward push and surface normal back to world space
            const worldPushX = pushLx * cosY + pushLz * sinY;
            const worldPushZ = -pushLx * sinY + pushLz * cosY;
            pushDist = Math.hypot(worldPushX, worldPushZ);
            if (pushDist > 1e-4) {
              nx = worldPushX / pushDist;
              nz = worldPushZ / pushDist;
            } else {
              nx = dx >= 0 ? 1 : -1;
              nz = 0;
            }
            x += worldPushX;
            z += worldPushZ;
          }
        } else {
          const overlapX = ob.halfW + carRadius - Math.abs(dx);
          const overlapZ = ob.halfD + carRadius - Math.abs(dz);
          if (overlapX > 0 && overlapZ > 0) {
            collided = true;
            const hitX = overlapX < overlapZ;
            nx = hitX ? (dx >= 0 ? 1 : -1) : 0;
            nz = hitX ? 0 : (dz >= 0 ? 1 : -1);
            pushDist = hitX ? overlapX : overlapZ;
            if (hitX) {
              x += nx * pushDist;
            } else {
              z += nz * pushDist;
            }
          }
        }

        if (collided) {
          const vn = vx * nx + vz * nz;
          if (vn < 0) {
            const normalImpact = -vn;
            const totalSpd = Math.hypot(vx, vz);
            const glancing = normalImpact < totalSpd * 0.42;
            const cappedImpact = Math.min(95, normalImpact);
            maxCollisionImpulse = Math.max(maxCollisionImpulse, cappedImpact * 0.85);

            // Realistic damped guardrail/obstacle deflection (no bouncy rubber-ball rebound)
            const bounce = glancing
              ? 0.12
              : Math.max(0.08, 0.2 - Math.min(0.1, (normalImpact - 40) * 0.0015));
            const tangDamp = glancing ? 0.94 : 0.78;
            const tx = -nz;
            const tz = nx;
            const vt = vx * tx + vz * tz;
            const vnAfter = Math.min(14, cappedImpact * bounce);
            const vtAfter = vt * tangDamp;
            vx = nx * vnAfter + tx * vtAfter;
            vz = nz * vnAfter + tz * vtAfter;

            const energyKeep = glancing ? 0.95 : 0.72;
            vx *= energyKeep;
            vz *= energyKeep;

            // Compute exact local-space impact vector for varied, physically accurate crash poses
            const localHitFwd = nx * nFwdX + nz * nFwdZ;
            const localHitRight = nx * nRightX + nz * nRightZ;
            const leverCross = dx * vz - dz * vx;
            const spinSign = leverCross >= 0 ? 1 : -1;
            const impactMag = Math.min(1.0, cappedImpact / 65);
            const sideBias = Math.abs(localHitRight) > 0.15 ? Math.sign(localHitRight) : spinSign;

            angularVelocity = Math.max(
              -2.8,
              Math.min(2.8, angularVelocity + spinSign * (0.35 + impactMag * 1.45)),
            );

            // Only allow subtle suspension hop on severe head-on impacts — never bounce like a ball
            if (!glancing && normalImpact > 34.0) {
              const mildHop = Math.min(1.8, (normalImpact - 32) * 0.032);
              vy = Math.max(vy, mildHop);
              y = Math.max(y, getGroundHeight(x, z, mapId) + 0.04);
              grounded = false;
            }

            // Dynamic asymmetric pitch/roll pose driven by true collision side, angle & speed
            const pitchKick = (localHitFwd < -0.15 ? -1 : localHitFwd > 0.15 ? 0.85 : -0.25) * (0.04 + impactMag * 0.12);
            const rollKick = sideBias * (0.05 + Math.abs(localHitRight) * 0.08 + impactMag * 0.09);
            airPitchRate = Math.max(-1.4, Math.min(1.4, airPitchRate + pitchKick * 5.2));
            airRollRate = Math.max(-1.6, Math.min(1.6, airRollRate + rollKick * 5.8));
            bodyRoll = Math.max(-0.18, Math.min(0.18, bodyRoll + rollKick));
            if (!isSscThrust) {
              bodyPitch = Math.max(-0.16, Math.min(0.16, bodyPitch + pitchKick));
            }

            forwardSpeed = vx * nFwdX + vz * nFwdZ;
            lateralSpeed = vx * nRightX + vz * nRightZ;
          }
        }
      }
    }

    distanceMeters += Math.hypot(x - prevX, z - prevZ);

    // Crest, drop-off & uneven terrain airborne detachment at speed (disabled when collisions are OFF for smooth terrain phase-through)
    if (collisionEnabled && grounded && !isSubmerged && postSpeed > (extremePhysics ? 12 : 14)) {
      const ux = vx / postSpeed;
      const uz = vz / postSpeed;
      const ds = Math.max(1.5, Math.min(8, postSpeed * 0.025));
      const hBack = getGroundHeight(x - ux * ds, z - uz * ds, mapId);
      const hMid = getGroundHeight(x, z, mapId);
      const hFront = getGroundHeight(x + ux * ds, z + uz * ds, mapId);
      const slopeIn = (hMid - hBack) / ds;
      const slopeOut = (hFront - hMid) / ds;
      const kappa = (slopeIn - slopeOut) / ds;
      const crestAccel = postSpeed * postSpeed * kappa;
      const liftThreshold = extremePhysics
        ? 15.5 + spec.downforceCoeff * 2.8
        : 22.0 + spec.downforceCoeff * 4.5;

      let shoulderBumpLift = 0;
      let sideTiltKick = 0;
      if (extremePhysics && !road.onRoad && postSpeed > 22) {
        const rx = -uz;
        const rz = ux;
        const hL = getGroundHeight(x - rx * 1.1, z - rz * 1.1, mapId);
        const hR = getGroundHeight(x + rx * 1.1, z + rz * 1.1, mapId);
        const crossSlope = (hR - hL) / 2.2;
        if (Math.abs(crossSlope) > 0.24) {
          shoulderBumpLift = Math.min(12, Math.abs(crossSlope) * postSpeed * 0.14);
          sideTiltKick = Math.sign(crossSlope) * Math.min(4.8, Math.abs(crossSlope) * postSpeed * 0.075);
        }
      }

      if (crestAccel > liftThreshold || y - hMid > 0.35 || shoulderBumpLift > 3.2) {
        grounded = false;
        const launchVy = Math.max(
          vy,
          postSpeed * Math.max(0, slopeIn) * (extremePhysics ? 1.05 : 0.92) +
            Math.min(22, Math.max(0, (crestAccel - liftThreshold) * (extremePhysics ? 0.19 : 0.14))) +
            shoulderBumpLift,
        );
        vy = Math.min(38, Math.max(2.6, launchVy));
        y = Math.max(y, hMid + 0.14);

        if (extremePhysics) {
          const pitchKick = (slopeIn - slopeOut) * Math.min(2.8, postSpeed * 0.032);
          airPitchRate = Math.max(-7.5, Math.min(7.5, airPitchRate + pitchKick));
          airRollRate = Math.max(-7.5, Math.min(7.5, airRollRate + sideTiltKick + (Math.abs(lateralSpeed) > 6 ? Math.sign(lateralSpeed) * 0.9 : 0)));
        }
      }
    }

    // Mid-air controlled rotational bounce — clamped so car never stands vertically or pierces floor
    if (!grounded && extremePhysics) {
      airPitch = Math.max(-0.32, Math.min(0.32, airPitch + airPitchRate * subDt));
      airRoll = Math.max(-0.36, Math.min(0.36, airRoll + airRollRate * subDt));
      const airAngDamp = Math.exp(-1.6 * subDt);
      airPitchRate *= airAngDamp;
      airRollRate *= airAngDamp;
    }

    const rawGroundY = getGroundHeight(x, z, mapId);
    // Always honor true terrain height beneath the tires so vehicles never drop underneath
    // elevated terrain meshes (e.g. Mountain / Cosmic Frontier) even when prop collisions are OFF.
    const groundY = rawGroundY;
    lastGroundY = groundY;
    const wasAirborne = !grounded;
    const cosmicGravityFactor =
      mapId === 'cosmic_frontier' ? queryCosmicLowGravity(x, z).gravityFactor : 1.0;
    const gravityOverride =
      opts.gravityScale !== null &&
      opts.gravityScale !== undefined &&
      Number.isFinite(opts.gravityScale)
        ? Math.max(0.02, Math.min(4.0, opts.gravityScale))
        : null;
    const effectiveGravityFactor = gravityOverride ?? cosmicGravityFactor;
    if (!grounded || y > groundY + 0.08 || vy > 0.1) {
      vy -= 24.0 * effectiveGravityFactor * subDt;
      y += vy * subDt;
      if (y <= groundY) {
        const impactSpeed = Math.max(0, -vy);
        const absCosP = Math.abs(Math.cos(airPitch));
        const absCosR = Math.abs(Math.cos(airRoll));
        const uprightDot = Math.cos(airPitch) * Math.cos(airRoll);

        if (wasAirborne && impactSpeed > 3.8) {
          maxCollisionImpulse = Math.max(maxCollisionImpulse, impactSpeed * 0.85);
          if (!isSscThrust) {
            bodyPitch = Math.max(-0.075, bodyPitch - Math.min(0.055, impactSpeed * 0.0035));
          }
        }

        if (extremePhysics && wasAirborne) {
          // Firm coilover suspension landing absorption (eliminates rubber-ball hopping)
          if (absCosR < 0.92 || absCosP < 0.92) {
            const tiltSign = Math.sin(airRoll) >= 0 ? 1 : -1;
            const pitchSign = Math.sin(airPitch) >= 0 ? 1 : -1;
            airRollRate -= tiltSign * Math.min(3.5, 1.5 + impactSpeed * 0.12);
            airPitchRate -= pitchSign * Math.min(3.2, 1.4 + impactSpeed * 0.1);
          }
          if (impactSpeed > 28.0) {
            y = groundY + 0.04;
            vy = Math.min(1.4, (impactSpeed - 26) * 0.06);
            grounded = false;
            airPitchRate *= 0.25;
            airRollRate *= 0.25;
          } else {
            y = groundY;
            vy = 0;
            grounded = true;
            airPitchRate *= 0.12;
            airRollRate *= 0.12;
          }
        } else {
          if (wasAirborne && impactSpeed > 32.0) {
            y = groundY + 0.04;
            vy = Math.min(1.2, (impactSpeed - 30) * 0.05);
            grounded = false;
          } else {
            y = groundY;
            vy = 0;
            grounded = true;
          }
        }
      } else {
        grounded = false;
      }
    } else {
      y = groundY;
      vy = 0;
      grounded = true;
      if (extremePhysics) {
        // Always smoothly spring back to level upright on wheels so vehicle never gets stuck tilted or slowed
        const normP = Math.max(-0.32, Math.min(0.32, Math.atan2(Math.sin(airPitch), Math.cos(airPitch))));
        const normR = Math.max(-0.36, Math.min(0.36, Math.atan2(Math.sin(airRoll), Math.cos(airRoll))));
        airPitchRate += (-normP * 20 - airPitchRate * 6.5) * subDt;
        airRollRate += (-normR * 20 - airRollRate * 6.5) * subDt;
        airPitch = Math.max(-0.32, Math.min(0.32, normP + airPitchRate * subDt));
        airRoll = Math.max(-0.36, Math.min(0.36, normR + airRollRate * subDt));
        if (Math.abs(airPitch) < 0.015 && Math.abs(airPitchRate) < 0.08) {
          airPitch = 0;
          airPitchRate = 0;
        }
        if (Math.abs(airRoll) < 0.015 && Math.abs(airRollRate) < 0.08) {
          airRoll = 0;
          airRollRate = 0;
        }
      }
    }
    // Hard safety clamp: vehicle bottom NEVER drops underground beneath terrain surface
    if (y < groundY) {
      y = groundY;
      if (vy < 0) vy = 0;
    }

    const slipAngleRatio =
      absFwd > 8 ? Math.abs(lateralSpeed) / Math.max(4, absFwd) : 0;
    // Anti-stationary-farming: require forward motion (> 12 km/h = 3.33 m/s) AND slip or active steering/drift
    if ((slipAngleRatio > 0.15 || (driftHeld && absFwd > 3.33 && (Math.abs(steerAngle) > 0.02 || Math.abs(angularVelocity) > 0.06))) && grounded && Math.hypot(vx, vz) > 3.33) {
      isDrifting = true;
    }
  }

  const finalSpeedMs = calculateSpeedMs(vx, vz);
  const finalSpeedKmh = calculateSpeedKmh(vx, vz);

  wheelRotation += (forwardSpeed * dt) / spec.wheelRadius;

  const driftAngleDeg =
    finalSpeedMs > 3.33
      ? Math.round(Math.min(75, (Math.atan2(Math.abs(lateralSpeed), Math.max(0.5, Math.abs(forwardSpeed))) * 180) / Math.PI))
      : 0;
  let driftDurationSec = state.driftDurationSec ?? 0;
  let driftCombo = state.driftCombo ?? 1;
  let bestDriftScore = state.bestDriftScore ?? 0;

  if (isDrifting && finalSpeedKmh >= 12) {
    driftDurationSec += dt;
    driftCombo = Math.min(8, 1 + Math.floor(driftDurationSec / 2.2));
    const gain = (Math.abs(lateralSpeed) * 14 + Math.min(600, finalSpeedKmh) * 0.45 + driftAngleDeg * 0.8) * driftCombo * dt;
    currentDriftChain += gain;
    driftScore += gain;
    if (Math.round(currentDriftChain) > bestDriftScore) {
      bestDriftScore = Math.round(currentDriftChain);
    }
  } else {
    driftDurationSec = 0;
    driftCombo = 1;
    if (currentDriftChain > 0) {
      currentDriftChain = Math.max(0, currentDriftChain - 65 * dt);
    }
  }

  const gearScale = maxSpeedKmh / 400;
  let gear = 1;
  if (reverseInput > 0 && forwardSpeed < -0.5) {
    gear = 0;
  } else {
    const gearTopSpeeds = adminEnabled
      ? adminTier === 'adminsss'
        ? [1000000, 4500000, 12000000, 26000000, 46000000, 68000000, 90000000]
        : adminTier === 'admins'
          ? [12000, 55000, 140000, 290000, 510000, 760000, 1000000]
          : [1800, 7500, 18000, 34000, 54000, 78000, 100000]
      : [
          72 * gearScale,
          132 * gearScale,
          192 * gearScale,
          250 * gearScale,
          305 * gearScale,
          358 * gearScale,
          402 * gearScale,
        ];
    for (let g = 0; g < gearTopSpeeds.length; g++) {
      if (finalSpeedKmh <= gearTopSpeeds[g] || g === gearTopSpeeds.length - 1) {
        gear = g + 1;
        break;
      }
    }
  }

  const gearMinKmh =
    gear <= 1
      ? 0
      : adminEnabled
        ? adminTier === 'adminsss'
          ? [0, 850000, 4100000, 11200000, 24500000, 44000000, 65500000][gear - 1]
          : adminTier === 'admins'
            ? [0, 10000, 50000, 132000, 275000, 490000, 730000][gear - 1]
            : [0, 1400, 6800, 16500, 32000, 51000, 75000][gear - 1]
        : [0, 60, 118, 175, 232, 288, 342][gear - 1] * gearScale;
  const gearMaxKmh =
    gear === 0
      ? 95
      : adminEnabled
        ? adminTier === 'adminsss'
          ? [1100000, 4800000, 12600000, 27000000, 47500000, 69500000, 90000000][gear - 1]
          : adminTier === 'admins'
            ? [13000, 58000, 145000, 298000, 520000, 770000, 1000000][gear - 1]
            : [2000, 8000, 19000, 35000, 55000, 79000, 100000][gear - 1]
        : [78, 138, 198, 256, 312, 365, 405][gear - 1] * gearScale;
  const gearProgress = Math.min(
    1,
    Math.max(0, (finalSpeedKmh - gearMinKmh) / Math.max(10, gearMaxKmh - gearMinKmh)),
  );
  const targetRpm =
    spec.idleRpm +
    (spec.maxRpm - spec.idleRpm) * (0.22 + gearProgress * 0.74) +
    throttleInput * 420;
  const rpm = Math.min(spec.maxRpm, state.rpm + (targetRpm - state.rpm) * Math.min(1, 14 * dt));

  const isMoto = spec.vehicleType === 'motorcycle';
  const sensitivityForRoll = isMoto
    ? VehicleController.computeSpeedSensitivity(currentSpeed, adminEnabled)
    : 1;
  const maxSteerForRoll = isMoto
    ? Math.max(
        0.015,
        0.34 * sensitivityForRoll * Math.max(0.35, Math.min(2.1, opts.steeringSensitivity / 10)),
      )
    : 0.34;
  const normalizedMotoSteer = isMoto ? Math.max(-1, Math.min(1, steerAngle / maxSteerForRoll)) : 0;
  const targetPitch = isSscThrust
    ? 0
    : grounded
      ? Math.max(-0.08, Math.min(0.08, -longAccel * (isMoto ? 0.0018 : 0.0012)))
      : Math.max(-0.32, Math.min(0.32, -vy * 0.022));
  const targetRoll = isMoto
    ? grounded
      ? Math.max(
          -0.72,
          Math.min(
            0.72,
            (normalizedMotoSteer * 0.54 +
              angularVelocity * Math.min(1, finalSpeedMs / 14) * 0.42) *
              Math.min(1, finalSpeedMs / 5),
          ),
        )
      : Math.max(-0.45, Math.min(0.45, normalizedMotoSteer * 0.4))
    : Math.max(-0.065, Math.min(0.065, lateralSpeed * 0.0038));
  if (isSscThrust) {
    bodyPitch = 0;
  } else {
    bodyPitch += (targetPitch - bodyPitch) * Math.min(1, (isMoto ? 12 : 10) * dt);
  }
  bodyRoll += (targetRoll - bodyRoll) * Math.min(1, (isMoto ? 11 : 10) * dt);

  const roadBump =
    grounded && !lastOnRoad && finalSpeedMs > 3
      ? Math.sin(distanceMeters * 2.4) * 0.03
      : 0;
  const droop = grounded ? 0 : 0.085;
  const fl = -bodyPitch * 0.7 + bodyRoll * 0.7 + roadBump + droop;
  const fr = -bodyPitch * 0.7 - bodyRoll * 0.7 - roadBump + droop;
  const rl = bodyPitch * 0.7 + bodyRoll * 0.7 - roadBump + droop;
  const rr = bodyPitch * 0.7 - bodyRoll * 0.7 + roadBump + droop;

  const isSupersonic = finalSpeedKmh >= SONIC_THRESHOLD_KMH;
  const thermalHeat =
    finalSpeedKmh > THERMAL_THRESHOLD_KMH
      ? Math.min(1, (finalSpeedKmh - THERMAL_THRESHOLD_KMH) / 5000)
      : 0;
  const hyperdriveActive =
    spec.id === 'hyperdriver_x14' && (throttleInput > 0.1 || nitroActive || finalSpeedKmh > 180);

  return {
    x,
    y: Math.max(lastGroundY, y),
    z,
    vx,
    vy,
    vz,
    heading,
    angularVelocity,
    speedMs: finalSpeedMs,
    speedKmh: finalSpeedKmh,
    forwardSpeedMs: forwardSpeed,
    lateralSpeedMs: lateralSpeed,
    steerAngle,
    gear,
    rpm,
    throttle: throttleInput,
    brakeAmount: brakeInput,
    nitroEnergy,
    nitroActive,
    isDrifting,
    driftScore: Math.round(driftScore),
    currentDriftChain: Math.round(currentDriftChain),
    wheelRotation,
    bodyPitch,
    bodyRoll,
    airPitch: extremePhysics ? airPitch : 0,
    airRoll: extremePhysics ? airRoll : 0,
    airPitchRate: extremePhysics ? airPitchRate : 0,
    airRollRate: extremePhysics ? airRollRate : 0,
    doorsOpen: Boolean(state.doorsOpen && finalSpeedKmh < 15),
    hyperdriveActive,
    suspensionOffset: [fl, fr, rl, rr],
    distanceMeters,
    grounded,
    surface: lastSurface,
    activeHorsepower: activeHp,
    topSpeedReachedKmh: Math.max(state.topSpeedReachedKmh, finalSpeedKmh),
    collisionImpulse: maxCollisionImpulse,
    isSupersonic,
    thermalHeat,
    underwater: anySubmerged,
    steerHoldTime: steerStep.steerHoldTime,
    lastSteerDir: steerStep.lastSteerDir,
    emergencyStopTimer: nextStopTimer,
    airborneJumpCooldown: jumpCooldown,
    driftDurationSec,
    driftCombo,
    driftAngleDeg,
    bestDriftScore,
    speedForceActive: sfActive,
    speedForceRemainingSec: sfRem,
    speedForceCooldownSec: sfCd,
    rocketBoostActive: rocketBoostRequested,
    rocketIgnitionLevel: isSscThrust
      ? Math.max(
          0,
          Math.min(
            1,
            (state.rocketIgnitionLevel ?? 0) +
              ((rocketBoostRequested ? 1.0 : throttleInput > 0 ? 0.78 : Math.min(0.4, finalSpeedKmh / 1400)) -
                (state.rocketIgnitionLevel ?? 0)) *
                Math.min(1, dt * 4.5),
          ),
        )
      : 0,
  };
}

export interface DynamicTrafficBody {
  x: number;
  y?: number;
  z: number;
  vx: number;
  vy?: number;
  vz: number;
  yaw: number;
  yawRate: number;
  mass: number;
  halfW: number;
  halfD: number;
  hitTimer: number;
}

/**
 * True 2D Momentum-Conserving Collision Solver (`p = m * v`):
 * - Uses both vehicle masses, velocities, collision normal & impact lever angle.
 * - Conserves momentum accurately: high-momentum hypercar launches lighter/slower NPCs;
 *   heavy fast-moving vehicles shove slower/lighter vehicles with realistic spin & suspension kick.
 * - Admin Mode phases cleanly through all NPCs with zero collision impulse.
 */
export function resolveNpcCollisions(
  player: VehicleDynamicState,
  agents: DynamicTrafficBody[],
  playerMassKg: number,
  adminEnabled: boolean,
  collisionEnabled = true,
): number {
  if (!collisionEnabled || adminEnabled || agents.length === 0) return 0;

  const playerRadius = 1.24;
  const m1 = Math.max(900, playerMassKg);
  const invM1 = 1 / m1;
  let maxImpulse = 0;

  for (let i = 0; i < agents.length; i++) {
    const a = agents[i];
    const dx = player.x - a.x;
    const dz = player.z - a.z;
    const maxRange = a.halfD + a.halfW + playerRadius + 0.5;
    if (Math.abs(dx) > maxRange || Math.abs(dz) > maxRange) continue;

    const cosY = Math.cos(a.yaw);
    const sinY = Math.sin(a.yaw);
    const lx = dx * cosY - dz * sinY;
    const lz = -dx * sinY - dz * cosY;

    const clampedX = Math.max(-a.halfW, Math.min(a.halfW, lx));
    const clampedZ = Math.max(-a.halfD, Math.min(a.halfD, lz));
    const diffX = lx - clampedX;
    const diffZ = lz - clampedZ;
    const distSq = diffX * diffX + diffZ * diffZ;

    if (distSq >= playerRadius * playerRadius) continue;

    let nLocalX = 0;
    let nLocalZ = 0;
    let penetration = 0;

    if (distSq > 1e-6) {
      const dist = Math.sqrt(distSq);
      nLocalX = diffX / dist;
      nLocalZ = diffZ / dist;
      penetration = playerRadius - dist;
    } else {
      const px = a.halfW - Math.abs(lx);
      const pz = a.halfD - Math.abs(lz);
      if (px < pz) {
        nLocalX = lx >= 0 ? 1 : -1;
        nLocalZ = 0;
        penetration = px + playerRadius;
      } else {
        nLocalX = 0;
        nLocalZ = lz >= 0 ? 1 : -1;
        penetration = pz + playerRadius;
      }
    }

    const nx = nLocalX * cosY - nLocalZ * sinY;
    const nz = -nLocalX * sinY - nLocalZ * cosY;
    const tx = -nz;
    const tz = nx;

    const m2 = Math.max(900, a.mass);
    const invM2 = 1 / m2;
    const invSum = invM1 + invM2;

    // Mass-weighted positional separation (prevents sinking or teleport-snapping)
    const sepPlayer = invM1 / invSum;
    const sepNpc = invM2 / invSum;
    player.x += nx * (penetration + 0.04) * sepPlayer;
    player.z += nz * (penetration + 0.04) * sepPlayer;
    a.x -= nx * (penetration + 0.04) * sepNpc;
    a.z -= nz * (penetration + 0.04) * sepNpc;

    const rvx = player.vx - a.vx;
    const rvz = player.vz - a.vz;
    const vRelN = rvx * nx + rvz * nz;

    if (vRelN < 0) {
      const closingSpeed = -vRelN;
      const vRelT = rvx * tx + rvz * tz;

      // True 2-body momentum magnitudes along collision axis
      const pPlayer = m1 * Math.hypot(player.vx, player.vz);
      const pNpc = m2 * Math.hypot(a.vx, a.vz);
      const momentumRatio = pPlayer / Math.max(1, pPlayer + pNpc);

      // Damped realistic 2-body restitution impulse (no pinball bouncing!)
      const restitution = Math.min(0.36, 0.2 + Math.min(0.16, closingSpeed / 160));
      const normalImpulse = ((1 + restitution) * closingSpeed) / invSum;

      // Tangential friction impulse for glancing-angle deflection
      const frictionImpulse = Math.max(
        -normalImpulse * 0.32,
        Math.min(normalImpulse * 0.32, -vRelT / invSum),
      );

      const jx = normalImpulse * nx + frictionImpulse * tx;
      const jz = normalImpulse * nz + frictionImpulse * tz;

      player.vx += jx * invM1;
      player.vz += jz * invM1;
      a.vx -= jx * invM2;
      a.vz -= jz * invM2;

      // Angular torque proportional to off-center lever arm & momentum ratio
      const leverCross = nLocalX * lz - nLocalZ * lx;
      const torqueSign = Math.sign(leverCross) || 1;
      const leverMag = Math.min(2.2, Math.abs(leverCross) + 0.45);
      const npcSpinDelta = Math.min(9, (normalImpulse * invM2 * leverMag * (0.4 + momentumRatio * 0.6)) * 0.22);
      const playerSpinDelta = Math.min(2.8, (normalImpulse * invM1 * leverMag * (1.2 - momentumRatio * 0.8)) * 0.075);

      a.yawRate = Math.max(-10, Math.min(10, a.yawRate - torqueSign * npcSpinDelta));
      player.angularVelocity = Math.max(
        -3.2,
        Math.min(3.2, player.angularVelocity + torqueSign * playerSpinDelta),
      );

      // Keep player firmly grounded on car-to-car impacts while letting lighter NPCs lift slightly
      if (closingSpeed > 18) {
        a.vy = Math.min(10, Math.max(a.vy ?? 0, closingSpeed * momentumRatio * 0.12));
      }
      if (closingSpeed > 38 && momentumRatio < 0.35) {
        player.vy = Math.max(player.vy, Math.min(1.8, (closingSpeed - 34) * 0.045));
      }

      // Dynamic asymmetric suspension reaction pose on player chassis
      const fwdX = -Math.sin(player.heading);
      const fwdZ = -Math.cos(player.heading);
      const rightX = Math.cos(player.heading);
      const rightZ = -Math.sin(player.heading);
      const impulseFwd = (jx * fwdX + jz * fwdZ) * invM1;
      const impulseRight = (jx * rightX + jz * rightZ) * invM1;
      if (playerMassKg < 9000) {
        player.bodyPitch = Math.max(-0.16, Math.min(0.16, player.bodyPitch - impulseFwd * 0.0042));
      } else {
        player.bodyPitch = 0;
      }
      player.bodyRoll = Math.max(-0.18, Math.min(0.18, player.bodyRoll + impulseRight * 0.0048 + torqueSign * 0.035));

      a.hitTimer = Math.max(a.hitTimer, Math.min(3.4, 1.4 + closingSpeed * 0.04));

      // Sync player velocity scalars immediately
      player.forwardSpeedMs = player.vx * fwdX + player.vz * fwdZ;
      player.lateralSpeedMs = player.vx * rightX + player.vz * rightZ;
      player.speedMs = calculateSpeedMs(player.vx, player.vz);
      player.speedKmh = calculateSpeedKmh(player.vx, player.vz);

      maxImpulse = Math.max(maxImpulse, Math.min(85, (normalImpulse * invM1) * 0.65));
    }
  }

  return maxImpulse;
}

function maxSpeedMsKmhClamp(kmh: number): number {
  return Math.max(0, kmh);
}
