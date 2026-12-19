import { NextResponse } from "next/server";
import { GeminiServiceError, generateSpeechWithGemini } from "@/lib/gemini";
import { synthesizeNeuralSpeech } from "@/lib/tts";
import { SpeakRequestSchema } from "@/types/lesson";

export const runtime = "nodejs";

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { ok: false, message: "Invalid JSON body." },
      { status: 400 }
    );
  }

  const parsed = SpeakRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, message: "Invalid speak request." },
      { status: 400 }
    );
  }

  // 1. Primary: Free Indian Neural Voice (Madhur / Swara / Prabhat / Neerja)
  try {
    const { buffer, mimeType, voiceLabel } = await synthesizeNeuralSpeech(
      parsed.data
    );
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": mimeType,
        "Cache-Control": "no-store",
        "X-TTS-Model": voiceLabel,
      },
    });
  } catch (neuralErr) {
    console.warn(
      "[speak] Neural TTS failed, trying Gemini TTS fallback:",
      neuralErr instanceof Error ? neuralErr.message : String(neuralErr)
    );
  }

  // 2. Fallback: Gemini TTS
  try {
    const { model, wavBuffer } = await generateSpeechWithGemini(parsed.data);
    return new NextResponse(new Uint8Array(wavBuffer), {
      status: 200,
      headers: {
        "Content-Type": "audio/wav",
        "Cache-Control": "no-store",
        "X-TTS-Model": model,
      },
    });
  } catch (err) {
    const message =
      err instanceof GeminiServiceError
        ? err.message
        : "Voice generate karne me dikkat aayi.";
    return NextResponse.json(
      { ok: false, message },
      { status: err instanceof GeminiServiceError ? err.status : 500 }
    );
  }
}