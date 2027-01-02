import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computePreloadRadiusMeters,
  getViewDistanceRangeMeters,
  PRELOAD_MILESTONES,
  resolveEffectiveGraphicsConfig,
  snapPreloadMilestone,
} from './graphicsOptimization';
import {
  ALL_HUD_ELEMENT_IDS,
  createDefaultHudElements,
  getHudPlacementStyle,
  mergeHudElements,
} from './hudLayoutEditor';
import { DEFAULT_SETTINGS } from './saveSystem';

test('HUD Layout Editor has all 16 unified elements with valid normalized placement styles', () => {
  assert.equal(ALL_HUD_ELEMENT_IDS.length, 16);
  const defaults = createDefaultHudElements();
  const custom = mergeHudElements({
    speedometer: { xPct: 72, yPct: 40, scale: 1.35, opacity: 0.65, visible: true },
    minimap: { xPct: 12, yPct: 18, scale: 1.0, opacity: 0.9, visible: false },
    gas: { xPct: 90, yPct: 75, scale: 1.4, opacity: 0.85, visible: true },
    brake: { xPct: 78, yPct: 80, scale: 0.75, opacity: 0.8, visible: true },
  });

  // TEST 1: Moved speedometer exact normalized coords
  const speedoStyle = getHudPlacementStyle(custom.speedometer, { isEditor: false });
  assert.equal(speedoStyle.left, '72%');
  assert.equal(speedoStyle.top, '40%');
  assert.equal(speedoStyle.transform, 'translate(-50%, -50%) scale(1.35)');
  assert.equal(speedoStyle.opacity, 0.65);

  // TEST 2: Gas & Brake resized independently
  assert.match(getHudPlacementStyle(custom.gas).transform, /scale\(1\.4\)/);
  assert.match(getHudPlacementStyle(custom.brake).transform, /scale\(0\.75\)/);

  // TEST 4: Hidden minimap is truly hidden in gameplay, ghosted in editor
  const miniGame = getHudPlacementStyle(custom.minimap, { isEditor: false });
  assert.equal(miniGame.display, 'none');
  assert.equal(miniGame.opacity, 0);
  const miniEditor = getHudPlacementStyle(custom.minimap, { isEditor: true });
  assert.equal(miniEditor.display, undefined);
  assert.ok(miniEditor.opacity > 0);

  // TEST 8: Reset matches defaults cleanly
  assert.deepEqual(mergeHudElements(defaults), defaults);
});

test('Preload Distance scales proportionally with speed across all 20 milestones (5%..100%)', () => {
  assert.equal(PRELOAD_MILESTONES.length, 20);
  assert.equal(PRELOAD_MILESTONES[0], 5);
  assert.equal(PRELOAD_MILESTONES[19], 100);

  assert.equal(computePreloadRadiusMeters(100, 100, 5), 139);
  assert.equal(computePreloadRadiusMeters(500, 100, 5), 694);
  assert.equal(computePreloadRadiusMeters(1000, 100, 5), 1389);

  assert.equal(computePreloadRadiusMeters(1000, 50, 5), Math.round((1000 / 3.6) * 5 * 0.5));
  assert.equal(computePreloadRadiusMeters(1000, 5, 5), Math.round((1000 / 3.6) * 5 * 0.05));
  assert.equal(snapPreloadMilestone(23), 25);
  assert.equal(snapPreloadMilestone(0), 5);
  assert.equal(snapPreloadMilestone(140), 100);
});

test('View Distance strictly scales camera.far and fog ranges from near to ultra', () => {
  const near = getViewDistanceRangeMeters('near', false);
  const med = getViewDistanceRangeMeters('medium', false);
  const far = getViewDistanceRangeMeters('far', false);
  const ultra = getViewDistanceRangeMeters('ultra', false);

  assert.ok(near.cameraFar < med.cameraFar);
  assert.ok(med.cameraFar < far.cameraFar);
  assert.ok(far.cameraFar < ultra.cameraFar);
  assert.ok(near.fogFar < med.fogFar);
  assert.ok(med.fogFar < far.fogFar);
  assert.ok(far.fogFar < ultra.fogFar);

  const potatoUltra = getViewDistanceRangeMeters('ultra', true);
  assert.ok(potatoUltra.cameraFar < ultra.cameraFar);
  assert.ok(potatoUltra.fogFar < ultra.fogFar);
});

test('Preload Distance and Potato Mode operate independently across all 4 combinations', () => {
  const base = DEFAULT_SETTINGS.performance;

  const offOff = resolveEffectiveGraphicsConfig({ ...base, preloadDistanceEnabled: false, potatoMode: false });
  assert.equal(offOff.preloadEnabled, false);
  assert.equal(offOff.potatoMode, false);

  const onOff = resolveEffectiveGraphicsConfig({ ...base, preloadDistanceEnabled: true, potatoMode: false, preloadDistancePct: 75 });
  assert.equal(onOff.preloadEnabled, true);
  assert.equal(onOff.preloadPct, 75);
  assert.equal(onOff.potatoMode, false);

  const offOn = resolveEffectiveGraphicsConfig({ ...base, preloadDistanceEnabled: false, potatoMode: true });
  assert.equal(offOn.preloadEnabled, false);
  assert.equal(offOn.potatoMode, true);
  assert.equal(offOn.shadowsEnabled, false);
  assert.equal(offOn.bloomEnabled, false);
  assert.equal(offOn.motionBlurEnabled, false);
  assert.equal(offOn.particleBudgetScale, 0.25);

  const onOn = resolveEffectiveGraphicsConfig({ ...base, preloadDistanceEnabled: true, potatoMode: true, preloadDistancePct: 40 });
  assert.equal(onOn.preloadEnabled, true);
  assert.equal(onOn.preloadPct, 40);
  assert.equal(onOn.potatoMode, true);
  assert.equal(onOn.shadowsEnabled, false);
});
