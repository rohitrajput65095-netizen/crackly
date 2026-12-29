import type {
  LessonPlan,
  MathCheckItem,
  MathVerificationReport,
} from "@/types/lesson";

export type QaSeverity = "error" | "warning" | "info";
export type QaVerdict = "PASS" | "WARN" | "FAIL";

export type QaCategory =
  | "guard_parity"
  | "completeness"
  | "calculus_consistency"
  | "answer_derivation_sync"
  | "prose_formula_consistency"
  | "visual_diagram";

export interface QaCheckResult {
  id: string;
  category: QaCategory;
  passed: boolean;
  severity: QaSeverity;
  detail: string;
}

export interface LiveDiagramProbe {
  requested: boolean;
  httpStatus?: number;
  ok: boolean;
  model?: string | null;
  mimeType?: string | null;
  hasImageData: boolean;
  error?: string | null;
}

export interface QaGuardAdapters {
  analyzeProblem?: (input: {
    prompt: string;
    classLevel: number;
    subject: string;
    language: "hinglish" | "english" | "hindi";
  }) => {
    initialVerificationStatus: string;
    singularityRoots: number[];
    singularityReason: string | null;
    problemSpec: {
      problemType: string;
      domainInterval: string | null;
    };
  };
  validateMathSolution?: (input: {
    problemText: string;
    claimedFinalAnswer: string | null | undefined;
    stepMathLatex?: string[];
    stepText?: string[];
    stepNarrations?: string[];
    retried?: boolean;
  }) => MathVerificationReport;
  validateInscribedTriangleRectangle?: (input: {
    problemText: string;
    stepMathLatex: string[];
    stepNarrations: string[];
    claimedFinalAnswer: string | null;
  }) => {
    applicable: boolean;
    passed: boolean;
    checks: MathCheckItem[];
    warnings: string[];
  };
  validatePracticeMcq?: (mcq: {
    question: string;
    options: string[];
    answerIndex: number;
    explanation: string;
  }) => {
    valid: boolean;
    status: string;
    issues: string[];
  };
}

export interface MathQaInput {
  prompt: string;
  subject?: string;
  classLevel?: number;
  language?: "hinglish" | "english" | "hindi";
  lesson: LessonPlan;
  diagramProbe?: LiveDiagramProbe | null;
  guards?: QaGuardAdapters;
}

export interface MathQaReport {
  verdict: QaVerdict;
  score: number;
  passedCount: number;
  failedErrors: number;
  failedWarnings: number;
  checks: QaCheckResult[];
  summary: string;
  extracted: {
    optimizationSense: "max" | "min" | "both" | "none";
    objectiveCandidate: {
      varName: string;
      rawExpr: string;
    } | null;
    criticalCandidates: number[];
    claimedFinalNumbers: number[];
    requiresVisual: boolean;
  };
}

// ============================================================================
// SAFE SINGLE-VARIABLE MATH PARSER (NO eval / Function)
// ============================================================================

type ExprTok =
  | { type: "num"; value: number }
  | { type: "id"; value: string }
  | { type: "op"; value: "+" | "-" | "*" | "/" | "^" }
  | { type: "lparen" }
  | { type: "rparen" };

const MATH_FUNCS = new Set([
  "sin",
  "cos",
  "tan",
  "sec",
  "csc",
  "cot",
  "asin",
  "acos",
  "atan",
  "ln",
  "log",
  "exp",
  "sqrt",
  "abs",
]);

function replaceLatexCommand(
  input: string,
  cmd: string,
  argCount: number,
  replacer: (args: string[]) => string
): string {
  let out = input;
  const marker = `\\${cmd}`;
  let idx = out.indexOf(marker);
  let guard = 0;

  while (idx !== -1 && guard < 30) {
    guard += 1;
    let pos = idx + marker.length;
    const args: string[] = [];
    let ok = true;

    for (let a = 0; a < argCount; a++) {
      while (pos < out.length && /\s/.test(out[pos])) pos += 1;
      if (out[pos] !== "{") {
        ok = false;
        break;
      }
      let depth = 0;
      const start = pos + 1;
      while (pos < out.length) {
        if (out[pos] === "{") depth += 1;
        else if (out[pos] === "}") {
          depth -= 1;
          if (depth === 0) break;
        }
        pos += 1;
      }
      if (depth !== 0) {
        ok = false;
        break;
      }
      args.push(out.slice(start, pos));
      pos += 1;
    }

    if (!ok) {
      idx = out.indexOf(marker, idx + marker.length);
      continue;
    }
    out = out.slice(0, idx) + replacer(args) + out.slice(pos);
    idx = out.indexOf(marker);
  }

  return out;
}

function normalizeLatexExpr(raw: string): string {
  let s = raw
    .replace(/\$\$|\$/g, " ")
    .replace(/[\u2212\u2013\u2014]/g, "-")
    .replace(/[×·⋅]/g, "*")
    .replace(/÷/g, "/")
    .replace(/π/g, "\\pi")
    .replace(/θ/g, "\\theta")
    .replace(/²/g, "^2")
    .replace(/³/g, "^3")
    .replace(/√\s*\(/g, "\\sqrt(")
    .replace(/√\s*([a-zA-Z0-9.]+)/g, "\\sqrt{$1}");

  s = replaceLatexCommand(s, "dfrac", 2, ([a, b]) => `((${a})/(${b}))`);
  s = replaceLatexCommand(s, "tfrac", 2, ([a, b]) => `((${a})/(${b}))`);
  s = replaceLatexCommand(s, "frac", 2, ([a, b]) => `((${a})/(${b}))`);
  s = replaceLatexCommand(s, "sqrt", 1, ([a]) => `sqrt(${a})`);
  s = replaceLatexCommand(s, "text", 1, () => " ");
  s = replaceLatexCommand(s, "mathrm", 1, () => " ");
  s = replaceLatexCommand(s, "operatorname", 1, ([a]) => a);

  s = s
    .replace(
      /\\(?:left|right|big|Big|bigg|Bigg|,|;|!|:|quad|qquad|displaystyle)/g,
      " "
    )
    .replace(/\\(?:times|cdot)/g, "*")
    .replace(/\\div/g, "/")
    .replace(/\\pi\b/g, "pi")
    .replace(/\\theta\b/g, "theta")
    .replace(
      /\\(sin|cos|tan|sec|csc|cot|asin|acos|atan|ln|log|exp|sqrt|abs)\b/g,
      "$1"
    )
    .replace(/cosec\b/gi, "csc")
    .replace(/\{/g, "(")
    .replace(/\}/g, ")")
    .replace(/\[/g, "(")
    .replace(/\]/g, ")")
    .replace(/\|([^|]+)\|/g, "abs($1)")
    .replace(/&/g, " ")
    .trim();

  // Normalize trig powers like sin^2(x) -> (sin(x))^2
  s = s.replace(
    /\b(sin|cos|tan|sec|csc|cot)\s*\^\s*(\d+)\s*\(([^()]+)\)/gi,
    "($1($3))^$2"
  );
  // Normalize bare trig args like "sin x" or "cos 2theta"
  s = s.replace(
    /\b(sin|cos|tan)\s+(\d*\s*(?:theta|[a-zA-Z]))\b/g,
    (_m, fn: string, arg: string) => `${fn}(${arg.replace(/\s+/g, "")})`
  );

  return s.replace(/\s+/g, "");
}

function tokenizeMath(expr: string, varName: string): ExprTok[] | null {
  const raw: ExprTok[] = [];
  const target = varName.toLowerCase();
  let i = 0;

  while (i < expr.length) {
    const ch = expr[i];
    if (/[0-9.]/.test(ch)) {
      let end = i + 1;
      while (end < expr.length && /[0-9.]/.test(expr[end])) end += 1;
      const num = Number(expr.slice(i, end));
      if (!Number.isFinite(num)) return null;
      raw.push({ type: "num", value: num });
      i = end;
      continue;
    }

    if (/[a-zA-Z]/.test(ch)) {
      let end = i + 1;
      while (end < expr.length && /[a-zA-Z]/.test(expr[end])) end += 1;
      const ident = expr.slice(i, end).toLowerCase();

      if (
        ident === target ||
        ident === "pi" ||
        ident === "e" ||
        MATH_FUNCS.has(ident)
      ) {
        raw.push({ type: "id", value: ident });
      } else if (ident.startsWith("pi") && ident.slice(2) === target) {
        raw.push({ type: "id", value: "pi" });
        raw.push({ type: "id", value: target });
      } else if (
        ident.length > target.length &&
        ident.startsWith(target) &&
        MATH_FUNCS.has(ident.slice(target.length))
      ) {
        raw.push({ type: "id", value: target });
        raw.push({ type: "id", value: ident.slice(target.length) });
      } else if (
        ident.length > target.length &&
        ident.endsWith(target) &&
        MATH_FUNCS.has(ident.slice(0, -target.length))
      ) {
        raw.push({ type: "id", value: ident.slice(0, -target.length) });
        raw.push({ type: "id", value: target });
      } else {
        return null;
      }
      i = end;
      continue;
    }

    if (ch === "+" || ch === "-" || ch === "*" || ch === "/" || ch === "^") {
      raw.push({ type: "op", value: ch });
      i += 1;
      continue;
    }
    if (ch === "(") {
      raw.push({ type: "lparen" });
      i += 1;
      continue;
    }
    if (ch === ")") {
      raw.push({ type: "rparen" });
      i += 1;
      continue;
    }
    return null;
  }

  if (raw.length === 0) return null;

  const out: ExprTok[] = [];
  const endsAtom = (t: ExprTok) =>
    t.type === "num" ||
    t.type === "rparen" ||
    (t.type === "id" && !MATH_FUNCS.has(t.value));
  const startsAtom = (t: ExprTok) =>
    t.type === "num" || t.type === "lparen" || t.type === "id";

  for (const tok of raw) {
    const prev = out[out.length - 1];
    if (prev && endsAtom(prev) && startsAtom(tok)) {
      out.push({ type: "op", value: "*" });
    }
    out.push(tok);
  }
  return out;
}

function evalMathFunc(name: string, v: number): number {
  switch (name) {
    case "sin":
      return Math.sin(v);
    case "cos":
      return Math.cos(v);
    case "tan":
      return Math.abs(Math.cos(v)) < 1e-12 ? NaN : Math.tan(v);
    case "sec":
      return Math.abs(Math.cos(v)) < 1e-12 ? NaN : 1 / Math.cos(v);
    case "csc":
      return Math.abs(Math.sin(v)) < 1e-12 ? NaN : 1 / Math.sin(v);
    case "cot":
      return Math.abs(Math.sin(v)) < 1e-12 ? NaN : Math.cos(v) / Math.sin(v);
    case "asin":
      return v < -1 || v > 1 ? NaN : Math.asin(v);
    case "acos":
      return v < -1 || v > 1 ? NaN : Math.acos(v);
    case "atan":
      return Math.atan(v);
    case "ln":
    case "log":
      return v <= 0 ? NaN : Math.log(v);
    case "exp":
      return Math.exp(v);
    case "sqrt":
      return v < 0 ? NaN : Math.sqrt(v);
    case "abs":
      return Math.abs(v);
    default:
      return NaN;
  }
}

function compileSingleVar(
  rawExpr: string,
  varName: string
): ((x: number) => number) | null {
  const norm = normalizeLatexExpr(rawExpr);
  if (!norm) return null;
  const tokens = tokenizeMath(norm, varName);
  if (!tokens) return null;

  const target = varName.toLowerCase();
  const fn = (x: number): number => {
    let pos = 0;

    const parseExpr = (): number => {
      let left = parseTerm();
      while (pos < tokens.length) {
        const t = tokens[pos];
        if (t.type === "op" && (t.value === "+" || t.value === "-")) {
          pos += 1;
          const right = parseTerm();
          left = t.value === "+" ? left + right : left - right;
        } else {
          break;
        }
      }
      return left;
    };

    const parseTerm = (): number => {
      let left = parseUnary();
      while (pos < tokens.length) {
        const t = tokens[pos];
        if (t.type === "op" && (t.value === "*" || t.value === "/")) {
          pos += 1;
          const right = parseUnary();
          if (t.value === "/") {
            if (Math.abs(right) < 1e-13) return NaN;
            left /= right;
          } else {
            left *= right;
          }
        } else {
          break;
        }
      }
      return left;
    };

    const parseUnary = (): number => {
      const t = tokens[pos];
      if (t && t.type === "op" && (t.value === "+" || t.value === "-")) {
        pos += 1;
        const val = parseUnary();
        return t.value === "-" ? -val : val;
      }
      return parsePower();
    };

    const parsePower = (): number => {
      const base = parsePrimary();
      const t = tokens[pos];
      if (t && t.type === "op" && t.value === "^") {
        pos += 1;
        const exp = parseUnary();
        return Math.pow(base, exp);
      }
      return base;
    };

    const parsePrimary = (): number => {
      const t = tokens[pos];
      if (!t) return NaN;
      if (t.type === "num") {
        pos += 1;
        return t.value;
      }
      if (t.type === "id") {
        pos += 1;
        if (t.value === target) return x;
        if (t.value === "pi") return Math.PI;
        if (t.value === "e") return Math.E;
        if (MATH_FUNCS.has(t.value)) {
          const arg = parsePrimary();
          return evalMathFunc(t.value, arg);
        }
        return NaN;
      }
      if (t.type === "lparen") {
        pos += 1;
        const val = parseExpr();
        if (tokens[pos]?.type === "rparen") pos += 1;
        return val;
      }
      return NaN;
    };

    const res = parseExpr();
    if (pos !== tokens.length || !Number.isFinite(res)) return NaN;
    return res;
  };

  const probes = [0.35, 0.75, 1.4, 2.2, 3.1, 5.2];
  return probes.some((p) => Number.isFinite(fn(p))) ? fn : null;
}

function evalConstExpr(raw: string): number | null {
  const fn = compileSingleVar(raw, "__k__");
  if (!fn) return null;
  const v = fn(0);
  return Number.isFinite(v) ? v : null;
}

function approxEq(a: number, b: number, relTol = 2e-2): boolean {
  const scale = Math.max(1, Math.abs(a), Math.abs(b));
  return Math.abs(a - b) <= relTol * scale;
}

function numericalDeriv1(fn: (x: number) => number, x: number): number | null {
  const h = Math.max(1e-5, Math.abs(x) * 1e-5);
  const f1 = fn(x + h);
  const f_1 = fn(x - h);
  const f2 = fn(x + 2 * h);
  const f_2 = fn(x - 2 * h);
  if (
    !Number.isFinite(f1) ||
    !Number.isFinite(f_1) ||
    !Number.isFinite(f2) ||
    !Number.isFinite(f_2)
  ) {
    return null;
  }
  const d = (-f2 + 8 * f1 - 8 * f_1 + f_2) / (12 * h);
  return Number.isFinite(d) ? d : null;
}

function numericalDeriv2(fn: (x: number) => number, x: number): number | null {
  const h = Math.max(1e-4, Math.abs(x) * 1e-4);
  const f1 = fn(x + h);
  const f0 = fn(x);
  const f_1 = fn(x - h);
  if (!Number.isFinite(f1) || !Number.isFinite(f0) || !Number.isFinite(f_1)) {
    return null;
  }
  const d2 = (f1 - 2 * f0 + f_1) / (h * h);
  return Number.isFinite(d2) ? d2 : null;
}

// ============================================================================
// EXTRACTION HELPERS (OBJECTIVES, CRITICAL POINTS, FINAL NUMBERS, DELIMITERS)
// ============================================================================

function detectOptimizationSense(
  prompt: string
): "max" | "min" | "both" | "none" {
  const low = prompt.toLowerCase();

  // LPP (corner-point method) and 3D vector geometry (shortest distance between skew lines)
  // are NOT calculus differentiation problems.
  const isNonCalculusOpt =
    /\b(linear\s+programming|lpp|feasible\s+region|subject\s+to|corner\s+points?|skew\s+lines|shortest\s+distance\s+between|3d|three[-\s]?dimensional)\b/i.test(
      low
    );
  if (isNonCalculusOpt) return "none";

  const hasMax =
    /\b(maximi[sz]e|maximum|largest|greatest|max\s+area|max\s+volume|maximum\s+kab)\b/i.test(
      low
    );
  const hasMin =
    /\b(minimi[sz]e|minimum|smallest|least|shortest\s+distance|min\s+area|min\s+surface|minimum\s+kab)\b/i.test(
      low
    );
  if (hasMax && hasMin) return "both";
  if (hasMax) return "max";
  if (hasMin) return "min";
  return "none";
}

function promptRequiresVisualOrDiagram(prompt: string): boolean {
  return /\b(triangle|rectangle|semicircle|circle|ellipse|parabola|hyperbola|cylinder|cone|sphere|box|prism|cuboid|inscribed|circumscribed|tangent|normal|axes|x-axis|y-axis|coordinate|graph|plot|curve|area\s+bounded|area\s+enclosed|area\s+between|linear\s+programming|lpp|feasible\s+region|vector|3d|three[-\s]?dimensional|plane|skew\s+lines|shortest\s+distance)\b/i.test(
    prompt
  );
}

function hasBalancedDollarDelimiters(text: string): boolean {
  const withoutDisplay = text.replace(/\$\$/g, "");
  const singleCount = (withoutDisplay.match(/(?<!\\)\$/g) ?? []).length;
  return singleCount % 2 === 0;
}

function splitLatexBlocksToLines(blocks: string[]): string[] {
  const lines: string[] = [];
  for (const block of blocks) {
    const cleaned = block
      .replace(/\\begin\{[a-z*]+\}|\\end\{[a-z*]+\}/gi, "\n")
      .replace(/\\\\(?:\[[^\]]*\])?/g, "\n")
      .replace(/\\(?:quad|qquad)\b/g, "\n")
      .replace(/;/g, "\n");
    for (const raw of cleaned.split(/\r?\n+/)) {
      const trimmed = raw.replace(/&/g, " ").replace(/\$\$?/g, "").trim();
      if (trimmed) lines.push(trimmed);
    }
  }
  return lines;
}

interface ObjectiveCandidate {
  fnSymbol: string;
  varName: string;
  rawExpr: string;
  fn: (x: number) => number;
  isSquaredProxy: boolean;
  explicitArg: boolean;
}

function inferSingleVariableName(rawExpr: string): string | null {
  const norm = normalizeLatexExpr(rawExpr);
  if (!norm) return null;

  const vars = new Set<string>();
  const allowedSingleVars = new Set([
    "x",
    "r",
    "h",
    "a",
    "t",
    "y",
    "w",
    "b",
    "u",
  ]);

  let i = 0;
  while (i < norm.length) {
    if (/[a-zA-Z]/.test(norm[i])) {
      let end = i + 1;
      while (end < norm.length && /[a-zA-Z]/.test(norm[end])) end += 1;
      const ident = norm.slice(i, end).toLowerCase();
      i = end;

      if (ident === "pi" || ident === "e" || MATH_FUNCS.has(ident)) {
        continue;
      }
      if (ident === "theta" || ident === "pitheta") {
        vars.add("theta");
        continue;
      }
      if (
        ident.startsWith("pi") &&
        ident.length === 3 &&
        allowedSingleVars.has(ident.slice(2))
      ) {
        vars.add(ident.slice(2));
        continue;
      }
      if (ident.length === 1 && allowedSingleVars.has(ident)) {
        vars.add(ident);
        continue;
      }
      if (ident.startsWith("theta") && MATH_FUNCS.has(ident.slice(5))) {
        vars.add("theta");
        continue;
      }
      if (ident.endsWith("theta") && MATH_FUNCS.has(ident.slice(0, -5))) {
        vars.add("theta");
        continue;
      }
      if (
        ident.length > 1 &&
        allowedSingleVars.has(ident[0]) &&
        MATH_FUNCS.has(ident.slice(1))
      ) {
        vars.add(ident[0]);
        continue;
      }
      if (
        ident.length > 1 &&
        allowedSingleVars.has(ident.slice(-1)) &&
        MATH_FUNCS.has(ident.slice(0, -1))
      ) {
        vars.add(ident.slice(-1));
        continue;
      }
      return null;
    } else {
      i += 1;
    }
  }

  if (vars.size !== 1) return null;
  return Array.from(vars)[0];
}

function extractObjectiveCandidates(
  latexBlocks: string[]
): ObjectiveCandidate[] {
  const lines = splitLatexBlocksToLines(latexBlocks);
  const found: ObjectiveCandidate[] = [];
  const seen = new Set<string>();

  for (const line of lines) {
    const segments = line
      .split(
        /(?:,\s*|\s+)(?=(?:\\d?t?frac\s*\{\s*d\^?\{?2\}?\s*[A-Za-z]|d\^?\{?2\}?\s*[A-Za-z]\s*\/\s*d|[A-Za-z]\s*(?:'|\^?\s*\{?\s*\\prime\s*\}?)|\\Rightarrow|\\implies|\\therefore))/i
      )
      .map((s) => s.trim())
      .filter(Boolean);

    for (const seg of segments) {
      const eqIdx = seg.indexOf("=");
      if (eqIdx === -1) continue;

      const lhsPart = seg.slice(0, eqIdx).trim();
      if (
        /[A-Za-z]\s*(?:'|\^?\s*\{?\s*\\prime\s*\}?)|\\d?t?frac\s*\{\s*d(?:\^?\{?2\}?)?\s*[A-Za-z]|d(?:\^?\{?2\}?)?\s*[A-Za-z]\s*\/\s*d/i.test(
          lhsPart
        )
      ) {
        continue;
      }

      // Case-sensitive for single letters (A,V,S,Z,D,L,f,F) so quotient-rule helpers like v(a) or d(a) are skipped.
      const explicitFnMatch =
        /(?:^|[\s,])([AVSZDLfF]|[Aa]rea|[Vv]olume)(\s*\^\s*\{?\s*2\s*\}?)?\s*\(\s*(\\theta|θ|[a-zA-Z])\s*\)\s*=(.+)$/.exec(
          seg
        );
      const bareFnMatch = !explicitFnMatch
        ? /(?:^|[\s,])([AVSZDL]|[Aa]rea|[Vv]olume)(\s*\^\s*\{?\s*2\s*\}?)?\s*=(.+)$/.exec(
            seg
          )
        : null;

      if (!explicitFnMatch && !bareFnMatch) continue;

      const rawFn = (explicitFnMatch ? explicitFnMatch[1] : bareFnMatch![1]).toLowerCase();
      const sqLhs = Boolean(explicitFnMatch ? explicitFnMatch[2] : bareFnMatch![2]);
      const explicitArg = Boolean(explicitFnMatch);
      const fnSymbol =
        rawFn === "area" ? "a" : rawFn === "volume" ? "v" : rawFn;
      const rhsFull = explicitFnMatch ? explicitFnMatch[4] : bareFnMatch![3];
      const explicitVarToken = explicitFnMatch
        ? explicitFnMatch[3] === "\\theta" || explicitFnMatch[3] === "θ"
          ? "theta"
          : explicitFnMatch[3]
        : null;

      const isSquaredProxy =
        sqLhs ||
        fnSymbol === "z" ||
        /(?:^|[\s=(])(?:[AVDL]|[Aa]rea|[Vv]olume)\s*(?:\([^)]*\))?\s*\^\s*\{?\s*2\s*\}?/.test(
          rhsFull
        );

      const rhsParts = rhsFull
        .split(/(?<![<>!=])=(?!=)/)
        .map((p) =>
          p
            .replace(
              /(?:\\(?:Rightarrow|implies|rightarrow|therefore)|[⇒→])[\s\S]*$/i,
              ""
            )
            .replace(/\s*\\+\s*$/g, "")
            .replace(/[,.;:]+$/g, "")
            .replace(/\b(?:for|where|sq\.?\s*units?|cm|m)\b[\s\S]*$/i, "")
            .trim()
        )
        .filter(Boolean);

      for (let idx = rhsParts.length - 1; idx >= 0; idx--) {
        const rhs = rhsParts[idx];
        const varToken = explicitVarToken ?? inferSingleVariableName(rhs);
        if (!varToken) continue;

        const compiled = compileSingleVar(rhs, varToken);
        if (!compiled) continue;

        const probePoints = [0.4, 0.6, 1.3, 1.7, 2.5, 2.9];
        const finite = probePoints
          .map((p) => compiled(p))
          .filter(Number.isFinite);
        if (finite.length < 2) continue;
        if (Math.max(...finite) - Math.min(...finite) < 1e-6) continue;

        const key = `${fnSymbol}:${varToken}:${isSquaredProxy ? "sq" : "lin"}:${normalizeLatexExpr(rhs)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        found.push({
          fnSymbol,
          varName: varToken,
          rawExpr: rhs,
          fn: compiled,
          isSquaredProxy,
          explicitArg,
        });
        break;
      }
    }
  }

  return found;
}

function selectPrimaryObjective(
  objectives: ObjectiveCandidate[],
  prompt: string
): ObjectiveCandidate | null {
  if (objectives.length === 0) return null;
  if (objectives.length === 1) return objectives[0];

  const low = prompt.toLowerCase();
  const wantsSurfaceArea = /\bsurface\s+area\b/.test(low);
  const wantsVolume = /\bvolume\b/.test(low);
  const wantsArea = /\barea\b/.test(low) && !wantsSurfaceArea;
  const wantsDistance = /\b(distance|length|perimeter|hypotenuse)\b/.test(low);

  const scoreCandidate = (cand: ObjectiveCandidate, idx: number): number => {
    let score = 0;
    const sym = cand.fnSymbol;

    if (wantsVolume) {
      if (sym === "v") score += 100;
      else if (cand.isSquaredProxy || sym === "z") score += 70;
      else if (sym === "f") score += 30;
    } else if (wantsSurfaceArea) {
      if (sym === "s" || sym === "a") score += 100;
      else if (cand.isSquaredProxy || sym === "z") score += 70;
      else if (sym === "f") score += 30;
    } else if (wantsArea) {
      if (sym === "a") score += 100;
      else if (cand.isSquaredProxy || sym === "z") score += 80;
      else if (sym === "f") score += 30;
    } else if (wantsDistance) {
      if (sym === "d" || sym === "l") score += 100;
      else if (cand.isSquaredProxy || sym === "z" || sym === "s") score += 85;
      else if (sym === "f") score += 30;
    } else {
      if (sym === "f") score += 80;
      else score += 60;
    }

    if (cand.explicitArg) score += 8;
    if (!cand.isSquaredProxy) score += 5;
    score -= idx * 0.01;
    return score;
  };

  let best = objectives[0];
  let bestScore = scoreCandidate(best, 0);
  for (let i = 1; i < objectives.length; i++) {
    const sc = scoreCandidate(objectives[i], i);
    if (sc > bestScore) {
      best = objectives[i];
      bestScore = sc;
    }
  }
  return best;
}

function extractCriticalPointCandidates(
  latexBlocks: string[],
  varName: string
): number[] {
  const lines = splitLatexBlocksToLines(latexBlocks);
  const values: number[] = [];
  const varPattern = varName === "theta" ? "(?:\\\\theta|θ|theta)" : varName;
  const re = new RegExp(
    `(?:^|[\\s,;⇒→]|\\\\Rightarrow|\\\\implies)\\b${varPattern}\\s*=\\s*([^,;\\n]+)`,
    "gi"
  );

  for (const line of lines) {
    for (const m of line.matchAll(re)) {
      const rhs = m[1]
        .replace(/\\(?:Rightarrow|implies|rightarrow|text|mathrm)[\s\S]*$/i, "")
        .replace(/\([^)]*\)/g, (grp) =>
          /[a-zA-Z]{3,}/.test(grp) && !/(?:pi|sqrt|sin|cos|tan)/i.test(grp)
            ? ""
            : grp
        )
        .replace(
          /\b(?:cm|m|units?|since|because|as|reject|valid|or|and)\b[\s\S]*$/i,
          ""
        )
        .trim();

      const val = evalConstExpr(rhs);
      if (val === null || !Number.isFinite(val)) continue;
      if (!values.some((existing) => Math.abs(existing - val) < 1e-4)) {
        values.push(val);
      }
    }
  }

  return values;
}

function extractNumericClaimsFromAnswer(
  raw: string | null | undefined
): number[] {
  if (!raw || !raw.trim()) return [];

  const values: number[] = [];
  const push = (v: number | null) => {
    if (v === null || !Number.isFinite(v)) return;
    if (!values.some((e) => Math.abs(e - v) < 1e-4)) values.push(v);
  };

  // 1. Evaluate delimited LaTeX spans directly (strip \text{...} units & unit exponents first)
  const mathSpans = raw.matchAll(/\$\$([\s\S]+?)\$\$|\$([^$]+)\$/g);
  for (const m of mathSpans) {
    const span = (m[1] ?? m[2] ?? "")
      .replace(
        /\\(?:text|mathrm)\{[^{}]*\}\s*(?:\^\s*\{?\s*[23]\s*\}?)?/g,
        " "
      )
      .replace(/\b(?:cm|mm|m|km|ft|in|units?)\s*\^\s*\{?\s*[23]\s*\}?/gi, " ")
      .replace(/\^\s*\{?\s*[23]\s*\}?(?=\s*$)/g, "")
      .trim();
    for (const seg of span.split(/(?:=|\bor\b|,|;)/i)) {
      push(evalConstExpr(seg.trim()));
    }
  }

  const cleaned = raw
    .replace(/\$\$?/g, " ")
    .replace(
      /\\(?:text|mathrm)\{\s*(?:sq\.?\s*units?|square\s+units?|cubic\s+units?|cm|mm|m|km|ft|in|units?)\s*\}\s*(?:\^\s*\{?\s*[23]\s*\}?)?/gi,
      " "
    )
    .replace(/\\(?:text|mathrm)\{([^{}]*)\}/g, " $1 ")
    .replace(/\b(?:cm|mm|m|km|ft|in|units?)\s*\^\s*\{?\s*[23]\s*\}?/gi, " ")
    .replace(/[\u2212\u2013\u2014]/g, "-");

  // 2. Explicit "= <expr>" or "is <expr>" chunks (stopping before "or" / units)
  const eqMatches = cleaned.matchAll(
    /(?:=|is\s+|:)\s*([^,;.\n]+?)(?=(?:\s*(?:sq\.?\s*units?|square\s+units?|cubic\s+units?|cm\^?[23]?|m\^?[23]?|units?|\bor\b|\bat\b|\bwhen\b|\bfor\b|\bwith\b)|[,;\n]|$))/gi
  );
  for (const m of eqMatches) {
    push(evalConstExpr(m[1].trim()));
  }

  // 3. Fallback tokens: nested \frac{...}{...}, plain fractions like 4/3, pi/sqrt terms, bare numbers
  const tokenMatches = cleaned.matchAll(
    /(?:\\d?t?frac\{(?:[^{}]|\{[^{}]*\})+\}\{(?:[^{}]|\{[^{}]*\})+\}(?:\s*\*?\s*(?:\\pi|π|\\sqrt\{[^{}]+\}))?|-?\d+(?:\.\d+)?\s*\/\s*-?\d+(?:\.\d+)?|\d+(?:\.\d+)?\s*(?:\\pi|π|\\sqrt\{[^{}]+\})|-?\d+(?:\.\d+)?)/g
  );
  for (const m of tokenMatches) {
    push(evalConstExpr(m[0].trim()));
  }

  return values;
}

// ============================================================================
// MAIN AUTOMATED MATH QA EVALUATOR
// ============================================================================

export function evaluateMathLessonQa(input: MathQaInput): MathQaReport {
  const { prompt, lesson, diagramProbe, guards } = input;
  const subject = input.subject ?? lesson.subject ?? "Mathematics";
  const classLevel = input.classLevel ?? lesson.classLevel ?? 12;
  const language = input.language ?? "hinglish";

  const checks: QaCheckResult[] = [];
  const addCheck = (
    id: string,
    category: QaCategory,
    passed: boolean,
    severity: QaSeverity,
    detail: string
  ) => {
    checks.push({ id, category, passed, severity, detail });
  };

  const stepMathLatex = lesson.steps
    .flatMap((s) => [
      s.mathLatex ?? "",
      ...(s.beats?.map((b) => b.mathLatex ?? "") ?? []),
    ])
    .map((m) => m.trim())
    .filter(Boolean);

  const stepNarrations = lesson.steps
    .flatMap((s) => [
      s.boardHeading,
      s.explanation,
      s.speech,
      s.voiceScript ?? "",
      s.takeaway ?? "",
      ...(s.boardLines ?? []),
      ...(s.beats?.flatMap((b) => [b.text, b.speech, b.voiceScript ?? ""]) ??
        []),
    ])
    .map((t) => t.trim())
    .filter(Boolean);

  const allStepText = [...stepMathLatex, ...stepNarrations].join("\n");
  const optimizationSense = detectOptimizationSense(prompt);
  const requiresVisual = promptRequiresVisualOrDiagram(prompt);

  // -------------------------------------------------------------------------
  // 1. EXISTING GUARD PARITY (problemGuard, mathEval, geometryOptimizerGuard)
  // -------------------------------------------------------------------------
  let isUnbounded = false;

  if (guards?.analyzeProblem) {
    const guardRes = guards.analyzeProblem({
      prompt,
      classLevel,
      subject,
      language,
    });
    isUnbounded =
      guardRes.initialVerificationStatus === "unbounded_or_ill_posed";

    if (isUnbounded) {
      const noFakeFinal =
        !lesson.finalAnswer || lesson.finalAnswer.trim() === "";
      addCheck(
        "unbounded_final_answer_locked_null",
        "guard_parity",
        noFakeFinal,
        "error",
        noFakeFinal
          ? "Unbounded/ill-posed problem correctly kept finalAnswer null."
          : `Unbounded problem fabricated a finite finalAnswer: "${lesson.finalAnswer}".`
      );

      const noMisleadingVisual = !lesson.visualSpec && !lesson.needsDiagram;
      addCheck(
        "unbounded_blocks_misleading_visual",
        "guard_parity",
        noMisleadingVisual,
        "error",
        noMisleadingVisual
          ? "Unbounded problem cleanly omitted visualSpec and diagram."
          : "Unbounded problem still requested a visualSpec or diagram."
      );

      const explainsUnbounded =
        /\b(unbounded|no\s+finite\s+max|does\s+not\s+exist|infinity|∞|diverg|local\s+min|minimum\s+not\s+max|singularity)\b/i.test(
          `${allStepText}\n${lesson.verificationNote ?? ""}\n${lesson.examNotes.examAnswer ?? ""}`
        );
      addCheck(
        "unbounded_explanation_honest",
        "guard_parity",
        explainsUnbounded,
        "error",
        explainsUnbounded
          ? "Lesson explicitly explains unboundedness / divergence / local minimum."
          : "Unbounded problem did not explain why no finite maximum exists."
      );
    }
  }

  if (
    guards?.validateMathSolution &&
    lesson.mode === "problem" &&
    !isUnbounded
  ) {
    const mathReport = guards.validateMathSolution({
      problemText: prompt,
      claimedFinalAnswer: lesson.finalAnswer,
      stepMathLatex,
      stepText: lesson.steps.map((s) => s.boardHeading),
      stepNarrations,
    });
    const ok = mathReport.status !== "failed_validation";
    addCheck(
      "math_eval_validation",
      "guard_parity",
      ok,
      "error",
      ok
        ? `mathEval status=${mathReport.status}: ${mathReport.summary}`
        : `mathEval FAILED: ${mathReport.summary}`
    );
  }

  if (
    guards?.validateInscribedTriangleRectangle &&
    lesson.mode === "problem" &&
    !isUnbounded
  ) {
    const geoRes = guards.validateInscribedTriangleRectangle({
      problemText: prompt,
      stepMathLatex,
      stepNarrations,
      claimedFinalAnswer: lesson.finalAnswer ?? null,
    });
    if (geoRes.applicable) {
      addCheck(
        "geometry_triangle_rectangle_guard",
        "guard_parity",
        geoRes.passed,
        "error",
        geoRes.passed
          ? "Coordinate geometry invariant verified for inscribed rectangle in triangle."
          : geoRes.checks
              .filter((c) => !c.passed)
              .map((c) => c.detail)
              .join(" | ")
      );
    }
  }

  // -------------------------------------------------------------------------
  // 2. STEP & SOLUTION COMPLETENESS
  // -------------------------------------------------------------------------
  if (lesson.mode === "problem") {
    const hasEnoughSteps = lesson.steps.length >= 2;
    addCheck(
      "problem_step_count",
      "completeness",
      hasEnoughSteps,
      "error",
      hasEnoughSteps
        ? `Lesson has ${lesson.steps.length} structured steps.`
        : `Problem lesson has only ${lesson.steps.length} step(s); expected at least 2.`
    );

    const stepsWithMath = lesson.steps.filter(
      (s) =>
        Boolean(s.mathLatex?.trim()) ||
        Boolean(s.beats?.some((b) => Boolean(b.mathLatex?.trim())))
    ).length;
    const mathCoverageOk = stepsWithMath >= Math.max(1, lesson.steps.length - 1);
    addCheck(
      "step_math_latex_coverage",
      "completeness",
      mathCoverageOk,
      "warning",
      mathCoverageOk
        ? `${stepsWithMath}/${lesson.steps.length} steps contain structured mathLatex.`
        : `Only ${stepsWithMath}/${lesson.steps.length} steps contain mathLatex — steps may be missing equations.`
    );

    const noDoubleSolve =
      lesson.workedExample === null || lesson.workedExample === undefined;
    addCheck(
      "no_wrapup_double_solving",
      "completeness",
      noDoubleSolve,
      "error",
      noDoubleSolve
        ? "workedExample is null in problem mode (no wrap-up double-solving)."
        : "workedExample is populated in problem mode — risks duplicating or contradicting the solution."
    );

    if (!isUnbounded) {
      const hasFinalAnswer = Boolean(lesson.finalAnswer?.trim());
      addCheck(
        "explicit_final_answer_present",
        "completeness",
        hasFinalAnswer,
        "error",
        hasFinalAnswer
          ? `Explicit finalAnswer present: "${lesson.finalAnswer}".`
          : "Missing explicit finalAnswer on a bounded math problem."
      );
    }

    if (optimizationSense !== "none" && !isUnbounded) {
      const hasFirstDeriv =
        /\\frac\s*\{\s*d[A-Za-z]\s*\}\s*\{\s*d|[A-Za-z]\s*(?:'|\^?\s*\{?\s*\\prime\s*\}?)\s*\(|derivative|differentiate/i.test(
          allStepText
        );
      addCheck(
        "optimization_first_derivative_present",
        "completeness",
        hasFirstDeriv,
        "error",
        hasFirstDeriv
          ? "First derivative / stationary point step present."
          : "Optimization solution is missing differentiation (first derivative)."
      );

      const hasExtremumTest =
        /d\^?\{?2\}?[A-Za-z]|''|second\s+derivative|sign\s+change|first\s+derivative\s+test/i.test(
          allStepText
        );
      addCheck(
        "optimization_extremum_proof_present",
        "completeness",
        hasExtremumTest,
        "warning",
        hasExtremumTest
          ? "Extremum proof (second derivative or sign-change test) present."
          : "Optimization solution is missing an explicit max/min proof (second derivative or sign test)."
      );
    }
  }

  // -------------------------------------------------------------------------
  // 3. DERIVATION & CALCULUS CONSISTENCY (GENERIC NUMERICAL VERIFICATION)
  // -------------------------------------------------------------------------
  const objectives = extractObjectiveCandidates(stepMathLatex);
  const primaryObjective = selectPrimaryObjective(objectives, prompt);
  const criticalCandidates = primaryObjective
    ? extractCriticalPointCandidates(stepMathLatex, primaryObjective.varName)
    : [];
  const claimedFinalNumbers = extractNumericClaimsFromAnswer(
    lesson.finalAnswer
  );

  // Detect conflicting objective functions for the same function symbol, variable & proxy type across steps
  if (primaryObjective && objectives.length >= 2) {
    const sameVarOthers = objectives.filter(
      (o) =>
        o !== primaryObjective &&
        o.varName === primaryObjective.varName &&
        o.fnSymbol === primaryObjective.fnSymbol &&
        o.isSquaredProxy === primaryObjective.isSquaredProxy
    );
    const probes = [0.7, 1.3, 2.1, 3.4];
    for (const other of sameVarOthers) {
      let mismatch = false;
      let tested = 0;
      for (const p of probes) {
        const a = primaryObjective.fn(p);
        const b = other.fn(p);
        if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
        tested += 1;
        if (!approxEq(a, b, 1e-2)) {
          mismatch = true;
        }
      }
      if (tested >= 2 && mismatch) {
        addCheck(
          "objective_function_step_consistency",
          "calculus_consistency",
          false,
          "error",
          `Conflicting objective functions for ${primaryObjective.varName} across steps: "${primaryObjective.rawExpr}" vs "${other.rawExpr}".`
        );
      }
    }
  }

  let matchedCriticalPoint: number | null = null;

  if (
    primaryObjective &&
    criticalCandidates.length > 0 &&
    optimizationSense !== "none" &&
    !isUnbounded
  ) {
    const nonZeroCriticals = criticalCandidates.filter((c) => Math.abs(c) > 1e-7);
    const pool =
      nonZeroCriticals.length > 0 ? nonZeroCriticals : criticalCandidates;

    const stationaryMatches: Array<{ c: number; d1: number; d2: number | null }> =
      [];
    for (const c of pool) {
      const d1 = numericalDeriv1(primaryObjective.fn, c);
      if (d1 === null) continue;
      const scale = Math.max(1, Math.abs(primaryObjective.fn(c)));
      if (Math.abs(d1) <= 2e-2 * scale) {
        stationaryMatches.push({
          c,
          d1,
          d2: numericalDeriv2(primaryObjective.fn, c),
        });
      }
    }

    const foundStationary = stationaryMatches.length > 0;
    addCheck(
      "critical_point_satisfies_derivative_zero",
      "calculus_consistency",
      foundStationary,
      "error",
      foundStationary
        ? `Critical point ${primaryObjective.varName} = ${stationaryMatches[0].c.toFixed(4)} satisfies f'(${primaryObjective.varName}) ≈ 0 for "${primaryObjective.rawExpr}".`
        : `None of the claimed ${primaryObjective.varName} values (${pool.map((v) => v.toFixed(3)).join(", ")}) satisfy f'(${primaryObjective.varName}) = 0 for objective "${primaryObjective.rawExpr}".`
    );

    if (foundStationary) {
      matchedCriticalPoint = stationaryMatches[0].c;
      const d2 = stationaryMatches[0].d2;
      if (d2 !== null && Math.abs(d2) > 1e-5 && !isUnbounded) {
        if (optimizationSense === "max" && d2 > 0) {
          addCheck(
            "extremum_second_derivative_sense",
            "calculus_consistency",
            false,
            "error",
            `Prompt asks for MAXIMUM, but at ${primaryObjective.varName} = ${matchedCriticalPoint.toFixed(4)}, f'' = ${d2.toFixed(3)} > 0 (this is a LOCAL MINIMUM, not a maximum).`
          );
        } else if (optimizationSense === "min" && d2 < 0) {
          addCheck(
            "extremum_second_derivative_sense",
            "calculus_consistency",
            false,
            "error",
            `Prompt asks for MINIMUM, but at ${primaryObjective.varName} = ${matchedCriticalPoint.toFixed(4)}, f'' = ${d2.toFixed(3)} < 0 (this is a LOCAL MAXIMUM, not a minimum).`
          );
        } else {
          addCheck(
            "extremum_second_derivative_sense",
            "calculus_consistency",
            true,
            "info",
            `Second derivative sign (f'' = ${d2.toFixed(3)}) matches requested ${optimizationSense}.`
          );
        }
      }
    }
  }

  // -------------------------------------------------------------------------
  // 4. FINAL ANSWER FOLLOWS DERIVATION
  // -------------------------------------------------------------------------
  const lessonUsesSquaredProxy =
    /\b(?:[A-Za-z]\s*(?:\([^)]*\))?\s*=\s*(?:\[|\()?\s*[AVDL](?:\([^)]*\))?\s*(?:\]|\))?\s*\^\s*\{?\s*2\s*\}?|[AVDL]\s*\^\s*\{?\s*2\s*\}?\s*=|squar(?:e|ing)\s+(?:both\s+sides|the\s+(?:area|distance|objective|function)))\b/i.test(
      allStepText
    );

  if (
    primaryObjective &&
    matchedCriticalPoint !== null &&
    !isUnbounded &&
    claimedFinalNumbers.length > 0
  ) {
    const derivedOptValue = primaryObjective.fn(matchedCriticalPoint);
    if (Number.isFinite(derivedOptValue)) {
      const directMatch = claimedFinalNumbers.some((n) =>
        approxEq(n, derivedOptValue, 2e-2)
      );
      const sqrtMatch =
        (primaryObjective.isSquaredProxy || lessonUsesSquaredProxy) &&
        derivedOptValue >= 0 &&
        claimedFinalNumbers.some((n) =>
          approxEq(n, Math.sqrt(derivedOptValue), 2e-2)
        );
      const matchesDerived = directMatch || sqrtMatch;
      addCheck(
        "final_answer_matches_derived_objective",
        "answer_derivation_sync",
        matchesDerived,
        "error",
        matchesDerived
          ? sqrtMatch && !directMatch
            ? `Final answer matches √("${primaryObjective.rawExpr}") at ${primaryObjective.varName} = ${matchedCriticalPoint.toFixed(4)} (√${derivedOptValue.toFixed(4)} ≈ ${Math.sqrt(derivedOptValue).toFixed(4)}).`
            : `Final answer matches evaluating "${primaryObjective.rawExpr}" at ${primaryObjective.varName} = ${matchedCriticalPoint.toFixed(4)} (value ≈ ${derivedOptValue.toFixed(4)}).`
          : `Final answer (${claimedFinalNumbers.join(", ")}) contradicts substituting ${primaryObjective.varName} = ${matchedCriticalPoint.toFixed(4)} into "${primaryObjective.rawExpr}" (gives ${derivedOptValue.toFixed(4)}).`
      );
    }
  }

  if (!isUnbounded && lesson.finalAnswer && lesson.examNotes.examAnswer) {
    const examNums = extractNumericClaimsFromAnswer(lesson.examNotes.examAnswer);
    if (claimedFinalNumbers.length > 0 && examNums.length > 0) {
      const overlap = claimedFinalNumbers.some((f) =>
        examNums.some((e) => approxEq(f, e, 2e-2))
      );
      addCheck(
        "final_answer_exam_notes_parity",
        "answer_derivation_sync",
        overlap,
        "warning",
        overlap
          ? "finalAnswer and examNotes.examAnswer are numerically consistent."
          : `Numeric mismatch between finalAnswer (${claimedFinalNumbers.join(", ")}) and examNotes.examAnswer (${examNums.join(", ")}).`
      );
    }
  }

  // -------------------------------------------------------------------------
  // 5. FORMULA VS EXPLANATION CONTRADICTIONS & MCQ SANITY
  // -------------------------------------------------------------------------
  const posD2Re =
    /(?:\\frac\s*\{\s*d\^?\{?2\}?\s*[A-Za-z]\s*\}\s*\{\s*d[A-Za-z]\^?\{?2\}?\s*\}|d\^?\{?2\}?\s*[A-Za-z]\s*\/\s*d[A-Za-z]\^?\{?2\}?|[A-Za-z]\s*''(?:\s*\([^)]*\))?(?:\s*=\s*-?\d+(?:\.\d+)?(?:\s*\\?pi|\s*π)?)?)\s*>\s*0/i;
  const negD2Re =
    /(?:\\frac\s*\{\s*d\^?\{?2\}?\s*[A-Za-z]\s*\}\s*\{\s*d[A-Za-z]\^?\{?2\}?\s*\}|d\^?\{?2\}?\s*[A-Za-z]\s*\/\s*d[A-Za-z]\^?\{?2\}?|[A-Za-z]\s*''(?:\s*\([^)]*\))?(?:\s*=\s*-?\d+(?:\.\d+)?(?:\s*\\?pi|\s*π)?)?)\s*<\s*0/i;

  for (const step of lesson.steps) {
    const stepCombined = [
      step.mathLatex ?? "",
      step.explanation,
      ...(step.boardLines ?? []),
      ...(step.beats?.map((b) => `${b.text} ${b.mathLatex ?? ""}`) ?? []),
    ].join("\n");

    const hasPosD2 = posD2Re.test(stepCombined);
    const hasNegD2 = negD2Re.test(stepCombined);

    if (hasPosD2 && hasNegD2) {
      addCheck(
        `step_${step.stepNumber}_d2_sign_contradiction`,
        "prose_formula_consistency",
        false,
        "error",
        `Step ${step.stepNumber} writes BOTH second derivative > 0 and < 0 in the same step.`
      );
    }

    const sentences = stepCombined.split(/(?<=[.!?])\s+|\n+/);
    let posClaimedMax = false;
    let negClaimedMin = false;

    for (const sent of sentences) {
      const posMatch = posD2Re.exec(sent);
      if (posMatch) {
        const tail = sent.slice(
          posMatch.index + posMatch[0].length,
          posMatch.index + posMatch[0].length + 90
        );
        const affirmsMax =
          /\b(?:hence|therefore|so|implies|gives?|confirms?|is)\b[^.]{0,40}\bmax(?:imum|ima)?\b/i.test(
            tail
          );
        const negatedOrMin = /\b(?:not|no|never|local\s+min|minimum)\b/i.test(
          tail
        );
        if (affirmsMax && !negatedOrMin) posClaimedMax = true;
      }

      const negMatch = negD2Re.exec(sent);
      if (negMatch) {
        const tail = sent.slice(
          negMatch.index + negMatch[0].length,
          negMatch.index + negMatch[0].length + 90
        );
        const affirmsMin =
          /\b(?:hence|therefore|so|implies|gives?|confirms?|is)\b[^.]{0,40}\bmin(?:imum|ima)?\b/i.test(
            tail
          );
        const negatedOrMax = /\b(?:not|no|never|local\s+max|maximum)\b/i.test(
          tail
        );
        if (affirmsMin && !negatedOrMax) negClaimedMin = true;
      }
    }

    if (posClaimedMax) {
      addCheck(
        `step_${step.stepNumber}_positive_d2_claimed_max`,
        "prose_formula_consistency",
        false,
        "error",
        `Step ${step.stepNumber} falsely concludes MAXIMUM from a positive second derivative (> 0).`
      );
    }

    if (negClaimedMin) {
      addCheck(
        `step_${step.stepNumber}_negative_d2_claimed_min`,
        "prose_formula_consistency",
        false,
        "error",
        `Step ${step.stepNumber} falsely concludes MINIMUM from a negative second derivative (< 0).`
      );
    }
  }

  const unbalancedStep = lesson.steps.find(
    (s) => !hasBalancedDollarDelimiters(s.explanation)
  );
  addCheck(
    "balanced_math_delimiters",
    "prose_formula_consistency",
    !unbalancedStep,
    "warning",
    unbalancedStep
      ? `Step ${unbalancedStep.stepNumber} has unbalanced $ math delimiters in explanation.`
      : "All step explanations have balanced $ math delimiters."
  );

  if (guards?.validatePracticeMcq && lesson.quickChecks.length > 0) {
    lesson.quickChecks.forEach((qc, idx) => {
      const res = guards.validatePracticeMcq!(qc);
      addCheck(
        `quick_check_${idx + 1}_validity`,
        "prose_formula_consistency",
        res.valid,
        "warning",
        res.valid
          ? `QuickCheck #${idx + 1} passed (${res.status}).`
          : `QuickCheck #${idx + 1} failed: ${res.issues.join("; ")}`
      );
    });
  }

  // -------------------------------------------------------------------------
  // 6. VISUAL & DIAGRAM AUDIT
  // -------------------------------------------------------------------------
  if (requiresVisual && !isUnbounded) {
    const hasVisualOrDiagram = Boolean(lesson.visualSpec || lesson.needsDiagram);
    addCheck(
      "visual_or_diagram_requested",
      "visual_diagram",
      hasVisualOrDiagram,
      "warning",
      hasVisualOrDiagram
        ? lesson.visualSpec
          ? `Structured visualSpec (${lesson.visualSpec.type}) provided.`
          : "Diagram requested (needsDiagram=true)."
        : "Geometry/graph problem produced neither visualSpec nor needsDiagram=true."
    );

    if (lesson.visualSpec) {
      const hasCaption = Boolean(lesson.visualSpec.caption?.trim());
      addCheck(
        "visual_spec_has_explanation_caption",
        "visual_diagram",
        hasCaption,
        "warning",
        hasCaption
          ? "visualSpec includes explanatory caption."
          : "visualSpec is missing a student-facing caption explaining labels and geometry."
      );
    }

    if (lesson.needsDiagram && !lesson.visualSpec) {
      const hasLabels = (lesson.diagramLabels?.length ?? 0) >= 2;
      addCheck(
        "diagram_labels_present",
        "visual_diagram",
        hasLabels,
        "warning",
        hasLabels
          ? `Diagram includes ${lesson.diagramLabels.length} labeled components.`
          : "needsDiagram=true but diagramLabels has fewer than 2 labels."
      );
    }
  }

  if (diagramProbe && diagramProbe.requested) {
    const delivered = diagramProbe.ok && diagramProbe.hasImageData;
    addCheck(
      "live_diagram_delivery",
      "visual_diagram",
      delivered,
      "error",
      delivered
        ? `Live /api/diagram returned ${diagramProbe.mimeType ?? "image"} via ${diagramProbe.model ?? "unknown"}.`
        : `Live /api/diagram failed (HTTP ${diagramProbe.httpStatus ?? "err"}): ${diagramProbe.error ?? "no image data"}.`
    );

    if (
      delivered &&
      requiresVisual &&
      diagramProbe.model === "crackly-structured-diagram-svg"
    ) {
      addCheck(
        "live_diagram_not_text_box_fallback",
        "visual_diagram",
        false,
        "warning",
        "Geometry/graph problem fell back to crackly-structured-diagram-svg (text-box list) instead of a real mathematical diagram."
      );
    }
  }

  // -------------------------------------------------------------------------
  // SCORE & VERDICT
  // -------------------------------------------------------------------------
  const failedErrors = checks.filter(
    (c) => !c.passed && c.severity === "error"
  ).length;
  const failedWarnings = checks.filter(
    (c) => !c.passed && c.severity === "warning"
  ).length;
  const passedCount = checks.filter((c) => c.passed).length;

  const score = Math.max(
    0,
    Math.min(
      10,
      Math.round((10 - failedErrors * 3 - failedWarnings * 1) * 10) / 10
    )
  );

  const verdict: QaVerdict =
    failedErrors > 0 ? "FAIL" : failedWarnings > 0 ? "WARN" : "PASS";

  const failingSummary = checks
    .filter((c) => !c.passed)
    .slice(0, 3)
    .map((c) => `[${c.category}] ${c.detail}`)
    .join(" | ");

  const summary =
    verdict === "PASS"
      ? `PASS (${score}/10): All ${passedCount} automated math QA checks succeeded.`
      : `${verdict} (${score}/10, ${failedErrors} error(s), ${failedWarnings} warning(s)): ${failingSummary}`;

  return {
    verdict,
    score,
    passedCount,
    failedErrors,
    failedWarnings,
    checks,
    summary,
    extracted: {
      optimizationSense,
      objectiveCandidate: primaryObjective
        ? {
            varName: primaryObjective.varName,
            rawExpr: primaryObjective.rawExpr,
          }
        : null,
      criticalCandidates,
      claimedFinalNumbers,
      requiresVisual,
    },
  };
}