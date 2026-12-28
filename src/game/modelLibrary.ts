import { MapId } from './types';
import { getNearestHighwayLine } from './worldData';

export type ModelCategoryId =
  | 'human_sports'
  | 'cars_motorsports'
  | 'trains_aircraft'
  | 'extreme_speed';

export type ModelVisualArchetype =
  | 'human_walk'
  | 'human_run'
  | 'cyclist'
  | 'motorcycle'
  | 'city_car'
  | 'sports_car'
  | 'supercar'
  | 'experimental_car'
  | 'high_speed_train'
  | 'maglev_train'
  | 'prop_plane'
  | 'commercial_jet'
  | 'fighter_jet'
  | 'hypersonic_jet'
  | 'rocket'
  | 'spacecraft'
  | 'reentry_capsule'
  | 'space_probe'
  | 'ultra_object';

export interface SpeedModelDefinition {
  id: string;
  name: string;
  category: ModelCategoryId;
  speedKmh: number;
  archetype: ModelVisualArchetype;
  primaryHex: string;
  accentHex: string;
  lengthM: number;
  widthM: number;
  heightM: number;
  groundClearanceM: number;
  description: string;
}

export const MODEL_CATEGORIES: { id: ModelCategoryId | 'all'; label: string }[] = [
  { id: 'all', label: 'All (35)' },
  { id: 'human_sports', label: 'Human & Sports' },
  { id: 'cars_motorsports', label: 'Cars & Motors' },
  { id: 'trains_aircraft', label: 'Trains & Air' },
  { id: 'extreme_speed', label: 'Extreme Speed' },
];

export const SPEED_OF_SOUND_KMH = 1235;

export function kmhToMach(speedKmh: number): number {
  return speedKmh / SPEED_OF_SOUND_KMH;
}

export const SPEED_MODEL_LIBRARY: SpeedModelDefinition[] = [
  // A. HUMAN & SPORTS
  {
    id: 'walking_human',
    name: 'Walking Human',
    category: 'human_sports',
    speedKmh: 5,
    archetype: 'human_walk',
    primaryHex: '#60a5fa',
    accentHex: '#f8fafc',
    lengthM: 0.7,
    widthM: 0.6,
    heightM: 1.75,
    groundClearanceM: 0,
    description: 'Relaxed brisk pedestrian pace along the roadside lane.',
  },
  {
    id: 'running_human',
    name: 'Running Human',
    category: 'human_sports',
    speedKmh: 15,
    archetype: 'human_run',
    primaryHex: '#34d399',
    accentHex: '#ecfdf5',
    lengthM: 0.8,
    widthM: 0.65,
    heightM: 1.75,
    groundClearanceM: 0,
    description: 'Endurance jogger stride with full arm and leg cadence.',
  },
  {
    id: 'pro_sprinter',
    name: 'Professional Sprinter',
    category: 'human_sports',
    speedKmh: 36,
    archetype: 'human_run',
    primaryHex: '#f59e0b',
    accentHex: '#fef3c7',
    lengthM: 0.9,
    widthM: 0.65,
    heightM: 1.78,
    groundClearanceM: 0,
    description: 'Olympic track sprinter leaning forward at peak 10 m/s burst.',
  },
  {
    id: 'racing_cyclist',
    name: 'Racing Cyclist',
    category: 'human_sports',
    speedKmh: 70,
    archetype: 'cyclist',
    primaryHex: '#ef4444',
    accentHex: '#f8fafc',
    lengthM: 1.85,
    widthM: 0.55,
    heightM: 1.48,
    groundClearanceM: 0,
    description: 'Aerodynamic carbon road bike with tucked peloton descent.',
  },
  {
    id: 'downhill_speed_skater',
    name: 'Aero Speed Luge',
    category: 'human_sports',
    speedKmh: 110,
    archetype: 'city_car',
    primaryHex: '#fb923c',
    accentHex: '#18181b',
    lengthM: 2.3,
    widthM: 0.9,
    heightM: 0.75,
    groundClearanceM: 0.02,
    description: 'Streamlined gravity street luge hugging the asphalt.',
  },
  {
    id: 'moto_racer',
    name: 'Pro Motorcycle Racer',
    category: 'human_sports',
    speedKmh: 250,
    archetype: 'motorcycle',
    primaryHex: '#dc2626',
    accentHex: '#e2e8f0',
    lengthM: 2.15,
    widthM: 0.72,
    heightM: 1.25,
    groundClearanceM: 0,
    description: 'Superbike factory racer tucked cleanly behind the windscreen.',
  },
  {
    id: 'super_human',
    name: 'Super human',
    category: 'human_sports',
    speedKmh: 100000,
    archetype: 'human_run',
    primaryHex: '#38bdf8',
    accentHex: '#f59e0b',
    lengthM: 0.95,
    widthM: 0.72,
    heightM: 1.85,
    groundClearanceM: 0,
    description: 'Ascended 100,000 km/h human runner exhibiting relativistic slow-motion limb cadence.',
  },

  // B. CARS & MOTORSPORTS
  {
    id: 'city_car',
    name: 'City Car',
    category: 'cars_motorsports',
    speedKmh: 60,
    archetype: 'city_car',
    primaryHex: '#94a3b8',
    accentHex: '#1e293b',
    lengthM: 4.1,
    widthM: 1.8,
    heightM: 1.45,
    groundClearanceM: 0,
    description: 'Compact urban commuter cruising cleanly at highway patrol pace.',
  },
  {
    id: 'sports_car',
    name: 'Sports Car',
    category: 'cars_motorsports',
    speedKmh: 150,
    archetype: 'sports_car',
    primaryHex: '#3b82f6',
    accentHex: '#f8fafc',
    lengthM: 4.45,
    widthM: 1.92,
    heightM: 1.28,
    groundClearanceM: 0,
    description: 'Twin-turbo rear-drive coupe built for rapid highway pulls.',
  },
  {
    id: 'supercar',
    name: 'Supercar',
    category: 'cars_motorsports',
    speedKmh: 300,
    archetype: 'supercar',
    primaryHex: '#eab308',
    accentHex: '#18181b',
    lengthM: 4.65,
    widthM: 2.02,
    heightM: 1.18,
    groundClearanceM: 0,
    description: 'Mid-engine V10 wedge machine slicing through clean air.',
  },
  {
    id: 'hypercar',
    name: 'Hypercar',
    category: 'cars_motorsports',
    speedKmh: 450,
    archetype: 'supercar',
    primaryHex: '#f97316',
    accentHex: '#0f172a',
    lengthM: 4.8,
    widthM: 2.08,
    heightM: 1.14,
    groundClearanceM: 0,
    description: 'Quad-turbo carbon hypercar pushing aerodynamic downforce limits.',
  },
  {
    id: 'high_speed_race_car',
    name: 'High-speed Racing Car',
    category: 'cars_motorsports',
    speedKmh: 500,
    archetype: 'experimental_car',
    primaryHex: '#ec4899',
    accentHex: '#f8fafc',
    lengthM: 5.1,
    widthM: 2.05,
    heightM: 1.05,
    groundClearanceM: 0,
    description: 'Le Mans prototype endurance racer with tall shark fin and wing.',
  },
  {
    id: 'top_fuel_dragster',
    name: 'Top Fuel Dragster',
    category: 'cars_motorsports',
    speedKmh: 540,
    archetype: 'experimental_car',
    primaryHex: '#a855f7',
    accentHex: '#facc15',
    lengthM: 7.4,
    widthM: 1.5,
    heightM: 1.25,
    groundClearanceM: 0,
    description: 'Long-wheelbase nitromethane rail with giant rear slicks & wing.',
  },
  {
    id: 'land_speed_jet_car',
    name: 'Land Speed Jet Car',
    category: 'cars_motorsports',
    speedKmh: 760,
    archetype: 'experimental_car',
    primaryHex: '#38bdf8',
    accentHex: '#f97316',
    lengthM: 8.6,
    widthM: 2.1,
    heightM: 1.35,
    groundClearanceM: 0,
    description: 'Afterburning salt-flat dart engineered for subsonic ground runs.',
  },
  {
    id: 'experimental_speed_car',
    name: 'Experimental Speed Car',
    category: 'cars_motorsports',
    speedKmh: 1000,
    archetype: 'experimental_car',
    primaryHex: '#22d3ee',
    accentHex: '#f43f5e',
    lengthM: 9.8,
    widthM: 2.2,
    heightM: 1.45,
    groundClearanceM: 0,
    description: 'Rocket-assisted Mach-chasing land speed needle on solid alloy wheels.',
  },

  // C. TRAINS & AIRCRAFT
  {
    id: 'high_speed_train',
    name: 'High-speed Train',
    category: 'trains_aircraft',
    speedKmh: 350,
    archetype: 'high_speed_train',
    primaryHex: '#f8fafc',
    accentHex: '#2563eb',
    lengthM: 28.0,
    widthM: 2.95,
    heightM: 3.6,
    groundClearanceM: 0.15,
    description: 'Streamlined multi-car bullet express gliding along the track edge.',
  },
  {
    id: 'propeller_aircraft',
    name: 'Propeller Aircraft',
    category: 'trains_aircraft',
    speedKmh: 500,
    archetype: 'prop_plane',
    primaryHex: '#dc2626',
    accentHex: '#fef08a',
    lengthM: 9.4,
    widthM: 10.6,
    heightM: 2.8,
    groundClearanceM: 3.8,
    description: 'High-output turboprop race plane buzzing at low altitude.',
  },
  {
    id: 'maglev_train',
    name: 'Maglev Train',
    category: 'trains_aircraft',
    speedKmh: 600,
    archetype: 'maglev_train',
    primaryHex: '#e2e8f0',
    accentHex: '#06b6d4',
    lengthM: 30.0,
    widthM: 2.9,
    heightM: 3.4,
    groundClearanceM: 0.35,
    description: 'Magnetically levitated duckbill bullet skimming friction-free.',
  },
  {
    id: 'commercial_jet',
    name: 'Commercial Jet',
    category: 'trains_aircraft',
    speedKmh: 900,
    archetype: 'commercial_jet',
    primaryHex: '#f1f5f9',
    accentHex: '#0284c7',
    lengthM: 22.0,
    widthM: 20.5,
    heightM: 5.5,
    groundClearanceM: 7.5,
    description: 'Twin-turbofan widebody airliner flying low over the straightaway.',
  },
  {
    id: 'fighter_jet',
    name: 'Fighter Jet',
    category: 'trains_aircraft',
    speedKmh: 2000,
    archetype: 'fighter_jet',
    primaryHex: '#64748b',
    accentHex: '#f97316',
    lengthM: 15.2,
    widthM: 10.4,
    heightM: 4.1,
    groundClearanceM: 5.2,
    description: 'Twin-tail supersonic interceptor cracking continuous Mach cones.',
  },
  {
    id: 'supersonic_aircraft',
    name: 'Supersonic Aircraft',
    category: 'trains_aircraft',
    speedKmh: 2500,
    archetype: 'hypersonic_jet',
    primaryHex: '#e2e8f0',
    accentHex: '#ef4444',
    lengthM: 21.0,
    widthM: 11.2,
    heightM: 4.2,
    groundClearanceM: 5.8,
    description: 'Ogival delta-wing Mach 2+ cruiser with twin afterburner plumes.',
  },
  {
    id: 'hypersonic_aircraft',
    name: 'Hypersonic Aircraft',
    category: 'trains_aircraft',
    speedKmh: 6000,
    archetype: 'hypersonic_jet',
    primaryHex: '#0f172a',
    accentHex: '#38bdf8',
    lengthM: 18.0,
    widthM: 8.6,
    heightM: 3.2,
    groundClearanceM: 6.2,
    description: 'Black-titanium Mach 5 waverider glowing with atmospheric ion slipstream.',
  },

  // D. EXTREME SPEED
  {
    id: 'sound_speed_ref',
    name: 'Sound Speed (Mach 1)',
    category: 'extreme_speed',
    speedKmh: 1235,
    archetype: 'fighter_jet',
    primaryHex: '#38bdf8',
    accentHex: '#ffffff',
    lengthM: 12.0,
    widthM: 7.4,
    heightM: 3.2,
    groundClearanceM: 4.0,
    description: 'Exact Mach 1 acoustic barrier dart demonstrating shockwave onset.',
  },
  {
    id: 'mach2_reference',
    name: 'Mach 2 Reference',
    category: 'extreme_speed',
    speedKmh: 2470,
    archetype: 'hypersonic_jet',
    primaryHex: '#818cf8',
    accentHex: '#f8fafc',
    lengthM: 13.5,
    widthM: 7.2,
    heightM: 3.0,
    groundClearanceM: 4.6,
    description: 'Double speed of sound aerodynamic reference dart.',
  },
  {
    id: 'scramjet_testbed',
    name: 'Scramjet Testbed',
    category: 'extreme_speed',
    speedKmh: 7200,
    archetype: 'hypersonic_jet',
    primaryHex: '#1e293b',
    accentHex: '#f59e0b',
    lengthM: 14.5,
    widthM: 6.8,
    heightM: 2.8,
    groundClearanceM: 5.2,
    description: 'Mach 5.8 air-breathing scramjet demonstrator.',
  },
  {
    id: 'high_speed_rocket',
    name: 'High-speed Rocket',
    category: 'extreme_speed',
    speedKmh: 10000,
    archetype: 'rocket',
    primaryHex: '#f8fafc',
    accentHex: '#f97316',
    lengthM: 18.0,
    widthM: 3.4,
    heightM: 3.4,
    groundClearanceM: 5.0,
    description: 'High-thrust solid-booster rocket tearing past at Mach 8.1.',
  },
  {
    id: 'orbital_spacecraft',
    name: 'Orbital Spacecraft',
    category: 'extreme_speed',
    speedKmh: 28000,
    archetype: 'spacecraft',
    primaryHex: '#e2e8f0',
    accentHex: '#1e293b',
    lengthM: 16.5,
    widthM: 11.5,
    heightM: 4.4,
    groundClearanceM: 6.4,
    description: 'Low Earth Orbit winged spaceplane traveling at 7.78 km/s.',
  },
  {
    id: 'space_reentry_vehicle',
    name: 'Space Reentry Vehicle',
    category: 'extreme_speed',
    speedKmh: 36000,
    archetype: 'reentry_capsule',
    primaryHex: '#475569',
    accentHex: '#fb923c',
    lengthM: 5.8,
    widthM: 4.4,
    heightM: 4.4,
    groundClearanceM: 4.8,
    description: 'Blunt heat-shield capsule encased in incandescent plasma bow shock.',
  },
  {
    id: 'escape_velocity_probe',
    name: 'Escape Velocity Craft',
    category: 'extreme_speed',
    speedKmh: 40320,
    archetype: 'rocket',
    primaryHex: '#cbd5e1',
    accentHex: '#38bdf8',
    lengthM: 15.0,
    widthM: 3.8,
    heightM: 3.8,
    groundClearanceM: 5.6,
    description: '11.2 km/s Earth gravity-well escape booster stage.',
  },
  {
    id: 'earth_orbital_velocity',
    name: 'Earth Orbital Speed Ref',
    category: 'extreme_speed',
    speedKmh: 107000,
    archetype: 'ultra_object',
    primaryHex: '#38bdf8',
    accentHex: '#22d3ee',
    lengthM: 8.5,
    widthM: 4.2,
    heightM: 4.2,
    groundClearanceM: 5.2,
    description: 'Earth heliocentric orbital speed (~29.7 km/s) plasma marker.',
  },
  {
    id: 'meteoroid_reference',
    name: 'Solar Meteoroid',
    category: 'extreme_speed',
    speedKmh: 180000,
    archetype: 'reentry_capsule',
    primaryHex: '#78350f',
    accentHex: '#facc15',
    lengthM: 6.4,
    widthM: 4.8,
    heightM: 4.8,
    groundClearanceM: 5.4,
    description: '50 km/s hypervelocity fireball streaking across the corridor.',
  },
  {
    id: 'high_speed_space_probe',
    name: 'High-speed Space Probe',
    category: 'extreme_speed',
    speedKmh: 250000,
    archetype: 'space_probe',
    primaryHex: '#f59e0b',
    accentHex: '#38bdf8',
    lengthM: 6.8,
    widthM: 9.2,
    heightM: 3.2,
    groundClearanceM: 5.8,
    description: 'Solar-sail deep-space explorer with gold thermal shield and high-gain dish.',
  },
  {
    id: 'extreme_space_probe',
    name: 'Extreme Space Probe',
    category: 'extreme_speed',
    speedKmh: 400000,
    archetype: 'space_probe',
    primaryHex: '#fbbf24',
    accentHex: '#a855f7',
    lengthM: 7.4,
    widthM: 10.4,
    heightM: 3.4,
    groundClearanceM: 6.0,
    description: 'Ion-accelerated heliophysics probe crossing at 111 km/s.',
  },
  {
    id: 'solar_system_speed_ref',
    name: 'Solar Galactic Orbit Ref',
    category: 'extreme_speed',
    speedKmh: 828000,
    archetype: 'ultra_object',
    primaryHex: '#c084fc',
    accentHex: '#38bdf8',
    lengthM: 9.2,
    widthM: 4.6,
    heightM: 4.6,
    groundClearanceM: 5.8,
    description: '230 km/s galactic rotation speed of the Solar System.',
  },
  {
    id: 'ultra_speed_object',
    name: 'Ultra-speed Object',
    category: 'extreme_speed',
    speedKmh: 1000000,
    archetype: 'ultra_object',
    primaryHex: '#f43f5e',
    accentHex: '#fde047',
    lengthM: 11.0,
    widthM: 5.0,
    heightM: 5.0,
    groundClearanceM: 5.8,
    description: '1,000,000 km/h (277.8 km/s) relativistic benchmark spear.',
  },
];

/**
 * Allows future scripts/extensions to add custom Speed Visualization models cleanly.
 */
export function registerCustomSpeedModel(model: SpeedModelDefinition): void {
  const existingIdx = SPEED_MODEL_LIBRARY.findIndex((m) => m.id === model.id);
  if (existingIdx >= 0) {
    SPEED_MODEL_LIBRARY[existingIdx] = model;
  } else {
    SPEED_MODEL_LIBRARY.push(model);
  }
}

export function getSpeedModelById(id: string): SpeedModelDefinition | undefined {
  return SPEED_MODEL_LIBRARY.find((m) => m.id === id);
}

export interface StraightRoadContext {
  isStraight: boolean;
  axis: 'ns' | 'ew';
  spineCoord: number;
  dirSign: 1 | -1; // travel sign along axis (+1 or -1)
  heading: number; // world heading matching travel direction (0 = -Z, PI = +Z, -PI/2 = +X, PI/2 = -X)
  perpSign: 1 | -1;
  roadHalfWidth: number;
}

/**
 * Computes uniform visual scale so wide aircraft/spacecraft fit strictly within asphalt width.
 */
export function computeConstrainedModelScale(modelWidthM: number, roadHalfWidth: number): number {
  const maxAllowedFullWidth = Math.max(2.6, roadHalfWidth * 0.88);
  return Math.min(1, maxAllowedFullWidth / Math.max(0.4, modelWidthM));
}

/**
 * Computes lateral lane offset strictly inside asphalt edges (zero overhang onto grass/shoulders).
 */
export function computeConstrainedModelLaneOffset(
  slotIndex: number,
  roadHalfWidth: number,
  halfVisualWidth: number,
  preferredOffset?: number,
): number {
  const maxCenterOffset = Math.max(0.5, roadHalfWidth - halfVisualWidth - 0.55);
  const candidatePool = [4.6, -4.6, 8.2, -8.2, 11.6, -11.6, 2.8, -2.8, 0];
  const raw =
    preferredOffset !== undefined
      ? preferredOffset
      : candidatePool[((slotIndex % candidatePool.length) + candidatePool.length) % candidatePool.length];
  return Math.max(-maxCenterOffset, Math.min(maxCenterOffset, raw));
}

/**
 * Validates whether coordinates lie on a genuine straight highway segment.
 * Curved/winding maps ('tropical_jungle', 'alpine_coast', 'mountain') ALWAYS return isStraight = false
 * so Speed Visualization models only spawn on true straight corridors.
 */
export function detectStraightRoadContext(
  x: number,
  z: number,
  playerHeading: number,
  mapId: MapId = 'horizon_valley',
): StraightRoadContext {
  // Winding mountain/jungle pass maps are curved by design
  if (mapId === 'tropical_jungle' || mapId === 'alpine_coast' || mapId === 'mountain') {
    return {
      isStraight: false,
      axis: 'ns',
      spineCoord: 0,
      dirSign: -1,
      heading: 0,
      perpSign: 1,
      roadHalfWidth: 11,
    };
  }

  const fwdX = -Math.sin(playerHeading);
  const fwdZ = -Math.cos(playerHeading);

  if (mapId === 'desert_frontier') {
    const d0 = Math.abs(x);
    const d1200 = Math.abs(x - 1200);
    const nearestEw = getNearestHighwayLine(z);
    const dEw = Math.abs(z - nearestEw);

    const bestNsDist = Math.min(d0, d1200);
    const bestNsSpine = d0 <= d1200 ? 0 : 1200;

    if (bestNsDist > 42 && dEw > 42) {
      return {
        isStraight: false,
        axis: 'ns',
        spineCoord: bestNsSpine,
        dirSign: -1,
        heading: 0,
        perpSign: 1,
        roadHalfWidth: 16,
      };
    }

    if (bestNsDist <= dEw) {
      const dirSign: 1 | -1 = fwdZ >= 0 ? 1 : -1;
      const heading = dirSign === -1 ? 0 : Math.PI;
      return {
        isStraight: true,
        axis: 'ns',
        spineCoord: bestNsSpine,
        dirSign,
        heading,
        perpSign: 1,
        roadHalfWidth: bestNsSpine === 0 ? 22 : 16,
      };
    } else {
      const dirSign: 1 | -1 = fwdX >= 0 ? 1 : -1;
      const heading = dirSign === 1 ? -Math.PI * 0.5 : Math.PI * 0.5;
      return {
        isStraight: true,
        axis: 'ew',
        spineCoord: nearestEw,
        dirSign,
        heading,
        perpSign: 1,
        roadHalfWidth: 16,
      };
    }
  }

  // Horizon Valley: Straight 5 km N-S & E-W expressway grid + Proving Runway (-1400)
  const nearestNs = getNearestHighwayLine(x);
  const nearestEw = getNearestHighwayLine(z);
  const dNs = Math.abs(x - nearestNs);
  const dEw = Math.abs(z - nearestEw);
  const onRunway = Math.abs(x + 1400) <= 45 && z >= -2450 && z <= 2050;

  if (onRunway) {
    const dirSign: 1 | -1 = fwdZ >= 0 ? 1 : -1;
    const heading = dirSign === -1 ? 0 : Math.PI;
    return {
      isStraight: true,
      axis: 'ns',
      spineCoord: -1400,
      dirSign,
      heading,
      perpSign: 1,
      roadHalfWidth: 30,
    };
  }

  // Exclude coastal curves / drift skidpad / circular ring
  if (Math.hypot(x + 1400, z + 1550) < 235) {
    return {
      isStraight: false,
      axis: 'ns',
      spineCoord: 0,
      dirSign: -1,
      heading: 0,
      perpSign: 1,
      roadHalfWidth: 16,
    };
  }

  if (dNs > 46 && dEw > 46) {
    return {
      isStraight: false,
      axis: 'ns',
      spineCoord: nearestNs,
      dirSign: -1,
      heading: 0,
      perpSign: 1,
      roadHalfWidth: 16,
    };
  }

  if (dNs <= dEw) {
    const dirSign: 1 | -1 = fwdZ >= 0 ? 1 : -1;
    const heading = dirSign === -1 ? 0 : Math.PI;
    return {
      isStraight: true,
      axis: 'ns',
      spineCoord: nearestNs,
      dirSign,
      heading,
      perpSign: 1,
      roadHalfWidth: 18,
    };
  } else {
    const dirSign: 1 | -1 = fwdX >= 0 ? 1 : -1;
    const heading = dirSign === 1 ? -Math.PI * 0.5 : Math.PI * 0.5;
    return {
      isStraight: true,
      axis: 'ew',
      spineCoord: nearestEw,
      dirSign,
      heading,
      perpSign: 1,
      roadHalfWidth: 16,
    };
  }
}
