import React from "react";
import { ArrowRight, Bot, RotateCcw } from "lucide-react";
import { simulateCityGrowth } from "../utils/cityAnalytics";
import type { CityAnalytics, CityProject, SimulationParams } from "../types/city";

interface SimulationViewProps {
  city: CityProject;
  analytics: CityAnalytics;
  params: SimulationParams;
  onChangeParams: (next: SimulationParams) => void;
  onAskAIWithScenario: (summaryPrompt: string) => void;
}

export const SimulationView: React.FC<SimulationViewProps> = ({
  city,
  analytics,
  params,
  onChangeParams,
  onAskAIWithScenario,
}) => {
  const sim = simulateCityGrowth(analytics, params);

  const handleReset = () => {
    onChangeParams({
      populationGrowthPct: 25,
      transitInvestmentPct: 30,
      cleanEnergyPct: 40,
      verticalDensityBoost: false,
      cleanIndustryRetrofit: false,
    });
  };

  const handleAskAI = () => {
    const prompt = `We are simulating a ${params.populationGrowthPct >= 0 ? "+" : ""}${
      params.populationGrowthPct
    }% population change in ${city.name} (from ${analytics.population.toLocaleString()} to ${sim.projectedPopulation.toLocaleString()} residents) with ${
      params.transitInvestmentPct
    }% transit investment, ${params.cleanEnergyPct}% renewable energy adoption, vertical upzoning=${
      params.verticalDensityBoost
    }, and clean industry retrofit=${
      params.cleanIndustryRetrofit
    }. Under this scenario, congestion reaches ${sim.congestionIndex}%, power gap is ${
      sim.powerGapMW
    } MW, hospital bed gap is ${sim.hospitalBedGap} beds, and green space drops to ${
      sim.greenSqmPerCapita
    } m²/capita. What phased urban zoning and infrastructure investments should we prioritize?`;
    onAskAIWithScenario(prompt);
  };

  const comparisonRows = [
    {
      metric: "Population",
      baseline: analytics.population.toLocaleString(),
      projected: sim.projectedPopulation.toLocaleString(),
      status:
        params.populationGrowthPct > 50 ? "High Growth Stress" : "Projected Cohort",
      isAlert: params.populationGrowthPct > 65,
    },
    {
      metric: "Power Grid Demand",
      baseline: `${analytics.infrastructure.powerDemandMW} MW`,
      projected: `${sim.powerDemandMW} MW`,
      status:
        sim.powerGapMW > 0
          ? `Deficit (+${sim.powerGapMW} MW needed)`
          : "Capacity Surplus",
      isAlert: sim.powerGapMW > 0,
    },
    {
      metric: "Potable Water Demand",
      baseline: `${analytics.infrastructure.waterDemandMLD} ML/d`,
      projected: `${sim.waterDemandMLD} ML/d`,
      status:
        sim.waterGapMLD > 0
          ? `Deficit (+${sim.waterGapMLD} ML/d needed)`
          : "Reservoir Sufficient",
      isAlert: sim.waterGapMLD > 0,
    },
    {
      metric: "Hospital Beds Required",
      baseline: `${analytics.infrastructure.hospitalBedsRequired} beds`,
      projected: `${sim.hospitalBedsRequired} beds`,
      status:
        sim.hospitalBedGap > 0
          ? `Shortfall (${sim.hospitalBedGap} beds)`
          : "Covered",
      isAlert: sim.hospitalBedGap > 0,
    },
    {
      metric: "School & Uni Seats",
      baseline: `${analytics.infrastructure.educationSeatsRequired.toLocaleString()} seats`,
      projected: `${sim.educationSeatsRequired.toLocaleString()} seats`,
      status:
        sim.educationSeatGap > 0
          ? `Shortfall (${sim.educationSeatGap.toLocaleString()} seats)`
          : "Covered",
      isAlert: sim.educationSeatGap > 0,
    },
    {
      metric: "Traffic Congestion",
      baseline: `${analytics.traffic.congestionIndex}% (${analytics.traffic.avgCommuteMinutes} min)`,
      projected: `${sim.congestionIndex}% (${sim.avgCommuteMinutes} min)`,
      status: sim.congestionIndex >= 65 ? "Severe Bottleneck" : "Manageable Flow",
      isAlert: sim.congestionIndex >= 65,
    },
    {
      metric: "Green Space / Capita",
      baseline: `${analytics.greenSpace.greenSqmPerCapita} m²`,
      projected: `${sim.greenSqmPerCapita} m²`,
      status:
        sim.greenSqmPerCapita < 9 ? "Below 9 m² WHO Floor" : "Meets WHO Standard",
      isAlert: sim.greenSqmPerCapita < 9,
    },
    {
      metric: "Annual Carbon Emissions",
      baseline: `${analytics.infrastructure.co2TonnesPerYear.toLocaleString()} tCO₂`,
      projected: `${sim.co2TonnesPerYear.toLocaleString()} tCO₂`,
      status:
        sim.co2TonnesPerYear < analytics.infrastructure.co2TonnesPerYear
          ? "Net Reduction"
          : "Emissions Increase",
      isAlert: sim.co2TonnesPerYear > analytics.infrastructure.co2TonnesPerYear * 1.25,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-sky-400">What-If Testing Tool</p>
          <h1 className="text-2xl font-bold text-white mt-0.5">
            City Growth & Infrastructure Simulation
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Move the sliders below to test what happens if more people move into {city.name} or if you add more public transit and clean energy.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/60 px-3 py-2 text-xs font-medium text-slate-200 hover:border-slate-500 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Sliders
          </button>
          <button
            type="button"
            onClick={handleAskAI}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-500 whitespace-nowrap shrink-0"
          >
            <Bot className="h-3.5 w-3.5" />
            Analyze Scenario with AI
          </button>
        </div>
      </div>

      {/* Controls + Required Land Expansion */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Controls Panel */}
        <section className="lg:col-span-5 rounded-xl border border-slate-800/80 bg-[#0d182d] p-5 space-y-5">
          <div>
            <div className="flex items-center justify-between text-sm font-medium text-white mb-2">
              <span>Hypothetical Population Growth</span>
              <span className="font-mono tabular-nums text-sky-400">
                {params.populationGrowthPct >= 0 ? "+" : ""}
                {params.populationGrowthPct}%
              </span>
            </div>
            <input
              type="range"
              min={-20}
              max={150}
              step={5}
              value={params.populationGrowthPct}
              onChange={(e) =>
                onChangeParams({
                  ...params,
                  populationGrowthPct: Number(e.target.value),
                })
              }
              className="w-full accent-blue-500 cursor-pointer"
            />
            <div className="flex justify-between text-[11px] text-slate-500 font-mono mt-1">
              <span>-20%</span>
              <span>Baseline (0%)</span>
              <span>+75%</span>
              <span>+150%</span>
            </div>

            <div className="flex flex-wrap gap-2 mt-3">
              {[
                { label: "5-Yr (+15%)", val: 15 },
                { label: "10-Yr (+35%)", val: 35 },
                { label: "20-Yr Boom (+75%)", val: 75 },
                { label: "Stress (+120%)", val: 120 },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() =>
                    onChangeParams({ ...params, populationGrowthPct: preset.val })
                  }
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    params.populationGrowthPct === preset.val
                      ? "bg-blue-600 text-white"
                      : "border border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-600"
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="border-t border-slate-800/80 pt-4">
            <div className="flex items-center justify-between text-sm font-medium text-white mb-2">
              <span>Public Transit Investment</span>
              <span className="font-mono tabular-nums text-sky-400">
                {params.transitInvestmentPct}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={params.transitInvestmentPct}
              onChange={(e) =>
                onChangeParams({
                  ...params,
                  transitInvestmentPct: Number(e.target.value),
                })
              }
              className="w-full accent-sky-500 cursor-pointer"
            />
          </div>

          <div className="border-t border-slate-800/80 pt-4">
            <div className="flex items-center justify-between text-sm font-medium text-white mb-2">
              <span>Renewable Microgrid Adoption</span>
              <span className="font-mono tabular-nums text-emerald-400">
                {params.cleanEnergyPct}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={params.cleanEnergyPct}
              onChange={(e) =>
                onChangeParams({
                  ...params,
                  cleanEnergyPct: Number(e.target.value),
                })
              }
              className="w-full accent-emerald-500 cursor-pointer"
            />
          </div>

          <div className="border-t border-slate-800/80 pt-4 space-y-3">
            <label className="flex items-start justify-between gap-3 cursor-pointer">
              <div>
                <div className="text-sm font-medium text-slate-100">
                  Compact Vertical Upzoning
                </div>
                <div className="text-xs text-slate-400">
                  Increases housing efficiency per hectare and reduces per-capita utility losses.
                </div>
              </div>
              <input
                type="checkbox"
                checked={params.verticalDensityBoost}
                onChange={(e) =>
                  onChangeParams({
                    ...params,
                    verticalDensityBoost: e.target.checked,
                  })
                }
                className="mt-1 h-4 w-4 accent-blue-600 rounded"
              />
            </label>

            <label className="flex items-start justify-between gap-3 cursor-pointer">
              <div>
                <div className="text-sm font-medium text-slate-100">
                  Clean-Tech Industrial Retrofit
                </div>
                <div className="text-xs text-slate-400">
                  Modernizes manufacturing districts to cut industrial CO₂ intensity by 18%.
                </div>
              </div>
              <input
                type="checkbox"
                checked={params.cleanIndustryRetrofit}
                onChange={(e) =>
                  onChangeParams({
                    ...params,
                    cleanIndustryRetrofit: e.target.checked,
                  })
                }
                className="mt-1 h-4 w-4 accent-emerald-600 rounded"
              />
            </label>
          </div>
        </section>

        {/* Baseline vs Projected Comparison Table */}
        <section className="lg:col-span-7 rounded-xl border border-slate-800/80 bg-[#0d182d] p-5 flex flex-col justify-between">
          <div>
            <h2 className="text-base font-semibold text-white">
              Baseline vs. Simulated Impact
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Projected demand deltas under current policy settings
            </p>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 text-xs text-slate-400">
                    <th className="py-2.5 pr-4 font-medium">Urban Metric</th>
                    <th className="py-2.5 px-3 font-medium text-right">Baseline</th>
                    <th className="py-2.5 px-3 font-medium text-right">Simulated</th>
                    <th className="py-2.5 pl-3 font-medium text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 text-xs">
                  {comparisonRows.map((row) => (
                    <tr key={row.metric} className="hover:bg-slate-900/40">
                      <td className="py-3 pr-4 font-medium text-slate-200">
                        {row.metric}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-400">
                        {row.baseline}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-white">
                        {row.projected}
                      </td>
                      <td
                        className={`py-3 pl-3 text-right font-medium ${
                          row.isAlert ? "text-amber-400" : "text-emerald-400"
                        }`}
                      >
                        {row.status}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Required Land & Facility Expansion Box */}
          <div className="mt-5 pt-4 border-t border-slate-800/80">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-semibold text-sky-400">
                Estimated Zoning Expansion Needed to Absorb Growth
              </span>
              <span className="text-xs text-slate-400 tabular-nums">
                Open map reserve: {analytics.openLandHectares} ha
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div className="rounded-lg border border-slate-800 bg-[#091222] p-3">
                <div className="text-[11px] text-slate-400">New Housing</div>
                <div className="text-base font-bold text-white font-mono tabular-nums mt-0.5">
                  +{sim.recommendedExpansion.residentialHa} ha
                </div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#091222] p-3">
                <div className="text-[11px] text-slate-400">New Parks</div>
                <div className="text-base font-bold text-emerald-400 font-mono tabular-nums mt-0.5">
                  +{sim.recommendedExpansion.parkHa} ha
                </div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#091222] p-3">
                <div className="text-[11px] text-slate-400">Transit Corridors</div>
                <div className="text-base font-bold text-sky-400 font-mono tabular-nums mt-0.5">
                  +{sim.recommendedExpansion.transitHa} ha
                </div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#091222] p-3">
                <div className="text-[11px] text-slate-400">Hospitals</div>
                <div className="text-base font-bold text-rose-400 font-mono tabular-nums mt-0.5">
                  +{sim.recommendedExpansion.hospitalUnits} hubs
                </div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#091222] p-3">
                <div className="text-[11px] text-slate-400">Schools / Uni</div>
                <div className="text-base font-bold text-indigo-400 font-mono tabular-nums mt-0.5">
                  +{sim.recommendedExpansion.schoolUnits} sites
                </div>
              </div>
            </div>

            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={handleAskAI}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-400 hover:text-sky-300"
              >
                Send scenario to AI City Planner for mitigation roadmap
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
