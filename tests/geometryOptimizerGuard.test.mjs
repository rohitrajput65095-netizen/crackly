import test from "node:test";
import assert from "node:assert/strict";
import {
  parseInscribedRectangleInTriangleSpec,
  validateInscribedTriangleRectangle,
} from "../src/lib/geometryOptimizerGuard.ts";

const TRIANGLE_BUG_PROMPT = `
Maximum Area of an Inscribed Rectangle in a Triangle.
Triangle vertices: A = (0,0), B = (12,0), C = (6,12).
A rectangle is inscribed inside the triangle with its base on AB and upper vertices on AC and BC.
Find the maximum area and dimensions of the rectangle.
`;

test("1. Parses A(0,0), B(12,0), C(6,12) geometry without hardcoding", () => {
  const spec = parseInscribedRectangleInTriangleSpec(TRIANGLE_BUG_PROMPT);
  assert.ok(spec);
  assert.equal(spec.baseLength, 12);
  assert.equal(spec.altitude, 12);
  assert.equal(spec.isSymmetric, true);
  assert.equal(spec.symmetryAxisX, 6);
  assert.equal(spec.expectedMaxArea, 36);
  assert.equal(spec.expectedMaxWidth, 6);
  assert.equal(spec.expectedMaxHeight, 6);
  assert.deepEqual(spec.expectedHalfWidthDomain, [0, 6]);
  assert.equal(spec.expectedHalfWidthCritical, 3);
});

test("2. REJECTS the exact variable-aliasing bug (Width = 2x, Height = -2x + 24, A(x) = -4x^2 + 48x)", () => {
  const res = validateInscribedTriangleRectangle({
    problemText: TRIANGLE_BUG_PROMPT,
    stepMathLatex: [
      "y = -2x + 24",
      "A(x) = 2x(-2x + 24) = -4x^2 + 48x",
      "A'(x) = -8x + 48 = 0 \\Rightarrow x = 6",
      "A(6) = 144",
    ],
    stepNarrations: [
      "By symmetry about x = 6, Width = 2x and Height = -2x + 24.",
      "So area function is A(x) = -4x^2 + 48x.",
    ],
    claimedFinalAnswer: "Maximum Area = 144 square units",
  });

  assert.equal(res.applicable, true);
  assert.equal(res.passed, false);
  assert.ok(
    res.checks.some(
      (c) => c.check === "coordinate_variable_consistency" && !c.passed
    )
  );
  assert.ok(
    res.checks.some(
      (c) => c.check === "objective_area_geometry_invariant" && !c.passed
    )
  );
  assert.ok(
    res.checks.some((c) => c.check === "final_maximum_area_value" && !c.passed)
  );
  assert.ok(res.correctionPrompt?.includes("X = 6 + x"));
});

test("3. PASSES the mathematically corrected derivation (P = (6+x, 12-2x), A(x) = 24x - 4x^2, max area = 36)", () => {
  const res = validateInscribedTriangleRectangle({
    problemText: TRIANGLE_BUG_PROMPT,
    stepMathLatex: [
      "y = -2(6 + x) + 24 = 12 - 2x",
      "A(x) = 2x(12 - 2x) = 24x - 4x^2",
      "A'(x) = 24 - 8x = 0 \\Rightarrow x = 3",
      "A''(x) = -8 < 0",
    ],
    stepNarrations: [
      "Let upper-right vertex be P(6+x, y) where x is half-width from X = 6.",
      "Width = 2x and Height = 12 - 2x for 0 < x < 6.",
      "Maximum width = 6, maximum height = 6, maximum area = 36 square units.",
    ],
    claimedFinalAnswer:
      "Maximum Area = 36 square units (Width = 6 units, Height = 6 units)",
  });

  assert.equal(res.applicable, true);
  assert.equal(res.passed, true);
  assert.equal(res.correctionPrompt, null);
});

test("4. PASSES alternative valid parametrizations (right coordinate X or height y)", () => {
  const byRightCoord = validateInscribedTriangleRectangle({
    problemText: TRIANGLE_BUG_PROMPT,
    stepMathLatex: ["A(X) = 2(X - 6)(24 - 2X) = -4X^2 + 72X - 288"],
    stepNarrations: ["Upper-right vertex is (X, 24-2X) for 6 < X < 12."],
    claimedFinalAnswer: "36 sq. units",
  });
  assert.equal(byRightCoord.passed, true);

  const byHeight = validateInscribedTriangleRectangle({
    problemText: TRIANGLE_BUG_PROMPT,
    stepMathLatex: ["A(y) = y(12 - y) = 12y - y^2"],
    stepNarrations: ["By similar triangles width is 12 - y."],
    claimedFinalAnswer: "Maximum area is 36 square units",
  });
  assert.equal(byHeight.passed, true);
});

test("5. Generalizes to arbitrary triangles (not hardcoded to 36)", () => {
  const otherTriangle =
    "Find the maximum area of a rectangle inscribed in triangle with vertices A(0,0), B(10,0), C(5,20).";
  const good = validateInscribedTriangleRectangle({
    problemText: otherTriangle,
    stepMathLatex: ["A(x) = 2x(20 - 4x) = 40x - 8x^2"],
    stepNarrations: ["Symmetric about X = 5, P = (5+x, 20-4x)."],
    claimedFinalAnswer: "Maximum Area = 50 sq. units",
  });
  assert.equal(good.applicable, true);
  assert.equal(good.passed, true);

  const bad = validateInscribedTriangleRectangle({
    problemText: otherTriangle,
    stepMathLatex: ["A(x) = 2x(-4x + 40) = -8x^2 + 80x"],
    stepNarrations: ["Width = 2x and Height = -4x + 40."],
    claimedFinalAnswer: "Maximum Area = 200 sq. units",
  });
  assert.equal(bad.applicable, true);
  assert.equal(bad.passed, false);
});

test("6. Stays not_applicable on non-triangle problems (no false positives)", () => {
  const ellipse = validateInscribedTriangleRectangle({
    problemText:
      "Find the maximum area of a rectangle inscribed in the ellipse x^2/25 + y^2/16 = 1.",
    stepMathLatex: ["A = 40 \\sin(2\\theta)"],
    stepNarrations: ["Max area is 40."],
    claimedFinalAnswer: "40",
  });
  assert.equal(ellipse.applicable, false);
  assert.equal(ellipse.passed, true);
});