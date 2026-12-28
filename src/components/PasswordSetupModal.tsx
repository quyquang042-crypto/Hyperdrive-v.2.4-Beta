import React, { memo, useState } from 'react';
import { Eye, EyeOff, KeyRound, LogOut, ShieldCheck } from 'lucide-react';

interface PasswordSetupModalProps {
  email: string;
  isAdminEmail: boolean;
  onSetPassword: (
    newPassword: string,
  ) => Promise<{ ok: boolean; mode?: 'linked' | 'updated'; message: string }>;
  onSignOut: () => Promise<void>;
  onComplete: () => void;
}

const PasswordSetupModalInner: React.FC<PasswordSetupModalProps> = ({
  email,
  isAdminEmail,
  onSetPassword,
  onSignOut,
  onComplete,
}) => {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setStatus(null);
    if (newPassword.length < 6) {
      setStatus({ type: 'err', text: 'Mật khẩu tối thiểu 6 ký tự.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setStatus({ type: 'err', text: 'Mật khẩu xác nhận không khớp.' });
      return;
    }
    setBusy(true);
    try {
      const res = await onSetPassword(newPassword);
      if (res.ok) {
        setStatus({ type: 'ok', text: res.message });
        window.setTimeout(() => {
          onComplete();
        }, 450);
      } else {
        setStatus({ type: 'err', text: res.message });
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      data-testid="password-setup-modal"
      className="fixed inset-0 z-50 bg-zinc-950 flex items-center justify-center p-4 overflow-y-auto hd-safe-area"
    >
      <div className="w-full max-w-md rounded-2xl bg-zinc-900 border border-amber-500/40 p-5 shadow-2xl space-y-3.5 my-auto">
        <div className="border-b border-zinc-800 pb-3">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.2em] hd-accent-text">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>{isAdminEmail ? 'Thiết lập bảo mật Admin' : 'Yêu cầu thiết lập mật khẩu'}</span>
          </div>
          <h2 className="font-display text-xl font-bold text-white mt-1">
            Tạo mật khẩu cho tài khoản Gmail
          </h2>
          <p className="text-[11px] text-zinc-400 mt-1 leading-relaxed">
            Tài khoản <strong className="text-zinc-200">{email}</strong> trước đó chưa có mật khẩu
            đăng nhập. Vui lòng thiết lập mật khẩu để tiếp tục vào game (toàn bộ xe, Gold
            {isAdminEmail ? ', quyền Admin' : ''} và thứ hạng được giữ nguyên).
          </p>
        </div>

        {status && (
          <div
            role="alert"
            className={`px-3 py-2 rounded-lg border text-[11px] ${
              status.type === 'ok'
                ? 'bg-emerald-950/70 border-emerald-500/50 text-emerald-200'
                : 'bg-rose-950/70 border-rose-500/50 text-rose-200'
            }`}
          >
            {status.text}
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-2.5">
          <div className="relative">
            <input
              type={showPassword ? 'text' : 'password'}
              name="newPassword"
              data-testid="setup-new-password-input"
              autoComplete="new-password"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Nhập mật khẩu mới (tối thiểu 6 ký tự)"
              className="w-full px-3 py-2.5 pr-10 rounded-lg bg-zinc-950 border border-zinc-700 text-white text-sm sm:text-xs focus:outline-none focus:border-amber-400"
            />
            <button
              type="button"
              aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
              onClick={() => setShowPassword((prev) => !prev)}
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-zinc-200 cursor-pointer"
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>

          <input
            type={showPassword ? 'text' : 'password'}
            name="confirmPassword"
            data-testid="setup-confirm-password-input"
            autoComplete="new-password"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Nhập lại mật khẩu để xác nhận"
            className="w-full px-3 py-2.5 rounded-lg bg-zinc-950 border border-zinc-700 text-white text-sm sm:text-xs focus:outline-none focus:border-amber-400"
          />

          <button
            type="submit"
            data-testid="setup-save-password-btn"
            disabled={busy}
            className="w-full py-2.5 px-4 rounded-xl hd-accent-bg hover:brightness-110 text-zinc-950 font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <KeyRound className="w-4 h-4" />
            <span>{busy ? 'Đang lưu mật khẩu...' : 'Lưu mật khẩu & Vào game'}</span>
          </button>
        </form>

        <button
          type="button"
          disabled={busy}
          onClick={() => void onSignOut()}
          className="w-full py-2 px-4 rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-200 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
        >
          <LogOut className="w-3.5 h-3.5 text-zinc-400" />
          <span>Đăng xuất / Đổi tài khoản Gmail khác</span>
        </button>
      </div>
    </div>
  );
};

export const PasswordSetupModal = memo(PasswordSetupModalInner);
