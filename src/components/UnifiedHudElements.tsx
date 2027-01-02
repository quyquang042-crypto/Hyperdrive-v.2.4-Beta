import React from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  ChevronDown,
  ChevronUp,
  Compass,
  Flame,
  Pause,
  RotateCcw,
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
  speedText: '284',
  speedUnit: 'KM/H',
  gearLabel: '5',
  distanceKmText: '12.40',
  timerText: '02:18',
  hpPct: 92,
  nitroPct: 76,
  rpmPct: 68,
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
            className={`w-16 h-16 rounded-2xl border flex items-center justify-center select-none touch-none transition-colors shadow-[0_8px_24px_rgba(0,0,0,0.5)] ${
              data.leftActive
                ? 'bg-cyan-400/35 border-cyan-300 text-white'
                : 'bg-[#070d17]/82 border-cyan-500/35 text-cyan-200'
            } ${className}`}
          >
            <ArrowLeft className="w-7 h-7 stroke-[2.6]" />
          </button>
        );

      case 'steer_right':
        return (
          <button
            type="button"
            data-testid="unified-hud-steer_right"
            aria-label="Steer Right"
            {...commonInteractive}
            className={`w-16 h-16 rounded-2xl border flex items-center justify-center select-none touch-none transition-colors shadow-[0_8px_24px_rgba(0,0,0,0.5)] ${
              data.rightActive
                ? 'bg-cyan-400/35 border-cyan-300 text-white'
                : 'bg-[#070d17]/82 border-cyan-500/35 text-cyan-200'
            } ${className}`}
          >
            <ArrowRight className="w-7 h-7 stroke-[2.6]" />
          </button>
        );

      case 'gas':
        return (
          <button
            type="button"
            data-testid="unified-hud-gas"
            aria-label="Gas Pedal"
            {...commonInteractive}
            className={`w-16 h-24 rounded-2xl border-2 flex flex-col items-center justify-center gap-1 select-none touch-none transition-colors shadow-[0_8px_24px_rgba(0,0,0,0.55)] ${
              data.gasActive
                ? 'bg-emerald-500/35 border-emerald-300 text-white'
                : 'bg-[#070d17]/84 border-emerald-400/60 text-emerald-300'
            } ${className}`}
          >
            <ChevronUp className="w-6 h-6 stroke-[3]" />
            <span className="font-display text-[10px] font-extrabold tracking-widest uppercase">
              GAS
            </span>
          </button>
        );

      case 'brake':
        return (
          <button
            type="button"
            data-testid="unified-hud-brake"
            aria-label="Brake Pedal"
            {...commonInteractive}
            className={`w-16 h-16 rounded-2xl border-2 flex flex-col items-center justify-center gap-0.5 select-none touch-none transition-colors shadow-[0_8px_24px_rgba(0,0,0,0.55)] ${
              data.brakeActive
                ? 'bg-rose-500/38 border-rose-300 text-white'
                : 'bg-[#070d17]/84 border-rose-400/60 text-rose-300'
            } ${className}`}
          >
            <ChevronDown className="w-5 h-5 stroke-[3]" />
            <span className="font-display text-[9.5px] font-extrabold tracking-wider uppercase">
              BRAKE
            </span>
          </button>
        );

      case 'reverse':
        return (
          <button
            type="button"
            data-testid="unified-hud-reverse"
            aria-label="Reverse"
            {...commonInteractive}
            className={`w-13 h-13 rounded-xl border flex flex-col items-center justify-center gap-0.5 select-none touch-none transition-colors shadow-[0_6px_18px_rgba(0,0,0,0.5)] ${
              data.reverseActive
                ? 'bg-amber-500/35 border-amber-300 text-white'
                : 'bg-[#070d17]/82 border-amber-400/45 text-amber-300'
            } ${className}`}
          >
            <RotateCcw className="w-4 h-4" />
            <span className="font-display text-[9px] font-extrabold tracking-wider">REV</span>
          </button>
        );

      case 'nitro':
        return (
          <button
            type="button"
            data-testid="unified-hud-nitro"
            aria-label="Nitro Boost"
            {...commonInteractive}
            className={`w-16 h-16 rounded-full border-2 flex flex-col items-center justify-center gap-0.5 select-none touch-none transition-colors shadow-[0_0_20px_rgba(0,229,255,0.22)] ${
              data.nitroActive
                ? 'bg-cyan-400/45 border-cyan-200 text-white shadow-[0_0_24px_rgba(0,229,255,0.55)]'
                : 'bg-[#07111e]/85 border-cyan-400/70 text-cyan-300'
            } ${className}`}
          >
            <Flame className="w-5 h-5" />
            <span className="font-display text-[9px] font-extrabold tracking-widest">N2O</span>
          </button>
        );

      case 'drift':
        return (
          <button
            type="button"
            data-testid="unified-hud-drift"
            aria-label="Drift"
            {...commonInteractive}
            className={`w-15 h-15 rounded-full border-2 flex flex-col items-center justify-center select-none touch-none transition-colors shadow-[0_6px_20px_rgba(0,0,0,0.5)] ${
              data.driftActive
                ? 'bg-amber-500/40 border-amber-200 text-white'
                : 'bg-[#0f0c06]/85 border-amber-400/70 text-amber-300'
            } ${className}`}
          >
            <span className="font-display text-[10px] font-extrabold tracking-wider uppercase">
              DRIFT
            </span>
          </button>
        );

      case 'camera':
        return (
          <button
            type="button"
            data-testid="unified-hud-camera"
            aria-label="Switch Camera"
            {...commonInteractive}
            className={`w-10 h-10 rounded-xl border bg-[#070d17]/84 border-white/18 text-cyan-200 hover:bg-slate-800/85 flex items-center justify-center select-none touch-none shadow-lg ${className}`}
          >
            <Camera className="w-4 h-4" />
          </button>
        );

      case 'pause':
        return (
          <button
            type="button"
            data-testid="unified-hud-pause"
            aria-label="Pause Game"
            {...commonInteractive}
            className={`w-10 h-10 rounded-xl border bg-[#070d17]/84 border-white/18 text-slate-100 hover:bg-slate-800/85 flex items-center justify-center select-none touch-none shadow-lg ${className}`}
          >
            <Pause className="w-4 h-4" />
          </button>
        );

      case 'minimap':
        return (
          <div
            data-testid="unified-hud-minimap"
            {...commonInteractive}
            className={`w-28 h-28 rounded-2xl border border-cyan-500/35 bg-[#060c16]/88 relative overflow-hidden select-none touch-none shadow-[0_8px_28px_rgba(0,0,0,0.58)] ${className}`}
          >
            <div
              className="absolute inset-0 opacity-30"
              style={{
                backgroundImage:
                  'linear-gradient(to right, rgba(56,189,248,0.22) 1px, transparent 1px), linear-gradient(to bottom, rgba(56,189,248,0.22) 1px, transparent 1px)',
                backgroundSize: '18px 18px',
              }}
            />
            <div className="absolute inset-y-0 left-1/2 -translate-x-1/2 w-2.5 bg-slate-600/75" />
            <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-2 bg-slate-700/50" />
            <div
              className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-cyan-400 border-2 border-white shadow-[0_0_10px_rgba(0,229,255,0.8)]"
              style={{
                transform: `translate(-50%, -50%) rotate(${data.minimapHeadingDeg ?? 0}deg)`,
              }}
            />
            <div className="absolute top-1.5 right-1.5 flex items-center gap-0.5 text-[8.5px] font-bold text-cyan-300/90 tracking-wider">
              <Compass className="w-2.5 h-2.5" />
              <span>N</span>
            </div>
          </div>
        );

      case 'speedometer':
        return (
          <div
            data-testid="unified-hud-speedometer"
            {...commonInteractive}
            className={`min-w-[146px] px-4 py-2 rounded-2xl border border-cyan-500/35 bg-[#060c16]/88 text-center select-none touch-none shadow-[0_10px_30px_rgba(0,0,0,0.62)] ${className}`}
          >
            <div className="font-mono-tabular text-4xl font-black leading-none tracking-tight text-white">
              {data.speedText}
            </div>
            <div className="mt-1 flex items-center justify-center gap-2">
              <span className="text-[9.5px] font-bold tracking-[0.22em] text-cyan-300 uppercase">
                {data.speedUnit}
              </span>
            </div>
            <div className="mt-1.5 h-1.5 w-full rounded-full bg-slate-900 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-cyan-400 via-sky-300 to-amber-400 transition-all duration-75"
                style={{ width: `${Math.max(4, Math.min(100, data.rpmPct))}%` }}
              />
            </div>
          </div>
        );

      case 'distance':
        return (
          <div
            data-testid="unified-hud-distance"
            {...commonInteractive}
            className={`px-3 py-1.5 rounded-xl border border-white/14 bg-[#070d17]/84 flex items-baseline gap-1.5 select-none touch-none shadow-lg ${className}`}
          >
            <span className="font-mono-tabular text-sm font-bold text-white">
              {data.distanceKmText}
            </span>
            <span className="text-[9px] font-semibold uppercase tracking-widest text-cyan-300">
              KM
            </span>
          </div>
        );

      case 'timer':
        return (
          <div
            data-testid="unified-hud-timer"
            {...commonInteractive}
            className={`px-3 py-1.5 rounded-xl border border-white/14 bg-[#070d17]/84 font-mono-tabular text-sm font-bold text-amber-300 select-none touch-none shadow-lg ${className}`}
          >
            {data.timerText}
          </div>
        );

      case 'gear':
        return (
          <div
            data-testid="unified-hud-gear"
            {...commonInteractive}
            className={`w-12 h-12 rounded-xl border border-amber-400/55 bg-[#070d17]/88 flex flex-col items-center justify-center select-none touch-none shadow-lg ${className}`}
          >
            <span className="text-[8px] font-semibold tracking-widest text-slate-400 uppercase leading-none">
              GEAR
            </span>
            <span className="font-display text-lg font-black text-amber-300 leading-tight">
              {data.gearLabel}
            </span>
          </div>
        );

      case 'hp':
        return (
          <div
            data-testid="unified-hud-hp"
            {...commonInteractive}
            className={`w-28 px-2.5 py-1.5 rounded-xl border border-white/14 bg-[#070d17]/84 select-none touch-none shadow-lg ${className}`}
          >
            <div className="flex items-center justify-between text-[9px] font-bold tracking-wider mb-1">
              <span className="text-slate-300">HP</span>
              <span className="font-mono-tabular text-emerald-300">{Math.round(data.hpPct)}%</span>
            </div>
            <div className="h-1.5 rounded-full bg-slate-900 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-150 ${
                  data.hpPct > 45
                    ? 'bg-emerald-400'
                    : data.hpPct > 20
                      ? 'bg-amber-400'
                      : 'bg-rose-500'
                }`}
                style={{ width: `${Math.max(0, Math.min(100, data.hpPct))}%` }}
              />
            </div>
          </div>
        );

      case 'n2o':
        return (
          <div
            data-testid="unified-hud-n2o"
            {...commonInteractive}
            className={`w-44 px-2.5 py-1.5 rounded-xl border border-cyan-500/35 bg-[#070d17]/84 select-none touch-none shadow-lg ${className}`}
          >
            <div className="flex items-center justify-between text-[9px] font-bold tracking-wider mb-1">
              <span className="text-cyan-300">N2O</span>
              <span className="font-mono-tabular text-cyan-200">{Math.round(data.nitroPct)}%</span>
            </div>
            <div className="h-1.5 rounded-full bg-slate-900 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-sky-300 transition-all duration-100"
                style={{ width: `${Math.max(0, Math.min(100, data.nitroPct))}%` }}
              />
            </div>
          </div>
        );
    }
  },
);
UnifiedHudElement.displayName = 'UnifiedHudElement';
