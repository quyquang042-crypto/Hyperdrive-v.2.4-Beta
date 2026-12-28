import React from 'react';
import {
  Camera,
  CheckCircle2,
  Film,
  Flag,
  Gift,
  Home,
  Map as MapIcon,
  Play,
  RotateCcw,
  Settings,
  Sparkles,
  Trophy,
  Users,
  Wrench,
} from 'lucide-react';
import { ChallengeStatus } from '../game/types';

interface PauseModalProps {
  hyperdriverX14Unlocked: boolean;
  onRedeemCode: (code: string) => {
    ok: boolean;
    alreadyUnlocked: boolean;
    message: string;
  };
  onResume: () => void;
  onResetToSpawn: () => void;
  onRestart: () => void;
  onOpenGarage: () => void;
  onOpenMap: () => void;
  onOpenModes: () => void;
  onOpenMultiplayer: () => void;
  onOpenCloud: () => void;
  onOpenSettings: () => void;
  onOpenPhotoMode?: () => void;
  onStartReplay?: () => void;
  onMainMenu: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  hyperdriverX14Unlocked,
  onRedeemCode,
  onResume,
  onResetToSpawn,
  onRestart,
  onOpenGarage,
  onOpenMap,
  onOpenModes,
  onOpenMultiplayer,
  onOpenCloud,
  onOpenSettings,
  onOpenPhotoMode,
  onStartReplay,
  onMainMenu,
}) => {
  const [codeInput, setCodeInput] = React.useState('');
  const [codeFeedback, setCodeFeedback] = React.useState<{ ok: boolean; message: string } | null>(
    null,
  );

  const handleSubmitCode = (e: React.FormEvent) => {
    e.preventDefault();
    const res = onRedeemCode(codeInput);
    setCodeFeedback({ ok: res.ok, message: res.message });
    if (res.ok) {
      setCodeInput('');
    }
  };

  return (
    <div
      data-testid="pause-hub-menu"
      className="fixed inset-0 z-30 bg-zinc-950/82 flex items-center justify-center p-4"
    >
      <div className="w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-2xl p-5 shadow-2xl">
        <h2 className="font-display text-2xl font-bold text-white text-center">
          Game Menu
        </h2>
        <p className="text-xs text-zinc-400 text-center mt-0.5">
          Simulation paused · Press Esc or P to resume
        </p>

        <div className="mt-4 flex flex-col gap-2">
          <button
            type="button"
            onClick={onResume}
            className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-display font-bold text-base flex items-center justify-center gap-2 cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Resume Driving</span>
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              data-testid="menu-open-garage-btn"
              onClick={onOpenGarage}
              className="py-2 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-zinc-100 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Wrench className="w-3.5 h-3.5 text-amber-400" />
              <span>Garage</span>
            </button>
            <button
              type="button"
              data-testid="menu-open-map-btn"
              onClick={onOpenMap}
              className="py-2 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-zinc-100 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <MapIcon className="w-3.5 h-3.5 text-sky-400" />
              <span>World Map</span>
            </button>
            <button
              type="button"
              data-testid="menu-open-modes-btn"
              onClick={onOpenModes}
              className="py-2 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-zinc-100 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Flag className="w-3.5 h-3.5 text-emerald-400" />
              <span>Game Modes</span>
            </button>
            <button
              type="button"
              data-testid="menu-open-settings-btn"
              onClick={onOpenSettings}
              className="py-2 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-zinc-100 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5 text-zinc-300" />
              <span>Settings</span>
            </button>
            <button
              type="button"
              data-testid="menu-open-mp-btn"
              onClick={onOpenMultiplayer}
              className="py-2 rounded-xl bg-emerald-950/80 hover:bg-emerald-900 border border-emerald-500/50 text-emerald-200 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Users className="w-3.5 h-3.5 text-emerald-400" />
              <span>Multiplayer</span>
            </button>
            <button
              type="button"
              data-testid="menu-open-cloud-btn"
              onClick={onOpenCloud}
              className="py-2 rounded-xl bg-sky-950/80 hover:bg-sky-900 border border-sky-500/50 text-sky-200 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Trophy className="w-3.5 h-3.5 text-sky-400" />
              <span>Cloud &amp; Rank</span>
            </button>
          </div>

          {/* Restart Mode paired directly alongside Redeem Code */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-0.5">
            <button
              type="button"
              data-testid="pause-restart-mode-btn"
              onClick={onRestart}
              className="sm:col-span-4 py-2 px-2.5 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-zinc-100 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <span className="truncate">Restart Mode</span>
            </button>

            <form
              onSubmit={handleSubmitCode}
              data-testid="pause-redeem-code-section"
              className="sm:col-span-8 flex items-center gap-1.5 p-1 rounded-xl bg-zinc-950 border border-cyan-500/45"
            >
              <Gift className="w-3.5 h-3.5 text-cyan-300 ml-1.5 shrink-0" />
              <input
                type="text"
                data-testid="pause-redeem-code-input"
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value)}
                onKeyDown={(e) => e.stopPropagation()}
                placeholder={hyperdriverX14Unlocked ? 'Code (X-14 Unlocked)' : 'Enter gift code...'}
                className="flex-1 min-w-0 px-2 py-1 bg-transparent text-zinc-100 placeholder-zinc-500 text-xs focus:outline-none"
              />
              <button
                type="submit"
                data-testid="pause-redeem-code-btn"
                className="px-2.5 py-1 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-zinc-950 font-bold text-[11px] cursor-pointer shrink-0"
              >
                Redeem
              </button>
            </form>
          </div>

          {hyperdriverX14Unlocked && !codeFeedback && (
            <div
              data-testid="x14-unlocked-badge"
              className="px-2.5 py-1 rounded-lg bg-cyan-500/10 border border-cyan-400/40 text-cyan-200 text-[10.5px] font-semibold flex items-center justify-center gap-1.5"
            >
              <Sparkles className="w-3 h-3" />
              <span>HYPERDRIVER X-14 UNLOCKED</span>
            </div>
          )}

          {codeFeedback && (
            <div
              data-testid="pause-redeem-code-feedback"
              className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium flex items-center gap-1.5 ${
                codeFeedback.ok
                  ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300'
                  : 'bg-rose-500/10 border-rose-500/40 text-rose-300'
              }`}
            >
              {codeFeedback.ok && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
              <span>{codeFeedback.message}</span>
            </div>
          )}

          {(onOpenPhotoMode || onStartReplay) && (
            <div className="grid grid-cols-2 gap-2">
              {onOpenPhotoMode && (
                <button
                  type="button"
                  data-testid="pause-photo-mode-btn"
                  onClick={onOpenPhotoMode}
                  className="py-2 px-2 rounded-xl bg-cyan-950/70 hover:bg-cyan-900 border border-cyan-500/45 text-cyan-200 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5 text-cyan-300" />
                  <span>Photo Mode</span>
                </button>
              )}
              {onStartReplay && (
                <button
                  type="button"
                  data-testid="pause-replay-btn"
                  onClick={onStartReplay}
                  className="py-2 px-2 rounded-xl bg-violet-950/70 hover:bg-violet-900 border border-violet-500/45 text-violet-200 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Film className="w-3.5 h-3.5 text-violet-300" />
                  <span>Replay</span>
                </button>
              )}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              data-testid="pause-reset-spawn-btn"
              onClick={onResetToSpawn}
              className="py-2 px-2 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-zinc-200 text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 text-amber-400" />
              <span>Reset to Spawn</span>
            </button>

            <button
              type="button"
              data-testid="pause-main-menu-btn"
              onClick={onMainMenu}
              className="py-2 px-2 rounded-xl bg-zinc-950/75 hover:bg-zinc-800 border border-zinc-800 text-zinc-200 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Home className="w-3.5 h-3.5 text-zinc-300" />
              <span>Main Menu</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface ChallengeResultModalProps {
  challenge: ChallengeStatus;
  topSpeedKmh: number;
  distanceKm: number;
  onRetry: () => void;
  onMainMenu: () => void;
}

export const ChallengeResultModal: React.FC<ChallengeResultModalProps> = ({
  challenge,
  topSpeedKmh,
  distanceKm,
  onRetry,
  onMainMenu,
}) => {
  return (
    <div className="fixed inset-0 z-30 bg-zinc-950/85 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-xl p-6 text-center">
        <Trophy
          className={`w-10 h-10 mx-auto mb-2 ${
            challenge.completed ? 'text-amber-400' : 'text-red-400'
          }`}
        />
        <h2 className="font-display text-2xl font-bold text-white">
          {challenge.completed ? `${challenge.title} Complete` : `${challenge.title} Ended`}
        </h2>
        <p className="mt-1.5 text-sm text-zinc-300">{challenge.resultSummary}</p>

        <div className="mt-5 grid grid-cols-2 gap-3 text-left">
          <div className="p-3 rounded-lg bg-zinc-950 border border-zinc-800">
            <div className="text-[11px] text-zinc-400">Peak Velocity</div>
            <div className="font-display text-xl font-bold text-amber-400 tabular-nums">
              {topSpeedKmh.toLocaleString()} km/h
            </div>
          </div>
          <div className="p-3 rounded-lg bg-zinc-950 border border-zinc-800">
            <div className="text-[11px] text-zinc-400">Distance</div>
            <div className="font-display text-xl font-bold text-sky-400 tabular-nums">
              {distanceKm.toFixed(2)} km
            </div>
          </div>
        </div>

        <div className="mt-5 flex gap-2.5">
          <button
            type="button"
            data-start="true"
            onClick={onRetry}
            className="flex-1 py-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 font-display font-bold text-sm cursor-pointer"
          >
            Play Again
          </button>
          <button
            type="button"
            onClick={onMainMenu}
            className="flex-1 py-3 rounded-lg bg-zinc-950 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 font-semibold text-sm cursor-pointer"
          >
            Main Menu
          </button>
        </div>
      </div>
    </div>
  );
};
