import * as THREE from 'three';
import {
  ActiveSpawnedModelSummary,
  MapId,
} from './types';
import {
  computeConstrainedModelLaneOffset,
  computeConstrainedModelScale,
  detectStraightRoadContext,
  getSpeedModelById,
  kmhToMach,
  ModelVisualArchetype,
  SPEED_OF_SOUND_KMH,
  SpeedModelDefinition,
} from './modelLibrary';
import { getGroundHeight } from './worldData';

export interface ActiveSpeedModelInstance {
  instanceId: number;
  def: SpeedModelDefinition;
  axis: 'ns' | 'ew';
  spineCoord: number;
  dirSign: 1 | -1;
  heading: number;
  laneOffset: number;
  alongCoord: number; // Float64 coordinate along axis (X if 'ew', Z if 'ns')
  crossCoord: number; // Fixed coordinate perpendicular to travel axis
  yOffset: number;
  speedMs: number;
  animPhase: number;
  lastPlayerBoomTime: number;
  lastObserverBoomTime: number;
  group: THREE.Group;
  rigHandles: ModelRigHandles;
}

export interface ModelPassingEvent {
  modelName: string;
  speedKmh: number;
  isSupersonic: boolean; // true ONLY when speedKmh >= 1,235
  lateralDistM: number;
  worldX: number;
  worldY: number;
  worldZ: number;
  dirX: number;
  dirZ: number;
  target: 'player' | 'observer';
}

interface ModelRigHandles {
  root: THREE.Group;
  wheels: THREE.Object3D[];
  propeller: THREE.Object3D | null;
  limbL: THREE.Object3D | null;
  limbR: THREE.Object3D | null;
  armL: THREE.Object3D | null;
  armR: THREE.Object3D | null;
  plume: THREE.Object3D | null;
  machCone: THREE.Object3D | null;
  detailGroup: THREE.Group;
  beaconSprite: THREE.Mesh;
}

interface SonicShockwaveRing {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
}

const LANE_OFFSETS = [4.6, -4.6, 8.2, -8.2, 11.6, -11.6, 2.8, -2.8];
const MAX_ACTIVE_MODELS = 30;
const MAX_SHOCKWAVE_RINGS = 10;

/**
 * Pure swept-plane crossing check so even 1,000,000 km/h (277,778 m/s) objects
 * cannot tunnel past player or observer without triggering passing effects.
 */
export function computeSweptPlaneCrossing(
  prevAlong: number,
  currAlong: number,
  targetAlong: number,
): boolean {
  const d0 = prevAlong - targetAlong;
  const d1 = currAlong - targetAlong;
  return (d0 <= 0 && d1 >= 0) || (d0 >= 0 && d1 <= 0);
}

/**
 * Manages spawning, pooling, Float64 travel, LOD, zero-collision physics separation,
 * and exact Mach 1+ Sonic Boom & Wind Passing events for the Model Library.
 */
export class SpeedVisualizationSystem {
  private scene: THREE.Scene;
  private activeModels: ActiveSpeedModelInstance[] = [];
  private poolByArchetype = new Map<string, { group: THREE.Group; rigHandles: ModelRigHandles }[]>();
  private nextInstanceId = 1;
  private shockwaveRings: SonicShockwaveRing[] = [];
  private activeShockwaveCount = 0;
  private reusableEvents: ModelPassingEvent[] = [];
  private disposables: { dispose: () => void }[] = [];

  // Shared cached geometries to prevent allocation overhead
  private unitBox = new THREE.BoxGeometry(1, 1, 1);
  private wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.24, 14);
  private fuselageCyl = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);
  private noseCone = new THREE.ConeGeometry(0.5, 1, 12);
  private sphereGeo = new THREE.SphereGeometry(0.5, 12, 10);
  private torusGeo = new THREE.TorusGeometry(1.0, 0.08, 8, 20);
  private ringGeo = new THREE.RingGeometry(1.0, 1.45, 28);

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.wheelGeo.rotateZ(Math.PI / 2);
    this.fuselageCyl.rotateX(Math.PI / 2);
    this.noseCone.rotateX(-Math.PI / 2);
    this.disposables.push(
      this.unitBox,
      this.wheelGeo,
      this.fuselageCyl,
      this.noseCone,
      this.sphereGeo,
      this.torusGeo,
      this.ringGeo,
    );

    // Pre-allocate expanding sonic boom shockwave rings
    for (let i = 0; i < MAX_SHOCKWAVE_RINGS; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xe0f2fe,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.ringGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.disposables.push(mat);
      this.shockwaveRings.push({ mesh, mat, life: 1, maxLife: 0.55 });
    }
  }

  private buildModelRig(def: SpeedModelDefinition): { group: THREE.Group; rigHandles: ModelRigHandles } {
    const poolKey = `${def.archetype}:${def.primaryHex}:${def.accentHex}:${def.lengthM.toFixed(1)}`;
    const pool = this.poolByArchetype.get(poolKey);
    if (pool && pool.length > 0) {
      const reused = pool.pop()!;
      reused.group.visible = true;
      return reused;
    }

    const group = new THREE.Group();
    const detailGroup = new THREE.Group();
    group.add(detailGroup);

    const primaryMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(def.primaryHex),
      roughness: 0.34,
      metalness: 0.45,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(def.accentHex),
      roughness: 0.25,
      metalness: 0.65,
    });
    const darkMat = new THREE.MeshStandardMaterial({
      color: 0x18181b,
      roughness: 0.68,
      metalness: 0.2,
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      emissive: 0x0369a1,
      emissiveIntensity: 0.35,
      roughness: 0.1,
      metalness: 0.85,
    });
    const glowMat = new THREE.MeshBasicMaterial({
      color: def.speedKmh >= SPEED_OF_SOUND_KMH ? 0x38bdf8 : 0xf97316,
      transparent: true,
      opacity: 0.82,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.disposables.push(primaryMat, accentMat, darkMat, glassMat, glowMat);

    const wheels: THREE.Object3D[] = [];
    let propeller: THREE.Object3D | null = null;
    let limbL: THREE.Object3D | null = null;
    let limbR: THREE.Object3D | null = null;
    let armL: THREE.Object3D | null = null;
    let armR: THREE.Object3D | null = null;
    let plume: THREE.Object3D | null = null;
    let machCone: THREE.Object3D | null = null;

    const arch: ModelVisualArchetype = def.archetype;

    if (arch === 'human_walk' || arch === 'human_run') {
      // Articulated athletic human figure
      const torso = new THREE.Mesh(this.unitBox, primaryMat);
      torso.scale.set(0.38, 0.54, 0.22);
      torso.position.set(0, 1.16, 0);
      group.add(torso);

      const chestStripe = new THREE.Mesh(this.unitBox, accentMat);
      chestStripe.scale.set(0.4, 0.14, 0.23);
      chestStripe.position.set(0, 1.24, 0);
      detailGroup.add(chestStripe);

      const head = new THREE.Mesh(this.sphereGeo, accentMat);
      head.scale.setScalar(0.26);
      head.position.set(0, 1.58, 0);
      group.add(head);

      const legGeoWrap = new THREE.Group();
      legGeoWrap.position.set(-0.1, 0.88, 0);
      const lMesh = new THREE.Mesh(this.unitBox, darkMat);
      lMesh.scale.set(0.14, 0.78, 0.16);
      lMesh.position.set(0, -0.39, 0);
      legGeoWrap.add(lMesh);
      group.add(legGeoWrap);
      limbL = legGeoWrap;

      const legRWrap = new THREE.Group();
      legRWrap.position.set(0.1, 0.88, 0);
      const rMesh = new THREE.Mesh(this.unitBox, darkMat);
      rMesh.scale.set(0.14, 0.78, 0.16);
      rMesh.position.set(0, -0.39, 0);
      legRWrap.add(rMesh);
      group.add(legRWrap);
      limbR = legRWrap;

      const armLWrap = new THREE.Group();
      armLWrap.position.set(-0.26, 1.38, 0);
      const aLMesh = new THREE.Mesh(this.unitBox, primaryMat);
      aLMesh.scale.set(0.11, 0.48, 0.11);
      aLMesh.position.set(0, -0.22, 0);
      armLWrap.add(aLMesh);
      detailGroup.add(armLWrap);
      armL = armLWrap;

      const armRWrap = new THREE.Group();
      armRWrap.position.set(0.26, 1.38, 0);
      const aRMesh = new THREE.Mesh(this.unitBox, primaryMat);
      aRMesh.scale.set(0.11, 0.48, 0.11);
      aRMesh.position.set(0, -0.22, 0);
      armRWrap.add(aRMesh);
      detailGroup.add(armRWrap);
      armR = armRWrap;
    } else if (arch === 'cyclist') {
      // Racing road bicycle + tucked cyclist
      const wF = new THREE.Mesh(this.wheelGeo, darkMat);
      wF.scale.set(0.32, 0.96, 0.96);
      wF.position.set(0, 0.35, -0.62);
      const wR = new THREE.Mesh(this.wheelGeo, darkMat);
      wR.scale.set(0.32, 0.96, 0.96);
      wR.position.set(0, 0.35, 0.62);
      wheels.push(wF, wR);
      group.add(wF, wR);

      const frameBar = new THREE.Mesh(this.unitBox, primaryMat);
      frameBar.scale.set(0.08, 0.1, 1.25);
      frameBar.position.set(0, 0.68, 0);
      const fork = new THREE.Mesh(this.unitBox, accentMat);
      fork.scale.set(0.1, 0.56, 0.08);
      fork.position.set(0, 0.6, -0.52);
      fork.rotation.x = 0.25;
      group.add(frameBar, fork);

      const riderTorso = new THREE.Mesh(this.unitBox, primaryMat);
      riderTorso.scale.set(0.32, 0.24, 0.58);
      riderTorso.position.set(0, 1.05, 0.05);
      riderTorso.rotation.x = 0.35;
      const riderHead = new THREE.Mesh(this.sphereGeo, accentMat);
      riderHead.scale.set(0.24, 0.22, 0.32);
      riderHead.position.set(0, 1.24, -0.24);
      group.add(riderTorso, riderHead);
    } else if (arch === 'motorcycle') {
      // MotoGP sportbike + tucked rider
      const wF = new THREE.Mesh(this.wheelGeo, darkMat);
      wF.scale.set(0.65, 0.88, 0.88);
      wF.position.set(0, 0.32, -0.78);
      const wR = new THREE.Mesh(this.wheelGeo, darkMat);
      wR.scale.set(0.85, 0.92, 0.92);
      wR.position.set(0, 0.34, 0.78);
      wheels.push(wF, wR);
      group.add(wF, wR);

      const fairing = new THREE.Mesh(this.unitBox, primaryMat);
      fairing.scale.set(0.46, 0.48, 1.48);
      fairing.position.set(0, 0.64, -0.05);
      const windscreen = new THREE.Mesh(this.unitBox, glassMat);
      windscreen.scale.set(0.36, 0.24, 0.38);
      windscreen.position.set(0, 0.94, -0.55);
      windscreen.rotation.x = 0.55;
      const exhaust = new THREE.Mesh(this.fuselageCyl, accentMat);
      exhaust.scale.set(0.12, 0.12, 0.65);
      exhaust.position.set(0.24, 0.45, 0.75);
      const rider = new THREE.Mesh(this.unitBox, accentMat);
      rider.scale.set(0.38, 0.3, 0.75);
      rider.position.set(0, 1.02, 0.12);
      rider.rotation.x = 0.38;
      const helmet = new THREE.Mesh(this.sphereGeo, primaryMat);
      helmet.scale.setScalar(0.26);
      helmet.position.set(0, 1.18, -0.25);
      group.add(fairing, rider, helmet);
      detailGroup.add(windscreen, exhaust);
    } else if (
      arch === 'city_car' ||
      arch === 'sports_car' ||
      arch === 'supercar' ||
      arch === 'experimental_car'
    ) {
      const L = def.lengthM;
      const W = def.widthM;
      const H = def.heightM;

      const lowerHull = new THREE.Mesh(this.unitBox, primaryMat);
      lowerHull.scale.set(W, H * 0.44, L);
      lowerHull.position.set(0, H * 0.28 + 0.14, 0);
      group.add(lowerHull);

      const noseSlope = new THREE.Mesh(this.unitBox, primaryMat);
      noseSlope.scale.set(W * 0.88, H * 0.24, L * 0.36);
      noseSlope.position.set(0, H * 0.46, -L * 0.28);
      noseSlope.rotation.x = 0.14;
      group.add(noseSlope);

      const cabin = new THREE.Mesh(this.unitBox, glassMat);
      cabin.scale.set(W * (arch === 'experimental_car' ? 0.48 : 0.78), H * 0.38, L * 0.42);
      cabin.position.set(0, H * 0.66, arch === 'city_car' ? 0.05 : 0.12);
      group.add(cabin);

      const splitter = new THREE.Mesh(this.unitBox, darkMat);
      splitter.scale.set(W * 1.02, 0.08, 0.38);
      splitter.position.set(0, 0.16, -L * 0.5);
      detailGroup.add(splitter);

      if (arch === 'supercar' || arch === 'experimental_car') {
        const wing = new THREE.Mesh(this.unitBox, accentMat);
        wing.scale.set(W * 0.98, 0.08, 0.44);
        wing.position.set(0, H * 0.92, L * 0.45);
        const pylon = new THREE.Mesh(this.unitBox, darkMat);
        pylon.scale.set(0.14, H * 0.45, 0.35);
        pylon.position.set(0, H * 0.72, L * 0.44);
        detailGroup.add(wing, pylon);
      }

      if (arch === 'experimental_car') {
        const fin = new THREE.Mesh(this.unitBox, accentMat);
        fin.scale.set(0.08, H * 0.55, L * 0.42);
        fin.position.set(0, H * 0.85, L * 0.24);
        detailGroup.add(fin);

        const plumeCone = new THREE.Mesh(this.noseCone, glowMat);
        plumeCone.rotation.x = Math.PI;
        plumeCone.scale.set(0.55, 0.55, 2.8);
        plumeCone.position.set(0, H * 0.42, L * 0.5 + 1.4);
        detailGroup.add(plumeCone);
        plume = plumeCone;
      }

      const wOffsets: [number, number][] = [
        [-W * 0.46, -L * 0.32],
        [W * 0.46, -L * 0.32],
        [-W * 0.46, L * 0.32],
        [W * 0.46, L * 0.32],
      ];
      for (const [wx, wz] of wOffsets) {
        const w = new THREE.Mesh(this.wheelGeo, darkMat);
        w.scale.set(1.0, 0.98, 0.98);
        w.position.set(wx, 0.36, wz);
        wheels.push(w);
        group.add(w);
      }
    } else if (arch === 'high_speed_train' || arch === 'maglev_train') {
      const L = def.lengthM;
      const W = def.widthM;
      const H = def.heightM;

      const body = new THREE.Mesh(this.unitBox, primaryMat);
      body.scale.set(W, H * 0.78, L * 0.84);
      body.position.set(0, H * 0.46, L * 0.06);
      group.add(body);

      const nose = new THREE.Mesh(this.noseCone, primaryMat);
      nose.scale.set(W * 0.96, H * 0.72, L * 0.22);
      nose.position.set(0, H * 0.38, -L * 0.42);
      group.add(nose);

      const stripe = new THREE.Mesh(this.unitBox, accentMat);
      stripe.scale.set(W * 1.02, 0.42, L * 0.82);
      stripe.position.set(0, H * 0.34, L * 0.06);
      detailGroup.add(stripe);

      const winBand = new THREE.Mesh(this.unitBox, glassMat);
      winBand.scale.set(W * 1.03, 0.52, L * 0.74);
      winBand.position.set(0, H * 0.62, L * 0.05);
      detailGroup.add(winBand);

      if (arch === 'high_speed_train') {
        const panto = new THREE.Mesh(this.unitBox, darkMat);
        panto.scale.set(0.95, 0.45, 1.4);
        panto.position.set(0, H * 0.95, -L * 0.15);
        detailGroup.add(panto);
      } else {
        const skirtGlow = new THREE.Mesh(this.unitBox, glowMat);
        skirtGlow.scale.set(W * 1.06, 0.16, L * 0.84);
        skirtGlow.position.set(0, 0.12, L * 0.06);
        detailGroup.add(skirtGlow);
      }
    } else if (arch === 'prop_plane') {
      const fuse = new THREE.Mesh(this.fuselageCyl, primaryMat);
      fuse.scale.set(1.25, 1.25, def.lengthM);
      group.add(fuse);

      const wing = new THREE.Mesh(this.unitBox, accentMat);
      wing.scale.set(def.widthM, 0.18, 1.85);
      wing.position.set(0, 0, -0.6);
      group.add(wing);

      const tailV = new THREE.Mesh(this.unitBox, accentMat);
      tailV.scale.set(0.14, 1.5, 1.1);
      tailV.position.set(0, 0.78, def.lengthM * 0.42);
      const tailH = new THREE.Mesh(this.unitBox, primaryMat);
      tailH.scale.set(3.2, 0.12, 0.85);
      tailH.position.set(0, 0.15, def.lengthM * 0.42);
      const canopy = new THREE.Mesh(this.sphereGeo, glassMat);
      canopy.scale.set(0.9, 0.75, 2.2);
      canopy.position.set(0, 0.65, -0.4);
      detailGroup.add(tailV, tailH, canopy);

      const propHub = new THREE.Group();
      propHub.position.set(0, 0, -def.lengthM * 0.5 - 0.15);
      const blade1 = new THREE.Mesh(this.unitBox, darkMat);
      blade1.scale.set(2.4, 0.22, 0.06);
      const blade2 = new THREE.Mesh(this.unitBox, darkMat);
      blade2.scale.set(0.22, 2.4, 0.06);
      propHub.add(blade1, blade2);
      group.add(propHub);
      propeller = propHub;
    } else if (arch === 'commercial_jet' || arch === 'fighter_jet' || arch === 'hypersonic_jet') {
      const L = def.lengthM;
      const W = def.widthM;
      const fuse = new THREE.Mesh(this.fuselageCyl, primaryMat);
      fuse.scale.set(arch === 'commercial_jet' ? 2.2 : 1.35, arch === 'commercial_jet' ? 2.2 : 1.15, L * 0.78);
      group.add(fuse);

      const nose = new THREE.Mesh(this.noseCone, primaryMat);
      nose.scale.set(arch === 'commercial_jet' ? 2.1 : 1.25, arch === 'commercial_jet' ? 2.1 : 1.05, L * 0.26);
      nose.position.set(0, 0, -L * 0.5);
      group.add(nose);

      const wing = new THREE.Mesh(this.unitBox, accentMat);
      wing.scale.set(W, 0.18, arch === 'commercial_jet' ? 3.8 : L * 0.42);
      wing.position.set(0, -0.1, arch === 'commercial_jet' ? 0.5 : 1.4);
      group.add(wing);

      const tail = new THREE.Mesh(this.unitBox, accentMat);
      tail.scale.set(0.18, def.heightM * 0.68, 2.4);
      tail.position.set(0, def.heightM * 0.34, L * 0.36);
      const cockpit = new THREE.Mesh(this.sphereGeo, glassMat);
      cockpit.scale.set(1.1, 0.85, 2.6);
      cockpit.position.set(0, 0.75, -L * 0.28);
      detailGroup.add(tail, cockpit);

      const burner = new THREE.Mesh(this.noseCone, glowMat);
      burner.rotation.x = Math.PI;
      burner.scale.set(1.15, 1.15, 4.5);
      burner.position.set(0, 0, L * 0.42 + 2.2);
      detailGroup.add(burner);
      plume = burner;
    } else if (arch === 'rocket' || arch === 'spacecraft') {
      const L = def.lengthM;
      const stage = new THREE.Mesh(this.fuselageCyl, primaryMat);
      stage.scale.set(def.widthM * 0.6, def.widthM * 0.6, L * 0.75);
      group.add(stage);

      const fairing = new THREE.Mesh(this.noseCone, accentMat);
      fairing.scale.set(def.widthM * 0.62, def.widthM * 0.62, L * 0.25);
      fairing.position.set(0, 0, -L * 0.5);
      group.add(fairing);

      if (arch === 'spacecraft') {
        const deltaWing = new THREE.Mesh(this.unitBox, darkMat);
        deltaWing.scale.set(def.widthM, 0.2, L * 0.5);
        deltaWing.position.set(0, -0.35, 1.5);
        group.add(deltaWing);
      } else {
        for (let f = 0; f < 4; f++) {
          const fin = new THREE.Mesh(this.unitBox, accentMat);
          fin.scale.set(0.18, 1.8, 2.6);
          const ang = (f * Math.PI) / 2;
          fin.position.set(Math.cos(ang) * 1.35, Math.sin(ang) * 1.35, L * 0.3);
          fin.rotation.z = ang;
          detailGroup.add(fin);
        }
      }

      const thruster = new THREE.Mesh(this.noseCone, glowMat);
      thruster.rotation.x = Math.PI;
      thruster.scale.set(2.2, 2.2, 7.5);
      thruster.position.set(0, 0, L * 0.42 + 3.6);
      detailGroup.add(thruster);
      plume = thruster;
    } else if (arch === 'reentry_capsule') {
      const capsule = new THREE.Mesh(this.noseCone, primaryMat);
      capsule.scale.set(def.widthM, def.heightM, def.lengthM);
      group.add(capsule);

      const shield = new THREE.Mesh(this.sphereGeo, glowMat);
      shield.scale.set(def.widthM * 1.28, def.heightM * 1.28, def.lengthM * 0.55);
      shield.position.set(0, 0, -def.lengthM * 0.35);
      group.add(shield);
      plume = shield;
    } else if (arch === 'space_probe') {
      const bus = new THREE.Mesh(this.unitBox, primaryMat);
      bus.scale.set(2.2, 1.8, 3.6);
      group.add(bus);

      const dish = new THREE.Mesh(this.noseCone, accentMat);
      dish.scale.set(2.8, 2.8, 1.1);
      dish.position.set(0, 0, -2.2);
      const panelL = new THREE.Mesh(this.unitBox, glassMat);
      panelL.scale.set(4.2, 0.12, 1.6);
      panelL.position.set(-3.4, 0, 0.4);
      const panelR = new THREE.Mesh(this.unitBox, glassMat);
      panelR.scale.set(4.2, 0.12, 1.6);
      panelR.position.set(3.4, 0, 0.4);
      group.add(dish);
      detailGroup.add(panelL, panelR);

      const ion = new THREE.Mesh(this.noseCone, glowMat);
      ion.rotation.x = Math.PI;
      ion.scale.set(1.3, 1.3, 4.8);
      ion.position.set(0, 0, 4.2);
      detailGroup.add(ion);
      plume = ion;
    } else {
      // ultra_object: Relativistic plasma spear + magnetic containment rings
      const core = new THREE.Mesh(this.noseCone, primaryMat);
      core.scale.set(2.4, 2.4, def.lengthM);
      group.add(core);

      for (let r = 0; r < 3; r++) {
        const ring = new THREE.Mesh(this.torusGeo, accentMat);
        ring.scale.setScalar(1.35 + r * 0.45);
        ring.position.set(0, 0, -2.0 + r * 2.4);
        detailGroup.add(ring);
      }

      const wake = new THREE.Mesh(this.noseCone, glowMat);
      wake.rotation.x = Math.PI;
      wake.scale.set(2.6, 2.6, 12.0);
      wake.position.set(0, 0, 6.2);
      detailGroup.add(wake);
      plume = wake;
    }

    // Supersonic attached Mach vapor cone ONLY on >= 1,235 km/h models
    if (def.speedKmh >= SPEED_OF_SOUND_KMH) {
      const coneMat = new THREE.MeshBasicMaterial({
        color: 0xe0f2fe,
        transparent: true,
        opacity: 0.26,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      this.disposables.push(coneMat);
      const cone = new THREE.Mesh(this.noseCone, coneMat);
      cone.scale.set(def.widthM * 1.45, def.heightM * 1.45, Math.max(4.5, def.lengthM * 0.72));
      cone.position.set(0, def.heightM * 0.35, -def.lengthM * 0.15);
      group.add(cone);
      machCone = cone;
    }

    // Distant visibility beacon sphere (>600m LOD fallback so ultra-fast objects remain visible)
    const beaconMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(def.accentHex),
    });
    this.disposables.push(beaconMat);
    const beaconSprite = new THREE.Mesh(this.sphereGeo, beaconMat);
    beaconSprite.scale.setScalar(1.8);
    beaconSprite.position.set(0, def.heightM * 0.5, 0);
    beaconSprite.visible = false;
    group.add(beaconSprite);

    return {
      group,
      rigHandles: {
        root: group,
        wheels,
        propeller,
        limbL,
        limbR,
        armL,
        armR,
        plume,
        machCone,
        detailGroup,
        beaconSprite,
      },
    };
  }

  private triggerShockwaveRing(
    x: number,
    y: number,
    z: number,
    heading: number,
    isSupersonic: boolean,
  ): void {
    for (let i = 0; i < this.shockwaveRings.length; i++) {
      const r = this.shockwaveRings[i];
      if (!r.mesh.visible) {
        r.life = 0;
        r.maxLife = isSupersonic ? 0.55 : 0.32;
        r.mesh.position.set(x, y + 1.2, z);
        r.mesh.rotation.set(0, heading, 0);
        r.mesh.scale.setScalar(isSupersonic ? 1.8 : 0.9);
        r.mat.color.setHex(isSupersonic ? 0xe0f2fe : 0xd4d4d8);
        r.mat.opacity = isSupersonic ? 0.72 : 0.34;
        r.mesh.visible = true;
        this.activeShockwaveCount++;
        return;
      }
    }
  }

  public spawnModel(
    modelId: string,
    playerX: number,
    playerZ: number,
    playerHeading: number,
    mapId: MapId = 'horizon_valley',
  ): { ok: boolean; error?: string; instance?: ActiveSpeedModelInstance } {
    const def = getSpeedModelById(modelId);
    if (!def) {
      return { ok: false, error: 'Model not found in Speed Visualization Library.' };
    }

    const roadCtx = detectStraightRoadContext(playerX, playerZ, playerHeading, mapId);
    if (!roadCtx.isStraight) {
      return {
        ok: false,
        error: 'Straight Highway Only: Models cannot spawn on curved/winding roads.',
      };
    }

    if (this.activeModels.length >= MAX_ACTIVE_MODELS) {
      const oldest = this.activeModels.shift()!;
      this.recycleModel(oldest);
    }

    // Fit wide models (jets, rockets, probes) strictly inside asphalt edges
    const visualScale = computeConstrainedModelScale(def.widthM, roadCtx.roadHalfWidth);
    const halfVisualWidth = (def.widthM * visualScale) * 0.5;

    // Choose non-overlapping adjacent lateral lane offset strictly inside the road
    const usedLanes = new Set(this.activeModels.map((m) => m.laneOffset));
    const preferred = LANE_OFFSETS.find(
      (l) => Math.abs(l) + halfVisualWidth <= roadCtx.roadHalfWidth - 0.55 && !usedLanes.has(l),
    );
    const laneOffset = computeConstrainedModelLaneOffset(
      this.activeModels.length,
      roadCtx.roadHalfWidth,
      halfVisualWidth,
      preferred,
    );

    // Spawn behind player with lane-tier stagger so even 30 simultaneous models don't overlap on launch
    const speedMs = def.speedKmh / 3.6;
    const tierIdx = Math.floor(this.activeModels.length / LANE_OFFSETS.length);
    const staggerM = tierIdx * (14 + def.lengthM * 1.15);
    const behindDistM = Math.min(3600, Math.max(24, speedMs * 0.45) + staggerM);
    const playerAlong = roadCtx.axis === 'ns' ? playerZ : playerX;
    const alongCoord = playerAlong - roadCtx.dirSign * behindDistM;
    const crossCoord = roadCtx.spineCoord + laneOffset;

    const worldX = roadCtx.axis === 'ns' ? crossCoord : alongCoord;
    const worldZ = roadCtx.axis === 'ns' ? alongCoord : crossCoord;
    const groundY = getGroundHeight(worldX, worldZ, mapId);

    const built = this.buildModelRig(def);
    built.group.scale.setScalar(visualScale);
    built.group.position.set(worldX, groundY + def.groundClearanceM * visualScale, worldZ);
    built.group.rotation.set(0, roadCtx.heading, 0);
    if (!built.group.parent) {
      this.scene.add(built.group);
    }

    const instance: ActiveSpeedModelInstance = {
      instanceId: this.nextInstanceId++,
      def,
      axis: roadCtx.axis,
      spineCoord: roadCtx.spineCoord,
      dirSign: roadCtx.dirSign,
      heading: roadCtx.heading,
      laneOffset,
      alongCoord,
      crossCoord,
      yOffset: def.groundClearanceM * visualScale,
      speedMs,
      animPhase: Math.random() * Math.PI * 2,
      lastPlayerBoomTime: -10,
      lastObserverBoomTime: -10,
      group: built.group,
      rigHandles: built.rigHandles,
    };

    this.activeModels.push(instance);
    return { ok: true, instance };
  }

  private recycleModel(m: ActiveSpeedModelInstance): void {
    m.group.visible = false;
    m.group.scale.setScalar(1);
    const poolKey = `${m.def.archetype}:${m.def.primaryHex}:${m.def.accentHex}:${m.def.lengthM.toFixed(1)}`;
    let pool = this.poolByArchetype.get(poolKey);
    if (!pool) {
      pool = [];
      this.poolByArchetype.set(poolKey, pool);
    }
    pool.push({ group: m.group, rigHandles: m.rigHandles });
  }

  public despawnModel(instanceId: number): void {
    const idx = this.activeModels.findIndex((m) => m.instanceId === instanceId);
    if (idx >= 0) {
      const [removed] = this.activeModels.splice(idx, 1);
      this.recycleModel(removed);
    }
  }

  public clearAll(): void {
    while (this.activeModels.length > 0) {
      const m = this.activeModels.pop()!;
      this.recycleModel(m);
    }
  }

  public update(
    dt: number,
    elapsed: number,
    playerX: number,
    playerZ: number,
    observerPos: { active: boolean; x: number; z: number } | null,
    mapId: MapId = 'horizon_valley',
  ): ModelPassingEvent[] {
    this.reusableEvents.length = 0;
    if (this.activeModels.length === 0 && this.activeShockwaveCount === 0) {
      return this.reusableEvents;
    }
    const events = this.reusableEvents;

    // Update expanding shockwave rings
    if (this.activeShockwaveCount > 0) {
      for (let i = 0; i < this.shockwaveRings.length; i++) {
        const r = this.shockwaveRings[i];
        if (!r.mesh.visible) continue;
        r.life += dt;
        if (r.life >= r.maxLife) {
          r.mesh.visible = false;
          this.activeShockwaveCount = Math.max(0, this.activeShockwaveCount - 1);
          continue;
        }
        const t = r.life / r.maxLife;
        const s = 1.6 + t * 24.0;
        r.mesh.scale.setScalar(s);
        r.mat.opacity = (1 - t) * 0.65;
      }
    }

    for (let i = 0; i < this.activeModels.length; i++) {
      const m = this.activeModels[i];
      const prevAlong = m.alongCoord;
      const stepDist = m.speedMs * dt * m.dirSign;
      m.alongCoord += stepDist;

      const worldX = m.axis === 'ns' ? m.crossCoord : m.alongCoord;
      const worldZ = m.axis === 'ns' ? m.alongCoord : m.crossCoord;
      const groundY = getGroundHeight(worldX, worldZ, mapId);
      const worldY = groundY + m.yOffset;
      m.group.position.set(worldX, worldY, worldZ);

      const distToCamRef = Math.hypot(
        worldX - (observerPos?.active ? observerPos.x : playerX),
        worldZ - (observerPos?.active ? observerPos.z : playerZ),
      );
      const handles = m.rigHandles;
      const showDetail = distToCamRef < 520;
      handles.detailGroup.visible = showDetail;
      handles.beaconSprite.visible = distToCamRef > 420 && distToCamRef < 6500;
      m.group.visible = distToCamRef < 7000;

      // Speed-accurate articulation ONLY when within close/mid visual LOD range
      if (showDetail) {
        let phaseRate = Math.max(3, Math.min(24, m.speedMs * 1.4));
        if ((m.def.archetype === 'human_run' || m.def.archetype === 'human_walk') && m.def.speedKmh > 50000) {
          const slowT = Math.min(1, Math.max(0, (m.def.speedKmh - 50000) / 50000));
          const smooth = slowT * slowT * (3 - 2 * slowT);
          phaseRate = 24 * (1 - smooth) + 0.14 * smooth;
        }
        m.animPhase += dt * phaseRate;
        const wheelRotDelta = (m.speedMs * dt) / 0.36;
        for (let w = 0; w < handles.wheels.length; w++) {
          handles.wheels[w].rotation.x -= wheelRotDelta;
        }
        if (handles.propeller) {
          handles.propeller.rotation.z += dt * 42;
        }
        if (handles.limbL && handles.limbR) {
          const strideAmp = m.def.speedKmh > 20 ? 0.85 : m.def.speedKmh > 10 ? 0.65 : 0.42;
          const swing = Math.sin(m.animPhase) * strideAmp;
          handles.limbL.rotation.x = swing;
          handles.limbR.rotation.x = -swing;
          if (handles.armL && handles.armR) {
            handles.armL.rotation.x = -swing * 0.8;
            handles.armR.rotation.x = swing * 0.8;
          }
        }
        if (handles.plume) {
          const flicker = 0.85 + Math.sin(elapsed * 32 + m.instanceId) * 0.18;
          handles.plume.scale.z = Math.max(2, handles.plume.scale.z) * (0.98 + flicker * 0.02);
        }
      }

      const dirX = -Math.sin(m.heading);
      const dirZ = -Math.cos(m.heading);
      const isSupersonic = m.def.speedKmh >= SPEED_OF_SOUND_KMH;

      // Swept crossing detection against Player plane
      const playerAlong = m.axis === 'ns' ? playerZ : playerX;
      const playerCross = m.axis === 'ns' ? playerX : playerZ;
      const latPlayer = Math.abs(m.crossCoord - playerCross);
      if (
        elapsed - m.lastPlayerBoomTime > 0.35 &&
        latPlayer < 120 &&
        computeSweptPlaneCrossing(prevAlong, m.alongCoord, playerAlong)
      ) {
        m.lastPlayerBoomTime = elapsed;
        this.triggerShockwaveRing(worldX, worldY, worldZ, m.heading, isSupersonic);
        events.push({
          modelName: m.def.name,
          speedKmh: m.def.speedKmh,
          isSupersonic,
          lateralDistM: latPlayer,
          worldX,
          worldY,
          worldZ,
          dirX,
          dirZ,
          target: 'player',
        });
      }

      // Swept crossing detection against Observer roadside plane
      if (observerPos?.active) {
        const obsAlong = m.axis === 'ns' ? observerPos.z : observerPos.x;
        const obsCross = m.axis === 'ns' ? observerPos.x : observerPos.z;
        const latObs = Math.abs(m.crossCoord - obsCross);
        if (
          elapsed - m.lastObserverBoomTime > 0.35 &&
          latObs < 140 &&
          computeSweptPlaneCrossing(prevAlong, m.alongCoord, obsAlong)
        ) {
          m.lastObserverBoomTime = elapsed;
          this.triggerShockwaveRing(worldX, worldY, worldZ, m.heading, isSupersonic);
          events.push({
            modelName: m.def.name,
            speedKmh: m.def.speedKmh,
            isSupersonic,
            lateralDistM: latObs,
            worldX,
            worldY,
            worldZ,
            dirX,
            dirZ,
            target: 'observer',
          });
        }
      }
    }

    return events;
  }

  public getActiveCount(): number {
    return this.activeModels.length;
  }

  public getActiveSummaries(refX: number, refZ: number): ActiveSpawnedModelSummary[] {
    return this.activeModels.map((m) => {
      const wx = m.axis === 'ns' ? m.crossCoord : m.alongCoord;
      const wz = m.axis === 'ns' ? m.alongCoord : m.crossCoord;
      return {
        instanceId: m.instanceId,
        modelId: m.def.id,
        name: m.def.name,
        speedKmh: m.def.speedKmh,
        mach: Number(kmhToMach(m.def.speedKmh).toFixed(2)),
        distanceM: Math.round(Math.hypot(wx - refX, wz - refZ)),
        laneOffsetM: m.laneOffset,
      };
    });
  }

  public getTrackingTargetForObserver(): {
    x: number;
    y: number;
    z: number;
    name: string;
    speedKmh: number;
  } | null {
    if (this.activeModels.length === 0) return null;
    const m = this.activeModels[this.activeModels.length - 1];
    return {
      x: m.group.position.x,
      y: m.group.position.y + m.def.heightM * 0.4,
      z: m.group.position.z,
      name: m.def.name,
      speedKmh: m.def.speedKmh,
    };
  }

  public dispose(): void {
    this.clearAll();
    for (const pool of this.poolByArchetype.values()) {
      for (const item of pool) {
        item.group.parent?.remove(item.group);
      }
    }
    this.poolByArchetype.clear();
    for (const r of this.shockwaveRings) {
      r.mesh.parent?.remove(r.mesh);
    }
    for (const d of this.disposables) d.dispose();
  }
}
