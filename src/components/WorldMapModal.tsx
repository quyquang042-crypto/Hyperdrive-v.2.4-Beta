import React, { useMemo, useState } from 'react';
import { Compass, Globe2, LocateFixed, MapPin, Maximize2, Navigation, X, ZoomIn, ZoomOut } from 'lucide-react';
import { MapId } from '../game/types';
import { MAP_LIST, MAPS_META, ROAD_SEGMENTS, ZONES } from '../game/worldData';

interface WorldMapModalProps {
  currentMapId: MapId;
  playerX: number;
  playerZ: number;
  playerHeading?: number;
  onSelectMap: (mapId: MapId) => void;
  onTeleport: (zoneId: string) => void;
  onClose: () => void;
}

export const WorldMapModal: React.FC<WorldMapModalProps> = ({
  currentMapId,
  playerX,
  playerZ,
  playerHeading = 0,
  onSelectMap,
  onTeleport,
  onClose,
}) => {
  const [followPlayer, setFollowPlayer] = useState(true);
  const [zoom, setZoom] = useState(2.2);

  // World coordinate to SVG coordinate without clamping out-of-bounds roads on dynamic pan
  const toSvg = (v: number) => ((v + 4200) / 8400) * 360;
  const playerSvgX = Math.max(4, Math.min(356, toSvg(playerX)));
  const playerSvgY = Math.max(4, Math.min(356, toSvg(playerZ)));
  const headingDeg = (-playerHeading * 180) / Math.PI;
  const mapMeta = MAPS_META[currentMapId];

  const viewBox = useMemo(() => {
    if (!followPlayer) return '0 0 360 360';
    const span = Math.max(90, Math.min(360, 360 / zoom));
    const half = span / 2;
    const minX = Math.max(0, Math.min(360 - span, playerSvgX - half));
    const minY = Math.max(0, Math.min(360 - span, playerSvgY - half));
    return `${minX.toFixed(1)} ${minY.toFixed(1)} ${span.toFixed(1)} ${span.toFixed(1)}`;
  }, [followPlayer, zoom, playerSvgX, playerSvgY]);

  const markerScale = followPlayer ? Math.max(0.45, Math.min(1.0, 1.4 / zoom)) : 1.0;

  return (
    <div className="fixed inset-0 z-40 bg-zinc-950/88 flex items-center justify-center p-3 sm:p-4">
      <div className="w-full max-w-4xl bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden flex flex-col max-h-[88vh]">
        {/* Map Switcher Header */}
        <div className="flex items-center justify-between gap-2 px-4 py-2.5 border-b border-zinc-800 bg-zinc-950/70">
          <div className="flex items-center gap-2 overflow-x-auto">
            <Globe2 className="w-4 h-4 text-sky-400 shrink-0" />
            {MAP_LIST.map((m) => (
              <button
                key={m.id}
                type="button"
                data-testid={`modal-map-${m.id}`}
                onClick={() => onSelectMap(m.id)}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap border cursor-pointer transition-colors ${
                  m.id === currentMapId
                    ? 'bg-amber-500 text-zinc-950 border-amber-400 font-bold'
                    : 'bg-zinc-900 text-zinc-300 border-zinc-800 hover:border-zinc-600'
                }`}
              >
                {m.shortName}
              </button>
            ))}
          </div>
          <button
            type="button"
            aria-label="Close World Map"
            onClick={onClose}
            className="p-1.5 rounded-md hover:bg-zinc-800 text-zinc-400 hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Split Landscape Content */}
        <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
          {/* Interactive Dynamic Radar Map */}
          <div className="p-3.5 flex-1 flex flex-col items-center justify-center bg-zinc-950 border-b md:border-b-0 md:border-r border-zinc-800">
            <div className="w-full flex items-center justify-between gap-2 mb-2 flex-wrap">
              <div className="flex items-center gap-2 min-w-0">
                <h2 className="font-display text-base font-bold text-white truncate">
                  {mapMeta.name}
                </h2>
                <span className="text-[10px] font-mono-tabular text-amber-300 px-1.5 py-0.5 rounded bg-amber-500/10 border border-amber-400/30 shrink-0">
                  X:{Math.round(playerX)} · Z:{Math.round(playerZ)}
                </span>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  data-testid="map-follow-toggle"
                  onClick={() => setFollowPlayer((v) => !v)}
                  className={`px-2 py-1 rounded border text-[10px] font-bold flex items-center gap-1 cursor-pointer ${
                    followPlayer
                      ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                      : 'bg-zinc-900 border-zinc-700 text-zinc-300 hover:border-zinc-500'
                  }`}
                >
                  {followPlayer ? <LocateFixed className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
                  <span>{followPlayer ? 'Theo xe' : 'Toàn map'}</span>
                </button>
                {followPlayer && (
                  <>
                    <button
                      type="button"
                      aria-label="Zoom in map"
                      onClick={() => setZoom((z) => Math.min(4.0, Math.round((z + 0.5) * 10) / 10))}
                      className="p-1 rounded bg-zinc-900 border border-zinc-700 text-zinc-300 hover:text-white cursor-pointer"
                    >
                      <ZoomIn className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label="Zoom out map"
                      onClick={() => setZoom((z) => Math.max(1.2, Math.round((z - 0.5) * 10) / 10))}
                      className="p-1 rounded bg-zinc-900 border border-zinc-700 text-zinc-300 hover:text-white cursor-pointer"
                    >
                      <ZoomOut className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
              </div>
            </div>

            <div className="relative w-full max-w-[300px] aspect-square">
              <svg
                data-testid="dynamic-world-map-svg"
                viewBox={viewBox}
                className="w-full h-full rounded-lg border border-zinc-700 bg-zinc-900 transition-all duration-150"
              >
                {/* Dynamic Radar Coordinate Grid */}
                <defs>
                  <pattern id="hd-map-grid" width="30" height="30" patternUnits="userSpaceOnUse">
                    <path d="M 30 0 L 0 0 0 30" fill="none" stroke="#3f3f46" strokeOpacity="0.28" strokeWidth="0.6" />
                  </pattern>
                </defs>
                <rect x="0" y="0" width="360" height="360" fill="url(#hd-map-grid)" />

                {currentMapId === 'horizon_valley' && (
                  <>
                    <rect x="275" y="170" width="85" height="190" fill="#0369a1" fillOpacity="0.35" />
                    <rect x="0" y="185" width="135" height="175" fill="#9a3412" fillOpacity="0.22" />
                    <rect x="215" y="0" width="145" height="170" fill="#581c87" fillOpacity="0.2" />
                    <rect x="140" y="210" width="135" height="150" fill="#065f46" fillOpacity="0.22" />

                    {ROAD_SEGMENTS.map((s, idx) => (
                      <line
                        key={idx}
                        x1={toSvg(s.ax)}
                        y1={toSvg(s.az)}
                        x2={toSvg(s.bx)}
                        y2={toSvg(s.bz)}
                        stroke={s.type === 'runway' ? '#ef4444' : s.type === 'highway' ? '#f59e0b' : '#71717a'}
                        strokeWidth={(s.type === 'runway' ? 3.5 : s.type === 'highway' ? 2.5 : 1.6) * markerScale}
                      />
                    ))}
                    <circle cx={toSvg(1450)} cy={toSvg(-2500)} r="20" fill="none" stroke="#eab308" strokeWidth={2 * markerScale} />
                    <circle cx={toSvg(-1400)} cy={toSvg(-1550)} r="10" fill="#ec4899" fillOpacity="0.35" stroke="#ec4899" strokeWidth={1.5 * markerScale} />

                    {ZONES.map((z) => (
                      <g key={z.id} className="cursor-pointer" onClick={() => onTeleport(z.id)}>
                        <circle
                          cx={toSvg(z.centerX)}
                          cy={toSvg(z.centerZ)}
                          r={5.5 * markerScale}
                          fill={z.color}
                          stroke="#09090b"
                          strokeWidth={1.5 * markerScale}
                        />
                        <text
                          x={toSvg(z.centerX) + 7 * markerScale}
                          y={toSvg(z.centerZ) + 3 * markerScale}
                          fontSize={8 * markerScale}
                          fill="#e4e4e7"
                          fontWeight="600"
                        >
                          {z.name.split(' ')[0]}
                        </text>
                      </g>
                    ))}
                  </>
                )}

                {currentMapId === 'tropical_jungle' && (
                  <>
                    <rect x="0" y="0" width="360" height="360" fill="#064e3b" fillOpacity="0.45" />
                    <path d="M0 140 Q 180 175 360 130" stroke="#0284c7" strokeWidth="14" fill="none" />
                    <path d="M180 0 Q 210 120 155 240 T 180 360" stroke="#f59e0b" strokeWidth="4" fill="none" />
                  </>
                )}

                {currentMapId === 'desert_frontier' && (
                  <>
                    <rect x="0" y="0" width="360" height="360" fill="#7c2d12" fillOpacity="0.35" />
                    <line x1="180" y1="0" x2="180" y2="360" stroke="#f59e0b" strokeWidth="5" />
                    <line x1="230" y1="0" x2="230" y2="360" stroke="#a1a1aa" strokeWidth="3" />
                    <line x1="0" y1="180" x2="360" y2="180" stroke="#71717a" strokeWidth="2.5" />
                  </>
                )}

                {currentMapId === 'alpine_coast' && (
                  <>
                    <rect x="0" y="0" width="210" height="360" fill="#334155" fillOpacity="0.45" />
                    <rect x="210" y="0" width="150" height="360" fill="#0284c7" fillOpacity="0.4" />
                    <path d="M185 0 Q 200 120 170 240 T 185 360" stroke="#e2e8f0" strokeWidth="4" fill="none" />
                    <line x1="60" y1="180" x2="240" y2="180" stroke="#ef4444" strokeWidth="3" />
                  </>
                )}

                {currentMapId === 'mountain' && (
                  <>
                    <rect x="0" y="0" width="360" height="360" fill="#1e3a2f" fillOpacity="0.45" />
                    <circle cx="95" cy="95" r="56" fill="none" stroke="#475569" strokeWidth="1.2" strokeDasharray="4 4" />
                    <circle cx="265" cy="240" r="68" fill="none" stroke="#475569" strokeWidth="1.2" strokeDasharray="4 4" />
                    <path d="M0 105 Q 180 140 360 95" stroke="#06b6d4" strokeWidth="6" fill="none" strokeOpacity="0.7" />
                    <path d="M0 245 Q 180 215 360 260" stroke="#06b6d4" strokeWidth="6" fill="none" strokeOpacity="0.7" />
                    <path d="M180 0 Q 225 90 145 180 T 180 360" stroke="#a3e635" strokeWidth="4.5" fill="none" />
                  </>
                )}

                {currentMapId === 'endless_cave' && (
                  <>
                    <rect x="0" y="0" width="360" height="360" fill="#090d1a" />
                    <polygon points="44,82 58,64 74,88 54,102" fill="#22d3ee" fillOpacity="0.45" stroke="#67e8f9" strokeWidth="1" />
                    <polygon points="290,118 310,96 322,126 300,136" fill="#a855f7" fillOpacity="0.45" stroke="#d8b4fe" strokeWidth="1" />
                    <polygon points="68,255 86,232 98,266 74,274" fill="#a855f7" fillOpacity="0.4" stroke="#d8b4fe" strokeWidth="1" />
                    <polygon points="274,272 292,248 308,280 282,290" fill="#22d3ee" fillOpacity="0.45" stroke="#67e8f9" strokeWidth="1" />
                    <path d="M180 0 Q 230 90 140 180 T 180 360" stroke="#1e293b" strokeWidth="26" fill="none" />
                    <path d="M180 0 Q 230 90 140 180 T 180 360" stroke="#22d3ee" strokeWidth="10" strokeOpacity="0.35" fill="none" />
                    <path d="M180 0 Q 230 90 140 180 T 180 360" stroke="#cbd5e1" strokeWidth="2.5" strokeDasharray="8 6" fill="none" />
                  </>
                )}

                {currentMapId === 'cosmic_frontier' && (
                  <>
                    <rect x="0" y="0" width="360" height="360" fill="#030712" />
                    <circle cx="75" cy="70" r="24" fill="#38bdf8" fillOpacity="0.22" stroke="#38bdf8" strokeWidth="1.2" />
                    <circle cx="285" cy="245" r="32" fill="#a855f7" fillOpacity="0.22" stroke="#c084fc" strokeWidth="1.2" />
                    <ellipse cx="285" cy="245" rx="54" ry="14" fill="none" stroke="#fbbf24" strokeOpacity="0.55" strokeWidth="1.5" transform="rotate(-18 285 245)" />
                    <circle cx="90" cy="285" r="8" fill="#06b6d4" fillOpacity="0.5" stroke="#67e8f9" strokeWidth="1.5" />
                    <circle cx="270" cy="78" r="8" fill="#f59e0b" fillOpacity="0.5" stroke="#fcd34d" strokeWidth="1.5" />
                    <path d="M180 0 Q 225 90 135 180 T 180 360" stroke="#06b6d4" strokeWidth="12" strokeOpacity="0.32" fill="none" />
                    <path d="M180 0 Q 225 90 135 180 T 180 360" stroke="#e0f2fe" strokeWidth="3" fill="none" />
                  </>
                )}

                {currentMapId === 'serpent_canyon' && (
                  <>
                    <rect x="0" y="0" width="360" height="360" fill="#7c2d12" fillOpacity="0.32" />
                    <path d="M180 0 C 260 60, 100 120, 230 180 C 300 220, 90 290, 180 360" stroke="#f59e0b" strokeWidth="8" fill="none" strokeOpacity="0.35" />
                    <path d="M180 0 C 260 60, 100 120, 230 180 C 300 220, 90 290, 180 360" stroke="#fde68a" strokeWidth="2.5" fill="none" />
                  </>
                )}

                {currentMapId === 'neon_pass' && (
                  <>
                    <rect x="0" y="0" width="360" height="360" fill="#090d1a" />
                    <path d="M180 0 C 90 70, 270 130, 110 190 C 240 245, 105 300, 180 360" stroke="#06b6d4" strokeWidth="10" fill="none" strokeOpacity="0.32" />
                    <path d="M180 0 C 90 70, 270 130, 110 190 C 240 245, 105 300, 180 360" stroke="#ec4899" strokeWidth="3" strokeDasharray="10 6" fill="none" />
                  </>
                )}

                {/* Pulsing Player Radar Ring & Directional Arrow */}
                <g transform={`translate(${playerSvgX}, ${playerSvgY})`}>
                  <circle r={12 * markerScale} fill="#38bdf8" fillOpacity="0.16" stroke="#38bdf8" strokeOpacity="0.55" strokeWidth={1 * markerScale} />
                  <g transform={`rotate(${headingDeg}) scale(${markerScale})`}>
                    <polygon points="0,-9 6,7 0,3 -6,7" fill="#ffffff" stroke="#f59e0b" strokeWidth="1.8" />
                  </g>
                </g>
              </svg>

              {/* Corner Compass Indicator */}
              <div className="absolute top-2 right-2 px-1.5 py-1 rounded bg-zinc-950/85 border border-zinc-700/80 text-[10px] font-bold text-zinc-200 flex items-center gap-1 pointer-events-none">
                <Compass className="w-3 h-3 text-amber-400" />
                <span>N</span>
              </div>
              <div className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-zinc-950/85 border border-zinc-700/80 text-[9px] text-zinc-300 pointer-events-none">
                {followPlayer ? `Zoom ${zoom.toFixed(1)}x · Live GPS` : 'Toàn bản đồ'}
              </div>
            </div>
          </div>

          {/* Right List */}
          <div className="w-full md:w-80 flex flex-col overflow-hidden">
            <div className="px-4 py-2.5 border-b border-zinc-800 text-xs font-semibold text-zinc-200">
              {currentMapId === 'horizon_valley' ? 'Fast Travel Destinations' : `${mapMeta.shortName} Highlights`}
            </div>

            <div className="flex-1 overflow-y-auto custom-scroll p-3 flex flex-col gap-2">
              {currentMapId === 'horizon_valley' ? (
                ZONES.map((z) => (
                  <button
                    key={z.id}
                    type="button"
                    onClick={() => onTeleport(z.id)}
                    className="p-2 rounded-lg bg-zinc-950/75 hover:bg-zinc-800 border border-zinc-800 text-left flex items-start justify-between gap-2 transition-colors cursor-pointer"
                  >
                    <div>
                      <div className="text-xs font-bold text-zinc-100 flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 shrink-0" style={{ color: z.color }} />
                        <span>{z.name}</span>
                      </div>
                      <div className="text-[10px] text-zinc-400 mt-0.5">{z.subtitle}</div>
                    </div>
                    <Navigation className="w-3.5 h-3.5 text-zinc-500 shrink-0 mt-0.5" />
                  </button>
                ))
              ) : (
                <div className="space-y-3 text-xs">
                  <p className="text-zinc-300 leading-relaxed">{mapMeta.subtitle}</p>
                  <div className="space-y-1.5">
                    {mapMeta.highlights.map((h) => (
                      <div
                        key={h}
                        className="p-2.5 rounded-lg bg-zinc-950 border border-zinc-800 text-zinc-200 font-medium flex items-center gap-2"
                      >
                        <span className="w-2 h-2 rounded-full" style={{ backgroundColor: mapMeta.accent }} />
                        <span>{h}</span>
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={onClose}
                    className="w-full py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 font-display font-bold text-sm cursor-pointer"
                  >
                    Drive {mapMeta.shortName}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
