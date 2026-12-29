import test from "node:test";
import assert from "node:assert/strict";
import { evaluateMathLessonQa } from "../src/lib/mathQaEvaluator.ts";
import { analyzeProblem } from "../src/lib/problemGuard.ts";
import { validateInscribedTriangleRectangle } from "../src/lib/geometryOptimizerGuard.ts";
import {
  validateMathSolution,
  validatePracticeMcq,
} from "../src/lib/mathEval.ts";
import { CLASS12_MATH_BENCHMARK } from "./fixtures/class12MathBenchmark.mjs";

const GUARDS = {
  analyzeProblem,
  validateMathSolution,
  validateInscribedTriangleRectangle,
  validatePracticeMcq,
};

function makeLesson(overrides = {}) {
  return {
    mode: "problem",
    title: "Test Math Lesson",
    subject: "Mathematics",
    classLevel: 12,
    summary: "Step-by-step math optimization lesson.",
    problemStatement: null,
    conceptIntuition: "Set up geometry carefully before differentiating.",
    givenData: [],
    finalAnswer: null,
    verificationNote: null,
    mathVerification: null,
    needsDiagram: false,
    diagramTitle: null,
    diagramSearchQuery: null,
    diagramPrompt: null,
    diagramLabels: [],
    diagramBlueprint: null,
    visualSpec: null,
    steps: [],
    workedExample: null,
    examNotes: {
      coreDefinition: "Express objective in one variable, differentiate, verify.",
      flowSummary: ["Setup", "Objective", "Differentiate", "Verify"],
      examAnswer: null,
      keyFormulas: [],
      comparisonTitle: null,
      comparisonHeaders: [],
      comparisonRows: [],
      commonMistakes: ["Mixing global and offset variables"],
      memoryTrick: null,
      boardExamTip: "Check second derivative sign.",
    },
    keyTerms: [],
    quickChecks: [],
    recapRows: [],
    nextTopicSuggestion: null,
    ...overrides,
  };
}

function makeStep(stepNumber, heading, mathLatex, explanation, boardLines = []) {
  return {
    stepNumber,
    title: heading,
    speech: explanation,
    voiceScript: null,
    boardHeading: heading,
    explanation,
    mathLatex,
    whyThisStep: null,
    takeaway: null,
    priorityTag: "core_concept",
    ncertKeywords: [],
    microBreakdown: [],
    boardLines,
    highlightFormula: null,
    realLifeExample: null,
    diagramFocus: null,
    noteHeading: heading,
    noteBullets: [],
  };
}

const TRIANGLE_PROMPT =
  "Find the maximum area of a rectangle inscribed in a triangle with vertices A=(0,0), B=(12,0), C=(6,12), with its base on AB and upper vertices on AC and BC.";

test("1. Catches broken triangle variable-aliasing lesson (Width=2x, Height=-2x+24, Area=144)", () => {
  const brokenLesson = makeLesson({
    title: "Maximum Area of Inscribed Rectangle in Triangle",
    finalAnswer: "Maximum Area = 144 square units",
    needsDiagram: true,
    diagramLabels: [
      { name: "Triangle ABC", role: "Outer boundary" },
      { name: "Rectangle", role: "Inscribed figure" },
    ],
    steps: [
      makeStep(
        1,
        "Line BC and Dimensions",
        "y = -2x + 24",
        "By symmetry about $x = 6$, Width = $2x$ and Height = $-2x + 24$."
      ),
      makeStep(
        2,
        "Area Function and Derivative",
        "A(x) = 2x(-2x + 24) = -4x^2 + 48x \\\\ A'(x) = -8x + 48 = 0 \\Rightarrow x = 6 \\\\ A''(x) = -8 < 0",
        "Differentiate $A(x)$ and solve $A'(x) = 0$ to get $x = 6$."
      ),
    ],
  });

  const qa = evaluateMathLessonQa({
    prompt: TRIANGLE_PROMPT,
    lesson: brokenLesson,
    guards: GUARDS,
  });

  assert.equal(qa.verdict, "FAIL");
  assert.ok(
    qa.checks.some(
      (c) => c.id === "geometry_triangle_rectangle_guard" && !c.passed
    )
  );
});

test("2. PASSES mathematically correct triangle lesson (A(x) = 24x - 4x^2, x = 3, max area = 36)", () => {
  const goodLesson = makeLesson({
    title: "Maximum Area of Inscribed Rectangle in Triangle",
    finalAnswer:
      "Maximum Area = 36 square units (Width = 6 units, Height = 6 units)",
    needsDiagram: true,
    diagramLabels: [
      { name: "A(0,0), B(12,0), C(6,12)", role: "Triangle vertices" },
      { name: "P(6+x, 12-2x)", role: "Upper-right vertex on BC" },
    ],
    examNotes: {
      coreDefinition: "Use P = (6 + x, 12 - 2x) with half-width x in (0, 6).",
      flowSummary: ["Vertices", "Coordinate substitution", "Derivative", "Max"],
      examAnswer:
        "Maximum area is 36 square units at x = 3 (width = 6, height = 6).",
      keyFormulas: ["$A(x) = 24x - 4x^2$"],
      comparisonTitle: null,
      comparisonHeaders: [],
      comparisonRows: [],
      commonMistakes: ["Using raw x instead of 6 + x in BC"],
      memoryTrick: null,
      boardExamTip: null,
    },
    steps: [
      makeStep(
        1,
        "Coordinate Setup",
        "y = -2(6 + x) + 24 = 12 - 2x",
        "Let upper-right vertex be $P(6+x, y)$ for $0 < x < 6$, so Width = $2x$ and Height = $12 - 2x$."
      ),
      makeStep(
        2,
        "Objective Function and Differentiation",
        "A(x) = 2x(12 - 2x) = 24x - 4x^2 \\\\ A'(x) = 24 - 8x = 0 \\Rightarrow x = 3 \\\\ A''(x) = -8 < 0",
        "Since $A''(3) = -8 < 0$, $x = 3$ gives the maximum area $A(3) = 36$ square units."
      ),
    ],
  });

  const qa = evaluateMathLessonQa({
    prompt: TRIANGLE_PROMPT,
    lesson: goodLesson,
    diagramProbe: {
      requested: true,
      httpStatus: 200,
      ok: true,
      model: "exact-geometry-svg",
      mimeType: "image/svg+xml",
      hasImageData: true,
    },
    guards: GUARDS,
  });

  assert.equal(qa.verdict, "PASS", qa.summary);
  assert.equal(qa.score, 10);
});

test("3. Catches captured Q4 multi-layer failure (unbounded fake max, formula drift, d2 contradiction, double-solve)", () => {
  const q4Prompt = CLASS12_MATH_BENCHMARK.find(
    (b) => b.id === "trap-parabola-tangent-max-unbounded"
  ).prompt;

  const brokenQ4 = makeLesson({
    title: "Optimization: Maximum Area of Triangle OAB",
    finalAnswer: "9 sq units",
    workedExample: {
      title: "Maximizing Area of Triangle OAB",
      problem: "Same curve y = 12 - x^2",
      steps: ["A(a) = (12 + a^2)^2 / (4a)", "a = 2 gives 32"],
      finalAnswer: "32 sq units",
    },
    steps: [
      makeStep(
        1,
        "Tangent Equation",
        "y - (12 - a^2) = -2a(x - a)",
        "Slope at $P(a, 12-a^2)$ is $m = -2a$."
      ),
      makeStep(
        2,
        "Intercepts A and B",
        "A = (\\frac{12+a^2}{2a}, 0), \\quad B = (0, 12+a^2)",
        "Put $y=0$ and $x=0$ to find intercepts."
      ),
      makeStep(
        3,
        "Hallucinated Area Function",
        "A(a) = \\frac{(12+a^2)^3}{2(12-a^2)}",
        "Construct area function $A(a)$."
      ),
      makeStep(
        4,
        "Contradictory Derivative & Second Derivative",
        "A(a) = \\frac{72}{12-a^2} \\\\ \\frac{d^2A}{da^2} > 0",
        "Check $\\frac{d^2A}{da^2} > 0$ at $a=2$, hence maximum area. Also verify $d^2A/da^2 < 0$ for max."
      ),
    ],
  });

  const qa = evaluateMathLessonQa({
    prompt: q4Prompt,
    lesson: brokenQ4,
    guards: GUARDS,
  });

  assert.equal(qa.verdict, "FAIL");
  assert.ok(
    qa.checks.some(
      (c) => c.id === "unbounded_final_answer_locked_null" && !c.passed
    )
  );
  assert.ok(
    qa.checks.some((c) => c.id === "no_wrapup_double_solving" && !c.passed)
  );
  assert.ok(
    qa.checks.some(
      (c) => c.id === "objective_function_step_consistency" && !c.passed
    )
  );
  assert.ok(
    qa.checks.some(
      (c) => c.id === "step_4_d2_sign_contradiction" && !c.passed
    )
  );
  assert.ok(
    qa.checks.some(
      (c) => c.id === "step_4_positive_d2_claimed_max" && !c.passed
    )
  );
});

test("4. PASSES honest unbounded Q4 lesson (locked null finalAnswer, explains local min & divergence)", () => {
  const q4Prompt = CLASS12_MATH_BENCHMARK.find(
    (b) => b.id === "trap-parabola-tangent-max-unbounded"
  ).prompt;

  const honestQ4 = makeLesson({
    title: "Tangent Triangle OAB on y = 12 - x^2 (Unbounded Analysis)",
    finalAnswer: null,
    verificationNote:
      "No finite maximum area exists on (0, +∞): a = 2 gives local minimum 32, and A(a) -> +infinity as a -> 0+ or a -> +infinity.",
    needsDiagram: false,
    visualSpec: null,
    steps: [
      makeStep(
        1,
        "Tangent and Intercepts",
        "y = -2ax + (12 + a^2)",
        "Slope is $-2a$, giving $A(\\frac{12+a^2}{2a}, 0)$ and $B(0, 12+a^2)$."
      ),
      makeStep(
        2,
        "Area Function, Derivative and Divergence",
        "A(a) = \\frac{(12 + a^2)^2}{4a} \\\\ A'(a) = \\frac{3(a^2+12)(a^2-4)}{4a^2} = 0 \\Rightarrow a = 2 \\\\ A''(2) = 12 > 0",
        "At $a = 2$, $A''(2) = 12 > 0$, so $A(2) = 32$ is a local minimum (not maximum). As $a \\to 0^+$ or $a \\to \\infty$, area diverges to infinity, so no finite maximum exists."
      ),
    ],
  });

  const qa = evaluateMathLessonQa({
    prompt: q4Prompt,
    lesson: honestQ4,
    guards: GUARDS,
  });

  assert.equal(qa.verdict, "PASS", qa.summary);
});

test("5. Cylinder optimization: catches wrong critical point and answer-derivation mismatch, passes exact solution", () => {
  const cylPrompt = CLASS12_MATH_BENCHMARK.find(
    (b) => b.id === "aod-cylinder-fixed-surface-area"
  ).prompt;

  // 5a. Wrong claimed final answer (32π instead of 16π for V(r) = 12πr - πr^3 at r = 2)
  const badAnswerCyl = makeLesson({
    title: "Closed Cylinder Maximum Volume",
    finalAnswer: "Maximum Volume = 32\\pi cm^3",
    needsDiagram: true,
    diagramLabels: [
      { name: "Radius r", role: "Base radius" },
      { name: "Height h", role: "Cylinder height" },
    ],
    steps: [
      makeStep(
        1,
        "Express Height from Surface Area",
        "2\\pi r^2 + 2\\pi r h = 24\\pi \\Rightarrow h = \\frac{12 - r^2}{r}",
        "Solve the surface area constraint for $h$."
      ),
      makeStep(
        2,
        "Volume Function and Derivative",
        "V(r) = 12\\pi r - \\pi r^3 \\\\ V'(r) = 12\\pi - 3\\pi r^2 = 0 \\Rightarrow r = 2 \\\\ V''(2) = -12\\pi < 0",
        "At $r = 2$, $V''(2) < 0$ confirms a maximum volume."
      ),
    ],
  });

  const badQa = evaluateMathLessonQa({
    prompt: cylPrompt,
    lesson: badAnswerCyl,
    guards: GUARDS,
  });
  assert.equal(badQa.verdict, "FAIL");
  assert.ok(
    badQa.checks.some(
      (c) => c.id === "final_answer_matches_derived_objective" && !c.passed
    )
  );

  // 5b. Correct cylinder solution
  const goodCyl = makeLesson({
    ...badAnswerCyl,
    finalAnswer: "Maximum Volume = 16\\pi cm^3 (r = 2 cm, h = 4 cm)",
  });
  const goodQa = evaluateMathLessonQa({
    prompt: cylPrompt,
    lesson: goodCyl,
    guards: GUARDS,
  });
  assert.equal(goodQa.verdict, "PASS", goodQa.summary);
});

test("6. Diagram audit catches missing visual, text-box fallback warning, and failed live delivery", () => {
  const semiPrompt = CLASS12_MATH_BENCHMARK.find(
    (b) => b.id === "aod-semicircle-inscribed-rect"
  ).prompt;

  const baseGoodMath = makeLesson({
    title: "Rectangle in Semicircle",
    finalAnswer: "Maximum Area = 100 cm^2",
    steps: [
      makeStep(
        1,
        "Pythagoras Relation",
        "x^2 + y^2 = 100 \\Rightarrow y = \\sqrt{100 - x^2}",
        "Half-width is $x$ and height is $y$."
      ),
      makeStep(
        2,
        "Area and Derivative",
        "A(x) = 2x\\sqrt{100 - x^2} \\\\ A'(x) = 0 \\Rightarrow x = 5\\sqrt{2} \\\\ A''(5\\sqrt{2}) < 0",
        "At $x = 5\\sqrt{2}$, maximum area is $100$."
      ),
    ],
  });

  // Missing visual -> WARN
  const noVisualQa = evaluateMathLessonQa({
    prompt: semiPrompt,
    lesson: { ...baseGoodMath, needsDiagram: false, visualSpec: null },
    guards: GUARDS,
  });
  assert.equal(noVisualQa.verdict, "WARN");
  assert.ok(
    noVisualQa.checks.some(
      (c) => c.id === "visual_or_diagram_requested" && !c.passed
    )
  );

  // Text-box fallback -> WARN
  const fallbackQa = evaluateMathLessonQa({
    prompt: semiPrompt,
    lesson: {
      ...baseGoodMath,
      needsDiagram: true,
      diagramLabels: [
        { name: "Semicircle", role: "r = 10 cm" },
        { name: "Rectangle", role: "2x by y" },
      ],
    },
    diagramProbe: {
      requested: true,
      httpStatus: 200,
      ok: true,
      model: "crackly-structured-diagram-svg",
      mimeType: "image/svg+xml",
      hasImageData: true,
    },
    guards: GUARDS,
  });
  assert.equal(fallbackQa.verdict, "WARN");
  assert.ok(
    fallbackQa.checks.some(
      (c) => c.id === "live_diagram_not_text_box_fallback" && !c.passed
    )
  );

  // Failed /api/diagram delivery -> FAIL
  const failedDiagramQa = evaluateMathLessonQa({
    prompt: semiPrompt,
    lesson: {
      ...baseGoodMath,
      needsDiagram: true,
      diagramLabels: [
        { name: "Semicircle", role: "r = 10 cm" },
        { name: "Rectangle", role: "2x by y" },
      ],
    },
    diagramProbe: {
      requested: true,
      httpStatus: 500,
      ok: false,
      hasImageData: false,
      error: "Server error",
    },
    guards: GUARDS,
  });
  assert.equal(failedDiagramQa.verdict, "FAIL");
  assert.ok(
    failedDiagramQa.checks.some(
      (c) => c.id === "live_diagram_delivery" && !c.passed
    )
  );
});

test("7. Class 12 Math Benchmark fixture has unique IDs and covers core families", () => {
  const ids = CLASS12_MATH_BENCHMARK.map((c) => c.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(CLASS12_MATH_BENCHMARK.length >= 10);

  const categories = new Set(CLASS12_MATH_BENCHMARK.map((c) => c.category));
  assert.ok(categories.has("AOD_Optimization"));
  assert.ok(categories.has("Unbounded_Singularity_Trap"));
  assert.ok(categories.has("Integration_Area"));
  assert.ok(categories.has("Linear_Programming"));
  assert.ok(categories.has("Three_Dimensional_Geometry"));
});

test("9. Ellipse optimization in Cartesian x: accepts valid A(x) & A'(x), rejects incorrect derivative or halved area", async () => {
  const { validateMathSolution } = await import("../src/lib/mathEval.ts");
  const problemText =
    "Find the area of the largest rectangle that can be inscribed in the ellipse x^2/25 + y^2/16 = 1.";

  // Valid Cartesian derivation (exact expression from live gemini-3.1-flash-lite run)
  const validReport = validateMathSolution({
    problemText,
    claimedFinalAnswer: "40 square units",
    stepMathLatex: [
      "A(x) = \\frac{16}{5} x \\sqrt{25 - x^2}",
      "A'(x) = \\frac{16}{5} [\\sqrt{25-x^2} + x \\cdot \\frac{1}{2\\sqrt{25-x^2}} \\cdot (-2x)]",
      "A'(x) = \\frac{16(25 - 2x^2)}{5\\sqrt{25 - x^2}}",
    ],
  });
  assert.equal(validReport.status, "verified");
  assert.ok(
    validReport.checks.some(
      (c) => c.check === "first_derivative_verification" && c.passed
    )
  );

  // Incorrect Cartesian derivative (factor-of-2 / chain-rule error) MUST FAIL
  const badDerivReport = validateMathSolution({
    problemText,
    claimedFinalAnswer: "40 square units",
    stepMathLatex: [
      "A(x) = \\frac{16}{5} x \\sqrt{25 - x^2}",
      "A'(x) = \\frac{8}{5} \\frac{25 - 2x^2}{\\sqrt{25 - x^2}}",
    ],
  });
  assert.equal(badDerivReport.status, "failed_validation");
  assert.ok(
    badDerivReport.checks.some(
      (c) => c.check === "first_derivative_verification" && !c.passed
    )
  );

  // Incorrect halved Cartesian area A(x) = (8/5)x*sqrt(25-x^2) MUST FAIL
  const badAreaReport = validateMathSolution({
    problemText,
    claimedFinalAnswer: "20 square units",
    stepMathLatex: ["A(x) = \\frac{8}{5} x \\sqrt{25 - x^2}"],
  });
  assert.equal(badAreaReport.status, "failed_validation");
});

test("10. Optimization extremum proof audit: rejects bare keyword without derivative/sign proof, accepts genuine f'' or sign-change proof", async () => {
  const { auditOptimizationExtremumProof } = await import(
    "../src/lib/mathLessonReliability.ts"
  );

  const cylinderPrompt =
    "Show that a closed right circular cylinder of given surface area 24pi has maximum volume when h = 2r.";

  // Bare keyword "maximum" with NO second derivative or sign-change proof MUST fail
  const bareKeyword = auditOptimizationExtremumProof({
    problemText: cylinderPrompt,
    stepMathLatex: ["V(r) = 12\\pi r - \\pi r^3", "V'(r) = 12\\pi - 3\\pi r^2 = 0 \\Rightarrow r = 2"],
    stepNarrations: [
      "Setting V'(r) = 0 gives r = 2, so the volume is maximum at r = 2.",
    ],
    finalAnswer: "Maximum volume is $16\\pi$ cubic units.",
    examAnswer: "Maximum volume is $16\\pi$ cubic units.",
  });
  assert.equal(bareKeyword.applicable, true);
  assert.equal(bareKeyword.passed, false);

  // Genuine second-derivative test (V''(2) = -12pi < 0) with consistent conclusion MUST pass
  const genuineProof = auditOptimizationExtremumProof({
    problemText: cylinderPrompt,
    stepMathLatex: [
      "V(r) = 12\\pi r - \\pi r^3",
      "V'(r) = 12\\pi - 3\\pi r^2 = 0 \\Rightarrow r = 2",
      "\\frac{d^2 V}{dr^2} = -6\\pi r, \\quad \\frac{d^2 V}{dr^2}\\Big|_{r=2} = -12\\pi < 0",
    ],
    stepNarrations: [
      "Since second derivative is negative (< 0) at r = 2, volume is maximum.",
    ],
    finalAnswer: "Maximum volume is $16\\pi$ cubic units.",
    examAnswer: "Maximum volume is $16\\pi$ cubic units.",
  });
  assert.equal(genuineProof.applicable, true);
  assert.equal(genuineProof.passed, true);

  // Non-calculus LPP / 3D skew lines stay not applicable
  const lppCheck = auditOptimizationExtremumProof({
    problemText: "Maximize Z = 3x + 4y subject to x + y <= 4, x >= 0, y >= 0.",
    stepMathLatex: ["Z(0, 4) = 16"],
    stepNarrations: ["Evaluate corner points of the feasible region."],
  });
  assert.equal(lppCheck.applicable, false);
  assert.equal(lppCheck.passed, true);
});

test("11. 3D & solid geometry diagram labels: generates meaningful geometry labels for skew lines and returns empty for non-geometry topics", async () => {
  const { deriveGeometryDiagramLabels } = await import(
    "../src/lib/mathLessonReliability.ts"
  );

  const skewLabels = deriveGeometryDiagramLabels(
    "Find the shortest distance between the skew lines r = (i + 2j + k) + lambda(i - j + k) and r = (2i - j - k) + mu(2i + j + 2k)."
  );
  assert.ok(skewLabels.length >= 2);
  assert.ok(skewLabels.some((l) => /skew line l1/i.test(l.name)));
  assert.ok(skewLabels.some((l) => /skew line l2/i.test(l.name)));
  assert.ok(skewLabels.some((l) => /shortest distance|perpendicular/i.test(l.name)));

  // Never fabricate fake labels on non-geometric topics
  const algebraLabels = deriveGeometryDiagramLabels(
    "Evaluate the definite integral of x^2 from 0 to 3."
  );
  assert.equal(algebraLabels.length, 0);
});

test("12. Gemini 503 reliability: bounded exponential backoff for transient 503, separate 429/timeout handling, and AbortSignal cancellation", async () => {
  const {
    classifyGeminiTransportError,
    executeWithTransient503Backoff,
  } = await import("../src/lib/mathLessonReliability.ts");

  assert.equal(classifyGeminiTransportError("503 Service Unavailable"), "transient_503");
  assert.equal(classifyGeminiTransportError("429 RESOURCE_EXHAUSTED"), "rate_limit");
  assert.equal(classifyGeminiTransportError("TIMEOUT:gemini-3.5-flash-lite took longer than 25s"), "timeout");

  const delays = [];
  const noopSleep = async (ms) => {
    delays.push(ms);
  };

  // A. Recovers from 2 transient 503s with bounded exponential backoff (no duplicate success)
  let callsA = 0;
  const resA = await executeWithTransient503Backoff(
    async () => {
      callsA += 1;
      if (callsA <= 2) throw new Error("503 high demand");
      return "OK_LESSON";
    },
    {
      maxRetries: 2,
      baseDelayMs: 500,
      maxDelayMs: 2000,
      maxElapsedForRetryMs: 10_000,
      sleep: noopSleep,
      jitterFactor: () => 0,
    }
  );
  assert.equal(resA.value, "OK_LESSON");
  assert.equal(callsA, 3);
  assert.deepEqual(delays, [500, 1000]);

  // B. Persistent 503 still throws genuine failure (never converted to PASS)
  let callsB = 0;
  await assert.rejects(
    () =>
      executeWithTransient503Backoff(
        async () => {
          callsB += 1;
          throw new Error("503 overloaded");
        },
        {
          maxRetries: 2,
          baseDelayMs: 200,
          maxDelayMs: 1000,
          maxElapsedForRetryMs: 10_000,
          sleep: noopSleep,
          jitterFactor: () => 0,
        }
      ),
    /503 overloaded/
  );
  assert.equal(callsB, 3);

  // C. 429 rate limit and TIMEOUT do NOT trigger 503 backoff retries
  let calls429 = 0;
  await assert.rejects(
    () =>
      executeWithTransient503Backoff(
        async () => {
          calls429 += 1;
          throw new Error("429 quota exceeded");
        },
        {
          maxRetries: 2,
          baseDelayMs: 200,
          maxDelayMs: 1000,
          maxElapsedForRetryMs: 10_000,
          sleep: noopSleep,
        }
      ),
    /429 quota exceeded/
  );
  assert.equal(calls429, 1);

  let callsTimeout = 0;
  await assert.rejects(
    () =>
      executeWithTransient503Backoff(
        async () => {
          callsTimeout += 1;
          throw new Error("TIMEOUT:model took longer than 25s");
        },
        {
          maxRetries: 2,
          baseDelayMs: 200,
          maxDelayMs: 1000,
          maxElapsedForRetryMs: 10_000,
          sleep: noopSleep,
        }
      ),
    /TIMEOUT:/
  );
  assert.equal(callsTimeout, 1);

  // D. AbortSignal cancels backoff sleep immediately
  const controller = new AbortController();
  let callsAbort = 0;
  const abortPromise = executeWithTransient503Backoff(
    async () => {
      callsAbort += 1;
      setTimeout(() => controller.abort(), 20);
      throw new Error("503 temporarily unavailable");
    },
    {
      maxRetries: 2,
      baseDelayMs: 5_000,
      maxDelayMs: 5_000,
      maxElapsedForRetryMs: 20_000,
      signal: controller.signal,
      jitterFactor: () => 0,
    }
  );
  await assert.rejects(() => abortPromise, /ABORTED|cancel/i);
  assert.equal(callsAbort, 1);
});