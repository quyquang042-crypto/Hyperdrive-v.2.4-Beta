import type { AdminSpeedTier, AdminState } from './types.ts';

export const ADMIN_MAX_SPEED_KMH = 100000;
export const ADMINS_MAX_SPEED_KMH = 1000000;
export const ADMINSSS_SPEED_KMS = 25000;
export const ADMINSSS_MAX_SPEED_KMH = ADMINSSS_SPEED_KMS * 3600; // 90,000,000 km/h = 25,000 km/s
export const ADMIN_HORSEPOWER = 5000;
export const ADMIN_BOOSTED_HORSEPOWER = 15000;
export const ADMINS_HORSEPOWER = 15000;
export const ADMINS_STACKED_HORSEPOWER = 30000; // 15,000 HP AdminS + 3-tap accelerate stackable boost
export const ADMINSSS_HORSEPOWER = 50000;
export const ADMINSSS_STACKED_HORSEPOWER = 100000; // 50,000 HP AdminSSS+ + 3-tap accelerate stackable boost
export const DEFAULT_VEHICLE_MAX_SPEED_KMH = 450;
export const NORMAL_MAX_SPEED_KMH = 1000;
export const HYPERDRIVER_X14_MAX_SPEED_KMH = 2400;
export const MOTOHYPER_MAX_SPEED_KMH = 10000;
export const SUPER_HUMAN_MAX_SPEED_KMH = 100000;
export const SUPER_HUMAN_BASE_HP = 10000;
export const SAM_SET_MAX_SPEED_KMS = 100000;
export const SAM_SET_MAX_SPEED_KMH = SAM_SET_MAX_SPEED_KMS * 3600; // 360,000,000 km/h
export const SAM_SET_HORSEPOWER = 25000;
export const THE_FLASH_MAX_SPEED_KMS = 100000;
export const THE_FLASH_MAX_SPEED_KMH = THE_FLASH_MAX_SPEED_KMS * 3600; // 360,000,000 km/h
export const THE_FLASH_HORSEPOWER = 50000;
export const ADMIN_POWER_TAP_COUNT = 3;

export type AdminPermissionLevel = 'AdminS' | 'AdminSS' | 'AdminSSS';

export const ADMIN_PERMISSION_RANK: Record<AdminPermissionLevel, number> = {
  AdminS: 1,
  AdminSS: 2,
  AdminSSS: 3,
};

export function hasAdminPermission(
  currentTier: AdminPermissionLevel | undefined,
  requiredTier: AdminPermissionLevel,
  isOwner = false,
): boolean {
  if (isOwner) return true;
  const cur = currentTier ? ADMIN_PERMISSION_RANK[currentTier] : 1;
  return cur >= ADMIN_PERMISSION_RANK[requiredTier];
}

export const AUTHORIZED_ADMIN_EMAILS = [
  'quyquang042@gmail.com',
  'quyquang012@gmail.com',
  'nguyenquangquy043@gmail.com',
] as const;

export const SECRET_CODE_HYPERDRIVER = 'HyperDriver14Days';

export const GRANTED_ADMINS_STORAGE_KEY = 'hyperdrive_granted_admins_v1';

export const ADMIN_NUMERIC_ID = '1234567890';

export function isAuthorizedAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  return (AUTHORIZED_ADMIN_EMAILS as readonly string[]).includes(normalized);
}

export function isValidNumericPlayerId(id?: string | null): boolean {
  if (typeof id !== 'string') return false;
  return /^[1-9]\d{9}$/.test(id.trim());
}

export function generateRandomNumericPlayerId(existingIds?: Set<string>): string {
  for (let attempt = 0; attempt < 64; attempt++) {
    const val = 1_000_000_000 + Math.floor(Math.random() * 9_000_000_000);
    const candidate = String(val);
    if (candidate === ADMIN_NUMERIC_ID) continue;
    if (existingIds && existingIds.has(candidate)) continue;
    return candidate;
  }
  const fallback = String(1_000_000_000 + ((Date.now() % 8_999_999_999) + 1));
  return fallback === ADMIN_NUMERIC_ID ? '9876543211' : fallback;
}

export function resolveNumericPlayerId(
  email?: string | null,
  emailVerified = false,
  storedNumericId?: string | null,
  existingIds?: Set<string>,
): string {
  if (Boolean(emailVerified) && isAuthorizedAdminEmail(email)) {
    return ADMIN_NUMERIC_ID;
  }
  const cleanStored = (storedNumericId ?? '').trim();
  if (isValidNumericPlayerId(cleanStored) && cleanStored !== ADMIN_NUMERIC_ID) {
    return cleanStored;
  }
  return generateRandomNumericPlayerId(existingIds);
}

export function shouldResetDataOnAccountSwitch(
  prevWasAdmin: boolean,
  nextIsAdmin: boolean,
): boolean {
  // Admin -> Regular (or signing out from Admin) must clear Admin local progress.
  // Admin -> Admin preserves data.
  return prevWasAdmin && !nextIsAdmin;
}

function normalizePlayerNameKey(name?: string | null): string {
  return (name ?? '').trim().toLowerCase();
}

export function loadGrantedAdminNames(): string[] {
  try {
    const raw = localStorage.getItem(GRANTED_ADMINS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return Array.from(
      new Set(
        parsed
          .filter((v): v is string => typeof v === 'string')
          .map((v) => v.trim())
          .filter((v) => v.length > 0 && v.length <= 48),
      ),
    );
  } catch {
    return [];
  }
}

export function saveGrantedAdminNames(names: readonly string[]): void {
  try {
    const cleaned = Array.from(
      new Set(names.map((v) => v.trim()).filter((v) => v.length > 0 && v.length <= 48)),
    );
    localStorage.setItem(GRANTED_ADMINS_STORAGE_KEY, JSON.stringify(cleaned));
  } catch {
    // ignore storage errors
  }
}

export function grantLocalAdminName(name: string): string[] {
  const clean = name.trim().slice(0, 48);
  if (!clean) return loadGrantedAdminNames();
  const key = normalizePlayerNameKey(clean);
  const existing = loadGrantedAdminNames();
  if (existing.some((n) => normalizePlayerNameKey(n) === key)) {
    return existing;
  }
  const next = [...existing, clean];
  saveGrantedAdminNames(next);
  return next;
}

export function revokeLocalAdminName(name: string): string[] {
  const key = normalizePlayerNameKey(name);
  const existing = loadGrantedAdminNames();
  const next = existing.filter((n) => normalizePlayerNameKey(n) !== key);
  saveGrantedAdminNames(next);
  return next;
}

export function isLocalGrantedAdminName(name?: string | null): boolean {
  const key = normalizePlayerNameKey(name);
  if (!key) return false;
  return loadGrantedAdminNames().some((n) => normalizePlayerNameKey(n) === key);
}

export function createInitialAdminState(
  email: string | null = null,
  emailVerified = false,
): AdminState {
  const authorized = Boolean(emailVerified) && isAuthorizedAdminEmail(email);
  return {
    unlocked: authorized,
    enabled: false,
    adminEmail: authorized && email ? email.trim().toLowerCase() : null,
    powerBoosted: false,
    speedTier: 'admin',
    superHumanHpStacks: 1,
  };
}

export function resolveAdminStateForUser(
  prev: AdminState,
  email?: string | null,
  emailVerified = false,
  grantedAdmin = false,
): AdminState {
  const isOwnerEmail = Boolean(emailVerified) && isAuthorizedAdminEmail(email);
  const authorized = isOwnerEmail || Boolean(grantedAdmin);
  if (!authorized) {
    return {
      unlocked: false,
      enabled: false,
      adminEmail: null,
      powerBoosted: false,
      speedTier: 'admin',
      superHumanHpStacks: 1,
    };
  }
  const normalizedEmail = isOwnerEmail && email ? email.trim().toLowerCase() : prev.adminEmail;
  return {
    ...prev,
    unlocked: true,
    adminEmail: normalizedEmail ?? (grantedAdmin ? 'granted-admin' : null),
    superHumanHpStacks: Math.max(1, prev.superHumanHpStacks || 1),
  };
}

export function stackSuperHumanHp(state: AdminState, addStacks = 1): AdminState {
  if (!state.unlocked) return state;
  const nextStacks = Math.max(1, Math.min(100, (state.superHumanHpStacks || 1) + Math.max(1, Math.round(addStacks))));
  return {
    ...state,
    superHumanHpStacks: nextStacks,
  };
}

export function computeSuperHumanStrideRate(speedKmh: number): number {
  if (speedKmh <= 0.4) return 0;
  if (speedKmh <= 50000) {
    const tLow = Math.min(1, speedKmh / 120);
    const tHigh = Math.min(1, Math.max(0, speedKmh - 120) / 49880);
    return (3.2 + tLow * 10.5 + tHigh * 6.5) * 1.65;
  }
  const overNorm = Math.min(1, (speedKmh - 50000) / 50000);
  const dilation = Math.pow(1 - overNorm, 3.0);
  return Math.max(0.16, 33.33 * dilation);
}

export interface RedeemCodeResult {
  valid: boolean;
  alreadyRedeemed: boolean;
  unlockedVehicleId?: 'hyperdriver_x14';
  message: string;
}

export function validateAndRedeemCode(
  inputCode: string,
  alreadyUnlocked: boolean,
): RedeemCodeResult {
  const trimmed = inputCode.trim();
  if (!trimmed) {
    return {
      valid: false,
      alreadyRedeemed: false,
      message: 'Please enter a reward code first.',
    };
  }
  if (trimmed !== SECRET_CODE_HYPERDRIVER) {
    return {
      valid: false,
      alreadyRedeemed: false,
      message: 'Invalid code. Double-check spelling and capitalization.',
    };
  }
  if (alreadyUnlocked) {
    return {
      valid: true,
      alreadyRedeemed: true,
      unlockedVehicleId: 'hyperdriver_x14',
      message: 'Code "HyperDriver14Days" has already been redeemed — HYPERDRIVER X-14 is in your Garage!',
    };
  }
  return {
    valid: true,
    alreadyRedeemed: false,
    unlockedVehicleId: 'hyperdriver_x14',
    message: 'HYPERDRIVE UNLOCKED! HYPERDRIVER X-14 (2,400 HP • 2,400 KM/H) added to your Garage.',
  };
}

export function setAdminModeEnabled(state: AdminState, enabled: boolean): AdminState {
  if (!state.unlocked) {
    return { ...state, enabled: false, powerBoosted: false };
  }
  return {
    ...state,
    enabled,
    // Disabling Admin Mode resets the temporary 3-tap boost cleanly
    powerBoosted: enabled ? state.powerBoosted : false,
  };
}

export function setAdminSpeedTier(state: AdminState, speedTier: AdminSpeedTier): AdminState {
  if (!state.unlocked) {
    return state;
  }
  return {
    ...state,
    enabled: true,
    speedTier,
  };
}

export function setAdminPowerBoosted(state: AdminState, boosted: boolean): AdminState {
  if (!state.unlocked || !state.enabled) {
    return { ...state, powerBoosted: false };
  }
  return { ...state, powerBoosted: boosted };
}

export function getEffectiveMaxSpeedKmh(
  vehicleMaxKmh: number,
  adminEnabled: boolean,
  speedTier: AdminSpeedTier = 'admin',
  vehicleId?: string,
): number {
  if (vehicleId === 'sam_set') {
    return SAM_SET_MAX_SPEED_KMH;
  }
  if (vehicleId === 'the_flash') {
    return THE_FLASH_MAX_SPEED_KMH;
  }
  if (vehicleId === 'super_human') {
    if (!adminEnabled) return SUPER_HUMAN_MAX_SPEED_KMH;
    if (speedTier === 'adminsss') return ADMINSSS_MAX_SPEED_KMH;
    if (speedTier === 'admins') return ADMINS_MAX_SPEED_KMH;
    return SUPER_HUMAN_MAX_SPEED_KMH;
  }
  if (!adminEnabled) {
    return Math.min(vehicleMaxKmh, SAM_SET_MAX_SPEED_KMH);
  }
  if (speedTier === 'adminsss') return Math.max(vehicleMaxKmh, ADMINSSS_MAX_SPEED_KMH);
  if (speedTier === 'admins') return Math.max(vehicleMaxKmh, ADMINS_MAX_SPEED_KMH);
  return Math.max(vehicleMaxKmh, ADMIN_MAX_SPEED_KMH);
}

export function getEffectiveHorsepower(
  vehicleHp: number,
  adminEnabled: boolean,
  powerBoosted = false,
  speedTier: AdminSpeedTier = 'admin',
  superHumanHpStacks = 1,
  vehicleId?: string,
): number {
  if (vehicleId === 'super_human') {
    const stacked = SUPER_HUMAN_BASE_HP * Math.max(1, superHumanHpStacks);
    if (!adminEnabled) return stacked;
    const tierBase =
      speedTier === 'adminsss'
        ? Math.max(stacked, ADMINSSS_HORSEPOWER)
        : speedTier === 'admins'
          ? Math.max(stacked, ADMINS_HORSEPOWER)
          : stacked;
    return powerBoosted ? tierBase * 2 : tierBase;
  }
  if (vehicleId === 'sam_set') {
    if (!adminEnabled) return SAM_SET_HORSEPOWER;
    if (speedTier === 'adminsss') {
      return Math.max(SAM_SET_HORSEPOWER, powerBoosted ? ADMINSSS_STACKED_HORSEPOWER : ADMINSSS_HORSEPOWER);
    }
    return Math.max(SAM_SET_HORSEPOWER, powerBoosted ? SAM_SET_HORSEPOWER * 2 : SAM_SET_HORSEPOWER);
  }
  if (vehicleId === 'the_flash') {
    return powerBoosted ? THE_FLASH_HORSEPOWER * 2 : THE_FLASH_HORSEPOWER;
  }
  if (!adminEnabled) return vehicleHp;
  if (speedTier === 'adminsss') {
    return powerBoosted ? ADMINSSS_STACKED_HORSEPOWER : ADMINSSS_HORSEPOWER;
  }
  if (speedTier === 'admins') {
    return powerBoosted ? ADMINS_STACKED_HORSEPOWER : ADMINS_HORSEPOWER;
  }
  return powerBoosted ? ADMIN_BOOSTED_HORSEPOWER : ADMIN_HORSEPOWER;
}

/**
 * Pure helper to detect the secret 3-tap ACCELERATE horsepower upgrade (5,000 HP -> 15,000 HP).
 * Rejects slow or long-held driving presses so ordinary driving never triggers accidentally.
 */
export class SecretPowerTapDetector {
  private timestamps: number[] = [];
  private pressStartTime: number | null = null;

  public onPressDown(nowMs: number, eligible: boolean): void {
    if (!eligible) {
      this.reset();
      return;
    }
    this.pressStartTime = nowMs;
  }

  public onPressUp(
    nowMs: number,
    eligible: boolean,
    speedKmh: number,
  ): boolean {
    if (!eligible || this.pressStartTime === null) {
      this.pressStartTime = null;
      return false;
    }

    const holdMs = nowMs - this.pressStartTime;
    this.pressStartTime = null;

    // Only accept deliberate crisp taps (< 240 ms) while near standstill or slow roll (< 35 km/h)
    // OR ultra-crisp triple tap (< 190 ms each) so holding gas during normal racing never triggers!
    if (holdMs > 240 || (speedKmh > 60 && holdMs > 175)) {
      this.timestamps.length = 0;
      return false;
    }

    // Prune taps older than 950 ms
    while (this.timestamps.length > 0 && nowMs - this.timestamps[0] > 950) {
      this.timestamps.shift();
    }
    this.timestamps.push(nowMs);

    if (this.timestamps.length === ADMIN_POWER_TAP_COUNT) {
      this.timestamps.length = 0;
      return true;
    }
    return false;
  }

  public reset(): void {
    this.timestamps.length = 0;
    this.pressStartTime = null;
  }
}
