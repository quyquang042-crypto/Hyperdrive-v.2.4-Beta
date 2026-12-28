import { GraphicsPreset, PerformanceSettings } from './types';

export interface PerformanceReport {
  fps: number;
  avgFps: number;
  minFps: number;
  frameTimeMs: number;
  physicsMs: number;
  memoryMb: number | null;
  adaptiveScale: number;
  adaptiveEffectsTier: 'low' | 'medium' | 'high';
}

/**
 * In ULTRA Graphics Mode, when Admin Mode is active for hypersonic testing,
 * actual rendering intensity is scaled by 0.85 (-15% dev-balance rule).
 */
export function getUltraQualityFactor(preset: GraphicsPreset, adminEnabled: boolean): number {
  if (preset !== 'ultra') return 1.0;
  return adminEnabled ? 0.85 : 1.0;
}

/** ULTRA increases forward visibility distance by 50%. */
export function getEffectiveViewDistanceMultiplier(preset: GraphicsPreset): number {
  return preset === 'ultra' ? 1.5 : 1.0;
}

export class PerformanceManager {
  private samples: number[] = [];
  private physicsSamples: number[] = [];
  private maxSamples = 45;
  private lastReportTime = 0;
  private currentFps = 60;
  private minFps = 60;
  private avgFps = 60;
  private avgFrameTime = 16.6;
  private avgPhysicsMs = 0.5;
  private memoryMb: number | null = null;
  private adaptiveScale = 1.0;
  private adaptiveEffectsTier: 'low' | 'medium' | 'high' = 'high';
  private lowFpsStreak = 0;

  public recordFrame(
    rawDtSeconds: number,
    settings: PerformanceSettings,
    isSoftwareGl: boolean,
    physicsMs = 0,
  ): void {
    const dtMs = Math.max(1, rawDtSeconds * 1000);
    this.samples.push(dtMs);
    if (this.samples.length > this.maxSamples) {
      this.samples.shift();
    }

    this.physicsSamples.push(physicsMs);
    if (this.physicsSamples.length > this.maxSamples) {
      this.physicsSamples.shift();
    }

    // ULTRA rule: NEVER auto-reduce resolution, effects, or quality regardless of FPS
    if (settings.preset === 'ultra') {
      this.adaptiveScale = settings.resolutionScale;
      this.adaptiveEffectsTier = 'high';
      this.lowFpsStreak = 0;
    } else if (settings.preset === 'super_optimized') {
      this.adaptiveScale = Math.min(settings.resolutionScale, 0.75);
      this.adaptiveEffectsTier = 'low';
      this.lowFpsStreak = 0;
    }

    const now = performance.now();
    if (now - this.lastReportTime < 400) return;
    this.lastReportTime = now;

    let sum = 0;
    let maxMs = 0;
    for (let i = 0; i < this.samples.length; i++) {
      const s = this.samples[i];
      sum += s;
      if (s > maxMs) maxMs = s;
    }

    let physSum = 0;
    for (let i = 0; i < this.physicsSamples.length; i++) {
      physSum += this.physicsSamples[i];
    }

    this.avgFrameTime = sum / this.samples.length;
    this.avgPhysicsMs = physSum / Math.max(1, this.physicsSamples.length);
    this.avgFps = Math.min(120, Math.round(1000 / Math.max(1, this.avgFrameTime)));
    this.currentFps = this.avgFps;
    this.minFps = Math.min(this.minFps, Math.round(1000 / Math.max(1, maxMs)));

    const perfWithMem = performance as unknown as {
      memory?: { usedJSHeapSize?: number };
    };
    if (perfWithMem.memory && typeof perfWithMem.memory.usedJSHeapSize === 'number') {
      this.memoryMb = Math.round(perfWithMem.memory.usedJSHeapSize / (1024 * 1024));
    }

    if (settings.preset === 'ultra') {
      this.adaptiveScale = settings.resolutionScale;
      this.adaptiveEffectsTier = 'high';
      this.lowFpsStreak = 0;
      return;
    }
    if (settings.preset === 'super_optimized') {
      this.adaptiveScale = Math.min(settings.resolutionScale, 0.75);
      this.adaptiveEffectsTier = 'low';
      this.lowFpsStreak = 0;
      return;
    }

    // Keep graphics crisp on real GPUs while rapidly stabilizing FPS on low-end mobile devices
    const mode = settings.dynamicQualityMode ?? 'balanced';
    const minScale = mode === 'performance' ? 0.65 : mode === 'balanced' ? 0.75 : 0.88;
    const stepDownThresholdFps = mode === 'performance' ? 45 : mode === 'balanced' ? 36 : 26;
    const stepUpThresholdFps = mode === 'performance' ? 56 : mode === 'balanced' ? 50 : 42;
    const requiredLowStreak = mode === 'performance' ? 2 : mode === 'balanced' ? 3 : 6;

    if (!isSoftwareGl) {
      if (this.avgFps < stepDownThresholdFps) {
        this.lowFpsStreak++;
        if (this.lowFpsStreak >= requiredLowStreak) {
          this.adaptiveScale = Math.max(minScale, this.adaptiveScale - 0.12);
          this.adaptiveEffectsTier =
            mode === 'performance'
              ? 'low'
              : this.adaptiveEffectsTier === 'high'
                ? 'medium'
                : 'low';
          this.lowFpsStreak = 0;
        }
      } else if (this.avgFps >= stepUpThresholdFps) {
        this.lowFpsStreak = 0;
        this.adaptiveScale = Math.min(settings.resolutionScale, this.adaptiveScale + 0.08);
        this.adaptiveEffectsTier =
          mode === 'performance' && settings.effectsQuality === 'high'
            ? 'medium'
            : settings.effectsQuality;
      }
    } else {
      this.adaptiveScale = mode === 'performance' ? 0.8 : 1.0;
      this.adaptiveEffectsTier = settings.effectsQuality;
    }
  }

  public resetMinFps(): void {
    this.minFps = 60;
  }

  public getReport(): PerformanceReport {
    return {
      fps: this.currentFps,
      avgFps: this.avgFps,
      minFps: this.minFps,
      frameTimeMs: Number(this.avgFrameTime.toFixed(1)),
      physicsMs: Number(this.avgPhysicsMs.toFixed(2)),
      memoryMb: this.memoryMb,
      adaptiveScale: this.adaptiveScale,
      adaptiveEffectsTier: this.adaptiveEffectsTier,
    };
  }
}
