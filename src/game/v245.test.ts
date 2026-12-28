import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getNitroLevelStats,
  getNitroUpgradeCostGold,
  MAX_NITRO_LEVEL,
} from './nitroSystem';
import { DEFAULT_SETTINGS } from './saveSystem';
import {
  createInitialVehicleState,
  stepVehiclePhysics,
} from './physics';
import { VEHICLES } from './vehiclesData';
import {
  getCaveFloorElevation,
  getGroundHeight,
  getMapWindingRoadX,
  getMountainClimbElevation,
  getNeonPassElevation,
  getRawTerrainHeight,
  getSerpentCanyonElevation,
} from './worldData';

test('V2.4.5 Nitro upgrade curve matches exact spec (Lv1..Lv10)', () => {
  const lv1 = getNitroLevelStats(1);
  assert.equal(lv1.maxEnergy, 1000);
  assert.equal(lv1.durationSec, 10);
  assert.equal(lv1.speedBoostPct, 25);
  assert.equal(lv1.hpBoostPct, 25);
  assert.equal(lv1.nextUpgradeCostGold, 10);

  // Doubling cost curve
  const expectedCosts = [10, 20, 40, 80, 160, 320, 640, 1280, 2560];
  for (let lv = 1; lv < MAX_NITRO_LEVEL; lv++) {
    assert.equal(getNitroUpgradeCostGold(lv), expectedCosts[lv - 1]);
  }

  const lv10 = getNitroLevelStats(10);
  assert.equal(lv10.maxEnergy, 10000);
  assert.equal(lv10.durationSec, 100);
  assert.equal(lv10.speedBoostPct, 100);
  assert.equal(lv10.hpBoostPct, 100);
  assert.equal(lv10.nextUpgradeCostGold, null);
});

test('V2.4.5 Default graphics preset is medium with 4 new options', () => {
  assert.equal(DEFAULT_SETTINGS.performance.preset, 'medium');
  assert.equal(DEFAULT_SETTINGS.performance.antiAliasingMode, 'fxaa');
  assert.equal(DEFAULT_SETTINGS.performance.ambientOcclusion, true);
  assert.equal(DEFAULT_SETTINGS.performance.roadReflections, 'low');
  assert.equal(DEFAULT_SETTINGS.performance.skyDetail, 'cinematic');
});

test('V2.4.5 Heavy obstacle collision stays upright and never clips underground', () => {
  const spec = VEHICLES.european_hypercar;
  let state = createInitialVehicleState(0, 100, 0, 'horizon_valley');
  state.vz = -75;
  state.forwardSpeedMs = 75;
  state.speedMs = 75;
  state.speedKmh = 270;

  const obstacle = { x: 0, z: 97, halfW: 6, halfD: 4 };
  for (let i = 0; i < 90; i++) {
    state = stepVehiclePhysics(state, 1 / 60, {
      spec,
      inputs: {
        left: false,
        right: false,
        accelerate: true,
        brake: false,
        reverse: false,
        handbrake: false,
        nitro: false,
      },
      weather: 'clear',
      adminEnabled: false,
      steeringSensitivity: 10,
      drivingAssist: true,
      absEnabled: true,
      extremePhysics: true,
      collisionEnabled: true,
      obstacles: [obstacle],
    });
    const gY = getGroundHeight(state.x, state.z, 'horizon_valley');
    assert.ok(state.y >= gY - 0.001, `Vehicle sank below terrain at step ${i}: y=${state.y} < gY=${gY}`);
    assert.ok(Math.abs(state.airPitch ?? 0) <= 0.35, `Pitch flipped dangerously: ${state.airPitch}`);
    assert.ok(Math.abs(state.airRoll ?? 0) <= 0.4, `Roll flipped dangerously: ${state.airRoll}`);
  }
});

test('V2.4.5 Terrain stays cleanly below road deck across all winding & highway maps', () => {
  const sampleZs = [-2400, -1200, -400, 0, 400, 1200, 2400];
  for (const z of sampleZs) {
    const scX = getMapWindingRoadX(z, 'serpent_canyon');
    assert.ok(
      getRawTerrainHeight(scX, z, 'serpent_canyon') < getSerpentCanyonElevation(z),
      `Serpent Canyon terrain pokes above road at z=${z}`,
    );

    const mX = getMapWindingRoadX(z, 'mountain');
    assert.ok(
      getRawTerrainHeight(mX, z, 'mountain') < getMountainClimbElevation(z),
      `Mountain terrain pokes above road at z=${z}`,
    );

    const npX = getMapWindingRoadX(z, 'neon_pass');
    assert.ok(
      getRawTerrainHeight(npX, z, 'neon_pass') < getNeonPassElevation(z),
      `Neon Pass terrain pokes above road at z=${z}`,
    );

    const ecX = getMapWindingRoadX(z, 'endless_cave');
    assert.ok(
      getRawTerrainHeight(ecX, z, 'endless_cave') < getCaveFloorElevation(z),
      `Endless Cave terrain pokes above road at z=${z}`,
    );

    const tjX = getMapWindingRoadX(z, 'tropical_jungle');
    assert.ok(
      getRawTerrainHeight(tjX, z, 'tropical_jungle') < 0,
      `Tropical Jungle terrain pokes above road at z=${z}`,
    );

    const acX = getMapWindingRoadX(z, 'alpine_coast');
    assert.ok(
      getRawTerrainHeight(acX, z, 'alpine_coast') < 0,
      `Alpine Coast terrain pokes above road at z=${z}`,
    );

    assert.ok(
      getRawTerrainHeight(0, z, 'desert_frontier') < 0,
      `Desert Frontier terrain pokes above road at z=${z}`,
    );
  }
});
