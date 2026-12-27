import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import type { LanguageMode } from "@/types/curriculum";

export const runtime = "nodejs";
export const maxDuration = 45;

interface SearchSource {
  title: string;
  url: string;
  domain: string;
}

const VERIFIED_SEARCH_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
  "gemini-3.6-flash",
] as const;

function getSearchModelChain(): string[] {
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
        !/^gemini-2\.(0|5)/i.test(m)
    );

  const validPrimary = /^gemini-2\.(0|5)/i.test(primary)
    ? "gemini-3.5-flash-lite"
    : primary;

  return Array.from(
    new Set([validPrimary, ...extras, ...VERIFIED_SEARCH_MODELS])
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

function getDomainLabel(url: string, title?: string): string {
  try {
    const host = new URL(url).hostname.replace(/^www\./i, "");
    if (host.includes("vertexaisearch.cloud.google.com")) {
      const cleanTitle = (title ?? "").trim();
      if (cleanTitle && /\.[a-z]{2,}$/i.test(cleanTitle)) {
        return cleanTitle.replace(/^www\./i, "");
      }
      return cleanTitle || "Verified Source";
    }
    return host;
  } catch {
    return title?.trim() || "Web Source";
  }
}

function buildSearchInstruction(
  classLevel: number,
  subject: string,
  language: LanguageMode
): string {
  const today = new Date().toLocaleDateString("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const langRule =
    language === "hindi"
      ? "Write the entire answer in clear, natural Devanagari Hindi with exact English exam/NCERT terms where helpful."
      : language === "english"
        ? "Write the entire answer in clear, crisp Indian academic English."
        : "Write the entire answer in natural conversational Hinglish (Roman Hindi + exact English NCERT/CBSE terms). Do NOT write stiff pure-English paragraphs.";

  return [
    `You are Crackly's Live Web Research Assistant for Indian school students (Class ${classLevel}, Subject: ${subject}).`,
    `Today's date is ${today}.`,
    langRule,
    "ALWAYS ground your answer in the live Google Search results. Prioritize official Indian sources (cbse.gov.in, ncert.nic.in, nta.ac.in, education.gov.in) whenever relevant.",
    "Structure your response cleanly:",
    "1. Start directly with the verified answer in 2-3 clear sentences.",
    "2. Follow with crisp bullet points for key dates, facts, syllabus updates, or steps.",
    "3. Use **bold** for important dates, numbers, and official terms. Use $...$ for any math expressions.",
    "4. If official confirmation is not yet released, clearly say so instead of guessing.",
    "Keep it concise, accurate, and directly useful for a student.",
  ].join("\n");
}

function extractGroundingData(response: unknown): {
  sources: SearchSource[];
  searchQueries: string[];
} {
  const r = response as {
    candidates?: Array<{
      groundingMetadata?: {
        webSearchQueries?: string[];
        groundingChunks?: Array<{
          web?: { uri?: string; title?: string };
        }>;
      };
    }>;
  };

  const metadata = r?.candidates?.[0]?.groundingMetadata;
  const searchQueries = Array.isArray(metadata?.webSearchQueries)
    ? metadata.webSearchQueries.filter(Boolean).slice(0, 5)
    : [];

  const seenUrls = new Set<string>();
  const sources: SearchSource[] = [];

  for (const chunk of metadata?.groundingChunks ?? []) {
    const uri = chunk?.web?.uri?.trim();
    if (!uri || seenUrls.has(uri)) continue;
    seenUrls.add(uri);

    const rawTitle = chunk?.web?.title?.trim() || "";
    const domain = getDomainLabel(uri, rawTitle);
    sources.push({
      title: rawTitle || domain,
      url: uri,
      domain,
    });
    if (sources.length >= 8) break;
  }

  return { sources, searchQueries };
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      query?: string;
      classLevel?: number;
      subject?: string;
      language?: LanguageMode;
    };

    const query = (body.query ?? "").trim();
    if (!query) {
      return NextResponse.json(
        { ok: false, message: "Please enter a question to search the web." },
        { status: 400 }
      );
    }

    const apiKey =
      process.env.GEMINI_API_KEY || process.env.GOOGLE_GENERATIVE_AI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        {
          ok: false,
          message: "GEMINI_API_KEY is missing in .env.local.",
        },
        { status: 500 }
      );
    }

    const classLevel =
      typeof body.classLevel === "number" &&
      body.classLevel >= 1 &&
      body.classLevel <= 12
        ? body.classLevel
        : 10;
    const subject = (body.subject ?? "General").trim() || "General";
    const language: LanguageMode =
      body.language === "english" || body.language === "hindi"
        ? body.language
        : "hinglish";

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { apiVersion: "v1beta" },
    });
    const systemInstruction = buildSearchInstruction(
      classLevel,
      subject,
      language
    );

    const userPrompt = `Student Query (Class ${classLevel}, ${subject}): ${query}\n\nSearch the live web for the most accurate, up-to-date facts and answer clearly.`;

    const models = getSearchModelChain();
    let lastError: unknown = null;

    for (const model of models) {
      for (let attemptIdx = 0; attemptIdx < 2; attemptIdx++) {
        const started = Date.now();
        const timeoutMs = /^gemini-3\.6/i.test(model) ? 24_000 : 18_000;
        try {
          const response = await withTimeout(
            ai.models.generateContent({
              model,
              contents: userPrompt,
              config: {
                systemInstruction,
                tools: [{ googleSearch: {} }],
                temperature: 0.25,
              },
            }),
            timeoutMs,
            `web-search-${model}`
          );

          const answer = (response.text ?? "").trim();
          if (!answer) {
            throw new Error("Empty web search response.");
          }

          const { sources, searchQueries } = extractGroundingData(response);
          console.log(`[web-search] ${model} OK in ${Date.now() - started}ms`);

          return NextResponse.json({
            ok: true,
            query,
            answer,
            sources,
            searchQueries,
            model,
            searchedAt: Date.now(),
          });
        } catch (err) {
          lastError = err;
          const elapsed = Date.now() - started;
          const msg = err instanceof Error ? err.message : String(err);
          console.warn(
            `[web-search] ${model} FAIL (${elapsed}ms): ${msg.slice(0, 180)}`
          );

          if (/api[_\s-]?key|401|403|permission|unauth/i.test(msg)) {
            return NextResponse.json(
              { ok: false, message: "GEMINI_API_KEY invalid ya unauthorized hai." },
              { status: 401 }
            );
          }

          if (/429|quota|rate limit|resource_exhausted/i.test(msg)) {
            return NextResponse.json(
              {
                ok: false,
                message:
                  "Live web search limit temporarily reached. Try again in a minute or switch off Web mode for normal NCERT lessons.",
              },
              { status: 429 }
            );
          }

          const is503 = /503|unavailable|overloaded/i.test(msg);
          if (
            is503 &&
            attemptIdx === 0 &&
            elapsed < 3_500 &&
            /flash-lite/i.test(model)
          ) {
            console.log(`[web-search] quick 503 retry on ${model} after 600ms`);
            await sleep(600);
            continue;
          }
          break;
        }
      }
    }

    const fallbackMsg =
      lastError instanceof Error
        ? lastError.message
        : "Could not complete live web search right now.";

    return NextResponse.json(
      { ok: false, message: fallbackMsg },
      { status: 502 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        message:
          err instanceof Error ? err.message : "Unexpected web search error.",
      },
      { status: 500 }
    );
  }
}