import React, { useMemo, useState } from "react";
import {
  Box,
  Check,
  Copy,
  Edit3,
  Map as MapIcon,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { CityMiniMap } from "../components/CityMiniMap";
import { ZONE_TYPE_META, ZONE_TYPES_ORDER } from "../data/sampleCities";
import type { CityProject } from "../types/city";
import { computeCityAnalytics } from "../utils/cityAnalytics";

interface SavedLayoutsViewProps {
  cities: CityProject[];
  activeCityId: string;
  onSelectActive: (id: string) => void;
  onOpenInEditor: (id: string) => void;
  onOpenIn3D: (id: string) => void;
  onSaveCurrentSnapshot: () => void;
  onCreateBlankLayout: () => void;
  onDuplicateLayout: (id: string) => void;
  onRenameLayout: (id: string, nextName: string) => void;
  onDeleteLayout: (id: string) => void;
  onGoToAIPlanner: () => void;
}

type LayoutFilter = "all" | "custom" | "templates";

export const SavedLayoutsView: React.FC<SavedLayoutsViewProps> = ({
  cities,
  activeCityId,
  onSelectActive,
  onOpenInEditor,
  onOpenIn3D,
  onSaveCurrentSnapshot,
  onCreateBlankLayout,
  onDuplicateLayout,
  onRenameLayout,
  onDeleteLayout,
  onGoToAIPlanner,
}) => {
  const [filter, setFilter] = useState<LayoutFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const customCount = useMemo(
    () => cities.filter((c) => c.isCustom).length,
    [cities]
  );

  const activeCity = useMemo(
    () => cities.find((c) => c.id === activeCityId) ?? cities[0],
    [cities, activeCityId]
  );

  const filteredCities = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return cities
      .filter((c) => {
        if (filter === "custom" && !c.isCustom) return false;
        if (filter === "templates" && c.isCustom) return false;
        if (!q) return true;
        return (
          c.name.toLowerCase().includes(q) ||
          c.region.toLowerCase().includes(q) ||
          c.description.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        // Put active custom layouts and newest custom layouts first
        if (a.isCustom && !b.isCustom) return -1;
        if (!a.isCustom && b.isCustom) return 1;
        const ta = a.updatedAt || a.createdAt || "";
        const tb = b.updatedAt || b.createdAt || "";
        return tb.localeCompare(ta);
      });
  }, [cities, filter, searchQuery]);

  const startRename = (city: CityProject) => {
    setEditingId(city.id);
    setEditingName(city.name);
  };

  const commitRename = () => {
    if (editingId && editingName.trim()) {
      onRenameLayout(editingId, editingName.trim());
    }
    setEditingId(null);
    setEditingName("");
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-sky-400">Masterplan Library</p>
          <h1 className="text-2xl font-bold text-white mt-0.5">
            Saved Layouts & Blueprints
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Every city you save or generate with AI is kept safely here. Open any city in 3D View to look around, or open it in the 2D Map to make changes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onSaveCurrentSnapshot}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/70 px-3.5 py-2 text-xs font-medium text-slate-100 hover:border-sky-500/60 hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            <Copy className="h-3.5 w-3.5" />
            Save Active Snapshot
          </button>
          <button
            type="button"
            onClick={onCreateBlankLayout}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/70 px-3.5 py-2 text-xs font-medium text-slate-100 hover:border-sky-500/60 hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            New Blank Grid
          </button>
          <button
            type="button"
            onClick={onGoToAIPlanner}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Plan New Layout with AI
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4 rounded-xl border border-slate-800/80 bg-[#0d182d] p-5">
        <div>
          <div className="text-xs text-slate-400">Total Blueprints</div>
          <div className="text-2xl font-bold text-white font-mono tabular-nums mt-1">
            {cities.length}
          </div>
          <div className="text-xs text-slate-400 mt-0.5 tabular-nums">
            {customCount} custom planned · {cities.length - customCount} base templates
          </div>
        </div>

        <div className="sm:border-l sm:border-slate-800/80 sm:pl-5">
          <div className="text-xs text-slate-400">Currently Active</div>
          <div className="text-lg font-semibold text-white mt-1 truncate">
            {activeCity?.name}
          </div>
          <div className="text-xs text-slate-400 mt-0.5 tabular-nums">
            {activeCity?.zones.length ?? 0} zones · {activeCity?.isCustom ? "Planned Layout" : "Template"}
          </div>
        </div>

        <div className="sm:border-l sm:border-slate-800/80 sm:pl-5 flex flex-col justify-center">
          <div className="text-xs text-slate-400">Quick Editing</div>
          <div className="mt-2">
            <button
              type="button"
              onClick={() => onOpenInEditor(activeCityId)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-400 hover:text-sky-300"
            >
              <MapIcon className="h-3.5 w-3.5" />
              Open active layout in Map Editor
            </button>
          </div>
        </div>
      </section>

      {/* Filter & Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-[#0d182d] p-1 w-fit">
          {(
            [
              { id: "all", label: `All (${cities.length})` },
              { id: "custom", label: `Planned & Saved (${customCount})` },
              { id: "templates", label: `Templates (${cities.length - customCount})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                filter === tab.id
                  ? "bg-blue-600 text-white"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="h-3.5 w-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search layouts by name or region…"
            className="w-full rounded-lg border border-slate-800 bg-[#0d182d] pl-9 pr-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
          />
        </div>
      </div>

      {/* Empty State for Custom Filter */}
      {filteredCities.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-800 bg-[#0d182d]/60 p-10 text-center">
          <Sparkles className="h-8 w-8 text-slate-600 mx-auto mb-3" />
          <h3 className="text-base font-semibold text-white">
            {filter === "custom" ? "No planned layouts saved yet" : "No matching layouts found"}
          </h3>
          <p className="text-xs text-slate-400 max-w-md mx-auto mt-1">
            {filter === "custom"
              ? "Use the AI City Planner to generate a brand-new city layout, or save a snapshot of your current edits."
              : "Try clearing your search filter to view all blueprints."}
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={onGoToAIPlanner}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-500"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Generate Layout with AI
            </button>
            <button
              type="button"
              onClick={onSaveCurrentSnapshot}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-medium text-slate-200 hover:border-slate-500"
            >
              Save Current Snapshot
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filteredCities.map((city) => {
            const metrics = computeCityAnalytics(city);
            const isActive = city.id === activeCityId;
            const isEditing = editingId === city.id;
            const isConfirmingDelete = confirmDeleteId === city.id;
            const dateLabel = city.updatedAt || city.createdAt;
            const formattedDate = dateLabel
              ? new Date(dateLabel).toLocaleDateString(undefined, {
                  month: "short",
                  day: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                })
              : null;

            return (
              <article
                key={city.id}
                className={`rounded-xl border bg-[#0d182d] p-4 flex flex-col gap-3.5 transition-colors ${
                  isActive
                    ? "border-sky-500/60"
                    : "border-slate-800/80 hover:border-slate-700"
                }`}
              >
                {/* Preview Map */}
                <button
                  type="button"
                  onClick={() => onOpenInEditor(city.id)}
                  className="block w-full text-left group relative"
                  title="Click to open in Map Editor"
                >
                  <CityMiniMap city={city} />
                </button>

                {/* Title & Unboxed Metadata */}
                <div className="flex flex-col gap-1">
                  <div className="flex items-center gap-2 text-xs text-slate-400">
                    <span className={city.isCustom ? "text-sky-400 font-medium" : ""}>
                      {city.isCustom
                        ? city.layoutMode === "3d"
                          ? "AI 3D Layout"
                          : "Planned Layout"
                        : "Sample City"}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="truncate">{city.region}</span>
                    {isActive && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-emerald-400 font-medium">Active</span>
                      </>
                    )}
                  </div>

                  {isEditing ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        commitRename();
                      }}
                      className="flex items-center gap-1.5 mt-0.5"
                    >
                      <input
                        type="text"
                        autoFocus
                        value={editingName}
                        onChange={(e) => setEditingName(e.target.value)}
                        className="flex-1 rounded-md border border-sky-500/70 bg-slate-950 px-2.5 py-1 text-sm text-white focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="rounded-md bg-blue-600 p-1.5 text-white hover:bg-blue-500"
                        title="Save name"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="rounded-md border border-slate-700 p-1.5 text-slate-300 hover:text-white"
                        title="Cancel"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </form>
                  ) : (
                    <h3 className="text-base font-semibold text-white truncate">
                      {city.name}
                    </h3>
                  )}

                  <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed">
                    {city.description}
                  </p>
                  {formattedDate && (
                    <p className="text-[11px] text-slate-500 tabular-nums">
                      Updated {formattedDate}
                    </p>
                  )}
                </div>

                {/* Key Computed Metrics */}
                <div className="grid grid-cols-2 gap-2 border-t border-b border-slate-800/70 py-3 text-xs">
                  <div>
                    <span className="text-slate-400">Population</span>
                    <div className="font-mono font-semibold text-white tabular-nums mt-0.5">
                      {metrics.population.toLocaleString()}
                    </div>
                  </div>
                  <div>
                    <span className="text-slate-400">Zones / Area</span>
                    <div className="font-mono font-semibold text-white tabular-nums mt-0.5">
                      {city.zones.length} · {metrics.developedHectares} ha
                    </div>
                  </div>
                  <div>
                    <span className="text-slate-400">Green / Capita</span>
                    <div
                      className={`font-mono font-semibold tabular-nums mt-0.5 ${
                        metrics.greenSpace.greenSqmPerCapita >= 9
                          ? "text-emerald-400"
                          : "text-amber-400"
                      }`}
                    >
                      {metrics.greenSpace.greenSqmPerCapita} m²
                    </div>
                  </div>
                  <div>
                    <span className="text-slate-400">Congestion</span>
                    <div
                      className={`font-mono font-semibold tabular-nums mt-0.5 ${
                        metrics.traffic.congestionIndex >= 65
                          ? "text-rose-400"
                          : "text-sky-300"
                      }`}
                    >
                      {metrics.traffic.congestionIndex}%
                    </div>
                  </div>
                </div>

                {/* Primary & Secondary Actions */}
                <div className="flex flex-wrap items-center justify-between gap-2 mt-auto">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenIn3D(city.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0"
                    >
                      <Box className="h-3.5 w-3.5" />
                      View 3D
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenInEditor(city.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/70 px-2.5 py-1.5 text-xs font-medium text-slate-100 hover:border-sky-500/60 hover:text-white transition-colors whitespace-nowrap shrink-0"
                    >
                      <MapIcon className="h-3.5 w-3.5" />
                      Edit 2D
                    </button>
                    {!isActive && (
                      <button
                        type="button"
                        onClick={() => onSelectActive(city.id)}
                        className="rounded-lg border border-slate-800 bg-slate-900/40 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:border-sky-500/60 hover:text-white transition-colors whitespace-nowrap shrink-0"
                      >
                        Set Active
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    {city.isCustom && !isEditing && (
                      <button
                        type="button"
                        onClick={() => startRename(city)}
                        title="Rename layout"
                        className="rounded-lg border border-slate-800 bg-slate-900/60 p-1.5 text-slate-400 hover:border-slate-600 hover:text-white"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onDuplicateLayout(city.id)}
                      title="Duplicate layout"
                      className="rounded-lg border border-slate-800 bg-slate-900/60 p-1.5 text-slate-400 hover:border-slate-600 hover:text-white"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                    {city.isCustom && !isConfirmingDelete && (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(city.id)}
                        title="Delete saved layout"
                        className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-1.5 text-rose-300 hover:bg-rose-500/20"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                    {isConfirmingDelete && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteLayout(city.id);
                            setConfirmDeleteId(null);
                          }}
                          className="rounded-md bg-rose-600 px-2 py-1 text-[11px] font-medium text-white hover:bg-rose-500"
                        >
                          Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="rounded-md border border-slate-700 px-1.5 py-1 text-[11px] text-slate-300 hover:text-white"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Legend Strip */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-lg border border-slate-800/70 bg-[#081224] px-4 py-2.5">
        <span className="text-xs text-slate-400 mr-1">Zone Legend:</span>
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
