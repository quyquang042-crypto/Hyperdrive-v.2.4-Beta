export interface DistanceAchievementTier {
  id: string;
  tierIndex: number;
  name: string;
  minKm: number;
  maxKm: number;
  rangeLabel: string;
  description: string;
  accentHex: string;
  badgeBgHex: string;
}

export const DISTANCE_ACHIEVEMENTS: readonly DistanceAchievementTier[] = [
  {
    id: 'ach_newbie',
    tierIndex: 1,
    name: 'Newbie',
    minKm: 1,
    maxKm: 10,
    rangeLabel: '1 km – 10 km',
    description: 'Khởi động hành trình tốc độ đầu tiên.',
    accentHex: '#38bdf8',
    badgeBgHex: '#0c4a6e',
  },
  {
    id: 'ach_veteran',
    tierIndex: 2,
    name: 'Kỳ cựu',
    minKm: 100,
    maxKm: 500,
    rangeLabel: '100 km – 500 km',
    description: 'Tay lái dày dạn kinh nghiệm trên mọi cung đường.',
    accentHex: '#10b981',
    badgeBgHex: '#064e3b',
  },
  {
    id: 'ach_warrior',
    tierIndex: 3,
    name: 'Chiến binh',
    minKm: 500,
    maxKm: 5000,
    rangeLabel: '500 km – 5,000 km',
    description: 'Bứt tốc không ngừng qua hàng nghìn km đường trường.',
    accentHex: '#f59e0b',
    badgeBgHex: '#78350f',
  },
  {
    id: 'ach_great_warrior',
    tierIndex: 4,
    name: 'Đại chiến binh',
    minKm: 5000,
    maxKm: 10000,
    rangeLabel: '5,000 km – 10,000 km',
    description: 'Chinh phục những giới hạn tốc độ khắc nghiệt nhất.',
    accentHex: '#f97316',
    badgeBgHex: '#7c2d12',
  },
  {
    id: 'ach_transcendent',
    tierIndex: 5,
    name: 'Siêu việt',
    minKm: 10000,
    maxKm: 25000,
    rangeLabel: '10,000 km – 25,000 km',
    description: 'Vượt xa giới hạn thông thường, làm chủ tốc độ siêu thanh.',
    accentHex: '#a855f7',
    badgeBgHex: '#4c1d95',
  },
  {
    id: 'ach_divine',
    tierIndex: 6,
    name: 'Thần Thánh',
    minKm: 25000,
    maxKm: 100000,
    rangeLabel: '25,000 km – 100,000 km',
    description: 'Huyền thoại bất bại của HYPERDRIVE — BEYOND LIMITS.',
    accentHex: '#facc15',
    badgeBgHex: '#713f12',
  },
];

export interface AchievementTierStatus extends DistanceAchievementTier {
  unlocked: boolean;
  isCurrent: boolean;
  progressPct: number;
}

export interface AchievementSummary {
  totalDistanceKm: number;
  unlockedCount: number;
  totalCount: number;
  activeTier: DistanceAchievementTier | null;
  nextTier: DistanceAchievementTier | null;
  progressToNextPct: number;
  tiers: AchievementTierStatus[];
}

export function getAchievementState(totalDistanceKm: number): AchievementSummary {
  const safeKm = Number.isFinite(totalDistanceKm) && totalDistanceKm > 0 ? totalDistanceKm : 0;

  let activeTier: DistanceAchievementTier | null = null;
  let nextTier: DistanceAchievementTier | null = null;

  for (const tier of DISTANCE_ACHIEVEMENTS) {
    if (safeKm >= tier.minKm) {
      activeTier = tier;
    } else if (!nextTier) {
      nextTier = tier;
    }
  }

  let progressToNextPct = 100;
  if (nextTier) {
    const startKm = activeTier ? activeTier.minKm : 0;
    const span = Math.max(1, nextTier.minKm - startKm);
    progressToNextPct = Math.max(0, Math.min(100, ((safeKm - startKm) / span) * 100));
  } else if (activeTier) {
    const span = Math.max(1, activeTier.maxKm - activeTier.minKm);
    progressToNextPct = Math.max(0, Math.min(100, ((safeKm - activeTier.minKm) / span) * 100));
  }

  const tiers: AchievementTierStatus[] = DISTANCE_ACHIEVEMENTS.map((tier) => {
    const unlocked = safeKm >= tier.minKm;
    const isCurrent = activeTier?.id === tier.id;
    let progressPct = 0;
    if (safeKm >= tier.maxKm) {
      progressPct = 100;
    } else if (safeKm >= tier.minKm) {
      const span = Math.max(1, tier.maxKm - tier.minKm);
      progressPct = Math.max(5, Math.min(100, ((safeKm - tier.minKm) / span) * 100));
    } else {
      progressPct = Math.max(0, Math.min(99, (safeKm / Math.max(1, tier.minKm)) * 100));
    }
    return {
      ...tier,
      unlocked,
      isCurrent,
      progressPct: Math.round(progressPct),
    };
  });

  return {
    totalDistanceKm: safeKm,
    unlockedCount: tiers.filter((t) => t.unlocked).length,
    totalCount: tiers.length,
    activeTier,
    nextTier,
    progressToNextPct: Math.round(progressToNextPct),
    tiers,
  };
}

export function detectNewlyUnlockedAchievement(
  prevTotalKm: number,
  nextTotalKm: number,
): DistanceAchievementTier | null {
  const prev = Number.isFinite(prevTotalKm) ? prevTotalKm : 0;
  const next = Number.isFinite(nextTotalKm) ? nextTotalKm : 0;
  if (next <= prev) return null;

  let unlocked: DistanceAchievementTier | null = null;
  for (const tier of DISTANCE_ACHIEVEMENTS) {
    if (prev < tier.minKm && next >= tier.minKm) {
      unlocked = tier;
    }
  }
  return unlocked;
}

export interface MilestoneBadge {
  id: string;
  name: string;
  description: string;
  accentHex: string;
  iconTag: string;
}

export const MILESTONE_BADGES: readonly MilestoneBadge[] = [
  { id: 'badge_first_drive', name: 'First Drive', description: 'Lái xe vượt qua 0.1 km đầu tiên.', accentHex: '#38bdf8', iconTag: 'FD' },
  { id: 'badge_1000_kmh', name: 'First 1,000 km/h', description: 'Đạt tốc độ 1,000 km/h lần đầu.', accentHex: '#f59e0b', iconTag: '1K' },
  { id: 'badge_mach_breaker', name: 'Mach Breaker', description: 'Vượt rào cản âm thanh 1,235 km/h (Sonic Boom).', accentHex: '#00f0ff', iconTag: 'M1' },
  { id: 'badge_drift_master', name: 'Drift Master', description: 'Ghi được chuỗi Drift >= 3,000 điểm.', accentHex: '#f43f5e', iconTag: 'DM' },
  { id: 'badge_hyperline_champion', name: 'Hyperline Champion', description: 'Hoàn thành chế độ Hyperline Rush.', accentHex: '#eab308', iconTag: 'HL' },
  { id: 'badge_pulse_survivor', name: 'Pulse Survivor', description: 'Sống sót qua ít nhất 60s trong Pulse Survival.', accentHex: '#a855f7', iconTag: 'PS' },
  { id: 'badge_rocket_beast', name: 'Rocket Beast', description: 'Vận hành SSC Thrust vượt 1,235 km/h.', accentHex: '#fb923c', iconTag: 'RB' },
  { id: 'badge_speed_force', name: 'Speed Force', description: 'Kích hoạt Speed Force cùng The Flash.', accentHex: '#ef4444', iconTag: 'SF' },
];

export interface MilestoneProgressInput {
  totalDistanceKm: number;
  topSpeedKmh: number;
  bestDriftScore: number;
  hyperlineWon?: boolean;
  pulseBestSec?: number;
  sscRocketMach?: boolean;
  speedForceUsed?: boolean;
}

export function evaluateMilestoneBadges(input: MilestoneProgressInput): Array<MilestoneBadge & { unlocked: boolean }> {
  return MILESTONE_BADGES.map((b) => {
    let unlocked = false;
    switch (b.id) {
      case 'badge_first_drive': unlocked = input.totalDistanceKm >= 0.1; break;
      case 'badge_1000_kmh': unlocked = input.topSpeedKmh >= 1000; break;
      case 'badge_mach_breaker': unlocked = input.topSpeedKmh >= 1235; break;
      case 'badge_drift_master': unlocked = input.bestDriftScore >= 3000; break;
      case 'badge_hyperline_champion': unlocked = Boolean(input.hyperlineWon); break;
      case 'badge_pulse_survivor': unlocked = (input.pulseBestSec ?? 0) >= 60; break;
      case 'badge_rocket_beast': unlocked = Boolean(input.sscRocketMach); break;
      case 'badge_speed_force': unlocked = Boolean(input.speedForceUsed); break;
    }
    return { ...b, unlocked };
  });
}

