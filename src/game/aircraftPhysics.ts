import { getEffectiveHorsepower, getEffectiveMaxSpeedKmh } from './adminSystem';
import {
  AdminSpeedTier,
  AircraftFlightStatus,
  AircraftTelemetry,
  MapId,
  VehicleDynamicState,
  VehicleSpec,
  WeatherType,
} from './types';
import { NASA_X43_MAX_SPEED_KMH } from './vehiclesData';
import { getGroundHeight } from './worldData';

export interface AircraftControlInputs {
  /** Roll / lateral bank (-1 left, +1 right) */
  moveX: number;
  /** Pitch / elevator (-1 nose down, +1 nose up) */
  moveY: number;
  /** Rudder yaw (-1 left, +1 right) */
  yawInput: number;
  throttleUp: boolean;
  throttleDown: boolean;
  ascend: boolean;
  descend: boolean;
  boost: boolean;
}

export interface AircraftRuntimeState {
  engineRunning: boolean;
  throttlePct: number; // 0..100
  landingGearProgress: number; // 1 = extended, 0 = retracted
  stabilityAssist: boolean;
  autoTakeoff: boolean;
  autoLand: boolean;
  takeoffTargetAglM: number;
}

export interface AircraftStepOptions {
  spec: VehicleSpec;
  inputs: AircraftControlInputs;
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

export function createInitialAircraftRuntime(): AircraftRuntimeState {
  return {
    engineRunning: true,
    throttlePct: 0,
    landingGearProgress: 1,
    stabilityAssist: true,
    autoTakeoff: false,
    autoLand: false,
    takeoffTargetAglM: 42,
  };
}

export function getAircraftDefaultTelemetry(): AircraftTelemetry {
  return {
    engineRunning: true,
    throttlePct: 0,
    mach: 0,
    altitudeAglM: 0,
    altitudeAslM: 0,
    verticalSpeedMs: 0,
    pitchDeg: 0,
    rollDeg: 0,
    stabilityAssist: true,
    autoTakeoff: false,
    autoLand: false,
    landingGearDown: true,
    flightStatus: 'grounded',
    scramjetActive: false,
    afterburnerIntensity: 0,
    atmosphericHeat: 0,
  };
}

/**
 * Dedicated fixed-wing / hypersonic scramjet aircraft flight physics for NASA X-43:
 * - Runway/ground takeoff roll -> liftoff -> altitude & pitch/roll/yaw control
 * - Smooth landing flare & touchdown with zero bouncing or clipping
 * - Exact 12,000 km/h (Mach 9.7) ceiling in normal gameplay (unaffected by shop bonuses)
 */
export function stepAircraftPhysics(
  state: VehicleDynamicState,
  runtime: AircraftRuntimeState,
  dt: number,
  opts: AircraftStepOptions,
): { state: VehicleDynamicState; runtime: AircraftRuntimeState } {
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
  let throttlePct = runtime.throttlePct;
  let landingGearProgress = runtime.landingGearProgress;
  const stabilityAssist = runtime.stabilityAssist;
  let autoTakeoff = runtime.autoTakeoff;
  let autoLand = runtime.autoLand;
  const takeoffTargetAglM = runtime.takeoffTargetAglM > 8 ? runtime.takeoffTargetAglM : 42;

  const groundY = getGroundHeight(x, z, mapId);
  const aglBefore = Math.max(0, y - groundY);
  const wasAirborne = aglBefore > 0.22;

  const stickX = Math.max(-1, Math.min(1, opts.inputs.moveX));
  const stickY = Math.max(-1, Math.min(1, opts.inputs.moveY));

  // Cancel conflicting auto-modes when pilot takes manual vertical control
  if (opts.inputs.descend || (wasAirborne && stickY < -0.25)) {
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

  // Authoritative Max Speed Cap:
  // In normal gameplay, NASA X-43 max speed is STRICTLY 12,000 km/h (ignores shopSpeedBonusKmh).
  const isNasaX43 = opts.spec.id === 'nasa_x43';
  const shopBonusKmh = opts.adminEnabled || isNasaX43 ? 0 : (opts.shopSpeedBonusKmh ?? 0);
  const shopBonusHp = opts.adminEnabled ? 0 : (opts.shopHpBonus ?? 0);
  const speedUpgradePct = opts.adminEnabled ? 0 : Math.max(0, Math.min(100, opts.speedUpgradePct ?? 0));
  const hpUpgradePct = opts.adminEnabled ? 0 : Math.max(0, Math.min(100, opts.hpUpgradePct ?? 0));
  const steeringUpgradePct = Math.max(0, Math.min(100, opts.steeringUpgradePct ?? 0));

  let effectiveMaxSpeedKmh = opts.adminEnabled
    ? getEffectiveMaxSpeedKmh(
        opts.spec.maxSpeedKmh,
        true,
        opts.adminSpeedTier ?? 'admin',
        opts.spec.id,
      )
    : isNasaX43
      ? NASA_X43_MAX_SPEED_KMH * (1 + speedUpgradePct / 100)
      : opts.spec.maxSpeedKmh * (1 + speedUpgradePct / 100) + shopBonusKmh;

  if (
    typeof opts.lockedMaxSpeedKmh === 'number' &&
    Number.isFinite(opts.lockedMaxSpeedKmh) &&
    opts.lockedMaxSpeedKmh >= 10
  ) {
    effectiveMaxSpeedKmh = Math.min(effectiveMaxSpeedKmh, opts.lockedMaxSpeedKmh);
  }
  if (
    !opts.adminEnabled &&
    typeof opts.modeMaxSpeedKmh === 'number' &&
    Number.isFinite(opts.modeMaxSpeedKmh) &&
    opts.modeMaxSpeedKmh > 0
  ) {
    effectiveMaxSpeedKmh = Math.min(effectiveMaxSpeedKmh, opts.modeMaxSpeedKmh);
  }
  const maxSpeedMs = Math.max(10, effectiveMaxSpeedKmh / 3.6);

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

  // Throttle & Scramjet Afterburner control
  const boostActive =
    opts.inputs.boost && nitroEnergy > 1 && engineRunning && (throttlePct > 25 || opts.inputs.throttleUp);
  if (boostActive) {
    nitroEnergy = Math.max(0, nitroEnergy - 11 * safeDt);
  } else {
    nitroEnergy = Math.min(100, nitroEnergy + 8 * safeDt);
  }

  if (!engineRunning) {
    throttlePct = Math.max(0, throttlePct - 48 * safeDt);
  } else if (autoTakeoff) {
    throttlePct = Math.min(100, throttlePct + 115 * safeDt);
  } else if (autoLand) {
    const targetLandThrottle = aglBefore > 5 ? 18 : 0;
    throttlePct += (targetLandThrottle - throttlePct) * Math.min(1, 3.2 * safeDt);
  } else if (opts.inputs.throttleUp || boostActive) {
    throttlePct = Math.min(100, throttlePct + (boostActive ? 115 : 82) * safeDt);
  } else if (opts.inputs.throttleDown) {
    throttlePct = Math.max(0, throttlePct - 76 * safeDt);
  } else if (!wasAirborne) {
    // Gentle coast down when idle on runway
    throttlePct = Math.max(0, throttlePct - 24 * safeDt);
  } else {
    // Airborne flight maintains smooth cruise throttle floor so fixed-wing flight feels responsive
    throttlePct = Math.max(18, throttlePct);
  }

  const throttleNorm = Math.max(0, Math.min(1, throttlePct / 100));
  const currHorizSpeedMs = Math.hypot(vx, vz);

  // Decompose current forward / lateral basis
  const sinH = Math.sin(heading);
  const cosH = Math.cos(heading);
  const fwdX = -sinH;
  const fwdZ = -cosH;

  // Steering & Banking Attitude
  const sensScale = Math.max(0.45, Math.min(3.2, (opts.steeringSensitivity / 10) * (1 + steeringUpgradePct / 100)));
  const rollCmd = stickX;
  const yawCmd = Math.max(-1, Math.min(1, opts.inputs.yawInput));

  // Target Roll (bank left/right in air; stays level on ground)
  const targetRoll = wasAirborne
    ? -rollCmd * 0.72
    : 0;
  if (wasAirborne && Math.abs(rollCmd) > 0.04) {
    airRoll += (targetRoll - airRoll) * Math.min(1, 5.2 * safeDt);
  } else if (stabilityAssist || !wasAirborne) {
    airRoll += (0 - airRoll) * Math.min(1, (wasAirborne ? 4.4 : 10.0) * safeDt);
  } else {
    airRoll += (targetRoll - airRoll) * Math.min(1, 2.5 * safeDt);
  }
  airRoll = Math.max(-0.82, Math.min(0.82, airRoll));

  // Turn Rate: aerodynamic bank-to-turn + direct yaw rudder + ground nosewheel steering
  const bankTurnRate = wasAirborne ? Math.sin(airRoll) * 1.45 * sensScale : 0;
  const rudderTurnRate = -yawCmd * (wasAirborne ? 0.92 : 1.05) * sensScale;
  const targetAngularVel = bankTurnRate + rudderTurnRate;
  angularVelocity += (targetAngularVel - angularVelocity) * Math.min(1, 7.2 * safeDt);
  if (Math.abs(rollCmd) < 0.04 && Math.abs(yawCmd) < 0.04 && Math.abs(angularVelocity) < 0.008) {
    angularVelocity = 0;
  }
  heading += angularVelocity * safeDt;

  // Target Pitch (climb / dive / takeoff flare / auto-level)
  let targetPitch = 0;
  if (autoTakeoff) {
    const aglErr = takeoffTargetAglM - aglBefore;
    targetPitch = currHorizSpeedMs > 32 ? Math.min(0.28, Math.max(0.04, aglErr * 0.012)) : 0.04;
  } else if (autoLand) {
    targetPitch = aglBefore < 8 ? 0.055 : -0.09; // Gentle flare before touchdown
  } else if (opts.inputs.ascend) {
    targetPitch = 0.28;
  } else if (opts.inputs.descend) {
    targetPitch = -0.26;
  } else if (Math.abs(stickY) > 0.06 && (wasAirborne || currHorizSpeedMs > 42)) {
    targetPitch = stickY * 0.34;
  } else if (stabilityAssist) {
    targetPitch = 0;
  }

  const pitchRate = wasAirborne ? 4.8 : 6.0;
  airPitch += (targetPitch - airPitch) * Math.min(1, pitchRate * safeDt);
  airPitch = Math.max(-0.48, Math.min(0.48, airPitch));

  // Forward Thrust & Scramjet Acceleration Curve
  // Crisp Pegasus/booster low-speed runway punch -> explosive Mach 1..9.7 scramjet ram compression!
  const hpFactor = Math.max(0.85, Math.min(8, Math.pow(effectiveHp / 18500, 0.45)));
  const boostMult = boostActive ? 1.65 : 1.0;
  const machCurr = (currHorizSpeedMs * 3.6) / 1235;
  const lowSpeedBooster = machCurr < 1.2 ? 1.45 : 1.0;
  const scramjetRamp = machCurr >= 1.0 ? 1.0 + Math.min(1.85, (machCurr - 1.0) * 0.34) : 1.0;

  // Thrust curve balances crisp acceleration from 0 -> 12,000 km/h while holding top speed stably
  const maxHorizAccel = 560 * hpFactor * boostMult * lowSpeedBooster * scramjetRamp;
  const thrustAccel = engineRunning ? throttleNorm * maxHorizAccel : 0;

  // Forward flight direction vector after updated heading
  const nSinH = Math.sin(heading);
  const nCosH = Math.cos(heading);
  const nFwdX = -nSinH;
  const nFwdZ = -nCosH;

  // Align horizontal velocity cleanly toward nose heading (aerodynamic weathercock stability)
  const alignRate = wasAirborne ? 4.8 : 9.5;
  const speedAlongHeading = vx * nFwdX + vz * nFwdZ;
  const targetAlignVx = nFwdX * Math.max(0, speedAlongHeading);
  const targetAlignVz = nFwdZ * Math.max(0, speedAlongHeading);
  vx += (targetAlignVx - vx) * Math.min(1, alignRate * safeDt);
  vz += (targetAlignVz - vz) * Math.min(1, alignRate * safeDt);

  vx += nFwdX * thrustAccel * safeDt;
  vz += nFwdZ * thrustAccel * safeDt;

  // Airbrakes & Aerodynamic Drag
  const weatherDrag = opts.weather === 'rain' ? 1.06 : opts.weather === 'fog' ? 1.02 : 1.0;
  const airbrakeDrag = opts.inputs.throttleDown ? (wasAirborne ? 1.45 : 3.2) : 0;
  // Natural aerodynamic drag balances thrust near maxSpeedMs so top speed hits exact cap smoothly
  const naturalDrag = engineRunning && throttleNorm > 0.05 ? 0.048 * weatherDrag : 0.24 * weatherDrag;
  const groundRollFriction = wasAirborne ? 0 : throttleNorm < 0.05 ? 0.85 : 0.05;
  const totalDrag = naturalDrag + airbrakeDrag + groundRollFriction;

  const dragFactor = Math.exp(-totalDrag * safeDt);
  vx *= dragFactor;
  vz *= dragFactor;

  if (!engineRunning || (throttleNorm <= 0.02 && opts.inputs.throttleDown)) {
    if (Math.hypot(vx, vz) < 0.35 && !wasAirborne) {
      vx = 0;
      vz = 0;
    }
  }

  // Clamp horizontal speed strictly to maxSpeedMs
  const horizAfterThrust = Math.hypot(vx, vz);
  if (horizAfterThrust > maxSpeedMs) {
    const ratio = maxSpeedMs / horizAfterThrust;
    vx *= ratio;
    vz *= ratio;
  }

  // Vertical Physics (Aerodynamic Wing Lift + Pitch Climb + Auto-Takeoff / Auto-Land)
  const finalHorizSpeed = Math.hypot(vx, vz);
  const liftReadiness = Math.max(0, Math.min(1, (finalHorizSpeed - 28) / 55)); // ~100 -> 300 km/h
  let targetVy = 0;

  if (autoTakeoff) {
    if (aglBefore >= takeoffTargetAglM - 1.0) {
      autoTakeoff = false;
      targetVy = 0;
    } else if (finalHorizSpeed >= 36 || aglBefore > 0.5) {
      const aglErr = takeoffTargetAglM - aglBefore;
      targetVy = Math.max(5.5, Math.min(30, aglErr * 1.25));
    } else {
      targetVy = 0;
    }
    vy += (targetVy - vy) * Math.min(1, 5.2 * safeDt);
  } else if (autoLand) {
    if (aglBefore <= 0.14 && Math.abs(vy) <= 1.2) {
      autoLand = false;
      vy = 0;
      y = groundY;
    } else {
      targetVy = aglBefore > 16 ? -18 : aglBefore > 4 ? -6.5 : -1.9;
      vy += (targetVy - vy) * Math.min(1, 5.5 * safeDt);
    }
  } else if (wasAirborne || (liftReadiness > 0.55 && (opts.inputs.ascend || stickY > 0.15))) {
    // Airborne climb/glide driven by airspeed * sin(airPitch) + climb inputs
    const climbAssist = opts.inputs.ascend ? 38 : opts.inputs.descend ? -34 : 0;
    const pitchClimb = Math.sin(airPitch) * Math.max(55, finalHorizSpeed * 0.28);
    // Slight stall sink only if airspeed drops very low
    const stallGravity = liftReadiness < 0.45 ? (1 - liftReadiness / 0.45) * -14 : 0;
    targetVy = climbAssist !== 0 ? climbAssist : pitchClimb + stallGravity;
    vy += (targetVy - vy) * Math.min(1, 4.6 * safeDt);
  } else {
    // Grounded runway roll
    vy = Math.min(0, vy);
  }

  // World position integration
  const prevX = x;
  const prevZ = z;
  x += vx * safeDt;
  y += vy * safeDt;
  z += vz * safeDt;

  // Altitude ceiling (6,000 m AGL ceiling for supersonic high-altitude cruise)
  const newGroundY = getGroundHeight(x, z, mapId);
  if (y > newGroundY + 6000) {
    y = newGroundY + 6000;
    if (vy > 0) vy = 0;
  }

  // Clean bounce-free ground contact
  let grounded = false;
  if (y <= newGroundY) {
    y = newGroundY;
    vy = 0;
    grounded = true;
    autoLand = false;
    airRoll = 0;
    if (airPitch < 0) airPitch = 0;
  }

  const aglAfter = Math.max(0, y - newGroundY);

  // Automatic Landing Gear extension near ground / during autoLand
  const shouldExtendGear = grounded || autoLand || aglAfter < 11.5;
  const gearTarget = shouldExtendGear ? 1 : 0;
  landingGearProgress += (gearTarget - landingGearProgress) * Math.min(1, 3.6 * safeDt);

  // Ensure total 3D speed strictly obeys maxSpeedMs (exact 12,000 km/h cap in normal gameplay)
  const rawTotalSpeedMs = Math.hypot(vx, vy, vz);
  if (rawTotalSpeedMs > maxSpeedMs) {
    const sRatio = maxSpeedMs / rawTotalSpeedMs;
    vx *= sRatio;
    vy *= sRatio;
    vz *= sRatio;
  }

  const forwardSpeedMs = vx * nFwdX + vz * nFwdZ;
  const lateralSpeedMs = vx * nCosH + vz * -nSinH;
  const totalSpeedMs = Math.min(maxSpeedMs, Math.hypot(vx, vy * 0.25, vz));
  const speedKmh = Math.min(effectiveMaxSpeedKmh, totalSpeedMs * 3.6);
  const mach = speedKmh / 1235;

  if (speedKmh > topSpeedReachedKmh) {
    topSpeedReachedKmh = speedKmh;
  }
  distanceMeters += Math.hypot(x - prevX, z - prevZ);

  const atmosphericHeat = mach >= 2.5 ? Math.min(1, (mach - 2.5) / 7.2) : 0;
  const scramjetActive = engineRunning && (mach >= 1.0 || boostActive);
  const afterburnerIntensity = engineRunning
    ? Math.min(1.35, throttleNorm * (boostActive ? 1.35 : 0.95) + (mach >= 3 ? 0.25 : 0))
    : 0;

  let flightStatus: AircraftFlightStatus = 'grounded';
  if (autoLand) {
    flightStatus = 'landing';
  } else if (autoTakeoff || (!grounded && aglAfter < 16 && vy > 1.5)) {
    flightStatus = 'climbing';
  } else if (grounded) {
    flightStatus = speedKmh > 12 ? 'takeoff_roll' : 'grounded';
  } else if (mach >= 5.0) {
    flightStatus = 'hypersonic';
  } else if (vy > 4.5) {
    flightStatus = 'climbing';
  } else {
    flightStatus = 'cruising';
  }

  const telemetry: AircraftTelemetry = {
    engineRunning,
    throttlePct: Math.round(throttlePct),
    mach: Math.round(mach * 100) / 100,
    altitudeAglM: Math.round(aglAfter * 10) / 10,
    altitudeAslM: Math.round(y * 10) / 10,
    verticalSpeedMs: Math.round(vy * 10) / 10,
    pitchDeg: Math.round((airPitch * 180) / Math.PI),
    rollDeg: Math.round((airRoll * 180) / Math.PI),
    stabilityAssist,
    autoTakeoff,
    autoLand,
    landingGearDown: landingGearProgress > 0.35,
    flightStatus,
    scramjetActive,
    afterburnerIntensity,
    atmosphericHeat,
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
    steerAngle: -rollCmd * 0.35,
    gear: grounded ? 1 : Math.min(7, Math.max(1, Math.ceil((speedKmh / NASA_X43_MAX_SPEED_KMH) * 7))),
    rpm: Math.round(
      opts.spec.idleRpm + (throttleNorm * 0.55 + Math.min(1, speedKmh / NASA_X43_MAX_SPEED_KMH) * 0.45) * (opts.spec.maxRpm - opts.spec.idleRpm),
    ),
    throttle: throttleNorm,
    brakeAmount: opts.inputs.throttleDown ? 1 : 0,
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
    surface: grounded ? 'runway' : 'airspace',
    activeHorsepower: effectiveHp,
    topSpeedReachedKmh,
    collisionImpulse: 0,
    isSupersonic: speedKmh >= 1235,
    thermalHeat: atmosphericHeat,
    underwater: false,
    aircraft: telemetry,
  };

  return {
    state: nextState,
    runtime: {
      engineRunning,
      throttlePct,
      landingGearProgress,
      stabilityAssist,
      autoTakeoff,
      autoLand,
      takeoffTargetAglM,
    },
  };
}
