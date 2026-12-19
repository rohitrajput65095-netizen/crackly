import { MsEdgeTTS, OUTPUT_FORMAT } from "msedge-tts";
import type { LanguageMode, TeacherId } from "@/types/curriculum";

export interface NeuralSpeechResult {
  buffer: Buffer;
  mimeType: string;
  voiceLabel: string;
}

const globalForTtsCache = globalThis as typeof globalThis & {
  __cracklyTtsCache?: Map<string, NeuralSpeechResult>;
};
const ttsCache =
  globalForTtsCache.__cracklyTtsCache ?? new Map<string, NeuralSpeechResult>();
globalForTtsCache.__cracklyTtsCache = ttsCache;
const MAX_CACHE_ITEMS = 80;

function getVoiceConfig(teacherId: TeacherId, language: LanguageMode) {
  if (language === "english") {
    return teacherId === "aarav"
      ? { voice: "en-IN-PrabhatNeural", label: "Prabhat Neural", rate: "-4%" }
      : { voice: "en-IN-NeerjaNeural", label: "Neerja Neural", rate: "+0%" };
  }
  return teacherId === "aarav"
    ? { voice: "hi-IN-MadhurNeural", label: "Madhur Neural", rate: "-4%" }
    : { voice: "hi-IN-SwaraNeural", label: "Swara Neural", rate: "+0%" };
}

function cleanTextForSsml(raw: string): string {
  const cleaned = raw
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/\\frac\s*\{([^{}]+)\}\s*\{([^{}]+)\}/g, "$1 upon $2")
    .replace(/\\sqrt\s*\{([^{}]+)\}/g, "square root of $1")
    .replace(/\\int(?:_\{?[^}\s]+\}?)?(?:\^\{?[^}\s]+\}?)?/g, "integral")
    .replace(/\\pi\b/g, "pi")
    .replace(/\\theta\b/g, "theta")
    .replace(/\\sin\b/g, "sine")
    .replace(/\\cos\b/g, "cos")
    .replace(/\\tan\b/g, "tan")
    .replace(/\\sec\b/g, "sec")
    .replace(/\\csc\b/g, "cosec")
    .replace(/\\cot\b/g, "cot")
    .replace(/\\cdot|\\times/g, " into ")
    .replace(/\\left|\\right|\\,|\\;|\\!/g, " ")
    .replace(/\\[a-zA-Z]+/g, " ")
    .replace(/[$`*_#{}[\]\\]/g, " ")
    .replace(/\s*[—–]\s*/g, ", ")
    .replace(/\s*→|⇒\s*/g, ". Next, ")
    .replace(/↔/g, " and ")
    .replace(/²/g, " square ")
    .replace(/³/g, " cube ")
    .replace(/°/g, " degree ")
    .replace(/√/g, " square root of ")
    .replace(/\s+/g, " ")
    .trim();

  return cleaned
    .replaceAll("&", " and ")
    .replaceAll("<", " less than ")
    .replaceAll(">", " greater than ")
    .replaceAll('"', "")
    .replaceAll("'", "");
}

async function renderOnce(
  text: string,
  voice: string,
  rate: string,
  timeoutMs = 5_500
): Promise<Buffer> {
  const tts = new MsEdgeTTS();

  const workPromise = (async () => {
    await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
    const { audioStream } = tts.toStream(text, { rate });
    const chunks: Buffer[] = [];
    for await (const chunk of audioStream) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    return Buffer.concat(chunks);
  })();

  // Prevent unhandled rejection if timeout wins the race
  workPromise.catch(() => {});

  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("Edge TTS fast timeout")), timeoutMs);
  });

  try {
    const buffer = await Promise.race([workPromise, timeoutPromise]);
    if (buffer.length < 256) {
      throw new Error("Empty audio buffer received");
    }
    return buffer;
  } finally {
    if (timer) clearTimeout(timer);
    try {
      tts.close();
    } catch {
      // ignore close errors
    }
  }
}

export async function synthesizeNeuralSpeech(input: {
  text: string;
  teacherId: TeacherId;
  language: LanguageMode;
}): Promise<NeuralSpeechResult> {
  const safeText = cleanTextForSsml(input.text);
  if (!safeText) {
    throw new Error("Speakable text empty hai.");
  }

  const { voice, label, rate } = getVoiceConfig(
    input.teacherId,
    input.language
  );

  const cacheKey = `${voice}:${safeText}`;
  const hit = ttsCache.get(cacheKey);
  if (hit) {
    return hit;
  }

  let lastErr: unknown;
  for (let attempt = 1; attempt <= 2; attempt++) {
    const started = Date.now();
    try {
      const buffer = await renderOnce(safeText, voice, rate);
      console.log(
        `[neural-tts] ${voice} OK in ${Date.now() - started}ms (${buffer.length}B)`
      );
      const result: NeuralSpeechResult = {
        buffer,
        mimeType: "audio/mpeg",
        voiceLabel: label,
      };
      if (ttsCache.size >= MAX_CACHE_ITEMS) {
        const firstKey = ttsCache.keys().next().value;
        if (firstKey) ttsCache.delete(firstKey);
      }
      ttsCache.set(cacheKey, result);
      return result;
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(`[neural-tts] attempt ${attempt} failed: ${msg}`);
    }
  }

  throw lastErr instanceof Error ? lastErr : new Error("Neural TTS failed");
}