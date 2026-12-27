import test from "node:test";
import assert from "node:assert/strict";
import {
  analyzeProblem,
  classifyProblemType,
  extractDomainInterval,
} from "../src/lib/problemGuard.ts";
import { parseCanonicalLessonPayload } from "../src/lib/lessonContract.ts";

test("1. Cubic tangent triangle on (0, 4) catches horizontal tangent singularities at a = 1, 3", () => {
  const result = analyzeProblem({
    prompt:
      "Find the maximum area of triangle formed by tangent to y = x^3 - 6x^2 + 9x + 2 on (0, 4) with coordinate axes",
    classLevel: 12,
    subject: "Mathematics",
    language: "hinglish",
  });

  assert.equal(result.problemSpec.problemType, "curve_tangent");
  assert.equal(result.problemSpec.domainInterval, "(0, 4)");
  assert.equal(result.initialVerificationStatus, "unbounded_or_ill_posed");
  assert.deepEqual(result.singularityRoots, [1, 3]);
  assert.ok(result.singularityReason);
  assert.equal(result.validatorWarning?.problemType, "curve_tangent");

  // Verify direct compatibility with Phase 1 Canonical Lesson Contract
  const locked = parseCanonicalLessonPayload({
    schemaVersion: 1,
    sessionId: "s_cubic_guard_01",
    problemSpec: result.problemSpec,
    steps: [
      {
        stepIndex: 1,
        title: "Derivative Singularity Check",
        boardLatex: ["f'(x) = 3x^2 - 12x + 9 = 3(x-1)(x-3)"],
        subtitleText: "Slope vanishes at x = 1 and x = 3 inside (0, 4).",
        narrationText: "x = 1 aur x = 3 par derivative zero hai, isliye area unbounded hai.",
        visualGate: { allowed: false, visualType: null },
      },
    ],
    finalVerdict: {
      status: result.initialVerificationStatus,
      lockedAnswerLatex: null,
      lockedAnswerPlain: result.singularityReason,
      reasoningSummary: "Denominator f'(a) approaches zero inside the open interval (0, 4).",
      singularityReason: result.singularityReason,
      validatorWarning: result.validatorWarning,
    },
    verificationStatus: result.initialVerificationStatus,
    isComplete: true,
  });

  assert.equal(locked.verificationStatus, "unbounded_or_ill_posed");
  assert.equal(locked.finalVerdict.lockedAnswerLatex, null);
});

test("2. Same cubic curve on safe sub-interval (1.2, 2.8) does NOT falsely trigger singularity", () => {
  const result = analyzeProblem({
    prompt:
      "Find the maximum area of triangle formed by tangent to y = x^3 - 6x^2 + 9x + 2 on (1.2, 2.8) with axes",
    classLevel: 12,
    subject: "Mathematics",
    language: "english",
  });

  assert.equal(result.problemSpec.problemType, "curve_tangent");
  assert.deepEqual(result.singularityRoots, []);
  assert.equal(result.initialVerificationStatus, "needs_review");
  assert.equal(result.validatorWarning, null);
});

test("3. Unicode superscripts, minus signs, and inequality domain 0 < x < 4 normalize cleanly", () => {
  const result = analyzeProblem({
    prompt:
      "Tangent triangle area for y = x³ − 6x² + 9x + 2 for 0 < x < 4 with x-axis and y-axis",
    classLevel: 12,
    subject: "Mathematics",
    language: "english",
  });

  assert.equal(result.problemSpec.problemType, "curve_tangent");
  assert.equal(result.problemSpec.domainInterval, "(0, 4)");
  assert.equal(result.initialVerificationStatus, "unbounded_or_ill_posed");
  assert.deepEqual(result.singularityRoots, [1, 3]);
});

test("4. Bounded ellipse optimization classifies as optimization without tangent warnings", () => {
  const result = analyzeProblem({
    prompt:
      "Find the maximum area of a rectangle inscribed in the ellipse x^2/25 + y^2/16 = 1",
    classLevel: 12,
    subject: "Mathematics",
    language: "english",
  });

  assert.equal(result.problemSpec.problemType, "optimization");
  assert.equal(result.initialVerificationStatus, "needs_review");
  assert.deepEqual(result.singularityRoots, []);
  assert.equal(result.validatorWarning, null);
});

test("5. Coordinate point P(-2, 0) is NOT mistaken for a domain interval", () => {
  const interval = extractDomainInterval(
    "Tangents PA, PB from P(-2, 0) to y^2 = 8x and normals meeting at Q"
  );
  assert.equal(interval, null);
  assert.equal(
    classifyProblemType(
      "Tangents PA, PB from P(-2, 0) to y^2 = 8x and normals meeting at Q",
      "Mathematics"
    ),
    "curve_tangent"
  );
});

test("6. Conceptual Biology and conceptual Physics stay not_applicable with zero math warnings", () => {
  const bio = analyzeProblem({
    prompt:
      "Explain the Counter-Current Mechanism in Loop of Henle and Vasa Recta",
    classLevel: 11,
    subject: "Biology",
    language: "hinglish",
  });

  assert.equal(bio.problemSpec.problemType, "conceptual");
  assert.equal(bio.initialVerificationStatus, "not_applicable");
  assert.equal(bio.validatorWarning, null);

  const opticsConcept = analyzeProblem({
    prompt:
      "Why does a convex lens form a real, inverted, diminished image when the object is beyond 2F1?",
    classLevel: 10,
    subject: "Physics",
    language: "english",
  });

  assert.equal(opticsConcept.problemSpec.problemType, "conceptual");
  assert.equal(opticsConcept.initialVerificationStatus, "not_applicable");
});

test("7. Physics numerical with explicit values classifies as physics_numerical", () => {
  const opticsNum = analyzeProblem({
    prompt:
      "A convex lens has focal length f = +15 cm and object distance u = -30 cm. Find image distance v.",
    classLevel: 10,
    subject: "Physics",
    language: "english",
  });

  assert.equal(opticsNum.problemSpec.problemType, "physics_numerical");
  assert.equal(opticsNum.initialVerificationStatus, "needs_review");
});