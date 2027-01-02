import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import type { ShaderPreset } from './types';

function shaderPresetToIndex(preset: ShaderPreset | undefined): number {
  switch (preset) {
    case 'natural':
      return 0;
    case 'cinematic':
      return 1;
    case 'vivid':
      return 2;
    case 'cyberpunk':
      return 3;
    case 'noir':
      return 4;
    default:
      return 1;
  }
}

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
    uMotionBlurEnabled: { value: 1.0 },
    uMotionBlurMult: { value: 1.3 },
    uChromaticEnabled: { value: 1.0 },
    uVolumetricEnabled: { value: 1.0 },
    uVolumetricIntensity: { value: 0.75 },
    uVolumetricSamples: { value: 5.0 },
    uFogDiffusion: { value: 0.2 },
    uSsrStrength: { value: 0.0 },
    uSsrQuality: { value: 0.0 },
    uSharpenAmount: { value: 0.35 },
    uTextureSharpMult: { value: 1.0 },
    uShaderPreset: { value: 1.0 },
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
    uniform float uMotionBlurEnabled;
    uniform float uMotionBlurMult;
    uniform float uChromaticEnabled;
    uniform float uVolumetricEnabled;
    uniform float uVolumetricIntensity;
    uniform float uVolumetricSamples;
    uniform float uFogDiffusion;
    uniform float uSsrStrength;
    uniform float uSsrQuality;
    uniform float uSharpenAmount;
    uniform float uTextureSharpMult;
    uniform float uShaderPreset;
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

      // 1. Optional Chromatic Aberration at speed
      vec3 baseCol;
      if (uChromaticEnabled > 0.5) {
        float caAmt = (edgeDist * edgeDist) * (0.0006 + uSpeedNorm * 0.0026 + uPassingShock * 0.0038) * uQualityScale;
        vec2 caDir = edgeDist > 0.001 ? normalize(centerVec) * caAmt : vec2(0.0);
        baseCol.r = texture2D(tDiffuse, clamp(uv + caDir, 0.001, 0.999)).r;
        baseCol.g = texture2D(tDiffuse, clamp(uv, 0.001, 0.999)).g;
        baseCol.b = texture2D(tDiffuse, clamp(uv - caDir, 0.001, 0.999)).b;
      } else {
        baseCol = texture2D(tDiffuse, clamp(uv, 0.001, 0.999)).rgb;
      }

      // 2. Optional Unsharp Mask Sharpening scaled by Advanced Texture Quality
      float effectiveSharpen = uSharpenAmount * uTextureSharpMult;
      if (effectiveSharpen > 0.02) {
        vec2 texel = vec2(1.0) / max(vec2(64.0), uResolution);
        vec3 blur = (
          texture2D(tDiffuse, clamp(uv + vec2(texel.x, 0.0), 0.001, 0.999)).rgb +
          texture2D(tDiffuse, clamp(uv - vec2(texel.x, 0.0), 0.001, 0.999)).rgb +
          texture2D(tDiffuse, clamp(uv + vec2(0.0, texel.y), 0.001, 0.999)).rgb +
          texture2D(tDiffuse, clamp(uv - vec2(0.0, texel.y), 0.001, 0.999)).rgb
        ) * 0.25;
        vec3 sharpDiff = baseCol - blur;
        baseCol = clamp(baseCol + sharpDiff * (effectiveSharpen * 0.9), vec3(0.0), vec3(4.0));
      }

      // 3. Optional Radial Speed Motion Blur (+30% stronger, 5 smooth radial samples)
      if (uMotionBlurEnabled > 0.5) {
        float blurStrength = (uSpeedNorm * 0.015 + uPassingShock * 0.014) * uMotionBlurMult * uQualityScale;
        if (blurStrength > 0.0006) {
          vec3 accum = baseCol * 0.28;
          vec2 stepVec = centerVec * blurStrength;
          accum += texture2D(tDiffuse, clamp(uv - stepVec * 0.25, 0.001, 0.999)).rgb * 0.22;
          accum += texture2D(tDiffuse, clamp(uv - stepVec * 0.50, 0.001, 0.999)).rgb * 0.19;
          accum += texture2D(tDiffuse, clamp(uv - stepVec * 0.78, 0.001, 0.999)).rgb * 0.17;
          accum += texture2D(tDiffuse, clamp(uv - stepVec * 1.05, 0.001, 0.999)).rgb * 0.14;
          baseCol = accum;
        }
      }

      // 4. Screen Space Reflections (SSR) — Fresnel road/wet surface & nearby reflection sheen
      if (uSsrStrength > 0.01 && uv.y < 0.56) {
        float roadMask = smoothstep(0.56, 0.18, uv.y) * smoothstep(0.02, 0.26, abs(uv.x - 0.5) < 0.42 ? 1.0 : 0.4);
        float centerRoadBoost = smoothstep(0.52, 0.06, abs(uv.x - 0.5));
        float surfaceLuma = dot(baseCol, vec3(0.299, 0.587, 0.114));
        float darkAsphaltGate = smoothstep(0.55, 0.08, surfaceLuma);
        float ripple = sin(uv.y * 160.0 + uTime * (1.8 + uSpeedNorm * 5.0)) * 0.0022 * (0.4 + centerRoadBoost * 0.6);
        vec2 reflUv = vec2(clamp(uv.x + ripple, 0.002, 0.998), clamp(1.02 - uv.y * 1.02, 0.002, 0.998));
        vec3 reflCol = texture2D(tDiffuse, reflUv).rgb;
        if (uSsrQuality >= 2.0) {
          float spread = 0.004 * (1.0 + uSsrQuality * 0.35);
          reflCol = (
            reflCol * 0.5 +
            texture2D(tDiffuse, clamp(reflUv + vec2(0.0, spread), 0.002, 0.998)).rgb * 0.25 +
            texture2D(tDiffuse, clamp(reflUv - vec2(0.0, spread), 0.002, 0.998)).rgb * 0.25
          );
        }
        float fresnel = pow(max(0.0, 1.0 - uv.y / 0.56), 1.65);
        float blendAmt = uSsrStrength * roadMask * darkAsphaltGate * (0.28 + 0.72 * fresnel) * (0.6 + 0.4 * centerRoadBoost);
        baseCol = mix(baseCol, max(baseCol, reflCol * 0.95 + vec3(0.01, 0.02, 0.04)), clamp(blendAmt, 0.0, 0.42));
      }

      // 5. Volumetric Lighting & Atmospheric Light Diffusion
      if (uVolumetricEnabled > 0.5 && uVolumetricIntensity > 0.01) {
        if (uSunVisible > 0.12) {
          int taps = int(clamp(uVolumetricSamples, 3.0, 10.0));
          float rayLen = 0.52 / max(3.0, uVolumetricSamples);
          vec2 rayDelta = (uv - uSunUv) * rayLen;
          vec2 rayUv = uv;
          float decay = 1.0;
          vec3 shafts = vec3(0.0);
          for (int i = 0; i < 10; i++) {
            if (i >= taps) break;
            rayUv -= rayDelta;
            vec3 s = texture2D(tDiffuse, clamp(rayUv, 0.001, 0.999)).rgb;
            float lum = dot(s, vec3(0.299, 0.587, 0.114));
            float bright = max(0.0, lum - 0.72);
            shafts += s * bright * decay;
            decay *= 0.84;
          }
          float sunFalloff = smoothstep(1.22, 0.05, length(uv - uSunUv));
          baseCol += shafts * (0.03 * uVolumetricIntensity * uSunVisible * sunFalloff * uQualityScale);
        }
        // Soft distance horizon light diffusion
        if (uFogDiffusion > 0.01) {
          float horizonBand = exp(-pow((uv.y - 0.54) * 5.2, 2.0));
          float lumaHaze = dot(baseCol, vec3(0.299, 0.587, 0.114));
          vec3 scatterTint = mix(vec3(0.55, 0.72, 0.92), vec3(1.0, 0.82, 0.62), clamp(uSunVisible, 0.0, 1.0));
          baseCol += scatterTint * (horizonBand * uFogDiffusion * (0.04 + lumaHaze * 0.08));
        }
      }

      if (uUnderwater > 0.01) {
        baseCol = mix(baseCol, baseCol * vec3(0.45, 0.82, 0.98) + vec3(0.02, 0.10, 0.18), 0.55 * uUnderwater);
      }

      // 6. Shader Color Grading Presets
      float luma = dot(baseCol, vec3(0.299, 0.587, 0.114));
      vec3 graded = baseCol;
      if (uShaderPreset < 0.5) {
        // Natural
        graded = mix(vec3(luma), baseCol, 1.04);
      } else if (uShaderPreset < 1.5) {
        // Cinematic (rich shadows, warm highlights, gentle vignette)
        graded = mix(vec3(luma), baseCol, 1.12);
        graded = mix(graded * vec3(0.95, 0.97, 1.04), graded * vec3(1.06, 1.02, 0.96), smoothstep(0.25, 0.78, luma));
        graded = pow(max(graded, vec3(0.0)), vec3(0.98));
      } else if (uShaderPreset < 2.5) {
        // Vivid HDR
        graded = mix(vec3(luma), baseCol, 1.32);
        graded = (graded - 0.5) * 1.08 + 0.5;
      } else if (uShaderPreset < 3.5) {
        // Cyberpunk Neon (cyan shadows + magenta/amber highs)
        graded = mix(vec3(luma), baseCol, 1.24);
        graded = mix(graded * vec3(0.76, 1.05, 1.22), graded * vec3(1.16, 0.92, 1.14), smoothstep(0.22, 0.82, luma));
      } else {
        // Noir Monochrome
        float contrastLuma = clamp((luma - 0.5) * 1.35 + 0.5, 0.0, 1.0);
        graded = vec3(contrastLuma) * vec3(1.02, 0.99, 0.94);
      }

      float vig = smoothstep(0.98, 0.42, edgeDist);
      float vigWeight = uShaderPreset < 0.5 ? 0.16 : uShaderPreset > 3.5 ? 0.55 : 0.34;
      graded *= mix(1.0, 0.86 + 0.14 * vig, vigWeight * uQualityScale);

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
  bloomIntensity?: number;
  shaderPreset?: ShaderPreset;
  volumetricRays?: boolean;
  volumetricIntensity?: number;
  volumetricSamples?: number;
  fogDiffusion?: number;
  ssrStrength?: number;
  ssrQualityLevel?: number;
  chromaticAberration?: boolean;
  sharpeningLevel?: number;
  textureSharpMult?: number;
  motionBlur?: boolean;
  motionBlurMult?: number;
}

function canUseHalfFloatRenderTarget(renderer: THREE.WebGLRenderer): boolean {
  try {
    const gl = renderer.getContext();
    if (!gl) return false;
    // Detect Android WebView / mobile GPUs where HalfFloat FBO rendering often renders black or crashes
    const isAndroid =
      typeof navigator !== 'undefined' && /Android|; wv\)/i.test(navigator.userAgent || '');
    if (isAndroid) {
      return false;
    }
    if (renderer.capabilities.isWebGL2) {
      return Boolean(gl.getExtension('EXT_color_buffer_float'));
    }
    return Boolean(gl.getExtension('EXT_color_buffer_half_float'));
  } catch {
    return false;
  }
}

export class UltraPostProcessing {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;

  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private cinematicPass: ShaderPass | null = null;

  private active = false;
  private disabledByRuntimeError = false;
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
    return this.active && !this.disabledByRuntimeError;
  }

  private applyUniforms(cfg: UltraPostConfig): void {
    const bloomMult = Math.max(0, Math.min(1.5, cfg.bloomIntensity ?? 0.45));
    if (this.bloomPass) {
      this.bloomPass.enabled = bloomMult > 0.02;
      this.bloomPass.strength = 0.16 * bloomMult * cfg.qualityScale;
      this.bloomPass.radius = 0.24;
      this.bloomPass.threshold = bloomMult > 0.9 ? 0.9 : 0.985;
    }
    if (this.cinematicPass) {
      this.cinematicPass.uniforms.uQualityScale.value = cfg.qualityScale;
      this.cinematicPass.uniforms.uMotionBlurEnabled.value = cfg.motionBlur ? 1.0 : 0.0;
      this.cinematicPass.uniforms.uMotionBlurMult.value = Math.max(
        0.5,
        Math.min(2.0, cfg.motionBlurMult ?? 1.3),
      );
      this.cinematicPass.uniforms.uChromaticEnabled.value = cfg.chromaticAberration ? 1.0 : 0.0;
      this.cinematicPass.uniforms.uVolumetricEnabled.value = cfg.volumetricRays === false ? 0.0 : 1.0;
      this.cinematicPass.uniforms.uVolumetricIntensity.value = Math.max(
        0,
        Math.min(2.2, cfg.volumetricIntensity ?? 0.75),
      );
      this.cinematicPass.uniforms.uVolumetricSamples.value = Math.max(
        3,
        Math.min(10, cfg.volumetricSamples ?? 6),
      );
      this.cinematicPass.uniforms.uFogDiffusion.value = Math.max(
        0,
        Math.min(1.5, cfg.fogDiffusion ?? 0.2),
      );
      this.cinematicPass.uniforms.uSsrStrength.value = Math.max(
        0,
        Math.min(0.6, cfg.ssrStrength ?? 0.0),
      );
      this.cinematicPass.uniforms.uSsrQuality.value = Math.max(
        0,
        Math.min(4, cfg.ssrQualityLevel ?? 0),
      );
      this.cinematicPass.uniforms.uSharpenAmount.value = Math.max(
        0,
        Math.min(1.0, cfg.sharpeningLevel ?? 0.35),
      );
      this.cinematicPass.uniforms.uTextureSharpMult.value = Math.max(
        0.5,
        Math.min(1.6, cfg.textureSharpMult ?? 1.0),
      );
      this.cinematicPass.uniforms.uShaderPreset.value = shaderPresetToIndex(cfg.shaderPreset);
    }
  }

  private buildComposer(cfg: UltraPostConfig): boolean {
    this.dispose();
    const safeW = Math.max(2, Math.floor(cfg.width));
    const safeH = Math.max(2, Math.floor(cfg.height));
    const safeDpr = Math.max(0.5, Math.min(2.0, cfg.dpr));
    const rtW = Math.max(2, Math.floor(safeW * safeDpr));
    const rtH = Math.max(2, Math.floor(safeH * safeDpr));

    try {
      const useHalfFloat = canUseHalfFloatRenderTarget(this.renderer);
      const rt = new THREE.WebGLRenderTarget(rtW, rtH, {
        type: useHalfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        samples: 0,
      });

      const composer = new EffectComposer(this.renderer, rt);
      composer.setPixelRatio(safeDpr);
      composer.setSize(safeW, safeH);

      const renderPass = new RenderPass(this.scene, this.camera);
      composer.addPass(renderPass);

      const bloomW = Math.max(2, Math.floor(safeW * 0.25));
      const bloomH = Math.max(2, Math.floor(safeH * 0.25));
      const bloomPass = new UnrealBloomPass(
        new THREE.Vector2(bloomW, bloomH),
        0.1 * cfg.qualityScale,
        0.24,
        0.985,
      );
      composer.addPass(bloomPass);

      const cinematicPass = new ShaderPass(UltraCinematicShader);
      cinematicPass.uniforms.uResolution.value.set(rtW, rtH);
      composer.addPass(cinematicPass);

      const outputPass = new OutputPass();
      composer.addPass(outputPass);

      this.composer = composer;
      this.bloomPass = bloomPass;
      this.cinematicPass = cinematicPass;
      this.width = safeW;
      this.height = safeH;
      this.dpr = safeDpr;
      this.qualityScale = cfg.qualityScale;
      this.applyUniforms(cfg);
      this.disabledByRuntimeError = false;
      this.active = true;
      return true;
    } catch (err) {
      console.warn('Ultra post-processing unavailable on this GPU; using standard renderer.', err);
      this.dispose();
      this.disabledByRuntimeError = true;
      this.active = false;
      return false;
    }
  }

  public configure(cfg: UltraPostConfig): void {
    const shouldBeActive = cfg.enabled && !cfg.isSoftwareGl;
    const safeW = Math.max(2, Math.floor(cfg.width));
    const safeH = Math.max(2, Math.floor(cfg.height));
    const safeDpr = Math.max(0.5, Math.min(2.0, cfg.dpr));

    if (!shouldBeActive) {
      this.disabledByRuntimeError = false;
      if (this.active) {
        this.dispose();
        this.active = false;
      }
      return;
    }

    if (this.disabledByRuntimeError) {
      return;
    }

    if (!this.composer) {
      this.buildComposer({ ...cfg, width: safeW, height: safeH, dpr: safeDpr });
      return;
    }

    if (safeW !== this.width || safeH !== this.height || Math.abs(safeDpr - this.dpr) > 0.02) {
      this.width = safeW;
      this.height = safeH;
      this.dpr = safeDpr;
      try {
        this.composer.setPixelRatio(safeDpr);
        this.composer.setSize(safeW, safeH);
        this.bloomPass?.resolution.set(
          Math.max(2, Math.floor(safeW * 0.25)),
          Math.max(2, Math.floor(safeH * 0.25)),
        );
        this.cinematicPass?.uniforms.uResolution.value.set(
          Math.max(2, Math.floor(safeW * safeDpr)),
          Math.max(2, Math.floor(safeH * safeDpr)),
        );
      } catch {
        this.disabledByRuntimeError = true;
        this.dispose();
        return;
      }
    }

    this.qualityScale = cfg.qualityScale;
    this.applyUniforms(cfg);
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
    if (!this.isActive() || !this.composer) return false;
    try {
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
    } catch (err) {
      console.warn('Ultra post-processing render error; falling back cleanly.', err);
      this.disabledByRuntimeError = true;
      this.dispose();
      this.renderer.render(this.scene, this.camera);
      return false;
    }
  }

  public dispose(): void {
    if (this.bloomPass) {
      try {
        this.bloomPass.dispose();
      } catch {
        // ignore
      }
      this.bloomPass = null;
    }
    if (this.composer) {
      try {
        this.composer.dispose();
      } catch {
        // ignore
      }
      this.composer = null;
    }
    this.cinematicPass = null;
    this.active = false;
  }
}
