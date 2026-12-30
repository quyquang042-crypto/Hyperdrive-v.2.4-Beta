import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeSuperHumanStrideRate,
  createInitialAdminState,
  getEffectiveHorsepower,
  getEffectiveMaxSpeedKmh,
  SAM_SET_MAX_SPEED_KMH,
  stackSuperHumanHp,
} from './adminSystem';
import {
  DISTANCE_ACHIEVEMENTS,
  detectNewlyUnlockedAchievement,
  getAchievementState,
} from './achievements';
import {
  createInitialAircraftRuntime,
  stepAircraftPhysics,
} from './aircraftPhysics';
import { computeZoomCameraRadius, MAX_ORBIT_ZOOM } from './cameraController';
import { SPEED_MODEL_LIBRARY } from './modelLibrary';
import {
  createInitialHelicopterRuntime,
  stepHelicopterPhysics,
} from './helicopterPhysics';
import { createInitialVehicleState, stepVehiclePhysics } from './physics';
import { GAME_MODES, createModeTracker, stepGameMode } from './gameModeManager';
import {
  computeShopUpgradeBonuses,
  parseAdminCommand,
  resolveVehicleIdFromToken,
  SHOP_ITEMS,
} from './shopData';
import { pickTrafficSpeedTier } from './trafficSystem';
import { ControlInputs } from './types';
import {
  HELICOPTER_PRICE_GOLD,
  isVehicleUnlocked,
  NASA_X43_MAX_SPEED_KMH,
  NASA_X43_PRICE_GOLD,
  VEHICLES,
} from './vehiclesData';
import {
  AI_CIRCUIT_BOT_COUNT,
  AI_CIRCUIT_TARGET_METERS,
  AI_CIRCUIT_TOTAL_LAPS,
  AI_RACE_MAX_SPEED_KMH,
  buildAiRaceStandings,
  createAiCircuitRaceState,
  createPursuitState,
  getAiCircuitPlayerSpeedCapKmh,
  PURSUIT_CATCH_TARGET_SEC,
  stepAiCircuitRace,
  stepPursuitState,
} from './aiRaceModes';
import { HYPERSONG_BGM_URL, MUSIC_TRACKS } from './audioManager';
import {
  getGroundHeight,
  getMapWindingRoadX,
  getRawTerrainHeight,
  getWindingRoadSlopeScale,
  isInCityDistrict,
  isWindingRoadClear,
  MAP_LIST,
  queryRoad,
} from './worldData';

const IDLE_INPUTS: ControlInputs = {
  left: false,
  right: false,
  accelerate: false,
  brake: false,
  reverse: false,
  handbrake: false,
  nitro: false,
  jump: false,
};

test('Simultaneous Reverse + Brake brings any moving vehicle to full stop within 1.0s', () => {
  for (const vehicleId of ['european_hypercar', 'experimental_x', 'sam_set'] as const) {
    const spec = VEHICLES[vehicleId];
    let state = createInitialVehicleState(0, 120, 0, 'horizon_valley');
    state.vx = 0;
    state.vz = vehicleId === 'sam_set' ? -25000 : -180;
    state.forwardSpeedMs = Math.abs(state.vz);
    state.speedMs = Math.abs(state.vz);
    state.speedKmh = state.speedMs * 3.6;

    const inputs: ControlInputs = { ...IDLE_INPUTS, reverse: true, brake: true };
    for (let i = 0; i < 20; i++) {
      state = stepVehiclePhysics(state, 0.05, {
        spec,
        inputs,
        weather: 'clear',
        adminEnabled: vehicleId === 'sam_set',
        steeringSensitivity: 10,
        drivingAssist: true,
        absEnabled: true,
      });
    }
    assert.equal(state.speedKmh, 0, `${vehicleId} did not reach 0 km/h within 1.0s`);
  }
});

test('Super Human is strictly Admin-exclusive and supports stackable 10,000 HP', () => {
  // Even with huge km driven and spoofed unlockedVehicles array, non-admin cannot unlock Super Human
  assert.equal(
    isVehicleUnlocked('super_human', 10_000_000, ['super_human'], true, false),
    false,
  );
  // Admin account without unlocking command still requires explicit command unlock
  assert.equal(isVehicleUnlocked('super_human', 0, [], true, true), false);
  // Admin account + command unlock works
  assert.equal(isVehicleUnlocked('super_human', 0, ['super_human'], false, true), true);

  const nonAdmin = createInitialAdminState(false, 'player@example.com');
  assert.equal(nonAdmin.unlocked, false);
  assert.equal(stackSuperHumanHp(nonAdmin, 5).superHumanHpStacks, 1);

  const admin = createInitialAdminState(true, 'owner@example.com');
  assert.equal(admin.unlocked, true);
  const stacked = stackSuperHumanHp(admin, 3);
  assert.equal(stacked.superHumanHpStacks, 4);
  assert.equal(
    getEffectiveHorsepower(10000, false, false, 'admin', stacked.superHumanHpStacks, 'super_human'),
    40000,
  );
});

test('Super Human progressive acceleration, jump physics, and slow-mo stride dilation > 50,000 km/h', () => {
  const spec = VEHICLES.super_human;
  let state = createInitialVehicleState(0, 120, 0, 'horizon_valley');

  // Slow start -> progressively faster
  const accelInputs: ControlInputs = { ...IDLE_INPUTS, accelerate: true };
  for (let i = 0; i < 10; i++) {
    state = stepVehiclePhysics(state, 0.05, {
      spec,
      inputs: accelInputs,
      weather: 'clear',
      adminEnabled: true,
      steeringSensitivity: 10,
      drivingAssist: true,
      absEnabled: true,
      superHumanHpStacks: 1,
    });
  }
  const earlySpeedKmh = state.speedKmh;
  assert.ok(earlySpeedKmh > 0 && earlySpeedKmh < 5000, `Expected slow-start ramp, got ${earlySpeedKmh}`);

  for (let i = 0; i < 120; i++) {
    state = stepVehiclePhysics(state, 0.05, {
      spec,
      inputs: accelInputs,
      weather: 'clear',
      adminEnabled: true,
      steeringSensitivity: 10,
      drivingAssist: true,
      absEnabled: true,
      superHumanHpStacks: 1,
    });
  }
  assert.ok(state.speedKmh > earlySpeedKmh * 4, 'Super Human must accelerate faster as speed builds');
  assert.ok(state.speedKmh <= 100_000.1, 'Super Human base cap is 100,000 km/h');

  // Jump test
  const preJumpY = state.y;
  state = stepVehiclePhysics(state, 0.05, {
    spec,
    inputs: { ...IDLE_INPUTS, accelerate: true, jump: true },
    weather: 'clear',
    adminEnabled: true,
    steeringSensitivity: 10,
    drivingAssist: true,
    absEnabled: true,
  });
  assert.ok(state.vy > 0 || state.y > preJumpY, 'Super Human jump should impart upward velocity');

  // Animation stride dilation curve: accelerates up to 50,000 km/h then slows down to ultra slow-mo at 100,000 km/h
  const walkRate = computeSuperHumanStrideRate(10);
  const sprintRate = computeSuperHumanStrideRate(400);
  const peakRate = computeSuperHumanStrideRate(50000);
  const dilatedRate = computeSuperHumanStrideRate(75000);
  const ultraSlowRate = computeSuperHumanStrideRate(100000);

  assert.ok(sprintRate > walkRate);
  assert.ok(peakRate > sprintRate);
  assert.ok(dilatedRate < peakRate);
  assert.ok(ultraSlowRate < dilatedRate);
  assert.ok(ultraSlowRate <= 0.2, `Expected ultra slow-mo at 100,000 km/h, got ${ultraSlowRate}`);
});

test('Sấm sét specs, speed limit, Super human model example, and Admin command parser', () => {
  const sam = VEHICLES.sam_set;
  assert.equal(sam.horsepower, 25000);
  assert.equal(sam.maxSpeedKmh, 360_000_000);
  assert.equal(
    getEffectiveMaxSpeedKmh(sam.maxSpeedKmh, false, 'admin', 'sam_set'),
    SAM_SET_MAX_SPEED_KMH,
  );

  const superHumanModel = SPEED_MODEL_LIBRARY.find((m) => m.id === 'super_human');
  assert.ok(superHumanModel);
  assert.equal(superHumanModel.name, 'Super human');
  assert.equal(superHumanModel.speedKmh, 100_000);

  assert.deepEqual(parseAdminCommand('/unlocksuperhuman'), { type: 'unlock_super_human' });
  assert.deepEqual(parseAdminCommand('/unlocksamset'), { type: 'unlock_sam_set' });
  assert.deepEqual(parseAdminCommand('/stackhp 4'), { type: 'stack_hp', stacks: 4 });
  assert.deepEqual(parseAdminCommand('/give 14d Player1'), {
    type: 'gift',
    vehicleId: 'hyperdriver_x14',
    targetQuery: 'Player1',
  });
  assert.deepEqual(parseAdminCommand('/give motohyper abc123'), {
    type: 'gift',
    vehicleId: 'motohyper',
    targetQuery: 'abc123',
  });
  assert.deepEqual(parseAdminCommand('/tp RemoteRacer'), {
    type: 'teleport_player',
    targetQuery: 'RemoteRacer',
  });
});

test('Mountain pass terrain height matches pass road surface cleanly without clipping pits', () => {
  let prevH = getGroundHeight(getMapWindingRoadX(0, 'mountain'), 0, 'mountain');
  for (let z = 0; z >= -2000; z -= 25) {
    const roadX = getMapWindingRoadX(z, 'mountain');
    const road = queryRoad(roadX, z, 'mountain');
    assert.equal(road.onRoad, true, `Centerline at z=${z} must stay on mountain trail`);
    const h = getGroundHeight(roadX, z, 'mountain');
    assert.ok(Number.isFinite(h));
    assert.ok(Math.abs(h - prevH) < 12, `Unexpected cliff jump at z=${z}: ${prevH} -> ${h}`);
    prevH = h;
  }
});

test('Exact NPC speed tier distribution (5% 500km/h, 2.5% 1000km/h, 0.1% 10000km/h)', () => {
  const N = 100_000;
  let c10k = 0;
  let c1k = 0;
  let c500 = 0;
  let cNorm = 0;
  for (let i = 0; i < N; i++) {
    const tier = pickTrafficSpeedTier((i + 0.5) / N).tier;
    if (tier === '10000') c10k++;
    else if (tier === '1000') c1k++;
    else if (tier === '500') c500++;
    else cNorm++;
  }
  assert.equal(c10k / N, 0.001);
  assert.equal(c1k / N, 0.025);
  assert.equal(c500 / N, 0.05);
  assert.equal(cNorm / N, 0.924);
});

test('Admin /summonNPCspeed & /time parser, 1.5km max zoom, 16+ shop upgrades & lockedHp physics', () => {
  assert.deepEqual(parseAdminCommand('/summonNPCspeed 5000'), {
    type: 'summon_npc_speed',
    speedKmh: 5000,
  });
  assert.deepEqual(parseAdminCommand('/time'), { type: 'toggle_time_ui' });

  // Max zoom out 1.5km (1500m) cap
  const zoomRadius = computeZoomCameraRadius(7.4, MAX_ORBIT_ZOOM);
  assert.ok(zoomRadius > 1400 && zoomRadius <= 1500.001, `Expected <=1500m max zoom, got ${zoomRadius}`);

  // At least 16 real performance upgrades in Shop
  const upgrades = SHOP_ITEMS.filter((i) => i.category === 'upgrade');
  assert.ok(upgrades.length >= 16, `Expected >=16 upgrades, got ${upgrades.length}`);
  const bonuses = computeShopUpgradeBonuses(upgrades.map((u) => u.id));
  assert.ok(bonuses.bonusSpeedKmh >= 4000);
  assert.ok(bonuses.bonusHp >= 25000);

  // Verify shop bonuses and lockedHp apply in stepVehiclePhysics
  const spec = VEHICLES.european_hypercar;
  let boostedState = createInitialVehicleState(0, 120, 0, 'horizon_valley');
  boostedState = stepVehiclePhysics(boostedState, 0.05, {
    spec,
    inputs: { ...IDLE_INPUTS, accelerate: true },
    weather: 'clear',
    adminEnabled: false,
    steeringSensitivity: 10,
    drivingAssist: true,
    absEnabled: true,
    shopSpeedBonusKmh: bonuses.bonusSpeedKmh,
    shopHpBonus: bonuses.bonusHp,
    lockedHp: 777_777,
  });
  assert.equal(boostedState.activeHorsepower, 777_777);
});

test('lockedMaxSpeedKmh respects vehicle max speed when non-admin and combines with lockedHp', () => {
  const spec = VEHICLES.european_hypercar; // 400 km/h natural max speed

  // 1) Clamp below natural cap
  let capped = createInitialVehicleState(0, 120, 0, 'horizon_valley');
  for (let i = 0; i < 80; i++) {
    capped = stepVehiclePhysics(capped, 0.05, {
      spec,
      inputs: { ...IDLE_INPUTS, accelerate: true, nitro: true },
      weather: 'clear',
      adminEnabled: false,
      steeringSensitivity: 10,
      drivingAssist: true,
      absEnabled: true,
      lockedMaxSpeedKmh: 200,
    });
  }
  assert.ok(capped.speedKmh <= 200.5, `Expected speed capped <= 200.5 km/h, got ${capped.speedKmh}`);
  assert.ok(capped.speedKmh >= 190, `Expected speed to reach near 200 km/h cap, got ${capped.speedKmh}`);

  // 2) Non-admin passing huge lockedMaxSpeedKmh cannot bypass the vehicle's own 400 km/h cap!
  let nonAdminBlocked = createInitialVehicleState(0, 120, 0, 'horizon_valley');
  for (let i = 0; i < 80; i++) {
    nonAdminBlocked = stepVehiclePhysics(nonAdminBlocked, 0.05, {
      spec,
      inputs: { ...IDLE_INPUTS, accelerate: true, nitro: true },
      weather: 'clear',
      adminEnabled: false,
      steeringSensitivity: 10,
      drivingAssist: true,
      absEnabled: true,
      lockedMaxSpeedKmh: 50_000,
      lockedHp: 2_000_000,
    });
  }
  assert.equal(nonAdminBlocked.activeHorsepower, 2_000_000);
  assert.ok(
    nonAdminBlocked.speedKmh <= spec.maxSpeedKmh + 0.5,
    `Non-admin LOCK SPEED must respect vehicle cap (${spec.maxSpeedKmh}), got ${nonAdminBlocked.speedKmh}`,
  );

  // 3) Admin Mode enabled allows up to Admin tier speed (100,000 km/h) and combines with lockedHp
  let adminCombined = createInitialVehicleState(0, 120, 0, 'horizon_valley');
  for (let i = 0; i < 40; i++) {
    adminCombined = stepVehiclePhysics(adminCombined, 0.05, {
      spec,
      inputs: { ...IDLE_INPUTS, accelerate: true },
      weather: 'clear',
      adminEnabled: true,
      adminSpeedTier: 'admin',
      steeringSensitivity: 10,
      drivingAssist: true,
      absEnabled: true,
      lockedMaxSpeedKmh: 50_000,
      lockedHp: 2_000_000,
    });
  }
  assert.equal(adminCombined.activeHorsepower, 2_000_000);
  assert.ok(adminCombined.speedKmh > 1000, `Expected admin combined boost > 1000 km/h, got ${adminCombined.speedKmh}`);
  assert.ok(adminCombined.speedKmh <= 50_000.5, `Expected admin combined cap <= 50,000.5 km/h, got ${adminCombined.speedKmh}`);
});

test('Glancing obstacle impact retains high momentum instead of 99% slowdown, and Horizon City extends to 999 km', () => {
  const spec = VEHICLES.european_hypercar;
  let state = createInitialVehicleState(0, 120, 0, 'horizon_valley');
  state.vx = 0;
  state.vz = -100; // 360 km/h heading North (-Z)
  state.forwardSpeedMs = 100;
  state.speedMs = 100;
  state.speedKmh = 360;

  // Place an obstacle slightly to the right (x=1.8, z=118) to trigger a glancing wall deflection
  state = stepVehiclePhysics(state, 0.016, {
    spec,
    inputs: { ...IDLE_INPUTS, accelerate: true },
    weather: 'clear',
    adminEnabled: false,
    steeringSensitivity: 10,
    drivingAssist: true,
    absEnabled: true,
    collisionEnabled: true,
    obstacles: [{ x: 1.85, z: 118.2, halfW: 0.7, halfD: 0.7 }],
  });
  assert.ok(
    state.speedKmh >= 250,
    `Expected glancing obstacle deflection to keep >= 250 km/h, got ${state.speedKmh.toFixed(1)} km/h`,
  );

  // Horizon City district extends up to ~999 km along -Z corridor
  assert.equal(isInCityDistrict(800, -500_000, 'horizon_valley'), true);
  assert.equal(isInCityDistrict(800, -999_000, 'horizon_valley'), true);
  assert.equal(isInCityDistrict(800, -1_005_000, 'horizon_valley'), false);
});

test('duel_100km mode requires Multiplayer and tracks straight 100km northward progress', () => {
  const duelMeta = GAME_MODES.find((m) => m.id === 'duel_100km');
  assert.ok(duelMeta);
  assert.equal(duelMeta.requiresMultiplayer, true);

  const tracker = createModeTracker('duel_100km', 0, 'horizon_valley');
  const state = createInitialVehicleState(4.5, 0, 0, 'horizon_valley');
  state.z = -50_000;
  const status = stepGameMode(tracker, state, 12.5, 'horizon_valley');
  assert.equal(status.mode, 'duel_100km');
  assert.equal(status.targetValue, 100_000);
  assert.equal(status.currentValue, 50_000);
  assert.equal(status.progressText, '50.00 / 100.00 km');
  assert.equal(status.checkpointZ, -100_000);
});

test('Helicopter Valkyrie H-1500 specs, 2500 Gold pricing, takeoff, hover, 1500 km/h flight, and zero-bounce landing', () => {
  const heliSpec = VEHICLES.helicopter;
  assert.equal(heliSpec.vehicleType, 'helicopter');
  assert.equal(heliSpec.maxSpeedKmh, 1500);
  assert.equal(heliSpec.priceGold, HELICOPTER_PRICE_GOLD);
  assert.equal(HELICOPTER_PRICE_GOLD, 2500);
  assert.equal(isVehicleUnlocked('helicopter', 0, [], false, false), false);
  assert.equal(isVehicleUnlocked('helicopter', 0, ['helicopter'], false, false), true);
  assert.equal(resolveVehicleIdFromToken('helicopter'), 'helicopter');
  assert.equal(resolveVehicleIdFromToken('tructhang'), 'helicopter');

  let state = createInitialVehicleState(0, 120, 0, 'horizon_valley');
  let runtime = createInitialHelicopterRuntime();
  runtime.engineRunning = true;
  runtime.autoTakeoff = true;

  const neutralInputs = {
    moveX: 0,
    moveY: 0,
    yawInput: 0,
    ascend: false,
    descend: false,
    boost: false,
  };

  // Spool up & auto takeoff (~5 seconds)
  for (let i = 0; i < 125; i++) {
    const stepped = stepHelicopterPhysics(state, runtime, 0.04, {
      spec: heliSpec,
      inputs: neutralInputs,
      weather: 'clear',
      adminEnabled: false,
      mapId: 'horizon_valley',
      steeringSensitivity: 10,
    });
    state = stepped.state;
    runtime = stepped.runtime;
  }

  assert.ok(runtime.rpmPct >= 90, `Expected rotor RPM >= 90%, got ${runtime.rpmPct}`);
  assert.ok(
    (state.helicopter?.altitudeAglM ?? 0) >= 9,
    `Expected helicopter climb >= 9m AGL after takeoff, got ${state.helicopter?.altitudeAglM}`,
  );
  assert.equal(state.grounded, false);

  // Hover stability test (neutral stick for 2s stays airborne and level)
  const altBeforeHover = state.helicopter?.altitudeAglM ?? 0;
  for (let i = 0; i < 50; i++) {
    const stepped = stepHelicopterPhysics(state, runtime, 0.04, {
      spec: heliSpec,
      inputs: neutralInputs,
      weather: 'clear',
      adminEnabled: false,
      mapId: 'horizon_valley',
      steeringSensitivity: 10,
    });
    state = stepped.state;
    runtime = stepped.runtime;
  }
  const altAfterHover = state.helicopter?.altitudeAglM ?? 0;
  assert.ok(
    Math.abs(altAfterHover - altBeforeHover) < 1.5,
    `Hover should hold altitude cleanly: ${altBeforeHover.toFixed(2)} -> ${altAfterHover.toFixed(2)}`,
  );

  // Forward flight up to 1,500 km/h cap
  for (let i = 0; i < 200; i++) {
    const stepped = stepHelicopterPhysics(state, runtime, 0.04, {
      spec: heliSpec,
      inputs: { ...neutralInputs, moveY: 1, boost: true },
      weather: 'clear',
      adminEnabled: false,
      mapId: 'horizon_valley',
      steeringSensitivity: 10,
    });
    state = stepped.state;
    runtime = stepped.runtime;
  }
  assert.ok(state.speedKmh > 900, `Expected high-speed cruise > 900 km/h, got ${state.speedKmh}`);
  assert.ok(state.speedKmh <= 1500.5, `Expected helicopter cap <= 1500.5 km/h, got ${state.speedKmh}`);

  // Smooth auto-landing with zero bouncing
  runtime.autoLand = true;
  for (let i = 0; i < 250; i++) {
    const stepped = stepHelicopterPhysics(state, runtime, 0.04, {
      spec: heliSpec,
      inputs: neutralInputs,
      weather: 'clear',
      adminEnabled: false,
      mapId: 'horizon_valley',
      steeringSensitivity: 10,
    });
    state = stepped.state;
    runtime = stepped.runtime;
  }
  const groundY = getGroundHeight(state.x, state.z, 'horizon_valley');
  assert.equal(state.grounded, true, 'Helicopter must reach grounded state after autoLand');
  assert.ok(Math.abs(state.y - groundY) < 0.05, 'Helicopter skids must sit flush on ground');
  assert.equal(state.vy, 0, 'Helicopter landing must settle with zero vertical bounce');
});

test('Time scaling affects player distance symmetrically at 0x, 0.25x, 1x, and 2x', () => {
  const spec = VEHICLES.european_hypercar;
  const runCarForSeconds = (timeScale: number) => {
    let state = createInitialVehicleState(0, 120, 0, 'horizon_valley');
    state.vz = -40;
    state.vx = 0;
    state.forwardSpeedMs = 40;
    state.speedMs = 40;
    state.speedKmh = 144;
    const baseDt = 0.016 * timeScale;
    const subSteps = Math.max(1, Math.ceil(baseDt / 0.04));
    const subDt = baseDt / subSteps;
    for (let frame = 0; frame < 30; frame++) {
      if (baseDt <= 0.0001) continue;
      for (let s = 0; s < subSteps; s++) {
        state = stepVehiclePhysics(state, subDt, {
          spec,
          inputs: { ...IDLE_INPUTS, accelerate: true },
          weather: 'clear',
          adminEnabled: false,
          steeringSensitivity: 10,
          drivingAssist: true,
          absEnabled: true,
        });
      }
    }
    return state.distanceMeters;
  };

  const d0 = runCarForSeconds(0);
  const dQuarter = runCarForSeconds(0.25);
  const dOne = runCarForSeconds(1);
  const dTwo = runCarForSeconds(2);

  assert.equal(d0, 0);
  assert.ok(dQuarter > 0 && dQuarter < dOne * 0.4, `0.25x dist (${dQuarter}) should be ~1/4 of 1x (${dOne})`);
  assert.ok(dTwo > dOne * 1.75, `2x dist (${dTwo}) should be ~2x of 1x (${dOne})`);
});

test('NASA X-43 specs, 5000 Gold pricing, takeoff/landing, and exact 12,000 km/h cap unaffected by shop bonuses', () => {
  const x43 = VEHICLES.nasa_x43;
  assert.equal(x43.name, 'NASA X-43');
  assert.equal(x43.vehicleType, 'aircraft');
  assert.equal(x43.maxSpeedKmh, 12000);
  assert.equal(NASA_X43_MAX_SPEED_KMH, 12000);
  assert.equal(x43.priceGold, NASA_X43_PRICE_GOLD);
  assert.equal(NASA_X43_PRICE_GOLD, 5000);
  assert.equal(isVehicleUnlocked('nasa_x43', 100_000, [], false, false), false);
  assert.equal(isVehicleUnlocked('nasa_x43', 0, ['nasa_x43'], false, false), true);
  assert.equal(resolveVehicleIdFromToken('nasax43'), 'nasa_x43');
  assert.equal(resolveVehicleIdFromToken('x43'), 'nasa_x43');

  let state = createInitialVehicleState(0, 120, 0, 'horizon_valley');
  let runtime = createInitialAircraftRuntime();
  runtime.engineRunning = true;
  runtime.autoTakeoff = true;

  const neutralInputs = {
    moveX: 0,
    moveY: 0,
    yawInput: 0,
    throttleUp: false,
    throttleDown: false,
    ascend: false,
    descend: false,
    boost: false,
  };

  for (let i = 0; i < 120; i++) {
    const stepped = stepAircraftPhysics(state, runtime, 0.04, {
      spec: x43,
      inputs: neutralInputs,
      weather: 'clear',
      adminEnabled: false,
      mapId: 'horizon_valley',
      steeringSensitivity: 10,
      shopSpeedBonusKmh: 5000,
    });
    state = stepped.state;
    runtime = stepped.runtime;
  }
  assert.ok((state.aircraft?.altitudeAglM ?? 0) >= 12, 'X-43 should lift off cleanly during autoTakeoff');
  assert.equal(state.grounded, false);

  // Full scramjet boost with shopSpeedBonusKmh must stay strictly capped at <= 12,000 km/h
  for (let i = 0; i < 320; i++) {
    const stepped = stepAircraftPhysics(state, runtime, 0.04, {
      spec: x43,
      inputs: { ...neutralInputs, throttleUp: true, boost: true },
      weather: 'clear',
      adminEnabled: false,
      mapId: 'horizon_valley',
      steeringSensitivity: 10,
      shopSpeedBonusKmh: 5000,
    });
    state = stepped.state;
    runtime = stepped.runtime;
  }
  assert.ok(state.speedKmh > 11_000, `Expected hypersonic speed near 12,000 km/h, got ${state.speedKmh}`);
  assert.ok(
    state.speedKmh <= 12000.01,
    `Expected NASA X-43 strict 12,000 km/h cap ignoring shop bonus, got ${state.speedKmh}`,
  );

  // Smooth auto-landing
  runtime.autoLand = true;
  for (let i = 0; i < 320; i++) {
    const stepped = stepAircraftPhysics(state, runtime, 0.04, {
      spec: x43,
      inputs: neutralInputs,
      weather: 'clear',
      adminEnabled: false,
      mapId: 'horizon_valley',
      steeringSensitivity: 10,
    });
    state = stepped.state;
    runtime = stepped.runtime;
  }
  assert.equal(state.grounded, true, 'NASA X-43 should touch down cleanly on autoLand');
  assert.equal(state.vy, 0, 'NASA X-43 landing must settle with zero bounce');
});

test('Distance achievements cover all 6 tiers (Newbie -> Thần Thánh) and detect unlocks', () => {
  assert.equal(DISTANCE_ACHIEVEMENTS.length, 6);
  assert.deepEqual(
    DISTANCE_ACHIEVEMENTS.map((t) => [t.name, t.minKm, t.maxKm]),
    [
      ['Newbie', 1, 10],
      ['Kỳ cựu', 100, 500],
      ['Chiến binh', 500, 5000],
      ['Đại chiến binh', 5000, 10000],
      ['Siêu việt', 10000, 25000],
      ['Thần Thánh', 25000, 100000],
    ],
  );

  assert.equal(getAchievementState(0.5).activeTier, null);
  assert.equal(getAchievementState(5).activeTier?.name, 'Newbie');
  assert.equal(getAchievementState(120).activeTier?.name, 'Kỳ cựu');
  assert.equal(getAchievementState(1500).activeTier?.name, 'Chiến binh');
  assert.equal(getAchievementState(7500).activeTier?.name, 'Đại chiến binh');
  assert.equal(getAchievementState(15000).activeTier?.name, 'Siêu việt');
  assert.equal(getAchievementState(40000).activeTier?.name, 'Thần Thánh');

  assert.equal(detectNewlyUnlockedAchievement(0.9, 1.2)?.name, 'Newbie');
  assert.equal(detectNewlyUnlockedAchievement(24999, 25001)?.name, 'Thần Thánh');
  assert.equal(detectNewlyUnlockedAchievement(50, 80), null);

  // /givegold parsing in both parameter orders
  assert.deepEqual(parseAdminCommand('/givegold 5000 Player1'), {
    type: 'gift',
    goldAmount: 5000,
    targetQuery: 'Player1',
  });
  assert.deepEqual(parseAdminCommand('/givegold Player1 5000'), {
    type: 'gift',
    goldAmount: 5000,
    targetQuery: 'Player1',
  });
});

test('All 9 maps (including serpent_canyon & neon_pass) keep centerline drivable with smooth ground height', () => {
  assert.equal(MAP_LIST.length, 9);
  for (const mapMeta of MAP_LIST) {
    for (let z = 0; z >= -1500; z -= 150) {
      const rx = getMapWindingRoadX(z, mapMeta.id);
      const road = queryRoad(rx, z, mapMeta.id);
      assert.equal(road.onRoad, true, `${mapMeta.id} at z=${z} must be on road`);
      const h = getGroundHeight(rx, z, mapMeta.id);
      assert.ok(Number.isFinite(h), `${mapMeta.id} ground height must be finite at z=${z}`);
    }
  }
});

test('Solo 5 AI Circuit Race: 5 smart bots <= 500 km/h, 5 laps (6,000m), and non-admin 500 km/h cap vs Admin unlimited', () => {
  const race = createAiCircuitRaceState('serpent_canyon');
  assert.equal(race.bots.length, AI_CIRCUIT_BOT_COUNT);
  assert.equal(AI_CIRCUIT_BOT_COUNT, 5);
  assert.equal(AI_CIRCUIT_TOTAL_LAPS, 5);
  assert.equal(getAiCircuitPlayerSpeedCapKmh(false), 500);
  assert.equal(getAiCircuitPlayerSpeedCapKmh(true), null);

  for (let i = 0; i < 80; i++) {
    stepAiCircuitRace(race, 0, -i * 6, 320, 'Tester', 0.05);
  }
  for (const bot of race.bots) {
    assert.ok(bot.speedKmh > 60, `Bot ${bot.name} should accelerate cleanly`);
    assert.ok(bot.speedKmh <= AI_RACE_MAX_SPEED_KMH + 0.5, `Bot ${bot.name} exceeded 500 km/h`);
  }

  // Player finishes 5 laps (6,000m)
  stepAiCircuitRace(race, getMapWindingRoadX(-AI_CIRCUIT_TARGET_METERS, 'serpent_canyon'), -AI_CIRCUIT_TARGET_METERS, 480, 'WinnerPlayer', 0.05);
  assert.equal(race.playerLap, 5);
  assert.equal(race.playerFinished, true);
  assert.equal(race.winnerName, 'WinnerPlayer');

  const standings = buildAiRaceStandings(race, 'WinnerPlayer', 480);
  assert.equal(standings.rows.length, 6);
  assert.equal(standings.playerPos, 1);

  // Verify 500 km/h modeMaxSpeedKmh cap on hypercar, helicopter, and NASA X-43 for non-admin vs unlimited for admin
  const hyper = VEHICLES.experimental_x;
  let cappedCar = createInitialVehicleState(0, 0, 0, 'serpent_canyon');
  let adminCar = createInitialVehicleState(0, 0, 0, 'serpent_canyon');
  for (let i = 0; i < 160; i++) {
    cappedCar = stepVehiclePhysics(cappedCar, 0.05, {
      spec: hyper,
      inputs: { ...IDLE_INPUTS, accelerate: true, nitro: true },
      weather: 'clear',
      adminEnabled: false,
      mapId: 'serpent_canyon',
      steeringSensitivity: 10,
      drivingAssist: true,
      absEnabled: true,
      modeMaxSpeedKmh: 500,
    });
    adminCar = stepVehiclePhysics(adminCar, 0.05, {
      spec: hyper,
      inputs: { ...IDLE_INPUTS, accelerate: true, nitro: true },
      weather: 'clear',
      adminEnabled: true,
      adminSpeedTier: 'admin',
      mapId: 'serpent_canyon',
      steeringSensitivity: 10,
      drivingAssist: true,
      absEnabled: true,
      modeMaxSpeedKmh: 500,
    });
  }
  assert.ok(cappedCar.speedKmh <= 500.5, `Non-admin mode speed cap failed: ${cappedCar.speedKmh}`);
  assert.ok(adminCar.speedKmh > 1500, `Admin should bypass 500 km/h mode limit, got ${adminCar.speedKmh}`);
});

test('Pursuit Chase mode: 3.0s proximity capture and 90s escape resolution, plus Hypersong track check', () => {
  // Chaser catches Runner when staying within 16m for 3.0s
  const chaseWin = createPursuitState('neon_pass', () => 0.1);
  assert.equal(chaseWin.playerRole, 'chaser');
  for (let i = 0; i < 70; i++) {
    stepPursuitState(chaseWin, chaseWin.aiOpponent.x, chaseWin.aiOpponent.z, 60, 0.05);
  }
  assert.equal(chaseWin.finished, true);
  assert.equal(chaseWin.playerWon, true);
  assert.ok(chaseWin.catchHoldSec >= PURSUIT_CATCH_TARGET_SEC);

  // Runner survives 90s when staying far away
  const runnerWin = createPursuitState('neon_pass', () => 0.9);
  assert.equal(runnerWin.playerRole, 'runner');
  runnerWin.timeRemainingSec = 0.04;
  stepPursuitState(runnerWin, runnerWin.aiOpponent.x + 500, runnerWin.aiOpponent.z - 500, 100, 0.05);
  assert.equal(runnerWin.finished, true);
  assert.equal(runnerWin.playerWon, true);

  // Hypersong audio registration
  const hypersong = MUSIC_TRACKS.find((t) => t.id === 'hypersong');
  assert.ok(hypersong);
  assert.equal(hypersong.name, 'Hypersong');
  assert.equal(hypersong.url, HYPERSONG_BGM_URL);
});

test('Serpent Canyon and Neon Pass keep 40m terrain below road deck and block mesas/rocks from overlapping road', () => {
  for (const mapId of ['serpent_canyon', 'neon_pass'] as const) {
    for (let z = 160; z >= -2400; z -= 40) {
      const rx = getMapWindingRoadX(z, mapId);
      const slope = getWindingRoadSlopeScale(z, mapId);
      const roadY = getGroundHeight(rx, z, mapId);
      // Verify 40m-snapped terrain vertices flanking the road deck stay flush at roadY (never poking above deck)
      const snapXMin = Math.floor((rx - 14 * slope) / 40) * 40;
      const snapXMax = Math.ceil((rx + 14 * slope) / 40) * 40;
      for (let gx = snapXMin; gx <= snapXMax; gx += 40) {
        const terrY = getRawTerrainHeight(gx, z, mapId);
        assert.ok(
          terrY <= roadY + 0.08,
          `${mapId} terrain vertex (${gx}, ${z}) poked above road (${terrY} > ${roadY})`,
        );
      }

      // A wide mesa (radius 48m) placed 35m from centerline must be rejected; at +95m*slope it clears
      assert.equal(
        isWindingRoadClear(rx + 35, z, 48, mapId),
        false,
        `${mapId} should reject wide mesa overlapping road at z=${z}`,
      );
      assert.equal(
        isWindingRoadClear(rx + (15.5 + 48 + 80) * slope, z, 48, mapId),
        true,
        `${mapId} should allow canyon mesa placed cleanly outside road corridor at z=${z}`,
      );
    }
  }
});

test('Supreme Admin commands parse cleanly and physics matches true wall-clock km/h displacement', () => {
  assert.deepEqual(parseAdminCommand('/supreme'), { type: 'supreme_mode' });
  assert.deepEqual(parseAdminCommand('/god'), { type: 'toggle_god_mode' });
  assert.deepEqual(parseAdminCommand('/cleartraffic'), { type: 'clear_traffic' });
  assert.deepEqual(parseAdminCommand('/gravity 0.25'), { type: 'set_gravity', factor: 0.25 });
  assert.deepEqual(parseAdminCommand('/gravity reset'), { type: 'set_gravity', factor: null });
  assert.deepEqual(parseAdminCommand('/weather storm'), { type: 'set_weather_override', preset: 'storm' });
  assert.deepEqual(parseAdminCommand('/boost 50000'), { type: 'boost_speed', speedKmh: 50000 });
  assert.deepEqual(parseAdminCommand('/coords 120 -4500'), { type: 'teleport_coords', x: 120, z: -4500 });
  assert.deepEqual(parseAdminCommand('/announce Hello Racers!'), {
    type: 'announce',
    message: 'Hello Racers!',
  });

  // Verify true wall-clock displacement at ~0.08s frame step (~12.5 FPS) does not slow down relative to km/h
  let st = createInitialVehicleState(0, 120, 0, 'horizon_valley');
  const speedMs = 100 / 3.6; // 100 km/h
  st.vz = -speedMs;
  st.forwardSpeedMs = speedMs;
  st.speedMs = speedMs;
  st.speedKmh = 100;
  const startZ = st.z;
  for (let i = 0; i < 10; i++) {
    st = stepVehiclePhysics(st, 0.08, {
      spec: VEHICLES.european_hypercar,
      inputs: {
        left: false,
        right: false,
        accelerate: false,
        brake: false,
        reverse: false,
        handbrake: false,
        nitro: false,
      },
      weather: 'clear',
      adminEnabled: false,
      cruiseTargetKmh: 100,
      steeringSensitivity: 10,
      drivingAssist: true,
      absEnabled: true,
      mapId: 'horizon_valley',
    });
  }
  // 10 * 0.08s = 0.8 real seconds at 100 km/h (27.78 m/s) -> ~22.2m
  const movedMeters = startZ - st.z;
  assert.ok(movedMeters > 19.5 && movedMeters < 24.5, `Expected ~22.2m at 100 km/h over 0.8s, got ${movedMeters.toFixed(2)}m`);

  // Verify gravity override works on airborne vehicle
  let airLow = createInitialVehicleState(0, 120, 0, 'horizon_valley');
  airLow.grounded = false;
  airLow.y = 40;
  airLow.vy = 0;
  let airHigh = { ...airLow };
  airLow = stepVehiclePhysics(airLow, 0.05, {
    spec: VEHICLES.european_hypercar,
    inputs: { left: false, right: false, accelerate: false, brake: false, reverse: false, handbrake: false, nitro: false },
    weather: 'clear',
    adminEnabled: true,
    gravityScale: 0.2,
    steeringSensitivity: 10,
    drivingAssist: true,
    absEnabled: true,
  });
  airHigh = stepVehiclePhysics(airHigh, 0.05, {
    spec: VEHICLES.european_hypercar,
    inputs: { left: false, right: false, accelerate: false, brake: false, reverse: false, handbrake: false, nitro: false },
    weather: 'clear',
    adminEnabled: true,
    gravityScale: 2.0,
    steeringSensitivity: 10,
    drivingAssist: true,
    absEnabled: true,
  });
  assert.ok(airLow.y > airHigh.y, 'Lower gravityScale should fall noticeably slower');
});

test('Reverse steering matches real car dynamics (reverse+left turns nose right, reverse+right turns nose left)', () => {
  const spec = VEHICLES.european_hypercar;
  let revLeft = createInitialVehicleState(0, 120, 0, 'horizon_valley');
  let revRight = createInitialVehicleState(0, 120, 0, 'horizon_valley');
  let fwdLeft = createInitialVehicleState(0, 120, 0, 'horizon_valley');

  for (let i = 0; i < 20; i++) {
    revLeft = stepVehiclePhysics(revLeft, 0.05, {
      spec,
      inputs: { ...IDLE_INPUTS, reverse: true, left: true },
      weather: 'clear',
      adminEnabled: false,
      steeringSensitivity: 10,
      drivingAssist: true,
      absEnabled: true,
    });
    revRight = stepVehiclePhysics(revRight, 0.05, {
      spec,
      inputs: { ...IDLE_INPUTS, reverse: true, right: true },
      weather: 'clear',
      adminEnabled: false,
      steeringSensitivity: 10,
      drivingAssist: true,
      absEnabled: true,
    });
    fwdLeft = stepVehiclePhysics(fwdLeft, 0.05, {
      spec,
      inputs: { ...IDLE_INPUTS, accelerate: true, left: true },
      weather: 'clear',
      adminEnabled: false,
      steeringSensitivity: 10,
      drivingAssist: true,
      absEnabled: true,
    });
  }

  // In Three.js (heading 0 = -Z): forward+left -> positive yaw (+heading)
  assert.ok(fwdLeft.heading > 0.05, `Expected forward+left heading > 0, got ${fwdLeft.heading}`);
  // Reverse+left -> rear swings left so nose points RIGHT -> negative yaw (-heading)
  assert.ok(revLeft.heading < -0.05, `Expected reverse+left heading < 0 (nose right), got ${revLeft.heading}`);
  // Reverse+right -> rear swings right so nose points LEFT -> positive yaw (+heading)
  assert.ok(revRight.heading > 0.05, `Expected reverse+right heading > 0 (nose left), got ${revRight.heading}`);
});

