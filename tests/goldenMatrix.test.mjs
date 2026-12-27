import test from "node:test";
import assert from "node:assert/strict";
import { analyzeProblem } from "../src/lib/problemGuard.ts";
import {
  resolveVisualGate,
  validateRequestedVisual,
} from "../src/lib/visualGate.ts";
import {
  getVoiceLocalePolicy,
  runDecoupledSpeechTask,
  verbalizeMathForTts,
} from "../src/lib/ttsRules.ts";
import {
  parseCanonicalLessonPayload,
  toPdfExportView,
  toWrapUpView,
} from "../src/lib/lessonContract.ts";

test("Golden 1 [Bounded Optimization]: Ellipse inscribed rectangle end-to-end parity", () => {
  const analysis = analyzeProblem({
    prompt:
      "Find the maximum area of a rectangle inscribed in the ellipse x^2/25 + y^2/16 = 1",
    classLevel: 12,
    subject: "Mathematics",
    language: "english",
  });

  assert.equal(analysis.problemSpec.problemType, "optimization");
  assert.deepEqual(analysis.singularityRoots, []);

  // Visual gate allows ellipse lab and blocks stray integral sliders
  const visual = resolveVisualGate(analysis.problemSpec, "verified");
  assert.equal(visual.allowed, true);
  assert.equal(visual.visualType, "ellipse_optimization");

  const straySlider = validateRequestedVisual(
    analysis.problemSpec,
    "integral_area_slider",
    "verified"
  );
  assert.equal(straySlider.allowed, false);
  assert.equal(straySlider.blockCode, "PROBLEM_TYPE_MISMATCH");

  // TTS verbalization preserves derivatives, trig, and negative second derivative
  const spoken = verbalizeMathForTts(
    "A(\\theta) = 80 \\sin\\theta \\cos\\theta = 40 \\sin(2\\theta), A'(\\theta) = 80 \\cos(2\\theta), A''(\\theta) = -160 \\sin(2\\theta)",
    analysis.problemSpec.language
  );
  assert.match(spoken, /A prime of theta/i);
  assert.match(spoken, /A double prime of theta/i);
  assert.match(spoken, /minus 160 sine/i);

  // Freeze canonical payload and verify Wrap-Up == PDF answer lock
  const payload = parseCanonicalLessonPayload({
    schemaVersion: 1,
    sessionId: "golden_ellipse_01",
    problemSpec: analysis.problemSpec,
    steps: [
      {
        stepIndex: 1,
        title: "Parametric Area and Derivatives",
        boardLatex: [
          "A(\\theta) = (10\\cos\\theta)(8\\sin\\theta) = 80\\sin\\theta\\cos\\theta = 40\\sin(2\\theta)",
          "A'(\\theta) = 80\\cos(2\\theta), \\quad A''(\\theta) = -160\\sin(2\\theta)",
        ],
        subtitleText: "Area simplifies to 40 sin(2theta), maximized at theta = pi/4.",
        narrationText: spoken,
        visualGate: visual.gate,
      },
    ],
    finalVerdict: {
      status: "verified",
      lockedAnswerLatex: "A_{\\max} = 40",
      lockedAnswerPlain: "Maximum inscribed rectangle area is 40 square units at theta = pi/4.",
      reasoningSummary: "A'(pi/4) = 0 and A''(pi/4) = -160 < 0 confirms global maximum.",
      singularityReason: null,
      validatorWarning: null,
    },
    verificationStatus: "verified",
    isComplete: true,
  });

  const wrapUp = toWrapUpView(payload);
  const pdf = toPdfExportView(payload);

  assert.equal(wrapUp.verificationStatus, "verified");
  assert.equal(wrapUp.lockedAnswerLatex, "A_{\\max} = 40");
  assert.equal(pdf.lockedAnswerLatex, wrapUp.lockedAnswerLatex);
  assert.equal(pdf.lockedAnswerPlain, wrapUp.lockedAnswerPlain);
  assert.equal(pdf.warningBanner, null);
});

test("Golden 2 [Singular / Unbounded]: Cubic tangent triangle on (0, 4) locks unbounded verdict across all views", () => {
  const analysis = analyzeProblem({
    prompt:
      "Find the maximum area of triangle formed by tangent to y = x^3 - 6x^2 + 9x + 2 on (0, 4) with coordinate axes",
    classLevel: 12,
    subject: "Mathematics",
    language: "hinglish",
  });

  assert.equal(analysis.problemSpec.problemType, "curve_tangent");
  assert.equal(analysis.problemSpec.domainInterval, "(0, 4)");
  assert.equal(analysis.initialVerificationStatus, "unbounded_or_ill_posed");
  assert.deepEqual(analysis.singularityRoots, [1, 3]);
  assert.ok(analysis.singularityReason);
  assert.equal(analysis.validatorWarning?.problemType, "curve_tangent");

  // Unbounded status disables optimization/area visuals
  const visual = resolveVisualGate(
    analysis.problemSpec,
    analysis.initialVerificationStatus
  );
  assert.equal(visual.allowed, false);
  assert.equal(visual.blockCode, "UNBOUNDED_PROBLEM_VISUAL_BLOCKED");

  // TTS verbalization reads derivative and subtraction signs cleanly in Hinglish
  const spoken = verbalizeMathForTts(
    "f'(x) = 3x^2 - 12x + 9 = 3(x - 1)(x - 3)",
    analysis.problemSpec.language
  );
  assert.match(spoken, /f prime of x/i);
  assert.match(spoken, /3x squared minus 12x plus 9/i);
  assert.match(spoken, /x minus 1/i);
  assert.match(spoken, /x minus 3/i);

  const basePayload = {
    schemaVersion: 1,
    sessionId: "golden_cubic_tangent_01",
    problemSpec: analysis.problemSpec,
    steps: [
      {
        stepIndex: 1,
        title: "Check Horizontal Tangent Singularities",
        boardLatex: [
          "f'(x) = 3x^2 - 12x + 9 = 3(x - 1)(x - 3)",
          "f'(1) = 0, \\quad f'(3) = 0 \\text{ inside } (0, 4)",
        ],
        subtitleText: "At a = 1 and a = 3, f'(a) = 0 makes the tangent horizontal.",
        narrationText: spoken,
        visualGate: visual.gate,
      },
    ],
    finalVerdict: {
      status: "unbounded_or_ill_posed",
      lockedAnswerLatex: null,
      lockedAnswerPlain:
        "No finite maximum area exists on (0, 4) because horizontal tangents at a = 1 and a = 3 cause division by f'(a) = 0.",
      reasoningSummary:
        "As a approaches 1 or 3, the x-intercept diverges and the triangle area becomes unbounded.",
      singularityReason: analysis.singularityReason,
      validatorWarning: analysis.validatorWarning,
    },
    verificationStatus: "unbounded_or_ill_posed",
    isComplete: true,
  };

  // Contract MUST reject fabricated finite numeric answers on unbounded problems
  assert.throws(() =>
    parseCanonicalLessonPayload({
      ...basePayload,
      finalVerdict: { ...basePayload.finalVerdict, lockedAnswerLatex: "128" },
    })
  );

  // Contract MUST reject cross-topic ellipse warnings leaking onto curve_tangent
  assert.throws(() =>
    parseCanonicalLessonPayload({
      ...basePayload,
      finalVerdict: {
        ...basePayload.finalVerdict,
        validatorWarning: {
          code: "ELLIPSE_COEFF_DRIFT",
          problemType: "optimization",
          message: "Unrelated ellipse warning",
        },
      },
    })
  );

  // Valid unbounded payload locks identical null LaTeX + singularityReason in Wrap-Up and PDF
  const locked = parseCanonicalLessonPayload(basePayload);
  const wrapUp = toWrapUpView(locked);
  const pdf = toPdfExportView(locked);

  assert.equal(wrapUp.lockedAnswerLatex, null);
  assert.equal(pdf.lockedAnswerLatex, null);
  assert.equal(pdf.lockedAnswerPlain, wrapUp.lockedAnswerPlain);
  assert.equal(pdf.singularityReason, wrapUp.singularityReason);
  assert.equal(pdf.warningBanner, analysis.validatorWarning?.message);
});

test("Golden 3 [UI & Sync Smoke]: Quadratic, Biology, Physics visuals + TTS sign & non-blocking guard", async () => {
  // 3A. Quadratic equation: allows roots plot, blocks stray integral/curvature sliders
  const quad = analyzeProblem({
    prompt: "Solve x^2 - 5x + 6 = 0 step-by-step by middle term splitting",
    classLevel: 10,
    subject: "Mathematics",
    language: "hinglish",
  });
  assert.equal(quad.problemSpec.problemType, "algebra");
  assert.equal(
    resolveVisualGate(quad.problemSpec, "verified").visualType,
    "quadratic_roots_plot"
  );
  assert.equal(
    validateRequestedVisual(quad.problemSpec, "integral_area_slider", "verified")
      .allowed,
    false
  );
  assert.equal(
    validateRequestedVisual(quad.problemSpec, "curvature_slider", "verified")
      .allowed,
    false
  );

  const quadSpoken = verbalizeMathForTts(
    "Step-by-step: split -5x into -2x and -3x for x^2 - 5x + 6 = 0",
    "hinglish"
  );
  assert.match(quadSpoken, /Step by step/i);
  assert.match(quadSpoken, /minus 5x/i);
  assert.match(quadSpoken, /minus 2x/i);
  assert.match(quadSpoken, /minus 3x/i);

  // 3B. Biology conceptual: stays not_applicable, allows nephron lab, protects hyphens in Hindi
  const bio = analyzeProblem({
    prompt:
      "Explain the Counter-Current Mechanism in Loop of Henle and Vasa Recta",
    classLevel: 11,
    subject: "Biology",
    language: "hindi",
  });
  assert.equal(bio.problemSpec.problemType, "conceptual");
  assert.equal(bio.initialVerificationStatus, "not_applicable");
  assert.equal(bio.validatorWarning, null);
  assert.equal(getVoiceLocalePolicy("hindi").primaryBcp47, "hi-IN");
  assert.equal(
    resolveVisualGate(bio.problemSpec, bio.initialVerificationStatus).visualType,
    "nephron_counter_current"
  );

  const bioSpoken = verbalizeMathForTts(
    "Counter-Current Mechanism works step-by-step in Loop of Henle",
    "hindi"
  );
  assert.equal(bioSpoken.includes("माइनस"), false);

  // 3C. Physics numerical vs conceptual: lens formula sign check & no hallucinated AC generator visual
  const lens = analyzeProblem({
    prompt:
      "A convex lens has focal length f = +15 cm and object distance u = -30 cm. Find image distance v.",
    classLevel: 10,
    subject: "Physics",
    language: "english",
  });
  assert.equal(lens.problemSpec.problemType, "physics_numerical");
  assert.equal(
    resolveVisualGate(lens.problemSpec, "verified").visualType,
    "ray_optics_lens"
  );
  const lensSpoken = verbalizeMathForTts(
    "1/f = 1/v - 1/u with u = -30 cm",
    "english"
  );
  assert.match(lensSpoken, /minus 1 over u/i);
  assert.match(lensSpoken, /u equals minus 30 cm/i);

  const acGen = analyzeProblem({
    prompt: "Explain how an AC generator works",
    classLevel: 10,
    subject: "Physics",
    language: "english",
  });
  assert.equal(acGen.initialVerificationStatus, "not_applicable");
  assert.equal(
    resolveVisualGate(acGen.problemSpec, acGen.initialVerificationStatus).allowed,
    false
  );

  // 3D. Non-blocking TTS timeout must degrade cleanly to board_only without freezing reveal
  const ttsOutcome = await runDecoupledSpeechTask(
    (signal) =>
      new Promise((resolve) => {
        const timer = setTimeout(() => resolve("late_audio"), 5000);
        signal.addEventListener("abort", () => clearTimeout(timer));
      }),
    35
  );
  assert.equal(ttsOutcome.ok, false);
  if (!ttsOutcome.ok) {
    assert.equal(ttsOutcome.fallbackMode, "board_only");
    assert.equal(ttsOutcome.reason, "timeout");
  }
});