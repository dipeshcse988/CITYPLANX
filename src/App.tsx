import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  BarChart3,
  Bot,
  Box,
  CheckCircle2,
  Compass,
  FileText,
  FolderKanban,
  LayoutDashboard,
  Map as MapIcon,
  Menu,
  Sliders,
  X,
} from "lucide-react";
import { CityMapEditor } from "./components/CityMapEditor";
import { SAMPLE_CITIES } from "./data/sampleCities";
import type {
  AppView,
  CityProject,
  CityZone,
  OptimizationResult,
  SimulationParams,
} from "./types/city";
import { computeCityAnalytics } from "./utils/cityAnalytics";
import { buildProjectFromPreset } from "./utils/cityPlacement";
import { AIPlannerView } from "./views/AIPlannerView";
import { AnalyticsView } from "./views/AnalyticsView";
import { City3DView } from "./views/City3DView";
import { DashboardView } from "./views/DashboardView";
import { ReportsView } from "./views/ReportsView";
import { SavedLayoutsView } from "./views/SavedLayoutsView";
import { SimulationView } from "./views/SimulationView";

const STORAGE_KEY = "city_planx_saved_cities_v1";
const ACTIVE_CITY_KEY = "city_planx_active_city_id_v1";
const OPT_CACHE_KEY = "city_planx_optimizations_v1";

interface NavItem {
  id: AppView;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "map", label: "City Map", icon: MapIcon },
  { id: "view3d", label: "3D View", icon: Box },
  { id: "layouts", label: "Saved Layouts", icon: FolderKanban },
  { id: "planner", label: "AI Planner", icon: Bot },
  { id: "analytics", label: "Analytics", icon: BarChart3 },
  { id: "simulation", label: "Simulation", icon: Sliders },
  { id: "reports", label: "Reports", icon: FileText },
];

function loadInitialCities(): Record<string, CityProject> {
  const map: Record<string, CityProject> = {};
  for (const preset of SAMPLE_CITIES) {
    map[preset.id] = buildProjectFromPreset(preset);
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, CityProject>;
      for (const [k, v] of Object.entries(parsed)) {
        if (v && Array.isArray(v.zones) && typeof v.name === "string") {
          const basePreset = SAMPLE_CITIES.find((c) => c.id === k);
          map[k] = {
            ...v,
            gridCols: v.gridCols || 24,
            gridRows: v.gridRows || 16,
            cellSizeMeters: v.cellSizeMeters || 100,
            isCustom: basePreset ? false : v.isCustom ?? true,
            initialZones: v.initialZones ?? basePreset?.zones ?? v.zones.map((z) => ({ ...z })),
          };
        }
      }
    }
  } catch {
    // Ignore invalid storage
  }
  return map;
}

function loadInitialActiveCityId(cities: Record<string, CityProject>): string {
  try {
    const saved = localStorage.getItem(ACTIVE_CITY_KEY);
    if (saved && cities[saved]) return saved;
  } catch {
    // ignore
  }
  return SAMPLE_CITIES[0].id;
}

function loadInitialOptimizations(): Record<string, OptimizationResult> {
  try {
    const raw = localStorage.getItem(OPT_CACHE_KEY);
    if (raw) {
      return JSON.parse(raw) as Record<string, OptimizationResult>;
    }
  } catch {
    // ignore
  }
  return {};
}

export default function App() {
  const [citiesById, setCitiesById] = useState<Record<string, CityProject>>(loadInitialCities);
  const [activeCityId, setActiveCityId] = useState<string>(() =>
    loadInitialActiveCityId(loadInitialCities())
  );
  const [optimizationsByCityId, setOptimizationsByCityId] = useState<
    Record<string, OptimizationResult>
  >(loadInitialOptimizations);

  const [activeView, setActiveView] = useState<AppView>("dashboard");
  const [viewHistory, setViewHistory] = useState<AppView[]>([]);
  const [plannerInitialMode, setPlannerInitialMode] = useState<"2d" | "3d">("3d");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [selectedZoneId, setSelectedZoneId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Undo / Redo stacks per active edit session
  const [undoStack, setUndoStack] = useState<CityZone[][]>([]);
  const [redoStack, setRedoStack] = useState<CityZone[][]>([]);

  // Shared simulation parameters
  const [simulationParams, setSimulationParams] = useState<SimulationParams>({
    populationGrowthPct: 25,
    transitInvestmentPct: 30,
    cleanEnergyPct: 40,
    verticalDensityBoost: false,
    cleanIndustryRetrofit: false,
  });

  // Handoff prompt from Simulation -> AI Planner
  const [pendingAIPrompt, setPendingAIPrompt] = useState<string | null>(null);

  const allCitiesList = useMemo(() => Object.values(citiesById), [citiesById]);
  const customCities = useMemo(() => allCitiesList.filter((c) => c.isCustom), [allCitiesList]);
  const templateCities = useMemo(() => allCitiesList.filter((c) => !c.isCustom), [allCitiesList]);

  const activeCity = citiesById[activeCityId] ?? citiesById[SAMPLE_CITIES[0].id] ?? SAMPLE_CITIES[0];
  const analytics = useMemo(() => computeCityAnalytics(activeCity), [activeCity]);

  const showToast = (msg: string) => {
    setToast(msg);
  };

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(citiesById));
    } catch {
      // ignore quota errors
    }
  }, [citiesById]);

  useEffect(() => {
    try {
      localStorage.setItem(ACTIVE_CITY_KEY, activeCityId);
    } catch {
      // ignore
    }
  }, [activeCityId]);

  useEffect(() => {
    try {
      localStorage.setItem(OPT_CACHE_KEY, JSON.stringify(optimizationsByCityId));
    } catch {
      // ignore
    }
  }, [optimizationsByCityId]);

  const commitZones = (nextZones: CityZone[]) => {
    setUndoStack((prev) => [...prev.slice(-24), activeCity.zones]);
    setRedoStack([]);
    setCitiesById((prev) => ({
      ...prev,
      [activeCity.id]: {
        ...activeCity,
        zones: nextZones,
        updatedAt: new Date().toISOString(),
      },
    }));
  };

  const handleAddZone = (zoneInput: Omit<CityZone, "id">): string => {
    const newId = `z-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const newZone: CityZone = { ...zoneInput, id: newId };
    commitZones([...activeCity.zones, newZone]);
    setSelectedZoneId(newId);
    return newId;
  };

  const handleUpdateZone = (id: string, patch: Partial<CityZone>) => {
    const nextZones = activeCity.zones.map((z) => (z.id === id ? { ...z, ...patch } : z));
    commitZones(nextZones);
  };

  const handleDeleteZone = (id: string) => {
    commitZones(activeCity.zones.filter((z) => z.id !== id));
    if (selectedZoneId === id) setSelectedZoneId(null);
  };

  const handleDuplicateZone = (id: string) => {
    const source = activeCity.zones.find((z) => z.id === id);
    if (!source) return;
    const newId = `z-${Date.now()}`;
    const shiftedX = Math.min(activeCity.gridCols - source.w, source.x + 1);
    const shiftedY = Math.min(activeCity.gridRows - source.h, source.y + 1);
    const clone: CityZone = {
      ...source,
      id: newId,
      name: `${source.name} Copy`,
      x: shiftedX,
      y: shiftedY,
    };
    commitZones([...activeCity.zones, clone]);
    setSelectedZoneId(newId);
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const previous = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));
    setRedoStack((prev) => [...prev, activeCity.zones]);
    setCitiesById((prev) => ({
      ...prev,
      [activeCity.id]: { ...activeCity, zones: previous, updatedAt: new Date().toISOString() },
    }));
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((prev) => prev.slice(0, -1));
    setUndoStack((prev) => [...prev, activeCity.zones]);
    setCitiesById((prev) => ({
      ...prev,
      [activeCity.id]: { ...activeCity, zones: next, updatedAt: new Date().toISOString() },
    }));
  };

  const handleResetCity = () => {
    const basePreset = SAMPLE_CITIES.find((c) => c.id === activeCity.id);
    const resetZones = basePreset
      ? basePreset.zones.map((z) => ({ ...z }))
      : activeCity.initialZones
      ? activeCity.initialZones.map((z) => ({ ...z }))
      : [];
    commitZones(resetZones);
    setSelectedZoneId(null);
    showToast(`Reset ${activeCity.name} to its original blueprint.`);
  };

  const handleSelectCityModel = (cityId: string) => {
    if (!citiesById[cityId]) return;
    setActiveCityId(cityId);
    setSelectedZoneId(null);
    setUndoStack([]);
    setRedoStack([]);
  };

  const navigateTo = (view: AppView) => {
    if (view !== activeView) {
      setViewHistory((prev) => [...prev.slice(-15), activeView]);
      setActiveView(view);
    }
    setMobileMenuOpen(false);
  };

  const handleBack = () => {
    if (viewHistory.length > 0) {
      const prevView = viewHistory[viewHistory.length - 1];
      setViewHistory((prev) => prev.slice(0, -1));
      setActiveView(prevView);
    } else if (activeView !== "dashboard") {
      setActiveView("dashboard");
    }
    setMobileMenuOpen(false);
  };

  const handleOpenLayoutInMap = (cityId: string) => {
    handleSelectCityModel(cityId);
    navigateTo("map");
  };

  const handleOpenLayoutIn3D = (cityId: string) => {
    handleSelectCityModel(cityId);
    navigateTo("view3d");
  };

  const handleSavePlannedLayout = (layout: CityProject) => {
    setCitiesById((prev) => ({
      ...prev,
      [layout.id]: layout,
    }));
    showToast(`Saved "${layout.name}" to Saved Layouts.`);
  };

  const handleSaveCurrentSnapshot = () => {
    const now = new Date().toISOString();
    const copyId = `custom-${Date.now()}`;
    const snapshot: CityProject = {
      ...activeCity,
      id: copyId,
      name: `${activeCity.name} (Saved Copy)`,
      isCustom: true,
      sourceCityId: activeCity.id,
      createdAt: now,
      updatedAt: now,
      zones: activeCity.zones.map((z) => ({ ...z })),
      initialZones: activeCity.zones.map((z) => ({ ...z })),
    };
    setCitiesById((prev) => ({ ...prev, [copyId]: snapshot }));
    setActiveCityId(copyId);
    showToast(`Saved snapshot "${snapshot.name}" to Saved Layouts.`);
  };

  const handleCreateBlankLayout = () => {
    const now = new Date().toISOString();
    const id = `custom-${Date.now()}`;
    const blank: CityProject = {
      id,
      name: `New Blueprint ${customCities.length + 1}`,
      region: "Blank 24×16 Grid",
      description: "Clean canvas ready for custom zoning in the Map Editor.",
      gridCols: 24,
      gridRows: 16,
      cellSizeMeters: 100,
      zones: [],
      initialZones: [],
      isCustom: true,
      createdAt: now,
      updatedAt: now,
    };
    setCitiesById((prev) => ({ ...prev, [id]: blank }));
    setActiveCityId(id);
    setSelectedZoneId(null);
    setUndoStack([]);
    setRedoStack([]);
    setActiveView("map");
    showToast(`Created blank layout "${blank.name}".`);
  };

  const handleDuplicateLayout = (id: string) => {
    const source = citiesById[id];
    if (!source) return;
    const now = new Date().toISOString();
    const copyId = `custom-${Date.now()}`;
    const copy: CityProject = {
      ...source,
      id: copyId,
      name: `${source.name} Copy`,
      isCustom: true,
      sourceCityId: source.id,
      createdAt: now,
      updatedAt: now,
      zones: source.zones.map((z) => ({ ...z })),
      initialZones: source.zones.map((z) => ({ ...z })),
    };
    setCitiesById((prev) => ({ ...prev, [copyId]: copy }));
    showToast(`Duplicated "${source.name}" into Saved Layouts.`);
  };

  const handleRenameLayout = (id: string, nextName: string) => {
    const target = citiesById[id];
    if (!target) return;
    setCitiesById((prev) => ({
      ...prev,
      [id]: {
        ...target,
        name: nextName,
        updatedAt: new Date().toISOString(),
      },
    }));
    showToast(`Renamed layout to "${nextName}".`);
  };

  const handleDeleteLayout = (id: string) => {
    const target = citiesById[id];
    if (!target || !target.isCustom) return;
    setCitiesById((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    setOptimizationsByCityId((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    if (activeCityId === id) {
      setActiveCityId(SAMPLE_CITIES[0].id);
      setSelectedZoneId(null);
      setUndoStack([]);
      setRedoStack([]);
    }
    showToast(`Deleted layout "${target.name}".`);
  };

  const activeNavLabel = NAV_ITEMS.find((n) => n.id === activeView)?.label ?? "Dashboard";
  const previousView = viewHistory.length > 0 ? viewHistory[viewHistory.length - 1] : activeView !== "dashboard" ? "dashboard" : null;
  const previousNavLabel = previousView
    ? NAV_ITEMS.find((n) => n.id === previousView)?.label ?? "Dashboard"
    : null;
  const canGoBack = previousView !== null;

  const renderCityOptions = () => (
    <>
      {customCities.length > 0 && (
        <optgroup label="Planned & Saved Layouts">
          {customCities.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </optgroup>
      )}
      <optgroup label="Base Templates">
        {templateCities.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </optgroup>
    </>
  );

  return (
    <div className="min-h-screen bg-[#060d1a] text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-800/80 bg-[#081122] no-print">
        <div className="flex items-center gap-2.5 px-6 h-16 border-b border-slate-800/80">
          <Compass className="h-5 w-5 text-sky-400 shrink-0" />
          <span className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap">
            CITY PLANX
          </span>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTo(item.id)}
                className={`w-full flex items-center justify-between gap-2 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? "bg-blue-600/15 text-sky-300 border border-sky-500/30"
                    : "text-slate-400 hover:bg-slate-900/70 hover:text-slate-100 border border-transparent"
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className={`h-4 w-4 shrink-0 ${isActive ? "text-sky-400" : "text-slate-500"}`} />
                  <span>{item.label}</span>
                </span>
                {item.id === "layouts" && customCities.length > 0 && (
                  <span className="text-xs font-mono tabular-nums text-sky-400">
                    {customCities.length}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Active City Preset & Saved Layout Switcher in Sidebar */}
        <div className="p-4 border-t border-slate-800/80 space-y-2">
          <label className="block text-xs font-medium text-slate-400">
            Active City Model
          </label>
          <select
            value={activeCity.id}
            onChange={(e) => handleSelectCityModel(e.target.value)}
            className="w-full rounded-lg border border-slate-800 bg-[#0d182d] px-3 py-2 text-xs font-medium text-slate-100 focus:border-sky-500 focus:outline-none"
          >
            {renderCityOptions()}
          </select>
          <div className="text-[11px] text-slate-500 tabular-nums">
            {analytics.population.toLocaleString()} pop · {activeCity.zones.length} zones
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[80vw] bg-[#081122] border-r border-slate-800 flex flex-col">
            <div className="flex items-center justify-between px-5 h-16 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <Compass className="h-5 w-5 text-sky-400" />
                <span className="font-display text-base font-bold text-white">
                  CITY PLANX
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <nav className="flex-1 p-3 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigateTo(item.id)}
                    className={`w-full flex items-center justify-between gap-2 rounded-lg px-3.5 py-2.5 text-sm font-medium ${
                      isActive
                        ? "bg-blue-600/15 text-sky-300 border border-sky-500/30"
                        : "text-slate-400 hover:bg-slate-900/70 hover:text-slate-100"
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{item.label}</span>
                    </span>
                    {item.id === "layouts" && customCities.length > 0 && (
                      <span className="text-xs font-mono tabular-nums text-sky-400">
                        {customCities.length}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            <div className="p-4 border-t border-slate-800">
              <label className="block text-xs text-slate-400 mb-1">
                Active City Model
              </label>
              <select
                value={activeCity.id}
                onChange={(e) => handleSelectCityModel(e.target.value)}
                className="w-full rounded-lg border border-slate-800 bg-[#0d182d] px-3 py-2 text-xs text-slate-100"
              >
                {renderCityOptions()}
              </select>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Bar with Back Navigation on Every View */}
        <header className="sticky top-0 z-30 h-16 border-b border-slate-800/80 bg-[#060d1a]/95 backdrop-blur px-4 sm:px-6 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden rounded-lg border border-slate-800 bg-[#0d182d] p-2 text-slate-300 hover:text-white shrink-0"
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={handleBack}
              disabled={!canGoBack}
              title={canGoBack ? `Go back to ${previousNavLabel}` : "You are on the home Dashboard"}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-[#0d182d] px-3 py-1.5 text-xs font-medium text-slate-100 hover:border-sky-500/60 hover:text-white disabled:opacity-40 disabled:pointer-events-none transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5 text-sky-400" />
              <span>{previousNavLabel ? `Back to ${previousNavLabel}` : "Back"}</span>
            </button>

            <div className="flex items-center gap-2 text-sm truncate ml-1">
              <span className="text-slate-400 hidden md:inline">{activeCity.name}</span>
              <span className="text-slate-600 hidden md:inline">/</span>
              <span className="font-semibold text-white truncate">{activeNavLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {activeView !== "view3d" && (
              <button
                type="button"
                onClick={() => navigateTo("view3d")}
                className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-[#0d182d] px-3 py-2 text-xs font-medium text-slate-100 hover:border-sky-500/60 hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                <Box className="h-3.5 w-3.5 text-sky-400" />
                3D View
              </button>
            )}
            {activeView !== "reports" ? (
              <button
                type="button"
                onClick={() => navigateTo("reports")}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0"
              >
                <FileText className="h-3.5 w-3.5" />
                Report
              </button>
            ) : (
              <button
                type="button"
                onClick={() => navigateTo("map")}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0"
              >
                <MapIcon className="h-3.5 w-3.5" />
                Edit Map
              </button>
            )}
          </div>
        </header>

        {/* Active View Canvas */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1440px] w-full mx-auto">
          {activeView === "dashboard" && (
            <DashboardView
              city={activeCity}
              analytics={analytics}
              selectedZoneId={selectedZoneId}
              onSelectZone={setSelectedZoneId}
              onNavigate={navigateTo}
              onAddZone={handleAddZone}
              onUpdateZone={handleUpdateZone}
              onDeleteZone={handleDeleteZone}
              onDuplicateZone={handleDuplicateZone}
              onUndo={handleUndo}
              onRedo={handleRedo}
              canUndo={undoStack.length > 0}
              canRedo={redoStack.length > 0}
              onResetCity={handleResetCity}
            />
          )}

          {activeView === "map" && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
                <div>
                  <p className="text-xs font-medium text-sky-400">
                    {activeCity.isCustom ? "Planned Layout Editor" : "Interactive Spatial Studio"}
                  </p>
                  <h1 className="text-2xl font-bold text-white mt-0.5">
                    {activeCity.name} Map Editor
                  </h1>
                </div>
                <div className="text-xs text-slate-400 tabular-nums">
                  {analytics.population.toLocaleString()} residents · {analytics.developedHectares} ha zoned · {analytics.traffic.congestionIndex}% congestion
                </div>
              </div>

              <CityMapEditor
                city={activeCity}
                analytics={analytics}
                selectedZoneId={selectedZoneId}
                onSelectZone={setSelectedZoneId}
                onAddZone={handleAddZone}
                onUpdateZone={handleUpdateZone}
                onDeleteZone={handleDeleteZone}
                onDuplicateZone={handleDuplicateZone}
                onUndo={handleUndo}
                onRedo={handleRedo}
                canUndo={undoStack.length > 0}
                canRedo={redoStack.length > 0}
                onResetCity={handleResetCity}
                onSaveAsNewLayout={handleSaveCurrentSnapshot}
                onOpen3DView={() => navigateTo("view3d")}
              />
            </div>
          )}

          {activeView === "view3d" && (
            <City3DView
              city={activeCity}
              analytics={analytics}
              selectedZoneId={selectedZoneId}
              onSelectZone={setSelectedZoneId}
              onEditIn2D={(zoneId) => {
                if (zoneId !== undefined) setSelectedZoneId(zoneId);
                navigateTo("map");
              }}
              onPlanNew3DLayout={() => {
                setPlannerInitialMode("3d");
                navigateTo("planner");
              }}
              onSaveSnapshot={handleSaveCurrentSnapshot}
            />
          )}

          {activeView === "layouts" && (
            <SavedLayoutsView
              cities={allCitiesList}
              activeCityId={activeCity.id}
              onSelectActive={(id) => {
                handleSelectCityModel(id);
                showToast(`Switched active city to "${citiesById[id]?.name}".`);
              }}
              onOpenInEditor={handleOpenLayoutInMap}
              onOpenIn3D={handleOpenLayoutIn3D}
              onSaveCurrentSnapshot={handleSaveCurrentSnapshot}
              onCreateBlankLayout={handleCreateBlankLayout}
              onDuplicateLayout={handleDuplicateLayout}
              onRenameLayout={handleRenameLayout}
              onDeleteLayout={handleDeleteLayout}
              onGoToAIPlanner={() => {
                setPlannerInitialMode("3d");
                navigateTo("planner");
              }}
            />
          )}

          {activeView === "planner" && (
            <AIPlannerView
              key={activeCity.id}
              city={activeCity}
              analytics={analytics}
              pendingPrompt={pendingAIPrompt}
              onConsumePendingPrompt={() => setPendingAIPrompt(null)}
              onAddZoneFromAI={handleAddZone}
              onSavePlannedLayout={handleSavePlannedLayout}
              onOpenLayoutInMap={handleOpenLayoutInMap}
              onOpenLayoutIn3D={handleOpenLayoutIn3D}
              onGoToMap={() => navigateTo("map")}
              onGoTo3D={() => navigateTo("view3d")}
              onGoToLayouts={() => navigateTo("layouts")}
              initialLayoutMode={plannerInitialMode}
              savedOptimization={optimizationsByCityId[activeCity.id] ?? null}
              onSaveOptimization={(res) => {
                setOptimizationsByCityId((prev) => {
                  const next = { ...prev };
                  if (res) {
                    next[activeCity.id] = res;
                  } else {
                    delete next[activeCity.id];
                  }
                  return next;
                });
              }}
            />
          )}

          {activeView === "analytics" && (
            <AnalyticsView city={activeCity} analytics={analytics} />
          )}

          {activeView === "simulation" && (
            <SimulationView
              city={activeCity}
              analytics={analytics}
              params={simulationParams}
              onChangeParams={setSimulationParams}
              onAskAIWithScenario={(prompt) => {
                setPendingAIPrompt(prompt);
                navigateTo("planner");
              }}
            />
          )}

          {activeView === "reports" && (
            <ReportsView
              key={activeCity.id}
              city={activeCity}
              analytics={analytics}
              simulationParams={simulationParams}
            />
          )}
        </main>
      </div>

      {/* Transient Notification Toast */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-lg border border-sky-500/40 bg-[#0d182d] px-4 py-2.5 text-xs font-medium text-white shadow-lg no-print"
        >
          <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
