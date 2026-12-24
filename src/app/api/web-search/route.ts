import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import type { LanguageMode } from "@/types/curriculum";

export const runtime = "nodejs";
export const maxDuration = 30;

interface SearchSource {
  title: string;
  url: string;
  domain: string;
}

const MODELS = ["gemini-2.5-flash", "gemini-2.0-flash"] as const;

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

    const ai = new GoogleGenAI({ apiKey });
    const systemInstruction = buildSearchInstruction(
      classLevel,
      subject,
      language
    );

    const userPrompt = `Student Query (Class ${classLevel}, ${subject}): ${query}\n\nSearch the live web for the most accurate, up-to-date facts and answer clearly.`;

    let lastError: unknown = null;

    for (const model of MODELS) {
      try {
        const response = await ai.models.generateContent({
          model,
          contents: userPrompt,
          config: {
            systemInstruction,
            tools: [{ googleSearch: {} }],
            temperature: 0.25,
          },
        });

        const answer = (response.text ?? "").trim();
        if (!answer) {
          throw new Error("Empty web search response.");
        }

        const { sources, searchQueries } = extractGroundingData(response);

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
        const msg = err instanceof Error ? err.message : String(err);
        // If quota/rate-limit hit, stop retrying other models blindly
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