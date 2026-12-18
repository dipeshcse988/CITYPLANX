import React from "react";
import { BookmarkPlus, Map as MapIcon, Sparkles } from "lucide-react";
import { City3DViewer } from "../components/City3DViewer";
import { ZONE_TYPE_META, ZONE_TYPES_ORDER } from "../data/sampleCities";
import type { CityAnalytics, CityProject } from "../types/city";

interface City3DViewProps {
  city: CityProject;
  analytics: CityAnalytics;
  selectedZoneId: string | null;
  onSelectZone: (id: string | null) => void;
  onEditIn2D: (zoneId?: string | null) => void;
  onPlanNew3DLayout: () => void;
  onSaveSnapshot: () => void;
}

export const City3DView: React.FC<City3DViewProps> = ({
  city,
  analytics,
  selectedZoneId,
  onSelectZone,
  onEditIn2D,
  onPlanNew3DLayout,
  onSaveSnapshot,
}) => {
  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-sky-400">
            Interactive 3D City Model
          </p>
          <h1 className="text-2xl font-bold text-white mt-0.5">
            {city.name} in 3D
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Look around your city from any angle. Drag to rotate, scroll to zoom, switch Day/Sunset/Night lighting, or click any building block to inspect its details.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onEditIn2D(selectedZoneId)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/70 px-3.5 py-2 text-xs font-medium text-slate-100 hover:border-sky-500/60 hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            <MapIcon className="h-3.5 w-3.5 text-sky-400" />
            Edit in 2D Map
          </button>
          <button
            type="button"
            onClick={onSaveSnapshot}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/70 px-3.5 py-2 text-xs font-medium text-slate-100 hover:border-sky-500/60 hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            <BookmarkPlus className="h-3.5 w-3.5 text-emerald-400" />
            Save Snapshot
          </button>
          <button
            type="button"
            onClick={onPlanNew3DLayout}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Plan New 3D Layout with AI
          </button>
        </div>
      </div>

      {/* Main 3D Viewport */}
      <City3DViewer
        city={city}
        analytics={analytics}
        selectedZoneId={selectedZoneId}
        onSelectZone={onSelectZone}
        onEditIn2D={onEditIn2D}
        heightClass="h-[520px] lg:h-[620px]"
      />

      {/* Quick Numbers Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 rounded-xl border border-slate-800/80 bg-[#0d182d] p-4">
        <div>
          <div className="text-xs text-slate-400">People Living Here</div>
          <div className="text-xl font-bold text-white font-mono tabular-nums mt-0.5">
            {analytics.population.toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
            {analytics.jobs.toLocaleString()} jobs available
          </div>
        </div>
        <div className="lg:border-l lg:border-slate-800/80 lg:pl-4">
          <div className="text-xs text-slate-400">Green Space per Person</div>
          <div className="text-xl font-bold text-white font-mono tabular-nums mt-0.5">
            {analytics.greenSpace.greenSqmPerCapita} m²
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
            {analytics.greenSpace.parkHectares} ha of parks
          </div>
        </div>
        <div className="lg:border-l lg:border-slate-800/80 lg:pl-4">
          <div className="text-xs text-slate-400">Traffic Congestion</div>
          <div className="text-xl font-bold text-white font-mono tabular-nums mt-0.5">
            {analytics.traffic.congestionIndex}%
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
            {analytics.traffic.avgCommuteMinutes} min average trip
          </div>
        </div>
        <div className="lg:border-l lg:border-slate-800/80 lg:pl-4">
          <div className="text-xs text-slate-400">Total City Size</div>
          <div className="text-xl font-bold text-white font-mono tabular-nums mt-0.5">
            {city.zones.length} Zones
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
            {analytics.developedHectares} of {analytics.totalGridHectares} ha used
          </div>
        </div>
      </div>

      {/* Plain-English Color Guide */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-slate-800/70 bg-[#081224] px-4 py-2.5">
        <span className="text-xs font-medium text-slate-300 mr-1">What the colors mean:</span>
        {ZONE_TYPES_ORDER.map((t) => (
          <div key={t} className="flex items-center gap-1.5 text-xs text-slate-300">
            <span
              className="h-2.5 w-2.5 rounded-sm shrink-0"
              style={{ backgroundColor: ZONE_TYPE_META[t].color }}
            />
            <span>{ZONE_TYPE_META[t].shortLabel}</span>
          </div>
        ))}
      </div>
    </div>
  );
};
