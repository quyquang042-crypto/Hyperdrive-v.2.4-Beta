import * as THREE from 'three';
import { ObstacleBox } from './physics';
import {
  computeLoadingSpeedProfile,
  LoadingSpeedProfile,
  StaggeredAssetLoader,
  StaggeredTask,
} from './staggeredLoader';
import { isNsGreenLight } from './trafficSystem';
import { MapId } from './types';
import { BoundedLruCache, CellOffset, sortCellOffsetsByVelocity } from './worldCache';
import {
  getCaveFloorElevation,
  getCaveSectionInfo,
  getCityDistrict,
  getFrontierBlend,
  getGroundHeight,
  getHorizonRiverCenterZ,
  getMapWindingRoadX,
  getMountainClimbElevation,
  getNearestHighwayLine,
  getNeonPassElevation,
  getRawTerrainHeight,
  getSerpentCanyonElevation,
  getWhiteBrickWeight,
  getWindingRoadSlopeScale,
  hasGuardrailAt,
  HIGHWAY_GRID_SPACING,
  isDeepFrontier,
  isHorizonRiverBridge,
  isInCityDistrict,
  isMountainClear,
  isWindingRoadClear,
  queryRoad,
  queryWater,
  ROAD_SEGMENTS,
} from './worldData';
import {
  getCosmicDeckElevation,
  getCosmicRoadCenterX,
  getCosmicRoadTangentHeading,
  isInsideCosmicEnergyTunnel,
  queryCosmicLowGravity,
} from './cosmicFrontier';

interface StagedInstancedPool {
  mesh: THREE.InstancedMesh;
  capacity: number;
  count: number;
  matrices: Float32Array;
  colors: Float32Array | null;
}

const enum PoolId {
  WaterTile = 0,
  CityAvenue = 1,
  Guardrail = 2,
  Reflector = 3,
  Building = 4,
  Residential = 5,
  CommercialWing = 6,
  Spire = 7,
  Billboard = 8,
  Waterfall = 9,
  TlPole = 10,
  TlNsLens = 11,
  TlEwLens = 12,
  Bollard = 13,
  Pole = 14,
  LampHead = 15,
  Sign = 16,
  Gantry = 17,
  GantryLeg = 18,
  TreeTrunk = 19,
  TreeCrown = 20,
  Bush = 21,
  Rock = 22,
  Mesa = 23,
  Cactus = 24,
  Pylon = 25,
  MegaHouse = 26,
  AncientTrunk = 27,
  AncientCrown = 28,
  AnomalyMonolith = 29,
  AnomalyRing = 30,
  FrontierTrim = 31,
  WindTurbineTower = 32,
  RadioTower = 33,
  RoadsideKiosk = 34,
  TrailCabin = 35,
  Milepost = 36,
  CaveArch = 37,
  CaveWall = 38,
  CaveCeiling = 39,
  CaveCrystal = 40,
  COUNT = 41,
}

const FIRST_SCENIC_POOL = PoolId.Building;
const SCRATCH_CAP_PER_POOL = 84;

interface CellPoolSlice {
  poolId: PoolId;
  count: number;
  matrices: Float32Array;
  colors: Float32Array | null;
}

interface StreamCellData {
  entries: CellPoolSlice[];
  obstacles: ObstacleBox[];
}

interface Lod0MountainCell {
  peakMat: Float32Array;
  peakColorHex: number;
  variant: 0 | 1;
  snowMat: Float32Array | null;
  hitbox: ObstacleBox;
}

interface Lod1MountainCell {
  mx: number;
  mz: number;
  mat: Float32Array;
  variant: 0 | 1;
  hitbox: ObstacleBox;
}

export function computeMountainHitbox(
  mx: number,
  mz: number,
  radX: number,
  radZ: number,
  yaw: number,
  baseY: number,
  height: number,
): ObstacleBox {
  const cosY = Math.abs(Math.cos(yaw));
  const sinY = Math.abs(Math.sin(yaw));
  const rotHalfW = Math.hypot(radX * cosY, radZ * sinY);
  const rotHalfD = Math.hypot(radX * sinY, radZ * cosY);
  return {
    x: mx,
    z: mz,
    halfW: rotHalfW * 0.94,
    halfD: rotHalfD * 0.94,
    minY: Math.min(baseY - 40, -140),
    maxY: baseY + height + 20,
    isMountain: true,
    radX,
    radZ,
    yaw,
    baseY,
    topY: baseY + height,
  };
}

function createStagedPool(mesh: THREE.InstancedMesh, withColor = false): StagedInstancedPool {
  const capacity = mesh.instanceMatrix.count;
  if (withColor && !mesh.instanceColor) {
    mesh.setColorAt(0, new THREE.Color(0xffffff));
  }
  return {
    mesh,
    capacity,
    count: 0,
    matrices: new Float32Array(capacity * 16),
    colors: withColor ? new Float32Array(capacity * 3) : null,
  };
}

function writeYMatrixToArray(
  out: Float32Array,
  elemOffset: number,
  x: number,
  y: number,
  z: number,
  yaw: number,
  sx: number,
  sy: number,
  sz: number,
): void {
  const c = yaw === 0 ? 1 : Math.cos(yaw);
  const s = yaw === 0 ? 0 : Math.sin(yaw);
  out[elemOffset] = c * sx;
  out[elemOffset + 1] = 0;
  out[elemOffset + 2] = -s * sx;
  out[elemOffset + 3] = 0;
  out[elemOffset + 4] = 0;
  out[elemOffset + 5] = sy;
  out[elemOffset + 6] = 0;
  out[elemOffset + 7] = 0;
  out[elemOffset + 8] = s * sz;
  out[elemOffset + 9] = 0;
  out[elemOffset + 10] = c * sz;
  out[elemOffset + 11] = 0;
  out[elemOffset + 12] = x;
  out[elemOffset + 13] = y;
  out[elemOffset + 14] = z;
  out[elemOffset + 15] = 1;
}

function writeEulerMatrixToArray(
  out: Float32Array,
  elemOffset: number,
  x: number,
  y: number,
  z: number,
  rx: number,
  ry: number,
  rz: number,
  sx: number,
  sy: number,
  sz: number,
): void {
  const cx = Math.cos(rx);
  const sxr = Math.sin(rx);
  const cy = Math.cos(ry);
  const syr = Math.sin(ry);
  const cz = Math.cos(rz);
  const szr = Math.sin(rz);
  const ae = cz * cy;
  const af = cz * syr * sxr - szr * cx;
  const ag = cz * syr * cx + szr * sxr;
  const be = szr * cy;
  const bf = szr * syr * sxr + cz * cx;
  const bg = szr * syr * cx - cz * sxr;

  out[elemOffset] = ae * sx;
  out[elemOffset + 1] = be * sx;
  out[elemOffset + 2] = -syr * sx;
  out[elemOffset + 3] = 0;
  out[elemOffset + 4] = af * sy;
  out[elemOffset + 5] = bf * sy;
  out[elemOffset + 6] = cy * sxr * sy;
  out[elemOffset + 7] = 0;
  out[elemOffset + 8] = ag * sz;
  out[elemOffset + 9] = bg * sz;
  out[elemOffset + 10] = cy * cx * sz;
  out[elemOffset + 11] = 0;
  out[elemOffset + 12] = x;
  out[elemOffset + 13] = y;
  out[elemOffset + 14] = z;
  out[elemOffset + 15] = 1;
}

function writeYInstanced(
  mesh: THREE.InstancedMesh,
  index: number,
  x: number,
  y: number,
  z: number,
  yaw: number,
  sx: number,
  sy: number,
  sz: number,
): void {
  writeYMatrixToArray(mesh.instanceMatrix.array as Float32Array, index * 16, x, y, z, yaw, sx, sy, sz);
}

function writeEulerInstanced(
  mesh: THREE.InstancedMesh,
  index: number,
  x: number,
  y: number,
  z: number,
  rx: number,
  ry: number,
  rz: number,
  sx: number,
  sy: number,
  sz: number,
): void {
  writeEulerMatrixToArray(
    mesh.instanceMatrix.array as Float32Array,
    index * 16,
    x,
    y,
    z,
    rx,
    ry,
    rz,
    sx,
    sy,
    sz,
  );
}

function stageYTransform(
  pool: StagedInstancedPool,
  x: number,
  y: number,
  z: number,
  yaw: number,
  sx: number,
  sy: number,
  sz: number,
  colorHex?: number,
): boolean {
  if (pool.count >= pool.capacity) return false;
  const idx = pool.count;
  writeYMatrixToArray(pool.matrices, idx * 16, x, y, z, yaw, sx, sy, sz);
  if (pool.colors && colorHex !== undefined) {
    const ci = idx * 3;
    pool.colors[ci] = ((colorHex >> 16) & 255) / 255;
    pool.colors[ci + 1] = ((colorHex >> 8) & 255) / 255;
    pool.colors[ci + 2] = (colorHex & 255) / 255;
  }
  pool.count++;
  return true;
}

function stageEulerTransform(
  pool: StagedInstancedPool,
  x: number,
  y: number,
  z: number,
  rx: number,
  ry: number,
  rz: number,
  sx: number,
  sy: number,
  sz: number,
  colorHex?: number,
): boolean {
  if (pool.count >= pool.capacity) return false;
  const idx = pool.count;
  writeEulerMatrixToArray(pool.matrices, idx * 16, x, y, z, rx, ry, rz, sx, sy, sz);
  if (pool.colors && colorHex !== undefined) {
    const ci = idx * 3;
    pool.colors[ci] = ((colorHex >> 16) & 255) / 255;
    pool.colors[ci + 1] = ((colorHex >> 8) & 255) / 255;
    pool.colors[ci + 2] = (colorHex & 255) / 255;
  }
  pool.count++;
  return true;
}

function stageMatrix16(
  pool: StagedInstancedPool,
  mat16: Float32Array,
  color?: THREE.Color,
): boolean {
  if (pool.count >= pool.capacity) return false;
  const idx = pool.count;
  pool.matrices.set(mat16, idx * 16);
  if (pool.colors && color) {
    const ci = idx * 3;
    pool.colors[ci] = color.r;
    pool.colors[ci + 1] = color.g;
    pool.colors[ci + 2] = color.b;
  }
  pool.count++;
  return true;
}

function blitPoolSlice(
  pool: StagedInstancedPool,
  count: number,
  matrices: Float32Array,
  colors: Float32Array | null,
): number {
  const avail = pool.capacity - pool.count;
  if (avail <= 0 || count <= 0) return 0;
  const n = count <= avail ? count : avail;
  pool.matrices.set(matrices.subarray(0, n * 16), pool.count * 16);
  if (pool.colors && colors) {
    pool.colors.set(colors.subarray(0, n * 3), pool.count * 3);
  }
  pool.count += n;
  return n;
}

function commitStagedPool(pool: StagedInstancedPool): void {
  const had = pool.mesh.count > 0;
  if (pool.count > 0) {
    (pool.mesh.instanceMatrix.array as Float32Array).set(
      pool.matrices.subarray(0, pool.count * 16),
    );
    if (pool.colors && pool.mesh.instanceColor) {
      (pool.mesh.instanceColor.array as Float32Array).set(
        pool.colors.subarray(0, pool.count * 3),
      );
    }
  }
  pool.mesh.count = pool.count;
  if (pool.count > 0 || had) {
    pool.mesh.instanceMatrix.clearUpdateRanges();
    if (pool.count > 0) {
      pool.mesh.instanceMatrix.addUpdateRange(0, pool.count * 16);
    }
    pool.mesh.instanceMatrix.needsUpdate = true;
    if (pool.colors && pool.mesh.instanceColor) {
      pool.mesh.instanceColor.clearUpdateRanges();
      if (pool.count > 0) {
        pool.mesh.instanceColor.addUpdateRange(0, pool.count * 3);
      }
      pool.mesh.instanceColor.needsUpdate = true;
    }
  }
}

const SPATIAL_CELL = 250;
const STREAM_CELL = 250;
const STREAM_RADIUS = 3; // 7x7 grid = 1,750m x 1,750m active prop/city streaming
const MOUNTAIN_CELL = 500;
const MOUNTAIN_RADIUS = 6; // ±3,250m LOD 0 mountain grid (zero inner hole!)
const DISTANT_CELL = 1000;
const DISTANT_RADIUS = 6; // ±6,000m LOD 1 horizon mountain ring

const _fastMat = new THREE.Matrix4();
const _color = new THREE.Color();
const _greenHex = new THREE.Color(0x22c55e);
const _redHex = new THREE.Color(0xef4444);

const _fastEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const _fastQuat = new THREE.Quaternion();
const _fastPos = new THREE.Vector3();
const _fastScale = new THREE.Vector3();

function setYTransformMatrix(
  x: number,
  y: number,
  z: number,
  yaw: number,
  sx: number,
  sy: number,
  sz: number,
): THREE.Matrix4 {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const e = _fastMat.elements;
  e[0] = c * sx;
  e[1] = 0;
  e[2] = -s * sx;
  e[3] = 0;
  e[4] = 0;
  e[5] = sy;
  e[6] = 0;
  e[7] = 0;
  e[8] = s * sz;
  e[9] = 0;
  e[10] = c * sz;
  e[11] = 0;
  e[12] = x;
  e[13] = y;
  e[14] = z;
  e[15] = 1;
  return _fastMat;
}

function setEulerTransformMatrix(
  x: number,
  y: number,
  z: number,
  pitch: number,
  yaw: number,
  roll: number,
  sx: number,
  sy: number,
  sz: number,
): THREE.Matrix4 {
  _fastEuler.set(pitch, yaw, roll, 'YXZ');
  _fastQuat.setFromEuler(_fastEuler);
  _fastPos.set(x, y, z);
  _fastScale.set(sx, sy, sz);
  _fastMat.compose(_fastPos, _fastQuat, _fastScale);
  return _fastMat;
}

const CITY_BUILDING_PALETTE = [
  0xdbeafe, 0x94a3b8, 0xcbd5e1, 0xbae6fd, 0xe2e8f0, 0x7dd3fc, 0xa5b4fc, 0xfef3c7,
];
const RESIDENTIAL_PALETTE = [0xd6d3d1, 0xe2e8f0, 0xfef3c7, 0xcbd5e1, 0x94a3b8];
const BILLBOARD_PALETTE = [0x22d3ee, 0xf59e0b, 0x38bdf8, 0xf43f5e, 0xa78bfa];

function createAsphaltTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#24252a';
  ctx.fillRect(0, 0, 256, 512);

  // Subtle asphalt aggregate grain for tactile optic flow
  for (let i = 0; i < 1600; i++) {
    const v = 30 + Math.floor(Math.random() * 26);
    ctx.fillStyle = `rgb(${v},${v},${v + 2})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 512, 2, 2);
  }

  // Alternating shoulder rumble ticks (every 4m on 32m repeat tile) for dead-on ground speed perception
  for (let y = 0; y < 512; y += 64) {
    ctx.fillStyle = (y / 64) % 2 === 0 ? '#f8fafc' : '#334155';
    ctx.fillRect(1, y, 7, 36);
    ctx.fillRect(248, y, 7, 36);
  }

  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(10, 0, 5, 512);
  ctx.fillRect(241, 0, 5, 512);

  // Crisp 8m highway dash cycle (4 dashes per 32m tile, 4.2m painted / 3.8m gap)
  ctx.fillStyle = '#f4f4f5';
  for (let y = 16; y < 512; y += 128) {
    ctx.fillRect(62, y, 5, 68);
    ctx.fillRect(96, y, 5, 68);
    ctx.fillRect(156, y, 5, 68);
    ctx.fillRect(190, y, 5, 68);
  }
  // Subtle transverse asphalt expansion seams every 16m
  ctx.fillStyle = 'rgba(15,15,18,0.45)';
  ctx.fillRect(15, 128, 226, 2);
  ctx.fillRect(15, 384, 226, 2);

  ctx.fillStyle = '#fbbf24';
  ctx.fillRect(125, 0, 3, 512);
  ctx.fillRect(130, 0, 3, 512);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createRunwayTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#1f2937';
  ctx.fillRect(0, 0, 256, 512);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(8, 0, 6, 512);
  ctx.fillRect(242, 0, 6, 512);
  for (let y = 20; y < 512; y += 80) {
    ctx.fillRect(123, y, 10, 48);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createSkyscraperTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  // Graduated anodized steel & glass curtain-wall base (brighter skyward reflection)
  const bg = ctx.createLinearGradient(0, 0, 0, 512);
  bg.addColorStop(0, '#334155');
  bg.addColorStop(0.35, '#1e293b');
  bg.addColorStop(0.75, '#141b28');
  bg.addColorStop(1, '#0b1019');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 512);

  // Subtle diagonal glass sky-reflection sheen
  const sheen = ctx.createLinearGradient(0, 0, 256, 360);
  sheen.addColorStop(0, 'rgba(186,230,253,0.16)');
  sheen.addColorStop(0.35, 'rgba(56,189,248,0.06)');
  sheen.addColorStop(0.65, 'rgba(255,255,255,0.0)');
  sheen.addColorStop(1, 'rgba(148,163,184,0.10)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, 256, 512);

  // Recessed floor bands with selective realistic lit office clusters
  for (let row = 0; row < 32; row++) {
    const y = row * 16;
    const isMechFloor = row % 10 === 9;
    const isCrownBand = row === 0;
    // Spandrel structural floor plate
    ctx.fillStyle = isMechFloor ? '#0f172a' : '#263244';
    ctx.fillRect(0, y, 256, isMechFloor ? 16 : 4);
    if (isMechFloor) {
      // Vent louver slits on mechanical sky-lobby floor
      ctx.fillStyle = '#334155';
      for (let vx = 4; vx < 252; vx += 8) {
        ctx.fillRect(vx, y + 4, 4, 8);
      }
      continue;
    }
    if (isCrownBand) {
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(0, y + 5, 256, 4);
      continue;
    }
    const floorSeed = Math.sin(row * 19.37) * 43758.5453;
    const floorActive = floorSeed - Math.floor(floorSeed);
    for (let col = 0; col < 16; col++) {
      const x = col * 16;
      const cellS = Math.sin(row * 31.7 + col * 11.3) * 43758.5453;
      const r = cellS - Math.floor(cellS);
      if (r < 0.24 + floorActive * 0.28) {
        ctx.fillStyle =
          r < 0.08
            ? '#fef08a'
            : r < 0.22
              ? '#bae6fd'
              : r < 0.34
                ? '#7dd3fc'
                : '#e2e8f0';
      } else {
        ctx.fillStyle = r > 0.72 ? '#1e3a5f' : '#0f172a';
      }
      ctx.fillRect(x + 2, y + 5, 12, 9);
    }
  }
  // Crisp vertical structural mullions
  ctx.fillStyle = 'rgba(15,23,42,0.72)';
  for (let x = 0; x < 256; x += 32) {
    ctx.fillRect(x, 0, 3, 512);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createResidentialTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const bg = ctx.createLinearGradient(0, 0, 0, 256);
  bg.addColorStop(0, '#e2e8f0');
  bg.addColorStop(1, '#cbd5e1');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 256);
  // Concrete slab ledges & vertical architectural pilasters
  ctx.fillStyle = '#94a3b8';
  for (let y = 0; y < 256; y += 32) {
    ctx.fillRect(0, y, 256, 4);
  }
  ctx.fillStyle = '#b6c0cc';
  for (let x = 0; x < 256; x += 64) {
    ctx.fillRect(x, 0, 5, 256);
  }
  // Recessed luxury balcony glazing with warm interior glows
  for (let row = 0; row < 8; row++) {
    const y = row * 32 + 7;
    for (let col = 0; col < 8; col++) {
      const x = col * 32 + 6;
      const s = Math.sin(row * 17.3 + col * 23.1) * 43758.5453;
      const r = s - Math.floor(s);
      ctx.fillStyle = r > 0.44 ? '#fde68a' : r > 0.22 ? '#334155' : '#1e293b';
      ctx.fillRect(x, y, 20, 17);
      // Balcony glass railing shadow strip
      ctx.fillStyle = 'rgba(15,23,42,0.55)';
      ctx.fillRect(x - 1, y + 18, 22, 4);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createCommercialTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const bg = ctx.createLinearGradient(0, 0, 0, 256);
  bg.addColorStop(0, '#1e293b');
  bg.addColorStop(1, '#0f172a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 256);
  // Horizontal brushed aluminum ribbon fins + reflective glass bands
  for (let row = 0; row < 10; row++) {
    const y = row * 25 + 4;
    ctx.fillStyle = '#475569';
    ctx.fillRect(0, y - 3, 256, 3);
    for (let col = 0; col < 8; col++) {
      const x = col * 32 + 3;
      const s = Math.sin(row * 29.7 + col * 13.9) * 43758.5453;
      const g = s - Math.floor(s);
      ctx.fillStyle =
        g > 0.68 ? '#38bdf8' : g > 0.42 ? '#0c4a6e' : g > 0.2 ? '#fef08a' : '#172554';
      ctx.fillRect(x, y, 26, 17);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createMegaHouseTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#d6d3d1';
  ctx.fillRect(0, 0, 256, 128);
  // Structural travertine pilasters
  ctx.fillStyle = '#78716c';
  for (let x = 0; x < 256; x += 32) {
    ctx.fillRect(x, 0, 5, 128);
  }
  // Wide panoramic illuminated glazing rows
  for (let y = 12; y < 118; y += 28) {
    ctx.fillStyle = '#292524';
    ctx.fillRect(0, y - 3, 256, 3);
    for (let x = 8; x < 248; x += 32) {
      ctx.fillStyle = Math.random() > 0.28 ? '#fed7aa' : '#1e293b';
      ctx.fillRect(x, y, 22, 18);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createWhiteBrickTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#e5e7eb';
  ctx.fillRect(0, 0, 128, 128);
  const rows = 8;
  const rowH = 128 / rows;
  const brickW = 32;
  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (brickW * 0.5);
    for (let x = -brickW; x < 128 + brickW; x += brickW) {
      const shade = 232 + Math.floor(Math.random() * 20);
      ctx.fillStyle = `rgb(${shade},${shade},${Math.min(255, shade + 2)})`;
      ctx.fillRect(x + offset + 1, r * rowH + 1, brickW - 2, rowH - 2);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createMountainTrailTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  // Earthy gravel/dirt base
  ctx.fillStyle = '#6e5842';
  ctx.fillRect(0, 0, 256, 512);

  // Subtle shoulder verge edges blending toward mossy rocky dirt
  const leftEdge = ctx.createLinearGradient(0, 0, 40, 0);
  leftEdge.addColorStop(0, '#4d4132');
  leftEdge.addColorStop(1, 'rgba(110, 88, 66, 0)');
  ctx.fillStyle = leftEdge;
  ctx.fillRect(0, 0, 40, 512);

  const rightEdge = ctx.createLinearGradient(216, 0, 256, 0);
  rightEdge.addColorStop(0, 'rgba(110, 88, 66, 0)');
  rightEdge.addColorStop(1, '#4d4132');
  ctx.fillStyle = rightEdge;
  ctx.fillRect(216, 0, 40, 512);

  // Compacted dual tire wheel ruts
  ctx.fillStyle = 'rgba(72, 54, 38, 0.55)';
  ctx.fillRect(58, 0, 34, 512);
  ctx.fillRect(164, 0, 34, 512);

  // Fine gravel & pebble speckle
  for (let i = 0; i < 3200; i++) {
    const px = Math.random() * 256;
    const py = Math.random() * 512;
    const bright = Math.random();
    if (bright > 0.78) {
      ctx.fillStyle = 'rgba(168, 152, 132, 0.65)';
    } else if (bright > 0.4) {
      ctx.fillStyle = 'rgba(92, 74, 56, 0.55)';
    } else {
      ctx.fillStyle = 'rgba(62, 50, 39, 0.65)';
    }
    ctx.fillRect(px, py, 2 + (bright > 0.85 ? 2 : 0), 2 + (bright > 0.85 ? 1 : 0));
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createTerrainNoiseTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#d4d4d8';
  ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 1600; i++) {
    const shade = 185 + Math.floor(Math.random() * 55);
    ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
    ctx.fillRect(Math.random() * 128, Math.random() * 128, 3, 3);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(64, 64);
  return tex;
}

function buildCraggyMountainGeo(radialSegs: number, heightSegs: number, seed: number): THREE.BufferGeometry {
  const geo = new THREE.ConeGeometry(1, 1, radialSegs, heightSegs, false);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const yNorm = Math.max(0, Math.min(1, y + 0.5)); // 0 base -> 1 summit
    if (yNorm > 0.02 && yNorm < 0.995) {
      const theta = Math.atan2(z, x);
      const rBase = Math.hypot(x, z);
      const ridge =
        Math.sin(theta * 3 + seed) * 0.22 +
        Math.cos(theta * 5 - seed * 1.7) * 0.14 +
        Math.sin(yNorm * 8.5 + theta * 2 + seed) * 0.09;
      const radialMult = Math.min(1.28, Math.max(0.58, 1 + ridge * 0.72 * (1 - yNorm * 0.34)));
      if (rBase > 1e-4) {
        x *= radialMult;
        z *= radialMult;
      }
      y += Math.sin(theta * 4 + seed * 2) * 0.04 * (1 - Math.abs(yNorm - 0.55));
    } else if (yNorm >= 0.995) {
      x += Math.sin(seed * 3.1) * 0.08;
      z += Math.cos(seed * 2.3) * 0.08;
    }
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

function buildGiantAncientCrownGeo(): THREE.BufferGeometry {
  const geo = new THREE.DodecahedronGeometry(1, 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const theta = Math.atan2(z, x);
    const stretch = 1 + Math.sin(theta * 5) * 0.18 + Math.cos(y * 4) * 0.12;
    x *= stretch * 1.25;
    z *= stretch * 1.25;
    y = y * 0.65 + 0.15;
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

function createBirdWingGeometry(): THREE.BufferGeometry {
  const vertices = new Float32Array([
    0, 0.05, 0.35,
    -1.05, 0.28, -0.25,
    0, -0.02, -0.35,
    0, 0.05, 0.35,
    0, -0.02, -0.35,
    1.05, 0.28, -0.25,
  ]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
  geo.computeVertexNormals();
  return geo;
}

function cellHash(cx: number, cz: number, salt: number): number {
  let h = (cx * 374761393 + cz * 668265263 + salt * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * V2 Infinite WorldStreamingSystem:
 * - Exact 40m terrain lattice (PlaneGeometry(2400, 2400, 60, 60)) snapping on 200m multiples (1:1 with getGroundHeight).
 * - Zero-popping 2-Level Mountain LOD (LOD 0 ±3,250m + LOD 1 3,250m..5,800m silhouettes, NO inner exclusion hole).
 * - 100 km Neo Metropolis with 4 building archetypes + intersection traffic lights.
 * - Full geometry & biome streaming across 4 selectable maps.
 */
export class WorldStreamingSystem {
  private scene: THREE.Scene;
  private mapId: MapId = 'horizon_valley';

  private terrainMesh: THREE.Mesh;
  private terrainGeo: THREE.PlaneGeometry;
  private outerTerrainMesh: THREE.Mesh;
  private outerTerrainGeo: THREE.PlaneGeometry;
  private terrainHeights = new Float32Array(61 * 61);
  private terrainColors = new Float32Array(61 * 61 * 3);
  private terrainBricks = new Float32Array(61 * 61);
  private terrainHeightsScratch = new Float32Array(61 * 61);
  private terrainColorsScratch = new Float32Array(61 * 61 * 3);
  private terrainBricksScratch = new Float32Array(61 * 61);
  private lastTerrainCenterX = 999999;
  private lastTerrainCenterZ = 999999;

  private mapStaticGroup = new THREE.Group();
  private nsHighwayMesh!: THREE.Mesh;
  private ewHighwayMesh!: THREE.Mesh;
  private desertParallelMesh!: THREE.Mesh;
  private oceanMesh!: THREE.Mesh;
  private checkpointGate: THREE.Group;

  private birdsGroup: THREE.InstancedMesh;
  private birdBasePos: { x: number; y: number; z: number; phase: number; speed: number }[] = [];
  private lastBirdUpdateTime = -1;

  private lastStreamCx = 999999;
  private lastStreamCz = 999999;
  private lastMountainGx = 999999;
  private lastMountainGz = 999999;
  private lastDistantGx = 999999;
  private lastDistantGz = 999999;
  private lastViewDistance: 'near' | 'medium' | 'far' | 'ultra' = 'medium';
  private lastUltraGridX = 999999;
  private lastUltraGridZ = 999999;
  private lastCosmicRoadZ = 999999;
  private ultraHorizonCityPool!: THREE.InstancedMesh;
  private lastNsGreen: boolean | null = null;
  private lastTlColorCount = -1;

  // City & Road Pools
  private buildingPool!: THREE.InstancedMesh;
  private residentialPool!: THREE.InstancedMesh;
  private commercialWingPool!: THREE.InstancedMesh;
  private spirePool!: THREE.InstancedMesh;
  private cityAvenuePool!: THREE.InstancedMesh;
  private billboardPool!: THREE.InstancedMesh;
  private curvedRoadPool!: THREE.InstancedMesh;
  private mountainTrailPool!: THREE.InstancedMesh;
  private woodBridgePool!: THREE.InstancedMesh;
  private tunnelArchPool!: THREE.InstancedMesh;
  private suspensionTowerPool!: THREE.InstancedMesh;
  private waterTilePool!: THREE.InstancedMesh;
  private waterfallPool!: THREE.InstancedMesh;

  // Traffic Light Pools
  private tlPolePool!: THREE.InstancedMesh;
  private tlNsLensPool!: THREE.InstancedMesh;
  private tlEwLensPool!: THREE.InstancedMesh;

  // Roadside & Biome Pools
  private guardrailPool!: THREE.InstancedMesh;
  private reflectorPool!: THREE.InstancedMesh;
  private bollardPool!: THREE.InstancedMesh;
  private polePool!: THREE.InstancedMesh;
  private lampHeadPool!: THREE.InstancedMesh;
  private signPool!: THREE.InstancedMesh;
  private gantryPool!: THREE.InstancedMesh;
  private gantryLegPool!: THREE.InstancedMesh;
  private treeTrunkPool!: THREE.InstancedMesh;
  private treeCrownPool!: THREE.InstancedMesh;
  private bushPool!: THREE.InstancedMesh;
  private rockPool!: THREE.InstancedMesh;
  private mesaPool!: THREE.InstancedMesh;
  private cactusPool!: THREE.InstancedMesh;
  private pylonPool!: THREE.InstancedMesh;
  private megaHousePool!: THREE.InstancedMesh;
  private ancientTrunkPool!: THREE.InstancedMesh;
  private ancientCrownPool!: THREE.InstancedMesh;
  private anomalyMonolithPool!: THREE.InstancedMesh;
  private anomalyRingPool!: THREE.InstancedMesh;
  private frontierTrimPool!: THREE.InstancedMesh;
  private windTurbineTowerPool!: THREE.InstancedMesh;
  private windTurbineRotorPool!: THREE.InstancedMesh;
  private radioTowerPool!: THREE.InstancedMesh;
  private roadsideKioskPool!: THREE.InstancedMesh;
  private trailCabinPool!: THREE.InstancedMesh;
  private milepostPool!: THREE.InstancedMesh;
  private caveArchPool!: THREE.InstancedMesh;
  private caveWallPool!: THREE.InstancedMesh;
  private caveCeilingPool!: THREE.InstancedMesh;
  private caveCrystalPool!: THREE.InstancedMesh;
  private cosmicBoostPadPool!: THREE.InstancedMesh;
  private cosmicPortalPool!: THREE.InstancedMesh;
  private lastRotorUpdateTime = -1;
  private lastOuterTerrainX = 999999;
  private lastOuterTerrainZ = 999999;
  private superOptimized = false;
  private preloadEnabled = false;
  private preloadRadiusMeters = 0;
  private preloadCursorIdx = 0;
  private preloadQueueCount = 0;
  private worldHidden = false;

  // 2-Level Craggy Mountain LOD Pools (Zero popping!)
  private lod0PeakPool!: THREE.InstancedMesh;
  private lod0PeakAltPool!: THREE.InstancedMesh;
  private lod0SnowPool!: THREE.InstancedMesh;
  private lod1SilhouettePool!: THREE.InstancedMesh;

  // Staggered idle loading, LRU chunk caches & lookahead offset tables
  private cellAssetLoader = new StaggeredAssetLoader();
  private mountainAssetLoader = new StaggeredAssetLoader();
  private distantMountainAssetLoader = new StaggeredAssetLoader();
  private sortedCellOffsets: CellOffset[] = [];
  private prioritizedCellOffsets: CellOffset[] = [];
  private mountainOffsets: CellOffset[] = [];
  private prioritizedMountainOffsets: CellOffset[] = [];
  private distantOffsets: CellOffset[] = [];
  private prioritizedDistantOffsets: CellOffset[] = [];

  private streamCellCache = new BoundedLruCache<StreamCellData>(260);
  private lod0MountainCache = new BoundedLruCache<Lod0MountainCell | false>(320);
  private lod1MountainCache = new BoundedLruCache<Lod1MountainCell | false>(260);
  private cellStreamGen = 0;
  private lod0Gen = 0;
  private lod1Gen = 0;

  // Scratch builders reused across buildStreamCell calls (zero per-cell GC)
  private scratchMatrices: Float32Array[] = [];
  private scratchColors: (Float32Array | null)[] = [];
  private scratchCounts = new Int32Array(PoolId.COUNT);
  private dirtyPoolFlags = new Uint8Array(PoolId.COUNT);
  private uncachedOuterScratch: { cx: number; cz: number }[] = [];

  private stagedPools: StagedInstancedPool[] = [];
  private stagedWaterTile!: StagedInstancedPool;
  private stagedCityAvenue!: StagedInstancedPool;
  private stagedGuardrail!: StagedInstancedPool;
  private stagedReflector!: StagedInstancedPool;
  private stagedBuilding!: StagedInstancedPool;
  private stagedResidential!: StagedInstancedPool;
  private stagedCommercialWing!: StagedInstancedPool;
  private stagedSpire!: StagedInstancedPool;
  private stagedBillboard!: StagedInstancedPool;
  private stagedWaterfall!: StagedInstancedPool;
  private stagedTlPole!: StagedInstancedPool;
  private stagedTlNsLens!: StagedInstancedPool;
  private stagedTlEwLens!: StagedInstancedPool;
  private stagedBollard!: StagedInstancedPool;
  private stagedPole!: StagedInstancedPool;
  private stagedLampHead!: StagedInstancedPool;
  private stagedSign!: StagedInstancedPool;
  private stagedGantry!: StagedInstancedPool;
  private stagedGantryLeg!: StagedInstancedPool;
  private stagedTreeTrunk!: StagedInstancedPool;
  private stagedTreeCrown!: StagedInstancedPool;
  private stagedBush!: StagedInstancedPool;
  private stagedRock!: StagedInstancedPool;
  private stagedMesa!: StagedInstancedPool;
  private stagedCactus!: StagedInstancedPool;
  private stagedPylon!: StagedInstancedPool;
  private stagedMegaHouse!: StagedInstancedPool;
  private stagedAncientTrunk!: StagedInstancedPool;
  private stagedAncientCrown!: StagedInstancedPool;
  private stagedAnomalyMonolith!: StagedInstancedPool;
  private stagedAnomalyRing!: StagedInstancedPool;
  private stagedFrontierTrim!: StagedInstancedPool;
  private stagedWindTurbineTower!: StagedInstancedPool;
  private stagedRadioTower!: StagedInstancedPool;
  private stagedRoadsideKiosk!: StagedInstancedPool;
  private stagedTrailCabin!: StagedInstancedPool;
  private stagedMilepost!: StagedInstancedPool;
  private stagedCaveArch!: StagedInstancedPool;
  private stagedCaveWall!: StagedInstancedPool;
  private stagedCaveCeiling!: StagedInstancedPool;
  private stagedCaveCrystal!: StagedInstancedPool;
  private stagedLod0Peak!: StagedInstancedPool;
  private stagedLod0PeakAlt!: StagedInstancedPool;
  private stagedLod0Snow!: StagedInstancedPool;
  private stagedLod1Silhouette!: StagedInstancedPool;

  private asphaltTex: THREE.CanvasTexture;
  private runwayTex: THREE.CanvasTexture;
  private skyscraperTex: THREE.CanvasTexture;
  private residentialTex: THREE.CanvasTexture;
  private commercialTex: THREE.CanvasTexture;
  private megaHouseTex: THREE.CanvasTexture;
  private terrainTex: THREE.CanvasTexture;
  private whiteBrickTex: THREE.CanvasTexture;
  private mountainTrailTex: THREE.CanvasTexture;
  private maxSupportedAniso: number;

  private obstacleGrid = new Map<string, ObstacleBox[]>();
  private streamedObstacles: ObstacleBox[] = [];
  private nearbyObstacles: ObstacleBox[] = [];
  private disposables: { dispose: () => void }[] = [];
  private staticDisposables: { dispose: () => void }[] = [];

  constructor(scene: THREE.Scene, renderer: THREE.WebGLRenderer, initialMap: MapId = 'horizon_valley') {
    this.scene = scene;
    this.mapId = initialMap;
    this.maxSupportedAniso = Math.max(1, renderer.capabilities.getMaxAnisotropy());
    const initAniso = Math.min(4, this.maxSupportedAniso);

    this.asphaltTex = createAsphaltTexture();
    this.asphaltTex.anisotropy = initAniso;
    this.runwayTex = createRunwayTexture();
    this.runwayTex.anisotropy = initAniso;
    this.skyscraperTex = createSkyscraperTexture();
    this.skyscraperTex.anisotropy = initAniso;
    this.residentialTex = createResidentialTexture();
    this.residentialTex.anisotropy = initAniso;
    this.commercialTex = createCommercialTexture();
    this.commercialTex.anisotropy = initAniso;
    this.megaHouseTex = createMegaHouseTexture();
    this.megaHouseTex.anisotropy = initAniso;
    this.terrainTex = createTerrainNoiseTexture();
    this.terrainTex.anisotropy = initAniso;
    this.whiteBrickTex = createWhiteBrickTexture();
    this.whiteBrickTex.anisotropy = initAniso;
    this.mountainTrailTex = createMountainTrailTexture();
    this.mountainTrailTex.anisotropy = initAniso;
    this.disposables.push(
      this.asphaltTex,
      this.runwayTex,
      this.skyscraperTex,
      this.residentialTex,
      this.commercialTex,
      this.megaHouseTex,
      this.terrainTex,
      this.whiteBrickTex,
      this.mountainTrailTex,
    );

    // 1. Exact 40m Lattice Terrain Skirt (2400 / 60 = 40m; snaps every 200m = 5 * 40m) + White-Brick outer ground shader
    this.terrainGeo = new THREE.PlaneGeometry(2400, 2400, 60, 60);
    this.terrainGeo.rotateX(-Math.PI / 2);
    const count = this.terrainGeo.attributes.position.count;
    this.terrainGeo.setAttribute(
      'color',
      new THREE.BufferAttribute(new Float32Array(count * 3), 3),
    );
    this.terrainGeo.setAttribute(
      'aBrickWeight',
      new THREE.BufferAttribute(new Float32Array(count), 1),
    );
    const terrainMat = new THREE.MeshLambertMaterial({
      color: 0xffffff,
      map: this.terrainTex,
      vertexColors: true,
      side: THREE.FrontSide,
    });
    const whiteBrickTexRef = this.whiteBrickTex;
    terrainMat.onBeforeCompile = (shader) => {
      shader.uniforms.uWhiteBrickMap = { value: whiteBrickTexRef };
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          attribute float aBrickWeight;
          varying float vBrickWeight;
          varying vec2 vBrickUv;`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vBrickWeight = aBrickWeight;
          vBrickUv = (modelMatrix * vec4(transformed, 1.0)).xz * 0.085;`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform sampler2D uWhiteBrickMap;
          varying float vBrickWeight;
          varying vec2 vBrickUv;`,
        )
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          if (vBrickWeight > 0.005) {
            vec3 brickCol = texture2D(uWhiteBrickMap, vBrickUv).rgb * 1.06;
            diffuseColor.rgb = mix(diffuseColor.rgb, brickCol, clamp(vBrickWeight, 0.0, 1.0));
          }`,
        );
    };
    this.terrainMesh = new THREE.Mesh(this.terrainGeo, terrainMat);
    this.terrainMesh.receiveShadow = true;
    this.terrainMesh.matrixAutoUpdate = false;
    scene.add(this.terrainMesh);
    this.disposables.push(this.terrainGeo, terrainMat);

    // 1b. Lightweight 529-vertex outer horizon terrain skirt (±7,000m) so Ultra 3km+ & LOD1 mountains never show sky gaps
    this.outerTerrainGeo = new THREE.PlaneGeometry(14000, 14000, 22, 22);
    this.outerTerrainGeo.rotateX(-Math.PI / 2);
    const outerCount = this.outerTerrainGeo.attributes.position.count;
    this.outerTerrainGeo.setAttribute(
      'color',
      new THREE.BufferAttribute(new Float32Array(outerCount * 3), 3),
    );
    const outerTerrainMat = new THREE.MeshLambertMaterial({
      color: 0xffffff,
      vertexColors: true,
      side: THREE.FrontSide,
    });
    this.outerTerrainMesh = new THREE.Mesh(this.outerTerrainGeo, outerTerrainMat);
    this.outerTerrainMesh.matrixAutoUpdate = false;
    scene.add(this.outerTerrainMesh);
    this.disposables.push(this.outerTerrainGeo, outerTerrainMat);

    // 2. Sliding Highways & Ocean Plane
    this.buildDynamicHighwayMeshes();

    // 3. Ambient Swept-Wing Flying Birds (must exist before rebuildStaticMapGeometry sets visibility)
    const birdGeo = createBirdWingGeometry();
    const birdMat = new THREE.MeshLambertMaterial({
      color: 0xf4f4f5,
      side: THREE.DoubleSide,
    });
    this.birdsGroup = new THREE.InstancedMesh(birdGeo, birdMat, 28);
    this.birdsGroup.frustumCulled = false;
    scene.add(this.birdsGroup);
    for (let i = 0; i < 28; i++) {
      this.birdBasePos.push({
        x: (Math.random() - 0.5) * 440,
        y: 30 + Math.random() * 40,
        z: (Math.random() - 0.5) * 440,
        phase: Math.random() * Math.PI * 2,
        speed: 0.35 + Math.random() * 0.3,
      });
    }
    this.disposables.push(birdGeo, birdMat);

    // 4. Static Map Group (landmarks + local road ribbons per active map)
    scene.add(this.mapStaticGroup);
    this.rebuildStaticMapGeometry();

    // 5. Instanced Streaming & Multi-LOD Mountain Pools
    this.buildStreamingPools();

    // 6. Dynamic Checkpoint Beacon
    this.checkpointGate = new THREE.Group();
    const cpGeo = new THREE.TorusGeometry(14, 0.75, 8, 24, Math.PI);
    const cpMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
    const cpMesh = new THREE.Mesh(cpGeo, cpMat);
    this.checkpointGate.add(cpMesh);
    this.checkpointGate.visible = false;
    scene.add(this.checkpointGate);
    this.disposables.push(cpGeo, cpMat);

    for (let dx = -STREAM_RADIUS; dx <= STREAM_RADIUS; dx++) {
      for (let dz = -STREAM_RADIUS; dz <= STREAM_RADIUS; dz++) {
        this.sortedCellOffsets.push({
          dx,
          dz,
          ring: Math.max(Math.abs(dx), Math.abs(dz)),
        });
      }
    }
    this.sortedCellOffsets.sort(
      (a, b) => a.ring - b.ring || Math.abs(a.dx) + Math.abs(a.dz) - (Math.abs(b.dx) + Math.abs(b.dz)),
    );

    for (let dx = -MOUNTAIN_RADIUS; dx <= MOUNTAIN_RADIUS; dx++) {
      for (let dz = -MOUNTAIN_RADIUS; dz <= MOUNTAIN_RADIUS; dz++) {
        this.mountainOffsets.push({
          dx,
          dz,
          ring: Math.max(Math.abs(dx), Math.abs(dz)),
        });
      }
    }
    this.mountainOffsets.sort(
      (a, b) => a.ring - b.ring || Math.abs(a.dx) + Math.abs(a.dz) - (Math.abs(b.dx) + Math.abs(b.dz)),
    );

    for (let dx = -DISTANT_RADIUS; dx <= DISTANT_RADIUS; dx++) {
      for (let dz = -DISTANT_RADIUS; dz <= DISTANT_RADIUS; dz++) {
        this.distantOffsets.push({
          dx,
          dz,
          ring: Math.max(Math.abs(dx), Math.abs(dz)),
        });
      }
    }
    this.distantOffsets.sort(
      (a, b) => a.ring - b.ring || Math.abs(a.dx) + Math.abs(a.dz) - (Math.abs(b.dx) + Math.abs(b.dz)),
    );

    this.initStagedScenicBuffers();

    this.updateTerrainGrid(0, 0);
    this.updateStreamingCells(0, 0, true);
    this.updateMountainGrid(0, 0, true);
  }

  private initStagedScenicBuffers(): void {
    this.stagedWaterTile = createStagedPool(this.waterTilePool);
    this.stagedCityAvenue = createStagedPool(this.cityAvenuePool);
    this.stagedGuardrail = createStagedPool(this.guardrailPool);
    this.stagedReflector = createStagedPool(this.reflectorPool);
    this.stagedBuilding = createStagedPool(this.buildingPool, true);
    this.stagedResidential = createStagedPool(this.residentialPool, true);
    this.stagedCommercialWing = createStagedPool(this.commercialWingPool);
    this.stagedSpire = createStagedPool(this.spirePool);
    this.stagedBillboard = createStagedPool(this.billboardPool, true);
    this.stagedWaterfall = createStagedPool(this.waterfallPool);
    this.stagedTlPole = createStagedPool(this.tlPolePool);
    this.stagedTlNsLens = createStagedPool(this.tlNsLensPool);
    this.stagedTlEwLens = createStagedPool(this.tlEwLensPool);
    this.stagedBollard = createStagedPool(this.bollardPool);
    this.stagedPole = createStagedPool(this.polePool);
    this.stagedLampHead = createStagedPool(this.lampHeadPool);
    this.stagedSign = createStagedPool(this.signPool);
    this.stagedGantry = createStagedPool(this.gantryPool);
    this.stagedGantryLeg = createStagedPool(this.gantryLegPool);
    this.stagedTreeTrunk = createStagedPool(this.treeTrunkPool);
    this.stagedTreeCrown = createStagedPool(this.treeCrownPool, true);
    this.stagedBush = createStagedPool(this.bushPool, true);
    this.stagedRock = createStagedPool(this.rockPool);
    this.stagedMesa = createStagedPool(this.mesaPool);
    this.stagedCactus = createStagedPool(this.cactusPool);
    this.stagedPylon = createStagedPool(this.pylonPool);
    this.stagedMegaHouse = createStagedPool(this.megaHousePool, true);
    this.stagedAncientTrunk = createStagedPool(this.ancientTrunkPool);
    this.stagedAncientCrown = createStagedPool(this.ancientCrownPool, true);
    this.stagedAnomalyMonolith = createStagedPool(this.anomalyMonolithPool, true);
    this.stagedAnomalyRing = createStagedPool(this.anomalyRingPool, true);
    this.stagedFrontierTrim = createStagedPool(this.frontierTrimPool, true);
    this.stagedWindTurbineTower = createStagedPool(this.windTurbineTowerPool);
    this.stagedRadioTower = createStagedPool(this.radioTowerPool);
    this.stagedRoadsideKiosk = createStagedPool(this.roadsideKioskPool);
    this.stagedTrailCabin = createStagedPool(this.trailCabinPool);
    this.stagedMilepost = createStagedPool(this.milepostPool);
    this.stagedCaveArch = createStagedPool(this.caveArchPool);
    this.stagedCaveWall = createStagedPool(this.caveWallPool);
    this.stagedCaveCeiling = createStagedPool(this.caveCeilingPool);
    this.stagedCaveCrystal = createStagedPool(this.caveCrystalPool, true);
    this.stagedLod0Peak = createStagedPool(this.lod0PeakPool, true);
    this.stagedLod0PeakAlt = createStagedPool(this.lod0PeakAltPool, true);
    this.stagedLod0Snow = createStagedPool(this.lod0SnowPool);
    this.stagedLod1Silhouette = createStagedPool(this.lod1SilhouettePool);

    this.stagedPools = [
      this.stagedWaterTile,
      this.stagedCityAvenue,
      this.stagedGuardrail,
      this.stagedReflector,
      this.stagedBuilding,
      this.stagedResidential,
      this.stagedCommercialWing,
      this.stagedSpire,
      this.stagedBillboard,
      this.stagedWaterfall,
      this.stagedTlPole,
      this.stagedTlNsLens,
      this.stagedTlEwLens,
      this.stagedBollard,
      this.stagedPole,
      this.stagedLampHead,
      this.stagedSign,
      this.stagedGantry,
      this.stagedGantryLeg,
      this.stagedTreeTrunk,
      this.stagedTreeCrown,
      this.stagedBush,
      this.stagedRock,
      this.stagedMesa,
      this.stagedCactus,
      this.stagedPylon,
      this.stagedMegaHouse,
      this.stagedAncientTrunk,
      this.stagedAncientCrown,
      this.stagedAnomalyMonolith,
      this.stagedAnomalyRing,
      this.stagedFrontierTrim,
      this.stagedWindTurbineTower,
      this.stagedRadioTower,
      this.stagedRoadsideKiosk,
      this.stagedTrailCabin,
      this.stagedMilepost,
      this.stagedCaveArch,
      this.stagedCaveWall,
      this.stagedCaveCeiling,
      this.stagedCaveCrystal,
    ];

    this.scratchMatrices = [];
    this.scratchColors = [];
    for (let i = 0; i < PoolId.COUNT; i++) {
      this.scratchMatrices.push(new Float32Array(SCRATCH_CAP_PER_POOL * 16));
      this.scratchColors.push(
        this.stagedPools[i].colors !== null ? new Float32Array(SCRATCH_CAP_PER_POOL * 3) : null,
      );
    }
  }

  public setTextureAnisotropy(targetAniso: number): void {
    const clamped = Math.max(1, Math.min(this.maxSupportedAniso, targetAniso));
    for (const tex of [
      this.asphaltTex,
      this.runwayTex,
      this.skyscraperTex,
      this.residentialTex,
      this.commercialTex,
      this.megaHouseTex,
      this.terrainTex,
      this.whiteBrickTex,
      this.mountainTrailTex,
    ]) {
      if (tex.anisotropy !== clamped) {
        tex.anisotropy = clamped;
        tex.needsUpdate = true;
      }
    }
  }

  public setMap(mapId: MapId): void {
    if (this.mapId === mapId) return;
    this.cellAssetLoader.cancel();
    this.mountainAssetLoader.cancel();
    this.distantMountainAssetLoader.cancel();
    this.cellStreamGen++;
    this.lod0Gen++;
    this.lod1Gen++;
    this.mapId = mapId;
    this.rebuildStaticMapGeometry();
    this.lastTerrainCenterX = 999999;
    this.lastTerrainCenterZ = 999999;
    this.lastOuterTerrainX = 999999;
    this.lastOuterTerrainZ = 999999;
    this.lastStreamCx = 999999;
    this.lastStreamCz = 999999;
    this.lastMountainGx = 999999;
    this.lastMountainGz = 999999;
    this.lastDistantGx = 999999;
    this.lastDistantGz = 999999;
    this.lastUltraGridX = 999999;
    this.lastUltraGridZ = 999999;
    this.lastCosmicRoadZ = 999999;
    this.birdsGroup.visible =
      !this.worldHidden &&
      !this.superOptimized &&
      this.mapId !== 'endless_cave' &&
      this.mapId !== 'cosmic_frontier';
  }

  public unloadForSpaceTravel(): void {
    this.cellAssetLoader.cancel();
    this.mountainAssetLoader.cancel();
    this.distantMountainAssetLoader.cancel();
    this.cellStreamGen++;
    this.lod0Gen++;
    this.lod1Gen++;

    this.streamCellCache.clear();
    this.lod0MountainCache.clear();
    this.lod1MountainCache.clear();
    this.obstacleGrid.clear();
    this.streamedObstacles.length = 0;
    this.nearbyObstacles.length = 0;

    while (this.mapStaticGroup.children.length > 0) {
      this.mapStaticGroup.remove(this.mapStaticGroup.children[0]);
    }
    for (const d of this.staticDisposables) {
      d.dispose();
    }
    this.staticDisposables.length = 0;

    this.lastTerrainCenterX = 999999;
    this.lastTerrainCenterZ = 999999;
    this.lastOuterTerrainX = 999999;
    this.lastOuterTerrainZ = 999999;
    this.lastStreamCx = 999999;
    this.lastStreamCz = 999999;
    this.lastMountainGx = 999999;
    this.lastMountainGz = 999999;
    this.lastDistantGx = 999999;
    this.lastDistantGz = 999999;
    this.lastUltraGridX = 999999;
    this.lastUltraGridZ = 999999;
    this.lastCosmicRoadZ = 999999;
    this.lastTlColorCount = -1;

    for (let p = 0; p < this.stagedPools.length; p++) {
      this.stagedPools[p].count = 0;
      this.stagedPools[p].mesh.count = 0;
    }
    const poolsToZero = [
      this.curvedRoadPool,
      this.mountainTrailPool,
      this.woodBridgePool,
      this.tunnelArchPool,
      this.suspensionTowerPool,
      this.cosmicBoostPadPool,
      this.cosmicPortalPool,
      this.windTurbineRotorPool,
      this.lod0PeakPool,
      this.lod0PeakAltPool,
      this.lod0SnowPool,
      this.lod1SilhouettePool,
      this.ultraHorizonCityPool,
    ];
    for (const pool of poolsToZero) {
      if (pool) pool.count = 0;
    }

    this.setWorldHidden(true);
  }

  public reloadActiveMap(
    playerX: number,
    playerZ: number,
    viewDistance: 'near' | 'medium' | 'far' | 'ultra',
    elapsed = 0,
  ): ObstacleBox[] {
    this.setWorldHidden(false);
    this.lastTerrainCenterX = 999999;
    this.lastTerrainCenterZ = 999999;
    this.lastOuterTerrainX = 999999;
    this.lastOuterTerrainZ = 999999;
    this.lastStreamCx = 999999;
    this.lastStreamCz = 999999;
    this.lastMountainGx = 999999;
    this.lastMountainGz = 999999;
    this.lastDistantGx = 999999;
    this.lastDistantGz = 999999;
    this.lastUltraGridX = 999999;
    this.lastUltraGridZ = 999999;
    this.lastCosmicRoadZ = 999999;
    this.rebuildStaticMapGeometry();
    return this.update(playerX, playerZ, viewDistance, undefined, undefined, elapsed, true);
  }

  public setPreloadConfig(enabled: boolean, radiusMeters: number): void {
    this.preloadEnabled = enabled;
    this.preloadRadiusMeters = Math.max(0, Math.min(2800, radiusMeters));
    if (!enabled) {
      this.preloadQueueCount = 0;
    }
  }

  public getPreloadQueueSize(): number {
    return this.preloadQueueCount;
  }

  public setLodQualityMultiplier(mult: number): void {
    const safeMult = Math.max(0.55, Math.min(1.6, Number.isFinite(mult) ? mult : 1.0));
    if (this.lod0PeakPool) {
      this.lod0PeakPool.visible = !this.worldHidden && this.mapId !== 'endless_cave' && this.mapId !== 'cosmic_frontier';
    }
    if (this.lod1SilhouettePool) {
      this.lod1SilhouettePool.visible =
        !this.worldHidden &&
        safeMult >= 0.7 &&
        this.mapId !== 'endless_cave' &&
        this.mapId !== 'cosmic_frontier';
    }
    if (this.ultraHorizonCityPool) {
      this.ultraHorizonCityPool.visible =
        !this.worldHidden &&
        !this.superOptimized &&
        safeMult >= 0.72 &&
        this.mapId !== 'endless_cave' &&
        this.mapId !== 'cosmic_frontier';
    }
  }

  public setPerformanceMode(superOptimized: boolean): void {
    this.superOptimized = superOptimized;
    this.birdsGroup.visible =
      !this.worldHidden &&
      !superOptimized &&
      this.mapId !== 'endless_cave' &&
      this.mapId !== 'cosmic_frontier';
    if (superOptimized) {
      this.windTurbineRotorPool.count = 0;
      this.windTurbineRotorPool.instanceMatrix.needsUpdate = true;
    }
  }

  public setWorldHidden(hidden: boolean): void {
    if (this.worldHidden === hidden) return;
    this.worldHidden = hidden;
    const isCosmic = this.mapId === 'cosmic_frontier';
    this.terrainMesh.visible = !hidden && !isCosmic;
    this.outerTerrainMesh.visible = !hidden && !isCosmic;
    this.mapStaticGroup.visible = !hidden;
    this.nsHighwayMesh.visible =
      !hidden && (this.mapId === 'horizon_valley' || this.mapId === 'desert_frontier');
    this.ewHighwayMesh.visible =
      !hidden && (this.mapId === 'horizon_valley' || this.mapId === 'desert_frontier');
    this.desertParallelMesh.visible = !hidden && this.mapId === 'desert_frontier';
    this.oceanMesh.visible =
      !hidden && (this.mapId === 'horizon_valley' || this.mapId === 'alpine_coast');
    this.birdsGroup.visible =
      !hidden &&
      !this.superOptimized &&
      this.mapId !== 'endless_cave' &&
      !isCosmic;
    for (let p = 0; p < this.stagedPools.length; p++) {
      this.stagedPools[p].mesh.visible = !hidden;
    }
    this.curvedRoadPool.visible = !hidden;
    this.mountainTrailPool.visible = !hidden;
    this.woodBridgePool.visible = !hidden;
    this.tunnelArchPool.visible = !hidden;
    this.suspensionTowerPool.visible = !hidden;
    if (this.cosmicBoostPadPool) this.cosmicBoostPadPool.visible = !hidden && isCosmic;
    if (this.cosmicPortalPool) this.cosmicPortalPool.visible = !hidden && isCosmic;
    this.windTurbineRotorPool.visible = !hidden;
    this.lod0PeakPool.visible = !hidden;
    this.lod0PeakAltPool.visible = !hidden;
    this.lod0SnowPool.visible = !hidden;
    this.lod1SilhouettePool.visible = !hidden;
    this.ultraHorizonCityPool.visible = !hidden;
    if (hidden) this.checkpointGate.visible = false;
  }

  private addObstacle(ob: ObstacleBox): void {
    const cx = Math.floor(ob.x / SPATIAL_CELL);
    const cz = Math.floor(ob.z / SPATIAL_CELL);
    const key = `${cx},${cz}`;
    let list = this.obstacleGrid.get(key);
    if (!list) {
      list = [];
      this.obstacleGrid.set(key, list);
    }
    list.push(ob);
  }

  private buildDynamicHighwayMeshes(): void {
    const nsTex = this.asphaltTex.clone();
    nsTex.needsUpdate = true;
    nsTex.repeat.set(1, 100);
    const nsGeo = new THREE.PlaneGeometry(36, 3200, 1, 1);
    nsGeo.rotateX(-Math.PI / 2);
    const nsMat = new THREE.MeshLambertMaterial({
      map: nsTex,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.nsHighwayMesh = new THREE.Mesh(nsGeo, nsMat);
    this.nsHighwayMesh.receiveShadow = true;
    this.scene.add(this.nsHighwayMesh);

    const ewTex = this.asphaltTex.clone();
    ewTex.needsUpdate = true;
    ewTex.repeat.set(1, 100);
    const ewGeo = new THREE.PlaneGeometry(32, 3200, 1, 1);
    ewGeo.rotateX(-Math.PI / 2);
    const ewMat = new THREE.MeshLambertMaterial({
      map: ewTex,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.ewHighwayMesh = new THREE.Mesh(ewGeo, ewMat);
    this.ewHighwayMesh.rotation.y = Math.PI / 2;
    this.ewHighwayMesh.receiveShadow = true;
    this.scene.add(this.ewHighwayMesh);

    const pGeo = new THREE.PlaneGeometry(32, 3200, 1, 1);
    pGeo.rotateX(-Math.PI / 2);
    const pMat = new THREE.MeshLambertMaterial({
      map: nsTex,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.desertParallelMesh = new THREE.Mesh(pGeo, pMat);
    this.desertParallelMesh.position.set(1200, 0.11, 0);
    this.desertParallelMesh.visible = false;
    this.scene.add(this.desertParallelMesh);

    const oceanGeo = new THREE.PlaneGeometry(7500, 8000, 1, 1);
    oceanGeo.rotateX(-Math.PI / 2);
    const oceanMat = new THREE.MeshLambertMaterial({ color: 0x0284c7 });
    this.oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
    this.oceanMesh.position.set(5950, -1.35, 0);
    this.scene.add(this.oceanMesh);

    this.disposables.push(
      nsTex,
      nsGeo,
      nsMat,
      ewTex,
      ewGeo,
      ewMat,
      pGeo,
      pMat,
      oceanGeo,
      oceanMat,
    );
  }

  private rebuildStaticMapGeometry(): void {
    while (this.mapStaticGroup.children.length > 0) {
      this.mapStaticGroup.remove(this.mapStaticGroup.children[0]);
    }
    for (const d of this.staticDisposables) {
      d.dispose();
    }
    this.staticDisposables.length = 0;
    this.obstacleGrid.clear();

    if (this.mapId === 'horizon_valley') {
      this.nsHighwayMesh.visible = true;
      this.ewHighwayMesh.visible = true;
      this.desertParallelMesh.visible = false;
      this.oceanMesh.visible = true;
      this.oceanMesh.position.x = 5950;
      this.buildHorizonRoadsAndLandmarks();
    } else if (this.mapId === 'desert_frontier') {
      this.nsHighwayMesh.visible = true;
      this.ewHighwayMesh.visible = true;
      this.desertParallelMesh.visible = true;
      this.oceanMesh.visible = false;
    } else if (this.mapId === 'alpine_coast') {
      this.nsHighwayMesh.visible = false;
      this.ewHighwayMesh.visible = false;
      this.desertParallelMesh.visible = false;
      this.oceanMesh.visible = true;
      this.oceanMesh.position.x = 4200;
    } else {
      // tropical_jungle, mountain, endless_cave & cosmic_frontier
      this.nsHighwayMesh.visible = false;
      this.ewHighwayMesh.visible = false;
      this.desertParallelMesh.visible = false;
      this.oceanMesh.visible = false;
    }
    const isCosmic = this.mapId === 'cosmic_frontier';
    if (this.worldHidden) {
      this.nsHighwayMesh.visible = false;
      this.ewHighwayMesh.visible = false;
      this.desertParallelMesh.visible = false;
      this.oceanMesh.visible = false;
    }
    this.terrainMesh.visible = !this.worldHidden && !isCosmic;
    this.outerTerrainMesh.visible = !this.worldHidden && !isCosmic;
    if (this.cosmicBoostPadPool) {
      this.cosmicBoostPadPool.visible = !this.worldHidden && isCosmic;
    }
    if (this.cosmicPortalPool) {
      this.cosmicPortalPool.visible = !this.worldHidden && isCosmic;
    }
    if (this.birdsGroup) {
      this.birdsGroup.visible =
        !this.worldHidden &&
        !this.superOptimized &&
        this.mapId !== 'endless_cave' &&
        !isCosmic;
    }
  }

  private buildHorizonRoadsAndLandmarks(): void {
    const roadMatCache = new Map<string, THREE.MeshLambertMaterial>();

    // Hub roads (25m tessellated) - share GPU textures & materials by (type, repeatBucket)
    for (const seg of ROAD_SEGMENTS) {
      const dx = seg.bx - seg.ax;
      const dz = seg.bz - seg.az;
      const len = Math.hypot(dx, dz);
      const width = seg.halfWidth * 2;
      const midX = (seg.ax + seg.bx) * 0.5;
      const midZ = (seg.az + seg.bz) * 0.5;
      const angle = Math.atan2(dx, dz);

      const segsAlong = Math.max(2, Math.ceil(len / 25));
      const geo = new THREE.PlaneGeometry(width, len, 1, segsAlong);
      geo.rotateX(-Math.PI / 2);

      const pos = geo.attributes.position;
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);
      for (let i = 0; i < pos.count; i++) {
        const lx = pos.getX(i);
        const lz = pos.getZ(i);
        const wx = midX + lx * cosA + lz * sinA;
        const wz = midZ - lx * sinA + lz * cosA;
        pos.setY(i, getGroundHeight(wx, wz, 'horizon_valley') + 0.095);
      }
      geo.computeVertexNormals();

      const repeatBucket = Math.max(1, Math.round(len / 32));
      const matKey = `${seg.type}:${repeatBucket}`;
      let mat = roadMatCache.get(matKey);
      if (!mat) {
        const baseTex = seg.type === 'runway' ? this.runwayTex : this.asphaltTex;
        const matTex = baseTex.clone();
        matTex.needsUpdate = true;
        matTex.repeat.set(1, repeatBucket);
        mat = new THREE.MeshLambertMaterial({
          map: matTex,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        });
        roadMatCache.set(matKey, mat);
        this.staticDisposables.push(matTex, mat);
      }

      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(midX, 0, midZ);
      mesh.rotation.y = angle;
      mesh.receiveShadow = true;
      this.mapStaticGroup.add(mesh);
      this.staticDisposables.push(geo);
    }

    // Oval Test Track Ring
    const ringTex = this.asphaltTex.clone();
    ringTex.needsUpdate = true;
    ringTex.repeat.set(48, 1);
    const ringGeo = new THREE.RingGeometry(464, 496, 64, 1);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshLambertMaterial({
      map: ringTex,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.position.set(1450, getGroundHeight(1450, -2500, 'horizon_valley') + 0.095, -2500);
    ringMesh.receiveShadow = true;
    this.mapStaticGroup.add(ringMesh);

    // Drift Arena Skidpad Circle
    const padGeo = new THREE.CircleGeometry(220, 40);
    padGeo.rotateX(-Math.PI / 2);
    const padMat = new THREE.MeshLambertMaterial({
      color: 0x27272a,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const padMesh = new THREE.Mesh(padGeo, padMat);
    padMesh.position.set(-1400, 0.09, -1550);
    padMesh.receiveShadow = true;
    this.mapStaticGroup.add(padMesh);

    // Landmarks (Showroom, Fuel Canopy, Airport Tower, City Tunnels)
    const metalMat = new THREE.MeshLambertMaterial({ color: 0x52525b });
    const showroomGeo = new THREE.BoxGeometry(28, 8, 22);
    const showroomMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });
    const showroom = new THREE.Mesh(showroomGeo, showroomMat);
    showroom.position.set(36, 4, 120);
    const showroomGlassGeo = new THREE.BoxGeometry(28.2, 4.2, 18);
    const showroomGlassMat = new THREE.MeshBasicMaterial({ color: 0x0ea5e9 });
    const showroomGlass = new THREE.Mesh(showroomGlassGeo, showroomGlassMat);
    showroomGlass.position.set(36, 3.6, 120);
    this.mapStaticGroup.add(showroom, showroomGlass);
    this.addObstacle({ x: 36, z: 120, halfW: 14, halfD: 11, minY: 0, maxY: 8.5 });

    const canopyGeo = new THREE.BoxGeometry(16, 1.0, 12);
    const canopyMat = new THREE.MeshLambertMaterial({ color: 0xf59e0b });
    const canopy = new THREE.Mesh(canopyGeo, canopyMat);
    canopy.position.set(-32, 5.5, 65);
    this.mapStaticGroup.add(canopy);

    const colGeo = new THREE.CylinderGeometry(0.28, 0.32, 5.5, 8);
    const pumpGeo = new THREE.BoxGeometry(1.1, 1.8, 2.2);
    const pumpMat = new THREE.MeshLambertMaterial({ color: 0xe4e4e7 });
    for (const dx of [-5.5, 5.5]) {
      for (const dz of [-4.0, 4.0]) {
        const col = new THREE.Mesh(colGeo, metalMat);
        col.position.set(-32 + dx, 2.75, 65 + dz);
        this.mapStaticGroup.add(col);
      }
      const pump = new THREE.Mesh(pumpGeo, pumpMat);
      pump.position.set(-32 + dx, 0.9, 65);
      this.mapStaticGroup.add(pump);
    }
    this.addObstacle({ x: -37.5, z: 65, halfW: 1.0, halfD: 4.5, minY: 0, maxY: 6.2 });
    this.addObstacle({ x: -26.5, z: 65, halfW: 1.0, halfD: 4.5, minY: 0, maxY: 6.2 });

    const towerGeo = new THREE.CylinderGeometry(5, 7, 42, 10);
    const towerMat = new THREE.MeshLambertMaterial({ color: 0xe2e8f0 });
    const tower = new THREE.Mesh(towerGeo, towerMat);
    tower.position.set(-1455, 21, -200);
    this.mapStaticGroup.add(tower);
    this.addObstacle({ x: -1455, z: -200, halfW: 7, halfD: 7, minY: 0, maxY: 42 });

    const archGeo = new THREE.BoxGeometry(40, 2.8, 96);
    const archMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });
    const wallGeo = new THREE.BoxGeometry(2.8, 9.6, 96);
    const portalGlowGeo = new THREE.BoxGeometry(36, 0.35, 0.7);
    const portalGlowMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
    const ceilingStripGeo = new THREE.BoxGeometry(0.55, 0.22, 88);
    const ceilingStripMat = new THREE.MeshBasicMaterial({ color: 0xbae6fd });
    for (const tz of [-920, -1620]) {
      const roof = new THREE.Mesh(archGeo, archMat);
      roof.position.set(0, 9.9, tz);
      const wL = new THREE.Mesh(wallGeo, archMat);
      wL.position.set(-20.2, 4.8, tz);
      const wR = new THREE.Mesh(wallGeo, archMat);
      wR.position.set(20.2, 4.8, tz);
      const gFront = new THREE.Mesh(portalGlowGeo, portalGlowMat);
      gFront.position.set(0, 8.6, tz + 48.1);
      const gBack = new THREE.Mesh(portalGlowGeo, portalGlowMat);
      gBack.position.set(0, 8.6, tz - 48.1);
      const cL = new THREE.Mesh(ceilingStripGeo, ceilingStripMat);
      cL.position.set(-9.5, 8.45, tz);
      const cR = new THREE.Mesh(ceilingStripGeo, ceilingStripMat);
      cR.position.set(9.5, 8.45, tz);
      this.mapStaticGroup.add(roof, wL, wR, gFront, gBack, cL, cR);
    }
    this.staticDisposables.push(portalGlowGeo, portalGlowMat, ceilingStripGeo, ceilingStripMat);

    this.staticDisposables.push(
      ringTex,
      ringGeo,
      ringMat,
      padGeo,
      padMat,
      metalMat,
      showroomGeo,
      showroomMat,
      showroomGlassGeo,
      showroomGlassMat,
      canopyGeo,
      canopyMat,
      colGeo,
      pumpGeo,
      pumpMat,
      towerGeo,
      towerMat,
      archGeo,
      archMat,
      wallGeo,
    );
  }

  private buildStreamingPools(): void {
    // 1. 100 km City Building Archetypes (Towers, Commercial Plazas, Residential Blocks, Spires, Avenues, Billboards)
    const buildingGeo = new THREE.BoxGeometry(1, 1, 1);
    buildingGeo.translate(0, 0.5, 0);
    const buildingMat = new THREE.MeshLambertMaterial({
      color: 0xffffff,
      map: this.skyscraperTex,
    });
    this.buildingPool = new THREE.InstancedMesh(buildingGeo, buildingMat, 420);
    this.buildingPool.frustumCulled = false;
    this.scene.add(this.buildingPool);

    const resGeo = new THREE.BoxGeometry(1, 1, 1);
    resGeo.translate(0, 0.5, 0);
    const resMat = new THREE.MeshLambertMaterial({
      color: 0xffffff,
      map: this.residentialTex,
    });
    this.residentialPool = new THREE.InstancedMesh(resGeo, resMat, 380);
    this.residentialPool.frustumCulled = false;
    this.scene.add(this.residentialPool);

    const wingGeo = new THREE.BoxGeometry(1, 1, 1);
    wingGeo.translate(0, 0.5, 0);
    const wingMat = new THREE.MeshLambertMaterial({
      color: 0xffffff,
      map: this.commercialTex,
    });
    this.commercialWingPool = new THREE.InstancedMesh(wingGeo, wingMat, 380);
    this.commercialWingPool.frustumCulled = false;
    this.scene.add(this.commercialWingPool);

    // Slender tapered hexagonal sci-fi spire crowns replacing blunt boxes
    const spireGeo = new THREE.CylinderGeometry(0.08, 0.56, 1, 6);
    spireGeo.translate(0, 0.5, 0);
    const spireMat = new THREE.MeshLambertMaterial({
      color: 0x7dd3fc,
      emissive: 0x0284c7,
      emissiveIntensity: 0.65,
    });
    this.spirePool = new THREE.InstancedMesh(spireGeo, spireMat, 320);
    this.spirePool.frustumCulled = false;
    this.scene.add(this.spirePool);

    const avenueTex = this.asphaltTex.clone();
    avenueTex.needsUpdate = true;
    avenueTex.repeat.set(1, 8);
    const avenueGeo = new THREE.PlaneGeometry(24, STREAM_CELL, 1, 1);
    avenueGeo.rotateX(-Math.PI / 2);
    const avenueMat = new THREE.MeshLambertMaterial({
      map: avenueTex,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.cityAvenuePool = new THREE.InstancedMesh(avenueGeo, avenueMat, 120);
    this.cityAvenuePool.frustumCulled = false;
    this.scene.add(this.cityAvenuePool);

    const billboardGeo = new THREE.BoxGeometry(12, 4.8, 0.5);
    billboardGeo.translate(0, 8.5, 0);
    const billboardMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.billboardPool = new THREE.InstancedMesh(billboardGeo, billboardMat, 64);
    this.billboardPool.frustumCulled = false;
    this.scene.add(this.billboardPool);

    // 2. Winding Road Ribbon, Wooden Bridges, Tunnels, Suspension Towers & Water/Waterfalls
    const curvedGeo = new THREE.PlaneGeometry(24, 28, 1, 1);
    curvedGeo.rotateX(-Math.PI / 2);
    const curvedMat = new THREE.MeshLambertMaterial({
      map: this.asphaltTex,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      side: THREE.DoubleSide,
    });
    this.curvedRoadPool = new THREE.InstancedMesh(curvedGeo, curvedMat, 480);
    this.curvedRoadPool.frustumCulled = false;
    this.scene.add(this.curvedRoadPool);

    const trailGeo = new THREE.PlaneGeometry(13.2, 22, 1, 1);
    trailGeo.rotateX(-Math.PI / 2);
    const trailMat = new THREE.MeshLambertMaterial({
      map: this.mountainTrailTex,
      polygonOffset: true,
      polygonOffsetFactor: -5,
      polygonOffsetUnits: -5,
      side: THREE.DoubleSide,
    });
    this.mountainTrailPool = new THREE.InstancedMesh(trailGeo, trailMat, 480);
    this.mountainTrailPool.frustumCulled = false;
    this.scene.add(this.mountainTrailPool);

    const bridgeGeo = new THREE.BoxGeometry(22, 0.55, 28);
    const bridgeMat = new THREE.MeshLambertMaterial({ color: 0x78350f });
    this.woodBridgePool = new THREE.InstancedMesh(bridgeGeo, bridgeMat, 48);
    this.woodBridgePool.frustumCulled = false;
    this.scene.add(this.woodBridgePool);

    const tunnelGeo = new THREE.BoxGeometry(30, 11, 28);
    const tunnelMat = new THREE.MeshLambertMaterial({ color: 0x475569, side: THREE.DoubleSide });
    this.tunnelArchPool = new THREE.InstancedMesh(tunnelGeo, tunnelMat, 48);
    this.tunnelArchPool.frustumCulled = false;
    this.scene.add(this.tunnelArchPool);

    const suspGeo = new THREE.BoxGeometry(2.4, 34, 2.4);
    suspGeo.translate(0, 17, 0);
    const suspMat = new THREE.MeshLambertMaterial({ color: 0xdc2626 });
    this.suspensionTowerPool = new THREE.InstancedMesh(suspGeo, suspMat, 36);
    this.suspensionTowerPool.frustumCulled = false;
    this.scene.add(this.suspensionTowerPool);

    const waterGeo = new THREE.PlaneGeometry(250, 250, 1, 1);
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = new THREE.MeshLambertMaterial({
      color: 0x0ea5e9,
      transparent: true,
      opacity: 0.86,
      side: THREE.DoubleSide,
    });
    this.waterTilePool = new THREE.InstancedMesh(waterGeo, waterMat, 140);
    this.waterTilePool.frustumCulled = false;
    this.scene.add(this.waterTilePool);

    const fallGeo = new THREE.PlaneGeometry(18, 42, 1, 1);
    const fallMat = new THREE.MeshBasicMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
    });
    this.waterfallPool = new THREE.InstancedMesh(fallGeo, fallMat, 24);
    this.waterfallPool.frustumCulled = false;
    this.scene.add(this.waterfallPool);

    // 3. Intersection Traffic Lights
    const tlPoleGeo = new THREE.CylinderGeometry(0.18, 0.22, 6.8, 6);
    tlPoleGeo.translate(0, 3.4, 0);
    const tlPoleMat = new THREE.MeshLambertMaterial({ color: 0x27272a });
    this.tlPolePool = new THREE.InstancedMesh(tlPoleGeo, tlPoleMat, 36);
    this.tlPolePool.frustumCulled = false;
    this.scene.add(this.tlPolePool);

    const lensGeo = new THREE.SphereGeometry(0.55, 8, 8);
    const nsLensMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const ewLensMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.tlNsLensPool = new THREE.InstancedMesh(lensGeo, nsLensMat, 36);
    this.tlEwLensPool = new THREE.InstancedMesh(lensGeo, ewLensMat, 36);
    this.tlNsLensPool.frustumCulled = false;
    this.tlEwLensPool.frustumCulled = false;
    this.scene.add(this.tlNsLensPool, this.tlEwLensPool);

    // 4. Roadside Hardware
    const railGeo = new THREE.BoxGeometry(0.32, 0.72, 24.5);
    railGeo.translate(0, 0.36, 0);
    const railMat = new THREE.MeshLambertMaterial({ color: 0x94a3b8 });
    this.guardrailPool = new THREE.InstancedMesh(railGeo, railMat, 560);
    this.guardrailPool.frustumCulled = false;
    this.scene.add(this.guardrailPool);

    const reflGeo = new THREE.BoxGeometry(0.24, 0.95, 0.24);
    reflGeo.translate(0, 0.48, 0);
    const reflMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
    this.reflectorPool = new THREE.InstancedMesh(reflGeo, reflMat, 560);
    this.reflectorPool.frustumCulled = false;
    this.scene.add(this.reflectorPool);

    const bollardGeo = new THREE.CylinderGeometry(0.14, 0.16, 1.05, 6);
    bollardGeo.translate(0, 0.52, 0);
    const bollardMat = new THREE.MeshLambertMaterial({ color: 0xf97316 });
    this.bollardPool = new THREE.InstancedMesh(bollardGeo, bollardMat, 760);
    this.bollardPool.frustumCulled = false;
    this.scene.add(this.bollardPool);

    const poleGeo = new THREE.CylinderGeometry(0.12, 0.16, 7.6, 5);
    poleGeo.translate(0, 3.8, 0);
    const headGeo = new THREE.BoxGeometry(1.5, 0.24, 0.45);
    const poleMat = new THREE.MeshLambertMaterial({ color: 0x52525b });
    const headMat = new THREE.MeshBasicMaterial({ color: 0xfef3c7 });
    this.polePool = new THREE.InstancedMesh(poleGeo, poleMat, 320);
    this.lampHeadPool = new THREE.InstancedMesh(headGeo, headMat, 320);
    this.polePool.frustumCulled = false;
    this.lampHeadPool.frustumCulled = false;
    this.scene.add(this.polePool, this.lampHeadPool);

    const signGeo = new THREE.BoxGeometry(2.6, 2.2, 0.2);
    signGeo.translate(0, 3.2, 0);
    const signMat = new THREE.MeshLambertMaterial({ color: 0x059669 });
    this.signPool = new THREE.InstancedMesh(signGeo, signMat, 80);
    this.signPool.frustumCulled = false;
    this.scene.add(this.signPool);

    const gantryGeo = new THREE.BoxGeometry(40, 2.2, 1.5);
    const gantryMat = new THREE.MeshLambertMaterial({ color: 0x065f46 });
    const gantryLegGeo = new THREE.CylinderGeometry(0.32, 0.36, 9.6, 6);
    gantryLegGeo.translate(0, 4.8, 0);
    this.gantryPool = new THREE.InstancedMesh(gantryGeo, gantryMat, 30);
    this.gantryLegPool = new THREE.InstancedMesh(gantryLegGeo, poleMat, 60);
    this.gantryPool.frustumCulled = false;
    this.gantryLegPool.frustumCulled = false;
    this.scene.add(this.gantryPool, this.gantryLegPool);

    // 5. Biome Flora, Rocks, Mesas, Cacti & Pylons
    const trunkGeo = new THREE.CylinderGeometry(0.28, 0.44, 3.6, 5);
    trunkGeo.translate(0, 1.8, 0);
    const crownGeo = new THREE.ConeGeometry(2.4, 6.4, 6);
    crownGeo.translate(0, 5.8, 0);
    const trunkMat = new THREE.MeshLambertMaterial({ color: 0x573b26 });
    const crownMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    this.treeTrunkPool = new THREE.InstancedMesh(trunkGeo, trunkMat, 1080);
    this.treeCrownPool = new THREE.InstancedMesh(crownGeo, crownMat, 1080);
    this.treeTrunkPool.frustumCulled = false;
    this.treeCrownPool.frustumCulled = false;
    this.scene.add(this.treeTrunkPool, this.treeCrownPool);

    const bushGeo = new THREE.IcosahedronGeometry(1.1, 0);
    bushGeo.translate(0, 0.65, 0);
    const bushMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    this.bushPool = new THREE.InstancedMesh(bushGeo, bushMat, 760);
    this.bushPool.frustumCulled = false;
    this.scene.add(this.bushPool);

    const rockGeo = new THREE.DodecahedronGeometry(1, 0);
    const rockMat = new THREE.MeshLambertMaterial({ color: 0xa87148, flatShading: true });
    this.rockPool = new THREE.InstancedMesh(rockGeo, rockMat, 420);
    this.rockPool.frustumCulled = false;
    this.scene.add(this.rockPool);

    const mesaGeo = new THREE.CylinderGeometry(0.65, 1.0, 1.0, 7);
    mesaGeo.translate(0, 0.5, 0);
    const mesaMat = new THREE.MeshLambertMaterial({ color: 0xb45309, flatShading: true });
    this.mesaPool = new THREE.InstancedMesh(mesaGeo, mesaMat, 96);
    this.mesaPool.frustumCulled = false;
    this.scene.add(this.mesaPool);

    const cactusGeo = new THREE.CylinderGeometry(0.28, 0.34, 4.2, 6);
    cactusGeo.translate(0, 2.1, 0);
    const cactusMat = new THREE.MeshLambertMaterial({ color: 0x15803d });
    this.cactusPool = new THREE.InstancedMesh(cactusGeo, cactusMat, 180);
    this.cactusPool.frustumCulled = false;
    this.scene.add(this.cactusPool);

    const pylonGeo = new THREE.CylinderGeometry(0.35, 1.25, 28, 4);
    pylonGeo.translate(0, 14, 0);
    const pylonMat = new THREE.MeshLambertMaterial({ color: 0x64748b });
    this.pylonPool = new THREE.InstancedMesh(pylonGeo, pylonMat, 64);
    this.pylonPool.frustumCulled = false;
    this.scene.add(this.pylonPool);

    // 5b. Deep Frontier (1,000+ km) & Architectural Megastructures
    const megaHouseGeo = new THREE.BoxGeometry(1, 1, 1);
    megaHouseGeo.translate(0, 0.5, 0);
    const megaHouseMat = new THREE.MeshLambertMaterial({
      color: 0xffffff,
      map: this.megaHouseTex,
    });
    this.megaHousePool = new THREE.InstancedMesh(megaHouseGeo, megaHouseMat, 140);
    this.megaHousePool.frustumCulled = false;
    this.scene.add(this.megaHousePool);

    const ancientTrunkGeo = new THREE.CylinderGeometry(0.032, 0.085, 1, 8);
    ancientTrunkGeo.translate(0, 0.5, 0);
    const ancientTrunkMat = new THREE.MeshLambertMaterial({ color: 0x452719 });
    this.ancientTrunkPool = new THREE.InstancedMesh(ancientTrunkGeo, ancientTrunkMat, 120);
    this.ancientTrunkPool.frustumCulled = false;
    this.scene.add(this.ancientTrunkPool);

    const ancientCrownGeo = buildGiantAncientCrownGeo();
    const ancientCrownMat = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true });
    this.ancientCrownPool = new THREE.InstancedMesh(ancientCrownGeo, ancientCrownMat, 120);
    this.ancientCrownPool.frustumCulled = false;
    this.scene.add(this.ancientCrownPool);

    const monolithGeo = new THREE.OctahedronGeometry(1, 0);
    monolithGeo.scale(0.55, 1.75, 0.55);
    const monolithMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.anomalyMonolithPool = new THREE.InstancedMesh(monolithGeo, monolithMat, 96);
    this.anomalyMonolithPool.frustumCulled = false;
    this.scene.add(this.anomalyMonolithPool);

    const anomalyRingGeo = new THREE.TorusGeometry(1, 0.09, 8, 24);
    const anomalyRingMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.anomalyRingPool = new THREE.InstancedMesh(anomalyRingGeo, anomalyRingMat, 96);
    this.anomalyRingPool.frustumCulled = false;
    this.scene.add(this.anomalyRingPool);

    const trimGeo = new THREE.BoxGeometry(0.28, 0.24, 24.5);
    trimGeo.translate(0, 0.16, 0);
    const trimMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.frontierTrimPool = new THREE.InstancedMesh(trimGeo, trimMat, 320);
    this.frontierTrimPool.frustumCulled = false;
    this.scene.add(this.frontierTrimPool);

    // 5c. Diverse Roadside, Countryside & Mountain Trail Props (Wind Turbines, Radio Towers, Kiosks, Cabins, Mileposts)
    const wtTowerGeo = new THREE.CylinderGeometry(0.55, 1.35, 34, 8);
    wtTowerGeo.translate(0, 17, 0);
    const wtTowerMat = new THREE.MeshLambertMaterial({ color: 0xf1f5f9 });
    this.windTurbineTowerPool = new THREE.InstancedMesh(wtTowerGeo, wtTowerMat, 48);
    this.windTurbineTowerPool.frustumCulled = false;
    this.scene.add(this.windTurbineTowerPool);

    // 3-blade rotor star built cleanly in a single BufferGeometry
    const rotorPositions: number[] = [];
    for (let b = 0; b < 3; b++) {
      const ang = (b * Math.PI * 2) / 3;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const pts: [number, number][] = [
        [-0.55, 0],
        [0.55, 0],
        [0.24, 15.5],
        [-0.24, 15.5],
      ];
      const rot = (x: number, y: number): [number, number, number] => [
        x * ca - y * sa,
        x * sa + y * ca,
        0,
      ];
      const p0 = rot(pts[0][0], pts[0][1]);
      const p1 = rot(pts[1][0], pts[1][1]);
      const p2 = rot(pts[2][0], pts[2][1]);
      const p3 = rot(pts[3][0], pts[3][1]);
      rotorPositions.push(
        ...p0, ...p1, ...p2,
        ...p0, ...p2, ...p3,
      );
    }
    const wtRotorGeo = new THREE.BufferGeometry();
    wtRotorGeo.setAttribute('position', new THREE.Float32BufferAttribute(rotorPositions, 3));
    wtRotorGeo.computeVertexNormals();
    const wtRotorMat = new THREE.MeshLambertMaterial({ color: 0xe2e8f0, side: THREE.DoubleSide });
    this.windTurbineRotorPool = new THREE.InstancedMesh(wtRotorGeo, wtRotorMat, 48);
    this.windTurbineRotorPool.frustumCulled = false;
    this.scene.add(this.windTurbineRotorPool);

    const radioGeo = new THREE.CylinderGeometry(0.18, 1.85, 42, 4);
    radioGeo.translate(0, 21, 0);
    const radioMat = new THREE.MeshLambertMaterial({ color: 0xef4444 });
    this.radioTowerPool = new THREE.InstancedMesh(radioGeo, radioMat, 36);
    this.radioTowerPool.frustumCulled = false;
    this.scene.add(this.radioTowerPool);

    const kioskGeo = new THREE.BoxGeometry(6.8, 3.8, 5.2);
    kioskGeo.translate(0, 1.9, 0);
    const kioskMat = new THREE.MeshLambertMaterial({ color: 0x38bdf8 });
    this.roadsideKioskPool = new THREE.InstancedMesh(kioskGeo, kioskMat, 96);
    this.roadsideKioskPool.frustumCulled = false;
    this.scene.add(this.roadsideKioskPool);

    const cabinGeo = new THREE.BoxGeometry(7.2, 4.4, 6.2);
    cabinGeo.translate(0, 2.2, 0);
    const cabinMat = new THREE.MeshLambertMaterial({ color: 0x92400e });
    this.trailCabinPool = new THREE.InstancedMesh(cabinGeo, cabinMat, 84);
    this.trailCabinPool.frustumCulled = false;
    this.scene.add(this.trailCabinPool);

    const milepostGeo = new THREE.BoxGeometry(0.32, 1.45, 0.14);
    milepostGeo.translate(0, 0.72, 0);
    const milepostMat = new THREE.MeshLambertMaterial({ color: 0xfacc15 });
    this.milepostPool = new THREE.InstancedMesh(milepostGeo, milepostMat, 180);
    this.milepostPool.frustumCulled = false;
    this.scene.add(this.milepostPool);

    // 5d. Endless Cave Vaulted Tunnel Arches, Craggy Basalt Walls, Cavern Ceilings & Crystals
    const caveArchGeo = new THREE.CylinderGeometry(16.5, 16.5, 28, 12, 1, true, 0, Math.PI);
    caveArchGeo.rotateZ(Math.PI * 0.5);
    caveArchGeo.rotateY(Math.PI * 0.5);
    const caveArchMat = new THREE.MeshLambertMaterial({
      color: 0x1e293b,
      side: THREE.DoubleSide,
      flatShading: true,
    });
    this.caveArchPool = new THREE.InstancedMesh(caveArchGeo, caveArchMat, 180);
    this.caveArchPool.frustumCulled = false;
    this.scene.add(this.caveArchPool);

    const caveWallGeo = new THREE.DodecahedronGeometry(1, 0);
    const caveWallMat = new THREE.MeshLambertMaterial({
      color: 0x262b38,
      flatShading: true,
    });
    this.caveWallPool = new THREE.InstancedMesh(caveWallGeo, caveWallMat, 520);
    this.caveWallPool.frustumCulled = false;
    this.scene.add(this.caveWallPool);

    const caveCeilingGeo = new THREE.BoxGeometry(1, 1, 1);
    const caveCeilingMat = new THREE.MeshLambertMaterial({
      color: 0x0f172a,
      flatShading: true,
    });
    this.caveCeilingPool = new THREE.InstancedMesh(caveCeilingGeo, caveCeilingMat, 260);
    this.caveCeilingPool.frustumCulled = false;
    this.scene.add(this.caveCeilingPool);

    const caveCrystalGeo = new THREE.OctahedronGeometry(1, 0);
    caveCrystalGeo.scale(0.45, 1.85, 0.45);
    const caveCrystalMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.caveCrystalPool = new THREE.InstancedMesh(caveCrystalGeo, caveCrystalMat, 640);
    this.caveCrystalPool.frustumCulled = false;
    this.scene.add(this.caveCrystalPool);

    // 5e. Cosmic Frontier Boost Pads & Space Teleportation Portals
    const boostPadGeo = new THREE.BoxGeometry(3.4, 0.08, 10);
    const boostPadMat = new THREE.MeshBasicMaterial({
      color: 0x06b6d4,
      transparent: true,
      opacity: 0.78,
    });
    this.cosmicBoostPadPool = new THREE.InstancedMesh(boostPadGeo, boostPadMat, 48);
    this.cosmicBoostPadPool.count = 0;
    this.cosmicBoostPadPool.frustumCulled = false;
    this.cosmicBoostPadPool.visible = !this.worldHidden && this.mapId === 'cosmic_frontier';
    this.scene.add(this.cosmicBoostPadPool);

    const portalGeo = new THREE.TorusGeometry(9.5, 0.72, 10, 32);
    const portalMat = new THREE.MeshBasicMaterial({ color: 0xc084fc });
    this.cosmicPortalPool = new THREE.InstancedMesh(portalGeo, portalMat, 16);
    this.cosmicPortalPool.count = 0;
    this.cosmicPortalPool.frustumCulled = false;
    this.cosmicPortalPool.visible = !this.worldHidden && this.mapId === 'cosmic_frontier';
    this.scene.add(this.cosmicPortalPool);
    this.disposables.push(boostPadGeo, boostPadMat, portalGeo, portalMat);

    // 6. 2-Level Craggy Mountain LOD Pools (Varied sculpted ridges, rich density across all maps!)
    const lod0GeoA = buildCraggyMountainGeo(9, 4, 1.4);
    const lod0GeoB = buildCraggyMountainGeo(10, 4, 3.8);
    const lod0Mat = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true });
    const lod0SnowMat = new THREE.MeshLambertMaterial({ color: 0xf8fafc, flatShading: true });
    this.lod0PeakPool = new THREE.InstancedMesh(lod0GeoA, lod0Mat, 260);
    this.lod0PeakAltPool = new THREE.InstancedMesh(lod0GeoB, lod0Mat, 260);
    this.lod0SnowPool = new THREE.InstancedMesh(lod0GeoA, lod0SnowMat, 380);
    this.lod0PeakPool.frustumCulled = false;
    this.lod0PeakAltPool.frustumCulled = false;
    this.lod0SnowPool.frustumCulled = false;
    this.scene.add(this.lod0PeakPool, this.lod0PeakAltPool, this.lod0SnowPool);

    const lod1Geo = buildCraggyMountainGeo(7, 3, 2.2);
    const lod1Mat = new THREE.MeshLambertMaterial({ color: 0x64748b, flatShading: true });
    this.lod1SilhouettePool = new THREE.InstancedMesh(lod1Geo, lod1Mat, 360);
    this.lod1SilhouettePool.frustumCulled = false;
    this.scene.add(this.lod1SilhouettePool);

    // 7. Single-draw-call Ultra Horizon Skyline / Landmark Ring (950m..3,200m all around)
    const ultraCityGeo = new THREE.CylinderGeometry(0.46, 0.66, 1, 4);
    ultraCityGeo.rotateY(Math.PI * 0.25);
    ultraCityGeo.translate(0, 0.5, 0);
    const ultraCityMat = new THREE.MeshLambertMaterial({
      color: 0xffffff,
      map: this.skyscraperTex,
    });
    this.ultraHorizonCityPool = new THREE.InstancedMesh(ultraCityGeo, ultraCityMat, 220);
    this.ultraHorizonCityPool.count = 0;
    this.ultraHorizonCityPool.frustumCulled = false;
    this.scene.add(this.ultraHorizonCityPool);

    this.disposables.push(ultraCityGeo, ultraCityMat);

    this.disposables.push(
      buildingGeo,
      buildingMat,
      resGeo,
      resMat,
      wingGeo,
      wingMat,
      spireGeo,
      spireMat,
      avenueTex,
      avenueGeo,
      avenueMat,
      billboardGeo,
      billboardMat,
      curvedGeo,
      curvedMat,
      trailGeo,
      trailMat,
      bridgeGeo,
      bridgeMat,
      tunnelGeo,
      tunnelMat,
      suspGeo,
      suspMat,
      waterGeo,
      waterMat,
      fallGeo,
      fallMat,
      tlPoleGeo,
      tlPoleMat,
      lensGeo,
      nsLensMat,
      ewLensMat,
      railGeo,
      railMat,
      reflGeo,
      reflMat,
      bollardGeo,
      bollardMat,
      poleGeo,
      headGeo,
      poleMat,
      headMat,
      signGeo,
      signMat,
      gantryGeo,
      gantryMat,
      gantryLegGeo,
      trunkGeo,
      crownGeo,
      trunkMat,
      crownMat,
      bushGeo,
      bushMat,
      rockGeo,
      rockMat,
      mesaGeo,
      mesaMat,
      cactusGeo,
      cactusMat,
      pylonGeo,
      pylonMat,
      megaHouseGeo,
      megaHouseMat,
      ancientTrunkGeo,
      ancientTrunkMat,
      ancientCrownGeo,
      ancientCrownMat,
      monolithGeo,
      monolithMat,
      anomalyRingGeo,
      anomalyRingMat,
      trimGeo,
      trimMat,
      wtTowerGeo,
      wtTowerMat,
      wtRotorGeo,
      wtRotorMat,
      radioGeo,
      radioMat,
      kioskGeo,
      kioskMat,
      cabinGeo,
      cabinMat,
      milepostGeo,
      milepostMat,
      caveArchGeo,
      caveArchMat,
      caveWallGeo,
      caveWallMat,
      caveCeilingGeo,
      caveCeilingMat,
      caveCrystalGeo,
      caveCrystalMat,
      lod0GeoA,
      lod0GeoB,
      lod0Mat,
      lod0SnowMat,
      lod1Geo,
      lod1Mat,
    );
  }

  private buildLod0MountainCell(activeMap: MapId, gx: number, gz: number): Lod0MountainCell | false {
    if (activeMap === 'endless_cave' || activeMap === 'cosmic_frontier') return false;
    const threshold =
      activeMap === 'mountain'
        ? 0.08
        : activeMap === 'alpine_coast'
          ? 0.14
          : activeMap === 'horizon_valley'
            ? 0.20
            : activeMap === 'desert_frontier'
              ? 0.30
              : 0.24;
    const baseX = gx * MOUNTAIN_CELL;
    const baseZ = gz * MOUNTAIN_CELL;
    const pRand = cellHash(gx, gz, 991);
    if (pRand < threshold) return false;

    const mx = baseX + cellHash(gx, gz, 992) * MOUNTAIN_CELL;
    const mz = baseZ + cellHash(gx, gz, 993) * MOUNTAIN_CELL;
    const deep = isDeepFrontier(mx, mz);
    const rad = deep ? 480 + pRand * 520 : 120 + pRand * 185;
    const yaw = pRand * Math.PI * 2;
    const asym = 0.78 + cellHash(gx, gz, 995) * 0.44;
    const radX = rad * asym;
    const radZ = rad * (1.8 - asym);
    // Validate clearance against the FULL displaced asymmetrical mountain skirt (never overlaps any road!)
    const maxActualRad = Math.max(radX, radZ) * 1.3;
    if (!isMountainClear(mx, mz, maxActualRad, activeMap)) return false;

    const height = deep
      ? 7000 + cellHash(gx, gz, 994) * 1000
      : activeMap === 'mountain' || activeMap === 'alpine_coast'
        ? 190 + cellHash(gx, gz, 994) * 280
        : 125 + cellHash(gx, gz, 994) * 215;
    const my =
      activeMap === 'mountain'
        ? Math.min(
            getRawTerrainHeight(mx, mz, activeMap),
            getRawTerrainHeight(mx - radX * 0.9, mz, activeMap),
            getRawTerrainHeight(mx + radX * 0.9, mz, activeMap),
            getRawTerrainHeight(mx, mz - radZ * 0.9, activeMap),
            getRawTerrainHeight(mx, mz + radZ * 0.9, activeMap),
          ) - 55
        : getRawTerrainHeight(mx, mz, activeMap) - 24;

    let peakColorHex = 0x52525b;
    if (deep) {
      peakColorHex = pRand > 0.72 ? 0x3b3556 : 0x475569;
    } else if (activeMap === 'mountain') {
      peakColorHex = pRand > 0.5 ? 0x3f6212 : 0x4b5563;
    } else if (activeMap === 'tropical_jungle') {
      peakColorHex = 0x166534;
    } else if (activeMap === 'desert_frontier' || activeMap === 'serpent_canyon') {
      peakColorHex = 0x9a3412;
    } else if (activeMap === 'neon_pass') {
      peakColorHex = 0x1e293b;
    }

    const variant: 0 | 1 = ((gx + gz) & 1) === 0 ? 0 : 1;

    const peakMat = new Float32Array(16);
    writeYMatrixToArray(peakMat, 0, mx, my + height * 0.5, mz, yaw, radX, height, radZ);

    let snowMat: Float32Array | null = null;
    if (
      activeMap === 'horizon_valley' ||
      activeMap === 'alpine_coast' ||
      activeMap === 'mountain' ||
      deep
    ) {
      snowMat = new Float32Array(16);
      writeYMatrixToArray(
        snowMat,
        0,
        mx,
        my + height * 0.825,
        mz,
        yaw,
        radX * 0.36,
        height * 0.36,
        radZ * 0.36,
      );
    }

    const hitbox = computeMountainHitbox(mx, mz, radX, radZ, yaw, my, height);

    return { peakMat, peakColorHex, variant, snowMat, hitbox };
  }

  private buildLod1MountainCell(activeMap: MapId, gx: number, gz: number): Lod1MountainCell | false {
    if (activeMap === 'endless_cave' || activeMap === 'cosmic_frontier') return false;
    const mx = (gx + cellHash(gx, gz, 401)) * DISTANT_CELL;
    const mz = (gz + cellHash(gx, gz, 402)) * DISTANT_CELL;
    const pRand = cellHash(gx, gz, 403);
    if (pRand < 0.08) return false;
    const deep = isDeepFrontier(mx, mz);
    const rad = deep ? 850 + pRand * 650 : 300 + pRand * 280;
    const asym = 0.8 + cellHash(gx, gz, 405) * 0.42;
    const radX = rad * asym;
    const radZ = rad * (1.82 - asym);
    const maxActualRad = Math.max(radX, radZ) * 1.32;
    if (!isMountainClear(mx, mz, maxActualRad + 110, activeMap)) return false;

    const baseElev =
      activeMap === 'mountain'
        ? Math.min(
            getRawTerrainHeight(mx, mz, activeMap),
            getRawTerrainHeight(mx - radX * 0.85, mz, activeMap),
            getRawTerrainHeight(mx + radX * 0.85, mz, activeMap),
            getRawTerrainHeight(mx, mz - radZ * 0.85, activeMap),
            getRawTerrainHeight(mx, mz + radZ * 0.85, activeMap),
          ) - 165
        : -24;
    const height = deep
      ? 7000 + cellHash(gx, gz, 404) * 1000
      : activeMap === 'alpine_coast' || activeMap === 'mountain'
        ? 340 + cellHash(gx, gz, 404) * 340
        : 240 + cellHash(gx, gz, 404) * 280;

    const yaw = pRand * Math.PI * 2;
    const mat = new Float32Array(16);
    writeYMatrixToArray(
      mat,
      0,
      mx,
      baseElev + height * 0.45 - 15,
      mz,
      yaw,
      radX,
      height,
      radZ,
    );
    const hitbox = computeMountainHitbox(mx, mz, radX, radZ, yaw, baseElev - 15, height);
    return { mx, mz, mat, variant: ((gx + gz) & 1) === 0 ? 0 : 1, hitbox };
  }

  private updateMountainGrid(
    playerX: number,
    playerZ: number,
    sync = false,
    vx = 0,
    vz = 0,
    profile?: LoadingSpeedProfile,
  ): boolean {
    const pmx = Math.floor(playerX / MOUNTAIN_CELL);
    const pmz = Math.floor(playerZ / MOUNTAIN_CELL);
    const needLod0 = pmx !== this.lastMountainGx || pmz !== this.lastMountainGz;

    const dgx = Math.floor(playerX / DISTANT_CELL);
    const dgz = Math.floor(playerZ / DISTANT_CELL);
    const needLod1 = dgx !== this.lastDistantGx || dgz !== this.lastDistantGz;

    if (!needLod0 && !needLod1) return false;

    const activeMap = this.mapId;
    const speedMs = Math.hypot(vx, vz);
    const loadProfile = profile ?? computeLoadingSpeedProfile(speedMs);
    const hasDir = speedMs > 25;
    const dirX = hasDir ? vx / speedMs : 0;
    const dirZ = hasDir ? vz / speedMs : 0;
    const ultraRelativistic = !sync && speedMs >= 50000;

    if (needLod0) {
      this.lastMountainGx = pmx;
      this.lastMountainGz = pmz;
      const gen = ++this.lod0Gen;
      sortCellOffsetsByVelocity(this.mountainOffsets, vx, vz, this.prioritizedMountainOffsets);

      const uncachedLod0: { gx: number; gz: number }[] = [];

      const stageLod0Cell = (cell: Lod0MountainCell | false) => {
        if (!cell) return;
        _color.setHex(cell.peakColorHex);
        stageMatrix16(
          cell.variant === 0 ? this.stagedLod0Peak : this.stagedLod0PeakAlt,
          cell.peakMat,
          _color,
        );
        if (cell.snowMat) {
          stageMatrix16(this.stagedLod0Snow, cell.snowMat);
        }
      };

      const runLod0Immediate = () => {
        this.stagedLod0Peak.count = 0;
        this.stagedLod0PeakAlt.count = 0;
        this.stagedLod0Snow.count = 0;
        for (let i = 0; i < this.prioritizedMountainOffsets.length; i++) {
          const offset = this.prioritizedMountainOffsets[i];
          const gx = pmx + offset.dx;
          const gz = pmz + offset.dz;
          const key = `${activeMap}:${gx}:${gz}`;
          let cell = this.lod0MountainCache.get(key);
          const forwardCone =
            hasDir &&
            loadProfile.syncForwardCone &&
            offset.dx * dirX + offset.dz * dirZ >= 0.3;
          const shouldBuildSync =
            sync ||
            (ultraRelativistic
              ? offset.ring <= 2 || forwardCone
              : offset.ring <= loadProfile.syncRingMountains || forwardCone);
          if (cell === undefined && shouldBuildSync) {
            cell = this.buildLod0MountainCell(activeMap, gx, gz);
            this.lod0MountainCache.set(key, cell);
          }
          if (cell !== undefined) {
            stageLod0Cell(cell);
          } else if (!ultraRelativistic) {
            uncachedLod0.push({ gx, gz });
          }
        }
        commitStagedPool(this.stagedLod0Peak);
        commitStagedPool(this.stagedLod0PeakAlt);
        commitStagedPool(this.stagedLod0Snow);
      };

      if (!sync) {
        const LOD0_BATCH = loadProfile.mountainBatchSize;
        runLod0Immediate();
        const lod0Tasks: StaggeredTask[] = [];
        if (!ultraRelativistic && uncachedLod0.length > 0) {
          for (let start = 0; start < uncachedLod0.length; start += LOD0_BATCH) {
            const slice = uncachedLod0.slice(start, start + LOD0_BATCH);
            lod0Tasks.push({
              priority: 10 + Math.floor(start / LOD0_BATCH),
              run: () => {
                if (this.mapId !== activeMap || this.lod0Gen !== gen) return;
                for (let i = 0; i < slice.length; i++) {
                  const { gx, gz } = slice[i];
                  const key = `${activeMap}:${gx}:${gz}`;
                  let cell = this.lod0MountainCache.get(key);
                  if (cell === undefined) {
                    cell = this.buildLod0MountainCell(activeMap, gx, gz);
                    this.lod0MountainCache.set(key, cell);
                  }
                  stageLod0Cell(cell);
                }
              },
            });
          }
        }
        if (lod0Tasks.length > 0) {
          this.mountainAssetLoader.schedule(
            () => {},
            lod0Tasks,
            () => {
              if (this.mapId !== activeMap || this.lod0Gen !== gen) return;
              commitStagedPool(this.stagedLod0Peak);
              commitStagedPool(this.stagedLod0PeakAlt);
              commitStagedPool(this.stagedLod0Snow);
            },
            loadProfile.syncDrain,
            {
              minBudgetMs: loadProfile.minBudgetMs,
              idleTimeoutMs: loadProfile.idleTimeoutMs,
            },
          );
        } else {
          this.mountainAssetLoader.cancel();
        }
      } else {
        this.mountainAssetLoader.cancel();
        runLod0Immediate();
      }
    }

    if (needLod1) {
      this.lastDistantGx = dgx;
      this.lastDistantGz = dgz;
      const gen = ++this.lod1Gen;
      sortCellOffsetsByVelocity(this.distantOffsets, vx, vz, this.prioritizedDistantOffsets);

      const uncachedLod1: { gx: number; gz: number }[] = [];

      const stageLod1Cell = (cell: Lod1MountainCell | false) => {
        if (!cell) return;
        if (Math.hypot(cell.mx - playerX, cell.mz - playerZ) < 3100) return;
        stageMatrix16(this.stagedLod1Silhouette, cell.mat);
      };

      const runLod1Immediate = () => {
        this.stagedLod1Silhouette.count = 0;
        for (let i = 0; i < this.prioritizedDistantOffsets.length; i++) {
          const offset = this.prioritizedDistantOffsets[i];
          if (Math.abs(offset.dx) <= 2 && Math.abs(offset.dz) <= 2) continue;
          const gx = dgx + offset.dx;
          const gz = dgz + offset.dz;
          const key = `${activeMap}:${gx}:${gz}`;
          let cell = this.lod1MountainCache.get(key);
          const forwardCone =
            hasDir &&
            loadProfile.syncForwardCone &&
            offset.dx * dirX + offset.dz * dirZ >= 0.25;
          const shouldBuildSync =
            sync ||
            (ultraRelativistic
              ? forwardCone || offset.ring <= 3
              : offset.ring <= loadProfile.syncRingDistant || forwardCone);
          if (cell === undefined && shouldBuildSync) {
            cell = this.buildLod1MountainCell(activeMap, gx, gz);
            this.lod1MountainCache.set(key, cell);
          }
          if (cell !== undefined) {
            stageLod1Cell(cell);
          } else if (!ultraRelativistic) {
            uncachedLod1.push({ gx, gz });
          }
        }
        commitStagedPool(this.stagedLod1Silhouette);
      };

      if (!sync) {
        const LOD1_BATCH = loadProfile.distantBatchSize;
        runLod1Immediate();
        const lod1Tasks: StaggeredTask[] = [];
        if (!ultraRelativistic && uncachedLod1.length > 0) {
          for (let start = 0; start < uncachedLod1.length; start += LOD1_BATCH) {
            const slice = uncachedLod1.slice(start, start + LOD1_BATCH);
            lod1Tasks.push({
              priority: 12 + Math.floor(start / LOD1_BATCH),
              run: () => {
                if (this.mapId !== activeMap || this.lod1Gen !== gen) return;
                for (let i = 0; i < slice.length; i++) {
                  const { gx, gz } = slice[i];
                  const key = `${activeMap}:${gx}:${gz}`;
                  let cell = this.lod1MountainCache.get(key);
                  if (cell === undefined) {
                    cell = this.buildLod1MountainCell(activeMap, gx, gz);
                    this.lod1MountainCache.set(key, cell);
                  }
                  stageLod1Cell(cell);
                }
              },
            });
          }
        }
        if (lod1Tasks.length > 0) {
          this.distantMountainAssetLoader.schedule(
            () => {},
            lod1Tasks,
            () => {
              if (this.mapId !== activeMap || this.lod1Gen !== gen) return;
              commitStagedPool(this.stagedLod1Silhouette);
            },
            loadProfile.syncDrain,
            {
              minBudgetMs: loadProfile.minBudgetMs,
              idleTimeoutMs: loadProfile.idleTimeoutMs,
            },
          );
        } else {
          this.distantMountainAssetLoader.cancel();
        }
      } else {
        this.distantMountainAssetLoader.cancel();
        runLod1Immediate();
      }
    }

    return true;
  }

  private pushScratchY(
    poolId: PoolId,
    x: number,
    y: number,
    z: number,
    yaw: number,
    sx: number,
    sy: number,
    sz: number,
    colorHex?: number,
  ): void {
    const c = this.scratchCounts[poolId];
    if (c >= SCRATCH_CAP_PER_POOL) return;
    writeYMatrixToArray(this.scratchMatrices[poolId], c * 16, x, y, z, yaw, sx, sy, sz);
    const cBuf = this.scratchColors[poolId];
    if (cBuf) {
      if (colorHex !== undefined) _color.setHex(colorHex);
      const ci = c * 3;
      cBuf[ci] = _color.r;
      cBuf[ci + 1] = _color.g;
      cBuf[ci + 2] = _color.b;
    }
    this.scratchCounts[poolId] = c + 1;
  }

  private pushScratchEuler(
    poolId: PoolId,
    x: number,
    y: number,
    z: number,
    rx: number,
    ry: number,
    rz: number,
    sx: number,
    sy: number,
    sz: number,
  ): void {
    const c = this.scratchCounts[poolId];
    if (c >= SCRATCH_CAP_PER_POOL) return;
    writeEulerMatrixToArray(this.scratchMatrices[poolId], c * 16, x, y, z, rx, ry, rz, sx, sy, sz);
    this.scratchCounts[poolId] = c + 1;
  }

  private buildStreamCell(activeMap: MapId, cx: number, cz: number): StreamCellData {
    this.scratchCounts.fill(0);
    const obstacles: ObstacleBox[] = [];

    const baseX = cx * STREAM_CELL;
    const baseZ = cz * STREAM_CELL;
    const midX = baseX + STREAM_CELL * 0.5;
    const midZ = baseZ + STREAM_CELL * 0.5;

    if (activeMap === 'endless_cave') {
      const crystalPalette = [0x22d3ee, 0xa855f7, 0x34d399, 0x38bdf8, 0xf59e0b];
      const roadAtMidZ = getMapWindingRoadX(midZ, 'endless_cave');
      const nearCorridor = Math.abs(midX - roadAtMidZ) < 230;
      if (nearCorridor) {
        for (let step = 0; step < 8; step++) {
          const pz = baseZ + 16 + step * 30;
          const rx = getMapWindingRoadX(pz, 'endless_cave');
          if (Math.abs(rx - midX) > 175) continue;
          const gy = getCaveFloorElevation(pz);
          const info = getCaveSectionInfo(pz);
          const r1 = cellHash(cx, cz, step * 7 + 1);
          const r2 = cellHash(cx, cz, step * 7 + 2);
          const r3 = cellHash(cx, cz, step * 7 + 3);

          // Flanking basalt cave rock pillars
          for (const side of [-1, 1]) {
            const wallX = rx + side * (info.halfWidthM + 5.2 + r1 * 3.5);
            const wScale = 7.5 + r2 * 6.5;
            const hScale = Math.max(12, info.ceilingHeightM * (0.68 + r3 * 0.35));
            this.pushScratchEuler(
              PoolId.CaveWall,
              wallX,
              gy + hScale * 0.44,
              pz,
              r1 * 0.4,
              r2 * Math.PI,
              side * 0.18,
              wScale,
              hScale,
              11.5,
            );
          }

          // Overhead cavern ceiling rock canopy
          this.pushScratchY(
            PoolId.CaveCeiling,
            rx,
            gy + info.ceilingHeightM + 3.2,
            pz,
            0,
            info.halfWidthM * 2.45 + 16,
            6.5,
            34,
          );

          // Glowing bioluminescent cave crystals (denser in crystal caverns)
          const crystalHex = crystalPalette[(Math.abs(cx + cz) + step) % crystalPalette.length];
          const crystalCount = info.cavernFactor >= 0.7 ? 2 : step % 2 === 0 ? 1 : 0;
          for (let k = 0; k < crystalCount; k++) {
            const side = (step + k) % 2 === 0 ? -1 : 1;
            const cDist = info.halfWidthM - 0.6 + (k === 1 ? 2.4 : 0);
            const cxPos = rx + side * cDist;
            const czPos = pz + (k === 1 ? 11 : -5);
            const cScale = (info.cavernFactor >= 0.7 ? 3.2 : 1.9) + r3 * 2.6;
            this.pushScratchY(
              PoolId.CaveCrystal,
              cxPos,
              gy + cScale * 1.15,
              czPos,
              (r1 + k) * Math.PI,
              cScale,
              cScale * (1.25 + r2 * 0.6),
              cScale,
              crystalHex,
            );
          }
        }
      }

      const entries: CellPoolSlice[] = [];
      for (let pid = 0; pid < PoolId.COUNT; pid++) {
        const count = this.scratchCounts[pid];
        if (count <= 0) continue;
        const cSrc = this.scratchColors[pid];
        entries.push({
          poolId: pid as PoolId,
          count,
          matrices: this.scratchMatrices[pid].slice(0, count * 16),
          colors: cSrc ? cSrc.slice(0, count * 3) : null,
        });
      }
      return { entries, obstacles };
    }

    if (activeMap === 'cosmic_frontier') {
      const cosmicPalette = [0x22d3ee, 0xa855f7, 0x38bdf8, 0xfbbf24];
      const roadX = getCosmicRoadCenterX(midZ);
      const deckY = getCosmicDeckElevation(midZ);
      // Floating asteroids, cosmic monoliths & glowing crystal clusters around the space highway
      for (let i = 0; i < 6; i++) {
        const r1 = cellHash(cx, cz, i * 11 + 3);
        const r2 = cellHash(cx, cz, i * 11 + 5);
        const r3 = cellHash(cx, cz, i * 11 + 7);
        const side = i % 2 === 0 ? 1 : -1;
        const ax = midX + (r1 - 0.5) * STREAM_CELL;
        const az = midZ + (r2 - 0.5) * STREAM_CELL;
        if (Math.abs(ax - getCosmicRoadCenterX(az)) < 42) continue;
        const ay = deckY + (r3 - 0.45) * 85;
        if (i < 3) {
          const rockS = 4 + r3 * 16;
          this.pushScratchEuler(
            PoolId.Rock,
            ax,
            ay,
            az,
            r1 * Math.PI,
            r2 * Math.PI,
            r3 * Math.PI,
            rockS * 1.2,
            rockS,
            rockS * 0.9,
          );
        } else if (i === 3) {
          const cS = 3.2 + r1 * 4.5;
          this.pushScratchY(
            PoolId.CaveCrystal,
            roadX + side * (24 + r2 * 22),
            deckY + (r3 - 0.3) * 14,
            az,
            r1 * Math.PI,
            cS,
            cS * 1.6,
            cS,
            cosmicPalette[(Math.abs(cx + cz) + i) % cosmicPalette.length],
          );
        } else {
          const monoH = 26 + r2 * 48;
          this.pushScratchY(
            PoolId.AnomalyMonolith,
            ax,
            ay,
            az,
            r1 * Math.PI,
            monoH * 0.25,
            monoH * 0.5,
            monoH * 0.25,
            0x22d3ee,
          );
          this.pushScratchY(
            PoolId.AnomalyRing,
            ax,
            ay,
            az,
            r2 * Math.PI,
            monoH * 0.42,
            monoH * 0.42,
            monoH * 0.42,
            0xa855f7,
          );
        }
      }

      const entries: CellPoolSlice[] = [];
      for (let pid = 0; pid < PoolId.COUNT; pid++) {
        const count = this.scratchCounts[pid];
        if (count <= 0) continue;
        const cSrc = this.scratchColors[pid];
        entries.push({
          poolId: pid as PoolId,
          count,
          matrices: this.scratchMatrices[pid].slice(0, count * 16),
          colors: cSrc ? cSrc.slice(0, count * 3) : null,
        });
      }
      return { entries, obstacles };
    }

    if (activeMap === 'mountain') {
      const streamPeriod = 1400;
      const centerPeriodZ = Math.round((midZ + 350) / streamPeriod) * streamPeriod - 350;
      if (centerPeriodZ >= baseZ - 70 && centerPeriodZ <= baseZ + STREAM_CELL + 70) {
        const roadXAtStream = getMapWindingRoadX(centerPeriodZ, 'mountain');
        const wy = getMountainClimbElevation(centerPeriodZ) - 1.32;
        for (let seg = 0; seg < 6; seg++) {
          const sx = baseX + 20.8 + seg * 41.6;
          if (Math.abs(sx - roadXAtStream) < 7.5) continue;
          const sz = centerPeriodZ + Math.sin(sx * 0.0042) * 42;
          this.pushScratchY(PoolId.WaterTile, sx, wy, sz, 0, 0.19, 1, 0.2);
        }
      }
    } else {
      const waterCheck = queryWater(midX, midZ, activeMap);
      const horizonRiverSpan =
        activeMap === 'horizon_valley' && Math.abs(midZ - getHorizonRiverCenterZ(midX)) < 175;
      if (waterCheck.inWater || horizonRiverSpan) {
        if (!(activeMap === 'horizon_valley' && midX > 2250)) {
          const wy = activeMap === 'horizon_valley' ? -1.05 : -1.2;
          this.pushScratchY(PoolId.WaterTile, midX, wy, midZ, 0, 1, 1, 1);
        }
        if (
          activeMap === 'tropical_jungle' &&
          Math.abs(midX - getMapWindingRoadX(midZ, activeMap)) > 110
        ) {
          this.pushScratchY(PoolId.Waterfall, midX, 16, midZ - 26, (cx % 3) * 0.4, 1, 1, 1);
        }
      }
    }

    const nearestNsLine =
      activeMap === 'desert_frontier'
        ? Math.abs(midX - 1200) < Math.abs(midX)
          ? 1200
          : 0
        : getNearestHighwayLine(midX);
    const nearestEwLine = getNearestHighwayLine(midZ);
    const isNsHighwayCell =
      (activeMap === 'horizon_valley' || activeMap === 'desert_frontier') &&
      Math.abs(baseX - nearestNsLine) < 1;
    const isEwHighwayCell =
      (activeMap === 'horizon_valley' || activeMap === 'desert_frontier') &&
      Math.abs(baseZ - nearestEwLine) < 1;
    const isCityCell = isInCityDistrict(midX, midZ, activeMap);
    const frontierBlend = getFrontierBlend(midX, midZ);

    if (isNsHighwayCell) {
      for (let s = 0; s < 10; s++) {
        const zPos = baseZ + s * 25 + 12.5;
        if (Math.abs(zPos - nearestEwLine) < 30) continue;
        const gy = getRawTerrainHeight(nearestNsLine, zPos, activeMap);

        if (hasGuardrailAt(nearestNsLine, zPos, 'ns', activeMap)) {
          for (const side of [-19.4, 19.4]) {
            this.pushScratchY(PoolId.Guardrail, nearestNsLine + side, gy, zPos, 0, 1, 1, 1);
            this.pushScratchY(PoolId.Reflector, nearestNsLine + side, gy, zPos - 12, 0, 1, 1, 1);
            obstacles.push({
              x: nearestNsLine + side,
              z: zPos,
              halfW: 0.45,
              halfD: 12.25,
              minY: gy - 0.5,
              maxY: gy + 1.15,
            });
          }
        }

        if (frontierBlend > 0.05) {
          for (const side of [-18.4, 18.4]) {
            this.pushScratchY(
              PoolId.FrontierTrim,
              nearestNsLine + side,
              gy,
              zPos,
              0,
              1,
              1,
              1,
              s % 2 === 0 ? 0x38bdf8 : 0xf59e0b,
            );
          }
        }

        // Denser roadside bollards along straight highways for sharper visual speed cue
        for (const side of [-22.2, 22.2]) {
          this.pushScratchY(PoolId.Bollard, nearestNsLine + side, gy, zPos, 0, 1, 1, 1);
        }
        if (s % 2 === 0) {
          for (const side of [-20.4, 20.4]) {
            this.pushScratchY(PoolId.Pole, nearestNsLine + side, gy, zPos, 0, 1, 1, 1);
            this.pushScratchY(
              PoolId.LampHead,
              nearestNsLine + side + (side < 0 ? 0.85 : -0.85),
              gy + 7.5,
              zPos,
              0,
              1,
              1,
              1,
            );
          }
        }
        if (activeMap === 'desert_frontier' && s % 3 === 0) {
          const mileSide = s % 6 === 0 ? -24.5 : 24.5;
          this.pushScratchY(PoolId.Milepost, nearestNsLine + mileSide, gy, zPos, 0, 1, 1, 1);
        }
      }

      if (activeMap === 'horizon_valley' && Math.abs(baseZ - nearestEwLine) < STREAM_CELL) {
        const ix = Math.round(nearestNsLine / HIGHWAY_GRID_SPACING) * HIGHWAY_GRID_SPACING;
        const iz = Math.round(nearestEwLine / HIGHWAY_GRID_SPACING) * HIGHWAY_GRID_SPACING;
        const corners: [number, number][] = [
          [-22, -22],
          [22, -22],
          [-22, 22],
          [22, 22],
        ];
        for (const [ox, oz] of corners) {
          this.pushScratchY(PoolId.TlPole, ix + ox, 0, iz + oz, 0, 1, 1, 1);
          this.pushScratchY(PoolId.TlNsLens, ix + ox, 6.4, iz + oz, 0, 1, 1, 1);
          this.pushScratchY(PoolId.TlEwLens, ix + ox, 5.4, iz + oz, 0, 1, 1, 1);
        }
      }

      if (Math.abs(baseZ - nearestEwLine) > 100) {
        const sz = baseZ + 125;
        this.pushScratchY(
          PoolId.Sign,
          nearestNsLine + 22.5,
          getRawTerrainHeight(nearestNsLine + 22.5, sz, activeMap),
          sz,
          0,
          1,
          1,
          1,
        );
      }

      if (cz % 2 === 0 && Math.abs(baseZ - nearestEwLine) > 120) {
        const gz = baseZ + 125;
        const gy = getRawTerrainHeight(nearestNsLine, gz, activeMap);
        this.pushScratchY(PoolId.Gantry, nearestNsLine, gy + 9.2, gz, 0, 1, 1, 1);
        for (const lx of [-19.8, 19.8]) {
          this.pushScratchY(PoolId.GantryLeg, nearestNsLine + lx, gy, gz, 0, 1, 1, 1);
        }
      }

      if (cz % 2 === 1 && Math.abs(baseZ - nearestEwLine) > 120) {
        const bz = baseZ + 60;
        const side = cx % 2 === 0 ? -32 : 32;
        this.pushScratchY(
          PoolId.Billboard,
          nearestNsLine + side,
          getRawTerrainHeight(nearestNsLine + side, bz, activeMap),
          bz,
          side < 0 ? 0.35 : -0.35,
          1,
          1,
          1,
          BILLBOARD_PALETTE[Math.abs(cz) % BILLBOARD_PALETTE.length],
        );
      }
    }

    if (isEwHighwayCell && !isNsHighwayCell) {
      for (let s = 0; s < 10; s++) {
        const xPos = baseX + s * 25 + 12.5;
        if (Math.abs(xPos - nearestNsLine) < 30) continue;
        const gy = getRawTerrainHeight(xPos, nearestEwLine, activeMap);
        if (hasGuardrailAt(xPos, nearestEwLine, 'ew', activeMap)) {
          for (const side of [-17.4, 17.4]) {
            this.pushScratchY(PoolId.Guardrail, xPos, gy, nearestEwLine + side, Math.PI / 2, 1, 1, 1);
            this.pushScratchY(
              PoolId.Reflector,
              xPos - 12,
              gy,
              nearestEwLine + side,
              Math.PI / 2,
              1,
              1,
              1,
            );
            obstacles.push({
              x: xPos,
              z: nearestEwLine + side,
              halfW: 12.25,
              halfD: 0.45,
              minY: gy - 0.5,
              maxY: gy + 1.15,
            });
          }
        }
        if (frontierBlend > 0.05) {
          for (const side of [-16.4, 16.4]) {
            this.pushScratchY(
              PoolId.FrontierTrim,
              xPos,
              gy,
              nearestEwLine + side,
              Math.PI / 2,
              1,
              1,
              1,
              s % 2 === 0 ? 0x38bdf8 : 0xf59e0b,
            );
          }
        }
        if (s % 2 === 0 && activeMap === 'horizon_valley') {
          for (const side of [-18.4, 18.4]) {
            this.pushScratchY(PoolId.Pole, xPos, gy, nearestEwLine + side, Math.PI / 2, 1, 1, 1);
            this.pushScratchY(
              PoolId.LampHead,
              xPos,
              gy + 7.5,
              nearestEwLine + side + (side < 0 ? 0.85 : -0.85),
              Math.PI / 2,
              1,
              1,
              1,
            );
          }
        }
      }
    }

    if (isCityCell) {
      if (Math.abs(baseX - nearestNsLine) > 20) {
        this.pushScratchY(PoolId.CityAvenue, baseX, 0.085, midZ, 0, 1, 1, 1);
      }
      if (Math.abs(baseZ - nearestEwLine) > 20) {
        this.pushScratchY(PoolId.CityAvenue, midX, 0.08, baseZ, Math.PI / 2, 1, 1, 1);
      }
      if (Math.abs(baseX - nearestNsLine) > 25) {
        this.pushScratchY(PoolId.Pole, baseX + 13.5, 0, midZ - 60, 0, 1, 1, 1);
        this.pushScratchY(PoolId.LampHead, baseX + 12.6, 7.5, midZ - 60, 0, 1, 1, 1);
        this.pushScratchY(PoolId.Pole, baseX - 13.5, 0, midZ + 60, 0, 1, 1, 1);
        this.pushScratchY(PoolId.LampHead, baseX - 12.6, 7.5, midZ + 60, 0, 1, 1, 1);
        this.pushScratchY(PoolId.Bollard, baseX + 12.8, 0, midZ - 20, 0, 1, 1, 1);
        this.pushScratchY(PoolId.Bollard, baseX - 12.8, 0, midZ + 20, 0, 1, 1, 1);
        this.pushScratchY(PoolId.Sign, baseX + 14.2, 0, midZ + 90, 0, 1, 1, 1);
      }

      for (let gx = 0; gx < 3; gx++) {
        for (let gz = 0; gz < 3; gz++) {
          const salt = (gx * 3 + gz) * 7 + 11;
          if (cellHash(cx, cz, salt) < 0.16) continue;
          const bx = baseX + 48 + gx * 77 + (cellHash(cx, cz, salt + 1) - 0.5) * 14;
          const bz = baseZ + 48 + gz * 77 + (cellHash(cx, cz, salt + 2) - 0.5) * 14;
          if (
            Math.abs(bx - getNearestHighwayLine(bx)) < 46 ||
            Math.abs(bz - getNearestHighwayLine(bz)) < 44 ||
            Math.abs(bx - 350) < 34 ||
            Math.abs(bx + 350) < 34 ||
            Math.abs(bz + 1050) < 34 ||
            Math.abs(bz + 1400) < 34 ||
            Math.abs(bz + 1750) < 34 ||
            Math.abs(bz + 2100) < 34 ||
            !isInCityDistrict(bx, bz, activeMap)
          ) {
            continue;
          }

          const district = getCityDistrict(bx, bz);
          const rH = cellHash(cx, cz, salt + 5);
          const by = activeMap === 'horizon_valley' ? 0 : getRawTerrainHeight(bx, bz, activeMap);
          let w = 22 + cellHash(cx, cz, salt + 3) * 18;
          let d = 22 + cellHash(cx, cz, salt + 4) * 18;
          let h = 48;

          let obsHalfW = w * 0.5;
          let obsHalfD = d * 0.5;
          let buildingYaw = 0;
          if (district === 'downtown' || district === 'commercial') {
            h = (district === 'downtown' ? 102 : 56) + rH * (district === 'downtown' ? 158 : 84);
            const archetype = Math.floor(cellHash(cx, cz, salt + 6) * 4);
            const baseYaw = archetype === 3 ? Math.PI * 0.25 : 0;
            buildingYaw = baseYaw;
            const palA = CITY_BUILDING_PALETTE[Math.floor(rH * CITY_BUILDING_PALETTE.length)];
            const palB = CITY_BUILDING_PALETTE[(Math.floor(rH * 11) + 2) % CITY_BUILDING_PALETTE.length];

            if (archetype === 1 && district === 'downtown') {
              // Twin-tower glass complex joined by an elevated high-altitude skybridge
              const tw = w * 0.44;
              const td = d * 0.86;
              const gap = w * 0.34;
              this.pushScratchY(PoolId.CommercialWing, bx, by, bz, 0, w * 1.18, 12, d * 1.12);
              this.pushScratchY(PoolId.Building, bx - gap, by + 12, bz, 0, tw, h * 0.88, td, palA);
              this.pushScratchY(PoolId.Building, bx + gap, by + 12, bz, 0, tw, h * 0.78, td, palB);
              // Elevated skyway connecting twin towers high above street level
              this.pushScratchY(
                PoolId.CommercialWing,
                bx,
                by + 12 + h * 0.5,
                bz,
                0,
                gap * 2.0 + tw * 0.4,
                5.5,
                td * 0.46,
              );
              this.pushScratchY(PoolId.Spire, bx - gap, by + 12 + h * 0.88, bz, 0, tw * 0.38, 22 + rH * 28, tw * 0.38);
              obsHalfW = w * 0.59;
              obsHalfD = d * 0.56;
            } else if (archetype === 2 && district === 'downtown') {
              // Cantilevered futuristic megastructure with overhanging upper deck + glowing billboard
              this.pushScratchY(PoolId.CommercialWing, bx, by, bz, 0, w * 0.92, 10, d * 0.92);
              this.pushScratchY(PoolId.Building, bx, by + 10, bz, 0, w * 0.7, h * 0.58, d * 0.7, palA);
              this.pushScratchY(PoolId.Building, bx, by + 10 + h * 0.58, bz, 0, w * 1.08, h * 0.34, d * 1.02, palB);
              this.pushScratchY(PoolId.Spire, bx, by + 10 + h * 0.92, bz, 0, w * 0.28, 20 + rH * 30, d * 0.28);
              this.pushScratchY(
                PoolId.Billboard,
                bx,
                by + 18 + h * 0.36,
                bz + d * 0.52,
                0,
                0.9,
                0.9,
                1,
                BILLBOARD_PALETTE[Math.floor(rH * BILLBOARD_PALETTE.length)],
              );
            } else {
              // Stepped tapered skyscraper or chamfered 45°-rotated glass monolith
              this.pushScratchY(PoolId.CommercialWing, bx, by, bz, baseYaw, w * 1.18, district === 'commercial' ? 12 : 10, d * 1.18);
              this.pushScratchY(PoolId.Building, bx, by + 10, bz, baseYaw, w, h * 0.82, d, palA);
              this.pushScratchY(
                PoolId.Building,
                bx,
                by + 10 + h * 0.82,
                bz,
                baseYaw,
                w * 0.64,
                Math.max(12, h * 0.22),
                d * 0.64,
                palB,
              );
              if (h > 82) {
                this.pushScratchY(
                  PoolId.Spire,
                  bx,
                  by + 10 + h * 1.04,
                  bz,
                  baseYaw,
                  w * 0.32,
                  18 + rH * 28,
                  d * 0.32,
                );
              }
              if (district === 'commercial' && cellHash(cx, cz, salt + 9) > 0.55) {
                this.pushScratchY(
                  PoolId.Billboard,
                  bx,
                  by + 6,
                  bz + d * 0.62,
                  0,
                  0.85,
                  0.85,
                  1,
                  BILLBOARD_PALETTE[Math.floor((rH * 7 + gx) % BILLBOARD_PALETTE.length)],
                );
              }
              obsHalfW = w * 0.59;
              obsHalfD = d * 0.59;
            }
          } else if (district === 'industrial') {
            w = 34 + cellHash(cx, cz, salt + 3) * 14;
            d = 32 + cellHash(cx, cz, salt + 4) * 14;
            h = 14 + rH * 16;
            obsHalfW = w * 0.5;
            obsHalfD = d * 0.5;
            this.pushScratchY(PoolId.CommercialWing, bx, by, bz, 0, w, h, d);
          } else if (district === 'suburbs' && gx === 1 && gz === 1 && rH > 0.62) {
            // Giant architectural megahouses in outer suburbs (>14-15 km)
            w = 52 + cellHash(cx, cz, salt + 3) * 34;
            d = 46 + cellHash(cx, cz, salt + 4) * 28;
            h = 26 + rH * 28;
            obsHalfW = w * 0.5;
            obsHalfD = d * 0.5;
            this.pushScratchY(PoolId.MegaHouse, bx, by, bz, 0, w, h, d, 0xf5f5f4);
            this.pushScratchY(PoolId.MegaHouse, bx, by + h, bz, 0, w * 0.64, h * 0.42, d * 0.64, 0xd6d3d1);
          } else {
            w = 16 + cellHash(cx, cz, salt + 3) * 12;
            d = 16 + cellHash(cx, cz, salt + 4) * 12;
            h = (district === 'residential' ? 22 : 11) + rH * (district === 'residential' ? 28 : 14);
            obsHalfW = w * 0.5;
            obsHalfD = d * 0.5;
            this.pushScratchY(
              PoolId.Residential,
              bx,
              by,
              bz,
              0,
              w,
              h,
              d,
              RESIDENTIAL_PALETTE[Math.floor(rH * RESIDENTIAL_PALETTE.length)],
            );
            this.pushScratchY(
              PoolId.Residential,
              bx,
              by + h,
              bz,
              0,
              w * 0.65,
              4 + rH * 5,
              d * 0.65,
              RESIDENTIAL_PALETTE[(Math.floor(rH * 9) + 2) % RESIDENTIAL_PALETTE.length],
            );
          }

          if (buildingYaw !== 0) {
            const rotHalf = (obsHalfW + obsHalfD) * Math.SQRT1_2;
            obsHalfW = rotHalf;
            obsHalfD = rotHalf;
          }
          obstacles.push({
            x: bx,
            z: bz,
            halfW: obsHalfW,
            halfD: obsHalfD,
            minY: by - 0.5,
            maxY: by + h * 1.18,
          });

          // Urban park / boulevard accent tree & bushes in building courtyard gaps
          if (district !== 'downtown' && cellHash(cx, cz, salt + 8) > 0.44) {
            const px = bx + (gx === 0 ? -1 : 1) * (w * 0.5 + 4.5);
            const pz = bz + 3.5;
            if (
              Math.abs(px - getNearestHighwayLine(px)) > 26 &&
              Math.abs(pz - getNearestHighwayLine(pz)) > 26 &&
              !queryWater(px, pz, activeMap).inWater
            ) {
              const py = activeMap === 'horizon_valley' ? 0 : getRawTerrainHeight(px, pz, activeMap);
              this.pushScratchY(PoolId.TreeTrunk, px, py, pz, rH * 6.28, 0.9, 0.95, 0.9);
              _color.setHSL(0.32, 0.55, 0.28);
              this.pushScratchY(PoolId.TreeCrown, px, py, pz, rH * 6.28, 0.9, 0.95, 0.9);
              _color.setHSL(0.3, 0.52, 0.3);
              this.pushScratchY(PoolId.Bush, px + 2.2, py, pz - 1.8, rH * 3.1, 1.1, 0.75, 1.1);
            }
          }
        }
      }
    } else {
      const isOceanCell =
        (activeMap === 'horizon_valley' && baseX > 2250 && baseZ >= -200) ||
        (activeMap === 'alpine_coast' && midX > 520 + Math.sin(midZ * 0.0014) * 140);
      const isRunwayCell =
        activeMap === 'horizon_valley' &&
        Math.abs(baseX + 1400) < 160 &&
        baseZ > -2450 &&
        baseZ < 2050;

      if (!isOceanCell && !isRunwayCell) {
        const isDesert =
          activeMap === 'desert_frontier' ||
          activeMap === 'serpent_canyon' ||
          (activeMap === 'horizon_valley' && baseX < -950 && baseZ > 350);
        const treeAttempts =
          activeMap === 'tropical_jungle' || activeMap === 'mountain'
            ? 28
            : activeMap === 'serpent_canyon' || activeMap === 'neon_pass'
              ? 20
              : isNsHighwayCell || isEwHighwayCell
                ? 22
                : 16;

        for (let t = 0; t < treeAttempts; t++) {
          const r1 = cellHash(cx, cz, t * 4 + 1);
          const r2 = cellHash(cx, cz, t * 4 + 2);
          const r3 = cellHash(cx, cz, t * 4 + 3);
          let tx = baseX + r1 * STREAM_CELL;
          let tz = baseZ + r2 * STREAM_CELL;
          if (isNsHighwayCell && t < 12) {
            tx = nearestNsLine + (t % 2 === 0 ? 1 : -1) * (27 + r1 * 56);
          } else if (isEwHighwayCell && t < 12) {
            tz = nearestEwLine + (t % 2 === 0 ? 1 : -1) * (25 + r2 * 56);
          } else if (
            (activeMap === 'alpine_coast' ||
              activeMap === 'tropical_jungle' ||
              activeMap === 'serpent_canyon' ||
              activeMap === 'neon_pass') &&
            t < 10
          ) {
            const roadSideSlope = getWindingRoadSlopeScale(tz, activeMap);
            tx =
              getMapWindingRoadX(tz, activeMap) +
              (t % 2 === 0 ? 1 : -1) * (26 + r1 * 42) * roadSideSlope;
          }

          // Never spawn flora, rocks, or props inside rivers, streams, or coastal water on ANY map!
          if (queryWater(tx, tz, activeMap).inWater) continue;
          if (activeMap === 'horizon_valley' && Math.abs(tz - getHorizonRiverCenterZ(tx)) < 105) {
            continue;
          }

          const windingSlope = getWindingRoadSlopeScale(tz, activeMap);
          if (activeMap === 'mountain') {
            if (!isWindingRoadClear(tx, tz, 4.0, activeMap)) continue;
          } else if (
            activeMap === 'tropical_jungle' ||
            activeMap === 'alpine_coast' ||
            activeMap === 'serpent_canyon' ||
            activeMap === 'neon_pass'
          ) {
            if (!isWindingRoadClear(tx, tz, 3.6, activeMap)) continue;
          } else {
            if (
              Math.abs(tx - getNearestHighwayLine(tx)) < 27 ||
              Math.abs(tz - getNearestHighwayLine(tz)) < 25
            ) {
              continue;
            }
            if (activeMap === 'desert_frontier' && Math.abs(tx - 1200) < 26) continue;
            if (activeMap === 'horizon_valley') {
              if (
                Math.abs(tx + 1400) < 95 ||
                Math.hypot(tx - 1450, tz + 2500) < 520 ||
                Math.hypot(tx + 1400, tz + 1550) < 245 ||
                (tx > 2180 && tz >= -200)
              ) {
                continue;
              }
            }
          }

          if (isDesert) {
            if (
              (activeMap === 'desert_frontier' && t === 0) ||
              (activeMap === 'serpent_canyon' && t === 0)
            ) {
              const mw = 22 + r3 * 30;
              const mh = 20 + r2 * 40;
              let mesaX = tx;
              if (activeMap === 'serpent_canyon') {
                const mesaSide = (cx + cz) % 2 === 0 ? 1 : -1;
                mesaX =
                  getMapWindingRoadX(tz, activeMap) +
                  mesaSide * (mw + 44 + r1 * 56) * windingSlope;
              }
              if (!isWindingRoadClear(mesaX, tz, mw * 1.18, activeMap)) {
                continue;
              }
              const ry = getGroundHeight(mesaX, tz, activeMap);
              this.pushScratchY(PoolId.Mesa, mesaX, ry - 3.5, tz, r1 * Math.PI, mw, mh, mw);
              obstacles.push({
                x: mesaX,
                z: tz,
                halfW: mw * 0.88,
                halfD: mw * 0.88,
                minY: ry - 2.0,
                maxY: ry + mh * 0.96,
              });
            } else if (t % 2 === 0) {
              const sx = 3 + r3 * 12;
              const sy = 4 + r3 * 18;
              if (!isWindingRoadClear(tx, tz, sx * 1.25, activeMap)) continue;
              const ry = getGroundHeight(tx, tz, activeMap);
              this.pushScratchEuler(
                PoolId.Rock,
                tx,
                ry + sy * 0.14,
                tz,
                r1 * 0.25,
                r2 * Math.PI,
                r3 * 0.25,
                sx,
                sy,
                sx,
              );
              obstacles.push({
                x: tx,
                z: tz,
                halfW: sx * 0.84,
                halfD: sx * 0.84,
                minY: ry - 0.8,
                maxY: ry + sy * 0.92,
              });
            } else {
              const cy = getGroundHeight(tx, tz, activeMap);
              const sc = 0.85 + r3 * 0.7;
              this.pushScratchY(PoolId.Cactus, tx, cy - 0.25, tz, r1 * Math.PI, sc, sc, sc);
            }
            continue;
          }

          if (activeMap === 'mountain' && t % 5 === 4) {
            const sx = 2.4 + r3 * 6.5;
            const sy = 2.0 + r2 * 5.2;
            if (!isWindingRoadClear(tx, tz, sx * 1.28, activeMap)) continue;
            const ry = getGroundHeight(tx, tz, activeMap);
            this.pushScratchEuler(
              PoolId.Rock,
              tx,
              ry + sy * 0.05,
              tz,
              r1 * 0.3,
              r2 * Math.PI,
              r3 * 0.3,
              sx,
              sy,
              sx,
            );
            obstacles.push({
              x: tx,
              z: tz,
              halfW: sx * 0.82,
              halfD: sx * 0.82,
              minY: ry - 0.8,
              maxY: ry + sy * 0.9,
            });
            continue;
          }

          if (t % 3 === 2) {
            const by = getGroundHeight(tx, tz, activeMap);
            const bsc = 0.75 + r3 * 1.1;
            _color.setHSL(0.28 + r1 * 0.08, 0.56, 0.24 + r2 * 0.12);
            this.pushScratchY(
              PoolId.Bush,
              tx,
              by - 0.35,
              tz,
              r2 * Math.PI,
              bsc * 1.25,
              bsc * 0.85,
              bsc * 1.25,
            );
            continue;
          }

          const ty = getGroundHeight(tx, tz, activeMap);
          const sc =
            activeMap === 'tropical_jungle'
              ? 1.15 + r3 * 1.0
              : activeMap === 'mountain'
                ? 1.05 + r3 * 1.05
                : 0.85 + r3 * 0.85;
          const sy = activeMap === 'tropical_jungle' || activeMap === 'mountain' ? sc * 1.32 : sc;
          const yaw = r3 * Math.PI * 2;
          const baseY = ty - 0.48;
          this.pushScratchY(PoolId.TreeTrunk, tx, baseY, tz, yaw, sc, sy, sc);
          if (activeMap === 'alpine_coast' && ty > 14) {
            _color.setHex(0xe2e8f0);
          } else {
            _color.setHSL(
              activeMap === 'tropical_jungle' ? 0.34 + r1 * 0.06 : 0.32 + r1 * 0.06,
              0.58,
              0.22 + r2 * 0.14,
            );
          }
          this.pushScratchY(PoolId.TreeCrown, tx, baseY, tz, yaw, sc, sy, sc);
          obstacles.push({ x: tx, z: tz, halfW: 0.7, halfD: 0.7, minY: baseY, maxY: baseY + sy * 8.6 });
        }

        // Diverse Roadside, Countryside & Mountain Trail Props (Wind Turbines, Radio Towers, Kiosks, Trail Cabins, Mileposts)
        const propHash = cellHash(cx, cz, 811);
        if (propHash > 0.14) {
          const px = baseX + 55 + cellHash(cx, cz, 812) * 140;
          const pz = baseZ + 55 + cellHash(cx, cz, 813) * 140;
          const onWindingRoad = !isWindingRoadClear(px, pz, 8.5, activeMap);
          const nearStraightHwy =
            (activeMap === 'horizon_valley' || activeMap === 'desert_frontier') &&
            (Math.abs(px - getNearestHighwayLine(px)) < 26 ||
              Math.abs(pz - getNearestHighwayLine(pz)) < 26);
          const inRiver =
            queryWater(px, pz, activeMap).inWater ||
            (activeMap === 'horizon_valley' && Math.abs(pz - getHorizonRiverCenterZ(px)) < 108);

          if (!onWindingRoad && !nearStraightHwy && !inRiver) {
            const py = getGroundHeight(px, pz, activeMap);
            if (activeMap === 'mountain') {
              const cabinSide = (cx & 1) === 0 ? 1 : -1;
              const roadX = getMapWindingRoadX(midZ, 'mountain');
              const kx = roadX + cabinSide * (17 + cellHash(cx, cz, 814) * 14) * getWindingRoadSlopeScale(midZ, 'mountain');
              if (!queryWater(kx, midZ, 'mountain').inWater) {
                const ky = getGroundHeight(kx, midZ, 'mountain');
                this.pushScratchY(PoolId.TrailCabin, kx, ky - 0.45, midZ, propHash * Math.PI, 1, 1, 1);
                obstacles.push({ x: kx, z: midZ, halfW: 3.8, halfD: 3.4, minY: ky - 0.5, maxY: ky + 4.2 });
              }
              if (((cx + cz) & 1) === 0) {
                this.pushScratchY(PoolId.RadioTower, px, py - 0.35, pz, 0, 1, 1, 1);
              }
            } else if (((cx + cz) & 3) === 0) {
              this.pushScratchY(PoolId.WindTurbineTower, px, py - 0.35, pz, propHash * 3.14, 1, 1, 1);
            } else if (((cx + cz) & 3) === 1) {
              this.pushScratchY(PoolId.RadioTower, px, py - 0.35, pz, 0, 1, 1, 1);
            } else if (isNsHighwayCell || isEwHighwayCell) {
              const kx = isNsHighwayCell ? nearestNsLine + 27 : px;
              const kz = isEwHighwayCell && !isNsHighwayCell ? nearestEwLine + 25 : pz;
              if (!queryWater(kx, kz, activeMap).inWater) {
                const ky = getGroundHeight(kx, kz, activeMap);
                this.pushScratchY(PoolId.RoadsideKiosk, kx, ky - 0.3, kz, 0, 1, 1, 1);
                obstacles.push({ x: kx, z: kz, halfW: 3.5, halfD: 2.8, minY: ky - 0.4, maxY: ky + 3.8 });
              }
            } else {
              // Extra countryside/biome rock & pylon silhouettes for richer world density
              this.pushScratchY(PoolId.Pylon, px, py - 0.35, pz, propHash * 1.5, 0.9, 0.95, 0.9);
            }
          }
        }

        if (activeMap === 'mountain') {
          for (let mp = 0; mp < 3; mp++) {
            const mz = baseZ + 40 + mp * 80;
            const mSide = (mp & 1) === 0 ? 7.2 : -7.2;
            const mx = getMapWindingRoadX(mz, 'mountain') + mSide;
            if (!queryWater(mx, mz, 'mountain').inWater) {
              const my = getGroundHeight(mx, mz, 'mountain');
              this.pushScratchY(PoolId.Milepost, mx, my, mz, 0, 1, 1, 1);
            }
          }
        } else if (
          (activeMap === 'horizon_valley' || activeMap === 'desert_frontier') &&
          (isNsHighwayCell || isEwHighwayCell)
        ) {
          for (let mp = 0; mp < 2; mp++) {
            const mz = baseZ + 60 + mp * 120;
            const mx = isNsHighwayCell ? nearestNsLine + 20.5 : midX - 60 + mp * 120;
            const postZ = isNsHighwayCell ? mz : nearestEwLine + 19.5;
            if (
              !queryWater(mx, postZ, activeMap).inWater &&
              !(activeMap === 'horizon_valley' && Math.abs(postZ - getHorizonRiverCenterZ(mx)) < 105)
            ) {
              const my = getGroundHeight(mx, postZ, activeMap);
              this.pushScratchY(PoolId.Milepost, mx, my, postZ, isNsHighwayCell ? 0 : Math.PI * 0.5, 1, 1, 1);
            }
          }
        }

        if (
          activeMap === 'horizon_valley' &&
          cz % 2 === 0 &&
          Math.abs(baseX - nearestNsLine) === 250
        ) {
          const px = baseX + 110;
          const pz = baseZ + 125;
          if (!isInCityDistrict(px, pz, activeMap) && !queryWater(px, pz, activeMap).inWater) {
            this.pushScratchY(
              PoolId.Pylon,
              px,
              getRawTerrainHeight(px, pz, activeMap),
              pz,
              0,
              1,
              1,
              1,
            );
          }
        }

        // Deep Frontier (km 1,000+): Giant Ancient Trees (200-500m), Strange Glowing Monoliths & Giant Architectural Houses
        if (frontierBlend > 0.08) {
          const fx = baseX + 125 + (cellHash(cx, cz, 701) - 0.5) * 120;
          const fz = baseZ + 125 + (cellHash(cx, cz, 702) - 0.5) * 120;
          const clearRoad =
            Math.abs(fx - getNearestHighwayLine(fx)) > 88 &&
            Math.abs(fz - getNearestHighwayLine(fz)) > 88 &&
            isWindingRoadClear(fx, fz, 110, activeMap) &&
            !queryWater(fx, fz, activeMap).inWater &&
            !(activeMap === 'horizon_valley' && Math.abs(fz - getHorizonRiverCenterZ(fx)) < 110);
          if (clearRoad) {
            const rType = cellHash(cx, cz, 703);
            const rScale = cellHash(cx, cz, 704);
            const fy = getRawTerrainHeight(fx, fz, activeMap);
            if (rType < 0.44) {
              // Giant Ancient Tree: 200 - 500 m tall!
              const treeH = 200 + rScale * 300;
              const trunkW = treeH * 0.85;
              const crownS = treeH * 0.24;
              const yaw = rScale * Math.PI * 2;
              this.pushScratchY(PoolId.AncientTrunk, fx, fy - 4, fz, yaw, trunkW, treeH * 0.78, trunkW);
              _color.setHSL(0.36 + rType * 0.14, 0.62, 0.26 + rScale * 0.14);
              this.pushScratchY(
                PoolId.AncientCrown,
                fx,
                fy + treeH * 0.74,
                fz,
                yaw,
                crownS,
                crownS * 0.72,
                crownS,
              );
              obstacles.push({ x: fx, z: fz, halfW: treeH * 0.045, halfD: treeH * 0.045, minY: fy - 4, maxY: fy + treeH });
            } else if (rType < 0.72) {
              // Strange Anomalous Monolith & Floating Ring
              const monoH = 85 + rScale * 155;
              const yaw = rScale * Math.PI * 2;
              const glowHex = rScale > 0.5 ? 0x22d3ee : 0xa855f7;
              this.pushScratchY(PoolId.AnomalyMonolith, fx, fy + monoH * 0.9, fz, yaw, monoH * 0.26, monoH * 0.52, monoH * 0.26, glowHex);
              this.pushScratchY(PoolId.AnomalyRing, fx, fy + monoH * 1.15, fz, yaw + 0.5, monoH * 0.42, monoH * 0.42, monoH * 0.42, 0xf59e0b);
              obstacles.push({ x: fx, z: fz, halfW: monoH * 0.12, halfD: monoH * 0.12, minY: fy, maxY: fy + monoH * 1.6 });
            } else if (rType < 0.92) {
              // Giant Frontier House / Megastructure Compound
              const hw = 78 + rScale * 88;
              const hd = 68 + cellHash(cx, cz, 705) * 72;
              const hh = 55 + rScale * 68;
              this.pushScratchY(PoolId.MegaHouse, fx, fy, fz, 0, hw, hh, hd, 0xe7e5e4);
              this.pushScratchY(PoolId.MegaHouse, fx, fy + hh, fz, 0, hw * 0.58, hh * 0.45, hd * 0.58, 0xcbd5e1);
              obstacles.push({ x: fx, z: fz, halfW: hw * 0.5, halfD: hd * 0.5, minY: fy, maxY: fy + hh * 1.45 });
            }
          }
        }
      }
    }

    const entries: CellPoolSlice[] = [];
    for (let pid = 0; pid < PoolId.COUNT; pid++) {
      const count = this.scratchCounts[pid];
      if (count <= 0) continue;
      const cSrc = this.scratchColors[pid];
      entries.push({
        poolId: pid as PoolId,
        count,
        matrices: this.scratchMatrices[pid].slice(0, count * 16),
        colors: cSrc ? cSrc.slice(0, count * 3) : null,
      });
    }

    return { entries, obstacles };
  }

  private blitCellToStaged(cell: StreamCellData, trackDirty = false): void {
    for (let i = 0; i < cell.entries.length; i++) {
      const e = cell.entries[i];
      const added = blitPoolSlice(this.stagedPools[e.poolId], e.count, e.matrices, e.colors);
      if (trackDirty && added > 0) {
        this.dirtyPoolFlags[e.poolId] = 1;
      }
    }
  }

  private updateStreamingCells(
    playerX: number,
    playerZ: number,
    sync = false,
    vx = 0,
    vz = 0,
    profile?: LoadingSpeedProfile,
  ): boolean {
    const pcx = Math.floor(playerX / STREAM_CELL);
    const pcz = Math.floor(playerZ / STREAM_CELL);
    if (!sync && pcx === this.lastStreamCx && pcz === this.lastStreamCz) return false;
    const speedMs = Math.hypot(vx, vz);
    const activeMap = this.mapId;
    if (
      !sync &&
      activeMap === 'cosmic_frontier' &&
      speedMs >= 50000 &&
      this.lastCosmicRoadZ !== 999999 &&
      Math.abs(playerZ - this.lastCosmicRoadZ) < 480
    ) {
      return false;
    }
    this.lastStreamCx = pcx;
    this.lastStreamCz = pcz;
    if (activeMap === 'cosmic_frontier') {
      this.lastCosmicRoadZ = playerZ;
    }

    const gen = ++this.cellStreamGen;
    const loadProfile = profile ?? computeLoadingSpeedProfile(speedMs);
    const hasDir = speedMs > 25;
    const dirX = hasDir ? vx / speedMs : 0;
    const dirZ = hasDir ? vz / speedMs : 0;
    // At extreme hypersonic speeds (> 50,000 m/s = 180,000 km/h) every frame lands in new world cells:
    // synchronously populate inner ring + full forward corridor ahead of camera, skip rear idle waste.
    const ultraRelativistic = !sync && speedMs >= 50000;

    sortCellOffsetsByVelocity(this.sortedCellOffsets, vx, vz, this.prioritizedCellOffsets);

    const syncCriticalPool = (pool: THREE.InstancedMesh, nextCount: number) => {
      const had = pool.count > 0;
      pool.count = nextCount;
      if (nextCount > 0 || had) {
        pool.instanceMatrix.clearUpdateRanges();
        if (nextCount > 0) {
          pool.instanceMatrix.addUpdateRange(0, nextCount * 16);
        }
        pool.instanceMatrix.needsUpdate = true;
      }
    };

    const uncachedOuter = this.uncachedOuterScratch;
    uncachedOuter.length = 0;

    // STAGE 0 (CRITICAL SYNCHRONOUS): Driving surface meshes, collisions, speed-scaled rings & forward corridor
    const runCriticalSurfaceAndCollisionPass = () => {
      for (let p = 0; p < PoolId.COUNT; p++) {
        this.stagedPools[p].count = 0;
      }
      this.dirtyPoolFlags.fill(0);
      this.streamedObstacles.length = 0;

      let curvedIdx = 0;
      let mountainTrailIdx = 0;
      let bridgeIdx = 0;
      let tunnelIdx = 0;
      let suspIdx = 0;
      let cosmicBoostIdx = 0;
      let cosmicPortalIdx = 0;

      const roadSpan = this.lastViewDistance === 'ultra' ? 4200 : this.lastViewDistance === 'far' ? 2200 : this.lastViewDistance === 'medium' ? 1350 : 900;
      const forwardShiftZ =
        hasDir && speedMs >= 15000 ? dirZ * Math.min(roadSpan * 0.35, 620) : 0;
      const bandZMin = Math.min(playerZ - 360, playerZ + forwardShiftZ - roadSpan);
      const bandZMax = Math.max(playerZ + 360, playerZ + forwardShiftZ + roadSpan);
      if (activeMap === 'cosmic_frontier') {
        const zMin = bandZMin;
        const zMax = bandZMax;
        const cosmicFastStep = speedMs >= 15000 ? 48 : 24;
        let z = Math.floor(zMin / 24) * 24;
        while (z <= zMax && curvedIdx < 480) {
          const nearPlayer = Math.abs(z - playerZ) <= 1150;
          const stepZ = speedMs >= 15000 ? cosmicFastStep : nearPlayer ? 24 : 48;
          const x1 = getCosmicRoadCenterX(z);
          const x2 = getCosmicRoadCenterX(z + stepZ);
          const midX = (x1 + x2) * 0.5;
          const midZ = z + stepZ * 0.5;
          const yaw = Math.atan2(x2 - x1, stepZ);
          const gy1 = getCosmicDeckElevation(z);
          const gy2 = getCosmicDeckElevation(z + stepZ);
          const gy = (gy1 + gy2) * 0.5;
          const dy = gy2 - gy1;
          const horizLen = Math.hypot(x2 - x1, stepZ);
          const segLen = Math.hypot(horizLen, dy) / 28;
          const pitch = -Math.atan2(dy, horizLen);

          writeEulerInstanced(
            this.curvedRoadPool,
            curvedIdx++,
            midX,
            gy + 0.14,
            midZ,
            pitch,
            yaw,
            0,
            1.38,
            1,
            Math.max(1.03, segLen * 1.12),
          );

          if (nearPlayer && this.stagedFrontierTrim.count + 2 <= this.stagedFrontierTrim.capacity) {
            const lowGrav = queryCosmicLowGravity(midX, midZ).inLowGravity;
            const trimHex = lowGrav ? 0xa855f7 : 0x22d3ee;
            const rx = Math.cos(yaw) * 16.1;
            const rz = -Math.sin(yaw) * 16.1;
            stageEulerTransform(this.stagedFrontierTrim, midX - rx, gy + 0.12, midZ - rz, pitch, yaw, 0, 1, 1, stepZ / 24.5, trimHex);
            stageEulerTransform(this.stagedFrontierTrim, midX + rx, gy + 0.12, midZ + rz, pitch, yaw, 0, 1, 1, stepZ / 24.5, trimHex);
          }

          if (nearPlayer && isInsideCosmicEnergyTunnel(midZ) && this.stagedCaveArch.count < 180) {
            stageEulerTransform(this.stagedCaveArch, midX, gy, midZ, pitch, yaw, 0, 1.18, 0.96, stepZ / 26);
          }

          // Floating Cosmic flank beacons/monoliths every ~144m for richer cosmic depth & speed parallax
          if (
            nearPlayer &&
            (((z % 144) + 144) % 144) === 0 &&
            this.stagedAnomalyMonolith.count + 2 <= this.stagedAnomalyMonolith.capacity
          ) {
            const sideDist = 28 + (((Math.abs(z) / 144) % 3) * 8);
            const rx = Math.cos(yaw) * sideDist;
            const rz = -Math.sin(yaw) * sideDist;
            const colHex = ((Math.abs(z) / 144) % 2) === 0 ? 0x22d3ee : 0xc084fc;
            stageYTransform(this.stagedAnomalyMonolith, midX - rx, gy + 5.5, midZ - rz, yaw, 3.2, 6.8, 3.2, colHex);
            stageYTransform(this.stagedAnomalyMonolith, midX + rx, gy + 5.5, midZ + rz, yaw, 3.2, 6.8, 3.2, colHex);
          }
          z += stepZ;
        }

        // Cosmic Boost Pads every 450m along the deck
        const pMin = Math.floor(zMin / 450);
        const pMax = Math.ceil(zMax / 450);
        for (let pi = pMin; pi <= pMax && cosmicBoostIdx < 48; pi++) {
          const padZ = pi * 450;
          const padX = getCosmicRoadCenterX(padZ) + ((Math.abs(pi) % 3) - 1) * 5.5;
          const padY = getCosmicDeckElevation(padZ) + 0.22;
          const padYaw = getCosmicRoadTangentHeading(padZ);
          writeYInstanced(this.cosmicBoostPadPool, cosmicBoostIdx++, padX, padY, padZ, padYaw, 1, 1, 1);
        }

        // Space Teleportation Portals every 2,400m (offset -550m)
        const portMin = Math.floor((zMin + 550) / 2400);
        const portMax = Math.ceil((zMax + 550) / 2400);
        for (let qi = portMin; qi <= portMax && cosmicPortalIdx < 16; qi++) {
          const portZ = qi * 2400 - 550;
          const portX = getCosmicRoadCenterX(portZ);
          const portY = getCosmicDeckElevation(portZ) + 9.2;
          const portYaw = getCosmicRoadTangentHeading(portZ);
          writeYInstanced(this.cosmicPortalPool, cosmicPortalIdx++, portX, portY, portZ, portYaw, 1, 1, 1);
        }
      } else if (activeMap === 'mountain') {
        const zMin = bandZMin;
        const zMax = bandZMax;
        let z = Math.floor(zMin / 12) * 12;
        while (z <= zMax && mountainTrailIdx < 480) {
          const distAhead = Math.abs(z - playerZ);
          const nearPlayer = distAhead <= 900;
          const stepZ = nearPlayer ? 12 : distAhead <= 1900 ? 24 : 48;
          const x1 = getMapWindingRoadX(z, 'mountain');
          const x2 = getMapWindingRoadX(z + stepZ, 'mountain');
          const midZ = z + stepZ * 0.5;
          const midX = getMapWindingRoadX(midZ, 'mountain');
          const yaw = Math.atan2(x2 - x1, stepZ);
          const sinY = Math.sin(yaw);
          const cosY = Math.cos(yaw);
          const gy = getGroundHeight(midX, midZ, 'mountain');
          const gyFwd = getGroundHeight(midX + sinY * 4, midZ + cosY * 4, 'mountain');
          const gyBack = getGroundHeight(midX - sinY * 4, midZ - cosY * 4, 'mountain');
          const gyRight = getGroundHeight(midX + cosY * 4, midZ - sinY * 4, 'mountain');
          const gyLeft = getGroundHeight(midX - cosY * 4, midZ + sinY * 4, 'mountain');
          const pitch = -Math.atan2(gyFwd - gyBack, 8);
          const roll = Math.atan2(gyRight - gyLeft, 8 * Math.max(0.5, Math.cos(pitch)));
          const gy1 = getGroundHeight(x1, z, 'mountain');
          const gy2 = getGroundHeight(x2, z + stepZ, 'mountain');
          const dy = gy2 - gy1;
          const horizLen = Math.hypot(x2 - x1, stepZ);
          const segLen = Math.hypot(horizLen, dy) / 22;
          const waterHere = queryWater(midX, midZ, 'mountain').inWater;
          const trailY = Math.max(gy, (gy1 + gy2) * 0.5) + 0.22;

          if (waterHere && Math.abs(z - playerZ) <= 1350 && bridgeIdx < 48) {
            writeEulerInstanced(
              this.woodBridgePool,
              bridgeIdx++,
              midX,
              gy + 0.08,
              midZ,
              pitch,
              yaw,
              roll,
              0.62,
              1,
              Math.max(0.75, segLen * 1.12),
            );
          } else {
            writeEulerInstanced(
              this.mountainTrailPool,
              mountainTrailIdx++,
              midX,
              trailY,
              midZ,
              pitch,
              yaw,
              roll,
              1,
              1,
              Math.max(0.8, segLen * 1.24),
            );
          }
          z += stepZ;
        }
      } else if (
        activeMap === 'tropical_jungle' ||
        activeMap === 'alpine_coast'
      ) {
        const zMin = bandZMin;
        const zMax = bandZMax;
        let z = Math.floor(zMin / 24) * 24;
        while (z <= zMax && curvedIdx < 480) {
          const distAhead = Math.abs(z - playerZ);
          const nearPlayer = distAhead <= 950;
          const stepZ = nearPlayer ? 24 : distAhead <= 2100 ? 48 : 96;
          const x1 = getMapWindingRoadX(z, activeMap);
          const x2 = getMapWindingRoadX(z + stepZ, activeMap);
          const midX = (x1 + x2) * 0.5;
          const midZ = z + stepZ * 0.5;
          const yaw = Math.atan2(x2 - x1, stepZ);
          const gy1 = getGroundHeight(x1, z, activeMap);
          const gy2 = getGroundHeight(x2, z + stepZ, activeMap);
          const gy = (gy1 + gy2) * 0.5;
          const waterHere = Math.abs(z - playerZ) <= 1350 && queryWater(midX, midZ, activeMap).inWater;

          if (
            waterHere &&
            activeMap === 'tropical_jungle' &&
            bridgeIdx < 48
          ) {
            writeEulerInstanced(
              this.woodBridgePool,
              bridgeIdx++,
              midX,
              gy + 0.14,
              midZ,
              0,
              yaw,
              0,
              1,
              1,
              1.06,
            );
          } else {
            writeEulerInstanced(
              this.curvedRoadPool,
              curvedIdx++,
              midX,
              gy + 0.14,
              midZ,
              0,
              yaw,
              0,
              1,
              1,
              Math.max(1.03, (Math.hypot(x2 - x1, stepZ) / 28) * 1.09),
            );
          }

          if (activeMap === 'alpine_coast' && tunnelIdx < 48) {
            const modT = Math.abs((((midZ % 2600) + 2600) % 2600) - 1300);
            if (modT < 110) {
              writeYInstanced(this.tunnelArchPool, tunnelIdx++, midX, gy + 5.2, midZ, yaw, 1, 1, 1.05);
            }
          }

          if (nearPlayer && (((z % 48) + 48) % 48) === 0 && this.stagedBollard.count + 2 <= 420) {
            const rx = Math.cos(yaw) * 12.2;
            const rz = -Math.sin(yaw) * 12.2;
            stageYTransform(this.stagedBollard, midX - rx, gy, midZ - rz, yaw, 1, 1, 1);
            stageYTransform(this.stagedBollard, midX + rx, gy, midZ + rz, yaw, 1, 1, 1);
          }
          z += stepZ;
        }

        if (activeMap === 'tropical_jungle') {
          const crossZ = Math.round(playerZ / 3000) * 3000;
          if (Math.abs(crossZ - playerZ) < 1350) {
            for (let cxPos = -880; cxPos <= 880 && curvedIdx < 480; cxPos += 28) {
              const cGy = getGroundHeight(cxPos, crossZ, activeMap);
              writeEulerInstanced(
                this.curvedRoadPool,
                curvedIdx++,
                cxPos,
                cGy + 0.16,
                crossZ,
                0,
                Math.PI * 0.5,
                0,
                0.9,
                1,
                1.05,
              );
            }
          }
        }

        if (activeMap === 'alpine_coast') {
          const bzCenter = Math.round(playerZ / 3200) * 3200;
          if (Math.abs(bzCenter - playerZ) < 1350) {
            for (let bxPos = -880; bxPos <= 880 && curvedIdx < 480; bxPos += 28) {
              const bGy = getGroundHeight(bxPos, bzCenter, activeMap);
              writeEulerInstanced(
                this.curvedRoadPool,
                curvedIdx++,
                bxPos,
                Math.max(-0.1, bGy) + 0.16,
                bzCenter,
                0,
                Math.PI * 0.5,
                0,
                1,
                1,
                1.05,
              );
            }
            for (const tx of [-180, 120, 420]) {
              for (const side of [-13.5, 13.5]) {
                if (suspIdx < 36) {
                  writeYInstanced(this.suspensionTowerPool, suspIdx++, tx, -1.5, bzCenter + side, 0, 1, 1, 1);
                }
              }
            }
          }
        }
      } else if (activeMap === 'endless_cave') {
        const zMin = bandZMin;
        const zMax = bandZMax;
        let z = Math.floor(zMin / 24) * 24;
        while (z <= zMax && curvedIdx < 480) {
          const nearPlayer = Math.abs(z - playerZ) <= 950;
          const stepZ = nearPlayer ? 24 : 48;
          const x1 = getMapWindingRoadX(z, 'endless_cave');
          const x2 = getMapWindingRoadX(z + stepZ, 'endless_cave');
          const midX = (x1 + x2) * 0.5;
          const midZ = z + stepZ * 0.5;
          const yaw = Math.atan2(x2 - x1, stepZ);
          const gy1 = getCaveFloorElevation(z);
          const gy2 = getCaveFloorElevation(z + stepZ);
          const gy = (gy1 + gy2) * 0.5;
          const dy = gy2 - gy1;
          const horizLen = Math.hypot(x2 - x1, stepZ);
          const segLen = Math.hypot(horizLen, dy) / 28;
          const pitch = -Math.atan2(dy, horizLen);

          writeEulerInstanced(
            this.curvedRoadPool,
            curvedIdx++,
            midX,
            gy + 0.14,
            midZ,
            pitch,
            yaw,
            0,
            1,
            1,
            Math.max(1.03, segLen * 1.1),
          );

          const caveInfo = getCaveSectionInfo(midZ);
          if (caveInfo.cavernFactor < 0.72 && nearPlayer && this.stagedCaveArch.count < 180) {
            const archScaleX = caveInfo.halfWidthM / 15.2;
            const archScaleY = caveInfo.ceilingHeightM / 15.2;
            stageEulerTransform(
              this.stagedCaveArch,
              midX,
              gy,
              midZ,
              pitch,
              yaw,
              0,
              archScaleX,
              archScaleY,
              stepZ / 26,
            );
          }

          if (nearPlayer && (((z % 48) + 48) % 48) === 0 && this.stagedBollard.count + 2 <= 420) {
            const edgeOffset = Math.min(11.6, caveInfo.halfWidthM - 1.1);
            const rx = Math.cos(yaw) * edgeOffset;
            const rz = -Math.sin(yaw) * edgeOffset;
            stageYTransform(this.stagedBollard, midX - rx, gy, midZ - rz, yaw, 1, 1, 1);
            stageYTransform(this.stagedBollard, midX + rx, gy, midZ + rz, yaw, 1, 1, 1);
          }
          z += stepZ;
        }
      } else if (activeMap === 'serpent_canyon' || activeMap === 'neon_pass') {
        const zMin = bandZMin;
        const zMax = bandZMax;
        let z = Math.floor(zMin / 20) * 20;
        const isNeon = activeMap === 'neon_pass';
        while (z <= zMax && curvedIdx < 480) {
          const nearPlayer = Math.abs(z - playerZ) <= 950;
          const stepZ = nearPlayer ? 20 : 40;
          const x1 = getMapWindingRoadX(z, activeMap);
          const x2 = getMapWindingRoadX(z + stepZ, activeMap);
          const midX = (x1 + x2) * 0.5;
          const midZ = z + stepZ * 0.5;
          const yaw = Math.atan2(x2 - x1, stepZ);
          const gy1 = isNeon ? getNeonPassElevation(z) : getSerpentCanyonElevation(z);
          const gy2 = isNeon ? getNeonPassElevation(z + stepZ) : getSerpentCanyonElevation(z + stepZ);
          const gy = (gy1 + gy2) * 0.5;
          const dy = gy2 - gy1;
          const horizLen = Math.hypot(x2 - x1, stepZ);
          const segLen = Math.hypot(horizLen, dy) / 28;
          const pitch = -Math.atan2(dy, horizLen);

          writeEulerInstanced(
            this.curvedRoadPool,
            curvedIdx++,
            midX,
            gy + 0.14,
            midZ,
            pitch,
            yaw,
            0,
            1.08,
            1,
            Math.max(1.03, segLen * 1.14),
          );

          if (nearPlayer && this.stagedFrontierTrim.count + 2 <= this.stagedFrontierTrim.capacity) {
            const trimHex = isNeon
              ? Math.floor(midZ / 60) % 2 === 0
                ? 0x06b6d4
                : 0xec4899
              : 0xf59e0b;
            const rx = Math.cos(yaw) * 12.95;
            const rz = -Math.sin(yaw) * 12.95;
            const trimScaleZ = Math.hypot(horizLen, dy) / 24.5;
            stageEulerTransform(this.stagedFrontierTrim, midX - rx, gy + 0.04, midZ - rz, pitch, yaw, 0, 1, 1, trimScaleZ, trimHex);
            stageEulerTransform(this.stagedFrontierTrim, midX + rx, gy + 0.04, midZ + rz, pitch, yaw, 0, 1, 1, trimScaleZ, trimHex);
          }

          if (nearPlayer && (((z % 40) + 40) % 40) === 0 && this.stagedBollard.count + 2 <= 420) {
            const rx = Math.cos(yaw) * 13.0;
            const rz = -Math.sin(yaw) * 13.0;
            stageYTransform(this.stagedBollard, midX - rx, gy, midZ - rz, yaw, 1, 1, 1);
            stageYTransform(this.stagedBollard, midX + rx, gy, midZ + rz, yaw, 1, 1, 1);
          }
          z += stepZ;
        }
      }

      const maxSuperOptRing = this.superOptimized && !sync ? 2 : 99;
      for (let i = 0; i < this.prioritizedCellOffsets.length; i++) {
        const offset = this.prioritizedCellOffsets[i];
        const forwardCone =
          hasDir &&
          loadProfile.syncForwardCone &&
          offset.dx * dirX + offset.dz * dirZ >= 0.35;
        if (offset.ring > maxSuperOptRing && !forwardCone) continue;
        if (
          activeMap === 'cosmic_frontier' &&
          !sync &&
          speedMs >= 15000 &&
          !(offset.ring === 0 || (forwardCone && offset.ring <= 2))
        ) {
          continue;
        }
        const cx = pcx + offset.dx;
        const cz = pcz + offset.dz;
        const key = `${activeMap}:${cx}:${cz}`;
        let cell = this.streamCellCache.get(key);
        const shouldBuildSync =
          sync ||
          (ultraRelativistic
            ? offset.ring <= 1 || forwardCone
            : offset.ring <= loadProfile.syncRingCells || forwardCone);
        if (cell === undefined && shouldBuildSync) {
          cell = this.buildStreamCell(activeMap, cx, cz);
          this.streamCellCache.set(key, cell);
        }
        if (cell !== undefined) {
          this.blitCellToStaged(cell, false);
          if (offset.ring <= 2) {
            for (let oi = 0; oi < cell.obstacles.length; oi++) {
              this.streamedObstacles.push(cell.obstacles[oi]);
            }
          }
        } else if (!ultraRelativistic && !this.superOptimized) {
          uncachedOuter.push({ cx, cz });
        }
      }

      syncCriticalPool(this.curvedRoadPool, curvedIdx);
      syncCriticalPool(this.mountainTrailPool, mountainTrailIdx);
      syncCriticalPool(this.woodBridgePool, bridgeIdx);
      syncCriticalPool(this.tunnelArchPool, tunnelIdx);
      syncCriticalPool(this.suspensionTowerPool, suspIdx);
      syncCriticalPool(this.cosmicBoostPadPool, cosmicBoostIdx);
      syncCriticalPool(this.cosmicPortalPool, cosmicPortalIdx);

      // Immediately commit ONLY active or previously-populated staged pools
      for (let p = 0; p < PoolId.COUNT; p++) {
        if (this.stagedPools[p].count > 0 || this.stagedPools[p].mesh.count > 0) {
          commitStagedPool(this.stagedPools[p]);
        }
      }
      this.lastTlColorCount = -1;
    };

    runCriticalSurfaceAndCollisionPass();

    if (uncachedOuter.length === 0 || sync || ultraRelativistic) {
      this.cellAssetLoader.cancel();
      return true;
    }

    // STAGE 1+ (SPEED-ADAPTIVE STAGGERED BATCHES): Larger batches & tighter idle budgets as speed rises
    const BATCH_SIZE = loadProfile.batchSize;
    const scenicTasks: StaggeredTask[] = [];
    for (let start = 0; start < uncachedOuter.length; start += BATCH_SIZE) {
      const slice = uncachedOuter.slice(start, start + BATCH_SIZE);
      const priority = 2 + Math.floor(start / BATCH_SIZE);
      scenicTasks.push({
        priority,
        run: () => {
          if (this.mapId !== activeMap || this.cellStreamGen !== gen) return;
          for (let i = 0; i < slice.length; i++) {
            const { cx, cz } = slice[i];
            const key = `${activeMap}:${cx}:${cz}`;
            let cell = this.streamCellCache.get(key);
            if (cell === undefined) {
              cell = this.buildStreamCell(activeMap, cx, cz);
              this.streamCellCache.set(key, cell);
            }
            this.blitCellToStaged(cell, true);
          }
        },
      });
    }

    this.cellAssetLoader.schedule(
      () => {},
      scenicTasks,
      () => {
        if (this.mapId !== activeMap || this.cellStreamGen !== gen) return;
        for (let p = 0; p < PoolId.COUNT; p++) {
          if (this.dirtyPoolFlags[p]) {
            commitStagedPool(this.stagedPools[p]);
            this.dirtyPoolFlags[p] = 0;
            if (p === PoolId.TlPole) {
              this.lastTlColorCount = -1;
            }
          }
        }
      },
      loadProfile.syncDrain,
      {
        minBudgetMs: loadProfile.minBudgetMs,
        idleTimeoutMs: loadProfile.idleTimeoutMs,
      },
    );
    return true;
  }

  private computeTerrainVertexColor(wx: number, wz: number, h: number): [number, number, number] {
    if (this.mapId === 'endless_cave') {
      return [0.06, 0.07, 0.11];
    }
    if (this.mapId === 'mountain') {
      const climb = getMountainClimbElevation(wz);
      const rel = h - climb;
      if (rel < -0.6) return [0.34, 0.35, 0.33];
      if (Math.abs(wx - getMapWindingRoadX(wz, 'mountain')) < 22 && Math.abs(rel) < 3.5) {
        return [0.39, 0.31, 0.22];
      }
      if (rel > 46) {
        const snow = Math.min(1, (rel - 46) / 24);
        return [0.42 + snow * 0.45, 0.44 + snow * 0.44, 0.46 + snow * 0.45];
      }
      if (rel > 20) return [0.36, 0.39, 0.37];
      return [0.16, 0.42, 0.19];
    }
    if (this.mapId === 'tropical_jungle') {
      return h < -0.5 ? [0.36, 0.31, 0.2] : [0.11, 0.38, 0.16];
    }
    if (this.mapId === 'desert_frontier') {
      return [0.78, 0.51, 0.28];
    }
    if (this.mapId === 'alpine_coast') {
      if (h < -0.5) return [0.65, 0.62, 0.52];
      const snow = Math.min(1, Math.max(0, (h - 14) / 18));
      return [0.3 + snow * 0.62, 0.33 + snow * 0.6, 0.36 + snow * 0.6];
    }
    if (this.mapId === 'serpent_canyon') {
      return [0.74, 0.42, 0.24];
    }
    if (this.mapId === 'neon_pass') {
      return [0.11, 0.14, 0.22];
    }
    if (wx > 900 && wx < 3650 && wz < -200 && wz > -3650) {
      const snow = Math.min(1, Math.max(0, (h - 24) / 22));
      return [0.34 + snow * 0.5, 0.36 + snow * 0.5, 0.38 + snow * 0.52];
    }
    if (wx > 2050 && wz >= -200) {
      return [0.78, 0.7, 0.52];
    }
    if (wx < -900 && wz > 350) {
      return [0.76, 0.48, 0.28];
    }
    if (isInCityDistrict(wx, wz, 'horizon_valley')) {
      return [0.23, 0.25, 0.28];
    }
    return [0.22, 0.43, 0.21];
  }

  private updateTerrainGrid(
    centerX: number,
    centerZ: number,
    outerStepThreshold = 400,
    speedMs = 0,
  ): boolean {
    if (this.mapId === 'cosmic_frontier') return false;
    // Snap strictly on 200m (= 5 * 40m) or 400m (= 10 * 40m at hypersonic speeds) vertex lattice so mesh matches getGroundHeight 1:1!
    const snapStep = speedMs >= 15000 ? 400 : 200;
    const snapX = Math.round(centerX / snapStep) * snapStep;
    const snapZ = Math.round(centerZ / snapStep) * snapStep;
    const prevX = this.lastTerrainCenterX;
    const prevZ = this.lastTerrainCenterZ;
    if (Math.abs(snapX - prevX) < 1 && Math.abs(snapZ - prevZ) < 1) {
      return false;
    }
    this.lastTerrainCenterX = snapX;
    this.lastTerrainCenterZ = snapZ;

    this.terrainMesh.position.set(snapX, 0, snapZ);
    this.terrainMesh.updateMatrix();
    const pos = this.terrainGeo.attributes.position;
    const norm = this.terrainGeo.attributes.normal;
    const col = this.terrainGeo.attributes.color;
    const brickAttr = this.terrainGeo.attributes.aBrickWeight;
    const posArr = pos.array as Float32Array;
    const normArr = norm.array as Float32Array;
    const colArr = col.array as Float32Array;
    const brickArr = brickAttr.array as Float32Array;
    const heights = this.terrainHeights;
    const colors = this.terrainColors;
    const bricks = this.terrainBricks;
    const cols = 61;

    const hasPrev = prevX !== 999999 && prevZ !== 999999;
    const dxSteps = hasPrev ? Math.round((snapX - prevX) / 40) : 999;
    const dzSteps = hasPrev ? Math.round((snapZ - prevZ) / 40) : 999;
    const canShift = hasPrev && Math.abs(dxSteps) < 60 && Math.abs(dzSteps) < 60;

    if (canShift) {
      this.terrainHeightsScratch.set(heights);
      this.terrainColorsScratch.set(colors);
      this.terrainBricksScratch.set(bricks);
      for (let row = 0; row < cols; row++) {
        const prevRow = row + dzSteps;
        const rowValid = prevRow >= 0 && prevRow < cols;
        for (let c = 0; c < cols; c++) {
          const idx = row * cols + c;
          const ci = idx * 3;
          const prevCol = c + dxSteps;
          if (rowValid && prevCol >= 0 && prevCol < cols) {
            const pIdx = prevRow * cols + prevCol;
            const pi = pIdx * 3;
            const h = this.terrainHeightsScratch[pIdx];
            const bw = this.terrainBricksScratch[pIdx];
            const r = this.terrainColorsScratch[pi];
            const g = this.terrainColorsScratch[pi + 1];
            const b = this.terrainColorsScratch[pi + 2];
            heights[idx] = h;
            bricks[idx] = bw;
            colors[ci] = r;
            colors[ci + 1] = g;
            colors[ci + 2] = b;
            posArr[ci + 1] = h;
            colArr[ci] = r;
            colArr[ci + 1] = g;
            colArr[ci + 2] = b;
            brickArr[idx] = bw;
          } else {
            const wx = snapX + posArr[ci];
            const wz = snapZ + posArr[ci + 2];
            const h = getRawTerrainHeight(wx, wz, this.mapId);
            const bw = getWhiteBrickWeight(wx, wz, this.mapId);
            const [r, g, b] = this.computeTerrainVertexColor(wx, wz, h);
            heights[idx] = h;
            bricks[idx] = bw;
            colors[ci] = r;
            colors[ci + 1] = g;
            colors[ci + 2] = b;
            posArr[ci + 1] = h;
            colArr[ci] = r;
            colArr[ci + 1] = g;
            colArr[ci + 2] = b;
            brickArr[idx] = bw;
          }
        }
      }
    } else {
      // Full evaluation on initial spawn, teleport, or map switch
      for (let i = 0; i < pos.count; i++) {
        const ci = i * 3;
        const wx = snapX + posArr[ci];
        const wz = snapZ + posArr[ci + 2];
        const h = getRawTerrainHeight(wx, wz, this.mapId);
        const bw = getWhiteBrickWeight(wx, wz, this.mapId);
        const [r, g, b] = this.computeTerrainVertexColor(wx, wz, h);
        heights[i] = h;
        bricks[i] = bw;
        colors[ci] = r;
        colors[ci + 1] = g;
        colors[ci + 2] = b;
        posArr[ci + 1] = h;
        colArr[ci] = r;
        colArr[ci + 1] = g;
        colArr[ci + 2] = b;
        brickArr[i] = bw;
      }
    }

    // Pass 2: Compute smooth vertex normals straight from cached Float32Array neighbors (0 terrain calls)
    for (let row = 0; row < cols; row++) {
      const rUp = row > 0 ? row - 1 : 0;
      const rDn = row < cols - 1 ? row + 1 : cols - 1;
      const dzSpan = (rDn - rUp) * 40;
      for (let c = 0; c < cols; c++) {
        const idx = row * cols + c;
        const ci = idx * 3;
        const cL = c > 0 ? c - 1 : 0;
        const cR = c < cols - 1 ? c + 1 : cols - 1;
        const dxSpan = (cR - cL) * 40;
        const nx = (heights[row * cols + cL] - heights[row * cols + cR]) * (dzSpan / Math.max(40, dxSpan));
        const nz = (heights[rUp * cols + c] - heights[rDn * cols + c]);
        const ny = dzSpan;
        const invLen = 1 / (Math.hypot(nx, ny, nz) || 1);
        normArr[ci] = nx * invLen;
        normArr[ci + 1] = ny * invLen;
        normArr[ci + 2] = nz * invLen;
      }
    }

    pos.needsUpdate = true;
    norm.needsUpdate = true;
    col.needsUpdate = true;
    brickAttr.needsUpdate = true;

    // Update lightweight outer horizon skirt smoothly (throttled wider at ultra-high speeds for 10M km/h performance)
    if (
      this.lastOuterTerrainX === 999999 ||
      Math.abs(snapX - this.lastOuterTerrainX) >= outerStepThreshold ||
      Math.abs(snapZ - this.lastOuterTerrainZ) >= outerStepThreshold
    ) {
      this.lastOuterTerrainX = snapX;
      this.lastOuterTerrainZ = snapZ;
      this.outerTerrainMesh.position.set(snapX, 0, snapZ);
      this.outerTerrainMesh.updateMatrix();
      const oPos = this.outerTerrainGeo.attributes.position;
      const oCol = this.outerTerrainGeo.attributes.color;
      const oPosArr = oPos.array as Float32Array;
      const oColArr = oCol.array as Float32Array;
      for (let i = 0; i < oPos.count; i++) {
        const ci = i * 3;
        const lx = oPosArr[ci];
        const lz = oPosArr[ci + 2];
        const wx = snapX + lx;
        const wz = snapZ + lz;
        let h = getRawTerrainHeight(wx, wz, this.mapId);
        const edgeDist = Math.max(Math.abs(lx), Math.abs(lz));
        const isWindingMap =
          this.mapId === 'mountain' ||
          this.mapId === 'serpent_canyon' ||
          this.mapId === 'neon_pass' ||
          this.mapId === 'alpine_coast' ||
          this.mapId === 'tropical_jungle';
        // Drop outer skirt well below inner mesh & clamp winding road valleys so coarse 636m triangles never bridge over roads
        if (isWindingMap) {
          const rx = getMapWindingRoadX(wz, this.mapId);
          const dWinding = Math.abs(wx - rx) / Math.max(1, getWindingRoadSlopeScale(wz, this.mapId));
          const roadElev =
            this.mapId === 'mountain'
              ? getMountainClimbElevation(wz)
              : this.mapId === 'serpent_canyon'
                ? getSerpentCanyonElevation(wz)
                : this.mapId === 'neon_pass'
                  ? getNeonPassElevation(wz)
                  : 0;
          if (dWinding < 680) {
            h = Math.min(h, roadElev - 24);
          }
        } else if (this.mapId === 'desert_frontier') {
          const dHwy = Math.min(
            Math.abs(wx),
            Math.abs(wx - 1200),
            Math.abs(wz - getNearestHighwayLine(wz)),
          );
          if (dHwy < 680) {
            h = Math.min(h, -18);
          }
        }
        const offsetDrop =
          edgeDist < 1050
            ? 45.0
            : edgeDist < 1350
              ? 45.0 - ((edgeDist - 1050) / 300) * 42.2
              : 2.8;
        oPosArr[ci + 1] = h - offsetDrop;
        const [r, g, b] = this.computeTerrainVertexColor(wx, wz, h);
        oColArr[ci] = r;
        oColArr[ci + 1] = g;
        oColArr[ci + 2] = b;
      }
      oPos.needsUpdate = true;
      oCol.needsUpdate = true;
    }

    return true;
  }

  private updateUltraHorizonRing(
    playerX: number,
    playerZ: number,
    viewDistance: 'near' | 'medium' | 'far' | 'ultra',
  ): void {
    if (viewDistance !== 'ultra' || this.mapId === 'endless_cave' || this.mapId === 'cosmic_frontier') {
      if (this.ultraHorizonCityPool.count > 0) {
        this.ultraHorizonCityPool.count = 0;
        this.ultraHorizonCityPool.instanceMatrix.needsUpdate = true;
      }
      return;
    }
    const CELL = 500;
    const gx = Math.floor(playerX / CELL);
    const gz = Math.floor(playerZ / CELL);
    if (gx === this.lastUltraGridX && gz === this.lastUltraGridZ) return;
    this.lastUltraGridX = gx;
    this.lastUltraGridZ = gz;

    let count = 0;
    const activeMap = this.mapId;
    for (let dx = -6; dx <= 6 && count < 220; dx++) {
      for (let dz = -6; dz <= 6 && count < 220; dz++) {
        // Skip inner 900m already populated by detailed stream cells
        if (Math.abs(dx) <= 1 && Math.abs(dz) <= 1) continue;
        const cx = gx + dx;
        const cz = gz + dz;
        const wx = (cx + 0.5) * CELL;
        const wz = (cz + 0.5) * CELL;
        if (queryWater(wx, wz, activeMap).inWater) continue;

        const r1 = cellHash(cx, cz, 911);
        const r2 = cellHash(cx, cz, 912);
        const r3 = cellHash(cx, cz, 913);

        if (activeMap === 'horizon_valley') {
          const inCity = isInCityDistrict(wx, wz, 'horizon_valley');
          const nearCorridor = Math.abs(wx) < 420 || Math.abs(wz) < 420;
          if (!inCity && !nearCorridor && r1 < 0.55) continue;
          const towers = inCity ? 2 : 1;
          for (let t = 0; t < towers && count < 220; t++) {
            const tx = wx + (cellHash(cx, cz, 920 + t) - 0.5) * 320;
            const tz = wz + (cellHash(cx, cz, 930 + t) - 0.5) * 320;
            if (queryRoad(tx, tz, activeMap).onRoad || queryWater(tx, tz, activeMap).inWater) continue;
            const ty = getGroundHeight(tx, tz, activeMap);
            const w = 26 + cellHash(cx, cz, 940 + t) * 24;
            const h = (inCity ? 78 : 42) + cellHash(cx, cz, 950 + t) * (inCity ? 115 : 58);
            this.ultraHorizonCityPool.setMatrixAt(
              count,
              setYTransformMatrix(tx, ty - 1, tz, 0, w, h, w),
            );
            _color.setHex(
              CITY_BUILDING_PALETTE[
                Math.floor(cellHash(cx, cz, 960 + t) * CITY_BUILDING_PALETTE.length) %
                  CITY_BUILDING_PALETTE.length
              ],
            );
            this.ultraHorizonCityPool.setColorAt(count, _color);
            count++;
          }
        } else {
          if (r1 < 0.48) continue;
          const tx = wx + (r2 - 0.5) * 300;
          const tz = wz + (r3 - 0.5) * 300;
          if (queryRoad(tx, tz, activeMap).onRoad) continue;
          const ty = getGroundHeight(tx, tz, activeMap);
          const w = activeMap === 'tropical_jungle' ? 28 : 22 + r2 * 24;
          const h =
            activeMap === 'desert_frontier'
              ? 46 + r3 * 68
              : activeMap === 'mountain'
                ? 36 + r3 * 48
                : 32 + r3 * 52;
          this.ultraHorizonCityPool.setMatrixAt(
            count,
            setYTransformMatrix(tx, ty - 1, tz, r2 * Math.PI, w, h, w),
          );
          _color.setHex(
            activeMap === 'desert_frontier'
              ? 0xd97706
              : activeMap === 'tropical_jungle'
                ? 0x166534
                : activeMap === 'mountain'
                  ? 0x64748b
                  : 0x94a3b8,
          );
          this.ultraHorizonCityPool.setColorAt(count, _color);
          count++;
        }
      }
    }

    this.ultraHorizonCityPool.count = count;
    this.ultraHorizonCityPool.instanceMatrix.needsUpdate = true;
    if (this.ultraHorizonCityPool.instanceColor) {
      this.ultraHorizonCityPool.instanceColor.needsUpdate = true;
    }
  }

  public update(
    playerX: number,
    playerZ: number,
    viewDistance: 'near' | 'medium' | 'far' | 'ultra',
    checkpointX?: number,
    checkpointZ?: number,
    elapsed = 0,
    force = false,
    vx = 0,
    vz = 0,
    envElapsed = elapsed,
  ): ObstacleBox[] {
    const speedMs = Math.hypot(vx, vz);
    const loadProfile = computeLoadingSpeedProfile(speedMs);
    let biasX = 0;
    let biasZ = 0;
    if (speedMs > 1 && loadProfile.terrainLookaheadM > 0) {
      const invSpd = 1 / speedMs;
      biasX = vx * invSpd * loadProfile.terrainLookaheadM;
      biasZ = vz * invSpd * loadProfile.terrainLookaheadM;
    }

    if (viewDistance !== this.lastViewDistance) {
      this.lastViewDistance = viewDistance;
      this.lastStreamCx = 999999;
      this.lastUltraGridX = 999999;
    }

    const highwayScale =
      viewDistance === 'ultra' ? 3.2 : viewDistance === 'far' ? 1.95 : viewDistance === 'medium' ? 1.35 : 1.0;

    if (this.nsHighwayMesh.visible) {
      const nsSpine =
        this.mapId === 'desert_frontier' ? 0 : getNearestHighwayLine(playerX);
      this.nsHighwayMesh.scale.z = highwayScale;
      this.nsHighwayMesh.position.set(
        nsSpine,
        0.11,
        Math.round((playerZ + biasZ * 0.5) / 160) * 160,
      );
    }
    if (this.ewHighwayMesh.visible) {
      this.ewHighwayMesh.scale.z = highwayScale;
      this.ewHighwayMesh.position.set(
        Math.round((playerX + biasX * 0.5) / 160) * 160,
        0.1,
        getNearestHighwayLine(playerZ),
      );
    }
    if (this.desertParallelMesh.visible) {
      this.desertParallelMesh.scale.z = highwayScale;
      this.desertParallelMesh.position.set(
        1200,
        0.11,
        Math.round((playerZ + biasZ * 0.5) / 160) * 160,
      );
    }
    if (this.oceanMesh.visible) {
      this.oceanMesh.scale.set(
        viewDistance === 'ultra' ? 2.0 : viewDistance === 'far' ? 1.4 : 1,
        1,
        viewDistance === 'ultra' ? 2.0 : viewDistance === 'far' ? 1.4 : 1,
      );
      this.oceanMesh.position.z = playerZ + biasZ * 0.5;
    }

    const outerStep = speedMs >= 15000 ? 1200 : 400;
    this.updateTerrainGrid(playerX + biasX, playerZ + biasZ, outerStep, speedMs);
    this.updateStreamingCells(playerX, playerZ, force, vx, vz, loadProfile);
    this.updateMountainGrid(playerX, playerZ, force, vx, vz, loadProfile);
    this.updateUltraHorizonRing(playerX, playerZ, viewDistance);

    // Sync Traffic Signal Red/Green Lens colors ONLY when phase or active pole count toggles
    const activeTl = this.tlPolePool.count;
    if (activeTl > 0) {
      const nsGreen = isNsGreenLight(envElapsed);
      if (nsGreen !== this.lastNsGreen || activeTl !== this.lastTlColorCount) {
        this.lastNsGreen = nsGreen;
        this.lastTlColorCount = activeTl;
        for (let i = 0; i < activeTl; i++) {
          this.tlNsLensPool.setColorAt(i, nsGreen ? _greenHex : _redHex);
          this.tlEwLensPool.setColorAt(i, nsGreen ? _redHex : _greenHex);
        }
        if (this.tlNsLensPool.instanceColor) this.tlNsLensPool.instanceColor.needsUpdate = true;
        if (this.tlEwLensPool.instanceColor) this.tlEwLensPool.instanceColor.needsUpdate = true;
      }
    }

    if (checkpointX !== undefined && checkpointZ !== undefined) {
      this.checkpointGate.visible = true;
      this.checkpointGate.position.set(
        checkpointX,
        getGroundHeight(checkpointX, checkpointZ, this.mapId),
        checkpointZ,
      );
    } else {
      this.checkpointGate.visible = false;
    }

    if (
      !this.worldHidden &&
      !this.superOptimized &&
      this.mapId !== 'endless_cave' &&
      this.mapId !== 'cosmic_frontier' &&
      Math.abs(envElapsed - this.lastBirdUpdateTime) >= 0.066
    ) {
      this.lastBirdUpdateTime = envElapsed;
      const baseAirY =
        this.mapId === 'mountain' ? getMountainClimbElevation(playerZ) : 0;
      const bScale = this.mapId === 'mountain' ? 1.45 : 1.15;
      for (let i = 0; i < this.birdBasePos.length; i++) {
        const b = this.birdBasePos[i];
        const angle = envElapsed * b.speed + b.phase;
        const flap = 0.65 + Math.sin(envElapsed * 7.5 + b.phase) * 0.45;
        writeYInstanced(
          this.birdsGroup,
          i,
          playerX + b.x * 0.6 + Math.cos(angle) * 34,
          baseAirY + b.y + Math.sin(envElapsed * 2 + b.phase) * 1.8,
          playerZ + b.z * 0.6 + Math.sin(angle) * 34,
          -angle,
          bScale,
          flap,
          bScale,
        );
      }
      this.birdsGroup.instanceMatrix.needsUpdate = true;
    }

    if (
      !this.worldHidden &&
      !this.superOptimized &&
      this.mapId !== 'endless_cave' &&
      this.mapId !== 'cosmic_frontier' &&
      Math.abs(envElapsed - this.lastRotorUpdateTime) >= 0.05
    ) {
      this.lastRotorUpdateTime = envElapsed;
      const wtCount = Math.min(48, this.stagedWindTurbineTower.count);
      const hadRotors = this.windTurbineRotorPool.count > 0;
      if (wtCount > 0) {
        const mats = this.stagedWindTurbineTower.matrices;
        for (let i = 0; i < wtCount; i++) {
          const off = i * 16;
          const tx = mats[off + 12];
          const ty = mats[off + 13];
          const tz = mats[off + 14];
          const yaw = Math.atan2(mats[off + 8], mats[off]);
          writeEulerInstanced(
            this.windTurbineRotorPool,
            i,
            tx + Math.sin(yaw) * 1.45,
            ty + 33.8,
            tz + Math.cos(yaw) * 1.45,
            0,
            yaw,
            envElapsed * 1.9 + i * 0.85,
            1,
            1,
            1,
          );
        }
        this.windTurbineRotorPool.count = wtCount;
        this.windTurbineRotorPool.instanceMatrix.needsUpdate = true;
      } else if (hadRotors) {
        this.windTurbineRotorPool.count = 0;
        this.windTurbineRotorPool.instanceMatrix.needsUpdate = true;
      }
    }

    this.nearbyObstacles.length = 0;
    const pcx = Math.floor(playerX / SPATIAL_CELL);
    const pcz = Math.floor(playerZ / SPATIAL_CELL);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const list = this.obstacleGrid.get(`${pcx + dx},${pcz + dz}`);
        if (list) {
          for (let i = 0; i < list.length; i++) {
            this.nearbyObstacles.push(list[i]);
          }
        }
      }
    }
    for (let i = 0; i < this.streamedObstacles.length; i++) {
      const ob = this.streamedObstacles[i];
      if (Math.abs(ob.x - playerX) < 135 && Math.abs(ob.z - playerZ) < 135) {
        this.nearbyObstacles.push(ob);
      }
    }

    // Solid rotated-cone hitboxes for EVERY nearby LOD0 & LOD1 mountain (never skipped on cache miss!)
    const pmx = Math.floor(playerX / MOUNTAIN_CELL);
    const pmz = Math.floor(playerZ / MOUNTAIN_CELL);
    if (this.mapId !== 'endless_cave' && this.mapId !== 'cosmic_frontier') {
      for (let dx = -2; dx <= 2; dx++) {
        for (let dz = -2; dz <= 2; dz++) {
          const gx = pmx + dx;
          const gz = pmz + dz;
          const mKey = `${this.mapId}:${gx}:${gz}`;
          let mCell = this.lod0MountainCache.peek(mKey);
          if (mCell === undefined && Math.abs(dx) <= 1 && Math.abs(dz) <= 1) {
            mCell = this.buildLod0MountainCell(this.mapId, gx, gz);
            this.lod0MountainCache.set(mKey, mCell);
          }
          if (mCell && mCell.hitbox) {
            const hb = mCell.hitbox;
            if (
              Math.abs(playerX - hb.x) < hb.halfW + 140 &&
              Math.abs(playerZ - hb.z) < hb.halfD + 140
            ) {
              this.nearbyObstacles.push(hb);
            }
          }
        }
      }
      const dgx = Math.floor(playerX / DISTANT_CELL);
      const dgz = Math.floor(playerZ / DISTANT_CELL);
      for (let dx = -1; dx <= 1; dx++) {
        for (let dz = -1; dz <= 1; dz++) {
          const dKey = `${this.mapId}:${dgx + dx}:${dgz + dz}`;
          const dCell = this.lod1MountainCache.peek(dKey);
          if (dCell && dCell.hitbox) {
            const hb = dCell.hitbox;
            if (
              Math.abs(playerX - hb.x) < hb.halfW + 140 &&
              Math.abs(playerZ - hb.z) < hb.halfD + 140
            ) {
              this.nearbyObstacles.push(hb);
            }
          }
        }
      }
    }

    // Incremental non-blocking all-direction Preload Distance warming
    if (this.preloadEnabled && this.preloadRadiusMeters > 60 && !this.worldHidden) {
      const preloadRings = Math.max(1, Math.min(4, Math.ceil(this.preloadRadiusMeters / MOUNTAIN_CELL)));
      const side = preloadRings * 2 + 1;
      const total = side * side;
      const budgetPerTick = this.superOptimized ? 1 : 2;
      let built = 0;
      let pending = 0;
      for (let k = 0; k < total; k++) {
        const idx = (this.preloadCursorIdx + k) % total;
        const ox = (idx % side) - preloadRings;
        const oz = Math.floor(idx / side) - preloadRings;
        const gx = pmx + ox;
        const gz = pmz + oz;
        const key = `${this.mapId}:${gx}:${gz}`;
        if (this.lod0MountainCache.peek(key) === undefined) {
          if (built < budgetPerTick) {
            const builtCell = this.buildLod0MountainCell(this.mapId, gx, gz);
            this.lod0MountainCache.set(key, builtCell);
            built++;
            this.preloadCursorIdx = (idx + 1) % total;
          } else {
            pending++;
          }
        }
      }
      this.preloadQueueCount = pending;
    } else {
      this.preloadQueueCount = 0;
    }

    return this.nearbyObstacles;
  }

  /** Zero-allocation nearby world targets (light poles, buildings, residential, road) for Sấm sét bolts. */
  public getNearbyLightningTargets(
    px: number,
    pz: number,
    maxDistSq: number,
    outFlatXYZ: Float32Array,
    maxCount: number,
    startIdx = 0,
  ): number {
    let written = Math.max(0, startIdx);
    const samplePool = (pool: StagedInstancedPool, yOffset: number, strideStep: number) => {
      const n = pool.count;
      if (n <= 0 || written >= maxCount) return;
      const mats = pool.matrices;
      for (let i = 0; i < n && written < maxCount; i += strideStep) {
        const off = i * 16;
        const x = mats[off + 12];
        const y = mats[off + 13] + yOffset;
        const z = mats[off + 14];
        const dx = x - px;
        const dz = z - pz;
        const dSq = dx * dx + dz * dz;
        if (dSq > 2.25 && dSq <= maxDistSq) {
          const wOff = written * 3;
          outFlatXYZ[wOff] = x;
          outFlatXYZ[wOff + 1] = y;
          outFlatXYZ[wOff + 2] = z;
          written++;
        }
      }
    };

    samplePool(this.stagedPole, 7.2, 1);
    samplePool(this.stagedTlPole, 6.8, 1);
    samplePool(this.stagedBuilding, 14.0, 2);
    samplePool(this.stagedResidential, 7.5, 2);
    samplePool(this.stagedTreeCrown, 5.2, 3);
    return written;
  }

  public dispose(): void {
    this.cellAssetLoader.dispose();
    this.mountainAssetLoader.dispose();
    this.distantMountainAssetLoader.dispose();
    this.streamCellCache.clear();
    this.lod0MountainCache.clear();
    this.lod1MountainCache.clear();
    for (const d of this.staticDisposables) d.dispose();
    for (const d of this.disposables) d.dispose();
  }
}
