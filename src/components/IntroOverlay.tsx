import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Volume2 } from 'lucide-react';

interface IntroOverlayProps {
  onComplete: () => void;
  onRequestAudio?: () => void;
}

type IntroPhase =
  | 'prelude'
  | 'video'
  | 'fade_black'
  | 'avatar_reveal'
  | 'fade_out';

const INTRO_VIDEO_SRC = '/assets/aistudio/YouCut_20261226_230410789_ed54b183.mp4';
const INTRO_AVATAR_SRC = '/assets/aistudio/file_0000000020e8920691dc6fd43fd33425_8fc86a37.png';

export const IntroOverlay: React.FC<IntroOverlayProps> = ({
  onComplete,
  onRequestAudio,
}) => {
  const [phase, setPhase] = useState<IntroPhase>('prelude');
  const [needsGesture, setNeedsGesture] = useState(false);
  const [avatarZoomed, setAvatarZoomed] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const completedRef = useRef(false);
  const fadeTimerRef = useRef<number | null>(null);
  const revealTimerRef = useRef<number | null>(null);
  const endFadeTimerRef = useRef<number | null>(null);
  const doneTimerRef = useRef<number | null>(null);

  const clearTimers = useCallback(() => {
    if (fadeTimerRef.current !== null) window.clearTimeout(fadeTimerRef.current);
    if (revealTimerRef.current !== null) window.clearTimeout(revealTimerRef.current);
    if (endFadeTimerRef.current !== null) window.clearTimeout(endFadeTimerRef.current);
    if (doneTimerRef.current !== null) window.clearTimeout(doneTimerRef.current);
    fadeTimerRef.current = null;
    revealTimerRef.current = null;
    endFadeTimerRef.current = null;
    doneTimerRef.current = null;
  }, []);

  const finishIntro = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    clearTimers();
    const vid = videoRef.current;
    if (vid) {
      vid.pause();
    }
    onComplete();
  }, [clearTimers, onComplete]);

  const scheduleAfterVideoStart = useCallback(() => {
    clearTimers();
    // Play 6 seconds of video, then fade screen gradually to black
    fadeTimerRef.current = window.setTimeout(() => {
      setPhase('fade_black');
      const vid = videoRef.current;
      if (vid) {
        // Gently fade video volume out over the dark transition without muting early
        const startVol = vid.volume;
        const startMs = performance.now();
        const stepVol = () => {
          const t = Math.min(1, (performance.now() - startMs) / 900);
          if (videoRef.current) {
            videoRef.current.volume = Math.max(0, startVol * (1 - t));
          }
          if (t < 1) {
            window.requestAnimationFrame(stepVol);
          } else {
            videoRef.current?.pause();
          }
        };
        window.requestAnimationFrame(stepVol);
      }

      // 3 seconds after fading to black, reveal game avatar + Hyperdrive text with gentle zoom-in
      revealTimerRef.current = window.setTimeout(() => {
        setPhase('avatar_reveal');
        window.requestAnimationFrame(() => {
          window.requestAnimationFrame(() => {
            setAvatarZoomed(true);
          });
        });

        endFadeTimerRef.current = window.setTimeout(() => {
          setPhase('fade_out');
          doneTimerRef.current = window.setTimeout(() => {
            finishIntro();
          }, 700);
        }, 2800);
      }, 3000);
    }, 6000);
  }, [clearTimers, finishIntro]);

  const startUnmutedVideo = useCallback(async () => {
    const vid = videoRef.current;
    if (!vid || completedRef.current) return;
    try {
      vid.muted = false;
      vid.volume = 1;
      vid.currentTime = 0;
      await vid.play();
      setNeedsGesture(false);
      setPhase('video');
      scheduleAfterVideoStart();
    } catch {
      // Autoplay with audio was blocked by the browser; wait for user tap while keeping unmuted!
      setNeedsGesture(true);
      setPhase('video');
    }
  }, [scheduleAfterVideoStart]);

  useEffect(() => {
    onRequestAudio?.();
    const preludeTimer = window.setTimeout(() => {
      void startUnmutedVideo();
    }, 2500);
    return () => {
      window.clearTimeout(preludeTimer);
      clearTimers();
    };
  }, [clearTimers, onRequestAudio, startUnmutedVideo]);

  useEffect(() => {
    if (!needsGesture || phase !== 'video') return;
    const handleUnlock = () => {
      onRequestAudio?.();
      void startUnmutedVideo();
    };
    window.addEventListener('pointerdown', handleUnlock, { once: true });
    window.addEventListener('keydown', handleUnlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', handleUnlock);
      window.removeEventListener('keydown', handleUnlock);
    };
  }, [needsGesture, onRequestAudio, phase, startUnmutedVideo]);

  const isVideoVisible = phase === 'video';
  const isAvatarVisible = phase === 'avatar_reveal' || phase === 'fade_out';

  return (
    <div
      data-testid="intro-overlay"
      className={`fixed inset-0 z-50 bg-black flex items-center justify-center overflow-hidden transition-opacity duration-700 ${
        phase === 'fade_out' ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Subtle Skip Button */}
      <button
        type="button"
        data-testid="intro-skip-btn"
        onClick={finishIntro}
        className="fixed top-4 right-4 z-[60] px-3 py-1.5 rounded-lg bg-zinc-950/75 border border-zinc-700/80 text-[11px] font-semibold tracking-wider uppercase text-zinc-300 hover:text-white hover:border-amber-400/70 transition-colors cursor-pointer"
      >
        Bỏ qua
      </button>

      {/* Phase 1 (0s - 2.5s): Prelude subtle dark atmosphere while preloading media */}
      <div
        aria-hidden="true"
        className={`absolute inset-0 flex flex-col items-center justify-center transition-opacity duration-700 ${
          phase === 'prelude' ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
        style={{
          background:
            'radial-gradient(ellipse 65% 45% at 50% 50%, rgba(245, 158, 11, 0.14) 0%, rgba(2, 6, 23, 0.96) 72%, #000000 100%)',
        }}
      >
        <div className="text-[11px] font-display font-bold uppercase tracking-[0.38em] text-amber-300/80 animate-pulse">
          HYPERDRIVE
        </div>
      </div>

      {/* Phase 2 (2.5s -> +6.0s): Attached Intro Video with FULL audio (never muted) */}
      <video
        ref={videoRef}
        data-testid="intro-video"
        src={INTRO_VIDEO_SRC}
        preload="auto"
        playsInline
        muted={false}
        onError={() => {
          // If media cannot load, fall straight through to the avatar reveal sequence
          if (phase === 'video' || phase === 'prelude') {
            setNeedsGesture(false);
            setPhase('fade_black');
            revealTimerRef.current = window.setTimeout(() => {
              setPhase('avatar_reveal');
              window.requestAnimationFrame(() => setAvatarZoomed(true));
              endFadeTimerRef.current = window.setTimeout(() => {
                setPhase('fade_out');
                doneTimerRef.current = window.setTimeout(finishIntro, 700);
              }, 2800);
            }, 900);
          }
        }}
        className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-1000 ${
          isVideoVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      />

      {/* Tap-to-play full-audio prompt ONLY if browser autoplay policy blocks unmuted playback */}
      {phase === 'video' && needsGesture && (
        <div className="relative z-40 flex flex-col items-center gap-3 px-6 text-center">
          <button
            type="button"
            data-testid="intro-unmuted-play-btn"
            onClick={() => {
              onRequestAudio?.();
              void startUnmutedVideo();
            }}
            className="px-6 py-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-zinc-950 font-display font-bold text-sm sm:text-base tracking-wide flex items-center gap-2.5 shadow-[0_0_32px_rgba(251,191,36,0.45)] cursor-pointer transition-transform active:scale-95"
          >
            <Volume2 className="w-5 h-5" />
            <span>Chạm để phát Intro (Full Âm Thanh)</span>
          </button>
        </div>
      )}

      {/* Phase 4 (3s after fade to black): Avatar + HYPERDRIVE text gentle zoom-in */}
      <div
        data-testid="intro-avatar-reveal"
        className={`relative z-30 flex flex-col items-center justify-center gap-5 select-none transition-opacity duration-1000 ${
          isAvatarVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        <div
          className="will-change-transform transition-transform duration-[2600ms] ease-out"
          style={{
            transform: avatarZoomed ? 'scale(1.06)' : 'scale(0.90)',
          }}
        >
          <img
            src={INTRO_AVATAR_SRC}
            alt="Hyperdrive Logo"
            className="w-36 h-36 sm:w-48 sm:h-48 rounded-[2rem] object-cover shadow-[0_0_55px_rgba(245,158,11,0.38),0_0_24px_rgba(56,189,248,0.28)] border border-amber-300/35"
          />
        </div>

        <h1
          data-testid="intro-creator-text"
          className="font-display text-4xl sm:text-6xl font-bold tracking-[0.22em] text-white will-change-transform transition-transform duration-[2600ms] ease-out"
          style={{
            transform: avatarZoomed ? 'scale(1.06)' : 'scale(0.90)',
            textShadow: '0 0 34px rgba(251, 191, 36, 0.42), 0 0 12px rgba(56, 189, 248, 0.3)',
          }}
        >
          HYPERDRIVE
        </h1>
      </div>
    </div>
  );
};
