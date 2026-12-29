import React from 'react';
import { Gauge } from 'lucide-react';

interface LoadingOverlayProps {
  title: string;
  stageLabel: string;
  progressPct: number;
  mapName: string;
  vehicleName: string;
}

export const LoadingOverlay: React.FC<LoadingOverlayProps> = ({
  title,
  stageLabel,
  progressPct,
  mapName,
  vehicleName,
}) => {
  const clamped = Math.max(4, Math.min(100, Math.round(progressPct)));

  return (
    <div
      data-testid="world-loading-overlay"
      className="fixed inset-0 z-[90] bg-zinc-950 flex flex-col items-center justify-center px-6 select-none overflow-hidden"
    >
      {/* Subtle racing grid horizon accent (lightweight pure CSS gradient, zero blur) */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none opacity-45"
        style={{
          background:
            'radial-gradient(ellipse at 50% 44%, rgba(6,182,212,0.22) 0%, rgba(245,158,11,0.08) 38%, rgba(9,9,11,0) 72%)',
        }}
      />

      <div className="relative z-10 w-full max-w-md flex flex-col items-center text-center">
        <div className="w-12 h-12 rounded-2xl bg-zinc-900 border border-cyan-400/50 flex items-center justify-center mb-4">
          <Gauge className="w-6 h-6 text-cyan-300 animate-pulse" />
        </div>

        <h2 className="font-display font-black text-2xl sm:text-3xl tracking-[0.14em] text-white uppercase">
          {title}
        </h2>

        <div className="mt-1.5 flex items-center justify-center gap-2 text-xs font-mono-tabular text-zinc-400">
          <span className="text-amber-300 font-semibold">{vehicleName}</span>
          <span aria-hidden="true">·</span>
          <span className="text-cyan-300">{mapName}</span>
        </div>

        <div className="mt-6 w-full h-2 rounded-full bg-zinc-800 overflow-hidden border border-zinc-700/70">
          <div
            className="h-full bg-gradient-to-r from-cyan-400 via-amber-400 to-orange-500 transition-[width] duration-200 ease-out"
            style={{ width: `${clamped}%` }}
          />
        </div>

        <div className="mt-2.5 w-full flex items-center justify-between text-[11px] font-mono-tabular">
          <span className="text-zinc-300 truncate pr-3">{stageLabel}</span>
          <span className="text-amber-300 font-bold shrink-0">{clamped}%</span>
        </div>
      </div>
    </div>
  );
};
