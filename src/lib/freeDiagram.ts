interface WikiImageInfo {
  url?: string;
  thumburl?: string;
  mime?: string;
  width?: number;
  height?: number;
}

interface WikiPage {
  pageid?: number;
  title?: string;
  images?: Array<{ title: string }>;
  imageinfo?: WikiImageInfo[];
}

interface WikiApiResponse {
  query?: {
    search?: Array<{ title: string; pageid: number }>;
    pages?: Record<string, WikiPage>;
  };
}

interface RankedDiagram {
  title: string;
  imageUrl: string;
  mime: string;
  score: number;
  source: "wikipedia" | "commons";
}

const WIKI_HEADERS = {
  "User-Agent":
    "CracklyEduApp/1.0 (https://localhost:3000; free-student-project)",
  Accept: "application/json",
};

const globalForDiagramCycle = globalThis as typeof globalThis & {
  __cracklyDiagramCycle?: Map<string, { index: number; ts: number }>;
};
const diagramCycleMap =
  globalForDiagramCycle.__cracklyDiagramCycle ??
  new Map<string, { index: number; ts: number }>();
globalForDiagramCycle.__cracklyDiagramCycle = diagramCycleMap;

const NON_ENGLISH_SUFFIX_RE =
  /[-_.\s(](fr|de|es|it|pt|pt-br|ru|pl|nl|sv|ar|zh|zh-hans|zh-hant|ja|ko|uk|tr|fa|he|hi|ta|te|bn|id|vi|cs|cz|hu|ro|ca|el|no|nb|nn|da|fi|sr|hr|bs|bg|sk|sl|lt|lv|et|mk|be|az|kk|uz|hy|ka|eu|gl|cy|af|ms|th|la|eo|sq|is|ga|mt|sh|ml|mr|gu|pa|kn|ur|ne|si)[)_.\s-]*\.(?:svg|png|jpe?g|webp)$/i;

const NON_ENGLISH_WORD_RE =
  /\b(czech|deutsch|german|french|francais|spanish|espanol|italian|italiano|russian|polish|polski|dutch|nederlands|portuguese|turkish|turkce|arabic|chinese|japanese|korean|swedish|svenska|ukrainian|hungarian|magyar|romanian|greek|latin|catala|suomi|norsk|dansk|hrvatski|srpski|slovak|slovenian|bulgarian|hebrew|persian|vietnamese|indonesian|hindi|bengali|tamil|telugu|malayalam|marathi|gujarati|urdu)\b/i;

const NON_ASCII_RE = /[^\x20-\x7E]/;

const REJECT_FILE_RE =
  /\b(micrograph|histology|ultrasound|sonography|echocardiogram|angiogram|mri|ct[_\s-]?scan|x-?ray|endoscopy|laparoscop|surgery|cadaver|specimen|dissection|autopsy|biopsy|photo|photograph|portrait|statue|painting|book[_\s-]?cover|logo|icon|flag|map|commons-logo|wiki|ambox|edit-clear|question[_\s_-]?book|padlock|symbol|speaker|loudspeaker|sound|audio|play[_\s_-]?button|blank|unlabel(?:led|ed)|no[_\s_-]?labels?|nolabels?|mute|empty|quiz|numbered[_\s_-]?only|superficial|surface[_\s_-]?anatomy|3d[_\s_-]?render)\b/i;

const FLAT_SCHEMATIC_RE =
  /\b(diagram|schematic|scheme|cross[_\s-]?section|sectional|internal|circulation|pathway|cycle|stages|labelled|labeled|vector|simple|simplified|structure|anatomy|graph|plot|curve)\b/i;

const STOP_WORDS = new Set([
  "the",
  "and",
  "for",
  "with",
  "from",
  "into",
  "that",
  "this",
  "show",
  "draw",
  "neat",
  "well",
  "labelled",
  "labeled",
  "label",
  "diagram",
  "explain",
  "process",
  "processes",
  "following",
  "through",
  "karo",
  "banao",
  "mein",
  "aur",
  "tak",
  "hone",
  "mark",
  "clearly",
  "exact",
  "location",
  "stages",
  "stage",
  "class",
  "ncert",
  "about",
  "their",
  "between",
  "after",
  "before",
  "during",
  "components",
  "showing",
]);

const GENERIC_WORDS = new Set([
  "human",
  "body",
  "organ",
  "organs",
  "sectional",
  "section",
  "cross",
  "view",
  "internal",
  "external",
  "system",
  "structure",
  "anatomy",
  "physiology",
  "biology",
  "science",
  "chemistry",
  "physics",
  "mechanism",
  "cycle",
  "pathway",
  "early",
  "development",
  "formation",
  "double",
  "single",
  "simple",
  "basic",
  "detailed",
  "labeled",
  "labelled",
  "diagram",
  "figure",
  "chart",
  "model",
  "overview",
  "part",
  "parts",
  "male",
  "female",
  "plant",
  "animal",
  "cell",
  "cells",
]);

const GENERIC_DIAGRAM_WORDS = new Set([
  "law",
  "effect",
  "circuit",
  "resistor",
  "cell",
  "wave",
  "force",
  "field",
  "energy",
  "graph",
  "curve",
  "plot",
  "diagram",
  "system",
  "cycle",
  "process",
  "structure",
  "reaction",
  "model",
  "theory",
  "principle",
  "characteristic",
  "characteristics",
  "current",
  "voltage",
]);

const OPPOSITE_DIAGRAM_PAIRS: Array<[RegExp, RegExp]> = [
  [/\bseries\b/i, /\bparallel\b/i],
  [/\bconvex\b/i, /\bconcave\b/i],
  [/\bmitosis\b/i, /\bmeiosis\b/i],
  [/\bplant\b/i, /\banimal\b/i],
  [/\bmale\b/i, /\bfemale\b/i],
  [/\bnpn\b/i, /\bpnp\b/i],
  [/\bendothermic\b/i, /\bexothermic\b/i],
  [/\bforward\b/i, /\breverse\b/i],
];

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = 10_000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function cleanKeywords(raw: string): string[] {
  return raw
    .replace(/[^a-zA-Z0-9\s-]/g, " ")
    .split(/[\s-]+/)
    .map((w) => w.trim().toLowerCase())
    .filter((w) => w.length > 2 && !STOP_WORDS.has(w));
}

function wordMatchesTitle(haystackLower: string, word: string): boolean {
  const stem = word.length >= 6 ? word.slice(0, word.length - 1) : word;
  return (
    haystackLower.includes(word) ||
    (stem.length >= 5 && haystackLower.includes(stem))
  );
}

function extractCoreKeywords(input: {
  topic: string;
  diagramTitle?: string | null;
  diagramSearchQuery?: string | null;
  labels: string[];
}): { primaryCore: string[]; labelCore: string[] } {
  const queryWords = cleanKeywords(input.diagramSearchQuery || "");
  const titleWords = cleanKeywords(input.diagramTitle || "");
  const topicWords = cleanKeywords(input.topic);
  const labelWords = input.labels.flatMap((l) => cleanKeywords(l));

  const queryCore = queryWords.filter((w) => !GENERIC_WORDS.has(w));
  const titleCore = titleWords.filter((w) => !GENERIC_WORDS.has(w));
  const topicCore = topicWords.filter((w) => !GENERIC_WORDS.has(w));
  const labelCore = Array.from(
    new Set(labelWords.filter((w) => !GENERIC_WORDS.has(w)))
  ).slice(0, 10);

  const primaryCore = Array.from(
    new Set([...queryCore, ...titleCore, ...topicCore.slice(0, 5)])
  );

  const resolvedPrimary =
    primaryCore.length > 0
      ? primaryCore
      : Array.from(
          new Set([...queryWords, ...titleWords, ...topicWords.slice(0, 4)])
        );

  return { primaryCore: resolvedPrimary, labelCore };
}

function isAcceptableFilename(cleanTitle: string): boolean {
  if (!/\.(svg|png|jpe?g|webp)$/i.test(cleanTitle)) return false;
  if (NON_ASCII_RE.test(cleanTitle)) return false;
  if (NON_ENGLISH_SUFFIX_RE.test(cleanTitle)) return false;
  if (NON_ENGLISH_WORD_RE.test(cleanTitle)) return false;
  if (REJECT_FILE_RE.test(cleanTitle)) return false;
  return true;
}

function scoreCandidate(
  page: WikiPage,
  primaryCore: string[],
  labelCore: string[],
  source: "wikipedia" | "commons"
): RankedDiagram | null {
  const rawTitle = page.title ?? "";
  const cleanTitle = rawTitle.replace(/^File:/i, "");
  if (!isAcceptableFilename(cleanTitle)) return null;

  const info = page.imageinfo?.[0];
  if (!info) return null;

  const mime = (info.mime ?? "").toLowerCase();
  const isSupported =
    mime === "image/svg+xml" ||
    mime === "image/png" ||
    mime === "image/jpeg" ||
    mime === "image/webp";
  if (!isSupported) return null;

  const imageUrl = info.thumburl || info.url;
  if (!imageUrl) return null;

  const width = info.width ?? 0;
  const height = info.height ?? 0;
  if (width > 0 && width < 260) return null;
  if (width > 0 && height > 0) {
    const ratio = width / height;
    if (ratio > 2.8 || ratio < 0.38) return null;
  }

  const lowerTitle = cleanTitle.toLowerCase();
  const normalizedTitle = lowerTitle.replace(/[_-]+/g, " ");
  const requestedText = [...primaryCore, ...labelCore].join(" ");

  // Opposite-concept guard: never serve concave for convex, parallel for series, etc.
  for (const [a, b] of OPPOSITE_DIAGRAM_PAIRS) {
    const reqA = a.test(requestedText);
    const reqB = b.test(requestedText);
    const titleA = a.test(normalizedTitle);
    const titleB = b.test(normalizedTitle);
    if (reqA && !reqB && titleB && !titleA) return null;
    if (reqB && !reqA && titleA && !titleB) return null;
  }

  // Graph vs Circuit schematic guard (prevents V-I Graph from showing Resistors in Series)
  const wantsGraph = primaryCore.some((w) =>
    /^(graph|plot|curve|characteristic|characteristics|slope|spectrum|iv|vi)$/.test(
      w
    )
  );
  const titleIsGraph =
    /(graph|plot|curve|characteristic|v[-_ ]?i|i[-_ ]?v|ohmic|linear|spectrum)/i.test(
      lowerTitle
    );
  const titleIsCircuitSchematic =
    /(series|parallel|breadboard|wheatstone|multimeter|wiring|schematic|circuit)/i.test(
      lowerTitle
    );
  if (wantsGraph && titleIsCircuitSchematic && !titleIsGraph) return null;
  if (
    /\bseries\b/i.test(normalizedTitle) &&
    !/\bseries\b/i.test(requestedText)
  ) {
    return null;
  }
  if (
    /\bparallel\b/i.test(normalizedTitle) &&
    !/\bparallel\b/i.test(requestedText)
  ) {
    return null;
  }

  let primaryMatches = 0;
  let specificPrimaryMatches = 0;
  for (const kw of primaryCore) {
    if (wordMatchesTitle(lowerTitle, kw)) {
      primaryMatches += 1;
      if (!GENERIC_DIAGRAM_WORDS.has(kw.toLowerCase())) {
        specificPrimaryMatches += 1;
      }
    }
  }

  let labelMatches = 0;
  for (const kw of labelCore) {
    if (wordMatchesTitle(lowerTitle, kw)) labelMatches += 1;
  }

  // Hard subject lock: must match at least 1 primary keyword
  if (primaryCore.length > 0 && primaryMatches === 0) return null;
  // If only 1 generic word matched (e.g. "resistor" or "law"), require corroboration
  if (
    primaryMatches === 1 &&
    specificPrimaryMatches === 0 &&
    labelMatches === 0
  ) {
    return null;
  }

  let score = 0;

  if (source === "wikipedia") score += 24;

  score += Math.min(primaryMatches, 4) * 24;
  score += Math.min(specificPrimaryMatches, 3) * 12;
  score += Math.min(labelMatches, 3) * 10;
  if (wantsGraph && titleIsGraph) score += 24;

  // Prefer SVG > PNG > JPG (never drop valid PNG/JPG to negative!)
  if (mime === "image/svg+xml") score += 32;
  else if (mime === "image/png") score += 18;
  else score += 6;

  if (/[-_.\s(]en[)_.\s-]*\.(svg|png|jpe?g)$/i.test(cleanTitle)) score += 16;
  if (FLAT_SCHEMATIC_RE.test(cleanTitle)) score += 20;

  // Light tie-breaker preference for flat diagrams over shaded medical renders
  if (
    /\b(openstax|blausen|cnxs)\b/i.test(cleanTitle) &&
    mime !== "image/svg+xml"
  ) {
    score -= 8;
  }

  return {
    title: cleanTitle,
    imageUrl,
    mime: mime === "image/svg+xml" ? "image/png" : mime,
    score,
    source,
  };
}

async function fetchImageInfoBatch(
  apiBase: string,
  fileTitles: string[],
  primaryCore: string[],
  labelCore: string[],
  source: "wikipedia" | "commons"
): Promise<RankedDiagram[]> {
  if (fileTitles.length === 0) return [];
  const params = new URLSearchParams({
    action: "query",
    format: "json",
    titles: fileTitles.slice(0, 16).join("|"),
    prop: "imageinfo",
    iiprop: "url|mime|size",
    iiurlwidth: "1200",
  });

  const res = await fetchWithTimeout(
    `${apiBase}?${params.toString()}`,
    { headers: WIKI_HEADERS },
    9_000
  );
  if (!res.ok) return [];

  const data = (await res.json()) as WikiApiResponse;
  const pages = Object.values(data.query?.pages ?? {});
  const results: RankedDiagram[] = [];

  for (const page of pages) {
    const scored = scoreCandidate(page, primaryCore, labelCore, source);
    if (scored) results.push(scored);
  }
  return results;
}

async function searchEnglishWikipediaDiagrams(
  queries: string[],
  primaryCore: string[],
  labelCore: string[]
): Promise<RankedDiagram[]> {
  const apiBase = "https://en.wikipedia.org/w/api.php";
  const articleTitles = new Set<string>();

  for (const q of queries.slice(0, 2)) {
    try {
      const searchParams = new URLSearchParams({
        action: "query",
        format: "json",
        list: "search",
        srsearch: q,
        srlimit: "3",
        srnamespace: "0",
      });
      const res = await fetchWithTimeout(
        `${apiBase}?${searchParams.toString()}`,
        { headers: WIKI_HEADERS },
        8_000
      );
      if (!res.ok) continue;
      const data = (await res.json()) as WikiApiResponse;
      for (const item of data.query?.search ?? []) {
        articleTitles.add(item.title);
      }
    } catch {
      // ignore individual search failure
    }
  }

  if (articleTitles.size === 0) return [];

  const imgParams = new URLSearchParams({
    action: "query",
    format: "json",
    titles: Array.from(articleTitles).slice(0, 4).join("|"),
    prop: "images",
    imlimit: "60",
  });

  const imgRes = await fetchWithTimeout(
    `${apiBase}?${imgParams.toString()}`,
    { headers: WIKI_HEADERS },
    8_000
  );
  if (!imgRes.ok) return [];

  const imgData = (await imgRes.json()) as WikiApiResponse;
  const pages = Object.values(imgData.query?.pages ?? {});
  const candidateFiles: string[] = [];
  const seen = new Set<string>();

  for (const page of pages) {
    for (const img of page.images ?? []) {
      const fullTitle = img.title;
      if (seen.has(fullTitle)) continue;
      seen.add(fullTitle);

      const clean = fullTitle.replace(/^File:/i, "");
      if (!isAcceptableFilename(clean)) continue;

      const lower = clean.toLowerCase();
      const hitsPrimary = primaryCore.some((kw) => wordMatchesTitle(lower, kw));
      if (!hitsPrimary) continue;

      candidateFiles.push(fullTitle);
    }
  }

  candidateFiles.sort((a, b) => {
    const rank = (name: string) => {
      let s = 0;
      if (/\.svg$/i.test(name)) s += 5;
      if (FLAT_SCHEMATIC_RE.test(name)) s += 3;
      return s;
    };
    return rank(b) - rank(a);
  });

  return fetchImageInfoBatch(
    apiBase,
    candidateFiles.slice(0, 16),
    primaryCore,
    labelCore,
    "wikipedia"
  );
}

async function searchCommonsDiagrams(
  queries: string[],
  primaryCore: string[],
  labelCore: string[]
): Promise<RankedDiagram[]> {
  const apiBase = "https://commons.wikimedia.org/w/api.php";
  const allResults: RankedDiagram[] = [];

  for (const q of queries.slice(0, 3)) {
    try {
      const params = new URLSearchParams({
        action: "query",
        format: "json",
        generator: "search",
        gsrnamespace: "6",
        gsrsearch: q,
        gsrlimit: "15",
        prop: "imageinfo",
        iiprop: "url|mime|size",
        iiurlwidth: "1200",
      });

      const res = await fetchWithTimeout(
        `${apiBase}?${params.toString()}`,
        { headers: WIKI_HEADERS },
        9_000
      );
      if (!res.ok) continue;

      const data = (await res.json()) as WikiApiResponse;
      for (const page of Object.values(data.query?.pages ?? {})) {
        const scored = scoreCandidate(page, primaryCore, labelCore, "commons");
        if (scored) allResults.push(scored);
      }
      if (allResults.filter((r) => r.score >= 95).length >= 2) break;
    } catch {
      // ignore individual search failure
    }
  }

  return allResults;
}

function buildQueries(input: {
  subject: string;
  diagramTitle?: string | null;
  diagramSearchQuery?: string | null;
  primaryCore: string[];
  labelCore: string[];
}): { wikiQueries: string[]; commonsQueries: string[] } {
  const cleanSearch = (input.diagramSearchQuery || "")
    .replace(/[^a-zA-Z0-9\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  const cleanTitle = (input.diagramTitle || "")
    .replace(
      /\b(sectional\s+view\s+of|diagram\s+of|structure\s+of|components\s+of|neat|well[-\s]?labelled)\b/gi,
      " "
    )
    .replace(/[^a-zA-Z0-9\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  const wikiQueries = Array.from(
    new Set(
      [
        cleanSearch,
        cleanTitle,
        input.primaryCore.slice(0, 3).join(" "),
        input.primaryCore.slice(0, 2).join(" "),
      ].filter((q) => q.length >= 3)
    )
  );

  const isBio = /bio|science/i.test(input.subject);
  const coreStr = cleanSearch || input.primaryCore.slice(0, 3).join(" ");
  const commonsQueries = Array.from(
    new Set(
      [
        `${coreStr} diagram svg`,
        `${coreStr} diagram en`,
        isBio
          ? `${input.primaryCore.slice(0, 2).join(" ")} anatomy diagram`
          : `${input.primaryCore.slice(0, 2).join(" ")} schematic diagram`,
        `${input.primaryCore.slice(0, 2).join(" ")} ${input.labelCore.slice(0, 2).join(" ")}`.trim(),
      ].filter((q) => q.length >= 4)
    )
  );

  return { wikiQueries, commonsQueries };
}

export async function fetchFreeTextbookDiagram(input: {
  topic: string;
  subject: string;
  classLevel: number;
  diagramTitle?: string | null;
  diagramSearchQuery?: string | null;
  diagramPrompt?: string | null;
  labels: string[];
}): Promise<{ model: string; mimeType: string; imageDataUrl: string } | null> {
  const { primaryCore, labelCore } = extractCoreKeywords(input);
  const { wikiQueries, commonsQueries } = buildQueries({
    subject: input.subject,
    diagramTitle: input.diagramTitle,
    diagramSearchQuery: input.diagramSearchQuery,
    primaryCore,
    labelCore,
  });

  const [wikiCandidates, commonsCandidates] = await Promise.all([
    searchEnglishWikipediaDiagrams(wikiQueries, primaryCore, labelCore),
    searchCommonsDiagrams(commonsQueries, primaryCore, labelCore),
  ]);

  const byTitle = new Map<string, RankedDiagram>();
  for (const cand of [...wikiCandidates, ...commonsCandidates]) {
    const existing = byTitle.get(cand.title);
    if (!existing || cand.score > existing.score) {
      byTitle.set(cand.title, cand);
    }
  }

  const ranked = Array.from(byTitle.values())
    .filter((c) => c.score >= 56)
    .sort((a, b) => b.score - a.score);

  if (ranked.length === 0) {
    console.log(
      `[diagram-free] No high-confidence diagram found for "${input.diagramSearchQuery || input.diagramTitle || input.topic}"`
    );
    return null;
  }

  const topScore = ranked[0].score;
  const strongPool = ranked
    .filter((c) => c.score >= Math.max(56, topScore - 10))
    .slice(0, 2);

  const cycleKey = (
    input.diagramSearchQuery ||
    input.diagramTitle ||
    input.topic
  )
    .toLowerCase()
    .trim();
  const prev = diagramCycleMap.get(cycleKey);
  const now = Date.now();
  const nextIdx =
    prev && now - prev.ts < 5 * 60_000
      ? (prev.index + 1) % strongPool.length
      : 0;
  diagramCycleMap.set(cycleKey, { index: nextIdx, ts: now });

  const winner = strongPool[nextIdx] ?? ranked[0];

  try {
    const imgRes = await fetchWithTimeout(
      winner.imageUrl,
      { headers: { "User-Agent": WIKI_HEADERS["User-Agent"] } },
      12_000
    );
    if (imgRes.ok) {
      const contentType =
        imgRes.headers.get("content-type")?.split(";")[0]?.trim() ||
        winner.mime ||
        "image/png";
      if (contentType.startsWith("image/")) {
        const buf = Buffer.from(await imgRes.arrayBuffer());
        if (buf.length > 500) {
          console.log(
            `[diagram-free] ${winner.source} OK (#${nextIdx + 1}/${strongPool.length}, score=${winner.score}): ${winner.title}`
          );
          return {
            model: `${winner.source === "wikipedia" ? "English Wikipedia" : "Wikimedia Commons"} (${winner.title})`,
            mimeType: contentType,
            imageDataUrl: `data:${contentType};base64,${buf.toString("base64")}`,
          };
        }
      }
    }
  } catch (err) {
    console.warn(
      "[diagram-free] base64 fetch fallback to direct URL:",
      err instanceof Error ? err.message : String(err)
    );
  }

  return {
    model: `${winner.source === "wikipedia" ? "English Wikipedia" : "Wikimedia Commons"} (${winner.title})`,
    mimeType: winner.mime,
    imageDataUrl: winner.imageUrl,
  };
}