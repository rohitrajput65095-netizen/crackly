import { NextResponse } from "next/server";
import { answerStepDoubtWithGemini, GeminiServiceError } from "@/lib/gemini";
import { DoubtRequestSchema } from "@/types/lesson";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { ok: false, message: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const parsed = DoubtRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, message: "Doubt thoda clearly likho." },
      { status: 400 }
    );
  }

  try {
    const result = await answerStepDoubtWithGemini(parsed.data);
    return NextResponse.json({
      ok: true,
      answer: result.answer,
      quickTip: result.quickTip,
      model: result.model,
    });
  } catch (err) {
    if (err instanceof GeminiServiceError) {
      return NextResponse.json(
        { ok: false, message: err.message },
        { status: err.status }
      );
    }
    return NextResponse.json(
      { ok: false, message: "Doubt answer nahi mil paaya. Dubara try karo." },
      { status: 500 }
    );
  }
}