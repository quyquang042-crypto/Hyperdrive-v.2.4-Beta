import React, { useState } from 'react';
import { Check, Coins, Gauge, Palette, Rocket, ShoppingBag, Wrench, X, Zap } from 'lucide-react';
import {
  computeShopUpgradeBonuses,
  GOLD_PER_KM,
  SHOP_ITEMS,
  ShopItem,
  THEMES,
} from '../game/shopData';
import { EquippedAccessoryId, ThemeId, VehicleStyleId } from '../game/types';
import { getVehiclePriceGold, VEHICLES } from '../game/vehiclesData';

const PUBLIC_GOLD_VEHICLES: readonly VehicleStyleId[] = ['helicopter', 'nasa_x43', 'motohyper'];

interface ShopModalProps {
  gold: number;
  ownedItems: string[];
  equippedAccessories: EquippedAccessoryId[];
  activeTheme: ThemeId;
  unlockedVehicles?: VehicleStyleId[];
  selectedVehicleId?: VehicleStyleId;
  onBuyItem: (item: ShopItem) => { ok: boolean; message: string };
  onBuyVehicle?: (id: VehicleStyleId) => { ok: boolean; message: string };
  onSelectVehicle?: (id: VehicleStyleId) => void;
  onToggleAccessory: (accessoryId: EquippedAccessoryId) => void;
  onSelectTheme: (themeId: ThemeId) => void;
  onClose: () => void;
}

export const ShopModal: React.FC<ShopModalProps> = ({
  gold,
  ownedItems,
  equippedAccessories,
  activeTheme,
  unlockedVehicles = [],
  selectedVehicleId,
  onBuyItem,
  onBuyVehicle,
  onSelectVehicle,
  onToggleAccessory,
  onSelectTheme,
  onClose,
}) => {
  const [tab, setTab] = useState<
    | 'vehicle'
    | 'upgrade'
    | 'accessory'
    | 'theme'
    | 'wrap'
    | 'rim'
    | 'boost_fx'
    | 'trail'
    | 'special'
    | 'engine_sound'
    | 'horn'
    | 'plate'
    | 'garage_decor'
  >('vehicle');
  const [notice, setNotice] = useState<{ ok: boolean; message: string } | null>(null);

  const visibleItems = SHOP_ITEMS.filter((item) => item.category === tab);
  const upgradeTotals = computeShopUpgradeBonuses(ownedItems);
  const totalUpgradesCount = SHOP_ITEMS.filter((i) => i.category === 'upgrade').length;
  const ownedUpgradesCount = SHOP_ITEMS.filter(
    (i) => i.category === 'upgrade' && ownedItems.includes(i.id),
  ).length;

  const handleAction = (item: ShopItem) => {
    const owned = item.priceGold === 0 || ownedItems.includes(item.id);
    if (!owned) {
      const res = onBuyItem(item);
      setNotice(res);
      return;
    }
    if (item.category === 'accessory' && item.accessoryId) {
      onToggleAccessory(item.accessoryId);
      const isNowEquipped = !equippedAccessories.includes(item.accessoryId);
      setNotice({
        ok: true,
        message: isNowEquipped ? `Đã gắn ${item.name} lên xe.` : `Đã tháo ${item.name}.`,
      });
    } else if (item.category === 'theme' && item.themeId) {
      onSelectTheme(item.themeId);
      setNotice({
        ok: true,
        message: `Đã áp dụng giao diện ${THEMES[item.themeId].name}.`,
      });
    }
  };

  return (
    <div
      data-testid="shop-modal"
      className="fixed inset-0 z-40 bg-zinc-950/88 flex items-center justify-center p-3 sm:p-4"
    >
      <div className="w-full max-w-2xl rounded-2xl bg-zinc-900 border border-zinc-800 overflow-hidden flex flex-col max-h-[88vh]">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-zinc-800">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 hd-accent-text" />
            <div>
              <h2 className="font-display text-lg font-bold text-white leading-tight">
                Cửa hàng Phương tiện &amp; Nâng cấp
              </h2>
              <div className="text-[11px] text-zinc-400">
                Kiếm {GOLD_PER_KM} Gold mỗi 1 km để mở khóa phương tiện, gói Hiệu năng, phụ kiện &amp; theme.
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div
              data-testid="shop-gold-balance"
              className="px-3 py-1.5 rounded-lg bg-zinc-950 border border-amber-400/50 text-amber-300 font-mono-tabular font-bold text-xs flex items-center gap-1.5"
            >
              <Coins className="w-3.5 h-3.5" />
              <span>{gold.toLocaleString()} Gold</span>
            </div>
            <button
              type="button"
              aria-label="Close Shop"
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-zinc-800 text-zinc-400 hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1.5 px-5 py-2.5 border-b border-zinc-800 overflow-x-auto custom-scroll">
          {(
            [
              ['vehicle', `Vehicles (${PUBLIC_GOLD_VEHICLES.length})`],
              ['upgrade', `Upgrades (${totalUpgradesCount})`],
              ['wrap', 'Paint & Wraps'],
              ['rim', 'Rims'],
              ['boost_fx', 'Boost FX'],
              ['trail', 'Trails'],
              ['special', 'Special Items'],
              ['engine_sound', 'Engine Sound'],
              ['horn', 'Horns'],
              ['plate', 'Plates'],
              ['garage_decor', 'Garage Decor'],
              ['accessory', '3D Aero'],
              ['theme', 'UI Themes'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              data-testid={`shop-tab-${id}`}
              onClick={() => setTab(id)}
              className={`px-2.5 py-1.5 rounded-md text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap cursor-pointer ${
                tab === id
                  ? 'hd-accent-bg text-zinc-950 font-bold'
                  : 'bg-zinc-950 text-zinc-300 hover:bg-zinc-800'
              }`}
            >
              {id === 'vehicle' && <Rocket className="w-3 h-3" />}
              {id === 'upgrade' && <Zap className="w-3 h-3" />}
              {id === 'accessory' && <Wrench className="w-3 h-3" />}
              {id === 'theme' && <Palette className="w-3 h-3" />}
              <span>{label}</span>
            </button>
          ))}
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto custom-scroll flex-1 space-y-3 text-xs">
          {tab === 'upgrade' && (
            <div
              data-testid="shop-upgrade-summary"
              className="p-3 rounded-xl bg-zinc-950 border border-cyan-500/40 flex flex-wrap items-center justify-between gap-2"
            >
              <div className="flex items-center gap-2 text-cyan-200 font-semibold">
                <Gauge className="w-4 h-4 text-cyan-400" />
                <span>
                  Đã trang bị {ownedUpgradesCount}/{totalUpgradesCount} gói Động cơ (riêng NASA X-43 giữ chuẩn đúng 12,000 km/h)
                </span>
              </div>
              <div className="flex items-center gap-2 font-mono-tabular font-bold">
                <span className="text-sky-300">
                  +{upgradeTotals.bonusSpeedKmh.toLocaleString()} km/h
                </span>
                <span className="text-zinc-600" aria-hidden="true">·</span>
                <span className="text-amber-300">
                  +{upgradeTotals.bonusHp.toLocaleString()} HP
                </span>
              </div>
            </div>
          )}

          {notice && (
            <div
              data-testid="shop-notice"
              className={`px-3 py-2 rounded-lg border text-[11px] font-medium ${
                notice.ok
                  ? 'bg-emerald-950/70 border-emerald-500/50 text-emerald-200'
                  : 'bg-rose-950/70 border-rose-500/50 text-rose-200'
              }`}
            >
              {notice.message}
            </div>
          )}

          {tab === 'vehicle' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {PUBLIC_GOLD_VEHICLES.map((vehicleId) => {
                const v = VEHICLES[vehicleId];
                const priceGold = getVehiclePriceGold(vehicleId);
                const owned = unlockedVehicles.includes(vehicleId);
                const equipped = selectedVehicleId === vehicleId;
                const canAfford = gold >= priceGold;
                const isJet = vehicleId === 'nasa_x43';
                const isHeli = vehicleId === 'helicopter';

                return (
                  <div
                    key={v.id}
                    data-testid={`shop-vehicle-${v.id}`}
                    className={`p-3.5 rounded-xl border flex flex-col justify-between gap-3 ${
                      equipped
                        ? 'bg-sky-500/12 border-sky-400'
                        : owned
                          ? 'bg-emerald-500/8 border-emerald-500/45'
                          : 'bg-zinc-950 border-zinc-800'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <span
                        className="w-9 h-9 rounded-lg border border-white/15 shrink-0 mt-0.5 flex items-center justify-center font-display font-bold text-[10px]"
                        style={{
                          backgroundColor: v.defaultColor,
                          color: isJet ? '#09090b' : '#ffffff',
                        }}
                      >
                        {isJet ? 'X43' : isHeli ? 'HELI' : 'MOTO'}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-white text-sm leading-snug truncate">
                            {v.name}
                          </span>
                          <span className="text-[10px] font-bold uppercase tracking-wider text-sky-300 shrink-0">
                            {isJet ? 'Mach 9.7' : isHeli ? 'VTOL' : 'Hyperbike'}
                          </span>
                        </div>
                        <p className="text-[11px] text-zinc-400 mt-1">{v.tagline}</p>
                        <div className="mt-1.5 font-mono-tabular text-[11px] font-bold text-sky-300 flex items-center gap-1.5">
                          <span>{v.maxSpeedKmh.toLocaleString()} km/h</span>
                          <span className="text-zinc-600" aria-hidden="true">·</span>
                          <span className="text-amber-300">{v.horsepower.toLocaleString()} HP</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-zinc-800/80">
                      <span
                        data-testid={`shop-vehicle-price-${v.id}`}
                        className="font-mono-tabular font-bold text-amber-300"
                      >
                        {priceGold.toLocaleString()} Gold
                      </span>

                      <button
                        type="button"
                        data-testid={`shop-vehicle-btn-${v.id}`}
                        disabled={!owned && !canAfford}
                        onClick={() => {
                          if (owned) {
                            onSelectVehicle?.(v.id);
                            setNotice({ ok: true, message: `Đã trang bị ${v.name}.` });
                          } else if (onBuyVehicle) {
                            const res = onBuyVehicle(v.id);
                            setNotice(res);
                          }
                        }}
                        className={`px-3 py-1.5 rounded-lg font-bold text-xs flex items-center gap-1 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                          equipped
                            ? 'bg-emerald-500 text-zinc-950'
                            : owned
                              ? 'bg-zinc-800 hover:bg-zinc-700 text-white'
                              : 'hd-accent-bg hover:brightness-110 text-zinc-950'
                        }`}
                      >
                        {equipped && <Check className="w-3.5 h-3.5" />}
                        <span>{equipped ? 'Đang chọn' : owned ? 'Trang bị' : 'Mua ngay'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {visibleItems.map((item) => {
                const owned = item.priceGold === 0 || ownedItems.includes(item.id);
                const isUpgrade = item.category === 'upgrade';
                const equipped =
                  (isUpgrade && owned) ||
                  (item.category === 'accessory' &&
                    item.accessoryId &&
                    equippedAccessories.includes(item.accessoryId)) ||
                  (item.category === 'theme' && item.themeId === activeTheme);
                const canAfford = gold >= item.priceGold;

                return (
                  <div
                    key={item.id}
                    data-testid={`shop-item-${item.id}`}
                    className={`p-3.5 rounded-xl border flex flex-col justify-between gap-3 ${
                      equipped
                        ? isUpgrade
                          ? 'bg-cyan-500/10 border-cyan-400/80'
                          : 'bg-amber-500/10 border-amber-400'
                        : 'bg-zinc-950 border-zinc-800'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <span
                        className="w-8 h-8 rounded-lg border border-white/15 shrink-0 mt-0.5 flex items-center justify-center font-display font-bold text-[10px] text-white"
                        style={{ backgroundColor: item.previewHex }}
                      >
                        {isUpgrade ? '+' : ''}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold text-white text-sm leading-snug">{item.name}</span>
                          {item.tierLabel && (
                            <span className="text-[10px] font-bold tracking-wider text-zinc-400">
                              · {item.tierLabel}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-zinc-400 mt-1">{item.description}</p>
                        {isUpgrade && (
                          <div className="flex items-center gap-1.5 mt-1.5 font-mono-tabular text-[10px] font-bold">
                            <span className="text-sky-300">
                              +{item.bonusSpeedKmh?.toLocaleString()} km/h
                            </span>
                            <span className="text-zinc-600" aria-hidden="true">·</span>
                            <span className="text-amber-300">
                              +{item.bonusHp?.toLocaleString()} HP
                            </span>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-zinc-800/80">
                      <span className="font-mono-tabular font-bold text-amber-300">
                        {item.priceGold === 0 ? 'FREE' : `${item.priceGold.toLocaleString()} Gold`}
                      </span>

                      <button
                        type="button"
                        data-testid={`shop-btn-${item.id}`}
                        disabled={isUpgrade ? owned || !canAfford : !owned && !canAfford}
                        onClick={() => handleAction(item)}
                        className={`px-3 py-1.5 rounded-lg font-bold text-xs flex items-center gap-1 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                          equipped
                            ? 'bg-emerald-500 text-zinc-950'
                            : owned
                              ? 'bg-zinc-800 hover:bg-zinc-700 text-white'
                              : 'hd-accent-bg hover:brightness-110 text-zinc-950'
                        }`}
                      >
                        {equipped && <Check className="w-3.5 h-3.5" />}
                        <span>
                          {isUpgrade
                            ? owned
                              ? 'Đã kích hoạt'
                              : 'Nâng cấp'
                            : equipped
                              ? item.category === 'theme'
                                ? 'Đang dùng'
                                : 'Đã gắn (Tháo)'
                              : owned
                                ? item.category === 'theme'
                                  ? 'Áp dụng'
                                  : 'Gắn lên xe'
                                : 'Mua ngay'}
                        </span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
