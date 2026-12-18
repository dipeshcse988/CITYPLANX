import React, { useState } from "react";
import {
  Activity,
  ArrowRight,
  BarChart3,
  Bot,
  Box,
  ChevronDown,
  ChevronUp,
  FileText,
  FolderKanban,
  HelpCircle,
  Map as MapIcon,
  Sliders,
} from "lucide-react";
import { CityMapEditor } from "../components/CityMapEditor";
import type { AppView, CityAnalytics, CityProject, CityZone } from "../types/city";

interface DashboardViewProps {
  city: CityProject;
  analytics: CityAnalytics;
  selectedZoneId: string | null;
  onSelectZone: (id: string | null) => void;
  onNavigate: (view: AppView) => void;
  onAddZone: (zone: Omit<CityZone, "id">) => void;
  onUpdateZone: (id: string, patch: Partial<CityZone>) => void;
  onDeleteZone: (id: string) => void;
  onDuplicateZone: (id: string) => void;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onResetCity: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  city,
  analytics,
  selectedZoneId,
  onSelectZone,
  onNavigate,
  onAddZone,
  onUpdateZone,
  onDeleteZone,
  onDuplicateZone,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
  onResetCity,
}) => {
  const powerBalance = analytics.infrastructure.powerCapacityMW - analytics.infrastructure.powerDemandMW;
  const hospitalBalance =
    analytics.infrastructure.hospitalBedsAvailable - analytics.infrastructure.hospitalBedsRequired;
  const [showGuide, setShowGuide] = useState(true);

  return (
    <div className="space-y-6">
      {/* Executive Header Banner */}
      <section className="rounded-xl border border-slate-800/80 bg-[#0d182d] p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="max-w-2xl">
            <div className="text-xs font-medium text-sky-400">
              {city.region} · {analytics.totalGridHectares} ha City Area
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight mt-1 text-balance">
              {city.name}
            </h1>
            <p className="text-sm text-slate-300 mt-2 leading-relaxed">
              {city.description}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate("view3d")}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0"
            >
              <Box className="h-4 w-4" />
              View in 3D
            </button>
            <button
              type="button"
              onClick={() => onNavigate("map")}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900/70 px-4 py-2.5 text-sm font-medium text-slate-100 hover:border-sky-500/60 hover:bg-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              <MapIcon className="h-4 w-4 text-sky-400" />
              Edit 2D Map
            </button>
            <button
              type="button"
              onClick={() => onNavigate("planner")}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900/70 px-4 py-2.5 text-sm font-medium text-slate-100 hover:border-sky-500/60 hover:bg-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              <Bot className="h-4 w-4 text-sky-400" />
              AI Planner
            </button>
            <button
              type="button"
              onClick={() => onNavigate("layouts")}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900/70 px-4 py-2.5 text-sm font-medium text-slate-100 hover:border-sky-500/60 hover:bg-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              <FolderKanban className="h-4 w-4 text-sky-400" />
              Saved Layouts
            </button>
          </div>
        </div>

        {/* Primary 4-Column KPI Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-6 pt-6 border-t border-slate-800/80">
          <div>
            <div className="text-xs text-slate-400">Total Population</div>
            <div className="text-2xl font-bold text-white font-mono tabular-nums mt-1">
              {analytics.population.toLocaleString()}
            </div>
            <div className="text-xs text-slate-400 mt-1 tabular-nums">
              {analytics.residentialDensityPerKm2.toLocaleString()} / km² residential density
            </div>
          </div>

          <div>
            <div className="text-xs text-slate-400">Green Space per Capita</div>
            <div className="text-2xl font-bold text-white font-mono tabular-nums mt-1">
              {analytics.greenSpace.greenSqmPerCapita} m²
            </div>
            <div className="text-xs mt-1 tabular-nums">
              <span
                className={
                  analytics.greenSpace.greenSqmPerCapita >= 9
                    ? "text-emerald-400"
                    : "text-amber-400"
                }
              >
                {analytics.greenSpace.greenSqmPerCapita >= 9
                  ? "Meets WHO 9 m² standard"
                  : "Below WHO 9 m² target"}
              </span>
            </div>
          </div>

          <div>
            <div className="text-xs text-slate-400">Peak Traffic Congestion</div>
            <div className="text-2xl font-bold text-white font-mono tabular-nums mt-1">
              {analytics.traffic.congestionIndex}%
            </div>
            <div className="text-xs text-slate-400 mt-1 tabular-nums">
              {analytics.traffic.avgCommuteMinutes} min avg commute · {analytics.traffic.transitModeSharePct}% transit
            </div>
          </div>

          <div>
            <div className="text-xs text-slate-400">Infrastructure Readiness</div>
            <div className="text-2xl font-bold text-white font-mono tabular-nums mt-1">
              {powerBalance >= 0 && hospitalBalance >= 0 ? "Balanced" : "Action Needed"}
            </div>
            <div className="text-xs text-slate-400 mt-1 tabular-nums">
              Power {powerBalance >= 0 ? `+${powerBalance.toFixed(0)}` : powerBalance.toFixed(0)} MW · Beds{" "}
              {hospitalBalance >= 0 ? `+${hospitalBalance}` : hospitalBalance}
            </div>
          </div>
        </div>
      </section>

      {/* Friendly Collapsible Quick-Start Guide */}
      <section className="rounded-xl border border-slate-800/80 bg-[#091222]">
        <button
          type="button"
          onClick={() => setShowGuide((s) => !s)}
          className="w-full flex items-center justify-between px-5 py-3 text-left"
        >
          <span className="inline-flex items-center gap-2 text-sm font-semibold text-white">
            <HelpCircle className="h-4 w-4 text-sky-400" />
            How to use CITY PLANX — 4 easy steps
          </span>
          <span className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-white">
            {showGuide ? (
              <>
                Hide guide
                <ChevronUp className="h-4 w-4" />
              </>
            ) : (
              <>
                Show guide
                <ChevronDown className="h-4 w-4" />
              </>
            )}
          </span>
        </button>

        {showGuide && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 px-5 pb-4 pt-1 border-t border-slate-800/60">
            <button
              type="button"
              onClick={() => onNavigate("planner")}
              className="text-left rounded-lg border border-slate-800 bg-[#0d182d] p-3 hover:border-sky-500/50 transition-colors"
            >
              <div className="text-xs font-semibold text-sky-400">Step 1 · Plan with AI</div>
              <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                Tell the AI what kind of city you want. It designs a full 2D map or 3D model for you.
              </p>
            </button>
            <button
              type="button"
              onClick={() => onNavigate("view3d")}
              className="text-left rounded-lg border border-slate-800 bg-[#0d182d] p-3 hover:border-sky-500/50 transition-colors"
            >
              <div className="text-xs font-semibold text-sky-400">Step 2 · Explore in 3D or 2D</div>
              <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                Rotate the 3D city model to see buildings clearly, or drag and resize blocks in the 2D Map.
              </p>
            </button>
            <button
              type="button"
              onClick={() => onNavigate("simulation")}
              className="text-left rounded-lg border border-slate-800 bg-[#0d182d] p-3 hover:border-sky-500/50 transition-colors"
            >
              <div className="text-xs font-semibold text-sky-400">Step 3 · Test Growth</div>
              <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                Slide population up or down in Simulation to see how power, water, parks, and traffic respond.
              </p>
            </button>
            <button
              type="button"
              onClick={() => onNavigate("reports")}
              className="text-left rounded-lg border border-slate-800 bg-[#0d182d] p-3 hover:border-sky-500/50 transition-colors"
            >
              <div className="text-xs font-semibold text-sky-400">Step 4 · Save & Print</div>
              <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                Find every city inside Saved Layouts and generate a clean summary report anytime.
              </p>
            </button>
          </div>
        )}
      </section>

      {/* Interactive Blueprint Preview */}
      <section>
        <CityMapEditor
          city={city}
          analytics={analytics}
          selectedZoneId={selectedZoneId}
          onSelectZone={onSelectZone}
          onAddZone={onAddZone}
          onUpdateZone={onUpdateZone}
          onDeleteZone={onDeleteZone}
          onDuplicateZone={onDuplicateZone}
          onUndo={onUndo}
          onRedo={onRedo}
          canUndo={canUndo}
          canRedo={canRedo}
          onResetCity={onResetCity}
          compactPreview
          onOpenFullEditor={() => onNavigate("map")}
        />
      </section>

      {/* Land-Use Mix & Spatial Alerts */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Land-Use Proportional Summary */}
        <div className="lg:col-span-7 rounded-xl border border-slate-800/80 bg-[#0d182d] p-5">
          <div className="flex items-center justify-between gap-4 mb-4">
            <div>
              <h2 className="text-base font-semibold text-white">
                Land-Use Distribution
              </h2>
              <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
                {analytics.developedHectares} ha zoned · {analytics.openLandHectares} ha open reserve
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("analytics")}
              className="inline-flex items-center gap-1 text-xs font-medium text-sky-400 hover:text-sky-300 whitespace-nowrap shrink-0"
            >
              Full Analytics
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Stacked Bar */}
          <div className="h-3 w-full rounded-full overflow-hidden bg-slate-900 flex mb-5">
            {analytics.landUse.map((item) =>
              item.hectares > 0 ? (
                <div
                  key={item.type}
                  style={{
                    width: `${item.shareOfGridPct}%`,
                    backgroundColor: item.color,
                  }}
                  title={`${item.label}: ${item.hectares} ha (${item.shareOfGridPct}%)`}
                />
              ) : null
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-3">
            {analytics.landUse.map((item) => (
              <div key={item.type} className="border-t border-slate-800/70 pt-2.5">
                <div className="flex items-center gap-1.5 text-xs text-slate-300">
                  <span
                    className="h-2.5 w-2.5 rounded-sm shrink-0"
                    style={{ backgroundColor: item.color }}
                  />
                  <span className="truncate">{item.label.replace(" Areas", "")}</span>
                </div>
                <div className="text-sm font-semibold text-white font-mono tabular-nums mt-1">
                  {item.hectares} ha{" "}
                  <span className="text-xs font-normal text-slate-400">
                    ({item.shareOfDevelopedPct}%)
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Active Spatial Advisories */}
        <div className="lg:col-span-5 rounded-xl border border-slate-800/80 bg-[#0d182d] p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-4 mb-4">
              <div>
                <h2 className="text-base font-semibold text-white">
                  Spatial Planning Diagnostics
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Live proximity and capacity audit
                </p>
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-300">
                {analytics.alerts.length} findings
              </span>
            </div>

            {analytics.alerts.length === 0 ? (
              <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-4 text-sm text-emerald-300">
                All zoning buffers, hospital coverage, and green space targets are currently satisfied.
              </div>
            ) : (
              <div className="space-y-3">
                {analytics.alerts.slice(0, 4).map((alert) => (
                  <div
                    key={alert.id}
                    className="border-b border-slate-800/70 pb-3 last:border-b-0 last:pb-0"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-slate-100">
                        {alert.title}
                      </span>
                      <span
                        className={`text-xs font-medium shrink-0 ${
                          alert.severity === "Critical"
                            ? "text-rose-400"
                            : "text-amber-400"
                        }`}
                      >
                        {alert.severity}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                      {alert.detail}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="pt-4 mt-4 border-t border-slate-800/80 flex items-center justify-between">
            <button
              type="button"
              onClick={() => onNavigate("planner")}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-400 hover:text-sky-300"
            >
              Resolve with AI City Planner
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* Workspace Module Launchers */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <button
          type="button"
          onClick={() => onNavigate("view3d")}
          className="text-left rounded-xl border border-slate-800/80 bg-[#0d182d] p-4 hover:border-sky-500/50 transition-colors group"
        >
          <Box className="h-5 w-5 text-sky-400 mb-3" />
          <div className="text-sm font-semibold text-white group-hover:text-sky-300 transition-colors">
            3D City View
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Spin around your city in 3D with Day, Sunset, and Night views.
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate("analytics")}
          className="text-left rounded-xl border border-slate-800/80 bg-[#0d182d] p-4 hover:border-sky-500/50 transition-colors group"
        >
          <BarChart3 className="h-5 w-5 text-sky-400 mb-3" />
          <div className="text-sm font-semibold text-white group-hover:text-sky-300 transition-colors">
            Smart Analytics
          </div>
          <p className="text-xs text-slate-400 mt-1">
            See homes, green parks, power, water, and traffic in clear charts.
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate("simulation")}
          className="text-left rounded-xl border border-slate-800/80 bg-[#0d182d] p-4 hover:border-sky-500/50 transition-colors group"
        >
          <Sliders className="h-5 w-5 text-blue-400 mb-3" />
          <div className="text-sm font-semibold text-white group-hover:text-sky-300 transition-colors">
            City Simulation
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Try "what if" growth scenarios using simple sliders.
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate("planner")}
          className="text-left rounded-xl border border-slate-800/80 bg-[#0d182d] p-4 hover:border-sky-500/50 transition-colors group"
        >
          <Activity className="h-5 w-5 text-emerald-400 mb-3" />
          <div className="text-sm font-semibold text-white group-hover:text-sky-300 transition-colors">
            AI City Planner
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Ask questions or let AI create a full 2D or 3D city layout.
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate("reports")}
          className="text-left rounded-xl border border-slate-800/80 bg-[#0d182d] p-4 hover:border-sky-500/50 transition-colors group"
        >
          <FileText className="h-5 w-5 text-indigo-400 mb-3" />
          <div className="text-sm font-semibold text-white group-hover:text-sky-300 transition-colors">
            Reports
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Download or print a clean summary of your city plan.
          </p>
        </button>
      </section>
    </div>
  );
};
