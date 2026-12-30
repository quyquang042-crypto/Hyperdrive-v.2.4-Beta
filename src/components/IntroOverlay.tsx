import React, { useEffect, useRef, useState } from 'react';
import { Play } from 'lucide-react';

interface IntroOverlayProps {
  onComplete: () => void;
  onStartGatePassed?: () => void;
  onUnlockAudio?: () => void;
}

const GAME_AVATAR_SRC = '/assets/aistudio/intro_avatar.jpg';
const SUPERCAR_VIDEO_SRC = '/assets/aistudio/YouCut_20261226_230410789_ed54b183.mp4';
const FAVSTUDIO_SRC = '/assets/aistudio/intro_favstudio.jpg';
const INTRO_PART_MS = 6000;
const SUPERCAR_VIDEO_FALLBACK_MS = 15000;

type IntroPhase = 'start_gate' | 'hyperdrive' | 'favstudio' | 'supercar_video' | 'done';

export const IntroOverlay: React.FC<IntroOverlayProps> = ({
  onComplete,
  onStartGatePassed,
  onUnlockAudio,
}) => {
  const [phase, setPhase] = useState<IntroPhase>('start_gate');
  const [fadingOut, setFadingOut] = useState(false);
  const [videoDurationMs, setVideoDurationMs] = useState<number>(8400);
  const completedRef = useRef(false);
  const phaseTimerRef = useRef<number | null>(null);
  const exitTimerRef = useRef<number | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const clearPhaseTimer = () => {
    if (phaseTimerRef.current !== null) {
      window.clearTimeout(phaseTimerRef.current);
      phaseTimerRef.current = null;
    }
  };

  const clearExitTimer = () => {
    if (exitTimerRef.current !== null) {
      window.clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }
  };

  const finishIntro = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    clearPhaseTimer();
    if (videoRef.current) {
      try {
        videoRef.current.pause();
      } catch {
        // ignore video pause errors
      }
    }
    setFadingOut(true);
    setPhase('done');
    clearExitTimer();
    exitTimerRef.current = window.setTimeout(() => {
      exitTimerRef.current = null;
      onCompleteRef.current();
    }, 320);
  };

  const handleStartClick = () => {
    onUnlockAudio?.();
    onStartGatePassed?.();
    setPhase('hyperdrive');
  };

  const scheduleVideoSafetyTimeout = (durationSec?: number) => {
    clearPhaseTimer();
    const ms =
      typeof durationSec === 'number' && Number.isFinite(durationSec) && durationSec > 1
        ? Math.ceil(durationSec * 1000) + 2500
        : SUPERCAR_VIDEO_FALLBACK_MS;
    phaseTimerRef.current = window.setTimeout(() => {
      finishIntro();
    }, ms);
  };

  // Clear exit timer ONLY on unmount so setting phase='done' never cancels onComplete()
  useEffect(() => {
    return () => {
      clearPhaseTimer();
      clearExitTimer();
    };
  }, []);

  useEffect(() => {
    clearPhaseTimer();
    if (phase === 'hyperdrive') {
      phaseTimerRef.current = window.setTimeout(() => {
        setPhase('favstudio');
      }, INTRO_PART_MS);
    } else if (phase === 'favstudio') {
      phaseTimerRef.current = window.setTimeout(() => {
        setPhase('supercar_video');
      }, INTRO_PART_MS);
    } else if (phase === 'supercar_video') {
      const vid = videoRef.current;
      if (vid) {
        vid.currentTime = 0;
        vid.muted = false;
        const p = vid.play();
        if (p && typeof p.catch === 'function') {
          p.catch(() => {
            vid.muted = true;
            void vid.play().catch(() => {
              finishIntro();
            });
          });
        }
        scheduleVideoSafetyTimeout(vid.duration);
      } else {
        scheduleVideoSafetyTimeout();
      }
    }
    return clearPhaseTimer;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  // Preload splash images so both 6s intros show immediately at full quality
  useEffect(() => {
    const img1 = new Image();
    img1.src = GAME_AVATAR_SRC;
    const img2 = new Image();
    img2.src = FAVSTUDIO_SRC;
  }, []);

  // Phase 0: Pure black screen with neon zooming START button (NO audio until clicked)
  if (phase === 'start_gate') {
    return (
      <div
        data-testid="start-gate-overlay"
        className="fixed inset-0 z-[100] bg-black flex items-center justify-center overflow-hidden select-none"
      >
        <style>{`
          @keyframes hdNeonZoomPulse {
            0%, 100% {
              transform: scale(0.95);
              box-shadow:
                0 0 18px rgba(6, 182, 212, 0.55),
                0 0 42px rgba(6, 182, 212, 0.3),
                inset 0 0 18px rgba(6, 182, 212, 0.25);
            }
            50% {
              transform: scale(1.09);
              box-shadow:
                0 0 28px rgba(34, 211, 238, 0.9),
                0 0 72px rgba(245, 158, 11, 0.42),
                inset 0 0 24px rgba(34, 211, 238, 0.45);
            }
          }
          @keyframes hdStartRing {
            0% { transform: scale(0.92); opacity: 0.7; }
            100% { transform: scale(1.48); opacity: 0; }
          }
        `}</style>

        <div className="relative flex items-center justify-center">
          <div
            className="absolute inset-0 rounded-full border border-cyan-400/50 pointer-events-none"
            style={{ animation: 'hdStartRing 2.2s ease-out infinite' }}
          />
          <button
            type="button"
            data-testid="intro-start-gate-btn"
            onClick={handleStartClick}
            className="relative px-12 sm:px-16 py-5 sm:py-6 rounded-full bg-black border-2 border-cyan-400 text-cyan-200 font-display font-black tracking-[0.28em] text-2xl sm:text-3xl uppercase flex items-center gap-3.5 cursor-pointer hover:text-white hover:border-amber-300 transition-colors"
            style={{
              animation: 'hdNeonZoomPulse 1.9s ease-in-out infinite',
              textShadow: '0 0 14px rgba(34, 211, 238, 0.95), 0 0 28px rgba(6, 182, 212, 0.5)',
            }}
          >
            <Play className="w-6 h-6 sm:w-7 sm:h-7 fill-cyan-300 text-cyan-300 shrink-0" />
            <span>Start</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      data-testid="intro-overlay"
      className={`fixed inset-0 z-[100] bg-black flex items-center justify-center overflow-hidden select-none transition-opacity duration-300 ${
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <style>{`
        @keyframes hdLogoReveal6s {
          0% { opacity: 0; transform: scale(0.88); }
          14% { opacity: 1; transform: scale(1.0); }
          82% { opacity: 1; transform: scale(1.04); }
          100% { opacity: 0; transform: scale(1.08); }
        }
        @keyframes hdAvatarFloat6s {
          0% { opacity: 0; transform: scale(0.76) translateY(14px); filter: brightness(0.5); }
          18% { opacity: 1; transform: scale(1) translateY(0); filter: brightness(1.05); }
          82% { opacity: 1; transform: scale(1.03) translateY(-3px); filter: brightness(1.1); }
          100% { opacity: 0; transform: scale(1.07) translateY(-6px); filter: brightness(1.2); }
        }
        @keyframes hdFavZoom6s {
          0% { opacity: 0; transform: scale(0.92); filter: brightness(0.45); }
          15% { opacity: 1; transform: scale(1.0); filter: brightness(1.02); }
          84% { opacity: 1; transform: scale(1.06); filter: brightness(1.06); }
          100% { opacity: 0; transform: scale(1.1); filter: brightness(0.9); }
        }
        @keyframes hdProgress6s {
          0% { transform: scaleX(0); }
          100% { transform: scaleX(1); }
        }
      `}</style>

      {phase === 'hyperdrive' && (
        <div
          key="phase-hyperdrive"
          data-testid="intro-phase-hyperdrive"
          className="relative flex flex-col items-center justify-center px-6 text-center"
        >
          <div
            className="w-72 h-72 sm:w-96 sm:h-96 rounded-full blur-3xl opacity-30 pointer-events-none absolute"
            style={{
              background:
                'radial-gradient(circle, rgba(245,158,11,0.7) 0%, rgba(6,182,212,0.45) 48%, rgba(0,0,0,0) 75%)',
            }}
          />

          <div
            className="relative w-32 h-32 sm:w-44 sm:h-44 rounded-3xl overflow-hidden border-2 border-amber-400/75 shadow-[0_0_55px_rgba(245,158,11,0.38)] bg-zinc-950"
            style={{ animation: 'hdAvatarFloat6s 6s cubic-bezier(0.22, 1, 0.36, 1) forwards' }}
          >
            <img
              src={GAME_AVATAR_SRC}
              alt="HYPERDRIVE"
              className="w-full h-full object-cover"
            />
          </div>

          <div
            className="relative mt-5 sm:mt-6 flex flex-col items-center"
            style={{ animation: 'hdLogoReveal6s 6s cubic-bezier(0.22, 1, 0.36, 1) forwards' }}
          >
            <div className="font-display font-black text-3xl sm:text-5xl tracking-[0.22em] text-white uppercase">
              HYPERDRIVE
            </div>
            <div className="mt-1.5 text-xs sm:text-sm font-mono-tabular font-bold tracking-[0.26em] text-amber-400 uppercase">
              By: QQuysDev
            </div>
            <div className="mt-1 text-[10px] font-mono-tabular tracking-[0.22em] text-cyan-300/70 uppercase">
              Beyond Limits · v2.4.7 Beta
            </div>
          </div>

          <div className="mt-6 w-44 sm:w-56 h-0.5 bg-zinc-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-amber-400 via-cyan-300 to-amber-400 origin-left"
              style={{ animation: 'hdProgress6s 6s linear forwards' }}
            />
          </div>
        </div>
      )}

      {phase === 'favstudio' && (
        <div
          key="phase-favstudio"
          data-testid="intro-phase-favstudio"
          className="relative w-full h-full flex flex-col items-center justify-center px-6 bg-black"
        >
          {/* Preload supercar video quietly during FavStudio so it starts instantaneously */}
          <link rel="preload" as="video" href={SUPERCAR_VIDEO_SRC} type="video/mp4" />

          <div
            className="absolute inset-0 pointer-events-none opacity-35"
            style={{
              background:
                'radial-gradient(circle at 50% 48%, rgba(56,189,248,0.45) 0%, rgba(14,165,233,0.12) 45%, rgba(0,0,0,0) 75%)',
            }}
          />

          <div
            className="relative flex flex-col items-center justify-center max-w-[min(86vw,520px)]"
            style={{ animation: 'hdFavZoom6s 6s cubic-bezier(0.22, 1, 0.36, 1) forwards' }}
          >
            <img
              src={FAVSTUDIO_SRC}
              alt="FavStudio"
              className="w-60 h-60 sm:w-72 sm:h-72 object-contain rounded-2xl shadow-[0_0_64px_rgba(56,189,248,0.45)] border border-sky-400/35"
            />
            <div className="mt-4 font-display font-black text-2xl sm:text-3xl tracking-[0.26em] text-sky-200 uppercase">
              FavStudio
            </div>
            <div className="mt-1 text-[10px] font-mono-tabular tracking-[0.28em] text-sky-400/80 uppercase">
              Create · Develop · Beyond
            </div>
          </div>

          <div className="absolute bottom-6 w-44 sm:w-56 h-0.5 bg-zinc-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-sky-500 via-cyan-200 to-sky-500 origin-left"
              style={{ animation: 'hdProgress6s 6s linear forwards' }}
            />
          </div>
        </div>
      )}

      {phase === 'supercar_video' && (
        <div
          key="phase-supercar-video"
          data-testid="intro-phase-supercar-video"
          className="relative w-full h-full flex items-center justify-center bg-black overflow-hidden"
        >
          <video
            ref={videoRef}
            src={SUPERCAR_VIDEO_SRC}
            autoPlay
            playsInline
            preload="auto"
            onLoadedMetadata={(e) => {
              const dur = e.currentTarget.duration;
              if (Number.isFinite(dur) && dur > 1) {
                setVideoDurationMs(Math.ceil(dur * 1000));
                scheduleVideoSafetyTimeout(dur);
              }
            }}
            onEnded={finishIntro}
            onError={finishIntro}
            className="w-full h-full object-contain sm:object-cover bg-black"
          />
          <div className="absolute bottom-6 w-44 sm:w-56 h-0.5 bg-zinc-800/80 rounded-full overflow-hidden pointer-events-none">
            <div
              className="h-full bg-gradient-to-r from-cyan-400 via-amber-300 to-cyan-400 origin-left"
              style={{ animation: `hdProgress6s ${videoDurationMs}ms linear forwards` }}
            />
          </div>
        </div>
      )}

      <button
        type="button"
        data-testid="intro-skip-btn"
        onClick={finishIntro}
        className="absolute bottom-4 right-5 px-3.5 py-1.5 rounded-lg bg-zinc-900/85 hover:bg-zinc-800 border border-zinc-700/80 text-zinc-300 hover:text-white text-[11px] font-semibold tracking-wider uppercase cursor-pointer transition-colors"
      >
        Bỏ qua
      </button>
    </div>
  );
};
