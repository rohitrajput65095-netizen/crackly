import dns from "node:dns";
import { NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { validatePracticeMcq } from "@/lib/mathEval";
import {
  MathVerificationStatusSchema,
  type MathVerificationStatus,
} from "@/types/lesson";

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
  verificationStatus: MathVerificationStatusSchema.optional(),
});

const PracticeTestSchema = z.object({
  title: z.string().min(2),
  timeLimitSec: z.number().int().min(90).max(600).default(180),
  questions: z.array(PracticeQuestionSchema).min(3).max(5),
});

export type PracticeTestData = z.infer<typeof PracticeTestSchema>;

interface QaEvaluatedQuestion {
  question: PracticeTestData["questions"][number];
  status: MathVerificationStatus;
  issues: string[];
}

const VERIFIED_TEST_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
  "gemini-3.6-flash",
] as const;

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
  const primary = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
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
        !/^gemini-2\.(0|5)/i.test(m) &&
        !/^gemini-3\.5-flash$/i.test(m)
    );

  const validPrimary =
    /^gemini-2\.(0|5)/i.test(primary) || /^gemini-3\.5-flash$/i.test(primary)
      ? "gemini-3.5-flash-lite"
      : primary;

  return Array.from(
    new Set([validPrimary, ...extras, ...VERIFIED_TEST_MODELS])
  ).slice(0, 3);
}

function parseAndSanitizeTest(rawText: string): PracticeTestData | null {
  const extracted = extractJsonObject(rawText);
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(repairJsonLatexEscapes(extracted));
  } catch {
    try {
      parsedJson = JSON.parse(extracted);
    } catch {
      return null;
    }
  }

  const validated = PracticeTestSchema.safeParse(parsedJson);
  if (!validated.success) {
    console.warn(
      "[practice-test] schema issue:",
      validated.error.issues[0]?.message
    );
    return null;
  }

  return {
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
}

function evaluatePracticeTestQa(test: PracticeTestData): {
  evaluated: QaEvaluatedQuestion[];
  failed: QaEvaluatedQuestion[];
  verifiedCount: number;
  needsReviewCount: number;
} {
  const evaluated: QaEvaluatedQuestion[] = test.questions.map((q) => {
    const qa = validatePracticeMcq({
      question: q.question,
      options: q.options,
      answerIndex: q.answerIndex,
      explanation: q.explanation,
    });
    return {
      question: {
        ...q,
        verificationStatus: qa.status,
      },
      status: qa.status,
      issues: qa.issues,
    };
  });

  const failed = evaluated.filter((e) => e.status === "failed_validation");
  const verifiedCount = evaluated.filter((e) => e.status === "verified").length;
  const needsReviewCount = evaluated.filter(
    (e) => e.status === "needs_review"
  ).length;

  return { evaluated, failed, verifiedCount, needsReviewCount };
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
      "STRICT MATHEMATICAL & QA RULES:",
      "- Solve every numerical/symbolic question independently BEFORE writing the 4 options and setting 'answerIndex' (0 to 3).",
      "- Ensure all 4 options are mathematically distinct (never include two equivalent forms like 1/2 and 0.5) and that EXACTLY ONE option is correct.",
      "- Respect domains, singularities, improper limits, integration constants (+C), and inverse-trig principal value branches.",
      "- Never invent false formulas or ambiguous distractors; avoid 'All of the above' / 'None of the above' unless mathematically unambiguous.",
      "- Set 'conceptTag' to a short 2-4 word sub-topic name (e.g., 'Limits of Integration', 'Nernst Equation', 'Pulmonary Loop') so weak areas can be diagnosed.",
      "- Keep mathematical notation consistent: wrap ALL math/chemical expressions in balanced $...$ and DOUBLE-ESCAPE LaTeX backslashes in JSON strings (\\\\frac, \\\\sqrt, \\\\int).",
      "- Keep 'explanation' to 2 crisp sentences proving WHY the marked option is correct (matching 'answerIndex' 100%).",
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
      const timeoutMs = /^gemini-3\.6/i.test(model) ? 40_000 : 30_000;

      for (let attemptIdx = 0; attemptIdx < 2; attemptIdx++) {
        const started = Date.now();
        try {
          const response = await withTimeout(
            ai.models.generateContent({
              model,
              contents: userPrompt,
              config: {
                systemInstruction,
                responseMimeType: "application/json",
                temperature: 0.2,
              },
            }),
            timeoutMs,
            `practice-test-${model}`
          );

          const rawText = typeof response.text === "string" ? response.text : "";
          if (!rawText) break;

          let candidateTest = parseAndSanitizeTest(rawText);
          if (!candidateTest) break;

          let qa = evaluatePracticeTestQa(candidateTest);
          let retried = false;

          // If any MCQ failed automated mathematical/structural validation, retry once with exact diagnostics
          if (qa.failed.length > 0) {
            retried = true;
            const failureFeedback = qa.failed
              .map(
                (f) =>
                  `- Q${f.question.id} ("${f.question.question.slice(0, 90)}"): ${f.issues.join("; ")}`
              )
              .join("\n");
            console.warn(
              `[practice-test-qa] ${model} failed ${qa.failed.length} MCQ(s), retrying once:\n${failureFeedback}`
            );

            try {
              const retryResponse = await withTimeout(
                ai.models.generateContent({
                  model,
                  contents: [
                    userPrompt,
                    "",
                    "AUTOMATED QA FOUND ERRORS IN THE PREVIOUS PRACTICE TEST:",
                    failureFeedback,
                    "Regenerate all 5 MCQs cleanly, fixing every mathematical error, duplicate/ambiguous option, and LaTeX delimiter mismatch. Verify every answer key independently before returning JSON.",
                  ].join("\n"),
                  config: {
                    systemInstruction,
                    responseMimeType: "application/json",
                    temperature: 0.12,
                  },
                }),
                timeoutMs,
                `practice-test-retry-${model}`
              );
              const retryText =
                typeof retryResponse.text === "string"
                  ? retryResponse.text
                  : "";
              const retriedParsed = retryText
                ? parseAndSanitizeTest(retryText)
                : null;
              if (retriedParsed) {
                const retryQa = evaluatePracticeTestQa(retriedParsed);
                if (retryQa.failed.length <= qa.failed.length) {
                  candidateTest = retriedParsed;
                  qa = retryQa;
                }
              }
            } catch (retryErr) {
              console.warn(
                `[practice-test-qa] retry error: ${retryErr instanceof Error ? retryErr.message : String(retryErr)}`
              );
            }
          }

          // Keep only non-failed questions; require at least 3 valid/reviewable MCQs
          const publishable = qa.evaluated
            .filter((e) => e.status !== "failed_validation")
            .map((e, idx) => ({
              ...e.question,
              id: idx + 1,
            }));

          if (publishable.length < 3) {
            console.warn(
              `[practice-test-qa] ${model} rejected: only ${publishable.length} publishable questions after QA.`
            );
            lastErrorMsg =
              "Generated questions did not pass mathematical answer-key checks. Please try again.";
            break;
          }

          const cleanTest: PracticeTestData = {
            title: candidateTest.title,
            timeLimitSec: candidateTest.timeLimitSec,
            questions: publishable,
          };

          console.log(
            `[practice-test] ${model} OK (${cleanTest.questions.length} Qs, verified=${qa.verifiedCount}, review=${qa.needsReviewCount}, dropped=${qa.failed.length}) in ${Date.now() - started}ms`
          );

          return NextResponse.json({
            ok: true,
            test: cleanTest,
            model,
            qaSummary: {
              verifiedCount: qa.verifiedCount,
              needsReviewCount: qa.needsReviewCount,
              droppedCount: qa.failed.length,
              retried,
            },
          });
        } catch (err) {
          const elapsed = Date.now() - started;
          const rawMsg = err instanceof Error ? err.message : String(err);
          console.warn(
            `[practice-test] ${model} FAIL (${elapsed}ms): ${rawMsg.slice(0, 180)}`
          );
          if (/api[_\s-]?key|401|403/i.test(rawMsg)) {
            return NextResponse.json(
              { ok: false, message: "GEMINI_API_KEY invalid ya unauthorized hai." },
              { status: 401 }
            );
          }

          const is503 = /503|unavailable|overloaded/i.test(rawMsg);
          if (is503) {
            lastErrorMsg = "Server busy hai (503). Ek baar dubara try karo.";
            if (
              attemptIdx === 0 &&
              elapsed < 3_500 &&
              /flash-lite/i.test(model)
            ) {
              console.log(
                `[practice-test] quick 503 retry on ${model} after 600ms`
              );
              await sleep(600);
              continue;
            }
          } else if (/429|quota|rate limit|resource_exhausted/i.test(rawMsg)) {
            lastErrorMsg = "Rate limit hit hua (429). Thodi der baad try karo.";
          } else {
            lastErrorMsg =
              "Practice test load hone me issue aaya. Dubara try karo.";
          }
          break;
        }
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