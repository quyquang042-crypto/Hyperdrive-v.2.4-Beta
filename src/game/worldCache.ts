export interface CellOffset {
  dx: number;
  dz: number;
  ring: number;
}

/**
 * Deterministic bounded LRU cache using Map insertion-order promotion.
 * Enables O(1) chunk reuse during high-speed world streaming without GC churn.
 */
export class BoundedLruCache<T> {
  private map = new Map<string, T>();
  private readonly maxEntries: number;
  public hits = 0;
  public misses = 0;

  constructor(maxEntries: number) {
    this.maxEntries = Math.max(8, maxEntries);
  }

  public get size(): number {
    return this.map.size;
  }

  public get(key: string): T | undefined {
    const val = this.map.get(key);
    if (val === undefined) {
      this.misses++;
      return undefined;
    }
    this.hits++;
    this.map.delete(key);
    this.map.set(key, val);
    return val;
  }

  public peek(key: string): T | undefined {
    return this.map.get(key);
  }

  public set(key: string, value: T): void {
    if (this.map.has(key)) {
      this.map.delete(key);
    } else if (this.map.size >= this.maxEntries) {
      const oldestKey = this.map.keys().next().value;
      if (oldestKey !== undefined) {
        this.map.delete(oldestKey);
      }
    }
    this.map.set(key, value);
  }

  public clear(): void {
    this.map.clear();
    this.hits = 0;
    this.misses = 0;
  }
}

/**
 * Sorts cell offsets in-place (into `out`) prioritizing:
 * 1) Inner rings (ring <= 1) immediately around the vehicle,
 * 2) Cells directly ahead of the horizontal velocity vector `(vx, vz)`,
 * 3) Remaining outer cells by radial distance.
 */
export function sortCellOffsetsByVelocity(
  offsets: readonly CellOffset[],
  vx: number,
  vz: number,
  out: CellOffset[],
): CellOffset[] {
  if (out.length !== offsets.length) {
    out.length = 0;
    for (let i = 0; i < offsets.length; i++) {
      out.push(offsets[i]);
    }
  } else {
    for (let i = 0; i < offsets.length; i++) {
      out[i] = offsets[i];
    }
  }

  const speedSq = vx * vx + vz * vz;
  if (speedSq < 25) {
    out.sort(
      (a, b) =>
        a.ring - b.ring ||
        Math.abs(a.dx) + Math.abs(a.dz) - (Math.abs(b.dx) + Math.abs(b.dz)),
    );
    return out;
  }

  const invSpeed = 1 / Math.sqrt(speedSq);
  const dirX = vx * invSpeed;
  const dirZ = vz * invSpeed;

  out.sort((a, b) => {
    const aNear = a.ring <= 1 ? 0 : 1;
    const bNear = b.ring <= 1 ? 0 : 1;
    if (aNear !== bNear) return aNear - bNear;
    if (aNear === 0) {
      return a.ring - b.ring || Math.abs(a.dx) + Math.abs(a.dz) - (Math.abs(b.dx) + Math.abs(b.dz));
    }
    const aDot = a.dx * dirX + a.dz * dirZ;
    const bDot = b.dx * dirX + b.dz * dirZ;
    // Lower score = higher priority; forward cells get strong negative bias
    const aScore = a.ring * 1.15 - aDot * 0.85;
    const bScore = b.ring * 1.15 - bDot * 0.85;
    return aScore - bScore;
  });

  return out;
}
