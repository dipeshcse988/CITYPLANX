import { ZONE_TYPE_META, ZONE_TYPES_ORDER } from "../data/sampleCities";
import type {
  CityAnalytics,
  CityProject,
  CityZone,
  DensityLevel,
  DistrictMetric,
  LandUseStat,
  SimulatedMetrics,
  SimulationParams,
  SpatialAlert,
  ZoneType,
} from "../types/city";

const DENSITY_MULTIPLIER: Record<DensityLevel, number> = {
  low: 0.65,
  medium: 1.0,
  high: 1.55,
};

// People per hectare (100m x 100m) by density
const RESIDENTIAL_PEOPLE_PER_HA: Record<DensityLevel, number> = {
  low: 140,
  medium: 320,
  high: 620,
};

const COMMERCIAL_JOBS_PER_HA: Record<DensityLevel, number> = {
  low: 160,
  medium: 360,
  high: 720,
};

const INDUSTRIAL_JOBS_PER_HA: Record<DensityLevel, number> = {
  low: 80,
  medium: 160,
  high: 290,
};

function zoneAreaHa(zone: CityZone): number {
  return Math.max(1, zone.w * zone.h);
}

function zoneCenter(zone: CityZone): { cx: number; cy: number } {
  return {
    cx: zone.x + zone.w / 2,
    cy: zone.y + zone.h / 2,
  };
}

function rectEdgeDistance(a: CityZone, b: CityZone): number {
  const dx = Math.max(0, Math.max(a.x - (b.x + b.w), b.x - (a.x + a.w)));
  const dy = Math.max(0, Math.max(a.y - (b.y + b.h), b.y - (a.y + a.h)));
  return Math.hypot(dx, dy);
}

export function computeCityAnalytics(city: CityProject): CityAnalytics {
  const totalGridHectares = city.gridCols * city.gridRows;

  const areaByType: Record<ZoneType, number> = {
    residential: 0,
    commercial: 0,
    industrial: 0,
    education: 0,
    hospital: 0,
    park: 0,
    transport: 0,
    water: 0,
  };

  const countByType: Record<ZoneType, number> = {
    residential: 0,
    commercial: 0,
    industrial: 0,
    education: 0,
    hospital: 0,
    park: 0,
    transport: 0,
    water: 0,
  };

  let population = 0;
  let jobs = 0;
  let powerDemandMW = 0;
  let waterDemandMLD = 0;
  let hospitalBedsAvailable = 0;
  let educationSeatsAvailable = 0;
  let co2TonnesPerYear = 0;

  const parks = city.zones.filter((z) => z.type === "park");
  const hospitals = city.zones.filter((z) => z.type === "hospital");
  const industrials = city.zones.filter((z) => z.type === "industrial");
  const transports = city.zones.filter((z) => z.type === "transport");

  for (const zone of city.zones) {
    const ha = zoneAreaHa(zone);
    const mult = DENSITY_MULTIPLIER[zone.density];
    areaByType[zone.type] += ha;
    countByType[zone.type] += 1;

    switch (zone.type) {
      case "residential": {
        const pop = Math.round(ha * RESIDENTIAL_PEOPLE_PER_HA[zone.density]);
        population += pop;
        powerDemandMW += ha * 1.45 * mult;
        waterDemandMLD += (pop * 145) / 1_000_000;
        co2TonnesPerYear += pop * 2.1;
        break;
      }
      case "commercial": {
        const cJobs = Math.round(ha * COMMERCIAL_JOBS_PER_HA[zone.density]);
        jobs += cJobs;
        powerDemandMW += ha * 2.8 * mult;
        waterDemandMLD += ha * 0.11 * mult;
        co2TonnesPerYear += ha * 420 * mult;
        break;
      }
      case "industrial": {
        const iJobs = Math.round(ha * INDUSTRIAL_JOBS_PER_HA[zone.density]);
        jobs += iJobs;
        powerDemandMW += ha * 5.2 * mult;
        waterDemandMLD += ha * 0.34 * mult;
        co2TonnesPerYear += ha * 1450 * mult;
        break;
      }
      case "education": {
        jobs += Math.round(ha * 45 * mult);
        educationSeatsAvailable += Math.round(ha * 950 * mult);
        powerDemandMW += ha * 1.1 * mult;
        waterDemandMLD += ha * 0.06 * mult;
        co2TonnesPerYear += ha * 110 * mult;
        break;
      }
      case "hospital": {
        jobs += Math.round(ha * 90 * mult);
        hospitalBedsAvailable += Math.round(ha * 180 * mult);
        powerDemandMW += ha * 2.4 * mult;
        waterDemandMLD += ha * 0.18 * mult;
        co2TonnesPerYear += ha * 260 * mult;
        break;
      }
      case "park": {
        jobs += Math.round(ha * 4);
        co2TonnesPerYear -= ha * 95; // carbon sequestration offset
        break;
      }
      case "transport": {
        powerDemandMW += ha * 0.35 * mult;
        break;
      }
      case "water": {
        co2TonnesPerYear -= ha * 25;
        break;
      }
    }
  }

  const developedHectares = Object.values(areaByType).reduce((sum, v) => sum + v, 0);
  const openLandHectares = Math.max(0, totalGridHectares - developedHectares);

  const landUse: LandUseStat[] = ZONE_TYPES_ORDER.map((type) => {
    const ha = areaByType[type];
    return {
      type,
      label: ZONE_TYPE_META[type].label,
      hectares: ha,
      shareOfGridPct: Number(((ha / totalGridHectares) * 100).toFixed(1)),
      shareOfDevelopedPct:
        developedHectares > 0 ? Number(((ha / developedHectares) * 100).toFixed(1)) : 0,
      zoneCount: countByType[type],
      color: ZONE_TYPE_META[type].color,
    };
  });

  // District breakdown & spatial proximity checks
  const residentialZones = city.zones.filter((z) => z.type === "residential");
  let popNearPark = 0;

  const districts: DistrictMetric[] = residentialZones.map((rz) => {
    const ha = zoneAreaHa(rz);
    const pop = Math.round(ha * RESIDENTIAL_PEOPLE_PER_HA[rz.density]);
    const densityPerKm2 = Math.round((pop / ha) * 100);
    const nearPark = parks.some((p) => rectEdgeDistance(rz, p) <= 3.2);
    const nearHospital = hospitals.some((h) => rectEdgeDistance(rz, h) <= 8.5);
    const nearIndustrialRisk = industrials.some((ind) => rectEdgeDistance(rz, ind) <= 1.5);
    if (nearPark) popNearPark += pop;

    return {
      id: rz.id,
      name: rz.name,
      density: rz.density,
      hectares: ha,
      population: pop,
      densityPerKm2,
      nearPark,
      nearHospital,
      nearIndustrialRisk,
    };
  });

  // Green space metrics
  const parkHectares = areaByType.park;
  const waterHectares = areaByType.water;
  const greenCoveragePct =
    developedHectares > 0 ? Number(((parkHectares / developedHectares) * 100).toFixed(1)) : 0;
  const greenSqmPerCapita =
    population > 0 ? Number(((parkHectares * 10_000) / population).toFixed(1)) : 0;
  const parkAccessCoveragePct =
    population > 0 ? Math.round((popNearPark / population) * 100) : 0;

  // Infrastructure requirements
  const hospitalBedsRequired = Math.max(40, Math.round((population / 1000) * 3.8));
  const educationSeatsRequired = Math.max(200, Math.round(population * 0.18));
  const powerCapacityMW = Math.round(
    Math.max(45, areaByType.industrial * 4.4 + areaByType.transport * 2.2 + areaByType.water * 1.5 + 85)
  );
  const waterSupplyMLD = Number(
    Math.max(12, areaByType.water * 1.45 + 14).toFixed(1)
  );
  const wasteTonnesPerDay = Number(((population * 1.15 + jobs * 0.45) / 1000).toFixed(1));

  // Traffic & Mobility analysis
  const dailyCommuterTrips = Math.round(population * 0.58 + jobs * 0.42);
  const transportHa = areaByType.transport;
  const transportRatio = developedHectares > 0 ? transportHa / developedHectares : 0;
  const transitModeSharePct = Math.min(
    68,
    Math.max(14, Math.round(18 + transportRatio * 185 + (parks.length > 1 ? 4 : 0)))
  );

  // Average commute distance across residential -> commercial/industrial centroids
  let totalDist = 0;
  let pairCount = 0;
  const workplaces = city.zones.filter((z) => z.type === "commercial" || z.type === "industrial");
  for (const r of residentialZones) {
    const rc = zoneCenter(r);
    for (const w of workplaces) {
      const wc = zoneCenter(w);
      totalDist += Math.hypot(rc.cx - wc.cx, rc.cy - wc.cy);
      pairCount++;
    }
  }
  const avgSpatialSep = pairCount > 0 ? totalDist / pairCount : 6;
  const roadLoadFactor =
    dailyCommuterTrips / Math.max(1, transportHa * 2800 + transports.length * 4200);
  const rawCongestion = Math.round(
    Math.min(
      96,
      Math.max(12, roadLoadFactor * 42 + avgSpatialSep * 1.6 - transitModeSharePct * 0.32)
    )
  );
  const avgCommuteMinutes = Math.round(14 + rawCongestion * 0.36 + avgSpatialSep * 0.8);

  const jobsToHousingRatio =
    population > 0 ? Number((jobs / (population * 0.52)).toFixed(2)) : 0;
  const residentialDensityPerKm2 =
    areaByType.residential > 0
      ? Math.round((population / areaByType.residential) * 100)
      : 0;

  // Spatial Alerts
  const alerts: SpatialAlert[] = [];

  for (const d of districts) {
    if (d.nearIndustrialRisk) {
      alerts.push({
        id: `ind-prox-${d.id}`,
        severity: "Critical",
        category: "Zoning",
        title: `Industrial buffer deficit near ${d.name}`,
        detail: `${d.name} sits within 150m of heavy industrial land. Insert a park or commercial buffer to mitigate noise and particulate exposure.`,
        zoneIds: [d.id],
      });
    }
    if (!d.nearPark) {
      alerts.push({
        id: `park-gap-${d.id}`,
        severity: "Warning",
        category: "Sustainability",
        title: `Park walkability gap in ${d.name}`,
        detail: `Residents in ${d.name} lack a park within a 320m walkability radius.`,
        zoneIds: [d.id],
      });
    }
  }

  if (greenSqmPerCapita < 9 && population > 0) {
    alerts.push({
      id: "who-green-deficit",
      severity: "Warning",
      category: "Sustainability",
      title: `Green space below WHO 9 m²/capita target`,
      detail: `Current ratio is ${greenSqmPerCapita} m² per resident. Add ${(
        ((9 * population) / 10_000 - parkHectares)
      ).toFixed(1)} ha of parkland to meet baseline urban health standards.`,
    });
  }

  if (hospitalBedsAvailable < hospitalBedsRequired) {
    alerts.push({
      id: "hospital-capacity-deficit",
      severity: "Critical",
      category: "Health",
      title: "Hospital bed capacity shortfall",
      detail: `Available capacity (${hospitalBedsAvailable} beds) trails estimated civic need (${hospitalBedsRequired} beds). Expand or add a regional hospital zone.`,
    });
  }

  if (educationSeatsAvailable < educationSeatsRequired) {
    alerts.push({
      id: "edu-capacity-deficit",
      severity: "Warning",
      category: "Infrastructure",
      title: "Educational seat shortage",
      detail: `School and university capacity (${educationSeatsAvailable.toLocaleString()} seats) is below projected demand (${educationSeatsRequired.toLocaleString()} seats).`,
    });
  }

  if (rawCongestion >= 65) {
    alerts.push({
      id: "traffic-congestion",
      severity: "Critical",
      category: "Mobility",
      title: `Elevated arterial congestion (${rawCongestion}%)`,
      detail: `Peak commuter trips (${dailyCommuterTrips.toLocaleString()}/day) exceed current road and transit corridor throughput.`,
    });
  }

  if (powerDemandMW > powerCapacityMW) {
    alerts.push({
      id: "power-deficit",
      severity: "Warning",
      category: "Infrastructure",
      title: "Power grid reserve deficit",
      detail: `Peak load (${Math.round(powerDemandMW)} MW) exceeds local substation capacity (${powerCapacityMW} MW).`,
    });
  }

  return {
    totalGridHectares,
    developedHectares,
    openLandHectares,
    population,
    jobs,
    jobsToHousingRatio,
    residentialDensityPerKm2,
    landUse,
    greenSpace: {
      parkHectares,
      waterHectares,
      greenCoveragePct,
      greenSqmPerCapita,
      parkAccessCoveragePct,
    },
    infrastructure: {
      powerDemandMW: Number(powerDemandMW.toFixed(1)),
      powerCapacityMW,
      waterDemandMLD: Number(waterDemandMLD.toFixed(1)),
      waterSupplyMLD,
      hospitalBedsRequired,
      hospitalBedsAvailable,
      educationSeatsRequired,
      educationSeatsAvailable,
      wasteTonnesPerDay,
      co2TonnesPerYear: Math.max(0, Math.round(co2TonnesPerYear)),
    },
    traffic: {
      dailyCommuterTrips,
      transitModeSharePct,
      congestionIndex: rawCongestion,
      avgCommuteMinutes,
      transportHectares: transportHa,
    },
    districts,
    alerts,
  };
}

export function simulateCityGrowth(
  baseline: CityAnalytics,
  params: SimulationParams
): SimulatedMetrics {
  const growthFactor = 1 + params.populationGrowthPct / 100;
  const projectedPopulation = Math.max(1000, Math.round(baseline.population * growthFactor));
  const projectedJobs = Math.max(500, Math.round(baseline.jobs * (1 + params.populationGrowthPct * 0.0085)));

  const densityEfficiency = params.verticalDensityBoost ? 0.88 : 1.0;
  const cleanTechEfficiency = params.cleanIndustryRetrofit ? 0.82 : 1.0;

  const powerDemandMW = Number(
    (
      baseline.infrastructure.powerDemandMW *
      growthFactor *
      densityEfficiency *
      (1 - params.cleanEnergyPct * 0.0012)
    ).toFixed(1)
  );
  const effectivePowerCap =
    baseline.infrastructure.powerCapacityMW * (1 + params.cleanEnergyPct * 0.0045);
  const powerGapMW = Number((powerDemandMW - effectivePowerCap).toFixed(1));

  const waterDemandMLD = Number(
    (baseline.infrastructure.waterDemandMLD * growthFactor * densityEfficiency).toFixed(1)
  );
  const waterGapMLD = Number((waterDemandMLD - baseline.infrastructure.waterSupplyMLD).toFixed(1));

  const hospitalBedsRequired = Math.max(40, Math.round((projectedPopulation / 1000) * 3.8));
  const hospitalBedGap = hospitalBedsRequired - baseline.infrastructure.hospitalBedsAvailable;

  const educationSeatsRequired = Math.max(200, Math.round(projectedPopulation * 0.18));
  const educationSeatGap =
    educationSeatsRequired - baseline.infrastructure.educationSeatsAvailable;

  const transitMitigation = params.transitInvestmentPct * 0.36;
  const verticalTransitBonus = params.verticalDensityBoost ? 6 : 0;
  const growthCongestionDelta = params.populationGrowthPct * 0.38;

  const congestionIndex = Math.round(
    Math.min(
      99,
      Math.max(
        10,
        baseline.traffic.congestionIndex +
          growthCongestionDelta -
          transitMitigation -
          verticalTransitBonus
      )
    )
  );
  const avgCommuteMinutes = Math.round(
    14 + congestionIndex * 0.38 - params.transitInvestmentPct * 0.05
  );

  const greenSqmPerCapita = Number(
    ((baseline.greenSpace.parkHectares * 10_000) / projectedPopulation).toFixed(1)
  );

  const co2TonnesPerYear = Math.max(
    0,
    Math.round(
      baseline.infrastructure.co2TonnesPerYear *
        growthFactor *
        cleanTechEfficiency *
        (1 - params.cleanEnergyPct * 0.0055) *
        (1 - params.transitInvestmentPct * 0.0018)
    )
  );

  const extraPeople = Math.max(0, projectedPopulation - baseline.population);
  const residentialHa = Number(
    (extraPeople / (params.verticalDensityBoost ? 520 : 340)).toFixed(1)
  );
  const targetParkHa = (projectedPopulation * 9) / 10_000;
  const parkHa = Number(Math.max(0, targetParkHa - baseline.greenSpace.parkHectares).toFixed(1));
  const transitHa = Number(
    Math.max(0, (extraPeople / 15_000) * (1 - params.transitInvestmentPct / 200)).toFixed(1)
  );
  const hospitalUnits = Math.max(0, Math.ceil(Math.max(0, hospitalBedGap) / 280));
  const schoolUnits = Math.max(0, Math.ceil(Math.max(0, educationSeatGap) / 1400));

  return {
    projectedPopulation,
    projectedJobs,
    powerDemandMW,
    powerGapMW,
    waterDemandMLD,
    waterGapMLD,
    hospitalBedsRequired,
    hospitalBedGap,
    educationSeatsRequired,
    educationSeatGap,
    congestionIndex,
    avgCommuteMinutes,
    greenSqmPerCapita,
    co2TonnesPerYear,
    recommendedExpansion: {
      residentialHa,
      parkHa,
      transitHa,
      hospitalUnits,
      schoolUnits,
    },
  };
}
