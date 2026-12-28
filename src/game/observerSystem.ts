import * as THREE from 'three';
import {
  MapId,
  ObserverAngleId,
  ObserverSettings,
  ObserverTelemetry,
} from './types';
import { detectStraightRoadContext } from './modelLibrary';
import { getGroundHeight } from './worldData';

export const DEFAULT_OBSERVER_SETTINGS: ObserverSettings = {
  angle: 'side',
  distance: 10,
  height: 2.1,
  fov: 64,
  rotationDeg: 0,
  alongOffset: 0,
  lateralOffset: 0,
  trackingTarget: 'off', // OFF by default: strictly fixed independent roadside camera
  smoothness: 0.72,
};

export const OBSERVER_ANGLE_PRESETS: { id: ObserverAngleId; label: string }[] = [
  { id: 'side', label: 'Side View' },
  { id: 'front', label: 'Front View' },
  { id: 'rear', label: 'Rear View' },
  { id: 'wide', label: 'Wide Track' },
  { id: 'low', label: 'Low-Angle' },
];

export class ObserverSystem {
  public active = false;
  public settings: ObserverSettings = { ...DEFAULT_OBSERVER_SETTINGS };
  public x = 22;
  public y = 0;
  public z = -220;
  public heading = 0; // faces direction of highway (-Z)
  public placedOnce = false;

  private passingBannerTimer = 0;
  private passingModelName: string | null = null;
  private passingModelSpeedKmh: number | null = null;

  private root: THREE.Group;
  private headGroup: THREE.Group;
  private torsoGroup: THREE.Group;
  private disposables: { dispose: () => void }[] = [];

  constructor(scene: THREE.Scene) {
    this.root = new THREE.Group();
    this.root.visible = false;

    const vestMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.52,
      metalness: 0.15,
    });
    const jacketMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.65,
      metalness: 0.15,
    });
    const skinMat = new THREE.MeshStandardMaterial({
      color: 0xfde68a,
      roughness: 0.55,
    });
    const lensMat = new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      emissive: 0x0284c7,
      emissiveIntensity: 0.45,
      roughness: 0.15,
      metalness: 0.85,
    });
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
    });
    this.disposables.push(vestMat, jacketMat, skinMat, lensMat, shadowMat);

    const legGeo = new THREE.CylinderGeometry(0.08, 0.065, 0.84, 8);
    const torsoGeo = new THREE.BoxGeometry(0.42, 0.52, 0.24);
    const armGeo = new THREE.CylinderGeometry(0.055, 0.048, 0.5, 8);
    const headGeo = new THREE.SphereGeometry(0.14, 12, 10);
    const headsetGeo = new THREE.BoxGeometry(0.32, 0.09, 0.14);
    const camGeo = new THREE.BoxGeometry(0.22, 0.14, 0.28);
    const tripodLegGeo = new THREE.CylinderGeometry(0.02, 0.015, 1.45, 6);
    const shadowGeo = new THREE.CircleGeometry(0.48, 16);
    shadowGeo.rotateX(-Math.PI / 2);

    this.disposables.push(
      legGeo,
      torsoGeo,
      armGeo,
      headGeo,
      headsetGeo,
      camGeo,
      tripodLegGeo,
      shadowGeo,
    );

    const legL = new THREE.Mesh(legGeo, jacketMat);
    legL.position.set(-0.11, 0.42, 0);
    const legR = new THREE.Mesh(legGeo, jacketMat);
    legR.position.set(0.11, 0.42, 0);
    this.root.add(legL, legR);

    this.torsoGroup = new THREE.Group();
    this.torsoGroup.position.set(0, 1.12, 0);
    const torso = new THREE.Mesh(torsoGeo, vestMat);
    const armL = new THREE.Mesh(armGeo, jacketMat);
    armL.position.set(-0.27, -0.02, 0);
    armL.rotation.z = 0.08;
    const armR = new THREE.Mesh(armGeo, jacketMat);
    armR.position.set(0.27, -0.02, -0.08);
    armR.rotation.x = -0.35;
    this.torsoGroup.add(torso, armL, armR);
    this.root.add(this.torsoGroup);

    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 0.36, 0);
    const head = new THREE.Mesh(headGeo, skinMat);
    const headset = new THREE.Mesh(headsetGeo, lensMat);
    headset.position.set(0, 0.02, -0.06);
    this.headGroup.add(head, headset);
    this.torsoGroup.add(this.headGroup);

    // Trackside speed telemetry camera on compact roadside stand
    const camRig = new THREE.Group();
    camRig.position.set(0.55, 0, -0.35);
    const tripod = new THREE.Mesh(tripodLegGeo, jacketMat);
    tripod.position.set(0, 0.72, 0);
    const camBody = new THREE.Mesh(camGeo, jacketMat);
    camBody.position.set(0, 1.48, 0);
    const camLens = new THREE.Mesh(headsetGeo, lensMat);
    camLens.scale.set(0.45, 0.65, 0.55);
    camLens.position.set(-0.14, 1.48, 0);
    camRig.add(tripod, camBody, camLens);
    this.root.add(camRig);

    const shadow = new THREE.Mesh(shadowGeo, shadowMat);
    shadow.position.y = 0.03;
    this.root.add(shadow);

    scene.add(this.root);
  }

  public placeAheadOfPlayer(
    playerX: number,
    playerZ: number,
    playerHeading: number,
    mapId: MapId = 'horizon_valley',
    aheadDistanceM = 180,
  ): void {
    const roadCtx = detectStraightRoadContext(playerX, playerZ, playerHeading, mapId);
    if (roadCtx.isStraight) {
      const playerAlong = roadCtx.axis === 'ns' ? playerZ : playerX;
      const targetAlong = playerAlong + roadCtx.dirSign * aheadDistanceM;
      const shoulderCross = roadCtx.spineCoord + 22.5;
      this.x = roadCtx.axis === 'ns' ? shoulderCross : targetAlong;
      this.z = roadCtx.axis === 'ns' ? targetAlong : shoulderCross;
      this.heading = roadCtx.heading;
    } else {
      const fwdX = -Math.sin(playerHeading);
      const fwdZ = -Math.cos(playerHeading);
      const rightX = Math.cos(playerHeading);
      const rightZ = -Math.sin(playerHeading);
      this.x = playerX + fwdX * aheadDistanceM + rightX * 18;
      this.z = playerZ + fwdZ * aheadDistanceM + rightZ * 18;
      this.heading = playerHeading;
    }
    this.y = getGroundHeight(this.x, this.z, mapId);
    this.placedOnce = true;
    this.syncCharacterVisual();
  }

  public setEnabled(
    enabled: boolean,
    playerX: number,
    playerZ: number,
    playerHeading: number,
    mapId: MapId,
  ): void {
    this.active = enabled;
    if (enabled && !this.placedOnce) {
      this.placeAheadOfPlayer(playerX, playerZ, playerHeading, mapId, 160);
    }
    this.root.visible = enabled;
  }

  public recordPassingEvent(modelName: string, speedKmh: number): void {
    this.passingModelName = modelName;
    this.passingModelSpeedKmh = speedKmh;
    this.passingBannerTimer = 2.6;
  }

  public updateSettings(patch: Partial<ObserverSettings>): void {
    this.settings = { ...this.settings, ...patch };
  }

  public update(dt: number, elapsed: number): void {
    if (this.passingBannerTimer > 0) {
      this.passingBannerTimer = Math.max(0, this.passingBannerTimer - dt);
      if (this.passingBannerTimer <= 0) {
        this.passingModelName = null;
        this.passingModelSpeedKmh = null;
      }
    }
    if (!this.active) return;

    this.root.position.set(this.x, this.y, this.z);
    // Stand on right shoulder facing across the highway lanes
    this.root.rotation.set(0, this.heading + Math.PI * 0.5, 0);
    // Subtle natural breathing & roadside telemetry head scan
    this.torsoGroup.position.y = 1.12 + Math.sin(elapsed * 2.1) * 0.014;
    this.headGroup.rotation.y = Math.sin(elapsed * 0.85) * 0.28;
  }

  private syncCharacterVisual(): void {
    this.root.position.set(this.x, this.y, this.z);
    this.root.rotation.set(0, this.heading + Math.PI * 0.5, 0);
  }

  public getTelemetry(
    playerSpeedKmh: number,
    activeModelCount: number,
    isOnStraightRoad: boolean,
  ): ObserverTelemetry {
    const compareSpeed = this.passingModelSpeedKmh ?? 0;
    return {
      active: this.active,
      observerX: Math.round(this.x),
      observerY: Number(this.y.toFixed(1)),
      observerZ: Math.round(this.z),
      observerHeading: this.heading,
      passingModelName: this.passingModelName,
      passingModelSpeedKmh: this.passingModelSpeedKmh,
      speedDifferenceKmh: Math.round(Math.abs(compareSpeed - playerSpeedKmh)),
      activeModelCount,
      isOnStraightRoad,
    };
  }

  public dispose(): void {
    this.root.parent?.remove(this.root);
    for (const d of this.disposables) d.dispose();
  }
}
