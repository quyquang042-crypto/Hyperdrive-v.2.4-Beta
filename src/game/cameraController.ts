import * as THREE from 'three';
import { CharacterState } from './characterSystem';
import { CameraMode, LightSpeedStage, MapId, ObserverSettings, VehicleDynamicState } from './types';
import { getGroundHeight } from './worldData';

export const MIN_ORBIT_ZOOM = 0.55;
export const MAX_ORBIT_ZOOM = 280.0; // Reaches up to 1.5km (1500m) overhead radius in Chase/Orbit/Walking views!

const _desiredPos = new THREE.Vector3();
const _desiredLook = new THREE.Vector3();
const _cockpitPos = new THREE.Vector3();
const _cockpitLook = new THREE.Vector3();
const _smoothedPos = new THREE.Vector3(0, 4, 130);
const _smoothedLook = new THREE.Vector3(0, 1, 118);
const _obsPos = new THREE.Vector3();
const _obsLook = new THREE.Vector3();
const _obsSmoothedPos = new THREE.Vector3();
const _obsSmoothedLook = new THREE.Vector3();

/**
 * Pure helper computing third-person camera orbit radius/height for zoom tests & camera controller.
 */
export function computeZoomCameraRadius(baseRadius: number, zoom: number): number {
  const clamped = Math.max(MIN_ORBIT_ZOOM, Math.min(MAX_ORBIT_ZOOM, zoom));
  return Math.min(1500, baseRadius * clamped);
}

/**
 * Pure helper computing independent Observer camera world position & target look point.
 */
export function computeObserverCameraPose(
  observerPos: { x: number; y: number; z: number; heading: number },
  settings: ObserverSettings,
  trackingTargetPos: { x: number; y: number; z: number } | null,
): {
  posX: number;
  posY: number;
  posZ: number;
  lookX: number;
  lookY: number;
  lookZ: number;
} {
  const fwdX = -Math.sin(observerPos.heading);
  const fwdZ = -Math.cos(observerPos.heading);
  const rightX = Math.cos(observerPos.heading);
  const rightZ = -Math.sin(observerPos.heading);

  const dist = Math.max(1.5, settings.distance);
  let baseAlong = 0;
  let baseCross = 0;
  let baseHeight = settings.height;
  let defaultLookYaw = observerPos.heading + Math.PI * 0.5; // Look across the track by default
  let defaultPitchRad = -0.06;

  switch (settings.angle) {
    case 'front':
      baseAlong = dist * 0.85;
      baseCross = -dist * 0.28;
      defaultLookYaw = observerPos.heading + Math.PI; // Facing oncoming lane
      defaultPitchRad = -0.04;
      break;
    case 'rear':
      baseAlong = -dist * 0.85;
      baseCross = -dist * 0.28;
      defaultLookYaw = observerPos.heading; // Looking downrange after passing
      defaultPitchRad = -0.04;
      break;
    case 'wide':
      baseAlong = -dist * 0.45;
      baseCross = dist * 1.15;
      baseHeight = Math.max(baseHeight, 4.5 + dist * 0.22);
      defaultLookYaw = observerPos.heading + Math.PI * 0.38;
      defaultPitchRad = -0.14;
      break;
    case 'low':
      baseAlong = dist * 0.35;
      baseCross = dist * 0.15;
      baseHeight = Math.min(baseHeight, 0.75);
      defaultLookYaw = observerPos.heading + Math.PI * 0.62;
      defaultPitchRad = 0.04;
      break;
    case 'side':
    default:
      baseAlong = 0;
      baseCross = dist * 0.55;
      defaultLookYaw = observerPos.heading + Math.PI * 0.5;
      defaultPitchRad = -0.03;
      break;
  }

  // Offset relative to observer heading (rightX points away from road center into shoulder)
  const posX =
    observerPos.x +
    fwdX * (baseAlong + settings.alongOffset) +
    rightX * (baseCross + settings.lateralOffset);
  const posY = Math.max(0.35, observerPos.y + baseHeight);
  const posZ =
    observerPos.z +
    fwdZ * (baseAlong + settings.alongOffset) +
    rightZ * (baseCross + settings.lateralOffset);

  // Tracking is OFF by default! Camera remains completely fixed unless trackingTarget is enabled.
  if (settings.trackingTarget !== 'off' && trackingTargetPos) {
    const manualYawRad = (settings.rotationDeg * Math.PI) / 180;
    const dx = trackingTargetPos.x - posX;
    const dz = trackingTargetPos.z - posZ;
    const lookYaw = Math.atan2(-dx, -dz) + manualYawRad;
    const horizDist = Math.max(2, Math.hypot(dx, dz));
    return {
      posX,
      posY,
      posZ,
      lookX: posX - Math.sin(lookYaw) * horizDist,
      lookY: trackingTargetPos.y + 0.9,
      lookZ: posZ - Math.cos(lookYaw) * horizDist,
    };
  }

  const manualYawRad = (settings.rotationDeg * Math.PI) / 180;
  const lookYaw = defaultLookYaw + manualYawRad;
  const lookDist = 36;
  return {
    posX,
    posY,
    posZ,
    lookX: posX - Math.sin(lookYaw) * lookDist,
    lookY: posY + Math.sin(defaultPitchRad) * lookDist,
    lookZ: posZ - Math.cos(lookYaw) * lookDist,
  };
}

export class CameraController {
  public mode: CameraMode = 'chase';
  private initialized = false;
  private showcaseAngle = 0.7;
  private showcasePitch = 0.26;
  private currentFov = 62;
  private smoothedHeading = 0;
  private smoothedY = 0;
  private trauma = 0;
  private warpPhase = 0;
  private cockpitBlend = 0;
  private observerBlend = 0;
  private observerSmoothedInit = false;
  private smoothedDriftAngle = 0;
  private smoothedZoom = 1.0;
  private smoothedShowcaseRadius = 6.2;
  private smoothedShowcaseHeight = 1.9;
  private showcaseRadiusInitialized = false;
  private lastShowcaseShiftKey = '';

  // Unlimited 360-degree user orbit state while driving + Lock Camera toggle
  public orbitYaw = 0;
  public orbitPitch = 0;
  public orbitZoom = 1.0;
  public isOrbiting = false;
  public cameraLocked = false;
  public showcaseAutoRotate = true;
  public cameraEffectsEnabled = true;
  private lsActive = false;
  private lsStage: LightSpeedStage = 'idle';
  private lsProgress = 0;
  private timeSinceOrbitEnd = 99;
  private freezeAnchor = {
    x: 0,
    y: 0,
    z: 0,
    baseYaw: 0,
    basePitch: 0,
    initialized: false,
  };

  // Third-person walking look state (unlimited 360° yaw & full vertical pitch)
  public walkLookYaw = 0;
  public walkLookPitch = 0.22;

  public setCameraEffectsEnabled(enabled: boolean): void {
    this.cameraEffectsEnabled = enabled;
  }

  public setLightSpeedState(active: boolean, stage: LightSpeedStage, stageProgress: number): void {
    this.lsActive = active;
    this.lsStage = stage;
    this.lsProgress = stageProgress;
  }

  private getLightSpeedFovDelta(): number {
    if (!this.cameraEffectsEnabled || !this.lsActive || this.lsStage === 'idle') return 0;
    if (this.lsStage === 'charging') return -4.5 * this.lsProgress;
    if (this.lsStage === 'transforming') return 14 * this.lsProgress;
    return 17;
  }

  private getLightSpeedShake(): number {
    if (!this.cameraEffectsEnabled || !this.lsActive || this.lsStage === 'idle') return 0;
    if (this.lsStage === 'charging') return 0.025 * this.lsProgress;
    if (this.lsStage === 'transforming') return 0.065 * (1 - 0.35 * this.lsProgress);
    return 0.018;
  }

  public setCameraLocked(locked: boolean): void {
    this.cameraLocked = locked;
  }

  public toggleCameraLock(): boolean {
    this.cameraLocked = !this.cameraLocked;
    return this.cameraLocked;
  }

  public cycleMode(): CameraMode {
    const order: CameraMode[] = [
      'chase',
      'close',
      'wide',
      'side',
      'front',
      'orbit',
      'freeze',
      'cockpit',
    ];
    const idx = order.indexOf(this.mode);
    this.mode = order[(idx + 1) % order.length];
    if (this.mode === 'freeze') {
      this.freezeAnchor.initialized = false;
      this.orbitYaw = 0;
      this.orbitPitch = 0;
    } else if (!this.cameraLocked) {
      if (this.mode === 'orbit') {
        this.orbitYaw = 0.68;
        this.orbitPitch = 0.16;
        this.orbitZoom = Math.min(2.2, this.orbitZoom);
      } else {
        this.orbitYaw = 0;
        this.orbitPitch = 0;
      }
    }
    if (this.mode === 'cockpit') {
      this.cockpitBlend = 1.0;
    }
    return this.mode;
  }

  public addTrauma(amount: number): void {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  public addOrbitDelta(dxPx: number, dyPx: number, sensitivity = 1.0): void {
    const sens = 0.0068 * sensitivity;
    // Unrestricted 360° horizontal AND vertical look at all zoom levels
    this.orbitYaw -= dxPx * sens;
    if (this.mode === 'cockpit') {
      this.orbitPitch = Math.max(-0.78, Math.min(0.82, this.orbitPitch + dyPx * sens * 0.75));
    } else {
      let nextPitch = this.orbitPitch + dyPx * sens * 0.75;
      while (nextPitch > Math.PI) nextPitch -= Math.PI * 2;
      while (nextPitch <= -Math.PI) nextPitch += Math.PI * 2;
      this.orbitPitch = nextPitch;
    }
    this.timeSinceOrbitEnd = 0;
  }

  public addWalkLookDelta(dxPx: number, dyPx: number, sensitivity = 1.0): void {
    const sens = 0.006 * sensitivity;
    // Unrestricted 360° horizontal & vertical rotation
    this.walkLookYaw -= dxPx * sens;
    let nextPitch = this.walkLookPitch + dyPx * sens * 0.75;
    while (nextPitch > Math.PI) nextPitch -= Math.PI * 2;
    while (nextPitch <= -Math.PI) nextPitch += Math.PI * 2;
    this.walkLookPitch = nextPitch;
  }

  public addShowcaseDelta(dxPx: number, dyPx: number): void {
    this.showcaseAngle -= dxPx * 0.007;
    this.showcasePitch = Math.max(0.05, Math.min(1.25, this.showcasePitch + dyPx * 0.005));
  }

  public addZoomDelta(deltaY: number): void {
    // Smooth logarithmic zoom scaling from close 4m inspection all the way out to 1.5km
    const step = deltaY * 0.0018 * Math.max(1.0, this.orbitZoom * 0.55);
    this.orbitZoom = Math.max(MIN_ORBIT_ZOOM, Math.min(MAX_ORBIT_ZOOM, this.orbitZoom + step));
  }

  public adjustZoom(factorDelta: number): void {
    const scale = Math.max(1.0, this.orbitZoom * 0.62);
    this.orbitZoom = Math.max(
      MIN_ORBIT_ZOOM,
      Math.min(MAX_ORBIT_ZOOM, Number((this.orbitZoom + factorDelta * scale).toFixed(3))),
    );
  }

  public getZoom(): number {
    return this.orbitZoom;
  }

  public resetOrbit(): void {
    if (this.mode === 'orbit') {
      this.orbitYaw = 0.68;
      this.orbitPitch = 0.16;
    } else {
      this.orbitYaw = 0;
      this.orbitPitch = 0;
    }
    this.orbitZoom = 1.0;
    this.smoothedZoom = 1.0;
  }

  public resetObserverBlend(): void {
    this.observerSmoothedInit = false;
  }

  public resetAtVehicle(vehicle: VehicleDynamicState, camera: THREE.PerspectiveCamera): void {
    this.smoothedHeading = vehicle.heading;
    this.smoothedY = vehicle.y;
    this.smoothedDriftAngle = 0;
    this.smoothedZoom = this.orbitZoom;
    this.freezeAnchor.initialized = false;
    if (!this.cameraLocked) {
      if (this.mode === 'orbit') {
        this.orbitYaw = 0.68;
        this.orbitPitch = 0.16;
      } else {
        this.orbitYaw = 0;
        this.orbitPitch = 0;
      }
    }
    this.cockpitBlend = this.mode === 'cockpit' ? 1 : 0;
    const fwdX = -Math.sin(vehicle.heading);
    const fwdZ = -Math.cos(vehicle.heading);
    _smoothedPos.set(
      vehicle.x - fwdX * 7.4,
      vehicle.y + 2.45,
      vehicle.z - fwdZ * 7.4,
    );
    _smoothedLook.set(
      vehicle.x + fwdX * 8,
      vehicle.y + 1.05,
      vehicle.z + fwdZ * 8,
    );
    camera.up.set(0, 1, 0);
    camera.position.copy(_smoothedPos);
    camera.lookAt(_smoothedLook);
    this.initialized = true;
  }

  public resetForWalking(charState: CharacterState, camera: THREE.PerspectiveCamera): void {
    this.walkLookYaw = charState.yaw;
    this.walkLookPitch = 0.24;
    const fwdX = -Math.sin(this.walkLookYaw);
    const fwdZ = -Math.cos(this.walkLookYaw);
    camera.position.set(
      charState.x - fwdX * 3.8,
      charState.y + 2.2,
      charState.z - fwdZ * 3.8,
    );
    camera.lookAt(charState.x, charState.y + 1.35, charState.z);
  }

  public setGarageAnglePreset(angle: 'exterior' | 'wheels' | 'rear' | 'interior' | 'lighting'): void {
    this.showcaseAutoRotate = angle === 'exterior';
    switch (angle) {
      case 'wheels':
        this.showcaseAngle = 1.38;
        this.showcasePitch = 0.14;
        this.orbitZoom = 0.78;
        break;
      case 'rear':
        this.showcaseAngle = 0.28;
        this.showcasePitch = 0.24;
        this.orbitZoom = 0.94;
        break;
      case 'interior':
        this.showcaseAngle = -0.92;
        this.showcasePitch = 0.44;
        this.orbitZoom = 0.68;
        break;
      case 'lighting':
        this.showcaseAngle = 2.75;
        this.showcasePitch = 0.16;
        this.orbitZoom = 0.94;
        break;
      case 'exterior':
      default:
        this.showcaseAngle = 0.68;
        this.showcasePitch = 0.25;
        this.orbitZoom = 1.0;
        break;
    }
  }

  public clearShowcaseViewOffset(camera: THREE.PerspectiveCamera): void {
    if (this.lastShowcaseShiftKey !== '') {
      camera.clearViewOffset();
      this.lastShowcaseShiftKey = '';
    }
  }

  public updateShowcase(
    camera: THREE.PerspectiveCamera,
    targetX: number,
    targetY: number,
    targetZ: number,
    dt: number,
    radius = 6.2,
    height = 1.9,
    options?: {
      viewportShiftX?: number;
      allowAutoOrbit?: boolean;
      viewportWidth?: number;
      viewportHeight?: number;
    },
  ): void {
    const allowAutoOrbit = options?.allowAutoOrbit ?? true;
    const viewportShiftX = options?.viewportShiftX ?? 0;

    if (allowAutoOrbit && !this.isOrbiting && this.showcaseAutoRotate) {
      this.showcaseAngle += dt * 0.28;
    }
    this.smoothedZoom = THREE.MathUtils.damp(this.smoothedZoom, this.orbitZoom, 12, dt);
    if (!this.showcaseRadiusInitialized) {
      this.smoothedShowcaseRadius = radius;
      this.smoothedShowcaseHeight = height;
      this.showcaseRadiusInitialized = true;
    } else {
      this.smoothedShowcaseRadius = THREE.MathUtils.damp(
        this.smoothedShowcaseRadius,
        radius,
        7.0,
        dt,
      );
      this.smoothedShowcaseHeight = THREE.MathUtils.damp(
        this.smoothedShowcaseHeight,
        height,
        7.0,
        dt,
      );
    }

    const r = this.smoothedShowcaseRadius * Math.min(3.5, this.smoothedZoom);
    const h = Math.max(
      0.62,
      this.smoothedShowcaseHeight + Math.sin(this.showcasePitch - 0.25) * r * 0.62,
    );
    const horiz = Math.max(2.3, Math.cos(this.showcasePitch * 0.45) * r);
    const cx = targetX + Math.sin(this.showcaseAngle) * horiz;
    const cz = targetZ + Math.cos(this.showcaseAngle) * horiz;
    camera.up.set(0, 1, 0);
    camera.position.set(cx, targetY + h, cz);
    camera.lookAt(targetX, targetY + (this.smoothedShowcaseRadius > 10.5 ? 1.05 : 0.58), targetZ);

    const vw = options?.viewportWidth ?? window.innerWidth;
    const vh = options?.viewportHeight ?? window.innerHeight;
    if (Math.abs(viewportShiftX) > 0.001 && vw > 0 && vh > 0) {
      const shiftPx = Math.round(vw * viewportShiftX);
      const key = `${vw}x${vh}:${shiftPx}`;
      if (this.lastShowcaseShiftKey !== key) {
        camera.setViewOffset(vw, vh, -shiftPx, 0, vw, vh);
        this.lastShowcaseShiftKey = key;
      }
    } else {
      this.clearShowcaseViewOffset(camera);
    }

    if (Math.abs(camera.fov - 46) > 0.1) {
      camera.fov = THREE.MathUtils.damp(camera.fov, 46, 6, dt);
      camera.updateProjectionMatrix();
    }
  }

  public updateObserver(
    camera: THREE.PerspectiveCamera,
    observerPos: { x: number; y: number; z: number; heading: number },
    settings: ObserverSettings,
    trackingTargetPos: { x: number; y: number; z: number } | null,
    dt: number,
    mapId: MapId = 'horizon_valley',
  ): void {
    this.observerBlend = THREE.MathUtils.damp(this.observerBlend, 1.0, 9.0, dt);
    this.smoothedZoom = THREE.MathUtils.damp(this.smoothedZoom, this.orbitZoom, 12, dt);

    const effectiveDistance = Math.max(1.5, Math.min(100, settings.distance * Math.min(2.6, Math.max(0.45, this.smoothedZoom))));
    const pose = computeObserverCameraPose(
      observerPos,
      { ...settings, distance: effectiveDistance },
      trackingTargetPos,
    );

    const groundAtCam = getGroundHeight(pose.posX, pose.posZ, mapId);
    const clampedY = Math.max(groundAtCam + 0.35, pose.posY);

    _obsPos.set(pose.posX, clampedY, pose.posZ);
    _obsLook.set(pose.lookX, pose.lookY, pose.lookZ);

    if (!this.observerSmoothedInit) {
      _obsSmoothedPos.copy(_obsPos);
      _obsSmoothedLook.copy(_obsLook);
      this.observerSmoothedInit = true;
    }

    const smoothLambda = 3.5 + settings.smoothness * 22.0;
    const alpha = 1 - Math.exp(-smoothLambda * dt);
    _obsSmoothedPos.lerp(_obsPos, alpha);
    _obsSmoothedLook.lerp(_obsLook, alpha);

    camera.up.set(0, 1, 0);
    camera.position.copy(_obsSmoothedPos);

    this.trauma = Math.max(0, this.trauma - dt * 2.4);
    const shakeMag = this.trauma * this.trauma * 0.35;
    if (shakeMag > 0.001) {
      camera.position.x += (Math.random() - 0.5) * shakeMag;
      camera.position.y += (Math.random() - 0.5) * shakeMag;
    }

    camera.lookAt(_obsSmoothedLook);

    if (Math.abs(camera.fov - settings.fov) > 0.08) {
      camera.fov = THREE.MathUtils.damp(camera.fov, settings.fov, 8, dt);
      camera.updateProjectionMatrix();
    }
  }

  public updateWalking(
    camera: THREE.PerspectiveCamera,
    charState: CharacterState,
    dt: number,
    mapId: MapId = 'horizon_valley',
  ): void {
    this.observerBlend = 0;
    this.observerSmoothedInit = false;
    if (Math.abs(camera.fov - 62) > 0.1) {
      camera.fov = THREE.MathUtils.damp(camera.fov, 62, 7, dt);
      camera.updateProjectionMatrix();
    }

    this.smoothedZoom = THREE.MathUtils.damp(this.smoothedZoom, this.orbitZoom, 12, dt);
    // Allow zooming out smoothly up to 1.5km (1500m) overhead even while exploring on foot
    const dist = Math.min(1500, 7.4 * Math.max(0.55, this.smoothedZoom));
    const horiz = Math.cos(this.walkLookPitch) * dist;
    const height = Math.sin(this.walkLookPitch) * dist + 1.55;
    const fwdX = -Math.sin(this.walkLookYaw);
    const fwdZ = -Math.cos(this.walkLookYaw);
    const rightX = Math.cos(this.walkLookYaw);
    const rightZ = -Math.sin(this.walkLookYaw);

    _desiredPos.set(
      charState.x - fwdX * horiz + rightX * 0.32,
      charState.y + height,
      charState.z - fwdZ * horiz + rightZ * 0.32,
    );
    const groundY = getGroundHeight(_desiredPos.x, _desiredPos.z, mapId);
    if (_desiredPos.y < groundY + 0.65) {
      _desiredPos.y = groundY + 0.65;
    }

    camera.up.set(0, Math.cos(this.walkLookPitch) >= 0 ? 1 : -1, 0);
    camera.position.lerp(_desiredPos, Math.min(1, 14 * dt));

    this.trauma = Math.max(0, this.trauma - dt * 2.4);
    const shakeMag = this.trauma * this.trauma * 0.32;
    if (shakeMag > 0.001) {
      camera.position.x += (Math.random() - 0.5) * shakeMag;
      camera.position.y += (Math.random() - 0.5) * shakeMag;
    }

    _desiredLook.set(
      charState.x + fwdX * 4.5,
      charState.y + 1.38 - Math.sin(this.walkLookPitch) * 1.4,
      charState.z + fwdZ * 4.5,
    );
    camera.lookAt(_desiredLook);
  }

  public updateGameplay(
    camera: THREE.PerspectiveCamera,
    vehicle: VehicleDynamicState,
    dt: number,
    sensitivity = 1.0,
    isAdmin = false,
    mapId: MapId = 'horizon_valley',
    dynamicDrift = true,
  ): void {
    this.observerBlend = 0;
    this.observerSmoothedInit = false;
    if (!this.initialized) {
      this.resetAtVehicle(vehicle, camera);
    }

    camera.up.set(0, 1, 0);
    this.smoothedZoom = THREE.MathUtils.damp(this.smoothedZoom, this.orbitZoom, 12, dt);

    // Frozen camera view: camera stays anchored at a fixed world position while vehicle keeps driving
    if (this.mode === 'freeze') {
      if (!this.freezeAnchor.initialized) {
        const ax = camera.position.x;
        const az = camera.position.z;
        const minY = getGroundHeight(ax, az, mapId) + 1.1;
        const ay = Math.max(minY, camera.position.y);
        const dx = vehicle.x - ax;
        const dz = vehicle.z - az;
        const dist = Math.max(0.5, Math.hypot(dx, dz));
        this.freezeAnchor = {
          x: ax,
          y: ay,
          z: az,
          baseYaw: Math.atan2(-dx, -dz),
          basePitch: Math.atan2(vehicle.y + 0.85 - ay, dist),
          initialized: true,
        };
      }

      if (Math.abs(camera.fov - 62) > 0.08) {
        camera.fov = THREE.MathUtils.damp(camera.fov, 62, 7, dt);
        camera.updateProjectionMatrix();
      }

      camera.position.set(this.freezeAnchor.x, this.freezeAnchor.y, this.freezeAnchor.z);
      if (Math.abs(this.orbitYaw) < 0.01 && Math.abs(this.orbitPitch) < 0.01) {
        camera.up.set(0, 1, 0);
        camera.lookAt(vehicle.x, vehicle.y + 0.85, vehicle.z);
      } else {
        const lookYaw = this.freezeAnchor.baseYaw + this.orbitYaw;
        let lookPitch = this.freezeAnchor.basePitch - this.orbitPitch;
        while (lookPitch > Math.PI) lookPitch -= Math.PI * 2;
        while (lookPitch <= -Math.PI) lookPitch += Math.PI * 2;
        if (Math.abs(Math.cos(lookPitch)) < 0.008) {
          lookPitch += lookPitch >= 0 ? 0.008 : -0.008;
        }
        const cosP = Math.cos(lookPitch);
        camera.up.set(0, cosP >= 0 ? 1 : -1, 0);
        camera.lookAt(
          this.freezeAnchor.x - Math.sin(lookYaw) * cosP * 40,
          this.freezeAnchor.y + Math.sin(lookPitch) * 40,
          this.freezeAnchor.z - Math.cos(lookYaw) * cosP * 40,
        );
      }
      return;
    }

    // In 'orbit' mode or when Camera Lock is active, never auto-recenter user-rotated camera angle
    if (!this.isOrbiting && !this.cameraLocked && this.mode !== 'orbit') {
      this.timeSinceOrbitEnd += dt;
      if (
        this.timeSinceOrbitEnd > 3.2 &&
        vehicle.speedKmh > 25 &&
        (Math.abs(this.orbitYaw) > 0.002 || Math.abs(this.orbitPitch) > 0.002)
      ) {
        let wrappedYaw = this.orbitYaw % (Math.PI * 2);
        if (wrappedYaw > Math.PI) wrappedYaw -= Math.PI * 2;
        if (wrappedYaw < -Math.PI) wrappedYaw += Math.PI * 2;
        this.orbitYaw = THREE.MathUtils.damp(wrappedYaw, 0, 1.8, dt);
        this.orbitPitch = THREE.MathUtils.damp(this.orbitPitch, 0, 2.2, dt);
      }
    }

    const absFwd = Math.abs(vehicle.forwardSpeedMs);
    const rawSlipAngle =
      absFwd > 5 ? Math.max(-0.85, Math.min(0.85, Math.atan2(vehicle.lateralSpeedMs, absFwd))) : 0;
    this.smoothedDriftAngle = THREE.MathUtils.damp(
      this.smoothedDriftAngle,
      dynamicDrift ? rawSlipAngle : 0,
      8.0,
      dt,
    );
    const absDrift = Math.abs(this.smoothedDriftAngle);
    const supportsDriftCam =
      this.mode === 'chase' || this.mode === 'close' || this.mode === 'wide';

    const baseSpeedNorm = Math.min(1, vehicle.speedKmh / 360);
    const hyperSpeedBonus =
      isAdmin && vehicle.speedKmh > 360
        ? Math.min(0.45, Math.log10(1 + (vehicle.speedKmh - 360) / 1200) / Math.log10(1 + 90000000 / 1200) * 0.45)
        : 0;
    const speedNorm = Math.min(1.45, baseSpeedNorm + hyperSpeedBonus);

    this.warpPhase += dt * 14;
    const warpFovOsc =
      isAdmin && vehicle.speedKmh >= 98000
        ? Math.sin(this.warpPhase) * 1.65 * Math.min(1, (vehicle.speedKmh - 98000) / 2000)
        : 0;

    const baseFov =
      this.mode === 'wide'
        ? 70
        : this.mode === 'cockpit'
          ? Math.max(52, Math.min(86, 72 + (Math.min(2.2, this.smoothedZoom) - 1.0) * 18))
          : this.mode === 'orbit'
            ? 56
            : this.mode === 'close'
              ? 63
              : 60;
    const driftFovBoost = supportsDriftCam ? Math.min(6.0, absDrift * 7.2) : 0;
    const fovBoost =
      this.mode === 'orbit'
        ? Math.min(8, speedNorm * 6)
        : (vehicle.nitroActive ? 6.5 : 0) +
          Math.min(28, speedNorm * (isAdmin ? 20 : 17)) +
          driftFovBoost;
    const targetFov = Math.min(
      98,
      baseFov + fovBoost + warpFovOsc + this.getLightSpeedFovDelta(),
    );
    this.currentFov = THREE.MathUtils.damp(this.currentFov, targetFov, 7, dt);
    if (Math.abs(camera.fov - this.currentFov) > 0.05) {
      camera.fov = this.currentFov;
      camera.updateProjectionMatrix();
    }

    // Smooth blend factor into/out of first-person cockpit
    const targetCockpit = this.mode === 'cockpit' ? 1 : 0;
    this.cockpitBlend = THREE.MathUtils.damp(this.cockpitBlend, targetCockpit, 20, dt);

    // Unlimited 360-degree Cockpit Head Rotation (looks cleanly around interior & outside 360°)
    const lookYaw = vehicle.heading + this.orbitYaw;
    const cFwdX = -Math.sin(lookYaw);
    const cFwdZ = -Math.cos(lookYaw);
    const carRightX = Math.cos(vehicle.heading);
    const carRightZ = -Math.sin(vehicle.heading);
    const carFwdX = -Math.sin(vehicle.heading);
    const carFwdZ = -Math.cos(vehicle.heading);
    const onRoadSurf =
      vehicle.surface === 'highway' ||
      vehicle.surface === 'asphalt' ||
      vehicle.surface === 'runway' ||
      vehicle.surface === 'wood';
    const roadOff = onRoadSurf ? 0.112 : 0;
    const eyeY = vehicle.y + roadOff + 0.985;

    _cockpitPos.set(
      vehicle.x - carRightX * 0.34 - carFwdX * 0.02,
      eyeY,
      vehicle.z - carRightZ * 0.34 - carFwdZ * 0.02,
    );
    _cockpitLook.set(
      _cockpitPos.x + cFwdX * 38,
      eyeY - 0.145 - vehicle.bodyPitch * 3.5 - Math.sin(this.orbitPitch) * 28,
      _cockpitPos.z + cFwdZ * 38,
    );

    const cockpitGround = getGroundHeight(_cockpitPos.x, _cockpitPos.z, mapId);
    if (_cockpitPos.y < cockpitGround + 0.78) {
      _cockpitPos.y = cockpitGround + 0.78;
      _cockpitLook.y = Math.max(_cockpitLook.y, _cockpitPos.y - 0.14);
    }

    if (this.cockpitBlend > 0.97) {
      camera.position.copy(_cockpitPos);
      camera.lookAt(_cockpitLook);
      return;
    }

    // Compute Third-Person / Orbit Target
    let headingDiff = vehicle.heading - this.smoothedHeading;
    while (headingDiff > Math.PI) headingDiff -= Math.PI * 2;
    while (headingDiff < -Math.PI) headingDiff += Math.PI * 2;
    const headingLambda = 9.5 * sensitivity;
    this.smoothedHeading += headingDiff * (1 - Math.exp(-headingLambda * dt));
    this.smoothedY = Math.max(vehicle.y - 0.35, THREE.MathUtils.damp(this.smoothedY, vehicle.y, 14, dt));

    const baseHeading = this.mode === 'front' ? vehicle.heading + Math.PI : this.smoothedHeading;
    const modeYawOffset = this.mode === 'side' ? Math.PI * 0.42 : 0;
    const orbitBlend = Math.min(1, Math.abs(this.orbitYaw) * 2.5);
    const driftSwingYaw =
      supportsDriftCam && orbitBlend < 0.85
        ? -this.smoothedDriftAngle * 0.34 * (1 - orbitBlend)
        : 0;
    const camH = baseHeading + modeYawOffset + this.orbitYaw + driftSwingYaw;
    const fwdX = -Math.sin(camH);
    const fwdZ = -Math.cos(camH);
    const rightX = Math.cos(camH);
    const rightZ = -Math.sin(camH);

    let radius = 7.4;
    let basePitch = 0.24;
    let lookAhead = 6.5;

    switch (this.mode) {
      case 'orbit':
        radius = 6.5;
        basePitch = 0.20;
        lookAhead = 0;
        break;
      case 'close':
        radius = 5.5;
        basePitch = 0.18;
        lookAhead = 8.0;
        break;
      case 'wide':
        radius = 9.4 + Math.min(0.8, speedNorm * 0.55);
        basePitch = 0.245;
        lookAhead = 9.5;
        break;
      case 'side':
        radius = 6.0;
        basePitch = 0.175;
        lookAhead = 2.0;
        break;
      case 'front':
        radius = 6.8;
        basePitch = 0.185;
        lookAhead = 3.0;
        break;
      case 'chase':
      default:
        radius = 6.8 + Math.min(0.55, speedNorm * 0.42);
        basePitch = 0.205 + Math.min(0.025, speedNorm * 0.015);
        lookAhead = 7.2;
        break;
    }

    const driftZoomOut = supportsDriftCam ? absDrift * 2.4 : 0;
    const totalRadius = computeZoomCameraRadius(radius + driftZoomOut, this.smoothedZoom);
    // Full 360° pitch sphere at ALL zoom levels (never locks when zoomed out to 100m overhead)
    let pitch = basePitch + this.orbitPitch;
    while (pitch > Math.PI) pitch -= Math.PI * 2;
    while (pitch <= -Math.PI) pitch += Math.PI * 2;
    if (Math.abs(Math.cos(pitch)) < 0.008) {
      pitch += pitch >= 0 ? 0.008 : -0.008;
    }
    const cosPitch = Math.cos(pitch);
    const horizDist = cosPitch * totalRadius;
    const heightUp = Math.sin(pitch) * totalRadius + 0.72 + (supportsDriftCam ? absDrift * 0.28 : 0);

    const driftReveal =
      (this.mode === 'chase' || this.mode === 'wide') && orbitBlend < 0.5
        ? Math.max(-1.6, Math.min(1.6, -vehicle.lateralSpeedMs * 0.055)) * (1 - orbitBlend * 2)
        : 0;

    _desiredPos.set(
      vehicle.x - fwdX * horizDist + rightX * driftReveal,
      this.smoothedY + heightUp,
      vehicle.z - fwdZ * horizDist + rightZ * driftReveal,
    );

    const camGround = sampleBoomGroundClearance(
      vehicle.x,
      vehicle.z,
      _desiredPos.x,
      _desiredPos.z,
      mapId,
    );
    const minGroundClear = this.mode === 'orbit' ? 0.85 : 1.08;
    if (_desiredPos.y < camGround + minGroundClear) {
      _desiredPos.y = camGround + minGroundClear;
    }
    if (this.cockpitBlend < 0.5) {
      camera.up.set(0, cosPitch >= 0 ? 1 : -1, 0);
    }

    if (this.mode === 'orbit' || this.smoothedZoom > 2.2) {
      _desiredLook.set(vehicle.x, this.smoothedY + 0.85, vehicle.z);
    } else {
      const forwardLookScale = lookAhead * Math.max(0, Math.cos(this.orbitYaw));
      const sFwdX = -Math.sin(this.smoothedHeading);
      const sFwdZ = -Math.cos(this.smoothedHeading);
      _desiredLook.set(
        vehicle.x + sFwdX * forwardLookScale,
        this.smoothedY + 0.95,
        vehicle.z + sFwdZ * forwardLookScale,
      );
    }

    if (this.cockpitBlend > 0.005) {
      _desiredPos.lerp(_cockpitPos, this.cockpitBlend);
      _desiredLook.lerp(_cockpitLook, this.cockpitBlend);
    }

    camera.position.copy(_desiredPos);

    this.trauma = Math.max(0, this.trauma - dt * 2.4);
    const shakeMag =
      (this.cameraEffectsEnabled ? this.trauma * this.trauma * 0.35 : 0) +
      (this.cameraEffectsEnabled && isAdmin && vehicle.speedKmh > 1200 ? 0.02 : 0) +
      this.getLightSpeedShake();
    if (shakeMag > 0.001) {
      camera.position.x += (Math.random() - 0.5) * shakeMag;
      camera.position.y += (Math.random() - 0.5) * shakeMag;
    }

    camera.lookAt(_desiredLook);
    if (supportsDriftCam && absDrift > 0.004 && this.cockpitBlend < 0.5 && orbitBlend < 0.85) {
      const rollTilt = this.smoothedDriftAngle * 0.14 * (1 - orbitBlend) * (1 - this.cockpitBlend);
      camera.rotateZ(rollTilt);
    }
  }

  /**
   * Dedicated Third-Person & Cockpit Helicopter Camera:
   * - Longer trailing distance & elevated pitch for full rotor visibility
   * - Smooth altitude & heading follow, 360° orbit/pitch look, zoom 0.55x..34x, anti-terrain clipping
   */
  public updateHelicopterGameplay(
    camera: THREE.PerspectiveCamera,
    vehicle: VehicleDynamicState,
    dt: number,
    sensitivity = 1.0,
    isAdmin = false,
    mapId: MapId = 'horizon_valley',
  ): void {
    this.observerBlend = 0;
    this.observerSmoothedInit = false;
    if (!this.initialized) {
      this.resetAtVehicle(vehicle, camera);
    }

    camera.up.set(0, 1, 0);
    this.smoothedZoom = THREE.MathUtils.damp(this.smoothedZoom, this.orbitZoom, 12, dt);

    if (this.mode === 'freeze') {
      if (!this.freezeAnchor.initialized) {
        const ax = camera.position.x;
        const az = camera.position.z;
        const ay = Math.max(getGroundHeight(ax, az, mapId) + 1.4, camera.position.y);
        const dx = vehicle.x - ax;
        const dz = vehicle.z - az;
        this.freezeAnchor = {
          x: ax,
          y: ay,
          z: az,
          baseYaw: Math.atan2(-dx, -dz),
          basePitch: Math.atan2(vehicle.y + 1.2 - ay, Math.max(0.5, Math.hypot(dx, dz))),
          initialized: true,
        };
      }
      camera.position.set(this.freezeAnchor.x, this.freezeAnchor.y, this.freezeAnchor.z);
      camera.lookAt(vehicle.x, vehicle.y + 1.2, vehicle.z);
      return;
    }

    if (!this.isOrbiting && !this.cameraLocked && this.mode !== 'orbit') {
      this.timeSinceOrbitEnd += dt;
      if (
        this.timeSinceOrbitEnd > 3.2 &&
        vehicle.speedKmh > 25 &&
        (Math.abs(this.orbitYaw) > 0.002 || Math.abs(this.orbitPitch) > 0.002)
      ) {
        let wrappedYaw = this.orbitYaw % (Math.PI * 2);
        if (wrappedYaw > Math.PI) wrappedYaw -= Math.PI * 2;
        if (wrappedYaw < -Math.PI) wrappedYaw += Math.PI * 2;
        this.orbitYaw = THREE.MathUtils.damp(wrappedYaw, 0, 1.8, dt);
        this.orbitPitch = THREE.MathUtils.damp(this.orbitPitch, 0, 2.2, dt);
      }
    }

    const speedNorm = isAdmin
      ? Math.min(1, Math.log10(1 + vehicle.speedKmh / 250) / 3.5)
      : Math.min(1, vehicle.speedKmh / 1500);

    const baseFov =
      this.mode === 'wide'
        ? 72
        : this.mode === 'cockpit'
          ? 74
          : this.mode === 'close'
            ? 64
            : 60;
    const targetFov = Math.min(
      94,
      baseFov + speedNorm * 14 + (vehicle.nitroActive ? 5 : 0) + this.getLightSpeedFovDelta(),
    );
    this.currentFov = THREE.MathUtils.damp(this.currentFov, targetFov, 7, dt);
    if (Math.abs(camera.fov - this.currentFov) > 0.05) {
      camera.fov = this.currentFov;
      camera.updateProjectionMatrix();
    }

    const targetCockpit = this.mode === 'cockpit' ? 1 : 0;
    this.cockpitBlend = THREE.MathUtils.damp(this.cockpitBlend, targetCockpit, 20, dt);

    const lookYaw = vehicle.heading + this.orbitYaw;
    const cFwdX = -Math.sin(lookYaw);
    const cFwdZ = -Math.cos(lookYaw);
    const heliRightX = Math.cos(vehicle.heading);
    const heliRightZ = -Math.sin(vehicle.heading);
    const heliFwdX = -Math.sin(vehicle.heading);
    const heliFwdZ = -Math.cos(vehicle.heading);
    const eyeY = vehicle.y + 1.24;

    _cockpitPos.set(
      vehicle.x + heliRightX * 0.34 + heliFwdX * 1.15,
      eyeY,
      vehicle.z + heliRightZ * 0.34 + heliFwdZ * 1.15,
    );
    _cockpitLook.set(
      _cockpitPos.x + cFwdX * 42,
      eyeY - 0.28 + (vehicle.airPitch ?? 0) * 18 - Math.sin(this.orbitPitch) * 28,
      _cockpitPos.z + cFwdZ * 42,
    );

    if (this.cockpitBlend > 0.97) {
      camera.position.copy(_cockpitPos);
      camera.lookAt(_cockpitLook);
      return;
    }

    let headingDiff = vehicle.heading - this.smoothedHeading;
    while (headingDiff > Math.PI) headingDiff -= Math.PI * 2;
    while (headingDiff < -Math.PI) headingDiff += Math.PI * 2;
    this.smoothedHeading += headingDiff * (1 - Math.exp(-7.2 * sensitivity * dt));
    this.smoothedY = THREE.MathUtils.damp(this.smoothedY, vehicle.y, 9.5, dt);

    const baseHeading = this.mode === 'front' ? vehicle.heading + Math.PI : this.smoothedHeading;
    const modeYawOffset = this.mode === 'side' ? Math.PI * 0.45 : 0;
    const camH = baseHeading + modeYawOffset + this.orbitYaw;
    const fwdX = -Math.sin(camH);
    const fwdZ = -Math.cos(camH);

    let radius = 11.4;
    let basePitch = 0.25;
    let lookAhead = 7.5;

    switch (this.mode) {
      case 'orbit':
        radius = 10.2;
        basePitch = 0.22;
        lookAhead = 0;
        break;
      case 'close':
        radius = 8.4;
        basePitch = 0.2;
        lookAhead = 9.0;
        break;
      case 'wide':
        radius = 14.5 + speedNorm * 2.2;
        basePitch = 0.28;
        lookAhead = 10.5;
        break;
      case 'side':
        radius = 9.8;
        basePitch = 0.2;
        lookAhead = 1.5;
        break;
      case 'front':
        radius = 10.6;
        basePitch = 0.21;
        lookAhead = 2.0;
        break;
      case 'chase':
      default:
        radius = 11.4 + speedNorm * 2.4;
        basePitch = 0.25 + speedNorm * 0.04;
        lookAhead = 7.8;
        break;
    }

    const totalRadius = computeZoomCameraRadius(radius, this.smoothedZoom);
    let pitch = basePitch + this.orbitPitch;
    while (pitch > Math.PI) pitch -= Math.PI * 2;
    while (pitch <= -Math.PI) pitch += Math.PI * 2;
    if (Math.abs(Math.cos(pitch)) < 0.008) {
      pitch += pitch >= 0 ? 0.008 : -0.008;
    }
    const cosPitch = Math.cos(pitch);
    const horizDist = cosPitch * totalRadius;
    const heightUp = Math.sin(pitch) * totalRadius + 1.55;

    _desiredPos.set(
      vehicle.x - fwdX * horizDist,
      this.smoothedY + heightUp,
      vehicle.z - fwdZ * horizDist,
    );

    // Terrain anti-clipping clearance along entire camera boom
    const camGround = sampleBoomGroundClearance(
      vehicle.x,
      vehicle.z,
      _desiredPos.x,
      _desiredPos.z,
      mapId,
    );
    if (_desiredPos.y < camGround + 1.1) {
      _desiredPos.y = camGround + 1.1;
    }
    camera.up.set(0, cosPitch >= 0 ? 1 : -1, 0);

    if (this.mode === 'orbit' || this.smoothedZoom > 2.2) {
      _desiredLook.set(vehicle.x, this.smoothedY + 1.35, vehicle.z);
    } else {
      const forwardLookScale = lookAhead * Math.max(0, Math.cos(this.orbitYaw));
      const sFwdX = -Math.sin(this.smoothedHeading);
      const sFwdZ = -Math.cos(this.smoothedHeading);
      _desiredLook.set(
        vehicle.x + sFwdX * forwardLookScale,
        this.smoothedY + 1.45,
        vehicle.z + sFwdZ * forwardLookScale,
      );
    }

    if (this.cockpitBlend > 0.005) {
      _desiredPos.lerp(_cockpitPos, this.cockpitBlend);
      _desiredLook.lerp(_cockpitLook, this.cockpitBlend);
    }

    camera.position.copy(_desiredPos);
    this.trauma = Math.max(0, this.trauma - dt * 2.4);
    const shakeMag =
      (this.cameraEffectsEnabled ? this.trauma * this.trauma * 0.3 : 0) +
      this.getLightSpeedShake();
    if (shakeMag > 0.001) {
      camera.position.x += (Math.random() - 0.5) * shakeMag;
      camera.position.y += (Math.random() - 0.5) * shakeMag;
    }
    camera.lookAt(_desiredLook);
  }

  /**
   * Dedicated Third-Person & Cockpit Camera for NASA X-43A Hypersonic Aircraft:
   * - Smooth aerodynamic chase framing with Mach-scaled dynamic FOV
   * - Gentle banked horizon follow, anti-terrain clipping, and cockpit HUD nose-cam
   */
  public updateAircraftGameplay(
    camera: THREE.PerspectiveCamera,
    vehicle: VehicleDynamicState,
    dt: number,
    sensitivity = 1.0,
    isAdmin = false,
    mapId: MapId = 'horizon_valley',
  ): void {
    this.observerBlend = 0;
    this.observerSmoothedInit = false;
    if (!this.initialized) {
      this.resetAtVehicle(vehicle, camera);
    }

    camera.up.set(0, 1, 0);
    this.smoothedZoom = THREE.MathUtils.damp(this.smoothedZoom, this.orbitZoom, 12, dt);

    if (this.mode === 'freeze') {
      if (!this.freezeAnchor.initialized) {
        const ax = camera.position.x;
        const az = camera.position.z;
        const ay = Math.max(getGroundHeight(ax, az, mapId) + 1.2, camera.position.y);
        const dx = vehicle.x - ax;
        const dz = vehicle.z - az;
        this.freezeAnchor = {
          x: ax,
          y: ay,
          z: az,
          baseYaw: Math.atan2(-dx, -dz),
          basePitch: Math.atan2(vehicle.y + 0.8 - ay, Math.max(0.5, Math.hypot(dx, dz))),
          initialized: true,
        };
      }
      camera.position.set(this.freezeAnchor.x, this.freezeAnchor.y, this.freezeAnchor.z);
      camera.lookAt(vehicle.x, vehicle.y + 0.8, vehicle.z);
      return;
    }

    if (!this.isOrbiting && !this.cameraLocked && this.mode !== 'orbit') {
      this.timeSinceOrbitEnd += dt;
      if (
        this.timeSinceOrbitEnd > 3.0 &&
        vehicle.speedKmh > 30 &&
        (Math.abs(this.orbitYaw) > 0.002 || Math.abs(this.orbitPitch) > 0.002)
      ) {
        let wrappedYaw = this.orbitYaw % (Math.PI * 2);
        if (wrappedYaw > Math.PI) wrappedYaw -= Math.PI * 2;
        if (wrappedYaw < -Math.PI) wrappedYaw += Math.PI * 2;
        this.orbitYaw = THREE.MathUtils.damp(wrappedYaw, 0, 2.0, dt);
        this.orbitPitch = THREE.MathUtils.damp(this.orbitPitch, 0, 2.2, dt);
      }
    }

    const speedNorm = isAdmin
      ? Math.min(1, Math.log10(1 + vehicle.speedKmh / 400) / 3.4)
      : Math.min(1, vehicle.speedKmh / 12000);

    const baseFov =
      this.mode === 'wide'
        ? 74
        : this.mode === 'cockpit'
          ? 76
          : this.mode === 'close'
            ? 64
            : 60;
    const targetFov = Math.min(
      94,
      baseFov + speedNorm * 20 + (vehicle.nitroActive ? 5 : 0) + this.getLightSpeedFovDelta(),
    );
    this.currentFov = THREE.MathUtils.damp(this.currentFov, targetFov, 7, dt);
    if (Math.abs(camera.fov - this.currentFov) > 0.05) {
      camera.fov = this.currentFov;
      camera.updateProjectionMatrix();
    }

    const targetCockpit = this.mode === 'cockpit' ? 1 : 0;
    this.cockpitBlend = THREE.MathUtils.damp(this.cockpitBlend, targetCockpit, 20, dt);

    const lookYaw = vehicle.heading + this.orbitYaw;
    const cFwdX = -Math.sin(lookYaw);
    const cFwdZ = -Math.cos(lookYaw);
    const airFwdX = -Math.sin(vehicle.heading);
    const airFwdZ = -Math.cos(vehicle.heading);
    const eyeY = vehicle.y + 1.04;

    _cockpitPos.set(
      vehicle.x + airFwdX * 0.65,
      eyeY,
      vehicle.z + airFwdZ * 0.65,
    );
    _cockpitLook.set(
      _cockpitPos.x + cFwdX * 48,
      eyeY - 0.12 + (vehicle.airPitch ?? 0) * 28 - Math.sin(this.orbitPitch) * 28,
      _cockpitPos.z + cFwdZ * 48,
    );

    if (this.cockpitBlend > 0.97) {
      camera.position.copy(_cockpitPos);
      camera.lookAt(_cockpitLook);
      return;
    }

    let headingDiff = vehicle.heading - this.smoothedHeading;
    while (headingDiff > Math.PI) headingDiff -= Math.PI * 2;
    while (headingDiff < -Math.PI) headingDiff += Math.PI * 2;
    this.smoothedHeading += headingDiff * (1 - Math.exp(-8.5 * sensitivity * dt));
    this.smoothedY = THREE.MathUtils.damp(this.smoothedY, vehicle.y, 11.0, dt);

    const baseHeading = this.mode === 'front' ? vehicle.heading + Math.PI : this.smoothedHeading;
    const modeYawOffset = this.mode === 'side' ? Math.PI * 0.45 : 0;
    const camH = baseHeading + modeYawOffset + this.orbitYaw;
    const fwdX = -Math.sin(camH);
    const fwdZ = -Math.cos(camH);

    let radius = 9.4;
    let basePitch = 0.2;
    let lookAhead = 10.5;

    switch (this.mode) {
      case 'orbit':
        radius = 8.4;
        basePitch = 0.2;
        lookAhead = 0;
        break;
      case 'close':
        radius = 7.2;
        basePitch = 0.16;
        lookAhead = 12.0;
        break;
      case 'wide':
        radius = 12.6 + speedNorm * 2.8;
        basePitch = 0.23;
        lookAhead = 14.0;
        break;
      case 'side':
        radius = 8.2;
        basePitch = 0.18;
        lookAhead = 2.0;
        break;
      case 'front':
        radius = 8.8;
        basePitch = 0.19;
        lookAhead = 2.0;
        break;
      case 'chase':
      default:
        radius = 9.4 + speedNorm * 2.6;
        basePitch = 0.2 + speedNorm * 0.03;
        lookAhead = 11.0;
        break;
    }

    const totalRadius = computeZoomCameraRadius(radius, this.smoothedZoom);
    let pitch = basePitch + this.orbitPitch;
    while (pitch > Math.PI) pitch -= Math.PI * 2;
    while (pitch <= -Math.PI) pitch += Math.PI * 2;
    if (Math.abs(Math.cos(pitch)) < 0.008) {
      pitch += pitch >= 0 ? 0.008 : -0.008;
    }
    const cosPitch = Math.cos(pitch);
    const horizDist = cosPitch * totalRadius;
    const heightUp = Math.sin(pitch) * totalRadius + 1.15;

    _desiredPos.set(
      vehicle.x - fwdX * horizDist,
      this.smoothedY + heightUp,
      vehicle.z - fwdZ * horizDist,
    );

    const camGround = sampleBoomGroundClearance(
      vehicle.x,
      vehicle.z,
      _desiredPos.x,
      _desiredPos.z,
      mapId,
    );
    if (_desiredPos.y < camGround + 1.05) {
      _desiredPos.y = camGround + 1.05;
    }
    camera.up.set(0, cosPitch >= 0 ? 1 : -1, 0);

    if (this.mode === 'orbit' || this.smoothedZoom > 2.2) {
      _desiredLook.set(vehicle.x, this.smoothedY + 0.9, vehicle.z);
    } else {
      const forwardLookScale = lookAhead * Math.max(0, Math.cos(this.orbitYaw));
      const sFwdX = -Math.sin(this.smoothedHeading);
      const sFwdZ = -Math.cos(this.smoothedHeading);
      _desiredLook.set(
        vehicle.x + sFwdX * forwardLookScale,
        this.smoothedY + 0.95 + (vehicle.airPitch ?? 0) * 8.0,
        vehicle.z + sFwdZ * forwardLookScale,
      );
    }

    if (this.cockpitBlend > 0.005) {
      _desiredPos.lerp(_cockpitPos, this.cockpitBlend);
      _desiredLook.lerp(_cockpitLook, this.cockpitBlend);
    }

    camera.position.copy(_desiredPos);
    this.trauma = Math.max(0, this.trauma - dt * 2.4);
    const hypersonicBuzz = this.cameraEffectsEnabled && vehicle.speedKmh >= 4500 ? 0.015 : 0;
    const shakeMag =
      (this.cameraEffectsEnabled ? this.trauma * this.trauma * 0.28 : 0) +
      hypersonicBuzz +
      this.getLightSpeedShake();
    if (shakeMag > 0.001) {
      camera.position.x += (Math.random() - 0.5) * shakeMag;
      camera.position.y += (Math.random() - 0.5) * shakeMag;
    }
    camera.lookAt(_desiredLook);
    if (
      (this.mode === 'chase' || this.mode === 'close' || this.mode === 'wide') &&
      Math.abs(this.orbitYaw) < 0.15 &&
      this.cockpitBlend < 0.5
    ) {
      camera.rotateZ(-(vehicle.airRoll ?? 0) * 0.24);
    }
  }

  /**
   * Dedicated 3D Space Travel Camera: unconstrained orbital chase with warp FOV & gentle shake.
   */
  public updateSpaceTravelGameplay(
    camera: THREE.PerspectiveCamera,
    vehicle: VehicleDynamicState,
    spaceYaw: number,
    spacePitch: number,
    dt: number,
    sensitivity = 1.0,
  ): void {
    this.observerBlend = 0;
    this.observerSmoothedInit = false;
    this.smoothedZoom = THREE.MathUtils.damp(this.smoothedZoom, this.orbitZoom, 12, dt);

    const targetFov = Math.min(
      94,
      (this.mode === 'wide' ? 76 : 68) + this.getLightSpeedFovDelta(),
    );
    this.currentFov = THREE.MathUtils.damp(this.currentFov, targetFov, 7, dt);
    if (Math.abs(camera.fov - this.currentFov) > 0.05) {
      camera.fov = this.currentFov;
      camera.updateProjectionMatrix();
    }

    let headingDiff = spaceYaw - this.smoothedHeading;
    while (headingDiff > Math.PI) headingDiff -= Math.PI * 2;
    while (headingDiff < -Math.PI) headingDiff += Math.PI * 2;
    this.smoothedHeading += headingDiff * (1 - Math.exp(-7.5 * sensitivity * dt));

    const camYaw = this.smoothedHeading + this.orbitYaw;
    const camPitch = Math.max(-1.2, Math.min(1.2, 0.18 + spacePitch * 0.55 + this.orbitPitch));
    const totalRadius = computeZoomCameraRadius(9.2, this.smoothedZoom);
    const cosP = Math.cos(camPitch);
    const fwdX = -Math.sin(camYaw) * cosP;
    const fwdY = Math.sin(camPitch);
    const fwdZ = -Math.cos(camYaw) * cosP;

    _desiredPos.set(
      vehicle.x - fwdX * totalRadius,
      vehicle.y + 1.45 - fwdY * totalRadius,
      vehicle.z - fwdZ * totalRadius,
    );
    _desiredLook.set(
      vehicle.x - Math.sin(camYaw) * 14,
      vehicle.y + 1.15 + Math.sin(spacePitch) * 10,
      vehicle.z - Math.cos(camYaw) * 14,
    );

    camera.up.set(0, 1, 0);
    camera.position.copy(_desiredPos);
    const shakeMag = this.getLightSpeedShake();
    if (shakeMag > 0.001) {
      camera.position.x += (Math.random() - 0.5) * shakeMag;
      camera.position.y += (Math.random() - 0.5) * shakeMag;
    }
    camera.lookAt(_desiredLook);
  }

  /**
   * Dramatic 5.0s cinematic explosive transformation cutscene camera for Sấm sét.
   */
  public updateSamSetCutscene(
    camera: THREE.PerspectiveCamera,
    vehicle: VehicleDynamicState,
    tNorm: number,
  ): void {
    const clamped = Math.max(0, Math.min(1, tNorm));
    const ease = 1 - Math.pow(1 - clamped, 3);
    // Phase 1 (0..0.38): Tight spiral build-up; Phase 2 (0.38..0.62): Shockwave pull-back; Phase 3 (0.62..1): Settle behind lightning form
    const orbitAngle =
      vehicle.heading + Math.PI * 1.15 - ease * Math.PI * 1.15 + Math.sin(clamped * Math.PI) * 0.35;
    const burst = Math.exp(-Math.pow((clamped - 0.44) / 0.14, 2));
    const radius = THREE.MathUtils.lerp(3.6, 8.8, ease) + burst * 5.2;
    const height =
      THREE.MathUtils.lerp(1.25, 2.7, ease) + Math.sin(clamped * Math.PI) * 2.1 + burst * 1.6;
    const fwdX = -Math.sin(orbitAngle);
    const fwdZ = -Math.cos(orbitAngle);

    const shake = burst * 0.42;
    _desiredPos.set(
      vehicle.x - fwdX * radius + (Math.random() - 0.5) * shake,
      vehicle.y + height + (Math.random() - 0.5) * shake,
      vehicle.z - fwdZ * radius,
    );
    _desiredLook.set(vehicle.x, vehicle.y + 1.25, vehicle.z);
    const targetFov = 62 + burst * 18;
    if (Math.abs(camera.fov - targetFov) > 0.15) {
      camera.fov += (targetFov - camera.fov) * 0.18;
      camera.updateProjectionMatrix();
    }
    camera.up.set(0, 1, 0);
    camera.position.copy(_desiredPos);
    camera.lookAt(_desiredLook);
  }
}

function sampleBoomGroundClearance(
  vx: number,
  vz: number,
  cx: number,
  cz: number,
  mapId: MapId,
): number {
  let maxH = Math.max(
    getGroundHeight(cx, cz, mapId),
    getGroundHeight(cx + 2.4, cz, mapId),
    getGroundHeight(cx - 2.4, cz, mapId),
    getGroundHeight(cx, cz + 2.4, mapId),
    getGroundHeight(cx, cz - 2.4, mapId),
  );
  // Sample intermediate boom points so ridges between the car and camera never occlude/clip the frustum
  for (let i = 1; i <= 3; i++) {
    const t = i * 0.25;
    const sx = vx + (cx - vx) * t;
    const sz = vz + (cz - vz) * t;
    const h = getGroundHeight(sx, sz, mapId);
    if (h > maxH) maxH = h;
  }
  return maxH;
}

