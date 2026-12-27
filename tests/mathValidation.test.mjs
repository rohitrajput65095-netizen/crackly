import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import katex from "katex";
import {
  checkExpressionEquivalence,
  compileMathExpression,
  evaluateConstantExpression,
  evaluateDefiniteIntegralRigorous,
  validateMathSolution,
  validatePracticeMcq,
  verifyAntiderivative,
} from "../src/lib/mathEval.ts";

const REFERENCE_PROBLEM_UNICODE =
  "Find all real values of x satisfying: ∫₀ˣ (t² + 1)/(t⁴ + 1) dt = π/4";
const REFERENCE_PROBLEM_LATEX =
  "Find all real values of x satisfying: \\int_{0}^{x} \\frac{t^2 + 1}{t^4 + 1} dt = \\frac{\\pi}{4}";

// 1. Reference definite integral problem (Part 1 & Part 8)
test("Reference integral problem: accepts x ≈ 0.7092120348 and rejects x = 1", () => {
  const exactA = Math.sqrt(2) * Math.tan((Math.PI / 2) * (1 - 1 / Math.SQRT2));
  const exactX = (Math.sqrt(exactA * exactA + 4) - exactA) / 2;
  assert.ok(
    Math.abs(exactX - 0.7092120348) < 1e-8,
    `Expected exactX ≈ 0.7092120348, got ${exactX}`
  );

  // Reject incorrect x = 1 (Unicode & LaTeX)
  for (const prompt of [REFERENCE_PROBLEM_UNICODE, REFERENCE_PROBLEM_LATEX]) {
    const rejected = validateMathSolution({
      problemText: prompt,
      claimedFinalAnswer: "x = 1",
    });
    assert.equal(rejected.status, "failed_validation");
    assert.ok(
      rejected.computedAnswer?.includes("0.709212034"),
      `Expected computedAnswer near 0.7092120348, got ${rejected.computedAnswer}`
    );
    assert.ok(
      rejected.checks.some(
        (c) => c.check === "original_integral_substitution" && !c.passed
      )
    );
  }

  // Accept valid solution with proper improper-limit derivation
  const accepted = validateMathSolution({
    problemText: REFERENCE_PROBLEM_LATEX,
    claimedFinalAnswer: "x = (\\sqrt{a^2 + 4} - a)/2 \\approx 0.7092120348",
    stepMathLatex: [
      "a = \\sqrt{2}\\tan\\left(\\frac{\\pi}{2}\\left(1 - \\frac{1}{\\sqrt{2}}\\right)\\right)",
      "I(x) = \\lim_{\\varepsilon \\to 0^+} \\int_{\\varepsilon}^{x} \\frac{du}{u^2 + 2}",
    ],
    stepText: [
      "Evaluate the lower boundary as an improper limit ε -> 0+ because u = t - 1/t is undefined at t = 0.",
    ],
  });
  assert.equal(accepted.status, "verified");
  assert.equal(accepted.warnings.length, 0);
  assert.ok(
    accepted.numericError !== null &&
      accepted.numericError !== undefined &&
      accepted.numericError < 1e-6
  );

  // Flag missing improper-limit explanation when u = t - 1/t is used across t = 0
  const missingLimitNote = validateMathSolution({
    problemText: REFERENCE_PROBLEM_LATEX,
    claimedFinalAnswer: "x \\approx 0.7092120348",
    stepText: ["Substitute u = t - 1/t and plug in 0 directly."],
  });
  assert.equal(missingLimitNote.status, "verified");
  assert.ok(
    missingLimitNote.warnings.some((w) => /t\s*=\s*0/i.test(w)),
    "Expected domain warning for u = t - 1/t without improper limit"
  );
});

// 2. Antiderivative differentiation verification
test("Antiderivative verification: confirms valid antiderivatives and catches sign bugs", () => {
  const refAnti = verifyAntiderivative(
    "(t^2 + 1)/(t^4 + 1)",
    "(1/sqrt(2)) * arctan((t - 1/t)/sqrt(2)) + C",
    "t",
    [0.25, 0.5, 0.7092120348, 1.5, 2.8]
  );
  assert.equal(refAnti.valid, true);

  const cosRight = verifyAntiderivative("cos(x)", "sin(x) + C", "x");
  assert.equal(cosRight.valid, true);

  const cosWrongSign = verifyAntiderivative("cos(x)", "-sin(x) + C", "x");
  assert.equal(cosWrongSign.valid, false);
});

// 3. Definite integral evaluation (standard + negative + reversed limits)
test("Definite integrals: standard, negative limits, and reversed limits", () => {
  const std = validateMathSolution({
    problemText: "Evaluate \\int_{0}^{1} \\frac{1}{1 + x^2} dx",
    claimedFinalAnswer: "\\frac{\\pi}{4}",
  });
  assert.equal(std.status, "verified");

  const negBounds = validateMathSolution({
    problemText: "Evaluate \\int_{-1}^{0} x^2 dx",
    claimedFinalAnswer: "\\frac{1}{3}",
  });
  assert.equal(negBounds.status, "verified");

  const reversedCorrect = validateMathSolution({
    problemText: "Evaluate \\int_{1}^{0} x^2 dx",
    claimedFinalAnswer: "-\\frac{1}{3}",
  });
  assert.equal(reversedCorrect.status, "verified");

  const reversedWrongSign = validateMathSolution({
    problemText: "Evaluate \\int_{1}^{0} x^2 dx",
    claimedFinalAnswer: "\\frac{1}{3}",
  });
  assert.equal(reversedWrongSign.status, "failed_validation");

  const oddSymmetric = validateMathSolution({
    problemText: "Evaluate \\int_{-2}^{2} x^3 dx",
    claimedFinalAnswer: "0",
  });
  assert.equal(oddSymmetric.status, "verified");
});

// 4. Zero-boundary handling, improper integrals, and interior singularities
test("Zero-boundary improper integrals and interior singularity guards", () => {
  // Integrable boundary singularity at x = 0: ∫₀¹ (1/√x) dx = 2
  const integrableImproper = validateMathSolution({
    problemText: "Evaluate \\int_{0}^{1} \\frac{1}{\\sqrt{x}} dx",
    claimedFinalAnswer: "2",
  });
  assert.equal(integrableImproper.status, "verified");

  // Divergent boundary singularity: ∫₀¹ (1/x) dx diverges
  const divergentClaimFinite = validateMathSolution({
    problemText: "Evaluate \\int_{0}^{1} \\frac{1}{x} dx",
    claimedFinalAnswer: "1",
  });
  assert.equal(divergentClaimFinite.status, "failed_validation");

  const divergentClaimRight = validateMathSolution({
    problemText: "Evaluate \\int_{0}^{1} \\frac{1}{x} dx",
    claimedFinalAnswer: "Divergent",
  });
  assert.equal(divergentClaimRight.status, "verified");

  // Semi-infinite improper integral: ∫₀^∞ 1/(1+t^2) dt = π/2
  const fnInf = compileMathExpression("1/(1 + t^2)", "t");
  assert.ok(fnInf);
  const infRes = evaluateDefiniteIntegralRigorous(fnInf, 0, Infinity, 1e-7);
  assert.equal(infRes.converged, true);
  assert.ok(
    infRes.value !== null && Math.abs(infRes.value - Math.PI / 2) < 1e-3
  );

  // Interior singularity trap: ∫₋₁¹ (1/x²) dx must NEVER accept naive FTC value -2
  const interiorSingularity = validateMathSolution({
    problemText: "Evaluate \\int_{-1}^{1} \\frac{1}{x^2} dx",
    claimedFinalAnswer: "-2",
  });
  assert.equal(interiorSingularity.status, "failed_validation");
});

// 5. Domain restrictions (division by zero, log domain)
test("Domain restrictions: division by zero and logarithmic domain", () => {
  const divZero = validateMathSolution({
    problemText: "Solve (x^2 - 1)/(x - 1) = 2",
    claimedFinalAnswer: "x = 1",
  });
  assert.equal(divZero.status, "failed_validation");
  assert.ok(
    divZero.checks.some(
      (c) => c.check === "domain_and_singularity_check" && !c.passed
    )
  );

  const logValid = validateMathSolution({
    problemText: "Solve \\ln(x) = 1",
    claimedFinalAnswer: "x = e",
  });
  assert.equal(logValid.status, "verified");

  const logInvalid = validateMathSolution({
    problemText: "Solve \\ln(x) = 1",
    claimedFinalAnswer: "x = -e",
  });
  assert.equal(logInvalid.status, "failed_validation");
});

// 6. Inverse trigonometric principal branches
test("Inverse trigonometric principal value branches", () => {
  const asinRight = validateMathSolution({
    problemText: "Evaluate \\arcsin(\\sin(2\\pi/3))",
    claimedFinalAnswer: "\\frac{\\pi}{3}",
  });
  assert.equal(asinRight.status, "verified");

  const asinWrongBranch = validateMathSolution({
    problemText: "Evaluate \\arcsin(\\sin(2\\pi/3))",
    claimedFinalAnswer: "\\frac{2\\pi}{3}",
  });
  assert.equal(asinWrongBranch.status, "failed_validation");

  const atanRight = validateMathSolution({
    problemText: "Evaluate \\arctan(\\tan(3\\pi/4))",
    claimedFinalAnswer: "-\\frac{\\pi}{4}",
  });
  assert.equal(atanRight.status, "verified");

  const atanWrongBranch = validateMathSolution({
    problemText: "Evaluate \\arctan(\\tan(3\\pi/4))",
    claimedFinalAnswer: "\\frac{3\\pi}{4}",
  });
  assert.equal(atanWrongBranch.status, "failed_validation");
});

// 7. Multiple-root completeness & extraneous roots
test("Multiple-root equations and extraneous root rejection", () => {
  const multiComplete = validateMathSolution({
    problemText: "Find all real values of x satisfying x^2 - 5x + 6 = 0",
    claimedFinalAnswer: "x = 2, 3",
  });
  assert.equal(multiComplete.status, "verified");

  const multiMissing = validateMathSolution({
    problemText: "Find all real values of x satisfying x^2 - 5x + 6 = 0",
    claimedFinalAnswer: "x = 2",
  });
  assert.equal(multiMissing.status, "failed_validation");

  const pmRoots = validateMathSolution({
    problemText: "Solve x^2 = 4",
    claimedFinalAnswer: "x = \\pm 2",
  });
  assert.equal(pmRoots.status, "verified");

  // Extraneous root check: sqrt(x + 2) = x has only x = 2 (x = -1 is extraneous)
  const extraneousOnlyValid = validateMathSolution({
    problemText: "Solve \\sqrt{x + 2} = x",
    claimedFinalAnswer: "x = 2",
  });
  assert.equal(extraneousOnlyValid.status, "verified");

  const extraneousIncluded = validateMathSolution({
    problemText: "Solve \\sqrt{x + 2} = x",
    claimedFinalAnswer: "x = 2, -1",
  });
  assert.equal(extraneousIncluded.status, "failed_validation");
});

// 8. Symbolic/numerical equation equivalence
test("Expression equivalence and constant evaluation", () => {
  const eq1 = checkExpressionEquivalence(
    "(t^2 + 1)/(t^4 + 1)",
    "(1 + 1/t^2)/((t - 1/t)^2 + 2)",
    "t",
    [0.2, 0.7, 1.5, 3.1]
  );
  assert.equal(eq1.equivalent, true);

  const eq2 = checkExpressionEquivalence("sin(2*x)", "2*sin(x)*cos(x)", "x");
  assert.equal(eq2.equivalent, true);

  const eqFalse = checkExpressionEquivalence("sin(2*x)", "2*sin(x)", "x");
  assert.equal(eqFalse.equivalent, false);

  const val = evaluateConstantExpression("\\frac{1}{\\sqrt{2}} * \\frac{\\pi}{2}");
  assert.ok(val !== null && Math.abs(val - Math.PI / (2 * Math.SQRT2)) < 1e-12);
});

// 9. Practice MCQ answer-key QA (Part 7)
test("Practice MCQ QA: verifies valid keys and catches wrong, ambiguous, or malformed keys", () => {
  const validMcq = validatePracticeMcq({
    question: REFERENCE_PROBLEM_UNICODE,
    options: [
      "$x = 1$",
      "$x \\approx 0.7092120348$",
      "$x = 0$",
      "$x = \\sqrt{2}$",
    ],
    answerIndex: 1,
    explanation: "Evaluating the improper limit at 0 gives x ≈ 0.7092120348.",
  });
  assert.equal(validMcq.valid, true);
  assert.equal(validMcq.status, "verified");

  const wrongKeyMcq = validatePracticeMcq({
    question: REFERENCE_PROBLEM_UNICODE,
    options: [
      "$x = 1$",
      "$x \\approx 0.7092120348$",
      "$x = 0$",
      "$x = \\sqrt{2}$",
    ],
    answerIndex: 0,
    explanation: "Wrongly claims x = 1.",
  });
  assert.equal(wrongKeyMcq.valid, false);
  assert.equal(wrongKeyMcq.status, "failed_validation");
  assert.equal(wrongKeyMcq.correctedAnswerIndex, 1);

  const ambiguousMcq = validatePracticeMcq({
    question: "Solve 2x = 1",
    options: ["$1/2$", "$0.5$", "$2$", "$-1$"],
    answerIndex: 0,
    explanation: "Two options are mathematically identical.",
  });
  assert.equal(ambiguousMcq.valid, false);
  assert.equal(ambiguousMcq.status, "failed_validation");

  const brokenLatexMcq = validatePracticeMcq({
    question: "Evaluate $\\frac{1}{2} + 1",
    options: ["$3/2$", "$1$", "$2$", "$0$"],
    answerIndex: 0,
    explanation: "Unbalanced dollar delimiter.",
  });
  assert.equal(brokenLatexMcq.valid, false);
  assert.equal(brokenLatexMcq.status, "failed_validation");
});

// 10. LaTeX rendering & responsive UI guardrails (Part 6 & Part 8)
test("LaTeX rendering and responsive CSS/UI guardrails", () => {
  const expressions = [
    "\\int_{0}^{x} \\frac{t^{2} + 1}{t^{4} + 1}\\,dt = \\frac{\\pi}{4}",
    "\\begin{aligned} I(x) &= \\lim_{\\varepsilon \\to 0^{+}} \\int_{\\varepsilon}^{x} \\frac{du}{u^{2} + 2} \\\\ &= \\frac{1}{\\sqrt{2}}\\left[\\tan^{-1}\\!\\left(\\frac{x - 1/x}{\\sqrt{2}}\\right) + \\frac{\\pi}{2}\\right] \\end{aligned}",
    "x = \\frac{\\sqrt{a^{2} + 4} - a}{2} \\approx 0.7092120348",
  ];

  for (const expr of expressions) {
    const html = katex.renderToString(expr, {
      displayMode: true,
      throwOnError: true,
      strict: false,
    });
    assert.ok(html.includes("katex-display"));
    assert.ok(!html.includes("katex-error"));
  }

  const rootDir = process.cwd();
  const globalsCss = fs.readFileSync(
    path.join(rootDir, "src", "app", "globals.css"),
    "utf8"
  );
  const mathTextTsx = fs.readFileSync(
    path.join(rootDir, "src", "components", "math", "MathText.tsx"),
    "utf8"
  );
  const boardTsx = fs.readFileSync(
    path.join(rootDir, "src", "components", "classroom", "BeatStreamBoard.tsx"),
    "utf8"
  );

  // Verify responsive mobile typography, overflow scrolling, contrast class, and status gating
  assert.ok(globalsCss.includes("@media (max-width: 640px)"));
  assert.ok(globalsCss.includes(".crackly-dark-math"));
  assert.ok(globalsCss.includes(".crackly-math-block"));
  assert.ok(mathTextTsx.includes("overflow-x-auto"));
  assert.ok(mathTextTsx.includes("min-w-fit"));
  assert.ok(boardTsx.includes("FinalAnswerVerificationCard"));
  assert.ok(boardTsx.includes("failed_validation"));
  assert.ok(boardTsx.includes("validation_pending"));
});