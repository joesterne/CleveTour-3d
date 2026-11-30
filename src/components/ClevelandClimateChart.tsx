import React, { useMemo, useState } from 'react';
import * as d3 from 'd3';
import { Clock, Droplets, Sun, Thermometer, Wind } from 'lucide-react';
import { LandmarkBlueprint } from '../data/clevelandLandmarks';
import {
  ClevelandHourlyClimatePoint,
  ClevelandSeasonId,
  buildClevelandHistoricalClimateProfile,
  convertFahrenheitToCelsius,
  getBestTimesOfDaySummary,
} from '../utils/tourLogic';

interface ClevelandClimateChartProps {
  landmark: LandmarkBlueprint;
  initialSeason?: ClevelandSeasonId;
}

const SEASON_TABS: Array<{ id: ClevelandSeasonId; label: string }> = [
  { id: 'SPRING', label: 'Spring' },
  { id: 'SUMMER', label: 'Summer' },
  { id: 'AUTUMN', label: 'Autumn' },
  { id: 'WINTER', label: 'Winter' },
];

export const ClevelandClimateChart: React.FC<ClevelandClimateChartProps> = ({
  landmark,
  initialSeason = 'AUTUMN',
}) => {
  const [season, setSeason] = useState<ClevelandSeasonId>(initialSeason);
  const [unit, setUnit] = useState<'F' | 'C'>('F');
  const [hoveredHour, setHoveredHour] = useState<number | null>(null);

  const hourlyData = useMemo(
    () => buildClevelandHistoricalClimateProfile(landmark, season),
    [landmark, season]
  );

  const summary = useMemo(
    () => getBestTimesOfDaySummary(landmark, season, hourlyData),
    [landmark, season, hourlyData]
  );

  const displayTemp = (tempF: number) =>
    unit === 'F' ? tempF : convertFahrenheitToCelsius(tempF);

  const width = 760;
  const height = 250;
  const margin = { top: 26, right: 42, bottom: 38, left: 42 };
  const innerWidth = width - margin.left - margin.right;
  const innerHeight = height - margin.top - margin.bottom;

  const xScale = useMemo(
    () =>
      d3
        .scaleBand<number>()
        .domain(hourlyData.map((d) => d.hour24))
        .range([0, innerWidth])
        .padding(0.24),
    [hourlyData, innerWidth]
  );

  const yTempScale = useMemo(() => {
    const temps = hourlyData.map((d) =>
      unit === 'F' ? d.avgTempF : convertFahrenheitToCelsius(d.avgTempF)
    );
    const minT = Math.floor((d3.min(temps) ?? 30) - 6);
    const maxT = Math.ceil((d3.max(temps) ?? 80) + 6);
    return d3.scaleLinear().domain([minT, maxT]).range([innerHeight, 0]);
  }, [hourlyData, innerHeight, unit]);

  const yPrecipScale = useMemo(
    () => d3.scaleLinear().domain([0, 60]).range([innerHeight, 0]),
    [innerHeight]
  );

  const tempLinePath = useMemo(() => {
    const lineGen = d3
      .line<ClevelandHourlyClimatePoint>()
      .x((d) => (xScale(d.hour24) ?? 0) + xScale.bandwidth() / 2)
      .y((d) =>
        yTempScale(
          unit === 'F' ? d.avgTempF : convertFahrenheitToCelsius(d.avgTempF)
        )
      )
      .curve(d3.curveMonotoneX);
    return lineGen(hourlyData) || '';
  }, [hourlyData, xScale, yTempScale, unit]);

  const tempAreaPath = useMemo(() => {
    const areaGen = d3
      .area<ClevelandHourlyClimatePoint>()
      .x((d) => (xScale(d.hour24) ?? 0) + xScale.bandwidth() / 2)
      .y0(innerHeight)
      .y1((d) =>
        yTempScale(
          unit === 'F' ? d.avgTempF : convertFahrenheitToCelsius(d.avgTempF)
        )
      )
      .curve(d3.curveMonotoneX);
    return areaGen(hourlyData) || '';
  }, [hourlyData, xScale, yTempScale, innerHeight, unit]);

  const comfortLinePath = useMemo(() => {
    const yComfort = d3.scaleLinear().domain([0, 100]).range([innerHeight, 0]);
    const lineGen = d3
      .line<ClevelandHourlyClimatePoint>()
      .x((d) => (xScale(d.hour24) ?? 0) + xScale.bandwidth() / 2)
      .y((d) => yComfort(d.comfortScore))
      .curve(d3.curveMonotoneX);
    return lineGen(hourlyData) || '';
  }, [hourlyData, xScale, innerHeight]);

  const activePoint =
    hourlyData.find((d) => d.hour24 === hoveredHour) ||
    hourlyData.find((d) => d.hourLabel === summary.peakComfortHourLabel) ||
    hourlyData[3];

  const yTicks = yTempScale.ticks(4);

  const morningStartX = xScale(8) ?? 0;
  const morningEndX = (xScale(11) ?? 0) + xScale.bandwidth();
  const eveningStartX = xScale(17) ?? 0;
  const eveningEndX = (xScale(19) ?? 0) + xScale.bandwidth();

  return (
    <div
      data-testid="d3-climate-trend-chart"
      className="bg-slate-950/90 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4"
    >
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="text-xs font-mono text-amber-400">
            Historical Cleveland Climate Averages · {landmark.shortTitle} Micro-Climate
          </div>
          <h4 className="text-sm sm:text-base font-bold text-white mt-0.5 flex items-center gap-2">
            <Clock className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>
              Best Times of Day to Visit ({summary.seasonLabel})
            </span>
          </h4>
        </div>

        {/* Season & Temp Unit Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Select Cleveland season"
            className="inline-flex p-1 bg-slate-900 border border-slate-800 rounded-lg"
          >
            {SEASON_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSeason(tab.id)}
                data-testid={`climate-season-${tab.id.toLowerCase()}`}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  season === tab.id
                    ? 'bg-amber-500 text-slate-950 font-semibold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div
            role="group"
            aria-label="Climate chart temperature unit"
            className="inline-flex p-1 bg-slate-900 border border-slate-800 rounded-lg"
          >
            <button
              type="button"
              onClick={() => setUnit('F')}
              className={`px-2 py-1 rounded-md text-xs font-mono font-semibold cursor-pointer ${
                unit === 'F'
                  ? 'bg-sky-500 text-slate-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              °F
            </button>
            <button
              type="button"
              onClick={() => setUnit('C')}
              className={`px-2 py-1 rounded-md text-xs font-mono font-semibold cursor-pointer ${
                unit === 'C'
                  ? 'bg-sky-500 text-slate-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              °C
            </button>
          </div>
        </div>
      </div>

      {/* D3 Responsive SVG Visualization */}
      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={`D3 historical Cleveland climate averages chart for ${landmark.shortTitle} in ${summary.seasonLabel}`}
          data-testid="d3-climate-svg"
          className="w-full min-w-[540px] h-auto select-none"
        >
          <defs>
            <linearGradient id="cleveland-temp-area" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.34" />
              <stop offset="100%" stopColor="#f59e0b" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          <g transform={`translate(${margin.left}, ${margin.top})`}>
            {/* Optimal Visiting Time Window Shaded Bands (8-11 AM & 5-7 PM) */}
            <rect
              x={morningStartX - 3}
              y={0}
              width={Math.max(10, morningEndX - morningStartX + 6)}
              height={innerHeight}
              rx={6}
              fill="#10b981"
              fillOpacity={0.1}
              stroke="#10b981"
              strokeOpacity={0.35}
              strokeDasharray="3 3"
            />
            <text
              x={(morningStartX + morningEndX) / 2}
              y={-9}
              textAnchor="middle"
              fill="#34d399"
              fontSize="10"
              fontFamily="JetBrains Mono, monospace"
              fontWeight="600"
            >
              Best Morning (8–11 AM)
            </text>

            <rect
              x={eveningStartX - 3}
              y={0}
              width={Math.max(10, eveningEndX - eveningStartX + 6)}
              height={innerHeight}
              rx={6}
              fill="#38bdf8"
              fillOpacity={0.1}
              stroke="#38bdf8"
              strokeOpacity={0.35}
              strokeDasharray="3 3"
            />
            <text
              x={(eveningStartX + eveningEndX) / 2}
              y={-9}
              textAnchor="middle"
              fill="#7dd3fc"
              fontSize="10"
              fontFamily="JetBrains Mono, monospace"
              fontWeight="600"
            >
              Golden Hour (5–7 PM)
            </text>

            {/* Horizontal Gridlines & Left Temperature Axis */}
            {yTicks.map((tick) => {
              const yPos = yTempScale(tick);
              return (
                <g key={`y-${tick}`} transform={`translate(0, ${yPos})`}>
                  <line
                    x1={0}
                    x2={innerWidth}
                    stroke="#1e293b"
                    strokeDasharray="2 4"
                  />
                  <text
                    x={-8}
                    dy="0.32em"
                    textAnchor="end"
                    fill="#94a3b8"
                    fontSize="10"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {tick}°
                  </text>
                </g>
              );
            })}

            {/* Right Y Axis Labels (Visit Comfort / Precip %) */}
            {[0, 25, 50].map((pct) => {
              const yPos = yPrecipScale(pct);
              return (
                <text
                  key={`rp-${pct}`}
                  x={innerWidth + 8}
                  y={yPos}
                  dy="0.32em"
                  textAnchor="start"
                  fill="#64748b"
                  fontSize="9.5"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {pct}%
                </text>
              );
            })}

            {/* Historical Precipitation Risk Bars */}
            {hourlyData.map((d) => {
              const bx = xScale(d.hour24) ?? 0;
              const barY = yPrecipScale(d.avgPrecipProb);
              const barH = Math.max(2, innerHeight - barY);
              const isSelected = activePoint?.hour24 === d.hour24;
              return (
                <rect
                  key={`bar-${d.hour24}`}
                  x={bx}
                  y={barY}
                  width={xScale.bandwidth()}
                  height={barH}
                  rx={3}
                  fill={isSelected ? '#38bdf8' : '#0284c7'}
                  fillOpacity={isSelected ? 0.52 : 0.25}
                />
              );
            })}

            {/* D3 Temperature Area Fill + Smooth Monotone Trend Line */}
            <path d={tempAreaPath} fill="url(#cleveland-temp-area)" />
            <path
              d={tempLinePath}
              fill="none"
              stroke="#f59e0b"
              strokeWidth={2.75}
              strokeLinecap="round"
            />

            {/* D3 Visit Comfort Index Dashed Trend Line */}
            <path
              d={comfortLinePath}
              fill="none"
              stroke="#34d399"
              strokeWidth={1.85}
              strokeDasharray="4 3"
            />

            {/* Data Point Nodes & Interactive Hover Hit Targets */}
            {hourlyData.map((d) => {
              const cx = (xScale(d.hour24) ?? 0) + xScale.bandwidth() / 2;
              const cy = yTempScale(displayTemp(d.avgTempF));
              const isHovered = activePoint?.hour24 === d.hour24;
              return (
                <g
                  key={`pt-${d.hour24}`}
                  onMouseEnter={() => setHoveredHour(d.hour24)}
                  onFocus={() => setHoveredHour(d.hour24)}
                  className="cursor-pointer"
                >
                  <rect
                    x={xScale(d.hour24) ?? 0}
                    y={0}
                    width={xScale.bandwidth()}
                    height={innerHeight + 24}
                    fill="transparent"
                  />
                  {isHovered && (
                    <line
                      x1={cx}
                      x2={cx}
                      y1={0}
                      y2={innerHeight}
                      stroke="#cbd5e1"
                      strokeOpacity={0.35}
                      strokeWidth={1}
                    />
                  )}
                  <circle
                    cx={cx}
                    cy={cy}
                    r={isHovered ? 5.2 : d.isOptimalWindow ? 3.6 : 2.5}
                    fill={
                      isHovered
                        ? '#f8fafc'
                        : d.isOptimalWindow
                        ? '#34d399'
                        : '#fbbf24'
                    }
                    stroke="#0f172a"
                    strokeWidth={1.5}
                  />
                  {/* X-Axis Hour Tick every 2 hours */}
                  {d.hour24 % 2 === 0 && (
                    <text
                      x={cx}
                      y={innerHeight + 18}
                      textAnchor="middle"
                      fill={isHovered ? '#fbbf24' : '#94a3b8'}
                      fontSize="10"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {d.hourLabel}
                    </text>
                  )}
                </g>
              );
            })}
          </g>
        </svg>
      </div>

      {/* Interactive Hour Inspection Bar + Legend + Best Window Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 pt-1 border-t border-slate-800/80 items-center">
        <div
          data-testid="d3-climate-active-hour-readout"
          className="lg:col-span-7 flex flex-wrap items-center gap-3 text-xs font-mono"
        >
          <span className="text-amber-300 font-semibold">
            {activePoint.hourLabel} · {activePoint.windowTag}
          </span>
          <span className="text-slate-300 flex items-center gap-1 tabular-nums">
            <Thermometer className="w-3.5 h-3.5 text-amber-400" />
            {displayTemp(activePoint.avgTempF)}°{unit}
          </span>
          <span className="text-sky-300 flex items-center gap-1 tabular-nums">
            <Droplets className="w-3.5 h-3.5 text-sky-400" />
            {activePoint.avgPrecipProb}% precip
          </span>
          <span className="text-slate-300 flex items-center gap-1 tabular-nums">
            <Wind className="w-3.5 h-3.5 text-slate-400" />
            {activePoint.avgWindMph} mph
          </span>
          <span className="text-emerald-400 font-semibold flex items-center gap-1 tabular-nums">
            <Sun className="w-3.5 h-3.5" />
            Comfort {activePoint.comfortScore}/100
          </span>
        </div>

        <div className="lg:col-span-5 flex flex-wrap items-center justify-start lg:justify-end gap-4 text-[11px] font-mono text-slate-400">
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-0.5 bg-amber-400 inline-block" />
            Avg Temp (°{unit})
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-0.5 bg-emerald-400 inline-block" />
            Visit Comfort
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 bg-sky-500/50 rounded-xs inline-block" />
            Precip Chance (%)
          </span>
        </div>
      </div>

      <p
        data-testid="d3-climate-best-time-summary"
        className="text-xs text-slate-300 leading-relaxed"
      >
        {summary.recommendedSummary}
      </p>
    </div>
  );
};
