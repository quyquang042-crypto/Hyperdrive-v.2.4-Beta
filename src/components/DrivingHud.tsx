import React from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Camera,
  Clock,
  Compass,
  DoorOpen,
  Eye,
  EyeOff,
  Flame,
  Gauge,
  Heart,
  Lock,
  LogOut,
  MapPin,
  MessageCircle,
  Music,
  Navigation,
  Orbit,
  Pause,
  Play,
  Power,
  Rocket,
  RotateCcw,
  Send,
  ShieldAlert,
  Sliders,
  Sparkles,
  Timer,
  Unlock,
  Users,
  Waves,
  X,
  Zap,
} from 'lucide-react';
import { MUSIC_TRACKS } from '../game/audioManager';
import {
  formatAstronomicalDistance,
  SPACE_DESTINATION_LIST,
} from '../game/lightSpeedSystem';
import {
  computeTimerAutopilotPlan,
  computeTimerAutopilotProgress,
  formatStopwatchDistance,
  formatStopwatchDuration,
} from '../game/stopwatch';
import {
  AdminSpeedTier,
  ControlInputs,
  ControlSettings,
  HudSnapshot,
  SpaceDestinationId,
  SpeedUnitMode,
} from '../game/types';
import { ZONES, getMapWindingRoadX, getNearestHighwayLine } from '../game/worldData';
import { getCosmicRoadCenterX } from '../game/cosmicFrontier';
import { AdminNameBadge } from './AdminNameBadge';
import { WalkingHud } from './WalkingHud';
import { getHudPlacementStyle, HUD_ELEMENT_METAS, mergeHudElements } from '../game/hudLayoutEditor';
import { UnifiedHudElement, UnifiedHudRenderData } from './UnifiedHudElements';

interface DrivingHudProps {
  hud: HudSnapshot;
  controls: ControlSettings;
  speedUnit: SpeedUnitMode;
  onTouchInput: (action: keyof ControlInputs, active: boolean) => void;
  onCycleCamera: () => void;
  onPause: () => void;
  onResetCar: () => void;
  onRefreshToNearestRoad?: () => void;
  onOpenMap: () => void;
  onOpenModels: () => void;
  onOpenMultiplayer: () => void;
  onOpenSettings: () => void;
  onToggleAdmin: () => void;
  onSelectAdminTier: (tier: AdminSpeedTier) => void;
  onSetCruiseSpeed: (kmh: number | null) => void;
  onSetLockedHp: (hp: number | null) => void;
  onSetLockedMaxSpeedKmh: (kmh: number | null) => void;
  onSetWorldTimeScale: (scale: number) => void;
  onStartTimerAutopilot: (targetKm: number, minutes: number, seconds: number) => void;
  onStopTimerAutopilot: () => void;
  onExitVehicle: () => void;
  onEnterVehicle: () => void;
  onWalkJoystick: (x: number, y: number) => void;
  onWalkLook: (dx: number, dy: number) => void;
  onWalkJump: () => void;
  onFormJoystick?: (x: number, y: number) => void;
  onGameplayLook?: (dx: number, dy: number) => void;
  onTriggerVehicleJump?: () => void;
  onToggleMusicPlaying: () => void;
  onToggleCameraLock: () => void;
  onToggleUiHidden: () => void;
  onToggleDoors?: () => void;
  onSendChat?: (text: string) => boolean;
  onHelicopterJoystick?: (x: number, y: number) => void;
  onHelicopterVertical?: (ascend: boolean, descend: boolean) => void;
  onHelicopterYaw?: (left: boolean, right: boolean) => void;
  onHelicopterBoost?: (active: boolean) => void;
  onToggleHelicopterEngine?: () => void;
  onTriggerHelicopterTakeoff?: () => void;
  onTriggerHelicopterLand?: () => void;
  onToggleHelicopterHover?: () => void;
  onAircraftJoystick?: (x: number, y: number) => void;
  onAircraftThrottle?: (up: boolean, down: boolean) => void;
  onAircraftVertical?: (ascend: boolean, descend: boolean) => void;
  onAircraftYaw?: (left: boolean, right: boolean) => void;
  onAircraftBoost?: (active: boolean) => void;
  onToggleAircraftEngine?: () => void;
  onTriggerAircraftTakeoff?: () => void;
  onTriggerAircraftLand?: () => void;
  onToggleAircraftStability?: () => void;
  onActivateLightSpeed?: () => void;
  onDeactivateLightSpeed?: () => void;
  onEnterSpaceTravel?: () => void;
  onExitSpaceTravel?: () => void;
  onSelectSpaceDestination?: (dest: SpaceDestinationId) => void;
  onToggleSpaceCruiseAssist?: (enabled: boolean) => void;
  onSetSpaceThrottlePct?: (pct: number) => void;
}

interface TouchButtonProps {
  label: string;
  action: keyof ControlInputs;
  onTouchInput: (action: keyof ControlInputs, active: boolean) => void;
  className?: string;
  children: React.ReactNode;
}

const MultiTouchBtn: React.FC<TouchButtonProps> = ({
  label,
  action,
  onTouchInput,
  className = '',
  children,
}) => {
  const [pressed, setPressed] = React.useState(false);

  const handleDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    setPressed(true);
    onTouchInput(action, true);
  };

  const handleUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    setPressed(false);
    onTouchInput(action, false);
  };

  return (
    <button
      type="button"
      aria-label={label}
      onPointerDown={handleDown}
      onPointerUp={handleUp}
      onPointerCancel={handleUp}
      onLostPointerCapture={handleUp}
      className={`touch-btn select-none cursor-pointer transition-transform ${
        pressed ? 'scale-95 brightness-125' : ''
      } ${className}`}
    >
      {children}
    </button>
  );
};

const mapCoord = (v: number) => Math.max(4, Math.min(68, ((v + 4000) / 8000) * 72));

const HeliFlightJoystick: React.FC<{
  onChange: (x: number, y: number) => void;
  topLabel?: string;
  bottomLabel?: string;
}> = ({ onChange, topLabel = 'FWD', bottomLabel = 'CYCLIC' }) => {
  const padRef = React.useRef<HTMLDivElement | null>(null);
  const pointerIdRef = React.useRef<number | null>(null);
  const [knob, setKnob] = React.useState({ x: 0, y: 0 });

  React.useEffect(() => {
    return () => {
      onChange(0, 0);
    };
  }, [onChange]);

  const updateFromClient = (clientX: number, clientY: number) => {
    const el = padRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const maxR = Math.max(18, rect.width * 0.36);
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR && dist > 0) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setKnob({ x: dx, y: dy });
    onChange(dx / maxR, -dy / maxR);
  };

  const resetStick = () => {
    pointerIdRef.current = null;
    setKnob({ x: 0, y: 0 });
    onChange(0, 0);
  };

  return (
    <div
      ref={padRef}
      data-testid="heli-joystick"
      aria-label="Flight Control Joystick"
      onPointerDown={(e) => {
        e.preventDefault();
        pointerIdRef.current = e.pointerId;
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
        updateFromClient(e.clientX, e.clientY);
      }}
      onPointerMove={(e) => {
        if (e.pointerId !== pointerIdRef.current) return;
        updateFromClient(e.clientX, e.clientY);
      }}
      onPointerUp={(e) => {
        if (e.pointerId !== pointerIdRef.current) return;
        resetStick();
      }}
      onPointerCancel={resetStick}
      onLostPointerCapture={resetStick}
      className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-zinc-950/85 border-2 border-sky-400/75 flex items-center justify-center touch-none select-none cursor-grab shadow-lg"
    >
      <div className="w-9 h-9 rounded-full border border-sky-500/40" />
      <div
        style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}
        className="absolute w-10 h-10 rounded-full bg-sky-400/90 border-2 border-white shadow-md pointer-events-none"
      />
      <span className="absolute top-1 text-[8px] font-bold tracking-wider text-sky-300 pointer-events-none">
        {topLabel}
      </span>
      <span className="absolute bottom-1 text-[8px] font-bold tracking-wider text-zinc-400 pointer-events-none">
        {bottomLabel}
      </span>
    </div>
  );
};

const TouchSteeringJoystick: React.FC<{
  sizeScale: number;
  onTouchInput: (action: keyof ControlInputs, active: boolean) => void;
}> = ({ sizeScale, onTouchInput }) => {
  const padRef = React.useRef<HTMLDivElement | null>(null);
  const pointerIdRef = React.useRef<number | null>(null);
  const activeDirRef = React.useRef<'left' | 'right' | null>(null);
  const [knobX, setKnobX] = React.useState(0);

  const emitDir = React.useCallback(
    (dir: 'left' | 'right' | null) => {
      if (activeDirRef.current === dir) return;
      if (activeDirRef.current === 'left') onTouchInput('left', false);
      if (activeDirRef.current === 'right') onTouchInput('right', false);
      activeDirRef.current = dir;
      if (dir === 'left') onTouchInput('left', true);
      if (dir === 'right') onTouchInput('right', true);
    },
    [onTouchInput],
  );

  React.useEffect(() => {
    return () => {
      emitDir(null);
    };
  }, [emitDir]);

  const updateFromClient = (clientX: number) => {
    const el = padRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const maxR = Math.max(20, rect.width * 0.34);
    const dx = Math.max(-maxR, Math.min(maxR, clientX - cx));
    setKnobX(dx);
    const norm = dx / maxR;
    if (norm < -0.18) emitDir('left');
    else if (norm > 0.18) emitDir('right');
    else emitDir(null);
  };

  const resetStick = () => {
    pointerIdRef.current = null;
    setKnobX(0);
    emitDir(null);
  };

  const dim = Math.round(108 * Math.max(0.75, Math.min(1.45, sizeScale)));
  const knobDim = Math.round(42 * Math.max(0.75, Math.min(1.45, sizeScale)));

  return (
    <div
      ref={padRef}
      data-testid="touch-steering-joystick"
      aria-label="Steering Joystick"
      style={{ width: dim, height: dim }}
      onPointerDown={(e) => {
        e.preventDefault();
        pointerIdRef.current = e.pointerId;
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
        updateFromClient(e.clientX);
      }}
      onPointerMove={(e) => {
        if (e.pointerId !== pointerIdRef.current) return;
        updateFromClient(e.clientX);
      }}
      onPointerUp={(e) => {
        if (e.pointerId !== pointerIdRef.current) return;
        resetStick();
      }}
      onPointerCancel={resetStick}
      onLostPointerCapture={resetStick}
      className="relative rounded-full bg-zinc-950/88 border-2 border-cyan-400/75 flex items-center justify-center touch-none select-none cursor-grab shadow-lg"
    >
      <div className="w-[74%] h-[2px] bg-cyan-400/25 rounded-full pointer-events-none" />
      <div
        style={{
          width: knobDim,
          height: knobDim,
          transform: `translateX(${knobX}px)`,
        }}
        className="absolute rounded-full bg-cyan-400/90 border-2 border-white shadow-md pointer-events-none flex items-center justify-center"
      >
        <span className="text-[9px] font-black text-zinc-950">◄►</span>
      </div>
      <span className="absolute top-1.5 text-[8px] font-bold tracking-wider text-cyan-300 pointer-events-none">
        STEER
      </span>
    </div>
  );
};

const TouchSteeringWheel: React.FC<{
  sizeScale: number;
  onTouchInput: (action: keyof ControlInputs, active: boolean) => void;
}> = ({ sizeScale, onTouchInput }) => {
  const padRef = React.useRef<HTMLDivElement | null>(null);
  const pointerIdRef = React.useRef<number | null>(null);
  const activeDirRef = React.useRef<'left' | 'right' | null>(null);
  const [angleDeg, setAngleDeg] = React.useState(0);

  const emitDir = React.useCallback(
    (dir: 'left' | 'right' | null) => {
      if (activeDirRef.current === dir) return;
      if (activeDirRef.current === 'left') onTouchInput('left', false);
      if (activeDirRef.current === 'right') onTouchInput('right', false);
      activeDirRef.current = dir;
      if (dir === 'left') onTouchInput('left', true);
      if (dir === 'right') onTouchInput('right', true);
    },
    [onTouchInput],
  );

  React.useEffect(() => {
    return () => {
      emitDir(null);
    };
  }, [emitDir]);

  const updateFromClient = (clientX: number) => {
    const el = padRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const norm = Math.max(-1, Math.min(1, (clientX - cx) / Math.max(24, rect.width * 0.45)));
    setAngleDeg(norm * 85);
    if (norm < -0.14) emitDir('left');
    else if (norm > 0.14) emitDir('right');
    else emitDir(null);
  };

  const resetWheel = () => {
    pointerIdRef.current = null;
    setAngleDeg(0);
    emitDir(null);
  };

  const dim = Math.round(112 * Math.max(0.75, Math.min(1.45, sizeScale)));

  return (
    <div
      ref={padRef}
      data-testid="touch-steering-wheel"
      aria-label="Steering Wheel"
      style={{ width: dim, height: dim }}
      onPointerDown={(e) => {
        e.preventDefault();
        pointerIdRef.current = e.pointerId;
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
        updateFromClient(e.clientX);
      }}
      onPointerMove={(e) => {
        if (e.pointerId !== pointerIdRef.current) return;
        updateFromClient(e.clientX);
      }}
      onPointerUp={(e) => {
        if (e.pointerId !== pointerIdRef.current) return;
        resetWheel();
      }}
      onPointerCancel={resetWheel}
      onLostPointerCapture={resetWheel}
      className="relative flex items-center justify-center touch-none select-none cursor-grab"
    >
      <div
        style={{ transform: `rotate(${angleDeg}deg)` }}
        className="w-full h-full rounded-full border-[10px] border-amber-400/90 bg-zinc-950/75 shadow-xl relative flex items-center justify-center transition-transform duration-75 pointer-events-none"
      >
        <div className="absolute top-0 left-1/2 -translate-x-1/2 -translate-y-[10px] w-3 h-2.5 rounded-sm bg-rose-500" />
        <div className="w-full h-2.5 bg-zinc-800 border-y border-amber-400/40" />
        <div className="absolute bottom-2 left-1/2 -translate-x-1/2 w-2.5 h-[42%] bg-zinc-800 border-x border-amber-400/40" />
        <div className="absolute w-7 h-7 rounded-full bg-zinc-900 border-2 border-amber-400 flex items-center justify-center text-[7px] font-black text-amber-300">
          HD
        </div>
      </div>
    </div>
  );
};

const MinimapStaticLayer = React.memo<{ mapId: HudSnapshot['mapId'] }>(({ mapId }) => (
  <>
    <line x1="36" y1="0" x2="36" y2="72" stroke="#52525b" strokeWidth="2" />
    <line x1="0" y1="36" x2="72" y2="36" stroke="#52525b" strokeWidth="1.5" />
    {mapId === 'horizon_valley' && (
      <>
        <line x1="23.4" y1="16" x2="23.4" y2="54" stroke="#ef4444" strokeWidth="1.8" />
        {ZONES.slice(0, 6).map((z) => (
          <circle
            key={z.id}
            cx={mapCoord(z.centerX)}
            cy={mapCoord(z.centerZ)}
            r="1.6"
            fill={z.color}
          />
        ))}
      </>
    )}
  </>
));

export const DrivingHud: React.FC<DrivingHudProps> = React.memo(({
  hud,
  controls,
  speedUnit,
  onTouchInput,
  onCycleCamera,
  onPause,
  onResetCar,
  onRefreshToNearestRoad,
  onOpenMap,
  onOpenModels,
  onOpenMultiplayer,
  onOpenSettings,
  onToggleAdmin,
  onSelectAdminTier,
  onSetCruiseSpeed,
  onSetLockedHp,
  onSetLockedMaxSpeedKmh,
  onSetWorldTimeScale,
  onStartTimerAutopilot,
  onStopTimerAutopilot,
  onExitVehicle,
  onEnterVehicle,
  onWalkJoystick,
  onWalkLook,
  onWalkJump,
  onTriggerVehicleJump,
  onToggleMusicPlaying,
  onToggleCameraLock,
  onToggleUiHidden,
  onToggleDoors,
  onSendChat,
  onHelicopterJoystick,
  onHelicopterVertical,
  onHelicopterYaw,
  onHelicopterBoost,
  onToggleHelicopterEngine,
  onTriggerHelicopterTakeoff,
  onTriggerHelicopterLand,
  onToggleHelicopterHover,
  onAircraftJoystick,
  onAircraftThrottle,
  onAircraftVertical,
  onAircraftYaw,
  onAircraftBoost,
  onToggleAircraftEngine,
  onTriggerAircraftTakeoff,
  onTriggerAircraftLand,
  onToggleAircraftStability,
  onActivateLightSpeed,
  onDeactivateLightSpeed,
  onEnterSpaceTravel,
  onExitSpaceTravel,
  onSelectSpaceDestination,
  onToggleSpaceCruiseAssist,
  onSetSpaceThrottlePct,
}) => {
  const [cruiseOpen, setCruiseOpen] = React.useState(false);
  const [cruiseDraft, setCruiseDraft] = React.useState('250');
  const [maxSpeedLockOpen, setMaxSpeedLockOpen] = React.useState(false);
  const [maxSpeedDraft, setMaxSpeedDraft] = React.useState('400');
  const [hpLockOpen, setHpLockOpen] = React.useState(false);
  const [hpDraft, setHpDraft] = React.useState('10000');
  const [timePanelOpen, setTimePanelOpen] = React.useState(false);
  const [timeSubMenu, setTimeSubMenu] = React.useState<'none' | 'slow' | 'fast'>('none');
  const [speedHudHidden, setSpeedHudHidden] = React.useState(false);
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

  // Timer Autopilot (Fixed Time + Fixed Distance km) directly below Map
  const [stopwatchOpen, setStopwatchOpen] = React.useState(false);
  const [timerKmInput, setTimerKmInput] = React.useState('2');
  const [timerMinInput, setTimerMinInput] = React.useState('0');
  const [timerSecInput, setTimerSecInput] = React.useState('30');

  const vehicleMaxCap = hud.adminEnabled ? hud.adminMaxSpeedKmh : hud.normalMaxSpeedKmh;
  const maxAllowedSpeed =
    hud.lockedMaxSpeedKmh !== null ? Math.min(vehicleMaxCap, hud.lockedMaxSpeedKmh) : vehicleMaxCap;

  const maxSpeedPresets = React.useMemo(() => {
    const ratios = [0.25, 0.5, 0.75, 1.0];
    return Array.from(new Set(ratios.map((r) => Math.max(1, Math.round(vehicleMaxCap * r)))));
  }, [vehicleMaxCap]);

  React.useEffect(() => {
    if (hud.cruiseTargetKmh !== null) {
      setCruiseDraft(String(hud.cruiseTargetKmh));
    }
  }, [hud.cruiseTargetKmh]);

  React.useEffect(() => {
    if (hud.lockedMaxSpeedKmh !== null) {
      setMaxSpeedDraft(String(Math.min(vehicleMaxCap, hud.lockedMaxSpeedKmh)));
    } else {
      setMaxSpeedDraft(String(vehicleMaxCap));
    }
  }, [hud.lockedMaxSpeedKmh, vehicleMaxCap]);

  React.useEffect(() => {
    if (hud.lockedHp !== null) {
      setHpDraft(String(hud.lockedHp));
    }
  }, [hud.lockedHp]);

  const timerPlan = React.useMemo(
    () =>
      computeTimerAutopilotPlan(
        Number(timerKmInput) || 0,
        Number(timerMinInput) || 0,
        Number(timerSecInput) || 0,
      ),
    [timerKmInput, timerMinInput, timerSecInput],
  );

  const apState = hud.timerAutopilot;
  const apProgress = React.useMemo(
    () =>
      computeTimerAutopilotProgress(
        apState.targetKm * 1000,
        apState.targetDurationSec,
        apState.coveredMeters,
        apState.elapsedSec,
      ),
    [apState.targetKm, apState.targetDurationSec, apState.coveredMeters, apState.elapsedSec],
  );

  if (hud.isWalking) {
    return (
      <WalkingHud
        hud={hud}
        controls={controls}
        onWalkJoystick={onWalkJoystick}
        onWalkLook={onWalkLook}
        onJump={onWalkJump}
        onEnterVehicle={onEnterVehicle}
        onToggleMusicPlaying={onToggleMusicPlaying}
        onOpenMap={onOpenMap}
        onResetCar={onResetCar}
        onOpenModels={onOpenModels}
        onOpenMultiplayer={onOpenMultiplayer}
        onOpenSettings={onOpenSettings}
        onToggleUiHidden={onToggleUiHidden}
        onPause={onPause}
        onSendChat={onSendChat}
      />
    );
  }

  const applyCruiseValue = (rawVal: string | number) => {
    const num = Number(rawVal);
    if (!Number.isFinite(num)) return;
    const clamped = Math.max(0, Math.min(maxAllowedSpeed, Math.round(num)));
    onSetCruiseSpeed(clamped);
    setCruiseDraft(String(clamped));
    setCruiseOpen(false);
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  };

  const clearCruise = () => {
    onSetCruiseSpeed(null);
    setCruiseOpen(false);
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  };

  const applyLockedHpValue = (rawVal: string | number) => {
    const num = Number(rawVal);
    if (!Number.isFinite(num) || num <= 0) return;
    const clamped = Math.max(1, Math.min(10_000_000_000, Math.round(num)));
    onSetLockedHp(clamped);
    setHpDraft(String(clamped));
    setHpLockOpen(false);
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  };

  const clearLockedHp = () => {
    onSetLockedHp(null);
    setHpLockOpen(false);
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  };

  const applyLockedMaxSpeedValue = (rawVal: string | number) => {
    const num = Number(rawVal);
    if (!Number.isFinite(num) || num <= 0) return;
    const clamped = Math.max(1, Math.min(vehicleMaxCap, Math.round(num)));
    onSetLockedMaxSpeedKmh(clamped);
    setMaxSpeedDraft(String(clamped));
    setMaxSpeedLockOpen(false);
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  };

  const clearLockedMaxSpeed = () => {
    onSetLockedMaxSpeedKmh(null);
    setMaxSpeedLockOpen(false);
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  };

  const presets = hud.adminEnabled
    ? hud.adminSpeedTier === 'adminsss'
      ? [1000000, 18000000, 54000000, 90000000]
      : hud.adminSpeedTier === 'admins'
        ? [10000, 100000, 500000, 1000000]
        : [1500, 10000, 50000, 100000]
    : hud.normalMaxSpeedKmh >= 10000
      ? [3000, 6000, 9000, hud.normalMaxSpeedKmh]
      : hud.normalMaxSpeedKmh >= 1400
        ? [350, 700, 1050, 1400]
        : hud.normalMaxSpeedKmh >= 650
          ? [150, 300, 500, 650]
          : [125, 250, 375, 500];

  const formatCompactSpeed = (kmhVal: number): string => {
    if (kmhVal >= 3_600_000) {
      return `${Math.round(kmhVal / 3600000)}K/s`;
    }
    if (kmhVal >= 1_000_000) {
      return `${Math.round(kmhVal / 1_000_000)}M`;
    }
    if (kmhVal >= 10_000) {
      return `${Math.round(kmhVal / 1_000)}K`;
    }
    return kmhVal.toLocaleString();
  };

  const formatCompactHp = (hpVal: number): string => {
    if (hpVal >= 1_000_000) return `${(hpVal / 1_000_000).toFixed(hpVal % 1_000_000 === 0 ? 0 : 1)}M HP`;
    if (hpVal >= 1_000) return `${(hpVal / 1_000).toFixed(hpVal % 1_000 === 0 ? 0 : 1)}K HP`;
    return `${hpVal} HP`;
  };

  const isSpecialForm = hud.vehicleId === 'super_human' || hud.vehicleId === 'sam_set';
  const isHelicopter = hud.vehicleId === 'helicopter';
  const isAircraft = hud.vehicleId === 'nasa_x43';
  const showPrimaryKms =
    speedUnit === 'kms' ||
    (speedUnit === 'auto' &&
      (hud.vehicleId === 'sam_set' || hud.lightSpeed.active || hud.speedKmh >= 3_600_000));
  const bothLocksCombined = hud.lockedMaxSpeedKmh !== null && hud.lockedHp !== null;

  const rpmPct = isAircraft
    ? Math.min(100, Math.round(hud.aircraft.throttlePct))
    : isHelicopter
      ? Math.min(100, Math.round(hud.helicopter.rpmPct))
      : Math.min(100, Math.round((hud.rpm / Math.max(1000, hud.maxRpm)) * 100));
  const gearLabel = isAircraft
    ? hud.aircraft.altitudeAglM > 0.35
      ? `M${hud.aircraft.mach.toFixed(1)}`
      : 'RWY'
    : isHelicopter
      ? hud.helicopter.altitudeAglM > 0.35
        ? 'AIR'
        : 'GND'
      : hud.gear === 0
        ? 'R'
        : String(hud.gear);
  const hideVisualCls = hud.uiHidden ? 'opacity-0' : '';
  const hudLayout = controls.hudLayout
    ? {
        ...controls.hudLayout,
        joystickStyle: controls.hudLayout.joystickStyle ?? 'buttons',
        joystickSize: controls.hudLayout.joystickSize ?? 1.0,
        steeringOffsetX: controls.hudLayout.steeringOffsetX ?? 0,
        pedalsOffsetX: controls.hudLayout.pedalsOffsetX ?? 0,
        swapSides: Boolean(controls.hudLayout.swapSides),
      }
    : {
        preset: 'standard' as const,
        scale: 1.0,
        minimapCorner: 'top-left' as const,
        speedoScale: 1.0,
        buttonOffsetY: 0,
        joystickStyle: 'buttons' as const,
        joystickSize: 1.0,
        steeringOffsetX: 0,
        pedalsOffsetX: 0,
        swapSides: false,
      };
  const effectiveBtnScale = controls.buttonSize * hudLayout.scale;
  const elMap = hudLayout.elements;
  const useUnifiedHud = Boolean(
    !isHelicopter &&
      !isAircraft &&
      !hud.uiHidden &&
      elMap &&
      Object.keys(elMap).length > 0,
  );
  const unifiedElements = useUnifiedHud ? mergeHudElements(elMap) : null;
  const unifiedHudData: UnifiedHudRenderData = {
    speedText: showPrimaryKms
      ? (hud.speedKmh / 3600).toFixed(hud.speedKmh >= 36_000_000 ? 0 : 1)
      : Math.round(hud.speedKmh).toLocaleString(),
    speedUnit: showPrimaryKms ? 'KM/S' : 'KM/H',
    gearLabel,
    distanceKmText: hud.distanceKm.toFixed(2),
    timerText: apState.active
      ? formatStopwatchDuration(apState.elapsedSec)
      : formatStopwatchDuration(hud.multiplayer.race?.elapsedSec ?? hud.aiCircuitRace?.elapsedSec ?? 0),
    hpPct: hud.lockedHp !== null ? 100 : 100,
    nitroPct: hud.nitroEnergy,
    rpmPct,
    nitroActive: hud.nitroActive,
    driftActive: hud.isDrifting,
    minimapHeadingDeg: Math.round((-hud.playerHeading * 180) / Math.PI),
    isEditor: false,
  };
  const steerEl = elMap?.steer_left;
  const gasEl = elMap?.gas;
  const miniEl = elMap?.minimap;
  const speedoEl = elMap?.speedometer;

  const clampPx = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
  const steeringScaleStyle: React.CSSProperties = {
    transform: `translate(${clampPx(hudLayout.steeringOffsetX + (steerEl ? Math.round((steerEl.xPct - 10) * 3.2) : 0), -180, 220)}px, ${clampPx(hudLayout.buttonOffsetY + (steerEl ? Math.round((steerEl.yPct - 84) * 2.4) : 0), -200, 120)}px) scale(${effectiveBtnScale * (steerEl?.scale ?? 1)})`,
    opacity: hud.uiHidden || steerEl?.visible === false ? 0 : controls.buttonOpacity * (steerEl?.opacity ?? 1),
    display: steerEl?.visible === false ? 'none' : undefined,
  };
  const pedalsScaleStyle: React.CSSProperties = {
    transform: `translate(${clampPx(hudLayout.pedalsOffsetX + (gasEl ? Math.round((gasEl.xPct - 91) * 3.2) : 0), -220, 180)}px, ${clampPx(hudLayout.buttonOffsetY + (gasEl ? Math.round((gasEl.yPct - 80) * 2.4) : 0), -200, 120)}px) scale(${effectiveBtnScale * (gasEl?.scale ?? 1)})`,
    opacity: hud.uiHidden || gasEl?.visible === false ? 0 : controls.buttonOpacity * (gasEl?.opacity ?? 1),
    display: gasEl?.visible === false ? 'none' : undefined,
  };
  const minimapCustomStyle: React.CSSProperties | undefined = miniEl
    ? {
        transform: `scale(${miniEl.scale})`,
        transformOrigin: 'top left',
        opacity: miniEl.visible ? miniEl.opacity : 0,
        display: miniEl.visible ? undefined : 'none',
      }
    : undefined;
  const speedoCustomStyle: React.CSSProperties = {
    transform: `translate(${clampPx(speedoEl ? Math.round((speedoEl.xPct - 50) * 3.5) : 0, -240, 240)}px, ${clampPx(speedoEl ? Math.round((speedoEl.yPct - 88) * 2.2) : 0, -180, 80)}px) scale(${hudLayout.speedoScale * (speedoEl?.scale ?? 1)})`,
    opacity: speedoEl?.visible === false ? 0 : (speedoEl?.opacity ?? 1),
    display: speedoEl?.visible === false ? 'none' : undefined,
  };
  const currentTrackName =
    MUSIC_TRACKS.find((t) => t.id === hud.musicStyle)?.name ?? 'Music';

  // Project player onto minimap
  const px = mapCoord(hud.playerX);
  const pz = mapCoord(hud.playerZ);

  const warpActive = hud.adminEnabled && hud.speedKmh >= 98000;

  const hyperSpeedIntensity =
    hud.vehicleId === 'hyperdriver_x14' && hud.speedKmh >= 380
      ? Math.min(1, (hud.speedKmh - 380) / 1020)
      : 0;

  return (
    <div
      data-ui-hidden={hud.uiHidden ? 'true' : 'false'}
      className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-end p-2.5 sm:p-3.5"
    >
      {/* Collision edge flash */}
      {hud.damageFlash > 0.05 && (
        <div
          className="fixed inset-0 pointer-events-none border-4 border-red-500/70"
          style={{ opacity: hud.damageFlash * 0.65 }}
        />
      )}

      {/* UNIFIED CUSTOM HUD LAYER — Exact 1:1 shared rendering with HUD Layout Editor */}
      {useUnifiedHud && unifiedElements && (
        <div
          data-testid="unified-hud-gameplay-layer"
          className="fixed inset-0 z-30 pointer-events-none"
        >
          {HUD_ELEMENT_METAS.map((meta) => {
            const p = unifiedElements[meta.id];
            if (!p.visible) return null;
            const style = getHudPlacementStyle(p, { isEditor: false });
            const bindAction = (
              action: keyof ControlInputs,
            ) => ({
              onPointerDown: (e: React.PointerEvent) => {
                e.stopPropagation();
                (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
                onTouchInput(action, true);
              },
              onPointerUp: (e: React.PointerEvent) => {
                e.stopPropagation();
                onTouchInput(action, false);
              },
              onPointerCancel: () => onTouchInput(action, false),
              onPointerLeave: () => onTouchInput(action, false),
            });

            const controlHandlers =
              meta.id === 'steer_left'
                ? bindAction('left')
                : meta.id === 'steer_right'
                  ? bindAction('right')
                  : meta.id === 'gas'
                    ? bindAction('accelerate')
                    : meta.id === 'brake'
                      ? bindAction('brake')
                      : meta.id === 'reverse'
                        ? bindAction('reverse')
                        : meta.id === 'nitro'
                          ? bindAction('nitro')
                          : meta.id === 'drift'
                            ? bindAction('drift')
                            : meta.id === 'camera'
                              ? { onClick: () => onCycleCamera() }
                              : meta.id === 'pause'
                                ? { onClick: () => onPause() }
                                : {};

            const isInteractive =
              meta.group === 'controls' || meta.id === 'camera' || meta.id === 'pause';

            return (
              <div
                key={meta.id}
                data-testid={`hud-gameplay-item-${meta.id}`}
                style={style}
                className={`absolute ${isInteractive ? 'pointer-events-auto' : 'pointer-events-none'}`}
              >
                <UnifiedHudElement
                  id={meta.id}
                  data={unifiedHudData}
                  {...controlHandlers}
                />
              </div>
            );
          })}
        </div>
      )}

      {/* HYPERDRIVER X-14 Progressive High-Speed Radial Motion Streaks & Cyan Edge Glow */}
      {hyperSpeedIntensity > 0.02 && !hud.uiHidden && (
        <div
          data-testid="hyperdriver-speed-overlay"
          className="fixed inset-0 pointer-events-none transition-opacity duration-150"
          style={{
            opacity: hyperSpeedIntensity * 0.62,
            backgroundImage:
              'repeating-conic-gradient(from 0deg at 50% 50%, rgba(0,240,255,0.22) 0deg 1.1deg, transparent 1.1deg 8.5deg)',
            WebkitMaskImage:
              'radial-gradient(ellipse 46% 42% at 50% 50%, transparent 0%, rgba(0,0,0,0.25) 68%, black 100%)',
            maskImage:
              'radial-gradient(ellipse 46% 42% at 50% 50%, transparent 0%, rgba(0,0,0,0.25) 68%, black 100%)',
            boxShadow: `inset 0 0 ${Math.round(45 + hyperSpeedIntensity * 65)}px rgba(0,240,255,${(0.14 + hyperSpeedIntensity * 0.24).toFixed(2)})`,
          }}
        />
      )}

      {/* NASA X-43 Hypersonic Shockwave & Atmospheric Compression Overlay */}
      {isAircraft && hud.speedKmh >= 1235 && !hud.uiHidden && (
        <div
          data-testid="x43-hypersonic-overlay"
          className="fixed inset-0 pointer-events-none transition-opacity duration-150"
          style={{
            opacity: Math.min(0.75, 0.25 + (hud.speedKmh / 12000) * 0.5),
            backgroundImage:
              'repeating-conic-gradient(from 0deg at 50% 50%, rgba(56,189,248,0.2) 0deg 0.9deg, transparent 0.9deg 7.5deg)',
            WebkitMaskImage:
              'radial-gradient(ellipse 48% 44% at 50% 50%, transparent 0%, rgba(0,0,0,0.25) 68%, black 100%)',
            maskImage:
              'radial-gradient(ellipse 48% 44% at 50% 50%, transparent 0%, rgba(0,0,0,0.25) 68%, black 100%)',
            boxShadow:
              hud.aircraft.atmosphericHeat > 0.15
                ? `inset 0 0 ${Math.round(52 + hud.aircraft.atmosphericHeat * 75)}px rgba(249,115,22,${(0.18 + hud.aircraft.atmosphericHeat * 0.32).toFixed(2)})`
                : 'inset 0 0 60px rgba(56,189,248,0.24)',
          }}
        />
      )}

      {/* Subtle 100,000 km/h Screen-Edge Spacetime Warp Refraction */}
      {warpActive && !hud.uiHidden && (
        <div
          data-testid="spacetime-warp-overlay"
          className="fixed inset-0 pointer-events-none transition-opacity duration-200"
          style={{
            boxShadow: 'inset 0 0 90px rgba(56,189,248,0.28), inset 0 0 28px rgba(168,85,247,0.32)',
          }}
        />
      )}

      {/* Sấm sét Cinematic Transformation Overlay */}
      {hud.samSetCutsceneActive && !hud.uiHidden && (
        <div
          data-testid="sam-set-cutscene-banner"
          className="fixed inset-0 pointer-events-none flex items-center justify-center z-30"
          style={{
            boxShadow: 'inset 0 0 110px rgba(250,204,21,0.36)',
          }}
        >
          <div className="px-5 py-2.5 rounded-xl bg-zinc-950/92 border-2 border-yellow-400 text-center shadow-[0_0_40px_rgba(250,204,21,0.45)]">
            <div className="text-[10px] font-bold uppercase tracking-[0.26em] text-yellow-300">
              LIGHTNING AWAKENING
            </div>
            <div className="font-display text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              SẤM SÉT FORM
            </div>
            <div className="text-[11px] font-mono-tabular font-bold text-amber-200 mt-0.5">
              100,000 KM/S · 25,000 HP · GOLDEN ARC TRAIL
            </div>
          </div>
        </div>
      )}

      {/* LIGHT SPEED Active Top Banner */}
      {hud.lightSpeed.active &&
        hud.lightSpeed.stage === 'max_speed' &&
        !hud.spaceTravel.active &&
        !hud.uiHidden && (
          <div
            data-testid="lightspeed-active-badge"
            className="fixed top-14 left-1/2 -translate-x-1/2 z-20 pointer-events-none px-4 py-1.5 rounded-xl bg-zinc-950/92 border border-cyan-400 text-cyan-200 shadow-[0_0_24px_rgba(34,211,238,0.35)] flex items-center gap-2 text-[11px] font-bold tracking-wider"
          >
            <Sparkles className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
            <span>
              LIGHT SPEED ACTIVATED · {hud.lightSpeed.currentSpeedKms.toLocaleString()} KM/S
            </span>
          </div>
        )}

      {/* COSMIC FRONTIER Zone Indicators */}
      {hud.mapId === 'cosmic_frontier' &&
        !hud.spaceTravel.active &&
        !hud.lightSpeed.active &&
        (hud.cosmicZone.inLowGravity ||
          hud.cosmicZone.inEnergyTunnel ||
          hud.cosmicZone.boostPadActive ||
          hud.cosmicZone.portalFlash > 0.1) &&
        !hud.uiHidden && (
          <div
            data-testid="cosmic-zone-badge"
            className="fixed top-14 left-1/2 -translate-x-1/2 z-20 pointer-events-none px-3.5 py-1 rounded-lg bg-zinc-950/90 border border-cyan-400/75 text-[11px] font-bold tracking-wider text-cyan-200 flex items-center gap-2 shadow-lg uppercase"
          >
            <Orbit className="w-3.5 h-3.5 text-cyan-300" />
            <span>
              {hud.cosmicZone.portalFlash > 0.1
                ? 'PORTAL WARP'
                : hud.cosmicZone.boostPadActive
                  ? 'COSMIC BOOST PAD'
                  : hud.cosmicZone.inEnergyTunnel
                    ? 'ENERGY TUNNEL'
                    : 'LOW GRAVITY · 0.38X'}
            </span>
          </div>
        )}

      {/* SPACE TRAVEL Interstellar Navigation HUD */}
      {hud.spaceTravel.active && !hud.uiHidden && (
        <div
          data-testid="space-travel-panel"
          className="fixed top-14 left-1/2 -translate-x-1/2 z-30 pointer-events-auto w-[94vw] max-w-xl rounded-xl bg-zinc-950/92 border border-cyan-400/75 p-2.5 shadow-2xl space-y-2 text-xs"
        >
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 font-bold text-cyan-300 uppercase tracking-wider text-[11px]">
              <Compass className="w-3.5 h-3.5" />
              <span>SPACE TRAVEL · {hud.spaceTravel.destinationName}</span>
            </div>
            <div className="flex items-center gap-2 font-mono-tabular text-[11px] flex-wrap justify-end">
              {hud.spaceTravel.destination === 'deep_space' ? (
                <>
                  <span className="text-zinc-300">
                    DIST: <strong className="text-white">{formatAstronomicalDistance(hud.spaceTravel.deepSpaceDistanceKm)}</strong>
                  </span>
                  <span className={hud.spaceTravel.nearBlackHole ? 'text-purple-300 font-bold' : 'text-amber-300 font-bold'}>
                    {hud.spaceTravel.nearBlackHole
                      ? 'COSMIC BLACK HOLE · 100M KM (SAFE)'
                      : `BLACK HOLE: ${formatAstronomicalDistance(hud.spaceTravel.blackHoleDistanceKm)}`}
                  </span>
                </>
              ) : (
                <>
                  <span className="text-zinc-300">
                    REM: <strong className="text-white">{formatAstronomicalDistance(hud.spaceTravel.distanceRemainingKm)}</strong>
                  </span>
                  <span className="text-amber-300 font-bold">
                    {hud.spaceTravel.arrived ? 'ARRIVED' : `ETA ${hud.spaceTravel.etaSeconds.toFixed(1)}s`}
                  </span>
                </>
              )}
              <button
                type="button"
                tabIndex={-1}
                data-testid="space-exit-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onExitSpaceTravel?.();
                }}
                className="px-2 py-0.5 rounded bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/60 text-rose-200 text-[10px] font-bold cursor-pointer"
              >
                EXIT SPACE
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1">
            {SPACE_DESTINATION_LIST.map((dest) => (
              <button
                key={dest.id}
                type="button"
                tabIndex={-1}
                data-testid={`space-dest-${dest.id}`}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onSelectSpaceDestination?.(dest.id);
                }}
                className={`px-2 py-1 rounded-md text-[10px] font-bold border cursor-pointer ${
                  hud.spaceTravel.destination === dest.id
                    ? 'bg-cyan-500 text-zinc-950 border-cyan-300'
                    : 'bg-zinc-900 text-zinc-300 border-zinc-700 hover:border-cyan-400/60'
                }`}
              >
                {dest.name}
              </button>
            ))}
          </div>

          <div className="flex items-center justify-between gap-3 pt-1 border-t border-zinc-800/80">
            <button
              type="button"
              tabIndex={-1}
              data-testid="space-cruise-toggle"
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleSpaceCruiseAssist?.(!hud.spaceTravel.cruiseAssist);
              }}
              className={`px-2 py-1 rounded border text-[10px] font-bold cursor-pointer shrink-0 ${
                hud.spaceTravel.cruiseAssist
                  ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                  : 'bg-zinc-900 border-zinc-700 text-zinc-400'
              }`}
            >
              CRUISE ASSIST: {hud.spaceTravel.cruiseAssist ? 'ON' : 'OFF'}
            </button>

            <div className="flex-1 flex items-center gap-2">
              <span className="text-[10px] text-zinc-400 font-semibold shrink-0">THROTTLE</span>
              <input
                type="range"
                data-testid="space-throttle-slider"
                min={1}
                max={100}
                value={hud.spaceTravel.throttlePct}
                onChange={(e) => onSetSpaceThrottlePct?.(Number(e.target.value))}
                className="flex-1 accent-cyan-400"
              />
              <span className="font-mono-tabular text-[10px] font-bold text-cyan-300 w-9 text-right">
                {hud.spaceTravel.throttlePct}%
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Sấm sét Cinematic Transformation Overlay */}

      {/* Secret 3-Tap Overboost Banner */}
      {hud.secretBoostBanner && !hud.uiHidden && (
        <div
          data-testid="secret-boost-banner"
          className="fixed top-14 left-1/2 -translate-x-1/2 z-30 px-4 py-2 rounded-lg bg-zinc-950/95 border border-amber-400 text-amber-300 shadow-2xl flex items-center gap-2 text-xs font-bold tracking-wider"
        >
          <Zap className="w-4 h-4 text-amber-400" />
          <span>
            SECRET OVERBOOST ACTIVATED · {hud.horsepower.toLocaleString()} HP UNLEASHED
          </span>
        </div>
      )}

      {/* Sonic Boom Pressure-Wave Screen Flash */}
      {(hud.sonicBoomFlash ?? 0) > 0.02 && !hud.uiHidden && (
        <div
          key="sonic-boom-flash"
          data-testid="sonic-boom-flash"
          className="fixed inset-0 z-10 pointer-events-none transition-opacity duration-75"
          style={{
            opacity: Math.min(0.65, hud.sonicBoomFlash ?? 0),
            background:
              'radial-gradient(circle at 50% 55%, rgba(224,242,254,0.35) 0%, rgba(56,189,248,0.18) 38%, rgba(14,165,233,0) 72%)',
          }}
        />
      )}

      {/* Supersonic Model Flyby Callout */}
      {Boolean(hud.lastSonicBoomLabel) && !hud.secretBoostBanner && !hud.uiHidden && (
        <div
          key="sonic-boom-flyby-banner"
          translate="no"
          data-testid="sonic-boom-flyby-banner"
          className="notranslate fixed top-14 left-1/2 -translate-x-1/2 z-20 pointer-events-none px-3.5 py-1 rounded-lg bg-sky-950/90 border border-sky-400/80 text-[11px] font-bold tracking-wider text-sky-200 flex items-center gap-1.5 shadow-xl"
        >
          <Zap className="w-3.5 h-3.5 text-sky-300" />
          <span>
            {`SONIC BOOM · ${(hud.lastSonicBoomLabel ?? '').replace(/^SONIC BOOM\s*·\s*/i, '')}`}
          </span>
        </div>
      )}

      {/* Live Drift Score / Angle / Combo Banner */}
      {hud.isDrifting && !hud.uiHidden && (
        <div
          data-testid="drift-combo-banner"
          className="fixed top-24 left-1/2 -translate-x-1/2 z-20 pointer-events-none px-4 py-1.5 rounded-xl bg-zinc-950/90 border border-amber-400/85 shadow-[0_0_24px_rgba(251,191,36,0.32)] flex items-center gap-3"
        >
          <span className="text-[11px] font-display font-black tracking-widest text-amber-300 uppercase">
            DRIFT
          </span>
          <span className="font-mono-tabular text-sm font-black text-white">
            +{(hud.driftScore ?? 0).toLocaleString()}
          </span>
          {(hud.driftCombo ?? 1) > 1 && (
            <span className="px-1.5 py-0.5 rounded bg-amber-400 text-zinc-950 font-mono text-[10px] font-black">
              ×{hud.driftCombo}
            </span>
          )}
          <span className="font-mono-tabular text-[11px] text-cyan-300 font-bold">
            {Math.round(hud.driftAngleDeg ?? 0)}° · {(hud.driftDurationSec ?? 0).toFixed(1)}s
          </span>
        </div>
      )}

      {/* Underwater -90% Speed Drag Warning */}
      {hud.underwater && !hud.uiHidden && (
        <div
          data-testid="badge-underwater"
          className="fixed top-14 left-1/2 -translate-x-1/2 z-20 pointer-events-none px-3.5 py-1 rounded-lg bg-cyan-950/92 border border-cyan-400/80 text-[11px] font-bold tracking-wider text-cyan-200 flex items-center gap-1.5 shadow-xl uppercase"
        >
          <Waves className="w-3.5 h-3.5 text-cyan-300" />
          <span>UNDERWATER · -90% SPEED</span>
        </div>
      )}

      {/* Subtle Orbit / Freeze Camera Hint */}
      {hud.cameraMode === 'orbit' && !hud.isDrifting && !hud.underwater && !hud.lastSonicBoomLabel && !hud.uiHidden && (
        <div
          data-testid="orbit-mode-hint"
          className="fixed top-14 left-1/2 -translate-x-1/2 z-10 pointer-events-none px-3 py-1 rounded-lg bg-zinc-950/80 border border-sky-400/50 text-[10px] font-semibold tracking-wider text-sky-200 uppercase"
        >
          ORBIT CAMERA · Drag 360° · Scroll Zoom
        </div>
      )}
      {hud.cameraMode === 'freeze' && !hud.isDrifting && !hud.underwater && !hud.lastSonicBoomLabel && !hud.uiHidden && (
        <div
          data-testid="freeze-mode-hint"
          className="fixed top-14 left-1/2 -translate-x-1/2 z-10 pointer-events-none px-3 py-1 rounded-lg bg-zinc-950/80 border border-amber-400/50 text-[10px] font-semibold tracking-wider text-amber-200 uppercase"
        >
          FREEZE CAMERA · Camera Anchored · Drag 360°
        </div>
      )}

      {/* 1v1 100km Race Countdown & Live Progress Banner */}
      {hud.multiplayer.race?.active &&
        hud.multiplayer.race.mode === 'duel_100km' &&
        !hud.uiHidden && (
          <div
            data-testid="duel-race-banner"
            className="fixed top-14 left-1/2 -translate-x-1/2 z-30 pointer-events-none"
          >
            {!hud.multiplayer.race.started ? (
              <div className="px-6 py-3 rounded-2xl bg-zinc-950/95 border-2 border-emerald-400 text-center shadow-[0_0_40px_rgba(16,185,129,0.45)]">
                <div className="text-[10px] font-bold uppercase tracking-[0.22em] text-emerald-300">
                  ĐUA 1V1 ĐƯỜNG DỌC 100KM
                </div>
                <div
                  data-testid="duel-countdown-value"
                  className="font-display text-4xl font-black text-white tabular-nums leading-none mt-1"
                >
                  {Math.max(1, hud.multiplayer.race.countdownSec)}
                </div>
                <div className="text-[11px] font-semibold text-amber-300 mt-1">
                  CHUẨN BỊ XUẤT PHÁT...
                </div>
              </div>
            ) : (
              <div className="px-4 py-1.5 rounded-xl bg-zinc-950/92 border border-emerald-400/75 text-center shadow-xl">
                <div className="flex items-center gap-3 text-[11px] font-mono-tabular">
                  <span className="font-bold text-emerald-300 uppercase">1v1 100KM</span>
                  <span className="text-white font-bold">
                    {(Math.max(0, -hud.playerZ) / 1000).toFixed(2)} / 100.00 km
                  </span>
                  <span className="text-amber-300 font-bold">
                    {hud.multiplayer.race.elapsedSec.toFixed(1)}s
                  </span>
                </div>
              </div>
            )}
          </div>
        )}

      {/* SOLO / ONLINE 5 AI CIRCUIT RACE HUD (5 LAPS) */}
      {hud.aiCircuitRace?.active && !hud.uiHidden && (
        <div
          data-testid="ai-circuit-hud"
          className="fixed top-14 left-1/2 -translate-x-1/2 z-30 pointer-events-none w-[92vw] max-w-md"
        >
          {hud.multiplayer.race?.active &&
          hud.multiplayer.race.mode === 'ai_circuit_race' &&
          !hud.multiplayer.race.started ? (
            <div className="px-6 py-3 rounded-2xl bg-zinc-950/95 border-2 border-cyan-400 text-center shadow-2xl">
              <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-cyan-300">
                5 AI + ONLINE · 5 LAPS
              </div>
              <div className="font-display text-4xl font-black text-white tabular-nums leading-none mt-1">
                {Math.max(1, hud.multiplayer.race.countdownSec)}
              </div>
              <div className="text-[11px] font-semibold text-amber-300 mt-1">
                CHUẨN BỊ XUẤT PHÁT...
              </div>
            </div>
          ) : (
            <div className="px-3.5 py-2 rounded-xl bg-zinc-950/90 border border-cyan-400/65 shadow-xl space-y-1.5 text-xs">
              <div className="flex items-center justify-between gap-3 font-mono-tabular">
                <span className="font-bold text-cyan-300">
                  LAP {hud.aiCircuitRace.lap} / {hud.aiCircuitRace.totalLaps}
                </span>
                <span className="font-bold text-amber-300">
                  POS #{hud.aiCircuitRace.position} / {hud.aiCircuitRace.totalRacers}
                </span>
                <span className="text-zinc-200 font-bold">
                  {hud.aiCircuitRace.elapsedSec.toFixed(1)}s
                </span>
                <span
                  data-testid="ai-circuit-speed-cap"
                  className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                    hud.aiCircuitRace.speedCapKmh
                      ? 'bg-amber-500/20 text-amber-200 border border-amber-400/40'
                      : 'bg-rose-500/20 text-rose-200 border border-rose-400/40'
                  }`}
                >
                  {hud.aiCircuitRace.speedCapKmh
                    ? `MAX ${hud.aiCircuitRace.speedCapKmh} KM/H`
                    : 'ADMIN UNLIMITED'}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-3 gap-y-0.5 text-[10px] font-mono-tabular pt-1 border-t border-zinc-800/80">
                {hud.aiCircuitRace.standings.slice(0, 6).map((r, i) => (
                  <div
                    key={r.id}
                    className={`flex items-center justify-between gap-1 truncate ${
                      r.isPlayer ? 'text-amber-300 font-bold' : 'text-zinc-300'
                    }`}
                  >
                    <span className="truncate">
                      {i + 1}. {r.name}
                    </span>
                    <span className="text-zinc-400 shrink-0">L{r.lap}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* PURSUIT / CHASE HUD */}
      {hud.pursuit?.active && !hud.uiHidden && (
        <div
          data-testid="pursuit-hud"
          className="fixed top-14 left-1/2 -translate-x-1/2 z-30 pointer-events-none w-[92vw] max-w-md"
        >
          {hud.multiplayer.race?.active &&
          hud.multiplayer.race.mode === 'pursuit_chase' &&
          !hud.multiplayer.race.started ? (
            <div className="px-6 py-3 rounded-2xl bg-zinc-950/95 border-2 border-rose-400 text-center shadow-2xl">
              <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-rose-300">
                RƯỢT ĐUỔI (PURSUIT)
              </div>
              <div className="font-display text-4xl font-black text-white tabular-nums leading-none mt-1">
                {Math.max(1, hud.multiplayer.race.countdownSec)}
              </div>
              <div className="text-[11px] font-semibold text-amber-300 mt-1">
                PHÂN VAI NGẪU NHIÊN...
              </div>
            </div>
          ) : (
            <div
              className={`px-3.5 py-2 rounded-xl bg-zinc-950/92 border shadow-xl space-y-1.5 text-xs ${
                hud.pursuit.playerRole === 'chaser'
                  ? 'border-rose-400/75'
                  : 'border-sky-400/75'
              }`}
            >
              <div className="flex items-center justify-between gap-2 font-mono-tabular">
                <span
                  data-testid="pursuit-role-badge"
                  className={`px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider ${
                    hud.pursuit.playerRole === 'chaser'
                      ? 'bg-rose-500 text-white'
                      : 'bg-sky-500 text-zinc-950'
                  }`}
                >
                  {hud.pursuit.playerRole === 'chaser' ? 'NGƯỜI ĐUỔI' : 'NGƯỜI CHẠY'}
                </span>
                <span className="text-zinc-200 truncate text-[11px] font-semibold">
                  {hud.pursuit.playerRole === 'chaser'
                    ? `Bắt: ${hud.pursuit.targetName}`
                    : `Trốn: ${hud.pursuit.targetName}`}
                </span>
                <span
                  data-testid="pursuit-distance-readout"
                  className={`font-bold ${
                    hud.pursuit.distanceM <= 16 ? 'text-rose-300' : 'text-zinc-200'
                  }`}
                >
                  {Math.round(hud.pursuit.distanceM)}m
                </span>
                <span
                  data-testid="pursuit-timer-readout"
                  className="text-amber-300 font-bold"
                >
                  {hud.pursuit.timeRemainingSec.toFixed(1)}s
                </span>
              </div>

              <div className="space-y-0.5">
                <div className="flex items-center justify-between text-[10px] text-zinc-400">
                  <span>Áp sát &lt;= 16m để bắt</span>
                  <span className="font-mono-tabular text-zinc-200 font-bold">
                    {hud.pursuit.catchHoldSec.toFixed(1)} / {hud.pursuit.catchTargetSec.toFixed(1)}s
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-zinc-800 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-100 ${
                      hud.pursuit.playerRole === 'chaser' ? 'bg-rose-500' : 'bg-amber-400'
                    }`}
                    style={{
                      width: `${Math.min(
                        100,
                        Math.max(
                          0,
                          (hud.pursuit.catchHoldSec / Math.max(0.1, hud.pursuit.catchTargetSec)) *
                            100,
                        ),
                      )}%`,
                    }}
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TOP-LEFT FIXED CLUSTER: Flush Minimap + Reset + Distance KM + Chat + Zone */}
      <div
        data-testid="hud-top-left-anchor"
        className={`${useUnifiedHud ? 'hidden' : ''} fixed top-2.5 sm:top-3.5 ${
          hudLayout.minimapCorner === 'top-right'
            ? 'right-2.5 sm:right-3.5 flex-row-reverse'
            : 'left-2.5 sm:left-3.5'
        } z-20 flex items-start gap-2 transition-opacity ${hideVisualCls}`}
      >
        <div
          className={`flex flex-col ${
            hudLayout.minimapCorner === 'top-right' ? 'items-end' : 'items-start'
          } gap-1.5 shrink-0`}
        >
          {/* Flush Top Row: MAP + RESET + DIST KM + CHAT (0px gap) */}
          <div
            className={`flex items-start gap-0 shrink-0 ${
              hudLayout.minimapCorner === 'top-right' ? 'flex-row-reverse' : ''
            }`}
          >
            <button
              type="button"
              data-testid="hud-minimap-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenMap();
              }}
              style={minimapCustomStyle}
              aria-label="Open World Map"
              className={`pointer-events-auto relative w-[78px] h-[78px] bg-zinc-950/92 border border-cyan-500/45 overflow-hidden shrink-0 cursor-pointer hover:border-amber-400/80 transition-colors shadow-lg ${
                hudLayout.minimapCorner === 'top-right' ? 'rounded-r-lg' : 'rounded-l-lg'
              }`}
            >
              <svg viewBox="-120 -120 240 240" className="w-full h-full">
                {/* Radar grid rings */}
                <circle cx="0" cy="0" r="102" fill="rgba(9,13,22,0.9)" stroke="#1e293b" strokeWidth="2" />
                <circle cx="0" cy="0" r="68" fill="none" stroke="#1e293b" strokeWidth="1.5" strokeDasharray="6 6" />
                <circle cx="0" cy="0" r="34" fill="none" stroke="#1e293b" strokeWidth="1.5" />
                {/* Live world-relative road curve & surroundings */}
                {(() => {
                  const roadPts: string[] = [];
                  const isWinding =
                    hud.mapId === 'mountain' ||
                    hud.mapId === 'tropical_jungle' ||
                    hud.mapId === 'alpine_coast' ||
                    hud.mapId === 'endless_cave' ||
                    hud.mapId === 'serpent_canyon' ||
                    hud.mapId === 'neon_pass' ||
                    hud.mapId === 'cosmic_frontier';
                  if (isWinding) {
                    for (let dz = -180; dz <= 180; dz += 20) {
                      const wz = hud.playerZ + dz;
                      const rx =
                        hud.mapId === 'cosmic_frontier'
                          ? getCosmicRoadCenterX(wz)
                          : getMapWindingRoadX(wz, hud.mapId);
                      const lx = (rx - hud.playerX) * 0.62;
                      const lz = dz * 0.62;
                      roadPts.push(`${lx.toFixed(1)},${lz.toFixed(1)}`);
                    }
                    return (
                      <>
                        <polyline points={roadPts.join(' ')} fill="none" stroke="#334155" strokeWidth="24" strokeLinecap="round" strokeLinejoin="round" />
                        <polyline points={roadPts.join(' ')} fill="none" stroke="#38bdf8" strokeWidth="2.5" strokeDasharray="8 8" />
                      </>
                    );
                  }
                  const ns = (getNearestHighwayLine(hud.playerX) - hud.playerX) * 0.62;
                  const ew = (getNearestHighwayLine(hud.playerZ) - hud.playerZ) * 0.62;
                  return (
                    <>
                      <line x1={ns} y1="-120" x2={ns} y2="120" stroke="#334155" strokeWidth="22" />
                      <line x1="-120" y1={ew} x2="120" y2={ew} stroke="#334155" strokeWidth="22" />
                      <line x1={ns} y1="-120" x2={ns} y2="120" stroke="#f59e0b" strokeWidth="2" strokeDasharray="7 7" />
                      <line x1="-120" y1={ew} x2="120" y2={ew} stroke="#f59e0b" strokeWidth="2" strokeDasharray="7 7" />
                    </>
                  );
                })()}
                {/* Nearby players / peers within radar radius */}
                {(hud.minimapNearby ?? []).map((pt, idx) => (
                  <circle
                    key={idx}
                    cx={Math.max(-110, Math.min(110, pt.x * 0.55))}
                    cy={Math.max(-110, Math.min(110, pt.z * 0.55))}
                    r="6"
                    fill={pt.kind === 'peer' ? '#22c55e' : '#ef4444'}
                  />
                ))}
                {/* Checkpoint marker */}
                {hud.challenge.checkpointX !== undefined &&
                  hud.challenge.checkpointZ !== undefined && (
                    <circle
                      cx={Math.max(-110, Math.min(110, (hud.challenge.checkpointX - hud.playerX) * 0.5))}
                      cy={Math.max(-110, Math.min(110, (hud.challenge.checkpointZ - hud.playerZ) * 0.5))}
                      r="9"
                      fill="#06b6d4"
                      stroke="#ffffff"
                      strokeWidth="2.5"
                    />
                  )}
                {/* Centered rotating player arrow */}
                <g transform={`rotate(${(-hud.playerHeading * 180) / Math.PI})`}>
                  <polygon points="0,-16 11,12 0,6 -11,12" fill="#f59e0b" stroke="#090d16" strokeWidth="2" />
                </g>
              </svg>
              <span className="absolute bottom-0.5 right-1 text-[7.5px] font-bold text-cyan-300/90 tracking-wider">
                RADAR
              </span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              data-testid="hud-reset-spawn-btn"
              aria-label="Reset to Spawn"
              title="Reset to Spawn (R)"
              onClick={(e) => {
                e.currentTarget.blur();
                onResetCar();
              }}
              className={`pointer-events-auto h-[72px] w-11 bg-zinc-950/88 hover:bg-zinc-800 border ${
                hudLayout.minimapCorner === 'top-right' ? 'border-r-0' : 'border-l-0'
              } border-zinc-700/80 hover:border-amber-400/70 text-zinc-100 flex flex-col items-center justify-center gap-1 shrink-0 cursor-pointer transition-colors`}
            >
              <RotateCcw className="w-4 h-4 text-amber-400" />
              <span className="text-[8px] font-bold tracking-wider text-zinc-300">RESET</span>
            </button>

            <div
              data-testid="hud-distance-km"
              className={`pointer-events-auto h-[72px] min-w-[68px] px-2 bg-zinc-950/88 border ${
                hudLayout.minimapCorner === 'top-right' ? 'border-r-0' : 'border-l-0'
              } ${
                hud.multiplayer.connected
                  ? ''
                  : hudLayout.minimapCorner === 'top-right'
                    ? 'rounded-l-lg'
                    : 'rounded-r-lg'
              } border-zinc-700/80 flex flex-col items-center justify-center shrink-0`}
            >
              <span className="text-[8px] font-bold tracking-wider text-zinc-400 uppercase">DIST</span>
              <span className="font-mono-tabular text-sm font-bold text-white leading-tight mt-0.5">
                {hud.distanceKm.toFixed(2)}
              </span>
              <span className="text-[8.5px] font-bold tracking-wider text-amber-400">KM</span>
            </div>

            {hud.multiplayer.connected && (
              <div className="relative pointer-events-auto shrink-0">
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="hud-chat-toggle-btn"
                  aria-label="Multiplayer Chat"
                  title="Multiplayer Chat"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setChatOpen((prev) => !prev);
                  }}
                  className={`relative h-[72px] w-11 border ${
                    hudLayout.minimapCorner === 'top-right'
                      ? 'border-r-0 rounded-l-lg'
                      : 'border-l-0 rounded-r-lg'
                  } flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors ${
                    chatOpen
                      ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                      : 'bg-zinc-950/88 hover:bg-zinc-800 border-zinc-700/80 hover:border-emerald-400/70 text-zinc-100'
                  }`}
                >
                  <MessageCircle className="w-4 h-4 text-emerald-400" />
                  <span className="text-[8px] font-bold tracking-wider text-zinc-300">CHAT</span>
                  {unreadChatCount > 0 && (
                    <span
                      data-testid="hud-chat-unread"
                      className="absolute -top-1 -right-1 px-1 min-w-[16px] h-4 rounded-full bg-emerald-400 text-zinc-950 text-[9px] font-mono-tabular font-extrabold flex items-center justify-center"
                    >
                      {unreadChatCount}
                    </span>
                  )}
                </button>

                {chatOpen && (
                  <div
                    data-testid="hud-chat-panel"
                    onKeyDown={(e) => e.stopPropagation()}
                    onKeyUp={(e) => e.stopPropagation()}
                    className={`absolute top-[78px] ${
                      hudLayout.minimapCorner === 'top-right' ? 'right-0' : 'left-0'
                    } z-30 w-[274px] rounded-xl bg-zinc-950/95 border border-emerald-400/65 p-2.5 shadow-2xl space-y-2 text-xs`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-emerald-300 text-[11px] uppercase tracking-wider flex items-center gap-1">
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>Chat Server ({hud.multiplayer.peersCount + 1})</span>
                      </span>
                      <button
                        type="button"
                        tabIndex={-1}
                        aria-label="Close Chat"
                        onClick={(e) => {
                          e.currentTarget.blur();
                          setChatOpen(false);
                        }}
                        className="p-0.5 rounded text-zinc-400 hover:text-white cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div
                      data-testid="hud-chat-messages"
                      className="max-h-36 overflow-y-auto custom-scroll space-y-1 pr-1"
                    >
                      {hud.multiplayer.chatMessages.length === 0 ? (
                        <div className="text-[11px] text-zinc-500">Chưa có tin nhắn.</div>
                      ) : (
                        hud.multiplayer.chatMessages.map((m) => (
                          <div key={m.id} className="text-[11px] leading-snug break-words">
                            {m.isSystem ? (
                              <span className="text-amber-300 italic">{m.text}</span>
                            ) : (
                              <span className="inline-flex items-end gap-1 flex-wrap">
                                <AdminNameBadge
                                  name={m.senderName}
                                  isAdmin={Boolean(m.senderIsAdmin)}
                                  compact
                                  nameClassName="font-bold text-cyan-300"
                                  suffix={<span className="text-cyan-300 font-bold">:</span>}
                                />
                                <span className="text-zinc-100">{m.text}</span>
                              </span>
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
                        placeholder="Nhắn tin với mọi người..."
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
            )}
          </div>

          {/* Timer Autopilot + Time Control + Exit directly below Map row */}
          <div className="relative flex flex-col items-start gap-1.5 shrink-0">
            <div className="flex items-center gap-1">
              <button
                type="button"
                tabIndex={-1}
                data-testid="hud-stopwatch-toggle"
                aria-label="Timer Autopilot"
                onClick={(e) => {
                  e.currentTarget.blur();
                  setTimePanelOpen(false);
                  setTimeSubMenu('none');
                  setStopwatchOpen((prev) => !prev);
                }}
                className={`pointer-events-auto w-[72px] h-7 rounded-md border text-[9px] font-bold tracking-wider flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                  apState.active
                    ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                    : stopwatchOpen
                      ? 'bg-zinc-800 border-amber-400/70 text-amber-200'
                      : 'bg-zinc-950/88 hover:bg-zinc-800 border-zinc-700/80 text-zinc-200'
                }`}
              >
                <Timer className="w-3 h-3 text-cyan-400 shrink-0" />
                <span className="font-mono-tabular truncate">
                  {apState.active ? formatStopwatchDuration(apState.elapsedSec) : 'TIMER'}
                </span>
              </button>

              <button
                type="button"
                tabIndex={-1}
                data-testid="hud-time-toggle"
                aria-label="Time Control"
                onClick={(e) => {
                  e.currentTarget.blur();
                  setStopwatchOpen(false);
                  setTimePanelOpen((prev) => {
                    if (prev) setTimeSubMenu('none');
                    return !prev;
                  });
                }}
                className={`pointer-events-auto h-7 px-2 rounded-md border text-[9px] font-bold tracking-wider flex items-center gap-1 cursor-pointer transition-colors ${
                  hud.worldTimeScale !== 1
                    ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                    : timePanelOpen
                      ? 'bg-zinc-800 border-cyan-400 text-cyan-200'
                      : 'bg-zinc-950/88 hover:bg-zinc-800 border-zinc-700/80 text-zinc-200'
                }`}
              >
                <Clock className="w-3 h-3 text-amber-400 shrink-0" />
                <span className="font-mono-tabular">
                  {hud.worldTimeScale === 0 ? '0x' : `${hud.worldTimeScale}x`}
                </span>
              </button>
            </div>

            {timePanelOpen && (
              <div
                data-testid="hud-time-panel"
                className={`pointer-events-auto absolute top-[34px] ${
                  hudLayout.minimapCorner === 'top-right' ? 'right-0' : 'left-0'
                } z-30 w-[256px] rounded-xl bg-zinc-950/95 border border-amber-400/70 p-2.5 shadow-2xl space-y-2 text-xs`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-amber-300 flex items-center gap-1 text-[11px] uppercase tracking-wider">
                    <Clock className="w-3.5 h-3.5" />
                    <span>Time Control ({hud.worldTimeScale}x)</span>
                  </span>
                  <button
                    type="button"
                    tabIndex={-1}
                    aria-label="Close Time Panel"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      setTimePanelOpen(false);
                      setTimeSubMenu('none');
                    }}
                    className="p-0.5 rounded text-zinc-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* 3 Primary Time Actions */}
                <div className="grid grid-cols-3 gap-1">
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="time-menu-slow"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      setTimeSubMenu((prev) => (prev === 'slow' ? 'none' : 'slow'));
                    }}
                    className={`py-1.5 px-1.5 rounded-lg border text-[10px] font-bold cursor-pointer leading-tight ${
                      timeSubMenu === 'slow' || (hud.worldTimeScale > 0 && hud.worldTimeScale < 1)
                        ? 'bg-sky-500/25 border-sky-400 text-sky-200'
                        : 'bg-zinc-900 border-zinc-700 text-zinc-200 hover:border-sky-400/60'
                    }`}
                  >
                    Slow Down Time
                  </button>

                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="time-menu-fast"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      setTimeSubMenu((prev) => (prev === 'fast' ? 'none' : 'fast'));
                    }}
                    className={`py-1.5 px-1.5 rounded-lg border text-[10px] font-bold cursor-pointer leading-tight ${
                      timeSubMenu === 'fast' || hud.worldTimeScale > 1
                        ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                        : 'bg-zinc-900 border-zinc-700 text-zinc-200 hover:border-amber-400/60'
                    }`}
                  >
                    Speed Up Time
                  </button>

                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="time-scale-0"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      setTimeSubMenu('none');
                      onSetWorldTimeScale(Math.abs(hud.worldTimeScale) < 0.01 ? 1 : 0);
                    }}
                    className={`py-1.5 px-1.5 rounded-lg border text-[10px] font-bold cursor-pointer leading-tight ${
                      Math.abs(hud.worldTimeScale) < 0.01
                        ? 'bg-rose-500 text-white border-rose-300'
                        : 'bg-zinc-900 border-zinc-700 text-zinc-200 hover:border-rose-400/60'
                    }`}
                  >
                    {Math.abs(hud.worldTimeScale) < 0.01 ? 'Resume (1x)' : 'Stop Time'}
                  </button>
                </div>

                {timeSubMenu === 'slow' && (
                  <div
                    data-testid="time-slow-options"
                    className="grid grid-cols-5 gap-1 pt-1 border-t border-zinc-800"
                  >
                    {[0.1, 0.25, 0.5, 0.75, 1].map((scale) => (
                      <button
                        key={scale}
                        type="button"
                        tabIndex={-1}
                        data-testid={`time-scale-${scale}`}
                        onClick={(e) => {
                          e.currentTarget.blur();
                          onSetWorldTimeScale(scale);
                        }}
                        className={`py-1 rounded border font-mono-tabular text-[10px] font-bold cursor-pointer ${
                          Math.abs(hud.worldTimeScale - scale) < 0.01
                            ? 'bg-sky-500 text-zinc-950 border-sky-300'
                            : 'bg-zinc-900 border-zinc-700 text-zinc-200 hover:border-sky-400/60'
                        }`}
                      >
                        x{scale}
                      </button>
                    ))}
                  </div>
                )}

                {timeSubMenu === 'fast' && (
                  <div
                    data-testid="time-fast-options"
                    className="grid grid-cols-4 gap-1 pt-1 border-t border-zinc-800"
                  >
                    {[1, 2, 5, 10].map((scale) => (
                      <button
                        key={scale}
                        type="button"
                        tabIndex={-1}
                        data-testid={`time-scale-${scale}`}
                        onClick={(e) => {
                          e.currentTarget.blur();
                          onSetWorldTimeScale(scale);
                        }}
                        className={`py-1 rounded border font-mono-tabular text-[10px] font-bold cursor-pointer ${
                          Math.abs(hud.worldTimeScale - scale) < 0.01
                            ? 'bg-amber-500 text-zinc-950 border-amber-300'
                            : 'bg-zinc-900 border-zinc-700 text-zinc-200 hover:border-amber-400/60'
                        }`}
                      >
                        x{scale}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* EXIT CAR + compact Refresh-to-Nearest-Road button */}
            {!isSpecialForm && (
              <div className="pointer-events-auto flex items-center gap-1">
                {hud.canExitVehicle && (
                  <button
                    type="button"
                    data-testid="exit-car-btn"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onExitVehicle();
                    }}
                    className="h-7 px-2 rounded-md bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold text-[9px] tracking-wider flex items-center justify-center gap-1 shadow-lg cursor-pointer whitespace-nowrap"
                  >
                    <LogOut className="w-3 h-3 shrink-0" />
                    <span>{isAircraft ? 'EXIT JET' : isHelicopter ? 'EXIT HELI' : 'EXIT CAR'}</span>
                  </button>
                )}
                {onRefreshToNearestRoad && (
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="hud-refresh-road-btn"
                    title="Đưa xe về mặt đường gần nhất (giữ nguyên km & vàng)"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onRefreshToNearestRoad();
                    }}
                    className="h-7 px-2 rounded-md bg-zinc-900/92 hover:bg-zinc-800 border border-cyan-400/60 text-cyan-200 font-bold text-[9px] tracking-wider flex items-center justify-center gap-1 shadow-lg cursor-pointer whitespace-nowrap"
                  >
                    <RotateCcw className="w-3 h-3 text-cyan-300 shrink-0" />
                    <span>Refresh</span>
                  </button>
                )}
              </div>
            )}

            {stopwatchOpen && (
              <div
                data-testid="hud-stopwatch-panel"
                onKeyDown={(e) => {
                  if (
                    e.target instanceof HTMLInputElement ||
                    e.target instanceof HTMLTextAreaElement
                  ) {
                    e.stopPropagation();
                  }
                }}
                onKeyUp={(e) => {
                  if (
                    e.target instanceof HTMLInputElement ||
                    e.target instanceof HTMLTextAreaElement
                  ) {
                    e.stopPropagation();
                  }
                }}
                className={`pointer-events-auto absolute top-[34px] ${
                  hudLayout.minimapCorner === 'top-right' ? 'right-0' : 'left-0'
                } z-30 w-[274px] rounded-xl bg-zinc-950/95 border border-zinc-700 p-3 shadow-2xl space-y-2.5 text-xs`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-cyan-300 flex items-center gap-1.5 text-[11px] uppercase tracking-wider">
                    <Timer className="w-3.5 h-3.5" />
                    <span>Timer Autopilot (Km + Time)</span>
                  </span>
                  <button
                    type="button"
                    tabIndex={-1}
                    aria-label="Close Timer"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      setStopwatchOpen(false);
                    }}
                    className="p-0.5 rounded text-zinc-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  <div>
                    <label
                      htmlFor="stopwatch-km-input"
                      className="block text-[9px] font-semibold text-zinc-400 mb-0.5 uppercase"
                    >
                      Dist (km)
                    </label>
                    <input
                      id="stopwatch-km-input"
                      data-testid="stopwatch-km-input"
                      type="number"
                      min={0.1}
                      step={0.5}
                      value={timerKmInput}
                      onChange={(e) => setTimerKmInput(e.target.value)}
                      className="w-full px-2 py-1 rounded bg-zinc-900 border border-zinc-700 text-white font-mono-tabular text-xs focus:outline-none focus:border-cyan-400"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="stopwatch-min-input"
                      className="block text-[9px] font-semibold text-zinc-400 mb-0.5 uppercase"
                    >
                      Minutes
                    </label>
                    <input
                      id="stopwatch-min-input"
                      data-testid="stopwatch-min-input"
                      type="number"
                      min={0}
                      step={1}
                      value={timerMinInput}
                      onChange={(e) => setTimerMinInput(e.target.value)}
                      className="w-full px-2 py-1 rounded bg-zinc-900 border border-zinc-700 text-white font-mono-tabular text-xs focus:outline-none focus:border-cyan-400"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="stopwatch-sec-input"
                      className="block text-[9px] font-semibold text-zinc-400 mb-0.5 uppercase"
                    >
                      Seconds
                    </label>
                    <input
                      id="stopwatch-sec-input"
                      data-testid="stopwatch-sec-input"
                      type="number"
                      min={0}
                      max={59}
                      step={5}
                      value={timerSecInput}
                      onChange={(e) => setTimerSecInput(e.target.value)}
                      className="w-full px-2 py-1 rounded bg-zinc-900 border border-zinc-700 text-white font-mono-tabular text-xs focus:outline-none focus:border-cyan-400"
                    />
                  </div>
                </div>

                <div className="p-2 rounded-lg bg-zinc-900/95 border border-zinc-800 space-y-1">
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="text-zinc-400">Auto Speed Target:</span>
                    <span
                      data-testid="stopwatch-estimated-time"
                      className="font-mono-tabular font-bold text-amber-300"
                    >
                      {timerPlan.valid
                        ? `${Math.min(maxAllowedSpeed, Math.round(timerPlan.requiredSpeedKmh)).toLocaleString()} km/h`
                        : 'Set > 0'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="text-zinc-400">Elapsed / Rem:</span>
                    <span className="font-mono-tabular font-semibold text-white">
                      {formatStopwatchDuration(apProgress.elapsedSec)} /{' '}
                      {formatStopwatchDuration(
                        apState.active || apState.completed
                          ? apProgress.remainingSec
                          : timerPlan.targetDurationSec,
                      )}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="text-zinc-400">Auto Distance:</span>
                    <span
                      data-testid="stopwatch-progress-text"
                      className="font-mono-tabular font-semibold text-cyan-300"
                    >
                      {formatStopwatchDistance(apProgress.coveredMeters)} /{' '}
                      {formatStopwatchDistance(
                        (apState.active || apState.completed ? apState.targetKm : timerPlan.targetKm) * 1000,
                      )}
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-zinc-800 overflow-hidden mt-1">
                    <div
                      className={`h-full transition-all duration-100 ${
                        apState.completed ? 'bg-emerald-400' : 'bg-cyan-400'
                      }`}
                      style={{ width: `${apProgress.progressPct}%` }}
                    />
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="stopwatch-start-btn"
                    disabled={!apState.active && !timerPlan.valid}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      if (apState.active) {
                        onStopTimerAutopilot();
                      } else if (timerPlan.valid) {
                        onStartTimerAutopilot(
                          Number(timerKmInput) || 0,
                          Number(timerMinInput) || 0,
                          Number(timerSecInput) || 0,
                        );
                      }
                    }}
                    className={`flex-1 py-1.5 px-2.5 rounded-md font-bold text-[11px] flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40 ${
                      apState.active
                        ? 'bg-rose-500 hover:bg-rose-400 text-white'
                        : 'bg-cyan-500 hover:bg-cyan-400 text-zinc-950'
                    }`}
                  >
                    {apState.active ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                    <span>
                      {apState.active ? 'Stop Auto' : apState.completed ? 'Run Again' : 'Start Autopilot'}
                    </span>
                  </button>
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="stopwatch-reset-btn"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onStopTimerAutopilot();
                    }}
                    className="py-1.5 px-2.5 rounded-md bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-semibold text-[11px] cursor-pointer"
                  >
                    Reset
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        <div
          data-testid="hud-zone-panel"
          className="hidden sm:block bg-zinc-950/82 border border-zinc-800/90 rounded-lg px-2.5 py-1.5 w-[180px] md:w-[215px] shrink-0"
        >
          <div className="flex items-center justify-between gap-2 text-[10px] font-semibold text-amber-400 truncate">
            <span className="flex items-center gap-1 truncate">
              <MapPin className="w-3 h-3 shrink-0" />
              <span className="truncate">{hud.zoneName}</span>
            </span>
            <span className="text-[10px] font-semibold text-zinc-100 truncate">
              {hud.challenge.title}
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-[10px] font-mono-tabular text-sky-300">
            <span className="truncate">{hud.challenge.progressText}</span>
            {hud.challenge.mode !== 'free_drive' && (
              <>
                <span aria-hidden="true">·</span>
                <span className="shrink-0">{hud.challenge.timerSeconds.toFixed(1)}s</span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* CENTER FIXED DRIFT CHAIN (independent layer so side clusters never move) */}
      {hud.isDrifting && !hud.uiHidden && (
        <div className="hidden sm:flex fixed top-2.5 sm:top-3.5 left-1/2 -translate-x-1/2 z-20 pointer-events-none flex-col items-center bg-zinc-950/85 border border-amber-500/60 rounded-lg px-3 py-1">
          <span className="text-[9px] font-bold tracking-widest uppercase text-amber-400">
            DRIFT
          </span>
          <span className="font-display text-lg font-bold text-white tabular-nums leading-tight">
            +{hud.currentDriftChain.toLocaleString()}
          </span>
        </div>
      )}

      {/* CONDITIONAL DOORS ACTION (fixed lower-right anchor so top-right bar never shifts) */}
      {(hud.vehicleId === 'hyperdriver_x14' || hud.vehicleId === 'helicopter') &&
        hud.speedKmh < 15 &&
        onToggleDoors &&
        !hud.uiHidden && (
          <div className="fixed bottom-32 right-3 sm:right-4 z-20 pointer-events-auto">
            <button
              type="button"
              tabIndex={-1}
              data-testid="hud-doors-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleDoors();
              }}
              className={`h-9 px-2.5 rounded-lg border text-[10px] font-bold tracking-wider flex items-center gap-1 cursor-pointer shadow-lg ${
                hud.doorsOpen
                  ? 'bg-cyan-500 text-zinc-950 border-cyan-300'
                  : 'bg-zinc-950/90 hover:bg-zinc-800 border-cyan-500/60 text-cyan-200'
              }`}
            >
              <DoorOpen className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{hud.doorsOpen ? 'CLOSE DOORS' : 'DOORS'}</span>
            </button>
          </div>
        )}

      {/* HELICOPTER VERTICAL ALTITUDE & FLIGHT TELEMETRY HUD */}
      {isHelicopter && !hud.uiHidden && (
        <div
          data-testid="heli-flight-hud"
          className="fixed right-2.5 sm:right-3.5 top-1/2 -translate-y-1/2 z-20 pointer-events-none flex items-center gap-2 rounded-xl bg-zinc-950/88 border border-sky-400/55 px-2.5 py-2 shadow-xl"
        >
          {/* Vertical Altitude Tape */}
          <div className="flex flex-col items-center gap-1">
            <span className="text-[8px] font-bold tracking-wider text-sky-300">ALT</span>
            <div className="relative w-2.5 h-24 rounded-full bg-zinc-900 border border-zinc-700 overflow-hidden flex flex-col justify-end">
              <div
                className="w-full bg-sky-400 transition-all duration-100"
                style={{
                  height: `${Math.min(100, Math.max(2, (hud.helicopter.altitudeAglM / 200) * 100))}%`,
                }}
              />
            </div>
            <span
              data-testid="heli-alt-agl"
              className="font-mono-tabular text-[10px] font-bold text-white leading-none"
            >
              {Math.round(hud.helicopter.altitudeAglM)}m
            </span>
          </div>

          <div className="space-y-1 text-[10px] font-mono-tabular min-w-[92px]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-400">STATUS</span>
              <span
                data-testid="heli-flight-status"
                className="font-bold uppercase text-sky-300"
              >
                {hud.helicopter.flightStatus.replace('_', ' ')}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-400">ROTOR</span>
              <span data-testid="heli-rotor-rpm" className="font-bold text-amber-300">
                {Math.round(hud.helicopter.rpmPct)}%
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-400">V/S</span>
              <span className="font-bold text-zinc-100">
                {hud.helicopter.verticalSpeedMs >= 0 ? '+' : ''}
                {hud.helicopter.verticalSpeedMs.toFixed(1)}m/s
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-400">HOVER</span>
              <span
                className={`font-bold ${
                  hud.helicopter.hoverAssist ? 'text-emerald-300' : 'text-zinc-400'
                }`}
              >
                {hud.helicopter.hoverAssist ? 'STAB' : 'FREE'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-400">COND</span>
              <span
                className={`font-bold ${
                  hud.helicopter.hullCondition > 60 ? 'text-emerald-300' : 'text-amber-300'
                }`}
              >
                {Math.round(hud.helicopter.hullCondition)}%
              </span>
            </div>
          </div>
        </div>
      )}

      {/* NASA X-43 HYPERSONIC AIRCRAFT TELEMETRY HUD */}
      {isAircraft && !hud.uiHidden && (
        <div
          data-testid="x43-flight-hud"
          className="fixed right-2.5 sm:right-3.5 top-1/2 -translate-y-1/2 z-20 pointer-events-none flex items-center gap-2 rounded-xl bg-zinc-950/90 border border-cyan-400/60 px-2.5 py-2 shadow-xl"
        >
          <div className="flex flex-col items-center gap-1">
            <span className="text-[8px] font-bold tracking-wider text-cyan-300">ALT</span>
            <div className="relative w-2.5 h-24 rounded-full bg-zinc-900 border border-zinc-700 overflow-hidden flex flex-col justify-end">
              <div
                className="w-full bg-cyan-400 transition-all duration-100"
                style={{
                  height: `${Math.min(100, Math.max(2, (hud.aircraft.altitudeAglM / 450) * 100))}%`,
                }}
              />
            </div>
            <span
              data-testid="x43-alt-agl"
              className="font-mono-tabular text-[10px] font-bold text-white leading-none"
            >
              {Math.round(hud.aircraft.altitudeAglM)}m
            </span>
          </div>

          <div className="space-y-1 text-[10px] font-mono-tabular min-w-[98px]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-400">MACH</span>
              <span data-testid="x43-mach-readout" className="font-bold text-cyan-300">
                M {hud.aircraft.mach.toFixed(2)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-400">THR</span>
              <span data-testid="x43-throttle-readout" className="font-bold text-amber-300">
                {Math.round(hud.aircraft.throttlePct)}%
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-400">V/S</span>
              <span className="font-bold text-zinc-100">
                {hud.aircraft.verticalSpeedMs >= 0 ? '+' : ''}
                {hud.aircraft.verticalSpeedMs.toFixed(0)}m/s
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-400">GEAR</span>
              <span
                className={`font-bold ${
                  hud.aircraft.landingGearDown ? 'text-amber-300' : 'text-emerald-300'
                }`}
              >
                {hud.aircraft.landingGearDown ? 'DOWN' : 'UP'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-400">STATUS</span>
              <span
                data-testid="x43-flight-status"
                className="font-bold uppercase text-sky-300"
              >
                {hud.aircraft.flightStatus.replace('_', ' ')}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* TOP-RIGHT FIXED UTILITY CONTROLS */}
      <div
        data-testid="hud-top-right-anchor"
        className={`${useUnifiedHud ? 'hidden' : ''} fixed top-2.5 sm:top-3.5 ${
          hudLayout.minimapCorner === 'top-right'
            ? 'left-2.5 sm:left-3.5'
            : 'right-2.5 sm:right-3.5'
        } z-20 max-w-[calc(100vw-204px)] sm:max-w-none flex flex-wrap items-center justify-end gap-1 sm:gap-1.5 pointer-events-auto`}
      >
        <div className={`flex flex-wrap items-center justify-end gap-1 sm:gap-1.5 transition-opacity ${hideVisualCls}`}>

          {hud.lightSpeed.authorized && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                tabIndex={-1}
                data-testid="hud-lightspeed-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  if (hud.lightSpeed.active) {
                    onDeactivateLightSpeed?.();
                  } else {
                    onActivateLightSpeed?.();
                  }
                }}
                className={`h-9 px-2.5 rounded-lg border text-[10px] font-bold tracking-wider flex items-center gap-1 cursor-pointer transition-colors ${
                  hud.lightSpeed.active
                    ? 'bg-cyan-500 text-zinc-950 border-cyan-300 shadow-[0_0_16px_rgba(34,211,238,0.45)]'
                    : 'bg-zinc-950/90 hover:bg-zinc-800 border-cyan-400/70 text-cyan-200'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{hud.lightSpeed.active ? 'LIGHT SPEED ON' : 'LIGHT SPEED'}</span>
              </button>

              {hud.lightSpeed.spaceTravelUnlocked && (
                <button
                  type="button"
                  tabIndex={-1}
                  data-testid="hud-space-travel-btn"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    if (hud.spaceTravel.active) {
                      onExitSpaceTravel?.();
                    } else {
                      onEnterSpaceTravel?.();
                    }
                  }}
                  className={`h-9 px-2.5 rounded-lg border text-[10px] font-bold tracking-wider flex items-center gap-1 cursor-pointer transition-colors ${
                    hud.spaceTravel.active
                      ? 'bg-violet-500 text-white border-violet-300'
                      : 'bg-zinc-950/90 hover:bg-zinc-800 border-violet-400/70 text-violet-200'
                  }`}
                >
                  <Orbit className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">
                    {hud.spaceTravel.active ? 'EXIT SPACE' : 'SPACE TRAVEL'}
                  </span>
                </button>
              )}
            </div>
          )}

          {hud.adminUnlocked && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleAdmin();
                }}
                aria-label="Toggle Admin Mode"
                className={`h-9 px-2 rounded-lg border text-[10px] font-bold tracking-wider flex items-center gap-1 cursor-pointer transition-colors ${
                  hud.adminEnabled
                    ? hud.adminSpeedTier === 'adminsss'
                      ? 'bg-rose-500 text-zinc-950 border-rose-300'
                      : hud.adminSpeedTier === 'admins'
                        ? 'bg-orange-500 text-zinc-950 border-orange-300'
                        : 'bg-amber-500 text-zinc-950 border-amber-300'
                    : 'bg-zinc-950/85 text-zinc-300 border-zinc-700 hover:border-zinc-500'
                }`}
              >
                <ShieldAlert className="w-3.5 h-3.5" />
                <span className="hidden lg:inline">
                  {hud.adminEnabled ? `${hud.horsepower.toLocaleString()} HP` : 'ADMIN OFF'}
                </span>
              </button>

              {hud.adminEnabled && (
                <div className="hidden md:flex items-center rounded-lg bg-zinc-950/90 border border-zinc-700/80 p-0.5 text-[10px] font-bold">
                  <button
                    type="button"
                    data-testid="hud-tier-admin"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onSelectAdminTier('admin');
                    }}
                    className={`px-2 py-1 rounded cursor-pointer ${
                      hud.adminSpeedTier === 'admin'
                        ? 'bg-amber-500 text-zinc-950'
                        : 'text-zinc-300 hover:text-white'
                    }`}
                  >
                    100K
                  </button>
                  <button
                    type="button"
                    data-testid="hud-tier-admins"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onSelectAdminTier('admins');
                    }}
                    className={`px-2 py-1 rounded cursor-pointer ${
                      hud.adminSpeedTier === 'admins'
                        ? 'bg-orange-500 text-zinc-950'
                        : 'text-zinc-300 hover:text-white'
                    }`}
                  >
                    1M AdminS
                  </button>
                  <button
                    type="button"
                    data-testid="hud-tier-adminsss"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onSelectAdminTier('adminsss');
                    }}
                    className={`px-2 py-1 rounded cursor-pointer ${
                      hud.adminSpeedTier === 'adminsss'
                        ? 'bg-rose-500 text-zinc-950'
                        : 'text-zinc-300 hover:text-white'
                    }`}
                  >
                    25K km/s
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Compact Music Control */}
          <div className="hidden 2xl:flex items-center gap-1 h-9 px-2 rounded-lg bg-zinc-950/85 border border-zinc-700/80 text-[11px] text-zinc-200">
            <Music className="w-3.5 h-3.5 text-sky-400" />
            <span className="max-w-[84px] truncate">{currentTrackName}</span>
            <button
              type="button"
              tabIndex={-1}
              aria-label={hud.musicPlaying ? 'Pause Music' : 'Play Music'}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMusicPlaying();
              }}
              className="p-1 rounded hover:bg-zinc-800 cursor-pointer"
            >
              {hud.musicPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
            </button>
          </div>

          <button
            type="button"
            tabIndex={-1}
            data-testid="hud-model-btn"
            aria-label="Open Speed Model Library"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenModels();
            }}
            className="h-8 px-2 sm:h-9 sm:px-2.5 rounded-lg bg-zinc-950/90 hover:bg-zinc-800 border border-sky-500/60 text-sky-200 flex items-center gap-1 text-[10px] font-bold tracking-wider cursor-pointer"
          >
            <Rocket className="w-3.5 h-3.5 text-sky-400" />
            <span className="hidden sm:inline">MODEL</span>
            {hud.activeModels.length > 0 && (
              <span className="px-1 rounded bg-sky-500 text-zinc-950 text-[9px] font-mono-tabular">
                {hud.activeModels.length}
              </span>
            )}
          </button>

          <button
            type="button"
            tabIndex={-1}
            data-testid="hud-mp-btn"
            aria-label="Open Multiplayer"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenMultiplayer();
            }}
            className={`h-8 px-2 sm:h-9 sm:px-2.5 rounded-lg border flex items-center gap-1 text-[10px] font-bold tracking-wider cursor-pointer ${
              hud.multiplayer.connected
                ? 'bg-emerald-950/90 border-emerald-400 text-emerald-200'
                : 'bg-zinc-950/90 hover:bg-zinc-800 border-zinc-700/80 text-zinc-200'
            }`}
          >
            <Users className="w-3.5 h-3.5 text-emerald-400" />
            <span className="hidden sm:inline">MP</span>
            {hud.multiplayer.connected && (
              <span className="px-1 rounded bg-emerald-400 text-zinc-950 text-[9px] font-mono-tabular">
                {hud.multiplayer.peersCount + 1}
              </span>
            )}
          </button>

          <button
            type="button"
            tabIndex={-1}
            data-testid="hud-settings-btn"
            aria-label="Open Settings"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenSettings();
            }}
            className="h-8 px-2 sm:h-9 sm:px-2.5 rounded-lg bg-zinc-950/90 hover:bg-zinc-800 border border-zinc-700/80 text-zinc-100 flex items-center gap-1.5 text-[10px] font-bold tracking-wider cursor-pointer"
          >
            <Sliders className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="hidden md:inline">SETTINGS</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            data-testid="camera-lock-btn"
            aria-label="Toggle Camera Lock"
            title="Lock Camera Angle (L)"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleCameraLock();
            }}
            className={`h-8 px-2 sm:h-9 rounded-lg border flex items-center gap-1 text-[10px] font-bold tracking-wider cursor-pointer transition-colors ${
              hud.cameraLocked
                ? 'bg-sky-500/25 border-sky-400 text-sky-200'
                : 'bg-zinc-950/85 hover:bg-zinc-800 border-zinc-700/80 text-zinc-300'
            }`}
          >
            {hud.cameraLocked ? (
              <Lock className="w-3.5 h-3.5 text-sky-300" />
            ) : (
              <Unlock className="w-3.5 h-3.5 text-zinc-400" />
            )}
            <span className="hidden xl:inline">{hud.cameraLocked ? 'LOCKED' : 'LOCK'}</span>
          </button>
          </div>

          <button
            type="button"
            tabIndex={-1}
            data-testid="hide-all-ui-btn"
            aria-label={hud.uiHidden ? 'Show All UI' : 'Hide All UI'}
            title={hud.uiHidden ? 'Show All UI (H)' : 'Hide All UI (H)'}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleUiHidden();
            }}
            className={`w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-zinc-950/85 hover:bg-zinc-800 border border-zinc-700/80 text-zinc-300 hover:text-white flex items-center justify-center cursor-pointer transition-opacity ${
              hud.uiHidden ? 'opacity-25 hover:opacity-100' : 'opacity-100'
            }`}
          >
            {hud.uiHidden ? <Eye className="w-3.5 h-3.5 text-sky-400" /> : <EyeOff className="w-3.5 h-3.5" />}
          </button>

          <div className={`flex items-center gap-1.5 transition-opacity ${hideVisualCls}`}>
            <button
              type="button"
              tabIndex={-1}
              aria-label="Pause Game"
              onClick={(e) => {
                e.currentTarget.blur();
                onPause();
              }}
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-zinc-950/85 hover:bg-zinc-800 border border-zinc-700/80 text-zinc-100 flex items-center justify-center cursor-pointer"
            >
              <Pause className="w-3.5 h-3.5" />
            </button>
          </div>
      </div>

      {/* BOTTOM ROW: Left Controls | Center Speedometer (KM/H) | Right Controls */}
      <div
        className={`${useUnifiedHud ? 'hidden' : ''} relative z-10 flex items-end justify-between gap-2 pb-0.5 ${
          hudLayout.swapSides ? 'flex-row-reverse' : ''
        }`}
      >
        {/* LEFT CONTROLS: Helicopter Joystick+Yaw OR Car Steering (Buttons / Joystick / Wheel) */}
        <div
          className={`flex-1 basis-0 flex items-end min-w-0 ${
            hudLayout.swapSides ? 'justify-end' : 'justify-start'
          }`}
        >
        <div
          className={`pointer-events-auto flex items-end gap-2 ${
            hudLayout.swapSides ? 'origin-bottom-right' : 'origin-bottom-left'
          }`}
          style={steeringScaleStyle}
        >
          {isAircraft ? (
            <div className="flex items-end gap-2">
              <HeliFlightJoystick
                onChange={(x, y) => onAircraftJoystick?.(x, y)}
                topLabel="PITCH"
                bottomLabel="STICK"
              />
              <div className="flex flex-col gap-1.5">
                <button
                  type="button"
                  data-testid="x43-yaw-left"
                  aria-label="Rudder Left"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    onAircraftYaw?.(true, false);
                  }}
                  onPointerUp={() => onAircraftYaw?.(false, false)}
                  onPointerCancel={() => onAircraftYaw?.(false, false)}
                  onLostPointerCapture={() => onAircraftYaw?.(false, false)}
                  className="touch-btn w-12 h-11 rounded-lg bg-zinc-950/88 border border-cyan-400/60 active:bg-cyan-500/30 text-cyan-200 flex items-center justify-center text-[10px] font-bold cursor-pointer select-none"
                >
                  YAW L
                </button>
                <button
                  type="button"
                  data-testid="x43-yaw-right"
                  aria-label="Rudder Right"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    onAircraftYaw?.(false, true);
                  }}
                  onPointerUp={() => onAircraftYaw?.(false, false)}
                  onPointerCancel={() => onAircraftYaw?.(false, false)}
                  onLostPointerCapture={() => onAircraftYaw?.(false, false)}
                  className="touch-btn w-12 h-11 rounded-lg bg-zinc-950/88 border border-cyan-400/60 active:bg-cyan-500/30 text-cyan-200 flex items-center justify-center text-[10px] font-bold cursor-pointer select-none"
                >
                  YAW R
                </button>
              </div>
            </div>
          ) : isHelicopter ? (
            <div className="flex items-end gap-2">
              <HeliFlightJoystick
                onChange={(x, y) => onHelicopterJoystick?.(x, y)}
              />
              <div className="flex flex-col gap-1.5">
                <button
                  type="button"
                  data-testid="heli-yaw-left"
                  aria-label="Yaw Left"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    onHelicopterYaw?.(true, false);
                  }}
                  onPointerUp={() => onHelicopterYaw?.(false, false)}
                  onPointerCancel={() => onHelicopterYaw?.(false, false)}
                  onLostPointerCapture={() => onHelicopterYaw?.(false, false)}
                  className="touch-btn w-12 h-11 rounded-lg bg-zinc-950/88 border border-sky-400/60 active:bg-sky-500/30 text-sky-200 flex items-center justify-center text-[10px] font-bold cursor-pointer select-none"
                >
                  YAW L
                </button>
                <button
                  type="button"
                  data-testid="heli-yaw-right"
                  aria-label="Yaw Right"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    onHelicopterYaw?.(false, true);
                  }}
                  onPointerUp={() => onHelicopterYaw?.(false, false)}
                  onPointerCancel={() => onHelicopterYaw?.(false, false)}
                  onLostPointerCapture={() => onHelicopterYaw?.(false, false)}
                  className="touch-btn w-12 h-11 rounded-lg bg-zinc-950/88 border border-sky-400/60 active:bg-sky-500/30 text-sky-200 flex items-center justify-center text-[10px] font-bold cursor-pointer select-none"
                >
                  YAW R
                </button>
              </div>
            </div>
          ) : hudLayout.joystickStyle === 'joystick' ? (
            <TouchSteeringJoystick
              sizeScale={hudLayout.joystickSize}
              onTouchInput={onTouchInput}
            />
          ) : hudLayout.joystickStyle === 'wheel' ? (
            <TouchSteeringWheel
              sizeScale={hudLayout.joystickSize}
              onTouchInput={onTouchInput}
            />
          ) : (
            <>
              <MultiTouchBtn
                label="Steer Left"
                action="left"
                onTouchInput={onTouchInput}
                className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl bg-zinc-950/85 border-2 border-zinc-600/80 active:border-amber-400 active:bg-amber-500/25 text-white flex flex-col items-center justify-center gap-0.5 shadow-lg"
              >
                <ArrowLeft className="w-6 h-6" />
                <span className="text-[9px] font-bold tracking-wider text-zinc-300">LEFT</span>
              </MultiTouchBtn>

              <MultiTouchBtn
                label="Steer Right"
                action="right"
                onTouchInput={onTouchInput}
                className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl bg-zinc-950/85 border-2 border-zinc-600/80 active:border-amber-400 active:bg-amber-500/25 text-white flex flex-col items-center justify-center gap-0.5 shadow-lg"
              >
                <ArrowRight className="w-6 h-6" />
                <span className="text-[9px] font-bold tracking-wider text-zinc-300">RIGHT</span>
              </MultiTouchBtn>
            </>
          )}
        </div>
        </div>

        {/* CENTER BOTTOM: Aircraft / Helicopter Flight Actions + Speedometer (KM/H) */}
        <div
          className={`shrink-0 flex flex-col items-center justify-end gap-1.5 transition-opacity ${hideVisualCls}`}
        >
          {isAircraft && (
            <div
              data-testid="x43-action-bar"
              className="pointer-events-auto flex items-center gap-1 rounded-lg bg-zinc-950/90 border border-cyan-400/55 p-1 shadow-lg"
            >
              <button
                type="button"
                tabIndex={-1}
                data-testid="x43-takeoff-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onTriggerAircraftTakeoff?.();
                }}
                className={`px-2 py-1 rounded text-[9px] font-bold tracking-wider flex items-center gap-1 cursor-pointer ${
                  hud.aircraft.autoTakeoff
                    ? 'bg-emerald-500 text-zinc-950'
                    : 'bg-zinc-900 hover:bg-zinc-800 text-emerald-300 border border-emerald-500/40'
                }`}
              >
                <Navigation className="w-2.5 h-2.5" />
                <span>TAKEOFF</span>
              </button>
              <button
                type="button"
                tabIndex={-1}
                data-testid="x43-land-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onTriggerAircraftLand?.();
                }}
                className={`px-2 py-1 rounded text-[9px] font-bold tracking-wider flex items-center gap-1 cursor-pointer ${
                  hud.aircraft.autoLand
                    ? 'bg-amber-500 text-zinc-950'
                    : 'bg-zinc-900 hover:bg-zinc-800 text-amber-300 border border-amber-500/40'
                }`}
              >
                <ArrowDown className="w-2.5 h-2.5" />
                <span>LAND</span>
              </button>
              <button
                type="button"
                tabIndex={-1}
                data-testid="x43-stability-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleAircraftStability?.();
                }}
                className={`px-2 py-1 rounded text-[9px] font-bold tracking-wider cursor-pointer border ${
                  hud.aircraft.stabilityAssist
                    ? 'bg-cyan-500/25 border-cyan-400 text-cyan-200'
                    : 'bg-zinc-900 border-zinc-700 text-zinc-400'
                }`}
              >
                LEVEL {hud.aircraft.stabilityAssist ? 'ON' : 'OFF'}
              </button>
              <button
                type="button"
                tabIndex={-1}
                data-testid="x43-engine-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleAircraftEngine?.();
                }}
                className={`px-2 py-1 rounded text-[9px] font-bold tracking-wider flex items-center gap-1 cursor-pointer border ${
                  hud.aircraft.engineRunning
                    ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                    : 'bg-zinc-900 border-zinc-700 text-zinc-300'
                }`}
              >
                <Power className="w-2.5 h-2.5" />
                <span>{hud.aircraft.engineRunning ? 'ENG ON' : 'ENG OFF'}</span>
              </button>
            </div>
          )}

          {isHelicopter && (
            <div
              data-testid="heli-action-bar"
              className="pointer-events-auto flex items-center gap-1 rounded-lg bg-zinc-950/90 border border-sky-400/50 p-1 shadow-lg"
            >
              <button
                type="button"
                tabIndex={-1}
                data-testid="heli-takeoff-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onTriggerHelicopterTakeoff?.();
                }}
                className={`px-2 py-1 rounded text-[9px] font-bold tracking-wider flex items-center gap-1 cursor-pointer ${
                  hud.helicopter.autoTakeoff
                    ? 'bg-emerald-500 text-zinc-950'
                    : 'bg-zinc-900 hover:bg-zinc-800 text-emerald-300 border border-emerald-500/40'
                }`}
              >
                <Navigation className="w-2.5 h-2.5" />
                <span>TAKEOFF</span>
              </button>
              <button
                type="button"
                tabIndex={-1}
                data-testid="heli-land-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onTriggerHelicopterLand?.();
                }}
                className={`px-2 py-1 rounded text-[9px] font-bold tracking-wider flex items-center gap-1 cursor-pointer ${
                  hud.helicopter.autoLand
                    ? 'bg-amber-500 text-zinc-950'
                    : 'bg-zinc-900 hover:bg-zinc-800 text-amber-300 border border-amber-500/40'
                }`}
              >
                <ArrowDown className="w-2.5 h-2.5" />
                <span>LAND</span>
              </button>
              <button
                type="button"
                tabIndex={-1}
                data-testid="heli-hover-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleHelicopterHover?.();
                }}
                className={`px-2 py-1 rounded text-[9px] font-bold tracking-wider cursor-pointer border ${
                  hud.helicopter.hoverAssist
                    ? 'bg-sky-500/25 border-sky-400 text-sky-200'
                    : 'bg-zinc-900 border-zinc-700 text-zinc-400'
                }`}
              >
                HOVER {hud.helicopter.hoverAssist ? 'ON' : 'OFF'}
              </button>
              <button
                type="button"
                tabIndex={-1}
                data-testid="heli-engine-btn"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleHelicopterEngine?.();
                }}
                className={`px-2 py-1 rounded text-[9px] font-bold tracking-wider flex items-center gap-1 cursor-pointer border ${
                  hud.helicopter.engineRunning
                    ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                    : 'bg-zinc-900 border-zinc-700 text-zinc-300'
                }`}
              >
                <Power className="w-2.5 h-2.5" />
                <span>{hud.helicopter.engineRunning ? 'ENG ON' : 'ENG OFF'}</span>
              </button>
            </div>
          )}

          {speedHudHidden ? (
            <button
              type="button"
              tabIndex={-1}
              data-testid="toggle-speed-hud"
              aria-label="Show Speed Panel"
              onClick={(e) => {
                e.currentTarget.blur();
                setSpeedHudHidden(false);
              }}
              className="pointer-events-auto h-9 px-3 rounded-lg bg-zinc-950/88 hover:bg-zinc-800 border border-zinc-700/85 text-zinc-200 text-[10px] font-semibold tracking-wider flex items-center gap-1.5 shadow-lg cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5 text-sky-400" />
              <span>SHOW SPEED</span>
            </button>
          ) : (
            <div
              data-testid="speed-info-panel"
              style={speedoCustomStyle}
              className={`relative pointer-events-auto origin-bottom rounded-xl border bg-zinc-950/88 flex flex-col items-center transition-opacity ${
                hud.cameraMode === 'cockpit'
                  ? 'px-2.5 py-1 min-w-[168px] sm:min-w-[198px]'
                  : 'px-2.5 py-1.5 min-w-[178px] sm:min-w-[218px]'
              } ${
                hud.thermalHeat > 0
                  ? 'border-orange-500/85 shadow-[0_0_22px_rgba(249,115,22,0.28)]'
                  : hud.isSupersonic
                    ? 'border-sky-400/85 shadow-[0_0_20px_rgba(56,189,248,0.25)]'
                    : hud.adminEnabled
                      ? 'border-amber-400/75 shadow-[0_0_20px_rgba(245,158,11,0.2)]'
                      : 'border-zinc-700/80'
              }`}
            >
              {cruiseOpen && (
                <div
                  data-testid="cruise-panel"
                  onKeyDown={(e) => e.stopPropagation()}
                  onKeyUp={(e) => e.stopPropagation()}
                  className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-[262px] sm:w-[290px] rounded-xl bg-zinc-950/95 border border-zinc-700 p-2.5 shadow-2xl z-30"
                >
                  <div className="flex items-center justify-between text-[11px] font-semibold text-zinc-200 mb-1.5">
                    <span className="flex items-center gap-1.5">
                      <Gauge className="w-3.5 h-3.5 text-sky-400" />
                      <span>Fixed Speed (0 – {maxAllowedSpeed.toLocaleString()})</span>
                    </span>
                    <button
                      type="button"
                      aria-label="Close Fixed Speed"
                      onClick={() => setCruiseOpen(false)}
                      className="text-zinc-400 hover:text-white cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      data-testid="cruise-speed-input"
                      min={0}
                      max={maxAllowedSpeed}
                      value={cruiseDraft}
                      onChange={(e) => setCruiseDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          applyCruiseValue(cruiseDraft);
                        } else if (e.key === 'Escape') {
                          setCruiseOpen(false);
                        }
                      }}
                      className="w-24 px-2 py-1 rounded-md bg-zinc-900 border border-zinc-700 text-white font-mono-tabular text-xs focus:outline-none focus:border-amber-400"
                    />
                    <button
                      type="button"
                      data-testid="cruise-apply-btn"
                      onClick={() => applyCruiseValue(cruiseDraft)}
                      className="flex-1 py-1 px-2 rounded-md bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-bold cursor-pointer"
                    >
                      SET
                    </button>
                    <button
                      type="button"
                      data-testid="cruise-clear-btn"
                      onClick={clearCruise}
                      className="py-1 px-2 rounded-md bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-semibold cursor-pointer"
                    >
                      OFF
                    </button>
                  </div>

                  <div className="grid grid-cols-4 gap-1 mt-1.5">
                    {presets.map((p) => (
                      <button
                        key={p}
                        type="button"
                        data-testid={`cruise-preset-${p}`}
                        onClick={() => applyCruiseValue(p)}
                        className={`py-1 px-1 rounded text-[10px] font-mono-tabular font-bold border cursor-pointer truncate ${
                          hud.cruiseTargetKmh === p
                            ? 'bg-sky-500/25 border-sky-400 text-sky-200'
                            : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:border-zinc-600'
                        }`}
                      >
                        {formatCompactSpeed(p)}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {maxSpeedLockOpen && (
                <div
                  data-testid="max-speed-lock-panel"
                  onKeyDown={(e) => e.stopPropagation()}
                  onKeyUp={(e) => e.stopPropagation()}
                  className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-[262px] sm:w-[298px] rounded-xl bg-zinc-950/95 border border-violet-400/70 p-2.5 shadow-2xl z-30"
                >
                  <div className="flex items-center justify-between text-[11px] font-semibold text-zinc-200 mb-1.5">
                    <span className="flex items-center gap-1.5 text-violet-300">
                      <Zap className="w-3.5 h-3.5" />
                      <span>Lock Speed (1 – {vehicleMaxCap.toLocaleString()} km/h)</span>
                    </span>
                    <button
                      type="button"
                      aria-label="Close Lock Max Speed"
                      onClick={() => setMaxSpeedLockOpen(false)}
                      className="text-zinc-400 hover:text-white cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {hud.lockedHp !== null && (
                    <div className="mb-1.5 px-2 py-1 rounded bg-violet-500/15 border border-violet-400/40 text-[10px] text-violet-200 font-semibold">
                      Kết hợp Lock HP ({formatCompactHp(hud.lockedHp)}) + Max Speed!
                    </div>
                  )}

                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      data-testid="max-speed-lock-input"
                      min={1}
                      max={vehicleMaxCap}
                      value={maxSpeedDraft}
                      onChange={(e) => setMaxSpeedDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          applyLockedMaxSpeedValue(maxSpeedDraft);
                        } else if (e.key === 'Escape') {
                          setMaxSpeedLockOpen(false);
                        }
                      }}
                      className="w-24 px-2 py-1 rounded-md bg-zinc-900 border border-zinc-700 text-white font-mono-tabular text-xs focus:outline-none focus:border-violet-400"
                    />
                    <button
                      type="button"
                      data-testid="max-speed-lock-apply-btn"
                      onClick={() => applyLockedMaxSpeedValue(maxSpeedDraft)}
                      className="flex-1 py-1 px-2 rounded-md bg-violet-500 hover:bg-violet-400 text-white text-xs font-bold cursor-pointer"
                    >
                      LOCK SPEED
                    </button>
                    <button
                      type="button"
                      data-testid="max-speed-lock-clear-btn"
                      onClick={clearLockedMaxSpeed}
                      className="py-1 px-2 rounded-md bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-semibold cursor-pointer"
                    >
                      OFF
                    </button>
                  </div>

                  <div className="grid grid-cols-4 gap-1 mt-1.5">
                    {maxSpeedPresets.map((spdVal) => (
                      <button
                        key={spdVal}
                        type="button"
                        onClick={() => applyLockedMaxSpeedValue(spdVal)}
                        className={`py-1 px-1 rounded text-[10px] font-mono-tabular font-bold border cursor-pointer truncate ${
                          hud.lockedMaxSpeedKmh === spdVal
                            ? 'bg-violet-500/25 border-violet-400 text-violet-200'
                            : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:border-zinc-600'
                        }`}
                      >
                        {formatCompactSpeed(spdVal)}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {hpLockOpen && (
                <div
                  data-testid="hp-lock-panel"
                  onKeyDown={(e) => e.stopPropagation()}
                  onKeyUp={(e) => e.stopPropagation()}
                  className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-[262px] sm:w-[290px] rounded-xl bg-zinc-950/95 border border-rose-500/60 p-2.5 shadow-2xl z-30"
                >
                  <div className="flex items-center justify-between text-[11px] font-semibold text-zinc-200 mb-1.5">
                    <span className="flex items-center gap-1.5 text-rose-300">
                      <Heart className="w-3.5 h-3.5" />
                      <span>Lock Horsepower (HP)</span>
                    </span>
                    <button
                      type="button"
                      aria-label="Close Lock HP"
                      onClick={() => setHpLockOpen(false)}
                      className="text-zinc-400 hover:text-white cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {hud.lockedMaxSpeedKmh !== null && (
                    <div className="mb-1.5 px-2 py-1 rounded bg-violet-500/15 border border-violet-400/40 text-[10px] text-violet-200 font-semibold">
                      Kết hợp Max Speed ({formatCompactSpeed(hud.lockedMaxSpeedKmh)}) + Lock HP!
                    </div>
                  )}

                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      data-testid="hp-lock-input"
                      min={1}
                      value={hpDraft}
                      onChange={(e) => setHpDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          applyLockedHpValue(hpDraft);
                        } else if (e.key === 'Escape') {
                          setHpLockOpen(false);
                        }
                      }}
                      className="w-24 px-2 py-1 rounded-md bg-zinc-900 border border-zinc-700 text-white font-mono-tabular text-xs focus:outline-none focus:border-rose-400"
                    />
                    <button
                      type="button"
                      data-testid="hp-lock-apply-btn"
                      onClick={() => applyLockedHpValue(hpDraft)}
                      className="flex-1 py-1 px-2 rounded-md bg-rose-500 hover:bg-rose-400 text-white text-xs font-bold cursor-pointer"
                    >
                      LOCK HP
                    </button>
                    <button
                      type="button"
                      data-testid="hp-lock-clear-btn"
                      onClick={clearLockedHp}
                      className="py-1 px-2 rounded-md bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-semibold cursor-pointer"
                    >
                      OFF
                    </button>
                  </div>

                  <div className="grid grid-cols-4 gap-1 mt-1.5">
                    {[10000, 50000, 500000, 10000000].map((hpVal) => (
                      <button
                        key={hpVal}
                        type="button"
                        onClick={() => applyLockedHpValue(hpVal)}
                        className={`py-1 px-1 rounded text-[10px] font-mono-tabular font-bold border cursor-pointer truncate ${
                          hud.lockedHp === hpVal
                            ? 'bg-rose-500/25 border-rose-400 text-rose-200'
                            : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:border-zinc-600'
                        }`}
                      >
                        {hpVal >= 1_000_000 ? `${hpVal / 1_000_000}M` : `${hpVal / 1000}K`}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Compact Controls Row */}
              <div className="w-full flex items-center justify-between gap-1 mb-0.5">
                <div translate="no" className="notranslate flex items-center gap-1">
                  {bothLocksCombined ? (
                    <span
                      key="combined-lock-badge"
                      data-testid="combined-lock-badge"
                      className="px-1 py-0.5 rounded bg-gradient-to-r from-violet-500/30 to-rose-500/30 border border-violet-300/70 text-[8px] font-bold tracking-wider text-violet-100 uppercase"
                    >
                      {`${formatCompactSpeed(hud.lockedMaxSpeedKmh!)}+${formatCompactHp(hud.lockedHp!)}`}
                    </span>
                  ) : (
                    <>
                      {hud.isSupersonic ? (
                        <span
                          key="badge-supersonic"
                          data-testid="badge-supersonic"
                          className="px-1 py-0.5 rounded bg-sky-500/20 border border-sky-400/60 text-[8px] font-bold tracking-wider text-sky-300 flex items-center gap-0.5"
                        >
                          <Zap className="w-2.5 h-2.5" />
                          <span>M1+</span>
                        </span>
                      ) : null}
                      {hud.thermalHeat > 0 ? (
                        <span
                          key="badge-thermal"
                          data-testid="badge-thermal"
                          className={`px-1 py-0.5 rounded border text-[8px] font-bold tracking-wider ${
                            hud.speedKmh >= 3600000
                              ? 'bg-rose-500/25 border-rose-400/70 text-rose-300'
                              : 'bg-orange-500/25 border-orange-400/70 text-orange-300'
                          }`}
                        >
                          <span>
                            {hud.speedKmh >= 3600000
                              ? 'SSS+'
                              : hud.speedKmh >= 98000
                                ? 'WARP'
                                : hud.speedKmh >= 80000
                                  ? 'VORTEX'
                                  : hud.speedKmh >= 50000
                                    ? 'PLASMA'
                                    : 'HEAT'}
                          </span>
                        </span>
                      ) : null}
                      {!hud.isSupersonic && hud.thermalHeat === 0 ? (
                        <span
                          key="badge-hp"
                          className="text-[9px] font-semibold tracking-wider uppercase text-zinc-400 flex items-center gap-1"
                        >
                          {hud.graphicsPreset === 'ultra' ? (
                            <span
                              key="badge-ultra"
                              data-testid="badge-ultra"
                              className="px-1 py-0.5 rounded bg-amber-500/20 border border-amber-400/60 text-[8px] font-bold text-amber-300"
                            >
                              <span>ULTRA</span>
                            </span>
                          ) : null}
                          <span className="truncate max-w-[78px]">
                            {`${hud.horsepower.toLocaleString()} HP`}
                          </span>
                        </span>
                      ) : null}
                    </>
                  )}
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="cruise-toggle-btn"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      setHpLockOpen(false);
                      setMaxSpeedLockOpen(false);
                      setCruiseOpen((prev) => !prev);
                    }}
                    className={`px-1.5 py-0.5 rounded text-[9px] font-bold tracking-wider border flex items-center gap-0.5 cursor-pointer ${
                      hud.cruiseTargetKmh !== null
                        ? 'bg-sky-500/25 border-sky-400 text-sky-200'
                        : 'bg-zinc-900 border-zinc-700 text-zinc-300 hover:border-amber-400'
                    }`}
                  >
                    <Gauge className="w-2.5 h-2.5" />
                    <span>
                      {hud.cruiseTargetKmh !== null
                        ? formatCompactSpeed(hud.cruiseTargetKmh)
                        : 'LOCK'}
                    </span>
                  </button>
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="max-speed-lock-toggle-btn"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      setCruiseOpen(false);
                      setHpLockOpen(false);
                      setMaxSpeedLockOpen((prev) => !prev);
                    }}
                    className={`px-1.5 py-0.5 rounded text-[9px] font-bold tracking-wider border flex items-center gap-0.5 cursor-pointer ${
                      hud.lockedMaxSpeedKmh !== null
                        ? 'bg-violet-500/25 border-violet-400 text-violet-200'
                        : 'bg-zinc-900 border-zinc-700 text-zinc-300 hover:border-violet-400'
                    }`}
                  >
                    <Zap className="w-2.5 h-2.5" />
                    <span>
                      {hud.lockedMaxSpeedKmh !== null
                        ? formatCompactSpeed(hud.lockedMaxSpeedKmh)
                        : 'SPD'}
                    </span>
                  </button>
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="hp-lock-toggle-btn"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      setCruiseOpen(false);
                      setMaxSpeedLockOpen(false);
                      setHpLockOpen((prev) => !prev);
                    }}
                    className={`px-1.5 py-0.5 rounded text-[9px] font-bold tracking-wider border flex items-center gap-0.5 cursor-pointer ${
                      hud.lockedHp !== null
                        ? 'bg-rose-500/25 border-rose-400 text-rose-200'
                        : 'bg-zinc-900 border-zinc-700 text-zinc-300 hover:border-rose-400'
                    }`}
                  >
                    <Heart className="w-2.5 h-2.5" />
                    <span>
                      {hud.lockedHp !== null ? formatCompactHp(hud.lockedHp) : 'HP'}
                    </span>
                  </button>
                  <button
                    type="button"
                    tabIndex={-1}
                    data-testid="toggle-speed-hud"
                    aria-label="Hide Speed Panel"
                    onClick={(e) => {
                      e.currentTarget.blur();
                      setCruiseOpen(false);
                      setMaxSpeedLockOpen(false);
                      setHpLockOpen(false);
                      setSpeedHudHidden(true);
                    }}
                    className="p-0.5 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-400 hover:text-zinc-100 cursor-pointer"
                  >
                    <EyeOff className="w-2.5 h-2.5" />
                  </button>
                </div>
              </div>

              {/* RPM Bar */}
              <div className="w-full h-1 rounded-full bg-zinc-800 overflow-hidden mb-1">
                <div
                  className={`h-full ${
                    hud.thermalHeat > 0
                      ? 'bg-orange-500'
                      : hud.isSupersonic
                        ? 'bg-sky-300'
                        : hud.adminEnabled
                          ? 'bg-amber-400'
                          : rpmPct > 86
                            ? 'bg-red-500'
                            : 'bg-sky-400'
                  }`}
                  style={{ width: `${rpmPct}%` }}
                />
              </div>

              {/* Essential Speed + Gear */}
              <div className="flex items-baseline justify-center gap-2 w-full">
                <span className="font-display text-sm sm:text-base font-bold text-amber-400 tabular-nums leading-none">
                  {hud.spaceTravel.active
                    ? 'WARP'
                    : isAircraft || isHelicopter
                      ? gearLabel
                      : `G${gearLabel}`}
                </span>
                <div className="flex items-baseline gap-1">
                  <span
                    data-testid="hud-speed"
                    className={`font-display font-bold tracking-tight tabular-nums leading-none text-xl sm:text-2xl ${
                      hud.lightSpeed.active
                        ? 'text-cyan-200'
                        : hud.vehicleId === 'sam_set'
                          ? 'text-yellow-300'
                          : hud.speedKmh >= 3600000
                            ? 'text-rose-200'
                            : hud.thermalHeat > 0
                              ? 'text-orange-200'
                              : hud.isSupersonic
                                ? 'text-sky-100'
                                : 'text-white'
                    }`}
                  >
                    {showPrimaryKms
                      ? (hud.speedKmh / 3600).toLocaleString(undefined, { maximumFractionDigits: 2 })
                      : hud.speedKmh.toLocaleString()}
                  </span>
                  <span data-testid="hud-speed-unit" className="text-[9px] font-bold tracking-wider text-zinc-400">
                    {showPrimaryKms ? 'KM/S' : 'KM/H'}
                  </span>
                </div>
              </div>
              {(speedUnit !== 'auto' ||
                hud.lightSpeed.active ||
                hud.speedKmh >= 3600 ||
                hud.vehicleId === 'sam_set' ||
                (hud.adminEnabled && hud.adminSpeedTier === 'adminsss')) && (
                <div
                  data-testid="hud-speed-kms"
                  className="text-[9px] font-mono-tabular font-bold text-rose-300 tracking-wider leading-tight mt-0.5"
                >
                  {showPrimaryKms
                    ? `${hud.speedKmh.toLocaleString()} KM/H`
                    : `${(hud.speedKmh / 3600).toLocaleString(undefined, { maximumFractionDigits: 2 })} KM/S`}
                </div>
              )}

              {/* Nitro / Turbine / Scramjet Bar */}
              <div className="w-full mt-1 flex items-center gap-1.5">
                <span className="text-[8px] font-bold text-cyan-300 tracking-wider whitespace-nowrap">
                  {isAircraft
                    ? 'SCRAM'
                    : isHelicopter
                      ? 'TURB'
                      : `N2O L${hud.nitroLevel ?? 1}`}
                </span>
                <div className="flex-1 h-1.5 rounded-full bg-zinc-800 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-75 ${hud.nitroActive ? 'bg-amber-400' : 'bg-cyan-400'}`}
                    style={{ width: `${isAircraft || isHelicopter ? rpmPct : hud.nitroEnergy}%` }}
                  />
                </div>
                {!isAircraft && !isHelicopter && (
                  <span className="text-[7.5px] font-mono-tabular text-zinc-400 whitespace-nowrap">
                    {hud.nitroRawEnergy ?? Math.round((hud.nitroEnergy / 100) * 1000)}
                  </span>
                )}
              </div>
            </div>
          )}
        </div>

        {/* RIGHT CONTROLS: Aircraft / Helicopter Controls OR Car Pedals */}
        <div
          className={`flex-1 basis-0 flex items-end min-w-0 ${
            hudLayout.swapSides ? 'justify-start' : 'justify-end'
          }`}
        >
        <div
          className={`pointer-events-auto flex flex-col gap-1.5 ${
            hudLayout.swapSides ? 'items-start origin-bottom-left' : 'items-end origin-bottom-right'
          }`}
          style={pedalsScaleStyle}
        >
          {isAircraft ? (
            <>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  data-testid="cam-cycle-btn"
                  aria-label="Camera View"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onCycleCamera();
                  }}
                  className="touch-btn h-10 px-2.5 rounded-lg bg-zinc-950/88 border border-zinc-600/80 active:bg-zinc-800 text-zinc-100 flex items-center gap-1 text-[10px] font-bold tracking-wider cursor-pointer uppercase"
                >
                  <Camera className="w-3.5 h-3.5 text-sky-400" />
                  <span>{hud.cameraMode}</span>
                </button>
                <button
                  type="button"
                  data-testid="x43-boost-btn"
                  aria-label="Scramjet Overdrive"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    onAircraftBoost?.(true);
                  }}
                  onPointerUp={() => onAircraftBoost?.(false)}
                  onPointerCancel={() => onAircraftBoost?.(false)}
                  onLostPointerCapture={() => onAircraftBoost?.(false)}
                  className="touch-btn h-10 px-2.5 rounded-lg bg-cyan-950/90 border border-cyan-400/75 active:bg-cyan-500 active:text-zinc-950 text-cyan-200 flex items-center gap-1 text-[10px] font-bold tracking-wider cursor-pointer select-none"
                >
                  <Flame className="w-3.5 h-3.5" />
                  <span>SCRAMJET</span>
                </button>
              </div>
              <div className="flex items-end gap-1.5">
                <button
                  type="button"
                  data-testid="x43-throttle-down-btn"
                  aria-label="Decrease Throttle"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    onAircraftThrottle?.(false, true);
                  }}
                  onPointerUp={() => onAircraftThrottle?.(false, false)}
                  onPointerCancel={() => onAircraftThrottle?.(false, false)}
                  onLostPointerCapture={() => onAircraftThrottle?.(false, false)}
                  className="touch-btn w-12 h-14 sm:w-14 sm:h-16 rounded-xl bg-red-950/90 border-2 border-red-500/80 active:bg-red-500 active:text-white text-red-200 flex flex-col items-center justify-center gap-0.5 text-[9px] font-bold tracking-wider shadow-lg cursor-pointer select-none"
                >
                  <span className="text-sm font-display">THR -</span>
                  <span>BRAKE</span>
                </button>
                <button
                  type="button"
                  data-testid="x43-descend-btn"
                  aria-label="Dive Aircraft"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    onAircraftVertical?.(false, true);
                  }}
                  onPointerUp={() => onAircraftVertical?.(false, false)}
                  onPointerCancel={() => onAircraftVertical?.(false, false)}
                  onLostPointerCapture={() => onAircraftVertical?.(false, false)}
                  className="touch-btn w-12 h-14 sm:w-14 sm:h-16 rounded-xl bg-amber-950/90 border-2 border-amber-400/80 active:bg-amber-500 active:text-zinc-950 text-amber-200 flex flex-col items-center justify-center gap-0.5 text-[9px] font-bold tracking-wider shadow-lg cursor-pointer select-none"
                >
                  <ArrowDown className="w-4 h-4" />
                  <span>DIVE</span>
                </button>
                <button
                  type="button"
                  data-testid="x43-ascend-btn"
                  aria-label="Climb Aircraft"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    onAircraftVertical?.(true, false);
                  }}
                  onPointerUp={() => onAircraftVertical?.(false, false)}
                  onPointerCancel={() => onAircraftVertical?.(false, false)}
                  onLostPointerCapture={() => onAircraftVertical?.(false, false)}
                  className="touch-btn w-12 h-14 sm:w-14 sm:h-16 rounded-xl bg-sky-950/90 border-2 border-sky-400/80 active:bg-sky-500 active:text-zinc-950 text-sky-200 flex flex-col items-center justify-center gap-0.5 text-[9px] font-bold tracking-wider shadow-lg cursor-pointer select-none"
                >
                  <ArrowUp className="w-4 h-4" />
                  <span>CLIMB</span>
                </button>
                <button
                  type="button"
                  data-testid="x43-throttle-up-btn"
                  aria-label="Increase Throttle"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    onAircraftThrottle?.(true, false);
                  }}
                  onPointerUp={() => onAircraftThrottle?.(false, false)}
                  onPointerCancel={() => onAircraftThrottle?.(false, false)}
                  onLostPointerCapture={() => onAircraftThrottle?.(false, false)}
                  className="touch-btn w-14 h-16 sm:w-16 sm:h-20 rounded-xl bg-emerald-950/90 border-2 border-emerald-400/85 active:bg-emerald-500 active:text-zinc-950 text-emerald-200 flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold tracking-wider shadow-lg cursor-pointer select-none"
                >
                  <span className="text-sm font-display">THR +</span>
                  <span>BOOST</span>
                </button>
              </div>
              <span className="text-[9px] font-mono-tabular text-zinc-400/85 tracking-wider pr-0.5">
                W/S Thr · A/D Roll · Space/X Alt · T Takeoff · G Land · V Level
              </span>
            </>
          ) : isHelicopter ? (
            <>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  data-testid="cam-cycle-btn"
                  aria-label="Camera View"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onCycleCamera();
                  }}
                  className="touch-btn h-10 px-2.5 rounded-lg bg-zinc-950/88 border border-zinc-600/80 active:bg-zinc-800 text-zinc-100 flex items-center gap-1 text-[10px] font-bold tracking-wider cursor-pointer uppercase"
                >
                  <Camera className="w-3.5 h-3.5 text-sky-400" />
                  <span>{hud.cameraMode}</span>
                </button>
                <button
                  type="button"
                  data-testid="heli-boost-btn"
                  aria-label="Helicopter Thrust Boost"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    onHelicopterBoost?.(true);
                  }}
                  onPointerUp={() => onHelicopterBoost?.(false)}
                  onPointerCancel={() => onHelicopterBoost?.(false)}
                  onLostPointerCapture={() => onHelicopterBoost?.(false)}
                  className="touch-btn h-10 px-2.5 rounded-lg bg-sky-950/90 border border-sky-400/75 active:bg-sky-500 active:text-zinc-950 text-sky-200 flex items-center gap-1 text-[10px] font-bold tracking-wider cursor-pointer select-none"
                >
                  <Flame className="w-3.5 h-3.5" />
                  <span>BOOST</span>
                </button>
              </div>
              <div className="flex items-end gap-2">
                <button
                  type="button"
                  data-testid="heli-descend-btn"
                  aria-label="Descend Helicopter"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    onHelicopterVertical?.(false, true);
                  }}
                  onPointerUp={() => onHelicopterVertical?.(false, false)}
                  onPointerCancel={() => onHelicopterVertical?.(false, false)}
                  onLostPointerCapture={() => onHelicopterVertical?.(false, false)}
                  className="touch-btn w-14 h-14 sm:w-16 sm:h-16 rounded-xl bg-amber-950/90 border-2 border-amber-400/80 active:bg-amber-500 active:text-zinc-950 text-amber-200 flex flex-col items-center justify-center gap-0.5 text-[9px] font-bold tracking-wider shadow-lg cursor-pointer select-none"
                >
                  <ArrowDown className="w-5 h-5" />
                  <span>DESC</span>
                </button>
                <button
                  type="button"
                  data-testid="heli-ascend-btn"
                  aria-label="Ascend Helicopter"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    onHelicopterVertical?.(true, false);
                  }}
                  onPointerUp={() => onHelicopterVertical?.(false, false)}
                  onPointerCancel={() => onHelicopterVertical?.(false, false)}
                  onLostPointerCapture={() => onHelicopterVertical?.(false, false)}
                  className="touch-btn w-14 h-16 sm:w-16 sm:h-20 rounded-xl bg-emerald-950/90 border-2 border-emerald-400/85 active:bg-emerald-500 active:text-zinc-950 text-emerald-200 flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold tracking-wider shadow-lg cursor-pointer select-none"
                >
                  <ArrowUp className="w-5 h-5" />
                  <span>ASC</span>
                </button>
              </div>
              <span className="text-[9px] font-mono-tabular text-zinc-400/85 tracking-wider pr-0.5">
                T Takeoff · G Land · V Hover · I Eng
              </span>
            </>
          ) : (
            <>
              <div className="flex items-center gap-1.5">
                {isSpecialForm && (
                  <button
                    type="button"
                    data-testid="form-jump-btn"
                    aria-label="Jump"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      onTriggerVehicleJump?.();
                    }}
                    className="h-10 px-2.5 rounded-lg bg-rose-950/90 border border-rose-400/80 active:bg-rose-500 active:text-white text-rose-200 flex items-center justify-center gap-1 text-[10px] font-bold tracking-wider cursor-pointer select-none"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                    <span>JUMP</span>
                  </button>
                )}
                <button
                  type="button"
                  data-testid="cam-cycle-btn"
                  aria-label="Camera View"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onCycleCamera();
                  }}
                  className="touch-btn h-10 px-2.5 rounded-lg bg-zinc-950/85 border border-zinc-600/80 active:bg-zinc-800 text-zinc-100 flex items-center gap-1 text-[10px] font-bold tracking-wider cursor-pointer uppercase"
                >
                  <Camera className="w-3.5 h-3.5 text-sky-400" />
                  <span>{hud.cameraMode}</span>
                </button>

                {hud.vehicleId === 'ssc_thrust' && (
                  <MultiTouchBtn
                    label="Rocket Boost"
                    action="rocketBoost"
                    onTouchInput={onTouchInput}
                    className="h-10 px-3 rounded-lg bg-gradient-to-r from-cyan-600/95 to-sky-500/95 border border-white/80 active:brightness-125 text-white flex items-center gap-1 text-[10px] font-black tracking-wider shadow-[0_0_20px_rgba(56,189,248,0.65)]"
                  >
                    <Rocket className="w-3.5 h-3.5" />
                    <span>ROCKET</span>
                  </MultiTouchBtn>
                )}

                {hud.vehicleId === 'the_flash' && (
                  <MultiTouchBtn
                    label="Speed Force"
                    action="speedForce"
                    onTouchInput={onTouchInput}
                    className={`h-10 px-3 rounded-lg border text-white flex items-center gap-1 text-[10px] font-black tracking-wider ${
                      hud.speedForceActive
                        ? 'bg-gradient-to-r from-red-600 to-amber-500 border-yellow-200 shadow-[0_0_24px_rgba(250,204,21,0.85)]'
                        : (hud.speedForceCooldownSec ?? 0) > 0
                          ? 'bg-zinc-900/90 border-zinc-600 text-zinc-400'
                          : 'bg-gradient-to-r from-red-700 to-amber-600 border-amber-300 shadow-[0_0_16px_rgba(239,68,68,0.6)]'
                    }`}
                  >
                    <Zap className="w-3.5 h-3.5" />
                    <span>
                      {hud.speedForceActive
                        ? `SF ${hud.speedForceRemainingSec?.toFixed(1)}s`
                        : (hud.speedForceCooldownSec ?? 0) > 0
                          ? `${Math.ceil(hud.speedForceCooldownSec ?? 0)}s`
                          : 'SPEED FORCE'}
                    </span>
                  </MultiTouchBtn>
                )}

                <MultiTouchBtn
                  label="Nitro Boost"
                  action="nitro"
                  onTouchInput={onTouchInput}
                  className="h-10 px-2.5 rounded-lg bg-sky-950/90 border border-sky-400/70 active:bg-sky-500 active:text-zinc-950 text-sky-200 flex items-center gap-1 text-[10px] font-bold tracking-wider"
                >
                  <Flame className="w-3.5 h-3.5" />
                  <span>NITRO</span>
                </MultiTouchBtn>

                <MultiTouchBtn
                  label="Drift"
                  action="drift"
                  onTouchInput={onTouchInput}
                  className="h-10 px-2.5 rounded-lg bg-amber-950/90 border-2 border-amber-400/90 active:bg-amber-400 active:text-zinc-950 text-amber-200 flex items-center gap-1 text-[10px] font-black tracking-wider shadow-[0_0_14px_rgba(245,158,11,0.35)]"
                >
                  <span>DRIFT</span>
                </MultiTouchBtn>

                <MultiTouchBtn
                  label="Handbrake"
                  action="handbrake"
                  onTouchInput={onTouchInput}
                  className="h-10 px-2 rounded-lg bg-zinc-950/85 border border-amber-500/70 active:bg-amber-500 active:text-zinc-950 text-amber-300 flex items-center justify-center text-[10px] font-bold tracking-wider"
                >
                  H-BRK
                </MultiTouchBtn>
              </div>

              <div className="flex items-end gap-1.5">
                <MultiTouchBtn
                  label="Reverse"
                  action="reverse"
                  onTouchInput={onTouchInput}
                  className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl bg-zinc-950/85 border-2 border-zinc-600/80 active:border-sky-400 active:bg-sky-500/25 text-zinc-200 flex flex-col items-center justify-center text-[9px] font-bold tracking-wider"
                >
                  <span className="text-sm font-display">R</span>
                  <span>REV</span>
                </MultiTouchBtn>

                <MultiTouchBtn
                  label="Brake"
                  action="brake"
                  onTouchInput={onTouchInput}
                  className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl bg-red-950/85 border-2 border-red-500/80 active:bg-red-500 active:text-white text-red-200 flex flex-col items-center justify-center text-[9px] font-bold tracking-wider"
                >
                  <span className="text-sm font-display">BRK</span>
                  <span>BRAKE</span>
                </MultiTouchBtn>

                <MultiTouchBtn
                  label="Accelerate"
                  action="accelerate"
                  onTouchInput={onTouchInput}
                  className="w-14 h-18 sm:w-16 sm:h-20 rounded-xl bg-emerald-950/90 border-2 border-emerald-400/85 active:bg-emerald-500 active:text-zinc-950 text-emerald-200 flex flex-col items-center justify-center text-[10px] font-bold tracking-wider shadow-lg"
                >
                  <span className="text-base font-display">GAS</span>
                  <span>ACCEL</span>
                </MultiTouchBtn>
              </div>
              <span className="text-[9px] font-mono-tabular text-zinc-400/85 tracking-wider pr-0.5">
                R + BRK = 1s STOP
              </span>
            </>
          )}
        </div>
        </div>
      </div>
    </div>
  );
});
