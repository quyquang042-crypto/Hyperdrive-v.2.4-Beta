import { MapId } from './types';
import {
  getGroundHeight,
  getMapRoadTangentHeading,
  getMapWindingRoadX,
} from './worldData';

export const AI_CIRCUIT_BOT_COUNT = 5;
export const AI_CIRCUIT_TOTAL_LAPS = 5;
export const AI_CIRCUIT_LAP_METERS = 1200;
export const AI_CIRCUIT_TARGET_METERS = AI_CIRCUIT_TOTAL_LAPS * AI_CIRCUIT_LAP_METERS; // 6,000 m
export const AI_RACE_MAX_SPEED_KMH = 500;
export const AI_RACE_MAX_SPEED_MS = AI_RACE_MAX_SPEED_KMH / 3.6;

export const PURSUIT_DEFAULT_DURATION_SEC = 90;
export const PURSUIT_CATCH_RADIUS_M = 16;
export const PURSUIT_CATCH_TARGET_SEC = 3.0;

export interface AiBotProfile {
  id: string;
  name: string;
  colorHex: number;
  basePaceFactor: number; // 0.94..1.00 of 500 km/h
  cornerAggression: number; // higher = brakes later
  preferredLane: number; // -6..+6
}

export const AI_BOT_PROFILES: readonly AiBotProfile[] = [
  { id: 'ai_1', name: 'Apex Viper [AI]', colorHex: 0xef4444, basePaceFactor: 1.0, cornerAggression: 1.04, preferredLane: -4.8 },
  { id: 'ai_2', name: 'Nova Drift [AI]', colorHex: 0x22d3ee, basePaceFactor: 0.985, cornerAggression: 1.0, preferredLane: 4.8 },
  { id: 'ai_3', name: 'Kuro Touge [AI]', colorHex: 0xa855f7, basePaceFactor: 0.97, cornerAggression: 0.97, preferredLane: -2.2 },
  { id: 'ai_4', name: 'Volt Phantom [AI]', colorHex: 0xf59e0b, basePaceFactor: 0.955, cornerAggression: 0.94, preferredLane: 2.2 },
  { id: 'ai_5', name: 'Titan Striker [AI]', colorHex: 0x10b981, basePaceFactor: 0.94, cornerAggression: 0.92, preferredLane: 0.0 },
];

export interface AiRacerEntity {
  id: string;
  name: string;
  colorHex: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  heading: number;
  speedMs: number;
  speedKmh: number;
  laneOffset: number;
  targetLaneOffset: number;
  progressMeters: number;
  lap: number;
  finished: boolean;
  finishTimeSec: number | null;
  profileIndex: number;
}

export interface AiCircuitRaceState {
  active: boolean;
  mapId: MapId;
  bots: AiRacerEntity[];
  playerProgressMeters: number;
  playerLap: number;
  playerFinished: boolean;
  playerFinishTimeSec: number | null;
  elapsedSec: number;
  finished: boolean;
  winnerName: string | null;
}

export function getAiCircuitPlayerSpeedCapKmh(adminEnabled: boolean): number | null {
  return adminEnabled ? null : AI_RACE_MAX_SPEED_KMH;
}

export function computeLapFromProgress(progressMeters: number): number {
  if (progressMeters <= 0) return 1;
  return Math.min(
    AI_CIRCUIT_TOTAL_LAPS,
    Math.floor(progressMeters / AI_CIRCUIT_LAP_METERS) + 1,
  );
}

export function createAiCircuitRaceState(mapId: MapId): AiCircuitRaceState {
  const bots: AiRacerEntity[] = AI_BOT_PROFILES.map((profile, idx) => {
    // Staggered starting grid ahead/beside player along the winding starting straight
    const startZ = -12 - idx * 8;
    const roadX = getMapWindingRoadX(startZ, mapId);
    const laneOffset = profile.preferredLane;
    const x = roadX + laneOffset;
    const y = getGroundHeight(x, startZ, mapId);
    const heading = getMapRoadTangentHeading(startZ, mapId);
    return {
      id: profile.id,
      name: profile.name,
      colorHex: profile.colorHex,
      x,
      y,
      z: startZ,
      vx: 0,
      vz: 0,
      heading,
      speedMs: 0,
      speedKmh: 0,
      laneOffset,
      targetLaneOffset: laneOffset,
      progressMeters: Math.max(0, -startZ),
      lap: 1,
      finished: false,
      finishTimeSec: null,
      profileIndex: idx,
    };
  });

  return {
    active: true,
    mapId,
    bots,
    playerProgressMeters: 0,
    playerLap: 1,
    playerFinished: false,
    playerFinishTimeSec: null,
    elapsedSec: 0,
    finished: false,
    winnerName: null,
  };
}

export function stepAiCircuitRace(
  race: AiCircuitRaceState,
  playerX: number,
  playerZ: number,
  playerSpeedKmh: number,
  playerName: string,
  dt: number,
): void {
  if (!race.active) return;
  const clampedDt = Math.min(Math.max(dt, 0.001), 0.05);
  if (!race.finished) {
    race.elapsedSec += clampedDt;
  }

  // Player progress along winding course (-Z forward direction)
  const rawPlayerProg = Math.max(0, -playerZ);
  race.playerProgressMeters = Math.max(race.playerProgressMeters, rawPlayerProg);
  race.playerLap = computeLapFromProgress(race.playerProgressMeters);
  if (!race.playerFinished && race.playerProgressMeters >= AI_CIRCUIT_TARGET_METERS) {
    race.playerFinished = true;
    race.playerFinishTimeSec = race.elapsedSec;
    if (!race.winnerName) {
      race.winnerName = playerName || 'Player';
      race.finished = true;
    }
  }

  // Step all 5 intelligent AI bots
  for (let i = 0; i < race.bots.length; i++) {
    const bot = race.bots[i];
    const profile = AI_BOT_PROFILES[bot.profileIndex] ?? AI_BOT_PROFILES[0];

    // Look ahead along the winding road to compute curve sharpness & smart cornering speed
    const hNow = getMapRoadTangentHeading(bot.z, race.mapId);
    const hNear = getMapRoadTangentHeading(bot.z - 55, race.mapId);
    const hFar = getMapRoadTangentHeading(bot.z - 125, race.mapId);
    const curveAngle =
      Math.abs(normalizeAngle(hNear - hNow)) * 0.65 +
      Math.abs(normalizeAngle(hFar - hNow)) * 0.35;

    // Sharp corners smoothly reduce speed from 500 km/h down toward 165-280 km/h so bots carve cleanly
    const cornerSpeedFactor = Math.max(0.34, 1 - curveAngle * (1.28 / profile.cornerAggression));
    // Rubber-banding lightly within fair bounds while strictly respecting 500 km/h ceiling
    const gapToPlayer = race.playerProgressMeters - bot.progressMeters;
    const catchupBoost = gapToPlayer > 180 ? 1.03 : gapToPlayer < -240 ? 0.94 : 1.0;

    let desiredSpeedMs =
      AI_RACE_MAX_SPEED_MS * profile.basePaceFactor * cornerSpeedFactor * catchupBoost;
    desiredSpeedMs = Math.min(AI_RACE_MAX_SPEED_MS, Math.max(24, desiredSpeedMs));
    if (bot.finished) {
      desiredSpeedMs = 45;
    }

    // Dynamic obstacle / overtaking lane selection around player & sibling bots
    let desiredLane = profile.preferredLane;
    const dzToPlayer = bot.z - playerZ; // positive if player is ahead (-Z)
    if (dzToPlayer > 2 && dzToPlayer < 42) {
      const playerRoadX = getMapWindingRoadX(playerZ, race.mapId);
      const playerLane = playerX - playerRoadX;
      if (Math.abs(bot.laneOffset - playerLane) < 4.2) {
        desiredLane = playerLane >= 0 ? -7.2 : 7.2;
      }
    }
    for (let j = 0; j < race.bots.length; j++) {
      if (i === j) continue;
      const other = race.bots[j];
      const dz = bot.z - other.z;
      if (dz > 1 && dz < 28 && Math.abs(bot.laneOffset - other.laneOffset) < 3.6) {
        desiredLane = other.laneOffset >= 0 ? Math.max(-8.2, other.laneOffset - 5.2) : Math.min(8.2, other.laneOffset + 5.2);
        if (dz < 11) {
          desiredSpeedMs = Math.min(desiredSpeedMs, Math.max(22, other.speedMs * 0.92));
        }
      }
    }

    bot.targetLaneOffset += (desiredLane - bot.targetLaneOffset) * Math.min(1, 3.2 * clampedDt);
    bot.laneOffset += (bot.targetLaneOffset - bot.laneOffset) * Math.min(1, 5.0 * clampedDt);

    const accelRate = desiredSpeedMs > bot.speedMs ? 44 : 78;
    const speedDelta = desiredSpeedMs - bot.speedMs;
    const stepSpd = Math.sign(speedDelta) * Math.min(Math.abs(speedDelta), accelRate * clampedDt);
    bot.speedMs = Math.max(0, Math.min(AI_RACE_MAX_SPEED_MS, bot.speedMs + stepSpd));
    bot.speedKmh = bot.speedMs * 3.6;

    // Follow road tangent + lateral lane target smoothly
    const lookZ = bot.z - Math.max(12, bot.speedMs * 0.16);
    const targetX = getMapWindingRoadX(lookZ, race.mapId) + bot.laneOffset;
    const dxToTarget = targetX - bot.x;
    const dzToTarget = lookZ - bot.z;
    const targetHeading = Math.atan2(-dxToTarget, -dzToTarget);
    const hDiff = normalizeAngle(targetHeading - bot.heading);
    bot.heading = normalizeAngle(bot.heading + hDiff * Math.min(1, 7.5 * clampedDt));

    bot.vx = -Math.sin(bot.heading) * bot.speedMs;
    bot.vz = -Math.cos(bot.heading) * bot.speedMs;
    bot.x += bot.vx * clampedDt;
    bot.z += bot.vz * clampedDt;

    // Clamp cleanly inside road width ±10.5m
    const roadXNow = getMapWindingRoadX(bot.z, race.mapId);
    const lat = bot.x - roadXNow;
    if (Math.abs(lat) > 10.2) {
      bot.x = roadXNow + Math.sign(lat) * 10.2;
    }
    bot.y = getGroundHeight(bot.x, bot.z, race.mapId);

    bot.progressMeters = Math.max(bot.progressMeters, -bot.z);
    bot.lap = computeLapFromProgress(bot.progressMeters);
    if (!bot.finished && bot.progressMeters >= AI_CIRCUIT_TARGET_METERS) {
      bot.finished = true;
      bot.finishTimeSec = race.elapsedSec;
      if (!race.winnerName) {
        race.winnerName = bot.name;
        race.finished = true;
      }
    }
  }
}

export function buildAiRaceStandings(
  race: AiCircuitRaceState,
  playerName: string,
  playerSpeedKmh: number,
) {
  const rows = [
    {
      id: 'player',
      name: playerName || 'You',
      isPlayer: true,
      lap: race.playerLap,
      progressMeters: race.playerProgressMeters,
      speedKmh: Math.round(playerSpeedKmh),
      finished: race.playerFinished,
    },
    ...race.bots.map((b) => ({
      id: b.id,
      name: b.name,
      isPlayer: false,
      lap: b.lap,
      progressMeters: b.progressMeters,
      speedKmh: Math.round(b.speedKmh),
      finished: b.finished,
    })),
  ];

  rows.sort((a, b) => {
    if (a.finished !== b.finished) return a.finished ? -1 : 1;
    return b.progressMeters - a.progressMeters;
  });

  const playerPos = rows.findIndex((r) => r.isPlayer) + 1;
  return { rows, playerPos };
}

export interface PursuitState {
  active: boolean;
  mapId: MapId;
  playerRole: 'chaser' | 'runner';
  aiOpponent: AiRacerEntity;
  catchHoldSec: number;
  catchTargetSec: number;
  timeRemainingSec: number;
  distanceM: number;
  finished: boolean;
  playerWon: boolean | null;
  resultReason: string | null;
}

export function assignRandomPursuitRole(rng: () => number = Math.random): 'chaser' | 'runner' {
  return rng() < 0.5 ? 'chaser' : 'runner';
}

export function createPursuitState(
  mapId: MapId,
  rng: () => number = Math.random,
): PursuitState {
  const playerRole = assignRandomPursuitRole(rng);
  // Spawn opponent 65m ahead on the winding road so the chase starts clean & intense
  const oppZ = -65;
  const oppX = getMapWindingRoadX(oppZ, mapId);
  const oppY = getGroundHeight(oppX, oppZ, mapId);
  const oppHeading = getMapRoadTangentHeading(oppZ, mapId);

  const aiOpponent: AiRacerEntity = {
    id: 'pursuit_ai',
    name: playerRole === 'runner' ? 'Interceptor AI [Đuổi]' : 'Shadow Runner [Chạy]',
    colorHex: playerRole === 'runner' ? 0xef4444 : 0x22d3ee,
    x: oppX,
    y: oppY,
    z: oppZ,
    vx: 0,
    vz: 0,
    heading: oppHeading,
    speedMs: 0,
    speedKmh: 0,
    laneOffset: 0,
    targetLaneOffset: 0,
    progressMeters: 65,
    lap: 1,
    finished: false,
    finishTimeSec: null,
    profileIndex: 0,
  };

  return {
    active: true,
    mapId,
    playerRole,
    aiOpponent,
    catchHoldSec: 0,
    catchTargetSec: PURSUIT_CATCH_TARGET_SEC,
    timeRemainingSec: PURSUIT_DEFAULT_DURATION_SEC,
    distanceM: 65,
    finished: false,
    playerWon: null,
    resultReason: null,
  };
}

export function stepPursuitState(
  pursuit: PursuitState,
  playerX: number,
  playerZ: number,
  playerSpeedMs: number,
  dt: number,
): void {
  if (!pursuit.active || pursuit.finished) return;
  const clampedDt = Math.min(Math.max(dt, 0.001), 0.05);
  pursuit.timeRemainingSec = Math.max(0, pursuit.timeRemainingSec - clampedDt);

  const ai = pursuit.aiOpponent;
  const isAiChaser = pursuit.playerRole === 'runner';

  // Curve prediction along winding course
  const hNow = getMapRoadTangentHeading(ai.z, pursuit.mapId);
  const hNear = getMapRoadTangentHeading(ai.z - 60, pursuit.mapId);
  const curveAngle = Math.abs(normalizeAngle(hNear - hNow));
  const cornerMaxMs = AI_RACE_MAX_SPEED_MS * Math.max(0.36, 1 - curveAngle * 1.15);

  const dzPlayer = playerZ - ai.z; // positive => AI is further North (-Z) ahead of player
  let desiredSpeedMs = cornerMaxMs;

  if (isAiChaser) {
    // AI chases player relentlessly: match road direction toward player's Z/X
    const gap = Math.hypot(playerX - ai.x, playerZ - ai.z);
    if (dzPlayer < -4) {
      // Player is ahead (-Z): full pursuit throttle capped smoothly at 500 km/h
      desiredSpeedMs = Math.min(cornerMaxMs, Math.max(playerSpeedMs * 1.16 + 18, 55));
    } else if (dzPlayer > 18) {
      // AI overshot ahead of player: brake to fall right back behind player
      desiredSpeedMs = Math.max(12, playerSpeedMs * 0.68);
    } else {
      desiredSpeedMs = Math.min(cornerMaxMs, Math.max(18, playerSpeedMs * (gap > 10 ? 1.08 : 0.98)));
    }
    const playerRoadX = getMapWindingRoadX(playerZ, pursuit.mapId);
    ai.targetLaneOffset = Math.max(-9.5, Math.min(9.5, playerX - playerRoadX));
  } else {
    // AI is Runner: evasive weaving + full corner speed to escape player Chaser
    const phase = pursuit.timeRemainingSec * 1.35;
    ai.targetLaneOffset = Math.sin(phase) * 7.8;
    const dist = Math.hypot(playerX - ai.x, playerZ - ai.z);
    if (dist < 40) {
      desiredSpeedMs = cornerMaxMs;
    } else if (dzPlayer < -180) {
      // Wait slightly if super far ahead so chase stays fun
      desiredSpeedMs = Math.min(cornerMaxMs, Math.max(60, playerSpeedMs * 0.92));
    }
  }

  ai.laneOffset += (ai.targetLaneOffset - ai.laneOffset) * Math.min(1, 4.5 * clampedDt);
  const accelRate = desiredSpeedMs > ai.speedMs ? 48 : 82;
  const delta = desiredSpeedMs - ai.speedMs;
  ai.speedMs = Math.max(0, Math.min(AI_RACE_MAX_SPEED_MS, ai.speedMs + Math.sign(delta) * Math.min(Math.abs(delta), accelRate * clampedDt)));
  ai.speedKmh = ai.speedMs * 3.6;

  // Target point on road (or directly toward player if Chaser within 40m)
  const lookZ =
    isAiChaser && dzPlayer > -25 && dzPlayer < 25
      ? playerZ - 10
      : ai.z - Math.max(14, ai.speedMs * 0.16);
  const targetX = getMapWindingRoadX(lookZ, pursuit.mapId) + ai.laneOffset;
  const targetHeading = Math.atan2(-(targetX - ai.x), -(lookZ - ai.z));
  const hDiff = normalizeAngle(targetHeading - ai.heading);
  ai.heading = normalizeAngle(ai.heading + hDiff * Math.min(1, 7.2 * clampedDt));

  ai.vx = -Math.sin(ai.heading) * ai.speedMs;
  ai.vz = -Math.cos(ai.heading) * ai.speedMs;
  ai.x += ai.vx * clampedDt;
  ai.z += ai.vz * clampedDt;
  const roadXNow = getMapWindingRoadX(ai.z, pursuit.mapId);
  const lat = ai.x - roadXNow;
  if (Math.abs(lat) > 10.5) {
    ai.x = roadXNow + Math.sign(lat) * 10.5;
  }
  ai.y = getGroundHeight(ai.x, ai.z, pursuit.mapId);

  const distM = Math.hypot(playerX - ai.x, playerZ - ai.z);
  pursuit.distanceM = distM;

  if (distM <= PURSUIT_CATCH_RADIUS_M) {
    pursuit.catchHoldSec = Math.min(
      PURSUIT_CATCH_TARGET_SEC,
      pursuit.catchHoldSec + clampedDt,
    );
    if (pursuit.catchHoldSec >= PURSUIT_CATCH_TARGET_SEC) {
      pursuit.finished = true;
      pursuit.playerWon = pursuit.playerRole === 'chaser';
      pursuit.resultReason =
        pursuit.playerRole === 'chaser'
          ? 'Đã áp sát đủ 3.0s — Bắt gọn mục tiêu!'
          : 'Bị Người Đuổi áp sát đủ 3.0s — Bạn đã thua!';
      return;
    }
  } else if (distM > PURSUIT_CATCH_RADIUS_M + 5) {
    pursuit.catchHoldSec = Math.max(0, pursuit.catchHoldSec - clampedDt * 0.45);
  }

  if (pursuit.timeRemainingSec <= 0) {
    pursuit.finished = true;
    pursuit.playerWon = pursuit.playerRole === 'runner';
    pursuit.resultReason =
      pursuit.playerRole === 'runner'
        ? 'Hết giờ trốn thoát — Bạn chiến thắng!'
        : 'Hết giờ mà chưa bắt được — Người Chạy thắng!';
  }
}

function normalizeAngle(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
