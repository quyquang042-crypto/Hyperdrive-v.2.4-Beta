export const COSMIC_ROAD_HALF_WIDTH = 16;

export interface CosmicBoostPadHit {
  hit: boolean;
  padIndex: number;
  boostSpeedMs: number;
}

export interface CosmicPortalHit {
  hit: boolean;
  portalId: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  targetHeading: number;
}

export interface CosmicLowGravityQuery {
  inLowGravity: boolean;
  gravityFactor: number;
}

/**
 * Gentle sweeping spline highway suspended over space in COSMIC FRONTIER.
 */
export function getCosmicRoadCenterX(z: number): number {
  return Math.sin(z * 0.00072) * 160 + Math.sin(z * 0.00024) * 110;
}

export function getCosmicRoadTangentHeading(z: number): number {
  const dx = getCosmicRoadCenterX(z + 1) - getCosmicRoadCenterX(z - 1);
  return Math.atan(dx * 0.5);
}

/**
 * Elevated orbital wave profile along -Z.
 */
export function getCosmicDeckElevation(z: number): number {
  return 18 + Math.sin(z * 0.0011) * 9.5 + Math.cos(z * 0.00042) * 5.0;
}

export function queryCosmicRoad(x: number, z: number): {
  onRoad: boolean;
  distFromCenter: number;
  elevation: number;
} {
  const rx = getCosmicRoadCenterX(z);
  const d = Math.abs(x - rx);
  return {
    onRoad: d <= COSMIC_ROAD_HALF_WIDTH,
    distFromCenter: d,
    elevation: getCosmicDeckElevation(z),
  };
}

/**
 * Repeating low-gravity cosmic flux zones along the suspended highway.
 * Drops effective gravity to 0.38x so jumps glide across celestial chasms.
 */
export function queryCosmicLowGravity(x: number, z: number): CosmicLowGravityQuery {
  const roadX = getCosmicRoadCenterX(z);
  if (Math.abs(x - roadX) > 48) {
    return { inLowGravity: false, gravityFactor: 1.0 };
  }
  const period = 1200;
  const mod = ((z % period) + period) % period;
  // Flux zone covers 260m per 1200m cycle
  const inZone = mod >= 620 && mod <= 880;
  return {
    inLowGravity: inZone,
    gravityFactor: inZone ? 0.38 : 1.0,
  };
}

/**
 * Giant energy tunnels wrapping the highway periodically.
 */
export function isInsideCosmicEnergyTunnel(z: number): boolean {
  const period = 1800;
  const mod = ((z % period) + period) % period;
  return mod >= 1020 && mod <= 1420;
}

/**
 * Glowing cyan/amber boost strips embedded on the Cosmic Highway every 450m.
 * Supports swept segment check via optional prevZ so ultra-fast vehicles never tunnel past pads.
 */
export function queryCosmicBoostPad(x: number, z: number, prevZ?: number): CosmicBoostPadHit {
  const period = 450;
  const minZ = prevZ !== undefined ? Math.min(z, prevZ) - 9.5 : z - 9.5;
  const maxZ = prevZ !== undefined ? Math.max(z, prevZ) + 9.5 : z + 9.5;
  const startIdx = Math.ceil(minZ / period);
  const endIdx = Math.floor(maxZ / period);

  // Fast guard against huge teleports checking too many pads
  if (endIdx - startIdx > 8) {
    const padIndex = Math.round(z / period);
    const padZ = padIndex * period;
    if (Math.abs(z - padZ) <= 9.5) {
      const roadX = getCosmicRoadCenterX(padZ);
      const laneShift = ((Math.abs(padIndex) % 3) - 1) * 5.5;
      if (Math.abs(x - (roadX + laneShift)) <= 4.8) {
        return { hit: true, padIndex, boostSpeedMs: 145 };
      }
    }
    return { hit: false, padIndex: 0, boostSpeedMs: 0 };
  }

  for (let padIndex = startIdx; padIndex <= endIdx; padIndex++) {
    const padZ = padIndex * period;
    const roadX = getCosmicRoadCenterX(padZ);
    const laneShift = ((Math.abs(padIndex) % 3) - 1) * 5.5;
    const padX = roadX + laneShift;
    if (Math.abs(x - padX) <= 4.8) {
      return {
        hit: true,
        padIndex,
        boostSpeedMs: 145,
      };
    }
  }
  return { hit: false, padIndex: 0, boostSpeedMs: 0 };
}

/**
 * Space teleportation portals positioned at milestone spans along the highway.
 * Driving through an entry ring warps smoothly +640m ahead onto the next orbital deck.
 */
export function queryCosmicPortal(x: number, z: number, prevZ?: number): CosmicPortalHit {
  const period = 2400;
  const minZ = prevZ !== undefined ? Math.min(z, prevZ) - 5.5 : z - 5.5;
  const maxZ = prevZ !== undefined ? Math.max(z, prevZ) + 5.5 : z + 5.5;
  const startIdx = Math.ceil((minZ + 550) / period);
  const endIdx = Math.floor((maxZ + 550) / period);

  if (endIdx - startIdx <= 4) {
    for (let portalIdx = startIdx; portalIdx <= endIdx; portalIdx++) {
      const portalZ = portalIdx * period - 550;
      const roadX = getCosmicRoadCenterX(portalZ);
      if (Math.abs(x - roadX) <= 8.2) {
        const destZ = portalZ - 640;
        return {
          hit: true,
          portalId: portalIdx,
          targetX: getCosmicRoadCenterX(destZ),
          targetY: getCosmicDeckElevation(destZ) + 0.6,
          targetZ: destZ,
          targetHeading: getCosmicRoadTangentHeading(destZ),
        };
      }
    }
  }

  return { hit: false, portalId: 0, targetX: x, targetY: 0, targetZ: z, targetHeading: 0 };
}
