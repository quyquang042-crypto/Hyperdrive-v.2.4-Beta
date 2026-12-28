import React from 'react';
import {
  Camera,
  Crosshair,
  Eye,
  EyeOff,
  Pause,
  Rocket,
  Sliders,
  UserCheck,
  Video,
  X,
} from 'lucide-react';
import { OBSERVER_ANGLE_PRESETS } from '../game/observerSystem';
import {
  HudSnapshot,
  ObserverAngleId,
  ObserverSettings,
  ObserverTrackingTarget,
} from '../game/types';

interface ObserverHudProps {
  hud: HudSnapshot;
  observerSettings: ObserverSettings;
  onUpdateObserverSettings: (patch: Partial<ObserverSettings>) => void;
  onPlaceAhead: () => void;
  onExitObserver: () => void;
  onOpenModels: () => void;
  onOpenSettings: () => void;
  onToggleUiHidden: () => void;
  onPause: () => void;
}

export const ObserverHud: React.FC<ObserverHudProps> = ({
  hud,
  observerSettings,
  onUpdateObserverSettings,
  onPlaceAhead,
  onExitObserver,
  onOpenModels,
  onOpenSettings,
  onToggleUiHidden,
  onPause,
}) => {
  const [drawerOpen, setDrawerOpen] = React.useState(false);

  if (hud.uiHidden) {
    return (
      <div className="fixed inset-0 z-10 pointer-events-none">
        <button
          type="button"
          data-testid="restore-all-ui-btn"
          aria-label="Show All UI"
          onClick={onToggleUiHidden}
          className="fixed top-2.5 right-2.5 z-30 pointer-events-auto h-8 px-2.5 rounded-lg bg-zinc-950/75 hover:bg-zinc-900 border border-zinc-700/70 text-zinc-300 hover:text-white opacity-25 hover:opacity-100 transition-opacity flex items-center gap-1.5 text-[10px] font-bold tracking-wider cursor-pointer"
        >
          <Eye className="w-3.5 h-3.5 text-sky-400" />
          <span>SHOW UI</span>
        </button>
      </div>
    );
  }

  return (
    <div
      data-testid="observer-hud"
      className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-2.5 sm:p-3.5"
    >
      {/* TOP BAR: Mode Badge + Live Roadside Telemetry + Quick Actions */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 pointer-events-auto">
          <div className="px-3 py-1.5 rounded-lg bg-sky-950/90 border border-sky-400/70 flex items-center gap-2 shadow-lg">
            <Video className="w-4 h-4 text-sky-300" />
            <div>
              <div className="font-display text-[11px] font-bold text-white tracking-wider leading-tight">
                OBSERVER MODE · ROADSIDE CAMERA
              </div>
              <div className="text-[9px] text-sky-200/80">
                Pos ({hud.observer.observerX}m, {hud.observer.observerZ}m) · Tracking:{' '}
                <span className="uppercase font-bold">
                  {observerSettings.trackingTarget}
                </span>
              </div>
            </div>
          </div>

          {/* Live Compact Telemetry Strip */}
          <div
            data-testid="observer-telemetry-strip"
            className="px-3 py-1.5 rounded-lg bg-zinc-950/88 border border-zinc-800 flex items-center gap-3 text-[11px] font-mono-tabular"
          >
            <div>
              <div className="text-[9px] text-zinc-500">PLAYER SPEED</div>
              <div className="text-amber-300 font-bold">
                {hud.speedKmh.toLocaleString()} km/h
              </div>
            </div>
            <div className="h-6 w-px bg-zinc-800" />
            <div>
              <div className="text-[9px] text-zinc-500">PASSING MODEL</div>
              <div className="text-sky-300 font-bold truncate max-w-[175px]">
                {hud.observer.passingModelName && hud.observer.passingModelSpeedKmh !== null
                  ? `${hud.observer.passingModelName} · ${hud.observer.passingModelSpeedKmh.toLocaleString()} km/h`
                  : 'Waiting pass-by'}
              </div>
            </div>
            <div className="h-6 w-px bg-zinc-800 hidden sm:block" />
            <div className="hidden sm:block">
              <div className="text-[9px] text-zinc-500">SPEED DIFF</div>
              <div className="text-emerald-300 font-bold">
                {hud.observer.speedDifferenceKmh.toLocaleString()} km/h
              </div>
            </div>
            <div className="h-6 w-px bg-zinc-800 hidden md:block" />
            <div className="hidden md:block">
              <div className="text-[9px] text-zinc-500">ACTIVE</div>
              <div className="text-white font-bold">{hud.observer.activeModelCount}</div>
            </div>
          </div>
        </div>

        {/* Top-Right Compact Controls */}
        <div className="flex items-center gap-1.5 pointer-events-auto">
          <button
            type="button"
            data-testid="observer-place-ahead-btn"
            onClick={onPlaceAhead}
            className="h-9 px-2.5 rounded-lg bg-zinc-950/90 hover:bg-zinc-800 border border-zinc-700 text-sky-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
          >
            <Crosshair className="w-3.5 h-3.5" />
            <span className="hidden md:inline">PLACE AHEAD</span>
          </button>

          <button
            type="button"
            data-testid="hud-model-btn"
            onClick={onOpenModels}
            className="h-9 px-2.5 rounded-lg bg-zinc-950/90 hover:bg-zinc-800 border border-sky-500/60 text-sky-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
          >
            <Rocket className="w-3.5 h-3.5 text-sky-400" />
            <span>MODEL</span>
          </button>

          <button
            type="button"
            data-testid="observer-toggle-btn"
            onClick={onExitObserver}
            className="h-9 px-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
          >
            <UserCheck className="w-3.5 h-3.5" />
            <span>PLAYER MODE</span>
          </button>

          <button
            type="button"
            data-testid="hud-settings-btn"
            onClick={onOpenSettings}
            className="h-9 px-2.5 rounded-lg bg-zinc-950/90 hover:bg-zinc-800 border border-zinc-700 text-zinc-100 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
          >
            <Sliders className="w-3.5 h-3.5 text-amber-400" />
            <span className="hidden sm:inline">SETTINGS</span>
          </button>

          <button
            type="button"
            aria-label="Hide All UI"
            onClick={onToggleUiHidden}
            className="w-9 h-9 rounded-lg bg-zinc-950/90 hover:bg-zinc-800 border border-zinc-700 text-zinc-300 flex items-center justify-center cursor-pointer"
          >
            <EyeOff className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            aria-label="Pause Game"
            onClick={onPause}
            className="w-9 h-9 rounded-lg bg-zinc-950/90 hover:bg-zinc-800 border border-zinc-700 text-zinc-100 flex items-center justify-center cursor-pointer"
          >
            <Pause className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Collapsible Roadside Camera Configuration Drawer */}
      {drawerOpen && (
        <div
          data-testid="observer-camera-settings-drawer"
          className="self-start pointer-events-auto w-[320px] sm:w-[350px] rounded-xl bg-zinc-950/92 border border-zinc-700 p-3 shadow-2xl space-y-2.5 text-[11px]"
        >
          <div className="flex items-center justify-between border-b border-zinc-800 pb-1.5">
            <span className="font-display font-bold text-white flex items-center gap-1.5">
              <Camera className="w-3.5 h-3.5 text-sky-400" />
              <span>OBSERVER CAMERA CONTROLS</span>
            </span>
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              className="text-zinc-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div>
            <div className="text-[10px] text-zinc-400 mb-1">
              Auto Look-at Tracking (OFF by default — camera stays fixed)
            </div>
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  ['off', 'Fixed (Off)'],
                  ['player', 'Track Player'],
                  ['model', 'Track Model'],
                ] as [ObserverTrackingTarget, string][]
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => onUpdateObserverSettings({ trackingTarget: val })}
                  className={`py-1 rounded border text-[10px] font-bold cursor-pointer ${
                    observerSettings.trackingTarget === val
                      ? 'bg-sky-500 text-zinc-950 border-sky-400'
                      : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:border-zinc-700'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="flex justify-between text-zinc-300">
                <span>Distance</span>
                <span className="font-mono-tabular">{observerSettings.distance}m</span>
              </label>
              <input
                type="range"
                min={3}
                max={45}
                step={1}
                value={observerSettings.distance}
                onChange={(e) => onUpdateObserverSettings({ distance: Number(e.target.value) })}
                className="w-full accent-sky-400"
              />
            </div>

            <div>
              <label className="flex justify-between text-zinc-300">
                <span>Height</span>
                <span className="font-mono-tabular">{observerSettings.height.toFixed(1)}m</span>
              </label>
              <input
                type="range"
                min={0.5}
                max={20}
                step={0.3}
                value={observerSettings.height}
                onChange={(e) => onUpdateObserverSettings({ height: Number(e.target.value) })}
                className="w-full accent-sky-400"
              />
            </div>

            <div>
              <label className="flex justify-between text-zinc-300">
                <span>FOV</span>
                <span className="font-mono-tabular">{observerSettings.fov}°</span>
              </label>
              <input
                type="range"
                min={35}
                max={105}
                step={1}
                value={observerSettings.fov}
                onChange={(e) => onUpdateObserverSettings({ fov: Number(e.target.value) })}
                className="w-full accent-sky-400"
              />
            </div>

            <div>
              <label className="flex justify-between text-zinc-300">
                <span>Rotation</span>
                <span className="font-mono-tabular">{observerSettings.rotationDeg}°</span>
              </label>
              <input
                type="range"
                min={-180}
                max={180}
                step={2}
                value={observerSettings.rotationDeg}
                onChange={(e) =>
                  onUpdateObserverSettings({ rotationDeg: Number(e.target.value) })
                }
                className="w-full accent-sky-400"
              />
            </div>

            <div>
              <label className="flex justify-between text-zinc-300">
                <span>Along Road</span>
                <span className="font-mono-tabular">{observerSettings.alongOffset}m</span>
              </label>
              <input
                type="range"
                min={-30}
                max={30}
                step={1}
                value={observerSettings.alongOffset}
                onChange={(e) =>
                  onUpdateObserverSettings({ alongOffset: Number(e.target.value) })
                }
                className="w-full accent-sky-400"
              />
            </div>

            <div>
              <label className="flex justify-between text-zinc-300">
                <span>Lateral Offset</span>
                <span className="font-mono-tabular">{observerSettings.lateralOffset}m</span>
              </label>
              <input
                type="range"
                min={-20}
                max={20}
                step={1}
                value={observerSettings.lateralOffset}
                onChange={(e) =>
                  onUpdateObserverSettings({ lateralOffset: Number(e.target.value) })
                }
                className="w-full accent-sky-400"
              />
            </div>
          </div>

          <div>
            <label className="flex justify-between text-zinc-300">
              <span>Camera Smoothness</span>
              <span className="font-mono-tabular">
                {Math.round(observerSettings.smoothness * 100)}%
              </span>
            </label>
            <input
              type="range"
              min={0.1}
              max={1.0}
              step={0.05}
              value={observerSettings.smoothness}
              onChange={(e) =>
                onUpdateObserverSettings({ smoothness: Number(e.target.value) })
              }
              className="w-full accent-sky-400"
            />
          </div>
        </div>
      )}

      {/* Sonic Boom Callout Banner */}
      {hud.lastSonicBoomLabel && (
        <div
          data-testid="observer-sonic-boom-banner"
          className="self-center pointer-events-none px-4 py-1.5 rounded-lg bg-sky-950/90 border border-sky-400 text-sky-200 text-xs font-bold tracking-wider shadow-xl"
        >
          SONIC BOOM FLYBY · {hud.lastSonicBoomLabel}
        </div>
      )}

      {/* BOTTOM BAR: 5 Camera Angles + Camera Settings Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2 pointer-events-auto">
        <div className="flex items-center gap-1 bg-zinc-950/88 border border-zinc-800 rounded-lg p-1">
          {OBSERVER_ANGLE_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              data-testid={`observer-angle-${preset.id}`}
              onClick={() => onUpdateObserverSettings({ angle: preset.id as ObserverAngleId })}
              className={`px-2.5 py-1.5 rounded-md text-[11px] font-bold cursor-pointer transition-colors ${
                observerSettings.angle === preset.id
                  ? 'bg-sky-500 text-zinc-950'
                  : 'text-zinc-300 hover:bg-zinc-800'
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          data-testid="observer-camera-settings-btn"
          onClick={() => setDrawerOpen((prev) => !prev)}
          className={`h-9 px-3 rounded-lg border text-[11px] font-bold flex items-center gap-1.5 cursor-pointer ${
            drawerOpen
              ? 'bg-sky-500 text-zinc-950 border-sky-400'
              : 'bg-zinc-950/90 hover:bg-zinc-800 border-zinc-700 text-zinc-100'
          }`}
        >
          <Sliders className="w-3.5 h-3.5" />
          <span>Camera Settings</span>
        </button>
      </div>
    </div>
  );
};
