import React, { useMemo } from 'react';
import {
  LandmarkBlueprint,
  OfflineDistrictPack,
} from '../data/clevelandLandmarks';
import {
  GeoPoint,
  buildOfflineDistrictSnapshot,
} from '../utils/tourLogic';
import {
  Compass,
  Download,
  HardDrive,
  Layers,
  MapPin,
  WifiOff,
} from 'lucide-react';

interface OfflineDistrictSnapshotProps {
  selectedLandmark: LandmarkBlueprint;
  landmarks: LandmarkBlueprint[];
  packs: OfflineDistrictPack[];
  downloadedPackIds: string[];
  walkerPosition: GeoPoint;
  onDownloadPack: (packId: string) => void;
  onToggleOfflineMode: () => void;
  onSelectLandmark: (landmark: LandmarkBlueprint) => void;
}

export const OfflineDistrictSnapshot: React.FC<
  OfflineDistrictSnapshotProps
> = ({
  selectedLandmark,
  landmarks,
  packs,
  downloadedPackIds,
  walkerPosition,
  onDownloadPack,
  onToggleOfflineMode,
  onSelectLandmark,
}) => {
  const snapshot = useMemo(
    () =>
      buildOfflineDistrictSnapshot({
        selectedLandmark,
        landmarks,
        packs,
        downloadedPackIds,
        walkerPosition,
      }),
    [selectedLandmark, landmarks, packs, downloadedPackIds, walkerPosition]
  );

  const selectedPin =
    snapshot.landmarkPins.find((pin) => pin.isSelected) ||
    snapshot.landmarkPins[0];

  const totalPackMb = Number(
    (
      snapshot.pack.vectorTilesMb +
      snapshot.pack.meshes3DMb +
      snapshot.pack.arAudioFactsMb
    ).toFixed(1)
  );

  return (
    <section
      aria-label="Static Offline District Map Snapshot"
      data-testid="walking-guide-offline-snapshot"
      className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-xl"
    >
      {/* Header Bar */}
      <div className="px-4 py-3.5 sm:px-5 bg-slate-950/90 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-2 text-amber-400">
            <WifiOff className="w-4 h-4 shrink-0" />
            <h2 className="text-sm sm:text-base font-bold text-white tracking-tight">
              Static Offline District Map Snapshot — {snapshot.districtName}
            </h2>
          </div>
          <p className="text-xs font-mono text-slate-400 tabular-nums">
            <span className="text-sky-300">{selectedLandmark.districtName}</span>
            {' · '}
            <span>{snapshot.tileCacheSummary}</span>
            {' · '}
            <span
              data-testid="offline-snapshot-cache-status"
              className={
                snapshot.isPackCachedLocally
                  ? 'text-emerald-400'
                  : 'text-amber-300'
              }
            >
              {snapshot.isPackCachedLocally
                ? 'Full District Pack Cached Locally'
                : 'Base Corridor Snapshot · Full Pack Not Cached'}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!snapshot.isPackCachedLocally && (
            <button
              type="button"
              onClick={() => onDownloadPack(snapshot.pack.id)}
              data-testid="cache-district-tiles-btn"
              className="min-h-[44px] sm:min-h-0 px-3 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>Cache District Tiles ({totalPackMb} MB)</span>
            </button>
          )}
          <button
            type="button"
            onClick={onToggleOfflineMode}
            data-testid="snapshot-exit-offline-btn"
            className="min-h-[44px] sm:min-h-0 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold transition-colors whitespace-nowrap"
          >
            Exit Offline Mode
          </button>
        </div>
      </div>

      {/* Main Content: Static Tile SVG + District Stored Tile Index */}
      <div className="grid grid-cols-1 lg:grid-cols-12">
        {/* Static SVG Tile Snapshot */}
        <div className="lg:col-span-8 bg-[#070d19] border-b lg:border-b-0 lg:border-r border-slate-800 p-3 sm:p-4 flex flex-col justify-between gap-2.5">
          <div className="relative rounded-xl border border-slate-800/90 bg-[#08101f] overflow-hidden">
            <svg
              viewBox={`0 0 ${snapshot.svgWidth} ${snapshot.svgHeight}`}
              className="w-full h-auto block select-none"
              role="img"
              aria-label={`Static offline map snapshot of ${snapshot.districtName} showing stored z${snapshot.zoomLevel} Web Mercator tiles and district landmarks`}
              data-testid="offline-district-snapshot-svg"
            >
              <defs>
                <clipPath id={`clip-${snapshot.districtId}`}>
                  <rect
                    x="0"
                    y="0"
                    width={snapshot.svgWidth}
                    height={snapshot.svgHeight}
                  />
                </clipPath>
              </defs>

              <g clipPath={`url(#clip-${snapshot.districtId})`}>
                {/* Background */}
                <rect
                  x="0"
                  y="0"
                  width={snapshot.svgWidth}
                  height={snapshot.svgHeight}
                  fill="#08101f"
                />

                {/* Stored z16 Web Mercator Tile Grid */}
                {snapshot.storedTiles.map((tile) => (
                  <g key={tile.tileKey}>
                    <rect
                      x={tile.rect.x}
                      y={tile.rect.y}
                      width={tile.rect.width}
                      height={tile.rect.height}
                      fill={
                        snapshot.isPackCachedLocally
                          ? 'rgba(15, 23, 42, 0.42)'
                          : 'rgba(15, 23, 42, 0.25)'
                      }
                      stroke="#1e293b"
                      strokeWidth="1"
                      strokeDasharray="4 4"
                    />
                    <text
                      x={Math.max(18, Math.min(snapshot.svgWidth - 118, tile.rect.x + 8))}
                      y={Math.max(20, Math.min(snapshot.svgHeight - 16, tile.rect.y + 18))}
                      fill="#475569"
                      fontSize="8.5"
                      fontFamily="JetBrains Mono, monospace"
                      paintOrder="stroke"
                      stroke="#08101f"
                      strokeWidth="3"
                    >
                      {tile.tileKey}
                    </text>
                  </g>
                ))}

                {/* Stored Water Features (Lake Erie / Cuyahoga River) */}
                {snapshot.waterFeatures.map((wf) =>
                  wf.kind === 'lake' ? (
                    <g key={wf.id}>
                      <polygon
                        points={wf.svgPoints}
                        fill="#0b2847"
                        stroke="#0284c7"
                        strokeWidth="1.5"
                      />
                      <text
                        x={wf.labelPos.x}
                        y={wf.labelPos.y}
                        textAnchor="middle"
                        fill="#38bdf8"
                        fontSize="10"
                        fontWeight="bold"
                        fontFamily="JetBrains Mono, monospace"
                        paintOrder="stroke"
                        stroke="#0b2847"
                        strokeWidth="3.5"
                      >
                        {wf.label.toUpperCase()}
                      </text>
                    </g>
                  ) : (
                    <g key={wf.id}>
                      <polyline
                        points={wf.svgPoints}
                        fill="none"
                        stroke="#0c4a6e"
                        strokeWidth="12"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      <polyline
                        points={wf.svgPoints}
                        fill="none"
                        stroke="#0284c7"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      <text
                        x={wf.labelPos.x + 12}
                        y={wf.labelPos.y + 12}
                        fill="#38bdf8"
                        fontSize="9"
                        fontFamily="JetBrains Mono, monospace"
                        paintOrder="stroke"
                        stroke="#08101f"
                        strokeWidth="3.5"
                      >
                        {wf.label}
                      </text>
                    </g>
                  )
                )}

                {/* Stored District Street & Bridge Vectors */}
                {snapshot.streets.map((street) => (
                  <g key={street.id}>
                    <polyline
                      points={street.polylinePoints}
                      fill="none"
                      stroke={
                        street.kind === 'bridge'
                          ? '#d97706'
                          : street.kind === 'promenade'
                            ? '#0ea5e9'
                            : '#334155'
                      }
                      strokeWidth={street.kind === 'bridge' ? 4.5 : 2.5}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeDasharray={
                        street.kind === 'promenade' ? '5 3' : undefined
                      }
                    />
                    <text
                      x={street.labelPos.x}
                      y={street.labelPos.y}
                      textAnchor="middle"
                      fill={
                        street.kind === 'bridge'
                          ? '#fcd34d'
                          : street.kind === 'promenade'
                            ? '#7dd3fc'
                            : '#94a3b8'
                      }
                      fontSize="8.5"
                      fontFamily="JetBrains Mono, monospace"
                      paintOrder="stroke"
                      stroke="#08101f"
                      strokeWidth="3.5"
                      strokeLinejoin="round"
                    >
                      {street.label}
                    </text>
                  </g>
                ))}

                {/* District Walking Corridor Connector */}
                {snapshot.landmarkPins.length > 1 && (
                  <polyline
                    points={snapshot.districtTrailPoints}
                    fill="none"
                    stroke="#f59e0b"
                    strokeWidth="2.5"
                    strokeDasharray="6 4"
                    strokeLinecap="round"
                  />
                )}

                {/* Active Sightline Vector from Walker to Selected Landmark */}
                {snapshot.activeVectorLine && (
                  <line
                    x1={snapshot.activeVectorLine.x1}
                    y1={snapshot.activeVectorLine.y1}
                    x2={snapshot.activeVectorLine.x2}
                    y2={snapshot.activeVectorLine.y2}
                    stroke="#38bdf8"
                    strokeWidth="2"
                    strokeDasharray="3 3"
                  />
                )}

                {/* District Landmark Pins */}
                {snapshot.landmarkPins.map((pin) => {
                  const labelX = Math.max(
                    96,
                    Math.min(snapshot.svgWidth - 98, pin.x)
                  );
                  const labelY = pin.y < 56 ? pin.y + 26 : pin.y - 22;
                  return (
                    <g key={pin.landmark.id}>
                      {pin.isSelected && (
                        <circle
                          cx={pin.x}
                          cy={pin.y}
                          r={18}
                          fill="rgba(245, 158, 11, 0.16)"
                          stroke="#f59e0b"
                          strokeWidth="1.5"
                        />
                      )}
                      <circle
                        cx={pin.x}
                        cy={pin.y}
                        r={pin.isSelected ? 11 : 8.5}
                        fill={pin.isSelected ? '#f59e0b' : '#1e293b'}
                        stroke="#f8fafc"
                        strokeWidth="2"
                      />
                      <text
                        x={pin.x}
                        y={pin.y + 3.5}
                        textAnchor="middle"
                        fill={pin.isSelected ? '#020617' : '#f8fafc'}
                        fontSize="9.5"
                        fontWeight="bold"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {pin.landmark.walkingOrder}
                      </text>
                      <text
                        x={labelX}
                        y={labelY}
                        textAnchor="middle"
                        fill={pin.isSelected ? '#fde68a' : '#e2e8f0'}
                        fontSize="10.5"
                        fontWeight={pin.isSelected ? 'bold' : 'normal'}
                        paintOrder="stroke"
                        stroke="#08101f"
                        strokeWidth="4.5"
                        strokeLinejoin="round"
                      >
                        0{pin.landmark.walkingOrder}. {pin.landmark.shortTitle}
                      </text>
                    </g>
                  );
                })}

                {/* Walker GPS Coordinate Pin */}
                {(() => {
                  const nearSelected =
                    selectedPin &&
                    Math.hypot(
                      snapshot.walkerPin.x - selectedPin.x,
                      snapshot.walkerPin.y - selectedPin.y
                    ) < 22;
                  const youLabelY =
                    snapshot.walkerPin.y > snapshot.svgHeight - 32
                      ? snapshot.walkerPin.y - 12
                      : nearSelected
                        ? snapshot.walkerPin.y + 28
                        : snapshot.walkerPin.y + 18;
                  return (
                    <g>
                      <circle
                        cx={snapshot.walkerPin.x}
                        cy={snapshot.walkerPin.y}
                        r={6}
                        fill="#38bdf8"
                        stroke="#ffffff"
                        strokeWidth="2"
                      />
                      <text
                        x={snapshot.walkerPin.x}
                        y={youLabelY}
                        textAnchor="middle"
                        fill="#7dd3fc"
                        fontSize="9"
                        fontWeight="bold"
                        fontFamily="JetBrains Mono, monospace"
                        paintOrder="stroke"
                        stroke="#08101f"
                        strokeWidth="4"
                        strokeLinejoin="round"
                      >
                        {snapshot.walkerPin.inDistrictViewport
                          ? 'YOU'
                          : 'YOU (OFF-TILE)'}
                      </text>
                    </g>
                  );
                })()}

                {/* Static North Arrow & Scale Bar Overlay */}
                <g transform={`translate(${snapshot.svgWidth - 46}, 26)`}>
                  <circle
                    cx="0"
                    cy="0"
                    r="14"
                    fill="rgba(2, 6, 23, 0.85)"
                    stroke="#334155"
                    strokeWidth="1"
                  />
                  <path d="M 0,-9 L 4,4 L 0,1 L -4,4 Z" fill="#f59e0b" />
                  <text
                    x="0"
                    y="12"
                    textAnchor="middle"
                    fill="#cbd5e1"
                    fontSize="7.5"
                    fontWeight="bold"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    N
                  </text>
                </g>

                <g
                  transform={`translate(16, ${snapshot.svgHeight - 22})`}
                  aria-label={`Map scale ${snapshot.scaleBar.label}`}
                >
                  <rect
                    x="-6"
                    y="-12"
                    width={snapshot.scaleBar.pixelWidth + 68}
                    height="22"
                    rx="4"
                    fill="rgba(2, 6, 23, 0.82)"
                    stroke="#1e293b"
                  />
                  <line
                    x1="0"
                    y1="2"
                    x2={snapshot.scaleBar.pixelWidth}
                    y2="2"
                    stroke="#e2e8f0"
                    strokeWidth="2"
                  />
                  <line
                    x1="0"
                    y1="-2"
                    x2="0"
                    y2="6"
                    stroke="#e2e8f0"
                    strokeWidth="2"
                  />
                  <line
                    x1={snapshot.scaleBar.pixelWidth}
                    y1="-2"
                    x2={snapshot.scaleBar.pixelWidth}
                    y2="6"
                    stroke="#e2e8f0"
                    strokeWidth="2"
                  />
                  <text
                    x={snapshot.scaleBar.pixelWidth + 8}
                    y="5"
                    fill="#cbd5e1"
                    fontSize="9.5"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {snapshot.scaleBar.label}
                  </text>
                </g>
              </g>
            </svg>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-400 tabular-nums">
            <span>
              Bounds: {snapshot.bounds.minLat.toFixed(4)}°N–
              {snapshot.bounds.maxLat.toFixed(4)}°N ·{' '}
              {Math.abs(snapshot.bounds.minLng).toFixed(4)}°W–
              {Math.abs(snapshot.bounds.maxLng).toFixed(4)}°W
            </span>
            <span>Static Snapshot · Zoom z{snapshot.zoomLevel} Vector Tiles</span>
          </div>
        </div>

        {/* Right Column: Stored Tile Manifest & District Landmarks */}
        <div className="lg:col-span-4 p-4 sm:p-5 space-y-4 flex flex-col justify-between bg-slate-900/70">
          <div className="space-y-4">
            {/* Active District Metadata */}
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                <Layers className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                <span>Stored District Tile Manifest</span>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                {snapshot.pack.boundsDescription}
              </p>
              <div
                data-testid="offline-snapshot-tile-keys"
                className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 text-[11px] font-mono text-slate-300 tabular-nums leading-relaxed break-words"
              >
                {snapshot.storedTiles.map((tile) => tile.tileKey).join(' · ')}
              </div>
            </div>

            {/* District Stops Quick Switch */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-200">
                <span className="flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>District Stops ({snapshot.landmarkPins.length})</span>
                </span>
                <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                  Zoom z{snapshot.zoomLevel}
                </span>
              </div>

              <div className="space-y-2">
                {snapshot.landmarkPins.map((pin) => (
                  <button
                    key={pin.landmark.id}
                    type="button"
                    onClick={() => onSelectLandmark(pin.landmark)}
                    data-testid={`snapshot-stop-${pin.landmark.id}`}
                    className={`w-full min-h-[44px] text-left p-2.5 rounded-xl border transition-colors ${
                      pin.isSelected
                        ? 'bg-amber-500/10 border-amber-500/70 text-white'
                        : 'bg-slate-950/70 hover:bg-slate-950 border-slate-800 text-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold">
                        0{pin.landmark.walkingOrder}. {pin.landmark.shortTitle}
                      </span>
                      <span className="text-[11px] font-mono text-amber-400 tabular-nums shrink-0">
                        {pin.distanceFromWalkerMeters}m {pin.bearingCardinal}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                      {pin.landmark.architecturalStyle}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Walking Cue & Cache Footprint Footer */}
          {selectedPin && (
            <div className="pt-3 border-t border-slate-800 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-sky-300">
                <Compass className="w-3.5 h-3.5 shrink-0" />
                <span>Offline Cue from {selectedPin.landmark.shortTitle}</span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                {selectedPin.landmark.walkingCueToNext}
              </p>
              <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 tabular-nums pt-1">
                <span className="flex items-center gap-1">
                  <HardDrive className="w-3 h-3 text-slate-500" />
                  Tiles: {snapshot.pack.vectorTilesMb} MB
                </span>
                <span>Total Bundle: {totalPackMb} MB</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
