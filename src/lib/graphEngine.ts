import type { FunctionPlotSpec } from "@/types/lesson";

export interface Point2D {
  x: number;
  y: number;
}

export interface AxisTick {
  value: number;
  label: string;
}

export interface PlottedKeyPoint {
  x: number;
  y: number;
  label: string;
  derivedY: boolean;
}

export interface ShadedRegion {
  points: Point2D[];
  sign: 1 | -1;
}

export interface IntegralResult {
  signedIntegral: number | null;
  geometricArea: number | null;
  hasSignCrossing: boolean;
}

export interface GraphModel {
  expression: string;
  secondExpression: string | null;
  hasTwoCurves: boolean;
  evaluate: (x: number) => number;
  evaluateSecond: ((x: number) => number) | null;
  usePiTicks: boolean;
  viewXMin: number;
  viewXMax: number;
  viewYMin: number;
  viewYMax: number;
  xTicks: AxisTick[];
  yTicks: AxisTick[];
  curveSegments: Point2D[][];
  secondCurveSegments: Point2D[][];
  shadeFrom: number | null;
  shadeTo: number | null;
  shadedPolygons: Point2D[][];
  shadedRegions: ShadedRegion[];
  intervalEndpoints: Point2D[];
  numericIntegral: number | null;
  signedIntegral: number | null;
  geometricArea: number | null;
  hasSignCrossing: boolean;
  keyPoints: PlottedKeyPoint[];
}

type Token =
  | { type: "number"; value: number }
  | { type: "ident"; value: string }
  | { type: "op"; value: "+" | "-" | "*" | "/" | "^" }
  | { type: "lparen" }
  | { type: "rparen" }
  | { type: "comma" };

const FUNC_NAMES = new Set([
  "sin",
  "cos",
  "tan",
  "sec",
  "csc",
  "cosec",
  "cot",
  "asin",
  "acos",
  "atan",
  "arcsin",
  "arccos",
  "arctan",
  "ln",
  "log",
  "log10",
  "log2",
  "exp",
  "sqrt",
  "abs",
]);

const TRIG_EXPR_RE =
  /\b(sin|cos|tan|sec|csc|cosec|cot|arcsin|arccos|arctan|asin|acos|atan)\b/i;

function replaceLatexFractions(input: string): string {
  let s = input;
  const cmdRe = /\\(?:d|t)?frac\s*\{/g;
  let guard = 0;

  while (guard++ < 20) {
    cmdRe.lastIndex = 0;
    const match = cmdRe.exec(s);
    if (!match) break;

    const startIdx = match.index;
    const numStart = match.index + match[0].length;
    let depth = 1;
    let i = numStart;
    while (i < s.length && depth > 0) {
      if (s[i] === "{") depth += 1;
      else if (s[i] === "}") depth -= 1;
      i += 1;
    }
    if (depth !== 0) break;
    const numerator = s.slice(numStart, i - 1);

    while (i < s.length && /\s/.test(s[i])) i += 1;
    if (s[i] !== "{") break;

    const denStart = i + 1;
    depth = 1;
    i = denStart;
    while (i < s.length && depth > 0) {
      if (s[i] === "{") depth += 1;
      else if (s[i] === "}") depth -= 1;
      i += 1;
    }
    if (depth !== 0) break;
    const denominator = s.slice(denStart, i - 1);

    s =
      s.slice(0, startIdx) +
      `((${numerator})/(${denominator}))` +
      s.slice(i);
  }
  return s;
}

function replaceLatexSqrt(input: string): string {
  let s = input;
  s = s.replace(/\\sqrt\s*\[([^\]]+)\]\s*\{([^}]+)\}/g, "(($2)^(1/($1)))");

  const sqrtRe = /\\sqrt\s*\{/g;
  let guard = 0;
  while (guard++ < 20) {
    sqrtRe.lastIndex = 0;
    const match = sqrtRe.exec(s);
    if (!match) break;
    const startIdx = match.index;
    const innerStart = match.index + match[0].length;
    let depth = 1;
    let i = innerStart;
    while (i < s.length && depth > 0) {
      if (s[i] === "{") depth += 1;
      else if (s[i] === "}") depth -= 1;
      i += 1;
    }
    if (depth !== 0) break;
    const inner = s.slice(innerStart, i - 1);
    s = s.slice(0, startIdx) + `sqrt(${inner})` + s.slice(i);
  }
  return s;
}

export function normalizeMathExpression(raw: string): string {
  let s = raw.trim();

  s = s.replace(/^\$\$|\$\$$/g, "").replace(/^\$|\$$/g, "").trim();
  s = s.replace(/^(?:y_?\d?|f\s*\(\s*[xt]\s*\)|g\s*\(\s*[xt]\s*\))\s*=\s*/i, "");
  s = s.replace(/\s*,?\s*(?:\\,)?\s*d[xt]\s*$/i, "");

  s = s
    .replace(/²/g, "^2")
    .replace(/³/g, "^3")
    .replace(/⁴/g, "^4")
    .replace(/[−–—]/g, "-")
    .replace(/[×·]/g, "*")
    .replace(/÷/g, "/")
    .replace(/π/g, " pi ")
    .replace(
      /\\(?:left|right|displaystyle|text\{[^}]*\}|,|;|!|quad|qquad)/g,
      " "
    );

  s = replaceLatexFractions(s);
  s = replaceLatexSqrt(s);

  s = s
    .replace(/\\?log_\{?10\}?/gi, " log10 ")
    .replace(/\\?log_\{?2\}?/gi, " log2 ")
    .replace(/\\?log_\{?e\}?/gi, " ln ");

  s = s.replace(
    /\\?(sin|cos|tan|sec|csc|cosec|cot)\s*\^\s*(\{[^}]+\}|-?\d+)\s*(\([^)]+\)|[a-zA-Z0-9]+)/gi,
    "($1($3))^($2)"
  );

  s = s
    .replace(/\\cdot|\\times/g, "*")
    .replace(/\\div/g, "/")
    .replace(/\\pi\b/g, " pi ")
    .replace(
      /\\(sin|cos|tan|sec|csc|cosec|cot|arcsin|arccos|arctan|ln|log|exp|sqrt|abs)\b/gi,
      " $1 "
    )
    .replace(
      /\b(sin|cos|tan|sec|csc|cosec|cot|ln|log)([xt])\b/gi,
      "$1($2)"
    );

  s = s.replace(/\|([^|]+)\|/g, "abs($1)");
  s = s.replace(/\{/g, "(").replace(/\}/g, ")");

  return s.replace(/\s+/g, " ").trim();
}

function tokenize(expr: string): Token[] {
  const rawTokens: Token[] = [];
  let i = 0;

  while (i < expr.length) {
    const ch = expr[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }

    if (/[0-9.]/.test(ch)) {
      let end = i;
      while (end < expr.length && /[0-9.]/.test(expr[end])) end += 1;
      if (
        end < expr.length &&
        (expr[end] === "e" || expr[end] === "E") &&
        end + 1 < expr.length &&
        /[0-9+-]/.test(expr[end + 1])
      ) {
        let sciEnd = end + 1;
        if (expr[sciEnd] === "+" || expr[sciEnd] === "-") sciEnd += 1;
        if (sciEnd < expr.length && /[0-9]/.test(expr[sciEnd])) {
          while (sciEnd < expr.length && /[0-9]/.test(expr[sciEnd])) sciEnd += 1;
          end = sciEnd;
        }
      }
      const num = Number(expr.slice(i, end));
      if (!Number.isFinite(num)) throw new Error(`Invalid number at ${i}`);
      rawTokens.push({ type: "number", value: num });
      i = end;
      continue;
    }

    if (/[a-zA-Z]/.test(ch)) {
      let end = i;
      while (end < expr.length && /[a-zA-Z0-9]/.test(expr[end])) end += 1;
      const word = expr.slice(i, end).toLowerCase();

      if (
        FUNC_NAMES.has(word) ||
        word === "pi" ||
        word === "e" ||
        word === "x" ||
        word === "t"
      ) {
        rawTokens.push({ type: "ident", value: word });
      } else if (/^[a-z]+$/.test(word)) {
        for (const c of word) {
          rawTokens.push({ type: "ident", value: c });
        }
      } else {
        throw new Error(`Unsupported identifier: ${word}`);
      }
      i = end;
      continue;
    }

    if (ch === "+" || ch === "-" || ch === "*" || ch === "/" || ch === "^") {
      rawTokens.push({ type: "op", value: ch });
      i += 1;
      continue;
    }
    if (ch === "(") {
      rawTokens.push({ type: "lparen" });
      i += 1;
      continue;
    }
    if (ch === ")") {
      rawTokens.push({ type: "rparen" });
      i += 1;
      continue;
    }
    if (ch === ",") {
      rawTokens.push({ type: "comma" });
      i += 1;
      continue;
    }

    throw new Error(`Unexpected character "${ch}"`);
  }

  const tokens: Token[] = [];
  for (let k = 0; k < rawTokens.length; k++) {
    const cur = rawTokens[k];
    const prev = tokens[tokens.length - 1];
    if (prev) {
      const prevIsValue =
        prev.type === "number" ||
        prev.type === "rparen" ||
        (prev.type === "ident" && !FUNC_NAMES.has(prev.value));
      const curStartsFactor =
        cur.type === "number" ||
        cur.type === "lparen" ||
        cur.type === "ident";

      if (prevIsValue && curStartsFactor) {
        tokens.push({ type: "op", value: "*" });
      }
    }
    tokens.push(cur);
  }

  return tokens;
}

type EvalNode = (x: number) => number;

function applyFunction(name: string, val: number): number {
  if (!Number.isFinite(val)) return NaN;
  switch (name) {
    case "sin":
      return Math.sin(val);
    case "cos":
      return Math.cos(val);
    case "tan": {
      const c = Math.cos(val);
      return Math.abs(c) < 1e-7 ? NaN : Math.sin(val) / c;
    }
    case "sec": {
      const c = Math.cos(val);
      return Math.abs(c) < 1e-7 ? NaN : 1 / c;
    }
    case "csc":
    case "cosec": {
      const s = Math.sin(val);
      return Math.abs(s) < 1e-7 ? NaN : 1 / s;
    }
    case "cot": {
      const s = Math.sin(val);
      return Math.abs(s) < 1e-7 ? NaN : Math.cos(val) / s;
    }
    case "asin":
    case "arcsin":
      return Math.asin(val);
    case "acos":
    case "arccos":
      return Math.acos(val);
    case "atan":
    case "arctan":
      return Math.atan(val);
    case "ln":
    case "log":
      return val > 0 ? Math.log(val) : NaN;
    case "log10":
      return val > 0 ? Math.log10(val) : NaN;
    case "log2":
      return val > 0 ? Math.log2(val) : NaN;
    case "exp":
      return Math.exp(val);
    case "sqrt":
      return val >= 0 ? Math.sqrt(val) : NaN;
    case "abs":
      return Math.abs(val);
    default:
      return NaN;
  }
}

export function compileMathExpression(raw: string): (x: number) => number {
  const normalized = normalizeMathExpression(raw);
  const tokens = tokenize(normalized);
  if (tokens.length === 0) return () => NaN;

  let pos = 0;
  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  function parseExpression(): EvalNode {
    let left = parseTerm();
    while (true) {
      const tok = peek();
      if (
        !tok ||
        tok.type !== "op" ||
        (tok.value !== "+" && tok.value !== "-")
      ) {
        break;
      }
      consume();
      const op = tok.value;
      const right = parseTerm();
      const prevLeft = left;
      left =
        op === "+"
          ? (x) => prevLeft(x) + right(x)
          : (x) => prevLeft(x) - right(x);
    }
    return left;
  }

  function parseTerm(): EvalNode {
    let left = parseUnary();
    while (true) {
      const tok = peek();
      if (
        !tok ||
        tok.type !== "op" ||
        (tok.value !== "*" && tok.value !== "/")
      ) {
        break;
      }
      consume();
      const op = tok.value;
      const right = parseUnary();
      const prevLeft = left;
      left =
        op === "*"
          ? (x) => prevLeft(x) * right(x)
          : (x) => {
              const d = right(x);
              return Math.abs(d) < 1e-12 ? NaN : prevLeft(x) / d;
            };
    }
    return left;
  }

  function parseUnary(): EvalNode {
    const tok = peek();
    if (tok?.type === "op" && (tok.value === "+" || tok.value === "-")) {
      consume();
      const operand = parseUnary();
      return tok.value === "-" ? (x) => -operand(x) : operand;
    }
    return parsePower();
  }

  function parsePower(): EvalNode {
    const base = parsePrimary();
    const tok = peek();
    if (tok?.type === "op" && tok.value === "^") {
      consume();
      const exponent = parseUnary();
      return (x) => Math.pow(base(x), exponent(x));
    }
    return base;
  }

  function parsePrimary(): EvalNode {
    const tok = peek();
    if (!tok) throw new Error("Unexpected end of expression");

    if (tok.type === "number") {
      consume();
      const v = tok.value;
      return () => v;
    }

    if (tok.type === "ident") {
      consume();
      const name = tok.value;
      if (name === "x" || name === "t") return (x) => x;
      if (name === "pi") return () => Math.PI;
      if (name === "e") return () => Math.E;

      if (FUNC_NAMES.has(name)) {
        let arg: EvalNode;
        if (peek()?.type === "lparen") {
          consume();
          arg = parseExpression();
          if (peek()?.type === "rparen") consume();
        } else {
          arg = parsePower();
        }
        return (x) => applyFunction(name, arg(x));
      }
      throw new Error(`Unknown identifier: ${name}`);
    }

    if (tok.type === "lparen") {
      consume();
      const inner = parseExpression();
      if (peek()?.type === "rparen") consume();
      return inner;
    }

    throw new Error(`Unexpected token: ${tok.type}`);
  }

  const root = parseExpression();
  return (x: number) => {
    try {
      const y = root(x);
      return Number.isFinite(y) ? y : NaN;
    } catch {
      return NaN;
    }
  };
}

function isNonZeroPiMultiple(value: number): boolean {
  if (!Number.isFinite(value) || Math.abs(value) < 1e-6) return false;
  if (Math.abs(value - Math.round(value)) < 1e-5) return false;
  const twelfthUnits = value / (Math.PI / 12);
  return Math.abs(twelfthUnits - Math.round(twelfthUnits)) < 0.02;
}

export function shouldUsePiTicks(
  spec: Pick<
    FunctionPlotSpec,
    | "expression"
    | "secondExpression"
    | "xMin"
    | "xMax"
    | "shadeFrom"
    | "shadeTo"
    | "xPiTicks"
  >
): boolean {
  const combined = `${normalizeMathExpression(spec.expression)} ${
    spec.secondExpression ? normalizeMathExpression(spec.secondExpression) : ""
  }`;
  const hasTrigOrPi = TRIG_EXPR_RE.test(combined) || /\bpi\b/i.test(combined);
  if (!hasTrigOrPi) return false;

  const bounds = [spec.shadeFrom, spec.shadeTo, spec.xMin, spec.xMax].filter(
    (v): v is number => typeof v === "number" && Number.isFinite(v)
  );
  if (bounds.length === 0) return false;

  return bounds.some((v) => isNonZeroPiMultiple(v));
}

export function formatNumericTick(value: number): string {
  const clean = Math.abs(value) < 1e-10 ? 0 : value;
  const rounded = Number(clean.toPrecision(10));
  if (
    Math.abs(rounded) >= 10000 ||
    (rounded !== 0 && Math.abs(rounded) < 1e-3)
  ) {
    return rounded.toExponential(1);
  }
  return String(Math.round(rounded * 10000) / 10000);
}

export function generateNiceTicks(
  min: number,
  max: number,
  targetCount = 6
): AxisTick[] {
  const span = max - min;
  if (!Number.isFinite(span) || span <= 0) {
    return [{ value: min, label: formatNumericTick(min) }];
  }

  const roughStep = span / Math.max(2, targetCount);
  const mag = Math.pow(10, Math.floor(Math.log10(roughStep)));
  const norm = roughStep / mag;

  let niceFactor = 1;
  if (norm <= 1.2) niceFactor = 1;
  else if (norm <= 2.2) niceFactor = 2;
  else if (norm <= 3.0) niceFactor = 2.5;
  else if (norm <= 6.0) niceFactor = 5;
  else niceFactor = 10;

  const step = niceFactor * mag;
  const start = Math.ceil((min - step * 1e-6) / step) * step;
  const ticks: AxisTick[] = [];

  for (let v = start; v <= max + step * 1e-6 && ticks.length < 16; v += step) {
    const clean = Math.abs(v) < step * 1e-6 ? 0 : Number(v.toPrecision(10));
    ticks.push({ value: clean, label: formatNumericTick(clean) });
  }

  return ticks;
}

function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y !== 0) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x || 1;
}

function formatPiMultiple(numerator: number, denominator: number): string {
  if (numerator === 0) return "0";
  const sign = numerator < 0 ? "-" : "";
  const g = gcd(Math.abs(numerator), denominator);
  const n = Math.abs(numerator) / g;
  const d = denominator / g;

  if (d === 1) return n === 1 ? `${sign}π` : `${sign}${n}π`;
  return n === 1 ? `${sign}π/${d}` : `${sign}${n}π/${d}`;
}

export function generatePiTicks(min: number, max: number): AxisTick[] {
  const span = max - min;
  if (!Number.isFinite(span) || span <= 0) {
    return [{ value: 0, label: "0" }];
  }

  const candidates: Array<{ num: number; den: number; step: number }> = [
    { num: 1, den: 6, step: Math.PI / 6 },
    { num: 1, den: 4, step: Math.PI / 4 },
    { num: 1, den: 3, step: Math.PI / 3 },
    { num: 1, den: 2, step: Math.PI / 2 },
    { num: 1, den: 1, step: Math.PI },
    { num: 2, den: 1, step: 2 * Math.PI },
    { num: 4, den: 1, step: 4 * Math.PI },
  ];

  const chosen =
    candidates.find((c) => span / c.step <= 8.5) ??
    candidates[candidates.length - 1];

  const kStart = Math.ceil((min - chosen.step * 1e-5) / chosen.step);
  const kEnd = Math.floor((max + chosen.step * 1e-5) / chosen.step);
  const ticks: AxisTick[] = [];

  for (let k = kStart; k <= kEnd && ticks.length < 16; k++) {
    ticks.push({
      value: k * chosen.step,
      label: formatPiMultiple(k * chosen.num, chosen.den),
    });
  }

  return ticks.length > 0 ? ticks : generateNiceTicks(min, max, 6);
}

function computeNicePadding(span: number): number {
  const raw = Math.max(span * 0.28, 0.25);
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const norm = raw / mag;
  const factor = norm <= 1.2 ? 1 : norm <= 2.5 ? 2 : norm <= 5 ? 5 : 10;
  return factor * mag;
}

function simpsonIntegral(
  fn: (x: number) => number,
  a: number,
  b: number,
  subintervals = 160
): number | null {
  if (!Number.isFinite(a) || !Number.isFinite(b) || b <= a) return null;
  const n = subintervals % 2 === 0 ? subintervals : subintervals + 1;
  const h = (b - a) / n;
  let sum = 0;

  for (let i = 0; i <= n; i++) {
    const x = i === 0 ? a : i === n ? b : a + i * h;
    const y = fn(x);
    if (!Number.isFinite(y)) return null;
    const weight = i === 0 || i === n ? 1 : i % 2 === 0 ? 2 : 4;
    sum += weight * y;
  }

  const area = (h / 3) * sum;
  return Number.isFinite(area) ? area : null;
}

function bisectZero(
  fn: (x: number) => number,
  lo: number,
  hi: number,
  yLo: number
): number {
  let a = lo;
  let b = hi;
  let fa = yLo;
  for (let iter = 0; iter < 32; iter++) {
    const mid = 0.5 * (a + b);
    const fm = fn(mid);
    if (!Number.isFinite(fm)) break;
    if (Math.abs(fm) < 1e-12 || Math.abs(b - a) < 1e-12) return mid;
    if ((fa > 0 && fm > 0) || (fa < 0 && fm < 0)) {
      a = mid;
      fa = fm;
    } else {
      b = mid;
    }
  }
  return 0.5 * (a + b);
}

/**
 * D05: Separates signed integral ∫_a^b fn(x) dx from geometric area ∫_a^b |fn(x)| dx
 * by detecting interior zeros via bisection and integrating each smooth sign-constant subinterval.
 */
export function computeSignedAndGeometricIntegral(
  fn: (x: number) => number,
  a: number,
  b: number,
  scanSteps = 200
): IntegralResult {
  if (!Number.isFinite(a) || !Number.isFinite(b) || Math.abs(b - a) < 1e-12) {
    return { signedIntegral: 0, geometricArea: 0, hasSignCrossing: false };
  }

  const orientation = b >= a ? 1 : -1;
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);

  const splits: number[] = [lo];
  let prevX = lo;
  let prevY = fn(lo);
  let sawPos = Number.isFinite(prevY) && prevY > 1e-9;
  let sawNeg = Number.isFinite(prevY) && prevY < -1e-9;

  for (let i = 1; i <= scanSteps; i++) {
    const x = i === scanSteps ? hi : lo + ((hi - lo) * i) / scanSteps;
    const y = fn(x);
    if (Number.isFinite(y)) {
      if (y > 1e-9) sawPos = true;
      if (y < -1e-9) sawNeg = true;
    }
    if (Number.isFinite(prevY) && Number.isFinite(y)) {
      if ((prevY > 0 && y < 0) || (prevY < 0 && y > 0)) {
        const root = bisectZero(fn, prevX, x, prevY);
        if (root - splits[splits.length - 1] > 1e-8 && hi - root > 1e-8) {
          splits.push(root);
        }
      } else if (Math.abs(y) < 1e-10 && i < scanSteps) {
        if (x - splits[splits.length - 1] > 1e-8 && hi - x > 1e-8) {
          splits.push(x);
        }
      }
    }
    prevX = x;
    prevY = y;
  }
  splits.push(hi);

  let signedSum = 0;
  let areaSum = 0;
  const segCount = splits.length - 1;
  const perSegSteps = Math.max(24, Math.ceil(160 / segCount));

  for (let k = 0; k < segCount; k++) {
    const sA = splits[k];
    const sB = splits[k + 1];
    if (sB - sA < 1e-12) continue;
    const segVal = simpsonIntegral(fn, sA, sB, perSegSteps);
    if (segVal === null) {
      return {
        signedIntegral: null,
        geometricArea: null,
        hasSignCrossing: sawPos && sawNeg,
      };
    }
    signedSum += segVal;
    areaSum += Math.abs(segVal);
  }

  const cleanSigned = Math.abs(signedSum) < 1e-12 ? 0 : signedSum * orientation;
  const cleanArea = Math.abs(areaSum) < 1e-12 ? 0 : areaSum;

  return {
    signedIntegral: cleanSigned,
    geometricArea: cleanArea,
    hasSignCrossing: sawPos && sawNeg,
  };
}

function sampleCurveSegments(
  fn: (x: number) => number,
  viewXMin: number,
  viewXMax: number,
  viewYMin: number,
  viewYMax: number,
  sampleCount = 320
): Point2D[][] {
  const ySpan = Math.max(1e-6, viewYMax - viewYMin);
  const jumpThreshold = Math.max(4, ySpan * 1.4);
  const segments: Point2D[][] = [];
  let current: Point2D[] = [];

  for (let i = 0; i <= sampleCount; i++) {
    const x = viewXMin + ((viewXMax - viewXMin) * i) / sampleCount;
    const y = fn(x);
    const outOfRange =
      !Number.isFinite(y) ||
      y < viewYMin - ySpan * 0.6 ||
      y > viewYMax + ySpan * 0.6;

    if (outOfRange) {
      if (current.length >= 2) segments.push(current);
      current = [];
      continue;
    }

    const prev = current[current.length - 1];
    if (prev && Math.abs(y - prev.y) > jumpThreshold) {
      if (current.length >= 2) segments.push(current);
      current = [{ x, y }];
    } else {
      current.push({ x, y });
    }
  }
  if (current.length >= 2) segments.push(current);
  return segments;
}

export function buildGraphModel(spec: FunctionPlotSpec): GraphModel {
  const evaluate = compileMathExpression(spec.expression);
  const cleanSecondExpr = spec.secondExpression?.trim() || null;
  const evaluateSecond = cleanSecondExpr
    ? compileMathExpression(cleanSecondExpr)
    : null;
  const hasTwoCurves = Boolean(evaluateSecond);

  const combinedNorm = `${normalizeMathExpression(spec.expression)} ${
    cleanSecondExpr ? normalizeMathExpression(cleanSecondExpr) : ""
  }`;
  const hasLogDomain = /\b(ln|log|log10|log2)\b/i.test(combinedNorm);

  let shadeFrom =
    typeof spec.shadeFrom === "number" && Number.isFinite(spec.shadeFrom)
      ? spec.shadeFrom
      : null;
  let shadeTo =
    typeof spec.shadeTo === "number" && Number.isFinite(spec.shadeTo)
      ? spec.shadeTo
      : null;
  if (shadeFrom !== null && shadeTo !== null && shadeFrom > shadeTo) {
    [shadeFrom, shadeTo] = [shadeTo, shadeFrom];
  }

  const usePiTicks = shouldUsePiTicks({
    ...spec,
    secondExpression: cleanSecondExpr,
    shadeFrom,
    shadeTo,
  });

  // Resolve keyPoints using exact mathematical coordinates & attach (x, y) if missing
  const keyPoints: PlottedKeyPoint[] = (spec.keyPoints ?? [])
    .filter((pt) => Number.isFinite(pt.x))
    .map((pt) => {
      const hasExplicitY = typeof pt.y === "number" && Number.isFinite(pt.y);
      const resolvedY = hasExplicitY ? (pt.y as number) : evaluate(pt.x);
      const coordTag = `(${formatNumericTick(pt.x)}, ${formatNumericTick(resolvedY)})`;
      const rawLabel = pt.label?.trim() || "";
      const finalLabel = !rawLabel
        ? coordTag
        : rawLabel.includes("(")
          ? rawLabel
          : `${rawLabel} ${coordTag}`;
      return {
        x: pt.x,
        y: resolvedY,
        label: finalLabel,
        derivedY: !hasExplicitY,
      };
    })
    .filter((pt) => Number.isFinite(pt.y));

  let baseXMin = Number.isFinite(spec.xMin) ? spec.xMin : -2;
  let baseXMax = Number.isFinite(spec.xMax) ? spec.xMax : 5;
  if (baseXMax <= baseXMin) {
    baseXMin = 0;
    baseXMax = 5;
  }
  if (shadeFrom !== null) baseXMin = Math.min(baseXMin, shadeFrom);
  if (shadeTo !== null) baseXMax = Math.max(baseXMax, shadeTo);
  for (const pt of keyPoints) {
    baseXMin = Math.min(baseXMin, pt.x);
    baseXMax = Math.max(baseXMax, pt.x);
  }

  let viewXMin = baseXMin;
  let viewXMax = baseXMax;

  if (!usePiTicks) {
    const span = viewXMax - viewXMin;
    const pad = computeNicePadding(span);
    const touchesLeft =
      (shadeFrom !== null && Math.abs(viewXMin - shadeFrom) < span * 0.08) ||
      keyPoints.some((pt) => Math.abs(viewXMin - pt.x) < span * 0.08);
    const touchesRight =
      (shadeTo !== null && Math.abs(viewXMax - shadeTo) < span * 0.08) ||
      keyPoints.some((pt) => Math.abs(viewXMax - pt.x) < span * 0.08);

    if (touchesLeft) {
      const candidate = viewXMin - pad;
      viewXMin =
        hasLogDomain && viewXMin > 0
          ? Math.max(0, candidate)
          : candidate;
    }
    if (touchesRight) {
      viewXMax = viewXMax + pad;
    }
  }

  // Sample both curves to derive unified Y-bounds
  const probeCount = 240;
  const finiteYs: number[] = [];
  for (let i = 0; i <= probeCount; i++) {
    const x = viewXMin + ((viewXMax - viewXMin) * i) / probeCount;
    const y1 = evaluate(x);
    if (Number.isFinite(y1) && Math.abs(y1) < 1e6) finiteYs.push(y1);
    if (evaluateSecond) {
      const y2 = evaluateSecond(x);
      if (Number.isFinite(y2) && Math.abs(y2) < 1e6) finiteYs.push(y2);
    }
  }
  finiteYs.sort((a, b) => a - b);

  let yMin = -1;
  let yMax = 5;

  if (finiteYs.length >= 2) {
    const loIdx = Math.floor(finiteYs.length * 0.02);
    const hiIdx = Math.min(
      finiteYs.length - 1,
      Math.ceil(finiteYs.length * 0.98)
    );
    const coreMin = finiteYs[loIdx];
    const coreMax = finiteYs[hiIdx];
    const fullMin = finiteYs[0];
    const fullMax = finiteYs[finiteYs.length - 1];
    const coreSpan = Math.max(1, coreMax - coreMin);

    yMin = fullMin < coreMin - coreSpan * 6 ? coreMin : fullMin;
    yMax = fullMax > coreMax + coreSpan * 6 ? coreMax : fullMax;
  }

  if (shadeFrom !== null && shadeTo !== null) {
    yMin = Math.min(yMin, 0);
    yMax = Math.max(yMax, 0);
    for (const bx of [shadeFrom, shadeTo]) {
      for (const fn of [evaluate, evaluateSecond]) {
        if (!fn) continue;
        const val = fn(bx);
        if (Number.isFinite(val) && Math.abs(val) < 1e5) {
          yMin = Math.min(yMin, val);
          yMax = Math.max(yMax, val);
        }
      }
    }
  }
  for (const pt of keyPoints) {
    yMin = Math.min(yMin, pt.y);
    yMax = Math.max(yMax, pt.y);
  }

  if (Math.abs(yMax - yMin) < 1e-6) {
    yMin -= 2;
    yMax += 2;
  }
  const ySpan = yMax - yMin;
  const viewYMin = yMin - ySpan * 0.14;
  const viewYMax = yMax + ySpan * 0.18;

  const curveSegments = sampleCurveSegments(
    evaluate,
    viewXMin,
    viewXMax,
    viewYMin,
    viewYMax
  );
  const secondCurveSegments = evaluateSecond
    ? sampleCurveSegments(
        evaluateSecond,
        viewXMin,
        viewXMax,
        viewYMin,
        viewYMax
      )
    : [];

  // Build sign-split shaded regions & exact signed + geometric integrals
  const shadedRegions: ShadedRegion[] = [];
  const intervalEndpoints: Point2D[] = [];
  let signedIntegral: number | null = null;
  let geometricArea: number | null = null;
  let hasSignCrossing = false;
  const jumpThreshold = Math.max(4, (viewYMax - viewYMin) * 1.4);

  if (shadeFrom !== null && shadeTo !== null && shadeTo > shadeFrom) {
    const shadeSteps = 200;

    if (evaluateSecond) {
      let topRun: Point2D[] = [];
      let botRun: Point2D[] = [];
      let prevSign: 0 | 1 | -1 = 0;

      const flushBand = (bandSign: 1 | -1) => {
        if (topRun.length >= 2 && botRun.length >= 2) {
          shadedRegions.push({
            points: [...topRun, ...botRun.slice().reverse()],
            sign: bandSign,
          });
        }
        topRun = [];
        botRun = [];
      };

      for (let i = 0; i <= shadeSteps; i++) {
        const x =
          i === 0
            ? shadeFrom
            : i === shadeSteps
              ? shadeTo
              : shadeFrom + ((shadeTo - shadeFrom) * i) / shadeSteps;
        const y1 = evaluate(x);
        const y2 = evaluateSecond(x);
        if (!Number.isFinite(y1) || !Number.isFinite(y2)) {
          flushBand(prevSign === -1 ? -1 : 1);
          prevSign = 0;
          continue;
        }
        const diff = y1 - y2;
        const sign: 0 | 1 | -1 = Math.abs(diff) < 1e-6 ? 0 : diff > 0 ? 1 : -1;

        if (prevSign !== 0 && sign !== 0 && sign !== prevSign && topRun.length > 0) {
          const prevX = topRun[topRun.length - 1].x;
          const prevDiff = evaluate(prevX) - evaluateSecond(prevX);
          const t = Math.abs(prevDiff) / (Math.abs(prevDiff) + Math.abs(diff));
          const crossX = prevX + (x - prevX) * t;
          const crossY = evaluate(crossX);
          if (Number.isFinite(crossY)) {
            topRun.push({ x: crossX, y: crossY });
            botRun.push({ x: crossX, y: crossY });
            flushBand(prevSign);
            topRun.push({ x: crossX, y: crossY });
            botRun.push({ x: crossX, y: crossY });
          } else {
            flushBand(prevSign);
          }
        }

        topRun.push({ x, y: Math.max(y1, y2) });
        botRun.push({ x, y: Math.min(y1, y2) });
        if (sign !== 0) prevSign = sign;
      }
      flushBand(prevSign === -1 ? -1 : 1);

      for (const bx of [shadeFrom, shadeTo]) {
        const y1 = evaluate(bx);
        const y2 = evaluateSecond(bx);
        if (Number.isFinite(y1)) intervalEndpoints.push({ x: bx, y: y1 });
        if (Number.isFinite(y2) && Math.abs(y2 - y1) > 1e-3) {
          intervalEndpoints.push({ x: bx, y: y2 });
        }
      }

      const res = computeSignedAndGeometricIntegral(
        (x) => evaluate(x) - evaluateSecond(x),
        shadeFrom,
        shadeTo
      );
      signedIntegral = res.signedIntegral;
      geometricArea = res.geometricArea;
      hasSignCrossing = res.hasSignCrossing;
    } else {
      let activeShade: Point2D[] = [];
      let activeSign: 0 | 1 | -1 = 0;

      const flushShade = (regionSign: 1 | -1) => {
        if (activeShade.length >= 2) {
          const firstX = activeShade[0].x;
          const lastX = activeShade[activeShade.length - 1].x;
          shadedRegions.push({
            points: [{ x: firstX, y: 0 }, ...activeShade, { x: lastX, y: 0 }],
            sign: regionSign,
          });
        }
        activeShade = [];
      };

      for (let i = 0; i <= shadeSteps; i++) {
        const x =
          i === 0
            ? shadeFrom
            : i === shadeSteps
              ? shadeTo
              : shadeFrom + ((shadeTo - shadeFrom) * i) / shadeSteps;
        const y = evaluate(x);
        if (!Number.isFinite(y) || Math.abs(y) > (viewYMax - viewYMin) * 4) {
          flushShade(activeSign === -1 ? -1 : 1);
          activeSign = 0;
          continue;
        }

        const prev = activeShade[activeShade.length - 1];
        if (prev && Math.abs(y - prev.y) > jumpThreshold) {
          flushShade(activeSign === -1 ? -1 : 1);
          activeSign = 0;
        }

        const sign: 0 | 1 | -1 = Math.abs(y) < 1e-7 ? 0 : y > 0 ? 1 : -1;
        if (activeSign !== 0 && sign !== 0 && sign !== activeSign && prev) {
          const crossX = bisectZero(evaluate, prev.x, x, prev.y);
          activeShade.push({ x: crossX, y: 0 });
          flushShade(activeSign);
          activeShade.push({ x: crossX, y: 0 });
        }

        activeShade.push({ x, y });
        if (sign !== 0) activeSign = sign;
      }
      flushShade(activeSign === -1 ? -1 : 1);

      const yStart = evaluate(shadeFrom);
      const yEnd = evaluate(shadeTo);
      if (Number.isFinite(yStart)) {
        intervalEndpoints.push({ x: shadeFrom, y: yStart });
      }
      if (Number.isFinite(yEnd)) {
        intervalEndpoints.push({ x: shadeTo, y: yEnd });
      }

      const res = computeSignedAndGeometricIntegral(
        evaluate,
        shadeFrom,
        shadeTo
      );
      signedIntegral = res.signedIntegral;
      geometricArea = res.geometricArea;
      hasSignCrossing = res.hasSignCrossing;
    }
  }

  const shadedPolygons = shadedRegions.map((r) => r.points);
  const numericIntegral = hasTwoCurves ? geometricArea : signedIntegral;

  const xTicks = usePiTicks
    ? generatePiTicks(viewXMin, viewXMax)
    : generateNiceTicks(viewXMin, viewXMax, 6);
  const yTicks = generateNiceTicks(viewYMin, viewYMax, 5);

  return {
    expression: spec.expression,
    secondExpression: cleanSecondExpr,
    hasTwoCurves,
    evaluate,
    evaluateSecond,
    usePiTicks,
    viewXMin,
    viewXMax,
    viewYMin,
    viewYMax,
    xTicks,
    yTicks,
    curveSegments,
    secondCurveSegments,
    shadeFrom,
    shadeTo,
    shadedPolygons,
    shadedRegions,
    intervalEndpoints,
    numericIntegral,
    signedIntegral,
    geometricArea,
    hasSignCrossing,
    keyPoints,
  };
}