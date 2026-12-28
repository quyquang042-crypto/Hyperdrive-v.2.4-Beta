import React from 'react';
import {
  Crosshair,
  Flag,
  Globe,
  LogOut,
  Plus,
  Radio,
  RefreshCw,
  Users,
  X,
} from 'lucide-react';
import { formatAstronomicalDistance } from '../game/lightSpeedSystem';
import { AVATARS } from '../game/shopData';
import { HudSnapshot, MapId } from '../game/types';
import { VEHICLES } from '../game/vehiclesData';
import { MAPS_META } from '../game/worldData';
import { AdminNameBadge } from './AdminNameBadge';

interface MultiplayerModalProps {
  hud: HudSnapshot;
  onCreateRoom: (playerName: string, roomName: string) => Promise<void>;
  onJoinRoom: (code: string, playerName: string) => Promise<void>;
  onLeaveRoom: () => void;
  onRefreshRooms: () => Promise<void>;
  onStartMultiplayerRace?: (
    mode: 'duel_100km' | 'ai_circuit_race' | 'pursuit_chase',
    mapId?: MapId,
  ) => boolean;
  onClose: () => void;
}

export const MultiplayerModal: React.FC<MultiplayerModalProps> = ({
  hud,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onRefreshRooms,
  onStartMultiplayerRace,
  onClose,
}) => {
  const mp = hud.multiplayer;
  const [raceMap, setRaceMap] = React.useState<'serpent_canyon' | 'neon_pass'>('serpent_canyon');
  const [playerName, setPlayerName] = React.useState(
    () => localStorage.getItem('hyperdrive_mp_name') || mp.playerName || 'Racer',
  );
  const [roomName, setRoomName] = React.useState('Online Hyperdrive Server');
  const [joinCode, setJoinCode] = React.useState('');
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    void onRefreshRooms();
  }, [onRefreshRooms]);

  const persistPlayerName = (val: string) => {
    setPlayerName(val);
    try {
      localStorage.setItem('hyperdrive_mp_name', val);
    } catch {
      // ignore
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      await onCreateRoom(playerName.trim() || 'Racer', roomName.trim() || 'Online Hyperdrive');
    } finally {
      setBusy(false);
    }
  };

  const handleJoin = async (code: string) => {
    if (busy || !code.trim()) return;
    setBusy(true);
    try {
      await onJoinRoom(code.trim().toUpperCase(), playerName.trim() || 'Racer');
    } finally {
      setBusy(false);
    }
  };

  const localAvatar = AVATARS.find((a) => a.id === mp.avatarId) ?? AVATARS[0];

  return (
    <div
      data-testid="multiplayer-modal"
      className="fixed inset-0 z-40 bg-zinc-950/88 flex items-center justify-center p-3 sm:p-4"
    >
      <div className="w-full max-w-2xl bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden flex flex-col max-h-[88vh] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-zinc-800 bg-zinc-950/75">
          <div className="flex items-center gap-2.5">
            <Globe className="w-4 h-4 text-emerald-400" />
            <div>
              <h2 className="font-display text-base font-bold text-white leading-none">
                Online Multiplayer
              </h2>
              <p className="text-[11px] text-zinc-400 mt-1">
                Chơi trực tuyến cùng mọi người mọi lúc mọi nơi · Hiển thị tối đa 100 km · ({mp.networkLabel})
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close Multiplayer"
            onClick={onClose}
            className="p-1.5 rounded-md hover:bg-zinc-800 text-zinc-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto custom-scroll p-4 space-y-4">
          {mp.error && (
            <div
              data-testid="mp-error-banner"
              className="p-3 rounded-lg bg-red-950/70 border border-red-500/60 text-red-200 text-xs font-medium"
            >
              {mp.error}
            </div>
          )}

          {mp.connected && mp.roomCode ? (
            <div className="space-y-4">
              {/* Active Server Card */}
              <div className="p-3.5 rounded-xl bg-zinc-950 border border-emerald-500/50 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/50 text-[10px] font-bold tracking-wider text-emerald-300 uppercase">
                      {mp.isHost ? 'HOST' : 'CONNECTED'}
                    </span>
                    <span className="text-xs font-semibold text-zinc-200">
                      {mp.roomName || 'Online Server'}
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-center gap-3 text-xs text-zinc-400">
                    <span>
                      Mã server:{' '}
                      <strong
                        data-testid="mp-room-code"
                        className="font-mono-tabular text-sm text-amber-400 tracking-widest"
                      >
                        {mp.roomCode}
                      </strong>
                    </span>
                    <span>·</span>
                    <span>Map: {MAPS_META[hud.mapId].shortName}</span>
                    <span>·</span>
                    <span className="text-emerald-300 font-mono-tabular">
                      Ping: {mp.pingMs > 0 ? `${mp.pingMs} ms` : '<1 ms'}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  data-testid="mp-leave-room-btn"
                  onClick={onLeaveRoom}
                  className="px-3 py-2 rounded-lg bg-red-950/80 hover:bg-red-900 border border-red-500/60 text-red-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Rời server</span>
                </button>
              </div>

              {/* Connected Peers */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-zinc-300 flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-sky-400" />
                    <span>Người chơi trong server ({mp.peersCount + 1}/16)</span>
                  </span>
                </div>

                <div className="space-y-1.5">
                  <div className="p-2.5 rounded-lg bg-zinc-950/90 border border-amber-500/40 flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2.5">
                      {mp.customAvatarDataUrl ? (
                        <img
                          src={mp.customAvatarDataUrl}
                          alt={mp.playerName}
                          className="w-7 h-7 rounded-full object-cover border border-amber-400/70 shrink-0"
                        />
                      ) : (
                        <span
                          className="w-7 h-7 rounded-full font-display font-bold text-[10px] flex items-center justify-center shrink-0"
                          style={{ backgroundColor: localAvatar.bgHex, color: localAvatar.fgHex }}
                        >
                          {localAvatar.shortTag}
                        </span>
                      )}
                      <div>
                        <div className="font-bold text-white flex items-center gap-1.5 flex-wrap">
                          <AdminNameBadge
                            name={`${mp.playerName} (Bạn)`}
                            isAdmin={Boolean(mp.isAdminVerified || hud.isAdminVerified)}
                            nameClassName="font-bold text-white"
                          />
                          {mp.playerId && (
                            <span className="text-[10px] font-mono text-amber-300">#{mp.playerId}</span>
                          )}
                        </div>
                        <div className="text-[10px] text-cyan-300">
                          {VEHICLES[hud.vehicleId]?.name ?? hud.vehicleId}
                          {hud.spaceTravel.active ? ` · Space: ${hud.spaceTravel.destinationName}` : ''}
                        </div>
                      </div>
                    </div>
                    <div className="text-right text-zinc-400 font-mono-tabular">
                      <div className="text-white">
                        {hud.speedKmh >= 3_600_000
                          ? `${Math.round(hud.speedKmh / 3600).toLocaleString()} km/s`
                          : `${hud.speedKmh.toLocaleString()} km/h`}
                      </div>
                      <div className="text-[10px]">{MAPS_META[hud.mapId].shortName}</div>
                    </div>
                  </div>

                  {mp.peers.map((peer) => {
                    const av = AVATARS.find((a) => a.id === peer.avatarId) ?? AVATARS[0];
                    const distLabel = formatAstronomicalDistance(peer.distanceKmExact);
                    return (
                      <div
                        key={peer.id}
                        data-testid={`mp-peer-${peer.id}`}
                        className="p-2.5 rounded-lg bg-zinc-950 border border-zinc-800 flex items-center justify-between text-xs"
                      >
                        <div className="flex items-center gap-2.5">
                          {peer.customAvatarDataUrl ? (
                            <img
                              src={peer.customAvatarDataUrl}
                              alt={peer.name}
                              className="w-7 h-7 rounded-full object-cover border border-cyan-400/70 shrink-0"
                            />
                          ) : (
                            <span
                              className="w-7 h-7 rounded-full font-display font-bold text-[10px] flex items-center justify-center shrink-0"
                              style={{ backgroundColor: av.bgHex, color: av.fgHex }}
                            >
                              {av.shortTag}
                            </span>
                          )}
                          <div>
                            <div className="font-semibold text-zinc-100 flex items-center gap-1.5 flex-wrap">
                              <AdminNameBadge
                                name={peer.name}
                                isAdmin={Boolean(peer.isAdminVerified)}
                                nameClassName="font-semibold text-zinc-100"
                              />
                              {peer.rankName && (
                                <span className="px-1 py-0.5 rounded bg-amber-500/15 text-amber-300 text-[9px] font-bold">
                                  {peer.rankName}
                                </span>
                              )}
                              <span className="text-[10px] font-mono text-zinc-400">#{peer.id}</span>
                            </div>
                            <div className="text-[10px] text-cyan-300">
                              {VEHICLES[peer.vehicleId]?.name ?? peer.vehicleId}
                              {peer.spaceMode ? ' · Space Mode' : ''}
                            </div>
                          </div>
                        </div>
                        <div className="text-right font-mono-tabular text-sky-300">
                          <div>
                            {peer.speedKmh >= 3_600_000
                              ? `${Math.round(peer.speedKmh / 3600).toLocaleString()} km/s`
                              : `${peer.speedKmh.toLocaleString()} km/h`}{' '}
                            · <span className="text-amber-300">{distLabel}</span>
                          </div>
                          <div className="text-[10px] text-zinc-400">
                            {MAPS_META[peer.mapId]?.shortName ?? peer.mapId}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Online Race Mode Launcher */}
              {onStartMultiplayerRace && (
                <div
                  data-testid="mp-race-launcher"
                  className="p-3 rounded-xl bg-zinc-950 border border-cyan-500/40 space-y-2.5"
                >
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
                      <Flag className="w-3.5 h-3.5" />
                      <span>Chế độ Đua Online</span>
                    </span>
                    <div className="flex items-center gap-1 text-[10px]">
                      <button
                        type="button"
                        onClick={() => setRaceMap('serpent_canyon')}
                        className={`px-2 py-0.5 rounded border font-semibold cursor-pointer ${
                          raceMap === 'serpent_canyon'
                            ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                            : 'bg-zinc-900 border-zinc-700 text-zinc-400'
                        }`}
                      >
                        Serpent Canyon
                      </button>
                      <button
                        type="button"
                        onClick={() => setRaceMap('neon_pass')}
                        className={`px-2 py-0.5 rounded border font-semibold cursor-pointer ${
                          raceMap === 'neon_pass'
                            ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                            : 'bg-zinc-900 border-zinc-700 text-zinc-400'
                        }`}
                      >
                        Neon Pass
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <button
                      type="button"
                      data-testid="mp-start-duel-btn"
                      disabled={mp.peersCount < 1}
                      onClick={() => {
                        if (onStartMultiplayerRace('duel_100km')) onClose();
                      }}
                      className="p-2.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 disabled:opacity-45 border border-emerald-400/60 text-left cursor-pointer disabled:cursor-not-allowed"
                    >
                      <div className="text-[11px] font-bold text-emerald-200">1v1 Đường Dọc 100km</div>
                      <div className="text-[10px] text-zinc-400 mt-0.5">
                        {mp.peersCount >= 1 ? 'Sẵn sàng · Đếm ngược 5s' : 'Cần >= 2 người chơi'}
                      </div>
                    </button>

                    <button
                      type="button"
                      data-testid="mp-start-ai-circuit-btn"
                      onClick={() => {
                        if (onStartMultiplayerRace('ai_circuit_race', raceMap)) onClose();
                      }}
                      className="p-2.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/60 text-left cursor-pointer"
                    >
                      <div className="text-[11px] font-bold text-cyan-200">5 AI + Online · 5 Laps</div>
                      <div className="text-[10px] text-zinc-400 mt-0.5">
                        Đua 5 vòng · Max 500 km/h
                      </div>
                    </button>

                    <button
                      type="button"
                      data-testid="mp-start-pursuit-btn"
                      disabled={mp.peersCount < 1}
                      onClick={() => {
                        if (onStartMultiplayerRace('pursuit_chase', raceMap)) onClose();
                      }}
                      className="p-2.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 disabled:opacity-45 border border-rose-400/60 text-left cursor-pointer disabled:cursor-not-allowed"
                    >
                      <div className="text-[11px] font-bold text-rose-200 flex items-center gap-1">
                        <Crosshair className="w-3 h-3" />
                        <span>Rượt Đuổi (Pursuit)</span>
                      </div>
                      <div className="text-[10px] text-zinc-400 mt-0.5">
                        {mp.peersCount >= 1 ? 'Ngẫu nhiên Đuổi / Chạy' : 'Cần >= 2 người chơi'}
                      </div>
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {/* Player Display Name */}
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-1">
                  Tên người chơi
                </label>
                <input
                  type="text"
                  maxLength={20}
                  data-testid="mp-player-name-input"
                  value={playerName}
                  onChange={(e) => persistPlayerName(e.target.value)}
                  placeholder="Racer"
                  className="w-full px-3 py-2 rounded-lg bg-zinc-950 border border-zinc-700 text-sm text-white focus:outline-none focus:border-amber-400"
                />
              </div>

              {/* Create & Join Split */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <form
                  onSubmit={handleCreate}
                  className="p-3 rounded-xl bg-zinc-950/80 border border-zinc-800 space-y-2.5"
                >
                  <div className="text-xs font-bold text-white flex items-center gap-1.5">
                    <Plus className="w-3.5 h-3.5 text-amber-400" />
                    <span>Tạo server Online mới</span>
                  </div>
                  <input
                    type="text"
                    maxLength={28}
                    value={roomName}
                    onChange={(e) => setRoomName(e.target.value)}
                    placeholder="Tên server"
                    className="w-full px-2.5 py-1.5 rounded-lg bg-zinc-900 border border-zinc-700 text-xs text-white focus:outline-none focus:border-amber-400"
                  />
                  <button
                    type="submit"
                    disabled={busy || mp.connecting}
                    data-testid="mp-create-room-btn"
                    className="w-full py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-zinc-950 font-display font-bold text-xs tracking-wider cursor-pointer"
                  >
                    {mp.connecting ? 'ĐANG TẠO...' : `TẠO SERVER (${MAPS_META[hud.mapId].shortName})`}
                  </button>
                </form>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleJoin(joinCode);
                  }}
                  className="p-3 rounded-xl bg-zinc-950/80 border border-zinc-800 space-y-2.5"
                >
                  <div className="text-xs font-bold text-white flex items-center gap-1.5">
                    <Radio className="w-3.5 h-3.5 text-sky-400" />
                    <span>Vào server bằng mã</span>
                  </div>
                  <input
                    type="text"
                    maxLength={8}
                    data-testid="mp-join-code-input"
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    placeholder="VD: ABC123"
                    className="w-full px-2.5 py-1.5 rounded-lg bg-zinc-900 border border-zinc-700 text-xs font-mono-tabular uppercase tracking-widest text-white focus:outline-none focus:border-sky-400"
                  />
                  <button
                    type="submit"
                    disabled={busy || mp.connecting || !joinCode.trim()}
                    data-testid="mp-join-code-btn"
                    className="w-full py-2 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-zinc-950 font-display font-bold text-xs tracking-wider cursor-pointer"
                  >
                    THAM GIA SERVER
                  </button>
                </form>
              </div>

              {/* Online Server Directory */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-zinc-300">
                    Server đang mở trực tuyến ({mp.availableRooms.length})
                  </span>
                  <button
                    type="button"
                    data-testid="mp-refresh-rooms-btn"
                    onClick={() => void onRefreshRooms()}
                    className="px-2 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Làm mới</span>
                  </button>
                </div>

                {mp.availableRooms.length === 0 ? (
                  <div className="p-4 rounded-xl bg-zinc-950/60 border border-zinc-800 text-center text-xs text-zinc-400">
                    Chưa có server nào đang mở. Hãy tạo server mới hoặc nhập mã server để tham gia.
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {mp.availableRooms.map((r) => {
                      const isFull = r.playerCount >= r.maxPlayers;
                      return (
                        <div
                          key={r.code}
                          data-testid={`mp-room-item-${r.code}`}
                          className="p-2.5 rounded-lg bg-zinc-950 border border-zinc-800 flex items-center justify-between gap-2"
                        >
                          <div>
                            <div className="text-xs font-bold text-white flex items-center gap-2">
                              <span>{r.name}</span>
                              <span className="px-1.5 py-0.5 rounded bg-zinc-800 text-amber-400 font-mono-tabular text-[10px]">
                                {r.code}
                              </span>
                            </div>
                            <div className="text-[10px] text-zinc-400 mt-0.5">
                              Host: {r.hostName} · Map: {MAPS_META[r.mapId]?.shortName ?? r.mapId} · {r.playerCount}/{r.maxPlayers}
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={busy || mp.connecting || isFull}
                            data-testid={`mp-join-room-btn-${r.code}`}
                            onClick={() => void handleJoin(r.code)}
                            className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-zinc-950 text-xs font-bold cursor-pointer"
                          >
                            {isFull ? 'Đầy' : 'Vào'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
