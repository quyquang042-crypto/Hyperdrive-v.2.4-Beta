import React from 'react';
import { TitleBgStyleId } from '../game/types';

export const TITLE_BACKGROUND_OPTIONS: {
  id: TitleBgStyleId;
  label: string;
  swatchClass: string;
}[] = [
  { id: 'cyber_grid', label: 'Cyber Grid', swatchClass: 'bg-cyan-400' },
  { id: 'hyper_warp', label: 'Hyper Warp', swatchClass: 'bg-sky-400' },
  { id: 'crimson_velocity', label: 'Crimson Apex', swatchClass: 'bg-rose-500' },
  { id: 'cosmic_aurora', label: 'Cosmic Aurora', swatchClass: 'bg-violet-400' },
  { id: 'obsidian_minimal', label: 'Obsidian', swatchClass: 'bg-zinc-400' },
];

interface TitleAnimatedBackgroundProps {
  styleId: TitleBgStyleId;
}

export const TitleAnimatedBackground: React.FC<TitleAnimatedBackgroundProps> = ({ styleId }) => {
  return (
    <div
      data-testid={`title-bg-layer-${styleId}`}
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none overflow-hidden select-none"
    >
      {styleId === 'cyber_grid' && (
        <>
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_72%_40%,rgba(6,182,212,0.16),transparent_62%)]" />
          <div
            className="hd-bg-grid-scroll absolute inset-x-[-20%] bottom-[-25%] h-[68%] opacity-40"
            style={{
              backgroundImage:
                'linear-gradient(to right, rgba(34,211,238,0.28) 1px, transparent 1px), linear-gradient(to bottom, rgba(34,211,238,0.24) 1px, transparent 1px)',
              backgroundSize: '56px 42px',
              transform: 'perspective(540px) rotateX(62deg)',
              transformOrigin: '50% 100%',
            }}
          />
          <div className="hd-bg-pulse-slow absolute top-1/4 right-[14%] w-80 h-80 rounded-full bg-cyan-500/12 blur-3xl" />
        </>
      )}

      {styleId === 'hyper_warp' && (
        <>
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_68%_46%,rgba(56,189,248,0.2),rgba(9,9,11,0.1)_55%,transparent_80%)]" />
          <div className="hd-bg-streak-a absolute top-[24%] left-0 right-0 h-[1.5px] bg-gradient-to-r from-transparent via-cyan-300/70 to-transparent" />
          <div className="hd-bg-streak-b absolute top-[44%] left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-sky-400/65 to-transparent" />
          <div className="hd-bg-streak-a absolute top-[66%] left-0 right-0 h-[1.5px] bg-gradient-to-r from-transparent via-amber-300/55 to-transparent" />
          <div className="hd-bg-streak-b absolute top-[82%] left-0 right-0 h-[1px] bg-gradient-to-r from-transparent via-cyan-200/45 to-transparent" />
        </>
      )}

      {styleId === 'crimson_velocity' && (
        <>
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_70%_45%,rgba(244,63,94,0.2),rgba(245,158,11,0.08)_48%,transparent_76%)]" />
          <div className="hd-bg-streak-a absolute top-[32%] left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-rose-500/75 to-transparent" />
          <div className="hd-bg-streak-b absolute top-[58%] left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-amber-400/65 to-transparent" />
          <div className="hd-bg-pulse-slow absolute -bottom-24 right-[10%] w-96 h-96 rounded-full bg-rose-600/15 blur-3xl" />
        </>
      )}

      {styleId === 'cosmic_aurora' && (
        <>
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_65%_30%,rgba(168,85,247,0.2),rgba(14,165,233,0.12)_50%,transparent_78%)]" />
          <div className="hd-bg-pulse-slow absolute top-[12%] right-[12%] w-[420px] h-64 rounded-full bg-violet-500/18 blur-3xl" />
          <div className="hd-bg-drift absolute bottom-[10%] left-[25%] w-[360px] h-56 rounded-full bg-emerald-400/12 blur-3xl" />
        </>
      )}

      {styleId === 'obsidian_minimal' && (
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_75%_50%,rgba(245,158,11,0.08),transparent_62%)]" />
      )}
    </div>
  );
};
