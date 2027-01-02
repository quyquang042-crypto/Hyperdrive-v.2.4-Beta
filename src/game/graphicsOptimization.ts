import {
  DynamicShadowQuality,
  LodRenderQuality,
  PerformanceSettings,
  SsrQuality,
  TextureQuality,
  VolumetricLightingQuality,
} from './types';

export const MOTION_BLUR_STRENGTH_MULT = 1.3; // +30% stronger speed motion blur (v2.4.8)

export const PRELOAD_MILESTONES: readonly number[] = [
  5, 10, 15, 20, 25, 30, 35, 40, 45, 50,
  55, 60, 65, 70, 75, 80, 85, 90, 95, 100,
];

export const DEFAULT_PRELOAD_LOOKAHEAD_SEC = 5;
export const DEFAULT_PRELOAD_PCT = 50;

export function snapPreloadMilestone(pct: number): number {
  if (!Number.isFinite(pct)) return DEFAULT_PRELOAD_PCT;
  const clamped = Math.max(5, Math.min(100, pct));
  return Math.round(clamped / 5) * 5;
}

/**
 * Speed-based surrounding preload radius in meters (all directions).
 * 100 km/h @ 100% & 5s => ~139m
 * 500 km/h @ 100% & 5s => ~694m
 * 1,000 km/h @ 100% & 5s => ~1,389m
 */
export function computePreloadRadiusMeters(
  speedKmh: number,
  percentage = 100,
  lookAheadSec = DEFAULT_PRELOAD_LOOKAHEAD_SEC,
): number {
  const safeSpeedMs = Math.max(0, Number.isFinite(speedKmh) ? speedKmh : 0) / 3.6;
  const safeSec = Math.max(1, Math.min(15, Number.isFinite(lookAheadSec) ? lookAheadSec : DEFAULT_PRELOAD_LOOKAHEAD_SEC));
  const safePct = snapPreloadMilestone(percentage);
  const maxRadius = safeSpeedMs * safeSec;
  return Math.round(maxRadius * (safePct / 100));
}

export interface DynamicShadowConfig {
  quality: DynamicShadowQuality;
  enabled: boolean;
  mapSize: number;
  rangeMeters: number;
  farMeters: number;
  bias: number;
  soft: boolean;
}

export function resolveDynamicShadowConfig(
  quality: DynamicShadowQuality | undefined,
  isMobile = false,
): DynamicShadowConfig {
  const q: DynamicShadowQuality = quality ?? 'off';
  switch (q) {
    case 'low':
      return { quality: q, enabled: true, mapSize: 512, rangeMeters: 38, farMeters: 210, bias: -0.0008, soft: false };
    case 'medium':
      return { quality: q, enabled: true, mapSize: 1024, rangeMeters: 56, farMeters: 250, bias: -0.0005, soft: false };
    case 'high':
      return { quality: q, enabled: true, mapSize: 2048, rangeMeters: 85, farMeters: 320, bias: -0.0004, soft: true };
    case 'ultra':
      return { quality: q, enabled: true, mapSize: isMobile ? 2048 : 4096, rangeMeters: 120, farMeters: 420, bias: -0.0003, soft: true };
    case 'off':
    default:
      return { quality: 'off', enabled: false, mapSize: 512, rangeMeters: 38, farMeters: 200, bias: -0.0006, soft: false };
  }
}

export interface SsrConfig {
  quality: SsrQuality;
  strength: number;
  level: number;
  roadSpecularScale: number;
  vehicleEnvScale: number;
}

export function resolveSsrConfig(quality: SsrQuality | undefined): SsrConfig {
  const q: SsrQuality = quality ?? 'off';
  switch (q) {
    case 'low':
      return { quality: q, strength: 0.14, level: 1, roadSpecularScale: 1.15, vehicleEnvScale: 1.08 };
    case 'medium':
      return { quality: q, strength: 0.24, level: 2, roadSpecularScale: 1.35, vehicleEnvScale: 1.2 };
    case 'high':
      return { quality: q, strength: 0.34, level: 3, roadSpecularScale: 1.55, vehicleEnvScale: 1.35 };
    case 'ultra':
      return { quality: q, strength: 0.44, level: 4, roadSpecularScale: 1.8, vehicleEnvScale: 1.55 };
    case 'off':
    default:
      return { quality: 'off', strength: 0, level: 0, roadSpecularScale: 1.0, vehicleEnvScale: 1.0 };
  }
}

export interface VolumetricConfig {
  quality: VolumetricLightingQuality;
  enabled: boolean;
  samples: number;
  intensity: number;
  fogDiffusion: number;
  fogNearScale: number;
  fogFarScale: number;
}

export function resolveVolumetricConfig(
  quality: VolumetricLightingQuality | undefined,
  fogDensity = 0.35,
  volumetricIntensity = 0.75,
): VolumetricConfig {
  const q: VolumetricLightingQuality = quality ?? 'off';
  const safeFog = Math.max(0, Math.min(1, Number.isFinite(fogDensity) ? fogDensity : 0.35));
  const safeInt = Math.max(0, Math.min(1.5, Number.isFinite(volumetricIntensity) ? volumetricIntensity : 0.75));
  const qualityMult =
    q === 'ultra' ? 1.35 : q === 'high' ? 1.12 : q === 'medium' ? 0.85 : q === 'low' ? 0.55 : 0;
  const samples =
    q === 'ultra' ? 10 : q === 'high' ? 8 : q === 'medium' ? 6 : q === 'low' ? 4 : 0;
  return {
    quality: q,
    enabled: q !== 'off',
    samples,
    intensity: Number((safeInt * qualityMult).toFixed(3)),
    fogDiffusion: q === 'off' ? 0 : Number((safeFog * qualityMult * 0.9).toFixed(3)),
    fogNearScale: Number((1.22 - safeFog * 0.65).toFixed(3)),
    fogFarScale: Number((1.3 - safeFog * 0.55).toFixed(3)),
  };
}

export interface TextureQualityConfig {
  quality: TextureQuality;
  anisotropy: number;
  sharpenMult: number;
  mipmapCrisp: boolean;
}

export function resolveTextureQualityConfig(quality: TextureQuality | undefined): TextureQualityConfig {
  const q: TextureQuality = quality ?? 'high';
  switch (q) {
    case 'low':
      return { quality: q, anisotropy: 1, sharpenMult: 0.65, mipmapCrisp: false };
    case 'medium':
      return { quality: q, anisotropy: 4, sharpenMult: 0.95, mipmapCrisp: true };
    case 'ultra':
      return { quality: q, anisotropy: 16, sharpenMult: 1.45, mipmapCrisp: true };
    case 'high':
    default:
      return { quality: 'high', anisotropy: 8, sharpenMult: 1.18, mipmapCrisp: true };
  }
}

export interface LodRenderConfig {
  quality: LodRenderQuality;
  distanceMult: number;
  cellRingScale: number;
  cameraFarMult: number;
  smoothFadeBandM: number;
}

export function resolveLodRenderConfig(quality: LodRenderQuality | undefined): LodRenderConfig {
  const q: LodRenderQuality = quality ?? 'medium';
  switch (q) {
    case 'very_low':
      return { quality: q, distanceMult: 0.58, cellRingScale: 0.55, cameraFarMult: 0.62, smoothFadeBandM: 120 };
    case 'low':
      return { quality: q, distanceMult: 0.78, cellRingScale: 0.75, cameraFarMult: 0.8, smoothFadeBandM: 180 };
    case 'high':
      return { quality: q, distanceMult: 1.24, cellRingScale: 1.2, cameraFarMult: 1.25, smoothFadeBandM: 320 };
    case 'ultra':
      return { quality: q, distanceMult: 1.55, cellRingScale: 1.45, cameraFarMult: 1.55, smoothFadeBandM: 460 };
    case 'medium':
    default:
      return { quality: 'medium', distanceMult: 1.0, cellRingScale: 1.0, cameraFarMult: 1.0, smoothFadeBandM: 240 };
  }
}

/**
 * Returns the maximum visible range in meters matching the user's View Distance + LOD Render Quality settings.
 */
export function getViewDistanceRangeMeters(
  viewDistance: PerformanceSettings['viewDistance'],
  potatoMode = false,
  lodQuality: LodRenderQuality = 'medium',
  fogDensity = 0.35,
): {
  cameraFar: number;
  fogNear: number;
  fogFar: number;
  cellRingScale: number;
} {
  let base: { cameraFar: number; fogNear: number; fogFar: number; cellRingScale: number };
  switch (viewDistance) {
    case 'near':
      base = { cameraFar: 1100, fogNear: 260, fogFar: 980, cellRingScale: 0.6 };
      break;
    case 'medium':
      base = { cameraFar: 2200, fogNear: 520, fogFar: 1950, cellRingScale: 0.85 };
      break;
    case 'far':
      base = { cameraFar: 4200, fogNear: 900, fogFar: 3600, cellRingScale: 1.0 };
      break;
    case 'ultra':
    default:
      base = { cameraFar: 9500, fogNear: 1500, fogFar: 7400, cellRingScale: 1.25 };
      break;
  }
  const lod = resolveLodRenderConfig(lodQuality);
  const safeFog = Math.max(0, Math.min(1, Number.isFinite(fogDensity) ? fogDensity : 0.35));
  const fogNearScale = 1.22 - safeFog * 0.65;
  const fogFarScale = 1.3 - safeFog * 0.55;

  const scaled = {
    cameraFar: Math.max(760, Math.round(base.cameraFar * lod.cameraFarMult)),
    fogNear: Math.max(120, Math.round(base.fogNear * lod.distanceMult * fogNearScale)),
    fogFar: Math.max(580, Math.round(base.fogFar * lod.distanceMult * fogFarScale)),
    cellRingScale: Math.max(0.5, Number((base.cellRingScale * lod.cellRingScale).toFixed(2))),
  };
  if (!potatoMode) return scaled;
  return {
    cameraFar: Math.max(780, Math.round(scaled.cameraFar * 0.62)),
    fogNear: Math.max(140, Math.round(scaled.fogNear * 0.62)),
    fogFar: Math.max(580, Math.round(scaled.fogFar * 0.62)),
    cellRingScale: Math.max(0.5, Number((scaled.cellRingScale * 0.68).toFixed(2))),
  };
}

export interface EffectiveGraphicsConfig {
  potatoMode: boolean;
  preloadEnabled: boolean;
  preloadPct: number;
  preloadLookAheadSec: number;
  maxDpr: number;
  resolutionScale: number;
  shadowsEnabled: boolean;
  bloomEnabled: boolean;
  motionBlurEnabled: boolean;
  motionBlurMult: number;
  particleBudgetScale: number;
  simplifiedLighting: boolean;
  anisotropy: number;
  dynamicShadow: DynamicShadowConfig;
  ssr: SsrConfig;
  volumetric: VolumetricConfig;
  texture: TextureQualityConfig;
  lod: LodRenderConfig;
}

export function resolveEffectiveGraphicsConfig(
  perf: PerformanceSettings,
  isMobile = false,
): EffectiveGraphicsConfig {
  const potatoMode = Boolean(perf.potatoMode);
  const preloadEnabled = Boolean(perf.preloadDistanceEnabled);
  const preloadPct = snapPreloadMilestone(perf.preloadDistancePct ?? DEFAULT_PRELOAD_PCT);
  const preloadLookAheadSec = Math.max(
    1,
    Math.min(15, Number.isFinite(perf.preloadLookAheadSec) ? perf.preloadLookAheadSec! : DEFAULT_PRELOAD_LOOKAHEAD_SEC),
  );

  if (potatoMode) {
    return {
      potatoMode: true,
      preloadEnabled,
      preloadPct,
      preloadLookAheadSec,
      maxDpr: 0.9,
      resolutionScale: Math.min(perf.resolutionScale, 0.7),
      shadowsEnabled: false,
      bloomEnabled: false,
      motionBlurEnabled: false,
      motionBlurMult: MOTION_BLUR_STRENGTH_MULT,
      particleBudgetScale: 0.25,
      simplifiedLighting: true,
      anisotropy: 1,
      dynamicShadow: resolveDynamicShadowConfig('off', isMobile),
      ssr: resolveSsrConfig('off'),
      volumetric: resolveVolumetricConfig('off', 0.2, 0),
      texture: resolveTextureQualityConfig('low'),
      lod: resolveLodRenderConfig('very_low'),
    };
  }

  const isUltra = perf.preset === 'ultra';
  const isSuperOpt = perf.preset === 'super_optimized';
  const effectiveDynShadow: DynamicShadowQuality =
    perf.dynamicShadowQuality ??
    (isUltra ? 'high' : perf.shadowQuality === 'high' ? 'medium' : perf.shadowQuality === 'medium' ? 'low' : perf.shadowQuality === 'low' ? 'low' : 'off');
  const dynamicShadow = resolveDynamicShadowConfig(
    isSuperOpt ? 'off' : effectiveDynShadow,
    isMobile,
  );
  const ssr = resolveSsrConfig(isSuperOpt ? 'off' : perf.ssrQuality ?? (isUltra ? 'high' : 'off'));
  const volumetric = resolveVolumetricConfig(
    isSuperOpt ? 'off' : perf.volumetricLightingQuality ?? (perf.volumetricRays !== false ? (isUltra ? 'high' : 'medium') : 'off'),
    perf.fogDensity ?? 0.35,
    perf.volumetricIntensity ?? 0.75,
  );
  const texture = resolveTextureQualityConfig(
    isSuperOpt ? 'low' : perf.textureQuality ?? (isUltra ? 'ultra' : 'high'),
  );
  const lod = resolveLodRenderConfig(
    isSuperOpt ? 'very_low' : perf.lodRenderQuality ?? (isUltra ? 'ultra' : 'medium'),
  );

  const legacyAniso =
    perf.anisotropicFiltering === 'off'
      ? 1
      : perf.anisotropicFiltering === '4x'
        ? 4
        : perf.anisotropicFiltering === '16x'
          ? 16
          : 8;
  const anisoNum = isSuperOpt ? 1 : Math.max(texture.anisotropy, legacyAniso);

  return {
    potatoMode: false,
    preloadEnabled,
    preloadPct,
    preloadLookAheadSec,
    maxDpr: isUltra ? 2.0 : perf.preset === 'high' ? 1.75 : perf.preset === 'medium' ? 1.5 : 1.15,
    resolutionScale: isUltra ? 1.0 : isSuperOpt ? Math.min(0.8, perf.resolutionScale) : perf.resolutionScale,
    shadowsEnabled: !isSuperOpt && (dynamicShadow.enabled || isUltra || perf.shadowQuality !== 'off'),
    bloomEnabled: !isSuperOpt && (perf.bloomIntensity ?? 0.45) > 0.02,
    motionBlurEnabled: !isSuperOpt && Boolean(perf.motionBlur),
    motionBlurMult: MOTION_BLUR_STRENGTH_MULT,
    particleBudgetScale: isSuperOpt ? 0.35 : perf.effectsQuality === 'low' ? 0.55 : perf.effectsQuality === 'medium' ? 0.85 : 1.0,
    simplifiedLighting: isSuperOpt,
    anisotropy: anisoNum,
    dynamicShadow,
    ssr,
    volumetric,
    texture,
    lod,
  };
}
