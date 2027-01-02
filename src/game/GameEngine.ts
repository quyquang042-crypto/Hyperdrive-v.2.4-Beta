import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ADMIN_MAX_SPEED_KMH,
  ADMINS_MAX_SPEED_KMH,
  ADMINSSS_MAX_SPEED_KMH,
  getEffectiveMaxSpeedKmh,
  SecretPowerTapDetector,
  setAdminPowerBoosted,
  setAdminSpeedTier as applyAdminSpeedTier,
} from './adminSystem';
import { AudioManager } from './audioManager';
import { CameraController } from './cameraController';
import { buildHypercarModel, CarModelHandles } from './carBuilder';
import {
  buildCharacterModel,
  CharacterModelHandles,
  CharacterState,
  createInitialCharacterState,
  resolveNpcPedestrianCollisions,
  stepWalkingPhysics,
  syncCharacterAnimation,
} from './characterSystem';
import {
  createModeTracker,
  getSpawnForMode,
  ModeRuntimeTracker,
  stepGameMode,
} from './gameModeManager';
import {
  AI_BOT_PROFILES,
  AI_CIRCUIT_BOT_COUNT,
  AI_CIRCUIT_TOTAL_LAPS,
  AiCircuitRaceState,
  AiRacerEntity,
  buildAiRaceStandings,
  createAiCircuitRaceState,
  createPursuitState,
  getAiCircuitPlayerSpeedCapKmh,
  PursuitState,
  stepAiCircuitRace,
  stepPursuitState,
} from './aiRaceModes';
import { detectStraightRoadContext } from './modelLibrary';
import { SpeedVisualizationSystem } from './modelVisualizer';
import { MultiplayerClient } from './multiplayerClient';
import { interpolateRemotePeer, MultiplayerRaceUiState } from './multiplayerShared';
import { ObserverSystem } from './observerSystem';
import {
  getEffectiveViewDistanceMultiplier,
  getUltraQualityFactor,
  PerformanceManager,
} from './performanceManager';
import {
  AircraftRuntimeState,
  createInitialAircraftRuntime,
  getAircraftDefaultTelemetry,
  stepAircraftPhysics,
} from './aircraftPhysics';
import {
  createInitialHelicopterRuntime,
  getHelicopterDefaultTelemetry,
  HelicopterRuntimeState,
  stepHelicopterPhysics,
} from './helicopterPhysics';
import {
  createInitialVehicleState,
  FIRE_AURA_THRESHOLD_KMH,
  FIRE_SMOKE_VORTEX_THRESHOLD_KMH,
  resolveNpcCollisions,
  SPACE_WARP_THRESHOLD_KMH,
  stepVehiclePhysics,
} from './physics';
import { getNitroLevelStats } from './nitroSystem';
import { loadVehicleUpgradesMap } from './saveSystem';
import {
  getStatUpgradeBonusPct,
  getVehicleUpgrades,
  VehicleUpgrades,
} from './vehicleUpgrades';
import { AVATARS, computeShopUpgradeBonuses } from './shopData';
import { computeTimerAutopilotPlan } from './stopwatch';
import { TrafficSystem } from './trafficSystem';
import { UltraPostProcessing } from './ultraPostProcessing';
import { VehicleController } from './vehicleController';
import { getAchievementState } from './achievements';
import {
  getCosmicDeckElevation,
  getCosmicRoadCenterX,
  getCosmicRoadTangentHeading,
  isInsideCosmicEnergyTunnel,
  queryCosmicBoostPad,
  queryCosmicLowGravity,
  queryCosmicPortal,
} from './cosmicFrontier';
import { MAX_FAST_LOAD_MS } from './staggeredLoader';
import {
  activateLightSpeed,
  buildLightSpeedTelemetry,
  buildSpaceTravelTelemetry,
  computeAstronomicalDistanceKm,
  createInitialLightSpeedRuntime,
  createInitialSpaceTravelRuntime,
  deactivateLightSpeed,
  formatAstronomicalDistance,
  LIGHT_SPEED_KMH,
  LIGHT_SPEED_KMS,
  LightSpeedRuntime,
  setLightSpeedConstantTarget,
  setLightSpeedMode,
  SpaceTravelRuntime,
  stepLightSpeedRuntime,
  stepSpaceTravelRuntime,
} from './lightSpeedSystem';
import { PedestrianSystem } from './pedestrianSystem';
import { ReplayCameraPreset, ReplaySystem } from './replaySystem';
import {
  createSonicMilestoneState,
  evaluateSonicMilestones,
  SonicBoomShockwaveVisual,
} from './sonicBoomSystem';
import {
  computePreloadRadiusMeters,
  getViewDistanceRangeMeters,
  resolveEffectiveGraphicsConfig,
} from './graphicsOptimization';
import { GarageShowroom } from './garageShowroom';
import { SpaceTravelRenderer } from './spaceTravelRenderer';
import {
  AdminSpeedTier,
  AdminState,
  AvatarId,
  CameraMode,
  ControlInputs,
  CosmicZoneTelemetry,
  EquippedAccessoryId,
  GameModeId,
  GameScreenState,
  GameSettings,
  GarageCameraAngle,
  HudSnapshot,
  LightSpeedMode,
  LightSpeedStage,
  MapId,
  MusicStyleId,
  ObserverSettings,
  SpaceDestinationId,
  TimerAutopilotState,
  VehicleCustomization,
  VehicleDynamicState,
  VehicleStyleId,
} from './types';
import { VEHICLES } from './vehiclesData';
import { WeatherSystem } from './weatherSystem';
import {
  getCaveSectionInfo,
  getGroundHeight,
  getGroundNormal,
  getMapRoadTangentHeading,
  getMapWindingRoadX,
  getNearestHighwayLine,
  getZoneAt,
  isDeepFrontier,
  MAPS_META,
  queryRoad,
  ZONES,
} from './worldData';
import { WorldStreamingSystem } from './worldRenderer';

export interface GameEngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onScreenChange?: (screen: GameScreenState) => void;
  onAdminUpdate?: (nextAdmin: AdminState) => void;
  onAudioSettingsSync?: (audioPatch: Partial<GameSettings['audio']>) => void;
  onMapSync?: (mapId: MapId) => void;
  onVehicleGifted?: (vehicleId: VehicleStyleId, fromName: string) => void;
  onGoldGifted?: (goldAmount: number, fromName: string) => void;
}

export class GameEngine {
  private container: HTMLElement;
  private callbacks: GameEngineCallbacks;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;

  private world: WorldStreamingSystem;
  private traffic: TrafficSystem;
  private weather: WeatherSystem;
  private spaceRenderer: SpaceTravelRenderer;
  private ultraPost: UltraPostProcessing;
  private modelVisualizer: SpeedVisualizationSystem;
  private observer: ObserverSystem;
  private pedestrians!: PedestrianSystem;
  private sonicBoomFx!: SonicBoomShockwaveVisual;
  private replay = new ReplaySystem();
  private sonicBoomState = createSonicMilestoneState();
  private sonicBoomFlash = 0;
  private prevSpeedForceActive = false;
  private photoModeActive = false;
  private minFpsSample = 999;
  private fpsSum = 0;
  private fpsSampleCount = 0;
  private mpClient: MultiplayerClient;
  private remoteCarMap = new Map<
    string,
    { vehicleId: VehicleStyleId; customKey: string; handles: CarModelHandles }
  >();
  private cameraCtrl = new CameraController();
  private vehicleCtrl = new VehicleController();
  private secretPowerTap = new SecretPowerTapDetector();
  public audio = new AudioManager();
  private perf = new PerformanceManager();

  private carHandles: CarModelHandles | null = null;
  private characterHandles: CharacterModelHandles;
  private vehicleState: VehicleDynamicState;
  private characterState: CharacterState;
  private isWalking = false;
  private walkJoystick = { x: 0, y: 0 };
  private walkJumpQueued = false;
  private footstepTimer = 0;

  private mapId: MapId;
  private selectedVehicleId: VehicleStyleId;
  private customization: VehicleCustomization;
  private settings: GameSettings;
  private adminState: AdminState;
  private vehicleUpgradesMap: Partial<Record<VehicleStyleId, VehicleUpgrades>> =
    loadVehicleUpgradesMap();

  private screen: GameScreenState = 'title';
  private showcaseMode: 'title' | 'garage' | 'none' = 'title';
  private garageShowroom!: GarageShowroom;
  private garageShowroomActive = false;
  private garagePanoramic = false;
  private garageHiddenObjects: Array<{ obj: THREE.Object3D; prevVisible: boolean }> = [];
  private garageSavedBackground: THREE.Color | THREE.Texture | THREE.CubeTexture | null = null;
  private garageSavedFog: THREE.Fog | THREE.FogExp2 | null = null;
  private garageRevealScale = 1.0;
  private garageRevealLiftY = 0;
  private garageAutoRotateEnabled = true;
  private machTrafficTimer = 0;
  private modeTracker: ModeRuntimeTracker = createModeTracker('free_drive', 0, 'horizon_valley');

  private keyInputs: ControlInputs = {
    left: false,
    right: false,
    accelerate: false,
    brake: false,
    reverse: false,
    handbrake: false,
    nitro: false,
    rocketBoost: false,
    drift: false,
    speedForce: false,
    jump: false,
  };
  private touchInputs: ControlInputs = {
    left: false,
    right: false,
    accelerate: false,
    brake: false,
    reverse: false,
    handbrake: false,
    nitro: false,
    rocketBoost: false,
    drift: false,
    speedForce: false,
    jump: false,
  };

  private static readonly THERMAL_AMBER = new THREE.Color(0xff9f1a);
  private static readonly THERMAL_RED = new THREE.Color(0xff2a00);
  private static readonly EMPTY_MP_PEERS: HudSnapshot['multiplayer']['peers'] = [];

  private frameId = 0;
  private loopTickFn: (() => void) | null = null;
  private frameCounter = 0;
  private disposed = false;
  private renderSuspended = false;
  private lastTimestamp = 0;
  private elapsed = 0;
  private lastHudPush = 0;
  private damageFlash = 0;
  private passingShock = 0;
  private lastSonicBoomLabel: string | null = null;
  private lastSonicBoomTimer = 0;
  private secretBoostBannerTimer = 0;
  private cruiseTargetKmh: number | null = null;
  private spawnPoint = { x: 0, z: 120, heading: 0 };
  private lastAdaptiveScale = 1.0;
  private currentPixelRatio = 1.0;
  private lastNearPlane = 0.45;
  private lastFarPlane = 7200;
  private lastDeepFrontierState = false;
  private uiHidden = false;
  private sunScreenUv = new THREE.Vector2(0.5, 0.72);
  private scratchColor = new THREE.Color();
  private terrainSlopeX = 0;
  private terrainSlopeZ = 0;
  private lastSlopeX = 999999;
  private lastSlopeZ = 999999;
  private lastSlopeMap: MapId = 'horizon_valley';
  private cachedSlopePitch = 0;
  private cachedSlopeRoll = 0;
  private lastFlameColorHex = -1;
  private lastBodyFireColorHex = -1;
  private prevThrottleDown = false;
  private exhaustPopTimer = 0;
  private wasThermal = false;
  private lastCockpitHiddenState: boolean | null = null;
  private doorsOpen = false;
  private hyperdriverX14Unlocked = false;
  private equippedAccessories: EquippedAccessoryId[] = [];
  private timerAutopilot: TimerAutopilotState = {
    active: false,
    targetKm: 0,
    targetDurationSec: 0,
    elapsedSec: 0,
    coveredMeters: 0,
    targetSpeedKmh: 0,
    completed: false,
  };
  private samSetCutsceneTimer = 0;
  private readonly samSetCutsceneDuration = 5.0;
  private samSetCutscenePending = false;
  private lockedHp: number | null = null;
  private lockedMaxSpeedKmh: number | null = null;
  private worldTimeScale = 1.0;
  private timeControlUnlocked = false;
  private envElapsed = 0;
  private ownedShopItems: string[] = ['theme_amber_obsidian'];
  private formJoystick = { x: 0, y: 0 };
  private formJumpQueued = false;
  private lightningTargetBuf = new Float32Array(24 * 3);
  private helicopterRuntime: HelicopterRuntimeState = createInitialHelicopterRuntime();
  private helicopterControls = {
    moveX: 0,
    moveY: 0,
    yawLeft: false,
    yawRight: false,
    ascend: false,
    descend: false,
    boost: false,
  };
  private aircraftRuntime: AircraftRuntimeState = createInitialAircraftRuntime();
  private aircraftControls = {
    moveX: 0,
    moveY: 0,
    yawLeft: false,
    yawRight: false,
    throttleUp: false,
    throttleDown: false,
    ascend: false,
    descend: false,
    boost: false,
  };
  private heliYawKeyLeft = false;
  private heliYawKeyRight = false;

  private onKeyDownBound: (e: KeyboardEvent) => void;
  private onKeyUpBound: (e: KeyboardEvent) => void;
  private onBlurBound: () => void;
  private onResizeBound: () => void;

  private lastCheckpointX?: number;
  private lastCheckpointZ?: number;
  private activePointers = new Map<number, { x: number; y: number }>();
  private activeRemoteIds = new Set<string>();
  private remoteTagLayer: HTMLDivElement;
  private remoteTagMap = new Map<
    string,
    {
      root: HTMLDivElement;
      badge: HTMLSpanElement;
      avatarImg: HTMLImageElement;
      adminEl: HTMLSpanElement;
      nameEl: HTMLSpanElement;
      verifiedBadgeEl: HTMLSpanElement;
      rankEl: HTMLSpanElement;
      carEl: HTMLSpanElement;
      distEl: HTMLSpanElement;
    }
  >();
  private _tagProjVec = new THREE.Vector3();
  private duelStartGate: THREE.Group | null = null;
  private duelFinishGate: THREE.Group | null = null;
  private lastDuelCountdownPushMs = 0;
  private aiCircuitRace: AiCircuitRaceState | null = null;
  private pursuitState: PursuitState | null = null;
  private aiCarPool: CarModelHandles[] = [];
  private authIdToken: string | null = null;
  private mpRaceClaimSent = false;
  private lightSpeedRuntime: LightSpeedRuntime = createInitialLightSpeedRuntime(false);
  private spaceTravelRuntime: SpaceTravelRuntime = createInitialSpaceTravelRuntime();
  private cosmicZoneTelemetry: CosmicZoneTelemetry = {
    inLowGravity: false,
    gravityFactor: 1,
    boostPadActive: false,
    portalFlash: 0,
    inEnergyTunnel: false,
  };
  private cosmicPortalCooldown = 0;
  private prevLightSpeedStage: LightSpeedStage = 'idle';
  private playtimeSeconds = 0;
  private customAvatarDataUrl: string | null = null;
  private rankName = 'Rookie';
  private adminGodMode = false;
  private adminGravityScale: number | null = null;
  private adminTrafficCleared = false;
  private mergedInputsScratch: ControlInputs = {
    left: false,
    right: false,
    accelerate: false,
    brake: false,
    reverse: false,
    handbrake: false,
    nitro: false,
    drift: false,
    speedForce: false,
    jump: false,
  };
  private lastPinchDist: number | null = null;

  private orbitPointerId: number | null = null;
  private lastOrbitX = 0;
  private lastOrbitY = 0;
  private onPointerDownBound: (e: PointerEvent) => void;
  private onPointerMoveBound: (e: PointerEvent) => void;
  private onPointerUpBound: (e: PointerEvent) => void;
  private onWheelBound: (e: WheelEvent) => void;
  private onDblClickBound: () => void;

  constructor(
    container: HTMLElement,
    initialMap: MapId,
    initialVehicle: VehicleStyleId,
    initialCustom: VehicleCustomization,
    initialSettings: GameSettings,
    initialAdmin: AdminState,
    callbacks: GameEngineCallbacks,
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.mapId = initialMap;
    this.selectedVehicleId = initialVehicle;
    this.customization = initialCustom;
    this.settings = initialSettings;
    this.adminState = initialAdmin;

    const mapMeta = MAPS_META[initialMap];
    this.spawnPoint = {
      x: mapMeta.spawnX,
      z: mapMeta.spawnZ,
      heading: mapMeta.spawnHeading,
    };
    this.vehicleState = createInitialVehicleState(
      mapMeta.spawnX,
      mapMeta.spawnZ,
      mapMeta.spawnHeading,
      initialMap,
    );
    this.vehicleState.activeHorsepower = VEHICLES[initialVehicle].horsepower;
    this.characterState = createInitialCharacterState(
      mapMeta.spawnX - 2,
      mapMeta.spawnZ,
      mapMeta.spawnHeading,
      initialMap,
    );
    this.modeTracker = createModeTracker('free_drive', 0, initialMap);

    // 1. Software-WebGL probe
    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    // 2. Renderer setup (disable costly 4x hardware MSAA only on mobile GPUs to unlock major FPS gains)
    const isMobileGpu =
      typeof navigator !== 'undefined' &&
      /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && !isMobileGpu,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    const initDpr = this.computeTargetDpr();
    this.currentPixelRatio = initDpr;
    this.renderer.setPixelRatio(initDpr);
    this.lastAdaptiveScale = this.settings.performance.resolutionScale;
    this.renderer.shadowMap.enabled =
      !this.isSoftwareGl && this.settings.performance.shadowQuality !== 'off';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = false;

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    this.renderer.setSize(w, h);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    // 3. Scene & Camera (7200m far plane captures persistent LOD 1 distant mountains cleanly!)
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(60, w / h, 0.45, 7200);

    // 4. Studio Environment Map via RoomEnvironment (used by hypercar PBR materials)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // 5. Subsystems
    this.world = new WorldStreamingSystem(this.scene, this.renderer, this.mapId);
    this.traffic = new TrafficSystem(this.scene);
    this.weather = new WeatherSystem(this.scene, this.isSoftwareGl);
    this.spaceRenderer = new SpaceTravelRenderer(this.scene);
    this.ultraPost = new UltraPostProcessing(this.renderer, this.scene, this.camera);
    this.modelVisualizer = new SpeedVisualizationSystem(this.scene);
    this.observer = new ObserverSystem(this.scene);
    this.pedestrians = new PedestrianSystem(this.scene);
    this.pedestrians.setDensity(this.settings.performance.pedestrianDensity ?? 0.5);
    this.sonicBoomFx = new SonicBoomShockwaveVisual(this.scene);
    this.garageShowroom = new GarageShowroom(this.scene, this.isSoftwareGl);
    this.remoteTagLayer = document.createElement('div');
    this.remoteTagLayer.className = 'pointer-events-none absolute inset-0 overflow-hidden z-[5] hidden';
    this.remoteTagLayer.dataset.testid = 'multiplayer-tags-layer';
    container.appendChild(this.remoteTagLayer);

    this.mpClient = new MultiplayerClient(
      () => this.pushHudSnapshot(true),
      (remoteMapId) => {
        if (this.mapId !== remoteMapId) {
          this.setMap(remoteMapId);
          this.callbacks.onMapSync?.(remoteMapId);
        }
      },
      {
        onVehicleGifted: (vehicleId, fromName) => {
          this.callbacks.onVehicleGifted?.(vehicleId, fromName);
          this.audio.playUiClick(980);
        },
        onGoldGifted: (goldAmount, fromName) => {
          this.callbacks.onGoldGifted?.(goldAmount, fromName);
          this.audio.playUiClick(1040);
        },
        onRaceInit: (race) => this.handleDuelRaceInit(race),
        onRaceFinished: (winnerId, winnerName, finishTimeSec) =>
          this.handleDuelRaceFinished(winnerId, winnerName, finishTimeSec),
        onLightSpeedGranted: (granted) => this.setLightSpeedAuthorized(granted),
      },
    );
    void this.mpClient.refreshRooms();
    this.syncUltraAndGraphicsState();
    this.weather.update(
      this.vehicleState,
      0.016,
      this.settings.performance.effectsQuality,
      this.adminState.enabled,
      this.mapId,
    );
    this.audio.setSettings(this.settings.audio);

    // 6. Articulated Walking Driver Model (initially hidden until player exits car)
    this.characterHandles = buildCharacterModel(initialCustom.bodyColor);
    this.characterHandles.root.visible = false;
    this.scene.add(this.characterHandles.root);

    // 7. Build initial Hypercar and render frame 0 immediately
    this.rebuildCarModel();
    this.snapSlopeToGround();
    this.syncCarTransform();
    this.world.update(
      this.vehicleState.x,
      this.vehicleState.z,
      this.settings.performance.viewDistance,
      undefined,
      undefined,
      0,
      true,
    );
    this.cameraCtrl.updateShowcase(
      this.camera,
      this.vehicleState.x,
      this.vehicleState.y,
      this.vehicleState.z,
      0.016,
      6.4,
      2.0,
    );

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
    if (this.renderer.shadowMap.enabled) {
      this.renderer.shadowMap.needsUpdate = true;
    }
    this.renderer.render(this.scene, this.camera);

    // 8. Input, Resize & Camera Orbit Listeners
    this.onKeyDownBound = (e) => this.handleKey(e, true);
    this.onKeyUpBound = (e) => this.handleKey(e, false);
    this.onBlurBound = () => this.clearAllInputs();
    this.onResizeBound = () => this.handleResize();

    const canvas = this.renderer.domElement;
    this.onPointerDownBound = (e: PointerEvent) => {
      this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.activePointers.size === 2) {
        const pts = Array.from(this.activePointers.values());
        this.lastPinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        this.orbitPointerId = null;
        this.cameraCtrl.isOrbiting = false;
        return;
      }
      if (this.orbitPointerId !== null) return;
      this.orbitPointerId = e.pointerId;
      this.lastOrbitX = e.clientX;
      this.lastOrbitY = e.clientY;
      this.cameraCtrl.isOrbiting = true;
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    };
    this.onPointerMoveBound = (e: PointerEvent) => {
      if (this.activePointers.has(e.pointerId)) {
        this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }
      if (this.activePointers.size === 2) {
        const pts = Array.from(this.activePointers.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        if (this.lastPinchDist !== null) {
          const pinchDelta = this.lastPinchDist - dist;
          this.cameraCtrl.addZoomDelta(pinchDelta * 3.2);
        }
        this.lastPinchDist = dist;
        return;
      }
      if (e.pointerId !== this.orbitPointerId) return;
      const dx = e.clientX - this.lastOrbitX;
      const dy = e.clientY - this.lastOrbitY;
      this.lastOrbitX = e.clientX;
      this.lastOrbitY = e.clientY;
      if (this.screen === 'playing') {
        if (this.isWalking) {
          this.cameraCtrl.addWalkLookDelta(dx, dy, this.settings.gameplay.cameraSensitivity);
        } else {
          this.cameraCtrl.addOrbitDelta(dx, dy, this.settings.gameplay.cameraSensitivity);
        }
      } else {
        this.cameraCtrl.addShowcaseDelta(dx, dy);
      }
    };
    this.onPointerUpBound = (e: PointerEvent) => {
      this.activePointers.delete(e.pointerId);
      if (this.activePointers.size < 2) {
        this.lastPinchDist = null;
      }
      if (e.pointerId !== this.orbitPointerId) return;
      this.orbitPointerId = null;
      this.cameraCtrl.isOrbiting = false;
    };
    this.onWheelBound = (e: WheelEvent) => {
      e.preventDefault();
      this.cameraCtrl.addZoomDelta(e.deltaY);
    };
    this.onDblClickBound = () => {
      this.cameraCtrl.resetOrbit();
    };

    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    window.addEventListener('blur', this.onBlurBound);
    window.addEventListener('resize', this.onResizeBound);
    canvas.addEventListener('pointerdown', this.onPointerDownBound);
    canvas.addEventListener('pointermove', this.onPointerMoveBound);
    canvas.addEventListener('pointerup', this.onPointerUpBound);
    canvas.addEventListener('pointercancel', this.onPointerUpBound);
    canvas.addEventListener('wheel', this.onWheelBound, { passive: false });
    canvas.addEventListener('dblclick', this.onDblClickBound);

    this.lastTimestamp = performance.now();
    this.startLoop();
  }

  private handleResize(): void {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.syncUltraAndGraphicsState();
    this.renderer.render(this.scene, this.camera);
  }

  private isMobileGpu(): boolean {
    return (
      typeof navigator !== 'undefined' &&
      /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '')
    );
  }

  private computeTargetDpr(): number {
    if (this.isSoftwareGl) return 1;
    const eff = resolveEffectiveGraphicsConfig(this.settings.performance);
    if (eff.potatoMode) {
      return 0.65;
    }
    const preset = this.settings.performance.preset;
    const userScale = Math.max(0.6, Math.min(1.0, eff.resolutionScale || 1.0));
    const mobile = this.isMobileGpu();
    const maxDpr = mobile
      ? preset === 'ultra'
        ? 1.5
        : preset === 'high' || preset === 'custom'
          ? 1.25
          : preset === 'medium'
            ? 1.15
            : preset === 'low'
              ? 1.0
              : 0.85
      : eff.maxDpr;
    const nativeCap = Math.min(window.devicePixelRatio || 1, maxDpr);
    const effScale = preset === 'ultra' ? 1.0 : userScale;
    return Math.max(0.65, nativeCap * effScale);
  }

  private syncUltraAndGraphicsState(): void {
    const preset = this.settings.performance.preset;
    const eff = resolveEffectiveGraphicsConfig(this.settings.performance, this.isMobileGpu());
    const isUltra = preset === 'ultra' && !eff.potatoMode;
    const isSuperOpt = preset === 'super_optimized' || eff.potatoMode;
    const qualityScale = getUltraQualityFactor(preset, this.adminState.enabled);
    const viewMult = eff.potatoMode ? 0.65 : getEffectiveViewDistanceMultiplier(preset);
    const nearFrontier = isDeepFrontier(this.vehicleState.x, this.vehicleState.z);
    this.lastDeepFrontierState = nearFrontier;

    const viewRange = getViewDistanceRangeMeters(
      this.settings.performance.viewDistance,
      eff.potatoMode,
      eff.lod.quality,
      this.settings.performance.fogDensity ?? 0.35,
    );
    const isCosmicOrSpace = this.mapId === 'cosmic_frontier' || this.spaceTravelRuntime.active;
    const targetFar = nearFrontier
      ? 36000
      : isCosmicOrSpace
        ? Math.max(14000, Math.round(9200 * viewMult * eff.lod.cameraFarMult))
        : viewRange.cameraFar;
    if (Math.abs(targetFar - this.lastFarPlane) > 40) {
      this.lastFarPlane = targetFar;
      this.camera.far = targetFar;
      this.camera.updateProjectionMatrix();
    }

    const w = Math.max(2, this.container.clientWidth);
    const h = Math.max(2, this.container.clientHeight);
    const dpr = this.computeTargetDpr();

    if (!this.isSoftwareGl) {
      this.lastAdaptiveScale = isUltra
        ? 1.0
        : eff.potatoMode
          ? 0.65
          : isSuperOpt
            ? Math.min(0.85, this.settings.performance.resolutionScale)
            : this.settings.performance.resolutionScale;
      if (Math.abs(dpr - this.currentPixelRatio) >= 0.025) {
        this.currentPixelRatio = dpr;
        this.renderer.setPixelRatio(dpr);
      }
      this.renderer.shadowMap.enabled = eff.shadowsEnabled;
      this.renderer.shadowMap.type =
        eff.dynamicShadow.soft || isUltra ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    }
    this.renderer.toneMappingExposure = eff.potatoMode ? 1.15 : isUltra ? 1.02 : 1.12;

    this.world.setPerformanceMode(isSuperOpt);
    this.world.setLodQualityMultiplier(eff.lod.distanceMult);
    this.world.setPreloadConfig(
      eff.preloadEnabled,
      eff.preloadEnabled
        ? computePreloadRadiusMeters(
            this.vehicleState.speedKmh,
            eff.preloadPct,
            eff.preloadLookAheadSec,
          )
        : 0,
    );
    this.weather.setSuperOptimized(isSuperOpt);
    this.weather.setUltraLighting(
      isUltra && !isSuperOpt,
      qualityScale,
      eff.potatoMode ? 'off' : eff.dynamicShadow.quality,
      eff.dynamicShadow.enabled
        ? {
            mapSize: eff.dynamicShadow.mapSize,
            rangeMeters: eff.dynamicShadow.rangeMeters,
            farMeters: eff.dynamicShadow.farMeters,
            bias: eff.dynamicShadow.bias,
          }
        : undefined,
    );
    this.weather.applyEnvironment(
      this.scene,
      this.settings.gameplay.weather,
      this.settings.gameplay.timeOfDay,
      this.settings.performance.viewDistance,
      this.mapId,
      viewMult * eff.lod.distanceMult,
      nearFrontier,
    );
    // Synchronize linear/exp Fog with View Distance + LOD Quality + Fog Density
    if (!this.garageShowroomActive && !isCosmicOrSpace && this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.near = viewRange.fogNear;
      this.scene.fog.far = viewRange.fogFar;
    } else if (!this.garageShowroomActive && !isCosmicOrSpace && this.scene.fog instanceof THREE.FogExp2) {
      const fogBoost = 0.65 + (this.settings.performance.fogDensity ?? 0.35) * 1.1;
      this.scene.fog.density = Math.max(0.00008, Math.min(0.0032, (2.2 * fogBoost) / Math.max(500, viewRange.fogFar)));
    }
    this.spaceRenderer.setQuality(
      eff.potatoMode ? 'low' : this.settings.performance.spaceGraphicsQuality,
      eff.potatoMode || this.settings.performance.reduceVisualEffects,
    );
    this.cameraCtrl.setCameraEffectsEnabled(
      !eff.potatoMode && this.settings.gameplay.cameraEffectsEnabled,
    );
    this.world.setTextureAnisotropy(eff.anisotropy);
    this.carHandles?.setUltraPbr(
      isUltra || eff.ssr.level >= 2,
      Math.max(isUltra ? qualityScale : 0.85, 0.8) * eff.ssr.vehicleEnvScale,
    );
    const bloomVal = eff.bloomEnabled
      ? (this.settings.performance.bloomIntensity ?? (isUltra ? 0.6 : 0.45))
      : 0;
    const sharpenVal = eff.potatoMode ? 0 : (this.settings.performance.sharpeningLevel ?? 0.35);
    const shaderPreset = eff.potatoMode
      ? 'natural'
      : (this.settings.performance.shaderPreset ?? 'cinematic');
    const motionBlurOn = eff.motionBlurEnabled;
    const postFxWanted =
      !eff.potatoMode &&
      !isSuperOpt &&
      (isUltra ||
        motionBlurOn ||
        eff.ssr.level > 0 ||
        eff.volumetric.enabled ||
        (preset === 'high' && !this.isMobileGpu()) ||
        (preset === 'custom' &&
          (bloomVal > 0.05 ||
            sharpenVal > 0.05 ||
            Boolean(this.settings.performance.chromaticAberration) ||
            shaderPreset !== 'natural')));
    this.ultraPost.configure({
      enabled: postFxWanted,
      isSoftwareGl: this.isSoftwareGl,
      qualityScale: isUltra ? qualityScale : Math.max(0.7, qualityScale * 0.9),
      width: w,
      height: h,
      dpr,
      bloomIntensity: bloomVal,
      shaderPreset,
      volumetricRays: eff.volumetric.enabled && this.settings.performance.volumetricRays !== false,
      volumetricIntensity: eff.volumetric.intensity,
      volumetricSamples: eff.volumetric.samples,
      fogDiffusion: eff.volumetric.fogDiffusion,
      ssrStrength: eff.ssr.strength,
      ssrQualityLevel: eff.ssr.level,
      chromaticAberration: Boolean(this.settings.performance.chromaticAberration),
      sharpeningLevel: sharpenVal,
      textureSharpMult: eff.texture.sharpenMult,
      motionBlur: motionBlurOn,
      motionBlurMult: eff.motionBlurMult,
    });
  }

  private isSecretBoostTapEligible(): boolean {
    return (
      this.screen === 'playing' &&
      !this.isWalking &&
      this.adminState.unlocked &&
      this.adminState.enabled &&
      !this.adminState.powerBoosted
    );
  }

  private triggerSecretPowerBoost(): void {
    this.adminState = setAdminPowerBoosted(this.adminState, true);
    this.secretBoostBannerTimer = 4.5;
    this.audio.playUiClick(1080);
    this.callbacks.onAdminUpdate?.(this.adminState);
    this.pushHudSnapshot(true);
  }

  private handleKey(e: KeyboardEvent, down: boolean): void {
    if (this.renderSuspended) return;
    const activeEl = document.activeElement as HTMLElement | null;
    if (
      activeEl?.tagName === 'INPUT' ||
      activeEl?.tagName === 'TEXTAREA' ||
      activeEl?.tagName === 'SELECT' ||
      activeEl?.isContentEditable
    ) {
      return;
    }

    const code = e.code;

    // Secret 3-tap ACCELERATE detector on keyboard W/Up when Admin Mode active
    if ((code === 'ArrowUp' || code === 'KeyW') && !e.repeat) {
      const eligible = this.isSecretBoostTapEligible();
      if (down) {
        this.secretPowerTap.onPressDown(performance.now(), eligible);
      } else if (
        this.secretPowerTap.onPressUp(performance.now(), eligible, this.vehicleState.speedKmh)
      ) {
        this.triggerSecretPowerBoost();
      }
    }

    if (code === 'ArrowLeft' || code === 'KeyA') this.keyInputs.left = down;
    else if (code === 'ArrowRight' || code === 'KeyD') this.keyInputs.right = down;
    else if (code === 'ArrowUp' || code === 'KeyW') this.keyInputs.accelerate = down;
    else if (code === 'ArrowDown' || code === 'KeyS') this.keyInputs.brake = down;
    else if (code === 'KeyB' || code === 'KeyX') this.keyInputs.reverse = down;
    else if (code === 'Space') {
      this.keyInputs.handbrake = down;
      this.keyInputs.jump = down;
      if (down && this.isWalking && this.screen === 'playing') {
        this.walkJumpQueued = true;
      }
    } else if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'KeyN') {
      this.keyInputs.nitro = down;
    } else if (code === 'KeyQ') {
      this.heliYawKeyLeft = down;
    } else if (code === 'KeyE') {
      this.heliYawKeyRight = down;
      if (this.selectedVehicleId === 'ssc_thrust') {
        this.keyInputs.rocketBoost = down;
      }
    }

    if (down && this.screen === 'playing') {
      if (this.selectedVehicleId === 'helicopter' && !this.isWalking && !e.repeat) {
        if (code === 'KeyI') {
          this.toggleHelicopterEngine();
          return;
        } else if (code === 'KeyT') {
          this.triggerHelicopterTakeoff();
          return;
        } else if (code === 'KeyG') {
          this.triggerHelicopterLand();
          return;
        } else if (code === 'KeyV') {
          this.toggleHelicopterHover();
          return;
        }
      }
      if (this.selectedVehicleId === 'nasa_x43' && !this.isWalking && !e.repeat) {
        if (code === 'KeyI') {
          this.toggleAircraftEngine();
          return;
        } else if (code === 'KeyT') {
          this.triggerAircraftTakeoff();
          return;
        } else if (code === 'KeyG') {
          this.triggerAircraftLand();
          return;
        } else if (code === 'KeyV') {
          this.toggleAircraftStability();
          return;
        }
      }
      if (code === 'KeyC' && !this.isWalking) {
        this.cycleCamera();
      } else if (code === 'KeyL' && !this.isWalking) {
        this.toggleCameraLock();
      } else if (code === 'KeyH') {
        this.toggleUiHidden();
      } else if (code === 'KeyR' && !this.isWalking) {
        this.resetVehicleOnRoad();
      } else if (code === 'Equal' || code === 'NumpadAdd') {
        this.adjustZoom(-0.16);
      } else if (code === 'Minus' || code === 'NumpadSubtract') {
        this.adjustZoom(0.16);
      } else if (code === 'KeyF') {
        if (this.isWalking) {
          this.exitWalkingMode();
        } else if (
          this.selectedVehicleId !== 'super_human' &&
          this.selectedVehicleId !== 'sam_set' &&
          this.selectedVehicleId !== 'the_flash'
        ) {
          this.enterWalkingMode();
        }
      }
    }
  }

  public setTouchInput(action: keyof ControlInputs, active: boolean): void {
    if (action === 'accelerate') {
      const prev = this.touchInputs.accelerate;
      const eligible = this.isSecretBoostTapEligible();
      if (active && !prev) {
        this.secretPowerTap.onPressDown(performance.now(), eligible);
      } else if (!active && prev) {
        if (
          this.secretPowerTap.onPressUp(performance.now(), eligible, this.vehicleState.speedKmh)
        ) {
          this.triggerSecretPowerBoost();
        }
      }
    }
    this.touchInputs[action] = active;
    if (active) this.audio.init();
  }

  public setWalkJoystick(x: number, y: number): void {
    this.walkJoystick.x = Math.max(-1, Math.min(1, x));
    this.walkJoystick.y = Math.max(-1, Math.min(1, y));
    if (Math.hypot(x, y) > 0.1) this.audio.init();
  }

  public addWalkLook(dxPx: number, dyPx: number): void {
    this.cameraCtrl.addWalkLookDelta(dxPx, dyPx, this.settings.gameplay.cameraSensitivity);
  }

  public triggerWalkJump(): void {
    if (this.isWalking && this.screen === 'playing') {
      this.walkJumpQueued = true;
      this.audio.init();
    }
  }

  public setFormJoystick(x: number, y: number): void {
    this.formJoystick.x = Math.max(-1, Math.min(1, x));
    this.formJoystick.y = Math.max(-1, Math.min(1, y));
    if (Math.hypot(x, y) > 0.1) this.audio.init();
  }

  public addGameplayLook(dxPx: number, dyPx: number): void {
    this.cameraCtrl.addOrbitDelta(dxPx, dyPx, this.settings.gameplay.cameraSensitivity);
  }

  public triggerVehicleJump(): void {
    if (!this.isWalking && this.screen === 'playing') {
      this.formJumpQueued = true;
      this.audio.init();
    }
  }

  public enterWalkingMode(): boolean {
    if (
      this.isWalking ||
      this.screen !== 'playing' ||
      this.vehicleState.speedKmh >= 1.5 ||
      this.selectedVehicleId === 'super_human' ||
      this.selectedVehicleId === 'sam_set' ||
      this.selectedVehicleId === 'the_flash'
    ) {
      return false;
    }
    const rightX = Math.cos(this.vehicleState.heading);
    const rightZ = -Math.sin(this.vehicleState.heading);
    const spawnX = this.vehicleState.x - rightX * 1.95;
    const spawnZ = this.vehicleState.z - rightZ * 1.95;

    this.characterState = createInitialCharacterState(
      spawnX,
      spawnZ,
      this.vehicleState.heading,
      this.mapId,
    );
    this.isWalking = true;
    this.walkJoystick.x = 0;
    this.walkJoystick.y = 0;
    this.walkJumpQueued = false;
    this.clearAllInputs();

    this.characterHandles.root.visible = true;
    syncCharacterAnimation(this.characterHandles, this.characterState, this.elapsed);
    this.cameraCtrl.resetForWalking(this.characterState, this.camera);
    this.audio.playUiClick(580);
    this.pushHudSnapshot(true);
    return true;
  }

  public exitWalkingMode(): boolean {
    if (!this.isWalking) return false;
    const dist = Math.hypot(
      this.characterState.x - this.vehicleState.x,
      this.characterState.z - this.vehicleState.z,
    );
    if (dist > 4.2) return false;

    this.isWalking = false;
    this.characterHandles.root.visible = false;
    this.walkJoystick.x = 0;
    this.walkJoystick.y = 0;
    this.cameraCtrl.resetAtVehicle(this.vehicleState, this.camera);
    this.audio.playUiClick(760);
    this.pushHudSnapshot(true);
    return true;
  }

  public setHelicopterJoystick(x: number, y: number): void {
    this.helicopterControls.moveX = Math.max(-1, Math.min(1, x));
    this.helicopterControls.moveY = Math.max(-1, Math.min(1, y));
    if (Math.hypot(x, y) > 0.1) this.audio.init();
  }

  public setHelicopterVertical(ascend: boolean, descend: boolean): void {
    this.helicopterControls.ascend = ascend;
    this.helicopterControls.descend = descend;
    if (ascend || descend) this.audio.init();
  }

  public setHelicopterYaw(left: boolean, right: boolean): void {
    this.helicopterControls.yawLeft = left;
    this.helicopterControls.yawRight = right;
    if (left || right) this.audio.init();
  }

  public setHelicopterBoost(active: boolean): void {
    this.helicopterControls.boost = active;
    if (active) this.audio.init();
  }

  public toggleHelicopterEngine(): boolean {
    if (this.selectedVehicleId !== 'helicopter') return false;
    this.audio.init();
    const next = !this.helicopterRuntime.engineRunning;
    this.helicopterRuntime = {
      ...this.helicopterRuntime,
      engineRunning: next,
      autoTakeoff: next ? this.helicopterRuntime.autoTakeoff : false,
      autoLand: next ? this.helicopterRuntime.autoLand : false,
    };
    if (next) {
      this.audio.playHelicopterStartup();
    } else {
      this.audio.playHelicopterShutdown();
    }
    this.pushHudSnapshot(true);
    return next;
  }

  public triggerHelicopterTakeoff(): void {
    if (this.selectedVehicleId !== 'helicopter' || this.isWalking) return;
    this.audio.init();
    const wasRunning = this.helicopterRuntime.engineRunning;
    const groundY = getGroundHeight(this.vehicleState.x, this.vehicleState.z, this.mapId);
    const agl = Math.max(0, this.vehicleState.y - groundY);
    this.helicopterRuntime = {
      ...this.helicopterRuntime,
      engineRunning: true,
      autoTakeoff: true,
      autoLand: false,
      takeoffTargetAglM: Math.max(12, Math.round(agl + 10)),
    };
    if (!wasRunning) {
      this.audio.playHelicopterStartup();
    } else {
      this.audio.playUiClick(880);
    }
    this.pushHudSnapshot(true);
  }

  public triggerHelicopterLand(): void {
    if (this.selectedVehicleId !== 'helicopter' || this.isWalking) return;
    this.audio.init();
    this.helicopterRuntime = {
      ...this.helicopterRuntime,
      autoLand: true,
      autoTakeoff: false,
    };
    this.audio.playUiClick(620);
    this.pushHudSnapshot(true);
  }

  public toggleHelicopterHover(): boolean {
    if (this.selectedVehicleId !== 'helicopter') return false;
    this.audio.init();
    const next = !this.helicopterRuntime.hoverAssist;
    this.helicopterRuntime = {
      ...this.helicopterRuntime,
      hoverAssist: next,
    };
    this.audio.playUiClick(next ? 820 : 540);
    this.pushHudSnapshot(true);
    return next;
  }

  public setAircraftJoystick(x: number, y: number): void {
    this.aircraftControls.moveX = Math.max(-1, Math.min(1, x));
    this.aircraftControls.moveY = Math.max(-1, Math.min(1, y));
    if (Math.hypot(x, y) > 0.1) this.audio.init();
  }

  public setAircraftThrottle(up: boolean, down: boolean): void {
    this.aircraftControls.throttleUp = up;
    this.aircraftControls.throttleDown = down;
    if (up || down) this.audio.init();
  }

  public setAircraftVertical(ascend: boolean, descend: boolean): void {
    this.aircraftControls.ascend = ascend;
    this.aircraftControls.descend = descend;
    if (ascend || descend) this.audio.init();
  }

  public setAircraftYaw(left: boolean, right: boolean): void {
    this.aircraftControls.yawLeft = left;
    this.aircraftControls.yawRight = right;
    if (left || right) this.audio.init();
  }

  public setAircraftBoost(active: boolean): void {
    this.aircraftControls.boost = active;
    if (active) this.audio.init();
  }

  public toggleAircraftEngine(): boolean {
    if (this.selectedVehicleId !== 'nasa_x43') return false;
    this.audio.init();
    const next = !this.aircraftRuntime.engineRunning;
    this.aircraftRuntime = {
      ...this.aircraftRuntime,
      engineRunning: next,
      autoTakeoff: next ? this.aircraftRuntime.autoTakeoff : false,
      autoLand: next ? this.aircraftRuntime.autoLand : false,
    };
    if (next) {
      this.audio.playAircraftIgnition();
    } else {
      this.audio.playAircraftShutdown();
    }
    this.pushHudSnapshot(true);
    return next;
  }

  public triggerAircraftTakeoff(): void {
    if (this.selectedVehicleId !== 'nasa_x43' || this.isWalking) return;
    this.audio.init();
    const wasRunning = this.aircraftRuntime.engineRunning;
    const groundY = getGroundHeight(this.vehicleState.x, this.vehicleState.z, this.mapId);
    const agl = Math.max(0, this.vehicleState.y - groundY);
    this.aircraftRuntime = {
      ...this.aircraftRuntime,
      engineRunning: true,
      autoTakeoff: true,
      autoLand: false,
      takeoffTargetAglM: Math.max(42, Math.round(agl + 28)),
    };
    if (!wasRunning) {
      this.audio.playAircraftIgnition();
    } else {
      this.audio.playUiClick(920);
    }
    this.pushHudSnapshot(true);
  }

  public triggerAircraftLand(): void {
    if (this.selectedVehicleId !== 'nasa_x43' || this.isWalking) return;
    this.audio.init();
    this.aircraftRuntime = {
      ...this.aircraftRuntime,
      autoLand: true,
      autoTakeoff: false,
    };
    this.audio.playUiClick(620);
    this.pushHudSnapshot(true);
  }

  public toggleAircraftStability(): boolean {
    if (this.selectedVehicleId !== 'nasa_x43') return false;
    this.audio.init();
    const next = !this.aircraftRuntime.stabilityAssist;
    this.aircraftRuntime = {
      ...this.aircraftRuntime,
      stabilityAssist: next,
    };
    this.audio.playUiClick(next ? 820 : 540);
    this.pushHudSnapshot(true);
    return next;
  }

  public clearAllInputs(): void {
    for (const k of Object.keys(this.keyInputs) as (keyof ControlInputs)[]) {
      this.keyInputs[k] = false;
      this.touchInputs[k] = false;
    }
    this.heliYawKeyLeft = false;
    this.heliYawKeyRight = false;
    this.helicopterControls = {
      moveX: 0,
      moveY: 0,
      yawLeft: false,
      yawRight: false,
      ascend: false,
      descend: false,
      boost: false,
    };
    this.aircraftControls = {
      moveX: 0,
      moveY: 0,
      yawLeft: false,
      yawRight: false,
      throttleUp: false,
      throttleDown: false,
      ascend: false,
      descend: false,
      boost: false,
    };
  }

  private getMergedInputs(): ControlInputs {
    const out = this.mergedInputsScratch;
    out.left = this.keyInputs.left || this.touchInputs.left;
    out.right = this.keyInputs.right || this.touchInputs.right;
    out.accelerate = this.keyInputs.accelerate || this.touchInputs.accelerate;
    out.brake = this.keyInputs.brake || this.touchInputs.brake;
    out.reverse = this.keyInputs.reverse || this.touchInputs.reverse;
    out.handbrake = this.keyInputs.handbrake || this.touchInputs.handbrake;
    out.nitro = this.keyInputs.nitro || this.touchInputs.nitro;
    out.rocketBoost = this.keyInputs.rocketBoost || this.touchInputs.rocketBoost;
    out.drift = this.keyInputs.drift || this.touchInputs.drift;
    out.speedForce = this.keyInputs.speedForce || this.touchInputs.speedForce;
    out.jump = this.keyInputs.jump || this.touchInputs.jump;
    return out;
  }

  public setHyperdriverX14Unlocked(unlocked: boolean): void {
    this.hyperdriverX14Unlocked = unlocked;
    this.pushHudSnapshot(true);
  }

  public toggleDoors(): boolean {
    if (this.selectedVehicleId !== 'hyperdriver_x14' && this.selectedVehicleId !== 'helicopter') {
      return false;
    }
    if (this.vehicleState.speedKmh >= 15) {
      this.doorsOpen = false;
    } else {
      this.doorsOpen = !this.doorsOpen;
    }
    this.audio.playUiClick(this.doorsOpen ? 820 : 540);
    this.pushHudSnapshot(true);
    return this.doorsOpen;
  }

  public setGarageAutoRotate(enabled: boolean): void {
    this.garageAutoRotateEnabled = enabled;
    this.cameraCtrl.showcaseAutoRotate = enabled;
  }

  public setGaragePanoramic(enabled: boolean): void {
    this.garagePanoramic = enabled;
  }

  public setGarageCameraAngle(angle: GarageCameraAngle): void {
    this.cameraCtrl.setGarageAnglePreset(angle);
    if (this.showcaseMode === 'garage') {
      this.garageAutoRotateEnabled = angle === 'exterior';
      this.cameraCtrl.showcaseAutoRotate = this.garageAutoRotateEnabled;
    }
  }

  private enterGarageShowroom(): void {
    if (this.garageShowroomActive) return;
    this.garageShowroomActive = true;
    this.garageSavedBackground = this.scene.background;
    this.garageSavedFog = this.scene.fog;
    this.garageHiddenObjects = [];
    for (const child of this.scene.children) {
      if (child === this.garageShowroom.root) continue;
      if (this.carHandles && child === this.carHandles.root) continue;
      this.garageHiddenObjects.push({ obj: child, prevVisible: child.visible });
      child.visible = false;
    }
    this.scene.background = new THREE.Color(0x060b14);
    this.scene.fog = new THREE.FogExp2(0x060b14, 0.015);
    this.garageShowroom.resetTurntableYaw();
    this.garageShowroom.setVisible(true);
    this.garageShowroom.update(
      0.016,
      this.vehicleState.x,
      this.vehicleState.y,
      this.vehicleState.z,
      false,
      this.getGaragePlatformScale(),
    );
    this.garageRevealScale = 0.94;
    this.garageRevealLiftY = 0.14;
    this.remoteTagLayer.classList.add('hidden');
  }

  private exitGarageShowroom(): void {
    if (!this.garageShowroomActive) return;
    this.garageShowroomActive = false;
    this.garagePanoramic = false;
    this.garageShowroom.setVisible(false);
    for (const entry of this.garageHiddenObjects) {
      entry.obj.visible = entry.prevVisible;
    }
    this.garageHiddenObjects = [];
    this.scene.background = this.garageSavedBackground;
    this.scene.fog = this.garageSavedFog;
    this.garageSavedBackground = null;
    this.garageSavedFog = null;
    this.garageRevealScale = 1.0;
    this.garageRevealLiftY = 0;
    this.cameraCtrl.clearShowcaseViewOffset(this.camera);
    if (this.carHandles) {
      this.carHandles.root.scale.setScalar(1.0);
    }
  }

  private getGaragePlatformScale(): number {
    if (this.selectedVehicleId === 'helicopter') return 1.56;
    if (this.selectedVehicleId === 'nasa_x43') return 1.32;
    if (this.selectedVehicleId === 'motohyper') return 0.84;
    if (
      this.selectedVehicleId === 'super_human' ||
      this.selectedVehicleId === 'sam_set' ||
      this.selectedVehicleId === 'the_flash'
    ) {
      return 0.68;
    }
    return 1.0;
  }

  public setEquippedAccessories(ids: EquippedAccessoryId[]): void {
    this.equippedAccessories = [...ids];
    this.rebuildCarModel();
  }

  public startTimerAutopilot(targetKm: number, minutes: number, seconds: number): void {
    const plan = computeTimerAutopilotPlan(targetKm, minutes, seconds);
    if (!plan.valid) return;
    if (this.isWalking) {
      this.exitWalkingMode();
    }
    const spec = VEHICLES[this.selectedVehicleId];
    const { bonusSpeedKmh } = computeShopUpgradeBonuses(this.ownedShopItems);
    const ignoreBonus =
      this.adminState.enabled ||
      this.selectedVehicleId === 'sam_set' ||
      this.selectedVehicleId === 'the_flash' ||
      this.selectedVehicleId === 'nasa_x43';
    const cap = getEffectiveMaxSpeedKmh(
      spec.maxSpeedKmh + (ignoreBonus ? 0 : bonusSpeedKmh),
      this.adminState.enabled,
      this.adminState.speedTier,
      this.selectedVehicleId,
    );
    const targetSpeedKmh = Math.max(10, Math.min(cap, Math.round(plan.requiredSpeedKmh)));
    this.cruiseTargetKmh = targetSpeedKmh;
    this.timerAutopilot = {
      active: true,
      targetKm: plan.targetKm,
      targetDurationSec: plan.targetDurationSec,
      elapsedSec: 0,
      coveredMeters: 0,
      targetSpeedKmh,
      completed: false,
    };
    this.audio.init();
    this.audio.playUiClick(840);
    this.pushHudSnapshot(true);
  }

  public stopTimerAutopilot(): void {
    this.timerAutopilot = {
      ...this.timerAutopilot,
      active: false,
    };
    this.cruiseTargetKmh = null;
    this.pushHudSnapshot(true);
  }

  public setLockedHp(hp: number | null): void {
    if (hp === null || !Number.isFinite(hp) || hp <= 0) {
      this.lockedHp = null;
    } else {
      this.lockedHp = Math.max(1, Math.min(10_000_000_000, Math.round(hp)));
    }
    this.audio.playUiClick(this.lockedHp !== null ? 860 : 520);
    this.pushHudSnapshot(true);
  }

  private getCurrentMaxSpeedCapKmh(): number {
    const spec = VEHICLES[this.selectedVehicleId];
    const { bonusSpeedKmh } = computeShopUpgradeBonuses(this.ownedShopItems);
    const baseCap = getEffectiveMaxSpeedKmh(
      spec.maxSpeedKmh,
      this.adminState.enabled,
      this.adminState.speedTier,
      this.selectedVehicleId,
    );
    return this.selectedVehicleId === 'sam_set' ||
      this.selectedVehicleId === 'the_flash' ||
      this.selectedVehicleId === 'nasa_x43' ||
      this.adminState.enabled
      ? baseCap
      : baseCap + bonusSpeedKmh;
  }

  private clampSpeedLocksToVehicleCap(): void {
    const cap = this.getCurrentMaxSpeedCapKmh();
    if (this.lockedMaxSpeedKmh !== null && this.lockedMaxSpeedKmh > cap) {
      this.lockedMaxSpeedKmh = cap;
    }
    const effectiveCap =
      this.lockedMaxSpeedKmh !== null ? Math.min(cap, this.lockedMaxSpeedKmh) : cap;
    if (this.cruiseTargetKmh !== null && this.cruiseTargetKmh > effectiveCap) {
      this.cruiseTargetKmh = effectiveCap;
    }
  }

  public setLockedMaxSpeedKmh(kmh: number | null): void {
    if (kmh === null || !Number.isFinite(kmh) || kmh <= 0) {
      this.lockedMaxSpeedKmh = null;
    } else {
      const cap = this.getCurrentMaxSpeedCapKmh();
      this.lockedMaxSpeedKmh = Math.max(1, Math.min(cap, Math.round(kmh)));
      if (this.cruiseTargetKmh !== null && this.cruiseTargetKmh > this.lockedMaxSpeedKmh) {
        this.cruiseTargetKmh = this.lockedMaxSpeedKmh;
      }
    }
    this.audio.playUiClick(this.lockedMaxSpeedKmh !== null ? 900 : 520);
    this.pushHudSnapshot(true);
  }

  public setWorldTimeScale(scale: number): void {
    if (!Number.isFinite(scale)) return;
    this.worldTimeScale = Math.max(0, Math.min(10, Number(scale.toFixed(2))));
    this.audio.playUiClick(this.worldTimeScale === 0 ? 420 : 780);
    this.pushHudSnapshot(true);
  }

  public toggleTimeControlUnlocked(): boolean {
    this.timeControlUnlocked = !this.timeControlUnlocked;
    if (!this.timeControlUnlocked) {
      this.worldTimeScale = 1.0;
    }
    this.audio.playUiClick(this.timeControlUnlocked ? 920 : 500);
    this.pushHudSnapshot(true);
    return this.timeControlUnlocked;
  }

  public summonNpcSpeed(speedKmh: number): boolean {
    const activeX = this.isWalking ? this.characterState.x : this.vehicleState.x;
    const activeZ = this.isWalking ? this.characterState.z : this.vehicleState.z;
    const heading = this.isWalking ? this.characterState.yaw : this.vehicleState.heading;
    const ok = this.traffic.summonNpcAtSpeed(
      speedKmh,
      activeX,
      activeZ,
      heading,
      this.settings.performance.trafficDensity,
      this.mapId,
    );
    if (ok) {
      this.audio.playUiClick(940);
    }
    return ok;
  }

  public toggleAdminGodMode(): boolean {
    if (!this.adminState.unlocked) return false;
    this.adminGodMode = !this.adminGodMode;
    if (this.adminGodMode) {
      this.vehicleState.nitroEnergy = 100;
      this.adminState = { ...this.adminState, enabled: true };
    }
    this.audio.playUiClick(this.adminGodMode ? 1040 : 480);
    this.pushHudSnapshot(true);
    return this.adminGodMode;
  }

  public setAdminGodMode(enabled: boolean): void {
    if (!this.adminState.unlocked) return;
    this.adminGodMode = enabled;
    if (enabled) {
      this.vehicleState.nitroEnergy = 100;
      this.adminState = { ...this.adminState, enabled: true };
    }
    this.pushHudSnapshot(true);
  }

  public setAdminGravityScale(factor: number | null): number | null {
    if (!this.adminState.unlocked) return null;
    if (factor === null) {
      this.adminGravityScale = null;
    } else {
      this.adminGravityScale = Math.max(0.02, Math.min(4.0, factor));
      this.adminState = { ...this.adminState, enabled: true };
    }
    this.audio.playUiClick(760);
    return this.adminGravityScale;
  }

  public toggleAdminTrafficCleared(): boolean {
    if (!this.adminState.unlocked) return false;
    this.adminTrafficCleared = !this.adminTrafficCleared;
    if (this.adminTrafficCleared) {
      this.traffic.step(this.vehicleState.x, this.vehicleState.z, 0, 0.016, this.mapId);
    }
    this.audio.playUiClick(this.adminTrafficCleared ? 620 : 880);
    return this.adminTrafficCleared;
  }

  public adminBoostSpeed(speedKmh: number): { ok: boolean; message: string } {
    if (!this.adminState.unlocked) {
      return { ok: false, message: 'Cần quyền Admin đã xác minh.' };
    }
    const clampedKmh = Math.max(10, Math.min(360_000_000, speedKmh));
    const speedMs = clampedKmh / 3.6;
    const fwdX = -Math.sin(this.vehicleState.heading);
    const fwdZ = -Math.cos(this.vehicleState.heading);
    this.adminState = { ...this.adminState, enabled: true };
    this.vehicleState.vx = fwdX * speedMs;
    this.vehicleState.vz = fwdZ * speedMs;
    this.vehicleState.forwardSpeedMs = speedMs;
    this.vehicleState.lateralSpeedMs = 0;
    this.vehicleState.speedMs = speedMs;
    this.vehicleState.speedKmh = clampedKmh;
    this.vehicleState.topSpeedReachedKmh = Math.max(
      this.vehicleState.topSpeedReachedKmh,
      clampedKmh,
    );
    this.audio.playUiClick(1120);
    this.pushHudSnapshot(true);
    return {
      ok: true,
      message: `Đã kích tốc tức thì lên ${clampedKmh.toLocaleString()} km/h!`,
    };
  }

  public adminTeleportCoords(x: number, z: number): { ok: boolean; message: string } {
    if (!this.adminState.unlocked) {
      return { ok: false, message: 'Cần quyền Admin đã xác minh.' };
    }
    if (!Number.isFinite(x) || !Number.isFinite(z)) {
      return { ok: false, message: 'Tọa độ không hợp lệ.' };
    }
    if (this.spaceTravelRuntime.active) {
      return { ok: false, message: 'Hãy bấm Exit Space trước khi dịch chuyển tọa độ.' };
    }
    const gy = getGroundHeight(x, z, this.mapId);
    this.vehicleState.x = x;
    this.vehicleState.z = z;
    this.vehicleState.y = gy;
    this.vehicleState.vx = 0;
    this.vehicleState.vy = 0;
    this.vehicleState.vz = 0;
    this.vehicleState.speedMs = 0;
    this.vehicleState.speedKmh = 0;
    this.vehicleState.grounded = true;
    this.world.update(x, z, this.settings.performance.viewDistance, undefined, undefined, this.envElapsed, true);
    this.cameraCtrl.resetAtVehicle(this.vehicleState, this.camera);
    this.audio.playUiClick(980);
    this.pushHudSnapshot(true);
    return {
      ok: true,
      message: `Đã dịch chuyển tới X=${Math.round(x)}, Z=${Math.round(z)}!`,
    };
  }

  public adminSetWeatherPreset(
    preset: 'clear' | 'rain' | 'storm' | 'fog' | 'morning' | 'noon' | 'sunset' | 'night',
  ): { ok: boolean; message: string } {
    if (!this.adminState.unlocked) {
      return { ok: false, message: 'Cần quyền Admin đã xác minh.' };
    }
    if (preset === 'morning' || preset === 'noon' || preset === 'sunset' || preset === 'night') {
      this.settings.gameplay.timeOfDay = preset;
    } else if (preset === 'storm') {
      this.settings.gameplay.weather = 'rain';
      this.settings.gameplay.timeOfDay = 'night';
    } else {
      this.settings.gameplay.weather = preset;
    }
    this.weather.applyEnvironment(
      this.scene,
      this.settings.gameplay.weather,
      this.settings.gameplay.timeOfDay,
      this.settings.performance.viewDistance,
      this.mapId,
    );
    this.audio.playUiClick(820);
    return { ok: true, message: `Đã đổi môi trường sang "${preset.toUpperCase()}"!` };
  }

  public adminAnnounce(message: string): { ok: boolean; message: string } {
    if (!this.adminState.unlocked) {
      return { ok: false, message: 'Cần quyền Admin đã xác minh.' };
    }
    const clean = message.trim().slice(0, 140);
    if (!clean) {
      return { ok: false, message: 'Nội dung thông báo không được trống.' };
    }
    if (this.mpClient.isConnectedInRoom()) {
      this.mpClient.sendChat(`[ADMIN] ${clean}`);
    }
    this.lastSonicBoomLabel = `[ADMIN] ${clean}`;
    this.lastSonicBoomTimer = 4.5;
    this.audio.playUiClick(1080);
    this.pushHudSnapshot(true);
    return { ok: true, message: `Đã phát thông báo Admin: "${clean}"` };
  }

  public setOwnedShopItems(items: string[]): void {
    this.ownedShopItems = Array.isArray(items) ? [...items] : ['theme_amber_obsidian'];
    this.clampSpeedLocksToVehicleCap();
    this.pushHudSnapshot(true);
  }

  public rebuildCarModel(): void {
    if (this.carHandles) {
      this.scene.remove(this.carHandles.root);
      this.carHandles.dispose();
    }
    const spec = VEHICLES[this.selectedVehicleId];
    this.carHandles = buildHypercarModel(
      spec,
      this.customization,
      this.isSoftwareGl,
      this.equippedAccessories,
    );
    this.carHandles.setUltraPbr(
      this.settings.performance.preset === 'ultra',
      getUltraQualityFactor(this.settings.performance.preset, this.adminState.enabled),
    );
    this.carHandles.setDoorsOpen?.(
      (this.selectedVehicleId === 'hyperdriver_x14' || this.selectedVehicleId === 'helicopter') &&
        this.doorsOpen,
      1,
    );
    this.lastFlameColorHex = -1;
    this.lastBodyFireColorHex = -1;
    this.wasThermal = false;
    this.lastCockpitHiddenState = null;
    this.scene.add(this.carHandles.root);
    this.syncCarTransform(0.016);
  }

  public updateVehicleAndCustomization(
    vehicleId: VehicleStyleId,
    custom: VehicleCustomization,
  ): void {
    const allowGaragePreview = this.showcaseMode === 'garage';
    const safeVehicleId: VehicleStyleId =
      vehicleId === 'super_human' && !this.adminState.unlocked && !allowGaragePreview
        ? 'european_hypercar'
        : vehicleId;
    const prevId = this.selectedVehicleId;
    this.selectedVehicleId = safeVehicleId;
    this.customization = { ...custom, vehicleId: safeVehicleId };
    if (safeVehicleId !== 'hyperdriver_x14' && safeVehicleId !== 'helicopter') {
      this.doorsOpen = false;
    }
    if (prevId !== safeVehicleId) {
      if (prevId === 'helicopter' || prevId === 'nasa_x43') {
        const gY = getGroundHeight(this.vehicleState.x, this.vehicleState.z, this.mapId);
        this.vehicleState.y = gY;
        this.vehicleState.vy = 0;
        this.vehicleState.grounded = true;
      }
      this.helicopterRuntime = createInitialHelicopterRuntime();
      this.vehicleState.helicopter = getHelicopterDefaultTelemetry();
      this.aircraftRuntime = createInitialAircraftRuntime();
      this.vehicleState.aircraft = getAircraftDefaultTelemetry();
    }
    this.clampSpeedLocksToVehicleCap();
    this.rebuildCarModel();
    if (this.showcaseMode === 'garage' && prevId !== safeVehicleId) {
      this.garageShowroom.triggerSwitchTransition();
    }
    if (this.showcaseMode === 'garage' || this.showcaseMode === 'title') {
      this.renderCurrentScene();
    }
    if (safeVehicleId === 'hyperdriver_x14' && prevId !== 'hyperdriver_x14') {
      this.audio.playHyperdriverStartup();
    }
    if (safeVehicleId === 'sam_set' && prevId !== 'sam_set') {
      if (this.screen === 'playing') {
        this.samSetCutsceneTimer = this.samSetCutsceneDuration;
        this.samSetCutscenePending = false;
        this.audio.playSamSetCutsceneSfx();
      } else {
        this.samSetCutscenePending = true;
      }
    }
    if (safeVehicleId === 'the_flash' && prevId !== 'the_flash') {
      this.audio.playSpeedForceTrigger();
    }
    this.pushHudSnapshot(true);
  }

  public setMap(mapId: MapId): void {
    if (this.mapId === mapId) return;
    if (this.spaceTravelRuntime.active) {
      this.exitSpaceTravel();
    }
    this.mapId = mapId;
    this.isWalking = false;
    this.characterHandles.root.visible = false;
    this.helicopterRuntime = createInitialHelicopterRuntime();
    this.aircraftRuntime = createInitialAircraftRuntime();
    this.world.setMap(mapId);
    this.world.setWorldHidden(false);
    this.weather.setSpaceTravelHidden(false);
    this.syncUltraAndGraphicsState();

    const mapMeta = MAPS_META[mapId];
    this.spawnPoint = {
      x: mapMeta.spawnX,
      z: mapMeta.spawnZ,
      heading: mapMeta.spawnHeading,
    };
    this.vehicleState = createInitialVehicleState(
      mapMeta.spawnX,
      mapMeta.spawnZ,
      mapMeta.spawnHeading,
      mapId,
    );
    this.vehicleState.helicopter = getHelicopterDefaultTelemetry();
    this.vehicleState.aircraft = getAircraftDefaultTelemetry();
    this.vehicleState.activeHorsepower = VEHICLES[this.selectedVehicleId].horsepower;
    this.modeTracker = createModeTracker(
      this.modeTracker.mode,
      this.vehicleState.distanceMeters,
      mapId,
    );
    this.cruiseTargetKmh = null;
    this.timerAutopilot.active = false;
    this.snapSlopeToGround();
    this.vehicleCtrl.reset();
    this.traffic.realignForMap(mapId, mapMeta.spawnX, mapMeta.spawnZ);
    this.weather.applyEnvironment(
      this.scene,
      this.settings.gameplay.weather,
      this.settings.gameplay.timeOfDay,
      this.settings.performance.viewDistance,
      mapId,
    );
    this.world.update(
      this.vehicleState.x,
      this.vehicleState.z,
      this.settings.performance.viewDistance,
      undefined,
      undefined,
      this.elapsed,
      true,
    );
    this.syncCarTransform(0.016);
    this.cameraCtrl.resetAtVehicle(this.vehicleState, this.camera);
    this.renderCurrentScene();
    this.pushHudSnapshot(true);
  }



  private renderCurrentScene(): void {
    if (this.ultraPost.isActive()) {
      const sunVis = this.weather.getSunScreenUv(this.camera, this.sunScreenUv);
      const speedNorm = this.adminState.enabled
        ? Math.min(1, Math.log10(1 + this.vehicleState.speedKmh / 120) / 3.2)
        : Math.min(1, this.vehicleState.speedKmh / 480);
      this.ultraPost.render(
        this.elapsed,
        speedNorm,
        this.sunScreenUv,
        sunVis,
        Boolean(this.vehicleState.underwater),
        this.passingShock,
      );
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  public setCruiseTargetKmh(kmh: number | null): void {
    if (kmh === null || !Number.isFinite(kmh)) {
      this.cruiseTargetKmh = null;
    } else {
      const spec = VEHICLES[this.selectedVehicleId];
      const { bonusSpeedKmh } = computeShopUpgradeBonuses(this.ownedShopItems);
      const ignoreBonus =
        this.adminState.enabled ||
        this.selectedVehicleId === 'sam_set' ||
        this.selectedVehicleId === 'the_flash' ||
        this.selectedVehicleId === 'nasa_x43';
      const cap = getEffectiveMaxSpeedKmh(
        spec.maxSpeedKmh + (ignoreBonus ? 0 : bonusSpeedKmh),
        this.adminState.enabled,
        this.adminState.speedTier,
        this.selectedVehicleId,
      );
      this.cruiseTargetKmh = Math.max(0, Math.min(cap, Math.round(kmh)));
    }
    this.pushHudSnapshot(true);
  }

  public setMusicStyle(style: MusicStyleId): void {
    this.audio.setMusicStyle(style);
    this.settings = {
      ...this.settings,
      audio: { ...this.settings.audio, musicStyle: style },
    };
    this.callbacks.onAudioSettingsSync?.({ musicStyle: style });
    this.pushHudSnapshot(true);
  }

  public setMusicPlaying(playing: boolean): void {
    this.audio.init();
    this.audio.setMusicPlaying(playing);
    this.settings = {
      ...this.settings,
      audio: { ...this.settings.audio, musicPlaying: playing },
    };
    this.callbacks.onAudioSettingsSync?.({ musicPlaying: playing });
    this.pushHudSnapshot(true);
  }

  public updateSettings(next: GameSettings): void {
    this.settings = next;
    this.audio.setSettings(next.audio);
    this.pedestrians?.setDensity(next.performance.pedestrianDensity ?? 0.5);
    this.syncUltraAndGraphicsState();
    this.pushHudSnapshot(true);
  }

  public setLightSpeedMode(mode: LightSpeedMode): void {
    this.lightSpeedRuntime = setLightSpeedMode(this.lightSpeedRuntime, mode);
    this.pushHudSnapshot(true);
  }

  public setLightSpeedConstantTarget(targetKms: number): void {
    this.lightSpeedRuntime = setLightSpeedConstantTarget(this.lightSpeedRuntime, targetKms);
    this.pushHudSnapshot(true);
  }

  public startReplay(): boolean {
    const ok = this.replay.startPlayback();
    if (ok) this.pushHudSnapshot(true);
    return ok;
  }

  public stopReplay(): void {
    this.replay.stopPlayback();
    this.pushHudSnapshot(true);
  }

  public setReplayCameraPreset(preset: ReplayCameraPreset): void {
    this.replay.setCameraPreset(preset);
    this.pushHudSnapshot(true);
  }

  public setReplaySeekRatio(ratio: number): void {
    this.replay.seekRatio(ratio);
  }

  public setPhotoModeActive(active: boolean): void {
    this.photoModeActive = Boolean(active);
    this.pushHudSnapshot(true);
  }

  public unlockAudioAfterStartGate(): void {
    this.audio.init();
    this.audio.bootBackgroundMusic();
  }

  public setRenderSuspended(suspended: boolean): void {
    const next = Boolean(suspended);
    if (this.renderSuspended === next) return;
    this.renderSuspended = next;
    if (next) {
      this.clearAllInputs();
    } else {
      this.lastTimestamp = performance.now();
      if (!this.disposed && this.loopTickFn) {
        cancelAnimationFrame(this.frameId);
        clearTimeout(this.frameId);
        this.frameId = requestAnimationFrame(this.loopTickFn);
      }
    }
  }

  public capturePhotoDataUrl(): string | null {
    try {
      this.renderer.render(this.scene, this.camera);
      return this.renderer.domElement.toDataURL('image/png');
    } catch {
      return null;
    }
  }

  public resetWorldState(): void {
    this.adminGravityScale = null;
    this.adminGodMode = false;
    this.adminTrafficCleared = false;
    this.traffic.setHiddenForSpaceTravel(false);
    this.pedestrians?.setEnabled(true);
    this.replay.clear();
    this.resetVehicleOnRoad();
    this.pushHudSnapshot(true);
  }

  public setSpawnAtCurrent(): void {
    this.spawnPoint = {
      x: this.vehicleState.x,
      z: this.vehicleState.z,
      heading: this.vehicleState.heading,
    };
  }

  public getDiagnosticsInfo() {
    const perf = this.perf.getReport();
    return {
      fps: perf.fps,
      minFps: this.minFpsSample < 999 ? Math.round(this.minFpsSample) : perf.fps,
      avgFps: this.fpsSampleCount > 0 ? Math.round(this.fpsSum / this.fpsSampleCount) : perf.fps,
      drawCalls: this.renderer.info.render.calls,
      activePedestrians: this.pedestrians?.getActiveCount() ?? 0,
      worldObjectCount: this.scene.children.length,
    };
  }

  public updateAdminState(next: AdminState): void {
    this.adminState = next;
    this.secretPowerTap.reset();
    this.clampSpeedLocksToVehicleCap();
    this.syncUltraAndGraphicsState();
    this.pushHudSnapshot(true);
  }

  public setAdminSpeedTier(tier: AdminSpeedTier): void {
    const next = applyAdminSpeedTier(this.adminState, tier);
    this.adminState = next;
    this.clampSpeedLocksToVehicleCap();
    this.callbacks.onAdminUpdate?.(next);
    this.audio.playUiClick(tier === 'adminsss' ? 1180 : tier === 'admins' ? 980 : 760);
    this.syncUltraAndGraphicsState();
    this.pushHudSnapshot(true);
  }

  public spawnSpeedModel(modelId: string): { ok: boolean; reason?: string } {
    this.audio.init();
    const res = this.modelVisualizer.spawnModel(
      modelId,
      this.vehicleState.x,
      this.vehicleState.z,
      this.vehicleState.heading,
      this.mapId,
    );
    if (res.ok) {
      this.audio.playUiClick(820);
      this.pushHudSnapshot(true);
    }
    return { ok: res.ok, reason: res.error };
  }

  public despawnSpeedModel(instanceId: number): void {
    this.modelVisualizer.despawnModel(instanceId);
    this.audio.playUiClick(540);
    this.pushHudSnapshot(true);
  }

  public clearSpeedModels(): void {
    this.modelVisualizer.clearAll();
    this.audio.playUiClick(460);
    this.pushHudSnapshot(true);
  }

  public jumpToStraightHighway(): void {
    if (this.mapId !== 'horizon_valley' && this.mapId !== 'desert_frontier') {
      this.setMap('horizon_valley');
    } else {
      this.teleportToZone('highway');
    }
    this.audio.playUiClick(840);
    this.pushHudSnapshot(true);
  }

  public setObserverMode(enabled: boolean): boolean {
    const activeX = this.isWalking ? this.characterState.x : this.vehicleState.x;
    const activeZ = this.isWalking ? this.characterState.z : this.vehicleState.z;
    const activeH = this.isWalking ? this.characterState.yaw : this.vehicleState.heading;
    this.observer.setEnabled(enabled, activeX, activeZ, activeH, this.mapId);
    if (enabled) {
      this.cameraCtrl.resetObserverBlend();
    } else if (this.isWalking) {
      this.cameraCtrl.resetForWalking(this.characterState, this.camera);
    } else {
      this.cameraCtrl.resetAtVehicle(this.vehicleState, this.camera);
    }
    this.audio.playUiClick(enabled ? 880 : 620);
    this.pushHudSnapshot(true);
    return this.observer.active;
  }

  public toggleObserverMode(): boolean {
    return this.setObserverMode(!this.observer.active);
  }

  public updateObserverSettings(patch: Partial<ObserverSettings>): void {
    this.observer.updateSettings(patch);
    this.pushHudSnapshot(true);
  }

  public placeObserverAhead(): void {
    const activeX = this.isWalking ? this.characterState.x : this.vehicleState.x;
    const activeZ = this.isWalking ? this.characterState.z : this.vehicleState.z;
    const activeH = this.isWalking ? this.characterState.yaw : this.vehicleState.heading;
    this.observer.placeAheadOfPlayer(activeX, activeZ, activeH, this.mapId, 180);
    this.cameraCtrl.resetObserverBlend();
    this.audio.playUiClick(800);
    this.pushHudSnapshot(true);
  }

  public setScreen(screen: GameScreenState, showcase: 'title' | 'garage' | 'none' = 'none'): void {
    this.screen = screen;
    this.showcaseMode = showcase;
    if (showcase !== 'garage' && this.selectedVehicleId === 'super_human' && !this.adminState.unlocked) {
      this.selectedVehicleId = 'european_hypercar';
      this.customization = { ...this.customization, vehicleId: 'european_hypercar' };
      this.rebuildCarModel();
    }
    if (showcase === 'garage') {
      this.enterGarageShowroom();
      this.garageAutoRotateEnabled = true;
      this.cameraCtrl.setGarageAnglePreset('exterior');
      this.cameraCtrl.showcaseAutoRotate = true;
      this.garagePanoramic = false;
    } else {
      this.exitGarageShowroom();
    }
    document.body.dataset.state = screen;
    if (screen === 'playing') {
      this.lastTimestamp = performance.now();
      this.audio.init();
      this.audio.bootBackgroundMusic();
      this.audio.resumeLoops();
      if (this.selectedVehicleId === 'hyperdriver_x14' && !this.isWalking) {
        this.audio.playHyperdriverStartup();
      } else if (this.selectedVehicleId === 'sam_set' && !this.isWalking && this.samSetCutscenePending) {
        this.samSetCutscenePending = false;
        this.samSetCutsceneTimer = this.samSetCutsceneDuration;
        this.audio.playSamSetCutsceneSfx();
      }
      if (this.isWalking) {
        this.cameraCtrl.resetForWalking(this.characterState, this.camera);
      } else {
        this.cameraCtrl.resetAtVehicle(this.vehicleState, this.camera);
      }
    } else if (screen === 'paused') {
      this.clearAllInputs();
      this.audio.pauseLoops();
    } else {
      this.clearAllInputs();
      this.isWalking = false;
      this.characterHandles.root.visible = false;
      this.cruiseTargetKmh = null;
    }
    this.pushHudSnapshot(true);
  }

  public resetSessionForMainMenu(): void {
    const mapMeta = MAPS_META[this.mapId];
    if (this.spaceTravelRuntime.active) {
      this.spaceTravelRuntime = createInitialSpaceTravelRuntime();
      this.world.setWorldHidden(false);
      this.weather.setSpaceTravelHidden(false);
    }
    this.lightSpeedRuntime = createInitialLightSpeedRuntime(this.lightSpeedRuntime.authorized);
    this.prevLightSpeedStage = 'idle';
    this.cameraCtrl.setLightSpeedState(false, 'idle', 0);
    this.audio.updateLightSpeedAudio(false, 'idle', 0, 0, 0.016);
    this.audio.updateCosmicMusicLayer(false, false, false, 0.016);
    this.isWalking = false;
    this.characterHandles.root.visible = false;
    this.doorsOpen = false;
    this.cruiseTargetKmh = null;
    this.lockedHp = null;
    this.lockedMaxSpeedKmh = null;
    this.worldTimeScale = 1.0;
    this.timerAutopilot = {
      active: false,
      targetKm: 0,
      targetDurationSec: 0,
      elapsedSec: 0,
      coveredMeters: 0,
      targetSpeedKmh: 0,
      completed: false,
    };
    this.samSetCutsceneTimer = 0;
    this.samSetCutscenePending = false;
    this.damageFlash = 0;
    this.passingShock = 0;
    this.lastSonicBoomLabel = null;
    this.lastSonicBoomTimer = 0;
    this.lastCheckpointX = undefined;
    this.lastCheckpointZ = undefined;
    this.modelVisualizer.clearAll();
    if (this.observer.active) {
      this.observer.setEnabled(false, mapMeta.spawnX, mapMeta.spawnZ, mapMeta.spawnHeading, this.mapId);
    }
    this.spawnPoint = {
      x: mapMeta.spawnX,
      z: mapMeta.spawnZ,
      heading: mapMeta.spawnHeading,
    };
    this.vehicleState = createInitialVehicleState(
      mapMeta.spawnX,
      mapMeta.spawnZ,
      mapMeta.spawnHeading,
      this.mapId,
    );
    this.helicopterRuntime = createInitialHelicopterRuntime();
    this.vehicleState.helicopter = getHelicopterDefaultTelemetry();
    this.aircraftRuntime = createInitialAircraftRuntime();
    this.vehicleState.aircraft = getAircraftDefaultTelemetry();
    this.vehicleState.activeHorsepower = VEHICLES[this.selectedVehicleId].horsepower;
    this.characterState = createInitialCharacterState(
      mapMeta.spawnX - 2,
      mapMeta.spawnZ,
      mapMeta.spawnHeading,
      this.mapId,
    );
    this.modeTracker = createModeTracker('free_drive', 0, this.mapId);
    this.aiCircuitRace = null;
    this.pursuitState = null;
    this.mpRaceClaimSent = false;
    this.hideAiCarPool();
    this.mpClient.clearRace();
    this.ensureDuelGates(false);
    this.vehicleCtrl.reset();
    this.clearAllInputs();
    this.snapSlopeToGround();
    this.world.update(
      this.vehicleState.x,
      this.vehicleState.z,
      this.settings.performance.viewDistance,
      undefined,
      undefined,
      this.elapsed,
      true,
    );
    this.syncCarTransform(0.016);
    this.traffic.realignForMap(this.mapId, this.vehicleState.x, this.vehicleState.z);
    this.setScreen('title', 'title');
  }

  public startGameMode(modeId: GameModeId): void {
    if (modeId === 'duel_100km') {
      if (!this.mpClient.isConnectedInRoom() || this.mpClient.getPeers().length < 1) {
        return;
      }
      this.mpClient.startDuel100kmRace();
      return;
    }
    this.mpClient.clearRace();
    this.ensureDuelGates(false);
    this.mpRaceClaimSent = false;
    this.isWalking = false;
    this.characterHandles.root.visible = false;

    if (modeId === 'ai_circuit_race') {
      const targetMap: MapId =
        this.mapId === 'serpent_canyon' || this.mapId === 'neon_pass'
          ? this.mapId
          : 'serpent_canyon';
      if (this.mapId !== targetMap) {
        this.setMap(targetMap);
        this.callbacks.onMapSync?.(targetMap);
      }
    } else if (modeId === 'pursuit_chase') {
      const windingMaps: MapId[] = [
        'neon_pass',
        'serpent_canyon',
        'mountain',
        'alpine_coast',
        'tropical_jungle',
        'endless_cave',
        'cosmic_frontier',
      ];
      if (!windingMaps.includes(this.mapId)) {
        this.setMap('neon_pass');
        this.callbacks.onMapSync?.('neon_pass');
      }
    }

    const spawn = getSpawnForMode(modeId, this.mapId);
    this.spawnPoint = { x: spawn.x, z: spawn.z, heading: spawn.heading };
    this.vehicleState = createInitialVehicleState(spawn.x, spawn.z, spawn.heading, this.mapId);
    this.helicopterRuntime = createInitialHelicopterRuntime();
    this.vehicleState.helicopter = getHelicopterDefaultTelemetry();
    this.aircraftRuntime = createInitialAircraftRuntime();
    this.vehicleState.aircraft = getAircraftDefaultTelemetry();
    this.modeTracker = createModeTracker(modeId, this.vehicleState.distanceMeters, this.mapId);

    if (modeId === 'ai_circuit_race') {
      this.pursuitState = null;
      this.aiCircuitRace = createAiCircuitRaceState(this.mapId);
      this.ensureAiCarPool(AI_CIRCUIT_BOT_COUNT);
      for (let i = 0; i < this.aiCircuitRace.bots.length; i++) {
        this.syncAiCarEntityMesh(this.aiCarPool[i], this.aiCircuitRace.bots[i]);
      }
    } else if (modeId === 'pursuit_chase') {
      this.aiCircuitRace = null;
      this.pursuitState = createPursuitState(this.mapId);
      this.ensureAiCarPool(1);
      this.hideAiCarPool();
      this.syncAiCarEntityMesh(this.aiCarPool[0], this.pursuitState.aiOpponent);
    } else {
      this.aiCircuitRace = null;
      this.pursuitState = null;
      this.hideAiCarPool();
    }

    this.cruiseTargetKmh = null;
    this.timerAutopilot.active = false;
    this.snapSlopeToGround();
    this.vehicleCtrl.reset();
    this.clearAllInputs();
    this.world.update(
      this.vehicleState.x,
      this.vehicleState.z,
      this.settings.performance.viewDistance,
      undefined,
      undefined,
      this.elapsed,
      true,
    );
    this.syncCarTransform(0.016);
    this.cameraCtrl.resetAtVehicle(this.vehicleState, this.camera);
    this.setScreen('playing', 'none');
  }

  public teleportToZone(zoneId: string): void {
    this.isWalking = false;
    this.characterHandles.root.visible = false;
    const z = ZONES.find((item) => item.id === zoneId) ?? ZONES[0];
    if (this.mapId !== 'horizon_valley') {
      this.setMap('horizon_valley');
    }
    this.spawnPoint = { x: z.centerX, z: z.centerZ, heading: z.spawnHeading };
    this.vehicleState = createInitialVehicleState(
      z.centerX,
      z.centerZ,
      z.spawnHeading,
      this.mapId,
    );
    this.helicopterRuntime = createInitialHelicopterRuntime();
    this.vehicleState.helicopter = getHelicopterDefaultTelemetry();
    this.aircraftRuntime = createInitialAircraftRuntime();
    this.vehicleState.aircraft = getAircraftDefaultTelemetry();
    this.cruiseTargetKmh = null;
    this.timerAutopilot.active = false;
    this.snapSlopeToGround();
    this.vehicleCtrl.reset();
    this.world.update(
      this.vehicleState.x,
      this.vehicleState.z,
      this.settings.performance.viewDistance,
      undefined,
      undefined,
      this.elapsed,
      true,
    );
    this.syncCarTransform(0.016);
    this.cameraCtrl.resetAtVehicle(this.vehicleState, this.camera);
    this.setScreen('playing', 'none');
  }

  public resetVehicleOnRoad(): void {
    if (this.spaceTravelRuntime.active) {
      this.exitSpaceTravel();
    }
    this.isWalking = false;
    this.characterHandles.root.visible = false;
    const { x, z, heading } = this.spawnPoint;
    this.vehicleState = createInitialVehicleState(x, z, heading, this.mapId);
    this.helicopterRuntime = createInitialHelicopterRuntime();
    this.vehicleState.helicopter = getHelicopterDefaultTelemetry();
    this.aircraftRuntime = createInitialAircraftRuntime();
    this.vehicleState.aircraft = getAircraftDefaultTelemetry();
    this.cruiseTargetKmh = null;
    this.timerAutopilot.active = false;
    this.snapSlopeToGround();
    this.vehicleCtrl.reset();
    this.clearAllInputs();
    this.world.update(
      this.vehicleState.x,
      this.vehicleState.z,
      this.settings.performance.viewDistance,
      undefined,
      undefined,
      this.elapsed,
      true,
    );
    this.syncCarTransform(0.016);
    this.cameraCtrl.resetAtVehicle(this.vehicleState, this.camera);
    this.pushHudSnapshot(true);
  }

  public setVehicleUpgradesMap(map: Partial<Record<VehicleStyleId, VehicleUpgrades>>): void {
    this.vehicleUpgradesMap = { ...map };
    this.pushHudSnapshot(true);
  }

  public setNitroLevel(level: number): void {
    const clamped = Math.max(1, Math.min(10, Math.floor(level)));
    const cur = getVehicleUpgrades(this.vehicleUpgradesMap, this.selectedVehicleId);
    this.vehicleUpgradesMap = {
      ...this.vehicleUpgradesMap,
      [this.selectedVehicleId]: { ...cur, nitroLevel: clamped },
    };
    this.pushHudSnapshot(true);
  }

  /**
   * Teleports player cleanly upright onto the nearest road center point where they left the road,
   * preserving accumulated distance, drift score, and active vehicle/mode.
   */
  public refreshToNearestRoad(): void {
    if (this.spaceTravelRuntime.active) {
      this.exitSpaceTravel();
    }
    const curX = this.vehicleState.x;
    const curZ = this.vehicleState.z;
    let targetX = curX;
    let targetZ = curZ;
    let targetHeading = this.vehicleState.heading;

    if (this.mapId === 'cosmic_frontier') {
      targetX = getCosmicRoadCenterX(curZ);
      targetHeading = getCosmicRoadTangentHeading(curZ);
    } else if (
      this.mapId === 'mountain' ||
      this.mapId === 'tropical_jungle' ||
      this.mapId === 'alpine_coast' ||
      this.mapId === 'endless_cave' ||
      this.mapId === 'serpent_canyon' ||
      this.mapId === 'neon_pass'
    ) {
      targetX = getMapWindingRoadX(curZ, this.mapId);
      targetHeading = getMapRoadTangentHeading(curZ, this.mapId);
    } else if (this.mapId === 'desert_frontier') {
      const dMain = Math.abs(curX);
      const dPar = Math.abs(curX - 1200);
      const crossZ = getNearestHighwayLine(curZ);
      const dCross = Math.abs(curZ - crossZ);
      if (dCross < dMain && dCross < dPar) {
        targetZ = crossZ;
        targetHeading = Math.PI * 0.5;
      } else {
        targetX = dMain <= dPar ? 0 : 1200;
        targetHeading = 0;
      }
    } else {
      const nsLine = getNearestHighwayLine(curX);
      const ewLine = getNearestHighwayLine(curZ);
      if (Math.abs(curX - nsLine) <= Math.abs(curZ - ewLine)) {
        targetX = nsLine;
        targetHeading = 0;
      } else {
        targetZ = ewLine;
        targetHeading = Math.PI * 0.5;
      }
    }

    const gY =
      this.mapId === 'cosmic_frontier'
        ? getCosmicDeckElevation(targetZ)
        : getGroundHeight(targetX, targetZ, this.mapId);

    this.isWalking = false;
    this.characterHandles.root.visible = false;
    this.vehicleState.x = targetX;
    this.vehicleState.z = targetZ;
    this.vehicleState.y = gY;
    this.vehicleState.vx = 0;
    this.vehicleState.vy = 0;
    this.vehicleState.vz = 0;
    this.vehicleState.speedMs = 0;
    this.vehicleState.speedKmh = 0;
    this.vehicleState.forwardSpeedMs = 0;
    this.vehicleState.lateralSpeedMs = 0;
    this.vehicleState.angularVelocity = 0;
    this.vehicleState.steerAngle = 0;
    this.vehicleState.heading = targetHeading;
    this.vehicleState.bodyPitch = 0;
    this.vehicleState.bodyRoll = 0;
    this.vehicleState.airPitch = 0;
    this.vehicleState.airRoll = 0;
    this.vehicleState.airPitchRate = 0;
    this.vehicleState.airRollRate = 0;
    this.vehicleState.grounded = true;
    this.clearAllInputs();
    this.world.update(
      this.vehicleState.x,
      this.vehicleState.z,
      this.settings.performance.viewDistance,
      undefined,
      undefined,
      this.elapsed,
      true,
    );
    this.syncCarTransform(0.016);
    this.cameraCtrl.resetAtVehicle(this.vehicleState, this.camera);
    this.pushHudSnapshot(true);
  }

  public cycleCamera(): CameraMode {
    const mode = this.cameraCtrl.cycleMode();
    this.audio.playUiClick(740);
    this.pushHudSnapshot(true);
    return mode;
  }

  public toggleCameraLock(): boolean {
    const locked = this.cameraCtrl.toggleCameraLock();
    this.audio.playUiClick(locked ? 860 : 540);
    this.pushHudSnapshot(true);
    return locked;
  }

  public toggleUiHidden(): boolean {
    this.uiHidden = !this.uiHidden;
    this.audio.playUiClick(this.uiHidden ? 480 : 720);
    this.pushHudSnapshot(true);
    return this.uiHidden;
  }

  public adjustZoom(delta: number): number {
    this.cameraCtrl.adjustZoom(delta);
    this.pushHudSnapshot(true);
    return this.cameraCtrl.getZoom();
  }

  public resetZoom(): void {
    this.cameraCtrl.resetOrbit();
    this.pushHudSnapshot(true);
  }

  public setPlayerProfile(
    name: string,
    avatarId: AvatarId,
    customAvatarDataUrl?: string | null,
    rankName?: string,
  ): void {
    if (customAvatarDataUrl !== undefined) {
      this.customAvatarDataUrl = customAvatarDataUrl;
    }
    if (rankName !== undefined && rankName.trim()) {
      this.rankName = rankName.trim().slice(0, 24);
    }
    this.mpClient.setLocalProfile(name, avatarId, this.customAvatarDataUrl, this.rankName);
    this.pushHudSnapshot(false);
  }

  public setAuthIdToken(idToken: string | null): void {
    this.authIdToken = idToken;
    this.mpClient.refreshAuthToken(idToken);
    this.pushHudSnapshot(false);
  }

  public startMultiplayerRace(
    mode: 'duel_100km' | 'ai_circuit_race' | 'pursuit_chase',
    mapId?: MapId,
  ): boolean {
    return this.mpClient.startMultiplayerRace(mode, mapId);
  }

  private ensureAiCarPool(count: number): void {
    const spec = VEHICLES.european_hypercar;
    while (this.aiCarPool.length < count) {
      const idx = this.aiCarPool.length;
      const colorHex = AI_BOT_PROFILES[idx]?.colorHex ?? 0x22d3ee;
      const bodyHex = `#${colorHex.toString(16).padStart(6, '0')}`;
      const handles = buildHypercarModel(
        spec,
        {
          ...this.customization,
          vehicleId: 'european_hypercar',
          bodyColor: bodyHex,
          secondaryColor: '#18181b',
          rimColor: '#e4e4e7',
          spoilerStyle: 'active_gt',
          paintFinish: 'metallic',
          rimStyle: 'turbine',
          underglowEnabled: false,
          stripeEnabled: false,
        },
        this.isSoftwareGl,
      );
      handles.root.visible = false;
      this.scene.add(handles.root);
      this.aiCarPool.push(handles);
    }
  }

  private hideAiCarPool(): void {
    for (let i = 0; i < this.aiCarPool.length; i++) {
      this.aiCarPool[i].root.visible = false;
    }
  }

  private syncAiCarEntityMesh(h: CarModelHandles | undefined, entity: AiRacerEntity): void {
    if (!h) return;
    h.root.visible = true;
    const rq = queryRoad(entity.x, entity.z, this.mapId);
    const wy = entity.y + (rq.onRoad ? 0.112 : 0);
    h.root.position.set(entity.x, wy, entity.z);
    const gn = getGroundNormal(entity.x, entity.z, this.mapId);
    const fwdX = -Math.sin(entity.heading);
    const fwdZ = -Math.cos(entity.heading);
    const rightX = Math.cos(entity.heading);
    const rightZ = -Math.sin(entity.heading);
    const slopePitch = -Math.asin(Math.max(-0.45, Math.min(0.45, gn.nx * fwdX + gn.nz * fwdZ)));
    const slopeRoll = -Math.asin(Math.max(-0.45, Math.min(0.45, gn.nx * rightX + gn.nz * rightZ)));
    h.root.rotation.order = 'YXZ';
    h.root.rotation.set(slopePitch, entity.heading, slopeRoll);
    const wheelDelta = entity.speedMs * 0.04;
    for (let w = 0; w < 4; w++) {
      h.wheelSpins[w].rotation.x -= wheelDelta;
    }
    const nitroOn = entity.speedKmh >= 340;
    h.flameMat.opacity = nitroOn ? 0.8 : 0;
    for (let f = 0; f < h.exhaustFlames.length; f++) {
      h.exhaustFlames[f].visible = nitroOn;
    }
    h.headlightMat.emissiveIntensity = this.weather.isNight() ? 3.8 : 1.8;
    h.brakeLightMat.emissiveIntensity = entity.speedKmh < 180 ? 3.2 : 1.1;
  }

  public setInitialPlaytime(seconds: number): void {
    if (Number.isFinite(seconds) && seconds >= 0) {
      this.playtimeSeconds = Math.max(this.playtimeSeconds, seconds);
    }
  }

  public getPlaytimeSeconds(): number {
    return Math.round(this.playtimeSeconds);
  }

  public setLightSpeedAuthorized(authorized: boolean): void {
    this.lightSpeedRuntime = {
      ...this.lightSpeedRuntime,
      authorized: Boolean(authorized),
    };
    if (!authorized) {
      if (this.spaceTravelRuntime.active) {
        this.exitSpaceTravel();
      }
      this.lightSpeedRuntime = deactivateLightSpeed(this.lightSpeedRuntime);
      this.prevLightSpeedStage = 'idle';
      this.cameraCtrl.setLightSpeedState(false, 'idle', 0);
      this.audio.updateLightSpeedAudio(false, 'idle', 0, 0, 0.016);
    }
    this.pushHudSnapshot(true);
  }

  public activateLightSpeedCommand(): { ok: boolean; message: string } {
    if (!this.lightSpeedRuntime.authorized) {
      return {
        ok: false,
        message: 'Light Speed chỉ được mở khóa bởi Admin qua lệnh /admin lightspeed unlock.',
      };
    }
    if (this.isWalking) {
      this.exitWalkingMode();
    }
    this.audio.init();
    if (!this.lightSpeedRuntime.active) {
      this.lightSpeedRuntime = activateLightSpeed(this.lightSpeedRuntime);
      this.prevLightSpeedStage = 'charging';
      this.audio.playLightSpeedChargeSfx();
      this.pushHudSnapshot(true);
    }
    return { ok: true, message: 'LIGHT SPEED INITIATED' };
  }

  public deactivateLightSpeedCommand(): void {
    if (this.spaceTravelRuntime.active) {
      this.exitSpaceTravel();
    }
    this.lightSpeedRuntime = deactivateLightSpeed(this.lightSpeedRuntime);
    this.prevLightSpeedStage = 'idle';
    this.cameraCtrl.setLightSpeedState(false, 'idle', 0);
    this.audio.updateLightSpeedAudio(false, 'idle', 0, 0, 0.016);
    this.pushHudSnapshot(true);
  }

  public adminLightSpeedCommand(
    action: 'unlock' | 'revoke' | 'status',
    targetQuery: string,
    idToken: string,
  ): Promise<{ ok: boolean; granted: boolean; targetName: string; message: string }> {
    return this.mpClient.adminLightSpeedCommand({ idToken, action, targetQuery });
  }

  public enterSpaceTravel(): boolean {
    if (
      !this.lightSpeedRuntime.authorized ||
      !this.lightSpeedRuntime.active ||
      this.lightSpeedRuntime.stage !== 'max_speed'
    ) {
      return false;
    }
    if (this.isWalking) {
      this.exitWalkingMode();
    }
    const dest = this.spaceTravelRuntime.destination || 'moon';
    const isDeep = dest === 'deep_space';
    this.spaceTravelRuntime = {
      ...createInitialSpaceTravelRuntime(),
      active: true,
      destination: dest,
      coordsKm: isDeep ? [0, 0, 0] : [0, 0, 0],
      cruiseAssist: isDeep ? false : this.spaceTravelRuntime.cruiseAssist,
      throttlePct: this.spaceTravelRuntime.throttlePct || 100,
      manualSpeedRatio: isDeep ? 0 : 1,
    };
    this.world.unloadForSpaceTravel();
    this.traffic.setHiddenForSpaceTravel(true);
    this.weather.setSpaceTravelHidden(true);
    this.spaceRenderer.ensureSpaceScene();
    this.vehicleState.x = 0;
    this.vehicleState.y = 120;
    this.vehicleState.z = 0;
    this.vehicleState.vx = 0;
    this.vehicleState.vy = 0;
    this.vehicleState.vz = 0;
    this.vehicleState.grounded = false;
    this.syncUltraAndGraphicsState();
    this.syncCarTransform(0.016);
    this.audio.playUiClick(1120);
    this.pushHudSnapshot(true);
    return true;
  }

  public exitSpaceTravel(): void {
    if (!this.spaceTravelRuntime.active) return;
    this.spaceTravelRuntime = {
      ...this.spaceTravelRuntime,
      active: false,
      arrived: false,
    };
    this.spaceRenderer.unloadSpaceScene();
    this.audio.updateDeepSpaceAudio(false, false, 0, 0.016);
    this.traffic.setHiddenForSpaceTravel(false);
    this.weather.setSpaceTravelHidden(false);
    const { x, z, heading } = this.spawnPoint;
    this.vehicleState.x = x;
    this.vehicleState.z = z;
    this.vehicleState.y = getGroundHeight(x, z, this.mapId) + 0.1;
    this.vehicleState.vx = 0;
    this.vehicleState.vy = 0;
    this.vehicleState.vz = 0;
    this.vehicleState.heading = heading;
    this.vehicleState.airPitch = 0;
    this.vehicleState.airRoll = 0;
    this.vehicleState.grounded = true;
    this.syncUltraAndGraphicsState();
    this.world.reloadActiveMap(x, z, this.settings.performance.viewDistance, this.elapsed);
    this.syncCarTransform(0.016);
    this.cameraCtrl.resetAtVehicle(this.vehicleState, this.camera);
    this.audio.playUiClick(760);
    this.pushHudSnapshot(true);
  }

  public setSpaceDestination(dest: SpaceDestinationId): void {
    const isDeep = dest === 'deep_space';
    this.spaceTravelRuntime = {
      ...this.spaceTravelRuntime,
      destination: dest,
      arrived: false,
      ...(isDeep
        ? {
            coordsKm: [0, 0, 0] as [number, number, number],
            deepSpaceDistanceKm: 0,
            manualSpeedRatio: 0,
            cruiseAssist: false,
            yaw: 0,
            pitch: 0,
          }
        : {}),
    };
    this.audio.playUiClick(920);
    this.pushHudSnapshot(true);
  }

  public setSpaceCruiseAssist(enabled: boolean): void {
    this.spaceTravelRuntime = {
      ...this.spaceTravelRuntime,
      cruiseAssist: enabled,
    };
    this.audio.playUiClick(enabled ? 860 : 540);
    this.pushHudSnapshot(true);
  }

  public setSpaceThrottlePct(pct: number): void {
    if (!Number.isFinite(pct)) return;
    this.spaceTravelRuntime = {
      ...this.spaceTravelRuntime,
      throttlePct: Math.max(1, Math.min(100, Math.round(pct))),
    };
    this.pushHudSnapshot(true);
  }

  public sendMultiplayerChat(text: string): boolean {
    return this.mpClient.sendChat(text);
  }

  public adminGiveVehicleInServer(
    targetQuery: string,
    vehicleId: VehicleStyleId,
  ): Promise<{ ok: boolean; message: string }> {
    return this.mpClient.adminGiveVehicle(targetQuery, vehicleId);
  }

  public adminGiveGold(
    targetQuery: string,
    goldAmount: number,
  ): Promise<{ ok: boolean; message: string }> {
    return this.mpClient.adminGiveGold(targetQuery, goldAmount);
  }

  public teleportToPeer(targetQuery: string): { ok: boolean; message: string } {
    const q = targetQuery.trim().toLowerCase();
    if (!q || !this.mpClient.isConnectedInRoom()) {
      return { ok: false, message: 'Chưa kết nối Multiplayer hoặc thiếu tên người chơi.' };
    }
    const peers = this.mpClient.getPeers();
    const target =
      peers.find((p) => p.id.toLowerCase() === q || p.name.toLowerCase() === q) ??
      peers.find((p) => p.name.toLowerCase().includes(q) || p.id.toLowerCase().includes(q));
    if (!target) {
      return { ok: false, message: `Không tìm thấy người chơi "${targetQuery}" trong server.` };
    }
    if (this.mapId !== target.mapId) {
      this.setMap(target.mapId);
      this.callbacks.onMapSync?.(target.mapId);
    }
    this.isWalking = false;
    this.characterHandles.root.visible = false;
    const rightX = Math.cos(target.heading);
    const rightZ = -Math.sin(target.heading);
    const fwdX = -Math.sin(target.heading);
    const fwdZ = -Math.cos(target.heading);
    const tx = target.x + rightX * 4.5 - fwdX * 5.0;
    const tz = target.z + rightZ * 4.5 - fwdZ * 5.0;
    this.spawnPoint = { x: tx, z: tz, heading: target.heading };
    this.vehicleState = createInitialVehicleState(tx, tz, target.heading, this.mapId);
    this.vehicleState.activeHorsepower = VEHICLES[this.selectedVehicleId].horsepower;
    this.cruiseTargetKmh = null;
    this.timerAutopilot.active = false;
    this.snapSlopeToGround();
    this.vehicleCtrl.reset();
    this.clearAllInputs();
    this.world.update(
      tx,
      tz,
      this.settings.performance.viewDistance,
      undefined,
      undefined,
      this.elapsed,
      true,
    );
    this.syncCarTransform(0.016);
    this.cameraCtrl.resetAtVehicle(this.vehicleState, this.camera);
    this.audio.playUiClick(920);
    if (this.screen !== 'playing') {
      this.setScreen('playing', 'none');
      this.callbacks.onScreenChange?.('playing');
    } else {
      this.pushHudSnapshot(true);
    }
    return { ok: true, message: `Đã dịch chuyển tới ${target.name} (${target.id}).` };
  }

  private buildDuelGateMesh(colorHex: number, zPos: number): THREE.Group {
    const group = new THREE.Group();
    const yBase = getGroundHeight(0, zPos, 'horizon_valley');
    group.position.set(0, yBase, zPos);

    const pillarGeo = new THREE.BoxGeometry(1.1, 9.5, 1.1);
    const pillarMat = new THREE.MeshStandardMaterial({
      color: 0x18181b,
      metalness: 0.7,
      roughness: 0.3,
    });
    const leftPillar = new THREE.Mesh(pillarGeo, pillarMat);
    leftPillar.position.set(-12.5, 4.75, 0);
    const rightPillar = new THREE.Mesh(pillarGeo, pillarMat);
    rightPillar.position.set(12.5, 4.75, 0);

    const bannerGeo = new THREE.BoxGeometry(26.5, 1.8, 1.2);
    const bannerMat = new THREE.MeshStandardMaterial({
      color: colorHex,
      emissive: colorHex,
      emissiveIntensity: 1.8,
      roughness: 0.25,
    });
    const banner = new THREE.Mesh(bannerGeo, bannerMat);
    banner.position.set(0, 9.2, 0);

    group.add(leftPillar, rightPillar, banner);
    return group;
  }

  private ensureDuelGates(show: boolean): void {
    if (show) {
      if (!this.duelStartGate) {
        this.duelStartGate = this.buildDuelGateMesh(0x10b981, 0);
        this.scene.add(this.duelStartGate);
      }
      if (!this.duelFinishGate) {
        this.duelFinishGate = this.buildDuelGateMesh(0xf43f5e, -100_000);
        this.scene.add(this.duelFinishGate);
      }
      this.duelStartGate.visible = true;
      this.duelFinishGate.visible = true;
    } else {
      if (this.duelStartGate) this.duelStartGate.visible = false;
      if (this.duelFinishGate) this.duelFinishGate.visible = false;
    }
  }

  private handleDuelRaceInit(race: MultiplayerRaceUiState): void {
    if (this.mapId !== race.mapId) {
      this.setMap(race.mapId);
      this.callbacks.onMapSync?.(race.mapId);
    }
    this.isWalking = false;
    this.characterHandles.root.visible = false;
    this.mpRaceClaimSent = false;

    const localId = this.mpClient.getUiState().playerId;
    const startZ =
      race.mode === 'pursuit_chase' && localId && race.chaserId === localId ? 28 : 0;
    const onWinding =
      race.mapId !== 'horizon_valley' && race.mapId !== 'desert_frontier';
    const startX = onWinding
      ? getMapWindingRoadX(startZ, race.mapId) + race.laneX
      : race.laneX;
    const startHeading = onWinding
      ? getMapRoadTangentHeading(startZ, race.mapId)
      : 0;

    this.spawnPoint = { x: startX, z: startZ, heading: startHeading };
    this.vehicleState = createInitialVehicleState(startX, startZ, startHeading, this.mapId);
    this.helicopterRuntime = createInitialHelicopterRuntime();
    this.vehicleState.helicopter = getHelicopterDefaultTelemetry();
    this.aircraftRuntime = createInitialAircraftRuntime();
    this.vehicleState.aircraft = getAircraftDefaultTelemetry();
    this.vehicleState.activeHorsepower = VEHICLES[this.selectedVehicleId].horsepower;
    this.modeTracker = createModeTracker(race.mode, 0, this.mapId);
    this.cruiseTargetKmh = null;
    this.timerAutopilot.active = false;
    this.snapSlopeToGround();
    this.vehicleCtrl.reset();
    this.clearAllInputs();

    if (race.mode === 'duel_100km') {
      this.aiCircuitRace = null;
      this.pursuitState = null;
      this.hideAiCarPool();
      this.ensureDuelGates(true);
    } else if (race.mode === 'ai_circuit_race') {
      this.ensureDuelGates(false);
      this.pursuitState = null;
      this.aiCircuitRace = createAiCircuitRaceState(this.mapId);
      this.ensureAiCarPool(AI_CIRCUIT_BOT_COUNT);
      for (let i = 0; i < this.aiCircuitRace.bots.length; i++) {
        this.syncAiCarEntityMesh(this.aiCarPool[i], this.aiCircuitRace.bots[i]);
      }
    } else {
      this.ensureDuelGates(false);
      this.aiCircuitRace = null;
      this.pursuitState = null;
      this.hideAiCarPool();
    }

    this.world.update(
      this.vehicleState.x,
      this.vehicleState.z,
      this.settings.performance.viewDistance,
      undefined,
      undefined,
      this.elapsed,
      true,
    );
    this.syncCarTransform(0.016);
    this.cameraCtrl.resetAtVehicle(this.vehicleState, this.camera);
    this.audio.playUiClick(900);
    this.setScreen('playing', 'none');
    this.callbacks.onScreenChange?.('playing');
    this.pushHudSnapshot(true);
  }

  private handleDuelRaceFinished(
    winnerId: string,
    winnerName: string,
    finishTimeSec: number,
  ): void {
    const mode = this.modeTracker.mode;
    if (mode !== 'duel_100km' && mode !== 'ai_circuit_race' && mode !== 'pursuit_chase') {
      return;
    }
    const localId = this.mpClient.getUiState().playerId;
    const won = localId !== null && localId === winnerId;
    this.modeTracker.completed = won;
    this.modeTracker.failed = !won;
    if (mode === 'pursuit_chase') {
      this.modeTracker.resultSummary = won
        ? `Bạn đã chiến thắng Rượt Đuổi trong ${finishTimeSec.toFixed(1)}s!`
        : `${winnerName} đã chiến thắng màn Rượt Đuổi (${finishTimeSec.toFixed(1)}s)!`;
    } else if (mode === 'ai_circuit_race') {
      this.modeTracker.resultSummary = won
        ? `Bạn về nhất 5 Lap AI Circuit trong ${finishTimeSec.toFixed(2)}s!`
        : `${winnerName} về đích 5 Lap trước trong ${finishTimeSec.toFixed(2)}s!`;
    } else {
      this.modeTracker.resultSummary = won
        ? `Bạn đã thắng 1v1 100km trong ${finishTimeSec.toFixed(2)}s!`
        : `${winnerName} về đích trước trong ${finishTimeSec.toFixed(2)}s!`;
    }
    this.audio.playUiClick(won ? 1040 : 420);
    this.screen = 'gameover';
    document.body.dataset.state = 'gameover';
    this.callbacks.onScreenChange?.('gameover');
    this.pushHudSnapshot(true);
  }

  public refreshMultiplayerRooms(): Promise<void> {
    return this.mpClient.refreshRooms();
  }

  public async createMultiplayerRoom(
    playerName: string,
    roomName: string,
    avatarId?: AvatarId,
  ): Promise<void> {
    await this.mpClient.createRoom({
      playerName,
      avatarId,
      customAvatarDataUrl: this.customAvatarDataUrl,
      rankName: this.rankName,
      idToken: this.authIdToken,
      roomName,
      mapId: this.mapId,
      vehicleId: this.selectedVehicleId,
      customization: this.customization,
      x: this.vehicleState.x,
      y: this.vehicleState.y,
      z: this.vehicleState.z,
      heading: this.vehicleState.heading,
    });
    this.pushHudSnapshot(true);
  }

  public async joinMultiplayerRoom(
    code: string,
    playerName: string,
    avatarId?: AvatarId,
  ): Promise<void> {
    await this.mpClient.joinRoom({
      code,
      playerName,
      avatarId,
      customAvatarDataUrl: this.customAvatarDataUrl,
      rankName: this.rankName,
      idToken: this.authIdToken,
      vehicleId: this.selectedVehicleId,
      customization: this.customization,
      x: this.vehicleState.x,
      y: this.vehicleState.y,
      z: this.vehicleState.z,
      heading: this.vehicleState.heading,
    });
    this.pushHudSnapshot(true);
  }

  public leaveMultiplayerRoom(): void {
    this.mpClient.leaveRoom();
    this.ensureDuelGates(false);
    this.syncRemotePlayers();
    this.pushHudSnapshot(true);
  }

  private getOrCreateRemoteTag(peerId: string) {
    let tag = this.remoteTagMap.get(peerId);
    if (tag) return tag;

    const root = document.createElement('div');
    root.className =
      'absolute top-0 left-0 -translate-x-1/2 -translate-y-full pointer-events-none flex items-center gap-1.5 rounded-lg border border-white/25 bg-zinc-950/90 px-2 py-1 text-white shadow-lg will-change-transform';
    root.dataset.testid = `mp-tag-${peerId}`;

    const badge = document.createElement('span');
    badge.className =
      'inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[10px] font-black tracking-tight';

    const avatarImg = document.createElement('img');
    avatarImg.className = 'hidden h-6 w-6 shrink-0 rounded-full object-cover border border-white/30';
    avatarImg.alt = '';

    const textWrap = document.createElement('div');
    textWrap.className = 'flex flex-col leading-tight';

    const adminEl = document.createElement('span');
    adminEl.className =
      'hidden text-[8.5px] font-black uppercase tracking-[0.14em] text-amber-400 leading-none mb-0.5';
    adminEl.textContent = 'Admin';

    const topRow = document.createElement('div');
    topRow.className = 'flex items-center gap-1 whitespace-nowrap';

    const nameEl = document.createElement('span');
    nameEl.className = 'text-[11px] font-extrabold text-white';

    const verifiedBadgeEl = document.createElement('span');
    verifiedBadgeEl.className =
      'hidden inline-flex items-center justify-center text-amber-400 shrink-0';
    verifiedBadgeEl.title = 'Verified Admin';
    verifiedBadgeEl.innerHTML =
      '<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2l2.4 2.1 3.2-.3.9 3.1 2.9 1.3-.9 3.1 1.1 3-2.5 1.9-.3 3.2-3.2.2-2.1 2.4-2.1-2.4-3.2-.2-.3-3.2L2.4 14l1.1-3-.9-3.1 2.9-1.3.9-3.1 3.2.3L12 2zm-1.1 13.6l5.2-5.2-1.4-1.4-3.8 3.8-1.7-1.7-1.4 1.4 3.1 3.1z"/></svg>';

    const rankEl = document.createElement('span');
    rankEl.className = 'rounded bg-cyan-500/20 px-1 py-0.2 text-[8px] font-bold uppercase tracking-wider text-cyan-200';

    const distEl = document.createElement('span');
    distEl.className = 'text-[10px] font-bold text-amber-300 tabular-nums';

    const carEl = document.createElement('span');
    carEl.className = 'text-[9px] font-semibold text-cyan-300 whitespace-nowrap tabular-nums';

    topRow.appendChild(nameEl);
    topRow.appendChild(verifiedBadgeEl);
    topRow.appendChild(rankEl);
    topRow.appendChild(distEl);
    textWrap.appendChild(adminEl);
    textWrap.appendChild(topRow);
    textWrap.appendChild(carEl);
    root.appendChild(badge);
    root.appendChild(avatarImg);
    root.appendChild(textWrap);
    this.remoteTagLayer.appendChild(root);

    tag = {
      root,
      badge,
      avatarImg,
      adminEl,
      nameEl,
      verifiedBadgeEl,
      rankEl,
      carEl,
      distEl,
    };
    this.remoteTagMap.set(peerId, tag);
    return tag;
  }

  private syncRemotePlayers(): void {
    const connected = this.mpClient.isConnectedInRoom();
    if (!connected && this.remoteCarMap.size === 0 && this.remoteTagMap.size === 0) return;

    const showNames = this.settings.gameplay.showPlayerNameTags !== false;
    const showAvatars = this.settings.gameplay.showPlayerAvatars !== false;
    const showTagsLayer = connected && this.screen === 'playing' && !this.uiHidden && showNames;
    this.remoteTagLayer.classList.toggle('hidden', !showTagsLayer);

    const peers = connected ? this.mpClient.getPeers() : [];
    const activeIds = this.activeRemoteIds;
    activeIds.clear();
    const nowMs = performance.now();
    const localX = this.isWalking ? this.characterState.x : this.vehicleState.x;
    const localY = this.isWalking ? this.characterState.y : this.vehicleState.y;
    const localZ = this.isWalking ? this.characterState.z : this.vehicleState.z;
    const viewW = Math.max(1, this.container.clientWidth);
    const viewH = Math.max(1, this.container.clientHeight);

    for (let i = 0; i < peers.length; i++) {
      const peer = peers[i];
      activeIds.add(peer.id);

      const custom = peer.customization ?? this.customization;
      const customKey = `${custom.vehicleId}|${custom.bodyColor}|${custom.secondaryColor}|${custom.rimColor}|${custom.spoilerStyle}|${custom.paintFinish}|${custom.rimStyle}`;
      let entry = this.remoteCarMap.get(peer.id);

      if (!entry || entry.vehicleId !== peer.vehicleId || entry.customKey !== customKey) {
        if (entry) {
          this.scene.remove(entry.handles.root);
          entry.handles.dispose();
        }
        const spec = VEHICLES[peer.vehicleId] ?? VEHICLES.european_hypercar;
        const handles = buildHypercarModel(spec, custom, this.isSoftwareGl);
        handles.setUltraPbr(
          this.settings.performance.preset === 'ultra',
          getUltraQualityFactor(this.settings.performance.preset, this.adminState.enabled),
        );
        this.scene.add(handles.root);
        entry = { vehicleId: peer.vehicleId, customKey, handles };
        this.remoteCarMap.set(peer.id, entry);
      }

      const h = entry.handles;
      const pose = interpolateRemotePeer(peer, nowMs);
      const distM = Math.hypot(pose.x - localX, pose.z - localZ);
      const sameMap = peer.mapId === this.mapId;
      const sameRealm = Boolean(peer.spaceMode) === this.spaceTravelRuntime.active;

      if (!sameMap || !sameRealm || distM > 15_000) {
        h.root.visible = false;
      } else {
        h.root.visible = true;
        const rq = queryRoad(pose.x, pose.z, this.mapId);
        const wy = pose.y + (rq.onRoad ? 0.112 : 0);
        h.root.position.set(pose.x, wy, pose.z);
        h.root.rotation.order = 'YXZ';
        h.root.rotation.set(0, pose.heading, 0);
        if (h.attitudeGroup) {
          h.attitudeGroup.rotation.order = 'YXZ';
          h.attitudeGroup.rotation.set(pose.airPitch, 0, pose.airRoll);
          h.chassisGroup.rotation.order = 'YXZ';
          h.chassisGroup.rotation.set(-pose.pitch, 0, pose.roll);
        } else {
          h.chassisGroup.rotation.order = 'YXZ';
          h.chassisGroup.rotation.set(-pose.pitch + pose.airPitch, 0, pose.roll + pose.airRoll);
        }

        h.wheelPivots[0].rotation.y = pose.steerAngle;
        h.wheelPivots[1].rotation.y = pose.steerAngle;
        for (let w = 0; w < 4; w++) {
          h.wheelSpins[w].rotation.x = -pose.wheelRotation;
        }
        h.brakeLightMat.emissiveIntensity = peer.braking ? 4.8 : 1.1;
        h.headlightMat.emissiveIntensity = peer.headlights ? 4.0 : 1.8;
        h.flameMat.opacity = peer.nitroActive ? 0.85 : 0;
        for (let f = 0; f < h.exhaustFlames.length; f++) {
          h.exhaustFlames[f].visible = peer.nitroActive;
        }
        h.setHyperdriveEffects?.(
          peer.nitroActive ? 1 : peer.speedKmh > 60 ? 0.6 : 0,
          peer.nitroActive,
          peer.speedKmh,
        );
        h.setHumanPose?.(peer.speedKmh, true, peer.steerAngle, 0.016);
        h.setHelicopterPose?.(
          peer.speedKmh > 1 || pose.y > 0.35 ? 94 : 68,
          pose.airPitch,
          pose.airRoll,
          Math.max(0, pose.y),
          true,
          nowMs * 0.001,
          0.016,
        );
        h.setAircraftPose?.(
          Math.min(1, peer.speedKmh / 6000),
          peer.speedKmh / 1235,
          pose.airPitch,
          pose.airRoll,
          Math.max(0, pose.y),
          peer.nitroActive ? 1.25 : Math.min(1, peer.speedKmh / 4500),
          pose.y < 10 ? 1 : 0,
          true,
          nowMs * 0.001,
          0.016,
        );
        const peerCutsceneProg = peer.samSetCutsceneActive
          ? (peer.samSetCutsceneProgress ?? 0.5)
          : 0;
        h.setLightningPose?.(
          peer.speedKmh,
          nowMs * 0.001,
          -Math.sin(pose.heading),
          -Math.cos(pose.heading),
          0.016,
          null,
          0,
          peerCutsceneProg,
        );
      }

      // Projected overhead Avatar + Username + Rank + Speed Status + Exact Astronomical Distance
      const tag = this.getOrCreateRemoteTag(peer.id);
      if (!showTagsLayer || (!sameMap && !this.spaceTravelRuntime.active && !peer.spaceMode)) {
        tag.root.classList.add('hidden');
        continue;
      }

      const distKm = computeAstronomicalDistanceKm(
        {
          worldX: localX,
          worldY: localY,
          worldZ: localZ,
          spaceMode: this.spaceTravelRuntime.active,
          spaceCoordsKm: this.spaceTravelRuntime.coordsKm,
        },
        {
          worldX: pose.x,
          worldY: pose.y,
          worldZ: pose.z,
          spaceMode: peer.spaceMode,
          spaceCoordsKm: peer.spaceCoordsKm,
        },
      );

      let projX = pose.x;
      let projY = pose.y + 3.0;
      let projZ = pose.z;
      if (this.spaceTravelRuntime.active && peer.spaceMode && peer.spaceCoordsKm) {
        const dxKm = peer.spaceCoordsKm[0] - this.spaceTravelRuntime.coordsKm[0];
        const dyKm = peer.spaceCoordsKm[1] - this.spaceTravelRuntime.coordsKm[1];
        const dzKm = peer.spaceCoordsKm[2] - this.spaceTravelRuntime.coordsKm[2];
        const mag = Math.max(1, Math.hypot(dxKm, dyKm, dzKm));
        const visR = Math.min(2600, 120 + Math.log10(1 + mag) * 260);
        projX = localX + (dxKm / mag) * visR;
        projY = localY + 3 + (dyKm / mag) * visR;
        projZ = localZ + (dzKm / mag) * visR;
      } else {
        const maxProjDist = Math.max(200, this.camera.far * 0.85);
        if (distM > maxProjDist) {
          const dx = pose.x - this.camera.position.x;
          const dy = pose.y + 3.0 - this.camera.position.y;
          const dz = pose.z - this.camera.position.z;
          const scale = maxProjDist / Math.max(1, Math.hypot(dx, dy, dz));
          projX = this.camera.position.x + dx * scale;
          projY = this.camera.position.y + dy * scale;
          projZ = this.camera.position.z + dz * scale;
        }
      }

      this._tagProjVec.set(projX, projY, projZ).project(this.camera);
      if (this._tagProjVec.z > 1 || this._tagProjVec.z < -1) {
        tag.root.classList.add('hidden');
        continue;
      }

      const sx = (this._tagProjVec.x * 0.5 + 0.5) * viewW;
      const sy = (-this._tagProjVec.y * 0.5 + 0.5) * viewH;
      if (sx < -120 || sx > viewW + 120 || sy < -60 || sy > viewH + 80) {
        tag.root.classList.add('hidden');
        continue;
      }

      const distScale = Math.max(0.72, Math.min(1.0, 1.0 - Math.log10(Math.max(1, distKm)) * 0.045));
      tag.root.classList.remove('hidden');
      tag.root.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%) scale(${distScale.toFixed(3)})`;

      if (!showAvatars) {
        tag.badge.classList.add('hidden');
        tag.avatarImg.classList.add('hidden');
      } else if (peer.customAvatarDataUrl) {
        tag.badge.classList.add('hidden');
        tag.avatarImg.classList.remove('hidden');
        if (tag.avatarImg.src !== peer.customAvatarDataUrl) {
          tag.avatarImg.src = peer.customAvatarDataUrl;
        }
      } else {
        tag.avatarImg.classList.add('hidden');
        tag.badge.classList.remove('hidden');
        const avatarMeta = AVATARS.find((a) => a.id === peer.avatarId) ?? AVATARS[0];
        if (tag.badge.textContent !== avatarMeta.shortTag) {
          tag.badge.textContent = avatarMeta.shortTag;
          tag.badge.style.backgroundColor = avatarMeta.bgHex;
          tag.badge.style.color = avatarMeta.fgHex;
        }
      }

      if (tag.nameEl.textContent !== peer.name) {
        tag.nameEl.textContent = peer.name;
      }
      const peerIsAdmin = Boolean(peer.isAdminVerified);
      tag.adminEl.classList.toggle('hidden', !peerIsAdmin);
      tag.verifiedBadgeEl.classList.toggle('hidden', !peerIsAdmin);
      const rankLabel = peer.rankName || 'Rookie';
      if (tag.rankEl.textContent !== rankLabel) {
        tag.rankEl.textContent = rankLabel;
      }
      const carName = VEHICLES[peer.vehicleId]?.name ?? peer.vehicleId;
      const spdLabel = peer.lightSpeedActive
        ? 'LIGHT SPEED'
        : peer.speedKmh >= 3600
          ? `${Math.round(peer.speedKmh / 3600).toLocaleString()} km/s`
          : `${Math.round(peer.speedKmh).toLocaleString()} km/h`;
      const carLine = `${carName} • ${spdLabel}`;
      if (tag.carEl.textContent !== carLine) {
        tag.carEl.textContent = carLine;
      }
      const distText = formatAstronomicalDistance(distKm);
      if (tag.distEl.textContent !== distText) {
        tag.distEl.textContent = distText;
      }
    }

    for (const [id, entry] of this.remoteCarMap.entries()) {
      if (!activeIds.has(id)) {
        this.scene.remove(entry.handles.root);
        entry.handles.dispose();
        this.remoteCarMap.delete(id);
      }
    }
    for (const [id, tag] of this.remoteTagMap.entries()) {
      if (!activeIds.has(id)) {
        tag.root.remove();
        this.remoteTagMap.delete(id);
      }
    }
  }

  private snapSlopeToGround(): void {
    const v = this.vehicleState;
    const fwdX = -Math.sin(v.heading);
    const fwdZ = -Math.cos(v.heading);
    const rightX = Math.cos(v.heading);
    const rightZ = -Math.sin(v.heading);
    const gn = getGroundNormal(v.x, v.z, this.mapId);
    // Ground normal points uphill-away on climb (gn · fwd < 0), so pitch around +X is positive (+pitch tilts -Z nose UP)
    this.cachedSlopePitch = -Math.asin(
      Math.max(-0.45, Math.min(0.45, gn.nx * fwdX + gn.nz * fwdZ)),
    );
    this.cachedSlopeRoll = -Math.asin(
      Math.max(-0.45, Math.min(0.45, gn.nx * rightX + gn.nz * rightZ)),
    );
    this.terrainSlopeX = this.cachedSlopePitch;
    this.terrainSlopeZ = this.cachedSlopeRoll;
    this.lastSlopeX = v.x;
    this.lastSlopeZ = v.z;
    this.lastSlopeMap = this.mapId;
  }

  private syncCarTransform(dt = 0.016): void {
    if (!this.carHandles) return;
    const v = this.vehicleState;
    const h = this.carHandles;
    const spec = VEHICLES[this.selectedVehicleId];

    // Cockpit interior optimization & near-plane control
    const inCockpit =
      this.screen === 'playing' && !this.isWalking && this.cameraCtrl.mode === 'cockpit';
    const targetNear = inCockpit ? 0.08 : 0.45;
    if (Math.abs(targetNear - this.lastNearPlane) > 0.02) {
      this.lastNearPlane = targetNear;
      this.camera.near = targetNear;
      this.camera.updateProjectionMatrix();
    }
    if (this.lastCockpitHiddenState !== inCockpit) {
      this.lastCockpitHiddenState = inCockpit;
      for (let i = 0; i < h.cockpitHiddenObjects.length; i++) {
        h.cockpitHiddenObjects[i].visible = !inCockpit;
      }
    }
    if (inCockpit && this.frameCounter % 4 === 0) {
      h.updateCockpitCluster(v.speedKmh, v.rpm, spec.maxRpm, v.gear);
    }

    const fwdX = -Math.sin(v.heading);
    const fwdZ = -Math.cos(v.heading);
    const rightX = Math.cos(v.heading);
    const rightZ = -Math.sin(v.heading);
    if (
      this.lastSlopeMap !== this.mapId ||
      Math.abs(v.x - this.lastSlopeX) > 0.12 ||
      Math.abs(v.z - this.lastSlopeZ) > 0.12
    ) {
      this.lastSlopeX = v.x;
      this.lastSlopeZ = v.z;
      this.lastSlopeMap = this.mapId;
      const gn = getGroundNormal(v.x, v.z, this.mapId);
      this.cachedSlopePitch = -Math.asin(
        Math.max(-0.45, Math.min(0.45, gn.nx * fwdX + gn.nz * fwdZ)),
      );
      this.cachedSlopeRoll = -Math.asin(
        Math.max(-0.45, Math.min(0.45, gn.nx * rightX + gn.nz * rightZ)),
      );
    }
    if (v.grounded) {
      this.terrainSlopeX += (this.cachedSlopePitch - this.terrainSlopeX) * 0.22;
      this.terrainSlopeZ += (this.cachedSlopeRoll - this.terrainSlopeZ) * 0.22;
    } else if (this.selectedVehicleId === 'helicopter' || this.selectedVehicleId === 'nasa_x43') {
      this.terrainSlopeX *= 0.65;
      this.terrainSlopeZ *= 0.65;
    } else {
      this.terrainSlopeX *= 0.92;
      this.terrainSlopeZ *= 0.92;
    }

    const onRoadVisualOffset =
      (this.selectedVehicleId === 'helicopter' || this.selectedVehicleId === 'nasa_x43') && !v.grounded
        ? 0.0
        : v.surface === 'gravel'
          ? 0.135
          : v.surface === 'highway' ||
              v.surface === 'asphalt' ||
              v.surface === 'runway' ||
              v.surface === 'wood'
            ? 0.112
            : 0.0;
    if (this.showcaseMode === 'garage' && this.garageShowroomActive) {
      h.root.position.set(v.x, v.y + this.garageRevealLiftY, v.z);
      h.root.rotation.order = 'YXZ';
      h.root.rotation.set(0, this.garageShowroom.getTurntableYaw(), 0);
      h.root.scale.setScalar(this.garageRevealScale);
    } else {
      h.root.position.set(v.x, v.y + onRoadVisualOffset, v.z);
      h.root.rotation.order = 'YXZ';
      h.root.rotation.set(this.terrainSlopeX, v.heading, this.terrainSlopeZ);
      h.root.scale.setScalar(1.0);
    }

    // Rotate attitudeGroup (chassis + wheels + tire flames) by airborne pitch/roll,
    // while chassisGroup adds suspension dive/squat/lean relative to wheels.
    if (this.selectedVehicleId === 'helicopter' || this.selectedVehicleId === 'nasa_x43') {
      if (h.attitudeGroup) {
        h.attitudeGroup.rotation.set(0, 0, 0);
      }
      h.chassisGroup.rotation.set(0, 0, 0);
    } else if (h.attitudeGroup) {
      h.attitudeGroup.rotation.order = 'YXZ';
      h.attitudeGroup.rotation.set(v.airPitch ?? 0, 0, v.airRoll ?? 0);
      h.chassisGroup.rotation.order = 'YXZ';
      const chassisPitch = this.selectedVehicleId === 'ssc_thrust' ? 0 : -v.bodyPitch;
      h.chassisGroup.rotation.set(chassisPitch, 0, v.bodyRoll);
    } else {
      h.chassisGroup.rotation.order = 'YXZ';
      const chassisPitch = this.selectedVehicleId === 'ssc_thrust' ? 0 : -v.bodyPitch;
      h.chassisGroup.rotation.set(
        chassisPitch + (v.airPitch ?? 0),
        0,
        v.bodyRoll + (v.airRoll ?? 0),
      );
    }

    if (this.doorsOpen && v.speedKmh >= 15) {
      this.doorsOpen = false;
    }
    h.setDoorsOpen?.(
      (this.selectedVehicleId === 'hyperdriver_x14' || this.selectedVehicleId === 'helicopter') &&
        this.doorsOpen,
      dt,
    );
    h.setHyperdriveEffects?.(
      v.throttle,
      Boolean(v.nitroActive || v.rocketBoostActive),
      v.speedKmh,
    );
    if (this.selectedVehicleId === 'ssc_thrust' && v.rocketBoostActive && this.screen === 'playing') {
      this.cameraCtrl.addTrauma(Math.min(0.18, dt * 1.1));
    }
    h.setMotorcycleRiderPose?.(v.steerAngle, v.bodyRoll, v.throttle, v.brakeAmount);
    h.setHumanPose?.(v.speedKmh, v.grounded, v.steerAngle, dt);
    if (this.selectedVehicleId === 'helicopter') {
      const heli = v.helicopter ?? {
        ...getHelicopterDefaultTelemetry(),
        engineRunning: this.helicopterRuntime.engineRunning,
        rpmPct: this.helicopterRuntime.rpmPct,
      };
      const showSpin =
        this.showcaseMode === 'garage' || this.showcaseMode === 'title' ? 76 : heli.rpmPct;
      const showEngine =
        this.showcaseMode === 'garage' || this.showcaseMode === 'title' ? true : heli.engineRunning;
      h.setHelicopterPose?.(
        showSpin,
        v.airPitch ?? 0,
        v.airRoll ?? 0,
        heli.altitudeAglM,
        showEngine,
        this.screen === 'playing' ? this.envElapsed : this.elapsed,
        this.screen === 'playing' ? dt : Math.max(0.016, dt),
      );
    }
    if (this.selectedVehicleId === 'nasa_x43') {
      const air = v.aircraft ?? {
        ...getAircraftDefaultTelemetry(),
        engineRunning: this.aircraftRuntime.engineRunning,
        throttlePct: this.aircraftRuntime.throttlePct,
      };
      const isShowcase = this.showcaseMode === 'garage' || this.showcaseMode === 'title';
      h.setAircraftPose?.(
        isShowcase ? 0.45 : air.throttlePct / 100,
        isShowcase ? 0 : air.mach,
        v.airPitch ?? 0,
        v.airRoll ?? 0,
        air.altitudeAglM,
        isShowcase ? 0.52 : air.afterburnerIntensity,
        isShowcase ? 1 : this.aircraftRuntime.landingGearProgress,
        isShowcase ? true : air.engineRunning,
        this.screen === 'playing' ? this.envElapsed : this.elapsed,
        this.screen === 'playing' ? dt : Math.max(0.016, dt),
      );
    }
    if (this.selectedVehicleId === 'sam_set') {
      let totalTargets = 0;
      if (this.showcaseMode !== 'garage' && !this.isWalking) {
        const wCount = this.world.getNearbyLightningTargets(
          v.x,
          v.z,
          75 * 75,
          this.lightningTargetBuf,
          16,
          0,
        );
        totalTargets = this.traffic.getNearbyTrafficTargets(
          v.x,
          v.z,
          75 * 75,
          this.settings.performance.trafficDensity,
          this.mapId,
          this.lightningTargetBuf,
          20,
          wCount,
        );
      }
      const cutsceneProg =
        this.samSetCutsceneTimer > 0 && this.screen === 'playing' && !this.isWalking
          ? 1 - this.samSetCutsceneTimer / this.samSetCutsceneDuration
          : 0;
      h.setLightningPose?.(
        this.showcaseMode === 'garage' ? 65 : v.speedKmh,
        this.elapsed,
        fwdX,
        fwdZ,
        dt,
        totalTargets > 0 ? this.lightningTargetBuf : null,
        totalTargets,
        cutsceneProg,
      );
    }

    h.wheelPivots[0].rotation.y = v.steerAngle;
    h.wheelPivots[1].rotation.y = v.steerAngle;
    for (let i = 0; i < 4; i++) {
      h.wheelSpins[i].rotation.x = -v.wheelRotation;
      h.wheelPivots[i].position.y = spec.wheelRadius + v.suspensionOffset[i] * 0.4;
    }

    // Crisp horizontal steering wheel turn (-Z forward -> -rotation.z = right clockwise turn)
    h.steeringWheel.rotation.z = v.steerAngle * 2.1;

    if (h.spoilerMesh) {
      const aeroPitch = v.brakeAmount > 0.4 ? 0.28 : Math.min(0.14, v.speedKmh / 2400);
      h.spoilerMesh.rotation.x = -aeroPitch;
    }

    const mergedIn = this.getMergedInputs();
    const braking =
      v.brakeAmount > 0.2 ||
      mergedIn.reverse ||
      (mergedIn.handbrake && v.speedKmh > 5);
    h.brakeLightMat.emissiveIntensity = braking ? 4.8 : 1.1;

    const nightOn = this.weather.isNight();
    h.headlightMat.emissiveIntensity = nightOn ? 4.0 : 1.8;
    h.headlightSpot.intensity = !this.isSoftwareGl && nightOn ? 18 : 0;

    // Exhaust flames: stay continuously ON while holding throttle/nitro/rocketBoost, plus 0.5s pop on press/release.
    // Speed color progression:
    //   < 1,235 km/h  -> Yellow/Gold (0xfacc15)
    //   >= 1,235 km/h -> Blue (0x38bdf8)
    //   >= 12,350 km/h -> Red (0xff2626)
    //   >= 100,000 km/h -> Full-body red-gold fire engulfing vehicle!
    const isGroundExhaustVehicle =
      this.selectedVehicleId !== 'nasa_x43' &&
      this.selectedVehicleId !== 'helicopter' &&
      this.selectedVehicleId !== 'the_flash' &&
      this.selectedVehicleId !== 'super_human' &&
      this.selectedVehicleId !== 'sam_set';
    const throttleDown = Boolean(
      mergedIn.accelerate || mergedIn.nitro || (this.selectedVehicleId === 'ssc_thrust' && mergedIn.rocketBoost),
    );
    const inDrivingPlay = this.screen === 'playing' && !this.isWalking && isGroundExhaustVehicle;
    if (inDrivingPlay) {
      if (throttleDown && !this.prevThrottleDown) {
        // Rising edge: pressed gas -> 0.5s exhaust ignition pop
        this.exhaustPopTimer = 0.5;
        this.audio.playExhaustOverrun();
      } else if (!throttleDown && this.prevThrottleDown && v.speedKmh > 6) {
        // Falling edge: released gas -> 0.5s backfire pop flame & sound
        this.exhaustPopTimer = 0.5;
        this.audio.playExhaustOverrun();
      }
      this.prevThrottleDown = throttleDown;
    } else {
      this.prevThrottleDown = false;
    }
    if (this.exhaustPopTimer > 0) {
      this.exhaustPopTimer = Math.max(0, this.exhaustPopTimer - dt);
    }

    const sustainFlame =
      inDrivingPlay &&
      (throttleDown || v.nitroActive || (this.adminState.enabled && v.throttle > 0.35 && v.speedKmh > 80));
    const popActive = this.exhaustPopTimer > 0 && inDrivingPlay;
    const flameActive = (sustainFlame || popActive) && this.screen === 'playing' && !this.isWalking;
    const popRatio = popActive ? this.exhaustPopTimer / 0.5 : 0;
    const isSsc = this.selectedVehicleId === 'ssc_thrust';
    const rocketBoosting = isSsc && Boolean(v.rocketBoostActive);

    // Keep The Flash's dedicated red-gold lightning trail managed by flashBuilder.ts
    if (this.selectedVehicleId !== 'the_flash') {
      h.flameMat.opacity = flameActive
        ? sustainFlame
          ? rocketBoosting ? 1.0 : 0.92
          : 0.45 + popRatio * 0.5
        : 0;

      // Speed-based exhaust flame color tiers
      const targetFlameHex =
        v.speedKmh >= 12350
          ? 0xff2626 // Red (>= 12,350 km/h)
          : v.speedKmh >= 1235 || (isSsc && (rocketBoosting || v.speedKmh > 120))
            ? 0x38bdf8 // Blue (>= 1,235 km/h, or SSC Thrust signature blue-white plume)
            : 0xfacc15; // Yellow/Gold (< 1,235 km/h)

      if (this.lastFlameColorHex !== targetFlameHex) {
        this.lastFlameColorHex = targetFlameHex;
        h.flameMat.color.setHex(targetFlameHex);
      }
      const flickerBase = 0.86 + Math.sin(this.elapsed * 46) * 0.14;
      const speedLenBoost =
        v.speedKmh >= 100000
          ? 2.25
          : v.speedKmh >= 12350
            ? 1.78
            : v.speedKmh >= 1235
              ? 1.42
              : 1.0 + Math.min(0.32, v.speedKmh / 2400);
      const boostScale = rocketBoosting ? 1.55 : v.nitroActive ? 1.24 : 1.0;
      for (let i = 0; i < h.exhaustFlames.length; i++) {
        const f = h.exhaustFlames[i];
        f.visible = flameActive;
        if (flameActive) {
          const alt = 0.92 + ((i * 37) % 10) * 0.02;
          const popScale = sustainFlame ? speedLenBoost * boostScale : 0.72 + popRatio * 1.1;
          f.scale.set(
            sustainFlame ? (rocketBoosting ? 1.22 : 1.0) : 0.88 + popRatio * 0.35,
            sustainFlame ? (rocketBoosting ? 1.22 : 1.0) : 0.88 + popRatio * 0.35,
            flickerBase * alt * popScale,
          );
        }
      }
    }

    // Tire fire streaks
    const fireThreshold = v.nitroActive || this.adminState.enabled ? 120 : 240;
    const tireFireOn =
      v.grounded && v.speedKmh >= fireThreshold && this.screen === 'playing' && !this.isWalking;
    const fireIntensity = tireFireOn ? Math.min(1, (v.speedKmh - fireThreshold) / 260) : 0;
    h.tireFlameMat.opacity = tireFireOn ? 0.42 + fireIntensity * 0.52 : 0;
    for (let i = 0; i < h.tireFlames.length; i++) {
      const tf = h.tireFlames[i];
      tf.visible = tireFireOn;
      if (tireFireOn) {
        const lenFlicker = 0.85 + Math.random() * 0.45 + fireIntensity * 1.45;
        tf.scale.set(1, 1, lenFlicker);
      }
    }

    const airFxOn = this.settings.gameplay.supersonicAirFxEnabled !== false;

    // Supersonic Mach 1+ Shockwave (>= 1,235 km/h)
    const sonicActive = airFxOn && v.isSupersonic && this.screen === 'playing';
    h.sonicGroup.visible = sonicActive;
    if (sonicActive) {
      const pulse = 1.12 + Math.sin(this.elapsed * 26) * 0.065;
      h.sonicGroup.scale.set(pulse, pulse, 1.1 + Math.cos(this.elapsed * 20) * 0.05);
      h.sonicConeMat.opacity = 0.28 + Math.sin(this.elapsed * 30) * 0.06;
      h.sonicRingMat.opacity = 0.38 + Math.cos(this.elapsed * 24) * 0.07;
    }

    // >= 90,000 km/h Giant Hypersonic Trailing Air Wake
    const hyperWakeActive =
      airFxOn && this.adminState.enabled && v.speedKmh >= 90000 && this.screen === 'playing';
    h.hypersonicWakeGroup.visible = hyperWakeActive;
    if (hyperWakeActive) {
      const wakeNorm = Math.min(1, (v.speedKmh - 90000) / 10000);
      h.hypersonicWakeMat.opacity = 0.34 + wakeNorm * 0.34 + Math.sin(this.elapsed * 30) * 0.06;
      h.hypersonicWakeGroup.scale.set(
        1 + Math.sin(this.elapsed * 22) * 0.04,
        1 + Math.cos(this.elapsed * 18) * 0.04,
        1.0 + wakeNorm * 0.45 + Math.sin(this.elapsed * 36) * 0.08,
      );
    }

    // Slipstream wind trails (starts visibly at 110 km/h and intensifies with speed)
    const windActive = airFxOn && v.speedKmh >= 110 && this.screen === 'playing' && !this.isWalking;
    h.windTrailsGroup.visible = windActive;
    if (windActive) {
      const lowNorm = Math.min(1, (v.speedKmh - 110) / 380);
      const highNorm = v.speedKmh > 490 ? Math.min(1, (v.speedKmh - 490) / 2200) : 0;
      const pulse = 0.9 + Math.sin(this.elapsed * (16 + lowNorm * 14)) * 0.1;
      h.windTrailMat.opacity = Math.min(0.52, (0.14 + lowNorm * 0.18 + highNorm * 0.2) * pulse);
      const zStretch = 0.34 + lowNorm * 0.56 + highNorm * 1.15;
      const zFlow = (Math.sin(this.elapsed * (22 + lowNorm * 16)) * 0.45);
      h.windTrailsGroup.position.z = zFlow;
      h.windTrailsGroup.scale.set(
        0.96 + Math.sin(this.elapsed * 12) * 0.04,
        1,
        zStretch,
      );
    } else if (h.windTrailsGroup.position.z !== 0) {
      h.windTrailsGroup.position.z = 0;
    }

    // Full-Body Fire Envelope: activates at >= 50,000 km/h (admin) OR >= 100,000 km/h (ANY vehicle — vivid red-gold fire!)
    const fullBodyRedGoldFire = v.speedKmh >= 100000 && this.screen === 'playing' && !this.isWalking;
    const bodyFireActive =
      fullBodyRedGoldFire ||
      (this.adminState.enabled &&
        v.speedKmh >= FIRE_AURA_THRESHOLD_KMH &&
        this.screen === 'playing');
    h.bodyFireGroup.visible = bodyFireActive;
    if (bodyFireActive) {
      const targetBodyFireHex = fullBodyRedGoldFire
        ? Math.sin(this.elapsed * 22) > 0
          ? 0xff4500 // Vivid red-orange
          : 0xffb703 // Gold flare
        : 0xff8a1f;
      if (this.lastBodyFireColorHex !== targetBodyFireHex) {
        this.lastBodyFireColorHex = targetBodyFireHex;
        h.bodyFireMat.color.setHex(targetBodyFireHex);
      }
      const fireNorm = fullBodyRedGoldFire
        ? 1.0
        : Math.min(1, (v.speedKmh - FIRE_AURA_THRESHOLD_KMH) / 30000);
      h.bodyFireMat.opacity = Math.min(0.92, 0.42 + fireNorm * 0.42 + Math.sin(this.elapsed * 32) * 0.08);
      h.bodyFireGroup.scale.set(
        (fullBodyRedGoldFire ? 1.14 : 1.0) + Math.sin(this.elapsed * 28) * 0.05,
        (fullBodyRedGoldFire ? 1.12 : 1.0) + Math.cos(this.elapsed * 24) * 0.05,
        (fullBodyRedGoldFire ? 1.28 : 1.0) + fireNorm * 0.38,
      );
    }

    // > 80,000 km/h Swirling Helical Fire-Gas Aura
    const auraActive =
      this.adminState.enabled &&
      v.speedKmh >= FIRE_SMOKE_VORTEX_THRESHOLD_KMH &&
      this.screen === 'playing';
    h.fireSmokeAuraGroup.visible = auraActive;
    if (auraActive) {
      const auraNorm = Math.min(1, (v.speedKmh - FIRE_SMOKE_VORTEX_THRESHOLD_KMH) / 20000);
      h.fireSmokeAuraMat.opacity = 0.3 + auraNorm * 0.38;
      h.fireSmokeAuraGroup.rotation.z = this.elapsed * 6.5;
    }

    // ~100,000 km/h Subtle Gravitational Spacetime Distortion Dome
    const warpActive =
      this.adminState.enabled &&
      v.speedKmh >= SPACE_WARP_THRESHOLD_KMH &&
      this.screen === 'playing';
    h.spaceWarpGroup.visible = warpActive;
    if (warpActive) {
      const warpNorm = Math.min(1, (v.speedKmh - SPACE_WARP_THRESHOLD_KMH) / 2000);
      h.spaceWarpUniforms.uTime.value = this.elapsed;
      h.spaceWarpUniforms.uIntensity.value = 0.35 + warpNorm * 0.65;
    }

    // Thermal Heat Color Glow (> 3,000 km/h)
    if (v.thermalHeat > 0) {
      this.wasThermal = true;
      this.scratchColor
        .copy(GameEngine.THERMAL_AMBER)
        .lerp(GameEngine.THERMAL_RED, Math.min(1, v.thermalHeat * 0.85));
      h.bodyMat.color.copy(h.baseBodyColor).lerp(this.scratchColor, 0.38 + v.thermalHeat * 0.56);
      h.bodyMat.emissive.copy(this.scratchColor);
      h.bodyMat.emissiveIntensity = 0.18 + v.thermalHeat * 0.95;
    } else if (this.wasThermal) {
      this.wasThermal = false;
      h.bodyMat.color.copy(h.baseBodyColor);
      h.bodyMat.emissive.setHex(0x000000);
      h.bodyMat.emissiveIntensity = 0;
    }
  }

  private startLoop(): void {
    const tick = () => {
      if (this.disposed) return;
      if (this.renderSuspended) {
        this.lastTimestamp = performance.now();
        this.frameId = window.setTimeout(tick, 180);
        return;
      }
      try {
      this.frameCounter++;
      const now = performance.now();
      const rawDt = Math.max(0.001, (now - this.lastTimestamp) / 1000);
      this.lastTimestamp = now;
      const dt = Math.min(rawDt, 0.12);
      this.elapsed += dt;

      if (this.secretBoostBannerTimer > 0) {
        this.secretBoostBannerTimer = Math.max(0, this.secretBoostBannerTimer - dt);
      }
      if (this.lastSonicBoomTimer > 0) {
        this.lastSonicBoomTimer = Math.max(0, this.lastSonicBoomTimer - dt);
        if (this.lastSonicBoomTimer <= 0) {
          this.lastSonicBoomLabel = null;
        }
      }
      if (!this.settings.gameplay.supersonicAirFxEnabled) {
        this.passingShock = 0;
        this.lastSonicBoomLabel = null;
      } else {
        this.passingShock = Math.max(0, this.passingShock - dt * 2.2);
      }

      let physicsMs = 0;

      if (this.screen === 'playing') {
        const pStart = performance.now();
        const inputs = this.getMergedInputs();
        const spec = VEHICLES[this.selectedVehicleId];

        this.playtimeSeconds += dt;
        const activeX = this.isWalking ? this.characterState.x : this.vehicleState.x;
        const activeZ = this.isWalking ? this.characterState.z : this.vehicleState.z;
        const envDt = dt * this.worldTimeScale;
        this.envElapsed += envDt;

        // Step Light Speed 3-Stage Transformation Runtime (strictly manual throttle — never self-accelerates!)
        this.lightSpeedRuntime = stepLightSpeedRuntime(
          this.lightSpeedRuntime,
          envDt > 0.0001 ? envDt : 0,
          inputs.accelerate || inputs.nitro || this.timerAutopilot.active,
          inputs.brake || inputs.reverse || inputs.handbrake,
        );
        const lsTelemetry = buildLightSpeedTelemetry(this.lightSpeedRuntime);
        if (this.prevLightSpeedStage !== this.lightSpeedRuntime.stage) {
          if (this.lightSpeedRuntime.stage === 'charging') {
            this.audio.playLightSpeedChargeSfx();
          } else if (this.lightSpeedRuntime.stage === 'transforming') {
            this.audio.playLightSpeedTransformSnap();
          }
          this.prevLightSpeedStage = this.lightSpeedRuntime.stage;
        }
        this.cameraCtrl.setLightSpeedState(
          this.lightSpeedRuntime.active,
          this.lightSpeedRuntime.stage,
          lsTelemetry.stageProgress,
        );
        this.audio.updateLightSpeedAudio(
          this.lightSpeedRuntime.active,
          this.lightSpeedRuntime.stage,
          lsTelemetry.stageProgress,
          this.lightSpeedRuntime.currentSpeedKms,
          dt,
        );

        const trafficBodies = this.spaceTravelRuntime.active
          ? []
          : this.traffic.step(
              activeX,
              activeZ,
              this.adminTrafficCleared && this.adminState.enabled
                ? 0
                : this.settings.performance.trafficDensity,
              envDt,
              this.mapId,
            );
        if (!this.spaceTravelRuntime.active && !this.isWalking) {
          // 10% chance every 10 seconds to encounter a 1,235 km/h Mach-1 traffic hypercar
          this.machTrafficTimer += envDt;
          if (this.machTrafficTimer >= 10.0) {
            this.machTrafficTimer -= 10.0;
            if (Math.random() < 0.1 && this.settings.performance.trafficDensity > 0) {
              this.traffic.summonNpcAtSpeed(
                activeX,
                activeZ,
                this.vehicleState.heading,
                1235,
                this.settings.performance.trafficDensity,
                this.mapId,
              );
            }
          }
          // Dynamic speed-based Preload Distance update (all directions)
          if (this.settings.performance.preloadDistanceEnabled) {
            const pRadius = computePreloadRadiusMeters(
              this.vehicleState.speedKmh,
              this.settings.performance.preloadDistancePct ?? 50,
              this.settings.performance.preloadLookAheadSec ?? 5,
            );
            this.world.setPreloadConfig(true, pRadius);
          } else {
            this.world.setPreloadConfig(false, 0);
          }
        }
        const worldObs = this.spaceTravelRuntime.active
          ? []
          : this.world.update(
              activeX,
              activeZ,
              this.settings.performance.viewDistance,
              this.lastCheckpointX,
              this.lastCheckpointZ,
              this.envElapsed,
              false,
              this.isWalking ? 0 : this.vehicleState.vx,
              this.isWalking ? 0 : this.vehicleState.vz,
            );

        if (this.spaceTravelRuntime.active && !this.isWalking) {
          // Dedicated Decoupled Astronomical Space Travel Simulation
          const steerX = (inputs.right ? 1 : 0) - (inputs.left ? 1 : 0);
          const pitchY =
            Math.abs(this.formJoystick.y) > 0.08
              ? this.formJoystick.y
              : inputs.jump || inputs.handbrake
                ? 0.7
                : inputs.brake
                  ? -0.7
                  : 0;
          const throttleUp = inputs.accelerate || inputs.nitro;
          const throttleDown = inputs.reverse;
          const manualDrive = {
            accelerate: throttleUp,
            reverse: inputs.reverse,
            brake: inputs.brake || inputs.handbrake,
          };

          if (envDt > 0.0001) {
            const stepped = stepSpaceTravelRuntime(
              this.spaceTravelRuntime,
              this.lightSpeedRuntime,
              envDt,
              steerX,
              pitchY,
              throttleUp,
              throttleDown,
              manualDrive,
            );
            this.spaceTravelRuntime = stepped.space;
            const effectiveKms =
              LIGHT_SPEED_KMS * (this.spaceTravelRuntime.manualSpeedRatio ?? 0);
            const absEffectiveKms = Math.abs(effectiveKms);
            this.vehicleState.x = 0;
            this.vehicleState.y = 120;
            this.vehicleState.z = 0;
            this.vehicleState.vx = 0;
            this.vehicleState.vy = 0;
            this.vehicleState.vz = 0;
            this.vehicleState.heading = this.spaceTravelRuntime.yaw;
            this.vehicleState.airPitch = this.spaceTravelRuntime.pitch;
            this.vehicleState.airRoll = -steerX * 0.28;
            this.vehicleState.grounded = false;
            this.vehicleState.speedMs = absEffectiveKms * 1000;
            this.vehicleState.speedKmh = absEffectiveKms * 3600;
            this.vehicleState.distanceMeters += stepped.distanceStepKm * 1000;
            this.vehicleState.topSpeedReachedKmh = Math.max(
              this.vehicleState.topSpeedReachedKmh,
              this.vehicleState.speedKmh,
            );
            this.vehicleState.nitroActive = absEffectiveKms > 1000;
            this.vehicleState.throttle = Math.abs(this.spaceTravelRuntime.manualSpeedRatio ?? 0);
          }

          this.cosmicZoneTelemetry = {
            inLowGravity: true,
            gravityFactor: 0.0,
            boostPadActive: false,
            portalFlash: Math.max(0, this.cosmicZoneTelemetry.portalFlash - dt * 1.8),
            inEnergyTunnel: false,
          };
          this.syncCarTransform(envDt);
          const spTel = buildSpaceTravelTelemetry(this.spaceTravelRuntime, this.lightSpeedRuntime);
          this.spaceRenderer.updateEnvironment({
            activeMap: this.mapId,
            spaceMode: true,
            playerX: this.vehicleState.x,
            playerY: this.vehicleState.y,
            playerZ: this.vehicleState.z,
            spaceCoordsKm: this.spaceTravelRuntime.coordsKm,
            spaceDestination: this.spaceTravelRuntime.destination,
            spaceYaw: this.spaceTravelRuntime.yaw,
            spacePitch: this.spaceTravelRuntime.pitch,
            spaceSpeedRatio: this.spaceTravelRuntime.manualSpeedRatio,
            elapsed: this.elapsed,
            dt,
          });
          this.spaceRenderer.updateLightSpeedFx({
            active: this.lightSpeedRuntime.active,
            stage: this.lightSpeedRuntime.stage,
            stageProgress: lsTelemetry.stageProgress,
            vehicle: this.vehicleState,
            dt,
            elapsed: this.elapsed,
            reduceEffects: this.settings.performance.reduceVisualEffects,
            speedKms: Math.abs(LIGHT_SPEED_KMS * (this.spaceTravelRuntime.manualSpeedRatio ?? 0)),
          });
          this.audio.updateDeepSpaceAudio(
            true,
            spTel.nearBlackHole,
            this.spaceTravelRuntime.manualSpeedRatio,
            dt,
          );
          this.audio.updateCosmicMusicLayer(
            true,
            false,
            true,
            dt,
          );
          this.audio.update(
            this.vehicleState,
            spec.maxRpm,
            true,
            this.adminState.enabled,
            dt,
            false,
            this.selectedVehicleId,
            this.settings.gameplay.supersonicAirFxEnabled,
            this.worldTimeScale,
          );
          this.cameraCtrl.updateSpaceTravelGameplay(
            this.camera,
            this.vehicleState,
            this.spaceTravelRuntime.yaw,
            this.spaceTravelRuntime.pitch,
            dt,
            this.settings.gameplay.cameraSensitivity,
          );
        } else {
        this.audio.updateDeepSpaceAudio(false, false, 0, dt);
        if (this.isWalking) {
          // On-foot walking & jumping physics + NPC vehicle knockback (scaled by worldTimeScale!)
          const keyMoveX = (inputs.right ? 1 : 0) - (inputs.left ? 1 : 0);
          const keyMoveZ = (inputs.accelerate ? 1 : 0) - (inputs.brake ? 1 : 0);
          const moveX =
            Math.abs(this.walkJoystick.x) > 0.05 ? this.walkJoystick.x : keyMoveX;
          const moveZ =
            Math.abs(this.walkJoystick.y) > 0.05 ? this.walkJoystick.y : keyMoveZ;
          const jumpNow = this.walkJumpQueued;
          this.walkJumpQueued = false;

          if (envDt > 0.0001) {
            if (jumpNow && this.characterState.grounded) {
              this.audio.playJump();
            }
            const walkSubSteps = Math.max(1, Math.min(8, Math.ceil(envDt / 0.04)));
            const walkSubDt = envDt / walkSubSteps;
            for (let s = 0; s < walkSubSteps; s++) {
              this.characterState = stepWalkingPhysics(
                this.characterState,
                {
                  moveX,
                  moveZ,
                  jump: s === 0 ? jumpNow : false,
                  sprint: inputs.nitro,
                  lookYaw: this.cameraCtrl.walkLookYaw,
                },
                walkSubDt,
                this.mapId,
                { x: this.vehicleState.x, z: this.vehicleState.z, radius: 1.9 },
              );
            }

            const pedImpact = resolveNpcPedestrianCollisions(this.characterState, trafficBodies);
            if (pedImpact > 2.0) {
              this.cameraCtrl.addTrauma(Math.min(0.85, pedImpact / 22));
              this.damageFlash = 1.0;
              this.audio.playImpact(Math.min(1, pedImpact / 28));
            }
            this.damageFlash = Math.max(0, this.damageFlash - envDt * 2.5);

            if (this.characterState.grounded && this.characterState.speedMs > 0.6 && this.characterState.knockbackTimer <= 0.15) {
              this.footstepTimer += envDt;
              const interval = this.characterState.isRunning ? 0.27 : 0.43;
              if (this.footstepTimer >= interval) {
                this.footstepTimer = 0;
                this.audio.playFootstep(this.characterState.isRunning);
              }
            }
          }

          syncCharacterAnimation(this.characterHandles, this.characterState, this.envElapsed);

          this.traffic.syncMeshes(
            this.adminTrafficCleared && this.adminState.enabled
              ? 0
              : this.settings.performance.trafficDensity,
            this.mapId,
            activeX,
            activeZ,
            envDt,
          );
          this.syncCarTransform(envDt);
          this.weather.update(
            this.vehicleState,
            envDt,
            this.perf.getReport().adaptiveEffectsTier,
            this.adminState.enabled,
            this.mapId,
          );
          this.audio.update(
            this.vehicleState,
            spec.maxRpm,
            true,
            this.adminState.enabled,
            dt,
            true,
            this.selectedVehicleId,
            this.settings.gameplay.supersonicAirFxEnabled,
            this.worldTimeScale,
          );
        } else {
          // Hypercar / Form / Helicopter Physics (universally scaled by worldTimeScale)
          if (
            this.selectedVehicleId === 'super_human' ||
            this.selectedVehicleId === 'sam_set' ||
            this.selectedVehicleId === 'the_flash'
          ) {
            if (this.formJoystick.y > 0.14) inputs.accelerate = true;
            else if (this.formJoystick.y < -0.14) inputs.reverse = true;
            if (this.formJoystick.x < -0.16) inputs.left = true;
            else if (this.formJoystick.x > 0.16) inputs.right = true;
          }
          if (this.formJumpQueued) {
            inputs.jump = true;
            this.formJumpQueued = false;
          }

          if (
            (inputs.brake || inputs.reverse || inputs.handbrake) &&
            (this.cruiseTargetKmh !== null || this.timerAutopilot.active)
          ) {
            this.cruiseTargetKmh = null;
            this.timerAutopilot.active = false;
          }

          if (this.timerAutopilot.active && envDt > 0.0001) {
            this.cruiseTargetKmh = this.timerAutopilot.targetSpeedKmh;
            inputs.accelerate = true;
            if (!inputs.left && !inputs.right) {
              const headingCos = Math.cos(this.vehicleState.heading);
              const dirSign = headingCos >= 0 ? -1 : 1;
              const isWindingMap =
                this.mapId === 'tropical_jungle' ||
                this.mapId === 'alpine_coast' ||
                this.mapId === 'mountain' ||
                this.mapId === 'endless_cave' ||
                this.mapId === 'serpent_canyon' ||
                this.mapId === 'neon_pass' ||
                this.mapId === 'cosmic_frontier';
              const lookAheadDist = isWindingMap ? 18 : 34;
              const aheadZ = this.vehicleState.z + dirSign * lookAheadDist;
              const targetX = isWindingMap
                ? getMapWindingRoadX(aheadZ, this.mapId)
                : getNearestHighwayLine(this.vehicleState.x);
              const desiredHeading = Math.atan2(
                -(targetX - this.vehicleState.x),
                -(aheadZ - this.vehicleState.z),
              );
              let err = desiredHeading - this.vehicleState.heading;
              while (err > Math.PI) err -= Math.PI * 2;
              while (err < -Math.PI) err += Math.PI * 2;
              if (err > 0.015) inputs.left = true;
              else if (err < -0.015) inputs.right = true;
            }
          }

          const prevDistMeters = this.vehicleState.distanceMeters;
          const wasGrounded = this.vehicleState.grounded;
          const effectiveSensitivity =
            this.selectedVehicleId === 'hyperdriver_x14'
              ? Math.min(20, Math.round(this.settings.controls.steeringSensitivity * 1.4))
              : this.settings.controls.steeringSensitivity;
          const shopBonuses = computeShopUpgradeBonuses(this.ownedShopItems);
          const activeMpRace = this.mpClient.getRaceState();
          const duelRace = activeMpRace;
          const isAiCircuitActive =
            this.modeTracker.mode === 'ai_circuit_race' ||
            activeMpRace?.mode === 'ai_circuit_race';
          const modeSpeedCapKmh = isAiCircuitActive
            ? getAiCircuitPlayerSpeedCapKmh(this.adminState.enabled)
            : null;

          if (envDt <= 0.0001) {
            // Stop Time (0x): Freeze player position, velocity, animations & timer cleanly
          } else if (duelRace && duelRace.active && !duelRace.started) {
            const holdZ = this.spawnPoint.z;
            const holdX = this.spawnPoint.x;
            const groundY = getGroundHeight(holdX, holdZ, this.mapId);
            this.vehicleState.x = holdX;
            this.vehicleState.z = holdZ;
            this.vehicleState.y = groundY;
            this.vehicleState.vx = 0;
            this.vehicleState.vy = 0;
            this.vehicleState.vz = 0;
            this.vehicleState.heading = this.spawnPoint.heading;
            this.vehicleState.angularVelocity = 0;
            this.vehicleState.speedMs = 0;
            this.vehicleState.speedKmh = 0;
            this.vehicleState.forwardSpeedMs = 0;
            this.vehicleState.lateralSpeedMs = 0;
            this.vehicleState.throttle = inputs.accelerate ? 0.65 : 0;
            this.vehicleState.rpm = inputs.accelerate ? spec.maxRpm * 0.62 : 1200;
            this.modeTracker.elapsed = 0;
            if (now - this.lastDuelCountdownPushMs >= 100) {
              this.lastDuelCountdownPushMs = now;
              this.pushHudSnapshot(false);
            }
          } else if (this.selectedVehicleId === 'helicopter') {
            const heliMoveX =
              Math.abs(this.helicopterControls.moveX) > 0.04
                ? this.helicopterControls.moveX
                : (inputs.right ? 1 : 0) - (inputs.left ? 1 : 0);
            const heliMoveY =
              Math.abs(this.helicopterControls.moveY) > 0.04
                ? this.helicopterControls.moveY
                : (inputs.accelerate ? 1 : 0) - (inputs.brake ? 1 : 0);
            const heliYaw =
              (this.helicopterControls.yawRight || this.heliYawKeyRight ? 1 : 0) -
              (this.helicopterControls.yawLeft || this.heliYawKeyLeft ? 1 : 0);
            const heliAscend = this.helicopterControls.ascend || inputs.handbrake || Boolean(inputs.jump);
            const heliDescend = this.helicopterControls.descend || inputs.reverse;
            const heliBoost = this.helicopterControls.boost || inputs.nitro;

            const heliSubSteps = Math.max(1, Math.min(3, Math.ceil(envDt / 0.045)));
            const heliSubDt = envDt / heliSubSteps;
            for (let s = 0; s < heliSubSteps; s++) {
              const stepped = stepHelicopterPhysics(
                this.vehicleState,
                this.helicopterRuntime,
                heliSubDt,
                {
                  spec,
                  inputs: {
                    moveX: heliMoveX,
                    moveY: heliMoveY,
                    yawInput: heliYaw,
                    ascend: heliAscend,
                    descend: heliDescend,
                    boost: heliBoost,
                  },
                  weather: this.settings.gameplay.weather,
                  adminEnabled: this.adminState.enabled,
                  powerBoosted: this.adminState.powerBoosted,
                  adminSpeedTier: this.adminState.speedTier,
                  mapId: this.mapId,
                  steeringSensitivity: effectiveSensitivity,
                  lockedHp: this.lockedHp,
                  lockedMaxSpeedKmh: this.lockedMaxSpeedKmh,
                  modeMaxSpeedKmh: modeSpeedCapKmh,
                  shopSpeedBonusKmh: shopBonuses.bonusSpeedKmh,
                  shopHpBonus: shopBonuses.bonusHp,
                  speedUpgradePct: getStatUpgradeBonusPct(
                    getVehicleUpgrades(this.vehicleUpgradesMap, this.selectedVehicleId).speedLevel,
                  ),
                  steeringUpgradePct: getStatUpgradeBonusPct(
                    getVehicleUpgrades(this.vehicleUpgradesMap, this.selectedVehicleId).steeringLevel,
                  ),
                  hpUpgradePct: getStatUpgradeBonusPct(
                    getVehicleUpgrades(this.vehicleUpgradesMap, this.selectedVehicleId).hpLevel,
                  ),
                },
              );
              this.vehicleState = stepped.state;
              this.helicopterRuntime = stepped.runtime;
            }
            if (duelRace && duelRace.started && !duelRace.finished) {
              this.modeTracker.elapsed = duelRace.elapsedSec;
            }
          } else if (this.selectedVehicleId === 'nasa_x43') {
            const airMoveX =
              Math.abs(this.aircraftControls.moveX) > 0.04
                ? this.aircraftControls.moveX
                : (inputs.right ? 1 : 0) - (inputs.left ? 1 : 0);
            const airMoveY = this.aircraftControls.moveY;
            const airYaw =
              (this.aircraftControls.yawRight || this.heliYawKeyRight ? 1 : 0) -
              (this.aircraftControls.yawLeft || this.heliYawKeyLeft ? 1 : 0);
            const airThrottleUp = this.aircraftControls.throttleUp || inputs.accelerate;
            const airThrottleDown = this.aircraftControls.throttleDown || inputs.brake;
            const airAscend = this.aircraftControls.ascend || inputs.handbrake || Boolean(inputs.jump);
            const airDescend = this.aircraftControls.descend || inputs.reverse;
            const airBoost = this.aircraftControls.boost || inputs.nitro;

            const isSuperOptStep = this.settings.performance.preset === 'super_optimized';
            const airSubSteps = Math.max(1, Math.min(isSuperOptStep ? 2 : 3, Math.ceil(envDt / 0.045)));
            const airSubDt = envDt / airSubSteps;
            for (let s = 0; s < airSubSteps; s++) {
              const stepped = stepAircraftPhysics(
                this.vehicleState,
                this.aircraftRuntime,
                airSubDt,
                {
                  spec,
                  inputs: {
                    moveX: airMoveX,
                    moveY: airMoveY,
                    yawInput: airYaw,
                    throttleUp: airThrottleUp,
                    throttleDown: airThrottleDown,
                    ascend: airAscend,
                    descend: airDescend,
                    boost: airBoost,
                  },
                  weather: this.settings.gameplay.weather,
                  adminEnabled: this.adminState.enabled,
                  powerBoosted: this.adminState.powerBoosted,
                  adminSpeedTier: this.adminState.speedTier,
                  mapId: this.mapId,
                  steeringSensitivity: effectiveSensitivity,
                  lockedHp: this.lockedHp,
                  lockedMaxSpeedKmh: this.lockedMaxSpeedKmh,
                  modeMaxSpeedKmh: modeSpeedCapKmh,
                  shopSpeedBonusKmh: 0,
                  shopHpBonus: shopBonuses.bonusHp,
                  speedUpgradePct: getStatUpgradeBonusPct(
                    getVehicleUpgrades(this.vehicleUpgradesMap, this.selectedVehicleId).speedLevel,
                  ),
                  steeringUpgradePct: getStatUpgradeBonusPct(
                    getVehicleUpgrades(this.vehicleUpgradesMap, this.selectedVehicleId).steeringLevel,
                  ),
                  hpUpgradePct: getStatUpgradeBonusPct(
                    getVehicleUpgrades(this.vehicleUpgradesMap, this.selectedVehicleId).hpLevel,
                  ),
                },
              );
              this.vehicleState = stepped.state;
              this.aircraftRuntime = stepped.runtime;
            }
            if (duelRace && duelRace.started && !duelRace.finished) {
              this.modeTracker.elapsed = duelRace.elapsedSec;
            }
          } else {
            const isSuperOptStep = this.settings.performance.preset === 'super_optimized';
            const vehSubSteps = Math.max(1, Math.min(isSuperOptStep ? 2 : 3, Math.ceil(envDt / 0.045)));
            const vehSubDt = envDt / vehSubSteps;
            for (let s = 0; s < vehSubSteps; s++) {
              this.vehicleState = this.vehicleCtrl.update(
                this.vehicleState,
                vehSubDt,
                {
                  spec,
                  inputs,
                  weather: this.settings.gameplay.weather,
                  adminEnabled: this.adminState.enabled,
                  powerBoosted: this.adminState.powerBoosted,
                  adminSpeedTier: this.adminState.speedTier,
                  superHumanHpStacks: this.adminState.superHumanHpStacks,
                  lockedHp: this.lockedHp,
                  lockedMaxSpeedKmh: this.lockedMaxSpeedKmh,
                  modeMaxSpeedKmh: modeSpeedCapKmh,
                  shopSpeedBonusKmh: shopBonuses.bonusSpeedKmh,
                  shopHpBonus: shopBonuses.bonusHp,
                  mapId: this.mapId,
                  steeringSensitivity: effectiveSensitivity,
                  drivingAssist: this.settings.gameplay.drivingAssist,
                  absEnabled: this.settings.gameplay.absEnabled,
                  extremePhysics: this.settings.gameplay.extremePhysics,
                  collisionEnabled: this.settings.gameplay.collisionEnabled,
                  cruiseTargetKmh: this.cruiseTargetKmh,
                  obstacles: worldObs,
                  gravityScale: this.adminState.enabled ? this.adminGravityScale : null,
                  godMode: this.adminState.enabled && this.adminGodMode,
                  nitroLevel: getVehicleUpgrades(this.vehicleUpgradesMap, this.selectedVehicleId).nitroLevel,
                  speedUpgradePct: getStatUpgradeBonusPct(
                    getVehicleUpgrades(this.vehicleUpgradesMap, this.selectedVehicleId).speedLevel,
                  ),
                  steeringUpgradePct: getStatUpgradeBonusPct(
                    getVehicleUpgrades(this.vehicleUpgradesMap, this.selectedVehicleId).steeringLevel,
                  ),
                  hpUpgradePct: getStatUpgradeBonusPct(
                    getVehicleUpgrades(this.vehicleUpgradesMap, this.selectedVehicleId).hpLevel,
                  ),
                },
                stepVehiclePhysics,
              );
              if (this.adminState.enabled && this.adminGodMode) {
                this.vehicleState.nitroEnergy = 100;
              }
            }
            if (duelRace && duelRace.started && !duelRace.finished) {
              this.modeTracker.elapsed = duelRace.elapsedSec;
            }
          }

          // Light Speed Road Surge Override (strictly authorized & manual throttle driven)
          // Caps world streaming speed at 2,500,000 km/h (MAX_FAST_LOAD_MS = 694,444 m/s) for lag-free motion
          // while displaying authentic km/s telemetry up to 300,000 km/s (1,080,000,000 km/h).
          if (this.lightSpeedRuntime.active && this.lightSpeedRuntime.currentSpeedKms > 0.5 && envDt > 0.0001) {
            const lsSpeedMs = this.lightSpeedRuntime.currentSpeedKms * 1000;
            const prevVisMs = this.vehicleState.speedMs;
            const targetWorldMs = Math.min(
              MAX_FAST_LOAD_MS,
              this.lightSpeedRuntime.currentSpeedKms * 2.315,
            );
            if (this.mapId === 'cosmic_frontier' && !inputs.left && !inputs.right) {
              const targetX = getCosmicRoadCenterX(this.vehicleState.z);
              const roadYaw = getCosmicRoadTangentHeading(this.vehicleState.z);
              const facingSign = Math.cos(this.vehicleState.heading - roadYaw) >= 0 ? 0 : Math.PI;
              const desiredYaw = roadYaw + facingSign;
              const yawDiff = Math.atan2(
                Math.sin(desiredYaw - this.vehicleState.heading),
                Math.cos(desiredYaw - this.vehicleState.heading),
              );
              this.vehicleState.heading += yawDiff * Math.min(1, envDt * 12);
              this.vehicleState.x += (targetX - this.vehicleState.x) * Math.min(1, envDt * 6);
            }
            const fX = -Math.sin(this.vehicleState.heading);
            const fZ = -Math.cos(this.vehicleState.heading);
            const extraWorldStepM = Math.max(0, (targetWorldMs - prevVisMs) * envDt);
            this.vehicleState.x += fX * extraWorldStepM;
            this.vehicleState.z += fZ * extraWorldStepM;
            const gY =
              this.mapId === 'cosmic_frontier'
                ? getCosmicDeckElevation(this.vehicleState.z)
                : getGroundHeight(this.vehicleState.x, this.vehicleState.z, this.mapId);
            if (this.vehicleState.y < gY || this.vehicleState.grounded) {
              this.vehicleState.y = gY;
            }
            this.vehicleState.vx = fX * targetWorldMs;
            this.vehicleState.vz = fZ * targetWorldMs;
            this.vehicleState.forwardSpeedMs = lsSpeedMs;
            this.vehicleState.speedMs = lsSpeedMs;
            this.vehicleState.speedKmh = this.lightSpeedRuntime.currentSpeedKms * 3600;
            this.vehicleState.topSpeedReachedKmh = Math.max(
              this.vehicleState.topSpeedReachedKmh,
              Math.min(LIGHT_SPEED_KMH, this.vehicleState.speedKmh),
            );
            this.vehicleState.isSupersonic = true;
            this.vehicleState.nitroActive = true;
            this.vehicleState.distanceMeters += Math.max(0, (lsSpeedMs - prevVisMs) * envDt);
          }

          // Cosmic Frontier Boost Pads, Teleportation Portals, Low-Gravity & Energy Tunnels
          if (this.cosmicPortalCooldown > 0) {
            this.cosmicPortalCooldown = Math.max(0, this.cosmicPortalCooldown - dt);
          }
          if (this.mapId === 'cosmic_frontier') {
            const v = this.vehicleState;
            const lowGrav = queryCosmicLowGravity(v.x, v.z);
            const inTunnel = isInsideCosmicEnergyTunnel(v.z);
            let boostActive = false;
            let nextFlash = Math.max(0, this.cosmicZoneTelemetry.portalFlash - dt * 1.8);

            if (envDt > 0.0001) {
              const boostHit = queryCosmicBoostPad(v.x, v.z);
              if (boostHit.hit) {
                boostActive = true;
                const boostMs = Math.max(v.speedMs + 45, boostHit.boostSpeedMs);
                const fx = -Math.sin(v.heading);
                const fz = -Math.cos(v.heading);
                v.vx = fx * boostMs;
                v.vz = fz * boostMs;
                v.speedMs = boostMs;
                v.speedKmh = boostMs * 3.6;
                v.nitroEnergy = Math.min(100, v.nitroEnergy + 18);
                this.audio.playCosmicBoostSfx();
              }

              if (this.cosmicPortalCooldown <= 0) {
                const portalHit = queryCosmicPortal(v.x, v.z);
                if (portalHit.hit) {
                  this.cosmicPortalCooldown = 1.6;
                  nextFlash = 1.0;
                  const keepSpd = Math.max(v.speedMs, 95);
                  v.x = portalHit.targetX;
                  v.y = portalHit.targetY;
                  v.z = portalHit.targetZ;
                  v.heading = portalHit.targetHeading;
                  v.vx = -Math.sin(portalHit.targetHeading) * keepSpd;
                  v.vz = -Math.cos(portalHit.targetHeading) * keepSpd;
                  v.distanceMeters += 640;
                  this.audio.playCosmicPortalSfx();
                }
              }
            }

            this.cosmicZoneTelemetry = {
              inLowGravity: lowGrav.inLowGravity,
              gravityFactor: lowGrav.gravityFactor,
              boostPadActive: boostActive,
              portalFlash: nextFlash,
              inEnergyTunnel: inTunnel,
            };
          } else {
            this.cosmicZoneTelemetry = {
              inLowGravity: false,
              gravityFactor: 1,
              boostPadActive: false,
              portalFlash: 0,
              inEnergyTunnel: false,
            };
          }

          if (envDt > 0.0001 && this.timerAutopilot.active) {
            const deltaM = Math.max(0, this.vehicleState.distanceMeters - prevDistMeters);
            this.timerAutopilot.elapsedSec += envDt;
            this.timerAutopilot.coveredMeters += deltaM;
            if (
              this.timerAutopilot.coveredMeters >= this.timerAutopilot.targetKm * 1000 ||
              this.timerAutopilot.elapsedSec >= this.timerAutopilot.targetDurationSec
            ) {
              this.timerAutopilot.active = false;
              this.timerAutopilot.completed = true;
              this.cruiseTargetKmh = 0;
              this.audio.playUiClick(980);
              this.pushHudSnapshot(true);
            }
          }

          const justLandedHard =
            envDt > 0.0001 &&
            !wasGrounded &&
            this.vehicleState.grounded &&
            this.vehicleState.collisionImpulse > 3.5;
          if (justLandedHard) {
            this.cameraCtrl.addTrauma(
              Math.min(0.45, this.vehicleState.collisionImpulse * 0.045),
            );
            this.weather.spawnPassingWindDust(
              this.vehicleState.x,
              this.vehicleState.y + 0.35,
              this.vehicleState.z,
              this.vehicleState.heading,
              14,
              this.vehicleState.surface === 'gravel' || this.vehicleState.surface === 'mountain'
                ? 0xb49675
                : 0xd4d4d8,
            );
          }

          const airLowToGround =
            (this.selectedVehicleId !== 'helicopter' && this.selectedVehicleId !== 'nasa_x43') ||
            (this.selectedVehicleId === 'helicopter'
              ? (this.vehicleState.helicopter?.altitudeAglM ?? 0) <= 2.2
              : (this.vehicleState.aircraft?.altitudeAglM ?? 0) <= 2.2);
          const npcImpulse =
            envDt > 0.0001 && airLowToGround
              ? resolveNpcCollisions(
                  this.vehicleState,
                  trafficBodies,
                  spec.weightKg,
                  this.adminState.enabled,
                  this.settings.gameplay.collisionEnabled,
                )
              : 0;
          this.traffic.syncMeshes(
            this.settings.performance.trafficDensity,
            this.mapId,
            activeX,
            activeZ,
            envDt,
          );

          const totalImpact = Math.max(this.vehicleState.collisionImpulse, npcImpulse);
          if (envDt > 0.0001 && totalImpact > 6) {
            this.cameraCtrl.addTrauma(Math.min(0.9, totalImpact / 35));
            this.damageFlash = 1.0;
          }
          if (envDt > 0.0001) {
            this.damageFlash = Math.max(0, this.damageFlash - envDt * 2.5);
          }

          const challenge = stepGameMode(this.modeTracker, this.vehicleState, envDt, this.mapId);
          this.lastCheckpointX = challenge.checkpointX;
          this.lastCheckpointZ = challenge.checkpointZ;

          const mpRaceNow = this.mpClient.getRaceState();
          const localMpName = this.mpClient.getUiState().playerName || 'Bạn';

          if (this.aiCircuitRace && envDt > 0.0001) {
            const mpWaiting = Boolean(mpRaceNow && mpRaceNow.active && !mpRaceNow.started);
            if (!mpWaiting) {
              stepAiCircuitRace(
                this.aiCircuitRace,
                this.vehicleState.x,
                this.vehicleState.z,
                this.vehicleState.speedKmh,
                localMpName,
                envDt,
              );
            }
            this.ensureAiCarPool(this.aiCircuitRace.bots.length);
            for (let b = 0; b < this.aiCircuitRace.bots.length; b++) {
              this.syncAiCarEntityMesh(this.aiCarPool[b], this.aiCircuitRace.bots[b]);
            }
            if (mpRaceNow && mpRaceNow.mode === 'ai_circuit_race') {
              if (this.aiCircuitRace.playerFinished && !this.mpRaceClaimSent && !mpRaceNow.finished) {
                this.mpRaceClaimSent = true;
                this.mpClient.reportRaceFinish();
              }
            } else if (this.aiCircuitRace.finished) {
              const won = this.aiCircuitRace.playerFinished && this.aiCircuitRace.winnerName === localMpName;
              this.modeTracker.completed = won;
              this.modeTracker.failed = !won;
              this.modeTracker.resultSummary = won
                ? `Bạn đã về nhất 5 Lap trước 5 AI trong ${this.aiCircuitRace.elapsedSec.toFixed(2)}s!`
                : `${this.aiCircuitRace.winnerName} đã hoàn thành 5 Lap trước bạn!`;
              this.audio.playUiClick(won ? 1040 : 420);
              this.screen = 'gameover';
              document.body.dataset.state = 'gameover';
              this.callbacks.onScreenChange?.('gameover');
              this.pushHudSnapshot(true);
            }
          } else if (this.pursuitState && envDt > 0.0001) {
            stepPursuitState(
              this.pursuitState,
              this.vehicleState.x,
              this.vehicleState.z,
              this.vehicleState.speedMs,
              envDt,
            );
            this.ensureAiCarPool(1);
            this.syncAiCarEntityMesh(this.aiCarPool[0], this.pursuitState.aiOpponent);
            if (this.pursuitState.finished) {
              const won = Boolean(this.pursuitState.playerWon);
              this.modeTracker.completed = won;
              this.modeTracker.failed = !won;
              this.modeTracker.resultSummary =
                this.pursuitState.resultReason || (won ? 'Chiến thắng Rượt Đuổi!' : 'Thất bại!');
              this.audio.playUiClick(won ? 1040 : 420);
              this.screen = 'gameover';
              document.body.dataset.state = 'gameover';
              this.callbacks.onScreenChange?.('gameover');
              this.pushHudSnapshot(true);
            }
          } else if (
            envDt > 0.0001 &&
            (challenge.completed || challenge.failed) &&
            this.modeTracker.mode !== 'free_drive' &&
            this.modeTracker.mode !== 'duel_100km' &&
            this.modeTracker.mode !== 'ai_circuit_race' &&
            this.modeTracker.mode !== 'pursuit_chase'
          ) {
            this.screen = 'gameover';
            document.body.dataset.state = 'gameover';
            this.callbacks.onScreenChange?.('gameover');
            this.pushHudSnapshot(true);
          }

          this.syncCarTransform(envDt);
          this.pedestrians.update(this.vehicleState, envDt, this.mapId, this.spaceTravelRuntime.active);
          if (!this.replay.isPlaying()) {
            this.replay.recordFrame(this.vehicleState, dt);
          } else {
            const rf = this.replay.stepPlayback(dt);
            if (rf && this.carHandles) {
              this.carHandles.root.position.set(rf.x, rf.y, rf.z);
              this.carHandles.root.rotation.set(rf.bodyPitch, rf.heading, rf.bodyRoll);
            }
          }
          // Multi-milestone Sonic Boom 3D stacked shockwave layers (max 3) + approaching distant air barrier
          const sbRes = evaluateSonicMilestones(
            this.sonicBoomState,
            this.vehicleState.speedKmh,
            this.settings.gameplay.supersonicAirFxEnabled !== false,
          );
          this.sonicBoomState = sbRes.state;
          if (sbRes.triggered) {
            this.sonicBoomFlash = 1.0;
            const machLabel = sbRes.milestoneKmh === 1235
              ? 'MACH 1'
              : `${(sbRes.milestoneKmh / 1000).toFixed(0)}K KM/H`;
            this.lastSonicBoomLabel = `SONIC BOOM · ${machLabel} (${Math.round(this.vehicleState.speedKmh).toLocaleString()} km/h)`;
            this.lastSonicBoomTimer = 2.6;
            const fwdX = -Math.sin(this.vehicleState.heading);
            const fwdZ = -Math.cos(this.vehicleState.heading);
            this.sonicBoomFx.trigger(
              this.vehicleState.x + fwdX * 1.4,
              this.vehicleState.y + 0.9,
              this.vehicleState.z + fwdZ * 1.4,
              this.vehicleState.heading,
              sbRes.tier,
            );
            // Sonic Boom shockwave knocks all NPCs and traffic within 6m off the road!
            this.traffic.applySonicBoomShockwave(this.vehicleState.x, this.vehicleState.z, 6.0);
            this.pedestrians.applySonicBoomShockwave(this.vehicleState.x, this.vehicleState.z, 6.0);
          }
          this.sonicBoomFx.update(
            dt,
            this.vehicleState.x,
            this.vehicleState.y + 0.9,
            this.vehicleState.z,
            this.vehicleState.heading,
            sbRes.approachProgress,
          );
          if (this.sonicBoomFlash > 0) {
            this.sonicBoomFlash = Math.max(0, this.sonicBoomFlash - dt * 1.4);
          }
          // Speed Force activation sound for The Flash
          const sfNow = Boolean(this.vehicleState.speedForceActive);
          if (sfNow && !this.prevSpeedForceActive) {
            this.audio.playSpeedForceTrigger();
          }
          this.prevSpeedForceActive = sfNow;

          this.weather.update(
            this.vehicleState,
            envDt,
            this.perf.getReport().adaptiveEffectsTier,
            this.adminState.enabled,
            this.mapId,
          );
          this.audio.update(
            this.vehicleState,
            spec.maxRpm,
            true,
            this.adminState.enabled,
            dt,
            false,
            this.selectedVehicleId,
            this.settings.gameplay.supersonicAirFxEnabled,
            this.worldTimeScale,
          );
        }

        this.spaceRenderer.updateEnvironment({
          activeMap: this.mapId,
          spaceMode: false,
          playerX: activeX,
          playerY: this.vehicleState.y,
          playerZ: activeZ,
          spaceCoordsKm: this.spaceTravelRuntime.coordsKm,
          elapsed: this.elapsed,
        });
        this.spaceRenderer.updateLightSpeedFx({
          active: this.lightSpeedRuntime.active,
          stage: this.lightSpeedRuntime.stage,
          stageProgress: lsTelemetry.stageProgress,
          vehicle: this.vehicleState,
          dt,
          elapsed: this.elapsed,
          reduceEffects: this.settings.performance.reduceVisualEffects,
          speedKms: this.lightSpeedRuntime.currentSpeedKms,
        });
        if (this.frameCounter % 3 === 0) {
          this.audio.updateCosmicMusicLayer(
            this.mapId === 'cosmic_frontier',
            this.cosmicZoneTelemetry.inEnergyTunnel,
            this.cosmicZoneTelemetry.inLowGravity,
            dt * 3,
          );

          this.audio.updateCaveAcoustics(
            this.mapId === 'endless_cave',
            this.mapId === 'endless_cave' ? getCaveSectionInfo(activeZ).cavernFactor : 0,
            this.isWalking ? 0 : this.vehicleState.speedKmh,
          );

          // Spatial NPC traffic audio around active player (throttled ~20 Hz for lower CPU overhead)
          const listenerX = this.isWalking ? this.characterState.x : this.vehicleState.x;
          const listenerZ = this.isWalking ? this.characterState.z : this.vehicleState.z;
          const npcSample = this.traffic.getNearestTrafficAudioSample(
            listenerX,
            listenerZ,
            this.settings.performance.trafficDensity,
            this.mapId,
          );
          this.audio.updateNpcTrafficAudio(
            npcSample.distM,
            npcSample.speedMs,
            npcSample.closingMs,
            this.worldTimeScale > 0.001,
            dt * 3,
            npcSample.isSupercar,
          );
        }

        // Speed Visualization Model Library + Mach 1+ Passing Events
        const passingEvents = this.modelVisualizer.update(
          envDt,
          this.envElapsed,
          this.vehicleState.x,
          this.vehicleState.z,
          null,
          this.mapId,
        );

        const airFxAllowed = this.settings.gameplay.supersonicAirFxEnabled !== false;
        for (let i = 0; i < passingEvents.length; i++) {
          const ev = passingEvents[i];
          if (ev.target === 'player') {
            if (airFxAllowed) {
              this.weather.spawnPassingWindDust(
                ev.worldX,
                ev.worldY,
                ev.worldZ,
                ev.dirX,
                ev.dirZ,
                ev.speedKmh,
              );
            }
            if (ev.isSupersonic) {
              if (airFxAllowed) {
                this.audio.playPassingSonicBoom(ev.speedKmh, ev.lateralDistM);
                this.passingShock = 1.0;
                this.cameraCtrl.addTrauma(
                  Math.min(0.65, 0.25 + Math.log10(ev.speedKmh / 1200) * 0.14),
                );
                this.lastSonicBoomLabel = `${ev.modelName} · ${ev.speedKmh.toLocaleString()} km/h (Mach ${(ev.speedKmh / 1235).toFixed(1)})`;
                this.lastSonicBoomTimer = 2.6;
              }
            } else {
              if (airFxAllowed) {
                this.audio.playWindPassBy(ev.speedKmh, ev.lateralDistM);
              }
              if (ev.speedKmh >= 140) {
                this.cameraCtrl.addTrauma(Math.min(0.14, ev.speedKmh / 9000));
              }
            }
          }
        }

        if (this.samSetCutsceneTimer > 0 && envDt > 0.0001) {
          this.samSetCutsceneTimer = Math.max(0, this.samSetCutsceneTimer - envDt);
        }

        this.audio.updateSamSetAudio(
          this.screen === 'playing' &&
            !this.isWalking &&
            (this.selectedVehicleId === 'sam_set' || this.selectedVehicleId === 'the_flash') &&
            this.worldTimeScale > 0.001,
          this.vehicleState.speedKmh,
          dt,
        );

        if (this.samSetCutsceneTimer > 0 && this.selectedVehicleId === 'sam_set' && !this.isWalking) {
          const tNorm = 1 - this.samSetCutsceneTimer / this.samSetCutsceneDuration;
          this.cameraCtrl.updateSamSetCutscene(this.camera, this.vehicleState, tNorm);
        } else if (this.isWalking) {
          this.cameraCtrl.updateWalking(this.camera, this.characterState, dt, this.mapId);
        } else if (this.selectedVehicleId === 'helicopter') {
          this.cameraCtrl.updateHelicopterGameplay(
            this.camera,
            this.vehicleState,
            dt,
            this.settings.gameplay.cameraSensitivity,
            this.adminState.enabled,
            this.mapId,
          );
        } else if (this.selectedVehicleId === 'nasa_x43') {
          this.cameraCtrl.updateAircraftGameplay(
            this.camera,
            this.vehicleState,
            dt,
            this.settings.gameplay.cameraSensitivity,
            this.adminState.enabled,
            this.mapId,
          );
        } else {
          this.cameraCtrl.updateGameplay(
            this.camera,
            this.vehicleState,
            dt,
            this.settings.gameplay.cameraSensitivity,
            this.adminState.enabled,
            this.mapId,
            this.settings.gameplay.dynamicDrift,
          );
        }
        }

        if (this.mpClient.isConnectedInRoom()) {
          const mergedIn = this.getMergedInputs();
          const v = this.vehicleState;
          const samCutActive =
            this.samSetCutsceneTimer > 0 && this.selectedVehicleId === 'sam_set' && !this.isWalking;
          const totalKmNow = Number((v.distanceMeters / 1000).toFixed(2));
          const achRank = getAchievementState(totalKmNow).activeTier?.name ?? this.rankName;
          this.mpClient.sendLocalState({
            mapId: this.mapId,
            vehicleId: this.selectedVehicleId,
            customization: this.customization,
            rankName: achRank,
            x: v.x,
            y: v.y,
            z: v.z,
            vx: v.vx,
            vz: v.vz,
            heading: v.heading,
            pitch: v.bodyPitch,
            roll: v.bodyRoll,
            airPitch: v.airPitch ?? 0,
            airRoll: v.airRoll ?? 0,
            steerAngle: v.steerAngle,
            wheelRotation: v.wheelRotation,
            speedKmh: v.speedKmh,
            braking: v.brakeAmount > 0.2 || mergedIn.reverse || (mergedIn.handbrake && v.speedKmh > 5),
            nitroActive: v.nitroActive,
            headlights: this.weather.isNight(),
            isWalking: this.isWalking,
            samSetCutsceneActive: samCutActive,
            samSetCutsceneProgress: samCutActive
              ? 1 - this.samSetCutsceneTimer / this.samSetCutsceneDuration
              : 0,
            lightSpeedActive: this.lightSpeedRuntime.active,
            spaceMode: this.spaceTravelRuntime.active,
            spaceDest: this.spaceTravelRuntime.destination,
            spaceCoordsKm: this.spaceTravelRuntime.coordsKm,
          });
        }
        this.syncRemotePlayers();

        physicsMs = performance.now() - pStart;
      } else if (
        (this.screen === 'paused' || this.screen === 'gameover') &&
        this.showcaseMode !== 'garage'
      ) {
        if (this.mpClient.isConnectedInRoom()) {
          this.syncRemotePlayers();
        }
        if (this.frameCounter % 6 === 0) {
          this.audio.updateNpcTrafficAudio(999, 0, 0, false, dt * 6, false);
          this.audio.update(
            this.vehicleState,
            VEHICLES[this.selectedVehicleId].maxRpm,
            false,
            this.adminState.enabled,
            dt * 6,
            false,
            this.selectedVehicleId,
          );
        }
      } else {
        if (this.showcaseMode === 'garage' && this.garageShowroomActive) {
          const reveal = this.garageShowroom.update(
            dt,
            this.vehicleState.x,
            this.vehicleState.y,
            this.vehicleState.z,
            this.garageAutoRotateEnabled && !this.cameraCtrl.isOrbiting,
            this.getGaragePlatformScale(),
          );
          this.garageRevealScale = reveal.revealScale;
          this.garageRevealLiftY = reveal.revealLiftY;
          this.syncCarTransform(dt);

          const isSpecialCompact =
            this.selectedVehicleId === 'super_human' ||
            this.selectedVehicleId === 'sam_set' ||
            this.selectedVehicleId === 'the_flash';
          const isHeli = this.selectedVehicleId === 'helicopter';
          const isJet = this.selectedVehicleId === 'nasa_x43';
          const isMoto = this.selectedVehicleId === 'motohyper';
          const isLandscapeWide = window.innerWidth >= 768 && window.innerWidth > window.innerHeight;
          const shiftX = this.garagePanoramic || !isLandscapeWide ? 0 : 0.165;
          const baseRadius = isHeli
            ? 12.2
            : isJet
              ? 8.8
              : isMoto
                ? 5.2
                : isSpecialCompact
                  ? 4.6
                  : 6.85;
          const radius = this.garagePanoramic ? baseRadius * 0.9 : baseRadius * (isLandscapeWide ? 1.12 : 1.06);
          const height = isHeli
            ? 3.7
            : isJet
              ? 2.35
              : isSpecialCompact
                ? 1.5
                : 1.85;

          this.cameraCtrl.updateShowcase(
            this.camera,
            this.vehicleState.x,
            this.vehicleState.y,
            this.vehicleState.z,
            dt,
            radius,
            height,
            {
              viewportShiftX: shiftX,
              allowAutoOrbit: false,
              viewportWidth: this.container.clientWidth || window.innerWidth,
              viewportHeight: this.container.clientHeight || window.innerHeight,
            },
          );
        } else {
          // Showcase (Title) - run world streaming only intermittently
          if (this.frameCounter % 15 === 1) {
            this.world.update(
              this.vehicleState.x,
              this.vehicleState.z,
              this.settings.performance.viewDistance,
              undefined,
              undefined,
              this.elapsed,
            );
          }
          this.syncCarTransform(dt);
          this.spaceRenderer.updateEnvironment({
            activeMap: this.mapId,
            spaceMode: false,
            playerX: this.vehicleState.x,
            playerY: this.vehicleState.y,
            playerZ: this.vehicleState.z,
            spaceCoordsKm: this.spaceTravelRuntime.coordsKm,
            elapsed: this.elapsed,
          });
          if (this.mpClient.isConnectedInRoom()) {
            this.syncRemotePlayers();
          }
          this.weather.update(
            this.vehicleState,
            dt,
            this.settings.performance.effectsQuality,
            this.adminState.enabled,
            this.mapId,
          );
          if (this.showcaseMode === 'title') {
            const isHeli = this.selectedVehicleId === 'helicopter';
            const isJet = this.selectedVehicleId === 'nasa_x43';
            const radius = isHeli ? 11.2 : isJet ? 7.8 : 6.4;
            const height = isHeli ? 3.6 : 2.0;
            this.cameraCtrl.updateShowcase(
              this.camera,
              this.vehicleState.x,
              this.vehicleState.y,
              this.vehicleState.z,
              dt,
              radius,
              height,
            );
          }
        }
        if (this.frameCounter % 6 === 0) {
          this.audio.updateNpcTrafficAudio(999, 0, 0, false, dt * 6, false);
          this.audio.update(
            this.vehicleState,
            VEHICLES[this.selectedVehicleId].maxRpm,
            false,
            this.adminState.enabled,
            dt * 6,
            false,
            this.selectedVehicleId,
          );
        }
      }

      const nearFrontier = isDeepFrontier(this.vehicleState.x, this.vehicleState.z);
      if (nearFrontier !== this.lastDeepFrontierState) {
        this.syncUltraAndGraphicsState();
      }

      this.perf.recordFrame(rawDt, this.settings.performance, this.isSoftwareGl, physicsMs);
      const perfReport = this.perf.getReport();
      if (this.screen === 'playing' && perfReport.fps > 1) {
        if (perfReport.fps < this.minFpsSample) this.minFpsSample = perfReport.fps;
        this.fpsSum += perfReport.fps;
        this.fpsSampleCount += 1;
      }
      // Respect the user's resolutionScale honestly! Only auto-downscale if the user explicitly picks Performance dynamic mode.
      const allowAdaptiveDownscale =
        this.settings.performance.preset !== 'ultra' &&
        this.settings.performance.dynamicQualityMode === 'performance';
      if (
        !this.isSoftwareGl &&
        allowAdaptiveDownscale &&
        Math.abs(perfReport.adaptiveScale - this.lastAdaptiveScale) >= 0.08
      ) {
        this.lastAdaptiveScale = perfReport.adaptiveScale;
        const baseDpr = this.computeTargetDpr();
        const scaleRatio =
          this.settings.performance.resolutionScale > 0.01
            ? Math.min(1.0, perfReport.adaptiveScale / this.settings.performance.resolutionScale)
            : 1.0;
        const nextDpr = Math.max(0.8, baseDpr * scaleRatio);
        if (Math.abs(nextDpr - this.currentPixelRatio) >= 0.04) {
          this.currentPixelRatio = nextDpr;
          this.renderer.setPixelRatio(nextDpr);
          if (this.ultraPost.isActive()) {
            const cw = Math.max(2, this.container.clientWidth);
            const ch = Math.max(2, this.container.clientHeight);
            const effAdaptive = resolveEffectiveGraphicsConfig(
              this.settings.performance,
              this.isMobileGpu(),
            );
            this.ultraPost.configure({
              enabled: true,
              isSoftwareGl: false,
              qualityScale: getUltraQualityFactor(
                this.settings.performance.preset,
                this.adminState.enabled,
              ),
              width: cw,
              height: ch,
              dpr: nextDpr,
              bloomIntensity: this.settings.performance.bloomIntensity ?? 0.45,
              shaderPreset: this.settings.performance.shaderPreset ?? 'cinematic',
              volumetricRays: effAdaptive.volumetric.enabled && this.settings.performance.volumetricRays !== false,
              volumetricIntensity: effAdaptive.volumetric.intensity,
              volumetricSamples: effAdaptive.volumetric.samples,
              fogDiffusion: effAdaptive.volumetric.fogDiffusion,
              ssrStrength: effAdaptive.ssr.strength,
              ssrQualityLevel: effAdaptive.ssr.level,
              chromaticAberration: Boolean(this.settings.performance.chromaticAberration),
              sharpeningLevel: this.settings.performance.sharpeningLevel ?? 0.35,
              textureSharpMult: effAdaptive.texture.sharpenMult,
              motionBlur: effAdaptive.motionBlurEnabled,
              motionBlurMult: effAdaptive.motionBlurMult,
            });
          }
        }
      }

      const isMovingForShadow =
        this.screen === 'playing' && (Math.abs(this.vehicleState.speedMs) > 0.5 || this.isWalking);
      const skipShadowAtHyper =
        this.spaceTravelRuntime.active ||
        this.lightSpeedRuntime.currentSpeedKms > 5000 ||
        this.settings.performance.preset === 'low' ||
        this.settings.performance.preset === 'super_optimized';
      const shadowInterval = isMovingForShadow ? 40 : 80;
      if (
        !skipShadowAtHyper &&
        this.renderer.shadowMap.enabled &&
        (this.frameCounter % shadowInterval === 0 || this.frameCounter <= 2)
      ) {
        this.renderer.shadowMap.needsUpdate = true;
      }

      const skipPausedRender =
        (this.screen === 'paused' || this.screen === 'gameover') &&
        this.frameCounter % 3 !== 0 &&
        this.frameCounter > 2;
      if (!skipPausedRender) {
        if (this.ultraPost.isActive()) {
          try {
            const sunVis = this.weather.getSunScreenUv(this.camera, this.sunScreenUv);
            const speedNorm = this.adminState.enabled
              ? Math.min(1, Math.log10(1 + this.vehicleState.speedKmh / 120) / 3.2)
              : Math.min(1, this.vehicleState.speedKmh / 480);
            this.ultraPost.render(
              this.elapsed,
              speedNorm,
              this.sunScreenUv,
              sunVis,
              Boolean(this.vehicleState.underwater),
              this.passingShock,
            );
          } catch (postErr) {
            console.error('Ultra post-processing fallback:', postErr);
            this.renderer.render(this.scene, this.camera);
          }
        } else {
          this.renderer.render(this.scene, this.camera);
        }
      }

      if (this.screen === 'playing' && now - this.lastHudPush >= 125) {
        this.lastHudPush = now;
        this.pushHudSnapshot(false);
      }
      } catch (err) {
        console.error('GameEngine tick error:', err);
      } finally {
        if (!this.disposed) {
          if (this.isSoftwareGl) {
            this.scheduleSoftwareGlNextFrame(() => {
              if (!this.disposed) {
                this.frameId = requestAnimationFrame(tick);
              }
            });
          } else {
            this.frameId = requestAnimationFrame(tick);
          }
        }
      }
    };

    this.loopTickFn = tick;
    this.frameId = requestAnimationFrame(tick);
  }

  private scheduleSoftwareGlNextFrame(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext | null;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private pushHudSnapshot(force: boolean): void {
    if (!force && this.disposed) return;
    const v = this.vehicleState;
    const spec = VEHICLES[this.selectedVehicleId];
    const activeX = this.isWalking ? this.characterState.x : v.x;
    const activeZ = this.isWalking ? this.characterState.z : v.z;
    const zone = getZoneAt(activeX, activeZ, this.mapId);
    const perf = this.perf.getReport();
    const challenge = stepGameMode(this.modeTracker, v, 0, this.mapId);
    const distanceToCarM = Math.hypot(
      this.characterState.x - v.x,
      this.characterState.z - v.z,
    );

    const roadCtx = detectStraightRoadContext(
      activeX,
      activeZ,
      this.isWalking ? this.characterState.yaw : v.heading,
      this.mapId,
    );
    const adminMaxSpeedKmh = getEffectiveMaxSpeedKmh(
      spec.maxSpeedKmh,
      true,
      this.adminState.speedTier,
      this.selectedVehicleId,
    );
    const activeModels = this.modelVisualizer.getActiveSummaries(activeX, activeZ);
    const mpUi = this.mpClient.getUiState();
    const shopBonuses = computeShopUpgradeBonuses(this.ownedShopItems);
    const canExitForm =
      this.selectedVehicleId !== 'super_human' &&
      this.selectedVehicleId !== 'sam_set' &&
      this.selectedVehicleId !== 'the_flash';

    this.callbacks.onHudUpdate({
      screen: this.screen,
      mapId: this.mapId,
      speedKmh: Math.round(v.speedKmh),
      speedMs: Number(v.speedMs.toFixed(2)),
      rpm: Math.round(v.rpm),
      maxRpm: spec.maxRpm,
      gear: v.gear,
      horsepower: v.activeHorsepower,
      nitroEnergy: Math.round(v.nitroEnergy),
      nitroActive: v.nitroActive,
      nitroLevel: getVehicleUpgrades(this.vehicleUpgradesMap, this.selectedVehicleId).nitroLevel,
      nitroRawEnergy: Math.round(
        (v.nitroEnergy / 100) *
          getNitroLevelStats(
            getVehicleUpgrades(this.vehicleUpgradesMap, this.selectedVehicleId).nitroLevel,
          ).maxEnergy,
      ),
      nitroMaxEnergy: getNitroLevelStats(
        getVehicleUpgrades(this.vehicleUpgradesMap, this.selectedVehicleId).nitroLevel,
      ).maxEnergy,
      minimapNearby: (() => {
        const nearby: { x: number; z: number; kind: 'obstacle' | 'traffic' | 'ped' | 'peer' }[] = [];
        const R2 = 220 * 220;
        if (this.mpClient.isConnectedInRoom()) {
          for (const p of this.mpClient.getPeers()) {
            const dx = p.x - activeX;
            const dz = p.z - activeZ;
            if (dx * dx + dz * dz <= R2) {
              nearby.push({ x: dx, z: dz, kind: 'peer' });
            }
          }
        }
        return nearby.slice(0, 24);
      })(),
      distanceKm: Number((v.distanceMeters / 1000).toFixed(2)),
      driftScore: v.driftScore,
      currentDriftChain: v.currentDriftChain,
      isDrifting: v.isDrifting,
      cameraMode: this.cameraCtrl.mode,
      cameraLocked: this.cameraCtrl.cameraLocked,
      uiHidden: this.uiHidden,
      underwater: Boolean(v.underwater),
      graphicsPreset: this.settings.performance.preset,
      ultraScaleFactor: getUltraQualityFactor(
        this.settings.performance.preset,
        this.adminState.enabled,
      ),
      zoneName: zone.name,
      zoneId: zone.id,
      playerX: activeX,
      playerZ: activeZ,
      playerHeading: this.isWalking ? this.characterState.yaw : v.heading,
      adminUnlocked: this.adminState.unlocked,
      adminEnabled: this.adminState.enabled,
      adminPowerBoosted: this.adminState.powerBoosted,
      adminSpeedTier: this.adminState.speedTier,
      adminMaxSpeedKmh,
      fps: perf.fps,
      frameTimeMs: perf.frameTimeMs,
      physicsMs: perf.physicsMs,
      memoryMb: perf.memoryMb,
      challenge,
      topSpeedKmh: Math.round(v.topSpeedReachedKmh),
      damageFlash: this.damageFlash,
      brakingDistanceM: this.modeTracker.lastBrakingDistanceM,
      isSupersonic: v.isSupersonic,
      thermalHeat: v.thermalHeat,
      cruiseTargetKmh: this.cruiseTargetKmh,
      lockedHp: this.lockedHp,
      lockedMaxSpeedKmh: this.lockedMaxSpeedKmh,
      isWalking: this.isWalking,
      canExitVehicle: canExitForm && !this.isWalking && this.screen === 'playing' && v.speedKmh < 1.5,
      canEnterVehicle: this.isWalking && distanceToCarM <= 4.2,
      distanceToCarM: Number(distanceToCarM.toFixed(1)),
      musicStyle: this.settings.audio.musicStyle,
      musicPlaying: this.settings.audio.musicPlaying,
      secretBoostBanner: this.secretBoostBannerTimer > 0,
      zoomLevel: Number(this.cameraCtrl.getZoom().toFixed(2)),
      normalMaxSpeedKmh:
        getEffectiveMaxSpeedKmh(
          spec.maxSpeedKmh,
          false,
          'admin',
          this.selectedVehicleId,
        ) +
        (this.selectedVehicleId === 'sam_set' || this.selectedVehicleId === 'nasa_x43'
          ? 0
          : shopBonuses.bonusSpeedKmh),
      vehicleId: this.selectedVehicleId,
      isAirborne: !v.grounded,
      doorsOpen:
        (this.selectedVehicleId === 'hyperdriver_x14' || this.selectedVehicleId === 'helicopter') &&
        this.doorsOpen &&
        v.speedKmh < 15,
      extremePhysics: this.settings.gameplay.extremePhysics,
      hyperdriverX14Unlocked: this.hyperdriverX14Unlocked,
      timerAutopilot: { ...this.timerAutopilot },
      observer: this.observer.getTelemetry(
        Math.round(v.speedKmh),
        activeModels.length,
        roadCtx.isStraight,
      ),
      activeModels,
      isOnStraightRoad: roadCtx.isStraight,
      lastSonicBoomLabel: this.lastSonicBoomLabel,
      sonicBoomFlash: this.sonicBoomFlash,
      driftCombo: v.driftCombo ?? 1,
      driftDurationSec: Number((v.driftDurationSec ?? 0).toFixed(1)),
      driftAngleDeg: v.driftAngleDeg ?? 0,
      bestDriftScore: v.bestDriftScore ?? 0,
      speedForceActive: Boolean(v.speedForceActive),
      speedForceRemainingSec: Number((v.speedForceRemainingSec ?? 0).toFixed(1)),
      speedForceCooldownSec: Number((v.speedForceCooldownSec ?? 0).toFixed(1)),
      theFlashUnlocked: this.adminState.unlocked,
      drawCalls: this.renderer.info.render.calls,
      activePedestrians: this.pedestrians?.getActiveCount() ?? 0,
      worldObjectCount: this.scene.children.length,
      minFps: this.minFpsSample < 999 ? Math.round(this.minFpsSample) : perf.fps,
      avgFps: this.fpsSampleCount > 0 ? Math.round(this.fpsSum / this.fpsSampleCount) : perf.fps,
      replayRecording: this.replay.isRecording(),
      replayPlaying: this.replay.isPlaying(),
      replayFrameCount: this.replay.getFrameCount(),
      photoModeActive: this.photoModeActive,
      helicopter: v.helicopter ?? {
        ...getHelicopterDefaultTelemetry(),
        engineRunning: this.helicopterRuntime.engineRunning,
        rpmPct: Math.round(this.helicopterRuntime.rpmPct * 10) / 10,
        hoverAssist: this.helicopterRuntime.hoverAssist,
        autoTakeoff: this.helicopterRuntime.autoTakeoff,
        autoLand: this.helicopterRuntime.autoLand,
        hullCondition: this.helicopterRuntime.hullCondition,
      },
      aircraft: v.aircraft ?? {
        ...getAircraftDefaultTelemetry(),
        engineRunning: this.aircraftRuntime.engineRunning,
        throttlePct: Math.round(this.aircraftRuntime.throttlePct),
        stabilityAssist: this.aircraftRuntime.stabilityAssist,
        autoTakeoff: this.aircraftRuntime.autoTakeoff,
        autoLand: this.aircraftRuntime.autoLand,
        landingGearDown: this.aircraftRuntime.landingGearProgress > 0.35,
      },
      superHumanHpStacks: this.adminState.superHumanHpStacks,
      samSetCutsceneActive: this.samSetCutsceneTimer > 0 && this.selectedVehicleId === 'sam_set',
      samSetCutsceneProgress:
        this.samSetCutsceneTimer > 0 && this.selectedVehicleId === 'sam_set'
          ? 1 - this.samSetCutsceneTimer / this.samSetCutsceneDuration
          : 0,
      timeControlUnlocked: this.timeControlUnlocked,
      worldTimeScale: this.worldTimeScale,
      shopSpeedBonusKmh: shopBonuses.bonusSpeedKmh,
      shopHpBonus: shopBonuses.bonusHp,
      lightSpeed: buildLightSpeedTelemetry(this.lightSpeedRuntime),
      spaceTravel: buildSpaceTravelTelemetry(this.spaceTravelRuntime, this.lightSpeedRuntime),
      cosmicZone: { ...this.cosmicZoneTelemetry },
      isAdminVerified: this.adminState.unlocked || Boolean(mpUi.isAdminVerified),
      aiCircuitRace: this.aiCircuitRace
        ? (() => {
            const standingsRes = buildAiRaceStandings(
              this.aiCircuitRace!,
              mpUi.playerName || 'You',
              v.speedKmh,
            );
            return {
              active: this.aiCircuitRace!.active,
              lap: this.aiCircuitRace!.playerLap,
              totalLaps: AI_CIRCUIT_TOTAL_LAPS,
              position: standingsRes.playerPos,
              totalRacers: standingsRes.rows.length,
              speedCapKmh: getAiCircuitPlayerSpeedCapKmh(this.adminState.enabled),
              elapsedSec: this.aiCircuitRace!.elapsedSec,
              finished: this.aiCircuitRace!.finished,
              winnerName: this.aiCircuitRace!.winnerName,
              standings: standingsRes.rows,
            };
          })()
        : null,
      pursuit: this.pursuitState
        ? {
            active: this.pursuitState.active,
            playerRole: this.pursuitState.playerRole,
            targetName: this.pursuitState.aiOpponent.name,
            distanceM: Math.round(this.pursuitState.distanceM * 10) / 10,
            catchHoldSec: Number(this.pursuitState.catchHoldSec.toFixed(2)),
            catchTargetSec: this.pursuitState.catchTargetSec,
            timeRemainingSec: Math.round(this.pursuitState.timeRemainingSec * 10) / 10,
            finished: this.pursuitState.finished,
            playerWon: this.pursuitState.playerWon,
            resultReason: this.pursuitState.resultReason,
          }
        : mpUi.race && mpUi.race.mode === 'pursuit_chase'
          ? (() => {
              const isChaser = Boolean(mpUi.playerId && mpUi.race!.chaserId === mpUi.playerId);
              const targetPeerId = isChaser ? mpUi.race!.runnerId : mpUi.race!.chaserId;
              const targetPeer = mpUi.peers.find((p) => p.id === targetPeerId);
              const distM = targetPeer
                ? Math.hypot(targetPeer.x - activeX, targetPeer.z - activeZ)
                : 0;
              return {
                active: mpUi.race!.active,
                playerRole: isChaser ? ('chaser' as const) : ('runner' as const),
                targetName:
                  (isChaser ? mpUi.race!.runnerName : mpUi.race!.chaserName) || 'Đối thủ',
                distanceM: Math.round(distM * 10) / 10,
                catchHoldSec: Number((mpUi.race!.catchHoldSec ?? 0).toFixed(2)),
                catchTargetSec: mpUi.race!.catchTargetSec ?? 3.0,
                timeRemainingSec: Number((mpUi.race!.timeRemainingSec ?? 90).toFixed(1)),
                finished: mpUi.race!.finished,
                playerWon: mpUi.race!.finished
                  ? mpUi.race!.winnerId === mpUi.playerId
                  : null,
                resultReason: mpUi.race!.finished
                  ? mpUi.race!.winnerId === mpUi.playerId
                    ? 'Chiến thắng!'
                    : `${mpUi.race!.winnerName || 'Đối thủ'} đã thắng!`
                  : null,
              };
            })()
          : null,
      multiplayer: {
        status: mpUi.status,
        connected: mpUi.status === 'connected' && Boolean(mpUi.roomCode),
        connecting: mpUi.status === 'connecting',
        roomCode: mpUi.roomCode,
        roomName: mpUi.roomName,
        isHost: mpUi.isHost,
        playerId: mpUi.playerId,
        playerName: mpUi.playerName,
        avatarId: mpUi.avatarId,
        customAvatarDataUrl: this.customAvatarDataUrl,
        isAdminVerified: Boolean(mpUi.isAdminVerified),
        subnet: mpUi.networkLabel,
        networkLabel: mpUi.networkLabel,
        pingMs: mpUi.latencyMs ?? 0,
        peersCount: mpUi.peers.length,
        peers:
          mpUi.peers.length === 0
            ? GameEngine.EMPTY_MP_PEERS
            : mpUi.peers.map((p) => {
                const distKmExact = computeAstronomicalDistanceKm(
                  {
                    worldX: activeX,
                    worldY: v.y,
                    worldZ: activeZ,
                    spaceMode: this.spaceTravelRuntime.active,
                    spaceCoordsKm: this.spaceTravelRuntime.coordsKm,
                  },
                  {
                    worldX: p.x,
                    worldY: p.y,
                    worldZ: p.z,
                    spaceMode: p.spaceMode,
                    spaceCoordsKm: p.spaceCoordsKm,
                  },
                );
                return {
                  id: p.id,
                  name: p.name,
                  avatarId: (p.avatarId as AvatarId) || 'helmet_gold',
                  customAvatarDataUrl: p.customAvatarDataUrl ?? null,
                  isAdminVerified: Boolean(p.isAdminVerified),
                  rankName: p.rankName || 'Rookie',
                  vehicleId: p.vehicleId,
                  speedKmh: Math.round(p.speedKmh),
                  mapId: p.mapId,
                  distanceM: Math.round(distKmExact * 1000),
                  distanceKmExact: Number(distKmExact.toFixed(2)),
                  spaceMode: Boolean(p.spaceMode),
                  spaceDest: p.spaceDest ?? 'moon',
                };
              }),
        availableRooms: mpUi.availableRooms,
        chatMessages: mpUi.chatMessages,
        race: this.mpClient.getRaceState(),
        error: mpUi.errorMessage,
      },
    });
  }

  public getObserverSettings(): ObserverSettings {
    return { ...this.observer.settings };
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    window.removeEventListener('blur', this.onBlurBound);
    window.removeEventListener('resize', this.onResizeBound);

    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointerdown', this.onPointerDownBound);
    canvas.removeEventListener('pointermove', this.onPointerMoveBound);
    canvas.removeEventListener('pointerup', this.onPointerUpBound);
    canvas.removeEventListener('pointercancel', this.onPointerUpBound);
    canvas.removeEventListener('wheel', this.onWheelBound);
    canvas.removeEventListener('dblclick', this.onDblClickBound);

    for (const aiHandle of this.aiCarPool) {
      this.scene.remove(aiHandle.root);
      aiHandle.dispose();
    }
    this.aiCarPool = [];
    for (const entry of this.remoteCarMap.values()) {
      this.scene.remove(entry.handles.root);
      entry.handles.dispose();
    }
    this.remoteCarMap.clear();
    for (const tag of this.remoteTagMap.values()) {
      tag.root.remove();
    }
    this.remoteTagMap.clear();
    this.remoteTagLayer.remove();
    if (this.duelStartGate) {
      this.scene.remove(this.duelStartGate);
      this.duelStartGate = null;
    }
    if (this.duelFinishGate) {
      this.scene.remove(this.duelFinishGate);
      this.duelFinishGate = null;
    }
    this.mpClient.dispose();

    this.carHandles?.dispose();
    this.characterHandles.dispose();
    this.modelVisualizer.dispose();
    this.observer.dispose();
    this.pedestrians?.dispose();
    this.sonicBoomFx?.dispose();
    this.garageShowroom?.dispose();
    this.world.dispose();
    this.traffic.dispose();
    this.weather.dispose();
    this.spaceRenderer.dispose();
    this.ultraPost.dispose();
    this.audio.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}

declare module './types' {
  interface VehicleDynamicState {
    reverseAmount?: number;
  }
}
