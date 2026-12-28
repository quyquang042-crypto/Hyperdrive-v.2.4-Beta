import type {
  AvatarId,
  MapId,
  SpaceDestinationId,
  VehicleCustomization,
  VehicleStyleId,
} from './types.ts';

export interface MultiplayerPeerState {
  id: string;
  name: string;
  avatarId?: AvatarId;
  customAvatarDataUrl?: string | null;
  isAdminVerified?: boolean;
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
  updatedAtMs: number;
}

export interface MultiplayerChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  avatarId: AvatarId;
  senderIsAdmin?: boolean;
  text: string;
  ts: number;
  isSystem?: boolean;
}

export interface MultiplayerRaceUiState {
  active: boolean;
  mode: 'duel_100km' | 'ai_circuit_race' | 'pursuit_chase';
  mapId: MapId;
  startAtMs: number;
  finishZ: number;
  laneX: number;
  countdownSec: number;
  started: boolean;
  finished: boolean;
  winnerId: string | null;
  winnerName: string | null;
  finishTimeSec: number | null;
  elapsedSec: number;
  totalLaps?: number;
  chaserId?: string | null;
  chaserName?: string | null;
  runnerId?: string | null;
  runnerName?: string | null;
  catchHoldSec?: number;
  catchTargetSec?: number;
  timeRemainingSec?: number;
}

export interface MultiplayerRoomSummary {
  code: string;
  name: string;
  hostName: string;
  mapId: MapId;
  playerCount: number;
  maxPlayers: number;
  createdAt: number;
}

export interface MultiplayerUiState {
  status: 'disconnected' | 'connecting' | 'connected' | 'error';
  roomCode: string | null;
  roomName: string | null;
  playerId: string | null;
  playerName: string;
  avatarId: AvatarId;
  customAvatarDataUrl?: string | null;
  isAdminVerified?: boolean;
  latencyMs: number | null;
  peers: MultiplayerPeerState[];
  availableRooms: MultiplayerRoomSummary[];
  chatMessages: MultiplayerChatMessage[];
  race: MultiplayerRaceUiState | null;
  errorMessage: string | null;
  networkLabel: string;
}

export const ONLINE_NETWORK_LABEL = 'Global Online';

export function normalizeIp(rawIp: string | undefined | null): string {
  if (!rawIp) return '127.0.0.1';
  let ip = String(rawIp).split(',')[0].trim();
  if (ip.startsWith('::ffff:')) {
    ip = ip.slice(7);
  }
  if (ip === '::1' || ip === 'localhost' || ip === '0:0:0:0:0:0:0:1') {
    return '127.0.0.1';
  }
  // Strip IPv4 :port if present
  const colonIdx = ip.indexOf(':');
  if (colonIdx > 0 && ip.includes('.')) {
    ip = ip.slice(0, colonIdx);
  }
  return ip || '127.0.0.1';
}

export function isLoopbackIp(ip: string): boolean {
  const norm = normalizeIp(ip);
  return norm === '127.0.0.1' || norm.startsWith('127.');
}

export function isPrivateLanIp(ip: string): boolean {
  const norm = normalizeIp(ip);
  if (isLoopbackIp(norm)) return true;
  const parts = norm.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return false;
  }
  if (parts[0] === 10) return true;
  if (parts[0] === 192 && parts[1] === 168) return true;
  if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
  if (parts[0] === 169 && parts[1] === 254) return true;
  return false;
}

/**
 * Legacy subnet comparison helper retained for compatibility.
 * Online Multiplayer now permits all players across any network.
 */
export function isSameNetworkIp(ipA: string, ipB: string): boolean {
  const a = normalizeIp(ipA);
  const b = normalizeIp(ipB);
  if (a === b) return true;
  if (isLoopbackIp(a) && isLoopbackIp(b)) return true;
  if ((isLoopbackIp(a) && isPrivateLanIp(b)) || (isLoopbackIp(b) && isPrivateLanIp(a))) {
    return true;
  }
  const pa = a.split('.');
  const pb = b.split('.');
  if (pa.length === 4 && pb.length === 4) {
    return pa[0] === pb[0] && pa[1] === pb[1] && pa[2] === pb[2];
  }
  return false;
}

export function getSubnetLabel(rawIp: string): string {
  const ip = normalizeIp(rawIp);
  if (isLoopbackIp(ip)) return ONLINE_NETWORK_LABEL;
  const parts = ip.split('.');
  if (parts.length === 4) {
    return `${parts[0]}.${parts[1]}.${parts[2]}.*`;
  }
  return ONLINE_NETWORK_LABEL;
}

export interface InterpolatedPeerPose {
  x: number;
  y: number;
  z: number;
  heading: number;
  pitch: number;
  roll: number;
  airPitch: number;
  airRoll: number;
  steerAngle: number;
  wheelRotation: number;
}

/**
 * Low-latency dead-reckoning + angular interpolation for remote multiplayer vehicles.
 * Bounds extrapolation to <= 180ms so momentary packet jitter never teleports remote cars.
 */
export function interpolateRemotePeer(
  peer: MultiplayerPeerState,
  nowMs: number,
): InterpolatedPeerPose {
  const ageSec = Math.max(0, Math.min(0.18, (nowMs - peer.updatedAtMs) / 1000));
  return {
    x: peer.x + peer.vx * ageSec,
    y: peer.y,
    z: peer.z + peer.vz * ageSec,
    heading: peer.heading,
    pitch: peer.pitch,
    roll: peer.roll,
    airPitch: peer.airPitch ?? 0,
    airRoll: peer.airRoll ?? 0,
    steerAngle: peer.steerAngle,
    wheelRotation: peer.wheelRotation + (peer.speedKmh / 3.6) * ageSec * 2.6,
  };
}
