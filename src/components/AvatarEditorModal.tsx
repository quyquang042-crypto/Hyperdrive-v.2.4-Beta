import React, { useEffect, useRef, useState } from 'react';
import { ImagePlus, RotateCcw, Save, Upload, X, ZoomIn } from 'lucide-react';
import {
  AVATAR_EXPORT_SIZE,
  computeAvatarCropRect,
  isValidAvatarMime,
  renderCompressedAvatarDataUrl,
} from '../game/avatarEditor';

interface AvatarEditorModalProps {
  currentCustomAvatarUrl?: string | null;
  fallbackTag: string;
  fallbackBgHex: string;
  fallbackFgHex: string;
  onSaveAvatar: (dataUrl: string | null) => void;
  onClose: () => void;
}

export const AvatarEditorModal: React.FC<AvatarEditorModalProps> = ({
  currentCustomAvatarUrl = null,
  fallbackTag,
  fallbackBgHex,
  fallbackFgHex,
  onSaveAvatar,
  onClose,
}) => {
  const [sourceUrl, setSourceUrl] = useState<string | null>(currentCustomAvatarUrl);
  const [zoom, setZoom] = useState(1);
  const [panX, setPanX] = useState(0);
  const [panY, setPanY] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [imageReadyCount, setImageReadyCount] = useState(0);

  const imgRef = useRef<HTMLImageElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const circlePreviewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragRef = useRef<{ active: boolean; lastX: number; lastY: number }>({
    active: false,
    lastX: 0,
    lastY: 0,
  });
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!sourceUrl) {
      imgRef.current = null;
      return;
    }
    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      imgRef.current = img;
      setImageReadyCount((c) => c + 1);
    };
    img.onerror = () => {
      if (cancelled) return;
      setErrorMsg('Không thể đọc file ảnh này. Hãy chọn PNG, JPEG hoặc WebP hợp lệ.');
    };
    img.src = sourceUrl;
    return () => {
      cancelled = true;
    };
  }, [sourceUrl]);

  useEffect(() => {
    const img = imgRef.current;
    const drawOnto = (canvas: HTMLCanvasElement | null) => {
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (!img || !sourceUrl) return;
      const w = img.naturalWidth || img.width || canvas.width;
      const h = img.naturalHeight || img.height || canvas.height;
      const rect = computeAvatarCropRect(w, h, { zoom, panX, panY });
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, rect.sx, rect.sy, rect.sWidth, rect.sHeight, 0, 0, canvas.width, canvas.height);
    };
    drawOnto(previewCanvasRef.current);
    drawOnto(circlePreviewCanvasRef.current);
  }, [sourceUrl, zoom, panX, panY, imageReadyCount]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    if (!isValidAvatarMime(file.type)) {
      setErrorMsg('Chỉ hỗ trợ ảnh PNG, JPEG hoặc WebP.');
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      setErrorMsg('Ảnh gốc quá lớn (tối đa 6 MB).');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setSourceUrl(reader.result);
        setZoom(1.1);
        setPanX(0);
        setPanY(0);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSave = () => {
    if (!imgRef.current || !sourceUrl) {
      onSaveAvatar(null);
      onClose();
      return;
    }
    const compressed = renderCompressedAvatarDataUrl(
      imgRef.current,
      { zoom, panX, panY },
      AVATAR_EXPORT_SIZE,
    );
    if (!compressed) {
      setErrorMsg('Không thể nén ảnh avatar. Vui lòng thử ảnh khác.');
      return;
    }
    onSaveAvatar(compressed);
    onClose();
  };

  const handleResetDefault = () => {
    setSourceUrl(null);
    setZoom(1);
    setPanX(0);
    setPanY(0);
    onSaveAvatar(null);
    onClose();
  };

  return (
    <div
      data-testid="avatar-editor-modal"
      className="fixed inset-0 z-50 bg-zinc-950/90 flex items-center justify-center p-3 sm:p-5"
      onKeyDown={(e) => e.stopPropagation()}
      onKeyUp={(e) => e.stopPropagation()}
    >
      <div className="w-full max-w-lg rounded-2xl bg-zinc-900 border border-zinc-800 overflow-hidden flex flex-col max-h-[90vh]">
        <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-800">
          <div className="flex items-center gap-2">
            <ImagePlus className="w-4 h-4 text-cyan-400" />
            <h3 className="font-display text-base font-bold text-white">Tùy chỉnh Avatar</h3>
          </div>
          <button
            type="button"
            aria-label="Close Avatar Editor"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-zinc-800 text-zinc-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4 overflow-y-auto custom-scroll text-xs">
          <div className="flex flex-col sm:flex-row items-center gap-4">
            {/* Interactive Square Crop Box */}
            <div className="relative">
              <div
                data-testid="avatar-crop-area"
                onPointerDown={(e) => {
                  if (!sourceUrl) return;
                  dragRef.current = { active: true, lastX: e.clientX, lastY: e.clientY };
                  try {
                    e.currentTarget.setPointerCapture(e.pointerId);
                  } catch {
                    // ignore
                  }
                }}
                onPointerMove={(e) => {
                  if (!dragRef.current.active) return;
                  const dx = e.clientX - dragRef.current.lastX;
                  const dy = e.clientY - dragRef.current.lastY;
                  dragRef.current.lastX = e.clientX;
                  dragRef.current.lastY = e.clientY;
                  setPanX((prev) => Math.max(-1, Math.min(1, prev + dx / 95)));
                  setPanY((prev) => Math.max(-1, Math.min(1, prev + dy / 95)));
                }}
                onPointerUp={() => {
                  dragRef.current.active = false;
                }}
                onPointerCancel={() => {
                  dragRef.current.active = false;
                }}
                className="w-48 h-48 rounded-xl bg-zinc-950 border border-zinc-700 overflow-hidden relative select-none touch-none cursor-grab active:cursor-grabbing flex items-center justify-center"
              >
                {sourceUrl ? (
                  <>
                    <canvas
                      ref={previewCanvasRef}
                      width={192}
                      height={192}
                      className="w-full h-full block"
                    />
                    <div className="pointer-events-none absolute inset-0 border-2 border-cyan-400/70 rounded-full" />
                  </>
                ) : (
                  <div className="flex flex-col items-center gap-2 text-zinc-500 p-4 text-center">
                    <Upload className="w-7 h-7 text-zinc-400" />
                    <span>Chọn ảnh PNG / JPG / WebP để cắt Avatar</span>
                  </div>
                )}
              </div>
              {sourceUrl && (
                <div className="text-[10px] text-zinc-400 text-center mt-1.5">
                  Kéo ảnh để căn chỉnh khung tròn
                </div>
              )}
            </div>

            {/* Live Circular Preview + Upload */}
            <div className="flex-1 flex flex-col items-center gap-3 w-full">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Xem trước trực tiếp
              </div>
              <div className="w-24 h-24 rounded-full border-2 border-amber-400/80 overflow-hidden flex items-center justify-center bg-zinc-950 shadow-lg">
                {sourceUrl ? (
                  <canvas
                    ref={circlePreviewCanvasRef}
                    width={96}
                    height={96}
                    data-testid="avatar-live-circle-preview"
                    className="w-full h-full block"
                  />
                ) : (
                  <span
                    className="w-full h-full flex items-center justify-center font-display font-bold text-2xl"
                    style={{ backgroundColor: fallbackBgHex, color: fallbackFgHex }}
                  >
                    {fallbackTag}
                  </span>
                )}
              </div>

              <input
                ref={fileInputRef}
                data-testid="avatar-file-input"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                data-testid="avatar-upload-btn"
                onClick={() => fileInputRef.current?.click()}
                className="w-full py-2 px-3 rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-white font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-cyan-400" />
                <span>Tải ảnh lên (PNG / JPEG / WebP)</span>
              </button>
            </div>
          </div>

          {/* Zoom Slider */}
          <div className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="flex items-center gap-1.5 text-zinc-300 font-semibold">
                <ZoomIn className="w-3.5 h-3.5 text-cyan-400" />
                <span>Thu phóng (Zoom)</span>
              </span>
              <span className="font-mono-tabular text-cyan-300 font-bold">{zoom.toFixed(2)}×</span>
            </div>
            <input
              type="range"
              data-testid="avatar-zoom-slider"
              min={1}
              max={3.5}
              step={0.05}
              disabled={!sourceUrl}
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
              className="w-full accent-cyan-400 cursor-pointer disabled:opacity-40"
            />
          </div>

          {errorMsg && (
            <div className="px-3 py-2 rounded-lg bg-rose-500/15 border border-rose-500/40 text-rose-200 text-[11px]">
              {errorMsg}
            </div>
          )}

          {/* Actions */}
          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              data-testid="avatar-reset-btn"
              onClick={handleResetDefault}
              className="px-3 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-200 font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Về mặc định</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-2 rounded-lg bg-zinc-950 hover:bg-zinc-800 border border-zinc-700 text-zinc-300 font-semibold cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                data-testid="avatar-save-btn"
                disabled={!sourceUrl}
                onClick={handleSave}
                className="px-4 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 disabled:opacity-40 text-zinc-950 font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Lưu Avatar</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
