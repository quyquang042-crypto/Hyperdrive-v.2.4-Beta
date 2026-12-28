import { ChallengeStatus, GameModeId, MapId, VehicleDynamicState } from './types';
import { getMapRoadTangentHeading, getMapWindingRoadX, MAPS_META, ZONES } from './worldData';

export interface GameModeMeta {
  id: GameModeId;
  name: string;
  tagline: string;
  spawnZoneId: string;
  requiresMultiplayer?: boolean;
}

export const GAME_MODES: GameModeMeta[] = [
  {
    id: 'free_drive',
    name: 'Free Drive',
    tagline: 'Explore all 9 open-world maps & 100 km metropolis at your own pace.',
    spawnZoneId: 'highway',
  },
  {
    id: 'highway_speed',
    name: 'Highway Speed Run',
    tagline: 'Blast down the expressway and reach 500+ km/h hypercar velocity.',
    spawnZoneId: 'highway',
  },
  {
    id: 'time_trial',
    name: 'Metropolis Time Trial',
    tagline: 'Reach the 1.8 km Checkpoint under 35.0 seconds.',
    spawnZoneId: 'highway',
  },
  {
    id: 'drift_mode',
    name: 'Drift Arena Session',
    tagline: 'Rack up 5,000 drift points across the Apex Skidpad in 60s.',
    spawnZoneId: 'drift_arena',
  },
  {
    id: 'speed_challenge',
    name: 'Speed Trap Challenge',
    tagline: 'Hit 365 km/h through the Proving Runway speed trap.',
    spawnZoneId: 'runway',
  },
  {
    id: 'braking_test',
    name: '500-to-0 Braking Test',
    tagline: 'Accelerate past 330 km/h on the Runway, then slam full brakes to 0.',
    spawnZoneId: 'runway',
  },
  {
    id: 'traffic_run',
    name: 'Highway Traffic Run',
    tagline: 'Weave 2.5 km through dense highway traffic cleanly.',
    spawnZoneId: 'highway',
  },
  {
    id: 'duel_100km',
    name: 'Đua 1v1 Đường Dọc 100km',
    tagline: 'Chỉ chơi được khi có Multiplayer. Hiệu lệnh 5s, đua thẳng 100 km — về đích trước thắng!',
    spawnZoneId: 'highway',
    requiresMultiplayer: true,
  },
  {
    id: 'ai_circuit_race',
    name: 'Solo 5 AI · Đua 5 Vòng',
    tagline: 'Lạng lách 2 cung đường ngoằn ngoèo mới cùng 5 AI thông minh (5 LAP, Max 500 km/h · Admin không giới hạn).',
    spawnZoneId: 'serpent_canyon',
  },
  {
    id: 'pursuit_chase',
    name: 'Rượt Đuổi (Pursuit)',
    tagline: 'Ngẫu nhiên làm Người Đuổi hoặc Người Chạy! Áp sát giữ 3.0 giây để bắt — chơi vs AI hoặc Online.',
    spawnZoneId: 'neon_pass',
  },
  {
    id: 'hyperline_rush',
    name: 'HYPERLINE RUSH',
    tagline: 'Chạy xuyên qua 6 cổng Checkpoint thời gian liên tiếp. Mỗi cổng +12s & thưởng Gold!',
    spawnZoneId: 'highway',
  },
  {
    id: 'pulse_survival',
    name: 'PULSE SURVIVAL',
    tagline: 'Sinh tồn vô hạn! Giữ tốc độ cao né sóng Pulse định kỳ mỗi 15 giây để không bị loại.',
    spawnZoneId: 'highway',
  },
];

export interface ModeRuntimeTracker {
  mode: GameModeId;
  elapsed: number;
  startDistance: number;
  brakingPhase: 'accelerate' | 'braking' | 'done';
  brakeStartX: number;
  brakeStartZ: number;
  brakeStartSpeedKmh: number;
  lastBrakingDistanceM: number | null;
  completed: boolean;
  failed: boolean;
  resultSummary: string;
  checkpointX: number;
  checkpointZ: number;
  checkpointIndex?: number;
  checkpointTotal?: number;
  timeBudgetSec?: number;
  pulseCountdownSec?: number;
  pulseWaveCount?: number;
  rewardGold?: number;
}

export function createModeTracker(
  mode: GameModeId,
  startDist = 0,
  mapId: MapId = 'horizon_valley',
): ModeRuntimeTracker {
  let checkpointX = 0;
  let checkpointZ = -1800;
  if (mode === 'time_trial' || mode === 'speed_challenge') {
    if (mapId === 'horizon_valley') {
      checkpointX = mode === 'speed_challenge' ? -1400 : 0;
      checkpointZ = mode === 'speed_challenge' ? -1600 : -1800;
    } else if (mapId === 'desert_frontier') {
      checkpointX = 0;
      checkpointZ = mode === 'speed_challenge' ? -1600 : -1800;
    } else {
      checkpointZ = mode === 'speed_challenge' ? -1550 : -1800;
      checkpointX = getMapWindingRoadX(checkpointZ, mapId);
    }
  } else if (mode === 'hyperline_rush') {
    checkpointZ = -1200;
    checkpointX = mapId === 'horizon_valley' || mapId === 'desert_frontier' ? 0 : getMapWindingRoadX(checkpointZ, mapId);
  }
  return {
    mode,
    elapsed: 0,
    startDistance: startDist,
    brakingPhase: 'accelerate',
    brakeStartX: 0,
    brakeStartZ: 0,
    brakeStartSpeedKmh: 0,
    lastBrakingDistanceM: null,
    completed: false,
    failed: false,
    resultSummary: '',
    checkpointX,
    checkpointZ,
    checkpointIndex: mode === 'hyperline_rush' ? 0 : undefined,
    checkpointTotal: mode === 'hyperline_rush' ? 6 : undefined,
    timeBudgetSec: mode === 'hyperline_rush' ? 28 : undefined,
    pulseCountdownSec: mode === 'pulse_survival' ? 15 : undefined,
    pulseWaveCount: mode === 'pulse_survival' ? 0 : undefined,
    rewardGold: 0,
  };
}

export function getSpawnForMode(mode: GameModeId, mapId: MapId = 'horizon_valley') {
  if (mode === 'duel_100km') {
    return { x: 0, z: 0, heading: 0 };
  }
  if (mapId === 'desert_frontier') {
    return { x: 0, z: 240, heading: 0 };
  }
  if (mapId !== 'horizon_valley') {
    const m = MAPS_META[mapId];
    return {
      x: getMapWindingRoadX(m.spawnZ, mapId),
      z: m.spawnZ,
      heading: getMapRoadTangentHeading(m.spawnZ, mapId),
    };
  }
  const meta = GAME_MODES.find((m) => m.id === mode) ?? GAME_MODES[0];
  const zone = ZONES.find((z) => z.id === meta.spawnZoneId) ?? ZONES[0];
  if (mode === 'speed_challenge' || mode === 'braking_test') {
    return { x: -1400, z: 1400, heading: 0 };
  }
  if (mode === 'highway_speed' || mode === 'time_trial' || mode === 'traffic_run') {
    return { x: 0, z: 300, heading: 0 };
  }
  return { x: zone.centerX, z: zone.centerZ, heading: zone.spawnHeading };
}

export function stepGameMode(
  tracker: ModeRuntimeTracker,
  vehicle: VehicleDynamicState,
  dt: number,
  mapId: MapId = 'horizon_valley',
): ChallengeStatus {
  if (!tracker.completed && !tracker.failed) {
    tracker.elapsed += dt;
  }

  const drivenDist = Math.max(0, vehicle.distanceMeters - tracker.startDistance);

  switch (tracker.mode) {
    case 'free_drive': {
      const mapMeta = MAPS_META[mapId];
      return {
        mode: 'free_drive',
        title: 'Free Drive',
        objective: `Explore ${mapMeta.shortName} — Drive or exit car on foot`,
        progressText: `${(drivenDist / 1000).toFixed(2)} km driven`,
        timerSeconds: tracker.elapsed,
        targetValue: 0,
        currentValue: drivenDist,
        completed: false,
        failed: false,
        resultSummary: '',
      };
    }

    case 'highway_speed': {
      const target = 490;
      if (!tracker.completed && vehicle.speedKmh >= target) {
        tracker.completed = true;
        tracker.resultSummary = `Reached ${Math.round(vehicle.speedKmh)} km/h in ${tracker.elapsed.toFixed(1)}s`;
      }
      return {
        mode: 'highway_speed',
        title: 'Highway Speed Run',
        objective: 'Reach 490 / 500+ km/h on the Highway',
        progressText: `${Math.round(vehicle.topSpeedReachedKmh)} / 500 km/h`,
        timerSeconds: tracker.elapsed,
        targetValue: target,
        currentValue: vehicle.topSpeedReachedKmh,
        completed: tracker.completed,
        failed: false,
        resultSummary: tracker.resultSummary,
      };
    }

    case 'time_trial': {
      const distToCp = Math.hypot(
        vehicle.x - tracker.checkpointX,
        vehicle.z - tracker.checkpointZ,
      );
      if (!tracker.completed && !tracker.failed) {
        if (distToCp < 35) {
          tracker.completed = true;
          tracker.resultSummary = `Checkpoint cleared in ${tracker.elapsed.toFixed(2)}s`;
        } else if (tracker.elapsed > 35) {
          tracker.failed = true;
          tracker.resultSummary = `Time expired (${Math.round(distToCp)}m remaining)`;
        }
      }
      return {
        mode: 'time_trial',
        title: 'Metropolis Time Trial',
        objective: 'Reach North Checkpoint within 35.0s',
        progressText: `${Math.round(distToCp)} m to gate`,
        timerSeconds: Math.max(0, 35 - tracker.elapsed),
        targetValue: 35,
        currentValue: tracker.elapsed,
        completed: tracker.completed,
        failed: tracker.failed,
        resultSummary: tracker.resultSummary,
        checkpointX: tracker.checkpointX,
        checkpointZ: tracker.checkpointZ,
      };
    }

    case 'drift_mode': {
      const targetScore = 5000;
      if (!tracker.completed && !tracker.failed) {
        if (vehicle.driftScore >= targetScore) {
          tracker.completed = true;
          tracker.resultSummary = `Scored ${vehicle.driftScore.toLocaleString()} pts with ${(60 - tracker.elapsed).toFixed(1)}s left`;
        } else if (tracker.elapsed >= 60) {
          tracker.failed = true;
          tracker.resultSummary = `Final Drift Score: ${vehicle.driftScore.toLocaleString()} pts`;
        }
      }
      return {
        mode: 'drift_mode',
        title: 'Drift Arena Session',
        objective: 'Score 5,000 Drift Points in 60s',
        progressText: `${vehicle.driftScore.toLocaleString()} / 5,000 pts`,
        timerSeconds: Math.max(0, 60 - tracker.elapsed),
        targetValue: targetScore,
        currentValue: vehicle.driftScore,
        completed: tracker.completed,
        failed: tracker.failed,
        resultSummary: tracker.resultSummary,
      };
    }

    case 'speed_challenge': {
      const distToTrap = Math.hypot(
        vehicle.x - tracker.checkpointX,
        vehicle.z - tracker.checkpointZ,
      );
      if (!tracker.completed && distToTrap < 45) {
        if (vehicle.speedKmh >= 365) {
          tracker.completed = true;
          tracker.resultSummary = `Speed Trap: ${Math.round(vehicle.speedKmh)} km/h!`;
        } else {
          tracker.failed = true;
          tracker.resultSummary = `Trap speed ${Math.round(vehicle.speedKmh)} km/h (needed 365 km/h)`;
        }
      }
      return {
        mode: 'speed_challenge',
        title: 'Speed Trap Challenge',
        objective: 'Cross Runway Trap at >= 365 km/h',
        progressText: `${Math.round(distToTrap)} m to trap`,
        timerSeconds: tracker.elapsed,
        targetValue: 365,
        currentValue: vehicle.speedKmh,
        completed: tracker.completed,
        failed: tracker.failed,
        resultSummary: tracker.resultSummary,
        checkpointX: tracker.checkpointX,
        checkpointZ: tracker.checkpointZ,
      };
    }

    case 'braking_test': {
      if (tracker.brakingPhase === 'accelerate') {
        if (vehicle.speedKmh >= 330 && vehicle.brakeAmount > 0.5) {
          tracker.brakingPhase = 'braking';
          tracker.brakeStartX = vehicle.x;
          tracker.brakeStartZ = vehicle.z;
          tracker.brakeStartSpeedKmh = vehicle.speedKmh;
        }
      } else if (tracker.brakingPhase === 'braking') {
        const dist = Math.hypot(
          vehicle.x - tracker.brakeStartX,
          vehicle.z - tracker.brakeStartZ,
        );
        tracker.lastBrakingDistanceM = Math.round(dist);
        if (vehicle.speedKmh < 2) {
          tracker.brakingPhase = 'done';
          tracker.completed = true;
          tracker.resultSummary = `Stopped from ${Math.round(tracker.brakeStartSpeedKmh)} km/h in ${Math.round(dist)} m`;
        } else if (vehicle.throttle > 0.5) {
          tracker.brakingPhase = 'accelerate';
        }
      }
      const objText =
        tracker.brakingPhase === 'accelerate'
          ? 'Exceed 330 km/h, then hold full BRAKE'
          : tracker.brakingPhase === 'braking'
            ? 'Hold BRAKE until full stop!'
            : tracker.resultSummary;
      return {
        mode: 'braking_test',
        title: '500-to-0 Braking Test',
        objective: objText,
        progressText:
          tracker.lastBrakingDistanceM !== null
            ? `Stop dist: ${tracker.lastBrakingDistanceM} m`
            : `${Math.round(vehicle.speedKmh)} / 330 km/h arm`,
        timerSeconds: tracker.elapsed,
        targetValue: 330,
        currentValue: vehicle.speedKmh,
        completed: tracker.completed,
        failed: false,
        resultSummary: tracker.resultSummary,
      };
    }

    case 'traffic_run': {
      const targetDist = 2500;
      if (!tracker.completed && drivenDist >= targetDist) {
        tracker.completed = true;
        tracker.resultSummary = `Cleared 2.5 km Traffic Run in ${tracker.elapsed.toFixed(1)}s`;
      }
      return {
        mode: 'traffic_run',
        title: 'Traffic Run',
        objective: 'Cover 2.5 km weaving through highway traffic',
        progressText: `${Math.round(drivenDist)} / 2,500 m`,
        timerSeconds: tracker.elapsed,
        targetValue: targetDist,
        currentValue: drivenDist,
        completed: tracker.completed,
        failed: false,
        resultSummary: tracker.resultSummary,
      };
    }

    case 'duel_100km': {
      const targetDistM = 100_000;
      const straightDistM = Math.max(0, Math.min(targetDistM, -vehicle.z));
      return {
        mode: 'duel_100km',
        title: 'Đua 1v1 Đường Dọc 100km',
        objective: 'Đua thẳng về phía Bắc 100 km — về đích trước thắng!',
        progressText: `${(straightDistM / 1000).toFixed(2)} / 100.00 km`,
        timerSeconds: tracker.elapsed,
        targetValue: targetDistM,
        currentValue: straightDistM,
        completed: tracker.completed,
        failed: tracker.failed,
        resultSummary: tracker.resultSummary,
        checkpointX: 0,
        checkpointZ: -targetDistM,
      };
    }

    case 'ai_circuit_race': {
      const totalDistM = 6000; // 5 laps * 1,200m winding course
      const straightDistM = Math.max(0, Math.min(totalDistM, -vehicle.z));
      return {
        mode: 'ai_circuit_race',
        title: 'Solo 5 AI · 5 Laps',
        objective: 'Hoàn thành 5 vòng đua ngoằn ngoèo trước 5 AI (Max 500 km/h)',
        progressText: `${(straightDistM / 1000).toFixed(2)} / 6.00 km`,
        timerSeconds: tracker.elapsed,
        targetValue: totalDistM,
        currentValue: straightDistM,
        completed: tracker.completed,
        failed: tracker.failed,
        resultSummary: tracker.resultSummary,
      };
    }

    case 'pursuit_chase': {
      return {
        mode: 'pursuit_chase',
        title: 'Chế độ Rượt Đuổi',
        objective: 'Giữ áp sát 3.0s để bắt hoặc trốn thoát đến hết giờ!',
        progressText: `${Math.max(0, 90 - tracker.elapsed).toFixed(1)}s`,
        timerSeconds: Math.max(0, 90 - tracker.elapsed),
        targetValue: 90,
        currentValue: tracker.elapsed,
        completed: tracker.completed,
        failed: tracker.failed,
        resultSummary: tracker.resultSummary,
      };
    }

    case 'hyperline_rush': {
      const totalCp = tracker.checkpointTotal ?? 6;
      let cpIdx = tracker.checkpointIndex ?? 0;
      let budget = tracker.timeBudgetSec ?? 28;
      if (!tracker.completed && !tracker.failed) {
        const distToCp = Math.hypot(vehicle.x - tracker.checkpointX, vehicle.z - tracker.checkpointZ);
        if (distToCp < 55 || vehicle.z <= tracker.checkpointZ) {
          cpIdx += 1;
          tracker.checkpointIndex = cpIdx;
          if (cpIdx >= totalCp) {
            tracker.completed = true;
            tracker.rewardGold = 1500 + Math.round(Math.max(0, budget - tracker.elapsed) * 40);
            tracker.resultSummary = `HYPERLINE CLEARED in ${tracker.elapsed.toFixed(1)}s (+${tracker.rewardGold} Gold)`;
          } else {
            budget += 12;
            tracker.timeBudgetSec = budget;
            const nextZ = tracker.checkpointZ - 1400 - cpIdx * 200;
            tracker.checkpointZ = nextZ;
            tracker.checkpointX =
              mapId === 'horizon_valley' || mapId === 'desert_frontier'
                ? 0
                : getMapWindingRoadX(nextZ, mapId);
          }
        } else if (tracker.elapsed >= budget) {
          tracker.failed = true;
          tracker.resultSummary = `Hết giờ ở Checkpoint ${cpIdx}/${totalCp}`;
        }
      }
      const distRem = Math.hypot(vehicle.x - tracker.checkpointX, vehicle.z - tracker.checkpointZ);
      return {
        mode: 'hyperline_rush',
        title: 'HYPERLINE RUSH',
        objective: `Vượt cổng Checkpoint ${Math.min(totalCp, cpIdx + 1)}/${totalCp} (+12s mỗi cổng)`,
        progressText: `${cpIdx}/${totalCp} · ${Math.round(distRem)} m`,
        timerSeconds: Math.max(0, (tracker.timeBudgetSec ?? 28) - tracker.elapsed),
        targetValue: totalCp,
        currentValue: cpIdx,
        completed: tracker.completed,
        failed: tracker.failed,
        resultSummary: tracker.resultSummary,
        checkpointX: tracker.checkpointX,
        checkpointZ: tracker.checkpointZ,
      };
    }

    case 'pulse_survival': {
      let pulseTimer = tracker.pulseCountdownSec ?? 15;
      let waves = tracker.pulseWaveCount ?? 0;
      const minSafeKmh = Math.min(480, 140 + waves * 35);
      if (!tracker.completed && !tracker.failed) {
        pulseTimer -= dt;
        if (pulseTimer <= 0) {
          if (vehicle.speedKmh < minSafeKmh) {
            tracker.failed = true;
            tracker.rewardGold = Math.round(waves * 220 + tracker.elapsed * 5);
            tracker.resultSummary = `Pulse Wave #${waves + 1} đánh bại (${Math.round(vehicle.speedKmh)} < ${minSafeKmh} km/h) · +${tracker.rewardGold} Gold`;
          } else {
            waves += 1;
            pulseTimer = Math.max(8, 15 - waves * 0.6);
            tracker.pulseWaveCount = waves;
          }
        }
        tracker.pulseCountdownSec = pulseTimer;
      }
      return {
        mode: 'pulse_survival',
        title: 'PULSE SURVIVAL',
        objective: `Duy trì ≥ ${minSafeKmh} km/h khi sóng Pulse #${waves + 1} nổ!`,
        progressText: `Wave ${waves + 1} · Sóng sau ${Math.max(0, pulseTimer).toFixed(1)}s`,
        timerSeconds: tracker.elapsed,
        targetValue: minSafeKmh,
        currentValue: vehicle.speedKmh,
        completed: false,
        failed: tracker.failed,
        resultSummary: tracker.resultSummary,
      };
    }
  }
}
