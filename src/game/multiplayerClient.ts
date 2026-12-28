import {
  MultiplayerChatMessage,
  MultiplayerPeerState,
  MultiplayerRaceUiState,
  MultiplayerRoomSummary,
  MultiplayerUiState,
  ONLINE_NETWORK_LABEL,
} from './multiplayerShared';
import {
  AvatarId,
  MapId,
  SpaceDestinationId,
  VehicleCustomization,
  VehicleStyleId,
} from './types';

interface ServerRaceWire {
  mode: 'duel_100km' | 'ai_circuit_race' | 'pursuit_chase';
  mapId: MapId;
  startAtMs: number;
  finishZ: number;
  lanes: Record<string, number>;
  winnerId: string | null;
  winnerName: string | null;
  finishTimeSec: number | null;
  totalLaps?: number;
  chaserId?: string | null;
  chaserName?: string | null;
  runnerId?: string | null;
  runnerName?: string | null;
  catchHoldSec?: number;
  catchTargetSec?: number;
  durationSec?: number;
}

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private peers = new Map<string, MultiplayerPeerState>();
  private availableRooms: MultiplayerRoomSummary[] = [];
  private chatMessages: MultiplayerChatMessage[] = [];
  private race: MultiplayerRaceUiState | null = null;
  private status: MultiplayerUiState['status'] = 'disconnected';
  private roomCode: string | null = null;
  private roomName: string | null = null;
  private playerId: string | null = null;
  private playerName = 'Racer';
  private avatarId: AvatarId = 'helmet_gold';
  private customAvatarDataUrl: string | null = null;
  private isAdminVerified = false;
  private rankName = 'Rookie';
  private latencyMs: number | null = null;
  private errorMessage: string | null = null;
  private networkLabel = ONLINE_NETWORK_LABEL;
  private isHost = false;
  private lastSendMs = 0;
  private lastPingMs = 0;
  private serverClockOffsetMs = 0;
  private pendingGiveResolvers: Array<(res: { ok: boolean; message: string }) => void> = [];
  private pendingGiveGoldResolvers: Array<(res: { ok: boolean; message: string }) => void> = [];
  private pendingLightSpeedResolvers: Array<
    (res: { ok: boolean; granted: boolean; targetName: string; message: string }) => void
  > = [];

  private onChange: ((state: MultiplayerUiState) => void) | null = null;
  private onRemoteMapSync: ((mapId: MapId) => void) | null = null;
  private onVehicleGifted: ((vehicleId: VehicleStyleId, fromName: string) => void) | null = null;
  private onGoldGifted: ((goldAmount: number, fromName: string) => void) | null = null;
  private onRaceInit: ((race: MultiplayerRaceUiState) => void) | null = null;
  private onRaceFinished:
    | ((winnerId: string, winnerName: string, finishTimeSec: number) => void)
    | null = null;
  private onLightSpeedGranted: ((granted: boolean, adminEmail: string) => void) | null = null;

  constructor(
    onChange?: (state: MultiplayerUiState) => void,
    onRemoteMapSync?: (mapId: MapId) => void,
    handlers?: {
      onVehicleGifted?: (vehicleId: VehicleStyleId, fromName: string) => void;
      onGoldGifted?: (goldAmount: number, fromName: string) => void;
      onRaceInit?: (race: MultiplayerRaceUiState) => void;
      onRaceFinished?: (winnerId: string, winnerName: string, finishTimeSec: number) => void;
      onLightSpeedGranted?: (granted: boolean, adminEmail: string) => void;
    },
  ) {
    this.onChange = onChange ?? null;
    this.onRemoteMapSync = onRemoteMapSync ?? null;
    this.onVehicleGifted = handlers?.onVehicleGifted ?? null;
    this.onGoldGifted = handlers?.onGoldGifted ?? null;
    this.onRaceInit = handlers?.onRaceInit ?? null;
    this.onRaceFinished = handlers?.onRaceFinished ?? null;
    this.onLightSpeedGranted = handlers?.onLightSpeedGranted ?? null;
  }

  public setLocalProfile(
    name: string,
    avatarId: AvatarId,
    customAvatarDataUrl?: string | null,
    rankName?: string,
  ): void {
    const cleanName = name.trim().slice(0, 20);
    if (cleanName) this.playerName = cleanName;
    this.avatarId = avatarId;
    if (customAvatarDataUrl !== undefined) {
      this.customAvatarDataUrl = customAvatarDataUrl;
    }
    if (rankName !== undefined && rankName.trim()) {
      this.rankName = rankName.trim().slice(0, 24);
    }
    if (this.isConnectedInRoom() && this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(
        JSON.stringify({
          t: 'profile_update',
          avatarId: this.avatarId,
          customAvatarDataUrl: this.customAvatarDataUrl,
          rankName: this.rankName,
        }),
      );
    }
  }

  public getServerNowMs(): number {
    return Date.now() + this.serverClockOffsetMs;
  }

  public getRaceState(): MultiplayerRaceUiState | null {
    if (!this.race) return null;
    const now = this.getServerNowMs();
    const remMs = this.race.startAtMs - now;
    const started = remMs <= 0;
    const countdownSec = started ? 0 : Math.ceil(remMs / 1000);
    const elapsedSec = started
      ? this.race.finished && this.race.finishTimeSec !== null
        ? this.race.finishTimeSec
        : Math.max(0, (now - this.race.startAtMs) / 1000)
      : 0;
    return {
      ...this.race,
      countdownSec,
      started,
      elapsedSec,
    };
  }

  public clearRace(): void {
    if (this.race) {
      this.race = null;
      this.emitState();
    }
  }

  private emitState(): void {
    this.onChange?.(this.getUiState());
  }

  public getUiState(): MultiplayerUiState & { isHost: boolean } {
    return {
      status: this.status,
      roomCode: this.roomCode,
      roomName: this.roomName,
      isHost: this.isHost,
      playerId: this.playerId,
      playerName: this.playerName,
      avatarId: this.avatarId,
      customAvatarDataUrl: this.customAvatarDataUrl,
      isAdminVerified: this.isAdminVerified,
      latencyMs: this.latencyMs,
      peers: Array.from(this.peers.values()),
      availableRooms: this.availableRooms,
      chatMessages: this.chatMessages,
      race: this.getRaceState(),
      errorMessage: this.errorMessage,
      networkLabel: this.networkLabel,
    };
  }

  public getPeers(): MultiplayerPeerState[] {
    return Array.from(this.peers.values());
  }

  public isConnectedInRoom(): boolean {
    return this.status === 'connected' && Boolean(this.roomCode);
  }

  private ensureSocket(background = false): Promise<void> {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      return Promise.resolve();
    }
    if (this.ws && this.ws.readyState === WebSocket.CONNECTING) {
      return new Promise((resolve, reject) => {
        const ws = this.ws!;
        const onOpen = () => {
          ws.removeEventListener('open', onOpen);
          ws.removeEventListener('error', onErr);
          resolve();
        };
        const onErr = () => {
          ws.removeEventListener('open', onOpen);
          ws.removeEventListener('error', onErr);
          reject(new Error('WebSocket connection failed'));
        };
        ws.addEventListener('open', onOpen);
        ws.addEventListener('error', onErr);
      });
    }

    if (!background) {
      this.status = 'connecting';
      this.errorMessage = null;
      this.emitState();
    }

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws`;

    return new Promise((resolve, reject) => {
      const ws = new WebSocket(url);
      this.ws = ws;

      const onInitialOpen = () => {
        ws.removeEventListener('open', onInitialOpen);
        ws.removeEventListener('error', onInitialErr);
        resolve();
      };
      const onInitialErr = () => {
        ws.removeEventListener('open', onInitialOpen);
        ws.removeEventListener('error', onInitialErr);
        if (!background) {
          this.status = 'error';
          this.errorMessage = 'Không thể kết nối máy chủ Online Multiplayer.';
          this.emitState();
        }
        reject(new Error('WebSocket connection failed'));
      };

      ws.addEventListener('open', onInitialOpen);
      ws.addEventListener('error', onInitialErr);

      ws.addEventListener('message', (event) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(String(event.data)) as Record<string, unknown>;
        } catch {
          return;
        }
        this.handleMessage(msg);
      });

      ws.addEventListener('close', () => {
        this.peers.clear();
        this.chatMessages = [];
        this.race = null;
        this.roomCode = null;
        this.roomName = null;
        this.latencyMs = null;
        this.status = 'disconnected';
        this.ws = null;
        this.emitState();
      });
    });
  }

  private handleMessage(msg: Record<string, unknown>): void {
    const now = performance.now();
    switch (msg.t) {
      case 'welcome':
        this.playerId = (msg.id as string) || null;
        if (typeof msg.serverTs === 'number') {
          this.serverClockOffsetMs = msg.serverTs - Date.now();
        }
        this.networkLabel = (msg.networkLabel as string) || this.networkLabel;
        this.availableRooms = (msg.rooms as MultiplayerRoomSummary[]) || [];
        if (this.status === 'connecting') this.status = 'disconnected';
        this.emitState();
        break;
      case 'rooms_list':
        this.networkLabel = (msg.networkLabel as string) || this.networkLabel;
        this.availableRooms = (msg.rooms as MultiplayerRoomSummary[]) || [];
        this.emitState();
        break;
      case 'joined': {
        const room = msg.room as MultiplayerRoomSummary;
        this.roomCode = room.code;
        this.roomName = room.name;
        this.playerId = (msg.playerId as string) || this.playerId;
        this.isAdminVerified = Boolean(msg.isAdminVerified);
        this.status = 'connected';
        this.errorMessage = null;
        this.peers.clear();
        const list = (msg.peers as MultiplayerPeerState[]) || [];
        for (const p of list) {
          this.peers.set(p.id, { ...p, updatedAtMs: now });
        }
        this.chatMessages = Array.isArray(msg.chatHistory)
          ? (msg.chatHistory as MultiplayerChatMessage[])
          : [];
        this.race = null;
        if (typeof msg.lightSpeedGranted === 'boolean' && msg.lightSpeedGranted) {
          this.onLightSpeedGranted?.(true, 'server');
        }
        this.onRemoteMapSync?.(room.mapId);
        this.sendPing();
        this.emitState();
        break;
      }
      case 'auth_status': {
        this.isAdminVerified = Boolean(msg.isAdminVerified);
        this.emitState();
        break;
      }
      case 'left':
        this.peers.clear();
        this.chatMessages = [];
        this.race = null;
        this.roomCode = null;
        this.roomName = null;
        this.isHost = false;
        this.isAdminVerified = false;
        this.latencyMs = null;
        this.status = 'disconnected';
        this.emitState();
        break;
      case 'peer_joined': {
        const peer = msg.peer as MultiplayerPeerState;
        if (peer && peer.id !== this.playerId) {
          this.peers.set(peer.id, { ...peer, updatedAtMs: now });
          this.emitState();
        }
        break;
      }
      case 'peer_left': {
        const id = msg.id as string;
        if (this.peers.delete(id)) {
          this.emitState();
        }
        break;
      }
      case 'peer_state': {
        const peer = msg.peer as MultiplayerPeerState;
        if (peer && peer.id !== this.playerId) {
          this.peers.set(peer.id, { ...peer, updatedAtMs: now });
        }
        break;
      }
      case 'peer_profile_updated': {
        const id = String(msg.id || '');
        const existing = this.peers.get(id);
        if (existing) {
          this.peers.set(id, {
            ...existing,
            avatarId: (msg.avatarId as AvatarId) ?? existing.avatarId,
            customAvatarDataUrl:
              msg.customAvatarDataUrl === null
                ? null
                : (typeof msg.customAvatarDataUrl === 'string'
                    ? msg.customAvatarDataUrl
                    : existing.customAvatarDataUrl),
            rankName: typeof msg.rankName === 'string' ? msg.rankName : existing.rankName,
            isAdminVerified:
              typeof msg.isAdminVerified === 'boolean'
                ? msg.isAdminVerified
                : existing.isAdminVerified,
          });
          this.emitState();
        }
        break;
      }
      case 'lightspeed_granted': {
        const granted = Boolean(msg.granted);
        const adminEmail = typeof msg.adminEmail === 'string' ? msg.adminEmail : 'admin';
        this.onLightSpeedGranted?.(granted, adminEmail);
        break;
      }
      case 'lightspeed_cmd_ack': {
        const resolver = this.pendingLightSpeedResolvers.shift();
        if (resolver) {
          resolver({
            ok: Boolean(msg.ok),
            granted: Boolean(msg.granted),
            targetName: String(msg.targetName || ''),
            message: String(msg.message || ''),
          });
        }
        break;
      }
      case 'chat_message': {
        const cm = msg.msg as MultiplayerChatMessage | undefined;
        if (!cm || typeof cm.text !== 'string') break;
        if (!this.chatMessages.some((m) => m.id === cm.id)) {
          this.chatMessages = [...this.chatMessages.slice(-59), cm];
          this.emitState();
        }
        break;
      }
      case 'vehicle_gifted': {
        const vehicleId = msg.vehicleId as VehicleStyleId | undefined;
        const fromName = typeof msg.fromName === 'string' ? msg.fromName : 'Admin';
        if (vehicleId) {
          this.onVehicleGifted?.(vehicleId, fromName);
        }
        break;
      }
      case 'give_ack': {
        const resolver = this.pendingGiveResolvers.shift();
        if (resolver) {
          const ok = Boolean(msg.ok);
          const message = ok
            ? `Đã tặng ${String(msg.vehicleId)} cho ${String(msg.targetName)} (${String(msg.targetId)})!`
            : String(msg.message || 'Tặng xe thất bại.');
          resolver({ ok, message });
        }
        break;
      }
      case 'gold_gifted': {
        const goldAmount = Math.max(0, Math.round(Number(msg.goldAmount) || 0));
        const fromName = typeof msg.fromName === 'string' ? msg.fromName : 'Admin';
        if (goldAmount > 0) {
          this.onGoldGifted?.(goldAmount, fromName);
        }
        break;
      }
      case 'give_gold_ack': {
        const resolver = this.pendingGiveGoldResolvers.shift();
        if (resolver) {
          const ok = Boolean(msg.ok);
          const amt = Math.max(0, Math.round(Number(msg.goldAmount) || 0));
          const message = ok
            ? `Đã tặng +${amt.toLocaleString()} Gold cho ${String(msg.targetName)} (${String(msg.targetId)})!`
            : String(msg.message || 'Tặng Gold thất bại.');
          resolver({ ok, message });
        }
        break;
      }
      case 'race_init': {
        const wire = msg.race as ServerRaceWire | undefined;
        if (!wire) break;
        if (typeof msg.serverTs === 'number') {
          this.serverClockOffsetMs = msg.serverTs - Date.now();
        }
        const laneX =
          this.playerId && typeof wire.lanes?.[this.playerId] === 'number'
            ? wire.lanes[this.playerId]
            : -4.5;
        this.race = {
          active: true,
          mode: wire.mode || 'duel_100km',
          mapId: wire.mapId,
          startAtMs: wire.startAtMs,
          finishZ: wire.finishZ,
          laneX,
          countdownSec: Math.max(0, Math.ceil((wire.startAtMs - this.getServerNowMs()) / 1000)),
          started: false,
          finished: false,
          winnerId: null,
          winnerName: null,
          finishTimeSec: null,
          elapsedSec: 0,
          totalLaps: wire.totalLaps,
          chaserId: wire.chaserId ?? null,
          chaserName: wire.chaserName ?? null,
          runnerId: wire.runnerId ?? null,
          runnerName: wire.runnerName ?? null,
          catchHoldSec: wire.catchHoldSec ?? 0,
          catchTargetSec: wire.catchTargetSec ?? 3.0,
          timeRemainingSec: wire.durationSec ?? 90,
        };
        const synced = this.getRaceState()!;
        this.onRaceInit?.(synced);
        this.emitState();
        break;
      }
      case 'pursuit_progress': {
        if (this.race && this.race.mode === 'pursuit_chase') {
          this.race = {
            ...this.race,
            catchHoldSec: Number(msg.catchHoldSec) || 0,
            catchTargetSec: Number(msg.catchTargetSec) || 3.0,
            timeRemainingSec:
              typeof msg.timeRemainingSec === 'number'
                ? msg.timeRemainingSec
                : this.race.timeRemainingSec,
          };
        }
        break;
      }
      case 'race_finished': {
        const winnerId = String(msg.winnerId || '');
        const winnerName = String(msg.winnerName || 'Racer');
        const finishTimeSec = Number(msg.finishTimeSec) || 0;
        if (this.race) {
          this.race = {
            ...this.race,
            finished: true,
            winnerId,
            winnerName,
            finishTimeSec,
          };
        }
        this.onRaceFinished?.(winnerId, winnerName, finishTimeSec);
        this.emitState();
        break;
      }
      case 'pong': {
        const sentTs = Number(msg.ts);
        if (Number.isFinite(sentTs) && sentTs > 0) {
          const rtt = Math.max(1, Math.round(Date.now() - sentTs));
          this.latencyMs = rtt;
          if (typeof msg.serverTs === 'number') {
            this.serverClockOffsetMs = msg.serverTs - (Date.now() - rtt * 0.5);
          }
          this.emitState();
        }
        break;
      }
      case 'error':
        this.errorMessage = (msg.message as string) || 'Multiplayer error.';
        if (!this.roomCode) {
          this.status = 'error';
        }
        this.emitState();
        break;
    }
  }

  public async refreshRooms(): Promise<void> {
    if (this.status === 'error') {
      this.status = 'disconnected';
    }
    this.errorMessage = null;
    try {
      const res = await fetch('/api/mp/rooms');
      if (res.ok) {
        const data = (await res.json()) as {
          networkLabel?: string;
          rooms?: MultiplayerRoomSummary[];
        };
        if (data.networkLabel) this.networkLabel = data.networkLabel;
        if (Array.isArray(data.rooms)) this.availableRooms = data.rooms;
        this.emitState();
      }
    } catch {
      // ignore offline
    }
    if (typeof window !== 'undefined' && typeof WebSocket !== 'undefined') {
      if (!this.ws || this.ws.readyState === WebSocket.CLOSED) {
        void this.ensureSocket(true).catch(() => {});
      } else if (this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ t: 'list_rooms' }));
      }
    }
  }

  public refreshAuthToken(idToken: string | null): void {
    if (!this.isConnectedInRoom() || !this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return;
    }
    this.ws.send(JSON.stringify({ t: 'auth_refresh', idToken: idToken ?? '' }));
  }

  public async createRoom(params: {
    playerName: string;
    avatarId?: AvatarId;
    customAvatarDataUrl?: string | null;
    rankName?: string;
    idToken?: string | null;
    roomName: string;
    mapId: MapId;
    vehicleId: VehicleStyleId;
    customization: VehicleCustomization;
    x: number;
    y: number;
    z: number;
    heading: number;
  }): Promise<void> {
    this.playerName = params.playerName.trim() || 'Racer';
    if (params.avatarId) this.avatarId = params.avatarId;
    if (params.customAvatarDataUrl !== undefined) {
      this.customAvatarDataUrl = params.customAvatarDataUrl;
    }
    if (params.rankName) this.rankName = params.rankName;
    this.isHost = true;
    await this.ensureSocket();
    this.ws?.send(
      JSON.stringify({
        t: 'create',
        name: this.playerName,
        avatarId: this.avatarId,
        customAvatarDataUrl: this.customAvatarDataUrl,
        rankName: this.rankName,
        idToken: params.idToken ?? '',
        roomName: params.roomName,
        mapId: params.mapId,
        vehicleId: params.vehicleId,
        customization: params.customization,
        x: params.x,
        y: params.y,
        z: params.z,
        heading: params.heading,
      }),
    );
  }

  public async joinRoom(params: {
    code: string;
    playerName: string;
    avatarId?: AvatarId;
    customAvatarDataUrl?: string | null;
    rankName?: string;
    idToken?: string | null;
    vehicleId: VehicleStyleId;
    customization: VehicleCustomization;
    x: number;
    y: number;
    z: number;
    heading: number;
  }): Promise<void> {
    this.playerName = params.playerName.trim() || 'Racer';
    if (params.avatarId) this.avatarId = params.avatarId;
    if (params.customAvatarDataUrl !== undefined) {
      this.customAvatarDataUrl = params.customAvatarDataUrl;
    }
    if (params.rankName) this.rankName = params.rankName;
    this.isHost = false;
    await this.ensureSocket();
    this.ws?.send(
      JSON.stringify({
        t: 'join',
        code: params.code.trim().toUpperCase(),
        name: this.playerName,
        avatarId: this.avatarId,
        customAvatarDataUrl: this.customAvatarDataUrl,
        rankName: this.rankName,
        idToken: params.idToken ?? '',
        vehicleId: params.vehicleId,
        customization: params.customization,
        x: params.x,
        y: params.y,
        z: params.z,
        heading: params.heading,
      }),
    );
  }

  public leaveRoom(): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ t: 'leave' }));
    }
    this.peers.clear();
    this.chatMessages = [];
    this.race = null;
    this.roomCode = null;
    this.roomName = null;
    this.isHost = false;
    this.isAdminVerified = false;
    this.latencyMs = null;
    this.status = 'disconnected';
    this.emitState();
  }

  public sendChat(text: string): boolean {
    const clean = text.replace(/\s+/g, ' ').trim();
    if (!clean || !this.isConnectedInRoom() || !this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return false;
    }
    this.ws.send(JSON.stringify({ t: 'chat', text: clean.slice(0, 180) }));
    return true;
  }

  public adminGiveVehicle(
    targetQuery: string,
    vehicleId: VehicleStyleId,
  ): Promise<{ ok: boolean; message: string }> {
    if (!this.isConnectedInRoom() || !this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return Promise.resolve({
        ok: false,
        message: 'Không ở trong server Multiplayer.',
      });
    }
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        const idx = this.pendingGiveResolvers.indexOf(wrappedResolve);
        if (idx >= 0) this.pendingGiveResolvers.splice(idx, 1);
        resolve({ ok: false, message: 'Hết thời gian chờ phản hồi từ server.' });
      }, 3000);
      const wrappedResolve = (res: { ok: boolean; message: string }) => {
        clearTimeout(timer);
        resolve(res);
      };
      this.pendingGiveResolvers.push(wrappedResolve);
      this.ws!.send(
        JSON.stringify({
          t: 'admin_give',
          targetQuery,
          vehicleId,
        }),
      );
    });
  }

  public adminGiveGold(
    targetQuery: string,
    goldAmount: number,
  ): Promise<{ ok: boolean; message: string }> {
    const cleanGold = Math.round(goldAmount);
    if (cleanGold <= 0) {
      return Promise.resolve({ ok: false, message: 'Số Gold phải lớn hơn 0.' });
    }
    if (!this.isConnectedInRoom() || !this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return Promise.resolve({
        ok: false,
        message: 'Không ở trong server Multiplayer.',
      });
    }
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        const idx = this.pendingGiveGoldResolvers.indexOf(wrappedResolve);
        if (idx >= 0) this.pendingGiveGoldResolvers.splice(idx, 1);
        resolve({ ok: false, message: 'Hết thời gian chờ phản hồi từ server.' });
      }, 3000);
      const wrappedResolve = (res: { ok: boolean; message: string }) => {
        clearTimeout(timer);
        resolve(res);
      };
      this.pendingGiveGoldResolvers.push(wrappedResolve);
      this.ws!.send(
        JSON.stringify({
          t: 'admin_give_gold',
          targetQuery,
          goldAmount: cleanGold,
        }),
      );
    });
  }

  public async adminLightSpeedCommand(params: {
    idToken: string;
    action: 'unlock' | 'revoke' | 'status';
    targetQuery?: string;
  }): Promise<{ ok: boolean; granted: boolean; targetName: string; message: string }> {
    if (this.isConnectedInRoom() && this.ws && this.ws.readyState === WebSocket.OPEN) {
      return new Promise((resolve) => {
        const timer = setTimeout(() => {
          const idx = this.pendingLightSpeedResolvers.indexOf(wrapped);
          if (idx >= 0) this.pendingLightSpeedResolvers.splice(idx, 1);
          resolve({
            ok: false,
            granted: false,
            targetName: '',
            message: 'Hết thời gian chờ xác thực Light Speed từ server.',
          });
        }, 4000);
        const wrapped = (res: { ok: boolean; granted: boolean; targetName: string; message: string }) => {
          clearTimeout(timer);
          resolve(res);
        };
        this.pendingLightSpeedResolvers.push(wrapped);
        this.ws!.send(
          JSON.stringify({
            t: 'admin_lightspeed',
            idToken: params.idToken,
            action: params.action,
            targetQuery: params.targetQuery ?? '',
          }),
        );
      });
    }

    try {
      const res = await fetch('/api/admin/lightspeed', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${params.idToken}`,
        },
        body: JSON.stringify({
          idToken: params.idToken,
          action: params.action,
          targetQuery: params.targetQuery ?? this.playerName,
          roomCode: this.roomCode,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        granted?: boolean;
        targetName?: string;
        message?: string;
      };
      return {
        ok: Boolean(data.ok),
        granted: Boolean(data.granted),
        targetName: String(data.targetName || ''),
        message: String(data.message || 'Server error'),
      };
    } catch {
      return {
        ok: false,
        granted: false,
        targetName: '',
        message: 'Không thể kết nối server xác thực Light Speed.',
      };
    }
  }

  public startMultiplayerRace(
    mode: 'duel_100km' | 'ai_circuit_race' | 'pursuit_chase',
    mapId?: MapId,
  ): boolean {
    if (!this.isConnectedInRoom() || !this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return false;
    }
    this.ws.send(JSON.stringify({ t: 'race_start', mode, mapId }));
    return true;
  }

  public startDuel100kmRace(): boolean {
    return this.startMultiplayerRace('duel_100km', 'horizon_valley');
  }

  public reportRaceFinish(): boolean {
    if (!this.isConnectedInRoom() || !this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return false;
    }
    this.ws.send(JSON.stringify({ t: 'race_finish_claim' }));
    return true;
  }

  public sendPing(): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ t: 'ping', ts: Date.now() }));
      this.lastPingMs = performance.now();
    }
  }

  public sendLocalState(payload: {
    avatarId?: AvatarId;
    rankName?: string;
    mapId: MapId;
    vehicleId: VehicleStyleId;
    customization: VehicleCustomization;
    x: number;
    y: number;
    z: number;
    vx: number;
    vz: number;
    heading: number;
    pitch: number;
    roll: number;
    airPitch?: number;
    airRoll?: number;
    steerAngle: number;
    wheelRotation: number;
    speedKmh: number;
    braking: boolean;
    nitroActive: boolean;
    headlights: boolean;
    isWalking: boolean;
    samSetCutsceneActive?: boolean;
    samSetCutsceneProgress?: number;
    lightSpeedActive?: boolean;
    spaceMode?: boolean;
    spaceDest?: SpaceDestinationId;
    spaceCoordsKm?: [number, number, number];
  }): void {
    if (!this.isConnectedInRoom() || !this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    const now = performance.now();
    // Throttle extreme-distance Space Travel / Light Speed updates cleanly
    const minInterval = payload.spaceMode || payload.lightSpeedActive ? 110 : 30;
    if (now - this.lastSendMs < minInterval) return;
    this.lastSendMs = now;
    this.ws.send(
      JSON.stringify({
        t: 'state',
        avatarId: this.avatarId,
        rankName: payload.rankName ?? this.rankName,
        ...payload,
      }),
    );
    if (now - this.lastPingMs >= 2500) {
      this.sendPing();
    }
  }

  public dispose(): void {
    try {
      this.ws?.close();
    } catch {
      // ignore
    }
    this.ws = null;
    this.peers.clear();
  }
}
