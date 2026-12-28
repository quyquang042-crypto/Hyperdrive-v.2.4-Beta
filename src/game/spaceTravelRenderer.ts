import * as THREE from 'three';
import {
  DEEP_SPACE_BLACK_HOLE_COORDS_KM,
  SPACE_DESTINATION_LIST,
} from './lightSpeedSystem';
import {
  LightSpeedStage,
  SpaceDestinationId,
  SpaceGraphicsQuality,
  VehicleDynamicState,
} from './types';

function createStarfieldGeometry(starCount: number): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  const positions = new Float32Array(starCount * 3);
  const colors = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const u = Math.random() * 2 - 1;
    const phi = Math.random() * Math.PI * 2;
    const rad = 1800 + Math.random() * 2600;
    const sq = Math.sqrt(Math.max(0, 1 - u * u));
    positions[i * 3] = sq * Math.cos(phi) * rad;
    positions[i * 3 + 1] = u * rad;
    positions[i * 3 + 2] = sq * Math.sin(phi) * rad;

    const tint = Math.random();
    if (tint < 0.25) {
      colors[i * 3] = 0.65;
      colors[i * 3 + 1] = 0.88;
      colors[i * 3 + 2] = 1.0;
    } else if (tint < 0.4) {
      colors[i * 3] = 1.0;
      colors[i * 3 + 1] = 0.9;
      colors[i * 3 + 2] = 0.72;
    } else {
      colors[i * 3] = 0.96;
      colors[i * 3 + 1] = 0.98;
      colors[i * 3 + 2] = 1.0;
    }
  }
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

const DUST_VOLUME_HALF = 260;

function createSpaceDustGeometry(dustCount: number): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  const positions = new Float32Array(dustCount * 3);
  const colors = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    positions[i * 3] = (Math.random() * 2 - 1) * DUST_VOLUME_HALF;
    positions[i * 3 + 1] = (Math.random() * 2 - 1) * DUST_VOLUME_HALF;
    positions[i * 3 + 2] = (Math.random() * 2 - 1) * DUST_VOLUME_HALF;

    const tint = Math.random();
    if (tint < 0.35) {
      colors[i * 3] = 0.45;
      colors[i * 3 + 1] = 0.86;
      colors[i * 3 + 2] = 1.0;
    } else if (tint < 0.68) {
      colors[i * 3] = 0.8;
      colors[i * 3 + 1] = 0.65;
      colors[i * 3 + 2] = 1.0;
    } else {
      colors[i * 3] = 0.98;
      colors[i * 3 + 1] = 0.84;
      colors[i * 3 + 2] = 0.62;
    }
  }
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

function createDustSpriteTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, 'rgba(255,255,255,1.0)');
  g.addColorStop(0.35, 'rgba(220,245,255,0.65)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createEarthTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#0c4a6e');
  grad.addColorStop(0.5, '#0369a1');
  grad.addColorStop(1, '#0c4a6e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  ctx.fillStyle = '#15803d';
  const blobs = [
    [95, 92, 42, 28],
    [130, 145, 24, 38],
    [245, 84, 54, 32],
    [268, 134, 34, 42],
    [355, 96, 62, 34],
    [405, 168, 32, 22],
  ];
  for (const [x, y, rx, ry] of blobs) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0.25, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(0, 0, 512, 16);
  ctx.fillRect(0, 240, 512, 16);

  ctx.fillStyle = 'rgba(255,255,255,0.34)';
  for (let i = 0; i < 38; i++) {
    ctx.beginPath();
    ctx.ellipse(
      (i * 47) % 512,
      28 + ((i * 29) % 196),
      18 + (i % 4) * 9,
      5 + (i % 3) * 3,
      0.1,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createMoonTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = '#94a3b8';
  for (let i = 0; i < 24; i++) {
    ctx.beginPath();
    ctx.arc((i * 37) % 256, (i * 23) % 128, 6 + (i % 5) * 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 30; i++) {
    ctx.beginPath();
    ctx.arc((i * 53 + 12) % 256, (i * 19 + 8) % 128, 3 + (i % 4) * 2.5, 0, Math.PI * 2);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSaturnTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0.0, '#92400e');
  grad.addColorStop(0.25, '#fde68a');
  grad.addColorStop(0.42, '#d97706');
  grad.addColorStop(0.58, '#fef3c7');
  grad.addColorStop(0.76, '#b45309');
  grad.addColorStop(1.0, '#78350f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createNebulaTexture(innerHex: string, midHex: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0, innerHex);
  g.addColorStop(0.42, midHex);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const _tmpMat = new THREE.Matrix4();
const _tmpPos = new THREE.Vector3();
const _tmpQuat = new THREE.Quaternion();
const _tmpScale = new THREE.Vector3();
const _tmpEuler = new THREE.Euler();

export class SpaceTravelRenderer {
  private root = new THREE.Group();
  private spaceSceneBuilt = false;
  private starPoints: THREE.Points | null = null;
  private starMat: THREE.PointsMaterial | null = null;
  private spaceDustPoints: THREE.Points | null = null;
  private spaceDustGeo: THREE.BufferGeometry | null = null;
  private spaceDustMat: THREE.PointsMaterial | null = null;
  private nebulaSprites: THREE.Sprite[] = [];
  private planetLods = new Map<SpaceDestinationId, THREE.LOD>();
  private earthGlowMesh: THREE.Mesh | null = null;
  private blackHoleGroup: THREE.Group | null = null;
  private blackHoleUniforms = { uTime: { value: 0 } };
  private sunUniforms = { uTime: { value: 0 } };
  private lastQuality: SpaceGraphicsQuality = 'high';
  private lastReduceEffects = false;

  // Light Speed 3-Stage FX Rig (stays lightweight & independent of Space Scene unload)
  private fxRig = new THREE.Group();
  private chargeRings: THREE.Mesh[] = [];
  private frontCoreGlow: THREE.Mesh;
  private warpBubble: THREE.Mesh;
  private energyShell: THREE.Mesh;
  private lightTunnel: THREE.Mesh;
  private lightTunnelUniforms = {
    uTime: { value: 0 },
    uIntensity: { value: 0 },
  };
  private starStreaks: THREE.InstancedMesh;
  private streakData: { angle: number; radius: number; zOff: number; speed: number; len: number }[] = [];

  private fxDisposables: Array<{ dispose: () => void }> = [];
  private spaceDisposables: Array<{ dispose: () => void }> = [];

  constructor(scene: THREE.Scene) {
    this.root.visible = false;
    scene.add(this.root);

    // Light Speed 3-Stage FX Rig
    this.fxRig.visible = false;
    scene.add(this.fxRig);

    const ringGeo = new THREE.TorusGeometry(2.6, 0.08, 10, 40);
    for (let i = 0; i < 3; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i === 1 ? 0xffffff : 0x22d3ee,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      });
      const ring = new THREE.Mesh(ringGeo, mat);
      ring.position.set(0, 0.85, 0);
      this.chargeRings.push(ring);
      this.fxRig.add(ring);
      this.fxDisposables.push(mat);
    }
    this.fxDisposables.push(ringGeo);

    const coreGeo = new THREE.SphereGeometry(0.68, 16, 12);
    const coreMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    this.frontCoreGlow = new THREE.Mesh(coreGeo, coreMat);
    this.frontCoreGlow.position.set(0, 0.72, -2.55);
    this.fxRig.add(this.frontCoreGlow);

    const bubbleGeo = new THREE.SphereGeometry(3.4, 24, 16);
    const bubbleMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.16,
      wireframe: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    this.warpBubble = new THREE.Mesh(bubbleGeo, bubbleMat);
    this.warpBubble.position.set(0, 0.85, 0);
    this.fxRig.add(this.warpBubble);

    const shellGeo = new THREE.CapsuleGeometry(1.45, 3.6, 8, 20);
    shellGeo.rotateX(Math.PI / 2);
    const shellMat = new THREE.MeshBasicMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
      side: THREE.DoubleSide,
    });
    this.energyShell = new THREE.Mesh(shellGeo, shellMat);
    this.energyShell.position.set(0, 0.75, 0);
    this.fxRig.add(this.energyShell);

    // Stage 3 Procedural Light Tunnel Shader
    const tunnelGeo = new THREE.CylinderGeometry(16, 22, 260, 32, 1, true);
    tunnelGeo.rotateX(Math.PI / 2);
    const tunnelMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
      fog: false,
      uniforms: this.lightTunnelUniforms,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uIntensity;
        varying vec2 vUv;
        void main() {
          float angle = vUv.x * 6.2831853 * 12.0;
          float streakA = pow(max(0.0, sin(angle + sin(vUv.y * 10.0) * 1.6)), 6.0);
          float streakB = pow(max(0.0, cos(angle * 1.75 - uTime * 3.2)), 8.0);
          float flow = fract(vUv.y * 6.0 - uTime * 4.5);
          float pulse = smoothstep(0.0, 0.35, flow) * smoothstep(1.0, 0.35, flow);
          float edgeFade = sin(vUv.y * 3.14159265);
          vec3 cyan = vec3(0.18, 0.88, 1.0);
          vec3 core = vec3(0.92, 0.98, 1.0);
          vec3 violet = vec3(0.45, 0.38, 1.0);
          vec3 col = mix(violet, cyan, streakA) + core * (streakB * 0.85 * pulse);
          float alpha = (streakA * 0.42 + streakB * 0.55) * edgeFade * uIntensity;
          gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.78));
        }
      `,
    });
    this.lightTunnel = new THREE.Mesh(tunnelGeo, tunnelMat);
    this.lightTunnel.position.set(0, 0.85, -80);
    this.fxRig.add(this.lightTunnel);

    // Stretched Star-Streak Beams
    const streakGeo = new THREE.BoxGeometry(0.11, 0.11, 1);
    const streakMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    this.starStreaks = new THREE.InstancedMesh(streakGeo, streakMat, 72);
    this.starStreaks.frustumCulled = false;
    this.fxRig.add(this.starStreaks);
    for (let i = 0; i < 72; i++) {
      this.streakData.push({
        angle: (i / 72) * Math.PI * 2 + Math.random() * 0.4,
        radius: 3.4 + Math.random() * 14.5,
        zOff: -120 + Math.random() * 160,
        speed: 140 + Math.random() * 180,
        len: 7 + Math.random() * 18,
      });
    }

    this.fxDisposables.push(
      coreGeo,
      coreMat,
      bubbleGeo,
      bubbleMat,
      shellGeo,
      shellMat,
      tunnelGeo,
      tunnelMat,
      streakGeo,
      streakMat,
    );
  }

  public isSpaceSceneLoaded(): boolean {
    return this.spaceSceneBuilt;
  }

  public ensureSpaceScene(): void {
    if (this.spaceSceneBuilt) return;
    this.spaceSceneBuilt = true;

    // 1. Deep cosmos starfield
    const starGeo = createStarfieldGeometry(1800);
    this.starMat = new THREE.PointsMaterial({
      size: 5.5,
      sizeAttenuation: true,
      vertexColors: true,
      transparent: true,
      opacity: 0.95,
      fog: false,
      depthWrite: false,
    });
    this.starPoints = new THREE.Points(starGeo, this.starMat);
    this.starPoints.frustumCulled = false;
    this.root.add(this.starPoints);
    this.spaceDisposables.push(starGeo, this.starMat);

    // 2. 3D Cosmic Space Dust (floating parallax motes around vessel)
    const dustTex = createDustSpriteTexture();
    this.spaceDustGeo = createSpaceDustGeometry(720);
    this.spaceDustMat = new THREE.PointsMaterial({
      size: 2.8,
      map: dustTex,
      sizeAttenuation: true,
      vertexColors: true,
      transparent: true,
      opacity: 0.82,
      blending: THREE.AdditiveBlending,
      fog: false,
      depthWrite: false,
    });
    this.spaceDustPoints = new THREE.Points(this.spaceDustGeo, this.spaceDustMat);
    this.spaceDustPoints.frustumCulled = false;
    this.root.add(this.spaceDustPoints);
    this.spaceDisposables.push(dustTex, this.spaceDustGeo, this.spaceDustMat);

    // 3. Nebula backdrop glow clouds
    const nebulaSpecs = [
      { inner: 'rgba(56,189,248,0.42)', mid: 'rgba(14,116,144,0.14)', pos: [-1600, 520, -2400], scale: 2600 },
      { inner: 'rgba(168,85,247,0.38)', mid: 'rgba(88,28,135,0.12)', pos: [1900, -340, -2600], scale: 2800 },
      { inner: 'rgba(245,158,11,0.28)', mid: 'rgba(180,83,9,0.09)', pos: [600, 900, 2100], scale: 2400 },
    ];
    for (const n of nebulaSpecs) {
      const tex = createNebulaTexture(n.inner, n.mid);
      const mat = new THREE.SpriteMaterial({
        map: tex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      });
      const sp = new THREE.Sprite(mat);
      sp.position.set(n.pos[0], n.pos[1], n.pos[2]);
      sp.scale.setScalar(n.scale);
      this.nebulaSprites.push(sp);
      this.root.add(sp);
      this.spaceDisposables.push(tex, mat);
    }

    // 4. Procedural LOD Celestial Bodies + Cosmic Black Hole (at 100,000,000 km)
    this.buildPlanetLods();
    this.buildBlackHoleLandmark();
    this.applyQualityToSpaceScene();
  }

  /**
   * Completely removes and disposes all Space meshes, planets, black hole, stars & dust
   * so Exit Space restores memory and makes Space vanish immediately.
   */
  public unloadSpaceScene(): void {
    this.root.visible = false;
    while (this.root.children.length > 0) {
      this.root.remove(this.root.children[0]);
    }
    for (const d of this.spaceDisposables) {
      d.dispose();
    }
    this.spaceDisposables.length = 0;
    this.planetLods.clear();
    this.nebulaSprites.length = 0;
    this.starPoints = null;
    this.starMat = null;
    this.spaceDustPoints = null;
    this.spaceDustGeo = null;
    this.spaceDustMat = null;
    this.earthGlowMesh = null;
    this.blackHoleGroup = null;
    this.spaceSceneBuilt = false;
  }

  private buildBlackHoleLandmark(): void {
    const bhGroup = new THREE.Group();

    // Pitch-black Event Horizon Sphere
    const horizonGeo = new THREE.SphereGeometry(180, 32, 24);
    const horizonMat = new THREE.MeshBasicMaterial({
      color: 0x000000,
      fog: false,
    });
    const horizonMesh = new THREE.Mesh(horizonGeo, horizonMat);
    bhGroup.add(horizonMesh);

    // Blinding Photon Ring
    const photonGeo = new THREE.TorusGeometry(198, 12, 14, 64);
    const photonMat = new THREE.MeshBasicMaterial({
      color: 0xfef3c7,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const photonMesh = new THREE.Mesh(photonGeo, photonMat);
    bhGroup.add(photonMesh);

    // Swirling Relativistic Accretion Disk Shader
    const diskGeo = new THREE.RingGeometry(210, 680, 72, 2);
    diskGeo.rotateX(Math.PI * 0.42);
    diskGeo.rotateZ(0.14);
    const diskMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      fog: false,
      uniforms: this.blackHoleUniforms,
      vertexShader: `
        varying vec3 vPos;
        void main() {
          vPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        varying vec3 vPos;
        void main() {
          float r = length(vPos.xz);
          float angle = atan(vPos.z, vPos.x);
          float normR = clamp((r - 210.0) / 470.0, 0.0, 1.0);
          float swirl = sin(angle * 4.0 - uTime * 2.2 - normR * 12.0) * 0.5 + 0.5;
          float swirl2 = cos(angle * 7.0 + uTime * 1.4 - normR * 18.0) * 0.5 + 0.5;
          float fade = (1.0 - normR) * smoothstep(0.0, 0.08, normR);
          vec3 innerHot = vec3(1.0, 0.94, 0.72);
          vec3 midAmber = vec3(0.98, 0.48, 0.12);
          vec3 outerViolet = vec3(0.55, 0.24, 0.96);
          vec3 col = mix(innerHot, midAmber, smoothstep(0.0, 0.45, normR));
          col = mix(col, outerViolet, smoothstep(0.45, 1.0, normR));
          float alpha = fade * (0.45 + 0.55 * swirl * swirl2);
          gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.92));
        }
      `,
    });
    const diskMesh = new THREE.Mesh(diskGeo, diskMat);
    bhGroup.add(diskMesh);

    // Outer Gravitational Lensing Halo
    const haloGeo = new THREE.RingGeometry(640, 960, 64, 1);
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0xa855f7,
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
      fog: false,
    });
    const haloMesh = new THREE.Mesh(haloGeo, haloMat);
    bhGroup.add(haloMesh);

    bhGroup.visible = false;
    this.root.add(bhGroup);
    this.blackHoleGroup = bhGroup;
    this.spaceDisposables.push(
      horizonGeo,
      horizonMat,
      photonGeo,
      photonMat,
      diskGeo,
      diskMat,
      haloGeo,
      haloMat,
    );
  }

  private buildPlanetLods(): void {
    const earthTex = createEarthTexture();
    const moonTex = createMoonTexture();
    const saturnTex = createSaturnTexture();
    this.spaceDisposables.push(earthTex, moonTex, saturnTex);

    for (const meta of SPACE_DESTINATION_LIST) {
      const lod = new THREE.LOD();
      const r = meta.planetRadiusVisual;

      let mat: THREE.Material;
      if (meta.id === 'earth') {
        mat = new THREE.MeshLambertMaterial({ map: earthTex, emissive: 0x082f49, emissiveIntensity: 0.35 });
      } else if (meta.id === 'moon') {
        mat = new THREE.MeshLambertMaterial({ map: moonTex, emissive: 0x1e293b, emissiveIntensity: 0.22 });
      } else if (meta.id === 'sun') {
        mat = new THREE.ShaderMaterial({
          uniforms: this.sunUniforms,
          vertexShader: `
            varying vec2 vUv;
            void main() {
              vUv = uv;
              gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
          `,
          fragmentShader: `
            uniform float uTime;
            varying vec2 vUv;
            void main() {
              float w = sin(vUv.x * 24.0 + uTime * 1.4) * cos(vUv.y * 18.0 - uTime * 1.1);
              float w2 = sin(vUv.x * 42.0 - uTime * 2.2) * sin(vUv.y * 34.0 + uTime * 1.8);
              vec3 hot = vec3(1.0, 0.95, 0.65);
              vec3 mid = vec3(1.0, 0.56, 0.08);
              vec3 col = mix(mid, hot, clamp(0.55 + w * 0.25 + w2 * 0.2, 0.0, 1.0));
              gl_FragColor = vec4(col, 1.0);
            }
          `,
          fog: false,
        });
      } else if (meta.id === 'saturn') {
        mat = new THREE.MeshLambertMaterial({ map: saturnTex, emissive: 0x451a03, emissiveIntensity: 0.28 });
      } else {
        mat = new THREE.MeshLambertMaterial({ color: 0xa855f7, emissive: 0x3b0764, emissiveIntensity: 0.55 });
      }
      this.spaceDisposables.push(mat);

      const hiGeo = new THREE.SphereGeometry(r, 32, 20);
      const midGeo = new THREE.SphereGeometry(r, 16, 12);
      const loGeo = new THREE.SphereGeometry(r, 10, 8);
      this.spaceDisposables.push(hiGeo, midGeo, loGeo);

      const hiMesh = new THREE.Mesh(hiGeo, mat);
      const midMesh = new THREE.Mesh(midGeo, mat);
      const loMesh = new THREE.Mesh(loGeo, mat);

      if (meta.id === 'earth') {
        const atmoGeo = new THREE.SphereGeometry(r * 1.08, 24, 16);
        const atmoMat = new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.22,
          blending: THREE.AdditiveBlending,
          side: THREE.BackSide,
          fog: false,
        });
        this.earthGlowMesh = new THREE.Mesh(atmoGeo, atmoMat);
        hiMesh.add(this.earthGlowMesh);
        this.spaceDisposables.push(atmoGeo, atmoMat);
      } else if (meta.id === 'saturn') {
        const ringGeo = new THREE.RingGeometry(r * 1.35, r * 2.28, 44);
        ringGeo.rotateX(Math.PI * 0.42);
        const ringMat = new THREE.MeshBasicMaterial({
          color: 0xfde68a,
          transparent: true,
          opacity: 0.68,
          side: THREE.DoubleSide,
          fog: false,
        });
        const ring = new THREE.Mesh(ringGeo, ringMat);
        hiMesh.add(ring);
        midMesh.add(ring.clone());
        this.spaceDisposables.push(ringGeo, ringMat);
      }

      lod.addLevel(hiMesh, 0);
      lod.addLevel(midMesh, 900);
      lod.addLevel(loMesh, 2200);
      this.root.add(lod);
      this.planetLods.set(meta.id, lod);
    }
  }

  private applyQualityToSpaceScene(): void {
    const quality = this.lastQuality;
    const reduceEffects = this.lastReduceEffects;
    if (this.starMat) {
      this.starMat.size = quality === 'low' ? 4.4 : quality === 'high' ? 6.4 : 5.5;
    }
    if (this.spaceDustMat) {
      this.spaceDustMat.size = quality === 'low' ? 2.0 : quality === 'high' ? 3.2 : 2.6;
      this.spaceDustMat.opacity = reduceEffects ? 0.45 : 0.82;
    }
    for (const sp of this.nebulaSprites) {
      sp.visible = quality !== 'low' && !reduceEffects;
    }
  }

  public setQuality(quality: SpaceGraphicsQuality, reduceEffects: boolean): void {
    this.lastQuality = quality;
    this.lastReduceEffects = reduceEffects;
    const pointMult =
      reduceEffects ? 0.45 : quality === 'low' ? 0.5 : quality === 'medium' ? 0.78 : 1.05;
    this.starStreaks.count = Math.max(12, Math.min(72, Math.round(52 * pointMult)));
    this.applyQualityToSpaceScene();
  }

  /**
   * Updates Space backdrop, planets, 3D space dust, and 100M km Cosmic Black Hole.
   * Zero per-frame heap allocations. Unloaded completely when Space Mode exits.
   */
  public updateEnvironment(params: {
    activeMap: string;
    spaceMode: boolean;
    spaceDestination?: SpaceDestinationId;
    spaceYaw?: number;
    spacePitch?: number;
    spaceSpeedRatio?: number;
    dt?: number;
    playerX: number;
    playerY: number;
    playerZ: number;
    spaceCoordsKm: [number, number, number];
    elapsed: number;
  }): void {
    const showCosmos = params.spaceMode || params.activeMap === 'cosmic_frontier';
    if (!showCosmos) {
      this.root.visible = false;
      return;
    }
    this.ensureSpaceScene();
    this.root.visible = true;

    this.sunUniforms.uTime.value = params.elapsed;
    this.blackHoleUniforms.uTime.value = params.elapsed;
    if (this.starPoints) {
      this.starPoints.position.set(params.playerX, params.playerY, params.playerZ);
    }

    // Advect 3D Space Dust relative to player motion in Space Mode
    if (this.spaceDustPoints && this.spaceDustGeo) {
      this.spaceDustPoints.visible = params.spaceMode;
      if (params.spaceMode) {
        this.spaceDustPoints.position.set(params.playerX, params.playerY, params.playerZ);
        const posAttr = this.spaceDustGeo.attributes.position as THREE.BufferAttribute;
        const arr = posAttr.array as Float32Array;
        const dt = Math.max(0, Math.min(0.05, params.dt ?? 0.016));
        const yaw = params.spaceYaw ?? 0;
        const pitch = params.spacePitch ?? 0;
        const speedRatio = params.spaceSpeedRatio ?? 0;
        const advectSpeed = (18 + Math.abs(speedRatio) * 260) * Math.sign(speedRatio || 1);
        const cosP = Math.cos(pitch);
        const vx = -Math.sin(yaw) * cosP * advectSpeed * dt;
        const vy = Math.sin(pitch) * advectSpeed * dt;
        const vz = -Math.cos(yaw) * cosP * advectSpeed * dt;
        const span = DUST_VOLUME_HALF * 2;
        for (let i = 0; i < arr.length; i += 3) {
          let x = arr[i] - vx;
          let y = arr[i + 1] - vy;
          let z = arr[i + 2] - vz;
          if (x > DUST_VOLUME_HALF) x -= span;
          else if (x < -DUST_VOLUME_HALF) x += span;
          if (y > DUST_VOLUME_HALF) y -= span;
          else if (y < -DUST_VOLUME_HALF) y += span;
          if (z > DUST_VOLUME_HALF) z -= span;
          else if (z < -DUST_VOLUME_HALF) z += span;
          arr[i] = x;
          arr[i + 1] = y;
          arr[i + 2] = z;
        }
        posAttr.needsUpdate = true;
      }
    }

    for (let i = 0; i < this.nebulaSprites.length; i++) {
      const sp = this.nebulaSprites[i];
      const baseAngle = i * 2.1 + 0.4;
      sp.position.set(
        params.playerX + Math.sin(baseAngle) * 2400,
        params.playerY + (i - 1) * 520,
        params.playerZ - Math.cos(baseAngle) * 2400,
      );
    }

    if (params.spaceMode) {
      const [px, py, pz] = params.spaceCoordsKm;
      const inDeepSpace = params.spaceDestination === 'deep_space';
      for (const meta of SPACE_DESTINATION_LIST) {
        const lod = this.planetLods.get(meta.id);
        if (!lod) continue;
        if (meta.id === 'deep_space') {
          // Deep Space uses the dedicated Cosmic Black Hole landmark at 100,000,000 km
          lod.visible = false;
          continue;
        }
        const dx = meta.coordsKm[0] - px;
        const dy = meta.coordsKm[1] - py;
        const dz = meta.coordsKm[2] - pz;
        const distKm = Math.max(1, Math.hypot(dx, dy, dz));
        const visualDist =
          distKm < 25_000
            ? 240 + (distKm / 25_000) * 320
            : Math.min(3400, 560 + Math.log10(distKm / 25_000) * 620);
        const inv = visualDist / distKm;
        lod.position.set(
          params.playerX + dx * inv,
          params.playerY + dy * inv,
          params.playerZ + dz * inv,
        );
        lod.rotation.y = params.elapsed * 0.06;
        lod.visible = true;
      }

      if (this.blackHoleGroup) {
        if (inDeepSpace) {
          const dx = DEEP_SPACE_BLACK_HOLE_COORDS_KM[0] - px;
          const dy = DEEP_SPACE_BLACK_HOLE_COORDS_KM[1] - py;
          const dz = DEEP_SPACE_BLACK_HOLE_COORDS_KM[2] - pz;
          const distKm = Math.max(1, Math.hypot(dx, dy, dz));
          // Visual presence scales smoothly as ship reaches 100,000,000 km milestone (zero physics pull!)
          const visualDist =
            distKm < 2_500_000
              ? 680 + (distKm / 2_500_000) * 720
              : Math.min(3800, 1400 + Math.log10(distKm / 2_500_000) * 900);
          const inv = visualDist / distKm;
          this.blackHoleGroup.visible = true;
          this.blackHoleGroup.position.set(
            params.playerX + dx * inv,
            params.playerY + dy * inv,
            params.playerZ + dz * inv,
          );
          const scaleFactor =
            distKm < 5_000_000 ? 1.15 : distKm < 35_000_000 ? 0.72 : 0.42;
          this.blackHoleGroup.scale.setScalar(scaleFactor);
          this.blackHoleGroup.lookAt(params.playerX, params.playerY, params.playerZ);
        } else {
          this.blackHoleGroup.visible = false;
        }
      }
    } else {
      // Cosmic Frontier Road Mode
      if (this.blackHoleGroup) this.blackHoleGroup.visible = false;
      const earth = this.planetLods.get('earth');
      if (earth) {
        earth.visible = true;
        earth.position.set(params.playerX - 720, params.playerY + 420, params.playerZ - 1480);
        earth.rotation.y = params.elapsed * 0.04;
      }
      const moon = this.planetLods.get('moon');
      if (moon) {
        moon.visible = true;
        moon.position.set(params.playerX - 380, params.playerY + 510, params.playerZ - 1220);
        moon.rotation.y = params.elapsed * 0.03;
      }
      const saturn = this.planetLods.get('saturn');
      if (saturn) {
        saturn.visible = true;
        saturn.position.set(params.playerX + 1250, params.playerY + 580, params.playerZ - 2100);
        saturn.rotation.y = params.elapsed * 0.03;
      }
      const sun = this.planetLods.get('sun');
      if (sun) {
        sun.visible = true;
        sun.position.set(params.playerX + 1850, params.playerY + 950, params.playerZ + 1200);
      }
      const deep = this.planetLods.get('deep_space');
      if (deep) deep.visible = false;
    }
  }

  public updateLightSpeedFx(params: {
    active: boolean;
    stage: LightSpeedStage;
    stageProgress: number;
    vehicle: VehicleDynamicState;
    dt: number;
    elapsed: number;
    reduceEffects: boolean;
    speedKms?: number;
  }): void {
    const speedKms = Math.max(0, params.speedKms ?? params.vehicle.speedMs / 1000);
    // Keep FX rig visible while Light Speed is active, scaling intensity cleanly with manual throttle/speed
    this.fxRig.visible = params.active && params.stage !== 'idle';
    if (!this.fxRig.visible) return;

    this.fxRig.position.set(params.vehicle.x, params.vehicle.y, params.vehicle.z);
    this.fxRig.rotation.set(0, params.vehicle.heading, 0);

    const p = params.stageProgress;
    const isCharging = params.stage === 'charging';
    const isTransforming = params.stage === 'transforming';
    const isMax = params.stage === 'max_speed';
    const warpNorm = Math.min(1, speedKms / 300_000);
    const motionFactor = Math.min(1, speedKms / 1_500);

    // Stage 1+: Energy Charging Rings & Front Focal Core
    for (let i = 0; i < this.chargeRings.length; i++) {
      const ring = this.chargeRings[i];
      ring.visible = !params.reduceEffects || i === 0;
      const speedMul = (i % 2 === 0 ? 1 : -1) * (1.2 + i * 0.9 + warpNorm * 4.5);
      ring.rotation.x = params.elapsed * speedMul + i;
      ring.rotation.y = params.elapsed * (speedMul * 0.7);
      const scale = isCharging ? 0.65 + p * 0.6 : isTransforming ? 1.25 - p * 0.25 : 0.95;
      ring.scale.setScalar(scale);
      (ring.material as THREE.MeshBasicMaterial).opacity =
        (isMax ? 0.28 : 0.72) * (0.25 + 0.75 * motionFactor);
    }

    const corePulse = 0.75 + Math.sin(params.elapsed * 18) * 0.25;
    this.frontCoreGlow.scale.setScalar((isCharging ? 0.5 + p * 1.1 : 1.15 + warpNorm * 0.55) * corePulse);
    (this.frontCoreGlow.material as THREE.MeshBasicMaterial).opacity = params.reduceEffects
      ? 0.45
      : 0.35 + 0.57 * Math.max(p, warpNorm);

    this.warpBubble.visible = !params.reduceEffects && (isCharging || isTransforming) && motionFactor > 0.1;
    this.warpBubble.rotation.y = params.elapsed * 1.8;
    this.warpBubble.scale.setScalar(isCharging ? 0.85 + p * 0.45 : 1.3 + Math.sin(params.elapsed * 12) * 0.08);

    // Stage 2+: Cyan Energy Sheath
    this.energyShell.visible = (isTransforming || isMax) && motionFactor > 0.08;
    if (this.energyShell.visible) {
      (this.energyShell.material as THREE.MeshBasicMaterial).opacity =
        (params.reduceEffects
          ? 0.18
          : isTransforming
            ? 0.15 + p * 0.25
            : 0.28 + Math.sin(params.elapsed * 14) * 0.06) *
        Math.max(0.25, warpNorm);
    }

    // Stage 3: Light Tunnel Shader (scales down cleanly when parked/coasting!)
    this.lightTunnel.visible = (isMax || (isTransforming && p > 0.35)) && speedKms > 800;
    this.lightTunnelUniforms.uTime.value = params.elapsed * (1 + warpNorm * 2.8);
    this.lightTunnelUniforms.uIntensity.value =
      (params.reduceEffects ? 0.38 : isMax ? 1.0 : Math.max(0, (p - 0.35) / 0.65) * 0.75) *
      Math.min(1, speedKms / 18_000);

    // Star Streaks along tunnel
    const streakActive = (isTransforming || isMax) && speedKms > 500;
    this.starStreaks.visible = streakActive;
    if (streakActive) {
      const n = this.starStreaks.count;
      const mult = (isMax ? 1.0 : 0.45) * (0.25 + warpNorm * 6.5);
      const streakStretch = (isMax ? 1.4 : 0.7) * (0.35 + warpNorm * 3.2);
      for (let i = 0; i < n; i++) {
        const s = this.streakData[i];
        s.zOff += s.speed * mult * params.dt;
        if (s.zOff > 38) s.zOff = -140 + ((s.zOff - 38) % 140);
        const sx = Math.cos(s.angle) * s.radius;
        const sy = 0.85 + Math.sin(s.angle) * s.radius;
        _tmpPos.set(sx, sy, s.zOff);
        _tmpEuler.set(0, 0, 0);
        _tmpQuat.setFromEuler(_tmpEuler);
        _tmpScale.set(1, 1, s.len * streakStretch);
        _tmpMat.compose(_tmpPos, _tmpQuat, _tmpScale);
        this.starStreaks.setMatrixAt(i, _tmpMat);
      }
      this.starStreaks.instanceMatrix.needsUpdate = true;
    }
  }

  public dispose(): void {
    this.unloadSpaceScene();
    for (const d of this.fxDisposables) {
      d.dispose();
    }
    this.fxDisposables.length = 0;
  }
}
