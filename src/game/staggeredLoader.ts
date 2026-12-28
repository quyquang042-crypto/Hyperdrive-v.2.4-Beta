export interface IdleDeadlineLike {
  didTimeout: boolean;
  timeRemaining: () => number;
}

export interface StaggeredTask {
  priority: number;
  run: () => void;
}

export interface IdleSchedulerAdapter {
  requestIdle: (cb: (deadline: IdleDeadlineLike) => void, timeoutMs: number) => number;
  cancelIdle: (handle: number) => void;
}

function createDefaultIdleScheduler(): IdleSchedulerAdapter {
  const g = typeof window !== 'undefined' ? window : globalThis;
  const ric = (g as unknown as {
    requestIdleCallback?: (
      cb: (deadline: IdleDeadlineLike) => void,
      opts?: { timeout?: number },
    ) => number;
  }).requestIdleCallback;
  const cic = (g as unknown as { cancelIdleCallback?: (handle: number) => void })
    .cancelIdleCallback;

  if (typeof ric === 'function' && typeof cic === 'function') {
    return {
      requestIdle: (cb, timeoutMs) => ric.call(g, cb, { timeout: timeoutMs }),
      cancelIdle: (handle) => cic.call(g, handle),
    };
  }

  return {
    requestIdle: (cb) =>
      setTimeout(() => {
        const start = performance.now();
        cb({
          didTimeout: false,
          timeRemaining: () => Math.max(0, 8 - (performance.now() - start)),
        });
      }, 16) as unknown as number,
    cancelIdle: (handle) => clearTimeout(handle as unknown as ReturnType<typeof setTimeout>),
  };
}

export interface ScheduleBudgetOptions {
  minBudgetMs?: number;
  idleTimeoutMs?: number;
}

export interface LoadingSpeedProfile {
  speedMs: number;
  batchSize: number;
  mountainBatchSize: number;
  distantBatchSize: number;
  minBudgetMs: number;
  idleTimeoutMs: number;
  syncRingCells: number;
  syncRingMountains: number;
  syncRingDistant: number;
  syncForwardCone: boolean;
  syncDrain: boolean;
  terrainLookaheadM: number;
}

export const MAX_FAST_LOAD_KMH = 2_500_000;
export const MAX_FAST_LOAD_MS = MAX_FAST_LOAD_KMH / 3.6; // ~694,444.44 m/s

/**
 * Pure speed-adaptive loading profile:
 * Clamped to MAX_FAST_LOAD_KMH (2,500,000 km/h) and tuned for smooth non-blocking frames
 * (never drains 81 outer cells synchronously inside a single frame).
 */
export function computeLoadingSpeedProfile(speedMs: number): LoadingSpeedProfile {
  const s = Math.min(MAX_FAST_LOAD_MS, Math.max(0, Number.isFinite(speedMs) ? speedMs : 0));
  if (s >= 400_000) {
    // 1,440,000 km/h up to 2,500,000 km/h max fast-load: fast forward corridor + bounded async outer batches
    return {
      speedMs: s,
      batchSize: 16,
      mountainBatchSize: 14,
      distantBatchSize: 16,
      minBudgetMs: 1.2,
      idleTimeoutMs: 6,
      syncRingCells: 1,
      syncRingMountains: 2,
      syncRingDistant: 3,
      syncForwardCone: true,
      syncDrain: false,
      terrainLookaheadM: 460,
    };
  }
  if (s >= 15_000) {
    // >= 54,000 km/h up to 1,440,000 km/h: forward-corridor synchronous + staggered outer rings (no hitching)
    return {
      speedMs: s,
      batchSize: 12,
      mountainBatchSize: 12,
      distantBatchSize: 14,
      minBudgetMs: 1.2,
      idleTimeoutMs: 6,
      syncRingCells: 1,
      syncRingMountains: 2,
      syncRingDistant: 3,
      syncForwardCone: true,
      syncDrain: false,
      terrainLookaheadM: 380,
    };
  }
  if (s >= 2500) {
    // 9,000 - 54,000 km/h
    return {
      speedMs: s,
      batchSize: 10,
      mountainBatchSize: 10,
      distantBatchSize: 12,
      minBudgetMs: 1.2,
      idleTimeoutMs: 8,
      syncRingCells: 1,
      syncRingMountains: 2,
      syncRingDistant: 3,
      syncForwardCone: true,
      syncDrain: false,
      terrainLookaheadM: 300,
    };
  }
  if (s >= 340) {
    // 1,224 - 9,000 km/h (Mach 1+ supersonic)
    return {
      speedMs: s,
      batchSize: 8,
      mountainBatchSize: 8,
      distantBatchSize: 10,
      minBudgetMs: 1.4,
      idleTimeoutMs: 12,
      syncRingCells: 1,
      syncRingMountains: 2,
      syncRingDistant: 3,
      syncForwardCone: true,
      syncDrain: false,
      terrainLookaheadM: 220,
    };
  }
  if (s >= 90) {
    // 324 - 1,224 km/h (hypercar top speed)
    return {
      speedMs: s,
      batchSize: 4,
      mountainBatchSize: 6,
      distantBatchSize: 8,
      minBudgetMs: 1.8,
      idleTimeoutMs: 20,
      syncRingCells: 1,
      syncRingMountains: 2,
      syncRingDistant: 3,
      syncForwardCone: true,
      syncDrain: false,
      terrainLookaheadM: 120,
    };
  }
  return {
    speedMs: s,
    batchSize: 2,
    mountainBatchSize: 4,
    distantBatchSize: 6,
    minBudgetMs: 3.0,
    idleTimeoutMs: 50,
    syncRingCells: 1,
    syncRingMountains: 2,
    syncRingDistant: 3,
    syncForwardCone: false,
    syncDrain: false,
    terrainLookaheadM: 0,
  };
}

/**
 * Priority Staggered Asset Loader backed by `requestIdleCallback`:
 * - Critical Stage (driving surface meshes + collision geometry) executes synchronously at priority 0.
 * - Non-critical scenic world assets (distant buildings, trees, streetlights, props, mountain LODs)
 *   are queued by distance priority and drained incrementally inside speed-adaptive browser idle budgets.
 */
export class StaggeredAssetLoader {
  private adapter: IdleSchedulerAdapter;
  private queue: StaggeredTask[] = [];
  private activeHandle: number | null = null;
  private generation = 0;
  private onCompleteCb: ((allDone: boolean) => void) | null = null;
  private readonly defaultMinBudgetMs: number;
  private readonly defaultIdleTimeoutMs: number;
  private activeMinBudgetMs: number;
  private activeIdleTimeoutMs: number;

  constructor(
    adapter?: IdleSchedulerAdapter,
    minBudgetMs = 3.0,
    idleTimeoutMs = 50,
  ) {
    this.adapter = adapter ?? createDefaultIdleScheduler();
    this.defaultMinBudgetMs = minBudgetMs;
    this.defaultIdleTimeoutMs = idleTimeoutMs;
    this.activeMinBudgetMs = minBudgetMs;
    this.activeIdleTimeoutMs = idleTimeoutMs;
  }

  public get pendingCount(): number {
    return this.queue.length;
  }

  public get hasActiveSchedule(): boolean {
    return this.activeHandle !== null;
  }

  public get currentMinBudgetMs(): number {
    return this.activeMinBudgetMs;
  }

  public get currentIdleTimeoutMs(): number {
    return this.activeIdleTimeoutMs;
  }

  /**
   * Cancels stale scenic batches, executes the critical driving surface/collision pass
   * immediately, then schedules staggered idle batches for non-critical world geometry.
   */
  public schedule(
    criticalPass: () => void,
    scenicTasks: StaggeredTask[],
    onFlush?: (allDone: boolean) => void,
    syncDrain = false,
    budgetOpts?: ScheduleBudgetOptions,
  ): void {
    this.cancel();
    this.generation++;
    const gen = this.generation;
    this.activeMinBudgetMs = budgetOpts?.minBudgetMs ?? this.defaultMinBudgetMs;
    this.activeIdleTimeoutMs = budgetOpts?.idleTimeoutMs ?? this.defaultIdleTimeoutMs;

    // Stage 0 (Critical): Driving surface meshes & collision geometry MUST be ready immediately.
    criticalPass();

    if (scenicTasks.length === 0) {
      onFlush?.(true);
      return;
    }

    // Sort secondary scenic tasks by ascending priority (closest rings first).
    this.queue = scenicTasks.slice().sort((a, b) => a.priority - b.priority);
    this.onCompleteCb = onFlush ?? null;

    if (syncDrain) {
      this.drainAll();
      return;
    }

    this.scheduleNextBatch(gen);
  }

  private scheduleNextBatch(expectedGen: number): void {
    if (this.activeHandle !== null || this.queue.length === 0) return;

    const minBudget = this.activeMinBudgetMs;
    const timeoutMs = this.activeIdleTimeoutMs;

    this.activeHandle = this.adapter.requestIdle((deadline) => {
      this.activeHandle = null;
      if (expectedGen !== this.generation) return;

      let executed = 0;
      while (this.queue.length > 0) {
        if (executed > 0 && deadline.timeRemaining() <= minBudget) {
          break;
        }
        const task = this.queue.shift()!;
        task.run();
        executed++;
        if (deadline.didTimeout && executed >= 1 && deadline.timeRemaining() <= minBudget) {
          break;
        }
      }

      const allDone = this.queue.length === 0;
      const cb = this.onCompleteCb;
      if (allDone) {
        this.onCompleteCb = null;
      }
      cb?.(allDone);

      if (!allDone && expectedGen === this.generation) {
        this.scheduleNextBatch(expectedGen);
      }
    }, timeoutMs);
  }

  public drainAll(): void {
    if (this.activeHandle !== null) {
      this.adapter.cancelIdle(this.activeHandle);
      this.activeHandle = null;
    }
    while (this.queue.length > 0) {
      const task = this.queue.shift()!;
      task.run();
    }
    const cb = this.onCompleteCb;
    this.onCompleteCb = null;
    cb?.(true);
  }

  public cancel(): void {
    if (this.activeHandle !== null) {
      this.adapter.cancelIdle(this.activeHandle);
      this.activeHandle = null;
    }
    this.queue.length = 0;
    this.onCompleteCb = null;
  }

  public dispose(): void {
    this.generation++;
    this.cancel();
  }
}
