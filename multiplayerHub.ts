import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type express from 'express';
import type http from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';
import { sanitizeAvatarDataUrl } from './src/game/avatarEditor.ts';
import {
  ONLINE_NETWORK_LABEL,
  type MultiplayerChatMessage,
  type MultiplayerPeerState,
  type MultiplayerRoomSummary,
} from './src/game/multiplayerShared.ts';
import type {
  AvatarId,
  MapId,
  SpaceDestinationId,
  VehicleCustomization,
  VehicleStyleId,
} from './src/game/types.ts';

export const VALID_MAP_IDS: readonly MapId[] = [
  'horizon_valley',
  'tropical_jungle',
  'desert_frontier',
  'alpine_coast',
  'mountain',
  'endless_cave',
  'cosmic_frontier',
  'serpent_canyon',
  'neon_pass',
];

const VALID_SPACE_DESTS: readonly SpaceDestinationId[] = [
  'earth',
  'moon',
  'sun',
  'saturn',
  'deep_space',
];

export const VALID_VEHICLE_IDS: readonly VehicleStyleId[] = [
  'european_hypercar',
  'track_aero',
  'luxury_gt',
  'extreme_coupe',
  'electric_hyper',
  'experimental_x',
  'hyperdriver_x14',
  'ssc_thrust',
  'motohyper',
  'helicopter',
  'nasa_x43',
  'super_human',
  'sam_set',
  'the_flash',
];

export const VALID_AVATAR_IDS: readonly AvatarId[] = [
  'helmet_gold',
  'cyber_visor',
  'drift_skull',
  'apex_crest',
  'neon_bolt',
  'carbon_crown',
];

const MAX_ROOM_PLAYERS = 16;
const MAX_ACTIVE_ROOMS = 100;
const MAX_CHAT_HISTORY = 40;
const DUEL_FINISH_Z = -100_000;
const DUEL_COUNTDOWN_MS = 5000;

interface ServerPeerRecord {
  id: string;
  ws: WebSocket;
  state: MultiplayerPeerState;
}

interface ServerRaceState {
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
  lastTickMs?: number;
}

interface ServerRoom {
  code: string;
  name: string;
  hostId: string;
  hostName: string;
  mapId: MapId;
  maxPlayers: number;
  createdAt: number;
  peers: Map<string, ServerPeerRecord>;
  chatHistory: MultiplayerChatMessage[];
  race: ServerRaceState | null;
}

function finiteNum(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function safeMapId(value: unknown, fallback: MapId = 'horizon_valley'): MapId {
  return typeof value === 'string' && (VALID_MAP_IDS as readonly string[]).includes(value)
    ? (value as MapId)
    : fallback;
}

function safeVehicleId(
  value: unknown,
  fallback: VehicleStyleId = 'european_hypercar',
): VehicleStyleId {
  return typeof value === 'string' && (VALID_VEHICLE_IDS as readonly string[]).includes(value)
    ? (value as VehicleStyleId)
    : fallback;
}

function safeAvatarId(value: unknown, fallback: AvatarId = 'helmet_gold'): AvatarId {
  return typeof value === 'string' && (VALID_AVATAR_IDS as readonly string[]).includes(value)
    ? (value as AvatarId)
    : fallback;
}

function safeSpaceDest(
  value: unknown,
  fallback: SpaceDestinationId = 'moon',
): SpaceDestinationId {
  return typeof value === 'string' && (VALID_SPACE_DESTS as readonly string[]).includes(value)
    ? (value as SpaceDestinationId)
    : fallback;
}

function safeRankName(value: unknown, fallback = 'Rookie'): string {
  if (typeof value !== 'string') return fallback;
  const clean = value.trim().slice(0, 24);
  return clean || fallback;
}

function safeSpaceCoordsKm(value: unknown): [number, number, number] | undefined {
  if (!Array.isArray(value) || value.length < 3) return undefined;
  const x = finiteNum(value[0], NaN);
  const y = finiteNum(value[1], NaN);
  const z = finiteNum(value[2], NaN);
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return undefined;
  return [x, y, z];
}

interface FirebaseAppletConfigLite {
  apiKey: string;
  projectId: string;
  firestoreDatabaseId: string;
}

let cachedFirebaseCfg: FirebaseAppletConfigLite | null | undefined;
function loadFirebaseConfig(): FirebaseAppletConfigLite | null {
  if (cachedFirebaseCfg !== undefined) return cachedFirebaseCfg;
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    const raw = fs.readFileSync(cfgPath, 'utf8');
    const parsed = JSON.parse(raw) as Partial<FirebaseAppletConfigLite>;
    if (
      typeof parsed.apiKey === 'string' &&
      parsed.apiKey &&
      typeof parsed.projectId === 'string' &&
      parsed.projectId &&
      typeof parsed.firestoreDatabaseId === 'string' &&
      parsed.firestoreDatabaseId
    ) {
      cachedFirebaseCfg = {
        apiKey: parsed.apiKey,
        projectId: parsed.projectId,
        firestoreDatabaseId: parsed.firestoreDatabaseId,
      };
    } else {
      cachedFirebaseCfg = null;
    }
  } catch {
    cachedFirebaseCfg = null;
  }
  return cachedFirebaseCfg;
}

export type AdminTokenVerifier = (
  idToken: string,
) => Promise<{ ok: boolean; email?: string }>;

const adminTokenCache = new Map<string, { ok: boolean; email?: string; expMs: number }>();

export async function defaultVerifyAdminToken(
  idToken: string,
): Promise<{ ok: boolean; email?: string }> {
  const token = typeof idToken === 'string' ? idToken.trim() : '';
  if (!token || token.length < 20) return { ok: false };
  const hash = crypto.createHash('sha256').update(token).digest('hex');
  const cached = adminTokenCache.get(hash);
  if (cached && cached.expMs > Date.now()) {
    return { ok: cached.ok, email: cached.email };
  }
  const cfg = loadFirebaseConfig();
  if (!cfg) return { ok: false };
  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(cfg.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken: token }),
        signal: AbortSignal.timeout(6000),
      },
    );
    if (!res.ok) return { ok: false };
    const data = (await res.json()) as {
      users?: Array<{
        localId?: string;
        email?: string;
        emailVerified?: boolean;
        disabled?: boolean;
      }>;
    };
    const user = data.users?.[0];
    const uid = typeof user?.localId === 'string' ? user.localId.trim() : '';
    const email = typeof user?.email === 'string' ? user.email.trim().toLowerCase() : '';
    if (!uid || !/^[a-zA-Z0-9_-]{3,80}$/.test(uid) || !user?.emailVerified || user?.disabled) {
      adminTokenCache.set(hash, { ok: false, expMs: Date.now() + 60_000 });
      return { ok: false };
    }

    // Verify admin privilege against Firestore Security Rules (/adminAccess/{uid})
    // HTTP 200 or 404 means rules granted read access; HTTP 403 means non-admin.
    const ruleProbeUrl =
      `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(cfg.projectId)}` +
      `/databases/${encodeURIComponent(cfg.firestoreDatabaseId)}` +
      `/documents/adminAccess/${encodeURIComponent(uid)}`;
    const probeRes = await fetch(ruleProbeUrl, {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(6000),
    });
    const isAdmin = probeRes.status === 200 || probeRes.status === 404;
    if (isAdmin || probeRes.status === 403) {
      adminTokenCache.set(hash, {
        ok: isAdmin,
        email: isAdmin ? email : undefined,
        expMs: Date.now() + 60_000,
      });
    }
    return { ok: isAdmin, email: isAdmin ? email : undefined };
  } catch {
    return { ok: false };
  }
}

export interface MultiplayerHubOptions {
  verifyAdminToken?: AdminTokenVerifier;
}

export interface MultiplayerHubHandle {
  wss: WebSocketServer;
  getRoomCount: () => number;
  listOnlineRooms: () => MultiplayerRoomSummary[];
  getLightSpeedGranted: (key: string) => boolean;
  close: () => void;
}

export function attachMultiplayerHub(
  app: express.Express,
  server: http.Server,
  options?: MultiplayerHubOptions,
): MultiplayerHubHandle {
  const verifyAdmin = options?.verifyAdminToken ?? defaultVerifyAdminToken;
  const rooms = new Map<string, ServerRoom>();
  const socketMeta = new Map<WebSocket, { id: string; roomCode: string | null }>();
  const lightSpeedGrants = new Map<string, boolean>();

  const generateRoomCode = (): string => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += chars[crypto.randomInt(0, chars.length)];
    }
    return rooms.has(code) ? generateRoomCode() : code;
  };

  const sendJson = (ws: WebSocket, payload: unknown): void => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  };

  const broadcastRoom = (room: ServerRoom, excludePeerId: string | null, payload: unknown): void => {
    const encoded = JSON.stringify(payload);
    for (const [pid, peer] of room.peers) {
      if (pid !== excludePeerId && peer.ws.readyState === WebSocket.OPEN) {
        peer.ws.send(encoded);
      }
    }
  };

  const pushChatToRoom = (room: ServerRoom, msg: MultiplayerChatMessage): void => {
    room.chatHistory.push(msg);
    if (room.chatHistory.length > MAX_CHAT_HISTORY) {
      room.chatHistory.shift();
    }
    broadcastRoom(room, null, { t: 'chat_message', msg });
  };

  const listOnlineRooms = (): MultiplayerRoomSummary[] => {
    const result: MultiplayerRoomSummary[] = [];
    for (const room of rooms.values()) {
      result.push({
        code: room.code,
        name: room.name,
        hostName: room.hostName,
        mapId: room.mapId,
        playerCount: room.peers.size,
        maxPlayers: room.maxPlayers,
        createdAt: room.createdAt,
      });
    }
    result.sort((a, b) => b.createdAt - a.createdAt);
    return result;
  };

  const wss = new WebSocketServer({
    noServer: true,
    perMessageDeflate: false,
    maxPayload: 48 * 1024,
  });

  const broadcastLobbyRooms = (): void => {
    const encoded = JSON.stringify({
      t: 'rooms_list',
      networkLabel: ONLINE_NETWORK_LABEL,
      rooms: listOnlineRooms(),
    });
    for (const client of wss.clients) {
      if (client.readyState !== WebSocket.OPEN) continue;
      const meta = socketMeta.get(client);
      if (!meta || !meta.roomCode) {
        client.send(encoded);
      }
    }
  };

  const removePeerFromRoom = (ws: WebSocket): boolean => {
    const meta = socketMeta.get(ws);
    if (!meta || !meta.roomCode) return false;
    const room = rooms.get(meta.roomCode);
    meta.roomCode = null;
    if (!room) return false;
    const leavingPeer = room.peers.get(meta.id);
    room.peers.delete(meta.id);
    broadcastRoom(room, meta.id, { t: 'peer_left', id: meta.id });
    if (leavingPeer) {
      pushChatToRoom(room, {
        id: crypto.randomUUID().slice(0, 8),
        senderId: 'system',
        senderName: 'SYSTEM',
        avatarId: 'apex_crest',
        text: `${leavingPeer.state.name} đã rời server.`,
        ts: Date.now(),
        isSystem: true,
      });
    }
    if (room.peers.size === 0) {
      rooms.delete(room.code);
    } else if (room.hostId === meta.id) {
      const first = room.peers.values().next().value;
      if (first) {
        room.hostId = first.id;
        room.hostName = first.state.name;
      }
    }
    return true;
  };

  const findRoomPeer = (room: ServerRoom, rawQuery: string): ServerPeerRecord | null => {
    const q = rawQuery.trim().toLowerCase();
    if (!q) return null;
    for (const peer of room.peers.values()) {
      if (peer.id.toLowerCase() === q || peer.state.name.toLowerCase() === q) {
        return peer;
      }
    }
    for (const peer of room.peers.values()) {
      if (peer.id.toLowerCase().includes(q) || peer.state.name.toLowerCase().includes(q)) {
        return peer;
      }
    }
    return null;
  };

  const resolveGrantKey = (nameOrId: string): string => nameOrId.trim().toLowerCase();

  const findPeerAcrossRooms = (query: string): { room: ServerRoom; peer: ServerPeerRecord } | null => {
    const q = query.trim().toLowerCase();
    if (!q) return null;
    for (const room of rooms.values()) {
      const found = findRoomPeer(room, q);
      if (found) return { room, peer: found };
    }
    return null;
  };

  const executeLightSpeedAdminCommand = async (params: {
    idToken: string;
    action: 'unlock' | 'revoke' | 'status';
    targetQuery?: string;
    roomCode?: string | null;
    actorId?: string | null;
  }): Promise<{
    httpStatus: number;
    ok: boolean;
    granted: boolean;
    targetName: string;
    message: string;
  }> => {
    const authResult = await verifyAdmin(params.idToken);
    if (!authResult.ok) {
      return {
        httpStatus: 403,
        ok: false,
        granted: false,
        targetName: '',
        message: 'Unauthorized: Chỉ tài khoản Admin được xác thực trên server mới có quyền lệnh Light Speed.',
      };
    }

    const query = (params.targetQuery ?? '').trim();
    let targetRoom: ServerRoom | null = params.roomCode ? (rooms.get(params.roomCode) ?? null) : null;
    let targetPeer: ServerPeerRecord | null = null;

    if (query && query.toLowerCase() !== 'self') {
      if (targetRoom) {
        targetPeer = findRoomPeer(targetRoom, query);
      }
      if (!targetPeer) {
        const globalHit = findPeerAcrossRooms(query);
        if (globalHit) {
          targetRoom = globalHit.room;
          targetPeer = globalHit.peer;
        }
      }
    } else if (targetRoom && params.actorId) {
      targetPeer = targetRoom.peers.get(params.actorId) ?? null;
    }

    const canonicalKey = targetPeer
      ? resolveGrantKey(targetPeer.state.name)
      : resolveGrantKey(query || authResult.email || 'admin');
    const displayTarget = targetPeer?.state.name || query || authResult.email || 'Self';

    if (params.action === 'status') {
      const granted = Boolean(
        lightSpeedGrants.get(canonicalKey) ||
          (targetPeer && lightSpeedGrants.get(resolveGrantKey(targetPeer.id))),
      );
      return {
        httpStatus: 200,
        ok: true,
        granted,
        targetName: displayTarget,
        message: `LIGHT SPEED [${displayTarget}]: ${granted ? 'ĐÃ MỞ KHÓA (300,000 km/s)' : 'ĐANG KHÓA'}.`,
      };
    }

    const granted = params.action === 'unlock';
    lightSpeedGrants.set(canonicalKey, granted);
    if (targetPeer) {
      lightSpeedGrants.set(resolveGrantKey(targetPeer.id), granted);
      sendJson(targetPeer.ws, {
        t: 'lightspeed_granted',
        granted,
        adminEmail: authResult.email ?? 'admin',
        targetName: targetPeer.state.name,
      });
    }
    if (targetRoom) {
      pushChatToRoom(targetRoom, {
        id: crypto.randomUUID().slice(0, 8),
        senderId: 'system',
        senderName: 'ADMIN',
        avatarId: 'carbon_crown',
        text: granted
          ? `LIGHT SPEED (300,000 km/s) đã được Admin mở khóa cho ${displayTarget}!`
          : `Admin đã thu hồi quyền LIGHT SPEED của ${displayTarget}.`,
        ts: Date.now(),
        isSystem: true,
      });
    }

    return {
      httpStatus: 200,
      ok: true,
      granted,
      targetName: displayTarget,
      message: granted
        ? `Đã mở khóa LIGHT SPEED (300,000 km/s) cho ${displayTarget}.`
        : `Đã thu hồi LIGHT SPEED của ${displayTarget}.`,
    };
  };

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size });
  });

  app.get('/api/mp/rooms', (_req, res) => {
    res.json({
      ok: true,
      networkLabel: ONLINE_NETWORK_LABEL,
      rooms: listOnlineRooms(),
    });
  });

  app.get('/api/lightspeed/status', (req, res) => {
    const q = typeof req.query.player === 'string' ? resolveGrantKey(req.query.player) : '';
    const granted = q ? Boolean(lightSpeedGrants.get(q)) : false;
    res.json({ ok: true, player: q || null, granted });
  });

  app.post('/api/admin/lightspeed', async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const bearer = typeof req.headers.authorization === 'string' && req.headers.authorization.startsWith('Bearer ')
      ? req.headers.authorization.slice(7).trim()
      : '';
    const idToken = typeof body.idToken === 'string' && body.idToken.trim() ? body.idToken.trim() : bearer;
    const rawAction = typeof body.action === 'string' ? body.action.trim().toLowerCase() : 'status';
    const action: 'unlock' | 'revoke' | 'status' =
      rawAction === 'unlock' || rawAction === 'revoke' ? rawAction : 'status';
    const targetQuery = typeof body.targetQuery === 'string' ? body.targetQuery : '';
    const roomCode = typeof body.roomCode === 'string' ? body.roomCode : null;

    const result = await executeLightSpeedAdminCommand({
      idToken,
      action,
      targetQuery,
      roomCode,
    });
    res.status(result.httpStatus).json({
      ok: result.ok,
      granted: result.granted,
      targetName: result.targetName,
      message: result.message,
    });
  });

  wss.on('connection', (ws: WebSocket) => {
    const peerId = crypto.randomUUID().slice(0, 8);
    socketMeta.set(ws, { id: peerId, roomCode: null });

    sendJson(ws, {
      t: 'welcome',
      id: peerId,
      serverTs: Date.now(),
      networkLabel: ONLINE_NETWORK_LABEL,
      rooms: listOnlineRooms(),
    });

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(raw)) as Record<string, unknown>;
      } catch {
        return;
      }

      const meta = socketMeta.get(ws);
      if (!meta) return;

      if (msg.t === 'ping') {
        sendJson(ws, { t: 'pong', ts: finiteNum(msg.ts, Date.now()), serverTs: Date.now() });
        return;
      }

      if (msg.t === 'list_rooms') {
        sendJson(ws, {
          t: 'rooms_list',
          networkLabel: ONLINE_NETWORK_LABEL,
          rooms: listOnlineRooms(),
        });
        return;
      }

      if (msg.t === 'create' || msg.t === 'join') {
        const finishCreateOrJoin = (isAdminVerified: boolean) => {
          if (ws.readyState !== WebSocket.OPEN) return;
          const hadRoom = removePeerFromRoom(ws);

          const playerName =
            typeof msg.name === 'string' && msg.name.trim()
              ? msg.name.trim().slice(0, 20)
              : `Racer-${meta.id.slice(0, 4)}`;
          const avatarId = safeAvatarId(msg.avatarId, 'helmet_gold');
          const mapId = safeMapId(msg.mapId, 'horizon_valley');
          const rawVehicleId = safeVehicleId(msg.vehicleId, 'european_hypercar');
          const vehicleId: VehicleStyleId =
            !isAdminVerified && (rawVehicleId === 'the_flash' || rawVehicleId === 'super_human')
              ? 'european_hypercar'
              : rawVehicleId;
          const customization = (msg.customization ?? {}) as VehicleCustomization;

          let room: ServerRoom | undefined;

          if (msg.t === 'create') {
            if (rooms.size >= MAX_ACTIVE_ROOMS) {
              sendJson(ws, {
                t: 'error',
                code: 'SERVER_BUSY',
                message:
                  'Số lượng server đang hoạt động đã đạt giới hạn. Vui lòng tham gia server có sẵn.',
              });
              if (hadRoom) broadcastLobbyRooms();
              return;
            }
            const code = generateRoomCode();
            const roomName =
              typeof msg.roomName === 'string' && msg.roomName.trim()
                ? msg.roomName.trim().slice(0, 28)
                : `${playerName}'s Server`;
            room = {
              code,
              name: roomName,
              hostId: meta.id,
              hostName: playerName,
              mapId,
              maxPlayers: MAX_ROOM_PLAYERS,
              createdAt: Date.now(),
              peers: new Map(),
              chatHistory: [],
              race: null,
            };
            rooms.set(code, room);
          } else {
            const requestedCode =
              typeof msg.code === 'string' ? msg.code.trim().toUpperCase().slice(0, 8) : '';
            room = rooms.get(requestedCode);
            if (!room) {
              sendJson(ws, {
                t: 'error',
                code: 'ROOM_NOT_FOUND',
                message: `Không tìm thấy server "${requestedCode}".`,
              });
              if (hadRoom) broadcastLobbyRooms();
              return;
            }
            if (room.peers.size >= room.maxPlayers) {
              sendJson(ws, {
                t: 'error',
                code: 'ROOM_FULL',
                message: 'Server đã đầy (tối đa 16 người chơi).',
              });
              if (hadRoom) broadcastLobbyRooms();
              return;
            }
          }

          const customAvatarDataUrl = sanitizeAvatarDataUrl(msg.customAvatarDataUrl);
          const rankName = safeRankName(msg.rankName, 'Rookie');

          const initialState: MultiplayerPeerState = {
            id: meta.id,
            name: playerName,
            avatarId,
            customAvatarDataUrl,
            isAdminVerified,
            rankName,
            mapId: room.mapId,
            vehicleId,
            customization,
            x: finiteNum(msg.x, 0),
            y: finiteNum(msg.y, 0),
            z: finiteNum(msg.z, 120),
            vx: 0,
            vz: 0,
            heading: finiteNum(msg.heading, 0),
            pitch: 0,
            roll: 0,
            airPitch: 0,
            airRoll: 0,
            steerAngle: 0,
            wheelRotation: 0,
            speedKmh: 0,
            braking: false,
            nitroActive: false,
            headlights: false,
            isWalking: false,
            lightSpeedActive: false,
            spaceMode: false,
            spaceDest: 'moon',
            updatedAtMs: Date.now(),
          };

          meta.roomCode = room.code;
          room.peers.set(meta.id, { id: meta.id, ws, state: initialState });

          const existingPeers: MultiplayerPeerState[] = [];
          for (const [pid, p] of room.peers) {
            if (pid !== meta.id) existingPeers.push(p.state);
          }

          const selfLightSpeedGranted = Boolean(
            lightSpeedGrants.get(resolveGrantKey(playerName)) ||
              lightSpeedGrants.get(resolveGrantKey(meta.id)),
          );

          sendJson(ws, {
            t: 'joined',
            room: {
              code: room.code,
              name: room.name,
              hostName: room.hostName,
              mapId: room.mapId,
              playerCount: room.peers.size,
              maxPlayers: room.maxPlayers,
              createdAt: room.createdAt,
            },
            playerId: meta.id,
            isAdminVerified,
            lightSpeedGranted: selfLightSpeedGranted,
            peers: existingPeers,
            chatHistory: room.chatHistory,
            race: room.race,
          });

          broadcastRoom(room, meta.id, { t: 'peer_joined', peer: initialState });
          pushChatToRoom(room, {
            id: crypto.randomUUID().slice(0, 8),
            senderId: 'system',
            senderName: 'SYSTEM',
            avatarId: 'apex_crest',
            text: `${playerName} đã tham gia server.`,
            ts: Date.now(),
            isSystem: true,
          });
          broadcastLobbyRooms();
        };

        const rawToken = typeof msg.idToken === 'string' ? msg.idToken.trim() : '';
        if (rawToken) {
          void verifyAdmin(rawToken)
            .then((res) => finishCreateOrJoin(res.ok))
            .catch(() => finishCreateOrJoin(false));
        } else {
          finishCreateOrJoin(false);
        }
        return;
      }

      if (msg.t === 'auth_refresh') {
        if (!meta.roomCode) return;
        const room = rooms.get(meta.roomCode);
        if (!room) return;
        const record = room.peers.get(meta.id);
        if (!record) return;
        const rawToken = typeof msg.idToken === 'string' ? msg.idToken.trim() : '';
        if (!rawToken) {
          record.state = { ...record.state, isAdminVerified: false };
          sendJson(ws, { t: 'auth_status', isAdminVerified: false });
          broadcastRoom(room, meta.id, {
            t: 'peer_profile_updated',
            id: meta.id,
            isAdminVerified: false,
          });
          return;
        }
        void verifyAdmin(rawToken)
          .then((res) => {
            record.state = { ...record.state, isAdminVerified: res.ok };
            sendJson(ws, { t: 'auth_status', isAdminVerified: res.ok });
            broadcastRoom(room, meta.id, {
              t: 'peer_profile_updated',
              id: meta.id,
              isAdminVerified: res.ok,
            });
          })
          .catch(() => {
            record.state = { ...record.state, isAdminVerified: false };
            sendJson(ws, { t: 'auth_status', isAdminVerified: false });
          });
        return;
      }

      if (msg.t === 'leave') {
        const changed = removePeerFromRoom(ws);
        sendJson(ws, { t: 'left' });
        if (changed) broadcastLobbyRooms();
        return;
      }

      if (msg.t === 'profile_update') {
        if (!meta.roomCode) return;
        const room = rooms.get(meta.roomCode);
        if (!room) return;
        const record = room.peers.get(meta.id);
        if (!record) return;
        const nextAvatarId = safeAvatarId(msg.avatarId, record.state.avatarId ?? 'helmet_gold');
        const nextCustomAvatar =
          msg.customAvatarDataUrl === null
            ? null
            : sanitizeAvatarDataUrl(msg.customAvatarDataUrl) ?? record.state.customAvatarDataUrl ?? null;
        const nextRankName = safeRankName(msg.rankName, record.state.rankName ?? 'Rookie');
        record.state = {
          ...record.state,
          avatarId: nextAvatarId,
          customAvatarDataUrl: nextCustomAvatar,
          rankName: nextRankName,
        };
        broadcastRoom(room, meta.id, {
          t: 'peer_profile_updated',
          id: meta.id,
          avatarId: nextAvatarId,
          customAvatarDataUrl: nextCustomAvatar,
          rankName: nextRankName,
        });
        return;
      }

      if (msg.t === 'admin_lightspeed') {
        const idToken = typeof msg.idToken === 'string' ? msg.idToken : '';
        const rawAction = typeof msg.action === 'string' ? msg.action.toLowerCase() : 'status';
        const action: 'unlock' | 'revoke' | 'status' =
          rawAction === 'unlock' || rawAction === 'revoke' ? rawAction : 'status';
        const targetQuery = typeof msg.targetQuery === 'string' ? msg.targetQuery : '';
        void executeLightSpeedAdminCommand({
          idToken,
          action,
          targetQuery,
          roomCode: meta.roomCode,
          actorId: meta.id,
        }).then((res) => {
          sendJson(ws, {
            t: 'lightspeed_cmd_ack',
            ok: res.ok,
            granted: res.granted,
            targetName: res.targetName,
            message: res.message,
          });
        });
        return;
      }

      if (msg.t === 'chat') {
        if (!meta.roomCode) return;
        const room = rooms.get(meta.roomCode);
        if (!room) return;
        const record = room.peers.get(meta.id);
        if (!record) return;
        const rawText = typeof msg.text === 'string' ? msg.text.replace(/\s+/g, ' ').trim() : '';
        if (!rawText) return;
        const cleanText = rawText.slice(0, 180);
        pushChatToRoom(room, {
          id: crypto.randomUUID().slice(0, 8),
          senderId: meta.id,
          senderName: record.state.name,
          avatarId: record.state.avatarId ?? 'helmet_gold',
          senderIsAdmin: Boolean(record.state.isAdminVerified),
          text: cleanText,
          ts: Date.now(),
        });
        return;
      }

      if (msg.t === 'admin_give') {
        if (!meta.roomCode) {
          sendJson(ws, {
            t: 'give_ack',
            ok: false,
            message: 'Bạn cần ở trong server Multiplayer để tặng xe cho người chơi trong server.',
          });
          return;
        }
        const room = rooms.get(meta.roomCode);
        if (!room) return;
        const sender = room.peers.get(meta.id);
        if (!sender) return;

        const vehicleId = safeVehicleId(msg.vehicleId, 'european_hypercar');
        if (vehicleId === 'super_human' || vehicleId === 'the_flash') {
          sendJson(ws, {
            t: 'give_ack',
            ok: false,
            message: `${vehicleId === 'the_flash' ? 'The Flash' : 'Super Human'} chỉ có thể mở khóa bằng lệnh Admin.`,
          });
          return;
        }

        const targetQuery = typeof msg.targetQuery === 'string' ? msg.targetQuery.trim() : '';
        const target = findRoomPeer(room, targetQuery);
        if (!target) {
          sendJson(ws, {
            t: 'give_ack',
            ok: false,
            message: `Không tìm thấy người chơi "${targetQuery}" trong server.`,
          });
          return;
        }

        sendJson(target.ws, {
          t: 'vehicle_gifted',
          vehicleId,
          fromName: sender.state.name,
        });
        sendJson(ws, {
          t: 'give_ack',
          ok: true,
          targetId: target.id,
          targetName: target.state.name,
          vehicleId,
        });
        pushChatToRoom(room, {
          id: crypto.randomUUID().slice(0, 8),
          senderId: 'system',
          senderName: 'ADMIN',
          avatarId: 'carbon_crown',
          text: `${sender.state.name} đã tặng xe (${vehicleId}) cho ${target.state.name}!`,
          ts: Date.now(),
          isSystem: true,
        });
        return;
      }

      if (msg.t === 'admin_give_gold') {
        if (!meta.roomCode) {
          sendJson(ws, {
            t: 'give_gold_ack',
            ok: false,
            message: 'Bạn cần ở trong server Multiplayer để tặng Gold cho người chơi trong server.',
          });
          return;
        }
        const room = rooms.get(meta.roomCode);
        if (!room) return;
        const sender = room.peers.get(meta.id);
        if (!sender) return;

        const rawAmount = Math.round(finiteNum(msg.goldAmount, 0));
        if (rawAmount <= 0 || rawAmount > 1_000_000_000) {
          sendJson(ws, {
            t: 'give_gold_ack',
            ok: false,
            message: 'Số Gold phải từ 1 đến 1,000,000,000.',
          });
          return;
        }

        const targetQuery = typeof msg.targetQuery === 'string' ? msg.targetQuery.trim() : '';
        const target = findRoomPeer(room, targetQuery);
        if (!target) {
          sendJson(ws, {
            t: 'give_gold_ack',
            ok: false,
            message: `Không tìm thấy người chơi "${targetQuery}" trong server.`,
          });
          return;
        }

        sendJson(target.ws, {
          t: 'gold_gifted',
          goldAmount: rawAmount,
          fromName: sender.state.name,
        });
        sendJson(ws, {
          t: 'give_gold_ack',
          ok: true,
          targetId: target.id,
          targetName: target.state.name,
          goldAmount: rawAmount,
        });
        pushChatToRoom(room, {
          id: crypto.randomUUID().slice(0, 8),
          senderId: 'system',
          senderName: 'ADMIN',
          avatarId: 'carbon_crown',
          text: `${sender.state.name} đã tặng +${rawAmount.toLocaleString()} Gold cho ${target.state.name}!`,
          ts: Date.now(),
          isSystem: true,
        });
        return;
      }

      if (msg.t === 'race_start') {
        const requestedMode =
          msg.mode === 'ai_circuit_race' || msg.mode === 'pursuit_chase'
            ? msg.mode
            : 'duel_100km';
        if (!meta.roomCode) {
          sendJson(ws, {
            t: 'error',
            code: 'RACE_NEEDS_MULTIPLAYER',
            message: 'Bạn cần ở trong server Multiplayer để bắt đầu chế độ này.',
          });
          return;
        }
        const room = rooms.get(meta.roomCode);
        if (!room) return;
        const minPlayers = requestedMode === 'ai_circuit_race' ? 1 : 2;
        if (room.peers.size < minPlayers) {
          sendJson(ws, {
            t: 'error',
            code: 'RACE_NEEDS_OPPONENT',
            message:
              requestedMode === 'pursuit_chase'
                ? 'Cần ít nhất 2 người chơi trong server để bắt đầu Rượt Đuổi.'
                : 'Cần ít nhất 2 người chơi trong server để bắt đầu Đua 1v1 100km.',
          });
          return;
        }

        const startAtMs = Date.now() + DUEL_COUNTDOWN_MS;
        const lanes: Record<string, number> = {};

        if (requestedMode === 'pursuit_chase') {
          const raceMap = safeMapId(msg.mapId, room.mapId);
          room.mapId = raceMap;
          const peerList = Array.from(room.peers.values());
          const chaserIdx = crypto.randomInt(0, peerList.length);
          const chaser = peerList[chaserIdx];
          const otherPeers = peerList.filter((_, i) => i !== chaserIdx);
          const runner = otherPeers[crypto.randomInt(0, otherPeers.length)];

          let idx = 0;
          for (const [pid, p] of room.peers) {
            const laneOffset = pid === chaser.id ? 0 : (idx % 2 === 0 ? -4 : 4);
            lanes[pid] = laneOffset;
            p.state.mapId = raceMap;
            p.state.x = laneOffset;
            p.state.y = 0;
            p.state.z = pid === chaser.id ? 28 : 0;
            p.state.vx = 0;
            p.state.vz = 0;
            p.state.speedKmh = 0;
            p.state.heading = 0;
            idx++;
          }

          room.race = {
            mode: 'pursuit_chase',
            mapId: raceMap,
            startAtMs,
            finishZ: 0,
            lanes,
            winnerId: null,
            winnerName: null,
            finishTimeSec: null,
            chaserId: chaser.id,
            chaserName: chaser.state.name,
            runnerId: runner.id,
            runnerName: runner.state.name,
            catchHoldSec: 0,
            catchTargetSec: 3.0,
            durationSec: 90,
            lastTickMs: startAtMs,
          };

          broadcastRoom(room, null, {
            t: 'race_init',
            race: room.race,
            serverTs: Date.now(),
          });
          pushChatToRoom(room, {
            id: crypto.randomUUID().slice(0, 8),
            senderId: 'system',
            senderName: 'PURSUIT',
            avatarId: 'drift_skull',
            text: `Rượt Đuổi 90s! Chaser: ${chaser.state.name} vs Runner: ${runner.state.name}. Đếm ngược 5 giây!`,
            ts: Date.now(),
            isSystem: true,
          });
          broadcastLobbyRooms();
          return;
        }

        if (requestedMode === 'ai_circuit_race') {
          const requestedCircuitMap =
            msg.mapId === 'neon_pass' ? 'neon_pass' : 'serpent_canyon';
          room.mapId = requestedCircuitMap;
          let idx = 0;
          for (const [pid, p] of room.peers) {
            const laneSign = idx % 2 === 0 ? -1 : 1;
            const laneX = laneSign * 3.6;
            lanes[pid] = laneX;
            p.state.mapId = requestedCircuitMap;
            p.state.x = laneX;
            p.state.y = 0;
            p.state.z = 0;
            p.state.vx = 0;
            p.state.vz = 0;
            p.state.speedKmh = 0;
            p.state.heading = 0;
            idx++;
          }

          room.race = {
            mode: 'ai_circuit_race',
            mapId: requestedCircuitMap,
            startAtMs,
            finishZ: -6000,
            lanes,
            winnerId: null,
            winnerName: null,
            finishTimeSec: null,
            totalLaps: 5,
          };

          broadcastRoom(room, null, {
            t: 'race_init',
            race: room.race,
            serverTs: Date.now(),
          });
          pushChatToRoom(room, {
            id: crypto.randomUUID().slice(0, 8),
            senderId: 'system',
            senderName: 'RACE',
            avatarId: 'neon_bolt',
            text: `AI Circuit 5 Lap (${requestedCircuitMap === 'neon_pass' ? 'Neon Pass' : 'Serpent Canyon'})! Giới hạn 500 km/h (Admin không giới hạn).`,
            ts: Date.now(),
            isSystem: true,
          });
          broadcastLobbyRooms();
          return;
        }

        room.mapId = 'horizon_valley';
        let idx = 0;
        for (const [pid, p] of room.peers) {
          const laneSign = idx % 2 === 0 ? -1 : 1;
          const tier = Math.floor(idx / 2) + 1;
          const laneX = laneSign * 4.5 * tier;
          lanes[pid] = laneX;
          p.state.mapId = 'horizon_valley';
          p.state.x = laneX;
          p.state.y = 0;
          p.state.z = 0;
          p.state.vx = 0;
          p.state.vz = 0;
          p.state.speedKmh = 0;
          p.state.heading = 0;
          idx++;
        }

        room.race = {
          mode: 'duel_100km',
          mapId: 'horizon_valley',
          startAtMs,
          finishZ: DUEL_FINISH_Z,
          lanes,
          winnerId: null,
          winnerName: null,
          finishTimeSec: null,
        };

        broadcastRoom(room, null, {
          t: 'race_init',
          race: room.race,
          serverTs: Date.now(),
        });
        pushChatToRoom(room, {
          id: crypto.randomUUID().slice(0, 8),
          senderId: 'system',
          senderName: 'RACE',
          avatarId: 'neon_bolt',
          text: 'Đua 1v1 Đường Dọc 100km! Hiệu lệnh 5 giây chuẩn bị xuất phát!',
          ts: Date.now(),
          isSystem: true,
        });
        broadcastLobbyRooms();
        return;
      }

      if (msg.t === 'race_finish_claim') {
        if (!meta.roomCode) return;
        const room = rooms.get(meta.roomCode);
        if (!room || !room.race || room.race.winnerId) return;
        if (room.race.mode !== 'ai_circuit_race') return;
        if (Date.now() < room.race.startAtMs) return;
        const record = room.peers.get(meta.id);
        if (!record) return;
        const finishTimeSec = Math.max(0.01, (Date.now() - room.race.startAtMs) / 1000);
        room.race.winnerId = meta.id;
        room.race.winnerName = record.state.name;
        room.race.finishTimeSec = Number(finishTimeSec.toFixed(2));
        broadcastRoom(room, null, {
          t: 'race_finished',
          winnerId: room.race.winnerId,
          winnerName: room.race.winnerName,
          finishTimeSec: room.race.finishTimeSec,
        });
        pushChatToRoom(room, {
          id: crypto.randomUUID().slice(0, 8),
          senderId: 'system',
          senderName: 'RACE',
          avatarId: 'carbon_crown',
          text: `${record.state.name} đã hoàn thành 5 Lap AI Circuit đầu tiên trong ${room.race.finishTimeSec.toFixed(2)}s!`,
          ts: Date.now(),
          isSystem: true,
        });
        return;
      }

      if (msg.t === 'state') {
        if (!meta.roomCode) return;
        const room = rooms.get(meta.roomCode);
        if (!room) return;
        const record = room.peers.get(meta.id);
        if (!record) return;

        const spaceMode = Boolean(msg.spaceMode);
        const spaceCoordsKm = safeSpaceCoordsKm(msg.spaceCoordsKm) ?? record.state.spaceCoordsKm;

        const next: MultiplayerPeerState = {
          id: meta.id,
          name: record.state.name,
          avatarId: safeAvatarId(msg.avatarId, record.state.avatarId ?? 'helmet_gold'),
          customAvatarDataUrl: record.state.customAvatarDataUrl ?? null,
          isAdminVerified: Boolean(record.state.isAdminVerified),
          rankName: safeRankName(msg.rankName, record.state.rankName ?? 'Rookie'),
          mapId: safeMapId(msg.mapId, record.state.mapId),
          vehicleId: (() => {
            const rawVid = safeVehicleId(msg.vehicleId, record.state.vehicleId);
            if (!record.state.isAdminVerified && (rawVid === 'the_flash' || rawVid === 'super_human')) {
              return record.state.vehicleId === 'the_flash' || record.state.vehicleId === 'super_human'
                ? 'european_hypercar'
                : record.state.vehicleId;
            }
            return rawVid;
          })(),
          customization:
            (msg.customization as VehicleCustomization | undefined) ?? record.state.customization,
          x: finiteNum(msg.x, record.state.x),
          y: finiteNum(msg.y, record.state.y),
          z: finiteNum(msg.z, record.state.z),
          vx: finiteNum(msg.vx, 0),
          vz: finiteNum(msg.vz, 0),
          heading: finiteNum(msg.heading, record.state.heading),
          pitch: finiteNum(msg.pitch, 0),
          roll: finiteNum(msg.roll, 0),
          airPitch: finiteNum(msg.airPitch, 0),
          airRoll: finiteNum(msg.airRoll, 0),
          steerAngle: finiteNum(msg.steerAngle, 0),
          wheelRotation: finiteNum(msg.wheelRotation, 0),
          speedKmh: finiteNum(msg.speedKmh, 0),
          braking: Boolean(msg.braking),
          nitroActive: Boolean(msg.nitroActive),
          headlights: Boolean(msg.headlights),
          isWalking: Boolean(msg.isWalking),
          samSetCutsceneActive: Boolean(msg.samSetCutsceneActive),
          samSetCutsceneProgress: finiteNum(msg.samSetCutsceneProgress, 0),
          lightSpeedActive: Boolean(msg.lightSpeedActive),
          spaceMode,
          spaceDest: safeSpaceDest(msg.spaceDest, record.state.spaceDest ?? 'moon'),
          spaceCoordsKm,
          updatedAtMs: Date.now(),
        };
        record.state = next;
        broadcastRoom(room, meta.id, { t: 'peer_state', peer: next });

        if (
          room.race &&
          room.race.mode === 'duel_100km' &&
          !room.race.winnerId &&
          Date.now() >= room.race.startAtMs &&
          next.mapId === 'horizon_valley' &&
          next.z <= room.race.finishZ
        ) {
          const finishTimeSec = Math.max(0.01, (Date.now() - room.race.startAtMs) / 1000);
          room.race.winnerId = meta.id;
          room.race.winnerName = record.state.name;
          room.race.finishTimeSec = Number(finishTimeSec.toFixed(2));

          broadcastRoom(room, null, {
            t: 'race_finished',
            winnerId: room.race.winnerId,
            winnerName: room.race.winnerName,
            finishTimeSec: room.race.finishTimeSec,
          });
          pushChatToRoom(room, {
            id: crypto.randomUUID().slice(0, 8),
            senderId: 'system',
            senderName: 'RACE',
            avatarId: 'carbon_crown',
            text: `${record.state.name} đã về đích 100km đầu tiên trong ${room.race.finishTimeSec.toFixed(2)}s!`,
            ts: Date.now(),
            isSystem: true,
          });
        } else if (
          room.race &&
          room.race.mode === 'pursuit_chase' &&
          !room.race.winnerId &&
          Date.now() >= room.race.startAtMs
        ) {
          const nowMs = Date.now();
          const chaser = room.race.chaserId ? room.peers.get(room.race.chaserId) : undefined;
          const runner = room.race.runnerId ? room.peers.get(room.race.runnerId) : undefined;
          const durationSec = room.race.durationSec ?? 90;
          const catchTargetSec = room.race.catchTargetSec ?? 3.0;
          const elapsedSec = Math.max(0, (nowMs - room.race.startAtMs) / 1000);

          if (!chaser || !runner) {
            const survivor = chaser ?? runner;
            if (survivor) {
              room.race.winnerId = survivor.id;
              room.race.winnerName = survivor.state.name;
              room.race.finishTimeSec = Number(elapsedSec.toFixed(2));
              broadcastRoom(room, null, {
                t: 'race_finished',
                winnerId: room.race.winnerId,
                winnerName: room.race.winnerName,
                finishTimeSec: room.race.finishTimeSec,
              });
            }
          } else {
            const dt = Math.max(0.01, Math.min(0.5, (nowMs - (room.race.lastTickMs ?? nowMs)) / 1000));
            room.race.lastTickMs = nowMs;
            const distM = Math.hypot(
              chaser.state.x - runner.state.x,
              (chaser.state.y - runner.state.y) * 0.5,
              chaser.state.z - runner.state.z,
            );
            const prevHold = room.race.catchHoldSec ?? 0;
            const nextHold =
              distM <= 16 ? Math.min(catchTargetSec, prevHold + dt) : Math.max(0, prevHold - dt * 0.85);
            room.race.catchHoldSec = nextHold;
            const timeRemainingSec = Math.max(0, durationSec - elapsedSec);

            broadcastRoom(room, null, {
              t: 'pursuit_progress',
              catchHoldSec: Number(nextHold.toFixed(2)),
              catchTargetSec,
              timeRemainingSec: Number(timeRemainingSec.toFixed(1)),
              distanceM: Number(distM.toFixed(1)),
            });

            if (nextHold >= catchTargetSec) {
              room.race.winnerId = chaser.id;
              room.race.winnerName = chaser.state.name;
              room.race.finishTimeSec = Number(elapsedSec.toFixed(2));
              broadcastRoom(room, null, {
                t: 'race_finished',
                winnerId: room.race.winnerId,
                winnerName: room.race.winnerName,
                finishTimeSec: room.race.finishTimeSec,
              });
              pushChatToRoom(room, {
                id: crypto.randomUUID().slice(0, 8),
                senderId: 'system',
                senderName: 'PURSUIT',
                avatarId: 'carbon_crown',
                text: `${chaser.state.name} đã bắt gọn ${runner.state.name} sau ${room.race.finishTimeSec.toFixed(1)}s!`,
                ts: Date.now(),
                isSystem: true,
              });
            } else if (timeRemainingSec <= 0) {
              room.race.winnerId = runner.id;
              room.race.winnerName = runner.state.name;
              room.race.finishTimeSec = durationSec;
              broadcastRoom(room, null, {
                t: 'race_finished',
                winnerId: room.race.winnerId,
                winnerName: room.race.winnerName,
                finishTimeSec: room.race.finishTimeSec,
              });
              pushChatToRoom(room, {
                id: crypto.randomUUID().slice(0, 8),
                senderId: 'system',
                senderName: 'PURSUIT',
                avatarId: 'carbon_crown',
                text: `${runner.state.name} đã thoát truy đuổi thành công hết 90 giây!`,
                ts: Date.now(),
                isSystem: true,
              });
            }
          }
        }
      }
    });

    ws.on('close', () => {
      const changed = removePeerFromRoom(ws);
      socketMeta.delete(ws);
      if (changed) broadcastLobbyRooms();
    });

    ws.on('error', () => {
      const changed = removePeerFromRoom(ws);
      socketMeta.delete(ws);
      if (changed) broadcastLobbyRooms();
    });
  });

  server.on('upgrade', (req, socket, head) => {
    const urlPath = (req.url || '').split('?')[0];
    if (urlPath === '/ws') {
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
    }
  });

  return {
    wss,
    getRoomCount: () => rooms.size,
    listOnlineRooms,
    getLightSpeedGranted: (key: string) => Boolean(lightSpeedGrants.get(resolveGrantKey(key))),
    close: () => {
      for (const client of wss.clients) {
        try {
          client.close();
        } catch {
          // ignore
        }
      }
      wss.close();
    },
  };
}
