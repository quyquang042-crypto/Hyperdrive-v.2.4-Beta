export interface StopwatchTargetMetrics {
  distanceKmPart: number;
  distanceMPart: number;
  totalMeters: number;
  totalKm: number;
  speedKmh: number;
  speedMs: number;
  estimatedSeconds: number;
  valid: boolean;
}

export interface StopwatchProgress {
  elapsedSeconds: number;
  coveredMeters: number;
  coveredKm: number;
  remainingMeters: number;
  remainingSeconds: number;
  progressPct: number;
  completed: boolean;
}

export function sanitizeNonNegativeNumber(value: number, max: number): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  return Math.min(max, value);
}

/**
 * Computes exact distance and travel time metrics for a fixed distance (km + m)
 * at a constant speed (km/h).
 */
export function computeStopwatchTargetMetrics(
  distanceKmPart: number,
  distanceMPart: number,
  speedKmh: number,
): StopwatchTargetMetrics {
  const safeKm = sanitizeNonNegativeNumber(distanceKmPart, 1_000_000);
  const safeM = sanitizeNonNegativeNumber(distanceMPart, 100_000);
  const safeSpeedKmh = sanitizeNonNegativeNumber(speedKmh, 100_000_000);

  const totalMeters = safeKm * 1000 + safeM;
  const totalKm = totalMeters / 1000;
  const speedMs = safeSpeedKmh / 3.6;
  const valid = totalMeters > 0 && speedMs > 0;
  const estimatedSeconds = valid ? totalMeters / speedMs : 0;

  return {
    distanceKmPart: safeKm,
    distanceMPart: safeM,
    totalMeters,
    totalKm,
    speedKmh: safeSpeedKmh,
    speedMs,
    estimatedSeconds,
    valid,
  };
}

/**
 * Computes live stopwatch distance covered, remaining time, and completion ratio
 * for a given elapsed time (seconds) at target speed (km/h).
 */
export function computeStopwatchProgress(
  targetMeters: number,
  speedKmh: number,
  elapsedSeconds: number,
): StopwatchProgress {
  const safeTargetM = sanitizeNonNegativeNumber(targetMeters, 1_000_000_000);
  const safeSpeedMs = sanitizeNonNegativeNumber(speedKmh, 100_000_000) / 3.6;
  const safeElapsed = sanitizeNonNegativeNumber(elapsedSeconds, 86_400 * 365);

  const rawCoveredMeters = safeSpeedMs * safeElapsed;
  const coveredMeters = safeTargetM > 0 ? Math.min(safeTargetM, rawCoveredMeters) : rawCoveredMeters;
  const totalDurationSeconds = safeTargetM > 0 && safeSpeedMs > 0 ? safeTargetM / safeSpeedMs : 0;
  const remainingMeters = Math.max(0, safeTargetM - coveredMeters);
  const remainingSeconds = Math.max(0, totalDurationSeconds - safeElapsed);
  const progressPct =
    safeTargetM > 0 ? Math.min(100, Math.max(0, (coveredMeters / safeTargetM) * 100)) : 0;
  const completed = safeTargetM > 0 && safeSpeedMs > 0 && rawCoveredMeters >= safeTargetM;

  return {
    elapsedSeconds: safeElapsed,
    coveredMeters,
    coveredKm: coveredMeters / 1000,
    remainingMeters,
    remainingSeconds,
    progressPct,
    completed,
  };
}

export function formatStopwatchDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '00:00.0';
  const totalTenths = Math.round(seconds * 10);
  const tenths = totalTenths % 10;
  const totalWholeSec = Math.floor(totalTenths / 10);
  const s = totalWholeSec % 60;
  const totalMin = Math.floor(totalWholeSec / 60);
  const m = totalMin % 60;
  const h = Math.floor(totalMin / 60);

  const ss = String(s).padStart(2, '0');
  const mm = String(m).padStart(2, '0');
  if (h > 0) {
    return `${h}:${mm}:${ss}.${tenths}`;
  }
  return `${mm}:${ss}.${tenths}`;
}

export function formatStopwatchDistance(meters: number): string {
  if (!Number.isFinite(meters) || meters <= 0) return '0 m';
  if (meters < 1000) {
    return `${Math.round(meters)} m`;
  }
  const km = Math.floor(meters / 1000);
  const remM = Math.round(meters - km * 1000);
  if (remM === 0) return `${km.toLocaleString()} km`;
  if (remM >= 1000) return `${(km + 1).toLocaleString()} km`;
  return `${km.toLocaleString()} km ${remM} m`;
}

export interface TimerAutopilotPlan {
  valid: boolean;
  targetKm: number;
  targetMeters: number;
  targetDurationSec: number;
  requiredSpeedMs: number;
  requiredSpeedKmh: number;
}

export interface TimerAutopilotProgress {
  elapsedSec: number;
  remainingSec: number;
  coveredMeters: number;
  remainingMeters: number;
  progressPct: number;
  completed: boolean;
}

/**
 * Given a fixed distance (km) and fixed time (minutes + seconds), computes exact
 * autopilot cruising speed needed to complete that km within the chosen duration.
 */
export function computeTimerAutopilotPlan(
  targetKm: number,
  minutes: number,
  seconds: number,
): TimerAutopilotPlan {
  const safeKm = sanitizeNonNegativeNumber(targetKm, 100_000);
  const safeMin = sanitizeNonNegativeNumber(minutes, 1440);
  const safeSec = sanitizeNonNegativeNumber(seconds, 3600);
  const targetMeters = safeKm * 1000;
  const targetDurationSec = safeMin * 60 + safeSec;
  const valid = targetMeters > 0 && targetDurationSec > 0;
  const requiredSpeedMs = valid ? targetMeters / targetDurationSec : 0;
  const requiredSpeedKmh = requiredSpeedMs * 3.6;
  return {
    valid,
    targetKm: safeKm,
    targetMeters,
    targetDurationSec,
    requiredSpeedMs,
    requiredSpeedKmh,
  };
}

export function computeTimerAutopilotProgress(
  targetMeters: number,
  targetDurationSec: number,
  coveredMeters: number,
  elapsedSec: number,
): TimerAutopilotProgress {
  const safeTargetM = sanitizeNonNegativeNumber(targetMeters, 100_000_000);
  const safeDuration = sanitizeNonNegativeNumber(targetDurationSec, 86_400);
  const safeCovered = Math.min(safeTargetM, sanitizeNonNegativeNumber(coveredMeters, 100_000_000));
  const safeElapsed = sanitizeNonNegativeNumber(elapsedSec, 86_400);
  const remainingSec = Math.max(0, safeDuration - safeElapsed);
  const remainingMeters = Math.max(0, safeTargetM - safeCovered);
  const distPct = safeTargetM > 0 ? (safeCovered / safeTargetM) * 100 : 0;
  const completed = safeTargetM > 0 && (safeCovered >= safeTargetM - 1 || (safeDuration > 0 && safeElapsed >= safeDuration));
  return {
    elapsedSec: safeElapsed,
    remainingSec: completed ? 0 : remainingSec,
    coveredMeters: completed ? safeTargetM : safeCovered,
    remainingMeters: completed ? 0 : remainingMeters,
    progressPct: completed ? 100 : Math.min(100, Math.max(0, distPct)),
    completed,
  };
}

