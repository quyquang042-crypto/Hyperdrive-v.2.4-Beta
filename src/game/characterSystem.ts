import * as THREE from 'three';
import { MapId } from './types';
import { getGroundHeight } from './worldData';

export interface CharacterState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  grounded: boolean;
  walkCycle: number;
  speedMs: number;
  isRunning: boolean;
  knockbackTimer: number;
  tumblePhase: number;
}

export interface WalkInputs {
  moveX: number; // -1..1 (strafe right positive)
  moveZ: number; // -1..1 (forward positive)
  jump: boolean;
  sprint: boolean;
  lookYaw: number; // camera facing yaw
}

export interface CharacterModelHandles {
  root: THREE.Group;
  hips: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  dispose: () => void;
}

export function createInitialCharacterState(
  x: number,
  z: number,
  yaw: number,
  mapId: MapId = 'horizon_valley',
): CharacterState {
  return {
    x,
    y: getGroundHeight(x, z, mapId),
    z,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw,
    grounded: true,
    walkCycle: 0,
    speedMs: 0,
    isRunning: false,
    knockbackTimer: 0,
    tumblePhase: 0,
  };
}

export function stepWalkingPhysics(
  state: CharacterState,
  inputs: WalkInputs,
  rawDt: number,
  mapId: MapId = 'horizon_valley',
  carCollider?: { x: number; z: number; radius?: number },
): CharacterState {
  const dt = Math.min(Math.max(rawDt, 0.0001), 0.05);
  const knockbackTimer = Math.max(0, (state.knockbackTimer ?? 0) - dt);
  const stunned = knockbackTimer > 0.15;

  const mag = stunned ? 0 : Math.min(1, Math.hypot(inputs.moveX, inputs.moveZ));
  const isRunning = mag > 0.68 || (inputs.sprint && mag > 0.15);
  const targetSpeed = mag < 0.08 ? 0 : isRunning ? 8.8 : 4.2 * (0.45 + mag * 0.55);

  // Convert joystick / WASD relative to camera lookYaw (0 = -Z)
  const fwdX = -Math.sin(inputs.lookYaw);
  const fwdZ = -Math.cos(inputs.lookYaw);
  const rightX = Math.cos(inputs.lookYaw);
  const rightZ = -Math.sin(inputs.lookYaw);

  let dirX = stunned ? 0 : fwdX * inputs.moveZ + rightX * inputs.moveX;
  let dirZ = stunned ? 0 : fwdZ * inputs.moveZ + rightZ * inputs.moveX;
  const dirLen = Math.hypot(dirX, dirZ);
  if (dirLen > 1e-4) {
    dirX /= dirLen;
    dirZ /= dirLen;
  }

  let vx = state.vx;
  let vz = state.vz;
  if (stunned) {
    // Ragdoll knockback momentum decay (airborne glides smoothly, ground friction slows slide)
    const drag = state.grounded ? 5.2 : 0.45;
    vx *= Math.max(0, 1 - drag * dt);
    vz *= Math.max(0, 1 - drag * dt);
  } else {
    const desiredVx = dirX * targetSpeed;
    const desiredVz = dirZ * targetSpeed;
    const accelRate = state.grounded ? 14 : 5;
    vx = state.vx + (desiredVx - state.vx) * Math.min(1, accelRate * dt);
    vz = state.vz + (desiredVz - state.vz) * Math.min(1, accelRate * dt);
  }

  let vy = state.vy;
  let grounded = state.grounded;
  if (!stunned && inputs.jump && grounded) {
    vy = 7.4;
    grounded = false;
  }

  vy -= 22.0 * dt;

  let x = state.x + vx * dt;
  let z = state.z + vz * dt;
  let y = state.y + vy * dt;

  // Keep character from walking inside parked hypercar body
  if (carCollider) {
    const r = carCollider.radius ?? 1.75;
    const dx = x - carCollider.x;
    const dz = z - carCollider.z;
    const d = Math.hypot(dx, dz);
    if (d < r && d > 1e-4) {
      const push = r - d;
      x += (dx / d) * push;
      z += (dz / d) * push;
    }
  }

  const groundY = getGroundHeight(x, z, mapId);
  if (y <= groundY) {
    y = groundY;
    if (stunned && vy < -6.5) {
      vy = -vy * 0.28;
      grounded = false;
    } else {
      vy = 0;
      grounded = true;
    }
  } else {
    grounded = false;
  }

  const speedMs = Math.hypot(vx, vz);
  let yaw = state.yaw;
  if (!stunned && speedMs > 0.35 && dirLen > 0.1) {
    const targetYaw = Math.atan2(-dirX, -dirZ);
    let diff = targetYaw - yaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    yaw += diff * Math.min(1, 12 * dt);
  } else if (stunned && speedMs > 1.0) {
    yaw += dt * 4.2;
  }

  const walkCycle =
    !stunned && speedMs > 0.25 && grounded
      ? state.walkCycle + dt * (isRunning ? 12.5 : 7.5) * Math.min(1.2, speedMs / 4.2)
      : state.walkCycle;

  const tumblePhase =
    stunned ? (state.tumblePhase ?? 0) + dt * (grounded ? 3.5 : 9.5) : 0;

  return {
    x,
    y,
    z,
    vx,
    vy,
    vz,
    yaw,
    grounded,
    walkCycle,
    speedMs,
    isRunning,
    knockbackTimer,
    tumblePhase,
  };
}

export interface PedestrianTrafficCollider {
  x: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  halfW: number;
  halfD: number;
  mass: number;
  hitTimer: number;
}

/**
 * Resolves physical impacts when a moving NPC vehicle strikes the on-foot player:
 * separates overlap, transfers impact momentum & upward launch, and triggers tumble recovery.
 */
export function resolveNpcPedestrianCollisions(
  charState: CharacterState,
  agents: PedestrianTrafficCollider[],
): number {
  if (agents.length === 0) return 0;
  const pedRadius = 0.55;
  let maxImpactSpeed = 0;

  for (let i = 0; i < agents.length; i++) {
    const a = agents[i];
    const dx = charState.x - a.x;
    const dz = charState.z - a.z;
    const maxRange = a.halfD + a.halfW + pedRadius + 0.4;
    if (Math.abs(dx) > maxRange || Math.abs(dz) > maxRange) continue;

    const cosY = Math.cos(a.yaw);
    const sinY = Math.sin(a.yaw);
    const lx = dx * cosY - dz * sinY;
    const lz = -dx * sinY - dz * cosY;

    const clampedX = Math.max(-a.halfW, Math.min(a.halfW, lx));
    const clampedZ = Math.max(-a.halfD, Math.min(a.halfD, lz));
    const diffX = lx - clampedX;
    const diffZ = lz - clampedZ;
    const distSq = diffX * diffX + diffZ * diffZ;

    if (distSq >= pedRadius * pedRadius) continue;

    let nLocalX = 0;
    let nLocalZ = 0;
    let penetration = 0;
    if (distSq > 1e-6) {
      const dist = Math.sqrt(distSq);
      nLocalX = diffX / dist;
      nLocalZ = diffZ / dist;
      penetration = pedRadius - dist;
    } else {
      nLocalX = lx >= 0 ? 1 : -1;
      penetration = a.halfW - Math.abs(lx) + pedRadius;
    }

    const nx = nLocalX * cosY - nLocalZ * sinY;
    const nz = -nLocalX * sinY - nLocalZ * cosY;

    charState.x += nx * (penetration + 0.12);
    charState.z += nz * (penetration + 0.12);

    const npcSpeed = Math.hypot(a.vx, a.vz);
    const relVx = a.vx - charState.vx;
    const relVz = a.vz - charState.vz;
    const closing = Math.max(npcSpeed * 0.75, relVx * nx + relVz * nz);

    if (npcSpeed > 1.8 || closing > 2.5) {
      const impact = Math.max(npcSpeed, closing);
      const launchMult = Math.min(1.65, 1.05 + impact * 0.015);
      charState.vx = a.vx * launchMult + nx * Math.max(6.5, impact * 0.42);
      charState.vz = a.vz * launchMult + nz * Math.max(6.5, impact * 0.42);
      charState.vy = Math.max(charState.vy, Math.min(12.5, 4.2 + impact * 0.22));
      charState.grounded = false;
      charState.knockbackTimer = Math.min(1.65, 0.75 + impact * 0.028);
      charState.speedMs = Math.hypot(charState.vx, charState.vz);
      a.hitTimer = Math.max(a.hitTimer, 0.45);
      maxImpactSpeed = Math.max(maxImpactSpeed, impact);
    }
  }

  return maxImpactSpeed;
}

export function buildCharacterModel(suitHex = '#f59e0b'): CharacterModelHandles {
  const disposables: { dispose: () => void }[] = [];
  const root = new THREE.Group();
  const hips = new THREE.Group();
  hips.position.set(0, 0.92, 0);
  root.add(hips);

  const suitMat = new THREE.MeshStandardMaterial({
    color: 0x18181b,
    roughness: 0.65,
    metalness: 0.15,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(suitHex),
    roughness: 0.35,
    metalness: 0.3,
  });
  const helmetMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.18,
    metalness: 0.45,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0x0ea5e9,
    emissive: 0x0284c7,
    emissiveIntensity: 0.35,
    roughness: 0.1,
    metalness: 0.85,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: 0x09090b,
    roughness: 0.75,
  });
  disposables.push(suitMat, accentMat, helmetMat, visorMat, bootMat);

  // Pelvis / Belt
  const pelvisGeo = new THREE.BoxGeometry(0.34, 0.16, 0.22);
  const pelvis = new THREE.Mesh(pelvisGeo, suitMat);
  hips.add(pelvis);

  // Torso
  const torso = new THREE.Group();
  torso.position.set(0, 0.08, 0);
  hips.add(torso);

  const chestGeo = new THREE.BoxGeometry(0.38, 0.46, 0.24);
  const chest = new THREE.Mesh(chestGeo, suitMat);
  chest.position.set(0, 0.24, 0);
  const stripeGeo = new THREE.BoxGeometry(0.40, 0.12, 0.25);
  const stripe = new THREE.Mesh(stripeGeo, accentMat);
  stripe.position.set(0, 0.30, 0);
  torso.add(chest, stripe);

  // Racing Helmet + Tinted Visor
  const head = new THREE.Group();
  head.position.set(0, 0.54, 0);
  torso.add(head);

  const helmetGeo = new THREE.SphereGeometry(0.145, 14, 12);
  const helmet = new THREE.Mesh(helmetGeo, helmetMat);
  helmet.position.set(0, 0.11, 0);
  const visorGeo = new THREE.BoxGeometry(0.22, 0.085, 0.14);
  const visor = new THREE.Mesh(visorGeo, visorMat);
  visor.position.set(0, 0.115, -0.09);
  head.add(helmet, visor);

  // Articulated Arms
  const upperArmGeo = new THREE.CylinderGeometry(0.055, 0.048, 0.52, 8);
  upperArmGeo.translate(0, -0.24, 0);
  const gloveGeo = new THREE.SphereGeometry(0.055, 8, 8);

  const armL = new THREE.Group();
  armL.position.set(-0.24, 0.44, 0);
  const armMeshL = new THREE.Mesh(upperArmGeo, suitMat);
  const gloveL = new THREE.Mesh(gloveGeo, accentMat);
  gloveL.position.set(0, -0.51, 0);
  armL.add(armMeshL, gloveL);

  const armR = new THREE.Group();
  armR.position.set(0.24, 0.44, 0);
  const armMeshR = new THREE.Mesh(upperArmGeo, suitMat);
  const gloveR = new THREE.Mesh(gloveGeo, accentMat);
  gloveR.position.set(0, -0.51, 0);
  armR.add(armMeshR, gloveR);
  torso.add(armL, armR);

  // Articulated Legs & Boots
  const legGeo = new THREE.CylinderGeometry(0.075, 0.06, 0.78, 8);
  legGeo.translate(0, -0.39, 0);
  const bootGeo = new THREE.BoxGeometry(0.12, 0.12, 0.24);

  const legL = new THREE.Group();
  legL.position.set(-0.105, -0.04, 0);
  const legMeshL = new THREE.Mesh(legGeo, suitMat);
  const bootL = new THREE.Mesh(bootGeo, bootMat);
  bootL.position.set(0, -0.82, -0.035);
  legL.add(legMeshL, bootL);

  const legR = new THREE.Group();
  legR.position.set(0.105, -0.04, 0);
  const legMeshR = new THREE.Mesh(legGeo, suitMat);
  const bootR = new THREE.Mesh(bootGeo, bootMat);
  bootR.position.set(0, -0.82, -0.035);
  legR.add(legMeshR, bootR);
  hips.add(legL, legR);

  // Ground contact shadow
  const shadowGeo = new THREE.CircleGeometry(0.45, 16);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    color: 0x000000,
    transparent: true,
    opacity: 0.38,
    depthWrite: false,
  });
  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  shadow.position.y = 0.03;
  root.add(shadow);

  disposables.push(
    pelvisGeo,
    chestGeo,
    stripeGeo,
    helmetGeo,
    visorGeo,
    upperArmGeo,
    gloveGeo,
    legGeo,
    bootGeo,
    shadowGeo,
    shadowMat,
  );

  return {
    root,
    hips,
    torso,
    head,
    armL,
    armR,
    legL,
    legR,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}

export function syncCharacterAnimation(
  handles: CharacterModelHandles,
  state: CharacterState,
  elapsed: number,
): void {
  handles.root.position.set(state.x, state.y, state.z);
  const stunned = (state.knockbackTimer ?? 0) > 0.15;
  if (stunned) {
    const tilt = Math.sin(state.tumblePhase ?? elapsed * 8) * 0.72;
    handles.root.rotation.set(tilt, state.yaw, Math.cos(state.tumblePhase ?? elapsed * 7) * 0.45);
    handles.hips.position.y = state.grounded ? 0.48 : 0.96;
    handles.legL.rotation.x = 0.75;
    handles.legR.rotation.x = -0.58;
    handles.armL.rotation.x = -1.15;
    handles.armR.rotation.x = 0.85;
    handles.torso.rotation.x = 0.45;
    return;
  }

  handles.root.rotation.set(0, state.yaw, 0);

  if (!state.grounded) {
    handles.hips.position.y = 0.94;
    handles.legL.rotation.x = 0.42;
    handles.legR.rotation.x = -0.32;
    handles.armL.rotation.x = -0.65;
    handles.armR.rotation.x = -0.45;
    handles.torso.rotation.x = 0.14;
    return;
  }

  if (state.speedMs > 0.35) {
    const amp = state.isRunning ? 0.78 : 0.48;
    const swing = Math.sin(state.walkCycle) * amp;
    const bounce = Math.abs(Math.cos(state.walkCycle)) * (state.isRunning ? 0.08 : 0.04);
    handles.hips.position.y = 0.92 + bounce;
    handles.legL.rotation.x = swing;
    handles.legR.rotation.x = -swing;
    handles.armL.rotation.x = -swing * 0.85;
    handles.armR.rotation.x = swing * 0.85;
    handles.torso.rotation.x = state.isRunning ? 0.16 : 0.05;
  } else {
    // Subtle idle breathing
    const breath = Math.sin(elapsed * 2.4) * 0.015;
    handles.hips.position.y = 0.92 + breath;
    handles.legL.rotation.x *= 0.82;
    handles.legR.rotation.x *= 0.82;
    handles.armL.rotation.x *= 0.82;
    handles.armR.rotation.x *= 0.82;
    handles.torso.rotation.x = 0;
  }
}
