import { MapId, ZoneId } from './types';
import {
  getCosmicDeckElevation,
  getCosmicRoadCenterX,
  getCosmicRoadTangentHeading,
  isInsideCosmicEnergyTunnel,
  queryCosmicLowGravity,
  queryCosmicRoad,
} from './cosmicFrontier';

export interface ZoneInfo {
  id: ZoneId;
  name: string;
  subtitle: string;
  centerX: number;
  centerZ: number;
  spawnHeading: number;
  color: string;
}

export interface MapMeta {
  id: MapId;
  name: string;
  shortName: string;
  subtitle: string;
  spawnX: number;
  spawnZ: number;
  spawnHeading: number;
  accent: string;
  highlights: string[];
}

export const WORLD_HALF_SIZE = 50000; // 100 km metropolis & infinite world
export const DEEP_FRONTIER_METERS = 1_000_000; // km 1,000+ anomalous frontier
export const CHUNK_SIZE = 250;
export const HIGHWAY_GRID_SPACING = 5000; // Infinite grid highways every 5 km
export const TERRAIN_CELL_SIZE = 40; // Exact lattice shared by PlaneGeometry(2400,2400,60,60) & physics

export function isDeepFrontier(x: number, z: number): boolean {
  return Math.hypot(x, z) >= DEEP_FRONTIER_METERS;
}

export function getFrontierBlend(x: number, z: number): number {
  const d = Math.hypot(x, z);
  if (d <= 992_000) return 0;
  if (d >= 1_005_000) return 1;
  return (d - 992_000) / 13_000;
}

/**
 * Horizon Grand River meandering cleanly East-West right beside Horizon City's southern edge (z ≈ -410),
 * never encroaching on city buildings (z <= -600) or Showroom Plaza (z = 120).
 */
export function getHorizonRiverCenterZ(x: number): number {
  return -410 + Math.sin(x * 0.00085) * 68;
}

export function isHorizonRiverBridge(x: number, z: number): boolean {
  if (Math.abs(z - getHorizonRiverCenterZ(x)) > 96) return false;
  if (Math.abs(x - getNearestHighwayLine(x)) <= 22) return true;
  if (Math.abs(x + 1400) <= 34) return true; // Airport runway extension / link
  if (Math.abs(x - 1850) <= 18) return true; // Coastal boulevard
  if (Math.abs(x + 1800) <= 18) return true; // Desert spur
  return false;
}

/**
 * Deterministic selective guardrail mask: omits guardrails & matching hitboxes on scenic open road stretches.
 */
export function hasGuardrailAt(
  x: number,
  z: number,
  axis: 'ns' | 'ew',
  mapId: MapId = 'horizon_valley',
): boolean {
  const along = axis === 'ns' ? z : x;
  // Always keep every 5 km highway intersection completely open (never block cross roads)
  if (Math.abs(along - getNearestHighwayLine(along)) < 42) {
    return false;
  }

  if (mapId === 'horizon_valley') {
    // Keep Showroom Plaza, Drift Arena, Oval Test Track, and Horizon River bridge approaches open
    if (Math.hypot(x, z - 120) < 110) return false;
    if (Math.hypot(x + 1400, z + 1550) < 260) return false;
    if (Math.abs(Math.hypot(x - 1450, z + 2500) - 480) < 46) return false;
    if (Math.abs(z - getHorizonRiverCenterZ(x)) < 115) return false;

    // Inside Neo Metropolis keep all 250m avenue crossings open
    if (isInCityDistrict(x, z, mapId)) {
      if (Math.abs(along - Math.round(along / CHUNK_SIZE) * CHUNK_SIZE) < 26) {
        return false;
      }
    }

    // Keep all branching hub road junctions open where transverse ROAD_SEGMENTS meet
    if (Math.abs(x) < 3800 && Math.abs(z) < 3400) {
      for (let i = 0; i < ROAD_SEGMENTS.length; i++) {
        const s = ROAD_SEGMENTS[i];
        if (x < s.minX! || x > s.maxX! || z < s.minZ! || z > s.maxZ!) continue;
        const d = distToSegment(x, z, s.ax, s.az, s.bx, s.bz);
        if (d < s.halfWidth + 24) {
          const segDx = Math.abs(s.bx - s.ax);
          const segDz = Math.abs(s.bz - s.az);
          const isTransverse =
            (axis === 'ns' && segDx > segDz * 0.25) ||
            (axis === 'ew' && segDz > segDx * 0.25);
          const nearEndA = Math.hypot(x - s.ax, z - s.az) < 38;
          const nearEndB = Math.hypot(x - s.bx, z - s.bz) < 38;
          if (isTransverse || nearEndA || nearEndB) {
            return false;
          }
        }
      }
    }
  } else if (mapId === 'desert_frontier') {
    // Keep Desert parallel link & cross junctions open
    if (Math.abs(z - getNearestHighwayLine(z)) < 42) return false;
  }

  const block = Math.floor(along / 350);
  const mod = ((block % 5) + 5) % 5;
  if (mapId === 'desert_frontier') {
    return mod !== 1 && mod !== 3;
  }
  return mod !== 2 && mod !== 4;
}

/**
 * Smooth climbing elevation profile for the infinite Mountain Climb map.
 */
export function getMountainClimbElevation(z: number): number {
  return (
    36 +
    (1 - Math.cos(z * 0.00145)) * 66 +
    Math.sin(z * 0.0033) * 24 +
    Math.cos(z * 0.00046) * 32 +
    Math.sin(z * 0.028) * 3.8
  );
}

/**
 * Returns 0..1 blend weight for crisp white-brick tiled ground zones outside normal terrain.
 */
export function getWhiteBrickWeight(
  x: number,
  z: number,
  mapId: MapId = 'horizon_valley',
): number {
  if (mapId === 'horizon_valley') {
    // Riverfront white-brick promenade bordering Horizon Grand River
    const dRiver = Math.abs(z - getHorizonRiverCenterZ(x));
    if (dRiver >= 76 && dRiver <= 170) {
      const inner = Math.min(1, Math.max(0, (dRiver - 76) / 18));
      const outer = Math.min(1, Math.max(0, (170 - dRiver) / 24));
      return Math.min(inner, outer);
    }
    // Grand Showroom white-brick outer courtyard & runway apron
    const dPlaza = Math.hypot(x, z - 120);
    if (dPlaza > 24 && dPlaza < 220) {
      return Math.min(1, Math.max(0, (220 - dPlaza) / 40));
    }
    // Periodic white-brick outer civic plazas across the countryside & frontier
    const cx = Math.floor(x / 1000);
    const cz = Math.floor(z / 1000);
    if (((cx * 73856093) ^ (cz * 19349663)) % 5 === 0) {
      const lx = Math.abs(x - (cx * 1000 + 500));
      const lz = Math.abs(z - (cz * 1000 + 500));
      const edge = Math.max(lx, lz);
      if (edge < 380) {
        return Math.min(1, Math.max(0, (380 - edge) / 60));
      }
    }
  } else if (mapId === 'alpine_coast' || mapId === 'tropical_jungle') {
    const cx = Math.floor(x / 1200);
    const cz = Math.floor(z / 1200);
    if (((cx + cz) & 3) === 1) {
      const lx = Math.abs(x - (cx * 1200 + 600));
      const lz = Math.abs(z - (cz * 1200 + 600));
      const edge = Math.max(lx, lz);
      if (edge < 300) return Math.min(1, Math.max(0, (300 - edge) / 50));
    }
  }
  return 0;
}

export type CityDistrictKind =
  | 'downtown'
  | 'commercial'
  | 'residential'
  | 'industrial'
  | 'suburbs';

export function getSerpentCanyonElevation(z: number): number {
  return 12 + Math.sin(z * 0.0021) * 9.5 + Math.cos(z * 0.00085) * 6.0;
}

export function getNeonPassElevation(z: number): number {
  return 18 + Math.sin(z * 0.0026) * 12.0 + Math.sin(z * 0.00095) * 7.5;
}

/** Analytical meandering road X for Tropical Jungle, Alpine Coast, Mountain Climb, Endless Cave, Cosmic Frontier, Serpent Canyon & Neon Pass */
export function getMapWindingRoadX(z: number, mapId: MapId): number {
  if (mapId === 'tropical_jungle') {
    return Math.sin(z * 0.0022) * 240 + Math.sin(z * 0.00065) * 320;
  }
  if (mapId === 'alpine_coast') {
    return Math.sin(z * 0.0018) * 185 + Math.cos(z * 0.00055) * 140;
  }
  if (mapId === 'mountain') {
    return (
      Math.sin(z * 0.0022) * 165 +
      Math.sin(z * 0.00075) * 195 +
      Math.sin(z * 0.0042) * 28
    );
  }
  if (mapId === 'endless_cave') {
    return Math.sin(z * 0.00155) * 145 + Math.sin(z * 0.00052) * 110;
  }
  if (mapId === 'cosmic_frontier') {
    return getCosmicRoadCenterX(z);
  }
  if (mapId === 'serpent_canyon') {
    return (
      Math.sin(z * 0.0046) * 210 +
      Math.sin(z * 0.0017) * 145 +
      Math.cos(z * 0.0092) * 38
    );
  }
  if (mapId === 'neon_pass') {
    return (
      Math.sin(z * 0.0054) * 185 +
      Math.cos(z * 0.0021) * 155 -
      155 +
      Math.sin(z * 0.0105) * 32
    );
  }
  return 0;
}

/** Slope width multiplier hypot(1, dx/dz) for uniform perpendicular width on sharp switchbacks */
export function getWindingRoadSlopeScale(z: number, mapId: MapId): number {
  if (
    mapId === 'tropical_jungle' ||
    mapId === 'alpine_coast' ||
    mapId === 'mountain' ||
    mapId === 'endless_cave' ||
    mapId === 'serpent_canyon' ||
    mapId === 'neon_pass'
  ) {
    const dx = (getMapWindingRoadX(z + 1, mapId) - getMapWindingRoadX(z - 1, mapId)) * 0.5;
    return Math.hypot(1, dx);
  }
  return 1;
}

/** Multi-point clearance check ensuring rocks, mesas, trees & props never intrude on winding or elevated roads */
export function isWindingRoadClear(
  x: number,
  z: number,
  objectRadius: number,
  mapId: MapId,
): boolean {
  if (
    mapId !== 'tropical_jungle' &&
    mapId !== 'alpine_coast' &&
    mapId !== 'mountain' &&
    mapId !== 'endless_cave' &&
    mapId !== 'serpent_canyon' &&
    mapId !== 'neon_pass' &&
    mapId !== 'cosmic_frontier'
  ) {
    return true;
  }
  const roadHalf =
    mapId === 'mountain'
      ? 8.5
      : mapId === 'cosmic_frontier'
        ? 22.0
        : mapId === 'endless_cave'
          ? 18.0
          : 15.5;
  const requiredPerp = roadHalf + Math.max(0, objectRadius) + 5.5;
  const sampleSpan = Math.min(68, Math.max(12, objectRadius * 0.95));
  const offsets = [0, -sampleSpan, sampleSpan, -sampleSpan * 0.5, sampleSpan * 0.5];
  for (let i = 0; i < offsets.length; i++) {
    const sz = z + offsets[i];
    const rx = getMapWindingRoadX(sz, mapId);
    const slope = mapId === 'cosmic_frontier' ? 1 : getWindingRoadSlopeScale(sz, mapId);
    if (Math.abs(x - rx) < requiredPerp * slope) {
      return false;
    }
  }
  return true;
}

/** Exact forward tangent heading (-Z = 0) matching road derivative dx/dz along winding maps */
export function getMapRoadTangentHeading(z: number, mapId: MapId): number {
  if (
    mapId === 'tropical_jungle' ||
    mapId === 'alpine_coast' ||
    mapId === 'mountain' ||
    mapId === 'endless_cave' ||
    mapId === 'serpent_canyon' ||
    mapId === 'neon_pass'
  ) {
    const dx = getMapWindingRoadX(z + 1, mapId) - getMapWindingRoadX(z - 1, mapId);
    return Math.atan(dx * 0.5);
  }
  if (mapId === 'cosmic_frontier') {
    return getCosmicRoadTangentHeading(z);
  }
  return 0;
}

export interface CaveSectionInfo {
  cavernFactor: number; // 0 = vaulted tunnel, 1 = vast crystal cavern
  isCavern: boolean;
  halfWidthM: number;
  ceilingHeightM: number;
}

export function getCaveSectionInfo(z: number): CaveSectionInfo {
  const cavernFactor = 0.5 + 0.5 * Math.cos(z * 0.0038);
  return {
    cavernFactor,
    isCavern: cavernFactor >= 0.45,
    halfWidthM: 15 + cavernFactor * 30,
    ceilingHeightM: 11.5 + cavernFactor * 23,
  };
}

export function getCaveFloorElevation(z: number): number {
  return Math.sin(z * 0.0011) * 8.5 + Math.cos(z * 0.00042) * 5.0;
}

export function queryCaveWallCollision(x: number, z: number) {
  const roadX = getMapWindingRoadX(z, 'endless_cave');
  const info = getCaveSectionInfo(z);
  return {
    roadX,
    halfWidthM: info.halfWidthM,
    ceilingHeightM: info.ceilingHeightM,
    cavernFactor: info.cavernFactor,
    distFromCenter: Math.abs(x - roadX),
  };
}

export const MAPS_META: Record<MapId, MapMeta> = {
  horizon_valley: {
    id: 'horizon_valley',
    name: 'Horizon Valley & 999 km Metropolis',
    shortName: 'Horizon City',
    subtitle: '999 km urban metropolis, 5 km expressway grid, proving runway, alpine switchbacks & coast.',
    spawnX: 0,
    spawnZ: 120,
    spawnHeading: 0,
    accent: '#f59e0b',
    highlights: ['999 km Metropolis', '5 km Highway Grid', '4.4 km Runway'],
  },
  tropical_jungle: {
    id: 'tropical_jungle',
    name: 'Emerald Jungle Basin',
    shortName: 'Tropical Jungle',
    subtitle: 'Dense rainforest palms, narrow winding canyon roads, waterfalls, rivers & wooden bridges.',
    spawnX: 0,
    spawnZ: 0,
    spawnHeading: getMapRoadTangentHeading(0, 'tropical_jungle'),
    accent: '#10b981',
    highlights: ['Jungle Canopy', 'Wooden Bridges', 'Waterfalls & Rivers'],
  },
  desert_frontier: {
    id: 'desert_frontier',
    name: 'Red Canyon Proving Desert',
    shortName: 'Desert Frontier',
    subtitle: 'Endless golden sand dunes, towering sandstone mesas & a 100 km straight flat-out highway.',
    spawnX: 0,
    spawnZ: 240,
    spawnHeading: 0,
    accent: '#f97316',
    highlights: ['100 km Test Straight', 'Sand Dunes', 'Canyon Mesas'],
  },
  alpine_coast: {
    id: 'alpine_coast',
    name: 'Nordic Alpine Coast',
    shortName: 'Alpine Coast',
    subtitle: 'Snow-capped peaks, azure fjord lakes, pine forests, carved rock tunnels & coastal bridges.',
    spawnX: getMapWindingRoadX(0, 'alpine_coast'),
    spawnZ: 0,
    spawnHeading: getMapRoadTangentHeading(0, 'alpine_coast'),
    accent: '#38bdf8',
    highlights: ['Snowy Peaks', 'Rock Tunnels', 'Suspension Bridges'],
  },
  mountain: {
    id: 'mountain',
    name: 'Emerald Peaks Mountain Pass',
    shortName: 'Mountain',
    subtitle: 'Narrow winding gravel & dirt mountain pass with tight switchbacks, alpine streams & rustic timber bridges.',
    spawnX: getMapWindingRoadX(0, 'mountain'),
    spawnZ: 0,
    spawnHeading: getMapRoadTangentHeading(0, 'mountain'),
    accent: '#22c55e',
    highlights: ['Narrow Dirt Pass', 'Tight Switchbacks', 'Timber Stream Bridges'],
  },
  endless_cave: {
    id: 'endless_cave',
    name: 'Endless Subterranean Cave',
    shortName: 'Endless Cave',
    subtitle: 'Infinite subterranean tunnel & luminous crystal cavern highway with acoustic cave echo.',
    spawnX: getMapWindingRoadX(0, 'endless_cave'),
    spawnZ: 0,
    spawnHeading: getMapRoadTangentHeading(0, 'endless_cave'),
    accent: '#a855f7',
    highlights: ['Vaulted Tunnels', 'Luminous Crystals', 'Subterranean Echo'],
  },
  cosmic_frontier: {
    id: 'cosmic_frontier',
    name: 'Cosmic Frontier Orbital Highway',
    shortName: 'Cosmic Frontier',
    subtitle: 'Futuristic space highway suspended above Earth & Moon with energy tunnels, portals, boost pads & low-gravity zones.',
    spawnX: getCosmicRoadCenterX(0),
    spawnZ: 0,
    spawnHeading: getCosmicRoadTangentHeading(0),
    accent: '#22d3ee',
    highlights: ['Energy Tunnels', 'Teleport Portals', 'Low-Gravity & Boost Pads'],
  },
  serpent_canyon: {
    id: 'serpent_canyon',
    name: 'Serpent Canyon Switchbacks',
    shortName: 'Serpent Canyon',
    subtitle: 'Medium-large winding canyon circuit with tight S-bends, hairpins & overtaking lanes built for 500 km/h racing.',
    spawnX: getMapWindingRoadX(0, 'serpent_canyon'),
    spawnZ: 0,
    spawnHeading: getMapRoadTangentHeading(0, 'serpent_canyon'),
    accent: '#f59e0b',
    highlights: ['Sharp S-Bends', '5-Lap AI Circuit', 'Canyon Guardrails'],
  },
  neon_pass: {
    id: 'neon_pass',
    name: 'Neon Touge Circuit',
    shortName: 'Neon Pass',
    subtitle: 'Winding midnight mountain touge illuminated by cyan & magenta apex beacons for high-precision pursuit & lapping.',
    spawnX: getMapWindingRoadX(0, 'neon_pass'),
    spawnZ: 0,
    spawnHeading: getMapRoadTangentHeading(0, 'neon_pass'),
    accent: '#06b6d4',
    highlights: ['Neon Apexes', 'Technical Touge', 'Pursuit & 5-Lap Ready'],
  },
};

export const MAP_LIST: MapMeta[] = Object.values(MAPS_META);

export const ZONES: ZoneInfo[] = [
  {
    id: 'highway',
    name: 'Horizon Grand Highway',
    subtitle: 'Zone B · 6-lane infinite expressway built for flat-out velocity',
    centerX: 0,
    centerZ: -200,
    spawnHeading: 0,
    color: '#f59e0b',
  },
  {
    id: 'city',
    name: 'Neo Metropolis (999 km)',
    subtitle: 'Zone A · 999 km urban skyline: Downtown, Commercial, Residential & Industrial',
    centerX: 0,
    centerZ: -1350,
    spawnHeading: 0,
    color: '#38bdf8',
  },
  {
    id: 'runway',
    name: 'Apex Proving Runway',
    subtitle: '4.4 km ultra-wide runway for top-speed & braking verification',
    centerX: -1400,
    centerZ: -200,
    spawnHeading: 0,
    color: '#ef4444',
  },
  {
    id: 'mountain',
    name: 'Alpine Switchbacks',
    subtitle: 'Zone C · Winding mountain passes, elevation & cliffs',
    centerX: 1650,
    centerZ: -1200,
    spawnHeading: Math.PI * 0.25,
    color: '#a855f7',
  },
  {
    id: 'coastal',
    name: 'Azure Coastline',
    subtitle: 'Zone D · Oceanfront boulevard, beaches & coastal bridges',
    centerX: 1850,
    centerZ: 850,
    spawnHeading: Math.PI,
    color: '#06b6d4',
  },
  {
    id: 'desert',
    name: 'Red Canyon Desert',
    subtitle: 'Zone E · Vast dunes, sandstone mesas & flat-out straights',
    centerX: -1800,
    centerZ: 1350,
    spawnHeading: -Math.PI * 0.5,
    color: '#f97316',
  },
  {
    id: 'countryside',
    name: 'Emerald Valley',
    subtitle: 'Zone F · Rolling green fields, forests, village & river bridge',
    centerX: 0,
    centerZ: 1550,
    spawnHeading: Math.PI,
    color: '#10b981',
  },
  {
    id: 'drift_arena',
    name: 'Apex Drift Arena',
    subtitle: 'Wide skidpad circuit with sweeping curves & clipping zones',
    centerX: -1400,
    centerZ: -1550,
    spawnHeading: 0,
    color: '#ec4899',
  },
  {
    id: 'test_track',
    name: 'High-Speed Oval Circuit',
    subtitle: 'Banked proving ring built for sustained 400+ km/h testing',
    centerX: 1450,
    centerZ: -2500,
    spawnHeading: 0,
    color: '#eab308',
  },
  {
    id: 'showroom',
    name: 'Grand Showroom Plaza',
    subtitle: 'Central hypercar pavilion & service hub',
    centerX: 0,
    centerZ: 120,
    spawnHeading: 0,
    color: '#e4e4e7',
  },
  {
    id: 'river',
    name: 'Horizon Grand River',
    subtitle: 'Scenic deep river bordering Horizon City (caution: -90% speed underwater)',
    centerX: 260,
    centerZ: -410,
    spawnHeading: -Math.PI * 0.5,
    color: '#0ea5e9',
  },
];

/**
 * 999 km Neo Metropolis boundary (100 km wide x 999 km deep: x in [-50000, 50000], z in [-999600, -600])
 * Cleanly excludes the Proving Runway, Drift Arena, Alpine Switchbacks, and Oval Test Track.
 */
export function isInCityDistrict(
  x: number,
  z: number,
  mapId: MapId = 'horizon_valley',
): boolean {
  if (mapId !== 'horizon_valley') return false;
  if (Math.abs(x) > 50000 || z > -600 || z < -999600) return false;
  // Preserve Runway & Drift Arena corridor
  if (x > -1760 && x < -1040 && z > -2650 && z < 2100) return false;
  // Preserve Alpine Switchbacks & High-Speed Oval Test Track
  if (x > 900 && x < 3650 && z > -3650 && z < -250) return false;
  if (Math.hypot(x - 1450, z + 2500) < 650) return false;
  return true;
}

export function getCityDistrict(x: number, z: number): CityDistrictKind {
  const distCore = Math.hypot(x, z + 1800);
  if (distCore < 2200) return 'downtown';
  if (Math.abs(x - getNearestHighwayLine(x)) < 750 || Math.abs(z - getNearestHighwayLine(z)) < 750) {
    return distCore < 14000 ? 'commercial' : 'suburbs';
  }
  if (x < -3000 && z < -4000 && Math.abs(x % 6000) > 2500) return 'industrial';
  if (distCore < 22000) return 'residential';
  return 'suburbs';
}

export function getNearestHighwayLine(coord: number): number {
  return Math.round(coord / HIGHWAY_GRID_SPACING) * HIGHWAY_GRID_SPACING;
}

export function isMountainClear(
  mx: number,
  mz: number,
  rad: number,
  mapId: MapId = 'horizon_valley',
): boolean {
  if (mapId === 'endless_cave' || mapId === 'cosmic_frontier') return false;
  const pad = rad + 95;

  if (mapId === 'horizon_valley') {
    // Check center + 8-point perimeter ring against 100 km Metropolis so base cones never clip buildings
    const diag = pad * 0.7071;
    if (
      isInCityDistrict(mx, mz, 'horizon_valley') ||
      isInCityDistrict(mx + pad, mz, 'horizon_valley') ||
      isInCityDistrict(mx - pad, mz, 'horizon_valley') ||
      isInCityDistrict(mx, mz + pad, 'horizon_valley') ||
      isInCityDistrict(mx, mz - pad, 'horizon_valley') ||
      isInCityDistrict(mx + diag, mz + diag, 'horizon_valley') ||
      isInCityDistrict(mx - diag, mz + diag, 'horizon_valley') ||
      isInCityDistrict(mx + diag, mz - diag, 'horizon_valley') ||
      isInCityDistrict(mx - diag, mz - diag, 'horizon_valley')
    ) {
      return false;
    }

    // Ocean, Horizon Grand River, runway/drift corridor, oval test track, showroom plaza
    if (Math.abs(mz - getHorizonRiverCenterZ(mx)) < rad + 125) return false;
    if (mx > 2050 - pad && mz >= -320 - pad) return false;
    if (mx > -1760 - pad && mx < -1040 + pad && mz > -2650 - pad && mz < 2100 + pad) return false;
    if (Math.hypot(mx - 1450, mz + 2500) < 600 + pad) return false;
    if (Math.hypot(mx, mz - 120) < 360 + pad) return false;

    // 5 km infinite expressway grid
    if (
      Math.abs(mx - getNearestHighwayLine(mx)) < rad + 115 ||
      Math.abs(mz - getNearestHighwayLine(mz)) < rad + 115
    ) {
      return false;
    }

    // All named hub roads, coastal boulevards, and mountain switchbacks
    if (Math.abs(mx) < 3800 && Math.abs(mz) < 3400) {
      for (let i = 0; i < ROAD_SEGMENTS.length; i++) {
        const s = ROAD_SEGMENTS[i];
        if (distToSegment(mx, mz, s.ax, s.az, s.bx, s.bz) < s.halfWidth + rad + 55) {
          return false;
        }
      }
    }
    return true;
  }

  if (mapId === 'desert_frontier') {
    if (Math.abs(mx) < rad + 100 || Math.abs(mx - 1200) < rad + 100) return false;
    if (Math.abs(mz - getNearestHighwayLine(mz)) < rad + 100) return false;
    return true;
  }

  // tropical_jungle, alpine_coast, mountain, serpent_canyon & neon_pass
  const sampleOff = rad * 0.65;
  const midOff = rad * 0.32;
  const roadPad = mapId === 'mountain' ? rad + 52 : rad + 92;
  const s0 = getWindingRoadSlopeScale(mz, mapId);
  const s1 = getWindingRoadSlopeScale(mz - sampleOff, mapId);
  const s2 = getWindingRoadSlopeScale(mz + sampleOff, mapId);
  const s3 = getWindingRoadSlopeScale(mz - midOff, mapId);
  const s4 = getWindingRoadSlopeScale(mz + midOff, mapId);
  if (
    Math.abs(mx - getMapWindingRoadX(mz, mapId)) < roadPad * s0 ||
    Math.abs(mx - getMapWindingRoadX(mz - sampleOff, mapId)) < (roadPad - 14) * s1 ||
    Math.abs(mx - getMapWindingRoadX(mz + sampleOff, mapId)) < (roadPad - 14) * s2 ||
    Math.abs(mx - getMapWindingRoadX(mz - midOff, mapId)) < (roadPad - 6) * s3 ||
    Math.abs(mx - getMapWindingRoadX(mz + midOff, mapId)) < (roadPad - 6) * s4
  ) {
    return false;
  }
  if (
    queryWater(mx, mz, mapId).inWater ||
    queryWater(mx + sampleOff, mz, mapId).inWater ||
    queryWater(mx - sampleOff, mz, mapId).inWater
  ) {
    return false;
  }
  if (mapId === 'alpine_coast' && mx + rad > -50) return false;

  return true;
}

export interface WaterQuery {
  inWater: boolean;
  waterY: number;
  onBridge?: boolean;
}

export function queryWater(
  x: number,
  z: number,
  mapId: MapId = 'horizon_valley',
): WaterQuery {
  if (mapId === 'horizon_valley') {
    const dRiver = Math.abs(z - getHorizonRiverCenterZ(x));
    if (dRiver < 78) {
      return {
        inWater: true,
        waterY: -1.05,
        onBridge: isHorizonRiverBridge(x, z),
      };
    }
    if (x > 2250 && z >= -200) {
      return { inWater: true, waterY: -1.05, onBridge: false };
    }
    return { inWater: false, waterY: -50, onBridge: false };
  }
  if (mapId === 'tropical_jungle') {
    // Winding East-West jungle rivers every 2,400m
    const riverPeriod = 2400;
    const modZ = ((((z + 650) % riverPeriod) + riverPeriod) % riverPeriod) - riverPeriod * 0.5;
    const riverCurve = Math.sin(x * 0.003) * 65;
    if (Math.abs(modZ - riverCurve) < 38) {
      const roadX = getMapWindingRoadX(z, mapId);
      return { inWater: true, waterY: -1.6, onBridge: Math.abs(x - roadX) <= 11.5 };
    }
    return { inWater: false, waterY: -50, onBridge: false };
  }
  if (mapId === 'alpine_coast') {
    // Azure eastern sea & western alpine glacial lakes
    const roadX = getMapWindingRoadX(z, mapId);
    const dBridge = Math.abs(z - Math.round(z / 3200) * 3200);
    const onBridge = Math.abs(x - roadX) <= 13.5 || (dBridge <= 12.5 && x > -900 && x < 900);
    if (x > 520 + Math.sin(z * 0.0014) * 140) {
      return { inWater: true, waterY: -1.5, onBridge };
    }
    const lakeDist = Math.hypot(x + 720, (((z % 3200) + 3200) % 3200) - 1600);
    if (lakeDist < 280) {
      return { inWater: true, waterY: -1.2, onBridge };
    }
    return { inWater: false, waterY: -50, onBridge: false };
  }
  if (mapId === 'mountain') {
    const streamPeriod = 1400;
    const modZ = ((((z + 350) % streamPeriod) + streamPeriod) % streamPeriod) - streamPeriod * 0.5;
    const streamCurve = Math.sin(x * 0.0042) * 42;
    if (Math.abs(modZ - streamCurve) < 25) {
      const roadX = getMapWindingRoadX(z, 'mountain');
      return {
        inWater: true,
        waterY: getMountainClimbElevation(z) - 1.35,
        onBridge: Math.abs(x - roadX) <= 7.0,
      };
    }
    return { inWater: false, waterY: -50, onBridge: false };
  }
  return { inWater: false, waterY: -50, onBridge: false };
}

export function getZoneAt(
  x: number,
  z: number,
  mapId: MapId = 'horizon_valley',
): ZoneInfo {
  if (mapId === 'mountain') {
    const w = queryWater(x, z, mapId);
    if (w.inWater) {
      return {
        id: 'river',
        name: 'Alpine Mountain Stream',
        subtitle: 'Clear mountain stream crossing under wooden trail bridge',
        centerX: x,
        centerZ: z,
        spawnHeading: 0,
        color: '#0ea5e9',
      };
    }
    return {
      id: 'mountain',
      name: 'Emerald Peaks Mountain Pass',
      subtitle: 'Winding gravel mountain pass flanked by cliffs, pine forests, boulders & cabins',
      centerX: 0,
      centerZ: 0,
      spawnHeading: 0.562,
      color: '#22c55e',
    };
  }

  if (mapId === 'tropical_jungle') {
    const w = queryWater(x, z, mapId);
    if (w.inWater) {
      return {
        id: 'jungle_waterfall',
        name: 'Emerald River Crossing',
        subtitle: 'Wooden suspension bridge & cascading jungle falls',
        centerX: x,
        centerZ: z,
        spawnHeading: 0,
        color: '#06b6d4',
      };
    }
    return {
      id: 'jungle_canopy',
      name: 'Emerald Jungle Canopy',
      subtitle: 'Dense rainforest palms, hanging vines & winding canyon trails',
      centerX: 0,
      centerZ: 180,
      spawnHeading: 0,
      color: '#10b981',
    };
  }

  if (mapId === 'desert_frontier') {
    const onStrip = Math.abs(x) < 60 || Math.abs(x - 1200) < 50;
    return {
      id: onStrip ? 'highway' : 'desert_dunes',
      name: onStrip ? '100 km Desert Proving Straight' : 'Red Canyon Dunes',
      subtitle: onStrip
        ? 'Ultra-straight desert asphalt built for 400+ km/h & hypersonic runs'
        : 'Endless golden dunes, sandstone mesas & outpost trails',
      centerX: 0,
      centerZ: 240,
      spawnHeading: 0,
      color: '#f97316',
    };
  }

  if (mapId === 'alpine_coast') {
    const nearTunnel =
      Math.abs((((z % 2600) + 2600) % 2600) - 1300) < 120 &&
      Math.abs(x - getMapWindingRoadX(z, mapId)) < 35;
    return {
      id: nearTunnel ? 'mountain' : x > 140 ? 'coastal' : 'alpine_lake',
      name: nearTunnel
        ? 'Alpine Rock Tunnel'
        : x > 140
          ? 'Nordic Coastal Highway'
          : 'Glacial Fjord & Peaks',
      subtitle: 'Snow-capped peaks, rock tunnels, coastal bridges & azure lakes',
      centerX: 0,
      centerZ: 200,
      spawnHeading: 0,
      color: '#38bdf8',
    };
  }

  if (mapId === 'endless_cave') {
    const info = getCaveSectionInfo(z);
    return {
      id: info.isCavern ? 'crystal_cavern' : 'cave_tunnel',
      name: info.isCavern ? 'Luminous Crystal Cavern' : 'Subterranean Vault Tunnel',
      subtitle: info.isCavern
        ? 'Towering bioluminescent crystal spires & glowing basalt grotto'
        : 'Carved subterranean rock corridor with reflective cave asphalt',
      centerX: getMapWindingRoadX(z, 'endless_cave'),
      centerZ: z,
      spawnHeading: getMapRoadTangentHeading(z, 'endless_cave'),
      color: info.isCavern ? '#a855f7' : '#38bdf8',
    };
  }

  if (mapId === 'cosmic_frontier') {
    const inTunnel = isInsideCosmicEnergyTunnel(z);
    const lowGrav = queryCosmicLowGravity(x, z);
    return {
      id: inTunnel ? 'cosmic_portal' : 'cosmic_highway',
      name: inTunnel
        ? 'Cosmic Frontier · Energy Tunnel'
        : lowGrav.inLowGravity
          ? 'Cosmic Frontier · Low-Gravity Flux'
          : 'Cosmic Frontier · Orbital Skyway',
      subtitle: 'Suspended space highway overlooking Earth, Moon, energy tunnels & warp portals',
      centerX: getCosmicRoadCenterX(z),
      centerZ: z,
      spawnHeading: getCosmicRoadTangentHeading(z),
      color: lowGrav.inLowGravity ? '#a855f7' : '#22d3ee',
    };
  }

  if (mapId === 'serpent_canyon') {
    return {
      id: 'serpent_canyon',
      name: 'Serpent Canyon · Winding Circuit',
      subtitle: 'Tight S-curves, banked canyon walls & 5-lap technical racing corridor',
      centerX: getMapWindingRoadX(z, 'serpent_canyon'),
      centerZ: z,
      spawnHeading: getMapRoadTangentHeading(z, 'serpent_canyon'),
      color: '#f59e0b',
    };
  }

  if (mapId === 'neon_pass') {
    return {
      id: 'neon_pass',
      name: 'Neon Pass · Midnight Touge',
      subtitle: 'Sweeping mountain switchbacks lit by cyan & magenta apex gates',
      centerX: getMapWindingRoadX(z, 'neon_pass'),
      centerZ: z,
      spawnHeading: getMapRoadTangentHeading(z, 'neon_pass'),
      color: '#06b6d4',
    };
  }

  // Horizon Valley zones
  if (Math.abs(x + 1400) < 220 && Math.abs(z + 200) < 2200) {
    return ZONES[2]; // runway
  }
  if (Math.hypot(x + 1400, z + 1550) < 360) {
    return ZONES[7]; // drift_arena
  }
  if (Math.hypot(x - 1450, z + 2500) < 580) {
    return ZONES[8]; // test_track
  }
  if (Math.hypot(x, z - 120) < 130) {
    return ZONES[9]; // showroom
  }
  if (Math.abs(z - getHorizonRiverCenterZ(x)) < 90) {
    return ZONES[10]; // river
  }
  if (isDeepFrontier(x, z)) {
    return {
      ...ZONES[0],
      name: 'Deep Frontier · 1,000+ km Anomalies',
      subtitle: 'Ancient 500m trees, 8km peaks, monoliths & frontier megastructures',
      color: '#a855f7',
    };
  }
  if (x > 950 && x < 3650 && z < -250 && z > -3650) {
    return ZONES[3]; // mountain
  }
  if (isInCityDistrict(x, z, mapId)) {
    const district = getCityDistrict(x, z);
    const labelMap: Record<CityDistrictKind, string> = {
      downtown: 'Neo Metropolis · Downtown',
      commercial: 'Neo Metropolis · Commercial',
      residential: 'Neo Metropolis · Residential',
      industrial: 'Neo Metropolis · Industrial',
      suburbs: 'Neo Metropolis · Suburbs',
    };
    return { ...ZONES[1], name: labelMap[district] };
  }
  if (z > 800 && z < 3200 && Math.abs(x) <= 950) {
    return ZONES[6]; // countryside
  }
  if (Math.abs(x - getNearestHighwayLine(x)) < 90 || Math.abs(z - getNearestHighwayLine(z)) < 90) {
    return ZONES[0]; // highway
  }
  if (x > 900 && z < -200) return ZONES[3];
  if (x > 900 && z >= -200) return ZONES[4];
  if (x < -900 && z > 350) return ZONES[5];
  return ZONES[0];
}

export interface RoadQuery {
  onRoad: boolean;
  roadHalfWidth: number;
  distFromCenter: number;
  surface: 'highway' | 'asphalt' | 'runway' | 'sand' | 'grass' | 'mountain' | 'gravel' | 'wood';
  roadElevation: number;
}

function distToSegment(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): number {
  const vx = bx - ax;
  const vz = bz - az;
  const wx = px - ax;
  const wz = pz - az;
  const lenSq = vx * vx + vz * vz;
  if (lenSq < 1e-6) return Math.hypot(wx, wz);
  const t = Math.max(0, Math.min(1, (wx * vx + wz * vz) / lenSq));
  const cx = ax + t * vx;
  const cz = az + t * vz;
  return Math.hypot(px - cx, pz - cz);
}

export interface RoadSegmentDef {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  halfWidth: number;
  type: 'highway' | 'asphalt' | 'runway';
  minX?: number;
  maxX?: number;
  minZ?: number;
  maxZ?: number;
}

export const ROAD_SEGMENTS: RoadSegmentDef[] = (
  [
    // City Hub Avenues (Zone A inner core)
    { ax: -780, az: -1050, bx: 780, bz: -1050, halfWidth: 13, type: 'asphalt' },
    { ax: -780, az: -1400, bx: 780, bz: -1400, halfWidth: 13, type: 'asphalt' },
    { ax: -780, az: -1750, bx: 780, bz: -1750, halfWidth: 13, type: 'asphalt' },
    { ax: -780, az: -2100, bx: 780, bz: -2100, halfWidth: 13, type: 'asphalt' },
    { ax: -350, az: -820, bx: -350, bz: -2250, halfWidth: 12, type: 'asphalt' },
    { ax: 350, az: -820, bx: 350, bz: -2250, halfWidth: 12, type: 'asphalt' },
    // Airport Runway (Zone Runway: 4.4km x 60m)
    { ax: -1400, az: 2000, bx: -1400, bz: -2400, halfWidth: 30, type: 'runway' },
    // Link Runway to Highway & Drift Arena
    { ax: -1400, az: 0, bx: -1400, bz: -1550, halfWidth: 14, type: 'asphalt' },
    { ax: -1400, az: -1550, bx: 0, bz: -1550, halfWidth: 13, type: 'asphalt' },
    // Coastal Boulevard (Zone D)
    { ax: 0, az: 900, bx: 1850, bz: 900, halfWidth: 14, type: 'asphalt' },
    { ax: 1850, az: 0, bx: 1850, bz: 2200, halfWidth: 14, type: 'asphalt' },
    // Desert Highway (Zone E)
    { ax: -1400, az: 1350, bx: -3400, bz: 1350, halfWidth: 14, type: 'highway' },
    { ax: -1800, az: 0, bx: -1800, bz: 2800, halfWidth: 14, type: 'highway' },
    // Countryside Roads (Zone F)
    { ax: -800, az: 1550, bx: 850, bz: 1550, halfWidth: 11, type: 'asphalt' },
    { ax: 600, az: 900, bx: 600, bz: 2400, halfWidth: 11, type: 'asphalt' },
    // Mountain Approach & Switchbacks (Zone C)
    { ax: 650, az: -1050, bx: 1500, bz: -1050, halfWidth: 12, type: 'asphalt' },
    { ax: 1500, az: -1050, bx: 2300, bz: -1450, halfWidth: 12, type: 'asphalt' },
    { ax: 2300, az: -1450, bx: 1650, bz: -1950, halfWidth: 12, type: 'asphalt' },
    { ax: 1650, az: -1950, bx: 1450, bz: -2500, halfWidth: 13, type: 'asphalt' },
    // Test Track Link
    { ax: 0, az: -2500, bx: 1450, bz: -2500, halfWidth: 15, type: 'highway' },
  ] satisfies RoadSegmentDef[]
).map((s) => {
  const pad = s.halfWidth + 64;
  return {
    ...s,
    minX: Math.min(s.ax, s.bx) - pad,
    maxX: Math.max(s.ax, s.bx) + pad,
    minZ: Math.min(s.az, s.bz) - pad,
    maxZ: Math.max(s.az, s.bz) + pad,
  };
});

export function queryRoad(
  x: number,
  z: number,
  mapId: MapId = 'horizon_valley',
): RoadQuery {
  if (mapId === 'tropical_jungle') {
    const roadX = getMapWindingRoadX(z, 'tropical_jungle');
    const slopeScale = getWindingRoadSlopeScale(z, 'tropical_jungle');
    const dCurve = Math.abs(x - roadX) / slopeScale;
    const dCross = Math.abs(z - Math.round(z / 3000) * 3000);
    const onBridge = queryWater(x, z, mapId).inWater && dCurve <= 11;
    if (dCurve <= 10.5 || dCross <= 10) {
      const dist = Math.min(dCurve, dCross);
      return {
        onRoad: true,
        roadHalfWidth: 10.5,
        distFromCenter: dist,
        surface: onBridge ? 'wood' : 'asphalt',
        roadElevation: getRawTerrainHeight(x, z, mapId),
      };
    }
    return {
      onRoad: false,
      roadHalfWidth: 10.5,
      distFromCenter: Math.min(dCurve, dCross),
      surface: 'grass',
      roadElevation: getRawTerrainHeight(x, z, mapId),
    };
  }

  if (mapId === 'desert_frontier') {
    // Main 100 km flat-out desert test straight (x=0, ±50km) + parallel strip at x=1200 + cross loop every 5km
    const dMain = Math.abs(x);
    const dParallel = Math.abs(x - 1200);
    const dCross = Math.abs(z - getNearestHighwayLine(z));
    const minD = Math.min(dMain, dParallel, dCross);
    const halfW = dMain <= 22 ? 22 : 16;
    const onRoad =
      (dMain <= 22 && Math.abs(z) <= 50500) ||
      (dParallel <= 16 && Math.abs(z) <= 50500) ||
      dCross <= 16;
    return {
      onRoad,
      roadHalfWidth: halfW,
      distFromCenter: minD,
      surface: onRoad ? 'highway' : 'sand',
      roadElevation: getRawTerrainHeight(x, z, mapId),
    };
  }

  if (mapId === 'alpine_coast') {
    const roadX = getMapWindingRoadX(z, 'alpine_coast');
    const slopeScale = getWindingRoadSlopeScale(z, 'alpine_coast');
    const dCoast = Math.abs(x - roadX) / slopeScale;
    const dBridge = Math.abs(z - Math.round(z / 3200) * 3200);
    const minD = Math.min(dCoast, dBridge);
    const onRoad = dCoast <= 13 || (dBridge <= 12 && x > -900 && x < 900);
    return {
      onRoad,
      roadHalfWidth: 13,
      distFromCenter: minD,
      surface: onRoad ? 'highway' : 'mountain',
      roadElevation: getRawTerrainHeight(x, z, mapId),
    };
  }

  if (mapId === 'mountain') {
    const roadX = getMapWindingRoadX(z, 'mountain');
    const dRoad = Math.abs(x - roadX) / getWindingRoadSlopeScale(z, 'mountain');
    const onRoad = dRoad <= 6.2;
    const onBridge = onRoad && queryWater(x, z, 'mountain').inWater;
    return {
      onRoad,
      roadHalfWidth: 6.2,
      distFromCenter: dRoad,
      surface: onBridge ? 'wood' : onRoad ? 'gravel' : 'mountain',
      roadElevation: getRawTerrainHeight(x, z, mapId),
    };
  }

  if (mapId === 'endless_cave') {
    const roadX = getMapWindingRoadX(z, 'endless_cave');
    const dRoad = Math.abs(x - roadX) / getWindingRoadSlopeScale(z, 'endless_cave');
    const onRoad = dRoad <= 10.5;
    return {
      onRoad,
      roadHalfWidth: 10.5,
      distFromCenter: dRoad,
      surface: onRoad ? 'highway' : 'gravel',
      roadElevation: getRawTerrainHeight(x, z, mapId),
    };
  }

  if (mapId === 'cosmic_frontier') {
    const cosmic = queryCosmicRoad(x, z);
    return {
      onRoad: cosmic.onRoad,
      roadHalfWidth: 16,
      distFromCenter: cosmic.distFromCenter,
      surface: cosmic.onRoad ? 'highway' : 'asphalt',
      roadElevation: cosmic.elevation,
    };
  }

  if (mapId === 'serpent_canyon') {
    const roadX = getMapWindingRoadX(z, 'serpent_canyon');
    const dRoad = Math.abs(x - roadX) / getWindingRoadSlopeScale(z, 'serpent_canyon');
    const onRoad = dRoad <= 12.5;
    return {
      onRoad,
      roadHalfWidth: 12.5,
      distFromCenter: dRoad,
      surface: onRoad ? 'asphalt' : 'sand',
      roadElevation: getSerpentCanyonElevation(z),
    };
  }

  if (mapId === 'neon_pass') {
    const roadX = getMapWindingRoadX(z, 'neon_pass');
    const dRoad = Math.abs(x - roadX) / getWindingRoadSlopeScale(z, 'neon_pass');
    const onRoad = dRoad <= 12.0;
    return {
      onRoad,
      roadHalfWidth: 12.0,
      distFromCenter: dRoad,
      surface: onRoad ? 'highway' : 'mountain',
      roadElevation: getNeonPassElevation(z),
    };
  }

  // Horizon Valley default analytical road network
  let minD = 99999;
  let bestWidth = 14;
  let bestSurface: RoadQuery['surface'] = 'grass';
  let onRoad = false;

  const nsDist = Math.abs(x - getNearestHighwayLine(x));
  if (nsDist <= 18) {
    minD = nsDist;
    bestWidth = 18;
    bestSurface = 'highway';
    onRoad = true;
  }

  const ewDist = Math.abs(z - getNearestHighwayLine(z));
  if (ewDist <= 16 && (!onRoad || ewDist < minD)) {
    minD = ewDist;
    bestWidth = 16;
    bestSurface = 'highway';
    onRoad = true;
  }

  // 100 km Metropolis Street Grid (every 250m avenue centerline inside City)
  if (!onRoad && isInCityDistrict(x, z, mapId)) {
    const modX = Math.abs(x - Math.round(x / CHUNK_SIZE) * CHUNK_SIZE);
    const modZ = Math.abs(z - Math.round(z / CHUNK_SIZE) * CHUNK_SIZE);
    const minAve = Math.min(modX, modZ);
    if (minAve <= 13) {
      minD = minAve;
      bestWidth = 13;
      bestSurface = 'asphalt';
      onRoad = true;
    }
  }

  // Test Track Ring
  const ringDist = Math.abs(Math.hypot(x - 1450, z + 2500) - 480);
  if (ringDist < 16 && (!onRoad || ringDist < minD)) {
    minD = ringDist;
    bestWidth = 16;
    bestSurface = 'highway';
    onRoad = true;
  }

  // Drift Arena Skidpad
  const driftPadDist = Math.hypot(x + 1400, z + 1550);
  if (driftPadDist < 220) {
    onRoad = true;
    bestSurface = 'asphalt';
    bestWidth = 220;
    minD = 0;
  }

  if (x > -3600 && x < 2400 && z > -2650 && z < 2900) {
    for (let i = 0; i < ROAD_SEGMENTS.length; i++) {
      const s = ROAD_SEGMENTS[i];
      if (x < s.minX! || x > s.maxX! || z < s.minZ! || z > s.maxZ!) continue;
      const d = distToSegment(x, z, s.ax, s.az, s.bx, s.bz);
      if (d <= s.halfWidth) {
        if (!onRoad || d < minD) {
          minD = d;
          bestWidth = s.halfWidth;
          bestSurface = s.type;
          onRoad = true;
        }
      }
    }
  }

  if (!onRoad) {
    if (x < -900 && z > 350) bestSurface = 'sand';
    else if (x > 900 && z < -200 && x < 3650 && z > -3650) bestSurface = 'mountain';
    else if (x > 2150 && z >= -200) bestSurface = 'sand';
    else if (isInCityDistrict(x, z, mapId)) bestSurface = 'asphalt';
    else bestSurface = 'grass';
  }

  return {
    onRoad,
    roadHalfWidth: bestWidth,
    distFromCenter: minD,
    surface: bestSurface,
    roadElevation: getRawTerrainHeight(x, z, mapId),
  };
}

function sinWrapped(v: number, freq: number): number {
  const period = (Math.PI * 2) / freq;
  const wrapped = ((v % period) + period) % period;
  return Math.sin(wrapped * freq);
}

function cosWrapped(v: number, freq: number): number {
  const period = (Math.PI * 2) / freq;
  const wrapped = ((v % period) + period) % period;
  return Math.cos(wrapped * freq);
}

export function getRawTerrainHeight(
  x: number,
  z: number,
  mapId: MapId = 'horizon_valley',
): number {
  if (mapId === 'tropical_jungle') {
    const roadX = getMapWindingRoadX(z, 'tropical_jungle');
    const perpX = Math.abs(x - roadX) / getWindingRoadSlopeScale(z, 'tropical_jungle');
    const distRoad = Math.min(perpX, Math.abs(z - Math.round(z / 3000) * 3000));
    // Carve terrain cleanly below the road deck inside the lane corridor so 40m triangles never poke through
    const bedDepth = distRoad <= 34 ? -0.75 : distRoad <= 54 ? -0.75 * (1 - (distRoad - 34) / 20) : 0;
    const clear = Math.min(1, Math.max(0, (distRoad - 64) / 72));
    const riverPeriod = 2400;
    const modZ = ((((z + 650) % riverPeriod) + riverPeriod) % riverPeriod) - riverPeriod * 0.5;
    const riverCurve = Math.sin(x * 0.003) * 65;
    const dRiver = Math.abs(modZ - riverCurve);
    if (dRiver < 42 && perpX > 15) {
      const bank = Math.min(1, Math.max(0, (42 - dRiver) / 14));
      return Math.min(bedDepth, -2.4 * bank);
    }
    const hills =
      sinWrapped(x, 0.0035) * cosWrapped(z, 0.003) * 14 +
      sinWrapped(x * 0.7 - z * 0.6, 0.008) * 5.5 +
      6;
    return bedDepth + Math.max(0, hills) * clear * clear;
  }

  if (mapId === 'desert_frontier') {
    const dMain = Math.abs(x);
    const dParallel = Math.abs(x - 1200);
    const dCross = Math.abs(z - getNearestHighwayLine(z));
    const distRoad = Math.min(dMain, dParallel, dCross);
    const bedDepth = distRoad <= 38 ? -0.65 : distRoad <= 58 ? -0.65 * (1 - (distRoad - 38) / 20) : 0;
    const clear = Math.min(1, Math.max(0, (distRoad - 66) / 76));
    const dunes =
      sinWrapped(x, 0.0042) * cosWrapped(z, 0.0032) * 10.5 +
      sinWrapped(x + z * 0.5, 0.009) * 3.8 +
      5.5;
    return bedDepth + Math.max(0, dunes) * clear * clear;
  }

  if (mapId === 'alpine_coast') {
    const roadX = getMapWindingRoadX(z, 'alpine_coast');
    const distCoast = Math.abs(x - roadX) / getWindingRoadSlopeScale(z, 'alpine_coast');
    const dBridge = Math.abs(z - Math.round(z / 3200) * 3200);
    const distRoad = Math.min(distCoast, dBridge);
    const bedDepth = distRoad <= 34 ? -0.75 : distRoad <= 54 ? -0.75 * (1 - (distRoad - 34) / 20) : 0;
    const clear = Math.min(1, Math.max(0, (distRoad - 64) / 76));
    const coastLine = 520 + Math.sin(z * 0.0014) * 140;
    if (x > coastLine - 40 && distRoad > 22) {
      const drop = Math.min(2.6, ((x - (coastLine - 40)) / 90) * 2.6);
      return Math.min(bedDepth, -drop * clear);
    }
    const westClimb = x < -140 ? Math.min(1, (-140 - x) / 600) : 0;
    const ridge =
      (sinWrapped(x, 0.0032) * cosWrapped(z, 0.0028) * 22 +
        sinWrapped(x - z, 0.008) * 8 +
        24) *
      westClimb;
    return bedDepth + Math.max(0, ridge) * clear * clear;
  }

  if (mapId === 'mountain') {
    const roadX = getMapWindingRoadX(z, 'mountain');
    const dRoad = Math.abs(x - roadX) / getWindingRoadSlopeScale(z, 'mountain');
    const climbY = getMountainClimbElevation(z);
    const streamPeriod = 1400;
    const modZ = ((((z + 350) % streamPeriod) + streamPeriod) % streamPeriod) - streamPeriod * 0.5;
    const streamCurve = Math.sin(x * 0.0042) * 42;
    const dStream = Math.abs(modZ - streamCurve);
    if (dStream < 26 && dRoad > 14) {
      const roadShoulderFade = Math.min(1, Math.max(0, (dRoad - 14) / 14));
      const bank = Math.min(1, Math.max(0, (26 - dStream) / 10));
      return climbY - 2.6 * bank * roadShoulderFade;
    }
    // Keep terrain cleanly below the curved mountain road so snow/rock never cuts across any lane
    if (dRoad <= 68) {
      return climbY - 0.9;
    }
    if (dRoad <= 88) {
      const shoulder = (dRoad - 68) / 20;
      return climbY - 0.9 * (1 - shoulder);
    }
    const t = Math.min(1, Math.max(0, (dRoad - 88) / 96));
    const clear = t * t * (3 - 2 * t);
    const ridge =
      Math.abs(sinWrapped(x - roadX * 0.4, 0.0024)) * 64 +
      cosWrapped(x * 0.75 + z * 0.5, 0.006) * 24 +
      18;
    return climbY + Math.max(0, ridge) * clear;
  }

  if (mapId === 'endless_cave') {
    const roadX = getMapWindingRoadX(z, 'endless_cave');
    const dRoad = Math.abs(x - roadX) / getWindingRoadSlopeScale(z, 'endless_cave');
    const floorY = getCaveFloorElevation(z);
    if (dRoad <= 66) {
      return floorY - 0.8;
    }
    if (dRoad <= 86) {
      return floorY - 0.8 * (1 - (dRoad - 66) / 20);
    }
    const rise = Math.min(36, (dRoad - 86) * 1.15);
    return floorY + rise;
  }

  if (mapId === 'cosmic_frontier') {
    const deckY = getCosmicDeckElevation(z);
    const dRoad = Math.abs(x - getCosmicRoadCenterX(z));
    if (dRoad <= 18.5) {
      return deckY - 0.25;
    }
    return deckY - Math.min(18, (dRoad - 18.5) * 1.4);
  }

  if (mapId === 'serpent_canyon') {
    const roadX = getMapWindingRoadX(z, 'serpent_canyon');
    const dRoad = Math.abs(x - roadX) / getWindingRoadSlopeScale(z, 'serpent_canyon');
    const elev = getSerpentCanyonElevation(z);
    if (dRoad <= 62) {
      return elev - 0.9;
    }
    if (dRoad <= 82) {
      return elev - 0.9 * (1 - (dRoad - 62) / 20);
    }
    const t = Math.min(1, Math.max(0, (dRoad - 82) / 80));
    const clear = t * t * (3 - 2 * t);
    const ridge = Math.abs(sinWrapped(x - roadX * 0.5, 0.0052)) * 28 + 10;
    return elev + ridge * clear;
  }

  if (mapId === 'neon_pass') {
    const roadX = getMapWindingRoadX(z, 'neon_pass');
    const dRoad = Math.abs(x - roadX) / getWindingRoadSlopeScale(z, 'neon_pass');
    const elev = getNeonPassElevation(z);
    if (dRoad <= 62) {
      return elev - 0.9;
    }
    if (dRoad <= 82) {
      return elev - 0.9 * (1 - (dRoad - 62) / 20);
    }
    const t = Math.min(1, Math.max(0, (dRoad - 82) / 80));
    const clear = t * t * (3 - 2 * t);
    const cliff = Math.abs(cosWrapped(x * 0.8 + z * 0.35, 0.0046)) * 34 + 12;
    return elev + cliff * clear;
  }

  // Horizon Valley heightfield — O(1) flat fast-path inside 999 km Metropolis interior
  if (
    x > -49800 &&
    x < 49800 &&
    z < -700 &&
    z > -999400 &&
    !(x > 900 && x < 3800 && z > -3800 && z < -250)
  ) {
    return 0;
  }

  let h = 0;

  const distToHwyX = Math.abs(x - getNearestHighwayLine(x));
  const distToHwyZ = Math.abs(z - getNearestHighwayLine(z));
  const hwyClearX = Math.min(1, Math.max(0, (distToHwyX - 70) / 85));
  const hwyClearZ = Math.min(1, Math.max(0, (distToHwyZ - 70) / 85));
  let roadClearAll = hwyClearX * hwyClearZ;

  if (roadClearAll > 0.001 && Math.abs(x) < 3800 && Math.abs(z) < 3000) {
    for (let i = 0; i < ROAD_SEGMENTS.length; i++) {
      const s = ROAD_SEGMENTS[i];
      if (x < s.minX! || x > s.maxX! || z < s.minZ! || z > s.maxZ!) continue;
      const d = distToSegment(x, z, s.ax, s.az, s.bx, s.bz);
      const shoulderInner = s.halfWidth + 14;
      if (d < shoulderInner + 45) {
        const c = Math.min(1, Math.max(0, (d - shoulderInner) / 45));
        if (c < roadClearAll) roadClearAll = c;
      }
    }
  }

  // Smooth flat mask across the 999 km Neo Metropolis
  let cityClear = 1;
  if (Math.abs(x) < 50400 && z < -300 && z > -1000000) {
    const inRunway = x > -1760 && x < -1040 && z > -2650 && z < 2100;
    const inAlpine = x > 900 && x < 3650 && z > -3650 && z < -250;
    if (!inRunway && !inAlpine) {
      const edgeX = Math.max(0, (Math.abs(x) - 49900) / 500);
      const edgeZTop = Math.max(0, (-999500 - z) / 500);
      const edgeZBot = Math.max(0, (z + 700) / 400);
      cityClear = Math.min(1, Math.max(edgeX, edgeZTop, edgeZBot));
    }
  }

  // Mountain Zone C
  if (x > 950 && x < 3800 && z < -300 && z > -3800) {
    const mx = Math.min(1, (x - 950) / 900) * Math.min(1, (3800 - x) / 600);
    const mz = Math.min(1, (-300 - z) / 900) * Math.min(1, (z + 3800) / 600);
    const mask = Math.max(0, mx * mz);
    const wave =
      sinWrapped(x, 0.0028) * cosWrapped(z, 0.0028) * 26 +
      sinWrapped(x * 0.6 + z * 0.4, 0.01) * 9 +
      22;
    const testTrackDist = Math.hypot(x - 1450, z + 2500);
    const trackFlatten = Math.min(1, Math.max(0, (testTrackDist - 540) / 260));
    h += Math.max(0, wave) * mask * trackFlatten * roadClearAll;
  }

  // Desert rolling dunes (Southwest)
  if (x < -1050 && z > 450) {
    const dx = (-1050 - x) / 600;
    const dz = (z - 450) / 600;
    const mask = Math.min(1, dx) * Math.min(1, dz);
    h +=
      (sinWrapped(x, 0.004) * cosWrapped(z, 0.0035) * 7.5 + 3.5) *
      mask *
      roadClearAll *
      cityClear;
  }

  // Countryside gentle hills (South)
  if (Math.abs(x) < 950 && z > 950) {
    const dz = Math.min(1, (z - 950) / 400);
    h += sinWrapped(x, 0.003) * sinWrapped(z, 0.003) * 4.5 * dz * roadClearAll;
  }

  // Infinite outer frontier rolling terrain (flattened cleanly over 100km Metropolis & highways)
  const outerDist = Math.max(Math.abs(x), Math.abs(z));
  if (outerDist > 3400 && !(x > 2050 && z >= -200)) {
    const outerMask = Math.min(1, (outerDist - 3400) / 900);
    const roll =
      sinWrapped(x, 0.0022) * cosWrapped(z, 0.0022) * 14 +
      sinWrapped(x + z, 0.0045) * 6 +
      6;
    h += Math.max(0, roll) * outerMask * roadClearAll * cityClear;
  }

  // Coastal beach slope
  if (x > 2200 && z >= -200) {
    const drop = Math.min(0.45, (x - 2200) / 360);
    h -= drop * roadClearAll;
  }

  // Horizon Grand River carved riverbed (bridges stay level at y=0 while off-bridge dips cleanly to -4.2m)
  const dRiver = Math.abs(z - getHorizonRiverCenterZ(x));
  if (dRiver < 96 && !isHorizonRiverBridge(x, z)) {
    const bridgePad =
      Math.min(
        Math.abs(x - getNearestHighwayLine(x)) - 22,
        Math.abs(x + 1400) - 34,
        Math.abs(x - 1850) - 18,
        Math.abs(x + 1800) - 18,
      );
    const bridgeFade = Math.min(1, Math.max(0, bridgePad / 18));
    const bankDepth = Math.min(1, Math.max(0, (96 - dRiver) / 28));
    const carvedDepth = -1.95 * bankDepth * bridgeFade;
    h = Math.min(h, carvedDepth);
  }

  return h;
}

/**
 * Exact barycentric triangle interpolation on the 40m world terrain mesh lattice.
 * Matches PlaneGeometry(2400, 2400, 60, 60) rotated -PI/2 triangle winding 1:1.
 */
export function getGroundHeight(
  x: number,
  z: number,
  mapId: MapId = 'horizon_valley',
): number {
  // Exact analytical deck elevation on elevated winding highways so the 10m-sampled road ribbon
  // and vehicle ground contact match to the millimeter (never sinking beneath 40m terrain triangles).
  if (mapId === 'cosmic_frontier') {
    if (Math.abs(x - getCosmicRoadCenterX(z)) <= 18.5) {
      return getCosmicDeckElevation(z);
    }
    return getRawTerrainHeight(x, z, 'cosmic_frontier');
  }
  if (mapId === 'tropical_jungle') {
    const roadX = getMapWindingRoadX(z, 'tropical_jungle');
    const perpX = Math.abs(x - roadX) / getWindingRoadSlopeScale(z, 'tropical_jungle');
    const distRoad = Math.min(perpX, Math.abs(z - Math.round(z / 3000) * 3000));
    if (distRoad <= 28) return 0;
  }
  if (mapId === 'alpine_coast') {
    const roadX = getMapWindingRoadX(z, 'alpine_coast');
    const distCoast = Math.abs(x - roadX) / getWindingRoadSlopeScale(z, 'alpine_coast');
    const dBridge = Math.abs(z - Math.round(z / 3200) * 3200);
    if (Math.min(distCoast, dBridge) <= 28) return 0;
  }
  if (mapId === 'desert_frontier') {
    const dMain = Math.abs(x);
    const dParallel = Math.abs(x - 1200);
    const dCross = Math.abs(z - getNearestHighwayLine(z));
    if (Math.min(dMain, dParallel, dCross) <= 32) return 0;
  }
  if (mapId === 'mountain' && Math.abs(x - getMapWindingRoadX(z, 'mountain')) <= 14.5 * getWindingRoadSlopeScale(z, 'mountain')) {
    return getMountainClimbElevation(z);
  }
  if (mapId === 'endless_cave' && Math.abs(x - getMapWindingRoadX(z, 'endless_cave')) <= 22.0 * getWindingRoadSlopeScale(z, 'endless_cave')) {
    return getCaveFloorElevation(z);
  }
  if (mapId === 'serpent_canyon' && Math.abs(x - getMapWindingRoadX(z, 'serpent_canyon')) <= 21.5 * getWindingRoadSlopeScale(z, 'serpent_canyon')) {
    return getSerpentCanyonElevation(z);
  }
  if (mapId === 'neon_pass' && Math.abs(x - getMapWindingRoadX(z, 'neon_pass')) <= 21.0 * getWindingRoadSlopeScale(z, 'neon_pass')) {
    return getNeonPassElevation(z);
  }
  if (
    mapId === 'horizon_valley' &&
    x > -49760 &&
    x < 49760 &&
    z < -740 &&
    z > -999360 &&
    !(x > 860 && x < 3840 && z > -3840 && z < -210)
  ) {
    return 0;
  }
  const S = TERRAIN_CELL_SIZE;
  const cx = Math.floor(x / S);
  const cz = Math.floor(z / S);
  const x0 = cx * S;
  const z0 = cz * S;
  const u = (x - x0) / S;
  const v = (z - z0) / S;

  const h01 = getRawTerrainHeight(x0, z0 + S, mapId);
  const h10 = getRawTerrainHeight(x0 + S, z0, mapId);

  if (u + v <= 1) {
    const h00 = getRawTerrainHeight(x0, z0, mapId);
    return h00 + u * (h10 - h00) + v * (h01 - h00);
  } else {
    const h11 = getRawTerrainHeight(x0 + S, z0 + S, mapId);
    return h11 + (1 - u) * (h01 - h11) + (1 - v) * (h10 - h11);
  }
}

export function getGroundNormal(
  x: number,
  z: number,
  mapId: MapId = 'horizon_valley',
): { nx: number; ny: number; nz: number } {
  if (
    mapId === 'horizon_valley' &&
    x > -49760 &&
    x < 49760 &&
    z < -740 &&
    z > -999360 &&
    !(x > 860 && x < 3840 && z > -3840 && z < -210)
  ) {
    return { nx: 0, ny: 1, nz: 0 };
  }
  const eps = 2.0;
  const hL = getRawTerrainHeight(x - eps, z, mapId);
  const hR = getRawTerrainHeight(x + eps, z, mapId);
  const hD = getRawTerrainHeight(x, z - eps, mapId);
  const hU = getRawTerrainHeight(x, z + eps, mapId);
  const nx = hL - hR;
  const nz = hD - hU;
  const ny = 2 * eps;
  const len = Math.hypot(nx, ny, nz) || 1;
  return { nx: nx / len, ny: ny / len, nz: nz / len };
}
