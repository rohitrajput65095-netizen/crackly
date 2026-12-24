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

type AnyTeachResponse =
  | TeachApiResponse
  | TeachRoadmapApiResponse
  | TeachStepApiResponse
  | TeachWrapupApiResponse;

function formatErrorResponse(err: unknown): NextResponse<AnyTeachResponse> {
  if (err instanceof GeminiServiceError) {
    return NextResponse.json(
      {
        ok: false,
        error: err.code,
        message: err.message,
      },
      { status: err.status }
    );
  }

  return NextResponse.json(
    {
      ok: false,
      error: "UPSTREAM_ERROR",
      message: "Lesson generate karte waqt unexpected error aayi.",
    },
    { status: 500 }
  );
}

function formatValidationError(
  issues: Array<{ path: PropertyKey[]; message: string }>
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
    { status: 400 }
  );
}

export async function POST(req: Request) {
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
      { status: 400 }
    );
  }

  const rawStage =
    typeof body === "object" && body !== null && "stage" in body
      ? (body as { stage?: unknown }).stage
      : "full";

  // Stage 2A: Single beat-by-beat step generation
  if (rawStage === "step") {
    const parsed = TeachStepRequestSchema.safeParse(body);
    if (!parsed.success) {
      return formatValidationError(parsed.error.issues);
    }

    try {
      const { step, model } = await generateLessonStepWithGemini(parsed.data);
      const payload: TeachStepApiResponse = {
        ok: true,
        source: "gemini",
        stage: "step",
        model,
        step,
      };
      return NextResponse.json(payload);
    } catch (err) {
      return formatErrorResponse(err);
    }
  }

  // Stage 2B: End-of-lesson wrapup (Check Questions, Recap Table, Notes)
  if (rawStage === "wrapup") {
    const parsed = TeachWrapupRequestSchema.safeParse(body);
    if (!parsed.success) {
      return formatValidationError(parsed.error.issues);
    }

    try {
      const { wrapup, model } = await generateLessonWrapupWithGemini(
        parsed.data
      );
      const payload: TeachWrapupApiResponse = {
        ok: true,
        source: "gemini",
        stage: "wrapup",
        model,
        wrapup,
      };
      return NextResponse.json(payload);
    } catch (err) {
      return formatErrorResponse(err);
    }
  }

  // Stage 1 (Fast ~3-5s Roadmap) or Legacy Full Lesson
  const parsed = TeachRequestSchema.safeParse(body);
  if (!parsed.success) {
    return formatValidationError(parsed.error.issues);
  }

  if (parsed.data.stage === "roadmap") {
    try {
      const { roadmap, model } = await generateLessonRoadmapWithGemini(
        parsed.data
      );
      const payload: TeachRoadmapApiResponse = {
        ok: true,
        source: "gemini",
        stage: "roadmap",
        model,
        roadmap,
      };
      return NextResponse.json(payload);
    } catch (err) {
      return formatErrorResponse(err);
    }
  }

  try {
    const { lesson, model } = await generateLessonWithGemini(parsed.data);
    const payload: TeachApiResponse = {
      ok: true,
      source: "gemini",
      model,
      lesson,
    };
    return NextResponse.json(payload);
  } catch (err) {
    return formatErrorResponse(err);
  }
}