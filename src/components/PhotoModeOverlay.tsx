import React, { useState } from 'react';
import { Camera, Download, Eye, EyeOff, X } from 'lucide-react';

interface PhotoModeOverlayProps {
  onCapture: () => string | null;
  onClose: () => void;
}

const PHOTO_FILTERS = [
  { id: 'none', label: 'Original', css: 'none' },
  { id: 'vivid', label: 'Vivid', css: 'saturate(1.4) contrast(1.12)' },
  { id: 'noir', label: 'Noir', css: 'grayscale(1) contrast(1.25)' },
  { id: 'sunset', label: 'Golden', css: 'sepia(0.28) saturate(1.35) brightness(1.04)' },
  { id: 'cyber', label: 'Cyber', css: 'hue-rotate(18deg) saturate(1.45) contrast(1.15)' },
] as const;

export const PhotoModeOverlay: React.FC<PhotoModeOverlayProps> = ({
  onCapture,
  onClose,
}) => {
  const [filterId, setFilterId] = useState<(typeof PHOTO_FILTERS)[number]['id']>('none');
  const [uiHidden, setUiHidden] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const activeFilter = PHOTO_FILTERS.find((f) => f.id === filterId) ?? PHOTO_FILTERS[0];

  const handleShot = () => {
    const dataUrl = onCapture();
    if (!dataUrl) {
      setSavedNotice('Không thể chụp ảnh (canvas bị khóa).');
      return;
    }
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `hyperdrive-v240-${Date.now()}.png`;
    a.click();
    setSavedNotice('Đã lưu ảnh PNG!');
    window.setTimeout(() => setSavedNotice(null), 2200);
  };

  return (
    <>
      <div
        className="pointer-events-none fixed inset-0 z-[80]"
        style={{ backdropFilter: activeFilter.css === 'none' ? undefined : activeFilter.css }}
      />
      <div className="fixed bottom-4 left-1/2 z-[90] flex -translate-x-1/2 items-center gap-2 rounded-xl border border-amber-500/40 bg-zinc-950/88 px-3 py-2 text-white backdrop-blur-md">
        {!uiHidden && (
          <>
            <Camera className="h-4 w-4 text-amber-400" />
            <div className="flex items-center gap-1">
              {PHOTO_FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFilterId(f.id)}
                  className={`rounded-md px-2 py-1 text-[11px] font-bold ${
                    filterId === f.id
                      ? 'bg-amber-500 text-zinc-950'
                      : 'bg-zinc-800/80 text-zinc-300 hover:bg-zinc-700'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={handleShot}
              className="flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-black text-zinc-950 hover:bg-cyan-400"
            >
              <Download className="h-3.5 w-3.5" />
              CAPTURE PNG
            </button>
          </>
        )}
        <button
          type="button"
          onClick={() => setUiHidden((v) => !v)}
          className="rounded-lg border border-zinc-700 bg-zinc-800 p-1.5 text-zinc-200 hover:bg-zinc-700"
          title="Hide/Show controls"
        >
          {uiHidden ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
        </button>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg border border-zinc-700 bg-zinc-800 p-1.5 text-zinc-200 hover:bg-zinc-700"
          title="Exit Photo Mode"
        >
          <X className="h-3.5 w-3.5" />
        </button>
        {savedNotice && (
          <span className="ml-1 text-[11px] font-bold text-emerald-300">{savedNotice}</span>
        )}
      </div>
    </>
  );
};
