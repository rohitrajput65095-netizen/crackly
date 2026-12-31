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
  // Explicitly include Latin-1 superscripts ¹²³ alongside U+2070..U+2079
  s = s.replace(
    /∫\s*([₀-₉₋₊ₓₜₐₙ∞]+)\s*([⁰¹²³⁴-⁹⁻⁺ˣᵗⁿ∞]+)/g,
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

  // Convert remaining Unicode superscript runs including ¹²³ (e.g. t² + 1 -> t^2 + 1)
  s = s.replace(/([⁰¹²³⁴-⁹⁻⁺ˣᵗⁿ]+)/g, (_m, run: string) => {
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
        lower.length > lowerVar.length &&
        lower.endsWith(lowerVar) &&
        FUNCS.has(lower.slice(0, -lowerVar.length))
      ) {
        raw.push({ type: "id", value: lower.slice(0, -lowerVar.length) });
        raw.push({ type: "id", value: lowerVar });
      } else if (
        lower.length > lowerVar.length &&
        lower.startsWith(lowerVar) &&
        FUNCS.has(lower.slice(lowerVar.length))
      ) {
        raw.push({ type: "id", value: lowerVar });
        raw.push({ type: "id", value: lower.slice(lowerVar.length) });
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

  if (a > b) {
    const rev = evaluateDefiniteIntegralRigorous(fn, b, a, tol);
    return {
      ...rev,
      value: rev.value !== null ? -rev.value : null,
    };
  }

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

  if (!Number.isFinite(a) && a < 0) {
    return evaluateDefiniteIntegralRigorous((u) => fn(-u), -b, Infinity, tol);
  }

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

  const leftBad = !Number.isFinite(fn(a)) || Math.abs(fn(a)) > 1e7;
  const rightBad = !Number.isFinite(fn(b)) || Math.abs(fn(b)) > 1e7;

  if (leftBad && !rightBad) {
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

function numericalSecondDerivative(
  fn: CompiledMathFn,
  x: number,
  h = 1e-4
): number | null {
  const f1 = fn(x + h);
  const f0 = fn(x);
  const f_1 = fn(x - h);
  if (!Number.isFinite(f1) || !Number.isFinite(f0) || !Number.isFinite(f_1)) {
    return null;
  }
  const d2 = (f1 - 2 * f0 + f_1) / (h * h);
  return Number.isFinite(d2) ? d2 : null;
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

  // Plain-English definite integral: "integral of x^2 on [0, 1]" or "integral of x from 0 to 2"
  if (!pre.includes("=") && !pre.includes("\\int")) {
    const wordBracket =
      /\b(?:definite\s+)?(?:integral|integrate)\s+(?:of\s+)?([^\n,;]+?)\s+(?:on|over|in)\s*\[\s*([^,\]]+)\s*,\s*([^\]]+)\s*\]/i.exec(
        pre
      );
    const wordFromTo =
      /\b(?:definite\s+)?(?:integral|integrate)\s+(?:of\s+)?([^\n,;]+?)\s+from\s+(?:[a-zA-Z]\s*=\s*)?([^\s,;]+)\s+to\s+(?:[a-zA-Z]\s*=\s*)?([^\s,;.?]+)/i.exec(
        pre
      );
    const wm = wordBracket ?? wordFromTo;
    if (wm) {
      const rawIntegrand = wm[1].replace(/\s*d[xt]\s*$/i, "").trim();
      const loVal = evaluateConstantExpression(wm[2].trim());
      const hiVal = evaluateConstantExpression(wm[3].trim());
      const v = /\bt\b/.test(rawIntegrand) && !/\bx\b/.test(rawIntegrand) ? "t" : "x";
      if (
        loVal !== null &&
        hiVal !== null &&
        compileMathExpression(rawIntegrand, v)
      ) {
        return {
          kind: "definite_integral",
          integrand: rawIntegrand,
          integrationVar: v,
          lowerVal: loVal,
          upperVal: hiVal,
          lowerRaw: wm[2].trim(),
          upperRaw: wm[3].trim(),
        };
      }
    }
  }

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

  const pmRegex = /(?:\\pm|±)\s*([^,;\n\s)]+(?:\([^)]*\))?)/g;
  let pmMatch: RegExpExecArray | null;
  while ((pmMatch = pmRegex.exec(pre)) !== null) {
    const v = evaluateConstantExpression(pmMatch[1], constants);
    if (v !== null) {
      pushVal(v);
      pushVal(-v);
    }
  }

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
        .replace(
          /\\(?:text|mathrm)\{[^}]*\}\s*(?:\^\s*\{?\s*[23]\s*\}?|[²³])?/g,
          " "
        )
        .replace(/\([^)]*(?:\\?theta|θ|\bat\b)[^)]*\)/gi, " ")
        .replace(
          /\b(?:sq\.?\s*units?|square\s+units?|cubic\s+units?|units?(?:\s*\^?[23]|[²³])?|cm\^?[23]?|m\^?[23]?|cm[²³]|m[²³])\b/gi,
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
  widthCoeff: number;
  heightCoeff: number;
  productCoeff: number;
  doubleAngleCoeff: number;
  firstDerivCoeff: number;
  secondDerivCoeff: number;
  maxArea: number;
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

function normalizeTrigExprForEval(
  raw: string,
  compileVar: "x" | "y" = "x"
): string {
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
    .replace(/\\(sin|cos|tan|sec|csc|cot)\b/g, " $1 ");

  if (compileVar === "x") {
    s = s.replace(/\\theta|θ/g, " x ");
  }

  s = s.replace(/\s+/g, " ").trim();

  s = s
    .replace(/\b(?:sq\.?\s*units?|square\s+units?|units?\^?2?)\b.*$/i, "")
    .replace(/[,.;:]+$/g, "")
    .trim();

  s = s.replace(
    /\b(sin|cos|tan)\s*\^\s*\{?(\d+)\}?\s*(?:\(([^()]+)\)|([a-zA-Z]))/g,
    (
      _m,
      fn: string,
      pow: string,
      parenArg: string | undefined,
      bareArg: string | undefined
    ) => `(${fn}(${(parenArg ?? bareArg ?? compileVar).trim()}))^${pow}`
  );

  s = s.replace(
    new RegExp(`\\b(sin|cos|tan)\\s+(\\d*\\s*${compileVar})\\b`, "g"),
    (_m, fn: string, arg: string) => `${fn}(${arg.replace(/\s+/g, "")})`
  );

  s = s
    .replace(/\s*\(\s*/g, "(")
    .replace(/\s*\)\s*/g, ")")
    .replace(/(\d)\s*(?=[a-zA-Z(\[])/g, "$1*")
    .replace(/[)\]]\s*(?=[a-zA-Z0-9(\[])/g, (m) => `${m[0]}*`)
    .replace(
      new RegExp(`\\b(${compileVar})\\s+(?=(?:sin|cos|tan|pi)\\b)`, "g"),
      "$1*"
    )
    .replace(/\s+/g, " ")
    .trim();

  return s;
}

function evalExprEquivalenceOnAngles(
  exprA: string,
  exprB: string,
  samplePoints = [0.22, 0.48, 0.7853981633974483, 1.05, 1.32],
  compileVar: "x" | "y" = "x"
): { equivalent: boolean; tested: number; maxRelErr: number | null } {
  const normA = normalizeTrigExprForEval(exprA, compileVar);
  const normB = normalizeTrigExprForEval(exprB, compileVar);
  const fA = compileMathExpression(normA, compileVar);
  const fB = compileMathExpression(normB, compileVar);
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
  samplePoints = [0.25, 0.52, 0.85, 1.18],
  compileVar: "x" | "y" = "x"
): { passed: boolean; tested: number; maxRelErr: number | null } {
  const baseFn = compileMathExpression(
    normalizeTrigExprForEval(baseExpr, compileVar),
    compileVar
  );
  const derivFn = compileMathExpression(
    normalizeTrigExprForEval(derivExpr, compileVar),
    compileVar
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
    /^(?:a|area|volume|a\s*\(\\?theta\)|a\s*\(θ\)|a\s*\(x\)|a\s*\(y\)|v\s*\(x\)|f\s*\(x\))$/i.test(
      lhs.replace(/\\(?:text|mathrm|textbf)\{([^{}]+)\}/g, "$1").trim()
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
    .replace(/\\\\(?:\[[^\]]*\])?/g, "\n")
    .split(/\n+/)
    .map((line) => line.replace(/&/g, " ").replace(/\$\$?/g, "").trim())
    .filter(Boolean);
}

function splitTopLevelCommas(str: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch === "(" || ch === "{" || ch === "[") depth += 1;
    else if (ch === ")" || ch === "}" || ch === "]") {
      depth = Math.max(0, depth - 1);
    } else if (ch === "," && depth === 0) {
      parts.push(str.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(str.slice(start));
  return parts;
}

export function extractEquationChain(
  stepMathLatex: string[]
): ExtractedEquation[] {
  const equations: ExtractedEquation[] = [];

  stepMathLatex.forEach((block, stepIndex) => {
    let lastLhs = "";
    let lastKind: ExtractedEquation["kind"] = "other";

    for (const line of splitLatexLines(block)) {
      if (!line.includes("=")) continue;
      const isOriginalContinuation = /^\s*=/.test(line);

      const cleaned = line
        .replace(
          /\\(?:text|mathrm|textbf)\{([^{}]*)\}\s*(?:\^\s*\{?\s*[23]\s*\}?|[²³])?/g,
          (_m, inner: string) => {
            const trimmed = inner.trim();
            if (!trimmed) return " ";
            if (
              /^(?:cm|mm|m|km|in|ft|sq\.?\s*units?|square\s+units?|cubic\s+units?|units?)$/i.test(
                trimmed
              )
            ) {
              return " ";
            }
            if (
              /\b(?:at|when|where|for|since|because|hence|so|therefore|max(?:imum)?|min(?:imum)?|and|or|if|gives?|implies|valid|reject)\b|[,;:]/i.test(
                trimmed
              )
            ) {
              return " ; ";
            }
            return ` ${trimmed} `;
          }
        )
        .replace(/\\(?:quad|qquad)\b/g, " ; ")
        .replace(
          /\\(?:leq|le|geq|ge|neq|ne|approx|implies|Rightarrow|iff|therefore)(?![a-zA-Z])/g,
          " ; "
        )
        .replace(/[<>]/g, " ; ")
        .trim();

      const rawClauses = cleaned
        .split(";")
        .flatMap((c) => splitTopLevelCommas(c))
        .map((c) => c.trim())
        .filter(Boolean);

      rawClauses.forEach((clause, clauseIdx) => {
        if (!clause.includes("=")) return;
        const parts = clause
          .split("=")
          .map((p) => p.trim())
          .filter(Boolean);

        if (
          clauseIdx === 0 &&
          isOriginalContinuation &&
          clause.startsWith("=") &&
          parts.length >= 1 &&
          lastLhs
        ) {
          for (const rhs of parts) {
            equations.push({
              raw: `${lastLhs} = ${rhs}`,
              lhs: lastLhs,
              rhs,
              kind: lastKind,
              stepIndex,
            });
          }
          return;
        }

        if (clause.startsWith("=") || parts.length < 2) return;
        const lhs = parts[0];
        const kind = classifyEquationLhs(lhs);
        if (kind !== "other") {
          lastLhs = lhs;
          lastKind = kind;
        }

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
      });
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

// ============================================================================
// Q02 + Q03: PARABOLA TANGENT-TRIANGLE & CANONICAL OPTIMIZATION VERIFIER
// ============================================================================

interface ParabolaTangentSpec {
  c: number;
  k: number;
  aOpt: number;
  minArea: number;
  xInterceptAtOpt: number;
  yInterceptAtOpt: number;
  asksMax: boolean;
  asksMin: boolean;
}

function parseParabolaTangentTriangleProblem(
  problemText: string
): ParabolaTangentSpec | null {
  const pre = preprocessUnicodeMath(problemText);
  const low = pre.toLowerCase();

  const hasTangent = /\btangent\b/.test(low);
  const hasTriangleOrAxes =
    /\b(triangle|coordinate\s+axes|x[-\s]?axis\s+and\s+y[-\s]?axis|axes)\b/.test(
      low
    );
  const hasArea = /\barea\b/.test(low);
  if (!hasTangent || !hasTriangleOrAxes || !hasArea) return null;

  const eqMatch =
    /y\s*=\s*(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)?\s*\*?\s*x\^\{?2\}?/i.exec(
      pre
    );
  if (!eqMatch) return null;

  const c = Number(eqMatch[1]);
  const k = eqMatch[2] ? Number(eqMatch[2]) : 1;
  if (!Number.isFinite(c) || c <= 0 || !Number.isFinite(k) || k <= 0) {
    return null;
  }

  const aOpt = Math.sqrt(c / (3 * k));
  const yInterceptAtOpt = c + k * aOpt * aOpt;
  const xInterceptAtOpt = yInterceptAtOpt / (2 * k * aOpt);
  const minArea = 0.5 * xInterceptAtOpt * yInterceptAtOpt;

  return {
    c,
    k,
    aOpt,
    minArea,
    xInterceptAtOpt,
    yInterceptAtOpt,
    asksMax: /\b(maximi[sz]e|maximum|largest|greatest)\b/.test(low),
    asksMin: /\b(minimi[sz]e|minimum|smallest|least)\b/.test(low),
  };
}

function validateParabolaTangentTriangle(input: {
  spec: ParabolaTangentSpec;
  claimedRaw: string | null;
  stepMathLatex: string[];
  stepNarrations: string[];
  existingChecks: MathCheckItem[];
  retried?: boolean;
  now: number;
}): MathVerificationReport {
  const { spec, claimedRaw, stepMathLatex, stepNarrations, now } = input;
  const checks: MathCheckItem[] = [...input.existingChecks];
  const warnings: string[] = [];
  const failures: string[] = [];

  const aOptFmt = Number(spec.aOpt.toFixed(6));
  const aOptSq = spec.c / (3 * spec.k);
  const minAreaFmt = Number(spec.minArea.toFixed(6));
  const computedAnswerStr = `Minimum area = ${minAreaFmt} at a = ${aOptFmt}; no finite maximum (unbounded as a -> 0+ or a -> ∞)`;

  const combinedText = preprocessUnicodeMath(
    [...stepMathLatex, ...stepNarrations, claimedRaw ?? ""].join("\n")
  );

  // Q02: Detect contradictory intermediate stationary point claims in narration/math (e.g. a^2 = 12 or a = 2√3 when a = 2)
  const aSqMatches = Array.from(
    combinedText.matchAll(/\ba\s*\^\s*\{?2\}?\s*=\s*([^,;.\n$]+)/gi)
  );
  for (const m of aSqMatches) {
    const rhsClean = m[1]
      .replace(/\b(?:or|and|so|since|gives|which|is|for|when|where)\b[\s\S]*$/i, "")
      .trim();
    const val = evaluateConstantExpression(rhsClean);
    if (
      val !== null &&
      Number.isFinite(val) &&
      val > 0 &&
      Math.abs(val - aOptSq) > 1e-2 &&
      Math.abs(val - spec.c) < 1e-2
    ) {
      const msg = `Stationary point contradiction in derivation/narration: stated "${m[0].trim()}" (a² = ${val}), whereas S'(a) = 0 requires 3ka² = ${spec.c} => a² = ${Number(aOptSq.toFixed(4))} (a = ${aOptFmt}).`;
      checks.push({
        check: "canonical_narration_sync",
        passed: false,
        detail: msg,
      });
      failures.push(msg);
    }
  }

  const aValMatches = Array.from(
    combinedText.matchAll(/(?<![a-zA-Z])a\s*=\s*([^,;.\n$]+)/gi)
  );
  for (const m of aValMatches) {
    const rhsClean = m[1]
      .replace(/\b(?:or|and|so|since|gives|which|is|for|when|where|units?|sq)\b[\s\S]*$/i, "")
      .trim();
    const val = evaluateConstantExpression(rhsClean);
    // Ignore symbolic/domain probes like a = 0 or a = 1 used for sign testing unless it equals sqrt(c/k)
    const rootC = Math.sqrt(spec.c / spec.k);
    if (
      val !== null &&
      Number.isFinite(val) &&
      val > 0 &&
      Math.abs(val - spec.aOpt) > 1e-2 &&
      Math.abs(val - rootC) < 2e-2
    ) {
      const msg = `Contradictory stationary point claim "${m[0].trim()}" (a ≈ ${val.toFixed(4)} = √(${spec.c}/${spec.k})). The unique positive stationary point of S(a) is a = ${aOptFmt}.`;
      checks.push({
        check: "canonical_narration_sync",
        passed: false,
        detail: msg,
      });
      failures.push(msg);
    }
  }

  // Q03: Catch wrong sign in tangent intercepts (c - k a^2 instead of c + k a^2)
  const wrongInterceptRe = new RegExp(
    `(?:y[-\\s]?intercept|x[-\\s]?intercept)[^\\n]{0,36}${spec.c}\\s*-\\s*${spec.k === 1 ? "" : spec.k}\\s*a\\^2`,
    "i"
  );
  if (wrongInterceptRe.test(combinedText)) {
    const msg = `Intercept sign error detected: for y = ${spec.c} - ${spec.k === 1 ? "" : spec.k}x², the tangent at (a, ${spec.c} - ${spec.k === 1 ? "" : spec.k}a²) has y-intercept (${spec.c} + ${spec.k === 1 ? "" : spec.k}a²), NOT minus.`;
    checks.push({
      check: "tangent_intercept_verification",
      passed: false,
      detail: msg,
    });
    failures.push(msg);
  }

  if (!claimedRaw) {
    return {
      status: failures.length > 0 ? "failed_validation" : "needs_review",
      summary:
        failures[0] ??
        `Awaiting final answer verification (expected: ${computedAnswerStr}).`,
      problemType: "parabola_tangent_triangle_optimization",
      claimedAnswer: null,
      computedAnswer: computedAnswerStr,
      numericError: null,
      checks,
      warnings,
      retried: Boolean(input.retried),
      verifiedAt: now,
    };
  }

  const lowClaim = claimedRaw.toLowerCase();
  const statesUnboundedMax =
    /\b(no\s+finite\s+max(?:imum)?|no\s+max(?:imum)?|unbounded|does\s+not\s+exist|tends\s+to\s+infinity|approaches\s+infinity|infinit(?:e|y))\b|∞/i.test(
      lowClaim
    );
  const claimsFiniteMax =
    /\bmax(?:imum)?\s*(?:area\s*)?(?:=|is|of)\s*\$?\s*\d+/i.test(claimedRaw) &&
    !statesUnboundedMax;

  if (claimsFiniteMax || (spec.asksMax && !spec.asksMin && !statesUnboundedMax)) {
    const msg = `Invalid finite maximum claim: S(a) = (${spec.c} + ${spec.k === 1 ? "" : spec.k}a²)²/(${4 * spec.k}a) has NO finite maximum on a > 0 (S(a) -> ∞ as a -> 0+ and a -> ∞); its unique stationary point a = ${aOptFmt} is a strict MINIMUM of ${minAreaFmt}.`;
    checks.push({
      check: "optimization_unbounded_maximum_guard",
      passed: false,
      detail: msg,
    });
    failures.push(msg);
  } else {
    checks.push({
      check: "optimization_unbounded_maximum_guard",
      passed: true,
      detail: "Correctly avoids claiming a false finite maximum on a > 0.",
    });
  }

  const claimedNums = extractOptimizationAnswerNumbers(claimedRaw);
  const mentionsMin = /\b(min(?:imum)?|least|smallest)\b/i.test(lowClaim);

  // Check if any claimed minimum area matches minArea (or if only unbounded max is stated cleanly)
  if (mentionsMin || claimedNums.length > 0) {
    const minMatched = claimedNums.some(
      (n) => Math.abs(n - spec.minArea) <= 1e-2 * Math.max(1, spec.minArea)
    );
    const aMatched = claimedNums.some(
      (n) => Math.abs(n - spec.aOpt) <= 1e-2 * Math.max(1, spec.aOpt)
    );

    if (mentionsMin && !minMatched) {
      const msg = `Minimum area mismatch: claimed "${claimedRaw}", but exact minimum area is ${minAreaFmt} at a = ${aOptFmt}.`;
      checks.push({
        check: "optimization_minimum_value_match",
        passed: false,
        detail: msg,
      });
      failures.push(msg);
    } else if (claimedNums.length > 0 && !minMatched && !aMatched && !statesUnboundedMax) {
      const msg = `Claimed value "${claimedRaw}" does not match verified stationary point a = ${aOptFmt} or minimum area ${minAreaFmt}.`;
      checks.push({
        check: "optimization_minimum_value_match",
        passed: false,
        detail: msg,
      });
      failures.push(msg);
    } else if (minMatched) {
      checks.push({
        check: "optimization_minimum_value_match",
        passed: true,
        detail: `Verified strict minimum area = ${minAreaFmt} at a = ${aOptFmt} (S''(${aOptFmt}) > 0).`,
      });
    }
  }

  const passed = failures.length === 0;
  return {
    status: passed ? "verified" : "failed_validation",
    summary: passed
      ? `Independently verified parabola tangent triangle optimization: ${computedAnswerStr}.`
      : failures[0],
    problemType: "parabola_tangent_triangle_optimization",
    claimedAnswer: claimedRaw,
    computedAnswer: computedAnswerStr,
    numericError: passed ? 0 : null,
    checks,
    warnings,
    retried: Boolean(input.retried),
    verifiedAt: now,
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

  const detectEquationVariable = (
    lhsRaw: string,
    rhsRaw: string
  ): "theta" | "x" | "y" | null => {
    const rhsClean = rhsRaw.replace(
      /\\(?:text|mathrm|textbf)\{[^{}]*\}/g,
      " "
    );
    const hasTheta = /\\theta|θ|\b(?:sin|cos|tan)\b/i.test(rhsClean);
    const hasX = /(?<![a-zA-Z])x(?![a-zA-Z])/i.test(rhsClean);
    const hasY = /(?<![a-zA-Z])y(?![a-zA-Z])/i.test(rhsClean);

    if (hasX && hasY) return null;
    if (hasTheta) return "theta";

    const lhs = lhsRaw.toLowerCase();
    if (/\\theta|θ|theta/.test(lhs)) return "theta";
    if (/\(\s*x\s*\)|\/\s*d\s*x\b|\{\s*d\s*x(?:\^?\{?2\}?)?\s*\}/.test(lhs)) {
      return hasY ? null : "x";
    }
    if (/\(\s*y\s*\)|\/\s*d\s*y\b|\{\s*d\s*y(?:\^?\{?2\}?)?\s*\}/.test(lhs)) {
      return hasX ? null : "y";
    }

    if (hasX) return "x";
    if (hasY) return "y";
    return null;
  };

  const hasVariable = (expr: string) =>
    /\\theta|θ|\b(?:sin|cos|tan)\b|(?<![a-zA-Z])[xy](?![a-zA-Z])/i.test(
      expr.replace(/\\(?:text|mathrm|textbf)\{[^{}]*\}/g, " ")
    );

  const isCoordinateTuple = (expr: string) =>
    /^\s*(?:\\left)?\(\s*[^()]+,\s*[^()]+\s*(?:\\right)?\)\s*$/.test(expr);

  const primaryVarEqs = equations.filter(
    (e) =>
      e.kind === "primary" &&
      hasVariable(e.rhs) &&
      !isCoordinateTuple(e.rhs)
  );
  const firstDerivVarEqs = equations.filter(
    (e) => e.kind === "first_derivative" && hasVariable(e.rhs)
  );
  const secondDerivVarEqs = equations.filter(
    (e) => e.kind === "second_derivative" && hasVariable(e.rhs)
  );

  const trigSamplePts = [0.22, 0.48, 0.7853981633974483, 1.05, 1.32];
  const ellipseAnchors = input.ellipseSpec
    ? (() => {
        const { a, b, widthCoeff, heightCoeff } = input.ellipseSpec;
        const trig = {
          expr: `(${widthCoeff} \\cos \\theta)(${heightCoeff} \\sin \\theta)`,
          samples: trigSamplePts,
          compileVar: "x" as const,
        };
        const xHalf = {
          expr: `((4*${b})/(${a}))*x*sqrt(${a * a} - x^2)`,
          samples: [0.15 * a, 0.35 * a, 0.55 * a, 0.75 * a],
          compileVar: "x" as const,
        };
        const xFull = {
          expr: `((${b})/(${a}))*x*sqrt(${4 * a * a} - x^2)`,
          samples: [0.3 * a, 0.7 * a, 1.1 * a, 1.5 * a],
          compileVar: "x" as const,
        };
        const yHalf = {
          expr: `((4*${a})/(${b}))*y*sqrt(${b * b} - y^2)`,
          samples: [0.15 * b, 0.35 * b, 0.55 * b, 0.75 * b],
          compileVar: "y" as const,
        };
        const yFull = {
          expr: `((${a})/(${b}))*y*sqrt(${4 * b * b} - y^2)`,
          samples: [0.3 * b, 0.7 * b, 1.1 * b, 1.5 * b],
          compileVar: "y" as const,
        };
        return { trig, xHalf, xFull, yHalf, yFull };
      })()
    : null;

  const ellipsePrimaryEqs = input.ellipseSpec
    ? primaryVarEqs.filter((e) => {
        if (getDependentSymbol(e.lhs) !== "a") return false;
        const v = detectEquationVariable(e.lhs, e.rhs);
        if (v === "theta") {
          return (
            (/\\?sin/i.test(e.rhs) && /\\?cos/i.test(e.rhs)) ||
            /\\?sin\s*\(\s*2/i.test(e.rhs)
          );
        }
        return v === "x" || v === "y";
      })
    : [];

  const activeEllipseXAnchor =
    ellipseAnchors &&
    ellipsePrimaryEqs.some(
      (e) =>
        detectEquationVariable(e.lhs, e.rhs) === "x" &&
        evalExprEquivalenceOnAngles(
          ellipseAnchors.xFull.expr,
          e.rhs,
          ellipseAnchors.xFull.samples,
          "x"
        ).equivalent
    )
      ? ellipseAnchors.xFull
      : ellipseAnchors?.xHalf ?? null;

  const activeEllipseYAnchor =
    ellipseAnchors &&
    ellipsePrimaryEqs.some(
      (e) =>
        detectEquationVariable(e.lhs, e.rhs) === "y" &&
        evalExprEquivalenceOnAngles(
          ellipseAnchors.yFull.expr,
          e.rhs,
          ellipseAnchors.yFull.samples,
          "y"
        ).equivalent
    )
      ? ellipseAnchors.yFull
      : ellipseAnchors?.yHalf ?? null;

  const getEllipseAnchorForVar = (v: "theta" | "x" | "y" | null) => {
    if (!ellipseAnchors) return null;
    if (v === "x") return activeEllipseXAnchor;
    if (v === "y") return activeEllipseYAnchor;
    return ellipseAnchors.trig;
  };

  const ellipseFirstDerivEqs = input.ellipseSpec
    ? firstDerivVarEqs.filter(
        (e) =>
          getDependentSymbol(e.lhs) === "a" &&
          detectEquationVariable(e.lhs, e.rhs) !== null
      )
    : [];
  const ellipseSecondDerivEqs = input.ellipseSpec
    ? secondDerivVarEqs.filter(
        (e) =>
          getDependentSymbol(e.lhs) === "a" &&
          detectEquationVariable(e.lhs, e.rhs) !== null
      )
    : [];

  const usesOnlyCartesianX =
    Boolean(ellipseAnchors) &&
    [...ellipsePrimaryEqs, ...ellipseFirstDerivEqs, ...ellipseSecondDerivEqs]
      .length > 0 &&
    [...ellipsePrimaryEqs, ...ellipseFirstDerivEqs, ...ellipseSecondDerivEqs].every(
      (e) => detectEquationVariable(e.lhs, e.rhs) === "x"
    );

  const canonicalPrimary = ellipseAnchors
    ? usesOnlyCartesianX && activeEllipseXAnchor
      ? activeEllipseXAnchor.expr
      : ellipseAnchors.trig.expr
    : primaryVarEqs[0]?.rhs ?? null;

  const primaryBySymbol = new Map<string, string>();

  // 1. Validate primary equations
  if (input.ellipseSpec && ellipseAnchors && ellipsePrimaryEqs.length > 0) {
    const prevByVar = new Map<"theta" | "x" | "y", string>();
    for (const eq of ellipsePrimaryEqs) {
      const v = detectEquationVariable(eq.lhs, eq.rhs);
      if (!v) continue;
      const anchor = getEllipseAnchorForVar(v);
      if (!anchor) continue;
      const prevExpr = prevByVar.get(v) ?? anchor.expr;

      const vsPrev = evalExprEquivalenceOnAngles(
        prevExpr,
        eq.rhs,
        anchor.samples,
        anchor.compileVar
      );
      const vsAnchor = evalExprEquivalenceOnAngles(
        anchor.expr,
        eq.rhs,
        anchor.samples,
        anchor.compileVar
      );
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
          v === "theta"
            ? `Equation "${eq.raw}" is not mathematically equivalent to previous canonical expression "${prevExpr}". Do NOT change coefficients, signs, or halve/double trig identities (e.g. 80 sin θ cos θ = 40 sin(2θ), never 40 sin θ cos θ = 20 sin(2θ)).`
            : `Equation "${eq.raw}" is not mathematically equivalent to canonical Cartesian ellipse area "${anchor.expr}".`
        );
      } else {
        prevByVar.set(v, eq.rhs);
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
      const anchorIdx = groupEqs.findIndex(
        (eq) =>
          compileMathExpression(normalizeTrigExprForEval(eq.rhs), "x") !== null
      );
      if (anchorIdx === -1) continue;

      const groupAnchor = groupEqs[anchorIdx].rhs;
      if (sym !== "__other__") {
        primaryBySymbol.set(sym, groupAnchor);
      }

      let prevExpr = groupAnchor;
      for (let i = anchorIdx + 1; i < groupEqs.length; i++) {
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

  // 2. Explicitly detect any standalone halved trig drift on ellipse problems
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
  const activeFirstDerivs = input.ellipseSpec
    ? ellipseFirstDerivEqs
    : firstDerivVarEqs;

  if (activeFirstDerivs.length > 0) {
    for (const eq of activeFirstDerivs) {
      const eqVar = input.ellipseSpec
        ? detectEquationVariable(eq.lhs, eq.rhs)
        : null;
      const ellipseAnchor = input.ellipseSpec
        ? getEllipseAnchorForVar(eqVar)
        : null;
      const targetPrimary = input.ellipseSpec
        ? ellipseAnchor?.expr ?? null
        : (() => {
            const sym = getDependentSymbol(eq.lhs);
            return sym ? (primaryBySymbol.get(sym) ?? null) : null;
          })();
      if (!targetPrimary) continue;

      const res = verifyNumericalDerivativeMatch(
        targetPrimary,
        eq.rhs,
        1,
        ellipseAnchor?.samples,
        ellipseAnchor?.compileVar ?? "x"
      );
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
  const activeSecondDerivs = input.ellipseSpec
    ? ellipseSecondDerivEqs
    : secondDerivVarEqs;

  if (activeSecondDerivs.length > 0) {
    for (const eq of activeSecondDerivs) {
      const eqVar = input.ellipseSpec
        ? detectEquationVariable(eq.lhs, eq.rhs)
        : null;
      const ellipseAnchor = input.ellipseSpec
        ? getEllipseAnchorForVar(eqVar)
        : null;
      const targetPrimary = input.ellipseSpec
        ? ellipseAnchor?.expr ?? null
        : (() => {
            const sym = getDependentSymbol(eq.lhs);
            return sym ? (primaryBySymbol.get(sym) ?? null) : null;
          })();
      if (!targetPrimary) continue;

      const res = verifyNumericalDerivativeMatch(
        targetPrimary,
        eq.rhs,
        2,
        ellipseAnchor?.samples,
        ellipseAnchor?.compileVar ?? "x"
      );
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

// ============================================================================
// GENERAL SINGLE-VARIABLE OPTIMIZATION OBJECTIVE-TO-FINAL-ANSWER VERIFIER
// ============================================================================

function extractOptimizationAnswerNumbers(raw: string): number[] {
  const values: number[] = [];
  const push = (v: number | null) => {
    if (v === null || !Number.isFinite(v)) return;
    if (!values.some((e) => Math.abs(e - v) < 1e-4)) values.push(v);
  };

  const stripUnits = (s: string) =>
    s
      .replace(
        /\\(?:text|mathrm|textbf)\{[^}]*(?:cm|mm|m|km|in|ft|unit|sq|cubic)[^}]*\}\s*(?:\^\s*\{?\s*[23]\s*\}?|[²³])?/gi,
        " "
      )
      .replace(/\\(?:text|mathrm|textbf)\{([^{}]*)\}/g, " $1 ")
      .replace(
        /\b(?:sq\.?\s*units?|square\s+units?|cubic\s+units?|units?(?:\s*\^?\s*\{?[23]\}?|[²³])?|(?:cm|mm|m|km|in|ft)(?:\s*\^?\s*\{?[23]\}?|[²³])?)\b/gi,
        " "
      );

  for (const m of raw.matchAll(/\$\$([\s\S]+?)\$\$|\$([^$]+)\$/g)) {
    const span = stripUnits(m[1] ?? m[2] ?? "").trim();
    for (const seg of span.split(/(?:=|\bor\b|,|;)/i)) {
      push(evaluateConstantExpression(seg.trim()));
    }
  }

  const cleaned = stripUnits(raw.replace(/\$\$?/g, " "))
    .replace(/[\u2212\u2013\u2014]/g, "-")
    .trim();

  for (const m of cleaned.matchAll(
    /(?:=|is\s+|:)\s*([^,;.\n]+?)(?=(?:\b(?:or|at|when|for|with|where)\b|[,;\n]|$))/gi
  )) {
    push(evaluateConstantExpression(m[1].trim()));
  }

  for (const m of cleaned.matchAll(
    /(?:\\d?t?frac\{(?:[^{}]|\{[^{}]*\})+\}\{(?:[^{}]|\{[^{}]*\})+\}(?:\s*\*?\s*(?:\\pi|π|\\sqrt\{[^{}]+\}))?|-?\d+(?:\.\d+)?\s*\/\s*-?\d+(?:\.\d+)?|\d+(?:\.\d+)?\s*(?:\\pi|π|\\sqrt\{[^{}]+\})|-?\d+(?:\.\d+)?)/g
  )) {
    push(evaluateConstantExpression(m[0].trim()));
  }

  return values;
}

function validateGeneralOptimizationConsistency(input: {
  problemText: string;
  claimedFinalAnswer: string;
  stepMathLatex: string[];
  combinedSteps: string;
}): {
  applicable: boolean;
  passed: boolean;
  computedAnswer: string | null;
  numericError: number | null;
  checks: MathCheckItem[];
  failureSummary: string | null;
} {
  const lowPrompt = input.problemText.toLowerCase();
  const isNonCalculusOpt =
    /\b(linear\s+programming|lpp|feasible\s+region|subject\s+to|corner\s+points?|skew\s+lines|shortest\s+distance\s+between|3d|three[-\s]?dimensional)\b/i.test(
      lowPrompt
    );
  if (isNonCalculusOpt) {
    return {
      applicable: false,
      passed: true,
      computedAnswer: null,
      numericError: null,
      checks: [],
      failureSummary: null,
    };
  }

  const wantsMax =
    /\b(maximi[sz]e|maximum|largest|greatest|max\s+area|max\s+volume)\b/i.test(
      lowPrompt
    );
  const wantsMin =
    /\b(minimi[sz]e|minimum|smallest|least|min\s+area|min\s+surface)\b/i.test(
      lowPrompt
    );
  const sense: "max" | "min" | null =
    wantsMax && !wantsMin ? "max" : wantsMin && !wantsMax ? "min" : null;
  if (!sense) {
    return {
      applicable: false,
      passed: true,
      computedAnswer: null,
      numericError: null,
      checks: [],
      failureSummary: null,
    };
  }

  if (
    /\b(unbounded|no\s+finite\s+max|does\s+not\s+exist|infinity|∞)\b/i.test(
      input.claimedFinalAnswer
    )
  ) {
    return {
      applicable: false,
      passed: true,
      computedAnswer: null,
      numericError: null,
      checks: [],
      failureSummary: null,
    };
  }

  interface OptObj {
    fnSymbol: string;
    varName: string;
    rawExpr: string;
    fn: CompiledMathFn;
    isPrimarySymbol: boolean;
  }

  const primarySymbols = new Set(["a", "v", "s", "c", "p", "l", "d"]);
  const objectives: OptObj[] = [];
  const seenObj = new Set<string>();

  for (const block of input.stepMathLatex) {
    for (const line of splitLatexLines(block)) {
      const cleanedLine = line
        .replace(/\\(?:quad|qquad)\b/g, ";")
        .replace(/\\(?:Rightarrow|implies|rightarrow|therefore)/g, ";");
      for (const seg of cleanedLine.split(";")) {
        const eqIdx = seg.indexOf("=");
        if (eqIdx === -1) continue;
        const lhsPart = seg.slice(0, eqIdx).trim();
        if (
          /[A-Za-z]\s*'|\\d?t?frac\s*\{\s*d\^?\{?2\}?\s*[A-Za-z]|d\^?\{?2\}?\s*[A-Za-z]\s*\/\s*d/i.test(
            lhsPart
          )
        ) {
          continue;
        }

        const fnMatch =
          /(?:^|[\s,])([AVSfZDLCP]|Area|Volume)\s*\(\s*(\\theta|θ|[a-zA-Z])\s*\)\s*=(.+)$/i.exec(
            seg
          );
        if (!fnMatch) continue;

        const rawFn = fnMatch[1].toLowerCase();
        const fnSymbol =
          rawFn === "area" ? "a" : rawFn === "volume" ? "v" : rawFn;
        const rawVar = fnMatch[2];
        const isTheta = rawVar === "\\theta" || rawVar === "θ";
        const varName = isTheta ? "x" : rawVar.toLowerCase();

        const rhsParts = fnMatch[3]
          .split(/(?<![<>!=])=(?!=)/)
          .map((p) =>
            p
              .replace(/\\(?:text|mathrm|textbf)\{[^{}]*\}[\s\S]*$/i, "")
              .replace(/[,.;:]+$/g, "")
              .trim()
          )
          .filter(Boolean);

        for (let idx = rhsParts.length - 1; idx >= 0; idx--) {
          const rhsRaw = rhsParts[idx];
          const evalExpr = isTheta
            ? rhsRaw.replace(/\\theta|θ/g, "x")
            : rhsRaw;
          const compiled = compileMathExpression(evalExpr, varName);
          if (!compiled) continue;

          const probes = [0.4, 0.75, 1.3, 1.9, 2.5, 3.1];
          const vals = probes.map((p) => compiled(p)).filter(Number.isFinite);
          if (vals.length < 2) continue;
          if (Math.max(...vals) - Math.min(...vals) < 1e-6) continue;

          const key = `${fnSymbol}:${varName}:${normalizeMathExpression(evalExpr)}`;
          if (seenObj.has(key)) continue;
          seenObj.add(key);
          objectives.push({
            fnSymbol,
            varName,
            rawExpr: rhsRaw,
            fn: compiled,
            isPrimarySymbol: primarySymbols.has(fnSymbol),
          });
          break;
        }
      }
    }
  }

  if (objectives.length === 0) {
    return {
      applicable: false,
      passed: true,
      computedAnswer: null,
      numericError: null,
      checks: [],
      failureSummary: null,
    };
  }

  const objective =
    objectives.find((o) => o.isPrimarySymbol) ?? objectives[0];

  const vEsc = objective.varName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  let domain: [number, number] | null = null;
  const ineqDomainRe = new RegExp(
    `([+-]?\\d+(?:\\.\\d+)?)\\s*(?:<|\\\\le|\\\\leq|≤)\\s*${vEsc}\\s*(?:<|\\\\le|\\\\leq|≤)\\s*([^,;\\n$\\)]+)`
  );
  const ineqMatch = ineqDomainRe.exec(input.combinedSteps);
  if (ineqMatch) {
    const lo = evaluateConstantExpression(ineqMatch[1]);
    const hi = evaluateConstantExpression(
      ineqMatch[2]
        .replace(/\\(?:text|mathrm)\{[^{}]*\}/g, " ")
        .replace(/\b(?:cm|m|units?|since|because|for|where)\b[\s\S]*$/i, "")
        .trim()
    );
    if (lo !== null && hi !== null && hi > lo) {
      domain = [lo, hi];
    }
  }

  const candidates: number[] = [];
  const varRe = new RegExp(
    `(?:^|[\\s,;⇒→]|\\\\Rightarrow|\\\\implies)\\b${vEsc}\\s*=\\s*([^,;\\n]+)`,
    "gi"
  );
  for (const block of input.stepMathLatex) {
    for (const line of splitLatexLines(block)) {
      for (const m of line.matchAll(varRe)) {
        const rhs = m[1]
          .replace(/\\(?:Rightarrow|implies|rightarrow|text|mathrm)[\s\S]*$/i, "")
          .replace(
            /\b(?:cm|m|units?|since|because|as|reject|valid|or|and)\b[\s\S]*$/i,
            ""
          )
          .replace(/[.)]+$/g, "")
          .trim();
        const val = evaluateConstantExpression(rhs);
        if (val === null || !Number.isFinite(val)) continue;
        if (!candidates.some((e) => Math.abs(e - val) < 1e-4)) {
          candidates.push(val);
        }
      }
    }
  }

  if (candidates.length === 0) {
    return {
      applicable: false,
      passed: true,
      computedAnswer: null,
      numericError: null,
      checks: [],
      failureSummary: null,
    };
  }

  interface Stationary {
    c: number;
    val: number;
    d2: number | null;
    inDomain: boolean;
  }

  const stationaries: Stationary[] = [];
  for (const c of candidates) {
    const y = objective.fn(c);
    const d1 = numericalDerivative(objective.fn, c);
    if (!Number.isFinite(y) || d1 === null) continue;
    const scale = Math.max(1, Math.abs(y));
    if (Math.abs(d1) <= 2e-2 * scale) {
      const inDomain = domain
        ? c > domain[0] + 1e-6 && c < domain[1] - 1e-6
        : true;
      stationaries.push({
        c,
        val: y,
        d2: numericalSecondDerivative(objective.fn, c),
        inDomain,
      });
    }
  }

  if (stationaries.length === 0) {
    return {
      applicable: false,
      passed: true,
      computedAnswer: null,
      numericError: null,
      checks: [],
      failureSummary: null,
    };
  }

  const inDomainStationaries = stationaries.filter((s) => s.inDomain);
  const pool =
    inDomainStationaries.length > 0 ? inDomainStationaries : stationaries;

  const senseMatches = pool.filter((s) => {
    if (s.d2 === null || Math.abs(s.d2) < 1e-5) return true;
    return sense === "max" ? s.d2 < 0 : s.d2 > 0;
  });

  if (senseMatches.length === 0) {
    return {
      applicable: false,
      passed: true,
      computedAnswer: null,
      numericError: null,
      checks: [],
      failureSummary: null,
    };
  }

  const best = senseMatches.reduce((acc, cur) =>
    sense === "max"
      ? cur.val > acc.val
        ? cur
        : acc
      : cur.val < acc.val
        ? cur
        : acc
  );

  const checks: MathCheckItem[] = [];
  if (domain) {
    const fLo = objective.fn(domain[0]);
    const fHi = objective.fn(domain[1]);
    const beatsEnds =
      (!Number.isFinite(fLo) ||
        (sense === "max" ? best.val >= fLo - 1e-4 : best.val <= fLo + 1e-4)) &&
      (!Number.isFinite(fHi) ||
        (sense === "max" ? best.val >= fHi - 1e-4 : best.val <= fHi + 1e-4));
    checks.push({
      check: "optimization_domain_global_extremum",
      passed: best.inDomain && beatsEnds,
      detail:
        best.inDomain && beatsEnds
          ? `Verified ${objective.varName} = ${Number(best.c.toFixed(6))} lies in (${domain[0]}, ${domain[1]}) and achieves global ${sense} ≈ ${Number(best.val.toFixed(6))}.`
          : `Critical point ${objective.varName} = ${Number(best.c.toFixed(6))} failed global ${sense} check on domain (${domain[0]}, ${domain[1]}).`,
    });
  }

  const claimedNums = extractOptimizationAnswerNumbers(input.claimedFinalAnswer);
  if (claimedNums.length === 0) {
    return {
      applicable: false,
      passed: true,
      computedAnswer: null,
      numericError: null,
      checks,
      failureSummary: null,
    };
  }

  const promptAsksOptimalValue =
    /\b(find\s+the\s+(?:max(?:imum)?|min(?:imum)?)|max(?:imum)?\s+(?:volume|area|value|profit|surface)|min(?:imum)?\s+(?:volume|area|value|cost|surface|distance)|largest\s+area|greatest\s+volume)\b/i.test(
      lowPrompt
    ) ||
    /\b(volume|area|cm\^?[23]|sq\.?\s*units?|square\s+units?|cubic\s+units?)\b/i.test(
      input.claimedFinalAnswer
    );

  if (
    !promptAsksOptimalValue &&
    claimedNums.length === 1 &&
    Math.abs(claimedNums[0] - best.c) <= 2e-2 * Math.max(1, Math.abs(best.c))
  ) {
    return {
      applicable: true,
      passed: true,
      computedAnswer: `${objective.varName} = ${Number(best.c.toFixed(6))}`,
      numericError: Math.abs(claimedNums[0] - best.c),
      checks,
      failureSummary: null,
    };
  }

  const expectedCandidates = [best.val];
  if (!objective.isPrimarySymbol && best.val > 0) {
    expectedCandidates.push(Math.sqrt(best.val));
  }

  let bestErr = Infinity;
  let matched = false;
  for (const exp of expectedCandidates) {
    for (const claimed of claimedNums) {
      const err = Math.abs(claimed - exp);
      if (err < bestErr) bestErr = err;
      if (err <= 2e-2 * Math.max(1, Math.abs(exp))) {
        matched = true;
      }
    }
  }

  const expectedFmt = Number(best.val.toFixed(6));
  const critFmt = Number(best.c.toFixed(6));

  checks.push({
    check: "optimization_objective_final_answer_match",
    passed: matched,
    detail: matched
      ? `Verified finalAnswer matches evaluating "${objective.rawExpr}" at ${objective.varName} = ${critFmt} (value = ${expectedFmt}).`
      : `FAILED: Claimed finalAnswer "${input.claimedFinalAnswer}" contradicts substituting ${objective.varName} = ${critFmt} into "${objective.rawExpr}", which evaluates to ${expectedFmt}.`,
  });

  if (!matched) {
    return {
      applicable: true,
      passed: false,
      computedAnswer: `${expectedFmt} (at ${objective.varName} = ${critFmt})`,
      numericError: Number.isFinite(bestErr) ? bestErr : null,
      checks,
      failureSummary: `Final answer "${input.claimedFinalAnswer}" is arithmetically inconsistent with the derived objective "${objective.rawExpr}" at critical point ${objective.varName} = ${critFmt}: exact substitution gives ${expectedFmt} (second derivative = ${best.d2 !== null ? Number(best.d2.toFixed(4)) : "n/a"}). Recompute the substitution carefully so the final answer matches ${expectedFmt}.`,
    };
  }

  return {
    applicable: true,
    passed: true,
    computedAnswer: `${expectedFmt} (at ${objective.varName} = ${critFmt})`,
    numericError: Number.isFinite(bestErr) ? bestErr : null,
    checks,
    failureSummary: null,
  };
}

function checkSubstitutionDomainWarnings(
  problem: ParsedMathProblem,
  combinedStepsText: string
): string[] {
  const warnings: string[] = [];
  const lower = combinedStepsText.toLowerCase();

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
  const parabolaTangentSpec = parseParabolaTangentTriangleProblem(
    input.problemText
  );
  const checks: MathCheckItem[] = [];
  const warnings: string[] = [];

  const stepAudit = validateConsecutiveMathSteps({
    stepMathLatex: stepLatex,
    stepNarrations,
    ellipseSpec,
  });
  checks.push(...stepAudit.checks);

  // -------------------------------------------------------------------------
  // CASE 0A: PARABOLA TANGENT-TRIANGLE OPTIMIZATION (Q02 + Q03)
  // -------------------------------------------------------------------------
  if (parabolaTangentSpec) {
    return validateParabolaTangentTriangle({
      spec: parabolaTangentSpec,
      claimedRaw,
      stepMathLatex: stepLatex,
      stepNarrations,
      existingChecks: checks,
      retried: input.retried,
      now,
    });
  }

  // -------------------------------------------------------------------------
  // CASE 0B: ELLIPSE INSCRIBED RECTANGLE OPTIMIZATION (EXACT ANALYTICAL CHECK)
  // -------------------------------------------------------------------------
  if (ellipseSpec) {
    const expectedAnswerStr = `${ellipseSpec.maxArea} sq units (at θ = π/4)`;
    const claimedValues = claimedRaw
      ? Array.from(
          new Set([
            ...extractClaimedNumericValues(claimedRaw, combinedSteps),
            ...extractOptimizationAnswerNumbers(claimedRaw),
          ])
        )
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

    if (claimedRaw && stepLatex.length > 0) {
      const optAudit = validateGeneralOptimizationConsistency({
        problemText: input.problemText,
        claimedFinalAnswer: claimedRaw,
        stepMathLatex: stepLatex,
        combinedSteps,
      });
      if (optAudit.applicable) {
        checks.push(...optAudit.checks);
        if (!optAudit.passed) {
          return {
            status: "failed_validation",
            summary:
              optAudit.failureSummary ??
              `Final answer "${claimedRaw}" does not match derived optimization objective.`,
            problemType: "single_var_optimization",
            claimedAnswer: claimedRaw,
            computedAnswer: optAudit.computedAnswer,
            numericError: optAudit.numericError,
            checks,
            warnings,
            retried: Boolean(input.retried),
            verifiedAt: now,
          };
        }
        return {
          status: "verified",
          summary: `Independently verified optimization objective substitution: ${optAudit.computedAnswer}.`,
          problemType: "single_var_optimization",
          claimedAnswer: claimedRaw,
          computedAnswer: optAudit.computedAnswer,
          numericError: optAudit.numericError,
          checks,
          warnings,
          retried: Boolean(input.retried),
          verifiedAt: now,
        };
      }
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
  // CASE 1: INTEGRAL EQUATION  ∫_a^x f(t) dt = C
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
        (/\b(?:diverg(?:es?|ent|ing|ence)?|does\s+not\s+exist|undefined|infinity)\b/i.test(
          claimedRaw
        ) ||
          /∞|\\infty/.test(claimedRaw));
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
  // CASE 4: CONSTANT EXPRESSION EVALUATION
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