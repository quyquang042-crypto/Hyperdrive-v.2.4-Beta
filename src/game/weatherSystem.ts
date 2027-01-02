import * as THREE from 'three';
import { MapId, TimeOfDay, VehicleDynamicState, WeatherType } from './types';

interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
  heading: number;
}

interface CloudCluster {
  x: number;
  y: number;
  z: number;
  speed: number;
  puffs: { ox: number; oy: number; oz: number; sx: number; sy: number; sz: number }[];
}

const MAX_SMOKE = 96;
const MAX_TIRE_FIRE = 96;
const MAX_PLASMA_VORTEX = 64;
const MAX_RAIN = 140;
const CLOUD_COUNT = 22;
const PUFFS_PER_CLOUD = 3;
const TOTAL_CLOUD_PUFFS = CLOUD_COUNT * PUFFS_PER_CLOUD;
const _dummy = new THREE.Object3D();
const _fastMat = new THREE.Matrix4();
const _sunDir = new THREE.Vector3();
const _smokeColor = new THREE.Color();
const _fireColor = new THREE.Color();
const _plasmaColor = new THREE.Color();
const _sunProj = new THREE.Vector3();
const _camForward = new THREE.Vector3();
const _toSun = new THREE.Vector3();

const _sunOffset = new THREE.Vector3(80, 120, 60);
const _fogColor = new THREE.Color();
const WHEEL_FIRE_OFFSETS: readonly [number, number][] = [
  [-0.95, -1.35],
  [0.95, -1.35],
  [-0.95, 1.35],
  [0.95, 1.35],
];

function writeYMatrix(
  out: Float32Array,
  idx: number,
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
  const o = idx * 16;
  out[o] = c * sx;
  out[o + 1] = 0;
  out[o + 2] = -s * sx;
  out[o + 3] = 0;
  out[o + 4] = 0;
  out[o + 5] = sy;
  out[o + 6] = 0;
  out[o + 7] = 0;
  out[o + 8] = s * sz;
  out[o + 9] = 0;
  out[o + 10] = c * sz;
  out[o + 11] = 0;
  out[o + 12] = x;
  out[o + 13] = y;
  out[o + 14] = z;
  out[o + 15] = 1;
}

function writeEulerMatrix(
  out: Float32Array,
  idx: number,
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
  const o = idx * 16;
  out[o] = cz * cy * sx;
  out[o + 1] = szr * cy * sx;
  out[o + 2] = -syr * sx;
  out[o + 3] = 0;
  out[o + 4] = (cz * syr * sxr - szr * cx) * sy;
  out[o + 5] = (szr * syr * sxr + cz * cx) * sy;
  out[o + 6] = cy * sxr * sy;
  out[o + 7] = 0;
  out[o + 8] = (cz * syr * cx + szr * sxr) * sz;
  out[o + 9] = (szr * syr * cx - cz * sxr) * sz;
  out[o + 10] = cy * cx * sz;
  out[o + 11] = 0;
  out[o + 12] = x;
  out[o + 13] = y;
  out[o + 14] = z;
  out[o + 15] = 1;
}

function createSkyGradientTexture(
  topHex: string,
  midHex: string,
  horizonHex: string,
  stars = false,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, topHex);
  grad.addColorStop(0.36, midHex);
  grad.addColorStop(0.53, horizonHex);
  grad.addColorStop(1.0, horizonHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 256);

  if (stars) {
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 65; i++) {
      ctx.fillRect(Math.random() * 64, Math.random() * 118, 1, 1);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSunHaloTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0.0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.24, 'rgba(255,244,214,0.75)');
  grad.addColorStop(0.55, 'rgba(255,196,120,0.24)');
  grad.addColorStop(1.0, 'rgba(255,180,90,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class WeatherSystem {
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private skyDome: THREE.Mesh;
  private skyMat: THREE.MeshBasicMaterial;
  private skyTextures: Record<TimeOfDay, THREE.CanvasTexture>;

  private sunGroup: THREE.Group;
  private sunDisc: THREE.Mesh;
  private sunDiscMat: THREE.MeshBasicMaterial;
  private sunHalo: THREE.Mesh;
  private sunHaloMat: THREE.MeshBasicMaterial;
  private sunHaloTex: THREE.CanvasTexture;

  private cloudMesh: THREE.InstancedMesh;
  private cloudMat: THREE.MeshLambertMaterial;
  private clouds: CloudCluster[] = [];

  private smokeMesh: THREE.InstancedMesh;
  private smokeSlots: ParticleSlot[] = [];
  private smokeCursor = 0;
  private smokeActiveCount = 0;
  private smokeColorDirty = false;

  private tireFireMesh: THREE.InstancedMesh;
  private tireFireSlots: ParticleSlot[] = [];
  private tireFireCursor = 0;
  private fireActiveCount = 0;
  private fireColorDirty = false;

  private plasmaVortexMesh: THREE.InstancedMesh;
  private plasmaPhase = 0;

  private rainMesh: THREE.InstancedMesh;
  private rainSlots: { x: number; y: number; z: number }[] = [];

  private currentWeather: WeatherType = 'clear';
  private currentTime: TimeOfDay = 'sunset';
  private currentMapId: MapId = 'horizon_valley';
  private superOptimized = false;
  private spaceHidden = false;
  private isSoftwareGl: boolean;
  private currentSunDist = 4200;
  private currentShadowRes = 512;
  private currentShadowRange = 42;
  private cloudUpdateAccum = 0;
  private lastSunTrackX = 999999;
  private lastSunTrackZ = 999999;
  private lightningCooldown = 5.5;
  private lightningFlash = 0;
  private baseSunInt = 2.05;
  private baseHemiInt = 0.72;

  constructor(scene: THREE.Scene, isSoftwareGl: boolean) {
    this.isSoftwareGl = isSoftwareGl;
    this.hemiLight = new THREE.HemisphereLight(0x9bd2ff, 0x383d47, 0.92);
    scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff1dc, 2.38);
    this.sunLight.position.set(80, 120, 60);
    if (!isSoftwareGl) {
      this.sunLight.castShadow = false;
      this.sunLight.shadow.mapSize.set(512, 512);
      const d = 42;
      this.sunLight.shadow.camera.left = -d;
      this.sunLight.shadow.camera.right = d;
      this.sunLight.shadow.camera.top = d;
      this.sunLight.shadow.camera.bottom = -d;
      this.sunLight.shadow.camera.near = 5;
      this.sunLight.shadow.camera.far = 220;
      this.sunLight.shadow.bias = -0.0005;
      this.sunLight.shadow.normalBias = 0.02;
    }
    scene.add(this.sunLight);
    scene.add(this.sunLight.target);

    this.skyTextures = {
      morning: createSkyGradientTexture('#1d4ed8', '#60a5fa', '#bae6fd'),
      noon: createSkyGradientTexture('#0369a1', '#38bdf8', '#bae6fd'),
      sunset: createSkyGradientTexture('#1e1b4b', '#b45309', '#f59e0b'),
      night: createSkyGradientTexture('#020617', '#090d1a', '#1e293b', true),
    };

    const skyGeo = new THREE.SphereGeometry(6800, 18, 12);
    this.skyMat = new THREE.MeshBasicMaterial({
      map: this.skyTextures.sunset,
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    });
    this.skyDome = new THREE.Mesh(skyGeo, this.skyMat);
    scene.add(this.skyDome);

    this.sunGroup = new THREE.Group();
    const sunDiscGeo = new THREE.CircleGeometry(150, 24);
    this.sunDiscMat = new THREE.MeshBasicMaterial({
      color: 0xffedd5,
      fog: false,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.sunDisc = new THREE.Mesh(sunDiscGeo, this.sunDiscMat);
    this.sunHaloTex = createSunHaloTexture();
    const sunHaloGeo = new THREE.PlaneGeometry(820, 820);
    this.sunHaloMat = new THREE.MeshBasicMaterial({
      map: this.sunHaloTex,
      color: 0xfdba74,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
      side: THREE.DoubleSide,
    });
    this.sunHalo = new THREE.Mesh(sunHaloGeo, this.sunHaloMat);
    this.sunHalo.position.z = -5;
    this.sunGroup.add(this.sunHalo, this.sunDisc);
    scene.add(this.sunGroup);

    const cloudGeo = new THREE.IcosahedronGeometry(1, 1);
    this.cloudMat = new THREE.MeshLambertMaterial({
      color: 0xfef3c7,
      emissive: 0x3f2e21,
      emissiveIntensity: 0.25,
      transparent: true,
      opacity: 0.86,
      fog: false,
    });
    this.cloudMesh = new THREE.InstancedMesh(cloudGeo, this.cloudMat, TOTAL_CLOUD_PUFFS);
    this.cloudMesh.frustumCulled = false;
    scene.add(this.cloudMesh);

    for (let i = 0; i < CLOUD_COUNT; i++) {
      const puffs = [];
      for (let p = 0; p < PUFFS_PER_CLOUD; p++) {
        puffs.push({
          ox: (p - 1) * (16 + Math.random() * 14),
          oy: p === 1 ? 5 + Math.random() * 4 : (Math.random() - 0.5) * 4,
          oz: (Math.random() - 0.5) * 14,
          sx: 22 + Math.random() * 20,
          sy: 8 + Math.random() * 7,
          sz: 16 + Math.random() * 14,
        });
      }
      this.clouds.push({
        x: (Math.random() - 0.5) * 2800,
        y: 185 + Math.random() * 85,
        z: (Math.random() - 0.5) * 2800,
        speed: 4.5 + Math.random() * 5.5,
        puffs,
      });
    }

    // Tire & Exhaust Smoke Pool
    const smokeGeo = new THREE.DodecahedronGeometry(0.42, 0);
    const smokeMat = new THREE.MeshLambertMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
    });
    this.smokeMesh = new THREE.InstancedMesh(smokeGeo, smokeMat, MAX_SMOKE);
    this.smokeMesh.frustumCulled = false;
    scene.add(this.smokeMesh);
    for (let i = 0; i < MAX_SMOKE; i++) {
      this.smokeSlots.push({
        active: false,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        scale: 0.001,
        heading: 0,
      });
      _dummy.position.set(0, -100, 0);
      _dummy.scale.setScalar(0.001);
      _dummy.updateMatrix();
      this.smokeMesh.setMatrixAt(i, _dummy.matrix);
      this.smokeMesh.setColorAt(i, _smokeColor.setHex(0xe4e4e7));
    }
    this.smokeMesh.instanceMatrix.needsUpdate = true;
    if (this.smokeMesh.instanceColor) this.smokeMesh.instanceColor.needsUpdate = true;

    // Road-Sticking Tire Fire Pool
    const fireGeo = new THREE.PlaneGeometry(0.38, 2.2);
    fireGeo.rotateX(-Math.PI / 2);
    const fireMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.tireFireMesh = new THREE.InstancedMesh(fireGeo, fireMat, MAX_TIRE_FIRE);
    this.tireFireMesh.frustumCulled = false;
    scene.add(this.tireFireMesh);
    for (let i = 0; i < MAX_TIRE_FIRE; i++) {
      this.tireFireSlots.push({
        active: false,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 0.25,
        scale: 0.001,
        heading: 0,
      });
      _dummy.position.set(0, -100, 0);
      _dummy.scale.setScalar(0.001);
      _dummy.updateMatrix();
      this.tireFireMesh.setMatrixAt(i, _dummy.matrix);
      this.tireFireMesh.setColorAt(i, _fireColor.setHex(0xff6b00));
    }
    this.tireFireMesh.instanceMatrix.needsUpdate = true;
    if (this.tireFireMesh.instanceColor) this.tireFireMesh.instanceColor.needsUpdate = true;

    // 80,000+ km/h Helical Fire-Gas Vortex Smoke Pool (circles car cleanly without obscuring windshield!)
    const plasmaGeo = new THREE.IcosahedronGeometry(0.45, 0);
    const plasmaMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.plasmaVortexMesh = new THREE.InstancedMesh(plasmaGeo, plasmaMat, MAX_PLASMA_VORTEX);
    this.plasmaVortexMesh.frustumCulled = false;
    this.plasmaVortexMesh.visible = false;
    scene.add(this.plasmaVortexMesh);
    for (let i = 0; i < MAX_PLASMA_VORTEX; i++) {
      this.plasmaVortexMesh.setColorAt(
        i,
        _plasmaColor.setHex(i % 3 === 0 ? 0xfbbf24 : i % 3 === 1 ? 0xf97316 : 0xef4444),
      );
    }
    if (this.plasmaVortexMesh.instanceColor) this.plasmaVortexMesh.instanceColor.needsUpdate = true;

    const rainGeo = new THREE.BoxGeometry(0.03, 1.35, 0.03);
    const rainMat = new THREE.MeshBasicMaterial({
      color: 0xcbd5e1,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    this.rainMesh = new THREE.InstancedMesh(rainGeo, rainMat, MAX_RAIN);
    this.rainMesh.frustumCulled = false;
    this.rainMesh.visible = false;
    scene.add(this.rainMesh);
    for (let i = 0; i < MAX_RAIN; i++) {
      this.rainSlots.push({
        x: (Math.random() - 0.5) * 65,
        y: Math.random() * 24,
        z: (Math.random() - 0.5) * 65,
      });
    }

    this.applyEnvironment(scene, 'clear', 'sunset');
  }

  public setShadowsEnabled(enabled: boolean): void {
    this.sunLight.castShadow = !this.isSoftwareGl && enabled;
  }

  public setSuperOptimized(enabled: boolean): void {
    this.superOptimized = enabled;
    this.cloudMesh.visible =
      !this.spaceHidden &&
      this.currentMapId !== 'endless_cave' &&
      this.currentMapId !== 'cosmic_frontier' &&
      !enabled;
  }

  public setSpaceTravelHidden(hidden: boolean): void {
    this.spaceHidden = hidden;
    if (hidden) {
      this.skyDome.visible = false;
      this.sunGroup.visible = false;
      this.cloudMesh.visible = false;
      this.rainMesh.visible = false;
    }
  }

  public setUltraLighting(
    ultraEnabled: boolean,
    qualityScale: number,
    shadowQuality: 'off' | 'low' | 'medium' | 'high' | 'ultra',
    overrideConfig?: {
      mapSize: number;
      rangeMeters: number;
      farMeters: number;
      bias: number;
    },
  ): void {
    if (this.isSoftwareGl) {
      this.sunLight.castShadow = false;
      return;
    }
    const enabled = shadowQuality !== 'off';
    this.sunLight.castShadow = enabled;
    if (!enabled) return;

    const targetRes = overrideConfig
      ? overrideConfig.mapSize
      : ultraEnabled
        ? Math.max(1024, Math.round((2048 * qualityScale) / 256) * 256)
        : shadowQuality === 'ultra'
          ? 4096
          : shadowQuality === 'high'
            ? 2048
            : shadowQuality === 'medium'
              ? 1024
              : 512;
    const targetRange = overrideConfig
      ? overrideConfig.rangeMeters
      : ultraEnabled
        ? Math.round(78 * qualityScale)
        : shadowQuality === 'ultra'
          ? 120
          : shadowQuality === 'high'
            ? 85
            : shadowQuality === 'medium'
              ? 56
              : 38;
    const targetFar = overrideConfig
      ? overrideConfig.farMeters
      : shadowQuality === 'ultra'
        ? 420
        : ultraEnabled || shadowQuality === 'high'
          ? 320
          : 240;
    const targetBias = overrideConfig ? overrideConfig.bias : -0.0005;

    this.sunLight.shadow.bias = targetBias;
    if (targetRes !== this.currentShadowRes || targetRange !== this.currentShadowRange) {
      this.currentShadowRes = targetRes;
      this.currentShadowRange = targetRange;
      this.sunLight.shadow.mapSize.set(targetRes, targetRes);
      this.sunLight.shadow.camera.left = -targetRange;
      this.sunLight.shadow.camera.right = targetRange;
      this.sunLight.shadow.camera.top = targetRange;
      this.sunLight.shadow.camera.bottom = -targetRange;
      this.sunLight.shadow.camera.far = targetFar;
      this.sunLight.shadow.camera.updateProjectionMatrix();
      if (this.sunLight.shadow.map) {
        this.sunLight.shadow.map.dispose();
        this.sunLight.shadow.map = null;
      }
    }
  }

  public getSunScreenUv(camera: THREE.Camera, outUv: THREE.Vector2): number {
    _sunProj.copy(this.sunGroup.position).project(camera);
    outUv.set(_sunProj.x * 0.5 + 0.5, _sunProj.y * 0.5 + 0.5);
    camera.getWorldDirection(_camForward);
    _toSun.copy(this.sunGroup.position).sub(camera.position).normalize();
    const dot = _camForward.dot(_toSun);
    if (dot <= 0.05) return 0;
    const weatherFade =
      this.currentWeather === 'fog'
        ? 0.25
        : this.currentWeather === 'rain' || this.currentWeather === 'thunderstorm' || this.currentWeather === 'night_storm'
          ? 0.3
          : this.currentWeather === 'cloudy'
            ? 0.55
            : 1.0;
    const timeFade = this.currentTime === 'night' || this.currentWeather === 'night_storm' ? 0.28 : this.currentTime === 'sunset' ? 1.15 : 0.88;
    return Math.min(1.15, Math.max(0, (dot - 0.05) / 0.65) * weatherFade * timeFade);
  }

  public applyEnvironment(
    scene: THREE.Scene,
    weather: WeatherType,
    timeOfDay: TimeOfDay,
    viewDistance: 'near' | 'medium' | 'far' | 'ultra' = 'medium',
    mapId: MapId = 'horizon_valley',
    viewDistanceMult = 1.0,
    deepFrontier = false,
  ): void {
    this.currentWeather = weather;
    this.currentTime = timeOfDay;
    this.currentMapId = mapId;

    if (mapId === 'endless_cave') {
      const caveFogHex = 0x050712;
      _fogColor.setHex(caveFogHex);
      if (scene.background instanceof THREE.Color) {
        scene.background.copy(_fogColor);
      } else {
        scene.background = _fogColor.clone();
      }
      this.skyDome.visible = false;
      this.sunGroup.visible = false;
      this.cloudMesh.visible = false;
      this.rainMesh.visible = false;

      const caveFogFar =
        viewDistance === 'ultra'
          ? 1950
          : viewDistance === 'far'
            ? 1400
            : viewDistance === 'medium'
              ? 1000
              : 720;
      const caveFogNear = viewDistance === 'ultra' ? 240 : 110;
      if (scene.fog instanceof THREE.Fog) {
        scene.fog.color.copy(_fogColor);
        scene.fog.near = caveFogNear;
        scene.fog.far = caveFogFar;
      } else {
        scene.fog = new THREE.Fog(_fogColor.clone(), caveFogNear, caveFogFar);
      }

      _sunOffset.set(-20, 75, -90);
      this.sunLight.color.setHex(0x7dd3fc);
      this.sunLight.intensity = 0.62;
      if (this.sunLight.userData.offset instanceof THREE.Vector3) {
        this.sunLight.userData.offset.copy(_sunOffset);
      } else {
        this.sunLight.userData.offset = _sunOffset.clone();
      }
      this.hemiLight.color.setHex(0x6d28d9);
      this.hemiLight.groundColor.setHex(0x0f172a);
      this.hemiLight.intensity = 0.85;
      return;
    }

    if (mapId === 'cosmic_frontier' || this.spaceHidden) {
      const spaceBgHex = 0x02030a;
      _fogColor.setHex(spaceBgHex);
      if (scene.background instanceof THREE.Color) {
        scene.background.copy(_fogColor);
      } else {
        scene.background = _fogColor.clone();
      }
      this.skyDome.visible = false;
      this.sunGroup.visible = false;
      this.cloudMesh.visible = false;
      this.rainMesh.visible = false;
      scene.fog = null;

      _sunOffset.set(95, 110, -80);
      this.sunLight.color.setHex(0xe0f2fe);
      this.sunLight.intensity = 1.7;
      if (this.sunLight.userData.offset instanceof THREE.Vector3) {
        this.sunLight.userData.offset.copy(_sunOffset);
      } else {
        this.sunLight.userData.offset = _sunOffset.clone();
      }
      this.hemiLight.color.setHex(0x38bdf8);
      this.hemiLight.groundColor.setHex(0x090d1a);
      this.hemiLight.intensity = 0.95;
      return;
    }

    this.skyDome.visible = true;
    this.sunGroup.visible = true;
    this.cloudMesh.visible = !this.superOptimized;

    let skyHex = 0x7dd3fc;
    let sunHex = 0xfff7ed;
    let sunDiscHex = 0xfffbeb;
    let haloHex = 0xfde68a;
    let sunInt = 2.4;
    let hemiSky = 0x93c5fd;
    let hemiGround = 0x3f3f46;
    let hemiInt = 0.85;
    let cloudHex = 0xffffff;
    let cloudEmissiveHex = 0x334155;
    _sunOffset.set(80, 120, 60);

    if (timeOfDay === 'morning') {
      skyHex = 0xbae6fd;
      sunHex = 0xfef3c7;
      sunDiscHex = 0xfffbeb;
      haloHex = 0xfef08a;
      sunInt = 1.95;
      hemiSky = 0xe0f2fe;
      hemiGround = 0x4b5563;
      hemiInt = 0.78;
      cloudHex = 0xfef9c3;
      cloudEmissiveHex = 0x475569;
      _sunOffset.set(78, 38, -145);
    } else if (timeOfDay === 'noon') {
      skyHex = 0x60a5fa;
      sunHex = 0xffffff;
      sunDiscHex = 0xffffff;
      haloHex = 0xfef9c3;
      sunInt = 2.15;
      hemiSky = 0xbfdbfe;
      hemiGround = 0x52525b;
      hemiInt = 0.82;
      cloudHex = 0xffffff;
      cloudEmissiveHex = 0x475569;
      _sunOffset.set(40, 82, -125);
    } else if (timeOfDay === 'sunset') {
      skyHex = 0xf59e0b;
      sunHex = 0xfdba74;
      sunDiscHex = 0xffedd5;
      haloHex = 0xf97316;
      sunInt = 2.05;
      hemiSky = 0xfed7aa;
      hemiGround = 0x27272a;
      hemiInt = 0.72;
      cloudHex = 0xfed7aa;
      cloudEmissiveHex = 0x7c2d12;
      _sunOffset.set(-68, 22, -165);
    } else if (timeOfDay === 'night') {
      skyHex = 0x090d1a;
      sunHex = 0x93c5fd;
      sunDiscHex = 0xe2e8f0;
      haloHex = 0x60a5fa;
      sunInt = 0.72;
      hemiSky = 0x1e293b;
      hemiGround = 0x09090b;
      hemiInt = 0.56;
      cloudHex = 0x334155;
      cloudEmissiveHex = 0x0f172a;
      _sunOffset.set(-55, 48, -145);
    }

    // Subtle map-specific atmospheric accents
    if (timeOfDay !== 'night' && weather === 'clear') {
      if (mapId === 'tropical_jungle') {
        skyHex = 0x86efac;
        hemiGround = 0x14532d;
      } else if (mapId === 'desert_frontier') {
        skyHex = timeOfDay === 'sunset' ? 0xfb923c : 0xfde68a;
        hemiGround = 0x78350f;
      } else if (mapId === 'alpine_coast') {
        skyHex = 0x93c5fd;
        hemiGround = 0x334155;
      }
    }

    if (weather === 'cloudy') {
      skyHex = timeOfDay === 'night' ? 0x0f172a : 0x94a3b8;
      sunInt *= 0.58;
      cloudHex = timeOfDay === 'night' ? 0x334155 : 0xcbd5e1;
    } else if (weather === 'rain') {
      skyHex = timeOfDay === 'night' ? 0x090d16 : 0x475569;
      sunInt *= 0.45;
      hemiInt *= 0.85;
      cloudHex = timeOfDay === 'night' ? 0x1e293b : 0x64748b;
    } else if (weather === 'thunderstorm') {
      skyHex = 0x1e293b;
      sunInt *= 0.32;
      hemiInt *= 0.72;
      cloudHex = 0x334155;
      cloudEmissiveHex = 0x0f172a;
    } else if (weather === 'night_storm') {
      skyHex = 0x050914;
      sunHex = 0x93c5fd;
      sunInt = 0.38;
      hemiSky = 0x1e293b;
      hemiGround = 0x020617;
      hemiInt = 0.48;
      cloudHex = 0x1e293b;
      cloudEmissiveHex = 0x020617;
    } else if (weather === 'fog') {
      skyHex = timeOfDay === 'night' ? 0x111827 : 0xcbd5e1;
      sunInt *= 0.55;
    }
    this.baseSunInt = sunInt;
    this.baseHemiInt = hemiInt;

    const isStormy = weather === 'rain' || weather === 'thunderstorm' || weather === 'night_storm';
    _fogColor.setHex(skyHex);
    if (scene.background instanceof THREE.Color) {
      scene.background.copy(_fogColor);
    } else {
      scene.background = _fogColor.clone();
    }
    const nextSkyTex = weather === 'night_storm' ? this.skyTextures.night : this.skyTextures[timeOfDay];
    if (this.skyMat.map !== nextSkyTex) {
      this.skyMat.map = nextSkyTex;
      this.skyMat.needsUpdate = true;
    }
    this.skyMat.color.setHex(weather === 'clear' ? 0xffffff : skyHex);

    this.sunDiscMat.color.setHex(sunDiscHex);
    this.sunHaloMat.color.setHex(haloHex);
    this.sunHaloMat.opacity = weather === 'fog' || isStormy ? 0.28 : 0.88;
    this.cloudMat.color.setHex(cloudHex);
    this.cloudMat.emissive.setHex(cloudEmissiveHex);
    this.cloudMat.opacity =
      weather === 'fog' ? 0.45 : weather === 'cloudy' || isStormy ? 0.96 : 0.84;

    // Guaranteed visibility targets: Far = 2,000m (2 km) clear ahead, Ultra = 4,000m (4 km) clear ahead
    const baseFar =
      (viewDistance === 'near'
        ? 1100
        : viewDistance === 'medium'
          ? 1850
          : viewDistance === 'far'
            ? 2800
            : 4900) * viewDistanceMult;
    const frontierFar = deepFrontier ? Math.max(baseFar, 26000 * viewDistanceMult) : baseFar;
    const fogFar = weather === 'fog' ? 520 * viewDistanceMult : isStormy ? 920 * viewDistanceMult : frontierFar;
    const fogNear =
      weather === 'fog'
        ? 55
        : isStormy
          ? 120
          : viewDistance === 'ultra'
            ? Math.max(4000, fogFar * 0.78)
            : viewDistance === 'far'
              ? Math.max(2000, fogFar * 0.72)
              : fogFar * 0.36;

    const skyScale = deepFrontier ? 4.2 : viewDistance === 'ultra' || viewDistanceMult > 1.2 ? 2.1 : viewDistance === 'far' ? 1.45 : 1.0;
    this.skyDome.scale.setScalar(skyScale);
    this.currentSunDist = deepFrontier ? 24000 : viewDistance === 'ultra' || viewDistanceMult > 1.2 ? 9800 : 5200;
    const sunObjScale = this.currentSunDist / 4200;
    this.sunGroup.scale.setScalar(sunObjScale);

    if (scene.fog instanceof THREE.Fog) {
      scene.fog.color.copy(_fogColor);
      scene.fog.near = fogNear;
      scene.fog.far = fogFar;
    } else {
      scene.fog = new THREE.Fog(_fogColor.clone(), fogNear, fogFar);
    }

    this.sunLight.color.setHex(sunHex);
    this.sunLight.intensity = sunInt;
    if (this.sunLight.userData.offset instanceof THREE.Vector3) {
      this.sunLight.userData.offset.copy(_sunOffset);
    } else {
      this.sunLight.userData.offset = _sunOffset.clone();
    }
    this.hemiLight.color.setHex(hemiSky);
    this.hemiLight.groundColor.setHex(hemiGround);
    this.hemiLight.intensity = hemiInt;

    this.rainMesh.visible = isStormy;
  }

  public isNight(): boolean {
    return (
      this.currentTime === 'night' ||
      this.currentWeather === 'night_storm' ||
      this.currentWeather === 'thunderstorm' ||
      this.currentWeather === 'fog' ||
      this.currentMapId === 'endless_cave' ||
      this.currentMapId === 'cosmic_frontier'
    );
  }

  public spawnSmoke(
    x: number,
    y: number,
    z: number,
    vx: number,
    vz: number,
    scale = 1,
    colorHex = 0xe4e4e7,
    vyBoost = 0.8,
  ): void {
    const idx = this.smokeCursor;
    const slot = this.smokeSlots[idx];
    this.smokeCursor = (this.smokeCursor + 1) % MAX_SMOKE;
    if (!slot.active) this.smokeActiveCount++;
    slot.active = true;
    slot.x = x + (Math.random() - 0.5) * 0.22;
    slot.y = y;
    slot.z = z + (Math.random() - 0.5) * 0.22;
    slot.vx = vx + (Math.random() - 0.5) * 1.1;
    slot.vy = vyBoost + Math.random() * 0.9;
    slot.vz = vz + (Math.random() - 0.5) * 1.1;
    slot.life = 0;
    slot.maxLife = 0.36 + Math.random() * 0.25;
    slot.scale = scale;
    slot.heading = 0;
    this.smokeMesh.setColorAt(idx, _smokeColor.setHex(colorHex));
    this.smokeColorDirty = true;
  }

  private spawnTireFire(
    x: number,
    y: number,
    z: number,
    heading: number,
    lengthScale: number,
    adminEnabled: boolean,
  ): void {
    const idx = this.tireFireCursor;
    const slot = this.tireFireSlots[idx];
    this.tireFireCursor = (this.tireFireCursor + 1) % MAX_TIRE_FIRE;
    if (!slot.active) this.fireActiveCount++;
    slot.active = true;
    slot.x = x;
    slot.y = y;
    slot.z = z;
    slot.vx = 0;
    slot.vy = 0;
    slot.vz = 0;
    slot.life = 0;
    slot.maxLife = 0.22 + Math.random() * 0.1;
    slot.scale = lengthScale;
    slot.heading = heading;
    const hex = adminEnabled
      ? Math.random() > 0.45
        ? 0xf59e0b
        : 0xef4444
      : Math.random() > 0.4
        ? 0xfb923c
        : 0xfde047;
    this.tireFireMesh.setColorAt(idx, _fireColor.setHex(hex));
    this.fireColorDirty = true;
  }

  public spawnPassingWindDust(
    x: number,
    y: number,
    z: number,
    dirX: number,
    dirZ: number,
    speedKmh: number,
  ): void {
    const count = speedKmh >= 1235 ? 10 : Math.min(7, Math.max(2, Math.round(speedKmh / 180)));
    const puffColor = speedKmh >= 1235 ? 0xe0f2fe : 0xd4d4d8;
    const scale = speedKmh >= 1235 ? 1.55 : 0.75 + Math.min(0.6, speedKmh / 1200);
    for (let i = 0; i < count; i++) {
      this.spawnSmoke(
        x + (Math.random() - 0.5) * 3.5,
        y + 0.35 + Math.random() * 0.9,
        z + (Math.random() - 0.5) * 3.5,
        dirX * (8 + Math.random() * 14) + (Math.random() - 0.5) * 6,
        dirZ * (8 + Math.random() * 14) + (Math.random() - 0.5) * 6,
        scale,
        puffColor,
        1.1 + Math.random() * 1.4,
      );
    }
  }

  public update(
    vehicle: VehicleDynamicState,
    dt: number,
    effectsTier: 'low' | 'medium' | 'high',
    adminEnabled = false,
    _mapId: MapId = 'horizon_valley',
  ): void {
    if (this.skyDome.visible) {
      this.skyDome.position.set(vehicle.x, 0, vehicle.z);
    }
    const off: THREE.Vector3 | undefined = this.sunLight.userData.offset;
    if (off) {
      if (
        Math.abs(vehicle.x - this.lastSunTrackX) >= 2.0 ||
        Math.abs(vehicle.z - this.lastSunTrackZ) >= 2.0
      ) {
        this.lastSunTrackX = vehicle.x;
        this.lastSunTrackZ = vehicle.z;
        this.sunLight.position.set(vehicle.x + off.x, vehicle.y + off.y, vehicle.z + off.z);
        this.sunLight.target.position.set(vehicle.x, vehicle.y, vehicle.z);
        this.sunLight.target.updateMatrixWorld();
      }

      if (this.sunGroup.visible) {
        _sunDir.copy(off).normalize().multiplyScalar(this.currentSunDist);
        this.sunGroup.position.set(
          vehicle.x + _sunDir.x,
          Math.max(240 * (this.currentSunDist / 4200), _sunDir.y),
          vehicle.z + _sunDir.z,
        );
        this.sunGroup.lookAt(vehicle.x, vehicle.y + 20, vehicle.z);
      }
    }

    if (this.cloudMesh.visible && dt > 0.0001) {
      this.cloudUpdateAccum += dt;
      const cloudInterval = this.superOptimized ? 0.14 : 0.066;
      if (this.cloudUpdateAccum >= cloudInterval) {
        const cloudDt = this.cloudUpdateAccum;
        this.cloudUpdateAccum = 0;
        const cloudArr = this.cloudMesh.instanceMatrix.array as Float32Array;
        let cIdx = 0;
        for (let i = 0; i < CLOUD_COUNT; i++) {
          const c = this.clouds[i];
          c.x += c.speed * cloudDt;
          const dx = c.x - vehicle.x;
          const dz = c.z - vehicle.z;
          if (dx > 1400) c.x -= 2800 * Math.ceil((dx - 1400) / 2800);
          else if (dx < -1400) c.x += 2800 * Math.ceil((-1400 - dx) / 2800);
          if (dz > 1400) c.z -= 2800 * Math.ceil((dz - 1400) / 2800);
          else if (dz < -1400) c.z += 2800 * Math.ceil((-1400 - dz) / 2800);

          for (let p = 0; p < PUFFS_PER_CLOUD; p++) {
            const pf = c.puffs[p];
            writeYMatrix(
              cloudArr,
              cIdx++,
              c.x + pf.ox,
              c.y + pf.oy,
              c.z + pf.oz,
              i * 0.4 + p * 0.8,
              pf.sx,
              pf.sy,
              pf.sz,
            );
          }
        }
        this.cloudMesh.instanceMatrix.needsUpdate = true;
      }
    }

    if (dt <= 0.0001) return;

    const spawnBudget = this.superOptimized
      ? 0.22
      : effectsTier === 'low'
        ? 0.42
        : effectsTier === 'medium'
          ? 0.72
          : 0.95;
    const rightX = Math.cos(vehicle.heading);
    const rightZ = -Math.sin(vehicle.heading);
    const backX = Math.sin(vehicle.heading);
    const backZ = Math.cos(vehicle.heading);

    // 1. Drift & Off-Road Tire Smoke
    if (
      (vehicle.isDrifting ||
        (vehicle.surface !== 'highway' &&
          vehicle.surface !== 'asphalt' &&
          vehicle.surface !== 'runway' &&
          vehicle.speedKmh > 35)) &&
      Math.random() < spawnBudget
    ) {
      const s = vehicle.isDrifting ? 1.08 : 0.78;
      this.spawnSmoke(
        vehicle.x + backX * 1.35 - rightX * 0.9,
        vehicle.y + 0.18,
        vehicle.z + backZ * 1.35 - rightZ * 0.9,
        vehicle.vx * 0.18,
        vehicle.vz * 0.18,
        s,
        0xe4e4e7,
        0.9,
      );
      this.spawnSmoke(
        vehicle.x + backX * 1.35 + rightX * 0.9,
        vehicle.y + 0.18,
        vehicle.z + backZ * 1.35 + rightZ * 0.9,
        vehicle.vx * 0.18,
        vehicle.vz * 0.18,
        s,
        0xe4e4e7,
        0.9,
      );
    }

    // 2. High-Speed Exhaust Smoke + >50,000 km/h Ember Plumes
    const exhaustActive =
      !this.superOptimized &&
      (vehicle.speedKmh >= 80 || (vehicle.throttle > 0.4 && vehicle.speedKmh > 20)) &&
      Math.random() < spawnBudget;
    if (exhaustActive) {
      const exhColor =
        adminEnabled && vehicle.speedKmh > 50000
          ? Math.random() > 0.5
            ? 0xf97316
            : 0xfacc15
          : vehicle.nitroActive || adminEnabled
            ? 0x94a3b8
            : 0x71717a;
      const exhScale = 0.44 + Math.min(0.85, vehicle.speedKmh / 650);
      const ejectVx = backX * 7 + vehicle.vx * 0.12;
      const ejectVz = backZ * 7 + vehicle.vz * 0.12;
      for (const side of [-0.24, 0.24]) {
        this.spawnSmoke(
          vehicle.x + backX * 2.42 + rightX * side,
          vehicle.y + 0.42,
          vehicle.z + backZ * 2.42 + rightZ * side,
          ejectVx,
          ejectVz,
          exhScale,
          exhColor,
          0.48,
        );
      }
    }

    // 3. Road-Sticking Tire Fire Trails (reuses authoritative vehicle elevation + surface to avoid 8 terrain queries/frame)
    const fireThreshold = vehicle.nitroActive || adminEnabled ? 120 : 240;
    if (vehicle.grounded && vehicle.speedKmh >= fireThreshold && Math.random() < spawnBudget) {
      const lenScale = 0.85 + Math.min(2.6, (vehicle.speedKmh - fireThreshold) / 260);
      const onRoadSurf =
        vehicle.surface === 'highway' ||
        vehicle.surface === 'asphalt' ||
        vehicle.surface === 'runway' ||
        vehicle.surface === 'wood';
      const fy = vehicle.y + (onRoadSurf ? 0.145 : 0.055);
      for (let wi = 0; wi < WHEEL_FIRE_OFFSETS.length; wi++) {
        const [wxOff, wzOff] = WHEEL_FIRE_OFFSETS[wi];
        const fx = vehicle.x + rightX * wxOff + backX * wzOff;
        const fz = vehicle.z + rightZ * wxOff + backZ * wzOff;
        this.spawnTireFire(fx, fy, fz, vehicle.heading, lenScale, adminEnabled);
      }
    }

    // 4. >80,000 km/h Helical Plasma Fire-Gas Smoke Vortex (orbits car sides & rear cleanly)
    const plasmaOn = adminEnabled && vehicle.speedKmh >= 80000;
    this.plasmaVortexMesh.visible = plasmaOn;
    if (plasmaOn) {
      this.plasmaPhase += dt * 16;
      const count = effectsTier === 'low' ? 32 : effectsTier === 'medium' ? 48 : MAX_PLASMA_VORTEX;
      this.plasmaVortexMesh.count = count;
      const plasmaArr = this.plasmaVortexMesh.instanceMatrix.array as Float32Array;
      const intensity = Math.min(1, 0.45 + (vehicle.speedKmh - 80000) / 20000);
      for (let i = 0; i < count; i++) {
        const t = i / count;
        const angle = this.plasmaPhase + t * Math.PI * 6;
        // Keep vortex rings clear of center windshield cone while wrapping sides & tail
        const rad = 1.95 + Math.sin(t * Math.PI) * 0.75;
        const along = -1.2 + t * 5.2; // from mid-hood backward into wake
        const ox = Math.cos(angle) * rad;
        const oy = 0.72 + Math.sin(angle) * (0.48 + t * 0.45);
        const wx = vehicle.x + rightX * ox + backX * along;
        const wy = vehicle.y + Math.max(0.2, oy);
        const wz = vehicle.z + rightZ * ox + backZ * along;
        const sc = (0.35 + Math.sin(t * Math.PI) * 0.65) * intensity;
        writeEulerMatrix(plasmaArr, i, wx, wy, wz, angle, t * 4, angle * 0.5, sc, sc * 0.85, sc * 2.1);
      }
      this.plasmaVortexMesh.instanceMatrix.clearUpdateRanges();
      this.plasmaVortexMesh.instanceMatrix.addUpdateRange(0, count * 16);
      this.plasmaVortexMesh.instanceMatrix.needsUpdate = true;
    }

    // Update smoke particle pool ONLY when active particles exist
    if (this.smokeActiveCount > 0) {
      const smokeArr = this.smokeMesh.instanceMatrix.array as Float32Array;
      for (let i = 0; i < MAX_SMOKE; i++) {
        const p = this.smokeSlots[i];
        if (!p.active) continue;
        p.life += dt;
        if (p.life >= p.maxLife) {
          p.active = false;
          this.smokeActiveCount = Math.max(0, this.smokeActiveCount - 1);
          writeYMatrix(smokeArr, i, 0, -100, 0, 0, 0.001, 0.001, 0.001);
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        const t = p.life / p.maxLife;
        const sc = Math.max(0.01, p.scale * (0.4 + t * 1.5) * (1 - t * 0.45));
        writeYMatrix(smokeArr, i, p.x, p.y, p.z, t * 1.5, sc, sc, sc);
      }
      this.smokeMesh.instanceMatrix.needsUpdate = true;
    }
    if (this.smokeColorDirty && this.smokeMesh.instanceColor) {
      this.smokeMesh.instanceColor.needsUpdate = true;
      this.smokeColorDirty = false;
    }

    // Update road-sticking tire fire pool ONLY when active flames exist
    if (this.fireActiveCount > 0) {
      const fireArr = this.tireFireMesh.instanceMatrix.array as Float32Array;
      for (let i = 0; i < MAX_TIRE_FIRE; i++) {
        const f = this.tireFireSlots[i];
        if (!f.active) continue;
        f.life += dt;
        if (f.life >= f.maxLife) {
          f.active = false;
          this.fireActiveCount = Math.max(0, this.fireActiveCount - 1);
          writeYMatrix(fireArr, i, 0, -100, 0, 0, 0.001, 0.001, 0.001);
          continue;
        }
        const t = f.life / f.maxLife;
        const fadeW = 1 - t * 0.65;
        const fadeL = f.scale * (1 - t * 0.45);
        writeYMatrix(
          fireArr,
          i,
          f.x,
          f.y,
          f.z,
          f.heading,
          Math.max(0.05, fadeW),
          1,
          Math.max(0.05, fadeL),
        );
      }
      this.tireFireMesh.instanceMatrix.needsUpdate = true;
    }
    if (this.fireColorDirty && this.tireFireMesh.instanceColor) {
      this.tireFireMesh.instanceColor.needsUpdate = true;
      this.fireColorDirty = false;
    }

    const isStormyNow =
      this.currentWeather === 'rain' ||
      this.currentWeather === 'thunderstorm' ||
      this.currentWeather === 'night_storm';
    if (this.currentWeather === 'thunderstorm' || this.currentWeather === 'night_storm') {
      this.lightningCooldown -= dt;
      if (this.lightningCooldown <= 0) {
        this.lightningCooldown = 5.5 + Math.random() * 8.0;
        this.lightningFlash = 0.85;
      }
      if (this.lightningFlash > 0) {
        this.lightningFlash = Math.max(0, this.lightningFlash - dt * 3.4);
        this.sunLight.intensity = this.baseSunInt + this.lightningFlash * 1.45;
        this.hemiLight.intensity = this.baseHemiInt + this.lightningFlash * 1.05;
      } else {
        this.sunLight.intensity = this.baseSunInt;
        this.hemiLight.intensity = this.baseHemiInt;
      }
    }
    if (isStormyNow) {
      const heavy = this.currentWeather === 'thunderstorm' || this.currentWeather === 'night_storm';
      const count = effectsTier === 'low' ? (heavy ? 85 : 65) : effectsTier === 'medium' ? (heavy ? 120 : 100) : MAX_RAIN;
      const fallSpeed = heavy ? 38 : 28;
      this.rainMesh.count = count;
      const rainArr = this.rainMesh.instanceMatrix.array as Float32Array;
      for (let i = 0; i < count; i++) {
        const r = this.rainSlots[i];
        r.y -= fallSpeed * dt;
        if (r.y < 0) {
          r.y = 20 + Math.random() * 6;
          r.x = (Math.random() - 0.5) * 65;
          r.z = (Math.random() - 0.5) * 65;
        }
        writeYMatrix(rainArr, i, vehicle.x + r.x, vehicle.y + r.y, vehicle.z + r.z, 0, 1, heavy ? 1.35 : 1, 1);
      }
      this.rainMesh.instanceMatrix.clearUpdateRanges();
      this.rainMesh.instanceMatrix.addUpdateRange(0, count * 16);
      this.rainMesh.instanceMatrix.needsUpdate = true;
    }
  }

  public dispose(): void {
    this.skyDome.geometry.dispose();
    this.skyMat.dispose();
    for (const tex of Object.values(this.skyTextures)) {
      tex.dispose();
    }
    this.sunDisc.geometry.dispose();
    this.sunDiscMat.dispose();
    this.sunHalo.geometry.dispose();
    this.sunHaloMat.dispose();
    this.sunHaloTex.dispose();
    this.cloudMesh.geometry.dispose();
    this.cloudMat.dispose();
    this.smokeMesh.geometry.dispose();
    (this.smokeMesh.material as THREE.Material).dispose();
    this.tireFireMesh.geometry.dispose();
    (this.tireFireMesh.material as THREE.Material).dispose();
    this.plasmaVortexMesh.geometry.dispose();
    (this.plasmaVortexMesh.material as THREE.Material).dispose();
    this.rainMesh.geometry.dispose();
    (this.rainMesh.material as THREE.Material).dispose();
  }
}
