export const MIN_NITRO_LEVEL = 1;
export const MAX_NITRO_LEVEL = 10;

export interface NitroLevelStats {
  level: number;
  maxEnergy: number; // 1000..10000
  durationSec: number; // 10..100
  drainPctPerSec: number; // 100 / durationSec (since state.nitroEnergy is 0..100)
  drainRawPerSec: number; // 100 raw energy per second
  speedBoostPct: number; // 25..100
  hpBoostPct: number; // 25..100
  speedMultiplier: number; // 1.25..2.0
  hpMultiplier: number; // 1.25..2.0
  nextUpgradeCostGold: number | null; // null at max level
}

export function clampNitroLevel(level: number | undefined | null): number {
  if (!Number.isFinite(level)) return MIN_NITRO_LEVEL;
  return Math.max(MIN_NITRO_LEVEL, Math.min(MAX_NITRO_LEVEL, Math.floor(level as number)));
}

/** Upgrade cost from `currentLevel` to `currentLevel + 1`: Lv1->2 = 10G, doubling each level. */
export function getNitroUpgradeCostGold(currentLevel: number): number | null {
  const lvl = clampNitroLevel(currentLevel);
  if (lvl >= MAX_NITRO_LEVEL) return null;
  return 10 * Math.pow(2, lvl - 1);
}

/** Exact V2.4.5 Beta Nitro specs for levels 1..10. */
export function getNitroLevelStats(currentLevel: number): NitroLevelStats {
  const level = clampNitroLevel(currentLevel);
  const progress = (level - 1) / (MAX_NITRO_LEVEL - 1); // 0..1
  const maxEnergy = level * 1000;
  const durationSec = level * 10;
  const boostPct = Math.round((25 + progress * 75) * 10) / 10;
  const multiplier = 1 + (0.25 + progress * 0.75);

  return {
    level,
    maxEnergy,
    durationSec,
    drainPctPerSec: 100 / durationSec,
    drainRawPerSec: 100,
    speedBoostPct: boostPct,
    hpBoostPct: boostPct,
    speedMultiplier: multiplier,
    hpMultiplier: multiplier,
    nextUpgradeCostGold: getNitroUpgradeCostGold(level),
  };
}
