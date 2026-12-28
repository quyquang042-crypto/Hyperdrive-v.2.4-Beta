import React from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  Navigation,
  Rocket,
  Search,
  Star,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import {
  kmhToMach,
  MODEL_CATEGORIES,
  ModelCategoryId,
  ModelVisualArchetype,
  SPEED_MODEL_LIBRARY,
  SPEED_OF_SOUND_KMH,
  SpeedModelDefinition,
} from '../game/modelLibrary';
import { ActiveSpawnedModelSummary } from '../game/types';

interface ModelLibraryModalProps {
  activeModels: ActiveSpawnedModelSummary[];
  isOnStraightRoad: boolean;
  onSpawnModel: (modelId: string) => { ok: boolean; reason?: string };
  onDespawnModel: (instanceId: number) => void;
  onClearAllModels: () => void;
  onJumpToStraightHighway: () => void;
  onClose: () => void;
}

type SpeedFilter = 'all' | 'slow' | 'subsonic' | 'supersonic' | 'hypersonic';
type SortOrder = 'speed_asc' | 'speed_desc' | 'name';

const ModelThumbnailSvg: React.FC<{
  archetype: ModelVisualArchetype;
  primary: string;
  accent: string;
}> = ({ archetype, primary, accent }) => {
  const isHuman = archetype === 'human_walk' || archetype === 'human_run';
  const isCycle = archetype === 'cyclist' || archetype === 'motorcycle';
  const isTrain = archetype === 'high_speed_train' || archetype === 'maglev_train';
  const isAir =
    archetype === 'prop_plane' ||
    archetype === 'commercial_jet' ||
    archetype === 'fighter_jet' ||
    archetype === 'hypersonic_jet';
  const isSpace =
    archetype === 'rocket' ||
    archetype === 'spacecraft' ||
    archetype === 'reentry_capsule' ||
    archetype === 'space_probe' ||
    archetype === 'ultra_object';

  return (
    <svg viewBox="0 0 64 36" className="w-12 h-7 shrink-0">
      <rect x="0" y="0" width="64" height="36" rx="4" fill="#09090b" />
      <line x1="4" y1="30" x2="60" y2="30" stroke="#27272a" strokeWidth="1" />
      {isHuman && (
        <g stroke={primary} strokeWidth="2.2" strokeLinecap="round" fill="none">
          <circle cx="32" cy="9" r="3" fill={accent} stroke="none" />
          <line x1="32" y1="12" x2={archetype === 'human_run' ? '35' : '32'} y2="21" />
          <line x1="32" y1="21" x2="26" y2="29" />
          <line x1="32" y1="21" x2="39" y2="29" />
          <line x1="33" y1="15" x2="27" y2="19" />
          <line x1="33" y1="15" x2="39" y2="17" />
        </g>
      )}
      {isCycle && (
        <g>
          <circle cx="20" cy="24" r="5" fill="none" stroke={accent} strokeWidth="1.8" />
          <circle cx="44" cy="24" r="5" fill="none" stroke={accent} strokeWidth="1.8" />
          <path d="M20 24 L31 15 L44 24 L29 24 Z" fill="none" stroke={primary} strokeWidth="2.2" />
          <circle cx="33" cy="11" r="2.4" fill={accent} />
        </g>
      )}
      {isTrain && (
        <g>
          <path d="M8 25 L50 25 Q57 25 58 20 L48 14 L10 14 Z" fill={primary} />
          <rect x="14" y="16" width="26" height="4" rx="1" fill={accent} opacity="0.85" />
          {archetype === 'maglev_train' && (
            <line x1="10" y1="27" x2="54" y2="27" stroke="#38bdf8" strokeWidth="1.5" />
          )}
        </g>
      )}
      {isAir && (
        <g>
          <polygon points="10,20 48,16 58,19 46,22" fill={primary} />
          <polygon points="24,18 34,7 39,18" fill={accent} opacity="0.9" />
          <polygon points="12,18 16,11 20,18" fill={primary} />
        </g>
      )}
      {isSpace && (
        <g>
          <path d="M16 18 L48 14 L58 18 L48 22 Z" fill={primary} />
          <polygon points="8,16 16,18 8,20" fill="#fb923c" />
          <circle cx="42" cy="18" r="2.4" fill={accent} />
          <ellipse cx="48" cy="18" rx="12" ry="9" fill="none" stroke="#38bdf8" strokeWidth="0.9" opacity="0.55" />
        </g>
      )}
      {!isHuman && !isCycle && !isTrain && !isAir && !isSpace && (
        <g>
          <path d="M10 23 L16 15 L40 14 L54 19 L54 24 L10 24 Z" fill={primary} />
          <polygon points="20,16 28,12 38,13 43,17" fill="#0ea5e9" opacity="0.7" />
          <circle cx="20" cy="25" r="3.6" fill="#18181b" stroke={accent} strokeWidth="1.5" />
          <circle cx="45" cy="25" r="3.6" fill="#18181b" stroke={accent} strokeWidth="1.5" />
        </g>
      )}
    </svg>
  );
};

const ModelCatalogCard = React.memo<{
  model: SpeedModelDefinition;
  isFav: boolean;
  onToggleFavorite: (id: string) => void;
  onSpawn: (id: string) => void;
}>(({ model: m, isFav, onToggleFavorite, onSpawn }) => {
  const isSupersonic = m.speedKmh >= SPEED_OF_SOUND_KMH;
  const mach = kmhToMach(m.speedKmh);
  return (
    <div
      data-testid={`model-card-${m.id}`}
      className="p-2 rounded-lg bg-zinc-900/85 border border-zinc-800 hover:border-zinc-700 flex items-center gap-2"
    >
      <ModelThumbnailSvg
        archetype={m.archetype}
        primary={m.primaryHex}
        accent={m.accentHex}
      />

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5">
          <span className="text-xs font-bold text-white truncate">{m.name}</span>
          {isSupersonic && (
            <span className="px-1 py-0.2 rounded bg-sky-500/20 border border-sky-400/50 text-[8px] font-bold text-sky-300 flex items-center gap-0.5 shrink-0">
              <Zap className="w-2.5 h-2.5" />
              M{mach >= 10 ? Math.round(mach) : mach.toFixed(1)}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2 text-[10px] font-mono-tabular">
          <span className={isSupersonic ? 'text-amber-300 font-bold' : 'text-sky-300 font-bold'}>
            {m.speedKmh.toLocaleString()} km/h
          </span>
          <span className="text-zinc-500">· Mach {mach < 0.1 ? mach.toFixed(3) : mach.toFixed(2)}</span>
        </div>
        <div className="text-[9px] text-zinc-500 truncate">{m.description}</div>
      </div>

      <button
        type="button"
        aria-label={`Favorite ${m.name}`}
        onClick={() => onToggleFavorite(m.id)}
        className="p-1 rounded hover:bg-zinc-800 cursor-pointer shrink-0"
      >
        <Star
          className={`w-3.5 h-3.5 ${
            isFav ? 'text-amber-400 fill-amber-400' : 'text-zinc-600'
          }`}
        />
      </button>

      <button
        type="button"
        data-testid={`spawn-model-${m.id}`}
        onClick={() => onSpawn(m.id)}
        className="h-7 px-2.5 rounded-md bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-[10px] tracking-wider shrink-0 cursor-pointer"
      >
        SPAWN
      </button>
    </div>
  );
});

export const ModelLibraryModal: React.FC<ModelLibraryModalProps> = ({
  activeModels,
  isOnStraightRoad,
  onSpawnModel,
  onDespawnModel,
  onClearAllModels,
  onJumpToStraightHighway,
  onClose,
}) => {
  const [search, setSearch] = React.useState('');
  const [category, setCategory] = React.useState<ModelCategoryId | 'all'>('all');
  const [speedFilter, setSpeedFilter] = React.useState<SpeedFilter>('all');
  const [sortOrder, setSortOrder] = React.useState<SortOrder>('speed_asc');
  const [favoritesOnly, setFavoritesOnly] = React.useState(false);
  const [favorites, setFavorites] = React.useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('hyperdrive_model_favorites_v1');
      return raw ? (JSON.parse(raw) as string[]) : ['fighter_jet', 'ultra_speed_object'];
    } catch {
      return [];
    }
  });
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [activeExpanded, setActiveExpanded] = React.useState(false);

  const toggleFavorite = React.useCallback((id: string) => {
    setFavorites((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      try {
        localStorage.setItem('hyperdrive_model_favorites_v1', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const models: SpeedModelDefinition[] = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = SPEED_MODEL_LIBRARY.filter((m) => {
      if (category !== 'all' && m.category !== category) return false;
      if (favoritesOnly && !favorites.includes(m.id)) return false;
      if (q && !m.name.toLowerCase().includes(q) && !m.description.toLowerCase().includes(q)) {
        return false;
      }
      if (speedFilter === 'slow' && m.speedKmh >= 100) return false;
      if (speedFilter === 'subsonic' && (m.speedKmh < 100 || m.speedKmh >= SPEED_OF_SOUND_KMH)) {
        return false;
      }
      if (speedFilter === 'supersonic' && m.speedKmh < SPEED_OF_SOUND_KMH) return false;
      if (speedFilter === 'hypersonic' && m.speedKmh < 10000) return false;
      return true;
    });

    list = [...list].sort((a, b) => {
      if (sortOrder === 'speed_desc') return b.speedKmh - a.speedKmh;
      if (sortOrder === 'name') return a.name.localeCompare(b.name);
      return a.speedKmh - b.speedKmh;
    });
    return list;
  }, [search, category, speedFilter, sortOrder, favoritesOnly, favorites]);

  const handleSpawn = React.useCallback(
    (id: string) => {
      const res = onSpawnModel(id);
      if (!res.ok) {
        setErrorMsg(res.reason ?? 'Models can only spawn on straight highway roads.');
      } else {
        setErrorMsg(null);
      }
    },
    [onSpawnModel],
  );

  // Side-docked non-blocking translucent panel on the right so gameplay continues live & road stays visible!
  return (
    <div
      data-testid="model-library-drawer"
      className="fixed top-14 bottom-3 right-3 z-30 w-[350px] sm:w-[400px] max-w-[92vw] pointer-events-auto rounded-xl bg-zinc-950/92 border border-zinc-700/90 shadow-2xl flex flex-col overflow-hidden"
    >
      {/* Header */}
      <div className="shrink-0 flex items-center justify-between px-3.5 py-2 border-b border-zinc-800 bg-zinc-900/90">
        <div className="flex items-center gap-2">
          <Rocket className="w-4 h-4 text-sky-400 shrink-0" />
          <div>
            <div className="font-display text-sm font-bold text-white leading-tight">
              SPEED MODEL LIBRARY
            </div>
            <div className="text-[10px] text-zinc-400">
              Live comparison · Active: <span className="text-sky-300 font-bold">{activeModels.length}/30</span>
            </div>
          </div>
        </div>
        <button
          type="button"
          data-testid="close-model-library"
          aria-label="Close Model Library"
          onClick={onClose}
          className="p-1.5 rounded-lg hover:bg-zinc-800 text-zinc-400 hover:text-white cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Straight Road Validation Notice */}
      {(!isOnStraightRoad || errorMsg) && (
        <div
          data-testid="straight-road-warning"
          className="shrink-0 mx-3 mt-2 p-2 rounded-lg bg-amber-500/12 border border-amber-400/50 text-[11px] text-amber-200 flex items-center justify-between gap-2"
        >
          <div className="flex items-start gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
            <span>
              {errorMsg ?? 'Move to a straight highway road to spawn realistic speed comparison models.'}
            </span>
          </div>
          <button
            type="button"
            data-testid="jump-straight-highway-btn"
            onClick={() => {
              setErrorMsg(null);
              onJumpToStraightHighway();
            }}
            className="px-2 py-1 rounded bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-[10px] whitespace-nowrap flex items-center gap-1 cursor-pointer"
          >
            <Navigation className="w-3 h-3" />
            <span>Highway</span>
          </button>
        </div>
      )}

      {/* Search + Sort + Favorites */}
      <div className="shrink-0 px-3 pt-2 pb-1.5 space-y-1.5 border-b border-zinc-800/80">
        <div className="flex items-center gap-1.5">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              data-testid="model-search-input"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`Search ${SPEED_MODEL_LIBRARY.length} speed models...`}
              className="w-full h-8 pl-8 pr-2.5 rounded-lg bg-zinc-900 border border-zinc-800 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-sky-400"
            />
          </div>
          <button
            type="button"
            aria-label="Favorites Filter"
            onClick={() => setFavoritesOnly((prev) => !prev)}
            className={`h-8 px-2 rounded-lg border flex items-center gap-1 text-[10px] font-bold cursor-pointer ${
              favoritesOnly
                ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Star className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            aria-label="Sort Order"
            onClick={() =>
              setSortOrder((prev) =>
                prev === 'speed_asc'
                  ? 'speed_desc'
                  : prev === 'speed_desc'
                    ? 'name'
                    : 'speed_asc',
              )
            }
            className="h-8 px-2 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-300 hover:border-zinc-700 flex items-center gap-1 text-[10px] font-semibold cursor-pointer"
          >
            <ArrowUpDown className="w-3 h-3 text-sky-400" />
            <span>
              {sortOrder === 'speed_asc' ? 'Slow↑' : sortOrder === 'speed_desc' ? 'Fast↓' : 'A-Z'}
            </span>
          </button>
        </div>

        {/* Categories */}
        <div className="flex flex-wrap items-center gap-1 pb-0.5">
          {MODEL_CATEGORIES.map((c) => {
            const shortLabel =
              c.id === 'human_sports'
                ? 'Human & Sports'
                : c.id === 'cars_motorsports'
                  ? 'Cars'
                  : c.id === 'extreme_speed'
                    ? 'Extreme'
                    : c.label;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setCategory(c.id)}
                className={`px-2 py-1 rounded text-[10px] font-semibold whitespace-nowrap cursor-pointer ${
                  category === c.id
                    ? 'bg-sky-500 text-zinc-950 font-bold'
                    : 'bg-zinc-900 text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {shortLabel}
              </button>
            );
          })}
        </div>

        {/* Speed Band Filter */}
        <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
          {(
            [
              ['all', 'All Speeds'],
              ['slow', '< 100'],
              ['subsonic', '100–1,234'],
              ['supersonic', 'Mach 1+ (≥1,235)'],
              ['hypersonic', '10K+'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSpeedFilter(id)}
              className={`px-2 py-0.5 rounded text-[9px] font-mono-tabular whitespace-nowrap border cursor-pointer ${
                speedFilter === id
                  ? 'bg-amber-500/20 border-amber-400 text-amber-300 font-bold'
                  : 'bg-zinc-900/70 border-zinc-800 text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Compact Collapsible Active Spawned Models Bar (never blocks catalog scrolling) */}
      {activeModels.length > 0 && (
        <div className="shrink-0 px-3 py-1.5 bg-zinc-900/85 border-b border-zinc-800">
          <div className="flex items-center justify-between gap-2 text-[10px]">
            <button
              type="button"
              data-testid="toggle-active-models-btn"
              onClick={() => setActiveExpanded((prev) => !prev)}
              className="font-bold text-sky-300 hover:text-sky-200 tracking-wider uppercase flex items-center gap-1.5 cursor-pointer"
            >
              <span>Active ({activeModels.length}/30)</span>
              <span className="px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-300 text-[9px] normal-case">
                {activeExpanded ? 'Hide' : 'Manage'}
              </span>
            </button>
            <button
              type="button"
              data-testid="remove-all-models-btn"
              onClick={onClearAllModels}
              className="px-2 py-0.5 rounded bg-red-950/85 hover:bg-red-900 border border-red-500/50 text-red-200 font-bold flex items-center gap-1 cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
              <span>REMOVE ALL</span>
            </button>
          </div>
          {activeExpanded && (
            <div className="mt-1.5 flex flex-col gap-1 max-h-28 overflow-y-auto custom-scroll overscroll-contain touch-pan-y">
              {activeModels.map((am) => (
                <div
                  key={am.instanceId}
                  className="flex items-center justify-between gap-2 px-2 py-1 rounded bg-zinc-950 border border-zinc-800 text-[10px]"
                >
                  <div className="truncate text-zinc-200 font-medium">
                    {am.name} ·{' '}
                    <span className="text-sky-300 font-mono-tabular">
                      {am.speedKmh.toLocaleString()} km/h
                    </span>{' '}
                    <span className="text-zinc-500">({am.distanceM.toLocaleString()}m)</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDespawnModel(am.instanceId)}
                    className="px-1.5 py-0.5 rounded bg-zinc-800 hover:bg-red-900/70 text-zinc-300 hover:text-white font-semibold cursor-pointer shrink-0"
                  >
                    Despawn
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Scrollable Model Catalog List (min-h-0 + touch-pan-y guarantees smooth scrolling even with 30 active models) */}
      <div
        data-testid="model-library-scroll-list"
        className="flex-1 min-h-0 overflow-y-auto custom-scroll overscroll-contain touch-pan-y p-2.5 space-y-1.5"
      >
        {models.map((m) => (
          <ModelCatalogCard
            key={m.id}
            model={m}
            isFav={favorites.includes(m.id)}
            onToggleFavorite={toggleFavorite}
            onSpawn={handleSpawn}
          />
        ))}

        {models.length === 0 && (
          <div className="py-8 text-center text-xs text-zinc-500">
            No models match the active search or speed filter.
          </div>
        )}
      </div>
    </div>
  );
};
