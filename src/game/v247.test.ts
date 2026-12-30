import assert from 'node:assert/strict';
import test from 'node:test';
import { computeZoomCameraRadius, MAX_ORBIT_ZOOM } from './cameraController';
import { computeFlashStrideFreq, FLASH_SLOWMO_THRESHOLD_KMH } from './flashBuilder';
import { createInitialVehicleState, stepVehiclePhysics } from './physics';
import { VehicleController } from './vehicleController';
import {
  applyVehicleStatUpgrade,
  getStatUpgradeBonusPct,
  getVehicleUpgrades,
  MAX_STAT_UPGRADE_LEVEL,
  VehicleUpgrades,
} from './vehicleUpgrades';
import { VehicleStyleId } from './types';
import { VEHICLES } from './vehiclesData';

const EMPTY_INPUTS = {
  left: false,
  right: false,
  accelerate: false,
  brake: false,
  reverse: false,
  handbrake: false,
  nitro: false,
  drift: false,
};

test('v2.4.7 Camera max zoom-out reaches 1.5km (1500m)', () => {
  assert.ok(MAX_ORBIT_ZOOM >= 200);
  const rChase = computeZoomCameraRadius(6.8, MAX_ORBIT_ZOOM);
  const rClose = computeZoomCameraRadius(5.5, MAX_ORBIT_ZOOM);
  assert.equal(rChase, 1500);
  assert.equal(rClose, 1500);
  assert.ok(computeZoomCameraRadius(10, 9999) <= 1500);
});

test('v2.4.7 Pressing Nitro alone boosts and accelerates without holding Gas', () => {
  const spec = VEHICLES.european_hypercar;
  let state = createInitialVehicleState(0, 0, 0, 'horizon_valley');
  assert.equal(state.speedMs, 0);

  for (let i = 0; i < 30; i++) {
    state = stepVehiclePhysics(state, 1 / 60, {
      spec,
      inputs: { ...EMPTY_INPUTS, nitro: true, accelerate: false },
      weather: 'clear',
      adminEnabled: false,
      steeringSensitivity: 10,
      drivingAssist: true,
      absEnabled: true,
      mapId: 'horizon_valley',
      nitroLevel: 5,
    });
  }

  assert.equal(state.nitroActive, true);
  assert.ok(state.speedKmh > 60, `Expected standalone Nitro acceleration > 60 km/h, got ${state.speedKmh}`);
  assert.ok(state.nitroEnergy < 100, 'Expected Nitro energy to drain while boosting standalone');
});

test('v2.4.7 Simultaneous Brake + Reverse stops vehicle completely in under 0.5s', () => {
  for (const initialSpeedKmh of [320, 1800, 100_000]) {
    const spec = VEHICLES.european_hypercar;
    let state = createInitialVehicleState(0, 0, 0, 'horizon_valley');
    const ms = initialSpeedKmh / 3.6;
    state.vz = -ms;
    state.forwardSpeedMs = ms;
    state.speedMs = ms;
    state.speedKmh = initialSpeedKmh;

    let elapsed = 0;
    for (let i = 0; i < 28; i++) {
      // 28 frames at 60fps = 0.467s (< 0.5s!)
      state = stepVehiclePhysics(state, 1 / 60, {
        spec,
        inputs: { ...EMPTY_INPUTS, brake: true, reverse: true },
        weather: 'clear',
        adminEnabled: initialSpeedKmh > 1000,
        steeringSensitivity: 10,
        drivingAssist: true,
        absEnabled: true,
        mapId: 'horizon_valley',
      });
      elapsed += 1 / 60;
    }

    assert.ok(elapsed < 0.5, `Elapsed check failed: ${elapsed}`);
    assert.equal(
      state.speedMs,
      0,
      `Expected exact 0 speed after ${elapsed.toFixed(3)}s from ${initialSpeedKmh} km/h, got ${state.speedMs} m/s`,
    );
    assert.equal(state.forwardSpeedMs, 0);
    assert.equal(state.lateralSpeedMs, 0);
  }
});

test('v2.4.7 Sharper drift generates noticeably higher yaw and lateral slip than normal turn', () => {
  const spec = VEHICLES.european_hypercar;
  const runTurn = (drift: boolean) => {
    let s = createInitialVehicleState(0, 0, 0, 'horizon_valley');
    s.vz = -50;
    s.forwardSpeedMs = 50;
    s.speedMs = 50;
    s.speedKmh = 180;
    for (let i = 0; i < 25; i++) {
      s = stepVehiclePhysics(s, 1 / 60, {
        spec,
        inputs: { ...EMPTY_INPUTS, accelerate: true, left: true, drift },
        weather: 'clear',
        adminEnabled: false,
        steeringSensitivity: 10,
        drivingAssist: true,
        absEnabled: true,
        mapId: 'horizon_valley',
      });
    }
    return s;
  };

  const normalTurn = runTurn(false);
  const driftTurn = runTurn(true);
  assert.ok(
    Math.abs(driftTurn.angularVelocity) > Math.abs(normalTurn.angularVelocity) * 1.3,
    `Expected sharper drift yaw (${driftTurn.angularVelocity}) vs normal (${normalTurn.angularVelocity})`,
  );
  assert.ok(
    Math.abs(driftTurn.lateralSpeedMs) > Math.abs(normalTurn.lateralSpeedMs) * 1.5,
    `Expected stronger lateral slip (${driftTurn.lateralSpeedMs}) vs normal (${normalTurn.lateralSpeedMs})`,
  );
});

test('v2.4.7 Per-vehicle Upgrades isolate cars and cap Speed/Steering/HP at +100% (10 levels)', () => {
  let map: Partial<Record<VehicleStyleId, VehicleUpgrades>> = {};
  for (let i = 0; i < MAX_STAT_UPGRADE_LEVEL + 2; i++) {
    map = applyVehicleStatUpgrade(map, 'european_hypercar', 'speed').nextMap;
    map = applyVehicleStatUpgrade(map, 'european_hypercar', 'steering').nextMap;
    map = applyVehicleStatUpgrade(map, 'european_hypercar', 'hp').nextMap;
    map = applyVehicleStatUpgrade(map, 'european_hypercar', 'nitro').nextMap;
  }

  const carA = getVehicleUpgrades(map, 'european_hypercar');
  const carB = getVehicleUpgrades(map, 'track_aero');

  assert.equal(carA.speedLevel, 10);
  assert.equal(carA.steeringLevel, 10);
  assert.equal(carA.hpLevel, 10);
  assert.equal(carA.nitroLevel, 10);
  assert.equal(getStatUpgradeBonusPct(carA.speedLevel), 100);
  assert.equal(getStatUpgradeBonusPct(carA.steeringLevel), 100);
  assert.equal(getStatUpgradeBonusPct(carA.hpLevel), 100);

  // Car B remains untouched at baseline!
  assert.equal(carB.speedLevel, 0);
  assert.equal(carB.steeringLevel, 0);
  assert.equal(carB.hpLevel, 0);
  assert.equal(carB.nitroLevel, 1);

  // Physics respects +100% HP & speed cap for upgraded car A only
  const baseRun = stepVehiclePhysics(createInitialVehicleState(0, 0, 0), 1 / 60, {
    spec: VEHICLES.european_hypercar,
    inputs: { ...EMPTY_INPUTS, accelerate: true },
    weather: 'clear',
    adminEnabled: false,
    steeringSensitivity: 10,
    drivingAssist: true,
    absEnabled: true,
    speedUpgradePct: 0,
    hpUpgradePct: 0,
  });
  const upgradedRun = stepVehiclePhysics(createInitialVehicleState(0, 0, 0), 1 / 60, {
    spec: VEHICLES.european_hypercar,
    inputs: { ...EMPTY_INPUTS, accelerate: true },
    weather: 'clear',
    adminEnabled: false,
    steeringSensitivity: 10,
    drivingAssist: true,
    absEnabled: true,
    speedUpgradePct: 100,
    hpUpgradePct: 100,
  });
  assert.equal(upgradedRun.activeHorsepower, baseRun.activeHorsepower * 2);

  // Upgraded steering snaps in faster & sharper than stock
  const stockSteer = VehicleController.computeNonLinearSteerStep({
    currentSteerAngle: 0,
    steerHoldTime: 0.05,
    lastSteerDir: 1,
    steerDir: 1,
    speedMs: 25,
    steerResponse: 1.0,
    userSensitivity: 10,
    steeringUpgradePct: 0,
    adminEnabled: false,
    dt: 0.03,
  });
  const upgSteer = VehicleController.computeNonLinearSteerStep({
    currentSteerAngle: 0,
    steerHoldTime: 0.05,
    lastSteerDir: 1,
    steerDir: 1,
    speedMs: 25,
    steerResponse: 1.0,
    userSensitivity: 10,
    steeringUpgradePct: 100,
    adminEnabled: false,
    dt: 0.03,
  });
  assert.ok(upgSteer.steerAngle > stockSteer.steerAngle * 1.4);
});

test('v2.4.7 The Flash stride frequency peaks at 3,600 km/h and slows down above 3,600 km/h', () => {
  assert.equal(FLASH_SLOWMO_THRESHOLD_KMH, 3600);
  const fIdle = computeFlashStrideFreq(0);
  const fJog = computeFlashStrideFreq(60);
  const fPeak = computeFlashStrideFreq(3600);
  const f5k = computeFlashStrideFreq(5000);
  const f15k = computeFlashStrideFreq(15000);
  const f100k = computeFlashStrideFreq(100_000);

  assert.equal(fIdle, 2.0);
  assert.ok(fPeak > fJog, 'Stride should accelerate up to 3,600 km/h');
  assert.ok(f5k < fPeak, `Expected slow-mo at 5,000 km/h (${f5k}) < peak (${fPeak})`);
  assert.ok(f15k < f5k, `Expected slower stride at 15,000 km/h (${f15k}) < 5,000 km/h (${f5k})`);
  assert.ok(f100k < f15k, `Expected even slower stride at 100,000 km/h (${f100k}) < 15,000 km/h (${f15k})`);
  assert.ok(f100k >= 0.95 && f100k <= 2.5, `Expected dramatic slow-mo range, got ${f100k}`);
});
