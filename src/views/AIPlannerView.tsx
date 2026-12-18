import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  BookmarkCheck,
  Bot,
  Box,
  Compass,
  FolderKanban,
  Map as MapIcon,
  PlusCircle,
  Send,
  Sparkles,
  Trash2,
} from "lucide-react";
import { City3DViewer } from "../components/City3DViewer";
import { CityMiniMap } from "../components/CityMiniMap";
import { ZONE_TYPE_META } from "../data/sampleCities";
import type {
  CityAnalytics,
  CityProject,
  CityZone,
  OptimizationRecommendation,
  OptimizationResult,
} from "../types/city";
import { postJson } from "../utils/apiClient";
import { computeCityAnalytics } from "../utils/cityAnalytics";
import { findBestOpenSlot, formatGridCoord, sanitizeCityZones } from "../utils/cityPlacement";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  builtCity?: CityProject;
  builtZoneCount?: number;
  builtPop?: number;
}

function detectLayoutRequest(text: string): {
  isLayout: boolean;
  mode: "2d" | "3d" | null;
  population: number | null;
} {
  const lower = text.toLowerCase().trim();
  const hasBuildVerb =
    /\b(create|build|generate|make|design|draw|construct|plan|draft|render|model|produce)\b/.test(
      lower
    );
  const hasCityNoun =
    /\b(city|layout|map|blueprint|masterplan|town|village|metro|district|neighborhood|neighbourhood|smart city|3d|2d|skyline|harbor|campus|eco-city|ecocity|suburb)\b/.test(
      lower
    );
  const isPureQuestion =
    /^(why|how do i|how can we|how does|what is|what are|explain|tell me about)\b/.test(lower) &&
    !/\b(create|build|generate|make|design|draw)\s+(a|an|me|my|the|new|3d|2d)\b/.test(lower);

  const isLayout = hasBuildVerb && hasCityNoun && !isPureQuestion;

  let mode: "2d" | "3d" | null = null;
  if (/\b(2d|flat|top-down|top down)\b/.test(lower)) mode = "2d";
  else if (/\b(3d|three[- ]?dimensional|model|skyline)\b/.test(lower)) mode = "3d";

  let population: number | null = null;
  const kMatch = lower.match(/\b(\d+(?:\.\d+)?)\s*k\s*(people|residents|villagers|pop|population)?\b/);
  if (kMatch) {
    const val = Math.round(Number(kMatch[1]) * 1000);
    if (Number.isFinite(val) && val > 100) population = val;
  } else {
    const mMatch = lower.match(/\b(\d+(?:\.\d+)?)\s*(m|million)\s*(people|residents|villagers|pop|population)?\b/);
    if (mMatch) {
      const val = Math.round(Number(mMatch[1]) * 1000000);
      if (Number.isFinite(val) && val > 100) population = val;
    } else {
      const numMatch = lower.match(/\b(\d{3,}[,\d]*)\s*(people|residents|villagers|pop|population|citizens)?\b/);
      if (numMatch) {
        const val = Number(numMatch[1].replace(/,/g, ""));
        if (Number.isFinite(val) && val > 100) population = val;
      }
    }
  }

  return { isLayout, mode, population };
}

function getSettlementLabel(pop: number): string {
  if (!Number.isFinite(pop) || pop <= 100) return "Must be > 100";
  if (pop <= 2500) return "Village";
  if (pop <= 15000) return "Small Town";
  if (pop <= 90000) return "City";
  return "Large Metro";
}

interface GeneratedLayoutResponse {
  name: string;
  region: string;
  description: string;
  gridCols: number;
  gridRows: number;
  cellSizeMeters: number;
  zones: CityZone[];
}

interface AIPlannerViewProps {
  city: CityProject;
  analytics: CityAnalytics;
  pendingPrompt: string | null;
  onConsumePendingPrompt: () => void;
  onAddZoneFromAI: (zone: Omit<CityZone, "id">) => string;
  onSavePlannedLayout: (layout: CityProject) => void;
  onOpenLayoutInMap: (cityId: string) => void;
  onOpenLayoutIn3D: (cityId: string) => void;
  onGoToMap: () => void;
  onGoTo3D: () => void;
  onGoToLayouts: () => void;
  initialLayoutMode?: "2d" | "3d";
  savedOptimization: OptimizationResult | null;
  onSaveOptimization: (result: OptimizationResult | null) => void;
}

function buildCityContextPayload(city: CityProject, analytics: CityAnalytics) {
  return {
    cityName: city.name,
    region: city.region,
    gridDimensions: `${city.gridCols}x${city.gridRows} (${analytics.totalGridHectares} ha total, ${analytics.openLandHectares} ha open)`,
    population: analytics.population,
    jobs: analytics.jobs,
    jobsToHousingRatio: analytics.jobsToHousingRatio,
    greenSpace: analytics.greenSpace,
    infrastructure: analytics.infrastructure,
    traffic: analytics.traffic,
    spatialAlerts: analytics.alerts.map((a) => ({
      severity: a.severity,
      title: a.title,
      detail: a.detail,
    })),
    zones: city.zones.map((z) => ({
      name: z.name,
      type: z.type,
      density: z.density,
      gridRect: `x:${z.x}, y:${z.y}, w:${z.w}, h:${z.h}`,
      hectares: z.w * z.h,
    })),
  };
}

function renderFormattedText(text: string): React.ReactNode {
  const lines = text.split("\n");
  return lines.map((line, idx) => {
    const trimmed = line.trim();
    if (!trimmed) {
      return <div key={idx} className="h-2" />;
    }
    if (trimmed.startsWith("### ") || trimmed.startsWith("## ")) {
      return (
        <h4 key={idx} className="text-sm font-semibold text-sky-300 mt-3 mb-1">
          {trimmed.replace(/^#{2,3}\s+/, "")}
        </h4>
      );
    }
    if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
      const content = trimmed.slice(2);
      return (
        <div key={idx} className="flex items-start gap-2 pl-1 my-1 text-sm text-slate-200 leading-relaxed">
          <span className="mt-2 h-1.5 w-1.5 rounded-full bg-sky-400 shrink-0" />
          <span>{renderInlineBold(content)}</span>
        </div>
      );
    }
    return (
      <p key={idx} className="text-sm text-slate-200 leading-relaxed my-1">
        {renderInlineBold(trimmed)}
      </p>
    );
  });
}

function renderInlineBold(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={i} className="font-semibold text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={i}>{part}</React.Fragment>;
  });
}

export const AIPlannerView: React.FC<AIPlannerViewProps> = ({
  city,
  analytics,
  pendingPrompt,
  onConsumePendingPrompt,
  onAddZoneFromAI,
  onSavePlannedLayout,
  onOpenLayoutInMap,
  onOpenLayoutIn3D,
  onGoToMap,
  onGoTo3D,
  onGoToLayouts,
  initialLayoutMode = "3d",
  savedOptimization,
  onSaveOptimization,
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      content: `Hi! I'm your **CITY PLANX** planning helper. I can read everything on **${city.name}** (${analytics.population.toLocaleString()} people, ${analytics.greenSpace.greenSqmPerCapita} m² green space per person, ${analytics.traffic.congestionIndex}% traffic). Ask me any simple question on the left, or use **Plan New Layout** on the right to build a brand-new **2D or 3D city** automatically.`,
    },
  ]);
  const [input, setInput] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  const [rightTab, setRightTab] = useState<"new-layout" | "optimize">("new-layout");

  // Full new layout generator state
  const [planName, setPlanName] = useState("");
  const [planPrompt, setPlanPrompt] = useState(
    "Design a sustainable smart city with a central park spine, light rail corridor, clean-tech industrial zone buffered from housing, a waterfront, schools, and two hospitals."
  );
  const [planFocus, setPlanFocus] = useState("Sustainable 15-Minute City");
  const [planMode, setPlanMode] = useState<"2d" | "3d">(initialLayoutMode);
  const [previewMode, setPreviewMode] = useState<"2d" | "3d">(initialLayoutMode);
  const [populationInput, setPopulationInput] = useState("40000");
  const [isPlanningLayout, setIsPlanningLayout] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);
  const [latestPlannedCity, setLatestPlannedCity] = useState<CityProject | null>(null);

  const parsedPopulation = useMemo(() => {
    const cleaned = populationInput.replace(/,/g, "").trim();
    if (!cleaned) return NaN;
    return Number(cleaned);
  }, [populationInput]);
  const isPopulationValid = Number.isFinite(parsedPopulation) && Math.floor(parsedPopulation) > 100;
  const targetPopulation = isPopulationValid ? Math.round(parsedPopulation) : 40000;

  useEffect(() => {
    setPlanMode(initialLayoutMode);
    setPreviewMode(initialLayoutMode);
  }, [initialLayoutMode]);

  // Spatial optimization state (persisted in parent)
  const [focusArea, setFocusArea] = useState<string>("Balanced Urban Performance");
  const [isOptimizing, setIsOptimizing] = useState(false);
  const [optError, setOptError] = useState<string | null>(null);
  const [appliedInfo, setAppliedInfo] = useState<
    Record<string, { zoneId: string; coord: string; w: number; h: number }>
  >({});
  const [lastPlacedZoneId, setLastPlacedZoneId] = useState<string | null>(null);

  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isSending]);

  const latestPlannedAnalytics = useMemo(
    () => (latestPlannedCity ? computeCityAnalytics(latestPlannedCity) : null),
    [latestPlannedCity]
  );

  const buildCityFromPrompt = async (
    rawPrompt: string,
    modeOverride?: "2d" | "3d",
    popOverride?: number,
    nameOverride?: string
  ): Promise<CityProject> => {
    const useMode = modeOverride ?? planMode;
    const usePop = popOverride ?? Math.round(parsedPopulation);
    if (!Number.isFinite(usePop) || Math.floor(usePop) <= 100) {
      throw new Error("Please enter more than 100 people (for example, 250 for a village or 40,000 for a city).");
    }
    const useName = (nameOverride ?? planName).trim() || undefined;

    const data = await postJson<GeneratedLayoutResponse>(
      "/api/ai/generate-layout",
      {
        prompt: rawPrompt.trim(),
        cityName: useName,
        focusArea: planFocus,
        layoutMode: useMode,
        populationTarget: usePop,
        currentCityContext: {
          referenceCity: city.name,
          population: analytics.population,
        },
      },
      75000
    );

    const safeZones = sanitizeCityZones(
      data.zones,
      data.gridCols || 24,
      data.gridRows || 16,
      `plan-${Date.now()}`
    );

    if (safeZones.length === 0) {
      throw new Error("Generated layout contained no valid non-overlapping zones.");
    }

    const now = new Date().toISOString();
    const newProject: CityProject = {
      id: `custom-${Date.now()}`,
      name: useName || data.name || "Planned Smart City",
      region: data.region || "Custom Masterplan Grid",
      description: data.description || rawPrompt.trim(),
      gridCols: data.gridCols || 24,
      gridRows: data.gridRows || 16,
      cellSizeMeters: data.cellSizeMeters || 100,
      zones: safeZones,
      initialZones: safeZones.map((z) => ({ ...z })),
      isCustom: true,
      sourceCityId: city.id,
      focusArea: planFocus,
      layoutMode: useMode,
      targetPopulation: usePop,
      createdAt: now,
      updatedAt: now,
    };

    setLatestPlannedCity(newProject);
    setPlanMode(useMode);
    setPreviewMode(useMode);
    setRightTab("new-layout");
    onSavePlannedLayout(newProject);
    return newProject;
  };

  const sendQuestion = async (questionText: string, forceBuildLayout = false) => {
    const trimmed = questionText.trim();
    if (!trimmed || isSending || isPlanningLayout) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      content: trimmed,
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput("");
    setChatError(null);
    setPlanError(null);

    const intent = detectLayoutRequest(trimmed);
    const shouldBuild = forceBuildLayout || intent.isLayout;

    if (shouldBuild) {
      const targetMode = intent.mode ?? planMode;
      const targetPop = intent.population ?? targetPopulation;
      setPlanPrompt(trimmed);
      if (intent.population) setPopulationInput(String(intent.population));
      setIsSending(true);
      setIsPlanningLayout(true);

      try {
        const built = await buildCityFromPrompt(trimmed, targetMode, targetPop, "");
        const builtStats = computeCityAnalytics(built);
        const typeCounts = new Map<string, number>();
        for (const z of built.zones) {
          typeCounts.set(z.type, (typeCounts.get(z.type) ?? 0) + 1);
        }
        const summaryParts = Array.from(typeCounts.entries()).map(
          ([type, count]) => `${count} ${type}${count > 1 ? "s" : ""}`
        );

        const displayPop = built.targetPopulation ?? builtStats.population;
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: "assistant",
            content: `I built **${built.name}** (${getSettlementLabel(displayPop)} for **${displayPop.toLocaleString()} people**) matching your prompt and saved it to **Saved Layouts**. It includes ${built.zones.length} non-overlapping zones (${summaryParts.join(", ")}).`,
            builtCity: built,
            builtZoneCount: built.zones.length,
            builtPop: displayPop,
          },
        ]);
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : "Could not build that layout. Please try again.";
        setChatError(msg);
        setPlanError(msg);
      } finally {
        setIsSending(false);
        setIsPlanningLayout(false);
      }
      return;
    }

    setIsSending(true);

    try {
      const data = await postJson<{ reply: string }>(
        "/api/ai/plan",
        {
          prompt: trimmed,
          history: nextHistory
            .filter((m) => m.id !== "welcome" && !m.builtCity)
            .slice(-6)
            .map((m) => ({ role: m.role, content: m.content })),
          cityContext: buildCityContextPayload(city, analytics),
        },
        60000
      );

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          content: data.reply,
        },
      ]);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : "Failed to get AI response.");
    } finally {
      setIsSending(false);
    }
  };

  useEffect(() => {
    if (pendingPrompt) {
      const p = pendingPrompt;
      onConsumePendingPrompt();
      void sendQuestion(p);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingPrompt]);

  const handleGenerateNewLayout = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!planPrompt.trim() || isPlanningLayout) return;
    if (!isPopulationValid) {
      setPlanError("Please enter more than 100 people (e.g., 250 for a small village or 40,000 for a city).");
      return;
    }
    setIsPlanningLayout(true);
    setPlanError(null);

    try {
      const built = await buildCityFromPrompt(planPrompt, planMode, Math.round(parsedPopulation));
      const builtStats = computeCityAnalytics(built);
      const popLabel = (built.targetPopulation ?? builtStats.population).toLocaleString();
      setMessages((prev) => [
        ...prev,
        {
          id: `a-gen-${Date.now()}`,
          role: "assistant",
          content: `Created **${built.name}** (${getSettlementLabel(built.targetPopulation ?? builtStats.population)} · ${built.zones.length} zones · target **${popLabel} people**) and saved it to **Saved Layouts**. You can inspect it right here in 3D or edit it on the 2D Map.`,
          builtCity: built,
          builtZoneCount: built.zones.length,
          builtPop: built.targetPopulation ?? builtStats.population,
        },
      ]);
    } catch (err) {
      setPlanError(
        err instanceof Error ? err.message : "Failed to generate new city layout."
      );
    } finally {
      setIsPlanningLayout(false);
    }
  };

  const handleGenerateOptimization = async () => {
    setIsOptimizing(true);
    setOptError(null);
    try {
      const data = await postJson<OptimizationResult>("/api/ai/optimize", {
        cityContext: buildCityContextPayload(city, analytics),
        focusArea,
      });
      onSaveOptimization({
        ...data,
        generatedAt: new Date().toISOString(),
      });
      setAppliedInfo({});
      setLastPlacedZoneId(null);
    } catch (err) {
      setOptError(
        err instanceof Error ? err.message : "Optimization generation failed."
      );
    } finally {
      setIsOptimizing(false);
    }
  };

  const handleApplySuggestion = (rec: OptimizationRecommendation) => {
    const slot = findBestOpenSlot(
      city.zones,
      city.gridCols,
      city.gridRows,
      rec.suggestedZoneType,
      rec.preferredW,
      rec.preferredH
    );

    const newZoneId = onAddZoneFromAI({
      name: rec.title.slice(0, 28),
      type: rec.suggestedZoneType,
      x: slot.x,
      y: slot.y,
      w: slot.w,
      h: slot.h,
      density:
        rec.suggestedDensity ??
        (rec.suggestedZoneType === "park" || rec.suggestedZoneType === "water"
          ? "low"
          : "medium"),
      notes: `${rec.rationale} (Expected: ${rec.expectedImpact})`,
    });

    setLastPlacedZoneId(newZoneId);
    setAppliedInfo((prev) => ({
      ...prev,
      [rec.title]: {
        zoneId: newZoneId,
        coord: formatGridCoord(slot.x, slot.y),
        w: slot.w,
        h: slot.h,
      },
    }));
  };

  const quickPrompts = [
    "How can we reduce peak traffic congestion and improve transit mode share?",
    "Audit our green space per capita and suggest where to add ecological buffers.",
    "What infrastructure upgrades are needed if our population grows by 30%?",
    "Identify zoning conflicts between industrial and residential areas.",
  ];

  const layoutTemplates = [
    {
      label: "Coastal Eco-City",
      focus: "Sustainable 15-Minute City",
      prompt:
        "Create a coastal smart city with a southern harbor waterfront, green park belt buffering clean industry on the east, high-density transit-oriented housing, university district, and two hospitals.",
    },
    {
      label: "Transit-First Metro",
      focus: "Traffic & Transit Excellence",
      prompt:
        "Plan a compact metro built around a cross-shaped rapid rail network connecting residential neighborhoods to a central commercial plaza, with generous parks and low congestion.",
    },
    {
      label: "Tech & University Hub",
      focus: "Innovation & Clean Industry",
      prompt:
        "Design a university and clean-tech innovation city anchored by two large education campuses, residential student/family districts, botanical parks, and a medical research hospital.",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-sky-400">Your Smart Planning Assistant</p>
          <h1 className="text-2xl font-bold text-white mt-0.5">
            AI City Planner
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Describe the city you imagine in plain words. AI builds it as a 2D map or an interactive 3D city model and saves it automatically.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onGoTo3D}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/70 px-3.5 py-2 text-xs font-medium text-slate-100 hover:border-sky-500/60 hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            <Box className="h-3.5 w-3.5 text-sky-400" />
            Open 3D View
          </button>
          <button
            type="button"
            onClick={onGoToLayouts}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/70 px-3.5 py-2 text-xs font-medium text-slate-100 hover:border-sky-500/60 hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            <FolderKanban className="h-3.5 w-3.5 text-sky-400" />
            Saved Layouts
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Left: Interactive Planning Chat */}
        <section className="xl:col-span-6 rounded-xl border border-slate-800/80 bg-[#0d182d] flex flex-col min-h-[620px] xl:h-[740px]">
          <div className="flex items-center justify-between gap-3 border-b border-slate-800/80 px-5 py-3.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <Bot className="h-4 w-4 text-sky-400 shrink-0" />
              <span className="text-sm font-semibold text-white whitespace-nowrap">
                Planning Consultation
              </span>
              <span className="text-xs text-slate-400 truncate">
                · {city.name} ({city.zones.length} zones)
              </span>
            </div>
            <button
              type="button"
              onClick={() =>
                setMessages([
                  {
                    id: "welcome-reset",
                    role: "assistant",
                    content: `Conversation cleared. Ready to analyze **${city.name}** (${analytics.population.toLocaleString()} residents).`,
                  },
                ])
              }
              className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-slate-200 shrink-0"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear
            </button>
          </div>

          {/* Quick Prompt Bar */}
          <div className="flex flex-wrap gap-2 border-b border-slate-800/70 bg-[#091222] px-4 py-2.5">
            {quickPrompts.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => void sendQuestion(q)}
                disabled={isSending}
                className="rounded-lg border border-slate-800 bg-slate-900/70 px-2.5 py-1 text-xs text-slate-300 hover:border-sky-500/50 hover:text-white transition-colors text-left"
              >
                {q}
              </button>
            ))}
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[90%] rounded-xl px-4 py-3 ${
                    msg.role === "user"
                      ? "bg-blue-600 text-white text-sm leading-relaxed"
                      : "border border-slate-800 bg-[#091222] text-slate-200"
                  }`}
                >
                  {msg.role === "user" ? (
                    <p>{msg.content}</p>
                  ) : (
                    <div className="space-y-2.5">
                      <div>{renderFormattedText(msg.content)}</div>
                      {msg.builtCity && (
                        <div className="rounded-lg border border-emerald-500/30 bg-[#0d182d] p-2.5 space-y-2">
                          <div className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-400">
                            <BookmarkCheck className="h-3.5 w-3.5 shrink-0" />
                            <span>
                              Saved · {msg.builtCity.name} ({msg.builtZoneCount ?? msg.builtCity.zones.length} zones)
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              onClick={() => onOpenLayoutIn3D(msg.builtCity!.id)}
                              className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-blue-500"
                            >
                              <Box className="h-3 w-3" />
                              Open 3D View
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenLayoutInMap(msg.builtCity!.id)}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 hover:border-sky-500"
                            >
                              <MapIcon className="h-3 w-3" />
                              Edit 2D Map
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))}

            {isSending && (
              <div className="flex justify-start">
                <div className="rounded-xl border border-slate-800 bg-[#091222] px-4 py-3 text-xs text-slate-400">
                  {isPlanningLayout
                    ? "Building your custom city layout and placing zones without overlaps…"
                    : `Reading ${city.name} metrics to answer your question…`}
                </div>
              </div>
            )}

            {chatError && (
              <div className="flex items-start justify-between gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-300">
                <div className="flex items-start gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{chatError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setChatError(null)}
                  className="text-rose-200 hover:text-white underline shrink-0"
                >
                  Dismiss
                </button>
              </div>
            )}

            <div ref={chatEndRef} />
          </div>

          {/* Input Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendQuestion(input);
            }}
            className="border-t border-slate-800/80 p-3.5 flex flex-wrap sm:flex-nowrap items-center gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask a question OR describe a city to build (e.g. 'Make a 3D green city with a river')…"
              className="flex-1 min-w-[180px] rounded-lg border border-slate-700/80 bg-slate-950/70 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
            />
            <button
              type="button"
              disabled={isSending || isPlanningLayout || !input.trim()}
              onClick={() => void sendQuestion(input, true)}
              title="Turn your prompt directly into a real 3D/2D city layout"
              className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/50 bg-sky-500/10 px-3 py-2.5 text-xs font-medium text-sky-300 hover:bg-sky-500/20 disabled:opacity-40 disabled:pointer-events-none whitespace-nowrap shrink-0"
            >
              <Box className="h-3.5 w-3.5" />
              Build 3D
            </button>
            <button
              type="submit"
              disabled={isSending || isPlanningLayout || !input.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-500 disabled:opacity-40 disabled:pointer-events-none whitespace-nowrap shrink-0"
            >
              <Send className="h-4 w-4" />
              Send
            </button>
          </form>
        </section>

        {/* Right: Plan New Full Layout OR Optimize Current City */}
        <section className="xl:col-span-6 rounded-xl border border-slate-800/80 bg-[#0d182d] p-5 flex flex-col gap-4">
          {/* Segmented Mode Switch */}
          <div className="grid grid-cols-2 gap-1 rounded-lg border border-slate-800 bg-[#091222] p-1">
            <button
              type="button"
              onClick={() => setRightTab("new-layout")}
              className={`rounded-md px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                rightTab === "new-layout"
                  ? "bg-blue-600 text-white"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              Plan New Full Layout
            </button>
            <button
              type="button"
              onClick={() => setRightTab("optimize")}
              className={`rounded-md px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                rightTab === "optimize"
                  ? "bg-blue-600 text-white"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              Optimize Current City
            </button>
          </div>

          {rightTab === "new-layout" ? (
            <div className="flex flex-col gap-4 flex-1">
              <div>
                <h2 className="text-base font-semibold text-white">
                  Build a New City Layout (2D or 3D)
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Pick a format, describe what you want, and AI creates a complete city with homes, parks, roads, schools, and hospitals—then saves it automatically.
                </p>
              </div>

              {/* Format Switcher: 3D City Layout vs 2D Blueprint */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPlanMode("3d")}
                  className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-left transition-colors ${
                    planMode === "3d"
                      ? "border-sky-500 bg-sky-500/15 text-white"
                      : "border-slate-800 bg-[#091222] text-slate-400 hover:border-slate-700 hover:text-slate-200"
                  }`}
                >
                  <Box className="h-4 w-4 text-sky-400 shrink-0" />
                  <div>
                    <div className="text-xs font-semibold">3D City Layout</div>
                    <div className="text-[10px] text-slate-400">Interactive buildings & rotate</div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setPlanMode("2d")}
                  className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-left transition-colors ${
                    planMode === "2d"
                      ? "border-sky-500 bg-sky-500/15 text-white"
                      : "border-slate-800 bg-[#091222] text-slate-400 hover:border-slate-700 hover:text-slate-200"
                  }`}
                >
                  <MapIcon className="h-4 w-4 text-sky-400 shrink-0" />
                  <div>
                    <div className="text-xs font-semibold">2D Blueprint</div>
                    <div className="text-[10px] text-slate-400">Flat editable top-down map</div>
                  </div>
                </button>
              </div>

              {/* Preset Brief Buttons */}
              <div className="flex flex-wrap gap-1.5">
                {layoutTemplates.map((tpl) => (
                  <button
                    key={tpl.label}
                    type="button"
                    onClick={() => {
                      setPlanFocus(tpl.focus);
                      setPlanPrompt(tpl.prompt);
                    }}
                    className="rounded-md border border-slate-800 bg-[#091222] px-2.5 py-1 text-xs text-slate-300 hover:border-sky-500/60 hover:text-white transition-colors"
                  >
                    {tpl.label}
                  </button>
                ))}
              </div>

              <form onSubmit={handleGenerateNewLayout} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      City Name (optional)
                    </label>
                    <input
                      type="text"
                      value={planName}
                      onChange={(e) => setPlanName(e.target.value)}
                      placeholder="e.g. Solaris Harbor"
                      className="w-full rounded-lg border border-slate-700/80 bg-slate-950/70 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Main Goal
                    </label>
                    <select
                      value={planFocus}
                      onChange={(e) => setPlanFocus(e.target.value)}
                      className="w-full rounded-lg border border-slate-700/80 bg-slate-950/70 px-3 py-2 text-xs text-white focus:border-sky-500 focus:outline-none"
                    >
                      <option value="Sustainable 15-Minute City">Sustainable 15-Minute City</option>
                      <option value="Traffic & Transit Excellence">Traffic & Transit Excellence</option>
                      <option value="Innovation & Clean Industry">Innovation & Clean Industry</option>
                      <option value="High-Density Affordable Growth">High-Density Affordable Growth</option>
                      <option value="Waterfront Resilience & Parks">Waterfront Resilience & Parks</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <label
                      htmlFor="population-exact-input"
                      className="font-medium text-slate-300"
                    >
                      Exact people living in this village or city
                    </label>
                    <span
                      className={`font-mono tabular-nums ${
                        isPopulationValid ? "text-sky-400" : "text-rose-400"
                      }`}
                    >
                      {getSettlementLabel(parsedPopulation)}
                      {isPopulationValid
                        ? ` · ${Math.round(parsedPopulation).toLocaleString()} people`
                        : ""}
                    </span>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                    <input
                      id="population-exact-input"
                      type="number"
                      min={101}
                      step={1}
                      inputMode="numeric"
                      value={populationInput}
                      onChange={(e) => {
                        setPopulationInput(e.target.value);
                        if (planError && planError.includes("100")) setPlanError(null);
                      }}
                      placeholder="Enter more than 100 (e.g. 500 or 40000)"
                      className={`flex-1 rounded-lg border bg-slate-950/70 px-3 py-2 text-sm font-mono tabular-nums text-white placeholder:text-slate-500 focus:outline-none ${
                        isPopulationValid
                          ? "border-slate-700/80 focus:border-sky-500"
                          : "border-rose-500/70 focus:border-rose-400"
                      }`}
                    />
                    <div className="flex flex-wrap items-center gap-1">
                      {[
                        { label: "350 Village", value: 350 },
                        { label: "5,000 Town", value: 5000 },
                        { label: "40,000 City", value: 40000 },
                        { label: "120,000 Metro", value: 120000 },
                      ].map((preset) => (
                        <button
                          key={preset.value}
                          type="button"
                          onClick={() => {
                            setPopulationInput(String(preset.value));
                            if (planError && planError.includes("100")) setPlanError(null);
                          }}
                          className={`rounded-md border px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                            Math.round(parsedPopulation) === preset.value
                              ? "border-sky-500 bg-sky-500/15 text-sky-300"
                              : "border-slate-800 bg-[#091222] text-slate-400 hover:border-slate-700 hover:text-slate-200"
                          }`}
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {!isPopulationValid && (
                    <p className="text-[11px] text-rose-400">
                      Please enter a number greater than 100 (for example, 150 for a small village or 25,000 for a city).
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1">
                    Describe what you want in your city
                  </label>
                  <textarea
                    rows={3}
                    value={planPrompt}
                    onChange={(e) => setPlanPrompt(e.target.value)}
                    placeholder="Example: Big central park, fast train line, clean offices, waterfront, two schools, and two hospitals…"
                    className="w-full rounded-lg border border-slate-700/80 bg-slate-950/70 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isPlanningLayout || !planPrompt.trim() || !isPopulationValid}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-500 disabled:opacity-50 transition-colors"
                >
                  <Sparkles className="h-4 w-4" />
                  {isPlanningLayout
                    ? planMode === "3d"
                      ? "Building Your 3D City Layout…"
                      : "Building Your 2D Blueprint…"
                    : planMode === "3d"
                    ? "Generate 3D City Layout"
                    : "Generate 2D City Layout"}
                </button>
              </form>

              {planError && (
                <div className="flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{planError}</span>
                </div>
              )}

              {/* Live Visual Preview of Generated New Layout (3D OR 2D!) */}
              {latestPlannedCity && latestPlannedAnalytics ? (
                <div className="rounded-xl border border-emerald-500/30 bg-[#091222] p-4 space-y-3 mt-1">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-400">
                        <BookmarkCheck className="h-3.5 w-3.5 shrink-0" />
                        <span>
                          Created & saved to Saved Layouts
                        </span>
                      </div>
                      <h3 className="text-base font-semibold text-white mt-0.5 truncate">
                        {latestPlannedCity.name}
                      </h3>
                      <p className="text-xs text-slate-400 truncate">
                        {latestPlannedCity.layoutMode === "3d" ? "3D City Model" : "2D Blueprint"} · {latestPlannedCity.zones.length} zones ·{" "}
                        {latestPlannedAnalytics.developedHectares} ha used
                      </p>
                    </div>

                    {/* Switch preview clearly between 3D and 2D */}
                    <div className="flex items-center rounded-lg border border-slate-800 bg-[#0d182d] p-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setPreviewMode("3d")}
                        className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                          previewMode === "3d"
                            ? "bg-blue-600 text-white"
                            : "text-slate-400 hover:text-white"
                        }`}
                      >
                        <Box className="h-3 w-3" />
                        3D Model
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewMode("2d")}
                        className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                          previewMode === "2d"
                            ? "bg-blue-600 text-white"
                            : "text-slate-400 hover:text-white"
                        }`}
                      >
                        <MapIcon className="h-3 w-3" />
                        2D Map
                      </button>
                    </div>
                  </div>

                  {previewMode === "3d" ? (
                    <City3DViewer
                      city={latestPlannedCity}
                      analytics={latestPlannedAnalytics}
                      compact
                      heightClass="h-[340px]"
                      onEditIn2D={() => onOpenLayoutInMap(latestPlannedCity.id)}
                    />
                  ) : (
                    <CityMiniMap city={latestPlannedCity} />
                  )}

                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <div className="rounded-lg border border-slate-800 bg-[#0d182d] px-2.5 py-2">
                      <div className="text-slate-400">
                        {latestPlannedCity.targetPopulation ? "Target People" : "People"}
                      </div>
                      <div className="font-mono font-semibold text-white tabular-nums mt-0.5">
                        {(
                          latestPlannedCity.targetPopulation ??
                          latestPlannedAnalytics.population
                        ).toLocaleString()}
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-800 bg-[#0d182d] px-2.5 py-2">
                      <div className="text-slate-400">Green / Person</div>
                      <div className="font-mono font-semibold text-emerald-400 tabular-nums mt-0.5">
                        {latestPlannedAnalytics.greenSpace.greenSqmPerCapita} m²
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-800 bg-[#0d182d] px-2.5 py-2">
                      <div className="text-slate-400">Traffic</div>
                      <div className="font-mono font-semibold text-sky-300 tabular-nums mt-0.5">
                        {latestPlannedAnalytics.traffic.congestionIndex}%
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onOpenLayoutIn3D(latestPlannedCity.id)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-medium text-white hover:bg-blue-500 whitespace-nowrap"
                    >
                      <Box className="h-3.5 w-3.5" />
                      Open Full 3D View
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenLayoutInMap(latestPlannedCity.id)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 hover:border-sky-500 whitespace-nowrap"
                    >
                      <MapIcon className="h-3.5 w-3.5" />
                      Edit in 2D Map
                    </button>
                    <button
                      type="button"
                      onClick={onGoToLayouts}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 hover:border-sky-500 whitespace-nowrap"
                    >
                      <FolderKanban className="h-3.5 w-3.5" />
                      Saved
                    </button>
                  </div>
                </div>
              ) : (
                !isPlanningLayout && (
                  <div className="flex-1 flex flex-col items-center justify-center text-center rounded-lg border border-dashed border-slate-800 p-6 min-h-[160px]">
                    <Box className="h-7 w-7 text-slate-600 mb-2" />
                    <div className="text-sm font-medium text-slate-300">
                      Your new 3D city or 2D map will appear right here
                    </div>
                    <p className="text-xs text-slate-500 mt-1 max-w-sm">
                      You can spin the 3D model, switch to the 2D map to move blocks, and find every layout again inside Saved Layouts.
                    </p>
                  </div>
                )
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-4 flex-1">
              <div>
                <h2 className="text-base font-semibold text-white">
                  Optimize {city.name}
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Generate targeted additions to fix shortages in the active map. Proposals stay saved until you switch cities or regenerate.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5">
                <select
                  value={focusArea}
                  onChange={(e) => setFocusArea(e.target.value)}
                  className="flex-1 rounded-lg border border-slate-700/80 bg-slate-950/70 px-3 py-2 text-xs text-white focus:border-sky-500 focus:outline-none"
                >
                  <option value="Balanced Urban Performance">Focus: Balanced Performance</option>
                  <option value="Traffic & Transit Congestion Relief">Focus: Traffic & Transit</option>
                  <option value="Green Space & Climate Resilience">Focus: Green & Sustainability</option>
                  <option value="Healthcare, Education & Utility Capacity">Focus: Civic Infrastructure</option>
                </select>
                <button
                  type="button"
                  onClick={handleGenerateOptimization}
                  disabled={isOptimizing}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-sky-600 px-4 py-2 text-xs font-medium text-white hover:bg-sky-500 disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {isOptimizing ? "Analyzing Map…" : "Generate Proposals"}
                </button>
              </div>

              {optError && (
                <div className="flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-300">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{optError}</span>
                </div>
              )}

              {/* Live Active Map Preview showing added zones immediately */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400">Live Blueprint Preview · {city.zones.length} zones</span>
                  <button
                    type="button"
                    onClick={onGoToMap}
                    className="text-sky-400 hover:text-sky-300 font-medium"
                  >
                    Open Full Map Editor
                  </button>
                </div>
                <CityMiniMap city={city} highlightZoneId={lastPlacedZoneId} />
              </div>

              {!savedOptimization && !isOptimizing && (
                <div className="flex-1 flex flex-col items-center justify-center text-center rounded-lg border border-dashed border-slate-800 p-6">
                  <Compass className="h-7 w-7 text-slate-600 mb-2" />
                  <div className="text-sm font-medium text-slate-300">
                    No proposals generated yet
                  </div>
                  <p className="text-xs text-slate-500 mt-1 max-w-xs">
                    Click "Generate Proposals" to analyze {city.name} and add recommended zones directly onto the live map above.
                  </p>
                </div>
              )}

              {isOptimizing && (
                <div className="space-y-3">
                  {[1, 2, 3].map((i) => (
                    <div
                      key={i}
                      className="h-24 rounded-lg border border-slate-800 bg-slate-900/50 animate-pulse"
                    />
                  ))}
                </div>
              )}

              {savedOptimization && !isOptimizing && (
                <div className="space-y-3 overflow-y-auto max-h-[340px] pr-1">
                  <div className="rounded-lg border border-sky-500/20 bg-sky-500/5 p-3 text-xs text-slate-200 leading-relaxed">
                    {savedOptimization.summary}
                  </div>

                  {savedOptimization.recommendations.map((rec) => {
                    const zoneMeta = ZONE_TYPE_META[rec.suggestedZoneType];
                    const info = appliedInfo[rec.title];
                    return (
                      <div
                        key={rec.title}
                        className="rounded-lg border border-slate-800 bg-[#091222] p-3.5 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-xs text-slate-400">
                              {rec.category} · Priority: {rec.priority}
                            </div>
                            <h3 className="text-sm font-semibold text-white mt-0.5">
                              {rec.title}
                            </h3>
                          </div>
                          <span
                            className="h-3 w-3 rounded-sm shrink-0 mt-1"
                            style={{ backgroundColor: zoneMeta.color }}
                            title={zoneMeta.label}
                          />
                        </div>

                        <p className="text-xs text-slate-300 leading-relaxed">
                          {rec.rationale}
                        </p>
                        <div className="text-xs text-emerald-400">
                          Expected impact: {rec.expectedImpact}
                        </div>

                        <div className="pt-1 flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] text-slate-400">
                            Zone type: {zoneMeta.shortLabel}
                            {info ? ` · Placed at ${info.coord} (${info.w}×${info.h})` : ""}
                          </span>
                          {info ? (
                            <button
                              type="button"
                              onClick={onGoToMap}
                              className="text-xs font-medium text-sky-400 hover:text-sky-300"
                            >
                              Added · View in Map Editor
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleApplySuggestion(rec)}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs font-medium text-slate-100 hover:border-sky-500 hover:text-sky-300 transition-colors"
                            >
                              <PlusCircle className="h-3.5 w-3.5" />
                              Add to Map
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
