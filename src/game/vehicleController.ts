import {
  AdminSpeedTier,
  ControlInputs,
  MapId,
  VehicleDynamicState,
  VehicleSpec,
  WeatherType,
} from './types';

export interface NonLinearSteeringInput {
  currentSteerAngle: number;
  steerHoldTime: number;
  lastSteerDir: number;
  steerDir: number; // -1 (right), 0 (center), +1 (left)
  speedMs: number;
  steerResponse: number;
  userSensitivity: number;
  adminEnabled: boolean;
  dt: number;
}

export interface NonLinearSteeringOutput {
  steerAngle: number;
  steerHoldTime: number;
  lastSteerDir: number;
  sensitivityFactor: number;
  maxSteerAngle: number;
}

export type PhysicsStepFn = (
  state: VehicleDynamicState,
  dt: number,
  opts: {
    spec: VehicleSpec;
    inputs: ControlInputs;
    weather: WeatherType;
    adminEnabled: boolean;
    powerBoosted?: boolean;
    adminSpeedTier?: AdminSpeedTier;
    mapId?: MapId;
    steeringSensitivity: number;
    drivingAssist: boolean;
    absEnabled: boolean;
    extremePhysics?: boolean;
    collisionEnabled?: boolean;
    cruiseTargetKmh?: number | null;
    obstacles?: { x: number; z: number; halfW: number; halfD: number }[];
    superHumanHpStacks?: number;
    lockedHp?: number | null;
    lockedMaxSpeedKmh?: number | null;
    modeMaxSpeedKmh?: number | null;
    shopSpeedBonusKmh?: number;
    shopHpBonus?: number;
    gravityScale?: number | null;
    godMode?: boolean;
    nitroLevel?: number;
  },
) => VehicleDynamicState;

/**
 * VehicleController manages speed-adaptive, non-linear steering interpolation
 * and high-speed vehicle control stability.
 */
export class VehicleController {
  private steerHoldTime = 0;
  private lastSteerDir = 0;

  /**
   * Computes a non-linear speed sensitivity attenuation factor in (0, 1].
   * Reduces steering sensitivity progressively via power-law attenuation as speed rises,
   * keeping low-speed cornering agile while guaranteeing rock-solid high-speed stability.
   */
  public static computeSpeedSensitivity(
    speedMs: number,
    adminEnabled: boolean,
  ): number {
    const speedKmh = Math.abs(speedMs) * 3.6;
    const referenceSpeedKmh = adminEnabled ? 220 : 75;
    const base = 1 / (1 + Math.pow(speedKmh / referenceSpeedKmh, 1.35));
    if (!adminEnabled) return base;
    const minFloor = speedKmh > 1_000_000 ? 0.0000012 : 0.0025;
    return Math.max(minFloor, base);
  }

  /**
   * Computes non-linear steering interpolation:
   * 1. Smoothstep progressive turn-in ramp prevents sudden jerks on tap.
   * 2. Non-linear speed-attenuated max steering angle automatically reduces authority at speed.
   * 3. Non-linear interpolation curve softens turn-in at high velocity and snaps crisply back to center.
   */
  public static computeNonLinearSteerStep(
    params: NonLinearSteeringInput,
  ): NonLinearSteeringOutput {
    const {
      currentSteerAngle,
      steerHoldTime,
      lastSteerDir,
      steerDir,
      speedMs,
      steerResponse,
      userSensitivity,
      adminEnabled,
      dt,
    } = params;

    let nextHoldTime = steerHoldTime;
    if (steerDir !== 0) {
      if (lastSteerDir !== 0 && steerDir !== lastSteerDir) {
        nextHoldTime = dt;
      } else {
        nextHoldTime = Math.min(0.65, steerHoldTime + dt);
      }
    } else {
      nextHoldTime = Math.max(0, steerHoldTime - dt * 5.0);
    }

    // Smoothstep S-curve progressive input shaping
    const normHold = Math.min(1, nextHoldTime / 0.28);
    const smoothHold = normHold * normHold * (3 - 2 * normHold);
    const progressiveDeflection = steerDir !== 0 ? 0.38 + 0.62 * smoothHold : 0;

    // Non-linear speed-sensitive attenuation
    const sensitivityFactor = VehicleController.computeSpeedSensitivity(
      speedMs,
      adminEnabled,
    );
    const sensScale = Math.max(0.35, Math.min(2.1, userSensitivity / 10));
    const maxSteerAngle = 0.34 * sensitivityFactor * sensScale;
    const targetSteer = steerDir * maxSteerAngle * progressiveDeflection;

    const delta = targetSteer - currentSteerAngle;
    const isTurningAwayFromCenter =
      steerDir !== 0 &&
      Math.sign(targetSteer) === Math.sign(delta) &&
      Math.abs(targetSteer) >= Math.abs(currentSteerAngle);

    let nextSteer = currentSteerAngle;
    if (isTurningAwayFromCenter) {
      // Non-linear turn-in interpolation: slower & smoother at higher velocities and small deflections
      const normalizedGap = Math.min(
        1,
        Math.abs(delta) / Math.max(0.02, maxSteerAngle),
      );
      const speedDamp = 0.32 + 0.68 * sensitivityFactor;
      const turnRate = 4.6 * steerResponse * speedDamp;
      const baseAlpha = 1 - Math.exp(-turnRate * dt);
      const nonLinearAlpha =
        baseAlpha * (0.52 + 0.48 * Math.pow(normalizedGap, 0.35));
      nextSteer = currentSteerAngle + delta * Math.min(1, nonLinearAlpha);
    } else {
      // Crisp self-aligning return-to-center / counter-steer interpolation
      const returnRate = 10.5 * (1 + 0.3 * (1 - sensitivityFactor));
      const returnAlpha = 1 - Math.exp(-returnRate * dt);
      nextSteer = currentSteerAngle + delta * Math.min(1, returnAlpha);
    }

    return {
      steerAngle: nextSteer,
      steerHoldTime: nextHoldTime,
      lastSteerDir: steerDir,
      sensitivityFactor,
      maxSteerAngle,
    };
  }

  public reset(): void {
    this.steerHoldTime = 0;
    this.lastSteerDir = 0;
  }

  public update(
    state: VehicleDynamicState,
    dt: number,
    opts: Parameters<PhysicsStepFn>[2],
    stepPhysics: PhysicsStepFn,
  ): VehicleDynamicState {
    const syncedState: VehicleDynamicState = {
      ...state,
      steerHoldTime: state.steerHoldTime ?? this.steerHoldTime,
      lastSteerDir: state.lastSteerDir ?? this.lastSteerDir,
    };
    const next = stepPhysics(syncedState, dt, opts);
    this.steerHoldTime = next.steerHoldTime ?? 0;
    this.lastSteerDir = next.lastSteerDir ?? 0;
    return next;
  }
}
