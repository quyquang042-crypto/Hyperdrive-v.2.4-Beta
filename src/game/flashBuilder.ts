import * as THREE from 'three';
import type { CarModelHandles } from './carBuilder';
import type { VehicleCustomization, VehicleSpec } from './types';

export type FlashAnimState =
  | 'idle'
  | 'walk'
  | 'run'
  | 'sprint'
  | 'max_speed'
  | 'turn'
  | 'sharp_turn'
  | 'brake'
  | 'jump'
  | 'land'
  | 'speed_force';

export interface FlashAnimationContext {
  speedKmh: number;
  steerAngle: number;
  throttle: number;
  brakeAmount: number;
  grounded: boolean;
  verticalSpeed: number;
  speedForceActive: boolean;
  isDrifting: boolean;
}

export function resolveFlashAnimState(ctx: FlashAnimationContext): FlashAnimState {
  if (!ctx.grounded) {
    return ctx.verticalSpeed < -2.0 ? 'land' : 'jump';
  }
  if (ctx.speedForceActive) return 'speed_force';
  if (ctx.brakeAmount > 0.35 && ctx.speedKmh > 12) return 'brake';
  const absSteer = Math.abs(ctx.steerAngle);
  if (ctx.speedKmh > 25 && (absSteer > 0.32 || ctx.isDrifting)) return 'sharp_turn';
  if (ctx.speedKmh > 15 && absSteer > 0.14) return 'turn';
  if (ctx.speedKmh >= 1_000_000) return 'max_speed';
  if (ctx.speedKmh >= 420) return 'sprint';
  if (ctx.speedKmh >= 24) return 'run';
  if (ctx.speedKmh >= 2.5) return 'walk';
  return 'idle';
}

export const FLASH_SLOWMO_THRESHOLD_KMH = 3600;

/**
 * Pure helper computing The Flash's running stride frequency (rad/s):
 * - Idle (<= 1.5 km/h): gentle 2.0 rad/s breathing
 * - 1.5 .. 3,600 km/h: ramps smoothly up to peak 24.0 rad/s sprinter cadence
 * - > 3,600 km/h: dramatic time-dilation slow motion (visibly slower as speed climbs past 3,600 km/h)
 */
export function computeFlashStrideFreq(speedKmh: number, speedForceActive = false): number {
  const spd = Math.max(0, Number.isFinite(speedKmh) ? speedKmh : 0);
  if (spd <= 1.5) return 2.0;
  if (spd <= FLASH_SLOWMO_THRESHOLD_KMH) {
    const t = (spd - 1.5) / (FLASH_SLOWMO_THRESHOLD_KMH - 1.5);
    const freq = 5.8 + Math.pow(t, 0.45) * 18.2;
    return speedForceActive ? Math.min(25.0, freq + 1.0) : freq;
  }
  // Hyperbolic slow-motion dilation strictly decreasing above 3,600 km/h
  const excess = (spd - FLASH_SLOWMO_THRESHOLD_KMH) / FLASH_SLOWMO_THRESHOLD_KMH;
  const dilated = 24.0 / (1 + Math.pow(excess, 0.85) * 1.35);
  return Math.max(0.95, dilated);
}

function createLightningArcTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 64);

  const drawBolt = (color: string, width: number, jitter: number) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(4, 32);
    for (let x = 16; x <= 112; x += 16) {
      ctx.lineTo(x, 32 + (Math.random() - 0.5) * jitter);
    }
    ctx.lineTo(124, 32);
    ctx.stroke();
  };

  drawBolt('rgba(239, 68, 68, 0.55)', 10, 26);
  drawBolt('rgba(251, 191, 36, 0.9)', 5, 22);
  drawBolt('rgba(255, 255, 240, 1.0)', 2, 16);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createChestEmblemTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);

  // Clean crisp white disc bordered in metallic gold
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(64, 64, 52, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 8;
  ctx.stroke();

  // Signature jagged gold lightning bolt
  ctx.fillStyle = '#facc15';
  ctx.strokeStyle = '#b45309';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(78, 10);
  ctx.lineTo(36, 66);
  ctx.lineTo(62, 66);
  ctx.lineTo(44, 118);
  ctx.lineTo(94, 54);
  ctx.lineTo(68, 54);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildTheFlashModel(
  spec: VehicleSpec,
  custom: VehicleCustomization,
  _isSoftwareGl = false,
): CarModelHandles {
  const disposables: { dispose: () => void }[] = [];
  const root = new THREE.Group();
  const attitudeGroup = new THREE.Group();
  root.add(attitudeGroup);
  const chassisGroup = new THREE.Group();
  attitudeGroup.add(chassisGroup);

  const primaryHex = custom.bodyColor && custom.bodyColor !== '#dc2626' ? custom.bodyColor : '#dc2626';
  const baseBodyColor = new THREE.Color(primaryHex);

  const crimsonSuitMat = new THREE.MeshPhysicalMaterial({
    color: baseBodyColor,
    metalness: 0.42,
    roughness: 0.32,
    clearcoat: 0.55,
    clearcoatRoughness: 0.22,
    emissive: 0x3b0606,
    emissiveIntensity: 0.18,
  });
  const darkCrimsonMat = new THREE.MeshStandardMaterial({
    color: 0x7f1d1d,
    metalness: 0.35,
    roughness: 0.46,
  });
  const goldTrimMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    metalness: 0.92,
    roughness: 0.18,
    emissive: 0xb45309,
    emissiveIntensity: 0.28,
  });
  const visorEyeMat = new THREE.MeshStandardMaterial({
    color: 0xfefce8,
    emissive: 0xfde047,
    emissiveIntensity: 1.5,
    roughness: 0.1,
  });
  const chinSkinMat = new THREE.MeshStandardMaterial({
    color: 0xf1c29b,
    roughness: 0.65,
    metalness: 0.02,
  });
  const bootSoleMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    metalness: 0.7,
    roughness: 0.28,
  });
  const emblemTex = createChestEmblemTexture();
  const emblemMat = new THREE.MeshStandardMaterial({
    map: emblemTex,
    roughness: 0.24,
    metalness: 0.35,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.35,
  });

  disposables.push(
    crimsonSuitMat,
    darkCrimsonMat,
    goldTrimMat,
    visorEyeMat,
    chinSkinMat,
    bootSoleMat,
    emblemTex,
    emblemMat,
  );

  // =========================================================================
  // ARTICULATED HERO SKELETON (Natural 1.88m proportions, grounded at y = 0)
  // =========================================================================
  const bodyRig = new THREE.Group();
  bodyRig.position.set(0, 0.96, 0);
  chassisGroup.add(bodyRig);

  // Pelvis / Waist belt
  const pelvisGeo = new THREE.BoxGeometry(0.36, 0.18, 0.22);
  const pelvis = new THREE.Mesh(pelvisGeo, crimsonSuitMat);
  pelvis.position.set(0, 0.0, 0);
  bodyRig.add(pelvis);

  const beltGeo = new THREE.TorusGeometry(0.18, 0.026, 8, 18);
  beltGeo.rotateX(Math.PI / 2);
  beltGeo.scale(1.06, 0.68, 1.0);
  const belt = new THREE.Mesh(beltGeo, goldTrimMat);
  belt.position.set(0, 0.09, 0);
  bodyRig.add(belt);

  // Torso (sculpted athletic V-taper)
  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.1, 0);
  bodyRig.add(torsoPivot);

  const abdomenGeo = new THREE.BoxGeometry(0.34, 0.24, 0.2);
  const abdomen = new THREE.Mesh(abdomenGeo, darkCrimsonMat);
  abdomen.position.set(0, 0.12, 0);
  torsoPivot.add(abdomen);

  const chestGeo = new THREE.BoxGeometry(0.46, 0.32, 0.25);
  const chest = new THREE.Mesh(chestGeo, crimsonSuitMat);
  chest.position.set(0, 0.36, -0.01);
  torsoPivot.add(chest);

  // Gold shoulder seams & lightning piping
  const seamGeo = new THREE.BoxGeometry(0.16, 0.032, 0.26);
  const seamL = new THREE.Mesh(seamGeo, goldTrimMat);
  seamL.position.set(-0.21, 0.49, 0);
  seamL.rotation.z = 0.22;
  const seamR = new THREE.Mesh(seamGeo, goldTrimMat);
  seamR.position.set(0.21, 0.49, 0);
  seamR.rotation.z = -0.22;
  torsoPivot.add(seamL, seamR);

  // Chest lightning bolt medallion (-Z forward)
  const emblemGeo = new THREE.CircleGeometry(0.095, 20);
  const emblem = new THREE.Mesh(emblemGeo, emblemMat);
  emblem.position.set(0, 0.37, -0.142);
  emblem.rotation.y = Math.PI;
  torsoPivot.add(emblem);

  // Neck + Full-head crimson cowl mask with gold ear wings
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.56, 0);
  torsoPivot.add(headPivot);

  const neckGeo = new THREE.CylinderGeometry(0.068, 0.078, 0.12, 12);
  const neck = new THREE.Mesh(neckGeo, crimsonSuitMat);
  neck.position.set(0, 0.05, 0);
  headPivot.add(neck);

  const cowlGeo = new THREE.SphereGeometry(0.142, 18, 16);
  cowlGeo.scale(0.95, 1.08, 1.04);
  const cowl = new THREE.Mesh(cowlGeo, crimsonSuitMat);
  cowl.position.set(0, 0.2, 0);
  headPivot.add(cowl);

  // Lower jaw / exposed chin opening
  const chinGeo = new THREE.BoxGeometry(0.11, 0.075, 0.08);
  const chin = new THREE.Mesh(chinGeo, chinSkinMat);
  chin.position.set(0, 0.125, -0.105);
  headPivot.add(chin);

  // Glowing focused speedster eyes
  const eyeGeo = new THREE.BoxGeometry(0.048, 0.018, 0.02);
  const eyeL = new THREE.Mesh(eyeGeo, visorEyeMat);
  eyeL.position.set(-0.048, 0.215, -0.132);
  eyeL.rotation.z = -0.18;
  const eyeR = new THREE.Mesh(eyeGeo, visorEyeMat);
  eyeR.position.set(0.048, 0.215, -0.132);
  eyeR.rotation.z = 0.18;
  headPivot.add(eyeL, eyeR);

  // Iconic gold lightning ear wings
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, 0);
  wingShape.lineTo(0.16, 0.11);
  wingShape.lineTo(0.09, 0.03);
  wingShape.lineTo(0.18, 0.02);
  wingShape.lineTo(0.02, -0.05);
  wingShape.closePath();
  const earWingGeo = new THREE.ExtrudeGeometry(wingShape, {
    depth: 0.014,
    bevelEnabled: false,
  });
  earWingGeo.rotateY(-Math.PI / 2);
  const earWingL = new THREE.Mesh(earWingGeo, goldTrimMat);
  earWingL.position.set(-0.136, 0.21, 0.0);
  const earWingR = new THREE.Mesh(earWingGeo, goldTrimMat);
  earWingR.position.set(0.15, 0.21, 0.0);
  headPivot.add(earWingL, earWingR);

  // Arms (left & right articulated shoulders + forearms + gold cuffs + crimson gloves)
  const upperArmGeo = new THREE.CapsuleGeometry(0.052, 0.24, 6, 10);
  const foreArmGeo = new THREE.CapsuleGeometry(0.044, 0.22, 6, 10);
  const cuffGeo = new THREE.TorusGeometry(0.046, 0.01, 6, 12);
  cuffGeo.rotateX(Math.PI / 2);

  const armL = new THREE.Group();
  armL.position.set(-0.29, 0.44, 0);
  const upperL = new THREE.Mesh(upperArmGeo, crimsonSuitMat);
  upperL.position.y = -0.16;
  const forePivotL = new THREE.Group();
  forePivotL.position.y = -0.32;
  const foreL = new THREE.Mesh(foreArmGeo, darkCrimsonMat);
  foreL.position.y = -0.15;
  const cuffL = new THREE.Mesh(cuffGeo, goldTrimMat);
  cuffL.position.y = -0.22;
  forePivotL.add(foreL, cuffL);
  armL.add(upperL, forePivotL);
  torsoPivot.add(armL);

  const armR = new THREE.Group();
  armR.position.set(0.29, 0.44, 0);
  const upperR = new THREE.Mesh(upperArmGeo, crimsonSuitMat);
  upperR.position.y = -0.16;
  const forePivotR = new THREE.Group();
  forePivotR.position.y = -0.32;
  const foreR = new THREE.Mesh(foreArmGeo, darkCrimsonMat);
  foreR.position.y = -0.15;
  const cuffR = new THREE.Mesh(cuffGeo, goldTrimMat);
  cuffR.position.y = -0.22;
  forePivotR.add(foreR, cuffR);
  armR.add(upperR, forePivotR);
  torsoPivot.add(armR);

  // Legs (left & right thighs + calves + gold lightning boots)
  const thighGeo = new THREE.CapsuleGeometry(0.072, 0.3, 6, 10);
  const calfGeo = new THREE.CapsuleGeometry(0.058, 0.3, 6, 10);
  const bootWingGeo = new THREE.BoxGeometry(0.018, 0.08, 0.14);
  const footGeo = new THREE.BoxGeometry(0.11, 0.075, 0.24);

  const legL = new THREE.Group();
  legL.position.set(-0.12, -0.06, 0);
  const thighL = new THREE.Mesh(thighGeo, crimsonSuitMat);
  thighL.position.y = -0.2;
  const kneeL = new THREE.Group();
  kneeL.position.y = -0.44;
  const calfL = new THREE.Mesh(calfGeo, goldTrimMat);
  calfL.position.y = -0.18;
  const bootL = new THREE.Mesh(footGeo, bootSoleMat);
  bootL.position.set(0, -0.39, -0.05);
  const bwL = new THREE.Mesh(bootWingGeo, goldTrimMat);
  bwL.position.set(-0.065, -0.14, 0.04);
  bwL.rotation.x = 0.25;
  kneeL.add(calfL, bootL, bwL);
  legL.add(thighL, kneeL);
  bodyRig.add(legL);

  const legR = new THREE.Group();
  legR.position.set(0.12, -0.06, 0);
  const thighR = new THREE.Mesh(thighGeo, crimsonSuitMat);
  thighR.position.y = -0.2;
  const kneeR = new THREE.Group();
  kneeR.position.y = -0.44;
  const calfR = new THREE.Mesh(calfGeo, goldTrimMat);
  calfR.position.y = -0.18;
  const bootR = new THREE.Mesh(footGeo, bootSoleMat);
  bootR.position.set(0, -0.39, -0.05);
  const bwR = new THREE.Mesh(bootWingGeo, goldTrimMat);
  bwR.position.set(0.065, -0.14, 0.04);
  bwR.rotation.x = 0.25;
  kneeR.add(calfR, bootR, bwR);
  legR.add(thighR, kneeR);
  bodyRig.add(legR);

  disposables.push(
    pelvisGeo,
    beltGeo,
    abdomenGeo,
    chestGeo,
    seamGeo,
    emblemGeo,
    neckGeo,
    cowlGeo,
    chinGeo,
    eyeGeo,
    earWingGeo,
    upperArmGeo,
    foreArmGeo,
    cuffGeo,
    thighGeo,
    calfGeo,
    bootWingGeo,
    footGeo,
  );

  // =========================================================================
  // DYNAMIC RED & GOLD LIGHTNING TRAIL + BODY ARCS (Character remains 100% visible!)
  // =========================================================================
  const arcTex = createLightningArcTexture();
  const arcGoldMat = new THREE.MeshBasicMaterial({
    map: arcTex,
    color: 0xfacc15,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const arcRedMat = new THREE.MeshBasicMaterial({
    map: arcTex,
    color: 0xef4444,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const trailRibbonGeo = new THREE.PlaneGeometry(0.45, 5.2);
  trailRibbonGeo.rotateX(Math.PI / 2);
  trailRibbonGeo.rotateZ(Math.PI / 2);
  trailRibbonGeo.translate(0, 0, 2.7);

  const bodyArcGeo = new THREE.PlaneGeometry(0.85, 0.34);

  const exhaustFlames: THREE.Mesh[] = [];
  const trailRibbons: THREE.Mesh[] = [];
  const bodyArcs: THREE.Mesh[] = [];

  // Trailing multi-ribbon red/gold Speed Force streaks behind shoulders & heels
  const trailOffsets: [number, number, number, boolean][] = [
    [-0.28, 1.38, 0.16, true],
    [0.28, 1.38, 0.16, false],
    [-0.18, 0.25, 0.24, true],
    [0.18, 0.25, 0.24, false],
    [0.0, 0.92, 0.22, true],
  ];
  for (const [tx, ty, tz, isGold] of trailOffsets) {
    const tr = new THREE.Mesh(trailRibbonGeo, isGold ? arcGoldMat : arcRedMat);
    tr.position.set(tx, ty, tz);
    tr.visible = false;
    attitudeGroup.add(tr);
    trailRibbons.push(tr);
    exhaustFlames.push(tr);
  }

  // Orbiting crackling lightning arcs around body (10 thin jagged bolts, Sấm sét style)
  for (let i = 0; i < 10; i++) {
    const arc = new THREE.Mesh(bodyArcGeo, i % 3 === 0 ? arcRedMat : arcGoldMat);
    arc.visible = false;
    attitudeGroup.add(arc);
    bodyArcs.push(arc);
  }

  // 8 Long Radiating Jagged Lightning Bolts (Sấm sét style — shoot outward around The Flash)
  const WORLD_BOLTS = 8;
  const BOLT_SEGS = 7;
  const worldBolts: {
    mesh: THREE.Mesh;
    geo: THREE.BufferGeometry;
    mat: THREE.MeshBasicMaterial;
    posArr: Float32Array;
    posAttr: THREE.BufferAttribute;
  }[] = [];
  for (let b = 0; b < WORLD_BOLTS; b++) {
    const vertCount = (BOLT_SEGS + 1) * 2;
    const posArr = new Float32Array(vertCount * 3);
    const indices: number[] = [];
    for (let s = 0; s < BOLT_SEGS; s++) {
      const i0 = s * 2;
      indices.push(i0, i0 + 1, i0 + 2, i0 + 1, i0 + 3, i0 + 2);
    }
    const geo = new THREE.BufferGeometry();
    const posAttr = new THREE.BufferAttribute(posArr, 3);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', posAttr);
    geo.setIndex(indices);
    const mat = new THREE.MeshBasicMaterial({
      color: b % 3 === 0 ? 0xf87171 : b % 3 === 1 ? 0xfef08a : 0xfacc15,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.visible = false;
    attitudeGroup.add(mesh);
    worldBolts.push({ mesh, geo, mat, posArr, posAttr });
    disposables.push(geo, mat);
  }

  // Golden Lightning Transformation Burst (plays immediately when The Flash appears!)
  const transformGroup = new THREE.Group();
  const transformRingGeo = new THREE.TorusGeometry(0.95, 0.055, 8, 28);
  const transformRingMat = new THREE.MeshBasicMaterial({
    color: 0xfde047,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const transformRing1 = new THREE.Mesh(transformRingGeo, transformRingMat);
  transformRing1.rotation.x = Math.PI / 2;
  transformRing1.position.y = 0.95;
  const transformRing2 = new THREE.Mesh(transformRingGeo, transformRingMat);
  transformRing2.rotation.set(Math.PI / 3, 0.4, 0.3);
  transformRing2.position.y = 0.95;
  const transformBoltGeo = new THREE.PlaneGeometry(2.6, 0.42);
  const transformBoltMat = new THREE.MeshBasicMaterial({
    map: arcTex,
    color: 0xfef08a,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const transformBolts: THREE.Mesh[] = [];
  for (let i = 0; i < 8; i++) {
    const bolt = new THREE.Mesh(transformBoltGeo, transformBoltMat);
    const a = (i / 8) * Math.PI * 2;
    bolt.position.set(Math.cos(a) * 0.9, 0.95 + ((i % 3) - 1) * 0.32, Math.sin(a) * 0.9);
    bolt.rotation.set((i % 2 === 0 ? 1 : -1) * 0.35, -a, Math.sin(i * 1.9) * 0.6);
    transformGroup.add(bolt);
    transformBolts.push(bolt);
  }
  transformGroup.add(transformRing1, transformRing2);
  transformGroup.visible = true;
  attitudeGroup.add(transformGroup);

  // Ground impact / running spark ring
  const groundRingGeo = new THREE.RingGeometry(0.45, 0.88, 24);
  groundRingGeo.rotateX(-Math.PI / 2);
  const groundRingMat = new THREE.MeshBasicMaterial({
    color: 0xfacc15,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const groundRing = new THREE.Mesh(groundRingGeo, groundRingMat);
  groundRing.position.set(0, 0.05, 0);
  groundRing.visible = false;
  attitudeGroup.add(groundRing);

  // Required CarModelHandles compatibility groups
  const sonicGroup = new THREE.Group();
  sonicGroup.visible = false;
  const sonicConeGeo = new THREE.ConeGeometry(1.5, 4.2, 16, 1, true);
  sonicConeGeo.rotateX(-Math.PI / 2);
  const sonicConeMat = new THREE.MeshBasicMaterial({
    color: 0xfde047,
    transparent: true,
    opacity: 0.25,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const sonicRingMat = new THREE.MeshBasicMaterial({
    color: 0xef4444,
    transparent: true,
    opacity: 0.35,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  sonicGroup.add(new THREE.Mesh(sonicConeGeo, sonicConeMat));
  attitudeGroup.add(sonicGroup);

  const hypersonicWakeGroup = new THREE.Group();
  hypersonicWakeGroup.visible = false;
  const hypersonicWakeMat = new THREE.MeshBasicMaterial({
    color: 0xf59e0b,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  attitudeGroup.add(hypersonicWakeGroup);

  const windTrailsGroup = new THREE.Group();
  windTrailsGroup.visible = false;
  const windTrailMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  attitudeGroup.add(windTrailsGroup);

  const bodyFireGroup = new THREE.Group();
  bodyFireGroup.visible = false;
  const bodyFireMat = new THREE.MeshBasicMaterial({
    color: 0xf97316,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  attitudeGroup.add(bodyFireGroup);

  const fireSmokeAuraGroup = new THREE.Group();
  fireSmokeAuraGroup.visible = false;
  const fireSmokeAuraMat = new THREE.MeshBasicMaterial({
    color: 0xfacc15,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  attitudeGroup.add(fireSmokeAuraGroup);

  const spaceWarpGroup = new THREE.Group();
  spaceWarpGroup.visible = false;
  const spaceWarpUniforms = { uTime: { value: 0 }, uIntensity: { value: 0 } };
  attitudeGroup.add(spaceWarpGroup);

  const brakeLightMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 0.4 });
  const headlightMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfde047, emissiveIntensity: 0.8 });
  const headlightSpot = new THREE.SpotLight(0xfef08a, 0, 40, Math.PI / 5, 0.5, 1.5);
  const headlightTarget = new THREE.Object3D();
  headlightTarget.position.set(0, 0.2, -16);
  chassisGroup.add(headlightSpot, headlightTarget);
  headlightSpot.target = headlightTarget;

  const steeringWheel = new THREE.Group();
  const dummyPivots: THREE.Group[] = [];
  const dummySpins: THREE.Group[] = [];
  for (let i = 0; i < 4; i++) {
    const p = new THREE.Group();
    const s = new THREE.Group();
    p.add(s);
    dummyPivots.push(p);
    dummySpins.push(s);
  }
  const tireFlameMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0 });

  disposables.push(
    arcTex,
    arcGoldMat,
    arcRedMat,
    trailRibbonGeo,
    bodyArcGeo,
    transformRingGeo,
    transformRingMat,
    transformBoltGeo,
    transformBoltMat,
    groundRingGeo,
    groundRingMat,
    sonicConeGeo,
    sonicConeMat,
    sonicRingMat,
    hypersonicWakeMat,
    windTrailMat,
    bodyFireMat,
    fireSmokeAuraMat,
    brakeLightMat,
    headlightMat,
    tireFlameMat,
  );

  let runPhase = 0;
  let lastTickMs = performance.now();
  let speedForceVisual = false;
  let transformElapsed = 0;
  const transformDuration = 1.25;

  return {
    root,
    attitudeGroup,
    chassisGroup,
    wheelPivots: dummyPivots as [THREE.Group, THREE.Group, THREE.Group, THREE.Group],
    wheelSpins: dummySpins as [THREE.Group, THREE.Group, THREE.Group, THREE.Group],
    steeringWheel,
    spoilerMesh: null,
    brakeLightMat,
    headlightMat,
    exhaustFlames,
    flameMat: arcGoldMat,
    tireFlames: [],
    tireFlameMat,
    sonicGroup,
    sonicConeMat,
    sonicRingMat,
    hypersonicWakeGroup,
    hypersonicWakeMat,
    windTrailsGroup,
    windTrailMat,
    headlightSpot,
    headlightTarget,
    bodyMat: crimsonSuitMat,
    baseBodyColor,
    cockpitHiddenObjects: [],
    updateCockpitCluster: () => {},
    setUltraPbr: (enabled: boolean) => {
      crimsonSuitMat.clearcoat = enabled ? 0.78 : 0.45;
      goldTrimMat.envMapIntensity = enabled ? 1.8 : 1.2;
    },
    setHyperdriveEffects: (throttle: number, boost: boolean, speedKmh: number) => {
      const nowMs = performance.now();
      const dt = Math.max(0.004, Math.min(0.05, (nowMs - lastTickMs) * 0.001));
      lastTickMs = nowMs;
      speedForceVisual = boost;

      const animState = resolveFlashAnimState({
        speedKmh,
        steerAngle: 0,
        throttle,
        brakeAmount: 0,
        grounded: true,
        verticalSpeed: 0,
        speedForceActive: speedForceVisual,
        isDrifting: false,
      });

      const moving = speedKmh > 1.5;
      const spdNorm = Math.min(1, speedKmh / 3600);
      const ultraNorm = Math.min(1, Math.max(0, (speedKmh - 3600) / 100000));
      const inSlowMo = speedKmh > FLASH_SLOWMO_THRESHOLD_KMH;
      const strideFreq = computeFlashStrideFreq(speedKmh, speedForceVisual);
      runPhase += dt * strideFreq;

      // Physically correct sprint kinematics (model faces -Z):
      // For downward-hanging limbs (-Y): +X rotates FORWARD (-Z), -X rotates BACKWARD (+Z).
      // For upright torso (+Y): -X leans FORWARD (-Z).
      // Knees bend BACKWARD (+Z) => negative X rotation.
      // Elbows bend FORWARD (-Z) => positive X rotation.
      if (animState === 'idle') {
        const breathe = Math.sin(runPhase) * 0.02;
        torsoPivot.rotation.set(-0.04 + breathe, 0, 0);
        headPivot.rotation.set(0.03, 0, 0);
        bodyRig.position.y = 0.96 + breathe * 0.25;
        legL.rotation.set(0.06, 0, 0.03);
        legR.rotation.set(-0.05, 0, -0.03);
        kneeL.rotation.x = -0.1;
        kneeR.rotation.x = -0.1;
        armL.rotation.set(-0.08, 0, 0.1);
        armR.rotation.set(0.08, 0, -0.1);
        forePivotL.rotation.x = 0.42;
        forePivotR.rotation.x = 0.42;
      } else {
        const swingL = Math.sin(runPhase);
        const swingR = -swingL;
        const recoveryL = Math.max(0, Math.cos(runPhase));
        const recoveryR = Math.max(0, Math.cos(runPhase + Math.PI));
        const pushBackL = Math.max(0, -swingL);
        const pushBackR = Math.max(0, -swingR);

        // Athletic forward sprint lean (deeper at high speed & Speed Force, poised in slow-mo)
        const lean = 0.22 + spdNorm * 0.36 + (inSlowMo ? 0.14 : 0) + (speedForceVisual ? 0.08 : 0);
        const strideAmp = 0.56 + spdNorm * 0.48 + (inSlowMo ? 0.16 : 0);
        const armAmp = strideAmp * 0.88;

        // Grounded spring bob synced to footstrikes (double frequency of stride)
        const bounce = Math.abs(Math.cos(runPhase)) * (0.045 + spdNorm * 0.075);
        bodyRig.position.y = 0.95 + bounce;

        // Counter-twist torso yaw with arm pump for natural heroic sprinter silhouette
        torsoPivot.rotation.set(-lean, -swingL * (0.14 + spdNorm * 0.08), swingL * 0.045);
        headPivot.rotation.set(lean * 0.72, swingL * 0.08, 0);

        // Forward thigh swing = +X, rear push-off = -X
        legL.rotation.set(swingL * strideAmp, 0, 0.03);
        legR.rotation.set(swingR * strideAmp, 0, -0.03);

        // Knees strictly bend backward (-X): deeper bend on forward recovery swing, subtle flex on push
        kneeL.rotation.x = -(0.18 + recoveryL * 1.15 + pushBackL * 0.28);
        kneeR.rotation.x = -(0.18 + recoveryR * 1.15 + pushBackR * 0.28);

        // Arms swing OPPOSITE to legs (left arm back when left leg forward)
        armL.rotation.set(-swingL * armAmp, 0, 0.14);
        armR.rotation.set(-swingR * armAmp, 0, -0.14);

        // Elbows strictly bend forward (+X) in tight 75°-105° sprinter pump
        forePivotL.rotation.x = 1.08 + Math.max(0, -swingL) * 0.52 + spdNorm * 0.18;
        forePivotR.rotation.x = 1.08 + Math.max(0, -swingR) * 0.52 + spdNorm * 0.18;
      }

      // Golden Lightning Transformation Burst when The Flash first appears
      if (transformElapsed < transformDuration) {
        transformElapsed += dt;
        const p = Math.min(1, transformElapsed / transformDuration);
        const eased = 1 - Math.pow(1 - p, 3);
        const fade = Math.max(0, 1 - p);
        transformGroup.visible = true;
        transformRing1.scale.setScalar(0.5 + eased * 4.2);
        transformRing2.scale.setScalar(0.4 + eased * 3.6);
        transformRing2.rotation.z = p * 4.5;
        transformRingMat.opacity = fade * 0.92;
        transformBoltMat.opacity = fade * (0.7 + Math.sin(transformElapsed * 55) * 0.3);
        for (let i = 0; i < transformBolts.length; i++) {
          const bolt = transformBolts[i];
          const a = (i / transformBolts.length) * Math.PI * 2 + transformElapsed * 3.2;
          const dist = 0.55 + eased * (2.6 + (i % 3) * 0.85);
          bolt.position.set(
            Math.cos(a) * dist,
            0.95 + Math.sin(transformElapsed * 28 + i * 2.1) * 0.55,
            Math.sin(a) * dist,
          );
          bolt.rotation.set(
            Math.sin(transformElapsed * 22 + i) * 0.8,
            -a + Math.PI / 2,
            Math.cos(transformElapsed * 31 + i) * 0.9,
          );
          bolt.scale.set(0.8 + eased * 1.4, 0.75 + fade * 0.9, 1);
        }
      } else if (transformGroup.visible) {
        transformGroup.visible = false;
        transformRingMat.opacity = 0;
        transformBoltMat.opacity = 0;
      }

      // Dynamic Red & Gold Lightning Arcs (character stays crisp & visible, crackling like Sấm sét even at idle)
      const lightningPower = speedForceVisual
        ? 1.0
        : Math.min(1, 0.16 + spdNorm * 0.84 + ultraNorm * 0.35 + (throttle > 0.2 ? 0.15 : 0));
      const showFx = lightningPower > 0.08;
      arcGoldMat.opacity = showFx ? Math.min(0.95, 0.28 + lightningPower * 0.67) : 0;
      arcRedMat.opacity = showFx ? Math.min(0.9, 0.22 + lightningPower * 0.65) : 0;
      goldTrimMat.emissiveIntensity = 0.38 + lightningPower * 1.55;
      visorEyeMat.emissiveIntensity = 1.6 + lightningPower * 2.3;

      const tSec = nowMs * 0.001;
      for (let i = 0; i < trailRibbons.length; i++) {
        const tr = trailRibbons[i];
        tr.visible = showFx && (moving || speedForceVisual);
        if (tr.visible) {
          const lenScale = 0.45 + lightningPower * 1.9 + ultraNorm * 2.4 + Math.sin(tSec * 28 + i * 1.7) * 0.18;
          tr.scale.set(0.6 + lightningPower * 0.65, 1.0, lenScale);
        }
      }

      for (let i = 0; i < bodyArcs.length; i++) {
        const arc = bodyArcs[i];
        arc.visible = showFx;
        if (arc.visible) {
          const snapPhase = Math.floor(tSec * 18 + i * 2.3);
          const ang = snapPhase * 2.13 + i * ((Math.PI * 2) / bodyArcs.length) + tSec * 3.5;
          const rad = 0.48 + ((snapPhase + i) % 3) * 0.38 + (moving ? 0.22 : 0);
          arc.position.set(
            Math.cos(ang) * rad,
            0.25 + (((i * 0.31 + snapPhase * 0.47) % 1.65)),
            Math.sin(ang) * rad * 0.85,
          );
          arc.rotation.set(
            Math.sin(snapPhase * 1.7 + i) * 1.3,
            ang,
            Math.cos(snapPhase * 2.9 + i) * 1.4,
          );
          arc.scale.set(
            0.65 + lightningPower * 0.95 + ((snapPhase + i) % 2) * 0.45,
            0.55 + lightningPower * 0.55,
            1,
          );
        }
      }

      // 8 Dynamic Radiating Jagged Lightning Bolts shooting outward around The Flash (Sấm sét style!)
      const boltIntensity = speedForceVisual
        ? 1.0
        : Math.min(1, 0.28 + spdNorm * 0.72 + ultraNorm * 0.5);
      for (let b = 0; b < WORLD_BOLTS; b++) {
        const bolt = worldBolts[b];
        const flickerSeed = Math.floor(tSec * (inSlowMo ? 18 : 26) + b * 2.9);
        const pulseGate = Math.sin(tSec * (17 + b * 5.7) + b * 1.6);
        const active = moving || speedForceVisual || pulseGate > -0.35;
        bolt.mesh.visible = active;
        if (!active) continue;

        const originAngle = b * ((Math.PI * 2) / WORLD_BOLTS) + tSec * 1.6;
        const ox = Math.cos(originAngle) * 0.28;
        const oy = 0.45 + ((b * 0.37) % 1.05);
        const oz = Math.sin(originAngle) * 0.25;

        const strikeAngle = originAngle + Math.sin(flickerSeed * 1.85 + b) * 0.85;
        const reach = (inSlowMo ? 6.5 : 3.2) + boltIntensity * 8.5 + ((flickerSeed * 13 + b * 7) % 8);
        const tx = Math.cos(strikeAngle) * reach;
        const tz = Math.sin(strikeAngle) * reach + (moving ? 1.8 + boltIntensity * 3.5 : 0);
        const ty = b % 3 === 0 ? 2.4 + ((flickerSeed + b) % 5) * 0.9 : 0.06;

        const arr = bolt.posArr;
        const halfThickBase = 0.045 + boltIntensity * 0.075;
        for (let s = 0; s <= BOLT_SEGS; s++) {
          const t = s / BOLT_SEGS;
          const midMask = Math.sin(t * Math.PI);
          const jx = s === 0 || s === BOLT_SEGS ? 0 : Math.sin(flickerSeed * 13.7 + s * 4.7 + b * 8.9) * (0.65 + boltIntensity * 0.95) * midMask;
          const jy = s === 0 || s === BOLT_SEGS ? 0 : Math.cos(flickerSeed * 10.3 + s * 5.1 + b * 4.3) * (0.45 + boltIntensity * 0.65) * midMask;
          const jz = s === 0 || s === BOLT_SEGS ? 0 : Math.sin(flickerSeed * 9.1 + s * 6.3 + b * 3.7) * (0.55 + boltIntensity * 0.85) * midMask;
          const px = ox + (tx - ox) * t + jx;
          const py = oy + (ty - oy) * t + jy;
          const pz = oz + (tz - oz) * t + jz;
          const taper = halfThickBase * (1 - t * 0.58);
          const vi = s * 6;
          arr[vi] = px;
          arr[vi + 1] = py - taper;
          arr[vi + 2] = pz;
          arr[vi + 3] = px;
          arr[vi + 4] = py + taper;
          arr[vi + 5] = pz;
        }
        bolt.posAttr.needsUpdate = true;
        bolt.mat.opacity = Math.min(0.96, 0.38 + boltIntensity * 0.58);
      }

      // Ground impact sparks ring
      groundRing.visible = moving && lightningPower > 0.2;
      if (groundRing.visible) {
        const pulse = (tSec * (inSlowMo ? 1.8 : 4.5)) % 1;
        groundRing.scale.setScalar(0.8 + pulse * (1.2 + lightningPower * 1.4));
        groundRingMat.opacity = (1 - pulse) * 0.52 * lightningPower;
      }

      void spec;
    },
    bodyFireGroup,
    bodyFireMat,
    fireSmokeAuraGroup,
    fireSmokeAuraMat,
    spaceWarpGroup,
    spaceWarpUniforms,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
