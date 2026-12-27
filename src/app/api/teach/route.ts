import { NextResponse } from "next/server";
import {
  GeminiServiceError,
  generateLessonRoadmapWithGemini,
  generateLessonStepWithGemini,
  generateLessonWithGemini,
  generateLessonWrapupWithGemini,
} from "@/lib/gemini";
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
export const maxDuration = 30;

type AnyTeachResponse =
  | TeachApiResponse
  | TeachRoadmapApiResponse
  | TeachStepApiResponse
  | TeachWrapupApiResponse;

type TeachStageName = "roadmap" | "step" | "wrapup" | "full";

const STAGE_HARD_TIMEOUT_MS: Record<TeachStageName, number> = {
  roadmap: 28_000,
  step: 36_000,
  wrapup: 34_000,
  full: 48_000,
};

function buildHeaders(stage: TeachStageName, startedAt: number): HeadersInit {
  return {
    "Cache-Control": "no-store, max-age=0",
    "X-Crackly-Stage": stage,
    "X-Crackly-Duration-Ms": String(Date.now() - startedAt),
  };
}

function withRouteTimeout<T>(
  promise: Promise<T>,
  ms: number,
  stage: TeachStageName,
  signal?: AbortSignal
): Promise<T> {
  return new Promise((resolve, reject) => {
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

    const onAbort = () => {
      clearTimeout(timer);
      reject(
        new GeminiServiceError(
          "UPSTREAM_ERROR",
          499,
          "Request cancel kar di gayi."
        )
      );
    };

    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      reject(
        new GeminiServiceError(
          "UPSTREAM_ERROR",
          504,
          `AI server (${stage}) slow respond kar raha tha. Ek baar dubara try karo.`
        )
      );
    }, ms);

    signal?.addEventListener("abort", onAbort, { once: true });

    promise
      .then((val) => {
        clearTimeout(timer);
        signal?.removeEventListener("abort", onAbort);
        resolve(val);
      })
      .catch((err) => {
        clearTimeout(timer);
        signal?.removeEventListener("abort", onAbort);
        reject(err);
      });
  });
}

function formatErrorResponse(
  err: unknown,
  stage: TeachStageName,
  startedAt: number
): NextResponse<AnyTeachResponse> {
  const headers = buildHeaders(stage, startedAt);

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

    try {
      const { step, model } = await withRouteTimeout(
        generateLessonStepWithGemini(parsed.data),
        STAGE_HARD_TIMEOUT_MS.step,
        "step",
        req.signal
      );
      const payload: TeachStepApiResponse = {
        ok: true,
        source: "gemini",
        stage: "step",
        model,
        step,
      };
      return NextResponse.json(payload, {
        headers: buildHeaders("step", startedAt),
      });
    } catch (err) {
      return formatErrorResponse(err, "step", startedAt);
    }
  }

  // Stage 2B: End-of-lesson wrapup (Check Questions, Recap Table, Notes)
  if (rawStage === "wrapup") {
    const parsed = TeachWrapupRequestSchema.safeParse(body);
    if (!parsed.success) {
      return formatValidationError(parsed.error.issues, "wrapup", startedAt);
    }

    try {
      const { wrapup, model } = await withRouteTimeout(
        generateLessonWrapupWithGemini(parsed.data),
        STAGE_HARD_TIMEOUT_MS.wrapup,
        "wrapup",
        req.signal
      );
      const payload: TeachWrapupApiResponse = {
        ok: true,
        source: "gemini",
        stage: "wrapup",
        model,
        wrapup,
      };
      return NextResponse.json(payload, {
        headers: buildHeaders("wrapup", startedAt),
      });
    } catch (err) {
      return formatErrorResponse(err, "wrapup", startedAt);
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

  if (parsed.data.stage === "roadmap") {
    try {
      const { roadmap, model } = await withRouteTimeout(
        generateLessonRoadmapWithGemini(parsed.data),
        STAGE_HARD_TIMEOUT_MS.roadmap,
        "roadmap",
        req.signal
      );
      const payload: TeachRoadmapApiResponse = {
        ok: true,
        source: "gemini",
        stage: "roadmap",
        model,
        roadmap,
      };
      return NextResponse.json(payload, {
        headers: buildHeaders("roadmap", startedAt),
      });
    } catch (err) {
      return formatErrorResponse(err, "roadmap", startedAt);
    }
  }

  try {
    const { lesson, model } = await withRouteTimeout(
      generateLessonWithGemini(parsed.data),
      STAGE_HARD_TIMEOUT_MS.full,
      "full",
      req.signal
    );
    const payload: TeachApiResponse = {
      ok: true,
      source: "gemini",
      model,
      lesson,
    };
    return NextResponse.json(payload, {
      headers: buildHeaders("full", startedAt),
    });
  } catch (err) {
    return formatErrorResponse(err, "full", startedAt);
  }
}