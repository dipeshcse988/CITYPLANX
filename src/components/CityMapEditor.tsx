import React, { useCallback, useMemo, useRef, useState } from "react";
import {
  BookmarkPlus,
  Box,
  Copy,
  Eye,
  Grid,
  Layers,
  List,
  MousePointer,
  Plus,
  Redo2,
  RotateCcw,
  Trash2,
  Undo2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { ZONE_TYPE_META, ZONE_TYPES_ORDER } from "../data/sampleCities";
import { findBestOpenSlot, formatGridCoord } from "../utils/cityPlacement";
import type {
  CityAnalytics,
  CityProject,
  CityZone,
  DensityLevel,
  ZoneType,
} from "../types/city";

export type MapOverlayMode = "zoning" | "density" | "mobility" | "coverage";

interface CityMapEditorProps {
  city: CityProject;
  analytics: CityAnalytics;
  selectedZoneId: string | null;
  onSelectZone: (id: string | null) => void;
  onAddZone: (zone: Omit<CityZone, "id">) => void;
  onUpdateZone: (id: string, patch: Partial<CityZone>) => void;
  onDeleteZone: (id: string) => void;
  onDuplicateZone: (id: string) => void;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onResetCity: () => void;
  onSaveAsNewLayout?: () => void;
  onOpen3DView?: () => void;
  compactPreview?: boolean;
  onOpenFullEditor?: () => void;
}

const CELL_PX = 40;

type DragAction =
  | {
      kind: "move";
      zoneId: string;
      startGridX: number;
      startGridY: number;
      origX: number;
      origY: number;
      curX: number;
      curY: number;
    }
  | {
      kind: "resize";
      zoneId: string;
      origX: number;
      origY: number;
      origW: number;
      origH: number;
      curW: number;
      curH: number;
    }
  | {
      kind: "draw";
      zoneType: ZoneType;
      startX: number;
      startY: number;
      curX: number;
      curY: number;
    };

export const CityMapEditor: React.FC<CityMapEditorProps> = ({
  city,
  analytics,
  selectedZoneId,
  onSelectZone,
  onAddZone,
  onUpdateZone,
  onDeleteZone,
  onDuplicateZone,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
  onResetCity,
  onSaveAsNewLayout,
  onOpen3DView,
  compactPreview = false,
  onOpenFullEditor,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [activeTool, setActiveTool] = useState<"select" | ZoneType>("select");
  const [overlay, setOverlay] = useState<MapOverlayMode>("zoning");
  const [zoom, setZoom] = useState<number>(1);
  const [dragAction, setDragAction] = useState<DragAction | null>(null);
  const [hoverCell, setHoverCell] = useState<{ x: number; y: number } | null>(null);
  const [sidebarTab, setSidebarTab] = useState<"build" | "zones">("build");

  const widthPx = city.gridCols * CELL_PX;
  const heightPx = city.gridRows * CELL_PX;

  const selectedZone = useMemo(
    () => city.zones.find((z) => z.id === selectedZoneId) ?? null,
    [city.zones, selectedZoneId]
  );

  const clientToGrid = useCallback(
    (clientX: number, clientY: number): { x: number; y: number } => {
      const svg = svgRef.current;
      if (!svg) return { x: 0, y: 0 };
      const rect = svg.getBoundingClientRect();
      const relX = ((clientX - rect.left) / rect.width) * city.gridCols;
      const relY = ((clientY - rect.top) / rect.height) * city.gridRows;
      return {
        x: Math.max(0, Math.min(city.gridCols - 1, Math.floor(relX))),
        y: Math.max(0, Math.min(city.gridRows - 1, Math.floor(relY))),
      };
    },
    [city.gridCols, city.gridRows]
  );

  const handleQuickAdd = (type: ZoneType) => {
    const meta = ZONE_TYPE_META[type];
    const slot = findBestOpenSlot(city.zones, city.gridCols, city.gridRows, type);
    const countOfType = city.zones.filter((z) => z.type === type).length + 1;
    onAddZone({
      name: `${meta.shortLabel} Sector ${countOfType}`,
      type,
      x: slot.x,
      y: slot.y,
      w: slot.w,
      h: slot.h,
      density: type === "park" || type === "water" ? "low" : "medium",
      notes: meta.description,
    });
  };

  const handlePointerDownSvg = (e: React.PointerEvent<SVGSVGElement>) => {
    if (compactPreview) return;
    const gridPos = clientToGrid(e.clientX, e.clientY);

    if (activeTool !== "select") {
      e.currentTarget.setPointerCapture(e.pointerId);
      setDragAction({
        kind: "draw",
        zoneType: activeTool,
        startX: gridPos.x,
        startY: gridPos.y,
        curX: gridPos.x,
        curY: gridPos.y,
      });
      return;
    }

    // Clicked empty background
    onSelectZone(null);
  };

  const handleZonePointerDown = (
    e: React.PointerEvent<SVGGElement>,
    zone: CityZone
  ) => {
    if (compactPreview) {
      e.stopPropagation();
      onSelectZone(zone.id);
      return;
    }
    if (activeTool !== "select") return;
    e.stopPropagation();

    onSelectZone(zone.id);
    const gridPos = clientToGrid(e.clientX, e.clientY);
    svgRef.current?.setPointerCapture(e.pointerId);
    setDragAction({
      kind: "move",
      zoneId: zone.id,
      startGridX: gridPos.x,
      startGridY: gridPos.y,
      origX: zone.x,
      origY: zone.y,
      curX: zone.x,
      curY: zone.y,
    });
  };

  const handleResizePointerDown = (
    e: React.PointerEvent<SVGRectElement>,
    zone: CityZone
  ) => {
    e.stopPropagation();
    if (compactPreview) return;
    svgRef.current?.setPointerCapture(e.pointerId);
    setDragAction({
      kind: "resize",
      zoneId: zone.id,
      origX: zone.x,
      origY: zone.y,
      origW: zone.w,
      origH: zone.h,
      curW: zone.w,
      curH: zone.h,
    });
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const gridPos = clientToGrid(e.clientX, e.clientY);
    setHoverCell(gridPos);

    if (!dragAction) return;

    if (dragAction.kind === "move") {
      const dx = gridPos.x - dragAction.startGridX;
      const dy = gridPos.y - dragAction.startGridY;
      const targetZone = city.zones.find((z) => z.id === dragAction.zoneId);
      if (!targetZone) return;
      const nextX = Math.max(0, Math.min(city.gridCols - targetZone.w, dragAction.origX + dx));
      const nextY = Math.max(0, Math.min(city.gridRows - targetZone.h, dragAction.origY + dy));
      setDragAction({ ...dragAction, curX: nextX, curY: nextY });
    } else if (dragAction.kind === "resize") {
      const nextW = Math.max(
        1,
        Math.min(city.gridCols - dragAction.origX, gridPos.x - dragAction.origX + 1)
      );
      const nextH = Math.max(
        1,
        Math.min(city.gridRows - dragAction.origY, gridPos.y - dragAction.origY + 1)
      );
      setDragAction({ ...dragAction, curW: nextW, curH: nextH });
    } else if (dragAction.kind === "draw") {
      setDragAction({ ...dragAction, curX: gridPos.x, curY: gridPos.y });
    }
  };

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragAction) return;
    if (svgRef.current?.hasPointerCapture(e.pointerId)) {
      svgRef.current.releasePointerCapture(e.pointerId);
    }

    if (dragAction.kind === "move") {
      if (dragAction.curX !== dragAction.origX || dragAction.curY !== dragAction.origY) {
        onUpdateZone(dragAction.zoneId, { x: dragAction.curX, y: dragAction.curY });
      }
    } else if (dragAction.kind === "resize") {
      if (dragAction.curW !== dragAction.origW || dragAction.curH !== dragAction.origH) {
        onUpdateZone(dragAction.zoneId, { w: dragAction.curW, h: dragAction.curH });
      }
    } else if (dragAction.kind === "draw") {
      const x = Math.min(dragAction.startX, dragAction.curX);
      const y = Math.min(dragAction.startY, dragAction.curY);
      const w = Math.max(1, Math.abs(dragAction.curX - dragAction.startX) + 1);
      const h = Math.max(1, Math.abs(dragAction.curY - dragAction.startY) + 1);
      const meta = ZONE_TYPE_META[dragAction.zoneType];
      const countOfType = city.zones.filter((z) => z.type === dragAction.zoneType).length + 1;

      onAddZone({
        name: `${meta.shortLabel} Zone ${countOfType}`,
        type: dragAction.zoneType,
        x,
        y,
        w,
        h,
        density:
          dragAction.zoneType === "park" || dragAction.zoneType === "water" ? "low" : "medium",
        notes: meta.description,
      });
      setActiveTool("select");
    }

    setDragAction(null);
  };

  const renderedZones = useMemo(() => {
    // Draw water & transport first, then parks, then buildings so overlaps stay legible
    const orderRank: Record<ZoneType, number> = {
      water: 0,
      transport: 1,
      park: 2,
      industrial: 3,
      commercial: 4,
      residential: 5,
      education: 6,
      hospital: 7,
    };
    return [...city.zones].sort((a, b) => orderRank[a.type] - orderRank[b.type]);
  }, [city.zones]);

  const drawPreviewRect = useMemo(() => {
    if (!dragAction || dragAction.kind !== "draw") return null;
    return {
      x: Math.min(dragAction.startX, dragAction.curX),
      y: Math.min(dragAction.startY, dragAction.curY),
      w: Math.abs(dragAction.curX - dragAction.startX) + 1,
      h: Math.abs(dragAction.curY - dragAction.startY) + 1,
      type: dragAction.zoneType,
    };
  }, [dragAction]);

  const selectedZoneStats = useMemo(() => {
    if (!selectedZone) return null;
    const ha = selectedZone.w * selectedZone.h;
    const mult =
      selectedZone.density === "low" ? 0.65 : selectedZone.density === "high" ? 1.55 : 1.0;
    let primaryMetricLabel = "Footprint";
    let primaryMetricVal = `${ha} ha (${(ha * 0.01).toFixed(2)} km²)`;
    if (selectedZone.type === "residential") {
      const pop =
        ha *
        (selectedZone.density === "low" ? 140 : selectedZone.density === "high" ? 620 : 320);
      primaryMetricLabel = "Estimated Residents";
      primaryMetricVal = `${pop.toLocaleString()} people`;
    } else if (selectedZone.type === "commercial") {
      const jobs =
        ha *
        (selectedZone.density === "low" ? 160 : selectedZone.density === "high" ? 720 : 360);
      primaryMetricLabel = "Commercial Jobs";
      primaryMetricVal = `${jobs.toLocaleString()} jobs`;
    } else if (selectedZone.type === "industrial") {
      const jobs =
        ha *
        (selectedZone.density === "low" ? 80 : selectedZone.density === "high" ? 290 : 160);
      primaryMetricLabel = "Industrial Output";
      primaryMetricVal = `${jobs.toLocaleString()} jobs`;
    } else if (selectedZone.type === "hospital") {
      primaryMetricLabel = "Medical Capacity";
      primaryMetricVal = `${Math.round(ha * 180 * mult)} beds`;
    } else if (selectedZone.type === "education") {
      primaryMetricLabel = "Student Capacity";
      primaryMetricVal = `${Math.round(ha * 950 * mult).toLocaleString()} seats`;
    }
    return { ha, primaryMetricLabel, primaryMetricVal };
  }, [selectedZone]);

  return (
    <div className="flex flex-col gap-4">
      {/* Top Map Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800/80 bg-[#0d182d] px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          {!compactPreview ? (
            <>
              <button
                type="button"
                onClick={() => setActiveTool("select")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  activeTool === "select"
                    ? "bg-blue-600 text-white"
                    : "border border-slate-700/80 bg-slate-900/60 text-slate-300 hover:border-slate-600 hover:text-white"
                }`}
              >
                <MousePointer className="h-3.5 w-3.5" />
                Select / Move
              </button>

              <div className="h-5 w-px bg-slate-800 mx-1 hidden sm:block" />

              <div className="flex flex-wrap items-center gap-1.5">
                {ZONE_TYPES_ORDER.map((zType) => {
                  const meta = ZONE_TYPE_META[zType];
                  const isActive = activeTool === zType;
                  return (
                    <button
                      key={zType}
                      type="button"
                      onClick={() => setActiveTool(isActive ? "select" : zType)}
                      title={`Draw ${meta.label} on map`}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        isActive
                          ? "bg-slate-100 text-slate-950"
                          : "border border-slate-800 bg-slate-900/50 text-slate-300 hover:border-slate-600 hover:text-white"
                      }`}
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: meta.color }}
                      />
                      {meta.shortLabel}
                    </button>
                  );
                })}
              </div>
            </>
          ) : (
            <div className="flex items-center gap-2 text-sm font-medium text-slate-200">
              <Grid className="h-4 w-4 text-sky-400" />
              <span>Interactive Urban Blueprint</span>
              <span className="text-slate-500">·</span>
              <span className="text-xs font-normal text-slate-400 tabular-nums">
                {city.zones.length} Zones · {analytics.developedHectares}/{analytics.totalGridHectares} ha developed
              </span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          {/* Layer Overlays */}
          <div className="flex items-center rounded-lg border border-slate-800 bg-slate-950/70 p-0.5">
            {(
              [
                { id: "zoning", label: "Zoning" },
                { id: "density", label: "Density" },
                { id: "mobility", label: "Traffic" },
                { id: "coverage", label: "Coverage" },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setOverlay(item.id)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  overlay === item.id
                    ? "bg-sky-500/20 text-sky-300"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {!compactPreview && (
            <>
              <div className="flex items-center gap-1 border-l border-slate-800 pl-2">
                <button
                  type="button"
                  onClick={onUndo}
                  disabled={!canUndo}
                  title="Undo"
                  className="rounded-lg border border-slate-800 bg-slate-900/60 p-1.5 text-slate-300 hover:border-slate-600 hover:text-white disabled:opacity-35 disabled:pointer-events-none"
                >
                  <Undo2 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={onRedo}
                  disabled={!canRedo}
                  title="Redo"
                  className="rounded-lg border border-slate-800 bg-slate-900/60 p-1.5 text-slate-300 hover:border-slate-600 hover:text-white disabled:opacity-35 disabled:pointer-events-none"
                >
                  <Redo2 className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="hidden sm:flex items-center gap-1 border-l border-slate-800 pl-2">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.75, Number((z - 0.15).toFixed(2))))}
                  title="Zoom out"
                  className="rounded-lg border border-slate-800 bg-slate-900/60 p-1.5 text-slate-300 hover:border-slate-600 hover:text-white"
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoom(1)}
                  className="rounded-lg px-2 py-1 text-xs font-mono tabular-nums text-slate-300 hover:bg-slate-800"
                >
                  {Math.round(zoom * 100)}%
                </button>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(1.6, Number((z + 0.15).toFixed(2))))}
                  title="Zoom in"
                  className="rounded-lg border border-slate-800 bg-slate-900/60 p-1.5 text-slate-300 hover:border-slate-600 hover:text-white"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </button>
              </div>

              <button
                type="button"
                onClick={onResetCity}
                title="Reset city layout to original blueprint"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/60 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:border-slate-600 hover:text-white whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </button>

              {onOpen3DView && (
                <button
                  type="button"
                  onClick={onOpen3DView}
                  title="Open this layout in interactive 3D View"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/10 px-2.5 py-1.5 text-xs font-medium text-sky-300 hover:bg-sky-500/20 hover:text-white transition-colors whitespace-nowrap shrink-0"
                >
                  <Box className="h-3.5 w-3.5" />
                  View 3D
                </button>
              )}

              {onSaveAsNewLayout && (
                <button
                  type="button"
                  onClick={onSaveAsNewLayout}
                  title="Save a copy to Saved Layouts dashboard"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0"
                >
                  <BookmarkPlus className="h-3.5 w-3.5" />
                  Save Layout
                </button>
              )}
            </>
          )}

          {compactPreview && onOpenFullEditor && (
            <button
              type="button"
              onClick={onOpenFullEditor}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-500 transition-colors whitespace-nowrap shrink-0"
            >
              <Layers className="h-3.5 w-3.5" />
              Open Map Editor
            </button>
          )}
        </div>
      </div>

      {/* Main Map + Inspector Grid */}
      <div className={`grid gap-4 ${compactPreview ? "grid-cols-1" : "grid-cols-1 xl:grid-cols-12"}`}>
        {/* Map Viewport */}
        <div
          className={`${
            compactPreview ? "col-span-1" : "xl:col-span-8"
          } flex flex-col rounded-xl border border-slate-800/80 bg-[#081224] overflow-hidden`}
        >
          {!compactPreview && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 bg-[#0b162b] px-4 py-2 text-xs text-slate-400">
              <span>
                {activeTool === "select"
                  ? "Click a zone to inspect · Drag to move · Drag bottom-right corner to resize"
                  : `Drawing mode: Click and drag on the grid to place a new ${ZONE_TYPE_META[activeTool].shortLabel} zone`}
              </span>
              <div className="flex items-center gap-3 font-mono tabular-nums text-slate-300">
                <span>
                  Grid: {hoverCell ? `${String.fromCharCode(65 + hoverCell.x)}${hoverCell.y + 1}` : "—"}
                </span>
                <span>1 cell = 1 ha (100m × 100m)</span>
              </div>
            </div>
          )}

          <div className="relative overflow-auto p-3 sm:p-4 flex items-center justify-center bg-[radial-gradient(circle_at_top,_rgba(30,58,138,0.16),_transparent_70%)]">
            <div
              style={{
                width: `${100 * zoom}%`,
                maxWidth: `${widthPx * zoom}px`,
                minWidth: compactPreview ? "100%" : "640px",
              }}
            >
              <svg
                ref={svgRef}
                viewBox={`0 0 ${widthPx} ${heightPx}`}
                className={`w-full h-auto select-none rounded-lg border border-slate-800 bg-[#060f1f] ${
                  activeTool !== "select" && !compactPreview ? "cursor-crosshair" : "cursor-default"
                }`}
                onPointerDown={handlePointerDownSvg}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerLeave={() => setHoverCell(null)}
              >
                <defs>
                  {/* Subtle engineering grid */}
                  <pattern
                    id="grid-cell-pattern"
                    width={CELL_PX}
                    height={CELL_PX}
                    patternUnits="userSpaceOnUse"
                  >
                    <path
                      d={`M ${CELL_PX} 0 L 0 0 0 ${CELL_PX}`}
                      fill="none"
                      stroke="rgba(56, 189, 248, 0.08)"
                      strokeWidth="1"
                    />
                  </pattern>
                  {/* Diagonal hatching for industrial */}
                  <pattern
                    id="industrial-hatch"
                    width="10"
                    height="10"
                    patternTransform="rotate(45 0 0)"
                    patternUnits="userSpaceOnUse"
                  >
                    <line
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="10"
                      stroke="rgba(251, 191, 36, 0.18)"
                      strokeWidth="3"
                    />
                  </pattern>
                  {/* Water wave lines */}
                  <pattern
                    id="water-ripple"
                    width="24"
                    height="12"
                    patternUnits="userSpaceOnUse"
                  >
                    <path
                      d="M 0 6 Q 6 2 12 6 T 24 6"
                      fill="none"
                      stroke="rgba(103, 232, 249, 0.22)"
                      strokeWidth="1.2"
                    />
                  </pattern>
                </defs>

                {/* Base Grid Background */}
                <rect width={widthPx} height={heightPx} fill="url(#grid-cell-pattern)" />

                {/* Hover coordinate highlight */}
                {!compactPreview && hoverCell && (
                  <rect
                    x={hoverCell.x * CELL_PX}
                    y={hoverCell.y * CELL_PX}
                    width={CELL_PX}
                    height={CELL_PX}
                    fill="rgba(56, 189, 248, 0.09)"
                    pointerEvents="none"
                  />
                )}

                {/* Coverage Radius Overlay (below labels, above grid) */}
                {overlay === "coverage" &&
                  city.zones.map((z) => {
                    if (z.type !== "park" && z.type !== "hospital") return null;
                    const cx = (z.x + z.w / 2) * CELL_PX;
                    const cy = (z.y + z.h / 2) * CELL_PX;
                    const radius =
                      z.type === "park" ? CELL_PX * 3.4 : CELL_PX * 7.5;
                    return (
                      <circle
                        key={`cov-${z.id}`}
                        cx={cx}
                        cy={cy}
                        r={radius}
                        fill={
                          z.type === "park"
                            ? "rgba(16, 185, 129, 0.08)"
                            : "rgba(244, 63, 94, 0.07)"
                        }
                        stroke={
                          z.type === "park"
                            ? "rgba(52, 211, 153, 0.45)"
                            : "rgba(251, 113, 133, 0.4)"
                        }
                        strokeDasharray="6 4"
                        strokeWidth="1.25"
                        pointerEvents="none"
                      />
                    );
                  })}

                {/* Rendered Urban Zones */}
                {renderedZones.map((zone) => {
                  const isMoving =
                    dragAction?.kind === "move" && dragAction.zoneId === zone.id;
                  const isResizing =
                    dragAction?.kind === "resize" && dragAction.zoneId === zone.id;

                  const gx = isMoving ? dragAction.curX : zone.x;
                  const gy = isMoving ? dragAction.curY : zone.y;
                  const gw = isResizing ? dragAction.curW : zone.w;
                  const gh = isResizing ? dragAction.curH : zone.h;

                  const px = gx * CELL_PX + 2;
                  const py = gy * CELL_PX + 2;
                  const pw = gw * CELL_PX - 4;
                  const ph = gh * CELL_PX - 4;

                  const meta = ZONE_TYPE_META[zone.type];
                  const isSelected = selectedZoneId === zone.id;

                  let fillOpacity = 0.72;
                  if (overlay === "density") {
                    fillOpacity =
                      zone.density === "high"
                        ? 0.92
                        : zone.density === "medium"
                        ? 0.65
                        : 0.35;
                  } else if (overlay === "mobility") {
                    fillOpacity =
                      zone.type === "transport" ||
                      zone.type === "commercial" ||
                      zone.type === "industrial"
                        ? 0.88
                        : 0.35;
                  }

                  const ha = gw * gh;

                  return (
                    <g
                      key={zone.id}
                      onPointerDown={(e) => handleZonePointerDown(e, zone)}
                      className={compactPreview ? "cursor-pointer" : "cursor-grab active:cursor-grabbing"}
                    >
                      {/* Main Block */}
                      <rect
                        x={px}
                        y={py}
                        width={pw}
                        height={ph}
                        rx={zone.type === "water" ? 6 : 4}
                        fill={meta.fillHex}
                        fillOpacity={fillOpacity}
                        stroke={isSelected ? "#FFFFFF" : meta.strokeHex}
                        strokeWidth={isSelected ? 2.5 : 1.2}
                      />

                      {/* Zone-specific Architectural Top-Down Details */}
                      {zone.type === "industrial" && (
                        <rect
                          x={px}
                          y={py}
                          width={pw}
                          height={ph}
                          rx={4}
                          fill="url(#industrial-hatch)"
                          pointerEvents="none"
                        />
                      )}

                      {zone.type === "water" && (
                        <rect
                          x={px}
                          y={py}
                          width={pw}
                          height={ph}
                          rx={6}
                          fill="url(#water-ripple)"
                          pointerEvents="none"
                        />
                      )}

                      {zone.type === "transport" && (
                        <g pointerEvents="none">
                          {pw >= ph ? (
                            <line
                              x1={px + 6}
                              y1={py + ph / 2}
                              x2={px + pw - 6}
                              y2={py + ph / 2}
                              stroke="rgba(226, 232, 240, 0.55)"
                              strokeWidth="1.5"
                              strokeDasharray="6 6"
                            />
                          ) : (
                            <line
                              x1={px + pw / 2}
                              y1={py + 6}
                              x2={px + pw / 2}
                              y2={py + ph - 6}
                              stroke="rgba(226, 232, 240, 0.55)"
                              strokeWidth="1.5"
                              strokeDasharray="6 6"
                            />
                          )}
                        </g>
                      )}

                      {zone.type === "residential" && pw >= 68 && ph >= 56 && (
                        <g pointerEvents="none" opacity="0.26">
                          {Array.from({ length: Math.min(4, gw) }).map((_, ci) =>
                            Array.from({ length: Math.min(3, gh) }).map((__, ri) => (
                              <rect
                                key={`${ci}-${ri}`}
                                x={px + 8 + ci * ((pw - 16) / Math.min(4, gw))}
                                y={py + 8 + ri * ((ph - 16) / Math.min(3, gh))}
                                width={Math.max(8, (pw - 24) / Math.min(4, gw) - 4)}
                                height={Math.max(8, (ph - 24) / Math.min(3, gh) - 4)}
                                rx={2}
                                fill="#93C5FD"
                              />
                            ))
                          )}
                        </g>
                      )}

                      {zone.type === "park" && pw >= 60 && ph >= 32 && (
                        <g pointerEvents="none" opacity="0.35">
                          <circle cx={px + 14} cy={py + ph / 2} r={6} fill="#6EE7B7" />
                          <circle cx={px + pw - 14} cy={py + ph / 2} r={7} fill="#6EE7B7" />
                        </g>
                      )}

                      {zone.type === "hospital" && (
                        <g pointerEvents="none">
                          <rect
                            x={px + pw / 2 - 6}
                            y={py + ph / 2 - 2}
                            width={12}
                            height={4}
                            rx={1}
                            fill="#FFF1F2"
                          />
                          <rect
                            x={px + pw / 2 - 2}
                            y={py + ph / 2 - 6}
                            width={4}
                            height={12}
                            rx={1}
                            fill="#FFF1F2"
                          />
                        </g>
                      )}

                      {/* Zone Label */}
                      {pw >= 52 && ph >= 28 && (
                        <g pointerEvents="none">
                          <text
                            x={px + pw / 2}
                            y={
                              zone.type === "hospital"
                                ? py + ph / 2 + 17
                                : ph >= 52
                                ? py + ph / 2 - 3
                                : py + ph / 2 + 4
                            }
                            textAnchor="middle"
                            fill="#F8FAFC"
                            fontSize={pw < 90 ? "9" : "10.5"}
                            fontWeight="600"
                            fontFamily="Plus Jakarta Sans, sans-serif"
                          >
                            {zone.name.length > Math.floor(pw / 6.2)
                              ? `${zone.name.slice(0, Math.max(4, Math.floor(pw / 6.2) - 1))}…`
                              : zone.name}
                          </text>
                          {ph >= 52 && zone.type !== "hospital" && (
                            <text
                              x={px + pw / 2}
                              y={py + ph / 2 + 12}
                              textAnchor="middle"
                              fill={meta.textHex}
                              fillOpacity="0.85"
                              fontSize="9"
                              fontFamily="JetBrains Mono, monospace"
                            >
                              {ha} ha · {zone.density}
                            </text>
                          )}
                        </g>
                      )}

                      {/* Resize Handle for Selected Zone */}
                      {isSelected && !compactPreview && (
                        <rect
                          x={px + pw - 10}
                          y={py + ph - 10}
                          width={12}
                          height={12}
                          rx={2}
                          fill="#FFFFFF"
                          stroke="#0F172A"
                          strokeWidth="1.5"
                          className="cursor-nwse-resize"
                          onPointerDown={(e) => handleResizePointerDown(e, zone)}
                        />
                      )}
                    </g>
                  );
                })}

                {/* Mobility Overlay Links (Residential -> Nearest Workplace) */}
                {overlay === "mobility" &&
                  city.zones
                    .filter((z) => z.type === "residential")
                    .map((rz) => {
                      const workplaces = city.zones.filter(
                        (w) => w.type === "commercial" || w.type === "industrial"
                      );
                      if (workplaces.length === 0) return null;
                      const rx = rz.x + rz.w / 2;
                      const ry = rz.y + rz.h / 2;
                      let target = workplaces[0];
                      let bestDist = Infinity;
                      for (const wp of workplaces) {
                        const d = Math.hypot(rx - (wp.x + wp.w / 2), ry - (wp.y + wp.h / 2));
                        if (d < bestDist) {
                          bestDist = d;
                          target = wp;
                        }
                      }
                      return (
                        <line
                          key={`mob-${rz.id}`}
                          x1={rx * CELL_PX}
                          y1={ry * CELL_PX}
                          x2={(target.x + target.w / 2) * CELL_PX}
                          y2={(target.y + target.h / 2) * CELL_PX}
                          stroke={
                            analytics.traffic.congestionIndex >= 60
                              ? "rgba(245, 158, 11, 0.65)"
                              : "rgba(56, 189, 248, 0.6)"
                          }
                          strokeWidth="2"
                          strokeDasharray="5 5"
                          pointerEvents="none"
                        />
                      );
                    })}

                {/* Draw Preview Box */}
                {drawPreviewRect && (
                  <rect
                    x={drawPreviewRect.x * CELL_PX + 2}
                    y={drawPreviewRect.y * CELL_PX + 2}
                    width={drawPreviewRect.w * CELL_PX - 4}
                    height={drawPreviewRect.h * CELL_PX - 4}
                    rx={4}
                    fill={ZONE_TYPE_META[drawPreviewRect.type].fillHex}
                    fillOpacity="0.45"
                    stroke="#FFFFFF"
                    strokeWidth="2"
                    strokeDasharray="5 3"
                    pointerEvents="none"
                  />
                )}
              </svg>
            </div>
          </div>

          {/* Legend Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80 bg-[#0b162b] px-4 py-2.5">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
              {ZONE_TYPES_ORDER.map((t) => {
                const meta = ZONE_TYPE_META[t];
                return (
                  <div key={t} className="flex items-center gap-1.5 text-xs text-slate-300">
                    <span
                      className="h-2.5 w-2.5 rounded-sm shrink-0"
                      style={{ backgroundColor: meta.color }}
                    />
                    <span>{meta.shortLabel}</span>
                  </div>
                );
              })}
            </div>
            {!compactPreview && (
              <span className="text-xs text-slate-400 tabular-nums">
                {city.zones.length} active zones
              </span>
            )}
          </div>
        </div>

        {/* Right Zone Inspector & Quick Builder (Full Editor Only) */}
        {!compactPreview && (
          <div className="xl:col-span-4 flex flex-col gap-4">
            {selectedZone && selectedZoneStats ? (
              <div className="rounded-xl border border-slate-800/80 bg-[#0d182d] p-5 flex flex-col gap-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium text-sky-400">Zone Inspector</p>
                    <h3 className="text-lg font-semibold text-white mt-0.5">
                      {selectedZone.name}
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
                      Grid ({String.fromCharCode(65 + selectedZone.x)}
                      {selectedZone.y + 1}) · {selectedZoneStats.ha} ha
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onDuplicateZone(selectedZone.id)}
                      title="Duplicate zone"
                      className="rounded-lg border border-slate-700/80 bg-slate-900/60 p-2 text-slate-300 hover:border-slate-500 hover:text-white"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteZone(selectedZone.id)}
                      title="Delete zone"
                      className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-2 text-rose-300 hover:bg-rose-500/20"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Live Zone Output Summary */}
                <div className="grid grid-cols-2 gap-3 rounded-lg border border-slate-800/80 bg-[#091222] p-3">
                  <div>
                    <div className="text-xs text-slate-400">{selectedZoneStats.primaryMetricLabel}</div>
                    <div className="text-sm font-semibold text-white font-mono tabular-nums mt-0.5">
                      {selectedZoneStats.primaryMetricVal}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-400">Dimensions</div>
                    <div className="text-sm font-semibold text-white font-mono tabular-nums mt-0.5">
                      {selectedZone.w * 100}m × {selectedZone.h * 100}m
                    </div>
                  </div>
                </div>

                {/* Edit Form */}
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Zone Name
                    </label>
                    <input
                      type="text"
                      value={selectedZone.name}
                      onChange={(e) => onUpdateZone(selectedZone.id, { name: e.target.value })}
                      className="w-full rounded-lg border border-slate-700/80 bg-slate-950/70 px-3 py-2 text-sm text-white focus:border-sky-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Land-Use Classification
                    </label>
                    <select
                      value={selectedZone.type}
                      onChange={(e) =>
                        onUpdateZone(selectedZone.id, { type: e.target.value as ZoneType })
                      }
                      className="w-full rounded-lg border border-slate-700/80 bg-slate-950/70 px-3 py-2 text-sm text-white focus:border-sky-500 focus:outline-none"
                    >
                      {ZONE_TYPES_ORDER.map((t) => (
                        <option key={t} value={t}>
                          {ZONE_TYPE_META[t].label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Development Density
                    </label>
                    <div className="grid grid-cols-3 gap-1.5 rounded-lg border border-slate-800 bg-slate-950/70 p-1">
                      {(["low", "medium", "high"] as DensityLevel[]).map((lvl) => (
                        <button
                          key={lvl}
                          type="button"
                          onClick={() => onUpdateZone(selectedZone.id, { density: lvl })}
                          className={`rounded-md py-1.5 text-xs font-medium capitalize transition-colors ${
                            selectedZone.density === lvl
                              ? "bg-blue-600 text-white"
                              : "text-slate-400 hover:text-white"
                          }`}
                        >
                          {lvl}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">
                        Width (cells)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={city.gridCols - selectedZone.x}
                        value={selectedZone.w}
                        onChange={(e) =>
                          onUpdateZone(selectedZone.id, {
                            w: Math.max(
                              1,
                              Math.min(city.gridCols - selectedZone.x, Number(e.target.value) || 1)
                            ),
                          })
                        }
                        className="w-full rounded-lg border border-slate-700/80 bg-slate-950/70 px-3 py-1.5 text-sm font-mono tabular-nums text-white focus:border-sky-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">
                        Height (cells)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={city.gridRows - selectedZone.y}
                        value={selectedZone.h}
                        onChange={(e) =>
                          onUpdateZone(selectedZone.id, {
                            h: Math.max(
                              1,
                              Math.min(city.gridRows - selectedZone.y, Number(e.target.value) || 1)
                            ),
                          })
                        }
                        className="w-full rounded-lg border border-slate-700/80 bg-slate-950/70 px-3 py-1.5 text-sm font-mono tabular-nums text-white focus:border-sky-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">
                        Grid X (0–{city.gridCols - 1})
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={city.gridCols - selectedZone.w}
                        value={selectedZone.x}
                        onChange={(e) =>
                          onUpdateZone(selectedZone.id, {
                            x: Math.max(
                              0,
                              Math.min(city.gridCols - selectedZone.w, Number(e.target.value) || 0)
                            ),
                          })
                        }
                        className="w-full rounded-lg border border-slate-700/80 bg-slate-950/70 px-3 py-1.5 text-sm font-mono tabular-nums text-white focus:border-sky-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1">
                        Grid Y (0–{city.gridRows - 1})
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={city.gridRows - selectedZone.h}
                        value={selectedZone.y}
                        onChange={(e) =>
                          onUpdateZone(selectedZone.id, {
                            y: Math.max(
                              0,
                              Math.min(city.gridRows - selectedZone.h, Number(e.target.value) || 0)
                            ),
                          })
                        }
                        className="w-full rounded-lg border border-slate-700/80 bg-slate-950/70 px-3 py-1.5 text-sm font-mono tabular-nums text-white focus:border-sky-500 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1">
                      Planning Notes
                    </label>
                    <textarea
                      rows={2}
                      value={selectedZone.notes ?? ""}
                      onChange={(e) => onUpdateZone(selectedZone.id, { notes: e.target.value })}
                      className="w-full rounded-lg border border-slate-700/80 bg-slate-950/70 px-3 py-2 text-xs text-slate-200 focus:border-sky-500 focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-slate-800/80 bg-[#0d182d] p-5 flex flex-col gap-4">
                <div className="grid grid-cols-2 gap-1 rounded-lg border border-slate-800 bg-[#091222] p-1">
                  <button
                    type="button"
                    onClick={() => setSidebarTab("build")}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-colors ${
                      sidebarTab === "build"
                        ? "bg-blue-600 text-white"
                        : "text-slate-400 hover:text-white"
                    }`}
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Quick Build
                  </button>
                  <button
                    type="button"
                    onClick={() => setSidebarTab("zones")}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-colors ${
                      sidebarTab === "zones"
                        ? "bg-blue-600 text-white"
                        : "text-slate-400 hover:text-white"
                    }`}
                  >
                    <List className="h-3.5 w-3.5" />
                    All Zones ({city.zones.length})
                  </button>
                </div>

                {sidebarTab === "build" ? (
                  <>
                    <div>
                      <h3 className="text-base font-semibold text-white">
                        Add New Urban Blocks
                      </h3>
                      <p className="text-xs text-slate-400 mt-1">
                        Click a zone below to smartly place it on open land, or select a drawing tool above and drag on the grid.
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      {ZONE_TYPES_ORDER.map((t) => {
                        const meta = ZONE_TYPE_META[t];
                        return (
                          <button
                            key={t}
                            type="button"
                            onClick={() => handleQuickAdd(t)}
                            className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#091222] px-3 py-2 text-left text-xs font-medium text-slate-200 hover:border-sky-500/50 hover:bg-slate-900 transition-colors"
                          >
                            <span className="flex items-center gap-2 truncate">
                              <span
                                className="h-2.5 w-2.5 rounded-sm shrink-0"
                                style={{ backgroundColor: meta.color }}
                              />
                              <span className="truncate">{meta.shortLabel}</span>
                            </span>
                            <Plus className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                          </button>
                        );
                      })}
                    </div>

                    <div className="border-t border-slate-800/80 pt-4">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-medium text-slate-300">
                          Spatial Diagnostics
                        </span>
                        <span className="text-xs text-slate-400 tabular-nums">
                          {analytics.alerts.length} alerts
                        </span>
                      </div>
                      {analytics.alerts.length === 0 ? (
                        <p className="text-xs text-emerald-400">
                          All spatial buffers, medical capacity, and green targets are balanced.
                        </p>
                      ) : (
                        <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                          {analytics.alerts.map((alert) => (
                            <button
                              key={alert.id}
                              type="button"
                              onClick={() => {
                                if (alert.zoneIds?.[0]) onSelectZone(alert.zoneIds[0]);
                              }}
                              className="w-full text-left rounded-lg border border-slate-800 bg-[#091222] p-2.5 hover:border-slate-600 transition-colors"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-semibold text-slate-100">
                                  {alert.title}
                                </span>
                                <span
                                  className={`text-[11px] font-medium shrink-0 ${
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
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </>
                ) : (
                  <div className="space-y-2 max-h-[500px] overflow-y-auto pr-1">
                    {city.zones.length === 0 ? (
                      <p className="text-xs text-slate-400 py-8 text-center">
                        No zones on this map yet. Switch to Quick Build or draw on the grid.
                      </p>
                    ) : (
                      city.zones.map((z) => {
                        const meta = ZONE_TYPE_META[z.type];
                        return (
                          <div
                            key={z.id}
                            className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#091222] px-3 py-2 hover:border-slate-600 transition-colors"
                          >
                            <button
                              type="button"
                              onClick={() => onSelectZone(z.id)}
                              className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                            >
                              <span
                                className="h-2.5 w-2.5 rounded-sm shrink-0"
                                style={{ backgroundColor: meta.color }}
                              />
                              <div className="min-w-0">
                                <div className="text-xs font-medium text-slate-100 truncate">
                                  {z.name}
                                </div>
                                <div className="text-[11px] text-slate-400 font-mono tabular-nums">
                                  {meta.shortLabel} · {formatGridCoord(z.x, z.y)} · {z.w * z.h} ha
                                </div>
                              </div>
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteZone(z.id)}
                              title={`Delete ${z.name}`}
                              className="rounded-md p-1 text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 shrink-0"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
