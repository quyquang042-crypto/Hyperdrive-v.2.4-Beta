import * as THREE from 'three';
import {
  EquippedAccessoryId,
  PaintFinish,
  RimStyle,
  SpoilerStyle,
  VehicleCustomization,
  VehicleSpec,
  VehicleStyleId,
} from './types';
import { computeSuperHumanStrideRate } from './adminSystem';
import { buildAircraftModel } from './aircraftBuilder';
import { buildTheFlashModel } from './flashBuilder';
import { buildHelicopterModel } from './helicopterBuilder';
import { buildSscThrustModel } from './sscThrustBuilder';

export interface CarModelHandles {
  root: THREE.Group;
  attitudeGroup?: THREE.Group;
  chassisGroup: THREE.Group;
  wheelPivots: [THREE.Group, THREE.Group, THREE.Group, THREE.Group]; // FL, FR, RL, RR
  wheelSpins: [THREE.Group, THREE.Group, THREE.Group, THREE.Group];
  steeringWheel: THREE.Group;
  spoilerMesh: THREE.Group | null;
  brakeLightMat: THREE.MeshStandardMaterial;
  headlightMat: THREE.MeshStandardMaterial;
  exhaustFlames: THREE.Mesh[];
  flameMat: THREE.MeshBasicMaterial;
  tireFlames: THREE.Mesh[];
  tireFlameMat: THREE.MeshBasicMaterial;
  sonicGroup: THREE.Group;
  sonicConeMat: THREE.MeshBasicMaterial;
  sonicRingMat: THREE.MeshBasicMaterial;
  hypersonicWakeGroup: THREE.Group;
  hypersonicWakeMat: THREE.MeshBasicMaterial;
  windTrailsGroup: THREE.Group;
  windTrailMat: THREE.MeshBasicMaterial;
  headlightSpot: THREE.SpotLight;
  headlightTarget: THREE.Object3D;
  bodyMat: THREE.MeshStandardMaterial;
  baseBodyColor: THREE.Color;
  cockpitHiddenObjects: THREE.Object3D[];
  updateCockpitCluster: (speedKmh: number, rpm: number, maxRpm: number, gear: number) => void;
  setUltraPbr: (enabled: boolean, scaleFactor: number) => void;
  setDoorsOpen?: (open: boolean, dt?: number) => void;
  setHyperdriveEffects?: (throttle: number, nitro: boolean, speedKmh: number) => void;
  setMotorcycleRiderPose?: (steerAngle: number, bodyRoll: number, throttle: number, brake: number) => void;
  setHumanPose?: (speedKmh: number, grounded: boolean, steerAngle: number, dt: number) => void;
  setLightningPose?: (
    speedKmh: number,
    elapsed: number,
    moveDirX: number,
    moveDirZ: number,
    dt: number,
    worldTargets?: Float32Array | null,
    targetCount?: number,
    cutsceneProgress?: number,
  ) => void;
  setHelicopterPose?: (
    rpmPct: number,
    pitchRad: number,
    rollRad: number,
    altitudeAglM: number,
    engineRunning: boolean,
    elapsed: number,
    dt: number,
  ) => void;
  setAircraftPose?: (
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
  ) => void;
  bodyFireGroup: THREE.Group;
  bodyFireMat: THREE.MeshBasicMaterial;
  fireSmokeAuraGroup: THREE.Group;
  fireSmokeAuraMat: THREE.MeshBasicMaterial;
  spaceWarpGroup: THREE.Group;
  spaceWarpUniforms: {
    uTime: { value: number };
    uIntensity: { value: number };
  };
  dispose: () => void;
}

function createTireFlameTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0.0, 'rgba(255, 250, 210, 0.95)');
  grad.addColorStop(0.28, 'rgba(255, 165, 35, 0.9)');
  grad.addColorStop(0.68, 'rgba(249, 65, 10, 0.55)');
  grad.addColorStop(1.0, 'rgba(220, 38, 38, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(10, 0);
  ctx.lineTo(54, 0);
  ctx.quadraticCurveTo(44, 72, 32, 128);
  ctx.quadraticCurveTo(20, 72, 10, 0);
  ctx.closePath();
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCockpitClusterCanvas(): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  tex: THREE.CanvasTexture;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 112;
  const ctx = canvas.getContext('2d')!;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return { canvas, ctx, tex };
}

function drawCockpitCluster(
  ctx: CanvasRenderingContext2D,
  tex: THREE.CanvasTexture,
  speedKmh: number,
  rpm: number,
  maxRpm: number,
  gear: number,
): void {
  ctx.fillStyle = '#060912';
  ctx.fillRect(0, 0, 256, 112);

  // Subtle recessed metallic bezel border
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 3;
  ctx.strokeRect(2, 2, 252, 108);

  const rpmRatio = Math.min(1, Math.max(0, rpm / Math.max(1000, maxRpm)));
  const activeLeds = Math.round(rpmRatio * 10);
  const leds = [
    '#22c55e',
    '#22c55e',
    '#22c55e',
    '#22c55e',
    '#eab308',
    '#eab308',
    '#f97316',
    '#f97316',
    '#ef4444',
    '#ef4444',
  ];
  for (let i = 0; i < 10; i++) {
    ctx.fillStyle = i < activeLeds ? leds[i] : '#18181b';
    ctx.fillRect(22 + i * 21.5, 9, 17, 7);
  }

  // Sweeping outer tachometer arc
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(128, 74, 44, Math.PI * 1.04, Math.PI * 1.96);
  ctx.stroke();

  ctx.strokeStyle = rpmRatio > 0.85 ? '#ef4444' : rpmRatio > 0.65 ? '#f59e0b' : '#38bdf8';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(128, 74, 44, Math.PI * 1.04, Math.PI * (1.04 + 0.92 * rpmRatio));
  ctx.stroke();

  // Digital Speed
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 28px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(String(Math.round(speedKmh)), 128, 72);

  ctx.fillStyle = '#94a3b8';
  ctx.font = 'bold 9px monospace';
  ctx.fillText('KM/H', 128, 86);

  // Left RPM readout
  ctx.fillStyle = '#38bdf8';
  ctx.font = 'bold 12px monospace';
  ctx.textAlign = 'left';
  ctx.fillText(`${Math.round(rpm)}`, 14, 58);
  ctx.fillStyle = '#64748b';
  ctx.font = 'bold 8px monospace';
  ctx.fillText('RPM', 14, 70);

  // Right Gear indicator badge
  ctx.fillStyle = '#f59e0b';
  ctx.font = 'bold 24px monospace';
  ctx.textAlign = 'right';
  ctx.fillText(gear === 0 ? 'R' : String(gear), 240, 66);
  ctx.fillStyle = '#64748b';
  ctx.font = 'bold 8px monospace';
  ctx.fillText('GEAR', 240, 79);

  tex.needsUpdate = true;
}

function createInfotainmentTexture(accentHex: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 160;
  c.height = 112;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#090d16';
  ctx.fillRect(0, 0, 160, 112);
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 3;
  ctx.strokeRect(2, 2, 156, 108);

  // Header
  ctx.fillStyle = '#94a3b8';
  ctx.font = 'bold 10px monospace';
  ctx.fillText('TELEMETRY · TRACK', 10, 18);

  // Stylized track map curve
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(22, 80);
  ctx.bezierCurveTo(22, 34, 92, 30, 88, 62);
  ctx.bezierCurveTo(85, 92, 138, 86, 138, 42);
  ctx.stroke();

  // Telemetry bars
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(12, 92, 54, 7);
  ctx.fillStyle = '#22c55e';
  ctx.fillRect(72, 92, 40, 7);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(118, 92, 30, 7);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createVortexFireTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 64);
  for (let i = 0; i < 14; i++) {
    const x = (i / 14) * 256;
    const g = ctx.createRadialGradient(x + 12, 32, 2, x + 12, 32, 30);
    g.addColorStop(0.0, 'rgba(255, 240, 175, 0.95)');
    g.addColorStop(0.35, 'rgba(249, 115, 22, 0.72)');
    g.addColorStop(0.75, 'rgba(220, 38, 38, 0.35)');
    g.addColorStop(1.0, 'rgba(124, 45, 18, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - 18, 0, 60, 64);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function createLicensePlateTexture(text: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(0, 0, 32, 64);
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 252, 60);
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 34px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText((text || 'MRQ-999').toUpperCase().slice(0, 8), 144, 34);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createHyperdriverDecalTexture(label = 'HYPERDRIVER X-14'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#070a10';
  ctx.fillRect(0, 0, 512, 96);
  ctx.strokeStyle = '#00f0ff';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 504, 88);
  ctx.fillStyle = '#00f0ff';
  ctx.fillRect(14, 18, 10, 60);
  ctx.fillRect(488, 18, 10, 60);
  ctx.font = 'bold 38px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f8fafc';
  ctx.fillText(label, 256, 48);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBodyMaterial(
  colorHex: string,
  finish: PaintFinish,
): THREE.MeshStandardMaterial {
  const baseColor = new THREE.Color(colorHex);
  switch (finish) {
    case 'matte':
      return new THREE.MeshPhysicalMaterial({
        color: baseColor,
        metalness: 0.3,
        roughness: 0.52,
        clearcoat: 0.25,
        clearcoatRoughness: 0.48,
        envMapIntensity: 1.15,
      });
    case 'metallic':
      return new THREE.MeshPhysicalMaterial({
        color: baseColor,
        metalness: 0.9,
        roughness: 0.16,
        clearcoat: 1.0,
        clearcoatRoughness: 0.08,
        reflectivity: 0.95,
        envMapIntensity: 1.75,
      });
    case 'pearlescent':
      return new THREE.MeshPhysicalMaterial({
        color: baseColor,
        metalness: 0.78,
        roughness: 0.12,
        clearcoat: 1.0,
        clearcoatRoughness: 0.05,
        reflectivity: 0.96,
        envMapIntensity: 1.85,
      });
    case 'glossy':
    default:
      return new THREE.MeshPhysicalMaterial({
        color: baseColor,
        metalness: 0.48,
        roughness: 0.1,
        clearcoat: 1.0,
        clearcoatRoughness: 0.06,
        reflectivity: 0.92,
        envMapIntensity: 1.65,
      });
  }
}

function buildLowerBodyGeometry(style: VehicleStyleId): THREE.BufferGeometry {
  const shape = new THREE.Shape();

  if (style === 'luxury_gt') {
    // Long muscular W16 GT sweeping nose & sculpted grand rear haunch
    shape.moveTo(-2.42, 0.22);
    shape.quadraticCurveTo(-2.44, 0.42, -2.26, 0.50);
    shape.bezierCurveTo(-1.82, 0.64, -1.35, 0.69, -0.92, 0.70);
    shape.quadraticCurveTo(0.10, 0.71, 0.92, 0.74);
    shape.bezierCurveTo(1.52, 0.79, 2.08, 0.80, 2.34, 0.70);
    shape.quadraticCurveTo(2.40, 0.48, 2.32, 0.26);
    shape.lineTo(-2.42, 0.22);
  } else if (style === 'track_aero') {
    // Low ground-effect Le Mans prototype curve & tall aero deck
    shape.moveTo(-2.46, 0.16);
    shape.quadraticCurveTo(-2.42, 0.30, -2.18, 0.38);
    shape.bezierCurveTo(-1.76, 0.48, -1.36, 0.52, -0.96, 0.54);
    shape.quadraticCurveTo(0.12, 0.58, 0.88, 0.64);
    shape.bezierCurveTo(1.48, 0.70, 2.06, 0.72, 2.32, 0.64);
    shape.quadraticCurveTo(2.38, 0.42, 2.32, 0.20);
    shape.lineTo(-2.46, 0.16);
  } else if (style === 'extreme_coupe') {
    // Aggressive sculpted front-mid coupe hood with kicked-up rear haunch
    shape.moveTo(-2.38, 0.20);
    shape.quadraticCurveTo(-2.36, 0.42, -2.14, 0.49);
    shape.bezierCurveTo(-1.72, 0.61, -1.28, 0.66, -0.88, 0.66);
    shape.quadraticCurveTo(0.12, 0.67, 0.82, 0.71);
    shape.bezierCurveTo(1.42, 0.76, 1.98, 0.79, 2.28, 0.69);
    shape.quadraticCurveTo(2.34, 0.46, 2.28, 0.23);
    shape.lineTo(-2.38, 0.20);
  } else if (style === 'electric_hyper') {
    // Ultra-slick cab-forward tear-drop EV silhouette
    shape.moveTo(-2.38, 0.18);
    shape.quadraticCurveTo(-2.34, 0.38, -2.06, 0.47);
    shape.bezierCurveTo(-1.66, 0.58, -1.24, 0.63, -0.84, 0.64);
    shape.quadraticCurveTo(0.16, 0.66, 0.96, 0.68);
    shape.bezierCurveTo(1.60, 0.69, 2.12, 0.68, 2.34, 0.58);
    shape.quadraticCurveTo(2.38, 0.40, 2.32, 0.21);
    shape.lineTo(-2.38, 0.18);
  } else if (style === 'experimental_x') {
    // Spear-nose fighter-jet hypercar wedge
    shape.moveTo(-2.54, 0.15);
    shape.quadraticCurveTo(-2.46, 0.32, -2.18, 0.41);
    shape.bezierCurveTo(-1.70, 0.50, -1.28, 0.55, -0.88, 0.57);
    shape.quadraticCurveTo(0.12, 0.60, 0.92, 0.66);
    shape.bezierCurveTo(1.58, 0.70, 2.12, 0.70, 2.38, 0.60);
    shape.quadraticCurveTo(2.42, 0.40, 2.36, 0.20);
    shape.lineTo(-2.54, 0.15);
  } else if (style === 'hyperdriver_x14') {
    // Low-slung sculpted apex cyber-hypercar silhouette
    shape.moveTo(-2.58, 0.14);
    shape.quadraticCurveTo(-2.50, 0.31, -2.22, 0.39);
    shape.bezierCurveTo(-1.74, 0.49, -1.28, 0.55, -0.88, 0.56);
    shape.quadraticCurveTo(0.14, 0.59, 0.92, 0.65);
    shape.bezierCurveTo(1.58, 0.72, 2.14, 0.74, 2.42, 0.64);
    shape.quadraticCurveTo(2.48, 0.42, 2.42, 0.19);
    shape.lineTo(-2.58, 0.14);
  } else {
    // Sleek European V12 sculpted hypercar profile
    shape.moveTo(-2.36, 0.18);
    shape.quadraticCurveTo(-2.34, 0.39, -2.10, 0.47);
    shape.bezierCurveTo(-1.68, 0.58, -1.24, 0.63, -0.82, 0.65);
    shape.quadraticCurveTo(0.12, 0.67, 0.90, 0.70);
    shape.bezierCurveTo(1.52, 0.73, 2.04, 0.73, 2.28, 0.63);
    shape.quadraticCurveTo(2.34, 0.43, 2.28, 0.23);
    shape.lineTo(-2.36, 0.18);
  }

  const width =
    style === 'hyperdriver_x14'
      ? 1.96
      : style === 'track_aero' || style === 'experimental_x'
        ? 1.88
        : style === 'luxury_gt'
          ? 1.86
          : 1.82;
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    curveSegments: 6,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.065,
    bevelThickness: 0.075,
  });
  geo.rotateY(-Math.PI / 2);
  geo.translate(width / 2, 0, 0);
  geo.computeVertexNormals();
  return geo;
}

function buildCabinCanopyGeometry(style: VehicleStyleId): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  if (style === 'luxury_gt') {
    shape.moveTo(-0.98, 0.62);
    shape.bezierCurveTo(-0.74, 0.90, -0.44, 1.13, 0.04, 1.15);
    shape.bezierCurveTo(0.58, 1.16, 1.24, 0.98, 1.84, 0.73);
    shape.lineTo(1.82, 0.61);
    shape.lineTo(-0.98, 0.62);
  } else if (style === 'track_aero' || style === 'experimental_x') {
    shape.moveTo(-1.20, 0.51);
    shape.bezierCurveTo(-0.92, 0.79, -0.58, 0.99, -0.08, 1.01);
    shape.bezierCurveTo(0.46, 1.02, 1.08, 0.84, 1.58, 0.62);
    shape.lineTo(1.56, 0.51);
    shape.lineTo(-1.20, 0.51);
  } else if (style === 'electric_hyper') {
    shape.moveTo(-1.24, 0.56);
    shape.bezierCurveTo(-0.94, 0.86, -0.56, 1.07, 0.02, 1.09);
    shape.bezierCurveTo(0.62, 1.10, 1.28, 0.90, 1.88, 0.64);
    shape.lineTo(1.86, 0.56);
    shape.lineTo(-1.24, 0.56);
  } else if (style === 'hyperdriver_x14') {
    shape.moveTo(-1.26, 0.50);
    shape.bezierCurveTo(-0.96, 0.78, -0.58, 0.99, -0.04, 1.01);
    shape.bezierCurveTo(0.52, 1.02, 1.14, 0.85, 1.72, 0.62);
    shape.lineTo(1.70, 0.50);
    shape.lineTo(-1.26, 0.50);
  } else {
    shape.moveTo(-1.12, 0.55);
    shape.bezierCurveTo(-0.84, 0.85, -0.52, 1.06, 0.02, 1.08);
    shape.bezierCurveTo(0.56, 1.08, 1.18, 0.89, 1.68, 0.66);
    shape.lineTo(1.66, 0.55);
    shape.lineTo(-1.12, 0.55);
  }

  const cabinWidth =
    style === 'hyperdriver_x14'
      ? 1.24
      : style === 'experimental_x'
        ? 1.18
        : style === 'luxury_gt'
          ? 1.36
          : 1.28;
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: cabinWidth,
    curveSegments: 6,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.055,
    bevelThickness: 0.065,
  });
  geo.rotateY(-Math.PI / 2);
  geo.translate(cabinWidth / 2, 0, 0);
  geo.computeVertexNormals();
  return geo;
}

interface WheelSharedMats {
  tireMat: THREE.MeshStandardMaterial;
  rimMat: THREE.MeshStandardMaterial;
  discMat: THREE.MeshStandardMaterial;
  caliperMat: THREE.MeshStandardMaterial;
  wellMat: THREE.MeshStandardMaterial;
}

const _wheelDummy = new THREE.Object3D();

function createWheelSharedMats(
  rimColor: string,
  caliperColor: string,
  disposables: { dispose: () => void }[],
): WheelSharedMats {
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x161618,
    roughness: 0.85,
    metalness: 0.05,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(rimColor),
    roughness: 0.2,
    metalness: 0.9,
  });
  const discMat = new THREE.MeshStandardMaterial({
    color: 0x71717a,
    roughness: 0.35,
    metalness: 0.85,
  });
  const caliperMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(caliperColor),
    roughness: 0.28,
    metalness: 0.45,
  });
  const wellMat = new THREE.MeshStandardMaterial({
    color: 0x0b0e14,
    roughness: 0.72,
    metalness: 0.35,
  });
  disposables.push(tireMat, rimMat, discMat, caliperMat, wellMat);
  return { tireMat, rimMat, discMat, caliperMat, wellMat };
}

function buildWheelAssembly(
  radius: number,
  width: number,
  rimStyle: RimStyle,
  shared: WheelSharedMats,
  isLeft: boolean,
  disposables: { dispose: () => void }[],
): { pivot: THREE.Group; spin: THREE.Group } {
  const pivot = new THREE.Group();
  const spin = new THREE.Group();
  pivot.add(spin);

  const { tireMat, rimMat, discMat, caliperMat, wellMat } = shared;

  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 24);
  tireGeo.rotateZ(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, tireMat);
  spin.add(tire);
  disposables.push(tireGeo);

  const sidewallGeo = new THREE.TorusGeometry(radius * 0.84, 0.032, 8, 22);
  sidewallGeo.rotateY(Math.PI / 2);
  const sidewall = new THREE.Mesh(sidewallGeo, tireMat);
  sidewall.position.x = isLeft ? -width * 0.45 : width * 0.45;
  spin.add(sidewall);
  disposables.push(sidewallGeo);

  const rimRadius = radius * 0.69;
  const outerFaceSign = isLeft ? -1 : 1;

  // Dark inner backing well so spokes cleanly frame the glowing brake rotor & caliper (never a solid flat disc!)
  const wellGeo = new THREE.CylinderGeometry(rimRadius * 0.98, rimRadius * 0.98, width * 0.86, 20);
  wellGeo.rotateZ(Math.PI / 2);
  const well = new THREE.Mesh(wellGeo, wellMat);
  well.position.x = -outerFaceSign * width * 0.04;
  spin.add(well);
  disposables.push(wellGeo);

  // Open-ended metallic rim barrel giving authentic deep-dish depth
  const barrelGeo = new THREE.CylinderGeometry(rimRadius, rimRadius, width + 0.014, 22, 1, true);
  barrelGeo.rotateZ(Math.PI / 2);
  const barrel = new THREE.Mesh(barrelGeo, rimMat);
  spin.add(barrel);
  disposables.push(barrelGeo);

  const lipGeo = new THREE.TorusGeometry(rimRadius * 0.97, 0.025, 8, 24);
  lipGeo.rotateY(Math.PI / 2);
  const lip = new THREE.Mesh(lipGeo, rimMat);
  lip.position.x = outerFaceSign * width * 0.49;
  spin.add(lip);
  disposables.push(lipGeo);

  // Sculpted Y-spoke / split-spoke / turbine alloy spokes batched into 1 InstancedMesh (saves up to 76 draw calls/car!)
  const spokeCount =
    rimStyle === 'aero_disc' ? 10 : rimStyle === 'turbine' ? 8 : rimStyle === 'deep_dish' ? 6 : 5;
  const spokeGeo = new THREE.BoxGeometry(0.036, rimRadius * 0.88, 0.034);
  disposables.push(spokeGeo);
  const faceX = outerFaceSign * width * 0.44;
  const isSplitSpoke = rimStyle === 'aero_disc' || rimStyle === 'forged_y';
  const totalSpokes = isSplitSpoke ? spokeCount * 2 : spokeCount;
  const spokesMesh = new THREE.InstancedMesh(spokeGeo, rimMat, totalSpokes);
  let spIdx = 0;
  for (let i = 0; i < spokeCount; i++) {
    const baseAngle = (i / spokeCount) * Math.PI * 2 + (rimStyle === 'turbine' ? 0.28 : 0);
    if (isSplitSpoke) {
      for (const sgn of [-1, 1]) {
        const a = baseAngle + sgn * 0.12;
        _wheelDummy.position.set(faceX, Math.cos(a) * rimRadius * 0.5, Math.sin(a) * rimRadius * 0.5);
        _wheelDummy.rotation.set(-(a + sgn * 0.16), 0, 0);
        _wheelDummy.scale.set(1, 1, 1);
        _wheelDummy.updateMatrix();
        spokesMesh.setMatrixAt(spIdx++, _wheelDummy.matrix);
      }
    } else {
      _wheelDummy.position.set(faceX, Math.cos(baseAngle) * rimRadius * 0.5, Math.sin(baseAngle) * rimRadius * 0.5);
      _wheelDummy.rotation.set(-(baseAngle + (rimStyle === 'turbine' ? 0.3 : 0)), 0, 0);
      _wheelDummy.scale.set(1, 1, 1);
      _wheelDummy.updateMatrix();
      spokesMesh.setMatrixAt(spIdx++, _wheelDummy.matrix);
    }
  }
  spokesMesh.instanceMatrix.needsUpdate = true;
  spin.add(spokesMesh);

  const hubGeo = new THREE.CylinderGeometry(0.088, 0.092, width * 0.28, 14);
  hubGeo.rotateZ(Math.PI / 2);
  const hub = new THREE.Mesh(hubGeo, rimMat);
  hub.position.x = outerFaceSign * width * 0.38;
  spin.add(hub);
  disposables.push(hubGeo);

  const capGeo = new THREE.CylinderGeometry(0.042, 0.042, 0.03, 12);
  capGeo.rotateZ(Math.PI / 2);
  const cap = new THREE.Mesh(capGeo, caliperMat);
  cap.position.x = outerFaceSign * width * 0.51;
  spin.add(cap);
  disposables.push(capGeo);

  // 5 lug nuts batched into 1 InstancedMesh (saves 16 draw calls/car!)
  const lugGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.024, 6);
  lugGeo.rotateZ(Math.PI / 2);
  disposables.push(lugGeo);
  const lugFaceX = outerFaceSign * width * 0.5;
  const lugsMesh = new THREE.InstancedMesh(lugGeo, discMat, 5);
  for (let l = 0; l < 5; l++) {
    const a = (l / 5) * Math.PI * 2;
    _wheelDummy.position.set(lugFaceX, Math.cos(a) * 0.068, Math.sin(a) * 0.068);
    _wheelDummy.rotation.set(0, 0, 0);
    _wheelDummy.scale.set(1, 1, 1);
    _wheelDummy.updateMatrix();
    lugsMesh.setMatrixAt(l, _wheelDummy.matrix);
  }
  lugsMesh.instanceMatrix.needsUpdate = true;
  spin.add(lugsMesh);

  // Visible cross-drilled carbon-steel brake rotor + painted performance caliper sitting right behind spokes
  const discGeo = new THREE.CylinderGeometry(radius * 0.54, radius * 0.54, 0.032, 22);
  discGeo.rotateZ(Math.PI / 2);
  const disc = new THREE.Mesh(discGeo, discMat);
  disc.position.x = outerFaceSign * width * 0.24;
  spin.add(disc);
  disposables.push(discGeo);

  const slotRingGeo = new THREE.TorusGeometry(radius * 0.42, 0.012, 6, 20);
  slotRingGeo.rotateY(Math.PI / 2);
  const slotRing = new THREE.Mesh(slotRingGeo, tireMat);
  slotRing.position.x = outerFaceSign * width * 0.26;
  spin.add(slotRing);
  disposables.push(slotRingGeo);

  const calGeo = new THREE.BoxGeometry(0.095, 0.22, 0.14);
  const caliper = new THREE.Mesh(calGeo, caliperMat);
  caliper.position.set(outerFaceSign * width * 0.26, 0.06, 0.15);
  pivot.add(caliper);
  disposables.push(calGeo);

  const strutGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.44, 6);
  strutGeo.rotateZ(isLeft ? -Math.PI / 3 : Math.PI / 3);
  const strut = new THREE.Mesh(strutGeo, discMat);
  strut.position.set(isLeft ? 0.2 : -0.2, 0.15, 0);
  pivot.add(strut);
  disposables.push(strutGeo);

  return { pivot, spin };
}

function buildSpoiler(
  style: SpoilerStyle,
  accentMat: THREE.Material,
  bodyMat: THREE.Material,
  chassisGroup: THREE.Group,
  disposables: { dispose: () => void }[],
): THREE.Group | null {
  if (style === 'none') return null;

  if (style === 'ducktail') {
    const lipPivot = new THREE.Group();
    lipPivot.position.set(0, 0.80, 2.22);
    const lipGeo = new THREE.BoxGeometry(1.76, 0.14, 0.24);
    const lip = new THREE.Mesh(lipGeo, bodyMat);
    lip.rotation.x = -0.35;
    lipPivot.add(lip);
    chassisGroup.add(lipPivot);
    disposables.push(lipGeo);
    return lipPivot;
  }

  const wingWidth = style === 'swan_neck' ? 2.08 : 1.94;
  const wingY = style === 'swan_neck' ? 1.18 : 1.04;

  // Fixed struts mounted to rear deck on chassisGroup
  const strutGeo = new THREE.BoxGeometry(0.045, wingY - 0.68, 0.16);
  const strutL = new THREE.Mesh(strutGeo, accentMat);
  strutL.position.set(-0.48, (wingY + 0.68) / 2, 2.14);
  const strutR = new THREE.Mesh(strutGeo, accentMat);
  strutR.position.set(0.48, (wingY + 0.68) / 2, 2.14);
  chassisGroup.add(strutL, strutR);

  // Active wing blade & endplates pivot around their own hinge (0, wingY, 2.18) so braking airbrake lifts cleanly!
  const wingPivot = new THREE.Group();
  wingPivot.position.set(0, wingY, 2.18);
  // Sculpted cambered airfoil wing blade instead of a flat slab
  const wingShape = new THREE.Shape();
  wingShape.moveTo(-0.18, 0.0);
  wingShape.quadraticCurveTo(0.0, 0.048, 0.18, -0.028);
  wingShape.quadraticCurveTo(0.0, -0.008, -0.18, 0.0);
  const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
    depth: wingWidth,
    curveSegments: 6,
    bevelEnabled: true,
    bevelSegments: 2,
    bevelSize: 0.008,
    bevelThickness: 0.008,
  });
  wingGeo.rotateY(-Math.PI / 2);
  wingGeo.translate(wingWidth / 2, 0, 0);
  wingGeo.computeVertexNormals();
  const wing = new THREE.Mesh(wingGeo, accentMat);
  wing.rotation.x = -0.12;
  wingPivot.add(wing);

  const plateShape = new THREE.Shape();
  plateShape.moveTo(-0.18, -0.12);
  plateShape.lineTo(0.20, -0.08);
  plateShape.lineTo(0.24, 0.10);
  plateShape.quadraticCurveTo(0.0, 0.14, -0.20, 0.06);
  plateShape.closePath();
  const plateGeo = new THREE.ExtrudeGeometry(plateShape, {
    depth: 0.026,
    bevelEnabled: true,
    bevelSegments: 1,
    bevelSize: 0.006,
    bevelThickness: 0.006,
  });
  plateGeo.rotateY(-Math.PI / 2);
  const leftPlate = new THREE.Mesh(plateGeo, bodyMat);
  leftPlate.position.set(-wingWidth / 2 + 0.013, -0.01, 0);
  const rightPlate = new THREE.Mesh(plateGeo, bodyMat);
  rightPlate.position.set(wingWidth / 2 + 0.013, -0.01, 0);
  wingPivot.add(leftPlate, rightPlate);

  chassisGroup.add(wingPivot);
  disposables.push(wingGeo, plateGeo, strutGeo);
  return wingPivot;
}

export function buildHypercarModel(
  spec: VehicleSpec,
  custom: VehicleCustomization,
  isSoftwareGl: boolean,
  equippedAccessories: readonly EquippedAccessoryId[] = [],
): CarModelHandles {
  if (spec.vehicleType === 'motorcycle' || spec.id === 'motohyper') {
    return buildMotohyperModel(spec, custom, isSoftwareGl, equippedAccessories);
  }
  if (spec.vehicleType === 'human' || spec.id === 'super_human') {
    return buildSuperHumanModel(spec, custom);
  }
  if (spec.vehicleType === 'speedster' || spec.id === 'the_flash') {
    return buildTheFlashModel(spec, custom, isSoftwareGl);
  }
  if (spec.vehicleType === 'lightning' || spec.id === 'sam_set') {
    return buildSamSetModel(spec, custom);
  }
  if (spec.vehicleType === 'helicopter' || spec.id === 'helicopter') {
    return buildHelicopterModel(spec, custom, isSoftwareGl);
  }
  if (spec.vehicleType === 'aircraft' || spec.id === 'nasa_x43') {
    return buildAircraftModel(spec, custom, isSoftwareGl);
  }
  if (spec.id === 'ssc_thrust') {
    return buildSscThrustModel(spec, custom, isSoftwareGl);
  }
  const disposables: { dispose: () => void }[] = [];
  const root = new THREE.Group();
  const attitudeGroup = new THREE.Group();
  root.add(attitudeGroup);
  const chassisGroup = new THREE.Group();
  const rideOffsetM = Math.max(-0.028, Math.min(0.028, (custom.rideHeightMm ?? 0) * 0.001));
  chassisGroup.position.y = rideOffsetM;
  attitudeGroup.add(chassisGroup);

  const bodyMat = createBodyMaterial(custom.bodyColor, custom.paintFinish);
  const baseBodyColor = new THREE.Color(custom.bodyColor);

  const carbonMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(custom.secondaryColor),
    roughness: 0.42,
    metalness: 0.38,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x090d16,
    roughness: 0.06,
    metalness: 0.25,
    transparent: true,
    opacity: Math.min(0.90, Math.max(0.46, custom.windowTint + 0.2)),
    depthWrite: false,
  });
  const interiorMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(custom.interiorColor),
    roughness: 0.78,
    metalness: 0.05,
  });
  const defaultHeadlightHex =
    spec.id === 'hyperdriver_x14' ? 0x00f0ff : spec.id === 'electric_hyper' ? 0x7dd3fc : 0xe0f2fe;
  const headlightColor = custom.headlightTint
    ? new THREE.Color(custom.headlightTint)
    : new THREE.Color(defaultHeadlightHex);
  const headlightMat = new THREE.MeshStandardMaterial({
    color: headlightColor,
    emissive: headlightColor,
    emissiveIntensity: spec.id === 'hyperdriver_x14' ? 3.2 : 2.5,
    roughness: 0.1,
  });
  const brakeLightMat = new THREE.MeshStandardMaterial({
    color: 0xff2a2a,
    emissive: 0xef4444,
    emissiveIntensity: 1.8,
    roughness: 0.2,
  });
  const hasTiExhaust = equippedAccessories.includes('titanium_exhaust');
  const effExhaustFinish = hasTiExhaust ? 'titanium' : (custom.exhaustFinish ?? 'chrome');
  const exhaustColorHex =
    effExhaustFinish === 'titanium'
      ? 0x6366f1
      : effExhaustFinish === 'gold'
        ? 0xf59e0b
        : effExhaustFinish === 'carbon'
          ? 0x18181b
          : 0xd4d4d8;
  const exhaustMat = new THREE.MeshStandardMaterial({
    color: exhaustColorHex,
    metalness: effExhaustFinish === 'carbon' ? 0.35 : 0.94,
    roughness: effExhaustFinish === 'carbon' ? 0.45 : 0.18,
  });
  const flameMat = new THREE.MeshBasicMaterial({
    color: spec.id === 'hyperdriver_x14' ? 0x00f0ff : 0x38bdf8,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  disposables.push(
    bodyMat,
    carbonMat,
    glassMat,
    interiorMat,
    headlightMat,
    brakeLightMat,
    exhaustMat,
    flameMat,
  );

  // 1. Lower Sculpted Widebody Shell
  const lowerBodyGeo = buildLowerBodyGeometry(spec.id);
  const lowerBodyMesh = new THREE.Mesh(lowerBodyGeo, bodyMat);
  lowerBodyMesh.castShadow = true;
  lowerBodyMesh.receiveShadow = true;
  chassisGroup.add(lowerBodyMesh);
  disposables.push(lowerBodyGeo);

  // Sculpted Wheel Arch Fender Flares
  const archGeo = new THREE.TorusGeometry(spec.wheelRadius + 0.022, 0.028, 8, 18, Math.PI);
  archGeo.rotateY(Math.PI / 2);
  const archY = spec.wheelRadius - 0.04;
  const archCoords = [
    [-0.93, archY, -spec.wheelBase * 0.5],
    [0.93, archY, -spec.wheelBase * 0.5],
    [-0.95, archY + 0.02, spec.wheelBase * 0.5],
    [0.95, archY + 0.02, spec.wheelBase * 0.5],
  ];
  for (const [ax, ay, az] of archCoords) {
    const arch = new THREE.Mesh(archGeo, bodyMat);
    arch.position.set(ax, ay, az);
    chassisGroup.add(arch);
  }
  disposables.push(archGeo);

  // 2. Tapered Glass Canopy + Roof Cap + Pillars (hidden cleanly in first-person cockpit mode!)
  const cockpitHiddenObjects: THREE.Object3D[] = [];
  const canopyGeo = buildCabinCanopyGeometry(spec.id);
  const canopyMesh = new THREE.Mesh(canopyGeo, glassMat);
  canopyMesh.renderOrder = 3;
  chassisGroup.add(canopyMesh);
  cockpitHiddenObjects.push(canopyMesh);
  disposables.push(canopyGeo);

  const roofGeo = new THREE.BoxGeometry(1.18, 0.055, 1.05);
  const roofMesh = new THREE.Mesh(roofGeo, bodyMat);
  roofMesh.position.set(0, spec.id === 'track_aero' ? 1.01 : 1.07, 0.08);
  const scoopGeo = new THREE.BoxGeometry(0.32, 0.09, 0.56);
  const scoop = new THREE.Mesh(scoopGeo, carbonMat);
  scoop.position.set(0, spec.id === 'track_aero' ? 1.06 : 1.12, 0.35);
  const roofVortexGeo = new THREE.BoxGeometry(0.032, 0.045, 0.85);
  const roofStrakeL = new THREE.Mesh(roofVortexGeo, carbonMat);
  roofStrakeL.position.set(-0.46, 1.09, 0.14);
  const roofStrakeR = new THREE.Mesh(roofVortexGeo, carbonMat);
  roofStrakeR.position.set(0.46, 1.09, 0.14);

  const dorsalGeo = new THREE.BoxGeometry(
    0.038,
    spec.id === 'track_aero' || spec.id === 'experimental_x' ? 0.18 : 0.09,
    0.82,
  );
  const dorsal = new THREE.Mesh(dorsalGeo, carbonMat);
  dorsal.position.set(0, 1.11, 0.98);
  dorsal.rotation.x = -0.18;

  // Matte dark Alcantara interior trim material for pillars, header & binnacle (no harsh metallic glare)
  const cockpitTrimMat = new THREE.MeshStandardMaterial({
    color: 0x10131a,
    roughness: 0.86,
    metalness: 0.06,
  });
  const accentTrimMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(custom.caliperColor),
    roughness: 0.35,
    metalness: 0.35,
  });
  disposables.push(cockpitTrimMat, accentTrimMat);

  // Precision-aligned A-pillars connecting dash cowl corners (-0.68,0.74,-0.88) cleanly to headerBar (-0.58,1.15,-0.42)
  const makeStrut = (
    p1: THREE.Vector3,
    p2: THREE.Vector3,
    thickX: number,
    thickY: number,
    mat: THREE.Material,
  ) => {
    const len = p1.distanceTo(p2);
    const geo = new THREE.BoxGeometry(thickX, thickY, len);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(p1).add(p2).multiplyScalar(0.5);
    mesh.lookAt(p2);
    disposables.push(geo);
    return mesh;
  };
  const aPillarL = makeStrut(
    new THREE.Vector3(-0.68, 0.75, -0.84),
    new THREE.Vector3(-0.58, 1.15, -0.42),
    0.036,
    0.038,
    cockpitTrimMat,
  );
  const aPillarR = makeStrut(
    new THREE.Vector3(0.68, 0.75, -0.84),
    new THREE.Vector3(0.58, 1.15, -0.42),
    0.036,
    0.038,
    cockpitTrimMat,
  );
  const headerBarGeo = new THREE.BoxGeometry(1.16, 0.032, 0.06);
  const headerBar = new THREE.Mesh(headerBarGeo, cockpitTrimMat);
  headerBar.position.set(0, 1.15, -0.42);

  // Sleek Supercar Interior Windshield Rearview Mirror
  const rvStemGeo = new THREE.BoxGeometry(0.014, 0.036, 0.018);
  const rvStem = new THREE.Mesh(rvStemGeo, cockpitTrimMat);
  rvStem.position.set(0.0, 1.125, -0.43);
  const rvHousingGeo = new THREE.BoxGeometry(0.135, 0.034, 0.018);
  const rvHousing = new THREE.Mesh(rvHousingGeo, cockpitTrimMat);
  rvHousing.position.set(0.0, 1.102, -0.44);
  rvHousing.rotation.y = -0.14;
  const rvGlassGeo = new THREE.PlaneGeometry(0.124, 0.026);
  const mirrorGlassMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    metalness: 0.92,
    roughness: 0.08,
    envMapIntensity: 1.3,
  });
  const rvGlass = new THREE.Mesh(rvGlassGeo, mirrorGlassMat);
  rvGlass.position.set(0.0, 1.102, -0.43);
  rvGlass.rotation.y = -0.14;

  const bPillarGeo = new THREE.BoxGeometry(0.045, 0.42, 0.075);
  const bPillarL = new THREE.Mesh(bPillarGeo, carbonMat);
  bPillarL.position.set(-0.65, 0.84, 0.34);
  const bPillarR = new THREE.Mesh(bPillarGeo, carbonMat);
  bPillarR.position.set(0.65, 0.84, 0.34);
  chassisGroup.add(
    roofMesh,
    scoop,
    roofStrakeL,
    roofStrakeR,
    dorsal,
    aPillarL,
    aPillarR,
    headerBar,
    rvStem,
    rvHousing,
    rvGlass,
    bPillarL,
    bPillarR,
  );
  cockpitHiddenObjects.push(
    roofMesh,
    scoop,
    roofStrakeL,
    roofStrakeR,
    dorsal,
    bPillarL,
    bPillarR,
  );
  disposables.push(
    roofGeo,
    scoopGeo,
    roofVortexGeo,
    dorsalGeo,
    headerBarGeo,
    rvStemGeo,
    rvHousingGeo,
    rvGlassGeo,
    mirrorGlassMat,
    bPillarGeo,
  );

  // 3. Undertray, Carbon Splitter, Endplates, Diffuser & Style-Specific Aero Kit
  const undertrayGeo = new THREE.BoxGeometry(1.94, 0.08, 4.58);
  const undertray = new THREE.Mesh(undertrayGeo, carbonMat);
  undertray.position.set(0, 0.2, 0);
  chassisGroup.add(undertray);

  const splitterLen = spec.id === 'experimental_x' || spec.id === 'track_aero' ? 0.64 : 0.48;
  const splitterGeo = new THREE.BoxGeometry(2.08, 0.05, splitterLen);
  const splitter = new THREE.Mesh(splitterGeo, carbonMat);
  splitter.position.set(0, 0.19, -2.32);
  chassisGroup.add(splitter);

  const endplateGeo = new THREE.BoxGeometry(0.04, 0.15, 0.40);
  const endplateL = new THREE.Mesh(endplateGeo, bodyMat);
  endplateL.position.set(-1.03, 0.26, -2.26);
  const endplateR = new THREE.Mesh(endplateGeo, bodyMat);
  endplateR.position.set(1.03, 0.26, -2.26);
  chassisGroup.add(endplateL, endplateR);

  const spStrutGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.14, 6);
  for (const sx of [-0.42, 0.42]) {
    const strut = new THREE.Mesh(spStrutGeo, exhaustMat);
    strut.position.set(sx, 0.26, -2.42);
    strut.rotation.x = 0.2;
    chassisGroup.add(strut);
  }

  const noseBadgeGeo = new THREE.BoxGeometry(0.11, 0.018, 0.14);
  const noseBadge = new THREE.Mesh(noseBadgeGeo, exhaustMat);
  noseBadge.position.set(0, 0.43, -2.22);
  noseBadge.rotation.x = 0.22;
  chassisGroup.add(noseBadge);

  const diffuserGeo = new THREE.BoxGeometry(1.94, 0.18, 0.40);
  const diffuser = new THREE.Mesh(diffuserGeo, carbonMat);
  diffuser.position.set(0, 0.27, 2.28);
  chassisGroup.add(diffuser);

  const finGeo = new THREE.BoxGeometry(0.04, 0.24, 0.36);
  for (const fx of [-0.72, -0.45, -0.18, 0.18, 0.45, 0.72]) {
    const fin = new THREE.Mesh(finGeo, carbonMat);
    fin.position.set(fx, 0.25, 2.34);
    chassisGroup.add(fin);
  }
  disposables.push(undertrayGeo, splitterGeo, endplateGeo, spStrutGeo, noseBadgeGeo, diffuserGeo, finGeo);

  // Model-Specific Aero Accents + Exclusive HYPERDRIVER X-14 Sculpted Package
  let x14DoorPivotL: THREE.Group | null = null;
  let x14DoorPivotR: THREE.Group | null = null;
  let x14CyanStripMat: THREE.MeshStandardMaterial | null = null;
  let x14DoorProgress = 0;

  if (spec.id === 'hyperdriver_x14') {
    x14CyanStripMat = new THREE.MeshStandardMaterial({
      color: 0x00f0ff,
      emissive: 0x00f0ff,
      emissiveIntensity: 2.6,
      roughness: 0.12,
      metalness: 0.2,
    });
    const x14CarbonMat = new THREE.MeshStandardMaterial({
      color: 0x080b12,
      roughness: 0.28,
      metalness: 0.72,
    });
    const decalTex = createHyperdriverDecalTexture('HYPERDRIVER X-14');
    const decalMat = new THREE.MeshStandardMaterial({
      map: decalTex,
      roughness: 0.22,
      metalness: 0.45,
      emissive: 0x004855,
      emissiveIntensity: 0.35,
    });
    disposables.push(x14CyanStripMat, x14CarbonMat, decalTex, decalMat);

    // Sculpted Nose Splitter Lip & Cyan Edge Blades
    const frontAeroBladeGeo = new THREE.BoxGeometry(2.14, 0.025, 0.10);
    const frontAeroBlade = new THREE.Mesh(frontAeroBladeGeo, x14CyanStripMat);
    frontAeroBlade.position.set(0, 0.19, -2.62);
    chassisGroup.add(frontAeroBlade);

    // Side Splitter Skirts + Glowing Electric Cyan Strips
    const sideCyanGeo = new THREE.BoxGeometry(0.032, 0.028, 2.55);
    const sideCyanL = new THREE.Mesh(sideCyanGeo, x14CyanStripMat);
    sideCyanL.position.set(-1.05, 0.22, 0.02);
    const sideCyanR = new THREE.Mesh(sideCyanGeo, x14CyanStripMat);
    sideCyanR.position.set(1.05, 0.22, 0.02);
    chassisGroup.add(sideCyanL, sideCyanR);

    // Shoulder Ridge Cyan Light Blades
    const shoulderCyanGeo = new THREE.BoxGeometry(0.025, 0.022, 1.48);
    const shCyanL = new THREE.Mesh(shoulderCyanGeo, x14CyanStripMat);
    shCyanL.position.set(-0.98, 0.56, 0.64);
    shCyanL.rotation.x = -0.05;
    const shCyanR = new THREE.Mesh(shoulderCyanGeo, x14CyanStripMat);
    shCyanR.position.set(0.98, 0.56, 0.64);
    shCyanR.rotation.x = -0.05;
    chassisGroup.add(shCyanL, shCyanR);

    // Hood Dual Sculpted Nostrils + Cyan Vent Ribs
    const hoodSpineGeo = new THREE.BoxGeometry(0.04, 0.02, 1.05);
    const hoodSpine = new THREE.Mesh(hoodSpineGeo, x14CyanStripMat);
    hoodSpine.position.set(0, 0.51, -1.72);
    hoodSpine.rotation.x = 0.16;
    const decalHoodGeo = new THREE.PlaneGeometry(0.76, 0.145);
    const decalHood = new THREE.Mesh(decalHoodGeo, decalMat);
    decalHood.position.set(0, 0.445, -2.14);
    decalHood.rotation.x = -Math.PI / 2 + 0.22;
    chassisGroup.add(hoodSpine, decalHood);

    // Dual Side Aero Fins & Widebody Intake Shrouds
    const intakeBladeGeo = new THREE.BoxGeometry(0.14, 0.34, 0.92);
    const intakeBladeL = new THREE.Mesh(intakeBladeGeo, x14CarbonMat);
    intakeBladeL.position.set(-1.04, 0.48, 0.64);
    const intakeBladeR = new THREE.Mesh(intakeBladeGeo, x14CarbonMat);
    intakeBladeR.position.set(1.04, 0.48, 0.64);
    const rearSpineCyanGeo = new THREE.BoxGeometry(0.032, 0.026, 0.95);
    const rearSpineCyan = new THREE.Mesh(rearSpineCyanGeo, x14CyanStripMat);
    rearSpineCyan.position.set(0, 0.86, 1.42);
    rearSpineCyan.rotation.x = -0.14;
    chassisGroup.add(intakeBladeL, intakeBladeR, rearSpineCyan);

    // Side Quarter Decal Badges ("HYPERDRIVER X-14")
    const sideDecalGeo = new THREE.PlaneGeometry(0.72, 0.135);
    const sideDecalL = new THREE.Mesh(sideDecalGeo, decalMat);
    sideDecalL.position.set(-1.03, 0.44, 1.25);
    sideDecalL.rotation.y = -Math.PI / 2;
    const sideDecalR = new THREE.Mesh(sideDecalGeo, decalMat);
    sideDecalR.position.set(1.03, 0.44, 1.25);
    sideDecalR.rotation.y = Math.PI / 2;
    chassisGroup.add(sideDecalL, sideDecalR);

    // Articulated Butterfly Doors (hinged at A-pillar shoulder [-0.88, 0.72, -0.78])
    x14DoorPivotL = new THREE.Group();
    x14DoorPivotL.position.set(-0.88, 0.72, -0.78);
    x14DoorPivotR = new THREE.Group();
    x14DoorPivotR.position.set(0.88, 0.72, -0.78);

    const doorShellGeo = new THREE.BoxGeometry(0.12, 0.34, 1.16);
    const doorLedGeo = new THREE.BoxGeometry(0.025, 0.02, 1.04);
    const doorWingGeo = new THREE.BoxGeometry(0.16, 0.03, 0.68);

    const doorShellL = new THREE.Mesh(doorShellGeo, bodyMat);
    doorShellL.position.set(-0.08, -0.22, 0.58);
    const doorLedL = new THREE.Mesh(doorLedGeo, x14CyanStripMat);
    doorLedL.position.set(-0.145, -0.14, 0.58);
    const doorWingL = new THREE.Mesh(doorWingGeo, x14CarbonMat);
    doorWingL.position.set(-0.10, -0.36, 0.62);
    x14DoorPivotL.add(doorShellL, doorLedL, doorWingL);

    const doorShellR = new THREE.Mesh(doorShellGeo, bodyMat);
    doorShellR.position.set(0.08, -0.22, 0.58);
    const doorLedR = new THREE.Mesh(doorLedGeo, x14CyanStripMat);
    doorLedR.position.set(0.145, -0.14, 0.58);
    const doorWingR = new THREE.Mesh(doorWingGeo, x14CarbonMat);
    doorWingR.position.set(0.10, -0.36, 0.62);
    x14DoorPivotR.add(doorShellR, doorLedR, doorWingR);

    chassisGroup.add(x14DoorPivotL, x14DoorPivotR);
    cockpitHiddenObjects.push(x14DoorPivotL, x14DoorPivotR);

    disposables.push(
      frontAeroBladeGeo,
      sideCyanGeo,
      shoulderCyanGeo,
      hoodSpineGeo,
      decalHoodGeo,
      intakeBladeGeo,
      rearSpineCyanGeo,
      sideDecalGeo,
      doorShellGeo,
      doorLedGeo,
      doorWingGeo,
    );
  } else if (spec.id === 'experimental_x') {
    const podGeo = new THREE.BoxGeometry(0.24, 0.22, 1.55);
    const podL = new THREE.Mesh(podGeo, carbonMat);
    podL.position.set(-1.02, 0.42, 0.15);
    const podR = new THREE.Mesh(podGeo, carbonMat);
    podR.position.set(1.02, 0.42, 0.15);
    const noseSpearGeo = new THREE.BoxGeometry(0.46, 0.10, 0.44);
    const noseSpear = new THREE.Mesh(noseSpearGeo, bodyMat);
    noseSpear.position.set(0, 0.30, -2.56);
    chassisGroup.add(podL, podR, noseSpear);
    disposables.push(podGeo, noseSpearGeo);
  } else if (spec.id === 'luxury_gt') {
    // Signature C-pillar trim ring + horseshoe grille arch
    const trimGeo = new THREE.TorusGeometry(0.44, 0.035, 8, 18, Math.PI);
    trimGeo.rotateY(Math.PI / 2);
    const trimL = new THREE.Mesh(trimGeo, exhaustMat);
    trimL.position.set(-0.92, 0.70, 0.42);
    const trimR = new THREE.Mesh(trimGeo, exhaustMat);
    trimR.position.set(0.92, 0.70, 0.42);
    const hsGeo = new THREE.TorusGeometry(0.24, 0.032, 8, 16, Math.PI);
    const hs = new THREE.Mesh(hsGeo, exhaustMat);
    hs.position.set(0, 0.28, -2.42);
    chassisGroup.add(trimL, trimR, hs);
    disposables.push(trimGeo, hsGeo);
  }

  // 4. Side Intake Scoops, Rocker Sills, Canards, Grilles & Hood Vent
  const sideIntakeGeo = new THREE.BoxGeometry(0.10, 0.26, 0.78);
  const intakeL = new THREE.Mesh(sideIntakeGeo, carbonMat);
  intakeL.position.set(-0.96, 0.48, 0.48);
  const intakeR = new THREE.Mesh(sideIntakeGeo, carbonMat);
  intakeR.position.set(0.96, 0.48, 0.48);
  chassisGroup.add(intakeL, intakeR);

  const sillGeo = new THREE.BoxGeometry(0.11, 0.04, 1.95);
  const sillL = new THREE.Mesh(sillGeo, carbonMat);
  sillL.position.set(-0.98, 0.21, 0);
  const sillR = new THREE.Mesh(sillGeo, carbonMat);
  sillR.position.set(0.98, 0.21, 0);
  const gillGeo = new THREE.BoxGeometry(0.06, 0.025, 0.28);
  for (let g = 0; g < 3; g++) {
    const gillL = new THREE.Mesh(gillGeo, carbonMat);
    gillL.position.set(-0.94, 0.62 - g * 0.055, 1.48);
    const gillR = new THREE.Mesh(gillGeo, carbonMat);
    gillR.position.set(0.94, 0.62 - g * 0.055, 1.48);
    chassisGroup.add(gillL, gillR);
  }
  chassisGroup.add(sillL, sillR);

  const skirtBladeGeo = new THREE.BoxGeometry(0.14, 0.15, 0.34);
  const skirtL = new THREE.Mesh(skirtBladeGeo, carbonMat);
  skirtL.position.set(-0.98, 0.25, 0.88);
  const skirtR = new THREE.Mesh(skirtBladeGeo, carbonMat);
  skirtR.position.set(0.98, 0.25, 0.88);
  chassisGroup.add(skirtL, skirtR);

  const canardGeo = new THREE.BoxGeometry(0.16, 0.03, 0.28);
  const canardL = new THREE.Mesh(canardGeo, carbonMat);
  canardL.position.set(-0.97, 0.32, -2.14);
  canardL.rotation.z = 0.25;
  const canardR = new THREE.Mesh(canardGeo, carbonMat);
  canardR.position.set(0.97, 0.32, -2.14);
  canardR.rotation.z = -0.25;
  const grilleGeo = new THREE.BoxGeometry(1.18, 0.16, 0.14);
  const grille = new THREE.Mesh(grilleGeo, interiorMat);
  grille.position.set(0, 0.29, -2.33);
  const rearGrilleGeo = new THREE.BoxGeometry(1.56, 0.18, 0.08);
  const rearGrille = new THREE.Mesh(rearGrilleGeo, interiorMat);
  rearGrille.position.set(0, 0.45, 2.34);
  chassisGroup.add(canardL, canardR, grille, rearGrille);

  // Sculpted Wheel-Arch Louvers, Aero Side Strakes & Multi-Fin Rear Diffuser
  const archLouverGeo = new THREE.BoxGeometry(0.18, 0.02, 0.06);
  const rearFinGeo = new THREE.BoxGeometry(0.032, 0.14, 0.34);
  const sideStrakeGeo = new THREE.BoxGeometry(0.04, 0.09, 1.52);
  for (let lv = 0; lv < 3; lv++) {
    const fLouvL = new THREE.Mesh(archLouverGeo, carbonMat);
    fLouvL.position.set(-0.80, 0.61, -1.62 + lv * 0.10);
    fLouvL.rotation.x = -0.22;
    const fLouvR = new THREE.Mesh(archLouverGeo, carbonMat);
    fLouvR.position.set(0.80, 0.61, -1.62 + lv * 0.10);
    fLouvR.rotation.x = -0.22;
    chassisGroup.add(fLouvL, fLouvR);
  }
  const strakeSideL = new THREE.Mesh(sideStrakeGeo, accentTrimMat);
  strakeSideL.position.set(-1.02, 0.24, 0.05);
  const strakeSideR = new THREE.Mesh(sideStrakeGeo, accentTrimMat);
  strakeSideR.position.set(1.02, 0.24, 0.05);
  chassisGroup.add(strakeSideL, strakeSideR);
  for (const fx of [-0.56, -0.30, 0, 0.30, 0.56]) {
    const dFin = new THREE.Mesh(rearFinGeo, carbonMat);
    dFin.position.set(fx, 0.18, 2.30);
    chassisGroup.add(dFin);
  }
  disposables.push(archLouverGeo, rearFinGeo, sideStrakeGeo);

  // Hood NACA vents & sculpted hood strakes (cleanly visible in first-person view!)
  const hoodVentGeo = new THREE.BoxGeometry(0.84, 0.035, 0.48);
  const hoodVent = new THREE.Mesh(hoodVentGeo, carbonMat);
  hoodVent.position.set(0, 0.565, -1.48);
  hoodVent.rotation.x = 0.14;
  const hoodStrakeGeo = new THREE.BoxGeometry(0.055, 0.03, 1.05);
  const strakeL = new THREE.Mesh(hoodStrakeGeo, bodyMat);
  strakeL.position.set(-0.48, 0.53, -1.55);
  strakeL.rotation.x = 0.16;
  const strakeR = new THREE.Mesh(hoodStrakeGeo, bodyMat);
  strakeR.position.set(0.48, 0.53, -1.55);
  strakeR.rotation.x = 0.16;
  chassisGroup.add(hoodVent, strakeL, strakeR);

  // Expanded Customization: Dual Racing Stripes & Neon Underglow Kit
  if (custom.stripeEnabled) {
    const stripeMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(custom.stripeColor ?? custom.secondaryColor),
      roughness: 0.22,
      metalness: 0.35,
    });
    const hoodStripeGeo = new THREE.BoxGeometry(0.14, 0.014, 1.25);
    const roofStripeGeo = new THREE.BoxGeometry(0.14, 0.014, 1.02);
    const deckStripeGeo = new THREE.BoxGeometry(0.14, 0.014, 1.05);
    for (const sx of [-0.14, 0.14]) {
      const hs = new THREE.Mesh(hoodStripeGeo, stripeMat);
      hs.position.set(sx, 0.565, -1.55);
      hs.rotation.x = 0.16;
      const rs = new THREE.Mesh(roofStripeGeo, stripeMat);
      rs.position.set(sx, spec.id === 'track_aero' ? 1.045 : 1.105, 0.08);
      const ds = new THREE.Mesh(deckStripeGeo, stripeMat);
      ds.position.set(sx, 0.78, 1.55);
      ds.rotation.x = -0.06;
      chassisGroup.add(hs, rs, ds);
    }
    disposables.push(stripeMat, hoodStripeGeo, roofStripeGeo, deckStripeGeo);
  }

  if (custom.underglowEnabled) {
    const ugColor = new THREE.Color(custom.underglowColor ?? '#00f0ff');
    const ugMat = new THREE.MeshBasicMaterial({
      color: ugColor,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ugSideGeo = new THREE.BoxGeometry(0.05, 0.025, 2.75);
    const ugL = new THREE.Mesh(ugSideGeo, ugMat);
    ugL.position.set(-0.96, 0.16, 0);
    const ugR = new THREE.Mesh(ugSideGeo, ugMat);
    ugR.position.set(0.96, 0.16, 0);
    const ugEndGeo = new THREE.BoxGeometry(1.75, 0.025, 0.05);
    const ugF = new THREE.Mesh(ugEndGeo, ugMat);
    ugF.position.set(0, 0.16, -2.25);
    const ugB = new THREE.Mesh(ugEndGeo, ugMat);
    ugB.position.set(0, 0.16, 2.25);
    const ugGlowGeo = new THREE.PlaneGeometry(2.8, 5.4);
    ugGlowGeo.rotateX(-Math.PI / 2);
    const ugPoolMat = new THREE.MeshBasicMaterial({
      color: ugColor,
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ugFloor = new THREE.Mesh(ugGlowGeo, ugPoolMat);
    ugFloor.position.set(0, 0.032, 0);
    chassisGroup.add(ugL, ugR, ugF, ugB);
    root.add(ugFloor);
    disposables.push(ugMat, ugPoolMat, ugSideGeo, ugEndGeo, ugGlowGeo);
  }

  // Functional Shop Accessories (physically rendered on car chassis)
  if (equippedAccessories.includes('aero_splitter')) {
    const raceLipGeo = new THREE.BoxGeometry(2.24, 0.04, 0.34);
    const raceLip = new THREE.Mesh(raceLipGeo, carbonMat);
    raceLip.position.set(0, 0.165, -2.48);
    const diveGeo = new THREE.BoxGeometry(0.22, 0.03, 0.36);
    const diveL = new THREE.Mesh(diveGeo, carbonMat);
    diveL.position.set(-1.05, 0.41, -2.08);
    diveL.rotation.z = 0.28;
    const diveR = new THREE.Mesh(diveGeo, carbonMat);
    diveR.position.set(1.05, 0.41, -2.08);
    diveR.rotation.z = -0.28;
    chassisGroup.add(raceLip, diveL, diveR);
    disposables.push(raceLipGeo, diveGeo);
  }
  if (equippedAccessories.includes('carbon_hood')) {
    const forgedHoodMat = new THREE.MeshStandardMaterial({
      color: 0x111318,
      roughness: 0.28,
      metalness: 0.65,
    });
    const hoodPanelGeo = new THREE.BoxGeometry(1.18, 0.025, 1.12);
    const hoodPanel = new THREE.Mesh(hoodPanelGeo, forgedHoodMat);
    hoodPanel.position.set(0, 0.562, -1.56);
    hoodPanel.rotation.x = 0.16;
    const louverGeo = new THREE.BoxGeometry(0.26, 0.032, 0.08);
    for (let lv = 0; lv < 3; lv++) {
      const lL = new THREE.Mesh(louverGeo, forgedHoodMat);
      lL.position.set(-0.28, 0.575, -1.72 + lv * 0.14);
      const lR = new THREE.Mesh(louverGeo, forgedHoodMat);
      lR.position.set(0.28, 0.575, -1.72 + lv * 0.14);
      chassisGroup.add(lL, lR);
    }
    chassisGroup.add(hoodPanel);
    disposables.push(forgedHoodMat, hoodPanelGeo, louverGeo);
  }
  if (equippedAccessories.includes('nitro_purge')) {
    const canisterMat = new THREE.MeshStandardMaterial({
      color: 0x06b6d4,
      emissive: 0x00f0ff,
      emissiveIntensity: 1.4,
      metalness: 0.7,
      roughness: 0.2,
    });
    const canGeo = new THREE.CylinderGeometry(0.065, 0.065, 0.34, 10);
    const canL = new THREE.Mesh(canGeo, canisterMat);
    canL.position.set(-0.34, 0.88, 1.38);
    canL.rotation.x = Math.PI / 2 - 0.15;
    const canR = new THREE.Mesh(canGeo, canisterMat);
    canR.position.set(0.34, 0.88, 1.38);
    canR.rotation.x = Math.PI / 2 - 0.15;
    chassisGroup.add(canL, canR);
    disposables.push(canisterMat, canGeo);
  }

  // Rear engine deck (Electric EV uses smooth aero deck; combustion hypercars expose twin plenum V12/W16)
  if (spec.id !== 'electric_hyper') {
    const engineBlockGeo = new THREE.BoxGeometry(0.58, 0.14, 0.72);
    const engineBlock = new THREE.Mesh(engineBlockGeo, exhaustMat);
    engineBlock.position.set(0, 0.71, 1.25);
    const plenumGeo = new THREE.CylinderGeometry(0.07, 0.08, 0.62, 8);
    plenumGeo.rotateX(Math.PI / 2);
    const plenumMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(custom.caliperColor),
      metalness: 0.7,
      roughness: 0.25,
    });
    const plenumL = new THREE.Mesh(plenumGeo, plenumMat);
    plenumL.position.set(-0.18, 0.79, 1.25);
    const plenumR = new THREE.Mesh(plenumGeo, plenumMat);
    plenumR.position.set(0.18, 0.79, 1.25);
    const louverGeo = new THREE.BoxGeometry(0.94, 0.02, 0.08);
    chassisGroup.add(engineBlock, plenumL, plenumR);
    for (let lv = 0; lv < 4; lv++) {
      const louver = new THREE.Mesh(louverGeo, carbonMat);
      louver.position.set(0, 0.85 - lv * 0.03, 1.0 + lv * 0.2);
      louver.rotation.x = -0.18;
      chassisGroup.add(louver);
    }
    disposables.push(engineBlockGeo, plenumGeo, plenumMat, louverGeo);
  }

  disposables.push(
    sideIntakeGeo,
    sillGeo,
    gillGeo,
    skirtBladeGeo,
    canardGeo,
    grilleGeo,
    rearGrilleGeo,
    hoodVentGeo,
    hoodStrakeGeo,
  );

  // 5. Rebuilt First-Person Interior Cockpit (Full-Width Alcantara Dash, Unobstructed OLED Cluster, Telemetry Screen, Racing Wheel)
  const seatGeo = new THREE.BoxGeometry(0.40, 0.45, 0.42);
  const seatL = new THREE.Mesh(seatGeo, interiorMat);
  seatL.position.set(-0.34, 0.60, 0.18);
  cockpitHiddenObjects.push(seatL);
  const seatR = new THREE.Mesh(seatGeo, interiorMat);
  seatR.position.set(0.34, 0.60, 0.18);

  // Dark interior floor/tub cover (above extruded lowerBody bevel y≈0.685) preventing pink paint bleed
  const floorTubGeo = new THREE.BoxGeometry(1.36, 0.08, 1.12);
  const floorTub = new THREE.Mesh(floorTubGeo, cockpitTrimMat);
  floorTub.position.set(0, 0.665, -0.32);

  // Sloped carbon center tunnel bridge & console switches
  const consoleGeo = new THREE.BoxGeometry(0.24, 0.16, 0.86);
  const centerConsole = new THREE.Mesh(consoleGeo, cockpitTrimMat);
  centerConsole.position.set(0, 0.70, -0.20);

  const startBtnGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.012, 12);
  const startBtn = new THREE.Mesh(startBtnGeo, accentTrimMat);
  startBtn.position.set(0, 0.786, -0.24);
  const modeDialGeo = new THREE.CylinderGeometry(0.022, 0.024, 0.016, 12);
  const modeDial = new THREE.Mesh(modeDialGeo, exhaustMat);
  modeDial.position.set(0, 0.786, -0.16);

  // Sculpted full-width lower dashboard + upper cowl pad + accent stitch line
  const dashGeo = new THREE.BoxGeometry(1.56, 0.15, 0.42);
  const dash = new THREE.Mesh(dashGeo, cockpitTrimMat);
  dash.position.set(0, 0.72, -0.70);

  const dashBrowGeo = new THREE.BoxGeometry(1.54, 0.028, 0.40);
  const dashBrow = new THREE.Mesh(dashBrowGeo, carbonMat);
  dashBrow.position.set(0, 0.79, -0.71);
  dashBrow.rotation.x = 0.06;

  const stitchGeo = new THREE.BoxGeometry(1.48, 0.008, 0.012);
  const dashStitch = new THREE.Mesh(stitchGeo, accentTrimMat);
  dashStitch.position.set(0, 0.788, -0.525);

  // Hooded Driver Binnacle Shroud cleanly framing the unobstructed OLED Cluster
  const visorGeo = new THREE.BoxGeometry(0.29, 0.014, 0.14);
  const binnacleVisor = new THREE.Mesh(visorGeo, cockpitTrimMat);
  binnacleVisor.position.set(-0.34, 0.922, -0.56);
  binnacleVisor.rotation.x = 0.10;
  const cheekGeo = new THREE.BoxGeometry(0.016, 0.118, 0.12);
  const cheekL = new THREE.Mesh(cheekGeo, cockpitTrimMat);
  cheekL.position.set(-0.478, 0.86, -0.55);
  const cheekR = new THREE.Mesh(cheekGeo, cockpitTrimMat);
  cheekR.position.set(-0.202, 0.86, -0.55);

  // Full-height Door Trim Panels + Upper Sill + Accent Strip sealing cabin sides
  const doorCardGeo = new THREE.BoxGeometry(0.14, 0.24, 1.05);
  const doorCardL = new THREE.Mesh(doorCardGeo, cockpitTrimMat);
  doorCardL.position.set(-0.74, 0.68, -0.24);
  const doorCardR = new THREE.Mesh(doorCardGeo, cockpitTrimMat);
  doorCardR.position.set(0.74, 0.68, -0.24);
  const doorTrimGeo = new THREE.BoxGeometry(0.014, 0.014, 0.82);
  const doorTrimL = new THREE.Mesh(doorTrimGeo, accentTrimMat);
  doorTrimL.position.set(-0.67, 0.76, -0.22);
  const doorTrimR = new THREE.Mesh(doorTrimGeo, accentTrimMat);
  doorTrimR.position.set(0.67, 0.76, -0.22);

  // Crisp Digital Instrument Cluster (sits cleanly ABOVE steering wheel top rim)
  const cluster = createCockpitClusterCanvas();
  drawCockpitCluster(cluster.ctx, cluster.tex, 0, spec.idleRpm, spec.maxRpm, 1);
  const clusterMat = new THREE.MeshBasicMaterial({ map: cluster.tex });
  const clusterGeo = new THREE.PlaneGeometry(0.25, 0.105);
  const clusterMesh = new THREE.Mesh(clusterGeo, clusterMat);
  clusterMesh.position.set(-0.34, 0.862, -0.535);
  clusterMesh.rotation.x = -0.10;

  // Center Console Telemetry & Track Infotainment Display (flush on carbon bezel forward of dash face)
  const infoTex = createInfotainmentTexture(custom.caliperColor);
  const infoBezelGeo = new THREE.BoxGeometry(0.175, 0.118, 0.018);
  const infoBezel = new THREE.Mesh(infoBezelGeo, carbonMat);
  infoBezel.position.set(-0.02, 0.835, -0.495);
  infoBezel.rotation.set(-0.14, -0.18, 0);
  const infoGeo = new THREE.PlaneGeometry(0.158, 0.102);
  const infoMat = new THREE.MeshBasicMaterial({ map: infoTex });
  const infoScreen = new THREE.Mesh(infoGeo, infoMat);
  infoScreen.position.set(-0.022, 0.835, -0.484);
  infoScreen.rotation.set(-0.14, -0.18, 0);

  // Twin Chrome-Bezel A/C Vents flanking infotainment display
  const ventGeo = new THREE.BoxGeometry(0.068, 0.026, 0.018);
  const ventL = new THREE.Mesh(ventGeo, exhaustMat);
  ventL.position.set(-0.145, 0.77, -0.505);
  const ventR = new THREE.Mesh(ventGeo, exhaustMat);
  ventR.position.set(0.115, 0.77, -0.505);

  chassisGroup.add(
    seatL,
    seatR,
    floorTub,
    centerConsole,
    startBtn,
    modeDial,
    dash,
    dashBrow,
    dashStitch,
    binnacleVisor,
    cheekL,
    cheekR,
    doorCardL,
    doorCardR,
    doorTrimL,
    doorTrimR,
    clusterMesh,
    infoBezel,
    infoScreen,
    ventL,
    ventR,
  );
  disposables.push(
    seatGeo,
    floorTubGeo,
    consoleGeo,
    startBtnGeo,
    modeDialGeo,
    dashGeo,
    dashBrowGeo,
    stitchGeo,
    visorGeo,
    cheekGeo,
    doorCardGeo,
    doorTrimGeo,
    cluster.tex,
    clusterMat,
    clusterGeo,
    infoBezelGeo,
    infoTex,
    infoGeo,
    infoMat,
    ventGeo,
  );

  // Sculpted Flat-Bottom Carbon Racing Steering Wheel (positioned cleanly below OLED gauge sightline)
  const steeringWheel = new THREE.Group();
  steeringWheel.position.set(-0.34, 0.758, -0.32);
  steeringWheel.rotation.x = -0.24;
  const swRingGeo = new THREE.TorusGeometry(0.102, 0.013, 10, 26);
  const swRing = new THREE.Mesh(swRingGeo, carbonMat);
  const swGripGeo = new THREE.BoxGeometry(0.022, 0.078, 0.026);
  const swGripL = new THREE.Mesh(swGripGeo, cockpitTrimMat);
  swGripL.position.set(-0.098, -0.004, 0.002);
  const swGripR = new THREE.Mesh(swGripGeo, cockpitTrimMat);
  swGripR.position.set(0.098, -0.004, 0.002);
  const swTopStripe = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.024, 0.028), accentTrimMat);
  swTopStripe.position.set(0, 0.102, 0);
  const swHubGeo = new THREE.CylinderGeometry(0.030, 0.030, 0.026, 14);
  swHubGeo.rotateX(Math.PI / 2);
  const swHub = new THREE.Mesh(swHubGeo, cockpitTrimMat);
  const swEmblemGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.006, 12);
  swEmblemGeo.rotateX(Math.PI / 2);
  const swEmblem = new THREE.Mesh(swEmblemGeo, accentTrimMat);
  swEmblem.position.set(0, 0, 0.015);
  const swSpokeGeo = new THREE.BoxGeometry(0.19, 0.022, 0.012);
  const swSpoke = new THREE.Mesh(swSpokeGeo, exhaustMat);
  const swBotSpokeGeo = new THREE.BoxGeometry(0.024, 0.072, 0.012);
  const swBotSpoke = new THREE.Mesh(swBotSpokeGeo, exhaustMat);
  swBotSpoke.position.set(0, -0.054, 0);
  const paddleGeo = new THREE.BoxGeometry(0.020, 0.062, 0.009);
  const paddleL = new THREE.Mesh(paddleGeo, exhaustMat);
  paddleL.position.set(-0.070, 0.014, -0.020);
  const paddleR = new THREE.Mesh(paddleGeo, exhaustMat);
  paddleR.position.set(0.070, 0.014, -0.020);
  steeringWheel.add(
    swRing,
    swGripL,
    swGripR,
    swTopStripe,
    swHub,
    swEmblem,
    swSpoke,
    swBotSpoke,
    paddleL,
    paddleR,
  );
  chassisGroup.add(steeringWheel);
  disposables.push(
    swRingGeo,
    swGripGeo,
    swTopStripe.geometry,
    swHubGeo,
    swEmblemGeo,
    swSpokeGeo,
    swBotSpokeGeo,
    paddleGeo,
  );

  // 6. Sculpted Teardrop Aerodynamic Side Mirrors + Flush Door Handles + Front Intake Grille
  const mirrorGeo = new THREE.SphereGeometry(0.075, 10, 8);
  mirrorGeo.scale(1.18, 0.56, 0.92);
  const sideGlassGeo = new THREE.PlaneGeometry(0.115, 0.036);
  const stalkGeo = new THREE.BoxGeometry(0.13, 0.018, 0.036);
  const mirrorL = new THREE.Mesh(mirrorGeo, carbonMat);
  mirrorL.position.set(-1.02, 0.78, -0.64);
  mirrorL.rotation.y = 0.22;
  const mirrorGlassL = new THREE.Mesh(sideGlassGeo, mirrorGlassMat);
  mirrorGlassL.position.set(-1.02, 0.78, -0.575);
  const stalkL = new THREE.Mesh(stalkGeo, cockpitTrimMat);
  stalkL.position.set(-0.90, 0.74, -0.64);
  stalkL.rotation.z = -0.34;
  const mirrorR = new THREE.Mesh(mirrorGeo, carbonMat);
  mirrorR.position.set(1.02, 0.78, -0.64);
  mirrorR.rotation.y = -0.22;
  const mirrorGlassR = new THREE.Mesh(sideGlassGeo, mirrorGlassMat);
  mirrorGlassR.position.set(1.02, 0.78, -0.575);
  const stalkR = new THREE.Mesh(stalkGeo, cockpitTrimMat);
  stalkR.position.set(0.90, 0.74, -0.64);
  stalkR.rotation.z = 0.34;

  // Flush sculpted door handles & metallic front intake louver slats
  const handleGeo = new THREE.BoxGeometry(0.025, 0.028, 0.22);
  const handleL = new THREE.Mesh(handleGeo, carbonMat);
  handleL.position.set(-0.96, 0.61, 0.14);
  const handleR = new THREE.Mesh(handleGeo, carbonMat);
  handleR.position.set(0.96, 0.61, 0.14);
  const frontSlatGeo = new THREE.BoxGeometry(1.12, 0.016, 0.08);
  const frontSlat1 = new THREE.Mesh(frontSlatGeo, exhaustMat);
  frontSlat1.position.set(0, 0.32, -2.36);
  const frontSlat2 = new THREE.Mesh(frontSlatGeo, exhaustMat);
  frontSlat2.position.set(0, 0.26, -2.36);

  chassisGroup.add(
    mirrorL,
    mirrorGlassL,
    stalkL,
    mirrorR,
    mirrorGlassR,
    stalkR,
    handleL,
    handleR,
    frontSlat1,
    frontSlat2,
  );
  disposables.push(mirrorGeo, sideGlassGeo, stalkGeo, handleGeo, frontSlatGeo);

  // 7. LED Headlights + Full-Width Rear Taillight Bar + F1 Rain Light
  if (spec.id === 'hyperdriver_x14') {
    // Ultra-thin Matrix Cyan Headlight Blades + Swept V-DRLs + Full-width Dual-Layer Rear LED Bar
    const bladeGeo = new THREE.BoxGeometry(0.46, 0.032, 0.12);
    const vDrlGeo = new THREE.BoxGeometry(0.32, 0.018, 0.06);
    const hlL = new THREE.Mesh(bladeGeo, headlightMat);
    hlL.position.set(-0.72, 0.40, -2.44);
    hlL.rotation.y = 0.28;
    const hlR = new THREE.Mesh(bladeGeo, headlightMat);
    hlR.position.set(0.72, 0.40, -2.44);
    hlR.rotation.y = -0.28;
    const drlL = new THREE.Mesh(vDrlGeo, headlightMat);
    drlL.position.set(-0.78, 0.34, -2.46);
    drlL.rotation.set(0, 0.32, 0.14);
    const drlR = new THREE.Mesh(vDrlGeo, headlightMat);
    drlR.position.set(0.78, 0.34, -2.46);
    drlR.rotation.set(0, -0.32, -0.14);

    const rearBarGeo = new THREE.BoxGeometry(1.94, 0.045, 0.09);
    const rearBar = new THREE.Mesh(rearBarGeo, brakeLightMat);
    rearBar.position.set(0, 0.62, 2.43);
    const cyanSignatureBar = new THREE.Mesh(
      new THREE.BoxGeometry(1.88, 0.018, 0.07),
      x14CyanStripMat ?? headlightMat,
    );
    cyanSignatureBar.position.set(0, 0.665, 2.44);
    chassisGroup.add(hlL, hlR, drlL, drlR, rearBar, cyanSignatureBar);
    disposables.push(bladeGeo, vDrlGeo, rearBarGeo, cyanSignatureBar.geometry);
  } else if (spec.id === 'electric_hyper') {
    const bladeGeo = new THREE.BoxGeometry(1.78, 0.045, 0.10);
    const frontBlade = new THREE.Mesh(bladeGeo, headlightMat);
    frontBlade.position.set(0, 0.43, -2.35);
    const rearBlade = new THREE.Mesh(bladeGeo, brakeLightMat);
    rearBlade.position.set(0, 0.57, 2.35);
    chassisGroup.add(frontBlade, rearBlade);
    disposables.push(bladeGeo);
  } else {
    const hlPodGeo = new THREE.BoxGeometry(0.46, 0.095, 0.16);
    const drlGeo = new THREE.BoxGeometry(0.36, 0.018, 0.06);
    const projGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.05, 10);
    projGeo.rotateX(Math.PI / 2);
    const hlPodL = new THREE.Mesh(hlPodGeo, cockpitTrimMat);
    hlPodL.position.set(-0.68, 0.44, -2.29);
    hlPodL.rotation.y = 0.24;
    const hlPodR = new THREE.Mesh(hlPodGeo, cockpitTrimMat);
    hlPodR.position.set(0.68, 0.44, -2.29);
    hlPodR.rotation.y = -0.24;
    const projL1 = new THREE.Mesh(projGeo, headlightMat);
    projL1.position.set(-0.74, 0.445, -2.35);
    const projL2 = new THREE.Mesh(projGeo, headlightMat);
    projL2.position.set(-0.62, 0.445, -2.375);
    const projR1 = new THREE.Mesh(projGeo, headlightMat);
    projR1.position.set(0.74, 0.445, -2.35);
    const projR2 = new THREE.Mesh(projGeo, headlightMat);
    projR2.position.set(0.62, 0.445, -2.375);
    const drlL = new THREE.Mesh(drlGeo, headlightMat);
    drlL.position.set(-0.70, 0.395, -2.345);
    drlL.rotation.set(0, 0.26, 0.08);
    const drlR = new THREE.Mesh(drlGeo, headlightMat);
    drlR.position.set(0.70, 0.395, -2.345);
    drlR.rotation.set(0, -0.26, -0.08);
    chassisGroup.add(hlPodL, hlPodR, projL1, projL2, projR1, projR2, drlL, drlR);
    disposables.push(hlPodGeo, projGeo, drlGeo);

    // Recessed dark taillight bezel with sleek full-width LED blade + twin signature wings
    const tlHousingGeo = new THREE.BoxGeometry(1.86, 0.12, 0.09);
    const tlHousing = new THREE.Mesh(tlHousingGeo, cockpitTrimMat);
    tlHousing.position.set(0, 0.585, 2.34);
    const tlBarGeo = new THREE.BoxGeometry(1.78, 0.032, 0.07);
    const tlBar = new THREE.Mesh(tlBarGeo, brakeLightMat);
    tlBar.position.set(0, 0.59, 2.37);
    const tlPodGeo = new THREE.BoxGeometry(0.42, 0.075, 0.07);
    const tlL = new THREE.Mesh(tlPodGeo, brakeLightMat);
    tlL.position.set(-0.68, 0.59, 2.37);
    const tlR = new THREE.Mesh(tlPodGeo, brakeLightMat);
    tlR.position.set(0.68, 0.59, 2.37);
    chassisGroup.add(tlHousing, tlBar, tlL, tlR);
    disposables.push(tlHousingGeo, tlBarGeo, tlPodGeo);
  }

  const rainLightGeo = new THREE.BoxGeometry(0.11, 0.09, 0.05);
  const rainLight = new THREE.Mesh(
    rainLightGeo,
    spec.id === 'hyperdriver_x14' ? (x14CyanStripMat ?? brakeLightMat) : brakeLightMat,
  );
  rainLight.position.set(0, 0.26, 2.46);
  chassisGroup.add(rainLight);
  disposables.push(rainLightGeo);

  // License Plate
  const plateTex = createLicensePlateTexture(custom.licensePlate);
  const plateMat = new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.4 });
  const plateGeo = new THREE.PlaneGeometry(0.46, 0.12);
  const plateMesh = new THREE.Mesh(plateGeo, plateMat);
  plateMesh.position.set(0, 0.43, 2.37);
  chassisGroup.add(plateMesh);
  disposables.push(plateTex, plateMat, plateGeo);

  // 8. Exhaust Tips & Flame Plumes (combustion/hybrid models)
  const exhaustOffsets =
    spec.id === 'electric_hyper'
      ? []
      : spec.id === 'hyperdriver_x14'
        ? [-0.36, 0.36]
        : spec.id === 'extreme_coupe'
          ? [-0.18, 0, 0.18]
          : [-0.28, -0.14, 0.14, 0.28];
  const exhaustFlames: THREE.Mesh[] = [];
  if (exhaustOffsets.length > 0) {
    const pipeGeo = new THREE.CylinderGeometry(
      spec.id === 'hyperdriver_x14' ? 0.082 : 0.058,
      spec.id === 'hyperdriver_x14' ? 0.076 : 0.055,
      0.22,
      spec.id === 'hyperdriver_x14' ? 6 : 10,
    );
    pipeGeo.rotateX(Math.PI / 2);
    const coreGeo = new THREE.CylinderGeometry(
      spec.id === 'hyperdriver_x14' ? 0.062 : 0.042,
      spec.id === 'hyperdriver_x14' ? 0.062 : 0.042,
      0.05,
      8,
    );
    coreGeo.rotateX(Math.PI / 2);
    const coreMat = new THREE.MeshBasicMaterial({
      color: spec.id === 'hyperdriver_x14' ? 0x00f0ff : 0xf97316,
    });
    const flameGeo = new THREE.ConeGeometry(
      spec.id === 'hyperdriver_x14' ? 0.085 : 0.055,
      spec.id === 'hyperdriver_x14' ? 0.95 : 0.65,
      8,
    );
    flameGeo.rotateX(Math.PI / 2);
    flameGeo.translate(0, 0, spec.id === 'hyperdriver_x14' ? 0.46 : 0.32);

    for (const ex of exhaustOffsets) {
      const pipe = new THREE.Mesh(pipeGeo, exhaustMat);
      pipe.position.set(ex, 0.32, 2.42);
      const core = new THREE.Mesh(coreGeo, coreMat);
      core.position.set(ex, 0.32, 2.50);
      chassisGroup.add(pipe, core);

      const flame = new THREE.Mesh(flameGeo, flameMat);
      flame.position.set(ex, 0.32, 2.50);
      flame.visible = false;
      chassisGroup.add(flame);
      exhaustFlames.push(flame);
    }
    disposables.push(pipeGeo, coreGeo, coreMat, flameGeo);
  }

  // 9. Rear Spoiler (pivots around its own rear deck hinge cleanly)
  const spoilerMesh = buildSpoiler(custom.spoilerStyle, carbonMat, bodyMat, chassisGroup, disposables);

  // 10. Four Wheel Assemblies + High-Speed Tire Fire Streaks (with Camber & Ceramic Brake Kit)
  const halfTrack = spec.trackWidth * 0.5;
  const halfBase = spec.wheelBase * 0.5;
  const wR = spec.wheelRadius;
  const effectiveCaliper = equippedAccessories.includes('ceramic_brakes') ? '#f59e0b' : custom.caliperColor;
  const sharedWheelMats = createWheelSharedMats(custom.rimColor, effectiveCaliper, disposables);
  const fl = buildWheelAssembly(wR, 0.30, custom.rimStyle, sharedWheelMats, true, disposables);
  const fr = buildWheelAssembly(wR, 0.30, custom.rimStyle, sharedWheelMats, false, disposables);
  const rl = buildWheelAssembly(wR, 0.34, custom.rimStyle, sharedWheelMats, true, disposables);
  const rr = buildWheelAssembly(wR, 0.34, custom.rimStyle, sharedWheelMats, false, disposables);

  const camberRad = Math.max(-0.12, Math.min(0, ((custom.camberDeg ?? 0) * Math.PI) / 180));
  fl.pivot.rotation.z = -camberRad;
  fr.pivot.rotation.z = camberRad;
  rl.pivot.rotation.z = -camberRad;
  rr.pivot.rotation.z = camberRad;

  fl.pivot.position.set(-halfTrack, wR, -halfBase);
  fr.pivot.position.set(halfTrack, wR, -halfBase);
  rl.pivot.position.set(-halfTrack, wR, halfBase);
  rr.pivot.position.set(halfTrack, wR, halfBase);
  attitudeGroup.add(fl.pivot, fr.pivot, rl.pivot, rr.pivot);

  const tireFlameTex = createTireFlameTexture();
  const tireFlameMat = new THREE.MeshBasicMaterial({
    map: tireFlameTex,
    color: 0xffffff,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const tireFlameGeo = new THREE.PlaneGeometry(0.42, 2.4);
  tireFlameGeo.rotateX(-Math.PI / 2);
  tireFlameGeo.translate(0, 0, 1.2);
  const tireFlames: THREE.Mesh[] = [];
  const wheelCoords: [number, number][] = [
    [-halfTrack, -halfBase],
    [halfTrack, -halfBase],
    [-halfTrack, halfBase],
    [halfTrack, halfBase],
  ];
  for (const [wx, wz] of wheelCoords) {
    const tf = new THREE.Mesh(tireFlameGeo, tireFlameMat);
    tf.position.set(wx, 0.045, wz);
    tf.visible = false;
    attitudeGroup.add(tf);
    tireFlames.push(tf);
  }
  disposables.push(tireFlameTex, tireFlameMat, tireFlameGeo);

  // 11. Contact Shadow Disc
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 128;
  shadowCanvas.height = 128;
  const sCtx = shadowCanvas.getContext('2d')!;
  const grad = sCtx.createRadialGradient(64, 64, 12, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0,0,0,0.65)');
  grad.addColorStop(0.65, 'rgba(0,0,0,0.28)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  sCtx.fillStyle = grad;
  sCtx.fillRect(0, 0, 128, 128);
  const shadowTex = new THREE.CanvasTexture(shadowCanvas);
  const shadowGeo = new THREE.PlaneGeometry(2.6, 5.2);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.78,
  });
  const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
  contactShadow.position.y = 0.025;
  root.add(contactShadow);
  disposables.push(shadowTex, shadowGeo, shadowMat);

  // 12. Dramatic Multi-Stage Supersonic Mach 1+ Shockwave Cone (>= 1,235 km/h)
  const sonicGroup = new THREE.Group();
  sonicGroup.visible = false;
  const sonicConeGeo = new THREE.ConeGeometry(5.2, 9.4, 32, 1, true);
  sonicConeGeo.rotateX(-Math.PI / 2);
  sonicConeGeo.translate(0, 0.72, 2.2);
  const sonicConeMat = new THREE.MeshBasicMaterial({
    color: 0xbae6fd,
    transparent: true,
    opacity: 0.20,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const sonicCone = new THREE.Mesh(sonicConeGeo, sonicConeMat);

  const sonicInnerConeGeo = new THREE.ConeGeometry(3.1, 6.2, 28, 1, true);
  sonicInnerConeGeo.rotateX(-Math.PI / 2);
  sonicInnerConeGeo.translate(0, 0.72, 0.9);
  const sonicInnerCone = new THREE.Mesh(sonicInnerConeGeo, sonicConeMat);

  const sonicRingGeo = new THREE.RingGeometry(2.8, 5.4, 36, 1);
  const sonicRingMat = new THREE.MeshBasicMaterial({
    color: 0x7dd3fc,
    transparent: true,
    opacity: 0.26,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const sonicRing1 = new THREE.Mesh(sonicRingGeo, sonicRingMat);
  sonicRing1.position.set(0, 0.72, 1.3);
  const sonicRing2 = new THREE.Mesh(sonicRingGeo, sonicRingMat);
  sonicRing2.position.set(0, 0.72, 2.9);
  sonicRing2.scale.setScalar(1.38);
  const sonicRing3 = new THREE.Mesh(sonicRingGeo, sonicRingMat);
  sonicRing3.position.set(0, 0.72, 4.6);
  sonicRing3.scale.setScalar(1.75);
  sonicGroup.add(sonicCone, sonicInnerCone, sonicRing1, sonicRing2, sonicRing3);
  root.add(sonicGroup);
  disposables.push(sonicConeGeo, sonicInnerConeGeo, sonicConeMat, sonicRingGeo, sonicRingMat);

  // 12B. 90,000+ km/h Colossal Trailing Hypersonic Air-Wake Ribbons & Slipstream Tunnel
  const hypersonicWakeGroup = new THREE.Group();
  hypersonicWakeGroup.visible = false;
  const hypersonicWakeMat = new THREE.MeshBasicMaterial({
    color: 0xbae6fd,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const wakeConeGeo = new THREE.CylinderGeometry(2.2, 8.8, 48, 22, 1, true);
  wakeConeGeo.rotateX(Math.PI / 2);
  wakeConeGeo.translate(0, 0.85, 25.5);
  const wakeCone = new THREE.Mesh(wakeConeGeo, hypersonicWakeMat);

  const wakeRibbonGeo = new THREE.PlaneGeometry(0.95, 58);
  wakeRibbonGeo.rotateX(-Math.PI / 2);
  wakeRibbonGeo.translate(0, 0, 30);
  const ribbonSpecs: [number, number, number, number][] = [
    [-2.4, 0.75, 2.0, 0.25],
    [2.4, 0.75, 2.0, -0.25],
    [-1.4, 1.85, 2.1, 0.12],
    [1.4, 1.85, 2.1, -0.12],
    [0, 2.4, 2.2, 0],
    [-3.1, 0.35, 2.2, 0.45],
    [3.1, 0.35, 2.2, -0.45],
  ];
  for (const [rx, ry, rz, rotZ] of ribbonSpecs) {
    const rb = new THREE.Mesh(wakeRibbonGeo, hypersonicWakeMat);
    rb.position.set(rx, ry, rz);
    rb.rotation.z = rotZ;
    hypersonicWakeGroup.add(rb);
  }
  hypersonicWakeGroup.add(wakeCone);
  root.add(hypersonicWakeGroup);
  disposables.push(wakeConeGeo, wakeRibbonGeo, hypersonicWakeMat);

  // 13. Aerodynamic Slipstream Wind Trails (>= 110 km/h)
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
  const streakGeo = new THREE.PlaneGeometry(0.13, 10.5);
  streakGeo.rotateX(-Math.PI / 2);
  streakGeo.translate(0, 0, 5.25);
  const trailOffsets: [number, number, number, number][] = [
    [-1.08, 0.96, 2.35, 1.0],
    [1.08, 0.96, 2.35, 1.0],
    [-1.18, 0.42, 2.05, 0.92],
    [1.18, 0.42, 2.05, 0.92],
    [-0.64, 1.12, 2.25, 1.12],
    [0.64, 1.12, 2.25, 1.12],
    // Outer mirror & aero vortex ribbons
    [-1.42, 0.72, 1.65, 0.88],
    [1.42, 0.72, 1.65, 0.88],
    [-1.34, 0.24, 1.85, 0.82],
    [1.34, 0.24, 1.85, 0.82],
    // Center roof slipstream & rear diffuser wake
    [-0.24, 1.24, 2.05, 0.78],
    [0.24, 1.24, 2.05, 0.78],
  ];
  for (const [wx, wy, wz, lenScale] of trailOffsets) {
    const streak = new THREE.Mesh(streakGeo, windTrailMat);
    streak.position.set(wx, wy, wz);
    streak.scale.set(1, 1, lenScale);
    windTrailsGroup.add(streak);
  }
  attitudeGroup.add(windTrailsGroup);
  disposables.push(streakGeo, windTrailMat);

  // 14. Full-Body Plasma Fire Aura (> 50,000 km/h)
  const bodyFireGroup = new THREE.Group();
  bodyFireGroup.visible = false;
  const bodyFireMat = new THREE.MeshBasicMaterial({
    map: tireFlameTex,
    color: 0xff8a1f,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const fireTongueGeo = new THREE.PlaneGeometry(0.95, 3.8);
  fireTongueGeo.rotateX(-Math.PI / 2);
  fireTongueGeo.translate(0, 0, 1.4);
  const fireSpecs: [number, number, number, number, number][] = [
    [0, 0.74, -2.05, 0, 0],
    [-0.98, 0.56, -0.4, 0, 0.42],
    [0.98, 0.56, -0.4, 0, -0.42],
    [-0.72, 0.98, 0.15, 0.12, 0.25],
    [0.72, 0.98, 0.15, 0.12, -0.25],
    [0, 1.18, 0.3, 0.16, 0],
    [-0.52, 0.62, 1.55, 0.08, 0.18],
    [0.52, 0.62, 1.55, 0.08, -0.18],
  ];
  for (const [fx, fy, fz, rx, rz] of fireSpecs) {
    const fm = new THREE.Mesh(fireTongueGeo, bodyFireMat);
    fm.position.set(fx, fy, fz);
    fm.rotation.set(rx, 0, rz);
    bodyFireGroup.add(fm);
  }
  attitudeGroup.add(bodyFireGroup);
  disposables.push(bodyFireMat, fireTongueGeo);

  // 15. Helical Fire-Gas Smoke Vortex Aura (> 80,000 km/h)
  const fireSmokeAuraGroup = new THREE.Group();
  fireSmokeAuraGroup.visible = false;
  const vortexTex = createVortexFireTexture();
  const fireSmokeAuraMat = new THREE.MeshBasicMaterial({
    map: vortexTex,
    color: 0xffffff,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const ringGeo1 = new THREE.TorusGeometry(1.75, 0.24, 8, 28);
  const ring1 = new THREE.Mesh(ringGeo1, fireSmokeAuraMat);
  ring1.position.set(0, 0.72, -0.8);
  ring1.rotation.set(0.28, 0.18, 0);
  const ring2 = new THREE.Mesh(ringGeo1, fireSmokeAuraMat);
  ring2.position.set(0, 0.72, 0.45);
  ring2.rotation.set(-0.26, -0.22, 0.4);
  ring2.scale.setScalar(1.14);
  const ring3 = new THREE.Mesh(ringGeo1, fireSmokeAuraMat);
  ring3.position.set(0, 0.74, 1.65);
  ring3.rotation.set(0.18, 0.12, -0.35);
  ring3.scale.setScalar(1.24);
  const sheathGeo = new THREE.CylinderGeometry(1.62, 2.25, 5.8, 20, 1, true);
  sheathGeo.rotateX(Math.PI / 2);
  const sheath = new THREE.Mesh(sheathGeo, fireSmokeAuraMat);
  sheath.position.set(0, 0.72, 0.4);
  fireSmokeAuraGroup.add(ring1, ring2, ring3, sheath);
  root.add(fireSmokeAuraGroup);
  disposables.push(vortexTex, fireSmokeAuraMat, ringGeo1, sheathGeo);

  // 16. Single-Pass GLSL Spacetime Distortion Dome (~100,000 km/h)
  const spaceWarpGroup = new THREE.Group();
  spaceWarpGroup.visible = false;
  const spaceWarpUniforms = {
    uTime: { value: 0 },
    uIntensity: { value: 0 },
  };
  const warpShaderMat = new THREE.ShaderMaterial({
    uniforms: spaceWarpUniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      uniform float uTime;
      uniform float uIntensity;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;
      void main() {
        vLocalPos = position;
        float wave = sin(position.z * 3.8 - uTime * 22.0) * cos(position.x * 3.2 + uTime * 14.0);
        vec3 displaced = position + normal * (wave * 0.11 * uIntensity);
        vec4 worldPos = modelMatrix * vec4(displaced, 1.0);
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uIntensity;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;
      void main() {
        float fresnel = pow(1.0 - abs(dot(normalize(vNormalW), normalize(vViewDir))), 2.2);
        float ripple = 0.5 + 0.5 * sin(vLocalPos.z * 7.5 - uTime * 28.0 + sin(vLocalPos.y * 6.0) * 1.4);
        float band = pow(ripple, 3.0);
        vec3 warpCol = mix(vec3(0.22, 0.74, 0.98), vec3(0.75, 0.52, 0.99), band);
        warpCol = mix(warpCol, vec3(1.0, 0.72, 0.35), fresnel * 0.35);
        float alpha = (fresnel * 0.28 + band * 0.11) * uIntensity;
        gl_FragColor = vec4(warpCol, clamp(alpha, 0.0, 0.32));
      }
    `,
  });
  const warpDomeGeo = new THREE.SphereGeometry(2.8, 22, 16);
  warpDomeGeo.scale(1.05, 0.72, 1.48);
  const warpDome = new THREE.Mesh(warpDomeGeo, warpShaderMat);
  warpDome.position.set(0, 0.72, 0.15);
  spaceWarpGroup.add(warpDome);
  root.add(spaceWarpGroup);
  disposables.push(warpShaderMat, warpDomeGeo);

  // 17. Headlight SpotLight
  const headlightSpot = new THREE.SpotLight(
    0xe0f2fe,
    isSoftwareGl ? 0 : 0,
    95,
    Math.PI / 5,
    0.45,
    1.2,
  );
  headlightSpot.position.set(0, 0.7, -2.1);
  const headlightTarget = new THREE.Object3D();
  headlightTarget.position.set(0, 0.2, -26);
  chassisGroup.add(headlightSpot, headlightTarget);
  headlightSpot.target = headlightTarget;

  let lastClusterTime = 0;
  let lastClusterSpeed = -1;
  let lastClusterGear = -1;
  let lastClusterRpmBucket = -1;

  const baseEnvInt = bodyMat.envMapIntensity;

  return {
    root,
    attitudeGroup,
    chassisGroup,
    wheelPivots: [fl.pivot, fr.pivot, rl.pivot, rr.pivot],
    wheelSpins: [fl.spin, fr.spin, rl.spin, rr.spin],
    steeringWheel,
    spoilerMesh,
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
    setUltraPbr: (enabled, scaleFactor) => {
      bodyMat.envMapIntensity = enabled ? baseEnvInt * (1.45 * scaleFactor) : baseEnvInt;
      mirrorGlassMat.envMapIntensity = enabled ? 2.1 * scaleFactor : 1.3;
      bodyMat.needsUpdate = true;
    },
    setDoorsOpen: (open, dt = 0.016) => {
      if (!x14DoorPivotL || !x14DoorPivotR) return;
      const target = open ? 1 : 0;
      const alpha = Math.min(1, Math.max(0.08, dt * 8.5));
      x14DoorProgress += (target - x14DoorProgress) * alpha;
      if (Math.abs(target - x14DoorProgress) < 0.005) x14DoorProgress = target;
      // Articulated Butterfly Doors: lift upward (-X) and flare outward (∓Y, ∓Z)
      const liftAngle = x14DoorProgress * 0.68;
      const flareYaw = x14DoorProgress * 0.35;
      const dihedralRoll = x14DoorProgress * 0.78;
      x14DoorPivotL.rotation.set(-liftAngle, -flareYaw, -dihedralRoll);
      x14DoorPivotR.rotation.set(-liftAngle, flareYaw, dihedralRoll);
    },
    setHyperdriveEffects: (throttle, nitro, speedKmh) => {
      if (!x14CyanStripMat) return;
      const speedRatio = Math.min(1, speedKmh / 2400);
      const boostPulse = nitro ? 1.8 : 0;
      x14CyanStripMat.emissiveIntensity =
        2.4 + throttle * 1.4 + speedRatio * 2.2 + boostPulse;
    },
    updateCockpitCluster: (speedKmh, rpm, maxRpm, gear) => {
      const sp = Math.round(speedKmh);
      const rpmBucket = Math.round(rpm / 120);
      const now = performance.now();
      if (
        sp === lastClusterSpeed &&
        gear === lastClusterGear &&
        rpmBucket === lastClusterRpmBucket
      ) {
        return;
      }
      if (gear === lastClusterGear && now - lastClusterTime < 65) {
        return;
      }
      lastClusterTime = now;
      lastClusterSpeed = sp;
      lastClusterGear = gear;
      lastClusterRpmBucket = rpmBucket;
      drawCockpitCluster(cluster.ctx, cluster.tex, speedKmh, rpm, maxRpm, gear);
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

function buildMotohyperModel(
  spec: VehicleSpec,
  custom: VehicleCustomization,
  isSoftwareGl: boolean,
  equippedAccessories: readonly EquippedAccessoryId[] = [],
): CarModelHandles {
  const disposables: { dispose: () => void }[] = [];
  const root = new THREE.Group();
  const attitudeGroup = new THREE.Group();
  root.add(attitudeGroup);
  const chassisGroup = new THREE.Group();
  const rideOffsetM = Math.max(-0.025, Math.min(0.025, (custom.rideHeightMm ?? 0) * 0.001));
  chassisGroup.position.y = rideOffsetM;
  attitudeGroup.add(chassisGroup);

  const bodyMat = createBodyMaterial(custom.bodyColor, custom.paintFinish);
  const baseBodyColor = new THREE.Color(custom.bodyColor);
  const carbonMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(custom.secondaryColor || '#0f172a'),
    roughness: 0.36,
    metalness: 0.45,
  });
  const alloyMat = new THREE.MeshStandardMaterial({
    color: 0xd4d4d8,
    metalness: 0.88,
    roughness: 0.2,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x090d16,
    roughness: 0.06,
    metalness: 0.3,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.85,
    metalness: 0.05,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(custom.rimColor || '#38bdf8'),
    metalness: 0.88,
    roughness: 0.2,
    emissive: new THREE.Color(custom.rimColor || '#38bdf8'),
    emissiveIntensity: 0.45,
  });
  const caliperMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(custom.caliperColor || '#ef4444'),
    metalness: 0.72,
    roughness: 0.25,
  });
  const headlightColor = new THREE.Color(custom.headlightTint || '#38bdf8');
  const headlightMat = new THREE.MeshStandardMaterial({
    color: headlightColor,
    emissive: headlightColor,
    emissiveIntensity: 3.2,
    roughness: 0.1,
  });
  const brakeLightMat = new THREE.MeshStandardMaterial({
    color: 0xff2a2a,
    emissive: 0xef4444,
    emissiveIntensity: 1.8,
    roughness: 0.2,
  });
  const cyanStripMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x22d3ee,
    emissiveIntensity: 2.2,
    roughness: 0.15,
  });
  const flameMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  disposables.push(
    bodyMat,
    carbonMat,
    alloyMat,
    glassMat,
    tireMat,
    rimMat,
    caliperMat,
    headlightMat,
    brakeLightMat,
    cyanStripMat,
    flameMat,
  );

  // 1. Sculpted Twin-Spar Frame, Aero Fairing, Fuel Tank & Tail Cowl
  const fairingGeo = new THREE.BoxGeometry(0.46, 0.36, 1.52);
  const fairing = new THREE.Mesh(fairingGeo, bodyMat);
  fairing.position.set(0, 0.62, -0.15);
  fairing.castShadow = true;

  const bellyGeo = new THREE.BoxGeometry(0.38, 0.26, 1.18);
  const belly = new THREE.Mesh(bellyGeo, carbonMat);
  belly.position.set(0, 0.34, 0.02);

  const noseGeo = new THREE.ConeGeometry(0.24, 0.68, 6);
  noseGeo.rotateX(-Math.PI / 2);
  noseGeo.scale(1.05, 0.78, 1);
  const nose = new THREE.Mesh(noseGeo, bodyMat);
  nose.position.set(0, 0.72, -1.04);

  const screenGeo = new THREE.BoxGeometry(0.32, 0.22, 0.44);
  const windscreen = new THREE.Mesh(screenGeo, glassMat);
  windscreen.position.set(0, 0.94, -0.78);
  windscreen.rotation.x = 0.62;

  const tankGeo = new THREE.BoxGeometry(0.42, 0.24, 0.64);
  const tank = new THREE.Mesh(tankGeo, bodyMat);
  tank.position.set(0, 0.85, -0.24);
  tank.rotation.x = -0.14;

  const seatGeo = new THREE.BoxGeometry(0.28, 0.11, 0.56);
  const seat = new THREE.Mesh(seatGeo, carbonMat);
  seat.position.set(0, 0.79, 0.32);

  const tailGeo = new THREE.BoxGeometry(0.24, 0.15, 0.62);
  const tail = new THREE.Mesh(tailGeo, bodyMat);
  tail.position.set(0, 0.92, 0.86);
  tail.rotation.x = -0.24;

  // Aero winglets
  const wingletGeo = new THREE.BoxGeometry(0.84, 0.04, 0.22);
  const winglet = new THREE.Mesh(wingletGeo, carbonMat);
  winglet.position.set(0, 0.66, -0.82);

  const stripGeo = new THREE.BoxGeometry(0.48, 0.032, 1.05);
  const sideStrip = new THREE.Mesh(stripGeo, cyanStripMat);
  sideStrip.position.set(0, 0.62, -0.18);

  const cockpitHiddenObjects: THREE.Object3D[] = [fairing, nose, windscreen, tank, seat, tail, winglet];
  chassisGroup.add(fairing, belly, nose, windscreen, tank, seat, tail, winglet, sideStrip);
  disposables.push(fairingGeo, bellyGeo, noseGeo, screenGeo, tankGeo, seatGeo, tailGeo, wingletGeo, stripGeo);

  // Headlight + Rear LED Tailblade
  const hlGeo = new THREE.BoxGeometry(0.11, 0.055, 0.08);
  const hlL = new THREE.Mesh(hlGeo, headlightMat);
  hlL.position.set(-0.1, 0.73, -1.32);
  hlL.rotation.y = 0.18;
  const hlR = new THREE.Mesh(hlGeo, headlightMat);
  hlR.position.set(0.1, 0.73, -1.32);
  hlR.rotation.y = -0.18;

  const tlGeo = new THREE.BoxGeometry(0.22, 0.045, 0.08);
  const tl = new THREE.Mesh(tlGeo, brakeLightMat);
  tl.position.set(0, 0.97, 1.15);
  chassisGroup.add(hlL, hlR, tl);
  disposables.push(hlGeo, tlGeo);

  // Twin under-tail turbine exhausts + flames
  const exhaustFlames: THREE.Mesh[] = [];
  const exGeo = new THREE.CylinderGeometry(0.055, 0.072, 0.42, 10);
  exGeo.rotateX(Math.PI / 2);
  const flGeo = new THREE.ConeGeometry(0.085, 0.9, 10);
  flGeo.rotateX(Math.PI / 2);
  flGeo.translate(0, 0, 0.45);
  for (const sx of [-0.14, 0.14]) {
    const ex = new THREE.Mesh(exGeo, alloyMat);
    ex.position.set(sx, 0.64, 0.95);
    ex.rotation.x = -0.16;
    const fl = new THREE.Mesh(flGeo, flameMat);
    fl.position.set(sx, 0.66, 1.16);
    fl.visible = false;
    chassisGroup.add(ex, fl);
    exhaustFlames.push(fl);
  }
  disposables.push(exGeo, flGeo);

  // Optional Nitro Purge canisters + Underglow
  if (equippedAccessories.includes('nitro_purge')) {
    const canGeo = new THREE.CylinderGeometry(0.042, 0.042, 0.26, 8);
    canGeo.rotateX(Math.PI / 2);
    const canL = new THREE.Mesh(canGeo, cyanStripMat);
    canL.position.set(-0.18, 0.76, 0.56);
    const canR = new THREE.Mesh(canGeo, cyanStripMat);
    canR.position.set(0.18, 0.76, 0.56);
    chassisGroup.add(canL, canR);
    disposables.push(canGeo);
  }
  if (custom.underglowEnabled) {
    const ugColor = new THREE.Color(custom.underglowColor ?? '#00f0ff');
    const ugMat = new THREE.MeshBasicMaterial({
      color: ugColor,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ugGeo = new THREE.PlaneGeometry(1.55, 2.8);
    ugGeo.rotateX(-Math.PI / 2);
    const ug = new THREE.Mesh(ugGeo, ugMat);
    ug.position.set(0, 0.032, 0);
    root.add(ug);
    disposables.push(ugMat, ugGeo);
  }

  // 2. Steerable Front Fork, Handlebars, & Front/Rear Hyperbike Wheels
  const r = spec.wheelRadius || 0.34;
  const frontPivot = new THREE.Group();
  frontPivot.position.set(0, r, -spec.wheelBase * 0.5);
  chassisGroup.add(frontPivot);

  const forkGeo = new THREE.CylinderGeometry(0.028, 0.026, 0.74, 8);
  for (const fx of [-0.12, 0.12]) {
    const fork = new THREE.Mesh(forkGeo, alloyMat);
    fork.position.set(fx, 0.32, 0.12);
    fork.rotation.x = 0.34;
    frontPivot.add(fork);
  }
  const fenderGeo = new THREE.BoxGeometry(0.18, 0.05, 0.38);
  const frontFender = new THREE.Mesh(fenderGeo, bodyMat);
  frontFender.position.set(0, r + 0.03, -0.02);
  frontPivot.add(frontFender);

  const steeringWheel = new THREE.Group();
  steeringWheel.position.set(0, 0.58, 0.24);
  const barGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.66, 8);
  barGeo.rotateZ(Math.PI / 2);
  const bar = new THREE.Mesh(barGeo, carbonMat);
  const dashGeo = new THREE.BoxGeometry(0.18, 0.1, 0.04);
  const dashClusterMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  const dash = new THREE.Mesh(dashGeo, dashClusterMat);
  dash.position.set(0, 0.05, -0.06);
  steeringWheel.add(bar, dash);
  frontPivot.add(steeringWheel);

  const buildMotoWheel = (width: number) => {
    const spin = new THREE.Group();
    const tGeo = new THREE.TorusGeometry(r * 0.82, width * 0.45, 10, 24);
    tGeo.rotateY(Math.PI / 2);
    const tMesh = new THREE.Mesh(tGeo, tireMat);
    const rimGeo = new THREE.CylinderGeometry(r * 0.64, r * 0.64, width * 0.72, 18);
    rimGeo.rotateZ(Math.PI / 2);
    const rimMesh = new THREE.Mesh(rimGeo, rimMat);
    const ringGeo = new THREE.TorusGeometry(r * 0.62, 0.018, 8, 22);
    ringGeo.rotateY(Math.PI / 2);
    const ringMesh = new THREE.Mesh(ringGeo, cyanStripMat);
    const discGeo = new THREE.CylinderGeometry(r * 0.5, r * 0.5, 0.025, 16);
    discGeo.rotateZ(Math.PI / 2);
    const discMesh = new THREE.Mesh(discGeo, alloyMat);
    const spokeGeo = new THREE.BoxGeometry(width * 0.76, r * 1.24, 0.03);
    for (let s = 0; s < 5; s++) {
      const sp = new THREE.Mesh(spokeGeo, rimMat);
      sp.rotation.x = (s / 5) * Math.PI;
      spin.add(sp);
    }
    spin.add(tMesh, rimMesh, ringMesh, discMesh);
    disposables.push(tGeo, rimGeo, ringGeo, discGeo, spokeGeo);
    return spin;
  };

  const frontSpin = buildMotoWheel(0.15);
  frontPivot.add(frontSpin);

  const rearPivot = new THREE.Group();
  rearPivot.position.set(0, r, spec.wheelBase * 0.5);
  const swingGeo = new THREE.BoxGeometry(0.32, 0.09, 0.66);
  const swing = new THREE.Mesh(swingGeo, alloyMat);
  swing.position.set(0, 0.04, -0.32);
  rearPivot.add(swing);
  const rearSpin = buildMotoWheel(0.24);
  rearPivot.add(rearSpin);
  chassisGroup.add(rearPivot);

  const dummyPivotF = new THREE.Group();
  const dummySpinF = new THREE.Group();
  const dummyPivotR = new THREE.Group();
  const dummySpinR = new THREE.Group();
  disposables.push(forkGeo, fenderGeo, barGeo, dashGeo, dashClusterMat, swingGeo);

  // 3. Articulated 3D Rider (tucks under acceleration, leans into turns, braces under braking)
  const riderRoot = new THREE.Group();
  riderRoot.position.set(0, 0.84, 0.25);
  chassisGroup.add(riderRoot);
  cockpitHiddenObjects.push(riderRoot);

  const suitMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.48,
    metalness: 0.25,
  });
  const suitAccentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(custom.bodyColor || '#ef4444'),
    roughness: 0.28,
    metalness: 0.45,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0x0ea5e9,
    emissive: 0x0284c7,
    emissiveIntensity: 0.6,
    metalness: 0.9,
    roughness: 0.08,
  });

  const pelvisGeo = new THREE.BoxGeometry(0.26, 0.14, 0.24);
  const pelvis = new THREE.Mesh(pelvisGeo, suitMat);
  riderRoot.add(pelvis);

  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.06, -0.02);
  riderRoot.add(torsoPivot);

  const torsoGeo = new THREE.BoxGeometry(0.32, 0.44, 0.2);
  const torso = new THREE.Mesh(torsoGeo, suitAccentMat);
  torso.position.set(0, 0.22, 0);
  torsoPivot.add(torso);

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.48, -0.02);
  torsoPivot.add(headPivot);
  const helmetGeo = new THREE.SphereGeometry(0.13, 14, 12);
  const helmet = new THREE.Mesh(helmetGeo, suitAccentMat);
  const visorGeo = new THREE.BoxGeometry(0.2, 0.085, 0.14);
  const visor = new THREE.Mesh(visorGeo, visorMat);
  visor.position.set(0, -0.01, -0.08);
  headPivot.add(helmet, visor);

  const armGeo = new THREE.CylinderGeometry(0.042, 0.036, 0.44, 8);
  armGeo.rotateX(Math.PI / 2);
  const armL = new THREE.Mesh(armGeo, suitMat);
  armL.position.set(-0.2, 0.32, -0.22);
  armL.rotation.set(0.28, 0.2, 0);
  const armR = new THREE.Mesh(armGeo, suitMat);
  armR.position.set(0.2, 0.32, -0.22);
  armR.rotation.set(0.28, -0.2, 0);
  torsoPivot.add(armL, armR);

  const thighGeo = new THREE.CylinderGeometry(0.058, 0.046, 0.42, 8);
  const bootGeo = new THREE.BoxGeometry(0.09, 0.28, 0.16);
  const legL = new THREE.Group();
  legL.position.set(-0.16, -0.04, -0.04);
  const thighL = new THREE.Mesh(thighGeo, suitMat);
  thighL.position.set(-0.04, -0.14, -0.1);
  thighL.rotation.x = 0.85;
  const bootL = new THREE.Mesh(bootGeo, suitAccentMat);
  bootL.position.set(-0.04, -0.32, -0.02);
  legL.add(thighL, bootL);

  const legR = new THREE.Group();
  legR.position.set(0.16, -0.04, -0.04);
  const thighR = new THREE.Mesh(thighGeo, suitMat);
  thighR.position.set(0.04, -0.14, -0.1);
  thighR.rotation.x = 0.85;
  const bootR = new THREE.Mesh(bootGeo, suitAccentMat);
  bootR.position.set(0.04, -0.32, -0.02);
  legR.add(thighR, bootR);
  riderRoot.add(legL, legR);

  disposables.push(
    suitMat,
    suitAccentMat,
    visorMat,
    pelvisGeo,
    torsoGeo,
    helmetGeo,
    visorGeo,
    armGeo,
    thighGeo,
    bootGeo,
  );

  // 4. Tire Flame & High-Speed FX Envelopes (mirrors CarModelHandles cleanly)
  const tireFlameTex = createTireFlameTexture();
  const tireFlameMat = new THREE.MeshBasicMaterial({
    map: tireFlameTex,
    color: 0xffffff,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const tireFlameGeo = new THREE.PlaneGeometry(0.32, 2.2);
  tireFlameGeo.rotateX(-Math.PI / 2);
  tireFlameGeo.translate(0, 0, 1.15);
  const rearTireFlame = new THREE.Mesh(tireFlameGeo, tireFlameMat);
  rearTireFlame.position.set(0, 0.035, spec.wheelBase * 0.5 + 0.15);
  rearTireFlame.visible = false;
  attitudeGroup.add(rearTireFlame);
  const tireFlames = [rearTireFlame];
  disposables.push(tireFlameTex, tireFlameMat, tireFlameGeo);

  const sonicGroup = new THREE.Group();
  sonicGroup.visible = false;
  const sonicConeGeo = new THREE.ConeGeometry(4.2, 7.6, 28, 1, true);
  sonicConeGeo.rotateX(-Math.PI / 2);
  sonicConeGeo.translate(0, 0.72, 1.8);
  const sonicConeMat = new THREE.MeshBasicMaterial({
    color: 0xbae6fd,
    transparent: true,
    opacity: 0.22,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const sonicRingGeo = new THREE.RingGeometry(2.2, 4.2, 32, 1);
  const sonicRingMat = new THREE.MeshBasicMaterial({
    color: 0x7dd3fc,
    transparent: true,
    opacity: 0.26,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  sonicGroup.add(new THREE.Mesh(sonicConeGeo, sonicConeMat), new THREE.Mesh(sonicRingGeo, sonicRingMat));
  root.add(sonicGroup);
  disposables.push(sonicConeGeo, sonicConeMat, sonicRingGeo, sonicRingMat);

  const hypersonicWakeGroup = new THREE.Group();
  hypersonicWakeGroup.visible = false;
  const hypersonicWakeMat = new THREE.MeshBasicMaterial({
    color: 0xbae6fd,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const wakeConeGeo = new THREE.CylinderGeometry(1.4, 5.8, 36, 18, 1, true);
  wakeConeGeo.rotateX(Math.PI / 2);
  wakeConeGeo.translate(0, 0.75, 19);
  hypersonicWakeGroup.add(new THREE.Mesh(wakeConeGeo, hypersonicWakeMat));
  root.add(hypersonicWakeGroup);
  disposables.push(wakeConeGeo, hypersonicWakeMat);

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
  const streakGeo = new THREE.PlaneGeometry(0.1, 8.8);
  streakGeo.rotateX(-Math.PI / 2);
  streakGeo.translate(0, 0, 4.4);
  for (const [wx, wy, wz, lenScale] of [
    [-0.45, 0.85, 1.4, 1.0],
    [0.45, 0.85, 1.4, 1.0],
    [-0.36, 0.45, 1.2, 0.92],
    [0.36, 0.45, 1.2, 0.92],
    [-0.66, 1.02, 1.1, 0.85],
    [0.66, 1.02, 1.1, 0.85],
    [-0.22, 1.22, 1.15, 0.78],
    [0.22, 1.22, 1.15, 0.78],
  ] as [number, number, number, number][]) {
    const streak = new THREE.Mesh(streakGeo, windTrailMat);
    streak.position.set(wx, wy, wz);
    streak.scale.set(1, 1, lenScale);
    windTrailsGroup.add(streak);
  }
  attitudeGroup.add(windTrailsGroup);
  disposables.push(streakGeo, windTrailMat);

  const bodyFireGroup = new THREE.Group();
  bodyFireGroup.visible = false;
  const bodyFireMat = new THREE.MeshBasicMaterial({
    map: tireFlameTex,
    color: 0xff8a1f,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const fireTongueGeo = new THREE.PlaneGeometry(0.7, 2.8);
  fireTongueGeo.rotateX(-Math.PI / 2);
  fireTongueGeo.translate(0, 0, 1.1);
  for (const [fx, fy, fz] of [
    [0, 0.9, -0.7],
    [-0.38, 0.65, 0.1],
    [0.38, 0.65, 0.1],
  ]) {
    const fm = new THREE.Mesh(fireTongueGeo, bodyFireMat);
    fm.position.set(fx, fy, fz);
    bodyFireGroup.add(fm);
  }
  attitudeGroup.add(bodyFireGroup);
  disposables.push(bodyFireMat, fireTongueGeo);

  const fireSmokeAuraGroup = new THREE.Group();
  fireSmokeAuraGroup.visible = false;
  const vortexTex = createVortexFireTexture();
  const fireSmokeAuraMat = new THREE.MeshBasicMaterial({
    map: vortexTex,
    color: 0xffffff,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const auraRingGeo = new THREE.TorusGeometry(1.15, 0.16, 8, 22);
  const auraRing = new THREE.Mesh(auraRingGeo, fireSmokeAuraMat);
  auraRing.position.set(0, 0.72, 0.1);
  fireSmokeAuraGroup.add(auraRing);
  root.add(fireSmokeAuraGroup);
  disposables.push(vortexTex, fireSmokeAuraMat, auraRingGeo);

  const spaceWarpGroup = new THREE.Group();
  spaceWarpGroup.visible = false;
  const spaceWarpUniforms = {
    uTime: { value: 0 },
    uIntensity: { value: 0 },
  };
  const warpMat = new THREE.ShaderMaterial({
    uniforms: spaceWarpUniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      uniform float uTime;
      uniform float uIntensity;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform float uIntensity;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      void main() {
        float fresnel = pow(1.0 - abs(dot(normalize(vNormalW), normalize(vViewDir))), 2.2);
        gl_FragColor = vec4(vec3(0.28, 0.78, 1.0), clamp(fresnel * 0.3 * uIntensity, 0.0, 0.32));
      }
    `,
  });
  const warpGeo = new THREE.SphereGeometry(2.1, 18, 14);
  warpGeo.scale(0.8, 0.85, 1.45);
  const warpDome = new THREE.Mesh(warpGeo, warpMat);
  warpDome.position.set(0, 0.75, 0);
  spaceWarpGroup.add(warpDome);
  root.add(spaceWarpGroup);
  disposables.push(warpMat, warpGeo);

  const headlightSpot = new THREE.SpotLight(0xe0f2fe, 0, 105, Math.PI / 5, 0.45, 1.2);
  headlightSpot.position.set(0, 0.76, -1.35);
  const headlightTarget = new THREE.Object3D();
  headlightTarget.position.set(0, 0.2, -26);
  chassisGroup.add(headlightSpot, headlightTarget);
  headlightSpot.target = headlightTarget;

  const baseEnvInt = bodyMat.envMapIntensity;

  return {
    root,
    attitudeGroup,
    chassisGroup,
    wheelPivots: [frontPivot, dummyPivotF, rearPivot, dummyPivotR],
    wheelSpins: [frontSpin, dummySpinF, rearSpin, dummySpinR],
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
    setUltraPbr: (enabled, scaleFactor) => {
      bodyMat.envMapIntensity = enabled ? baseEnvInt * (1.45 * scaleFactor) : baseEnvInt;
      rimMat.envMapIntensity = enabled ? 2.0 : 1.3;
      bodyMat.needsUpdate = true;
    },
    setHyperdriveEffects: (throttle, nitro, speedKmh) => {
      const ratio = Math.min(1, speedKmh / 4500);
      cyanStripMat.emissiveIntensity = 1.8 + throttle * 1.4 + ratio * 2.0 + (nitro ? 1.5 : 0);
    },
    setMotorcycleRiderPose: (steerAngle, bodyRoll, throttle, brake) => {
      const aeroTuck = Math.max(-0.22, Math.min(0.68, throttle * 0.56 - brake * 0.34));
      const riderLeanZ = Math.max(-0.32, Math.min(0.32, bodyRoll * 0.45));
      torsoPivot.rotation.set(-0.42 - aeroTuck, 0, riderLeanZ);
      headPivot.rotation.set(0.3 + aeroTuck * 0.65, steerAngle * 0.45, -riderLeanZ * 0.35);
      riderRoot.position.x = -riderLeanZ * 0.28;
    },
    updateCockpitCluster: () => {},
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

/**
 * Super Human (Admin-Exclusive):
 * Articulated humanoid runner with walk, sprint, airborne jump pose,
 * and speed-dilated slow-motion animation above 50,000 km/h down to ultra slow-mo at 100,000 km/h.
 */
function buildSuperHumanModel(
  spec: VehicleSpec,
  custom: VehicleCustomization,
): CarModelHandles {
  const disposables: { dispose: () => void }[] = [];
  const root = new THREE.Group();
  const chassisGroup = new THREE.Group();
  root.add(chassisGroup);

  const bodyMat = createBodyMaterial(custom.bodyColor || '#dc2626', custom.paintFinish);
  const baseBodyColor = new THREE.Color(custom.bodyColor || '#dc2626');
  const suitAccentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(custom.secondaryColor || '#111827'),
    roughness: 0.35,
    metalness: 0.55,
  });
  const capeMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(custom.caliperColor || custom.secondaryColor || '#facc15'),
    roughness: 0.45,
    metalness: 0.2,
    side: THREE.DoubleSide,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xf1c27d,
    roughness: 0.55,
    metalness: 0.05,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x00f0ff,
    emissiveIntensity: 2.8,
    roughness: 0.15,
    metalness: 0.85,
  });
  const emblemMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xf59e0b,
    emissiveIntensity: 2.2,
    roughness: 0.2,
    metalness: 0.7,
  });
  const brakeLightMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xfacc15,
    emissiveIntensity: 1.4,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    emissive: 0x38bdf8,
    emissiveIntensity: 2.0,
  });
  disposables.push(
    bodyMat,
    suitAccentMat,
    capeMat,
    skinMat,
    visorMat,
    emblemMat,
    brakeLightMat,
    headlightMat,
  );

  // Hips root
  const hips = new THREE.Group();
  hips.position.set(0, 0.96, 0);
  chassisGroup.add(hips);

  const pelvisGeo = new THREE.BoxGeometry(0.38, 0.16, 0.24);
  const pelvis = new THREE.Mesh(pelvisGeo, suitAccentMat);
  hips.add(pelvis);

  const beltGeo = new THREE.BoxGeometry(0.4, 0.06, 0.26);
  const belt = new THREE.Mesh(beltGeo, emblemMat);
  belt.position.y = 0.07;
  hips.add(belt);

  // Torso
  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.1, 0);
  hips.add(torsoPivot);

  const torsoGeo = new THREE.BoxGeometry(0.46, 0.54, 0.26);
  const torso = new THREE.Mesh(torsoGeo, bodyMat);
  torso.position.y = 0.27;
  torsoPivot.add(torso);

  const chestPlateGeo = new THREE.OctahedronGeometry(0.11, 0);
  chestPlateGeo.scale(1.15, 0.9, 0.35);
  const emblem = new THREE.Mesh(chestPlateGeo, emblemMat);
  emblem.position.set(0, 0.34, -0.14);
  torsoPivot.add(emblem);

  // Aero Cape
  const capePivot = new THREE.Group();
  capePivot.position.set(0, 0.5, 0.13);
  const capeGeo = new THREE.PlaneGeometry(0.54, 0.88, 1, 2);
  capeGeo.translate(0, -0.44, 0);
  const cape = new THREE.Mesh(capeGeo, capeMat);
  cape.rotation.x = 0.18;
  capePivot.add(cape);
  torsoPivot.add(capePivot);

  // Head & Visor
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.58, 0);
  torsoPivot.add(headPivot);

  const neckGeo = new THREE.CylinderGeometry(0.065, 0.075, 0.1, 10);
  const neck = new THREE.Mesh(neckGeo, skinMat);
  neck.position.y = 0.03;
  headPivot.add(neck);

  const headGeo = new THREE.BoxGeometry(0.24, 0.27, 0.25);
  const head = new THREE.Mesh(headGeo, skinMat);
  head.position.y = 0.19;
  headPivot.add(head);

  const hairGeo = new THREE.BoxGeometry(0.26, 0.1, 0.27);
  const hair = new THREE.Mesh(hairGeo, suitAccentMat);
  hair.position.set(0, 0.31, 0.01);
  headPivot.add(hair);

  const visorGeo = new THREE.BoxGeometry(0.22, 0.075, 0.06);
  const visor = new THREE.Mesh(visorGeo, visorMat);
  visor.position.set(0, 0.21, -0.115);
  headPivot.add(visor);

  // Arms
  const upperArmGeo = new THREE.BoxGeometry(0.14, 0.32, 0.14);
  upperArmGeo.translate(0, -0.14, 0);
  const foreArmGeo = new THREE.BoxGeometry(0.12, 0.3, 0.12);
  foreArmGeo.translate(0, -0.13, 0);
  const fistGeo = new THREE.BoxGeometry(0.12, 0.11, 0.12);

  const armLPivot = new THREE.Group();
  armLPivot.position.set(-0.31, 0.48, 0);
  const armLUpper = new THREE.Mesh(upperArmGeo, bodyMat);
  const foreLPivot = new THREE.Group();
  foreLPivot.position.set(0, -0.28, 0);
  const foreL = new THREE.Mesh(foreArmGeo, suitAccentMat);
  const fistL = new THREE.Mesh(fistGeo, skinMat);
  fistL.position.y = -0.3;
  foreLPivot.add(foreL, fistL);
  armLPivot.add(armLUpper, foreLPivot);
  torsoPivot.add(armLPivot);

  const armRPivot = new THREE.Group();
  armRPivot.position.set(0.31, 0.48, 0);
  const armRUpper = new THREE.Mesh(upperArmGeo, bodyMat);
  const foreRPivot = new THREE.Group();
  foreRPivot.position.set(0, -0.28, 0);
  const foreR = new THREE.Mesh(foreArmGeo, suitAccentMat);
  const fistR = new THREE.Mesh(fistGeo, skinMat);
  fistR.position.y = -0.3;
  foreRPivot.add(foreR, fistR);
  armRPivot.add(armRUpper, foreRPivot);
  torsoPivot.add(armRPivot);

  // Legs
  const thighGeo = new THREE.BoxGeometry(0.17, 0.44, 0.18);
  thighGeo.translate(0, -0.2, 0);
  const shinGeo = new THREE.BoxGeometry(0.14, 0.42, 0.15);
  shinGeo.translate(0, -0.2, 0);
  const bootGeo = new THREE.BoxGeometry(0.15, 0.11, 0.26);
  bootGeo.translate(0, -0.04, -0.04);

  const legLPivot = new THREE.Group();
  legLPivot.position.set(-0.12, -0.04, 0);
  const thighL = new THREE.Mesh(thighGeo, bodyMat);
  const kneeLPivot = new THREE.Group();
  kneeLPivot.position.set(0, -0.42, 0);
  const shinL = new THREE.Mesh(shinGeo, suitAccentMat);
  const bootL = new THREE.Mesh(bootGeo, capeMat);
  bootL.position.y = -0.4;
  kneeLPivot.add(shinL, bootL);
  legLPivot.add(thighL, kneeLPivot);
  hips.add(legLPivot);

  const legRPivot = new THREE.Group();
  legRPivot.position.set(0.12, -0.04, 0);
  const thighR = new THREE.Mesh(thighGeo, bodyMat);
  const kneeRPivot = new THREE.Group();
  kneeRPivot.position.set(0, -0.42, 0);
  const shinR = new THREE.Mesh(shinGeo, suitAccentMat);
  const bootR = new THREE.Mesh(bootGeo, capeMat);
  bootR.position.y = -0.4;
  kneeRPivot.add(shinR, bootR);
  legRPivot.add(thighR, kneeRPivot);
  hips.add(legRPivot);

  // Heel boost aura pads (used instead of tire flames visually, subtle energy heels)
  const heelGlowGeo = new THREE.SphereGeometry(0.09, 10, 8);
  const heelGlowL = new THREE.Mesh(heelGlowGeo, visorMat);
  heelGlowL.position.set(0, -0.44, 0.08);
  kneeLPivot.add(heelGlowL);
  const heelGlowR = new THREE.Mesh(heelGlowGeo, visorMat);
  heelGlowR.position.set(0, -0.44, 0.08);
  kneeRPivot.add(heelGlowR);

  disposables.push(
    pelvisGeo,
    beltGeo,
    torsoGeo,
    chestPlateGeo,
    capeGeo,
    neckGeo,
    headGeo,
    hairGeo,
    visorGeo,
    upperArmGeo,
    foreArmGeo,
    fistGeo,
    thighGeo,
    shinGeo,
    bootGeo,
    heelGlowGeo,
  );

  // Dummy wheel pivots / spins & shared FX handles for engine compatibility
  const dummyPivots: [THREE.Group, THREE.Group, THREE.Group, THREE.Group] = [
    new THREE.Group(),
    new THREE.Group(),
    new THREE.Group(),
    new THREE.Group(),
  ];
  const dummySpins: [THREE.Group, THREE.Group, THREE.Group, THREE.Group] = [
    new THREE.Group(),
    new THREE.Group(),
    new THREE.Group(),
    new THREE.Group(),
  ];
  const steeringWheel = new THREE.Group();

  const flameMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const tireFlameTex = createTireFlameTexture();
  const tireFlameMat = new THREE.MeshBasicMaterial({
    map: tireFlameTex,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const sonicGroup = new THREE.Group();
  sonicGroup.visible = false;
  const sonicConeGeo = new THREE.ConeGeometry(1.7, 3.6, 22, 1, true);
  sonicConeGeo.rotateX(Math.PI / 2);
  const sonicConeMat = new THREE.MeshBasicMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.26,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const sonicCone = new THREE.Mesh(sonicConeGeo, sonicConeMat);
  sonicCone.position.set(0, 1.05, 0.8);
  const sonicRingGeo = new THREE.RingGeometry(0.95, 1.55, 24);
  const sonicRingMat = new THREE.MeshBasicMaterial({
    color: 0x7dd3fc,
    transparent: true,
    opacity: 0.38,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const sonicRing = new THREE.Mesh(sonicRingGeo, sonicRingMat);
  sonicRing.position.set(0, 1.05, -0.35);
  sonicGroup.add(sonicCone, sonicRing);
  root.add(sonicGroup);

  const hypersonicWakeGroup = new THREE.Group();
  hypersonicWakeGroup.visible = false;
  const hypersonicWakeMat = new THREE.MeshBasicMaterial({
    color: 0xbae6fd,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const wakeConeGeo = new THREE.ConeGeometry(2.4, 8.5, 20, 1, true);
  wakeConeGeo.rotateX(Math.PI / 2);
  const wakeMesh = new THREE.Mesh(wakeConeGeo, hypersonicWakeMat);
  wakeMesh.position.set(0, 1.05, 3.8);
  hypersonicWakeGroup.add(wakeMesh);
  root.add(hypersonicWakeGroup);

  const windTrailsGroup = new THREE.Group();
  windTrailsGroup.visible = false;
  const windTrailMat = new THREE.MeshBasicMaterial({
    color: 0xf8fafc,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const windRibbonGeo = new THREE.CylinderGeometry(0.02, 0.02, 4.2, 6);
  windRibbonGeo.rotateX(Math.PI / 2);
  for (const [wx, wy] of [
    [-0.45, 1.25],
    [0.45, 1.25],
    [-0.3, 0.65],
    [0.3, 0.65],
  ]) {
    const wr = new THREE.Mesh(windRibbonGeo, windTrailMat);
    wr.position.set(wx, wy, 1.9);
    windTrailsGroup.add(wr);
  }
  root.add(windTrailsGroup);

  const bodyFireGroup = new THREE.Group();
  bodyFireGroup.visible = false;
  const bodyFireMat = new THREE.MeshBasicMaterial({
    map: tireFlameTex,
    color: 0xff8a1f,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const fireSphereGeo = new THREE.SphereGeometry(0.85, 14, 10);
  fireSphereGeo.scale(0.85, 1.35, 1.1);
  const fireShell = new THREE.Mesh(fireSphereGeo, bodyFireMat);
  fireShell.position.set(0, 1.05, 0);
  bodyFireGroup.add(fireShell);
  root.add(bodyFireGroup);

  const fireSmokeAuraGroup = new THREE.Group();
  fireSmokeAuraGroup.visible = false;
  const vortexTex = createVortexFireTexture();
  const fireSmokeAuraMat = new THREE.MeshBasicMaterial({
    map: vortexTex,
    color: 0xffffff,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const auraRingGeo = new THREE.TorusGeometry(0.95, 0.14, 8, 22);
  const auraRing = new THREE.Mesh(auraRingGeo, fireSmokeAuraMat);
  auraRing.position.set(0, 1.05, 0);
  fireSmokeAuraGroup.add(auraRing);
  root.add(fireSmokeAuraGroup);

  const spaceWarpGroup = new THREE.Group();
  spaceWarpGroup.visible = false;
  const spaceWarpUniforms = {
    uTime: { value: 0 },
    uIntensity: { value: 0 },
  };
  const warpMat = new THREE.ShaderMaterial({
    uniforms: spaceWarpUniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      uniform float uTime;
      uniform float uIntensity;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform float uIntensity;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      void main() {
        float fresnel = pow(1.0 - abs(dot(normalize(vNormalW), normalize(vViewDir))), 2.2);
        gl_FragColor = vec4(vec3(0.32, 0.82, 1.0), clamp(fresnel * 0.34 * uIntensity, 0.0, 0.35));
      }
    `,
  });
  const warpGeo = new THREE.SphereGeometry(1.45, 16, 12);
  warpGeo.scale(0.85, 1.25, 1.15);
  const warpDome = new THREE.Mesh(warpGeo, warpMat);
  warpDome.position.set(0, 1.05, 0);
  spaceWarpGroup.add(warpDome);
  root.add(spaceWarpGroup);

  const headlightSpot = new THREE.SpotLight(0x38bdf8, 0, 80, Math.PI / 5, 0.45, 1.2);
  headlightSpot.position.set(0, 1.55, -0.2);
  const headlightTarget = new THREE.Object3D();
  headlightTarget.position.set(0, 0.25, -24);
  chassisGroup.add(headlightSpot, headlightTarget);
  headlightSpot.target = headlightTarget;

  disposables.push(
    flameMat,
    tireFlameTex,
    tireFlameMat,
    sonicConeGeo,
    sonicConeMat,
    sonicRingGeo,
    sonicRingMat,
    hypersonicWakeMat,
    wakeConeGeo,
    windTrailMat,
    windRibbonGeo,
    bodyFireMat,
    fireSphereGeo,
    vortexTex,
    fireSmokeAuraMat,
    auraRingGeo,
    warpMat,
    warpGeo,
  );

  const baseEnvInt = bodyMat.envMapIntensity;
  let runPhase = 0;

  return {
    root,
    chassisGroup,
    wheelPivots: dummyPivots,
    wheelSpins: dummySpins,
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
    cockpitHiddenObjects: [],
    setUltraPbr: (enabled, scaleFactor) => {
      bodyMat.envMapIntensity = enabled ? baseEnvInt * (1.4 * scaleFactor) : baseEnvInt;
      bodyMat.needsUpdate = true;
    },
    setHumanPose: (speedKmh, grounded, steerAngle, dt) => {
      // Stride speed ramps from walk -> fast sprint up to 50,000 km/h,
      // then progressively slows down above 50,000 km/h to ultra slow-motion at 100,000 km/h!
      const strideRate = computeSuperHumanStrideRate(speedKmh);
      runPhase += strideRate * dt;

      if (!grounded) {
        // Dynamic superhero leap pose
        hips.position.y = 1.04;
        torsoPivot.rotation.set(-0.28, 0, -steerAngle * 0.25);
        headPivot.rotation.set(0.24, steerAngle * 0.35, 0);
        legLPivot.rotation.x = 0.85;
        kneeLPivot.rotation.x = -1.25;
        legRPivot.rotation.x = -0.35;
        kneeRPivot.rotation.x = -0.25;
        armLPivot.rotation.x = -0.95;
        foreLPivot.rotation.x = 0.55;
        armRPivot.rotation.x = 0.52;
        foreRPivot.rotation.x = 0.42;
        capePivot.rotation.x = 0.88;
        return;
      }

      if (speedKmh <= 0.4) {
        // Heroic idle stance
        const idleBreath = Math.sin(runPhase * 0.25 + performance.now() * 0.002) * 0.025;
        hips.position.y = 0.96 + idleBreath;
        torsoPivot.rotation.set(-0.04, 0, 0);
        headPivot.rotation.set(0.02, 0, 0);
        legLPivot.rotation.x = 0.05;
        kneeLPivot.rotation.x = -0.08;
        legRPivot.rotation.x = -0.05;
        kneeRPivot.rotation.x = -0.06;
        armLPivot.rotation.x = -0.08;
        foreLPivot.rotation.x = 0.22;
        armRPivot.rotation.x = 0.08;
        foreRPivot.rotation.x = 0.22;
        capePivot.rotation.x = 0.14 + idleBreath * 0.6;
        return;
      }

      // Walk -> Sprint -> Hyper-Speed Slow-Mo Stride
      const runIntensity = Math.min(1, speedKmh / 45);
      const leanForward = Math.min(0.46, 0.06 + runIntensity * 0.28 + Math.min(0.14, speedKmh / 20000));
      const swing = Math.sin(runPhase);
      const oppSwing = -swing;
      const amp = 0.42 + runIntensity * 0.68;

      hips.position.y = 0.94 + Math.abs(Math.cos(runPhase)) * (0.04 + runIntensity * 0.09);
      torsoPivot.rotation.set(-leanForward, swing * 0.14 * runIntensity, -steerAngle * 0.22);
      headPivot.rotation.set(leanForward * 0.72, steerAngle * 0.35, 0);

      legLPivot.rotation.x = swing * amp;
      kneeLPivot.rotation.x = Math.min(0, -0.22 - Math.max(0, oppSwing) * 1.05 * runIntensity);
      legRPivot.rotation.x = oppSwing * amp;
      kneeRPivot.rotation.x = Math.min(0, -0.22 - Math.max(0, swing) * 1.05 * runIntensity);

      armLPivot.rotation.x = oppSwing * amp * 0.9;
      foreLPivot.rotation.x = 0.55 + Math.max(0, -swing) * 0.65;
      armRPivot.rotation.x = swing * amp * 0.9;
      foreRPivot.rotation.x = 0.55 + Math.max(0, -oppSwing) * 0.65;

      capePivot.rotation.x = 0.3 + Math.min(1.05, speedKmh / 180) + Math.sin(runPhase * 2) * 0.08;
      void spec;
    },
    updateCockpitCluster: () => {},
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

/**
 * Sấm sét (Lightning Transformation Vehicle):
 * Player transforms into a hovering electric plasma orb firing jagged arcs around & down into the ground
 * while leaving a golden lightning trail behind during movement. 100,000 km/s max speed, 25,000 HP.
 */
function buildSamSetModel(
  spec: VehicleSpec,
  custom: VehicleCustomization,
): CarModelHandles {
  const disposables: { dispose: () => void }[] = [];
  const root = new THREE.Group();
  const chassisGroup = new THREE.Group();
  root.add(chassisGroup);

  const bodyMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(custom.bodyColor || '#fef08a'),
    emissive: 0xfacc15,
    emissiveIntensity: 3.2,
    roughness: 0.1,
    metalness: 0.2,
  });
  const baseBodyColor = new THREE.Color(custom.bodyColor || '#fef08a');
  const coreMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
  });
  const coronaMat = new THREE.MeshBasicMaterial({
    color: 0xfacc15,
    transparent: true,
    opacity: 0.55,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const outerFieldMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.28,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    wireframe: true,
  });
  const boltMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0.94,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const groundArcMat = new THREE.MeshBasicMaterial({
    color: 0xfacc15,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const trailMat = new THREE.MeshBasicMaterial({
    color: 0xfacc15,
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const brakeLightMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 2.0,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0x7dd3fc,
    emissiveIntensity: 3.0,
  });
  disposables.push(
    bodyMat,
    coreMat,
    coronaMat,
    outerFieldMat,
    boltMat,
    groundArcMat,
    trailMat,
    brakeLightMat,
    headlightMat,
  );

  // Hovering electric orb assembly
  const orbCenter = new THREE.Group();
  orbCenter.position.set(0, 1.18, 0);
  chassisGroup.add(orbCenter);

  const innerCoreGeo = new THREE.SphereGeometry(0.46, 18, 14);
  const innerCore = new THREE.Mesh(innerCoreGeo, coreMat);
  orbCenter.add(innerCore);

  const midOrbGeo = new THREE.SphereGeometry(0.72, 20, 16);
  const midOrb = new THREE.Mesh(midOrbGeo, bodyMat);
  orbCenter.add(midOrb);

  const coronaGeo = new THREE.SphereGeometry(1.06, 18, 14);
  const corona = new THREE.Mesh(coronaGeo, coronaMat);
  orbCenter.add(corona);

  const outerFieldGeo = new THREE.IcosahedronGeometry(1.22, 1);
  const outerField = new THREE.Mesh(outerFieldGeo, outerFieldMat);
  orbCenter.add(outerField);

  // Orbiting lightning ring arcs
  const ringGeo = new THREE.TorusGeometry(1.28, 0.045, 6, 28);
  const ringA = new THREE.Mesh(ringGeo, boltMat);
  const ringB = new THREE.Mesh(ringGeo, groundArcMat);
  ringA.rotation.x = Math.PI * 0.35;
  ringB.rotation.y = Math.PI * 0.42;
  orbCenter.add(ringA, ringB);

  // 16 jagged bolts shooting around orb & striking toward ground (zero per-frame alloc)
  const boltGeo = new THREE.BoxGeometry(0.055, 1.0, 0.055);
  const radialBolts: THREE.Mesh[] = [];
  for (let i = 0; i < 16; i++) {
    const b = new THREE.Mesh(boltGeo, i % 2 === 0 ? boltMat : groundArcMat);
    orbCenter.add(b);
    radialBolts.push(b);
  }

  // 8 Long World-Targeting Jagged Lightning Bolts (shoot outward both stationary & moving)
  const WORLD_BOLTS = 8;
  const BOLT_SEGS = 7; // 8 points -> 16 vertices per thick ribbon bolt
  const worldBolts: {
    mesh: THREE.Mesh;
    geo: THREE.BufferGeometry;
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
      color: b % 2 === 0 ? 0xfef08a : 0x7dd3fc,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    root.add(mesh);
    worldBolts.push({ mesh, geo, posArr, posAttr });
    disposables.push(geo, mat);
  }

  // Continuous Connected Golden Lightning Ribbon Trail behind orb (zero gaps!)
  const RIBBON_POINTS = 44;
  const ribbonVerts = new Float32Array(RIBBON_POINTS * 2 * 3);
  const ribbonIndices: number[] = [];
  for (let i = 0; i < RIBBON_POINTS - 1; i++) {
    const a = i * 2;
    ribbonIndices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  const ribbonGeo = new THREE.BufferGeometry();
  const ribbonPosAttr = new THREE.BufferAttribute(ribbonVerts, 3);
  ribbonPosAttr.setUsage(THREE.DynamicDrawUsage);
  ribbonGeo.setAttribute('position', ribbonPosAttr);
  ribbonGeo.setIndex(ribbonIndices);
  const ribbonMat = new THREE.MeshBasicMaterial({
    color: 0xfacc15,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const trailRibbon = new THREE.Mesh(ribbonGeo, ribbonMat);
  trailRibbon.frustumCulled = false;
  trailRibbon.visible = false;
  root.add(trailRibbon);

  // Pre-allocated world-space ring buffer for gapless ribbon trail
  const trailWorldX = new Float32Array(RIBBON_POINTS);
  const trailWorldY = new Float32Array(RIBBON_POINTS);
  const trailWorldZ = new Float32Array(RIBBON_POINTS);
  let trailInitialized = false;

  // 3 Explosive Shockwave Rings + Core Flash for 5.0s Cinematic Transformation Cutscene
  const shockRingGeo = new THREE.TorusGeometry(1.0, 0.08, 8, 36);
  const cutsceneRings: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial }[] = [];
  for (let r = 0; r < 3; r++) {
    const mat = new THREE.MeshBasicMaterial({
      color: r === 1 ? 0x38bdf8 : 0xfef08a,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(shockRingGeo, mat);
    mesh.position.set(0, 1.18, 0);
    mesh.visible = false;
    root.add(mesh);
    cutsceneRings.push({ mesh, mat });
    disposables.push(mat);
  }

  disposables.push(
    innerCoreGeo,
    midOrbGeo,
    coronaGeo,
    outerFieldGeo,
    ringGeo,
    boltGeo,
    ribbonGeo,
    ribbonMat,
    shockRingGeo,
  );

  // Shared FX scaffolding
  const dummyPivots: [THREE.Group, THREE.Group, THREE.Group, THREE.Group] = [
    new THREE.Group(),
    new THREE.Group(),
    new THREE.Group(),
    new THREE.Group(),
  ];
  const dummySpins: [THREE.Group, THREE.Group, THREE.Group, THREE.Group] = [
    new THREE.Group(),
    new THREE.Group(),
    new THREE.Group(),
    new THREE.Group(),
  ];
  const steeringWheel = new THREE.Group();

  const flameMat = new THREE.MeshBasicMaterial({
    color: 0xfacc15,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const tireFlameTex = createTireFlameTexture();
  const tireFlameMat = new THREE.MeshBasicMaterial({
    map: tireFlameTex,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const sonicGroup = new THREE.Group();
  sonicGroup.visible = false;
  const sonicConeGeo = new THREE.ConeGeometry(2.0, 4.4, 22, 1, true);
  sonicConeGeo.rotateX(Math.PI / 2);
  const sonicConeMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0.34,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const sonicCone = new THREE.Mesh(sonicConeGeo, sonicConeMat);
  sonicCone.position.set(0, 1.18, 0.9);
  const sonicRingGeo = new THREE.RingGeometry(1.1, 1.85, 24);
  const sonicRingMat = new THREE.MeshBasicMaterial({
    color: 0xfacc15,
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const sonicRing = new THREE.Mesh(sonicRingGeo, sonicRingMat);
  sonicRing.position.set(0, 1.18, -0.2);
  sonicGroup.add(sonicCone, sonicRing);
  root.add(sonicGroup);

  const hypersonicWakeGroup = new THREE.Group();
  hypersonicWakeGroup.visible = false;
  const hypersonicWakeMat = new THREE.MeshBasicMaterial({
    color: 0xfde047,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const wakeConeGeo = new THREE.ConeGeometry(2.8, 10.5, 20, 1, true);
  wakeConeGeo.rotateX(Math.PI / 2);
  const wakeMesh = new THREE.Mesh(wakeConeGeo, hypersonicWakeMat);
  wakeMesh.position.set(0, 1.18, 4.4);
  hypersonicWakeGroup.add(wakeMesh);
  root.add(hypersonicWakeGroup);

  const windTrailsGroup = new THREE.Group();
  windTrailsGroup.visible = false;
  const windTrailMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const windRibbonGeo = new THREE.CylinderGeometry(0.025, 0.025, 4.8, 6);
  windRibbonGeo.rotateX(Math.PI / 2);
  for (const [wx, wy] of [
    [-0.95, 1.3],
    [0.95, 1.3],
    [-0.65, 0.65],
    [0.65, 0.65],
  ]) {
    const wr = new THREE.Mesh(windRibbonGeo, windTrailMat);
    wr.position.set(wx, wy, 2.1);
    windTrailsGroup.add(wr);
  }
  root.add(windTrailsGroup);

  const bodyFireGroup = new THREE.Group();
  bodyFireGroup.visible = false;
  const bodyFireMat = new THREE.MeshBasicMaterial({
    map: tireFlameTex,
    color: 0xfacc15,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const fireOrbGeo = new THREE.SphereGeometry(1.38, 14, 10);
  const fireOrb = new THREE.Mesh(fireOrbGeo, bodyFireMat);
  fireOrb.position.set(0, 1.18, 0);
  bodyFireGroup.add(fireOrb);
  root.add(bodyFireGroup);

  const fireSmokeAuraGroup = new THREE.Group();
  fireSmokeAuraGroup.visible = false;
  const vortexTex = createVortexFireTexture();
  const fireSmokeAuraMat = new THREE.MeshBasicMaterial({
    map: vortexTex,
    color: 0xfef08a,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const auraRingGeo = new THREE.TorusGeometry(1.45, 0.16, 8, 22);
  const auraRing = new THREE.Mesh(auraRingGeo, fireSmokeAuraMat);
  auraRing.position.set(0, 1.18, 0);
  fireSmokeAuraGroup.add(auraRing);
  root.add(fireSmokeAuraGroup);

  const spaceWarpGroup = new THREE.Group();
  spaceWarpGroup.visible = false;
  const spaceWarpUniforms = {
    uTime: { value: 0 },
    uIntensity: { value: 0 },
  };
  const warpMat = new THREE.ShaderMaterial({
    uniforms: spaceWarpUniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      uniform float uTime;
      uniform float uIntensity;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform float uIntensity;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      void main() {
        float fresnel = pow(1.0 - abs(dot(normalize(vNormalW), normalize(vViewDir))), 2.2);
        gl_FragColor = vec4(vec3(1.0, 0.9, 0.25), clamp(fresnel * 0.42 * uIntensity, 0.0, 0.45));
      }
    `,
  });
  const warpGeo = new THREE.SphereGeometry(2.05, 16, 12);
  const warpDome = new THREE.Mesh(warpGeo, warpMat);
  warpDome.position.set(0, 1.18, 0);
  spaceWarpGroup.add(warpDome);
  root.add(spaceWarpGroup);

  const headlightSpot = new THREE.SpotLight(0xfef08a, 0, 140, Math.PI / 4, 0.45, 1.0);
  headlightSpot.position.set(0, 1.28, -0.2);
  const headlightTarget = new THREE.Object3D();
  headlightTarget.position.set(0, 0.2, -28);
  chassisGroup.add(headlightSpot, headlightTarget);
  headlightSpot.target = headlightTarget;

  disposables.push(
    flameMat,
    tireFlameTex,
    tireFlameMat,
    sonicConeGeo,
    sonicConeMat,
    sonicRingGeo,
    sonicRingMat,
    hypersonicWakeMat,
    wakeConeGeo,
    windTrailMat,
    windRibbonGeo,
    bodyFireMat,
    fireOrbGeo,
    vortexTex,
    fireSmokeAuraMat,
    auraRingGeo,
    warpMat,
    warpGeo,
  );

  return {
    root,
    chassisGroup,
    wheelPivots: dummyPivots,
    wheelSpins: dummySpins,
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
    cockpitHiddenObjects: [],
    setUltraPbr: (enabled, scaleFactor) => {
      bodyMat.emissiveIntensity = enabled ? 3.8 * scaleFactor : 3.2;
      bodyMat.needsUpdate = true;
    },
    setLightningPose: (
      speedKmh,
      elapsed,
      _moveDirX,
      _moveDirZ,
      _dt,
      worldTargets = null,
      targetCount = 0,
      cutsceneProgress = 0,
    ) => {
      const inCutscene = cutsceneProgress > 0 && cutsceneProgress < 1;
      const burstBoost = inCutscene ? Math.sin(cutsceneProgress * Math.PI) : 0;

      // Hover oscillation + high-voltage sphere spinning
      const pulse =
        1 +
        Math.sin(elapsed * 24) * 0.08 +
        Math.cos(elapsed * 41) * 0.04 +
        burstBoost * 0.65;
      const orbLocalY = 1.18 + Math.sin(elapsed * 7.5) * 0.08;
      orbCenter.position.y = orbLocalY;
      innerCore.scale.setScalar(pulse);
      corona.scale.setScalar(1.0 + Math.sin(elapsed * 32) * 0.14 + burstBoost * 0.95);
      coronaMat.opacity = Math.min(0.95, 0.46 + Math.sin(elapsed * 38) * 0.14 + burstBoost * 0.45);
      outerField.rotation.set(elapsed * 4.5, elapsed * 6.2, elapsed * 3.1);
      ringA.rotation.set(elapsed * 8.2, elapsed * 4.4, elapsed * 2.7);
      ringB.rotation.set(-elapsed * 5.6, elapsed * 9.1, -elapsed * 3.4);

      // 5s Explosive Cutscene Shockwave Rings
      for (let r = 0; r < cutsceneRings.length; r++) {
        const cr = cutsceneRings[r];
        if (!inCutscene) {
          cr.mesh.visible = false;
          continue;
        }
        cr.mesh.visible = true;
        const cycle = (cutsceneProgress * 2.4 + r * 0.33) % 1;
        const scale = 1.2 + cycle * 26.0;
        cr.mesh.scale.setScalar(scale);
        cr.mesh.rotation.set(Math.PI * 0.5 + r * 0.45, elapsed * (2.5 + r), r * 0.6);
        cr.mat.opacity = Math.max(0, (1 - cycle) * 0.85 * (1 - cutsceneProgress * 0.25));
      }

      // Close plasma bolts orbiting sphere
      for (let i = 0; i < radialBolts.length; i++) {
        const b = radialBolts[i];
        const flicker = Math.sin(elapsed * (35 + i * 7.3) + i * 1.91);
        const active = flicker > -0.35 || speedKmh > 120 || inCutscene;
        b.visible = active;
        if (!active) continue;

        const isGroundStrike = i >= 10;
        if (isGroundStrike) {
          const angle = elapsed * 9 + i * 1.047 + Math.sin(elapsed * 26 + i) * 0.45;
          const r = 0.72 + ((i * 37) % 10) * 0.13;
          b.position.set(Math.cos(angle) * r, -0.58 + (i % 2) * 0.06, Math.sin(angle) * r);
          b.rotation.set(
            Math.sin(elapsed * 42 + i) * 0.42,
            angle,
            Math.cos(elapsed * 38 + i) * 0.42,
          );
          b.scale.set(0.85, 1.15 + Math.abs(flicker) * 0.75, 0.85);
        } else {
          const theta = elapsed * 11.5 + i * 0.628;
          const phi = Math.sin(elapsed * 15 + i * 2.1) * 1.15;
          const r = 0.92 + Math.abs(flicker) * 0.48;
          b.position.set(
            Math.cos(theta) * Math.cos(phi) * r,
            Math.sin(phi) * r,
            Math.sin(theta) * Math.cos(phi) * r,
          );
          b.rotation.set(
            elapsed * 18 + i,
            theta + Math.sin(elapsed * 28) * 0.5,
            phi + Math.cos(elapsed * 24) * 0.5,
          );
          b.scale.set(0.75, 0.75 + Math.abs(flicker) * 1.1, 0.75);
        }
      }

      // 8 Long World-Targeting Jagged Lightning Bolts (shoot to poles, roads, NPC cars & buildings both stationary & moving!)
      const rootX = root.position.x;
      const rootY = root.position.y;
      const rootZ = root.position.z;
      const ry = root.rotation.y;
      const cosR = Math.cos(ry);
      const sinR = Math.sin(ry);

      for (let b = 0; b < WORLD_BOLTS; b++) {
        const bolt = worldBolts[b];
        const flickerSeed = Math.floor(elapsed * 24 + b * 2.7);
        const pulseGate = Math.sin(elapsed * (18 + b * 5.3) + b * 1.7);
        if (pulseGate < -0.55 && !inCutscene && speedKmh < 5) {
          bolt.mesh.visible = false;
          continue;
        }
        bolt.mesh.visible = true;

        let localTx = 0;
        let localTy = 0;
        let localTz = 0;
        if (worldTargets && targetCount > 0 && b < targetCount + 2) {
          const tIdx = (b + (flickerSeed % targetCount)) % targetCount;
          const wdx = worldTargets[tIdx * 3] - rootX;
          const wdy = worldTargets[tIdx * 3 + 1] - rootY;
          const wdz = worldTargets[tIdx * 3 + 2] - rootZ;
          localTx = wdx * cosR - wdz * sinR;
          localTy = wdy;
          localTz = wdx * sinR + wdz * cosR;
        } else {
          // Strike surrounding road/ground/sky arcs around the lightning sphere
          const angle = b * (Math.PI * 2 / WORLD_BOLTS) + Math.sin(flickerSeed * 1.7 + b) * 0.75;
          const reach = (inCutscene ? 32 : 16) + ((flickerSeed * 19 + b * 11) % 24);
          localTx = Math.cos(angle) * reach;
          localTz = Math.sin(angle) * reach;
          localTy = b % 3 === 0 ? 12 + ((flickerSeed + b) % 10) : 0.05;
        }

        const arr = bolt.posArr;
        const halfThickBase = inCutscene ? 0.24 : 0.14;
        for (let s = 0; s <= BOLT_SEGS; s++) {
          const t = s / BOLT_SEGS;
          const midMask = Math.sin(t * Math.PI);
          const jx = s === 0 || s === BOLT_SEGS ? 0 : Math.sin(flickerSeed * 12.7 + s * 4.3 + b * 9.1) * 1.85 * midMask;
          const jy = s === 0 || s === BOLT_SEGS ? 0 : Math.cos(flickerSeed * 9.3 + s * 6.1 + b * 3.7) * 1.35 * midMask;
          const jz = s === 0 || s === BOLT_SEGS ? 0 : Math.sin(flickerSeed * 7.1 + s * 5.7 + b * 6.4) * 1.85 * midMask;

          const px = localTx * t + jx;
          const py = orbLocalY + (localTy - orbLocalY) * t + jy;
          const pz = localTz * t + jz;
          const w = halfThickBase * (1 - t * 0.45);
          const vOff = s * 6;
          arr[vOff] = px - w;
          arr[vOff + 1] = py + w * 0.65;
          arr[vOff + 2] = pz;
          arr[vOff + 3] = px + w;
          arr[vOff + 4] = py - w * 0.65;
          arr[vOff + 5] = pz;
        }
        bolt.posAttr.needsUpdate = true;
      }

      // Continuous Connected Golden Ribbon Trail (ring buffer transformed from world -> root local!)
      const wyOrb = rootY + orbLocalY;
      if (!trailInitialized) {
        trailInitialized = true;
        for (let i = 0; i < RIBBON_POINTS; i++) {
          trailWorldX[i] = rootX;
          trailWorldY[i] = wyOrb;
          trailWorldZ[i] = rootZ;
        }
      }

      if (speedKmh < 1.5) {
        trailRibbon.visible = false;
        for (let i = 0; i < RIBBON_POINTS; i++) {
          trailWorldX[i] = rootX;
          trailWorldY[i] = wyOrb;
          trailWorldZ[i] = rootZ;
        }
      } else {
        trailRibbon.visible = true;
        const moveDist = Math.hypot(rootX - trailWorldX[0], rootZ - trailWorldZ[0]);
        if (moveDist > 0.08) {
          for (let i = RIBBON_POINTS - 1; i > 0; i--) {
            trailWorldX[i] = trailWorldX[i - 1];
            trailWorldY[i] = trailWorldY[i - 1];
            trailWorldZ[i] = trailWorldZ[i - 1];
          }
          trailWorldX[0] = rootX;
          trailWorldY[0] = wyOrb;
          trailWorldZ[0] = rootZ;
        } else {
          // Showcase / very high-speed fallback so ribbon stretches seamlessly behind +Z
          const tailStep = Math.min(2.2, 0.38 + Math.log10(1 + speedKmh) * 0.22);
          for (let i = 0; i < RIBBON_POINTS; i++) {
            const backDist = i * tailStep;
            trailWorldX[i] = rootX + sinR * backDist;
            trailWorldY[i] = wyOrb;
            trailWorldZ[i] = rootZ + cosR * backDist;
          }
        }

        const halfWidthMax = 0.44 + Math.min(0.45, Math.log10(1 + speedKmh) * 0.07);
        for (let i = 0; i < RIBBON_POINTS; i++) {
          const tNorm = i / (RIBBON_POINTS - 1);
          const dxW = trailWorldX[i] - rootX;
          const dyW = trailWorldY[i] - rootY;
          const dzW = trailWorldZ[i] - rootZ;

          let lx = dxW * cosR - dzW * sinR;
          let ly = dyW;
          let lz = dxW * sinR + dzW * cosR;
          if (i > 0) {
            lx += Math.sin(elapsed * 38 - i * 0.72) * (0.14 + tNorm * 0.55);
            ly += Math.cos(elapsed * 32 - i * 0.64) * (0.08 + tNorm * 0.22);
          }

          const hw = halfWidthMax * (1 - tNorm * 0.9);
          const vOff = i * 6;
          ribbonVerts[vOff] = lx - hw;
          ribbonVerts[vOff + 1] = ly + hw * 0.28;
          ribbonVerts[vOff + 2] = lz;
          ribbonVerts[vOff + 3] = lx + hw;
          ribbonVerts[vOff + 4] = ly - hw * 0.28;
          ribbonVerts[vOff + 5] = lz;
        }
        ribbonPosAttr.needsUpdate = true;
      }
      void spec;
    },
    updateCockpitCluster: () => {},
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
