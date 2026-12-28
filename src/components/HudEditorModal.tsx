import React, { useRef, useState } from 'react';
import { Eye, EyeOff, RotateCcw, Save, SlidersHorizontal, X } from 'lucide-react';
import {
  clampHudPlacement,
  createDefaultHudElements,
  HUD_ELEMENT_METAS,
  mergeHudElements,
} from '../game/hudLayoutEditor';
import { HudElementId, HudElementPlacement } from '../game/types';

interface HudEditorModalProps {
  initialElements?: Partial<Record<HudElementId, HudElementPlacement>>;
  onSave: (elements: Record<HudElementId, HudElementPlacement>) => void;
  onClose: () => void;
}

export const HudEditorModal: React.FC<HudEditorModalProps> = ({
  initialElements,
  onSave,
  onClose,
}) => {
  const [elements, setElements] = useState<Record<HudElementId, HudElementPlacement>>(() =>
    mergeHudElements(initialElements),
  );
  const [selectedId, setSelectedId] = useState<HudElementId>('drift');
  const [previewMode, setPreviewMode] = useState(false);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<HudElementId | null>(null);

  const selected = elements[selectedId];
  const selectedMeta = HUD_ELEMENT_METAS.find((m) => m.id === selectedId)!;

  const updateSelected = (patch: Partial<HudElementPlacement>) => {
    setElements((prev) => ({
      ...prev,
      [selectedId]: clampHudPlacement({ ...prev[selectedId], ...patch }),
    }));
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const dragId = dragRef.current;
    const stage = stageRef.current;
    if (!dragId || !stage) return;
    const rect = stage.getBoundingClientRect();
    const xPct = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100;
    const yPct = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 100;
    setElements((prev) => ({
      ...prev,
      [dragId]: clampHudPlacement({ ...prev[dragId], xPct, yPct }),
    }));
  };

  const handleReset = () => {
    setElements(createDefaultHudElements());
  };

  const handleSave = () => {
    onSave(elements);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[120] flex flex-col bg-zinc-950/95 text-white backdrop-blur-md"
      data-testid="hud-editor-modal"
    >
      {/* Top Toolbar */}
      <div className="flex items-center justify-between border-b border-amber-500/30 bg-zinc-900/90 px-4 py-2.5">
        <div className="flex items-center gap-2.5">
          <SlidersHorizontal className="h-4 w-4 text-amber-400" />
          <span className="text-sm font-black tracking-wider text-amber-400">
            HUD LAYOUT EDITOR
          </span>
          <span className="text-[11px] font-semibold text-zinc-400">
            Kéo thả trực tiếp · 16 thành phần
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPreviewMode((v) => !v)}
            className="flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-3 py-1.5 text-xs font-bold text-cyan-300 hover:bg-cyan-500/20"
          >
            <Eye className="h-3.5 w-3.5" />
            {previewMode ? 'EXIT PREVIEW' : 'PREVIEW'}
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs font-bold text-zinc-200 hover:bg-zinc-700"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            RESET
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-1.5 text-xs font-black text-zinc-950 hover:bg-amber-400"
          >
            <Save className="h-3.5 w-3.5" />
            SAVE
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-zinc-700 bg-zinc-900 p-1.5 text-zinc-300 hover:text-white"
            aria-label="Close HUD Editor"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Interactive 16:9 Stage */}
      <div className="relative flex-1 overflow-hidden p-3">
        <div
          ref={stageRef}
          onPointerMove={handlePointerMove}
          onPointerUp={() => { dragRef.current = null; }}
          onPointerLeave={() => { dragRef.current = null; }}
          className="relative h-full w-full overflow-hidden rounded-xl border border-zinc-700/80 bg-[radial-gradient(circle_at_center,_rgba(24,24,27,0.85)_0%,_rgba(9,9,11,0.98)_100%)]"
          style={{
            backgroundImage: previewMode
              ? undefined
              : 'linear-gradient(to right, rgba(255,255,255,0.04) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.04) 1px, transparent 1px)',
            backgroundSize: '36px 36px',
          }}
        >
          {/* Safe-area guides */}
          {!previewMode && (
            <div className="pointer-events-none absolute inset-[4%] rounded-lg border border-dashed border-amber-500/25" />
          )}

          {HUD_ELEMENT_METAS.map((meta) => {
            const p = elements[meta.id];
            const isSel = meta.id === selectedId && !previewMode;
            if (previewMode && !p.visible) return null;
            return (
              <button
                key={meta.id}
                type="button"
                onPointerDown={(e) => {
                  if (previewMode) return;
                  e.stopPropagation();
                  (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                  setSelectedId(meta.id);
                  dragRef.current = meta.id;
                }}
                style={{
                  left: `${p.xPct}%`,
                  top: `${p.yPct}%`,
                  transform: `translate(-50%, -50%) scale(${p.scale})`,
                  opacity: p.visible ? p.opacity : 0.25,
                }}
                className={`absolute select-none touch-none rounded-lg border px-3 py-1.5 text-[11px] font-black tracking-wide transition-colors ${
                  isSel
                    ? 'border-amber-400 bg-amber-500/30 text-amber-200 shadow-[0_0_16px_rgba(251,191,36,0.45)]'
                    : meta.group === 'controls'
                      ? 'border-cyan-500/50 bg-zinc-900/80 text-cyan-200'
                      : meta.group === 'telemetry'
                        ? 'border-emerald-500/40 bg-zinc-900/80 text-emerald-200'
                        : 'border-zinc-500/50 bg-zinc-900/80 text-zinc-200'
                }`}
              >
                {meta.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Bottom Inspector Bar */}
      {!previewMode && (
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-zinc-800 bg-zinc-900/95 px-4 py-2.5">
          <div className="flex items-center gap-3">
            <span className="rounded bg-amber-500/20 px-2 py-0.5 text-[11px] font-black text-amber-300">
              {selectedMeta.label.toUpperCase()}
            </span>
            <span className="text-[11px] text-zinc-400">
              X: {Math.round(selected.xPct)}% · Y: {Math.round(selected.yPct)}%
            </span>
            <button
              type="button"
              onClick={() => updateSelected({ visible: !selected.visible })}
              className={`flex items-center gap-1 rounded border px-2.5 py-1 text-[11px] font-bold ${
                selected.visible
                  ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                  : 'border-rose-500/50 bg-rose-500/15 text-rose-300'
              }`}
            >
              {selected.visible ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
              {selected.visible ? 'VISIBLE' : 'HIDDEN'}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-5">
            <label className="flex items-center gap-2 text-[11px] font-bold text-zinc-300">
              SIZE ({Math.round(selected.scale * 100)}%)
              <input
                type="range"
                min={0.6}
                max={1.6}
                step={0.05}
                value={selected.scale}
                onChange={(e) => updateSelected({ scale: Number(e.target.value) })}
                className="w-28 accent-amber-400"
              />
            </label>
            <label className="flex items-center gap-2 text-[11px] font-bold text-zinc-300">
              OPACITY ({Math.round(selected.opacity * 100)}%)
              <input
                type="range"
                min={0.2}
                max={1}
                step={0.05}
                value={selected.opacity}
                onChange={(e) => updateSelected({ opacity: Number(e.target.value) })}
                className="w-28 accent-cyan-400"
              />
            </label>
          </div>
        </div>
      )}
    </div>
  );
};
