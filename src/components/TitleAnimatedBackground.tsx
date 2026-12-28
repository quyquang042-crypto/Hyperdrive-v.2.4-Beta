import React from 'react';
import { TitleBgStyleId } from '../game/types';

export const TITLE_BACKGROUND_OPTIONS: {
  id: TitleBgStyleId;
  label: string;
  swatch: string;
}[] = [
  { id: 'cyber_grid', label: 'Hyper Grid', swatch: '#06b6d4' },
  { id: 'hyper_warp', label: 'Hyper Warp', swatch: '#f59e0b' },
  { id: 'crimson_velocity', label: 'Crimson', swatch: '#f43f5e' },
  { id: 'cosmic_aurora', label: 'Aurora', swatch: '#a855f7' },
  { id: 'obsidian_minimal', label: 'Obsidian', swatch: '#94a3b8' },
];

interface TitleAnimatedBackgroundProps {
  styleId: TitleBgStyleId;
}

const STREAK_ITEMS = Array.from({ length: 18 }, (_, i) => ({
  id: i,
  top: 6 + ((i * 19) % 86),
  width: 90 + ((i * 43) % 210),
  delay: (i * 0.18).toFixed(2),
  duration: (1.05 + (i % 5) * 0.24).toFixed(2),
  isAlt: i % 3 === 0,
}));

export const TitleAnimatedBackground: React.FC<TitleAnimatedBackgroundProps> = ({
  styleId,
}) => {
  const palette =
    styleId === 'hyper_warp'
      ? {
          bg: 'radial-gradient(ellipse at 64% 52%, #2b1806 0%, #09070d 54%, #020306 100%)',
          primary: 'rgba(245, 158, 11, 0.62)',
          secondary: 'rgba(34, 211, 238, 0.5)',
          gridColor: 'rgba(251, 191, 36, 0.34)',
          sunCore: 'linear-gradient(180deg, #fef08a 0%, #f59e0b 48%, #f97316 100%)',
          streakA: 'rgba(251,191,36,0.95)',
          streakB: 'rgba(34,211,238,0.9)',
        }
      : styleId === 'crimson_velocity'
        ? {
            bg: 'radial-gradient(ellipse at 62% 54%, #310a1a 0%, #0b050b 54%, #020205 100%)',
            primary: 'rgba(244, 63, 94, 0.62)',
            secondary: 'rgba(249, 115, 22, 0.48)',
            gridColor: 'rgba(251, 113, 133, 0.3)',
            sunCore: 'linear-gradient(180deg, #fde047 0%, #f43f5e 52%, #9f1239 100%)',
            streakA: 'rgba(251,113,133,0.95)',
            streakB: 'rgba(251,146,60,0.9)',
          }
        : styleId === 'cosmic_aurora'
          ? {
              bg: 'radial-gradient(ellipse at 60% 52%, #1d0e3c 0%, #070514 54%, #020206 100%)',
              primary: 'rgba(168, 85, 247, 0.62)',
              secondary: 'rgba(34, 211, 238, 0.52)',
              gridColor: 'rgba(192, 132, 252, 0.32)',
              sunCore: 'linear-gradient(180deg, #67e8f9 0%, #a855f7 52%, #4f46e5 100%)',
              streakA: 'rgba(192,132,252,0.95)',
              streakB: 'rgba(34,211,238,0.95)',
            }
          : styleId === 'obsidian_minimal'
            ? {
                bg: 'radial-gradient(ellipse at 64% 52%, #181c26 0%, #08090d 56%, #020204 100%)',
                primary: 'rgba(148, 163, 184, 0.34)',
                secondary: 'rgba(245, 158, 11, 0.25)',
                gridColor: 'rgba(148, 163, 184, 0.16)',
                sunCore: 'linear-gradient(180deg, #f8fafc 0%, #64748b 56%, #1e293b 100%)',
                streakA: 'rgba(226,232,240,0.75)',
                streakB: 'rgba(251,191,36,0.65)',
              }
            : {
                // Default: cyber_grid
                bg: 'radial-gradient(ellipse at 64% 54%, #0b2342 0%, #060916 54%, #020307 100%)',
                primary: 'rgba(34, 211, 238, 0.58)',
                secondary: 'rgba(245, 158, 11, 0.48)',
                gridColor: 'rgba(34, 211, 238, 0.32)',
                sunCore: 'linear-gradient(180deg, #fef08a 0%, #f59e0b 40%, #06b6d4 100%)',
                streakA: 'rgba(34,211,238,0.95)',
                streakB: 'rgba(251,191,36,0.95)',
              };

  return (
    <div
      data-testid="title-animated-bg"
      className="fixed inset-0 z-0 pointer-events-none overflow-hidden"
      style={{ background: palette.bg }}
    >
      <style>{`
        @keyframes hdGridScroll {
          0% { background-position: 0px 0px, 0px 0px; }
          100% { background-position: 0px 96px, 0px 0px; }
        }
        @keyframes hdStreakFly {
          0% { transform: translateX(-25vw) scaleX(0.7); opacity: 0; }
          25% { opacity: 0.9; }
          100% { transform: translateX(125vw) scaleX(1.35); opacity: 0; }
        }
        @keyframes hdRingSpin {
          0% { transform: translate(-50%, -50%) rotate(0deg) scale(1); }
          50% { transform: translate(-50%, -50%) rotate(180deg) scale(1.05); }
          100% { transform: translate(-50%, -50%) rotate(360deg) scale(1); }
        }
        @keyframes hdHorizonPulse {
          0%, 100% { opacity: 0.55; transform: scale(1); }
          50% { opacity: 0.85; transform: scale(1.04); }
        }
      `}</style>

      {/* Atmospheric glow clouds */}
      <div
        className="absolute inset-0 opacity-65"
        style={{
          backgroundImage: `radial-gradient(circle at 24% 22%, ${palette.primary} 0%, transparent 42%), radial-gradient(circle at 80% 72%, ${palette.secondary} 0%, transparent 46%)`,
          filter: 'blur(42px)',
          animation: 'hdHorizonPulse 6s ease-in-out infinite',
        }}
      />

      {/* Glowing portal horizon sun */}
      <div
        className="absolute right-[9%] sm:right-[14%] top-[12%] w-40 h-40 sm:w-64 sm:h-64 rounded-full opacity-80"
        style={{
          background: palette.sunCore,
          boxShadow: `0 0 85px ${palette.primary}, 0 0 155px ${palette.secondary}`,
          maskImage: 'linear-gradient(to bottom, black 0%, black 66%, transparent 94%)',
          WebkitMaskImage: 'linear-gradient(to bottom, black 0%, black 66%, transparent 94%)',
        }}
      />

      {/* Orbital gyro rings */}
      <div
        className="absolute left-[74%] top-[44%] w-[40vw] max-w-[520px] aspect-square rounded-full border border-cyan-300/20"
        style={{
          animation: 'hdRingSpin 28s linear infinite',
          boxShadow: `inset 0 0 36px ${palette.primary}`,
        }}
      />
      <div
        className="absolute left-[74%] top-[44%] w-[29vw] max-w-[380px] aspect-square rounded-full border border-amber-300/25 border-dashed"
        style={{
          animation: 'hdRingSpin 18s linear infinite reverse',
        }}
      />

      {/* Perspective hyper-grid floor */}
      <div
        className="absolute inset-x-[-20%] bottom-[-6%] h-[58%]"
        style={{ perspective: '420px', overflow: 'hidden' }}
      >
        <div
          className="w-full h-[220%]"
          style={{
            transform: 'rotateX(72deg) translateY(-12%)',
            transformOrigin: 'center top',
            backgroundImage: `linear-gradient(to bottom, ${palette.gridColor} 1.5px, transparent 1.5px), linear-gradient(to right, ${palette.gridColor} 1.5px, transparent 1.5px)`,
            backgroundSize: '64px 48px',
            animation: 'hdGridScroll 1.25s linear infinite',
            maskImage: 'linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.95) 26%, black 100%)',
            WebkitMaskImage: 'linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.95) 26%, black 100%)',
          }}
        />
      </div>

      {/* High-speed horizontal light streaks */}
      {STREAK_ITEMS.map((s) => (
        <div
          key={s.id}
          className="absolute h-[2px] rounded-full"
          style={{
            top: `${s.top}%`,
            left: '-10%',
            width: `${s.width}px`,
            background: `linear-gradient(90deg, transparent, ${s.isAlt ? palette.streakB : palette.streakA}, transparent)`,
            boxShadow: `0 0 10px ${s.isAlt ? palette.streakB : palette.streakA}`,
            animation: `hdStreakFly ${s.duration}s linear ${s.delay}s infinite`,
          }}
        />
      ))}

      {/* Horizon laser beam */}
      <div
        className="absolute inset-x-0 top-[54%] h-[2px] opacity-85"
        style={{
          background: `linear-gradient(90deg, transparent 0%, ${palette.streakA} 35%, ${palette.streakB} 68%, transparent 100%)`,
          boxShadow: `0 0 20px ${palette.primary}`,
        }}
      />

      {/* Crisp vignette for contrast */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse at 64% 50%, rgba(0,0,0,0.06) 0%, rgba(3,5,10,0.52) 64%, rgba(2,3,6,0.88) 100%)',
        }}
      />
    </div>
  );
};
