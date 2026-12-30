import React, { memo, useEffect, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  Mail,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import { isValidEmailFormat } from '../game/cloudSync';
import { AVATARS } from '../game/shopData';
import { AvatarId } from '../game/types';

const AUTH_EMAIL_DRAFT_KEY = 'hd_auth_email_draft';

function readEmailDraft(): string {
  try {
    return window.sessionStorage.getItem(AUTH_EMAIL_DRAFT_KEY) || '';
  } catch {
    return '';
  }
}

function saveEmailDraft(value: string): void {
  try {
    if (value) {
      window.sessionStorage.setItem(AUTH_EMAIL_DRAFT_KEY, value);
    } else {
      window.sessionStorage.removeItem(AUTH_EMAIL_DRAFT_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

interface AuthModalProps {
  user: User | null;
  initialDisplayName: string;
  initialAvatarId: AvatarId;
  authBusy: boolean;
  authError: string | null;
  onSaveProfileAndContinue: (displayName: string, avatarId: AvatarId) => void;
  onSignInEmail?: (
    email: string,
    password: string,
    displayName: string,
    avatarId: AvatarId,
    isRegister: boolean,
  ) => Promise<boolean>;
  onResetPassword?: (email: string) => Promise<{ ok: boolean; message: string }>;
  onSendVerificationEmail?: () => Promise<{ ok: boolean; message: string }>;
  onCheckEmailVerified?: () => Promise<{ verified: boolean; message: string }>;
  onSignOut?: () => Promise<void>;
  onSkipGuest: (displayName: string, avatarId: AvatarId) => void;
  onClearAuthError?: () => void;
}

const AuthModalInner: React.FC<AuthModalProps> = ({
  user,
  initialDisplayName,
  initialAvatarId,
  authBusy,
  authError,
  onSaveProfileAndContinue,
  onSignInEmail,
  onResetPassword,
  onSendVerificationEmail,
  onCheckEmailVerified,
  onSignOut,
  onSkipGuest,
  onClearAuthError,
}) => {
  const [nameInput, setNameInput] = useState(initialDisplayName || 'HyperDriver');
  const [avatarId, setAvatarId] = useState<AvatarId>(initialAvatarId || 'helmet_gold');
  const [emailMode, setEmailMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState<string>(() => readEmailDraft());
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [localMsg, setLocalMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const emailRef = useRef<HTMLInputElement | null>(null);
  const passwordRef = useRef<HTMLInputElement | null>(null);
  const lastSubmittedEmailRef = useRef<string>('');

  const needsVerification = Boolean(user && !user.emailVerified);

  // Defensive sync: if Android WebView IME autofill clears the controlled value after submit/error, restore it.
  useEffect(() => {
    if (!authError) return;
    const saved = lastSubmittedEmailRef.current || readEmailDraft();
    if (saved && !email) {
      setEmail(saved);
    }
  }, [authError, email]);

  const safeName = nameInput.trim() || 'HyperDriver';

  const handleEmailChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const next = e.target.value;
    setEmail(next);
    saveEmailDraft(next);
    if (localMsg?.type === 'err') setLocalMsg(null);
    if (authError && onClearAuthError) onClearAuthError();
  };

  const handlePasswordChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setPassword(e.target.value);
    if (localMsg?.type === 'err') setLocalMsg(null);
    if (authError && onClearAuthError) onClearAuthError();
  };

  const handleEmailSubmit = async (e?: React.FormEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (authBusy) return;
    setLocalMsg(null);

    const rawEmail = (email || emailRef.current?.value || readEmailDraft()).trim();
    const rawPassword = password || passwordRef.current?.value || '';

    if (rawEmail && rawEmail !== email) {
      setEmail(rawEmail);
      saveEmailDraft(rawEmail);
    }
    if (rawPassword && rawPassword !== password) {
      setPassword(rawPassword);
    }
    lastSubmittedEmailRef.current = rawEmail;

    if (!rawEmail || !rawPassword) {
      setLocalMsg({ type: 'err', text: 'Vui lòng nhập đầy đủ Gmail và Mật khẩu.' });
      return;
    }
    if (!isValidEmailFormat(rawEmail)) {
      setLocalMsg({
        type: 'err',
        text: 'Địa chỉ Gmail không hợp lệ. Vui lòng nhập đúng định dạng (vd: ten@gmail.com).',
      });
      return;
    }
    if (emailMode === 'register' && rawPassword.length < 6) {
      setLocalMsg({ type: 'err', text: 'Mật khẩu đăng ký tối thiểu 6 ký tự.' });
      return;
    }

    try {
      (document.activeElement as HTMLElement | null)?.blur?.();
    } catch {
      // ignore
    }

    if (onSignInEmail) {
      const ok = await onSignInEmail(
        rawEmail,
        rawPassword,
        safeName,
        avatarId,
        emailMode === 'register',
      );
      if (ok) {
        saveEmailDraft('');
        lastSubmittedEmailRef.current = '';
        setPassword('');
      } else {
        setEmail(rawEmail);
        saveEmailDraft(rawEmail);
      }
    }
  };

  const handleForgotPassword = async () => {
    if (authBusy) return;
    setLocalMsg(null);
    const rawEmail = (email || emailRef.current?.value || readEmailDraft()).trim();
    if (!rawEmail) {
      setLocalMsg({ type: 'err', text: 'Nhập Gmail của bạn trước khi đặt lại mật khẩu.' });
      return;
    }
    if (!isValidEmailFormat(rawEmail)) {
      setLocalMsg({
        type: 'err',
        text: 'Địa chỉ Gmail không hợp lệ. Vui lòng kiểm tra lại.',
      });
      return;
    }
    saveEmailDraft(rawEmail);
    setEmail(rawEmail);
    if (!onResetPassword) return;
    const res = await onResetPassword(rawEmail);
    setLocalMsg({ type: res.ok ? 'ok' : 'err', text: res.message });
  };

  const handleCheckVerified = async () => {
    if (!onCheckEmailVerified || verifyBusy) return;
    setVerifyBusy(true);
    setLocalMsg(null);
    try {
      const res = await onCheckEmailVerified();
      setLocalMsg({ type: res.verified ? 'ok' : 'err', text: res.message });
    } finally {
      setVerifyBusy(false);
    }
  };

  const handleResendVerification = async () => {
    if (!onSendVerificationEmail || verifyBusy) return;
    setVerifyBusy(true);
    setLocalMsg(null);
    try {
      const res = await onSendVerificationEmail();
      setLocalMsg({ type: res.ok ? 'ok' : 'err', text: res.message });
    } finally {
      setVerifyBusy(false);
    }
  };

  return (
    <div
      data-testid="startup-auth-modal"
      className="fixed inset-0 z-40 bg-zinc-950 flex items-center justify-center p-4 overflow-y-auto hd-safe-area"
    >
      <div className="w-full max-w-md rounded-2xl bg-zinc-900 border border-zinc-700/90 p-5 shadow-2xl space-y-3.5 my-auto">
        <div className="flex items-start justify-between gap-3 border-b border-zinc-800 pb-3">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-[0.2em] hd-accent-text">
              HYPERDRIVE v2.4.7 Beta
            </div>
            <h2 className="font-display text-xl font-bold text-white mt-0.5">
              {needsVerification ? 'Xác minh Gmail thật' : 'Đăng nhập / Đăng ký bằng Gmail'}
            </h2>
            <p className="text-[11px] text-zinc-400 mt-0.5">
              {needsVerification
                ? 'Bảo vệ tài khoản khỏi nick ảo — xác minh liên kết thật trong hộp thư Gmail.'
                : 'Lưu đồng bộ xe, ID 10 số, Gold và bảng xếp hạng đám mây.'}
            </p>
          </div>
          {!needsVerification && (
            <button
              type="button"
              aria-label="Close Login Modal"
              onClick={() => onSkipGuest(safeName, avatarId)}
              className="p-1.5 rounded-lg hover:bg-zinc-800 text-zinc-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {(authError || localMsg) && (
          <div
            role="alert"
            className={`px-3 py-2 rounded-lg border text-[11px] space-y-1.5 ${
              localMsg?.type === 'ok'
                ? 'bg-emerald-950/70 border-emerald-500/50 text-emerald-200'
                : 'bg-rose-950/70 border-rose-500/50 text-rose-200'
            }`}
          >
            <div>{localMsg?.text ?? authError}</div>
          </div>
        )}

        {needsVerification && user ? (
          <div data-testid="email-verification-gate" className="space-y-3 text-xs">
            <div className="p-3 rounded-xl bg-amber-950/40 border border-amber-500/40 text-amber-100 space-y-1.5">
              <div className="font-bold flex items-center gap-1.5 text-amber-300">
                <Mail className="w-4 h-4 shrink-0" />
                <span>Đã gửi email xác minh tới:</span>
              </div>
              <div className="font-mono text-white break-all bg-zinc-950/60 px-2.5 py-1.5 rounded-lg border border-zinc-800">
                {user.email}
              </div>
              <p className="text-[11px] text-amber-200/90 leading-relaxed">
                Hãy mở ứng dụng <b>Gmail</b> và bấm vào đường dẫn xác minh của Firebase (kiểm tra cả mục{' '}
                <b>Thư rác / Spam</b> hoặc <b>Quảng cáo / Cập nhật</b>), sau đó quay lại bấm{' '}
                <b>&ldquo;Tôi đã xác minh&rdquo;</b>.
              </p>
            </div>

            <button
              type="button"
              data-testid="verify-check-btn"
              disabled={verifyBusy || authBusy}
              onClick={() => void handleCheckVerified()}
              className="w-full py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{verifyBusy ? 'Đang kiểm tra...' : 'Tôi đã xác minh — Kiểm tra lại'}</span>
            </button>

            <button
              type="button"
              data-testid="verify-resend-btn"
              disabled={verifyBusy || authBusy}
              onClick={() => void handleResendVerification()}
              className="w-full py-2 px-4 rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-200 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Gửi lại email xác minh</span>
            </button>

            <div className="flex items-center gap-2">
              {onSignOut && (
                <button
                  type="button"
                  data-testid="verify-signout-btn"
                  disabled={verifyBusy || authBusy}
                  onClick={() => void onSignOut()}
                  className="flex-1 py-2 px-3 rounded-xl bg-rose-950/60 hover:bg-rose-900/70 border border-rose-500/40 text-rose-200 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Đổi Gmail khác</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onSkipGuest(safeName, avatarId)}
                className="flex-1 py-2 px-3 rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-300 text-xs font-semibold cursor-pointer"
              >
                Chơi Offline tạm
              </button>
            </div>
          </div>
        ) : (
          <>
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
                  name="displayName"
                  data-testid="auth-display-name-input"
                  type="text"
                  maxLength={32}
                  autoCapitalize="words"
                  autoCorrect="off"
                  spellCheck={false}
                  enterKeyHint="next"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  placeholder="Nhập tên của bạn..."
                  className="w-full px-3 py-2 rounded-lg bg-zinc-950 border border-zinc-700 text-white text-sm sm:text-xs focus:outline-none focus:border-amber-400"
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
                        className={`p-1.5 rounded-lg border flex items-center gap-1.5 text-left cursor-pointer ${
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

            <div className="space-y-2 pt-0.5">
              {user ? (
                <button
                  type="button"
                  data-testid="auth-continue-signedin-btn"
                  onClick={() => onSaveProfileAndContinue(safeName, avatarId)}
                  className="w-full py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  <UserCheck className="w-4 h-4" />
                  <span>Tiếp tục với {user.email || 'tài khoản đã xác minh'}</span>
                </button>
              ) : (
                <form onSubmit={(e) => void handleEmailSubmit(e)} noValidate className="space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-zinc-300 font-semibold flex items-center gap-1.5">
                      <Mail className="w-3.5 h-3.5 text-amber-400" />
                      <span>{emailMode === 'login' ? 'Đăng nhập Gmail' : 'Đăng ký Gmail (có xác minh)'}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setEmailMode((m) => (m === 'login' ? 'register' : 'login'));
                        setLocalMsg(null);
                        onClearAuthError?.();
                      }}
                      className="text-amber-300 hover:text-amber-200 font-semibold underline cursor-pointer"
                    >
                      {emailMode === 'login' ? 'Chưa có tài khoản? Đăng ký' : 'Đã có tài khoản? Đăng nhập'}
                    </button>
                  </div>
                  <input
                    ref={emailRef}
                    type="email"
                    name="email"
                    data-testid="auth-email-input"
                    inputMode="email"
                    autoComplete="email"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    enterKeyHint="next"
                    value={email}
                    onChange={handleEmailChange}
                    placeholder="Gmail (vd: ten@gmail.com)"
                    className="w-full px-3 py-2.5 rounded-lg bg-zinc-950 border border-zinc-700 text-white text-sm sm:text-xs focus:outline-none focus:border-amber-400"
                  />
                  <div className="relative">
                    <input
                      ref={passwordRef}
                      type={showPassword ? 'text' : 'password'}
                      name="password"
                      data-testid="auth-password-input"
                      autoComplete={emailMode === 'login' ? 'current-password' : 'new-password'}
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      enterKeyHint="done"
                      value={password}
                      onChange={handlePasswordChange}
                      placeholder="Mật khẩu (tối thiểu 6 ký tự)"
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
                  <button
                    type="button"
                    data-testid="auth-email-submit-btn"
                    disabled={authBusy}
                    onClick={() => void handleEmailSubmit()}
                    className="w-full py-2.5 px-4 rounded-xl hd-accent-bg hover:brightness-110 text-zinc-950 font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <KeyRound className="w-4 h-4" />
                    <span>
                      {authBusy
                        ? 'Đang xử lý...'
                        : emailMode === 'login'
                          ? 'Đăng nhập Gmail'
                          : 'Đăng ký & Gửi xác minh'}
                    </span>
                  </button>
                  {emailMode === 'login' && onResetPassword && (
                    <button
                      type="button"
                      disabled={authBusy}
                      onClick={() => void handleForgotPassword()}
                      className="w-full text-center text-[10px] text-zinc-400 hover:text-amber-300 cursor-pointer"
                    >
                      Quên mật khẩu? Gửi email đặt lại (kiểm tra cả Spam)
                    </button>
                  )}
                  <div className="text-[10px] text-zinc-400 text-center">
                    Tài khoản mới phải bấm liên kết xác minh gửi về Gmail thật để chống nick ảo.
                  </div>
                </form>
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
          </>
        )}
      </div>
    </div>
  );
};

export const AuthModal = memo(AuthModalInner);
