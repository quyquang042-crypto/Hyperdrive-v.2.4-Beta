import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import http from 'node:http';
import { WebSocket } from 'ws';
import { attachMultiplayerHub } from '../../multiplayerHub';
import {
  computeAvatarCropRect,
  isValidAvatarDataUrl,
  isValidAvatarMime,
  MAX_AVATAR_DATA_URL_LENGTH,
  sanitizeAvatarDataUrl,
} from './avatarEditor';
import {
  getCosmicDeckElevation,
  getCosmicRoadCenterX,
  isInsideCosmicEnergyTunnel,
  queryCosmicBoostPad,
  queryCosmicLowGravity,
  queryCosmicPortal,
  queryCosmicRoad,
} from './cosmicFrontier';
import {
  activateLightSpeed,
  buildLightSpeedTelemetry,
  buildSpaceTravelTelemetry,
  computeAstronomicalDistanceKm,
  createInitialLightSpeedRuntime,
  createInitialSpaceTravelRuntime,
  deactivateLightSpeed,
  DEEP_SPACE_BLACK_HOLE_KM,
  formatAstronomicalDistance,
  LIGHT_SPEED_KMH,
  LIGHT_SPEED_KMS,
  SPACE_DESTINATIONS,
  type SpaceTravelRuntime,
  stepLightSpeedRuntime,
  stepSpaceTravelRuntime,
} from './lightSpeedSystem';
import { createInitialVehicleState, stepVehiclePhysics } from './physics';
import { parseAdminCommand } from './shopData';
import { computeLoadingSpeedProfile, MAX_FAST_LOAD_KMH, MAX_FAST_LOAD_MS } from './staggeredLoader';
import { ControlInputs } from './types';
import { VEHICLES } from './vehiclesData';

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

test('Light Speed tier constants, unauthorized block, and 3-stage transformation progression', () => {
  assert.equal(LIGHT_SPEED_KMS, 300_000);
  assert.equal(LIGHT_SPEED_KMH, 1_080_000_000);

  // Normal unauthorized player cannot activate Light Speed
  let unauthorized = createInitialLightSpeedRuntime(false);
  unauthorized = activateLightSpeed(unauthorized);
  assert.equal(unauthorized.active, false);
  assert.equal(unauthorized.stage, 'idle');

  // Admin-authorized player activates Light Speed, stays at 0 when idle, and charges only when holding throttle
  let ls = createInitialLightSpeedRuntime(true);
  ls = activateLightSpeed(ls);
  assert.equal(ls.active, true);
  assert.equal(ls.stage, 'charging');
  assert.equal(ls.currentSpeedKms, 0);

  // Idle without throttle: MUST NOT auto-charge or self-accelerate
  for (let i = 0; i < 10; i++) {
    ls = stepLightSpeedRuntime(ls, 0.1, false, false);
  }
  assert.equal(ls.currentSpeedKms, 0);
  assert.equal(ls.elapsedSec, 0);

  // Hold throttle 1.2s -> stage 1 charging
  for (let i = 0; i < 12; i++) {
    ls = stepLightSpeedRuntime(ls, 0.1, true, false);
  }
  assert.equal(ls.stage, 'charging');
  assert.equal(buildLightSpeedTelemetry(ls).bannerText, 'ENERGY CHARGING');
  assert.equal(buildLightSpeedTelemetry(ls).spaceTravelUnlocked, false);

  // Hold throttle another 1.6s (total 2.8s) -> stage 2 transforming
  for (let i = 0; i < 16; i++) {
    ls = stepLightSpeedRuntime(ls, 0.1, true, false);
  }
  assert.equal(ls.stage, 'transforming');
  assert.equal(buildLightSpeedTelemetry(ls).bannerText, 'LIGHT SPEED TRANSFORMATION');

  // Hold throttle another 1.6s (total 4.4s) -> stage 3 max_speed (300,000 km/s)
  for (let i = 0; i < 16; i++) {
    ls = stepLightSpeedRuntime(ls, 0.1, true, false);
  }
  assert.equal(ls.stage, 'max_speed');
  assert.equal(ls.currentSpeedKms, 300_000);
  const tel = buildLightSpeedTelemetry(ls);
  assert.equal(tel.bannerText, 'LIGHT SPEED ACTIVATED');
  assert.equal(tel.spaceTravelUnlocked, true);
  assert.ok(tel.distanceTravelledKm > 400_000);

  // Releasing throttle coasts cleanly down instead of staying locked at 300,000 km/s
  for (let i = 0; i < 10; i++) {
    ls = stepLightSpeedRuntime(ls, 0.1, false, false);
  }
  assert.ok(ls.currentSpeedKms < 250_000, `Expected coast decel, got ${ls.currentSpeedKms}`);

  ls = deactivateLightSpeed(ls);
  assert.equal(ls.active, false);
  assert.equal(ls.stage, 'idle');
  assert.equal(ls.currentSpeedKms, 0);
});

test('Space Travel destinations, Moon transit at c (~1.28s), and infinite Deep Space + 100M km Black Hole', () => {
  assert.equal(SPACE_DESTINATIONS.earth.distanceFromEarthKm, 0);
  assert.equal(SPACE_DESTINATIONS.moon.distanceFromEarthKm, 384_400);
  assert.equal(SPACE_DESTINATIONS.sun.distanceFromEarthKm, 149_600_000);
  assert.equal(SPACE_DESTINATIONS.saturn.distanceFromEarthKm, 1_280_000_000);
  assert.equal(SPACE_DESTINATIONS.deep_space.distanceFromEarthKm, DEEP_SPACE_BLACK_HOLE_KM);
  assert.equal(DEEP_SPACE_BLACK_HOLE_KM, 100_000_000);

  const ls = { ...createInitialLightSpeedRuntime(true), active: true, stage: 'max_speed' as const, currentSpeedKms: LIGHT_SPEED_KMS };
  let space: SpaceTravelRuntime = {
    ...createInitialSpaceTravelRuntime(),
    active: true,
    destination: 'moon',
    coordsKm: [0, 0, 0] as [number, number, number],
    cruiseAssist: true,
    throttlePct: 100,
    manualSpeedRatio: 1,
  };

  for (let i = 0; i < 20; i++) {
    const stepped = stepSpaceTravelRuntime(space, ls, 0.1);
    space = stepped.space;
  }
  const tel = buildSpaceTravelTelemetry(space, ls);
  assert.equal(tel.arrived, true);
  assert.equal(tel.distanceRemainingKm, 0);

  // Deep Space runs forever past 100,000,000 km Black Hole and never forces arrived/stop
  let deep: SpaceTravelRuntime = {
    ...createInitialSpaceTravelRuntime(),
    active: true,
    destination: 'deep_space',
    coordsKm: [0, 0, -99_990_000],
    cruiseAssist: false,
    throttlePct: 100,
    manualSpeedRatio: 1,
    deepSpaceDistanceKm: 99_990_000,
  };
  for (let i = 0; i < 10; i++) {
    deep = stepSpaceTravelRuntime(deep, ls, 0.1, 0, 0, false, false, { accelerate: true }).space;
  }
  const deepTel = buildSpaceTravelTelemetry(deep, ls);
  assert.equal(deepTel.arrived, false);
  assert.equal(deepTel.nearBlackHole, true);
  assert.ok(deepTel.deepSpaceDistanceKm > 100_000_000);

  // Astronomical distance across Space Mode & Saturn reaches >1B km cleanly
  const distMoonSaturn = computeAstronomicalDistanceKm(
    { worldX: 0, worldY: 0, worldZ: 0, spaceMode: true, spaceCoordsKm: SPACE_DESTINATIONS.moon.coordsKm },
    { worldX: 0, worldY: 0, worldZ: 0, spaceMode: true, spaceCoordsKm: SPACE_DESTINATIONS.saturn.coordsKm },
  );
  assert.ok(distMoonSaturn > 1_000_000_000, `Expected >1B km, got ${distMoonSaturn}`);
  assert.ok(formatAstronomicalDistance(distMoonSaturn).endsWith('B km'));
});

test('Cosmic Frontier road, low-gravity zones, boost pads, energy tunnels, and teleport portals', () => {
  const rx0 = getCosmicRoadCenterX(0);
  assert.equal(queryCosmicRoad(rx0, 0).onRoad, true);
  assert.ok(getCosmicDeckElevation(0) > 10);

  // Low gravity zone reduces effective gravity to 0.38x in vehicle physics
  const lgIn = queryCosmicLowGravity(getCosmicRoadCenterX(700), 700);
  assert.equal(lgIn.inLowGravity, true);
  assert.equal(lgIn.gravityFactor, 0.38);

  // Verify airborne vertical drop in Cosmic Frontier low-gravity zone is slower than normal map
  const spec = VEHICLES.european_hypercar;
  let normalAir = createInitialVehicleState(0, 0, 0, 'horizon_valley');
  normalAir.y = 40;
  normalAir.vy = 0;
  normalAir.grounded = false;
  normalAir = stepVehiclePhysics(normalAir, 0.1, {
    spec,
    inputs: IDLE_INPUTS,
    weather: 'clear',
    adminEnabled: false,
    steeringSensitivity: 10,
    drivingAssist: true,
    absEnabled: true,
  });

  const cx = getCosmicRoadCenterX(700);
  let cosmicAir = createInitialVehicleState(cx, 700, 0, 'cosmic_frontier');
  cosmicAir.y = 60;
  cosmicAir.vy = 0;
  cosmicAir.grounded = false;
  cosmicAir = stepVehiclePhysics(cosmicAir, 0.1, {
    spec,
    inputs: IDLE_INPUTS,
    weather: 'clear',
    adminEnabled: false,
    mapId: 'cosmic_frontier',
    steeringSensitivity: 10,
    drivingAssist: true,
    absEnabled: true,
  });
  assert.ok(
    Math.abs(cosmicAir.vy) < Math.abs(normalAir.vy) * 0.5,
    `Cosmic low gravity should reduce downward acceleration: ${cosmicAir.vy} vs ${normalAir.vy}`,
  );

  // Boost pad hit check & physics speed surge
  const padX = getCosmicRoadCenterX(0) + (0 - 1) * 5.5;
  const padHit = queryCosmicBoostPad(padX, 0);
  assert.equal(padHit.hit, true);

  // Energy tunnel periodic check
  assert.equal(isInsideCosmicEnergyTunnel(1200), true);
  assert.equal(isInsideCosmicEnergyTunnel(100), false);

  // Teleport portal check (-550m along -Z)
  const portalX = getCosmicRoadCenterX(-550);
  const portal = queryCosmicPortal(portalX, -550);
  assert.equal(portal.hit, true);
  assert.ok(portal.targetZ < -1100);
});

test('Avatar Editor MIME/URL validation and crop rect math', () => {
  assert.equal(isValidAvatarMime('image/png'), true);
  assert.equal(isValidAvatarMime('image/jpeg'), true);
  assert.equal(isValidAvatarMime('image/webp'), true);
  assert.equal(isValidAvatarMime('image/svg+xml'), false);

  const validSample = 'data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=';
  assert.equal(isValidAvatarDataUrl(validSample), true);
  assert.equal(sanitizeAvatarDataUrl('javascript:alert(1)'), null);
  assert.equal(
    sanitizeAvatarDataUrl(`data:image/png;base64,${'A'.repeat(MAX_AVATAR_DATA_URL_LENGTH + 50)}`),
    null,
  );

  // 400x200 landscape image zoomed 2x -> cropSide = 100, center pan (0,0) -> sx=150, sy=50
  const centerCrop = computeAvatarCropRect(400, 200, { zoom: 2, panX: 0, panY: 0 });
  assert.equal(centerCrop.sWidth, 100);
  assert.equal(centerCrop.sHeight, 100);
  assert.equal(centerCrop.sx, 150);
  assert.equal(centerCrop.sy, 50);

  // Max right/bottom pan (+1, +1) -> sx=0, sy=0
  const panCrop = computeAvatarCropRect(400, 200, { zoom: 2, panX: 1, panY: 1 });
  assert.equal(panCrop.sx, 0);
  assert.equal(panCrop.sy, 0);
});

test('Admin /admin lightspeed command parsing & strict server-side authorization', async () => {
  assert.deepEqual(parseAdminCommand('/admin lightspeed unlock RacerOne'), {
    type: 'lightspeed_cmd',
    action: 'unlock',
    targetQuery: 'RacerOne',
  });
  assert.deepEqual(parseAdminCommand('/admin lightspeed revoke RacerOne'), {
    type: 'lightspeed_cmd',
    action: 'revoke',
    targetQuery: 'RacerOne',
  });
  assert.deepEqual(parseAdminCommand('/admin lightspeed status'), {
    type: 'lightspeed_cmd',
    action: 'status',
    targetQuery: undefined,
  });

  // Server verification rejects normal/forged tokens with 403 and grants only verified admins
  const app = express();
  app.use(express.json());
  const server = http.createServer(app);
  const hub = attachMultiplayerHub(app, server, {
    verifyAdminToken: async (token) => {
      if (token === 'valid-admin-token-0123456789abcdef') {
        return { ok: true, email: 'quyquang042@gmail.com' };
      }
      return { ok: false };
    },
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address();
  assert.ok(addr && typeof addr === 'object');
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  const wsUrl = `ws://127.0.0.1:${addr.port}/ws`;

  let wsClient: WebSocket | null = null;
  try {
    // Normal player forged token -> 403 rejected
    const forgedRes = await fetch(`${baseUrl}/api/admin/lightspeed`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        idToken: 'fake-player-token',
        action: 'unlock',
        targetQuery: 'NormalPlayer',
      }),
    });
    assert.equal(forgedRes.status, 403);
    const forgedJson = (await forgedRes.json()) as { ok: boolean; granted: boolean };
    assert.equal(forgedJson.ok, false);
    assert.equal(forgedJson.granted, false);
    assert.equal(hub.getLightSpeedGranted('NormalPlayer'), false);

    // Verified Admin token unlocks target
    const adminUnlockRes = await fetch(`${baseUrl}/api/admin/lightspeed`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        idToken: 'valid-admin-token-0123456789abcdef',
        action: 'unlock',
        targetQuery: 'CosmicPilot',
      }),
    });
    assert.equal(adminUnlockRes.status, 200);
    const unlockJson = (await adminUnlockRes.json()) as { ok: boolean; granted: boolean };
    assert.equal(unlockJson.ok, true);
    assert.equal(unlockJson.granted, true);
    assert.equal(hub.getLightSpeedGranted('CosmicPilot'), true);

    // Connect as CosmicPilot on cosmic_frontier and receive lightSpeedGranted: true on join
    const receivedMsgs: Record<string, unknown>[] = [];
    const waiters: Array<(msg: Record<string, unknown>) => void> = [];
    wsClient = new WebSocket(wsUrl);
    wsClient.on('message', (raw) => {
      const parsed = JSON.parse(String(raw)) as Record<string, unknown>;
      const w = waiters.shift();
      if (w) w(parsed);
      else receivedMsgs.push(parsed);
    });
    const nextWsMsg = (pred: (m: Record<string, unknown>) => boolean) => {
      const idx = receivedMsgs.findIndex(pred);
      if (idx !== -1) {
        const [found] = receivedMsgs.splice(idx, 1);
        return Promise.resolve(found);
      }
      return new Promise<Record<string, unknown>>((resolve, reject) => {
        const t = setTimeout(() => reject(new Error('WS test timeout')), 4000);
        const pump = () => {
          waiters.push((m) => {
            if (pred(m)) {
              clearTimeout(t);
              resolve(m);
            } else {
              receivedMsgs.push(m);
              pump();
            }
          });
        };
        pump();
      });
    };

    await new Promise<void>((resolve) => wsClient!.once('open', () => resolve()));
    await nextWsMsg((m) => m.t === 'welcome');
    wsClient.send(
      JSON.stringify({
        t: 'create',
        name: 'CosmicPilot',
        roomName: 'Cosmos Server',
        mapId: 'cosmic_frontier',
        vehicleId: 'european_hypercar',
      }),
    );
    const joinedMsg = await nextWsMsg((m) => m.t === 'joined');
    assert.equal(joinedMsg.lightSpeedGranted, true);
    assert.equal((joinedMsg.room as { mapId: string }).mapId, 'cosmic_frontier');

    // Verified Admin revokes CosmicPilot -> live lightspeed_granted: false delivered
    const revokeNotice = nextWsMsg((m) => m.t === 'lightspeed_granted');
    const revokeRes = await fetch(`${baseUrl}/api/admin/lightspeed`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        idToken: 'valid-admin-token-0123456789abcdef',
        action: 'revoke',
        targetQuery: 'CosmicPilot',
      }),
    });
    assert.equal(revokeRes.status, 200);
    const notice = await revokeNotice;
    assert.equal(notice.granted, false);
    assert.equal(hub.getLightSpeedGranted('CosmicPilot'), false);
  } finally {
    wsClient?.terminate();
    hub.close();
    server.closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('2,500,000 km/h world streaming profile caps speed smoothly without main-thread sync freeze', () => {
  assert.equal(MAX_FAST_LOAD_KMH, 2_500_000);
  const profile = computeLoadingSpeedProfile(MAX_FAST_LOAD_MS * 2);
  assert.ok(Math.abs(profile.speedMs - MAX_FAST_LOAD_MS) < 1e-6);
  assert.ok(profile.batchSize >= 14 && profile.batchSize <= 18);
  assert.ok(profile.terrainLookaheadM >= 450 && profile.terrainLookaheadM <= 950);
  assert.equal(profile.syncForwardCone, true);
  assert.equal(profile.syncDrain, false);
});

