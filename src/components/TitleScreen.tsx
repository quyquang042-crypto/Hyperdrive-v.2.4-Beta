import React from 'react';
import {
  ChevronRight,
  Coins,
  Flag,
  Gauge,
  Map,
  Play,
  RotateCcw,
  Settings,
  ShieldAlert,
  ShoppingBag,
  Trophy,
  Wrench,
  Zap,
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
import { TITLE_BACKGROUND_OPTIONS } from './TitleAnimatedBackground';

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

  const hpPct = Math.min(100, Math.max(12, Math.round((displayHp / 3500) * 100)));
  const spdPct = Math.min(100, Math.max(14, Math.round((effMax / 1600) * 100)));

  return (
    <div
      data-testid="title-screen"
      className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between px-3.5 sm:px-6 lg:px-8 py-2.5 sm:py-4 overflow-hidden select-none"
    >
      {/* Top Precision Telemetry Header */}
      <header className="relative z-10 flex items-center justify-between gap-3 pointer-events-auto shrink-0">
        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
          <span
            data-testid="app-version-badge"
            className="px-2 py-0.5 bg-zinc-950/80 border-l-2 border-cyan-400 border-y border-r border-y-white/10 border-r-white/10 text-cyan-300 font-mono-tabular text-[10px] font-bold tracking-[0.12em] shrink-0"
          >
            v2.4.8 Beta
          </span>
          <span className="hidden md:inline-block h-3 w-px bg-white/15 shrink-0" />
          <span className="hidden md:inline text-[10px] font-mono-tabular tracking-[0.16em] uppercase text-zinc-400 truncate">
            By: QQuysDev
          </span>
          {adminState.unlocked && (
            <span
              data-testid="title-admin-badge"
              className="px-2 py-0.5 bg-amber-500/15 border border-amber-400/50 text-amber-300 text-[9.5px] font-mono-tabular font-bold tracking-[0.1em] flex items-center gap-1 shrink-0"
            >
              <ShieldAlert className="w-3 h-3 shrink-0" />
              <span>{adminState.enabled ? tierSpeedBadge : 'ADMIN'}</span>
            </span>
          )}
        </div>

        {/* Metallic Glass Player Identity Card */}
        <button
          type="button"
          data-testid="title-profile-btn"
          onClick={onOpenProfile}
          className="group flex items-center gap-2.5 pl-1.5 pr-3 py-1 bg-zinc-950/80 hover:bg-zinc-900/90 border border-white/12 hover:border-cyan-400/55 backdrop-blur-md transition-colors cursor-pointer shrink-0"
          style={{ clipPath: 'polygon(10px 0, 100% 0, 100% 100%, 0 100%, 0 10px)' }}
        >
          <span
            className="w-7 h-7 flex items-center justify-center text-[10px] font-bold shrink-0 overflow-hidden border border-cyan-300/35"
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
          <span className="flex flex-col items-start leading-tight max-w-[130px] sm:max-w-[200px]">
            <AdminNameBadge
              name={playerName}
              isAdmin={isAdminVerified}
              className="max-w-full truncate"
            />
            <span className="flex items-center gap-2 text-[9.5px] font-mono-tabular">
              <span className="text-zinc-400 uppercase tracking-wider truncate max-w-[68px]">
                {activeRank?.name ?? 'Rookie'}
              </span>
              <span className="text-amber-400 font-bold flex items-center gap-0.5 shrink-0">
                <Coins className="w-2.5 h-2.5" />
                {gold.toLocaleString()}
              </span>
            </span>
          </span>
          <ChevronRight className="w-3.5 h-3.5 text-zinc-500 group-hover:text-cyan-300 transition-colors hidden sm:block" />
        </button>
      </header>

      {/* Center Grand Composition: Dominant HYPERDRIVE Wordmark + Compact Right Spec Sheet */}
      <main className="relative z-10 flex-1 min-h-0 flex items-center justify-between gap-4 my-1 sm:my-2 pointer-events-none">
        <div className="flex flex-col justify-center max-w-lg min-w-0 pointer-events-auto">
          <div className="flex items-center gap-2 mb-1.5">
            <span className="h-px w-6 sm:w-8 bg-cyan-400/90" />
            <span className="font-mono-tabular text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.26em] text-cyan-300">
              {activeMap.name}
            </span>
            <span className="text-zinc-600">·</span>
            <span className="font-mono-tabular text-[10px] uppercase tracking-[0.18em] text-zinc-400">
              {MAP_LIST.length} Worlds
            </span>
          </div>

          <h1
            className="font-display font-black uppercase leading-[0.88] tracking-[0.07em] text-transparent bg-clip-text bg-gradient-to-b from-white via-zinc-100 to-zinc-400"
            style={{
              fontSize: 'clamp(2.1rem, 7.2vh, 4.4rem)',
              filter: 'drop-shadow(0 8px 28px rgba(34,211,238,0.28))',
            }}
          >
            HYPERDRIVE
          </h1>

          <div className="mt-1 flex items-center gap-2.5">
            <span
              className="font-display font-bold uppercase tracking-[0.34em] text-cyan-300/95 leading-none"
              style={{ fontSize: 'clamp(0.75rem, 2.2vh, 1.15rem)' }}
            >
              BEYOND LIMITS
            </span>
            <span className="h-px flex-1 max-w-[110px] bg-gradient-to-r from-amber-400/90 to-transparent" />
          </div>

          {/* Signature Action Cluster */}
          <div className="mt-4 sm:mt-5 flex items-center gap-2.5">
            <button
              type="button"
              data-testid="play-btn"
              onClick={onPlay}
              className="group relative h-11 sm:h-12 px-7 sm:px-10 bg-gradient-to-r from-cyan-400 via-sky-300 to-cyan-200 hover:brightness-110 active:scale-[0.985] text-zinc-950 font-display font-black text-sm sm:text-base tracking-[0.22em] uppercase flex items-center justify-center gap-2.5 cursor-pointer transition-all shadow-[0_0_32px_rgba(34,211,238,0.38)] border-b-2 border-amber-400"
              style={{
                clipPath: 'polygon(12px 0, 100% 0, calc(100% - 12px) 100%, 0 100%)',
              }}
            >
              <Play className="w-4 h-4 sm:w-5 sm:h-5 fill-zinc-950 shrink-0 transition-transform group-hover:translate-x-0.5" />
              <span>DRIVE</span>
            </button>

            <button
              type="button"
              data-testid="title-modes-btn"
              onClick={onOpenModes}
              className="h-11 sm:h-12 px-5 bg-zinc-950/82 hover:bg-zinc-900/95 border border-white/18 hover:border-cyan-400/70 backdrop-blur-md text-zinc-100 hover:text-cyan-200 font-display font-bold text-xs tracking-[0.18em] uppercase flex items-center gap-2 cursor-pointer transition-colors"
              style={{
                clipPath: 'polygon(10px 0, 100% 0, calc(100% - 10px) 100%, 0 100%)',
              }}
            >
              <Flag className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span>Modes</span>
            </button>
          </div>
        </div>

        {/* Right Side: Precision Automotive Specification Readout */}
        <aside className="hidden sm:flex flex-col items-end justify-center pointer-events-auto">
          <div
            className="w-[218px] lg:w-[248px] bg-zinc-950/78 backdrop-blur-md border border-white/12 border-r-2 border-r-cyan-400 px-3.5 py-3 shadow-2xl"
            style={{ clipPath: 'polygon(14px 0, 100% 0, 100% 100%, 0 100%, 0 14px)' }}
          >
            <div className="flex items-center justify-between text-[9px] font-mono-tabular uppercase tracking-[0.2em] text-zinc-400">
              <span>Chassis Telemetry</span>
              <span className="text-amber-400 font-bold">READY</span>
            </div>

            <div className="mt-1 font-display font-extrabold text-sm lg:text-[15px] text-white tracking-wide truncate">
              {currentVehicle.name}
            </div>

            <div className="mt-2.5 space-y-2 text-[10px] font-mono-tabular">
              <div>
                <div className="flex items-center justify-between text-zinc-400 mb-0.5">
                  <span className="flex items-center gap-1 uppercase tracking-wider">
                    <Zap className="w-2.5 h-2.5 text-amber-400" />
                    Output
                  </span>
                  <span className="text-amber-300 font-bold">
                    {displayHp.toLocaleString()} HP
                  </span>
                </div>
                <div className="h-1 bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-amber-500 to-amber-300"
                    style={{ width: `${hpPct}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-zinc-400 mb-0.5">
                  <span className="flex items-center gap-1 uppercase tracking-wider">
                    <Gauge className="w-2.5 h-2.5 text-cyan-400" />
                    Top Speed
                  </span>
                  <span className="text-cyan-300 font-bold">{displayMax}</span>
                </div>
                <div className="h-1 bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-cyan-500 to-sky-300"
                    style={{ width: `${spdPct}%` }}
                  />
                </div>
              </div>
            </div>
          </div>
        </aside>
      </main>

      {/* Bottom Precision Navigation Dock */}
      <footer className="relative z-10 flex items-center justify-between gap-2 pointer-events-auto shrink-0 pt-1 border-t border-white/10">
        <nav className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto max-w-full py-1 no-scrollbar">
          <button
            type="button"
            data-testid="title-garage-btn"
            onClick={onOpenGarage}
            className="h-9 sm:h-10 px-3 sm:px-4 bg-zinc-950/84 hover:bg-zinc-900 border border-white/12 hover:border-cyan-400/65 backdrop-blur-md text-zinc-100 hover:text-white font-display font-bold text-[10.5px] sm:text-[11px] uppercase tracking-[0.14em] flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
          >
            <Wrench className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
            <span>Garage</span>
          </button>

          <button
            type="button"
            data-testid="title-shop-btn"
            onClick={onOpenShop}
            className="h-9 sm:h-10 px-3 sm:px-4 bg-zinc-950/84 hover:bg-zinc-900 border border-white/12 hover:border-amber-400/65 backdrop-blur-md text-zinc-100 hover:text-white font-display font-bold text-[10.5px] sm:text-[11px] uppercase tracking-[0.14em] flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
          >
            <ShoppingBag className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>Shop</span>
          </button>

          <button
            type="button"
            data-testid="title-map-btn"
            onClick={onOpenMap}
            className="h-9 sm:h-10 px-3 sm:px-4 bg-zinc-950/84 hover:bg-zinc-900 border border-white/12 hover:border-cyan-400/65 backdrop-blur-md text-zinc-100 hover:text-white font-display font-bold text-[10.5px] sm:text-[11px] uppercase tracking-[0.14em] flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
          >
            <Map className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
            <span>Map</span>
          </button>

          <button
            type="button"
            data-testid="title-rank-btn"
            onClick={onOpenCloud}
            className="h-9 sm:h-10 px-3 sm:px-4 bg-zinc-950/84 hover:bg-zinc-900 border border-white/12 hover:border-amber-400/65 backdrop-blur-md text-zinc-100 hover:text-white font-display font-bold text-[10.5px] sm:text-[11px] uppercase tracking-[0.14em] flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
          >
            <Trophy className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            <span>Rank</span>
          </button>

          <button
            type="button"
            data-testid="title-settings-btn"
            onClick={onOpenSettings}
            className="h-9 sm:h-10 px-3 sm:px-4 bg-zinc-950/84 hover:bg-zinc-900 border border-white/12 hover:border-zinc-300/65 backdrop-blur-md text-zinc-100 hover:text-white font-display font-bold text-[10.5px] sm:text-[11px] uppercase tracking-[0.14em] flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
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
              className="h-9 sm:h-10 px-3 bg-zinc-950/84 hover:bg-zinc-900 border border-white/12 hover:border-cyan-400/55 backdrop-blur-md text-zinc-200 hover:text-cyan-200 font-display font-bold text-[10.5px] sm:text-[11px] uppercase tracking-[0.14em] flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
              title="Refresh Game"
            >
              <RotateCcw className={`w-3.5 h-3.5 shrink-0 ${refreshing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          )}
        </nav>

        {/* Compact Atmosphere Theme Swatches */}
        <div
          data-testid="title-bg-picker"
          className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 bg-zinc-950/80 border border-white/12 backdrop-blur-md shrink-0"
        >
          {TITLE_BACKGROUND_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              title={opt.label}
              onClick={() => onSelectTitleBg(opt.id)}
              className={`w-3.5 h-3.5 cursor-pointer transition-transform ${
                titleBg === opt.id
                  ? 'scale-120 ring-1 ring-white ring-offset-1 ring-offset-zinc-950'
                  : 'opacity-50 hover:opacity-100'
              }`}
              style={{
                backgroundColor: opt.swatch,
                clipPath: 'polygon(3px 0, 100% 0, calc(100% - 3px) 100%, 0 100%)',
              }}
            />
          ))}
        </div>
      </footer>
    </div>
  );
};
