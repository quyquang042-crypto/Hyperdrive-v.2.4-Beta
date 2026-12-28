import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import http from 'node:http';
import { WebSocket } from 'ws';
import { attachMultiplayerHub } from '../../multiplayerHub';
import { ONLINE_NETWORK_LABEL } from './multiplayerShared';

interface JsonMsg {
  t: string;
  [key: string]: unknown;
}

function connectWs(url: string, headers: Record<string, string>): Promise<{
  ws: WebSocket;
  nextMessage: () => Promise<JsonMsg>;
  nextOfType: (type: string, pred?: (msg: JsonMsg) => boolean) => Promise<JsonMsg>;
}> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url, { headers });
    const queue: JsonMsg[] = [];
    const waiters: Array<(msg: JsonMsg) => void> = [];

    ws.on('message', (raw) => {
      const parsed = JSON.parse(String(raw)) as JsonMsg;
      const waiter = waiters.shift();
      if (waiter) {
        waiter(parsed);
      } else {
        queue.push(parsed);
      }
    });

    const nextMessage = (): Promise<JsonMsg> => {
      const queued = queue.shift();
      if (queued) return Promise.resolve(queued);
      return new Promise((resMsg, rejMsg) => {
        const timer = setTimeout(() => rejMsg(new Error('Timed out waiting for WS message')), 4000);
        waiters.push((msg) => {
          clearTimeout(timer);
          resMsg(msg);
        });
      });
    };

    const nextOfType = async (type: string, pred?: (msg: JsonMsg) => boolean): Promise<JsonMsg> => {
      const idx = queue.findIndex((m) => m.t === type && (!pred || pred(m)));
      if (idx !== -1) {
        const [found] = queue.splice(idx, 1);
        return found;
      }
      const deadline = Date.now() + 4000;
      while (Date.now() < deadline) {
        const msg = await nextMessage();
        if (msg.t === type && (!pred || pred(msg))) return msg;
      }
      throw new Error(`Timed out waiting for WS message of type ${type}`);
    };

    ws.once('open', () => resolve({ ws, nextMessage, nextOfType }));
    ws.once('error', (err) => reject(err));
  });
}

test('Online Multiplayer allows any remote IP to list, receive live updates, join, and sync state', async () => {
  const app = express();
  const server = http.createServer(app);
  const hub = attachMultiplayerHub(app, server);

  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve());
  });

  const addr = server.address();
  assert.ok(addr && typeof addr === 'object');
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  const wsUrl = `ws://127.0.0.1:${addr.port}/ws`;

  let clientA: Awaited<ReturnType<typeof connectWs>> | null = null;
  let clientB: Awaited<ReturnType<typeof connectWs>> | null = null;

  try {
    clientA = await connectWs(wsUrl, { 'x-forwarded-for': '203.0.113.10' });
    const welcomeA = await clientA.nextOfType('welcome');
    assert.equal(welcomeA.networkLabel, ONLINE_NETWORK_LABEL);

    clientB = await connectWs(wsUrl, { 'x-forwarded-for': '198.51.100.42' });
    const welcomeB = await clientB.nextOfType('welcome');
    assert.equal(welcomeB.networkLabel, ONLINE_NETWORK_LABEL);
    assert.deepEqual(welcomeB.rooms, []);

    // Player A creates an online server with avatarId
    clientA.ws.send(
      JSON.stringify({
        t: 'create',
        name: 'AlphaHost',
        avatarId: 'cyber_visor',
        roomName: 'Global Highway',
        mapId: 'horizon_valley',
        vehicleId: 'european_hypercar',
        x: 10,
        y: 0,
        z: 100,
        heading: 0,
      }),
    );

    const joinedA = await clientA.nextOfType('joined');
    const createdRoom = joinedA.room as { code: string; name: string; playerCount: number };
    assert.equal(createdRoom.name, 'Global Highway');
    assert.equal(createdRoom.playerCount, 1);

    const liveRoomsB = await clientB.nextOfType('rooms_list');
    const listedRooms = liveRoomsB.rooms as Array<{ code: string; name: string; playerCount: number }>;
    assert.equal(listedRooms.length, 1);
    assert.equal(listedRooms[0].code, createdRoom.code);

    const httpRes = await fetch(`${baseUrl}/api/mp/rooms`, {
      headers: { 'x-forwarded-for': '8.8.8.8' },
    });
    assert.equal(httpRes.status, 200);
    const httpJson = (await httpRes.json()) as {
      ok: boolean;
      networkLabel: string;
      rooms: Array<{ code: string; hostName: string }>;
    };
    assert.equal(httpJson.ok, true);
    assert.equal(httpJson.networkLabel, ONLINE_NETWORK_LABEL);
    assert.equal(httpJson.rooms.length, 1);
    assert.equal(httpJson.rooms[0].code, createdRoom.code);
    assert.equal(httpJson.rooms[0].hostName, 'AlphaHost');

    // Player B joins Player A's room
    clientB.ws.send(
      JSON.stringify({
        t: 'join',
        code: createdRoom.code,
        name: 'RemoteRacer',
        avatarId: 'neon_bolt',
        vehicleId: 'track_aero',
        x: 15,
        y: 0,
        z: 110,
        heading: 0.2,
      }),
    );

    const joinedB = await clientB.nextOfType('joined');
    const joinedPeersB = joinedB.peers as Array<{ name: string; avatarId: string }>;
    assert.equal(joinedPeersB.length, 1);
    assert.equal(joinedPeersB[0].name, 'AlphaHost');
    assert.equal(joinedPeersB[0].avatarId, 'cyber_visor');

    const peerJoinedA = await clientA.nextOfType('peer_joined');
    assert.equal((peerJoinedA.peer as { name: string }).name, 'RemoteRacer');
    assert.equal((peerJoinedA.peer as { avatarId: string }).avatarId, 'neon_bolt');

    // State sync forwards airPitch/airRoll and guards invalid values
    clientA.ws.send(
      JSON.stringify({
        t: 'state',
        mapId: 'invalid_map_should_fallback',
        vehicleId: 'european_hypercar',
        avatarId: 'carbon_crown',
        x: 24,
        y: 5,
        z: -300,
        vx: 0,
        vz: -90,
        heading: 0.5,
        pitch: 0.1,
        roll: -0.05,
        airPitch: 0.35,
        airRoll: -0.25,
        steerAngle: 0.1,
        wheelRotation: 12,
        speedKmh: 324,
        braking: false,
        nitroActive: true,
        headlights: true,
        isWalking: false,
      }),
    );

    const peerStateB = await clientB.nextOfType('peer_state');
    const syncedPeer = peerStateB.peer as {
      mapId: string;
      avatarId: string;
      x: number;
      airPitch: number;
      airRoll: number;
      speedKmh: number;
    };
    assert.equal(syncedPeer.mapId, 'horizon_valley');
    assert.equal(syncedPeer.avatarId, 'carbon_crown');
    assert.equal(syncedPeer.x, 24);
    assert.equal(syncedPeer.airPitch, 0.35);
    assert.equal(syncedPeer.airRoll, -0.25);
    assert.equal(syncedPeer.speedKmh, 324);

    // Leaving clears room once all players leave
    clientB.ws.send(JSON.stringify({ t: 'leave' }));
    await clientB.nextOfType('left');
    await clientA.nextOfType('peer_left');
    await clientB.nextOfType('rooms_list');

    clientA.ws.send(JSON.stringify({ t: 'leave' }));
    await clientA.nextOfType('left');

    const afterRes = await fetch(`${baseUrl}/api/mp/rooms`);
    const afterJson = (await afterRes.json()) as { rooms: unknown[] };
    assert.equal(afterJson.rooms.length, 0);
  } finally {
    clientA?.ws.close();
    clientB?.ws.close();
    hub.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('Multiplayer chat, in-server /give (blocking super_human), and 1v1 100km race protocol', async () => {
  const app = express();
  const server = http.createServer(app);
  const hub = attachMultiplayerHub(app, server);

  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve());
  });

  const addr = server.address();
  assert.ok(addr && typeof addr === 'object');
  const wsUrl = `ws://127.0.0.1:${addr.port}/ws`;

  let host: Awaited<ReturnType<typeof connectWs>> | null = null;
  let guest: Awaited<ReturnType<typeof connectWs>> | null = null;

  try {
    host = await connectWs(wsUrl, {});
    await host.nextOfType('welcome');
    guest = await connectWs(wsUrl, {});
    await guest.nextOfType('welcome');

    host.ws.send(
      JSON.stringify({
        t: 'create',
        name: 'AdminHost',
        avatarId: 'carbon_crown',
        roomName: '100km Duel Room',
        mapId: 'horizon_valley',
        vehicleId: 'hyperdriver_x14',
      }),
    );
    const joinedHost = await host.nextOfType('joined');
    const roomCode = (joinedHost.room as { code: string }).code;

    // Starting 1v1 alone must fail with RACE_NEEDS_OPPONENT
    host.ws.send(JSON.stringify({ t: 'race_start' }));
    const soloErr = await host.nextOfType('error');
    assert.equal(soloErr.code, 'RACE_NEEDS_OPPONENT');

    // Guest joins
    guest.ws.send(
      JSON.stringify({
        t: 'join',
        code: roomCode,
        name: 'Challenger',
        avatarId: 'drift_skull',
        vehicleId: 'european_hypercar',
      }),
    );
    const joinedGuest = await guest.nextOfType('joined');
    const guestId = joinedGuest.playerId as string;

    // Room chat sync & max 180-char clamp
    const longMsg = `Xin chào! ${'A'.repeat(220)}`;
    host.ws.send(JSON.stringify({ t: 'chat', text: longMsg }));
    const chatOnGuest = await guest.nextOfType(
      'chat_message',
      (m) => (m.msg as { senderName?: string })?.senderName === 'AdminHost',
    );
    const chatObj = chatOnGuest.msg as { senderName: string; text: string; avatarId: string };
    assert.equal(chatObj.senderName, 'AdminHost');
    assert.equal(chatObj.avatarId, 'carbon_crown');
    assert.equal(chatObj.text.length, 180);

    // Block super_human gifting even via raw WS packet
    host.ws.send(
      JSON.stringify({
        t: 'admin_give',
        vehicleId: 'super_human',
        targetQuery: guestId,
      }),
    );
    const blockedAck = await host.nextOfType('give_ack');
    assert.equal(blockedAck.ok, false);

    // Valid in-server /give by player name or ID
    host.ws.send(
      JSON.stringify({
        t: 'admin_give',
        vehicleId: 'hyperdriver_x14',
        targetQuery: 'Challenger',
      }),
    );
    const giveAck = await host.nextOfType('give_ack');
    assert.equal(giveAck.ok, true);
    assert.equal(giveAck.targetName, 'Challenger');
    const giftedMsg = await guest.nextOfType('vehicle_gifted');
    assert.equal(giftedMsg.vehicleId, 'hyperdriver_x14');
    assert.equal(giftedMsg.fromName, 'AdminHost');

    // Valid in-server /givegold by player name or ID
    host.ws.send(
      JSON.stringify({
        t: 'admin_give_gold',
        goldAmount: 7500,
        targetQuery: guestId,
      }),
    );
    const giveGoldAck = await host.nextOfType('give_gold_ack');
    assert.equal(giveGoldAck.ok, true);
    assert.equal(giveGoldAck.goldAmount, 7500);
    assert.equal(giveGoldAck.targetName, 'Challenger');
    const goldGiftedMsg = await guest.nextOfType('gold_gifted');
    assert.equal(goldGiftedMsg.goldAmount, 7500);
    assert.equal(goldGiftedMsg.fromName, 'AdminHost');

    // Start 1v1 100km race with 2 players
    host.ws.send(JSON.stringify({ t: 'race_start' }));
    const raceInitHost = await host.nextOfType('race_init');
    const raceInitGuest = await guest.nextOfType('race_init');
    const race = raceInitHost.race as {
      mode: string;
      mapId: string;
      startAtMs: number;
      finishZ: number;
      lanes: Record<string, number>;
    };
    assert.equal(race.mode, 'duel_100km');
    assert.equal(race.mapId, 'horizon_valley');
    assert.equal(race.finishZ, -100_000);
    assert.ok(race.startAtMs - Date.now() >= 3500);
    assert.equal(Object.keys(race.lanes).length, 2);
    assert.deepEqual(raceInitGuest.race, raceInitHost.race);
  } finally {
    host?.ws.close();
    guest?.ws.close();
    hub.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

