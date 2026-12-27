import { MsEdgeTTS, OUTPUT_FORMAT } from "msedge-tts";
import type { LanguageMode, TeacherId } from "@/types/curriculum";
import type { ContractLanguageMode } from "@/lib/lessonContract";
import {
  getVoiceLocalePolicy,
  runDecoupledSpeechTask,
  verbalizeMathForTts,
  type DecoupledSpeechResult,
} from "@/lib/ttsRules";

export interface NeuralSpeechResult {
  buffer: Buffer;
  mimeType: string;
  voiceLabel: string;
  locale?: string;
}

const globalForTtsCache = globalThis as typeof globalThis & {
  __cracklyTtsCache?: Map<string, NeuralSpeechResult>;
};
const ttsCache =
  globalForTtsCache.__cracklyTtsCache ?? new Map<string, NeuralSpeechResult>();
globalForTtsCache.__cracklyTtsCache = ttsCache;
const MAX_CACHE_ITEMS = 140;

interface EdgeVoiceProfile {
  voice: string;
  label: string;
  rate: string;
  locale: string;
}

// Strictly 1 Male (aarav) and 1 Female (ananya) voice per locked language family
const LANGUAGE_LOCKED_VOICES: Record<
  "en-IN" | "hi-IN",
  { male: EdgeVoiceProfile; female: EdgeVoiceProfile }
> = {
  "en-IN": {
    male: {
      voice: "en-IN-PrabhatNeural",
      label: "Prabhat Neural (Male)",
      rate: "-2%",
      locale: "en-IN",
    },
    female: {
      voice: "en-IN-NeerjaNeural",
      label: "Neerja Neural (Female)",
      rate: "+0%",
      locale: "en-IN",
    },
  },
  "hi-IN": {
    male: {
      voice: "hi-IN-MadhurNeural",
      label: "Madhur Neural (Male)",
      rate: "-2%",
      locale: "hi-IN",
    },
    female: {
      voice: "hi-IN-SwaraNeural",
      label: "Swara Neural (Female)",
      rate: "+0%",
      locale: "hi-IN",
    },
  },
};

function normalizeLanguage(language: LanguageMode): ContractLanguageMode {
  const lower = String(language ?? "hinglish").trim().toLowerCase();
  if (lower === "english" || lower === "en") return "english";
  if (lower === "hindi" || lower === "hi") return "hindi";
  return "hinglish";
}

function getVoiceConfig(
  teacherId: TeacherId,
  language: ContractLanguageMode
): { primary: EdgeVoiceProfile; fallback: EdgeVoiceProfile } {
  const policy = getVoiceLocalePolicy(language);
  const gender = teacherId === "aarav" ? "male" : "female";

  // English uses en-IN Neural voice (fallback hi-IN); Hindi/Hinglish use hi-IN Neural voice
  const primaryBank =
    language === "english" && policy.primaryBcp47 === "en-IN"
      ? LANGUAGE_LOCKED_VOICES["en-IN"]
      : LANGUAGE_LOCKED_VOICES["hi-IN"];
  const fallbackBank =
    primaryBank === LANGUAGE_LOCKED_VOICES["en-IN"]
      ? LANGUAGE_LOCKED_VOICES["hi-IN"]
      : LANGUAGE_LOCKED_VOICES["en-IN"];

  return {
    primary: primaryBank[gender],
    fallback: fallbackBank[gender],
  };
}

// Case-sensitive Indian classroom acronyms (Devanagari for hi-IN voices, spaced letters for en-IN)
const ACRONYM_MAP: Array<[RegExp, string, string]> = [
  [/\bNCERT\b/g, "एन सी ई आर टी", "N C E R T"],
  [/\bCBSE\b/g, "सी बी एस ई", "C B S E"],
  [/\bICSE\b/g, "आई सी एस ई", "I C S E"],
  [/\bSHE\b/g, "एस एच ई", "S H E"],
  [/\bEMF\b/g, "ई एम एफ", "E M F"],
  [/\bIUPAC\b/g, "आई यू पी ए सी", "I U P A C"],
  [/\bATP\b/g, "ए टी पी", "A T P"],
  [/\bADP\b/g, "ए डी पी", "A D P"],
  [/\bDNA\b/g, "डी एन ए", "D N A"],
  [/\bRNA\b/g, "आर एन ए", "R N A"],
  [/\bRBC\b/g, "आर बी सी", "R B C"],
  [/\bWBC\b/g, "डब्ल्यू बी सी", "W B C"],
  [/\bLPP\b/g, "एल पी पी", "L P P"],
  [/\bRMS\b/g, "आर एम एस", "R M S"],
  [/\bSTP\b/g, "एस टी पी", "S T P"],
  [/\bNTP\b/g, "एन टी पी", "N T P"],
  [/\bSI\b/g, "एस आई", "S I"],
  [/\bAC\b/g, "ए सी", "A C"],
  [/\bDC\b/g, "डी सी", "D C"],
  [/\bLED\b/g, "एल ई डी", "L E D"],
  [/\bJEE\b/g, "जे ई ई", "J E E"],
  [/\bNEET\b/g, "नीट", "NEET"],
  [/\bCUET\b/g, "सी यू ई टी", "C U E T"],
  [/\bpH\b/g, "पी एच", "p H"],
  [/\bpOH\b/g, "पी ओ एच", "p O H"],
  [/\bV\s*[-–—]\s*I\b/g, "वी आई", "V I"],
];

export function prepareSpeakableText(
  raw: string,
  language: ContractLanguageMode
): string {
  let text = raw;
  const isEnglish = language === "english";

  // 1. Quotes & Markdown cleanup (preserve apostrophes like Newton's / f'(x))
  text = text
    .replace(/[’‘]/g, "'")
    .replace(/[“”"]/g, "")
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/__(.*?)__/g, "$1");

  // 2. Common NCERT electrochemistry, chemistry & physics expressions
  text = text
    .replace(/E\s*\^\s*\{?\s*(?:\\circ|0|o)\s*\}?/g, isEnglish ? "E not" : "ई नॉट")
    .replace(/E°/g, isEnglish ? "E not" : "ई नॉट")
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
  for (const [pattern, hiSpoken, enSpoken] of ACRONYM_MAP) {
    text = text.replace(pattern, isEnglish ? enSpoken : hiSpoken);
  }

  // 4. Units & science LaTeX tokens before math verbalizer runs
  text = text
    .replace(/\bm\s*\/\s*s(?:\^2|²)/gi, "meter per second square")
    .replace(/\bm\s*\/\s*s\b/gi, "meter per second")
    .replace(/\bkm\s*\/\s*hr?\b/gi, "kilometer per hour")
    .replace(/\b(\d+(?:\.\d+)?)\s*K\b/g, "$1 Kelvin")
    .replace(/\b(\d+(?:\.\d+)?)\s*V\b/g, "$1 volt")
    .replace(/\b(\d+(?:\.\d+)?)\s*A\b/g, "$1 ampere")
    .replace(/\b(\d+(?:\.\d+)?)\s*M\b/g, "$1 molar")
    .replace(/\\text\s*\{([^{}]+)\}/g, "$1")
    .replace(/\\mathrm\s*\{([^{}]+)\}/g, "$1")
    .replace(/\\ln\b/g, "natural log")
    .replace(/\\log(?:_\{?10\}?)?\b/g, "log")
    .replace(/\\alpha\b/g, "alpha")
    .replace(/\\beta\b/g, "beta")
    .replace(/\\gamma\b/g, "gamma")
    .replace(/\\lambda\b/g, "lambda")
    .replace(/\\mu\b|μ/g, " mu ")
    .replace(/\\omega\b/g, "omega")
    .replace(/\\Omega\b|Ω/g, " ohm ")
    .replace(/\\Delta\b|Δ/g, " delta ")
    .replace(/\\circ\b|°/g, " degree ")
    .replace(/\\sec\b/g, "sec")
    .replace(/\\csc\b/g, "cosec")
    .replace(/\\cot\b/g, "cot")
    .replace(/\\div|÷/g, " divided by ")
    .replace(/\\pm|±/g, " plus or minus ")
    .replace(/\\approx|≈/g, " approximately ")
    .replace(/\\propto|∝/g, " proportional to ")
    .replace(/√/g, " square root of ")
    .replace(/↔/g, " and ")
    .replace(/\s*(?:\\rightarrow|\\to|\\Rightarrow|→|⇒)\s*/g, ". Next, ")
    // Prose em/en-dashes between words become pauses (mathematical minus stays intact)
    .replace(
      /([a-zA-Z\u0900-\u097F])\s+[—–]\s+([a-zA-Z\u0900-\u097F])/g,
      "$1, $2"
    )
    .replace(/\r?\n+/g, ". ")
    .replace(/\s*;\s*/g, ", ")
    .replace(/:\s+/g, ", ")
    .replace(/\.{2,}/g, ", ");

  // 5. Phase 2B deterministic math verbalization (minus signs, primes, derivatives, powers, fractions)
  text = verbalizeMathForTts(text, language);

  // 6. Final XML/SSML-safe cleanup
  return text
    .replace(/[`*_#[\]\\$]/g, " ")
    .replaceAll("&", " and ")
    .replaceAll("<", " less than ")
    .replaceAll(">", " greater than ")
    .replace(/\s+([,?.!।])/g, "$1")
    .replace(/,\s*\./g, ".")
    .replace(/\.\s*\./g, ".")
    .replace(/\s+/g, " ")
    .trim();
}

async function renderOnce(
  text: string,
  voice: string,
  rate: string,
  timeoutMs = 10_000
): Promise<Buffer> {
  const outcome = await runDecoupledSpeechTask<Buffer>(
    async (signal) => {
      const tts = new MsEdgeTTS();
      const closeQuietly = () => {
        try {
          tts.close();
        } catch {
          // ignore close errors
        }
      };

      signal.addEventListener("abort", closeQuietly, { once: true });

      try {
        await tts.setMetadata(
          voice,
          OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3
        );
        if (signal.aborted) {
          return Buffer.alloc(0);
        }

        const { audioStream } = tts.toStream(text, { rate });
        const chunks: Buffer[] = [];
        for await (const chunk of audioStream) {
          if (signal.aborted) {
            return Buffer.alloc(0);
          }
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        }

        const buffer = Buffer.concat(chunks);
        if (buffer.length < 256) {
          throw new Error("Empty audio buffer received");
        }
        return buffer;
      } catch (err) {
        if (signal.aborted) {
          return Buffer.alloc(0);
        }
        throw err;
      } finally {
        signal.removeEventListener("abort", closeQuietly);
        closeQuietly();
      }
    },
    timeoutMs
  );

  if (!outcome.ok) {
    throw new Error(
      outcome.reason === "timeout"
        ? `Edge TTS timeout (${outcome.elapsedMs}ms)`
        : outcome.errorMessage
    );
  }

  return outcome.value;
}

export async function synthesizeNeuralSpeech(input: {
  text: string;
  teacherId: TeacherId;
  language: LanguageMode;
}): Promise<NeuralSpeechResult> {
  const lockedLanguage = normalizeLanguage(input.language);
  const safeText = prepareSpeakableText(input.text, lockedLanguage);
  if (!safeText) {
    throw new Error("Speakable text empty hai.");
  }

  const { primary, fallback } = getVoiceConfig(input.teacherId, lockedLanguage);
  const candidates = [primary, fallback];

  const primaryCacheKey = `v3:${lockedLanguage}:${primary.voice}:${primary.rate}:${safeText}`;
  const hit = ttsCache.get(primaryCacheKey);
  if (hit) {
    return hit;
  }

  let lastErr: unknown;
  for (let idx = 0; idx < candidates.length; idx++) {
    const profile = candidates[idx];
    const started = Date.now();
    try {
      const buffer = await renderOnce(safeText, profile.voice, profile.rate);
      console.log(
        `[neural-tts] ${profile.voice} (${lockedLanguage}) OK in ${Date.now() - started}ms (${buffer.length}B)`
      );
      const result: NeuralSpeechResult = {
        buffer,
        mimeType: "audio/mpeg",
        voiceLabel: profile.label,
        locale: profile.locale,
      };
      if (ttsCache.size >= MAX_CACHE_ITEMS) {
        const firstKey = ttsCache.keys().next().value;
        if (firstKey) ttsCache.delete(firstKey);
      }
      ttsCache.set(primaryCacheKey, result);
      return result;
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(
        `[neural-tts] attempt ${idx + 1} (${profile.voice}) failed: ${msg}`
      );
    }
  }

  throw lastErr instanceof Error ? lastErr : new Error("Neural TTS failed");
}

/**
 * Non-blocking wrapper for callers that want explicit board_only fallback
 * instead of catching exceptions.
 */
export async function synthesizeNeuralSpeechSafe(
  input: {
    text: string;
    teacherId: TeacherId;
    language: LanguageMode;
  },
  timeoutMs = 12_000
): Promise<DecoupledSpeechResult<NeuralSpeechResult>> {
  return runDecoupledSpeechTask(() => synthesizeNeuralSpeech(input), timeoutMs);
}