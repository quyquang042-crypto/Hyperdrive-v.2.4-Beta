import { getEffectiveHorsepower, getEffectiveMaxSpeedKmh } from './adminSystem';
import {
  AdminSpeedTier,
  HelicopterFlightStatus,
  HelicopterTelemetry,
  MapId,
  VehicleDynamicState,
  VehicleSpec,
  WeatherType,
} from './types';
import { getGroundHeight } from './worldData';

export interface HelicopterControlInputs {
  /** Cyclic lateral (-1 left strafe, +1 right strafe) */
  moveX: number;
  /** Cyclic longitudinal (-1 backward, +1 forward) */
  moveY: number;
  /** Yaw input (-1 left yaw, +1 right yaw) */
  yawInput: number;
  ascend: boolean;
  descend: boolean;
  boost: boolean;
}

export interface HelicopterRuntimeState {
  engineRunning: boolean;
  rpmPct: number; // 0..100
  hoverAssist: boolean;
  autoTakeoff: boolean;
  autoLand: boolean;
  hullCondition: number; // 0..100
  takeoffTargetAglM: number;
}

export interface HelicopterStepOptions {
  spec: VehicleSpec;
  inputs: HelicopterControlInputs;
  weather: WeatherType;
  adminEnabled: boolean;
  powerBoosted?: boolean;
  adminSpeedTier?: AdminSpeedTier;
  mapId?: MapId;
  steeringSensitivity: number;
  lockedHp?: number | null;
  lockedMaxSpeedKmh?: number | null;
  modeMaxSpeedKmh?: number | null;
  shopSpeedBonusKmh?: number;
  shopHpBonus?: number;
  speedUpgradePct?: number;
  steeringUpgradePct?: number;
  hpUpgradePct?: number;
}

export function createInitialHelicopterRuntime(): HelicopterRuntimeState {
  return {
    engineRunning: false,
    rpmPct: 0,
    hoverAssist: true,
    autoTakeoff: false,
    autoLand: false,
    hullCondition: 100,
    takeoffTargetAglM: 12,
  };
}

export function getHelicopterDefaultTelemetry(): HelicopterTelemetry {
  return {
    engineRunning: false,
    rpmPct: 0,
    altitudeAglM: 0,
    altitudeAslM: 0,
    verticalSpeedMs: 0,
    hoverAssist: true,
    autoTakeoff: false,
    autoLand: false,
    flightStatus: 'grounded',
    hullCondition: 100,
  };
}

/**
 * Independent 6-DoF helicopter flight physics:
 * - Vertical takeoff, smooth landing (no bouncing/clipping), stable hovering
 * - Forward/back, lateral strafe, yaw rotation with inertia, gravity, and aerodynamic drag
 * - Respects vehicle max airspeed (1,500 km/h) + lock speed / admin caps
 */
export function stepHelicopterPhysics(
  state: VehicleDynamicState,
  runtime: HelicopterRuntimeState,
  dt: number,
  opts: HelicopterStepOptions,
): { state: VehicleDynamicState; runtime: HelicopterRuntimeState } {
  const safeDt = Math.max(0, Math.min(0.05, dt));
  const mapId = opts.mapId ?? 'horizon_valley';

  if (safeDt <= 0.00001) {
    return { state, runtime };
  }

  let {
    x,
    y,
    z,
    vx,
    vy,
    vz,
    heading,
    angularVelocity,
    airPitch,
    airRoll,
    nitroEnergy,
    distanceMeters,
    topSpeedReachedKmh,
  } = state;

  let engineRunning = runtime.engineRunning;
  let rpmPct = runtime.rpmPct;
  const hoverAssist = runtime.hoverAssist;
  let autoTakeoff = runtime.autoTakeoff;
  let autoLand = runtime.autoLand;
  let hullCondition = runtime.hullCondition;
  const takeoffTargetAglM = runtime.takeoffTargetAglM > 4 ? runtime.takeoffTargetAglM : 12;

  const groundY = getGroundHeight(x, z, mapId);
  const aglBefore = Math.max(0, y - groundY);
  const wasAirborne = aglBefore > 0.14;

  // Cancel auto-modes when pilot issues conflicting manual vertical/cyclic inputs
  if (opts.inputs.descend) {
    autoTakeoff = false;
  }
  if (opts.inputs.ascend) {
    autoLand = false;
    if (!engineRunning) engineRunning = true;
  }
  if (autoTakeoff && !engineRunning) {
    engineRunning = true;
  }
  if (autoLand && !engineRunning) {
    autoLand = false;
  }

  // Clamp joystick & directional inputs
  const stickX = Math.max(-1, Math.min(1, opts.inputs.moveX));
  const stickY = Math.max(-1, Math.min(1, opts.inputs.moveY));
  const hasCyclicInput = Math.hypot(stickX, stickY) > 0.06;
  const yawCmd = Math.max(-1, Math.min(1, opts.inputs.yawInput));

  // Rotor spool curve: spins up to 100% (~2.4s) when engine running, gently coasts down when off
  const boostActive = opts.inputs.boost && nitroEnergy > 1 && engineRunning && rpmPct > 55;
  if (boostActive) {
    nitroEnergy = Math.max(0, nitroEnergy - 12 * safeDt);
  } else {
    nitroEnergy = Math.min(100, nitroEnergy + 7.5 * safeDt);
  }

  const targetRpm = engineRunning ? (boostActive ? 100 : 94) : 0;
  const spoolRate = engineRunning ? 60 : 24;
  if (rpmPct < targetRpm) {
    rpmPct = Math.min(targetRpm, rpmPct + spoolRate * safeDt);
  } else if (rpmPct > targetRpm) {
    rpmPct = Math.max(targetRpm, rpmPct - spoolRate * safeDt);
  }

  // Authority & Effective Power / Speed limits
  const shopBonusKmh = opts.adminEnabled ? 0 : (opts.shopSpeedBonusKmh ?? 0);
  const shopBonusHp = opts.adminEnabled ? 0 : (opts.shopHpBonus ?? 0);
  const speedUpgradePct = opts.adminEnabled ? 0 : Math.max(0, Math.min(100, opts.speedUpgradePct ?? 0));
  const hpUpgradePct = opts.adminEnabled ? 0 : Math.max(0, Math.min(100, opts.hpUpgradePct ?? 0));
  const steeringUpgradePct = Math.max(0, Math.min(100, opts.steeringUpgradePct ?? 0));

  let effectiveMaxSpeedKmh = getEffectiveMaxSpeedKmh(
    opts.spec.maxSpeedKmh * (1 + speedUpgradePct / 100) + shopBonusKmh,
    opts.adminEnabled,
    opts.adminSpeedTier ?? 'admin',
    opts.spec.id,
  );
  if (
    typeof opts.lockedMaxSpeedKmh === 'number' &&
    Number.isFinite(opts.lockedMaxSpeedKmh) &&
    opts.lockedMaxSpeedKmh >= 10
  ) {
    const allowedCeiling = opts.adminEnabled
      ? effectiveMaxSpeedKmh
      : Math.min(opts.spec.maxSpeedKmh + shopBonusKmh, effectiveMaxSpeedKmh);
    effectiveMaxSpeedKmh = Math.min(allowedCeiling, opts.lockedMaxSpeedKmh);
  }
  if (
    !opts.adminEnabled &&
    typeof opts.modeMaxSpeedKmh === 'number' &&
    Number.isFinite(opts.modeMaxSpeedKmh) &&
    opts.modeMaxSpeedKmh > 0
  ) {
    effectiveMaxSpeedKmh = Math.min(effectiveMaxSpeedKmh, opts.modeMaxSpeedKmh);
  }
  const maxSpeedMs = Math.max(5, effectiveMaxSpeedKmh / 3.6);

  let effectiveHp = getEffectiveHorsepower(
    opts.spec.horsepower * (1 + hpUpgradePct / 100) + shopBonusHp,
    opts.adminEnabled,
    Boolean(opts.powerBoosted),
    opts.adminSpeedTier ?? 'admin',
    1,
    opts.spec.id,
  );
  if (
    typeof opts.lockedHp === 'number' &&
    Number.isFinite(opts.lockedHp) &&
    opts.lockedHp >= 100
  ) {
    effectiveHp = opts.lockedHp;
  }

  // Acceleration thrust scales cleanly with rotor lift authority and horsepower
  const liftAuthority = Math.max(0, Math.min(1, (rpmPct - 52) / 36));
  const hpFactor = Math.max(0.7, Math.min(8, Math.pow(effectiveHp / Math.max(500, opts.spec.horsepower), 0.45)));
  const boostMult = boostActive ? 1.55 : 1.0;

  // Vertical Physics (Gravity + Rotor Collective Lift + Hover Assist)
  const gravity = 14.2;
  let targetClimbRate = 0;
  let usingVerticalAssist = false;

  if (autoTakeoff) {
    if (rpmPct >= 70) {
      const aglErr = takeoffTargetAglM - aglBefore;
      if (aglErr <= 0.4) {
        autoTakeoff = false;
        targetClimbRate = 0;
      } else {
        targetClimbRate = Math.max(0.6, Math.min(14, aglErr * 1.35));
      }
      usingVerticalAssist = true;
    }
  } else if (autoLand) {
    if (aglBefore <= 0.08 && Math.abs(vy) <= 0.8) {
      autoLand = false;
      vy = 0;
      y = groundY;
    } else {
      // Smoothly slow vertical descent near skids touchdown so zero bouncing occurs
      targetClimbRate = aglBefore > 12 ? -14 : aglBefore > 3 ? -6.5 : -2.1;
      usingVerticalAssist = true;
    }
  } else if (opts.inputs.ascend && liftAuthority > 0.15) {
    targetClimbRate = (boostActive ? 34 : 24) * liftAuthority;
    usingVerticalAssist = true;
  } else if (opts.inputs.descend) {
    targetClimbRate = aglBefore > 4 ? -22 : -8.5;
    usingVerticalAssist = true;
  } else if (hoverAssist && liftAuthority > 0.65 && wasAirborne) {
    targetClimbRate = 0;
    usingVerticalAssist = true;
  }

  if (!engineRunning || rpmPct < 60) {
    // Insufficient rotor lift -> gravity pulls craft down smoothly
    const partialLift = (rpmPct / 65) * gravity * 0.45;
    vy += (partialLift - gravity) * safeDt;
    if (aglBefore <= 0.05 && vy < 0) vy = 0;
  } else if (usingVerticalAssist) {
    const gain = opts.inputs.ascend || opts.inputs.descend ? 6.5 : 8.5;
    vy += (targetClimbRate - vy) * Math.min(1, gain * safeDt);
  } else {
    // Manual collective idle (slight natural sink unless hovering)
    vy += (-1.2 - vy * 0.65) * safeDt;
  }

  // Forward / Right basis vectors (heading = 0 -> facing North -Z)
  const sinH = Math.sin(heading);
  const cosH = Math.cos(heading);
  const fwdX = -sinH;
  const fwdZ = -cosH;
  const rightX = cosH;
  const rightZ = -sinH;

  // Yaw Rotation (scaled by steeringSensitivity)
  const sensScale = Math.max(0.45, Math.min(3.2, (opts.steeringSensitivity / 10) * (1 + steeringUpgradePct / 100)));
  const maxYawRate = (wasAirborne ? 1.95 : 0.4) * sensScale;
  const targetYawRate = -yawCmd * maxYawRate;
  angularVelocity += (targetYawRate - angularVelocity) * Math.min(1, 7.5 * safeDt);
  if (Math.abs(yawCmd) < 0.05 && Math.abs(angularVelocity) < 0.01) {
    angularVelocity = 0;
  }
  heading += angularVelocity * safeDt;

  // Horizontal Flight Thrust (only lifts / translates meaningfully when airborne or spool >= 70%)
  const airControlAuthority = wasAirborne ? liftAuthority : Math.max(0, (rpmPct - 74) / 26) * 0.25;
  const horizAccel = 95 * hpFactor * boostMult * airControlAuthority;
  const strafeAccel = 56 * hpFactor * boostMult * airControlAuthority;

  const thrustFwd = stickY * horizAccel;
  const thrustRight = stickX * strafeAccel;

  vx += (fwdX * thrustFwd + rightX * thrustRight) * safeDt;
  vz += (fwdZ * thrustFwd + rightZ * thrustRight) * safeDt;

  // Aerodynamic drag & hover position-hold damping
  const weatherDrag = opts.weather === 'rain' ? 1.12 : opts.weather === 'fog' ? 1.04 : 1.0;
  const baseDragRate = wasAirborne
    ? hasCyclicInput
      ? 0.22 * weatherDrag
      : hoverAssist
        ? 2.85 * weatherDrag
        : 0.45 * weatherDrag
    : 7.5; // Skid friction on ground

  const dragFactor = Math.exp(-baseDragRate * safeDt);
  vx *= dragFactor;
  vz *= dragFactor;
  if (!hasCyclicInput && Math.hypot(vx, vz) < 0.08) {
    vx = 0;
    vz = 0;
  }

  // Clamp horizontal airspeed to effective max speed
  const horizSpeedMs = Math.hypot(vx, vz);
  if (horizSpeedMs > maxSpeedMs) {
    const ratio = maxSpeedMs / horizSpeedMs;
    vx *= ratio;
    vz *= ratio;
  }

  // World position integration
  const prevX = x;
  const prevZ = z;
  x += vx * safeDt;
  y += vy * safeDt;
  z += vz * safeDt;

  // Ceiling safety (avoid floating into numeric infinity while allowing high-altitude flight up to 3,500m)
  const newGroundY = getGroundHeight(x, z, mapId);
  if (y > newGroundY + 3500) {
    y = newGroundY + 3500;
    if (vy > 0) vy = 0;
  }

  // Authoritative Ground Contact: clean skid touchdown with ZERO bouncing or clipping
  let grounded = false;
  if (y <= newGroundY) {
    const impactSpeedDown = Math.max(0, -vy);
    if (impactSpeedDown > 15 && wasAirborne) {
      const dmg = Math.min(28, (impactSpeedDown - 15) * 1.4);
      hullCondition = Math.max(10, Math.round((hullCondition - dmg) * 10) / 10);
    }
    y = newGroundY;
    vy = 0;
    grounded = true;
    autoLand = false;
    // Extra skid settling friction when skids touch terrain
    vx *= Math.exp(-9.0 * safeDt);
    vz *= Math.exp(-9.0 * safeDt);
    if (Math.hypot(vx, vz) < 0.12) {
      vx = 0;
      vz = 0;
    }
  }

  const aglAfter = Math.max(0, y - newGroundY);

  // Decompose body-relative forward & lateral speeds for HUD & banking angles
  const nSinH = Math.sin(heading);
  const nCosH = Math.cos(heading);
  const nFwdX = -nSinH;
  const nFwdZ = -nCosH;
  const nRightX = nCosH;
  const nRightZ = -nSinH;

  const forwardSpeedMs = vx * nFwdX + vz * nFwdZ;
  const lateralSpeedMs = vx * nRightX + vz * nRightZ;

  // Dynamic visual Pitch & Roll (tilts nose forward on forward flight, banks into turns & strafe)
  const speedNorm = Math.min(1, Math.hypot(vx, vz) / 140);
  const targetPitch = grounded
    ? 0
    : -(stickY * 0.24 + (forwardSpeedMs / Math.max(30, maxSpeedMs * 0.5)) * 0.16) * (0.7 + 0.3 * speedNorm);
  const targetRoll = grounded
    ? 0
    : -(stickX * 0.26 - angularVelocity * 0.18);

  const clampedPitch = Math.max(-0.42, Math.min(0.42, targetPitch));
  const clampedRoll = Math.max(-0.48, Math.min(0.48, targetRoll));

  airPitch += (clampedPitch - airPitch) * Math.min(1, 7.0 * safeDt);
  airRoll += (clampedRoll - airRoll) * Math.min(1, 7.0 * safeDt);

  const stepDist = Math.hypot(x - prevX, z - prevZ);
  distanceMeters += stepDist;

  const totalSpeedMs = Math.hypot(vx, vz, vy * 0.35);
  const speedKmh = totalSpeedMs * 3.6;
  if (speedKmh > topSpeedReachedKmh) {
    topSpeedReachedKmh = speedKmh;
  }

  let flightStatus: HelicopterFlightStatus = 'grounded';
  if (autoTakeoff) {
    flightStatus = 'taking_off';
  } else if (autoLand) {
    flightStatus = 'landing';
  } else if (!grounded || aglAfter > 0.25) {
    flightStatus = speedKmh >= 45 ? 'cruising' : 'hovering';
  } else if (engineRunning || rpmPct > 5) {
    flightStatus = 'spooling';
  }

  const telemetry: HelicopterTelemetry = {
    engineRunning,
    rpmPct: Math.round(rpmPct * 10) / 10,
    altitudeAglM: Math.round(aglAfter * 10) / 10,
    altitudeAslM: Math.round(y * 10) / 10,
    verticalSpeedMs: Math.round(vy * 10) / 10,
    hoverAssist,
    autoTakeoff,
    autoLand,
    flightStatus,
    hullCondition,
  };

  const nextState: VehicleDynamicState = {
    ...state,
    x,
    y,
    z,
    vx,
    vy,
    vz,
    heading,
    angularVelocity,
    speedMs: totalSpeedMs,
    speedKmh,
    forwardSpeedMs,
    lateralSpeedMs,
    steerAngle: -yawCmd * 0.35,
    gear: grounded ? 0 : Math.min(7, Math.max(1, Math.ceil((speedKmh / 1500) * 7))),
    rpm: Math.round(opts.spec.idleRpm + (rpmPct / 100) * (opts.spec.maxRpm - opts.spec.idleRpm)),
    throttle: Math.min(1, Math.hypot(stickX, stickY) + (opts.inputs.ascend ? 0.5 : 0)),
    brakeAmount: opts.inputs.descend ? 1 : 0,
    nitroEnergy,
    nitroActive: boostActive,
    isDrifting: false,
    currentDriftChain: 0,
    bodyPitch: airPitch,
    bodyRoll: airRoll,
    airPitch,
    airRoll,
    airPitchRate: 0,
    airRollRate: 0,
    suspensionOffset: [0, 0, 0, 0],
    distanceMeters,
    grounded,
    surface: grounded ? 'skids' : 'airspace',
    activeHorsepower: effectiveHp,
    topSpeedReachedKmh,
    collisionImpulse: 0,
    isSupersonic: speedKmh >= 1235,
    thermalHeat: Math.max(0, Math.min(1, (speedKmh - 1200) / 3000)),
    underwater: false,
    helicopter: telemetry,
  };

  return {
    state: nextState,
    runtime: {
      engineRunning,
      rpmPct,
      hoverAssist,
      autoTakeoff,
      autoLand,
      hullCondition,
      takeoffTargetAglM,
    },
  };
}
