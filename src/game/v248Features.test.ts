import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computePreloadRadiusMeters,
  getViewDistanceRangeMeters,
  MOTION_BLUR_STRENGTH_MULT,
  PRELOAD_MILESTONES,
  resolveDynamicShadowConfig,
  resolveEffectiveGraphicsConfig,
  resolveLodRenderConfig,
  resolveSsrConfig,
  resolveTextureQualityConfig,
  resolveVolumetricConfig,
  snapPreloadMilestone,
} from './graphicsOptimization';
import {
  ALL_HUD_ELEMENT_IDS,
  createDefaultHudElements,
  getDefaultElementDeltaStyle,
  getHudPlacementStyle,
  mergeHudElements,
} from './hudLayoutEditor';
import { createInitialVehicleState, stepVehiclePhysics } from './physics';
import { DEFAULT_SETTINGS } from './saveSystem';
import { VEHICLES } from './vehiclesData';
import { computeMountainHitbox } from './worldRenderer';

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

  // Default Screenshot-1 delta styles are untouched (zero shift) when unchanged
  const untouchedDelta = getDefaultElementDeltaStyle('gas', undefined);
  assert.equal(untouchedDelta.transform, undefined);
  assert.equal(untouchedDelta.display, undefined);

  const movedDelta = getDefaultElementDeltaStyle('steer_left', {
    steer_left: { xPct: 15, yPct: 78, scale: 1.2, opacity: 0.8, visible: true },
  });
  assert.match(movedDelta.transform ?? '', /translate\(10\.00vw, -10\.00vh\) scale\(1\.200\)/);
  assert.equal(movedDelta.opacity, 0.8);

  const hiddenDelta = getDefaultElementDeltaStyle('minimap', custom);
  assert.equal(hiddenDelta.display, 'none');
  assert.equal(hiddenDelta.opacity, 0);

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

test('v2.4.8 Motion Blur is boosted +30% and all 5 new advanced graphics tiers resolve accurately', () => {
  assert.equal(MOTION_BLUR_STRENGTH_MULT, 1.3);

  // 1. Dynamic Shadow Quality (OFF..ULTRA)
  assert.equal(resolveDynamicShadowConfig('off').enabled, false);
  assert.equal(resolveDynamicShadowConfig('low').mapSize, 512);
  assert.equal(resolveDynamicShadowConfig('medium').mapSize, 1024);
  assert.equal(resolveDynamicShadowConfig('high').mapSize, 2048);
  assert.equal(resolveDynamicShadowConfig('ultra', false).mapSize, 4096);
  assert.equal(resolveDynamicShadowConfig('ultra', true).mapSize, 2048);

  // 2. SSR Quality
  assert.equal(resolveSsrConfig('off').strength, 0);
  assert.ok(resolveSsrConfig('low').strength < resolveSsrConfig('medium').strength);
  assert.ok(resolveSsrConfig('medium').strength < resolveSsrConfig('high').strength);
  assert.ok(resolveSsrConfig('high').strength < resolveSsrConfig('ultra').strength);

  // 3. Volumetric Lighting & Fog
  assert.equal(resolveVolumetricConfig('off', 0.5, 1.0).enabled, false);
  const volMed = resolveVolumetricConfig('medium', 0.4, 0.8);
  const volUltra = resolveVolumetricConfig('ultra', 0.4, 0.8);
  assert.ok(volUltra.intensity > volMed.intensity);
  assert.ok(volUltra.samples > volMed.samples);

  // 4. Advanced Texture Quality
  assert.equal(resolveTextureQualityConfig('low').anisotropy, 1);
  assert.equal(resolveTextureQualityConfig('medium').anisotropy, 4);
  assert.equal(resolveTextureQualityConfig('high').anisotropy, 8);
  assert.equal(resolveTextureQualityConfig('ultra').anisotropy, 16);

  // 5. LOD & Render Distance
  assert.ok(resolveLodRenderConfig('very_low').distanceMult < resolveLodRenderConfig('low').distanceMult);
  assert.ok(resolveLodRenderConfig('low').distanceMult < resolveLodRenderConfig('medium').distanceMult);
  assert.ok(resolveLodRenderConfig('medium').distanceMult < resolveLodRenderConfig('high').distanceMult);
  assert.ok(resolveLodRenderConfig('high').distanceMult < resolveLodRenderConfig('ultra').distanceMult);

  const effUltra = resolveEffectiveGraphicsConfig({
    ...DEFAULT_SETTINGS.performance,
    motionBlur: true,
    dynamicShadowQuality: 'ultra',
    ssrQuality: 'ultra',
    volumetricLightingQuality: 'ultra',
    textureQuality: 'ultra',
    lodRenderQuality: 'ultra',
  });
  assert.equal(effUltra.motionBlurEnabled, true);
  assert.equal(effUltra.motionBlurMult, 1.3);
  assert.equal(effUltra.dynamicShadow.mapSize, 4096);
  assert.equal(effUltra.ssr.level, 4);
  assert.equal(effUltra.volumetric.samples, 10);
  assert.equal(effUltra.texture.anisotropy, 16);
  assert.equal(effUltra.lod.quality, 'ultra');
});

test('v2.4.8 Mountain rotated elliptical cone hitbox blocks and deflects vehicles cleanly', () => {
  const mountain = computeMountainHitbox(0, 120, 90, 50, Math.PI / 2, -20, 220);
  assert.equal(mountain.isMountain, true);
  assert.ok(mountain.halfD > mountain.halfW);

  const state = createInitialVehicleState(0, 55, 0, 'horizon_valley');
  state.y = 0;
  state.vx = 0;
  state.vz = 45;

  const res = stepVehiclePhysics(state, 1 / 60, {
    spec: VEHICLES.european_hypercar,
    inputs: {
      left: false,
      right: false,
      accelerate: true,
      brake: false,
      reverse: false,
      handbrake: false,
      drift: false,
      nitro: false,
      rocketBoost: false,
      speedForce: false,
      jump: false,
    },
    weather: 'clear',
    adminEnabled: false,
    mapId: 'horizon_valley',
    steeringSensitivity: 10,
    drivingAssist: true,
    absEnabled: true,
    collisionEnabled: true,
    obstacles: [mountain],
  });

  // Vehicle must be pushed safely outside the mountain skirt and deflected away
  assert.ok(res.z < 55, `expected push outward from mountain (got z=${res.z})`);
  assert.ok(res.collisionImpulse > 0, 'expected non-zero mountain collision impulse');
});
