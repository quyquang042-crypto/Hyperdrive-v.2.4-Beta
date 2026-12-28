import React, { useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertTriangle,
  Check,
  Copy,
  KeyRound,
  LogIn,
  Mail,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import { isAndroidWebView, preloadGoogleSignIn } from '../game/cloudSync';
import { AVATARS } from '../game/shopData';
import { AvatarId } from '../game/types';

interface AuthModalProps {
  user: User | null;
  initialDisplayName: string;
  initialAvatarId: AvatarId;
  authBusy: boolean;
  authError: string | null;
  onSaveProfileAndContinue: (displayName: string, avatarId: AvatarId) => void;
  onSignInGoogle: (displayName: string, avatarId: AvatarId, safeMode?: boolean) => Promise<void>;
  onSignInEmail?: (
    email: string,
    password: string,
    displayName: string,
    avatarId: AvatarId,
    isRegister: boolean,
  ) => Promise<void>;
  onResetPassword?: (email: string) => Promise<{ ok: boolean; message: string }>;
  onSkipGuest: (displayName: string, avatarId: AvatarId) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  user,
  initialDisplayName,
  initialAvatarId,
  authBusy,
  authError,
  onSaveProfileAndContinue,
  onSignInGoogle,
  onSignInEmail,
  onResetPassword,
  onSkipGuest,
}) => {
  const isApkWebView = useMemo(() => isAndroidWebView(), []);
  const [nameInput, setNameInput] = useState(initialDisplayName || 'HyperDriver');
  const [avatarId, setAvatarId] = useState<AvatarId>(initialAvatarId || 'helmet_gold');
  const [methodTab, setMethodTab] = useState<'email' | 'google'>('google');
  const [emailMode, setEmailMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [localMsg, setLocalMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);

  useEffect(() => {
    preloadGoogleSignIn();
  }, []);

  const safeName = nameInput.trim() || 'HyperDriver';

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2200);
    } catch {
      setLocalMsg({
        type: 'err',
        text: `Sao chép link thủ công: ${window.location.href}`,
      });
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalMsg(null);
    if (!email.trim() || !password) {
      setLocalMsg({ type: 'err', text: 'Vui lòng nhập đầy đủ Email và Mật khẩu.' });
      return;
    }
    if (emailMode === 'register' && password.length < 6) {
      setLocalMsg({ type: 'err', text: 'Mật khẩu đăng ký tối thiểu 6 ký tự.' });
      return;
    }
    if (onSignInEmail) {
      await onSignInEmail(email.trim(), password, safeName, avatarId, emailMode === 'register');
    }
  };

  const handleForgotPassword = async () => {
    setLocalMsg(null);
    if (!email.trim()) {
      setLocalMsg({ type: 'err', text: 'Nhập Email của bạn trước khi đặt lại mật khẩu.' });
      return;
    }
    if (!onResetPassword) return;
    const res = await onResetPassword(email.trim());
    setLocalMsg({ type: res.ok ? 'ok' : 'err', text: res.message });
  };

  return (
    <div
      data-testid="startup-auth-modal"
      className="fixed inset-0 z-40 bg-zinc-950/92 flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="w-full max-w-md rounded-2xl bg-zinc-900 border border-zinc-700/90 p-5 shadow-2xl space-y-3.5 my-auto">
        <div className="flex items-start justify-between gap-3 border-b border-zinc-800 pb-3">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-[0.2em] hd-accent-text">
              HYPERDRIVE PILOT ACCOUNT
            </div>
            <h2 className="font-display text-xl font-bold text-white mt-0.5">
              Đăng nhập / Đăng ký tay đua
            </h2>
            <p className="text-[11px] text-zinc-400 mt-0.5">
              Lưu đồng bộ xe, quãng đường, Gold và bảng xếp hạng đám mây.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close Login Modal"
            onClick={() => onSkipGuest(safeName, avatarId)}
            className="p-1.5 rounded-lg hover:bg-zinc-800 text-zinc-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2.5 text-xs">
          <div>
            <label
              htmlFor="startup-player-name"
              className="block text-[11px] font-semibold text-zinc-300 mb-1"
            >
              Tên tay đua (Hiển thị công khai)
            </label>
            <input
              id="startup-player-name"
              data-testid="auth-display-name-input"
              type="text"
              maxLength={32}
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder="Nhập tên của bạn..."
              className="w-full px-3 py-2 rounded-lg bg-zinc-950 border border-zinc-700 text-white text-xs focus:outline-none focus:border-amber-400"
            />
          </div>

          <div>
            <div className="text-[11px] font-semibold text-zinc-300 mb-1.5">
              Chọn Avatar tay đua
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {AVATARS.map((av) => {
                const selected = av.id === avatarId;
                return (
                  <button
                    key={av.id}
                    type="button"
                    data-testid={`auth-avatar-${av.id}`}
                    onClick={() => setAvatarId(av.id)}
                    className={`p-1.5 rounded-lg border flex items-center gap-1.5 text-left cursor-pointer transition-colors ${
                      selected
                        ? 'bg-amber-500/15 border-amber-400 text-white'
                        : 'bg-zinc-950 border-zinc-800 text-zinc-300 hover:border-zinc-600'
                    }`}
                  >
                    <span
                      className="w-6 h-6 rounded-md font-display font-bold text-[10px] flex items-center justify-center shrink-0"
                      style={{ backgroundColor: av.bgHex, color: av.fgHex }}
                    >
                      {av.shortTag}
                    </span>
                    <span className="text-[10px] font-semibold truncate">{av.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {!user && (
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-zinc-950 border border-zinc-800">
            <button
              type="button"
              data-testid="auth-tab-google"
              onClick={() => {
                setMethodTab('google');
                setLocalMsg(null);
              }}
              className={`py-1.5 px-2 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                methodTab === 'google'
                  ? 'bg-sky-500 text-zinc-950'
                  : 'text-zinc-300 hover:bg-zinc-800'
              }`}
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Google</span>
            </button>
            <button
              type="button"
              data-testid="auth-tab-email"
              onClick={() => {
                setMethodTab('email');
                setLocalMsg(null);
              }}
              className={`py-1.5 px-2 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                methodTab === 'email'
                  ? 'bg-amber-500 text-zinc-950'
                  : 'text-zinc-300 hover:bg-zinc-800'
              }`}
            >
              <Mail className="w-3.5 h-3.5" />
              <span>Email &amp; Mật khẩu</span>
            </button>
          </div>
        )}

        {(authError || localMsg) && (
          <div
            className={`px-3 py-2 rounded-lg border text-[11px] space-y-1.5 ${
              localMsg?.type === 'ok'
                ? 'bg-emerald-950/70 border-emerald-500/50 text-emerald-200'
                : 'bg-rose-950/70 border-rose-500/50 text-rose-200'
            }`}
          >
            <div>{localMsg?.text ?? authError}</div>
          </div>
        )}

        <div className="space-y-2 pt-0.5">
          {user ? (
            <button
              type="button"
              data-testid="auth-continue-signedin-btn"
              onClick={() => onSaveProfileAndContinue(safeName, avatarId)}
              className="w-full py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <UserCheck className="w-4 h-4" />
              <span>Tiếp tục với tài khoản đã đăng nhập</span>
            </button>
          ) : methodTab === 'email' ? (
            <form onSubmit={handleEmailSubmit} className="space-y-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-zinc-400 font-semibold">
                  {emailMode === 'login' ? 'Đăng nhập bằng Email' : 'Tạo tài khoản mới'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setEmailMode((m) => (m === 'login' ? 'register' : 'login'));
                    setLocalMsg(null);
                  }}
                  className="text-amber-300 hover:text-amber-200 font-semibold underline cursor-pointer"
                >
                  {emailMode === 'login' ? 'Chưa có tài khoản? Đăng ký' : 'Đã có tài khoản? Đăng nhập'}
                </button>
              </div>
              <input
                type="email"
                data-testid="auth-email-input"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email (vd: ten@gmail.com)"
                className="w-full px-3 py-2 rounded-lg bg-zinc-950 border border-zinc-700 text-white text-xs focus:outline-none focus:border-amber-400"
              />
              <div className="relative">
                <input
                  type="password"
                  data-testid="auth-password-input"
                  autoComplete={emailMode === 'login' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mật khẩu (tối thiểu 6 ký tự)"
                  className="w-full px-3 py-2 rounded-lg bg-zinc-950 border border-zinc-700 text-white text-xs focus:outline-none focus:border-amber-400"
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  data-testid="auth-email-submit-btn"
                  disabled={authBusy}
                  className="flex-1 py-2.5 px-4 rounded-xl hd-accent-bg hover:brightness-110 text-zinc-950 font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <KeyRound className="w-4 h-4" />
                  <span>
                    {authBusy
                      ? 'Đang xử lý...'
                      : emailMode === 'login'
                        ? 'Đăng nhập Email'
                        : 'Đăng ký Email'}
                  </span>
                </button>
              </div>
              {emailMode === 'login' && onResetPassword && (
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={() => void handleForgotPassword()}
                  className="w-full text-center text-[10px] text-zinc-400 hover:text-amber-300 cursor-pointer"
                >
                  Quên mật khẩu? Gửi email đặt lại
                </button>
              )}
              <div className="text-[10px] text-emerald-300/90 text-center">
                Hoạt động 100% trong bản APK &amp; trình duyệt, không mở popup, không màn hình trắng.
              </div>
            </form>
          ) : (
            <div className="space-y-2">
              <button
                type="button"
                data-testid="auth-google-signin-btn"
                disabled={authBusy}
                onClick={() => void onSignInGoogle(safeName, avatarId)}
                className="w-full py-2.5 px-4 rounded-xl bg-sky-500 hover:bg-sky-400 text-zinc-950 font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <LogIn className="w-4 h-4" />
                <span>
                  {authBusy
                    ? 'Đang kết nối Google...'
                    : 'Đăng nhập / Đăng ký với Google'}
                </span>
              </button>

              {isApkWebView && (
                <div className="px-3 py-2 rounded-xl bg-amber-950/50 border border-amber-500/40 text-[10px] text-amber-100 space-y-1.5">
                  <div className="flex items-start gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                    <span>
                      Nếu bản APK WebView không mở được popup Google, bạn có thể chuyển sang tab{' '}
                      <strong>Email &amp; Mật khẩu</strong> hoặc mở bằng Chrome.
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setMethodTab('email')}
                      className="py-1 px-2 rounded-lg bg-amber-500 text-zinc-950 font-bold text-[10px] cursor-pointer"
                    >
                      Dùng Email
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopyUrl()}
                      className="py-1 px-2 rounded-lg bg-zinc-800 border border-zinc-600 text-zinc-100 font-semibold text-[10px] flex items-center justify-center gap-1 cursor-pointer"
                    >
                      {copiedUrl ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedUrl ? 'Đã sao chép' : 'Copy link Chrome'}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            data-testid="auth-guest-btn"
            onClick={() => onSkipGuest(safeName, avatarId)}
            className="w-full py-2 px-4 rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-200 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-zinc-400" />
            <span>Chơi ngay (Khách / Offline)</span>
          </button>
        </div>
      </div>
    </div>
  );
};
