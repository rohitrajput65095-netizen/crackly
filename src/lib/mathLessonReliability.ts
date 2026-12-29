export type GeminiTransportErrorKind =
  | "auth"
  | "rate_limit"
  | "transient_503"
  | "timeout"
  | "not_found"
  | "other";

export const TRANSIENT_503_COOLDOWN_MS = 15_000;

export function classifyGeminiTransportError(
  rawMsg: string
): GeminiTransportErrorKind {
  const trimmed = rawMsg.trim();
  if (/api[_\s-]?key|401|403|permission|unauth/i.test(trimmed)) {
    return "auth";
  }
  if (/429|quota|rate limit|resource_exhausted/i.test(trimmed)) {
    return "rate_limit";
  }
  if (trimmed.startsWith("TIMEOUT:")) {
    return "timeout";
  }
  if (/503|unavailable|high demand|overloaded/i.test(trimmed)) {
    return "transient_503";
  }
  if (/404|not found/i.test(trimmed)) {
    return "not_found";
  }
  return "other";
}

export function abortableSleep(
  ms: number,
  signal?: AbortSignal,
  createAbortError?: () => Error
): Promise<void> {
  const makeAbortErr =
    createAbortError ?? (() => new Error("ABORTED:Request cancelled"));

  if (signal?.aborted) {
    return Promise.reject(makeAbortErr());
  }

  return new Promise((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      reject(makeAbortErr());
    };

    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);

    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

export interface Transient503BackoffOptions {
  maxRetries: number;
  baseDelayMs: number;
  maxDelayMs: number;
  maxElapsedForRetryMs: number;
  signal?: AbortSignal;
  createAbortError?: () => Error;
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
  jitterFactor?: () => number;
  onRetry?: (info: {
    attempt: number;
    delayMs: number;
    reason: string;
  }) => void;
}

export async function executeWithTransient503Backoff<T>(
  fn: (attempt: number) => Promise<T>,
  options: Transient503BackoffOptions
): Promise<{ value: T; attempts: number; retried503Count: number }> {
  const startedAt = Date.now();
  const sleepFn =
    options.sleep ??
    ((ms: number, sig?: AbortSignal) =>
      abortableSleep(ms, sig, options.createAbortError));
  const jitter = options.jitterFactor ?? (() => Math.random() * 0.25);

  let retried503Count = 0;

  for (let attempt = 0; attempt <= options.maxRetries; attempt++) {
    if (options.signal?.aborted) {
      throw (
        options.createAbortError?.() ?? new Error("ABORTED:Request cancelled")
      );
    }

    try {
      const value = await fn(attempt);
      return { value, attempts: attempt + 1, retried503Count };
    } catch (err) {
      if (options.signal?.aborted) {
        throw err;
      }

      const rawMsg = err instanceof Error ? err.message : String(err);
      const errKind = classifyGeminiTransportError(rawMsg);

      // Strictly retry ONLY transient 503 (never 429, TIMEOUT, auth, 404, or math/schema errors)
      if (errKind !== "transient_503" || attempt >= options.maxRetries) {
        throw err;
      }

      const elapsed = Date.now() - startedAt;
      const expDelay = Math.min(
        options.maxDelayMs,
        Math.round(options.baseDelayMs * Math.pow(2, attempt) * (1 + jitter()))
      );

      // Protect route/model timeout budgets from cascading delays
      if (elapsed + expDelay > options.maxElapsedForRetryMs) {
        throw err;
      }

      retried503Count += 1;
      options.onRetry?.({
        attempt: attempt + 1,
        delayMs: expDelay,
        reason: rawMsg.slice(0, 140),
      });

      await sleepFn(expDelay, options.signal);
    }
  }

  throw new Error("503:Transient retry budget exhausted.");
}

// ============================================================================
// OPTIMIZATION EXTREMUM PROOF AUDIT (GENUINE DERIVATIVE / SIGN-CHANGE CHECK)
// ============================================================================

export interface OptimizationProofAuditResult {
  applicable: boolean;
  sense: "max" | "min" | "both" | "none";
  passed: boolean;
  hasExtremumTest: boolean;
  hasSignedProof: boolean;
  hasExplicitConclusion: boolean;
  reason: string | null;
  correctionPrompt: string | null;
}

export function auditOptimizationExtremumProof(input: {
  problemText: string;
  stepMathLatex: string[];
  stepNarrations: string[];
  finalAnswer?: string | null;
  examAnswer?: string | null;
}): OptimizationProofAuditResult {
  const lowPrompt = input.problemText.toLowerCase();
  const isNonCalculusOpt =
    /\b(linear\s+programming|lpp|feasible\s+region|subject\s+to|corner\s+points?|skew\s+lines|shortest\s+distance\s+between|3d|three[-\s]?dimensional)\b/i.test(
      lowPrompt
    );

  if (isNonCalculusOpt) {
    return {
      applicable: false,
      sense: "none",
      passed: true,
      hasExtremumTest: true,
      hasSignedProof: true,
      hasExplicitConclusion: true,
      reason: null,
      correctionPrompt: null,
    };
  }

  const wantsMax =
    /\b(maximi[sz]e|maximum|largest|greatest|max\s+area|max\s+volume|maximum\s+kab)\b/i.test(
      lowPrompt
    );
  const wantsMin =
    /\b(minimi[sz]e|minimum|smallest|least|shortest\s+distance|min\s+area|min\s+surface|minimum\s+kab)\b/i.test(
      lowPrompt
    );

  const sense: "max" | "min" | "both" | "none" =
    wantsMax && wantsMin
      ? "both"
      : wantsMax
        ? "max"
        : wantsMin
          ? "min"
          : "none";

  if (sense === "none") {
    return {
      applicable: false,
      sense: "none",
      passed: true,
      hasExtremumTest: true,
      hasSignedProof: true,
      hasExplicitConclusion: true,
      reason: null,
      correctionPrompt: null,
    };
  }

  const stepCombined = [...input.stepMathLatex, ...input.stepNarrations].join(
    "\n"
  );
  const conclusionText = [
    ...input.stepNarrations,
    input.finalAnswer ?? "",
    input.examAnswer ?? "",
  ].join("\n");

  const hasSecondDerivTest =
    /(?:\\d?t?frac\s*\{\s*d\^?\{?2\}?\s*[A-Za-z]\s*\}\s*\{\s*d[A-Za-z]\^?\{?2\}?\s*\}|d\^?\{?2\}?\s*[A-Za-z]\s*\/\s*d[A-Za-z]\^?\{?2\}?|[A-Za-z]\s*''|second\s+derivative)/i.test(
      stepCombined
    );

  const hasFirstDerivSignTest =
    /(?:first\s+derivative\s+test|sign\s+change|changes?\s+sign\s+from|sign\s+of\s+(?:f'|[A-Za-z]'|\\frac\{d[A-Za-z]\}\{d[A-Za-z]\}))/i.test(
      stepCombined
    );

  const hasExtremumTest = hasSecondDerivTest || hasFirstDerivSignTest;

  const hasSecondDerivSign =
    hasSecondDerivTest &&
    /(?:<\s*0|>\s*0|\bnegative\b|\bpositive\b|\bless\s+than\s+(?:0|zero)\b|\bgreater\s+than\s+(?:0|zero)\b)/i.test(
      stepCombined
    );

  const hasSignedProof = hasSecondDerivSign || hasFirstDerivSignTest;

  const statesMax = /\b(max(?:imum|ima|imized|imised)?)\b/i.test(
    conclusionText
  );
  const statesMin = /\b(min(?:imum|ima|imized|imised)?)\b/i.test(
    conclusionText
  );

  const hasExplicitConclusion =
    sense === "max"
      ? statesMax
      : sense === "min"
        ? statesMin
        : statesMax && statesMin;

  const passed = hasExtremumTest && hasSignedProof && hasExplicitConclusion;

  if (passed) {
    return {
      applicable: true,
      sense,
      passed: true,
      hasExtremumTest,
      hasSignedProof,
      hasExplicitConclusion,
      reason: null,
      correctionPrompt: null,
    };
  }

  const targetWord =
    sense === "max"
      ? "maximum"
      : sense === "min"
        ? "minimum"
        : "maximum/minimum";

  const missingParts: string[] = [];
  if (!hasExtremumTest || !hasSignedProof) {
    missingParts.push(
      "missing explicit second-derivative sign evaluation (f''(c) < 0 for maximum / f''(c) > 0 for minimum) or first-derivative sign-change test"
    );
  }
  if (!hasExplicitConclusion) {
    missingParts.push(`missing explicit ${targetWord} conclusion`);
  }

  const reason = `Optimization proof incomplete: ${missingParts.join("; ")}.`;
  const correctionPrompt = [
    "OPTIMIZATION EXTREMUM PROOF WAS MISSING IN THE PREVIOUS ATTEMPT.",
    "You MUST include a genuine mathematical verification of the extremum (do NOT just insert keywords):",
    `- Compute the second derivative (e.g. \\frac{d^2 A}{dx^2} or f''(x)) in 'mathLatex', substitute the critical point, and explicitly show its sign (${
      sense === "max"
        ? "< 0 => local maximum"
        : sense === "min"
          ? "> 0 => local minimum"
          : "< 0 => maximum, > 0 => minimum"
    }) — OR clearly prove the First Derivative Sign-Change Test around the critical point.`,
    `- Keep the exact same verified ${targetWord} value and conclusion across the derivation step, 'finalAnswer', 'verificationNote', and 'examNotes.examAnswer'.`,
  ].join("\n");

  return {
    applicable: true,
    sense,
    passed: false,
    hasExtremumTest,
    hasSignedProof,
    hasExplicitConclusion,
    reason,
    correctionPrompt,
  };
}

// ============================================================================
// GEOMETRY-AWARE DIAGRAM LABELS (ONLY FOR CONCRETE GEOMETRIC OBJECTS)
// ============================================================================

export interface GeometryDiagramLabel {
  name: string;
  role: string;
}

export function deriveGeometryDiagramLabels(
  topic: string
): GeometryDiagramLabel[] {
  const low = topic.toLowerCase();

  // 1. 3D Skew lines & shortest perpendicular distance
  if (
    /\bskew\s+lines?\b/i.test(low) ||
    (/\bshortest\s+distance\b/i.test(low) &&
      /\b(lines?|vector|3d|three[-\s]?dimensional|\\vec|\\hat|cartesian)\b/i.test(
        low
      ) &&
      !/\bparallel\b/i.test(low))
  ) {
    return [
      {
        name: "Skew Line L1 (a1, b1)",
        role: "First 3D line passing through position vector $\\vec{a}_1$ along direction vector $\\vec{b}_1$.",
      },
      {
        name: "Skew Line L2 (a2, b2)",
        role: "Second non-parallel, non-intersecting 3D line through $\\vec{a}_2$ along direction vector $\\vec{b}_2$.",
      },
      {
        name: "Common Perpendicular (Shortest Distance d)",
        role: "Unique segment perpendicular to both $L_1$ and $L_2$, directed along $\\vec{b}_1 \\times \\vec{b}_2$.",
      },
      {
        name: "Connecting Vector (a2 - a1)",
        role: "Vector joining point $\\vec{a}_1$ on $L_1$ to $\\vec{a}_2$ on $L_2$; its projection on $\\vec{b}_1 \\times \\vec{b}_2$ gives $d$.",
      },
    ];
  }

  // 2. Parallel 3D lines shortest distance
  if (
    /\bparallel\s+lines?\b/i.test(low) &&
    /\b(distance|vector|3d|three[-\s]?dimensional)\b/i.test(low)
  ) {
    return [
      {
        name: "Parallel Line L1 (Point a1)",
        role: "First line passing through $\\vec{a}_1$ with shared direction vector $\\vec{b}$.",
      },
      {
        name: "Parallel Line L2 (Point a2)",
        role: "Second line passing through $\\vec{a}_2$ parallel to direction vector $\\vec{b}$.",
      },
      {
        name: "Perpendicular Distance d",
        role: "Shortest distance $d = \\frac{|\\vec{b} \\times (\\vec{a}_2 - \\vec{a}_1)|}{|\\vec{b}|}$ between the parallel lines.",
      },
    ];
  }

  // 3. 3D Line and Plane / Foot of Perpendicular
  if (/\bplane\b/i.test(low) && /\b(line|perpendicular|normal|3d|vector)\b/i.test(low)) {
    return [
      {
        name: "Plane with Normal Vector n",
        role: "3D plane oriented perpendicular to its normal vector $\\vec{n}$.",
      },
      {
        name: "Line / Perpendicular Segment",
        role: "Line intersecting or dropped perpendicularly onto the plane to determine distance or foot of perpendicular.",
      },
    ];
  }

  // 4. Right Circular Cylinder
  if (/\bcylinder\b/i.test(low)) {
    return [
      {
        name: "Base Radius r",
        role: "Radius of the circular top and bottom faces of the cylinder.",
      },
      {
        name: "Height h",
        role: "Vertical distance between the two circular bases.",
      },
      {
        name: "Curved & Circular Surfaces",
        role: "Total surface area combines curved surface $2\\pi rh$ with the circular base area(s).",
      },
    ];
  }

  // 5. Right Circular Cone
  if (/\bcone\b/i.test(low)) {
    return [
      {
        name: "Base Radius r",
        role: "Radius of the circular base of the cone.",
      },
      {
        name: "Vertical Height h",
        role: "Perpendicular height from apex to the center of the base.",
      },
      {
        name: "Slant Height l",
        role: "Distance from apex to the circular rim, related by $l = \\sqrt{r^2 + h^2}$.",
      },
    ];
  }

  // 6. Sphere / Hemisphere
  if (/\b(sphere|hemisphere)\b/i.test(low)) {
    return [
      {
        name: "Center O and Radius R",
        role: "Fixed radius $R$ from the center $O$ to every point on the spherical surface.",
      },
      {
        name: "Cross-Section / Inscribed Solid",
        role: "Geometric slice linking $R$ with the inscribed solid's height and base radius via Pythagoras.",
      },
    ];
  }

  // 7. Inscribed Rectangle in Triangle / Semicircle / Ellipse
  if (
    /\brectangle\b/i.test(low) &&
    /\b(triangle|semicircle|circle|ellipse)\b/i.test(low)
  ) {
    return [
      {
        name: "Outer Boundary Curve / Triangle",
        role: "Constraining geometric boundary that fixes the rectangle's upper corner coordinates.",
      },
      {
        name: "Inscribed Rectangle Vertex (x, y)",
        role: "Upper corner on the boundary linking half-width/width with height $y(x)$.",
      },
      {
        name: "Symmetry Axis & Base",
        role: "Reference axis defining the open physical domain for the optimization variable.",
      },
    ];
  }

  // Never fabricate fake labels for unrecognized topics
  return [];
}