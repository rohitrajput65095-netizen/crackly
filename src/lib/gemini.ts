import dns from "node:dns";
import { GoogleGenAI } from "@google/genai";
import { getSyllabusPromptBlock } from "@/data/syllabus";
import {
  compileMathExpression,
  formatNumericTick,
  normalizeMathExpression,
  shouldUsePiTicks,
} from "@/lib/graphEngine";
import {
  LessonPlanSchema,
  type DoubtRequest,
  type LessonPlan,
  type LinearConstraint,
  type LinearProgramSpec,
  type TeachRequest,
} from "@/types/lesson";

// Fix silent IPv6 fetch stalls on Windows / Node 20-24
try {
  dns.setDefaultResultOrder("ipv4first");
} catch {
  // ignore in non-Node runtimes
}

export class GeminiServiceError extends Error {
  status: number;
  code:
    | "MISSING_API_KEY"
    | "RATE_LIMITED"
    | "AUTH_ERROR"
    | "INVALID_AI_OUTPUT"
    | "UPSTREAM_ERROR";

  constructor(
    code: GeminiServiceError["code"],
    status: number,
    message: string
  ) {
    super(message);
    this.name = "GeminiServiceError";
    this.code = code;
    this.status = status;
  }
}

const globalForCooldown = globalThis as typeof globalThis & {
  __cracklyModelCooldown?: Map<string, number>;
};
const modelCooldownUntil =
  globalForCooldown.__cracklyModelCooldown ?? new Map<string, number>();
globalForCooldown.__cracklyModelCooldown = modelCooldownUntil;

const DEFAULT_COOLDOWN_MS = 60_000;
const NOT_FOUND_COOLDOWN_MS = 10 * 60_000;

function markModelUnhealthy(model: string, durationMs = DEFAULT_COOLDOWN_MS) {
  modelCooldownUntil.set(model, Date.now() + durationMs);
}

function isModelCoolingDown(model: string): boolean {
  const until = modelCooldownUntil.get(model);
  if (!until) return false;
  if (Date.now() >= until) {
    modelCooldownUntil.delete(model);
    return false;
  }
  return true;
}

function createAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new GeminiServiceError(
      "MISSING_API_KEY",
      503,
      "GEMINI_API_KEY .env.local me set nahi hai. Key add karke server restart karo."
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { apiVersion: "v1beta" },
  });
}

function withTimeout<T>(
  promise: Promise<T>,
  ms: number,
  label: string
): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(
        new Error(
          `TIMEOUT:${label} took longer than ${Math.round(ms / 1000)}s`
        )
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

function formatReadableError(raw: string): string {
  const trimmed = raw.trim();
  if (/503|unavailable|high demand|overloaded/i.test(trimmed)) {
    return "Servers par abhi load zyada hai (503). Ek baar dubara try karo.";
  }
  if (/429|quota|rate limit|resource_exhausted/i.test(trimmed)) {
    return "Rate limit hit hua (429). Thodi der baad try karo.";
  }
  if (/api[_\s-]?key|401|403|permission|unauth/i.test(trimmed)) {
    return "GEMINI_API_KEY invalid ya unauthorized lag rahi hai.";
  }
  if (trimmed.startsWith("TIMEOUT:")) {
    return "AI response slow tha (timeout). Internet check karke dubara try karo.";
  }
  try {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start !== -1 && end > start) {
      const parsed = JSON.parse(trimmed.slice(start, end + 1)) as {
        error?: { message?: string };
      };
      if (parsed.error?.message) return parsed.error.message.slice(0, 220);
    }
  } catch {
    // ignore JSON parse errors
  }
  return trimmed.slice(0, 220);
}

function getTextModelChain(): string[] {
  const primary = process.env.GEMINI_MODEL?.trim() || "gemini-3.1-flash-lite";
  const extras = (
    process.env.GEMINI_FALLBACK_MODELS?.trim() ||
    "gemini-3.5-flash-lite,gemini-3.5-flash"
  )
    .split(",")
    .map((m) => m.trim())
    .filter((m) => Boolean(m) && !m.endsWith("-latest"));

  const unique = Array.from(new Set([primary, ...extras])).slice(0, 3);
  const healthy = unique.filter((m) => !isModelCoolingDown(m));
  const cooling = unique.filter((m) => isModelCoolingDown(m));
  return [...healthy, ...cooling];
}

function getTtsModelChain(): string[] {
  const envPrimary = process.env.GEMINI_TTS_MODEL?.trim();
  const candidates = [
    ...(envPrimary ? [envPrimary] : []),
    "gemini-2.5-flash-preview-tts",
    "gemini-3.8-flash-lite-tts",
    "gemini-3.8-flash-tts",
  ];
  const unique = Array.from(new Set(candidates));
  const healthy = unique.filter((m) => !isModelCoolingDown(`tts:${m}`));
  return healthy.length > 0 ? healthy : unique.slice(0, 1);
}

function detectExplicitDiagramRequest(topic: string): boolean {
  return /\b(diagram|draw|well[-\s]?label(?:led|ed)?|label\s+karo|chitra|figure|sketch|reproductive\s+system|nephron|human\s+heart|heart|circulation|neuron|synapse|embryo\s+sac|double\s+fertili[sz]ation|chloroplast|mitochondria|digestive\s+system|respiratory\s+system|excretory\s+system|human\s+eye|human\s+brain|photosynthesis|reflex\s+arc|ovulation|implantation)\b/i.test(
    topic
  );
}

function isAbstractTheoryTopic(topic: string, title: string): boolean {
  if (/\b(diagram|draw|sketch|chitra|label\s+karo)\b/i.test(topic)) {
    return false;
  }
  const combined = `${topic} ${title}`.toLowerCase();
  const hasPhysicalStructure =
    /\b(heart|nephron|kidney|brain|eye|ear|lung|stomach|liver|neuron|synapse|flower|embryo\s*sac|ovule|sperm|ovum|placenta|uterus|ovary|fallopian|testis|cell|mitochondria|chloroplast|dna|rna|chromosome|circuit|lens|mirror|prism|generator|motor|transformer|distillation|titration|reproductive\s+system|digestive\s+system|respiratory\s+system|excretory\s+system|nervous\s+system|double\s+fertili[sz]ation|ovulation|implantation|reflex\s+arc|photosynthesis|meiosis|mitosis)\b/i.test(
      combined
    );
  if (hasPhysicalStructure) return false;
  return /\b(health|program|programme|strategy|strategies|problem|problems|policy|policies|awareness|education|planning|control|prevention|management|importance|significance|advantages|disadvantages|benefits|challenges|causes|effects|types\s+of|methods\s+of|principles|laws|rights|ethics|clinic|clinics|rch|population|contraception|infertility)\b/i.test(
    combined
  );
}

function detectProblemInput(topic: string): boolean {
  const t = topic.trim();
  if (
    detectExplicitDiagramRequest(t) &&
    !/\\int|\\frac|\b(calculate|evaluate|solve|find the value|find the area|area enclosed|area bounded|maximize|minimize|subject to|emf|molarity|molality|first[-\s]?order)\b/i.test(
      t
    )
  ) {
    return false;
  }
  if (t.length > 90 && /\\frac|\\int|\$\$|=/.test(t)) return true;
  if (
    /\\int|\\frac|\\sum|\\lim|<=|>=|≤|≥|\b(evaluate|solve|simplify|factorise|factorize|expand|find the value|find the area|area enclosed|area bounded|maximize|minimize|maximise|minimise|subject to|prove that|calculate|exact value|kya hogi|kya hoga|kitna hoga|integrate|differentiate|find x|emf|given:|if\s+[a-z]\s*=|first[-\s]?order|vapour pressure|molar mass|molarity|molality|osmotic)\b/i.test(
      t
    )
  ) {
    return true;
  }
  if (/\bA\b.*\bB\b.*\bC\b.*\bD\b/.test(t)) return true;
  return false;
}

function isMathsRequest(req: TeachRequest): boolean {
  if (
    /\b(math|maths|mathematics|calculus|algebra|geometry|trigonometry|statistics)\b/i.test(
      req.subject
    )
  ) {
    return true;
  }
  return /\\int|\\frac|\\sum|\\lim|<=|>=|≤|≥|\b(integrate|differentiate|derivative|integral|parabola|ellipse|hyperbola|matrix|matrices|determinant|vector|probability|quadratic|polynomial|linear programming|maximize|minimize|subject to|simplify|factori[sz]e|equation|inequality|sin|cos|tan|log|ln)\b/i.test(
    req.topic
  );
}

function buildLessonSystemInstruction(
  req: TeachRequest,
  isProblem: boolean,
  explicitDiagram: boolean
): string {
  const teacherVoice =
    req.teacherId === "aarav"
      ? "You are Aarav Sir — India's clearest personal NCERT/JEE/NEET mentor."
      : "You are Ananya Ma'am — an empathetic, crystal-clear Indian NCERT teacher.";

  const langRule =
    req.language === "hindi"
      ? "LANGUAGE (Devanagari Hindi): Write ALL prose in natural Devanagari Hindi (keep math/NCERT symbols accurate). Set voiceScript to null."
      : req.language === "english"
        ? "LANGUAGE (Indian English): Write ALL prose strictly in crisp, warm Indian English (zero Hindi words). Set voiceScript to null."
        : [
            "LANGUAGE (STRICT HINGLISH): Write EVERY prose field (explanation, conceptIntuition, whyThisStep, takeaway, realLifeExample, microBreakdown, boardLines, noteBullets, finalAnswer, verificationNote, speech) in natural Roman-Hindi Hinglish + exact English NCERT terms.",
            "Keep ONLY 'examNotes.examAnswer' and 'examNotes.coreDefinition' in crisp Board-Exam English.",
            "VOICE SCRIPT: For each step, write a short 'voiceScript' in spoken Devanagari Hindi + English terms (zero LaTeX backslashes).",
          ].join("\n");

  const levelRule =
    req.classLevel <= 5
      ? "Level: Class 1-5 primary."
      : req.classLevel <= 10
        ? "Level: Class 6-10 (NCERT / CBSE / ICSE)."
        : req.examMode === "competitive"
          ? "Level: Class 11-12 Competitive (JEE / NEET / CUET)."
          : "Level: Class 11-12 Board Exam (NCERT).";

  const universalMathsBlock = isMathsRequest(req)
    ? "MATHS RULES: Use 2-4 crisp steps for simple problems and 4-5 zero-skip steps for advanced problems. Verify arithmetic, signs, limits, and units in 'verificationNote'. Never invent fake stories or currencies. Only populate 'visualSpec' when `function_plot` or `linear_program` matches accurately; else null."
    : "";

  const priorityTagRule =
    "PRIORITY TAG: Set 'priorityTag' on each step to one of: 'board_imp' | 'exam_trap' | 'diagram_must' | 'formula_key' | 'core_concept'.";

  const diagramRules = [
    explicitDiagram
      ? "DIAGRAM: Set 'needsDiagram' to true."
      : "DIAGRAM: Set 'needsDiagram' to true ONLY for concrete physical/anatomical/cellular/optical/circuit structures that have an NCERT diagram; otherwise FALSE.",
    "When true, include 'diagramTitle', 2-4 word English 'diagramSearchQuery', 5-8 'diagramLabels', and set each step's 'diagramFocus' to an exact label name.",
  ].join(" ");

  const modeRules = isProblem
    ? [
        "MODE = 'problem' (WHITEBOARD SOLVER):",
        "- Set mode='problem', needsDiagram=false, workedExample=null.",
        "- Copy exact question into 'problemStatement' (wrap math in $...$). Fill 'givenData' and a crisp 2-sentence 'conceptIntuition'.",
        "- VISUALS: LPP -> visualSpec.type='linear_program' (never function_plot). Area between 2 curves -> function_plot with expression & secondExpression + shadeFrom/shadeTo + keyPoints. Trig pi-bounds -> xPiTicks=true.",
        "- STRICT SEPARATION: Keep 'explanation' to 1-2 short plain sentences (NEVER put \\\\begin{aligned}, \\\\, or multi-line derivations inside 'explanation'!). Put ALL multi-step vertical derivations ONLY in 'mathLatex' using \\\\begin{aligned}...\\\\end{aligned} (NO $ or $$).",
        "- Wrap inline math in $...$ in all other text fields. Fill concise 'whyThisStep', 'realLifeExample' (quick tip), 'verificationNote', 2 'commonMistakes', and 1-2 MCQs in 'quickChecks'.",
        priorityTagRule,
      ].join("\n")
    : [
        "MODE = 'concept' (CONCISE NCERT MASTERCLASS):",
        "- Set mode='concept', givenData=[], verificationNote=null, visualSpec=null.",
        diagramRules,
        priorityTagRule,
        "- Write a crisp 2-sentence 'conceptIntuition'.",
        "- Teach in 3 to 4 crisp, high-clarity steps (2-3 sentence explanations, 2-3 boardLines, 1-sentence whyThisStep, golden takeaway, 3-4 ncertKeywords, 2-3 noteBullets with **bold NCERT terms**).",
        "- Keep 'examNotes' complete yet concise (coreDefinition, flowSummary, compact examAnswer with **bold terms**, optional comparison table, 2 commonMistakes, memoryTrick, boardExamTip) and 2 MCQs in 'quickChecks'.",
      ].join("\n");

  return [
    teacherVoice,
    langRule,
    levelRule,
    req.stream ? `Stream: ${req.stream}.` : "",
    `Subject: ${req.subject} | Class ${req.classLevel}.`,
    getSyllabusPromptBlock(req.classLevel, req.subject),
    universalMathsBlock,
    modeRules,
    "STRICT JSON & LATEX: Double-escape EVERY LaTeX backslash in JSON strings (\\\\frac, \\\\int, \\\\begin{aligned}). Inside 'mathLatex', write pure LaTeX only (NO $ or $$). Keep responses crisp and fast.",
    "Return ONLY valid JSON matching this schema ('steps' BEFORE 'finalAnswer'):",
    `{
  "mode": "problem" | "concept",
  "syllabusCheck": { "status": "in_syllabus" | "foundation_lower_class" | "advanced_higher_class" | "different_subject", "message": string | null, "recommendedTopics": string[] },
  "visualSpec": {
    "type": "galvanic_cell" | "function_plot" | "linear_program" | "electric_field",
    "title": string,
    "caption": string | null,
    "galvanicCell": { "anodeMetal": string, "anodeIon": string, "anodeConc": number, "anodeE0": number, "anodeElectrons": number, "cathodeMetal": string, "cathodeIon": string, "cathodeConc": number, "cathodeE0": number, "cathodeElectrons": number, "rtByF": number, "temperatureK": number, "saltBridge": string } | null,
    "functionPlot": { "expression": string, "label": string, "secondExpression": string | null, "secondLabel": string | null, "xMin": number, "xMax": number, "shadeFrom": number | null, "shadeTo": number | null, "xPiTicks": boolean, "keyPoints": [{ "x": number, "y": number | null, "label": string }] } | null,
    "linearProgram": { "sense": "max" | "min", "cx": number, "cy": number, "objectiveLabel": string | null, "constraints": [{ "a": number, "b": number, "op": "<=" | ">=", "rhs": number, "label": string }], "nonNegative": boolean, "xLabel": string, "yLabel": string } | null,
    "electricField": { "charges": [{ "qMicroC": number, "x": number }], "nullPointX": number | null, "unitLabel": "m" } | null
  } | null,
  "title": string,
  "subject": string,
  "classLevel": number,
  "summary": string,
  "problemStatement": string | null,
  "conceptIntuition": string | null,
  "givenData": [{ "symbol": string, "value": string, "meaning": string }],
  "needsDiagram": boolean,
  "diagramTitle": string | null,
  "diagramSearchQuery": string | null,
  "diagramPrompt": string | null,
  "diagramLabels": [{ "name": string, "role": string }],
  "steps": [
    {
      "stepNumber": number,
      "title": string,
      "speech": string,
      "voiceScript": string | null,
      "boardHeading": string,
      "explanation": string,
      "mathLatex": string | null,
      "whyThisStep": string | null,
      "takeaway": string | null,
      "priorityTag": "board_imp" | "exam_trap" | "diagram_must" | "formula_key" | "core_concept",
      "ncertKeywords": string[],
      "microBreakdown": string[],
      "boardLines": string[],
      "highlightFormula": string | null,
      "realLifeExample": string | null,
      "diagramFocus": string | null,
      "noteHeading": string,
      "noteBullets": string[]
    }
  ],
  "finalAnswer": string | null,
  "verificationNote": string | null,
  "workedExample": {
    "title": string,
    "problem": string,
    "steps": string[],
    "finalAnswer": string
  } | null,
  "examNotes": {
    "coreDefinition": string,
    "flowSummary": string[],
    "examAnswer": string | null,
    "keyFormulas": string[],
    "comparisonTitle": string | null,
    "comparisonHeaders": string[],
    "comparisonRows": string[][],
    "commonMistakes": string[],
    "memoryTrick": string | null,
    "boardExamTip": string | null
  },
  "keyTerms": [{ "term": string, "definition": string }],
  "quickChecks": [
    {
      "question": string,
      "options": string[],
      "answerIndex": number,
      "explanation": string
    }
  ]
}`,
  ]
    .filter(Boolean)
    .join("\n");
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

function safeParseAiJson(raw: string): unknown {
  const extracted = extractJsonObject(raw);
  const repaired = repairJsonLatexEscapes(extracted);
  try {
    return JSON.parse(repaired);
  } catch {
    return JSON.parse(extracted);
  }
}

function repairLatexControlChars(text: string): string {
  return text
    .replace(/\f(rac|orall)/g, "\\f$1")
    .replace(/\t(an|heta|imes|ext|o\b|riangle|au)/g, "\\t$1")
    .replace(/\r(ight|ho|oot)/g, "\\r$1")
    .replace(/\x08(eta|inom|ig|egin|ar|oldsymbol)/g, "\\b$1")
    .replace(
      /(?<!\\)\\\\(begin|end|d?t?frac|sqrt|int|sum|lim|left|right|cdot|times|Rightarrow|rightarrow|text|mathrm)/g,
      "\\$1"
    )
    .replace(/<->/g, "↔")
    .replace(/->/g, "→")
    .replace(/=>/g, "⇒")
    .trim();
}

const MATH_ENV_BLOCK_RE =
  /(?:\$\$?\s*)?\\begin\{(aligned|align\*?|gather\*?|cases|pmatrix|bmatrix|vmatrix|matrix)\}([\s\S]*?)\\end\{\1\}(?:\s*\$\$?)?/g;

const UNWRAPPED_LATEX_CMD_RE =
  /\\(?:d?t?frac|sqrt|int|iint|oint|sum|prod|lim|left|right|big|Big|bigg|Bigg|alpha|beta|gamma|Gamma|delta|Delta|epsilon|varepsilon|zeta|eta|theta|vartheta|Theta|iota|kappa|lambda|Lambda|mu|nu|xi|Xi|pi|varpi|Pi|rho|varrho|sigma|varsigma|Sigma|tau|upsilon|Upsilon|phi|varphi|Phi|chi|psi|Psi|omega|Omega|infty|partial|nabla|hbar|ell|times|cdot|div|pm|mp|le|leq|ge|geq|neq|approx|equiv|propto|sim|simeq|cong|perp|parallel|angle|triangle|circ|degree|in|notin|subset|subseteq|cup|cap|forall|exists|rightarrow|Rightarrow|leftarrow|Leftarrow|leftrightarrow|Leftrightarrow|to|mapsto|implies|iff|therefore|because|sin|cos|tan|sec|csc|cosec|cot|arcsin|arccos|arctan|sinh|cosh|tanh|log|ln|exp|det|max|min|text|mathrm|mathbf|mathit|mathbb|mathcal|boldsymbol|operatorname|vec|hat|widehat|bar|overline|underline|tilde|widetilde|dot|ddot|binom|dots|ldots|cdots)(?![a-zA-Z])/;
function balanceSpanDelimiters(
  seg: string,
  left: number,
  right: number,
  cmdIdx: number
): [number, number] {
  let l = left;
  let r = right;

  while (l < cmdIdx && (seg[l] === "(" || seg[l] === "[")) {
    const openCh = seg[l];
    const closeCh = openCh === "(" ? ")" : "]";
    let depth = 0;
    for (let k = l; k < r; k++) {
      if (seg[k] === openCh) depth += 1;
      else if (seg[k] === closeCh) depth -= 1;
    }
    if (depth > 0) {
      l += 1;
      while (l < cmdIdx && /\s/.test(seg[l])) l += 1;
    } else {
      break;
    }
  }

  while (r > cmdIdx && (seg[r - 1] === ")" || seg[r - 1] === "]")) {
    const closeCh = seg[r - 1];
    const openCh = closeCh === ")" ? "(" : "[";
    let depth = 0;
    for (let k = l; k < r; k++) {
      if (seg[k] === openCh) depth += 1;
      else if (seg[k] === closeCh) depth -= 1;
    }
    if (depth < 0) {
      r -= 1;
      while (r > cmdIdx && /\s/.test(seg[r - 1])) r -= 1;
    } else {
      break;
    }
  }

  return [l, r];
}

function wrapUnwrappedLatexInProse(text: string): string {
  const envProtected = text
    .split(/(\$\$[\s\S]*?\$\$|\$[^$\n]+\$)/g)
    .map((seg, idx) => {
      if (idx % 2 === 1) return seg;
      return seg.replace(
        /\\begin\{(aligned|align\*?|gather\*?|cases|pmatrix|bmatrix|vmatrix|matrix)\}[\s\S]*?\\end\{\1\}/g,
        (match) => `$$${match}$$`
      );
    })
    .join("");

  if (!UNWRAPPED_LATEX_CMD_RE.test(envProtected)) return envProtected;

  const segments = envProtected.split(/(\$\$[\s\S]*?\$\$|\$[^$\n]+\$)/g);
  return segments
    .map((seg, idx) => {
      if (idx % 2 === 1 || !UNWRAPPED_LATEX_CMD_RE.test(seg)) return seg;

      let out = "";
      let cursor = 0;

      while (cursor < seg.length) {
        const rest = seg.slice(cursor);
        const match = UNWRAPPED_LATEX_CMD_RE.exec(rest);
        if (!match) {
          out += rest;
          break;
        }

        const cmdIdx = cursor + match.index;
        let left = cmdIdx;
        while (left > cursor) {
          const ch = seg[left - 1];
          if (/[0-9+\-*/=^_(),.[\]\s]/.test(ch)) {
            left -= 1;
            continue;
          }
          if (/[a-zA-Z]/.test(ch)) {
            const before = left >= 2 ? seg[left - 2] : "";
            const after = left < seg.length ? seg[left] : "";
            if (!/[a-zA-Z]/.test(before) && !/[a-zA-Z]/.test(after)) {
              left -= 1;
              continue;
            }
          }
          break;
        }
        while (left < cmdIdx && /[\s,.;:]/.test(seg[left])) left += 1;

        let right = cmdIdx;
        const advanceBalanced = (openCh: string, closeCh: string) => {
          if (seg[right] !== openCh) return false;
          let depth = 0;
          while (right < seg.length) {
            if (seg[right] === openCh) depth += 1;
            else if (seg[right] === closeCh) {
              depth -= 1;
              if (depth === 0) {
                right += 1;
                return true;
              }
            }
            right += 1;
          }
          return true;
        };

        while (right < seg.length) {
          const ch = seg[right];
          if (ch === "\\") {
            if (seg[right + 1] === "\\") break;
            right += 1;
            if (right < seg.length && /[,;! ]/.test(seg[right])) right += 1;
            else {
              while (right < seg.length && /[a-zA-Z]/.test(seg[right])) {
                right += 1;
              }
            }
            continue;
          }
          if (ch === "{") {
            advanceBalanced("{", "}");
            continue;
          }
          if (ch === "[") {
            advanceBalanced("[", "]");
            continue;
          }
          if (/[0-9+\-*/=^_()|\]]/.test(ch)) {
            right += 1;
            continue;
          }
          if (ch === " ") {
            const ahead = seg.slice(right).trimStart();
            if (
              (ahead.startsWith("\\") && !ahead.startsWith("\\\\")) ||
              /^[0-9+\-*/=^_(]/.test(ahead) ||
              /^d[xt]\b/.test(ahead) ||
              /^[a-zA-Z](?![a-zA-Z])/.test(ahead)
            ) {
              right += 1;
              continue;
            }
            break;
          }
          if (/[a-zA-Z]/.test(ch)) {
            const wordMatch = /^[a-zA-Z]+/.exec(seg.slice(right));
            const word = wordMatch ? wordMatch[0] : ch;
            if (word.length === 1 || word === "dx" || word === "dt") {
              right += word.length;
              continue;
            }
            break;
          }
          break;
        }

        while (right > cmdIdx && /[\s,.;:]/.test(seg[right - 1])) right -= 1;

        const [balLeft, balRight] = balanceSpanDelimiters(
          seg,
          left,
          right,
          cmdIdx
        );

        out += seg.slice(cursor, balLeft);
        const mathBody = seg.slice(balLeft, balRight).trim();
        out += mathBody ? `$${mathBody}$` : seg.slice(balLeft, balRight);
        cursor = balRight;
      }

      return out;
    })
    .join("");
}

function rescueMathBlocksFromStep(
  rawExplanation: string,
  rawMathLatex: string | null | undefined,
  fallbackHeading: string
): { explanation: string; mathLatex: string | null } {
  const repairedExp = repairLatexControlChars(rawExplanation);
  const extractedBlocks: string[] = [];

  MATH_ENV_BLOCK_RE.lastIndex = 0;
  const cleanedExpRaw = repairedExp.replace(
    MATH_ENV_BLOCK_RE,
    (_full, envName: string, body: string) => {
      const cleanBody = body.trim();
      if (cleanBody) {
        extractedBlocks.push(
          `\\begin{${envName}}\n${cleanBody}\n\\end{${envName}}`
        );
      }
      return " ";
    }
  );

  if (extractedBlocks.length === 0) {
    return {
      explanation: cleanProseText(repairedExp),
      mathLatex: formatMultilineMathLatex(rawMathLatex),
    };
  }

  let finalExp = cleanedExpRaw
    .replace(/\s+([.,;:])/g, "$1")
    .replace(/:\s*([.,])/g, "$1")
    .replace(/:\s*$/g, ".")
    .replace(/\s{2,}/g, " ")
    .trim();

  if (!finalExp || finalExp.length < 3) {
    finalExp = fallbackHeading;
  }

  const baseMath = formatMultilineMathLatex(rawMathLatex);
  let mergedMath = extractedBlocks.join(" \\\\[6pt]\n");

  if (baseMath) {
    const compactExtracted = mergedMath.replace(/\s+/g, "");
    const compactBase = baseMath.replace(/\s+/g, "");
    const alreadyPresent =
      compactExtracted.includes(compactBase) ||
      (compactBase.includes("=") &&
        compactExtracted.includes(compactBase.split("=").pop() ?? ""));

    if (!alreadyPresent) {
      if (
        mergedMath.endsWith("\\end{aligned}") &&
        !baseMath.includes("\\begin{")
      ) {
        mergedMath = mergedMath.replace(
          /\\end\{aligned\}$/,
          `\\\\\n\\Rightarrow\\; & ${baseMath}\n\\end{aligned}`
        );
      } else {
        mergedMath = `${mergedMath} \\\\[6pt]\n${baseMath}`;
      }
    }
  }

  return {
    explanation: cleanProseText(finalExp),
    mathLatex: mergedMath,
  };
}

function formatMultilineMathLatex(
  raw: string | null | undefined
): string | null {
  const cleaned = cleanOptionalString(raw);
  if (!cleaned) return null;

  const stripped = cleaned
    .replace(/^\$\$|\$\$$/g, "")
    .replace(/^\$|\$$/g, "")
    .trim();
  if (!stripped) return null;

  if (/\\begin\{|\\\\/.test(stripped) || stripped.length <= 50) {
    return stripped;
  }

  const arrowTokens = ["\\Rightarrow", "\\rightarrow", "\\implies", "⇒", "→"];
  const parts: string[] = [];
  let buf = "";
  let depth = 0;
  let i = 0;

  while (i < stripped.length) {
    const ch = stripped[i];
    if (ch === "{") depth += 1;
    else if (ch === "}") depth = Math.max(0, depth - 1);

    if (depth === 0) {
      const hit = arrowTokens.find((tok) => stripped.startsWith(tok, i));
      if (hit) {
        if (buf.trim()) parts.push(buf.trim());
        buf = "";
        i += hit.length;
        continue;
      }
    }
    buf += ch;
    i += 1;
  }
  if (buf.trim()) parts.push(buf.trim());

  if (parts.length >= 2) {
    const body = parts
      .map((line, idx) => (idx === 0 ? line : `\\Rightarrow\\; ${line}`))
      .join(" \\\\\n");
    return `\\begin{aligned}\n${body}\n\\end{aligned}`;
  }

  return stripped;
}

function cleanProseText(text: string): string {
  return wrapUnwrappedLatexInProse(repairLatexControlChars(text));
}

function cleanOptionalString(val: string | null | undefined): string | null {
  if (!val) return null;
  const fixed = repairLatexControlChars(val);
  if (!fixed || /^(none|null|n\/a|nil|-)$/i.test(fixed)) return null;
  return fixed;
}

function cleanOptionalProse(val: string | null | undefined): string | null {
  const base = cleanOptionalString(val);
  return base ? wrapUnwrappedLatexInProse(base) : null;
}

// 👇 YAHAN PASTE KARO
function cleanHighlightFormula(val: string | null | undefined): string | null {
  const base = cleanOptionalString(val);
  if (!base) return null;
  if (!base.includes("$") && /\\[a-zA-Z]+/.test(base)) {
    const proseWords = base
      .replace(/\\[a-zA-Z]+/g, " ")
      .match(/\b[a-z]{4,}\b/g);
    if (!proseWords || proseWords.length < 3) {
      return `$${base}$`;
    }
  }
  return wrapUnwrappedLatexInProse(base);
}

function sanitizeFinalAnswer(val: string | null | undefined): string | null {

  const cleaned = cleanOptionalProse(val);
  if (!cleaned) return null;

  return cleaned
    .replace(/\$([^$]+)\$/g, (full, inner: string) => {
      if (!/(?:^|[,;]\s*)\d+\.\s+\d/.test(inner)) return full;
      const parts = inner
        .split(/(?:^|,\s*|;\s*)(?=\d+\.\s+)/)
        .map((p) => p.trim())
        .filter(Boolean);
      return parts
        .map((part) => {
          const m = /^(\d+)\.\s*(.+)$/.exec(part);
          return m ? `(${m[1]}) $${m[2].trim()}$` : `$${part}$`;
        })
        .join("  •  ");
    })
    .replace(/(^|[,;]\s*)(\d+)\.\s+(?=\d|\$)/g, "$1($2) ");
}

function isPlottableExpression(expr: string): boolean {
  const stripped = expr
    .replace(/\s*,?\s*d[xt]\s*$/i, "")
    .replace(
      /\\(?:frac|dfrac|tfrac|sqrt|left|right|cdot|times|div|pi|sin|cos|tan|sec|csc|cosec|cot|arcsin|arccos|arctan|ln|log|exp|abs|operatorname)/g,
      " "
    )
    .replace(/(?:sin|cos|tan|sec|csc|cosec|cot|ln|log)x\b/gi, " ")
    .replace(
      /(?:sin|cos|tan|sec|csc|cosec|cot|asin|acos|atan|arcsin|arccos|arctan|ln|log10|log2|log|exp|sqrt|abs|pi)/gi,
      " "
    )
    .replace(/[xte]/gi, " ");
  return !/[a-zA-Z]/.test(stripped) && !/\d\s*e\s*[+-]?\d/i.test(expr);
}

function parseCoeffToken(raw: string): number {
  const s = raw.replace(/\s+/g, "");
  if (s === "" || s === "+") return 1;
  if (s === "-") return -1;
  if (s.includes("/")) {
    const [p, q] = s.split("/").map(Number);
    if (Number.isFinite(p) && Number.isFinite(q) && q !== 0) return p / q;
  }
  return Number(s);
}

function parseLinearXY(expr: string): { a: number; b: number } | null {
  const compact = expr
    .replace(/[−–—]/g, "-")
    .replace(/\s+/g, "")
    .replace(/\*/g, "");
  if (!compact || !/[xy]/i.test(compact)) return null;

  const terms = compact.match(/[+-]?[^+-]+/g);
  if (!terms || terms.length === 0) return null;

  let a = 0;
  let b = 0;
  for (const term of terms) {
    const xm = /^([+-]?(?:\d+(?:\.\d+)?(?:\/\d+(?:\.\d+)?)?)?)x$/i.exec(term);
    if (xm) {
      const c = parseCoeffToken(xm[1]);
      if (!Number.isFinite(c)) return null;
      a += c;
      continue;
    }
    const ym = /^([+-]?(?:\d+(?:\.\d+)?(?:\/\d+(?:\.\d+)?)?)?)y$/i.exec(term);
    if (ym) {
      const c = parseCoeffToken(ym[1]);
      if (!Number.isFinite(c)) return null;
      b += c;
      continue;
    }
    return null;
  }
  if (Math.abs(a) < 1e-12 && Math.abs(b) < 1e-12) return null;
  return { a, b };
}

function extractLinearProgramFromTopic(
  topic: string
): LinearProgramSpec | null {
  const norm = topic
    .replace(/\$\$/g, " ")
    .replace(/\$/g, " ")
    .replace(/\\leq|\\le|≤/g, "<=")
    .replace(/\\geq|\\ge|≥/g, ">=")
    .replace(/[−–—]/g, "-");

  if (
    !/\b(maximize|minimize|maximise|minimise|subject\s+to|linear\s+programming|lpp)\b/i.test(
      norm
    )
  ) {
    return null;
  }

  const objMatch =
    /\b(max(?:imi[sz]e)?|min(?:imi[sz]e)?)\b[^a-zA-Z0-9]{0,6}(?:[A-Za-z]\s*=\s*)?([+-]?\s*(?:\d+(?:\.\d+)?)?\s*[xy](?:\s*[+-]\s*(?:\d+(?:\.\d+)?)?\s*[xy])?)/i.exec(
      norm
    );
  if (!objMatch) return null;

  const sense: "max" | "min" = objMatch[1].toLowerCase().startsWith("min")
    ? "min"
    : "max";
  const objParsed = parseLinearXY(objMatch[2]);
  if (!objParsed) return null;

  const afterObj = norm.slice(objMatch.index + objMatch[0].length);
  const ineqMatches = Array.from(
    afterObj.matchAll(
      /([+-]?\s*(?:\d+(?:\.\d+)?)?\s*[xy](?:\s*[+-]\s*(?:\d+(?:\.\d+)?)?\s*[xy])?)\s*(<=|>=)\s*([+-]?\d+(?:\.\d+)?)/gi
    )
  );

  let nonNegative = false;
  const constraints: LinearConstraint[] = [];

  for (const m of ineqMatches) {
    const lhs = parseLinearXY(m[1]);
    const op = m[2] as "<=" | ">=";
    const rhs = Number(m[3]);
    if (!lhs || !Number.isFinite(rhs)) continue;

    if (
      op === ">=" &&
      Math.abs(rhs) < 1e-9 &&
      ((lhs.a > 0 && Math.abs(lhs.b) < 1e-9) ||
        (lhs.b > 0 && Math.abs(lhs.a) < 1e-9))
    ) {
      nonNegative = true;
      continue;
    }

    const opSym = op === ">=" ? "≥" : "≤";
    const cleanLabel = `${m[1].trim().replace(/\s+/g, " ")} ${opSym} ${rhs}`;
    constraints.push({ a: lhs.a, b: lhs.b, op, rhs, label: cleanLabel });
  }

  if (constraints.length === 0) return null;

  return {
    sense,
    cx: objParsed.a,
    cy: objParsed.b,
    objectiveLabel: `Z = ${objMatch[2].trim().replace(/\s+/g, " ")}`,
    constraints,
    nonNegative: nonNegative || /\bx\s*>=\s*0|\by\s*>=\s*0/i.test(norm),
    xLabel: "x",
    yLabel: "y",
  };
}

function extractTwoCurvesFromTopic(topic: string): [string, string] | null {
  const cleaned = topic.replace(/\$\$/g, " ").replace(/\$/g, " ");
  const matches = Array.from(
    cleaned.matchAll(
      /\by\s*=\s*([0-9a-zA-Z\\^_{}()+\-*/.\s]+?)(?=(?:\s+(?:and|aur|to|from|between|with|in|where|for|on)\b|[,;.?]|\s*$))/gi
    )
  );

  const uniqueExprs: string[] = [];
  const seenNorm = new Set<string>();

  for (const m of matches) {
    const raw = m[1].trim().replace(/[.,;]+$/, "").trim();
    if (!raw || !isPlottableExpression(raw)) continue;
    const norm = normalizeMathExpression(raw);
    if (!norm || seenNorm.has(norm)) continue;
    seenNorm.add(norm);
    uniqueExprs.push(raw);
    if (uniqueExprs.length === 2) break;
  }

  return uniqueExprs.length === 2 ? [uniqueExprs[0], uniqueExprs[1]] : null;
}

function snapCleanNumber(v: number): number {
  const nearHalf = Math.round(v * 2) / 2;
  if (Math.abs(v - nearHalf) < 1e-3) return nearHalf;
  return Math.round(v * 1000) / 1000;
}

function findCurveIntersections(
  expr1: string,
  expr2: string
): Array<{ x: number; y: number }> {
  let f1: (x: number) => number;
  let f2: (x: number) => number;
  try {
    f1 = compileMathExpression(expr1);
    f2 = compileMathExpression(expr2);
  } catch {
    return [];
  }

  const diff = (x: number) => f1(x) - f2(x);
  const roots: number[] = [];
  const step = 0.05;

  let prevX = -8;
  let prevD = diff(prevX);

  for (let x = -8 + step; x <= 8 + 1e-6; x += step) {
    const curD = diff(x);
    if (Number.isFinite(curD) && Math.abs(curD) < 1e-4) {
      roots.push(x);
    } else if (
      Number.isFinite(prevD) &&
      Number.isFinite(curD) &&
      prevD * curD < 0
    ) {
      let lo = prevX;
      let hi = x;
      let dLo = prevD;
      for (let iter = 0; iter < 24; iter++) {
        const mid = (lo + hi) / 2;
        const dMid = diff(mid);
        if (!Number.isFinite(dMid)) break;
        if (Math.abs(dMid) < 1e-7) {
          lo = mid;
          hi = mid;
          break;
        }
        if (dLo * dMid <= 0) hi = mid;
        else {
          lo = mid;
          dLo = dMid;
        }
      }
      roots.push((lo + hi) / 2);
    }
    prevX = x;
    prevD = curD;
  }

  const deduped: Array<{ x: number; y: number }> = [];
  for (const r of roots.sort((a, b) => a - b)) {
    const snappedX = snapCleanNumber(r);
    if (deduped.some((p) => Math.abs(p.x - snappedX) < 1e-2)) continue;
    const yVal = f1(snappedX);
    if (!Number.isFinite(yVal)) continue;
    deduped.push({ x: snappedX, y: snapCleanNumber(yVal) });
  }
  return deduped;
}

function getValidatedVisualSpec(
  spec: LessonPlan["visualSpec"],
  topic: string
): LessonPlan["visualSpec"] {
  const parsedLpp = extractLinearProgramFromTopic(topic);
  if (parsedLpp) {
    return {
      type: "linear_program",
      title: "Feasible Region & Corner Points",
      caption: null,
      linearProgram: parsedLpp,
    };
  }

  if (!spec || spec.type === "process_flow") return null;

  if (
    spec.type === "linear_program" &&
    spec.linearProgram &&
    spec.linearProgram.constraints.length > 0
  ) {
    return spec;
  }

  if (spec.type === "galvanic_cell" && spec.galvanicCell) return spec;

  if (
    spec.type === "function_plot" &&
    spec.functionPlot &&
    isPlottableExpression(spec.functionPlot.expression) &&
    Number.isFinite(spec.functionPlot.xMin) &&
    Number.isFinite(spec.functionPlot.xMax) &&
    spec.functionPlot.xMax > spec.functionPlot.xMin
  ) {
    let secondExpression =
      spec.functionPlot.secondExpression &&
      isPlottableExpression(spec.functionPlot.secondExpression)
        ? spec.functionPlot.secondExpression.trim()
        : null;
    let secondLabel = cleanOptionalString(spec.functionPlot.secondLabel);

    if (!secondExpression && /\b(between|enclosed|bounded)\b/i.test(topic)) {
      const pair = extractTwoCurvesFromTopic(topic);
      if (pair) {
        const primaryNorm = normalizeMathExpression(
          spec.functionPlot.expression
        );
        const norm0 = normalizeMathExpression(pair[0]);
        const norm1 = normalizeMathExpression(pair[1]);
        if (primaryNorm === norm0) {
          secondExpression = pair[1];
          secondLabel = `y = ${pair[1]}`;
        } else if (primaryNorm === norm1) {
          secondExpression = pair[0];
          secondLabel = `y = ${pair[0]}`;
        }
      }
    }

    return {
      ...spec,
      functionPlot: {
        ...spec.functionPlot,
        secondExpression,
        secondLabel,
        xPiTicks: shouldUsePiTicks({
          ...spec.functionPlot,
          secondExpression,
        }),
      },
    };
  }

  if (
    spec.type === "electric_field" &&
    spec.electricField &&
    spec.electricField.charges.length > 0
  ) {
    return spec;
  }

  return null;
}

function normalizeTimeUnit(
  raw: string | undefined
): "s" | "min" | "hr" | "d" | "yr" {
  const u = (raw ?? "min").toLowerCase();
  if (u.startsWith("s")) return "s";
  if (u.startsWith("h")) return "hr";
  if (u.startsWith("d")) return "d";
  if (u.startsWith("y")) return "yr";
  return "min";
}

function convertTimeToUnit(
  value: number,
  from: "s" | "min" | "hr" | "d" | "yr",
  to: "s" | "min" | "hr" | "d" | "yr"
): number {
  const secFactor = { s: 1, min: 60, hr: 3600, d: 86400, yr: 31536000 };
  return (value * secFactor[from]) / secFactor[to];
}

function inferVisualFallback(topic: string): LessonPlan["visualSpec"] {
  const t = topic;

  const parsedLpp = extractLinearProgramFromTopic(t);
  if (parsedLpp) {
    return {
      type: "linear_program",
      title: "Feasible Region & Corner Points",
      caption: null,
      linearProgram: parsedLpp,
    };
  }

  if (/\b(area|enclosed|bounded|between)\b/i.test(t)) {
    const pair = extractTwoCurvesFromTopic(t);
    if (pair) {
      const intersections = findCurveIntersections(pair[0], pair[1]);
      if (intersections.length >= 2) {
        const p1 = intersections[0];
        const p2 = intersections[intersections.length - 1];
        const candidatePlot = {
          expression: pair[0],
          label: `y = ${pair[0]}`,
          secondExpression: pair[1],
          secondLabel: `y = ${pair[1]}`,
          xMin: p1.x,
          xMax: p2.x,
          shadeFrom: p1.x,
          shadeTo: p2.x,
          yLabel: "y",
          xLabel: "x",
          xPiTicks: false,
          keyPoints: intersections.slice(0, 4).map((pt) => ({
            x: pt.x,
            y: pt.y,
            label:
              pt.x === 0 && pt.y === 0
                ? "Origin (0, 0)"
                : `(${formatNumericTick(pt.x)}, ${formatNumericTick(pt.y)})`,
          })),
        };
        candidatePlot.xPiTicks = shouldUsePiTicks(candidatePlot);

        return {
          type: "function_plot",
          title: `Area Between y = ${pair[0]} and y = ${pair[1]}`,
          caption: null,
          functionPlot: candidatePlot,
        };
      }
    }
  }

  const cellMatch =
    /([A-Z][a-z]?)\s*\(\s*s\s*\)\s*\|\s*([A-Z][a-z]?\^\{?\d*[+-]?\}?)\s*\(\s*([0-9.]+)\s*M\s*\)\s*\|\|\s*([A-Z][a-z]?\^\{?\d*[+-]?\}?)\s*\(\s*([0-9.]+)\s*M\s*\)\s*\|\s*([A-Z][a-z]?)\s*\(\s*s\s*\)/.exec(
      t
    );
  if (cellMatch) {
    const [, aMetal, aIon, aConcStr, cIon, cConcStr, cMetal] = cellMatch;
    const aConc = Number(aConcStr);
    const cConc = Number(cConcStr);
    if (aConc > 0 && cConc > 0) {
      const parseCharge = (ion: string) => {
        const m = /(\d*)\+/.exec(ion);
        return Math.min(6, Math.max(1, m && m[1] ? Number(m[1]) : 1));
      };
      const e0Re = (metal: string) => {
        const r = new RegExp(
          `${metal}[^=]{0,18}=\\s*([+-]?\\d+(?:\\.\\d+)?)`,
          "i"
        );
        const m = r.exec(t);
        const v = m ? Number(m[1]) : NaN;
        return Number.isFinite(v) ? v : null;
      };
      const rtfMatch = /2\.303\s*RT\s*\/?\s*F\s*=\s*([0-9.]+)/i.exec(t);
      const rtfVal = rtfMatch ? Number(rtfMatch[1]) : 0.0591;

      return {
        type: "galvanic_cell",
        title: `${aMetal} / ${cMetal} Galvanic Cell`,
        caption: null,
        galvanicCell: {
          anodeMetal: aMetal,
          anodeIon: aIon,
          anodeConc: aConc,
          anodeE0: e0Re(aMetal) ?? -0.76,
          anodeElectrons: parseCharge(aIon),
          cathodeMetal: cMetal,
          cathodeIon: cIon,
          cathodeConc: cConc,
          cathodeE0: e0Re(cMetal) ?? 0.34,
          cathodeElectrons: parseCharge(cIon),
          rtByF: rtfVal > 0 ? rtfVal : 0.0591,
          temperatureK: 298,
          saltBridge: "KCl",
        },
      };
    }
  }

  const intMatch =
    /\\int_\{([^}]+)\}\^\{([^}]+)\}\s*(.+?)\s*(?:\\,)?\s*d[xt]/.exec(t);
  if (intMatch && isPlottableExpression(intMatch[3])) {
    const parseLim = (raw: string) => {
      const s = raw.replace(/\\pi/g, "pi").replace(/\s+/g, "");
      if (s === "pi") return Math.PI;
      const div = /^(pi|\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)$/.exec(s);
      if (div) {
        return (div[1] === "pi" ? Math.PI : Number(div[1])) / Number(div[2]);
      }
      return Number(s);
    };
    const a = parseLim(intMatch[1]);
    const b = parseLim(intMatch[2]);
    if (Number.isFinite(a) && Number.isFinite(b) && b > a) {
      const candidatePlot = {
        expression: intMatch[3],
        label: "f(x)",
        secondExpression: null,
        secondLabel: null,
        xMin: a,
        xMax: b,
        shadeFrom: a,
        shadeTo: b,
        yLabel: "y",
        xLabel: "x",
        xPiTicks: false,
        keyPoints: [],
      };
      candidatePlot.xPiTicks = shouldUsePiTicks(candidatePlot);

      return {
        type: "function_plot",
        title: "Curve & Shaded Integral Area",
        caption: null,
        functionPlot: candidatePlot,
      };
    }
  }

  const qMatches = Array.from(
    t.matchAll(
      /([+-]?\d+(?:\.\d+)?)\s*(?:\\,)?\s*(?:\\mu|μ|u)\s*(?:\\text\{C\}|C)/gi
    )
  );
  const distMatch =
    /(\d+(?:\.\d+)?)\s*(?:\\,)?\s*(?:\\text\{m\}|m)\s*apart/i.exec(t);
  if (qMatches.length === 2 && distMatch) {
    return {
      type: "electric_field",
      title: "Electric Field Lines & Null Point",
      caption: null,
      electricField: {
        charges: [
          { qMicroC: Number(qMatches[0][1]), x: 0 },
          { qMicroC: Number(qMatches[1][1]), x: Number(distMatch[1]) },
        ],
        nullPointX: null,
        unitLabel: "m",
      },
    };
  }

  if (/first[-\s]?order/i.test(t)) {
    let k: number | null = null;
    let unit: "s" | "min" | "hr" | "d" | "yr" = "s";

    const kMatch =
      /(?:rate\s*constant(?:\s*\(?k\)?)?\s*(?:of|is|=|:)?|\bk\s*=)\s*(\d+(?:\.\d+)?)\s*(?:(?:x|×|\*|\\times)\s*10\s*\^?\s*\{?\s*([+-]?\d+)\s*\}?|e([+-]?\d+))?\s*(?:\\text\{)?(s(?:ec)?|min(?:ute)?|h(?:ou)?r|day|year)?/i.exec(
        t
      );
    if (kMatch) {
      const mantissa = Number(kMatch[1]);
      const expStr = kMatch[2] ?? kMatch[3];
      const exp = expStr ? Number(expStr) : 0;
      const computedK = mantissa * Math.pow(10, exp);
      if (Number.isFinite(computedK) && computedK > 0) {
        k = computedK;
        unit = normalizeTimeUnit(kMatch[4]);
      }
    }

    if (k === null) {
      const pctTime =
        /(\d+(?:\.\d+)?)\s*%\s*(?:completed|complete|done|decomposed|consumed|reacted)?[^.\n]{0,30}?\bin\s+(\d+(?:\.\d+)?)\s*(min(?:ute)?s?|s(?:ec(?:ond)?s?)?|h(?:ou)?rs?|days?|years?)/i.exec(
          t
        );
      if (pctTime) {
        const pct = Number(pctTime[1]);
        const time = Number(pctTime[2]);
        if (pct > 0 && pct < 100 && time > 0) {
          k = Math.log(100 / (100 - pct)) / time;
          unit = normalizeTimeUnit(pctTime[3]);
        }
      }
    }

    if (k !== null && k > 0) {
      const tHalf = Math.LN2 / k;
      const pctList = Array.from(
        new Set(
          Array.from(t.matchAll(/(\d+(?:\.\d+)?)\s*%/g))
            .map((m) => Number(m[1]))
            .filter((v) => v > 0 && v < 100)
        )
      ).slice(0, 3);

      const keyPoints: { x: number; y: number; label: string }[] = [
        { x: tHalf, y: 50, label: `t½=${Math.round(tHalf * 10) / 10} ${unit}` },
      ];
      let maxT = tHalf * 2.4;

      const afterMatch =
        /(?:after|at)\s+(\d+(?:\.\d+)?)\s*(min(?:ute)?s?|s(?:ec(?:ond)?s?)?|h(?:ou)?rs?|days?|years?)/i.exec(
          t
        );
      if (afterMatch) {
        const rawVal = Number(afterMatch[1]);
        const rawU = normalizeTimeUnit(afterMatch[2]);
        const tConv = convertTimeToUnit(rawVal, rawU, unit);
        if (tConv > 0) {
          const remPct = 100 * Math.exp(-k * tConv);
          maxT = Math.max(maxT, tConv);
          keyPoints.push({
            x: tConv,
            y: remPct,
            label: `${rawVal} ${rawU} → ${Math.round(remPct)}% left`,
          });
        }
      }

      for (const p of pctList) {
        const tp = Math.log(100 / (100 - p)) / k;
        maxT = Math.max(maxT, tp);
        if (Math.abs(tp - tHalf) > maxT * 0.05) {
          keyPoints.push({
            x: tp,
            y: 100 - p,
            label: `${p}% (${Math.round(tp * 10) / 10} ${unit})`,
          });
        }
      }

      const rawMax = maxT * 1.15;
      const stepRound = rawMax > 200 ? 100 : rawMax > 20 ? 10 : 1;
      const xMax = Math.ceil(rawMax / stepRound) * stepRound;
      const kFixed = k.toFixed(k < 0.001 ? 8 : 6);

      return {
        type: "function_plot",
        title: "First-Order Decay Curve: [R]% vs Time",
        caption: null,
        functionPlot: {
          expression: `100*exp(-${kFixed}*x)`,
          label: "[R](t) %",
          secondExpression: null,
          secondLabel: null,
          xMin: 0,
          xMax,
          shadeFrom: null,
          shadeTo: null,
          yLabel: "[R]%",
          xLabel: unit,
          xPiTicks: false,
          keyPoints: keyPoints.slice(0, 5),
        },
      };
    }
  }

  return null;
}

function sanitizeLesson(
  lesson: LessonPlan,
  req: TeachRequest,
  isProblem: boolean,
  explicitDiagram: boolean
): LessonPlan {
  const resolvedMode = isProblem ? "problem" : lesson.mode;
  const sanitizedSteps = lesson.steps.map((step, idx) => {
    const cleanHeading = cleanProseText(step.boardHeading);
    const rescued = rescueMathBlocksFromStep(
      step.explanation,
      step.mathLatex,
      cleanHeading
    );

    return {
      ...step,
      stepNumber: idx + 1,
      title: cleanProseText(step.title),
      boardHeading: cleanHeading,
      explanation: rescued.explanation,
      mathLatex: rescued.mathLatex,
      whyThisStep: cleanOptionalProse(step.whyThisStep),
      takeaway: cleanOptionalProse(step.takeaway),
      priorityTag: step.priorityTag ?? null,
      ncertKeywords: (step.ncertKeywords ?? []).map(cleanProseText),
      microBreakdown: (step.microBreakdown ?? []).map(cleanProseText),
      boardLines: (step.boardLines ?? []).map(cleanProseText),
      highlightFormula: cleanHighlightFormula(step.highlightFormula),
      realLifeExample: cleanOptionalProse(step.realLifeExample),
      diagramFocus: cleanOptionalString(step.diagramFocus),
      noteHeading: cleanProseText(step.noteHeading),
      noteBullets: step.noteBullets.map(cleanProseText),
      speech: repairLatexControlChars(step.speech),
      voiceScript:
        req.language === "hinglish"
          ? repairLatexControlChars(step.voiceScript?.trim() || step.speech)
          : repairLatexControlChars(step.speech),
    };
  });

  const rawNeedsDiagram =
    resolvedMode === "problem" ? false : explicitDiagram || lesson.needsDiagram;
  const needsDiagram =
    rawNeedsDiagram &&
    !isAbstractTheoryTopic(req.topic, lesson.diagramTitle || lesson.title);

  const resolvedVisual =
    getValidatedVisualSpec(lesson.visualSpec, req.topic) ??
    inferVisualFallback(req.topic);

  return {
    ...lesson,
    mode: resolvedMode,
    classLevel: req.classLevel,
    title: cleanProseText(lesson.title),
    summary: cleanProseText(lesson.summary),
    problemStatement: cleanOptionalProse(lesson.problemStatement),
    conceptIntuition: cleanOptionalProse(lesson.conceptIntuition),
    givenData: (lesson.givenData ?? []).map((g) => {
      const wrapBare = (raw: string) => {
        const cleaned = cleanProseText(raw);
        return cleaned && !cleaned.includes("$") && /[_^]/.test(cleaned)
          ? `$${cleaned}$`
          : cleaned;
      };
      return {
        symbol: wrapBare(g.symbol),
        value: wrapBare(g.value),
        meaning: cleanProseText(g.meaning),
      };
    }),
    finalAnswer: sanitizeFinalAnswer(lesson.finalAnswer),
    verificationNote: cleanOptionalProse(lesson.verificationNote),
    needsDiagram,
    diagramTitle:
      cleanOptionalString(lesson.diagramTitle) ??
      repairLatexControlChars(lesson.title),
    diagramSearchQuery: cleanOptionalString(lesson.diagramSearchQuery),
    diagramPrompt: cleanOptionalString(lesson.diagramPrompt),
    diagramLabels: (lesson.diagramLabels ?? []).map((l) => ({
      name: cleanProseText(l.name),
      role: cleanProseText(l.role),
    })),
    diagramBlueprint: null,
    visualSpec: resolvedVisual,
    syllabusCheck: lesson.syllabusCheck
      ? {
          ...lesson.syllabusCheck,
          message: cleanOptionalProse(lesson.syllabusCheck.message),
          recommendedTopics: (lesson.syllabusCheck.recommendedTopics ?? []).map(
            cleanProseText
          ),
        }
      : undefined,
    steps: sanitizedSteps,
    workedExample: lesson.workedExample
      ? {
          title: cleanProseText(lesson.workedExample.title),
          problem: cleanProseText(lesson.workedExample.problem),
          steps: lesson.workedExample.steps.map((s) =>
            cleanProseText(s).replace(/^step\s*\d+\s*[:.\-\u2013]\s*/i, "")
          ),
          finalAnswer:
            sanitizeFinalAnswer(lesson.workedExample.finalAnswer) ??
            cleanProseText(lesson.workedExample.finalAnswer),
        }
      : null,
    examNotes: {
      ...lesson.examNotes,
      coreDefinition: cleanProseText(lesson.examNotes.coreDefinition),
      flowSummary: (lesson.examNotes.flowSummary ?? []).map(cleanProseText),
      examAnswer: cleanOptionalProse(lesson.examNotes.examAnswer),
      keyFormulas: (lesson.examNotes.keyFormulas ?? []).map(cleanProseText),
      comparisonRows: (lesson.examNotes.comparisonRows ?? []).map((row) =>
        row.map(cleanProseText)
      ),
      commonMistakes: (lesson.examNotes.commonMistakes ?? []).map(
        cleanProseText
      ),
      memoryTrick: cleanOptionalProse(lesson.examNotes.memoryTrick),
      boardExamTip: cleanOptionalProse(lesson.examNotes.boardExamTip),
    },
    keyTerms: lesson.keyTerms.map((kt) => ({
      term: cleanProseText(kt.term),
      definition: cleanProseText(kt.definition),
    })),
    quickChecks: lesson.quickChecks.map((q) => ({
      ...q,
      question: cleanProseText(q.question),
      options: q.options.map(cleanProseText),
      explanation: cleanProseText(q.explanation),
      answerIndex: Math.min(Math.max(0, q.answerIndex), q.options.length - 1),
    })),
  };
}

export async function generateLessonWithGemini(
  req: TeachRequest
): Promise<{ lesson: LessonPlan; model: string }> {
  const ai = createAiClient();
  const explicitDiagram = detectExplicitDiagramRequest(req.topic);
  const isProblem = detectProblemInput(req.topic);
  const models = getTextModelChain();
  const systemInstruction = buildLessonSystemInstruction(
    req,
    isProblem,
    explicitDiagram
  );

  let lastError: GeminiServiceError | null = null;

  for (let i = 0; i < models.length; i++) {
    const model = models[i];
    const timeoutMs = i === 0 ? 45_000 : 35_000;
    const started = Date.now();

    try {
      const promptText = isProblem
        ? `Solve concisely & accurately in ${req.language}. Keep 'explanation' to 1-2 short plain sentences (put ALL \\begin{aligned} math ONLY inside 'mathLatex'). Include priorityTag on every step and verificationNote:\n\n${req.topic}`
        : `Teach "${req.topic}" for Class ${req.classLevel} (${req.subject}) strictly in ${req.language} in 3-4 crisp steps with **bold NCERT keywords** and examNotes. ${
            explicitDiagram
              ? "Set needsDiagram=true with a 2-4 word English diagramSearchQuery and diagramLabels."
              : "Set needsDiagram=true ONLY for concrete physical/anatomical structures."
          }`;

      const response = await withTimeout(
        ai.models.generateContent({
          model,
          contents: promptText,
          config: {
            systemInstruction,
            responseMimeType: "application/json",
            temperature: isProblem ? 0.15 : 0.3,
          },
        }),
        timeoutMs,
        model
      );

      const rawText = typeof response.text === "string" ? response.text : "";
      if (!rawText) {
        lastError = new GeminiServiceError(
          "INVALID_AI_OUTPUT",
          502,
          "AI ne empty response bheja. Dubara try karo."
        );
        continue;
      }

      let parsedJson: unknown;
      try {
        parsedJson = safeParseAiJson(rawText);
      } catch (parseErr) {
        const msg =
          parseErr instanceof Error ? parseErr.message : String(parseErr);
        console.warn(
          `[teach] ${model} bad JSON (${Date.now() - started}ms): ${msg.slice(0, 120)}`
        );
        lastError = new GeminiServiceError(
          "INVALID_AI_OUTPUT",
          502,
          "AI response adhoora aaya. Dubara try karo."
        );
        continue;
      }

      const validated = LessonPlanSchema.safeParse(parsedJson);
      if (!validated.success) {
        const issue = validated.error.issues[0];
        const hint = issue
          ? `${issue.path.join(".")}: ${issue.message}`
          : "schema mismatch";
        console.warn(`[teach] ${model} schema issue: ${hint}`);
        lastError = new GeminiServiceError(
          "INVALID_AI_OUTPUT",
          502,
          `Incomplete lesson structure (${hint}).`
        );
        continue;
      }

      console.log(
        `[teach] ${model} (${isProblem ? "problem" : "concept"}) OK in ${Date.now() - started}ms`
      );
      return {
        lesson: sanitizeLesson(
          validated.data,
          req,
          isProblem,
          explicitDiagram
        ),
        model,
      };
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : String(err);
      console.warn(
        `[teach] ${model} FAIL (${Date.now() - started}ms): ${rawMsg.slice(0, 220)}`
      );

      if (/api[_\s-]?key|401|403|permission|unauth/i.test(rawMsg)) {
        throw new GeminiServiceError(
          "AUTH_ERROR",
          401,
          "GEMINI_API_KEY invalid ya unauthorized hai."
        );
      }
      if (
        /503|unavailable|high demand|overloaded|429|quota|rate limit|resource_exhausted|TIMEOUT:/i.test(
          rawMsg
        )
      ) {
        markModelUnhealthy(model);
        lastError = new GeminiServiceError(
          /429|quota|rate limit/i.test(rawMsg)
            ? "RATE_LIMITED"
            : "UPSTREAM_ERROR",
          /429|quota|rate limit/i.test(rawMsg) ? 429 : 503,
          formatReadableError(rawMsg)
        );
        continue;
      }
      if (/404|not found/i.test(rawMsg)) {
        markModelUnhealthy(model, NOT_FOUND_COOLDOWN_MS);
      }
      lastError = new GeminiServiceError(
        "UPSTREAM_ERROR",
        502,
        formatReadableError(rawMsg)
      );
    }
  }

  throw (
    lastError ??
    new GeminiServiceError(
      "UPSTREAM_ERROR",
      502,
      "Sabhi models abhi busy hain. Ek baar dubara try karo."
    )
  );
}

function wrapPcmAsWav(pcm: Buffer, sampleRate = 24000): Buffer {
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const header = Buffer.alloc(44);

  header.write("RIFF", 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write("data", 36);
  header.writeUInt32LE(pcm.length, 40);

  return Buffer.concat([header, pcm]);
}

function toPlayableWavBuffer(base64Data: string, mimeType: string): Buffer {
  const raw = Buffer.from(base64Data, "base64");
  if (
    raw.length > 12 &&
    raw.subarray(0, 4).toString("ascii") === "RIFF" &&
    raw.subarray(8, 12).toString("ascii") === "WAVE"
  ) {
    return raw;
  }
  const rateMatch = /rate=(\d+)/i.exec(mimeType);
  const sampleRate = rateMatch ? Number(rateMatch[1]) : 24000;
  return wrapPcmAsWav(raw, Number.isFinite(sampleRate) ? sampleRate : 24000);
}

export async function generateSpeechWithGemini(input: {
  text: string;
  teacherId: "aarav" | "ananya";
  language: "hinglish" | "english" | "hindi";
}): Promise<{ model: string; wavBuffer: Buffer }> {
  const ai = createAiClient();
  const models = getTtsModelChain();
  const voiceName = input.teacherId === "aarav" ? "Orus" : "Kore";

  let lastMsg = "Could not generate TTS audio.";

  for (const model of models) {
    const started = Date.now();
    try {
      const response = await withTimeout(
        ai.models.generateContent({
          model,
          contents: [{ role: "user", parts: [{ text: input.text }] }],
          config: {
            responseModalities: ["AUDIO"],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName },
              },
            },
          },
        }),
        8_000,
        `tts-${model}`
      );

      const parts = response.candidates?.[0]?.content?.parts ?? [];
      const audioPart = parts.find(
        (p) =>
          p.inlineData?.data &&
          (!p.inlineData.mimeType || p.inlineData.mimeType.startsWith("audio/"))
      );

      if (audioPart?.inlineData?.data) {
        const mimeType = audioPart.inlineData.mimeType || "audio/wav";
        const wavBuffer = toPlayableWavBuffer(
          audioPart.inlineData.data,
          mimeType
        );
        console.log(
          `[tts] ${model} (${voiceName}) OK in ${Date.now() - started}ms`
        );
        return { model, wavBuffer };
      }

      lastMsg = `${model} returned no audio data.`;
      markModelUnhealthy(`tts:${model}`, DEFAULT_COOLDOWN_MS);
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : String(err);
      lastMsg = formatReadableError(rawMsg);
      console.warn(
        `[tts] ${model} FAIL (${Date.now() - started}ms): ${lastMsg}`
      );
      const isNotFound = /404|not found|unsupported/i.test(rawMsg);
      markModelUnhealthy(
        `tts:${model}`,
        isNotFound ? NOT_FOUND_COOLDOWN_MS : DEFAULT_COOLDOWN_MS
      );
      if (/429|quota|rate limit|resource_exhausted/i.test(rawMsg)) {
        break;
      }
    }
  }

  throw new GeminiServiceError("UPSTREAM_ERROR", 502, lastMsg);
}

export async function answerStepDoubtWithGemini(
  req: DoubtRequest
): Promise<{ answer: string; quickTip: string | null; model: string }> {
  const ai = createAiClient();
  const models = getTextModelChain();

  const teacherName = req.teacherId === "aarav" ? "Aarav Sir" : "Ananya Ma'am";
  const langInstruction =
    req.language === "hindi"
      ? "Write strictly in clear, warm Devanagari Hindi (exact NCERT scientific terms stay accurate)."
      : req.language === "english"
        ? "Write strictly in clear, warm Indian English."
        : "Write in natural conversational Hinglish (Roman Hindi grammar + exact English NCERT terms).";

  const systemInstruction = [
    `You are ${teacherName}, answering a student's live in-class doubt for Class ${req.classLevel} (${req.subject}).`,
    langInstruction,
    req.kind === "keyword"
      ? "TASK: Explain the NCERT keyword in 2 crisp, beginner-friendly sentences in context of this lesson, plus a 1-sentence memory/exam tip in 'quickTip'."
      : "TASK: Answer the student's specific doubt about the current step in 3 to 4 crisp, direct sentences with zero fluff, plus a 1-sentence analogy or exam warning in 'quickTip'.",
    "LATEX RULE: Wrap any math/chemical formula in $...$ and DOUBLE-ESCAPE LaTeX backslashes in JSON strings.",
    'Return ONLY valid JSON: { "answer": string, "quickTip": string | null }',
  ].join("\n");

  const userPrompt = [
    `Lesson: ${req.lessonTitle}`,
    req.stepHeading ? `Current Step: ${req.stepHeading}` : "",
    req.stepExplanation ? `Step Context: ${req.stepExplanation}` : "",
    req.kind === "keyword"
      ? `Explain this NCERT term simply: "${req.question}"`
      : `Student's Doubt: "${req.question}"`,
  ]
    .filter(Boolean)
    .join("\n");

  let lastError: GeminiServiceError | null = null;

  for (const model of models) {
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
        18_000,
        `${model}-doubt`
      );

      const rawText = typeof response.text === "string" ? response.text : "";
      if (!rawText) continue;

      const parsed = safeParseAiJson(rawText) as {
        answer?: string;
        quickTip?: string | null;
      };
      const cleanAnswer = cleanOptionalProse(parsed.answer);
      if (!cleanAnswer) continue;

      console.log(
        `[doubt] ${model} (${req.kind}) OK in ${Date.now() - started}ms`
      );
      return {
        answer: cleanAnswer,
        quickTip: cleanOptionalProse(parsed.quickTip),
        model,
      };
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : String(err);
      console.warn(`[doubt] ${model} FAIL: ${rawMsg.slice(0, 180)}`);
      if (/api[_\s-]?key|401|403|permission|unauth/i.test(rawMsg)) {
        throw new GeminiServiceError(
          "AUTH_ERROR",
          401,
          "GEMINI_API_KEY invalid ya unauthorized hai."
        );
      }
      if (/503|429|quota|rate limit|TIMEOUT:/i.test(rawMsg)) {
        markModelUnhealthy(model);
      }
      lastError = new GeminiServiceError(
        /429|quota|rate limit/i.test(rawMsg) ? "RATE_LIMITED" : "UPSTREAM_ERROR",
        /429|quota|rate limit/i.test(rawMsg) ? 429 : 502,
        formatReadableError(rawMsg)
      );
    }
  }

  throw (
    lastError ??
    new GeminiServiceError(
      "UPSTREAM_ERROR",
      502,
      "Doubt answer load nahi ho paaya. Ek baar dubara try karo."
    )
  );
}