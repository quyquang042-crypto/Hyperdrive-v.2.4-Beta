import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Coins,
  Copy,
  Eye,
  Gift,
  History,
  Navigation,
  RefreshCw,
  Rocket,
  Search,
  Send,
  ShieldAlert,
  Sparkles,
  Unlock,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { ADMIN_NUMERIC_ID, isAuthorizedAdminEmail } from '../game/adminSystem';
import { adminGiftToUser, CloudUserProfileData, searchRegisteredUsers } from '../game/cloudSync';
import { ADMIN_GRANT_GOLD_AMOUNT, AVATARS, parseAdminCommand } from '../game/shopData';
import { AdminSpeedTier, HudSnapshot, VehicleStyleId } from '../game/types';
import { VEHICLE_LIST, VEHICLES } from '../game/vehiclesData';

interface AdminCommandPanelProps {
  uiHidden?: boolean;
  timeControlUnlocked?: boolean;
  mpConnected?: boolean;
  mpPeers?: HudSnapshot['multiplayer']['peers'];
  onUnlock14D: () => void;
  onUnlockMoto: () => void;
  onUnlockSuperHuman: () => void;
  onUnlockSamSet: () => void;
  onUnlockFlash?: () => void;
  onSetSuperHumanEnabled?: (enabled: boolean) => { ok: boolean; message: string };
  onStackHp: (stacks: number) => void;
  superHumanHpStacks?: number;
  onUnlockAllCars: () => void;
  onGrantGold: (amount: number) => void;
  onSetGoldExact?: (amount: number) => void;
  onSummonNpcSpeed: (speedKmh: number) => boolean;
  onToggleTimeUi: () => boolean;
  onTeleportToPlayer?: (targetQuery: string) => { ok: boolean; message: string };
  onGiveVehicleInServer?: (
    targetQuery: string,
    vehicleId: VehicleStyleId,
  ) => Promise<{ ok: boolean; message: string }>;
  onGiveGoldInServer?: (
    targetQuery: string,
    goldAmount: number,
  ) => Promise<{ ok: boolean; message: string }>;
  onLightSpeedCommand?: (
    action: 'unlock' | 'revoke' | 'status',
    targetQuery: string,
  ) => Promise<{ ok: boolean; message: string }>;
  onSelectAdminTier?: (tier: AdminSpeedTier) => void;
  onSupremeMode?: () => { ok: boolean; message: string };
  onToggleGodMode?: () => { ok: boolean; enabled: boolean; message: string };
  onSetGravity?: (factor: number | null) => { ok: boolean; message: string };
  onSetWeatherPreset?: (
    preset: 'clear' | 'rain' | 'storm' | 'fog' | 'morning' | 'noon' | 'sunset' | 'night',
  ) => { ok: boolean; message: string };
  onBoostSpeed?: (speedKmh: number) => { ok: boolean; message: string };
  onTeleportCoords?: (x: number, z: number) => { ok: boolean; message: string };
  onClearTraffic?: () => { ok: boolean; cleared: boolean; message: string };
  onResetWorld?: () => { ok: boolean; message: string };
  onSetSpawn?: () => { ok: boolean; message: string };
  onGetDiagnostics?: () => {
    fps: number;
    minFps: number;
    avgFps: number;
    drawCalls: number;
    activePedestrians: number;
    worldObjectCount: number;
  } | null;
  onAnnounce?: (message: string) => { ok: boolean; message: string };
  grantedAdminNames?: string[];
  onGiveAdminRole?: (
    targetQuery: string,
    action: 'grant' | 'revoke',
  ) => Promise<{ ok: boolean; message: string }>;
  onClose: () => void;
}

export const AdminCommandPanel: React.FC<AdminCommandPanelProps> = ({
  uiHidden = false,
  timeControlUnlocked = false,
  mpConnected = false,
  mpPeers = [],
  onUnlock14D,
  onUnlockMoto,
  onUnlockSuperHuman,
  onUnlockSamSet,
  onUnlockFlash,
  onSetSuperHumanEnabled,
  onStackHp,
  superHumanHpStacks = 1,
  onUnlockAllCars,
  onGrantGold,
  onSetGoldExact,
  onSummonNpcSpeed,
  onToggleTimeUi,
  onTeleportToPlayer,
  onGiveVehicleInServer,
  onGiveGoldInServer,
  onLightSpeedCommand,
  onSelectAdminTier,
  onSupremeMode,
  onToggleGodMode,
  onSetGravity,
  onSetWeatherPreset,
  onBoostSpeed,
  onTeleportCoords,
  onClearTraffic,
  onResetWorld,
  onSetSpawn,
  onGetDiagnostics,
  onAnnounce,
  grantedAdminNames = [],
  onGiveAdminRole,
  onClose,
}) => {
  const [minimized, setMinimized] = useState(false);
  const [activeTab, setActiveTab] = useState<'all' | 'world' | 'players' | 'observe' | 'logs'>('all');
  const [commandHistory, setCommandHistory] = useState<string[]>([]);
  const [observePlayers, setObservePlayers] = useState<CloudUserProfileData[]>([]);
  const [observeLoading, setObserveLoading] = useState(false);
  const [observeError, setObserveError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [pos, setPos] = useState({ x: 18, y: 120 });
  const dragRef = useRef<{ active: boolean; ox: number; oy: number }>({
    active: false,
    ox: 0,
    oy: 0,
  });

  const [commandInput, setCommandInput] = useState('');
  const [statusLog, setStatusLog] = useState<string | null>(null);
  const logAction = (msg: string, cmd?: string) => {
    setStatusLog(msg);
    if (cmd) {
      setCommandHistory((prev) => [`${cmd} → ${msg}`, ...prev].slice(0, 20));
    }
  };
  const [playerQuery, setPlayerQuery] = useState('');
  const [players, setPlayers] = useState<CloudUserProfileData[]>([]);
  const [searching, setSearching] = useState(false);
  const [selectedTarget, setSelectedTarget] = useState<CloudUserProfileData | null>(null);
  const [giftCarId, setGiftCarId] = useState<VehicleStyleId>('hyperdriver_x14');
  const [giftGoldInput, setGiftGoldInput] = useState('50000');
  const [npcSpeedDraft, setNpcSpeedDraft] = useState('5000');
  const [adminGrantInput, setAdminGrantInput] = useState('');

  useEffect(() => {
    // Load initial player list on first open
    let active = true;
    setSearching(true);
    void searchRegisteredUsers('')
      .then((res) => {
        if (active) setPlayers(res);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setSearching(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSearchPlayers = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setSearching(true);
    try {
      const list = await searchRegisteredUsers(playerQuery);
      setPlayers(list);
      setStatusLog(`Tìm thấy ${list.length} tài khoản.`);
    } catch (err) {
      setStatusLog(err instanceof Error ? err.message : 'Lỗi tải danh sách người chơi.');
    } finally {
      setSearching(false);
    }
  };

  const handleGiftPlayer = async (
    target: CloudUserProfileData,
    gift: { vehicleId?: VehicleStyleId; goldAmount?: number },
  ) => {
    try {
      await adminGiftToUser(target.uid, gift);
      const giftLabel = gift.vehicleId
        ? VEHICLES[gift.vehicleId]?.name ?? gift.vehicleId
        : `${(gift.goldAmount ?? 0).toLocaleString()} Gold`;
      setStatusLog(`Đã tặng ${giftLabel} cho ${target.displayName} (${target.uid.slice(0, 8)}…).`);
      const refreshed = await searchRegisteredUsers(playerQuery);
      setPlayers(refreshed);
    } catch (err) {
      setStatusLog(err instanceof Error ? err.message : 'Tặng quà thất bại.');
    }
  };

  const handleRunCommand = async (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const parsed = parseAdminCommand(commandInput);
    if (parsed.type === 'invalid') {
      setStatusLog(parsed.message);
      return;
    }
    try {
    if (parsed.type === 'unlock_14d') {
      onUnlock14D();
      setStatusLog('Đã mở khóa xe thứ 7: HYPERDRIVER X-14!');
      setCommandInput('');
      return;
    }
    if (parsed.type === 'unlock_moto') {
      onUnlockMoto();
      setStatusLog('Đã mở khóa siêu mô tô Motohyper (0 Gold Admin)!');
      setCommandInput('');
      return;
    }
    if (parsed.type === 'unlock_super_human') {
      onUnlockSuperHuman();
      setStatusLog('Đã mở khóa Super Human (100,000 km/h · 10,000 HP cộng dồn)!');
      setCommandInput('');
      return;
    }
    if (parsed.type === 'unlock_sam_set') {
      onUnlockSamSet();
      setStatusLog('Đã mở khóa Sấm sét (100,000 km/s · 25,000 HP)!');
      setCommandInput('');
      return;
    }
    if (parsed.type === 'stack_hp') {
      onStackHp(parsed.stacks);
      const nextStacks = superHumanHpStacks + parsed.stacks;
      setStatusLog(
        `Đã cộng dồn +${(parsed.stacks * 10000).toLocaleString()} HP cho Super Human (Tổng: ${(nextStacks * 10000).toLocaleString()} HP)!`,
      );
      setCommandInput('');
      return;
    }
    if (parsed.type === 'unlock_all') {
      onUnlockAllCars();
      setStatusLog('Đã mở khóa toàn bộ xe, mô tô, Super Human & Sấm sét trong Garage!');
      setCommandInput('');
      return;
    }
    if (parsed.type === 'grant_gold') {
      onGrantGold(parsed.amount);
      setStatusLog(`Đã cộng +${parsed.amount.toLocaleString()} Gold!`);
      setCommandInput('');
      return;
    }
    if (parsed.type === 'summon_npc_speed') {
      const ok = onSummonNpcSpeed(parsed.speedKmh);
      setStatusLog(
        ok
          ? `Đã triệu hồi siêu xe NPC chạy ${parsed.speedKmh.toLocaleString()} km/h ngay phía trước!`
          : 'Không thể triệu hồi NPC lúc này.',
      );
      setCommandInput('');
      return;
    }
    if (parsed.type === 'toggle_time_ui') {
      const active = onToggleTimeUi();
      setStatusLog(
        active
          ? 'Đã bật bảng điều chỉnh Time Scale (cạnh nút TIMER)!'
          : 'Đã tắt Time UI (thời gian trở về 1x).',
      );
      setCommandInput('');
      return;
    }
    if (parsed.type === 'teleport_player') {
      if (!onTeleportToPlayer) {
        setStatusLog('Tính năng /tp chưa sẵn sàng.');
        return;
      }
      const res = onTeleportToPlayer(parsed.targetQuery);
      setStatusLog(res.message);
      if (res.ok) setCommandInput('');
      return;
    }
    if (parsed.type === 'gift') {
      if (parsed.vehicleId === 'super_human' || parsed.vehicleId === 'the_flash') {
        logAction('Super Human & THE FLASH chỉ dành riêng cho Admin.', commandInput);
        return;
      }
      if (parsed.vehicleId && mpConnected && onGiveVehicleInServer) {
        const mpRes = await onGiveVehicleInServer(parsed.targetQuery, parsed.vehicleId);
        if (mpRes.ok) {
          setStatusLog(mpRes.message);
          setCommandInput('');
          return;
        }
      }
      if (parsed.goldAmount && parsed.goldAmount > 0 && mpConnected && onGiveGoldInServer) {
        const mpGoldRes = await onGiveGoldInServer(parsed.targetQuery, parsed.goldAmount);
        if (mpGoldRes.ok) {
          setStatusLog(mpGoldRes.message);
          setCommandInput('');
          return;
        }
      }
      const matches = await searchRegisteredUsers(parsed.targetQuery);
      const target = matches[0];
      if (!target) {
        setStatusLog(`Không tìm thấy người chơi khớp "${parsed.targetQuery}".`);
        return;
      }
      await handleGiftPlayer(target, {
        vehicleId: parsed.vehicleId,
        goldAmount: parsed.goldAmount,
      });
      setCommandInput('');
      return;
    }
    if (parsed.type === 'lightspeed_cmd') {
      if (!onLightSpeedCommand) {
        setStatusLog('Lệnh Light Speed chưa sẵn sàng.');
        return;
      }
      const targetQuery = parsed.targetQuery || selectedTarget?.displayName || 'self';
      const res = await onLightSpeedCommand(parsed.action, targetQuery);
      setStatusLog(res.message);
      if (res.ok) setCommandInput('');
      return;
    }
    if (parsed.type === 'supreme_mode') {
      const res = onSupremeMode?.() ?? { ok: false, message: 'Chưa sẵn sàng.' };
      setStatusLog(res.message);
      if (res.ok) setCommandInput('');
      return;
    }
    if (parsed.type === 'toggle_god_mode') {
      const res = onToggleGodMode?.() ?? { ok: false, enabled: false, message: 'Chưa sẵn sàng.' };
      setStatusLog(res.message);
      if (res.ok) setCommandInput('');
      return;
    }
    if (parsed.type === 'set_gravity') {
      const res = onSetGravity?.(parsed.factor) ?? { ok: false, message: 'Chưa sẵn sàng.' };
      setStatusLog(res.message);
      if (res.ok) setCommandInput('');
      return;
    }
    if (parsed.type === 'set_weather_override') {
      const res = onSetWeatherPreset?.(parsed.preset) ?? { ok: false, message: 'Chưa sẵn sàng.' };
      setStatusLog(res.message);
      if (res.ok) setCommandInput('');
      return;
    }
    if (parsed.type === 'boost_speed') {
      const res = onBoostSpeed?.(parsed.speedKmh) ?? { ok: false, message: 'Chưa sẵn sàng.' };
      setStatusLog(res.message);
      if (res.ok) setCommandInput('');
      return;
    }
    if (parsed.type === 'teleport_coords') {
      const res = onTeleportCoords?.(parsed.x, parsed.z) ?? { ok: false, message: 'Chưa sẵn sàng.' };
      setStatusLog(res.message);
      if (res.ok) setCommandInput('');
      return;
    }
    if (parsed.type === 'clear_traffic') {
      const res = onClearTraffic?.() ?? { ok: false, cleared: false, message: 'Chưa sẵn sàng.' };
      setStatusLog(res.message);
      if (res.ok) setCommandInput('');
      return;
    }
    if (parsed.type === 'announce') {
      const res = onAnnounce?.(parsed.message) ?? { ok: false, message: 'Chưa sẵn sàng.' };
      setStatusLog(res.message);
      if (res.ok) setCommandInput('');
      return;
    }
    if (parsed.type === 'give_admin') {
      if (!onGiveAdminRole) {
        logAction('Tính năng /give admin chưa sẵn sàng.', commandInput);
        return;
      }
      const res = await onGiveAdminRole(parsed.targetQuery, parsed.action);
      logAction(res.message, commandInput);
      if (res.ok) setCommandInput('');
      return;
    }
    if (parsed.type === 'unlock_flash') {
      onUnlockFlash?.();
      logAction('Đã mở khóa & trang bị THE FLASH (100,000 km/s · Admin Exclusive)!', commandInput);
      setCommandInput('');
      return;
    }
    if (parsed.type === 'flash_speed') {
      onUnlockFlash?.();
      onBoostSpeed?.(360_000_000);
      logAction('THE FLASH Speed Force MAX: 100,000 km/s (360,000,000 km/h)!', commandInput);
      setCommandInput('');
      return;
    }
    if (parsed.type === 'toggle_lightspeed') {
      const action = parsed.enabled ? 'unlock' : 'revoke';
      const res = (await onLightSpeedCommand?.(action, 'self')) ?? {
        ok: false,
        message: 'Lệnh Light Speed chưa sẵn sàng.',
      };
      logAction(res.message, commandInput);
      setCommandInput('');
      return;
    }
    if (parsed.type === 'set_superhuman') {
      const res = onSetSuperHumanEnabled?.(parsed.enabled) ?? {
        ok: false,
        message: 'Chưa sẵn sàng.',
      };
      logAction(res.message, commandInput);
      setCommandInput('');
      return;
    }
    if (parsed.type === 'set_admin_tier') {
      const mapped: AdminSpeedTier = !parsed.enabled
        ? 'admin'
        : parsed.tier === 'AdminSSS'
          ? 'adminsss'
          : parsed.tier === 'AdminSS'
            ? 'admins'
            : 'admin';
      onSelectAdminTier?.(mapped);
      logAction(`${parsed.tier} ${parsed.enabled ? 'ON' : 'OFF'} (tier: ${mapped})`, commandInput);
      setCommandInput('');
      return;
    }
    if (parsed.type === 'set_gold') {
      onSetGoldExact?.(parsed.amount);
      logAction(`Đã đặt Gold = ${parsed.amount.toLocaleString()} G`, commandInput);
      setCommandInput('');
      return;
    }
    if (parsed.type === 'show_help') {
      logAction(
        'Lệnh: /unlockflash, /flashspeed, /adminS|SS|SSS on|off, /lightspeed on|off, /superhuman on|off, /setgold <n>, /summonNPCspeed <n>, /resetworld, /setspawn, /status, /history, /playerinfo <tên>',
        commandInput,
      );
      setCommandInput('');
      return;
    }
    if (parsed.type === 'show_status') {
      const d = onGetDiagnostics?.();
      logAction(
        d
          ? `FPS: ${d.fps} (min ${d.minFps} / avg ${d.avgFps}) · DrawCalls: ${d.drawCalls} · NPCs: ${d.activePedestrians} · Objects: ${d.worldObjectCount}`
          : 'Chưa có dữ liệu diagnostics.',
        commandInput,
      );
      setActiveTab('logs');
      setCommandInput('');
      return;
    }
    if (parsed.type === 'show_history') {
      setActiveTab('logs');
      logAction(`Đang hiển thị ${commandHistory.length} lệnh gần nhất.`);
      setCommandInput('');
      return;
    }
    if (parsed.type === 'reset_world') {
      const r = onResetWorld?.() ?? { ok: false, message: 'Chưa sẵn sàng.' };
      logAction(r.message, commandInput);
      setCommandInput('');
      return;
    }
    if (parsed.type === 'set_spawn') {
      const r = onSetSpawn?.() ?? { ok: false, message: 'Chưa sẵn sàng.' };
      logAction(r.message, commandInput);
      setCommandInput('');
      return;
    }
    if (parsed.type === 'player_info') {
      const matches = await searchRegisteredUsers(parsed.targetQuery);
      const p = matches[0];
      logAction(
        p
          ? `${p.displayName} · ${p.uid.slice(0, 10)} · ${Number(p.gold ?? 0).toLocaleString()}G · Top ${Number(p.bestTopSpeedKmh ?? 0).toLocaleString()} km/h`
          : `Không tìm thấy "${parsed.targetQuery}".`,
        commandInput,
      );
      setCommandInput('');
      return;
    }
    } catch (err) {
      logAction(err instanceof Error ? err.message : 'Lỗi thực thi lệnh Admin.', commandInput);
    }
  };

  return (
    <div
      data-testid="admin-command-panel"
      style={{ left: `${pos.x}px`, top: `${pos.y}px` }}
      onKeyDown={(e) => {
        if (
          e.target instanceof HTMLInputElement ||
          e.target instanceof HTMLSelectElement ||
          e.target instanceof HTMLTextAreaElement
        ) {
          e.stopPropagation();
          e.nativeEvent.stopImmediatePropagation?.();
        }
      }}
      onKeyUp={(e) => {
        if (
          e.target instanceof HTMLInputElement ||
          e.target instanceof HTMLSelectElement ||
          e.target instanceof HTMLTextAreaElement
        ) {
          e.stopPropagation();
          e.nativeEvent.stopImmediatePropagation?.();
        }
      }}
      className="fixed z-40 w-[320px] max-w-[92vw] rounded-xl bg-zinc-950/95 border border-amber-400/70 shadow-2xl text-xs overflow-hidden opacity-100 pointer-events-auto"
    >
      {uiHidden && (
        <div className="px-2.5 py-0.5 bg-zinc-900/90 border-b border-zinc-800 text-[9px] text-amber-300 font-semibold">
          Admin Panel luôn giữ hiển thị (kể cả khi ẩn HUD)
        </div>
      )}
      {/* Draggable Header */}
      <div
        onPointerDown={(e) => {
          dragRef.current = { active: true, ox: e.clientX - pos.x, oy: e.clientY - pos.y };
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // ignore
          }
        }}
        onPointerMove={(e) => {
          if (!dragRef.current.active) return;
          const nextX = Math.max(8, Math.min(window.innerWidth - 280, e.clientX - dragRef.current.ox));
          const nextY = Math.max(8, Math.min(window.innerHeight - 60, e.clientY - dragRef.current.oy));
          setPos({ x: nextX, y: nextY });
        }}
        onPointerUp={() => {
          dragRef.current.active = false;
        }}
        onPointerCancel={() => {
          dragRef.current.active = false;
        }}
        className="flex items-center justify-between px-3 py-2 bg-gradient-to-r from-amber-500/20 via-zinc-900 to-cyan-500/15 border-b border-amber-500/40 cursor-grab active:cursor-grabbing select-none"
      >
        <div className="flex items-center gap-1.5 font-bold text-amber-300 text-[11px] uppercase tracking-wider">
          <ShieldAlert className="w-3.5 h-3.5 text-cyan-300" />
          <span>Admin Command Center 2.0</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label={minimized ? 'Expand Admin Panel' : 'Minimize Admin Panel'}
            onClick={(e) => {
              e.stopPropagation();
              setMinimized((prev) => !prev);
            }}
            className="p-1 rounded hover:bg-zinc-800 text-zinc-300 cursor-pointer"
          >
            {minimized ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            data-testid="admin-panel-close-btn"
            aria-label="Hide Admin Panel"
            onClick={(e) => {
              e.stopPropagation();
              onClose();
            }}
            className="p-1 rounded hover:bg-zinc-800 text-zinc-300 hover:text-rose-400 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {!minimized && (
        <div className="p-3 space-y-2.5 max-h-[68vh] overflow-y-auto custom-scroll">
          {/* v2.4.1 Beta Tab Navigation */}
          <div className="grid grid-cols-5 gap-1 p-1 rounded-lg bg-zinc-900 border border-zinc-800">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'world', label: 'World' },
                { id: 'players', label: 'Players' },
                { id: 'observe', label: 'Observe' },
                { id: 'logs', label: 'Logs' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                data-testid={`admin-tab-${t.id}`}
                onClick={() => {
                  setActiveTab(t.id);
                  if (t.id === 'observe') {
                    setObserveLoading(true);
                    setObserveError(null);
                    void searchRegisteredUsers('')
                      .then((rows) => {
                        const verifiedOnly = rows.filter(
                          (u) => Boolean(u.email) && u.emailVerified !== false,
                        );
                        setObservePlayers(verifiedOnly);
                      })
                      .catch(() => {
                        setObserveError('Không tải được danh sách người chơi (kiểm tra mạng / quyền Admin).');
                      })
                      .finally(() => setObserveLoading(false));
                  }
                }}
                className={`py-1 rounded text-[9.5px] font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                  activeTab === t.id
                    ? 'bg-gradient-to-r from-amber-400 to-cyan-400 text-zinc-950'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {activeTab === 'observe' && (
            <div data-testid="admin-observe-panel" className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-cyan-300">
                  <Eye className="w-3.5 h-3.5" />
                  <span>Observe Panel — Gmail đã xác minh ({observePlayers.length})</span>
                </div>
                <button
                  type="button"
                  disabled={observeLoading}
                  onClick={() => {
                    setObserveLoading(true);
                    setObserveError(null);
                    void searchRegisteredUsers('')
                      .then((rows) => {
                        setObservePlayers(
                          rows.filter((u) => Boolean(u.email) && u.emailVerified !== false),
                        );
                      })
                      .catch(() => {
                        setObserveError('Không thể làm mới danh sách.');
                      })
                      .finally(() => setObserveLoading(false));
                  }}
                  className="px-2 py-1 rounded bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-200 text-[10px] flex items-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Tải lại</span>
                </button>
              </div>

              {observeError && (
                <div className="px-2.5 py-1.5 rounded bg-rose-950/60 border border-rose-500/40 text-rose-200 text-[10px]">
                  {observeError}
                </div>
              )}

              <div className="max-h-56 overflow-y-auto custom-scroll space-y-1.5">
                {observeLoading ? (
                  <div className="text-[11px] text-zinc-400 py-3 text-center">
                    Đang tải trạng thái người chơi thực...
                  </div>
                ) : observePlayers.length === 0 ? (
                  <div className="text-[11px] text-zinc-500 py-3 text-center">
                    Chưa có tài khoản Gmail đã xác minh nào trong cơ sở dữ liệu.
                  </div>
                ) : (
                  observePlayers.map((p) => {
                    const lastSeenObj = p.lastSeenAt as { toMillis?: () => number; seconds?: number } | undefined;
                    const lastSeenMs =
                      typeof lastSeenObj?.toMillis === 'function'
                        ? lastSeenObj.toMillis()
                        : typeof lastSeenObj?.seconds === 'number'
                          ? lastSeenObj.seconds * 1000
                          : 0;
                    const isOnline = Boolean(p.online) && lastSeenMs > 0 && Date.now() - lastSeenMs < 180_000;
                    const isAdm = Boolean(p.adminUnlocked || p.grantedAdmin || isAuthorizedAdminEmail(p.email));
                    const shownId = isAdm ? ADMIN_NUMERIC_ID : p.numericId || p.uid.slice(0, 10);
                    return (
                      <div
                        key={p.uid}
                        className="p-2 rounded-lg bg-zinc-900/95 border border-zinc-800 space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span
                              className={`w-2 h-2 rounded-full shrink-0 ${
                                isOnline ? 'bg-emerald-400' : 'bg-zinc-600'
                              }`}
                              title={isOnline ? 'Đang Online' : 'Offline'}
                            />
                            <span className="text-[11px] font-bold text-white truncate">
                              {p.displayName}
                            </span>
                            {isAdm && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-amber-300 text-[9px] font-bold shrink-0">
                                ADMIN
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            data-testid={`observe-copy-id-${p.uid}`}
                            onClick={() => {
                              void navigator.clipboard?.writeText(shownId).catch(() => {});
                              setCopiedId(shownId);
                              setAdminGrantInput(shownId);
                              setStatusLog(`Đã copy ID ${shownId} & điền vào ô Give admin.`);
                              window.setTimeout(() => setCopiedId(null), 1600);
                            }}
                            title="Bấm để sao chép ID & điền vào ô Give admin"
                            className="px-1.5 py-0.5 rounded bg-zinc-950 border border-zinc-700 hover:border-cyan-400/60 text-cyan-300 font-mono text-[9.5px] inline-flex items-center gap-1 cursor-pointer shrink-0"
                          >
                            <span>{shownId}</span>
                            {copiedId === shownId ? (
                              <Check className="w-2.5 h-2.5 text-emerald-400" />
                            ) : (
                              <Copy className="w-2.5 h-2.5 text-zinc-400" />
                            )}
                          </button>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 text-[9.5px] text-zinc-300 font-mono-tabular">
                          <span className="truncate">Rank: {p.achievementRank || 'Rookie'}</span>
                          <span className="text-amber-300 truncate">
                            {Number(p.gold ?? 0).toLocaleString()} G
                          </span>
                          <span className="text-sky-300 truncate">
                            {Math.round(Number(p.bestTopSpeedKmh ?? 0)).toLocaleString()} km/h
                          </span>
                          <span className="text-zinc-400 truncate">Map: {p.selectedMap}</span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="p-2 rounded-lg bg-zinc-900/90 border border-amber-500/40 space-y-1.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                  Give admin (Nhập ID 10 số hoặc bấm vào ID phía trên)
                </div>
                <div className="flex items-center gap-1">
                  <input
                    type="text"
                    data-testid="observe-give-admin-input"
                    value={adminGrantInput}
                    onChange={(e) => setAdminGrantInput(e.target.value)}
                    placeholder="Nhập ID 10 số (vd: 5839201476)..."
                    className="flex-1 min-w-0 px-2 py-1 rounded bg-zinc-950 border border-zinc-700 text-white text-[10px] font-mono focus:outline-none focus:border-amber-400"
                  />
                  <button
                    type="button"
                    data-testid="observe-give-admin-btn"
                    onClick={() => {
                      const target = adminGrantInput.trim();
                      if (!target) {
                        setStatusLog('Hãy nhập ID 10 số hoặc tên người chơi.');
                        return;
                      }
                      void onGiveAdminRole?.(target, 'grant').then((r) => {
                        if (r) setStatusLog(r.message);
                      });
                    }}
                    className="px-2.5 py-1 rounded bg-amber-400 hover:bg-amber-300 text-zinc-950 font-bold text-[10px] cursor-pointer shrink-0"
                  >
                    Give admin
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'logs' && (
            <div className="space-y-2">
              {(() => {
                const diag = onGetDiagnostics?.();
                return (
                  <div className="p-2 rounded-lg bg-zinc-900 border border-cyan-500/40 text-[10px] font-mono space-y-1">
                    <div className="flex items-center gap-1 text-cyan-300 font-bold uppercase">
                      <Activity className="w-3 h-3" />
                      <span>System Diagnostics</span>
                    </div>
                    {diag ? (
                      <div className="grid grid-cols-2 gap-1 text-zinc-200">
                        <span>FPS: {diag.fps} (min {diag.minFps})</span>
                        <span>Avg FPS: {diag.avgFps}</span>
                        <span>DrawCalls: {diag.drawCalls}</span>
                        <span>NPCs: {diag.activePedestrians}</span>
                        <span className="col-span-2">Objects: {diag.worldObjectCount}</span>
                      </div>
                    ) : (
                      <div className="text-zinc-500">Diagnostics chưa sẵn sàng.</div>
                    )}
                  </div>
                );
              })()}
              <div className="p-2 rounded-lg bg-zinc-900 border border-zinc-800 space-y-1 max-h-40 overflow-y-auto custom-scroll">
                <div className="flex items-center gap-1 text-amber-300 font-bold text-[10px] uppercase">
                  <History className="w-3 h-3" />
                  <span>Command History ({commandHistory.length})</span>
                </div>
                {commandHistory.length === 0 ? (
                  <div className="text-[10px] text-zinc-500">Chưa có lệnh nào được chạy.</div>
                ) : (
                  commandHistory.map((line, i) => (
                    <div key={`${i}-${line.slice(0, 12)}`} className="text-[10px] font-mono text-zinc-300 border-b border-zinc-800/60 pb-0.5">
                      {line}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* Quick Admin Actions */}
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
            <button
              type="button"
              data-testid="admin-quick-flash"
              onClick={() => {
                onUnlockFlash?.();
                logAction('Đã mở khóa & trang bị THE FLASH (100,000 km/s)!', '/unlockflash');
              }}
              className="py-1.5 px-1.5 rounded-lg bg-red-600/25 hover:bg-red-500/35 border border-yellow-400/80 text-yellow-200 font-bold text-[10px] flex items-center justify-center gap-1 cursor-pointer"
            >
              <Zap className="w-3 h-3 shrink-0 text-yellow-300" />
              <span>THE FLASH</span>
            </button>

            <button
              type="button"
              data-testid="admin-quick-superhuman"
              onClick={() => {
                onUnlockSuperHuman();
                logAction('Đã mở khóa & trang bị Super Human!', '/superhuman on');
              }}
              className="py-1.5 px-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/70 text-rose-200 font-bold text-[10px] flex items-center justify-center gap-1 cursor-pointer"
            >
              <Sparkles className="w-3 h-3 shrink-0" />
              <span>Super Human</span>
            </button>

            <button
              type="button"
              data-testid="admin-quick-stackhp"
              onClick={() => {
                onStackHp(1);
                setStatusLog(`Super Human: +10,000 HP (×${superHumanHpStacks + 1})!`);
              }}
              className="py-1.5 px-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/70 text-sky-200 font-bold text-[10px] flex items-center justify-center gap-1 cursor-pointer"
            >
              <Sparkles className="w-3 h-3 shrink-0" />
              <span>+10K HP</span>
            </button>

            <button
              type="button"
              data-testid="admin-quick-samset"
              onClick={() => {
                onUnlockSamSet();
                logAction('Đã mở khóa & hóa thân Sấm sét!');
              }}
              className="py-1.5 px-1.5 rounded-lg bg-yellow-500/20 hover:bg-yellow-500/30 border border-yellow-400/70 text-yellow-200 font-bold text-[10px] flex items-center justify-center gap-1 cursor-pointer"
            >
              <Sparkles className="w-3 h-3 shrink-0" />
              <span>Sấm sét</span>
            </button>

            <button
              type="button"
              data-testid="admin-quick-14d"
              onClick={() => {
                onUnlock14D();
                setStatusLog('Đã mở khóa HYPERDRIVER X-14!');
              }}
              className="py-1.5 px-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/60 text-cyan-200 font-bold text-[10px] flex items-center justify-center gap-1 cursor-pointer"
            >
              <Sparkles className="w-3 h-3 shrink-0" />
              <span>Xe 14D</span>
            </button>

            <button
              type="button"
              data-testid="admin-quick-moto"
              onClick={() => {
                onUnlockMoto();
                setStatusLog('Đã mở khóa Motohyper (0G)!');
              }}
              className="py-1.5 px-1.5 rounded-lg bg-violet-500/20 hover:bg-violet-500/30 border border-violet-400/60 text-violet-200 font-bold text-[10px] flex items-center justify-center gap-1 cursor-pointer"
            >
              <Sparkles className="w-3 h-3 shrink-0" />
              <span>Moto (0G)</span>
            </button>

            <button
              type="button"
              data-testid="admin-quick-all7"
              onClick={() => {
                onUnlockAllCars();
                setStatusLog('Đã mở khóa toàn bộ 10 phương tiện!');
              }}
              className="py-1.5 px-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/60 text-emerald-200 font-bold text-[10px] flex items-center justify-center gap-1 cursor-pointer"
            >
              <Unlock className="w-3 h-3 shrink-0" />
              <span>Mở Hết</span>
            </button>

            <button
              type="button"
              data-testid="admin-quick-time"
              onClick={() => {
                const active = onToggleTimeUi();
                setStatusLog(active ? 'Đã mở Time UI cạnh nút TIMER!' : 'Đã ẩn Time UI.');
              }}
              className={`py-1.5 px-1.5 rounded-lg border font-bold text-[10px] flex items-center justify-center gap-1 cursor-pointer ${
                timeControlUnlocked
                  ? 'bg-cyan-500/25 border-cyan-400 text-cyan-200'
                  : 'bg-zinc-900 hover:bg-zinc-800 border-zinc-700 text-zinc-200'
              }`}
            >
              <Clock className="w-3 h-3 shrink-0" />
              <span>/time</span>
            </button>

            <button
              type="button"
              data-testid="admin-quick-100m"
              onClick={() => {
                onGrantGold(ADMIN_GRANT_GOLD_AMOUNT);
                setStatusLog('+100,000,000 Gold!');
              }}
              className="py-1.5 px-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/60 text-amber-200 font-bold text-[10px] flex items-center justify-center gap-1 cursor-pointer"
            >
              <Coins className="w-3 h-3 shrink-0" />
              <span>+100M G</span>
            </button>
          </div>

          {/* 1-Click NPC Speed Summon (/summonNPCspeed) */}
          <div className="p-2 rounded-lg bg-zinc-900/90 border border-zinc-800 space-y-1.5">
            <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-cyan-300">
              <span className="flex items-center gap-1">
                <Rocket className="w-3 h-3" />
                <span>/summonNPCspeed (Không cần gõ)</span>
              </span>
            </div>
            <div className="grid grid-cols-5 gap-1">
              {[500, 1000, 5000, 10000, 50000].map((spd) => (
                <button
                  key={spd}
                  type="button"
                  onClick={() => {
                    const ok = onSummonNpcSpeed(spd);
                    setStatusLog(
                      ok
                        ? `Đã triệu hồi NPC ${spd.toLocaleString()} km/h!`
                        : 'Chỉ triệu hồi được khi đang lái xe.',
                    );
                  }}
                  className="py-1 rounded bg-zinc-950 hover:bg-cyan-500/20 border border-zinc-700 hover:border-cyan-400 text-[10px] font-mono font-bold text-cyan-200 cursor-pointer"
                >
                  {spd >= 1000 ? `${spd / 1000}K` : spd}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1">
              <input
                type="number"
                min={10}
                value={npcSpeedDraft}
                onChange={(e) => setNpcSpeedDraft(e.target.value)}
                className="flex-1 px-2 py-1 rounded bg-zinc-950 border border-zinc-700 text-white font-mono text-[10px]"
              />
              <button
                type="button"
                onClick={() => {
                  const spd = Math.max(10, Math.round(Number(npcSpeedDraft) || 500));
                  const ok = onSummonNpcSpeed(spd);
                  setStatusLog(
                    ok
                      ? `Đã triệu hồi NPC ${spd.toLocaleString()} km/h!`
                      : 'Chỉ triệu hồi được khi đang lái xe.',
                  );
                }}
                className="px-2 py-1 rounded bg-cyan-500 hover:bg-cyan-400 text-zinc-950 font-bold text-[10px] cursor-pointer"
              >
                Triệu Hồi
              </button>
            </div>
          </div>

          {/* 1-Click Server Peers TP & Give */}
          <div className="pt-2 border-t border-zinc-800 space-y-1.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-300 flex items-center justify-between">
              <span className="flex items-center gap-1">
                <Users className="w-3 h-3" />
                <span>Người chơi trong Server ({mpPeers.length})</span>
              </span>
              {!mpConnected && <span className="text-[9px] text-zinc-500">Chưa vào MP</span>}
            </div>
            <div className="flex items-center gap-1">
              <select
                data-testid="admin-give-car-select"
                value={giftCarId}
                onChange={(e) => setGiftCarId(e.target.value as VehicleStyleId)}
                className="flex-1 px-2 py-1 rounded bg-zinc-900 border border-zinc-700 text-white text-[10px]"
              >
                {VEHICLE_LIST.filter((v) => v.id !== 'super_human' && v.id !== 'the_flash').map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={1}
                data-testid="admin-mp-gold-input"
                value={giftGoldInput}
                onChange={(e) => setGiftGoldInput(e.target.value)}
                title="Số Gold tặng nhanh trong server"
                className="w-20 px-2 py-1 rounded bg-zinc-900 border border-zinc-700 text-amber-300 font-mono text-[10px]"
              />
            </div>
            {mpConnected && mpPeers.length > 0 ? (
              <div className="max-h-36 overflow-y-auto custom-scroll space-y-1">
                {mpPeers.map((peer) => {
                  const av = AVATARS.find((a) => a.id === peer.avatarId) ?? AVATARS[0];
                  return (
                    <div
                      key={peer.id}
                      data-testid={`admin-mp-peer-${peer.id}`}
                      className="p-1.5 rounded-lg bg-zinc-900 border border-zinc-800 flex items-center justify-between gap-1.5"
                    >
                      <div className="flex items-center gap-1.5 min-w-0 flex-1">
                        <span
                          className="w-5 h-5 rounded font-bold text-[9px] flex items-center justify-center shrink-0"
                          style={{ backgroundColor: av.bgHex, color: av.fgHex }}
                        >
                          {av.shortTag}
                        </span>
                        <div className="min-w-0">
                          <div className="text-[10px] font-bold text-white truncate">
                            {peer.name} <span className="text-zinc-400 font-mono">#{peer.id}</span>
                          </div>
                          <div className="text-[9px] text-cyan-300 truncate">
                            {VEHICLES[peer.vehicleId]?.name ?? peer.vehicleId}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          data-testid={`admin-tp-btn-${peer.id}`}
                          onClick={() => {
                            const res = onTeleportToPlayer?.(peer.id);
                            if (res) setStatusLog(res.message);
                          }}
                          className="px-1.5 py-1 rounded bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-[9px] flex items-center gap-0.5 cursor-pointer"
                        >
                          <Navigation className="w-2.5 h-2.5" />
                          <span>TP</span>
                        </button>
                        <button
                          type="button"
                          data-testid={`admin-give-btn-${peer.id}`}
                          onClick={() => {
                            void onGiveVehicleInServer?.(peer.id, giftCarId).then((r) => {
                              if (r) setStatusLog(r.message);
                            });
                          }}
                          className="px-1.5 py-1 rounded bg-cyan-500 hover:bg-cyan-400 text-zinc-950 font-bold text-[9px] cursor-pointer"
                        >
                          Tặng Xe
                        </button>
                        <button
                          type="button"
                          data-testid={`admin-givegold-btn-${peer.id}`}
                          onClick={() => {
                            const amt = Math.max(1, Math.round(Number(giftGoldInput) || 5000));
                            void onGiveGoldInServer?.(peer.id, amt).then((r) => {
                              if (r) setStatusLog(r.message);
                            });
                          }}
                          className="px-1.5 py-1 rounded bg-amber-400 hover:bg-amber-300 text-zinc-950 font-bold text-[9px] cursor-pointer"
                        >
                          +Gold
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="text-[10px] text-zinc-500">
                {mpConnected
                  ? 'Chưa có người chơi khác trong phòng.'
                  : 'Vào Multiplayer để TP, Tặng Xe hoặc +Gold trực tiếp.'}
              </div>
            )}
          </div>

          {/* Server-Verified LIGHT SPEED (300,000 km/s) Control */}
          <div className="pt-2 border-t border-zinc-800 space-y-1.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-cyan-300 flex items-center justify-between">
              <span className="flex items-center gap-1">
                <Sparkles className="w-3 h-3" />
                <span>LIGHT SPEED (300,000 km/s · Server Auth)</span>
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1">
              <button
                type="button"
                data-testid="admin-ls-unlock-self"
                onClick={() => {
                  const target = selectedTarget?.displayName || 'self';
                  void onLightSpeedCommand?.('unlock', target).then((r) => {
                    if (r) setStatusLog(r.message);
                  });
                }}
                className="py-1.5 px-1.5 rounded bg-cyan-500 hover:bg-cyan-400 text-zinc-950 font-bold text-[10px] cursor-pointer"
              >
                Mở Light Speed
              </button>
              <button
                type="button"
                data-testid="admin-ls-revoke-self"
                onClick={() => {
                  const target = selectedTarget?.displayName || 'self';
                  void onLightSpeedCommand?.('revoke', target).then((r) => {
                    if (r) setStatusLog(r.message);
                  });
                }}
                className="py-1.5 px-1.5 rounded bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/60 text-rose-200 font-bold text-[10px] cursor-pointer"
              >
                Thu Hồi
              </button>
              <button
                type="button"
                data-testid="admin-ls-status-self"
                onClick={() => {
                  const target = selectedTarget?.displayName || 'self';
                  void onLightSpeedCommand?.('status', target).then((r) => {
                    if (r) setStatusLog(r.message);
                  });
                }}
                className="py-1.5 px-1.5 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 font-bold text-[10px] cursor-pointer"
              >
                Trạng Thái
              </button>
            </div>
            {mpConnected && mpPeers.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {mpPeers.map((peer) => (
                  <button
                    key={peer.id}
                    type="button"
                    data-testid={`admin-ls-unlock-peer-${peer.id}`}
                    onClick={() => {
                      void onLightSpeedCommand?.('unlock', peer.id).then((r) => {
                        if (r) setStatusLog(r.message);
                      });
                    }}
                    className="px-1.5 py-0.5 rounded bg-cyan-500/15 hover:bg-cyan-500/30 border border-cyan-400/50 text-cyan-200 text-[9px] font-semibold cursor-pointer"
                  >
                    +LS {peer.name}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Supreme Admin Quick Controls */}
          <div className="p-2 rounded-lg bg-amber-950/30 border border-amber-500/40 space-y-1.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
              Quyền Lệnh Tối Cao (Supreme)
            </div>
            <div className="grid grid-cols-3 gap-1">
              <button
                type="button"
                data-testid="admin-supreme-btn"
                onClick={() => {
                  const r = onSupremeMode?.();
                  if (r) setStatusLog(r.message);
                }}
                className="py-1 px-1.5 rounded bg-amber-400 hover:bg-amber-300 text-zinc-950 font-bold text-[10px] cursor-pointer"
              >
                /supreme
              </button>
              <button
                type="button"
                data-testid="admin-god-btn"
                onClick={() => {
                  const r = onToggleGodMode?.();
                  if (r) setStatusLog(r.message);
                }}
                className="py-1 px-1.5 rounded bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/60 text-emerald-200 font-bold text-[10px] cursor-pointer"
              >
                /god
              </button>
              <button
                type="button"
                data-testid="admin-cleartraffic-btn"
                onClick={() => {
                  const r = onClearTraffic?.();
                  if (r) setStatusLog(r.message);
                }}
                className="py-1 px-1.5 rounded bg-zinc-800 hover:bg-zinc-700 border border-zinc-600 text-zinc-200 font-bold text-[10px] cursor-pointer"
              >
                /cleartraffic
              </button>
              <button
                type="button"
                onClick={() => {
                  const r = onSetGravity?.(0.2);
                  if (r) setStatusLog(r.message);
                }}
                className="py-1 px-1.5 rounded bg-violet-500/20 hover:bg-violet-500/35 border border-violet-400/50 text-violet-200 font-bold text-[10px] cursor-pointer"
              >
                Grav 0.2x
              </button>
              <button
                type="button"
                onClick={() => {
                  const r = onSetGravity?.(null);
                  if (r) setStatusLog(r.message);
                }}
                className="py-1 px-1.5 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-300 font-bold text-[10px] cursor-pointer"
              >
                Grav 1x
              </button>
              <button
                type="button"
                onClick={() => {
                  const r = onBoostSpeed?.(50000);
                  if (r) setStatusLog(r.message);
                }}
                className="py-1 px-1.5 rounded bg-cyan-500/20 hover:bg-cyan-500/35 border border-cyan-400/50 text-cyan-200 font-bold text-[10px] cursor-pointer"
              >
                Boost 50k
              </button>
              <button
                type="button"
                onClick={() => {
                  const r = onSetWeatherPreset?.('storm');
                  if (r) setStatusLog(r.message);
                }}
                className="py-1 px-1.5 rounded bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/50 text-sky-200 font-bold text-[10px] cursor-pointer"
              >
                Bão Đêm
              </button>
              <button
                type="button"
                onClick={() => {
                  const r = onSetWeatherPreset?.('sunset');
                  if (r) setStatusLog(r.message);
                }}
                className="py-1 px-1.5 rounded bg-orange-500/20 hover:bg-orange-500/35 border border-orange-400/50 text-orange-200 font-bold text-[10px] cursor-pointer"
              >
                Hoàng Hôn
              </button>
              <button
                type="button"
                onClick={() => {
                  const r = onSetWeatherPreset?.('clear');
                  if (r) logAction(r.message, '/weather clear');
                }}
                className="py-1 px-1.5 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 font-bold text-[10px] cursor-pointer"
              >
                Trời Quang
              </button>
              <button
                type="button"
                onClick={() => {
                  onSelectAdminTier?.('admin');
                  logAction('Đã đặt cấp độ AdminS (on).', '/adminS on');
                }}
                className="py-1 px-1.5 rounded bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/50 text-amber-200 font-bold text-[10px] cursor-pointer"
              >
                AdminS
              </button>
              <button
                type="button"
                onClick={() => {
                  onSelectAdminTier?.('admins');
                  logAction('Đã đặt cấp độ AdminSS (on).', '/adminSS on');
                }}
                className="py-1 px-1.5 rounded bg-cyan-500/20 hover:bg-cyan-500/35 border border-cyan-400/50 text-cyan-200 font-bold text-[10px] cursor-pointer"
              >
                AdminSS
              </button>
              <button
                type="button"
                onClick={() => {
                  onSelectAdminTier?.('adminsss');
                  logAction('Đã đặt cấp độ AdminSSS (on).', '/adminSSS on');
                }}
                className="py-1 px-1.5 rounded bg-rose-500/25 hover:bg-rose-500/40 border border-rose-400/60 text-rose-200 font-bold text-[10px] cursor-pointer"
              >
                AdminSSS
              </button>
              <button
                type="button"
                onClick={() => {
                  const r = onResetWorld?.();
                  if (r) logAction(r.message, '/resetworld');
                }}
                className="py-1 px-1.5 rounded bg-zinc-800 hover:bg-zinc-700 border border-zinc-600 text-zinc-200 font-bold text-[10px] cursor-pointer"
              >
                /resetworld
              </button>
              <button
                type="button"
                onClick={() => {
                  const r = onSetSpawn?.();
                  if (r) logAction(r.message, '/setspawn');
                }}
                className="py-1 px-1.5 rounded bg-zinc-800 hover:bg-zinc-700 border border-zinc-600 text-zinc-200 font-bold text-[10px] cursor-pointer col-span-2"
              >
                /setspawn
              </button>
            </div>
          </div>

          {/* Grant / Revoke Admin Role (Offline + Online) */}
          <div
            data-testid="admin-give-admin-section"
            className="p-2 rounded-lg bg-zinc-900/90 border border-amber-500/40 space-y-1.5"
          >
            <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
              /give admin &amp; Thu hồi (Online + Offline)
            </div>
            <div className="flex items-center gap-1">
              <input
                type="text"
                data-testid="admin-grant-name-input"
                value={adminGrantInput}
                onChange={(e) => setAdminGrantInput(e.target.value)}
                placeholder="Nhập tên hoặc ID 10 số..."
                className="flex-1 min-w-0 px-2 py-1 rounded bg-zinc-950 border border-zinc-700 text-white text-[10px] focus:outline-none focus:border-amber-400"
              />
              <button
                type="button"
                data-testid="admin-grant-role-btn"
                onClick={() => {
                  const target = (adminGrantInput.trim() || selectedTarget?.displayName || '').trim();
                  if (!target) {
                    setStatusLog('Hãy nhập tên người chơi cần cấp quyền Admin.');
                    return;
                  }
                  void onGiveAdminRole?.(target, 'grant').then((r) => {
                    if (r) setStatusLog(r.message);
                  });
                }}
                className="px-2 py-1 rounded bg-amber-400 hover:bg-amber-300 text-zinc-950 font-bold text-[10px] cursor-pointer shrink-0"
              >
                Cấp Admin
              </button>
              <button
                type="button"
                data-testid="admin-revoke-role-btn"
                onClick={() => {
                  const target = (adminGrantInput.trim() || selectedTarget?.displayName || '').trim();
                  if (!target) {
                    setStatusLog('Hãy nhập tên người chơi cần thu hồi Admin.');
                    return;
                  }
                  void onGiveAdminRole?.(target, 'revoke').then((r) => {
                    if (r) setStatusLog(r.message);
                  });
                }}
                className="px-2 py-1 rounded bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/60 text-rose-200 font-bold text-[10px] cursor-pointer shrink-0"
              >
                Thu hồi
              </button>
            </div>
            {grantedAdminNames.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {grantedAdminNames.map((n) => (
                  <button
                    key={n}
                    type="button"
                    title="Bấm để thu hồi quyền Admin"
                    onClick={() => {
                      void onGiveAdminRole?.(n, 'revoke').then((r) => {
                        if (r) setStatusLog(r.message);
                      });
                    }}
                    className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-400/50 text-amber-200 text-[9px] font-semibold cursor-pointer hover:bg-rose-500/25 hover:border-rose-400 hover:text-rose-200"
                  >
                    {n} ×
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Command CLI Input */}
          <form onSubmit={(e) => void handleRunCommand(e)} className="flex items-center gap-1.5">
            <input
              type="text"
              data-testid="admin-cli-input"
              value={commandInput}
              onChange={(e) => setCommandInput(e.target.value)}
              placeholder="/give admin <tên>, /give ssc <tên>, /god, /supreme..."
              className="flex-1 px-2.5 py-1.5 rounded-lg bg-zinc-900 border border-zinc-700 text-white placeholder-zinc-500 text-[11px] font-mono focus:outline-none focus:border-amber-400"
            />
            <button
              type="submit"
              data-testid="admin-cli-submit"
              className="px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>

          {statusLog && (
            <div
              data-testid="admin-status-log"
              className="px-2.5 py-1.5 rounded bg-zinc-900 border border-zinc-800 text-[11px] text-amber-200"
            >
              {statusLog}
            </div>
          )}

          {/* Real Account Search & Gift Section */}
          <div className="pt-2 border-t border-zinc-800 space-y-2">
            <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-1">
              <Gift className="w-3 h-3 text-amber-400" />
              <span>Tìm tài khoản thực &amp; Tặng quà</span>
            </div>

            <form onSubmit={(e) => void handleSearchPlayers(e)} className="flex items-center gap-1.5">
              <input
                type="text"
                data-testid="admin-player-search-input"
                value={playerQuery}
                onChange={(e) => setPlayerQuery(e.target.value)}
                placeholder="Tên, UID hoặc Gmail..."
                className="flex-1 px-2.5 py-1 rounded bg-zinc-900 border border-zinc-700 text-white text-[11px] focus:outline-none focus:border-amber-400"
              />
              <button
                type="submit"
                disabled={searching}
                className="px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-200 cursor-pointer"
              >
                <Search className="w-3.5 h-3.5" />
              </button>
            </form>

            <div className="max-h-32 overflow-y-auto custom-scroll space-y-1">
              {players.length === 0 ? (
                <div className="text-[10px] text-zinc-500 py-1">
                  {searching ? 'Đang tải danh sách...' : 'Chưa có tài khoản đăng nhập Firestore.'}
                </div>
              ) : (
                players.slice(0, 12).map((p) => {
                  const av = AVATARS.find((a) => a.id === p.avatarId) ?? AVATARS[0];
                  const isSelected = selectedTarget?.uid === p.uid;
                  return (
                    <button
                      key={p.uid}
                      type="button"
                      onClick={() => setSelectedTarget(p)}
                      className={`w-full p-1.5 rounded-lg border text-left flex items-center gap-2 cursor-pointer ${
                        isSelected
                          ? 'bg-amber-500/15 border-amber-400'
                          : 'bg-zinc-900/90 border-zinc-800 hover:border-zinc-700'
                      }`}
                    >
                      <span
                        className="w-6 h-6 rounded font-display font-bold text-[9px] flex items-center justify-center shrink-0"
                        style={{ backgroundColor: av.bgHex, color: av.fgHex }}
                      >
                        {av.shortTag}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-[11px] font-bold text-white truncate">
                          {p.displayName}
                        </div>
                        <div className="text-[9px] text-zinc-400 truncate font-mono">
                          {p.uid.slice(0, 10)} · {Number(p.gold ?? 0).toLocaleString()}G
                          {p.email ? ` · ${p.email}` : ''}
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {selectedTarget && (
              <div className="p-2 rounded-lg bg-zinc-900 border border-zinc-700 space-y-1.5">
                <div className="text-[10px] font-semibold text-amber-300 truncate">
                  Tặng cho: {selectedTarget.displayName}
                </div>
                <div className="flex items-center gap-1">
                  <select
                    value={giftCarId}
                    onChange={(e) => setGiftCarId(e.target.value as VehicleStyleId)}
                    className="flex-1 px-2 py-1 rounded bg-zinc-950 border border-zinc-700 text-white text-[10px]"
                  >
                    {VEHICLE_LIST.filter((v) => !v.isAdminExclusive).map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => void handleGiftPlayer(selectedTarget, { vehicleId: giftCarId })}
                    className="px-2 py-1 rounded bg-cyan-500 hover:bg-cyan-400 text-zinc-950 font-bold text-[10px] cursor-pointer"
                  >
                    Tặng Xe
                  </button>
                </div>
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    min={1}
                    value={giftGoldInput}
                    onChange={(e) => setGiftGoldInput(e.target.value)}
                    className="flex-1 px-2 py-1 rounded bg-zinc-950 border border-zinc-700 text-white font-mono text-[10px]"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      void handleGiftPlayer(selectedTarget, {
                        goldAmount: Number(giftGoldInput) || 0,
                      })
                    }
                    className="px-2 py-1 rounded bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-[10px] cursor-pointer"
                  >
                    Tặng Gold
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
