import React, { useState } from "react";
import { AlertCircle, Download, FileText, Printer, Sparkles } from "lucide-react";
import { simulateCityGrowth } from "../utils/cityAnalytics";
import { postJson } from "../utils/apiClient";
import type { CityAnalytics, CityProject, SimulationParams } from "../types/city";

interface GeneratedReport {
  reportTitle: string;
  executiveSummary: string;
  keyStrengths: string[];
  criticalRisks: string[];
  infrastructureOutlook: string;
  mobilityAndTrafficStrategy: string;
  sustainabilityRecommendations: string[];
  actionPlan: Array<{
    phase: string;
    initiative: string;
    targetOutcome: string;
  }>;
}

interface ReportsViewProps {
  city: CityProject;
  analytics: CityAnalytics;
  simulationParams: SimulationParams;
}

export const ReportsView: React.FC<ReportsViewProps> = ({
  city,
  analytics,
  simulationParams,
}) => {
  const [report, setReport] = useState<GeneratedReport | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sim = simulateCityGrowth(analytics, simulationParams);

  const handleGenerateReport = async () => {
    setIsGenerating(true);
    setError(null);
    try {
      const data = await postJson<GeneratedReport>("/api/ai/report", {
        cityContext: {
          name: city.name,
          region: city.region,
          description: city.description,
          totalGridHectares: analytics.totalGridHectares,
          developedHectares: analytics.developedHectares,
          population: analytics.population,
          jobs: analytics.jobs,
          greenSpace: analytics.greenSpace,
          infrastructure: analytics.infrastructure,
          traffic: analytics.traffic,
          landUse: analytics.landUse,
          alerts: analytics.alerts,
        },
        simulationContext: {
          params: simulationParams,
          projected: sim,
        },
      });
      setReport(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to generate report.");
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDownloadMarkdown = () => {
    const lines: string[] = [
      `# ${report ? report.reportTitle : `${city.name} Urban Planning Report`}`,
      `Region: ${city.region}`,
      `Generated: ${new Date().toLocaleDateString()}`,
      "",
      "## Baseline City Metrics",
      `- Population: ${analytics.population.toLocaleString()}`,
      `- Employment: ${analytics.jobs.toLocaleString()} jobs`,
      `- Developed Footprint: ${analytics.developedHectares} / ${analytics.totalGridHectares} ha`,
      `- Green Space per Capita: ${analytics.greenSpace.greenSqmPerCapita} m² (${analytics.greenSpace.parkHectares} ha total)`,
      `- Peak Traffic Congestion: ${analytics.traffic.congestionIndex}% (${analytics.traffic.avgCommuteMinutes} min avg commute)`,
      `- Power Demand / Capacity: ${analytics.infrastructure.powerDemandMW} MW / ${analytics.infrastructure.powerCapacityMW} MW`,
      `- Water Demand / Supply: ${analytics.infrastructure.waterDemandMLD} MLD / ${analytics.infrastructure.waterSupplyMLD} MLD`,
      `- Hospital Beds Required / Available: ${analytics.infrastructure.hospitalBedsRequired} / ${analytics.infrastructure.hospitalBedsAvailable}`,
      "",
    ];

    if (report) {
      lines.push(
        "## Executive Summary",
        report.executiveSummary,
        "",
        "## Key Strengths",
        ...report.keyStrengths.map((s) => `- ${s}`),
        "",
        "## Critical Risks & Bottlenecks",
        ...report.criticalRisks.map((r) => `- ${r}`),
        "",
        "## Infrastructure Outlook",
        report.infrastructureOutlook,
        "",
        "## Mobility & Traffic Strategy",
        report.mobilityAndTrafficStrategy,
        "",
        "## Sustainability Recommendations",
        ...report.sustainabilityRecommendations.map((s) => `- ${s}`),
        "",
        "## Phased Action Plan",
        ...report.actionPlan.map(
          (a) => `- **${a.phase}**: ${a.initiative} — *Target:* ${a.targetOutcome}`
        )
      );
    }

    const blob = new Blob([lines.join("\n")], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${city.id}-planning-report.md`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 no-print">
        <div>
          <p className="text-xs font-medium text-sky-400">Ready-to-Share Summary</p>
          <h1 className="text-2xl font-bold text-white mt-0.5">
            City Planning Report Generator
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Create a clear, printable report with your city's key numbers and helpful AI suggestions to improve it.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleGenerateReport}
            disabled={isGenerating}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-500 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {isGenerating ? "Generating AI Report…" : "Generate AI Report"}
          </button>
          <button
            type="button"
            onClick={handleDownloadMarkdown}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/70 px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-slate-500 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Export Markdown
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/70 px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-slate-500 whitespace-nowrap shrink-0"
          >
            <Printer className="h-3.5 w-3.5" />
            Print / PDF
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-rose-300 no-print">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Printable Report Document */}
      <article className="rounded-xl border border-slate-800/80 bg-[#0d182d] p-6 sm:p-8 space-y-8 print-surface">
        {/* Document Header */}
        <header className="border-b border-slate-800/80 pb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <div className="text-xs font-medium text-sky-400">
              CITY PLANX Masterplan Dossier · {city.region}
            </div>
            <h2 className="text-2xl font-bold text-white mt-1">
              {report ? report.reportTitle : `${city.name} Urban Assessment`}
            </h2>
          </div>
          <div className="text-xs text-slate-400 font-mono tabular-nums text-left sm:text-right">
            <div>Zones: {city.zones.length}</div>
            <div>Growth Scenario: {simulationParams.populationGrowthPct >= 0 ? "+" : ""}{simulationParams.populationGrowthPct}%</div>
          </div>
        </header>

        {/* Quantitative Snapshot Grid */}
        <section>
          <h3 className="text-sm font-semibold text-white mb-3">
            01. Quantitative City Profile
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="rounded-lg border border-slate-800/80 bg-[#091222] p-3.5">
              <div className="text-xs text-slate-400">Residents</div>
              <div className="text-lg font-bold text-white font-mono tabular-nums mt-0.5">
                {analytics.population.toLocaleString()}
              </div>
            </div>
            <div className="rounded-lg border border-slate-800/80 bg-[#091222] p-3.5">
              <div className="text-xs text-slate-400">Employment Base</div>
              <div className="text-lg font-bold text-white font-mono tabular-nums mt-0.5">
                {analytics.jobs.toLocaleString()}
              </div>
            </div>
            <div className="rounded-lg border border-slate-800/80 bg-[#091222] p-3.5">
              <div className="text-xs text-slate-400">Green / Capita</div>
              <div className="text-lg font-bold text-white font-mono tabular-nums mt-0.5">
                {analytics.greenSpace.greenSqmPerCapita} m²
              </div>
            </div>
            <div className="rounded-lg border border-slate-800/80 bg-[#091222] p-3.5">
              <div className="text-xs text-slate-400">Congestion Index</div>
              <div className="text-lg font-bold text-white font-mono tabular-nums mt-0.5">
                {analytics.traffic.congestionIndex}%
              </div>
            </div>
          </div>
        </section>

        {/* AI Executive Narrative or Prompt to Generate */}
        {isGenerating && (
          <section className="space-y-3 py-6">
            <div className="h-5 w-1/3 bg-slate-800 rounded animate-pulse" />
            <div className="h-20 w-full bg-slate-900 rounded animate-pulse" />
            <div className="h-20 w-full bg-slate-900 rounded animate-pulse" />
          </section>
        )}

        {!report && !isGenerating && (
          <section className="rounded-lg border border-dashed border-slate-800 p-8 text-center">
            <FileText className="h-8 w-8 text-slate-600 mx-auto mb-3" />
            <h3 className="text-sm font-semibold text-slate-200">
              Ready to synthesize AI recommendations
            </h3>
            <p className="text-xs text-slate-400 max-w-md mx-auto mt-1">
              Click "Generate AI Report" above to have Gemini AI analyze your current map layout, spatial alerts, and growth simulation parameters into a structured masterplan brief.
            </p>
          </section>
        )}

        {report && !isGenerating && (
          <>
            <section>
              <h3 className="text-sm font-semibold text-white mb-2">
                02. Executive Summary
              </h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                {report.executiveSummary}
              </p>
            </section>

            <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <h3 className="text-sm font-semibold text-emerald-400 mb-2">
                  03. Structural Strengths
                </h3>
                <ul className="space-y-2 text-sm text-slate-300">
                  {report.keyStrengths.map((item, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="mt-2 h-1.5 w-1.5 rounded-full bg-emerald-400 shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <h3 className="text-sm font-semibold text-amber-400 mb-2">
                  04. Critical Risks & Bottlenecks
                </h3>
                <ul className="space-y-2 text-sm text-slate-300">
                  {report.criticalRisks.map((item, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="mt-2 h-1.5 w-1.5 rounded-full bg-amber-400 shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </section>

            <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <h3 className="text-sm font-semibold text-white mb-2">
                  05. Infrastructure Outlook
                </h3>
                <p className="text-sm text-slate-300 leading-relaxed">
                  {report.infrastructureOutlook}
                </p>
              </div>
              <div>
                <h3 className="text-sm font-semibold text-white mb-2">
                  06. Mobility & Traffic Strategy
                </h3>
                <p className="text-sm text-slate-300 leading-relaxed">
                  {report.mobilityAndTrafficStrategy}
                </p>
              </div>
            </section>

            <section>
              <h3 className="text-sm font-semibold text-white mb-2">
                07. Sustainability Recommendations
              </h3>
              <ul className="space-y-2 text-sm text-slate-300">
                {report.sustainabilityRecommendations.map((item, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="mt-2 h-1.5 w-1.5 rounded-full bg-sky-400 shrink-0" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </section>

            <section>
              <h3 className="text-sm font-semibold text-white mb-3">
                08. Phased Implementation Roadmap
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-800 text-xs text-slate-400">
                      <th className="py-2.5 pr-4 font-medium">Phase</th>
                      <th className="py-2.5 px-4 font-medium">Strategic Initiative</th>
                      <th className="py-2.5 pl-4 font-medium">Target Outcome</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70 text-xs text-slate-200">
                    {report.actionPlan.map((step, i) => (
                      <tr key={i}>
                        <td className="py-3 pr-4 font-semibold text-sky-400 whitespace-nowrap">
                          {step.phase}
                        </td>
                        <td className="py-3 px-4">{step.initiative}</td>
                        <td className="py-3 pl-4 text-slate-300">{step.targetOutcome}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </article>
    </div>
  );
};
