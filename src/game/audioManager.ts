import { AudioSettings, LightSpeedStage, MusicStyleId, VehicleDynamicState, VehicleStyleId } from './types';
import {
  createSonicMilestoneState,
  evaluateSonicMilestones,
  SONIC_BOOM_MP3_URL,
  type SonicMilestoneState,
} from './sonicBoomSystem';

export const CUSTOM_BGM_URL = '/assets/aistudio/Speedster_s_Dash_c2e0555f.m4a';
export const HYPERSONG_BGM_URL = '/assets/aistudio/T_c____C_c_H_n_08363e27.m4a';
export const BEYOND_LIMITS_BGM_URL = '/assets/aistudio/Beyond_Limits_0cd5988d.mp3';

export const MUSIC_TRACKS: { id: MusicStyleId; name: string; bpm: number; url: string }[] = [
  { id: 'hypersong', name: 'Hypersong', bpm: 146, url: HYPERSONG_BGM_URL },
  { id: 'beyond_limits', name: 'Beyond Limits', bpm: 142, url: BEYOND_LIMITS_BGM_URL },
  { id: 'custom_dash', name: "Speedster's Dash", bpm: 138, url: CUSTOM_BGM_URL },
];

/**
 * Procedural Web Audio API sound engine:
 * - Multi-harmonic hypercar V12/W16 exhaust + turbo spool whistle
 * - Supersonic Sonic Boom shockwave on crossing 1,235 km/h
 * - Speed-proportional wind rush & tire screech
 * - Walking footsteps & jump SFX
 * - 4 selectable original procedural music styles (Electronic, Synthwave, Cinematic, Ambient)
 */
export class AudioManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private envGain: GainNode | null = null;
  private fxGain: GainNode | null = null;

  private engOsc1: OscillatorNode | null = null;
  private engOsc2: OscillatorNode | null = null;
  private engOsc3: OscillatorNode | null = null;
  private engSub: OscillatorNode | null = null;
  private turboOsc: OscillatorNode | null = null;
  private turboGain: GainNode | null = null;
  private engFilter: BiquadFilterNode | null = null;
  private engBusGain: GainNode | null = null;

  private windFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private hyperWindFilter: BiquadFilterNode | null = null;
  private hyperWindGain: GainNode | null = null;
  private hyperWindOsc: OscillatorNode | null = null;
  private hyperWhistleGain: GainNode | null = null;
  private tireFilter: BiquadFilterNode | null = null;
  private tireGain: GainNode | null = null;
  private npcOsc: OscillatorNode | null = null;
  private npcOsc2: OscillatorNode | null = null;
  private npcFilter: BiquadFilterNode | null = null;
  private npcGain: GainNode | null = null;
  private npcPassCooldown = 0;
  private lightningOsc: OscillatorNode | null = null;
  private lightningBuzzOsc: OscillatorNode | null = null;
  private lightningFilter: BiquadFilterNode | null = null;
  private lightningGain: GainNode | null = null;
  private caveDelay: DelayNode | null = null;
  private caveFeedbackGain: GainNode | null = null;
  private caveToneFilter: BiquadFilterNode | null = null;
  private caveWetGain: GainNode | null = null;
  private heliTurbineOsc: OscillatorNode | null = null;
  private heliTurbineGain: GainNode | null = null;
  private heliTailOsc: OscillatorNode | null = null;
  private heliTailGain: GainNode | null = null;
  private heliBladeFilter: BiquadFilterNode | null = null;
  private heliBladeGain: GainNode | null = null;
  private heliBladeLfo: OscillatorNode | null = null;
  private heliBladeLfoGain: GainNode | null = null;
  private lsOsc: OscillatorNode | null = null;
  private lsSubOsc: OscillatorNode | null = null;
  private lsFilter: BiquadFilterNode | null = null;
  private lsGain: GainNode | null = null;
  private cosmicPadOsc: OscillatorNode | null = null;
  private cosmicPadOsc2: OscillatorNode | null = null;
  private cosmicPadFilter: BiquadFilterNode | null = null;
  private cosmicPadGain: GainNode | null = null;
  private deepSpaceSubOsc: OscillatorNode | null = null;
  private deepSpaceHarmOsc: OscillatorNode | null = null;
  private deepSpaceNoiseFilter: BiquadFilterNode | null = null;
  private deepSpaceGain: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;

  private muted = false;
  private initialized = false;
  private lastGear = 1;
  private wasSupersonic = false;
  private sonicBoomDetector: SonicMilestoneState = createSonicMilestoneState();
  private sonicBoomBuffer: AudioBuffer | null = null;
  private sonicBoomLoadStarted = false;
  private sonicBoomFallbackEl: HTMLAudioElement | null = null;
  private prevThrottle = 0;
  private crackleCooldown = 0;
  private bgmAudio: HTMLAudioElement | null = null;
  private currentBgmUrl: string = HYPERSONG_BGM_URL;
  private bgmPausedByScreen = false;
  private introCinematicPlayed = false;
  private unlockListenersAttached = false;
  private onUnlockGestureBound: (() => void) | null = null;
  private settings: AudioSettings = {
    masterVolume: 0.75,
    engineVolume: 0.85,
    musicVolume: 0.55,
    environmentVolume: 0.65,
    effectsVolume: 0.8,
    uiVolume: 0.7,
    musicStyle: 'beyond_limits',
    musicPlaying: true,
    soundEffectsEnabled: true,
    backgroundMusicEnabled: true,
  };

  public init(): void {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      this.syncBgmPlayback();
      return;
    }
    const userActivation =
      typeof navigator !== 'undefined'
        ? (navigator as unknown as { userActivation?: { hasBeenActive: boolean } }).userActivation
        : undefined;
    if (userActivation && !userActivation.hasBeenActive) {
      return;
    }
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.connect(this.ctx.destination);

      this.engineGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.envGain = this.ctx.createGain();
      this.fxGain = this.ctx.createGain();

      this.engineGain.connect(this.masterGain);
      this.musicGain.connect(this.masterGain);
      this.envGain.connect(this.masterGain);
      this.fxGain.connect(this.masterGain);

      // Subterranean Cave Echo / Reverb bus (activated dynamically inside Endless Cave)
      this.caveDelay = this.ctx.createDelay(0.6);
      this.caveDelay.delayTime.value = 0.14;
      this.caveToneFilter = this.ctx.createBiquadFilter();
      this.caveToneFilter.type = 'lowpass';
      this.caveToneFilter.frequency.value = 1650;
      this.caveFeedbackGain = this.ctx.createGain();
      this.caveFeedbackGain.gain.value = 0.28;
      this.caveWetGain = this.ctx.createGain();
      this.caveWetGain.gain.value = 0;

      this.engineGain.connect(this.caveDelay);
      this.fxGain.connect(this.caveDelay);
      this.caveDelay.connect(this.caveToneFilter);
      this.caveToneFilter.connect(this.caveFeedbackGain);
      this.caveFeedbackGain.connect(this.caveDelay);
      this.caveToneFilter.connect(this.caveWetGain);
      this.caveWetGain.connect(this.masterGain);

      this.engFilter = this.ctx.createBiquadFilter();
      this.engFilter.type = 'lowpass';
      this.engFilter.frequency.value = 380;
      this.engFilter.Q.value = 3.4;

      const engPre = this.ctx.createGain();
      engPre.gain.value = 0.24;
      this.engBusGain = this.ctx.createGain();
      this.engBusGain.gain.value = 1;
      this.engFilter.connect(engPre);
      engPre.connect(this.engBusGain);
      this.engBusGain.connect(this.engineGain);

      this.engOsc1 = this.ctx.createOscillator();
      this.engOsc1.type = 'sawtooth';
      this.engOsc1.frequency.value = 55;
      this.engOsc1.connect(this.engFilter);

      this.engOsc2 = this.ctx.createOscillator();
      this.engOsc2.type = 'sawtooth';
      this.engOsc2.detune.value = 14;
      this.engOsc2.frequency.value = 110;
      this.engOsc2.connect(this.engFilter);

      this.engSub = this.ctx.createOscillator();
      this.engSub.type = 'triangle';
      this.engSub.frequency.value = 28;
      this.engSub.connect(this.engFilter);

      this.engOsc3 = this.ctx.createOscillator();
      this.engOsc3.type = 'triangle';
      this.engOsc3.frequency.value = 140;
      const osc3Gain = this.ctx.createGain();
      osc3Gain.gain.value = 0.38;
      this.engOsc3.connect(osc3Gain);
      osc3Gain.connect(this.engFilter);

      this.turboOsc = this.ctx.createOscillator();
      this.turboOsc.type = 'sine';
      this.turboOsc.frequency.value = 1800;
      this.turboGain = this.ctx.createGain();
      this.turboGain.gain.value = 0;
      this.turboOsc.connect(this.turboGain);
      this.turboGain.connect(this.engineGain);

      this.engOsc1.start();
      this.engOsc2.start();
      this.engOsc3.start();
      this.engSub.start();
      this.turboOsc.start();

      const bufSize = this.ctx.sampleRate * 2;
      this.noiseBuf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
      const data = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      const windSrc = this.ctx.createBufferSource();
      windSrc.buffer = this.noiseBuf;
      windSrc.loop = true;
      this.windFilter = this.ctx.createBiquadFilter();
      this.windFilter.type = 'bandpass';
      this.windFilter.frequency.value = 400;
      this.windFilter.Q.value = 0.8;
      this.windGain = this.ctx.createGain();
      this.windGain.gain.value = 0;
      windSrc.connect(this.windFilter);
      this.windFilter.connect(this.windGain);
      this.windGain.connect(this.envGain);
      windSrc.start();

      // 90,000+ km/h hypersonic howling slipstream layer
      const hyperSrc = this.ctx.createBufferSource();
      hyperSrc.buffer = this.noiseBuf;
      hyperSrc.loop = true;
      this.hyperWindFilter = this.ctx.createBiquadFilter();
      this.hyperWindFilter.type = 'bandpass';
      this.hyperWindFilter.frequency.value = 1850;
      this.hyperWindFilter.Q.value = 4.2;
      this.hyperWindGain = this.ctx.createGain();
      this.hyperWindGain.gain.value = 0;
      hyperSrc.connect(this.hyperWindFilter);
      this.hyperWindFilter.connect(this.hyperWindGain);
      this.hyperWindGain.connect(this.envGain);
      hyperSrc.start();

      this.hyperWindOsc = this.ctx.createOscillator();
      this.hyperWindOsc.type = 'sine';
      this.hyperWindOsc.frequency.value = 1100;
      this.hyperWhistleGain = this.ctx.createGain();
      this.hyperWhistleGain.gain.value = 0;
      this.hyperWindOsc.connect(this.hyperWhistleGain);
      this.hyperWhistleGain.connect(this.envGain);
      this.hyperWindOsc.start();

      const tireSrc = this.ctx.createBufferSource();
      tireSrc.buffer = this.noiseBuf;
      tireSrc.loop = true;
      this.tireFilter = this.ctx.createBiquadFilter();
      this.tireFilter.type = 'bandpass';
      this.tireFilter.frequency.value = 1350;
      this.tireFilter.Q.value = 5.5;
      this.tireGain = this.ctx.createGain();
      this.tireGain.gain.value = 0;
      tireSrc.connect(this.tireFilter);
      this.tireFilter.connect(this.tireGain);
      this.tireGain.connect(this.fxGain);
      tireSrc.start();

      // Continuous spatialized NPC vehicle traffic engine drone + harmonic supercar overtone
      this.npcOsc = this.ctx.createOscillator();
      this.npcOsc.type = 'sawtooth';
      this.npcOsc.frequency.value = 68;
      this.npcOsc2 = this.ctx.createOscillator();
      this.npcOsc2.type = 'triangle';
      this.npcOsc2.frequency.value = 102;
      this.npcFilter = this.ctx.createBiquadFilter();
      this.npcFilter.type = 'lowpass';
      this.npcFilter.frequency.value = 260;
      this.npcGain = this.ctx.createGain();
      this.npcGain.gain.value = 0;
      this.npcOsc.connect(this.npcFilter);
      this.npcOsc2.connect(this.npcFilter);
      this.npcFilter.connect(this.npcGain);
      this.npcGain.connect(this.envGain);
      this.npcOsc.start();
      this.npcOsc2.start();

      // Continuous Sấm sét electric crackle/buzz channel ("tiếng sét rè rè liên tục")
      this.lightningOsc = this.ctx.createOscillator();
      this.lightningOsc.type = 'sawtooth';
      this.lightningOsc.frequency.value = 112;
      this.lightningBuzzOsc = this.ctx.createOscillator();
      this.lightningBuzzOsc.type = 'square';
      this.lightningBuzzOsc.frequency.value = 58;
      this.lightningFilter = this.ctx.createBiquadFilter();
      this.lightningFilter.type = 'bandpass';
      this.lightningFilter.frequency.value = 1850;
      this.lightningFilter.Q.value = 2.6;
      this.lightningGain = this.ctx.createGain();
      this.lightningGain.gain.value = 0;
      const lightningNoiseSrc = this.ctx.createBufferSource();
      lightningNoiseSrc.buffer = this.noiseBuf;
      lightningNoiseSrc.loop = true;
      const lightningNoiseGain = this.ctx.createGain();
      lightningNoiseGain.gain.value = 0.65;
      lightningNoiseSrc.connect(lightningNoiseGain);
      lightningNoiseGain.connect(this.lightningFilter);
      this.lightningOsc.connect(this.lightningFilter);
      this.lightningBuzzOsc.connect(this.lightningFilter);
      this.lightningFilter.connect(this.lightningGain);
      this.lightningGain.connect(this.fxGain);

      // Dedicated Helicopter Twin-Turbine + Main Rotor Blade-Slap LFO + Tail Rotor Channel
      this.heliTurbineOsc = this.ctx.createOscillator();
      this.heliTurbineOsc.type = 'triangle';
      this.heliTurbineOsc.frequency.value = 280;
      const heliTurbineFilter = this.ctx.createBiquadFilter();
      heliTurbineFilter.type = 'bandpass';
      heliTurbineFilter.frequency.value = 640;
      heliTurbineFilter.Q.value = 1.3;
      this.heliTurbineGain = this.ctx.createGain();
      this.heliTurbineGain.gain.value = 0;
      this.heliTurbineOsc.connect(heliTurbineFilter);
      heliTurbineFilter.connect(this.heliTurbineGain);
      this.heliTurbineGain.connect(this.engineGain);
      this.heliTurbineOsc.start();

      this.heliTailOsc = this.ctx.createOscillator();
      this.heliTailOsc.type = 'sawtooth';
      this.heliTailOsc.frequency.value = 115;
      const heliTailFilter = this.ctx.createBiquadFilter();
      heliTailFilter.type = 'lowpass';
      heliTailFilter.frequency.value = 420;
      this.heliTailGain = this.ctx.createGain();
      this.heliTailGain.gain.value = 0;
      this.heliTailOsc.connect(heliTailFilter);
      heliTailFilter.connect(this.heliTailGain);
      this.heliTailGain.connect(this.engineGain);
      this.heliTailOsc.start();

      const heliNoiseSrc = this.ctx.createBufferSource();
      heliNoiseSrc.buffer = this.noiseBuf;
      heliNoiseSrc.loop = true;
      this.heliBladeFilter = this.ctx.createBiquadFilter();
      this.heliBladeFilter.type = 'lowpass';
      this.heliBladeFilter.frequency.value = 220;
      this.heliBladeFilter.Q.value = 2.4;
      this.heliBladeGain = this.ctx.createGain();
      this.heliBladeGain.gain.value = 0;
      this.heliBladeLfo = this.ctx.createOscillator();
      this.heliBladeLfo.type = 'sine';
      this.heliBladeLfo.frequency.value = 14;
      this.heliBladeLfoGain = this.ctx.createGain();
      this.heliBladeLfoGain.gain.value = 0.08;
      this.heliBladeLfo.connect(this.heliBladeLfoGain);
      this.heliBladeLfoGain.connect(this.heliBladeGain.gain);
      heliNoiseSrc.connect(this.heliBladeFilter);
      this.heliBladeFilter.connect(this.heliBladeGain);
      this.heliBladeGain.connect(this.engineGain);
      heliNoiseSrc.start();
      this.heliBladeLfo.start();
      lightningNoiseSrc.start();
      this.lightningOsc.start();
      this.lightningBuzzOsc.start();

      // Light Speed Resonance Channel (Stage 1 charge -> Stage 3 photon warp hum)
      this.lsOsc = this.ctx.createOscillator();
      this.lsOsc.type = 'sawtooth';
      this.lsOsc.frequency.value = 180;
      this.lsSubOsc = this.ctx.createOscillator();
      this.lsSubOsc.type = 'sine';
      this.lsSubOsc.frequency.value = 90;
      this.lsFilter = this.ctx.createBiquadFilter();
      this.lsFilter.type = 'bandpass';
      this.lsFilter.frequency.value = 720;
      this.lsFilter.Q.value = 1.6;
      this.lsGain = this.ctx.createGain();
      this.lsGain.gain.value = 0;
      this.lsOsc.connect(this.lsFilter);
      this.lsSubOsc.connect(this.lsFilter);
      this.lsFilter.connect(this.lsGain);
      this.lsGain.connect(this.fxGain);
      this.lsOsc.start();
      this.lsSubOsc.start();

      // Cosmic Frontier Futuristic Synth Pad Channel
      this.cosmicPadOsc = this.ctx.createOscillator();
      this.cosmicPadOsc.type = 'triangle';
      this.cosmicPadOsc.frequency.value = 110;
      this.cosmicPadOsc2 = this.ctx.createOscillator();
      this.cosmicPadOsc2.type = 'sine';
      this.cosmicPadOsc2.frequency.value = 164.81;
      this.cosmicPadFilter = this.ctx.createBiquadFilter();
      this.cosmicPadFilter.type = 'lowpass';
      this.cosmicPadFilter.frequency.value = 540;
      this.cosmicPadGain = this.ctx.createGain();
      this.cosmicPadGain.gain.value = 0;
      this.cosmicPadOsc.connect(this.cosmicPadFilter);
      this.cosmicPadOsc2.connect(this.cosmicPadFilter);
      this.cosmicPadFilter.connect(this.cosmicPadGain);
      this.cosmicPadGain.connect(this.musicGain);
      this.cosmicPadOsc.start();
      this.cosmicPadOsc2.start();

      // Deep Space Sub-Bass Void Drone + Filtered Nebula Rumble
      this.deepSpaceSubOsc = this.ctx.createOscillator();
      this.deepSpaceSubOsc.type = 'sine';
      this.deepSpaceSubOsc.frequency.value = 42;
      this.deepSpaceHarmOsc = this.ctx.createOscillator();
      this.deepSpaceHarmOsc.type = 'triangle';
      this.deepSpaceHarmOsc.frequency.value = 63;
      this.deepSpaceNoiseFilter = this.ctx.createBiquadFilter();
      this.deepSpaceNoiseFilter.type = 'lowpass';
      this.deepSpaceNoiseFilter.frequency.value = 170;
      this.deepSpaceNoiseFilter.Q.value = 2.0;
      this.deepSpaceGain = this.ctx.createGain();
      this.deepSpaceGain.gain.value = 0;
      const deepNoiseSrc = this.ctx.createBufferSource();
      deepNoiseSrc.buffer = this.noiseBuf;
      deepNoiseSrc.loop = true;
      const deepNoiseMix = this.ctx.createGain();
      deepNoiseMix.gain.value = 0.34;
      deepNoiseSrc.connect(deepNoiseMix);
      deepNoiseMix.connect(this.deepSpaceNoiseFilter);
      this.deepSpaceSubOsc.connect(this.deepSpaceNoiseFilter);
      this.deepSpaceHarmOsc.connect(this.deepSpaceNoiseFilter);
      this.deepSpaceNoiseFilter.connect(this.deepSpaceGain);
      this.deepSpaceGain.connect(this.envGain);
      deepNoiseSrc.start();
      this.deepSpaceSubOsc.start();
      this.deepSpaceHarmOsc.start();

      this.initialized = true;
      this.applyVolumes();
    } catch {
      // Audio unavailable
    }
  }

  public setSettings(settings: AudioSettings): void {
    const trackValid = MUSIC_TRACKS.some((t) => t.id === settings.musicStyle);
    this.settings = {
      ...settings,
      uiVolume: settings.uiVolume ?? 0.7,
      musicStyle: trackValid ? settings.musicStyle : 'beyond_limits',
    };
    this.applyVolumes();
  }

  public setMusicStyle(style: MusicStyleId): void {
    const trackValid = MUSIC_TRACKS.some((t) => t.id === style);
    this.settings = {
      ...this.settings,
      musicStyle: trackValid ? style : 'beyond_limits',
    };
    this.syncBgmPlayback();
  }

  public setMusicPlaying(playing: boolean): void {
    this.settings = { ...this.settings, musicPlaying: playing };
    this.applyVolumes();
  }

  public bootBackgroundMusic(): void {
    this.attachUnlockListeners();
    this.syncBgmPlayback();
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyVolumes();
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private attachUnlockListeners(): void {
    if (this.unlockListenersAttached || typeof window === 'undefined') return;
    this.unlockListenersAttached = true;
    this.onUnlockGestureBound = () => {
      this.init();
      this.syncBgmPlayback();
      const audio = this.bgmAudio;
      if (audio && !audio.paused && (!this.ctx || this.ctx.state === 'running')) {
        this.detachUnlockListeners();
      }
    };
    window.addEventListener('pointerdown', this.onUnlockGestureBound, { capture: true, passive: true });
    window.addEventListener('touchstart', this.onUnlockGestureBound, { capture: true, passive: true });
    window.addEventListener('keydown', this.onUnlockGestureBound, { capture: true, passive: true });
  }

  private detachUnlockListeners(): void {
    if (!this.unlockListenersAttached || !this.onUnlockGestureBound || typeof window === 'undefined') return;
    window.removeEventListener('pointerdown', this.onUnlockGestureBound, { capture: true });
    window.removeEventListener('touchstart', this.onUnlockGestureBound, { capture: true });
    window.removeEventListener('keydown', this.onUnlockGestureBound, { capture: true });
    this.unlockListenersAttached = false;
    this.onUnlockGestureBound = null;
  }

  private getActiveTrackUrl(): string {
    return MUSIC_TRACKS.find((t) => t.id === this.settings.musicStyle)?.url ?? CUSTOM_BGM_URL;
  }

  private ensureBgmAudio(): HTMLAudioElement | null {
    const desiredUrl = this.getActiveTrackUrl();
    if (this.bgmAudio) {
      if (this.currentBgmUrl !== desiredUrl) {
        this.currentBgmUrl = desiredUrl;
        try {
          this.bgmAudio.pause();
          this.bgmAudio.src = desiredUrl;
          this.bgmAudio.currentTime = 0;
          this.bgmAudio.load();
        } catch {
          // ignore
        }
      }
      return this.bgmAudio;
    }
    if (typeof Audio === 'undefined') return null;
    try {
      this.currentBgmUrl = desiredUrl;
      const audio = new Audio(desiredUrl);
      audio.loop = true;
      audio.preload = 'auto';
      audio.addEventListener('canplaythrough', () => {
        if (this.settings.musicPlaying && !this.bgmPausedByScreen && !this.muted && audio.paused) {
          void audio.play().catch(() => {});
        }
      });
      this.bgmAudio = audio;
      return audio;
    } catch {
      return null;
    }
  }

  private syncBgmPlayback(): void {
    const bgmAllowed =
      this.settings.musicPlaying &&
      this.settings.backgroundMusicEnabled !== false &&
      !this.bgmPausedByScreen &&
      !this.muted;
    const targetVol = bgmAllowed
      ? Math.max(0, Math.min(1, this.settings.masterVolume * this.settings.musicVolume))
      : 0;

    const audio = this.ensureBgmAudio();
    if (!audio) return;
    audio.loop = true;
    audio.volume = targetVol;

    if (bgmAllowed && targetVol > 0.001) {
      if (audio.paused) {
        this.attachUnlockListeners();
        const p = audio.play();
        if (p && typeof p.then === 'function') {
          p.then(() => {
            if (!this.ctx || this.ctx.state === 'running') {
              this.detachUnlockListeners();
            }
          }).catch(() => {});
        }
      }
    } else {
      if (!audio.paused) {
        audio.pause();
      }
    }
  }

  private applyVolumes(): void {
    this.syncBgmPlayback();
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const m = this.muted ? 0 : this.settings.masterVolume;
    const musicAllowed = this.settings.musicPlaying && this.settings.backgroundMusicEnabled !== false;
    const sfxAllowed = this.settings.soundEffectsEnabled !== false;
    this.masterGain.gain.setTargetAtTime(m, now, 0.04);
    this.engineGain?.gain.setTargetAtTime(sfxAllowed ? this.settings.engineVolume : 0, now, 0.04);
    this.musicGain?.gain.setTargetAtTime(
      musicAllowed ? this.settings.musicVolume : 0,
      now,
      0.06,
    );
    this.envGain?.gain.setTargetAtTime(sfxAllowed ? this.settings.environmentVolume : 0, now, 0.04);
    this.fxGain?.gain.setTargetAtTime(sfxAllowed ? this.settings.effectsVolume : 0, now, 0.04);
  }

  public pauseLoops(): void {
    // Keep Speedster OST playing uninterrupted across Pause, Main Menu, and Game Over
    if (this.bgmPausedByScreen) {
      this.bgmPausedByScreen = false;
      this.syncBgmPlayback();
    }
    if (!this.ctx || !this.masterGain) return;
    this.masterGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
  }

  public resumeLoops(): void {
    this.bgmPausedByScreen = false;
    this.applyVolumes();
  }

  public updateCaveAcoustics(inCave: boolean, cavernFactor: number, speedKmh: number): void {
    if (!this.initialized || !this.ctx || !this.caveWetGain || !this.caveDelay || !this.caveFeedbackGain) {
      return;
    }
    const now = this.ctx.currentTime;
    if (!inCave || this.muted) {
      this.caveWetGain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }
    const clampedCavern = Math.max(0, Math.min(1, cavernFactor));
    const speedFactor = 0.45 + Math.min(0.55, speedKmh / 900);
    this.caveDelay.delayTime.setTargetAtTime(0.095 + clampedCavern * 0.115, now, 0.08);
    this.caveFeedbackGain.gain.setTargetAtTime(0.22 + clampedCavern * 0.24, now, 0.08);
    this.caveWetGain.gain.setTargetAtTime((0.18 + clampedCavern * 0.18) * speedFactor, now, 0.08);
  }

  public playCinematicIntro(): void {
    if (this.introCinematicPlayed || this.muted) return;
    const AudioCtx =
      typeof window !== 'undefined'
        ? window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
        : undefined;
    if (!AudioCtx) return;
    this.init();
    if (!this.ctx || !this.fxGain || !this.musicGain) return;

    const trigger = () => {
      if (this.introCinematicPlayed || !this.ctx || !this.fxGain || !this.musicGain || this.muted) {
        return;
      }
      if (this.ctx.state !== 'running') return;
      this.introCinematicPlayed = true;
      const now = this.ctx.currentTime;

      // 1. Deep cinematic sub-bass horizon drop + swell
      const sub = this.ctx.createOscillator();
      const subG = this.ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(36, now);
      sub.frequency.linearRampToValueAtTime(68, now + 0.85);
      sub.frequency.exponentialRampToValueAtTime(30, now + 3.2);
      subG.gain.setValueAtTime(0.001, now);
      subG.gain.linearRampToValueAtTime(0.32, now + 0.45);
      subG.gain.exponentialRampToValueAtTime(0.001, now + 3.3);
      sub.connect(subG);
      subG.connect(this.fxGain);
      sub.start(now);
      sub.stop(now + 3.35);

      // 2. Wide rising harmonic pad chord (D3 minor9)
      const chordFreqs = [146.83, 220.0, 261.63, 329.63, 440.0];
      const padFilter = this.ctx.createBiquadFilter();
      padFilter.type = 'lowpass';
      padFilter.frequency.setValueAtTime(210, now);
      padFilter.frequency.exponentialRampToValueAtTime(1950, now + 1.45);
      padFilter.frequency.exponentialRampToValueAtTime(680, now + 3.4);
      padFilter.connect(this.musicGain);

      for (let i = 0; i < chordFreqs.length; i++) {
        const osc = this.ctx.createOscillator();
        const og = this.ctx.createGain();
        osc.type = i % 2 === 0 ? 'sawtooth' : 'triangle';
        osc.detune.value = (i - 2) * 5.5;
        osc.frequency.setValueAtTime(chordFreqs[i], now);
        og.gain.setValueAtTime(0.001, now);
        og.gain.linearRampToValueAtTime(0.045, now + 0.8);
        og.gain.exponentialRampToValueAtTime(0.001, now + 3.5);
        osc.connect(og);
        og.connect(padFilter);
        osc.start(now);
        osc.stop(now + 3.55);
      }

      // 3. Signature metallic aero shimmer + reveal impact at +0.75s
      const hitAt = now + 0.72;
      const chime = this.ctx.createOscillator();
      const chG = this.ctx.createGain();
      chime.type = 'sine';
      chime.frequency.setValueAtTime(587.33, hitAt);
      chime.frequency.exponentialRampToValueAtTime(880, hitAt + 0.06);
      chG.gain.setValueAtTime(0.001, hitAt);
      chG.gain.linearRampToValueAtTime(0.095, hitAt + 0.04);
      chG.gain.exponentialRampToValueAtTime(0.001, hitAt + 2.1);
      chime.connect(chG);
      chG.connect(this.fxGain);
      chime.start(hitAt);
      chime.stop(hitAt + 2.15);

      if (this.noiseBuf) {
        const sweepSrc = this.ctx.createBufferSource();
        sweepSrc.buffer = this.noiseBuf;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.Q.value = 1.8;
        bp.frequency.setValueAtTime(220, now);
        bp.frequency.exponentialRampToValueAtTime(2600, hitAt + 0.15);
        bp.frequency.exponentialRampToValueAtTime(340, hitAt + 1.5);
        const sg = this.ctx.createGain();
        sg.gain.setValueAtTime(0.001, now);
        sg.gain.linearRampToValueAtTime(0.11, hitAt);
        sg.gain.exponentialRampToValueAtTime(0.001, hitAt + 1.55);
        sweepSrc.connect(bp);
        bp.connect(sg);
        sg.connect(this.fxGain);
        sweepSrc.start(now);
        sweepSrc.stop(hitAt + 1.6);
      }
    };

    if (this.ctx.state === 'running') {
      trigger();
    } else {
      const userActive =
        typeof navigator !== 'undefined' &&
        (navigator as unknown as { userActivation?: { hasBeenActive: boolean } }).userActivation
          ?.hasBeenActive;
      if (userActive) {
        void this.ctx.resume().then(trigger).catch(() => {});
      }
    }
  }

  public update(
    vehicle: VehicleDynamicState,
    maxRpm: number,
    isPlaying: boolean,
    isAdmin: boolean,
    dt: number,
    isWalking = false,
    vehicleId: VehicleStyleId = 'european_hypercar',
    supersonicAirFxEnabled = true,
    worldTimeScale = 1.0,
  ): void {
    if (!this.initialized || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const isFrozen = worldTimeScale <= 0.001;

    if (!isPlaying || isWalking || isFrozen) {
      this.engBusGain?.gain.setTargetAtTime(0, now, 0.05);
      this.engFilter?.frequency.setTargetAtTime(120, now, 0.08);
      this.engOsc1?.frequency.setTargetAtTime(36, now, 0.08);
      this.turboGain?.gain.setTargetAtTime(0, now, 0.08);
      this.windGain?.gain.setTargetAtTime(isWalking && !isFrozen ? 0.025 : 0, now, 0.1);
      this.hyperWindGain?.gain.setTargetAtTime(0, now, 0.08);
      this.hyperWhistleGain?.gain.setTargetAtTime(0, now, 0.08);
      this.tireGain?.gain.setTargetAtTime(0, now, 0.08);
      this.heliTurbineGain?.gain.setTargetAtTime(0, now, 0.08);
      this.heliTailGain?.gain.setTargetAtTime(0, now, 0.08);
      this.heliBladeGain?.gain.setTargetAtTime(0, now, 0.08);
      return;
    }

    const sbEval = evaluateSonicMilestones(
      this.sonicBoomDetector,
      vehicle.speedKmh,
      supersonicAirFxEnabled && this.settings.soundEffectsEnabled !== false,
    );
    this.sonicBoomDetector = sbEval.state;
    if (sbEval.triggered) {
      this.playSonicBoom();
    }
    this.wasSupersonic = vehicle.speedKmh >= 1235;

    const isSamSet = vehicleId === 'sam_set';
    const isSuperHuman = vehicleId === 'super_human';
    const isFlash = vehicleId === 'the_flash';
    if (isSamSet || isSuperHuman || isFlash) {
      // Completely silence car/combustion/helicopter audio for speedster, lightning & human forms
      this.engBusGain?.gain.setTargetAtTime(0, now, 0.04);
      this.turboGain?.gain.setTargetAtTime(0, now, 0.04);
      this.heliTurbineGain?.gain.setTargetAtTime(0, now, 0.04);
      this.heliTailGain?.gain.setTargetAtTime(0, now, 0.04);
      this.heliBladeGain?.gain.setTargetAtTime(0, now, 0.04);
      this.tireGain?.gain.setTargetAtTime(0, now, 0.05);
      const speedCeil = isSamSet || isFlash ? 500000 : isAdmin ? 100000 : 1200;
      const spdNorm = Math.min(1, vehicle.speedKmh / speedCeil);
      this.windGain?.gain.setTargetAtTime(spdNorm * (isSamSet ? 0.22 : isFlash ? 0.28 : 0.34), now, 0.06);
      this.windFilter?.frequency.setTargetAtTime(320 + spdNorm * 2400, now, 0.06);
      this.hyperWindGain?.gain.setTargetAtTime(
        (isSuperHuman || isFlash) && vehicle.speedKmh >= 50000 ? 0.28 : 0,
        now,
        0.08,
      );
      this.hyperWhistleGain?.gain.setTargetAtTime(0, now, 0.08);
      return;
    }

    // Restore combustion/jet bus for vehicles
    this.engBusGain?.gain.setTargetAtTime(vehicleId === 'helicopter' ? 0 : 1, now, 0.05);

    if (vehicleId === 'ssc_thrust') {
      const spdNorm = Math.min(1, vehicle.speedKmh / 12350);
      const boostOn = Boolean(vehicle.rocketBoostActive || vehicle.nitroActive);
      const ign = Math.max(0, Math.min(1, vehicle.rocketIgnitionLevel ?? (vehicle.throttle * 0.75)));
      const tsAudio = Math.max(0.35, Math.min(1.65, Math.pow(Math.max(0.1, worldTimeScale), 0.35)));
      const baseHz = (46 + ign * 96 + spdNorm * 115 + (boostOn ? 48 : 0)) * tsAudio;

      this.heliTailGain?.gain.setTargetAtTime(0, now, 0.06);
      this.heliBladeGain?.gain.setTargetAtTime(0, now, 0.06);
      this.tireGain?.gain.setTargetAtTime(vehicle.isDrifting ? 0.14 : 0, now, 0.06);

      // Massive deep mechanical twin-jet rumble
      this.engOsc1?.frequency.setTargetAtTime(baseHz, now, 0.04);
      this.engOsc2?.frequency.setTargetAtTime(baseHz * 1.33, now, 0.04);
      this.engOsc3?.frequency.setTargetAtTime(baseHz * 2.1, now, 0.04);
      this.engSub?.frequency.setTargetAtTime(baseHz * 0.44, now, 0.04);
      this.engFilter?.frequency.setTargetAtTime(
        260 + ign * 1400 + spdNorm * 1800 + (boostOn ? 1100 : 0),
        now,
        0.045,
      );

      // Spooling jet intake scream
      this.heliTurbineOsc?.frequency.setTargetAtTime((340 + ign * 780 + spdNorm * 1150 + (boostOn ? 520 : 0)) * tsAudio, now, 0.05);
      this.heliTurbineGain?.gain.setTargetAtTime(0.025 + ign * 0.075 + (boostOn ? 0.055 : 0), now, 0.05);
      this.turboOsc?.frequency.setTargetAtTime(1450 + ign * 2200 + (boostOn ? 1600 : 0), now, 0.05);
      this.turboGain?.gain.setTargetAtTime(ign * 0.04 + (boostOn ? 0.05 : 0), now, 0.04);

      // Turbulent exhaust roar & slipstream
      this.windGain?.gain.setTargetAtTime(0.06 + ign * 0.24 + spdNorm * 0.34 + (boostOn ? 0.22 : 0), now, 0.05);
      this.windFilter?.frequency.setTargetAtTime(280 + spdNorm * 2400 + (boostOn ? 900 : 0), now, 0.05);
      const superNorm = Math.min(1, Math.max(0, (vehicle.speedKmh - 950) / 800));
      this.hyperWindGain?.gain.setTargetAtTime(superNorm * 0.28 + (boostOn ? 0.14 : 0), now, 0.06);
      this.hyperWindFilter?.frequency.setTargetAtTime(1050 + superNorm * 1450, now, 0.06);
      this.hyperWhistleGain?.gain.setTargetAtTime(superNorm * 0.032, now, 0.06);
      return;
    }

    if (vehicleId === 'nasa_x43') {
      const air = vehicle.aircraft;
      const throttleNorm = Math.max(0, Math.min(1, (air?.throttlePct ?? 0) / 100));
      const engineOn = air?.engineRunning ?? true;
      const mach = air?.mach ?? vehicle.speedKmh / 1235;
      const spdNorm = Math.min(1, vehicle.speedKmh / 12000);
      const tsAudio = Math.max(0.35, Math.min(1.65, Math.pow(Math.max(0.1, worldTimeScale), 0.35)));

      this.heliTailGain?.gain.setTargetAtTime(0, now, 0.06);
      this.heliBladeGain?.gain.setTargetAtTime(0, now, 0.06);
      this.tireGain?.gain.setTargetAtTime(0, now, 0.06);

      if (!engineOn) {
        this.engFilter?.frequency.setTargetAtTime(90, now, 0.08);
        this.engOsc1?.frequency.setTargetAtTime(34, now, 0.08);
        this.turboGain?.gain.setTargetAtTime(0, now, 0.06);
        this.heliTurbineGain?.gain.setTargetAtTime(0, now, 0.06);
        this.windGain?.gain.setTargetAtTime(spdNorm * 0.24, now, 0.08);
        this.hyperWindGain?.gain.setTargetAtTime(0, now, 0.08);
        this.hyperWhistleGain?.gain.setTargetAtTime(0, now, 0.08);
        return;
      }

      // Deep scramjet combustor rumble
      const baseHz = (68 + throttleNorm * 135 + spdNorm * 190) * tsAudio;
      this.engOsc1?.frequency.setTargetAtTime(baseHz, now, 0.04);
      this.engOsc2?.frequency.setTargetAtTime(baseHz * 1.498, now, 0.04);
      this.engOsc3?.frequency.setTargetAtTime(baseHz * 2.5, now, 0.04);
      this.engSub?.frequency.setTargetAtTime(baseHz * 0.48, now, 0.04);
      this.engFilter?.frequency.setTargetAtTime(360 + throttleNorm * 1900 + spdNorm * 2200, now, 0.05);

      // High-pitched scramjet inlet whine
      this.heliTurbineOsc?.frequency.setTargetAtTime((480 + throttleNorm * 920 + spdNorm * 1450) * tsAudio, now, 0.05);
      this.heliTurbineGain?.gain.setTargetAtTime(0.03 + throttleNorm * 0.065 + (air?.scramjetActive ? 0.04 : 0), now, 0.06);
      this.turboOsc?.frequency.setTargetAtTime(2100 + throttleNorm * 3200 + spdNorm * 2800, now, 0.05);
      this.turboGain?.gain.setTargetAtTime((throttleNorm * 0.035 + (vehicle.nitroActive ? 0.03 : 0)), now, 0.05);

      // Supersonic / hypersonic slipstream howl (Mach 1 -> Mach 9.7)
      this.windGain?.gain.setTargetAtTime(0.04 + throttleNorm * 0.14 + spdNorm * 0.36, now, 0.06);
      this.windFilter?.frequency.setTargetAtTime(340 + spdNorm * 2900, now, 0.06);
      const hypersonicFactor = mach >= 1.2 ? Math.min(1, (mach - 1.2) / 7.5) : 0;
      this.hyperWindGain?.gain.setTargetAtTime(hypersonicFactor * 0.36, now, 0.06);
      this.hyperWindFilter?.frequency.setTargetAtTime(1250 + hypersonicFactor * 1900, now, 0.06);
      this.hyperWhistleGain?.gain.setTargetAtTime(hypersonicFactor * 0.038, now, 0.06);
      this.hyperWindOsc?.frequency.setTargetAtTime(860 + hypersonicFactor * 680, now, 0.06);
      return;
    }

    if (vehicleId === 'helicopter') {
      const rpmPct = vehicle.helicopter?.rpmPct ?? 0;
      const rpmNorm = Math.max(0, Math.min(1, rpmPct / 100));
      const tsAudio = Math.max(0.35, Math.min(1.65, Math.pow(Math.max(0.1, worldTimeScale), 0.35)));

      this.engFilter?.frequency.setTargetAtTime(75, now, 0.08);
      this.engOsc1?.frequency.setTargetAtTime(28, now, 0.08);
      this.turboGain?.gain.setTargetAtTime(0, now, 0.06);
      this.tireGain?.gain.setTargetAtTime(0, now, 0.06);
      this.hyperWindGain?.gain.setTargetAtTime(0, now, 0.08);
      this.hyperWhistleGain?.gain.setTargetAtTime(0, now, 0.08);

      const activePower = rpmNorm > 0.02 ? 1 : 0;
      const spdNorm = Math.min(1, vehicle.speedKmh / 1500);
      this.heliTurbineOsc?.frequency.setTargetAtTime((240 + rpmNorm * 490 + spdNorm * 140) * tsAudio, now, 0.05);
      this.heliTurbineGain?.gain.setTargetAtTime(activePower * (0.04 + rpmNorm * 0.11), now, 0.06);

      this.heliTailOsc?.frequency.setTargetAtTime((95 + rpmNorm * 175) * tsAudio, now, 0.05);
      this.heliTailGain?.gain.setTargetAtTime(activePower * rpmNorm * 0.065, now, 0.06);

      const bladePulseHz = Math.max(3.5, (4.5 + rpmNorm * 14.5 + spdNorm * 3.5) * tsAudio);
      this.heliBladeLfo?.frequency.setTargetAtTime(bladePulseHz, now, 0.05);
      this.heliBladeFilter?.frequency.setTargetAtTime(160 + rpmNorm * 280 + spdNorm * 160, now, 0.05);
      this.heliBladeGain?.gain.setTargetAtTime(activePower * (0.04 + rpmNorm * 0.24), now, 0.06);

      const altFactor = Math.min(0.16, (vehicle.helicopter?.altitudeAglM ?? 0) / 320);
      this.windGain?.gain.setTargetAtTime(rpmNorm * 0.05 + spdNorm * 0.34 + altFactor, now, 0.06);
      this.windFilter?.frequency.setTargetAtTime(280 + spdNorm * 1950 + altFactor * 420, now, 0.06);
      return;
    } else {
      this.heliTurbineGain?.gain.setTargetAtTime(0, now, 0.06);
      this.heliTailGain?.gain.setTargetAtTime(0, now, 0.06);
      this.heliBladeGain?.gain.setTargetAtTime(0, now, 0.06);
    }

    // Non-vehicle silencing handled above before vehicle-specific branches

    const isX14 = vehicleId === 'hyperdriver_x14';
    const isMoto = vehicleId === 'motohyper';
    const underwaterScale = vehicle.underwater ? 0.32 : 1.0;
    const rpmNorm = Math.min(1.12, Math.max(0.05, vehicle.rpm / Math.max(6000, maxRpm)));
    const adminPitchBoost = isAdmin
      ? 1.35 + Math.min(2.4, Math.log10(1 + vehicle.speedKmh / 12000) * 0.72)
      : 1.0;
    const baseFreq =
      ((isMoto ? 74 : isX14 ? 52 : 46) + rpmNorm * (isMoto ? 345 : isX14 ? 204 : 175)) *
      adminPitchBoost *
      (vehicle.underwater ? 0.72 : 1.0);

    this.engOsc1?.frequency.setTargetAtTime(baseFreq, now, 0.03);
    this.engOsc2?.frequency.setTargetAtTime(
      baseFreq * (isMoto ? 1.998 : isX14 ? 1.498 : 1.5),
      now,
      0.03,
    );
    this.engOsc3?.frequency.setTargetAtTime(
      baseFreq * (isMoto ? 3.01 : isX14 ? 2.98 : 2.5),
      now,
      0.03,
    );
    this.engSub?.frequency.setTargetAtTime(baseFreq * (isMoto ? 0.65 : 0.5), now, 0.03);

    this.turboOsc?.frequency.setTargetAtTime(
      (isMoto ? 2400 : isX14 ? 1850 : 1600) + rpmNorm * (isMoto ? 4600 : isX14 ? 3800 : 3200),
      now,
      0.04,
    );
    const turboBoost = isMoto ? 0.048 : isX14 ? 0.042 : 0.028;
    this.turboGain?.gain.setTargetAtTime(
      (vehicle.throttle * turboBoost + (vehicle.nitroActive ? 0.026 : 0)) *
        rpmNorm *
        underwaterScale,
      now,
      0.05,
    );

    const filterCutoff =
      ((isMoto ? 560 : isX14 ? 420 : 340) +
        rpmNorm * (isMoto ? 3400 : isX14 ? 2750 : 2350) +
        vehicle.throttle * 980 +
        (vehicle.nitroActive ? 960 : 0)) *
      underwaterScale;
    this.engFilter?.frequency.setTargetAtTime(filterCutoff, now, 0.04);

    if (this.crackleCooldown > 0) this.crackleCooldown -= dt;
    if (
      this.prevThrottle > 0.52 &&
      vehicle.throttle < 0.12 &&
      vehicle.rpm > maxRpm * (isMoto || isX14 ? 0.42 : 0.5) &&
      !vehicle.underwater &&
      this.crackleCooldown <= 0
    ) {
      this.crackleCooldown = isMoto ? 0.28 : isX14 ? 0.36 : 0.55;
      this.playExhaustOverrun();
    }
    this.prevThrottle = vehicle.throttle;

    if (vehicle.gear !== this.lastGear && vehicle.gear > this.lastGear) {
      this.playGearShift();
    }
    this.lastGear = vehicle.gear;

    const windCeiling = isAdmin ? 10000 : isMoto ? 3200 : isX14 ? 1400 : 400;
    const speedNorm = Math.min(1, vehicle.speedKmh / windCeiling);
    this.windGain?.gain.setTargetAtTime(
      vehicle.underwater ? 0.14 : speedNorm * speedNorm * (isMoto || isX14 ? 0.34 : 0.28),
      now,
      0.06,
    );
    this.windFilter?.frequency.setTargetAtTime(
      vehicle.underwater ? 180 : 280 + speedNorm * (isMoto || isX14 ? 2250 : 1800),
      now,
      0.06,
    );

    // 90,000+ km/h intense howling slipstream wind scream behind vehicle
    const hyperFactor =
      isAdmin && vehicle.speedKmh >= 90000
        ? Math.min(1, 0.35 + (vehicle.speedKmh - 90000) / 10000)
        : 0;
    this.hyperWindGain?.gain.setTargetAtTime(hyperFactor * 0.48, now, 0.05);
    this.hyperWindFilter?.frequency.setTargetAtTime(1450 + hyperFactor * 1650, now, 0.05);
    this.hyperWhistleGain?.gain.setTargetAtTime(hyperFactor * 0.055, now, 0.05);
    this.hyperWindOsc?.frequency.setTargetAtTime(920 + hyperFactor * 740, now, 0.05);

    const tireTarget = vehicle.underwater
      ? 0
      : vehicle.isDrifting
        ? Math.min(0.22, 0.08 + Math.abs(vehicle.lateralSpeedMs) * 0.008)
        : vehicle.brakeAmount > 0.5 && vehicle.speedKmh > 60
          ? 0.06
          : 0;
    this.tireGain?.gain.setTargetAtTime(tireTarget, now, 0.04);

    if (vehicle.collisionImpulse > 4) {
      this.playImpact(Math.min(1, vehicle.collisionImpulse / 40));
    }
  }

  public playHyperdriverStartup(): void {
    this.init();
    if (!this.ctx || !this.engineGain || !this.fxGain || this.muted) return;
    const now = this.ctx.currentTime;

    // 1. Cyber turbine spool pre-charge sweep
    const turbine = this.ctx.createOscillator();
    const turbG = this.ctx.createGain();
    turbine.type = 'sine';
    turbine.frequency.setValueAtTime(620, now);
    turbine.frequency.exponentialRampToValueAtTime(3400, now + 0.38);
    turbine.frequency.exponentialRampToValueAtTime(1400, now + 0.72);
    turbG.gain.setValueAtTime(0.001, now);
    turbG.gain.linearRampToValueAtTime(0.085, now + 0.14);
    turbG.gain.exponentialRampToValueAtTime(0.001, now + 0.76);
    turbine.connect(turbG);
    turbG.connect(this.fxGain);
    turbine.start(now);
    turbine.stop(now + 0.78);

    // 2. Deep V12 ignition bark flare
    const bark = this.ctx.createOscillator();
    const barkFilter = this.ctx.createBiquadFilter();
    const barkG = this.ctx.createGain();
    bark.type = 'sawtooth';
    bark.frequency.setValueAtTime(48, now + 0.1);
    bark.frequency.exponentialRampToValueAtTime(210, now + 0.34);
    bark.frequency.exponentialRampToValueAtTime(68, now + 0.92);
    barkFilter.type = 'lowpass';
    barkFilter.frequency.setValueAtTime(1850, now + 0.1);
    barkFilter.frequency.exponentialRampToValueAtTime(380, now + 0.95);
    barkG.gain.setValueAtTime(0.001, now + 0.1);
    barkG.gain.linearRampToValueAtTime(0.24, now + 0.24);
    barkG.gain.exponentialRampToValueAtTime(0.001, now + 0.98);
    bark.connect(barkFilter);
    barkFilter.connect(barkG);
    barkG.connect(this.engineGain);
    bark.start(now + 0.1);
    bark.stop(now + 1.0);
  }

  public playHelicopterStartup(): void {
    this.init();
    if (!this.ctx || !this.engineGain || !this.fxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const spool = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    spool.type = 'triangle';
    spool.frequency.setValueAtTime(140, now);
    spool.frequency.exponentialRampToValueAtTime(680, now + 0.95);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.14, now + 0.25);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.15);
    spool.connect(g);
    g.connect(this.engineGain);
    spool.start(now);
    spool.stop(now + 1.18);
  }

  public playHelicopterShutdown(): void {
    this.init();
    if (!this.ctx || !this.engineGain || this.muted) return;
    const now = this.ctx.currentTime;
    const spool = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    spool.type = 'triangle';
    spool.frequency.setValueAtTime(520, now);
    spool.frequency.exponentialRampToValueAtTime(85, now + 0.85);
    g.gain.setValueAtTime(0.12, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
    spool.connect(g);
    g.connect(this.engineGain);
    spool.start(now);
    spool.stop(now + 0.92);
  }

  public playAircraftIgnition(): void {
    this.init();
    if (!this.ctx || !this.engineGain || !this.fxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const spool = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    spool.type = 'sawtooth';
    spool.frequency.setValueAtTime(220, now);
    spool.frequency.exponentialRampToValueAtTime(1450, now + 0.72);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.14, now + 0.22);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.88);
    spool.connect(g);
    g.connect(this.engineGain);
    spool.start(now);
    spool.stop(now + 0.92);
  }

  public playAircraftShutdown(): void {
    this.init();
    if (!this.ctx || !this.engineGain || this.muted) return;
    const now = this.ctx.currentTime;
    const spool = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    spool.type = 'sine';
    spool.frequency.setValueAtTime(1150, now);
    spool.frequency.exponentialRampToValueAtTime(110, now + 0.75);
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.78);
    spool.connect(g);
    g.connect(this.engineGain);
    spool.start(now);
    spool.stop(now + 0.8);
  }

  public playFootstep(running: boolean): void {
    if (!this.ctx || !this.fxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(running ? 135 : 95, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.06);
    g.gain.setValueAtTime(running ? 0.09 : 0.055, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(g);
    g.connect(this.fxGain);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  public playExhaustOverrun(): void {
    if (!this.ctx || !this.engineGain || this.muted || !this.noiseBuf) return;
    const now = this.ctx.currentTime;
    // Turbo blow-off flutter chirp + double exhaust crackle pop
    const chirp = this.ctx.createOscillator();
    const chirpG = this.ctx.createGain();
    chirp.type = 'sine';
    chirp.frequency.setValueAtTime(2400, now);
    chirp.frequency.exponentialRampToValueAtTime(920, now + 0.16);
    chirpG.gain.setValueAtTime(0.032, now);
    chirpG.gain.exponentialRampToValueAtTime(0.0005, now + 0.18);
    chirp.connect(chirpG);
    chirpG.connect(this.engineGain);
    chirp.start(now);
    chirp.stop(now + 0.19);

    for (let k = 0; k < 2; k++) {
      const t = now + k * 0.095;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 260 - k * 45;
      bp.Q.value = 1.6;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.11, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.075);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.engineGain);
      src.start(t);
      src.stop(t + 0.085);
    }
  }

  public playJump(): void {
    if (!this.ctx || !this.fxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(310, now + 0.11);
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(g);
    g.connect(this.fxGain);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  private preloadSonicBoomMp3(): void {
    if (this.sonicBoomLoadStarted || typeof fetch === 'undefined') return;
    this.sonicBoomLoadStarted = true;
    void fetch(SONIC_BOOM_MP3_URL)
      .then((res) => (res.ok ? res.arrayBuffer() : null))
      .then((arr) => {
        if (!arr || !this.ctx) return null;
        return this.ctx.decodeAudioData(arr.slice(0));
      })
      .then((decoded) => {
        if (decoded) this.sonicBoomBuffer = decoded;
      })
      .catch(() => {
        // Fallback element will handle playback
      });
  }

  public playSonicBoom(): void {
    if (this.muted || this.settings.soundEffectsEnabled === false) return;
    this.preloadSonicBoomMp3();

    // Primary: zero-latency decoded MP3 buffer via Web Audio fxGain bus
    if (this.ctx && this.fxGain && this.sonicBoomBuffer && this.ctx.state === 'running') {
      try {
        const src = this.ctx.createBufferSource();
        src.buffer = this.sonicBoomBuffer;
        const g = this.ctx.createGain();
        g.gain.value = 0.95;
        src.connect(g);
        g.connect(this.fxGain);
        src.start(0);
        return;
      } catch {
        // Fall through to HTMLAudioElement one-shot
      }
    }

    // Fallback: direct actual MP3 one-shot playback (never synthesized replacement!)
    if (typeof Audio !== 'undefined') {
      try {
        if (!this.sonicBoomFallbackEl) {
          this.sonicBoomFallbackEl = new Audio(SONIC_BOOM_MP3_URL);
          this.sonicBoomFallbackEl.preload = 'auto';
        }
        this.sonicBoomFallbackEl.currentTime = 0;
        this.sonicBoomFallbackEl.volume = Math.max(
          0,
          Math.min(1, this.settings.masterVolume * this.settings.effectsVolume),
        );
        void this.sonicBoomFallbackEl.play().catch(() => {});
      } catch {
        // Audio unavailable
      }
    }
  }

  public playSpeedForceTrigger(): void {
    if (!this.ctx || !this.fxGain || this.muted || this.settings.soundEffectsEnabled === false) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.28);
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.62);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.24, now + 0.06);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
    osc.connect(g);
    g.connect(this.fxGain);
    osc.start(now);
    osc.stop(now + 0.68);
  }

  /**
   * Modulates ambient spatialized NPC engine rumble based on nearest moving traffic vehicle.
   * Heard ONLY when near player (<= 125 m); triggers high-speed pass-by wind on close supercar flyby.
   */
  public updateNpcTrafficAudio(
    nearestDistM: number,
    nearestSpeedMs: number,
    relClosingMs: number,
    isPlaying: boolean,
    dt = 0.016,
    isSupercar = false,
  ): void {
    if (this.npcPassCooldown > 0) this.npcPassCooldown = Math.max(0, this.npcPassCooldown - dt);
    if (!this.initialized || !this.ctx || !this.npcGain || !this.npcOsc || !this.npcFilter) return;
    const now = this.ctx.currentTime;
    if (!isPlaying || nearestDistM > 125 || nearestSpeedMs < 1.2) {
      this.npcGain.gain.setTargetAtTime(0, now, 0.09);
      return;
    }
    const proximity = Math.max(0, 1 - nearestDistM / 125);
    const doppler = Math.max(0.7, Math.min(1.48, 1 + relClosingMs / 170));
    const baseHz = ((isSupercar ? 92 : 56) + Math.min(isSupercar ? 165 : 85, nearestSpeedMs * 1.45)) * doppler;
    this.npcOsc.frequency.setTargetAtTime(baseHz, now, 0.045);
    this.npcOsc2?.frequency.setTargetAtTime(baseHz * (isSupercar ? 2.02 : 1.5), now, 0.045);
    this.npcFilter.frequency.setTargetAtTime((isSupercar ? 440 : 240) + proximity * (isSupercar ? 1200 : 620), now, 0.045);
    const peakGain = isSupercar ? 0.28 : 0.21;
    this.npcGain.gain.setTargetAtTime(proximity * proximity * peakGain, now, 0.055);

    if (nearestDistM < 22 && nearestSpeedMs > 65 && this.npcPassCooldown <= 0) {
      this.npcPassCooldown = 0.65;
      this.playWindPassBy(nearestSpeedMs * 3.6, Math.max(8, nearestDistM));
    }
  }

  /**
   * Plays a Doppler wind/air-burst pass-by sound when any object < 1,235 km/h streaks past player/observer.
   */
  public playWindPassBy(speedKmh: number, lateralDistM: number): void {
    if (!this.ctx || !this.fxGain || this.muted || !this.noiseBuf) return;
    const now = this.ctx.currentTime;
    const distAtten = Math.max(0.18, Math.min(1.0, 18 / Math.max(8, lateralDistM)));
    const speedNorm = Math.min(1, Math.max(0.08, speedKmh / 1235));
    const dur = Math.max(0.24, Math.min(0.95, 0.72 - speedNorm * 0.42));

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.4 + speedNorm * 2.0;
    const startHz = 360 + speedNorm * 1400;
    const endHz = 110 + speedNorm * 320;
    filter.frequency.setValueAtTime(startHz, now);
    filter.frequency.exponentialRampToValueAtTime(endHz, now + dur);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime((0.12 + speedNorm * 0.42) * distAtten, now + dur * 0.25);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.fxGain);
    src.start(now);
    src.stop(now + dur + 0.05);
  }

  /**
   * Plays a distance-delayed Doppler Sonic Boom shockwave + reverberation ONLY when speed >= 1,235 km/h.
   */
  public playPassingSonicBoom(speedKmh: number, lateralDistM: number): void {
    if (!this.ctx || !this.fxGain || this.muted || speedKmh < 1235) return;
    const delayS = Math.min(0.18, Math.max(0.01, lateralDistM / 343));
    const now = this.ctx.currentTime + delayS;
    const distAtten = Math.max(0.32, Math.min(1.0, 22 / Math.max(8, lateralDistM)));
    const intensity = Math.min(1.0, 0.65 + Math.log10(1 + speedKmh / 1235) * 0.22) * distAtten;

    // 1. Primary double N-wave acoustic boom
    const boomOsc = this.ctx.createOscillator();
    const boomG = this.ctx.createGain();
    boomOsc.type = 'sine';
    boomOsc.frequency.setValueAtTime(115, now);
    boomOsc.frequency.exponentialRampToValueAtTime(20, now + 0.85);
    boomG.gain.setValueAtTime(0.85 * intensity, now);
    boomG.gain.exponentialRampToValueAtTime(0.001, now + 0.95);
    boomOsc.connect(boomG);
    boomG.connect(this.fxGain);
    boomOsc.start(now);
    boomOsc.stop(now + 0.98);

    // 2. Mach shock crack + tail echo
    const crackOsc = this.ctx.createOscillator();
    const crackG = this.ctx.createGain();
    crackOsc.type = 'sawtooth';
    crackOsc.frequency.setValueAtTime(240, now);
    crackOsc.frequency.exponentialRampToValueAtTime(38, now + 0.24);
    crackG.gain.setValueAtTime(0.46 * intensity, now);
    crackG.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    crackOsc.connect(crackG);
    crackG.connect(this.fxGain);
    crackOsc.start(now);
    crackOsc.stop(now + 0.30);

    // 3. Reverberating supersonic airburst rumble
    if (this.noiseBuf) {
      const nSrc = this.ctx.createBufferSource();
      nSrc.buffer = this.noiseBuf;
      const nFilter = this.ctx.createBiquadFilter();
      nFilter.type = 'lowpass';
      nFilter.frequency.setValueAtTime(4800, now);
      nFilter.frequency.exponentialRampToValueAtTime(95, now + 1.05);
      const nG = this.ctx.createGain();
      nG.gain.setValueAtTime(0.68 * intensity, now);
      nG.gain.exponentialRampToValueAtTime(0.001, now + 1.15);
      nSrc.connect(nFilter);
      nFilter.connect(nG);
      nG.connect(this.fxGain);
      nSrc.start(now);
      nSrc.stop(now + 1.18);
    }
  }

  private playGearShift(): void {
    if (!this.ctx || !this.fxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1400, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.09);
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(g);
    g.connect(this.fxGain);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  public playImpact(intensity: number): void {
    if (!this.ctx || !this.fxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(120, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.18);
    g.gain.setValueAtTime(0.28 * intensity, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(g);
    g.connect(this.fxGain);
    osc.start(now);
    osc.stop(now + 0.21);
  }

  public playUiClick(pitch = 680): void {
    if (!this.ctx || !this.fxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(pitch, now);
    osc.frequency.exponentialRampToValueAtTime(pitch * 1.35, now + 0.05);
    const uiVol = this.settings.uiVolume ?? 0.7;
    if (uiVol <= 0.001) return;
    g.gain.setValueAtTime(0.07 * uiVol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(g);
    g.connect(this.fxGain);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  /**
   * Continuous high-voltage electric buzzing/crackling ("tiếng sét rè rè liên tục") for Sấm sét.
   */
  public updateSamSetAudio(active: boolean, speedKmh: number, dt = 0.016): void {
    if (!this.initialized || !this.ctx || !this.lightningGain || !this.lightningFilter) return;
    const now = this.ctx.currentTime;
    if (!active || this.muted) {
      this.lightningGain.gain.setTargetAtTime(0, now, 0.06);
      return;
    }
    const moveRatio = Math.min(1, Math.log10(1 + speedKmh / 12) / 5.5);
    const flicker = 0.85 + Math.sin(now * 44) * 0.15;
    const targetGain = (speedKmh > 2 ? 0.14 + moveRatio * 0.24 : 0.075) * flicker;
    this.lightningGain.gain.setTargetAtTime(targetGain, now, 0.04);
    this.lightningOsc?.frequency.setTargetAtTime(104 + moveRatio * 145, now, 0.04);
    this.lightningBuzzOsc?.frequency.setTargetAtTime(54 + moveRatio * 68, now, 0.04);
    this.lightningFilter.frequency.setTargetAtTime(1450 + moveRatio * 2400 + Math.sin(now * 29) * 320, now, 0.04);
    void dt;
  }

  public playSamSetCutsceneSfx(): void {
    this.init();
    if (!this.ctx || !this.fxGain || this.muted) return;
    const now = this.ctx.currentTime;

    // 1. 5.0s rising high-voltage plasma turbine charge + afterglow
    const charge = this.ctx.createOscillator();
    const chargeG = this.ctx.createGain();
    charge.type = 'sawtooth';
    charge.frequency.setValueAtTime(140, now);
    charge.frequency.exponentialRampToValueAtTime(2600, now + 2.15);
    charge.frequency.exponentialRampToValueAtTime(340, now + 4.85);
    chargeG.gain.setValueAtTime(0.001, now);
    chargeG.gain.linearRampToValueAtTime(0.22, now + 0.55);
    chargeG.gain.linearRampToValueAtTime(0.28, now + 2.1);
    chargeG.gain.exponentialRampToValueAtTime(0.001, now + 4.95);
    charge.connect(chargeG);
    chargeG.connect(this.fxGain);
    charge.start(now);
    charge.stop(now + 5.0);

    // 2. Massive double thunderclap explosion at t=2.15s (cutscene peak)
    const thunder = this.ctx.createOscillator();
    const thunderG = this.ctx.createGain();
    thunder.type = 'sine';
    thunder.frequency.setValueAtTime(160, now + 2.12);
    thunder.frequency.exponentialRampToValueAtTime(20, now + 4.75);
    thunderG.gain.setValueAtTime(0.001, now + 2.12);
    thunderG.gain.linearRampToValueAtTime(0.88, now + 2.2);
    thunderG.gain.exponentialRampToValueAtTime(0.001, now + 4.9);
    thunder.connect(thunderG);
    thunderG.connect(this.fxGain);
    thunder.start(now + 2.12);
    thunder.stop(now + 4.95);

    // 3. Secondary shockwave crack & sustained electric arc rumble
    if (this.noiseBuf) {
      const crackSrc = this.ctx.createBufferSource();
      crackSrc.buffer = this.noiseBuf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(3400, now + 2.12);
      bp.frequency.exponentialRampToValueAtTime(180, now + 4.85);
      bp.Q.value = 1.1;
      const crackG = this.ctx.createGain();
      crackG.gain.setValueAtTime(0.001, now + 2.12);
      crackG.gain.linearRampToValueAtTime(0.76, now + 2.22);
      crackG.gain.exponentialRampToValueAtTime(0.001, now + 4.9);
      crackSrc.connect(bp);
      bp.connect(crackG);
      crackG.connect(this.fxGain);
      crackSrc.start(now + 2.12);
      crackSrc.stop(now + 4.95);
    }
  }

  public playLightSpeedChargeSfx(): void {
    this.init();
    if (!this.ctx || !this.fxGain || this.muted || this.settings.soundEffectsEnabled === false) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(1480, now + 2.1);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.18, now + 0.6);
    g.gain.exponentialRampToValueAtTime(0.001, now + 2.25);
    osc.connect(g);
    g.connect(this.fxGain);
    osc.start(now);
    osc.stop(now + 2.3);
  }

  public playLightSpeedTransformSnap(): void {
    this.init();
    if (!this.ctx || !this.fxGain || this.muted || this.settings.soundEffectsEnabled === false) return;
    const now = this.ctx.currentTime;
    const sub = this.ctx.createOscillator();
    const subG = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(160, now);
    sub.frequency.exponentialRampToValueAtTime(28, now + 0.8);
    subG.gain.setValueAtTime(0.55, now);
    subG.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
    sub.connect(subG);
    subG.connect(this.fxGain);
    sub.start(now);
    sub.stop(now + 0.9);

    const chime = this.ctx.createOscillator();
    const cG = this.ctx.createGain();
    chime.type = 'triangle';
    chime.frequency.setValueAtTime(880, now);
    chime.frequency.exponentialRampToValueAtTime(2640, now + 0.45);
    cG.gain.setValueAtTime(0.22, now);
    cG.gain.exponentialRampToValueAtTime(0.001, now + 0.75);
    chime.connect(cG);
    cG.connect(this.fxGain);
    chime.start(now);
    chime.stop(now + 0.78);
  }

  public updateLightSpeedAudio(
    active: boolean,
    stage: LightSpeedStage,
    stageProgress: number,
    speedKms: number,
    _dt: number,
  ): void {
    if (!this.initialized || !this.ctx || !this.lsGain || !this.lsOsc || !this.lsSubOsc || !this.lsFilter) {
      return;
    }
    const now = this.ctx.currentTime;
    if (!active || stage === 'idle' || this.muted || this.settings.soundEffectsEnabled === false) {
      this.lsGain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }
    const spdNorm = Math.min(1, speedKms / 300_000);
    const baseHz =
      stage === 'charging'
        ? 140 + stageProgress * 460
        : stage === 'transforming'
          ? 600 + stageProgress * 520
          : 440 + spdNorm * 380;
    const gainTarget =
      stage === 'charging'
        ? 0.06 + stageProgress * 0.12
        : stage === 'transforming'
          ? 0.16
          : 0.11 + spdNorm * 0.07;
    this.lsOsc.frequency.setTargetAtTime(baseHz, now, 0.05);
    this.lsSubOsc.frequency.setTargetAtTime(baseHz * 0.25, now, 0.05);
    this.lsFilter.frequency.setTargetAtTime(baseHz * 2.1, now, 0.05);
    this.lsGain.gain.setTargetAtTime(gainTarget, now, 0.06);
  }

  public updateCosmicMusicLayer(
    active: boolean,
    inTunnel: boolean,
    lowGravity: boolean,
    _dt: number,
  ): void {
    if (!this.initialized || !this.ctx || !this.cosmicPadGain || !this.cosmicPadFilter || !this.cosmicPadOsc || !this.cosmicPadOsc2) {
      return;
    }
    const now = this.ctx.currentTime;
    const musicAllowed =
      active &&
      !this.muted &&
      this.settings.musicPlaying &&
      this.settings.backgroundMusicEnabled !== false;
    if (!musicAllowed) {
      this.cosmicPadGain.gain.setTargetAtTime(0, now, 0.12);
      return;
    }
    const baseHz = lowGravity ? 130.81 : 110;
    this.cosmicPadOsc.frequency.setTargetAtTime(baseHz, now, 0.15);
    this.cosmicPadOsc2.frequency.setTargetAtTime(baseHz * (inTunnel ? 1.5 : 1.498), now, 0.15);
    this.cosmicPadFilter.frequency.setTargetAtTime(inTunnel ? 960 : 520, now, 0.12);
    this.cosmicPadGain.gain.setTargetAtTime(lowGravity ? 0.16 : 0.12, now, 0.15);
  }

  public playCosmicBoostSfx(): void {
    this.init();
    if (!this.ctx || !this.fxGain || this.muted || this.settings.soundEffectsEnabled === false) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.exponentialRampToValueAtTime(1420, now + 0.26);
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    osc.connect(g);
    g.connect(this.fxGain);
    osc.start(now);
    osc.stop(now + 0.36);
  }

  public playCosmicPortalSfx(): void {
    this.init();
    if (!this.ctx || !this.fxGain || this.muted || this.settings.soundEffectsEnabled === false) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(1960, now + 0.38);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.72);
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.75);
    osc.connect(g);
    g.connect(this.fxGain);
    osc.start(now);
    osc.stop(now + 0.78);
  }

  public updateDeepSpaceAudio(
    active: boolean,
    nearBlackHole: boolean,
    speedRatio: number,
    _dt: number,
  ): void {
    if (
      !this.initialized ||
      !this.ctx ||
      !this.deepSpaceGain ||
      !this.deepSpaceSubOsc ||
      !this.deepSpaceHarmOsc ||
      !this.deepSpaceNoiseFilter
    ) {
      return;
    }
    const now = this.ctx.currentTime;
    if (!active || this.muted || this.settings.soundEffectsEnabled === false) {
      this.deepSpaceGain.gain.setTargetAtTime(0, now, 0.14);
      return;
    }
    const clampedRatio = Math.max(0, Math.min(1, Math.abs(speedRatio)));
    const subHz = nearBlackHole ? 48 : 41 + clampedRatio * 5;
    const filterHz = nearBlackHole ? 250 : 150 + clampedRatio * 95;
    const gainTarget = nearBlackHole ? 0.3 : 0.2 + clampedRatio * 0.06;
    this.deepSpaceSubOsc.frequency.setTargetAtTime(subHz, now, 0.16);
    this.deepSpaceHarmOsc.frequency.setTargetAtTime(subHz * 1.5, now, 0.16);
    this.deepSpaceNoiseFilter.frequency.setTargetAtTime(filterHz, now, 0.14);
    this.deepSpaceGain.gain.setTargetAtTime(gainTarget, now, 0.16);
  }

  public dispose(): void {
    this.detachUnlockListeners();
    try {
      if (this.bgmAudio) {
        this.bgmAudio.pause();
        this.bgmAudio.src = '';
        this.bgmAudio = null;
      }
      this.engOsc1?.stop();
      this.engOsc2?.stop();
      this.engSub?.stop();
      this.turboOsc?.stop();
      this.hyperWindOsc?.stop();
      this.npcOsc?.stop();
      this.npcOsc2?.stop();
      this.lightningOsc?.stop();
      this.lightningBuzzOsc?.stop();
      this.lsOsc?.stop();
      this.lsSubOsc?.stop();
      this.cosmicPadOsc?.stop();
      this.cosmicPadOsc2?.stop();
      this.deepSpaceSubOsc?.stop();
      this.deepSpaceHarmOsc?.stop();
      void this.ctx?.close();
    } catch {
      // ignore
    }
  }
}
