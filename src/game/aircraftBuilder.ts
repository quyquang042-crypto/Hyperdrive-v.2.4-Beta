import * as THREE from 'three';
import type { CarModelHandles } from './carBuilder';
import type { PaintFinish, VehicleCustomization, VehicleSpec } from './types';

function createAircraftBodyMaterial(hex: string, finish: PaintFinish): THREE.MeshStandardMaterial {
  const col = new THREE.Color(hex);
  switch (finish) {
    case 'matte':
      return new THREE.MeshStandardMaterial({
        color: col,
        roughness: 0.72,
        metalness: 0.28,
        envMapIntensity: 0.65,
      });
    case 'metallic':
      return new THREE.MeshStandardMaterial({
        color: col,
        roughness: 0.2,
        metalness: 0.82,
        envMapIntensity: 1.4,
      });
    case 'pearlescent':
      return new THREE.MeshStandardMaterial({
        color: col,
        roughness: 0.16,
        metalness: 0.65,
        envMapIntensity: 1.5,
      });
    case 'glossy':
    default:
      return new THREE.MeshStandardMaterial({
        color: col,
        roughness: 0.18,
        metalness: 0.48,
        envMapIntensity: 1.25,
      });
  }
}

function createAircraftHudCanvas(): {
  ctx: CanvasRenderingContext2D;
  tex: THREE.CanvasTexture;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return { ctx, tex };
}

function drawAircraftHudCluster(
  ctx: CanvasRenderingContext2D,
  tex: THREE.CanvasTexture,
  speedKmh: number,
  rpm: number,
  maxRpm: number,
): void {
  const w = 512;
  const h = 160;
  ctx.fillStyle = '#040914';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(14, 165, 233, 0.45)';
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 4, w - 8, h - 8);

  const mach = speedKmh / 1235;
  const rpmRatio = Math.max(0, Math.min(1, rpm / Math.max(1, maxRpm)));

  // Left Mach dial box
  ctx.fillStyle = '#0c1526';
  ctx.fillRect(18, 22, 134, 116);
  ctx.fillStyle = mach >= 5 ? '#f59e0b' : mach >= 1 ? '#38bdf8' : '#e2e8f0';
  ctx.font = 'bold 38px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`M${mach.toFixed(1)}`, 85, 84);
  ctx.fillStyle = '#94a3b8';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText('MACH NUMBER', 85, 114);

  // Center Airspeed
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 48px monospace';
  ctx.fillText(Math.round(speedKmh).toLocaleString('en-US'), 264, 82);
  ctx.fillStyle = '#38bdf8';
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText('NASA X-43 · KM/H', 264, 112);

  // Right Scramjet Throttle Bar
  ctx.fillStyle = '#0c1526';
  ctx.fillRect(382, 22, 112, 116);
  ctx.fillStyle = rpmRatio > 0.8 ? '#f97316' : '#38bdf8';
  ctx.font = 'bold 32px monospace';
  ctx.fillText(`${Math.round(rpmRatio * 100)}%`, 438, 84);
  ctx.fillStyle = '#94a3b8';
  ctx.font = 'bold 12px sans-serif';
  ctx.fillText('SCRAMJET', 438, 112);

  tex.needsUpdate = true;
}

function createWingInsigniaTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 128);
  ctx.fillStyle = '#0284c7';
  ctx.fillRect(16, 46, 224, 34);
  ctx.fillStyle = '#e11d48';
  ctx.fillRect(16, 84, 224, 7);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 26px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('NASA X-43', 128, 63);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * NASA X-43A Experimental Hypersonic Scramjet Aircraft (3D Composite Model)
 * - Sharp chisel lifting-body wedge fuselage + thermal carbon-carbon nose & leading edges
 * - Underbelly scramjet intake ramp & rectangular thruster nozzle
 * - Swept stub delta wings + twin canted all-moving vertical tail fins
 * - Retractable ventral landing skids/wheels anchored cleanly at y = 0
 * - Animated Mach-diamond scramjet exhaust plume, bow compression shock sheath & thermal glow
 */
export function buildAircraftModel(
  spec: VehicleSpec,
  custom: VehicleCustomization,
  isSoftwareGl: boolean,
): CarModelHandles {
  const disposables: { dispose: () => void }[] = [];
  const root = new THREE.Group();
  const attitudeGroup = new THREE.Group();
  root.add(attitudeGroup);

  const chassisGroup = new THREE.Group();
  attitudeGroup.add(chassisGroup);

  const bodyMat = createAircraftBodyMaterial(custom.bodyColor, custom.paintFinish);
  const baseBodyColor = new THREE.Color(custom.bodyColor);
  const accentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(custom.secondaryColor || '#0284c7'),
    roughness: 0.3,
    metalness: 0.65,
  });
  const carbonThermalMat = new THREE.MeshStandardMaterial({
    color: 0x16181f,
    roughness: 0.52,
    metalness: 0.42,
    emissive: 0x000000,
    emissiveIntensity: 0,
  });
  const tungstenNoseMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.25,
    metalness: 0.9,
    emissive: 0x000000,
    emissiveIntensity: 0,
  });
  const titaniumMat = new THREE.MeshStandardMaterial({
    color: 0xd4d4d8,
    roughness: 0.24,
    metalness: 0.85,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x09162b,
    roughness: 0.08,
    metalness: 0.32,
    transparent: true,
    opacity: Math.min(0.82, Math.max(0.35, custom.windowTint)),
    depthWrite: false,
  });
  const redStripeMat = new THREE.MeshStandardMaterial({
    color: 0xe11d48,
    roughness: 0.34,
    metalness: 0.35,
  });
  const brakeLightMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    emissive: 0xf97316,
    emissiveIntensity: 1.2,
    roughness: 0.25,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    emissive: 0xbae6fd,
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });
  const strobeRedMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 1.5,
  });
  const strobeGreenMat = new THREE.MeshStandardMaterial({
    color: 0x22c55e,
    emissive: 0x22c55e,
    emissiveIntensity: 1.5,
  });

  disposables.push(
    bodyMat,
    accentMat,
    carbonThermalMat,
    tungstenNoseMat,
    titaniumMat,
    glassMat,
    redStripeMat,
    brakeLightMat,
    headlightMat,
    strobeRedMat,
    strobeGreenMat,
  );

  // Ground contact shadow (fades cleanly with altitude)
  const contactShadowGeo = new THREE.CircleGeometry(2.65, 24);
  contactShadowGeo.rotateX(-Math.PI / 2);
  const contactShadowMat = new THREE.MeshBasicMaterial({
    color: 0x050811,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
  });
  const contactShadowMesh = new THREE.Mesh(contactShadowGeo, contactShadowMat);
  contactShadowMesh.position.set(0, 0.025, 0.2);
  root.add(contactShadowMesh);
  disposables.push(contactShadowGeo, contactShadowMat);

  // 1. Lifting-Body Wedge Fuselage (forward = -Z, length ~4.8m, flat wide bottom, chined dorsal ridge)
  const hullProfile = new THREE.Shape();
  hullProfile.moveTo(0, 0.02);
  hullProfile.lineTo(0.84, 0.02);
  hullProfile.lineTo(0.98, 0.14);
  hullProfile.lineTo(0.62, 0.36);
  hullProfile.lineTo(0.18, 0.56);
  hullProfile.lineTo(-0.18, 0.56);
  hullProfile.lineTo(-0.62, 0.36);
  hullProfile.lineTo(-0.98, 0.14);
  hullProfile.lineTo(-0.84, 0.02);
  hullProfile.closePath();

  const mainHullGeo = new THREE.ExtrudeGeometry(hullProfile, {
    depth: 2.35,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.04,
    bevelThickness: 0.06,
  });
  mainHullGeo.translate(0, 0.42, -0.42);
  const mainHull = new THREE.Mesh(mainHullGeo, bodyMat);
  mainHull.castShadow = !isSoftwareGl;
  mainHull.receiveShadow = !isSoftwareGl;
  chassisGroup.add(mainHull);
  disposables.push(mainHullGeo);

  // Sharp Chisel Lifting-Body Forebody (tapers forward from z=-0.42 to nose tip z=-2.55)
  const foreShape = new THREE.Shape();
  foreShape.moveTo(0, -0.02);
  foreShape.lineTo(0.92, 0.0);
  foreShape.lineTo(0.54, 0.22);
  foreShape.lineTo(0.16, 0.42);
  foreShape.lineTo(-0.16, 0.42);
  foreShape.lineTo(-0.54, 0.22);
  foreShape.lineTo(-0.92, 0.0);
  foreShape.closePath();

  const foreBodyGeo = new THREE.ExtrudeGeometry(foreShape, {
    depth: 2.05,
    bevelEnabled: false,
    steps: 1,
  });
  // Taper the front vertices down into a razor hypersonic wedge nose
  const fPos = foreBodyGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < fPos.count; i++) {
    const zVal = fPos.getZ(i); // 0 .. 2.05 before translate
    const t = Math.max(0, Math.min(1, zVal / 2.05));
    // t=0 is front tip, t=1 is rear junction (linear wedge taper so chines sit 100% flush)
    const widthScale = 0.06 + t * 0.94;
    const heightScale = 0.08 + Math.pow(t, 0.85) * 0.92;
    fPos.setX(i, fPos.getX(i) * widthScale);
    fPos.setY(i, 0.47 + fPos.getY(i) * heightScale);
  }
  foreBodyGeo.computeVertexNormals();
  foreBodyGeo.translate(0, 0, -2.47);
  const foreBody = new THREE.Mesh(foreBodyGeo, bodyMat);
  foreBody.castShadow = !isSoftwareGl;
  chassisGroup.add(foreBody);
  disposables.push(foreBodyGeo);

  // Carbon-Carbon / Tungsten Heat-Shield Nose Wedge Tip & Chine Leading Edges
  const noseTipGeo = new THREE.BoxGeometry(0.14, 0.042, 0.34);
  const noseTip = new THREE.Mesh(noseTipGeo, tungstenNoseMat);
  noseTip.position.set(0, 0.48, -2.36);
  noseTip.rotation.x = 0.03;
  chassisGroup.add(noseTip);

  const chineAngle = Math.atan2(0.865, 2.05);
  const chineLen = Math.hypot(0.865, 2.05);
  const chineGeo = new THREE.BoxGeometry(0.065, 0.036, chineLen);
  const chineL = new THREE.Mesh(chineGeo, carbonThermalMat);
  chineL.position.set(-0.485, 0.47, -1.445);
  chineL.rotation.y = -chineAngle;
  const chineR = new THREE.Mesh(chineGeo, carbonThermalMat);
  chineR.position.set(0.485, 0.47, -1.445);
  chineR.rotation.y = chineAngle;
  chassisGroup.add(chineL, chineR);
  disposables.push(noseTipGeo, chineGeo);

  // Dorsal Spine + Livery Stripes + Avionics Dorsal Sensor Blister
  const spineGeo = new THREE.BoxGeometry(0.32, 0.14, 2.45);
  const spine = new THREE.Mesh(spineGeo, accentMat);
  spine.position.set(0, 0.96, 0.56);
  chassisGroup.add(spine);

  const stripeGeo = new THREE.BoxGeometry(0.11, 0.025, 3.6);
  const stripeL = new THREE.Mesh(stripeGeo, accentMat);
  stripeL.position.set(-0.38, 0.81, 0.1);
  const stripeR = new THREE.Mesh(stripeGeo, accentMat);
  stripeR.position.set(0.38, 0.81, 0.1);
  const redTrimGeo = new THREE.BoxGeometry(0.05, 0.022, 3.3);
  const redTrimL = new THREE.Mesh(redTrimGeo, redStripeMat);
  redTrimL.position.set(-0.46, 0.77, 0.16);
  const redTrimR = new THREE.Mesh(redTrimGeo, redStripeMat);
  redTrimR.position.set(0.46, 0.77, 0.16);
  chassisGroup.add(stripeL, stripeR, redTrimL, redTrimR);
  disposables.push(spineGeo, stripeGeo, redTrimGeo);

  // Dorsal Canopy / Telemetry Sensor Blister + Hidden Cockpit Objects
  const cockpitHiddenObjects: THREE.Object3D[] = [];
  const canopyGeo = new THREE.CapsuleGeometry(0.22, 0.82, 6, 12);
  canopyGeo.rotateX(Math.PI / 2);
  canopyGeo.scale(1.15, 0.65, 1.0);
  const canopy = new THREE.Mesh(canopyGeo, glassMat);
  canopy.position.set(0, 0.98, -0.58);
  chassisGroup.add(canopy);
  cockpitHiddenObjects.push(canopy, foreBody);

  // Cockpit HUD Display Screen (visible inside cockpit nose-cam)
  const hudCanvas = createAircraftHudCanvas();
  disposables.push(hudCanvas.tex);
  const hudMat = new THREE.MeshBasicMaterial({ map: hudCanvas.tex });
  const hudGeo = new THREE.PlaneGeometry(0.48, 0.15);
  const hudMesh = new THREE.Mesh(hudGeo, hudMat);
  hudMesh.position.set(0, 0.94, -1.04);
  hudMesh.rotation.x = -0.18;
  chassisGroup.add(hudMesh);
  disposables.push(canopyGeo, hudMat, hudGeo);

  // 2. Underbelly Scramjet Engine Section (Forebody inlet ramp, cowling, combustor, nozzle)
  const scramjetPodGeo = new THREE.BoxGeometry(0.86, 0.24, 2.32);
  const scramjetPod = new THREE.Mesh(scramjetPodGeo, carbonThermalMat);
  scramjetPod.position.set(0, 0.34, 0.45);
  chassisGroup.add(scramjetPod);

  const intakeRampGeo = new THREE.BoxGeometry(0.76, 0.11, 0.72);
  const intakeRamp = new THREE.Mesh(intakeRampGeo, titaniumMat);
  intakeRamp.position.set(0, 0.39, -0.82);
  intakeRamp.rotation.x = 0.24;
  chassisGroup.add(intakeRamp);

  const intakeLipGeo = new THREE.BoxGeometry(0.82, 0.05, 0.18);
  const intakeLip = new THREE.Mesh(intakeLipGeo, tungstenNoseMat);
  intakeLip.position.set(0, 0.24, -0.62);
  chassisGroup.add(intakeLip);

  const nozzleFrameGeo = new THREE.BoxGeometry(0.92, 0.32, 0.46);
  const nozzleFrame = new THREE.Mesh(nozzleFrameGeo, titaniumMat);
  nozzleFrame.position.set(0, 0.42, 1.88);
  chassisGroup.add(nozzleFrame);

  const nozzleInnerGeo = new THREE.BoxGeometry(0.76, 0.2, 0.14);
  const nozzleInner = new THREE.Mesh(nozzleInnerGeo, brakeLightMat);
  nozzleInner.position.set(0, 0.42, 2.08);
  chassisGroup.add(nozzleInner);
  disposables.push(scramjetPodGeo, intakeRampGeo, intakeLipGeo, nozzleFrameGeo, nozzleInnerGeo);

  // Nose pitot / sensor optics beacon
  const noseLightGeo = new THREE.BoxGeometry(0.24, 0.04, 0.08);
  const noseLight = new THREE.Mesh(noseLightGeo, headlightMat);
  noseLight.position.set(0, 0.44, -2.26);
  chassisGroup.add(noseLight);
  disposables.push(noseLightGeo);

  // 3. Swept Stub Delta Wings with Carbon-Carbon Leading Edges & NASA Insignia
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, 0);
  wingShape.lineTo(1.22, 1.52);
  wingShape.lineTo(1.22, 1.98);
  wingShape.lineTo(0, 1.86);
  wingShape.closePath();

  const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
    depth: 0.055,
    bevelEnabled: true,
    bevelSegments: 1,
    bevelSize: 0.012,
    bevelThickness: 0.015,
  });
  wingGeo.rotateX(Math.PI / 2);

  const wingR = new THREE.Mesh(wingGeo, bodyMat);
  wingR.position.set(0.82, 0.56, -0.05);
  wingR.castShadow = !isSoftwareGl;
  const wingL = new THREE.Mesh(wingGeo, bodyMat);
  wingL.scale.x = -1;
  wingL.position.set(-0.82, 0.56, -0.05);
  wingL.castShadow = !isSoftwareGl;
  chassisGroup.add(wingR, wingL);
  disposables.push(wingGeo);

  // Carbon Thermal Wing Leading Edges (flush with swept wing delta angle)
  const wingSweepAngle = Math.atan2(1.22, 1.52);
  const wingEdgeLen = Math.hypot(1.22, 1.52);
  const wingEdgeGeo = new THREE.BoxGeometry(0.065, 0.042, wingEdgeLen);
  const wingEdgeR = new THREE.Mesh(wingEdgeGeo, carbonThermalMat);
  wingEdgeR.position.set(1.43, 0.54, 0.71);
  wingEdgeR.rotation.y = wingSweepAngle;
  const wingEdgeL = new THREE.Mesh(wingEdgeGeo, carbonThermalMat);
  wingEdgeL.position.set(-1.43, 0.54, 0.71);
  wingEdgeL.rotation.y = -wingSweepAngle;
  chassisGroup.add(wingEdgeR, wingEdgeL);
  disposables.push(wingEdgeGeo);

  // Wingtip navigation strobes
  const strobeGeo = new THREE.BoxGeometry(0.08, 0.05, 0.18);
  const strobeL = new THREE.Mesh(strobeGeo, strobeRedMat);
  strobeL.position.set(-2.02, 0.54, 1.66);
  const strobeR = new THREE.Mesh(strobeGeo, strobeGreenMat);
  strobeR.position.set(2.02, 0.54, 1.66);
  chassisGroup.add(strobeL, strobeR);
  disposables.push(strobeGeo);

  // NASA X-43 Dorsal Wing Insignia Decals
  const insigniaTex = createWingInsigniaTexture();
  const insigniaMat = new THREE.MeshBasicMaterial({
    map: insigniaTex,
    transparent: true,
    depthWrite: false,
  });
  const insigniaGeo = new THREE.PlaneGeometry(0.82, 0.41);
  insigniaGeo.rotateX(-Math.PI / 2);
  const insigniaMeshL = new THREE.Mesh(insigniaGeo, insigniaMat);
  insigniaMeshL.position.set(-1.32, 0.58, 1.28);
  const insigniaMeshR = new THREE.Mesh(insigniaGeo, insigniaMat);
  insigniaMeshR.position.set(1.32, 0.58, 1.28);
  chassisGroup.add(insigniaMeshL, insigniaMeshR);
  disposables.push(insigniaTex, insigniaMat, insigniaGeo);

  // 4. Twin Canted All-Moving Vertical Tail Fins (distinctive X-43A signature)
  const finShape = new THREE.Shape();
  finShape.moveTo(0, 0);
  finShape.lineTo(0.84, 0);
  finShape.lineTo(1.06, 0.92);
  finShape.lineTo(0.68, 0.98);
  finShape.closePath();

  const finGeo = new THREE.ExtrudeGeometry(finShape, {
    depth: 0.045,
    bevelEnabled: false,
  });
  finGeo.rotateY(-Math.PI / 2);

  const finLGroup = new THREE.Group();
  finLGroup.position.set(-0.78, 0.62, 1.02);
  finLGroup.rotation.z = 0.42; // ~24 deg outward cant
  const finL = new THREE.Mesh(finGeo, bodyMat);
  const finTipLGeo = new THREE.BoxGeometry(0.055, 0.12, 0.46);
  const finTipL = new THREE.Mesh(finTipLGeo, accentMat);
  finTipL.position.set(-0.022, 0.91, 0.84);
  finLGroup.add(finL, finTipL);

  const finRGroup = new THREE.Group();
  finRGroup.position.set(0.78, 0.62, 1.02);
  finRGroup.rotation.z = -0.42;
  const finR = new THREE.Mesh(finGeo, bodyMat);
  const finTipR = new THREE.Mesh(finTipLGeo, accentMat);
  finTipR.position.set(-0.022, 0.91, 0.84);
  finRGroup.add(finR, finTipR);

  chassisGroup.add(finLGroup, finRGroup);
  disposables.push(finGeo, finTipLGeo);

  // 5. Retractable Ventral Landing Skids/Wheels (resting at y = 0 when extended)
  const gearGroup = new THREE.Group();
  chassisGroup.add(gearGroup);

  const strutGeo = new THREE.CylinderGeometry(0.028, 0.032, 0.36, 8);
  const wheelGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.085, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.82,
    metalness: 0.15,
  });
  disposables.push(strutGeo, wheelGeo, tireMat);

  const noseGearStrut = new THREE.Mesh(strutGeo, titaniumMat);
  noseGearStrut.position.set(0, 0.25, -1.28);
  const noseGearWheel = new THREE.Mesh(wheelGeo, tireMat);
  noseGearWheel.position.set(0, 0.12, -1.28);

  const mainGearStrutL = new THREE.Mesh(strutGeo, titaniumMat);
  mainGearStrutL.position.set(-0.62, 0.26, 0.92);
  const mainGearWheelL = new THREE.Mesh(wheelGeo, tireMat);
  mainGearWheelL.position.set(-0.62, 0.12, 0.92);

  const mainGearStrutR = new THREE.Mesh(strutGeo, titaniumMat);
  mainGearStrutR.position.set(0.62, 0.26, 0.92);
  const mainGearWheelR = new THREE.Mesh(wheelGeo, tireMat);
  mainGearWheelR.position.set(0.62, 0.12, 0.92);

  gearGroup.add(
    noseGearStrut,
    noseGearWheel,
    mainGearStrutL,
    mainGearWheelL,
    mainGearStrutR,
    mainGearWheelR,
  );

  // 6. Animated Scramjet Mach-Diamond Exhaust Plume
  const plumeGroup = new THREE.Group();
  plumeGroup.position.set(0, 0.42, 2.12);
  plumeGroup.visible = false;
  chassisGroup.add(plumeGroup);

  const outerPlumeGeo = new THREE.ConeGeometry(0.42, 4.6, 14, 1, true);
  outerPlumeGeo.rotateX(Math.PI / 2);
  outerPlumeGeo.translate(0, 0, 2.3);
  const outerPlumeMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.55,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const outerPlume = new THREE.Mesh(outerPlumeGeo, outerPlumeMat);

  const innerCoreGeo = new THREE.ConeGeometry(0.22, 3.2, 12);
  innerCoreGeo.rotateX(Math.PI / 2);
  innerCoreGeo.translate(0, 0, 1.6);
  const innerCoreMat = new THREE.MeshBasicMaterial({
    color: 0xf8fafc,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const innerCore = new THREE.Mesh(innerCoreGeo, innerCoreMat);
  plumeGroup.add(outerPlume, innerCore);

  // Mach shock diamonds along exhaust plume
  const diamondGeo = new THREE.OctahedronGeometry(0.16, 0);
  diamondGeo.scale(1.0, 0.65, 2.1);
  const diamondMat = new THREE.MeshBasicMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const shockDiamonds: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const d = new THREE.Mesh(diamondGeo, diamondMat);
    d.position.set(0, 0, 0.55 + i * 0.78);
    const s = 1 - i * 0.18;
    d.scale.set(s, s * 0.7, s);
    plumeGroup.add(d);
    shockDiamonds.push(d);
  }
  disposables.push(outerPlumeGeo, outerPlumeMat, innerCoreGeo, innerCoreMat, diamondGeo, diamondMat);

  // 7. Headlight spot (no real-time shadow casting on spotlight to preserve mobile GPU FPS)
  const headlightSpot = new THREE.SpotLight(0xe0f2fe, 0, 75, Math.PI / 4, 0.5, 1.2);
  headlightSpot.position.set(0, 0.45, -2.25);
  headlightSpot.castShadow = false;
  const headlightTarget = new THREE.Object3D();
  headlightTarget.position.set(0, 0.1, -24);
  chassisGroup.add(headlightSpot, headlightTarget);
  headlightSpot.target = headlightTarget;

  // 8. Hypersonic Bow Shock Cone & Sonic Vapor Sheath
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const tireFlameMat = new THREE.MeshBasicMaterial({
    color: 0xf97316,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });

  const sonicGroup = new THREE.Group();
  sonicGroup.visible = false;
  const sonicConeGeo = new THREE.ConeGeometry(3.2, 6.2, 22, 1, true);
  sonicConeGeo.rotateX(-Math.PI / 2);
  sonicConeGeo.translate(0, 0.55, 0.15);
  const sonicConeMat = new THREE.MeshBasicMaterial({
    color: 0xbae6fd,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const sonicRingGeo = new THREE.TorusGeometry(2.35, 0.08, 8, 28);
  const sonicRingMat = new THREE.MeshBasicMaterial({
    color: 0xf8fafc,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const sonicRingMesh = new THREE.Mesh(sonicRingGeo, sonicRingMat);
  sonicRingMesh.position.set(0, 0.55, 0.45);
  sonicGroup.add(new THREE.Mesh(sonicConeGeo, sonicConeMat), sonicRingMesh);
  attitudeGroup.add(sonicGroup);

  const hypersonicWakeGroup = new THREE.Group();
  hypersonicWakeGroup.visible = false;
  const hypersonicWakeGeo = new THREE.ConeGeometry(1.55, 5.4, 18, 1, true);
  hypersonicWakeGeo.rotateX(-Math.PI / 2);
  hypersonicWakeGeo.translate(0, 0.52, -0.2);
  const hypersonicWakeMat = new THREE.MeshBasicMaterial({
    color: 0xfb923c,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  hypersonicWakeGroup.add(new THREE.Mesh(hypersonicWakeGeo, hypersonicWakeMat));
  attitudeGroup.add(hypersonicWakeGroup);

  const windTrailsGroup = new THREE.Group();
  windTrailsGroup.visible = false;
  const windTrailMat = new THREE.MeshBasicMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const streakGeo = new THREE.PlaneGeometry(0.11, 12.0);
  streakGeo.rotateX(-Math.PI / 2);
  for (const [wx, wy, wz] of [
    [-2.02, 0.54, 7.6],
    [2.02, 0.54, 7.6],
    [-0.95, 1.48, 7.2],
    [0.95, 1.48, 7.2],
  ]) {
    const s = new THREE.Mesh(streakGeo, windTrailMat);
    s.position.set(wx, wy, wz);
    windTrailsGroup.add(s);
  }
  attitudeGroup.add(windTrailsGroup);

  const bodyFireGroup = new THREE.Group();
  bodyFireGroup.visible = false;
  const bodyFireMat = new THREE.MeshBasicMaterial({
    color: 0xff8a1f,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const fireSmokeAuraGroup = new THREE.Group();
  fireSmokeAuraGroup.visible = false;
  const fireSmokeAuraMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const spaceWarpGroup = new THREE.Group();
  spaceWarpGroup.visible = false;
  const spaceWarpUniforms = {
    uTime: { value: 0 },
    uIntensity: { value: 0 },
  };

  const wheelPivots: [THREE.Group, THREE.Group, THREE.Group, THREE.Group] = [
    new THREE.Group(),
    new THREE.Group(),
    new THREE.Group(),
    new THREE.Group(),
  ];
  const wheelSpins: [THREE.Group, THREE.Group, THREE.Group, THREE.Group] = [
    new THREE.Group(),
    new THREE.Group(),
    new THREE.Group(),
    new THREE.Group(),
  ];
  const dummySteering = new THREE.Group();

  disposables.push(
    flameMat,
    tireFlameMat,
    sonicConeGeo,
    sonicConeMat,
    sonicRingGeo,
    sonicRingMat,
    hypersonicWakeGeo,
    hypersonicWakeMat,
    windTrailMat,
    streakGeo,
    bodyFireMat,
    fireSmokeAuraMat,
  );

  let lastHudTime = 0;
  let lastHudSpeed = -1;
  let lastHudRpm = -1;
  const baseEnvInt = bodyMat.envMapIntensity;

  return {
    root,
    attitudeGroup,
    chassisGroup,
    wheelPivots,
    wheelSpins,
    steeringWheel: dummySteering,
    spoilerMesh: null,
    brakeLightMat,
    headlightMat,
    exhaustFlames: [outerPlume, innerCore],
    flameMat,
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
    bodyMat,
    baseBodyColor,
    cockpitHiddenObjects,
    setUltraPbr: (enabled, scaleFactor) => {
      bodyMat.envMapIntensity = enabled ? baseEnvInt * (1.4 * scaleFactor) : baseEnvInt;
      bodyMat.needsUpdate = true;
    },
    setAircraftPose: (
      throttleNorm: number,
      mach: number,
      pitchRad: number,
      rollRad: number,
      altitudeAglM: number,
      afterburnerIntensity: number,
      landingGearProgress: number,
      engineRunning: boolean,
      elapsed: number,
      dt: number,
    ) => {
      void dt;
      // Fuselage flight attitude
      attitudeGroup.rotation.x = pitchRad;
      attitudeGroup.rotation.z = rollRad;

      // Retractable landing gear tuck smoothly into belly
      const gClamp = Math.max(0, Math.min(1, landingGearProgress));
      gearGroup.visible = gClamp > 0.03;
      gearGroup.scale.y = Math.max(0.05, gClamp);
      gearGroup.position.y = (1 - gClamp) * 0.34;

      // Scramjet Mach-diamond plume animation
      const ab = Math.max(0, Math.min(1.4, afterburnerIntensity));
      const flamePower = engineRunning ? Math.max(throttleNorm * 0.65, ab) : 0;
      plumeGroup.visible = flamePower > 0.04;
      if (plumeGroup.visible) {
        const flicker = 0.88 + Math.sin(elapsed * 48) * 0.12;
        const lengthScale = (0.35 + flamePower * 1.15) * flicker;
        const radiusScale = 0.65 + flamePower * 0.45;
        plumeGroup.scale.set(radiusScale, radiusScale * 0.85, lengthScale);
        outerPlumeMat.opacity = Math.min(0.75, 0.22 + flamePower * 0.42);
        innerCoreMat.opacity = Math.min(0.95, 0.35 + flamePower * 0.5);
        // Shift plume color hotter toward bright cyan-white above Mach 4
        if (mach >= 4) {
          outerPlumeMat.color.setHex(0x67e8f9);
        } else {
          outerPlumeMat.color.setHex(0x38bdf8);
        }
        for (let i = 0; i < shockDiamonds.length; i++) {
          const pulse = 0.85 + Math.sin(elapsed * 38 - i * 1.3) * 0.18;
          shockDiamonds[i].scale.set(pulse * 0.9, pulse * 0.6, pulse * 1.4);
        }
      }

      // Hypersonic thermal plasma heating on nose & carbon leading edges (Mach 3..9.7)
      const heatFactor = mach > 2.5 ? Math.min(1, (mach - 2.5) / 6.5) : 0;
      if (heatFactor > 0.02) {
        tungstenNoseMat.emissive.setRGB(1.0, 0.38 * (1 - heatFactor * 0.3), 0.08);
        tungstenNoseMat.emissiveIntensity = heatFactor * 2.2;
        carbonThermalMat.emissive.setRGB(0.95, 0.28, 0.04);
        carbonThermalMat.emissiveIntensity = heatFactor * 1.15;
        hypersonicWakeGroup.visible = true;
        hypersonicWakeMat.opacity = heatFactor * 0.26;
      } else {
        tungstenNoseMat.emissiveIntensity = 0;
        carbonThermalMat.emissiveIntensity = 0;
        hypersonicWakeGroup.visible = false;
      }

      // Contact shadow scale & fade on climb
      const shadowFade = Math.max(0, 1 - altitudeAglM / 34);
      contactShadowMesh.visible = shadowFade > 0.03;
      contactShadowMat.opacity = 0.65 * shadowFade;
      contactShadowMesh.scale.setScalar(1 + Math.min(1.8, altitudeAglM * 0.05));

      // Nozzle glow & wingtip strobes
      brakeLightMat.emissiveIntensity = engineRunning ? 0.9 + flamePower * 2.2 : 0.25;
      const pulse = engineRunning ? (Math.sin(elapsed * 9.0) > 0.2 ? 2.2 : 0.4) : 0.3;
      strobeRedMat.emissiveIntensity = pulse;
      strobeGreenMat.emissiveIntensity = pulse;
    },
    updateCockpitCluster: (speedKmh, rpm, maxRpm) => {
      const sp = Math.round(speedKmh);
      const rPct = Math.round((rpm / Math.max(1, maxRpm)) * 100);
      const now = performance.now();
      if (sp === lastHudSpeed && rPct === lastHudRpm) return;
      if (now - lastHudTime < 85) return;
      lastHudTime = now;
      lastHudSpeed = sp;
      lastHudRpm = rPct;
      drawAircraftHudCluster(hudCanvas.ctx, hudCanvas.tex, speedKmh, rpm, maxRpm);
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
