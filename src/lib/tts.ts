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
const MAX_CACHE_ITEMS = 140;

// Strictly 1 Male voice and 1 Female voice across all languages
const FIXED_VOICES = {
  male: {
    voice: "hi-IN-MadhurNeural",
    label: "Madhur Neural (Male)",
    rate: "-2%",
  },
  female: {
    voice: "hi-IN-SwaraNeural",
    label: "Swara Neural (Female)",
    rate: "+0%",
  },
} as const;

function getVoiceConfig(teacherId: TeacherId) {
  return teacherId === "aarav" ? FIXED_VOICES.male : FIXED_VOICES.female;
}

function resolveSimpleFractions(input: string): string {
  let out = input;
  for (let i = 0; i < 3; i++) {
    out = out.replace(/\\frac\s*\{([^{}]+)\}\s*\{([^{}]+)\}/g, "$1 upon $2");
  }
  return out;
}

// Case-sensitive Indian classroom acronyms so hi-IN Neural voices pronounce each letter cleanly
const ACRONYM_MAP: Array<[RegExp, string]> = [
  [/\bNCERT\b/g, "एन सी ई आर टी"],
  [/\bCBSE\b/g, "सी बी एस ई"],
  [/\bICSE\b/g, "आई सी एस ई"],
  [/\bSHE\b/g, "एस एच ई"],
  [/\bEMF\b/g, "ई एम एफ"],
  [/\bIUPAC\b/g, "आई यू पी ए सी"],
  [/\bATP\b/g, "ए टी पी"],
  [/\bADP\b/g, "ए डी पी"],
  [/\bDNA\b/g, "डी एन ए"],
  [/\bRNA\b/g, "आर एन ए"],
  [/\bRBC\b/g, "आर बी सी"],
  [/\bWBC\b/g, "डब्ल्यू बी सी"],
  [/\bLPP\b/g, "एल पी पी"],
  [/\bRMS\b/g, "आर एम एस"],
  [/\bSTP\b/g, "एस टी पी"],
  [/\bNTP\b/g, "एन टी पी"],
  [/\bSI\b/g, "एस आई"],
  [/\bAC\b/g, "ए सी"],
  [/\bDC\b/g, "डी सी"],
  [/\bLED\b/g, "एल ई डी"],
  [/\bJEE\b/g, "जे ई ई"],
  [/\bNEET\b/g, "नीट"],
  [/\bCUET\b/g, "सी यू ई टी"],
  [/\bpH\b/g, "पी एच"],
  [/\bpOH\b/g, "पी ओ एच"],
  [/\bV\s*[-–—]\s*I\b/g, "वी आई"],
];

function cleanTextForSsml(raw: string): string {
  let text = resolveSimpleFractions(raw);

  // 1. Quotes & Markdown cleanup (preserve apostrophes like Newton's / Ohm's / don't)
  text = text
    .replace(/[’‘]/g, "'")
    .replace(/[“”"]/g, "")
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/__(.*?)__/g, "$1");

  // 2. Common NCERT electrochemistry, chemistry & physics expressions
  text = text
    .replace(/E\s*\^\s*\{?\s*(?:\\circ|0|o)\s*\}?/g, "ई नॉट")
    .replace(/E°/g, "ई नॉट")
    .replace(/\[\s*M\s*\^\s*\{?\s*n\+\s*\}?\s*\]/g, "concentration of M n plus")
    .replace(/\[\s*M\s*\]/g, "concentration of M")
    .replace(/\bZn\s*\^\s*\{?\s*2\+\s*\}?/g, "zinc two plus")
    .replace(/\bCu\s*\^\s*\{?\s*2\+\s*\}?/g, "copper two plus")
    .replace(/\bAg\s*\^\s*\{?\s*\+\s*\}?/g, "silver plus")
    .replace(/\bH\s*\^\s*\{?\s*\+\s*\}?/g, "H plus")
    .replace(/\bOH\s*\^\s*\{?\s*-\s*\}?/g, "O H minus")
    .replace(/(\bV\s*=\s*)IR\b/g, "$1I R")
    .replace(/(\bF\s*=\s*)ma\b/g, "$1m a")
    .replace(/\bnF\b/g, "n F")
    .replace(/\bRT\b/g, "R T");

  // 3. Spoken acronyms (case-sensitive so normal words like "she" stay untouched)
  for (const [pattern, replacement] of ACRONYM_MAP) {
    text = text.replace(pattern, replacement);
  }

  // 4. LaTeX math tokens
  text = text
    .replace(/\\text\s*\{([^{}]+)\}/g, "$1")
    .replace(/\\mathrm\s*\{([^{}]+)\}/g, "$1")
    .replace(/\\sqrt\s*\{([^{}]+)\}/g, "square root of $1")
    .replace(/\\int(?:_\{?[^}\s]+\}?)?(?:\^\{?[^}\s]+\}?)?/g, "integral")
    .replace(/\\ln\b/g, "natural log")
    .replace(/\\log(?:_\{?10\}?)?\b/g, "log")
    .replace(/\\pi\b/g, "pi")
    .replace(/\\theta\b/g, "theta")
    .replace(/\\alpha\b/g, "alpha")
    .replace(/\\beta\b/g, "beta")
    .replace(/\\gamma\b/g, "gamma")
    .replace(/\\lambda\b/g, "lambda")
    .replace(/\\mu\b/g, "mu")
    .replace(/\\omega\b/g, "omega")
    .replace(/\\Omega\b/g, "ohm")
    .replace(/\\Delta\b/g, "delta")
    .replace(/\\circ\b/g, "degree")
    .replace(/\\sin\b/g, "sine")
    .replace(/\\cos\b/g, "cos")
    .replace(/\\tan\b/g, "tan")
    .replace(/\\sec\b/g, "sec")
    .replace(/\\csc\b/g, "cosec")
    .replace(/\\cot\b/g, "cot")
    .replace(/\\cdot|\\times/g, " into ")
    .replace(/\\div/g, " divided by ")
    .replace(/\\pm/g, " plus or minus ")
    .replace(/\\approx/g, " approximately ")
    .replace(/\\leq|\\le/g, " less than or equal to ")
    .replace(/\\geq|\\ge/g, " greater than or equal to ")
    .replace(/\\neq|\\ne/g, " not equal to ")
    .replace(/\\propto/g, " proportional to ")
    .replace(/\\rightarrow|\\to|\\Rightarrow/g, ". Next, ")
    .replace(/\\left|\\right|\\,|\\;|\\!/g, " ")
    .replace(/\\[a-zA-Z]+/g, " ");

  // 5. Numeric units & unicode symbols
  text = text
    .replace(/\bm\s*\/\s*s(?:\^2|²)/gi, "meter per second square")
    .replace(/\bm\s*\/\s*s\b/gi, "meter per second")
    .replace(/\bkm\s*\/\s*hr?\b/gi, "kilometer per hour")
    .replace(/\b(\d+(?:\.\d+)?)\s*K\b/g, "$1 Kelvin")
    .replace(/\b(\d+(?:\.\d+)?)\s*V\b/g, "$1 volt")
    .replace(/\b(\d+(?:\.\d+)?)\s*A\b/g, "$1 ampere")
    .replace(/\b(\d+(?:\.\d+)?)\s*M\b/g, "$1 molar")
    .replace(/μ/g, " mu ")
    .replace(/Ω/g, " ohm ")
    .replace(/Δ/g, " delta ")
    .replace(/θ/g, " theta ")
    .replace(/π/g, " pi ")
    .replace(/±/g, " plus or minus ")
    .replace(/≈/g, " approximately ")
    .replace(/≤/g, " less than or equal to ")
    .replace(/≥/g, " greater than or equal to ")
    .replace(/≠/g, " not equal to ")
    .replace(/∝/g, " proportional to ")
    .replace(/×/g, " into ")
    .replace(/÷/g, " divided by ")
    .replace(/²|\^2/g, " square ")
    .replace(/³|\^3/g, " cube ")
    .replace(/°/g, " degree ")
    .replace(/√/g, " square root of ")
    .replace(/↔/g, " and ")
    .replace(/\s*(?:→|⇒)\s*/g, ". Next, ")
    .replace(/\s*=\s*/g, " equals ")
    // Natural human breathing pauses
    .replace(/\r?\n+/g, ". ")
    .replace(/\s*[—–]\s*/g, ", ")
    .replace(/\s*;\s*/g, ", ")
    .replace(/\s*:\s*/g, ", ")
    .replace(/\.{2,}/g, ", ")
    // Strip leftover formatting noise while preserving apostrophes and normal punctuation
    .replace(/[$`*_#{}[\]\\]/g, " ")
    // XML-safe replacements
    .replaceAll("&", " and ")
    .replaceAll("<", " less than ")
    .replaceAll(">", " greater than ")
    // Clean spacing & double punctuation
    .replace(/\s+([,?.!।])/g, "$1")
    .replace(/,\s*\./g, ".")
    .replace(/\.\s*\./g, ".")
    .replace(/\s+/g, " ")
    .trim();

  return text;
}

async function renderOnce(
  text: string,
  voice: string,
  rate: string,
  timeoutMs = 10_000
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
    timer = setTimeout(() => reject(new Error("Edge TTS timeout")), timeoutMs);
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

  const { voice, label, rate } = getVoiceConfig(input.teacherId);

  const cacheKey = `v2:${voice}:${rate}:${safeText}`;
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