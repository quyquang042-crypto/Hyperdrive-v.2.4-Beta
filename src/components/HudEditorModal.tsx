import React, { useCallback, useRef, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  Lock,
  LogOut,
  RefreshCw,
  Rocket,
  RotateCcw,
  Save,
  Shield,
  Sliders,
  SlidersHorizontal,
  Undo2,
  Users,
  X,
} from 'lucide-react';
import {
  clampHudPlacement,
  createDefaultHudElements,
  getHudPlacementStyle,
  HUD_ELEMENT_METAS,
  mergeHudElements,
} from '../game/hudLayoutEditor';
import { HudElementId, HudElementPlacement } from '../game/types';
import { DEFAULT_UNIFIED_HUD_SAMPLE, UnifiedHudElement } from './UnifiedHudElements';

interface HudEditorModalProps {
  initialElements?: Partial<Record<HudElementId, HudElementPlacement>>;
  onSave: (elements: Record<HudElementId, HudElementPlacement>) => boolean;
  onClose: () => void;
}

export const HudEditorModal: React.FC<HudEditorModalProps> = ({
  initialElements,
  onSave,
  onClose,
}) => {
  const savedSnapshotRef = useRef<Record<HudElementId, HudElementPlacement>>(
    mergeHudElements(initialElements),
  );
  const [elements, setElements] = useState<Record<HudElementId, HudElementPlacement>>(() =>
    mergeHudElements(initialElements),
  );
  const [selectedId, setSelectedId] = useState<HudElementId>('steer_left');
  const [previewMode, setPreviewMode] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{ ok: boolean; text: string } | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ id: HudElementId; pointerId: number } | null>(null);

  const selected = elements[selectedId];

  const updateSelected = useCallback(
    (patch: Partial<HudElementPlacement>) => {
      setElements((prev) => ({
        ...prev,
        [selectedId]: clampHudPlacement({ ...prev[selectedId], ...patch }),
      }));
      setStatusBanner(null);
    },
    [selectedId],
  );

  const handlePointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    const stage = stageRef.current;
    if (!drag || !stage || e.pointerId !== drag.pointerId) return;
    const rect = stage.getBoundingClientRect();
    const xPct = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100;
    const yPct = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 100;
    setElements((prev) => ({
      ...prev,
      [drag.id]: clampHudPlacement({ ...prev[drag.id], xPct, yPct }),
    }));
  }, []);

  const endDrag = useCallback(() => {
    dragRef.current = null;
  }, []);

  const handleReset = () => {
    setElements(createDefaultHudElements());
    setStatusBanner({ ok: true, text: 'Đã khôi phục bố cục HUD mặc định — nhấn SAVE để lưu.' });
  };

  const handleRestoreLastSaved = () => {
    setElements(mergeHudElements(savedSnapshotRef.current));
    setStatusBanner({ ok: true, text: 'Đã hoàn tác về bản lưu gần nhất.' });
  };

  const handleSave = () => {
    const normalized = mergeHudElements(elements);
    const saved = onSave(normalized);
    if (saved) {
      savedSnapshotRef.current = normalized;
      setElements(normalized);
      setStatusBanner({ ok: true, text: 'Đã lưu vị trí HUD! Tất cả nút mặc định (RESET, MODEL, MP, SETTINGS...) vẫn giữ nguyên.' });
    } else {
      setStatusBanner({
        ok: false,
        text: 'Không thể lưu vào bộ nhớ thiết bị! Vui lòng kiểm tra dung lượng.',
      });
    }
  };

  return (
    <div
      className="fixed inset-0 z-[120] flex flex-col bg-[#04080f] text-white"
      data-testid="hud-editor-modal"
    >
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-500/25 bg-[#070d17] px-3 py-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <SlidersHorizontal className="h-4 w-4 text-cyan-300 shrink-0" />
          <span className="font-display text-xs sm:text-sm font-black tracking-wider text-white whitespace-nowrap">
            CUSTOMIZE DEFAULT HUD
          </span>
          <span className="hidden md:inline text-[11px] font-medium text-slate-400 whitespace-nowrap">
            Giữ nguyên đầy đủ HUD mặc định · Kéo để chỉnh vị trí
          </span>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            data-testid="hud-editor-preview-btn"
            onClick={() => setPreviewMode((v) => !v)}
            className={`flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
              previewMode
                ? 'border-cyan-300 bg-cyan-400 text-slate-950'
                : 'border-cyan-500/40 bg-cyan-500/10 text-cyan-200 hover:bg-cyan-500/20'
            }`}
          >
            <Eye className="h-3.5 w-3.5" />
            <span>{previewMode ? 'EXIT PREVIEW' : 'PREVIEW'}</span>
          </button>

          <button
            type="button"
            data-testid="hud-editor-restore-btn"
            onClick={handleRestoreLastSaved}
            className="flex items-center gap-1 rounded-lg border border-white/15 bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Undo2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">CANCEL CHANGES</span>
          </button>

          <button
            type="button"
            data-testid="hud-editor-reset-btn"
            onClick={handleReset}
            className="flex items-center gap-1 rounded-lg border border-white/15 bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>RESET</span>
          </button>

          <button
            type="button"
            data-testid="hud-editor-save-btn"
            onClick={handleSave}
            className="flex items-center gap-1 rounded-lg bg-amber-500 hover:bg-amber-400 px-3 py-1.5 text-[11px] font-black text-slate-950 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Save className="h-3.5 w-3.5" />
            <span>SAVE</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-white/15 bg-slate-900 p-1.5 text-slate-300 hover:text-white cursor-pointer shrink-0"
            aria-label="Close HUD Editor"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {statusBanner && (
        <div
          data-testid="hud-editor-status"
          className={`px-3 py-1.5 text-[11px] font-semibold flex items-center gap-1.5 border-b shrink-0 ${
            statusBanner.ok
              ? 'bg-emerald-500/12 border-emerald-500/30 text-emerald-200'
              : 'bg-rose-500/15 border-rose-500/40 text-rose-200'
          }`}
        >
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>{statusBanner.text}</span>
        </div>
      )}

      {/* Stage matching Screenshot 1 default gameplay HUD 1:1 */}
      <div
        ref={stageRef}
        data-testid="hud-editor-stage"
        onPointerMove={handlePointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onPointerLeave={endDrag}
        className="relative flex-1 overflow-hidden bg-[radial-gradient(ellipse_at_center,_#132032_0%,_#060b14_75%,_#04070d_100%)]"
        style={{
          backgroundImage: previewMode
            ? undefined
            : 'linear-gradient(to right, rgba(56,189,248,0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(56,189,248,0.06) 1px, transparent 1px)',
          backgroundSize: '40px 40px',
        }}
      >
        {!previewMode && (
          <div className="pointer-events-none absolute inset-[2.5%] rounded-xl border border-dashed border-cyan-500/20" />
        )}

        {/* Fixed Default Utility Buttons (Always preserved in gameplay — shown as reference) */}
        <div className="pointer-events-none absolute top-[11%] left-[12.2%] -translate-x-1/2 -translate-y-1/2 opacity-65">
          <div className="h-[72px] w-11 bg-zinc-950/88 border border-dashed border-amber-400/50 text-zinc-100 flex flex-col items-center justify-center gap-1 rounded">
            <RotateCcw className="w-4 h-4 text-amber-400" />
            <span className="text-[8px] font-bold text-zinc-300">RESET</span>
          </div>
        </div>

        <div className="pointer-events-none absolute top-[24.5%] left-[13.5%] -translate-x-1/2 -translate-y-1/2 opacity-65">
          <div className="h-7 px-2 rounded-md bg-zinc-950/88 border border-dashed border-zinc-500/50 text-zinc-200 text-[9px] font-bold flex items-center gap-1">
            <Clock className="w-3 h-3 text-amber-400" />
            <span>1x</span>
          </div>
        </div>

        <div className="pointer-events-none absolute top-[36%] left-[10%] -translate-x-1/2 -translate-y-1/2 opacity-65 flex items-center gap-1">
          <div className="h-7 px-2.5 rounded-md bg-emerald-600/85 border border-emerald-400/60 text-white text-[9px] font-bold flex items-center gap-1">
            <LogOut className="w-3 h-3" />
            <span>EXIT CAR</span>
          </div>
          <div className="h-7 px-2 rounded-md bg-zinc-950/88 border border-zinc-600/60 text-zinc-200 text-[9px] font-bold flex items-center gap-1">
            <RefreshCw className="w-3 h-3 text-cyan-300" />
            <span>Refresh</span>
          </div>
        </div>

        <div className="pointer-events-none absolute top-[8%] right-[9%] -translate-y-1/2 opacity-70 flex items-center gap-1.5">
          <div className="w-8 h-8 rounded-lg bg-zinc-950/85 border border-dashed border-zinc-600/60 flex items-center justify-center text-zinc-300">
            <Shield className="w-3.5 h-3.5" />
          </div>
          <div className="h-8 px-2.5 rounded-lg bg-zinc-950/85 border border-dashed border-cyan-500/45 flex items-center gap-1 text-[10px] font-bold text-zinc-100">
            <Rocket className="w-3.5 h-3.5 text-cyan-300" />
            <span>MODEL</span>
          </div>
          <div className="h-8 px-2.5 rounded-lg bg-zinc-950/85 border border-dashed border-emerald-500/45 flex items-center gap-1 text-[10px] font-bold text-zinc-100">
            <Users className="w-3.5 h-3.5 text-emerald-300" />
            <span>MP</span>
          </div>
          <div className="h-8 px-2.5 rounded-lg bg-zinc-950/85 border border-dashed border-amber-500/45 flex items-center gap-1 text-[10px] font-bold text-zinc-100">
            <Sliders className="w-3.5 h-3.5 text-amber-300" />
            <span>SETTINGS</span>
          </div>
          <div className="w-8 h-8 rounded-lg bg-zinc-950/85 border border-dashed border-zinc-600/60 flex items-center justify-center text-zinc-300">
            <Lock className="w-3.5 h-3.5" />
          </div>
          <div className="w-8 h-8 rounded-lg bg-zinc-950/85 border border-dashed border-zinc-600/60 flex items-center justify-center text-zinc-300">
            <EyeOff className="w-3.5 h-3.5" />
          </div>
        </div>

        <div className="pointer-events-none absolute top-[68%] left-[96%] -translate-x-1/2 -translate-y-1/2 opacity-70">
          <div className="h-10 px-2 rounded-lg bg-zinc-950/85 border border-dashed border-amber-500/60 text-amber-300 flex items-center justify-center text-[10px] font-bold">
            H-BRK
          </div>
        </div>

        {HUD_ELEMENT_METAS.map((meta) => {
          const p = elements[meta.id];
          const isSel = meta.id === selectedId && !previewMode;
          if (previewMode && !p.visible) return null;
          // Keep sub-toggles subtle unless selected so center panel stays clean like Screenshot 1
          const isSubToggle = meta.id === 'gear' || meta.id === 'hp' || meta.id === 'n2o';
          if (previewMode && isSubToggle) return null;
          const placementStyle = getHudPlacementStyle(p, { isEditor: !previewMode });
          return (
            <div
              key={meta.id}
              data-testid={`hud-editor-item-${meta.id}`}
              style={{
                ...placementStyle,
                zIndex: isSel ? 40 : isSubToggle ? 15 : 22,
              }}
              onPointerDown={(e) => {
                if (previewMode) return;
                e.stopPropagation();
                (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                setSelectedId(meta.id);
                dragRef.current = { id: meta.id, pointerId: e.pointerId };
                setStatusBanner(null);
              }}
              className={`absolute select-none touch-none ${
                previewMode ? 'pointer-events-none' : 'cursor-grab active:cursor-grabbing'
              } ${
                isSel
                  ? 'rounded-xl ring-2 ring-amber-400 ring-offset-2 ring-offset-slate-950/70'
                  : !p.visible
                    ? 'rounded-xl ring-1 ring-dashed ring-rose-400/70'
                    : ''
              }`}
            >
              <UnifiedHudElement id={meta.id} data={DEFAULT_UNIFIED_HUD_SAMPLE} />
              {!previewMode && isSel && (
                <span className="pointer-events-none absolute -top-5 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 text-[9px] font-black uppercase tracking-wider whitespace-nowrap">
                  {meta.label}
                </span>
              )}
            </div>
          );
        })}
      </div>

      {/* Bottom Inspector Bar */}
      {!previewMode && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 bg-[#070d17] px-3 py-2 shrink-0">
          <div className="flex items-center gap-2.5 flex-wrap">
            <select
              aria-label="Select HUD element"
              data-testid="hud-editor-select"
              value={selectedId}
              onChange={(e) => setSelectedId(e.target.value as HudElementId)}
              className="rounded-lg bg-slate-900 border border-amber-400/50 px-2.5 py-1 text-[11px] font-bold text-amber-300 focus:outline-none"
            >
              {HUD_ELEMENT_METAS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>

            <span className="font-mono-tabular text-[11px] text-slate-400 whitespace-nowrap">
              X: {Math.round(selected.xPct)}% · Y: {Math.round(selected.yPct)}%
            </span>

            <button
              type="button"
              data-testid="hud-editor-visible-toggle"
              onClick={() => updateSelected({ visible: !selected.visible })}
              className={`flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold cursor-pointer whitespace-nowrap shrink-0 ${
                selected.visible
                  ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                  : 'border-rose-500/50 bg-rose-500/15 text-rose-300'
              }`}
            >
              {selected.visible ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
              <span>{selected.visible ? 'VISIBLE' : 'HIDDEN'}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-2 text-[11px] font-bold text-slate-300 whitespace-nowrap">
              <span>SIZE {Math.round(selected.scale * 100)}%</span>
              <input
                type="range"
                data-testid="hud-editor-size-slider"
                min={0.6}
                max={1.6}
                step={0.05}
                value={selected.scale}
                onChange={(e) => updateSelected({ scale: Number(e.target.value) })}
                className="w-28 accent-amber-400"
              />
            </label>
            <label className="flex items-center gap-2 text-[11px] font-bold text-slate-300 whitespace-nowrap">
              <span>OPACITY {Math.round(selected.opacity * 100)}%</span>
              <input
                type="range"
                data-testid="hud-editor-opacity-slider"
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
