import React from 'react';
import { Flag, Users, X } from 'lucide-react';
import { GAME_MODES } from '../game/gameModeManager';
import { GameModeId } from '../game/types';

interface GameModesModalProps {
  multiplayerConnected?: boolean;
  multiplayerPeersCount?: number;
  onOpenMultiplayer?: () => void;
  onSelectMode: (mode: GameModeId) => void;
  onClose: () => void;
}

export const GameModesModal: React.FC<GameModesModalProps> = ({
  multiplayerConnected = false,
  multiplayerPeersCount = 0,
  onOpenMultiplayer,
  onSelectMode,
  onClose,
}) => {
  const canPlayDuel = multiplayerConnected && multiplayerPeersCount >= 1;

  return (
    <div className="fixed inset-0 z-40 bg-zinc-950/88 flex items-center justify-center p-4">
      <div className="w-full max-w-3xl bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden max-h-[88vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-zinc-800">
          <div>
            <h2 className="font-display text-xl font-bold text-white">Game Modes</h2>
            <p className="text-xs text-zinc-400">Select a driving challenge or free exploration</p>
          </div>
          <button
            type="button"
            aria-label="Close Game Modes"
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-zinc-800 text-zinc-400 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 overflow-y-auto custom-scroll">
          {GAME_MODES.map((m) => {
            const lockedMp = Boolean(m.requiresMultiplayer) && !canPlayDuel;
            return (
              <div
                key={m.id}
                data-testid={`mode-card-${m.id}`}
                className={`p-4 rounded-xl border text-left transition-colors ${
                  lockedMp
                    ? 'bg-zinc-950/60 border-zinc-800/80 opacity-85'
                    : m.requiresMultiplayer
                      ? 'bg-emerald-950/30 hover:bg-emerald-950/50 border-emerald-500/50'
                      : 'bg-zinc-950/80 hover:bg-zinc-800 border-zinc-800 hover:border-amber-400/60'
                }`}
              >
                <button
                  type="button"
                  disabled={lockedMp}
                  data-testid={`mode-select-${m.id}`}
                  onClick={() => onSelectMode(m.id)}
                  className={`w-full text-left ${lockedMp ? 'cursor-not-allowed' : 'cursor-pointer'}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-base font-bold text-white flex items-center gap-2">
                      {m.requiresMultiplayer ? (
                        <Users className="w-4 h-4 text-emerald-400" />
                      ) : (
                        <Flag className="w-4 h-4 text-sky-400" />
                      )}
                      <span>{m.name}</span>
                    </span>
                    {m.requiresMultiplayer && (
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider ${
                          canPlayDuel
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/50'
                            : 'bg-zinc-800 text-amber-300 border border-amber-500/40'
                        }`}
                      >
                        1v1 MP
                      </span>
                    )}
                  </div>
                  <p className="mt-1.5 text-xs text-zinc-400 leading-relaxed">{m.tagline}</p>
                </button>

                {lockedMp && (
                  <div className="mt-2.5 flex items-center justify-between gap-2 pt-2 border-t border-zinc-800/80">
                    <span className="text-[10px] font-semibold text-amber-300">
                      {!multiplayerConnected
                        ? 'Cần tham gia Multiplayer'
                        : 'Cần thêm ít nhất 1 đối thủ trong server'}
                    </span>
                    {onOpenMultiplayer && (
                      <button
                        type="button"
                        data-testid="duel-open-mp-btn"
                        onClick={onOpenMultiplayer}
                        className="px-2 py-1 rounded bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold text-[10px] cursor-pointer"
                      >
                        Mở Multiplayer
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
