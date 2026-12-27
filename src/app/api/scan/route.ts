import { NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { z } from "zod";

const ScanRequestSchema = z.object({
  imageBase64: z.string().min(100).max(8_000_000),
  mimeType: z
    .enum(["image/jpeg", "image/png", "image/webp"])
    .default("image/jpeg"),
  userHint: z.string().trim().max(400).optional(),
  language: z.enum(["hinglish", "english", "hindi"]).default("hinglish"),
});

const ScanOutputSchema = z.object({
  extractedText: z.string().trim().min(1),
  detectedSubject: z.string().trim().default("General"),
  detectedClass: z.coerce.number().int().min(1).max(12).nullable().default(null),
  multipleQuestionsFound: z.boolean().default(false),
  shortNote: z.string().trim().nullable().default(null),
});

const VERIFIED_VISION_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
  "gemini-3.6-flash",
] as const;

function getVisionModelChain(): string[] {
  const primary =
    process.env.GEMINI_VISION_MODEL?.trim() ||
    process.env.GEMINI_MODEL?.trim() ||
    "gemini-3.5-flash-lite";
  const extras = (
    process.env.GEMINI_FALLBACK_MODELS?.trim() ||
    "gemini-3.1-flash-lite,gemini-3.6-flash"
  )
    .split(",")
    .map((m) => m.trim())
    .filter(
      (m) =>
        Boolean(m) &&
        !m.endsWith("-latest") &&
        !/^gemini-2\.(0|5)/i.test(m)
    );

  const validPrimary = /^gemini-2\.(0|5)/i.test(primary)
    ? "gemini-3.5-flash-lite"
    : primary;

  return Array.from(
    new Set([validPrimary, ...extras, ...VERIFIED_VISION_MODELS])
  ).slice(0, 3);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function withTimeout<T>(
  promise: Promise<T>,
  ms: number,
  label: string
): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(
        new Error(`TIMEOUT:${label} took longer than ${Math.round(ms / 1000)}s`)
      );
    }, ms);

    promise
      .then((value) => {
        clearTimeout(timer);
        resolve(value);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

function extractJsonObject(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) return cleaned;
  return cleaned.slice(start, end + 1);
}

function repairJsonLatexEscapes(jsonText: string): string {
  let out = "";
  let inString = false;
  let i = 0;

  while (i < jsonText.length) {
    const ch = jsonText[i];
    if (!inString) {
      if (ch === '"') inString = true;
      out += ch;
      i += 1;
      continue;
    }
    if (ch === '"') {
      inString = false;
      out += ch;
      i += 1;
      continue;
    }
    if (ch === "\n") {
      out += "\\n";
      i += 1;
      continue;
    }
    if (ch === "\r") {
      i += 1;
      continue;
    }
    if (ch === "\\") {
      const next = jsonText[i + 1];
      if (next === undefined) {
        out += "\\\\";
        i += 1;
        continue;
      }
      if (next === "\\" || next === '"' || next === "/") {
        out += ch + next;
        i += 2;
        continue;
      }
      if (
        next === "u" &&
        /^[0-9a-fA-F]{4}$/.test(jsonText.slice(i + 2, i + 6))
      ) {
        out += jsonText.slice(i, i + 6);
        i += 6;
        continue;
      }
      if (next === "n") {
        const rest = jsonText.slice(i + 1);
        const isLatexN =
          /^n(?:eq|u\b|abla|ot\b|i\b|ewline|atural|less|gtr|mid|parallel|subset|supset)/.test(
            rest
          );
        out += isLatexN ? "\\\\n" : "\\n";
        i += 2;
        continue;
      }
      out += "\\\\" + next;
      i += 2;
      continue;
    }
    out += ch;
    i += 1;
  }

  return out.replace(/,\s*([}\]])/g, "$1");
}

function safeParseJson(raw: string): unknown {
  const extracted = extractJsonObject(raw);
  const repaired = repairJsonLatexEscapes(extracted);
  try {
    return JSON.parse(repaired);
  } catch {
    return JSON.parse(extracted);
  }
}

export async function POST(request: Request) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      {
        ok: false,
        message: "GEMINI_API_KEY .env.local me set nahi hai.",
      },
      { status: 503 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, message: "Invalid request payload." },
      { status: 400 }
    );
  }

  const parsedReq = ScanRequestSchema.safeParse(body);
  if (!parsedReq.success) {
    return NextResponse.json(
      { ok: false, message: "Valid image upload karo (JPG, PNG, ya WebP)." },
      { status: 400 }
    );
  }

  const { imageBase64, mimeType, userHint, language } = parsedReq.data;
  const cleanBase64 = imageBase64.replace(
    /^data:image\/[a-zA-Z0-9+.-]+;base64,/,
    ""
  );

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { apiVersion: "v1beta" },
  });

  const noteLang =
    language === "hindi"
      ? "Devanagari Hindi"
      : language === "english"
        ? "English"
        : "Hinglish";

  const systemInstruction = [
    "You are an ultra-accurate Indian textbook & handwritten notebook OCR reader for Classes 1 to 12 (NCERT / State Boards / JEE / NEET).",
    "Read the uploaded photo carefully and extract the EXACT question, numerical, equation, diagram request, or concept cleanly.",
    "RULES:",
    "- Copy every number, sign (+, -, <=, >=), fraction, integral, chemical formula, unit, and MCQ option with 100% accuracy.",
    "- Wrap mathematical expressions and chemical formulas in clean inline LaTeX ($...$). DOUBLE-ESCAPE every backslash inside JSON strings (e.g. \\\\frac{1}{2}, \\\\int_0^\\\\pi).",
    "- If the student gave a specific hint (like 'Q3 only' or 'second question'), extract ONLY that requested question.",
    "- If multiple questions are visible and NO hint was given, extract the most prominent/complete question cleanly AND set 'multipleQuestionsFound' to true with a brief 'shortNote' in " +
      noteLang +
      " telling the student they can edit or specify another question number.",
    "- If the photo shows a biology/physics/chemistry diagram or textbook paragraph instead of a numerical, turn it into a clear study prompt (e.g. 'Explain <exact topic/diagram shown> with well-labelled diagram').",
    "- If the image is blurry, blank, or has no readable study content, set 'extractedText' to 'UNREADABLE' and explain briefly in 'shortNote'.",
    "- Set 'detectedSubject' to one of: Maths, Physics, Chemistry, Biology, Science, Accountancy, Economics, Business Studies, History, Geography, Political Science, English, Hindi, Computer Science, General.",
    "- Set 'detectedClass' to best integer guess (1 to 12) or null if unsure.",
    'Return ONLY valid JSON: { "extractedText": string, "detectedSubject": string, "detectedClass": number | null, "multipleQuestionsFound": boolean, "shortNote": string | null }',
  ].join("\n");

  const promptText = userHint
    ? `Extract the question/topic from this textbook or notebook photo. Student instruction: "${userHint}"`
    : "Extract the exact question, numerical, or textbook topic from this photo cleanly.";

  const models = getVisionModelChain();
  let lastErrorMsg =
    "Photo read nahi ho paayi. Ek baar aur clear photo try karo.";

  const runScanAttempt = async (model: string) => {
    const timeoutMs = /^gemini-3\.6/i.test(model) ? 25_000 : 18_000;
    const response = await withTimeout(
      ai.models.generateContent({
        model,
        contents: [
          {
            role: "user",
            parts: [
              {
                inlineData: {
                  mimeType,
                  data: cleanBase64,
                },
              },
              { text: promptText },
            ],
          },
        ],
        config: {
          systemInstruction,
          responseMimeType: "application/json",
          temperature: 0.1,
          maxOutputTokens: 1500,
        },
      }),
      timeoutMs,
      `scan-${model}`
    );

    const rawText = typeof response.text === "string" ? response.text : "";
    if (!rawText) return null;

    const parsedJson = safeParseJson(rawText);
    const validated = ScanOutputSchema.safeParse(parsedJson);
    if (!validated.success) return null;
    return validated.data;
  };

  for (const model of models) {
    for (let attemptIdx = 0; attemptIdx < 2; attemptIdx++) {
      const started = Date.now();
      try {
        const data = await runScanAttempt(model);
        if (!data) break;

        if (data.extractedText.toUpperCase() === "UNREADABLE") {
          return NextResponse.json(
            {
              ok: false,
              message:
                data.shortNote ||
                "Photo thodi blurry hai ya text clear nahi dikha. Achhi light me dubara click karo.",
            },
            { status: 422 }
          );
        }

        console.log(`[scan] ${model} OK in ${Date.now() - started}ms`);
        return NextResponse.json({
          ok: true,
          model,
          ...data,
        });
      } catch (err) {
        const elapsed = Date.now() - started;
        const rawMsg = err instanceof Error ? err.message : String(err);
        console.warn(
          `[scan] ${model} FAIL (${elapsed}ms): ${rawMsg.slice(0, 180)}`
        );

        if (/api[_\s-]?key|401|403|permission|unauth/i.test(rawMsg)) {
          return NextResponse.json(
            { ok: false, message: "GEMINI_API_KEY invalid ya unauthorized hai." },
            { status: 401 }
          );
        }

        const is503 = /503|unavailable|overloaded/i.test(rawMsg);
        if (is503) {
          lastErrorMsg = "Server busy hai (503). Ek baar dubara try karo.";
          if (attemptIdx === 0 && elapsed < 3_500 && /flash-lite/i.test(model)) {
            console.log(`[scan] quick 503 retry on ${model} after 600ms`);
            await sleep(600);
            continue;
          }
        } else if (/429|quota|rate limit|resource_exhausted/i.test(rawMsg)) {
          lastErrorMsg = "Rate limit hit hua (429). Thodi der baad try karo.";
        }
        break;
      }
    }
  }

  return NextResponse.json(
    { ok: false, message: lastErrorMsg },
    { status: 502 }
  );
}