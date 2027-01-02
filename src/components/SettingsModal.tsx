import React from 'react';
import { User } from 'firebase/auth';
import {
  Cpu,
  LogIn,
  LogOut,
  Mail,
  Music,
  Pause,
  Play,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Terminal,
  X,
} from 'lucide-react';
import { MUSIC_TRACKS } from '../game/audioManager';
import { DEFAULT_HUD_LAYOUT } from '../game/saveSystem';
import {
  computePreloadRadiusMeters,
  DEFAULT_PRELOAD_LOOKAHEAD_SEC,
  DEFAULT_PRELOAD_PCT,
  snapPreloadMilestone,
} from '../game/graphicsOptimization';
import {
  AdminSpeedTier,
  AdminState,
  DynamicQualityMode,
  GameSettings,
  GraphicsPreset,
  HudLayoutConfig,
  HudLayoutPreset,
  MusicStyleId,
  SpeedUnitMode,
  TimeOfDay,
  WeatherType,
} from '../game/types';

interface SettingsModalProps {
  settings: GameSettings;
  adminState: AdminState;
  user: User | null;
  authBusy?: boolean;
  authError?: string | null;
  telemetry?: {
    fps: number;
    frameTimeMs: number;
    physicsMs: number;
    memoryMb: number | null;
  };
  onUpdateSettings: (next: GameSettings) => void;
  onSelectMusicStyle: (style: MusicStyleId) => void;
  onOpenHudEditor?: () => void;
  onToggleMusicPlaying: () => void;
  onSignInGoogle: () => Promise<void>;
  onOpenAuthModal?: () => void;
  onSignOutGoogle: () => Promise<void>;
  onToggleAdminEnabled: (enabled: boolean) => void;
  adminCommandVisible?: boolean;
  onToggleAdminCommandVisible?: (visible: boolean) => void;
  onSelectAdminTier: (tier: AdminSpeedTier) => void;
  onClose: () => void;
}

const DYNAMIC_QUALITY_OPTIONS: { id: DynamicQualityMode; label: string; hint: string }[] = [
  { id: 'high_performance', label: 'High Performance', hint: '60 FPS priority' },
  { id: 'balanced', label: 'Balanced', hint: 'Auto DPR & effects' },
  { id: 'performance', label: 'Performance', hint: 'Smooth low-end lock' },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  adminState,
  user,
  authBusy = false,
  authError = null,
  telemetry,
  onUpdateSettings,
  onSelectMusicStyle,
  onOpenHudEditor,
  onToggleMusicPlaying,
  onSignInGoogle,
  onOpenAuthModal,
  onSignOutGoogle,
  onToggleAdminEnabled,
  adminCommandVisible = true,
  onToggleAdminCommandVisible,
  onSelectAdminTier,
  onClose,
}) => {
  const [tab, setTab] = React.useState<'graphics' | 'audio' | 'controls' | 'gameplay'>('graphics');

  const applyPreset = (preset: GraphicsPreset) => {
    if (preset === 'low') {
      onUpdateSettings({
        ...settings,
        performance: {
          ...settings.performance,
          preset,
          resolutionScale: 0.75,
          shadowQuality: 'off',
          reflectionQuality: 'low',
          viewDistance: 'near',
          effectsQuality: 'low',
          trafficDensity: 0.25,
          motionBlur: false,
          bloomIntensity: 0,
          shaderPreset: 'natural',
          volumetricRays: false,
          chromaticAberration: false,
          sharpeningLevel: 0,
          anisotropicFiltering: 'off',
        },
      });
    } else if (preset === 'medium') {
      onUpdateSettings({
        ...settings,
        performance: {
          ...settings.performance,
          preset,
          resolutionScale: 1.0,
          shadowQuality: 'low',
          reflectionQuality: 'medium',
          viewDistance: 'medium',
          effectsQuality: 'medium',
          trafficDensity: 0.5,
          motionBlur: false,
          bloomIntensity: 0.35,
          shaderPreset: 'cinematic',
          volumetricRays: true,
          chromaticAberration: false,
          sharpeningLevel: 0.25,
          anisotropicFiltering: '4x',
        },
      });
    } else if (preset === 'high') {
      onUpdateSettings({
        ...settings,
        performance: {
          ...settings.performance,
          preset,
          resolutionScale: 1.0,
          shadowQuality: 'medium',
          reflectionQuality: 'high',
          viewDistance: 'far',
          effectsQuality: 'high',
          trafficDensity: 0.65,
          motionBlur: true,
          bloomIntensity: 0.55,
          shaderPreset: 'cinematic',
          volumetricRays: true,
          chromaticAberration: false,
          sharpeningLevel: 0.4,
          anisotropicFiltering: '8x',
        },
      });
    } else if (preset === 'ultra') {
      onUpdateSettings({
        ...settings,
        performance: {
          ...settings.performance,
          preset,
          resolutionScale: 1.0,
          shadowQuality: 'high',
          reflectionQuality: 'high',
          viewDistance: 'ultra',
          effectsQuality: 'high',
          trafficDensity: 0.75,
          motionBlur: true,
          bloomIntensity: 0.75,
          shaderPreset: 'vivid',
          volumetricRays: true,
          chromaticAberration: true,
          sharpeningLevel: 0.55,
          anisotropicFiltering: '16x',
        },
      });
    } else if (preset === 'super_optimized') {
      onUpdateSettings({
        ...settings,
        performance: {
          ...settings.performance,
          preset,
          resolutionScale: 0.85,
          shadowQuality: 'off',
          reflectionQuality: 'low',
          viewDistance: 'medium',
          effectsQuality: 'low',
          trafficDensity: 0.35,
          motionBlur: false,
          bloomIntensity: 0,
          shaderPreset: 'natural',
          volumetricRays: false,
          chromaticAberration: false,
          sharpeningLevel: 0,
          anisotropicFiltering: 'off',
          dynamicQualityMode: 'high_performance',
        },
      });
    }
  };

  return (
    <div className="fixed inset-0 z-40 bg-zinc-950/55 flex items-center justify-center p-3 sm:p-4">
      <div className="w-full max-w-2xl bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden flex flex-col max-h-[88vh]">
        <div className="flex items-center justify-between px-5 py-3 border-b border-zinc-800">
          <h2 className="font-display text-lg font-bold text-white">Settings</h2>
          <button
            type="button"
            aria-label="Close Settings"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-zinc-800 text-zinc-400 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex items-center gap-1.5 px-5 pt-2.5 border-b border-zinc-800 pb-2.5 overflow-x-auto">
          {(
            [
              ['graphics', 'Graphics & Perf'],
              ['audio', 'Audio & Music'],
              ['controls', 'Controls'],
              ['gameplay', 'Gameplay & Physics'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              data-testid={`settings-tab-${id}`}
              onClick={() => setTab(id)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap cursor-pointer ${
                tab === id
                  ? 'bg-amber-500 text-zinc-950'
                  : 'bg-zinc-950 text-zinc-300 hover:bg-zinc-800'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto custom-scroll flex-1 space-y-4 text-xs">
          {tab === 'graphics' && (
            <>
              <div>
                <div className="text-zinc-400 font-medium mb-2">Quality Preset</div>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                  {(['low', 'medium', 'high', 'ultra', 'super_optimized', 'custom'] as GraphicsPreset[]).map((p) => (
                    <button
                      key={p}
                      type="button"
                      data-testid={`preset-${p}`}
                      onClick={() =>
                        p === 'custom'
                          ? onUpdateSettings({
                              ...settings,
                              performance: { ...settings.performance, preset: 'custom' },
                            })
                          : applyPreset(p)
                      }
                      className={`py-2 px-1 rounded-lg border capitalize font-semibold cursor-pointer text-[11px] ${
                        settings.performance.preset === p
                          ? p === 'ultra'
                            ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-zinc-950 border-amber-300 shadow-lg'
                            : p === 'super_optimized'
                              ? 'bg-emerald-500 text-zinc-950 border-emerald-300 shadow-lg'
                              : 'bg-amber-500 text-zinc-950 border-amber-400'
                          : 'bg-zinc-950 text-zinc-300 border-zinc-800 hover:border-zinc-700'
                      }`}
                    >
                      {p === 'ultra' ? 'ULTRA' : p === 'super_optimized' ? 'SUPER OPT' : p}
                    </button>
                  ))}
                </div>
                {settings.performance.preset === 'ultra' && (
                  <div
                    data-testid="ultra-requirements-banner"
                    className="mt-2.5 p-2.5 rounded-lg bg-amber-500/10 border border-amber-400/50 text-[11px] text-amber-100 space-y-1"
                  >
                    <div className="font-bold text-amber-300">
                      ULTRA GRAPHICS MODE · Max Visual Quality (No Auto-Downgrade)
                    </div>
                    <div className="text-zinc-300">
                      Requires &gt;= 4 GB RAM &amp; hardware GPU. Enables balanced HDR Bloom, Volumetric God Rays, Motion Blur, DoF, Chromatic Aberration, Film Grain, 2048px Shadows, 16x Anisotropy &amp; Extended View Distance.
                      {adminState.enabled ? ' Admin dev-balance active (-15% intensity).' : ''}
                    </div>
                  </div>
                )}
                {settings.performance.preset === 'super_optimized' && (
                  <div
                    data-testid="super-optimized-banner"
                    className="mt-2.5 p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-400/50 text-[11px] text-emerald-100 space-y-1"
                  >
                    <div className="font-bold text-emerald-300">
                      SUPER OPTIMIZED MODE · Maximum Smoothness &amp; Locked FPS
                    </div>
                    <div className="text-zinc-300">
                      Disables shadows, birds &amp; heavy post-processing while keeping full vehicle PBR clearcoat shine, sharp gameplay readability, and steady 0.85x resolution scaling.
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="flex justify-between text-zinc-300 mb-1">
                    <span>Resolution Scale</span>
                    <span className="font-mono-tabular">
                      {Math.round(settings.performance.resolutionScale * 100)}%
                    </span>
                  </label>
                  <input
                    type="range"
                    min={0.6}
                    max={1.0}
                    step={0.05}
                    value={settings.performance.resolutionScale}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...settings,
                        performance: {
                          ...settings.performance,
                          preset: 'custom',
                          resolutionScale: Number(e.target.value),
                        },
                      })
                    }
                    className="w-full accent-amber-500"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between text-zinc-300 mb-1">
                    <span>Traffic Density (0–300%)</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        data-testid="traffic-density-dec"
                        aria-label="Decrease traffic density"
                        onClick={() => {
                          const nextVal = Math.max(
                            0,
                            Math.round((settings.performance.trafficDensity - 0.1) * 100) / 100,
                          );
                          onUpdateSettings({
                            ...settings,
                            performance: {
                              ...settings.performance,
                              preset: 'custom',
                              trafficDensity: nextVal,
                            },
                          });
                        }}
                        className="w-5 h-5 rounded bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-100 font-bold flex items-center justify-center cursor-pointer"
                      >
                        -
                      </button>
                      <span
                        data-testid="traffic-density-value"
                        className="font-mono-tabular min-w-[42px] text-center font-semibold text-amber-300"
                      >
                        {Math.round(settings.performance.trafficDensity * 100)}%
                      </span>
                      <button
                        type="button"
                        data-testid="traffic-density-inc"
                        aria-label="Increase traffic density"
                        onClick={() => {
                          const nextVal = Math.min(
                            3.0,
                            Math.round((settings.performance.trafficDensity + 0.1) * 100) / 100,
                          );
                          onUpdateSettings({
                            ...settings,
                            performance: {
                              ...settings.performance,
                              preset: 'custom',
                              trafficDensity: nextVal,
                            },
                          });
                        }}
                        className="w-5 h-5 rounded bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-100 font-bold flex items-center justify-center cursor-pointer"
                      >
                        +
                      </button>
                    </div>
                  </div>
                  <input
                    type="range"
                    data-testid="traffic-density-slider"
                    min={0}
                    max={3}
                    step={0.05}
                    value={settings.performance.trafficDensity}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...settings,
                        performance: {
                          ...settings.performance,
                          preset: 'custom',
                          trafficDensity: Number(e.target.value),
                        },
                      })
                    }
                    className="w-full accent-amber-500"
                  />
                </div>

                <div>
                  <label className="flex justify-between text-zinc-400 mb-1">
                    <span>Pedestrian Density (Sidewalks)</span>
                    <span className="font-mono-tabular">
                      {Math.round((settings.performance.pedestrianDensity ?? 0.5) * 100)}%
                    </span>
                  </label>
                  <input
                    type="range"
                    data-testid="pedestrian-density-slider"
                    min={0}
                    max={1}
                    step={0.05}
                    value={settings.performance.pedestrianDensity ?? 0.5}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...settings,
                        performance: {
                          ...settings.performance,
                          pedestrianDensity: Number(e.target.value),
                        },
                      })
                    }
                    className="w-full accent-cyan-400"
                  />
                </div>

                <div>
                  <label className="block text-zinc-400 mb-1">Target FPS</label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {([30, 50, 60] as const).map((fps) => (
                      <button
                        key={fps}
                        type="button"
                        onClick={() =>
                          onUpdateSettings({
                            ...settings,
                            performance: { ...settings.performance, targetFps: fps },
                          })
                        }
                        className={`py-1.5 rounded border font-mono-tabular cursor-pointer ${
                          settings.performance.targetFps === fps
                            ? 'bg-amber-500 text-zinc-950 border-amber-400 font-bold'
                            : 'bg-zinc-950 text-zinc-300 border-zinc-800'
                        }`}
                      >
                        {fps} FPS
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-zinc-400 mb-1">View Distance</label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {(
                      [
                        { id: 'near', label: 'Near' },
                        { id: 'medium', label: 'Medium' },
                        { id: 'far', label: 'Far' },
                        { id: 'ultra', label: 'Ultra (3 km)' },
                      ] as const
                    ).map((vd) => (
                      <button
                        key={vd.id}
                        type="button"
                        data-testid={`view-distance-${vd.id}`}
                        onClick={() =>
                          onUpdateSettings({
                            ...settings,
                            performance: {
                              ...settings.performance,
                              preset: 'custom',
                              viewDistance: vd.id,
                            },
                          })
                        }
                        className={`py-1.5 px-1 rounded border text-[11px] cursor-pointer ${
                          settings.performance.viewDistance === vd.id
                            ? 'bg-amber-500 text-zinc-950 border-amber-400 font-bold'
                            : 'bg-zinc-950 text-zinc-300 border-zinc-800'
                        }`}
                      >
                        {vd.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Independent Preload Distance System */}
              <div
                data-testid="preload-distance-panel"
                className="p-2.5 rounded-lg bg-zinc-950 border border-cyan-500/35 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-cyan-200 flex items-center gap-1.5 text-xs">
                      <span>PRELOAD DISTANCE</span>
                    </div>
                    <p className="text-[10.5px] text-zinc-400 leading-snug mt-0.5">
                      Tải trước môi trường xung quanh (mọi hướng) dựa trên tốc độ xe hiện tại để giảm pop-in.
                    </p>
                  </div>
                  <button
                    type="button"
                    data-testid="toggle-preload-distance"
                    onClick={() =>
                      onUpdateSettings({
                        ...settings,
                        performance: {
                          ...settings.performance,
                          preloadDistanceEnabled: !settings.performance.preloadDistanceEnabled,
                        },
                      })
                    }
                    className={`px-3 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer shrink-0 whitespace-nowrap transition-colors ${
                      settings.performance.preloadDistanceEnabled
                        ? 'bg-cyan-400 text-slate-950 border-cyan-300'
                        : 'bg-zinc-900 text-zinc-400 border-zinc-700'
                    }`}
                  >
                    {settings.performance.preloadDistanceEnabled ? 'ON' : 'OFF'}
                  </button>
                </div>

                {settings.performance.preloadDistanceEnabled && (
                  <div className="pt-2 border-t border-zinc-800 space-y-2">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-zinc-300 font-medium">Mức tải trước xung quanh</span>
                      <span className="font-mono-tabular font-bold text-cyan-300">
                        {snapPreloadMilestone(settings.performance.preloadDistancePct ?? DEFAULT_PRELOAD_PCT)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      data-testid="preload-distance-slider"
                      min={5}
                      max={100}
                      step={5}
                      value={snapPreloadMilestone(settings.performance.preloadDistancePct ?? DEFAULT_PRELOAD_PCT)}
                      onChange={(e) =>
                        onUpdateSettings({
                          ...settings,
                          performance: {
                            ...settings.performance,
                            preloadDistancePct: snapPreloadMilestone(Number(e.target.value)),
                          },
                        })
                      }
                      className="w-full accent-cyan-400"
                    />
                    <div className="grid grid-cols-3 gap-1.5 text-[10px] font-mono-tabular text-zinc-400">
                      <span>
                        100 km/h: ≈
                        {computePreloadRadiusMeters(
                          100,
                          settings.performance.preloadDistancePct ?? DEFAULT_PRELOAD_PCT,
                          settings.performance.preloadLookAheadSec ?? DEFAULT_PRELOAD_LOOKAHEAD_SEC,
                        )}
                        m
                      </span>
                      <span>
                        500 km/h: ≈
                        {computePreloadRadiusMeters(
                          500,
                          settings.performance.preloadDistancePct ?? DEFAULT_PRELOAD_PCT,
                          settings.performance.preloadLookAheadSec ?? DEFAULT_PRELOAD_LOOKAHEAD_SEC,
                        )}
                        m
                      </span>
                      <span>
                        1000 km/h: ≈
                        {computePreloadRadiusMeters(
                          1000,
                          settings.performance.preloadDistancePct ?? DEFAULT_PRELOAD_PCT,
                          settings.performance.preloadLookAheadSec ?? DEFAULT_PRELOAD_LOOKAHEAD_SEC,
                        )}
                        m
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Independent Potato Mode — Extreme Performance Graphics */}
              <div
                data-testid="potato-mode-panel"
                className="p-2.5 rounded-lg bg-zinc-950 border border-amber-500/35 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-amber-300 flex items-center gap-1.5 text-xs">
                      <span>POTATO MODE</span>
                    </div>
                    <p className="text-[10.5px] text-zinc-400 leading-snug mt-0.5">
                      Giảm mạnh đồ họa (độ phân giải, bóng đổ, hậu kỳ, hạt hiệu ứng) để ưu tiên 60 FPS mượt mà. Không thay đổi vật lý hay điều khiển xe.
                    </p>
                  </div>
                  <button
                    type="button"
                    data-testid="toggle-potato-mode"
                    onClick={() =>
                      onUpdateSettings({
                        ...settings,
                        performance: {
                          ...settings.performance,
                          potatoMode: !settings.performance.potatoMode,
                        },
                      })
                    }
                    className={`px-3 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer shrink-0 whitespace-nowrap transition-colors ${
                      settings.performance.potatoMode
                        ? 'bg-amber-400 text-slate-950 border-amber-300'
                        : 'bg-zinc-900 text-zinc-400 border-zinc-700'
                    }`}
                  >
                    {settings.performance.potatoMode ? 'ON' : 'OFF'}
                  </button>
                </div>
              </div>

              {/* Dynamic Quality Scaling */}
              <div className="p-2.5 rounded-lg bg-zinc-950 border border-zinc-800 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-zinc-200 flex items-center gap-1.5">
                    <Cpu className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Dynamic Quality Scaling</span>
                  </span>
                  <span className="text-[10px] text-zinc-400">
                    {settings.performance.preset === 'ultra' ||
                    settings.performance.preset === 'super_optimized'
                      ? 'Locked by active preset'
                      : 'Adaptive DPR & particle budget'}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {DYNAMIC_QUALITY_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      data-testid={`dynamic-quality-${opt.id}`}
                      onClick={() =>
                        onUpdateSettings({
                          ...settings,
                          performance: { ...settings.performance, dynamicQualityMode: opt.id },
                        })
                      }
                      className={`p-2 rounded border text-left cursor-pointer ${
                        settings.performance.dynamicQualityMode === opt.id
                          ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200 font-semibold'
                          : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:border-zinc-700'
                      }`}
                    >
                      <div className="text-[11px] truncate">{opt.label}</div>
                      <div className="text-[10px] text-zinc-400 truncate">{opt.hint}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Space Graphics Quality & Reduce Visual Effects */}
              <div className="p-2.5 rounded-lg bg-zinc-950 border border-zinc-800 space-y-2.5">
                <div>
                  <div className="font-semibold text-zinc-200 mb-1.5">
                    Space Graphics Quality (Light Speed &amp; Cosmic Map)
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['low', 'medium', 'high'] as const).map((sq) => (
                      <button
                        key={sq}
                        type="button"
                        data-testid={`space-quality-${sq}`}
                        onClick={() =>
                          onUpdateSettings({
                            ...settings,
                            performance: { ...settings.performance, spaceGraphicsQuality: sq },
                          })
                        }
                        className={`py-1.5 rounded border capitalize font-semibold cursor-pointer ${
                          settings.performance.spaceGraphicsQuality === sq
                            ? 'bg-cyan-500 text-zinc-950 border-cyan-300 font-bold'
                            : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:border-zinc-700'
                        }`}
                      >
                        {sq}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-zinc-800/80">
                  <div>
                    <div className="text-zinc-200 font-medium">Reduce Visual Effects</div>
                    <div className="text-[10px] text-zinc-400">
                      Giảm hạt tốc độ cao, tia tunnel và độ sáng hiệu ứng Light Speed để chạy mượt hơn
                    </div>
                  </div>
                  <button
                    type="button"
                    data-testid="toggle-reduce-visual-effects"
                    onClick={() =>
                      onUpdateSettings({
                        ...settings,
                        performance: {
                          ...settings.performance,
                          reduceVisualEffects: !settings.performance.reduceVisualEffects,
                        },
                      })
                    }
                    className={`px-3.5 py-1.5 rounded border font-bold shrink-0 cursor-pointer ${
                      settings.performance.reduceVisualEffects
                        ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                        : 'bg-zinc-900 border-zinc-700 text-zinc-300'
                    }`}
                  >
                    {settings.performance.reduceVisualEffects ? 'ON' : 'OFF'}
                  </button>
                </div>
              </div>

              {/* Peak Graphics & Shader Pipeline (6 extra controls + Motion Blur) */}
              <div className="p-3 rounded-lg bg-zinc-950 border border-cyan-500/30 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-cyan-200 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
                    <span>Render, Shader &amp; Post-FX (Peak Graphics)</span>
                  </span>
                  <span className="text-[10px] font-mono text-zinc-400">v2.4.8 Beta</span>
                </div>

                {/* 1. Shader Color Preset */}
                <div>
                  <label className="block text-zinc-300 mb-1">Shader Preset (Bộ lọc màu)</label>
                  <div className="grid grid-cols-5 gap-1">
                    {(
                      [
                        { id: 'natural', label: 'Natural' },
                        { id: 'cinematic', label: 'Cinema' },
                        { id: 'vivid', label: 'Vivid' },
                        { id: 'cyberpunk', label: 'Cyber' },
                        { id: 'noir', label: 'Noir' },
                      ] as const
                    ).map((sp) => (
                      <button
                        key={sp.id}
                        type="button"
                        data-testid={`shader-preset-${sp.id}`}
                        onClick={() =>
                          onUpdateSettings({
                            ...settings,
                            performance: {
                              ...settings.performance,
                              preset: 'custom',
                              shaderPreset: sp.id,
                            },
                          })
                        }
                        className={`py-1.5 rounded border text-[10px] font-semibold cursor-pointer ${
                          (settings.performance.shaderPreset ?? 'cinematic') === sp.id
                            ? 'bg-cyan-500 text-zinc-950 border-cyan-300 font-bold'
                            : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:border-zinc-600'
                        }`}
                      >
                        {sp.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 2. Bloom Intensity */}
                <div>
                  <label className="flex justify-between text-zinc-300 mb-1">
                    <span>Bloom Intensity (Phát sáng HDR)</span>
                    <span className="font-mono-tabular text-amber-300">
                      {Math.round((settings.performance.bloomIntensity ?? 0.45) * 100)}%
                    </span>
                  </label>
                  <input
                    type="range"
                    data-testid="bloom-intensity-slider"
                    min={0}
                    max={1.5}
                    step={0.05}
                    value={settings.performance.bloomIntensity ?? 0.45}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...settings,
                        performance: {
                          ...settings.performance,
                          preset: 'custom',
                          bloomIntensity: Number(e.target.value),
                        },
                      })
                    }
                    className="w-full accent-amber-400"
                  />
                </div>

                {/* 3. Sharpening */}
                <div>
                  <label className="flex justify-between text-zinc-300 mb-1">
                    <span>Image Sharpening (Độ sắc nét cạnh)</span>
                    <span className="font-mono-tabular text-cyan-300">
                      {Math.round((settings.performance.sharpeningLevel ?? 0.35) * 100)}%
                    </span>
                  </label>
                  <input
                    type="range"
                    data-testid="sharpening-level-slider"
                    min={0}
                    max={1.0}
                    step={0.05}
                    value={settings.performance.sharpeningLevel ?? 0.35}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...settings,
                        performance: {
                          ...settings.performance,
                          preset: 'custom',
                          sharpeningLevel: Number(e.target.value),
                        },
                      })
                    }
                    className="w-full accent-cyan-400"
                  />
                </div>

                {/* 4. Anisotropic Filtering */}
                <div>
                  <label className="block text-zinc-300 mb-1">Anisotropic Filtering (Độ nét mặt đường)</label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {(['off', '4x', '8x', '16x'] as const).map((af) => (
                      <button
                        key={af}
                        type="button"
                        data-testid={`aniso-${af}`}
                        onClick={() =>
                          onUpdateSettings({
                            ...settings,
                            performance: {
                              ...settings.performance,
                              preset: 'custom',
                              anisotropicFiltering: af,
                            },
                          })
                        }
                        className={`py-1.5 rounded border text-[10.5px] font-mono font-bold uppercase cursor-pointer ${
                          (settings.performance.anisotropicFiltering ?? '8x') === af
                            ? 'bg-amber-500 text-zinc-950 border-amber-400'
                            : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:border-zinc-600'
                        }`}
                      >
                        {af}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 5. Anti-Aliasing Mode */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="block text-zinc-300 mb-1">Anti-Aliasing (Khử răng cưa)</label>
                    <div className="grid grid-cols-3 gap-1">
                      {(['off', 'fxaa', 'smooth'] as const).map((aa) => (
                        <button
                          key={aa}
                          type="button"
                          data-testid={`aa-${aa}`}
                          onClick={() =>
                            onUpdateSettings({
                              ...settings,
                              performance: {
                                ...settings.performance,
                                preset: 'custom',
                                antiAliasingMode: aa,
                              },
                            })
                          }
                          className={`py-1.5 rounded border text-[10px] font-mono font-bold uppercase cursor-pointer ${
                            (settings.performance.antiAliasingMode ?? 'fxaa') === aa
                              ? 'bg-cyan-500 text-zinc-950 border-cyan-400'
                              : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:border-zinc-600'
                          }`}
                        >
                          {aa === 'off' ? 'OFF' : aa === 'fxaa' ? 'FXAA' : 'SMOOTH'}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* 6. Road Reflections */}
                  <div>
                    <label className="block text-zinc-300 mb-1">Road Reflections (Phản xạ mặt đường)</label>
                    <div className="grid grid-cols-3 gap-1">
                      {(['off', 'low', 'high'] as const).map((rr) => (
                        <button
                          key={rr}
                          type="button"
                          data-testid={`road-refl-${rr}`}
                          onClick={() =>
                            onUpdateSettings({
                              ...settings,
                              performance: {
                                ...settings.performance,
                                preset: 'custom',
                                roadReflections: rr,
                              },
                            })
                          }
                          className={`py-1.5 rounded border text-[10px] font-mono font-bold uppercase cursor-pointer ${
                            (settings.performance.roadReflections ?? 'low') === rr
                              ? 'bg-amber-500 text-zinc-950 border-amber-400'
                              : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:border-zinc-600'
                          }`}
                        >
                          {rr}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* 7. Sky Detail & 8. Ambient Occlusion */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="block text-zinc-300 mb-1">Sky &amp; Atmosphere (Chi tiết bầu trời)</label>
                    <div className="grid grid-cols-3 gap-1">
                      {(['standard', 'cinematic', 'ultra'] as const).map((sd) => (
                        <button
                          key={sd}
                          type="button"
                          data-testid={`sky-detail-${sd}`}
                          onClick={() =>
                            onUpdateSettings({
                              ...settings,
                              performance: {
                                ...settings.performance,
                                preset: 'custom',
                                skyDetail: sd,
                              },
                            })
                          }
                          className={`py-1.5 rounded border text-[10px] font-mono font-bold uppercase cursor-pointer ${
                            (settings.performance.skyDetail ?? 'cinematic') === sd
                              ? 'bg-violet-500 text-white border-violet-400'
                              : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:border-zinc-600'
                          }`}
                        >
                          {sd === 'standard' ? 'STD' : sd === 'cinematic' ? 'CINE' : 'ULTRA'}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-col justify-end">
                    <button
                      type="button"
                      data-testid="toggle-ambient-occlusion"
                      onClick={() =>
                        onUpdateSettings({
                          ...settings,
                          performance: {
                            ...settings.performance,
                            preset: 'custom',
                            ambientOcclusion: !(settings.performance.ambientOcclusion !== false),
                          },
                        })
                      }
                      className={`py-1.5 px-3 rounded border text-left flex items-center justify-between cursor-pointer ${
                        settings.performance.ambientOcclusion !== false
                          ? 'bg-emerald-500/20 border-emerald-400 text-emerald-100'
                          : 'bg-zinc-900 border-zinc-800 text-zinc-400'
                      }`}
                    >
                      <span className="text-[10.5px] font-bold">Ambient Occlusion (SSAO)</span>
                      <span className="text-[10px] font-mono font-bold">
                        {settings.performance.ambientOcclusion !== false ? 'BẬT' : 'TẮT'}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Motion Blur, Sun God Rays & Chromatic Aberration */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 pt-1">
                  <button
                    type="button"
                    data-testid="toggle-motion-blur"
                    onClick={() =>
                      onUpdateSettings({
                        ...settings,
                        performance: {
                          ...settings.performance,
                          preset: 'custom',
                          motionBlur: !settings.performance.motionBlur,
                        },
                      })
                    }
                    className={`p-2 rounded border text-left cursor-pointer ${
                      settings.performance.motionBlur
                        ? 'bg-amber-500/20 border-amber-400 text-amber-100'
                        : 'bg-zinc-900 border-zinc-800 text-zinc-400'
                    }`}
                  >
                    <div className="text-[10.5px] font-bold">Motion Blur</div>
                    <div className="text-[9.5px] opacity-80">
                      {settings.performance.motionBlur ? 'BẬT' : 'TẮT'}
                    </div>
                  </button>

                  <button
                    type="button"
                    data-testid="toggle-volumetric-rays"
                    onClick={() =>
                      onUpdateSettings({
                        ...settings,
                        performance: {
                          ...settings.performance,
                          preset: 'custom',
                          volumetricRays: !(settings.performance.volumetricRays !== false),
                        },
                      })
                    }
                    className={`p-2 rounded border text-left cursor-pointer ${
                      settings.performance.volumetricRays !== false
                        ? 'bg-cyan-500/20 border-cyan-400 text-cyan-100'
                        : 'bg-zinc-900 border-zinc-800 text-zinc-400'
                    }`}
                  >
                    <div className="text-[10.5px] font-bold">Sun God Rays</div>
                    <div className="text-[9.5px] opacity-80">
                      {settings.performance.volumetricRays !== false ? 'BẬT' : 'TẮT'}
                    </div>
                  </button>

                  <button
                    type="button"
                    data-testid="toggle-chromatic-aberration"
                    onClick={() =>
                      onUpdateSettings({
                        ...settings,
                        performance: {
                          ...settings.performance,
                          preset: 'custom',
                          chromaticAberration: !settings.performance.chromaticAberration,
                        },
                      })
                    }
                    className={`p-2 rounded border text-left cursor-pointer ${
                      settings.performance.chromaticAberration
                        ? 'bg-fuchsia-500/20 border-fuchsia-400 text-fuchsia-100'
                        : 'bg-zinc-900 border-zinc-800 text-zinc-400'
                    }`}
                  >
                    <div className="text-[10.5px] font-bold">Chromatic FX</div>
                    <div className="text-[9.5px] opacity-80">
                      {settings.performance.chromaticAberration ? 'BẬT' : 'TẮT'}
                    </div>
                  </button>
                </div>

                {/* v2.4.8 Beta — 5 New Advanced Graphics Features */}
                <div className="pt-3 mt-2 border-t border-cyan-500/20 space-y-3" data-testid="advanced-graphics-v248">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                      Advanced Graphics (v2.4.8 Beta)
                    </span>
                    <span className="text-[9.5px] font-mono text-cyan-300/80">
                      Motion Blur +30%
                    </span>
                  </div>

                  {/* 1. Dynamic Shadow Quality */}
                  <div>
                    <label className="block text-zinc-300 mb-1 text-[11px]">
                      1. Dynamic Shadow Quality (Đổ bóng thời gian thực)
                    </label>
                    <div className="grid grid-cols-5 gap-1">
                      {(['off', 'low', 'medium', 'high', 'ultra'] as const).map((tier) => (
                        <button
                          key={tier}
                          type="button"
                          data-testid={`dyn-shadow-${tier}`}
                          onClick={() =>
                            onUpdateSettings({
                              ...settings,
                              performance: {
                                ...settings.performance,
                                preset: 'custom',
                                dynamicShadowQuality: tier,
                                shadowQuality: tier === 'ultra' ? 'high' : tier,
                              },
                            })
                          }
                          className={`py-1.5 rounded border text-[9.5px] font-mono font-bold uppercase cursor-pointer ${
                            (settings.performance.dynamicShadowQuality ?? 'off') === tier
                              ? 'bg-amber-500 text-zinc-950 border-amber-400'
                              : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:border-zinc-600'
                          }`}
                        >
                          {tier}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* 2. Screen Space Reflections (SSR) */}
                  <div>
                    <label className="block text-zinc-300 mb-1 text-[11px]">
                      2. Screen Space Reflections — SSR (Phản xạ thời gian thực)
                    </label>
                    <div className="grid grid-cols-5 gap-1">
                      {(['off', 'low', 'medium', 'high', 'ultra'] as const).map((tier) => (
                        <button
                          key={tier}
                          type="button"
                          data-testid={`ssr-quality-${tier}`}
                          onClick={() =>
                            onUpdateSettings({
                              ...settings,
                              performance: {
                                ...settings.performance,
                                preset: 'custom',
                                ssrQuality: tier,
                              },
                            })
                          }
                          className={`py-1.5 rounded border text-[9.5px] font-mono font-bold uppercase cursor-pointer ${
                            (settings.performance.ssrQuality ?? 'medium') === tier
                              ? 'bg-cyan-500 text-zinc-950 border-cyan-400'
                              : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:border-zinc-600'
                          }`}
                        >
                          {tier}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* 3. Volumetric Lighting & Fog */}
                  <div className="space-y-1.5">
                    <label className="block text-zinc-300 text-[11px]">
                      3. Volumetric Lighting &amp; Fog (Ánh sáng khối &amp; Sương mù)
                    </label>
                    <div className="grid grid-cols-5 gap-1">
                      {(['off', 'low', 'medium', 'high', 'ultra'] as const).map((tier) => (
                        <button
                          key={tier}
                          type="button"
                          data-testid={`volumetric-quality-${tier}`}
                          onClick={() =>
                            onUpdateSettings({
                              ...settings,
                              performance: {
                                ...settings.performance,
                                preset: 'custom',
                                volumetricLightingQuality: tier,
                              },
                            })
                          }
                          className={`py-1.5 rounded border text-[9.5px] font-mono font-bold uppercase cursor-pointer ${
                            (settings.performance.volumetricLightingQuality ?? 'medium') === tier
                              ? 'bg-sky-500 text-zinc-950 border-sky-400'
                              : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:border-zinc-600'
                          }`}
                        >
                          {tier}
                        </button>
                      ))}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-0.5">
                      <label className="flex flex-col gap-1 text-[10px] text-zinc-400">
                        <span className="flex justify-between font-mono">
                          <span>Fog Density</span>
                          <span className="text-cyan-300">{Math.round((settings.performance.fogDensity ?? 0.35) * 100)}%</span>
                        </span>
                        <input
                          type="range"
                          data-testid="slider-fog-density"
                          min={0}
                          max={1}
                          step={0.05}
                          value={settings.performance.fogDensity ?? 0.35}
                          onChange={(e) =>
                            onUpdateSettings({
                              ...settings,
                              performance: {
                                ...settings.performance,
                                preset: 'custom',
                                fogDensity: Number(e.target.value),
                              },
                            })
                          }
                          className="accent-cyan-400"
                        />
                      </label>
                      <label className="flex flex-col gap-1 text-[10px] text-zinc-400">
                        <span className="flex justify-between font-mono">
                          <span>Light Intensity</span>
                          <span className="text-amber-300">{Math.round((settings.performance.volumetricIntensity ?? 0.75) * 100)}%</span>
                        </span>
                        <input
                          type="range"
                          data-testid="slider-volumetric-intensity"
                          min={0}
                          max={1.5}
                          step={0.05}
                          value={settings.performance.volumetricIntensity ?? 0.75}
                          onChange={(e) =>
                            onUpdateSettings({
                              ...settings,
                              performance: {
                                ...settings.performance,
                                preset: 'custom',
                                volumetricIntensity: Number(e.target.value),
                              },
                            })
                          }
                          className="accent-amber-400"
                        />
                      </label>
                    </div>
                  </div>

                  {/* 4. Advanced Texture Quality */}
                  <div>
                    <label className="block text-zinc-300 mb-1 text-[11px]">
                      4. Advanced Texture Quality (Độ sắc nét bề mặt)
                    </label>
                    <div className="grid grid-cols-4 gap-1">
                      {(['low', 'medium', 'high', 'ultra'] as const).map((tier) => (
                        <button
                          key={tier}
                          type="button"
                          data-testid={`texture-quality-${tier}`}
                          onClick={() =>
                            onUpdateSettings({
                              ...settings,
                              performance: {
                                ...settings.performance,
                                preset: 'custom',
                                textureQuality: tier,
                              },
                            })
                          }
                          className={`py-1.5 rounded border text-[9.5px] font-mono font-bold uppercase cursor-pointer ${
                            (settings.performance.textureQuality ?? 'high') === tier
                              ? 'bg-emerald-500 text-zinc-950 border-emerald-400'
                              : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:border-zinc-600'
                          }`}
                        >
                          {tier}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* 5. Level of Detail (LOD) & Render Distance */}
                  <div>
                    <label className="block text-zinc-300 mb-1 text-[11px]">
                      5. Level of Detail (LOD) &amp; Render Distance
                    </label>
                    <div className="grid grid-cols-5 gap-1">
                      {(
                        [
                          { id: 'very_low', label: 'V.LOW' },
                          { id: 'low', label: 'LOW' },
                          { id: 'medium', label: 'MED' },
                          { id: 'high', label: 'HIGH' },
                          { id: 'ultra', label: 'ULTRA' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          data-testid={`lod-quality-${opt.id}`}
                          onClick={() =>
                            onUpdateSettings({
                              ...settings,
                              performance: {
                                ...settings.performance,
                                preset: 'custom',
                                lodRenderQuality: opt.id,
                              },
                            })
                          }
                          className={`py-1.5 rounded border text-[9.5px] font-mono font-bold uppercase cursor-pointer ${
                            (settings.performance.lodRenderQuality ?? 'medium') === opt.id
                              ? 'bg-violet-500 text-white border-violet-400'
                              : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:border-zinc-600'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

            </>
          )}

          {tab === 'audio' && (
            <div className="space-y-3.5">
              {/* Speedster OST Playback */}
              <div className="p-3 rounded-lg bg-zinc-950 border border-zinc-800 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-zinc-200 flex items-center gap-1.5">
                    <Music className="w-3.5 h-3.5 text-sky-400" />
                    <span>Speedster OST</span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={onToggleMusicPlaying}
                      className="px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-100 flex items-center gap-1 cursor-pointer"
                    >
                      {settings.audio.musicPlaying ? (
                        <>
                          <Pause className="w-3 h-3" />
                          <span>Pause</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-3 h-3" />
                          <span>Play</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-1.5">
                  {MUSIC_TRACKS.map((tr) => {
                    const active = settings.audio.musicStyle === tr.id;
                    return (
                      <button
                        key={tr.id}
                        type="button"
                        data-testid={`music-track-${tr.id}`}
                        aria-pressed={active}
                        onClick={() => onSelectMusicStyle(tr.id)}
                        className={`p-2.5 rounded border text-left cursor-pointer flex items-center justify-between transition-colors ${
                          active
                            ? 'bg-sky-500/20 border-sky-400 text-sky-100 font-semibold'
                            : 'bg-zinc-900 border-zinc-800 hover:border-zinc-700 text-zinc-300 font-medium'
                        }`}
                      >
                        <span className="truncate text-[11px] flex items-center gap-2">
                          <span>{tr.name}</span>
                          {active && (
                            <span className="px-1.5 py-0.5 rounded bg-sky-400/25 text-sky-200 text-[9px] font-bold uppercase tracking-wider">
                              ACTIVE
                            </span>
                          )}
                        </span>
                        <span
                          className={`text-[10px] font-mono-tabular ${
                            active ? 'text-sky-300' : 'text-zinc-400'
                          }`}
                        >
                          OST Loop · {tr.bpm} BPM
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {(
                [
                  ['masterVolume', 'Master Volume'],
                  ['musicVolume', 'Music Volume'],
                  ['engineVolume', 'Engine & Exhaust Volume'],
                  ['effectsVolume', 'Effects, Tire Screech & Sonic Boom'],
                  ['uiVolume', 'UI Click & Notification Volume'],
                  ['environmentVolume', 'Wind & Environment Volume'],
                ] as const
              ).map(([key, label]) => (
                <div key={key}>
                  <label className="flex justify-between text-zinc-300 mb-1">
                    <span>{label}</span>
                    <span className="font-mono-tabular">
                      {Math.round((settings.audio[key] ?? 0.7) * 100)}%
                    </span>
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={settings.audio[key] ?? 0.7}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...settings,
                        audio: { ...settings.audio, [key]: Number(e.target.value) },
                      })
                    }
                    className="w-full accent-amber-500"
                  />
                </div>
              ))}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-zinc-800">
                <div className="flex items-center justify-between p-2.5 rounded-lg bg-zinc-950 border border-zinc-800">
                  <span className="text-zinc-200 font-medium">Sound Effects (SFX)</span>
                  <button
                    type="button"
                    data-testid="toggle-sound-effects"
                    onClick={() =>
                      onUpdateSettings({
                        ...settings,
                        audio: {
                          ...settings.audio,
                          soundEffectsEnabled: !settings.audio.soundEffectsEnabled,
                        },
                      })
                    }
                    className={`px-3 py-1 rounded border font-bold cursor-pointer ${
                      settings.audio.soundEffectsEnabled
                        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                        : 'bg-zinc-900 border-zinc-700 text-zinc-400'
                    }`}
                  >
                    {settings.audio.soundEffectsEnabled ? 'ON' : 'OFF'}
                  </button>
                </div>

                <div className="flex items-center justify-between p-2.5 rounded-lg bg-zinc-950 border border-zinc-800">
                  <span className="text-zinc-200 font-medium">Background Music</span>
                  <button
                    type="button"
                    data-testid="toggle-background-music"
                    onClick={() =>
                      onUpdateSettings({
                        ...settings,
                        audio: {
                          ...settings.audio,
                          backgroundMusicEnabled: !settings.audio.backgroundMusicEnabled,
                        },
                      })
                    }
                    className={`px-3 py-1 rounded border font-bold cursor-pointer ${
                      settings.audio.backgroundMusicEnabled
                        ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                        : 'bg-zinc-900 border-zinc-700 text-zinc-400'
                    }`}
                  >
                    {settings.audio.backgroundMusicEnabled ? 'ON' : 'OFF'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {tab === 'controls' && (() => {
            const hudLayout = { ...DEFAULT_HUD_LAYOUT, ...(settings.controls.hudLayout ?? {}) };
            const updateHudLayout = (patch: Partial<HudLayoutConfig>) => {
              onUpdateSettings({
                ...settings,
                controls: {
                  ...settings.controls,
                  hudLayout: { ...hudLayout, ...patch },
                },
              });
            };
            const applyHudPreset = (preset: HudLayoutPreset) => {
              if (preset === 'standard') {
                updateHudLayout({ ...DEFAULT_HUD_LAYOUT, preset: 'standard' });
              } else if (preset === 'compact') {
                updateHudLayout({
                  preset: 'compact',
                  scale: 0.85,
                  speedoScale: 0.85,
                  joystickSize: 0.9,
                  buttonOffsetY: 12,
                  steeringOffsetX: 0,
                  pedalsOffsetX: 0,
                });
              } else if (preset === 'wide') {
                updateHudLayout({
                  preset: 'wide',
                  scale: 1.15,
                  speedoScale: 1.1,
                  joystickSize: 1.15,
                  buttonOffsetY: -12,
                  steeringOffsetX: 0,
                  pedalsOffsetX: 0,
                });
              } else {
                updateHudLayout({ preset: 'custom' });
              }
            };
            return (
              <div className="space-y-3.5">
                {/* Chỉnh sửa UI & Joystick Customizer */}
                <div
                  data-testid="hud-layout-section"
                  className="p-3 rounded-lg bg-zinc-950 border border-zinc-800 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="font-bold text-zinc-100">Chỉnh sửa UI &amp; Joystick</div>
                      <div className="text-[10px] text-zinc-400">
                        Chọn kiểu lái (Nút / Vô-lăng / Joystick), đổi tay, chỉnh vị trí &amp; kích thước
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {onOpenHudEditor && (
                        <button
                          type="button"
                          data-testid="open-hud-editor-btn"
                          onClick={onOpenHudEditor}
                          className="px-2.5 py-1 rounded bg-amber-500 hover:bg-amber-400 text-zinc-950 text-[11px] font-black cursor-pointer"
                        >
                          Customize UI
                        </button>
                      )}
                      <button
                        type="button"
                        data-testid="hud-layout-reset-btn"
                        onClick={() =>
                          onUpdateSettings({
                            ...settings,
                            controls: {
                              ...settings.controls,
                              buttonSize: 1.0,
                              buttonOpacity: 0.88,
                              hudLayout: { ...DEFAULT_HUD_LAYOUT },
                            },
                          })
                        }
                        className="px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-200 text-[11px] font-semibold cursor-pointer"
                      >
                        Đặt lại
                      </button>
                    </div>
                  </div>

                  {/* Live Schematic Preview */}
                  <div
                    aria-label="Live HUD Layout Preview"
                    className="relative h-24 rounded-lg bg-zinc-900/90 border border-zinc-700/80 overflow-hidden select-none"
                  >
                    <div
                      className={`absolute top-2 w-8 h-8 rounded border border-zinc-600 bg-zinc-950/90 flex items-center justify-center text-[8px] font-bold text-amber-300 ${
                        hudLayout.minimapCorner === 'top-right' ? 'right-2' : 'left-2'
                      }`}
                    >
                      MAP
                    </div>
                    <div
                      className="absolute top-2 left-1/2 -translate-x-1/2 text-[9px] text-zinc-500 font-semibold uppercase tracking-wider"
                    >
                      Xem trước trực quan
                    </div>
                    <div
                      className={`absolute bottom-2 inset-x-2 flex items-end justify-between ${
                        hudLayout.swapSides ? 'flex-row-reverse' : ''
                      }`}
                    >
                      {/* Steering Preview */}
                      <div
                        className="flex items-center gap-1 transition-transform origin-bottom"
                        style={{
                          transform: `translate(${hudLayout.steeringOffsetX * 0.25}px, ${hudLayout.buttonOffsetY * 0.2}px) scale(${Math.min(1.2, Math.max(0.7, hudLayout.joystickSize * 0.9))})`,
                          opacity: settings.controls.buttonOpacity,
                        }}
                      >
                        {hudLayout.joystickStyle === 'joystick' ? (
                          <div className="w-9 h-9 rounded-full border-2 border-cyan-400/80 bg-zinc-950 flex items-center justify-center">
                            <div className="w-4 h-4 rounded-full bg-cyan-400/90" />
                          </div>
                        ) : hudLayout.joystickStyle === 'wheel' ? (
                          <div className="w-9 h-9 rounded-full border-4 border-amber-400/85 bg-zinc-950 flex items-center justify-center">
                            <div className="w-full h-1 bg-amber-400/80" />
                          </div>
                        ) : (
                          <>
                            <div className="w-6 h-6 rounded bg-zinc-950 border border-zinc-500 text-[8px] text-zinc-200 flex items-center justify-center font-bold">
                              ◀
                            </div>
                            <div className="w-6 h-6 rounded bg-zinc-950 border border-zinc-500 text-[8px] text-zinc-200 flex items-center justify-center font-bold">
                              ▶
                            </div>
                          </>
                        )}
                      </div>

                      {/* Speedo Preview */}
                      <div
                        className="px-2 py-1 rounded bg-zinc-950 border border-amber-400/60 text-[9px] font-mono-tabular font-bold text-white transition-transform origin-bottom"
                        style={{ transform: `scale(${hudLayout.speedoScale * 0.85})` }}
                      >
                        320 KM/H
                      </div>

                      {/* Pedals Preview */}
                      <div
                        className="flex items-end gap-1 transition-transform origin-bottom"
                        style={{
                          transform: `translate(${hudLayout.pedalsOffsetX * 0.25}px, ${hudLayout.buttonOffsetY * 0.2}px) scale(${Math.min(1.15, Math.max(0.7, settings.controls.buttonSize * hudLayout.scale * 0.85))})`,
                          opacity: settings.controls.buttonOpacity,
                        }}
                      >
                        <div className="w-5 h-5 rounded bg-red-950 border border-red-400/80 text-[7px] text-red-200 flex items-center justify-center font-bold">
                          B
                        </div>
                        <div className="w-6 h-8 rounded bg-emerald-950 border border-emerald-400/85 text-[7px] text-emerald-200 flex items-center justify-center font-bold">
                          GAS
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Steering Style Selector */}
                  <div>
                    <div className="text-[11px] font-semibold text-zinc-300 mb-1.5">
                      Kiểu điều khiển lái (Steering / Joystick)
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'buttons', label: 'Nút bấm' },
                          { id: 'joystick', label: 'Joystick' },
                          { id: 'wheel', label: 'Vô-lăng' },
                        ] as const
                      ).map((st) => (
                        <button
                          key={st.id}
                          type="button"
                          data-testid={`steering-style-${st.id}`}
                          onClick={() => updateHudLayout({ preset: 'custom', joystickStyle: st.id })}
                          className={`py-1.5 px-2 rounded border text-[11px] font-semibold cursor-pointer ${
                            hudLayout.joystickStyle === st.id
                              ? 'bg-cyan-500 text-zinc-950 border-cyan-400'
                              : 'bg-zinc-900 text-zinc-300 border-zinc-800 hover:border-zinc-600'
                          }`}
                        >
                          {st.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Presets */}
                  <div className="grid grid-cols-4 gap-1.5">
                    {(
                      [
                        { id: 'standard', label: 'Tiêu chuẩn' },
                        { id: 'compact', label: 'Gọn nhẹ' },
                        { id: 'wide', label: 'Rộng' },
                        { id: 'custom', label: 'Tùy chỉnh' },
                      ] as const
                    ).map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        data-testid={`hud-preset-${p.id}`}
                        onClick={() => applyHudPreset(p.id)}
                        className={`py-1.5 px-2 rounded border text-[11px] font-semibold cursor-pointer ${
                          hudLayout.preset === p.id
                            ? 'bg-amber-500 text-zinc-950 border-amber-400'
                            : 'bg-zinc-900 text-zinc-300 border-zinc-800 hover:border-zinc-600'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>

                  {/* Sliders Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="flex justify-between text-zinc-300 mb-1">
                        <span>Kích thước Joystick / Vô-lăng</span>
                        <span className="font-mono-tabular">
                          {Math.round(hudLayout.joystickSize * 100)}%
                        </span>
                      </label>
                      <input
                        type="range"
                        data-testid="hud-joystick-size-slider"
                        min={0.75}
                        max={1.45}
                        step={0.05}
                        value={hudLayout.joystickSize}
                        onChange={(e) =>
                          updateHudLayout({ preset: 'custom', joystickSize: Number(e.target.value) })
                        }
                        className="w-full accent-cyan-400"
                      />
                    </div>

                    <div>
                      <label className="flex justify-between text-zinc-300 mb-1">
                        <span>Tỉ lệ nút HUD</span>
                        <span className="font-mono-tabular">{Math.round(hudLayout.scale * 100)}%</span>
                      </label>
                      <input
                        type="range"
                        data-testid="hud-scale-slider"
                        min={0.75}
                        max={1.25}
                        step={0.05}
                        value={hudLayout.scale}
                        onChange={(e) =>
                          updateHudLayout({ preset: 'custom', scale: Number(e.target.value) })
                        }
                        className="w-full accent-amber-500"
                      />
                    </div>

                    <div>
                      <label className="flex justify-between text-zinc-300 mb-1">
                        <span>Tỉ lệ đồng hồ tốc độ</span>
                        <span className="font-mono-tabular">
                          {Math.round(hudLayout.speedoScale * 100)}%
                        </span>
                      </label>
                      <input
                        type="range"
                        data-testid="hud-speedo-scale-slider"
                        min={0.8}
                        max={1.25}
                        step={0.05}
                        value={hudLayout.speedoScale}
                        onChange={(e) =>
                          updateHudLayout({ preset: 'custom', speedoScale: Number(e.target.value) })
                        }
                        className="w-full accent-amber-500"
                      />
                    </div>

                    <div>
                      <label className="flex justify-between text-zinc-300 mb-1">
                        <span>Độ cao cụm nút (Y)</span>
                        <span className="font-mono-tabular">
                          {hudLayout.buttonOffsetY > 0
                            ? `+${hudLayout.buttonOffsetY}px`
                            : `${hudLayout.buttonOffsetY}px`}
                        </span>
                      </label>
                      <input
                        type="range"
                        data-testid="hud-offset-y-slider"
                        min={-40}
                        max={40}
                        step={4}
                        value={hudLayout.buttonOffsetY}
                        onChange={(e) =>
                          updateHudLayout({
                            preset: 'custom',
                            buttonOffsetY: Number(e.target.value),
                          })
                        }
                        className="w-full accent-amber-500"
                      />
                    </div>

                    <div>
                      <label className="flex justify-between text-zinc-300 mb-1">
                        <span>Dịch ngang cụm lái (X)</span>
                        <span className="font-mono-tabular">
                          {hudLayout.steeringOffsetX > 0
                            ? `+${hudLayout.steeringOffsetX}px`
                            : `${hudLayout.steeringOffsetX}px`}
                        </span>
                      </label>
                      <input
                        type="range"
                        data-testid="hud-steering-offset-x-slider"
                        min={-60}
                        max={60}
                        step={4}
                        value={hudLayout.steeringOffsetX}
                        onChange={(e) =>
                          updateHudLayout({
                            preset: 'custom',
                            steeringOffsetX: Number(e.target.value),
                          })
                        }
                        className="w-full accent-cyan-400"
                      />
                    </div>

                    <div>
                      <label className="flex justify-between text-zinc-300 mb-1">
                        <span>Dịch ngang chân ga/phanh (X)</span>
                        <span className="font-mono-tabular">
                          {hudLayout.pedalsOffsetX > 0
                            ? `+${hudLayout.pedalsOffsetX}px`
                            : `${hudLayout.pedalsOffsetX}px`}
                        </span>
                      </label>
                      <input
                        type="range"
                        data-testid="hud-pedals-offset-x-slider"
                        min={-60}
                        max={60}
                        step={4}
                        value={hudLayout.pedalsOffsetX}
                        onChange={(e) =>
                          updateHudLayout({
                            preset: 'custom',
                            pedalsOffsetX: Number(e.target.value),
                          })
                        }
                        className="w-full accent-emerald-400"
                      />
                    </div>

                    <div>
                      <div className="text-zinc-300 mb-1">Góc đặt Minimap &amp; Timer</div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          data-testid="hud-minimap-left"
                          onClick={() => updateHudLayout({ minimapCorner: 'top-left' })}
                          className={`py-1.5 rounded border text-[11px] font-semibold cursor-pointer ${
                            hudLayout.minimapCorner === 'top-left'
                              ? 'bg-amber-500 text-zinc-950 border-amber-400'
                              : 'bg-zinc-900 text-zinc-300 border-zinc-800'
                          }`}
                        >
                          Trên Trái
                        </button>
                        <button
                          type="button"
                          data-testid="hud-minimap-right"
                          onClick={() => updateHudLayout({ minimapCorner: 'top-right' })}
                          className={`py-1.5 rounded border text-[11px] font-semibold cursor-pointer ${
                            hudLayout.minimapCorner === 'top-right'
                              ? 'bg-amber-500 text-zinc-950 border-amber-400'
                              : 'bg-zinc-900 text-zinc-300 border-zinc-800'
                          }`}
                        >
                          Trên Phải
                        </button>
                      </div>
                    </div>

                    <div>
                      <div className="text-zinc-300 mb-1">Đổi bên tay lái / Ga</div>
                      <button
                        type="button"
                        data-testid="hud-swap-sides-btn"
                        onClick={() =>
                          updateHudLayout({ preset: 'custom', swapSides: !hudLayout.swapSides })
                        }
                        className={`w-full py-1.5 px-2 rounded border text-[11px] font-semibold cursor-pointer ${
                          hudLayout.swapSides
                            ? 'bg-emerald-500 text-zinc-950 border-emerald-400'
                            : 'bg-zinc-900 text-zinc-300 border-zinc-800 hover:border-zinc-600'
                        }`}
                      >
                        {hudLayout.swapSides ? 'Đã đảo bên (Tay trái ga)' : 'Mặc định (Tay phải ga)'}
                      </button>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="flex justify-between text-zinc-300 mb-1">
                    <span>Touch Button Size</span>
                    <span className="font-mono-tabular">
                      {Math.round(settings.controls.buttonSize * 100)}%
                    </span>
                  </label>
                  <input
                    type="range"
                    min={0.8}
                    max={1.25}
                    step={0.05}
                    value={settings.controls.buttonSize}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...settings,
                        controls: { ...settings.controls, buttonSize: Number(e.target.value) },
                      })
                    }
                    className="w-full accent-amber-500"
                  />
                </div>

                <div>
                  <label className="flex justify-between text-zinc-300 mb-1">
                    <span>Button Opacity</span>
                    <span className="font-mono-tabular">
                      {Math.round(settings.controls.buttonOpacity * 100)}%
                    </span>
                  </label>
                  <input
                    type="range"
                    min={0.45}
                    max={1.0}
                    step={0.05}
                    value={settings.controls.buttonOpacity}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...settings,
                        controls: { ...settings.controls, buttonOpacity: Number(e.target.value) },
                      })
                    }
                    className="w-full accent-amber-500"
                  />
                </div>

                <div>
                  <label className="flex justify-between text-zinc-300 mb-1">
                    <span>Steering Sensitivity (Default: 10 · X-14: 14)</span>
                    <span
                      data-testid="steering-sensitivity-value"
                      className="font-mono-tabular text-amber-300 font-bold"
                    >
                      {settings.controls.steeringSensitivity} / 20
                    </span>
                  </label>
                  <input
                    type="range"
                    data-testid="steering-sensitivity-slider"
                    min={1}
                    max={20}
                    step={1}
                    value={settings.controls.steeringSensitivity}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...settings,
                        controls: {
                          ...settings.controls,
                          steeringSensitivity: Number(e.target.value),
                        },
                      })
                    }
                    className="w-full accent-amber-500"
                  />
                </div>
              </div>
            );
          })()}

          {tab === 'gameplay' && (
            <div className="space-y-4">
              <div>
                <div className="text-zinc-400 font-medium mb-1.5">Weather</div>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                  {(['clear', 'cloudy', 'rain', 'fog', 'thunderstorm', 'night_storm'] as WeatherType[]).map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() =>
                        onUpdateSettings({
                          ...settings,
                          gameplay: { ...settings.gameplay, weather: w },
                        })
                      }
                      className={`py-2 px-1 rounded-lg border capitalize text-[11px] cursor-pointer ${
                        settings.gameplay.weather === w
                          ? 'bg-amber-500 text-zinc-950 border-amber-400 font-bold'
                          : 'bg-zinc-950 text-zinc-300 border-zinc-800'
                      }`}
                    >
                      {w.replace('_', ' ')}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-zinc-400 font-medium mb-1.5">Time of Day</div>
                <div className="grid grid-cols-4 gap-2">
                  {(['morning', 'noon', 'sunset', 'night'] as TimeOfDay[]).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() =>
                        onUpdateSettings({
                          ...settings,
                          gameplay: { ...settings.gameplay, timeOfDay: t },
                        })
                      }
                      className={`py-2 rounded-lg border capitalize cursor-pointer ${
                        settings.gameplay.timeOfDay === t
                          ? 'bg-amber-500 text-zinc-950 border-amber-400 font-bold'
                          : 'bg-zinc-950 text-zinc-300 border-zinc-800'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-zinc-400 font-medium mb-1.5">
                  Đơn vị tốc độ (Speed Unit: km/h · km/s)
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'auto', label: 'Auto (km/h · km/s)' },
                      { id: 'kmh', label: 'km/h' },
                      { id: 'kms', label: 'km/s' },
                    ] as { id: SpeedUnitMode; label: string }[]
                  ).map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      data-testid={`speed-unit-${u.id}`}
                      onClick={() =>
                        onUpdateSettings({
                          ...settings,
                          gameplay: { ...settings.gameplay, speedUnit: u.id },
                        })
                      }
                      className={`py-2 px-2 rounded-lg border font-semibold cursor-pointer ${
                        settings.gameplay.speedUnit === u.id
                          ? 'bg-amber-500 text-zinc-950 border-amber-400 font-bold'
                          : 'bg-zinc-950 text-zinc-300 border-zinc-800'
                      }`}
                    >
                      {u.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <div>
                  <div className="text-zinc-200 font-medium">Extreme Vehicle Physics (Airborne)</div>
                  <div className="text-[11px] text-zinc-400">
                    High-speed impact launches, multi-axis mid-air flips &amp; suspension bounce landings
                  </div>
                </div>
                <button
                  type="button"
                  data-testid="toggle-extreme-physics"
                  onClick={() =>
                    onUpdateSettings({
                      ...settings,
                      gameplay: {
                        ...settings.gameplay,
                        extremePhysics: !settings.gameplay.extremePhysics,
                      },
                    })
                  }
                  className={`px-3.5 py-1.5 rounded border font-bold shrink-0 cursor-pointer ${
                    settings.gameplay.extremePhysics
                      ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                      : 'bg-zinc-950 border-zinc-700 text-zinc-400'
                  }`}
                >
                  {settings.gameplay.extremePhysics ? 'ON' : 'OFF'}
                </button>
              </div>

              <div className="flex items-center justify-between pt-1 border-t border-zinc-800/80">
                <span className="text-zinc-300">Driving Assistance &amp; ABS</span>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({
                      ...settings,
                      gameplay: {
                        ...settings.gameplay,
                        drivingAssist: !settings.gameplay.drivingAssist,
                      },
                    })
                  }
                  className={`px-3 py-1.5 rounded border font-semibold cursor-pointer ${
                    settings.gameplay.drivingAssist
                      ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300'
                      : 'bg-zinc-950 border-zinc-700 text-zinc-400'
                  }`}
                >
                  {settings.gameplay.drivingAssist ? 'Enabled' : 'Disabled'}
                </button>
              </div>

              <div className="flex items-center justify-between pt-1 border-t border-zinc-800/80">
                <div>
                  <div className="text-zinc-200 font-medium">
                    Supersonic Air FX (Làn không khí 1.235 km/h)
                  </div>
                  <div className="text-[11px] text-zinc-400">
                    Bật/tắt nón khí siêu thanh, vệt gió 500–1.235 km/h &amp; hiệu ứng nổ Mach 1
                  </div>
                </div>
                <button
                  type="button"
                  data-testid="toggle-supersonic-air-fx"
                  onClick={() =>
                    onUpdateSettings({
                      ...settings,
                      gameplay: {
                        ...settings.gameplay,
                        supersonicAirFxEnabled: !settings.gameplay.supersonicAirFxEnabled,
                      },
                    })
                  }
                  className={`px-3.5 py-1.5 rounded border font-bold shrink-0 cursor-pointer ${
                    settings.gameplay.supersonicAirFxEnabled
                      ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                      : 'bg-zinc-950 border-zinc-700 text-zinc-400'
                  }`}
                >
                  {settings.gameplay.supersonicAirFxEnabled ? 'ON' : 'OFF'}
                </button>
              </div>

              <div className="flex items-center justify-between pt-1 border-t border-zinc-800/80">
                <div>
                  <div className="text-zinc-200 font-medium">
                    Va chạm &amp; Địa hình (Collisions)
                  </div>
                  <div className="text-[11px] text-zinc-400">
                    Tắt (OFF) để xe đi xuyên qua vật cản, xe NPC và đồi núi địa hình
                  </div>
                </div>
                <button
                  type="button"
                  data-testid="toggle-collision-enabled"
                  onClick={() =>
                    onUpdateSettings({
                      ...settings,
                      gameplay: {
                        ...settings.gameplay,
                        collisionEnabled: !settings.gameplay.collisionEnabled,
                      },
                    })
                  }
                  className={`px-3.5 py-1.5 rounded border font-bold shrink-0 cursor-pointer ${
                    settings.gameplay.collisionEnabled
                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                      : 'bg-amber-500/20 border-amber-400 text-amber-200'
                  }`}
                >
                  {settings.gameplay.collisionEnabled ? 'ON' : 'OFF (Xuyên)'}
                </button>
              </div>

              <div className="flex items-center justify-between pt-1 border-t border-zinc-800/80">
                <div>
                  <div className="text-zinc-200 font-medium">Dynamic Drift Camera</div>
                  <div className="text-[11px] text-zinc-400">
                    Slightly zooms out and tilts camera by drift angle for wider cornering visibility
                  </div>
                </div>
                <button
                  type="button"
                  data-testid="toggle-dynamic-drift"
                  onClick={() =>
                    onUpdateSettings({
                      ...settings,
                      gameplay: {
                        ...settings.gameplay,
                        dynamicDrift: !settings.gameplay.dynamicDrift,
                      },
                    })
                  }
                  className={`px-3 py-1.5 rounded border font-semibold shrink-0 cursor-pointer ${
                    settings.gameplay.dynamicDrift
                      ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300'
                      : 'bg-zinc-950 border-zinc-700 text-zinc-400'
                  }`}
                >
                  {settings.gameplay.dynamicDrift ? 'Enabled' : 'Disabled'}
                </button>
              </div>

              {/* Multiplayer Name Tags, Avatars & Camera Effects */}
              <div className="pt-2 border-t border-zinc-800/80 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-zinc-200 font-medium">Player Name Tags (Multiplayer)</div>
                    <div className="text-[10px] text-zinc-400">
                      Hiển thị tên, rank, tốc độ và khoảng cách người chơi khác trên màn hình
                    </div>
                  </div>
                  <button
                    type="button"
                    data-testid="toggle-player-name-tags"
                    onClick={() =>
                      onUpdateSettings({
                        ...settings,
                        gameplay: {
                          ...settings.gameplay,
                          showPlayerNameTags: !settings.gameplay.showPlayerNameTags,
                        },
                      })
                    }
                    className={`px-3.5 py-1.5 rounded border font-bold shrink-0 cursor-pointer ${
                      settings.gameplay.showPlayerNameTags
                        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                        : 'bg-zinc-950 border-zinc-700 text-zinc-400'
                    }`}
                  >
                    {settings.gameplay.showPlayerNameTags ? 'ON' : 'OFF'}
                  </button>
                </div>

                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-zinc-200 font-medium">Player Avatars (Multiplayer)</div>
                    <div className="text-[10px] text-zinc-400">
                      Hiển thị ảnh đại diện cạnh tên người chơi trong phòng trực tuyến
                    </div>
                  </div>
                  <button
                    type="button"
                    data-testid="toggle-player-avatars"
                    onClick={() =>
                      onUpdateSettings({
                        ...settings,
                        gameplay: {
                          ...settings.gameplay,
                          showPlayerAvatars: !settings.gameplay.showPlayerAvatars,
                        },
                      })
                    }
                    className={`px-3.5 py-1.5 rounded border font-bold shrink-0 cursor-pointer ${
                      settings.gameplay.showPlayerAvatars
                        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                        : 'bg-zinc-950 border-zinc-700 text-zinc-400'
                    }`}
                  >
                    {settings.gameplay.showPlayerAvatars ? 'ON' : 'OFF'}
                  </button>
                </div>

                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-zinc-200 font-medium">Camera Effects (Light Speed FOV &amp; Shake)</div>
                    <div className="text-[10px] text-zinc-400">
                      Hiệu ứng zoom điện ảnh, rung nhẹ và mở rộng góc nhìn ở tốc độ siêu cao
                    </div>
                  </div>
                  <button
                    type="button"
                    data-testid="toggle-camera-effects"
                    onClick={() =>
                      onUpdateSettings({
                        ...settings,
                        gameplay: {
                          ...settings.gameplay,
                          cameraEffectsEnabled: !settings.gameplay.cameraEffectsEnabled,
                        },
                      })
                    }
                    className={`px-3.5 py-1.5 rounded border font-bold shrink-0 cursor-pointer ${
                      settings.gameplay.cameraEffectsEnabled
                        ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                        : 'bg-zinc-950 border-zinc-700 text-zinc-400'
                    }`}
                  >
                    {settings.gameplay.cameraEffectsEnabled ? 'ON' : 'OFF'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* GMAIL ACCOUNT & CLOUD SYNC */}
          <div
            data-testid="settings-account-section"
            className="p-3 rounded-lg bg-zinc-950 border border-zinc-800 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="font-bold text-zinc-200 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-amber-400" />
                  <span>Tài khoản Gmail &amp; Đồng bộ đám mây</span>
                </div>
                <div className="text-[11px] text-zinc-400 mt-0.5">
                  {user
                    ? `Đã đăng nhập: ${user.email || user.displayName || 'Player'}`
                    : 'Đăng nhập bằng Gmail & Mật khẩu để lưu đồng bộ xe, Gold và bảng xếp hạng.'}
                </div>
              </div>

              {user ? (
                <button
                  type="button"
                  data-testid="settings-google-signout-btn"
                  disabled={authBusy}
                  onClick={() => void onSignOutGoogle()}
                  className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-semibold flex items-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-50"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Đăng xuất</span>
                </button>
              ) : (
                onOpenAuthModal && (
                  <button
                    type="button"
                    data-testid="settings-open-email-auth-btn"
                    disabled={authBusy}
                    onClick={onOpenAuthModal}
                    className="px-3.5 py-1.5 rounded-lg hd-accent-bg hover:brightness-110 text-zinc-950 font-bold flex items-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-50"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>Đăng nhập / Đăng ký (Gmail)</span>
                  </button>
                )
              )}
            </div>

            {authError && (
              <div className="text-[11px] text-rose-400">{authError}</div>
            )}
          </div>

          {adminState.unlocked && (
            <div
              data-testid="admin-mode-panel"
              className="mt-3 p-3 rounded-lg bg-amber-500/10 border border-amber-400/50 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="font-bold text-amber-300 flex items-center gap-1.5">
                    <ShieldAlert className="w-4 h-4" />
                    <span>
                      Admin Mode (
                      {adminState.speedTier === 'adminsss'
                        ? adminState.powerBoosted
                          ? '100,000 HP · 25,000 km/s'
                          : '50,000 HP · 25,000 km/s'
                        : adminState.speedTier === 'admins'
                          ? adminState.powerBoosted
                            ? '30,000 HP · 1,000,000 km/h'
                            : '15,000 HP · 1,000,000 km/h'
                          : adminState.powerBoosted
                            ? '15,000 HP · 100,000 km/h'
                            : '5,000 HP · 100,000 km/h'}
                      )
                    </span>
                  </div>
                  <div className="text-[11px] text-zinc-300 mt-0.5">
                    Verified Admin ({adminState.adminEmail}). Select Admin, AdminS, or AdminSSS+ (25,000 km/s).
                  </div>
                </div>
                <button
                  type="button"
                  data-testid="admin-mode-toggle"
                  onClick={() => onToggleAdminEnabled(!adminState.enabled)}
                  className={`px-3.5 py-1.5 rounded-lg font-bold cursor-pointer ${
                    adminState.enabled
                      ? 'bg-amber-500 text-zinc-950'
                      : 'bg-zinc-800 text-zinc-200 border border-zinc-700'
                  }`}
                >
                  {adminState.enabled ? 'ON' : 'OFF'}
                </button>
              </div>

              <div className="flex items-center justify-between gap-3 pt-2 border-t border-amber-500/20">
                <div>
                  <div className="font-semibold text-amber-200 flex items-center gap-1.5 text-xs">
                    <Terminal className="w-3.5 h-3.5" />
                    <span>On/off admin command</span>
                  </div>
                  <div className="text-[11px] text-zinc-400">
                    Hiển thị hoặc tắt hoàn toàn bảng lệnh Admin nổi ngoài màn hình.
                  </div>
                </div>
                <button
                  type="button"
                  data-testid="admin-command-toggle"
                  onClick={() => onToggleAdminCommandVisible?.(!adminCommandVisible)}
                  className={`px-3.5 py-1.5 rounded-lg font-bold cursor-pointer shrink-0 ${
                    adminCommandVisible
                      ? 'bg-amber-500 text-zinc-950'
                      : 'bg-zinc-800 text-zinc-200 border border-zinc-700'
                  }`}
                >
                  {adminCommandVisible ? 'ON' : 'OFF'}
                </button>
              </div>

              {adminState.enabled && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 border-t border-amber-500/25">
                  <button
                    type="button"
                    data-testid="admin-tier-admin"
                    onClick={() => onSelectAdminTier('admin')}
                    className={`p-2 rounded-lg border text-left cursor-pointer transition-colors ${
                      adminState.speedTier === 'admin'
                        ? 'bg-amber-500 text-zinc-950 border-amber-300 font-bold'
                        : 'bg-zinc-950/90 text-zinc-200 border-zinc-700 hover:border-amber-400/60'
                    }`}
                  >
                    <div className="text-[11px] font-bold">ADMIN SPEED</div>
                    <div className="text-[10px] opacity-85 font-mono-tabular">
                      100,000 km/h · 5,000 HP
                    </div>
                  </button>

                  <button
                    type="button"
                    data-testid="admin-tier-admins"
                    onClick={() => onSelectAdminTier('admins')}
                    className={`p-2 rounded-lg border text-left cursor-pointer transition-colors ${
                      adminState.speedTier === 'admins'
                        ? 'bg-orange-500 text-zinc-950 border-orange-300 font-bold'
                        : 'bg-zinc-950/90 text-zinc-200 border-zinc-700 hover:border-orange-400/60'
                    }`}
                  >
                    <div className="text-[11px] font-bold">ADMINS SPEED</div>
                    <div className="text-[10px] opacity-85 font-mono-tabular">
                      1,000,000 km/h · 15,000 HP (3-tap 30K)
                    </div>
                  </button>

                  <button
                    type="button"
                    data-testid="admin-tier-adminsss"
                    onClick={() => onSelectAdminTier('adminsss')}
                    className={`p-2 rounded-lg border text-left cursor-pointer transition-colors ${
                      adminState.speedTier === 'adminsss'
                        ? 'bg-rose-500 text-zinc-950 border-rose-300 font-bold'
                        : 'bg-zinc-950/90 text-zinc-200 border-zinc-700 hover:border-rose-400/60'
                    }`}
                  >
                    <div className="text-[11px] font-bold">ADMINSSS+ SPEED</div>
                    <div className="text-[10px] opacity-85 font-mono-tabular">
                      25,000 km/s · 50,000 HP (3-tap 100K)
                    </div>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Static Non-Interactive Footer Signature */}
        <div className="px-5 py-2.5 border-t border-zinc-800 bg-zinc-950/60 flex items-center justify-between text-xs text-zinc-500">
          <span>
            Speed Unit:{' '}
            {settings.gameplay.speedUnit === 'kms'
              ? 'km/s'
              : settings.gameplay.speedUnit === 'kmh'
                ? 'km/h'
                : 'Auto (km/h · km/s)'}{' '}
            · v2.4.8 Beta
          </span>
          <span data-testid="creator-static-signature" className="text-zinc-500 px-2 py-1 select-none">
            Created by MrQQuys
          </span>
        </div>
      </div>
    </div>
  );
};
