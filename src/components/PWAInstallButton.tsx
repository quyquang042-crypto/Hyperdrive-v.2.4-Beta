import React, { useEffect, useState } from 'react';
import { Download, PlusSquare, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'card';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'compact',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleTrigger = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) {
        setShowGuide(false);
      }
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      {variant === 'card' ? (
        <div className="p-3.5 rounded-lg bg-zinc-950/80 border border-zinc-800 flex items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Smartphone className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <div className="text-xs font-bold text-zinc-100">
                Install App &amp; Create Home Shortcut
              </div>
              <div className="text-[11px] text-zinc-400 mt-0.5">
                Cài đặt HYPERDRIVE lên màn hình chính để mở toàn màn hình và chơi mượt như ứng dụng.
              </div>
            </div>
          </div>
          <button
            type="button"
            data-testid="pwa-install-btn-settings"
            onClick={handleTrigger}
            className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{isInstallable ? 'Install App' : 'Create Shortcut'}</span>
          </button>
        </div>
      ) : (
        <button
          type="button"
          data-testid="pwa-install-btn"
          onClick={handleTrigger}
          className="py-2 px-3 rounded-lg bg-zinc-900/90 hover:bg-zinc-800 border border-amber-500/45 text-amber-300 text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5 text-amber-400" />
          <span>{isInstallable ? 'Install App & Shortcut' : 'Install / Shortcut'}</span>
        </button>
      )}

      {showGuide && (
        <div
          data-testid="pwa-shortcut-modal"
          className="fixed inset-0 z-50 bg-zinc-950/88 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md bg-zinc-900 border border-zinc-700 rounded-xl p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <div className="flex items-center gap-2">
                <Smartphone className="w-5 h-5 text-amber-400" />
                <h3 className="font-display text-lg font-bold text-white">
                  Install App &amp; Home Shortcut
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close Install Guide"
                onClick={() => setShowGuide(false)}
                className="p-1.5 rounded-lg hover:bg-zinc-800 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <div className="mt-4 space-y-2.5 text-xs text-zinc-300">
                <p className="text-zinc-200 font-medium">
                  Trên iPhone / iPad (Safari):
                </p>
                <div className="p-3 rounded-lg bg-zinc-950 border border-zinc-800 flex items-center gap-2.5">
                  <Share className="w-4 h-4 text-sky-400 shrink-0" />
                  <span>
                    1. Nhấn nút <strong>Chia sẻ (Share)</strong> trên thanh công cụ Safari.
                  </span>
                </div>
                <div className="p-3 rounded-lg bg-zinc-950 border border-zinc-800 flex items-center gap-2.5">
                  <PlusSquare className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>
                    2. Chọn <strong>Thêm vào MH chính (Add to Home Screen)</strong> để tạo lối tắt app.
                  </span>
                </div>
              </div>
            ) : (
              <div className="mt-4 space-y-2.5 text-xs text-zinc-300">
                <p className="text-zinc-200 font-medium">
                  Hướng dẫn cài đặt ứng dụng &amp; tạo lối tắt:
                </p>
                <div className="p-3 rounded-lg bg-zinc-950 border border-zinc-800 space-y-1.5">
                  <div className="font-semibold text-amber-300">
                    Android Chrome / Edge
                  </div>
                  <p>
                    Nhấn biểu tượng <strong>⋮ (Menu)</strong> &rarr; chọn{' '}
                    <strong>Cài đặt ứng dụng (Install App)</strong> hoặc{' '}
                    <strong>Thêm vào màn hình chính (Add to Home screen)</strong>.
                  </p>
                </div>
                <div className="p-3 rounded-lg bg-zinc-950 border border-zinc-800 space-y-1.5">
                  <div className="font-semibold text-sky-300">
                    Desktop Chrome / Edge
                  </div>
                  <p>
                    Nhấn biểu tượng <strong>Cài đặt (Install)</strong> ở góc phải thanh địa chỉ
                    hoặc <strong>Menu &rarr; Cast, save, and share &rarr; Install HYPERDRIVE</strong>.
                  </p>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-4 w-full py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 font-display font-bold text-sm cursor-pointer"
            >
              Got It
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (isOnline) {
      setVisible(false);
      return;
    }
    setVisible(true);
    const timer = window.setTimeout(() => {
      setVisible(false);
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [isOnline]);

  if (isOnline || !visible) return null;

  return (
    <div
      role="status"
      data-testid="offline-indicator"
      className="fixed top-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-zinc-950 shadow-lg"
    >
      <WifiOff className="w-3.5 h-3.5" />
      <span>Offline Mode — Cached app active</span>
    </div>
  );
};
