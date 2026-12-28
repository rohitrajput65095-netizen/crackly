export interface Point2D {
  label: string;
  x: number;
  y: number;
}

export interface TriangleRectangleGeometrySpec {
  baseLeft: Point2D;
  baseRight: Point2D;
  apex: Point2D;
  baseY: number;
  baseLength: number;
  altitude: number;
  isSymmetric: boolean;
  symmetryAxisX: number | null;
  expectedMaxArea: number;
  expectedMaxWidth: number;
  expectedMaxHeight: number;
  expectedHalfWidthDomain: [number, number] | null;
  expectedHalfWidthCritical: number | null;
}

export interface GeometryCheckItem {
  check: string;
  passed: boolean;
  detail: string;
}

export interface GeometryValidationResult {
  applicable: boolean;
  passed: boolean;
  spec: TriangleRectangleGeometrySpec | null;
  checks: GeometryCheckItem[];
  warnings: string[];
  correctionPrompt: string | null;
}

function normalizeText(raw: string): string {
  return raw
    .replace(/\\\[|\\\]|\\\(|\\\)/g, " ")
    .replace(/\$\$|\$/g, " ")
    .replace(/[\u2212\u2013\u2014]/g, "-")
    .replace(/²|<sup>2<\/sup>/gi, "^2")
    .replace(/³|<sup>3<\/sup>/gi, "^3")
    .replace(/\s+/g, " ")
    .trim();
}

function approxEqual(a: number, b: number, relTol = 1e-2): boolean {
  const scale = Math.max(1, Math.abs(a), Math.abs(b));
  return Math.abs(a - b) <= relTol * scale;
}

function formatNum(n: number): string {
  const rounded = Math.round(n * 1e4) / 1e4;
  return Number.isInteger(rounded)
    ? String(rounded)
    : rounded.toFixed(4).replace(/\.?0+$/, "");
}

/**
 * Extracts triangle vertices for an inscribed-rectangle-in-triangle optimization prompt
 * when two vertices lie on a horizontal base y = y0.
 */
export function parseInscribedRectangleInTriangleSpec(
  rawPrompt: string
): TriangleRectangleGeometrySpec | null {
  const text = normalizeText(rawPrompt);
  const lower = text.toLowerCase();

  const hasTriangle = /\btriangle\b|\b△\b|\\triangle/i.test(lower);
  const hasRectangle = /\brectangle\b/i.test(lower);
  const hasOpt =
    /\b(maximi[sz]e|maximum|largest|greatest|area|inscribed)\b/i.test(lower);

  if (!hasTriangle || !hasRectangle || !hasOpt) {
    return null;
  }

  const points: Point2D[] = [];
  const seenKey = new Set<string>();

  const labeledRe =
    /\b([A-Z])\s*=?\s*\(\s*([+-]?\d+(?:\.\d+)?)\s*,\s*([+-]?\d+(?:\.\d+)?)\s*\)/g;
  for (const m of text.matchAll(labeledRe)) {
    const x = Number(m[2]);
    const y = Number(m[3]);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    const key = `${x},${y}`;
    if (seenKey.has(key)) continue;
    seenKey.add(key);
    points.push({ label: m[1], x, y });
    if (points.length === 3) break;
  }

  if (points.length < 3) {
    points.length = 0;
    seenKey.clear();
    const unlabeledRe =
      /\(\s*([+-]?\d+(?:\.\d+)?)\s*,\s*([+-]?\d+(?:\.\d+)?)\s*\)/g;
    const fallbackLabels = ["A", "B", "C"];
    for (const m of text.matchAll(unlabeledRe)) {
      const x = Number(m[1]);
      const y = Number(m[2]);
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
      const key = `${x},${y}`;
      if (seenKey.has(key)) continue;
      seenKey.add(key);
      points.push({ label: fallbackLabels[points.length] ?? "P", x, y });
      if (points.length === 3) break;
    }
  }

  if (points.length !== 3) return null;

  // Identify a horizontal base pair (two vertices with identical y, third with distinct y)
  const pairs: Array<[number, number, number]> = [
    [0, 1, 2],
    [0, 2, 1],
    [1, 2, 0],
  ];

  let basePair: [Point2D, Point2D, Point2D] | null = null;
  for (const [i, j, k] of pairs) {
    if (
      Math.abs(points[i].y - points[j].y) < 1e-9 &&
      Math.abs(points[k].y - points[i].y) > 1e-9 &&
      Math.abs(points[i].x - points[j].x) > 1e-9
    ) {
      const left = points[i].x < points[j].x ? points[i] : points[j];
      const right = points[i].x < points[j].x ? points[j] : points[i];
      basePair = [left, right, points[k]];
      break;
    }
  }

  if (!basePair) return null;

  const [baseLeft, baseRight, apex] = basePair;
  const baseLength = baseRight.x - baseLeft.x;
  const altitude = Math.abs(apex.y - baseLeft.y);
  if (baseLength <= 0 || altitude <= 0) return null;

  const midX = (baseLeft.x + baseRight.x) / 2;
  const isSymmetric = Math.abs(apex.x - midX) < 1e-6;

  // Universal theorem: max inscribed rectangle on base b with altitude h has
  // width = b/2, height = h/2, area = (b * h) / 4.
  return {
    baseLeft,
    baseRight,
    apex,
    baseY: baseLeft.y,
    baseLength,
    altitude,
    isSymmetric,
    symmetryAxisX: isSymmetric ? midX : null,
    expectedMaxArea: (baseLength * altitude) / 4,
    expectedMaxWidth: baseLength / 2,
    expectedMaxHeight: altitude / 2,
    expectedHalfWidthDomain: isSymmetric ? [0, baseLength / 2] : null,
    expectedHalfWidthCritical: isSymmetric ? baseLength / 4 : null,
  };
}

// ============================================================================
// SAFE ARITHMETIC POLYNOMIAL EVALUATOR (NO eval / Function)
// ============================================================================

type Token =
  | { type: "num"; value: number }
  | { type: "var"; name: string }
  | { type: "op"; value: "+" | "-" | "*" | "/" | "^" }
  | { type: "lparen" }
  | { type: "rparen" };

function preprocessMathExpr(raw: string): string {
  let s = raw
    .replace(/\$\$|\$/g, "")
    .replace(/\\(?:left|right|big|Big|bigg|Bigg)\b/g, "")
    .replace(/\\(?:text|mathrm|mathbf)\s*\{[^{}]*\}/g, "")
    .replace(/\\(?:times|cdot)/g, "*")
    .replace(/[×·]/g, "*")
    .replace(/[\u2212\u2013\u2014]/g, "-")
    .replace(/²/g, "^2")
    .replace(/³/g, "^3")
    .replace(/\\,|\\;|\\:|\\!|&/g, " ");

  for (let i = 0; i < 3; i++) {
    s = s.replace(
      /\\d?t?frac\s*\{([^{}]+)\}\s*\{([^{}]+)\}/g,
      "(($1)/($2))"
    );
  }

  return s.replace(/\{/g, "(").replace(/\}/g, ")").trim();
}

function tokenizeSingleVarExpr(
  expr: string
): { tokens: Token[]; varName: string } | null {
  const tokens: Token[] = [];
  let varName: string | null = null;
  let i = 0;

  while (i < expr.length) {
    const ch = expr[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }

    if (/[0-9.]/.test(ch)) {
      let end = i + 1;
      while (end < expr.length && /[0-9.]/.test(expr[end])) end += 1;
      const num = Number(expr.slice(i, end));
      if (!Number.isFinite(num)) return null;
      tokens.push({ type: "num", value: num });
      i = end;
      continue;
    }

    if (/[a-zA-Z]/.test(ch)) {
      let end = i + 1;
      while (end < expr.length && /[a-zA-Z]/.test(expr[end])) end += 1;
      const ident = expr.slice(i, end);
      // Only allow single-letter math variable (reject multi-letter words/trig)
      if (ident.length !== 1) return null;
      if (varName === null) {
        varName = ident;
      } else if (varName !== ident) {
        return null;
      }
      tokens.push({ type: "var", name: ident });
      i = end;
      continue;
    }

    if (ch === "+" || ch === "-" || ch === "*" || ch === "/" || ch === "^") {
      tokens.push({ type: "op", value: ch });
      i += 1;
      continue;
    }

    if (ch === "(") {
      tokens.push({ type: "lparen" });
      i += 1;
      continue;
    }

    if (ch === ")") {
      tokens.push({ type: "rparen" });
      i += 1;
      continue;
    }

    return null;
  }

  if (!varName || tokens.length === 0) return null;
  return { tokens, varName };
}

function evaluateTokens(tokens: Token[], varValue: number): number | null {
  let pos = 0;

  const peek = (): Token | undefined => tokens[pos];
  const consume = (): Token => tokens[pos++];

  const parseExpr = (): number => {
    let left = parseTerm();
    while (true) {
      const tok = peek();
      if (tok && tok.type === "op" && (tok.value === "+" || tok.value === "-")) {
        consume();
        const right = parseTerm();
        left = tok.value === "+" ? left + right : left - right;
      } else {
        break;
      }
    }
    return left;
  };

  const parseTerm = (): number => {
    let left = parseUnary();
    while (true) {
      const tok = peek();
      if (tok && tok.type === "op" && (tok.value === "*" || tok.value === "/")) {
        consume();
        const right = parseUnary();
        left = tok.value === "*" ? left * right : left / right;
      } else if (
        tok &&
        (tok.type === "lparen" || tok.type === "var" || tok.type === "num")
      ) {
        // Implicit multiplication: e.g. 2x, 2(12-2x), x(12-2x), (x-6)(24-2x)
        const right = parsePower();
        left = left * right;
      } else {
        break;
      }
    }
    return left;
  };

  const parseUnary = (): number => {
    const tok = peek();
    if (tok && tok.type === "op" && (tok.value === "+" || tok.value === "-")) {
      consume();
      const val = parseUnary();
      return tok.value === "-" ? -val : val;
    }
    return parsePower();
  };

  const parsePower = (): number => {
    const base = parsePrimary();
    const tok = peek();
    if (tok && tok.type === "op" && tok.value === "^") {
      consume();
      const exp = parseUnary();
      return Math.pow(base, exp);
    }
    return base;
  };

  const parsePrimary = (): number => {
    const tok = peek();
    if (!tok) return Number.NaN;
    if (tok.type === "num") {
      consume();
      return tok.value;
    }
    if (tok.type === "var") {
      consume();
      return varValue;
    }
    if (tok.type === "lparen") {
      consume();
      const val = parseExpr();
      const close = peek();
      if (!close || close.type !== "rparen") return Number.NaN;
      consume();
      return val;
    }
    return Number.NaN;
  };

  const result = parseExpr();
  if (pos !== tokens.length || !Number.isFinite(result)) return null;
  return result;
}

interface ParsedQuadratic {
  raw: string;
  varName: string;
  c2: number;
  c1: number;
  c0: number;
  vertexVar: number;
  vertexMax: number;
}

function tryExtractConcaveQuadratic(rawExpr: string): ParsedQuadratic | null {
  const cleaned = preprocessMathExpr(rawExpr);
  if (!cleaned) return null;
  const tokenized = tokenizeSingleVarExpr(cleaned);
  if (!tokenized) return null;

  const y0 = evaluateTokens(tokenized.tokens, 0);
  const y1 = evaluateTokens(tokenized.tokens, 1);
  const y2 = evaluateTokens(tokenized.tokens, 2);
  const y3 = evaluateTokens(tokenized.tokens, 3);
  if (y0 === null || y1 === null || y2 === null || y3 === null) return null;

  const d1 = y1 - y0;
  const d2 = y2 - y1;
  const d3 = y3 - y2;
  const s1 = d2 - d1;
  const s2 = d3 - d2;

  // Must be genuinely quadratic (constant second difference) and concave down
  if (Math.abs(s1 - s2) > 1e-5) return null;
  const c2 = s1 / 2;
  if (c2 >= -1e-7) return null;

  const c1 = d1 - c2;
  const c0 = y0;
  const vertexVar = -c1 / (2 * c2);
  const vertexMax = c0 - (c1 * c1) / (4 * c2);

  if (!Number.isFinite(vertexVar) || !Number.isFinite(vertexMax)) return null;

  return {
    raw: rawExpr.trim(),
    varName: tokenized.varName,
    c2,
    c1,
    c0,
    vertexVar,
    vertexMax,
  };
}

function extractAreaQuadratics(latexBlocks: string[]): ParsedQuadratic[] {
  const found: ParsedQuadratic[] = [];
  const seen = new Set<string>();

  for (const block of latexBlocks) {
    const stripped = block
      .replace(/\\begin\{[a-z*]+\}|\\end\{[a-z*]+\}/gi, "\n")
      .replace(/\\\\(?:\[[^\]]*\])?/g, "\n");

    for (const rawLine of stripped.split(/\n|;/)) {
      const line = rawLine
        .replace(/&/g, " ")
        .replace(/\\(?:Rightarrow|implies|rightarrow|therefore)/g, " ")
        .trim();
      if (!line) continue;

      // Skip derivatives like A'(x), A''(x), dA/dx
      if (/A\s*'|\\frac\s*\{\s*d\^?2?\s*A/i.test(line)) continue;

      const areaLineMatch =
        /(?:^|[\s,])(?:A(?:\s*\(\s*[a-zA-Z]\s*\))?|\\text\s*\{\s*Area\s*\}|Area)\s*=(.+)$/i.exec(
          line
        );
      if (!areaLineMatch) continue;

      const rhsParts = areaLineMatch[1]
        .split(/(?<![<>!=])=(?!=)/)
        .map((p) => p.trim())
        .filter(Boolean);

      for (const rhs of rhsParts) {
        const quad = tryExtractConcaveQuadratic(rhs);
        if (!quad) continue;
        const key = `${quad.varName}:${quad.c2.toFixed(4)}:${quad.c1.toFixed(4)}:${quad.c0.toFixed(4)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        found.push(quad);
      }
    }
  }

  return found;
}

function extractClaimedAreaValues(finalAnswer: string | null): number[] {
  if (!finalAnswer) return [];
  const text = normalizeText(finalAnswer);
  const values: number[] = [];

  const explicitPatterns = [
    /(?:max(?:imum)?\s+area|area\s*(?:is|=|:)|A_\{?\\?max\}?\s*=|A\s*\([^)]+\)\s*=)\s*([+-]?\d+(?:\.\d+)?)/gi,
    /([+-]?\d+(?:\.\d+)?)\s*(?:sq\.?\s*units?|square\s*units?|units?\^?2|cm\^?2|m\^?2)/gi,
  ];

  for (const re of explicitPatterns) {
    for (const m of text.matchAll(re)) {
      const num = Number(m[1]);
      if (Number.isFinite(num) && num > 0) values.push(num);
    }
  }

  if (values.length === 0) {
    const bare = text.match(/^\s*([+-]?\d+(?:\.\d+)?)\s*$/);
    if (bare) {
      const num = Number(bare[1]);
      if (Number.isFinite(num) && num > 0) values.push(num);
    }
  }

  return Array.from(new Set(values));
}

function detectUnshiftedSymmetryAliasing(
  spec: TriangleRectangleGeometrySpec,
  allText: string,
  hasValidAreaQuadratic: boolean
): boolean {
  if (!spec.isSymmetric || spec.symmetryAxisX === null) return false;
  if (Math.abs(spec.symmetryAxisX) < 1e-6) return false;

  const norm = normalizeText(allText).toLowerCase();
  const usesDoubleWidth = /\bwidth\s*(?:=|is|:)?\s*2\s*[a-z]\b/i.test(norm);
  if (!usesDoubleWidth) return false;

  // For right side BC through (midX, baseY + h) and (baseRight.x, baseY),
  // line y = slope * X + rawIntercept has rawIntercept = baseY + 2*h when baseLeft.x = 0.
  const slopeBC =
    (spec.baseRight.y - spec.apex.y) / (spec.baseRight.x - spec.apex.x);
  const rawInterceptBC = spec.apex.y - slopeBC * spec.apex.x;
  const expectedLocalHeightAt0 = spec.altitude;

  if (approxEqual(rawInterceptBC, expectedLocalHeightAt0, 1e-3)) return false;

  const midEscaped = formatNum(spec.symmetryAxisX).replace(
    /[.*+?^${}()|[\]\\]/g,
    "\\$&"
  );
  const shiftedSubRe = new RegExp(
    `\\(\\s*(?:${midEscaped}\\s*\\+\\s*[a-z]|[a-z]\\s*\\+\\s*${midEscaped})\\s*\\)`,
    "i"
  );

  let hasShiftedHeight = shiftedSubRe.test(norm);
  let explicitHeightUnshifted = false;
  let lineYUnshifted = false;

  // Match exact linear expressions (e.g. "-2x + 24" or "12 - 2x") so collapsed spaces never swallow trailing equations
  const linearExprRe =
    /\b(height|h|y)\s*(?:=|is|:)\s*([+-]?\s*(?:\d+(?:\.\d+)?)?\s*[a-z]\s*[+-]\s*\d+(?:\.\d+)?|[+-]?\s*\d+(?:\.\d+)?\s*[+-]\s*(?:\d+(?:\.\d+)?)?\s*[a-z])/gi;
  for (const m of norm.matchAll(linearExprRe)) {
    const lhs = m[1].toLowerCase();
    const cleaned = preprocessMathExpr(m[2]);
    const tokenized = tokenizeSingleVarExpr(cleaned);
    if (!tokenized) continue;
    const atZero = evaluateTokens(tokenized.tokens, 0);
    if (atZero === null) continue;

    if (approxEqual(atZero, expectedLocalHeightAt0, 1e-2)) {
      hasShiftedHeight = true;
    } else if (approxEqual(atZero, rawInterceptBC, 1e-2)) {
      if (lhs === "height") {
        explicitHeightUnshifted = true;
      } else {
        lineYUnshifted = true;
      }
    }
  }

  // Stating the general boundary line y = mX + c before shifting X = mid + x is valid, not aliasing.
  if (hasShiftedHeight && !explicitHeightUnshifted) {
    return false;
  }
  if (hasShiftedHeight && hasValidAreaQuadratic) {
    return false;
  }

  return explicitHeightUnshifted || lineYUnshifted;
}

/**
 * Validates that an inscribed-rectangle-in-triangle optimization solution
 * built a geometrically consistent area function and final maximum area.
 */
export function validateInscribedTriangleRectangle(input: {
  problemText: string;
  stepMathLatex: string[];
  stepNarrations: string[];
  claimedFinalAnswer: string | null;
}): GeometryValidationResult {
  const spec = parseInscribedRectangleInTriangleSpec(input.problemText);
  if (!spec) {
    return {
      applicable: false,
      passed: true,
      spec: null,
      checks: [],
      warnings: [],
      correctionPrompt: null,
    };
  }

  const checks: GeometryCheckItem[] = [];
  const warnings: string[] = [];

  const quadratics = extractAreaQuadratics(input.stepMathLatex);
  const hasValidAreaQuadratic =
    quadratics.length > 0 &&
    quadratics.every((q) =>
      approxEqual(q.vertexMax, spec.expectedMaxArea, 1e-2)
    );

  const allText = [...input.stepMathLatex, ...input.stepNarrations].join("\n");
  const aliasingDetected = detectUnshiftedSymmetryAliasing(
    spec,
    allText,
    hasValidAreaQuadratic
  );

  if (aliasingDetected) {
    checks.push({
      check: "coordinate_variable_consistency",
      passed: false,
      detail: `Variable aliasing detected: 'width = 2x' (offset from X = ${formatNum(spec.symmetryAxisX ?? 0)}) was mixed with an unshifted boundary line equation instead of substituting X = ${formatNum(spec.symmetryAxisX ?? 0)} + x.`,
    });
  } else {
    checks.push({
      check: "coordinate_variable_consistency",
      passed: true,
      detail: "No unshifted symmetry variable aliasing detected.",
    });
  }

  let areaFunctionFailed = false;
  if (quadratics.length > 0) {
    const badQuad = quadratics.find(
      (q) => !approxEqual(q.vertexMax, spec.expectedMaxArea, 1e-2)
    );
    if (badQuad) {
      areaFunctionFailed = true;
      checks.push({
        check: "objective_area_geometry_invariant",
        passed: false,
        detail: `Area function "${badQuad.raw}" has maximum value ${formatNum(badQuad.vertexMax)} (at ${badQuad.varName} = ${formatNum(badQuad.vertexVar)}), which contradicts the triangle geometry (base b = ${formatNum(spec.baseLength)}, altitude h = ${formatNum(spec.altitude)} => exact max inscribed rectangle area is b*h/4 = ${formatNum(spec.expectedMaxArea)}).`,
      });
    } else {
      checks.push({
        check: "objective_area_geometry_invariant",
        passed: true,
        detail: `Objective area function matches exact geometric maximum ${formatNum(spec.expectedMaxArea)}.`,
      });
    }
  } else {
    warnings.push(
      "Could not parse a single-variable quadratic area function A(x) from board LaTeX."
    );
  }

  let finalAnswerFailed = false;
  const claimedAreas = extractClaimedAreaValues(input.claimedFinalAnswer);
  if (claimedAreas.length > 0) {
    const matchesExpected = claimedAreas.some((v) =>
      approxEqual(v, spec.expectedMaxArea, 1e-2)
    );
    if (!matchesExpected) {
      finalAnswerFailed = true;
      checks.push({
        check: "final_maximum_area_value",
        passed: false,
        detail: `Claimed area (${claimedAreas.map(formatNum).join(", ")}) does not match the exact geometric maximum area ${formatNum(spec.expectedMaxArea)} (width = ${formatNum(spec.expectedMaxWidth)}, height = ${formatNum(spec.expectedMaxHeight)}).`,
      });
    } else {
      checks.push({
        check: "final_maximum_area_value",
        passed: true,
        detail: `Final maximum area matches ${formatNum(spec.expectedMaxArea)}.`,
      });
    }
  }

  const passed = !aliasingDetected && !areaFunctionFailed && !finalAnswerFailed;

  const correctionPrompt = passed
    ? null
    : [
        "GEOMETRIC SETUP VALIDATION FAILED — DO NOT DIFFERENTIATE AN INCORRECT AREA FUNCTION.",
        ...checks
          .filter((c) => !c.passed)
          .map((c) => `- ${c.check}: ${c.detail}`),
        "RE-DERIVE FROM THE ACTUAL TRIANGLE COORDINATES IN THIS EXACT ORDER:",
        `1. Base lies on y = ${formatNum(spec.baseY)} from (${formatNum(spec.baseLeft.x)}, ${formatNum(spec.baseLeft.y)}) to (${formatNum(spec.baseRight.x)}, ${formatNum(spec.baseRight.y)}) (base length b = ${formatNum(spec.baseLength)}); apex is (${formatNum(spec.apex.x)}, ${formatNum(spec.apex.y)}) (altitude h = ${formatNum(spec.altitude)}).`,
        spec.isSymmetric && spec.symmetryAxisX !== null
          ? `2. By symmetry about X = ${formatNum(spec.symmetryAxisX)}, define x as the HALF-WIDTH from X = ${formatNum(spec.symmetryAxisX)} (valid domain 0 < x < ${formatNum(spec.baseLength / 2)}). Then upper-right vertex is P = (${formatNum(spec.symmetryAxisX)} + x, y).`
          : "2. Define variable y as rectangle height above the base (0 < y < h) and use similar triangles for width.",
        spec.isSymmetric && spec.symmetryAxisX !== null
          ? `3. Substitute X = ${formatNum(spec.symmetryAxisX)} + x (NEVER raw x) into the right edge equation to get height y(x), and verify boundary points: at x = 0, height = ${formatNum(spec.altitude)}; at x = ${formatNum(spec.baseLength / 2)}, height = 0.`
          : "3. Verify boundary points: at y = 0, width = b; at y = h, width = 0.",
        `4. Construct A = width * height, check A(0) = 0 and A(upper bound) = 0 BEFORE differentiating.`,
        `5. Differentiate, solve A' = 0, prove A'' < 0, and verify max dimensions (width = ${formatNum(spec.expectedMaxWidth)}, height = ${formatNum(spec.expectedMaxHeight)}) and max area = ${formatNum(spec.expectedMaxArea)}.`,
      ].join("\n");

  return {
    applicable: true,
    passed,
    spec,
    checks,
    warnings,
    correctionPrompt,
  };
}