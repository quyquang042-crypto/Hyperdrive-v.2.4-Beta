import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  GoogleAuthProvider,
  linkWithCredential,
  reauthenticateWithCredential,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithCredential,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updatePassword,
  updateProfile,
  User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import {
  auth,
  db,
  FIREBASE_OAUTH_CLIENT_ID,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import { resolveNumericPlayerId } from './adminSystem';
import { sanitizeAvatarDataUrl } from './avatarEditor';
import { AvatarId, GraphicsPreset, MapId, ThemeId, VehicleStyleId } from './types';

const VALID_VEHICLES: readonly VehicleStyleId[] = [
  'european_hypercar',
  'track_aero',
  'luxury_gt',
  'extreme_coupe',
  'electric_hyper',
  'experimental_x',
  'hyperdriver_x14',
  'ssc_thrust',
  'motohyper',
  'helicopter',
  'nasa_x43',
  'super_human',
  'sam_set',
];

const VALID_MAPS: readonly MapId[] = [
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

const VALID_PRESETS: readonly GraphicsPreset[] = [
  'super_optimized',
  'low',
  'medium',
  'high',
  'ultra',
  'custom',
];

const VALID_AVATARS: readonly AvatarId[] = [
  'helmet_gold',
  'cyber_visor',
  'drift_skull',
  'apex_crest',
  'neon_bolt',
  'carbon_crown',
];

const VALID_THEMES: readonly ThemeId[] = [
  'amber_obsidian',
  'cyber_cyan',
  'crimson_apex',
  'emerald_carbon',
  'pearl_studio',
];

export type LeaderboardSortField =
  | 'topSpeedKmh'
  | 'totalDistanceKm'
  | 'playtimeSeconds'
  | 'overallScore';

export const MAX_CLOUD_SPEED_KMH = 1_200_000_000;

const PENDING_SYNC_KEY = 'hyperdrive_pending_cloud_sync_v2';

export interface CloudUserProfileData {
  uid: string;
  displayName: string;
  bio?: string;
  email: string;
  avatarId: AvatarId;
  customAvatarDataUrl?: string | null;
  selectedVehicle: VehicleStyleId;
  selectedMap: MapId;
  bodyColor: string;
  secondaryColor: string;
  graphicsPreset: GraphicsPreset;
  bestTopSpeedKmh: number;
  totalDistanceKm: number;
  bestDriftScore: number;
  playtimeSeconds: number;
  achievementRank: string;
  lightSpeedUnlocked: boolean;
  overallScore: number;
  gold: number;
  unlockedVehicles: VehicleStyleId[];
  ownedShopItems: string[];
  activeTheme: ThemeId;
  adminUnlocked: boolean;
  grantedAdmin?: boolean;
  hyperdriverX14Unlocked: boolean;
  numericId?: string;
  emailVerified?: boolean;
  online?: boolean;
  lastSeenAt?: unknown;
  lastLoginAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CloudLeaderboardEntryData {
  id: string;
  ownerId: string;
  driverName: string;
  avatarId?: AvatarId;
  customAvatarDataUrl?: string | null;
  vehicleId: VehicleStyleId;
  mapId: MapId;
  topSpeedKmh: number;
  bestDriftScore: number;
  totalDistanceKm: number;
  playtimeSeconds?: number;
  achievementRank?: string;
  unlockedVehicles?: VehicleStyleId[];
  lightSpeedUnlocked?: boolean;
  overallScore?: number;
  isAdminRecord: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export function sanitizeDisplayName(raw: string | null | undefined, fallback = 'HyperDriver'): string {
  const trimmed = (raw ?? '').trim().replace(/\s+/g, ' ');
  if (!trimmed) return fallback.slice(0, 32);
  return trimmed.slice(0, 32);
}

export function sanitizeBio(raw: string | null | undefined): string {
  return (raw ?? '').trim().replace(/\s+/g, ' ').slice(0, 160);
}

export function sanitizeEmail(raw: string | null | undefined): string {
  return (raw ?? '').trim().toLowerCase().slice(0, 120);
}

export function sanitizeRankName(raw: string | null | undefined): string {
  const trimmed = (raw ?? '').trim().replace(/\s+/g, ' ');
  return (trimmed || 'Rookie').slice(0, 40);
}

export function sanitizeAvatarId(raw: string | null | undefined): AvatarId {
  return (VALID_AVATARS as readonly string[]).includes(raw ?? '')
    ? (raw as AvatarId)
    : 'helmet_gold';
}

export function sanitizeThemeId(raw: string | null | undefined): ThemeId {
  return (VALID_THEMES as readonly string[]).includes(raw ?? '')
    ? (raw as ThemeId)
    : 'amber_obsidian';
}

export function sanitizeHexColor(raw: string | null | undefined, fallback = '#f59e0b'): string {
  if (typeof raw === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw)) {
    return raw.toLowerCase();
  }
  return fallback;
}

export function sanitizeMetric(val: number, max = MAX_CLOUD_SPEED_KMH): number {
  if (!Number.isFinite(val) || val < 0) return 0;
  return Math.min(max, Math.round(val * 100) / 100);
}

export function computeOverallScore(
  topSpeedKmh: number,
  totalDistanceKm: number,
  playtimeSeconds: number,
): number {
  const safeSpeed = Math.max(0, Number.isFinite(topSpeedKmh) ? topSpeedKmh : 0);
  const safeDist = Math.max(0, Number.isFinite(totalDistanceKm) ? totalDistanceKm : 0);
  const safeTime = Math.max(0, Number.isFinite(playtimeSeconds) ? playtimeSeconds : 0);
  const raw = safeDist * 100 + safeTime * 2 + Math.sqrt(safeSpeed) * 25;
  return Math.min(2_000_000_000, Math.round(raw));
}

export function sanitizeVehicleId(raw: string): VehicleStyleId {
  return (VALID_VEHICLES as readonly string[]).includes(raw)
    ? (raw as VehicleStyleId)
    : 'european_hypercar';
}

export function sanitizeMapId(raw: string): MapId {
  return (VALID_MAPS as readonly string[]).includes(raw)
    ? (raw as MapId)
    : 'horizon_valley';
}

export function sanitizeGraphicsPreset(raw: string): GraphicsPreset {
  return (VALID_PRESETS as readonly string[]).includes(raw)
    ? (raw as GraphicsPreset)
    : 'medium';
}

export function sanitizeVehicleList(raw: unknown): VehicleStyleId[] {
  if (!Array.isArray(raw)) return [];
  const valid = new Set<VehicleStyleId>();
  for (const item of raw) {
    if (typeof item === 'string' && (VALID_VEHICLES as readonly string[]).includes(item)) {
      valid.add(item as VehicleStyleId);
    }
  }
  return Array.from(valid).slice(0, 16);
}

export function sanitizeShopItemList(raw: unknown): string[] {
  const base = new Set<string>(['theme_amber_obsidian']);
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (typeof item === 'string' && item.trim()) {
        base.add(item.trim().slice(0, 48));
      }
    }
  }
  return Array.from(base).slice(0, 50);
}

export function buildLeaderboardDocId(uid: string, mapId: MapId, isAdminRecord: boolean): string {
  const safeUid = uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48) || 'driver';
  const suffix = isAdminRecord ? 'adm' : 'std';
  return `${safeUid}_${mapId}_${suffix}`.slice(0, 80);
}

export interface UserProfilePayloadInput {
  displayName: string;
  bio?: string;
  email?: string;
  avatarId?: string;
  customAvatarDataUrl?: string | null;
  selectedVehicle: string;
  selectedMap: string;
  bodyColor: string;
  secondaryColor: string;
  graphicsPreset: string;
  bestTopSpeedKmh: number;
  totalDistanceKm: number;
  bestDriftScore: number;
  playtimeSeconds?: number;
  achievementRank?: string;
  lightSpeedUnlocked?: boolean;
  gold?: number;
  unlockedVehicles?: string[];
  ownedShopItems?: string[];
  activeTheme?: string;
  adminUnlocked: boolean;
  hyperdriverX14Unlocked: boolean;
  numericId?: string;
  emailVerified?: boolean;
}

export function buildUserProfilePayload(
  uid: string,
  input: UserProfilePayloadInput,
): Omit<CloudUserProfileData, 'createdAt' | 'updatedAt' | 'lastLoginAt'> {
  const cleanSelected =
    sanitizeVehicleId(input.selectedVehicle) === 'super_human' && !input.adminUnlocked
      ? 'european_hypercar'
      : sanitizeVehicleId(input.selectedVehicle);
  const cleanUnlocked = sanitizeVehicleList(input.unlockedVehicles).filter(
    (v) => Boolean(input.adminUnlocked) || v !== 'super_human',
  );
  const bestTopSpeedKmh = sanitizeMetric(input.bestTopSpeedKmh, MAX_CLOUD_SPEED_KMH);
  const totalDistanceKm = sanitizeMetric(input.totalDistanceKm, 100_000_000);
  const playtimeSeconds = Math.round(sanitizeMetric(input.playtimeSeconds ?? 0, 100_000_000));
  const lightSpeedUnlocked = Boolean(input.lightSpeedUnlocked);

  return {
    uid: uid.trim(),
    displayName: sanitizeDisplayName(input.displayName),
    bio: sanitizeBio(input.bio),
    email: sanitizeEmail(input.email),
    avatarId: sanitizeAvatarId(input.avatarId),
    customAvatarDataUrl: sanitizeAvatarDataUrl(input.customAvatarDataUrl),
    selectedVehicle: cleanSelected,
    selectedMap: sanitizeMapId(input.selectedMap),
    bodyColor: sanitizeHexColor(input.bodyColor, '#ef4444'),
    secondaryColor: sanitizeHexColor(input.secondaryColor, '#f59e0b'),
    graphicsPreset: sanitizeGraphicsPreset(input.graphicsPreset),
    bestTopSpeedKmh,
    totalDistanceKm,
    bestDriftScore: Math.round(sanitizeMetric(input.bestDriftScore, 100_000_000)),
    playtimeSeconds,
    achievementRank: sanitizeRankName(input.achievementRank),
    lightSpeedUnlocked,
    overallScore: computeOverallScore(bestTopSpeedKmh, totalDistanceKm, playtimeSeconds),
    gold: Math.round(sanitizeMetric(input.gold ?? 0, 1_000_000_000)),
    unlockedVehicles: cleanUnlocked,
    ownedShopItems: sanitizeShopItemList(input.ownedShopItems),
    activeTheme: sanitizeThemeId(input.activeTheme),
    adminUnlocked: Boolean(input.adminUnlocked),
    hyperdriverX14Unlocked: Boolean(input.hyperdriverX14Unlocked),
  };
}

export interface LeaderboardPayloadInput {
  driverName: string;
  avatarId?: string;
  customAvatarDataUrl?: string | null;
  vehicleId: string;
  mapId: string;
  topSpeedKmh: number;
  bestDriftScore: number;
  totalDistanceKm: number;
  playtimeSeconds?: number;
  achievementRank?: string;
  unlockedVehicles?: string[];
  lightSpeedUnlocked?: boolean;
  isAdminRecord: boolean;
}

export function buildLeaderboardPayload(
  ownerId: string,
  input: LeaderboardPayloadInput,
): Omit<CloudLeaderboardEntryData, 'id' | 'createdAt' | 'updatedAt'> {
  const topSpeedKmh = Math.round(sanitizeMetric(input.topSpeedKmh, MAX_CLOUD_SPEED_KMH));
  const totalDistanceKm = sanitizeMetric(input.totalDistanceKm, 100_000_000);
  const playtimeSeconds = Math.round(sanitizeMetric(input.playtimeSeconds ?? 0, 100_000_000));
  const cleanUnlocked = sanitizeVehicleList(input.unlockedVehicles).filter(
    (v) => Boolean(input.isAdminRecord) || v !== 'super_human',
  );

  return {
    ownerId: ownerId.trim(),
    driverName: sanitizeDisplayName(input.driverName),
    avatarId: sanitizeAvatarId(input.avatarId),
    customAvatarDataUrl: sanitizeAvatarDataUrl(input.customAvatarDataUrl),
    vehicleId: sanitizeVehicleId(input.vehicleId),
    mapId: sanitizeMapId(input.mapId),
    topSpeedKmh,
    bestDriftScore: Math.round(sanitizeMetric(input.bestDriftScore, 100_000_000)),
    totalDistanceKm,
    playtimeSeconds,
    achievementRank: sanitizeRankName(input.achievementRank),
    unlockedVehicles: cleanUnlocked,
    lightSpeedUnlocked: Boolean(input.lightSpeedUnlocked),
    overallScore: computeOverallScore(topSpeedKmh, totalDistanceKm, playtimeSeconds),
    isAdminRecord: Boolean(input.isAdminRecord),
  };
}

interface GisTokenResponse {
  access_token?: string;
  error?: string;
  error_description?: string;
}

interface GisGlobal {
  accounts?: {
    oauth2?: {
      initTokenClient: (config: {
        client_id: string;
        scope: string;
        prompt?: string;
        callback: (resp: GisTokenResponse) => void;
        error_callback?: (err: { type?: string; message?: string }) => void;
      }) => { requestAccessToken: (override?: { prompt?: string }) => void };
    };
  };
}

let gisLoadPromise: Promise<boolean> | null = null;

export function isCapacitorNative(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as unknown as {
    Capacitor?: {
      isNativePlatform?: () => boolean;
      getPlatform?: () => string;
    };
  };
  if (typeof w.Capacitor?.isNativePlatform === 'function') {
    try {
      return Boolean(w.Capacitor.isNativePlatform());
    } catch {
      // fallback to platform check
    }
  }
  const platform = typeof w.Capacitor?.getPlatform === 'function' ? w.Capacitor.getPlatform() : '';
  return platform === 'android' || platform === 'ios';
}

export function isAndroidWebView(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as unknown as {
    ReactNativeWebView?: unknown;
    AndroidBridge?: unknown;
    Android?: unknown;
    webkit?: { messageHandlers?: unknown };
  };
  if (w.ReactNativeWebView || w.AndroidBridge || w.Android) {
    return true;
  }
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  if (!/Android/i.test(ua)) return false;
  // Standard Android WebView markers (; wv), WebView, or Version/X.X Chrome/Y.Y Mobile)
  if (/;\s*wv\)|WebView|Version\/[\d.]+.*Chrome\/[\d.]+/i.test(ua)) {
    return true;
  }
  // Standalone APK wrappers often strip window.chrome
  if (!('chrome' in window) && /Mobile/i.test(ua)) {
    return true;
  }
  return false;
}

export function isEmbeddedApkRuntime(): boolean {
  return isCapacitorNative() || isAndroidWebView();
}

function extractAuthErrorCode(err: unknown): string {
  if (err && typeof err === 'object' && 'code' in err) {
    const code = (err as { code?: unknown }).code;
    if (typeof code === 'string' && code.trim()) {
      return code.trim();
    }
  }
  const raw = err instanceof Error ? err.message : String(err);
  const match = raw.match(/\(?(auth\/[a-z0-9-]+)\)?/i);
  return match ? match[1].toLowerCase() : '';
}

function isStorageRestrictedContext(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (window.self !== window.top) return true;
  } catch {
    return true;
  }
  try {
    const k = '__hd_ss_test__';
    window.sessionStorage.setItem(k, '1');
    window.sessionStorage.removeItem(k);
  } catch {
    return true;
  }
  return false;
}

function ensureGisScriptLoaded(timeoutMs = 6000): Promise<boolean> {
  if (typeof window === 'undefined' || !FIREBASE_OAUTH_CLIENT_ID) {
    return Promise.resolve(false);
  }
  const existing = (window as unknown as { google?: GisGlobal }).google;
  if (existing?.accounts?.oauth2?.initTokenClient) {
    return Promise.resolve(true);
  }
  if (gisLoadPromise) return gisLoadPromise;
  gisLoadPromise = new Promise<boolean>((resolve) => {
    const scriptId = 'hd-google-gis-sdk';
    const prev = document.getElementById(scriptId) as HTMLScriptElement | null;
    const timer = window.setTimeout(() => {
      gisLoadPromise = null;
      resolve(false);
    }, timeoutMs);
    const done = (ok: boolean) => {
      window.clearTimeout(timer);
      if (!ok) gisLoadPromise = null;
      resolve(ok);
    };
    if (prev) {
      prev.addEventListener('load', () => done(true), { once: true });
      prev.addEventListener('error', () => done(false), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.id = scriptId;
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => {
      const g = (window as unknown as { google?: GisGlobal }).google;
      done(Boolean(g?.accounts?.oauth2?.initTokenClient));
    };
    script.onerror = () => done(false);
    document.head.appendChild(script);
  });
  return gisLoadPromise;
}

async function signInWithGoogleViaGis(): Promise<User> {
  const loaded = await ensureGisScriptLoaded();
  const g = (window as unknown as { google?: GisGlobal }).google;
  if (!loaded || !g?.accounts?.oauth2?.initTokenClient || !FIREBASE_OAUTH_CLIENT_ID) {
    throw new Error('gis-unavailable');
  }
  const accessToken = await new Promise<string>((resolve, reject) => {
    const client = g.accounts!.oauth2!.initTokenClient({
      client_id: FIREBASE_OAUTH_CLIENT_ID,
      scope: 'openid email profile',
      prompt: 'select_account',
      callback: (resp) => {
        if (resp.access_token) {
          resolve(resp.access_token);
        } else if (resp.error === 'popup_closed_by_user' || resp.error === 'access_denied') {
          reject(new Error('auth/popup-closed-by-user'));
        } else {
          reject(new Error(resp.error_description || resp.error || 'gis-no-token'));
        }
      },
      error_callback: (err) => {
        if (err?.type === 'popup_closed') {
          reject(new Error('auth/popup-closed-by-user'));
        } else if (err?.type === 'popup_failed_to_open') {
          reject(new Error('auth/popup-blocked'));
        } else {
          reject(new Error(err?.message || err?.type || 'gis-error'));
        }
      },
    });
    client.requestAccessToken({ prompt: 'select_account' });
  });
  const credential = GoogleAuthProvider.credential(null, accessToken);
  const result = await signInWithCredential(auth, credential);
  return result.user;
}

export function formatGoogleAuthError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  const code = extractAuthErrorCode(err);
  const lower = `${code} ${raw}`.toLowerCase();
  if (lower.includes('popup-closed-by-user') || lower.includes('cancelled-popup-request')) {
    return 'popup-closed-by-user';
  }
  if (
    lower.includes('apk-webview-google-blocked') ||
    lower.includes('the requested action is invalid') ||
    lower.includes('invalid-action')
  ) {
    return 'Đăng nhập Google popup không hoạt động trong bản APK WebView ("The requested action is invalid"). Vui lòng dùng tab "Email & Mật khẩu" (hoạt động ổn định 100% trong APK) hoặc đăng nhập Google trên trình duyệt Chrome.';
  }
  if (lower.includes('missing initial state') || lower.includes('missing-initial-state')) {
    return 'Trình duyệt đang chặn sessionStorage (lỗi trạng thái OAuth). Hãy dùng tab "Email & Mật khẩu" hoặc mở bằng trình duyệt Chrome.';
  }
  if (lower.includes('popup-blocked')) {
    return 'Trình duyệt đã chặn cửa sổ đăng nhập Google. Vui lòng dùng "Email & Mật khẩu" hoặc cho phép popup.';
  }
  if (lower.includes('web-storage-unsupported') || lower.includes('operation-not-supported-in-this-environment')) {
    return 'Trình duyệt không hỗ trợ lưu phiên OAuth Google tại đây. Vui lòng dùng "Email & Mật khẩu" hoặc chơi ngay ở chế độ Khách.';
  }
  if (lower.includes('unauthorized-domain') || lower.includes('origin_mismatch')) {
    return 'Tên miền hiện tại chưa được cấp phép OAuth Google. Vui lòng dùng "Email & Mật khẩu" hoặc mở địa chỉ web chính thức của game.';
  }
  if (lower.includes('operation-not-allowed')) {
    return 'Đăng nhập Google chưa được bật trong Firebase Console (Authentication → Sign-in method → Google). Vui lòng bật hoặc dùng Email & Mật khẩu.';
  }
  if (lower.includes('network-request-failed')) {
    return 'Mất kết nối mạng khi đăng nhập Google. Vui lòng kiểm tra internet rồi thử lại.';
  }
  if (lower.includes('invalid-api-key') || lower.includes('app-not-authorized')) {
    return 'Cấu hình khóa Firebase chưa hợp lệ cho môi trường này. Vui lòng kiểm tra Firebase Console.';
  }
  const suffix = code ? ` (${code})` : '';
  return `Không thể hoàn tất đăng nhập Google trong môi trường này${suffix}. Bạn có thể chuyển sang tab "Email & Mật khẩu".`;
}

export function formatEmailAuthError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  const code = extractAuthErrorCode(err);
  const lower = `${code} ${raw}`.toLowerCase();
  if (lower.includes('invalid-email') || lower.includes('missing-email')) {
    return 'Địa chỉ email không hợp lệ. Vui lòng nhập đúng định dạng (vd: ten@gmail.com).';
  }
  if (lower.includes('missing-password')) {
    return 'Vui lòng nhập mật khẩu.';
  }
  if (
    lower.includes('user-not-found') ||
    lower.includes('invalid-credential') ||
    lower.includes('wrong-password')
  ) {
    return 'Email hoặc mật khẩu chưa đúng. Nếu chưa có tài khoản, hãy chuyển sang "Đăng ký".';
  }
  if (lower.includes('email-already-in-use')) {
    return 'Email này đã được đăng ký trước đó. Vui lòng chuyển sang "Đăng nhập" hoặc dùng "Quên mật khẩu".';
  }
  if (lower.includes('weak-password')) {
    return 'Mật khẩu quá yếu. Vui lòng nhập tối thiểu 6 ký tự.';
  }
  if (lower.includes('user-disabled')) {
    return 'Tài khoản này đã bị tạm khóa.';
  }
  if (lower.includes('too-many-requests')) {
    return 'Quá nhiều lần thử liên tiếp. Vui lòng chờ vài phút rồi thử lại.';
  }
  if (lower.includes('operation-not-allowed') || lower.includes('admin-restricted-operation')) {
    return 'Đăng nhập Email/Mật khẩu chưa được bật trong Firebase Console (Authentication → Sign-in method → Email/Password).';
  }
  if (lower.includes('network-request-failed')) {
    return 'Mất kết nối mạng. Vui lòng kiểm tra Wi-Fi / 4G rồi thử lại.';
  }
  if (lower.includes('invalid-api-key') || lower.includes('app-not-authorized')) {
    return 'Cấu hình Firebase Auth chưa hợp lệ cho bản build này.';
  }
  if (lower.includes('internal-error') || lower.includes('invalid-action')) {
    return 'Máy chủ xác thực gặp lỗi tạm thời. Vui lòng thử lại sau ít giây.';
  }
  const suffix = code ? ` (${code})` : '';
  return `Không thể hoàn tất đăng nhập Email${suffix}. Vui lòng kiểm tra lại thông tin và kết nối mạng.`;
}

export function isValidEmailFormat(email: string): boolean {
  const clean = email.trim();
  if (!clean || clean.length > 254) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean);
}

export function preloadGoogleSignIn(): void {
  // Never preload GIS inside Capacitor/Android WebView to avoid accounts.google.com/gsi/transform trap
  if (!isEmbeddedApkRuntime() && isStorageRestrictedContext()) {
    void ensureGisScriptLoaded();
  }
}

export async function signInWithEmail(email: string, password: string): Promise<User> {
  const cleanEmail = email.trim();
  if (!isValidEmailFormat(cleanEmail)) {
    throw new Error('auth/invalid-email');
  }
  if (!password) {
    throw new Error('auth/missing-password');
  }
  const result = await signInWithEmailAndPassword(auth, cleanEmail, password);
  return result.user;
}

export async function registerWithEmail(
  email: string,
  password: string,
  displayName: string,
): Promise<{ user: User; verificationSent: boolean }> {
  const cleanEmail = email.trim();
  if (!isValidEmailFormat(cleanEmail)) {
    throw new Error('auth/invalid-email');
  }
  if (!password || password.length < 6) {
    throw new Error('auth/weak-password');
  }
  const cleanName = sanitizeDisplayName(displayName);
  const result = await createUserWithEmailAndPassword(auth, cleanEmail, password);
  if (cleanName) {
    try {
      await updateProfile(result.user, { displayName: cleanName });
    } catch {
      // non-fatal; Firestore profile stores displayName as well
    }
  }
  let verificationSent = false;
  try {
    await sendEmailVerification(result.user);
    verificationSent = true;
  } catch {
    verificationSent = false;
  }
  return { user: result.user, verificationSent };
}

export async function sendPasswordReset(email: string): Promise<void> {
  const cleanEmail = email.trim();
  if (!isValidEmailFormat(cleanEmail)) {
    throw new Error('auth/invalid-email');
  }
  await sendPasswordResetEmail(auth, cleanEmail);
}

export async function sendAccountVerificationEmail(): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('auth/user-not-found');
  }
  await sendEmailVerification(currentUser);
}

export async function reloadAndCheckEmailVerified(): Promise<boolean> {
  const currentUser = auth.currentUser;
  if (!currentUser) return false;
  await reload(currentUser);
  if (currentUser.emailVerified) {
    try {
      await currentUser.getIdToken(true);
    } catch {
      // ignore token refresh failure
    }
  }
  return Boolean(currentUser.emailVerified);
}

let lastPresenceWriteMs = 0;

export async function heartbeatUserPresence(
  uid: string,
  online = true,
  force = false,
  numericId?: string,
  emailVerified?: boolean,
): Promise<void> {
  const now = Date.now();
  if (!force && online && now - lastPresenceWriteMs < 60_000) return;
  lastPresenceWriteMs = now;
  const docRef = doc(db, 'users', uid);
  try {
    const patch: Record<string, unknown> = {
      online: Boolean(online),
      lastSeenAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (typeof emailVerified === 'boolean') {
      patch.emailVerified = emailVerified;
    }
    if (numericId && /^[1-9]\d{9}$/.test(numericId)) {
      patch.numericId = numericId;
    }
    await updateDoc(docRef, patch);
  } catch {
    // non-fatal best-effort presence update
  }
}

export function hasPasswordProvider(user: User | null | undefined): boolean {
  if (!user) return false;
  return user.providerData.some((p) => p.providerId === 'password');
}

export function formatPasswordUpdateError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  const code = extractAuthErrorCode(err);
  const lower = `${code} ${raw}`.toLowerCase();
  if (lower.includes('weak-password')) {
    return 'Mật khẩu quá yếu. Vui lòng nhập tối thiểu 6 ký tự.';
  }
  if (lower.includes('wrong-password') || lower.includes('invalid-credential')) {
    return 'Mật khẩu hiện tại chưa chính xác.';
  }
  if (lower.includes('requires-recent-login')) {
    return 'Phiên đăng nhập đã cũ. Vui lòng đăng xuất rồi đăng nhập lại (hoặc bấm "Gửi email đặt lại mật khẩu").';
  }
  if (lower.includes('provider-already-linked')) {
    return 'Tài khoản này đã được liên kết mật khẩu trước đó. Vui lòng nhập mật khẩu hiện tại để đổi.';
  }
  if (lower.includes('email-already-in-use') || lower.includes('credential-already-in-use')) {
    return 'Email này đã gắn với một tài khoản khác.';
  }
  if (lower.includes('operation-not-allowed')) {
    return 'Phương thức Email/Password chưa được bật trong Firebase Console (Authentication → Sign-in method → Email/Password).';
  }
  if (lower.includes('network-request-failed')) {
    return 'Mất kết nối mạng. Vui lòng kiểm tra internet rồi thử lại.';
  }
  const suffix = code ? ` (${code})` : '';
  return `Không thể cập nhật mật khẩu${suffix}. Vui lòng thử lại.`;
}

export async function setOrUpdateAccountPassword(
  newPassword: string,
  currentPassword?: string,
): Promise<{ ok: boolean; mode: 'linked' | 'updated'; message: string }> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('auth/user-not-found');
  }
  const userEmail = currentUser.email?.trim();
  if (!userEmail) {
    throw new Error('auth/missing-email');
  }
  if (!newPassword || newPassword.length < 6) {
    throw new Error('auth/weak-password');
  }
  if (!hasPasswordProvider(currentUser)) {
    const cred = EmailAuthProvider.credential(userEmail, newPassword);
    await linkWithCredential(currentUser, cred);
    return {
      ok: true,
      mode: 'linked',
      message: 'Đã thiết lập mật khẩu thành công! Giờ bạn có thể đăng nhập bằng Gmail này và mật khẩu trên cả bản APK lẫn Web.',
    };
  }
  if (currentPassword) {
    const cred = EmailAuthProvider.credential(userEmail, currentPassword);
    await reauthenticateWithCredential(currentUser, cred);
  }
  await updatePassword(currentUser, newPassword);
  return {
    ok: true,
    mode: 'updated',
    message: 'Đã đổi mật khẩu thành công!',
  };
}

export async function signInWithGoogle(preferSafeMode = false): Promise<User> {
  const tryGisFirst = preferSafeMode && !isEmbeddedApkRuntime();

  if (tryGisFirst) {
    try {
      return await signInWithGoogleViaGis();
    } catch (gisErr) {
      const msg = gisErr instanceof Error ? gisErr.message : String(gisErr);
      if (msg.includes('popup-closed-by-user')) {
        throw gisErr;
      }
      if (!msg.includes('gis-unavailable')) {
        throw gisErr;
      }
    }
  }

  try {
    const result = await signInWithPopup(auth, googleProvider);
    return result.user;
  } catch (popupErr) {
    const msg = popupErr instanceof Error ? popupErr.message : String(popupErr);
    if (msg.includes('popup-closed-by-user')) {
      throw popupErr;
    }
    const shouldFallbackToGis =
      !tryGisFirst &&
      !isEmbeddedApkRuntime() &&
      isStorageRestrictedContext() &&
      (msg.includes('missing-initial-state') ||
        msg.toLowerCase().includes('missing initial state') ||
        msg.includes('popup-blocked') ||
        msg.includes('web-storage-unsupported') ||
        msg.includes('operation-not-supported-in-this-environment'));
    if (shouldFallbackToGis) {
      return await signInWithGoogleViaGis();
    }
    throw popupErr;
  }
}

export async function signOutGoogle(): Promise<void> {
  await signOut(auth);
}

const FIRESTORE_OP_TIMEOUT_MS = 9000;

async function withFirestoreTimeout<T>(promise: Promise<T>, label: string, ms = FIRESTORE_OP_TIMEOUT_MS): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

const ADMIN_ACCESS_CACHE_TTL_MS = 60_000;
const adminAccessCache = new Map<string, { allowed: boolean; expMs: number }>();

export function clearAdminAccessCache(uid?: string): void {
  if (uid) {
    adminAccessCache.delete(uid);
  } else {
    adminAccessCache.clear();
  }
}

export async function verifyOwnerAdminAccess(
  uid: string,
  emailVerified = false,
): Promise<boolean> {
  const cleanUid = (uid ?? '').trim();
  if (!cleanUid || !emailVerified || !/^[a-zA-Z0-9_-]{3,80}$/.test(cleanUid)) {
    return false;
  }
  const cached = adminAccessCache.get(cleanUid);
  if (cached && cached.expMs > Date.now()) {
    return cached.allowed;
  }
  try {
    await withFirestoreTimeout(
      getDoc(doc(db, 'adminAccess', cleanUid)),
      'verifyOwnerAdminAccess',
      6000,
    );
    adminAccessCache.set(cleanUid, {
      allowed: true,
      expMs: Date.now() + ADMIN_ACCESS_CACHE_TTL_MS,
    });
    return true;
  } catch (err) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code ?? '')
        : '';
    if (code === 'permission-denied') {
      adminAccessCache.set(cleanUid, {
        allowed: false,
        expMs: Date.now() + ADMIN_ACCESS_CACHE_TTL_MS,
      });
    }
    return false;
  }
}

export async function loadCloudProfile(uid: string): Promise<CloudUserProfileData | null> {
  const path = `users/${uid}`;
  try {
    const snap = await withFirestoreTimeout(getDoc(doc(db, 'users', uid)), 'loadCloudProfile');
    if (!snap.exists()) return null;
    return snap.data() as CloudUserProfileData;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveCloudProfile(
  uid: string,
  input: UserProfilePayloadInput,
  options?: {
    allowGoldSpend?: boolean;
    existingProfile?: CloudUserProfileData | null;
    isOwnerAdmin?: boolean;
  },
): Promise<CloudUserProfileData> {
  const path = `users/${uid}`;
  const docRef = doc(db, 'users', uid);
  try {
    const knownExisting =
      options?.existingProfile &&
      options.existingProfile.uid === uid &&
      options.existingProfile.createdAt instanceof Timestamp
        ? options.existingProfile
        : null;
    const existingData: Partial<CloudUserProfileData> | null = knownExisting
      ? knownExisting
      : await withFirestoreTimeout(getDoc(docRef), 'saveCloudProfile:get').then((snap) =>
          snap.exists() ? (snap.data() as Partial<CloudUserProfileData>) : null,
        );
    const sanitized = buildUserProfilePayload(uid, input);
    const mergedUnlocked = sanitizeVehicleList([
      ...(existingData?.unlockedVehicles ?? []),
      ...sanitized.unlockedVehicles,
    ]).filter((v) => sanitized.adminUnlocked || v !== 'super_human');
    const mergedShop = sanitizeShopItemList([
      ...(existingData?.ownedShopItems ?? []),
      ...sanitized.ownedShopItems,
    ]);
    const nextBestTopSpeed = Math.max(
      sanitized.bestTopSpeedKmh,
      Number(existingData?.bestTopSpeedKmh ?? 0),
    );
    const nextTotalDist = Math.max(
      sanitized.totalDistanceKm,
      Number(existingData?.totalDistanceKm ?? 0),
    );
    const nextPlaytime = Math.max(
      sanitized.playtimeSeconds,
      Number(existingData?.playtimeSeconds ?? 0),
    );
    const nextCustomAvatar =
      input.customAvatarDataUrl === null
        ? null
        : input.customAvatarDataUrl !== undefined
          ? sanitized.customAvatarDataUrl
          : sanitizeAvatarDataUrl(existingData?.customAvatarDataUrl);

    const resolvedEmailVerified =
      auth.currentUser && auth.currentUser.uid === uid
        ? Boolean(auth.currentUser.emailVerified)
        : Boolean(input.emailVerified ?? existingData?.emailVerified);
    const resolvedOwnerAdmin =
      typeof options?.isOwnerAdmin === 'boolean'
        ? options.isOwnerAdmin && resolvedEmailVerified
        : await verifyOwnerAdminAccess(uid, resolvedEmailVerified);
    const resolvedNumericId = resolveNumericPlayerId(
      resolvedOwnerAdmin,
      input.numericId || existingData?.numericId,
    );

    const merged: CloudUserProfileData = {
      ...sanitized,
      bio: sanitized.bio !== undefined ? sanitized.bio : sanitizeBio(existingData?.bio),
      email: sanitized.email || sanitizeEmail(existingData?.email),
      customAvatarDataUrl: nextCustomAvatar,
      bestTopSpeedKmh: nextBestTopSpeed,
      totalDistanceKm: nextTotalDist,
      bestDriftScore: Math.max(sanitized.bestDriftScore, Number(existingData?.bestDriftScore ?? 0)),
      playtimeSeconds: nextPlaytime,
      achievementRank: sanitized.achievementRank || sanitizeRankName(existingData?.achievementRank),
      lightSpeedUnlocked: Boolean(sanitized.lightSpeedUnlocked || existingData?.lightSpeedUnlocked),
      overallScore: computeOverallScore(nextBestTopSpeed, nextTotalDist, nextPlaytime),
      gold: options?.allowGoldSpend
        ? sanitized.gold
        : Math.max(sanitized.gold, Number(existingData?.gold ?? 0)),
      unlockedVehicles: mergedUnlocked,
      ownedShopItems: mergedShop,
      adminUnlocked: Boolean(sanitized.adminUnlocked),
      hyperdriverX14Unlocked: Boolean(
        sanitized.hyperdriverX14Unlocked ||
          existingData?.hyperdriverX14Unlocked ||
          mergedUnlocked.includes('hyperdriver_x14'),
      ),
      numericId: resolvedNumericId,
      emailVerified: resolvedEmailVerified,
      online: true,
      lastSeenAt: serverTimestamp(),
      lastLoginAt: serverTimestamp(),
      createdAt: existingData?.createdAt instanceof Timestamp ? existingData.createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await withFirestoreTimeout(setDoc(docRef, merged), 'saveCloudProfile:set');
    return merged;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function searchRegisteredUsers(queryStr = ''): Promise<CloudUserProfileData[]> {
  const path = 'users';
  try {
    const q = query(collection(db, 'users'), limit(100));
    const snap = await getDocs(q);
    const needle = queryStr.trim().toLowerCase();
    const list = snap.docs.map((d) => d.data() as CloudUserProfileData);
    if (!needle) return list;
    return list.filter((u) => {
      const name = (u.displayName ?? '').toLowerCase();
      const uid = (u.uid ?? '').toLowerCase();
      const email = (u.email ?? '').toLowerCase();
      const numId = (u.numericId ?? '').toLowerCase();
      return name.includes(needle) || uid.includes(needle) || email.includes(needle) || numId.includes(needle);
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function adminGiftToUser(
  targetUid: string,
  gift: { vehicleId?: VehicleStyleId; goldAmount?: number },
): Promise<void> {
  if (gift.vehicleId === 'super_human') {
    throw new Error('Super Human is strictly Admin-exclusive and cannot be gifted.');
  }
  const path = `users/${targetUid}`;
  const docRef = doc(db, 'users', targetUid);
  try {
    const snap = await getDoc(docRef);
    if (!snap.exists()) {
      throw new Error('Recipient account not found in database.');
    }
    const prev = snap.data() as Partial<CloudUserProfileData>;
    const prevVehicles = sanitizeVehicleList(prev.unlockedVehicles);
    const nextVehicles =
      gift.vehicleId && !prevVehicles.includes(gift.vehicleId)
        ? [...prevVehicles, gift.vehicleId].slice(0, 16)
        : prevVehicles;
    const prevGold = Number(prev.gold ?? 0);
    const nextGold = Math.min(1_000_000_000, prevGold + Math.max(0, Math.round(gift.goldAmount ?? 0)));
    const nextX14 = Boolean(prev.hyperdriverX14Unlocked || gift.vehicleId === 'hyperdriver_x14');

    await updateDoc(docRef, {
      gold: nextGold,
      unlockedVehicles: nextVehicles,
      hyperdriverX14Unlocked: nextX14,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function adminSetCloudLightSpeed(targetUid: string, unlocked: boolean): Promise<void> {
  const path = `users/${targetUid}`;
  const docRef = doc(db, 'users', targetUid);
  try {
    const snap = await getDoc(docRef);
    if (!snap.exists()) {
      throw new Error('Target account not found in Firestore.');
    }
    await updateDoc(docRef, {
      lightSpeedUnlocked: Boolean(unlocked),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function adminSetUserAdminRole(targetUid: string, granted: boolean): Promise<void> {
  const path = `users/${targetUid}`;
  const docRef = doc(db, 'users', targetUid);
  try {
    const snap = await getDoc(docRef);
    if (!snap.exists()) {
      throw new Error('Target account not found in Firestore.');
    }
    await updateDoc(docRef, {
      grantedAdmin: Boolean(granted),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function submitLeaderboardRecord(
  uid: string,
  input: LeaderboardPayloadInput,
  options?: { existingEntry?: CloudLeaderboardEntryData | null },
): Promise<CloudLeaderboardEntryData> {
  const mapId = sanitizeMapId(input.mapId);
  const entryId = buildLeaderboardDocId(uid, mapId, Boolean(input.isAdminRecord));
  const path = `leaderboard/${entryId}`;
  const docRef = doc(db, 'leaderboard', entryId);
  try {
    const knownPrev =
      options?.existingEntry &&
      options.existingEntry.id === entryId &&
      options.existingEntry.createdAt instanceof Timestamp
        ? options.existingEntry
        : null;
    const prev: Partial<CloudLeaderboardEntryData> | null = knownPrev
      ? knownPrev
      : await withFirestoreTimeout(getDoc(docRef), 'submitLeaderboardRecord:get').then((snap) =>
          snap.exists() ? (snap.data() as Partial<CloudLeaderboardEntryData>) : null,
        );
    const clean = buildLeaderboardPayload(uid, input);
    const nextTopSpeed = Math.max(clean.topSpeedKmh, Number(prev?.topSpeedKmh ?? 0));
    const nextDrift = Math.max(clean.bestDriftScore, Number(prev?.bestDriftScore ?? 0));
    const nextDist = Math.max(clean.totalDistanceKm, Number(prev?.totalDistanceKm ?? 0));
    const nextPlaytime = Math.max(clean.playtimeSeconds ?? 0, Number(prev?.playtimeSeconds ?? 0));
    const nextVehicle =
      clean.topSpeedKmh >= Number(prev?.topSpeedKmh ?? 0)
        ? clean.vehicleId
        : sanitizeVehicleId(String(prev?.vehicleId ?? clean.vehicleId));
    const nextUnlocked = sanitizeVehicleList([
      ...(prev?.unlockedVehicles ?? []),
      ...(clean.unlockedVehicles ?? []),
    ]).filter((v) => Boolean(clean.isAdminRecord) || v !== 'super_human');
    const nextCustomAvatar =
      input.customAvatarDataUrl === null
        ? null
        : input.customAvatarDataUrl !== undefined
          ? clean.customAvatarDataUrl
          : sanitizeAvatarDataUrl(prev?.customAvatarDataUrl);

    const payload = {
      ...clean,
      customAvatarDataUrl: nextCustomAvatar,
      vehicleId: nextVehicle,
      topSpeedKmh: nextTopSpeed,
      bestDriftScore: nextDrift,
      totalDistanceKm: nextDist,
      playtimeSeconds: nextPlaytime,
      unlockedVehicles: nextUnlocked,
      lightSpeedUnlocked: Boolean(clean.lightSpeedUnlocked || prev?.lightSpeedUnlocked),
      overallScore: computeOverallScore(nextTopSpeed, nextDist, nextPlaytime),
      createdAt: prev?.createdAt instanceof Timestamp ? prev.createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await withFirestoreTimeout(setDoc(docRef, payload), 'submitLeaderboardRecord:set');
    return {
      id: entryId,
      ...payload,
      createdAt:
        prev?.createdAt instanceof Timestamp ? prev.createdAt : Timestamp.now(),
      updatedAt: Timestamp.now(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export function sortLeaderboardEntries(
  list: CloudLeaderboardEntryData[],
  sortBy: LeaderboardSortField,
): CloudLeaderboardEntryData[] {
  return [...list].sort((a, b) => {
    const valA =
      sortBy === 'topSpeedKmh'
        ? Number(a.topSpeedKmh ?? 0)
        : sortBy === 'totalDistanceKm'
          ? Number(a.totalDistanceKm ?? 0)
          : sortBy === 'playtimeSeconds'
            ? Number(a.playtimeSeconds ?? 0)
            : Number(
                a.overallScore ??
                  computeOverallScore(a.topSpeedKmh, a.totalDistanceKm, a.playtimeSeconds ?? 0),
              );
    const valB =
      sortBy === 'topSpeedKmh'
        ? Number(b.topSpeedKmh ?? 0)
        : sortBy === 'totalDistanceKm'
          ? Number(b.totalDistanceKm ?? 0)
          : sortBy === 'playtimeSeconds'
            ? Number(b.playtimeSeconds ?? 0)
            : Number(
                b.overallScore ??
                  computeOverallScore(b.topSpeedKmh, b.totalDistanceKm, b.playtimeSeconds ?? 0),
              );
    return valB - valA;
  });
}

export async function fetchLeaderboard(
  maxRows = 100,
  sortBy: LeaderboardSortField = 'topSpeedKmh',
): Promise<CloudLeaderboardEntryData[]> {
  const clampedLimit = Math.max(1, Math.min(100, maxRows));
  const path = 'leaderboard';
  try {
    const q = query(
      collection(db, 'leaderboard'),
      orderBy(sortBy, 'desc'),
      limit(clampedLimit),
    );
    const snap = await withFirestoreTimeout(getDocs(q), 'fetchLeaderboard');
    let rows = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<CloudLeaderboardEntryData, 'id'>),
    }));
    // Fallback for legacy leaderboard documents that predate playtimeSeconds / overallScore fields
    if (rows.length === 0 && sortBy !== 'topSpeedKmh') {
      const fallbackQ = query(
        collection(db, 'leaderboard'),
        orderBy('topSpeedKmh', 'desc'),
        limit(clampedLimit),
      );
      const fallbackSnap = await withFirestoreTimeout(getDocs(fallbackQ), 'fetchLeaderboard:fallback');
      rows = sortLeaderboardEntries(
        fallbackSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<CloudLeaderboardEntryData, 'id'>),
        })),
        sortBy,
      );
    }
    return rows;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export interface PendingCloudSyncSnapshot {
  uid: string;
  queuedAtMs: number;
  profileInput: UserProfilePayloadInput;
}

export function enqueuePendingCloudSync(uid: string, profileInput: UserProfilePayloadInput): void {
  if (typeof localStorage === 'undefined') return;
  try {
    const payload: PendingCloudSyncSnapshot = {
      uid,
      queuedAtMs: Date.now(),
      profileInput,
    };
    localStorage.setItem(PENDING_SYNC_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage quota errors
  }
}

export function getPendingCloudSync(): PendingCloudSyncSnapshot | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(PENDING_SYNC_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PendingCloudSyncSnapshot;
    if (!parsed || typeof parsed.uid !== 'string' || !parsed.profileInput) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearPendingCloudSync(): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(PENDING_SYNC_KEY);
  } catch {
    // ignore
  }
}

export async function flushPendingCloudSync(currentUid: string): Promise<CloudUserProfileData | null> {
  const pending = getPendingCloudSync();
  if (!pending || pending.uid !== currentUid) return null;
  const saved = await saveCloudProfile(currentUid, pending.profileInput, { allowGoldSpend: true });
  clearPendingCloudSync();
  return saved;
}
