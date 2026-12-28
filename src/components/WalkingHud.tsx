import React from 'react';
import {
  ArrowUp,
  CarFront,
  Eye,
  EyeOff,
  MapPin,
  MessageCircle,
  Music,
  Pause,
  Play,
  Rocket,
  RotateCcw,
  Send,
  Sliders,
  Users,
  X,
} from 'lucide-react';
import { MUSIC_TRACKS } from '../game/audioManager';
import { DEFAULT_HUD_LAYOUT } from '../game/saveSystem';
import { ControlSettings, HudSnapshot } from '../game/types';

interface WalkingHudProps {
  hud: HudSnapshot;
  controls: ControlSettings;
  onWalkJoystick: (x: number, y: number) => void;
  onWalkLook: (dx: number, dy: number) => void;
  onJump: () => void;
  onEnterVehicle: () => void;
  onToggleMusicPlaying: () => void;
  onOpenMap: () => void;
  onResetCar: () => void;
  onOpenModels: () => void;
  onOpenMultiplayer: () => void;
  onOpenSettings: () => void;
  onToggleUiHidden: () => void;
  onPause: () => void;
  onSendChat?: (text: string) => boolean;
}

export const WalkingHud: React.FC<WalkingHudProps> = ({
  hud,
  controls,
  onWalkJoystick,
  onWalkLook,
  onJump,
  onEnterVehicle,
  onToggleMusicPlaying,
  onOpenMap,
  onResetCar,
  onOpenModels,
  onOpenMultiplayer,
  onOpenSettings,
  onToggleUiHidden,
  onPause,
  onSendChat,
}) => {
  const joyRef = React.useRef<HTMLDivElement | null>(null);
  const joyPointerId = React.useRef<number | null>(null);
  const lookPointerId = React.useRef<number | null>(null);
  const lastLook = React.useRef({ x: 0, y: 0 });
  const [knob, setKnob] = React.useState({ x: 0, y: 0 });
  const [chatOpen, setChatOpen] = React.useState(false);
  const [chatDraft, setChatDraft] = React.useState('');
  const [seenChatCount, setSeenChatCount] = React.useState(0);

  const unreadChatCount = chatOpen
    ? 0
    : Math.max(0, hud.multiplayer.chatMessages.length - seenChatCount);

  React.useEffect(() => {
    if (chatOpen) {
      setSeenChatCount(hud.multiplayer.chatMessages.length);
    }
  }, [chatOpen, hud.multiplayer.chatMessages.length]);

  const currentTrackName =
    MUSIC_TRACKS.find((t) => t.id === hud.musicStyle)?.name ?? 'Music';
  const hudLayout = controls.hudLayout ?? DEFAULT_HUD_LAYOUT;
  const controlScale = controls.buttonSize * hudLayout.scale;

  const updateJoystick = (clientX: number, clientY: number) => {
    const el = joyRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const maxR = rect.width * 0.38;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR && dist > 0) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setKnob({ x: dx, y: dy });
    // +Y on screen is backward (-Z forward)
    onWalkJoystick(dx / maxR, -dy / maxR);
  };

  return (
    <div
      data-testid="walking-hud"
      className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-3 sm:p-4"
    >
      {/* Right-half Look Touch Zone (behind top/bottom buttons) */}
      <div
        aria-label="Walking Camera Look Zone"
        onPointerDown={(e) => {
          if (lookPointerId.current !== null) return;
          lookPointerId.current = e.pointerId;
          lastLook.current = { x: e.clientX, y: e.clientY };
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // ignore
          }
        }}
        onPointerMove={(e) => {
          if (e.pointerId !== lookPointerId.current) return;
          const dx = e.clientX - lastLook.current.x;
          const dy = e.clientY - lastLook.current.y;
          lastLook.current = { x: e.clientX, y: e.clientY };
          onWalkLook(dx, dy);
        }}
        onPointerUp={(e) => {
          if (e.pointerId === lookPointerId.current) lookPointerId.current = null;
        }}
        onPointerCancel={(e) => {
          if (e.pointerId === lookPointerId.current) lookPointerId.current = null;
        }}
        className="fixed right-0 inset-y-0 w-1/2 pointer-events-auto touch-none"
      />

      {/* TOP BAR */}
      <div className="relative z-10 flex items-start justify-between gap-2">
        <div className={`relative flex items-center gap-2 pointer-events-auto transition-opacity ${hud.uiHidden ? 'opacity-0' : ''}`}>
          <div className="flex items-stretch gap-0">
            <button
              type="button"
              onClick={onOpenMap}
              aria-label="Open World Map"
              className="h-9 px-3 rounded-l-lg bg-zinc-950/88 hover:bg-zinc-800 border border-zinc-700/80 text-zinc-100 flex items-center gap-1.5 text-xs font-semibold cursor-pointer"
            >
              <MapPin className="w-3.5 h-3.5 text-amber-400" />
              <span className="max-w-[120px] truncate">{hud.zoneName}</span>
            </button>
            <button
              type="button"
              data-testid="hud-reset-spawn-btn"
              aria-label="Reset to Spawn"
              onClick={onResetCar}
              className="h-9 px-2.5 bg-zinc-950/88 hover:bg-zinc-800 border border-l-0 border-zinc-700/80 text-zinc-100 flex items-center gap-1 text-[10px] font-bold tracking-wider cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 text-amber-400" />
              <span>RESET</span>
            </button>
            <div
              data-testid="hud-distance-km"
              className={`h-9 px-2.5 bg-zinc-950/88 border border-l-0 border-zinc-700/80 text-zinc-100 flex items-center gap-1 font-mono-tabular ${
                hud.multiplayer.connected ? '' : 'rounded-r-lg'
              }`}
            >
              <span className="text-xs font-bold text-white leading-none">
                {hud.distanceKm.toFixed(2)}
              </span>
              <span className="text-[9px] font-bold text-amber-400">KM</span>
            </div>

            {hud.multiplayer.connected && (
              <button
                type="button"
                data-testid="hud-chat-toggle-btn"
                aria-label="Multiplayer Chat"
                onClick={() => setChatOpen((prev) => !prev)}
                className={`relative h-9 px-2.5 rounded-r-lg border border-l-0 flex items-center gap-1 text-[10px] font-bold tracking-wider cursor-pointer ${
                  chatOpen
                    ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                    : 'bg-zinc-950/88 hover:bg-zinc-800 border-zinc-700/80 text-zinc-100'
                }`}
              >
                <MessageCircle className="w-3.5 h-3.5 text-emerald-400" />
                <span>CHAT</span>
                {unreadChatCount > 0 && (
                  <span className="px-1 rounded bg-emerald-400 text-zinc-950 text-[9px] font-mono-tabular">
                    {unreadChatCount}
                  </span>
                )}
              </button>
            )}
          </div>

          <span className="px-2.5 py-1.5 rounded-lg bg-emerald-950/85 border border-emerald-500/40 text-emerald-300 text-[11px] font-bold tracking-wider uppercase">
            ON FOOT · {hud.distanceToCarM}m TO {hud.vehicleId === 'helicopter' ? 'HELI' : 'CAR'}
          </span>

          {hud.multiplayer.connected && chatOpen && (
            <div
              data-testid="hud-chat-panel"
              onKeyDown={(e) => e.stopPropagation()}
              onKeyUp={(e) => e.stopPropagation()}
              className="absolute top-11 left-0 z-30 w-[280px] rounded-xl bg-zinc-950/95 border border-emerald-400/60 p-2.5 shadow-2xl space-y-2 text-xs"
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-emerald-300 text-[11px] uppercase tracking-wider">
                  Chat Server ({hud.multiplayer.peersCount + 1})
                </span>
                <button
                  type="button"
                  onClick={() => setChatOpen(false)}
                  className="text-zinc-400 hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="max-h-36 overflow-y-auto custom-scroll space-y-1 pr-1">
                {hud.multiplayer.chatMessages.length === 0 ? (
                  <div className="text-[11px] text-zinc-500">Chưa có tin nhắn.</div>
                ) : (
                  hud.multiplayer.chatMessages.map((m) => (
                    <div key={m.id} className="text-[11px] leading-snug break-words">
                      {m.isSystem ? (
                        <span className="text-amber-300 italic">{m.text}</span>
                      ) : (
                        <>
                          <span className="font-bold text-cyan-300">{m.senderName}: </span>
                          <span className="text-zinc-100">{m.text}</span>
                        </>
                      )}
                    </div>
                  ))
                )}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!chatDraft.trim()) return;
                  if (onSendChat?.(chatDraft)) {
                    setChatDraft('');
                  }
                }}
                className="flex items-center gap-1"
              >
                <input
                  type="text"
                  data-testid="hud-chat-input"
                  maxLength={180}
                  value={chatDraft}
                  onChange={(e) => setChatDraft(e.target.value)}
                  placeholder="Nhắn với server..."
                  className="flex-1 px-2 py-1 rounded bg-zinc-900 border border-zinc-700 text-white text-[11px] focus:outline-none focus:border-emerald-400"
                />
                <button
                  type="submit"
                  data-testid="hud-chat-send-btn"
                  className="px-2 py-1 rounded bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5 pointer-events-auto">
          <div className={`flex items-center gap-1.5 transition-opacity ${hud.uiHidden ? 'opacity-0' : ''}`}>
          <div className="hidden lg:flex items-center gap-1 px-2 py-1 rounded-lg bg-zinc-950/85 border border-zinc-700/80 text-[11px] text-zinc-200">
            <Music className="w-3.5 h-3.5 text-sky-400" />
            <span className="max-w-[96px] truncate">{currentTrackName}</span>
            <button
              type="button"
              aria-label={hud.musicPlaying ? 'Pause Music' : 'Play Music'}
              onClick={onToggleMusicPlaying}
              className="p-1 rounded hover:bg-zinc-800 cursor-pointer"
            >
              {hud.musicPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
            </button>
          </div>

          <button
            type="button"
            data-testid="hud-model-btn"
            onClick={onOpenModels}
            className="h-9 px-2.5 rounded-lg bg-zinc-950/90 hover:bg-zinc-800 border border-sky-500/60 text-sky-200 flex items-center gap-1 text-[10px] font-bold tracking-wider cursor-pointer"
          >
            <Rocket className="w-3.5 h-3.5 text-sky-400" />
            <span>MODEL</span>
          </button>

          <button
            type="button"
            data-testid="hud-mp-btn"
            aria-label="Open Multiplayer"
            onClick={onOpenMultiplayer}
            className="h-9 px-2.5 rounded-lg bg-zinc-950/90 hover:bg-zinc-800 border border-zinc-700/80 text-zinc-200 flex items-center gap-1 text-[10px] font-bold tracking-wider cursor-pointer"
          >
            <Users className="w-3.5 h-3.5 text-emerald-400" />
            <span className="hidden sm:inline">MP</span>
          </button>

          <button
            type="button"
            data-testid="hud-settings-btn"
            onClick={onOpenSettings}
            className="h-9 px-2.5 rounded-lg bg-zinc-950/90 hover:bg-zinc-800 border border-zinc-700/80 text-zinc-100 flex items-center gap-1 text-[10px] font-bold tracking-wider cursor-pointer"
          >
            <Sliders className="w-3.5 h-3.5 text-amber-400" />
            <span className="hidden md:inline">SETTINGS</span>
          </button>
          </div>

          <button
            type="button"
            data-testid="hide-all-ui-btn"
            aria-label={hud.uiHidden ? 'Show All UI' : 'Hide All UI'}
            onClick={onToggleUiHidden}
            className={`w-9 h-9 rounded-lg bg-zinc-950/85 hover:bg-zinc-800 border border-zinc-700/80 text-zinc-300 hover:text-white flex items-center justify-center cursor-pointer transition-opacity ${
              hud.uiHidden ? 'opacity-25 hover:opacity-100' : 'opacity-100'
            }`}
          >
            {hud.uiHidden ? <Eye className="w-3.5 h-3.5 text-sky-400" /> : <EyeOff className="w-3.5 h-3.5" />}
          </button>

          <div className={`flex items-center gap-1.5 transition-opacity ${hud.uiHidden ? 'opacity-0' : ''}`}>
          <button
            type="button"
            aria-label="Pause Game"
            onClick={onPause}
            className="w-9 h-9 rounded-lg bg-zinc-950/85 hover:bg-zinc-800 border border-zinc-700/80 text-zinc-100 flex items-center justify-center cursor-pointer"
          >
            <Pause className="w-4 h-4" />
          </button>
          </div>
        </div>
      </div>

      {/* BOTTOM CONTROLS: Left Virtual Joystick & Right Jump / Enter Car */}
      <div className="relative z-10 flex items-end justify-between pb-1">
        <div
          ref={joyRef}
          aria-label="Walk Movement Joystick"
          style={{
            transform: `translateY(${hudLayout.buttonOffsetY}px) scale(${controlScale})`,
            opacity: hud.uiHidden ? 0 : controls.buttonOpacity,
          }}
          onPointerDown={(e) => {
            e.preventDefault();
            joyPointerId.current = e.pointerId;
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              // ignore
            }
            updateJoystick(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (e.pointerId !== joyPointerId.current) return;
            updateJoystick(e.clientX, e.clientY);
          }}
          onPointerUp={(e) => {
            if (e.pointerId !== joyPointerId.current) return;
            joyPointerId.current = null;
            setKnob({ x: 0, y: 0 });
            onWalkJoystick(0, 0);
          }}
          onPointerCancel={() => {
            joyPointerId.current = null;
            setKnob({ x: 0, y: 0 });
            onWalkJoystick(0, 0);
          }}
          className="pointer-events-auto origin-bottom-left relative w-28 h-28 rounded-full bg-zinc-950/75 border-2 border-zinc-600/80 flex items-center justify-center touch-none select-none cursor-grab"
        >
          <div className="w-10 h-10 rounded-full border border-zinc-700/60" />
          <div
            style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}
            className="absolute w-11 h-11 rounded-full bg-amber-500/90 border-2 border-amber-200 shadow-lg pointer-events-none"
          />
          <span className="absolute -bottom-5 text-[10px] font-semibold tracking-wider text-zinc-400">
            MOVE / RUN
          </span>
        </div>

        {!hud.uiHidden && (
          <div className="hidden sm:block text-[11px] text-zinc-400 bg-zinc-950/70 px-3 py-1 rounded-full border border-zinc-800">
            WASD Move · Drag Right Look · Space Jump · F Enter Car
          </div>
        )}

        <div
          style={{
            transform: `translateY(${hudLayout.buttonOffsetY}px) scale(${controlScale})`,
            opacity: hud.uiHidden ? 0 : controls.buttonOpacity,
          }}
          className="pointer-events-auto origin-bottom-right flex items-center gap-2.5"
        >
          <button
            type="button"
            data-testid="enter-car-btn"
            disabled={!hud.canEnterVehicle}
            onClick={onEnterVehicle}
            className={`h-14 px-4 rounded-xl border-2 font-display font-bold text-xs tracking-wider flex items-center gap-2 transition-all ${
              hud.canEnterVehicle
                ? 'bg-amber-500 border-amber-300 text-zinc-950 cursor-pointer shadow-lg hover:bg-amber-400'
                : 'bg-zinc-950/70 border-zinc-800 text-zinc-500 cursor-not-allowed'
            }`}
          >
            <CarFront className="w-4 h-4" />
            <span>
              {hud.canEnterVehicle
                ? hud.vehicleId === 'helicopter'
                  ? 'ENTER HELI'
                  : 'ENTER CAR'
                : `${hud.vehicleId === 'helicopter' ? 'HELI' : 'CAR'} ${hud.distanceToCarM}m`}
            </span>
          </button>

          <button
            type="button"
            aria-label="Jump"
            onPointerDown={(e) => {
              e.preventDefault();
              onJump();
            }}
            className="w-16 h-16 rounded-xl bg-sky-950/90 border-2 border-sky-400/80 active:bg-sky-500 active:text-zinc-950 text-sky-200 flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold tracking-wider cursor-pointer select-none"
          >
            <ArrowUp className="w-5 h-5" />
            <span>JUMP</span>
          </button>
        </div>
      </div>
    </div>
  );
};
