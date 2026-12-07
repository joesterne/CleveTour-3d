import React, { useMemo, useState } from 'react';
import { CloudSun, Droplets, MapPin, Wind } from 'lucide-react';
import { LandmarkBlueprint } from '../data/clevelandLandmarks';
import {
  buildLandmark3DayWeatherForecast,
  formatTemperatureDisplay,
} from '../utils/tourLogic';
import { renderWeatherCategoryIcon } from './ClevelandWeatherWidget';

interface LandmarkWeatherForecastProps {
  landmark: LandmarkBlueprint;
}

export const LandmarkWeatherForecast: React.FC<LandmarkWeatherForecastProps> = ({
  landmark,
}) => {
  const [unit, setUnit] = useState<'F' | 'C'>('F');

  const outlook = useMemo(
    () => buildLandmark3DayWeatherForecast(landmark),
    [landmark]
  );

  return (
    <section
      aria-label={`Weather Forecast for ${landmark.shortTitle}`}
      data-testid="landmark-weather-forecast"
      className="bg-slate-950/90 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4"
    >
      {/* Forecast Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="text-xs font-mono text-sky-400 flex flex-wrap items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 shrink-0" />
            <span>
              {outlook.microClimateLabel} · {outlook.latitude.toFixed(4)}°N,{' '}
              {Math.abs(outlook.longitude).toFixed(4)}°W · {outlook.elevationMeters}m ASL
            </span>
          </div>
          <h3 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
            <CloudSun className="w-4 h-4 text-amber-400 shrink-0" />
            <span>
              Weather Forecast · 3-Day {outlook.seasonLabel} Outlook for{' '}
              {landmark.shortTitle}
            </span>
          </h3>
        </div>

        {/* Unit Toggle */}
        <div
          role="group"
          aria-label="Forecast temperature unit"
          className="inline-flex p-1 bg-slate-900 border border-slate-800 rounded-lg self-start sm:self-auto"
        >
          <button
            type="button"
            onClick={() => setUnit('F')}
            data-testid="spotlight-forecast-unit-f"
            aria-pressed={unit === 'F'}
            className={`px-2.5 py-1 rounded-md text-xs font-mono font-semibold transition-colors cursor-pointer ${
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
            data-testid="spotlight-forecast-unit-c"
            aria-pressed={unit === 'C'}
            className={`px-2.5 py-1 rounded-md text-xs font-mono font-semibold transition-colors cursor-pointer ${
              unit === 'C'
                ? 'bg-sky-500 text-slate-950'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            °C
          </button>
        </div>
      </div>

      {/* 3-Day Forecast Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        {outlook.days.map((day, idx) => (
          <div
            key={`${landmark.id}-${day.dayIndex}`}
            data-testid={`spotlight-forecast-day-${idx}`}
            className="bg-slate-900/90 border border-slate-800 rounded-xl p-3.5 flex flex-col justify-between gap-3"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-sm font-semibold text-white">
                  {day.dayLabel}
                </div>
                <div className="text-[11px] font-mono text-slate-400">
                  {day.dateLabel}
                </div>
              </div>
              <div className="p-2 rounded-lg bg-slate-950 border border-slate-800/80 shrink-0">
                {renderWeatherCategoryIcon(day.condition.iconCategory, 'w-5 h-5')}
              </div>
            </div>

            <div className="flex items-baseline justify-between gap-2 border-y border-slate-800/80 py-2.5">
              <div>
                <span className="text-[11px] font-mono uppercase tracking-wide text-slate-400 mr-1.5">
                  High
                </span>
                <span
                  data-testid={`spotlight-forecast-high-${idx}`}
                  className="text-xl font-bold font-mono text-amber-400"
                >
                  {formatTemperatureDisplay(day.highTempF, unit)}
                </span>
              </div>
              <div>
                <span className="text-[11px] font-mono uppercase tracking-wide text-slate-400 mr-1.5">
                  Low
                </span>
                <span
                  data-testid={`spotlight-forecast-low-${idx}`}
                  className="text-lg font-semibold font-mono text-sky-300"
                >
                  {formatTemperatureDisplay(day.lowTempF, unit)}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-slate-200 font-medium truncate">
                {day.condition.label}
              </span>
              <div className="flex items-center gap-2.5 shrink-0 font-mono text-[11px] text-slate-400">
                <span className="inline-flex items-center gap-1 text-sky-300">
                  <Droplets className="w-3 h-3" />
                  {day.precipitationProbabilityPercent}%
                </span>
                <span className="inline-flex items-center gap-1">
                  <Wind className="w-3 h-3" />
                  {day.windSpeedMph} mph
                </span>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Location Climate Context Note */}
      <p className="text-xs text-slate-400 leading-relaxed">
        <span className="text-slate-200 font-medium">Cleveland Climate Basis:</span>{' '}
        {outlook.climateNote}
      </p>
    </section>
  );
};
