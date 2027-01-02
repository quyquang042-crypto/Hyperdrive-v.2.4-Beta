import { PerformanceSettings } from './types';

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

/**
 * Returns the maximum visible range in meters matching the user's View Distance setting.
 */
export function getViewDistanceRangeMeters(
  viewDistance: PerformanceSettings['viewDistance'],
  potatoMode = false,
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
  if (!potatoMode) return base;
  return {
    cameraFar: Math.max(780, Math.round(base.cameraFar * 0.62)),
    fogNear: Math.max(180, Math.round(base.fogNear * 0.62)),
    fogFar: Math.max(660, Math.round(base.fogFar * 0.62)),
    cellRingScale: Math.max(0.5, Number((base.cellRingScale * 0.68).toFixed(2))),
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
  particleBudgetScale: number;
  simplifiedLighting: boolean;
  anisotropy: number;
}

export function resolveEffectiveGraphicsConfig(
  perf: PerformanceSettings,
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
      particleBudgetScale: 0.25,
      simplifiedLighting: true,
      anisotropy: 1,
    };
  }

  const isUltra = perf.preset === 'ultra';
  const isSuperOpt = perf.preset === 'super_optimized';
  const anisoNum =
    isSuperOpt || perf.anisotropicFiltering === 'off'
      ? 1
      : perf.anisotropicFiltering === '4x'
        ? 4
        : perf.anisotropicFiltering === '16x'
          ? 16
          : 8;

  return {
    potatoMode: false,
    preloadEnabled,
    preloadPct,
    preloadLookAheadSec,
    maxDpr: isUltra ? 2.0 : perf.preset === 'high' ? 1.75 : perf.preset === 'medium' ? 1.5 : 1.15,
    resolutionScale: isUltra ? 1.0 : isSuperOpt ? Math.min(0.8, perf.resolutionScale) : perf.resolutionScale,
    shadowsEnabled: !isSuperOpt && (isUltra || perf.shadowQuality !== 'off'),
    bloomEnabled: !isSuperOpt && (perf.bloomIntensity ?? 0.45) > 0.02,
    motionBlurEnabled: !isSuperOpt && Boolean(perf.motionBlur),
    particleBudgetScale: isSuperOpt ? 0.35 : perf.effectsQuality === 'low' ? 0.55 : perf.effectsQuality === 'medium' ? 0.85 : 1.0,
    simplifiedLighting: isSuperOpt,
    anisotropy: anisoNum,
  };
}
