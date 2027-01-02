import { HudElementId, HudElementPlacement } from './types';

export interface HudElementMeta {
  id: HudElementId;
  label: string;
  group: 'controls' | 'telemetry' | 'utility';
  defaultPlacement: HudElementPlacement;
}

/**
 * Default positions aligned directly to the TRUE default DrivingHud (Screenshot 1):
 * Top-left: RADAR, RESET (fixed), DIST, TIMER, 1x (fixed), EXIT CAR (fixed), Refresh (fixed)
 * Top-right: Shield/MODEL/MP/SETTINGS/Lock/Hide (fixed), Pause
 * Bottom-left: LEFT, RIGHT
 * Bottom-center: Speed/Gear/HP/N2O panel
 * Bottom-right: CHASE, NITRO, DRIFT, H-BRK (fixed), R REV, BRK BRAKE, GAS ACCEL
 */
export const HUD_ELEMENT_METAS: HudElementMeta[] = [
  { id: 'steer_left', label: 'LEFT', group: 'controls', defaultPlacement: { xPct: 5, yPct: 88, scale: 1, opacity: 1, visible: true } },
  { id: 'steer_right', label: 'RIGHT', group: 'controls', defaultPlacement: { xPct: 12.5, yPct: 88, scale: 1, opacity: 1, visible: true } },
  { id: 'gas', label: 'GAS ACCEL', group: 'controls', defaultPlacement: { xPct: 95, yPct: 83, scale: 1, opacity: 1, visible: true } },
  { id: 'brake', label: 'BRK BRAKE', group: 'controls', defaultPlacement: { xPct: 87.5, yPct: 85, scale: 1, opacity: 1, visible: true } },
  { id: 'reverse', label: 'R REV', group: 'controls', defaultPlacement: { xPct: 80.5, yPct: 85, scale: 1, opacity: 1, visible: true } },
  { id: 'camera', label: 'CHASE', group: 'utility', defaultPlacement: { xPct: 71.5, yPct: 68, scale: 1, opacity: 1, visible: true } },
  { id: 'nitro', label: 'NITRO', group: 'controls', defaultPlacement: { xPct: 80.5, yPct: 68, scale: 1, opacity: 1, visible: true } },
  { id: 'drift', label: 'DRIFT', group: 'controls', defaultPlacement: { xPct: 88.5, yPct: 68, scale: 1, opacity: 1, visible: true } },
  { id: 'pause', label: 'PAUSE', group: 'utility', defaultPlacement: { xPct: 96, yPct: 8, scale: 1, opacity: 1, visible: true } },
  { id: 'minimap', label: 'RADAR', group: 'telemetry', defaultPlacement: { xPct: 5.5, yPct: 11, scale: 1, opacity: 1, visible: true } },
  { id: 'distance', label: 'DIST KM', group: 'telemetry', defaultPlacement: { xPct: 18.5, yPct: 10.5, scale: 1, opacity: 1, visible: true } },
  { id: 'timer', label: 'TIMER', group: 'telemetry', defaultPlacement: { xPct: 5.5, yPct: 24.5, scale: 1, opacity: 1, visible: true } },
  { id: 'speedometer', label: 'SPEED PANEL', group: 'telemetry', defaultPlacement: { xPct: 49.5, yPct: 88, scale: 1, opacity: 1, visible: true } },
  { id: 'gear', label: 'GEAR (G1)', group: 'telemetry', defaultPlacement: { xPct: 42, yPct: 73, scale: 1, opacity: 1, visible: true } },
  { id: 'hp', label: 'HP / LOCK', group: 'telemetry', defaultPlacement: { xPct: 50, yPct: 73, scale: 1, opacity: 1, visible: true } },
  { id: 'n2o', label: 'N2O BAR', group: 'telemetry', defaultPlacement: { xPct: 58, yPct: 73, scale: 1, opacity: 1, visible: true } },
];

export const ALL_HUD_ELEMENT_IDS: HudElementId[] = HUD_ELEMENT_METAS.map((m) => m.id);

export const HUD_DEFAULT_MAP: Record<HudElementId, HudElementPlacement> = HUD_ELEMENT_METAS.reduce(
  (acc, m) => {
    acc[m.id] = m.defaultPlacement;
    return acc;
  },
  {} as Record<HudElementId, HudElementPlacement>,
);

export function clampHudPlacement(p: HudElementPlacement): HudElementPlacement {
  return {
    xPct: Number.isFinite(p.xPct) ? Math.max(4, Math.min(96, p.xPct)) : 50,
    yPct: Number.isFinite(p.yPct) ? Math.max(5, Math.min(95, p.yPct)) : 50,
    scale: Number.isFinite(p.scale) ? Math.max(0.6, Math.min(1.6, p.scale)) : 1,
    opacity: Number.isFinite(p.opacity) ? Math.max(0.2, Math.min(1, p.opacity)) : 1,
    visible: typeof p.visible === 'boolean' ? p.visible : true,
  };
}

export function createDefaultHudElements(): Record<HudElementId, HudElementPlacement> {
  const out = {} as Record<HudElementId, HudElementPlacement>;
  for (const meta of HUD_ELEMENT_METAS) {
    out[meta.id] = { ...meta.defaultPlacement };
  }
  return out;
}

export function mergeHudElements(
  saved?: Partial<Record<HudElementId, HudElementPlacement>>,
): Record<HudElementId, HudElementPlacement> {
  const base = createDefaultHudElements();
  if (!saved) return base;
  for (const id of ALL_HUD_ELEMENT_IDS) {
    if (saved[id]) {
      base[id] = clampHudPlacement({ ...base[id], ...saved[id] });
    }
  }
  return base;
}

export function getHudPlacementStyle(
  placement: HudElementPlacement,
  opts?: {
    isEditor?: boolean;
    extraScale?: number;
    globalOpacity?: number;
  },
): {
  left: string;
  top: string;
  transform: string;
  opacity: number;
  display?: 'none';
} {
  const clamped = clampHudPlacement(placement);
  const scale = clamped.scale * (opts?.extraScale ?? 1);
  const baseOpacity = clamped.opacity * (opts?.globalOpacity ?? 1);
  if (!opts?.isEditor && !clamped.visible) {
    return {
      left: `${clamped.xPct}%`,
      top: `${clamped.yPct}%`,
      transform: `translate(-50%, -50%) scale(${scale})`,
      opacity: 0,
      display: 'none',
    };
  }
  return {
    left: `${clamped.xPct}%`,
    top: `${clamped.yPct}%`,
    transform: `translate(-50%, -50%) scale(${scale})`,
    opacity: clamped.visible ? Math.max(0.05, Math.min(1, baseOpacity)) : 0.28,
  };
}

/**
 * Computes a relative transform delta for the REAL default DrivingHud button/panel
 * so it stays pixel-identical to Screenshot 1 when untouched, and moves accurately
 * to where the user dragged/resized/hid it in HUD Layout Editor.
 */
export function getDefaultElementDeltaStyle(
  id: HudElementId,
  saved?: Partial<Record<HudElementId, HudElementPlacement>>,
  opts?: {
    extraScale?: number;
    globalOpacity?: number;
    uiHidden?: boolean;
  },
): {
  transform?: string;
  opacity?: number;
  display?: 'none';
} {
  const p = saved?.[id] ? clampHudPlacement(saved[id]!) : undefined;
  const def = HUD_DEFAULT_MAP[id];
  const extraScale = opts?.extraScale ?? 1;
  const globalOpacity = opts?.globalOpacity ?? 1;

  if (!p) {
    if (extraScale === 1 && globalOpacity === 1 && !opts?.uiHidden) return {};
    return {
      transform: extraScale !== 1 ? `scale(${extraScale})` : undefined,
      opacity: opts?.uiHidden ? 0 : globalOpacity,
    };
  }

  if (!p.visible) {
    return { opacity: 0, display: 'none' };
  }

  const dxVw = p.xPct - def.xPct;
  const dyVh = p.yPct - def.yPct;
  const effScale = p.scale * extraScale;
  const hasMove = Math.abs(dxVw) > 0.1 || Math.abs(dyVh) > 0.1;
  const hasScale = Math.abs(effScale - 1) > 0.01;
  const effOpacity = opts?.uiHidden ? 0 : Math.max(0.05, Math.min(1, p.opacity * globalOpacity));

  return {
    transform:
      hasMove || hasScale
        ? `translate(${dxVw.toFixed(2)}vw, ${dyVh.toFixed(2)}vh)${hasScale ? ` scale(${effScale.toFixed(3)})` : ''}`
        : undefined,
    opacity: effOpacity,
  };
}
