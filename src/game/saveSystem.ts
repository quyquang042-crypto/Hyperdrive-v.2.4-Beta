import {
  AvatarId,
  EquippedAccessoryId,
  GameSettings,
  GraphicsPreset,
  HudLayoutConfig,
  MapId,
  MusicStyleId,
  ThemeId,
  TitleBgStyleId,
  VehicleCustomization,
  VehicleStyleId,
} from './types';
import { isVehicleUnlocked, VEHICLES } from './vehiclesData';
import { normalizeVehicleUpgrades, VehicleUpgrades } from './vehicleUpgrades';
import { mergeHudElements } from './hudLayoutEditor';
import { DEFAULT_PRELOAD_LOOKAHEAD_SEC, DEFAULT_PRELOAD_PCT, snapPreloadMilestone } from './graphicsOptimization';

const STORAGE_KEYS = {
  settings: 'hyperdrive_settings_v2',
  customization: 'hyperdrive_custom_v1',
  hyperdriverX14Unlocked: 'hyperdrive_x14_unlocked_v1',
  selectedVehicle: 'hyperdrive_vehicle_v1',
  selectedMap: 'hyperdrive_map_v2',
  bestTopSpeed: 'hyperdrive_best_speed_v1',
  gold: 'hyperdrive_gold_v1',
  totalDistanceKm: 'hyperdrive_total_km_v1',
  unlockedVehicles: 'hyperdrive_unlocked_vehicles_v1',
  ownedShopItems: 'hyperdrive_owned_shop_v1',
  equippedAccessories: 'hyperdrive_equipped_acc_v1',
  activeTheme: 'hyperdrive_theme_v1',
  localProfile: 'hyperdrive_profile_v1',
  playtimeSeconds: 'hyperdrive_playtime_sec_v1',
  offlineSyncPending: 'hyperdrive_offline_sync_v1',
  titleBackground: 'hyperdrive_title_bg_v1',
  nitroLevel: 'hyperdrive_nitro_level_v1',
  vehicleUpgrades: 'hyperdrive_vehicle_upgrades_v1',
};

export const DEFAULT_HUD_LAYOUT: HudLayoutConfig = {
  preset: 'standard',
  scale: 1.0,
  minimapCorner: 'top-left',
  speedoScale: 1.0,
  buttonOffsetY: 0,
  joystickStyle: 'buttons',
  joystickSize: 1.0,
  steeringOffsetX: 0,
  pedalsOffsetX: 0,
  swapSides: false,
};

export const DEFAULT_SETTINGS: GameSettings = {
  performance: {
    preset: 'medium',
    targetFps: 60,
    resolutionScale: 1.0,
    shadowQuality: 'off',
    reflectionQuality: 'medium',
    viewDistance: 'medium',
    effectsQuality: 'medium',
    trafficDensity: 0.5,
    pedestrianDensity: 0.5,
    motionBlur: false,
    dynamicQualityMode: 'balanced',
    spaceGraphicsQuality: 'medium',
    reduceVisualEffects: false,
    bloomIntensity: 0.45,
    shaderPreset: 'cinematic',
    volumetricRays: true,
    chromaticAberration: false,
    sharpeningLevel: 0.35,
    anisotropicFiltering: '8x',
    antiAliasingMode: 'fxaa',
    ambientOcclusion: true,
    roadReflections: 'low',
    skyDetail: 'cinematic',
    preloadDistanceEnabled: false,
    preloadDistancePct: DEFAULT_PRELOAD_PCT,
    preloadLookAheadSec: DEFAULT_PRELOAD_LOOKAHEAD_SEC,
    potatoMode: false,
    dynamicShadowQuality: 'off',
    ssrQuality: 'medium',
    volumetricLightingQuality: 'medium',
    fogDensity: 0.35,
    volumetricIntensity: 0.75,
    textureQuality: 'high',
    lodRenderQuality: 'medium',
  },
  audio: {
    masterVolume: 0.75,
    engineVolume: 0.85,
    musicVolume: 0.55,
    environmentVolume: 0.65,
    effectsVolume: 0.8,
    uiVolume: 0.7,
    musicStyle: 'beyond_limits',
    musicPlaying: true,
    soundEffectsEnabled: true,
    backgroundMusicEnabled: true,
  },
  controls: {
    buttonSize: 1.0,
    buttonOpacity: 0.88,
    steeringSensitivity: 10,
    controlLayout: 'standard',
    hudLayout: { ...DEFAULT_HUD_LAYOUT },
  },
  gameplay: {
    cameraSensitivity: 1.0,
    drivingAssist: true,
    absEnabled: true,
    dynamicDrift: true,
    extremePhysics: true,
    supersonicAirFxEnabled: true,
    collisionEnabled: true,
    speedUnit: 'auto',
    weather: 'clear',
    timeOfDay: 'sunset',
    showPlayerNameTags: true,
    showPlayerAvatars: true,
    cameraEffectsEnabled: true,
  },
};

export function createDefaultCustomization(
  vehicleId: VehicleStyleId,
): VehicleCustomization {
  const spec = VEHICLES[vehicleId];
  const isX14 = vehicleId === 'hyperdriver_x14';
  const isSsc = vehicleId === 'ssc_thrust';
  const isMoto = vehicleId === 'motohyper';
  const isHeli = vehicleId === 'helicopter';
  const isAircraft = vehicleId === 'nasa_x43';
  const isHuman = vehicleId === 'super_human';
  const isLightning = vehicleId === 'sam_set';
  const isFlash = vehicleId === 'the_flash';
  return {
    vehicleId,
    bodyColor: spec.defaultColor,
    secondaryColor: spec.defaultAccent,
    caliperColor: isX14 || isMoto ? '#00f0ff' : isSsc ? '#fbbf24' : isAircraft ? '#0284c7' : isHeli ? '#f59e0b' : isLightning || isFlash ? '#facc15' : '#ef4444',
    rimColor: isX14 ? '#00f0ff' : isSsc ? '#e2e8f0' : isMoto ? '#38bdf8' : isAircraft ? '#e2e8f0' : isHeli ? '#f59e0b' : isLightning || isFlash ? '#fef08a' : '#e4e4e7',
    paintFinish: spec.defaultFinish,
    rimStyle: spec.defaultRim,
    spoilerStyle: spec.defaultSpoiler,
    windowTint: isX14 || isSsc ? 0.68 : isHeli || isAircraft ? 0.42 : 0.55,
    interiorColor: '#121620',
    licensePlate: isX14 ? 'X-14' : isSsc ? 'SSC-1600' : isMoto ? 'MOTO-10K' : isHeli ? 'HELI-H15' : isAircraft ? 'NASA-X43' : isHuman ? 'HUMAN-X' : isFlash ? 'FLASH-SF' : isLightning ? 'THUNDER' : 'MRQ-999',
    underglowEnabled: isX14 || isMoto || isHuman || isLightning || isFlash,
    underglowColor: isX14 ? '#00f0ff' : isSsc ? '#fbbf24' : isMoto || isHuman || isAircraft ? '#38bdf8' : isFlash || isLightning ? '#facc15' : isHeli ? '#f59e0b' : '#f59e0b',
    stripeEnabled: isAircraft || isSsc,
    stripeColor: isSsc ? '#ef4444' : spec.defaultAccent,
    headlightTint: isX14 ? '#00f0ff' : isSsc || isLightning || isFlash ? '#fef08a' : isMoto || isHuman || isAircraft ? '#38bdf8' : '#e0f2fe',
    exhaustFinish: isX14 || isSsc || isMoto || isHeli || isAircraft ? 'titanium' : isLightning || isFlash ? 'gold' : 'chrome',
    rideHeightMm: 0,
    camberDeg: 0,
  };
}

export function loadSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.settings);
    if (!raw) {
      return structuredClone(DEFAULT_SETTINGS);
    }
    const parsed = JSON.parse(raw);
    const controls = {
      ...DEFAULT_SETTINGS.controls,
      ...parsed.controls,
      hudLayout: {
        ...DEFAULT_HUD_LAYOUT,
        ...(parsed.controls?.hudLayout ?? {}),
      },
    };
    const hl = controls.hudLayout;
    if (hl.joystickStyle !== 'buttons' && hl.joystickStyle !== 'wheel' && hl.joystickStyle !== 'joystick') {
      hl.joystickStyle = 'buttons';
    }
    hl.joystickSize = Number.isFinite(hl.joystickSize)
      ? Math.max(0.75, Math.min(1.45, hl.joystickSize))
      : 1.0;
    hl.steeringOffsetX = Number.isFinite(hl.steeringOffsetX)
      ? Math.max(-60, Math.min(60, Math.round(hl.steeringOffsetX)))
      : 0;
    hl.pedalsOffsetX = Number.isFinite(hl.pedalsOffsetX)
      ? Math.max(-60, Math.min(60, Math.round(hl.pedalsOffsetX)))
      : 0;
    hl.swapSides = Boolean(hl.swapSides);
    if (parsed.controls?.hudLayout?.elements && typeof parsed.controls.hudLayout.elements === 'object') {
      hl.elements = mergeHudElements(parsed.controls.hudLayout.elements);
    }
    if (
      typeof controls.steeringSensitivity !== 'number' ||
      !Number.isFinite(controls.steeringSensitivity)
    ) {
      controls.steeringSensitivity = 10;
    } else if (controls.steeringSensitivity <= 2.5) {
      controls.steeringSensitivity = Math.max(
        1,
        Math.min(20, Math.round(controls.steeringSensitivity * 10)),
      );
    } else {
      controls.steeringSensitivity = Math.max(
        1,
        Math.min(20, Math.round(controls.steeringSensitivity)),
      );
    }
    const perf = { ...DEFAULT_SETTINGS.performance, ...parsed.performance };
    const validPresets: readonly GraphicsPreset[] = [
      'super_optimized',
      'low',
      'medium',
      'high',
      'ultra',
      'custom',
    ];
    if (!validPresets.includes(perf.preset)) {
      perf.preset = 'medium';
    }
    if (typeof perf.trafficDensity !== 'number' || !Number.isFinite(perf.trafficDensity)) {
      perf.trafficDensity = 0.5;
    } else {
      perf.trafficDensity = Math.max(0, Math.min(3.0, perf.trafficDensity));
    }
    if (
      perf.spaceGraphicsQuality !== 'low' &&
      perf.spaceGraphicsQuality !== 'medium' &&
      perf.spaceGraphicsQuality !== 'high'
    ) {
      perf.spaceGraphicsQuality = 'medium';
    }
    if (typeof perf.reduceVisualEffects !== 'boolean') {
      perf.reduceVisualEffects = false;
    }
    if (typeof perf.pedestrianDensity !== 'number' || !Number.isFinite(perf.pedestrianDensity)) {
      perf.pedestrianDensity = 0.5;
    } else {
      perf.pedestrianDensity = Math.max(0, Math.min(1.0, perf.pedestrianDensity));
    }
    if (typeof perf.bloomIntensity !== 'number' || !Number.isFinite(perf.bloomIntensity)) {
      perf.bloomIntensity = 0.45;
    } else {
      perf.bloomIntensity = Math.max(0, Math.min(1.5, perf.bloomIntensity));
    }
    if (
      perf.shaderPreset !== 'natural' &&
      perf.shaderPreset !== 'cinematic' &&
      perf.shaderPreset !== 'vivid' &&
      perf.shaderPreset !== 'cyberpunk' &&
      perf.shaderPreset !== 'noir'
    ) {
      perf.shaderPreset = 'cinematic';
    }
    if (typeof perf.volumetricRays !== 'boolean') perf.volumetricRays = true;
    if (typeof perf.chromaticAberration !== 'boolean') perf.chromaticAberration = false;
    if (typeof perf.sharpeningLevel !== 'number' || !Number.isFinite(perf.sharpeningLevel)) {
      perf.sharpeningLevel = 0.35;
    } else {
      perf.sharpeningLevel = Math.max(0, Math.min(1.0, perf.sharpeningLevel));
    }
    if (
      perf.anisotropicFiltering !== 'off' &&
      perf.anisotropicFiltering !== '4x' &&
      perf.anisotropicFiltering !== '8x' &&
      perf.anisotropicFiltering !== '16x'
    ) {
      perf.anisotropicFiltering = '8x';
    }
    perf.preloadDistanceEnabled = Boolean(parsed.performance?.preloadDistanceEnabled);
    perf.preloadDistancePct = snapPreloadMilestone(
      parsed.performance?.preloadDistancePct ?? DEFAULT_PRELOAD_PCT,
    );
    perf.preloadLookAheadSec =
      typeof parsed.performance?.preloadLookAheadSec === 'number' &&
      Number.isFinite(parsed.performance.preloadLookAheadSec)
        ? Math.max(1, Math.min(15, Math.round(parsed.performance.preloadLookAheadSec)))
        : DEFAULT_PRELOAD_LOOKAHEAD_SEC;
    perf.potatoMode = Boolean(parsed.performance?.potatoMode);
    const validFiveTier = ['off', 'low', 'medium', 'high', 'ultra'] as const;
    if (!validFiveTier.includes(perf.dynamicShadowQuality as (typeof validFiveTier)[number])) {
      perf.dynamicShadowQuality = DEFAULT_SETTINGS.performance.dynamicShadowQuality;
    }
    if (!validFiveTier.includes(perf.ssrQuality as (typeof validFiveTier)[number])) {
      perf.ssrQuality = DEFAULT_SETTINGS.performance.ssrQuality;
    }
    if (!validFiveTier.includes(perf.volumetricLightingQuality as (typeof validFiveTier)[number])) {
      perf.volumetricLightingQuality = DEFAULT_SETTINGS.performance.volumetricLightingQuality;
    }
    if (typeof perf.fogDensity !== 'number' || !Number.isFinite(perf.fogDensity)) {
      perf.fogDensity = DEFAULT_SETTINGS.performance.fogDensity;
    } else {
      perf.fogDensity = Math.max(0, Math.min(1, perf.fogDensity));
    }
    if (typeof perf.volumetricIntensity !== 'number' || !Number.isFinite(perf.volumetricIntensity)) {
      perf.volumetricIntensity = DEFAULT_SETTINGS.performance.volumetricIntensity;
    } else {
      perf.volumetricIntensity = Math.max(0, Math.min(1.5, perf.volumetricIntensity));
    }
    if (
      perf.textureQuality !== 'low' &&
      perf.textureQuality !== 'medium' &&
      perf.textureQuality !== 'high' &&
      perf.textureQuality !== 'ultra'
    ) {
      perf.textureQuality = DEFAULT_SETTINGS.performance.textureQuality;
    }
    if (
      perf.lodRenderQuality !== 'very_low' &&
      perf.lodRenderQuality !== 'low' &&
      perf.lodRenderQuality !== 'medium' &&
      perf.lodRenderQuality !== 'high' &&
      perf.lodRenderQuality !== 'ultra'
    ) {
      perf.lodRenderQuality = DEFAULT_SETTINGS.performance.lodRenderQuality;
    }
    const rawMusic = parsed.audio?.musicStyle;
    const parsedMusicStyle: MusicStyleId =
      rawMusic === 'beyond_limits' || rawMusic === 'custom_dash' || rawMusic === 'hypersong'
        ? rawMusic
        : 'beyond_limits';
    const audio = {
      ...DEFAULT_SETTINGS.audio,
      ...parsed.audio,
      musicStyle: parsedMusicStyle,
    };
    if (typeof audio.uiVolume !== 'number' || !Number.isFinite(audio.uiVolume)) {
      audio.uiVolume = 0.7;
    } else {
      audio.uiVolume = Math.max(0, Math.min(1, audio.uiVolume));
    }
    if (typeof audio.soundEffectsEnabled !== 'boolean') audio.soundEffectsEnabled = true;
    if (typeof audio.backgroundMusicEnabled !== 'boolean') audio.backgroundMusicEnabled = true;
    const gameplay = { ...DEFAULT_SETTINGS.gameplay, ...parsed.gameplay };
    if (typeof gameplay.supersonicAirFxEnabled !== 'boolean') {
      gameplay.supersonicAirFxEnabled = true;
    }
    if (typeof gameplay.collisionEnabled !== 'boolean') {
      gameplay.collisionEnabled = true;
    }
    if (typeof gameplay.showPlayerNameTags !== 'boolean') gameplay.showPlayerNameTags = true;
    if (typeof gameplay.showPlayerAvatars !== 'boolean') gameplay.showPlayerAvatars = true;
    if (typeof gameplay.cameraEffectsEnabled !== 'boolean') gameplay.cameraEffectsEnabled = true;
    if (
      gameplay.speedUnit !== 'auto' &&
      gameplay.speedUnit !== 'kmh' &&
      gameplay.speedUnit !== 'kms'
    ) {
      gameplay.speedUnit = 'auto';
    }
    return {
      performance: perf,
      audio,
      controls,
      gameplay,
    };
  } catch {
    return structuredClone(DEFAULT_SETTINGS);
  }
}

export function saveSettings(settings: GameSettings): boolean {
  try {
    const serialized = JSON.stringify(settings);
    localStorage.setItem(STORAGE_KEYS.settings, serialized);
    const check = localStorage.getItem(STORAGE_KEYS.settings);
    return check === serialized;
  } catch {
    return false;
  }
}

export function loadSelectedVehicle(): VehicleStyleId {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.selectedVehicle) as VehicleStyleId | null;
    if (raw && VEHICLES[raw]) {
      if (
        !isVehicleUnlocked(
          raw,
          loadTotalDistanceKm(),
          loadUnlockedVehicles(),
          loadHyperdriverX14Unlocked(),
        )
      ) {
        return 'european_hypercar';
      }
      return raw;
    }
  } catch {
    // ignore
  }
  return 'european_hypercar';
}

export function saveSelectedVehicle(id: VehicleStyleId): void {
  try {
    localStorage.setItem(STORAGE_KEYS.selectedVehicle, id);
  } catch {
    // ignore
  }
}

const VALID_MAPS: MapId[] = [
  'horizon_valley',
  'tropical_jungle',
  'desert_frontier',
  'alpine_coast',
  'mountain',
  'endless_cave',
  'cosmic_frontier',
  'serpent_canyon',
  'neon_pass',
];

export function loadSelectedMap(): MapId {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.selectedMap) as MapId | null;
    if (raw && VALID_MAPS.includes(raw)) return raw;
  } catch {
    // ignore
  }
  return 'horizon_valley';
}

export function saveSelectedMap(mapId: MapId): void {
  try {
    localStorage.setItem(STORAGE_KEYS.selectedMap, mapId);
  } catch {
    // ignore
  }
}

export function loadCustomizationMap(): Record<VehicleStyleId, VehicleCustomization> {
  const map: Record<VehicleStyleId, VehicleCustomization> = {
    european_hypercar: createDefaultCustomization('european_hypercar'),
    track_aero: createDefaultCustomization('track_aero'),
    luxury_gt: createDefaultCustomization('luxury_gt'),
    extreme_coupe: createDefaultCustomization('extreme_coupe'),
    electric_hyper: createDefaultCustomization('electric_hyper'),
    experimental_x: createDefaultCustomization('experimental_x'),
    hyperdriver_x14: createDefaultCustomization('hyperdriver_x14'),
    ssc_thrust: createDefaultCustomization('ssc_thrust'),
    motohyper: createDefaultCustomization('motohyper'),
    helicopter: createDefaultCustomization('helicopter'),
    nasa_x43: createDefaultCustomization('nasa_x43'),
    super_human: createDefaultCustomization('super_human'),
    sam_set: createDefaultCustomization('sam_set'),
    the_flash: createDefaultCustomization('the_flash'),
  };
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.customization);
    if (raw) {
      const parsed = JSON.parse(raw);
      for (const k of Object.keys(map) as VehicleStyleId[]) {
        if (parsed[k]) {
          map[k] = { ...map[k], ...parsed[k] };
        }
      }
    }
  } catch {
    // ignore
  }
  return map;
}

export function saveCustomizationMap(
  map: Record<VehicleStyleId, VehicleCustomization>,
): void {
  try {
    localStorage.setItem(STORAGE_KEYS.customization, JSON.stringify(map));
  } catch {
    // ignore
  }
}

export function loadHyperdriverX14Unlocked(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEYS.hyperdriverX14Unlocked) === 'true';
  } catch {
    return false;
  }
}

export function saveHyperdriverX14Unlocked(unlocked: boolean): void {
  try {
    localStorage.setItem(
      STORAGE_KEYS.hyperdriverX14Unlocked,
      unlocked ? 'true' : 'false',
    );
  } catch {
    // ignore
  }
}

export function loadGold(): number {
  try {
    const val = Number(localStorage.getItem(STORAGE_KEYS.gold));
    return Number.isFinite(val) && val >= 0 ? Math.floor(val) : 0;
  } catch {
    return 0;
  }
}

export function saveGold(gold: number): void {
  try {
    localStorage.setItem(STORAGE_KEYS.gold, String(Math.max(0, Math.floor(gold))));
  } catch {
    // ignore
  }
}

export function loadTotalDistanceKm(): number {
  try {
    const val = Number(localStorage.getItem(STORAGE_KEYS.totalDistanceKm));
    return Number.isFinite(val) && val >= 0 ? Math.round(val * 100) / 100 : 0;
  } catch {
    return 0;
  }
}

export function saveTotalDistanceKm(km: number): void {
  try {
    localStorage.setItem(STORAGE_KEYS.totalDistanceKm, String(Math.max(0, Math.round(km * 100) / 100)));
  } catch {
    // ignore
  }
}

export function loadUnlockedVehicles(): VehicleStyleId[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.unlockedVehicles);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.filter((v): v is VehicleStyleId => Boolean(VEHICLES[v as VehicleStyleId])) : [];
  } catch {
    return [];
  }
}

export function saveUnlockedVehicles(ids: VehicleStyleId[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.unlockedVehicles, JSON.stringify(Array.from(new Set(ids))));
  } catch {
    // ignore
  }
}

export function loadOwnedShopItems(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.ownedShopItems);
    if (!raw) return ['theme_amber_obsidian'];
    const arr = JSON.parse(raw);
    const base = Array.isArray(arr) ? arr.filter((v): v is string => typeof v === 'string') : [];
    if (!base.includes('theme_amber_obsidian')) base.push('theme_amber_obsidian');
    return base;
  } catch {
    return ['theme_amber_obsidian'];
  }
}

export function saveOwnedShopItems(items: string[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.ownedShopItems, JSON.stringify(Array.from(new Set(items))));
  } catch {
    // ignore
  }
}

export function loadEquippedAccessories(): EquippedAccessoryId[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.equippedAccessories);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? (arr as EquippedAccessoryId[]) : [];
  } catch {
    return [];
  }
}

export function saveEquippedAccessories(ids: EquippedAccessoryId[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.equippedAccessories, JSON.stringify(Array.from(new Set(ids))));
  } catch {
    // ignore
  }
}

export function loadActiveTheme(): ThemeId {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.activeTheme) as ThemeId | null;
    if (
      raw === 'amber_obsidian' ||
      raw === 'cyber_cyan' ||
      raw === 'crimson_apex' ||
      raw === 'emerald_carbon' ||
      raw === 'pearl_studio'
    ) {
      return raw;
    }
  } catch {
    // ignore
  }
  return 'amber_obsidian';
}

export function saveActiveTheme(theme: ThemeId): void {
  try {
    localStorage.setItem(STORAGE_KEYS.activeTheme, theme);
  } catch {
    // ignore
  }
}

export interface LocalPlayerProfile {
  displayName: string;
  bio: string;
  avatarId: AvatarId;
  customAvatarDataUrl?: string | null;
  authPrompted: boolean;
}

export function loadLocalPlayerProfile(): LocalPlayerProfile {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.localProfile);
    if (!raw) {
      return {
        displayName: 'HyperDriver',
        bio: '',
        avatarId: 'helmet_gold',
        customAvatarDataUrl: null,
        authPrompted: false,
      };
    }
    const parsed = JSON.parse(raw);
    return {
      displayName:
        typeof parsed.displayName === 'string' && parsed.displayName.trim()
          ? parsed.displayName.trim().slice(0, 32)
          : 'HyperDriver',
      bio: typeof parsed.bio === 'string' ? parsed.bio.trim().slice(0, 160) : '',
      avatarId: parsed.avatarId ?? 'helmet_gold',
      customAvatarDataUrl:
        typeof parsed.customAvatarDataUrl === 'string' &&
        parsed.customAvatarDataUrl.startsWith('data:image/')
          ? parsed.customAvatarDataUrl
          : null,
      authPrompted: Boolean(parsed.authPrompted),
    };
  } catch {
    return {
      displayName: 'HyperDriver',
      bio: '',
      avatarId: 'helmet_gold',
      customAvatarDataUrl: null,
      authPrompted: false,
    };
  }
}

export function saveLocalPlayerProfile(profile: LocalPlayerProfile): void {
  try {
    localStorage.setItem(STORAGE_KEYS.localProfile, JSON.stringify(profile));
  } catch {
    // ignore
  }
}

export function loadPlaytimeSeconds(): number {
  try {
    const val = Number(localStorage.getItem(STORAGE_KEYS.playtimeSeconds));
    return Number.isFinite(val) && val >= 0 ? Math.floor(val) : 0;
  } catch {
    return 0;
  }
}

export function savePlaytimeSeconds(sec: number): void {
  try {
    localStorage.setItem(STORAGE_KEYS.playtimeSeconds, String(Math.max(0, Math.floor(sec))));
  } catch {
    // ignore
  }
}

export function loadOfflineSyncPending(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEYS.offlineSyncPending) === 'true';
  } catch {
    return false;
  }
}

export function saveOfflineSyncPending(pending: boolean): void {
  try {
    localStorage.setItem(STORAGE_KEYS.offlineSyncPending, pending ? 'true' : 'false');
  } catch {
    // ignore
  }
}

const VALID_TITLE_BACKGROUNDS: TitleBgStyleId[] = [
  'cyber_grid',
  'hyper_warp',
  'crimson_velocity',
  'cosmic_aurora',
  'obsidian_minimal',
];

export function loadTitleBackground(): TitleBgStyleId {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.titleBackground) as TitleBgStyleId | null;
    if (raw && VALID_TITLE_BACKGROUNDS.includes(raw)) return raw;
  } catch {
    // ignore
  }
  return 'cyber_grid';
}

export function saveTitleBackground(bg: TitleBgStyleId): void {
  try {
    localStorage.setItem(STORAGE_KEYS.titleBackground, bg);
  } catch {
    // ignore
  }
}

export function loadNitroLevel(): number {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.nitroLevel);
    const parsed = raw ? Number.parseInt(raw, 10) : 1;
    if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 10) return parsed;
  } catch {
    // ignore
  }
  return 1;
}

export function saveNitroLevel(level: number): void {
  try {
    const clamped = Math.max(1, Math.min(10, Math.floor(level)));
    localStorage.setItem(STORAGE_KEYS.nitroLevel, String(clamped));
  } catch {
    // ignore
  }
}

export function loadVehicleUpgradesMap(): Partial<Record<VehicleStyleId, VehicleUpgrades>> {
  const result: Partial<Record<VehicleStyleId, VehicleUpgrades>> = {};
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.vehicleUpgrades);
    if (!raw) return result;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      for (const k of Object.keys(parsed) as VehicleStyleId[]) {
        if (VEHICLES[k]) {
          result[k] = normalizeVehicleUpgrades(parsed[k]);
        }
      }
    }
  } catch {
    // ignore
  }
  return result;
}

export function saveVehicleUpgradesMap(
  map: Partial<Record<VehicleStyleId, VehicleUpgrades>>,
): void {
  try {
    localStorage.setItem(STORAGE_KEYS.vehicleUpgrades, JSON.stringify(map));
  } catch {
    // ignore
  }
}
