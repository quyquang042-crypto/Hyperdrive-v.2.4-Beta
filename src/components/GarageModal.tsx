import React from 'react';
import {
  BarChart3,
  Camera,
  Car,
  Check,
  Coins,
  DoorOpen,
  Eye,
  EyeOff,
  Flame,
  Gauge,
  Lock,
  Navigation,
  Palette,
  RotateCw,
  ShoppingBag,
  Sparkles,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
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
  onTogglePanoramic?: (enabled: boolean) => void;
  onGoToRedeemSettings: () => void;
  onOpenShop: () => void;
  onClose: () => void;
  onDriveNow: () => void;
  nitroLevel?: number;
  vehicleUpgrades?: VehicleUpgrades;
  onUpgradeNitro?: () => { ok: boolean; message: string };
  onUpgradeVehicleStat?: (stat: VehicleUpgradeStat) => { ok: boolean; message: string };
}

type GarageTabId = 'vehicles' | 'paint' | 'aero' | 'upgrades' | 'specs';

const FINISHES: { id: PaintFinish; label: string }[] = [
  { id: 'glossy', label: 'Glossy' },
  { id: 'metallic', label: 'Metallic' },
  { id: 'matte', label: 'Matte' },
  { id: 'pearlescent', label: 'Pearl' },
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
  { id: 'wheels', label: 'Mâm' },
  { id: 'rear', label: 'Đuôi' },
  { id: 'interior', label: 'Nội thất' },
  { id: 'lighting', label: 'Đèn' },
];

const EXHAUST_FINISHES: { id: ExhaustFinish; label: string }[] = [
  { id: 'chrome', label: 'Chrome' },
  { id: 'titanium', label: 'Titanium' },
  { id: 'carbon', label: 'Carbon' },
  { id: 'gold', label: 'Gold' },
];

const NEON_COLORS = ['#00f0ff', '#f59e0b', '#f43f5e', '#10b981', '#a855f7', '#ffffff'];
const HEADLIGHT_TINTS = ['#e0f2fe', '#00f0ff', '#fef08a', '#fda4af', '#a5f3fc'];
const CALIPER_COLORS = ['#ef4444', '#f59e0b', '#00f0ff', '#10b981', '#e4e4e7'];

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
  onTogglePanoramic,
  onGoToRedeemSettings,
  onOpenShop,
  onClose,
  onDriveNow,
  nitroLevel = 1,
  vehicleUpgrades,
  onUpgradeNitro,
  onUpgradeVehicleStat,
}) => {
  const [tab, setTab] = React.useState<GarageTabId>('vehicles');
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

  const speedBonusPct = getStatUpgradeBonusPct(activeUpgrades.speedLevel);
  const hpBonusPct = getStatUpgradeBonusPct(activeUpgrades.hpLevel);
  const steerBonusPct = getStatUpgradeBonusPct(activeUpgrades.steeringLevel);
  const effectiveSpeedKmh = Math.round(activeSpec.maxSpeedKmh * (1 + speedBonusPct / 100));
  const effectiveHp = Math.round(activeSpec.horsepower * (1 + hpBonusPct / 100));

  const maxFleetSpeed = React.useMemo(
    () => Math.max(...visibleVehicles.map((v) => v.maxSpeedKmh), 1),
    [visibleVehicles],
  );
  const maxFleetHp = React.useMemo(
    () => Math.max(...visibleVehicles.map((v) => v.horsepower), 1),
    [visibleVehicles],
  );

  const accessoryNames = equippedAccessories
    .map((accId) => SHOP_ITEMS.find((s) => s.accessoryId === accId)?.name)
    .filter((name): name is string => Boolean(name));

  const navItems: { id: GarageTabId; label: string; icon: React.ReactNode }[] = [
    { id: 'vehicles', label: 'Xe', icon: <Car className="w-3.5 h-3.5 shrink-0" /> },
    { id: 'paint', label: 'Màu', icon: <Palette className="w-3.5 h-3.5 shrink-0" /> },
    { id: 'aero', label: 'Độ xe', icon: <Wrench className="w-3.5 h-3.5 shrink-0" /> },
    { id: 'upgrades', label: 'Nâng cấp', icon: <Zap className="w-3.5 h-3.5 shrink-0" /> },
    { id: 'specs', label: 'Thông số', icon: <BarChart3 className="w-3.5 h-3.5 shrink-0" /> },
  ];

  const handleSetPanoramic = (next: boolean) => {
    setPanoramicView(next);
    onTogglePanoramic?.(next);
  };

  if (panoramicView) {
    return (
      <div
        data-testid="garage-modal-panoramic"
        className="fixed inset-0 z-30 pointer-events-none flex items-end justify-center pb-5 px-4"
      >
        <div className="pointer-events-auto flex items-center gap-2 px-2 py-1.5 rounded-xl bg-[#070d17]/92 border border-cyan-500/35 shadow-2xl">
          <div className="hidden sm:flex items-center gap-1 pr-2 border-r border-white/10">
            {CAMERA_ANGLES.map((cam) => (
              <button
                key={cam.id}
                type="button"
                onClick={() => onSelectCameraAngle(cam.id)}
                className={`px-2 py-1 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                  activeCameraAngle === cam.id
                    ? 'bg-cyan-400 text-slate-950'
                    : 'text-slate-300 hover:bg-white/10'
                }`}
              >
                {cam.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            data-testid="garage-exit-panoramic-btn"
            onClick={() => handleSetPanoramic(false)}
            className="px-3.5 py-1.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/50 text-cyan-200 font-display font-bold text-xs tracking-wide flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
          >
            <Eye className="w-3.5 h-3.5 text-cyan-300" />
            <span>Hiện lại UI Garage</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      data-testid="garage-modal"
      className="fixed inset-0 z-30 pointer-events-none flex flex-col-reverse md:flex-row p-2.5 sm:p-3.5 gap-2.5 sm:gap-3.5"
    >
      {/* LEFT PANEL (30-35% width on landscape, compact bottom sheet on portrait) */}
      <aside className="pointer-events-auto w-full md:w-[33%] md:min-w-[310px] md:max-w-[430px] h-[48vh] md:h-full bg-[#070d17]/92 border border-cyan-500/25 rounded-2xl flex flex-col overflow-hidden shadow-[0_20px_60px_rgba(0,0,0,0.68)] shrink-0">
        {/* Panel Header */}
        <div className="px-3.5 py-2.5 border-b border-white/8 flex items-center justify-between gap-2 shrink-0 bg-gradient-to-r from-cyan-500/8 via-transparent to-transparent">
          <div className="min-w-0">
            <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-cyan-300">
              Showroom
            </div>
            <h1 className="font-display text-sm sm:text-base font-bold text-white tracking-wider truncate">
              HYPERDRIVE GARAGE
            </h1>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <span
              data-testid="garage-gold-balance"
              className="px-2 py-1 rounded-lg bg-slate-900/90 border border-amber-500/35 text-amber-300 text-[11px] font-mono-tabular font-bold flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <Coins className="w-3.5 h-3.5 shrink-0" />
              <span>{gold.toLocaleString()}</span>
            </span>
            <button
              type="button"
              aria-label="Close Garage"
              onClick={onClose}
              className="p-1.5 rounded-lg bg-slate-900/90 hover:bg-slate-800 border border-white/12 text-slate-200 cursor-pointer transition-colors shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Category Rail */}
        <nav className="px-2.5 py-2 border-b border-white/8 flex items-center gap-1 overflow-x-auto custom-scroll shrink-0">
          {navItems.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`garage-tab-${item.id}`}
                onClick={() => setTab(item.id)}
                className={`flex-1 min-w-fit px-2 py-1.5 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer transition-colors whitespace-nowrap shrink-0 border ${
                  active
                    ? 'bg-cyan-400/18 border-cyan-400/60 text-cyan-200'
                    : 'bg-transparent border-transparent text-slate-400 hover:text-slate-100 hover:bg-white/5'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Scrollable Content Body */}
        <div className="flex-1 min-h-0 overflow-y-auto custom-scroll px-3.5 py-3 space-y-3 text-xs">
          {buyFeedback && (
            <div
              data-testid="garage-buy-feedback"
              className={`px-3 py-2 rounded-lg border text-[11px] font-semibold ${
                buyFeedback.ok
                  ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-200'
                  : 'bg-rose-500/15 border-rose-400/50 text-rose-200'
              }`}
            >
              {buyFeedback.message}
            </div>
          )}

          {/* TAB 1: VEHICLE SELECT */}
          {tab === 'vehicles' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[10.5px] text-slate-400 uppercase tracking-wider">
                <span>Danh sách phương tiện</span>
                <span className="font-mono-tabular text-slate-300">{GARAGE_VEHICLES.length} mẫu</span>
              </div>
              <div className="space-y-1.5">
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
                  const typeTag = vX14
                    ? 'APEX'
                    : vJet
                      ? 'JET'
                      : vHeli
                        ? 'HELI'
                        : vMoto
                          ? 'MOTO'
                          : null;

                  return (
                    <button
                      key={v.id}
                      type="button"
                      data-testid={`garage-car-${v.id}`}
                      onClick={() => onSelectVehicle(v.id)}
                      className={`w-full px-3 py-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-2.5 ${
                        selected
                          ? 'bg-cyan-500/14 border-cyan-400/65 text-white shadow-[inset_0_0_0_1px_rgba(0,229,255,0.18)]'
                          : 'bg-slate-900/60 border-white/8 text-slate-200 hover:bg-slate-800/70 hover:border-white/20'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="font-display text-[12.5px] font-bold truncate">
                            {v.name}
                          </span>
                          {typeTag && (
                            <span
                              className={`text-[9.5px] font-bold tracking-wider uppercase shrink-0 ${
                                vX14 || vJet
                                  ? 'text-cyan-300'
                                  : vHeli
                                    ? 'text-sky-300'
                                    : 'text-amber-300'
                              }`}
                            >
                              {typeTag}
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 text-[10.5px] font-mono-tabular text-slate-400 truncate">
                          {v.horsepower.toLocaleString()} HP · {v.maxSpeedKmh.toLocaleString()} km/h
                        </div>
                      </div>

                      <div className="shrink-0 text-right">
                        {!vUnlocked ? (
                          <div className="flex items-center gap-1 text-[10.5px] font-semibold text-amber-300 whitespace-nowrap">
                            <Lock className="w-3 h-3 shrink-0" />
                            <span>
                              {vX14
                                ? 'Code'
                                : vPrice > 0
                                  ? `${vPrice.toLocaleString()}G`
                                  : `${vReqKm} km`}
                            </span>
                          </div>
                        ) : selected ? (
                          <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-300 whitespace-nowrap">
                            Đang chọn
                          </span>
                        ) : vX14 ? (
                          <Sparkles className="w-3.5 h-3.5 text-cyan-300 ml-auto" />
                        ) : (
                          <span className="text-[10px] font-medium text-emerald-300/90 whitespace-nowrap">
                            {vReqKm === 0 && vPrice === 0 ? 'Sẵn sàng' : 'Đã mở'}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 2: COLORS & PAINT */}
          {tab === 'paint' && (
            <div className="space-y-4">
              <section className="space-y-2">
                <div className="text-[10.5px] uppercase tracking-wider text-slate-400 font-semibold">
                  Màu thân xe
                </div>
                <div className="grid grid-cols-6 gap-2">
                  {PAINT_PALETTE.map((c) => {
                    const active = customization.bodyColor === c.hex;
                    return (
                      <button
                        key={c.hex}
                        type="button"
                        title={c.name}
                        aria-label={`Body color ${c.name}`}
                        onClick={() =>
                          onUpdateCustomization({ ...customization, bodyColor: c.hex })
                        }
                        className={`h-8 rounded-lg border-2 cursor-pointer transition-transform ${
                          active
                            ? 'border-cyan-300 scale-105 shadow-[0_0_12px_rgba(0,229,255,0.45)]'
                            : 'border-white/15 hover:scale-105'
                        }`}
                        style={{ backgroundColor: c.hex }}
                      />
                    );
                  })}
                </div>
              </section>

              <section className="pt-3 border-t border-white/8 space-y-2">
                <div className="text-[10.5px] uppercase tracking-wider text-slate-400 font-semibold">
                  Bề mặt sơn
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {FINISHES.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() =>
                        onUpdateCustomization({ ...customization, paintFinish: f.id })
                      }
                      className={`px-2.5 py-2 rounded-lg text-[11.5px] font-semibold border cursor-pointer transition-colors whitespace-nowrap ${
                        customization.paintFinish === f.id
                          ? 'bg-cyan-400/18 border-cyan-400/65 text-cyan-200'
                          : 'bg-slate-900/70 border-white/10 text-slate-300 hover:bg-slate-800/80'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </section>

              <section className="pt-3 border-t border-white/8 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10.5px] uppercase tracking-wider text-slate-400 font-semibold">
                    Tem sọc đua
                  </span>
                  <button
                    type="button"
                    data-testid="garage-stripe-toggle"
                    onClick={() =>
                      onUpdateCustomization({
                        ...customization,
                        stripeEnabled: !customization.stripeEnabled,
                      })
                    }
                    className={`px-2.5 py-1 rounded-lg border text-[10.5px] font-bold cursor-pointer transition-colors whitespace-nowrap ${
                      customization.stripeEnabled
                        ? 'bg-amber-500/20 border-amber-400/60 text-amber-200'
                        : 'bg-slate-900/70 border-white/10 text-slate-400'
                    }`}
                  >
                    {customization.stripeEnabled ? 'BẬT' : 'TẮT'}
                  </button>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  {NEON_COLORS.map((hex) => (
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
                      className={`w-7 h-7 rounded-full border-2 cursor-pointer transition-transform ${
                        customization.stripeColor === hex
                          ? 'border-white scale-110'
                          : 'border-white/20 hover:scale-105'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </section>

              <section className="pt-3 border-t border-white/8 grid grid-cols-1 gap-3">
                <div className="space-y-1.5">
                  <div className="text-[10.5px] uppercase tracking-wider text-slate-400 font-semibold">
                    Màu đèn pha LED
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    {HEADLIGHT_TINTS.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        aria-label={`Headlight tint ${hex}`}
                        onClick={() =>
                          onUpdateCustomization({ ...customization, headlightTint: hex })
                        }
                        className={`w-7 h-7 rounded-full border-2 cursor-pointer transition-transform ${
                          (customization.headlightTint ?? '#e0f2fe') === hex
                            ? 'border-cyan-300 scale-110'
                            : 'border-white/20 hover:scale-105'
                        }`}
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-[10.5px] uppercase tracking-wider text-slate-400 font-semibold">
                    Màu kẹp phanh
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    {CALIPER_COLORS.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        aria-label={`Caliper color ${hex}`}
                        onClick={() =>
                          onUpdateCustomization({ ...customization, caliperColor: hex })
                        }
                        className={`w-7 h-7 rounded-full border-2 cursor-pointer transition-transform ${
                          customization.caliperColor === hex
                            ? 'border-white scale-110'
                            : 'border-white/20 hover:scale-105'
                        }`}
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                </div>
              </section>
            </div>
          )}

          {/* TAB 3: VISUAL CUSTOMIZATION (Aero + Stance + Neon + Plate) */}
          {tab === 'aero' && (
            <div className="space-y-4">
              <section className="space-y-2">
                <div className="text-[10.5px] uppercase tracking-wider text-slate-400 font-semibold">
                  Mâm xe (Wheel Rims)
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {RIMS.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() =>
                        onUpdateCustomization({ ...customization, rimStyle: r.id })
                      }
                      className={`px-2.5 py-2 rounded-lg text-[11.5px] font-semibold border cursor-pointer transition-colors whitespace-nowrap ${
                        customization.rimStyle === r.id
                          ? 'bg-cyan-400/18 border-cyan-400/65 text-cyan-200'
                          : 'bg-slate-900/70 border-white/10 text-slate-300 hover:bg-slate-800/80'
                      }`}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
              </section>

              <section className="pt-3 border-t border-white/8 space-y-2">
                <div className="text-[10.5px] uppercase tracking-wider text-slate-400 font-semibold">
                  Cánh gió sau (Spoiler)
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {SPOILERS.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() =>
                        onUpdateCustomization({ ...customization, spoilerStyle: s.id })
                      }
                      className={`px-2.5 py-2 rounded-lg text-[11.5px] font-semibold border cursor-pointer transition-colors whitespace-nowrap ${
                        customization.spoilerStyle === s.id
                          ? 'bg-cyan-400/18 border-cyan-400/65 text-cyan-200'
                          : 'bg-slate-900/70 border-white/10 text-slate-300 hover:bg-slate-800/80'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </section>

              <section className="pt-3 border-t border-white/8 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10.5px] uppercase tracking-wider text-slate-400 font-semibold">
                    Đèn gầm Neon
                  </span>
                  <button
                    type="button"
                    data-testid="garage-underglow-toggle"
                    onClick={() =>
                      onUpdateCustomization({
                        ...customization,
                        underglowEnabled: !customization.underglowEnabled,
                      })
                    }
                    className={`px-2.5 py-1 rounded-lg border text-[10.5px] font-bold cursor-pointer transition-colors whitespace-nowrap ${
                      customization.underglowEnabled
                        ? 'bg-cyan-500/20 border-cyan-400/60 text-cyan-200'
                        : 'bg-slate-900/70 border-white/10 text-slate-400'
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
                      className={`w-7 h-7 rounded-full border-2 cursor-pointer transition-transform ${
                        (customization.underglowColor ?? '#00f0ff') === hex
                          ? 'border-white scale-110'
                          : 'border-white/20 hover:scale-105'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </section>

              <section className="pt-3 border-t border-white/8 space-y-2">
                <div className="text-[10.5px] uppercase tracking-wider text-slate-400 font-semibold">
                  Chất liệu ống xả
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {EXHAUST_FINISHES.map((ex) => (
                    <button
                      key={ex.id}
                      type="button"
                      onClick={() =>
                        onUpdateCustomization({ ...customization, exhaustFinish: ex.id })
                      }
                      className={`px-2.5 py-2 rounded-lg text-[11.5px] font-semibold border cursor-pointer transition-colors whitespace-nowrap ${
                        (customization.exhaustFinish ?? 'chrome') === ex.id
                          ? 'bg-cyan-400/18 border-cyan-400/65 text-cyan-200'
                          : 'bg-slate-900/70 border-white/10 text-slate-300 hover:bg-slate-800/80'
                      }`}
                    >
                      {ex.label}
                    </button>
                  ))}
                </div>
              </section>

              <section className="pt-3 border-t border-white/8 space-y-3">
                <div>
                  <label className="flex justify-between text-[11px] text-slate-300 mb-1">
                    <span>Độ tối kính</span>
                    <span className="font-mono-tabular text-cyan-300">
                      {Math.round(customization.windowTint * 100)}%
                    </span>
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
                    className="w-full accent-cyan-400"
                  />
                </div>

                <div>
                  <label className="flex justify-between text-[11px] text-slate-300 mb-1">
                    <span>Hạ / Nâng gầm</span>
                    <span className="font-mono-tabular text-cyan-300">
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
                    className="w-full accent-cyan-400"
                  />
                </div>

                <div>
                  <label className="flex justify-between text-[11px] text-slate-300 mb-1">
                    <span>Góc nghiêng bánh (Camber)</span>
                    <span className="font-mono-tabular text-cyan-300">
                      {customization.camberDeg ?? 0}°
                    </span>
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
                    className="w-full accent-cyan-400"
                  />
                </div>

                <div className="flex items-center gap-2.5 pt-1">
                  <label
                    className="text-[11px] text-slate-300 whitespace-nowrap shrink-0"
                    htmlFor="plate-input"
                  >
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
                    className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-white/15 text-slate-100 font-mono uppercase text-xs focus:outline-none focus:border-cyan-400"
                  />
                </div>
              </section>
            </div>
          )}

          {/* TAB 4: PER-VEHICLE UPGRADES */}
          {tab === 'upgrades' && (
            <div data-testid="garage-upgrades-panel" className="space-y-2.5">
              <div className="pb-2 border-b border-white/8">
                <div className="text-[11.5px] font-bold text-white flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                  <span className="truncate">{activeSpec.name}</span>
                </div>
                <p className="mt-0.5 text-[10.5px] text-slate-400">
                  Nâng cấp lưu riêng cho từng xe, không dùng chung.
                </p>
              </div>

              {upgradeFeedback && (
                <div
                  data-testid="garage-upgrade-feedback"
                  className={`px-3 py-1.5 rounded-lg border text-[11px] font-semibold ${
                    upgradeFeedback.ok
                      ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-200'
                      : 'bg-rose-500/15 border-rose-400/50 text-rose-200'
                  }`}
                >
                  {upgradeFeedback.message}
                </div>
              )}

              <div className="space-y-2">
                {([
                  {
                    stat: 'speed' as const,
                    title: 'Tốc độ tối đa',
                    level: activeUpgrades.speedLevel,
                    maxLevel: MAX_STAT_UPGRADE_LEVEL,
                    bonusText: `+${speedBonusPct}%`,
                    detailText: `${effectiveSpeedKmh.toLocaleString()} km/h`,
                    accentBar: 'bg-cyan-400',
                    accentText: 'text-cyan-300',
                    icon: <Gauge className="w-3.5 h-3.5 text-cyan-300" />,
                  },
                  {
                    stat: 'steering' as const,
                    title: 'Độ nhạy đánh lái',
                    level: activeUpgrades.steeringLevel,
                    maxLevel: MAX_STAT_UPGRADE_LEVEL,
                    bonusText: `+${steerBonusPct}%`,
                    detailText: 'Phản hồi vô lăng gắt & cân bằng hơn',
                    accentBar: 'bg-sky-400',
                    accentText: 'text-sky-300',
                    icon: <Navigation className="w-3.5 h-3.5 text-sky-300" />,
                  },
                  {
                    stat: 'hp' as const,
                    title: 'Mã lực (HP)',
                    level: activeUpgrades.hpLevel,
                    maxLevel: MAX_STAT_UPGRADE_LEVEL,
                    bonusText: `+${hpBonusPct}%`,
                    detailText: `${effectiveHp.toLocaleString()} HP`,
                    accentBar: 'bg-amber-400',
                    accentText: 'text-amber-300',
                    icon: <Zap className="w-3.5 h-3.5 text-amber-300" />,
                  },
                  {
                    stat: 'nitro' as const,
                    title: 'Nitro Boost',
                    level: activeUpgrades.nitroLevel,
                    maxLevel: MAX_NITRO_LEVEL,
                    bonusText: `+${nitroStats.speedBoostPct}% SPD`,
                    detailText: `${nitroStats.maxEnergy.toLocaleString()} E · ${nitroStats.durationSec}s`,
                    accentBar: 'bg-orange-400',
                    accentText: 'text-orange-300',
                    icon: <Flame className="w-3.5 h-3.5 text-orange-300" />,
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
                      className="p-2.5 rounded-xl bg-slate-900/75 border border-white/10 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-7 h-7 rounded-lg bg-slate-950 border border-white/10 flex items-center justify-center shrink-0">
                            {row.icon}
                          </span>
                          <div className="min-w-0">
                            <div className="font-semibold text-white text-[12px] truncate">
                              {row.title}
                            </div>
                            <div className="text-[10.5px] font-mono-tabular text-slate-400 truncate">
                              {row.detailText}
                            </div>
                          </div>
                        </div>
                        <div className="text-right shrink-0 font-mono-tabular">
                          <div className={`text-[11px] font-bold ${row.accentText}`}>
                            {row.bonusText}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            Lv.{row.level}/{row.maxLevel}
                          </div>
                        </div>
                      </div>

                      <div className="h-1.5 w-full rounded-full bg-slate-950 overflow-hidden">
                        <div
                          className={`h-full transition-all duration-200 ${row.accentBar}`}
                          style={{ width: `${fillPct}%` }}
                        />
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10.5px] text-slate-400 font-mono-tabular">
                          {isMax ? 'Cấp tối đa' : `Lên Lv.${row.level + 1}`}
                        </span>
                        {!isMax ? (
                          <button
                            type="button"
                            data-testid={`garage-upgrade-btn-${row.stat}`}
                            disabled={!canAfford}
                            onClick={handleClick}
                            className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-35 disabled:cursor-not-allowed text-slate-950 font-display font-bold text-[10.5px] flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                          >
                            <Coins className="w-3 h-3 shrink-0" />
                            <span>{cost.toLocaleString()}G</span>
                          </button>
                        ) : (
                          <span className="text-[10.5px] font-bold text-emerald-300 uppercase">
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

          {/* TAB 5: VEHICLE INFORMATION & PERFORMANCE */}
          {tab === 'specs' && (
            <div data-testid="garage-specs-panel" className="space-y-4">
              <section className="space-y-1">
                <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-cyan-300">
                  {isX14 ? 'Apex Prototype' : activeSpec.category}
                </div>
                <h3 className="font-display text-lg font-bold text-white leading-tight">
                  {activeSpec.name}
                </h3>
                <p className="text-[11px] text-slate-400 leading-relaxed">{activeSpec.tagline}</p>
                {isX14 && (
                  <div className="pt-1 text-[10.5px] font-mono text-cyan-300">
                    Code mở khóa: HYPERDRIVER14DAYS
                  </div>
                )}
              </section>

              <section className="grid grid-cols-2 gap-2 pt-2 border-t border-white/8 font-mono-tabular">
                <div className="p-2.5 rounded-xl bg-slate-900/70 border border-white/8">
                  <div className="text-[9.5px] uppercase tracking-wider text-slate-400">
                    Tốc độ tối đa
                  </div>
                  <div className="text-sm font-bold text-cyan-300 mt-0.5">
                    {effectiveSpeedKmh.toLocaleString()} km/h
                  </div>
                  {speedBonusPct > 0 && (
                    <div className="text-[9.5px] text-emerald-300">+{speedBonusPct}% nâng cấp</div>
                  )}
                </div>
                <div className="p-2.5 rounded-xl bg-slate-900/70 border border-white/8">
                  <div className="text-[9.5px] uppercase tracking-wider text-slate-400">
                    Công suất
                  </div>
                  <div className="text-sm font-bold text-amber-300 mt-0.5">
                    {effectiveHp.toLocaleString()} HP
                  </div>
                  {hpBonusPct > 0 && (
                    <div className="text-[9.5px] text-emerald-300">+{hpBonusPct}% nâng cấp</div>
                  )}
                </div>
                <div className="p-2.5 rounded-xl bg-slate-900/70 border border-white/8">
                  <div className="text-[9.5px] uppercase tracking-wider text-slate-400">
                    Mô-men xoắn
                  </div>
                  <div className="text-sm font-bold text-white mt-0.5">
                    {activeSpec.torqueNm.toLocaleString()} Nm
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-900/70 border border-white/8">
                  <div className="text-[9.5px] uppercase tracking-wider text-slate-400">
                    Trọng lượng
                  </div>
                  <div className="text-sm font-bold text-white mt-0.5">
                    {activeSpec.weightKg.toLocaleString()} kg
                  </div>
                </div>
              </section>

              <section className="space-y-2.5 pt-2 border-t border-white/8">
                {([
                  {
                    label: 'Tốc độ',
                    value: `${effectiveSpeedKmh.toLocaleString()} km/h`,
                    pct: Math.min(100, Math.round((activeSpec.maxSpeedKmh / maxFleetSpeed) * 100)),
                    bar: 'bg-cyan-400',
                  },
                  {
                    label: 'Công suất',
                    value: `${effectiveHp.toLocaleString()} HP`,
                    pct: Math.min(100, Math.round((activeSpec.horsepower / maxFleetHp) * 100)),
                    bar: 'bg-amber-400',
                  },
                  {
                    label: 'Gia tốc',
                    value: `${activeSpec.accelForce.toFixed(1)}`,
                    pct: Math.min(100, Math.round((activeSpec.accelForce / 32) * 100)),
                    bar: 'bg-sky-400',
                  },
                  {
                    label: 'Đánh lái / Bám đường',
                    value: `${activeSpec.steerResponse.toFixed(1)}`,
                    pct: Math.min(100, Math.round((activeSpec.steerResponse / 14) * 100)),
                    bar: 'bg-emerald-400',
                  },
                  {
                    label: 'Lực phanh',
                    value: `${activeSpec.brakeDecel.toFixed(1)}`,
                    pct: Math.min(100, Math.round((activeSpec.brakeDecel / 55) * 100)),
                    bar: 'bg-orange-400',
                  },
                ]).map((stat) => (
                  <div key={stat.label} className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-slate-300">{stat.label}</span>
                      <span className="font-mono-tabular text-slate-200 font-semibold">
                        {stat.value}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-950 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${stat.bar}`}
                        style={{ width: `${Math.max(8, stat.pct)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </section>

              {accessoryNames.length > 0 && (
                <section className="pt-2 border-t border-white/8 text-[11px] text-slate-300">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold mb-1">
                    Phụ kiện đang gắn ({accessoryNames.length})
                  </div>
                  <div className="text-emerald-300 leading-relaxed">
                    {accessoryNames.join(' · ')}
                  </div>
                </section>
              )}

              {isHeli && (
                <section
                  data-testid="garage-heli-info-panel"
                  className="p-2.5 rounded-xl bg-sky-500/8 border border-sky-400/35 text-[10.5px] text-slate-300 space-y-1"
                >
                  <div className="font-bold uppercase tracking-wider text-sky-300">
                    Hệ thống bay 6-DoF · VTOL
                  </div>
                  <div>Rotor: 4 cánh chính + cánh đuôi · Cửa trượt + Avionics</div>
                  <div className="text-slate-400">
                    WASD: Cyclic · Space/X: Lên/Xuống · Q/E: Yaw · T/G: Cất/Hạ · V: Hover · I: Động cơ
                  </div>
                </section>
              )}

              {isJet && (
                <section
                  data-testid="garage-x43-info-panel"
                  className="p-2.5 rounded-xl bg-cyan-500/8 border border-cyan-400/35 text-[10.5px] text-slate-300 space-y-1"
                >
                  <div className="font-bold uppercase tracking-wider text-cyan-300">
                    NASA X-43 · Scramjet Mach 9.7
                  </div>
                  <div>Lifting-Body · Mach Cone · Thermal Glow · Thu càng đáp</div>
                  <div className="text-slate-400">
                    W/S: Ga · A/D: Roll · Space/X: Lên/Xuống · Q/E: Đuôi lái · T/G: Cất/Hạ · V: Cân bằng
                  </div>
                </section>
              )}
            </div>
          )}
        </div>

        {/* Pinned Bottom Actions */}
        <div className="px-3.5 py-2.5 border-t border-white/10 bg-[#050a12]/95 flex items-center gap-2 shrink-0">
          {isLocked ? (
            isX14 ? (
              <button
                type="button"
                data-testid="garage-unlock-cta"
                onClick={onGoToRedeemSettings}
                className="flex-1 py-2.5 px-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-display font-bold text-xs tracking-wide flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
              >
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span>Nhập Code</span>
              </button>
            ) : priceGold > 0 ? (
              <button
                type="button"
                data-testid="garage-buy-vehicle-btn"
                onClick={() => {
                  const res = onBuyVehicle(activeSpec.id);
                  setBuyFeedback(res);
                }}
                className="flex-1 py-2.5 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-xs tracking-wide flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
              >
                <Coins className="w-3.5 h-3.5 shrink-0" />
                <span>Mua {priceGold.toLocaleString()} Gold</span>
              </button>
            ) : (
              <div
                data-testid="garage-km-locked-badge"
                className="flex-1 py-2.5 px-3 rounded-xl bg-slate-900 border border-amber-500/45 text-amber-300 font-display font-bold text-[11px] flex items-center justify-center gap-1.5 whitespace-nowrap"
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
              className="flex-1 py-2.5 px-3 rounded-xl bg-gradient-to-r from-cyan-400 to-amber-400 hover:brightness-110 text-slate-950 font-display font-extrabold text-xs tracking-wider uppercase flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap transition-all"
            >
              <Check className="w-4 h-4 shrink-0" />
              <span>
                {isJet
                  ? 'Bay NASA X-43'
                  : isHeli
                    ? 'Lái Trực Thăng'
                    : isMoto
                      ? 'Lái Motohyper'
                      : 'Lái Ngay'}
              </span>
            </button>
          )}

          <button
            type="button"
            data-testid="garage-open-shop-btn"
            onClick={onOpenShop}
            className="py-2.5 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 border border-amber-500/40 text-amber-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
          >
            <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
            <span>Shop</span>
          </button>
        </div>
      </aside>

      {/* RIGHT SHOWCASE AREA (65-70% unobstructed 3D viewport!) */}
      <div className="flex-1 min-w-0 flex flex-col justify-between pointer-events-none">
        {/* Top-Right Minimal Floating Vehicle Identity (never boxes or hides the car) */}
        <div className="flex justify-end items-start px-1 pt-0.5">
          <div className="text-right max-w-md">
            <div className="text-[10.5px] font-semibold uppercase tracking-[0.22em] text-cyan-300 drop-shadow-[0_1px_6px_rgba(0,0,0,0.9)]">
              {isX14 ? 'Apex Prototype' : activeSpec.category}
            </div>
            <h2 className="font-display text-xl sm:text-2xl lg:text-3xl font-extrabold text-white tracking-tight flex items-center justify-end gap-2 drop-shadow-[0_2px_12px_rgba(0,0,0,0.9)]">
              <span>{activeSpec.name}</span>
              {isLocked && <Lock className="w-4 h-4 text-amber-300 shrink-0" />}
            </h2>
            <div className="text-[11.5px] font-mono-tabular text-slate-200 drop-shadow-[0_1px_8px_rgba(0,0,0,0.95)]">
              <span className="text-amber-300 font-bold">{effectiveHp.toLocaleString()} HP</span>
              <span className="mx-1.5 text-slate-500">·</span>
              <span className="text-cyan-300 font-bold">{effectiveSpeedKmh.toLocaleString()} KM/H</span>
              {!isX14 && (
                <>
                  <span className="mx-1.5 text-slate-500">·</span>
                  <span className="text-slate-300">{activeSpec.torqueNm.toLocaleString()} Nm</span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Bottom-Right Compact Camera & Showroom Control Bar */}
        <div className="flex justify-end items-end pb-0.5">
          <div className="pointer-events-auto flex items-center gap-1.5 flex-wrap justify-end px-2 py-1.5 rounded-xl bg-[#070d17]/88 border border-white/12 shadow-[0_12px_36px_rgba(0,0,0,0.55)]">
            <Camera className="w-3.5 h-3.5 text-cyan-400 mx-0.5 hidden sm:block shrink-0" />
            {CAMERA_ANGLES.map((cam) => (
              <button
                key={cam.id}
                type="button"
                data-testid={`garage-cam-${cam.id}`}
                onClick={() => onSelectCameraAngle(cam.id)}
                className={`px-2 py-1 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                  activeCameraAngle === cam.id
                    ? 'bg-cyan-400 text-slate-950'
                    : 'text-slate-300 hover:bg-white/10'
                }`}
              >
                {cam.label}
              </button>
            ))}

            <span className="w-px h-4 bg-white/15 mx-0.5 hidden sm:block" />

            {(isX14 || isHeli) && (
              <button
                type="button"
                data-testid="garage-doors-toggle"
                onClick={onToggleDoors}
                className={`px-2 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                  doorsOpen
                    ? 'bg-cyan-400 text-slate-950 border-cyan-300'
                    : 'bg-slate-900/80 border-cyan-500/40 text-cyan-200 hover:bg-slate-800'
                }`}
              >
                <DoorOpen className="w-3.5 h-3.5 shrink-0" />
                <span>{doorsOpen ? 'Đóng cửa' : 'Mở cửa'}</span>
              </button>
            )}

            <button
              type="button"
              data-testid="garage-autorotate-toggle"
              onClick={onToggleAutoRotate}
              className={`px-2 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                autoRotate
                  ? 'bg-cyan-500/18 border-cyan-400/50 text-cyan-200'
                  : 'bg-slate-900/80 border-white/10 text-slate-400 hover:text-slate-200'
              }`}
              title="Bật/tắt bục xoay tự động"
            >
              <RotateCw className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">{autoRotate ? '360°' : 'Dừng'}</span>
            </button>

            <button
              type="button"
              data-testid="garage-panoramic-btn"
              onClick={() => handleSetPanoramic(true)}
              className="px-2 py-1 rounded-lg border bg-slate-900/80 hover:bg-slate-800 border-white/15 text-slate-200 text-[11px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
              title="Ẩn UI để xem toàn cảnh xe"
            >
              <EyeOff className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
              <span className="hidden sm:inline">Toàn màn</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
