import React from 'react';
import { Camera, Check, Coins, DoorOpen, Eye, EyeOff, Flame, Gauge, Lock, Navigation, RotateCw, ShoppingBag, Sparkles, X, Zap } from 'lucide-react';
import { getNitroLevelStats, MAX_NITRO_LEVEL } from '../game/nitroSystem';
import {
  createDefaultVehicleUpgrades,
  getStatUpgradeBonusPct,
  getUpgradeCostGold,
  MAX_STAT_UPGRADE_LEVEL,
  VehicleUpgrades,
  VehicleUpgradeStat,
} from '../game/vehicleUpgrades';
import { SHOP_ITEMS } from '../game/shopData';
import {
  EquippedAccessoryId,
  ExhaustFinish,
  GarageCameraAngle,
  PaintFinish,
  RimStyle,
  SpoilerStyle,
  VehicleCustomization,
  VehicleStyleId,
} from '../game/types';
import {
  getVehiclePriceGold,
  getVehicleUnlockRequirementKm,
  isVehicleUnlocked,
  PAINT_PALETTE,
  VEHICLE_LIST,
} from '../game/vehiclesData';

interface GarageModalProps {
  selectedVehicleId: VehicleStyleId;
  customization: VehicleCustomization;
  hyperdriverX14Unlocked: boolean;
  adminUnlocked: boolean;
  totalDistanceKm: number;
  gold: number;
  unlockedVehicles: VehicleStyleId[];
  equippedAccessories: EquippedAccessoryId[];
  activeCameraAngle: GarageCameraAngle;
  doorsOpen: boolean;
  autoRotate: boolean;
  onSelectVehicle: (id: VehicleStyleId) => void;
  onBuyVehicle: (id: VehicleStyleId) => { ok: boolean; message: string };
  onUpdateCustomization: (next: VehicleCustomization) => void;
  onSelectCameraAngle: (angle: GarageCameraAngle) => void;
  onToggleDoors: () => void;
  onToggleAutoRotate: () => void;
  onGoToRedeemSettings: () => void;
  onOpenShop: () => void;
  onClose: () => void;
  onDriveNow: () => void;
  nitroLevel?: number;
  vehicleUpgrades?: VehicleUpgrades;
  onUpgradeNitro?: () => { ok: boolean; message: string };
  onUpgradeVehicleStat?: (stat: VehicleUpgradeStat) => { ok: boolean; message: string };
}

const FINISHES: { id: PaintFinish; label: string }[] = [
  { id: 'glossy', label: 'Glossy' },
  { id: 'metallic', label: 'Metallic' },
  { id: 'matte', label: 'Matte' },
  { id: 'pearlescent', label: 'Pearlescent' },
];

const RIMS: { id: RimStyle; label: string }[] = [
  { id: 'forged_y', label: 'Forged Y' },
  { id: 'turbine', label: 'Turbine' },
  { id: 'aero_disc', label: 'Aero Disc' },
  { id: 'deep_dish', label: 'Deep Dish' },
];

const SPOILERS: { id: SpoilerStyle; label: string }[] = [
  { id: 'active_gt', label: 'Active GT' },
  { id: 'swan_neck', label: 'Swan Neck' },
  { id: 'ducktail', label: 'Ducktail' },
  { id: 'none', label: 'Clean Deck' },
];

const CAMERA_ANGLES: { id: GarageCameraAngle; label: string }[] = [
  { id: 'exterior', label: 'Toàn cảnh' },
  { id: 'wheels', label: 'Mâm & Gầm' },
  { id: 'rear', label: 'Đuôi & Pô' },
  { id: 'interior', label: 'Nội thất' },
  { id: 'lighting', label: 'Đèn & Neon' },
];

const EXHAUST_FINISHES: { id: ExhaustFinish; label: string }[] = [
  { id: 'chrome', label: 'Chrome' },
  { id: 'titanium', label: 'Titanium' },
  { id: 'carbon', label: 'Carbon' },
  { id: 'gold', label: 'Gold' },
];

const NEON_COLORS = ['#00f0ff', '#f59e0b', '#f43f5e', '#10b981', '#a855f7', '#ffffff'];
const HEADLIGHT_TINTS = ['#e0f2fe', '#00f0ff', '#fef08a', '#fda4af', '#a5f3fc'];
const GARAGE_VEHICLES = VEHICLE_LIST.filter(
  (v) => v.id !== 'super_human' && v.id !== 'sam_set' && v.id !== 'the_flash',
);

export const GarageModal: React.FC<GarageModalProps> = ({
  selectedVehicleId,
  customization,
  hyperdriverX14Unlocked,
  adminUnlocked,
  totalDistanceKm,
  gold,
  unlockedVehicles,
  equippedAccessories,
  activeCameraAngle,
  doorsOpen,
  autoRotate,
  onSelectVehicle,
  onBuyVehicle,
  onUpdateCustomization,
  onSelectCameraAngle,
  onToggleDoors,
  onToggleAutoRotate,
  onGoToRedeemSettings,
  onOpenShop,
  onClose,
  onDriveNow,
  nitroLevel = 1,
  vehicleUpgrades,
  onUpgradeNitro,
  onUpgradeVehicleStat,
}) => {
  const [tab, setTab] = React.useState<'vehicles' | 'upgrades' | 'paint' | 'aero' | 'stance'>('vehicles');
  const [buyFeedback, setBuyFeedback] = React.useState<{ ok: boolean; message: string } | null>(null);
  const [upgradeFeedback, setUpgradeFeedback] = React.useState<{ ok: boolean; message: string } | null>(null);
  const [panoramicView, setPanoramicView] = React.useState(false);
  const activeUpgrades = vehicleUpgrades ?? {
    ...createDefaultVehicleUpgrades(),
    nitroLevel,
  };
  const nitroStats = getNitroLevelStats(activeUpgrades.nitroLevel);
  React.useEffect(() => {
    setBuyFeedback(null);
    setUpgradeFeedback(null);
  }, [selectedVehicleId]);

  const visibleVehicles = React.useMemo(
    () =>
      adminUnlocked
        ? GARAGE_VEHICLES.concat(VEHICLE_LIST.filter((v) => v.id === 'the_flash'))
        : GARAGE_VEHICLES,
    [adminUnlocked],
  );
  const activeSpec =
    visibleVehicles.find((v) => v.id === selectedVehicleId) ?? visibleVehicles[0];
  const isX14 = activeSpec.id === 'hyperdriver_x14';
  const isMoto = activeSpec.vehicleType === 'motorcycle';
  const isHeli = activeSpec.vehicleType === 'helicopter';
  const isJet = activeSpec.vehicleType === 'aircraft' || activeSpec.id === 'nasa_x43';
  const reqKm = getVehicleUnlockRequirementKm(activeSpec.id);
  const priceGold = getVehiclePriceGold(activeSpec.id);
  const isUnlocked = isVehicleUnlocked(
    activeSpec.id,
    totalDistanceKm,
    unlockedVehicles,
    hyperdriverX14Unlocked,
    adminUnlocked,
  );
  const isLocked = !isUnlocked;

  const accessoryNames = equippedAccessories
    .map((accId) => SHOP_ITEMS.find((s) => s.accessoryId === accId)?.name)
    .filter((name): name is string => Boolean(name));

  if (panoramicView) {
    return (
      <div
        data-testid="garage-modal-panoramic"
        className="fixed inset-0 z-30 pointer-events-none flex items-end justify-center pb-5 px-4"
      >
        <button
          type="button"
          data-testid="garage-exit-panoramic-btn"
          onClick={() => setPanoramicView(false)}
          className="pointer-events-auto px-4 py-2 rounded-xl bg-zinc-950/90 hover:bg-zinc-900 border border-cyan-400/60 text-cyan-200 font-display font-bold text-xs tracking-wider uppercase flex items-center gap-2 shadow-2xl cursor-pointer transition-colors"
        >
          <Eye className="w-4 h-4 text-cyan-300" />
          <span>Hiện lại UI Garage</span>
        </button>
      </div>
    );
  }

  return (
    <div
      data-testid="garage-modal"
      className="fixed inset-0 z-30 pointer-events-none flex flex-col justify-between p-2.5 sm:p-4"
    >
      {/* Top Bar: Header & Specs */}
      <div className="flex items-start justify-between gap-2 flex-wrap lg:flex-nowrap">
        <div
          className={`pointer-events-auto bg-zinc-950/92 border rounded-xl px-3 py-1.5 max-w-[430px] xl:max-w-[500px] min-w-0 shrink ${
            isX14
              ? 'border-cyan-400/70 shadow-[0_0_24px_rgba(0,240,255,0.18)]'
              : 'border-zinc-800'
          }`}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div
                className={`text-[9.5px] font-semibold uppercase tracking-wider flex items-center gap-1.5 flex-wrap ${
                  isX14 ? 'text-cyan-300' : 'text-amber-400'
                }`}
              >
                <span className="truncate">
                  {isX14 ? '7TH CAR · APEX PROTOTYPE' : activeSpec.category}
                </span>
                {isX14 && (
                  <span className="px-1 py-0.5 rounded bg-cyan-500/20 border border-cyan-400/50 text-[8.5px] font-bold">
                    CODE: HYPERDRIVER14DAYS
                  </span>
                )}
              </div>
              <h2 className="font-display text-base sm:text-lg font-bold text-white flex items-center gap-1.5 truncate">
                <span className="truncate">{activeSpec.name}</span>
                {isLocked && <Lock className="w-3.5 h-3.5 text-amber-300 shrink-0" />}
              </h2>
            </div>
            <div className="text-right font-mono-tabular whitespace-nowrap shrink-0">
              <div
                className={`text-xs sm:text-sm font-bold ${
                  isX14 ? 'text-cyan-300' : 'text-amber-400'
                }`}
              >
                {activeSpec.horsepower.toLocaleString()} HP
              </div>
              <div className="text-[10.5px] text-zinc-200 font-semibold">
                {activeSpec.maxSpeedKmh.toLocaleString()} KM/H
              </div>
              <div className="text-[9.5px] text-zinc-400">
                {isX14
                  ? 'STEERING SENSITIVITY: 14'
                  : `${activeSpec.torqueNm.toLocaleString()} Nm · ${activeSpec.weightKg} kg`}
              </div>
            </div>
          </div>
          <p className="mt-0.5 text-[10.5px] text-zinc-300 leading-snug line-clamp-1">{activeSpec.tagline}</p>
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5 flex-wrap lg:flex-nowrap justify-end shrink-0">
          {/* 5 Garage Camera Presets */}
          <div className="flex items-center gap-1 px-1.5 py-1 rounded-lg bg-zinc-950/92 border border-zinc-800">
            <Camera className="w-3.5 h-3.5 text-sky-400 mr-0.5 hidden sm:block" />
            {CAMERA_ANGLES.map((cam) => (
              <button
                key={cam.id}
                type="button"
                data-testid={`garage-cam-${cam.id}`}
                onClick={() => onSelectCameraAngle(cam.id)}
                className={`px-1.5 py-1 rounded text-[10.5px] font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                  activeCameraAngle === cam.id
                    ? 'bg-sky-500 text-zinc-950'
                    : 'bg-zinc-900 text-zinc-300 hover:bg-zinc-800'
                }`}
              >
                {cam.label}
              </button>
            ))}
          </div>

          {(isX14 || isHeli) && (
            <button
              type="button"
              data-testid="garage-doors-toggle"
              onClick={onToggleDoors}
              className={`px-2.5 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                doorsOpen
                  ? 'bg-cyan-500 text-zinc-950 border-cyan-300'
                  : 'bg-zinc-950/90 hover:bg-zinc-800 border-cyan-500/60 text-cyan-200'
              }`}
            >
              <DoorOpen className="w-3.5 h-3.5" />
              <span>{doorsOpen ? 'Close Doors' : 'Open Doors'}</span>
            </button>
          )}

          <button
            type="button"
            data-testid="garage-autorotate-toggle"
            onClick={onToggleAutoRotate}
            className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap ${
              autoRotate
                ? 'bg-zinc-800 border-zinc-600 text-zinc-100'
                : 'bg-zinc-950/90 border-zinc-800 text-zinc-400'
            }`}
          >
            <RotateCw className="w-3.5 h-3.5 text-sky-400" />
            <span className="hidden sm:inline">{autoRotate ? '360°: ON' : '360°: OFF'}</span>
          </button>

          <button
            type="button"
            data-testid="garage-panoramic-btn"
            onClick={() => setPanoramicView(true)}
            className="px-2.5 py-1.5 rounded-lg border bg-zinc-950/90 hover:bg-zinc-800 border-cyan-400/55 text-cyan-200 text-xs font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
            title="Xem toàn cảnh xe không bị che UI"
          >
            <EyeOff className="w-3.5 h-3.5 text-cyan-300" />
            <span>Xem toàn cảnh</span>
          </button>

          {isLocked ? (
            isX14 ? (
              <button
                type="button"
                data-testid="garage-unlock-cta"
                onClick={onGoToRedeemSettings}
                className="px-3 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-zinc-950 font-display font-bold text-xs tracking-wide flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Enter Code in Pause Menu</span>
              </button>
            ) : priceGold > 0 ? (
              <button
                type="button"
                data-testid="garage-buy-vehicle-btn"
                onClick={() => {
                  const res = onBuyVehicle(activeSpec.id);
                  setBuyFeedback(res);
                }}
                className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 font-display font-bold text-xs tracking-wide flex items-center gap-1 cursor-pointer shadow-lg whitespace-nowrap"
              >
                <Coins className="w-3.5 h-3.5" />
                <span>Buy {priceGold.toLocaleString()} Gold</span>
              </button>
            ) : (
              <div
                data-testid="garage-km-locked-badge"
                className="px-2.5 py-1.5 rounded-lg bg-zinc-950/95 border border-amber-500/50 text-amber-300 font-display font-bold text-xs flex items-center gap-1 whitespace-nowrap"
              >
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Lái {reqKm} km ({Math.min(reqKm, totalDistanceKm).toFixed(1)}/{reqKm})
                </span>
              </div>
            )
          ) : (
            <button
              type="button"
              data-testid="garage-drive-btn"
              onClick={onDriveNow}
              className="px-3 py-1.5 rounded-lg font-display font-bold text-xs sm:text-sm tracking-wide flex items-center gap-1 cursor-pointer whitespace-nowrap bg-amber-500 hover:bg-amber-400 text-zinc-950"
            >
              <Check className="w-4 h-4" />
              <span>
                {isJet ? 'Fly NASA X-43' : isHeli ? 'Fly Helicopter' : isMoto ? 'Ride Motohyper' : 'Drive Car'}
              </span>
            </button>
          )}

          <button
            type="button"
            aria-label="Close Garage"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-zinc-950/90 hover:bg-zinc-800 border border-zinc-700 text-zinc-100 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Helicopter Information Panel (Visible when Valkyrie H-1500 is selected) */}
      {isHeli && (
        <div
          data-testid="garage-heli-info-panel"
          className="pointer-events-auto self-start max-w-[430px] bg-zinc-950/92 border border-sky-400/60 rounded-xl px-3 py-2 text-[11px] text-zinc-200 space-y-1 shadow-lg"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold uppercase tracking-wider text-sky-300">
              HELICOPTER FLIGHT SYSTEM · 6-DoF
            </span>
            <span className="px-1.5 py-0.5 rounded bg-sky-500/20 border border-sky-400/50 text-[9.5px] font-bold text-sky-200">
              VTOL AIRCRAFT
            </span>
          </div>
          <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-[10.5px] text-zinc-300">
            <div>Rotor: 4-Blade Articulated + Tail</div>
            <div>Airspeed: {activeSpec.maxSpeedKmh.toLocaleString()} km/h</div>
            <div>Modes: Takeoff · Land · Auto Hover</div>
            <div>Cabin: Sliding Doors + Avionics</div>
          </div>
          <div className="pt-1 border-t border-zinc-800 text-[10px] text-zinc-400">
            Controls: <span className="text-zinc-200">WASD / Joystick</span> Cyclic ·{' '}
            <span className="text-zinc-200">Space / X</span> Ascend / Descend ·{' '}
            <span className="text-zinc-200">Q / E</span> Yaw ·{' '}
            <span className="text-zinc-200">T</span> Takeoff ·{' '}
            <span className="text-zinc-200">G</span> Land ·{' '}
            <span className="text-zinc-200">V</span> Hover ·{' '}
            <span className="text-zinc-200">I</span> Engine
          </div>
        </div>
      )}

      {/* NASA X-43 Hypersonic Aircraft Panel */}
      {isJet && (
        <div
          data-testid="garage-x43-info-panel"
          className="pointer-events-auto self-start max-w-[445px] bg-zinc-950/92 border border-cyan-400/65 rounded-xl px-3 py-2 text-[11px] text-zinc-200 space-y-1 shadow-lg"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold uppercase tracking-wider text-cyan-300">
              NASA X-43 · HYPERSONIC SCRAMJET
            </span>
            <span className="text-[10px] font-mono-tabular font-bold text-amber-300">
              EXACT 12,000 KM/H (MACH 9.7)
            </span>
          </div>
          <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-[10.5px] text-zinc-300">
            <div>Airframe: Lifting-Body + Twin Canted Tails</div>
            <div>Price: 5,000 Gold · Gear Retracts</div>
            <div>FX: Mach Cone · Thermal Glow</div>
            <div>Audio: Dual Scramjet Shockwave</div>
          </div>
          <div className="pt-1 border-t border-zinc-800 text-[10px] text-zinc-400">
            Controls: <span className="text-zinc-200">W/S</span> Throttle ·{' '}
            <span className="text-zinc-200">A/D</span> Roll ·{' '}
            <span className="text-zinc-200">Space / X</span> Climb / Dive ·{' '}
            <span className="text-zinc-200">Q / E</span> Rudder ·{' '}
            <span className="text-zinc-200">T</span> Takeoff ·{' '}
            <span className="text-zinc-200">G</span> Land ·{' '}
            <span className="text-zinc-200">V</span> Level ·{' '}
            <span className="text-zinc-200">I</span> Engine
          </div>
        </div>
      )}

      {/* Bottom Dock: Leaves 3D Rotating Vehicle Unobstructed in Center */}
      <div className="pointer-events-auto mx-auto w-full max-w-6xl bg-zinc-950/92 border border-zinc-800 rounded-xl p-2.5 sm:p-3">
        <div className="flex items-center justify-between gap-2 border-b border-zinc-800 pb-1.5 mb-2 flex-wrap">
          <div className="flex items-center gap-1.5 flex-wrap">
            {(
              [
                ['vehicles', `Fleet (${GARAGE_VEHICLES.length})`],
                ['upgrades', 'Upgrades'],
                ['paint', 'Sơn, Đèn & Tem'],
                ['aero', 'Mâm, Cánh gió & Kính'],
                ['stance', 'Neon, Pô & Gầm'],
              ] as const
            ).map(([t, label]) => (
              <button
                key={t}
                type="button"
                data-testid={`garage-tab-${t}`}
                onClick={() => setTab(t)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                  tab === t
                    ? 'bg-amber-500 text-zinc-950'
                    : 'bg-zinc-900 text-zinc-300 hover:bg-zinc-800'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <span
              data-testid="garage-gold-balance"
              className="px-2.5 py-1 rounded-md bg-zinc-900 border border-amber-500/40 text-amber-300 text-[11px] font-mono-tabular font-bold flex items-center gap-1"
            >
              <Coins className="w-3.5 h-3.5" />
              <span>{gold.toLocaleString()} Gold</span>
            </span>
            {accessoryNames.length > 0 && (
              <span className="hidden lg:inline text-[11px] text-emerald-300 font-medium">
                Phụ kiện: {accessoryNames.length} đang gắn
              </span>
            )}
            <button
              type="button"
              data-testid="garage-open-shop-btn"
              onClick={onOpenShop}
              className="px-2.5 py-1 rounded-md bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/50 text-amber-300 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>Shop Phụ kiện</span>
            </button>
          </div>
        </div>

        {buyFeedback && (
          <div
            data-testid="garage-buy-feedback"
            className={`mb-2 px-3 py-1.5 rounded-lg border text-xs font-semibold ${
              buyFeedback.ok
                ? 'bg-emerald-500/15 border-emerald-400/60 text-emerald-200'
                : 'bg-rose-500/15 border-rose-400/60 text-rose-200'
            }`}
          >
            {buyFeedback.message}
          </div>
        )}

        {tab === 'vehicles' && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 max-h-[36vh] overflow-y-auto custom-scroll pr-0.5">
            {GARAGE_VEHICLES.map((v) => {
              const selected = v.id === selectedVehicleId;
              const vX14 = v.id === 'hyperdriver_x14';
              const vMoto = v.vehicleType === 'motorcycle';
              const vHeli = v.vehicleType === 'helicopter';
              const vJet = v.vehicleType === 'aircraft' || v.id === 'nasa_x43';
              const vUnlocked = isVehicleUnlocked(
                v.id,
                totalDistanceKm,
                unlockedVehicles,
                hyperdriverX14Unlocked,
                adminUnlocked,
              );
              const vReqKm = getVehicleUnlockRequirementKm(v.id);
              const vPrice = getVehiclePriceGold(v.id);
              const compactSpeedText = `${v.maxSpeedKmh.toLocaleString()} km/h`;
              const compactHpText = `${v.horsepower.toLocaleString()} HP`;
              return (
                <button
                  key={v.id}
                  type="button"
                  data-testid={`garage-car-${v.id}`}
                  onClick={() => onSelectVehicle(v.id)}
                  className={`p-1.5 sm:p-2 rounded-lg border text-left transition-colors cursor-pointer ${
                    selected
                      ? vX14 || vJet
                        ? 'bg-cyan-500/15 border-cyan-400 text-white'
                        : vHeli
                          ? 'bg-sky-500/15 border-sky-400 text-white'
                          : vMoto
                            ? 'bg-violet-500/15 border-violet-400 text-white'
                            : 'bg-amber-500/15 border-amber-400 text-white'
                      : vX14 || vJet
                        ? 'bg-zinc-900/95 border-cyan-500/40 text-zinc-200 hover:border-cyan-400'
                        : vHeli
                          ? 'bg-zinc-900/95 border-sky-500/40 text-zinc-200 hover:border-sky-400'
                          : vMoto
                            ? 'bg-zinc-900/95 border-violet-500/40 text-zinc-200 hover:border-violet-400'
                            : 'bg-zinc-900/90 border-zinc-800 text-zinc-300 hover:border-zinc-600'
                  }`}
                >
                  <div className="flex items-start justify-between gap-1">
                    <span className="text-[11px] font-bold leading-tight truncate">{v.name}</span>
                    {!vUnlocked ? (
                      <Lock className="w-3 h-3 text-amber-300 shrink-0" />
                    ) : vX14 ? (
                      <Sparkles className="w-3 h-3 shrink-0 text-cyan-300" />
                    ) : vJet ? (
                      <span className="px-1 rounded bg-cyan-500/20 border border-cyan-400/50 text-[8px] font-bold text-cyan-300 shrink-0">
                        JET
                      </span>
                    ) : vHeli ? (
                      <span className="px-1 rounded bg-sky-500/20 border border-sky-400/50 text-[8px] font-bold text-sky-300 shrink-0">
                        HELI
                      </span>
                    ) : null}
                  </div>
                  <div className="text-[9.5px] text-zinc-400 truncate mt-0.5">
                    {!vUnlocked
                      ? vX14
                        ? 'Gift Code'
                        : vPrice > 0
                          ? `${vPrice.toLocaleString()} Gold`
                          : `${vReqKm} km unlock`
                      : vReqKm === 0 && !vX14 && vPrice === 0
                        ? 'FREE'
                        : 'UNLOCKED'}
                  </div>
                  <div
                    className={`mt-0.5 text-[10px] font-mono-tabular font-semibold truncate ${
                      vX14 || vJet
                        ? 'text-cyan-300'
                        : vHeli
                          ? 'text-sky-300'
                          : vMoto
                            ? 'text-violet-300'
                            : 'text-amber-400'
                    }`}
                  >
                    {compactHpText} · {compactSpeedText}
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {tab === 'paint' && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div>
              <div className="text-zinc-400 mb-1.5 font-medium">Màu thân xe</div>
              <div className="flex flex-wrap items-center gap-1.5">
                {PAINT_PALETTE.map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    aria-label={`Body color ${c.name}`}
                    onClick={() =>
                      onUpdateCustomization({ ...customization, bodyColor: c.hex })
                    }
                    className={`w-6 h-6 rounded-full border-2 cursor-pointer transition-transform ${
                      customization.bodyColor === c.hex
                        ? 'border-white scale-110'
                        : 'border-zinc-700 hover:scale-105'
                    }`}
                    style={{ backgroundColor: c.hex }}
                  />
                ))}
              </div>
            </div>

            <div>
              <div className="text-zinc-400 mb-1.5 font-medium">Bề mặt sơn &amp; Tem sọc</div>
              <div className="flex items-center gap-1.5 flex-wrap mb-2">
                {FINISHES.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() =>
                      onUpdateCustomization({ ...customization, paintFinish: f.id })
                    }
                    className={`px-2 py-1 rounded text-[11px] font-medium border cursor-pointer ${
                      customization.paintFinish === f.id
                        ? 'bg-amber-500 text-zinc-950 border-amber-400 font-bold'
                        : 'bg-zinc-900 text-zinc-300 border-zinc-700 hover:bg-zinc-800'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-testid="garage-stripe-toggle"
                  onClick={() =>
                    onUpdateCustomization({
                      ...customization,
                      stripeEnabled: !customization.stripeEnabled,
                    })
                  }
                  className={`px-2.5 py-1 rounded border text-[11px] font-semibold cursor-pointer ${
                    customization.stripeEnabled
                      ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                      : 'bg-zinc-900 border-zinc-700 text-zinc-400'
                  }`}
                >
                  Tem sọc đua: {customization.stripeEnabled ? 'BẬT' : 'TẮT'}
                </button>
                {NEON_COLORS.slice(0, 4).map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    aria-label={`Stripe color ${hex}`}
                    onClick={() =>
                      onUpdateCustomization({
                        ...customization,
                        stripeEnabled: true,
                        stripeColor: hex,
                      })
                    }
                    className={`w-5 h-5 rounded-full border cursor-pointer ${
                      customization.stripeColor === hex ? 'border-white scale-110' : 'border-zinc-700'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
            </div>

            <div>
              <div className="text-zinc-400 mb-1.5 font-medium">Màu đèn pha LED</div>
              <div className="flex items-center gap-2 mb-2">
                {HEADLIGHT_TINTS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    aria-label={`Headlight tint ${hex}`}
                    onClick={() =>
                      onUpdateCustomization({ ...customization, headlightTint: hex })
                    }
                    className={`w-6 h-6 rounded-full border-2 cursor-pointer ${
                      (customization.headlightTint ?? '#e0f2fe') === hex
                        ? 'border-white scale-110'
                        : 'border-zinc-700'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
              <div className="text-zinc-400 mb-1 font-medium">Màu kẹp phanh</div>
              <div className="flex items-center gap-2">
                {['#ef4444', '#f59e0b', '#00f0ff', '#10b981', '#e4e4e7'].map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    aria-label={`Caliper color ${hex}`}
                    onClick={() =>
                      onUpdateCustomization({ ...customization, caliperColor: hex })
                    }
                    className={`w-5 h-5 rounded-full border cursor-pointer ${
                      customization.caliperColor === hex ? 'border-white scale-110' : 'border-zinc-700'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === 'aero' && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div>
              <div className="text-zinc-400 mb-1.5 font-medium">Mâm xe (Wheel Rims)</div>
              <div className="grid grid-cols-2 gap-1.5">
                {RIMS.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() =>
                      onUpdateCustomization({ ...customization, rimStyle: r.id })
                    }
                    className={`px-2 py-1.5 rounded border cursor-pointer ${
                      customization.rimStyle === r.id
                        ? 'bg-amber-500 text-zinc-950 border-amber-400 font-semibold'
                        : 'bg-zinc-900 text-zinc-300 border-zinc-700'
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-zinc-400 mb-1.5 font-medium">Cánh gió sau (Spoiler)</div>
              <div className="grid grid-cols-2 gap-1.5">
                {SPOILERS.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() =>
                      onUpdateCustomization({ ...customization, spoilerStyle: s.id })
                    }
                    className={`px-2 py-1.5 rounded border cursor-pointer ${
                      customization.spoilerStyle === s.id
                        ? 'bg-amber-500 text-zinc-950 border-amber-400 font-semibold'
                        : 'bg-zinc-900 text-zinc-300 border-zinc-700'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <div>
                <label className="flex justify-between text-zinc-400 mb-1">
                  <span>Độ tối kính (Window Tint)</span>
                  <span className="font-mono-tabular">{Math.round(customization.windowTint * 100)}%</span>
                </label>
                <input
                  type="range"
                  min={0.15}
                  max={0.85}
                  step={0.05}
                  value={customization.windowTint}
                  onChange={(e) =>
                    onUpdateCustomization({
                      ...customization,
                      windowTint: Number(e.target.value),
                    })
                  }
                  className="w-full accent-amber-500"
                />
              </div>

              <div className="flex items-center gap-2">
                <label className="text-zinc-400 whitespace-nowrap" htmlFor="plate-input">
                  Biển số
                </label>
                <input
                  id="plate-input"
                  type="text"
                  maxLength={8}
                  value={customization.licensePlate}
                  onChange={(e) =>
                    onUpdateCustomization({
                      ...customization,
                      licensePlate: e.target.value,
                    })
                  }
                  className="w-full px-2 py-1 rounded bg-zinc-900 border border-zinc-700 text-zinc-100 font-mono uppercase text-xs"
                />
              </div>
            </div>
          </div>
        )}

        {tab === 'stance' && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-zinc-300 font-medium">Đèn gầm Neon</span>
                <button
                  type="button"
                  data-testid="garage-underglow-toggle"
                  onClick={() =>
                    onUpdateCustomization({
                      ...customization,
                      underglowEnabled: !customization.underglowEnabled,
                    })
                  }
                  className={`px-2.5 py-1 rounded border text-[11px] font-bold cursor-pointer ${
                    customization.underglowEnabled
                      ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                      : 'bg-zinc-900 border-zinc-700 text-zinc-400'
                  }`}
                >
                  {customization.underglowEnabled ? 'BẬT' : 'TẮT'}
                </button>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {NEON_COLORS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    aria-label={`Underglow color ${hex}`}
                    onClick={() =>
                      onUpdateCustomization({
                        ...customization,
                        underglowEnabled: true,
                        underglowColor: hex,
                      })
                    }
                    className={`w-6 h-6 rounded-full border-2 cursor-pointer ${
                      (customization.underglowColor ?? '#00f0ff') === hex
                        ? 'border-white scale-110'
                        : 'border-zinc-700'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
            </div>

            <div>
              <div className="text-zinc-400 mb-1.5 font-medium">Chất liệu ống xả (Exhaust)</div>
              <div className="grid grid-cols-2 gap-1.5">
                {EXHAUST_FINISHES.map((ex) => (
                  <button
                    key={ex.id}
                    type="button"
                    onClick={() =>
                      onUpdateCustomization({ ...customization, exhaustFinish: ex.id })
                    }
                    className={`px-2 py-1.5 rounded border cursor-pointer ${
                      (customization.exhaustFinish ?? 'chrome') === ex.id
                        ? 'bg-amber-500 text-zinc-950 border-amber-400 font-semibold'
                        : 'bg-zinc-900 text-zinc-300 border-zinc-700'
                    }`}
                  >
                    {ex.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div>
                <label className="flex justify-between text-zinc-300 mb-1">
                  <span>Hạ / Nâng gầm (Ride Height)</span>
                  <span className="font-mono-tabular">
                    {(customization.rideHeightMm ?? 0) > 0
                      ? `+${customization.rideHeightMm} mm`
                      : `${customization.rideHeightMm ?? 0} mm`}
                  </span>
                </label>
                <input
                  type="range"
                  data-testid="garage-ride-height-slider"
                  min={-25}
                  max={25}
                  step={5}
                  value={customization.rideHeightMm ?? 0}
                  onChange={(e) =>
                    onUpdateCustomization({
                      ...customization,
                      rideHeightMm: Number(e.target.value),
                    })
                  }
                  className="w-full accent-amber-500"
                />
              </div>

              <div>
                <label className="flex justify-between text-zinc-300 mb-1">
                  <span>Góc nghiêng bánh (Camber)</span>
                  <span className="font-mono-tabular">{customization.camberDeg ?? 0}°</span>
                </label>
                <input
                  type="range"
                  data-testid="garage-camber-slider"
                  min={-6}
                  max={0}
                  step={1}
                  value={customization.camberDeg ?? 0}
                  onChange={(e) =>
                    onUpdateCustomization({
                      ...customization,
                      camberDeg: Number(e.target.value),
                    })
                  }
                  className="w-full accent-amber-500"
                />
              </div>
            </div>
          </div>
        )}

        {tab === 'upgrades' && (
          <div data-testid="garage-upgrades-panel" className="space-y-2.5 max-h-[38vh] overflow-y-auto custom-scroll pr-0.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-zinc-900/90 border border-cyan-500/35">
              <div className="flex items-center gap-2 text-cyan-200 font-semibold">
                <Zap className="w-4 h-4 text-cyan-300 shrink-0" />
                <span>
                  Nâng cấp riêng cho <strong className="text-white">{activeSpec.name}</strong>
                </span>
              </div>
              <span className="text-[10.5px] text-zinc-400">
                Mỗi xe nâng cấp độc lập — không dùng chung với xe khác
              </span>
            </div>

            {upgradeFeedback && (
              <div
                data-testid="garage-upgrade-feedback"
                className={`px-3 py-1.5 rounded-lg border text-[11px] font-semibold ${
                  upgradeFeedback.ok
                    ? 'bg-emerald-500/15 border-emerald-400/60 text-emerald-200'
                    : 'bg-rose-500/15 border-rose-400/60 text-rose-200'
                }`}
              >
                {upgradeFeedback.message}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {([
                {
                  stat: 'speed' as const,
                  title: 'Tốc độ (Speed)',
                  level: activeUpgrades.speedLevel,
                  maxLevel: MAX_STAT_UPGRADE_LEVEL,
                  bonusText: `+${getStatUpgradeBonusPct(activeUpgrades.speedLevel)}% (Max +100%)`,
                  detailText: `${Math.round(activeSpec.maxSpeedKmh * (1 + getStatUpgradeBonusPct(activeUpgrades.speedLevel) / 100)).toLocaleString()} km/h`,
                  accentBorder: 'border-sky-500/45',
                  accentBar: 'bg-sky-400',
                  accentText: 'text-sky-300',
                  iconBg: 'bg-sky-500/15 border-sky-400/40',
                  icon: <Gauge className="w-4 h-4 text-sky-300" />,
                },
                {
                  stat: 'steering' as const,
                  title: 'Độ nhạy đánh lái',
                  level: activeUpgrades.steeringLevel,
                  maxLevel: MAX_STAT_UPGRADE_LEVEL,
                  bonusText: `+${getStatUpgradeBonusPct(activeUpgrades.steeringLevel)}% (Max +100%)`,
                  detailText: 'Vô lăng gắt & nhạy hơn, giữ cân bằng',
                  accentBorder: 'border-violet-500/45',
                  accentBar: 'bg-violet-400',
                  accentText: 'text-violet-300',
                  iconBg: 'bg-violet-500/15 border-violet-400/40',
                  icon: <Navigation className="w-4 h-4 text-violet-300" />,
                },
                {
                  stat: 'hp' as const,
                  title: 'HP (Mã lực)',
                  level: activeUpgrades.hpLevel,
                  maxLevel: MAX_STAT_UPGRADE_LEVEL,
                  bonusText: `+${getStatUpgradeBonusPct(activeUpgrades.hpLevel)}% (Max +100%)`,
                  detailText: `${Math.round(activeSpec.horsepower * (1 + getStatUpgradeBonusPct(activeUpgrades.hpLevel) / 100)).toLocaleString()} HP`,
                  accentBorder: 'border-amber-500/45',
                  accentBar: 'bg-amber-400',
                  accentText: 'text-amber-300',
                  iconBg: 'bg-amber-500/15 border-amber-400/40',
                  icon: <Zap className="w-4 h-4 text-amber-300" />,
                },
                {
                  stat: 'nitro' as const,
                  title: 'Nitro Boost',
                  level: activeUpgrades.nitroLevel,
                  maxLevel: MAX_NITRO_LEVEL,
                  bonusText: `+${nitroStats.speedBoostPct}% SPD & HP`,
                  detailText: `${nitroStats.maxEnergy.toLocaleString()} E · ${nitroStats.durationSec}s`,
                  accentBorder: 'border-cyan-500/45',
                  accentBar: 'bg-cyan-400',
                  accentText: 'text-cyan-300',
                  iconBg: 'bg-cyan-500/15 border-cyan-400/40',
                  icon: <Flame className="w-4 h-4 text-cyan-300" />,
                },
              ]).map((row) => {
                const cost = getUpgradeCostGold(activeUpgrades, row.stat);
                const isMax = cost === null;
                const fillPct = Math.round((row.level / row.maxLevel) * 100);
                const canAfford = cost !== null && gold >= cost;
                const handleClick = () => {
                  const res =
                    row.stat === 'nitro' && !onUpgradeVehicleStat && onUpgradeNitro
                      ? onUpgradeNitro()
                      : onUpgradeVehicleStat
                        ? onUpgradeVehicleStat(row.stat)
                        : { ok: false, message: 'Không thể nâng cấp lúc này.' };
                  setUpgradeFeedback(res);
                  window.setTimeout(() => setUpgradeFeedback(null), 2400);
                };

                return (
                  <div
                    key={row.stat}
                    data-testid={`garage-upgrade-card-${row.stat}`}
                    className={`p-2.5 rounded-xl bg-zinc-900/95 border ${row.accentBorder} flex flex-col gap-2`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${row.iconBg}`}>
                          {row.icon}
                        </span>
                        <div className="min-w-0 leading-tight">
                          <div className="font-bold text-white flex items-center gap-1.5">
                            <span className="truncate">{row.title}</span>
                            <span className={`px-1.5 py-0.5 rounded bg-zinc-950 border border-white/10 font-mono-tabular text-[10px] ${row.accentText}`}>
                              Lv.{row.level}/{row.maxLevel}
                            </span>
                          </div>
                          <div className={`text-[10.5px] font-mono-tabular font-semibold mt-0.5 ${row.accentText}`}>
                            {row.bonusText}
                          </div>
                          <div className="text-[10px] text-zinc-400 font-mono-tabular truncate">
                            {row.detailText}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="h-1.5 w-full rounded-full bg-zinc-950 overflow-hidden border border-white/5">
                      <div
                        className={`h-full transition-all duration-200 ${row.accentBar}`}
                        style={{ width: `${fillPct}%` }}
                      />
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] text-zinc-400 font-mono-tabular">
                        {isMax ? 'Đã đạt cấp tối đa' : `Cấp kế: Lv.${row.level + 1}`}
                      </span>
                      {!isMax ? (
                        <button
                          type="button"
                          data-testid={`garage-upgrade-btn-${row.stat}`}
                          disabled={!canAfford}
                          onClick={handleClick}
                          className="px-2.5 py-1 rounded-lg bg-gradient-to-r from-amber-400 to-cyan-400 hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed text-zinc-950 font-display font-extrabold text-[10.5px] flex items-center gap-1 cursor-pointer whitespace-nowrap"
                        >
                          <Coins className="w-3 h-3" />
                          <span>{cost.toLocaleString()}G</span>
                        </button>
                      ) : (
                        <span className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 font-bold text-[10px]">
                          MAX
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
