import dns from "node:dns";
import { GoogleGenAI } from "@google/genai";
import { buildExactNcertChapterBlock } from "@/data/ncertChapters";
import { getSyllabusPromptBlock } from "@/data/syllabus";
import {
  compileMathExpression,
  formatNumericTick,
  normalizeMathExpression,
  shouldUsePiTicks,
} from "@/lib/graphEngine";
import { validateInscribedTriangleRectangle } from "@/lib/geometryOptimizerGuard";
import { validateMathSolution } from "@/lib/mathEval";
import {
  auditOptimizationExtremumProof,
  classifyGeminiTransportError,
  deriveGeometryDiagramLabels,
  executeWithTransient503Backoff,
  TRANSIENT_503_COOLDOWN_MS,
} from "@/lib/mathLessonReliability";
import { analyzeProblem, type ProblemGuardResult } from "@/lib/problemGuard";
import {
  LessonPlanSchema,
  LessonRoadmapSchema,
  LessonStepSchema,
  LessonWrapupSchema,
  type DoubtRequest,
  type LessonBeat,
  type LessonPacingTier,
  type LessonPlan,
  type LessonRoadmap,
  type LessonStep,
  type LessonWrapup,
  type LinearConstraint,
  type LinearProgramSpec,
  type TeachRequest,
  type TeachStepRequest,
  type TeachWrapupRequest,
} from "@/types/lesson";

// Fix silent IPv6 fetch stalls on Windows / Node 20-24
try {
  dns.setDefaultResultOrder("ipv4first");
} catch {
  // ignore in non-Node runtimes
}

export class GeminiServiceError extends Error {
  status: number;
  code:
    | "MISSING_API_KEY"
    | "RATE_LIMITED"
    | "AUTH_ERROR"
    | "INVALID_AI_OUTPUT"
    | "UPSTREAM_ERROR";

  constructor(
    code: GeminiServiceError["code"],
    status: number,
    message: string
  ) {
    super(message);
    this.name = "GeminiServiceError";
    this.code = code;
    this.status = status;
  }
}

interface CachedDoubtEntry {
  answer: string;
  quickTip: string | null;
  model: string;
  expiresAt: number;
}

const globalForGemini = globalThis as typeof globalThis & {
  __cracklyModelCooldown?: Map<string, number>;
  __cracklyNoThinkingModels?: Set<string>;
  __cracklyDoubtCache?: Map<string, CachedDoubtEntry>;
  __cracklyAiClient?: { key: string; client: GoogleGenAI };
};

const modelCooldownUntil =
  globalForGemini.__cracklyModelCooldown ?? new Map<string, number>();
globalForGemini.__cracklyModelCooldown = modelCooldownUntil;

const noThinkingModels =
  globalForGemini.__cracklyNoThinkingModels ?? new Set<string>();
globalForGemini.__cracklyNoThinkingModels = noThinkingModels;

const doubtCache =
  globalForGemini.__cracklyDoubtCache ?? new Map<string, CachedDoubtEntry>();
globalForGemini.__cracklyDoubtCache = doubtCache;

const DEFAULT_COOLDOWN_MS = 60_000;
const NOT_FOUND_COOLDOWN_MS = 10 * 60_000;
const DOUBT_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const DOUBT_CACHE_MAX = 300;

const UNIVERSAL_MATH_VISUAL_INSTRUCTION = [
  "UNIVERSAL MATH VISUAL & DIAGRAM INSTRUCTION:",
  "- Independent Diagram Requirement Analysis: Decide independently for every math topic (Algebra, Trigonometry, Calculus, Application of Derivatives, Integration, Differential Equations, Coordinate Geometry, Probability, Statistics, Matrices and Determinants, Vectors, Three-Dimensional Geometry, Linear Programming) whether a visual (function_plot, linear_program, or clean textbook diagram) genuinely aids understanding. Never emit decorative visuals.",
  "- Mathematical Accuracy First: Axes, intercepts, curve direction, key points, variables, angles, and boundaries must match the exact equations with zero silent assumptions. Never present an approximate sketch as an exact scale plot. If mathematical accuracy cannot be guaranteed or the problem is unbounded_or_ill_posed, omit the visual (visualSpec: null, needsDiagram: false).",
  "- Structured Visual Explanation (in the lesson's language, e.g., Hinglish): Whenever visualSpec or needsDiagram is used, populate visualSpec.caption (and/or diagramLabels + the relevant step's diagramFocus) concisely covering: (a) what the visual represents, (b) key components and mathematical meaning of labels, (c) how it helps solve the problem, and (d) the key takeaway for the student.",
  "- Complete Consistency: Keep visual labels, equations, and written step-by-step derivations strictly consistent.",
].join("\n");

const GEOMETRY_OPTIMIZATION_PROTOCOL = [
  "GEOMETRY & COORDINATE OPTIMIZATION PROTOCOL (MANDATORY BEFORE DIFFERENTIATING):",
  "Follow this strict sequence for every geometry/coordinate optimization problem:",
  "1. Identify the exact geometric configuration and coordinates of all relevant vertices/boundaries.",
  "2. Define every variable unambiguously (NEVER reuse the same symbol x for both a global coordinate X and a local offset/half-width x).",
  "3. If using symmetry about a vertical axis X = X_mid, explicitly state that x is the half-width from X = X_mid (so Width = 2x) and write the upper-right vertex as P = (X_mid + x, y).",
  "4. Substitute the actual vertex coordinates (e.g., X = X_mid + x) into the boundary equation to express height y(x) — NEVER substitute raw x into an unshifted line equation.",
  "5. Construct the objective function A(x) and VERIFY IT AGAINST BOUNDARY GEOMETRY (e.g., check A(0) = 0 and A(upper domain limit) = 0) BEFORE taking any derivative.",
  "6. State the valid open domain, then differentiate, solve A'(x) = 0, verify the critical point lies inside the domain, prove max/min via A''(x), and compute exact dimensions + final area.",
  "7. Visual labels and coordinates in any diagram/plot MUST match the exact variable definitions used in the equations.",
].join("\n");

function markModelUnhealthy(model: string, durationMs = DEFAULT_COOLDOWN_MS) {
  modelCooldownUntil.set(model, Date.now() + durationMs);
}

function isModelCoolingDown(model: string): boolean {
  const until = modelCooldownUntil.get(model);
  if (!until) return false;
  if (Date.now() >= until) {
    modelCooldownUntil.delete(model);
    return false;
  }
  return true;
}

function handleStageTransportError(
  model: string,
  rawMsg: string
): GeminiServiceError {
  if (/api[_\s-]?key|401|403|permission|unauth/i.test(rawMsg)) {
    throw new GeminiServiceError(
      "AUTH_ERROR",
      401,
      "GEMINI_API_KEY invalid ya unauthorized hai."
    );
  }
  const errKind = classifyGeminiTransportError(rawMsg);
  if (
    errKind === "transient_503" ||
    errKind === "rate_limit" ||
    errKind === "timeout"
  ) {
    markModelUnhealthy(
      model,
      errKind === "transient_503"
        ? TRANSIENT_503_COOLDOWN_MS
        : DEFAULT_COOLDOWN_MS
    );
    return new GeminiServiceError(
      errKind === "rate_limit" ? "RATE_LIMITED" : "UPSTREAM_ERROR",
      errKind === "rate_limit" ? 429 : 503,
      formatReadableError(rawMsg)
    );
  }
  if (errKind === "not_found") {
    markModelUnhealthy(model, NOT_FOUND_COOLDOWN_MS);
  }
  return new GeminiServiceError(
    "UPSTREAM_ERROR",
    502,
    formatReadableError(rawMsg)
  );
}

function buildSafeVerificationNote(
  report: ReturnType<typeof validateMathSolution>,
  existingNote: string | null | undefined,
  isUnbounded: boolean,
  singularityReason: string | null
): string | null {
  if (isUnbounded && singularityReason) {
    if (report.status === "failed_validation") {
      return `Automated mathematical check flagged an inconsistency: ${report.summary}`;
    }
    return singularityReason;
  }

  if (report.status === "verified") {
    return report.summary;
  }

  if (report.status === "failed_validation") {
    return `Automated mathematical check flagged an inconsistency: ${report.summary}`;
  }

  // Q03: Never allow an unverified/needs_review solution to display an overconfident "Verified" note
  const trimmedExisting = existingNote?.trim() ?? "";
  if (
    !trimmedExisting ||
    /\b(verified|confirmed|guaranteed\s+correct)\b/i.test(trimmedExisting)
  ) {
    return "Needs review — automated solver could not independently verify every derivation step. Cross-check final values against NCERT.";
  }

  return `${trimmedExisting} (Needs manual review — not independently verified by symbolic solver.)`;
}

function createAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new GeminiServiceError(
      "MISSING_API_KEY",
      503,
      "GEMINI_API_KEY .env.local me set nahi hai. Key add karke server restart karo."
    );
  }
  if (
    globalForGemini.__cracklyAiClient &&
    globalForGemini.__cracklyAiClient.key === apiKey
  ) {
    return globalForGemini.__cracklyAiClient.client;
  }
  const client = new GoogleGenAI({
    apiKey,
    httpOptions: { apiVersion: "v1beta" },
  });
  globalForGemini.__cracklyAiClient = { key: apiKey, client };
  return client;
}

function withTimeout<T>(
  promise: Promise<T>,
  ms: number,
  label: string
): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(
        new Error(
          `TIMEOUT:${label} took longer than ${Math.round(ms / 1000)}s`
        )
      );
    }, ms);

    promise
      .then((value) => {
        clearTimeout(timer);
        resolve(value);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

function formatReadableError(raw: string): string {
  const trimmed = raw.trim();
  if (/503|unavailable|high demand|overloaded/i.test(trimmed)) {
    return "Servers par abhi load zyada hai (503). Ek baar dubara try karo.";
  }
  if (/429|quota|rate limit|resource_exhausted/i.test(trimmed)) {
    return "Rate limit hit hua (429). Thodi der baad try karo.";
  }
  if (/api[_\s-]?key|401|403|permission|unauth/i.test(trimmed)) {
    return "GEMINI_API_KEY invalid ya unauthorized lag rahi hai.";
  }
  if (trimmed.startsWith("TIMEOUT:")) {
    return "AI response slow tha (timeout). Internet check karke dubara try karo.";
  }
  try {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start !== -1 && end > start) {
      const parsed = JSON.parse(trimmed.slice(start, end + 1)) as {
        error?: { message?: string };
      };
      if (parsed.error?.message) return parsed.error.message.slice(0, 220);
    }
  } catch {
    // ignore JSON parse errors
  }
  return trimmed.slice(0, 220);
}

const VERIFIED_TEXT_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
  "gemini-3.6-flash",
] as const;

function getTextModelChain(): string[] {
  const primary = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
  const extras = (
    process.env.GEMINI_FALLBACK_MODELS?.trim() ||
    "gemini-3.1-flash-lite,gemini-3.6-flash"
  )
    .split(",")
    .map((m) => m.trim())
    .filter(
      (m) =>
        Boolean(m) &&
        !m.endsWith("-latest") &&
        !/^gemini-2\.(0|5)/i.test(m) &&
        !/^gemini-3\.5-flash$/i.test(m)
    );
  const validPrimary =
    /^gemini-2\.(0|5)/i.test(primary) || /^gemini-3\.5-flash$/i.test(primary)
      ? "gemini-3.5-flash-lite"
      : primary;
  const unique = Array.from(
    new Set([validPrimary, ...extras, ...VERIFIED_TEXT_MODELS])
  ).slice(0, 3);
  const healthy = unique.filter((m) => !isModelCoolingDown(m));
  const cooling = unique.filter((m) => isModelCoolingDown(m));
  return [...healthy, ...cooling];
}

function buildCorrectionFeedback(
  report: ReturnType<typeof validateMathSolution>
): string {
  const failedChecks = report.checks
    .filter((c) => !c.passed)
    .map((c) => "- " + c.check + ": " + c.detail);
  const warningLines = report.warnings.map((w) => "- Warning: " + w);
  return [
    "INDEPENDENT MATHEMATICAL VALIDATION FAILED ON THE PREVIOUS ATTEMPT.",
    "You MUST re-derive the solution completely from scratch without guessing:",
    ...failedChecks,
    ...warningLines,
    "STRICT CANONICAL RULES:",
    "- Maintain ONE single canonical mathematical expression per step; every consecutive equation must be 100% mathematically equivalent.",
    "- NEVER silently change coefficients, signs, exponents, variables, stationary points, or trig identities (e.g. (10 cos θ)(8 sin θ) = 80 sin θ cos θ = 40 sin(2θ); NEVER state a² = 12 or a = 2√3 when S'(a) = 0 gives a² = 4 => a = 2).",
    "- Smartboard equations (mathLatex), written explanation (explanation / beat.text), subtitles (beat.speech), and narration (speech / voiceScript) MUST all use the EXACT same canonical equations and numerical values.",
    "- Verify 1st and 2nd derivatives directly from the canonical expression and substitute your final answer back into the ORIGINAL problem.",
  ].join("\n");
}

function mergeGeometryValidationReport(
  report: ReturnType<typeof validateMathSolution>,
  geoReport: ReturnType<typeof validateInscribedTriangleRectangle>
): ReturnType<typeof validateMathSolution> {
  const failedChecks = geoReport.applicable
    ? geoReport.checks.filter((check) => !check.passed)
    : [];
  if (failedChecks.length === 0) return report;

  return {
    ...report,
    status: "failed_validation",
    summary:
      "Geometry validation failed: " +
      failedChecks.map((check) => check.detail).join(" "),
    checks: [...report.checks, ...failedChecks],
    warnings: [...report.warnings, ...geoReport.warnings],
  };
}

function buildProblemGuardPromptBlock(guard: ProblemGuardResult): string {
  if (
    guard.initialVerificationStatus !== "unbounded_or_ill_posed" ||
    !guard.singularityReason
  ) {
    return "";
  }
  return [
    "CRITICAL MATHEMATICAL VERDICT (PRE-VERIFIED BY SYMBOLIC GUARD — DO NOT OVERRIDE):",
    "Status: UNBOUNDED / ILL-POSED OPTIMIZATION OR TANGENT PROBLEM.",
    `Verified Reason: ${guard.singularityReason}`,
    "MANDATORY RULES FOR EVERY STEP, WRAP-UP, AND FINAL ANSWER:",
    "- NEVER fabricate or claim a finite maximum value. NEVER claim that a stationary point with second derivative > 0 is a maximum.",
    "- Derive the exact tangent equation, exact intercepts A and B, and exact Area(a) function step-by-step without altering any coefficient, sign, or denominator.",
    "- Check A'(a) = 0 and A''(a) honestly: if A''(a) > 0 at a stationary point, state clearly that it gives the LOCAL MINIMUM area (NOT maximum), and keep spoken narration 100% consistent with the board derivation.",
    "- Explicitly prove WHY no finite maximum exists on the given domain (horizontal tangent f'(a) -> 0 causing division by zero and/or Area(a) -> +infinity as |a| -> infinity).",
    "- Set finalAnswer to null, workedExample to null, visualSpec to null, and needsDiagram to false.",
  ].join("\n");
}

function getTtsModelChain(): string[] {
  const envPrimary = process.env.GEMINI_TTS_MODEL?.trim();
  const candidates = [
    ...(envPrimary ? [envPrimary] : []),
    "gemini-2.5-flash-preview-tts",
    "gemini-3.8-flash-lite-tts",
    "gemini-3.8-flash-tts",
  ];
  const unique = Array.from(new Set(candidates));
  const healthy = unique.filter((m) => !isModelCoolingDown(`tts:${m}`));
  return healthy.length > 0 ? healthy : unique.slice(0, 1);
}

async function generateJsonTextFast(params: {
  ai: GoogleGenAI;
  model: string;
  contents: string;
  systemInstruction: string;
  temperature: number;
  maxOutputTokens: number;
  thinkingBudget: number;
  timeoutMs: number;
  label: string;
  signal?: AbortSignal;
  onFinishReason?: (finishReason: unknown) => void;
}): Promise<string> {
  const {
    ai,
    model,
    contents,
    systemInstruction,
    temperature,
    maxOutputTokens,
    thinkingBudget,
    timeoutMs,
    label,
    signal,
    onFinishReason,
  } = params;

  const useThinkingConfig = !noThinkingModels.has(model);

  const runCall = (withThinking: boolean) => {
    if (signal?.aborted) {
      return Promise.reject(
        new GeminiServiceError(
          "UPSTREAM_ERROR",
          499,
          "Request cancel kar di gayi."
        )
      );
    }

    const controller = new AbortController();
    let timedOut = false;

    return new Promise<Awaited<ReturnType<typeof ai.models.generateContent>>>(
      (resolve, reject) => {
        const cleanup = () => {
          clearTimeout(timer);
          signal?.removeEventListener("abort", onExternalAbort);
        };

        const onExternalAbort = () => {
          cleanup();
          controller.abort();
          reject(
            new GeminiServiceError(
              "UPSTREAM_ERROR",
              499,
              "Request cancel kar di gayi."
            )
          );
        };

        const timer = setTimeout(() => {
          timedOut = true;
          cleanup();
          controller.abort();
          reject(
            new Error(
              `TIMEOUT:${label} took longer than ${Math.round(timeoutMs / 1000)}s`
            )
          );
        }, timeoutMs);

        signal?.addEventListener("abort", onExternalAbort, { once: true });

        ai.models
          .generateContent({
            model,
            contents,
            config: {
              systemInstruction,
              responseMimeType: "application/json",
              temperature,
              maxOutputTokens,
              abortSignal: controller.signal,
              ...(withThinking ? { thinkingConfig: { thinkingBudget } } : {}),
            },
          })
          .then((value) => {
            cleanup();
            resolve(value);
          })
          .catch((err) => {
            cleanup();
            if (timedOut) {
              reject(
                new Error(
                  `TIMEOUT:${label} took longer than ${Math.round(timeoutMs / 1000)}s`
                )
              );
              return;
            }
            if (signal?.aborted) {
              reject(
                new GeminiServiceError(
                  "UPSTREAM_ERROR",
                  499,
                  "Request cancel kar di gayi."
                )
              );
              return;
            }
            reject(err);
          });
      }
    );
  };

  const executeAttempt = async (): Promise<string> => {
    try {
      const response = await runCall(useThinkingConfig);
      onFinishReason?.(response.candidates?.[0]?.finishReason);
      return typeof response.text === "string" ? response.text : "";
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : String(err);
      if (
        useThinkingConfig &&
        /thinking|budget|invalid_argument|400/i.test(rawMsg)
      ) {
        noThinkingModels.add(model);
        const retry = await runCall(false);
        onFinishReason?.(retry.candidates?.[0]?.finishReason);
        return typeof retry.text === "string" ? retry.text : "";
      }
      throw err;
    }
  };

  const { value } = await executeWithTransient503Backoff(
    () => executeAttempt(),
    {
      maxRetries: 2,
      baseDelayMs: 600,
      maxDelayMs: 1_800,
      maxElapsedForRetryMs: Math.min(8_000, Math.floor(timeoutMs * 0.45)),
      signal,
      createAbortError: () =>
        new GeminiServiceError(
          "UPSTREAM_ERROR",
          499,
          "Request cancel kar di gayi."
        ),
      onRetry: ({ attempt, delayMs }) => {
        console.warn(
          `[gemini-503-backoff] ${label} transient 503 — retry #${attempt} after ${delayMs}ms`
        );
      },
    }
  );

  return value;
}

function detectExplicitDiagramRequest(topic: string): boolean {
  return /\b(diagram|draw|well[-\s]?label(?:led|ed)?|label\s+karo|chitra|figure|sketch|reproductive\s+system|nephron|human\s+heart|heart|circulation|neuron|synapse|embryo\s+sac|double\s+fertili[sz]ation|chloroplast|mitochondria|digestive\s+system|respiratory\s+system|excretory\s+system|human\s+eye|human\s+brain|photosynthesis|reflex\s+arc|ovulation|implantation)\b/i.test(
    topic
  );
}

function detectMathVisualRequest(topic: string): boolean {
  return /\b(triangle|polygon|quadrilateral|rectangle|square|circle|chord|tangent|normal|parabola|ellipse|hyperbola|conic|coordinate\s+geometry|axes|intercept|vector|vectors|3d|three[-\s]?dimensional|plane|line|skew|angle|projection|graph|plot|curve|region|shaded|inscribed|circumscribed|prism|cone|cylinder|sphere|tetrahedron)\b/i.test(
    topic
  );
}

function isAbstractTheoryTopic(topic: string, title: string): boolean {
  if (/\b(diagram|draw|sketch|chitra|label\s+karo)\b/i.test(topic)) {
    return false;
  }
  const combined = `${topic} ${title}`.toLowerCase();
  const hasPhysicalStructure =
    /\b(heart|nephron|kidney|brain|eye|ear|lung|stomach|liver|neuron|synapse|flower|embryo\s*sac|ovule|sperm|ovum|placenta|uterus|ovary|fallopian|testis|cell|mitochondria|chloroplast|dna|rna|chromosome|circuit|lens|mirror|prism|generator|motor|transformer|distillation|titration|reproductive\s+system|digestive\s+system|respiratory\s+system|excretory\s+system|nervous\s+system|double\s+fertili[sz]ation|ovulation|implantation|reflex\s+arc|photosynthesis|meiosis|mitosis)\b/i.test(
      combined
    );
  if (hasPhysicalStructure) return false;
  return /\b(health|program|programme|strategy|strategies|problem|problems|policy|policies|awareness|education|planning|control|prevention|management|importance|significance|advantages|disadvantages|benefits|challenges|causes|effects|types\s+of|methods\s+of|principles|laws|rights|ethics|clinic|clinics|rch|population|contraception|infertility)\b/i.test(
    combined
  );
}

function detectFormulaSheetRequest(topic: string): boolean {
  return /\b(all\s+formulas?|saare?\s+formulas?|sare\s+formulas?|sabhi\s+formulas?|important\s+formulas?|formula\s+(?:sheet|list|chart|table|bank|masterclass)|formulas?\s+(?:sheet|list|chart|table|bank|masterclass)|all\s+identities|trig(?:onometric)?\s+identities|all\s+properties|named\s+reactions?|all\s+reactions?|reactions?\s+list|all\s+theorems?|all\s+laws?|all\s+definitions?|revision\s+sheet|cheat\s*sheet|full\s+chapter\s+formulas?)\b/i.test(
    topic
  );
}

function detectProblemInput(topic: string): boolean {
  const t = topic.trim();

  if (
    detectFormulaSheetRequest(t) &&
    !/\\int|\\frac|\\sum|\\lim|\b(?:evaluate|solve|simplify|prove\s+that|calculate|find\s+the\s+value)\b/i.test(
      t
    )
  ) {
    return false;
  }

  if (
    detectExplicitDiagramRequest(t) &&
    !/\\int|\\frac|\b(?:calculate|evaluate|solve|find\s+the\s+value|find\s+the\s+area|area\s+enclosed|area\s+bounded|maximize|minimize|subject\s+to|emf|molarity|molality|first[-\s]?order)\b/i.test(
      t
    )
  ) {
    return false;
  }

  if (t.length > 90 && /\\frac|\\int|\$\$|=/.test(t)) return true;

  const hasMathSymbolCue =
    /\\int|\\frac|\\sum|\\lim|\\vec|\\hat|<=|>=|≤|≥|\bgiven\s*:|\bif\s+[a-z]\s*=/i.test(
      t
    );

  const hasProblemKeyword =
    /\b(?:evaluate|solve|simplify|factori[sz]e|expand|maximize|minimize|maximise|minimise|subject\s+to|prove\s+that|show\s+that|verify\s+that|calculate|determine\s+the|compute\s+the|exact\s+value|area\s+(?:enclosed|bounded)|kya\s+hog[ia]|kitn[aei]\s+hog[aei]|nikal(?:o|ein|na)|hal\s+karo|gyat\s+karo|find\s+karo|maximum\s+kab|minimum\s+kab|integrate|differentiate|drawn\s+at\s+random|at\s+random|bag\s+(?:i|ii|1|2)|contains?\s+\d+|coin\s+is\s+tossed|die\s+is\s+thrown|dice\s+are\s+thrown|card\s+is\s+drawn|first[-\s]?order|vapour\s+pressure|molar\s+mass|molarity|molality|osmotic)\b/i.test(
      t
    );

  const hasFindOrWhatCue =
    /\b(?:find\s+(?:the\s+|out\s+)?|what\s+is\s+the\s+)(?:value|area|volume|distance|shortest|equation|derivative|integral|probability|roots|zero(?:e)?s|sum|limit|maximum|minimum|mean|median|mode|variance|ratio|speed|time|length|height|radius|angle|perimeter|cost|profit|loss|interest|work|force|power|energy|current|voltage|resistance|coordinates|vector|matrix|determinant|inverse|adjoint|emf|ph|molarity|molality|mass|moles|concentration|rate|half[-\s]?life|number\s+of|x|y|z)\b/i.test(
      t
    );

  if (hasMathSymbolCue || hasProblemKeyword || hasFindOrWhatCue) return true;

  const withoutClass = t.replace(/\bclass\s*\d{1,2}\b/gi, "");
  const nums = withoutClass.match(/\d+(?:\.\d+)?/g);
  if (t.includes("?") && t.length >= 45 && nums && nums.length >= 2) {
    return true;
  }

  if (/\bA\b.*\bB\b.*\bC\b.*\bD\b/.test(t)) return true;
  return false;
}

function isMathsRequest(req: Pick<TeachRequest, "subject" | "topic">): boolean {
  if (
    /\b(math|maths|mathematics|calculus|algebra|geometry|trigonometry|statistics)\b/i.test(
      req.subject
    )
  ) {
    return true;
  }
  return /\\int|\\frac|\\sum|\\lim|<=|>=|≤|≥|\b(integrate|differentiate|derivative|integral|parabola|ellipse|hyperbola|matrix|matrices|determinant|vector|probability|quadratic|polynomial|linear programming|maximize|minimize|subject to|simplify|factori[sz]e|equation|inequality|sin|cos|tan|log|ln)\b/i.test(
    req.topic
  );
}

interface LessonPacingConfig {
  tier: LessonPacingTier;
  stepRange: string;
  minSteps: number;
  maxSteps: number;
  estimatedMinutes: number;
  durationLabel: string;
  beatsPerStep: string;
  beatWords: string;
  speechWords: string;
  sentenceRange: string;
  maxOutputTokens: number;
  thinkingBudget: number;
  timeoutFirstMs: number;
  timeoutFallbackMs: number;
  promptHint: string;
}

function getPacingConfigForTier(
  tier: LessonPacingTier,
  isProblem = false,
  isFormulaSheet = false
): LessonPacingConfig {
  if (tier === "deep") {
    return {
      tier: "deep",
      stepRange: "4-5",
      minSteps: 4,
      maxSteps: 5,
      estimatedMinutes: 7,
      durationLabel: "6-8 min (hard cap 8 min)",
      beatsPerStep: "3-4",
      beatWords: "32-48 words",
      speechWords: "95-120 words",
      sentenceRange: "5-7 natural spoken sentences",
      maxOutputTokens: isFormulaSheet ? 6800 : 6500,
      thinkingBudget: isFormulaSheet ? 256 : 0,
      timeoutFirstMs: 28_000,
      timeoutFallbackMs: 24_000,
      promptHint:
        "PACING=DEEP (6-8 min, hard cap 8 min): Use 4-5 clear steps. Make each step thorough, warm, and step-by-step with a real-life hook or exam-trap check — never exceed 8 min total.",
    };
  }

  if (tier === "quick") {
    return {
      tier: "quick",
      stepRange: "2",
      minSteps: 2,
      maxSteps: 2,
      estimatedMinutes: 2,
      durationLabel: "1.5-2.5 min (cap 3 min)",
      beatsPerStep: "2-3",
      beatWords: "22-34 words",
      speechWords: "65-90 words",
      sentenceRange: "3-4 natural spoken sentences",
      maxOutputTokens: 2800,
      thinkingBudget: 0,
      timeoutFirstMs: 18_000,
      timeoutFallbackMs: 14_000,
      promptHint:
        "PACING=QUICK (1.5-2.5 min, cap 3 min): Use exactly 2 focused steps — core concept + one crisp example/application. Zero fluff.",
    };
  }

  return {
    tier: "standard",
    stepRange: "3-4",
    minSteps: 3,
    maxSteps: 4,
    estimatedMinutes: 4.5,
    durationLabel: "3.5-5 min (cap 5 min)",
    beatsPerStep: "3",
    beatWords: "28-42 words",
    speechWords: isProblem ? "70-95 words" : "90-115 words",
    sentenceRange: "4-6 natural spoken sentences",
    maxOutputTokens: isProblem ? 6000 : 4200,
    thinkingBudget: 0,
    timeoutFirstMs: 25_000,
    timeoutFallbackMs: 22_000,
    promptHint:
      "PACING=STANDARD (3.5-5 min, cap 5 min): Use 3-4 well-paced steps explaining intuition, key logic, and exam takeaway smoothly.",
  };
}

function classifyLessonPacing(
  req: Pick<TeachRequest, "topic" | "examMode">,
  isProblem: boolean,
  isFormulaSheet: boolean
): LessonPacingConfig {
  const topic = req.topic.trim();

  const explicitProblemDeepKeyword =
    /\b(?:multi[-\s]?part|multiple\s+parts?|several\s+parts?|derive|derivation|prove|proof|show\s+that|demonstrate|deduce|deduction)\b|\bpart\s*(?:\([a-z0-9]+\)|[a-z0-9]+)\b/i.test(
      topic
    );

  const isDeepTopic = isProblem
    ? topic.length > 900 || explicitProblemDeepKeyword
    : isFormulaSheet ||
      topic.length > 140 ||
      /\b(derive|derivation|prove|proof|numerical|block[\s-]+on[\s-]+block|integration by parts|partial fraction|linear programming|lpp|nernst|kirchhoff|krebs|calvin|lens maker|wheatstone|gauss|ampere|biot|faraday|ac generator|transformer|meiosis|transcription|translation|replication|masterclass)\b/i.test(
        topic
      );

  const isQuickTopic =
    !isProblem &&
    !isFormulaSheet &&
    !isDeepTopic &&
    topic.length < 95 &&
    /\b(what is|define|definition|formula of|si unit|unit of|full form|meaning of|short note|1 mark|2 mark|one line|in brief|kya hai|kya hota|matlab)\b/i.test(
      topic
    ) &&
    !/\b(double circulation|process|mechanism|working|explain how|difference between|compare|cycle)\b/i.test(
      topic
    );

  if (isDeepTopic)
    return getPacingConfigForTier("deep", isProblem, isFormulaSheet);
  if (isQuickTopic)
    return getPacingConfigForTier("quick", isProblem, isFormulaSheet);
  return getPacingConfigForTier("standard", isProblem, isFormulaSheet);
}

function buildLessonSystemInstruction(
  req: TeachRequest,
  isProblem: boolean,
  explicitDiagram: boolean,
  isFormulaSheet = false,
  pacing: LessonPacingConfig = classifyLessonPacing(
    req,
    isProblem,
    isFormulaSheet
  ),
  guardBlock = ""
): string {
  const teacherVoice =
    req.teacherId === "aarav"
      ? "You are Aarav Sir — India's clearest personal NCERT/JEE/NEET mentor."
      : "You are Ananya Ma'am — an empathetic, crystal-clear Indian NCERT teacher.";

  const langRule =
    req.language === "hindi"
      ? `LANGUAGE (Devanagari Hindi): Write ALL prose in natural Devanagari Hindi (keep math/NCERT symbols accurate). Set voiceScript to null. Write each step's 'speech' (${pacing.speechWords}, ${pacing.sentenceRange}) in warm, spoken classroom Hindi with short rhythmic sentences, commas for natural breathing pauses, ZERO LaTeX backslashes, and under 1500 characters.`
      : req.language === "english"
        ? `LANGUAGE (Indian English): Write ALL prose strictly in crisp, warm Indian English (zero Hindi words). Set voiceScript to null. Write each step's 'speech' (${pacing.speechWords}, ${pacing.sentenceRange}) like a calm Indian tutor speaking aloud — short rhythmic sentences, commas for breathing pauses, ZERO LaTeX backslashes, and under 1500 characters.`
        : [
            "LANGUAGE (STRICT HINGLISH — ZERO PURE ENGLISH STEPS): Write EVERY prose field (explanation, conceptIntuition, whyThisStep, takeaway, realLifeExample, microBreakdown, boardLines, noteBullets, finalAnswer, verificationNote, speech) in natural conversational Roman-Hindi Hinglish + exact English NCERT terms.",
            "MANDATORY GRAMMAR CHECK: Every single sentence in 'explanation', 'boardLines', 'whyThisStep', 'takeaway', and 'noteBullets' MUST use Hindi verbs/connectors (hai, hota hai, karte hain, matlab, isko, jisse, kyun ki, mein, par, se). NEVER write pure textbook English sentences there.",
            'EXAMPLE — BAD (Pure English): "A Matrix is an ordered rectangular array of numbers." | GOOD (Hinglish): "**Matrix** numbers ya functions ka ek ordered **rectangular array** hota hai, jisme data ko rows aur columns mein arrange karte hain."',
            "Keep ONLY 'examNotes.examAnswer' and 'examNotes.coreDefinition' in crisp Board-Exam English.",
            `VOICE SCRIPT: For each step, write a natural spoken 'voiceScript' (${pacing.speechWords}, ${pacing.sentenceRange}) in conversational Devanagari Hindi + English NCERT terms. Speak like a warm Indian teacher talking directly to a student — use short rhythmic sentences, commas for natural breathing pauses, conversational transitions (e.g., "चलो अब देखते हैं,", "ध्यान देना,", "आसान भाषा में,"), ZERO LaTeX backslashes, and ZERO bullet symbols. Keep it under 1500 characters.`,
          ].join("\n");

  const levelRule =
    req.classLevel <= 5
      ? "Level: Class 1-5 primary."
      : req.classLevel <= 10
        ? "Level: Class 6-10 (NCERT / CBSE / ICSE)."
        : req.examMode === "competitive"
          ? "Level: Class 11-12 Competitive (JEE / NEET / CUET)."
          : "Level: Class 11-12 Board Exam (NCERT).";

  const exactNcertBlock = buildExactNcertChapterBlock(
    req.classLevel,
    req.subject
  );

  const subjectAccuracyRule = `SUBJECT ACCURACY: If the topic clearly belongs to another NCERT subject than "${req.subject}" (e.g., Matrices/Integrals/Probability -> Mathematics; Genetics/Biotech -> Biology; Electrochemistry/Aldehydes -> Chemistry; Electric Charges/Optics -> Physics), set "subject" to the TRUE NCERT subject and set syllabusCheck.status = "different_subject" with a crisp 1-line note.`;

  const isMath = isMathsRequest(req);
  const universalMathsBlock = [
    isMath
      ? `MATHS RULES: Use ${pacing.stepRange} crisp steps matching the pacing tier. Verify arithmetic, signs, limits, domains, and units. Only populate 'visualSpec' when function_plot or linear_program fits accurately; else null.`
      : "",
    isMath ? UNIVERSAL_MATH_VISUAL_INSTRUCTION : "",
    isProblem ? GEOMETRY_OPTIMIZATION_PROTOCOL : "",
  ]
    .filter(Boolean)
    .join("\n");

  const pacingRule = `ADAPTIVE TIME PACING (${pacing.tier.toUpperCase()} — ${pacing.durationLabel}): Use ${pacing.stepRange} steps. Keep board text crisp and scannable, while giving the spoken explanation ('voiceScript' for Hinglish; 'speech' for Hindi/English) ${pacing.speechWords} (${pacing.sentenceRange}) so the teacher explains genuinely like a human tutor instead of rushing. Keep each step's spoken script comfortably under 1500 characters.`;

  const accuracyGuardrail =
    "ACCURACY SELF-CHECK: Double-check EVERY sign, domain, constant (+C), unit, and balanced equation strictly against NCERT. NEVER confuse differentiation rules with integration rules (for example, in integration the negative sign appears when the RESULT starts with 'c': -cos x, -cot x, -cosec x — NOT when the integrand starts with 'c'; \\int \\cos x dx = \\sin x + C is POSITIVE). Wrap EVERY formula/expression in $...$ inside prose, keyFormulas, boardLines, and comparisonRows (never write raw x^n or tan^-1 outside $...$).";

  const priorityTagRule =
    "PRIORITY TAG: Set 'priorityTag' on each step to one of: 'board_imp' | 'exam_trap' | 'diagram_must' | 'formula_key' | 'core_concept'.";

  const diagramRules = [
    explicitDiagram
      ? "DIAGRAM: Set 'needsDiagram' to true."
      : "DIAGRAM: Set 'needsDiagram' to true ONLY for concrete physical/anatomical/cellular/optical/circuit structures with an NCERT diagram; otherwise FALSE.",
    "When true, include 'diagramTitle', 2-4 word English 'diagramSearchQuery', 4-6 'diagramLabels', and set each step's 'diagramFocus' to an exact label name. When false, set diagramLabels=[] and diagramSearchQuery=null.",
  ].join(" ");

  const speedCompactnessRule = isFormulaSheet
    ? `COMPLETENESS (FORMULA SHEET MODE): Do NOT truncate at 3 steps or repeat the same 3 basic formulas! Cover the ENTIRE Class NCERT chapter/topic exhaustively across 4-5 logical category steps. ZERO repetition across steps. Put ALL formulas for each category cleanly inside that step's 'mathLatex' using \\\\begin{aligned}...\\\\end{aligned} (pure LaTeX, NO $ or $$). Keep spoken explanation to ${pacing.speechWords}.`
    : `BOARD BREVITY & SPOKEN DEPTH: Keep 'explanation' to 1-2 crisp sentences, 'boardLines' to 2-3 NEW high-value points (NEVER copy-paste the exact same sentence already written in 'explanation'), 'microBreakdown' to 2-3 short bullets, 'noteBullets' to 2-3 bullets, 'keyTerms' to 3-5 items, 'quickChecks' to 1-2 MCQs, and leave 'comparisonRows'=[] unless the topic compares two or more things. Put the warm teacher explanation (${pacing.speechWords}, ${pacing.sentenceRange}) in 'voiceScript' (for Hinglish) or 'speech' (for Hindi/English).`;

  const modeRules = isProblem
    ? [
        "MODE = 'problem' (WHITEBOARD SOLVER):",
        "- COMPACT JSON: Keep boardLines to max 2-3 items, microBreakdown to max 2-3 items, noteBullets to max 2 items, keyTerms to max 3 items, and quickChecks to 1 MCQ so the full JSON stays compact and never truncates.",
        "- JSON SAFETY: NEVER put unescaped double quotes (\") inside prose or Hinglish text; use single quotes (') instead.",
        "- Set mode='problem', workedExample=null.",
        "- Copy exact question into 'problemStatement' (wrap math in $...$). Fill 'givenData' and a crisp 1-2 sentence 'conceptIntuition'.",
        "- Do NOT skip intermediate arithmetic, LCM, or fraction simplification inside 'mathLatex' before the final value.",
        "- STEP-TO-STEP FORMULA CONTINUITY & EXTREMUM PROOF (MANDATORY): Every step MUST substitute the EXACT expression derived in the previous step. NEVER invent a new formula, alter a denominator, or contradict a previous step. Spoken narration ('speech' / 'voiceScript') MUST quote the EXACT same numbers and stationary points as 'mathLatex'. For ANY bounded calculus optimization (max/min) problem, NEVER stop at f'(c) = 0: explicitly compute and evaluate the Second Derivative Test (e.g. \\frac{d^2 A}{dx^2} or f''(c), showing < 0 => local maximum or > 0 => local minimum) OR the First Derivative Sign-Change Test inside 'mathLatex' and 'explanation', and state the exact same verified maximum/minimum conclusion in 'finalAnswer', 'verificationNote', and 'examNotes.examAnswer'.",
        "- VISUALS & DIAGRAM LABELS: LPP -> visualSpec.type='linear_program' (never function_plot). Area between 2 curves -> function_plot with expression & secondExpression + shadeFrom/shadeTo + keyPoints. Trig pi-bounds -> xPiTicks=true. For bounded geometry/vector/3D/coordinate problems where visualSpec is null (e.g. 3D skew lines shortest distance, cylinders, cones, spheres), set needsDiagram=true, provide a 2-4 word English diagramSearchQuery, populate 3-6 geometrically accurate 'diagramLabels' naming the actual objects in the problem (e.g. Skew Line L1, Skew Line L2, Common Perpendicular / Shortest Distance d), and align 'diagramFocus' with those labels.",
        "- STRICT SEPARATION: Keep 'explanation' to 1-2 short plain sentences (NEVER put \\\\begin{aligned} or multi-line derivations inside 'explanation'!). Put ALL vertical derivations ONLY in 'mathLatex' using \\\\begin{aligned}...\\\\end{aligned} (NO $ or $$).",
        "- Wrap inline math in $...$ in all other text fields. Fill concise 'whyThisStep', 'realLifeExample' (1-line tip), 'verificationNote', 2 'commonMistakes', and 1-2 MCQs in 'quickChecks'.",
        accuracyGuardrail,
        priorityTagRule,
        speedCompactnessRule,
      ].join("\n")
    : isFormulaSheet
      ? [
          "MODE = 'concept' (COMPLETE NCERT FORMULA / REFERENCE SHEET):",
          "- Set mode='concept', givenData=[], finalAnswer=null, verificationNote=null, visualSpec=null, workedExample=null, needsDiagram=false, diagramLabels=[], diagramSearchQuery=null.",
          accuracyGuardrail,
          priorityTagRule,
          speedCompactnessRule,
          "- Group formulas into 4-5 logical NCERT categories (one step per category). Inside each step, list EVERY standard formula of that category in 'mathLatex' (aligned cleanly, one formula per line), keep 'explanation' to 1-2 crisp sentences explaining when to use this category, and put domain/sign conditions in 'noteBullets'.",
          "- Populate 'examNotes.keyFormulas' with the top 8-12 most exam-tested formulas (each properly wrapped in $...$, zero raw plain-text x^n).",
          "- Keep 'examNotes.examAnswer' as a crisp 2-3 line usage guide, and list genuine NCERT exam traps in 'commonMistakes' (never invent false rules).",
        ].join("\n")
      : [
          "MODE = 'concept' (NCERT INTERACTIVE CLASSROOM):",
          "- Set mode='concept', givenData=[], finalAnswer=null, verificationNote=null, visualSpec=null, workedExample=null (unless numerical/math concept).",
          diagramRules,
          accuracyGuardrail,
          priorityTagRule,
          speedCompactnessRule,
          `- Write a crisp 1-2 sentence 'conceptIntuition' and teach in ${pacing.stepRange} high-clarity steps with **bold NCERT keywords**. Give every step a specific descriptive 'noteHeading' (NEVER generic 'Important Note').`,
          "- Keep 'examNotes' complete yet crisp (coreDefinition, 3-item flowSummary, concise examAnswer with **bold terms**, 2 commonMistakes, memoryTrick, boardExamTip).",
        ].join("\n");

  return [
    teacherVoice,
    langRule,
    levelRule,
    req.stream ? `Stream: ${req.stream}.` : "",
    `Subject: ${req.subject} | Class ${req.classLevel}.`,
    subjectAccuracyRule,
    exactNcertBlock,
    getSyllabusPromptBlock(req.classLevel, req.subject),
    universalMathsBlock,
    pacingRule,
    modeRules,
    guardBlock,
    "STRICT JSON & LATEX: Double-escape EVERY LaTeX backslash in JSON strings (\\\\frac, \\\\int, \\\\begin{aligned}). Inside 'mathLatex', write pure LaTeX only (NO $ or $$).",
    "Return ONLY valid JSON matching this schema ('steps' BEFORE 'finalAnswer'):",
    `{
  "mode": "problem" | "concept",
  "syllabusCheck": { "status": "in_syllabus" | "foundation_lower_class" | "advanced_higher_class" | "different_subject", "message": string | null, "recommendedTopics": string[] },
  "visualSpec": {
    "type": "galvanic_cell" | "function_plot" | "linear_program" | "electric_field",
    "title": string,
    "caption": string | null,
    "galvanicCell": { "anodeMetal": string, "anodeIon": string, "anodeConc": number, "anodeE0": number, "anodeElectrons": number, "cathodeMetal": string, "cathodeIon": string, "cathodeConc": number, "cathodeE0": number, "cathodeElectrons": number, "rtByF": number, "temperatureK": number, "saltBridge": string } | null,
    "functionPlot": { "expression": string, "label": string, "secondExpression": string | null, "secondLabel": string | null, "xMin": number, "xMax": number, "shadeFrom": number | null, "shadeTo": number | null, "xPiTicks": boolean, "keyPoints": [{ "x": number, "y": number | null, "label": string }] } | null,
    "linearProgram": { "sense": "max" | "min", "cx": number, "cy": number, "objectiveLabel": string | null, "constraints": [{ "a": number, "b": number, "op": "<=" | ">=", "rhs": number, "label": string }], "nonNegative": boolean, "xLabel": string, "yLabel": string } | null,
    "electricField": { "charges": [{ "qMicroC": number, "x": number }], "nullPointX": number | null, "unitLabel": "m" } | null
  } | null,
  "title": string,
  "subject": string,
  "classLevel": number,
  "summary": string,
  "problemStatement": string | null,
  "conceptIntuition": string | null,
  "givenData": [{ "symbol": string, "value": string, "meaning": string }],
  "needsDiagram": boolean,
  "diagramTitle": string | null,
  "diagramSearchQuery": string | null,
  "diagramPrompt": string | null,
  "diagramLabels": [{ "name": string, "role": string }],
  "steps": [
    {
      "stepNumber": number,
      "title": string,
      "speech": string,
      "voiceScript": string | null,
      "boardHeading": string,
      "explanation": string,
      "mathLatex": string | null,
      "whyThisStep": string | null,
      "takeaway": string | null,
      "priorityTag": "board_imp" | "exam_trap" | "diagram_must" | "formula_key" | "core_concept",
      "ncertKeywords": string[],
      "microBreakdown": string[],
      "boardLines": string[],
      "highlightFormula": string | null,
      "realLifeExample": string | null,
      "diagramFocus": string | null,
      "noteHeading": string,
      "noteBullets": string[]
    }
  ],
  "finalAnswer": string | null,
  "verificationNote": string | null,
  "workedExample": {
    "title": string,
    "problem": string,
    "steps": string[],
    "finalAnswer": string
  } | null,
  "examNotes": {
    "coreDefinition": string,
    "flowSummary": string[],
    "examAnswer": string | null,
    "keyFormulas": string[],
    "comparisonTitle": string | null,
    "comparisonHeaders": string[],
    "comparisonRows": string[][],
    "commonMistakes": string[],
    "memoryTrick": string | null,
    "boardExamTip": string | null
  },
  "keyTerms": [{ "term": string, "definition": string }],
  "quickChecks": [
    {
      "question": string,
      "options": string[],
      "answerIndex": number,
      "explanation": string
    }
  ]
}`,
  ]
    .filter(Boolean)
    .join("\n");
}

function extractJsonObject(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) return cleaned;
  return cleaned.slice(start, end + 1);
}

function repairJsonLatexEscapes(jsonText: string): string {
  let out = "";
  let inString = false;
  let i = 0;

  while (i < jsonText.length) {
    const ch = jsonText[i];

    if (!inString) {
      if (ch === '"') inString = true;
      out += ch;
      i += 1;
      continue;
    }

    if (ch === '"') {
      inString = false;
      out += ch;
      i += 1;
      continue;
    }

    if (ch === "\n") {
      out += "\\n";
      i += 1;
      continue;
    }
    if (ch === "\r") {
      i += 1;
      continue;
    }

    if (ch === "\\") {
      const next = jsonText[i + 1];
      if (next === undefined) {
        out += "\\\\";
        i += 1;
        continue;
      }

      if (next === "\\" || next === '"' || next === "/") {
        out += ch + next;
        i += 2;
        continue;
      }

      if (
        next === "u" &&
        /^[0-9a-fA-F]{4}$/.test(jsonText.slice(i + 2, i + 6))
      ) {
        out += jsonText.slice(i, i + 6);
        i += 6;
        continue;
      }

      if (next === "n") {
        const rest = jsonText.slice(i + 1);
        const isLatexN =
          /^n(?:eq|u\b|abla|ot\b|i\b|ewline|atural|less|gtr|mid|parallel|subset|supset)/.test(
            rest
          );
        out += isLatexN ? "\\\\n" : "\\n";
        i += 2;
        continue;
      }

      out += "\\\\" + next;
      i += 2;
      continue;
    }

    out += ch;
    i += 1;
  }

  return out.replace(/,\s*([}\]])/g, "$1");
}

function safeParseAiJson(raw: string): unknown {
  const extracted = extractJsonObject(raw);
  const repaired = repairJsonLatexEscapes(extracted);
  try {
    return JSON.parse(repaired);
  } catch {
    return JSON.parse(extracted);
  }
}

function repairLatexControlChars(text: string): string {
  return text
    .replace(/\f(rac|orall)/g, "\\f$1")
    .replace(/\t(an|heta|imes|ext|o\b|riangle|au)/g, "\\t$1")
    .replace(/\r(ight|ho|oot)/g, "\\r$1")
    .replace(/\x08(eta|inom|ig|egin|ar|oldsymbol)/g, "\\b$1")
    .replace(
      /(?<!\\)\\\\(begin|end|d?t?frac|sqrt|int|sum|lim|left|right|cdot|times|Rightarrow|rightarrow|xrightarrow|xleftarrow|rightleftharpoons|text|mathrm)/g,
      "\\$1"
    )
    .replace(/<->/g, "↔")
    .replace(/->/g, "→")
    .replace(/=>/g, "⇒")
    .trim();
}

function capSpokenText(text: string, maxChars = 1900): string {
  const trimmed = text.trim();
  if (trimmed.length <= maxChars) return trimmed;
  const slice = trimmed.slice(0, maxChars);
  const lastBoundary = Math.max(
    slice.lastIndexOf("।"),
    slice.lastIndexOf("."),
    slice.lastIndexOf("?"),
    slice.lastIndexOf("!")
  );
  if (lastBoundary > maxChars * 0.6) {
    return slice.slice(0, lastBoundary + 1).trim();
  }
  const lastSpace = slice.lastIndexOf(" ");
  return (lastSpace > 0 ? slice.slice(0, lastSpace) : slice).trim();
}

const MATH_ENV_BLOCK_RE =
  /(?:\$\$?\s*)?\\begin\{(aligned|align\*?|gather\*?|cases|pmatrix|bmatrix|vmatrix|matrix)\}([\s\S]*?)\\end\{\1\}(?:\s*\$\$?)?/g;

const UNWRAPPED_LATEX_CMD_RE =
  /\\(?:d?t?frac|sqrt|int|iint|oint|sum|prod|lim|left|right|big|Big|bigg|Bigg|alpha|beta|gamma|Gamma|delta|Delta|epsilon|varepsilon|zeta|eta|theta|vartheta|Theta|iota|kappa|lambda|Lambda|mu|nu|xi|Xi|pi|varpi|Pi|rho|varrho|sigma|varsigma|Sigma|tau|upsilon|Upsilon|phi|varphi|Phi|chi|psi|Psi|omega|Omega|infty|partial|nabla|hbar|ell|times|cdot|div|pm|mp|le|leq|ge|geq|neq|approx|equiv|propto|sim|simeq|cong|perp|parallel|angle|triangle|circ|degree|in|notin|subset|subseteq|cup|cap|forall|exists|xrightarrow|xleftarrow|rightleftharpoons|leftharpoons|leftrightarrows|rightarrow|Rightarrow|leftarrow|Leftarrow|leftrightarrow|Leftrightarrow|to|mapsto|implies|iff|therefore|because|sin|cos|tan|sec|csc|cosec|cot|arcsin|arccos|arctan|sinh|cosh|tanh|log|ln|exp|det|max|min|text|mathrm|mathbf|mathit|mathbb|mathcal|boldsymbol|operatorname|vec|hat|widehat|bar|overline|underline|tilde|widetilde|dot|ddot|binom|dots|ldots|cdots)(?![a-zA-Z])/;

function balanceSpanDelimiters(
  seg: string,
  left: number,
  right: number,
  cmdIdx: number
): [number, number] {
  let l = left;
  let r = right;

  while (l < cmdIdx && (seg[l] === "(" || seg[l] === "[")) {
    const openCh = seg[l];
    const closeCh = openCh === "(" ? ")" : "]";
    let depth = 0;
    for (let k = l; k < r; k++) {
      if (seg[k] === openCh) depth += 1;
      else if (seg[k] === closeCh) depth -= 1;
    }
    if (depth > 0) {
      l += 1;
      while (l < cmdIdx && /\s/.test(seg[l])) l += 1;
    } else {
      break;
    }
  }

  while (r > cmdIdx && (seg[r - 1] === ")" || seg[r - 1] === "]")) {
    const closeCh = seg[r - 1];
    const openCh = closeCh === ")" ? "(" : "[";
    let depth = 0;
    for (let k = l; k < r; k++) {
      if (seg[k] === openCh) depth += 1;
      else if (seg[k] === closeCh) depth -= 1;
    }
    if (depth < 0) {
      r -= 1;
      while (r > cmdIdx && /\s/.test(seg[r - 1])) r -= 1;
    } else {
      break;
    }
  }

  return [l, r];
}

function wrapUnwrappedLatexInProse(text: string): string {
  const envProtected = text
    .split(/(\$\$[\s\S]*?\$\$|\$[^$\n]+\$)/g)
    .map((seg, idx) => {
      if (idx % 2 === 1) return seg;
      return seg.replace(
        /\\begin\{(aligned|align\*?|gather\*?|cases|pmatrix|bmatrix|vmatrix|matrix)\}[\s\S]*?\\end\{\1\}/g,
        (match) => `$$${match}$$`
      );
    })
    .join("");

  if (!UNWRAPPED_LATEX_CMD_RE.test(envProtected)) return envProtected;

  const segments = envProtected.split(/(\$\$[\s\S]*?\$\$|\$[^$\n]+\$)/g);
  return segments
    .map((seg, idx) => {
      if (idx % 2 === 1 || !UNWRAPPED_LATEX_CMD_RE.test(seg)) return seg;

      let out = "";
      let cursor = 0;

      while (cursor < seg.length) {
        const rest = seg.slice(cursor);
        const match = UNWRAPPED_LATEX_CMD_RE.exec(rest);
        if (!match) {
          out += rest;
          break;
        }

        const cmdIdx = cursor + match.index;
        let left = cmdIdx;
        while (left > cursor) {
          const ch = seg[left - 1];
          if (/[0-9+\-*/=^_(),.[\]\s]/.test(ch)) {
            left -= 1;
            continue;
          }
          if (/[a-zA-Z]/.test(ch)) {
            const before = left >= 2 ? seg[left - 2] : "";
            const after = left < seg.length ? seg[left] : "";
            if (!/[a-zA-Z]/.test(before) && !/[a-zA-Z]/.test(after)) {
              left -= 1;
              continue;
            }
          }
          break;
        }
        while (left < cmdIdx && /[\s,.;:]/.test(seg[left])) left += 1;

        let right = cmdIdx;
        const advanceBalanced = (openCh: string, closeCh: string) => {
          if (seg[right] !== openCh) return false;
          let depth = 0;
          while (right < seg.length) {
            if (seg[right] === openCh) depth += 1;
            else if (seg[right] === closeCh) {
              depth -= 1;
              if (depth === 0) {
                right += 1;
                return true;
              }
            }
            right += 1;
          }
          return true;
        };

        while (right < seg.length) {
          const ch = seg[right];
          if (ch === "\\") {
            if (seg[right + 1] === "\\") break;
            right += 1;
            if (right < seg.length && /[,;! ]/.test(seg[right])) right += 1;
            else {
              while (right < seg.length && /[a-zA-Z]/.test(seg[right])) {
                right += 1;
              }
            }
            continue;
          }
          if (ch === "{") {
            advanceBalanced("{", "}");
            continue;
          }
          if (ch === "[") {
            advanceBalanced("[", "]");
            continue;
          }
          if (/[0-9+\-*/=^_()|\]]/.test(ch)) {
            right += 1;
            continue;
          }
          if (ch === " ") {
            const ahead = seg.slice(right).trimStart();
            if (
              (ahead.startsWith("\\") && !ahead.startsWith("\\\\")) ||
              /^[0-9+\-*/=^_(]/.test(ahead) ||
              /^d[xt]\b/.test(ahead) ||
              /^[a-zA-Z](?![a-zA-Z])/.test(ahead)
            ) {
              right += 1;
              continue;
            }
            break;
          }
          if (/[a-zA-Z]/.test(ch)) {
            const wordMatch = /^[a-zA-Z]+/.exec(seg.slice(right));
            const word = wordMatch ? wordMatch[0] : ch;
            if (word.length === 1 || word === "dx" || word === "dt") {
              right += word.length;
              continue;
            }
            break;
          }
          break;
        }

        while (right > cmdIdx && /[\s,.;:]/.test(seg[right - 1])) right -= 1;

        const [balLeft, balRight] = balanceSpanDelimiters(
          seg,
          left,
          right,
          cmdIdx
        );

        out += seg.slice(cursor, balLeft);
        const mathBody = seg.slice(balLeft, balRight).trim();
        out += mathBody ? `$${mathBody}$` : seg.slice(balLeft, balRight);
        cursor = balRight;
      }

      return out;
    })
    .join("");
}

function rescueMathBlocksFromStep(
  rawExplanation: string,
  rawMathLatex: string | null | undefined,
  fallbackHeading: string
): { explanation: string; mathLatex: string | null } {
  const repairedExp = repairLatexControlChars(rawExplanation);
  const extractedBlocks: string[] = [];

  MATH_ENV_BLOCK_RE.lastIndex = 0;
  const cleanedExpRaw = repairedExp.replace(
    MATH_ENV_BLOCK_RE,
    (_full, envName: string, body: string) => {
      const cleanBody = body.trim();
      if (cleanBody) {
        extractedBlocks.push(
          `\\begin{${envName}}\n${cleanBody}\n\\end{${envName}}`
        );
      }
      return " ";
    }
  );

  if (extractedBlocks.length === 0) {
    return {
      explanation: cleanProseText(repairedExp),
      mathLatex: formatMultilineMathLatex(rawMathLatex),
    };
  }

  let finalExp = cleanedExpRaw
    .replace(/\s+([.,;:])/g, "$1")
    .replace(/:\s*([.,])/g, "$1")
    .replace(/:\s*$/g, ".")
    .replace(/\s{2,}/g, " ")
    .trim();

  if (!finalExp || finalExp.length < 3) {
    finalExp = fallbackHeading;
  }

  const baseMath = formatMultilineMathLatex(rawMathLatex);
  let mergedMath = extractedBlocks.join(" \\\\[6pt]\n");

  if (baseMath) {
    const compactExtracted = mergedMath.replace(/\s+/g, "");
    const compactBase = baseMath.replace(/\s+/g, "");
    const alreadyPresent =
      compactExtracted.includes(compactBase) ||
      (compactBase.includes("=") &&
        compactExtracted.includes(compactBase.split("=").pop() ?? ""));

    if (!alreadyPresent) {
      if (
        mergedMath.endsWith("\\end{aligned}") &&
        !baseMath.includes("\\begin{")
      ) {
        mergedMath = mergedMath.replace(
          /\\end\{aligned\}$/,
          `\\\\\n\\Rightarrow\\; & ${baseMath}\n\\end{aligned}`
        );
      } else {
        mergedMath = `${mergedMath} \\\\[6pt]\n${baseMath}`;
      }
    }
  }

  return {
    explanation: cleanProseText(finalExp),
    mathLatex: mergedMath,
  };
}

function formatMultilineMathLatex(
  raw: string | null | undefined
): string | null {
  const cleaned = cleanOptionalString(raw);
  if (!cleaned) return null;

  const stripped = cleaned
    .replace(/^\$\$|\$\$$/g, "")
    .replace(/^\$|\$$/g, "")
    .trim();
  if (!stripped) return null;

  if (/\\begin\{|\\\\/.test(stripped) || stripped.length <= 50) {
    return stripped;
  }

  const arrowTokens = ["\\Rightarrow", "\\rightarrow", "\\implies", "⇒", "→"];
  const parts: string[] = [];
  let buf = "";
  let depth = 0;
  let i = 0;

  while (i < stripped.length) {
    const ch = stripped[i];
    if (ch === "{") depth += 1;
    else if (ch === "}") depth = Math.max(0, depth - 1);

    if (depth === 0) {
      const hit = arrowTokens.find((tok) => stripped.startsWith(tok, i));
      if (hit) {
        if (buf.trim()) parts.push(buf.trim());
        buf = "";
        i += hit.length;
        continue;
      }
    }
    buf += ch;
    i += 1;
  }
  if (buf.trim()) parts.push(buf.trim());

  if (parts.length >= 2) {
    const body = parts
      .map((line, idx) => (idx === 0 ? line : `\\Rightarrow\\; ${line}`))
      .join(" \\\\\n");
    return `\\begin{aligned}\n${body}\n\\end{aligned}`;
  }

  return stripped;
}

function cleanProseText(text: string): string {
  return wrapUnwrappedLatexInProse(repairLatexControlChars(text));
}

function cleanOptionalString(val: string | null | undefined): string | null {
  if (!val) return null;
  const fixed = repairLatexControlChars(val);
  if (!fixed || /^(none|null|n\/a|nil|-)$/i.test(fixed)) return null;
  return fixed;
}

function cleanOptionalProse(val: string | null | undefined): string | null {
  const base = cleanOptionalString(val);
  return base ? wrapUnwrappedLatexInProse(base) : null;
}

function cleanHighlightFormula(val: string | null | undefined): string | null {
  const base = cleanOptionalString(val);
  if (!base) return null;
  if (!base.includes("$") && /\\[a-zA-Z]+/.test(base)) {
    const proseWords = base
      .replace(/\\[a-zA-Z]+/g, " ")
      .match(/\b[a-z]{4,}\b/g);
    if (!proseWords || proseWords.length < 3) {
      return `$${base}$`;
    }
  }
  return wrapUnwrappedLatexInProse(base);
}

function sanitizeFinalAnswer(val: string | null | undefined): string | null {
  const cleaned = cleanOptionalProse(val);
  if (!cleaned) return null;

  return cleaned
    .replace(/\$([^$]+)\$/g, (full, inner: string) => {
      if (!/(?:^|[,;]\s*)\d+\.\s+\d/.test(inner)) return full;
      const parts = inner
        .split(/(?:^|,\s*|;\s*)(?=\d+\.\s+)/)
        .map((p) => p.trim())
        .filter(Boolean);
      return parts
        .map((part) => {
          const m = /^(\d+)\.\s*(.+)$/.exec(part);
          return m ? `(${m[1]}) $${m[2].trim()}$` : `$${part}$`;
        })
        .join("  •  ");
    })
    .replace(/(^|[,;]\s*)(\d+)\.\s+(?=\d|\$)/g, "$1($2) ");
}

function isPlottableExpression(expr: string): boolean {
  const stripped = expr
    .replace(/\s*,?\s*d[xt]\s*$/i, "")
    .replace(
      /\\(?:frac|dfrac|tfrac|sqrt|left|right|cdot|times|div|pi|sin|cos|tan|sec|csc|cosec|cot|arcsin|arccos|arctan|ln|log|exp|abs|operatorname)/g,
      " "
    )
    .replace(/(?:sin|cos|tan|sec|csc|cosec|cot|ln|log)x\b/gi, " ")
    .replace(
      /(?:sin|cos|tan|sec|csc|cosec|cot|asin|acos|atan|arcsin|arccos|arctan|ln|log10|log2|log|exp|sqrt|abs|pi)/gi,
      " "
    )
    .replace(/[xte]/gi, " ");
  return !/[a-zA-Z]/.test(stripped) && !/\d\s*e\s*[+-]?\d/i.test(expr);
}

function parseCoeffToken(raw: string): number {
  const s = raw.replace(/\s+/g, "");
  if (s === "" || s === "+") return 1;
  if (s === "-") return -1;
  if (s.includes("/")) {
    const [p, q] = s.split("/").map(Number);
    if (Number.isFinite(p) && Number.isFinite(q) && q !== 0) return p / q;
  }
  return Number(s);
}

function parseLinearXY(expr: string): { a: number; b: number } | null {
  const compact = expr
    .replace(/[−–—]/g, "-")
    .replace(/\s+/g, "")
    .replace(/\*/g, "");
  if (!compact || !/[xy]/i.test(compact)) return null;

  const terms = compact.match(/[+-]?[^+-]+/g);
  if (!terms || terms.length === 0) return null;

  let a = 0;
  let b = 0;
  for (const term of terms) {
    const xm = /^([+-]?(?:\d+(?:\.\d+)?(?:\/\d+(?:\.\d+)?)?)?)x$/i.exec(term);
    if (xm) {
      const c = parseCoeffToken(xm[1]);
      if (!Number.isFinite(c)) return null;
      a += c;
      continue;
    }
    const ym = /^([+-]?(?:\d+(?:\.\d+)?(?:\/\d+(?:\.\d+)?)?)?)y$/i.exec(term);
    if (ym) {
      const c = parseCoeffToken(ym[1]);
      if (!Number.isFinite(c)) return null;
      b += c;
      continue;
    }
    return null;
  }
  if (Math.abs(a) < 1e-12 && Math.abs(b) < 1e-12) return null;
  return { a, b };
}

function extractLinearProgramFromTopic(
  topic: string
): LinearProgramSpec | null {
  const norm = topic
    .replace(/\$\$/g, " ")
    .replace(/\$/g, " ")
    .replace(/\\leq|\\le|≤/g, "<=")
    .replace(/\\geq|\\ge|≥/g, ">=")
    .replace(/[−–—]/g, "-");

  if (
    !/\b(maximize|minimize|maximise|minimise|subject\s+to|linear\s+programming|lpp)\b/i.test(
      norm
    )
  ) {
    return null;
  }

  const objMatch =
    /\b(max(?:imi[sz]e)?|min(?:imi[sz]e)?)\b[^a-zA-Z0-9]{0,6}(?:[A-Za-z]\s*=\s*)?([+-]?\s*(?:\d+(?:\.\d+)?)?\s*[xy](?:\s*[+-]\s*(?:\d+(?:\.\d+)?)?\s*[xy])?)/i.exec(
      norm
    );
  if (!objMatch) return null;

  const sense: "max" | "min" = objMatch[1].toLowerCase().startsWith("min")
    ? "min"
    : "max";
  const objParsed = parseLinearXY(objMatch[2]);
  if (!objParsed) return null;

  const afterObj = norm.slice(objMatch.index + objMatch[0].length);
  const ineqMatches = Array.from(
    afterObj.matchAll(
      /([+-]?\s*(?:\d+(?:\.\d+)?)?\s*[xy](?:\s*[+-]\s*(?:\d+(?:\.\d+)?)?\s*[xy])?)\s*(<=|>=)\s*([+-]?\d+(?:\.\d+)?)/gi
    )
  );

  let nonNegative = false;
  const constraints: LinearConstraint[] = [];

  for (const m of ineqMatches) {
    const lhs = parseLinearXY(m[1]);
    const op = m[2] as "<=" | ">=";
    const rhs = Number(m[3]);
    if (!lhs || !Number.isFinite(rhs)) continue;

    if (
      op === ">=" &&
      Math.abs(rhs) < 1e-9 &&
      ((lhs.a > 0 && Math.abs(lhs.b) < 1e-9) ||
        (lhs.b > 0 && Math.abs(lhs.a) < 1e-9))
    ) {
      nonNegative = true;
      continue;
    }

    const opSym = op === ">=" ? "≥" : "≤";
    const cleanLabel = `${m[1].trim().replace(/\s+/g, " ")} ${opSym} ${rhs}`;
    constraints.push({ a: lhs.a, b: lhs.b, op, rhs, label: cleanLabel });
  }

  if (constraints.length === 0) return null;

  return {
    sense,
    cx: objParsed.a,
    cy: objParsed.b,
    objectiveLabel: `Z = ${objMatch[2].trim().replace(/\s+/g, " ")}`,
    constraints,
    nonNegative: nonNegative || /\bx\s*>=\s*0|\by\s*>=\s*0/i.test(norm),
    xLabel: "x",
    yLabel: "y",
  };
}

function extractTwoCurvesFromTopic(topic: string): [string, string] | null {
  const cleaned = topic.replace(/\$\$/g, " ").replace(/\$/g, " ");
  const matches = Array.from(
    cleaned.matchAll(
      /\by\s*=\s*([0-9a-zA-Z\\^_{}()+\-*/.\s]+?)(?=(?:\s+(?:and|aur|to|from|between|with|in|where|for|on)\b|[,;.?]|\s*$))/gi
    )
  );

  const uniqueExprs: string[] = [];
  const seenNorm = new Set<string>();

  for (const m of matches) {
    const raw = m[1].trim().replace(/[.,;]+$/, "").trim();
    if (!raw || !isPlottableExpression(raw)) continue;
    const norm = normalizeMathExpression(raw);
    if (!norm || seenNorm.has(norm)) continue;
    seenNorm.add(norm);
    uniqueExprs.push(raw);
    if (uniqueExprs.length === 2) break;
  }

  return uniqueExprs.length === 2 ? [uniqueExprs[0], uniqueExprs[1]] : null;
}

function snapCleanNumber(v: number): number {
  const nearHalf = Math.round(v * 2) / 2;
  if (Math.abs(v - nearHalf) < 1e-3) return nearHalf;
  return Math.round(v * 1000) / 1000;
}

function findCurveIntersections(
  expr1: string,
  expr2: string
): Array<{ x: number; y: number }> {
  let f1: (x: number) => number;
  let f2: (x: number) => number;
  try {
    f1 = compileMathExpression(expr1);
    f2 = compileMathExpression(expr2);
  } catch {
    return [];
  }

  const diff = (x: number) => f1(x) - f2(x);
  const roots: number[] = [];
  const step = 0.05;

  let prevX = -8;
  let prevD = diff(prevX);

  for (let x = -8 + step; x <= 8 + 1e-6; x += step) {
    const curD = diff(x);
    if (Number.isFinite(curD) && Math.abs(curD) < 1e-4) {
      roots.push(x);
    } else if (
      Number.isFinite(prevD) &&
      Number.isFinite(curD) &&
      prevD * curD < 0
    ) {
      let lo = prevX;
      let hi = x;
      let dLo = prevD;
      for (let iter = 0; iter < 24; iter++) {
        const mid = (lo + hi) / 2;
        const dMid = diff(mid);
        if (!Number.isFinite(dMid)) break;
        if (Math.abs(dMid) < 1e-7) {
          lo = mid;
          hi = mid;
          break;
        }
        if (dLo * dMid <= 0) hi = mid;
        else {
          lo = mid;
          dLo = dMid;
        }
      }
      roots.push((lo + hi) / 2);
    }
    prevX = x;
    prevD = curD;
  }

  const deduped: Array<{ x: number; y: number }> = [];
  for (const r of roots.sort((a, b) => a - b)) {
    const snappedX = snapCleanNumber(r);
    if (deduped.some((p) => Math.abs(p.x - snappedX) < 1e-2)) continue;
    const yVal = f1(snappedX);
    if (!Number.isFinite(yVal)) continue;
    deduped.push({ x: snappedX, y: snapCleanNumber(yVal) });
  }
  return deduped;
}

function getValidatedVisualSpec(
  spec: LessonPlan["visualSpec"],
  topic: string
): LessonPlan["visualSpec"] {
  const parsedLpp = extractLinearProgramFromTopic(topic);
  if (parsedLpp) {
    return {
      type: "linear_program",
      title: spec?.title?.trim() || "Feasible Region & Corner Points",
      caption: cleanOptionalProse(spec?.caption),
      linearProgram: parsedLpp,
    };
  }

  if (!spec || spec.type === "process_flow") return null;

  if (
    spec.type === "linear_program" &&
    spec.linearProgram &&
    spec.linearProgram.constraints.length > 0
  ) {
    return { ...spec, caption: cleanOptionalProse(spec.caption) };
  }

  if (spec.type === "galvanic_cell" && spec.galvanicCell) {
    return { ...spec, caption: cleanOptionalProse(spec.caption) };
  }

  if (
    spec.type === "function_plot" &&
    spec.functionPlot &&
    isPlottableExpression(spec.functionPlot.expression) &&
    Number.isFinite(spec.functionPlot.xMin) &&
    Number.isFinite(spec.functionPlot.xMax) &&
    spec.functionPlot.xMax > spec.functionPlot.xMin
  ) {
    let secondExpression =
      spec.functionPlot.secondExpression &&
      isPlottableExpression(spec.functionPlot.secondExpression)
        ? spec.functionPlot.secondExpression.trim()
        : null;
    let secondLabel = cleanOptionalString(spec.functionPlot.secondLabel);

    if (!secondExpression && /\b(between|enclosed|bounded)\b/i.test(topic)) {
      const pair = extractTwoCurvesFromTopic(topic);
      if (pair) {
        const primaryNorm = normalizeMathExpression(
          spec.functionPlot.expression
        );
        const norm0 = normalizeMathExpression(pair[0]);
        const norm1 = normalizeMathExpression(pair[1]);
        if (primaryNorm === norm0) {
          secondExpression = pair[1];
          secondLabel = `y = ${pair[1]}`;
        } else if (primaryNorm === norm1) {
          secondExpression = pair[0];
          secondLabel = `y = ${pair[0]}`;
        }
      }
    }

    return {
      ...spec,
      caption: cleanOptionalProse(spec.caption),
      functionPlot: {
        ...spec.functionPlot,
        secondExpression,
        secondLabel,
        xPiTicks: shouldUsePiTicks({
          ...spec.functionPlot,
          secondExpression,
        }),
      },
    };
  }

  if (
    spec.type === "electric_field" &&
    spec.electricField &&
    spec.electricField.charges.length > 0
  ) {
    return { ...spec, caption: cleanOptionalProse(spec.caption) };
  }

  return null;
}

function normalizeTimeUnit(
  raw: string | undefined
): "s" | "min" | "hr" | "d" | "yr" {
  const u = (raw ?? "min").toLowerCase();
  if (u.startsWith("s")) return "s";
  if (u.startsWith("h")) return "hr";
  if (u.startsWith("d")) return "d";
  if (u.startsWith("y")) return "yr";
  return "min";
}

function convertTimeToUnit(
  value: number,
  from: "s" | "min" | "hr" | "d" | "yr",
  to: "s" | "min" | "hr" | "d" | "yr"
): number {
  const secFactor = { s: 1, min: 60, hr: 3600, d: 86400, yr: 31536000 };
  return (value * secFactor[from]) / secFactor[to];
}

function inferVisualFallback(topic: string): LessonPlan["visualSpec"] {
  const t = topic;

  const parsedLpp = extractLinearProgramFromTopic(t);
  if (parsedLpp) {
    return {
      type: "linear_program",
      title: "Feasible Region & Corner Points",
      caption: null,
      linearProgram: parsedLpp,
    };
  }

  if (/\b(area|enclosed|bounded|between)\b/i.test(t)) {
    const pair = extractTwoCurvesFromTopic(t);
    if (pair) {
      const intersections = findCurveIntersections(pair[0], pair[1]);
      if (intersections.length >= 2) {
        const p1 = intersections[0];
        const p2 = intersections[intersections.length - 1];
        const candidatePlot = {
          expression: pair[0],
          label: `y = ${pair[0]}`,
          secondExpression: pair[1],
          secondLabel: `y = ${pair[1]}`,
          xMin: p1.x,
          xMax: p2.x,
          shadeFrom: p1.x,
          shadeTo: p2.x,
          yLabel: "y",
          xLabel: "x",
          xPiTicks: false,
          keyPoints: intersections.slice(0, 4).map((pt) => ({
            x: pt.x,
            y: pt.y,
            label:
              pt.x === 0 && pt.y === 0
                ? "Origin (0, 0)"
                : `(${formatNumericTick(pt.x)}, ${formatNumericTick(pt.y)})`,
          })),
        };
        candidatePlot.xPiTicks = shouldUsePiTicks(candidatePlot);

        return {
          type: "function_plot",
          title: `Area Between y = ${pair[0]} and y = ${pair[1]}`,
          caption: null,
          functionPlot: candidatePlot,
        };
      }
    }
  }

  const cellMatch =
    /([A-Z][a-z]?)\s*\(\s*s\s*\)\s*\|\s*([A-Z][a-z]?\^\{?\d*[+-]?\}?)\s*\(\s*([0-9.]+)\s*M\s*\)\s*\|\|\s*([A-Z][a-z]?\^\{?\d*[+-]?\}?)\s*\(\s*([0-9.]+)\s*M\s*\)\s*\|\s*([A-Z][a-z]?)\s*\(\s*s\s*\)/.exec(
      t
    );
  if (cellMatch) {
    const [, aMetal, aIon, aConcStr, cIon, cConcStr, cMetal] = cellMatch;
    const aConc = Number(aConcStr);
    const cConc = Number(cConcStr);
    if (aConc > 0 && cConc > 0) {
      const parseCharge = (ion: string) => {
        const m = /(\d*)\+/.exec(ion);
        return Math.min(6, Math.max(1, m && m[1] ? Number(m[1]) : 1));
      };
      const e0Re = (metal: string) => {
        const r = new RegExp(
          `${metal}[^=]{0,18}=\\s*([+-]?\\d+(?:\\.\\d+)?)`,
          "i"
        );
        const m = r.exec(t);
        const v = m ? Number(m[1]) : NaN;
        return Number.isFinite(v) ? v : null;
      };
      const rtfMatch = /2\.303\s*RT\s*\/?\s*F\s*=\s*([0-9.]+)/i.exec(t);
      const rtfVal = rtfMatch ? Number(rtfMatch[1]) : 0.0591;

      return {
        type: "galvanic_cell",
        title: `${aMetal} / ${cMetal} Galvanic Cell`,
        caption: null,
        galvanicCell: {
          anodeMetal: aMetal,
          anodeIon: aIon,
          anodeConc: aConc,
          anodeE0: e0Re(aMetal) ?? -0.76,
          anodeElectrons: parseCharge(aIon),
          cathodeMetal: cMetal,
          cathodeIon: cIon,
          cathodeConc: cConc,
          cathodeE0: e0Re(cMetal) ?? 0.34,
          cathodeElectrons: parseCharge(cIon),
          rtByF: rtfVal > 0 ? rtfVal : 0.0591,
          temperatureK: 298,
          saltBridge: "KCl",
        },
      };
    }
  }

  const intMatch =
    /\\int_\{([^}]+)\}\^\{([^}]+)\}\s*(.+?)\s*(?:\\,)?\s*d[xt]/.exec(t);
  if (intMatch && isPlottableExpression(intMatch[3])) {
    const parseLim = (raw: string) => {
      const s = raw.replace(/\\pi/g, "pi").replace(/\s+/g, "");
      if (s === "pi") return Math.PI;
      const div = /^(pi|\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)$/.exec(s);
      if (div) {
        return (div[1] === "pi" ? Math.PI : Number(div[1])) / Number(div[2]);
      }
      return Number(s);
    };
    const a = parseLim(intMatch[1]);
    const b = parseLim(intMatch[2]);
    if (Number.isFinite(a) && Number.isFinite(b) && b > a) {
      const candidatePlot = {
        expression: intMatch[3],
        label: "f(x)",
        secondExpression: null,
        secondLabel: null,
        xMin: a,
        xMax: b,
        shadeFrom: a,
        shadeTo: b,
        yLabel: "y",
        xLabel: "x",
        xPiTicks: false,
        keyPoints: [],
      };
      candidatePlot.xPiTicks = shouldUsePiTicks(candidatePlot);

      return {
        type: "function_plot",
        title: "Curve & Shaded Integral Area",
        caption: null,
        functionPlot: candidatePlot,
      };
    }
  }

  const qMatches = Array.from(
    t.matchAll(
      /([+-]?\d+(?:\.\d+)?)\s*(?:\\,)?\s*(?:\\mu|μ|u)\s*(?:\\text\{C\}|C)/gi
    )
  );
  const distMatch =
    /(\d+(?:\.\d+)?)\s*(?:\\,)?\s*(?:\\text\{m\}|m)\s*apart/i.exec(t);
  if (qMatches.length === 2 && distMatch) {
    return {
      type: "electric_field",
      title: "Electric Field Lines & Null Point",
      caption: null,
      electricField: {
        charges: [
          { qMicroC: Number(qMatches[0][1]), x: 0 },
          { qMicroC: Number(qMatches[1][1]), x: Number(distMatch[1]) },
        ],
        nullPointX: null,
        unitLabel: "m",
      },
    };
  }

  if (/first[-\s]?order/i.test(t)) {
    let k: number | null = null;
    let unit: "s" | "min" | "hr" | "d" | "yr" = "s";

    const kMatch =
      /(?:rate\s*constant(?:\s*\(?k\)?)?\s*(?:of|is|=|:)?|\bk\s*=)\s*(\d+(?:\.\d+)?)\s*(?:(?:x|×|\*|\\times)\s*10\s*\^?\s*\{?\s*([+-]?\d+)\s*\}?|e([+-]?\d+))?\s*(?:\\text\{)?(s(?:ec)?|min(?:ute)?|h(?:ou)?r|day|year)?/i.exec(
        t
      );
    if (kMatch) {
      const mantissa = Number(kMatch[1]);
      const expStr = kMatch[2] ?? kMatch[3];
      const exp = expStr ? Number(expStr) : 0;
      const computedK = mantissa * Math.pow(10, exp);
      if (Number.isFinite(computedK) && computedK > 0) {
        k = computedK;
        unit = normalizeTimeUnit(kMatch[4]);
      }
    }

    if (k === null) {
      const pctTime =
        /(\d+(?:\.\d+)?)\s*%\s*(?:completed|complete|done|decomposed|consumed|reacted)?[^.\n]{0,30}?\bin\s+(\d+(?:\.\d+)?)\s*(min(?:ute)?s?|s(?:ec(?:ond)?s?)?|h(?:ou)?rs?|days?|years?)/i.exec(
          t
        );
      if (pctTime) {
        const pct = Number(pctTime[1]);
        const time = Number(pctTime[2]);
        if (pct > 0 && pct < 100 && time > 0) {
          k = Math.log(100 / (100 - pct)) / time;
          unit = normalizeTimeUnit(pctTime[3]);
        }
      }
    }

    if (k !== null && k > 0) {
      const tHalf = Math.LN2 / k;
      const pctList = Array.from(
        new Set(
          Array.from(t.matchAll(/(\d+(?:\.\d+)?)\s*%/g))
            .map((m) => Number(m[1]))
            .filter((v) => v > 0 && v < 100)
        )
      ).slice(0, 3);

      const keyPoints: { x: number; y: number; label: string }[] = [
        { x: tHalf, y: 50, label: `t½=${Math.round(tHalf * 10) / 10} ${unit}` },
      ];
      let maxT = tHalf * 2.4;

      const afterMatch =
        /(?:after|at)\s+(\d+(?:\.\d+)?)\s*(min(?:ute)?s?|s(?:ec(?:ond)?s?)?|h(?:ou)?rs?|days?|years?)/i.exec(
          t
        );
      if (afterMatch) {
        const rawVal = Number(afterMatch[1]);
        const rawU = normalizeTimeUnit(afterMatch[2]);
        const tConv = convertTimeToUnit(rawVal, rawU, unit);
        if (tConv > 0) {
          const remPct = 100 * Math.exp(-k * tConv);
          maxT = Math.max(maxT, tConv);
          keyPoints.push({
            x: tConv,
            y: remPct,
            label: `${rawVal} ${rawU} → ${Math.round(remPct)}% left`,
          });
        }
      }

      for (const p of pctList) {
        const tp = Math.log(100 / (100 - p)) / k;
        maxT = Math.max(maxT, tp);
        if (Math.abs(tp - tHalf) > maxT * 0.05) {
          keyPoints.push({
            x: tp,
            y: 100 - p,
            label: `${p}% (${Math.round(tp * 10) / 10} ${unit})`,
          });
        }
      }

      const rawMax = maxT * 1.15;
      const stepRound = rawMax > 200 ? 100 : rawMax > 20 ? 10 : 1;
      const xMax = Math.ceil(rawMax / stepRound) * stepRound;
      const kFixed = k.toFixed(k < 0.001 ? 8 : 6);

      return {
        type: "function_plot",
        title: "First-Order Decay Curve: [R]% vs Time",
        caption: null,
        functionPlot: {
          expression: `100*exp(-${kFixed}*x)`,
          label: "[R](t) %",
          secondExpression: null,
          secondLabel: null,
          xMin: 0,
          xMax,
          shadeFrom: null,
          shadeTo: null,
          yLabel: "[R]%",
          xLabel: unit,
          xPiTicks: false,
          keyPoints: keyPoints.slice(0, 5),
        },
      };
    }
  }

  return null;
}

function buildFallbackBeatsForStep(
  step: LessonStep,
  language: TeachRequest["language"]
): LessonBeat[] {
  const beats: LessonBeat[] = [];
  const stepNum = step.stepNumber;
  const baseVoice =
    language === "hinglish"
      ? step.voiceScript?.trim() || step.speech
      : step.speech;

  if (step.mathLatex) {
    beats.push({
      beatId: `s${stepNum}-b1`,
      kind: "formula",
      label: step.boardHeading,
      text: step.explanation,
      highlightTerms: step.ncertKeywords.slice(0, 2),
      mathLatex: step.mathLatex,
      diagramFocus: step.diagramFocus ?? null,
      speech: capSpokenText(step.speech, 650),
      voiceScript: capSpokenText(baseVoice, 650),
    });
  } else {
    beats.push({
      beatId: `s${stepNum}-b1`,
      kind: "bullet",
      label: "Core Idea",
      text: step.explanation,
      highlightTerms: step.ncertKeywords.slice(0, 2),
      mathLatex: null,
      diagramFocus: step.diagramFocus ?? null,
      speech: capSpokenText(step.speech, 650),
      voiceScript: capSpokenText(baseVoice, 650),
    });
  }

  for (let i = 0; i < Math.min(step.boardLines.length, 3); i++) {
    const line = step.boardLines[i];
    beats.push({
      beatId: `s${stepNum}-b${beats.length + 1}`,
      kind: "bullet",
      label: null,
      text: line,
      highlightTerms: [],
      mathLatex: null,
      diagramFocus: step.diagramFocus ?? null,
      speech: capSpokenText(line, 550),
      voiceScript: capSpokenText(line, 550),
    });
  }

  if (step.takeaway) {
    beats.push({
      beatId: `s${stepNum}-b${beats.length + 1}`,
      kind: "trap",
      label: "Key Takeaway",
      text: step.takeaway,
      highlightTerms: [],
      mathLatex: null,
      diagramFocus: step.diagramFocus ?? null,
      speech: capSpokenText(step.takeaway, 550),
      voiceScript: capSpokenText(step.takeaway, 550),
    });
  }

  return beats;
}

function sanitizeSingleStep(
  step: LessonStep,
  stepIndex: number,
  language: TeachRequest["language"]
): LessonStep {
  const stepNum = stepIndex + 1;
  const cleanHeading = cleanProseText(step.boardHeading);
  const rescued = rescueMathBlocksFromStep(
    step.explanation,
    step.mathLatex,
    cleanHeading
  );

  const expNorm = rescued.explanation
    .toLowerCase()
    .replace(/[*`.\s]+/g, " ")
    .trim();

  const dedupedBoardLines = (step.boardLines ?? [])
    .map(cleanProseText)
    .filter((line) => {
      const lineNorm = line
        .toLowerCase()
        .replace(/[*`.\s]+/g, " ")
        .trim();
      return lineNorm.length > 0 && lineNorm !== expNorm;
    });

  const cleanDiagramFocus = cleanOptionalString(step.diagramFocus);

  const sanitizedBeats: LessonBeat[] = (step.beats ?? [])
    .map((b, bIdx) => {
      const beatSpeech = capSpokenText(repairLatexControlChars(b.speech), 700);
      const beatVoice =
        language === "hinglish"
          ? capSpokenText(
              repairLatexControlChars(b.voiceScript?.trim() || b.speech),
              700
            )
          : beatSpeech;

      return {
        beatId: cleanOptionalString(b.beatId) ?? `s${stepNum}-b${bIdx + 1}`,
        kind: b.kind,
        label: cleanOptionalProse(b.label),
        text: cleanProseText(b.text),
        highlightTerms: (b.highlightTerms ?? [])
          .map(cleanProseText)
          .filter(Boolean),
        mathLatex: formatMultilineMathLatex(b.mathLatex),
        diagramFocus: cleanOptionalString(b.diagramFocus) ?? cleanDiagramFocus,
        speech: beatSpeech,
        voiceScript: beatVoice,
      };
    })
    .filter((b) => b.text.length > 0 && b.speech.length > 0);

  const joinedBeatSpeech =
    sanitizedBeats.length > 0
      ? capSpokenText(sanitizedBeats.map((b) => b.speech).join(" "), 1900)
      : capSpokenText(repairLatexControlChars(step.speech), 1900);

  const joinedBeatVoice =
    sanitizedBeats.length > 0
      ? capSpokenText(
          sanitizedBeats.map((b) => b.voiceScript || b.speech).join(" "),
          1900
        )
      : language === "hinglish"
        ? capSpokenText(
            repairLatexControlChars(step.voiceScript?.trim() || step.speech),
            1900
          )
        : joinedBeatSpeech;

  const baseStep: LessonStep = {
    ...step,
    stepNumber: stepNum,
    title: cleanProseText(step.title),
    boardHeading: cleanHeading,
    explanation: rescued.explanation,
    mathLatex: rescued.mathLatex,
    whyThisStep: cleanOptionalProse(step.whyThisStep),
    takeaway: cleanOptionalProse(step.takeaway),
    priorityTag: step.priorityTag ?? null,
    ncertKeywords: (step.ncertKeywords ?? []).map(cleanProseText),
    microBreakdown: (step.microBreakdown ?? []).map(cleanProseText),
    boardLines:
      dedupedBoardLines.length > 0
        ? dedupedBoardLines
        : sanitizedBeats
            .filter((b) => b.kind !== "formula")
            .map((b) => (b.label ? `**${b.label}:** ${b.text}` : b.text))
            .slice(0, 4),
    highlightFormula: cleanHighlightFormula(step.highlightFormula),
    realLifeExample: cleanOptionalProse(step.realLifeExample),
    diagramFocus: cleanDiagramFocus,
    noteHeading: /^(important\s*note|note|notes|step\s*\d+)$/i.test(
      step.noteHeading.trim()
    )
      ? cleanHeading
      : cleanProseText(step.noteHeading),
    noteBullets: step.noteBullets.map(cleanProseText),
    speech: joinedBeatSpeech,
    voiceScript: joinedBeatVoice,
    beats: sanitizedBeats.length > 0 ? sanitizedBeats : undefined,
  };

  if (!baseStep.beats || baseStep.beats.length === 0) {
    baseStep.beats = buildFallbackBeatsForStep(baseStep, language);
  }

  return baseStep;
}

function sanitizeLesson(
  lesson: LessonPlan,
  req: TeachRequest,
  isProblem: boolean,
  explicitDiagram: boolean,
  isFormulaSheet = false,
  pacing?: LessonPacingConfig,
  guard?: ProblemGuardResult
): LessonPlan {
  const resolvedMode: LessonPlan["mode"] = isProblem ? "problem" : "concept";
  const isUnbounded =
    guard?.initialVerificationStatus === "unbounded_or_ill_posed";
  const isMath = isMathsRequest(req);
  const sanitizedSteps = lesson.steps.map((step, idx) =>
    sanitizeSingleStep(step, idx, req.language)
  );

  const resolvedVisual =
    isUnbounded || isFormulaSheet
      ? null
      : (getValidatedVisualSpec(lesson.visualSpec, req.topic) ??
        inferVisualFallback(req.topic));

  const wantsBoundedMathDiagram =
    resolvedMode === "problem" &&
    !isUnbounded &&
    isMath &&
    resolvedVisual === null &&
    (lesson.needsDiagram || detectMathVisualRequest(req.topic));

  const rawNeedsDiagram =
    isUnbounded || isFormulaSheet
      ? false
      : resolvedMode === "problem"
        ? wantsBoundedMathDiagram
        : explicitDiagram || lesson.needsDiagram;

  const needsDiagram =
    rawNeedsDiagram &&
    !isAbstractTheoryTopic(req.topic, lesson.diagramTitle || lesson.title);

  const baseDiagramLabels = (lesson.diagramLabels ?? [])
    .map((l) => ({
      name: cleanProseText(l.name),
      role: cleanProseText(l.role),
    }))
    .filter((l) => l.name.length > 0);

  const resolvedDiagramLabels = (() => {
    if (!needsDiagram || baseDiagramLabels.length >= 2) {
      return baseDiagramLabels;
    }
    const derived = deriveGeometryDiagramLabels(req.topic);
    if (derived.length === 0) return baseDiagramLabels;
    const merged = [...baseDiagramLabels];
    const seen = new Set(merged.map((l) => l.name.toLowerCase()));
    for (const item of derived) {
      if (!seen.has(item.name.toLowerCase())) {
        merged.push({
          name: cleanProseText(item.name),
          role: cleanProseText(item.role),
        });
        seen.add(item.name.toLowerCase());
      }
    }
    return merged;
  })();

  return {
    ...lesson,
    mode: resolvedMode,
    classLevel: req.classLevel,
    pacingTier: lesson.pacingTier ?? pacing?.tier ?? "standard",
    estimatedMinutes:
      lesson.estimatedMinutes ?? pacing?.estimatedMinutes ?? 4.5,
    title: cleanProseText(lesson.title),
    summary: cleanProseText(lesson.summary),
    problemStatement: cleanOptionalProse(lesson.problemStatement),
    conceptIntuition: cleanOptionalProse(lesson.conceptIntuition),
    givenData: (lesson.givenData ?? []).map((g) => {
      const wrapBare = (raw: string) => {
        const cleaned = cleanProseText(raw);
        return cleaned && !cleaned.includes("$") && /[_^]/.test(cleaned)
          ? `$${cleaned}$`
          : cleaned;
      };
      return {
        symbol: wrapBare(g.symbol),
        value: wrapBare(g.value),
        meaning: cleanProseText(g.meaning),
      };
    }),
    finalAnswer:
      resolvedMode === "problem" && !isUnbounded
        ? sanitizeFinalAnswer(lesson.finalAnswer)
        : null,
    verificationNote:
      resolvedMode === "problem"
        ? isUnbounded
          ? (guard?.singularityReason ??
            cleanOptionalProse(lesson.verificationNote))
          : cleanOptionalProse(lesson.verificationNote)
        : null,
    needsDiagram,
    diagramTitle:
      cleanOptionalString(lesson.diagramTitle) ??
      repairLatexControlChars(lesson.title),
    diagramSearchQuery: cleanOptionalString(lesson.diagramSearchQuery),
    diagramPrompt: cleanOptionalString(lesson.diagramPrompt),
    diagramLabels: resolvedDiagramLabels,
    diagramBlueprint: null,
    visualSpec: resolvedVisual,
    syllabusCheck: lesson.syllabusCheck
      ? {
          ...lesson.syllabusCheck,
          message: cleanOptionalProse(lesson.syllabusCheck.message),
          recommendedTopics: (lesson.syllabusCheck.recommendedTopics ?? []).map(
            cleanProseText
          ),
        }
      : undefined,
    steps: sanitizedSteps,
    workedExample:
      resolvedMode === "problem" || isUnbounded
        ? null
        : lesson.workedExample
          ? {
              title: cleanProseText(lesson.workedExample.title),
              problem: cleanProseText(lesson.workedExample.problem),
              steps: lesson.workedExample.steps.map((s) =>
                cleanProseText(s).replace(/^step\s*\d+\s*[:.\-\u2013]\s*/i, "")
              ),
              finalAnswer:
                sanitizeFinalAnswer(lesson.workedExample.finalAnswer) ??
                cleanProseText(lesson.workedExample.finalAnswer),
            }
          : null,
    examNotes: {
      ...lesson.examNotes,
      coreDefinition: cleanProseText(lesson.examNotes.coreDefinition),
      flowSummary: (lesson.examNotes.flowSummary ?? []).map(cleanProseText),
      examAnswer:
        isUnbounded && guard?.singularityReason
          ? guard.singularityReason
          : cleanOptionalProse(lesson.examNotes.examAnswer),
      keyFormulas: (lesson.examNotes.keyFormulas ?? []).map(
        (f) => cleanHighlightFormula(f) ?? cleanProseText(f)
      ),
      comparisonRows: (lesson.examNotes.comparisonRows ?? []).map((row) =>
        row.map(cleanProseText)
      ),
      commonMistakes: (lesson.examNotes.commonMistakes ?? []).map(
        cleanProseText
      ),
      memoryTrick: cleanOptionalProse(lesson.examNotes.memoryTrick),
      boardExamTip: cleanOptionalProse(lesson.examNotes.boardExamTip),
    },
    keyTerms: lesson.keyTerms.map((kt) => ({
      term: cleanProseText(kt.term),
      definition: cleanProseText(kt.definition),
    })),
    quickChecks: lesson.quickChecks.map((q) => ({
      ...q,
      question: cleanProseText(q.question),
      options: q.options.map(cleanProseText),
      explanation: cleanProseText(q.explanation),
      answerIndex: Math.min(Math.max(0, q.answerIndex), q.options.length - 1),
    })),
    recapRows: (lesson.recapRows ?? []).map((row) => ({
      concept: cleanProseText(row.concept),
      keyPoint: cleanProseText(row.keyPoint),
      formulaOrExample: cleanOptionalProse(row.formulaOrExample),
    })),
    nextTopicSuggestion: cleanOptionalProse(lesson.nextTopicSuggestion),
  };
}

// ============================================================================
// 2-STAGE FAST CLASSROOM ENGINE (Stage 1: Roadmap -> Stage 2: Beat Step -> Wrapup)
// ============================================================================

export async function generateLessonRoadmapWithGemini(
  req: TeachRequest,
  signal?: AbortSignal
): Promise<{ roadmap: LessonRoadmap; model: string }> {
  const ai = createAiClient();
  const explicitDiagram = detectExplicitDiagramRequest(req.topic);
  const isProblem = detectProblemInput(req.topic);
  const isMath = isMathsRequest(req);
  const isFormulaSheet = !isProblem && detectFormulaSheetRequest(req.topic);
  const pacing = classifyLessonPacing(req, isProblem, isFormulaSheet);
  const models = getTextModelChain();

  const guard = analyzeProblem({
    prompt: req.topic,
    classLevel: req.classLevel,
    subject: req.subject,
    language: req.language,
  });
  const guardBlock = buildProblemGuardPromptBlock(guard);
  const isUnbounded =
    guard.initialVerificationStatus === "unbounded_or_ill_posed";

  const teacherName = req.teacherId === "aarav" ? "Aarav Sir" : "Ananya Ma'am";
  const langRule =
    req.language === "hindi"
      ? "Write summary, conceptIntuition, and step goals in crisp Devanagari Hindi (exact English NCERT terms allowed)."
      : req.language === "english"
        ? "Write summary, conceptIntuition, and step goals in crisp Indian English."
        : "Write summary, conceptIntuition, and step goals in natural conversational Roman-Hindi Hinglish + exact English NCERT terms (use Hindi verbs like hai, hota hai, samjhenge).";

  const systemInstruction = [
    `You are ${teacherName}, planning a fast interactive K-12 classroom lesson for Class ${req.classLevel} (${req.subject}).`,
    langRule,
    `PACING TIER: "${pacing.tier}" (${pacing.durationLabel}). Create ${pacing.stepRange} crisp, progressive steps whose estimatedSec total stays within ${pacing.durationLabel}.`,
    isMath ? UNIVERSAL_MATH_VISUAL_INSTRUCTION : "",
    isProblem
      ? "MODE='problem': Copy exact question into problemStatement (wrap math in $...$), fill givenData. Set needsDiagram=false unless a bounded geometry/vector/3D/coordinate diagram helps and visualSpec is null."
      : explicitDiagram
        ? "MODE='concept': Set needsDiagram=true with a 2-4 word English diagramSearchQuery and 4-6 diagramLabels."
        : "MODE='concept': Set needsDiagram=true ONLY for concrete physical/anatomical/circuit/optical structures with an NCERT diagram; else false.",
    `SUBJECT ACCURACY: If "${req.topic}" clearly belongs to another NCERT subject than "${req.subject}", set "subject" to the true NCERT subject and syllabusCheck.status="different_subject".`,
    guardBlock,
    "Also suggest 1 connected next NCERT chapter/topic in 'nextTopicSuggestion' (e.g. for Ohm's Law -> 'Current Electricity').",
    "STRICT JSON: Double-escape LaTeX backslashes. Return ONLY valid JSON matching:",
    `{
  "mode": "problem" | "concept",
  "syllabusCheck": { "status": "in_syllabus" | "foundation_lower_class" | "advanced_higher_class" | "different_subject", "message": string | null, "recommendedTopics": string[] },
  "title": string,
  "subject": string,
  "classLevel": number,
  "summary": string,
  "problemStatement": string | null,
  "conceptIntuition": string | null,
  "givenData": [{ "symbol": string, "value": string, "meaning": string }],
  "pacingTier": "quick" | "standard" | "deep",
  "estimatedMinutes": number,
  "needsDiagram": boolean,
  "diagramTitle": string | null,
  "diagramSearchQuery": string | null,
  "diagramPrompt": string | null,
  "diagramLabels": [{ "name": string, "role": string }],
  "visualSpec": {
    "type": "galvanic_cell" | "function_plot" | "linear_program" | "electric_field",
    "title": string,
    "caption": string | null,
    "galvanicCell": object | null,
    "functionPlot": object | null,
    "linearProgram": object | null,
    "electricField": object | null
  } | null,
  "steps": [
    {
      "stepNumber": number,
      "title": string,
      "goal": string,
      "estimatedSec": number,
      "diagramFocus": string | null
    }
  ],
  "nextTopicSuggestion": string | null
}`,
  ]
    .filter(Boolean)
    .join("\n");

  const userPrompt = `Build a fast lesson roadmap for "${req.topic}" (Class ${req.classLevel}, ${req.subject}, ${req.examMode} mode, ${req.language}) with ${pacing.stepRange} steps (${pacing.durationLabel}).`;

  let lastError: GeminiServiceError | null = null;

  for (let i = 0; i < models.length; i++) {
    const model = models[i];
    const started = Date.now();
    try {
      const rawText = await generateJsonTextFast({
        ai,
        model,
        contents: userPrompt,
        systemInstruction,
        temperature: 0.2,
        maxOutputTokens: 1300,
        thinkingBudget: 0,
        timeoutMs: i === 0 ? 12_000 : 10_000,
        label: `${model}-roadmap`,
        signal,
      });

      if (!rawText) continue;

      const parsedJson = safeParseAiJson(rawText) as Record<string, unknown>;
      if (Array.isArray(parsedJson?.steps) && parsedJson.steps.length > 5) {
        parsedJson.steps = parsedJson.steps.slice(0, 5);
      }

      const validated = LessonRoadmapSchema.safeParse(parsedJson);
      if (!validated.success) {
        const issue = validated.error.issues[0];
        console.warn(
          `[roadmap] ${model} schema issue: ${issue?.path.join(".")}: ${issue?.message}`
        );
        lastError = new GeminiServiceError(
          "INVALID_AI_OUTPUT",
          502,
          "Roadmap format adhoora aaya. Dubara try karo."
        );
        continue;
      }

      const rm = validated.data;
      const resolvedMode: LessonRoadmap["mode"] = isProblem
        ? "problem"
        : "concept";
      const resolvedVisual =
        isUnbounded || isFormulaSheet
          ? null
          : (getValidatedVisualSpec(rm.visualSpec, req.topic) ??
            inferVisualFallback(req.topic));

      const wantsBoundedMathDiagram =
        resolvedMode === "problem" &&
        !isUnbounded &&
        isMath &&
        resolvedVisual === null &&
        (rm.needsDiagram || detectMathVisualRequest(req.topic));

      const rawNeedsDiagram =
        isUnbounded || isFormulaSheet
          ? false
          : resolvedMode === "problem"
            ? wantsBoundedMathDiagram
            : explicitDiagram || rm.needsDiagram;
      const needsDiagram =
        rawNeedsDiagram &&
        !isAbstractTheoryTopic(req.topic, rm.diagramTitle || rm.title);

      const sanitizedRoadmap: LessonRoadmap = {
        ...rm,
        mode: resolvedMode,
        classLevel: req.classLevel,
        pacingTier: pacing.tier,
        estimatedMinutes: Math.max(
          1.5,
          Math.min(8, rm.estimatedMinutes || pacing.estimatedMinutes)
        ),
        title: cleanProseText(rm.title),
        summary: cleanProseText(rm.summary),
        problemStatement: cleanOptionalProse(rm.problemStatement),
        conceptIntuition: cleanOptionalProse(rm.conceptIntuition),
        givenData: (rm.givenData ?? []).map((g) => ({
          symbol: cleanProseText(g.symbol),
          value: cleanProseText(g.value),
          meaning: cleanProseText(g.meaning),
        })),
        needsDiagram,
        diagramTitle:
          cleanOptionalString(rm.diagramTitle) ??
          repairLatexControlChars(rm.title),
        diagramSearchQuery: cleanOptionalString(rm.diagramSearchQuery),
        diagramPrompt: cleanOptionalString(rm.diagramPrompt),
        diagramLabels: (() => {
          const base = (rm.diagramLabels ?? [])
            .map((l) => ({
              name: cleanProseText(l.name),
              role: cleanProseText(l.role),
            }))
            .filter((l) => l.name.length > 0);
          if (!needsDiagram || base.length >= 2) return base;
          const derived = deriveGeometryDiagramLabels(req.topic);
          if (derived.length === 0) return base;
          const merged = [...base];
          const seen = new Set(merged.map((l) => l.name.toLowerCase()));
          for (const item of derived) {
            if (!seen.has(item.name.toLowerCase())) {
              merged.push({
                name: cleanProseText(item.name),
                role: cleanProseText(item.role),
              });
              seen.add(item.name.toLowerCase());
            }
          }
          return merged;
        })(),
        visualSpec: resolvedVisual,
        syllabusCheck: rm.syllabusCheck
          ? {
              ...rm.syllabusCheck,
              message: cleanOptionalProse(rm.syllabusCheck.message),
              recommendedTopics: (rm.syllabusCheck.recommendedTopics ?? []).map(
                cleanProseText
              ),
            }
          : undefined,
        steps: rm.steps.map((s, idx) => ({
          stepNumber: idx + 1,
          title: cleanProseText(s.title),
          goal: cleanProseText(s.goal),
          estimatedSec: Math.max(25, Math.min(150, s.estimatedSec || 60)),
          diagramFocus: cleanOptionalString(s.diagramFocus),
        })),
        nextTopicSuggestion: cleanOptionalProse(rm.nextTopicSuggestion),
      };

      console.log(
        `[roadmap] ${model} (${pacing.tier}, ${sanitizedRoadmap.steps.length} steps) OK in ${Date.now() - started}ms`
      );
      return { roadmap: sanitizedRoadmap, model };
    } catch (err) {
      if (err instanceof GeminiServiceError && err.status === 499) {
        throw err;
      }
      const rawMsg = err instanceof Error ? err.message : String(err);
      console.warn(
        `[roadmap] ${model} FAIL (${Date.now() - started}ms): ${rawMsg.slice(0, 180)}`
      );
      lastError = handleStageTransportError(model, rawMsg);
    }
  }

  throw (
    lastError ??
    new GeminiServiceError(
      "UPSTREAM_ERROR",
      502,
      "Lesson plan generate nahi ho paaya. Dubara try karo."
    )
  );
}

export async function generateLessonStepWithGemini(
  req: TeachStepRequest,
  signal?: AbortSignal
): Promise<{ step: LessonStep; model: string }> {
  const ai = createAiClient();
  const isProblem = req.mode === "problem";
  const isMath = isMathsRequest({ subject: req.subject, topic: req.topic });
  const pacing = getPacingConfigForTier(req.pacingTier, isProblem, false);
  const models = getTextModelChain();

  const guard = analyzeProblem({
    prompt: req.topic,
    classLevel: req.classLevel,
    subject: req.subject,
    language: req.language,
  });
  const guardBlock = buildProblemGuardPromptBlock(guard);

  const teacherVoice =
    req.teacherId === "aarav"
      ? "You are Aarav Sir — India's clearest, warmest NCERT/JEE/NEET mentor."
      : "You are Ananya Ma'am — an empathetic, crystal-clear Indian NCERT teacher.";

  const langRule =
    req.language === "hindi"
      ? `LANGUAGE (Devanagari Hindi): Write all prose and beat speech in natural Devanagari Hindi + accurate NCERT terms. Set every voiceScript to null.`
      : req.language === "english"
        ? `LANGUAGE (Indian English): Write all prose and beat speech strictly in warm, crisp Indian English (zero Hindi words). Set every voiceScript to null.`
        : [
            "LANGUAGE (STRICT HINGLISH): Write explanation, boardLines, beat.text, whyThisStep, takeaway, noteBullets, and beat.speech in natural conversational Roman-Hindi Hinglish + exact English NCERT terms (use Hindi verbs like hai, hota hai, karte hain).",
            `BEAT VOICE SCRIPT: For EVERY beat in 'beats[]', write a warm, human spoken 'voiceScript' (${pacing.beatWords}, 1-2 short natural sentences) in conversational Devanagari Hindi + English NCERT terms, with commas for breathing pauses, ZERO LaTeX backslashes, and under 500 characters.`,
          ].join("\n");

  const systemInstruction = [
    teacherVoice,
    langRule,
    `TASK: Generate ONLY Step ${req.stepNumber} of ${req.totalSteps} for "${req.lessonTitle}" (Class ${req.classLevel} ${req.subject}).`,
    `BEAT-BY-BEAT REVEAL (CRITICAL): Break this step into ${pacing.beatsPerStep} progressive 'beats'. Each beat appears on the board ONE BY ONE while you speak its exact lines:`,
    `- Beat 1 introduces the core idea or formula; subsequent beats unpack symbols, real-life intuition, diagram part, or an exam trap.`,
    `- Each beat.text must be 1 crisp, scannable notebook line (wrap math in $...$, bold key terms). Put pure LaTeX (NO $ or $$) in beat.mathLatex when kind='formula'.`,
    `- Each beat.speech / beat.voiceScript must be ${pacing.beatWords} (1-2 natural spoken sentences) — warm Indian teacher tone, zero robotic bullet reading.`,
    req.diagramLabels.length > 0
      ? `DIAGRAM LABELS AVAILABLE: ${req.diagramLabels.join(", ")}. Set diagramFocus (step & beats) to an exact matching label name when relevant.`
      : "No external diagram labels — set diagramFocus to null.",
    isProblem
      ? "PROBLEM MODE: Put complete vertical derivation steps in step.mathLatex using \\\\begin{aligned}...\\\\end{aligned} (NO $ or $$) without skipping arithmetic. Carry forward exact expressions from previous steps — NEVER invent a different formula or denominator."
      : "CONCEPT MODE: Keep explanation crisp (1-2 sentences) and put high-value memorable points in beats[].",
    ...(isProblem && isMath
      ? [
          GEOMETRY_OPTIMIZATION_PROTOCOL,
          "CANONICAL EQUATION & SYNC LOCK (MANDATORY): Maintain ONE canonical mathematical expression per step. Verify consecutive equations are 100% equivalent before returning JSON. NEVER silently change coefficients, signs, exponents, variables, denominators, stationary points, or trig identities (e.g. Area = (10 cos θ)(8 sin θ) = 80 sin θ cos θ = 40 sin(2θ); NEVER speak a² = 12 or a = 2√3 when S'(a) = 0 gives a = 2). Double-check 2nd derivative sign: > 0 is ALWAYS local MINIMUM, < 0 is local MAXIMUM. Smartboard mathLatex, explanation, beat.text, beat.speech, and voiceScript MUST all use the exact same canonical equations and numerical values.",
        ]
      : []),
    guardBlock,
    "ACCURACY: Double-check every sign, formula, unit, and NCERT fact. Double-escape EVERY LaTeX backslash in JSON strings.",
    "Return ONLY valid JSON matching this single-step schema:",
    `{
  "stepNumber": ${req.stepNumber},
  "title": string,
  "boardHeading": string,
  "explanation": string,
  "mathLatex": string | null,
  "whyThisStep": string | null,
  "takeaway": string | null,
  "priorityTag": "board_imp" | "exam_trap" | "diagram_must" | "formula_key" | "core_concept",
  "ncertKeywords": string[],
  "microBreakdown": string[],
  "boardLines": string[],
  "highlightFormula": string | null,
  "realLifeExample": string | null,
  "diagramFocus": string | null,
  "noteHeading": string,
  "noteBullets": string[],
  "speech": string,
  "voiceScript": string | null,
  "beats": [
    {
      "beatId": "s${req.stepNumber}-b1",
      "kind": "bullet" | "formula" | "example" | "trap" | "diagram_focus" | "table_row",
      "label": string | null,
      "text": string,
      "highlightTerms": string[],
      "mathLatex": string | null,
      "diagramFocus": string | null,
      "speech": string,
      "voiceScript": string | null
    }
  ]
}`,
  ]
    .filter(Boolean)
    .join("\n");

  const userPrompt = [
    `Original Request: "${req.topic}"`,
    `Step ${req.stepNumber}/${req.totalSteps}: "${req.stepTitle}"`,
    `Step Goal: ${req.stepGoal}`,
    req.previousStepTitles.length > 0
      ? `Already Covered: ${req.previousStepTitles.join(" -> ")} (do NOT repeat these).`
      : "This is Step 1 — start with an engaging 1-line hook.",
    req.previousStepEquations && req.previousStepEquations.length > 0
      ? `LOCKED PREVIOUS STEP EQUATIONS (USE EXACTLY — DO NOT ALTER DENOMINATORS OR COEFFICIENTS):\n${req.previousStepEquations.join("\n")}`
      : "",
    req.diagramFocusHint ? `Diagram Focus Hint: ${req.diagramFocusHint}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  let lastError: GeminiServiceError | null = null;

  for (let i = 0; i < models.length; i++) {
    const model = models[i];
    const started = Date.now();
    try {
      const rawText = await generateJsonTextFast({
        ai,
        model,
        contents: userPrompt,
        systemInstruction,
        temperature: isProblem ? 0.15 : 0.28,
        maxOutputTokens: 1900,
        thinkingBudget: isProblem ? 128 : 0,
        timeoutMs: i === 0 ? 16_000 : 12_000,
        label: `${model}-step-${req.stepNumber}`,
        signal,
      });

      if (!rawText) continue;

      const parsedJson = safeParseAiJson(rawText);
      const validated = LessonStepSchema.safeParse(parsedJson);
      if (!validated.success) {
        const issue = validated.error.issues[0];
        console.warn(
          `[step ${req.stepNumber}] ${model} schema issue: ${issue?.path.join(".")}: ${issue?.message}`
        );
        lastError = new GeminiServiceError(
          "INVALID_AI_OUTPUT",
          502,
          "Step content adhoora aaya. Dubara try karo."
        );
        continue;
      }

      let sanitized = sanitizeSingleStep(
        validated.data,
        req.stepNumber - 1,
        req.language
      );

      // Q02 + Q03: Run step-level mathematical & narration consistency gate for ALL math problems
      // (including unbounded/optimization cases so narration drift like a^2 = 12 / a = 2√3 is caught)
      if (isProblem && isMath) {
        const collectStepPayload = (s: LessonStep) => {
          const stepLatex = [
            s.mathLatex ?? "",
            ...(s.beats?.map((b) => b.mathLatex ?? "") ?? []),
          ]
            .map((m) => m.trim())
            .filter(Boolean);
          const stepNarrations = [
            s.explanation,
            s.speech,
            s.voiceScript ?? "",
            ...(s.beats?.flatMap((b) => [
              b.text,
              b.speech,
              b.voiceScript ?? "",
            ]) ?? []),
          ]
            .map((t) => t.trim())
            .filter(Boolean);
          return { stepLatex, stepNarrations };
        };

        const initial = collectStepPayload(sanitized);
        const stepReport = validateMathSolution({
          problemText: req.topic,
          claimedFinalAnswer: null,
          stepMathLatex: initial.stepLatex,
          stepText: [sanitized.boardHeading],
          stepNarrations: initial.stepNarrations,
          retried: false,
        });

        if (stepReport.status === "failed_validation") {
          console.warn(
            "[step " +
              req.stepNumber +
              "-math-qa] " +
              model +
              " failed: " +
              stepReport.summary +
              " — retrying once."
          );
          const retryRaw = await generateJsonTextFast({
            ai,
            model,
            contents: userPrompt + "\n\n" + buildCorrectionFeedback(stepReport),
            systemInstruction,
            temperature: 0.08,
            maxOutputTokens: 2000,
            thinkingBudget: 256,
            timeoutMs: 18_000,
            label: model + "-step-" + req.stepNumber + "-math-retry",
            signal,
          });

          if (!retryRaw) {
            lastError = new GeminiServiceError(
              "INVALID_AI_OUTPUT",
              502,
              stepReport.summary
            );
            continue;
          }

          const retryParsed = LessonStepSchema.safeParse(
            safeParseAiJson(retryRaw)
          );
          if (!retryParsed.success) {
            lastError = new GeminiServiceError(
              "INVALID_AI_OUTPUT",
              502,
              stepReport.summary
            );
            continue;
          }

          const retriedStep = sanitizeSingleStep(
            retryParsed.data,
            req.stepNumber - 1,
            req.language
          );
          const retriedPayload = collectStepPayload(retriedStep);
          const retryReport = validateMathSolution({
            problemText: req.topic,
            claimedFinalAnswer: null,
            stepMathLatex: retriedPayload.stepLatex,
            stepText: [retriedStep.boardHeading],
            stepNarrations: retriedPayload.stepNarrations,
            retried: true,
          });

          if (retryReport.status === "failed_validation") {
            console.warn(
              "[step " +
                req.stepNumber +
                "-math-qa] " +
                model +
                " retry STILL failed: " +
                retryReport.summary +
                " — rejecting."
            );
            lastError = new GeminiServiceError(
              "INVALID_AI_OUTPUT",
              502,
              retryReport.summary
            );
            continue;
          }

          sanitized = retriedStep;
        }
      }

      console.log(
        `[step ${req.stepNumber}/${req.totalSteps}] ${model} (${sanitized.beats?.length ?? 0} beats) OK in ${Date.now() - started}ms`
      );
      return { step: sanitized, model };
    } catch (err) {
      if (err instanceof GeminiServiceError && err.status === 499) {
        throw err;
      }
      const rawMsg = err instanceof Error ? err.message : String(err);
      console.warn(
        `[step ${req.stepNumber}] ${model} FAIL (${Date.now() - started}ms): ${rawMsg.slice(0, 180)}`
      );
      lastError = handleStageTransportError(model, rawMsg);
    }
  }

  throw (
    lastError ??
    new GeminiServiceError(
      "UPSTREAM_ERROR",
      502,
      `Step ${req.stepNumber} load nahi ho paaya. Dubara try karo.`
    )
  );
}

export async function generateLessonWrapupWithGemini(
  req: TeachWrapupRequest,
  signal?: AbortSignal
): Promise<{ wrapup: LessonWrapup; model: string }> {
  const ai = createAiClient();
  const isProblem = req.mode === "problem";
  const isMath = isMathsRequest({ subject: req.subject, topic: req.topic });
  const models = getTextModelChain();

  const guard = analyzeProblem({
    prompt: req.topic,
    classLevel: req.classLevel,
    subject: req.subject,
    language: req.language,
  });
  const guardBlock = buildProblemGuardPromptBlock(guard);
  const isUnbounded =
    guard.initialVerificationStatus === "unbounded_or_ill_posed";

  const langRule =
    req.language === "hindi"
      ? "Write explanations, recapRows, commonMistakes, memoryTrick, and quickChecks in natural Devanagari Hindi."
      : req.language === "english"
        ? "Write everything in crisp Indian English."
        : "Write explanations, recapRows, commonMistakes, memoryTrick, and quickChecks in natural Hinglish; keep examNotes.coreDefinition and examNotes.examAnswer in crisp Board-Exam English.";

  const systemInstruction = [
    `Create the end-of-lesson wrap-up (Check Question, Recap Table, Revision Notes) for "${req.lessonTitle}" (Class ${req.classLevel} ${req.subject}).`,
    langRule,
    "Include 1-2 high-clarity conceptual MCQs in 'quickChecks' (test real understanding, not trivia), 3-5 crisp rows in 'recapRows' for a row-by-row summary table, 3-5 'keyTerms', complete 'examNotes', and 1 connected next NCERT topic in 'nextTopicSuggestion'.",
    isProblem
      ? "PROBLEM MODE: Provide verified 'finalAnswer' (or null if unbounded/ill-posed) and 1-line 'verificationNote'. For bounded optimization problems, keep the exact same verified maximum/minimum conclusion and derivative/sign-test justification across 'finalAnswer', 'verificationNote', and 'examNotes.examAnswer'. ALWAYS set workedExample=null — NEVER re-solve the same problem inside workedExample."
      : "CONCEPT MODE: Set finalAnswer=null, verificationNote=null. Include workedExample ONLY if numerical/math concept fits cleanly; else null.",
    guardBlock,
    "Wrap EVERY math/chemical formula in $...$ and double-escape LaTeX backslashes in JSON.",
    "Return ONLY valid JSON matching:",
    `{
  "finalAnswer": string | null,
  "verificationNote": string | null,
  "workedExample": { "title": string, "problem": string, "steps": string[], "finalAnswer": string } | null,
  "examNotes": {
    "coreDefinition": string,
    "flowSummary": string[],
    "examAnswer": string | null,
    "keyFormulas": string[],
    "comparisonTitle": string | null,
    "comparisonHeaders": string[],
    "comparisonRows": string[][],
    "commonMistakes": string[],
    "memoryTrick": string | null,
    "boardExamTip": string | null
  },
  "keyTerms": [{ "term": string, "definition": string }],
  "quickChecks": [{ "question": string, "options": string[], "answerIndex": number, "explanation": string }],
  "recapRows": [{ "concept": string, "keyPoint": string, "formulaOrExample": string | null }],
  "nextTopicSuggestion": string | null
}`,
  ]
    .filter(Boolean)
    .join("\n");

  const userPrompt = [
    `Topic: "${req.topic}"`,
    `Steps Taught: ${req.stepHeadings.join(" | ") || req.lessonTitle}`,
    req.stepMathLatex && req.stepMathLatex.length > 0
      ? "Canonical Board Equations:\n" +
        req.stepMathLatex.slice(0, 8).join("\n")
      : "",
    req.finalAnswer && !isUnbounded
      ? `Solved Answer Hint: ${req.finalAnswer}`
      : "",
  ]
    .filter(Boolean)
    .join("\n");

  let lastError: GeminiServiceError | null = null;

  for (let i = 0; i < models.length; i++) {
    const model = models[i];
    const started = Date.now();
    try {
      const rawText = await generateJsonTextFast({
        ai,
        model,
        contents: userPrompt,
        systemInstruction,
        temperature: 0.2,
        maxOutputTokens: 1900,
        thinkingBudget: 0,
        timeoutMs: i === 0 ? 16_000 : 12_000,
        label: `${model}-wrapup`,
        signal,
      });

      if (!rawText) continue;

      const parsedJson = safeParseAiJson(rawText);
      const validated = LessonWrapupSchema.safeParse(parsedJson);
      if (!validated.success) {
        const issue = validated.error.issues[0];
        console.warn(
          `[wrapup] ${model} schema issue: ${issue?.path.join(".")}: ${issue?.message}`
        );
        lastError = new GeminiServiceError(
          "INVALID_AI_OUTPUT",
          502,
          "Wrapup notes adhoore aaye."
        );
        continue;
      }

      const w = validated.data;
      const sanitizedWrapup: LessonWrapup = {
        finalAnswer:
          isProblem && !isUnbounded
            ? sanitizeFinalAnswer(w.finalAnswer)
            : null,
        verificationNote: isProblem
          ? isUnbounded
            ? (guard.singularityReason ?? cleanOptionalProse(w.verificationNote))
            : cleanOptionalProse(w.verificationNote)
          : null,
        workedExample:
          isProblem || isUnbounded
            ? null
            : w.workedExample
              ? {
                  title: cleanProseText(w.workedExample.title),
                  problem: cleanProseText(w.workedExample.problem),
                  steps: w.workedExample.steps.map((s) =>
                    cleanProseText(s).replace(
                      /^step\s*\d+\s*[:.\-\u2013]\s*/i,
                      ""
                    )
                  ),
                  finalAnswer:
                    sanitizeFinalAnswer(w.workedExample.finalAnswer) ??
                    cleanProseText(w.workedExample.finalAnswer),
                }
              : null,
        examNotes: {
          ...w.examNotes,
          coreDefinition: cleanProseText(w.examNotes.coreDefinition),
          flowSummary: (w.examNotes.flowSummary ?? []).map(cleanProseText),
          examAnswer:
            isUnbounded && guard.singularityReason
              ? guard.singularityReason
              : cleanOptionalProse(w.examNotes.examAnswer),
          keyFormulas: (w.examNotes.keyFormulas ?? []).map(
            (f) => cleanHighlightFormula(f) ?? cleanProseText(f)
          ),
          comparisonRows: (w.examNotes.comparisonRows ?? []).map((row) =>
            row.map(cleanProseText)
          ),
          commonMistakes: (w.examNotes.commonMistakes ?? []).map(cleanProseText),
          memoryTrick: cleanOptionalProse(w.examNotes.memoryTrick),
          boardExamTip: cleanOptionalProse(w.examNotes.boardExamTip),
        },
        keyTerms: (w.keyTerms ?? []).map((kt) => ({
          term: cleanProseText(kt.term),
          definition: cleanProseText(kt.definition),
        })),
        quickChecks: (w.quickChecks ?? []).map((q) => ({
          ...q,
          question: cleanProseText(q.question),
          options: q.options.map(cleanProseText),
          explanation: cleanProseText(q.explanation),
          answerIndex: Math.min(Math.max(0, q.answerIndex), q.options.length - 1),
        })),
        recapRows: (w.recapRows ?? []).map((row) => ({
          concept: cleanProseText(row.concept),
          keyPoint: cleanProseText(row.keyPoint),
          formulaOrExample: cleanOptionalProse(row.formulaOrExample),
        })),
        nextTopicSuggestion: cleanOptionalProse(w.nextTopicSuggestion),
      };

      let finalWrapup: LessonWrapup = sanitizedWrapup;
      if (isProblem && isMath) {
        const buildWrapupNarrations = (item: LessonWrapup) => [
          item.verificationNote ?? "",
          ...item.recapRows.map(
            (r) =>
              r.concept + " " + r.keyPoint + " " + (r.formulaOrExample ?? "")
          ),
        ];
        const claimedForCheck = isUnbounded
          ? (sanitizedWrapup.verificationNote ?? null)
          : finalWrapup.finalAnswer;

        let report = validateMathSolution({
          problemText: req.topic,
          claimedFinalAnswer: claimedForCheck,
          stepMathLatex: req.stepMathLatex ?? [],
          stepText: req.stepHeadings,
          stepNarrations: buildWrapupNarrations(finalWrapup),
          retried: false,
        });
        let geoReport = validateInscribedTriangleRectangle({
          problemText: req.topic,
          stepMathLatex: req.stepMathLatex ?? [],
          stepNarrations: buildWrapupNarrations(finalWrapup),
          claimedFinalAnswer: finalWrapup.finalAnswer ?? null,
        });
        report = mergeGeometryValidationReport(report, geoReport);

        if (report.status === "failed_validation") {
          console.warn(
            "[wrapup-math-qa] " +
              model +
              " failed: " +
              report.summary +
              " — retrying once."
          );
          try {
            const retryRaw = await generateJsonTextFast({
              ai,
              model,
              contents:
                userPrompt +
                "\n\n" +
                buildCorrectionFeedback(report) +
                (geoReport.correctionPrompt
                  ? "\n\n" + geoReport.correctionPrompt
                  : ""),
              systemInstruction,
              temperature: 0.08,
              maxOutputTokens: 1900,
              thinkingBudget: 256,
              timeoutMs: 18_000,
              label: model + "-wrapup-retry",
              signal,
            });
            if (retryRaw) {
              const retryParsed = LessonWrapupSchema.safeParse(
                safeParseAiJson(retryRaw)
              );
              if (retryParsed.success) {
                const rw = retryParsed.data;
                const retryWrapup: LessonWrapup = {
                  ...finalWrapup,
                  finalAnswer:
                    isProblem && !isUnbounded
                      ? sanitizeFinalAnswer(rw.finalAnswer)
                      : null,
                  verificationNote: isProblem
                    ? isUnbounded
                      ? (guard.singularityReason ??
                        cleanOptionalProse(rw.verificationNote))
                      : cleanOptionalProse(rw.verificationNote)
                    : null,
                  recapRows: (rw.recapRows ?? []).map((row) => ({
                    concept: cleanProseText(row.concept),
                    keyPoint: cleanProseText(row.keyPoint),
                    formulaOrExample: cleanOptionalProse(row.formulaOrExample),
                  })),
                };
                report = validateMathSolution({
                  problemText: req.topic,
                  claimedFinalAnswer: isUnbounded
                    ? (retryWrapup.verificationNote ?? null)
                    : retryWrapup.finalAnswer,
                  stepMathLatex: req.stepMathLatex ?? [],
                  stepText: req.stepHeadings,
                  stepNarrations: buildWrapupNarrations(retryWrapup),
                  retried: true,
                });
                geoReport = validateInscribedTriangleRectangle({
                  problemText: req.topic,
                  stepMathLatex: req.stepMathLatex ?? [],
                  stepNarrations: buildWrapupNarrations(retryWrapup),
                  claimedFinalAnswer: retryWrapup.finalAnswer ?? null,
                });
                report = mergeGeometryValidationReport(report, geoReport);
                finalWrapup = retryWrapup;
              }
            }
          } catch (retryErr) {
            if (
              retryErr instanceof GeminiServiceError &&
              retryErr.status === 499
            ) {
              throw retryErr;
            }
            console.warn(
              "[wrapup-math-qa] retry error:",
              retryErr instanceof Error ? retryErr.message : String(retryErr)
            );
          }
        }
        finalWrapup = {
          ...finalWrapup,
          mathVerification: report,
          verificationNote: buildSafeVerificationNote(
            report,
            finalWrapup.verificationNote,
            isUnbounded,
            guard.singularityReason
          ),
        };
      }

      console.log(`[wrapup] ${model} OK in ${Date.now() - started}ms`);
      return { wrapup: finalWrapup, model };
    } catch (err) {
      if (err instanceof GeminiServiceError && err.status === 499) {
        throw err;
      }
      const rawMsg = err instanceof Error ? err.message : String(err);
      console.warn(
        `[wrapup] ${model} FAIL (${Date.now() - started}ms): ${rawMsg.slice(0, 180)}`
      );
      lastError = handleStageTransportError(model, rawMsg);
    }
  }

  throw (
    lastError ??
    new GeminiServiceError(
      "UPSTREAM_ERROR",
      502,
      "Revision wrap-up generate nahi ho paaya."
    )
  );
}

// ============================================================================
// FULL SINGLE-PASS LESSON GENERATOR (with ProblemGuard + Math Validation)
// ============================================================================

function logTeachJsonParseFailure(
  model: string,
  rawText: string,
  started: number,
  finishReason: unknown,
  parseErr: unknown
): void {
  const message =
    parseErr instanceof Error ? parseErr.message : String(parseErr);
  const positionMatch = message.match(/\bposition\s+(\d+)/i);
  const errorPosition = positionMatch ? Number(positionMatch[1]) : null;
  let snippetStart =
    errorPosition === null ? 0 : Math.max(0, errorPosition - 60);
  let snippetEnd =
    errorPosition === null
      ? Math.min(rawText.length, 120)
      : Math.min(rawText.length, errorPosition + 60);

  if (errorPosition !== null && snippetEnd - snippetStart < 120) {
    snippetStart = Math.max(
      0,
      Math.min(rawText.length - 120, errorPosition - 60)
    );
    snippetEnd = Math.min(rawText.length, snippetStart + 120);
  }

  const snippet = rawText.slice(snippetStart, snippetEnd);
  console.warn(
    `[teach] ${model} bad JSON (${Date.now() - started}ms; finishReason=${String(finishReason ?? "unavailable")}; position=${errorPosition ?? "unknown"}): ${message.slice(0, 120)}; snippet=${JSON.stringify(snippet)}`
  );
}

export async function generateLessonWithGemini(
  req: TeachRequest,
  signal?: AbortSignal
): Promise<{ lesson: LessonPlan; model: string }> {
  const ai = createAiClient();
  const explicitDiagram = detectExplicitDiagramRequest(req.topic);
  const isProblem = detectProblemInput(req.topic);
  const isMath = isMathsRequest(req);
  const isFormulaSheet = !isProblem && detectFormulaSheetRequest(req.topic);
  const pacing = classifyLessonPacing(req, isProblem, isFormulaSheet);
  const models = getTextModelChain();

  const guard = analyzeProblem({
    prompt: req.topic,
    classLevel: req.classLevel,
    subject: req.subject,
    language: req.language,
  });
  const guardBlock = buildProblemGuardPromptBlock(guard);
  const isUnbounded =
    guard.initialVerificationStatus === "unbounded_or_ill_posed";

  const systemInstruction = buildLessonSystemInstruction(
    req,
    isProblem,
    explicitDiagram,
    isFormulaSheet,
    pacing,
    guardBlock
  );

  const hinglishReminder =
    req.language === "hinglish"
      ? "CRITICAL LANGUAGE RULE: Write explanation, boardLines, whyThisStep, takeaway, and noteBullets strictly in natural conversational Roman-Hindi Hinglish (with Hindi verbs like hai, hota hai, karte hain — NEVER pure English sentences). "
      : "";

  let lastError: GeminiServiceError | null = null;
  const attempts: string[] = [];

  for (let i = 0; i < models.length; i++) {
    const model = models[i];
    const timeoutMs =
      i === 0 ? pacing.timeoutFirstMs : pacing.timeoutFallbackMs;
    const started = Date.now();
    let candidateFinishReason: unknown;

    try {
      const promptText = isProblem
        ? `Solve clearly & accurately in ${req.language}. ${hinglishReminder}${pacing.promptHint} Keep 'explanation' to 1-2 short plain sentences (put ALL \\begin{aligned} math and full intermediate simplification ONLY inside 'mathLatex'). Maintain strict formula continuity across every step and keep spoken narration 100% consistent with board equations. Include priorityTag on every step and verificationNote:\n\n${req.topic}`
        : isFormulaSheet
          ? `Create a COMPLETE, ACCURATE Class ${req.classLevel} (${req.subject}) NCERT reference/formula sheet for "${req.topic}" strictly in ${req.language}. ${hinglishReminder}${pacing.promptHint} Cover EVERY standard formula, identity, property, or reaction in 4-5 well-organized category steps with ZERO repetition and verified signs/domains. Put grouped formulas in 'mathLatex' and wrap all inline math in $...$.`
          : `Teach "${req.topic}" for Class ${req.classLevel} (${req.subject}) strictly in ${req.language} in ${pacing.stepRange} well-paced steps (${pacing.durationLabel}) with **bold NCERT keywords** and accurate examNotes. ${hinglishReminder}${pacing.promptHint} ${
              explicitDiagram
                ? "Set needsDiagram=true with a 2-4 word English diagramSearchQuery and 4-6 diagramLabels."
                : "Set needsDiagram=true ONLY for concrete physical/anatomical structures."
            }`;

      const rawText = await generateJsonTextFast({
        ai,
        model,
        contents: promptText,
        systemInstruction,
        temperature: isProblem || isFormulaSheet ? 0.15 : 0.28,
        maxOutputTokens: pacing.maxOutputTokens,
        thinkingBudget: pacing.thinkingBudget,
        timeoutMs,
        label: model,
        signal,
        onFinishReason: (finishReason) => {
          candidateFinishReason = finishReason;
        },
      });

      if (!rawText) {
        attempts.push(`${model}:EMPTY(${Date.now() - started}ms)`);
        lastError = new GeminiServiceError(
          "INVALID_AI_OUTPUT",
          502,
          "AI ne empty response bheja. Dubara try karo."
        );
        continue;
      }

      let parsedJson: unknown;
      try {
        parsedJson = safeParseAiJson(rawText);
      } catch (parseErr) {
        attempts.push(`${model}:BAD_JSON(${Date.now() - started}ms)`);
        logTeachJsonParseFailure(
          model,
          rawText,
          started,
          candidateFinishReason,
          parseErr
        );
        lastError = new GeminiServiceError(
          "INVALID_AI_OUTPUT",
          502,
          "AI response adhoora aaya. Dubara try karo."
        );
        continue;
      }

      const validated = LessonPlanSchema.safeParse(parsedJson);
      if (!validated.success) {
        attempts.push(`${model}:SCHEMA(${Date.now() - started}ms)`);
        const issue = validated.error.issues[0];
        const hint = issue
          ? `${issue.path.join(".")}: ${issue.message}`
          : "schema mismatch";
        console.warn(`[teach] ${model} schema issue: ${hint}`);
        lastError = new GeminiServiceError(
          "INVALID_AI_OUTPUT",
          502,
          `Incomplete lesson structure (${hint}).`
        );
        continue;
      }

      let finalLesson = sanitizeLesson(
        validated.data,
        req,
        isProblem,
        explicitDiagram,
        isFormulaSheet,
        pacing,
        guard
      );

      // Q02 + Q03: Validate ALL math problems (including unbounded optimization) for derivation/narration drift
      if (isProblem && isMath) {
        const collectFullPayload = (lp: LessonPlan) => ({
          stepLatex: lp.steps
            .flatMap((s) => [
              s.mathLatex ?? "",
              ...(s.beats?.map((b) => b.mathLatex ?? "") ?? []),
            ])
            .map((m) => m.trim())
            .filter(Boolean),
          stepHeadings: lp.steps.map((s) => s.boardHeading),
          stepNarrations: lp.steps
            .flatMap((s) => [
              s.explanation,
              s.speech,
              s.voiceScript ?? "",
              ...(s.beats?.flatMap((b) => [
                b.text,
                b.speech,
                b.voiceScript ?? "",
              ]) ?? []),
            ])
            .map((t) => t.trim())
            .filter(Boolean),
        });

        const initial = collectFullPayload(finalLesson);
        const claimedForCheck = isUnbounded
          ? (finalLesson.verificationNote ?? null)
          : finalLesson.finalAnswer;

        let report = validateMathSolution({
          problemText: req.topic,
          claimedFinalAnswer: claimedForCheck,
          stepMathLatex: initial.stepLatex,
          stepText: initial.stepHeadings,
          stepNarrations: initial.stepNarrations,
          retried: false,
        });
        let geoReport = validateInscribedTriangleRectangle({
          problemText: req.topic,
          stepMathLatex: initial.stepLatex,
          stepNarrations: initial.stepNarrations,
          claimedFinalAnswer: finalLesson.finalAnswer ?? null,
        });
        report = mergeGeometryValidationReport(report, geoReport);

        const proofAudit = !isUnbounded
          ? auditOptimizationExtremumProof({
              problemText: req.topic,
              stepMathLatex: initial.stepLatex,
              stepNarrations: initial.stepNarrations,
              finalAnswer: finalLesson.finalAnswer,
              examAnswer: finalLesson.examNotes.examAnswer,
            })
          : {
              applicable: false,
              passed: true,
              reason: null,
              correctionPrompt: null,
            };

        const needsProofRetry =
          report.status !== "failed_validation" &&
          proofAudit.applicable &&
          !proofAudit.passed;

        if (report.status === "failed_validation" || needsProofRetry) {
          const retryReason =
            report.status === "failed_validation"
              ? report.summary
              : (proofAudit.reason ?? "missing explicit max/min proof");
          const retryFeedback =
            report.status === "failed_validation"
              ? buildCorrectionFeedback(report) +
                (geoReport.correctionPrompt
                  ? "\n\n" + geoReport.correctionPrompt
                  : "")
              : (proofAudit.correctionPrompt ?? "");

          console.warn(
            `[teach-math-qa] ${model} ${
              needsProofRetry ? "proof-check" : "failed"
            }: ${retryReason} — retrying once.`
          );
          try {
            const retryStarted = Date.now();
            let retryFinishReason: unknown;
            const retryRaw = await generateJsonTextFast({
              ai,
              model,
              contents: promptText + "\n\n" + retryFeedback,
              systemInstruction,
              temperature: 0.08,
              maxOutputTokens: pacing.maxOutputTokens,
              thinkingBudget: Math.max(256, pacing.thinkingBudget),
              timeoutMs,
              label: `${model}-math-retry`,
              signal,
              onFinishReason: (finishReason) => {
                retryFinishReason = finishReason;
              },
            });
            if (retryRaw) {
              let retryParsed: unknown;
              let retryParseSucceeded = false;
              try {
                retryParsed = safeParseAiJson(retryRaw);
                retryParseSucceeded = true;
              } catch (retryParseErr) {
                logTeachJsonParseFailure(
                  `${model}-math-retry`,
                  retryRaw,
                  retryStarted,
                  retryFinishReason,
                  retryParseErr
                );
              }

              if (retryParseSucceeded) {
                const retryValidated = LessonPlanSchema.safeParse(retryParsed);
                if (retryValidated.success) {
                  const retriedLesson = sanitizeLesson(
                    retryValidated.data,
                    req,
                    isProblem,
                    explicitDiagram,
                    isFormulaSheet,
                    pacing,
                    guard
                  );
                  const retriedPayload = collectFullPayload(retriedLesson);
                  const retriedMathReport = validateMathSolution({
                    problemText: req.topic,
                    claimedFinalAnswer: isUnbounded
                      ? (retriedLesson.verificationNote ?? null)
                      : retriedLesson.finalAnswer,
                    stepMathLatex: retriedPayload.stepLatex,
                    stepText: retriedPayload.stepHeadings,
                    stepNarrations: retriedPayload.stepNarrations,
                    retried: true,
                  });
                  const retriedGeoReport = validateInscribedTriangleRectangle({
                    problemText: req.topic,
                    stepMathLatex: retriedPayload.stepLatex,
                    stepNarrations: retriedPayload.stepNarrations,
                    claimedFinalAnswer: retriedLesson.finalAnswer ?? null,
                  });
                  const mergedRetriedReport = mergeGeometryValidationReport(
                    retriedMathReport,
                    retriedGeoReport
                  );

                  if (
                    !needsProofRetry ||
                    mergedRetriedReport.status !== "failed_validation"
                  ) {
                    report = mergedRetriedReport;
                    finalLesson = retriedLesson;
                  }
                }
              }
            }
          } catch (retryErr) {
            if (
              retryErr instanceof GeminiServiceError &&
              retryErr.status === 499
            ) {
              throw retryErr;
            }
            console.warn(
              "[teach-math-qa] retry error:",
              retryErr instanceof Error ? retryErr.message : String(retryErr)
            );
          }
        }

        finalLesson = {
          ...finalLesson,
          mathVerification: report,
          verificationNote: buildSafeVerificationNote(
            report,
            finalLesson.verificationNote,
            isUnbounded,
            guard.singularityReason
          ),
        };
      }

      const modeLabel = isProblem
        ? "problem"
        : isFormulaSheet
          ? "formula_sheet"
          : "concept";
      console.log(
        `[teach] ${model} (${modeLabel}/${pacing.tier}) OK in ${Date.now() - started}ms`
      );
      return {
        lesson: finalLesson,
        model,
      };
    } catch (err) {
      if (err instanceof GeminiServiceError && err.status === 499) {
        throw err;
      }
      const rawMsg = err instanceof Error ? err.message : String(err);
      const failTag = rawMsg.startsWith("TIMEOUT:")
        ? "TIMEOUT"
        : /503|unavailable|high demand|overloaded/i.test(rawMsg)
          ? "503"
          : /429|quota|rate limit|resource_exhausted/i.test(rawMsg)
            ? "429"
            : /404|not found/i.test(rawMsg)
              ? "404"
              : "ERR";
      attempts.push(`${model}:${failTag}(${Date.now() - started}ms)`);
      console.warn(
        `[teach] ${model} FAIL (${Date.now() - started}ms): ${rawMsg.slice(0, 220)}`
      );

      lastError = handleStageTransportError(model, rawMsg);
    }
  }

  if (attempts.length > 0) {
    console.warn(`[teach] all attempts failed: ${attempts.join(" -> ")}`);
  }

  throw (
    lastError ??
    new GeminiServiceError(
      "UPSTREAM_ERROR",
      502,
      "Sabhi models abhi busy hain. Ek baar dubara try karo."
    )
  );
}

function wrapPcmAsWav(pcm: Buffer, sampleRate = 24000): Buffer {
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const header = Buffer.alloc(44);

  header.write("RIFF", 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write("data", 36);
  header.writeUInt32LE(pcm.length, 40);

  return Buffer.concat([header, pcm]);
}

function toPlayableWavBuffer(base64Data: string, mimeType: string): Buffer {
  const raw = Buffer.from(base64Data, "base64");
  if (
    raw.length > 12 &&
    raw.subarray(0, 4).toString("ascii") === "RIFF" &&
    raw.subarray(8, 12).toString("ascii") === "WAVE"
  ) {
    return raw;
  }
  const rateMatch = /rate=(\d+)/i.exec(mimeType);
  const sampleRate = rateMatch ? Number(rateMatch[1]) : 24000;
  return wrapPcmAsWav(raw, Number.isFinite(sampleRate) ? sampleRate : 24000);
}

export async function generateSpeechWithGemini(input: {
  text: string;
  teacherId: "aarav" | "ananya";
  language: "hinglish" | "english" | "hindi";
}): Promise<{ model: string; wavBuffer: Buffer }> {
  const ai = createAiClient();
  const models = getTtsModelChain();
  const voiceName = input.teacherId === "aarav" ? "Orus" : "Kore";

  let lastMsg = "Could not generate TTS audio.";

  for (const model of models) {
    const started = Date.now();
    try {
      const response = await withTimeout(
        ai.models.generateContent({
          model,
          contents: [{ role: "user", parts: [{ text: input.text }] }],
          config: {
            responseModalities: ["AUDIO"],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName },
              },
            },
          },
        }),
        8_000,
        `tts-${model}`
      );

      const parts = response.candidates?.[0]?.content?.parts ?? [];
      const audioPart = parts.find(
        (p) =>
          p.inlineData?.data &&
          (!p.inlineData.mimeType || p.inlineData.mimeType.startsWith("audio/"))
      );

      if (audioPart?.inlineData?.data) {
        const mimeType = audioPart.inlineData.mimeType || "audio/wav";
        const wavBuffer = toPlayableWavBuffer(
          audioPart.inlineData.data,
          mimeType
        );
        console.log(
          `[tts] ${model} (${voiceName}) OK in ${Date.now() - started}ms`
        );
        return { model, wavBuffer };
      }

      lastMsg = `${model} returned no audio data.`;
      markModelUnhealthy(`tts:${model}`, DEFAULT_COOLDOWN_MS);
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : String(err);
      lastMsg = formatReadableError(rawMsg);
      console.warn(
        `[tts] ${model} FAIL (${Date.now() - started}ms): ${lastMsg}`
      );
      const isNotFound = /404|not found|unsupported/i.test(rawMsg);
      markModelUnhealthy(
        `tts:${model}`,
        isNotFound ? NOT_FOUND_COOLDOWN_MS : DEFAULT_COOLDOWN_MS
      );
      if (/429|quota|rate limit|resource_exhausted/i.test(rawMsg)) {
        break;
      }
    }
  }

  throw new GeminiServiceError("UPSTREAM_ERROR", 502, lastMsg);
}

function buildDoubtCacheKey(req: DoubtRequest): string {
  const norm = (val: string | number | null | undefined) =>
    String(val ?? "")
      .trim()
      .toLowerCase()
      .replace(/\s+/g, " ");

  return [
    norm(req.kind),
    norm(req.classLevel),
    norm(req.subject),
    norm(req.language),
    norm(req.teacherId),
    norm(req.lessonTitle),
    norm(req.question),
  ].join("::");
}

export async function answerStepDoubtWithGemini(
  req: DoubtRequest
): Promise<{ answer: string; quickTip: string | null; model: string }> {
  const cacheKey = buildDoubtCacheKey(req);
  const cached = doubtCache.get(cacheKey);
  if (cached && Date.now() < cached.expiresAt) {
    return {
      answer: cached.answer,
      quickTip: cached.quickTip,
      model: cached.model,
    };
  }

  const ai = createAiClient();
  const models = getTextModelChain();

  const teacherName = req.teacherId === "aarav" ? "Aarav Sir" : "Ananya Ma'am";
  const langInstruction =
    req.language === "hindi"
      ? "Write strictly in clear, warm Devanagari Hindi (exact NCERT scientific terms stay accurate)."
      : req.language === "english"
        ? "Write strictly in clear, warm Indian English."
        : "Write strictly in natural conversational Hinglish (Roman Hindi verbs/connectors like hai, hota hai, matlab, isliye + exact English NCERT terms). NEVER write pure English sentences.";

  const systemInstruction = [
    `You are ${teacherName}, answering a student's live in-class doubt for Class ${req.classLevel} (${req.subject}).`,
    langInstruction,
    req.kind === "keyword"
      ? "TASK: Explain the NCERT keyword in 2 crisp, beginner-friendly sentences in context of this lesson, plus a 1-sentence memory/exam tip in 'quickTip'."
      : "TASK: Answer the student's specific doubt about the current step in 2 to 3 crisp, direct sentences with zero fluff, plus a 1-sentence analogy or exam warning in 'quickTip'.",
    "LATEX RULE: Wrap any math/chemical formula in $...$ and DOUBLE-ESCAPE LaTeX backslashes in JSON strings.",
    'Return ONLY valid JSON: { "answer": string, "quickTip": string | null }',
  ].join("\n");

  const userPrompt = [
    `Lesson: ${req.lessonTitle}`,
    req.stepHeading ? `Current Step: ${req.stepHeading}` : "",
    req.stepExplanation ? `Step Context: ${req.stepExplanation}` : "",
    req.kind === "keyword"
      ? `Explain this NCERT term simply: "${req.question}"`
      : `Student's Doubt: "${req.question}"`,
  ]
    .filter(Boolean)
    .join("\n");

  let lastError: GeminiServiceError | null = null;

  for (const model of models) {
    const started = Date.now();
    try {
      const rawText = await generateJsonTextFast({
        ai,
        model,
        contents: userPrompt,
        systemInstruction,
        temperature: 0.25,
        maxOutputTokens: 600,
        thinkingBudget: 0,
        timeoutMs: 15_000,
        label: `${model}-doubt`,
      });

      if (!rawText) continue;

      const parsed = safeParseAiJson(rawText) as {
        answer?: string;
        quickTip?: string | null;
      };
      const cleanAnswer = cleanOptionalProse(parsed.answer);
      if (!cleanAnswer) continue;

      const result = {
        answer: cleanAnswer,
        quickTip: cleanOptionalProse(parsed.quickTip),
        model,
      };

      if (doubtCache.size >= DOUBT_CACHE_MAX) {
        const oldestKey = doubtCache.keys().next().value;
        if (oldestKey !== undefined) doubtCache.delete(oldestKey);
      }
      doubtCache.set(cacheKey, {
        ...result,
        expiresAt: Date.now() + DOUBT_CACHE_TTL_MS,
      });

      console.log(
        `[doubt] ${model} (${req.kind}) OK in ${Date.now() - started}ms`
      );
      return result;
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : String(err);
      console.warn(`[doubt] ${model} FAIL: ${rawMsg.slice(0, 180)}`);
      lastError = handleStageTransportError(model, rawMsg);
    }
  }

  throw (
    lastError ??
    new GeminiServiceError(
      "UPSTREAM_ERROR",
      502,
      "Doubt answer load nahi ho paaya. Ek baar dubara try karo."
    )
  );
}