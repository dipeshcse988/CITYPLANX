import React, { useState } from "react";
import { ZONE_TYPE_META } from "../data/sampleCities";
import type { CityAnalytics, CityProject } from "../types/city";

interface AnalyticsViewProps {
  city: CityProject;
  analytics: CityAnalytics;
}

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({ city, analytics }) => {
  const [hoveredType, setHoveredType] = useState<string | null>(null);

  const totalDeveloped = Math.max(1, analytics.developedHectares);

  // Build SVG Donut chart segments
  const radius = 64;
  const circumference = 2 * Math.PI * radius;
  let cumulativePct = 0;

  const donutSegments = analytics.landUse
    .filter((l) => l.hectares > 0)
    .map((item) => {
      const pct = item.hectares / totalDeveloped;
      const strokeDasharray = `${pct * circumference} ${circumference}`;
      const strokeDashoffset = -cumulativePct * circumference;
      cumulativePct += pct;
      return {
        ...item,
        strokeDasharray,
        strokeDashoffset,
      };
    });

  const infraRows = [
    {
      label: "Electrical Grid Load",
      demand: analytics.infrastructure.powerDemandMW,
      capacity: analytics.infrastructure.powerCapacityMW,
      unit: "MW",
    },
    {
      label: "Potable Water Supply",
      demand: analytics.infrastructure.waterDemandMLD,
      capacity: analytics.infrastructure.waterSupplyMLD,
      unit: "ML/day",
    },
    {
      label: "Hospital Bed Capacity",
      demand: analytics.infrastructure.hospitalBedsRequired,
      capacity: analytics.infrastructure.hospitalBedsAvailable,
      unit: "beds",
    },
    {
      label: "Education Seat Capacity",
      demand: analytics.infrastructure.educationSeatsRequired,
      capacity: analytics.infrastructure.educationSeatsAvailable,
      unit: "seats",
    },
  ];

  const maxDistrictPop = Math.max(
    1,
    ...analytics.districts.map((d) => d.population)
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-sky-400">City Health & Numbers</p>
          <h1 className="text-2xl font-bold text-white mt-0.5">
            {city.name} Analytics
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Easy-to-read charts showing how land is used, how many parks people have, and whether power, water, schools, and hospitals are enough.
          </p>
        </div>
        <div className="text-xs text-slate-400 font-mono tabular-nums">
          Total Grid: {analytics.totalGridHectares} ha · Developed: {analytics.developedHectares} ha
        </div>
      </div>

      {/* Top Row: Land-Use Donut + Green Space Coverage */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Land-Use Distribution */}
        <section className="lg:col-span-7 rounded-xl border border-slate-800/80 bg-[#0d182d] p-5">
          <h2 className="text-base font-semibold text-white">
            Land-Use Distribution
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Hectares and share of developed urban footprint across 8 zoning classes
          </p>

          <div className="mt-5 grid grid-cols-1 sm:grid-cols-12 gap-6 items-center">
            <div className="sm:col-span-5 flex items-center justify-center">
              <div className="relative w-44 h-44 flex items-center justify-center">
                <svg viewBox="0 0 160 160" className="w-full h-full -rotate-90">
                  <circle
                    cx="80"
                    cy="80"
                    r={radius}
                    fill="none"
                    stroke="#0f1e38"
                    strokeWidth="22"
                  />
                  {donutSegments.map((seg) => (
                    <circle
                      key={seg.type}
                      cx="80"
                      cy="80"
                      r={radius}
                      fill="none"
                      stroke={seg.color}
                      strokeWidth={hoveredType === seg.type ? 26 : 22}
                      strokeDasharray={seg.strokeDasharray}
                      strokeDashoffset={seg.strokeDashoffset}
                      className="transition-all duration-150 cursor-pointer"
                      onMouseEnter={() => setHoveredType(seg.type)}
                      onMouseLeave={() => setHoveredType(null)}
                    />
                  ))}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                  <span className="text-xl font-bold text-white font-mono tabular-nums">
                    {analytics.developedHectares}
                  </span>
                  <span className="text-[11px] text-slate-400">hectares</span>
                </div>
              </div>
            </div>

            <div className="sm:col-span-7 space-y-2.5">
              {analytics.landUse.map((item) => (
                <div
                  key={item.type}
                  onMouseEnter={() => setHoveredType(item.type)}
                  onMouseLeave={() => setHoveredType(null)}
                  className={`flex items-center justify-between gap-3 rounded-lg px-2.5 py-1.5 transition-colors ${
                    hoveredType === item.type ? "bg-slate-800/60" : ""
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="h-2.5 w-2.5 rounded-sm shrink-0"
                      style={{ backgroundColor: item.color }}
                    />
                    <span className="text-xs font-medium text-slate-200 truncate">
                      {item.label}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 text-xs font-mono tabular-nums shrink-0">
                    <span className="text-slate-300">{item.hectares} ha</span>
                    <span className="text-slate-400 w-12 text-right">
                      {item.shareOfDevelopedPct}%
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Green Space & Sustainability */}
        <section className="lg:col-span-5 rounded-xl border border-slate-800/80 bg-[#0d182d] p-5 flex flex-col justify-between">
          <div>
            <h2 className="text-base font-semibold text-white">
              Green Space & Ecological Coverage
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Parkland availability benchmarked against WHO 9 m²/resident minimum
            </p>

            <div className="mt-5 grid grid-cols-2 gap-4">
              <div className="rounded-lg border border-slate-800/80 bg-[#091222] p-3.5">
                <div className="text-xs text-slate-400">Green per Capita</div>
                <div className="text-2xl font-bold text-white font-mono tabular-nums mt-1">
                  {analytics.greenSpace.greenSqmPerCapita} m²
                </div>
                <div
                  className={`text-xs mt-1 ${
                    analytics.greenSpace.greenSqmPerCapita >= 9
                      ? "text-emerald-400"
                      : "text-amber-400"
                  }`}
                >
                  {analytics.greenSpace.greenSqmPerCapita >= 15
                    ? "Optimal (15+ m²)"
                    : analytics.greenSpace.greenSqmPerCapita >= 9
                    ? "Nominal (9+ m²)"
                    : "Below 9 m² WHO floor"}
                </div>
              </div>

              <div className="rounded-lg border border-slate-800/80 bg-[#091222] p-3.5">
                <div className="text-xs text-slate-400">Park Walkability</div>
                <div className="text-2xl font-bold text-white font-mono tabular-nums mt-1">
                  {analytics.greenSpace.parkAccessCoveragePct}%
                </div>
                <div className="text-xs text-slate-400 mt-1">
                  Residents within 320m of park
                </div>
              </div>
            </div>

            <div className="mt-5 space-y-3">
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-300">Urban Green Coverage</span>
                  <span className="font-mono tabular-nums text-emerald-400">
                    {analytics.greenSpace.greenCoveragePct}% ({analytics.greenSpace.parkHectares} ha)
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-900 overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 rounded-full"
                    style={{
                      width: `${Math.min(100, analytics.greenSpace.greenCoveragePct * 2.5)}%`,
                    }}
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-300">Blue Space (Water Bodies)</span>
                  <span className="font-mono tabular-nums text-cyan-400">
                    {analytics.greenSpace.waterHectares} ha
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-900 overflow-hidden">
                  <div
                    className="h-full bg-cyan-500 rounded-full"
                    style={{
                      width: `${Math.min(
                        100,
                        (analytics.greenSpace.waterHectares / totalDeveloped) * 250
                      )}%`,
                    }}
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-slate-800/80 flex items-center justify-between text-xs">
            <span className="text-slate-400">Net Annual Urban Carbon Footprint</span>
            <span className="font-mono tabular-nums text-slate-200 font-medium">
              {analytics.infrastructure.co2TonnesPerYear.toLocaleString()} tCO₂/yr
            </span>
          </div>
        </section>
      </div>

      {/* Middle Row: Population Distribution + Infrastructure Requirements */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Population Distribution by Residential District */}
        <section className="lg:col-span-6 rounded-xl border border-slate-800/80 bg-[#0d182d] p-5">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-base font-semibold text-white">
                Population Distribution
              </h2>
              <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
                {analytics.population.toLocaleString()} total residents across {analytics.districts.length} residential districts
              </p>
            </div>
            <div className="text-right">
              <div className="text-xs text-slate-400">Jobs-Housing Ratio</div>
              <div className="text-sm font-semibold text-white font-mono tabular-nums">
                {analytics.jobsToHousingRatio}
              </div>
            </div>
          </div>

          {analytics.districts.length === 0 ? (
            <p className="text-sm text-slate-400 py-8 text-center">
              No residential zones placed on the city map yet.
            </p>
          ) : (
            <div className="space-y-3.5">
              {analytics.districts.map((dist) => {
                const widthPct = Math.round((dist.population / maxDistrictPop) * 100);
                return (
                  <div key={dist.id}>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-medium text-slate-200 truncate">
                          {dist.name}
                        </span>
                        <span className="text-slate-500 capitalize shrink-0">
                          · {dist.density} density
                        </span>
                      </div>
                      <span className="font-mono tabular-nums text-slate-200 shrink-0">
                        {dist.population.toLocaleString()} ({dist.hectares} ha)
                      </span>
                    </div>
                    <div className="h-2.5 rounded-full bg-slate-900 overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${widthPct}%`,
                          backgroundColor: ZONE_TYPE_META.residential.color,
                        }}
                      />
                    </div>
                    <div className="flex items-center gap-3 mt-1 text-[11px] text-slate-400">
                      <span>{dist.nearPark ? "Park access: Yes" : "Park access: Gap"}</span>
                      <span>·</span>
                      <span>{dist.nearHospital ? "Medical radius: Covered" : "Medical radius: Distant"}</span>
                      {dist.nearIndustrialRisk && (
                        <>
                          <span>·</span>
                          <span className="text-rose-400 font-medium">
                            Industrial buffer warning
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Infrastructure Requirements */}
        <section className="lg:col-span-6 rounded-xl border border-slate-800/80 bg-[#0d182d] p-5">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-base font-semibold text-white">
                Infrastructure Requirements vs. Capacity
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Municipal utility load and civic service adequacy
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-400">
              {analytics.infrastructure.wasteTonnesPerDay} t/day solid waste
            </span>
          </div>

          <div className="space-y-4">
            {infraRows.map((row) => {
              const ratio = row.capacity > 0 ? row.demand / row.capacity : 2;
              const isDeficit = row.demand > row.capacity;
              const barPct = Math.min(100, Math.round(ratio * 100));
              return (
                <div
                  key={row.label}
                  className="rounded-lg border border-slate-800/80 bg-[#091222] p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-200">
                      {row.label}
                    </span>
                    <span
                      className={`text-xs font-medium ${
                        isDeficit ? "text-rose-400" : "text-emerald-400"
                      }`}
                    >
                      {isDeficit ? "Deficit" : "Nominal"}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between mt-1.5 text-xs font-mono tabular-nums">
                    <span className="text-white font-semibold">
                      Demand: {row.demand.toLocaleString()} {row.unit}
                    </span>
                    <span className="text-slate-400">
                      Capacity: {row.capacity.toLocaleString()} {row.unit}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-900 overflow-hidden mt-2">
                    <div
                      className={`h-full rounded-full ${
                        isDeficit ? "bg-rose-500" : "bg-sky-500"
                      }`}
                      style={{ width: `${barPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Bottom Row: Traffic & Mobility Analysis */}
      <section className="rounded-xl border border-slate-800/80 bg-[#0d182d] p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-5">
          <div>
            <h2 className="text-base font-semibold text-white">
              Traffic & Mobility Analysis
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Commuter trip volume, transit share, and arterial network strain
            </p>
          </div>
          <span
            className={`text-xs font-medium ${
              analytics.traffic.congestionIndex >= 65
                ? "text-rose-400"
                : analytics.traffic.congestionIndex >= 45
                ? "text-amber-400"
                : "text-emerald-400"
            }`}
          >
            Network Status:{" "}
            {analytics.traffic.congestionIndex >= 65
              ? "Congested"
              : analytics.traffic.congestionIndex >= 45
              ? "Moderate Load"
              : "Free-Flowing"}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-lg border border-slate-800/80 bg-[#091222] p-4">
            <div className="text-xs text-slate-400">Daily Commuter Trips</div>
            <div className="text-xl font-bold text-white font-mono tabular-nums mt-1">
              {analytics.traffic.dailyCommuterTrips.toLocaleString()}
            </div>
            <div className="text-xs text-slate-500 mt-1">Person-trips per day</div>
          </div>

          <div className="rounded-lg border border-slate-800/80 bg-[#091222] p-4">
            <div className="text-xs text-slate-400">Public Transit Mode Share</div>
            <div className="text-xl font-bold text-sky-400 font-mono tabular-nums mt-1">
              {analytics.traffic.transitModeSharePct}%
            </div>
            <div className="text-xs text-slate-500 mt-1">
              {analytics.traffic.transportHectares} ha dedicated corridors
            </div>
          </div>

          <div className="rounded-lg border border-slate-800/80 bg-[#091222] p-4">
            <div className="text-xs text-slate-400">Congestion Index</div>
            <div className="text-xl font-bold text-white font-mono tabular-nums mt-1">
              {analytics.traffic.congestionIndex} / 100
            </div>
            <div className="text-xs text-slate-500 mt-1">Peak-hour saturation</div>
          </div>

          <div className="rounded-lg border border-slate-800/80 bg-[#091222] p-4">
            <div className="text-xs text-slate-400">Avg. Commute Duration</div>
            <div className="text-xl font-bold text-white font-mono tabular-nums mt-1">
              {analytics.traffic.avgCommuteMinutes} min
            </div>
            <div className="text-xs text-slate-500 mt-1">Home-to-workplace mean</div>
          </div>
        </div>
      </section>
    </div>
  );
};
