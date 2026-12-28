import * as THREE from 'three';
import type { CarModelHandles } from './carBuilder';
import type { VehicleCustomization, VehicleSpec } from './types';

function createRocketFlameTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 192;
  const ctx = c.getContext('2d')!;
  // Golden-yellow primary rocket flame identity
  const grad = ctx.createLinearGradient(0, 0, 0, 192);
  grad.addColorStop(0.0, 'rgba(255, 252, 224, 1.0)');
  grad.addColorStop(0.18, 'rgba(254, 240, 138, 0.96)');
  grad.addColorStop(0.45, 'rgba(245, 158, 11, 0.88)');
  grad.addColorStop(0.76, 'rgba(234, 88, 12, 0.45)');
  grad.addColorStop(1.0, 'rgba(194, 65, 12, 0.0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(12, 0);
  ctx.lineTo(52, 0);
  ctx.quadraticCurveTo(46, 102, 32, 192);
  ctx.quadraticCurveTo(18, 102, 12, 0);
  ctx.closePath();
  ctx.fill();

  // Golden-white Mach shock diamonds along centerline
  for (let d = 0; d < 4; d++) {
    const dy = 24 + d * 34;
    const dg = ctx.createRadialGradient(32, dy, 1, 32, dy, 12 - d * 1.4);
    dg.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
    dg.addColorStop(0.5, 'rgba(251, 191, 36, 0.5)');
    dg.addColorStop(1, 'rgba(245, 158, 11, 0)');
    ctx.fillStyle = dg;
    ctx.beginPath();
    ctx.arc(32, dy, 12 - d * 1.4, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBoostHighlightTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 192;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 192);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.22, 'rgba(186, 230, 253, 0.92)');
  grad.addColorStop(0.55, 'rgba(56, 189, 248, 0.55)');
  grad.addColorStop(1.0, 'rgba(14, 165, 233, 0.0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(20, 0);
  ctx.lineTo(44, 0);
  ctx.quadraticCurveTo(40, 88, 32, 168);
  ctx.quadraticCurveTo(24, 88, 20, 0);
  ctx.closePath();
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRoadGlowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 56, 6, 64, 128, 120);
  grad.addColorStop(0.0, 'rgba(254, 249, 195, 0.85)');
  grad.addColorStop(0.32, 'rgba(245, 158, 11, 0.5)');
  grad.addColorStop(0.7, 'rgba(234, 88, 12, 0.18)');
  grad.addColorStop(1.0, 'rgba(234, 88, 12, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBodyFireTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0.0, 'rgba(255, 245, 160, 0.95)');
  grad.addColorStop(0.35, 'rgba(255, 145, 24, 0.88)');
  grad.addColorStop(0.72, 'rgba(239, 68, 68, 0.52)');
  grad.addColorStop(1.0, 'rgba(185, 28, 28, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(8, 0);
  ctx.lineTo(56, 0);
  ctx.quadraticCurveTo(46, 74, 32, 128);
  ctx.quadraticCurveTo(18, 74, 8, 0);
  ctx.closePath();
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSmokeDustTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  g.addColorStop(0, 'rgba(226, 232, 240, 0.55)');
  g.addColorStop(0.55, 'rgba(148, 163, 184, 0.25)');
  g.addColorStop(1, 'rgba(71, 85, 105, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildSscThrustModel(
  spec: VehicleSpec,
  custom: VehicleCustomization,
  isSoftwareGl: boolean,
): CarModelHandles {
  const disposables: { dispose: () => void }[] = [];
  const root = new THREE.Group();
  const attitudeGroup = new THREE.Group();
  root.add(attitudeGroup);
  const chassisGroup = new THREE.Group();
  const rideOffsetM = Math.max(-0.025, Math.min(0.025, (custom.rideHeightMm ?? 0) * 0.001));
  chassisGroup.position.y = rideOffsetM;
  attitudeGroup.add(chassisGroup);

  const baseBodyColor = new THREE.Color(custom.bodyColor || '#cbd5e1');
  const accentColor = new THREE.Color(custom.secondaryColor || '#0f172a');
  const stripeColor = new THREE.Color(custom.stripeColor || '#ef4444');
  const rimColor = new THREE.Color(custom.rimColor || '#e2e8f0');

  const bodyMat = new THREE.MeshStandardMaterial({
    color: baseBodyColor,
    metalness: 0.86,
    roughness: 0.22,
    envMapIntensity: 1.35,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    metalness: 0.72,
    roughness: 0.34,
    envMapIntensity: 1.1,
  });
  const brushedSteelMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    metalness: 0.92,
    roughness: 0.26,
    envMapIntensity: 1.4,
  });
  const heatTitaniumMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    metalness: 0.95,
    roughness: 0.24,
    emissive: 0x0c4a6e,
    emissiveIntensity: 0.25,
  });
  const stripeMat = new THREE.MeshStandardMaterial({
    color: stripeColor,
    metalness: 0.45,
    roughness: 0.32,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x050b16,
    metalness: 0.96,
    roughness: 0.06,
    transparent: true,
    opacity: 0.9,
    envMapIntensity: 1.9,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    emissive: new THREE.Color(custom.headlightTint || '#38bdf8'),
    emissiveIntensity: 2.0,
    roughness: 0.12,
  });
  const brakeLightMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 1.2,
    roughness: 0.2,
  });
  const nozzleGlowMat = new THREE.MeshBasicMaterial({
    color: 0xfbbf24,
    transparent: true,
    opacity: 0.38,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  disposables.push(
    bodyMat,
    darkMetalMat,
    brushedSteelMat,
    heatTitaniumMat,
    stripeMat,
    glassMat,
    headlightMat,
    brakeLightMat,
    nozzleGlowMat,
  );

  // =========================================================================
  // 1. CENTRAL FUSELAGE (Elongated ThrustSSC needle body, total ~9.6m long)
  // =========================================================================
  // Main sleek central aerodynamic fuselage (sculpted tapered cylinder instead of boxy slab)
  const spineGeo = new THREE.CylinderGeometry(0.41, 0.48, 6.4, 24);
  spineGeo.rotateX(Math.PI / 2);
  spineGeo.scale(1.12, 0.68, 1.0);
  const spine = new THREE.Mesh(spineGeo, bodyMat);
  spine.position.set(0, 0.58, 0.42);
  spine.castShadow = !isSoftwareGl;
  chassisGroup.add(spine);

  // Smooth beveled aero dorsal canopy fairing along spine
  const upperDeckGeo = new THREE.CylinderGeometry(0.24, 0.36, 5.2, 20);
  upperDeckGeo.rotateX(Math.PI / 2);
  upperDeckGeo.scale(1.06, 0.54, 1.0);
  const upperDeck = new THREE.Mesh(upperDeckGeo, darkMetalMat);
  upperDeck.position.set(0, 0.84, 0.55);
  chassisGroup.add(upperDeck);

  // Sharp elongated pointed nose cone (-Z forward)
  const noseGeo = new THREE.ConeGeometry(0.51, 3.15, 24);
  noseGeo.rotateX(-Math.PI / 2);
  noseGeo.scale(1.04, 0.64, 1.0);
  const nose = new THREE.Mesh(noseGeo, bodyMat);
  nose.position.set(0, 0.55, -4.22);
  nose.castShadow = !isSoftwareGl;
  chassisGroup.add(nose);

  // Metallic titanium pitot probe tip at the very front
  const pitotGeo = new THREE.CylinderGeometry(0.018, 0.044, 0.96, 10);
  pitotGeo.rotateX(-Math.PI / 2);
  const pitot = new THREE.Mesh(pitotGeo, brushedSteelMat);
  pitot.position.set(0, 0.53, -5.98);
  chassisGroup.add(pitot);

  // Sculpted tapered underside aero splitter / ground-effect tray
  const floorShape = new THREE.Shape();
  floorShape.moveTo(-0.55, -3.3);
  floorShape.lineTo(0.55, -3.3);
  floorShape.quadraticCurveTo(1.42, -1.2, 1.46, 0.8);
  floorShape.lineTo(1.36, 3.4);
  floorShape.lineTo(-1.36, 3.4);
  floorShape.lineTo(-1.46, 0.8);
  floorShape.quadraticCurveTo(-1.42, -1.2, -0.55, -3.3);
  floorShape.closePath();
  const floorGeo = new THREE.ExtrudeGeometry(floorShape, {
    depth: 0.09,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.03,
    bevelSegments: 2,
  });
  floorGeo.rotateX(-Math.PI / 2);
  const floor = new THREE.Mesh(floorGeo, darkMetalMat);
  floor.position.set(0, 0.24, 0.45);
  chassisGroup.add(floor);

  // Racing livery stripes along center hull
  const stripeGeo = new THREE.BoxGeometry(0.14, 0.022, 5.4);
  const stripeL = new THREE.Mesh(stripeGeo, stripeMat);
  stripeL.position.set(-0.2, 0.96, 0.48);
  const stripeR = new THREE.Mesh(stripeGeo, stripeMat);
  stripeR.position.set(0.2, 0.96, 0.48);
  chassisGroup.add(stripeL, stripeR);

  // Rear aerodynamic boat-tail exhaust cone
  const tailGeo = new THREE.CylinderGeometry(0.26, 0.44, 1.78, 22);
  tailGeo.rotateX(Math.PI / 2);
  tailGeo.scale(1.08, 0.72, 1.0);
  const tail = new THREE.Mesh(tailGeo, brushedSteelMat);
  tail.position.set(0, 0.62, 3.92);
  chassisGroup.add(tail);

  // Tall swept dorsal stabilizer tail fin (authentic land-speed identity!)
  const finShape = new THREE.Shape();
  finShape.moveTo(0, 0);
  finShape.lineTo(2.45, 0);
  finShape.lineTo(2.95, 1.52);
  finShape.lineTo(2.05, 1.56);
  finShape.lineTo(0.25, 0.42);
  finShape.closePath();
  const finGeo = new THREE.ExtrudeGeometry(finShape, {
    depth: 0.09,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.02,
    bevelSegments: 2,
  });
  finGeo.rotateY(-Math.PI / 2);
  finGeo.translate(0.045, 0, 0);
  const tailFin = new THREE.Mesh(finGeo, bodyMat);
  tailFin.position.set(0, 0.86, 1.85);
  tailFin.castShadow = !isSoftwareGl;
  chassisGroup.add(tailFin);

  // Rear brake strobe bar
  const brakeBarGeo = new THREE.BoxGeometry(0.54, 0.09, 0.08);
  const brakeBar = new THREE.Mesh(brakeBarGeo, brakeLightMat);
  brakeBar.position.set(0, 0.78, 4.68);
  chassisGroup.add(brakeBar);

  // Small sharp LED headlights tucked into nose flanks
  const hlGeo = new THREE.BoxGeometry(0.16, 0.055, 0.34);
  const hlL = new THREE.Mesh(hlGeo, headlightMat);
  hlL.position.set(-0.32, 0.56, -2.95);
  const hlR = new THREE.Mesh(hlGeo, headlightMat);
  hlR.position.set(0.32, 0.56, -2.95);
  chassisGroup.add(hlL, hlR);

  disposables.push(
    spineGeo,
    upperDeckGeo,
    noseGeo,
    pitotGeo,
    floorGeo,
    stripeGeo,
    tailGeo,
    finGeo,
    brakeBarGeo,
    hlGeo,
  );

  // =========================================================================
  // 2. COMPACT REFLECTIVE COCKPIT CANOPY
  // =========================================================================
  const canopyGroup = new THREE.Group();
  const canopyGeo = new THREE.CapsuleGeometry(0.34, 1.35, 8, 16);
  canopyGeo.rotateX(Math.PI / 2);
  canopyGeo.scale(1.02, 0.72, 1.0);
  const canopy = new THREE.Mesh(canopyGeo, glassMat);
  canopy.position.set(0, 1.06, -0.58);
  canopyGroup.add(canopy);

  // Cockpit frame halo
  const frameGeo = new THREE.BoxGeometry(0.74, 0.08, 1.9);
  const frame = new THREE.Mesh(frameGeo, darkMetalMat);
  frame.position.set(0, 0.92, -0.58);
  canopyGroup.add(frame);

  chassisGroup.add(canopyGroup);
  const cockpitHiddenObjects: THREE.Object3D[] = [canopyGroup];
  disposables.push(canopyGeo, frameGeo);

  // =========================================================================
  // 3. TWIN SIDE-MOUNTED ROCKET / TURBOJET PROPULSION PODS
  // =========================================================================
  const podOuterGeo = new THREE.CylinderGeometry(0.56, 0.58, 5.45, 20);
  podOuterGeo.rotateX(Math.PI / 2);
  const intakeLipGeo = new THREE.TorusGeometry(0.54, 0.065, 10, 20);
  const turbineConeGeo = new THREE.ConeGeometry(0.28, 0.68, 12);
  turbineConeGeo.rotateX(-Math.PI / 2);
  const clampRingGeo = new THREE.TorusGeometry(0.59, 0.032, 8, 20);
  const nozzleOuterGeo = new THREE.CylinderGeometry(0.52, 0.44, 0.92, 18, 1, false);
  nozzleOuterGeo.rotateX(Math.PI / 2);
  const nozzleInnerGeo = new THREE.CircleGeometry(0.41, 18);
  const pylonGeo = new THREE.BoxGeometry(0.95, 0.38, 3.6);
  const podStripeGeo = new THREE.BoxGeometry(0.14, 0.04, 4.9);

  // Exhaust flame layers per side pod: Golden-Yellow primary + Blue-White boost highlight core
  const flameTex = createRocketFlameTexture();
  const boostCoreTex = createBoostHighlightTexture();
  const flameMat = new THREE.MeshBasicMaterial({
    map: flameTex,
    color: 0xfbbf24,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const flameCoreMat = new THREE.MeshBasicMaterial({
    map: boostCoreTex,
    color: 0xbae6fd,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const plumePlaneGeo = new THREE.PlaneGeometry(0.84, 5.8);
  plumePlaneGeo.rotateX(Math.PI / 2);
  plumePlaneGeo.translate(0, 0, 2.9);
  const corePlaneGeo = new THREE.PlaneGeometry(0.4, 3.6);
  corePlaneGeo.rotateX(Math.PI / 2);
  corePlaneGeo.translate(0, 0, 1.8);

  // Heat distortion cone behind exhaust
  const heatConeGeo = new THREE.ConeGeometry(1.18, 5.8, 14, 1, true);
  heatConeGeo.rotateX(-Math.PI / 2);
  heatConeGeo.translate(0, 0, 2.9);
  const heatConeMat = new THREE.MeshBasicMaterial({
    color: 0xfef3c7,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  // Ground glow under tail (warm amber-gold primary, shifts slightly cooler on boost)
  const glowTex = createRoadGlowTexture();
  const roadGlowGeo = new THREE.PlaneGeometry(4.6, 10.2);
  roadGlowGeo.rotateX(-Math.PI / 2);
  const roadGlowMat = new THREE.MeshBasicMaterial({
    map: glowTex,
    color: 0xf59e0b,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const roadGlowMesh = new THREE.Mesh(roadGlowGeo, roadGlowMat);
  roadGlowMesh.position.set(0, 0.04, 6.4);
  chassisGroup.add(roadGlowMesh);

  // Dynamic smoke/dust turbulence puffs behind exhaust
  const smokeTex = createSmokeDustTexture();
  const smokeMat = new THREE.MeshBasicMaterial({
    map: smokeTex,
    color: 0xcbd5e1,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const smokeGeo = new THREE.PlaneGeometry(2.1, 2.1);
  const smokePuffs: THREE.Mesh[] = [];
  for (let s = 0; s < 6; s++) {
    const puff = new THREE.Mesh(smokeGeo, smokeMat);
    puff.visible = false;
    puff.position.set((s % 2 === 0 ? -1 : 1) * 1.12, 0.65 + (s % 3) * 0.25, 4.9 + s * 1.1);
    chassisGroup.add(puff);
    smokePuffs.push(puff);
  }

  const exhaustFlames: THREE.Mesh[] = [];
  const coreFlames: THREE.Mesh[] = [];
  const heatCones: THREE.Mesh[] = [];
  const nozzleGlowRings: THREE.Mesh[] = [];

  for (const side of [-1, 1]) {
    const podX = side * 1.18;
    const podY = 0.72;

    // Connecting wing pylon
    const pylon = new THREE.Mesh(pylonGeo, darkMetalMat);
    pylon.position.set(side * 0.72, 0.64, 0.65);
    chassisGroup.add(pylon);

    // Main cylindrical metallic turbine nacelle
    const pod = new THREE.Mesh(podOuterGeo, brushedSteelMat);
    pod.position.set(podX, podY, 0.75);
    pod.castShadow = !isSoftwareGl;
    chassisGroup.add(pod);

    // Side racing accent stripe
    const pStripe = new THREE.Mesh(podStripeGeo, stripeMat);
    pStripe.position.set(podX + side * 0.56, podY + 0.08, 0.75);
    chassisGroup.add(pStripe);

    // Front intake lip + recessed turbine spinner cone
    const intake = new THREE.Mesh(intakeLipGeo, darkMetalMat);
    intake.position.set(podX, podY, -1.96);
    chassisGroup.add(intake);

    const spinner = new THREE.Mesh(turbineConeGeo, heatTitaniumMat);
    spinner.position.set(podX, podY, -1.62);
    chassisGroup.add(spinner);

    // Metallic structural clamping bands
    for (const ringZ of [-1.0, 0.6, 2.2]) {
      const band = new THREE.Mesh(clampRingGeo, darkMetalMat);
      band.position.set(podX, podY, ringZ);
      chassisGroup.add(band);
    }

    // Rear heat-tinted rocket afterburner nozzle
    const nozzle = new THREE.Mesh(nozzleOuterGeo, heatTitaniumMat);
    nozzle.position.set(podX, podY, 3.82);
    chassisGroup.add(nozzle);

    const innerGlow = new THREE.Mesh(nozzleInnerGeo, nozzleGlowMat);
    innerGlow.position.set(podX, podY, 4.29);
    chassisGroup.add(innerGlow);
    nozzleGlowRings.push(innerGlow);

    // Crossed blue-white rocket exhaust plumes
    for (const rotZ of [0, Math.PI / 2, Math.PI / 4, -Math.PI / 4]) {
      const fMesh = new THREE.Mesh(plumePlaneGeo, flameMat);
      fMesh.position.set(podX, podY, 4.22);
      fMesh.rotation.z = rotZ;
      fMesh.visible = false;
      chassisGroup.add(fMesh);
      exhaustFlames.push(fMesh);
    }
    for (const rotZ of [0, Math.PI / 2]) {
      const cMesh = new THREE.Mesh(corePlaneGeo, flameCoreMat);
      cMesh.position.set(podX, podY, 4.24);
      cMesh.rotation.z = rotZ;
      cMesh.visible = false;
      chassisGroup.add(cMesh);
      coreFlames.push(cMesh);
    }

    // Subtle heat distortion envelope
    const hCone = new THREE.Mesh(heatConeGeo, heatConeMat);
    hCone.position.set(podX, podY, 4.28);
    hCone.visible = false;
    chassisGroup.add(hCone);
    heatCones.push(hCone);
  }

  disposables.push(
    podOuterGeo,
    intakeLipGeo,
    turbineConeGeo,
    clampRingGeo,
    nozzleOuterGeo,
    nozzleInnerGeo,
    pylonGeo,
    podStripeGeo,
    flameTex,
    boostCoreTex,
    flameMat,
    flameCoreMat,
    plumePlaneGeo,
    corePlaneGeo,
    heatConeGeo,
    heatConeMat,
    glowTex,
    roadGlowGeo,
    roadGlowMat,
    smokeTex,
    smokeMat,
    smokeGeo,
  );

  // =========================================================================
  // 4. SPECIALIZED HIGH-SPEED METAL AERO-DISC WHEELS (Grounded at y = 0)
  // =========================================================================
  const wheelRadius = spec.wheelRadius || 0.42;
  const frontZ = -2.65;
  const rearZ = 2.45;
  const frontHalfTrack = 0.88;
  const rearHalfTrack = 1.46;

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.78,
    roughness: 0.32,
  });
  const discMat = new THREE.MeshStandardMaterial({
    color: rimColor,
    metalness: 0.94,
    roughness: 0.16,
  });
  const wheelGeo = new THREE.CylinderGeometry(wheelRadius, wheelRadius, 0.22, 18);
  wheelGeo.rotateZ(Math.PI / 2);
  const discGeo = new THREE.CylinderGeometry(wheelRadius * 0.78, wheelRadius * 0.78, 0.24, 16);
  discGeo.rotateZ(Math.PI / 2);
  const strutGeo = new THREE.BoxGeometry(0.14, 0.48, 0.18);
  disposables.push(tireMat, discMat, wheelGeo, discGeo, strutGeo);

  const wheelCoords: [number, number, number][] = [
    [-frontHalfTrack, wheelRadius, frontZ],
    [frontHalfTrack, wheelRadius, frontZ],
    [-rearHalfTrack, wheelRadius, rearZ],
    [rearHalfTrack, wheelRadius, rearZ],
  ];
  const wheelPivots: THREE.Group[] = [];
  const wheelSpins: THREE.Group[] = [];

  for (let i = 0; i < 4; i++) {
    const [wx, wy, wz] = wheelCoords[i];
    const pivot = new THREE.Group();
    pivot.position.set(wx, wy, wz);
    const spin = new THREE.Group();
    const wMesh = new THREE.Mesh(wheelGeo, tireMat);
    const dMesh = new THREE.Mesh(discGeo, discMat);
    spin.add(wMesh, dMesh);
    pivot.add(spin);
    attitudeGroup.add(pivot);
    wheelPivots.push(pivot);
    wheelSpins.push(spin);

    // Suspension strut linking hub to chassis
    const strut = new THREE.Mesh(strutGeo, darkMetalMat);
    strut.position.set(wx > 0 ? wx - 0.14 : wx + 0.14, wy + 0.18, wz);
    chassisGroup.add(strut);
  }

  // Headlight spot (active at night on GPU)
  const headlightSpot = new THREE.SpotLight(0xe0f2fe, 0, 85, Math.PI / 6, 0.4, 1.5);
  headlightSpot.position.set(0, 0.75, -3.2);
  const headlightTarget = new THREE.Object3D();
  headlightTarget.position.set(0, 0.2, -32);
  chassisGroup.add(headlightSpot, headlightTarget);
  headlightSpot.target = headlightTarget;

  // Dummy steering wheel (for interface compat)
  const steeringWheel = new THREE.Group();
  chassisGroup.add(steeringWheel);

  // Tire flame streaks (empty/lightweight for rocket beast)
  const tireFlames: THREE.Mesh[] = [];
  const tireFlameMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  disposables.push(tireFlameMat);

  // Supersonic shock cone (Mach 1+) — tip points forward (-Z), wide fan trails backward (+Z)
  const sonicGroup = new THREE.Group();
  sonicGroup.visible = false;
  const sonicConeGeo = new THREE.ConeGeometry(2.6, 7.2, 20, 1, true);
  sonicConeGeo.rotateX(-Math.PI / 2);
  const sonicConeMat = new THREE.MeshBasicMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.28,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const sonicCone = new THREE.Mesh(sonicConeGeo, sonicConeMat);
  sonicCone.position.set(0, 0.85, 1.0);
  const sonicRingGeo = new THREE.TorusGeometry(2.15, 0.08, 8, 24);
  const sonicRingMat = new THREE.MeshBasicMaterial({
    color: 0x7dd3fc,
    transparent: true,
    opacity: 0.36,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const sonicRing = new THREE.Mesh(sonicRingGeo, sonicRingMat);
  sonicRing.position.set(0, 0.85, 2.2);
  sonicGroup.add(sonicCone, sonicRing);
  attitudeGroup.add(sonicGroup);
  disposables.push(sonicConeGeo, sonicConeMat, sonicRingGeo, sonicRingMat);

  // Hypersonic Wake — tip points forward (-Z), wide fan trails backward (+Z)
  const hypersonicWakeGroup = new THREE.Group();
  hypersonicWakeGroup.visible = false;
  const wakeGeo = new THREE.ConeGeometry(4.2, 16, 16, 1, true);
  wakeGeo.rotateX(-Math.PI / 2);
  const hypersonicWakeMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const wakeMesh = new THREE.Mesh(wakeGeo, hypersonicWakeMat);
  wakeMesh.position.set(0, 1.0, 9.5);
  hypersonicWakeGroup.add(wakeMesh);
  attitudeGroup.add(hypersonicWakeGroup);
  disposables.push(wakeGeo, hypersonicWakeMat);

  // Wind slipstream streaks
  const windTrailsGroup = new THREE.Group();
  windTrailsGroup.visible = false;
  const windTrailMat = new THREE.MeshBasicMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const windStreakGeo = new THREE.BoxGeometry(0.03, 0.03, 4.4);
  const streakPts: [number, number, number][] = [
    [-1.78, 0.82, 0.2],
    [1.78, 0.82, 0.2],
    [-1.4, 1.32, 1.4],
    [1.4, 1.32, 1.4],
    [0, 2.42, 3.6],
    [-0.95, 0.45, -2.0],
    [0.95, 0.45, -2.0],
    [0, 1.25, -1.6],
  ];
  for (const [sx, sy, sz] of streakPts) {
    const sm = new THREE.Mesh(windStreakGeo, windTrailMat);
    sm.position.set(sx, sy, sz);
    windTrailsGroup.add(sm);
  }
  attitudeGroup.add(windTrailsGroup);
  disposables.push(windTrailMat, windStreakGeo);

  // Full-body plasma fire envelope (red-gold at >= 100,000 km/h)
  const bodyFireGroup = new THREE.Group();
  bodyFireGroup.visible = false;
  const bfTex = createBodyFireTexture();
  const bodyFireMat = new THREE.MeshBasicMaterial({
    map: bfTex,
    color: 0xff5a00,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const bfGeo = new THREE.PlaneGeometry(1.55, 6.2);
  bfGeo.rotateX(-Math.PI / 2);
  bfGeo.translate(0, 0, 1.8);
  const bfOffsets: [number, number, number, number][] = [
    [0, 1.12, -2.2, 0],
    [-1.25, 0.85, -0.5, 0.35],
    [1.25, 0.85, -0.5, -0.35],
    [-0.75, 1.35, 1.0, 0.18],
    [0.75, 1.35, 1.0, -0.18],
    [0, 1.55, 1.8, 0],
  ];
  for (const [fx, fy, fz, rz] of bfOffsets) {
    const fm = new THREE.Mesh(bfGeo, bodyFireMat);
    fm.position.set(fx, fy, fz);
    fm.rotation.z = rz;
    bodyFireGroup.add(fm);
  }
  attitudeGroup.add(bodyFireGroup);
  disposables.push(bfTex, bodyFireMat, bfGeo);

  // Swirling Fire Vortex (> 80,000 km/h)
  const fireSmokeAuraGroup = new THREE.Group();
  fireSmokeAuraGroup.visible = false;
  const auraGeo = new THREE.TorusGeometry(1.9, 0.25, 8, 20);
  const fireSmokeAuraMat = new THREE.MeshBasicMaterial({
    color: 0xf97316,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  fireSmokeAuraGroup.add(new THREE.Mesh(auraGeo, fireSmokeAuraMat));
  attitudeGroup.add(fireSmokeAuraGroup);
  disposables.push(auraGeo, fireSmokeAuraMat);

  // Space Warp dome (~100,000 km/h)
  const spaceWarpGroup = new THREE.Group();
  spaceWarpGroup.visible = false;
  const spaceWarpUniforms = {
    uTime: { value: 0 },
    uIntensity: { value: 0 },
  };
  const warpGeo = new THREE.SphereGeometry(5.5, 16, 12);
  const warpMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.14,
    wireframe: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  spaceWarpGroup.add(new THREE.Mesh(warpGeo, warpMat));
  attitudeGroup.add(spaceWarpGroup);
  disposables.push(warpGeo, warpMat);

  let ignitionSmooth = 0;

  return {
    root,
    attitudeGroup,
    chassisGroup,
    wheelPivots: wheelPivots as [THREE.Group, THREE.Group, THREE.Group, THREE.Group],
    wheelSpins: wheelSpins as [THREE.Group, THREE.Group, THREE.Group, THREE.Group],
    steeringWheel,
    spoilerMesh: null,
    brakeLightMat,
    headlightMat,
    exhaustFlames,
    flameMat,
    tireFlames,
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
    bodyMat,
    baseBodyColor,
    cockpitHiddenObjects,
    updateCockpitCluster: () => {},
    setUltraPbr: (enabled: boolean) => {
      bodyMat.envMapIntensity = enabled ? 1.65 : 1.15;
      glassMat.envMapIntensity = enabled ? 2.1 : 1.5;
    },
    setHyperdriveEffects: (throttle: number, boost: boolean, speedKmh: number) => {
      // Gradual ignition ramp-up: golden-yellow primary flame on throttle, smooth fade on release,
      // blue-white inner highlights added during Nitro/Rocket Boost without replacing golden primary!
      const targetIgn = boost ? 1.0 : Math.max(throttle * 0.92, Math.min(0.62, speedKmh / 1400));
      const lerpRate = targetIgn > ignitionSmooth ? 0.18 : 0.09;
      ignitionSmooth += (targetIgn - ignitionSmooth) * lerpRate;
      const active = ignitionSmooth > 0.035;
      const t = performance.now() * 0.001;
      const flickerL = 0.88 + Math.sin(t * 42) * 0.12;
      const flickerR = 0.88 + Math.cos(t * 39 + 1.1) * 0.12;
      const plumeLen = 0.42 + ignitionSmooth * 1.15 + (boost ? 0.85 : 0);
      const plumeRad = 0.85 + ignitionSmooth * 0.28 + (boost ? 0.2 : 0);

      // Golden primary flame stays golden even during boost; boost adds blue-white inner core
      flameMat.color.setHex(boost ? 0xf59e0b : 0xfbbf24);
      flameMat.opacity = active ? Math.min(0.96, ignitionSmooth * 0.98) : 0;
      flameCoreMat.opacity = active && (boost || speedKmh > 650) ? (boost ? 0.95 : Math.min(0.55, (speedKmh - 650) / 900)) : 0;
      nozzleGlowMat.color.setHex(boost ? 0xbae6fd : 0xfbbf24);
      roadGlowMat.color.setHex(boost ? 0xf59e0b : 0xf59e0b);
      heatConeMat.opacity = active ? Math.min(0.3, ignitionSmooth * 0.2 + (boost ? 0.12 : 0)) : 0;
      roadGlowMat.opacity = active ? Math.min(0.78, ignitionSmooth * 0.48 + (boost ? 0.3 : 0)) : 0;
      heatTitaniumMat.emissive.setHex(boost ? 0x0284c7 : 0xb45309);
      heatTitaniumMat.emissiveIntensity = 0.22 + ignitionSmooth * 1.25 + (boost ? 0.95 : 0);

      for (let i = 0; i < exhaustFlames.length; i++) {
        const ef = exhaustFlames[i];
        ef.visible = active;
        if (active) {
          const isLeft = i < 4;
          ef.scale.set(plumeRad, plumeRad, plumeLen * (isLeft ? flickerL : flickerR));
        }
      }
      for (let i = 0; i < nozzleGlowRings.length; i++) {
        (nozzleGlowRings[i].material as THREE.MeshBasicMaterial).opacity = 0.28 + ignitionSmooth * 0.72;
      }
      for (let i = 0; i < coreFlames.length; i++) {
        const cf = coreFlames[i];
        cf.visible = active && (boost || speedKmh > 650);
        if (cf.visible) {
          const isLeft = i < 2;
          cf.scale.set(plumeRad * 0.85, plumeRad * 0.85, plumeLen * 0.92 * (isLeft ? flickerL : flickerR));
        }
      }
      for (let i = 0; i < heatCones.length; i++) {
        const hc = heatCones[i];
        hc.visible = active && ignitionSmooth > 0.22;
        if (hc.visible) {
          hc.scale.set(plumeRad * 1.05, plumeRad * 1.05, 0.75 + ignitionSmooth * 0.85 + (boost ? 0.7 : 0));
        }
      }
      for (let i = 0; i < smokePuffs.length; i++) {
        const p = smokePuffs[i];
        const showSmoke = active && (speedKmh > 18 || boost);
        p.visible = showSmoke;
        if (showSmoke) {
          const cycle = (t * (2.4 + ignitionSmooth * 2.2) + i * 0.37) % 1;
          p.position.set(
            (i % 2 === 0 ? -1 : 1) * (1.15 + cycle * 1.25),
            0.55 + cycle * 0.85,
            4.6 + cycle * 8.5,
          );
          const sc = 0.65 + cycle * 1.9;
          p.scale.set(sc, sc, 1);
        }
      }
      smokeMat.opacity = active ? Math.min(0.32, ignitionSmooth * 0.24 + (boost ? 0.1 : 0)) : 0;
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
