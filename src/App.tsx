import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ShieldAlert, Smartphone, Sparkles, Trophy, Wrench, X } from 'lucide-react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { AdminCommandPanel } from './components/AdminCommandPanel';
import { AuthModal } from './components/AuthModal';
import { CloudLeaderboardModal } from './components/CloudLeaderboardModal';
import { DrivingHud } from './components/DrivingHud';
import { GameModesModal } from './components/GameModesModal';
import { GarageModal } from './components/GarageModal';
import { HudEditorModal } from './components/HudEditorModal';
import { IntroOverlay } from './components/IntroOverlay';
import { LoadingOverlay } from './components/LoadingOverlay';
import { ModelLibraryModal } from './components/ModelLibraryModal';
import { MultiplayerModal } from './components/MultiplayerModal';
import { ChallengeResultModal, PauseModal } from './components/PauseAndResultModals';
import { PhotoModeOverlay } from './components/PhotoModeOverlay';
import { PasswordSetupModal } from './components/PasswordSetupModal';
import { ProfileModal } from './components/ProfileModal';
import { SettingsModal } from './components/SettingsModal';
import { ShopModal } from './components/ShopModal';
import { TitleAnimatedBackground } from './components/TitleAnimatedBackground';
import { TitleScreen } from './components/TitleScreen';
import { WorldMapModal } from './components/WorldMapModal';
import { OfflineIndicator } from './components/PWAInstallButton';
import { auth, testConnection } from './firebase';
import {
  adminSetCloudLightSpeed,
  adminSetUserAdminRole,
  CloudUserProfileData,
  clearAdminAccessCache,
  enqueuePendingCloudSync,
  flushPendingCloudSync,
  formatEmailAuthError,
  formatGoogleAuthError,
  formatPasswordUpdateError,
  hasPasswordProvider,
  heartbeatUserPresence,
  loadCloudProfile,
  registerWithEmail,
  reloadAndCheckEmailVerified,
  saveCloudProfile,
  searchRegisteredUsers,
  sendAccountVerificationEmail,
  sendPasswordReset,
  setOrUpdateAccountPassword,
  signInWithEmail,
  signInWithGoogle,
  signOutGoogle,
  verifyOwnerAdminAccess,
} from './game/cloudSync';
import {
  ADMIN_MAX_SPEED_KMH,
  ADMIN_NUMERIC_ID,
  createInitialAdminState,
  DEFAULT_VEHICLE_MAX_SPEED_KMH,
  grantLocalAdminName,
  isLocalGrantedAdminName,
  loadGrantedAdminNames,
  resolveAdminStateForUser,
  revokeLocalAdminName,
  setAdminModeEnabled,
  shouldResetDataOnAccountSwitch,
  stackSuperHumanHp,
  validateAndRedeemCode,
} from './game/adminSystem';
import { detectNewlyUnlockedAchievement, getAchievementState } from './game/achievements';
import { getAircraftDefaultTelemetry } from './game/aircraftPhysics';
import { AudioManager } from './game/audioManager';
import { GameEngine } from './game/GameEngine';
import { getHelicopterDefaultTelemetry } from './game/helicopterPhysics';
import {
  buildLightSpeedTelemetry,
  buildSpaceTravelTelemetry,
  createInitialLightSpeedRuntime,
  createInitialSpaceTravelRuntime,
} from './game/lightSpeedSystem';
import {
  loadActiveTheme,
  loadCustomizationMap,
  loadEquippedAccessories,
  loadGold,
  loadHyperdriverX14Unlocked,
  loadLocalPlayerProfile,
  loadNitroLevel,
  loadOwnedShopItems,
  loadPlaytimeSeconds,
  loadSelectedMap,
  loadSelectedVehicle,
  loadSettings,
  loadTitleBackground,
  loadTotalDistanceKm,
  loadUnlockedVehicles,
  loadVehicleUpgradesMap,
  LocalPlayerProfile,
  saveActiveTheme,
  saveCustomizationMap,
  saveEquippedAccessories,
  saveGold,
  saveHyperdriverX14Unlocked,
  saveLocalPlayerProfile,
  saveNitroLevel,
  saveOwnedShopItems,
  savePlaytimeSeconds,
  saveSelectedMap,
  saveSelectedVehicle,
  saveSettings,
  saveTitleBackground,
  saveTotalDistanceKm,
  saveUnlockedVehicles,
  saveVehicleUpgradesMap,
} from './game/saveSystem';
import {
  applyVehicleStatUpgrade,
  getVehicleUpgrades,
  VehicleUpgrades,
  VehicleUpgradeStat,
} from './game/vehicleUpgrades';
import {
  applyThemeCssVariables,
  calculateIncrementalGoldEarned,
  ShopItem,
} from './game/shopData';
import {
  AdminSpeedTier,
  AdminState,
  AvatarId,
  ControlInputs,
  EquippedAccessoryId,
  GameModeId,
  GameScreenState,
  GameSettings,
  GarageCameraAngle,
  HudSnapshot,
  MapId,
  MusicStyleId,
  SpaceDestinationId,
  ThemeId,
  TitleBgStyleId,
  VehicleCustomization,
  VehicleStyleId,
} from './game/types';
import { getVehiclePriceGold, isVehicleUnlocked, VEHICLE_LIST, VEHICLES } from './game/vehiclesData';
import { MAPS_META } from './game/worldData';

type SubModal =
  | 'none'
  | 'garage'
  | 'shop'
  | 'profile'
  | 'map'
  | 'modes'
  | 'multiplayer'
  | 'cloud'
  | 'settings';

const INITIAL_HUD: HudSnapshot = {
  screen: 'title',
  mapId: 'horizon_valley',
  speedKmh: 0,
  speedMs: 0,
  rpm: 950,
  maxRpm: 9200,
  gear: 1,
  horsepower: 1280,
  nitroEnergy: 100,
  nitroActive: false,
  distanceKm: 0,
  driftScore: 0,
  currentDriftChain: 0,
  isDrifting: false,
  cameraMode: 'chase',
  zoneName: 'Horizon Grand Highway',
  zoneId: 'highway',
  playerX: 0,
  playerZ: 120,
  playerHeading: 0,
  adminUnlocked: false,
  adminEnabled: false,
  adminPowerBoosted: false,
  adminSpeedTier: 'admin',
  adminMaxSpeedKmh: ADMIN_MAX_SPEED_KMH,
  superHumanHpStacks: 1,
  lockedHp: null,
  lockedMaxSpeedKmh: null,
  samSetCutsceneActive: false,
  samSetCutsceneProgress: 0,
  timeControlUnlocked: false,
  worldTimeScale: 1.0,
  shopSpeedBonusKmh: 0,
  shopHpBonus: 0,
  fps: 60,
  frameTimeMs: 16.6,
  physicsMs: 0,
  memoryMb: null,
  challenge: {
    mode: 'free_drive',
    title: 'Free Drive',
    objective: 'Explore 6 interconnected worlds & 100 km Metropolis',
    progressText: '0.00 km driven',
    timerSeconds: 0,
    targetValue: 0,
    currentValue: 0,
    completed: false,
    failed: false,
    resultSummary: '',
  },
  topSpeedKmh: 0,
  damageFlash: 0,
  brakingDistanceM: null,
  isSupersonic: false,
  thermalHeat: 0,
  cruiseTargetKmh: null,
  isWalking: false,
  canExitVehicle: true,
  canEnterVehicle: false,
  distanceToCarM: 0,
  musicStyle: 'custom_dash',
  musicPlaying: true,
  secretBoostBanner: false,
  zoomLevel: 1,
  normalMaxSpeedKmh: DEFAULT_VEHICLE_MAX_SPEED_KMH,
  timerAutopilot: {
    active: false,
    targetKm: 0,
    targetDurationSec: 0,
    elapsedSec: 0,
    coveredMeters: 0,
    targetSpeedKmh: 0,
    completed: false,
  },
  cameraLocked: false,
  uiHidden: false,
  underwater: false,
  graphicsPreset: 'medium',
  ultraScaleFactor: 1.0,
  observer: {
    active: false,
    observerX: 22,
    observerY: 0,
    observerZ: -220,
    observerHeading: 0,
    passingModelName: null,
    passingModelSpeedKmh: null,
    speedDifferenceKmh: 0,
    activeModelCount: 0,
    isOnStraightRoad: true,
  },
  activeModels: [],
  isOnStraightRoad: true,
  lastSonicBoomLabel: null,
  vehicleId: 'european_hypercar',
  isAirborne: false,
  doorsOpen: false,
  extremePhysics: true,
  hyperdriverX14Unlocked: false,
  helicopter: getHelicopterDefaultTelemetry(),
  aircraft: getAircraftDefaultTelemetry(),
  lightSpeed: buildLightSpeedTelemetry(createInitialLightSpeedRuntime(false)),
  spaceTravel: buildSpaceTravelTelemetry(
    createInitialSpaceTravelRuntime(),
    createInitialLightSpeedRuntime(false),
  ),
  cosmicZone: {
    inLowGravity: false,
    gravityFactor: 1,
    boostPadActive: false,
    portalFlash: 0,
    inEnergyTunnel: false,
  },
  isAdminVerified: false,
  aiCircuitRace: null,
  pursuit: null,
  multiplayer: {
    status: 'disconnected',
    connected: false,
    connecting: false,
    roomCode: null,
    roomName: null,
    isHost: false,
    playerId: null,
    playerName: 'Racer',
    avatarId: 'helmet_gold',
    customAvatarDataUrl: null,
    isAdminVerified: false,
    subnet: 'Global Online',
    networkLabel: 'Global Online',
    pingMs: 0,
    peersCount: 0,
    peers: [],
    availableRooms: [],
    chatMessages: [],
    race: null,
    error: null,
  },
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const autostartFlag =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('autostart') === '1';

  const [selectedMapId, setSelectedMapId] = useState<MapId>(() => loadSelectedMap());
  const [hyperdriverX14Unlocked, setHyperdriverX14Unlocked] = useState<boolean>(() =>
    loadHyperdriverX14Unlocked(),
  );
  const [gold, setGold] = useState<number>(() => loadGold());
  const [totalDistanceKm, setTotalDistanceKm] = useState<number>(() => loadTotalDistanceKm());
  const [unlockedVehicles, setUnlockedVehicles] = useState<VehicleStyleId[]>(() =>
    loadUnlockedVehicles(),
  );
  const [ownedShopItems, setOwnedShopItems] = useState<string[]>(() => loadOwnedShopItems());
  const [equippedAccessories, setEquippedAccessories] = useState<EquippedAccessoryId[]>(() =>
    loadEquippedAccessories(),
  );
  const [activeTheme, setActiveTheme] = useState<ThemeId>(() => loadActiveTheme());
  const [titleBg, setTitleBg] = useState<TitleBgStyleId>(() => loadTitleBackground());
  const [nitroLevel, setNitroLevel] = useState<number>(() => loadNitroLevel());
  const [vehicleUpgradesMap, setVehicleUpgradesMap] = useState<
    Partial<Record<VehicleStyleId, VehicleUpgrades>>
  >(() => loadVehicleUpgradesMap());
  const [localProfile, setLocalProfile] = useState<LocalPlayerProfile>(() =>
    loadLocalPlayerProfile(),
  );
  const [playtimeSeconds, setPlaytimeSeconds] = useState<number>(() => loadPlaytimeSeconds());
  const [lightSpeedAuthorized, setLightSpeedAuthorized] = useState<boolean>(false);
  const [selectedVehicleId, setSelectedVehicleId] = useState<VehicleStyleId>(() => {
    const initial = loadSelectedVehicle();
    const ok = isVehicleUnlocked(
      initial,
      loadTotalDistanceKm(),
      loadUnlockedVehicles(),
      loadHyperdriverX14Unlocked(),
      false,
    );
    return ok ? initial : 'european_hypercar';
  });
  const lastUnlockedVehicleRef = useRef<VehicleStyleId>(selectedVehicleId);

  const [doorsOpen, setDoorsOpen] = useState(false);
  const [autoRotate, setAutoRotate] = useState(true);
  const [activeGarageAngle, setActiveGarageAngle] = useState<GarageCameraAngle>('exterior');
  const [customMap, setCustomMap] = useState<Record<VehicleStyleId, VehicleCustomization>>(
    () => loadCustomizationMap(),
  );
  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [adminState, setAdminState] = useState<AdminState>(() => {
    const initial = createInitialAdminState(false, null);
    const localName = loadLocalPlayerProfile().displayName;
    return isLocalGrantedAdminName(localName)
      ? resolveAdminStateForUser(initial, false, null, true)
      : initial;
  });
  const [grantedAdminNames, setGrantedAdminNames] = useState<string[]>(() =>
    loadGrantedAdminNames(),
  );
  const [adminCommandVisible, setAdminCommandVisible] = useState<boolean>(() => {
    try {
      return localStorage.getItem('hyperdrive_admin_command_visible_v1') !== 'false';
    } catch {
      return true;
    }
  });
  const [hudEditorOpen, setHudEditorOpen] = useState(false);
  const [photoModeOpen, setPhotoModeOpen] = useState(false);

  const handleToggleAdminCommandVisible = React.useCallback((visible: boolean) => {
    setAdminCommandVisible(visible);
    try {
      localStorage.setItem('hyperdrive_admin_command_visible_v1', visible ? 'true' : 'false');
    } catch {
      // ignore storage errors
    }
  }, []);

  const [showIntro, setShowIntro] = useState<boolean>(() => !autostartFlag);
  const [showStartupAuth, setShowStartupAuth] = useState<boolean>(false);
  const [screen, setScreen] = useState<GameScreenState>(() => (autostartFlag ? 'playing' : 'title'));
  const [activeMode, setActiveMode] = useState<GameModeId>('free_drive');
  const [subModal, setSubModal] = useState<SubModal>('none');
  const [modelLibraryOpen, setModelLibraryOpen] = useState(false);
  const [worldLoading, setWorldLoading] = useState<{
    active: boolean;
    title: string;
    stageLabel: string;
    progressPct: number;
  }>({
    active: false,
    title: 'Đang tải thế giới 3D',
    stageLabel: 'Khởi tạo...',
    progressPct: 0,
  });
  const worldLoadingRef = useRef(false);
  const menuAudioRef = useRef<AudioManager | null>(null);
  const playtimeTimerRef = useRef<number | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(() => ({
    ...INITIAL_HUD,
    mapId: loadSelectedMap(),
    vehicleId: selectedVehicleId,
    extremePhysics: loadSettings().gameplay.extremePhysics,
    hyperdriverX14Unlocked: loadHyperdriverX14Unlocked(),
    graphicsPreset: settings.performance.preset,
  }));
  const [secretToast, setSecretToast] = useState(false);
  const [unlockBanner, setUnlockBanner] = useState<string | null>(null);
  const [x14UnlockModalOpen, setX14UnlockModalOpen] = useState(false);
  const [isPortraitWarning, setIsPortraitWarning] = useState(false);
  const [dismissPortrait, setDismissPortrait] = useState(false);
  const [cloudUser, setCloudUser] = useState<User | null>(null);
  const [passwordLinkedUid, setPasswordLinkedUid] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [cloudStatus, setCloudStatus] = useState<'online' | 'offline' | 'checking' | 'error'>('checking');
  const [cloudProfile, setCloudProfile] = useState<CloudUserProfileData | null>(null);
  const prevAuthWasAdminRef = useRef<boolean>(false);
  const [isOwnerAdmin, setIsOwnerAdmin] = useState(false);
  const isOwnerAdminRef = useRef<boolean>(false);

  const hasAccountPassword = Boolean(
    cloudUser && (hasPasswordProvider(cloudUser) || passwordLinkedUid === cloudUser.uid),
  );
  const needsPasswordSetup = Boolean(
    cloudUser && cloudUser.email && cloudUser.emailVerified && !hasAccountPassword,
  );

  const hyperdriverUnlockedRef = useRef(hyperdriverX14Unlocked);
  hyperdriverUnlockedRef.current = hyperdriverX14Unlocked;
  const goldRef = useRef(gold);
  goldRef.current = gold;
  const totalDistanceRef = useRef(totalDistanceKm);
  totalDistanceRef.current = totalDistanceKm;
  const unlockedVehiclesRef = useRef(unlockedVehicles);
  unlockedVehiclesRef.current = unlockedVehicles;
  const ownedShopItemsRef = useRef(ownedShopItems);
  ownedShopItemsRef.current = ownedShopItems;
  const activeThemeRef = useRef(activeTheme);
  activeThemeRef.current = activeTheme;
  const localProfileRef = useRef(localProfile);
  localProfileRef.current = localProfile;
  const playtimeSecondsRef = useRef(playtimeSeconds);
  playtimeSecondsRef.current = playtimeSeconds;
  const lightSpeedAuthorizedRef = useRef(lightSpeedAuthorized);
  lightSpeedAuthorizedRef.current = lightSpeedAuthorized;
  const cloudUserRef = useRef(cloudUser);
  cloudUserRef.current = cloudUser;
  const prevHudDistRef = useRef(0);

  const screenRef = useRef(screen);
  screenRef.current = screen;
  const subModalRef = useRef(subModal);
  subModalRef.current = subModal;
  const showIntroRef = useRef(showIntro);
  showIntroRef.current = showIntro;
  const startGatePassedRef = useRef<boolean>(autostartFlag);
  const showStartupAuthRef = useRef(showStartupAuth);
  showStartupAuthRef.current = showStartupAuth;
  const adminEnabledRef = useRef(adminState.enabled);
  adminEnabledRef.current = adminState.enabled;
  const adminStateRef = useRef(adminState);
  adminStateRef.current = adminState;
  const selectedMapIdRef = useRef(selectedMapId);
  selectedMapIdRef.current = selectedMapId;
  const selectedVehicleIdRef = useRef(selectedVehicleId);
  selectedVehicleIdRef.current = selectedVehicleId;
  const customMapRef = useRef(customMap);
  customMapRef.current = customMap;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const equippedAccessoriesRef = useRef(equippedAccessories);
  equippedAccessoriesRef.current = equippedAccessories;
  const autoRotateRef = useRef(autoRotate);
  autoRotateRef.current = autoRotate;
  const nitroLevelRef = useRef(nitroLevel);
  nitroLevelRef.current = nitroLevel;
  const vehicleUpgradesMapRef = useRef(vehicleUpgradesMap);
  vehicleUpgradesMapRef.current = vehicleUpgradesMap;
  const musicPlayingRef = useRef(settings.audio.musicPlaying);
  musicPlayingRef.current = settings.audio.musicPlaying;

  // Apply selected visual theme CSS custom properties
  useEffect(() => {
    applyThemeCssVariables(activeTheme);
  }, [activeTheme]);

  // Detect narrow portrait viewports to advise landscape mode cleanly
  useEffect(() => {
    const checkOrientation = () => {
      const portrait = window.innerHeight > window.innerWidth && window.innerWidth < 700;
      setIsPortraitWarning(portrait);
    };
    checkOrientation();
    window.addEventListener('resize', checkOrientation);
    return () => window.removeEventListener('resize', checkOrientation);
  }, []);

  // Unlock Web Audio & looping OST cleanly on the first user gesture AFTER the Start gate & intro video complete
  useEffect(() => {
    const unlock = () => {
      if (!startGatePassedRef.current) return;
      const audio = engineRef.current?.audio ?? menuAudioRef.current;
      if (!audio) return;
      audio.init();
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  // Verify Firestore connectivity & subscribe to Firebase Auth state (no automatic popups)
  useEffect(() => {
    let active = true;
    void testConnection()
      .then((status) => {
        if (active) setCloudStatus(status);
      })
      .catch(() => {
        if (active) setCloudStatus('error');
      });

    const unsub = onAuthStateChanged(auth, async (u) => {
      if (!active) return;
      setCloudUser(u);
      cloudUserRef.current = u;

      let resolvedAdminUnlocked = false;
      const isNextOwnerAdmin = u
        ? await verifyOwnerAdminAccess(u.uid, Boolean(u.emailVerified))
        : false;
      if (!active || (u ? cloudUserRef.current?.uid !== u.uid : cloudUserRef.current !== null)) {
        return;
      }
      if (!u) {
        clearAdminAccessCache();
      }
      isOwnerAdminRef.current = isNextOwnerAdmin;
      setIsOwnerAdmin(isNextOwnerAdmin);
      const localGranted = !isNextOwnerAdmin && u ? false : isLocalGrantedAdminName(localProfileRef.current.displayName);
      const willBeAdmin = isNextOwnerAdmin || (Boolean(u) && localGranted);

      // Admin -> Regular (or Admin sign-out): wipe previous Admin local progress so regular account starts clean.
      // Admin -> Admin preserves existing data.
      if (shouldResetDataOnAccountSwitch(prevAuthWasAdminRef.current, willBeAdmin)) {
        goldRef.current = 0;
        setGold(0);
        saveGold(0);
        totalDistanceRef.current = 0;
        setTotalDistanceKm(0);
        saveTotalDistanceKm(0);
        playtimeSecondsRef.current = 0;
        setPlaytimeSeconds(0);
        savePlaytimeSeconds(0);
        const cleanVeh: VehicleStyleId[] = ['european_hypercar'];
        unlockedVehiclesRef.current = cleanVeh;
        setUnlockedVehicles(cleanVeh);
        saveUnlockedVehicles(cleanVeh);
        setSelectedVehicleId('european_hypercar');
        lastUnlockedVehicleRef.current = 'european_hypercar';
        saveSelectedVehicle('european_hypercar');
        hyperdriverUnlockedRef.current = false;
        setHyperdriverX14Unlocked(false);
        saveHyperdriverX14Unlocked(false);
        engineRef.current?.setHyperdriverX14Unlocked(false);
        const cleanShop = ['theme_amber_obsidian'];
        ownedShopItemsRef.current = cleanShop;
        setOwnedShopItems(cleanShop);
        saveOwnedShopItems(cleanShop);
        engineRef.current?.setOwnedShopItems(cleanShop);
        setLightSpeedAuthorized(false);
        lightSpeedAuthorizedRef.current = false;
        engineRef.current?.setLightSpeedAuthorized(false);
        engineRef.current?.setInitialPlaytime(0);
        engineRef.current?.updateVehicleAndCustomization(
          'european_hypercar',
          customMap.european_hypercar,
        );
      }
      prevAuthWasAdminRef.current = willBeAdmin;

      setAdminState((prev) => {
        const next = resolveAdminStateForUser(
          prev,
          isNextOwnerAdmin,
          u?.email ?? null,
          willBeAdmin,
        );
        resolvedAdminUnlocked = next.unlocked;
        engineRef.current?.updateAdminState(next);
        if (!prev.unlocked && next.unlocked) {
          setSecretToast(true);
          window.setTimeout(() => setSecretToast(false), 4500);
        }
        return next;
      });

      if (!u) {
        setCloudProfile(null);
        setLightSpeedAuthorized(false);
        engineRef.current?.setLightSpeedAuthorized(false);
        engineRef.current?.setAuthIdToken(null);
        return;
      }
      void u
        .getIdToken()
        .then((token) => {
          if (active) engineRef.current?.setAuthIdToken(token);
        })
        .catch(() => {});
      void heartbeatUserPresence(u.uid, true, true, undefined, Boolean(u.emailVerified));
      try {
        const flushed = await flushPendingCloudSync(u.uid).catch(() => null);
        const remote = flushed ?? (await loadCloudProfile(u.uid));
        if (!active) return;
        if (remote) {
          setCloudProfile(remote);
          const remoteLs = Boolean(remote.lightSpeedUnlocked);
          setLightSpeedAuthorized(remoteLs);
          lightSpeedAuthorizedRef.current = remoteLs;
          engineRef.current?.setLightSpeedAuthorized(remoteLs);
          if (typeof remote.grantedAdmin === 'boolean') {
            const localGrantedNow = isLocalGrantedAdminName(localProfileRef.current.displayName);
            const effectiveGranted = remote.grantedAdmin || localGrantedNow;
            setAdminState((prev) => {
              const next = resolveAdminStateForUser(
                prev,
                isNextOwnerAdmin,
                u?.email ?? null,
                effectiveGranted,
              );
              resolvedAdminUnlocked = next.unlocked;
              engineRef.current?.updateAdminState(next);
              return next;
            });
          }

          if (remote.customAvatarDataUrl && !localProfileRef.current.customAvatarDataUrl) {
            const nextProfile: LocalPlayerProfile = {
              ...localProfileRef.current,
              customAvatarDataUrl: remote.customAvatarDataUrl,
            };
            localProfileRef.current = nextProfile;
            setLocalProfile(nextProfile);
            saveLocalPlayerProfile(nextProfile);
            const activeRank = getAchievementState(totalDistanceRef.current).activeTier?.name ?? 'Rookie';
            engineRef.current?.setPlayerProfile(
              nextProfile.displayName,
              nextProfile.avatarId,
              nextProfile.customAvatarDataUrl,
              activeRank,
            );
          }
          if (typeof remote.playtimeSeconds === 'number' && remote.playtimeSeconds > playtimeSecondsRef.current) {
            playtimeSecondsRef.current = remote.playtimeSeconds;
            setPlaytimeSeconds(remote.playtimeSeconds);
            savePlaytimeSeconds(remote.playtimeSeconds);
            engineRef.current?.setInitialPlaytime(remote.playtimeSeconds);
          }
          if (remote.hyperdriverX14Unlocked && !hyperdriverUnlockedRef.current) {
            saveHyperdriverX14Unlocked(true);
            setHyperdriverX14Unlocked(true);
            engineRef.current?.setHyperdriverX14Unlocked(true);
          }
          if (typeof remote.gold === 'number' && remote.gold > goldRef.current) {
            goldRef.current = remote.gold;
            setGold(remote.gold);
            saveGold(remote.gold);
          }
          if (typeof remote.totalDistanceKm === 'number' && remote.totalDistanceKm > totalDistanceRef.current) {
            totalDistanceRef.current = remote.totalDistanceKm;
            setTotalDistanceKm(remote.totalDistanceKm);
            saveTotalDistanceKm(remote.totalDistanceKm);
          }
          if (Array.isArray(remote.unlockedVehicles) && remote.unlockedVehicles.length > 0) {
            const mergedVeh = Array.from(
              new Set([...unlockedVehiclesRef.current, ...remote.unlockedVehicles]),
            ).filter((vid) => resolvedAdminUnlocked || vid !== 'super_human') as VehicleStyleId[];
            unlockedVehiclesRef.current = mergedVeh;
            setUnlockedVehicles(mergedVeh);
            saveUnlockedVehicles(mergedVeh);
            if (mergedVeh.includes('hyperdriver_x14') && !hyperdriverUnlockedRef.current) {
              saveHyperdriverX14Unlocked(true);
              setHyperdriverX14Unlocked(true);
              engineRef.current?.setHyperdriverX14Unlocked(true);
            }
          }
          if (Array.isArray(remote.ownedShopItems) && remote.ownedShopItems.length > 0) {
            const mergedShop = Array.from(
              new Set([...ownedShopItemsRef.current, ...remote.ownedShopItems]),
            );
            ownedShopItemsRef.current = mergedShop;
            setOwnedShopItems(mergedShop);
            saveOwnedShopItems(mergedShop);
            engineRef.current?.setOwnedShopItems(mergedShop);
          }
          if (remote.activeTheme && remote.activeTheme !== activeThemeRef.current) {
            setActiveTheme(remote.activeTheme);
            saveActiveTheme(remote.activeTheme);
          }
        } else {
          const activeRank = getAchievementState(totalDistanceRef.current).activeTier?.name ?? 'Rookie';
          const initial = await saveCloudProfile(u.uid, {
            displayName: localProfileRef.current.displayName || u.displayName || 'Hyperdrive Pilot',
            bio: localProfileRef.current.bio,
            email: u.email || '',
            avatarId: localProfileRef.current.avatarId,
            customAvatarDataUrl: localProfileRef.current.customAvatarDataUrl ?? null,
            selectedVehicle: selectedVehicleId,
            selectedMap: selectedMapId,
            bodyColor: customMap[selectedVehicleId].bodyColor,
            secondaryColor: customMap[selectedVehicleId].secondaryColor,
            graphicsPreset: settings.performance.preset,
            bestTopSpeedKmh: hud.topSpeedKmh,
            totalDistanceKm: totalDistanceRef.current,
            bestDriftScore: hud.driftScore,
            playtimeSeconds: playtimeSecondsRef.current,
            achievementRank: activeRank,
            lightSpeedUnlocked: false,
            gold: goldRef.current,
            unlockedVehicles: unlockedVehiclesRef.current,
            ownedShopItems: ownedShopItemsRef.current,
            activeTheme: activeThemeRef.current,
            adminUnlocked: resolvedAdminUnlocked,
            hyperdriverX14Unlocked: hyperdriverUnlockedRef.current,
          }, { isOwnerAdmin: isNextOwnerAdmin });
          if (active) setCloudProfile(initial);
        }
      } catch {
        if (active) setCloudStatus('offline');
      }
    });

    const handleOnline = () => {
      if (cloudUserRef.current) {
        void flushPendingCloudSync(cloudUserRef.current.uid)
          .then((saved) => {
            if (saved && active) {
              setCloudProfile(saved);
              setCloudStatus('online');
            }
          })
          .catch(() => {});
      }
    };
    window.addEventListener('online', handleOnline);

    const presenceInterval = window.setInterval(() => {
      const cu = cloudUserRef.current;
      if (cu && cu.emailVerified && document.visibilityState === 'visible') {
        void heartbeatUserPresence(cu.uid, true, false, undefined, true);
      }
    }, 90_000);

    return () => {
      active = false;
      window.clearInterval(presenceInterval);
      unsub();
      window.removeEventListener('online', handleOnline);
    };
    // Subscribe once cleanly; explicit Save/Sync refreshes current metrics
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Lazy-initialize Three.js GameEngine ONLY when entering Drive, Modes, Teleport, or Garage
  // so the Main Menu, Settings, and animated background stay silky smooth at 60 FPS!
  const initGameEngine = useCallback((): GameEngine | null => {
    if (engineRef.current) return engineRef.current;
    const mount = canvasMountRef.current;
    if (!mount) return null;

    if (menuAudioRef.current) {
      menuAudioRef.current.dispose();
      menuAudioRef.current = null;
    }

    const activeVehicleId = selectedVehicleIdRef.current;
    const engine = new GameEngine(
      mount,
      selectedMapIdRef.current,
      activeVehicleId,
      customMapRef.current[activeVehicleId],
      settingsRef.current,
      adminStateRef.current,
      {
        onHudUpdate: (snapshot) => {
          setHud(snapshot);
          const prevDist = prevHudDistRef.current;
          const nextDist = snapshot.distanceKm;
          prevHudDistRef.current = nextDist;
          const deltaKm = nextDist >= prevDist ? nextDist - prevDist : 0;
          if (deltaKm > 0.0005) {
            const prevTotal = totalDistanceRef.current;
            const nextTotal = Math.round((prevTotal + deltaKm) * 1000) / 1000;
            totalDistanceRef.current = nextTotal;
            setTotalDistanceKm(nextTotal);
            saveTotalDistanceKm(nextTotal);

            const earnedGold = calculateIncrementalGoldEarned(prevTotal, nextTotal);
            if (earnedGold > 0) {
              const nextGold = goldRef.current + earnedGold;
              goldRef.current = nextGold;
              setGold(nextGold);
              saveGold(nextGold);
            }

            const newlyUnlocked: VehicleStyleId[] = [];
            for (const v of VEHICLE_LIST) {
              if (
                v.unlockKm &&
                v.unlockKm > 0 &&
                nextTotal >= v.unlockKm &&
                !unlockedVehiclesRef.current.includes(v.id)
              ) {
                newlyUnlocked.push(v.id);
              }
            }
            if (newlyUnlocked.length > 0) {
              const merged = Array.from(
                new Set([...unlockedVehiclesRef.current, ...newlyUnlocked]),
              );
              unlockedVehiclesRef.current = merged;
              setUnlockedVehicles(merged);
              saveUnlockedVehicles(merged);
              const carName = VEHICLES[newlyUnlocked[0]].name;
              setUnlockBanner(`Mở khóa siêu xe mới: ${carName}!`);
              window.setTimeout(() => setUnlockBanner(null), 5000);
            } else {
              const newlyUnlockedAch = detectNewlyUnlockedAchievement(prevTotal, nextTotal);
              if (newlyUnlockedAch) {
                setUnlockBanner(
                  `Đạt thành tựu mới: ${newlyUnlockedAch.name} (${newlyUnlockedAch.rangeLabel})!`,
                );
                window.setTimeout(() => setUnlockBanner(null), 5000);
              }
            }
          }
        },
        onScreenChange: (nextScreen) => setScreen(nextScreen),
        onAdminUpdate: (nextAdmin) => setAdminState(nextAdmin),
        onAudioSettingsSync: (audioPatch) => {
          setSettings((prev) => {
            const next = {
              ...prev,
              audio: { ...prev.audio, ...audioPatch },
            };
            saveSettings(next);
            return next;
          });
        },
        onMapSync: (remoteMapId) => {
          setSelectedMapId(remoteMapId);
          saveSelectedMap(remoteMapId);
        },
        onVehicleGifted: (vehicleId, fromName) => {
          if (vehicleId === 'super_human') return;
          if (vehicleId === 'hyperdriver_x14') {
            saveHyperdriverX14Unlocked(true);
            setHyperdriverX14Unlocked(true);
            engineRef.current?.setHyperdriverX14Unlocked(true);
          }
          const merged = Array.from(
            new Set([...unlockedVehiclesRef.current, vehicleId]),
          ) as VehicleStyleId[];
          unlockedVehiclesRef.current = merged;
          setUnlockedVehicles(merged);
          saveUnlockedVehicles(merged);
          const carName = VEHICLES[vehicleId]?.name ?? vehicleId;
          setUnlockBanner(`Admin ${fromName} đã tặng bạn: ${carName}!`);
          window.setTimeout(() => setUnlockBanner(null), 5500);
        },
        onGoldGifted: (goldAmount, fromName) => {
          const safeAmt = Math.max(0, Math.round(goldAmount));
          if (safeAmt <= 0) return;
          const nextGold = goldRef.current + safeAmt;
          goldRef.current = nextGold;
          setGold(nextGold);
          saveGold(nextGold);
          setUnlockBanner(`Admin ${fromName} đã tặng bạn +${safeAmt.toLocaleString()} Gold!`);
          window.setTimeout(() => setUnlockBanner(null), 5500);
        },
      },
    );
    engineRef.current = engine;
    engine.setHyperdriverX14Unlocked(hyperdriverUnlockedRef.current);
    engine.setEquippedAccessories(equippedAccessoriesRef.current);
    engine.setOwnedShopItems(ownedShopItemsRef.current);
    engine.setGarageAutoRotate(autoRotateRef.current);
    engine.setInitialPlaytime(playtimeSecondsRef.current);
    engine.setLightSpeedAuthorized(lightSpeedAuthorizedRef.current);
    engine.setVehicleUpgradesMap(vehicleUpgradesMapRef.current);
    if (cloudUserRef.current) {
      void cloudUserRef.current
        .getIdToken()
        .then((token) => engine.setAuthIdToken(token))
        .catch(() => {});
    }
    const initialRank = getAchievementState(totalDistanceRef.current).activeTier?.name ?? 'Rookie';
    engine.setPlayerProfile(
      localProfileRef.current.displayName,
      localProfileRef.current.avatarId,
      localProfileRef.current.customAvatarDataUrl ?? null,
      initialRank,
    );

    if (playtimeTimerRef.current !== null) {
      window.clearInterval(playtimeTimerRef.current);
    }
    playtimeTimerRef.current = window.setInterval(() => {
      const currentPlaytime = engineRef.current?.getPlaytimeSeconds();
      if (typeof currentPlaytime === 'number' && currentPlaytime > playtimeSecondsRef.current) {
        playtimeSecondsRef.current = currentPlaytime;
        setPlaytimeSeconds(currentPlaytime);
        savePlaytimeSeconds(currentPlaytime);
      }
    }, 5000);

    return engine;
  }, []);

  // Only auto-create 3D engine immediately when ?autostart=1 is present; otherwise keep menu super light at 60 FPS!
  useEffect(() => {
    const autostart = new URLSearchParams(window.location.search).get('autostart') === '1';
    document.body.dataset.state = autostart ? 'playing' : 'title';
    if (autostart) {
      const engine = initGameEngine();
      if (engine) {
        setScreen('playing');
        engine.setScreen('playing', 'none');
      }
    }

    return () => {
      if (playtimeTimerRef.current !== null) {
        window.clearInterval(playtimeTimerRef.current);
        playtimeTimerRef.current = null;
      }
      if (menuAudioRef.current) {
        menuAudioRef.current.dispose();
        menuAudioRef.current = null;
      }
      const engine = engineRef.current;
      if (engine) {
        const finalPlaytime = engine.getPlaytimeSeconds();
        if (finalPlaytime > playtimeSecondsRef.current) {
          savePlaytimeSeconds(finalPlaytime);
        }
        engine.dispose();
        engineRef.current = null;
      }
    };
  }, [initGameEngine]);

  const waitNextPaint = () =>
    new Promise<void>((resolve) => {
      requestAnimationFrame(() => window.setTimeout(resolve, 40));
    });

  const runWithWorldLoading = useCallback(
    async (title: string, onReady: (engine: GameEngine) => void) => {
      if (worldLoadingRef.current) return;
      worldLoadingRef.current = true;
      const isFirstBoot = !engineRef.current;
      setWorldLoading({
        active: true,
        title,
        stageLabel: isFirstBoot ? 'Đang khởi tạo engine 3D...' : 'Đang chuẩn bị đường đua...',
        progressPct: isFirstBoot ? 14 : 38,
      });
      await waitNextPaint();

      let engine = engineRef.current;
      if (!engine) {
        engine = initGameEngine();
        setWorldLoading({
          active: true,
          title,
          stageLabel: 'Đang tải địa hình, thành phố & xe...',
          progressPct: 62,
        });
        await waitNextPaint();
      } else {
        setWorldLoading({
          active: true,
          title,
          stageLabel: 'Đang đồng bộ bản đồ & vật lý...',
          progressPct: 72,
        });
        await waitNextPaint();
      }

      if (engine) {
        engine.setRenderSuspended(false);
        onReady(engine);
        setWorldLoading({
          active: true,
          title,
          stageLabel: 'Hoàn tất biên dịch ánh sáng...',
          progressPct: 92,
        });
        await waitNextPaint();
      }

      setWorldLoading({
        active: true,
        title,
        stageLabel: 'Sẵn sàng!',
        progressPct: 100,
      });
      await new Promise<void>((resolve) => window.setTimeout(resolve, isFirstBoot ? 180 : 110));
      setWorldLoading((prev) => ({ ...prev, active: false }));
      worldLoadingRef.current = false;
    },
    [initGameEngine],
  );

  useEffect(() => {
    engineRef.current?.setOwnedShopItems(ownedShopItems);
  }, [ownedShopItems]);

  // Keep 3D rendering completely suspended during Intro, Auth, Main Menu, Settings, Shop, Profile, Map, Modes, Rank
  // so menu & animated background stay locked at 60 FPS! Only render 3D when Playing, Paused, Garage, or Loading.
  useEffect(() => {
    const needs3d =
      !showIntro &&
      !showStartupAuth &&
      !needsPasswordSetup &&
      (screen !== 'title' || subModal === 'garage' || worldLoading.active);
    engineRef.current?.setRenderSuspended(!needs3d);
  }, [showIntro, showStartupAuth, needsPasswordSetup, screen, subModal, worldLoading.active]);

  useEffect(() => {
    if (hud.multiplayer.race?.active && !hud.multiplayer.race.finished) {
      setSubModal('none');
      setScreen('playing');
    }
  }, [hud.multiplayer.race?.active, hud.multiplayer.race?.finished]);

  const ensureUnlockedVehicleActive = useCallback(() => {
    const unlocked = isVehicleUnlocked(
      selectedVehicleId,
      totalDistanceRef.current,
      unlockedVehiclesRef.current,
      hyperdriverUnlockedRef.current,
      adminState.unlocked,
    );
    if (!unlocked) {
      const fallback = isVehicleUnlocked(
        lastUnlockedVehicleRef.current,
        totalDistanceRef.current,
        unlockedVehiclesRef.current,
        hyperdriverUnlockedRef.current,
        adminState.unlocked,
      )
        ? lastUnlockedVehicleRef.current
        : 'european_hypercar';
      setSelectedVehicleId(fallback);
      saveSelectedVehicle(fallback);
      engineRef.current?.updateVehicleAndCustomization(fallback, customMap[fallback]);
    }
  }, [selectedVehicleId, customMap, adminState.unlocked]);

  const handlePlay = useCallback(() => {
    ensureUnlockedVehicleActive();
    void runWithWorldLoading('Đang vào đường đua', (engine) => {
      setSubModal('none');
      setScreen('playing');
      engine.setScreen('playing', 'none');
    });
  }, [ensureUnlockedVehicleActive, runWithWorldLoading]);

  const handlePause = useCallback(() => {
    setSubModal('none');
    setScreen('paused');
    engineRef.current?.setScreen('paused', 'none');
  }, []);

  const handleResume = useCallback(() => {
    setSubModal('none');
    setScreen('playing');
    engineRef.current?.setScreen('playing', 'none');
  }, []);

  // Global keyboard shortcuts for Escape closing modals, Title start (Enter/Space), and Pause (Escape/P)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (showIntroRef.current || showStartupAuthRef.current) return;
      if (subModalRef.current !== 'none') {
        if (e.code === 'Escape') {
          e.preventDefault();
          const prevModal = subModalRef.current;
          if (prevModal === 'garage') {
            ensureUnlockedVehicleActive();
          }
          setSubModal('none');
          if (screenRef.current === 'title') {
            engineRef.current?.setScreen('title', 'title');
          } else if (prevModal === 'garage') {
            engineRef.current?.setScreen(screenRef.current, 'none');
          }
        }
        return;
      }
      if (screenRef.current === 'title') {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          handlePlay();
        }
      } else if (screenRef.current === 'playing') {
        if (e.code === 'Escape' || e.code === 'KeyP') {
          e.preventDefault();
          handlePause();
        }
      } else if (screenRef.current === 'paused') {
        if (e.code === 'Escape' || e.code === 'KeyP') {
          e.preventDefault();
          handleResume();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handlePlay, handlePause, handleResume]);

  const handleMainMenu = () => {
    prevHudDistRef.current = 0;
    setActiveMode('free_drive');
    setModelLibraryOpen(false);
    setDoorsOpen(false);
    setSubModal('none');
    setScreen('title');
    engineRef.current?.resetSessionForMainMenu();
  };

  const handleOpenGarage = () => {
    if (!engineRef.current) {
      void runWithWorldLoading('Đang mở Garage 3D', (engine) => {
        setSubModal('garage');
        setActiveGarageAngle('exterior');
        engine.setScreen(screenRef.current, 'garage');
        engine.setGarageCameraAngle('exterior');
      });
      return;
    }
    setSubModal('garage');
    setActiveGarageAngle('exterior');
    engineRef.current.setRenderSuspended(false);
    engineRef.current.setScreen(screenRef.current, 'garage');
    engineRef.current.setGarageCameraAngle('exterior');
  };

  const handleCloseSubModal = () => {
    const closingModal = subModal;
    if (closingModal === 'garage') {
      ensureUnlockedVehicleActive();
    }
    setSubModal('none');
    if (screen === 'title') {
      engineRef.current?.setScreen('title', 'title');
    } else if (closingModal === 'garage') {
      engineRef.current?.setScreen(screen, 'none');
    }
  };

  const handleSelectMap = (mapId: MapId) => {
    setSelectedMapId(mapId);
    saveSelectedMap(mapId);
    engineRef.current?.setMap(mapId);
  };

  const handleSelectVehicle = (id: VehicleStyleId) => {
    setSelectedVehicleId(id);
    if (
      isVehicleUnlocked(
        id,
        totalDistanceKm,
        unlockedVehicles,
        hyperdriverX14Unlocked,
        adminState.unlocked,
      )
    ) {
      lastUnlockedVehicleRef.current = id;
      saveSelectedVehicle(id);
    }
    if (id !== 'hyperdriver_x14' && id !== 'helicopter') {
      setDoorsOpen(false);
    }
    engineRef.current?.updateVehicleAndCustomization(id, customMap[id]);
  };

  const handleUpdateCustomization = (next: VehicleCustomization) => {
    const updated = { ...customMap, [selectedVehicleId]: next };
    setCustomMap(updated);
    saveCustomizationMap(updated);
    engineRef.current?.updateVehicleAndCustomization(selectedVehicleId, next);
  };

  const handleSelectGarageAngle = (angle: GarageCameraAngle) => {
    setActiveGarageAngle(angle);
    setAutoRotate(angle === 'exterior');
    engineRef.current?.setGarageCameraAngle(angle);
  };

  const handleUpdateSettings = (next: GameSettings): boolean => {
    const savedOk = saveSettings(next);
    setSettings(next);
    engineRef.current?.updateSettings(next);
    if (!engineRef.current && menuAudioRef.current) {
      menuAudioRef.current.setSettings(next.audio);
    }
    return savedOk;
  };

  const handleSelectMusicStyle = (style: MusicStyleId) => {
    setSettings((prev) => {
      const next = {
        ...prev,
        audio: {
          ...prev.audio,
          musicStyle: style,
          musicPlaying: true,
        },
      };
      saveSettings(next);
      if (!engineRef.current && menuAudioRef.current) {
        menuAudioRef.current.setSettings(next.audio);
        menuAudioRef.current.bootBackgroundMusic();
      }
      return next;
    });
    engineRef.current?.setMusicStyle(style);
  };

  const handleSelectTitleBg = useCallback((bg: TitleBgStyleId) => {
    setTitleBg(bg);
    saveTitleBackground(bg);
    (engineRef.current?.audio ?? menuAudioRef.current)?.playUiClick(780);
  }, []);

  const handleToggleMusicPlaying = useCallback(() => {
    const nextPlaying = !musicPlayingRef.current;
    if (engineRef.current) {
      engineRef.current.setMusicPlaying(nextPlaying);
      return;
    }
    setSettings((prev) => {
      const next = {
        ...prev,
        audio: {
          ...prev.audio,
          musicPlaying: nextPlaying,
        },
      };
      saveSettings(next);
      menuAudioRef.current?.setSettings(next.audio);
      menuAudioRef.current?.setMusicPlaying(nextPlaying);
      return next;
    });
  }, []);

  const handleStartMode = (mode: GameModeId) => {
    ensureUnlockedVehicleActive();
    setActiveMode(mode);
    void runWithWorldLoading('Đang tải chế độ chơi', (engine) => {
      setSubModal('none');
      setScreen('playing');
      engine.startGameMode(mode);
    });
  };

  const handleTeleportZone = (zoneId: string) => {
    void runWithWorldLoading('Đang dịch chuyển', (engine) => {
      setSubModal('none');
      setScreen('playing');
      engine.teleportToZone(zoneId);
    });
  };

  const handleSignInGoogle = useCallback(async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = formatGoogleAuthError(err);
      if (msg !== 'popup-closed-by-user') {
        setAuthError(msg);
      }
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const handleSignOutGoogle = useCallback(async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      const cu = cloudUserRef.current;
      if (cu) {
        await heartbeatUserPresence(cu.uid, false, true).catch(() => {});
      }
      await signOutGoogle();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-Out failed.');
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const handleRedeemCode = useCallback(
    (code: string) => {
      const res = validateAndRedeemCode(code, hyperdriverX14Unlocked);
      engineRef.current?.audio.playUiClick(res.valid ? 980 : 420);
      if (!res.valid) {
        return { ok: false, alreadyUnlocked: false, message: res.message };
      }
      if (!res.alreadyRedeemed) {
        saveHyperdriverX14Unlocked(true);
        setHyperdriverX14Unlocked(true);
        engineRef.current?.setHyperdriverX14Unlocked(true);
        setSelectedVehicleId('hyperdriver_x14');
        lastUnlockedVehicleRef.current = 'hyperdriver_x14';
        saveSelectedVehicle('hyperdriver_x14');
        engineRef.current?.updateVehicleAndCustomization(
          'hyperdriver_x14',
          customMap.hyperdriver_x14,
        );
        setX14UnlockModalOpen(true);
        if (cloudUser) {
          void saveCloudProfile(cloudUser.uid, {
            displayName: localProfileRef.current.displayName || cloudUser.displayName || 'Hyperdrive Pilot',
            bio: localProfileRef.current.bio,
            email: cloudUser.email || '',
            avatarId: localProfileRef.current.avatarId,
            selectedVehicle: 'hyperdriver_x14',
            selectedMap: selectedMapId,
            bodyColor: customMap.hyperdriver_x14.bodyColor,
            secondaryColor: customMap.hyperdriver_x14.secondaryColor,
            graphicsPreset: settings.performance.preset,
            bestTopSpeedKmh: hud.topSpeedKmh,
            totalDistanceKm: totalDistanceRef.current,
            bestDriftScore: hud.driftScore,
            gold: goldRef.current,
            unlockedVehicles: Array.from(new Set([...unlockedVehiclesRef.current, 'hyperdriver_x14'])),
            ownedShopItems: ownedShopItemsRef.current,
            activeTheme: activeThemeRef.current,
            adminUnlocked: adminState.unlocked,
            hyperdriverX14Unlocked: true,
          })
            .then((saved) => setCloudProfile(saved))
            .catch(() => {});
        }
      }
      return {
        ok: true,
        alreadyUnlocked: res.alreadyRedeemed,
        message: res.message,
      };
    },
    [
      hyperdriverX14Unlocked,
      customMap,
      cloudUser,
      selectedMapId,
      settings.performance.preset,
      hud.topSpeedKmh,
      hud.driftScore,
      adminState.unlocked,
    ],
  );

  const handleCompleteIntro = useCallback(() => {
    setShowIntro(false);
    const activeAudio = engineRef.current?.audio ?? menuAudioRef.current;
    if (activeAudio && startGatePassedRef.current) {
      activeAudio.setSettings(settingsRef.current.audio);
      activeAudio.bootBackgroundMusic();
    }
    if (!localProfileRef.current.authPrompted && !cloudUserRef.current) {
      setShowStartupAuth(true);
    }
  }, []);

  const handleStartGatePassed = useCallback(() => {
    startGatePassedRef.current = true;
    if (engineRef.current) {
      engineRef.current.audio.init();
      engineRef.current.audio.playCinematicIntro();
      return;
    }
    if (!menuAudioRef.current) {
      menuAudioRef.current = new AudioManager();
    }
    menuAudioRef.current.setSettings(settingsRef.current.audio);
    menuAudioRef.current.init();
    menuAudioRef.current.playCinematicIntro();
  }, []);

  const handleRequestIntroAudio = useCallback(() => {
    handleStartGatePassed();
  }, [handleStartGatePassed]);

  const handleUpdateLocalProfile = useCallback(
    (
      displayName: string,
      avatarId: AvatarId,
      bio?: string,
      customAvatarOverride?: string | null,
    ) => {
      const next: LocalPlayerProfile = {
        displayName: displayName.trim() || 'HyperDriver',
        bio: (bio !== undefined ? bio : localProfileRef.current.bio).trim().slice(0, 160),
        avatarId,
        customAvatarDataUrl:
          customAvatarOverride !== undefined
            ? customAvatarOverride
            : localProfileRef.current.customAvatarDataUrl ?? null,
        authPrompted: true,
      };
      localProfileRef.current = next;
      setLocalProfile(next);
      saveLocalPlayerProfile(next);
      const activeRank = getAchievementState(totalDistanceRef.current).activeTier?.name ?? 'Rookie';
      engineRef.current?.setPlayerProfile(
        next.displayName,
        next.avatarId,
        next.customAvatarDataUrl ?? null,
        activeRank,
      );
      if (cloudUserRef.current) {
        const cloudInput = {
          displayName: next.displayName,
          bio: next.bio,
          email: cloudUserRef.current.email || '',
          avatarId: next.avatarId,
          customAvatarDataUrl: next.customAvatarDataUrl ?? null,
          selectedVehicle: selectedVehicleId,
          selectedMap: selectedMapId,
          bodyColor: customMap[selectedVehicleId].bodyColor,
          secondaryColor: customMap[selectedVehicleId].secondaryColor,
          graphicsPreset: settings.performance.preset,
          bestTopSpeedKmh: hud.topSpeedKmh,
          totalDistanceKm: totalDistanceRef.current,
          bestDriftScore: hud.driftScore,
          playtimeSeconds: playtimeSecondsRef.current,
          achievementRank: activeRank,
          lightSpeedUnlocked: lightSpeedAuthorizedRef.current,
          gold: goldRef.current,
          unlockedVehicles: unlockedVehiclesRef.current,
          ownedShopItems: ownedShopItemsRef.current,
          activeTheme: activeThemeRef.current,
          adminUnlocked: adminState.unlocked,
          hyperdriverX14Unlocked: hyperdriverUnlockedRef.current,
        };
        void saveCloudProfile(cloudUserRef.current.uid, cloudInput)
          .then((saved) => setCloudProfile(saved))
          .catch(() => {
            if (cloudUserRef.current) {
              enqueuePendingCloudSync(cloudUserRef.current.uid, cloudInput);
            }
          });
      }
    },
    [
      selectedVehicleId,
      selectedMapId,
      customMap,
      settings.performance.preset,
      hud.topSpeedKmh,
      hud.driftScore,
      adminState.unlocked,
    ],
  );

  const handleUpdateCustomAvatar = useCallback(
    (dataUrl: string | null) => {
      handleUpdateLocalProfile(
        localProfileRef.current.displayName,
        localProfileRef.current.avatarId,
        localProfileRef.current.bio,
        dataUrl,
      );
    },
    [handleUpdateLocalProfile],
  );

  const handleAuthSignInGoogle = useCallback(
    async (displayName: string, avatarId: AvatarId, safeMode = false) => {
      setAuthBusy(true);
      setAuthError(null);
      try {
        await signInWithGoogle(safeMode);
        handleUpdateLocalProfile(displayName, avatarId);
        setShowStartupAuth(false);
      } catch (err) {
        const msg = formatGoogleAuthError(err);
        if (msg !== 'popup-closed-by-user') {
          setAuthError(msg);
        }
      } finally {
        setAuthBusy(false);
      }
    },
    [handleUpdateLocalProfile],
  );

  const handleAuthSignInEmail = useCallback(
    async (
      email: string,
      password: string,
      displayName: string,
      avatarId: AvatarId,
      isRegister: boolean,
    ): Promise<boolean> => {
      setAuthBusy(true);
      setAuthError(null);
      try {
        if (isRegister) {
          const { user: newUser } = await registerWithEmail(email, password, displayName);
          handleUpdateLocalProfile(displayName, avatarId);
          setCloudUser(newUser);
          cloudUserRef.current = newUser;
          // Keep AuthModal open on the Gmail verification gate until the player clicks the real email link.
          setShowStartupAuth(true);
          return true;
        }
        const signedIn = await signInWithEmail(email, password);
        handleUpdateLocalProfile(displayName, avatarId);
        setCloudUser(signedIn);
        cloudUserRef.current = signedIn;
        if (!signedIn.emailVerified) {
          // Send a fresh verification email when unverified account tries to sign in
          void sendAccountVerificationEmail().catch(() => {});
          setShowStartupAuth(true);
          return true;
        }
        setShowStartupAuth(false);
        return true;
      } catch (err) {
        setAuthError(formatEmailAuthError(err));
        return false;
      } finally {
        setAuthBusy(false);
      }
    },
    [handleUpdateLocalProfile],
  );

  const handleClearAuthError = useCallback(() => {
    setAuthError(null);
  }, []);

  const handleSetAccountPassword = useCallback(
    async (
      newPassword: string,
      currentPassword?: string,
    ): Promise<{ ok: boolean; mode?: 'linked' | 'updated'; message: string }> => {
      try {
        const res = await setOrUpdateAccountPassword(newPassword, currentPassword);
        if (res.mode === 'linked' && auth.currentUser) {
          setPasswordLinkedUid(auth.currentUser.uid);
        }
        return { ok: true, mode: res.mode, message: res.message };
      } catch (err) {
        return { ok: false, message: formatPasswordUpdateError(err) };
      }
    },
    [],
  );

  const handleSendVerificationEmail = useCallback(async (): Promise<{
    ok: boolean;
    message: string;
  }> => {
    try {
      await sendAccountVerificationEmail();
      return {
        ok: true,
        message:
          'Đã gửi email xác minh thật tới Gmail của bạn! Vui lòng mở Gmail (kiểm tra cả Hộp thư chính, Thư rác / Spam và mục Cập nhật / Quảng cáo) rồi bấm liên kết xác minh.',
      };
    } catch (err) {
      return { ok: false, message: formatEmailAuthError(err) };
    }
  }, []);

  const handleCheckEmailVerified = useCallback(async (): Promise<{
    verified: boolean;
    message: string;
  }> => {
    try {
      const ok = await reloadAndCheckEmailVerified();
      if (ok && auth.currentUser) {
        const refreshed = auth.currentUser;
        setCloudUser(refreshed);
        cloudUserRef.current = refreshed;
        clearAdminAccessCache(refreshed.uid);
        const verifiedOwner = await verifyOwnerAdminAccess(refreshed.uid, true);
        isOwnerAdminRef.current = verifiedOwner;
        setIsOwnerAdmin(verifiedOwner);
        prevAuthWasAdminRef.current = verifiedOwner;
        setAdminState((prev) => {
          const next = resolveAdminStateForUser(
            prev,
            verifiedOwner,
            refreshed.email ?? null,
            isLocalGrantedAdminName(localProfileRef.current.displayName),
          );
          engineRef.current?.updateAdminState(next);
          return next;
        });
        void heartbeatUserPresence(refreshed.uid, true, true, undefined, true);
        setShowStartupAuth(false);
        return { verified: true, message: 'Xác minh Gmail thành công! Đang vào game...' };
      }
      return {
        verified: false,
        message:
          'Hệ thống chưa nhận được xác nhận. Hãy đảm bảo bạn đã bấm vào đường dẫn trong email từ Firebase rồi thử kiểm tra lại.',
      };
    } catch (err) {
      return { verified: false, message: formatEmailAuthError(err) };
    }
  }, []);

  const handleResetPassword = useCallback(
    async (email: string): Promise<{ ok: boolean; message: string }> => {
      try {
        await sendPasswordReset(email);
        return {
          ok: true,
          message:
            'Đã gửi yêu cầu đặt lại mật khẩu tới Gmail! Lưu ý: Firebase bảo mật không tiết lộ tài khoản tồn tại — hãy kiểm tra đúng địa chỉ Gmail, mở cả mục Thư rác / Spam / Quảng cáo, và đợi 1–2 phút nếu mới bấm gửi lại.',
        };
      } catch (err) {
        return { ok: false, message: formatEmailAuthError(err) };
      }
    },
    [],
  );

  const handleRefreshGame = useCallback(() => {
    try {
      saveSettings(settings);
      saveGold(goldRef.current);
      saveTotalDistanceKm(totalDistanceRef.current);
      savePlaytimeSeconds(playtimeSecondsRef.current);
    } catch {
      // ignore storage errors on reload
    }
    if (cloudUserRef.current) {
      void flushPendingCloudSync(cloudUserRef.current.uid).catch(() => {});
    }
    window.setTimeout(() => {
      window.location.reload();
    }, 120);
  }, [settings]);

  const handleAuthSkipGuest = useCallback(
    (displayName: string, avatarId: AvatarId) => {
      handleUpdateLocalProfile(displayName, avatarId);
      setShowStartupAuth(false);
    },
    [handleUpdateLocalProfile],
  );

  const handleBuyShopItem = useCallback((item: ShopItem): { ok: boolean; message: string } => {
    if (ownedShopItemsRef.current.includes(item.id) || item.priceGold === 0) {
      return { ok: true, message: `${item.name} đã có trong bộ sưu tập.` };
    }
    if (goldRef.current < item.priceGold) {
      return {
        ok: false,
        message: `Cần thêm ${(item.priceGold - goldRef.current).toLocaleString()} Gold để mua ${item.name}.`,
      };
    }
    const nextGold = goldRef.current - item.priceGold;
    goldRef.current = nextGold;
    setGold(nextGold);
    saveGold(nextGold);

    const nextOwned = Array.from(new Set([...ownedShopItemsRef.current, item.id]));
    ownedShopItemsRef.current = nextOwned;
    setOwnedShopItems(nextOwned);
    saveOwnedShopItems(nextOwned);
    engineRef.current?.setOwnedShopItems(nextOwned);

    if (item.category === 'accessory' && item.accessoryId) {
      setEquippedAccessories((prev) => {
        const nextAcc = Array.from(new Set([...prev, item.accessoryId!]));
        saveEquippedAccessories(nextAcc);
        engineRef.current?.setEquippedAccessories(nextAcc);
        return nextAcc;
      });
    } else if (item.category === 'theme' && item.themeId) {
      setActiveTheme(item.themeId);
      saveActiveTheme(item.themeId);
    }

    return { ok: true, message: `Mua và trang bị thành công ${item.name}!` };
  }, []);

  const handleToggleAccessory = useCallback((accId: EquippedAccessoryId) => {
    setEquippedAccessories((prev) => {
      const next = prev.includes(accId) ? prev.filter((id) => id !== accId) : [...prev, accId];
      saveEquippedAccessories(next);
      engineRef.current?.setEquippedAccessories(next);
      return next;
    });
  }, []);

  const handleSelectTheme = useCallback((themeId: ThemeId) => {
    setActiveTheme(themeId);
    saveActiveTheme(themeId);
  }, []);

  const handleAdminUnlock14D = useCallback(() => {
    saveHyperdriverX14Unlocked(true);
    setHyperdriverX14Unlocked(true);
    engineRef.current?.setHyperdriverX14Unlocked(true);
    const merged = Array.from(
      new Set([...unlockedVehiclesRef.current, 'hyperdriver_x14']),
    ) as VehicleStyleId[];
    unlockedVehiclesRef.current = merged;
    setUnlockedVehicles(merged);
    saveUnlockedVehicles(merged);
    setSelectedVehicleId('hyperdriver_x14');
    lastUnlockedVehicleRef.current = 'hyperdriver_x14';
    saveSelectedVehicle('hyperdriver_x14');
    engineRef.current?.updateVehicleAndCustomization('hyperdriver_x14', customMap.hyperdriver_x14);
  }, [customMap]);

  const handleAdminUnlockMoto = useCallback(() => {
    if (!adminState.unlocked) return;
    const merged = Array.from(
      new Set([...unlockedVehiclesRef.current, 'motohyper']),
    ) as VehicleStyleId[];
    unlockedVehiclesRef.current = merged;
    setUnlockedVehicles(merged);
    saveUnlockedVehicles(merged);
    setSelectedVehicleId('motohyper');
    lastUnlockedVehicleRef.current = 'motohyper';
    saveSelectedVehicle('motohyper');
    engineRef.current?.updateVehicleAndCustomization('motohyper', customMap.motohyper);
    if (cloudUserRef.current) {
      void saveCloudProfile(cloudUserRef.current.uid, {
        displayName: localProfileRef.current.displayName || cloudUserRef.current.displayName || 'Hyperdrive Pilot',
        bio: localProfileRef.current.bio,
        email: cloudUserRef.current.email || '',
        avatarId: localProfileRef.current.avatarId,
        selectedVehicle: 'motohyper',
        selectedMap: selectedMapId,
        bodyColor: customMap.motohyper.bodyColor,
        secondaryColor: customMap.motohyper.secondaryColor,
        graphicsPreset: settings.performance.preset,
        bestTopSpeedKmh: hud.topSpeedKmh,
        totalDistanceKm: totalDistanceRef.current,
        bestDriftScore: hud.driftScore,
        gold: goldRef.current,
        unlockedVehicles: merged,
        ownedShopItems: ownedShopItemsRef.current,
        activeTheme: activeThemeRef.current,
        adminUnlocked: adminState.unlocked,
        hyperdriverX14Unlocked: hyperdriverUnlockedRef.current,
      }).catch(() => {});
    }
  }, [
    adminState.unlocked,
    customMap,
    selectedMapId,
    settings.performance.preset,
    hud.topSpeedKmh,
    hud.driftScore,
  ]);

  const handleAdminUnlockSuperHuman = useCallback(() => {
    if (!adminState.unlocked) return;
    const merged = Array.from(
      new Set([...unlockedVehiclesRef.current, 'super_human']),
    ) as VehicleStyleId[];
    unlockedVehiclesRef.current = merged;
    setUnlockedVehicles(merged);
    saveUnlockedVehicles(merged);
    setSelectedVehicleId('super_human');
    lastUnlockedVehicleRef.current = 'super_human';
    saveSelectedVehicle('super_human');
    engineRef.current?.updateVehicleAndCustomization('super_human', customMap.super_human);
  }, [adminState.unlocked, customMap]);

  const handleAdminUnlockSamSet = useCallback(() => {
    if (!adminState.unlocked) return;
    const merged = Array.from(
      new Set([...unlockedVehiclesRef.current, 'sam_set']),
    ) as VehicleStyleId[];
    unlockedVehiclesRef.current = merged;
    setUnlockedVehicles(merged);
    saveUnlockedVehicles(merged);
    setSelectedVehicleId('sam_set');
    lastUnlockedVehicleRef.current = 'sam_set';
    saveSelectedVehicle('sam_set');
    engineRef.current?.updateVehicleAndCustomization('sam_set', customMap.sam_set);
  }, [adminState.unlocked, customMap]);

  const handleAdminUnlockFlash = useCallback(() => {
    if (!adminState.unlocked) return;
    const merged = Array.from(
      new Set([...unlockedVehiclesRef.current, 'the_flash']),
    ) as VehicleStyleId[];
    unlockedVehiclesRef.current = merged;
    setUnlockedVehicles(merged);
    saveUnlockedVehicles(merged);
    setSelectedVehicleId('the_flash');
    lastUnlockedVehicleRef.current = 'the_flash';
    saveSelectedVehicle('the_flash');
    engineRef.current?.updateVehicleAndCustomization('the_flash', customMap.the_flash);
  }, [adminState.unlocked, customMap]);

  const handleAdminSetGoldExact = useCallback((amount: number) => {
    const safe = Math.max(0, Math.min(1_000_000_000, Math.round(amount)));
    goldRef.current = safe;
    setGold(safe);
    saveGold(safe);
  }, []);

  const handleAdminResetWorld = useCallback(() => {
    if (!adminState.unlocked) return { ok: false, message: 'Cần quyền Admin.' };
    engineRef.current?.resetWorldState();
    return { ok: true, message: 'Đã reset thế giới, xe NPC và đưa xe về vị trí xuất phát!' };
  }, [adminState.unlocked]);

  const handleAdminSetSpawn = useCallback(() => {
    if (!adminState.unlocked) return { ok: false, message: 'Cần quyền Admin.' };
    engineRef.current?.setSpawnAtCurrent();
    return { ok: true, message: 'Đã lưu vị trí hiện tại làm điểm Spawn mới!' };
  }, [adminState.unlocked]);

  const handleAdminToggleSuperHuman = useCallback(
    (enabled: boolean) => {
      if (!adminState.unlocked) return { ok: false, message: 'Cần quyền Admin.' };
      if (enabled) {
        handleAdminUnlockSuperHuman();
        return { ok: true, message: 'Super Human ON!' };
      }
      setSelectedVehicleId('european_hypercar');
      lastUnlockedVehicleRef.current = 'european_hypercar';
      saveSelectedVehicle('european_hypercar');
      engineRef.current?.updateVehicleAndCustomization(
        'european_hypercar',
        customMap.european_hypercar,
      );
      return { ok: true, message: 'Super Human OFF — đã chuyển về Hypercar.' };
    },
    [adminState.unlocked, customMap, handleAdminUnlockSuperHuman],
  );

  const handleAdminStackHp = useCallback((stacks = 1) => {
    setAdminState((prev) => {
      if (!prev.unlocked) return prev;
      const next = stackSuperHumanHp(prev, stacks);
      engineRef.current?.updateAdminState(next);
      return next;
    });
  }, []);

  const handleBuyVehicle = useCallback(
    (vehicleId: VehicleStyleId): { ok: boolean; message: string } => {
      const price = getVehiclePriceGold(vehicleId);
      if (price <= 0) {
        return { ok: false, message: 'Xe này mở khóa bằng cự ly lái hoặc gift code.' };
      }
      if (unlockedVehiclesRef.current.includes(vehicleId)) {
        setSelectedVehicleId(vehicleId);
        lastUnlockedVehicleRef.current = vehicleId;
        saveSelectedVehicle(vehicleId);
        engineRef.current?.updateVehicleAndCustomization(vehicleId, customMap[vehicleId]);
        return { ok: true, message: `${VEHICLES[vehicleId].name} đã được mở khóa!` };
      }
      if (goldRef.current < price) {
        return {
          ok: false,
          message: `Cần thêm ${(price - goldRef.current).toLocaleString()} Gold để mua ${VEHICLES[vehicleId].name}.`,
        };
      }
      const nextGold = goldRef.current - price;
      goldRef.current = nextGold;
      setGold(nextGold);
      saveGold(nextGold);

      const merged = Array.from(
        new Set([...unlockedVehiclesRef.current, vehicleId]),
      ) as VehicleStyleId[];
      unlockedVehiclesRef.current = merged;
      setUnlockedVehicles(merged);
      saveUnlockedVehicles(merged);

      setSelectedVehicleId(vehicleId);
      lastUnlockedVehicleRef.current = vehicleId;
      saveSelectedVehicle(vehicleId);
      engineRef.current?.updateVehicleAndCustomization(vehicleId, customMap[vehicleId]);

      if (cloudUserRef.current) {
        void saveCloudProfile(
          cloudUserRef.current.uid,
          {
            displayName: localProfileRef.current.displayName || cloudUserRef.current.displayName || 'Hyperdrive Pilot',
            bio: localProfileRef.current.bio,
            email: cloudUserRef.current.email || '',
            avatarId: localProfileRef.current.avatarId,
            selectedVehicle: vehicleId,
            selectedMap: selectedMapId,
            bodyColor: customMap[vehicleId].bodyColor,
            secondaryColor: customMap[vehicleId].secondaryColor,
            graphicsPreset: settings.performance.preset,
            bestTopSpeedKmh: hud.topSpeedKmh,
            totalDistanceKm: totalDistanceRef.current,
            bestDriftScore: hud.driftScore,
            gold: nextGold,
            unlockedVehicles: merged,
            ownedShopItems: ownedShopItemsRef.current,
            activeTheme: activeThemeRef.current,
            adminUnlocked: adminState.unlocked,
            hyperdriverX14Unlocked: hyperdriverUnlockedRef.current,
          },
          { allowGoldSpend: true },
        ).catch(() => {});
      }

      return { ok: true, message: `Đã mua và trang bị ${VEHICLES[vehicleId].name}!` };
    },
    [
      customMap,
      selectedMapId,
      settings.performance.preset,
      hud.topSpeedKmh,
      hud.driftScore,
      adminState.unlocked,
    ],
  );

  const handleAdminUnlockAllCars = useCallback(() => {
    if (!adminState.unlocked) return;
    saveHyperdriverX14Unlocked(true);
    setHyperdriverX14Unlocked(true);
    engineRef.current?.setHyperdriverX14Unlocked(true);
    const allIds = VEHICLE_LIST.filter(
      (v) => adminState.unlocked || !v.isAdminExclusive,
    ).map((v) => v.id);
    unlockedVehiclesRef.current = allIds;
    setUnlockedVehicles(allIds);
    saveUnlockedVehicles(allIds);
  }, [adminState.unlocked]);

  const handleAdminGrantGold = useCallback((amount: number) => {
    const nextGold = goldRef.current + Math.max(0, Math.round(amount));
    goldRef.current = nextGold;
    setGold(nextGold);
    saveGold(nextGold);
  }, []);

  const handleToggleDoors = useCallback(() => {
    const next = engineRef.current?.toggleDoors() ?? false;
    setDoorsOpen(next);
  }, []);

  const handleToggleAutoRotate = useCallback(() => {
    setAutoRotate((prev) => {
      const next = !prev;
      engineRef.current?.setGarageAutoRotate(next);
      return next;
    });
  }, []);

  const handleToggleAdminEnabled = useCallback((enabled: boolean) => {
    setAdminState((prev) => {
      const next = setAdminModeEnabled(prev, enabled);
      engineRef.current?.updateAdminState(next);
      return next;
    });
  }, []);

  const handleToggleAdminFromHud = useCallback(() => {
    handleToggleAdminEnabled(!adminEnabledRef.current);
  }, [handleToggleAdminEnabled]);

  const handleSelectAdminTier = useCallback((tier: AdminSpeedTier) => {
    engineRef.current?.setAdminSpeedTier(tier);
  }, []);

  const handleAdminSupremeMode = useCallback(() => {
    if (!adminState.unlocked) {
      return { ok: false, message: 'Cần tài khoản Admin đã xác minh.' };
    }
    handleAdminUnlockAllCars();
    handleSelectAdminTier('adminsss');
    handleAdminGrantGold(100_000_000);
    engineRef.current?.setAdminGodMode(true);
    engineRef.current?.adminAnnounce('SUPREME ADMIN OVERLORD ACTIVATED');
    return {
      ok: true,
      message: 'ĐÃ KÍCH HOẠT SUPREME: Mở full xe, AdminSSS+, God Mode, Nitro vô hạn & +100M Gold!',
    };
  }, [adminState.unlocked, handleAdminGrantGold, handleAdminUnlockAllCars, handleSelectAdminTier]);

  const handleAdminToggleGodMode = useCallback(() => {
    const enabled = engineRef.current?.toggleAdminGodMode() ?? false;
    return {
      ok: Boolean(adminState.unlocked),
      enabled,
      message: enabled
        ? 'God Mode BẬT: Bất tử va chạm + Nitro vô hạn!'
        : 'God Mode TẮT: Đã bật lại va chạm chuẩn.',
    };
  }, [adminState.unlocked]);

  const handleAdminSetGravity = useCallback(
    (factor: number | null) => {
      if (!adminState.unlocked) {
        return { ok: false, message: 'Cần tài khoản Admin đã xác minh.' };
      }
      const next = engineRef.current?.setAdminGravityScale(factor) ?? null;
      return {
        ok: true,
        message:
          next === null
            ? 'Đã khôi phục trọng lực mặc định của bản đồ.'
            : `Đã đặt trọng lực toàn bản đồ = ${next.toFixed(2)}x!`,
      };
    },
    [adminState.unlocked],
  );

  const handleAdminSetWeatherPreset = useCallback(
    (preset: 'clear' | 'rain' | 'storm' | 'fog' | 'morning' | 'noon' | 'sunset' | 'night') => {
      return (
        engineRef.current?.adminSetWeatherPreset(preset) ?? {
          ok: false,
          message: 'Engine chưa sẵn sàng.',
        }
      );
    },
    [],
  );

  const handleAdminBoostSpeed = useCallback((speedKmh: number) => {
    return (
      engineRef.current?.adminBoostSpeed(speedKmh) ?? {
        ok: false,
        message: 'Engine chưa sẵn sàng.',
      }
    );
  }, []);

  const handleAdminTeleportCoords = useCallback((x: number, z: number) => {
    return (
      engineRef.current?.adminTeleportCoords(x, z) ?? {
        ok: false,
        message: 'Engine chưa sẵn sàng.',
      }
    );
  }, []);

  const handleAdminClearTraffic = useCallback(() => {
    if (!adminState.unlocked) {
      return { ok: false, cleared: false, message: 'Cần tài khoản Admin đã xác minh.' };
    }
    const cleared = engineRef.current?.toggleAdminTrafficCleared() ?? false;
    return {
      ok: true,
      cleared,
      message: cleared
        ? 'Đã dọn sạch xe NPC trên đường!'
        : 'Đã bật lại xe NPC lưu thông.',
    };
  }, [adminState.unlocked]);

  const handleAdminAnnounce = useCallback((message: string) => {
    return (
      engineRef.current?.adminAnnounce(message) ?? {
        ok: false,
        message: 'Engine chưa sẵn sàng.',
      }
    );
  }, []);

  const handleOpenAuthModalFromSubModal = useCallback(() => {
    setAuthError(null);
    setSubModal('none');
    setShowStartupAuth(true);
  }, []);

  const handleGiveAdminRole = useCallback(
    async (
      targetQuery: string,
      action: 'grant' | 'revoke',
    ): Promise<{ ok: boolean; message: string }> => {
      if (!adminState.unlocked) {
        return { ok: false, message: 'Cần quyền Admin để thực hiện lệnh này.' };
      }
      const cleanName = targetQuery.trim();
      if (!cleanName) {
        return { ok: false, message: 'Vui lòng nhập tên người chơi.' };
      }
      const nextList =
        action === 'grant' ? grantLocalAdminName(cleanName) : revokeLocalAdminName(cleanName);
      setGrantedAdminNames(nextList);

      // Update current player immediately if targeting self / local profile name
      const needle = cleanName.toLowerCase();
      const myName = (localProfileRef.current.displayName ?? '').trim().toLowerCase();
      if (needle === 'self' || (myName && needle === myName)) {
        const u = cloudUserRef.current;
        setAdminState((prev) => {
          const next = resolveAdminStateForUser(
            prev,
            isOwnerAdminRef.current,
            u?.email ?? null,
            action === 'grant',
          );
          engineRef.current?.updateAdminState(next);
          return next;
        });
      }

      // Best-effort Firestore sync for online registered accounts (still works offline!)
      let cloudMsg = '';
      if (cloudUserRef.current) {
        try {
          const matches = await searchRegisteredUsers(cleanName);
          const matched = matches[0];
          if (matched) {
            await adminSetUserAdminRole(matched.uid, action === 'grant');
            cloudMsg = ` + đã đồng bộ tài khoản ${matched.displayName} trên Cloud.`;
          }
        } catch {
          cloudMsg = ' (đã lưu cục bộ / offline).';
        }
      } else {
        cloudMsg = ' (đã lưu cục bộ / offline).';
      }

      return {
        ok: true,
        message:
          action === 'grant'
            ? `Đã CẤP quyền Admin cho "${cleanName}"${cloudMsg}`
            : `Đã THU HỒI quyền Admin của "${cleanName}"${cloudMsg}`,
      };
    },
    [adminState.unlocked],
  );

  const handleTouchInput = useCallback((action: keyof ControlInputs, active: boolean) => {
    engineRef.current?.setTouchInput(action, active);
  }, []);

  const handleCycleCamera = useCallback(() => {
    engineRef.current?.cycleCamera();
  }, []);
  const handleResetCar = useCallback(() => {
    engineRef.current?.resetVehicleOnRoad();
  }, []);

  const handleRefreshToNearestRoad = useCallback(() => {
    engineRef.current?.refreshToNearestRoad();
  }, []);

  const handleUpgradeVehicleStat = useCallback(
    (stat: VehicleUpgradeStat): { ok: boolean; message: string } => {
      const targetId = selectedVehicleId;
      const currentMap = vehicleUpgradesMapRef.current;
      const res = applyVehicleStatUpgrade(currentMap, targetId, stat);
      if (!res.upgraded || res.cost === null) {
        return { ok: false, message: 'Chỉ số này đã đạt cấp tối đa (Lv.10).' };
      }
      if (gold < res.cost) {
        return { ok: false, message: `Cần ${res.cost.toLocaleString()}G để nâng cấp.` };
      }
      setGold((prev) => {
        const updated = Math.max(0, prev - res.cost!);
        saveGold(updated);
        return updated;
      });
      setVehicleUpgradesMap(res.nextMap);
      vehicleUpgradesMapRef.current = res.nextMap;
      saveVehicleUpgradesMap(res.nextMap);
      engineRef.current?.setVehicleUpgradesMap(res.nextMap);
      if (stat === 'nitro') {
        setNitroLevel(res.nextUpgrades.nitroLevel);
        saveNitroLevel(res.nextUpgrades.nitroLevel);
      }
      const statLabel =
        stat === 'speed'
          ? 'Tốc độ'
          : stat === 'steering'
            ? 'Độ nhạy đánh lái'
            : stat === 'hp'
              ? 'HP'
              : 'Nitro';
      const newLv =
        stat === 'speed'
          ? res.nextUpgrades.speedLevel
          : stat === 'steering'
            ? res.nextUpgrades.steeringLevel
            : stat === 'hp'
              ? res.nextUpgrades.hpLevel
              : res.nextUpgrades.nitroLevel;
      return {
        ok: true,
        message: `Đã nâng cấp ${statLabel} lên Lv.${newLv} cho ${VEHICLES[targetId].name}!`,
      };
    },
    [gold, selectedVehicleId],
  );

  const handleUpgradeNitro = useCallback((): { ok: boolean; message: string } => {
    return handleUpgradeVehicleStat('nitro');
  }, [handleUpgradeVehicleStat]);
  const handleOpenMapModal = useCallback(() => setSubModal('map'), []);
  const handleToggleModels = useCallback(() => setModelLibraryOpen((prev) => !prev), []);
  const handleCloseModels = useCallback(() => setModelLibraryOpen(false), []);
  const handleSetCruiseSpeed = useCallback(
    (kmh: number | null) => engineRef.current?.setCruiseTargetKmh(kmh),
    [],
  );
  const handleSetLockedHp = useCallback(
    (hp: number | null) => engineRef.current?.setLockedHp(hp),
    [],
  );
  const handleSetLockedMaxSpeedKmh = useCallback(
    (kmh: number | null) => engineRef.current?.setLockedMaxSpeedKmh(kmh),
    [],
  );
  const handleSetWorldTimeScale = useCallback(
    (scale: number) => engineRef.current?.setWorldTimeScale(scale),
    [],
  );
  const handleToggleTimeControl = useCallback(
    () => engineRef.current?.toggleTimeControlUnlocked() ?? false,
    [],
  );
  const handleSummonNpcSpeed = useCallback(
    (speedKmh: number) => engineRef.current?.summonNpcSpeed(speedKmh) ?? false,
    [],
  );
  const handleStartTimerAutopilot = useCallback(
    (targetKm: number, minutes: number, seconds: number) => {
      engineRef.current?.startTimerAutopilot(targetKm, minutes, seconds);
    },
    [],
  );
  const handleStopTimerAutopilot = useCallback(() => {
    engineRef.current?.stopTimerAutopilot();
  }, []);
  const handleExitVehicle = useCallback(() => {
    engineRef.current?.enterWalkingMode();
  }, []);
  const handleEnterVehicle = useCallback(() => {
    engineRef.current?.exitWalkingMode();
  }, []);
  const handleWalkJoystick = useCallback(
    (x: number, y: number) => engineRef.current?.setWalkJoystick(x, y),
    [],
  );
  const handleWalkLook = useCallback(
    (dx: number, dy: number) => engineRef.current?.addWalkLook(dx, dy),
    [],
  );
  const handleWalkJump = useCallback(() => engineRef.current?.triggerWalkJump(), []);
  const handleFormJoystick = useCallback(
    (x: number, y: number) => engineRef.current?.setFormJoystick(x, y),
    [],
  );
  const handleGameplayLook = useCallback(
    (dx: number, dy: number) => engineRef.current?.addGameplayLook(dx, dy),
    [],
  );
  const handleTriggerVehicleJump = useCallback(
    () => engineRef.current?.triggerVehicleJump(),
    [],
  );
  const handleHelicopterJoystick = useCallback(
    (x: number, y: number) => engineRef.current?.setHelicopterJoystick(x, y),
    [],
  );
  const handleHelicopterVertical = useCallback(
    (ascend: boolean, descend: boolean) => engineRef.current?.setHelicopterVertical(ascend, descend),
    [],
  );
  const handleHelicopterYaw = useCallback(
    (left: boolean, right: boolean) => engineRef.current?.setHelicopterYaw(left, right),
    [],
  );
  const handleHelicopterBoost = useCallback(
    (active: boolean) => engineRef.current?.setHelicopterBoost(active),
    [],
  );
  const handleToggleHelicopterEngine = useCallback(
    () => engineRef.current?.toggleHelicopterEngine(),
    [],
  );
  const handleTriggerHelicopterTakeoff = useCallback(
    () => engineRef.current?.triggerHelicopterTakeoff(),
    [],
  );
  const handleTriggerHelicopterLand = useCallback(
    () => engineRef.current?.triggerHelicopterLand(),
    [],
  );
  const handleToggleHelicopterHover = useCallback(
    () => engineRef.current?.toggleHelicopterHover(),
    [],
  );
  const handleAircraftJoystick = useCallback(
    (x: number, y: number) => engineRef.current?.setAircraftJoystick(x, y),
    [],
  );
  const handleAircraftThrottle = useCallback(
    (up: boolean, down: boolean) => engineRef.current?.setAircraftThrottle(up, down),
    [],
  );
  const handleAircraftVertical = useCallback(
    (ascend: boolean, descend: boolean) => engineRef.current?.setAircraftVertical(ascend, descend),
    [],
  );
  const handleAircraftYaw = useCallback(
    (left: boolean, right: boolean) => engineRef.current?.setAircraftYaw(left, right),
    [],
  );
  const handleAircraftBoost = useCallback(
    (active: boolean) => engineRef.current?.setAircraftBoost(active),
    [],
  );
  const handleToggleAircraftEngine = useCallback(
    () => engineRef.current?.toggleAircraftEngine(),
    [],
  );
  const handleTriggerAircraftTakeoff = useCallback(
    () => engineRef.current?.triggerAircraftTakeoff(),
    [],
  );
  const handleTriggerAircraftLand = useCallback(
    () => engineRef.current?.triggerAircraftLand(),
    [],
  );
  const handleToggleAircraftStability = useCallback(
    () => engineRef.current?.toggleAircraftStability(),
    [],
  );
  const handleToggleCameraLock = useCallback(() => {
    engineRef.current?.toggleCameraLock();
  }, []);
  const handleToggleUiHidden = useCallback(() => {
    engineRef.current?.toggleUiHidden();
  }, []);
  const handleSpawnModel = useCallback(
    (id: string) =>
      engineRef.current?.spawnSpeedModel(id) ?? {
        ok: false,
        reason: 'Engine initializing.',
      },
    [],
  );
  const handleDespawnModel = useCallback(
    (instanceId: number) => engineRef.current?.despawnSpeedModel(instanceId),
    [],
  );
  const handleClearAllModels = useCallback(() => engineRef.current?.clearSpeedModels(), []);
  const handleJumpToStraightHighway = useCallback(
    () => engineRef.current?.jumpToStraightHighway(),
    [],
  );
  const handleCreateMultiplayerRoom = useCallback(
    (playerName: string, roomName: string) => {
      const rankName = getAchievementState(totalDistanceRef.current).activeTier?.name ?? 'Rookie';
      engineRef.current?.setPlayerProfile(
        playerName.trim() || localProfileRef.current.displayName,
        localProfileRef.current.avatarId,
        localProfileRef.current.customAvatarDataUrl ?? null,
        rankName,
      );
      return (
        engineRef.current?.createMultiplayerRoom(
          playerName,
          roomName,
          localProfileRef.current.avatarId,
        ) ?? Promise.resolve()
      );
    },
    [],
  );
  const handleJoinMultiplayerRoom = useCallback(
    (code: string, playerName: string) => {
      const rankName = getAchievementState(totalDistanceRef.current).activeTier?.name ?? 'Rookie';
      engineRef.current?.setPlayerProfile(
        playerName.trim() || localProfileRef.current.displayName,
        localProfileRef.current.avatarId,
        localProfileRef.current.customAvatarDataUrl ?? null,
        rankName,
      );
      return (
        engineRef.current?.joinMultiplayerRoom(
          code,
          playerName,
          localProfileRef.current.avatarId,
        ) ?? Promise.resolve()
      );
    },
    [],
  );
  const handleLeaveMultiplayerRoom = useCallback(
    () => engineRef.current?.leaveMultiplayerRoom(),
    [],
  );
  const handleRefreshMultiplayerRooms = useCallback(
    () => engineRef.current?.refreshMultiplayerRooms() ?? Promise.resolve(),
    [],
  );
  const handleStartMultiplayerRace = useCallback(
    (mode: 'duel_100km' | 'ai_circuit_race' | 'pursuit_chase', mapId?: MapId) =>
      engineRef.current?.startMultiplayerRace(mode, mapId) ?? false,
    [],
  );
  const handleSendMultiplayerChat = useCallback(
    (text: string) => engineRef.current?.sendMultiplayerChat(text) ?? false,
    [],
  );
  const handleTeleportToPlayer = useCallback(
    (targetQuery: string) =>
      engineRef.current?.teleportToPeer(targetQuery) ?? {
        ok: false,
        message: 'Engine chưa sẵn sàng.',
      },
    [],
  );
  const handleGiveVehicleInServer = useCallback(
    (targetQuery: string, vehicleId: VehicleStyleId) =>
      engineRef.current?.adminGiveVehicleInServer(targetQuery, vehicleId) ??
      Promise.resolve({ ok: false, message: 'Engine chưa sẵn sàng.' }),
    [],
  );
  const handleGiveGoldInServer = useCallback(
    (targetQuery: string, goldAmount: number) =>
      engineRef.current?.adminGiveGold(targetQuery, goldAmount) ??
      Promise.resolve({ ok: false, message: 'Engine chưa sẵn sàng.' }),
    [],
  );
  const handleActivateLightSpeed = useCallback(() => {
    engineRef.current?.activateLightSpeedCommand();
  }, []);
  const handleDeactivateLightSpeed = useCallback(() => {
    engineRef.current?.deactivateLightSpeedCommand();
  }, []);
  const handleEnterSpaceTravel = useCallback(() => {
    engineRef.current?.enterSpaceTravel();
  }, []);
  const handleExitSpaceTravel = useCallback(() => {
    engineRef.current?.exitSpaceTravel();
  }, []);
  const handleSelectSpaceDestination = useCallback((dest: SpaceDestinationId) => {
    engineRef.current?.setSpaceDestination(dest);
  }, []);
  const handleToggleSpaceCruiseAssist = useCallback((enabled: boolean) => {
    engineRef.current?.setSpaceCruiseAssist(enabled);
  }, []);
  const handleSetSpaceThrottlePct = useCallback((pct: number) => {
    engineRef.current?.setSpaceThrottlePct(pct);
  }, []);

  const handleLightSpeedAdminCommand = useCallback(
    async (
      action: 'unlock' | 'revoke' | 'status',
      targetQuery: string,
    ): Promise<{ ok: boolean; message: string }> => {
      if (!adminState.unlocked) {
        return { ok: false, message: 'Chỉ tài khoản Admin mới có quyền dùng lệnh Light Speed.' };
      }
      const idToken = (await cloudUserRef.current?.getIdToken().catch(() => '')) || '';
      const trimmedTarget = (targetQuery || 'self').trim();

      if (engineRef.current && idToken) {
        const res = await engineRef.current.adminLightSpeedCommand(action, trimmedTarget, idToken);
        if (res.ok) {
          if (
            trimmedTarget === 'self' ||
            trimmedTarget === '' ||
            trimmedTarget.toLowerCase() === localProfileRef.current.displayName.toLowerCase()
          ) {
            const granted = action === 'unlock' ? true : action === 'revoke' ? false : res.granted;
            setLightSpeedAuthorized(granted);
            lightSpeedAuthorizedRef.current = granted;
            engineRef.current.setLightSpeedAuthorized(granted);
            if (cloudUserRef.current && action !== 'status') {
              await adminSetCloudLightSpeed(cloudUserRef.current.uid, granted).catch(() => {});
            }
          }
          return { ok: true, message: res.message };
        }
      }

      // Fallback / Cloud-only target update when not connected to Multiplayer
      if (!cloudUserRef.current) {
        return { ok: false, message: 'Cần đăng nhập Google Admin để xác thực server.' };
      }
      if (trimmedTarget === 'self' || trimmedTarget === '') {
        if (action === 'status') {
          return {
            ok: true,
            message: `Light Speed status (Self): ${lightSpeedAuthorizedRef.current ? 'UNLOCKED' : 'LOCKED'}`,
          };
        }
        const granted = action === 'unlock';
        await adminSetCloudLightSpeed(cloudUserRef.current.uid, granted);
        setLightSpeedAuthorized(granted);
        lightSpeedAuthorizedRef.current = granted;
        engineRef.current?.setLightSpeedAuthorized(granted);
        return {
          ok: true,
          message: granted
            ? 'Đã mở khóa LIGHT SPEED (300,000 km/s) cho tài khoản Admin.'
            : 'Đã thu hồi quyền LIGHT SPEED.',
        };
      }
      const matches = await searchRegisteredUsers(trimmedTarget);
      const target = matches[0];
      if (!target) {
        return { ok: false, message: `Không tìm thấy người chơi "${trimmedTarget}".` };
      }
      if (action === 'status') {
        return {
          ok: true,
          message: `Light Speed (${target.displayName}): ${target.lightSpeedUnlocked ? 'UNLOCKED' : 'LOCKED'}`,
        };
      }
      const granted = action === 'unlock';
      await adminSetCloudLightSpeed(target.uid, granted);
      if (target.uid === cloudUserRef.current.uid) {
        setLightSpeedAuthorized(granted);
        lightSpeedAuthorizedRef.current = granted;
        engineRef.current?.setLightSpeedAuthorized(granted);
      }
      return {
        ok: true,
        message: granted
          ? `Đã mở khóa LIGHT SPEED cho ${target.displayName}!`
          : `Đã thu hồi LIGHT SPEED của ${target.displayName}.`,
      };
    },
    [adminState.unlocked],
  );

  const handleSyncCloudSave = useCallback(async () => {
    if (!cloudUser) return;
    const latestPlaytime = engineRef.current?.getPlaytimeSeconds() ?? playtimeSecondsRef.current;
    playtimeSecondsRef.current = latestPlaytime;
    setPlaytimeSeconds(latestPlaytime);
    savePlaytimeSeconds(latestPlaytime);
    const activeRank = getAchievementState(totalDistanceRef.current).activeTier?.name ?? 'Rookie';
    const cloudInput = {
      displayName: localProfileRef.current.displayName || cloudUser.displayName || 'Hyperdrive Pilot',
      bio: localProfileRef.current.bio,
      email: cloudUser.email || '',
      avatarId: localProfileRef.current.avatarId,
      customAvatarDataUrl: localProfileRef.current.customAvatarDataUrl ?? null,
      selectedVehicle: selectedVehicleId,
      selectedMap: selectedMapId,
      bodyColor: customMap[selectedVehicleId].bodyColor,
      secondaryColor: customMap[selectedVehicleId].secondaryColor,
      graphicsPreset: settings.performance.preset,
      bestTopSpeedKmh: hud.topSpeedKmh,
      totalDistanceKm: totalDistanceRef.current,
      bestDriftScore: hud.driftScore,
      playtimeSeconds: latestPlaytime,
      achievementRank: activeRank,
      lightSpeedUnlocked: lightSpeedAuthorizedRef.current,
      gold: goldRef.current,
      unlockedVehicles: unlockedVehiclesRef.current,
      ownedShopItems: ownedShopItemsRef.current,
      activeTheme: activeThemeRef.current,
      adminUnlocked: adminState.unlocked,
      hyperdriverX14Unlocked,
    };
    try {
      const saved = await saveCloudProfile(cloudUser.uid, cloudInput, {
        allowGoldSpend: true,
        existingProfile: cloudProfile,
        isOwnerAdmin: isOwnerAdminRef.current,
      });
      setCloudProfile(saved);
    } catch (err) {
      enqueuePendingCloudSync(cloudUser.uid, cloudInput);
      throw err;
    }
  }, [
    cloudUser,
    cloudProfile,
    selectedVehicleId,
    selectedMapId,
    customMap,
    settings.performance.preset,
    hud.topSpeedKmh,
    hud.driftScore,
    adminState.unlocked,
    hyperdriverX14Unlocked,
  ]);

  return (
    <div className="relative w-full h-full overflow-hidden bg-zinc-950">
      {/* Isolated Three.js WebGL Mount (only active when driving, paused, or in 3D Garage) */}
      <div
        ref={canvasMountRef}
        data-testid="game-canvas-container"
        className={`absolute inset-0 w-full h-full ${
          screen === 'title' && subModal !== 'garage' ? 'invisible pointer-events-none' : ''
        }`}
      />

      {/* Silky-smooth 60 FPS animated menu background — persists behind Title Menu, Settings, and all non-Garage menu modals */}
      {!showIntro && !worldLoading.active && screen === 'title' && subModal !== 'garage' && (
        <TitleAnimatedBackground
          styleId={titleBg}
          vehicleId={selectedVehicleId}
          customization={customMap[selectedVehicleId]}
          equippedAccessories={equippedAccessories}
          active
        />
      )}

      {/* Title Screen */}
      {screen === 'title' && subModal === 'none' && !showIntro && !worldLoading.active && (
        <TitleScreen
          currentVehicle={VEHICLES[selectedVehicleId]}
          currentMapId={selectedMapId}
          adminState={adminState}
          isAdminVerified={adminState.unlocked}
          playerName={localProfile.displayName}
          avatarId={localProfile.avatarId}
          customAvatarDataUrl={localProfile.customAvatarDataUrl}
          gold={gold}
          totalDistanceKm={totalDistanceKm}
          titleBg={titleBg}
          onSelectTitleBg={handleSelectTitleBg}
          onPlay={handlePlay}
          onOpenGarage={handleOpenGarage}
          onOpenShop={() => setSubModal('shop')}
          onOpenProfile={() => setSubModal('profile')}
          onOpenMap={() => setSubModal('map')}
          onOpenModes={() => setSubModal('modes')}
          onOpenCloud={() => setSubModal('cloud')}
          onOpenSettings={() => setSubModal('settings')}
          onRefreshGame={handleRefreshGame}
        />
      )}

      {/* Active Gameplay HUD */}
      {screen === 'playing' && subModal === 'none' && (
        <DrivingHud
          hud={hud}
          controls={settings.controls}
          speedUnit={settings.gameplay.speedUnit}
          onTouchInput={handleTouchInput}
          onCycleCamera={handleCycleCamera}
          onPause={handlePause}
          onResetCar={handleResetCar}
          onRefreshToNearestRoad={handleRefreshToNearestRoad}
          onOpenMap={handleOpenMapModal}
          onOpenModels={handleToggleModels}
          onOpenMultiplayer={() => setSubModal('multiplayer')}
          onOpenSettings={() => setSubModal('settings')}
          onToggleAdmin={handleToggleAdminFromHud}
          onSelectAdminTier={handleSelectAdminTier}
          onSetCruiseSpeed={handleSetCruiseSpeed}
          onSetLockedHp={handleSetLockedHp}
          onSetLockedMaxSpeedKmh={handleSetLockedMaxSpeedKmh}
          onSetWorldTimeScale={handleSetWorldTimeScale}
          onStartTimerAutopilot={handleStartTimerAutopilot}
          onStopTimerAutopilot={handleStopTimerAutopilot}
          onExitVehicle={handleExitVehicle}
          onEnterVehicle={handleEnterVehicle}
          onWalkJoystick={handleWalkJoystick}
          onWalkLook={handleWalkLook}
          onWalkJump={handleWalkJump}
          onFormJoystick={handleFormJoystick}
          onGameplayLook={handleGameplayLook}
          onTriggerVehicleJump={handleTriggerVehicleJump}
          onToggleMusicPlaying={handleToggleMusicPlaying}
          onToggleCameraLock={handleToggleCameraLock}
          onToggleUiHidden={handleToggleUiHidden}
          onToggleDoors={handleToggleDoors}
          onSendChat={handleSendMultiplayerChat}
          onHelicopterJoystick={handleHelicopterJoystick}
          onHelicopterVertical={handleHelicopterVertical}
          onHelicopterYaw={handleHelicopterYaw}
          onHelicopterBoost={handleHelicopterBoost}
          onToggleHelicopterEngine={handleToggleHelicopterEngine}
          onTriggerHelicopterTakeoff={handleTriggerHelicopterTakeoff}
          onTriggerHelicopterLand={handleTriggerHelicopterLand}
          onToggleHelicopterHover={handleToggleHelicopterHover}
          onAircraftJoystick={handleAircraftJoystick}
          onAircraftThrottle={handleAircraftThrottle}
          onAircraftVertical={handleAircraftVertical}
          onAircraftYaw={handleAircraftYaw}
          onAircraftBoost={handleAircraftBoost}
          onToggleAircraftEngine={handleToggleAircraftEngine}
          onTriggerAircraftTakeoff={handleTriggerAircraftTakeoff}
          onTriggerAircraftLand={handleTriggerAircraftLand}
          onToggleAircraftStability={handleToggleAircraftStability}
          onActivateLightSpeed={handleActivateLightSpeed}
          onDeactivateLightSpeed={handleDeactivateLightSpeed}
          onEnterSpaceTravel={handleEnterSpaceTravel}
          onExitSpaceTravel={handleExitSpaceTravel}
          onSelectSpaceDestination={handleSelectSpaceDestination}
          onToggleSpaceCruiseAssist={handleToggleSpaceCruiseAssist}
          onSetSpaceThrottlePct={handleSetSpaceThrottlePct}
        />
      )}

      {/* Non-Blocking Side-Docked Model Library Drawer */}
      {screen === 'playing' && subModal === 'none' && modelLibraryOpen && !hud.uiHidden && (
        <ModelLibraryModal
          activeModels={hud.activeModels}
          isOnStraightRoad={hud.isOnStraightRoad}
          onSpawnModel={handleSpawnModel}
          onDespawnModel={handleDespawnModel}
          onClearAllModels={handleClearAllModels}
          onJumpToStraightHighway={handleJumpToStraightHighway}
          onClose={handleCloseModels}
        />
      )}

      {/* Game Menu / Pause Hub Modal (Garage, World Map, Modes, Settings, Redeem Code, Reset, Main Menu) */}
      {screen === 'paused' && subModal === 'none' && (
        <PauseModal
          hyperdriverX14Unlocked={hyperdriverX14Unlocked}
          onRedeemCode={handleRedeemCode}
          onResume={handleResume}
          onResetToSpawn={() => {
            engineRef.current?.resetVehicleOnRoad();
            handleResume();
          }}
          onRestart={() => handleStartMode(activeMode)}
          onOpenGarage={handleOpenGarage}
          onOpenMap={() => setSubModal('map')}
          onOpenModes={() => setSubModal('modes')}
          onOpenMultiplayer={() => setSubModal('multiplayer')}
          onOpenCloud={() => setSubModal('cloud')}
          onOpenSettings={() => setSubModal('settings')}
          onOpenPhotoMode={() => {
            setSubModal('none');
            engineRef.current?.setPhotoModeActive(true);
            setPhotoModeOpen(true);
          }}
          onStartReplay={() => {
            engineRef.current?.startReplay();
            handleResume();
          }}
          onMainMenu={handleMainMenu}
        />
      )}

      {/* Challenge Complete / Result Modal */}
      {screen === 'gameover' && subModal === 'none' && (
        <ChallengeResultModal
          challenge={hud.challenge}
          topSpeedKmh={hud.topSpeedKmh}
          distanceKm={hud.distanceKm}
          onRetry={() => handleStartMode(activeMode)}
          onMainMenu={handleMainMenu}
        />
      )}

      {/* Sub-Modals */}
      {subModal === 'garage' && (
        <GarageModal
          selectedVehicleId={selectedVehicleId}
          customization={customMap[selectedVehicleId]}
          hyperdriverX14Unlocked={hyperdriverX14Unlocked}
          adminUnlocked={adminState.unlocked}
          totalDistanceKm={totalDistanceKm}
          gold={gold}
          unlockedVehicles={unlockedVehicles}
          equippedAccessories={equippedAccessories}
          activeCameraAngle={activeGarageAngle}
          doorsOpen={doorsOpen}
          autoRotate={autoRotate}
          onSelectVehicle={handleSelectVehicle}
          onBuyVehicle={handleBuyVehicle}
          onUpdateCustomization={handleUpdateCustomization}
          onSelectCameraAngle={handleSelectGarageAngle}
          onToggleDoors={handleToggleDoors}
          onToggleAutoRotate={handleToggleAutoRotate}
          onTogglePanoramic={(enabled) => engineRef.current?.setGaragePanoramic(enabled)}
          onGoToRedeemSettings={() => {
            ensureUnlockedVehicleActive();
            setSubModal('none');
            setScreen('paused');
            engineRef.current?.setScreen('paused', 'none');
          }}
          onOpenShop={() => setSubModal('shop')}
          onClose={handleCloseSubModal}
          onDriveNow={handlePlay}
          nitroLevel={getVehicleUpgrades(vehicleUpgradesMap, selectedVehicleId).nitroLevel}
          vehicleUpgrades={getVehicleUpgrades(vehicleUpgradesMap, selectedVehicleId)}
          onUpgradeNitro={handleUpgradeNitro}
          onUpgradeVehicleStat={handleUpgradeVehicleStat}
        />
      )}

      {subModal === 'shop' && (
        <ShopModal
          gold={gold}
          ownedItems={ownedShopItems}
          equippedAccessories={equippedAccessories}
          activeTheme={activeTheme}
          unlockedVehicles={unlockedVehicles}
          selectedVehicleId={selectedVehicleId}
          onBuyItem={handleBuyShopItem}
          onBuyVehicle={handleBuyVehicle}
          onSelectVehicle={handleSelectVehicle}
          onToggleAccessory={handleToggleAccessory}
          onSelectTheme={handleSelectTheme}
          onClose={handleCloseSubModal}
        />
      )}

      {subModal === 'profile' && (
        <ProfileModal
          displayName={localProfile.displayName}
          bio={localProfile.bio}
          avatarId={localProfile.avatarId}
          customAvatarDataUrl={localProfile.customAvatarDataUrl}
          playtimeSeconds={playtimeSeconds}
          uid={cloudUser?.uid ?? null}
          numericId={adminState.unlocked ? ADMIN_NUMERIC_ID : cloudProfile?.numericId ?? null}
          email={cloudUser?.email ?? null}
          gold={gold}
          totalDistanceKm={totalDistanceKm}
          unlockedVehicles={unlockedVehicles}
          hyperdriverX14Unlocked={hyperdriverX14Unlocked}
          viewerIsAdmin={adminState.unlocked}
          topSpeedKmh={hud.topSpeedKmh}
          bestDriftScore={hud.bestDriftScore ?? hud.driftScore}
          authBusy={authBusy}
          authError={authError}
          hasPasswordLinked={hasAccountPassword}
          emailVerified={Boolean(cloudUser?.emailVerified)}
          onUpdateProfile={handleUpdateLocalProfile}
          onUpdateCustomAvatar={handleUpdateCustomAvatar}
          onOpenAuthModal={handleOpenAuthModalFromSubModal}
          onSignOutGoogle={handleSignOutGoogle}
          onSetAccountPassword={handleSetAccountPassword}
          onResetPassword={handleResetPassword}
          onSendVerificationEmail={handleSendVerificationEmail}
          onOpenShop={() => setSubModal('shop')}
          onClose={handleCloseSubModal}
        />
      )}

      {subModal === 'map' && (
        <WorldMapModal
          currentMapId={selectedMapId}
          playerX={hud.playerX}
          playerZ={hud.playerZ}
          playerHeading={hud.playerHeading}
          onSelectMap={handleSelectMap}
          onTeleport={handleTeleportZone}
          onClose={handleCloseSubModal}
        />
      )}

      {subModal === 'modes' && (
        <GameModesModal
          multiplayerConnected={hud.multiplayer.connected}
          multiplayerPeersCount={hud.multiplayer.peersCount}
          onOpenMultiplayer={() => setSubModal('multiplayer')}
          onSelectMode={handleStartMode}
          onClose={handleCloseSubModal}
        />
      )}

      {subModal === 'multiplayer' && (
        <MultiplayerModal
          hud={hud}
          onCreateRoom={handleCreateMultiplayerRoom}
          onJoinRoom={handleJoinMultiplayerRoom}
          onLeaveRoom={handleLeaveMultiplayerRoom}
          onRefreshRooms={handleRefreshMultiplayerRooms}
          onStartMultiplayerRace={handleStartMultiplayerRace}
          onClose={handleCloseSubModal}
        />
      )}

      {subModal === 'cloud' && (
        <CloudLeaderboardModal
          user={cloudUser}
          cloudStatus={cloudStatus}
          cloudProfile={cloudProfile}
          currentMapId={selectedMapId}
          currentVehicleId={selectedVehicleId}
          sessionTopSpeedKmh={hud.topSpeedKmh}
          sessionDriftScore={hud.driftScore}
          sessionDistanceKm={hud.distanceKm}
          playtimeSeconds={playtimeSeconds}
          customAvatarDataUrl={localProfile.customAvatarDataUrl}
          lightSpeedUnlocked={lightSpeedAuthorized}
          unlockedVehicles={unlockedVehicles}
          adminEnabled={adminState.enabled}
          viewerIsAdmin={adminState.unlocked}
          onSyncSaveNow={handleSyncCloudSave}
          onOpenAuthModal={handleOpenAuthModalFromSubModal}
          onClose={handleCloseSubModal}
        />
      )}

      {subModal === 'settings' && (
        <SettingsModal
          settings={settings}
          adminState={adminState}
          user={cloudUser}
          authBusy={authBusy}
          authError={authError}
          telemetry={{
            fps: hud.fps,
            frameTimeMs: hud.frameTimeMs,
            physicsMs: hud.physicsMs,
            memoryMb: hud.memoryMb,
          }}
          onUpdateSettings={handleUpdateSettings}
          onSelectMusicStyle={handleSelectMusicStyle}
          onToggleMusicPlaying={handleToggleMusicPlaying}
          onSignInGoogle={handleSignInGoogle}
          onOpenAuthModal={handleOpenAuthModalFromSubModal}
          onSignOutGoogle={handleSignOutGoogle}
          onToggleAdminEnabled={handleToggleAdminEnabled}
          adminCommandVisible={adminCommandVisible}
          onToggleAdminCommandVisible={handleToggleAdminCommandVisible}
          onSelectAdminTier={handleSelectAdminTier}
          onOpenHudEditor={() => setHudEditorOpen(true)}
          onClose={handleCloseSubModal}
        />
      )}

      {/* Interactive HUD Layout Editor */}
      {hudEditorOpen && (
        <HudEditorModal
          initialElements={settings.controls.hudLayout.elements}
          onSave={(elements) => {
            const ok = handleUpdateSettings({
              ...settings,
              controls: {
                ...settings.controls,
                hudLayout: {
                  ...settings.controls.hudLayout,
                  preset: 'custom',
                  elements,
                  savedAt: Date.now(),
                },
              },
            });
            return ok;
          }}
          onClose={() => setHudEditorOpen(false)}
        />
      )}

      {/* Photo Mode Overlay */}
      {photoModeOpen && (
        <PhotoModeOverlay
          onCapture={() => engineRef.current?.capturePhotoDataUrl() ?? null}
          onClose={() => {
            setPhotoModeOpen(false);
            engineRef.current?.setPhotoModeActive(false);
          }}
        />
      )}

      {/* Floating Admin Command Panel (Stays interactive even when UI is hidden) */}
      {adminState.unlocked &&
        adminCommandVisible &&
        subModal === 'none' &&
        !showIntro &&
        !showStartupAuth && (
          <AdminCommandPanel
            uiHidden={hud.uiHidden}
            timeControlUnlocked={hud.timeControlUnlocked}
            mpConnected={hud.multiplayer.connected}
            mpPeers={hud.multiplayer.peers}
            onUnlock14D={handleAdminUnlock14D}
            onUnlockMoto={handleAdminUnlockMoto}
            onUnlockSuperHuman={handleAdminUnlockSuperHuman}
            onUnlockSamSet={handleAdminUnlockSamSet}
            onUnlockFlash={handleAdminUnlockFlash}
            onSetSuperHumanEnabled={handleAdminToggleSuperHuman}
            onStackHp={handleAdminStackHp}
            superHumanHpStacks={adminState.superHumanHpStacks}
            onUnlockAllCars={handleAdminUnlockAllCars}
            onGrantGold={handleAdminGrantGold}
            onSetGoldExact={handleAdminSetGoldExact}
            onSummonNpcSpeed={handleSummonNpcSpeed}
            onToggleTimeUi={handleToggleTimeControl}
            onTeleportToPlayer={handleTeleportToPlayer}
            onGiveVehicleInServer={handleGiveVehicleInServer}
            onGiveGoldInServer={handleGiveGoldInServer}
            onLightSpeedCommand={handleLightSpeedAdminCommand}
            onSelectAdminTier={handleSelectAdminTier}
            onSupremeMode={handleAdminSupremeMode}
            onToggleGodMode={handleAdminToggleGodMode}
            onSetGravity={handleAdminSetGravity}
            onSetWeatherPreset={handleAdminSetWeatherPreset}
            onBoostSpeed={handleAdminBoostSpeed}
            onTeleportCoords={handleAdminTeleportCoords}
            onClearTraffic={handleAdminClearTraffic}
            onResetWorld={handleAdminResetWorld}
            onSetSpawn={handleAdminSetSpawn}
            onGetDiagnostics={() => engineRef.current?.getDiagnosticsInfo() ?? null}
            onAnnounce={handleAdminAnnounce}
            grantedAdminNames={grantedAdminNames}
            onGiveAdminRole={handleGiveAdminRole}
            onClose={() => handleToggleAdminCommandVisible(false)}
          />
        )}

      {/* World Loading Overlay shown when lazily initializing/warming up 3D engine */}
      {worldLoading.active && (
        <LoadingOverlay
          title={worldLoading.title}
          stageLabel={worldLoading.stageLabel}
          progressPct={worldLoading.progressPct}
          mapName={MAPS_META[selectedMapId].name}
          vehicleName={VEHICLES[selectedVehicleId].name}
        />
      )}

      {/* Cinematic Intro Sequence: Start Gate -> Hyperdrive (6s) -> FavStudio (6s) -> Full Supercar Video */}
      {showIntro && (
        <IntroOverlay
          onComplete={handleCompleteIntro}
          onStartGatePassed={handleStartGatePassed}
          onUnlockAudio={handleRequestIntroAudio}
        />
      )}

      {/* Startup Login / Register Gate (Gmail & Password only) */}
      {!showIntro && showStartupAuth && (
        <AuthModal
          user={cloudUser}
          initialDisplayName={localProfile.displayName}
          initialAvatarId={localProfile.avatarId}
          authBusy={authBusy}
          authError={authError}
          onSaveProfileAndContinue={handleAuthSkipGuest}
          onSignInEmail={handleAuthSignInEmail}
          onResetPassword={handleResetPassword}
          onSendVerificationEmail={handleSendVerificationEmail}
          onCheckEmailVerified={handleCheckEmailVerified}
          onSignOut={handleSignOutGoogle}
          onSkipGuest={handleAuthSkipGuest}
          onClearAuthError={handleClearAuthError}
        />
      )}

      {/* Mandatory Password Setup Modal for previously signed-in Gmail/Admin accounts without a password */}
      {!showIntro && !showStartupAuth && needsPasswordSetup && cloudUser?.email && (
        <PasswordSetupModal
          email={cloudUser.email}
          isAdminEmail={isOwnerAdmin}
          onSetPassword={(pw) => handleSetAccountPassword(pw)}
          onSignOut={handleSignOutGoogle}
          onComplete={() => setPasswordLinkedUid(cloudUser.uid)}
        />
      )}

      {/* HYPERDRIVER X-14 Reward Unlock Celebration Modal */}
      {x14UnlockModalOpen && (
        <div
          data-testid="x14-unlock-celebration"
          className="fixed inset-0 z-50 bg-zinc-950/88 flex items-center justify-center p-4"
        >
          <div className="relative w-full max-w-md rounded-2xl bg-zinc-900 border-2 border-cyan-400 p-6 text-center shadow-[0_0_55px_rgba(0,240,255,0.35)]">
            <button
              type="button"
              aria-label="Close Unlock Celebration"
              onClick={() => setX14UnlockModalOpen(false)}
              className="absolute top-3.5 right-3.5 p-1.5 rounded-lg hover:bg-zinc-800 text-zinc-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="w-12 h-12 rounded-full bg-cyan-500/20 border border-cyan-400 mx-auto mb-3 flex items-center justify-center">
              <Sparkles className="w-6 h-6 text-cyan-300" />
            </div>

            <div className="text-[11px] font-bold uppercase tracking-[0.22em] text-cyan-300">
              REWARD: HYPERDRIVER14DAYS
            </div>
            <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
              HYPERDRIVE UNLOCKED!
            </h2>
            <p className="mt-1.5 text-xs text-zinc-300">
              Bespoke obsidian-carbon <span className="text-cyan-300 font-bold">HYPERDRIVER X-14</span> with articulated Butterfly Doors has been permanently added to your Garage.
            </p>

            <div className="mt-4 grid grid-cols-3 gap-2 p-3 rounded-xl bg-zinc-950 border border-zinc-800 font-mono-tabular">
              <div>
                <div className="text-[9px] text-zinc-400 uppercase">Power</div>
                <div className="text-sm font-bold text-cyan-300">2,400 HP</div>
              </div>
              <div>
                <div className="text-[9px] text-zinc-400 uppercase">Top Speed</div>
                <div className="text-sm font-bold text-white">2,400 KM/H</div>
              </div>
              <div>
                <div className="text-[9px] text-zinc-400 uppercase">Steering</div>
                <div className="text-sm font-bold text-amber-300">Sens 14</div>
              </div>
            </div>

            <div className="mt-5 flex items-center gap-2">
              <button
                type="button"
                data-testid="x14-celebration-garage-btn"
                onClick={() => {
                  setX14UnlockModalOpen(false);
                  handleOpenGarage();
                }}
                className="flex-1 py-2.5 px-4 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-zinc-950 font-display font-bold text-sm flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Wrench className="w-4 h-4" />
                <span>Inspect 360° Showcase</span>
              </button>
              <button
                type="button"
                onClick={() => setX14UnlockModalOpen(false)}
                className="py-2.5 px-4 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-100 text-xs font-semibold cursor-pointer"
              >
                Continue
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Km Car Unlock Banner */}
      {unlockBanner && (
        <div
          role="status"
          className="fixed top-14 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl bg-zinc-950 border border-emerald-400 text-emerald-200 shadow-2xl flex items-center gap-2 text-xs font-bold"
        >
          <Trophy className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{unlockBanner}</span>
        </div>
      )}

      {/* Verified Gmail Admin Mode Unlocked Notification */}
      {secretToast && (
        <div
          role="status"
          className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 rounded-xl bg-zinc-950 border border-amber-400 text-amber-300 shadow-2xl flex items-center gap-3"
        >
          <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0" />
          <div>
            <div className="font-display text-sm font-bold tracking-wider uppercase">
              Authorized Admin Account Verified
            </div>
            <div className="text-xs text-zinc-300">
              Admin (100K km/h), AdminS (1M km/h) &amp; AdminSSS+ (25,000 km/s · 50K HP stackable) Ready
            </div>
          </div>
        </div>
      )}

      {/* Offline Connectivity Indicator (auto-hides after 5s) */}
      <OfflineIndicator />

      {/* Landscape Orientation Advisory on Narrow Portrait Viewports */}
      {isPortraitWarning && !dismissPortrait && (
        <div
          className={`fixed inset-x-4 ${
            hud.screen === 'playing' ? 'bottom-28' : 'bottom-4'
          } z-50 p-3 rounded-xl bg-zinc-950/95 border border-amber-500/50 flex items-center justify-between gap-3 text-xs`}
        >
          <div className="flex items-center gap-2.5 text-zinc-200">
            <Smartphone className="w-5 h-5 text-amber-400 rotate-90 shrink-0" />
            <span>Rotate device to landscape for full racing controls.</span>
          </div>
          <button
            type="button"
            onClick={() => setDismissPortrait(true)}
            className="px-2.5 py-1 rounded bg-zinc-800 text-zinc-200 font-semibold shrink-0 cursor-pointer"
          >
            OK
          </button>
        </div>
      )}
    </div>
  );
}
