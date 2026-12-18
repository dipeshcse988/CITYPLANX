export type ZoneType =
  | "residential"
  | "commercial"
  | "industrial"
  | "education"
  | "hospital"
  | "park"
  | "transport"
  | "water";

export type DensityLevel = "low" | "medium" | "high";

export type AppView =
  | "dashboard"
  | "map"
  | "view3d"
  | "layouts"
  | "planner"
  | "analytics"
  | "simulation"
  | "reports";

export interface CityZone {
  id: string;
  name: string;
  type: ZoneType;
  x: number;
  y: number;
  w: number;
  h: number;
  density: DensityLevel;
  notes?: string;
}

export interface CityProject {
  id: string;
  name: string;
  region: string;
  description: string;
  gridCols: number;
  gridRows: number;
  cellSizeMeters: number; // 100m => 1 cell = 1 hectare
  zones: CityZone[];
  isCustom?: boolean;
  sourceCityId?: string;
  focusArea?: string;
  layoutMode?: "2d" | "3d";
  targetPopulation?: number;
  createdAt?: string;
  updatedAt?: string;
  initialZones?: CityZone[];
}

export interface OptimizationRecommendation {
  title: string;
  category: "Zoning" | "Mobility" | "Sustainability" | "Infrastructure";
  priority: "Critical" | "High" | "Moderate";
  rationale: string;
  expectedImpact: string;
  suggestedZoneType: ZoneType;
  suggestedDensity?: DensityLevel;
  preferredW?: number;
  preferredH?: number;
}

export interface OptimizationResult {
  summary: string;
  recommendations: OptimizationRecommendation[];
  generatedAt?: string;
}

export interface SimulationParams {
  populationGrowthPct: number; // -20 to +150
  transitInvestmentPct: number; // 0 to 100
  cleanEnergyPct: number; // 0 to 100
  verticalDensityBoost: boolean;
  cleanIndustryRetrofit: boolean;
}

export interface ZoneTypeMeta {
  type: ZoneType;
  label: string;
  shortLabel: string;
  color: string;
  fillHex: string;
  strokeHex: string;
  textHex: string;
  description: string;
}

export interface LandUseStat {
  type: ZoneType;
  label: string;
  hectares: number;
  shareOfGridPct: number;
  shareOfDevelopedPct: number;
  zoneCount: number;
  color: string;
}

export interface SpatialAlert {
  id: string;
  severity: "Critical" | "Warning" | "Advisory";
  category: "Zoning" | "Health" | "Mobility" | "Sustainability" | "Infrastructure";
  title: string;
  detail: string;
  zoneIds?: string[];
}

export interface DistrictMetric {
  id: string;
  name: string;
  density: DensityLevel;
  hectares: number;
  population: number;
  densityPerKm2: number;
  nearPark: boolean;
  nearHospital: boolean;
  nearIndustrialRisk: boolean;
}

export interface CityAnalytics {
  totalGridHectares: number;
  developedHectares: number;
  openLandHectares: number;
  population: number;
  jobs: number;
  jobsToHousingRatio: number;
  residentialDensityPerKm2: number;
  landUse: LandUseStat[];
  greenSpace: {
    parkHectares: number;
    waterHectares: number;
    greenCoveragePct: number;
    greenSqmPerCapita: number;
    parkAccessCoveragePct: number;
  };
  infrastructure: {
    powerDemandMW: number;
    powerCapacityMW: number;
    waterDemandMLD: number;
    waterSupplyMLD: number;
    hospitalBedsRequired: number;
    hospitalBedsAvailable: number;
    educationSeatsRequired: number;
    educationSeatsAvailable: number;
    wasteTonnesPerDay: number;
    co2TonnesPerYear: number;
  };
  traffic: {
    dailyCommuterTrips: number;
    transitModeSharePct: number;
    congestionIndex: number; // 0-100
    avgCommuteMinutes: number;
    transportHectares: number;
  };
  districts: DistrictMetric[];
  alerts: SpatialAlert[];
}

export interface SimulatedMetrics {
  projectedPopulation: number;
  projectedJobs: number;
  powerDemandMW: number;
  powerGapMW: number;
  waterDemandMLD: number;
  waterGapMLD: number;
  hospitalBedsRequired: number;
  hospitalBedGap: number;
  educationSeatsRequired: number;
  educationSeatGap: number;
  congestionIndex: number;
  avgCommuteMinutes: number;
  greenSqmPerCapita: number;
  co2TonnesPerYear: number;
  recommendedExpansion: {
    residentialHa: number;
    parkHa: number;
    transitHa: number;
    hospitalUnits: number;
    schoolUnits: number;
  };
}
