import dns from "node:dns";
import { NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { z } from "zod";

try {
  dns.setDefaultResultOrder("ipv4first");
} catch {
  // ignore in non-Node runtimes
}

const RequestSchema = z.object({
  topic: z.string().min(2).max(500),
  subject: z.string().min(1).max(80).default("General"),
  classLevel: z.number().int().min(1).max(12).default(10),
  language: z.enum(["hinglish", "english", "hindi"]).default("hinglish"),
  examMode: z.enum(["board", "competitive"]).default("board"),
  summary: z.string().max(1000).optional(),
  keyConcepts: z.array(z.string().max(120)).max(12).optional(),
});

const PracticeQuestionSchema = z.object({
  id: z.number().int().min(1).max(10),
  difficulty: z.enum(["easy", "medium", "hard"]),
  conceptTag: z.string().min(2).max(80),
  question: z.string().min(5),
  options: z.array(z.string().min(1)).length(4),
  answerIndex: z.number().int().min(0).max(3),
  explanation: z.string().min(5),
});

const PracticeTestSchema = z.object({
  title: z.string().min(2),
  timeLimitSec: z.number().int().min(90).max(600).default(180),
  questions: z.array(PracticeQuestionSchema).min(3).max(5),
});

export type PracticeTestData = z.infer<typeof PracticeTestSchema>;

function withTimeout<T>(
  promise: Promise<T>,
  ms: number,
  label: string
): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`TIMEOUT:${label} exceeded ${Math.round(ms / 1000)}s`));
    }, ms);

    promise
      .then((val) => {
        clearTimeout(timer);
        resolve(val);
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

function repairLatexControlChars(text: string): string {
  return text
    .replace(/\f(rac|orall)/g, "\\f$1")
    .replace(/\t(an|heta|imes|ext|o\b|riangle|au)/g, "\\t$1")
    .replace(/\r(ight|ho|oot)/g, "\\r$1")
    .replace(/\x08(eta|inom|ig|egin|ar|oldsymbol)/g, "\\b$1")
    .trim();
}

function getModelChain(): string[] {
  const primary = process.env.GEMINI_MODEL?.trim() || "gemini-3.1-flash-lite";
  const extras = (
    process.env.GEMINI_FALLBACK_MODELS?.trim() ||
    "gemini-3.5-flash-lite,gemini-3.5-flash"
  )
    .split(",")
    .map((m) => m.trim())
    .filter((m) => Boolean(m) && !m.endsWith("-latest"));

  return Array.from(new Set([primary, ...extras])).slice(0, 3);
}

export async function POST(request: Request) {
  try {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      return NextResponse.json(
        { ok: false, message: "GEMINI_API_KEY .env.local me set nahi hai." },
        { status: 503 }
      );
    }

    const body = await request.json();
    const parsedReq = RequestSchema.safeParse(body);
    if (!parsedReq.success) {
      return NextResponse.json(
        { ok: false, message: "Invalid practice test request." },
        { status: 400 }
      );
    }

    const req = parsedReq.data;
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { apiVersion: "v1beta" },
    });

    const langRule =
      req.language === "hindi"
        ? "Write ALL questions, options, conceptTag, and explanations in clear Devanagari Hindi (keep formulas/scientific symbols accurate)."
        : req.language === "english"
          ? "Write ALL questions, options, conceptTag, and explanations strictly in crisp Indian English."
          : "Write questions & options in crisp NCERT English/Hinglish and explanations in natural conversational Hinglish (Roman Hindi + exact English NCERT terms).";

    const systemInstruction = [
      `You are an expert Indian NCERT/Board exam paper setter for Class ${req.classLevel} (${req.subject}).`,
      langRule,
      "Generate EXACTLY 5 high-quality MCQs strictly based on the given lesson topic:",
      "- Q1: easy (direct concept recall)",
      "- Q2: easy (formula / rule application)",
      "- Q3: medium (standard school/board numerical or reasoning)",
      "- Q4: medium (common exam trap / conceptual twist)",
      "- Q5: hard (application / HOTS question suitable for Class " +
        req.classLevel +
        (req.examMode === "competitive" ? " competitive exam" : " board exam") +
        ")",
      "ACCURACY RULES:",
      "- Double-check every arithmetic calculation and option before setting 'answerIndex' (0 to 3).",
      "- Make all 4 options distinct and plausible (avoid 'All of the above' unless necessary).",
      "- Set 'conceptTag' to a short 2-4 word sub-topic name (e.g., 'Limits of Integration', 'Nernst Equation', 'Pulmonary Loop') so weak areas can be diagnosed.",
      "- Wrap ALL math/chemical formulas in $...$ and DOUBLE-ESCAPE LaTeX backslashes in JSON strings (\\\\frac, \\\\sqrt, \\\\int).",
      "- Keep 'explanation' to 2 crisp sentences showing exactly WHY the correct option works.",
      'Return ONLY valid JSON: { "title": string, "timeLimitSec": number, "questions": [{ "id": number, "difficulty": "easy"|"medium"|"hard", "conceptTag": string, "question": string, "options": [string, string, string, string], "answerIndex": number, "explanation": string }] }',
    ].join("\n");

    const userPrompt = [
      `Topic: ${req.topic}`,
      `Class: ${req.classLevel} | Subject: ${req.subject} | Mode: ${req.examMode}`,
      req.summary ? `Lesson Summary: ${req.summary}` : "",
      req.keyConcepts && req.keyConcepts.length > 0
        ? `Key Concepts Covered: ${req.keyConcepts.join(", ")}`
        : "",
      "Create the 5-question timed practice test now. Set timeLimitSec to 180 for theory/junior classes or 240-300 for Class 11-12 numericals.",
    ]
      .filter(Boolean)
      .join("\n");

    const models = getModelChain();
    let lastErrorMsg = "Practice test generate nahi ho paaya. Dubara try karo.";

    for (let i = 0; i < models.length; i++) {
      const model = models[i];
      const timeoutMs = i === 0 ? 40_000 : 30_000;
      const started = Date.now();

      try {
        const response = await withTimeout(
          ai.models.generateContent({
            model,
            contents: userPrompt,
            config: {
              systemInstruction,
              responseMimeType: "application/json",
              temperature: 0.25,
            },
          }),
          timeoutMs,
          `practice-test-${model}`
        );

        const rawText = typeof response.text === "string" ? response.text : "";
        if (!rawText) continue;

        const extracted = extractJsonObject(rawText);
        let parsedJson: unknown;
        try {
          parsedJson = JSON.parse(repairJsonLatexEscapes(extracted));
        } catch {
          parsedJson = JSON.parse(extracted);
        }

        const validated = PracticeTestSchema.safeParse(parsedJson);
        if (!validated.success) {
          console.warn(
            `[practice-test] ${model} schema issue:`,
            validated.error.issues[0]?.message
          );
          continue;
        }

        const cleanTest: PracticeTestData = {
          title: repairLatexControlChars(validated.data.title),
          timeLimitSec: validated.data.timeLimitSec,
          questions: validated.data.questions.map((q, idx) => ({
            ...q,
            id: idx + 1,
            conceptTag: repairLatexControlChars(q.conceptTag),
            question: repairLatexControlChars(q.question),
            options: q.options.map(repairLatexControlChars),
            explanation: repairLatexControlChars(q.explanation),
          })),
        };

        console.log(
          `[practice-test] ${model} OK (${cleanTest.questions.length} Qs) in ${Date.now() - started}ms`
        );
        return NextResponse.json({ ok: true, test: cleanTest, model });
      } catch (err) {
        const rawMsg = err instanceof Error ? err.message : String(err);
        console.warn(
          `[practice-test] ${model} FAIL (${Date.now() - started}ms): ${rawMsg.slice(0, 180)}`
        );
        if (/api[_\s-]?key|401|403/i.test(rawMsg)) {
          return NextResponse.json(
            { ok: false, message: "GEMINI_API_KEY invalid ya unauthorized hai." },
            { status: 401 }
          );
        }
        lastErrorMsg = /429|quota|rate limit/i.test(rawMsg)
          ? "Rate limit hit hua (429). Thodi der baad try karo."
          : "Practice test load hone me issue aaya. Dubara try karo.";
      }
    }

    return NextResponse.json(
      { ok: false, message: lastErrorMsg },
      { status: 503 }
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unexpected server error";
    return NextResponse.json({ ok: false, message: msg }, { status: 500 });
  }
}