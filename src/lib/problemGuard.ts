import type {
  ContractLanguageMode,
  ProblemSpec,
  ProblemType,
  ValidatorWarning,
  VerificationStatus,
} from "./lessonContract";

export interface NumericInterval {
  raw: string;
  min: number;
  max: number;
  minInclusive: boolean;
  maxInclusive: boolean;
}

export interface PolynomialCoeffs {
  c3: number;
  c2: number;
  c1: number;
  c0: number;
}

export interface ProblemGuardInput {
  prompt: string;
  classLevel: number;
  subject: string;
  language: ContractLanguageMode;
}

export interface ProblemGuardResult {
  problemSpec: ProblemSpec;
  initialVerificationStatus: VerificationStatus;
  numericInterval: NumericInterval | null;
  singularityRoots: number[];
  singularityReason: string | null;
  validatorWarning: ValidatorWarning | null;
}

const NON_NUMERICAL_SUBJECTS = new Set([
  "biology",
  "bio",
  "history",
  "civics",
  "geography",
  "english",
  "hindi",
  "political science",
  "sociology",
  "psychology",
  "evs",
  "business studies",
  "social science",
  "sst",
  "literature",
]);

function normalizeMathText(raw: string): string {
  return raw
    .replace(/\\\[|\\\]|\\\(|\\\)/g, " ")
    .replace(/\$\$|\$/g, " ")
    .replace(/[\u2212\u2013\u2014]/g, "-")
    .replace(/³|<sup>3<\/sup>/gi, "^3")
    .replace(/²|<sup>2<\/sup>/gi, "^2")
    .replace(/π/g, "pi")
    .replace(/\s+/g, " ")
    .trim();
}

function hasExplicitEquationOrNumberWork(text: string): boolean {
  return (
    /[a-z]\s*\^\s*\d/i.test(text) ||
    /[=<>]/.test(text) ||
    /\b(?:solve|evaluate|integrate|differentiate|find\s+(?:karo|the\s+)?(?:max|min|maximum|minimum|area|roots|value|derivative|integral|focal|image\s+distance)|nikalo|calculate|prove)\b/i.test(
      text
    )
  );
}

/**
 * Classifies a prompt into a canonical ProblemType so downstream validators
 * and visual gates only run rules matching that exact problem family.
 */
export function classifyProblemType(
  rawPrompt: string,
  subject: string
): ProblemType {
  const prompt = normalizeMathText(rawPrompt);
  const lower = prompt.toLowerCase();
  const subj = subject.trim().toLowerCase();

  // 1. Non-numerical subjects stay conceptual unless prompt explicitly asks math work
  if (
    NON_NUMERICAL_SUBJECTS.has(subj) &&
    !hasExplicitEquationOrNumberWork(prompt)
  ) {
    return "conceptual";
  }

  // 2. Curve tangent / normal problems MUST precede generic optimization
  const hasTangentSignal =
    /\b(tangents?|normals?|slope\s+of\s+curve|horizontal\s+tangents?)\b/i.test(
      lower
    );
  const hasCurveSignal =
    /\b(curve|parabola|cubic|ellipse|hyperbola|axes|coordinate\s+axes|x-axis|y-axis)\b/i.test(
      lower
    ) || /y\s*=|f\s*\(\s*x\s*\)\s*=|x\^3|x\^2|y\^2/i.test(lower);

  if (hasTangentSignal && hasCurveSignal) {
    return "curve_tangent";
  }

  // 3. Bounded optimization (inscribed shapes, max/min area/volume)
  if (
    /\b(maximi[sz]e|minimi[sz]e|maximum|minimum|largest|smallest|greatest|least|optimi[sz]ation)\b/i.test(
      lower
    ) &&
    /\b(area|volume|perimeter|rectangle|triangle|cylinder|cone|box|ellipse|circle|sum|product|cost|profit)\b/i.test(
      lower
    )
  ) {
    return "optimization";
  }

  // 4. Integrals
  if (
    /\b(integral|integrate|integration|antiderivative|definite\s+integral|area\s+under)\b/i.test(
      lower
    ) ||
    /∫|\\int/.test(prompt)
  ) {
    return "integral";
  }

  // 5. Physics numerical vs conceptual physics
  const isPhysics =
    subj.includes("physics") ||
    /\b(convex\s+lens|concave\s+lens|mirror\s+formula|lens\s+formula|ohm'?s?\s+law|electrostatics|resistor|circuit|velocity|acceleration|refraction)\b/i.test(
      lower
    );

  if (isPhysics) {
    const hasNumbers =
      /\b-?\d+(?:\.\d+)?\s*(?:cm|m|mm|km|s|kg|n|v|a|w|j|ohm|Ω|d|hz)\b/i.test(
        lower
      ) || /\b[uvf]\s*=\s*-?\d/i.test(lower);
    return hasNumbers ? "physics_numerical" : "conceptual";
  }

  // 6. Geometry
  if (
    /\b(triangle|circle|chord|diameter|radius|angle|polygon|congruent|similar|pythagoras|circumcircle|inscribed|parabola|ellipse|hyperbola)\b/i.test(
      lower
    )
  ) {
    return "geometry";
  }

  // 7. Algebra / Trigonometry equations
  if (
    /\b(solve|factori[sz]e|quadratic|roots|equation|polynomial|trigonometry|identit(?:y|ies)|matrix|determinant|inequality|log|logarithm)\b/i.test(
      lower
    ) ||
    /[xy]\s*\^|=[ ]*0\b/i.test(lower)
  ) {
    return "algebra";
  }

  // 8. Conceptual explanations without numerical/equation workload
  if (
    /\b(explain|what\s+is|why\s+does|how\s+does|difference\s+between|mechanism|define|describe|summary|notes)\b/i.test(
      lower
    ) &&
    !hasExplicitEquationOrNumberWork(prompt)
  ) {
    return "conceptual";
  }

  return "general";
}

function parseNumericToken(token: string): number | null {
  const clean = token.replace(/\s+/g, "").toLowerCase();
  if (/^-?\d+(?:\.\d+)?$/.test(clean)) {
    return Number(clean);
  }
  const piMatch = clean.match(/^(-?\d*(?:\.\d+)?)?\*?pi(?:\/(\d+(?:\.\d+)?))?$/);
  if (piMatch) {
    const multRaw = piMatch[1];
    const mult =
      !multRaw || multRaw === "+"
        ? 1
        : multRaw === "-"
          ? -1
          : Number(multRaw);
    const div = piMatch[2] ? Number(piMatch[2]) : 1;
    if (!Number.isFinite(mult) || !Number.isFinite(div) || div === 0) {
      return null;
    }
    return (mult * Math.PI) / div;
  }
  return null;
}

/**
 * Extracts explicit domain intervals:
 * - Bounded brackets: "on (0, 4)", "in [0, pi/2]"
 * - Double inequalities: "0 < x < 4"
 * - One-sided domains: "a > 0", "x >= 0"
 * Ignores coordinate points like P(-2, 0).
 */
export function extractDomainInterval(rawPrompt: string): NumericInterval | null {
  const text = normalizeMathText(rawPrompt);

  // Form 1: keyword + bracketed interval, e.g. "on (0, 4)" or "in [0, pi/2]"
  const bracketRe =
    /(?:\bon\b|\bin\b|\bover\b|\binterval\b|\bdomain\b|∈)\s*([(\[])\s*([^,\])]+?)\s*,\s*([^,\])]+?)\s*([)\]])/i;
  const bracketMatch = text.match(bracketRe);
  if (bracketMatch) {
    const open = bracketMatch[1];
    const minVal = parseNumericToken(bracketMatch[2]);
    const maxVal = parseNumericToken(bracketMatch[3]);
    const close = bracketMatch[4];
    if (minVal !== null && maxVal !== null && minVal < maxVal) {
      return {
        raw: `${open}${bracketMatch[2].trim()}, ${bracketMatch[3].trim()}${close}`,
        min: minVal,
        max: maxVal,
        minInclusive: open === "[",
        maxInclusive: close === "]",
      };
    }
  }

  // Form 2: double inequality, e.g. "0 < x < 4" or "0 <= a <= 4"
  const ineqRe =
    /(-?\d+(?:\.\d+)?|(?:-?\d*)?pi(?:\/\d+)?)\s*(<=|<|≤)\s*[a-z]\s*(<=|<|≤)\s*(-?\d+(?:\.\d+)?|(?:-?\d*)?pi(?:\/\d+)?)/i;
  const ineqMatch = text.match(ineqRe);
  if (ineqMatch) {
    const minVal = parseNumericToken(ineqMatch[1]);
    const minInc = ineqMatch[2] === "<=" || ineqMatch[2] === "≤";
    const maxInc = ineqMatch[3] === "<=" || ineqMatch[3] === "≤";
    const maxVal = parseNumericToken(ineqMatch[4]);
    if (minVal !== null && maxVal !== null && minVal < maxVal) {
      return {
        raw: `${minInc ? "[" : "("}${ineqMatch[1].trim()}, ${ineqMatch[4].trim()}${maxInc ? "]" : ")"}`,
        min: minVal,
        max: maxVal,
        minInclusive: minInc,
        maxInclusive: maxInc,
      };
    }
  }

  // Form 3: one-sided domain inequality, e.g. "a > 0", "x >= 0", "a < 0"
  const oneSidedRe =
    /(?<![/'\w])([axt])\s*(>=|<=|>|<|≥|≤)\s*(-?\d+(?:\.\d+)?|(?:-?\d*)?pi(?:\/\d+)?)(?!\s*[a-z^])/i;
  const oneSidedMatch = text.match(oneSidedRe);
  if (oneSidedMatch) {
    const op = oneSidedMatch[2];
    const boundStr = oneSidedMatch[3].trim();
    const boundVal = parseNumericToken(boundStr);
    if (boundVal !== null) {
      if (op === ">" || op === ">=" || op === "≥") {
        const inc = op === ">=" || op === "≥";
        return {
          raw: `${inc ? "[" : "("}${boundStr}, +∞)`,
          min: boundVal,
          max: Number.POSITIVE_INFINITY,
          minInclusive: inc,
          maxInclusive: false,
        };
      }
      const inc = op === "<=" || op === "≤";
      return {
        raw: `(-∞, ${boundStr}${inc ? "]" : ")"}`,
        min: Number.NEGATIVE_INFINITY,
        max: boundVal,
        minInclusive: false,
        maxInclusive: inc,
      };
    }
  }

  return null;
}

/**
 * Parses a standard polynomial curve y = c3*x^3 + c2*x^2 + c1*x + c0 (degree 2 or 3).
 * Handles LaTeX delimiters and Hinglish/English prose right after the equation.
 */
export function parsePolynomialCurve(rawPrompt: string): PolynomialCoeffs | null {
  const text = normalizeMathText(rawPrompt);
  const eqRe =
    /(?:y|f\s*\(\s*x\s*\))\s*=\s*([+-]?\s*(?:\d+(?:\.\d+)?)?(?:x(?:\s*\^\s*\d+)?)?(?:\s*[+-]\s*(?:\d+(?:\.\d+)?)?(?:x(?:\s*\^\s*\d+)?)?)*)/i;
  const eqMatch = eqRe.exec(text);
  if (!eqMatch) return null;

  const rawExpr = eqMatch[1].trim();
  const afterMatch = text.slice(eqMatch.index + eqMatch[0].length).trimStart();

  // Reject partial matches on non-polynomial expressions like sin(x), e^x, /x, etc.
  if (
    /^(?:\/|\*|\(|\\?(?:sin|cos|tan|sec|csc|cot|ln|log|exp|sqrt)\b|e\s*\^)/i.test(
      afterMatch
    )
  ) {
    return null;
  }

  const expr = rawExpr.replace(/\s+/g, "").toLowerCase();
  if (!expr || !expr.includes("x")) return null;

  const terms = expr.split(/(?=[+-])/).filter(Boolean);
  if (terms.length === 0) return null;

  let c3 = 0;
  let c2 = 0;
  let c1 = 0;
  let c0 = 0;

  const parseCoeff = (raw: string): number | null => {
    if (raw === "" || raw === "+") return 1;
    if (raw === "-") return -1;
    const n = Number(raw);
    return Number.isFinite(n) ? n : null;
  };

  for (const term of terms) {
    let m = term.match(/^([+-]?(?:\d+(?:\.\d+)?)?)x\^3$/);
    if (m) {
      const k = parseCoeff(m[1]);
      if (k === null) return null;
      c3 += k;
      continue;
    }

    m = term.match(/^([+-]?(?:\d+(?:\.\d+)?)?)x\^2$/);
    if (m) {
      const k = parseCoeff(m[1]);
      if (k === null) return null;
      c2 += k;
      continue;
    }

    m = term.match(/^([+-]?(?:\d+(?:\.\d+)?)?)x(?:\^1)?$/);
    if (m) {
      const k = parseCoeff(m[1]);
      if (k === null) return null;
      c1 += k;
      continue;
    }

    m = term.match(/^([+-]?\d+(?:\.\d+)?)$/);
    if (m) {
      const k = Number(m[1]);
      if (!Number.isFinite(k)) return null;
      c0 += k;
      continue;
    }

    return null;
  }

  if (c3 === 0 && c2 === 0) return null;
  return { c3, c2, c1, c0 };
}

function evalPoly(p: PolynomialCoeffs, x: number): number {
  return p.c3 * x ** 3 + p.c2 * x ** 2 + p.c1 * x + p.c0;
}

function findDerivativeRoots(p: PolynomialCoeffs): number[] {
  // f'(x) = 3*c3*x^2 + 2*c2*x + c1
  const A = 3 * p.c3;
  const B = 2 * p.c2;
  const C = p.c1;

  if (Math.abs(A) < 1e-12) {
    if (Math.abs(B) < 1e-12) return [];
    return [-C / B];
  }

  const disc = B * B - 4 * A * C;
  if (disc < -1e-12) return [];
  if (Math.abs(disc) <= 1e-12) return [-B / (2 * A)];

  const sqrtD = Math.sqrt(disc);
  const r1 = (-B - sqrtD) / (2 * A);
  const r2 = (-B + sqrtD) / (2 * A);
  return [r1, r2].sort((a, b) => a - b);
}

function isInClosedClosure(value: number, interval: NumericInterval): boolean {
  const eps = 1e-9;
  const aboveMin =
    !Number.isFinite(interval.min) || value >= interval.min - eps;
  const belowMax =
    !Number.isFinite(interval.max) || value <= interval.max + eps;
  return aboveMin && belowMax;
}

function isStrictlyInside(value: number, interval: NumericInterval): boolean {
  const eps = 1e-9;
  const aboveMin =
    !Number.isFinite(interval.min) ||
    (interval.minInclusive
      ? value >= interval.min - eps
      : value > interval.min + eps);
  const belowMax =
    !Number.isFinite(interval.max) ||
    (interval.maxInclusive
      ? value <= interval.max + eps
      : value < interval.max - eps);
  return aboveMin && belowMax;
}

function formatRoot(r: number): string {
  const rounded = Math.round(r * 1e6) / 1e6;
  const safe = Object.is(rounded, -0) ? 0 : rounded;
  return Number.isInteger(safe)
    ? String(safe)
    : safe.toFixed(3).replace(/\.?0+$/, "");
}

/**
 * Checks whether a tangent-axes / tangent-triangle area problem is unbounded:
 * Since Area(a) = (f(a) - a*f'(a))^2 / (2*|f'(a)|):
 * 1. Any horizontal tangent f'(r) = 0 with f(r) != 0 inside or at the open boundary
 *    of the domain causes Area(a) -> +infinity.
 * 2. Asking for MAXIMUM area on an unbounded domain (e.g. a > 0) for degree >= 2
 *    polynomials diverges as |a| -> infinity (while a finite MINIMUM can still exist).
 */
export function checkCurveTangentSingularity(
  rawPrompt: string,
  interval: NumericInterval | null
): {
  isSingular: boolean;
  roots: number[];
  reason: string | null;
} {
  const lower = normalizeMathText(rawPrompt).toLowerCase();
  const asksAxesAreaOrIntercept =
    /\b(triangle|area|intercept|x-axis|y-axis|axes|coordinate\s+axes|oab)\b/i.test(
      lower
    );

  if (!asksAxesAreaOrIntercept) {
    return { isSingular: false, roots: [], reason: null };
  }

  const poly = parsePolynomialCurve(rawPrompt);
  if (!poly) {
    return { isSingular: false, roots: [], reason: null };
  }

  const asksMax = /\b(maximi[sz]e|maximum|max|largest|greatest)\b/i.test(lower);
  const asksMin = /\b(minimi[sz]e|minimum|min|smallest|least)\b/i.test(lower);

  // If the question specifically asks ONLY for minimum area, A(a) -> +infinity at a boundary
  // or at infinity does NOT block a finite minimum (e.g. y = 12 - x^2, a > 0 has min area 32 at a = 2).
  if (asksMin && !asksMax) {
    return { isSingular: false, roots: [], reason: null };
  }

  const derivativeRoots = findDerivativeRoots(poly);
  const nonZeroRoots = derivativeRoots.filter(
    (r) => Math.abs(evalPoly(poly, r)) > 1e-9
  );

  // For max-area problems, boundary roots (like a = 0 for a > 0) also send Area(a) -> +infinity
  const activeRoots = nonZeroRoots.filter((r) => {
    if (!interval) return true;
    return asksMax ? isInClosedClosure(r, interval) : isStrictlyInside(r, interval);
  });

  const isUnboundedDomain =
    interval !== null &&
    (!Number.isFinite(interval.min) || !Number.isFinite(interval.max));

  if (activeRoots.length === 0 && !(asksMax && isUnboundedDomain)) {
    return { isSingular: false, roots: [], reason: null };
  }

  const cleanRoots = activeRoots.map((r) => {
    const val = Math.round(r * 1e9) / 1e9;
    return Object.is(val, -0) ? 0 : val;
  });

  const domainLabel = interval ? ` on ${interval.raw}` : "";

  if (cleanRoots.length > 0 && asksMax && isUnboundedDomain) {
    const formattedRoots = cleanRoots.map(formatRoot).join(" and a = ");
    return {
      isSingular: true,
      roots: cleanRoots,
      reason: `No finite maximum area exists${domainLabel}: horizontal tangent f'(a) = 0 at a = ${formattedRoots} (with f(a) != 0) makes Area(a) -> +infinity, and Area(a) also diverges to +infinity as |a| -> infinity (any interior stationary point with A''(a) > 0 is a minimum, not a maximum).`,
    };
  }

  if (cleanRoots.length > 0) {
    const formattedRoots = cleanRoots.map(formatRoot).join(" and a = ");
    return {
      isSingular: true,
      roots: cleanRoots,
      reason: `Horizontal tangent singularity at a = ${formattedRoots}${domainLabel}: f'(a) = 0 while f(a) != 0, so the x-intercept and triangle area diverge to infinity (division by f'(a) = 0).`,
    };
  }

  return {
    isSingular: true,
    roots: [],
    reason: `No finite maximum area exists${domainLabel}: for a polynomial curve of degree >= 2 on an unbounded domain, tangent triangle area diverges to +infinity as |a| -> infinity.`,
  };
}

/**
 * Primary Phase 2A entry point: classifies the problem, extracts its domain,
 * checks tangent denominator singularities, and emits a Phase 1-compatible spec.
 */
export function analyzeProblem(input: ProblemGuardInput): ProblemGuardResult {
  const normalizedPrompt = normalizeMathText(input.prompt);
  const problemType = classifyProblemType(normalizedPrompt, input.subject);
  const numericInterval = extractDomainInterval(normalizedPrompt);

  if (problemType === "conceptual") {
    return {
      problemSpec: {
        rawPrompt: input.prompt.trim(),
        normalizedPrompt,
        classLevel: input.classLevel,
        subject: input.subject.trim(),
        language: input.language,
        problemType,
        domainInterval: null,
        singularitiesChecked: true,
      },
      initialVerificationStatus: "not_applicable",
      numericInterval: null,
      singularityRoots: [],
      singularityReason: null,
      validatorWarning: null,
    };
  }

  if (problemType === "curve_tangent") {
    const singularity = checkCurveTangentSingularity(
      normalizedPrompt,
      numericInterval
    );

    if (singularity.isSingular && singularity.reason) {
      return {
        problemSpec: {
          rawPrompt: input.prompt.trim(),
          normalizedPrompt,
          classLevel: input.classLevel,
          subject: input.subject.trim(),
          language: input.language,
          problemType,
          domainInterval: numericInterval?.raw ?? null,
          singularitiesChecked: true,
        },
        initialVerificationStatus: "unbounded_or_ill_posed",
        numericInterval,
        singularityRoots: singularity.roots,
        singularityReason: singularity.reason,
        validatorWarning: {
          code: "HORIZONTAL_TANGENT_SINGULARITY",
          problemType: "curve_tangent",
          message: singularity.reason,
        },
      };
    }
  }

  return {
    problemSpec: {
      rawPrompt: input.prompt.trim(),
      normalizedPrompt,
      classLevel: input.classLevel,
      subject: input.subject.trim(),
      language: input.language,
      problemType,
      domainInterval: numericInterval?.raw ?? null,
      singularitiesChecked: true,
    },
    initialVerificationStatus: "needs_review",
    numericInterval,
    singularityRoots: [],
    singularityReason: null,
    validatorWarning: null,
  };
}