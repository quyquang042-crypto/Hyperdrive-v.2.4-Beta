import * as THREE from 'three';
import type { CarModelHandles } from './carBuilder';
import type { PaintFinish, VehicleCustomization, VehicleSpec } from './types';

function createHeliBodyMaterial(hex: string, finish: PaintFinish): THREE.MeshStandardMaterial {
  const col = new THREE.Color(hex);
  switch (finish) {
    case 'matte':
      return new THREE.MeshStandardMaterial({
        color: col,
        roughness: 0.78,
        metalness: 0.22,
        envMapIntensity: 0.55,
      });
    case 'metallic':
      return new THREE.MeshStandardMaterial({
        color: col,
        roughness: 0.24,
        metalness: 0.84,
        envMapIntensity: 1.45,
      });
    case 'pearlescent':
      return new THREE.MeshStandardMaterial({
        color: col,
        roughness: 0.16,
        metalness: 0.65,
        envMapIntensity: 1.55,
      });
    case 'glossy':
    default:
      return new THREE.MeshStandardMaterial({
        color: col,
        roughness: 0.18,
        metalness: 0.45,
        envMapIntensity: 1.2,
      });
  }
}

function createHeliClusterCanvas(): {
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

function drawHeliAvionicsCluster(
  ctx: CanvasRenderingContext2D,
  tex: THREE.CanvasTexture,
  speedKmh: number,
  rpm: number,
  maxRpm: number,
): void {
  const w = 512;
  const h = 160;
  ctx.fillStyle = '#070b14';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(56, 189, 248, 0.32)';
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 4, w - 8, h - 8);

  const rpmRatio = Math.max(0, Math.min(1, rpm / Math.max(1, maxRpm)));
  // Horizon artificial attitude bar
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(22, 22, 148, 116);
  ctx.fillStyle = '#0284c7';
  ctx.fillRect(26, 26, 140, 54);
  ctx.fillStyle = '#78350f';
  ctx.fillRect(26, 80, 140, 54);
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(32, 80);
  ctx.lineTo(160, 80);
  ctx.stroke();

  // Digital airspeed
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 54px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(Math.round(speedKmh).toString(), 272, 84);
  ctx.fillStyle = '#94a3b8';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText('AIRSPEED KM/H', 272, 112);

  // Rotor RPM Gauge
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(378, 28, 112, 104);
  ctx.fillStyle = rpmRatio > 0.72 ? '#10b981' : '#f59e0b';
  ctx.font = 'bold 34px monospace';
  ctx.fillText(`${Math.round(rpmRatio * 100)}%`, 434, 84);
  ctx.fillStyle = '#94a3b8';
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText('ROTOR RPM', 434, 110);

  tex.needsUpdate = true;
}

/**
 * Lightweight, high-detail composite 3D Helicopter model:
 * - Sculpted aerodynamic fuselage + twin-turbine cowling + swept tail boom + stabilizers
 * - Panoramic tinted cockpit glass + detailed pilot interior + avionics MFD + cyclic stick
 * - Articulated 4-blade main rotor + rotor head + additive motion-blur disc + spinning tail rotor
 * - Tubular landing skids anchored cleanly at y = 0 + openable sliding cabin doors + nav strobes + searchlight
 */
export function buildHelicopterModel(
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

  const bodyMat = createHeliBodyMaterial(custom.bodyColor, custom.paintFinish);
  const baseBodyColor = new THREE.Color(custom.bodyColor);
  const accentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(custom.secondaryColor),
    roughness: 0.35,
    metalness: 0.65,
  });
  const carbonMat = new THREE.MeshStandardMaterial({
    color: 0x18181b,
    roughness: 0.58,
    metalness: 0.32,
  });
  const titaniumMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.24,
    metalness: 0.85,
  });
  const interiorMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(custom.interiorColor || '#121620'),
    roughness: 0.82,
    metalness: 0.08,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x0b1628,
    roughness: 0.08,
    metalness: 0.25,
    transparent: true,
    opacity: Math.min(0.75, Math.max(0.28, custom.windowTint)),
    depthWrite: false,
  });
  const brakeLightMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 1.3,
    roughness: 0.3,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(custom.headlightTint || '#e0f2fe'),
    emissive: new THREE.Color(custom.headlightTint || '#e0f2fe'),
    emissiveIntensity: 1.6,
    roughness: 0.15,
  });
  const strobeGreenMat = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    emissive: 0x10b981,
    emissiveIntensity: 1.4,
  });
  const strobeRedMat = new THREE.MeshStandardMaterial({
    color: 0xf43f5e,
    emissive: 0xf43f5e,
    emissiveIntensity: 1.4,
  });

  disposables.push(
    bodyMat,
    accentMat,
    carbonMat,
    titaniumMat,
    interiorMat,
    glassMat,
    brakeLightMat,
    headlightMat,
    strobeGreenMat,
    strobeRedMat,
  );

  // 1. Tubular Landing Skids (anchored cleanly at y = 0)
  const skidGeo = new THREE.CylinderGeometry(0.055, 0.055, 4.3, 10);
  skidGeo.rotateX(Math.PI / 2);
  const skidTipGeo = new THREE.CylinderGeometry(0.052, 0.055, 0.48, 10);
  const strutGeo = new THREE.CylinderGeometry(0.042, 0.046, 0.68, 8);
  disposables.push(skidGeo, skidTipGeo, strutGeo);

  for (const side of [-1, 1]) {
    const skidX = side * 1.12;
    const skid = new THREE.Mesh(skidGeo, titaniumMat);
    skid.position.set(skidX, 0.055, -0.15);
    skid.castShadow = !isSoftwareGl;
    chassisGroup.add(skid);

    const tip = new THREE.Mesh(skidTipGeo, accentMat);
    tip.position.set(skidX, 0.17, -2.42);
    tip.rotation.x = Math.PI / 3.2;
    chassisGroup.add(tip);

    for (const sz of [-1.2, 0.85]) {
      const strut = new THREE.Mesh(strutGeo, carbonMat);
      strut.position.set(side * 0.92, 0.36, sz);
      strut.rotation.z = side * 0.42;
      chassisGroup.add(strut);
    }
  }

  // Soft contact shadow disc below skids
  const shadowTexCanvas = document.createElement('canvas');
  shadowTexCanvas.width = 64;
  shadowTexCanvas.height = 64;
  const sCtx = shadowTexCanvas.getContext('2d')!;
  const grad = sCtx.createRadialGradient(32, 32, 4, 32, 32, 30);
  grad.addColorStop(0, 'rgba(0,0,0,0.45)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  sCtx.fillStyle = grad;
  sCtx.fillRect(0, 0, 64, 64);
  const contactShadowTex = new THREE.CanvasTexture(shadowTexCanvas);
  const contactShadowMat = new THREE.MeshBasicMaterial({
    map: contactShadowTex,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const contactShadowGeo = new THREE.CircleGeometry(2.6, 20);
  contactShadowGeo.rotateX(-Math.PI / 2);
  const contactShadowMesh = new THREE.Mesh(contactShadowGeo, contactShadowMat);
  contactShadowMesh.position.set(0, 0.02, -0.1);
  chassisGroup.add(contactShadowMesh);
  disposables.push(contactShadowTex, contactShadowMat, contactShadowGeo);

  // 2. Main Sculpted Fuselage & Lower Belly
  const lowerHullShape = new THREE.Shape();
  lowerHullShape.moveTo(-2.55, 0.48);
  lowerHullShape.quadraticCurveTo(-2.95, 0.92, -2.15, 1.25);
  lowerHullShape.lineTo(1.55, 1.38);
  lowerHullShape.quadraticCurveTo(2.35, 1.32, 2.45, 0.88);
  lowerHullShape.lineTo(1.85, 0.56);
  lowerHullShape.lineTo(-1.85, 0.54);
  lowerHullShape.closePath();

  const fuselageGeo = new THREE.ExtrudeGeometry(lowerHullShape, {
    depth: 1.72,
    bevelEnabled: true,
    bevelThickness: 0.16,
    bevelSize: 0.14,
    bevelSegments: 3,
  });
  fuselageGeo.center();
  fuselageGeo.rotateY(Math.PI / 2);
  const fuselageMesh = new THREE.Mesh(fuselageGeo, bodyMat);
  fuselageMesh.position.set(0, 1.02, -0.15);
  fuselageMesh.castShadow = !isSoftwareGl;
  fuselageMesh.receiveShadow = !isSoftwareGl;
  chassisGroup.add(fuselageMesh);
  disposables.push(fuselageGeo);

  // Side accent intakes & stub winglets
  const wingletGeo = new THREE.BoxGeometry(3.25, 0.12, 0.78);
  const wingletMesh = new THREE.Mesh(wingletGeo, carbonMat);
  wingletMesh.position.set(0, 1.22, 0.55);
  chassisGroup.add(wingletMesh);

  const navStrobeGeo = new THREE.SphereGeometry(0.08, 8, 8);
  const leftStrobe = new THREE.Mesh(navStrobeGeo, strobeRedMat);
  leftStrobe.position.set(-1.62, 1.24, 0.55);
  const rightStrobe = new THREE.Mesh(navStrobeGeo, strobeGreenMat);
  rightStrobe.position.set(1.62, 1.24, 0.55);
  chassisGroup.add(leftStrobe, rightStrobe);

  const accentStripeGeo = new THREE.BoxGeometry(1.98, 0.14, 3.35);
  const accentStripe = new THREE.Mesh(accentStripeGeo, accentMat);
  accentStripe.position.set(0, 0.96, -0.05);
  chassisGroup.add(accentStripe);
  disposables.push(wingletGeo, navStrobeGeo, accentStripeGeo);

  // 3. Upper Twin-Turbine Cowling & Exhaust Nozzles
  const cowlingGeo = new THREE.BoxGeometry(1.24, 0.62, 2.75);
  const cowling = new THREE.Mesh(cowlingGeo, bodyMat);
  cowling.position.set(0, 1.88, 0.35);
  cowling.castShadow = !isSoftwareGl;
  chassisGroup.add(cowling);

  const intakeGeo = new THREE.CylinderGeometry(0.24, 0.28, 0.5, 14);
  intakeGeo.rotateX(Math.PI / 2);
  const nozzleGeo = new THREE.CylinderGeometry(0.2, 0.25, 0.65, 14);
  nozzleGeo.rotateX(Math.PI / 2);
  for (const side of [-1, 1]) {
    const intake = new THREE.Mesh(intakeGeo, carbonMat);
    intake.position.set(side * 0.38, 1.92, -0.98);
    const nozzle = new THREE.Mesh(nozzleGeo, titaniumMat);
    nozzle.position.set(side * 0.38, 1.88, 1.78);
    chassisGroup.add(intake, nozzle);
  }
  disposables.push(cowlingGeo, intakeGeo, nozzleGeo);

  // 4. Swept Tail Boom + Vertical Fin + Horizontal Stabilizer + Tail Rotor
  const tailBoomGeo = new THREE.CylinderGeometry(0.18, 0.36, 4.45, 12);
  tailBoomGeo.rotateX(Math.PI / 2);
  const tailBoom = new THREE.Mesh(tailBoomGeo, bodyMat);
  tailBoom.position.set(0, 1.48, 3.6);
  tailBoom.rotation.x = 0.045;
  tailBoom.castShadow = !isSoftwareGl;
  chassisGroup.add(tailBoom);

  const finGeo = new THREE.BoxGeometry(0.12, 1.38, 0.95);
  const vFin = new THREE.Mesh(finGeo, bodyMat);
  vFin.position.set(0, 2.02, 5.62);
  vFin.rotation.x = 0.34;
  chassisGroup.add(vFin);

  const hStabGeo = new THREE.BoxGeometry(1.85, 0.08, 0.45);
  const hStab = new THREE.Mesh(hStabGeo, accentMat);
  hStab.position.set(0, 1.56, 4.95);
  chassisGroup.add(hStab);

  const tailBeacon = new THREE.Mesh(navStrobeGeo, brakeLightMat);
  tailBeacon.position.set(0, 2.72, 5.88);
  chassisGroup.add(tailBeacon);
  disposables.push(tailBoomGeo, finGeo, hStabGeo);

  // Tail Rotor Assembly
  const tailRotorGroup = new THREE.Group();
  tailRotorGroup.position.set(0.22, 1.78, 5.65);
  const tailHubGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.22, 10);
  tailHubGeo.rotateZ(Math.PI / 2);
  const tailHub = new THREE.Mesh(tailHubGeo, titaniumMat);
  tailRotorGroup.add(tailHub);

  const tailBladeGeo = new THREE.BoxGeometry(0.035, 1.18, 0.13);
  const tailBlade1 = new THREE.Mesh(tailBladeGeo, carbonMat);
  const tailBlade2 = new THREE.Mesh(tailBladeGeo, carbonMat);
  tailBlade2.rotation.x = Math.PI / 2;
  tailRotorGroup.add(tailBlade1, tailBlade2);
  chassisGroup.add(tailRotorGroup);
  disposables.push(tailHubGeo, tailBladeGeo);

  // 5. Cockpit Interior (Seats, Console, Avionics Display, Cyclic Stick) + Glass Canopy
  const cockpitHiddenObjects: THREE.Object3D[] = [];
  const cabinFloorGeo = new THREE.BoxGeometry(1.48, 0.1, 2.15);
  const cabinFloor = new THREE.Mesh(cabinFloorGeo, interiorMat);
  cabinFloor.position.set(0, 0.72, -1.25);
  chassisGroup.add(cabinFloor);

  const seatGeo = new THREE.BoxGeometry(0.48, 0.68, 0.46);
  for (const sx of [-0.36, 0.36]) {
    const seat = new THREE.Mesh(seatGeo, interiorMat);
    seat.position.set(sx, 1.08, -1.05);
    seat.rotation.x = -0.14;
    chassisGroup.add(seat);
  }

  const dashGeo = new THREE.BoxGeometry(1.34, 0.36, 0.42);
  const dash = new THREE.Mesh(dashGeo, carbonMat);
  dash.position.set(0, 1.02, -1.96);
  chassisGroup.add(dash);

  const cluster = createHeliClusterCanvas();
  drawHeliAvionicsCluster(cluster.ctx, cluster.tex, 0, spec.idleRpm, spec.maxRpm);
  const clusterMat = new THREE.MeshBasicMaterial({ map: cluster.tex });
  const clusterGeo = new THREE.PlaneGeometry(0.92, 0.28);
  const clusterMesh = new THREE.Mesh(clusterGeo, clusterMat);
  clusterMesh.position.set(0, 1.1, -1.73);
  clusterMesh.rotation.x = -0.25;
  chassisGroup.add(clusterMesh);

  // Cyclic control stick (used as steeringWheel handle)
  const steeringWheel = new THREE.Group();
  steeringWheel.position.set(0.32, 0.88, -1.55);
  const stickMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.38, 8), titaniumMat);
  stickMesh.position.set(0, 0.18, 0);
  steeringWheel.add(stickMesh);
  chassisGroup.add(steeringWheel);

  // Panoramic Cockpit Glass Canopy (hidden in cockpit camera mode for unobstructed view)
  const canopyGeo = new THREE.SphereGeometry(1.02, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.56);
  canopyGeo.scale(0.92, 0.88, 1.56);
  const canopyMesh = new THREE.Mesh(canopyGeo, glassMat);
  canopyMesh.position.set(0, 1.18, -1.25);
  chassisGroup.add(canopyMesh);
  cockpitHiddenObjects.push(canopyMesh);

  disposables.push(cabinFloorGeo, seatGeo, dashGeo, cluster.tex, clusterMat, clusterGeo, canopyGeo);

  // 6. Openable Dual Sliding Cabin Doors
  const doorGeo = new THREE.BoxGeometry(0.08, 0.72, 1.05);
  const doorGlassGeo = new THREE.BoxGeometry(0.05, 0.36, 0.85);
  const doorL = new THREE.Group();
  doorL.position.set(-0.96, 1.16, -0.78);
  doorL.add(
    new THREE.Mesh(doorGeo, bodyMat),
    (() => {
      const g = new THREE.Mesh(doorGlassGeo, glassMat);
      g.position.set(-0.02, 0.14, 0);
      return g;
    })(),
  );
  const doorR = new THREE.Group();
  doorR.position.set(0.96, 1.16, -0.78);
  doorR.add(
    new THREE.Mesh(doorGeo, bodyMat),
    (() => {
      const g = new THREE.Mesh(doorGlassGeo, glassMat);
      g.position.set(0.02, 0.14, 0);
      return g;
    })(),
  );
  chassisGroup.add(doorL, doorR);
  cockpitHiddenObjects.push(doorL, doorR);
  disposables.push(doorGeo, doorGlassGeo);

  // 7. Articulated 4-Blade Main Rotor + Hub + Motion Blur Disc
  const mainRotorGroup = new THREE.Group();
  mainRotorGroup.position.set(0, 2.34, 0.05);

  const mastGeo = new THREE.CylinderGeometry(0.11, 0.14, 0.42, 12);
  const mast = new THREE.Mesh(mastGeo, titaniumMat);
  mast.position.set(0, -0.14, 0);
  chassisGroup.add(mast);

  const hubCapGeo = new THREE.CylinderGeometry(0.24, 0.28, 0.16, 14);
  const hubCap = new THREE.Mesh(hubCapGeo, accentMat);
  mainRotorGroup.add(hubCap);

  const mainBladeGeo = new THREE.BoxGeometry(0.24, 0.032, 4.75);
  const tipCapGeo = new THREE.BoxGeometry(0.25, 0.036, 0.36);
  for (let i = 0; i < 4; i++) {
    const arm = new THREE.Group();
    arm.rotation.y = (i * Math.PI) / 2;
    const blade = new THREE.Mesh(mainBladeGeo, carbonMat);
    blade.position.set(0, 0, 2.48);
    const tip = new THREE.Mesh(tipCapGeo, accentMat);
    tip.position.set(0, 0, 4.78);
    arm.add(blade, tip);
    mainRotorGroup.add(arm);
  }
  chassisGroup.add(mainRotorGroup);

  // Rotor Motion Blur Disc (additive subtle disc visible above 45% RPM)
  const rotorBlurMat = new THREE.MeshBasicMaterial({
    color: 0xe2e8f0,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const rotorBlurGeo = new THREE.RingGeometry(0.45, 4.92, 32);
  rotorBlurGeo.rotateX(-Math.PI / 2);
  const rotorBlurMesh = new THREE.Mesh(rotorBlurGeo, rotorBlurMat);
  rotorBlurMesh.position.set(0, 2.36, 0.05);
  rotorBlurMesh.visible = false;
  chassisGroup.add(rotorBlurMesh);
  disposables.push(mastGeo, hubCapGeo, mainBladeGeo, tipCapGeo, rotorBlurMat, rotorBlurGeo);

  // 8. Nose Searchlight + Headlight SpotLight
  const searchLensGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.08, 12);
  searchLensGeo.rotateX(Math.PI / 2);
  const searchLens = new THREE.Mesh(searchLensGeo, headlightMat);
  searchLens.position.set(0, 0.64, -2.58);
  chassisGroup.add(searchLens);
  disposables.push(searchLensGeo);

  const headlightSpot = new THREE.SpotLight(
    0xe0f2fe,
    0,
    130,
    Math.PI / 4.5,
    0.42,
    1.15,
  );
  headlightSpot.position.set(0, 0.66, -2.6);
  const headlightTarget = new THREE.Object3D();
  headlightTarget.position.set(0, -1.4, -28);
  chassisGroup.add(headlightSpot, headlightTarget);
  headlightSpot.target = headlightTarget;

  // 9. Shared FX Hooks (Sonic Cone, Wind Trails, Body Fire, Fire Smoke, Space Warp)
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const tireFlameMat = new THREE.MeshBasicMaterial({
    color: 0xf59e0b,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const sonicGroup = new THREE.Group();
  sonicGroup.visible = false;
  const sonicConeGeo = new THREE.ConeGeometry(5.6, 10.5, 28, 1, true);
  sonicConeGeo.rotateX(-Math.PI / 2);
  sonicConeGeo.translate(0, 1.35, 2.0);
  const sonicConeMat = new THREE.MeshBasicMaterial({
    color: 0xbae6fd,
    transparent: true,
    opacity: 0.18,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const sonicRingGeo = new THREE.RingGeometry(3.1, 5.8, 30, 1);
  const sonicRingMat = new THREE.MeshBasicMaterial({
    color: 0x7dd3fc,
    transparent: true,
    opacity: 0.24,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  sonicGroup.add(
    new THREE.Mesh(sonicConeGeo, sonicConeMat),
    new THREE.Mesh(sonicRingGeo, sonicRingMat),
  );
  root.add(sonicGroup);

  const hypersonicWakeGroup = new THREE.Group();
  hypersonicWakeGroup.visible = false;
  const hypersonicWakeMat = new THREE.MeshBasicMaterial({
    color: 0xbae6fd,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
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
  const streakGeo = new THREE.PlaneGeometry(0.12, 9.5);
  streakGeo.rotateX(-Math.PI / 2);
  for (const [wx, wy, wz] of [
    [-1.62, 1.24, 5.2],
    [1.62, 1.24, 5.2],
    [-4.6, 2.34, 4.8],
    [4.6, 2.34, 4.8],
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

  // Dummy wheel pivots/spins to satisfy CarModelHandles cleanly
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

  disposables.push(
    flameMat,
    tireFlameMat,
    sonicConeGeo,
    sonicConeMat,
    sonicRingGeo,
    sonicRingMat,
    hypersonicWakeMat,
    windTrailMat,
    streakGeo,
    bodyFireMat,
    fireSmokeAuraMat,
  );

  let doorProgress = 0;
  let lastClusterTime = 0;
  let lastClusterSpeed = -1;
  let lastClusterRpm = -1;
  const baseEnvInt = bodyMat.envMapIntensity;

  return {
    root,
    attitudeGroup,
    chassisGroup,
    wheelPivots,
    wheelSpins,
    steeringWheel,
    spoilerMesh: null,
    brakeLightMat,
    headlightMat,
    exhaustFlames: [],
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
      bodyMat.envMapIntensity = enabled ? baseEnvInt * (1.45 * scaleFactor) : baseEnvInt;
      bodyMat.needsUpdate = true;
    },
    setDoorsOpen: (open, dt = 0.016) => {
      const target = open ? 1 : 0;
      const alpha = Math.min(1, Math.max(0.08, dt * 8.0));
      doorProgress += (target - doorProgress) * alpha;
      if (Math.abs(target - doorProgress) < 0.005) doorProgress = target;
      const slideZ = doorProgress * 0.92;
      const flareX = doorProgress * 0.09;
      doorL.position.set(-0.96 - flareX, 1.16, -0.78 + slideZ);
      doorR.position.set(0.96 + flareX, 1.16, -0.78 + slideZ);
    },
    setHelicopterPose: (
      rpmPct: number,
      pitchRad: number,
      rollRad: number,
      altitudeAglM: number,
      engineRunning: boolean,
      elapsed: number,
      dt: number,
    ) => {
      const safeDt = Math.max(0, dt);
      const rpmNorm = Math.max(0, Math.min(1, rpmPct / 100));
      // Spin main rotor & tail rotor proportional to RPM
      const mainOmega = rpmNorm * 28.0; // rad/s
      const tailOmega = rpmNorm * 62.0;
      mainRotorGroup.rotation.y += mainOmega * safeDt;
      tailRotorGroup.rotation.x += tailOmega * safeDt;

      // Motion blur disc ramps in smoothly above 40% RPM
      const blurAlpha = rpmNorm > 0.35 ? Math.min(0.24, (rpmNorm - 0.35) * 0.37) : 0;
      rotorBlurMesh.visible = blurAlpha > 0.01;
      rotorBlurMat.opacity = blurAlpha;

      // Gentle fuselage pitch & roll attitude
      attitudeGroup.rotation.x = pitchRad;
      attitudeGroup.rotation.z = rollRad;

      // Fade contact shadow as helicopter gains altitude
      const shadowFade = Math.max(0, 1 - altitudeAglM / 28);
      contactShadowMesh.visible = shadowFade > 0.03;
      contactShadowMat.opacity = 0.72 * shadowFade;
      const shadowScale = 1 + Math.min(1.6, altitudeAglM * 0.045);
      contactShadowMesh.scale.setScalar(shadowScale);

      // Blinking anti-collision beacon & wingtip strobes when engine active
      const pulse = engineRunning ? (Math.sin(elapsed * 8.5) > 0.25 ? 2.6 : 0.45) : 0.3;
      brakeLightMat.emissiveIntensity = pulse;
      strobeRedMat.emissiveIntensity = engineRunning ? 1.8 : 0.4;
      strobeGreenMat.emissiveIntensity = engineRunning ? 1.8 : 0.4;
    },
    updateCockpitCluster: (speedKmh, rpm, maxRpm) => {
      const sp = Math.round(speedKmh);
      const rPct = Math.round((rpm / Math.max(1, maxRpm)) * 100);
      const now = performance.now();
      if (sp === lastClusterSpeed && rPct === lastClusterRpm) return;
      if (now - lastClusterTime < 85) return;
      lastClusterTime = now;
      lastClusterSpeed = sp;
      lastClusterRpm = rPct;
      drawHeliAvionicsCluster(cluster.ctx, cluster.tex, speedKmh, rpm, maxRpm);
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
