import React from 'react';
import {
  Coins,
  Flag,
  Map,
  Play,
  RotateCcw,
  Settings,
  ShieldAlert,
  ShoppingBag,
  Sparkles,
  Trophy,
  Wrench,
} from 'lucide-react';
import { getAchievementState } from '../game/achievements';
import {
  getEffectiveHorsepower,
  getEffectiveMaxSpeedKmh,
} from '../game/adminSystem';
import { AVATARS } from '../game/shopData';
import {
  AdminState,
  AvatarId,
  MapId,
  TitleBgStyleId,
  VehicleSpec,
} from '../game/types';
import { MAP_LIST, MAPS_META } from '../game/worldData';
import { AdminNameBadge } from './AdminNameBadge';
import {
  TITLE_BACKGROUND_OPTIONS,
  TitleAnimatedBackground,
} from './TitleAnimatedBackground';

interface TitleScreenProps {
  currentVehicle: VehicleSpec;
  currentMapId: MapId;
  adminState: AdminState;
  isAdminVerified?: boolean;
  playerName: string;
  avatarId: AvatarId;
  customAvatarDataUrl?: string | null;
  gold: number;
  totalDistanceKm?: number;
  titleBg: TitleBgStyleId;
  onSelectTitleBg: (bg: TitleBgStyleId) => void;
  onPlay: () => void;
  onOpenGarage: () => void;
  onOpenShop: () => void;
  onOpenProfile: () => void;
  onOpenMap: () => void;
  onOpenModes: () => void;
  onOpenCloud: () => void;
  onOpenSettings: () => void;
  onRefreshGame?: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  currentVehicle,
  currentMapId,
  adminState,
  isAdminVerified = false,
  playerName,
  avatarId,
  customAvatarDataUrl = null,
  gold,
  totalDistanceKm = 0,
  titleBg,
  onSelectTitleBg,
  onPlay,
  onOpenGarage,
  onOpenShop,
  onOpenProfile,
  onOpenMap,
  onOpenModes,
  onOpenCloud,
  onOpenSettings,
  onRefreshGame,
}) => {
  const [refreshing, setRefreshing] = React.useState(false);
  const displayHp = getEffectiveHorsepower(
    currentVehicle.horsepower,
    adminState.enabled,
    adminState.powerBoosted,
    adminState.speedTier,
  );
  const effMax = getEffectiveMaxSpeedKmh(
    currentVehicle.maxSpeedKmh,
    adminState.enabled,
    adminState.speedTier,
  );
  const displayMax =
    adminState.enabled && adminState.speedTier === 'adminsss'
      ? '90,000,000 (25,000 km/s)'
      : effMax.toLocaleString();
  const tierSpeedBadge =
    adminState.speedTier === 'adminsss'
      ? '25,000 KM/S'
      : adminState.speedTier === 'admins'
        ? '1,000,000 KM/H'
        : '100,000 KM/H';
  const activeMap = MAPS_META[currentMapId];
  const avatar = AVATARS.find((a) => a.id === avatarId) ?? AVATARS[0];
  const activeRank = getAchievementState(totalDistanceKm).activeTier;

  return (
    <div
      data-testid="title-screen"
      className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-4 sm:p-6 bg-gradient-to-r from-zinc-950/90 via-zinc-950/35 to-transparent overflow-hidden"
    >
      <TitleAnimatedBackground styleId={titleBg} />

      {/* Top Bar: Creator + Version + Top-Right Profile */}
      <div className="relative z-10 flex items-center justify-between gap-2 sm:gap-3 pointer-events-auto">
        <div className="flex items-center gap-1.5 sm:gap-2 text-[11px] sm:text-xs font-medium tracking-wider text-zinc-400 min-w-0 overflow-hidden">
          <span className="truncate">Created by MrQQuys</span>
          <span aria-hidden="true" className="shrink-0">·</span>
          <span
            data-testid="app-version-badge"
            className="px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-400/40 text-amber-300 font-mono-tabular text-[10px] font-bold shrink-0"
          >
            v2.4.0 Beta
          </span>
          <span aria-hidden="true" className="hidden sm:inline shrink-0">·</span>
          <span
            className={`hidden sm:inline truncate ${
              currentVehicle.id === 'hyperdriver_x14'
                ? 'text-cyan-300 font-bold'
                : 'text-zinc-200'
            }`}
          >
            {currentVehicle.name}
          </span>
          <span aria-hidden="true" className="hidden sm:inline shrink-0">·</span>
          <span
            className={`hidden sm:inline tabular-nums shrink-0 ${
              currentVehicle.id === 'hyperdriver_x14' ? 'text-cyan-300 font-semibold' : 'hd-accent-text'
            }`}
          >
            {displayHp.toLocaleString()} HP
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {adminState.unlocked && (
            <div
              data-testid="title-admin-badge"
              className={`px-2.5 py-1 rounded border text-[11px] font-semibold tracking-wider hidden sm:flex items-center gap-1.5 ${
                adminState.enabled
                  ? 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                  : 'bg-zinc-900/85 border-zinc-700 text-zinc-300'
              }`}
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>
                {adminState.enabled
                  ? `ADMIN · ${displayHp.toLocaleString()} HP · ${tierSpeedBadge}`
                  : 'ADMIN (OFF)'}
              </span>
            </div>
          )}

          {/* Top-Right Profile Chip */}
          <button
            type="button"
            data-testid="title-profile-chip"
            onClick={onOpenProfile}
            className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-zinc-950/90 hover:bg-zinc-900 border border-zinc-700/85 hover:border-amber-400/60 text-xs cursor-pointer transition-colors shadow-lg"
          >
            {customAvatarDataUrl ? (
              <img
                src={customAvatarDataUrl}
                alt={playerName}
                data-testid="title-custom-avatar-img"
                className="w-6 h-6 rounded-full object-cover border border-cyan-400/70 shrink-0"
              />
            ) : (
              <span
                className="w-6 h-6 rounded-full font-display font-bold text-[10px] flex items-center justify-center shrink-0"
                style={{ backgroundColor: avatar.bgHex, color: avatar.fgHex }}
              >
                {avatar.shortTag}
              </span>
            )}
            <AdminNameBadge
              name={playerName}
              isAdmin={isAdminVerified}
              nameClassName="font-semibold text-white max-w-[115px]"
            />
            {activeRank && (
              <span
                data-testid="title-rank-label"
                className="hidden md:inline text-[10.5px] font-semibold"
                style={{ color: activeRank.accentHex }}
              >
                · {activeRank.name}
              </span>
            )}
            <span className="text-amber-300 font-mono-tabular font-bold flex items-center gap-1 pl-2 border-l border-zinc-800">
              <Coins className="w-3.5 h-3.5" />
              <span>{gold.toLocaleString()}</span>
            </span>
          </button>
        </div>
      </div>

      {/* Main Clean Left Stack: Title + Core Actions (Right column: Shop -> Settings -> Rank) */}
      <div className="relative z-10 my-auto flex items-center justify-between pointer-events-auto">
        <div className="max-w-md">
          <div className="mb-1.5 flex items-center gap-2">
            <svg
              viewBox="0 0 64 32"
              className="w-9 h-4.5 hd-accent-text shrink-0"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M4 26L18 6H42L34 16H58L40 26H4Z"
                fill="currentColor"
                fillOpacity="0.2"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinejoin="round"
              />
              <path d="M14 21H36" stroke="#f8fafc" strokeWidth="2" strokeLinecap="round" />
            </svg>
            <span className="text-[11px] font-semibold uppercase tracking-[0.2em] hd-accent-text">
              Open-World Hypercar Simulator
            </span>
          </div>

          <h1
            className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-white leading-[1.0]"
            style={{ textWrap: 'balance' }}
          >
            HYPERDRIVE
            <span className="block text-xl sm:text-2xl font-semibold text-zinc-300 mt-0.5">
              BEYOND LIMITS
            </span>
          </h1>

          <p
            data-testid="title-slogan"
            className="mt-2.5 text-xs sm:text-sm text-zinc-100 font-medium leading-snug"
          >
            This is where you can best visualize speed...
          </p>
          <div className="mt-1 text-[11px] text-zinc-400">
            {MAP_LIST.length} open worlds · {activeMap.shortName} · Calibrated up to {displayMax} km/h
          </div>

          <div
            data-testid="title-main-actions"
            className="mt-4 flex flex-col gap-2 max-w-[404px]"
          >
            <button
              type="button"
              data-start="true"
              data-testid="title-drive-btn"
              onClick={onPlay}
              className="w-full py-3 px-5 rounded-xl hd-accent-bg hover:brightness-110 active:scale-[0.99] text-zinc-950 font-display font-bold text-base tracking-wide flex items-center justify-center gap-2 transition-all shadow-xl cursor-pointer whitespace-nowrap"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>DRIVE</span>
            </button>

            <div className="grid grid-cols-3 gap-2 items-stretch">
              {/* Left Column: Garage, Map, Modes */}
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  data-testid="title-garage-btn"
                  onClick={onOpenGarage}
                  className="py-2 px-2.5 rounded-xl bg-zinc-950/90 hover:bg-zinc-800 border border-zinc-700/80 text-zinc-100 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Wrench className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>Garage</span>
                </button>
                <button
                  type="button"
                  data-testid="title-map-btn"
                  onClick={onOpenMap}
                  className="py-2 px-2.5 rounded-xl bg-zinc-950/90 hover:bg-zinc-800 border border-zinc-700/80 text-zinc-100 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Map className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>Map</span>
                </button>
                <button
                  type="button"
                  data-testid="title-modes-btn"
                  onClick={onOpenModes}
                  className="py-2 px-2.5 rounded-xl bg-zinc-950/90 hover:bg-zinc-800 border border-cyan-500/45 text-cyan-200 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Flag className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                  <span>Modes</span>
                </button>
              </div>

              {/* Middle Column: Shop and Rank */}
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  data-testid="title-shop-btn"
                  onClick={onOpenShop}
                  className="flex-1 py-2 px-2.5 rounded-xl bg-zinc-950/90 hover:bg-zinc-800 border border-amber-500/45 text-amber-200 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <ShoppingBag className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>Shop</span>
                </button>
                <button
                  type="button"
                  data-testid="title-cloud-btn"
                  onClick={onOpenCloud}
                  className="flex-1 py-2 px-2.5 rounded-xl bg-zinc-950/90 hover:bg-zinc-800 border border-sky-500/45 text-sky-200 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Trophy className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <span>Rank</span>
                </button>
              </div>

              {/* Right Column: Settings + Refresh side by side */}
              <div className="flex gap-1.5 h-full">
                <button
                  type="button"
                  data-testid="title-settings-btn"
                  onClick={onOpenSettings}
                  className="flex-1 h-full py-2 px-1.5 rounded-xl bg-zinc-950/90 hover:bg-zinc-800 border border-zinc-700/80 text-zinc-100 text-[11px] font-semibold flex flex-col items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Settings className="w-4 h-4 text-zinc-300 shrink-0" />
                  <span className="truncate">Settings</span>
                </button>
                <button
                  type="button"
                  data-testid="title-refresh-btn"
                  aria-label="Refresh Game"
                  title="Làm mới / Reset game"
                  onClick={() => {
                    if (refreshing) return;
                    setRefreshing(true);
                    if (onRefreshGame) {
                      onRefreshGame();
                    } else {
                      window.location.reload();
                    }
                  }}
                  className="flex-1 h-full py-2 px-1.5 rounded-xl bg-zinc-950/90 hover:bg-zinc-800 border border-emerald-500/45 text-emerald-200 text-[11px] font-semibold flex flex-col items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <RotateCcw
                    className={`w-4 h-4 text-emerald-400 shrink-0 ${refreshing ? 'animate-spin' : ''}`}
                  />
                  <span className="truncate">Refresh</span>
                </button>
              </div>
            </div>

            {/* Animated Background Selector */}
            <div
              data-testid="title-bg-selector"
              className="mt-1 p-2 rounded-xl bg-zinc-950/88 border border-zinc-800/90 space-y-1.5"
            >
              <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                <span className="flex items-center gap-1 text-zinc-300">
                  <Sparkles className="w-3 h-3 text-cyan-400" />
                  <span>Background</span>
                </span>
                <span className="text-cyan-300">
                  {TITLE_BACKGROUND_OPTIONS.find((b) => b.id === titleBg)?.label ?? 'Cyber Grid'}
                </span>
              </div>
              <div className="grid grid-cols-5 gap-1">
                {TITLE_BACKGROUND_OPTIONS.map((opt) => {
                  const active = opt.id === titleBg;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      data-testid={`title-bg-${opt.id}`}
                      aria-label={`Background ${opt.label}`}
                      title={opt.label}
                      onClick={() => onSelectTitleBg(opt.id)}
                      className={`py-1.5 px-1 rounded-lg border text-[9px] font-bold flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors ${
                        active
                          ? 'bg-cyan-500/20 border-cyan-400 text-white'
                          : 'bg-zinc-900/90 border-zinc-800 text-zinc-400 hover:border-zinc-600'
                      }`}
                    >
                      <span className={`w-3.5 h-1.5 rounded-sm ${opt.swatchClass}`} />
                      <span className="truncate w-full text-center leading-none">
                        {opt.label.split(' ')[0]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Hint Bar */}
      <div className="relative z-10 flex items-center justify-between text-[11px] text-zinc-400">
        <span>
          WASD Drive · Space Handbrake · Shift/N Nitro · C Camera · F Exit/Enter Car · R Reset · Esc Pause
        </span>
        <span className="hidden sm:inline text-zinc-500">v2.4.0 Beta</span>
      </div>
    </div>
  );
};
