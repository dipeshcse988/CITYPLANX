import React, { useMemo } from "react";
import { ZONE_TYPE_META } from "../data/sampleCities";
import type { CityProject, ZoneType } from "../types/city";

interface CityMiniMapProps {
  city: CityProject;
  highlightZoneId?: string | null;
  className?: string;
}

const ORDER_RANK: Record<ZoneType, number> = {
  water: 0,
  transport: 1,
  park: 2,
  industrial: 3,
  commercial: 4,
  residential: 5,
  education: 6,
  hospital: 7,
};

const CELL = 12;

export const CityMiniMap: React.FC<CityMiniMapProps> = ({
  city,
  highlightZoneId = null,
  className = "",
}) => {
  const width = city.gridCols * CELL;
  const height = city.gridRows * CELL;

  const sortedZones = useMemo(
    () => [...city.zones].sort((a, b) => ORDER_RANK[a.type] - ORDER_RANK[b.type]),
    [city.zones]
  );

  return (
    <div
      className={`overflow-hidden rounded-lg border border-slate-800/80 bg-[#060f1f] ${className}`}
    >
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto block"
        role="img"
        aria-label={`Blueprint preview of ${city.name}`}
      >
        <defs>
          <pattern
            id={`mini-grid-${city.id}`}
            width={CELL}
            height={CELL}
            patternUnits="userSpaceOnUse"
          >
            <path
              d={`M ${CELL} 0 L 0 0 0 ${CELL}`}
              fill="none"
              stroke="rgba(56, 189, 248, 0.08)"
              strokeWidth="0.6"
            />
          </pattern>
        </defs>
        <rect width={width} height={height} fill={`url(#mini-grid-${city.id})`} />
        {sortedZones.map((z) => {
          const meta = ZONE_TYPE_META[z.type];
          const isHighlighted = highlightZoneId === z.id;
          return (
            <rect
              key={z.id}
              x={z.x * CELL + 0.8}
              y={z.y * CELL + 0.8}
              width={Math.max(2, z.w * CELL - 1.6)}
              height={Math.max(2, z.h * CELL - 1.6)}
              rx={z.type === "water" ? 2.5 : 1.5}
              fill={meta.fillHex}
              fillOpacity={isHighlighted ? 0.98 : 0.82}
              stroke={isHighlighted ? "#FFFFFF" : meta.strokeHex}
              strokeWidth={isHighlighted ? 1.8 : 0.55}
            />
          );
        })}
      </svg>
    </div>
  );
};
