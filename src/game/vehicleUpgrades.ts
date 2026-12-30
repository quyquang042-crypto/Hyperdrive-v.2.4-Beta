import { VehicleStyleId } from './types';
import { clampNitroLevel, getNitroLevelStats, getNitroUpgradeCostGold, MAX_NITRO_LEVEL, MIN_NITRO_LEVEL } from './nitroSystem';

export type VehicleUpgradeStat = 'speed' | 'steering' | 'hp' | 'nitro';

export interface VehicleUpgrades {
  speedLevel: number; // 0..10 (+10% per level, max +100%)
  steeringLevel: number; // 0..10 (+10% per level, max +100%)
  hpLevel: number; // 0..10 (+10% per level, max +100%)
  nitroLevel: number; // 1..10 (existing Nitro system, now per-vehicle)
}

export const MIN_STAT_UPGRADE_LEVEL = 0;
export const MAX_STAT_UPGRADE_LEVEL = 10;

export const DEFAULT_VEHICLE_UPGRADES: VehicleUpgrades = {
  speedLevel: 0,
  steeringLevel: 0,
  hpLevel: 0,
  nitroLevel: MIN_NITRO_LEVEL,
};

export function createDefaultVehicleUpgrades(): VehicleUpgrades {
  return { ...DEFAULT_VEHICLE_UPGRADES };
}

export function normalizeVehicleUpgrades(raw?: Partial<VehicleUpgrades> | null): VehicleUpgrades {
  const clamp0to10 = (v: unknown) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return 0;
    return Math.max(MIN_STAT_UPGRADE_LEVEL, Math.min(MAX_STAT_UPGRADE_LEVEL, Math.floor(n)));
  };
  return {
    speedLevel: clamp0to10(raw?.speedLevel),
    steeringLevel: clamp0to10(raw?.steeringLevel),
    hpLevel: clamp0to10(raw?.hpLevel),
    nitroLevel: clampNitroLevel(raw?.nitroLevel ?? MIN_NITRO_LEVEL),
  };
}

/** Upgrade bonus percentage: +10% per level, capped strictly at +100% (Lv.10). */
export function getStatUpgradeBonusPct(level: number): number {
  const clamped = Math.max(MIN_STAT_UPGRADE_LEVEL, Math.min(MAX_STAT_UPGRADE_LEVEL, Math.floor(Number.isFinite(level) ? level : 0)));
  return clamped * 10;
}

export function getStatUpgradeMultiplier(level: number): number {
  return 1 + getStatUpgradeBonusPct(level) / 100;
}

/** Upgrade cost for speed/steering/hp: Lv0->1 = 10G, doubling each level up to Lv9->10 = 5,120G. */
export function getUpgradeCostGold(upgrades: VehicleUpgrades, stat: VehicleUpgradeStat): number | null {
  if (stat === 'nitro') {
    return getNitroUpgradeCostGold(upgrades.nitroLevel);
  }
  const lvl =
    stat === 'speed'
      ? upgrades.speedLevel
      : stat === 'steering'
        ? upgrades.steeringLevel
        : upgrades.hpLevel;
  if (lvl >= MAX_STAT_UPGRADE_LEVEL) return null;
  return 10 * Math.pow(2, Math.max(0, Math.floor(lvl)));
}

export function getVehicleUpgradeLevel(upgrades: VehicleUpgrades, stat: VehicleUpgradeStat): number {
  switch (stat) {
    case 'speed':
      return upgrades.speedLevel;
    case 'steering':
      return upgrades.steeringLevel;
    case 'hp':
      return upgrades.hpLevel;
    case 'nitro':
      return upgrades.nitroLevel;
  }
}

export function getVehicleUpgradeMaxLevel(stat: VehicleUpgradeStat): number {
  return stat === 'nitro' ? MAX_NITRO_LEVEL : MAX_STAT_UPGRADE_LEVEL;
}

/** Returns a new upgraded copy of ONE vehicle's upgrades without mutating any other vehicle. */
export function applyVehicleStatUpgrade(
  map: Partial<Record<VehicleStyleId, VehicleUpgrades>>,
  vehicleId: VehicleStyleId,
  stat: VehicleUpgradeStat,
): {
  nextMap: Partial<Record<VehicleStyleId, VehicleUpgrades>>;
  nextUpgrades: VehicleUpgrades;
  cost: number | null;
  upgraded: boolean;
} {
  const current = normalizeVehicleUpgrades(map[vehicleId]);
  const cost = getUpgradeCostGold(current, stat);
  if (cost === null) {
    return { nextMap: map, nextUpgrades: current, cost: null, upgraded: false };
  }
  const nextUpgrades: VehicleUpgrades = { ...current };
  if (stat === 'speed') nextUpgrades.speedLevel = Math.min(MAX_STAT_UPGRADE_LEVEL, current.speedLevel + 1);
  else if (stat === 'steering') nextUpgrades.steeringLevel = Math.min(MAX_STAT_UPGRADE_LEVEL, current.steeringLevel + 1);
  else if (stat === 'hp') nextUpgrades.hpLevel = Math.min(MAX_STAT_UPGRADE_LEVEL, current.hpLevel + 1);
  else nextUpgrades.nitroLevel = Math.min(MAX_NITRO_LEVEL, current.nitroLevel + 1);

  return {
    nextMap: {
      ...map,
      [vehicleId]: nextUpgrades,
    },
    nextUpgrades,
    cost,
    upgraded: true,
  };
}

export function getVehicleUpgrades(
  map: Partial<Record<VehicleStyleId, VehicleUpgrades>> | undefined | null,
  vehicleId: VehicleStyleId,
): VehicleUpgrades {
  return normalizeVehicleUpgrades(map?.[vehicleId]);
}

export { getNitroLevelStats };
