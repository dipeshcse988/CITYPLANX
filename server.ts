import "dotenv/config";
import express from "express";
import type { NextFunction, Request, Response } from "express";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
// Use low-latency Gemini Flash Lite model so interactive planning, optimization,
// and report requests complete well within Cloud Run / browser proxy timeouts.
const MODEL_ID = "gemini-3.5-flash-lite";

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured in environment secrets.");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });
}

async function runWithRetry<T>(
  operation: () => Promise<T>,
  timeoutMs = 28000,
  maxAttempts = 2
): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const result = await Promise.race<T>([
        operation(),
        new Promise<T>((_, reject) => {
          timer = setTimeout(
            () => reject(new Error("AI request took too long to respond.")),
            timeoutMs
          );
        }),
      ]);
      if (timer) clearTimeout(timer);
      return result;
    } catch (err) {
      if (timer) clearTimeout(timer);
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      // Do not retry auth or quota errors
      if (
        msg.includes("GEMINI_API_KEY") ||
        msg.includes("PERMISSION_DENIED") ||
        msg.includes("API_KEY_INVALID") ||
        msg.includes("403") ||
        msg.includes("429") ||
        msg.includes("RESOURCE_EXHAUSTED")
      ) {
        throw err;
      }
      if (attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, 350));
      }
    }
  }
  throw lastErr;
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const rawMessage = err instanceof Error ? err.message : String(err);
  if (rawMessage.includes("GEMINI_API_KEY")) {
    return {
      status: 503,
      message: "Gemini API key is not configured. Add GEMINI_API_KEY in Settings > Secrets.",
    };
  }
  if (
    rawMessage.includes("PERMISSION_DENIED") ||
    rawMessage.includes("API_KEY_INVALID") ||
    rawMessage.includes("403")
  ) {
    return {
      status: 403,
      message: "Gemini API key was rejected. Please verify your API key in Settings > Secrets.",
    };
  }
  if (rawMessage.includes("RESOURCE_EXHAUSTED") || rawMessage.includes("429")) {
    return {
      status: 429,
      message: "Gemini API quota exceeded. Please wait a moment and try again.",
    };
  }
  return {
    status: 500,
    message: rawMessage || "Failed to generate AI response.",
  };
}

function extractJsonObject<T>(rawText: string): T {
  const cleaned = rawText
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1)) as T;
    }
    throw new Error("AI response was not valid JSON. Please try again.");
  }
}

interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "2mb" }));

  // Ensure every /api response explicitly advertises JSON
  app.use("/api", (_req: Request, res: Response, next: NextFunction) => {
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    next();
  });

  app.get("/api/health", (_req: Request, res: Response) => {
    res.json({ ok: true, service: "city-planx", model: MODEL_ID });
  });

  app.post("/api/ai/plan", async (req: Request, res: Response) => {
    try {
      const { prompt, history, cityContext } = req.body as {
        prompt?: string;
        history?: ChatTurn[];
        cityContext?: Record<string, unknown>;
      };

      if (!prompt || typeof prompt !== "string" || !prompt.trim()) {
        res.status(400).json({ error: "A planning question or prompt is required." });
        return;
      }

      const ai = getAiClient();
      const systemInstruction = [
        "You are CITY PLANX, a friendly and practical urban planning assistant.",
        "Answer the user's exact question clearly in simple, everyday language using the city data provided.",
        "Keep responses concise and easy to scan (under 220 words) with short bullet points and specific district names or numbers.",
        "If the user describes a brand-new city layout they want built, summarize the plan briefly and remind them they can spin it in 3D or edit it in the 2D Map.",
      ].join(" ");

      const contextBanner = cityContext
        ? `CURRENT CITY (JSON): ${JSON.stringify(cityContext)}\n\n`
        : "";

      const turnHistory: Array<{
        type: "user_input" | "model_output";
        content: Array<{ type: "text"; text: string }>;
      }> = [];

      if (Array.isArray(history)) {
        for (const msg of history.slice(-6)) {
          if (!msg?.content) continue;
          turnHistory.push({
            type: msg.role === "assistant" ? "model_output" : "user_input",
            content: [{ type: "text", text: msg.content }],
          });
        }
      }

      const userPromptText = `${contextBanner}PLANNER QUESTION:\n${prompt.trim()}`;

      const inputPayload =
        turnHistory.length > 0
          ? [
              ...turnHistory,
              {
                type: "user_input" as const,
                content: [{ type: "text" as const, text: userPromptText }],
              },
            ]
          : userPromptText;

      const interaction = await runWithRetry(() =>
        ai.interactions.create({
          model: MODEL_ID,
          input: inputPayload,
          system_instruction: systemInstruction,
          generation_config: { thinking_level: "minimal" },
          store: false,
        })
      );

      const reply = interaction.output_text?.trim();
      if (!reply) {
        res.status(502).json({ error: "Gemini returned an empty response." });
        return;
      }

      res.json({ reply });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post("/api/ai/optimize", async (req: Request, res: Response) => {
    try {
      const { cityContext, focusArea } = req.body as {
        cityContext?: Record<string, unknown>;
        focusArea?: string;
      };

      if (!cityContext) {
        res.status(400).json({ error: "City layout context is required." });
        return;
      }

      const ai = getAiClient();
      const interaction = await runWithRetry(() =>
        ai.interactions.create({
          model: MODEL_ID,
          input: `Analyze this smart city layout and produce 4 targeted spatial and infrastructure optimization proposals${
            focusArea ? ` focused on ${focusArea}` : ""
          }.\n\nCITY DATA: ${JSON.stringify(cityContext)}`,
          system_instruction:
            "You are an expert urban spatial planner. Return strictly valid JSON matching the requested schema. Reference actual zone names and measured shortfalls from the city data.",
          generation_config: { thinking_level: "minimal" },
          store: false,
          response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              summary: {
                type: "string",
                description: "2-sentence spatial diagnostic summary of the current layout.",
              },
              recommendations: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    title: { type: "string" },
                    category: {
                      type: "string",
                      enum: ["Zoning", "Mobility", "Sustainability", "Infrastructure"],
                    },
                    priority: {
                      type: "string",
                      enum: ["Critical", "High", "Moderate"],
                    },
                    rationale: { type: "string" },
                    expectedImpact: { type: "string" },
                    suggestedZoneType: {
                      type: "string",
                      enum: [
                        "residential",
                        "commercial",
                        "industrial",
                        "education",
                        "hospital",
                        "park",
                        "transport",
                        "water",
                      ],
                    },
                    suggestedDensity: {
                      type: "string",
                      enum: ["low", "medium", "high"],
                    },
                    preferredW: { type: "integer" },
                    preferredH: { type: "integer" },
                  },
                  required: [
                    "title",
                    "category",
                    "priority",
                    "rationale",
                    "expectedImpact",
                    "suggestedZoneType",
                  ],
                },
              },
            },
            required: ["summary", "recommendations"],
          },
        },
        })
      );

      const raw = interaction.output_text?.trim();
      if (!raw) {
        res.status(502).json({ error: "Empty optimization payload received from Gemini." });
        return;
      }

      const parsed = extractJsonObject<{
        summary?: string;
        recommendations?: unknown[];
      }>(raw);

      if (!parsed || !Array.isArray(parsed.recommendations)) {
        res.status(502).json({ error: "Gemini returned an invalid optimization format." });
        return;
      }

      res.json(parsed);
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post("/api/ai/generate-layout", async (req: Request, res: Response) => {
    try {
      const { prompt, cityName, focusArea, populationTarget, layoutMode, currentCityContext } = req.body as {
        prompt?: string;
        cityName?: string;
        focusArea?: string;
        populationTarget?: number;
        layoutMode?: "2d" | "3d";
        currentCityContext?: Record<string, unknown>;
      };

      const trimmedPrompt = typeof prompt === "string" ? prompt.trim() : "";
      if (!trimmedPrompt && !focusArea) {
        res.status(400).json({ error: "Please provide a city design prompt or focus area." });
        return;
      }

      const lowerPrompt = trimmedPrompt.toLowerCase();
      const forbidIndustrial =
        /\b(no|without|zero|avoid|exclude|ban|don't include|do not include)\s+(any\s+)?(industrial|industr\w*|factor(y|ies)|warehouse\w*|pollution|heavy\s+industry)\b/.test(
          lowerPrompt
        );
      const forbidWater =
        /\b(no|without|zero|avoid|exclude|don't include|do not include)\s+(any\s+)?(water|river|lake|canal|harbor|ocean|coast|sea|pond)\b/.test(
          lowerPrompt
        );
      const forbidCommercial =
        /\b(no|without|zero|avoid|exclude|don't include|do not include)\s+(any\s+)?(commercial|offices?|skyscrapers?|shops?|mall\w*)\b/.test(
          lowerPrompt
        );

      const GRID_COLS = 24;
      const GRID_ROWS = 16;
      const rawPop =
        populationTarget !== undefined && populationTarget !== null && populationTarget !== "" as unknown as number
          ? Number(populationTarget)
          : 40000;

      if (!Number.isFinite(rawPop) || Math.floor(rawPop) <= 100) {
        res.status(400).json({
          error: "Please enter a population greater than 100 people (for example, 150 for a small village or 40,000 for a city).",
        });
        return;
      }

      const targetPop = Math.round(rawPop);
      const settlementType =
        targetPop <= 2500
          ? "village"
          : targetPop <= 15000
          ? "small town"
          : targetPop <= 90000
          ? "city"
          : "large metro city";

      const scaleGuidelines =
        targetPop <= 2500
          ? [
              `- This is a SMALL VILLAGE (${targetPop.toLocaleString()} people). Do NOT build giant skyscrapers or huge city slabs.`,
              "- Residential: 1 to 3 small LOW-density neighborhood clusters (2-6 ha total, e.g. 2x2 or 2x1).",
              forbidCommercial ? "" : "- Commercial: 1 tiny village market/shop square (1x2 or 2x2, low density).",
              forbidIndustrial ? "" : "- Industrial: optional 1 small workshop/farm zone (2x2, low density) only if appropriate.",
              "- Parks / Green: 3 to 5 generous open parks, meadows, or community greens surrounding the village.",
              "- Education: 1 small village school (1x2 or 2x2).",
              "- Hospital: 1 small village clinic (1x1 or 2x1).",
              "- Transport: 1 to 2 simple local road spines (width 1).",
              forbidWater ? "" : "- Water: 1 small pond, stream, or canal if fitting the prompt.",
            ]
          : targetPop <= 15000
          ? [
              `- This is a ${settlementType.toUpperCase()} (${targetPop.toLocaleString()} people). Keep buildings mostly low-to-medium rise.`,
              `- Residential: roughly ${Math.max(12, Math.min(40, Math.round(targetPop / 280)))} ha split into 2-3 cozy low/medium density neighborhoods.`,
              forbidCommercial ? "" : "- Commercial: 1 town center plaza (4-8 ha, medium density).",
              forbidIndustrial ? "" : "- Industrial: 1 light clean-tech/workshop zone (4-6 ha) buffered from homes.",
              "- Parks: 3 to 4 parks distributed near homes (24-44 ha total).",
              "- Education: 1 to 2 schools (2-4 ha each).",
              "- Hospital: 1 small community hospital (2x2 max).",
              "- Transport: 1 to 2 straight road/rail spines (width 1).",
              forbidWater ? "" : "- Water: 1 river, lake, or harbor (12-28 ha) if fitting the prompt.",
            ]
          : targetPop <= 90000
          ? [
              `- Residential area roughly ${Math.max(36, Math.min(115, Math.round(targetPop / 360)))} ha split into 3-4 neighborhoods with mixed low/medium/high density.`,
              forbidCommercial ? "" : "- 1 to 2 commercial hubs (8-16 ha each) near transit.",
              forbidIndustrial ? "" : "- 1 to 2 industrial zones (6-12 ha each) buffered away from housing by parks or commercial zones.",
              "- 3 to 4 parks distributed near housing (30-56 ha total).",
              "- 1 to 2 education campuses (4-6 ha each) near housing.",
              "- 1 to 2 small hospital zones (strictly 2x2 = 4 ha max each) spaced apart.",
              "- 1 to 3 crisp straight road/rail spines (width 1-2) connecting districts.",
              forbidWater ? "" : "- 1 to 2 water bodies (river, lake, or harbor, 16-44 ha total).",
            ]
          : [
              `- This is a LARGE METRO CITY (${targetPop.toLocaleString()} people). Use mostly HIGH-density towers and compact vertical design so it feels like a thriving metropolis.`,
              "- Residential: 4 to 5 HIGH-density residential districts (90-130 ha total) with tall towers.",
              forbidCommercial ? "" : "- 2 to 3 HIGH-density skyscraper downtown hubs (16-28 ha each) centered at transit crossings.",
              forbidIndustrial ? "" : "- 1 to 2 compact logistics/tech zones (8-14 ha each) on outer edges buffered from housing.",
              "- 3 to 4 urban parks (24-42 ha total) between tower clusters.",
              "- 2 education/university campuses (4-6 ha each).",
              "- 2 to 3 hospital zones (2x2 each) distributed for city-wide coverage.",
              "- 2 to 3 wide rapid-transit/road spines (width 1-2) crossing the city.",
              forbidWater ? "" : "- 1 waterfront/river (16-36 ha) if fitting the prompt.",
            ];

      const layoutInstruction = [
        `Design a complete, non-overlapping ${layoutMode === "3d" ? "3D" : "2D"} ${settlementType} layout on a ${GRID_COLS}x${GRID_ROWS} grid (x in 0..${GRID_COLS - 1}, y in 0..${GRID_ROWS - 1}, w >= 1, h >= 1, x + w <= ${GRID_COLS}, y + h <= ${GRID_ROWS}).`,
        "RULE #1 — FOLLOW THE USER'S PROMPT LITERALLY (HIGHEST PRIORITY):",
        trimmedPrompt
          ? `USER DESIGN BRIEF: "${trimmedPrompt}"`
          : `USER DESIGN BRIEF: Create a balanced, livable ${settlementType}.`,
        "- Honor every specific request in the user's brief: exact counts (e.g. '3 parks', '1 hospital', '2 schools'), locations (e.g. 'river on the south', 'central park', 'housing on the west'), building height/density ('tall skyscrapers' -> high density, 'cozy/village/suburban' -> low density), and custom names/themes (e.g. map 'university'->education, 'mall/downtown/office/tower'->commercial, 'farm/solar/tech/factory'->industrial, 'lake/river/bay/harbor'->water, 'highway/rail/metro/road/airport'->transport, 'stadium/plaza/forest/garden'->park, 'clinic/medical'->hospital).",
        forbidIndustrial ? "- STRICT EXCLUSION: Do NOT include ANY 'industrial' zones." : "",
        forbidWater ? "- STRICT EXCLUSION: Do NOT include ANY 'water' zones." : "",
        forbidCommercial ? "- STRICT EXCLUSION: Do NOT include ANY 'commercial' zones." : "",
        "- ZERO overlapping zones — verify every rectangle's x, y, w, h carefully.",
        `SCALE GUIDELINES FOR ${settlementType.toUpperCase()} (~${targetPop.toLocaleString()} PEOPLE; override if user prompt says otherwise):`,
        ...scaleGuidelines,
        "- Keep district names realistic and directly inspired by the user's prompt.",
        cityName ? `Name: ${cityName}` : "",
        focusArea ? `Theme / focus: ${focusArea}` : "",
        `Exact target population: ${targetPop.toLocaleString()} people`,
        currentCityContext
          ? `Reference context:\n${JSON.stringify(currentCityContext).slice(0, 800)}`
          : "",
      ]
        .filter(Boolean)
        .join("\n");

      const ai = getAiClient();
      const requestSchema = {
        type: "object",
        properties: {
          name: { type: "string" },
          region: { type: "string" },
          description: { type: "string" },
          zones: {
            type: "array",
            items: {
              type: "object",
              properties: {
                name: { type: "string" },
                type: {
                  type: "string",
                  enum: [
                    "residential",
                    "commercial",
                    "industrial",
                    "education",
                    "hospital",
                    "park",
                    "transport",
                    "water",
                  ],
                },
                x: { type: "integer" },
                y: { type: "integer" },
                w: { type: "integer" },
                h: { type: "integer" },
                density: {
                  type: "string",
                  enum: ["low", "medium", "high"],
                },
                notes: { type: "string" },
              },
              required: ["name", "type", "x", "y", "w", "h", "density"],
            },
          },
        },
        required: ["name", "region", "description", "zones"],
      };

      const callGenerate = async () =>
        runWithRetry(
          () =>
            ai.interactions.create({
              model: MODEL_ID,
              input: layoutInstruction,
              system_instruction:
                "You are a master urban architect generating complete 24x16 grid city masterplans that strictly follow the user's prompt. Return strictly valid JSON with non-overlapping integer grid coordinates.",
              generation_config: { thinking_level: "minimal" },
              store: false,
              response_format: {
                type: "text",
                mime_type: "application/json",
                schema: requestSchema,
              },
            }),
          28000,
          2
        );

      interface RawGeneratedLayout {
        name?: string;
        region?: string;
        description?: string;
        zones?: Array<{
          name?: string;
          type?: string;
          x?: number;
          y?: number;
          w?: number;
          h?: number;
          density?: string;
          notes?: string;
        }>;
      }

      let parsed: RawGeneratedLayout | null = null;

      let lastParseErr: unknown = null;
      for (let attempt = 0; attempt < 2; attempt++) {
        const interaction = await callGenerate();
        const raw = interaction.output_text?.trim();
        if (!raw) {
          lastParseErr = new Error("Gemini returned an empty city layout.");
          continue;
        }
        try {
          const candidate = extractJsonObject<RawGeneratedLayout>(raw);
          if (candidate && Array.isArray(candidate.zones) && candidate.zones.length > 0) {
            parsed = candidate;
            break;
          }
          lastParseErr = new Error("Gemini returned no zones for this layout.");
        } catch (err) {
          lastParseErr = err;
        }
      }

      if (!parsed || !Array.isArray(parsed.zones) || parsed.zones.length === 0) {
        throw lastParseErr instanceof Error
          ? lastParseErr
          : new Error("Failed to generate a valid layout for your prompt.");
      }

      const allowedTypes = new Set([
        "residential",
        "commercial",
        "industrial",
        "education",
        "hospital",
        "park",
        "transport",
        "water",
      ]);
      const allowedDensity = new Set(["low", "medium", "high"]);

      type SafeZone = {
        id: string;
        name: string;
        type: string;
        x: number;
        y: number;
        w: number;
        h: number;
        density: string;
        notes: string;
      };

      const overlaps = (a: SafeZone, b: { x: number; y: number; w: number; h: number }) =>
        a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

      const findOpen = (existing: SafeZone[], prefW: number, prefH: number) => {
        const tries: Array<[number, number]> = [
          [prefW, prefH],
          [prefH, prefW],
          [Math.max(1, Math.min(4, prefW)), Math.max(1, Math.min(3, prefH))],
          [3, 2],
          [2, 2],
          [2, 1],
          [1, 2],
          [1, 1],
        ];
        for (const [tw, th] of tries) {
          if (tw > GRID_COLS || th > GRID_ROWS) continue;
          for (let yy = 0; yy <= GRID_ROWS - th; yy++) {
            for (let xx = 0; xx <= GRID_COLS - tw; xx++) {
              const cand = { x: xx, y: yy, w: tw, h: th };
              if (!existing.some((z) => overlaps(z, cand))) {
                return cand;
              }
            }
          }
        }
        return null;
      };

      const sanitizedZones: SafeZone[] = [];
      parsed.zones.slice(0, 30).forEach((rz, idx) => {
        const rawType = String(rz.type);
        const type = allowedTypes.has(rawType) ? rawType : "residential";

        // Enforce unambiguous user exclusions
        if (forbidIndustrial && type === "industrial") return;
        if (forbidWater && type === "water") return;
        if (forbidCommercial && type === "commercial") return;

        const density = allowedDensity.has(String(rz.density))
          ? String(rz.density)
          : type === "park" || type === "water"
          ? "low"
          : "medium";
        const w = Math.max(1, Math.min(GRID_COLS, Math.round(Number(rz.w) || 2)));
        const h = Math.max(1, Math.min(GRID_ROWS, Math.round(Number(rz.h) || 2)));
        const x = Math.max(0, Math.min(GRID_COLS - w, Math.round(Number(rz.x) || 0)));
        const y = Math.max(0, Math.min(GRID_ROWS - h, Math.round(Number(rz.y) || 0)));

        let rect: { x: number; y: number; w: number; h: number } | null = { x, y, w, h };
        if (sanitizedZones.some((z) => overlaps(z, rect!))) {
          rect = findOpen(sanitizedZones, w, h);
        }
        if (!rect) return;

        sanitizedZones.push({
          id: `plan-${Date.now()}-${idx + 1}`,
          name: (rz.name || `${type} Zone ${idx + 1}`).toString().trim().slice(0, 42),
          type,
          x: rect.x,
          y: rect.y,
          w: rect.w,
          h: rect.h,
          density,
          notes: (rz.notes || "").toString().trim().slice(0, 180),
        });
      });

      if (sanitizedZones.length === 0) {
        res.status(502).json({ error: "Generated zones could not fit onto the 24x16 grid. Please try a simpler prompt." });
        return;
      }

      res.json({
        name: (cityName || parsed.name || "Planned Smart City").toString().trim().slice(0, 50),
        region: (parsed.region || "Custom Masterplan Grid").toString().trim().slice(0, 50),
        description: (parsed.description || trimmedPrompt || "AI-generated urban masterplan.")
          .toString()
          .trim()
          .slice(0, 260),
        gridCols: GRID_COLS,
        gridRows: GRID_ROWS,
        cellSizeMeters: 100,
        zones: sanitizedZones,
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post("/api/ai/report", async (req: Request, res: Response) => {
    try {
      const { cityContext, simulationContext } = req.body as {
        cityContext?: Record<string, unknown>;
        simulationContext?: Record<string, unknown>;
      };

      if (!cityContext) {
        res.status(400).json({ error: "City context is required to generate a planning report." });
        return;
      }

      const ai = getAiClient();
      const interaction = await runWithRetry(() =>
        ai.interactions.create({
          model: MODEL_ID,
          input: `Generate a formal urban masterplan assessment report for the following city state and growth projection.\n\nCURRENT CITY: ${JSON.stringify(
            cityContext
          )}\n\nGROWTH SIMULATION: ${JSON.stringify(simulationContext ?? {})}`,
          system_instruction:
            "You are the Chief Urban Planner preparing a formal smart city assessment report. Ground every finding in the exact metrics supplied. Return strictly valid JSON.",
          generation_config: { thinking_level: "minimal" },
          store: false,
          response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              reportTitle: { type: "string" },
              executiveSummary: { type: "string" },
              keyStrengths: {
                type: "array",
                items: { type: "string" },
              },
              criticalRisks: {
                type: "array",
                items: { type: "string" },
              },
              infrastructureOutlook: { type: "string" },
              mobilityAndTrafficStrategy: { type: "string" },
              sustainabilityRecommendations: {
                type: "array",
                items: { type: "string" },
              },
              actionPlan: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    phase: { type: "string" },
                    initiative: { type: "string" },
                    targetOutcome: { type: "string" },
                  },
                  required: ["phase", "initiative", "targetOutcome"],
                },
              },
            },
            required: [
              "reportTitle",
              "executiveSummary",
              "keyStrengths",
              "criticalRisks",
              "infrastructureOutlook",
              "mobilityAndTrafficStrategy",
              "sustainabilityRecommendations",
              "actionPlan",
            ],
          },
        },
        })
      );

      const raw = interaction.output_text?.trim();
      if (!raw) {
        res.status(502).json({ error: "Empty report payload received from Gemini." });
        return;
      }

      const parsed = extractJsonObject<Record<string, unknown>>(raw);
      res.json(parsed);
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Catch-all for unknown /api routes so they never fall through to HTML SPA fallback
  app.use("/api", (_req: Request, res: Response) => {
    res.status(404).json({ error: "API endpoint not found." });
  });

  // JSON error handler for Express middleware errors (e.g. malformed JSON body, 413 payload)
  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (req.path.startsWith("/api")) {
      const status =
        typeof (err as { status?: number })?.status === "number"
          ? (err as { status: number }).status
          : 500;
      const message =
        err instanceof Error ? err.message : "Unexpected backend server error.";
      res.status(status).json({ error: message });
      return;
    }
    next(err);
  });

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`CITY PLANX server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start CITY PLANX server:", err);
  process.exit(1);
});
