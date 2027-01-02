export type GameScreenState = 'title' | 'playing' | 'paused' | 'gameover';

import type {
  MultiplayerChatMessage,
  MultiplayerRaceUiState,
  MultiplayerRoomSummary,
} from './multiplayerShared';

export type MapId =
  | 'horizon_valley'
  | 'tropical_jungle'
  | 'desert_frontier'
  | 'alpine_coast'
  | 'mountain'
  | 'endless_cave'
  | 'cosmic_frontier'
  | 'serpent_canyon'
  | 'neon_pass';

export type MusicStyleId = 'custom_dash' | 'hypersong' | 'beyond_limits';

export type TitleBgStyleId =
  | 'cyber_grid'
  | 'hyper_warp'
  | 'crimson_velocity'
  | 'cosmic_aurora'
  | 'obsidian_minimal';

export type VehicleStyleId =
  | 'european_hypercar'
  | 'track_aero'
  | 'luxury_gt'
  | 'extreme_coupe'
  | 'electric_hyper'
  | 'experimental_x'
  | 'hyperdriver_x14'
  | 'ssc_thrust'
  | 'motohyper'
  | 'helicopter'
  | 'nasa_x43'
  | 'super_human'
  | 'sam_set'
  | 'the_flash';

export type PaintFinish = 'glossy' | 'metallic' | 'matte' | 'pearlescent';
export type RimStyle = 'turbine' | 'forged_y' | 'aero_disc' | 'deep_dish';
export type SpoilerStyle = 'active_gt' | 'swan_neck' | 'ducktail' | 'none';

export type CameraMode =
  | 'chase'
  | 'close'
  | 'wide'
  | 'side'
  | 'front'
  | 'orbit'
  | 'freeze'
  | 'cockpit';

export type WeatherType = 'clear' | 'cloudy' | 'rain' | 'fog' | 'thunderstorm' | 'night_storm';
export type TimeOfDay = 'morning' | 'noon' | 'sunset' | 'night';

export type GraphicsPreset =
  | 'super_optimized'
  | 'low'
  | 'medium'
  | 'high'
  | 'ultra'
  | 'custom';

export type GameModeId =
  | 'free_drive'
  | 'highway_speed'
  | 'time_trial'
  | 'drift_mode'
  | 'speed_challenge'
  | 'braking_test'
  | 'traffic_run'
  | 'duel_100km'
  | 'ai_circuit_race'
  | 'pursuit_chase'
  | 'hyperline_rush'
  | 'pulse_survival';

export type ZoneId =
  | 'city'
  | 'highway'
  | 'mountain'
  | 'coastal'
  | 'desert'
  | 'countryside'
  | 'runway'
  | 'test_track'
  | 'drift_arena'
  | 'showroom'
  | 'river'
  | 'jungle_canopy'
  | 'jungle_waterfall'
  | 'desert_dunes'
  | 'alpine_lake'
  | 'cave_tunnel'
  | 'crystal_cavern'
  | 'cosmic_highway'
  | 'cosmic_portal'
  | 'serpent_canyon'
  | 'neon_pass';

export type HudLayoutPreset = 'standard' | 'compact' | 'wide' | 'custom';
export type ThemeId =
  | 'amber_obsidian'
  | 'cyber_cyan'
  | 'crimson_apex'
  | 'emerald_carbon'
  | 'pearl_studio';
export type AvatarId =
  | 'helmet_gold'
  | 'cyber_visor'
  | 'drift_skull'
  | 'apex_crest'
  | 'neon_bolt'
  | 'carbon_crown';
export type GarageCameraAngle = 'exterior' | 'wheels' | 'rear' | 'interior' | 'lighting';
export type ExhaustFinish = 'chrome' | 'titanium' | 'carbon' | 'gold';
export type EquippedAccessoryId =
  | 'aero_splitter'
  | 'carbon_hood'
  | 'titanium_exhaust'
  | 'ceramic_brakes'
  | 'nitro_purge';

export type SteeringControlStyle = 'buttons' | 'wheel' | 'joystick';

export type HudElementId =
  | 'steer_left'
  | 'steer_right'
  | 'gas'
  | 'brake'
  | 'reverse'
  | 'nitro'
  | 'drift'
  | 'camera'
  | 'pause'
  | 'minimap'
  | 'speedometer'
  | 'distance'
  | 'timer'
  | 'gear'
  | 'hp'
  | 'n2o';

export interface HudElementPlacement {
  xPct: number; // 0..100 viewport width percentage
  yPct: number; // 0..100 viewport height percentage
  scale: number; // 0.6..1.5
  opacity: number; // 0.25..1.0
  visible: boolean;
}

export interface HudLayoutConfig {
  preset: HudLayoutPreset;
  scale: number; // 0.75 to 1.25
  minimapCorner: 'top-left' | 'top-right';
  speedoScale: number; // 0.8 to 1.25
  buttonOffsetY: number; // -40 to +40 px
  joystickStyle: SteeringControlStyle;
  joystickSize: number; // 0.75 to 1.45
  steeringOffsetX: number; // -60 to +60 px
  pedalsOffsetX: number; // -60 to +60 px
  swapSides: boolean;
  elements?: Partial<Record<HudElementId, HudElementPlacement>>;
  savedAt?: number;
}

export interface TimerAutopilotState {
  active: boolean;
  targetKm: number;
  targetDurationSec: number;
  elapsedSec: number;
  coveredMeters: number;
  targetSpeedKmh: number;
  completed: boolean;
}

export interface VehicleSpec {
  id: VehicleStyleId;
  name: string;
  category: string;
  tagline: string;
  vehicleType?: 'car' | 'motorcycle' | 'helicopter' | 'aircraft' | 'human' | 'lightning' | 'speedster';
  horsepower: number;
  torqueNm: number;
  weightKg: number;
  maxSpeedKmh: number;
  maxRpm: number;
  idleRpm: number;
  gearRatios: number[];
  finalDrive: number;
  accelForce: number;
  brakeDecel: number;
  tireGrip: number;
  dragCoeff: number;
  downforceCoeff: number;
  steerResponse: number;
  driftSlipFactor: number;
  wheelRadius: number;
  wheelBase: number;
  trackWidth: number;
  defaultColor: string;
  defaultAccent: string;
  defaultFinish: PaintFinish;
  defaultRim: RimStyle;
  defaultSpoiler: SpoilerStyle;
  unlockKm?: number;
  priceGold?: number;
  isCodeExclusive?: boolean;
  isAdminExclusive?: boolean;
  hpStackable?: boolean;
}

export interface VehicleCustomization {
  vehicleId: VehicleStyleId;
  bodyColor: string;
  secondaryColor: string;
  caliperColor: string;
  rimColor: string;
  paintFinish: PaintFinish;
  rimStyle: RimStyle;
  spoilerStyle: SpoilerStyle;
  windowTint: number; // 0.15 to 0.85
  interiorColor: string;
  licensePlate: string;
  underglowEnabled?: boolean;
  underglowColor?: string;
  stripeEnabled?: boolean;
  stripeColor?: string;
  headlightTint?: string;
  exhaustFinish?: ExhaustFinish;
  rideHeightMm?: number; // -25 to +25
  camberDeg?: number; // 0 to -6
}

export interface AudioSettings {
  masterVolume: number;
  engineVolume: number;
  musicVolume: number;
  environmentVolume: number;
  effectsVolume: number;
  uiVolume?: number;
  musicStyle: MusicStyleId;
  musicPlaying: boolean;
  soundEffectsEnabled: boolean;
  backgroundMusicEnabled: boolean;
}

export interface ControlSettings {
  buttonSize: number; // 0.8 to 1.3
  buttonOpacity: number; // 0.4 to 1.0
  steeringSensitivity: number; // 1 to 20 (default 10)
  controlLayout: 'standard' | 'compact' | 'wide';
  hudLayout: HudLayoutConfig;
}

export type DynamicQualityMode = 'high_performance' | 'balanced' | 'performance';
export type SpaceGraphicsQuality = 'low' | 'medium' | 'high';
export type ShaderPreset = 'natural' | 'cinematic' | 'vivid' | 'cyberpunk' | 'noir';
export type AnisotropicLevel = 'off' | '4x' | '8x' | '16x';
export type AntiAliasingMode = 'off' | 'fxaa' | 'smooth';
export type RoadReflectionMode = 'off' | 'low' | 'high';
export type SkyDetailMode = 'standard' | 'cinematic' | 'ultra';
export type DynamicShadowQuality = 'off' | 'low' | 'medium' | 'high' | 'ultra';
export type SsrQuality = 'off' | 'low' | 'medium' | 'high' | 'ultra';
export type VolumetricLightingQuality = 'off' | 'low' | 'medium' | 'high' | 'ultra';
export type TextureQuality = 'low' | 'medium' | 'high' | 'ultra';
export type LodRenderQuality = 'very_low' | 'low' | 'medium' | 'high' | 'ultra';

export interface PerformanceSettings {
  preset: GraphicsPreset;
  targetFps: 30 | 50 | 60;
  resolutionScale: number; // 0.6 to 1.0
  shadowQuality: 'off' | 'low' | 'medium' | 'high';
  reflectionQuality: 'low' | 'medium' | 'high';
  viewDistance: 'near' | 'medium' | 'far' | 'ultra';
  effectsQuality: 'low' | 'medium' | 'high';
  trafficDensity: number; // 0 to 3.0 (0% to 300%)
  motionBlur: boolean;
  dynamicQualityMode: DynamicQualityMode;
  spaceGraphicsQuality: SpaceGraphicsQuality;
  reduceVisualEffects: boolean;
  pedestrianDensity?: number; // 0 to 1.0
  bloomIntensity?: number; // 0 to 1.5
  shaderPreset?: ShaderPreset;
  volumetricRays?: boolean;
  chromaticAberration?: boolean;
  sharpeningLevel?: number; // 0 to 1.0
  anisotropicFiltering?: AnisotropicLevel;
  antiAliasingMode?: AntiAliasingMode;
  ambientOcclusion?: boolean;
  roadReflections?: RoadReflectionMode;
  skyDetail?: SkyDetailMode;
  preloadDistanceEnabled?: boolean;
  preloadDistancePct?: number; // 5..100 step 5
  preloadLookAheadSec?: number; // default 5s
  potatoMode?: boolean;
  // v2.4.8 Advanced Graphics Controls
  dynamicShadowQuality?: DynamicShadowQuality;
  ssrQuality?: SsrQuality;
  volumetricLightingQuality?: VolumetricLightingQuality;
  fogDensity?: number; // 0.0 to 1.0
  volumetricIntensity?: number; // 0.0 to 1.5
  textureQuality?: TextureQuality;
  lodRenderQuality?: LodRenderQuality;
}

export type SpeedUnitMode = 'auto' | 'kmh' | 'kms';

export interface GameplaySettings {
  cameraSensitivity: number;
  drivingAssist: boolean;
  absEnabled: boolean;
  dynamicDrift: boolean;
  extremePhysics: boolean;
  supersonicAirFxEnabled: boolean;
  collisionEnabled: boolean;
  speedUnit: SpeedUnitMode;
  weather: WeatherType;
  timeOfDay: TimeOfDay;
  showPlayerNameTags: boolean;
  showPlayerAvatars: boolean;
  cameraEffectsEnabled: boolean;
}

export interface GameSettings {
  performance: PerformanceSettings;
  audio: AudioSettings;
  controls: ControlSettings;
  gameplay: GameplaySettings;
}

export type LightSpeedStage = 'idle' | 'charging' | 'transforming' | 'max_speed';
export type SpaceDestinationId = 'earth' | 'moon' | 'sun' | 'saturn' | 'deep_space';

export type LightSpeedMode = 'momentum' | 'constant';

export interface LightSpeedTelemetry {
  authorized: boolean;
  active: boolean;
  mode?: LightSpeedMode;
  constantTargetKms?: number;
  stage: LightSpeedStage;
  stageProgress: number; // 0..1 within active stage
  chargeElapsedSec: number;
  currentSpeedKms: number;
  maxSpeedKms: number;
  maxSpeedKmh: number;
  distanceTravelledKm: number;
  bannerText: string | null;
  spaceTravelUnlocked: boolean;
}

export interface SpaceTravelTelemetry {
  active: boolean;
  destination: SpaceDestinationId;
  destinationName: string;
  targetDistanceKm: number;
  distanceRemainingKm: number;
  etaSeconds: number;
  cruiseAssist: boolean;
  throttlePct: number;
  arrived: boolean;
  coordsKm: [number, number, number];
  deepSpaceDistanceKm: number;
  blackHoleDistanceKm: number;
  nearBlackHole: boolean;
}

export interface CosmicZoneTelemetry {
  inLowGravity: boolean;
  gravityFactor: number;
  boostPadActive: boolean;
  portalFlash: number;
  inEnergyTunnel: boolean;
}

export interface ControlInputs {
  left: boolean;
  right: boolean;
  accelerate: boolean;
  brake: boolean;
  reverse: boolean;
  handbrake: boolean;
  nitro: boolean;
  rocketBoost?: boolean;
  jump?: boolean;
  drift?: boolean;
  speedForce?: boolean;
}

export interface VehicleDynamicState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  heading: number; // radians, 0 = -Z (north)
  angularVelocity: number;
  speedMs: number; // authoritative world displacement speed in m/s
  speedKmh: number; // speedMs * 3.6
  forwardSpeedMs: number;
  lateralSpeedMs: number;
  steerAngle: number; // current wheel steer radians
  gear: number; // 0 = R, 1..7
  rpm: number;
  throttle: number;
  brakeAmount: number;
  nitroEnergy: number; // 0..100
  nitroActive: boolean;
  isDrifting: boolean;
  driftScore: number;
  currentDriftChain: number;
  wheelRotation: number;
  bodyPitch: number;
  bodyRoll: number;
  airPitch: number;
  airRoll: number;
  airPitchRate: number;
  airRollRate: number;
  doorsOpen: boolean;
  hyperdriveActive: boolean;
  suspensionOffset: [number, number, number, number]; // FL, FR, RL, RR
  distanceMeters: number;
  grounded: boolean;
  surface: string;
  activeHorsepower: number;
  topSpeedReachedKmh: number;
  collisionImpulse: number;
  isSupersonic: boolean;
  thermalHeat: number; // 0..1 glow above 3,000 km/h
  underwater?: boolean;
  steerHoldTime?: number;
  lastSteerDir?: number;
  emergencyStopTimer?: number;
  airborneJumpCooldown?: number;
  rocketBoostActive?: boolean;
  rocketIgnitionLevel?: number;
  driftCombo?: number;
  driftDurationSec?: number;
  driftAngleDeg?: number;
  bestDriftScore?: number;
  speedForceActive?: boolean;
  speedForceRemainingSec?: number;
  speedForceCooldownSec?: number;
  helicopter?: HelicopterTelemetry;
  aircraft?: AircraftTelemetry;
}

export type HelicopterFlightStatus =
  | 'grounded'
  | 'spooling'
  | 'taking_off'
  | 'hovering'
  | 'cruising'
  | 'landing';

export interface HelicopterTelemetry {
  engineRunning: boolean;
  rpmPct: number;
  altitudeAglM: number;
  altitudeAslM: number;
  verticalSpeedMs: number;
  hoverAssist: boolean;
  autoTakeoff: boolean;
  autoLand: boolean;
  flightStatus: HelicopterFlightStatus;
  hullCondition: number;
}

export type AircraftFlightStatus =
  | 'grounded'
  | 'takeoff_roll'
  | 'climbing'
  | 'cruising'
  | 'hypersonic'
  | 'landing';

export interface AircraftTelemetry {
  engineRunning: boolean;
  throttlePct: number;
  mach: number;
  altitudeAglM: number;
  altitudeAslM: number;
  verticalSpeedMs: number;
  pitchDeg: number;
  rollDeg: number;
  stabilityAssist: boolean;
  autoTakeoff: boolean;
  autoLand: boolean;
  landingGearDown: boolean;
  flightStatus: AircraftFlightStatus;
  scramjetActive: boolean;
  afterburnerIntensity: number;
  atmosphericHeat: number;
}

export type AdminSpeedTier = 'admin' | 'admins' | 'adminsss';
export type AdminPermissionTier = 'AdminS' | 'AdminSS' | 'AdminSSS';

export interface AdminState {
  unlocked: boolean;
  enabled: boolean;
  adminEmail: string | null;
  powerBoosted: boolean; // Secret 3-tap accel boost (stackable across Admin tiers)
  speedTier: AdminSpeedTier; // 'admin' = 100K km/h (5K HP), 'admins' = 1M km/h (15K HP), 'adminsss' = 25,000 km/s (50K HP)
  permissionTier?: AdminPermissionTier;
  superHumanHpStacks: number; // Stackable 10,000 HP multiplier for Super Human
}

export type ObserverAngleId = 'side' | 'front' | 'rear' | 'wide' | 'low';
export type ObserverTrackingTarget = 'off' | 'player' | 'model';

export interface ObserverSettings {
  angle: ObserverAngleId;
  distance: number; // meters from observer roadside anchor
  height: number; // meters above ground
  fov: number; // 35..105 deg
  rotationDeg: number; // -180..180 manual horizontal look offset
  alongOffset: number; // -30..30 along-road camera shift
  lateralOffset: number; // -20..20 cross-road camera shift
  trackingTarget: ObserverTrackingTarget; // 'off' by default (fixed roadside camera)
  smoothness: number; // 0.1..1.0
}

export interface ObserverTelemetry {
  active: boolean;
  observerX: number;
  observerY: number;
  observerZ: number;
  observerHeading: number;
  passingModelName: string | null;
  passingModelSpeedKmh: number | null;
  speedDifferenceKmh: number;
  activeModelCount: number;
  isOnStraightRoad: boolean;
}

export interface ActiveSpawnedModelSummary {
  instanceId: number;
  modelId: string;
  name: string;
  speedKmh: number;
  mach: number;
  distanceM: number;
  laneOffsetM: number;
}

export interface ChallengeStatus {
  mode: GameModeId;
  title: string;
  objective: string;
  progressText: string;
  timerSeconds: number;
  targetValue: number;
  currentValue: number;
  completed: boolean;
  failed: boolean;
  resultSummary: string;
  checkpointX?: number;
  checkpointZ?: number;
}

export interface HudSnapshot {
  screen: GameScreenState;
  mapId: MapId;
  vehicleId: VehicleStyleId;
  speedKmh: number;
  speedMs: number;
  rpm: number;
  maxRpm: number;
  gear: number;
  horsepower: number;
  nitroEnergy: number;
  nitroActive: boolean;
  nitroLevel?: number;
  nitroRawEnergy?: number;
  nitroMaxEnergy?: number;
  minimapNearby?: {
    x: number;
    z: number;
    kind: 'obstacle' | 'traffic' | 'ped' | 'peer';
  }[];
  distanceKm: number;
  driftScore: number;
  currentDriftChain: number;
  isDrifting: boolean;
  isAirborne: boolean;
  doorsOpen: boolean;
  extremePhysics: boolean;
  hyperdriverX14Unlocked: boolean;
  cameraMode: CameraMode;
  cameraLocked: boolean;
  uiHidden: boolean;
  underwater: boolean;
  graphicsPreset: GraphicsPreset;
  ultraScaleFactor: number;
  zoneName: string;
  zoneId: ZoneId;
  playerX: number;
  playerZ: number;
  playerHeading: number;
  adminUnlocked: boolean;
  adminEnabled: boolean;
  adminPowerBoosted: boolean;
  adminSpeedTier: AdminSpeedTier;
  adminMaxSpeedKmh: number;
  superHumanHpStacks: number;
  lockedHp: number | null;
  lockedMaxSpeedKmh: number | null;
  timeControlUnlocked: boolean;
  worldTimeScale: number;
  shopSpeedBonusKmh: number;
  shopHpBonus: number;
  samSetCutsceneActive: boolean;
  samSetCutsceneProgress: number;
  fps: number;
  frameTimeMs: number;
  physicsMs: number;
  memoryMb: number | null;
  challenge: ChallengeStatus;
  topSpeedKmh: number;
  damageFlash: number;
  brakingDistanceM: number | null;
  isSupersonic: boolean;
  thermalHeat: number;
  cruiseTargetKmh: number | null;
  isWalking: boolean;
  canExitVehicle: boolean;
  canEnterVehicle: boolean;
  distanceToCarM: number;
  musicStyle: MusicStyleId;
  musicPlaying: boolean;
  secretBoostBanner: boolean;
  zoomLevel: number;
  normalMaxSpeedKmh: number;
  timerAutopilot: TimerAutopilotState;
  observer: ObserverTelemetry;
  activeModels: ActiveSpawnedModelSummary[];
  isOnStraightRoad: boolean;
  lastSonicBoomLabel: string | null;
  sonicBoomFlash?: number;
  driftCombo?: number;
  driftDurationSec?: number;
  driftAngleDeg?: number;
  bestDriftScore?: number;
  speedForceActive?: boolean;
  speedForceRemainingSec?: number;
  speedForceCooldownSec?: number;
  theFlashUnlocked?: boolean;
  adminPermissionTier?: AdminPermissionTier;
  drawCalls?: number;
  activeNpcs?: number;
  activePedestrians?: number;
  worldObjectCount?: number;
  minFps?: number;
  avgFps?: number;
  replayRecording?: boolean;
  replayPlaying?: boolean;
  replayFrameCount?: number;
  photoModeActive?: boolean;
  helicopter: HelicopterTelemetry;
  aircraft: AircraftTelemetry;
  lightSpeed: LightSpeedTelemetry;
  spaceTravel: SpaceTravelTelemetry;
  cosmicZone: CosmicZoneTelemetry;
  isAdminVerified: boolean;
  aiCircuitRace: {
    active: boolean;
    lap: number;
    totalLaps: number;
    position: number;
    totalRacers: number;
    speedCapKmh: number | null;
    elapsedSec: number;
    finished: boolean;
    winnerName: string | null;
    standings: {
      id: string;
      name: string;
      isPlayer: boolean;
      lap: number;
      progressMeters: number;
      speedKmh: number;
      finished: boolean;
    }[];
  } | null;
  pursuit: {
    active: boolean;
    playerRole: 'chaser' | 'runner';
    targetName: string;
    distanceM: number;
    catchHoldSec: number;
    catchTargetSec: number;
    timeRemainingSec: number;
    finished: boolean;
    playerWon: boolean | null;
    resultReason: string | null;
  } | null;
  multiplayer: {
    status: 'disconnected' | 'connecting' | 'connected' | 'error';
    connected: boolean;
    connecting: boolean;
    roomCode: string | null;
    roomName: string | null;
    isHost: boolean;
    playerId: string | null;
    playerName: string;
    avatarId: AvatarId;
    customAvatarDataUrl?: string | null;
    isAdminVerified?: boolean;
    subnet: string | null;
    networkLabel: string;
    pingMs: number;
    peersCount: number;
    peers: {
      id: string;
      name: string;
      avatarId: AvatarId;
      customAvatarDataUrl?: string | null;
      isAdminVerified?: boolean;
      rankName: string;
      vehicleId: VehicleStyleId;
      speedKmh: number;
      mapId: MapId;
      distanceM: number;
      distanceKmExact: number;
      spaceMode: boolean;
      spaceDest: SpaceDestinationId;
    }[];
    availableRooms: MultiplayerRoomSummary[];
    chatMessages: MultiplayerChatMessage[];
    race: MultiplayerRaceUiState | null;
    error: string | null;
  };
}
