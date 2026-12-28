import type {
  MathCheckItem,
  MathVerificationReport,
  MathVerificationStatus,
} from "@/types/lesson";

export type CompiledMathFn = (x: number) => number;

const UNICODE_SUBSCRIPT_MAP: Record<string, string> = {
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
  "₊": "+",
  "ₓ": "x",
  "ₜ": "t",
  "ₐ": "a",
  "ₙ": "n",
  "∞": "Infinity",
};

const UNICODE_SUPERSCRIPT_MAP: Record<string, string> = {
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
  "⁺": "+",
  "ˣ": "x",
  "ᵗ": "t",
  "ⁿ": "n",
};

function decodeUnicodeRun(str: string, table: Record<string, string>): string {
  return Array.from(str)
    .map((ch) => table[ch] ?? ch)
    .join("");
}

export function preprocessUnicodeMath(raw: string): string {
  let s = raw
    .replace(/−|–|—/g, "-")
    .replace(/×|·|⋅/g, "*")
    .replace(/÷/g, "/")
    .replace(/π/g, "\\pi")
    .replace(/√\s*\(/g, "\\sqrt(")
    .replace(/√\s*([a-zA-Z0-9.]+)/g, "\\sqrt{$1}");

  // Convert Unicode integral bounds like ∫₀ˣ or ∫₋₁¹ into LaTeX \int_{a}^{b}
  s = s.replace(
    /∫\s*([₀-₉₋₊ₓₜₐₙ∞]+)\s*([⁰-⁹⁻⁺ˣᵗⁿ∞]+)/g,
    (_m, lo: string, hi: string) =>
      `\\int_{${decodeUnicodeRun(lo, UNICODE_SUBSCRIPT_MAP)}}^{${decodeUnicodeRun(
        hi,
        UNICODE_SUPERSCRIPT_MAP
      )}} `
  );
  s = s.replace(/∫/g, "\\int ");

  // Convert inverse trig superscripts like tan⁻¹ -> atan
  s = s.replace(/(sin|cos|tan|sec|csc|cosec|cot)⁻¹/gi, (_m, fn: string) => {
    const f = fn.toLowerCase() === "cosec" ? "csc" : fn.toLowerCase();
    return `a${f}`;
  });

  // Convert remaining Unicode superscript runs like t² + 1 -> t^(2) + 1
  s = s.replace(/([⁰-⁹⁻⁺ˣᵗⁿ]+)/g, (_m, run: string) => {
    const decoded = decodeUnicodeRun(run, UNICODE_SUPERSCRIPT_MAP);
    return decoded.length === 1 ? `^${decoded}` : `^(${decoded})`;
  });

  return s;
}

function replaceLatexCommandWithArg(
  input: string,
  cmd: string,
  replacer: (args: string[]) => string,
  argCount: number
): string {
  let out = input;
  const marker = `\\${cmd}`;
  let idx = out.indexOf(marker);
  let guard = 0;

  while (idx !== -1 && guard < 40) {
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

export function normalizeMathExpression(raw: string): string {
  let s = preprocessUnicodeMath(raw)
    .trim()
    .replace(/^\$+|\$+$/g, "")
    .replace(/^[a-zA-Z]\s*\(\s*[a-zA-Z]\s*\)\s*=\s*/, "")
    .replace(/^y\s*=\s*/i, "")
    .replace(/\s*,?\s*d[a-zA-Z]\s*$/i, "");

  s = replaceLatexCommandWithArg(s, "dfrac", ([a, b]) => `((${a})/(${b}))`, 2);
  s = replaceLatexCommandWithArg(s, "tfrac", ([a, b]) => `((${a})/(${b}))`, 2);
  s = replaceLatexCommandWithArg(s, "frac", ([a, b]) => `((${a})/(${b}))`, 2);
  s = replaceLatexCommandWithArg(s, "sqrt", ([a]) => `sqrt(${a})`, 1);
  s = replaceLatexCommandWithArg(s, "text", ([a]) => a, 1);
  s = replaceLatexCommandWithArg(s, "mathrm", ([a]) => a, 1);
  s = replaceLatexCommandWithArg(s, "operatorname", ([a]) => a, 1);

  // Convert \left| ... \right| and |...| to abs(...)
  s = s.replace(/\\left\s*\|([\s\S]*?)\\right\s*\|/g, "abs($1)");

  // Convert inverse trig before general power handling
  s = s.replace(
    /\\?(sin|cos|tan|sec|csc|cosec|cot)\s*\^\s*(?:\{\s*-1\s*\}|\(\s*-1\s*\)|-1)/gi,
    (_m, fn: string) => {
      const f = fn.toLowerCase() === "cosec" ? "csc" : fn.toLowerCase();
      return `a${f}`;
    }
  );

  s = s
    .replace(/\\left|\\right|\\,|\\;|\\:|\\!|\\quad|\\qquad/g, "")
    .replace(/\\cdot|\\times/g, "*")
    .replace(/\\div/g, "/")
    .replace(/\\pi\b/g, "pi")
    .replace(/\\infty\b/g, "Infinity")
    .replace(
      /\\(sin|cos|tan|sec|csc|cot|arcsin|arccos|arctan|asin|acos|atan|asec|acsc|acot|sinh|cosh|tanh|ln|log|exp|abs|sqrt)\b/g,
      "$1"
    )
    .replace(/cosec\b/gi, "csc")
    .replace(/\\\{|\\\}/g, "")
    .replace(/\[/g, "(")
    .replace(/\]/g, ")")
    .replace(/\{/g, "(")
    .replace(/\}/g, ")")
    .replace(/\|([^|]+)\|/g, "abs($1)")
    .replace(/\s+/g, "");

  // Normalize trig powers like sin^2(x) -> (sin(x))^2
  s = s.replace(
    /(sin|cos|tan|sec|csc|cot)\^(\d+|\([^()]+\))\(([^()]+)\)/gi,
    "($1($3))^$2"
  );
  // Normalize trig shorthand like tanx, sinx, cost, lnx
  s = s.replace(
    /(sin|cos|tan|sec|csc|cot|asin|acos|atan|arcsin|arccos|arctan|ln|log)([xtu])\b/gi,
    "$1($2)"
  );

  return s;
}

type Tok =
  | { type: "num"; value: number }
  | { type: "id"; value: string }
  | { type: "op"; value: string }
  | { type: "lparen" }
  | { type: "rparen" };

const FUNCS = new Set([
  "sin",
  "cos",
  "tan",
  "sec",
  "csc",
  "cot",
  "asin",
  "acos",
  "atan",
  "asec",
  "acsc",
  "acot",
  "arcsin",
  "arccos",
  "arctan",
  "sinh",
  "cosh",
  "tanh",
  "ln",
  "log",
  "log10",
  "exp",
  "sqrt",
  "abs",
  "floor",
  "ceil",
]);

function tokenize(expr: string, varName: string, extraVars: Set<string>): Tok[] {
  const raw: Tok[] = [];
  const lowerVar = varName.toLowerCase();
  let i = 0;

  while (i < expr.length) {
    const ch = expr[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let numStr = "";
      while (i < expr.length && /[0-9.]/.test(expr[i])) {
        numStr += expr[i];
        i += 1;
      }
      // Scientific notation e.g. 1e-6
      if (
        (expr[i] === "e" || expr[i] === "E") &&
        /[+-]?[0-9]/.test(expr.slice(i + 1, i + 3))
      ) {
        numStr += expr[i];
        i += 1;
        if (expr[i] === "+" || expr[i] === "-") {
          numStr += expr[i];
          i += 1;
        }
        while (i < expr.length && /[0-9]/.test(expr[i])) {
          numStr += expr[i];
          i += 1;
        }
      }
      raw.push({ type: "num", value: Number(numStr) });
      continue;
    }
    if (/[a-zA-Z]/.test(ch)) {
      let id = "";
      while (i < expr.length && /[a-zA-Z]/.test(expr[i])) {
        id += expr[i];
        i += 1;
      }
      const lower = id.toLowerCase();
      if (
        FUNCS.has(lower) ||
        lower === "pi" ||
        lower === "e" ||
        lower === "infinity" ||
        lower === lowerVar ||
        extraVars.has(lower)
      ) {
        raw.push({ type: "id", value: lower });
      } else if (
        lower.length > 1 &&
        lower.endsWith(lowerVar) &&
        FUNCS.has(lower.slice(0, -lowerVar.length))
      ) {
        raw.push({ type: "id", value: lower.slice(0, -lowerVar.length) });
        raw.push({ type: "id", value: lowerVar });
      } else if (
        lower.length > 1 &&
        lower.startsWith("pi") &&
        lower.slice(2) === lowerVar
      ) {
        raw.push({ type: "id", value: "pi" });
        raw.push({ type: "id", value: lowerVar });
      } else {
        raw.push({ type: "id", value: lower });
      }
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
    if ("+-*/^".includes(ch)) {
      raw.push({ type: "op", value: ch });
      i += 1;
      continue;
    }
    i += 1;
  }

  // Insert implicit multiplication (e.g. 2x, 2pi, x(x+1), (x+1)(x-1), xsin(x))
  const out: Tok[] = [];
  const endsAtom = (t: Tok) =>
    t.type === "num" ||
    t.type === "rparen" ||
    (t.type === "id" && !FUNCS.has(t.value));
  const startsAtom = (t: Tok) =>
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

function callFunc(name: string, v: number): number {
  switch (name) {
    case "sin":
      return Math.sin(v);
    case "cos":
      return Math.cos(v);
    case "tan": {
      // Guard exact poles at pi/2 + k*pi
      const c = Math.cos(v);
      return Math.abs(c) < 1e-13 ? NaN : Math.sin(v) / c;
    }
    case "sec": {
      const c = Math.cos(v);
      return Math.abs(c) < 1e-13 ? NaN : 1 / c;
    }
    case "csc": {
      const s = Math.sin(v);
      return Math.abs(s) < 1e-13 ? NaN : 1 / s;
    }
    case "cot": {
      const s = Math.sin(v);
      return Math.abs(s) < 1e-13 ? NaN : Math.cos(v) / s;
    }
    case "asin":
    case "arcsin":
      return v < -1 - 1e-12 || v > 1 + 1e-12
        ? NaN
        : Math.asin(Math.max(-1, Math.min(1, v)));
    case "acos":
    case "arccos":
      return v < -1 - 1e-12 || v > 1 + 1e-12
        ? NaN
        : Math.acos(Math.max(-1, Math.min(1, v)));
    case "atan":
    case "arctan":
      return Math.atan(v);
    case "asec":
      return Math.abs(v) < 1 - 1e-12 ? NaN : Math.acos(1 / v);
    case "acsc":
      return Math.abs(v) < 1 - 1e-12 ? NaN : Math.asin(1 / v);
    case "acot":
      return Math.PI / 2 - Math.atan(v);
    case "sinh":
      return Math.sinh(v);
    case "cosh":
      return Math.cosh(v);
    case "tanh":
      return Math.tanh(v);
    case "ln":
      return v <= 0 ? NaN : Math.log(v);
    case "log":
      // In Indian Class 11-12 NCERT calculus, log(x) defaults to natural log when base omitted;
      // use log10 explicitly when base 10 is written.
      return v <= 0 ? NaN : Math.log(v);
    case "log10":
      return v <= 0 ? NaN : Math.log10(v);
    case "exp":
      return Math.exp(v);
    case "sqrt":
      return v < 0 ? NaN : Math.sqrt(v);
    case "abs":
      return Math.abs(v);
    case "floor":
      return Math.floor(v);
    case "ceil":
      return Math.ceil(v);
    default:
      return NaN;
  }
}

export function compileMathExpression(
  raw: string,
  varName = "x",
  constants: Record<string, number> = {}
): CompiledMathFn | null {
  const normalized = normalizeMathExpression(raw);
  if (!normalized) return null;

  const lowerVar = varName.toLowerCase();
  const constMap = new Map<string, number>();
  for (const [k, v] of Object.entries(constants)) {
    if (Number.isFinite(v)) constMap.set(k.toLowerCase(), v);
  }

  const tokens = tokenize(normalized, lowerVar, new Set(constMap.keys()));
  if (tokens.length === 0) return null;

  // Reject unknown identifiers so garbage text does not compile as a math expression
  for (const tok of tokens) {
    if (tok.type === "id") {
      const ok =
        tok.value === lowerVar ||
        tok.value === "pi" ||
        tok.value === "e" ||
        tok.value === "infinity" ||
        FUNCS.has(tok.value) ||
        constMap.has(tok.value);
      if (!ok) return null;
    }
  }

  const fn: CompiledMathFn = (x: number): number => {
    let pos = 0;

    const parseExpr = (): number => {
      let left = parseTerm();
      while (pos < tokens.length) {
        const t = tokens[pos];
        if (t.type === "op" && (t.value === "+" || t.value === "-")) {
          pos += 1;
          const right = parseTerm();
          left = t.value === "+" ? left + right : left - right;
        } else break;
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
            if (Math.abs(right) < 1e-14) return NaN;
            left = left / right;
          } else {
            left = left * right;
          }
        } else break;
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
        if (base < 0 && !Number.isInteger(exp)) {
          // Allow real odd-denominator rational powers like (-8)^(1/3)
          const inv = 1 / exp;
          const roundedInv = Math.round(inv);
          if (
            Math.abs(inv - roundedInv) < 1e-9 &&
            Math.abs(roundedInv % 2) === 1
          ) {
            return -Math.pow(-base, exp);
          }
          return NaN;
        }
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
        if (t.value === lowerVar) return x;
        if (t.value === "pi") return Math.PI;
        if (t.value === "e") return Math.E;
        if (t.value === "infinity") return Infinity;
        const cVal = constMap.get(t.value);
        if (cVal !== undefined) return cVal;
        if (FUNCS.has(t.value)) {
          const arg = parsePrimary();
          return callFunc(t.value, arg);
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

    try {
      const res = parseExpr();
      if (pos < tokens.length) return NaN;
      return Number.isFinite(res) ? res : NaN;
    } catch {
      return NaN;
    }
  };

  // Sanity check that expression evaluates on at least one real point
  const testPts = [-2.3, -0.7, 0.25, 0.7, 1.3, 2.1, 4.5, 10.2];
  return testPts.some((p) => Number.isFinite(fn(p))) ? fn : null;
}

export function evaluateConstantExpression(
  raw: string,
  constants: Record<string, number> = {}
): number | null {
  const cleaned = raw.trim();
  if (!cleaned) return null;
  if (/^[+-]?\s*(?:\\infty|∞|infinity)$/i.test(cleaned)) {
    return cleaned.startsWith("-") ? -Infinity : Infinity;
  }
  const fn = compileMathExpression(cleaned, "__const__", constants);
  if (!fn) return null;
  const v = fn(0);
  return Number.isFinite(v) ? v : null;
}

// ============================================================================
// HIGH-PRECISION ADAPTIVE GAUSS-LEGENDRE QUADRATURE (IMPROPER & SINGULARITY SAFE)
// ============================================================================

// 8-point Gauss-Legendre nodes & weights on [-1, 1] (open rule: never hits endpoints)
const GL8_X = [
  -0.9602898564975363, -0.7966664774136267, -0.525532409916329,
  -0.1834346424956498, 0.1834346424956498, 0.525532409916329,
  0.7966664774136267, 0.9602898564975363,
];
const GL8_W = [
  0.1012285362903763, 0.2223810344533745, 0.3137066458778873,
  0.362683783378362, 0.362683783378362, 0.3137066458778873,
  0.2223810344533745, 0.1012285362903763,
];

function gl8Panel(fn: CompiledMathFn, a: number, b: number): number | null {
  const half = 0.5 * (b - a);
  const mid = 0.5 * (a + b);
  let sum = 0;
  for (let i = 0; i < GL8_X.length; i++) {
    const y = fn(mid + half * GL8_X[i]);
    if (!Number.isFinite(y) || Math.abs(y) > 1e12) return null;
    sum += GL8_W[i] * y;
  }
  return half * sum;
}

function adaptiveGL(
  fn: CompiledMathFn,
  a: number,
  b: number,
  tol: number,
  depth: number,
  whole: number
): { value: number; ok: boolean } {
  const mid = 0.5 * (a + b);
  const left = gl8Panel(fn, a, mid);
  const right = gl8Panel(fn, mid, b);
  if (left === null || right === null) {
    return { value: NaN, ok: false };
  }
  const combined = left + right;
  const err = Math.abs(combined - whole);
  if (err <= tol * Math.max(1, Math.abs(combined)) || depth <= 0) {
    return { value: combined, ok: err <= Math.max(1e-4, tol * 50) };
  }
  const resL = adaptiveGL(fn, a, mid, tol * 0.5, depth - 1, left);
  if (!resL.ok) return { value: NaN, ok: false };
  const resR = adaptiveGL(fn, mid, b, tol * 0.5, depth - 1, right);
  if (!resR.ok) return { value: NaN, ok: false };
  return { value: resL.value + resR.value, ok: true };
}

export interface IntegralEvaluationResult {
  value: number | null;
  converged: boolean;
  improper: boolean;
  singularityPoints: number[];
  note: string;
}

export function evaluateDefiniteIntegralRigorous(
  fn: CompiledMathFn,
  a: number,
  b: number,
  tol = 1e-9
): IntegralEvaluationResult {
  if (!Number.isFinite(a) && !Number.isFinite(b)) {
    return {
      value: null,
      converged: false,
      improper: true,
      singularityPoints: [],
      note: "Doubly infinite bounds require splitting at 0.",
    };
  }
  if (a === b) {
    return {
      value: 0,
      converged: true,
      improper: false,
      singularityPoints: [],
      note: "Zero-width interval evaluates to 0.",
    };
  }

  // Handle reversed limits via ∫_a^b f = -∫_b^a f
  if (a > b) {
    const rev = evaluateDefiniteIntegralRigorous(fn, b, a, tol);
    return {
      ...rev,
      value: rev.value !== null ? -rev.value : null,
    };
  }

  // Handle semi-infinite upper bound: ∫_a^∞ f(t) dt via t = a + tan(θ), θ ∈ [0, π/2)
  if (!Number.isFinite(b) && b > 0) {
    const transformed: CompiledMathFn = (theta) => {
      const c = Math.cos(theta);
      if (Math.abs(c) < 1e-12) return NaN;
      const t = a + Math.tan(theta);
      const y = fn(t);
      return Number.isFinite(y) ? y / (c * c) : NaN;
    };
    const r = evaluateDefiniteIntegralRigorous(
      transformed,
      0,
      Math.PI / 2 - 1e-7,
      tol
    );
    const rTail = evaluateDefiniteIntegralRigorous(
      transformed,
      Math.PI / 2 - 1e-5,
      Math.PI / 2 - 1e-8,
      tol
    );
    const tailOk =
      r.converged &&
      r.value !== null &&
      rTail.converged &&
      rTail.value !== null &&
      Math.abs(rTail.value) < 1e-3;
    return {
      value: tailOk ? r.value : null,
      converged: tailOk,
      improper: true,
      singularityPoints: [],
      note: tailOk
        ? "Improper integral converged via tangent substitution."
        : "Improper integral failed to converge at +infinity.",
    };
  }

  // Handle semi-infinite lower bound: ∫_{-∞}^b f(t) dt = ∫_{-b}^∞ f(-u) du
  if (!Number.isFinite(a) && a < 0) {
    return evaluateDefiniteIntegralRigorous((u) => fn(-u), -b, Infinity, tol);
  }

  // Detect interior singularities by scanning sample points
  const singularities: number[] = [];
  const probeCount = 96;
  const hProbe = (b - a) / probeCount;
  for (let i = 1; i < probeCount; i++) {
    const t = a + i * hProbe;
    const y = fn(t);
    if (!Number.isFinite(y) || Math.abs(y) > 1e7) {
      singularities.push(t);
    }
  }
  if (singularities.length > 0) {
    return {
      value: null,
      converged: false,
      improper: true,
      singularityPoints: singularities.slice(0, 5),
      note: `Interior singularity or domain break detected near ${singularities[0].toFixed(4)}.`,
    };
  }

  // Check endpoint singularities (e.g., 1/sqrt(x) at x=0 or ln(x) at x=0)
  const leftBad = !Number.isFinite(fn(a)) || Math.abs(fn(a)) > 1e7;
  const rightBad = !Number.isFinite(fn(b)) || Math.abs(fn(b)) > 1e7;

  if (leftBad && !rightBad) {
    // Power substitution x = a + (b - a) u^2, dx = 2(b - a) u du
    const span = b - a;
    const subFn: CompiledMathFn = (u) => {
      const y = fn(a + span * u * u);
      return Number.isFinite(y) ? 2 * span * u * y : NaN;
    };
    const r1 = evaluateDefiniteIntegralRigorous(subFn, 1e-6, 1, tol);
    const r2 = evaluateDefiniteIntegralRigorous(subFn, 1e-8, 1, tol);
    const converged =
      r1.converged &&
      r2.converged &&
      r1.value !== null &&
      r2.value !== null &&
      Math.abs(r2.value - r1.value) < 1e-3 * Math.max(1, Math.abs(r2.value));
    return {
      value: converged ? r2.value : null,
      converged,
      improper: true,
      singularityPoints: [a],
      note: converged
        ? `Improper integral converged at lower boundary ${a}.`
        : `Improper integral diverges near lower boundary ${a}.`,
    };
  }

  if (rightBad && !leftBad) {
    const span = b - a;
    const subFn: CompiledMathFn = (u) => {
      const y = fn(b - span * u * u);
      return Number.isFinite(y) ? 2 * span * u * y : NaN;
    };
    const r1 = evaluateDefiniteIntegralRigorous(subFn, 1e-6, 1, tol);
    const r2 = evaluateDefiniteIntegralRigorous(subFn, 1e-8, 1, tol);
    const converged =
      r1.converged &&
      r2.converged &&
      r1.value !== null &&
      r2.value !== null &&
      Math.abs(r2.value - r1.value) < 1e-3 * Math.max(1, Math.abs(r2.value));
    return {
      value: converged ? r2.value : null,
      converged,
      improper: true,
      singularityPoints: [b],
      note: converged
        ? `Improper integral converged at upper boundary ${b}.`
        : `Improper integral diverges near upper boundary ${b}.`,
    };
  }

  // Split into 8 base panels so oscillatory or peaked integrands are never missed
  const panels = 8;
  const step = (b - a) / panels;
  let total = 0;

  for (let p = 0; p < panels; p++) {
    const x0 = a + p * step;
    const x1 = p === panels - 1 ? b : a + (p + 1) * step;
    const whole = gl8Panel(fn, x0, x1);
    if (whole === null) {
      return {
        value: null,
        converged: false,
        improper: true,
        singularityPoints: [0.5 * (x0 + x1)],
        note: `Quadrature encountered undefined values on [${x0.toFixed(3)}, ${x1.toFixed(3)}].`,
      };
    }
    const sub = adaptiveGL(fn, x0, x1, tol / panels, 10, whole);
    if (!sub.ok || !Number.isFinite(sub.value)) {
      return {
        value: null,
        converged: false,
        improper: true,
        singularityPoints: [0.5 * (x0 + x1)],
        note: `Integral did not converge on [${x0.toFixed(3)}, ${x1.toFixed(3)}].`,
      };
    }
    total += sub.value;
  }

  return {
    value: total,
    converged: true,
    improper: false,
    singularityPoints: [],
    note: "Adaptive Gauss-Legendre quadrature converged.",
  };
}

// Backward-compatible export used by graph / plot helpers
export function estimateDefiniteIntegral(
  fn: CompiledMathFn,
  a: number,
  b: number,
  _n = 300
): number | null {
  const res = evaluateDefiniteIntegralRigorous(fn, a, b, 1e-7);
  return res.converged ? res.value : null;
}

// ============================================================================
// NUMERICAL DIFFERENTIATION, EQUIVALENCE & ANTIDERIVATIVE VERIFICATION
// ============================================================================

export function numericalDerivative(
  fn: CompiledMathFn,
  x: number,
  h = 1e-5
): number | null {
  // 4th-order central difference (Richardson-like accuracy)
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

export function verifyAntiderivative(
  integrandExpr: string,
  antiderivativeExpr: string,
  varName = "x",
  samplePoints = [-1.7, -0.65, 0.35, 0.85, 1.45, 2.35]
): {
  valid: boolean;
  testedPoints: number;
  maxError: number | null;
  detail: string;
} {
  // Strip trailing "+ C" or "+ c" integration constant
  const cleanF = antiderivativeExpr
    .trim()
    .replace(/\s*\+\s*[cCkK]\s*$/, "")
    .trim();
  const f = compileMathExpression(integrandExpr, varName);
  const F = compileMathExpression(cleanF, varName);
  if (!f || !F) {
    return {
      valid: false,
      testedPoints: 0,
      maxError: null,
      detail: "Could not compile integrand or antiderivative expression.",
    };
  }

  let tested = 0;
  let maxErr = 0;

  for (const x of samplePoints) {
    const expected = f(x);
    const derived = numericalDerivative(F, x);
    if (!Number.isFinite(expected) || derived === null) continue;
    tested += 1;
    const relErr =
      Math.abs(derived - expected) / Math.max(1, Math.abs(expected));
    if (relErr > maxErr) maxErr = relErr;
  }

  if (tested < 2) {
    return {
      valid: false,
      testedPoints: tested,
      maxError: null,
      detail: "Insufficient valid domain points to verify antiderivative.",
    };
  }

  const valid = maxErr < 1e-4;
  return {
    valid,
    testedPoints: tested,
    maxError: maxErr,
    detail: valid
      ? `F'(${varName}) = f(${varName}) verified across ${tested} domain points (max error ${maxErr.toExponential(2)}).`
      : `Antiderivative differentiation mismatch: max error ${maxErr.toExponential(2)} across ${tested} points.`,
  };
}

export function checkExpressionEquivalence(
  exprA: string,
  exprB: string,
  varName = "x",
  samplePoints = [-2.1, -0.8, 0.3, 0.75, 1.4, 2.6]
): {
  equivalent: boolean;
  testedPoints: number;
  maxError: number | null;
} {
  const fA = compileMathExpression(exprA, varName);
  const fB = compileMathExpression(exprB, varName);
  if (!fA || !fB) {
    return { equivalent: false, testedPoints: 0, maxError: null };
  }
  let tested = 0;
  let maxErr = 0;
  for (const x of samplePoints) {
    const a = fA(x);
    const b = fB(x);
    if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
    tested += 1;
    const err = Math.abs(a - b) / Math.max(1, Math.abs(a), Math.abs(b));
    if (err > maxErr) maxErr = err;
  }
  return {
    equivalent: tested >= 2 && maxErr < 1e-5,
    testedPoints: tested,
    maxError: tested > 0 ? maxErr : null,
  };
}

// ============================================================================
// GENERAL REAL ROOT FINDER (SIGN-CHANGE BRACKETING + EVEN-ROOT MINIMUM CHECK)
// ============================================================================

function bisectRoot(
  fn: CompiledMathFn,
  loInit: number,
  hiInit: number,
  tol = 1e-11
): number | null {
  let lo = loInit;
  let hi = hiInit;
  let fLo = fn(lo);
  const fHi = fn(hi);
  if (!Number.isFinite(fLo) || !Number.isFinite(fHi)) return null;
  if (Math.abs(fLo) < tol) return lo;
  if (Math.abs(fHi) < tol) return hi;
  if (fLo * fHi > 0) return null;

  for (let i = 0; i < 80; i++) {
    const mid = 0.5 * (lo + hi);
    const fMid = fn(mid);
    if (!Number.isFinite(fMid)) return null;
    if (Math.abs(fMid) < tol || Math.abs(hi - lo) < tol) {
      return mid;
    }
    if (fLo * fMid <= 0) {
      hi = mid;
    } else {
      lo = mid;
      fLo = fMid;
    }
  }
  return 0.5 * (lo + hi);
}

export function findAllRealRoots(
  fn: CompiledMathFn,
  minX = -25,
  maxX = 25,
  samples = 500
): number[] {
  const roots: number[] = [];
  const step = (maxX - minX) / samples;

  const pushRoot = (r: number) => {
    if (!Number.isFinite(r)) return;
    // Verify original function actually vanishes at r (guards poles / jump discontinuities!)
    const val = fn(r);
    if (!Number.isFinite(val) || Math.abs(val) > 1e-4) return;
    if (!roots.some((existing) => Math.abs(existing - r) < 1e-4)) {
      roots.push(r);
    }
  };

  let prevX = minX;
  let prevY = fn(prevX);

  for (let i = 1; i <= samples; i++) {
    const x = minX + i * step;
    const y = fn(x);

    if (Number.isFinite(y) && Math.abs(y) < 1e-7) {
      pushRoot(x);
    } else if (Number.isFinite(prevY) && Number.isFinite(y) && prevY * y < 0) {
      const r = bisectRoot(fn, prevX, x);
      if (r !== null) pushRoot(r);
    }

    // Check local minimum of |fn| for touching (even-multiplicity) roots like (x - 2)^2 = 0
    if (i >= 2) {
      const xPrev2 = minX + (i - 2) * step;
      const yPrev2 = fn(xPrev2);
      if (
        Number.isFinite(yPrev2) &&
        Number.isFinite(prevY) &&
        Number.isFinite(y) &&
        Math.abs(prevY) < Math.abs(yPrev2) &&
        Math.abs(prevY) < Math.abs(y) &&
        Math.abs(prevY) < 0.05
      ) {
        let a = xPrev2;
        let b = x;
        const phi = 0.6180339887498949;
        for (let iter = 0; iter < 50; iter++) {
          const c = b - phi * (b - a);
          const d = a + phi * (b - a);
          const fc = Math.abs(fn(c));
          const fd = Math.abs(fn(d));
          if (!Number.isFinite(fc) || !Number.isFinite(fd)) break;
          if (fc < fd) b = d;
          else a = c;
        }
        pushRoot(0.5 * (a + b));
      }
    }

    prevX = x;
    prevY = y;
  }

  return roots.sort((a, b) => a - b);
}

// ============================================================================
// PROBLEM PARSERS (INTEGRAL EQUATION, DEFINITE INTEGRAL, ALGEBRAIC EQUATION)
// ============================================================================

export interface ParsedIntegralEquation {
  kind: "integral_equation";
  integrand: string;
  integrationVar: string;
  lowerRaw: string;
  upperRaw: string;
  unknownVar: string;
  unknownBound: "upper" | "lower";
  fixedBoundVal: number;
  targetVal: number;
  targetRaw: string;
}

export interface ParsedDefiniteIntegral {
  kind: "definite_integral";
  integrand: string;
  integrationVar: string;
  lowerVal: number;
  upperVal: number;
  lowerRaw: string;
  upperRaw: string;
}

export interface ParsedAlgebraicEquation {
  kind: "algebraic_equation";
  lhs: string;
  rhs: string;
  varName: string;
  wantsAllReal: boolean;
}

export interface ParsedConstantEval {
  kind: "constant_eval";
  expression: string;
}

export type ParsedMathProblem =
  | ParsedIntegralEquation
  | ParsedDefiniteIntegral
  | ParsedAlgebraicEquation
  | ParsedConstantEval;

function readBoundToken(
  s: string,
  startIdx: number
): { token: string; nextIdx: number } | null {
  let idx = startIdx;
  while (idx < s.length && /\s/.test(s[idx])) idx += 1;
  if (idx >= s.length) return null;

  if (s[idx] === "{") {
    let depth = 0;
    const innerStart = idx + 1;
    while (idx < s.length) {
      if (s[idx] === "{") depth += 1;
      else if (s[idx] === "}") {
        depth -= 1;
        if (depth === 0) {
          return { token: s.slice(innerStart, idx).trim(), nextIdx: idx + 1 };
        }
      }
      idx += 1;
    }
    return null;
  }

  if (s[idx] === "\\") {
    const m = /^(\\[a-zA-Z]+)/.exec(s.slice(idx));
    if (m) return { token: m[1], nextIdx: idx + m[1].length };
  }

  const m = /^([+-]?[a-zA-Z0-9.]+)/.exec(s.slice(idx));
  if (m) return { token: m[1], nextIdx: idx + m[1].length };
  return null;
}

export function parseMathProblem(rawProblem: string): ParsedMathProblem | null {
  const pre = preprocessUnicodeMath(rawProblem)
    .replace(/\$\$/g, " ")
    .replace(/\$/g, " ")
    .trim();

  // 1. Definite integral or integral equation: \int_{a}^{b} f(t) dt [= C]
  const intIdx = pre.indexOf("\\int");
  if (intIdx !== -1) {
    let pos = intIdx + 4;
    let lowerRaw: string | null = null;
    let upperRaw: string | null = null;

    for (let k = 0; k < 2; k++) {
      while (pos < pre.length && /\s/.test(pre[pos])) pos += 1;
      if (pre[pos] === "_") {
        const res = readBoundToken(pre, pos + 1);
        if (res) {
          lowerRaw = res.token;
          pos = res.nextIdx;
        }
      } else if (pre[pos] === "^") {
        const res = readBoundToken(pre, pos + 1);
        if (res) {
          upperRaw = res.token;
          pos = res.nextIdx;
        }
      }
    }

    if (lowerRaw !== null && upperRaw !== null) {
      const rest = pre.slice(pos).trim();
      const diffMatch =
        /^([\s\S]+?)(?:\\,|\\;|\s)*d\s*([a-zA-Z])\b([\s\S]*)$/.exec(rest);
      if (diffMatch) {
        const integrand = diffMatch[1].trim();
        const integrationVar = diffMatch[2];
        const tail = diffMatch[3].trim();

        const loNum = evaluateConstantExpression(lowerRaw);
        const hiNum = evaluateConstantExpression(upperRaw);

        // Integral equation: ... dt = <target>
        const eqMatch = /^=\s*([^\n.;?]+)/.exec(tail);
        if (eqMatch) {
          const targetRaw = eqMatch[1]
            .replace(/\b(for|where|if|when|find|solve)\b[\s\S]*$/i, "")
            .trim();
          const targetVal = evaluateConstantExpression(targetRaw);

          if (targetVal !== null && Number.isFinite(targetVal)) {
            if (loNum !== null && hiNum === null && /^[a-zA-Z]$/.test(upperRaw)) {
              return {
                kind: "integral_equation",
                integrand,
                integrationVar,
                lowerRaw,
                upperRaw,
                unknownVar: upperRaw,
                unknownBound: "upper",
                fixedBoundVal: loNum,
                targetVal,
                targetRaw,
              };
            }
            if (hiNum !== null && loNum === null && /^[a-zA-Z]$/.test(lowerRaw)) {
              return {
                kind: "integral_equation",
                integrand,
                integrationVar,
                lowerRaw,
                upperRaw,
                unknownVar: lowerRaw,
                unknownBound: "lower",
                fixedBoundVal: hiNum,
                targetVal,
                targetRaw,
              };
            }
          }
        }

        // Plain definite integral evaluation
        if (loNum !== null && hiNum !== null) {
          return {
            kind: "definite_integral",
            integrand,
            integrationVar,
            lowerVal: loNum,
            upperVal: hiNum,
            lowerRaw,
            upperRaw,
          };
        }
      }
    }
  }

  // 2. Algebraic / transcendental equation in one variable (e.g., Solve sqrt(x+2) = x)
  const strippedPrompt = pre
    .replace(
      /^(?:find\s+all\s+real\s+values?\s+of\s+[a-zA-Z]\s+(?:satisfying|such\s+that|for\s+which)|solve(?:\s+for\s+[a-zA-Z])?|find\s+[a-zA-Z]\s+(?:if|when|such\s+that))\s*:?\s*/i,
      ""
    )
    .replace(/\?+$/, "")
    .trim();

  const eqParts = strippedPrompt.split("=");
  if (eqParts.length === 2 && !strippedPrompt.includes("\\int")) {
    const lhs = eqParts[0].trim();
    const rhs = eqParts[1]
      .replace(/[,;]\s*(?:for|where|given)\b[\s\S]*$/i, "")
      .trim();

    if (lhs && rhs) {
      const candidateVars = ["x", "t", "y", "u"];
      for (const v of candidateVars) {
        const fnL = compileMathExpression(lhs, v);
        const fnR = compileMathExpression(rhs, v);
        if (fnL && fnR) {
          const usesVar =
            new RegExp(`\\b${v}\\b`, "i").test(
              normalizeMathExpression(`${lhs} ${rhs}`).replace(
                /(sin|cos|tan|sec|csc|cot|asin|acos|atan|exp|sqrt|abs|ln|log|pi)/gi,
                " "
              )
            ) ||
            Math.abs(fnL(1.23) - fnL(2.47)) > 1e-12 ||
            Math.abs(fnR(1.23) - fnR(2.47)) > 1e-12;
          if (usesVar) {
            return {
              kind: "algebraic_equation",
              lhs,
              rhs,
              varName: v,
              wantsAllReal: /\ball\s+real\b|\broots\b|\bsolutions\b|\bvalues\b/i.test(
                rawProblem
              ),
            };
          }
        }
      }
    }
  }

  // 3. Direct constant evaluation (e.g. "Evaluate sin^{-1}(sin(2\pi/3))")
  const evalPrompt = pre
    .replace(
      /^(?:evaluate|find\s+the\s+(?:principal\s+)?value\s+of|calculate|compute|simplify)\s*:?\s*/i,
      ""
    )
    .replace(/\?+$/, "")
    .trim();

  if (evalPrompt && !evalPrompt.includes("=")) {
    const val = evaluateConstantExpression(evalPrompt);
    if (val !== null && Number.isFinite(val)) {
      return { kind: "constant_eval", expression: evalPrompt };
    }
  }

  return null;
}

// ============================================================================
// CLAIMED ANSWER EXTRACTION (SUPPORTS CONSTANTS, ±, MULTIPLE ROOTS, LET-BINDINGS)
// ============================================================================

function extractLocalConstants(contextText: string): Record<string, number> {
  const pre = preprocessUnicodeMath(contextText)
    .replace(/\$\$/g, " ")
    .replace(/\$/g, " ");
  const constants: Record<string, number> = {};

  const assignRe = /\b([a-dklmnpqr])\s*=\s*([^,;\n]+)/gi;
  let match: RegExpExecArray | null;
  while ((match = assignRe.exec(pre)) !== null) {
    const name = match[1].toLowerCase();
    const rhs = match[2].replace(/\s*(?:and|where|so|then)\b[\s\S]*$/i, "").trim();
    const val = evaluateConstantExpression(rhs, constants);
    if (val !== null && Number.isFinite(val)) {
      constants[name] = val;
    }
  }
  return constants;
}

export function extractClaimedNumericValues(
  claimedAnswer: string,
  contextText = "",
  targetVar = "x"
): number[] {
  const constants = extractLocalConstants(`${contextText}\n${claimedAnswer}`);
  const pre = preprocessUnicodeMath(claimedAnswer)
    .replace(/\$\$/g, " ")
    .replace(/\$/g, " ")
    .trim();

  const values: number[] = [];
  const pushVal = (v: number | null) => {
    if (v === null || !Number.isFinite(v)) return;
    if (!values.some((existing) => Math.abs(existing - v) < 1e-4)) {
      values.push(v);
    }
  };

  // Handle explicit ± patterns like x = ± 2 or ±\sqrt{2}
  const pmRegex = /(?:\\pm|±)\s*([^,;\n\s)]+(?:\([^)]*\))?)/g;
  let pmMatch: RegExpExecArray | null;
  while ((pmMatch = pmRegex.exec(pre)) !== null) {
    const v = evaluateConstantExpression(pmMatch[1], constants);
    if (v !== null) {
      pushVal(v);
      pushVal(-v);
    }
  }

  // Handle explicit variable assignments: x = ..., x ≈ ..., x \approx ...
  const varRe = new RegExp(
    `\\b${targetVar}\\s*(?:=|≈|\\\\approx)\\s*([^;\\n]+)`,
    "gi"
  );
  let vm: RegExpExecArray | null;
  while ((vm = varRe.exec(pre)) !== null) {
    const rhsChunk = vm[1]
      .replace(/\b(?:is\s+the|only|since|because|where)\b[\s\S]*$/i, "")
      .trim();

    const segments = rhsChunk
      .split(/\s*(?:,|;|\bor\b|\band\b|≈|\\approx|=)\s*/i)
      .map((p) => p.trim())
      .filter(Boolean);

    for (const seg of segments) {
      const cleanedSeg = seg.replace(/\.$/, "").trim();
      const evaluated = evaluateConstantExpression(cleanedSeg, constants);
      pushVal(evaluated);
    }
  }

  // Fallback: evaluate whole string or comma/or-separated constant pieces
  if (values.length === 0) {
    const cleanedWhole = pre
      .replace(/^(?:answer|ans|value|result)\s*[:=]\s*/i, "")
      .trim();
    const parts = cleanedWhole
      .split(/\s*(?:,|;|\bor\b|\band\b|≈|\\approx|=)\s*/i)
      .map((p) => p.trim())
      .filter(Boolean);
    for (const p of parts) {
      const strippedUnits = p
        .replace(/\\(?:text|mathrm)\{[^}]*\}/g, " ")
        .replace(/\([^)]*(?:\\?theta|θ|\bat\b)[^)]*\)/gi, " ")
        .replace(
          /\b(?:sq\.?\s*units?|square\s+units?|cubic\s+units?|units?(?:\s*\^?[23]|[²³])?|cm\^?[23]|m\^?[23]|cm[²³]|m[²³])\b/gi,
          " "
        )
        .replace(/[.,;]+$/g, "")
        .trim();
      pushVal(evaluateConstantExpression(strippedUnits, constants));
    }
  }

  return values.sort((a, b) => a - b);
}

// ============================================================================
// MAIN MATHEMATICAL VALIDATION PIPELINE (PARTS 2, 3, 4)
// ============================================================================

export interface ValidateMathSolutionInput {
  problemText: string;
  claimedFinalAnswer: string | null | undefined;
  stepMathLatex?: string[];
  stepText?: string[];
  stepNarrations?: string[];
  retried?: boolean;
}

export interface ParsedEllipseOptimization {
  kind: "ellipse_inscribed_rectangle";
  a: number;
  b: number;
  widthCoeff: number; // 2a (e.g. 10)
  heightCoeff: number; // 2b (e.g. 8)
  productCoeff: number; // 4ab (e.g. 80)
  doubleAngleCoeff: number; // 2ab (e.g. 40)
  firstDerivCoeff: number; // 4ab (e.g. 80)
  secondDerivCoeff: number; // -8ab (e.g. -160)
  maxArea: number; // 2ab (e.g. 40)
}

export interface ExtractedEquation {
  raw: string;
  lhs: string;
  rhs: string;
  kind:
    | "primary"
    | "first_derivative"
    | "second_derivative"
    | "critical_point"
    | "other";
  stepIndex: number;
}

function normalizeTrigExprForEval(raw: string): string {
  let s = raw
    .replace(/\$\$?/g, " ")
    .replace(
      /\\(?:left|right|big|Big|bigg|Bigg|,|;|!|quad|qquad|displaystyle)/g,
      " "
    )
    .replace(/\\(?:text|mathrm|mathbf|operatorname)\{([^{}]*)\}/g, " $1 ")
    .replace(/[−–—]/g, "-")
    .replace(/\\cdot|\\times|×/g, "*")
    .replace(/\\pi|π/g, " pi ")
    .replace(/\\(sin|cos|tan|sec|csc|cot)\b/g, " $1 ")
    .replace(/\\theta|θ/g, " x ")
    .replace(/\s+/g, " ")
    .trim();

  // Strip trailing punctuation / units / annotations like "(maximum)" or "sq units"
  s = s
    .replace(/\b(?:sq\.?\s*units?|square\s+units?|units?\^?2?)\b.*$/i, "")
    .replace(/[,.;:]+$/g, "")
    .trim();

  // Wrap trig power forms like sin^2(x) or sin^2 x -> (sin(x))^2
  s = s.replace(
    /\b(sin|cos|tan)\s*\^\s*\{?(\d+)\}?\s*(?:\(([^()]+)\)|([a-zA-Z]))/g,
    (
      _m,
      fn: string,
      pow: string,
      parenArg: string | undefined,
      bareArg: string | undefined
    ) => `(${fn}(${(parenArg ?? bareArg ?? "x").trim()}))^${pow}`
  );

  // Wrap bare trig arguments like "sin x", "cos x", "sin 2x" -> "sin(x)", "cos(x)", "sin(2x)"
  s = s.replace(
    /\b(sin|cos|tan)\s+(\d*\s*x)\b/g,
    (_m, fn: string, arg: string) => `${fn}(${arg.replace(/\s+/g, "")})`
  );

  // Insert explicit multiplication for implicit products: 80 sin(x), 2x, (10 cos(x))(8 sin(x))
  s = s
    .replace(/\s*\(\s*/g, "(")
    .replace(/\s*\)\s*/g, ")")
    .replace(/(\d)\s*(?=[a-zA-Z(])/g, "$1*")
    .replace(/\)\s*(?=[a-zA-Z0-9(])/g, ")*")
    .replace(/\b(x)\s+(?=(?:sin|cos|tan|pi)\b)/g, "$1*")
    .replace(/\s+/g, " ")
    .trim();

  return s;
}

function evalExprEquivalenceOnAngles(
  exprA: string,
  exprB: string,
  samplePoints = [0.22, 0.48, 0.7853981633974483, 1.05, 1.32]
): { equivalent: boolean; tested: number; maxRelErr: number | null } {
  const normA = normalizeTrigExprForEval(exprA);
  const normB = normalizeTrigExprForEval(exprB);
  const fA = compileMathExpression(normA, "x");
  const fB = compileMathExpression(normB, "x");
  if (!fA || !fB) {
    return { equivalent: false, tested: 0, maxRelErr: null };
  }

  let tested = 0;
  let maxErr = 0;
  for (const x of samplePoints) {
    const a = fA(x);
    const b = fB(x);
    if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
    tested += 1;
    const err = Math.abs(a - b) / Math.max(1, Math.abs(a), Math.abs(b));
    if (err > maxErr) maxErr = err;
  }

  return {
    equivalent: tested >= 3 && maxErr < 1e-4,
    tested,
    maxRelErr: tested > 0 ? maxErr : null,
  };
}

function verifyNumericalDerivativeMatch(
  baseExpr: string,
  derivExpr: string,
  order: 1 | 2,
  samplePoints = [0.25, 0.52, 0.85, 1.18]
): { passed: boolean; tested: number; maxRelErr: number | null } {
  const baseFn = compileMathExpression(normalizeTrigExprForEval(baseExpr), "x");
  const derivFn = compileMathExpression(
    normalizeTrigExprForEval(derivExpr),
    "x"
  );
  if (!baseFn || !derivFn) {
    return { passed: false, tested: 0, maxRelErr: null };
  }

  const h = order === 1 ? 1e-5 : 1e-4;
  let tested = 0;
  let maxErr = 0;
  for (const x of samplePoints) {
    const expected =
      order === 1
        ? (baseFn(x + h) - baseFn(x - h)) / (2 * h)
        : (baseFn(x + h) - 2 * baseFn(x) + baseFn(x - h)) / (h * h);
    const claimed = derivFn(x);
    if (!Number.isFinite(expected) || !Number.isFinite(claimed)) continue;
    tested += 1;
    const err =
      Math.abs(expected - claimed) /
      Math.max(1, Math.abs(expected), Math.abs(claimed));
    if (err > maxErr) maxErr = err;
  }

  return {
    passed: tested >= 3 && maxErr < 5e-3,
    tested,
    maxRelErr: tested > 0 ? maxErr : null,
  };
}

function classifyEquationLhs(lhsRaw: string): ExtractedEquation["kind"] {
  const lhs = lhsRaw.trim().toLowerCase();
  if (
    /d\^?\{?2\}?\s*[a-z]\s*\/\s*d|d²\s*[a-z]|\\frac\s*\{\s*d\^?\{?2\}?|[a-z]\s*''|''\s*\(|second\s+derivative/.test(
      lhs
    )
  ) {
    return "second_derivative";
  }
  if (
    /d\s*[a-z]\s*\/\s*d|\\frac\s*\{\s*d\s*[a-z]\s*\}\s*\{\s*d|[a-z]\s*'(?!')|first\s+derivative/.test(
      lhs
    )
  ) {
    return "first_derivative";
  }
  if (
    /^(?:a|area|a\s*\(\\?theta\)|a\s*\(θ\)|a\s*\(x\)|f\s*\(x\)|y)$/i.test(
      lhs.replace(/\\(?:text|mathrm)\{([^{}]+)\}/g, "$1").trim()
    )
  ) {
    return "primary";
  }
  if (
    /^(?:2?\\?theta|2?θ|x|a_\{?\\?max\}?|a_\{?max\}?|a\s*\(\\?pi\/4\)|a\s*\(π\/4\))$/.test(
      lhs.replace(/\s+/g, "")
    )
  ) {
    return "critical_point";
  }
  return "other";
}

function getDependentSymbol(lhsRaw: string): string | null {
  const cleaned = lhsRaw
    .replace(/\\(?:text|mathrm|textbf)\{([^{}]*)\}/g, "$1")
    .replace(/\s+/g, "")
    .toLowerCase();

  if (!cleaned) return null;
  if (cleaned === "area") return "a";
  if (cleaned === "volume") return "v";

  const leibniz =
    /\\(?:d|t)?frac\{d(?:\^?\{?2\}?|²)?([a-z])\}\{d|d(?:\^?\{?2\}?|²)?([a-z])\/d/.exec(
      cleaned
    );
  if (leibniz) return leibniz[1] || leibniz[2] || null;

  const fnLike = /^([a-z])(?:'{1,2}|\(|$)/.exec(cleaned);
  if (fnLike) return fnLike[1];

  return null;
}

function splitLatexLines(block: string): string[] {
  return block
    .replace(/\\begin\{(?:aligned|align\*?|gather\*?)\}/g, "\n")
    .replace(/\\end\{(?:aligned|align\*?|gather\*?)\}/g, "\n")
    .replace(/\\\\/g, "\n")
    .split(/\n+/)
    .map((line) => line.replace(/&/g, " ").replace(/\$\$?/g, "").trim())
    .filter(Boolean);
}

export function extractEquationChain(
  stepMathLatex: string[]
): ExtractedEquation[] {
  const equations: ExtractedEquation[] = [];
  let lastLhs = "";
  let lastKind: ExtractedEquation["kind"] = "other";

  stepMathLatex.forEach((block, stepIndex) => {
    for (const line of splitLatexLines(block)) {
      if (!line.includes("=")) continue;
      // Strip inline LaTeX text labels and split on inequalities / implications before "="
      const cleaned = line
        .replace(/\\(?:text|mathrm|textbf)\{[^{}]*\}/g, " ")
        .replace(
          /\\(?:le|leq|ge|geq|ne|neq|approx|implies|Rightarrow|iff)/g,
          " ; "
        )
        .replace(/[<>]/g, " ; ")
        .trim();

      for (const clause of cleaned.split(";")) {
        if (!clause.includes("=")) continue;
        const parts = clause
          .split("=")
          .map((p) => p.trim())
          .filter(Boolean);

        // Continuation line starting with "= expr" inside an aligned derivation
        if (clause.trim().startsWith("=") && parts.length >= 1 && lastLhs) {
          for (const rhs of parts) {
            equations.push({
              raw: `${lastLhs} = ${rhs}`,
              lhs: lastLhs,
              rhs,
              kind: lastKind,
              stepIndex,
            });
          }
          continue;
        }

        if (parts.length < 2) continue;
        const lhs = parts[0];
        const kind = classifyEquationLhs(lhs);
        if (kind !== "other") {
          lastLhs = lhs;
          lastKind = kind;
        }

        // Handle chained equalities like "Area = (10 cos θ)(8 sin θ) = 80 sin θ cos θ = 40 sin(2θ)"
        for (let i = 1; i < parts.length; i++) {
          const rhs = parts[i];
          const isSettingZero = /^0(?:\.0+)?$/.test(rhs.replace(/\s+/g, ""));
          equations.push({
            raw: `${lhs} = ${rhs}`,
            lhs,
            rhs,
            kind: isSettingZero ? "critical_point" : kind,
            stepIndex,
          });
        }
      }
    }
  });

  return equations;
}

export function parseEllipseOptimizationProblem(
  problemText: string,
  stepMathLatex: string[] = []
): ParsedEllipseOptimization | null {
  const combined = `${problemText}\n${stepMathLatex.join("\n")}`;
  const lower = combined.toLowerCase();

  const looksLikeEllipseRect =
    (/\bellipse\b/.test(lower) &&
      /\b(rectangle|inscribed|maximum\s+area|largest\s+area|max\s+area)\b/.test(
        lower
      )) ||
    /\(\s*10\s*\\?cos\s*(?:\\theta|θ)\s*\)\s*\*?\s*\(\s*8\s*\\?sin\s*(?:\\theta|θ)\s*\)/i.test(
      combined
    );

  if (!looksLikeEllipseRect) return null;

  let a: number | null = null;
  let b: number | null = null;

  // Pattern 1: x^2 / 25 + y^2 / 16 = 1 or \frac{x^2}{25} + \frac{y^2}{16} = 1
  const stdMatch =
    combined.match(
      /\\frac\s*\{\s*x\^2\s*\}\s*\{\s*(\d+(?:\.\d+)?)\s*\}\s*\+\s*\\frac\s*\{\s*y\^2\s*\}\s*\{\s*(\d+(?:\.\d+)?)\s*\}\s*=\s*1/i
    ) ||
    combined.match(
      /x\^2\s*\/\s*(\d+(?:\.\d+)?)\s*\+\s*y\^2\s*\/\s*(\d+(?:\.\d+)?)\s*=\s*1/i
    );

  if (stdMatch) {
    const a2 = Number(stdMatch[1]);
    const b2 = Number(stdMatch[2]);
    if (a2 > 0 && b2 > 0) {
      a = Math.sqrt(a2);
      b = Math.sqrt(b2);
    }
  }

  // Pattern 2: 16x^2 + 25y^2 = 400
  if (a === null || b === null) {
    const genMatch = combined.match(
      /(\d+(?:\.\d+)?)\s*x\^2\s*\+\s*(\d+(?:\.\d+)?)\s*y\^2\s*=\s*(\d+(?:\.\d+)?)/i
    );
    if (genMatch) {
      const c1 = Number(genMatch[1]);
      const c2 = Number(genMatch[2]);
      const rhs = Number(genMatch[3]);
      if (c1 > 0 && c2 > 0 && rhs > 0) {
        a = Math.sqrt(rhs / c1);
        b = Math.sqrt(rhs / c2);
      }
    }
  }

  // Pattern 3: Explicit (10 cos θ)(8 sin θ)
  if (a === null || b === null) {
    const prodMatch = combined.match(
      /\(\s*(\d+(?:\.\d+)?)\s*\\?cos\s*(?:\\theta|θ)\s*\)\s*\*?\s*\(\s*(\d+(?:\.\d+)?)\s*\\?sin\s*(?:\\theta|θ)\s*\)/i
    );
    if (prodMatch) {
      const w = Number(prodMatch[1]);
      const h = Number(prodMatch[2]);
      if (w > 0 && h > 0) {
        a = w / 2;
        b = h / 2;
      }
    }
  }

  // Pattern 4: Explicit semi-axes a = 5, b = 4
  if (a === null || b === null) {
    const aMatch = combined.match(/\ba\s*=\s*(\d+(?:\.\d+)?)\b/);
    const bMatch = combined.match(/\bb\s*=\s*(\d+(?:\.\d+)?)\b/);
    if (aMatch && bMatch) {
      a = Number(aMatch[1]);
      b = Number(bMatch[1]);
    }
  }

  if (a === null || b === null || !Number.isFinite(a) || !Number.isFinite(b)) {
    return null;
  }

  const widthCoeff = 2 * a;
  const heightCoeff = 2 * b;
  const productCoeff = 4 * a * b;
  const doubleAngleCoeff = 2 * a * b;
  const firstDerivCoeff = 4 * a * b;
  const secondDerivCoeff = -8 * a * b;

  return {
    kind: "ellipse_inscribed_rectangle",
    a,
    b,
    widthCoeff,
    heightCoeff,
    productCoeff,
    doubleAngleCoeff,
    firstDerivCoeff,
    secondDerivCoeff,
    maxArea: 2 * a * b,
  };
}

export function validateConsecutiveMathSteps(input: {
  stepMathLatex: string[];
  stepNarrations?: string[];
  ellipseSpec?: ParsedEllipseOptimization | null;
}): {
  checks: MathCheckItem[];
  failures: string[];
  canonicalPrimary: string | null;
  canonicalFirstDeriv: string | null;
  canonicalSecondDeriv: string | null;
} {
  const checks: MathCheckItem[] = [];
  const failures: string[] = [];
  const equations = extractEquationChain(input.stepMathLatex);

  const hasVariable = (expr: string) =>
    /\\theta|θ|\b(?:sin|cos|tan|x)\b/i.test(expr);

  const primaryVarEqs = equations.filter(
    (e) => e.kind === "primary" && hasVariable(e.rhs)
  );
  const firstDerivVarEqs = equations.filter(
    (e) => e.kind === "first_derivative" && hasVariable(e.rhs)
  );
  const secondDerivVarEqs = equations.filter(
    (e) => e.kind === "second_derivative" && hasVariable(e.rhs)
  );

  // If ellipse spec is known, anchor canonical primary to the exact geometry (2a cos θ)(2b sin θ)
  const ellipseAnchorExpr = input.ellipseSpec
    ? `(${input.ellipseSpec.widthCoeff} \\cos \\theta)(${input.ellipseSpec.heightCoeff} \\sin \\theta)`
    : null;

  const canonicalPrimary = ellipseAnchorExpr ?? primaryVarEqs[0]?.rhs ?? null;

  // Map primary equations by dependent symbol (e.g. "y" vs "a") so line y=... never collides with A(x)=...
  const primaryBySymbol = new Map<string, string>();

  // 1. Validate primary equations
  if (input.ellipseSpec && canonicalPrimary && primaryVarEqs.length > 0) {
    let prevExpr = canonicalPrimary;
    for (const eq of primaryVarEqs) {
      const vsPrev = evalExprEquivalenceOnAngles(prevExpr, eq.rhs);
      const vsAnchor = evalExprEquivalenceOnAngles(canonicalPrimary, eq.rhs);
      const ok = vsPrev.equivalent && vsAnchor.equivalent;

      checks.push({
        check: "consecutive_equation_equivalence",
        passed: ok,
        detail: ok
          ? `Verified equivalence: "${eq.raw}" matches canonical expression.`
          : `FAILED consecutive equivalence: "${eq.raw}" is NOT equivalent to "${prevExpr}" (silent coefficient/sign/identity drift detected).`,
      });

      if (!ok) {
        failures.push(
          `Equation "${eq.raw}" is not mathematically equivalent to previous canonical expression "${prevExpr}". Do NOT change coefficients, signs, or halve/double trig identities (e.g. 80 sin θ cos θ = 40 sin(2θ), never 40 sin θ cos θ = 20 sin(2θ)).`
        );
      } else {
        prevExpr = eq.rhs;
      }
    }
  } else if (!input.ellipseSpec && primaryVarEqs.length > 0) {
    const grouped = new Map<string, ExtractedEquation[]>();
    for (const eq of primaryVarEqs) {
      const sym = getDependentSymbol(eq.lhs) ?? "__other__";
      const list = grouped.get(sym) ?? [];
      list.push(eq);
      grouped.set(sym, list);
    }

    for (const [sym, groupEqs] of grouped.entries()) {
      const groupAnchor = groupEqs[0].rhs;
      if (sym !== "__other__") {
        primaryBySymbol.set(sym, groupAnchor);
      }

      let prevExpr = groupAnchor;
      for (let i = 1; i < groupEqs.length; i++) {
        const eq = groupEqs[i];
        const vsPrev = evalExprEquivalenceOnAngles(prevExpr, eq.rhs);
        const vsAnchor = evalExprEquivalenceOnAngles(groupAnchor, eq.rhs);

        if (vsPrev.tested === 0 || vsAnchor.tested === 0) {
          continue;
        }

        const ok = vsPrev.equivalent && vsAnchor.equivalent;
        checks.push({
          check: "consecutive_equation_equivalence",
          passed: ok,
          detail: ok
            ? `Verified equivalence: "${eq.raw}" matches canonical expression.`
            : `FAILED consecutive equivalence: "${eq.raw}" is NOT equivalent to "${prevExpr}" (silent coefficient/sign/identity drift detected).`,
        });

        if (!ok) {
          failures.push(
            `Equation "${eq.raw}" is not mathematically equivalent to previous canonical expression "${prevExpr}".`
          );
        } else {
          prevExpr = eq.rhs;
        }
      }
    }
  }

  // 2. Explicitly detect any standalone "40 sin θ cos θ = 20 sin(2θ)" drift inside steps or narration when ellipse productCoeff = 80
  const allStepText = [
    ...input.stepMathLatex,
    ...(input.stepNarrations ?? []),
  ].join("\n");

  if (input.ellipseSpec) {
    const wrongHalfProduct = input.ellipseSpec.productCoeff / 2;
    const wrongHalfDouble = input.ellipseSpec.doubleAngleCoeff / 2;
    const wrongHalfRegex = new RegExp(
      `\\b${wrongHalfProduct}\\s*(?:\\\\?sin\\s*(?:\\\\theta|θ)\\s*\\\\?cos\\s*(?:\\\\theta|θ)|\\\\?cos\\s*(?:\\\\theta|θ)\\s*\\\\?sin\\s*(?:\\\\theta|θ))|\\b${wrongHalfDouble}\\s*\\\\?sin\\s*\\(\\s*2\\s*(?:\\\\theta|θ)\\s*\\)`,
      "i"
    );
    if (wrongHalfRegex.test(allStepText)) {
      const msg = `Detected forbidden halved area transformation (${wrongHalfProduct} sin θ cos θ / ${wrongHalfDouble} sin(2θ)). Exact canonical identity is ${input.ellipseSpec.productCoeff} sin θ cos θ = ${input.ellipseSpec.doubleAngleCoeff} sin(2θ).`;
      checks.push({
        check: "forbidden_coefficient_halving_guard",
        passed: false,
        detail: msg,
      });
      failures.push(msg);
    }
  }

  // 3. Validate First Derivative equations against matching primary expression
  let canonicalFirstDeriv: string | null = null;
  if (firstDerivVarEqs.length > 0) {
    for (const eq of firstDerivVarEqs) {
      const targetPrimary = input.ellipseSpec
        ? canonicalPrimary
        : (() => {
            const sym = getDependentSymbol(eq.lhs);
            return sym ? (primaryBySymbol.get(sym) ?? null) : null;
          })();
      if (!targetPrimary) continue;

      const res = verifyNumericalDerivativeMatch(targetPrimary, eq.rhs, 1);
      if (!input.ellipseSpec && res.tested === 0) continue;

      checks.push({
        check: "first_derivative_verification",
        passed: res.passed,
        detail: res.passed
          ? `Verified 1st derivative: "${eq.raw}" matches derivative of "${targetPrimary}".`
          : `FAILED 1st derivative: "${eq.raw}" does not match derivative of "${targetPrimary}".`,
      });
      if (!res.passed) {
        failures.push(
          `First derivative "${eq.raw}" is incorrect for canonical function "${targetPrimary}".`
        );
      } else if (!canonicalFirstDeriv) {
        canonicalFirstDeriv = eq.rhs;
      }
    }
  }

  // 4. Validate Second Derivative equations against matching primary expression
  let canonicalSecondDeriv: string | null = null;
  if (secondDerivVarEqs.length > 0) {
    for (const eq of secondDerivVarEqs) {
      const targetPrimary = input.ellipseSpec
        ? canonicalPrimary
        : (() => {
            const sym = getDependentSymbol(eq.lhs);
            return sym ? (primaryBySymbol.get(sym) ?? null) : null;
          })();
      if (!targetPrimary) continue;

      const res = verifyNumericalDerivativeMatch(targetPrimary, eq.rhs, 2);
      if (!input.ellipseSpec && res.tested === 0) continue;

      checks.push({
        check: "second_derivative_verification",
        passed: res.passed,
        detail: res.passed
          ? `Verified 2nd derivative: "${eq.raw}" matches 2nd derivative of "${targetPrimary}".`
          : `FAILED 2nd derivative: "${eq.raw}" does not match 2nd derivative of "${targetPrimary}".`,
      });
      if (!res.passed) {
        failures.push(
          `Second derivative "${eq.raw}" is incorrect for canonical function "${targetPrimary}".`
        );
      } else if (!canonicalSecondDeriv) {
        canonicalSecondDeriv = eq.rhs;
      }
    }
  }

  // 5. Narration / Subtitle vs Canonical Board Equation Sync Check
  if (
    input.ellipseSpec &&
    input.stepNarrations &&
    input.stepNarrations.length > 0
  ) {
    const narrationCombined = input.stepNarrations.join("\n");
    const expectedDouble = input.ellipseSpec.doubleAngleCoeff;
    const expectedFirst = input.ellipseSpec.firstDerivCoeff;
    const expectedSecondAbs = Math.abs(input.ellipseSpec.secondDerivCoeff);

    const badSin2Matches = Array.from(
      narrationCombined.matchAll(
        /(-?\d+(?:\.\d+)?)\s*(?:\\?sin|sine)\s*(?:\(\s*2\s*(?:\\theta|θ|theta)\s*\)|2\s*(?:\\theta|θ|theta))/gi
      )
    );
    for (const m of badSin2Matches) {
      const coeff = Number(m[1]);
      if (
        Number.isFinite(coeff) &&
        Math.abs(coeff - expectedDouble) > 1e-6 &&
        Math.abs(coeff + expectedSecondAbs) > 1e-6
      ) {
        const msg = `Narration/subtitle coefficient mismatch: spoke "${m[0]}" instead of canonical ${expectedDouble} sin(2θ) or -${expectedSecondAbs} sin(2θ).`;
        checks.push({
          check: "canonical_narration_sync",
          passed: false,
          detail: msg,
        });
        failures.push(msg);
      }
    }

    const badCos2Matches = Array.from(
      narrationCombined.matchAll(
        /(-?\d+(?:\.\d+)?)\s*(?:\\?cos|cosine)\s*(?:\(\s*2\s*(?:\\theta|θ|theta)\s*\)|2\s*(?:\\theta|θ|theta))/gi
      )
    );
    for (const m of badCos2Matches) {
      const coeff = Number(m[1]);
      if (
        Number.isFinite(coeff) &&
        Math.abs(coeff - expectedFirst) > 1e-6
      ) {
        const msg = `Narration/subtitle derivative mismatch: spoke "${m[0]}" instead of canonical ${expectedFirst} cos(2θ).`;
        checks.push({
          check: "canonical_narration_sync",
          passed: false,
          detail: msg,
        });
        failures.push(msg);
      }
    }
  }

  return {
    checks,
    failures,
    canonicalPrimary,
    canonicalFirstDeriv,
    canonicalSecondDeriv,
  };
}

function checkSubstitutionDomainWarnings(
  problem: ParsedMathProblem,
  combinedStepsText: string
): string[] {
  const warnings: string[] = [];
  const lower = combinedStepsText.toLowerCase();

  // Guard u = t - 1/t or dividing by t^2 across t = 0 without noting improper limit / split
  const usesReciprocalSub =
    /t\s*-\s*(?:1\/t|\\frac\{1\}\{t\})|divide[^.\n]{0,40}t\^2/i.test(
      combinedStepsText
    );
  const mentionsLimitOrSplit =
    /\\lim|\blimit\b|varepsilon|epsilon|0\^?\+|improper|split|singular|undefined\s+at\s+(?:t\s*=\s*)?0/i.test(
      lower
    );

  if (
    usesReciprocalSub &&
    !mentionsLimitOrSplit &&
    ((problem.kind === "integral_equation" && problem.fixedBoundVal === 0) ||
      (problem.kind === "definite_integral" &&
        problem.lowerVal <= 0 &&
        problem.upperVal >= 0))
  ) {
    warnings.push(
      "Substitution u = t - 1/t (or dividing by t^2) is undefined at t = 0; the solution should explicitly evaluate the lower boundary as an improper limit (ε -> 0+)."
    );
  }

  return warnings;
}

export function validateMathSolution(
  input: ValidateMathSolutionInput
): MathVerificationReport {
  const now = Date.now();
  const claimedRaw = input.claimedFinalAnswer?.trim() || null;
  const stepLatex = input.stepMathLatex ?? [];
  const stepNarrations = [
    ...(input.stepText ?? []),
    ...(input.stepNarrations ?? []),
  ];
  const combinedSteps = [...stepLatex, ...stepNarrations].join("\n");

  const parsed = parseMathProblem(input.problemText);
  const ellipseSpec = parseEllipseOptimizationProblem(
    input.problemText,
    stepLatex
  );
  const checks: MathCheckItem[] = [];
  const warnings: string[] = [];

  // Always run consecutive-equation & derivative equivalence audit when steps exist
  const stepAudit = validateConsecutiveMathSteps({
    stepMathLatex: stepLatex,
    stepNarrations,
    ellipseSpec,
  });
  checks.push(...stepAudit.checks);

  // -------------------------------------------------------------------------
  // CASE 0: ELLIPSE INSCRIBED RECTANGLE OPTIMIZATION (EXACT ANALYTICAL CHECK)
  // -------------------------------------------------------------------------
  if (ellipseSpec) {
    const expectedAnswerStr = `${ellipseSpec.maxArea} sq units (at θ = π/4)`;
    const claimedValues = claimedRaw
      ? extractClaimedNumericValues(claimedRaw, combinedSteps)
      : [];

    const bestErr =
      claimedValues.length > 0
        ? Math.min(
            ...claimedValues.map((v) => Math.abs(v - ellipseSpec.maxArea))
          )
        : null;
    const finalMatches = bestErr !== null && bestErr < 1e-3;

    if (claimedRaw) {
      checks.push({
        check: "ellipse_max_area_match",
        passed: finalMatches,
        detail: finalMatches
          ? `Verified maximum area A_max = 2ab = ${ellipseSpec.maxArea} (Area = (${ellipseSpec.widthCoeff} cos θ)(${ellipseSpec.heightCoeff} sin θ) = ${ellipseSpec.productCoeff} sin θ cos θ = ${ellipseSpec.doubleAngleCoeff} sin(2θ), A' = ${ellipseSpec.firstDerivCoeff} cos(2θ), A'' = ${ellipseSpec.secondDerivCoeff} sin(2θ)).`
          : `FAILED: Claimed final answer "${claimedRaw}" does not match exact maximum area ${ellipseSpec.maxArea}.`,
      });
    }

    const hasFailures =
      stepAudit.failures.length > 0 || (Boolean(claimedRaw) && !finalMatches);

    if (hasFailures) {
      return {
        status: "failed_validation",
        summary:
          stepAudit.failures[0] ||
          `Final answer "${claimedRaw}" does not match verified maximum area ${ellipseSpec.maxArea}.`,
        problemType: ellipseSpec.kind,
        claimedAnswer: claimedRaw,
        computedAnswer: expectedAnswerStr,
        numericError: bestErr,
        checks,
        warnings,
        retried: Boolean(input.retried),
        verifiedAt: now,
      };
    }

    if (!claimedRaw) {
      return {
        status: stepAudit.checks.length > 0 ? "verified" : "needs_review",
        summary:
          stepAudit.checks.length > 0
            ? `Canonical step equations verified for ellipse optimization (A = ${ellipseSpec.productCoeff} sin θ cos θ = ${ellipseSpec.doubleAngleCoeff} sin(2θ)).`
            : "Awaiting final answer verification.",
        problemType: ellipseSpec.kind,
        claimedAnswer: null,
        computedAnswer: expectedAnswerStr,
        numericError: null,
        checks,
        warnings,
        retried: Boolean(input.retried),
        verifiedAt: now,
      };
    }

    return {
      status: "verified",
      summary: `Verified: Area = (${ellipseSpec.widthCoeff} cos θ)(${ellipseSpec.heightCoeff} sin θ) = ${ellipseSpec.productCoeff} sin θ cos θ = ${ellipseSpec.doubleAngleCoeff} sin(2θ), A' = ${ellipseSpec.firstDerivCoeff} cos(2θ), A'' = ${ellipseSpec.secondDerivCoeff} sin(2θ), max area = ${ellipseSpec.maxArea} at θ = π/4.`,
      problemType: ellipseSpec.kind,
      claimedAnswer: claimedRaw,
      computedAnswer: expectedAnswerStr,
      numericError: bestErr,
      checks,
      warnings,
      retried: Boolean(input.retried),
      verifiedAt: now,
    };
  }

  if (!parsed) {
    if (stepAudit.failures.length > 0) {
      return {
        status: "failed_validation",
        summary: stepAudit.failures[0],
        problemType: "step_equivalence_check",
        claimedAnswer: claimedRaw,
        computedAnswer: null,
        numericError: null,
        checks,
        warnings,
        retried: Boolean(input.retried),
        verifiedAt: now,
      };
    }

    return {
      status: "needs_review",
      summary:
        "Problem structure could not be automatically parsed for independent CAS/numerical verification; marked Needs Review.",
      problemType: null,
      claimedAnswer: claimedRaw,
      computedAnswer: null,
      numericError: null,
      checks:
        checks.length > 0
          ? checks
          : [
              {
                check: "problem_parsing",
                passed: false,
                detail:
                  "Automated parser did not recognize a closed-form numerical/symbolic equation or integral to independently verify.",
              },
            ],
      warnings: [
        "Manual verification recommended — AI output is never auto-marked Verified without independent validation.",
      ],
      retried: Boolean(input.retried),
      verifiedAt: now,
    };
  }
  warnings.push(...checkSubstitutionDomainWarnings(parsed, combinedSteps));

  // -------------------------------------------------------------------------
  // CASE 1: INTEGRAL EQUATION  ∫_a^x f(t) dt = C  (includes reference problem)
  // -------------------------------------------------------------------------
  if (parsed.kind === "integral_equation") {
    const integrandFn = compileMathExpression(
      parsed.integrand,
      parsed.integrationVar
    );
    if (!integrandFn) {
      return {
        status: "needs_review",
        summary: "Integrand could not be compiled for independent quadrature.",
        problemType: parsed.kind,
        claimedAnswer: claimedRaw,
        computedAnswer: null,
        numericError: null,
        checks: [
          {
            check: "integrand_compilation",
            passed: false,
            detail: `Could not compile integrand "${parsed.integrand}".`,
          },
        ],
        warnings,
        retried: Boolean(input.retried),
        verifiedAt: now,
      };
    }

    const evalIntegralAt = (xVal: number): IntegralEvaluationResult =>
      parsed.unknownBound === "upper"
        ? evaluateDefiniteIntegralRigorous(
            integrandFn,
            parsed.fixedBoundVal,
            xVal,
            1e-9
          )
        : evaluateDefiniteIntegralRigorous(
            integrandFn,
            xVal,
            parsed.fixedBoundVal,
            1e-9
          );

    const residualFn: CompiledMathFn = (xVal) => {
      const res = evalIntegralAt(xVal);
      if (!res.converged || res.value === null) return NaN;
      return res.value - parsed.targetVal;
    };

    const computedRoots = findAllRealRoots(residualFn, -15, 15, 300);
    const computedAnswerStr =
      computedRoots.length > 0
        ? computedRoots
            .map((r) => `${parsed.unknownVar} ≈ ${r.toFixed(10)}`)
            .join(", ")
        : null;

    checks.push({
      check: "independent_numerical_solve",
      passed: computedRoots.length > 0,
      detail:
        computedRoots.length > 0
          ? `Independent adaptive quadrature found ${computedRoots.length} real solution(s): ${computedAnswerStr}.`
          : "No real solution found in [-15, 15] via adaptive quadrature.",
    });

    if (!claimedRaw) {
      return {
        status: "failed_validation",
        summary:
          "No final answer was provided to validate against the integral.",
        problemType: parsed.kind,
        claimedAnswer: null,
        computedAnswer: computedAnswerStr,
        numericError: null,
        checks,
        warnings,
        retried: Boolean(input.retried),
        verifiedAt: now,
      };
    }

    const claimedVals = extractClaimedNumericValues(
      claimedRaw,
      combinedSteps,
      parsed.unknownVar
    );

    if (claimedVals.length === 0) {
      return {
        status: "needs_review",
        summary:
          "Could not extract numeric value from claimed final answer; requires review.",
        problemType: parsed.kind,
        claimedAnswer: claimedRaw,
        computedAnswer: computedAnswerStr,
        numericError: null,
        checks: [
          ...checks,
          {
            check: "answer_extraction",
            passed: false,
            detail: `Unable to evaluate claimed answer "${claimedRaw}" numerically.`,
          },
        ],
        warnings,
        retried: Boolean(input.retried),
        verifiedAt: now,
      };
    }

    let maxSubError = 0;
    let allClaimedValid = true;
    for (const cVal of claimedVals) {
      const subRes = evalIntegralAt(cVal);
      if (!subRes.converged || subRes.value === null) {
        allClaimedValid = false;
        checks.push({
          check: "original_integral_substitution",
          passed: false,
          detail: `Substituting ${parsed.unknownVar} = ${cVal} failed convergence (${subRes.note}).`,
        });
        continue;
      }
      const err = Math.abs(subRes.value - parsed.targetVal);
      if (err > maxSubError) maxSubError = err;
      const ok = err < 1e-4;
      if (!ok) allClaimedValid = false;
      checks.push({
        check: "original_integral_substitution",
        passed: ok,
        detail: ok
          ? `Substituting ${parsed.unknownVar} ≈ ${cVal.toFixed(6)} gives I(${parsed.unknownVar}) = ${subRes.value.toFixed(8)} (target ${parsed.targetVal.toFixed(8)}, error ${err.toExponential(2)}).`
          : `FAILED: Substituting ${parsed.unknownVar} = ${cVal} into the original integral gives ${subRes.value.toFixed(8)}, NOT ${parsed.targetVal.toFixed(8)} (error ${err.toFixed(6)}).`,
      });
    }

    const missingRoots = computedRoots.filter(
      (r) => !claimedVals.some((c) => Math.abs(c - r) < 1e-3)
    );
    const completenessOk = missingRoots.length === 0;
    checks.push({
      check: "all_real_roots_completeness",
      passed: completenessOk,
      detail: completenessOk
        ? "All real solutions found by independent solver are accounted for."
        : `Missing real root(s): ${missingRoots.map((r) => r.toFixed(6)).join(", ")}.`,
    });

    const passed = allClaimedValid && completenessOk;
    const status: MathVerificationStatus = passed
      ? "verified"
      : "failed_validation";

    return {
      status,
      summary: passed
        ? `Independently verified by substituting ${computedAnswerStr ?? claimedRaw} into the original definite integral (residual ${maxSubError.toExponential(2)}).`
        : `Validation failed: claimed answer "${claimedRaw}" does not satisfy the original integral (expected ${computedAnswerStr ?? "no real root"}).`,
      problemType: parsed.kind,
      claimedAnswer: claimedRaw,
      computedAnswer: computedAnswerStr,
      numericError: maxSubError,
      checks,
      warnings,
      retried: Boolean(input.retried),
      verifiedAt: now,
    };
  }

  // -------------------------------------------------------------------------
  // CASE 2: DEFINITE INTEGRAL EVALUATION  ∫_a^b f(t) dt
  // -------------------------------------------------------------------------
  if (parsed.kind === "definite_integral") {
    const integrandFn = compileMathExpression(
      parsed.integrand,
      parsed.integrationVar
    );
    if (!integrandFn) {
      return {
        status: "needs_review",
        summary: "Integrand could not be compiled for numerical verification.",
        problemType: parsed.kind,
        claimedAnswer: claimedRaw,
        computedAnswer: null,
        numericError: null,
        checks,
        warnings,
        retried: Boolean(input.retried),
        verifiedAt: now,
      };
    }

    const evalRes = evaluateDefiniteIntegralRigorous(
      integrandFn,
      parsed.lowerVal,
      parsed.upperVal,
      1e-9
    );

    checks.push({
      check: "definite_integral_quadrature",
      passed: evalRes.converged && evalRes.value !== null,
      detail: evalRes.converged
        ? `Adaptive quadrature evaluated integral to ${evalRes.value?.toFixed(8)} (${evalRes.note}).`
        : `Integral failed convergence: ${evalRes.note}`,
    });

    if (!evalRes.converged || evalRes.value === null) {
      const claimsDivergent =
        claimedRaw !== null &&
        /\b(diverg|does\s+not\s+exist|undefined|infinity|∞)\b/i.test(claimedRaw);
      return {
        status: claimsDivergent ? "verified" : "failed_validation",
        summary: claimsDivergent
          ? "Confirmed integral is divergent / improper without finite value."
          : `Integral appears divergent or has an interior singularity (${evalRes.note}).`,
        problemType: parsed.kind,
        claimedAnswer: claimedRaw,
        computedAnswer: "Divergent / Undefined",
        numericError: null,
        checks,
        warnings,
        retried: Boolean(input.retried),
        verifiedAt: now,
      };
    }

    const computedAnswerStr = `${Number(evalRes.value.toFixed(8))}`;
    if (!claimedRaw) {
      return {
        status: "failed_validation",
        summary: "Missing final answer for definite integral.",
        problemType: parsed.kind,
        claimedAnswer: null,
        computedAnswer: computedAnswerStr,
        numericError: null,
        checks,
        warnings,
        retried: Boolean(input.retried),
        verifiedAt: now,
      };
    }

    const claimedVals = extractClaimedNumericValues(
      claimedRaw,
      combinedSteps,
      "I"
    );
    if (claimedVals.length === 0) {
      return {
        status: "needs_review",
        summary: "Could not numerically evaluate claimed integral result.",
        problemType: parsed.kind,
        claimedAnswer: claimedRaw,
        computedAnswer: computedAnswerStr,
        numericError: null,
        checks,
        warnings,
        retried: Boolean(input.retried),
        verifiedAt: now,
      };
    }

    const bestErr = Math.min(
      ...claimedVals.map((v) => Math.abs(v - evalRes.value!))
    );
    const relTol = 1e-4 * Math.max(1, Math.abs(evalRes.value));
    const ok = bestErr <= relTol;

    checks.push({
      check: "definite_integral_match",
      passed: ok,
      detail: ok
        ? `Claimed value matches independent quadrature (${evalRes.value.toFixed(8)}, error ${bestErr.toExponential(2)}).`
        : `Mismatch: claimed "${claimedRaw}" differs from independent value ${evalRes.value.toFixed(8)} by ${bestErr.toFixed(6)}.`,
    });

    return {
      status: ok ? "verified" : "failed_validation",
      summary: ok
        ? `Verified definite integral value ≈ ${computedAnswerStr} (error ${bestErr.toExponential(2)}).`
        : `Validation failed: independent quadrature gives ≈ ${computedAnswerStr}, contradicting "${claimedRaw}".`,
      problemType: parsed.kind,
      claimedAnswer: claimedRaw,
      computedAnswer: computedAnswerStr,
      numericError: bestErr,
      checks,
      warnings,
      retried: Boolean(input.retried),
      verifiedAt: now,
    };
  }

  // -------------------------------------------------------------------------
  // CASE 3: ALGEBRAIC / TRANSCENDENTAL EQUATION  LHS(x) = RHS(x)
  // -------------------------------------------------------------------------
  if (parsed.kind === "algebraic_equation") {
    const fnL = compileMathExpression(parsed.lhs, parsed.varName);
    const fnR = compileMathExpression(parsed.rhs, parsed.varName);
    if (!fnL || !fnR) {
      return {
        status: "needs_review",
        summary: "Equation could not be compiled for independent root checks.",
        problemType: parsed.kind,
        claimedAnswer: claimedRaw,
        computedAnswer: null,
        numericError: null,
        checks,
        warnings,
        retried: Boolean(input.retried),
        verifiedAt: now,
      };
    }

    const diffFn: CompiledMathFn = (x) => {
      const l = fnL(x);
      const r = fnR(x);
      return Number.isFinite(l) && Number.isFinite(r) ? l - r : NaN;
    };

    const computedRoots = findAllRealRoots(diffFn, -30, 30, 600);
    const computedAnswerStr =
      computedRoots.length > 0
        ? computedRoots
            .map((r) => `${parsed.varName} = ${Number(r.toFixed(6))}`)
            .join(", ")
        : "No real solution";

    checks.push({
      check: "independent_root_scan",
      passed: true,
      detail: `Scanned [-30, 30] and found ${computedRoots.length} valid real root(s): ${computedAnswerStr}.`,
    });

    if (!claimedRaw) {
      return {
        status: "failed_validation",
        summary: "No final answer provided for equation.",
        problemType: parsed.kind,
        claimedAnswer: null,
        computedAnswer: computedAnswerStr,
        numericError: null,
        checks,
        warnings,
        retried: Boolean(input.retried),
        verifiedAt: now,
      };
    }

    if (
      computedRoots.length === 0 &&
      /\b(no\s+real\s+solution|no\s+solution|none|empty)\b/i.test(claimedRaw)
    ) {
      return {
        status: "verified",
        summary: "Confirmed no real solution exists on the valid domain.",
        problemType: parsed.kind,
        claimedAnswer: claimedRaw,
        computedAnswer: "No real solution",
        numericError: 0,
        checks,
        warnings,
        retried: Boolean(input.retried),
        verifiedAt: now,
      };
    }

    const claimedVals = extractClaimedNumericValues(
      claimedRaw,
      combinedSteps,
      parsed.varName
    );
    if (claimedVals.length === 0) {
      return {
        status: "needs_review",
        summary: "Could not extract numeric root(s) from claimed answer.",
        problemType: parsed.kind,
        claimedAnswer: claimedRaw,
        computedAnswer: computedAnswerStr,
        numericError: null,
        checks,
        warnings,
        retried: Boolean(input.retried),
        verifiedAt: now,
      };
    }

    let maxErr = 0;
    let allValid = true;

    for (const cVal of claimedVals) {
      const l = fnL(cVal);
      const r = fnR(cVal);
      if (!Number.isFinite(l) || !Number.isFinite(r)) {
        allValid = false;
        checks.push({
          check: "domain_and_singularity_check",
          passed: false,
          detail: `Domain violation / division by zero at ${parsed.varName} = ${cVal} in the original equation.`,
        });
        continue;
      }
      const err = Math.abs(l - r);
      if (err > maxErr) maxErr = err;
      const ok = err < 1e-4 * Math.max(1, Math.abs(l), Math.abs(r));
      if (!ok) allValid = false;
      checks.push({
        check: "original_equation_substitution",
        passed: ok,
        detail: ok
          ? `Substituting ${parsed.varName} = ${cVal} satisfies LHS = ${l.toFixed(6)}, RHS = ${r.toFixed(6)}.`
          : `Extraneous or wrong root: at ${parsed.varName} = ${cVal}, LHS = ${l.toFixed(6)} != RHS = ${r.toFixed(6)}.`,
      });
    }

    const missingRoots = computedRoots.filter(
      (r) => !claimedVals.some((c) => Math.abs(c - r) < 1e-3)
    );
    const complete = missingRoots.length === 0;
    checks.push({
      check: "all_real_roots_completeness",
      passed: complete,
      detail: complete
        ? "All real solutions in domain are included."
        : `Missing real root(s): ${missingRoots.map((r) => Number(r.toFixed(6))).join(", ")}.`,
    });

    const passed = allValid && complete;
    return {
      status: passed ? "verified" : "failed_validation",
      summary: passed
        ? `Independently verified all real solution(s): ${computedAnswerStr}.`
        : `Validation failed: claimed "${claimedRaw}" does not match valid real solution(s) (${computedAnswerStr}).`,
      problemType: parsed.kind,
      claimedAnswer: claimedRaw,
      computedAnswer: computedAnswerStr,
      numericError: maxErr,
      checks,
      warnings,
      retried: Boolean(input.retried),
      verifiedAt: now,
    };
  }

  // -------------------------------------------------------------------------
  // CASE 4: CONSTANT EXPRESSION EVALUATION (includes inverse trig branches)
  // -------------------------------------------------------------------------
  const expected = evaluateConstantExpression(parsed.expression);
  if (expected === null || !Number.isFinite(expected)) {
    return {
      status: "needs_review",
      summary: "Expression could not be evaluated to a finite constant.",
      problemType: parsed.kind,
      claimedAnswer: claimedRaw,
      computedAnswer: null,
      numericError: null,
      checks,
      warnings,
      retried: Boolean(input.retried),
      verifiedAt: now,
    };
  }

  const computedAnswerStr = `${Number(expected.toFixed(8))}`;
  if (!claimedRaw) {
    return {
      status: "failed_validation",
      summary: "No final answer provided.",
      problemType: parsed.kind,
      claimedAnswer: null,
      computedAnswer: computedAnswerStr,
      numericError: null,
      checks,
      warnings,
      retried: Boolean(input.retried),
      verifiedAt: now,
    };
  }

  const claimedVals = extractClaimedNumericValues(claimedRaw, combinedSteps);
  if (claimedVals.length === 0) {
    return {
      status: "needs_review",
      summary: "Could not parse claimed constant answer.",
      problemType: parsed.kind,
      claimedAnswer: claimedRaw,
      computedAnswer: computedAnswerStr,
      numericError: null,
      checks,
      warnings,
      retried: Boolean(input.retried),
      verifiedAt: now,
    };
  }

  const bestErr = Math.min(...claimedVals.map((v) => Math.abs(v - expected)));
  const ok = bestErr < 1e-4 * Math.max(1, Math.abs(expected));
  checks.push({
    check: "constant_and_branch_verification",
    passed: ok,
    detail: ok
      ? `Expression evaluates to ${expected.toFixed(8)} (principal branches respected, error ${bestErr.toExponential(2)}).`
      : `Mismatch: expression evaluates to ${expected.toFixed(8)}, contradicting claimed "${claimedRaw}".`,
  });

  return {
    status: ok ? "verified" : "failed_validation",
    summary: ok
      ? `Verified value ≈ ${computedAnswerStr}.`
      : `Validation failed: expected ≈ ${computedAnswerStr}, got "${claimedRaw}".`,
    problemType: parsed.kind,
    claimedAnswer: claimedRaw,
    computedAnswer: computedAnswerStr,
    numericError: bestErr,
    checks,
    warnings,
    retried: Boolean(input.retried),
    verifiedAt: now,
  };
}

// ============================================================================
// PRACTICE QUESTION / MCQ ANSWER-KEY QUALITY VALIDATOR (PART 7)
// ============================================================================

export interface PracticeMcqCandidate {
  question: string;
  options: string[];
  answerIndex: number;
  explanation: string;
}

export interface PracticeMcqValidationResult {
  valid: boolean;
  status: MathVerificationStatus;
  issues: string[];
  correctedAnswerIndex?: number;
}

function hasBalancedMathDelimiters(text: string): boolean {
  const withoutDouble = text.replace(/\$\$/g, "");
  const singleCount = (withoutDouble.match(/(?<!\\)\$/g) ?? []).length;
  return singleCount % 2 === 0;
}

export function validatePracticeMcq(
  mcq: PracticeMcqCandidate
): PracticeMcqValidationResult {
  const issues: string[] = [];

  if (!mcq.question || mcq.question.trim().length < 5) {
    issues.push("Question text is empty or too short.");
  }
  if (!mcq.explanation || mcq.explanation.trim().length < 5) {
    issues.push("Explanation is missing or too short.");
  }
  if (!Array.isArray(mcq.options) || mcq.options.length < 2) {
    issues.push("MCQ must have at least 2 options.");
  }
  if (
    !Number.isInteger(mcq.answerIndex) ||
    mcq.answerIndex < 0 ||
    mcq.answerIndex >= mcq.options.length
  ) {
    issues.push("answerIndex is out of range.");
  }

  // Check duplicate options (both textually and numerically when options are math values)
  const seenText = new Set<string>();
  const optionNumericValues: Array<number | null> = [];
  for (let i = 0; i < mcq.options.length; i++) {
    const opt = mcq.options[i].trim();
    const normKey =
      normalizeMathExpression(opt).toLowerCase() || opt.toLowerCase();
    if (seenText.has(normKey)) {
      issues.push(`Duplicate option detected at index ${i}: "${opt}".`);
    }
    seenText.add(normKey);

    const vals = extractClaimedNumericValues(opt);
    optionNumericValues.push(vals.length === 1 ? vals[0] : null);
  }

  // Check consistent LaTeX delimiters
  if (
    !hasBalancedMathDelimiters(mcq.question) ||
    !hasBalancedMathDelimiters(mcq.explanation) ||
    mcq.options.some((o) => !hasBalancedMathDelimiters(o))
  ) {
    issues.push("Unbalanced $ math delimiters detected in MCQ.");
  }

  if (issues.length > 0) {
    return { valid: false, status: "failed_validation", issues };
  }

  // Independent mathematical answer-key check if the question is parseable
  const parsed = parseMathProblem(mcq.question);
  if (!parsed) {
    return { valid: true, status: "needs_review", issues: [] };
  }

  const matchingOptionIndices: number[] = [];
  for (let i = 0; i < mcq.options.length; i++) {
    const report = validateMathSolution({
      problemText: mcq.question,
      claimedFinalAnswer: mcq.options[i],
    });
    if (report.status === "verified") {
      matchingOptionIndices.push(i);
    }
  }

  if (matchingOptionIndices.length === 0) {
    const allNumeric = optionNumericValues.every((v) => v !== null);
    if (allNumeric) {
      issues.push(
        "Independent mathematical check found NO option matching the verified solution."
      );
      return { valid: false, status: "failed_validation", issues };
    }
    return { valid: true, status: "needs_review", issues: [] };
  }

  if (matchingOptionIndices.length > 1) {
    issues.push(
      `Ambiguous MCQ: multiple options (${matchingOptionIndices.join(", ")}) are mathematically equivalent/correct.`
    );
    return { valid: false, status: "failed_validation", issues };
  }

  const verifiedIdx = matchingOptionIndices[0];
  if (verifiedIdx !== mcq.answerIndex) {
    issues.push(
      `Incorrect answer key: marked index ${mcq.answerIndex} ("${mcq.options[mcq.answerIndex]}"), but independent verification proved index ${verifiedIdx} ("${mcq.options[verifiedIdx]}").`
    );
    return {
      valid: false,
      status: "failed_validation",
      issues,
      correctedAnswerIndex: verifiedIdx,
    };
  }

  return { valid: true, status: "verified", issues: [] };
}