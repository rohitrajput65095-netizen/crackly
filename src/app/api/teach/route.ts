import { NextResponse } from "next/server";
import { GeminiServiceError, generateLessonWithGemini } from "@/lib/gemini";
import { TeachRequestSchema, type TeachApiResponse } from "@/types/lesson";

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    const payload: TeachApiResponse = {
      ok: false,
      error: "INVALID_REQUEST",
      message: "Request body valid JSON nahi hai.",
    };
    return NextResponse.json(payload, { status: 400 });
  }

  const parsed = TeachRequestSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    const payload: TeachApiResponse = {
      ok: false,
      error: "INVALID_REQUEST",
      message: firstIssue
        ? `Invalid input (${firstIssue.path.join(".") || "topic"}): ${firstIssue.message}`
        : "Invalid lesson request.",
    };
    return NextResponse.json(payload, { status: 400 });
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
    if (err instanceof GeminiServiceError) {
      const payload: TeachApiResponse = {
        ok: false,
        error: err.code,
        message: err.message,
      };
      return NextResponse.json(payload, { status: err.status });
    }
    const payload: TeachApiResponse = {
      ok: false,
      error: "UPSTREAM_ERROR",
      message: "Lesson generate karte waqt unexpected error aayi.",
    };
    return NextResponse.json(payload, { status: 500 });
  }
}