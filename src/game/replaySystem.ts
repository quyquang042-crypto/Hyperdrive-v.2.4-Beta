import { VehicleDynamicState } from './types';

export type ReplayCameraPreset = 'chase' | 'front' | 'side' | 'rear' | 'cinematic';

export interface ReplayFrame {
  t: number;
  x: number;
  y: number;
  z: number;
  heading: number;
  bodyPitch: number;
  bodyRoll: number;
  steerAngle: number;
  wheelRotation: number;
  speedKmh: number;
  nitroActive: boolean;
  isDrifting: boolean;
  brakeAmount: number;
  gear: number;
  rpm: number;
}

const MAX_REPLAY_FRAMES = 900; // ~30s @ 30 Hz ring buffer
const SAMPLE_INTERVAL_SEC = 1 / 30;

export class ReplaySystem {
  private frames: ReplayFrame[] = [];
  private recordAccum = 0;
  private elapsedSec = 0;
  private recording = true;
  private playing = false;
  private playheadIdx = 0;
  private playAccum = 0;
  private playbackSpeed = 1.0;
  private cameraPreset: ReplayCameraPreset = 'cinematic';

  public isRecording(): boolean {
    return this.recording;
  }

  public isPlaying(): boolean {
    return this.playing;
  }

  public getFrameCount(): number {
    return this.frames.length;
  }

  public getPlayheadRatio(): number {
    if (this.frames.length <= 1) return 0;
    return this.playheadIdx / (this.frames.length - 1);
  }

  public getCameraPreset(): ReplayCameraPreset {
    return this.cameraPreset;
  }

  public setCameraPreset(preset: ReplayCameraPreset): void {
    this.cameraPreset = preset;
  }

  public setPlaybackSpeed(speed: number): void {
    this.playbackSpeed = Math.max(0.25, Math.min(2.0, speed));
  }

  public clear(): void {
    this.frames = [];
    this.playheadIdx = 0;
    this.elapsedSec = 0;
    this.recordAccum = 0;
  }

  public startPlayback(): boolean {
    if (this.frames.length < 5) return false;
    this.playing = true;
    this.recording = false;
    this.playheadIdx = 0;
    this.playAccum = 0;
    return true;
  }

  public stopPlayback(): void {
    this.playing = false;
    this.recording = true;
  }

  public seekRatio(ratio: number): void {
    if (this.frames.length === 0) return;
    const clamped = Math.max(0, Math.min(1, ratio));
    this.playheadIdx = Math.floor(clamped * (this.frames.length - 1));
  }

  public recordFrame(state: VehicleDynamicState, dt: number): void {
    if (!this.recording || this.playing) return;
    this.elapsedSec += dt;
    this.recordAccum += dt;
    if (this.recordAccum < SAMPLE_INTERVAL_SEC) return;
    this.recordAccum = 0;

    this.frames.push({
      t: this.elapsedSec,
      x: state.x,
      y: state.y,
      z: state.z,
      heading: state.heading,
      bodyPitch: state.bodyPitch,
      bodyRoll: state.bodyRoll,
      steerAngle: state.steerAngle,
      wheelRotation: state.wheelRotation,
      speedKmh: state.speedKmh,
      nitroActive: state.nitroActive,
      isDrifting: state.isDrifting,
      brakeAmount: state.brakeAmount,
      gear: state.gear,
      rpm: state.rpm,
    });
    if (this.frames.length > MAX_REPLAY_FRAMES) {
      this.frames.shift();
    }
  }

  public stepPlayback(dt: number): ReplayFrame | null {
    if (!this.playing || this.frames.length === 0) return null;
    this.playAccum += dt * this.playbackSpeed;
    const advance = Math.floor(this.playAccum / SAMPLE_INTERVAL_SEC);
    if (advance > 0) {
      this.playAccum -= advance * SAMPLE_INTERVAL_SEC;
      this.playheadIdx = (this.playheadIdx + advance) % this.frames.length;
    }
    return this.frames[this.playheadIdx] ?? null;
  }

  public getCurrentFrame(): ReplayFrame | null {
    if (this.frames.length === 0) return null;
    return this.frames[Math.min(this.frames.length - 1, this.playheadIdx)] ?? null;
  }
}
