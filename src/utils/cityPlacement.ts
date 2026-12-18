import type { CityProject, CityZone, DensityLevel, ZoneType } from "../types/city";

export const VALID_ZONE_TYPES: ZoneType[] = [
  "residential",
  "commercial",
  "industrial",
  "education",
  "hospital",
  "park",
  "transport",
  "water",
];

export const VALID_DENSITIES: DensityLevel[] = ["low", "medium", "high"];

export function rectsOverlap(
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number }
): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function rectEdgeDistance(
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number }
): number {
  const dx = Math.max(0, Math.max(a.x - (b.x + b.w), b.x - (a.x + a.w)));
  const dy = Math.max(0, Math.max(a.y - (b.y + b.h), b.y - (a.y + a.h)));
  return Math.hypot(dx, dy);
}

export function formatGridCoord(x: number, y: number): string {
  const col = String.fromCharCode(65 + Math.max(0, Math.min(25, Math.round(x))));
  return `${col}${Math.round(y) + 1}`;
}

export function clampZoneRect(
  rect: { x: number; y: number; w: number; h: number },
  gridCols: number,
  gridRows: number
): { x: number; y: number; w: number; h: number } {
  const w = Math.max(1, Math.min(gridCols, Math.round(rect.w) || 1));
  const h = Math.max(1, Math.min(gridRows, Math.round(rect.h) || 1));
  const x = Math.max(0, Math.min(gridCols - w, Math.round(rect.x) || 0));
  const y = Math.max(0, Math.min(gridRows - h, Math.round(rect.y) || 0));
  return { x, y, w, h };
}

function scoreCandidateSlot(
  candidate: { x: number; y: number; w: number; h: number },
  type: ZoneType,
  existing: CityZone[],
  gridCols: number,
  gridRows: number
): number {
  const residentials = existing.filter((z) => z.type === "residential");
  const industrials = existing.filter((z) => z.type === "industrial");
  const transports = existing.filter((z) => z.type === "transport");
  const commercials = existing.filter((z) => z.type === "commercial");

  let score = 0;

  const minDistTo = (list: CityZone[]) =>
    list.length === 0 ? 6 : Math.min(...list.map((z) => rectEdgeDistance(candidate, z)));

  if (type === "park" || type === "hospital" || type === "education") {
    // Prefer close to residential zones
    score -= minDistTo(residentials) * 4;
    score -= minDistTo(transports) * 1.5;
    if (type === "park" && industrials.length > 0) {
      // Parks act as great buffers between residential and industrial
      const dRes = minDistTo(residentials);
      const dInd = minDistTo(industrials);
      if (dRes <= 2 && dInd <= 2.5) score += 12;
    }
  } else if (type === "industrial") {
    // Keep away from residential, near transport/edge
    score += Math.min(8, minDistTo(residentials)) * 4;
    score -= minDistTo(transports) * 1.5;
    const edgeDist = Math.min(
      candidate.x,
      candidate.y,
      gridCols - (candidate.x + candidate.w),
      gridRows - (candidate.y + candidate.h)
    );
    score -= edgeDist * 1.2;
  } else if (type === "commercial") {
    score -= minDistTo(residentials) * 2.5;
    score -= minDistTo(transports) * 3;
  } else if (type === "residential") {
    score -= minDistTo(commercials) * 1.5;
    score += Math.min(6, minDistTo(industrials)) * 3.5;
    score -= minDistTo(transports) * 2;
  } else if (type === "transport") {
    score -= minDistTo([...residentials, ...commercials]) * 2.5;
  } else if (type === "water") {
    const edgeDist = Math.min(
      candidate.y,
      gridRows - (candidate.y + candidate.h),
      candidate.x,
      gridCols - (candidate.x + candidate.w)
    );
    score -= edgeDist * 1.5;
  }

  return score;
}

export function findBestOpenSlot(
  zones: CityZone[],
  gridCols: number,
  gridRows: number,
  type: ZoneType,
  preferredW?: number,
  preferredH?: number
): { x: number; y: number; w: number; h: number; overlapped: boolean } {
  const defaultDims: { w: number; h: number } =
    type === "transport"
      ? { w: 4, h: 1 }
      : type === "hospital" || type === "education"
      ? { w: 2, h: 2 }
      : type === "park"
      ? { w: 3, h: 2 }
      : { w: 3, h: 2 };

  const startW = Math.max(1, Math.min(gridCols, preferredW ?? defaultDims.w));
  const startH = Math.max(1, Math.min(gridRows, preferredH ?? defaultDims.h));

  // Build fallback sizes from requested down to 1x1
  const sizeOptions: Array<{ w: number; h: number }> = [{ w: startW, h: startH }];
  if (type === "transport") {
    sizeOptions.push({ w: 1, h: startW }, { w: 3, h: 1 }, { w: 1, h: 3 }, { w: 2, h: 1 }, { w: 1, h: 2 });
  } else {
    if (startW > 2 || startH > 2) sizeOptions.push({ w: 2, h: 2 });
    if (startW !== startH) sizeOptions.push({ w: startH, h: startW });
    sizeOptions.push({ w: 2, h: 1 }, { w: 1, h: 2 });
  }
  sizeOptions.push({ w: 1, h: 1 });

  for (const size of sizeOptions) {
    if (size.w > gridCols || size.h > gridRows) continue;
    let bestRect: { x: number; y: number; w: number; h: number } | null = null;
    let bestScore = -Infinity;

    for (let y = 0; y <= gridRows - size.h; y++) {
      for (let x = 0; x <= gridCols - size.w; x++) {
        const candidate = { x, y, w: size.w, h: size.h };
        const collides = zones.some((z) => rectsOverlap(candidate, z));
        if (collides) continue;
        const score = scoreCandidateSlot(candidate, type, zones, gridCols, gridRows);
        if (score > bestScore) {
          bestScore = score;
          bestRect = candidate;
        }
      }
    }

    if (bestRect) {
      return { ...bestRect, overlapped: false };
    }
  }

  // Entire grid is completely occupied
  return {
    x: 0,
    y: 0,
    w: Math.min(2, gridCols),
    h: Math.min(2, gridRows),
    overlapped: true,
  };
}

export function sanitizeCityZones(
  rawZones: Array<Partial<CityZone>>,
  gridCols: number,
  gridRows: number,
  idPrefix = "ai"
): CityZone[] {
  const placed: CityZone[] = [];

  rawZones.forEach((raw, idx) => {
    const type: ZoneType = VALID_ZONE_TYPES.includes(raw.type as ZoneType)
      ? (raw.type as ZoneType)
      : "residential";
    const density: DensityLevel = VALID_DENSITIES.includes(raw.density as DensityLevel)
      ? (raw.density as DensityLevel)
      : type === "park" || type === "water"
      ? "low"
      : "medium";
    const name =
      typeof raw.name === "string" && raw.name.trim()
        ? raw.name.trim().slice(0, 42)
        : `${type.charAt(0).toUpperCase() + type.slice(1)} District ${idx + 1}`;
    const notes =
      typeof raw.notes === "string" && raw.notes.trim()
        ? raw.notes.trim().slice(0, 200)
        : "";

    const desired = clampZoneRect(
      {
        x: Number(raw.x ?? 0),
        y: Number(raw.y ?? 0),
        w: Number(raw.w ?? (type === "transport" ? 4 : 2)),
        h: Number(raw.h ?? (type === "transport" ? 1 : 2)),
      },
      gridCols,
      gridRows
    );

    const collides = placed.some((p) => rectsOverlap(desired, p));
    let finalRect = desired;

    if (collides) {
      const slot = findBestOpenSlot(placed, gridCols, gridRows, type, desired.w, desired.h);
      if (slot.overlapped) {
        return; // skip if grid is truly saturated
      }
      finalRect = { x: slot.x, y: slot.y, w: slot.w, h: slot.h };
    }

    placed.push({
      id: `${idPrefix}-${idx + 1}-${Math.floor(Math.random() * 1000)}`,
      name,
      type,
      x: finalRect.x,
      y: finalRect.y,
      w: finalRect.w,
      h: finalRect.h,
      density,
      notes,
    });
  });

  return placed;
}

export function buildProjectFromPreset(
  city: CityProject,
  overrides?: Partial<CityProject>
): CityProject {
  const clonedZones = city.zones.map((z) => ({ ...z }));
  return {
    ...city,
    ...overrides,
    zones: overrides?.zones ? overrides.zones.map((z) => ({ ...z })) : clonedZones,
    initialZones: overrides?.initialZones
      ? overrides.initialZones.map((z) => ({ ...z }))
      : clonedZones.map((z) => ({ ...z })),
  };
}
