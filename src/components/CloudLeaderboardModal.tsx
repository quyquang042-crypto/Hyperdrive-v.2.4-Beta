import React, { useCallback, useEffect, useState } from 'react';
import {
  Clock,
  Cloud,
  CloudUpload,
  Eye,
  Gauge,
  LogIn,
  LogOut,
  RefreshCw,
  Route,
  Search,
  ShieldAlert,
  Sparkles,
  Trophy,
  UserCheck,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { getAchievementState } from '../game/achievements';
import {
  buildLeaderboardDocId,
  CloudLeaderboardEntryData,
  CloudUserProfileData,
  computeOverallScore,
  fetchLeaderboard,
  formatGoogleAuthError,
  LeaderboardSortField,
  loadCloudProfile,
  signInWithGoogle,
  signOutGoogle,
  sortLeaderboardEntries,
  submitLeaderboardRecord,
} from '../game/cloudSync';
import { AVATARS } from '../game/shopData';
import { MapId, VehicleStyleId } from '../game/types';
import { VEHICLES } from '../game/vehiclesData';
import { MAP_LIST } from '../game/worldData';
import { AdminNameBadge } from './AdminNameBadge';

interface CloudLeaderboardModalProps {
  user: User | null;
  cloudStatus: 'online' | 'offline' | 'checking' | 'error';
  cloudProfile: CloudUserProfileData | null;
  currentMapId: MapId;
  currentVehicleId: VehicleStyleId;
  sessionTopSpeedKmh: number;
  sessionDriftScore: number;
  sessionDistanceKm: number;
  playtimeSeconds?: number;
  customAvatarDataUrl?: string | null;
  lightSpeedUnlocked?: boolean;
  unlockedVehicles?: VehicleStyleId[];
  adminEnabled: boolean;
  viewerIsAdmin: boolean;
  onSyncSaveNow: () => Promise<void>;
  onClose: () => void;
}

function formatPlaytimeShort(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) return `${hrs}h ${mins}m`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

function formatSpeedValue(kmh: number): string {
  if (kmh >= 3_600_000) {
    return `${Math.round(kmh / 3600).toLocaleString()} km/s`;
  }
  return `${Math.round(kmh).toLocaleString()} km/h`;
}

const SORT_TABS: { id: LeaderboardSortField; label: string }[] = [
  { id: 'topSpeedKmh', label: 'Highest Speed' },
  { id: 'totalDistanceKm', label: 'Total Distance' },
  { id: 'playtimeSeconds', label: 'Playtime' },
  { id: 'overallScore', label: 'Overall Rank' },
];

export const CloudLeaderboardModal: React.FC<CloudLeaderboardModalProps> = ({
  user,
  cloudStatus,
  cloudProfile,
  currentMapId,
  currentVehicleId,
  sessionTopSpeedKmh,
  sessionDriftScore,
  sessionDistanceKm,
  playtimeSeconds = 0,
  customAvatarDataUrl = null,
  lightSpeedUnlocked = false,
  unlockedVehicles = [],
  adminEnabled,
  viewerIsAdmin,
  onSyncSaveNow,
  onClose,
}) => {
  const [entries, setEntries] = useState<CloudLeaderboardEntryData[]>([]);
  const [sortBy, setSortBy] = useState<LeaderboardSortField>('topSpeedKmh');
  const [searchQuery, setSearchQuery] = useState('');
  const [loadingList, setLoadingList] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [mapFilter, setMapFilter] = useState<MapId | 'all'>('all');
  const [tierFilter, setTierFilter] = useState<'all' | 'standard' | 'admin'>('all');
  const [inspectedRow, setInspectedRow] = useState<CloudLeaderboardEntryData | null>(null);
  const [inspectedProfile, setInspectedProfile] = useState<CloudUserProfileData | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(false);

  const refreshBoard = useCallback(async () => {
    setLoadingList(true);
    setErrorMsg(null);
    try {
      const list = await fetchLeaderboard(100, sortBy);
      setEntries(list);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? 'Unable to load leaderboard while offline or disconnected.' : 'Load failed.',
      );
    } finally {
      setLoadingList(false);
    }
  }, [sortBy]);

  useEffect(() => {
    void refreshBoard();
  }, [refreshBoard]);

  const handleInspectRow = async (row: CloudLeaderboardEntryData) => {
    setInspectedRow(row);
    setInspectedProfile(null);
    setLoadingProfile(true);
    try {
      const profile = await loadCloudProfile(row.ownerId);
      setInspectedProfile(profile);
    } catch {
      // keep row fallback telemetry
    } finally {
      setLoadingProfile(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setBusyAction(true);
    setErrorMsg(null);
    setStatusNote(null);
    try {
      await signInWithGoogle();
      setStatusNote('Đã đăng nhập và đồng bộ hồ sơ đám mây.');
    } catch (err) {
      const msg = formatGoogleAuthError(err);
      if (msg !== 'popup-closed-by-user') {
        setErrorMsg(msg);
      }
    } finally {
      setBusyAction(false);
    }
  };

  const handleSignOut = async () => {
    setBusyAction(true);
    setErrorMsg(null);
    setStatusNote(null);
    try {
      await signOutGoogle();
      setStatusNote('Signed out. Local save remains active.');
    } finally {
      setBusyAction(false);
    }
  };

  const handlePublishRecord = async () => {
    if (!user) return;
    setBusyAction(true);
    setErrorMsg(null);
    setStatusNote(null);
    try {
      const totalDist = Math.max(sessionDistanceKm, cloudProfile?.totalDistanceKm ?? 0);
      const rankName = getAchievementState(totalDist).activeTier?.name ?? 'Rookie';
      const entryId = buildLeaderboardDocId(user.uid, currentMapId, adminEnabled);
      const knownEntry = entries.find((e) => e.id === entryId) ?? null;
      const leaderboardPayload = {
        driverName:
          cloudProfile?.displayName || user.displayName || user.email?.split('@')[0] || 'HyperDriver',
        avatarId: cloudProfile?.avatarId ?? 'helmet_gold',
        customAvatarDataUrl: customAvatarDataUrl ?? cloudProfile?.customAvatarDataUrl ?? null,
        vehicleId: currentVehicleId,
        mapId: currentMapId,
        topSpeedKmh: Math.max(sessionTopSpeedKmh, cloudProfile?.bestTopSpeedKmh ?? 0),
        bestDriftScore: Math.max(sessionDriftScore, cloudProfile?.bestDriftScore ?? 0),
        totalDistanceKm: totalDist,
        playtimeSeconds: Math.max(playtimeSeconds, cloudProfile?.playtimeSeconds ?? 0),
        achievementRank: rankName,
        unlockedVehicles:
          unlockedVehicles.length > 0 ? unlockedVehicles : cloudProfile?.unlockedVehicles ?? [],
        lightSpeedUnlocked: Boolean(lightSpeedUnlocked || cloudProfile?.lightSpeedUnlocked),
        isAdminRecord: adminEnabled,
      };
      const needsUserDocFirst =
        Boolean(leaderboardPayload.lightSpeedUnlocked) &&
        !cloudProfile?.lightSpeedUnlocked;

      let publishedEntry: CloudLeaderboardEntryData;
      if (needsUserDocFirst) {
        await onSyncSaveNow();
        publishedEntry = await submitLeaderboardRecord(user.uid, leaderboardPayload, {
          existingEntry: knownEntry,
        });
      } else {
        const [, entry] = await Promise.all([
          onSyncSaveNow(),
          submitLeaderboardRecord(user.uid, leaderboardPayload, {
            existingEntry: knownEntry,
          }),
        ]);
        publishedEntry = entry;
      }

      setEntries((prev) =>
        sortLeaderboardEntries(
          [...prev.filter((item) => item.id !== publishedEntry.id), publishedEntry],
          sortBy,
        ).slice(0, 100),
      );
      setStatusNote('Record published to Top 100 Global Leaderboard!');
      void refreshBoard();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      setErrorMsg(
        msg.includes('timed out') || msg.includes('offline')
          ? 'Firestore connection timed out or offline. Profile queued locally — please retry when online.'
          : 'Failed to publish record to Firestore.',
      );
    } finally {
      setBusyAction(false);
    }
  };

  const needle = searchQuery.trim().toLowerCase();
  const filtered = entries.filter((e) => {
    if (!viewerIsAdmin && e.isAdminRecord) return false;
    if (mapFilter !== 'all' && e.mapId !== mapFilter) return false;
    if (viewerIsAdmin) {
      if (tierFilter === 'standard' && e.isAdminRecord) return false;
      if (tierFilter === 'admin' && !e.isAdminRecord) return false;
    }
    if (needle && !e.driverName.toLowerCase().includes(needle)) return false;
    return true;
  });

  return (
    <div
      data-testid="cloud-leaderboard-modal"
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
      className="fixed inset-0 z-40 bg-zinc-950/90 flex items-center justify-center p-3 sm:p-5"
    >
      <div className="w-full max-w-4xl bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden flex flex-col max-h-[88vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3 border-b border-zinc-800">
          <div className="flex items-center gap-2.5">
            <Trophy className="w-5 h-5 text-amber-400" />
            <div>
              <h2 className="font-display text-lg font-bold text-white leading-tight">
                Cloud Save &amp; Top 100 Global Leaderboard
              </h2>
              <p className="text-[11px] text-zinc-400">
                Firestore sync: {cloudStatus === 'online' ? 'Connected' : cloudStatus === 'offline' ? 'Offline (Local Save Active)' : 'Checking...'}
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close Cloud Leaderboard"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-zinc-800 text-zinc-400 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto custom-scroll flex-1 space-y-3.5 text-xs">
          {/* Google Account & Cloud Sync Banner */}
          <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            {user ? (
              <>
                <div className="flex items-center gap-3 min-w-0">
                  {customAvatarDataUrl ? (
                    <img
                      src={customAvatarDataUrl}
                      alt={user.displayName || 'Player'}
                      className="w-10 h-10 rounded-full object-cover border-2 border-cyan-400/75 shrink-0"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-300 shrink-0">
                      <UserCheck className="w-5 h-5" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <AdminNameBadge
                      name={cloudProfile?.displayName || user.displayName || 'HyperDriver'}
                      isAdmin={viewerIsAdmin}
                      nameClassName="font-semibold text-white"
                    />
                    <div className="text-[11px] text-zinc-400 truncate">
                      Peak {formatSpeedValue(Math.max(sessionTopSpeedKmh, cloudProfile?.bestTopSpeedKmh ?? 0))} ·{' '}
                      {(Math.max(sessionDistanceKm, cloudProfile?.totalDistanceKm ?? 0)).toFixed(1)} km ·{' '}
                      {formatPlaytimeShort(Math.max(playtimeSeconds, cloudProfile?.playtimeSeconds ?? 0))}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    data-testid="cloud-publish-record-btn"
                    disabled={busyAction}
                    onClick={handlePublishRecord}
                    className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-zinc-950 font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <CloudUpload className="w-3.5 h-3.5" />
                    <span>{busyAction ? 'Publishing...' : 'Sync & Publish'}</span>
                  </button>
                  <button
                    type="button"
                    data-testid="cloud-signout-btn"
                    disabled={busyAction}
                    onClick={handleSignOut}
                    className="px-2.5 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-300 flex items-center gap-1 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign Out</span>
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-sky-500/15 border border-sky-500/40 flex items-center justify-center text-sky-300 shrink-0">
                    <Cloud className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="font-semibold text-zinc-100">
                      Sign in with Google for Cloud Saves &amp; Top 100 Rankings
                    </div>
                    <div className="text-[11px] text-zinc-400">
                      Sync your avatar, garage, playtime, and top speed runs across devices.
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  data-testid="cloud-signin-btn"
                  disabled={busyAction}
                  onClick={handleGoogleSignIn}
                  className="px-3.5 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-zinc-950 font-bold flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Sign In with Google</span>
                </button>
              </>
            )}
          </div>

          {statusNote && (
            <div className="px-3 py-2 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-200 text-[11px]">
              {statusNote}
            </div>
          )}
          {errorMsg && (
            <div className="px-3 py-2 rounded-lg bg-red-500/15 border border-red-500/40 text-red-200 text-[11px]">
              {errorMsg}
            </div>
          )}

          {/* Sort Category Tabs + Search */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1">
              {SORT_TABS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  data-testid={`leaderboard-sort-${t.id}`}
                  onClick={() => setSortBy(t.id)}
                  className={`px-2.5 py-1.5 rounded-lg font-bold cursor-pointer ${
                    sortBy === t.id
                      ? 'bg-cyan-500 text-zinc-950'
                      : 'bg-zinc-950 text-zinc-300 border border-zinc-800 hover:border-zinc-600'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-56">
              <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                data-testid="leaderboard-search-input"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm theo tên người chơi..."
                className="w-full pl-8 pr-2.5 py-1.5 rounded-lg bg-zinc-950 border border-zinc-700 text-white placeholder-zinc-500 text-xs focus:outline-none focus:border-cyan-400"
              />
            </div>
          </div>

          {/* Map & Admin Tier Filters */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                onClick={() => setMapFilter('all')}
                className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                  mapFilter === 'all'
                    ? 'bg-amber-500 text-zinc-950'
                    : 'bg-zinc-950 text-zinc-300 border border-zinc-800'
                }`}
              >
                All Worlds
              </button>
              {MAP_LIST.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMapFilter(m.id)}
                  className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                    mapFilter === m.id
                      ? 'bg-amber-500 text-zinc-950'
                      : 'bg-zinc-950 text-zinc-300 border border-zinc-800'
                  }`}
                >
                  {m.shortName}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1">
              {viewerIsAdmin &&
                (['all', 'standard', 'admin'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTierFilter(t)}
                    className={`px-2.5 py-1 rounded-md capitalize font-semibold cursor-pointer ${
                      tierFilter === t
                        ? 'bg-sky-500 text-zinc-950'
                        : 'bg-zinc-950 text-zinc-300 border border-zinc-800'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              <button
                type="button"
                onClick={() => void refreshBoard()}
                aria-label="Refresh Leaderboard"
                className="p-1.5 rounded-md bg-zinc-950 border border-zinc-800 text-zinc-300 hover:text-white cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingList ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {/* Leaderboard Table */}
          <div className="rounded-xl bg-zinc-950 border border-zinc-800 overflow-hidden">
            {filtered.length === 0 ? (
              <div className="p-6 text-center text-zinc-400">
                {loadingList
                  ? 'Loading Top 100 global records...'
                  : 'No records matching filter yet. Sign in and sync your best run!'}
              </div>
            ) : (
              <div className="divide-y divide-zinc-800/80">
                {filtered.map((row, idx) => {
                  const vehName = VEHICLES[row.vehicleId]?.name ?? row.vehicleId;
                  const mapName = MAP_LIST.find((m) => m.id === row.mapId)?.shortName ?? row.mapId;
                  const rowRank = getAchievementState(row.totalDistanceKm).activeTier;
                  const av = AVATARS.find((a) => a.id === row.avatarId) ?? AVATARS[0];
                  const isMine = user && row.ownerId === user.uid;
                  const rowOverall =
                    row.overallScore ??
                    computeOverallScore(row.topSpeedKmh, row.totalDistanceKm, row.playtimeSeconds ?? 0);

                  return (
                    <div
                      key={row.id}
                      data-testid={`leaderboard-row-${idx}`}
                      className={`px-3.5 py-2.5 flex items-center justify-between gap-3 ${
                        isMine ? 'bg-amber-500/10' : ''
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`w-7 text-center font-mono-tabular font-bold ${
                            idx === 0
                              ? 'text-amber-300'
                              : idx === 1
                                ? 'text-zinc-200'
                                : idx === 2
                                  ? 'text-orange-300'
                                  : 'text-zinc-400'
                          }`}
                        >
                          #{idx + 1}
                        </span>
                        {row.customAvatarDataUrl ? (
                          <img
                            src={row.customAvatarDataUrl}
                            alt={row.driverName}
                            className="w-8 h-8 rounded-full object-cover border border-cyan-400/70 shrink-0"
                          />
                        ) : (
                          <span
                            className="w-8 h-8 rounded-full font-display font-bold text-[10px] flex items-center justify-center shrink-0"
                            style={{ backgroundColor: av.bgHex, color: av.fgHex }}
                          >
                            {av.shortTag}
                          </span>
                        )}
                        <div className="min-w-0">
                          <div className="font-semibold text-white truncate flex items-center gap-1.5 flex-wrap">
                            <AdminNameBadge
                              name={row.driverName}
                              isAdmin={Boolean(row.isAdminRecord || (isMine && viewerIsAdmin))}
                              nameClassName="font-semibold text-white"
                            />
                            {(row.achievementRank || rowRank) && (
                              <span
                                className="text-[10px] font-semibold"
                                style={{ color: rowRank?.accentHex ?? '#38bdf8' }}
                              >
                                · {row.achievementRank || rowRank?.name}
                              </span>
                            )}
                            {row.lightSpeedUnlocked && (
                              <span className="px-1 py-0.5 rounded bg-cyan-500/20 text-cyan-200 text-[9px] font-bold">
                                LIGHT SPEED
                              </span>
                            )}
                          </div>
                          <div className="text-[10.5px] text-zinc-400 truncate">
                            {vehName} · {mapName} · {formatPlaytimeShort(row.playtimeSeconds ?? 0)}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <div className="text-right font-mono-tabular">
                          <div className="text-amber-400 font-bold">
                            {sortBy === 'totalDistanceKm'
                              ? `${row.totalDistanceKm.toFixed(1)} km`
                              : sortBy === 'playtimeSeconds'
                                ? formatPlaytimeShort(row.playtimeSeconds ?? 0)
                                : sortBy === 'overallScore'
                                  ? `${rowOverall.toLocaleString()} pts`
                                  : formatSpeedValue(row.topSpeedKmh)}
                          </div>
                          <div className="text-[10px] text-zinc-400">
                            {formatSpeedValue(row.topSpeedKmh)} · {row.totalDistanceKm.toFixed(1)} km
                          </div>
                        </div>

                        <button
                          type="button"
                          data-testid={`leaderboard-view-profile-${idx}`}
                          onClick={() => void handleInspectRow(row)}
                          className="px-2 py-1 rounded-md bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 text-[10px] font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3 h-3 text-cyan-400" />
                          <span className="hidden sm:inline">Hồ sơ</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* View Player Profile Sub-Modal */}
      {inspectedRow && (
        <div
          data-testid="leaderboard-player-profile-modal"
          className="fixed inset-0 z-50 bg-zinc-950/90 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-zinc-900 border border-cyan-400/55 overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-800">
              <div className="font-display font-bold text-white flex items-center gap-2">
                <Trophy className="w-4 h-4 text-amber-400" />
                <span>Hồ sơ Tay Đua</span>
              </div>
              <button
                type="button"
                aria-label="Close Player Profile"
                onClick={() => setInspectedRow(null)}
                className="p-1 rounded hover:bg-zinc-800 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3 text-xs">
              {(() => {
                const avatarSrc = inspectedProfile?.customAvatarDataUrl || inspectedRow.customAvatarDataUrl;
                const avId = inspectedProfile?.avatarId ?? inspectedRow.avatarId ?? 'helmet_gold';
                const av = AVATARS.find((a) => a.id === avId) ?? AVATARS[0];
                const distKm = Math.max(inspectedRow.totalDistanceKm, inspectedProfile?.totalDistanceKm ?? 0);
                const topSpd = Math.max(inspectedRow.topSpeedKmh, inspectedProfile?.bestTopSpeedKmh ?? 0);
                const playSec = Math.max(inspectedRow.playtimeSeconds ?? 0, inspectedProfile?.playtimeSeconds ?? 0);
                const rankLabel =
                  inspectedProfile?.achievementRank ||
                  inspectedRow.achievementRank ||
                  getAchievementState(distKm).activeTier?.name ||
                  'Rookie';
                const lsUnlocked = Boolean(
                  inspectedProfile?.lightSpeedUnlocked || inspectedRow.lightSpeedUnlocked,
                );
                const cars =
                  inspectedProfile?.unlockedVehicles ?? inspectedRow.unlockedVehicles ?? [inspectedRow.vehicleId];

                return (
                  <>
                    <div className="flex items-center gap-3 p-3 rounded-xl bg-zinc-950 border border-zinc-800">
                      {avatarSrc ? (
                        <img
                          src={avatarSrc}
                          alt={inspectedRow.driverName}
                          className="w-14 h-14 rounded-full object-cover border-2 border-cyan-400/80 shrink-0"
                        />
                      ) : (
                        <span
                          className="w-14 h-14 rounded-full font-display font-bold text-lg flex items-center justify-center shrink-0"
                          style={{ backgroundColor: av.bgHex, color: av.fgHex }}
                        >
                          {av.shortTag}
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <AdminNameBadge
                          name={inspectedProfile?.displayName || inspectedRow.driverName}
                          isAdmin={Boolean(inspectedProfile?.adminUnlocked || inspectedRow.isAdminRecord)}
                          nameClassName="font-display text-base font-bold text-white"
                        />
                        <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                          <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-bold">
                            {rankLabel}
                          </span>
                          {lsUnlocked && (
                            <span className="px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-200 text-[10px] font-bold inline-flex items-center gap-1">
                              <Sparkles className="w-2.5 h-2.5" />
                              LIGHT SPEED
                            </span>
                          )}
                        </div>
                        {inspectedProfile?.bio && (
                          <div className="text-[11px] text-zinc-400 mt-1 line-clamp-2">
                            {inspectedProfile.bio}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2 font-mono-tabular">
                      <div className="p-2.5 rounded-lg bg-zinc-950 border border-zinc-800">
                        <div className="text-[10px] text-zinc-400 flex items-center gap-1">
                          <Gauge className="w-3 h-3 text-amber-400" />
                          <span>MAX SPEED</span>
                        </div>
                        <div className="font-bold text-amber-300 mt-1 text-[11px]">
                          {formatSpeedValue(topSpd)}
                        </div>
                      </div>
                      <div className="p-2.5 rounded-lg bg-zinc-950 border border-zinc-800">
                        <div className="text-[10px] text-zinc-400 flex items-center gap-1">
                          <Route className="w-3 h-3 text-sky-400" />
                          <span>DISTANCE</span>
                        </div>
                        <div className="font-bold text-white mt-1 text-[11px]">
                          {distKm.toFixed(1)} km
                        </div>
                      </div>
                      <div className="p-2.5 rounded-lg bg-zinc-950 border border-zinc-800">
                        <div className="text-[10px] text-zinc-400 flex items-center gap-1">
                          <Clock className="w-3 h-3 text-cyan-400" />
                          <span>PLAYTIME</span>
                        </div>
                        <div className="font-bold text-cyan-300 mt-1 text-[11px]">
                          {formatPlaytimeShort(playSec)}
                        </div>
                      </div>
                    </div>

                    <div className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 space-y-1.5">
                      <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                        {loadingProfile
                          ? 'Đang tải danh sách xe...'
                          : `Phương tiện đã mở khóa (${cars.length})`}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {cars.map((vid) => (
                          <span
                            key={vid}
                            className="px-2 py-0.5 rounded bg-zinc-900 border border-zinc-700 text-zinc-200 text-[10px]"
                          >
                            {VEHICLES[vid]?.name ?? vid}
                          </span>
                        ))}
                      </div>
                    </div>
                  </>
                );
              })()}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
