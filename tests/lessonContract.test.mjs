import test from "node:test";
import assert from "node:assert/strict";
import {
  parseCanonicalLessonPayload,
  toPdfExportView,
  toWrapUpView,
} from "../src/lib/lessonContract.ts";

function makeBaseVerifiedPayload() {
  return {
    schemaVersion: 1,
    sessionId: "s_ellipse_01",
    problemSpec: {
      rawPrompt: "Find maximum area of rectangle inscribed in ellipse x^2/a^2 + y^2/b^2 = 1",
      normalizedPrompt: "Maximum area rectangle inscribed in ellipse x^2/a^2 + y^2/b^2 = 1",
      classLevel: 12,
      subject: "Mathematics",
      language: "english",
      problemType: "optimization",
      domainInterval: "(0, pi/2)",
      singularitiesChecked: true,
    },
    steps: [
      {
        stepIndex: 1,
        title: "Parametric Area Formula",
        boardLatex: ["A(\\theta) = 4ab\\sin\\theta\\cos\\theta = 2ab\\sin(2\\theta)"],
        subtitleText: "Write area in terms of parametric angle theta.",
        narrationText: "Express the rectangle vertices as a cos theta and b sin theta.",
        visualGate: { allowed: true, visualType: "ellipse_optimization" },
      },
    ],
    finalVerdict: {
      status: "verified",
      lockedAnswerLatex: "A_{\\max} = 2ab",
      lockedAnswerPlain: "Maximum area is 2ab at theta = pi/4.",
      reasoningSummary: "sin(2theta) attains its maximum value of 1 at theta = pi/4.",
      singularityReason: null,
      validatorWarning: null,
    },
    verificationStatus: "verified",
    isComplete: true,
  };
}

test("1. Verified optimization payload locks identical answer across Wrap-Up and PDF", () => {
  const payload = parseCanonicalLessonPayload(makeBaseVerifiedPayload());
  const wrapUp = toWrapUpView(payload);
  const pdf = toPdfExportView(payload);

  assert.equal(Object.isFrozen(payload), true);
  assert.equal(wrapUp.lockedAnswerLatex, "A_{\\max} = 2ab");
  assert.equal(pdf.lockedAnswerLatex, wrapUp.lockedAnswerLatex);
  assert.equal(pdf.lockedAnswerPlain, wrapUp.lockedAnswerPlain);
  assert.equal(pdf.meta.verificationStatus, "verified");
});

test("2. Unbounded cubic tangent problem requires null LaTeX answer and explicit singularity reason", () => {
  const unboundedPayload = {
    schemaVersion: 1,
    sessionId: "s_cubic_tangent_01",
    problemSpec: {
      rawPrompt: "Area of triangle by tangent to y = x^3 - 6x^2 + 9x + 2 on (0,4)",
      normalizedPrompt: "Tangent triangle area for y = x^3 - 6x^2 + 9x + 2 on (0,4)",
      classLevel: 12,
      subject: "Mathematics",
      language: "hinglish",
      problemType: "curve_tangent",
      domainInterval: "(0, 4)",
      singularitiesChecked: true,
    },
    steps: [
      {
        stepIndex: 1,
        title: "Check Horizontal Tangents",
        boardLatex: ["f'(x) = 3x^2 - 12x + 9 = 3(x-1)(x-3)"],
        subtitleText: "At x = 1 and x = 3, the tangent slope becomes zero.",
        narrationText: "Derivative zero hone par tangent horizontal ho jata hai aur denominator zero ho jata hai.",
        visualGate: { allowed: false, visualType: null },
      },
    ],
    finalVerdict: {
      status: "unbounded_or_ill_posed",
      lockedAnswerLatex: null,
      lockedAnswerPlain: "No finite maximum area exists on (0, 4) because f'(a) = 0 at a = 1 and a = 3.",
      reasoningSummary: "As a approaches 1 or 3, x-intercept and triangle area diverge to infinity.",
      singularityReason: "Horizontal tangents at a = 1 and a = 3 cause division by f'(a) = 0.",
      validatorWarning: {
        code: "HORIZONTAL_TANGENT_SINGULARITY",
        problemType: "curve_tangent",
        message: "Slope f'(a) vanishes inside (0, 4); triangle area is unbounded.",
      },
    },
    verificationStatus: "unbounded_or_ill_posed",
    isComplete: true,
  };

  const parsed = parseCanonicalLessonPayload(unboundedPayload);
  const wrapUp = toWrapUpView(parsed);
  const pdf = toPdfExportView(parsed);

  assert.equal(wrapUp.lockedAnswerLatex, null);
  assert.equal(pdf.lockedAnswerLatex, null);
  assert.equal(pdf.singularityReason, wrapUp.singularityReason);
});

test("3. Rejects fabricated finite LaTeX answer when status is unbounded_or_ill_posed", () => {
  const badPayload = makeBaseVerifiedPayload();
  badPayload.verificationStatus = "unbounded_or_ill_posed";
  badPayload.finalVerdict.status = "unbounded_or_ill_posed";
  badPayload.finalVerdict.lockedAnswerLatex = "128";
  badPayload.finalVerdict.singularityReason = "Denominator vanishes at a = 1.";

  assert.throws(
    () => parseCanonicalLessonPayload(badPayload),
    (err) => err?.name === "ZodError" && /lockedAnswerLatex to be null/i.test(err.message)
  );
});

test("4. Blocks cross-topic validator warning leak (e.g. ellipse warning on curve_tangent)", () => {
  const crossTopicLeak = makeBaseVerifiedPayload();
  crossTopicLeak.problemSpec.problemType = "curve_tangent";
  crossTopicLeak.verificationStatus = "needs_review";
  crossTopicLeak.finalVerdict.status = "needs_review";
  crossTopicLeak.finalVerdict.validatorWarning = {
    code: "ELLIPSE_COEFF_DRIFT",
    problemType: "optimization",
    message: "Ellipse coefficient mismatch detected.",
  };

  assert.throws(
    () => parseCanonicalLessonPayload(crossTopicLeak),
    (err) => err?.name === "ZodError" && /does not match problemType/i.test(err.message)
  );
});

test("5. Blocks math validator warnings on conceptual (not_applicable) lessons", () => {
  const bioPayload = makeBaseVerifiedPayload();
  bioPayload.problemSpec.subject = "Biology";
  bioPayload.problemSpec.problemType = "conceptual";
  bioPayload.verificationStatus = "not_applicable";
  bioPayload.finalVerdict.status = "not_applicable";
  bioPayload.finalVerdict.validatorWarning = {
    code: "STRAY_MATH_WARN",
    problemType: "conceptual",
    message: "Should never attach to conceptual lessons.",
  };

  assert.throws(
    () => parseCanonicalLessonPayload(bioPayload),
    (err) => err?.name === "ZodError" && /must not attach a math validatorWarning/i.test(err.message)
  );
});

test("6. Enforces root status parity and blocks 100% completion with zero steps", () => {
  const statusMismatch = makeBaseVerifiedPayload();
  statusMismatch.verificationStatus = "needs_review";
  assert.throws(
    () => parseCanonicalLessonPayload(statusMismatch),
    (err) => err?.name === "ZodError" && /must match finalVerdict\.status/i.test(err.message)
  );

  const emptyComplete = makeBaseVerifiedPayload();
  emptyComplete.steps = [];
  emptyComplete.isComplete = true;
  assert.throws(
    () => parseCanonicalLessonPayload(emptyComplete),
    (err) => err?.name === "ZodError" && /without rendered steps/i.test(err.message)
  );
});