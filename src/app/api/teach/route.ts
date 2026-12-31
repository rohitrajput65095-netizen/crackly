import { NextResponse } from "next/server";
import {
  GeminiServiceError,
  generateLessonRoadmapWithGemini,
  generateLessonStepWithGemini,
  generateLessonWithGemini,
  generateLessonWrapupWithGemini,
} from "@/lib/gemini";
import type { ContractLanguageMode } from "@/lib/lessonContract";
import {
  analyzeProblem,
  type ProblemGuardResult,
} from "@/lib/problemGuard";
import {
  resolveVisualGate,
  type VisualGateDecision,
} from "@/lib/visualGate";
import {
  TeachRequestSchema,
  TeachStepRequestSchema,
  TeachWrapupRequestSchema,
  type TeachApiResponse,
  type TeachRoadmapApiResponse,
  type TeachStepApiResponse,
  type TeachWrapupApiResponse,
} from "@/types/lesson";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

type AnyTeachResponse =
  | TeachApiResponse
  | TeachRoadmapApiResponse
  | TeachStepApiResponse
  | TeachWrapupApiResponse;

type TeachStageName = "roadmap" | "step" | "wrapup" | "full";

export interface TeachContractMeta {
  problemSpec: ProblemGuardResult["problemSpec"];
  verificationStatus: ProblemGuardResult["initialVerificationStatus"];
  singularityRoots: number[];
  singularityReason: string | null;
  validatorWarning: ProblemGuardResult["validatorWarning"];
  visualGate: VisualGateDecision["gate"];
  visualBlockedReason: string | null;
}

type GuardedResponse<T> = T & {
  contractMeta?: TeachContractMeta;
};

// Bounded strictly beneath maxDuration = 60s with >= 6s buffer for JSON/cold-start overhead
const STAGE_HARD_TIMEOUT_MS: Record<TeachStageName, number> = {
  roadmap: 26_000,
  step: 34_000,
  wrapup: 32_000,
  full: 54_000,
};

function normalizeLanguage(raw: unknown): ContractLanguageMode {
  if (typeof raw !== "string") return "hinglish";
  const lower = raw.trim().toLowerCase();
  if (lower === "english" || lower === "en") return "english";
  if (lower === "hindi" || lower === "hi") return "hindi";
  return "hinglish";
}

function extractExplicitLanguageFromPrompt(
  raw: string
): ContractLanguageMode | null {
  const text = raw.trim();
  if (!text) return null;

  if (
    /\b(?:in\s+hinglish|hinglish\s+(?:mein|me|language)|explain\s+in\s+hinglish|teach\s+in\s+hinglish)\b/i.test(
      text
    )
  ) {
    return "hinglish";
  }
  if (
    /\b(?:in\s+(?:pure\s+|simple\s+|clear\s+)?hindi|hindi\s+(?:mein|me|language)|explain\s+in\s+hindi|teach\s+in\s+hindi|devanagari)\b/i.test(
      text
    ) ||
    /हिं?दी\s*में/.test(text)
  ) {
    return "hindi";
  }
  if (
    /\b(?:in\s+(?:simple\s+|clear\s+|pure\s+)?english|english\s+(?:mein|me|only|language)|explain\s+in\s+english|teach\s+in\s+english|strictly\s+english)\b/i.test(
      text
    )
  ) {
    return "english";
  }
  return null;
}

function normalizeClassLevel(raw: unknown): number {
  if (typeof raw === "number" && Number.isFinite(raw)) {
    return Math.min(12, Math.max(1, Math.round(raw)));
  }
  if (typeof raw === "string") {
    const match = raw.match(/\d+/);
    if (match) {
      const parsed = Number(match[0]);
      if (Number.isFinite(parsed)) {
        return Math.min(12, Math.max(1, Math.round(parsed)));
      }
    }
  }
  return 10;
}

function extractExplicitClassFromPrompt(raw: string): number | null {
  const text = raw.trim();
  if (!text) return null;

  const patterns = [
    /\b(?:class|grade|std\.?|standard|kaksha)\s*[-:]?\s*(1[0-2]|[1-9])(?:st|nd|rd|th)?\b/i,
    /कक्षा\s*[-:]?\s*(1[0-2]|[1-9])\b/i,
    /\b(1[0-2]|[1-9])(?:st|nd|rd|th)\s+(?:class|grade|std\.?|board|cbse|ncert|physics|chemistry|biology|maths?|mathematics|science|economics|accountancy|history|geography|english|hindi|evs)\b/i,
  ];

  for (const re of patterns) {
    const m = re.exec(text);
    if (m) {
      const parsed = Number(m[1]);
      if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 12) {
        return parsed;
      }
    }
  }
  return null;
}

function extractExplicitSubjectFromPrompt(raw: string): string | null {
  const text = raw.trim();
  if (!text) return null;

  const lead = text.slice(0, 64);
  const hasExplicitHeaderCue =
    /\b(?:class|grade|std\.?|kaksha)\s*(?:1[0-2]|[1-9])\b|^\s*[A-Za-z ]{3,22}:/i.test(
      lead
    );
  if (!hasExplicitHeaderCue) return null;

  const subjectAliases: Array<[RegExp, string]> = [
    [/\bphysics\b/i, "Physics"],
    [/\bchemistry\b/i, "Chemistry"],
    [/\b(?:biology|zoology|botany)\b/i, "Biology"],
    [/\b(?:mathematics|maths|math)\b/i, "Mathematics"],
    [/\b(?:computer\s+science|cs|python|informatics)\b/i, "Computer Science"],
    [/\b(?:economics|eco)\b/i, "Economics"],
    [/\b(?:accountancy|accounts)\b/i, "Accountancy"],
    [/\bbusiness\s+studies\b/i, "Business Studies"],
    [/\bgeography\b/i, "Geography"],
    [/\bhistory\b/i, "History"],
    [/\b(?:civics|political\s+science)\b/i, "Political Science"],
    [/\b(?:evs|environmental\s+studies)\b/i, "EVS"],
    [/\bscience\b/i, "Science"],
    [/\benglish\b/i, "English"],
    [/\bhindi\b/i, "Hindi"],
  ];

  for (const [re, canonical] of subjectAliases) {
    if (re.test(lead)) return canonical;
  }
  return null;
}

function pickFirstString(
  obj: Record<string, unknown>,
  keys: readonly string[]
): string {
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === "string" && val.trim().length > 0) {
      return val.trim();
    }
  }
  return "";
}

function buildContractMeta(data: unknown): TeachContractMeta | null {
  if (typeof data !== "object" || data === null) return null;
  const record = data as Record<string, unknown>;

  const prompt = pickFirstString(record, [
    "topic",
    "prompt",
    "question",
    "problem",
    "chapterTitle",
    "title",
  ]);
  if (!prompt) return null;

  const explicitClass = extractExplicitClassFromPrompt(prompt);
  const explicitSubject = extractExplicitSubjectFromPrompt(prompt);
  const explicitLanguage = extractExplicitLanguageFromPrompt(prompt);

  const subject =
    explicitSubject ??
    (pickFirstString(record, ["subject", "subjectName"]) || "General");
  const classLevel =
    explicitClass ??
    normalizeClassLevel(
      record.classLevel ?? record.grade ?? record.studentClass ?? record.classNum
    );
  const language =
    explicitLanguage ??
    normalizeLanguage(record.language ?? record.languageMode ?? record.lang);

  const guard = analyzeProblem({
    prompt,
    classLevel,
    subject,
    language,
  });

  const visual = resolveVisualGate(
    guard.problemSpec,
    guard.initialVerificationStatus
  );

  return {
    problemSpec: guard.problemSpec,
    verificationStatus: guard.initialVerificationStatus,
    singularityRoots: guard.singularityRoots,
    singularityReason: guard.singularityReason,
    validatorWarning: guard.validatorWarning,
    visualGate: visual.gate,
    visualBlockedReason: visual.blockedReason,
  };
}

function buildHeaders(
  stage: TeachStageName,
  startedAt: number,
  contractMeta?: TeachContractMeta | null,
  model?: string | null,
  language?: ContractLanguageMode | null
): HeadersInit {
  const headers: Record<string, string> = {
    "Cache-Control": "no-store, max-age=0",
    "X-Crackly-Stage": stage,
    "X-Crackly-Duration-Ms": String(Date.now() - startedAt),
  };

  if (model) {
    headers["X-Crackly-Model"] = model;
  }

  if (language) {
    headers["X-Crackly-Language"] = language;
  }

  if (contractMeta) {
    headers["X-Crackly-Class-Level"] = String(
      contractMeta.problemSpec.classLevel
    );
    headers["X-Crackly-Problem-Type"] = contractMeta.problemSpec.problemType;
    headers["X-Crackly-Verification-Status"] = contractMeta.verificationStatus;
    headers["X-Crackly-Visual-Allowed"] = contractMeta.visualGate.allowed
      ? "1"
      : "0";
    headers["X-Crackly-Visual-Type"] =
      contractMeta.visualGate.visualType ?? "none";
  }

  return headers;
}

function withRouteTimeout<T>(
  run: (signal: AbortSignal) => Promise<T>,
  ms: number,
  stage: TeachStageName,
  externalSignal?: AbortSignal
): Promise<T> {
  return new Promise((resolve, reject) => {
    if (externalSignal?.aborted) {
      reject(
        new GeminiServiceError(
          "UPSTREAM_ERROR",
          499,
          "Request cancel kar di gayi."
        )
      );
      return;
    }

    const controller = new AbortController();

    const cleanup = () => {
      clearTimeout(timer);
      externalSignal?.removeEventListener("abort", onAbort);
    };

    const onAbort = () => {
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
      cleanup();
      controller.abort();
      reject(
        new GeminiServiceError(
          "UPSTREAM_ERROR",
          504,
          `AI server (${stage}) slow respond kar raha tha. Ek baar dubara try karo.`
        )
      );
    }, ms);

    externalSignal?.addEventListener("abort", onAbort, { once: true });

    Promise.resolve()
      .then(() => run(controller.signal))
      .then((val) => {
        cleanup();
        resolve(val);
      })
      .catch((err) => {
        cleanup();
        reject(err);
      });
  });
}

function formatErrorResponse(
  err: unknown,
  stage: TeachStageName,
  startedAt: number,
  contractMeta?: TeachContractMeta | null
): NextResponse<AnyTeachResponse> {
  const headers = buildHeaders(stage, startedAt, contractMeta);

  if (err instanceof GeminiServiceError) {
    return NextResponse.json(
      {
        ok: false,
        error: err.code,
        message: err.message,
      },
      { status: err.status, headers }
    );
  }

  return NextResponse.json(
    {
      ok: false,
      error: "UPSTREAM_ERROR",
      message: "Lesson generate karte waqt unexpected error aayi.",
    },
    { status: 500, headers }
  );
}

function formatValidationError(
  issues: Array<{ path: PropertyKey[]; message: string }>,
  stage: TeachStageName,
  startedAt: number
): NextResponse<AnyTeachResponse> {
  const firstIssue = issues[0];
  const field = firstIssue?.path.length
    ? firstIssue.path.map(String).join(".")
    : "topic";
  return NextResponse.json(
    {
      ok: false,
      error: "INVALID_REQUEST",
      message: firstIssue
        ? `Invalid input (${field}): ${firstIssue.message}`
        : "Invalid lesson request.",
    },
    { status: 400, headers: buildHeaders(stage, startedAt) }
  );
}

export async function POST(req: Request) {
  const startedAt = Date.now();
  let body: unknown;

  try {
    body = await req.json();
  } catch {
    return NextResponse.json<AnyTeachResponse>(
      {
        ok: false,
        error: "INVALID_REQUEST",
        message: "Request body valid JSON nahi hai.",
      },
      { status: 400, headers: buildHeaders("full", startedAt) }
    );
  }

  const rawStage =
    typeof body === "object" && body !== null && "stage" in body
      ? (body as { stage?: unknown }).stage
      : "full";

  // Stage 2A: Single beat-by-beat micro-card step generation
  if (rawStage === "step") {
    const parsed = TeachStepRequestSchema.safeParse(body);
    if (!parsed.success) {
      return formatValidationError(parsed.error.issues, "step", startedAt);
    }

    const explicitClass = extractExplicitClassFromPrompt(parsed.data.topic);
    const explicitSubject = extractExplicitSubjectFromPrompt(parsed.data.topic);
    const explicitLanguage = extractExplicitLanguageFromPrompt(
      parsed.data.topic
    );
    const resolvedData = {
      ...parsed.data,
      classLevel: explicitClass ?? parsed.data.classLevel,
      subject: explicitSubject ?? parsed.data.subject,
      language: explicitLanguage ?? parsed.data.language,
    };

    const contractMeta = buildContractMeta(resolvedData);

    try {
      const { step, model } = await withRouteTimeout(
        (signal) => generateLessonStepWithGemini(resolvedData, signal),
        STAGE_HARD_TIMEOUT_MS.step,
        "step",
        req.signal
      );
      const payload: GuardedResponse<TeachStepApiResponse> = {
        ok: true,
        source: "gemini",
        stage: "step",
        model,
        step,
        ...(contractMeta ? { contractMeta } : {}),
      };
      return NextResponse.json(payload, {
        headers: buildHeaders(
          "step",
          startedAt,
          contractMeta,
          model,
          resolvedData.language
        ),
      });
    } catch (err) {
      return formatErrorResponse(err, "step", startedAt, contractMeta);
    }
  }

  // Stage 2B: End-of-lesson wrapup (Check Questions, Recap Table, Notes)
  if (rawStage === "wrapup") {
    const parsed = TeachWrapupRequestSchema.safeParse(body);
    if (!parsed.success) {
      return formatValidationError(parsed.error.issues, "wrapup", startedAt);
    }

    const explicitClass = extractExplicitClassFromPrompt(parsed.data.topic);
    const explicitSubject = extractExplicitSubjectFromPrompt(parsed.data.topic);
    const explicitLanguage = extractExplicitLanguageFromPrompt(
      parsed.data.topic
    );
    const resolvedData = {
      ...parsed.data,
      classLevel: explicitClass ?? parsed.data.classLevel,
      subject: explicitSubject ?? parsed.data.subject,
      language: explicitLanguage ?? parsed.data.language,
    };

    const contractMeta = buildContractMeta(resolvedData);

    try {
      const { wrapup, model } = await withRouteTimeout(
        (signal) => generateLessonWrapupWithGemini(resolvedData, signal),
        STAGE_HARD_TIMEOUT_MS.wrapup,
        "wrapup",
        req.signal
      );
      const payload: GuardedResponse<TeachWrapupApiResponse> = {
        ok: true,
        source: "gemini",
        stage: "wrapup",
        model,
        wrapup,
        ...(contractMeta ? { contractMeta } : {}),
      };
      return NextResponse.json(payload, {
        headers: buildHeaders(
          "wrapup",
          startedAt,
          contractMeta,
          model,
          resolvedData.language
        ),
      });
    } catch (err) {
      return formatErrorResponse(err, "wrapup", startedAt, contractMeta);
    }
  }

  // Stage 1 (Fast Roadmap) or Legacy Full Lesson
  const parsed = TeachRequestSchema.safeParse(body);
  if (!parsed.success) {
    return formatValidationError(
      parsed.error.issues,
      rawStage === "roadmap" ? "roadmap" : "full",
      startedAt
    );
  }

  const explicitClass = extractExplicitClassFromPrompt(parsed.data.topic);
  const explicitSubject = extractExplicitSubjectFromPrompt(parsed.data.topic);
  const explicitLanguage = extractExplicitLanguageFromPrompt(parsed.data.topic);
  const resolvedData = {
    ...parsed.data,
    classLevel: explicitClass ?? parsed.data.classLevel,
    subject: explicitSubject ?? parsed.data.subject,
    language: explicitLanguage ?? parsed.data.language,
  };

  const contractMeta = buildContractMeta(resolvedData);

  if (resolvedData.stage === "roadmap") {
    try {
      const { roadmap, model } = await withRouteTimeout(
        (signal) => generateLessonRoadmapWithGemini(resolvedData, signal),
        STAGE_HARD_TIMEOUT_MS.roadmap,
        "roadmap",
        req.signal
      );
      const payload: GuardedResponse<TeachRoadmapApiResponse> = {
        ok: true,
        source: "gemini",
        stage: "roadmap",
        model,
        roadmap,
        ...(contractMeta ? { contractMeta } : {}),
      };
      return NextResponse.json(payload, {
        headers: buildHeaders(
          "roadmap",
          startedAt,
          contractMeta,
          model,
          resolvedData.language
        ),
      });
    } catch (err) {
      return formatErrorResponse(err, "roadmap", startedAt, contractMeta);
    }
  }

  try {
    const { lesson, model } = await withRouteTimeout(
      (signal) => generateLessonWithGemini(resolvedData, signal),
      STAGE_HARD_TIMEOUT_MS.full,
      "full",
      req.signal
    );
    const payload: GuardedResponse<TeachApiResponse> = {
      ok: true,
      source: "gemini",
      model,
      lesson,
      ...(contractMeta ? { contractMeta } : {}),
    };
    return NextResponse.json(payload, {
      headers: buildHeaders(
        "full",
        startedAt,
        contractMeta,
        model,
        resolvedData.language
      ),
    });
  } catch (err) {
    return formatErrorResponse(err, "full", startedAt, contractMeta);
  }
}