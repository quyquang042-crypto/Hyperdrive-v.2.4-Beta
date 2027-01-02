import React from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  EyeOff,
  Flame,
  Gauge,
  Heart,
  Pause,
  Timer,
  Zap,
} from 'lucide-react';
import { HudElementId } from '../game/types';

export interface UnifiedHudRenderData {
  speedText: string;
  speedUnit: string;
  gearLabel: string;
  distanceKmText: string;
  timerText: string;
  hpPct: number;
  nitroPct: number;
  rpmPct: number;
  nitroActive?: boolean;
  driftActive?: boolean;
  gasActive?: boolean;
  brakeActive?: boolean;
  reverseActive?: boolean;
  leftActive?: boolean;
  rightActive?: boolean;
  minimapHeadingDeg?: number;
  isEditor?: boolean;
}

export const DEFAULT_UNIFIED_HUD_SAMPLE: UnifiedHudRenderData = {
  speedText: '0',
  speedUnit: 'KM/H',
  gearLabel: '1',
  distanceKmText: '2.74',
  timerText: 'TIMER',
  hpPct: 100,
  nitroPct: 100,
  rpmPct: 8,
  minimapHeadingDeg: 0,
  isEditor: true,
};

interface UnifiedHudElementProps {
  id: HudElementId;
  data: UnifiedHudRenderData;
  onPointerDown?: (e: React.PointerEvent) => void;
  onPointerUp?: (e: React.PointerEvent) => void;
  onPointerCancel?: (e: React.PointerEvent) => void;
  onPointerLeave?: (e: React.PointerEvent) => void;
  onClick?: (e: React.MouseEvent) => void;
  className?: string;
}

/**
 * Preview components matching the EXACT real default DrivingHud (Screenshot 1)
 * styling: icon, text, border, colors, radius, and sizing.
 */
export const UnifiedHudElement: React.FC<UnifiedHudElementProps> = React.memo(
  ({
    id,
    data,
    onPointerDown,
    onPointerUp,
    onPointerCancel,
    onPointerLeave,
    onClick,
    className = '',
  }) => {
    const commonInteractive = {
      onPointerDown,
      onPointerUp,
      onPointerCancel,
      onPointerLeave,
      onClick,
    };

    switch (id) {
      case 'steer_left':
        return (
          <button
            type="button"
            data-testid="unified-hud-steer_left"
            aria-label="Steer Left"
            {...commonInteractive}
            className={`w-14 h-14 sm:w-16 sm:h-16 rounded-xl bg-zinc-950/85 border-2 border-zinc-600/80 text-white flex flex-col items-center justify-center gap-0.5 shadow-lg select-none touch-none ${className}`}
          >
            <ArrowLeft className="w-6 h-6" />
            <span className="text-[9px] font-bold tracking-wider text-zinc-300">LEFT</span>
          </button>
        );

      case 'steer_right':
        return (
          <button
            type="button"
            data-testid="unified-hud-steer_right"
            aria-label="Steer Right"
            {...commonInteractive}
            className={`w-14 h-14 sm:w-16 sm:h-16 rounded-xl bg-zinc-950/85 border-2 border-zinc-600/80 text-white flex flex-col items-center justify-center gap-0.5 shadow-lg select-none touch-none ${className}`}
          >
            <ArrowRight className="w-6 h-6" />
            <span className="text-[9px] font-bold tracking-wider text-zinc-300">RIGHT</span>
          </button>
        );

      case 'gas':
        return (
          <button
            type="button"
            data-testid="unified-hud-gas"
            aria-label="Accelerate"
            {...commonInteractive}
            className={`w-14 h-[72px] sm:w-16 sm:h-20 rounded-xl bg-emerald-950/90 border-2 border-emerald-400/85 text-emerald-200 flex flex-col items-center justify-center text-[10px] font-bold tracking-wider shadow-lg select-none touch-none ${className}`}
          >
            <span className="text-base font-display leading-none">GAS</span>
            <span>ACCEL</span>
          </button>
        );

      case 'brake':
        return (
          <button
            type="button"
            data-testid="unified-hud-brake"
            aria-label="Brake"
            {...commonInteractive}
            className={`w-12 h-12 sm:w-14 sm:h-14 rounded-xl bg-red-950/85 border-2 border-red-500/80 text-red-200 flex flex-col items-center justify-center text-[9px] font-bold tracking-wider select-none touch-none ${className}`}
          >
            <span className="text-sm font-display leading-none">BRK</span>
            <span>BRAKE</span>
          </button>
        );

      case 'reverse':
        return (
          <button
            type="button"
            data-testid="unified-hud-reverse"
            aria-label="Reverse"
            {...commonInteractive}
            className={`w-12 h-12 sm:w-14 sm:h-14 rounded-xl bg-zinc-950/85 border-2 border-zinc-600/80 text-zinc-200 flex flex-col items-center justify-center text-[9px] font-bold tracking-wider select-none touch-none ${className}`}
          >
            <span className="text-sm font-display leading-none">R</span>
            <span>REV</span>
          </button>
        );

      case 'camera':
        return (
          <button
            type="button"
            data-testid="unified-hud-camera"
            aria-label="Camera View"
            {...commonInteractive}
            className={`h-10 px-2.5 rounded-lg bg-zinc-950/85 border border-zinc-600/80 text-zinc-100 flex items-center gap-1 text-[10px] font-bold tracking-wider uppercase select-none touch-none ${className}`}
          >
            <Camera className="w-3.5 h-3.5 text-sky-400" />
            <span>CHASE</span>
          </button>
        );

      case 'nitro':
        return (
          <button
            type="button"
            data-testid="unified-hud-nitro"
            aria-label="Nitro Boost"
            {...commonInteractive}
            className={`h-10 px-2.5 rounded-lg bg-sky-950/90 border border-sky-400/70 text-sky-200 flex items-center gap-1 text-[10px] font-bold tracking-wider select-none touch-none ${className}`}
          >
            <Flame className="w-3.5 h-3.5" />
            <span>NITRO</span>
          </button>
        );

      case 'drift':
        return (
          <button
            type="button"
            data-testid="unified-hud-drift"
            aria-label="Drift"
            {...commonInteractive}
            className={`h-10 px-2.5 rounded-lg bg-amber-950/90 border-2 border-amber-400/90 text-amber-200 flex items-center gap-1 text-[10px] font-black tracking-wider shadow-[0_0_14px_rgba(245,158,11,0.35)] select-none touch-none ${className}`}
          >
            <span>DRIFT</span>
          </button>
        );

      case 'pause':
        return (
          <button
            type="button"
            data-testid="unified-hud-pause"
            aria-label="Pause Game"
            {...commonInteractive}
            className={`w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-zinc-950/85 border border-zinc-700/80 text-zinc-100 flex items-center justify-center select-none touch-none ${className}`}
          >
            <Pause className="w-3.5 h-3.5" />
          </button>
        );

      case 'minimap':
        return (
          <div
            data-testid="unified-hud-minimap"
            {...commonInteractive}
            className={`relative w-[78px] h-[78px] rounded-l-lg bg-zinc-950/92 border border-cyan-500/45 overflow-hidden shadow-lg select-none touch-none ${className}`}
          >
            <svg viewBox="-120 -120 240 240" className="w-full h-full">
              <circle cx="0" cy="0" r="102" fill="rgba(9,13,22,0.9)" stroke="#1e293b" strokeWidth="2" />
              <circle cx="0" cy="0" r="68" fill="none" stroke="#1e293b" strokeWidth="1.5" strokeDasharray="6 6" />
              <circle cx="0" cy="0" r="34" fill="none" stroke="#1e293b" strokeWidth="1.5" />
              <line x1="0" y1="-120" x2="0" y2="120" stroke="#334155" strokeWidth="22" />
              <line x1="0" y1="-120" x2="0" y2="120" stroke="#f59e0b" strokeWidth="2" strokeDasharray="7 7" />
              <polygon points="0,-16 11,12 0,6 -11,12" fill="#f59e0b" stroke="#090d16" strokeWidth="2" />
            </svg>
            <span className="absolute bottom-0.5 right-1 text-[7.5px] font-bold text-cyan-300/90 tracking-wider">
              RADAR
            </span>
          </div>
        );

      case 'distance':
        return (
          <div
            data-testid="unified-hud-distance"
            {...commonInteractive}
            className={`h-[72px] min-w-[68px] px-2 bg-zinc-950/88 border border-zinc-700/80 rounded-r-lg flex flex-col items-center justify-center select-none touch-none ${className}`}
          >
            <span className="text-[8px] font-bold tracking-wider text-zinc-400 uppercase">DIST</span>
            <span className="font-mono-tabular text-sm font-bold text-white leading-tight mt-0.5">
              {data.distanceKmText}
            </span>
            <span className="text-[8.5px] font-bold tracking-wider text-amber-400">KM</span>
          </div>
        );

      case 'timer':
        return (
          <div
            data-testid="unified-hud-timer"
            {...commonInteractive}
            className={`w-[72px] h-7 rounded-md bg-zinc-950/88 border border-zinc-700/80 text-zinc-200 text-[9px] font-bold tracking-wider flex items-center justify-center gap-1 select-none touch-none ${className}`}
          >
            <Timer className="w-3 h-3 text-cyan-400 shrink-0" />
            <span className="font-mono-tabular truncate">{data.timerText}</span>
          </div>
        );

      case 'speedometer':
        return (
          <div
            data-testid="unified-hud-speedometer"
            {...commonInteractive}
            className={`px-2.5 py-1.5 min-w-[205px] rounded-xl border border-zinc-700/80 bg-zinc-950/88 flex flex-col items-center select-none touch-none shadow-lg ${className}`}
          >
            <div className="w-full flex items-center justify-between gap-1.5 mb-1">
              <span className="text-[8.5px] font-mono-tabular font-bold text-zinc-300">29.340 HP</span>
              <div className="flex items-center gap-1">
                <span className="px-1.5 py-0.5 rounded bg-zinc-900 border border-zinc-700 text-[8px] font-bold text-zinc-300 flex items-center gap-0.5">
                  <Gauge className="w-2.5 h-2.5" />
                  LOCK
                </span>
                <span className="px-1.5 py-0.5 rounded bg-zinc-900 border border-zinc-700 text-[8px] font-bold text-zinc-300 flex items-center gap-0.5">
                  <Zap className="w-2.5 h-2.5" />
                  SPD
                </span>
                <span className="px-1.5 py-0.5 rounded bg-zinc-900 border border-zinc-700 text-[8px] font-bold text-zinc-300 flex items-center gap-0.5">
                  <Heart className="w-2.5 h-2.5" />
                  HP
                </span>
                <span className="p-0.5 rounded bg-zinc-900 border border-zinc-700 text-zinc-400">
                  <EyeOff className="w-2.5 h-2.5" />
                </span>
              </div>
            </div>
            <div className="w-full h-1 rounded-full bg-zinc-800 overflow-hidden mb-1">
              <div className="h-full bg-sky-400" style={{ width: `${Math.max(4, Math.min(100, data.rpmPct))}%` }} />
            </div>
            <div className="flex items-baseline justify-center gap-2 w-full">
              <span className="font-display text-sm sm:text-base font-bold text-amber-400 tabular-nums leading-none">
                G{data.gearLabel}
              </span>
              <div className="flex items-baseline gap-1">
                <span className="font-display font-bold tracking-tight tabular-nums leading-none text-xl sm:text-2xl text-white">
                  {data.speedText}
                </span>
                <span className="text-[9px] font-bold tracking-wider text-zinc-400">{data.speedUnit}</span>
              </div>
            </div>
            <div className="w-full mt-1 flex items-center gap-1.5">
              <span className="text-[8px] font-bold text-cyan-300 tracking-wider whitespace-nowrap">N2O L1</span>
              <div className="flex-1 h-1.5 rounded-full bg-zinc-800 overflow-hidden">
                <div className="h-full bg-cyan-400" style={{ width: `${Math.max(0, Math.min(100, data.nitroPct))}%` }} />
              </div>
              <span className="text-[7.5px] font-mono-tabular text-zinc-400">1000</span>
            </div>
          </div>
        );

      case 'gear':
        return (
          <div
            data-testid="unified-hud-gear"
            {...commonInteractive}
            className={`px-2 py-1 rounded-lg bg-zinc-950/90 border border-amber-400/60 text-amber-400 font-display text-xs font-bold select-none touch-none ${className}`}
          >
            G{data.gearLabel}
          </div>
        );

      case 'hp':
        return (
          <div
            data-testid="unified-hud-hp"
            {...commonInteractive}
            className={`px-2 py-1 rounded-lg bg-zinc-950/90 border border-zinc-700 text-[9px] font-bold text-zinc-200 flex items-center gap-1 select-none touch-none ${className}`}
          >
            <Heart className="w-2.5 h-2.5 text-rose-400" />
            <span>HP/LOCK</span>
          </div>
        );

      case 'n2o':
        return (
          <div
            data-testid="unified-hud-n2o"
            {...commonInteractive}
            className={`px-2 py-1 rounded-lg bg-zinc-950/90 border border-cyan-500/50 text-[9px] font-bold text-cyan-300 flex items-center gap-1 select-none touch-none ${className}`}
          >
            <span>N2O L1</span>
          </div>
        );
    }
  },
);
UnifiedHudElement.displayName = 'UnifiedHudElement';
