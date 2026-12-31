import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  buildGraphModel,
  computeSignedAndGeometricIntegral,
} from "../src/lib/graphEngine.ts";
import { validateMathSolution } from "../src/lib/mathEval.ts";

// 1. D05: Signed integral vs geometric area (negative, crossing, and two-curve regions)
test("D05: graphEngine separates signed integral from geometric area on negative and crossing curves", () => {
  // f(x) = x^2 - 5x + 6 on [2, 3]: entirely below x-axis -> signed = -1/6, area = +1/6
  const belowModel = buildGraphModel({
    expression: "x^2 - 5*x + 6",
    xMin: 0,
    xMax: 5,
    shadeFrom: 2,
    shadeTo: 3,
    xLabel: "x",
    yLabel: "y",
    keyPoints: [],
  });
  assert.ok(belowModel.signedIntegral !== null);
  assert.ok(belowModel.geometricArea !== null);
  assert.ok(
    Math.abs(belowModel.signedIntegral - -1 / 6) < 1e-6,
    `Expected signed integral -1/6, got ${belowModel.signedIntegral}`
  );
  assert.ok(
    Math.abs(belowModel.geometricArea - 1 / 6) < 1e-6,
    `Expected geometric area +1/6, got ${belowModel.geometricArea}`
  );
  assert.equal(belowModel.hasSignCrossing, false);
  assert.ok(belowModel.shadedRegions.every((r) => r.sign === -1));

  // f(x) = x on [-1, 1]: zero crossing at 0 -> signed = 0, area = 1
  const crossModel = buildGraphModel({
    expression: "x",
    xMin: -2,
    xMax: 2,
    shadeFrom: -1,
    shadeTo: 1,
    xLabel: "x",
    yLabel: "y",
    keyPoints: [],
  });
  assert.ok(crossModel.signedIntegral !== null);
  assert.ok(crossModel.geometricArea !== null);
  assert.ok(Math.abs(crossModel.signedIntegral) < 1e-6);
  assert.ok(Math.abs(crossModel.geometricArea - 1) < 1e-6);
  assert.equal(crossModel.hasSignCrossing, true);
  assert.equal(crossModel.shadedRegions.length, 2);

  // Constant negative integrand f(x) = -1 on [0, 1] -> signed = -1, area = +1
  const negConst = computeSignedAndGeometricIntegral(() => -1, 0, 1);
  assert.ok(Math.abs((negConst.signedIntegral ?? 0) - -1) < 1e-6);
  assert.ok(Math.abs((negConst.geometricArea ?? 0) - 1) < 1e-6);

  // Two-curve enclosed area between y = x and y = x^2 on [0, 1] -> Area = 1/6
  const twoCurve = buildGraphModel({
    expression: "x",
    secondExpression: "x^2",
    xMin: -0.5,
    xMax: 1.5,
    shadeFrom: 0,
    shadeTo: 1,
    xLabel: "x",
    yLabel: "y",
    keyPoints: [],
  });
  assert.equal(twoCurve.hasTwoCurves, true);
  assert.ok(
    twoCurve.geometricArea !== null &&
      Math.abs(twoCurve.geometricArea - 1 / 6) < 1e-5
  );
});

// 2. Q02 + Q03: Parabola tangent-triangle optimization & narration contradiction guards
test("Q02 & Q03: parabola tangent-triangle optimization verifies min 32 at a=2 and rejects wrong max, intercepts, or narration drift", () => {
  const prompt =
    "Find the maximum and minimum area of the triangle formed by the tangent to the parabola y = 12 - x² at (a, 12 - a²) with a > 0 and the coordinate axes.";

  const valid = validateMathSolution({
    problemText: prompt,
    claimedFinalAnswer:
      "Minimum area = 32 sq units at a = 2; no finite maximum (unbounded as a -> 0+ or a -> ∞)",
    stepMathLatex: [
      "y = -2ax + (12 + a^2)",
      "S(a) = \\frac{(12 + a^2)^2}{4a}",
      "S'(a) = \\frac{3(a^2 + 12)(a^2 - 4)}{4a^2} = 0 \\Rightarrow a = 2",
    ],
    stepNarrations: [
      "Solving S'(a) = 0 gives a² = 4, so the only positive stationary point is a = 2, giving minimum area 32.",
    ],
  });
  assert.equal(valid.status, "verified");

  // Rejects false finite maximum
  const wrongFiniteMax = validateMathSolution({
    problemText: prompt,
    claimedFinalAnswer: "Maximum area = 32 sq units at a = 2",
  });
  assert.equal(wrongFiniteMax.status, "failed_validation");
  assert.ok(
    wrongFiniteMax.checks.some(
      (c) => c.check === "optimization_unbounded_maximum_guard" && !c.passed
    )
  );

  // Q02: Rejects contradictory intermediate narration (a² = 12 / a = 2√3)
  const narrationDrift = validateMathSolution({
    problemText: prompt,
    claimedFinalAnswer: "Minimum area = 32 at a = 2; no finite maximum",
    stepNarrations: [
      "Setting derivative to zero gives a² = 12, so a = 2√3, then area is 32.",
    ],
  });
  assert.equal(narrationDrift.status, "failed_validation");
  assert.ok(
    narrationDrift.checks.some(
      (c) => c.check === "canonical_narration_sync" && !c.passed
    )
  );

  // Q03: Rejects intercept sign error (12 - a² instead of 12 + a²)
  const wrongIntercept = validateMathSolution({
    problemText: prompt,
    claimedFinalAnswer: "Minimum area = 32 at a = 2; no finite maximum",
    stepMathLatex: ["y-intercept = 12 - a^2"],
  });
  assert.equal(wrongIntercept.status, "failed_validation");
  assert.ok(
    wrongIntercept.checks.some(
      (c) => c.check === "tangent_intercept_verification" && !c.passed
    )
  );
});

// 3. Plain-English definite integral validation (D03 / audit table coverage)
test("Plain-English definite integrals validate correctly", () => {
  const okSq = validateMathSolution({
    problemText: "Find the integral of x^2 on [0, 1]",
    claimedFinalAnswer: "1/3",
  });
  assert.equal(okSq.status, "verified");

  const wrongSq = validateMathSolution({
    problemText: "Find the integral of x^2 on [0, 1]",
    claimedFinalAnswer: "1/2",
  });
  assert.equal(wrongSq.status, "failed_validation");

  const okLin = validateMathSolution({
    problemText: "Evaluate the integral of x on [0, 2]",
    claimedFinalAnswer: "2",
  });
  assert.equal(okLin.status, "verified");
});

// 4. D01, D02, D06, D07, D08, D09, Q06, Q08 structural & contract guardrails
test("D01-D09, Q06 & Q08 structural guardrails are present across diagram, lab, plot, notes, and classroom sources", () => {
  const root = process.cwd();
  const read = (...parts) => fs.readFileSync(path.join(root, ...parts), "utf8");

  const diagramRoute = read("src", "app", "api", "diagram", "route.ts");
  const labStage = read("src", "components", "visuals", "InteractiveLabStage.tsx");
  const plotSim = read("src", "components", "visuals", "FunctionPlotSim.tsx");
  const plotter = read("src", "components", "visuals", "FunctionPlotter.tsx");
  const notesDrawer = read("src", "components", "classroom", "NotesDrawer.tsx");
  const classroomPage = read(
    "src",
    "app",
    "classroom",
    "[sessionId]",
    "page.tsx"
  );

  // D01: Explicit parallel circuit nodes, branches, branch currents, Req & Ceq
  assert.ok(diagramRoute.includes("PARALLEL CIRCUIT"));
  assert.ok(diagramRoute.includes("branchCurrents"));
  assert.ok(diagramRoute.includes("Req ="));
  assert.ok(diagramRoute.includes("Ceq ="));
  assert.ok(labStage.includes("Parallel Resistors Circuit"));
  assert.ok(labStage.includes("parseCircuitSpec"));

  // D02 + D07: Strict focal equality tolerance & compressed axis indicator
  assert.ok(diagramRoute.includes("1e-6 * fAbs"));
  assert.ok(diagramRoute.includes("Compressed axis (not to scale)"));

  // D03: Real integrand & bounds parsing in InteractiveLabStage
  assert.ok(labStage.includes("parseIntegralSpec"));
  assert.ok(labStage.includes("integrateSignedAndGeometric"));

  // D04 + D09: Strict routing guards & separate blood_flow vs cardiac_rhythm
  assert.ok(labStage.includes("isSoundAcoustics"));
  assert.ok(labStage.includes("isGeometryMensuration"));
  assert.ok(labStage.includes("isSolutionPrep"));
  assert.ok(labStage.includes("blood_flow"));
  assert.ok(labStage.includes("cardiac_rhythm"));

  // D05: Both plot components separate signed integral from geometric area
  assert.ok(plotSim.includes("signedDiffersFromArea"));
  assert.ok(plotSim.includes("• ∫ ≈"));
  assert.ok(plotSim.includes("• Area ≈"));
  assert.ok(plotter.includes("computeSignedAndGeometricIntegral"));
  assert.ok(plotter.includes("∫ ≈"));
  assert.ok(plotter.includes("Area ≈"));

  // D06: Physics-derived projectile geometry
  assert.ok(diagramRoute.includes("timeOfFlight"));
  assert.ok(diagramRoute.includes("level ground"));

  // D08: Cycle schematic & explicit concept outline fallback
  assert.ok(diagramRoute.includes("DIRECTED CYCLE SCHEMATIC"));
  assert.ok(diagramRoute.includes("CONCEPT OUTLINE (TEXTBOOK DIAGRAM UNAVAILABLE)"));

  // Q06: Explicit class & subject extraction before defaulting
  assert.ok(classroomPage.includes("extractExplicitClassFromPrompt"));
  assert.ok(classroomPage.includes("extractExplicitSubjectFromPrompt"));

  // Q08: Print orphan heading prevention, font readiness, and truthful verification badge
  assert.ok(notesDrawer.includes("break-after: avoid"));
  assert.ok(notesDrawer.includes("keep-with-first"));
  assert.ok(notesDrawer.includes("getFinalAnswerPresentation"));
  assert.ok(notesDrawer.includes("document.fonts.ready"));
});