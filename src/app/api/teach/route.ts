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

const STAGE_HARD_TIMEOUT_MS: Record<TeachStageName, number> = {
  roadmap: 28_000,
  step: 36_000,
  wrapup: 34_000,
  full: 58_000,
};

function normalizeLanguage(raw: unknown): ContractLanguageMode {
  if (typeof raw !== "string") return "hinglish";
  const lower = raw.trim().toLowerCase();
  if (lower === "english" || lower === "en") return "english";
  if (lower === "hindi" || lower === "hi") return "hindi";
  return "hinglish";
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

  const subject =
    pickFirstString(record, ["subject", "subjectName"]) || "General";
  const classLevel = normalizeClassLevel(
    record.classLevel ?? record.grade ?? record.studentClass ?? record.classNum
  );
  const language = normalizeLanguage(
    record.language ?? record.languageMode ?? record.lang
  );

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
  contractMeta?: TeachContractMeta | null
): HeadersInit {
  const headers: Record<string, string> = {
    "Cache-Control": "no-store, max-age=0",
    "X-Crackly-Stage": stage,
    "X-Crackly-Duration-Ms": String(Date.now() - startedAt),
  };

  if (contractMeta) {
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

    const contractMeta = buildContractMeta(parsed.data);

    try {
      const { step, model } = await withRouteTimeout(
        (signal) => generateLessonStepWithGemini(parsed.data, signal),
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
        headers: buildHeaders("step", startedAt, contractMeta),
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

    const contractMeta = buildContractMeta(parsed.data);

    try {
      const { wrapup, model } = await withRouteTimeout(
        (signal) => generateLessonWrapupWithGemini(parsed.data, signal),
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
        headers: buildHeaders("wrapup", startedAt, contractMeta),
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

  const contractMeta = buildContractMeta(parsed.data);

  if (parsed.data.stage === "roadmap") {
    try {
      const { roadmap, model } = await withRouteTimeout(
        (signal) => generateLessonRoadmapWithGemini(parsed.data, signal),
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
        headers: buildHeaders("roadmap", startedAt, contractMeta),
      });
    } catch (err) {
      return formatErrorResponse(err, "roadmap", startedAt, contractMeta);
    }
  }

  try {
    const { lesson, model } = await withRouteTimeout(
      (signal) => generateLessonWithGemini(parsed.data, signal),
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
      headers: buildHeaders("full", startedAt, contractMeta),
    });
  } catch (err) {
    return formatErrorResponse(err, "full", startedAt, contractMeta);
  }
}