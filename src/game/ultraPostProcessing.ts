import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

const UltraCinematicShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uTime: { value: 0 },
    uSpeedNorm: { value: 0 },
    uQualityScale: { value: 1.0 },
    uSunUv: { value: new THREE.Vector2(0.5, 0.72) },
    uSunVisible: { value: 1.0 },
    uUnderwater: { value: 0.0 },
    uPassingShock: { value: 0.0 },
    uResolution: { value: new THREE.Vector2(1280, 720) },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uSpeedNorm;
    uniform float uQualityScale;
    uniform vec2 uSunUv;
    uniform float uSunVisible;
    uniform float uUnderwater;
    uniform float uPassingShock;
    uniform vec2 uResolution;
    varying vec2 vUv;

    void main() {
      vec2 uv = vUv;
      if (uUnderwater > 0.01) {
        uv.x += sin(uv.y * 28.0 + uTime * 3.8) * 0.004 * uUnderwater;
        uv.y += cos(uv.x * 22.0 + uTime * 3.1) * 0.003 * uUnderwater;
      }

      vec2 centerVec = uv - vec2(0.5);
      float edgeDist = length(centerVec);

      if (uPassingShock > 0.01) {
        float wave = sin(edgeDist * 34.0 - uTime * 28.0) * 0.004 * uPassingShock * smoothstep(0.05, 0.45, edgeDist);
        uv += normalize(centerVec + vec2(0.0001)) * wave;
      }

      // 1. Subtle Chromatic Aberration at speed
      float caAmt = (edgeDist * edgeDist) * (0.0007 + uSpeedNorm * 0.0024 + uPassingShock * 0.0035) * uQualityScale;
      vec2 caDir = edgeDist > 0.001 ? normalize(centerVec) * caAmt : vec2(0.0);

      vec3 baseCol;
      baseCol.r = texture2D(tDiffuse, clamp(uv + caDir, 0.001, 0.999)).r;
      baseCol.g = texture2D(tDiffuse, clamp(uv, 0.001, 0.999)).g;
      baseCol.b = texture2D(tDiffuse, clamp(uv - caDir, 0.001, 0.999)).b;

      // 2. Clean Speed Radial Motion Blur
      float blurStrength = (uSpeedNorm * 0.014 + uPassingShock * 0.012) * uQualityScale;
      if (blurStrength > 0.0008) {
        vec3 accum = baseCol;
        vec2 stepVec = centerVec * blurStrength;
        accum += texture2D(tDiffuse, clamp(uv - stepVec * 0.4, 0.001, 0.999)).rgb;
        accum += texture2D(tDiffuse, clamp(uv - stepVec * 0.85, 0.001, 0.999)).rgb;
        baseCol = accum / 3.0;
      }

      // 3. Gentle Sun Shafts (high luminance threshold prevents haze)
      if (uSunVisible > 0.05) {
        vec2 rayDelta = (uv - uSunUv) * (0.48 / 5.0);
        vec2 rayUv = uv;
        float decay = 1.0;
        vec3 shafts = vec3(0.0);
        for (int i = 0; i < 5; i++) {
          rayUv -= rayDelta;
          vec3 s = texture2D(tDiffuse, clamp(rayUv, 0.001, 0.999)).rgb;
          float lum = dot(s, vec3(0.299, 0.587, 0.114));
          float bright = max(0.0, lum - 0.88);
          shafts += s * bright * decay;
          decay *= 0.82;
        }
        float sunFalloff = smoothstep(1.1, 0.06, length(uv - uSunUv));
        baseCol += shafts * (0.012 * uSunVisible * sunFalloff * uQualityScale);
      }

      if (uUnderwater > 0.01) {
        baseCol = mix(baseCol, baseCol * vec3(0.45, 0.82, 0.98) + vec3(0.02, 0.10, 0.18), 0.55 * uUnderwater);
      }

      // 4. Crisp contrast & subtle vignette (preserves true color without over-darkening)
      float luma = dot(baseCol, vec3(0.299, 0.587, 0.114));
      vec3 graded = mix(vec3(luma), baseCol, 1.0 + 0.08 * uQualityScale);
      float vig = smoothstep(0.98, 0.42, edgeDist);
      graded *= mix(1.0, 0.88 + 0.12 * vig, 0.45 * uQualityScale);

      gl_FragColor = vec4(max(vec3(0.0), graded), 1.0);
    }
  `,
};

export interface UltraPostConfig {
  enabled: boolean;
  isSoftwareGl: boolean;
  qualityScale: number;
  width: number;
  height: number;
  dpr: number;
}

export class UltraPostProcessing {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;

  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private cinematicPass: ShaderPass | null = null;

  private active = false;
  private width = 1280;
  private height = 720;
  private dpr = 1;
  private qualityScale = 1.0;

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
  }

  public isActive(): boolean {
    return this.active;
  }

  private buildComposer(w: number, h: number, dpr: number, qualityScale: number): void {
    this.dispose();
    const safeW = Math.max(2, Math.floor(w));
    const safeH = Math.max(2, Math.floor(h));

    const rt = new THREE.WebGLRenderTarget(safeW * dpr, safeH * dpr, {
      type: THREE.HalfFloatType,
      samples: 0,
    });
    const composer = new EffectComposer(this.renderer, rt);
    composer.setPixelRatio(dpr);
    composer.setSize(safeW, safeH);

    const renderPass = new RenderPass(this.scene, this.camera);
    composer.addPass(renderPass);

    // Subtle controlled bloom (low strength + high threshold prevents whiteout glare)
    const bloomW = Math.max(2, Math.round(safeW * 0.4));
    const bloomH = Math.max(2, Math.round(safeH * 0.4));
    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(bloomW, bloomH),
      0.068 * qualityScale,
      0.22,
      1.22,
    );
    composer.addPass(bloomPass);

    const cinematicPass = new ShaderPass(UltraCinematicShader);
    cinematicPass.uniforms.uQualityScale.value = qualityScale;
    cinematicPass.uniforms.uResolution.value.set(safeW, safeH);
    composer.addPass(cinematicPass);

    const outputPass = new OutputPass();
    composer.addPass(outputPass);

    this.composer = composer;
    this.bloomPass = bloomPass;
    this.cinematicPass = cinematicPass;
  }

  public configure(cfg: UltraPostConfig): void {
    const shouldBeActive = cfg.enabled && !cfg.isSoftwareGl;
    const safeW = Math.max(2, Math.floor(cfg.width));
    const safeH = Math.max(2, Math.floor(cfg.height));

    if (!shouldBeActive) {
      if (this.active) {
        this.dispose();
        this.active = false;
      }
      return;
    }

    if (!this.composer) {
      this.width = safeW;
      this.height = safeH;
      this.dpr = cfg.dpr;
      this.qualityScale = cfg.qualityScale;
      this.buildComposer(safeW, safeH, cfg.dpr, cfg.qualityScale);
      this.active = true;
      return;
    }

    if (safeW !== this.width || safeH !== this.height || Math.abs(cfg.dpr - this.dpr) > 0.02) {
      this.width = safeW;
      this.height = safeH;
      this.dpr = cfg.dpr;
      this.composer.setPixelRatio(cfg.dpr);
      this.composer.setSize(safeW, safeH);
      this.cinematicPass?.uniforms.uResolution.value.set(safeW, safeH);
    }

    if (Math.abs(cfg.qualityScale - this.qualityScale) > 0.01) {
      this.qualityScale = cfg.qualityScale;
      if (this.bloomPass) this.bloomPass.strength = 0.068 * cfg.qualityScale;
      if (this.cinematicPass) this.cinematicPass.uniforms.uQualityScale.value = cfg.qualityScale;
    }

    this.active = true;
  }

  public render(
    elapsed: number,
    speedNorm: number,
    sunUv: THREE.Vector2,
    sunVisible: number,
    underwater: boolean,
    passingShock = 0,
  ): boolean {
    if (!this.active || !this.composer) return false;
    if (this.cinematicPass) {
      this.cinematicPass.uniforms.uTime.value = elapsed;
      this.cinematicPass.uniforms.uSpeedNorm.value = speedNorm;
      this.cinematicPass.uniforms.uSunUv.value.copy(sunUv);
      this.cinematicPass.uniforms.uSunVisible.value = sunVisible;
      this.cinematicPass.uniforms.uUnderwater.value = underwater ? 1.0 : 0.0;
      this.cinematicPass.uniforms.uPassingShock.value = passingShock;
    }
    this.composer.render();
    return true;
  }

  public dispose(): void {
    if (this.bloomPass) {
      this.bloomPass.dispose();
      this.bloomPass = null;
    }
    if (this.composer) {
      this.composer.dispose();
      this.composer = null;
    }
    this.cinematicPass = null;
    this.active = false;
  }
}
