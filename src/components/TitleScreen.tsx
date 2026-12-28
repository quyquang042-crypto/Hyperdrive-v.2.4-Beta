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
      ? '25,000 km/s'
      : `${effMax.toLocaleString()} km/h`;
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
      className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between px-3 sm:px-5 py-2.5 sm:py-3.5 overflow-hidden select-none"
    >
      <TitleAnimatedBackground styleId={titleBg} />

      {/* Top Bar: Version + Vehicle Spec + Admin Status + Player Profile (always single compact row) */}
      <div className="relative z-10 flex items-center justify-between gap-2 pointer-events-auto shrink-0">
        <div className="flex items-center gap-1.5 sm:gap-2 text-[10px] sm:text-[11px] font-medium text-zinc-300 min-w-0">
          <span className="hidden md:inline text-zinc-400 truncate">By: QQuysDev</span>
          <span
            data-testid="app-version-badge"
            className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-amber-300 font-mono-tabular text-[10px] font-bold shrink-0"
          >
            V2.4.5 Beta
          </span>
          <span className="px-1.5 py-0.5 rounded bg-zinc-900/80 border border-zinc-700/70 text-zinc-200 font-bold text-[10px] truncate max-w-[120px] sm:max-w-[180px]">
            {currentVehicle.name}
          </span>
          <span className="font-mono-tabular text-amber-300 font-bold text-[10px] shrink-0">
            {displayHp.toLocaleString()} HP
          </span>
          {adminState.unlocked && (
            <span
              data-testid="title-admin-badge"
              className="px-1.5 py-0.5 rounded bg-zinc-900/90 border border-amber-400/50 text-amber-300 text-[9px] font-bold flex items-center gap-1 shrink-0"
            >
              <ShieldAlert className="w-3 h-3" />
              <span>{adminState.enabled ? tierSpeedBadge : 'ADMIN'}</span>
            </span>
          )}
        </div>

        <button
          type="button"
          data-testid="title-profile-btn"
          onClick={onOpenProfile}
          className="flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-xl bg-zinc-950/88 hover:bg-zinc-900 border border-zinc-700/80 hover:border-amber-400/60 transition-colors cursor-pointer shrink-0 shadow-lg"
        >
          <span
            className="w-6 h-6 sm:w-7 sm:h-7 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 overflow-hidden border border-white/25"
            style={{ backgroundColor: avatar.bgHex, color: avatar.fgHex }}
          >
            {customAvatarDataUrl ? (
              <img
                src={customAvatarDataUrl}
                alt={playerName}
                className="w-full h-full object-cover"
              />
            ) : (
              avatar.shortTag
            )}
          </span>
          <span className="flex flex-col items-start leading-tight max-w-[130px] sm:max-w-[190px]">
            <AdminNameBadge
              name={playerName}
              isAdmin={isAdminVerified}
              className="max-w-full truncate"
            />
            <span className="flex items-center gap-1.5 text-[9.5px] font-mono-tabular">
              <span className="text-zinc-400 truncate max-w-[64px]">{activeRank?.name ?? 'Rookie'}</span>
              <span className="text-amber-400 font-bold flex items-center gap-0.5 shrink-0">
                <Coins className="w-2.5 h-2.5" />
                {gold.toLocaleString()}
              </span>
            </span>
          </span>
        </button>
      </div>

      {/* Center Showcase: Compact Left Hero + Peak Right Space so nothing clips in landscape */}
      <div className="relative z-10 flex-1 min-h-0 flex items-center justify-between gap-4 my-1 sm:my-2 pointer-events-none">
        <div className="flex flex-col justify-center max-w-md sm:max-w-lg min-w-0 pointer-events-auto">
          <div className="flex items-center gap-1.5 text-[10px] font-mono-tabular uppercase tracking-[0.22em] text-cyan-300/90 font-bold mb-1">
            <Sparkles className="w-3 h-3 text-amber-400 shrink-0" />
            <span>Open-World Hypercar Simulator</span>
          </div>

          <h1
            className="font-display font-black tracking-[0.06em] text-white leading-[0.92] uppercase"
            style={{
              fontSize: 'clamp(1.85rem, 6.2vh, 3.85rem)',
              textShadow: '0 4px 28px rgba(6,182,212,0.38)',
            }}
          >
            HYPERDRIVE
          </h1>
          <div
            className="font-display font-bold tracking-[0.22em] text-amber-400 uppercase leading-tight"
            style={{ fontSize: 'clamp(0.85rem, 2.7vh, 1.35rem)' }}
          >
            Beyond Limits
          </div>

          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] sm:text-[11px] text-zinc-300/90 font-mono-tabular">
            <span className="text-zinc-200 font-semibold">{activeMap.name}</span>
            <span className="text-zinc-500">·</span>
            <span>{MAP_LIST.length} maps</span>
            <span className="text-zinc-500">·</span>
            <span className="text-cyan-300">{displayMax}</span>
          </div>

          <div className="mt-2.5 sm:mt-3 flex items-center gap-2">
            <button
              type="button"
              data-testid="play-btn"
              onClick={onPlay}
              className="group relative h-11 sm:h-12 px-7 sm:px-9 rounded-xl bg-gradient-to-r from-amber-400 via-amber-500 to-orange-500 hover:brightness-110 active:scale-[0.98] text-zinc-950 font-display font-black text-sm sm:text-base tracking-[0.16em] uppercase flex items-center justify-center gap-2 shadow-[0_0_28px_rgba(245,158,11,0.45)] cursor-pointer transition-all"
            >
              <Play className="w-4 h-4 sm:w-5 sm:h-5 fill-zinc-950 shrink-0" />
              <span>DRIVE</span>
            </button>

            <button
              type="button"
              data-testid="title-modes-btn"
              onClick={onOpenModes}
              className="h-11 sm:h-12 px-4 rounded-xl bg-zinc-950/88 hover:bg-zinc-900 border border-cyan-400/55 text-cyan-200 hover:text-white font-display font-bold text-xs tracking-wider uppercase flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Flag className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
              <span>Modes</span>
            </button>
          </div>
        </div>

        {/* Right Side: Quick Info Card hidden on very narrow screens to preserve clean horizon backdrop */}
        <div className="hidden sm:flex flex-col items-end justify-center gap-2 pointer-events-auto">
          <div className="px-3.5 py-2.5 rounded-2xl bg-zinc-950/75 border border-zinc-700/70 backdrop-blur-sm text-right shadow-xl">
            <div className="text-[9px] font-mono-tabular uppercase tracking-[0.2em] text-zinc-400">
              Active Machine
            </div>
            <div className="font-display font-extrabold text-sm text-white mt-0.5">
              {currentVehicle.name}
            </div>
            <div className="flex items-center justify-end gap-2 mt-1 text-[10px] font-mono-tabular">
              <span className="text-amber-400 font-bold">{displayHp.toLocaleString()} HP</span>
              <span className="text-zinc-600">|</span>
              <span className="text-cyan-300 font-bold">{displayMax}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Action Dock: ALL buttons fit in ONE clean horizontal row with zero clipping! */}
      <div className="relative z-10 flex items-center justify-between gap-2 pointer-events-auto shrink-0 pt-1">
        <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto max-w-full py-0.5 no-scrollbar">
          <button
            type="button"
            data-testid="title-garage-btn"
            onClick={onOpenGarage}
            className="h-9 sm:h-10 px-3 sm:px-3.5 rounded-xl bg-zinc-950/90 hover:bg-zinc-800 border border-zinc-700/80 hover:border-amber-400/70 text-zinc-100 font-bold text-[11px] flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
          >
            <Wrench className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>Garage</span>
          </button>

          <button
            type="button"
            data-testid="title-shop-btn"
            onClick={onOpenShop}
            className="h-9 sm:h-10 px-3 sm:px-3.5 rounded-xl bg-zinc-950/90 hover:bg-zinc-800 border border-zinc-700/80 hover:border-amber-400/70 text-zinc-100 font-bold text-[11px] flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
          >
            <ShoppingBag className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            <span>Shop</span>
          </button>

          <button
            type="button"
            data-testid="title-map-btn"
            onClick={onOpenMap}
            className="h-9 sm:h-10 px-3 sm:px-3.5 rounded-xl bg-zinc-950/90 hover:bg-zinc-800 border border-zinc-700/80 hover:border-emerald-400/70 text-zinc-100 font-bold text-[11px] flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
          >
            <Map className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>Map</span>
          </button>

          <button
            type="button"
            data-testid="title-rank-btn"
            onClick={onOpenCloud}
            className="h-9 sm:h-10 px-3 sm:px-3.5 rounded-xl bg-zinc-950/90 hover:bg-zinc-800 border border-zinc-700/80 hover:border-cyan-400/70 text-zinc-100 font-bold text-[11px] flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
          >
            <Trophy className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
            <span>Rank</span>
          </button>

          <button
            type="button"
            data-testid="title-settings-btn"
            onClick={onOpenSettings}
            className="h-9 sm:h-10 px-3 sm:px-3.5 rounded-xl bg-zinc-950/90 hover:bg-zinc-800 border border-zinc-700/80 hover:border-zinc-400 text-zinc-100 font-bold text-[11px] flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
          >
            <Settings className="w-3.5 h-3.5 text-zinc-300 shrink-0" />
            <span>Settings</span>
          </button>

          {onRefreshGame && (
            <button
              type="button"
              data-testid="title-refresh-btn"
              onClick={() => {
                setRefreshing(true);
                onRefreshGame();
                window.setTimeout(() => setRefreshing(false), 600);
              }}
              className="h-9 sm:h-10 px-3 rounded-xl bg-zinc-950/90 hover:bg-zinc-800 border border-zinc-700/80 hover:border-emerald-400/60 text-emerald-300 font-bold text-[11px] flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
              title="Refresh Game"
            >
              <RotateCcw className={`w-3.5 h-3.5 shrink-0 ${refreshing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          )}
        </div>

        {/* Compact Background Swatch Picker on right edge */}
        <div
          data-testid="title-bg-picker"
          className="hidden sm:flex items-center gap-1 px-2 py-1.5 rounded-xl bg-zinc-950/85 border border-zinc-800 shrink-0"
        >
          {TITLE_BACKGROUND_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              title={opt.label}
              onClick={() => onSelectTitleBg(opt.id)}
              className={`w-4 h-4 rounded-full cursor-pointer transition-transform ${
                titleBg === opt.id
                  ? 'scale-115 ring-2 ring-white/90'
                  : 'opacity-55 hover:opacity-100'
              }`}
              style={{ backgroundColor: opt.swatch }}
            />
          ))}
        </div>
      </div>
    </div>
  );
};
