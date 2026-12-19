export type CompiledMathFn = (x: number) => number;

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

export function normalizeMathExpression(raw: string): string {
  let s = raw
    .trim()
    .replace(/^\$+|\$+$/g, "")
    .replace(/^[a-zA-Z]\s*\(\s*x\s*\)\s*=\s*/, "")
    .replace(/^y\s*=\s*/i, "")
    .replace(/\s*,?\s*d[xt]\s*$/i, "");

  s = replaceLatexCommandWithArg(s, "dfrac", ([a, b]) => `((${a})/(${b}))`, 2);
  s = replaceLatexCommandWithArg(s, "tfrac", ([a, b]) => `((${a})/(${b}))`, 2);
  s = replaceLatexCommandWithArg(s, "frac", ([a, b]) => `((${a})/(${b}))`, 2);
  s = replaceLatexCommandWithArg(s, "sqrt", ([a]) => `sqrt(${a})`, 1);

  s = s
    .replace(/\\left|\\right|\\,|\\;|\\:|\\!/g, "")
    .replace(/\\cdot|\\times/g, "*")
    .replace(/\\div/g, "/")
    .replace(/\\pi\b/g, "pi")
    .replace(/\\(sin|cos|tan|sec|csc|cot|arcsin|arccos|arctan|ln|log|exp|abs)\b/g, "$1")
    .replace(/\\operatorname\{([a-zA-Z]+)\}/g, "$1")
    .replace(/cosec\b/gi, "csc")
    .replace(/\\\{|\\}/g, "")
    .replace(/\{/g, "(")
    .replace(/\}/g, ")")
    .replace(/−|–/g, "-")
    .replace(/×/g, "*")
    .replace(/÷/g, "/")
    .replace(/\s+/g, "");

  // Normalize trig powers like sin^2(x) -> (sin(x))^2
  s = s.replace(
    /(sin|cos|tan|sec|csc|cot)\^(\d+|\([^()]+\))\(([^()]+)\)/gi,
    "($1($3))^$2"
  );
  // Normalize trig shorthand like tanx, sinx, secx
  s = s.replace(/(sin|cos|tan|sec|csc|cot|ln|log)x\b/gi, "$1(x)");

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
  "arcsin",
  "arccos",
  "arctan",
  "ln",
  "log",
  "exp",
  "sqrt",
  "abs",
]);

function tokenize(expr: string): Tok[] {
  const raw: Tok[] = [];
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
      if (FUNCS.has(lower) || lower === "pi" || lower === "e" || lower === "x") {
        raw.push({ type: "id", value: lower });
      } else if (lower.length > 1 && lower.endsWith("x") && lower !== "exp") {
        raw.push({ type: "id", value: lower.slice(0, -1) });
        raw.push({ type: "id", value: "x" });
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

  // Insert implicit multiplication (e.g. 2x, x(x+1), (x+1)(x-1), xsin(x))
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
    case "sin": return Math.sin(v);
    case "cos": return Math.cos(v);
    case "tan": return Math.tan(v);
    case "sec": return 1 / Math.cos(v);
    case "csc": return 1 / Math.sin(v);
    case "cot": return 1 / Math.tan(v);
    case "asin":
    case "arcsin": return Math.asin(v);
    case "acos":
    case "arccos": return Math.acos(v);
    case "atan":
    case "arctan": return Math.atan(v);
    case "ln": return Math.log(v);
    case "log": return Math.log10(v);
    case "exp": return Math.exp(v);
    case "sqrt": return Math.sqrt(v);
    case "abs": return Math.abs(v);
    default: return NaN;
  }
}

export function compileMathExpression(raw: string): CompiledMathFn | null {
  const normalized = normalizeMathExpression(raw);
  if (!normalized) return null;
  const tokens = tokenize(normalized);
  if (tokens.length === 0) return null;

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
          left = t.value === "*" ? left * right : left / right;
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
        if (t.value === "x") return x;
        if (t.value === "pi") return Math.PI;
        if (t.value === "e") return Math.E;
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
      return Number.isFinite(res) ? res : NaN;
    } catch {
      return NaN;
    }
  };

  // Sanity check that expression evaluates on at least one point
  const testVals = [0.25, 0.7, 1.3, 2.1].map(fn);
  return testVals.some((v) => Number.isFinite(v)) ? fn : null;
}

export function estimateDefiniteIntegral(
  fn: CompiledMathFn,
  a: number,
  b: number,
  n = 300
): number | null {
  if (!Number.isFinite(a) || !Number.isFinite(b) || a === b) return 0;
  const h = (b - a) / n;
  let sum = 0;
  let valid = 0;
  for (let i = 0; i < n; i++) {
    const xm = a + (i + 0.5) * h;
    const y = fn(xm);
    if (Number.isFinite(y) && Math.abs(y) < 1e5) {
      sum += y;
      valid += 1;
    }
  }
  if (valid < n * 0.5) return null;
  return sum * h;
}