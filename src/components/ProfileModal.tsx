import React, { useState } from 'react';
import { Award, CarFront, Check, Clock, Coins, ImagePlus, Lock, LogIn, LogOut, Mail, Route, ShoppingBag, User as UserIcon, X } from 'lucide-react';
import { evaluateMilestoneBadges, getAchievementState } from '../game/achievements';
import { AVATARS } from '../game/shopData';
import { AvatarId, VehicleStyleId } from '../game/types';
import { isVehicleUnlocked, VEHICLE_LIST } from '../game/vehiclesData';
import { AdminNameBadge } from './AdminNameBadge';
import { AvatarEditorModal } from './AvatarEditorModal';

interface ProfileModalProps {
  displayName: string;
  bio: string;
  avatarId: AvatarId;
  customAvatarDataUrl?: string | null;
  playtimeSeconds?: number;
  uid: string | null;
  email: string | null;
  gold: number;
  totalDistanceKm: number;
  unlockedVehicles: VehicleStyleId[];
  hyperdriverX14Unlocked: boolean;
  viewerIsAdmin: boolean;
  topSpeedKmh?: number;
  bestDriftScore?: number;
  authBusy: boolean;
  authError?: string | null;
  onUpdateProfile: (displayName: string, avatarId: AvatarId, bio: string) => void;
  onUpdateCustomAvatar?: (dataUrl: string | null) => void;
  onSignInGoogle: () => Promise<void>;
  onOpenAuthModal?: () => void;
  onSignOutGoogle: () => Promise<void>;
  onOpenShop: () => void;
  onClose: () => void;
}

const PUBLIC_VEHICLES = VEHICLE_LIST.filter(
  (v) => v.id !== 'super_human' && v.id !== 'sam_set' && v.id !== 'the_flash',
);

function formatPlaytime(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) return `${hrs}h ${mins}m`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

export const ProfileModal: React.FC<ProfileModalProps> = ({
  displayName,
  bio,
  avatarId,
  customAvatarDataUrl = null,
  playtimeSeconds = 0,
  uid,
  email,
  gold,
  totalDistanceKm,
  unlockedVehicles,
  hyperdriverX14Unlocked,
  viewerIsAdmin,
  topSpeedKmh = 0,
  bestDriftScore = 0,
  authBusy,
  authError = null,
  onUpdateProfile,
  onUpdateCustomAvatar,
  onSignInGoogle,
  onOpenAuthModal,
  onSignOutGoogle,
  onOpenShop,
  onClose,
}) => {
  const [nameDraft, setNameDraft] = useState(displayName);
  const [bioDraft, setBioDraft] = useState(bio);
  const [savedFlag, setSavedFlag] = useState(false);
  const [avatarEditorOpen, setAvatarEditorOpen] = useState(false);

  const currentAvatar = AVATARS.find((a) => a.id === avatarId) ?? AVATARS[0];
  const rosterSource = viewerIsAdmin ? VEHICLE_LIST : PUBLIC_VEHICLES;
  const unlockedList = rosterSource.filter((v) =>
    isVehicleUnlocked(v.id, totalDistanceKm, unlockedVehicles, hyperdriverX14Unlocked, viewerIsAdmin),
  );
  const achievementState = getAchievementState(totalDistanceKm);
  const milestoneBadges = evaluateMilestoneBadges({
    totalDistanceKm,
    topSpeedKmh,
    bestDriftScore,
  });

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateProfile(nameDraft.trim() || 'HyperDriver', avatarId, bioDraft.trim());
    setSavedFlag(true);
    window.setTimeout(() => setSavedFlag(false), 1800);
  };

  return (
    <div
      data-testid="profile-modal"
      onKeyDown={(e) => {
        if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
          e.stopPropagation();
        }
      }}
      onKeyUp={(e) => {
        if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
          e.stopPropagation();
        }
      }}
      className="fixed inset-0 z-40 bg-zinc-950/88 flex items-center justify-center p-3 sm:p-4"
    >
      <div className="w-full max-w-2xl rounded-2xl bg-zinc-900 border border-zinc-800 overflow-hidden flex flex-col max-h-[88vh]">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-zinc-800">
          <div className="flex items-center gap-2">
            <UserIcon className="w-5 h-5 hd-accent-text" />
            <h2 className="font-display text-lg font-bold text-white">Hồ sơ tay đua</h2>
          </div>
          <button
            type="button"
            aria-label="Close Profile"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-zinc-800 text-zinc-400 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto custom-scroll space-y-4 text-xs">
          {/* Header Card */}
          <div className="p-4 rounded-xl bg-zinc-950 border border-zinc-800 flex items-center justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-3.5 min-w-0 flex-1">
              <div className="relative shrink-0">
                {customAvatarDataUrl ? (
                  <img
                    src={customAvatarDataUrl}
                    alt={displayName}
                    data-testid="profile-custom-avatar-img"
                    className="w-14 h-14 rounded-full object-cover border-2 border-cyan-400/80 shadow-md"
                  />
                ) : (
                  <div
                    className="w-14 h-14 rounded-full font-display font-bold text-base flex items-center justify-center border border-white/20"
                    style={{ backgroundColor: currentAvatar.bgHex, color: currentAvatar.fgHex }}
                  >
                    {currentAvatar.shortTag}
                  </div>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <AdminNameBadge
                    name={displayName}
                    isAdmin={viewerIsAdmin}
                    nameClassName="font-display text-lg font-bold text-white"
                  />
                  {achievementState.activeTier && (
                    <span
                      className="px-1.5 py-0.5 rounded text-[10px] font-bold border border-white/15"
                      style={{
                        backgroundColor: achievementState.activeTier.badgeBgHex,
                        color: achievementState.activeTier.accentHex,
                      }}
                    >
                      {achievementState.activeTier.name}
                    </span>
                  )}
                </div>
                {bio ? (
                  <p data-testid="profile-bio-preview" className="text-[11px] text-zinc-300 mt-0.5 line-clamp-2">
                    {bio}
                  </p>
                ) : (
                  <p className="text-[11px] text-zinc-500 italic mt-0.5">Chưa có tiểu sử</p>
                )}
                <div className="text-[10.5px] font-mono-tabular text-zinc-400 mt-0.5 truncate">
                  ID: {uid ? uid : 'OFFLINE-GUEST'}
                </div>
                {viewerIsAdmin && email && (
                  <div
                    data-testid="profile-admin-email"
                    className="text-[11px] text-amber-300 mt-0.5 truncate"
                  >
                    Gmail (Admin View): {email}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              <button
                type="button"
                data-testid="profile-open-avatar-editor-btn"
                onClick={() => setAvatarEditorOpen(true)}
                className="px-3 py-1.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/60 text-cyan-200 font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <ImagePlus className="w-3.5 h-3.5" />
                <span>Tùy chỉnh Avatar</span>
              </button>

              {uid ? (
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={() => void onSignOutGoogle()}
                  className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Đăng xuất</span>
                </button>
              ) : (
                <>
                  {onOpenAuthModal && (
                    <button
                      type="button"
                      data-testid="profile-open-email-auth-btn"
                      disabled={authBusy}
                      onClick={onOpenAuthModal}
                      className="px-3.5 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/70 text-cyan-200 font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      <span>Đăng nhập / Đăng ký (Email)</span>
                    </button>
                  )}
                  <button
                    type="button"
                    data-testid="profile-google-signin-btn"
                    disabled={authBusy}
                    onClick={() => void onSignInGoogle()}
                    className="px-3.5 py-1.5 rounded-lg hd-accent-bg hover:brightness-110 text-zinc-950 font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    <span>Đăng nhập Google</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {authError && (
            <div
              role="alert"
              className="px-3 py-2 rounded-lg bg-rose-950/70 border border-rose-500/50 text-[11px] text-rose-200"
            >
              {authError}
            </div>
          )}

          {/* Stats Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="p-3 rounded-xl bg-zinc-950 border border-zinc-800">
              <div className="text-[10px] text-zinc-400 flex items-center gap-1 uppercase">
                <Coins className="w-3.5 h-3.5 text-amber-400" />
                <span>Gold</span>
              </div>
              <div className="mt-1 font-display text-lg font-bold text-amber-300 font-mono-tabular">
                {gold.toLocaleString()}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-zinc-950 border border-zinc-800">
              <div className="text-[10px] text-zinc-400 flex items-center gap-1 uppercase">
                <Route className="w-3.5 h-3.5 text-sky-400" />
                <span>Tổng quãng đường</span>
              </div>
              <div className="mt-1 font-display text-lg font-bold text-white font-mono-tabular">
                {totalDistanceKm.toFixed(1)} km
              </div>
            </div>

            <div className="p-3 rounded-xl bg-zinc-950 border border-zinc-800">
              <div className="text-[10px] text-zinc-400 flex items-center gap-1 uppercase">
                <Clock className="w-3.5 h-3.5 text-cyan-400" />
                <span>Thời gian chơi</span>
              </div>
              <div data-testid="profile-playtime" className="mt-1 font-display text-lg font-bold text-cyan-300 font-mono-tabular">
                {formatPlaytime(playtimeSeconds)}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-zinc-950 border border-zinc-800">
              <div className="text-[10px] text-zinc-400 flex items-center gap-1 uppercase">
                <CarFront className="w-3.5 h-3.5 text-emerald-400" />
                <span>Xe đã mở khóa</span>
              </div>
              <div className="mt-1 font-display text-lg font-bold text-emerald-300 font-mono-tabular">
                {unlockedList.length} / {rosterSource.length}
              </div>
            </div>
          </div>

          {/* Edit Name, Bio & Avatar */}
          <form onSubmit={handleSaveProfile} className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="profile-name-input" className="text-zinc-300 font-semibold">
                Chỉnh sửa Tên, Tiểu sử (Bio) &amp; Avatar
              </label>
              {savedFlag && (
                <span data-testid="profile-saved-flag" className="text-emerald-400 text-[11px] font-semibold">
                  Đã lưu hồ sơ!
                </span>
              )}
            </div>
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <input
                  id="profile-name-input"
                  data-testid="profile-name-input"
                  type="text"
                  maxLength={32}
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  placeholder="Tên tay đua..."
                  className="flex-1 px-3 py-1.5 rounded-lg bg-zinc-900 border border-zinc-700 text-white text-xs focus:outline-none focus:border-amber-400"
                />
                <button
                  type="submit"
                  data-testid="profile-save-btn"
                  className="px-4 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold cursor-pointer shrink-0"
                >
                  Lưu hồ sơ
                </button>
              </div>
              <textarea
                id="profile-bio-input"
                data-testid="profile-bio-input"
                rows={2}
                maxLength={160}
                value={bioDraft}
                onChange={(e) => setBioDraft(e.target.value)}
                placeholder="Viết tiểu sử tay đua (tối đa 160 ký tự)..."
                className="w-full px-3 py-1.5 rounded-lg bg-zinc-900 border border-zinc-700 text-zinc-100 placeholder-zinc-500 text-xs focus:outline-none focus:border-amber-400 resize-none"
              />
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
              {AVATARS.map((av) => (
                <button
                  key={av.id}
                  type="button"
                  data-testid={`profile-avatar-${av.id}`}
                  onClick={() => onUpdateProfile(nameDraft.trim() || displayName, av.id, bioDraft.trim())}
                  className={`p-1.5 rounded-lg border flex flex-col items-center gap-1 cursor-pointer ${
                    av.id === avatarId
                      ? 'bg-amber-500/15 border-amber-400 text-white'
                      : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:border-zinc-600'
                  }`}
                >
                  <span
                    className="w-6 h-6 rounded font-display font-bold text-[10px] flex items-center justify-center"
                    style={{ backgroundColor: av.bgHex, color: av.fgHex }}
                  >
                    {av.shortTag}
                  </span>
                  <span className="text-[9px] truncate w-full text-center">{av.label}</span>
                </button>
              ))}
            </div>
          </form>

          {/* Distance Achievements */}
          <div
            data-testid="profile-achievements-section"
            className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 font-semibold text-zinc-100">
                <Award className="w-4 h-4 text-amber-400 shrink-0" />
                <span>Thành tựu cự ly</span>
                <span className="text-zinc-500" aria-hidden="true">·</span>
                <span data-testid="profile-active-rank" className="text-amber-300 font-bold">
                  {achievementState.activeTier ? achievementState.activeTier.name : 'Chưa đạt danh hiệu'}
                </span>
              </div>
              <span className="text-[11px] font-mono-tabular text-zinc-400">
                {achievementState.unlockedCount}/{achievementState.totalCount} danh hiệu
                {achievementState.nextTier ? ` · Kế tiếp: ${achievementState.nextTier.name} (${achievementState.nextTier.minKm.toLocaleString()} km)` : ''}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {achievementState.tiers.map((tier) => (
                <div
                  key={tier.id}
                  data-testid={`achievement-tier-${tier.id}`}
                  className={`p-2.5 rounded-lg border flex flex-col gap-1.5 ${
                    tier.isCurrent
                      ? 'bg-amber-500/12 border-amber-400/80'
                      : tier.unlocked
                        ? 'bg-zinc-900 border-emerald-500/40'
                        : 'bg-zinc-900/50 border-zinc-800 opacity-80'
                  }`}
                >
                  <div className="flex items-start gap-2">
                    <span
                      className="w-5 h-5 mt-0.5 rounded flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: tier.unlocked ? tier.badgeBgHex : '#18181b',
                        color: tier.unlocked ? tier.accentHex : '#71717a',
                      }}
                    >
                      {tier.unlocked ? <Check className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-baseline justify-between gap-x-2 gap-y-0.5 flex-wrap">
                        <span className="font-bold text-white text-[12.5px] leading-tight">{tier.name}</span>
                        <span className="font-mono-tabular text-[10px] text-zinc-400 shrink-0">
                          {tier.rangeLabel}
                        </span>
                      </div>
                      <div className="text-[10.5px] text-zinc-400 leading-snug mt-0.5">{tier.description}</div>
                    </div>
                  </div>
                  <div className="w-full h-1 rounded-full bg-zinc-800 overflow-hidden">
                    <div
                      className="h-full transition-all"
                      style={{
                        width: `${tier.progressPct}%`,
                        backgroundColor: tier.unlocked ? tier.accentHex : '#52525b',
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="pt-2 border-t border-zinc-800/80">
              <div className="text-[10.5px] font-semibold uppercase tracking-wider text-zinc-400 mb-2">
                Huy hiệu cột mốc v2.4.0 ({milestoneBadges.filter((b) => b.unlocked).length}/{milestoneBadges.length})
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5" data-testid="profile-milestone-badges">
                {milestoneBadges.map((b) => (
                  <div
                    key={b.id}
                    title={b.description}
                    className={`p-2 rounded-lg border flex items-center gap-2 ${
                      b.unlocked
                        ? 'bg-zinc-900 border-amber-400/60'
                        : 'bg-zinc-900/40 border-zinc-800 opacity-60'
                    }`}
                  >
                    <span
                      className="w-6 h-6 rounded font-mono text-[9px] font-black flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: b.unlocked ? b.accentHex : '#27272a',
                        color: b.unlocked ? '#09090b' : '#71717a',
                      }}
                    >
                      {b.iconTag}
                    </span>
                    <span className="text-[10px] font-semibold text-zinc-200 leading-tight truncate">
                      {b.name}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Unlocked Garage Roster */}
          <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-zinc-200">Bộ sưu tập xe đã mở khóa</span>
              <button
                type="button"
                onClick={onOpenShop}
                className="px-2.5 py-1 rounded-md bg-amber-500/15 border border-amber-400/50 text-amber-300 font-semibold flex items-center gap-1 cursor-pointer hover:bg-amber-500/25"
              >
                <ShoppingBag className="w-3 h-3" />
                <span>Mở Cửa hàng</span>
              </button>
            </div>
            <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-zinc-200">
              {unlockedList.map((v) => (
                <span key={v.id} className="font-medium">
                  {v.name} <span className="text-zinc-500">({v.horsepower.toLocaleString()} HP)</span>
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {avatarEditorOpen && (
        <AvatarEditorModal
          currentCustomAvatarUrl={customAvatarDataUrl}
          fallbackTag={currentAvatar.shortTag}
          fallbackBgHex={currentAvatar.bgHex}
          fallbackFgHex={currentAvatar.fgHex}
          onSaveAvatar={(dataUrl) => {
            onUpdateCustomAvatar?.(dataUrl);
          }}
          onClose={() => setAvatarEditorOpen(false)}
        />
      )}
    </div>
  );
};
