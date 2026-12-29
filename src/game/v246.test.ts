import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_SETTINGS } from './saveSystem';
import {
  getMapWindingRoadX,
  getMountainClimbElevation,
  getNeonPassElevation,
  getRawTerrainHeight,
  getSerpentCanyonElevation,
  isMountainClear,
  isWindingRoadClear,
} from './worldData';

test('v2.4.6 Default music is Beyond Limits', () => {
  assert.equal(DEFAULT_SETTINGS.audio.musicStyle, 'beyond_limits');
});

test('v2.4.6 Desert Frontier blocks rocks and mesas from spawning on ALL highways', () => {
  assert.equal(isWindingRoadClear(0, 1200, 12, 'desert_frontier'), false);
  assert.equal(isWindingRoadClear(1200, 2400, 20, 'desert_frontier'), false);
  assert.equal(isWindingRoadClear(600, 5000, 24, 'desert_frontier'), false);
  assert.equal(isWindingRoadClear(-600, -5000, 14, 'desert_frontier'), false);
  assert.equal(isWindingRoadClear(600, 2500, 24, 'desert_frontier'), true);
});

test('v2.4.6 Mountain and canyon clearances protect full asymmetrical peak footprints', () => {
  for (const mapId of ['mountain', 'serpent_canyon', 'neon_pass', 'alpine_coast'] as const) {
    for (let z = -3000; z <= 3000; z += 400) {
      const rx = getMapWindingRoadX(z, mapId);
      assert.equal(
        isMountainClear(rx, z, 180, mapId),
        false,
        `Mountain centered on ${mapId} road at z=${z} must be rejected`,
      );
      assert.equal(
        isMountainClear(rx + 120, z, 260, mapId),
        false,
        `Large mountain base overlapping ${mapId} road at z=${z} must be rejected`,
      );
    }
  }
});

test('v2.4.6 Terrain stays cleanly below road elevation across mountain & desert corridors', () => {
  for (let z = -4000; z <= 4000; z += 250) {
    const mx = getMapWindingRoadX(z, 'mountain');
    assert.ok(
      getRawTerrainHeight(mx, z, 'mountain') < getMountainClimbElevation(z) - 0.5,
      `Mountain terrain poked near road at z=${z}`,
    );
    const sx = getMapWindingRoadX(z, 'serpent_canyon');
    assert.ok(
      getRawTerrainHeight(sx, z, 'serpent_canyon') < getSerpentCanyonElevation(z) - 0.5,
      `Serpent canyon terrain poked near road at z=${z}`,
    );
    const nx = getMapWindingRoadX(z, 'neon_pass');
    assert.ok(
      getRawTerrainHeight(nx, z, 'neon_pass') < getNeonPassElevation(z) - 0.5,
      `Neon pass terrain poked near road at z=${z}`,
    );
  }
  assert.ok(getRawTerrainHeight(0, 1200, 'desert_frontier') < -0.5);
  assert.ok(getRawTerrainHeight(1200, 1200, 'desert_frontier') < -0.5);
  assert.ok(getRawTerrainHeight(600, 5000, 'desert_frontier') < -0.5);
});
