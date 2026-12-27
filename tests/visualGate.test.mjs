import test from "node:test";
import assert from "node:assert/strict";
import { analyzeProblem } from "../src/lib/problemGuard.ts";
import {
  resolveVisualGate,
  validateRequestedVisual,
} from "../src/lib/visualGate.ts";

test("1. Bounded ellipse optimization allows ellipse_optimization and blocks integral slider", () => {
  const analysis = analyzeProblem({
    prompt:
      "Find the maximum area of a rectangle inscribed in the ellipse x^2/25 + y^2/16 = 1",
    classLevel: 12,
    subject: "Mathematics",
    language: "english",
  });

  const resolved = resolveVisualGate(analysis.problemSpec, "verified");
  assert.equal(resolved.allowed, true);
  assert.equal(resolved.visualType, "ellipse_optimization");
  assert.deepEqual(resolved.gate, {
    allowed: true,
    visualType: "ellipse_optimization",
  });

  const straySlider = validateRequestedVisual(
    analysis.problemSpec,
    "integral_area_slider",
    "verified"
  );
  assert.equal(straySlider.allowed, false);
  assert.equal(straySlider.blockCode, "PROBLEM_TYPE_MISMATCH");
});

test("2. Unbounded cubic tangent on (0, 4) blocks all optimization/area visuals", () => {
  const analysis = analyzeProblem({
    prompt:
      "Find the maximum area of triangle formed by tangent to y = x^3 - 6x^2 + 9x + 2 on (0, 4) with coordinate axes",
    classLevel: 12,
    subject: "Mathematics",
    language: "hinglish",
  });

  const resolved = resolveVisualGate(
    analysis.problemSpec,
    analysis.initialVerificationStatus
  );
  assert.equal(resolved.allowed, false);
  assert.equal(resolved.visualType, null);
  assert.equal(resolved.blockCode, "UNBOUNDED_PROBLEM_VISUAL_BLOCKED");

  const forced = validateRequestedVisual(
    analysis.problemSpec,
    "integral_area_slider",
    analysis.initialVerificationStatus
  );
  assert.equal(forced.allowed, false);
  assert.equal(forced.blockCode, "UNBOUNDED_PROBLEM_VISUAL_BLOCKED");
});

test("3. Definite integral topic allows integral_area_slider", () => {
  const analysis = analyzeProblem({
    prompt: "Evaluate the definite integral of x^2 from 0 to 3",
    classLevel: 12,
    subject: "Mathematics",
    language: "english",
  });

  const resolved = resolveVisualGate(analysis.problemSpec, "verified");
  assert.equal(resolved.allowed, true);
  assert.equal(resolved.visualType, "integral_area_slider");
});

test("4. Quadratic equation allows quadratic_roots_plot and blocks stray integral/curvature sliders", () => {
  const analysis = analyzeProblem({
    prompt: "Solve x^2 - 5x + 6 = 0 by middle term splitting",
    classLevel: 10,
    subject: "Mathematics",
    language: "hinglish",
  });

  const resolved = resolveVisualGate(analysis.problemSpec, "verified");
  assert.equal(resolved.allowed, true);
  assert.equal(resolved.visualType, "quadratic_roots_plot");

  const integralBlocked = validateRequestedVisual(
    analysis.problemSpec,
    "integral_area_slider",
    "verified"
  );
  assert.equal(integralBlocked.allowed, false);
  assert.equal(integralBlocked.blockCode, "PROBLEM_TYPE_MISMATCH");

  const unknownBlocked = validateRequestedVisual(
    analysis.problemSpec,
    "curvature_slider",
    "verified"
  );
  assert.equal(unknownBlocked.allowed, false);
  assert.equal(unknownBlocked.blockCode, "UNKNOWN_OR_UNREGISTERED_VISUAL");
});

test("5. Biology Loop of Henle allows nephron_counter_current and blocks optics diagrams", () => {
  const analysis = analyzeProblem({
    prompt:
      "Explain the Counter-Current Mechanism in Loop of Henle and Vasa Recta",
    classLevel: 11,
    subject: "Biology",
    language: "hinglish",
  });

  const resolved = resolveVisualGate(
    analysis.problemSpec,
    analysis.initialVerificationStatus
  );
  assert.equal(resolved.allowed, true);
  assert.equal(resolved.visualType, "nephron_counter_current");

  const wrongSubject = validateRequestedVisual(
    analysis.problemSpec,
    "ray_optics_lens",
    analysis.initialVerificationStatus
  );
  assert.equal(wrongSubject.allowed, false);
  assert.equal(wrongSubject.blockCode, "TOPIC_KEYWORD_MISMATCH");
});

test("6. Conceptual topic with no registered visual cleanly returns NO_MATCHING_VISUAL", () => {
  const analysis = analyzeProblem({
    prompt: "Explain how an AC generator works",
    classLevel: 10,
    subject: "Physics",
    language: "english",
  });

  const resolved = resolveVisualGate(
    analysis.problemSpec,
    analysis.initialVerificationStatus
  );
  assert.equal(resolved.allowed, false);
  assert.equal(resolved.visualType, null);
  assert.equal(resolved.blockCode, "NO_MATCHING_VISUAL");

  const hallucinated = validateRequestedVisual(
    analysis.problemSpec,
    "nephron_counter_current",
    analysis.initialVerificationStatus
  );
  assert.equal(hallucinated.allowed, false);
  assert.equal(hallucinated.blockCode, "TOPIC_KEYWORD_MISMATCH");
});

test("7. Convex lens numerical allows ray_optics_lens; parabola tangents allow parabola_conic", () => {
  const lens = analyzeProblem({
    prompt:
      "A convex lens has focal length f = +15 cm and object distance u = -30 cm. Find image distance v.",
    classLevel: 10,
    subject: "Physics",
    language: "english",
  });
  assert.equal(
    resolveVisualGate(lens.problemSpec, "verified").visualType,
    "ray_optics_lens"
  );

  const parabola = analyzeProblem({
    prompt:
      "Tangents PA, PB from P(-2, 0) to y^2 = 8x and normals meeting at Q",
    classLevel: 11,
    subject: "Mathematics",
    language: "english",
  });
  assert.equal(
    resolveVisualGate(parabola.problemSpec, "needs_review").visualType,
    "parabola_conic"
  );
});