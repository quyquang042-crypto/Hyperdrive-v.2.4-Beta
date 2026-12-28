import assert from 'node:assert/strict';
import test from 'node:test';
import {
  hasAdminPermission,
  THE_FLASH_MAX_SPEED_KMH,
  THE_FLASH_MAX_SPEED_KMS,
} from './adminSystem';
import { BEYOND_LIMITS_BGM_URL, HYPERSONG_BGM_URL, MUSIC_TRACKS } from './audioManager';
import { resolveFlashAnimState } from './flashBuilder';
import { createModeTracker, stepGameMode } from './gameModeManager';
import {
  activateLightSpeed,
  createInitialLightSpeedRuntime,
  setLightSpeedConstantTarget,
  setLightSpeedMode,
  stepLightSpeedRuntime,
} from './lightSpeedSystem';
import { createInitialVehicleState, stepVehiclePhysics } from './physics';
import { DEFAULT_SETTINGS } from './saveSystem';
import { parseAdminCommand, SHOP_ITEMS } from './shopData';
import {
  createSonicBoomState,
  createSonicMilestoneState,
  evaluateSonicBoom,
  evaluateSonicMilestones,
  SONIC_BOOM_MP3_URL,
  SONIC_MILESTONES_KMH,
} from './sonicBoomSystem';
import { isVehicleUnlocked, VEHICLES } from './vehiclesData';

test('Sonic Boom hysteresis fires once at 1235 km/h and re-arms below 1175 km/h', () => {
  assert.equal(
    SONIC_BOOM_MP3_URL,
    '/assets/aistudio/universfield-epic-cinematic-explosion-454857_29004b4e.mp3',
  );
  let state = createSonicBoomState(1235, 60);
  let res = evaluateSonicBoom(state, 1200, true, 1000);
  assert.equal(res.triggered, false);
  state = res.state;

  res = evaluateSonicBoom(state, 1235, true, 2000);
  assert.equal(res.triggered, true);
  assert.equal(res.state.totalBooms, 1);
  state = res.state;

  // Hovering above re-arm floor (1175) must not re-trigger
  res = evaluateSonicBoom(state, 1180, true, 3000);
  assert.equal(res.triggered, false);
  state = res.state;

  res = evaluateSonicBoom(state, 1300, true, 4000);
  assert.equal(res.triggered, false);
  state = res.state;

  // Dropping below 1175 re-arms
  res = evaluateSonicBoom(state, 1150, true, 5000);
  assert.equal(res.triggered, false);
  assert.equal(res.state.armed, true);
  state = res.state;

  res = evaluateSonicBoom(state, 1240, true, 6000);
  assert.equal(res.triggered, true);
  assert.equal(res.state.totalBooms, 2);
});

test('THE FLASH is strictly admin-exclusive and reaches 100,000 km/s', () => {
  assert.equal(THE_FLASH_MAX_SPEED_KMS, 100_000);
  assert.equal(THE_FLASH_MAX_SPEED_KMH, 360_000_000);
  assert.equal(isVehicleUnlocked('the_flash', 999999, ['the_flash'], true, false), false);
  assert.equal(isVehicleUnlocked('the_flash', 0, ['the_flash'], false, true), true);
  assert.equal(VEHICLES.the_flash.isAdminExclusive, true);
});

test('THE FLASH animation state machine covers all 11 states', () => {
  const base = {
    speedKmh: 0,
    steerAngle: 0,
    throttle: 0,
    brakeAmount: 0,
    grounded: true,
    verticalSpeed: 0,
    speedForceActive: false,
    isDrifting: false,
  };
  assert.equal(resolveFlashAnimState(base), 'idle');
  assert.equal(resolveFlashAnimState({ ...base, speedKmh: 5 }), 'walk');
  assert.equal(resolveFlashAnimState({ ...base, speedKmh: 50 }), 'run');
  assert.equal(resolveFlashAnimState({ ...base, speedKmh: 500 }), 'sprint');
  assert.equal(resolveFlashAnimState({ ...base, speedKmh: 2_000_000 }), 'max_speed');
  assert.equal(resolveFlashAnimState({ ...base, speedKmh: 100, steerAngle: 0.2 }), 'turn');
  assert.equal(resolveFlashAnimState({ ...base, speedKmh: 100, steerAngle: 0.45 }), 'sharp_turn');
  assert.equal(resolveFlashAnimState({ ...base, speedKmh: 100, brakeAmount: 0.8 }), 'brake');
  assert.equal(resolveFlashAnimState({ ...base, grounded: false, verticalSpeed: 3 }), 'jump');
  assert.equal(resolveFlashAnimState({ ...base, grounded: false, verticalSpeed: -4 }), 'land');
  assert.equal(resolveFlashAnimState({ ...base, speedForceActive: true }), 'speed_force');
});

test('AdminS < AdminSS < AdminSSS permission hierarchy works', () => {
  assert.equal(hasAdminPermission('AdminS', 'AdminS'), true);
  assert.equal(hasAdminPermission('AdminS', 'AdminSS'), false);
  assert.equal(hasAdminPermission('AdminSS', 'AdminS'), true);
  assert.equal(hasAdminPermission('AdminSS', 'AdminSSS'), false);
  assert.equal(hasAdminPermission('AdminSSS', 'AdminSSS'), true);
  assert.equal(hasAdminPermission('AdminSSS', 'AdminSS'), true);
});

test('Default music is Hypersong and Beyond Limits MP3 is selectable', () => {
  assert.equal(DEFAULT_SETTINGS.audio.musicStyle, 'hypersong');
  assert.equal(BEYOND_LIMITS_BGM_URL, '/assets/aistudio/Beyond_Limits_0cd5988d.mp3');
  assert.equal(HYPERSONG_BGM_URL, '/assets/aistudio/T_c____C_c_H_n_08363e27.m4a');
  const beyondTrack = MUSIC_TRACKS.find((t) => t.id === 'beyond_limits');
  assert.ok(beyondTrack);
  assert.equal(beyondTrack.url, BEYOND_LIMITS_BGM_URL);
});

test('Light Speed supports Momentum and Constant Speed modes', () => {
  let rt = createInitialLightSpeedRuntime(true);
  rt = setLightSpeedMode(rt, 'constant');
  rt = setLightSpeedConstantTarget(rt, 150_000);
  rt = activateLightSpeed(rt);
  for (let i = 0; i < 60; i++) {
    rt = stepLightSpeedRuntime(rt, 0.1, true, false);
  }
  assert.equal(rt.mode, 'constant');
  assert.ok(rt.currentSpeedKms > 100_000);

  let mom = createInitialLightSpeedRuntime(true);
  mom = setLightSpeedMode(mom, 'momentum');
  mom = activateLightSpeed(mom);
  mom = stepLightSpeedRuntime(mom, 0.1, true, false);
  assert.equal(mom.mode, 'momentum');
});

test('HYPERLINE RUSH clears checkpoints and PULSE SURVIVAL checks wave threshold', () => {
  const hr = createModeTracker('hyperline_rush', 0, 'horizon_valley');
  const v = createInitialVehicleState(0, -1200, 0);
  const status1 = stepGameMode(hr, v, 0.1, 'horizon_valley');
  assert.equal(status1.currentValue, 1);
  assert.equal(hr.timeBudgetSec, 40);

  const ps = createModeTracker('pulse_survival', 0, 'horizon_valley');
  const slow = createInitialVehicleState(0, 0, 0);
  slow.speedKmh = 50;
  const psFail = stepGameMode(ps, slow, 16, 'horizon_valley');
  assert.equal(psFail.failed, true);

  const psWin = createModeTracker('pulse_survival', 0, 'horizon_valley');
  const fast = createInitialVehicleState(0, 0, 0);
  fast.speedKmh = 300;
  const psPass = stepGameMode(psWin, fast, 16, 'horizon_valley');
  assert.equal(psPass.failed, false);
  assert.equal(psWin.pulseWaveCount, 1);
});

test('Drift anti-stationary-farming guard prevents scoring at 0 km/h', () => {
  let state = createInitialVehicleState(0, 0, 0);
  for (let i = 0; i < 20; i++) {
    state = stepVehiclePhysics(state, 0.05, {
      spec: VEHICLES.european_hypercar,
      inputs: {
        accelerate: false,
        brake: false,
        reverse: false,
        left: true,
        right: false,
        handbrake: false,
        drift: true,
        nitro: false,
      },
      weather: 'clear',
      adminEnabled: false,
      steeringSensitivity: 1,
      drivingAssist: true,
      absEnabled: true,
      mapId: 'horizon_valley',
    });
  }
  assert.equal(state.isDrifting, false);
  assert.equal(state.driftScore, 0);
});

test('Shop includes new v2.4.0 showcase items and excludes THE FLASH / Super Human', () => {
  const names = SHOP_ITEMS.map((i) => i.name.toUpperCase());
  assert.ok(names.some((n) => n.includes('GOLDEN THUNDER')));
  assert.ok(names.some((n) => n.includes('PLASMA CORE')));
  assert.ok(names.some((n) => n.includes('VOID RUNNER')));
  assert.ok(names.some((n) => n.includes('INFERNO BOOST')));
  assert.ok(!names.some((n) => n.includes('THE FLASH')));
  assert.ok(!names.some((n) => n.includes('SUPER HUMAN')));
});

test('Admin Command Center 2.0 parses all v2.4.0 Beta slash commands', () => {
  assert.equal(parseAdminCommand('/unlockflash').type, 'unlock_flash');
  assert.equal(parseAdminCommand('/flashspeed').type, 'flash_speed');
  assert.deepEqual(parseAdminCommand('/adminSSS on'), {
    type: 'set_admin_tier',
    tier: 'AdminSSS',
    enabled: true,
  });
  assert.deepEqual(parseAdminCommand('/setgold 50000'), { type: 'set_gold', amount: 50000 });
  assert.equal(parseAdminCommand('/resetworld').type, 'reset_world');
  assert.equal(parseAdminCommand('/setspawn').type, 'set_spawn');
  assert.equal(parseAdminCommand('/status').type, 'show_status');
  assert.equal(parseAdminCommand('/help').type, 'show_help');
  assert.equal(parseAdminCommand('/history').type, 'show_history');
  assert.deepEqual(parseAdminCommand('/lightspeed on'), {
    type: 'toggle_lightspeed',
    enabled: true,
  });
  assert.deepEqual(parseAdminCommand('/superhuman off'), {
    type: 'set_superhuman',
    enabled: false,
  });
});

test('Sonic Boom multi-milestone system fires across all 8 tiers with approaching barrier', () => {
  assert.deepEqual(
    [...SONIC_MILESTONES_KMH],
    [1235, 10000, 20000, 30000, 60000, 80000, 90000, 100000],
  );
  let state = createSonicMilestoneState();
  // Approaching Mach 1 (1,235 km/h) must NOT show the distant approaching smoke barrier wall
  let res = evaluateSonicMilestones(state, 1050, true, 50);
  assert.equal(res.triggered, false);
  assert.equal(res.approachingMilestoneKmh, null);
  assert.equal(res.approachProgress, 0);

  // Crossing 1,235 km/h still fires Sonic Boom
  res = evaluateSonicMilestones(state, 1235, true, 100);
  assert.equal(res.triggered, true);
  assert.equal(res.milestoneKmh, 1235);
  assert.equal(res.tier, 1);
  state = res.state;

  res = evaluateSonicMilestones(state, 9000, true, 200);
  assert.equal(res.triggered, false);
  assert.equal(res.approachingMilestoneKmh, 10000);
  assert.ok(res.approachProgress > 0.4 && res.approachProgress < 1);
  state = res.state;

  for (const [idx, kmh] of [10000, 20000, 30000, 60000, 80000, 90000, 100000].entries()) {
    res = evaluateSonicMilestones(state, kmh, true, 300 + idx * 100);
    assert.equal(res.triggered, true);
    assert.equal(res.milestoneKmh, kmh);
    assert.equal(res.tier, idx + 2);
    state = res.state;
  }
  assert.equal(state.totalBooms, 8);
});

test('SSC Thrust has 2,000 HP, 12,350 km/h cap, and stays flat (zero pitch) on gas and brake', () => {
  const spec = VEHICLES.ssc_thrust;
  assert.equal(spec.horsepower, 2000);
  assert.equal(spec.maxSpeedKmh, 12350);

  let state = createInitialVehicleState(0, 0, 0);
  for (let i = 0; i < 40; i++) {
    state = stepVehiclePhysics(state, 0.05, {
      spec,
      inputs: {
        accelerate: true,
        brake: false,
        reverse: false,
        left: false,
        right: false,
        handbrake: false,
        drift: false,
        nitro: false,
      },
      weather: 'clear',
      adminEnabled: false,
      steeringSensitivity: 1,
      drivingAssist: true,
      absEnabled: true,
      mapId: 'horizon_valley',
    });
    assert.equal(state.bodyPitch, 0);
  }
  // Brake hard — must stay flat
  for (let i = 0; i < 15; i++) {
    state = stepVehiclePhysics(state, 0.05, {
      spec,
      inputs: {
        accelerate: false,
        brake: true,
        reverse: false,
        left: false,
        right: false,
        handbrake: false,
        drift: false,
        nitro: false,
      },
      weather: 'clear',
      adminEnabled: false,
      steeringSensitivity: 1,
      drivingAssist: true,
      absEnabled: true,
      mapId: 'horizon_valley',
    });
    assert.equal(state.bodyPitch, 0);
  }
});
