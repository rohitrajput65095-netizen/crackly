"use client";

import { useEffect, useMemo, useState } from "react";
import { RotateCcw } from "lucide-react";
import { MathText } from "@/components/math/MathText";
import type { VerificationStatus, VisualGate } from "@/lib/lessonContract";
import { analyzeProblem } from "@/lib/problemGuard";
import { cn } from "@/lib/utils";
import { validateRequestedVisual } from "@/lib/visualGate";
import type { LessonPlan } from "@/types/lesson";

export interface InteractiveLabStageProps {
  plan: LessonPlan;
  stepNumber: number;
  stepHeading: string;
  topicQuery: string;
  diagramFocus?: string | null;
  verificationStatus?: VerificationStatus;
  visualGate?: VisualGate | null;
  className?: string;
}

export type LabKind =
  | "charged_spheres"
  | "photoelectric"
  | "projectile"
  | "circuit"
  | "calculus"
  | "ellipse_opt"
  | "parabola_rect"
  | "kinetics"
  | "blood_flow"
  | "cardiac_rhythm"
  | "none";

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function toPct(val: number, min: number, max: number): number {
  if (max <= min) return 50;
  return clamp(((val - min) / (max - min)) * 100, 0, 100);
}

function fromPct(pct: number, min: number, max: number): number {
  return min + (clamp(pct, 0, 100) / 100) * (max - min);
}

function fmtNum(val: number, digits = 2): string {
  if (!Number.isFinite(val)) return "0";
  const r = Number(val.toFixed(digits));
  return Object.is(r, -0) ? "0" : String(r);
}

function getSafeClassLevel(plan: LessonPlan): number {
  const raw = (plan as { classLevel?: unknown }).classLevel;
  if (typeof raw === "number" && Number.isFinite(raw)) {
    return clamp(Math.round(raw), 1, 12);
  }
  return 11;
}

export function parseParabolaParams(text: string): { a: number; b: number } {
  const m =
    /y\s*=\s*(\d+(?:\.\d+)?)\s*[-−]\s*(\d+(?:\.\d+)?)?\s*x(?:\^\{?2\}?|²)/i.exec(
      text
    );
  const a = m ? Math.max(1, Number(m[1])) : 12;
  const b = m && m[2] ? Math.max(0.1, Number(m[2])) : 1;
  return {
    a: Number.isFinite(a) ? a : 12,
    b: Number.isFinite(b) ? b : 1,
  };
}

export interface ParsedCircuitSpec {
  supported: boolean;
  topology: "single" | "parallel" | "series";
  v: number;
  r1: number;
  r2: number | null;
  synced: boolean;
}

export function parseCircuitSpec(text: string): ParsedCircuitSpec {
  // Capacitor circuits or mixed/multi-branch (>2 resistors) delegate to /api/diagram SVG
  if (/\b(capacitor|capacitance|farad|µf|uf|μf|mf|pf)\b/i.test(text)) {
    return {
      supported: false,
      topology: "single",
      v: 12,
      r1: 6,
      r2: null,
      synced: false,
    };
  }

  const hasParallel = /\bparallel\b/i.test(text);
  const hasSeries = /\bseries\b/i.test(text);
  if (hasParallel && hasSeries) {
    return {
      supported: false,
      topology: "parallel",
      v: 12,
      r1: 6,
      r2: 3,
      synced: false,
    };
  }

  const resistors: number[] = [];
  for (const m of text.matchAll(
    /(\d+(?:\.\d+)?)\s*(kΩ|kohm|k\s*ohm|ohms?|Ω)\b/gi
  )) {
    const rawVal = Number(m[1]);
    if (!Number.isFinite(rawVal) || rawVal <= 0) continue;
    const isKilo = m[2].toLowerCase().includes("k");
    const ohms = isKilo ? rawVal * 1000 : rawVal;
    // Keep interactive slider scale meaningful (<= 200 Ω); larger kΩ circuits use diagram SVG
    if (ohms > 200) {
      return {
        supported: false,
        topology: hasParallel ? "parallel" : hasSeries ? "series" : "single",
        v: 12,
        r1: 6,
        r2: null,
        synced: false,
      };
    }
    resistors.push(ohms);
  }

  if (resistors.length > 2) {
    return {
      supported: false,
      topology: hasParallel ? "parallel" : hasSeries ? "series" : "single",
      v: 12,
      r1: resistors[0],
      r2: resistors[1],
      synced: false,
    };
  }

  const vMatch = /(\d+(?:\.\d+)?)\s*(?:V|volts?)\b/i.exec(text);
  const parsedV = vMatch ? Number(vMatch[1]) : null;
  const v =
    parsedV !== null && Number.isFinite(parsedV) && parsedV > 0
      ? clamp(parsedV, 1, 60)
      : 12;

  if (hasParallel) {
    if (resistors.length < 2) {
      return {
        supported: false,
        topology: "parallel",
        v,
        r1: resistors[0] ?? 6,
        r2: null,
        synced: false,
      };
    }
    return {
      supported: true,
      topology: "parallel",
      v,
      r1: clamp(resistors[0], 1, 50),
      r2: clamp(resistors[1], 1, 50),
      synced: true,
    };
  }

  if (hasSeries) {
    if (resistors.length < 2) {
      return {
        supported: false,
        topology: "series",
        v,
        r1: resistors[0] ?? 6,
        r2: null,
        synced: false,
      };
    }
    return {
      supported: true,
      topology: "series",
      v,
      r1: clamp(resistors[0], 1, 50),
      r2: clamp(resistors[1], 1, 50),
      synced: true,
    };
  }

  const hasAny = resistors.length === 1 || parsedV !== null;
  return {
    supported: true,
    topology: "single",
    v,
    r1: clamp(resistors[0] ?? 6, 1, 50),
    r2: null,
    synced: hasAny,
  };
}

// =========================================================================
// D03: SAFE DETERMINISTIC MATH EXPRESSION EVALUATOR & INTEGRAL PARSER
// =========================================================================
const SUB_DIGIT_MAP: Record<string, string> = {
  "₀": "0",
  "₁": "1",
  "₂": "2",
  "₃": "3",
  "₄": "4",
  "₅": "5",
  "₆": "6",
  "₇": "7",
  "₈": "8",
  "₉": "9",
  "₋": "-",
};

const SUP_DIGIT_MAP: Record<string, string> = {
  "⁰": "0",
  "¹": "1",
  "²": "2",
  "³": "3",
  "⁴": "4",
  "⁵": "5",
  "⁶": "6",
  "⁷": "7",
  "⁸": "8",
  "⁹": "9",
  "⁻": "-",
};

function decodeUnicodeNum(raw: string, map: Record<string, string>): number | null {
  const s = Array.from(raw)
    .map((ch) => map[ch] ?? ch)
    .join("");
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function normalizeMathExpr(raw: string): string {
  let s = raw
    .replace(/\$/g, "")
    .replace(/\\left|\\right/g, "")
    .replace(/\\cdot|\\times/g, "*")
    .replace(/\\pi\b|π/g, "pi")
    .replace(/\\sin\b/g, "sin")
    .replace(/\\cos\b/g, "cos")
    .replace(/\\tan\b/g, "tan")
    .replace(/\\sqrt\s*\{([^{}]+)\}/g, "sqrt($1)")
    .replace(/\\frac\s*\{([^{}]+)\}\s*\{([^{}]+)\}/g, "(($1)/($2))")
    .replace(/²/g, "^2")
    .replace(/³/g, "^3")
    .replace(/⁴/g, "^4")
    .replace(/[−–—]/g, "-")
    .replace(/\{([^{}]+)\}/g, "($1)")
    .replace(/\bt\b/g, "x")
    .replace(/\s+/g, "");

  // Insert implicit multiplication: 5x -> 5*x, 2(x+1) -> 2*(x+1), )x -> )*x, )( -> )*(
  s = s
    .replace(/(\d)(x|pi|e|sin|cos|tan|sqrt|abs|exp|\()/gi, "$1*$2")
    .replace(/(x|\))(\d|x|\(|sin|cos|tan|sqrt|abs|exp)/gi, "$1*$2");

  return s;
}

function compileSafeMathFn(exprRaw: string): ((x: number) => number) | null {
  const expr = normalizeMathExpr(exprRaw);
  if (!expr || expr.length > 80) return null;

  type Token =
    | { t: "num"; v: number }
    | { t: "id"; v: string }
    | { t: "op"; v: string };

  const tokens: Token[] = [];
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i];
    if (/[0-9.]/.test(ch)) {
      let j = i;
      while (j < expr.length && /[0-9.]/.test(expr[j])) j++;
      const num = Number(expr.slice(i, j));
      if (!Number.isFinite(num)) return null;
      tokens.push({ t: "num", v: num });
      i = j;
      continue;
    }
    if (/[a-zA-Z]/.test(ch)) {
      let j = i;
      while (j < expr.length && /[a-zA-Z]/.test(expr[j])) j++;
      tokens.push({ t: "id", v: expr.slice(i, j).toLowerCase() });
      i = j;
      continue;
    }
    if ("+-*/^()".includes(ch)) {
      tokens.push({ t: "op", v: ch });
      i++;
      continue;
    }
    return null;
  }

  if (tokens.length === 0) return null;

  const evalWithX = (xVal: number): number => {
    let pos = 0;
    const peek = () => tokens[pos];
    const consume = () => tokens[pos++];

    const parseAdd = (): number => {
      let left = parseMul();
      while (peek()?.t === "op" && (peek()?.v === "+" || peek()?.v === "-")) {
        const op = consume().v;
        const right = parseMul();
        left = op === "+" ? left + right : left - right;
      }
      return left;
    };

    const parseMul = (): number => {
      let left = parseUnary();
      while (peek()?.t === "op" && (peek()?.v === "*" || peek()?.v === "/")) {
        const op = consume().v;
        const right = parseUnary();
        left = op === "*" ? left * right : left / right;
      }
      return left;
    };

    const parseUnary = (): number => {
      if (peek()?.t === "op" && peek()?.v === "-") {
        consume();
        return -parseUnary();
      }
      if (peek()?.t === "op" && peek()?.v === "+") {
        consume();
        return parseUnary();
      }
      return parsePow();
    };

    const parsePow = (): number => {
      const base = parsePrimary();
      if (peek()?.t === "op" && peek()?.v === "^") {
        consume();
        const exp = parseUnary();
        return Math.pow(base, exp);
      }
      return base;
    };

    const parsePrimary = (): number => {
      const tok = peek();
      if (!tok) return NaN;
      if (tok.t === "num") {
        consume();
        return tok.v;
      }
      if (tok.t === "id") {
        consume();
        if (tok.v === "x") return xVal;
        if (tok.v === "pi") return Math.PI;
        if (tok.v === "e") return Math.E;
        if (peek()?.t === "op" && peek()?.v === "(") {
          consume();
          const arg = parseAdd();
          if (peek()?.t === "op" && peek()?.v === ")") consume();
          if (tok.v === "sin") return Math.sin(arg);
          if (tok.v === "cos") return Math.cos(arg);
          if (tok.v === "tan") return Math.tan(arg);
          if (tok.v === "sqrt") return Math.sqrt(arg);
          if (tok.v === "abs") return Math.abs(arg);
          if (tok.v === "exp") return Math.exp(arg);
          if (tok.v === "ln") return Math.log(arg);
        }
        return NaN;
      }
      if (tok.t === "op" && tok.v === "(") {
        consume();
        const val = parseAdd();
        if (peek()?.t === "op" && peek()?.v === ")") consume();
        return val;
      }
      return NaN;
    };

    const out = parseAdd();
    return pos === tokens.length ? out : NaN;
  };

  // Sanity probe to confirm expression compiles and evaluates cleanly
  const sampleOk = [0, 0.5, 1, -0.5].some((x) => Number.isFinite(evalWithX(x)));
  return sampleOk ? evalWithX : null;
}

export interface ParsedIntegralSpec {
  parsed: boolean;
  exprLabel: string;
  fn: (x: number) => number;
  lower: number;
  upper: number;
}

export function parseIntegralSpec(text: string): ParsedIntegralSpec {
  const defaultSpec: ParsedIntegralSpec = {
    parsed: false,
    exprLabel: "x^2",
    fn: (x: number) => x * x,
    lower: 0,
    upper: 1,
  };

  // 1. Parse bounds
  let lower: number | null = null;
  let upper: number | null = null;

  const fromTo =
    /from\s*(?:x\s*=\s*)?([-−]?\d+(?:\.\d+)?)\s*to\s*(?:x\s*=\s*)?([-−]?\d+(?:\.\d+)?)/i.exec(
      text
    );
  const bracket =
    /(?:on|over|in)?\s*\[\s*([-−]?\d+(?:\.\d+)?)\s*,\s*([-−]?\d+(?:\.\d+)?)\s*\]/.exec(
      text
    );
  const latexBounds =
    /\\int_\{?\s*([-−]?\d+(?:\.\d+)?)\s*\}?\^\{?\s*([-−]?\d+(?:\.\d+)?)\s*\}?/.exec(
      text
    );
  const unicodeBounds = /∫\s*([₀-₉₋]+)\s*([⁰-⁹⁻]+)/.exec(text);

  if (fromTo) {
    lower = Number(fromTo[1].replace("−", "-"));
    upper = Number(fromTo[2].replace("−", "-"));
  } else if (bracket) {
    lower = Number(bracket[1].replace("−", "-"));
    upper = Number(bracket[2].replace("−", "-"));
  } else if (latexBounds) {
    lower = Number(latexBounds[1].replace("−", "-"));
    upper = Number(latexBounds[2].replace("−", "-"));
  } else if (unicodeBounds) {
    lower = decodeUnicodeNum(unicodeBounds[1], SUB_DIGIT_MAP);
    upper = decodeUnicodeNum(unicodeBounds[2], SUP_DIGIT_MAP);
  }

  // 2. Parse integrand expression
  let rawExpr: string | null = null;
  const intExpr =
    /(?:\\int(?:_\{?[^}\s]+\}?)?(?:\^\{?[^}\s]+\}?)?|∫[₀-₉₋⁰-⁹⁻]*)\s*([^\n=]+?)\s*d[xt]\b/i.exec(
      text
    );
  const wordExpr =
    /\b(?:integral|integrate)\s+(?:of\s+)?([^\n,;]+?)(?:\s+(?:from|on|over|between|w\.r\.t|with\s+respect|d[xt]\b)|$)/i.exec(
      text
    );
  const fxExpr =
    /\bf\(x\)\s*=\s*([^\n,;]+?)(?:\s+(?:from|on|over|and|shade)|$)/i.exec(text);

  if (intExpr) rawExpr = intExpr[1].trim();
  else if (wordExpr) rawExpr = wordExpr[1].trim();
  else if (fxExpr) rawExpr = fxExpr[1].trim();

  if (rawExpr) {
    rawExpr = rawExpr
      .replace(/^\$+|\$+$/g, "")
      .replace(/\s*d[xt]$/i, "")
      .trim();
  }

  const compiled = rawExpr ? compileSafeMathFn(rawExpr) : null;
  if (
    compiled &&
    lower !== null &&
    upper !== null &&
    Number.isFinite(lower) &&
    Number.isFinite(upper) &&
    upper > lower
  ) {
    return {
      parsed: true,
      exprLabel: rawExpr!,
      fn: compiled,
      lower,
      upper,
    };
  }

  return defaultSpec;
}

export function integrateSignedAndGeometric(
  fn: (x: number) => number,
  a: number,
  b: number,
  steps = 400
): { signed: number; area: number } {
  if (!Number.isFinite(a) || !Number.isFinite(b) || Math.abs(b - a) < 1e-9) {
    return { signed: 0, area: 0 };
  }
  const sign = b >= a ? 1 : -1;
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  const n = steps % 2 === 0 ? steps : steps + 1;
  const h = (hi - lo) / n;

  let signed = 0;
  let area = 0;
  for (let i = 0; i < n; i++) {
    const x0 = lo + i * h;
    const x1 = lo + (i + 1) * h;
    const xm = (x0 + x1) / 2;
    const y0 = fn(x0);
    const ym = fn(xm);
    const y1 = fn(x1);
    if (!Number.isFinite(y0) || !Number.isFinite(ym) || !Number.isFinite(y1)) {
      continue;
    }

    // Simpson's rule for signed integral on [x0, x1]
    signed += (h / 6) * (y0 + 4 * ym + y1);

    // Split crossing subintervals linearly for accurate geometric area
    if (y0 * y1 < 0) {
      const root = x0 + (Math.abs(y0) / (Math.abs(y0) + Math.abs(y1))) * h;
      area += 0.5 * Math.abs(y0) * (root - x0) + 0.5 * Math.abs(y1) * (x1 - root);
    } else {
      area += (h / 6) * (Math.abs(y0) + 4 * Math.abs(ym) + Math.abs(y1));
    }
  }

  return { signed: signed * sign, area };
}

/**
 * D04 + D09: Strict subject & concept-aware lab router.
 * - Never matches bare ambiguous words ("sphere", "threshold", "concentration").
 * - Separates blood circulation pathway ("blood_flow") from ECG/cardiac output ("cardiac_rhythm").
 * - Abstains on unsupported circuit topologies so /api/diagram renders the exact schematic.
 */
export function detectLabKind(
  plan: LessonPlan,
  topicQuery: string,
  verificationStatus?: VerificationStatus,
  visualGate?: VisualGate | null
): LabKind {
  if (visualGate && !visualGate.allowed) {
    return "none";
  }

  const primaryPrompt = (topicQuery?.trim() || plan.title || "").trim();
  if (!primaryPrompt) return "none";

  const subject = (plan.subject ?? "General").trim();
  const subjectLow = subject.toLowerCase();

  const guard = analyzeProblem({
    prompt: primaryPrompt,
    classLevel: getSafeClassLevel(plan),
    subject,
    language: "hinglish",
  });

  const effectiveStatus = verificationStatus ?? guard.initialVerificationStatus;

  if (effectiveStatus === "unbounded_or_ill_posed") {
    return "none";
  }

  const topicText = `${primaryPrompt} ${plan.title ?? ""}`.toLowerCase();

  const isBiology = /\b(bio|biology|zoology|botany)\b/.test(subjectLow);
  const isChemistry = /\b(chem|chemistry)\b/.test(subjectLow);
  const isMath = /\b(math|maths|mathematics|calculus|algebra|geometry)\b/.test(
    subjectLow
  );
  const isPhysics = /\b(phy|physics)\b/.test(subjectLow);
  const isHumanitiesOrEvs =
    /\b(history|civics|geography|english|hindi|social|sst|political|economics|commerce|business|evs|environmental)\b/.test(
      subjectLow
    );

  if (isHumanitiesOrEvs) {
    return "none";
  }

  // 1. Senior Maths labs
  if (
    validateRequestedVisual(
      guard.problemSpec,
      "ellipse_optimization",
      effectiveStatus
    ).allowed
  ) {
    return "ellipse_opt";
  }

  if (/\bparabola\b/.test(topicText) && /\brectangle\b/.test(topicText)) {
    return "parabola_rect";
  }

  if (
    validateRequestedVisual(
      guard.problemSpec,
      "integral_area_slider",
      effectiveStatus
    ).allowed ||
    (isMath &&
      /\b(integral|integrate|area\s+under|shade)\b|∫|\\int/.test(topicText) &&
      parseIntegralSpec(primaryPrompt).parsed)
  ) {
    return "calculus";
  }

  // 2. Physics labs (strictly require Physics context — never hijack Maths/Bio/Chem or acoustics)
  if (!isBiology && !isMath && !isChemistry) {
    // D04: Block acoustic "threshold of hearing" / sound intensity from photoelectric lab
    const isSoundAcoustics =
      /\b(hearing|sound|decibel|db|acoustic|auditory|loudness|ear)\b/.test(
        topicText
      );
    const hasPhotoelectricCue =
      /\b(photoelectric|photon|work\s*function|stopping\s+voltage|stopping\s+potential|de\s+broglie|dual\s+nature|matter\s+wave)\b/.test(
        topicText
      ) ||
      (/\bthreshold\s+frequency\b/.test(topicText) &&
        /\b(light|metal|electron|emission|photo|quantum)\b/.test(topicText));

    if (!isSoundAcoustics && hasPhotoelectricCue) {
      return "photoelectric";
    }

    // D04: Never match bare "sphere" (e.g., sphere volume); require explicit electrostatic cues
    const isGeometryMensuration =
      /\b(volume\s+of\s+(?:a\s+)?sphere|surface\s+area\s+of\s+(?:a\s+)?sphere|hemisphere|mensuration)\b/.test(
        topicText
      );
    if (
      !isGeometryMensuration &&
      /\b(charged\s+spheres?|coulomb'?s?\s+law|hanging\s+charged|electrostatic\s+force|charged\s+pendulum|two\s+point\s+charges)\b/.test(
        topicText
      )
    ) {
      return "charged_spheres";
    }

    if (
      /\b(projectile|trajectory|parabolic\s+motion|launch\s+angle|horizontal\s+range)\b/.test(
        topicText
      )
    ) {
      return "projectile";
    }

    // D01: Circuit lab only for supported resistor topologies (1 or 2 resistors in series/parallel)
    const hasNonElectricCurrent =
      /\b(counter[\s-]?current|ocean\s+current|convection\s+current|water\s+current|air\s+current|ac\s+generator|dc\s+motor)\b/.test(
        topicText
      );
    if (
      !hasNonElectricCurrent &&
      /\b(ohm'?s?\s+law|electric\s+circuit|resistors?|resistance|parallel\s+circuit|series\s+circuit|in\s+parallel|in\s+series)\b/.test(
        topicText
      ) &&
      /\b(ohm|Ω|resistor|volt|battery|circuit|current)\b/.test(topicText)
    ) {
      const cSpec = parseCircuitSpec(primaryPrompt);
      if (cSpec.supported) {
        return "circuit";
      }
      return "none";
    }
  }

  // 3. Chemistry kinetics lab (D04: never match bare "concentration" like "salt concentration")
  if (!isBiology && !isMath && !isPhysics) {
    const isSolutionPrep =
      /\b(salt\s+solution|molarity|molality|mass\s+percent|parts\s+per\s+million|solute|solvent|dilution)\b/.test(
        topicText
      );
    if (
      !isSolutionPrep &&
      /\b(chemical\s+kinetics|rate\s+constant|first[\s-]?order\s+(?:reaction|kinetics)|half[\s-]?life|arrhenius|radioactive\s+decay)\b/.test(
        topicText
      )
    ) {
      return "kinetics";
    }
  }

  // 4. Biology labs (D09: separate blood-flow pathway from ECG / cardiac output)
  if (!isMath && !isChemistry && !isPhysics) {
    if (
      /\b(heart\s+rate|cardiac\s+output|stroke\s+volume|electrocardiogram|\becg\b|qrs\s+complex)\b/.test(
        topicText
      )
    ) {
      return "cardiac_rhythm";
    }

    if (
      /\b(heart\s+circulation|double\s+circulation|blood\s+circulation|pulmonary\s+circulation|systemic\s+circulation|chambers\s+of\s+(?:the\s+)?heart)\b/.test(
        topicText
      )
    ) {
      return "blood_flow";
    }
  }

  return "none";
}

export function canRenderInteractiveLab(
  plan: LessonPlan,
  topicQuery: string,
  verificationStatus?: VerificationStatus,
  visualGate?: VisualGate | null
): boolean {
  return (
    detectLabKind(plan, topicQuery, verificationStatus, visualGate) !== "none"
  );
}

interface ParsedSeed {
  pctA: number;
  pctB: number;
  pctC: number;
  synced: boolean;
  wavelengthNm?: number | null;
}

function extractSeedFromQuestion(
  labKind: LabKind,
  topicQuery: string,
  stepHeading: string,
  plan: LessonPlan
): ParsedSeed {
  const givenText = (plan.givenData ?? [])
    .map((g) => `${g.symbol} = ${g.value} ${g.meaning}`)
    .join(" ");
  const fullText = `${topicQuery} ${givenText}`;
  const headingLow = stepHeading.toLowerCase();

  if (labKind === "photoelectric") {
    const FREQ_MIN = 3.0;
    const FREQ_MAX = 18.0;
    const PHI_MIN = 1.0;
    const PHI_MAX = 5.5;

    let synced = false;
    let freq14 = 10.0;
    let phiEv = 2.0;
    let pickedNm: number | null = null;

    const wfMatch =
      /(?:work\s*function|phi_?0|φ_?0|Φ_?0)[^0-9]{0,24}(\d+(?:\.\d+)?)\s*eV/i.exec(
        fullText
      ) || /(\d+(?:\.\d+)?)\s*eV/i.exec(fullText);
    if (wfMatch) {
      const parsedPhi = Number(wfMatch[1]);
      if (Number.isFinite(parsedPhi) && parsedPhi >= 0.5 && parsedPhi <= 8) {
        phiEv = clamp(parsedPhi, PHI_MIN, PHI_MAX);
        synced = true;
      }
    }

    const headingNmMatch = /\b(\d+(?:\.\d+)?)\s*nm\b/i.exec(stepHeading);
    const allNmMatches = Array.from(
      fullText.matchAll(/\b(\d+(?:\.\d+)?)\s*nm\b/gi)
    )
      .map((m) => Number(m[1]))
      .filter((n) => Number.isFinite(n) && n >= 120 && n <= 1200);

    if (headingNmMatch) {
      pickedNm = Number(headingNmMatch[1]);
    } else if (allNmMatches.length > 0) {
      const wantsSecond =
        allNmMatches.length >= 2 &&
        /\b(700|threshold|no emission|will.*emit|emission check|longer wavelength|cutoff|part\s*4|red light)\b/i.test(
          headingLow
        );
      pickedNm = wantsSecond
        ? allNmMatches[allNmMatches.length - 1]
        : allNmMatches[0];
    }

    if (pickedNm && pickedNm > 0) {
      freq14 = clamp(3000 / pickedNm, FREQ_MIN, FREQ_MAX);
      synced = true;
    } else {
      const freqMatch =
        /(\d+(?:\.\d+)?)\s*(?:×|x|\*|\\times)\s*10\^?\{?14\}?\s*Hz/i.exec(
          fullText
        );
      if (freqMatch) {
        const f = Number(freqMatch[1]);
        if (Number.isFinite(f)) {
          freq14 = clamp(f, FREQ_MIN, FREQ_MAX);
          synced = true;
        }
      }
    }

    return {
      pctA: toPct(freq14, FREQ_MIN, FREQ_MAX),
      pctB: toPct(phiEv, PHI_MIN, PHI_MAX),
      pctC: 50,
      synced,
      wavelengthNm: pickedNm,
    };
  }

  if (labKind === "charged_spheres") {
    let synced = false;
    let qMicro = 1.2;
    let massG = 15;

    const qMatch = /(\d+(?:\.\d+)?)\s*(?:μ|µ|u|\\mu)\s*C/i.exec(fullText);
    if (qMatch) {
      const val = Number(qMatch[1]);
      if (Number.isFinite(val) && val > 0) {
        qMicro = clamp(val, 0.2, 5.0);
        synced = true;
      }
    }

    const mMatch = /(\d+(?:\.\d+)?)\s*g\b/i.exec(fullText);
    if (mMatch) {
      const val = Number(mMatch[1]);
      if (Number.isFinite(val) && val > 0) {
        massG = clamp(val, 2, 50);
        synced = true;
      }
    }

    return {
      pctA: toPct(qMicro, 0.2, 5.0),
      pctB: toPct(massG, 2, 50),
      pctC: 50,
      synced,
    };
  }

  if (labKind === "projectile") {
    let synced = false;
    let v0 = 25;
    let deg = 45;

    const vMatch = /(\d+(?:\.\d+)?)\s*m\s*\/\s*s/i.exec(fullText);
    if (vMatch) {
      const val = Number(vMatch[1]);
      if (Number.isFinite(val) && val > 0) {
        v0 = clamp(val, 5, 60);
        synced = true;
      }
    }

    const degMatch = /(\d+(?:\.\d+)?)\s*(?:°|deg|degrees?)/i.exec(fullText);
    if (degMatch) {
      const val = Number(degMatch[1]);
      if (Number.isFinite(val) && val >= 5 && val <= 85) {
        deg = clamp(val, 10, 80);
        synced = true;
      }
    }

    return {
      pctA: toPct(v0, 5, 60),
      pctB: toPct(deg, 10, 80),
      pctC: 50,
      synced,
    };
  }

  if (labKind === "circuit") {
    const spec = parseCircuitSpec(fullText);
    return {
      pctA: toPct(spec.v, 1, 60),
      pctB: toPct(spec.r1, 1, 50),
      pctC: toPct(spec.r2 ?? 3, 1, 50),
      synced: spec.synced,
    };
  }

  if (labKind === "calculus") {
    const spec = parseIntegralSpec(fullText);
    const span = Math.max(2, spec.upper - spec.lower);
    const domMin = spec.lower - span * 0.5;
    const domMax = spec.upper + span * 0.5;
    return {
      pctA: toPct(spec.lower, domMin, domMax),
      pctB: toPct(spec.upper, domMin, domMax),
      pctC: 50,
      synced: spec.parsed,
    };
  }

  if (labKind === "ellipse_opt") {
    const hasExplicitEllipse =
      /\\frac\s*\{\s*x\^2\s*\}\s*\{\s*(\d+(?:\.\d+)?)\s*\}\s*\+\s*\\frac\s*\{\s*y\^2\s*\}\s*\{\s*(\d+(?:\.\d+)?)\s*\}/i.test(
        fullText
      ) ||
      /x\^2\s*\/\s*(\d+(?:\.\d+)?)\s*\+\s*y\^2\s*\/\s*(\d+(?:\.\d+)?)/i.test(
        fullText
      );
    return {
      pctA: toPct(45, 5, 85),
      pctB: 50,
      pctC: 50,
      synced: hasExplicitEllipse,
    };
  }

  if (labKind === "parabola_rect") {
    const { a, b } = parseParabolaParams(fullText);
    const xMax = Math.sqrt(a / b);
    const xOpt = Math.sqrt(a / (3 * b));
    return {
      pctA: toPct(xOpt, 0.08 * xMax, 0.95 * xMax),
      pctB: 50,
      pctC: 50,
      synced: /y\s*=\s*\d+/i.test(fullText),
    };
  }

  if (labKind === "blood_flow") {
    return { pctA: 0, pctB: 50, pctC: 50, synced: true };
  }

  return { pctA: 46, pctB: 38, pctC: 50, synced: false };
}

function solveEquilibriumThetaRad(
  qMicroC: number,
  massGrams: number,
  lengthMeters = 0.4
): number {
  const k = 8.98755e9;
  const q = qMicroC * 1e-6;
  const m = massGrams * 1e-3;
  const g = 9.8;
  const rhs = (k * q * q) / (4 * lengthMeters * lengthMeters * m * g);

  let lo = 0.005;
  let hi = Math.PI / 2 - 0.04;
  for (let iter = 0; iter < 32; iter++) {
    const mid = (lo + hi) / 2;
    const lhs = Math.sin(mid) * Math.sin(mid) * Math.tan(mid);
    if (lhs < rhs) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

export function InteractiveLabStage({
  plan,
  stepNumber,
  stepHeading,
  topicQuery,
  diagramFocus,
  verificationStatus,
  visualGate,
  className,
}: InteractiveLabStageProps) {
  const labKind = useMemo(
    () => detectLabKind(plan, topicQuery, verificationStatus, visualGate),
    [plan, topicQuery, verificationStatus, visualGate]
  );

  const seed = useMemo(
    () => extractSeedFromQuestion(labKind, topicQuery, stepHeading, plan),
    [labKind, topicQuery, stepHeading, plan]
  );

  const [paramA, setParamA] = useState(seed.pctA);
  const [paramB, setParamB] = useState(seed.pctB);
  const [paramC, setParamC] = useState(seed.pctC);

  useEffect(() => {
    setParamA(seed.pctA);
    setParamB(seed.pctB);
    setParamC(seed.pctC);
  }, [seed.pctA, seed.pctB, seed.pctC, stepNumber, labKind]);

  const config = useMemo(() => {
    const givenText = (plan.givenData ?? [])
      .map((g) => `${g.symbol} = ${g.value}`)
      .join(" ");
    const fullText = `${topicQuery} ${givenText}`;

    switch (labKind) {
      case "charged_spheres": {
        const qMicro = fromPct(paramA, 0.2, 5.0);
        const massG = fromPct(paramB, 2, 50);
        const thetaRad = solveEquilibriumThetaRad(qMicro, massG, 0.4);
        const thetaDeg = (thetaRad * 180) / Math.PI;
        const visualRad = clamp(thetaRad, 0.16, 0.72);
        const lenPx = 112;
        const pivotX = 320;
        const pivotY = 20;
        const dx = Math.sin(visualRad) * lenPx;
        const dy = Math.cos(visualRad) * lenPx;
        const lx = pivotX - dx;
        const rx = pivotX + dx;
        const by = pivotY + dy;
        const arcR = 36;
        const arcEndX = pivotX - Math.sin(visualRad) * arcR;
        const arcEndY = pivotY + Math.cos(visualRad) * arcR;
        const tMidLx = pivotX - dx * 0.56;
        const tMidLy = pivotY + dy * 0.56;
        const tMidRx = pivotX + dx * 0.56;
        const tMidRy = pivotY + dy * 0.56;

        return {
          title: "Electrostatic Force Balance",
          labelA: "Charge $q$",
          displayA: `${qMicro.toFixed(1)} μC`,
          labelB: "Mass $m$",
          displayB: `${massG.toFixed(0)} g`,
          labelC: "",
          displayC: "",
          readout: `$\\theta = ${thetaDeg.toFixed(1)}^{\\circ}$`,
          svg: (
            <svg
              viewBox="0 0 640 190"
              className="mx-auto h-auto max-h-[178px] w-full select-none"
            >
              <defs>
                <marker
                  id="arrow-indigo"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 1 2 L 9 5 L 1 8 z" fill="#818CF8" />
                </marker>
                <marker
                  id="arrow-mint"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 1 2 L 9 5 L 1 8 z" fill="#6EE7B7" />
                </marker>
              </defs>

              <line
                x1="230"
                y1={pivotY}
                x2="410"
                y2={pivotY}
                stroke="#D4D4D8"
                strokeWidth="1.2"
              />
              {Array.from({ length: 18 }, (_, i) => {
                const hx = 236 + i * 10;
                return (
                  <line
                    key={i}
                    x1={hx}
                    y1={pivotY}
                    x2={hx + 6}
                    y2={pivotY - 6}
                    stroke="#52525B"
                    strokeWidth="1"
                  />
                );
              })}

              <line
                x1={pivotX}
                y1={pivotY}
                x2={pivotX}
                y2={by + 12}
                stroke="#3F3F46"
                strokeDasharray="4 4"
                strokeWidth="1"
              />

              <path
                d={`M ${pivotX} ${pivotY + arcR} A ${arcR} ${arcR} 0 0 1 ${arcEndX.toFixed(1)} ${arcEndY.toFixed(1)}`}
                fill="none"
                stroke="#71717A"
                strokeWidth="1"
              />
              <text
                x={pivotX - 15}
                y={pivotY + arcR + 12}
                fill="#A1A1AA"
                fontSize="11"
                fontStyle="italic"
              >
                θ
              </text>

              <line
                x1={pivotX}
                y1={pivotY}
                x2={lx}
                y2={by}
                stroke="#E4E4E7"
                strokeWidth="1.25"
              />
              <line
                x1={pivotX}
                y1={pivotY}
                x2={rx}
                y2={by}
                stroke="#E4E4E7"
                strokeWidth="1.25"
              />

              <line
                x1={lx}
                y1={by}
                x2={tMidLx}
                y2={tMidLy}
                stroke="#818CF8"
                strokeWidth="1.5"
                markerEnd="url(#arrow-indigo)"
              />
              <line
                x1={rx}
                y1={by}
                x2={tMidRx}
                y2={tMidRy}
                stroke="#818CF8"
                strokeWidth="1.5"
                markerEnd="url(#arrow-indigo)"
              />
              <text
                x={tMidLx - 15}
                y={tMidLy + 4}
                fill="#818CF8"
                fontSize="12"
                fontStyle="italic"
              >
                T
              </text>
              <text
                x={tMidRx + 7}
                y={tMidRy + 4}
                fill="#818CF8"
                fontSize="12"
                fontStyle="italic"
              >
                T
              </text>

              <line
                x1={lx - 15}
                y1={by}
                x2={lx - 58}
                y2={by}
                stroke="#6EE7B7"
                strokeWidth="1.5"
                markerEnd="url(#arrow-mint)"
              />
              <line
                x1={rx + 15}
                y1={by}
                x2={rx + 58}
                y2={by}
                stroke="#6EE7B7"
                strokeWidth="1.5"
                markerEnd="url(#arrow-mint)"
              />
              <text
                x={lx - 76}
                y={by + 4}
                fill="#6EE7B7"
                fontSize="12"
                fontStyle="italic"
              >
                Fₑ
              </text>
              <text
                x={rx + 65}
                y={by + 4}
                fill="#6EE7B7"
                fontSize="12"
                fontStyle="italic"
              >
                Fₑ
              </text>

              <line
                x1={lx}
                y1={by + 15}
                x2={lx}
                y2={by + 44}
                stroke="#818CF8"
                strokeWidth="1.5"
                markerEnd="url(#arrow-indigo)"
              />
              <line
                x1={rx}
                y1={by + 15}
                x2={rx}
                y2={by + 44}
                stroke="#818CF8"
                strokeWidth="1.5"
                markerEnd="url(#arrow-indigo)"
              />
              <text
                x={lx}
                y={by + 58}
                textAnchor="middle"
                fill="#818CF8"
                fontSize="12"
                fontStyle="italic"
              >
                mg
              </text>
              <text
                x={rx}
                y={by + 58}
                textAnchor="middle"
                fill="#818CF8"
                fontSize="12"
                fontStyle="italic"
              >
                mg
              </text>

              <circle
                cx={lx}
                cy={by}
                r="14"
                fill="#111113"
                stroke="#E4E4E7"
                strokeWidth="1.3"
              />
              <circle
                cx={rx}
                cy={by}
                r="14"
                fill="#111113"
                stroke="#E4E4E7"
                strokeWidth="1.3"
              />
              <text
                x={lx}
                y={by + 3}
                textAnchor="middle"
                fill="#F4F4F0"
                fontSize="9"
                fontStyle="italic"
              >
                +q, m
              </text>
              <text
                x={rx}
                y={by + 3}
                textAnchor="middle"
                fill="#F4F4F0"
                fontSize="9"
                fontStyle="italic"
              >
                +q, m
              </text>
            </svg>
          ),
        };
      }

      case "photoelectric": {
        const freq14 = fromPct(paramA, 3.0, 18.0);
        const phiEv = fromPct(paramB, 1.0, 5.5);
        const hEv14 = 0.41357;
        const photonEv = hEv14 * freq14;
        const lambdaNm = Math.round(3000 / freq14);
        const nu0 = phiEv / hEv14;
        const kMaxEv = Math.max(0, photonEv - phiEv);
        const emitted = freq14 > nu0 + 0.02;

        const mapX = (nu: number) => 90 + (nu / 19) * 465;
        const mapY = (v: number) => 138 - (v / 6.5) * 108;
        const xStart = mapX(Math.min(18.2, nu0));
        const xEnd = mapX(18.2);
        const yEnd = mapY(Math.max(0, hEv14 * 18.2 - phiEv));
        const curX = mapX(freq14);
        const curY = mapY(kMaxEv);

        return {
          title: `Photoelectric Graph (λ ≈ ${lambdaNm} nm)`,
          labelA: "Frequency $\\nu$",
          displayA: `${freq14.toFixed(1)} × 10¹⁴ Hz`,
          labelB: "Work fn $\\Phi_0$",
          displayB: `${phiEv.toFixed(2)} eV`,
          labelC: "",
          displayC: "",
          readout: emitted
            ? `$K_{\\max} = ${kMaxEv.toFixed(2)}\\text{ eV}$`
            : "No Emission ($E < \\Phi_0$)",
          svg: (
            <svg
              viewBox="0 0 640 176"
              className="mx-auto h-auto max-h-[168px] w-full select-none"
            >
              <line
                x1="90"
                y1="138"
                x2="575"
                y2="138"
                stroke="rgba(255,255,255,0.22)"
                strokeWidth="1.15"
              />
              <line
                x1="90"
                y1="20"
                x2="90"
                y2="164"
                stroke="rgba(255,255,255,0.22)"
                strokeWidth="1.15"
              />
              <text
                x="572"
                y="156"
                textAnchor="end"
                fill="#71717A"
                fontSize="10.5"
              >
                ν (× 10¹⁴ Hz)
              </text>
              <text
                x="80"
                y="28"
                textAnchor="end"
                fill="#71717A"
                fontSize="10.5"
              >
                V₀ (V)
              </text>

              <line
                x1="90"
                y1={Math.min(168, mapY(-phiEv))}
                x2={xStart}
                y2="138"
                stroke="#52525B"
                strokeDasharray="4 4"
                strokeWidth="1.1"
              />

              <line
                x1={xStart}
                y1="138"
                x2={xEnd}
                y2={Math.max(22, yEnd)}
                stroke="#818CF8"
                strokeWidth="2"
              />

              <circle cx={xStart} cy="138" r="3.5" fill="#6EE7B7" />
              <text
                x={xStart}
                y="154"
                textAnchor="middle"
                fill="#6EE7B7"
                fontSize="10.5"
              >
                ν₀ = {nu0.toFixed(1)}
              </text>

              <line
                x1={curX}
                y1="138"
                x2={curX}
                y2={curY}
                stroke="rgba(129,140,248,0.45)"
                strokeDasharray="3 3"
                strokeWidth="1"
              />
              <circle
                cx={curX}
                cy={curY}
                r="5"
                fill={emitted ? "#F4F4F0" : "#52525B"}
                stroke={emitted ? "#818CF8" : "#71717A"}
                strokeWidth="2"
              />
              <text
                x={Math.min(485, curX + 10)}
                y={Math.max(30, curY - 9)}
                fill="#E4E4E7"
                fontSize="10.5"
              >
                E = {photonEv.toFixed(2)} eV ({lambdaNm} nm)
              </text>
            </svg>
          ),
        };
      }

      case "projectile": {
        const v0 = fromPct(paramA, 5, 60);
        const deg = fromPct(paramB, 10, 80);
        const g = 9.8;
        const rad = (deg * Math.PI) / 180;
        const range = (v0 * v0 * Math.sin(2 * rad)) / g;
        const hMax = (v0 * v0 * Math.sin(rad) ** 2) / (2 * g);
        const timeOfFlight = (2 * v0 * Math.sin(rad)) / g;

        // Uniform physical scaling so launch angle visually matches θ
        const originX = 68;
        const groundY = 152;
        const scale = Math.min(
          480 / Math.max(range, 0.5),
          118 / Math.max(hMax, 0.5)
        );
        const pts: string[] = [];
        for (let i = 0; i <= 44; i++) {
          const t = (i / 44) * timeOfFlight;
          const xm = v0 * Math.cos(rad) * t;
          const ym = Math.max(0, v0 * Math.sin(rad) * t - 0.5 * g * t * t);
          pts.push(`${(originX + xm * scale).toFixed(1)},${(groundY - ym * scale).toFixed(1)}`);
        }
        const midX = originX + (range * scale) / 2;
        const topY = groundY - hMax * scale;
        const vecX = originX + 46 * Math.cos(rad);
        const vecY = groundY - 46 * Math.sin(rad);

        return {
          title: "Projectile Trajectory (g = 9.8 m/s², level ground)",
          labelA: "Speed $v_0$",
          displayA: `${v0.toFixed(1)} m/s`,
          labelB: "Angle $\\theta$",
          displayB: `${deg.toFixed(0)}°`,
          labelC: "",
          displayC: "",
          readout: `$R = ${range.toFixed(1)}\\text{ m}$`,
          svg: (
            <svg
              viewBox="0 0 640 176"
              className="mx-auto h-auto max-h-[168px] w-full select-none"
            >
              <line
                x1="56"
                y1={groundY}
                x2="584"
                y2={groundY}
                stroke="rgba(255,255,255,0.2)"
                strokeWidth="1.15"
              />
              <line
                x1={midX}
                y1={groundY}
                x2={midX}
                y2={topY}
                stroke="#3F3F46"
                strokeDasharray="4 4"
                strokeWidth="1"
              />
              <polyline
                fill="none"
                stroke="#818CF8"
                strokeWidth="2"
                points={pts.join(" ")}
              />
              <line
                x1={originX}
                y1={groundY}
                x2={vecX}
                y2={vecY}
                stroke="#6EE7B7"
                strokeWidth="2"
              />
              <circle cx={originX} cy={groundY} r="4" fill="#6EE7B7" />
              <circle cx={midX} cy={topY} r="3.5" fill="#F4F4F0" />
              <text
                x={Math.min(500, midX + 8)}
                y={Math.max(22, topY + 4)}
                fill="#A1A1AA"
                fontSize="10.5"
              >
                H = {hMax.toFixed(1)} m
              </text>
            </svg>
          ),
        };
      }

      case "calculus": {
        const spec = parseIntegralSpec(fullText);
        const span = Math.max(2, spec.upper - spec.lower);
        const domMin = spec.lower - span * 0.5;
        const domMax = spec.upper + span * 0.5;

        const rawA = fromPct(paramA, domMin, domMax);
        const rawB = fromPct(paramB, domMin, domMax);
        const lo = Math.min(rawA, rawB);
        const hi = Math.max(rawA, rawB);

        const { signed, area } = integrateSignedAndGeometric(spec.fn, lo, hi);

        // Compute clean y-range covering y=0 and curve over [domMin, domMax]
        let yMin = 0;
        let yMax = 0;
        const samples = 64;
        const samplePoints: Array<{ x: number; y: number }> = [];
        for (let i = 0; i <= samples; i++) {
          const x = domMin + (i / samples) * (domMax - domMin);
          const y = spec.fn(x);
          if (Number.isFinite(y)) {
            samplePoints.push({ x, y });
            if (y < yMin) yMin = y;
            if (y > yMax) yMax = y;
          }
        }
        const yPad = Math.max(0.4, (yMax - yMin) * 0.18);
        const plotYMin = yMin - yPad;
        const plotYMax = yMax + yPad;

        const mapX = (x: number) =>
          76 + ((x - domMin) / Math.max(0.001, domMax - domMin)) * 492;
        const mapY = (y: number) =>
          154 - ((y - plotYMin) / Math.max(0.001, plotYMax - plotYMin)) * 130;

        const axisY = clamp(mapY(0), 24, 154);
        const curvePath = samplePoints
          .map(
            (pt, idx) =>
              `${idx === 0 ? "M" : "L"} ${mapX(pt.x).toFixed(1)} ${mapY(pt.y).toFixed(1)}`
          )
          .join(" ");

        // Build separate positive & negative shaded paths over [lo, hi]
        const posPolys: string[] = [];
        const negPolys: string[] = [];
        const shadeSteps = 48;
        if (hi - lo > 1e-4) {
          for (let i = 0; i < shadeSteps; i++) {
            const x0 = lo + (i / shadeSteps) * (hi - lo);
            const x1 = lo + ((i + 1) / shadeSteps) * (hi - lo);
            const y0 = spec.fn(x0);
            const y1 = spec.fn(x1);
            if (!Number.isFinite(y0) || !Number.isFinite(y1)) continue;
            const px0 = mapX(x0).toFixed(1);
            const px1 = mapX(x1).toFixed(1);
            const py0 = mapY(y0).toFixed(1);
            const py1 = mapY(y1).toFixed(1);
            const ay = axisY.toFixed(1);
            const poly = `M ${px0} ${ay} L ${px0} ${py0} L ${px1} ${py1} L ${px1} ${ay} Z`;
            if ((y0 + y1) / 2 >= 0) posPolys.push(poly);
            else negPolys.push(poly);
          }
        }

        const isSignedDifferent = Math.abs(signed - area) > 1e-3;
        const readoutStr = isSignedDifferent
          ? `$\\int = ${fmtNum(signed, 3)},\; \\text{Area} = ${fmtNum(area, 3)}$`
          : `$\\int_{${fmtNum(lo, 2)}}^{${fmtNum(hi, 2)}} = ${fmtNum(signed, 3)}$`;

        return {
          title: spec.parsed
            ? `Definite Integral: f(x) = ${spec.exprLabel}`
            : `Integral Demo (f(x) = ${spec.exprLabel} — Not synced to prompt)`,
          labelA: "Lower $a$",
          displayA: fmtNum(lo, 2),
          labelB: "Upper $b$",
          displayB: fmtNum(hi, 2),
          labelC: "",
          displayC: "",
          readout: readoutStr,
          svg: (
            <svg
              viewBox="0 0 640 180"
              className="mx-auto h-auto max-h-[172px] w-full select-none"
            >
              {/* x-axis at y=0 */}
              <line
                x1="70"
                y1={axisY}
                x2="574"
                y2={axisY}
                stroke="rgba(255,255,255,0.28)"
                strokeWidth="1.2"
              />
              {/* y-axis if 0 is in domain */}
              {domMin <= 0 && domMax >= 0 && (
                <line
                  x1={mapX(0)}
                  y1="20"
                  x2={mapX(0)}
                  y2="160"
                  stroke="rgba(255,255,255,0.2)"
                  strokeWidth="1.1"
                />
              )}

              {/* Positive shading (indigo) and Negative shading (rose) */}
              {posPolys.map((d, idx) => (
                <path key={`p-${idx}`} d={d} fill="rgba(129, 140, 248, 0.28)" />
              ))}
              {negPolys.map((d, idx) => (
                <path key={`n-${idx}`} d={d} fill="rgba(251, 113, 133, 0.28)" />
              ))}

              {/* Function curve */}
              <path
                d={curvePath}
                fill="none"
                stroke="#818CF8"
                strokeWidth="2.2"
              />

              {/* Bounds a and b */}
              <line
                x1={mapX(lo)}
                y1={axisY}
                x2={mapX(lo)}
                y2={mapY(spec.fn(lo))}
                stroke="#6EE7B7"
                strokeDasharray="4 3"
                strokeWidth="1.3"
              />
              <line
                x1={mapX(hi)}
                y1={axisY}
                x2={mapX(hi)}
                y2={mapY(spec.fn(hi))}
                stroke="#6EE7B7"
                strokeDasharray="4 3"
                strokeWidth="1.3"
              />
              <text
                x={mapX(lo)}
                y="172"
                textAnchor="middle"
                fill="#6EE7B7"
                fontSize="10.5"
              >
                a = {fmtNum(lo, 2)}
              </text>
              <text
                x={mapX(hi)}
                y="172"
                textAnchor="middle"
                fill="#6EE7B7"
                fontSize="10.5"
              >
                b = {fmtNum(hi, 2)}
              </text>
            </svg>
          ),
        };
      }

      case "kinetics": {
        const k = fromPct(paramA, 0.06, 0.5);
        const t = fromPct(paramB, 1.0, 14.0);
        const remPct = 100 * Math.exp(-k * t);
        const tHalf = Math.LN2 / k;

        const mapX = (val: number) => 84 + (val / 15) * 476;
        const mapY = (pct: number) => 150 - (pct / 100) * 124;
        const pathParts: string[] = [];
        for (let i = 0; i <= 48; i++) {
          const xi = (i / 48) * 15;
          const yi = 100 * Math.exp(-k * xi);
          pathParts.push(
            `${i === 0 ? "M" : "L"} ${mapX(xi).toFixed(1)} ${mapY(yi).toFixed(1)}`
          );
        }

        return {
          title: "First-Order Concentration Decay",
          labelA: "Rate $k$",
          displayA: `${k.toFixed(2)} s⁻¹`,
          labelB: "Time $t$",
          displayB: `${t.toFixed(1)} s`,
          labelC: "",
          displayC: "",
          readout: `$[R] = ${remPct.toFixed(1)}\\%$`,
          svg: (
            <svg
              viewBox="0 0 640 176"
              className="mx-auto h-auto max-h-[168px] w-full select-none"
            >
              <line
                x1="84"
                y1="150"
                x2="564"
                y2="150"
                stroke="rgba(255,255,255,0.22)"
                strokeWidth="1.15"
              />
              <line
                x1="84"
                y1="22"
                x2="84"
                y2="150"
                stroke="rgba(255,255,255,0.22)"
                strokeWidth="1.15"
              />
              <path
                d={pathParts.join(" ")}
                fill="none"
                stroke="#6EE7B7"
                strokeWidth="2"
              />
              {tHalf <= 15 && (
                <>
                  <line
                    x1={mapX(tHalf)}
                    y1="150"
                    x2={mapX(tHalf)}
                    y2={mapY(50)}
                    stroke="#3F3F46"
                    strokeDasharray="4 4"
                    strokeWidth="1"
                  />
                  <text
                    x={mapX(tHalf)}
                    y="166"
                    textAnchor="middle"
                    fill="#71717A"
                    fontSize="10"
                  >
                    t½={tHalf.toFixed(1)}s
                  </text>
                </>
              )}
              <circle
                cx={mapX(t)}
                cy={mapY(remPct)}
                r="4.5"
                fill="#F4F4F0"
                stroke="#818CF8"
                strokeWidth="2"
              />
            </svg>
          ),
        };
      }

      case "blood_flow": {
        // D09: Dedicated Double Circulation Pathway (Chambers, Lungs, Body)
        const stageIdx = Math.min(3, Math.floor((paramA / 100) * 4));
        const stageNames = [
          "1. Body → Right Atrium → Right Ventricle (Deoxygenated)",
          "2. Right Ventricle → Pulmonary Artery → Lungs (Oxygenation)",
          "3. Lungs → Pulmonary Vein → Left Atrium → Left Ventricle",
          "4. Left Ventricle → Aorta → Body Tissues (Oxygenated)",
        ];
        const isPulmonary = stageIdx === 1 || stageIdx === 2;

        return {
          title: "Human Double Circulation Pathway",
          labelA: "Flow Stage",
          displayA: `Step ${stageIdx + 1} / 4`,
          labelB: "",
          displayB: "",
          labelC: "",
          displayC: "",
          readout: isPulmonary ? "Pulmonary Circuit" : "Systemic Circuit",
          svg: (
            <svg
              viewBox="0 0 640 186"
              className="mx-auto h-auto max-h-[176px] w-full select-none"
            >
              <defs>
                <marker
                  id="arr-deoxy"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto"
                >
                  <path d="M 1 2 L 9 5 L 1 8 z" fill="#818CF8" />
                </marker>
                <marker
                  id="arr-oxy"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto"
                >
                  <path d="M 1 2 L 9 5 L 1 8 z" fill="#FB7185" />
                </marker>
              </defs>

              {/* Lungs (Top) */}
              <rect
                x="245"
                y="10"
                width="150"
                height="32"
                rx="10"
                fill="rgba(110, 231, 183, 0.14)"
                stroke="#6EE7B7"
                strokeWidth={stageIdx === 1 || stageIdx === 2 ? "2.2" : "1.2"}
              />
              <text
                x="320"
                y="30"
                textAnchor="middle"
                fill="#6EE7B7"
                fontSize="11.5"
                fontWeight="700"
              >
                Lungs (O₂ Exchange)
              </text>

              {/* Heart 4-chamber schematic (Center) */}
              <rect
                x="220"
                y="62"
                width="96"
                height="32"
                rx="6"
                fill="rgba(129, 140, 248, 0.16)"
                stroke="#818CF8"
                strokeWidth={stageIdx === 0 ? "2.2" : "1.2"}
              />
              <text
                x="268"
                y="82"
                textAnchor="middle"
                fill="#C7D2FE"
                fontSize="10.5"
                fontWeight="700"
              >
                Right Atrium
              </text>

              <rect
                x="220"
                y="98"
                width="96"
                height="32"
                rx="6"
                fill="rgba(129, 140, 248, 0.22)"
                stroke="#818CF8"
                strokeWidth={stageIdx === 1 ? "2.2" : "1.2"}
              />
              <text
                x="268"
                y="118"
                textAnchor="middle"
                fill="#C7D2FE"
                fontSize="10.5"
                fontWeight="700"
              >
                Right Ventricle
              </text>

              <rect
                x="324"
                y="62"
                width="96"
                height="32"
                rx="6"
                fill="rgba(251, 113, 133, 0.16)"
                stroke="#FB7185"
                strokeWidth={stageIdx === 2 ? "2.2" : "1.2"}
              />
              <text
                x="372"
                y="82"
                textAnchor="middle"
                fill="#FECDD3"
                fontSize="10.5"
                fontWeight="700"
              >
                Left Atrium
              </text>

              <rect
                x="324"
                y="98"
                width="96"
                height="32"
                rx="6"
                fill="rgba(251, 113, 133, 0.22)"
                stroke="#FB7185"
                strokeWidth={stageIdx === 3 ? "2.2" : "1.2"}
              />
              <text
                x="372"
                y="118"
                textAnchor="middle"
                fill="#FECDD3"
                fontSize="10.5"
                fontWeight="700"
              >
                Left Ventricle
              </text>

              {/* Body Tissues (Bottom) */}
              <rect
                x="245"
                y="148"
                width="150"
                height="30"
                rx="10"
                fill="rgba(244, 244, 240, 0.08)"
                stroke="#A1A1AA"
                strokeWidth={stageIdx === 0 || stageIdx === 3 ? "2" : "1.2"}
              />
              <text
                x="320"
                y="167"
                textAnchor="middle"
                fill="#F4F4F0"
                fontSize="11.5"
                fontWeight="700"
              >
                Body Tissues
              </text>

              {/* Directed vessels */}
              {/* Body -> RA (Vena Cava) */}
              <path
                d="M 245 163 L 130 163 L 130 78 L 216 78"
                fill="none"
                stroke="#818CF8"
                strokeWidth={stageIdx === 0 ? "2.6" : "1.5"}
                markerEnd="url(#arr-deoxy)"
              />
              <text x="122" y="124" textAnchor="end" fill="#818CF8" fontSize="10">
                Vena Cava (Deoxy)
              </text>

              {/* RV -> Lungs (Pulmonary Artery) */}
              <path
                d="M 220 114 L 176 114 L 176 26 L 241 26"
                fill="none"
                stroke="#818CF8"
                strokeWidth={stageIdx === 1 ? "2.6" : "1.5"}
                markerEnd="url(#arr-deoxy)"
              />
              <text x="170" y="50" textAnchor="end" fill="#C7D2FE" fontSize="10">
                Pulmonary Artery
              </text>

              {/* Lungs -> LA (Pulmonary Vein) */}
              <path
                d="M 395 26 L 464 26 L 464 78 L 424 78"
                fill="none"
                stroke="#FB7185"
                strokeWidth={stageIdx === 2 ? "2.6" : "1.5"}
                markerEnd="url(#arr-oxy)"
              />
              <text x="472" y="50" fill="#FECDD3" fontSize="10">
                Pulmonary Vein
              </text>

              {/* LV -> Body (Aorta) */}
              <path
                d="M 420 114 L 510 114 L 510 163 L 399 163"
                fill="none"
                stroke="#FB7185"
                strokeWidth={stageIdx === 3 ? "2.6" : "1.5"}
                markerEnd="url(#arr-oxy)"
              />
              <text x="518" y="142" fill="#FB7185" fontSize="10">
                Aorta (Oxy)
              </text>

              <text
                x="320"
                y="184"
                textAnchor="middle"
                fill="#A1A1AA"
                fontSize="9.5"
              >
                {stageNames[stageIdx]}
              </text>
            </svg>
          ),
        };
      }

      case "cardiac_rhythm": {
        const hr = fromPct(paramA, 55, 130);
        const sv = fromPct(paramB, 50, 95);
        const co = (hr * sv) / 1000;
        const cycles = Math.max(2, Math.round(hr / 28));
        const segW = 480 / cycles;
        const amp = 38 + (sv - 50) * 0.45;
        const parts: string[] = [];
        for (let c = 0; c < cycles; c++) {
          const sx = 80 + c * segW;
          parts.push(
            `${c === 0 ? "M" : "L"} ${sx.toFixed(1)} 96`,
            `L ${(sx + segW * 0.25).toFixed(1)} 96`,
            `L ${(sx + segW * 0.34).toFixed(1)} ${(96 - amp * 0.2).toFixed(1)}`,
            `L ${(sx + segW * 0.42).toFixed(1)} 96`,
            `L ${(sx + segW * 0.48).toFixed(1)} ${(96 + amp * 0.24).toFixed(1)}`,
            `L ${(sx + segW * 0.54).toFixed(1)} ${(96 - amp).toFixed(1)}`,
            `L ${(sx + segW * 0.6).toFixed(1)} ${(96 + amp * 0.35).toFixed(1)}`,
            `L ${(sx + segW * 0.68).toFixed(1)} 96`,
            `L ${(sx + segW).toFixed(1)} 96`
          );
        }

        return {
          title: "Cardiac Output & ECG Rhythm",
          labelA: "Heart Rate",
          displayA: `${hr.toFixed(0)} bpm`,
          labelB: "Stroke Vol.",
          displayB: `${sv.toFixed(0)} mL`,
          labelC: "",
          displayC: "",
          readout: `$CO = ${co.toFixed(2)}\\text{ L/min}$`,
          svg: (
            <svg
              viewBox="0 0 640 168"
              className="mx-auto h-auto max-h-[160px] w-full select-none"
            >
              <line
                x1="72"
                y1="96"
                x2="568"
                y2="96"
                stroke="rgba(255,255,255,0.08)"
                strokeWidth="1"
              />
              <path
                d={parts.join(" ")}
                fill="none"
                stroke="#6EE7B7"
                strokeWidth="1.9"
              />
            </svg>
          ),
        };
      }

      case "circuit": {
        // D01: Explicit Parallel, Series, and Single-Resistor Topologies
        const spec = parseCircuitSpec(fullText);
        const v = fromPct(paramA, 1, 60);
        const r1 = fromPct(paramB, 1, 50);
        const r2 = fromPct(paramC, 1, 50);

        if (spec.topology === "parallel") {
          const req = (r1 * r2) / (r1 + r2);
          const i1 = v / r1;
          const i2 = v / r2;
          const iTot = i1 + i2;

          return {
            title: "Parallel Resistors Circuit",
            labelA: "Voltage $V$",
            displayA: `${fmtNum(v, 1)} V`,
            labelB: "Branch $R_1$",
            displayB: `${fmtNum(r1, 1)} Ω`,
            labelC: "Branch $R_2$",
            displayC: `${fmtNum(r2, 1)} Ω`,
            readout: `$R_{eq} = ${fmtNum(req, 2)}\\,\\Omega,\\; I = ${fmtNum(iTot, 2)}\\text{ A}$`,
            svg: (
              <svg
                viewBox="0 0 640 182"
                className="mx-auto h-auto max-h-[172px] w-full select-none"
              >
                <defs>
                  <marker
                    id="arr-ckt-par"
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto"
                  >
                    <path d="M 1 2 L 9 5 L 1 8 z" fill="#6EE7B7" />
                  </marker>
                </defs>

                {/* Supply loop & parallel rails */}
                <path
                  d="M 110 42 L 195 42 L 195 122 M 485 42 L 485 154 L 110 154 L 110 110 M 110 86 L 110 42"
                  fill="none"
                  stroke="#E4E4E7"
                  strokeWidth="1.4"
                />
                {/* Top branch (R1) */}
                <path
                  d="M 195 42 L 290 42 L 298 32 L 310 52 L 322 32 L 334 52 L 346 32 L 358 52 L 366 42 L 485 42"
                  fill="none"
                  stroke="#E4E4E7"
                  strokeWidth="1.4"
                />
                {/* Bottom branch (R2) */}
                <path
                  d="M 195 122 L 290 122 L 298 112 L 310 132 L 322 112 L 334 132 L 346 112 L 358 132 L 366 122 L 485 122"
                  fill="none"
                  stroke="#E4E4E7"
                  strokeWidth="1.4"
                />

                {/* Junction nodes */}
                <circle cx="195" cy="42" r="3.5" fill="#F4F4F0" />
                <circle cx="195" cy="122" r="3.5" fill="#F4F4F0" />
                <circle cx="485" cy="42" r="3.5" fill="#F4F4F0" />
                <circle cx="485" cy="122" r="3.5" fill="#F4F4F0" />

                {/* Battery */}
                <line
                  x1="92"
                  y1="86"
                  x2="128"
                  y2="86"
                  stroke="#818CF8"
                  strokeWidth="2.4"
                />
                <line
                  x1="100"
                  y1="110"
                  x2="120"
                  y2="110"
                  stroke="#818CF8"
                  strokeWidth="1.6"
                />
                <text x="82" y="102" textAnchor="end" fill="#818CF8" fontSize="11.5">
                  {fmtNum(v, 1)} V
                </text>

                {/* Total current arrow */}
                <line
                  x1="128"
                  y1="42"
                  x2="174"
                  y2="42"
                  stroke="#6EE7B7"
                  strokeWidth="1.8"
                  markerEnd="url(#arr-ckt-par)"
                />
                <text x="150" y="32" textAnchor="middle" fill="#6EE7B7" fontSize="10.5">
                  I = {fmtNum(iTot, 2)} A
                </text>

                {/* Branch current arrows & labels */}
                <line
                  x1="215"
                  y1="42"
                  x2="262"
                  y2="42"
                  stroke="#6EE7B7"
                  strokeWidth="1.6"
                  markerEnd="url(#arr-ckt-par)"
                />
                <line
                  x1="215"
                  y1="122"
                  x2="262"
                  y2="122"
                  stroke="#6EE7B7"
                  strokeWidth="1.6"
                  markerEnd="url(#arr-ckt-par)"
                />

                <text x="328" y="23" textAnchor="middle" fill="#F4F4F0" fontSize="11">
                  R₁ = {fmtNum(r1, 1)} Ω
                </text>
                <text x="425" y="34" textAnchor="middle" fill="#6EE7B7" fontSize="10.5">
                  I₁ = {fmtNum(i1, 2)} A
                </text>

                <text x="328" y="103" textAnchor="middle" fill="#F4F4F0" fontSize="11">
                  R₂ = {fmtNum(r2, 1)} Ω
                </text>
                <text x="425" y="114" textAnchor="middle" fill="#6EE7B7" fontSize="10.5">
                  I₂ = {fmtNum(i2, 2)} A
                </text>
              </svg>
            ),
          };
        }

        if (spec.topology === "series") {
          const req = r1 + r2;
          const iTot = v / req;
          const v1 = iTot * r1;
          const v2 = iTot * r2;

          return {
            title: "Series Resistors Circuit",
            labelA: "Voltage $V$",
            displayA: `${fmtNum(v, 1)} V`,
            labelB: "Resistor $R_1$",
            displayB: `${fmtNum(r1, 1)} Ω`,
            labelC: "Resistor $R_2$",
            displayC: `${fmtNum(r2, 1)} Ω`,
            readout: `$R_{eq} = ${fmtNum(req, 1)}\\,\\Omega,\\; I = ${fmtNum(iTot, 2)}\\text{ A}$`,
            svg: (
              <svg
                viewBox="0 0 640 176"
                className="mx-auto h-auto max-h-[166px] w-full select-none"
              >
                <defs>
                  <marker
                    id="arr-ckt-ser"
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto"
                  >
                    <path d="M 1 2 L 9 5 L 1 8 z" fill="#6EE7B7" />
                  </marker>
                </defs>

                <path
                  d="M 120 48 L 210 48 L 218 37 L 230 59 L 242 37 L 254 59 L 266 37 L 278 59 L 286 48 L 360 48 L 368 37 L 380 59 L 392 37 L 404 59 L 416 37 L 428 59 L 436 48 L 520 48 L 520 140 L 120 140 L 120 106 M 120 84 L 120 48"
                  fill="none"
                  stroke="#E4E4E7"
                  strokeWidth="1.4"
                />
                <line
                  x1="102"
                  y1="84"
                  x2="138"
                  y2="84"
                  stroke="#818CF8"
                  strokeWidth="2.4"
                />
                <line
                  x1="110"
                  y1="106"
                  x2="130"
                  y2="106"
                  stroke="#818CF8"
                  strokeWidth="1.6"
                />
                <line
                  x1="142"
                  y1="48"
                  x2="188"
                  y2="48"
                  stroke="#6EE7B7"
                  strokeWidth="1.8"
                  markerEnd="url(#arr-ckt-ser)"
                />
                <text x="92" y="99" textAnchor="end" fill="#818CF8" fontSize="11.5">
                  {fmtNum(v, 1)} V
                </text>
                <text x="165" y="38" textAnchor="middle" fill="#6EE7B7" fontSize="10.5">
                  I = {fmtNum(iTot, 2)} A
                </text>
                <text x="248" y="28" textAnchor="middle" fill="#F4F4F0" fontSize="11">
                  R₁ = {fmtNum(r1, 1)} Ω
                </text>
                <text x="248" y="76" textAnchor="middle" fill="#A1A1AA" fontSize="10">
                  V₁ = {fmtNum(v1, 1)} V
                </text>
                <text x="398" y="28" textAnchor="middle" fill="#F4F4F0" fontSize="11">
                  R₂ = {fmtNum(r2, 1)} Ω
                </text>
                <text x="398" y="76" textAnchor="middle" fill="#A1A1AA" fontSize="10">
                  V₂ = {fmtNum(v2, 1)} V
                </text>
              </svg>
            ),
          };
        }

        const iVal = v / r1;
        return {
          title: "Ohm's Law Circuit (Single Resistor)",
          labelA: "Voltage $V$",
          displayA: `${fmtNum(v, 1)} V`,
          labelB: "Resistance $R$",
          displayB: `${fmtNum(r1, 1)} Ω`,
          labelC: "",
          displayC: "",
          readout: `$I = ${fmtNum(iVal, 2)}\\text{ A}$`,
          svg: (
            <svg
              viewBox="0 0 640 172"
              className="mx-auto h-auto max-h-[164px] w-full select-none"
            >
              <defs>
                <marker
                  id="arrow-current"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto"
                >
                  <path d="M 1 2 L 9 5 L 1 8 z" fill="#6EE7B7" />
                </marker>
              </defs>

              <path
                d="M 160 44 L 265 44 L 275 33 L 290 55 L 305 33 L 320 55 L 335 33 L 350 55 L 360 44 L 480 44 L 480 138 L 160 138 L 160 102 M 160 82 L 160 44"
                fill="none"
                stroke="#E4E4E7"
                strokeWidth="1.35"
              />
              <line
                x1="142"
                y1="82"
                x2="178"
                y2="82"
                stroke="#818CF8"
                strokeWidth="2.2"
              />
              <line
                x1="150"
                y1="102"
                x2="170"
                y2="102"
                stroke="#818CF8"
                strokeWidth="1.5"
              />
              <line
                x1="395"
                y1="44"
                x2="440"
                y2="44"
                stroke="#6EE7B7"
                strokeWidth="1.8"
                markerEnd="url(#arrow-current)"
              />

              <text
                x="128"
                y="96"
                textAnchor="end"
                fill="#818CF8"
                fontSize="11.5"
              >
                {fmtNum(v, 1)} V
              </text>
              <text
                x="315"
                y="24"
                textAnchor="middle"
                fill="#A1A1AA"
                fontSize="11.5"
              >
                R = {fmtNum(r1, 1)} Ω
              </text>
              <text
                x="418"
                y="34"
                textAnchor="middle"
                fill="#6EE7B7"
                fontSize="11.5"
              >
                I = {fmtNum(iVal, 2)} A
              </text>
            </svg>
          ),
        };
      }

      case "ellipse_opt": {
        let a = 5;
        let b = 4;
        const std =
          /\\frac\s*\{\s*x\^2\s*\}\s*\{\s*(\d+(?:\.\d+)?)\s*\}\s*\+\s*\\frac\s*\{\s*y\^2\s*\}\s*\{\s*(\d+(?:\.\d+)?)\s*\}/i.exec(
            fullText
          ) ||
          /x\^2\s*\/\s*(\d+(?:\.\d+)?)\s*\+\s*y\^2\s*\/\s*(\d+(?:\.\d+)?)/i.exec(
            fullText
          );
        if (std) {
          const a2 = Number(std[1]);
          const b2 = Number(std[2]);
          if (a2 > 0 && b2 > 0) {
            a = Math.sqrt(a2);
            b = Math.sqrt(b2);
          }
        }
        const deg = fromPct(paramA, 5, 85);
        const rad = (deg * Math.PI) / 180;
        const area = 2 * a * b * Math.sin(2 * rad);
        const maxArea = 2 * a * b;
        const cx = 320;
        const cy = 88;
        const rx = 155;
        const ry = clamp(Math.round((rx * b) / a), 56, 72);
        const halfW = rx * Math.cos(rad);
        const halfH = ry * Math.sin(rad);
        return {
          title: seed.synced
            ? `Inscribed Rectangle in Ellipse (a=${fmtNum(a, 1)}, b=${fmtNum(b, 1)})`
            : "Inscribed Rectangle in Ellipse (Demo: a=5, b=4)",
          labelA: "Angle $\\theta$",
          displayA: deg.toFixed(0) + "°",
          labelB: "",
          displayB: "",
          labelC: "",
          displayC: "",
          readout:
            "$A = " +
            area.toFixed(2) +
            "$ (max $" +
            maxArea.toFixed(0) +
            "$)",
          svg: (
            <svg
              viewBox="0 0 640 176"
              className="mx-auto h-auto max-h-[168px] w-full select-none"
            >
              <line
                x1="120"
                y1={cy}
                x2="520"
                y2={cy}
                stroke="rgba(255,255,255,0.16)"
                strokeWidth="1"
              />
              <line
                x1={cx}
                y1="10"
                x2={cx}
                y2="166"
                stroke="rgba(255,255,255,0.16)"
                strokeWidth="1"
              />
              <ellipse
                cx={cx}
                cy={cy}
                rx={rx}
                ry={ry}
                fill="rgba(129, 140, 248, 0.08)"
                stroke="#818CF8"
                strokeWidth="2"
              />
              <rect
                x={cx - halfW}
                y={cy - halfH}
                width={halfW * 2}
                height={halfH * 2}
                fill="rgba(110, 231, 183, 0.16)"
                stroke="#6EE7B7"
                strokeWidth="1.8"
              />
              <circle cx={cx + halfW} cy={cy - halfH} r="4" fill="#6EE7B7" />
              <text
                x={cx + halfW + 8}
                y={cy - halfH - 6}
                fill="#D4D4D8"
                fontSize="11"
              >
                ({fmtNum(a, 1)} cos θ, {fmtNum(b, 1)} sin θ)
              </text>
            </svg>
          ),
        };
      }

      case "parabola_rect": {
        const { a, b } = parseParabolaParams(fullText);
        const xMax = Math.sqrt(a / b);
        const xOpt = Math.sqrt(a / (3 * b));
        const x = fromPct(paramA, 0.08 * xMax, 0.95 * xMax);
        const y = Math.max(0, a - b * x * x);
        const area = 2 * x * y;
        const maxArea = 2 * xOpt * (a - b * xOpt * xOpt);

        const cx = 320;
        const axisY = 152;
        const topY = 22;
        const heightPx = axisY - topY;
        const halfSpanPx = 190;

        const pts: string[] = [];
        for (let i = -28; i <= 28; i++) {
          const t = i / 28;
          const px = cx + t * halfSpanPx;
          const py = axisY - (1 - t * t) * heightPx;
          pts.push(`${px.toFixed(1)},${py.toFixed(1)}`);
        }

        const tCur = clamp(x / xMax, 0.05, 0.96);
        const halfW = tCur * halfSpanPx;
        const rectH = clamp((y / a) * heightPx, 6, heightPx);

        const aStr = fmtNum(a, 1);
        const bPrefix = b === 1 ? "" : fmtNum(b, 1);
        const eqLabel = `y = ${aStr} - ${bPrefix}x²`;
        const rootLabel = Number.isInteger(xMax)
          ? String(xMax)
          : `√${fmtNum(a / b, 1)}`;

        return {
          title: `Inscribed Rectangle under Parabola (${eqLabel})`,
          labelA: "Half-width $x$",
          displayA: `${x.toFixed(2)} (w=${(2 * x).toFixed(1)})`,
          labelB: "",
          displayB: "",
          labelC: "",
          displayC: "",
          readout: `$A = ${area.toFixed(2)}$ (max $${maxArea.toFixed(2)}$)`,
          svg: (
            <svg
              viewBox="0 0 640 182"
              className="mx-auto h-auto max-h-[176px] w-full select-none"
            >
              <line
                x1="96"
                y1={axisY}
                x2="544"
                y2={axisY}
                stroke="rgba(255,255,255,0.22)"
                strokeWidth="1.2"
              />
              <line
                x1={cx}
                y1="12"
                x2={cx}
                y2={axisY + 14}
                stroke="rgba(255,255,255,0.18)"
                strokeDasharray="4 4"
                strokeWidth="1.1"
              />

              <polygon
                points={`${cx - halfSpanPx},${axisY} ${pts.join(" ")} ${cx + halfSpanPx},${axisY}`}
                fill="rgba(129, 140, 248, 0.08)"
              />

              <rect
                x={cx - halfW}
                y={axisY - rectH}
                width={halfW * 2}
                height={rectH}
                fill="rgba(110, 231, 183, 0.16)"
                stroke="#6EE7B7"
                strokeWidth="2"
              />

              <polyline
                points={pts.join(" ")}
                fill="none"
                stroke="#818CF8"
                strokeWidth="2.2"
              />

              <circle cx={cx} cy={topY} r="3.5" fill="#818CF8" />
              <circle cx={cx + halfW} cy={axisY - rectH} r="4.5" fill="#6EE7B7" />
              <circle cx={cx - halfW} cy={axisY - rectH} r="3.5" fill="#6EE7B7" />

              <text x={cx + 8} y={topY + 4} fill="#C7D2FE" fontSize="10.5">
                (0, {aStr})
              </text>
              <text
                x={Math.min(520, cx + halfW + 9)}
                y={Math.max(26, axisY - rectH - 5)}
                fill="#6EE7B7"
                fontSize="11"
              >
                P({x.toFixed(1)}, {y.toFixed(1)})
              </text>
              <text
                x={cx}
                y={Math.min(axisY - 8, axisY - rectH + 16)}
                textAnchor="middle"
                fill="#F4F4F0"
                fontSize="10.5"
              >
                Width = 2x = {(2 * x).toFixed(1)}
              </text>
              <text
                x={cx - halfSpanPx}
                y={axisY + 15}
                textAnchor="middle"
                fill="#71717A"
                fontSize="10"
              >
                (-{rootLabel}, 0)
              </text>
              <text
                x={cx + halfSpanPx}
                y={axisY + 15}
                textAnchor="middle"
                fill="#71717A"
                fontSize="10"
              >
                ({rootLabel}, 0)
              </text>
            </svg>
          ),
        };
      }

      case "none":
      default:
        return null;
    }
  }, [labKind, paramA, paramB, paramC, topicQuery, plan.givenData, seed.synced]);

  if (labKind === "none" || !config) return null;

  return (
    <section className={cn("crackly-dark-math py-1", className)}>
      <div className="mb-1 flex items-center justify-between gap-2 text-[11px] text-[#71717A]">
        <div className="flex items-center gap-2">
          <span>{config.title}</span>
          {seed.synced ? (
            <span className="rounded-full bg-[#6EE7B7]/10 px-2 py-0.5 text-[10px] text-[#6EE7B7]">
              Synced
            </span>
          ) : (
            <span className="rounded-full bg-amber-400/10 px-2 py-0.5 text-[10px] text-amber-300">
              Demo
            </span>
          )}
          {diagramFocus && (
            <span className="text-[#A1A1AA]">• {diagramFocus}</span>
          )}
        </div>
        <button
          type="button"
          onClick={() => {
            setParamA(seed.pctA);
            setParamB(seed.pctB);
            setParamC(seed.pctC);
          }}
          className="inline-flex items-center gap-1 text-[#71717A] transition hover:text-[#F4F4F0]"
          title="Reset to question values"
        >
          <RotateCcw className="h-3 w-3" />
          <span>Reset</span>
        </button>
      </div>

      <div className="mx-auto max-w-2xl">{config.svg}</div>

      <div className="mx-auto mt-2 grid max-w-xl grid-cols-1 items-center gap-4 sm:grid-cols-[1fr_auto]">
        <div className="space-y-1.5">
          <label className="grid grid-cols-[88px_1fr_92px] items-center gap-3 text-xs">
            <span className="text-[#8A8A93]">
              <MathText text={config.labelA} />
            </span>
            <input
              type="range"
              min={0}
              max={100}
              value={paramA}
              onChange={(e) => setParamA(Number(e.target.value))}
              className="crackly-hairline-slider w-full"
            />
            <span className="text-right font-mono text-[11px] text-[#D4D4D8]">
              {config.displayA}
            </span>
          </label>

          {config.labelB && (
            <label className="grid grid-cols-[88px_1fr_92px] items-center gap-3 text-xs">
              <span className="text-[#8A8A93]">
                <MathText text={config.labelB} />
              </span>
              <input
                type="range"
                min={0}
                max={100}
                value={paramB}
                onChange={(e) => setParamB(Number(e.target.value))}
                className="crackly-hairline-slider w-full"
              />
              <span className="text-right font-mono text-[11px] text-[#D4D4D8]">
                {config.displayB}
              </span>
            </label>
          )}

          {config.labelC && (
            <label className="grid grid-cols-[88px_1fr_92px] items-center gap-3 text-xs">
              <span className="text-[#8A8A93]">
                <MathText text={config.labelC} />
              </span>
              <input
                type="range"
                min={0}
                max={100}
                value={paramC}
                onChange={(e) => setParamC(Number(e.target.value))}
                className="crackly-hairline-slider w-full"
              />
              <span className="text-right font-mono text-[11px] text-[#D4D4D8]">
                {config.displayC}
              </span>
            </label>
          )}
        </div>

        <div className="text-left text-[15px] font-medium text-[#F4F4F0] sm:pl-4 sm:text-right">
          <MathText text={config.readout} />
        </div>
      </div>
    </section>
  );
}