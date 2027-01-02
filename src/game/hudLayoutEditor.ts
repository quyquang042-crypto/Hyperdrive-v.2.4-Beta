import { HudElementId, HudElementPlacement } from './types';

export interface HudElementMeta {
  id: HudElementId;
  label: string;
  group: 'controls' | 'telemetry' | 'utility';
  defaultPlacement: HudElementPlacement;
}

export const HUD_ELEMENT_METAS: HudElementMeta[] = [
  { id: 'steer_left', label: 'Left', group: 'controls', defaultPlacement: { xPct: 8, yPct: 78, scale: 1, opacity: 0.9, visible: true } },
  { id: 'steer_right', label: 'Right', group: 'controls', defaultPlacement: { xPct: 20, yPct: 78, scale: 1, opacity: 0.9, visible: true } },
  { id: 'gas', label: 'Gas', group: 'controls', defaultPlacement: { xPct: 89, yPct: 74, scale: 1, opacity: 0.92, visible: true } },
  { id: 'brake', label: 'Brake', group: 'controls', defaultPlacement: { xPct: 78, yPct: 80, scale: 1, opacity: 0.9, visible: true } },
  { id: 'reverse', label: 'Reverse', group: 'controls', defaultPlacement: { xPct: 69, yPct: 84, scale: 0.95, opacity: 0.88, visible: true } },
  { id: 'nitro', label: 'Nitro', group: 'controls', defaultPlacement: { xPct: 89, yPct: 53, scale: 1, opacity: 0.9, visible: true } },
  { id: 'drift', label: 'Drift', group: 'controls', defaultPlacement: { xPct: 78, yPct: 61, scale: 1, opacity: 0.92, visible: true } },
  { id: 'camera', label: 'Camera', group: 'utility', defaultPlacement: { xPct: 82, yPct: 8, scale: 0.95, opacity: 0.88, visible: true } },
  { id: 'pause', label: 'Pause', group: 'utility', defaultPlacement: { xPct: 94, yPct: 8, scale: 0.95, opacity: 0.92, visible: true } },
  { id: 'minimap', label: 'Minimap', group: 'telemetry', defaultPlacement: { xPct: 10, yPct: 18, scale: 1, opacity: 0.92, visible: true } },
  { id: 'speedometer', label: 'Speedometer', group: 'telemetry', defaultPlacement: { xPct: 50, yPct: 85, scale: 1, opacity: 0.96, visible: true } },
  { id: 'distance', label: 'Distance', group: 'telemetry', defaultPlacement: { xPct: 50, yPct: 6, scale: 0.95, opacity: 0.9, visible: true } },
  { id: 'timer', label: 'Timer', group: 'telemetry', defaultPlacement: { xPct: 64, yPct: 6, scale: 0.95, opacity: 0.9, visible: true } },
  { id: 'gear', label: 'Gear', group: 'telemetry', defaultPlacement: { xPct: 60, yPct: 86, scale: 0.95, opacity: 0.95, visible: true } },
  { id: 'hp', label: 'HP', group: 'telemetry', defaultPlacement: { xPct: 40, yPct: 88, scale: 0.9, opacity: 0.9, visible: true } },
  { id: 'n2o', label: 'N2O Bar', group: 'telemetry', defaultPlacement: { xPct: 50, yPct: 94, scale: 1, opacity: 0.92, visible: true } },
];

export const ALL_HUD_ELEMENT_IDS: HudElementId[] = HUD_ELEMENT_METAS.map((m) => m.id);

export function clampHudPlacement(p: HudElementPlacement): HudElementPlacement {
  return {
    xPct: Number.isFinite(p.xPct) ? Math.max(4, Math.min(96, p.xPct)) : 50,
    yPct: Number.isFinite(p.yPct) ? Math.max(5, Math.min(95, p.yPct)) : 50,
    scale: Number.isFinite(p.scale) ? Math.max(0.6, Math.min(1.6, p.scale)) : 1,
    opacity: Number.isFinite(p.opacity) ? Math.max(0.2, Math.min(1, p.opacity)) : 0.9,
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

