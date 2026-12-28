import { AvatarId, EquippedAccessoryId, ThemeId, VehicleStyleId } from './types';
import { VEHICLES } from './vehiclesData';

export const GOLD_PER_KM = 10;
export const ADMIN_GRANT_GOLD_AMOUNT = 100_000_000;

export type ShopItemCategory =
  | 'accessory'
  | 'theme'
  | 'upgrade'
  | 'wrap'
  | 'rim'
  | 'boost_fx'
  | 'trail'
  | 'special'
  | 'engine_sound'
  | 'horn'
  | 'plate'
  | 'garage_decor';

export interface ShopItem {
  id: string;
  category: ShopItemCategory;
  name: string;
  description: string;
  priceGold: number;
  accessoryId?: EquippedAccessoryId;
  themeId?: ThemeId;
  bonusSpeedKmh?: number;
  bonusHp?: number;
  tierLabel?: string;
  previewHex: string;
  accentHex?: string;
}

export interface ThemeMeta {
  id: ThemeId;
  name: string;
  accentHex: string;
  accentGlowHex: string;
  surfaceBg: string;
  badgeText: string;
}

export interface AvatarMeta {
  id: AvatarId;
  label: string;
  shortTag: string;
  bgHex: string;
  fgHex: string;
}

export const AVATARS: AvatarMeta[] = [
  { id: 'helmet_gold', label: 'Apex Helmet', shortTag: 'AH', bgHex: '#f59e0b', fgHex: '#09090b' },
  { id: 'cyber_visor', label: 'Cyber Visor', shortTag: 'CV', bgHex: '#06b6d4', fgHex: '#04121d' },
  { id: 'drift_skull', label: 'Carbon Drift', shortTag: 'CD', bgHex: '#ef4444', fgHex: '#fff' },
  { id: 'apex_crest', label: 'Track Crest', shortTag: 'TC', bgHex: '#10b981', fgHex: '#052e16' },
  { id: 'neon_bolt', label: 'Volt Runner', shortTag: 'VR', bgHex: '#6366f1', fgHex: '#ffffff' },
  { id: 'carbon_crown', label: 'Gold Crown', shortTag: 'GC', bgHex: '#eab308', fgHex: '#18181b' },
];

export const THEMES: Record<ThemeId, ThemeMeta> = {
  amber_obsidian: {
    id: 'amber_obsidian',
    name: 'Amber Obsidian (Default)',
    accentHex: '#f59e0b',
    accentGlowHex: 'rgba(245, 158, 11, 0.35)',
    surfaceBg: '#09090b',
    badgeText: 'DEFAULT',
  },
  cyber_cyan: {
    id: 'cyber_cyan',
    name: 'Cyber Cyan Protocol',
    accentHex: '#00f0ff',
    accentGlowHex: 'rgba(0, 240, 255, 0.35)',
    surfaceBg: '#040914',
    badgeText: 'CYBER',
  },
  crimson_apex: {
    id: 'crimson_apex',
    name: 'Crimson Apex Carbon',
    accentHex: '#f43f5e',
    accentGlowHex: 'rgba(244, 63, 94, 0.35)',
    surfaceBg: '#11060b',
    badgeText: 'APEX',
  },
  emerald_carbon: {
    id: 'emerald_carbon',
    name: 'Emerald GT Circuit',
    accentHex: '#10b981',
    accentGlowHex: 'rgba(16, 185, 129, 0.35)',
    surfaceBg: '#05110d',
    badgeText: 'GT-R',
  },
  pearl_studio: {
    id: 'pearl_studio',
    name: 'Pearl Studio Motorsport',
    accentHex: '#38bdf8',
    accentGlowHex: 'rgba(56, 189, 248, 0.35)',
    surfaceBg: '#0c1220',
    badgeText: 'STUDIO',
  },
};

export const SHOP_ITEMS: ShopItem[] = [
  // Accessories
  {
    id: 'acc_aero_splitter',
    category: 'accessory',
    accessoryId: 'aero_splitter',
    name: 'Carbon Race Front Splitter',
    description: 'Extends front carbon aero blades + twin dive planes onto your chassis.',
    priceGold: 250,
    previewHex: '#18181b',
  },
  {
    id: 'acc_carbon_hood',
    category: 'accessory',
    accessoryId: 'carbon_hood',
    name: 'Forged Carbon Hood Louvers',
    description: 'Adds aggressive forged-carbon central vents and twin hood strakes.',
    priceGold: 400,
    previewHex: '#27272a',
  },
  {
    id: 'acc_titanium_exhaust',
    category: 'accessory',
    accessoryId: 'titanium_exhaust',
    name: 'Burnt Titanium Quad Exhaust',
    description: 'Upgrades rear exhaust sleeves with heat-treated violet-blue titanium.',
    priceGold: 550,
    previewHex: '#6366f1',
  },
  {
    id: 'acc_ceramic_brakes',
    category: 'accessory',
    accessoryId: 'ceramic_brakes',
    name: 'Carbon-Ceramic Gold Brake Kit',
    description: 'Enlarged slotted ceramic rotors & gold monoblock anodized calipers.',
    priceGold: 750,
    previewHex: '#f59e0b',
  },
  {
    id: 'acc_nitro_purge',
    category: 'accessory',
    accessoryId: 'nitro_purge',
    name: 'Apex Dual-Core Nitro Purge',
    description: 'Adds illuminated cyan/amber rear purge canisters & twin flame booster.',
    priceGold: 1200,
    previewHex: '#00f0ff',
  },
  // UI / Game Themes
  {
    id: 'theme_amber_obsidian',
    category: 'theme',
    themeId: 'amber_obsidian',
    name: 'Amber Obsidian (Default)',
    description: 'Classic high-contrast carbon black & motorsport amber.',
    priceGold: 0,
    previewHex: '#f59e0b',
  },
  {
    id: 'theme_cyber_cyan',
    category: 'theme',
    themeId: 'cyber_cyan',
    name: 'Cyber Cyan Protocol',
    description: 'Neon 14D electric cyan HUD & menu highlights.',
    priceGold: 300,
    previewHex: '#00f0ff',
  },
  {
    id: 'theme_crimson_apex',
    category: 'theme',
    themeId: 'crimson_apex',
    name: 'Crimson Apex Carbon',
    description: 'Aggressive track crimson accents across HUD, title & shop.',
    priceGold: 450,
    previewHex: '#f43f5e',
  },
  {
    id: 'theme_emerald_carbon',
    category: 'theme',
    themeId: 'emerald_carbon',
    name: 'Emerald GT Circuit',
    description: 'Endurance racing emerald glow and forest telemetry styling.',
    priceGold: 500,
    previewHex: '#10b981',
  },
  {
    id: 'theme_pearl_studio',
    category: 'theme',
    themeId: 'pearl_studio',
    name: 'Pearl Studio Motorsport',
    description: 'Cool slate & glacier blue studio racing palette.',
    priceGold: 650,
    previewHex: '#38bdf8',
  },
  // 16 Engine & Performance Upgrades (+km/h & +HP)
  {
    id: 'upg_ecu_stage1',
    category: 'upgrade',
    tierLabel: 'STAGE 1',
    name: 'ECU Remap Stage 1',
    description: 'Tinh chỉnh bản đồ đánh lửa giúp phản hồi ga nhạy hơn (+25 km/h · +90 HP).',
    priceGold: 180,
    bonusSpeedKmh: 25,
    bonusHp: 90,
    previewHex: '#38bdf8',
  },
  {
    id: 'upg_cold_air_intake',
    category: 'upgrade',
    tierLabel: 'STAGE 1',
    name: 'Carbon Cold-Air Intake',
    description: 'Ống hút gió sợi carbon áp suất cao giảm nhiệt khí nạp (+35 km/h · +120 HP).',
    priceGold: 260,
    bonusSpeedKmh: 35,
    bonusHp: 120,
    previewHex: '#0ea5e9',
  },
  {
    id: 'upg_titanium_headers',
    category: 'upgrade',
    tierLabel: 'STAGE 2',
    name: 'Inconel Race Headers',
    description: 'Cổ xả hợp kim chịu nhiệt tối ưu luồng khí thải (+45 km/h · +160 HP).',
    priceGold: 380,
    bonusSpeedKmh: 45,
    bonusHp: 160,
    previewHex: '#f59e0b',
  },
  {
    id: 'upg_twin_scroll_turbo',
    category: 'upgrade',
    tierLabel: 'STAGE 2',
    name: 'Twin-Scroll Ball-Bearing Turbo',
    description: 'Tăng áp bi gốm đôi cho mô-men xoắn tức thì (+65 km/h · +240 HP).',
    priceGold: 540,
    bonusSpeedKmh: 65,
    bonusHp: 240,
    previewHex: '#f97316',
  },
  {
    id: 'upg_forged_internals',
    category: 'upgrade',
    tierLabel: 'STAGE 3',
    name: 'Forged Titanium Crank & Pistons',
    description: 'Tay dên & piston rèn chịu tua máy cực cao (+80 km/h · +320 HP).',
    priceGold: 760,
    bonusSpeedKmh: 80,
    bonusHp: 320,
    previewHex: '#eab308',
  },
  {
    id: 'upg_quad_turbo_array',
    category: 'upgrade',
    tierLabel: 'STAGE 3',
    name: 'Quad-Turbo Hyper Array',
    description: 'Cụm 4 bộ tăng áp tuần tự đẩy dải tốc độ tối đa (+110 km/h · +480 HP).',
    priceGold: 1100,
    bonusSpeedKmh: 110,
    bonusHp: 480,
    previewHex: '#ec4899',
  },
  {
    id: 'upg_cryo_intercooler',
    category: 'upgrade',
    tierLabel: 'PRO',
    name: 'Cryogenic Liquid Intercooler',
    description: 'Làm mát khí nạp âm độ giữ công suất ổn định ở tốc độ cao (+130 km/h · +550 HP).',
    priceGold: 1450,
    bonusSpeedKmh: 130,
    bonusHp: 550,
    previewHex: '#06b6d4',
  },
  {
    id: 'upg_dual_clutch_hyper',
    category: 'upgrade',
    tierLabel: 'PRO',
    name: '7-Speed Carbon Sequential Gearbox',
    description: 'Hộp số tuần tự sang số dưới 12ms không ngắt lực kéo (+150 km/h · +650 HP).',
    priceGold: 1900,
    bonusSpeedKmh: 150,
    bonusHp: 650,
    previewHex: '#8b5cf6',
  },
  {
    id: 'upg_active_ground_effect',
    category: 'upgrade',
    tierLabel: 'PRO',
    name: 'Active Venturi Ground-Effect Floor',
    description: 'Sàn xe khí động học tạo lực ép bám đường siêu ổn định (+175 km/h · +750 HP).',
    priceGold: 2400,
    bonusSpeedKmh: 175,
    bonusHp: 750,
    previewHex: '#10b981',
  },
  {
    id: 'upg_hybrid_kers_core',
    category: 'upgrade',
    tierLabel: 'APEX',
    name: 'Tri-Motor KERS Hybrid Boost',
    description: 'Động cơ điện phụ trợ 3 trục phóng bứt tốc tức thời (+220 km/h · +980 HP).',
    priceGold: 3200,
    bonusSpeedKmh: 220,
    bonusHp: 980,
    previewHex: '#22d3ee',
  },
  {
    id: 'upg_nitromethane_injector',
    category: 'upgrade',
    tierLabel: 'APEX',
    name: 'Direct-Port Nitromethane Rail',
    description: 'Hệ thống phun nhiên liệu áp suất siêu cao xuyên phá Mach 1 (+280 km/h · +1,300 HP).',
    priceGold: 4200,
    bonusSpeedKmh: 280,
    bonusHp: 1300,
    previewHex: '#f43f5e',
  },
  {
    id: 'upg_plasma_ignition',
    category: 'upgrade',
    tierLabel: 'HYPER',
    name: 'Laser Plasma Ignition Coil',
    description: 'Đánh lửa plasma đa điểm đốt cháy triệt để mọi chu kỳ (+360 km/h · +1,800 HP).',
    priceGold: 5600,
    bonusSpeedKmh: 360,
    bonusHp: 1800,
    previewHex: '#a855f7',
  },
  {
    id: 'upg_maglev_bearings',
    category: 'upgrade',
    tierLabel: 'HYPER',
    name: 'Superconducting Maglev Hubs',
    description: 'Ổ trục từ tính triệt tiêu ma sát cơ học ở vận tốc siêu thanh (+450 km/h · +2,400 HP).',
    priceGold: 7500,
    bonusSpeedKmh: 450,
    bonusHp: 2400,
    previewHex: '#3b82f6',
  },
  {
    id: 'upg_ion_afterburner',
    category: 'upgrade',
    tierLabel: 'ULTRA',
    name: 'Dual Ion Afterburner Thruster',
    description: 'Động cơ đẩy ion phụ trợ tạo xung lực liên tục (+600 km/h · +3,500 HP).',
    priceGold: 10500,
    bonusSpeedKmh: 600,
    bonusHp: 3500,
    previewHex: '#00f0ff',
  },
  {
    id: 'upg_quantum_turbine',
    category: 'upgrade',
    tierLabel: 'OMEGA',
    name: 'Quantum Flux Micro-Turbine',
    description: 'Tuabin siêu dẫn thế hệ mới cho công suất bùng nổ (+850 km/h · +5,500 HP).',
    priceGold: 15000,
    bonusSpeedKmh: 850,
    bonusHp: 5500,
    previewHex: '#facc15',
  },
  {
    id: 'upg_singularity_core',
    category: 'upgrade',
    tierLabel: 'SINGULARITY',
    name: 'Hyperdrive Singularity Core',
    description: 'Lõi động lực tối thượng phá vỡ mọi giới hạn vật lý (+1,500 km/h · +10,000 HP).',
    priceGold: 25000,
    bonusSpeedKmh: 1500,
    bonusHp: 10000,
    previewHex: '#fbbf24',
  },
  // Paint & Wraps
  { id: 'wrap_golden_thunder', category: 'wrap', tierLabel: 'LEGENDARY', name: 'GOLDEN THUNDER Wrap', description: 'Lớp sơn vàng kim tia chớp siêu bóng phản xạ cao cấp.', priceGold: 1200, previewHex: '#facc15', accentHex: '#fef08a' },
  { id: 'wrap_void_runner', category: 'wrap', tierLabel: 'EPIC', name: 'VOID RUNNER Wrap', description: 'Màu đen tím hố đen vũ trụ với đường viền neon tím.', priceGold: 950, previewHex: '#3b0764', accentHex: '#a855f7' },
  { id: 'wrap_plasma_chrome', category: 'wrap', tierLabel: 'RARE', name: 'Liquid Plasma Chrome', description: 'Lớp wrap chrome xanh plasma thay đổi ánh sáng theo góc nhìn.', priceGold: 780, previewHex: '#0284c7', accentHex: '#38bdf8' },
  // Rims
  { id: 'rim_golden_turbine', category: 'rim', tierLabel: 'EPIC', name: 'Golden Aero Turbine Rims', description: 'Mâm tuabin mạ vàng tối ưu luồng gió làm mát phanh.', priceGold: 620, previewHex: '#eab308' },
  { id: 'rim_void_forged', category: 'rim', tierLabel: 'RARE', name: 'Void Carbon Forged 10-Spoke', description: 'Mâm carbon rèn siêu nhẹ 10 chấu đen mờ.', priceGold: 540, previewHex: '#18181b' },
  // Boost FX
  { id: 'boost_inferno', category: 'boost_fx', tierLabel: 'LEGENDARY', name: 'INFERNO BOOST', description: 'Hiệu ứng phụt lửa đỏ-cam-vàng bùng cháy dữ dội.', priceGold: 1100, previewHex: '#f97316', accentHex: '#facc15' },
  { id: 'boost_plasma_core', category: 'boost_fx', tierLabel: 'EPIC', name: 'PLASMA CORE Boost', description: 'Lõi tăng tốc plasma xanh trắng siêu thanh.', priceGold: 1400, previewHex: '#00f0ff', accentHex: '#e0f2fe' },
  { id: 'boost_golden_thunder', category: 'boost_fx', tierLabel: 'MYTHIC', name: 'GOLDEN THUNDER Boost', description: 'Sóng sét vàng bùng nổ phía sau ống xả.', priceGold: 2200, previewHex: '#facc15', accentHex: '#fb923c' },
  // Trails
  { id: 'trail_void_runner', category: 'trail', tierLabel: 'EPIC', name: 'VOID RUNNER Trail', description: 'Vệt sáng tím hố đen bám theo bánh xe khi bứt tốc.', priceGold: 850, previewHex: '#a855f7' },
  { id: 'trail_golden_thunder', category: 'trail', tierLabel: 'LEGENDARY', name: 'Golden Lightning Trail', description: 'Vệt tia sét vàng uốn lượn sau xe ở tốc độ cao.', priceGold: 1350, previewHex: '#facc15' },
  // Special Items
  { id: 'spec_plasma_core', category: 'special', tierLabel: 'SPECIAL', name: 'PLASMA CORE', description: 'Lõi năng lượng đặc biệt mở hiệu ứng aura điện quang quanh xe.', priceGold: 3200, previewHex: '#38bdf8' },
  { id: 'spec_mach_crown', category: 'special', tierLabel: 'SPECIAL', name: 'Mach 1 Heritage Crest', description: 'Huy hiệu phá tường âm thanh hiển thị trong gara.', priceGold: 1600, previewHex: '#fbbf24' },
  // Engine Sound Packs
  { id: 'snd_v12_scream', category: 'engine_sound', tierLabel: 'AUDIO', name: 'V12 Atmos Screamer Pack', description: 'Bộ âm động cơ V12 hút khí tự nhiên gào thét 9,500 RPM.', priceGold: 480, previewHex: '#ef4444' },
  { id: 'snd_turbine_jet', category: 'engine_sound', tierLabel: 'AUDIO', name: 'Afterburner Turbine Pack', description: 'Âm thanh rít tuabin phản lực cao tần đầy uy lực.', priceGold: 720, previewHex: '#06b6d4' },
  // Horn Packs
  { id: 'horn_air_raid', category: 'horn', tierLabel: 'AUDIO', name: 'Hyper Air Horn', description: 'Còi hơi áp suất cao vang xa.', priceGold: 220, previewHex: '#f59e0b' },
  { id: 'horn_cyber_pulse', category: 'horn', tierLabel: 'AUDIO', name: 'Cyber Pulse Chirp', description: 'Tiếng còi điện tử tương lai 2 âm sắc.', priceGold: 310, previewHex: '#00f0ff' },
  // License Plates
  { id: 'plate_mrq_vip', category: 'plate', tierLabel: 'PLATE', name: 'MRQ-VIP Gold Plate', description: 'Biển số vàng đặc biệt dành cho tay lái Hyperdrive.', priceGold: 250, previewHex: '#eab308' },
  { id: 'plate_mach1', category: 'plate', tierLabel: 'PLATE', name: 'MACH-01 Titanium Plate', description: 'Biển số titan khắc laser Mach 1.', priceGold: 360, previewHex: '#94a3b8' },
  // Garage Decorations
  { id: 'decor_cyber_arch', category: 'garage_decor', tierLabel: 'DECOR', name: 'Neon Cyber Lighting Arch', description: 'Cổng ánh sáng cyan trang trí sàn xoay Garage.', priceGold: 640, previewHex: '#00f0ff' },
  { id: 'decor_gold_podium', category: 'garage_decor', tierLabel: 'DECOR', name: 'Royal Gold Showcase Ring', description: 'Vòng đèn vàng trưng bày siêu xe chuyên nghiệp.', priceGold: 890, previewHex: '#facc15' },
];

export function computeShopUpgradeBonuses(ownedIds: readonly string[]): {
  bonusSpeedKmh: number;
  bonusHp: number;
} {
  let bonusSpeedKmh = 0;
  let bonusHp = 0;
  if (!Array.isArray(ownedIds) || ownedIds.length === 0) {
    return { bonusSpeedKmh, bonusHp };
  }
  const ownedSet = new Set(ownedIds);
  for (const item of SHOP_ITEMS) {
    if (item.category === 'upgrade' && ownedSet.has(item.id)) {
      bonusSpeedKmh += item.bonusSpeedKmh ?? 0;
      bonusHp += item.bonusHp ?? 0;
    }
  }
  return { bonusSpeedKmh, bonusHp };
}

export function calculateGoldFromDistanceKm(kmDriven: number): number {
  if (!Number.isFinite(kmDriven) || kmDriven <= 0) return 0;
  return Math.floor(kmDriven * GOLD_PER_KM);
}

export function calculateIncrementalGoldEarned(
  prevDistanceKm: number,
  nextDistanceKm: number,
): number {
  const prevGold = calculateGoldFromDistanceKm(prevDistanceKm);
  const nextGold = calculateGoldFromDistanceKm(nextDistanceKm);
  return Math.max(0, nextGold - prevGold);
}

export function applyThemeCssVariables(themeId: ThemeId): void {
  if (typeof document === 'undefined') return;
  const meta = THEMES[themeId] ?? THEMES.amber_obsidian;
  const root = document.documentElement;
  root.style.setProperty('--hd-accent', meta.accentHex);
  root.style.setProperty('--hd-accent-glow', meta.accentGlowHex);
  root.style.setProperty('--hd-surface', meta.surfaceBg);
  root.dataset.hdTheme = meta.id;
}

export type ParsedAdminCommand =
  | { type: 'unlock_14d' }
  | { type: 'unlock_moto' }
  | { type: 'unlock_super_human' }
  | { type: 'unlock_sam_set' }
  | { type: 'stack_hp'; stacks: number }
  | { type: 'unlock_all' }
  | { type: 'grant_gold'; amount: number }
  | { type: 'summon_npc_speed'; speedKmh: number }
  | { type: 'toggle_time_ui' }
  | { type: 'teleport_player'; targetQuery: string }
  | { type: 'gift'; targetQuery: string; vehicleId?: VehicleStyleId; goldAmount?: number }
  | { type: 'lightspeed_cmd'; action: 'unlock' | 'revoke' | 'status'; targetQuery?: string }
  | { type: 'supreme_mode' }
  | { type: 'toggle_god_mode' }
  | { type: 'set_gravity'; factor: number | null }
  | { type: 'set_weather_override'; preset: 'clear' | 'rain' | 'storm' | 'fog' | 'morning' | 'noon' | 'sunset' | 'night' }
  | { type: 'boost_speed'; speedKmh: number }
  | { type: 'teleport_coords'; x: number; z: number }
  | { type: 'clear_traffic' }
  | { type: 'announce'; message: string }
  | { type: 'give_admin'; action: 'grant' | 'revoke'; targetQuery: string }
  | { type: 'unlock_flash' }
  | { type: 'set_gold'; amount: number }
  | { type: 'set_admin_tier'; tier: 'AdminS' | 'AdminSS' | 'AdminSSS'; enabled: boolean }
  | { type: 'toggle_lightspeed'; enabled: boolean }
  | { type: 'set_superhuman'; enabled: boolean }
  | { type: 'flash_speed' }
  | { type: 'reset_world' }
  | { type: 'set_spawn' }
  | { type: 'player_info'; targetQuery: string }
  | { type: 'show_help' }
  | { type: 'show_status' }
  | { type: 'show_history' }
  | { type: 'invalid'; message: string };

export function resolveVehicleIdFromToken(rawToken: string): VehicleStyleId | null {
  const token = rawToken.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!token) return null;
  if (token === '14d' || token === 'x14' || token === 'hyperdriverx14' || token === 'xe14d') {
    return 'hyperdriver_x14';
  }
  if (
    token === 'moto' ||
    token === 'motohyper' ||
    token === 'hyperbike' ||
    token === 'motorcycle' ||
    token === 'bike'
  ) {
    return 'motohyper';
  }
  if (token === 'superhuman' || token === 'human' || token === 'sh') {
    return 'super_human';
  }
  if (token === 'samset' || token === 'lightning' || token === 'thunder' || token === 'set') {
    return 'sam_set';
  }
  if (token === 'flash' || token === 'theflash' || token === 'speedforce' || token === 'barry') {
    return 'the_flash';
  }
  if (
    token === 'sscthrust' ||
    token === 'ssc' ||
    token === 'thrust' ||
    token === 'rocketbeast' ||
    token === 'rocketcar' ||
    token === 'thrustssc'
  ) {
    return 'ssc_thrust';
  }
  if (
    token === 'helicopter' ||
    token === 'heli' ||
    token === 'chopper' ||
    token === 'tructhang' ||
    token.includes('valkyrieh1500') ||
    token.includes('h1500')
  ) {
    return 'helicopter';
  }
  if (
    token === 'nasax43' ||
    token === 'x43' ||
    token === 'x43a' ||
    token === 'nasa' ||
    token === 'aircraft' ||
    token === 'plane' ||
    token === 'jet' ||
    token === 'maybay'
  ) {
    return 'nasa_x43';
  }
  if (token.includes('eracor')) return 'extreme_coupe';
  if (token.includes('ritaro')) return 'track_aero';
  if (token.includes('megame')) return 'experimental_x';
  if (token.includes('aurelia')) return 'european_hypercar';
  if (token.includes('valkor')) return 'luxury_gt';
  if (token.includes('voltura')) return 'electric_hyper';
  for (const id of Object.keys(VEHICLES) as VehicleStyleId[]) {
    if (id.replace(/_/g, '') === token) return id;
  }
  return null;
}

export function parseAdminCommand(rawInput: string): ParsedAdminCommand {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { type: 'invalid', message: 'Empty command.' };
  }
  const normalized = trimmed.toLowerCase().replace(/^\//, '').trim();

  if (
    normalized === '14d' ||
    normalized === 'xe 14d' ||
    normalized === 'unlock 14d' ||
    normalized === 'unlock14d' ||
    normalized === 'x14'
  ) {
    return { type: 'unlock_14d' };
  }

  if (
    normalized === 'moto' ||
    normalized === 'motohyper' ||
    normalized === 'unlock moto' ||
    normalized === 'unlockmoto' ||
    normalized === 'unlock motohyper'
  ) {
    return { type: 'unlock_moto' };
  }

  if (
    normalized === 'superhuman' ||
    normalized === 'super human' ||
    normalized === 'unlock superhuman' ||
    normalized === 'unlocksuperhuman' ||
    normalized === 'unlock super human'
  ) {
    return { type: 'unlock_super_human' };
  }

  if (
    normalized === 'samset' ||
    normalized === 'sam set' ||
    normalized === 'unlock samset' ||
    normalized === 'unlocksamset' ||
    normalized === 'unlock sam set'
  ) {
    return { type: 'unlock_sam_set' };
  }

  if (
    normalized === 'stackhp' ||
    normalized.startsWith('stackhp ') ||
    normalized === 'hp' ||
    normalized.startsWith('hp ')
  ) {
    const parts = normalized.split(/\s+/);
    const num = parts[1] ? Number(parts[1]) : 1;
    const stacks = Number.isFinite(num) && num >= 1 ? Math.min(50, Math.floor(num)) : 1;
    return { type: 'stack_hp', stacks };
  }

  if (
    normalized === 'all' ||
    normalized === 'all7' ||
    normalized === 'all8' ||
    normalized === 'all10' ||
    normalized === 'unlock all' ||
    normalized === 'unlockall' ||
    normalized === 'unlock all 7' ||
    normalized === 'unlock all 8' ||
    normalized === 'unlock all 10'
  ) {
    return { type: 'unlock_all' };
  }

  if (
    normalized === 'gold' ||
    normalized === 'gold100m' ||
    normalized === '+100m' ||
    normalized === '100m' ||
    normalized === '100000000' ||
    normalized === 'grant gold'
  ) {
    return { type: 'grant_gold', amount: ADMIN_GRANT_GOLD_AMOUNT };
  }

  if (normalized === 'time' || normalized === 'timescale' || normalized === 'worldtime') {
    return { type: 'toggle_time_ui' };
  }

  if (normalized.startsWith('summonnpcspeed')) {
    const rest = normalized.slice('summonnpcspeed'.length).trim();
    const num = Number(rest.replace(/[^0-9.]/g, ''));
    if (!Number.isFinite(num) || num <= 0) {
      return {
        type: 'invalid',
        message: 'Cú pháp: /summonNPCspeed <tốc độ km/h> (VD: /summonNPCspeed 5000)',
      };
    }
    return {
      type: 'summon_npc_speed',
      speedKmh: Math.max(10, Math.min(360_000_000, Math.round(num))),
    };
  }

  if (normalized === 'tp' || normalized.startsWith('tp ')) {
    const targetQuery = trimmed.replace(/^\//, '').trim().slice(2).trim();
    if (!targetQuery) {
      return {
        type: 'invalid',
        message: 'Cú pháp: /tp <tên người chơi hoặc ID>',
      };
    }
    return { type: 'teleport_player', targetQuery };
  }

  if (normalized === 'lightspeed on' || normalized === 'ls on') {
    return { type: 'toggle_lightspeed', enabled: true };
  }
  if (normalized === 'lightspeed off' || normalized === 'ls off') {
    return { type: 'toggle_lightspeed', enabled: false };
  }

  if (normalized.startsWith('admin lightspeed') || normalized.startsWith('lightspeed')) {
    const clean = trimmed.replace(/^\//, '').trim();
    const withoutPrefix = clean.toLowerCase().startsWith('admin ')
      ? clean.slice(6).trim()
      : clean;
    const parts = withoutPrefix.split(/\s+/).filter(Boolean);
    const actionToken = (parts[1] ?? '').toLowerCase();
    if (actionToken !== 'unlock' && actionToken !== 'revoke' && actionToken !== 'status') {
      return {
        type: 'invalid',
        message: 'Cú pháp: /admin lightspeed <unlock|revoke|status> [player]',
      };
    }
    const targetQuery = parts.slice(2).join(' ').trim();
    return {
      type: 'lightspeed_cmd',
      action: actionToken,
      targetQuery: targetQuery || undefined,
    };
  }

  if (
    normalized === 'givegold' ||
    normalized.startsWith('givegold ') ||
    normalized === 'giftgold' ||
    normalized.startsWith('giftgold ')
  ) {
    const rawNoSlash = trimmed.replace(/^\//, '').trim();
    const firstSpace = rawNoSlash.search(/\s+/);
    const rawRest = firstSpace >= 0 ? rawNoSlash.slice(firstSpace).trim() : '';
    const tokens = rawRest.split(/\s+/).filter(Boolean);
    if (tokens.length < 2) {
      return {
        type: 'invalid',
        message: 'Cú pháp: /givegold <số vàng> <tên/ID> hoặc /givegold <tên/ID> <số vàng>',
      };
    }
    const firstAmount = Number(tokens[0].replace(/[,._]/g, ''));
    const lastAmount = Number(tokens[tokens.length - 1].replace(/[,._]/g, ''));
    if (Number.isFinite(firstAmount) && firstAmount > 0 && /^\d[\d,._]*$/.test(tokens[0])) {
      const targetQuery = tokens.slice(1).join(' ').trim();
      if (targetQuery) {
        return {
          type: 'gift',
          targetQuery,
          goldAmount: Math.min(1_000_000_000, Math.round(firstAmount)),
        };
      }
    }
    if (
      Number.isFinite(lastAmount) &&
      lastAmount > 0 &&
      /^\d[\d,._]*$/.test(tokens[tokens.length - 1])
    ) {
      const targetQuery = tokens.slice(0, -1).join(' ').trim();
      if (targetQuery) {
        return {
          type: 'gift',
          targetQuery,
          goldAmount: Math.min(1_000_000_000, Math.round(lastAmount)),
        };
      }
    }
    return {
      type: 'invalid',
      message: 'Cú pháp: /givegold <số vàng> <tên người chơi hoặc ID> (VD: /givegold 5000 Player1)',
    };
  }

  if (
    normalized === 'give admin' ||
    normalized.startsWith('give admin ') ||
    normalized === 'giveadmin' ||
    normalized.startsWith('giveadmin ')
  ) {
    const rawNoSlash = trimmed.replace(/^\//, '').trim();
    const match = rawNoSlash.match(/^(?:give\s+admin|giveadmin)(?:\s+([\s\S]+))?$/i);
    const targetQuery = (match?.[1] ?? '').trim();
    if (!targetQuery) {
      return {
        type: 'invalid',
        message: 'Cú pháp: /give admin <tên người chơi> (hoạt động cả online & offline)',
      };
    }
    return { type: 'give_admin', action: 'grant', targetQuery };
  }

  if (
    normalized === 'revoke admin' ||
    normalized.startsWith('revoke admin ') ||
    normalized === 'remove admin' ||
    normalized.startsWith('remove admin ') ||
    normalized === 'unadmin' ||
    normalized.startsWith('unadmin ')
  ) {
    const rawNoSlash = trimmed.replace(/^\//, '').trim();
    const match = rawNoSlash.match(/^(?:revoke\s+admin|remove\s+admin|unadmin)(?:\s+([\s\S]+))?$/i);
    const targetQuery = (match?.[1] ?? '').trim();
    if (!targetQuery) {
      return {
        type: 'invalid',
        message: 'Cú pháp: /revoke admin <tên người chơi>',
      };
    }
    return { type: 'give_admin', action: 'revoke', targetQuery };
  }

  if (normalized === 'give' || normalized.startsWith('give ')) {
    const rawRest = trimmed.replace(/^\//, '').trim().slice(4).trim();
    const tokens = rawRest.split(/\s+/).filter(Boolean);
    if (tokens.length < 2) {
      return {
        type: 'invalid',
        message: 'Cú pháp: /give admin <tên> | /give <tên xe> <tên người chơi> (VD: /give ssc Player1)',
      };
    }
    // Try longest matching vehicle prefix first (up to 3 words, e.g. "HYPERDRIVER X-14" or "NASA X-43")
    for (let len = Math.min(3, tokens.length - 1); len >= 1; len--) {
      const carCandidate = tokens.slice(0, len).join(' ');
      const vehicleMatch = resolveVehicleIdFromToken(carCandidate);
      if (vehicleMatch) {
        const targetQuery = tokens.slice(len).join(' ').trim();
        if (targetQuery) {
          return { type: 'gift', targetQuery, vehicleId: vehicleMatch };
        }
      }
    }
    return {
      type: 'invalid',
      message: 'Không nhận diện được tên xe. VD: /give admin Tên, /give ssc Tên, /givegold 5000 Tên',
    };
  }

  if (normalized.startsWith('gift ')) {
    const parts = trimmed.replace(/^\//, '').trim().split(/\s+/);
    if (parts.length < 3) {
      return { type: 'invalid', message: 'Cú pháp: /give <tên xe> <tên/ID> hoặc /givegold <vàng> <tên/ID>' };
    }
    const targetQuery = parts[1];
    const valuePart = parts.slice(2).join(' ');
    const vehicleMatch = resolveVehicleIdFromToken(valuePart);
    if (vehicleMatch) {
      return { type: 'gift', targetQuery, vehicleId: vehicleMatch };
    }
    const cleanNum = Number(valuePart.replace(/[^0-9]/g, ''));
    if (Number.isFinite(cleanNum) && cleanNum > 0) {
      return { type: 'gift', targetQuery, goldAmount: Math.min(1_000_000_000, cleanNum) };
    }
    return {
      type: 'invalid',
      message: 'Cú pháp: /give <tên xe> <tên/ID> hoặc /givegold <vàng> <tên/ID>.',
    };
  }

  if (normalized === 'supreme' || normalized === 'overlord' || normalized === 'maxadmin') {
    return { type: 'supreme_mode' };
  }

  if (normalized === 'god' || normalized === 'godmode' || normalized === 'batu') {
    return { type: 'toggle_god_mode' };
  }

  if (normalized === 'cleartraffic' || normalized === 'notraffic' || normalized === 'clearnpc') {
    return { type: 'clear_traffic' };
  }

  if (normalized === 'gravity' || normalized.startsWith('gravity ') || normalized.startsWith('grav ')) {
    const parts = normalized.split(/\s+/);
    const arg = (parts[1] ?? '').trim();
    if (!arg || arg === 'reset' || arg === 'normal' || arg === 'default') {
      return { type: 'set_gravity', factor: null };
    }
    const factor = Number(arg);
    if (!Number.isFinite(factor) || factor < 0 || factor > 4) {
      return {
        type: 'invalid',
        message: 'Cú pháp: /gravity <0.02..4 | reset> (VD: /gravity 0.2 hoặc /gravity reset)',
      };
    }
    return { type: 'set_gravity', factor: Math.max(0.02, Math.min(4, factor)) };
  }

  if (normalized.startsWith('weather ') || normalized.startsWith('sky ')) {
    const parts = normalized.split(/\s+/);
    const p = (parts[1] ?? '').trim();
    const valid = ['clear', 'rain', 'storm', 'fog', 'morning', 'noon', 'sunset', 'night'] as const;
    if (!(valid as readonly string[]).includes(p)) {
      return {
        type: 'invalid',
        message: 'Cú pháp: /weather <clear|rain|storm|fog|morning|noon|sunset|night>',
      };
    }
    return {
      type: 'set_weather_override',
      preset: p as 'clear' | 'rain' | 'storm' | 'fog' | 'morning' | 'noon' | 'sunset' | 'night',
    };
  }

  if (normalized.startsWith('boost ') || normalized.startsWith('setspeed ')) {
    const parts = normalized.split(/\s+/);
    const num = Number((parts[1] ?? '').replace(/[^0-9.]/g, ''));
    if (!Number.isFinite(num) || num <= 0) {
      return {
        type: 'invalid',
        message: 'Cú pháp: /boost <tốc độ km/h> (VD: /boost 50000)',
      };
    }
    return { type: 'boost_speed', speedKmh: Math.min(360_000_000, Math.round(num)) };
  }

  if (normalized.startsWith('coords ') || normalized.startsWith('tppos ')) {
    const parts = normalized.split(/\s+/);
    const x = Number(parts[1]);
    const z = Number(parts[2]);
    if (!Number.isFinite(x) || !Number.isFinite(z)) {
      return {
        type: 'invalid',
        message: 'Cú pháp: /coords <x> <z> (VD: /coords 0 -10000)',
      };
    }
    return { type: 'teleport_coords', x, z };
  }

  if (normalized.startsWith('announce ') || normalized.startsWith('broadcast ')) {
    const rawNoSlash = trimmed.replace(/^\//, '').trim();
    const firstSpace = rawNoSlash.search(/\s+/);
    const message = firstSpace >= 0 ? rawNoSlash.slice(firstSpace).trim() : '';
    if (!message) {
      return {
        type: 'invalid',
        message: 'Cú pháp: /announce <nội dung thông báo Admin>',
      };
    }
    return { type: 'announce', message: message.slice(0, 140) };
  }

  if (normalized === 'unlockflash' || normalized === 'unlock flash' || normalized === 'theflash' || normalized === 'flash') {
    return { type: 'unlock_flash' };
  }

  if (normalized === 'flashspeed') {
    return { type: 'flash_speed' };
  }

  if (normalized === 'superhuman on') return { type: 'set_superhuman', enabled: true };
  if (normalized === 'superhuman off') return { type: 'set_superhuman', enabled: false };

  const tierMatch = normalized.match(/^admin(s|ss|sss)\s+(on|off)$/);
  if (tierMatch) {
    const tier = tierMatch[1] === 'sss' ? 'AdminSSS' : tierMatch[1] === 'ss' ? 'AdminSS' : 'AdminS';
    return { type: 'set_admin_tier', tier, enabled: tierMatch[2] === 'on' };
  }

  if (normalized.startsWith('setgold ')) {
    const rawNum = Number(normalized.slice(8).replace(/[^0-9]/g, ''));
    if (Number.isFinite(rawNum) && rawNum >= 0) {
      return { type: 'set_gold', amount: Math.min(1_000_000_000, Math.round(rawNum)) };
    }
    return { type: 'invalid', message: 'Cú pháp: /setgold <số vàng>' };
  }

  if (normalized === 'help' || normalized === 'commands') return { type: 'show_help' };
  if (normalized === 'status' || normalized === 'sys') return { type: 'show_status' };
  if (normalized === 'history') return { type: 'show_history' };
  if (normalized === 'resetworld' || normalized === 'reset') return { type: 'reset_world' };
  if (normalized === 'setspawn') return { type: 'set_spawn' };
  if (normalized.startsWith('playerinfo ')) {
    const targetQuery = trimmed.replace(/^\//, '').trim().slice('playerinfo'.length).trim();
    return { type: 'player_info', targetQuery: targetQuery || 'self' };
  }

  return {
    type: 'invalid',
    message:
      'Lệnh không hợp lệ. Dùng: /help, /unlockflash, /flashspeed, /adminS|SS|SSS on|off, /lightspeed on|off, /setgold, /summonNPCspeed, /supreme, /god, /gravity, /weather, /boost, /give, /tp, /cleartraffic, /resetworld',
  };
}
