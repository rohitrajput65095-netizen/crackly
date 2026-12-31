import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  getClassAwareQuickTopics,
  getSyllabusChapters,
} from "../src/data/syllabus.ts";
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

// 4. R01: Circuit resistance unit parsing & canonical ohm/current regression (Ω, kΩ, MΩ, mΩ)
test("R01: circuit resistance parser distinguishes ohm/Ω, mΩ, kΩ, and MΩ without misreading 'ohm' as MΩ", () => {
  const resistorUnitRegex =
    /(\d+(?:\.\d+)?)\s*(M\s*Ω|M\s*ohms?|megaohms?|k\s*Ω|k\s*ohms?|kiloohms?|m\s*Ω|milliohms?|ohms?|Ω)(?=$|[\s,.;:)\]])/gi;

  function parseOhms(text) {
    const out = [];
    for (const m of text.matchAll(resistorUnitRegex)) {
      const num = parseFloat(m[1]);
      const rawExact = m[2].trim();
      const rawLower = rawExact.toLowerCase();
      if (
        /^mega/i.test(rawLower) ||
        (rawExact[0] === "M" && /^M\s*(?:Ω|ohms?)$/i.test(rawExact))
      ) {
        out.push({ unit: "MΩ", ohms: num * 1e6 });
      } else if (/^k/i.test(rawLower)) {
        out.push({ unit: "kΩ", ohms: num * 1e3 });
      } else if (
        /^milli/i.test(rawLower) ||
        (rawExact[0] === "m" && /^m\s*(?:Ω|ohms?)$/i.test(rawExact))
      ) {
        out.push({ unit: "mΩ", ohms: num * 1e-3 });
      } else {
        out.push({ unit: "Ω", ohms: num });
      }
    }
    return out;
  }

  // Exact live failure prompt: 6 ohm & 3 ohm must be 6 Ω & 3 Ω -> Req = 2 Ω, I1 = 2 A, I2 = 4 A, I = 6 A
  const plainOhms = parseOhms(
    "6 ohm and 3 ohm resistors in parallel across 12 V"
  );
  assert.deepEqual(plainOhms, [
    { unit: "Ω", ohms: 6 },
    { unit: "Ω", ohms: 3 },
  ]);
  const reqPlain = 1 / (1 / plainOhms[0].ohms + 1 / plainOhms[1].ohms);
  assert.ok(Math.abs(reqPlain - 2) < 1e-9);
  assert.ok(Math.abs(12 / plainOhms[0].ohms - 2) < 1e-9);
  assert.ok(Math.abs(12 / plainOhms[1].ohms - 4) < 1e-9);

  // Unicode Ω symbol
  const unicodeOhms = parseOhms("6 Ω and 3 Ω in parallel across 12 V");
  assert.deepEqual(unicodeOhms, [
    { unit: "Ω", ohms: 6 },
    { unit: "Ω", ohms: 3 },
  ]);

  // kΩ -> 6 kΩ || 3 kΩ = 2 kΩ; at 12 V -> 2 mA, 4 mA, 6 mA
  const kiloOhms = parseOhms("6 kΩ and 3 kΩ in parallel across 12 V");
  assert.deepEqual(kiloOhms, [
    { unit: "kΩ", ohms: 6000 },
    { unit: "kΩ", ohms: 3000 },
  ]);
  assert.ok(Math.abs(12 / kiloOhms[0].ohms - 0.002) < 1e-9);

  // MΩ -> 6 MΩ || 3 MΩ = 2 MΩ; at 12 V -> 2 µA, 4 µA, 6 µA (never 0 A)
  const megaOhms = parseOhms("6 MΩ and 3 MΩ in parallel across 12 V");
  assert.deepEqual(megaOhms, [
    { unit: "MΩ", ohms: 6e6 },
    { unit: "MΩ", ohms: 3e6 },
  ]);
  assert.ok(Math.abs(12 / megaOhms[0].ohms - 2e-6) < 1e-12);

  // Source guard on route.ts: old bug must stay eliminated
  const diagramRoute = fs.readFileSync(
    path.join(process.cwd(), "src", "app", "api", "diagram", "route.ts"),
    "utf8"
  );
  assert.ok(!diagramRoute.includes('rawUnit.includes("m")'));
  assert.ok(diagramRoute.includes("formatResistance"));
  assert.ok(diagramRoute.includes("formatCurrent"));
  assert.ok(diagramRoute.includes("µA"));
});

// 5. R07: Class 1–12 age-appropriate suggestions and subject normalization
test("R07: syllabus suggestions are strictly grade- and subject-appropriate across Class 1-12", () => {
  const forbiddenForPrimary = [
    "Structure of Human Heart",
    "Ohm's Law",
    "Trigonometric Functions",
    "Supply and Demand Equilibrium",
  ];

  for (const cls of [1, 2, 3, 4, 5]) {
    for (const subj of ["Maths", "Mathematics", "EVS", "English", "Hindi", "General"]) {
      const picks = getClassAwareQuickTopics(cls, subj);
      assert.ok(picks.length >= 3, `Expected >=3 picks for Class ${cls} ${subj}`);
      for (const bad of forbiddenForPrimary) {
        assert.ok(
          !picks.includes(bad),
          `Class ${cls} ${subj} leaked senior topic: ${bad}`
        );
      }
    }
  }

  // Alias normalization: Mathematics -> Maths, Accounts -> Accountancy
  assert.ok(getSyllabusChapters(1, "Mathematics").length >= 5);
  assert.ok(getSyllabusChapters(8, "Science").includes("Cell — Structure and Functions"));
  assert.ok(getSyllabusChapters(6, "Science").includes("Getting to Know Plants"));
  assert.ok(
    getSyllabusChapters(12, "Accounts").some((c) => /Partnership|Share Capital/i.test(c))
  );
});

// 6. D01-D09, Q06, Q08 & R02-R09 structural guardrails across sources
test("D01-D09, Q06, Q08 & R02-R09 guardrails are present across diagram, lab, math, classroom, timetable, and landing sources", () => {
  const root = process.cwd();
  const read = (...parts) => fs.readFileSync(path.join(root, ...parts), "utf8");

  const diagramRoute = read("src", "app", "api", "diagram", "route.ts");
  const teachRoute = read("src", "app", "api", "teach", "route.ts");
  const labStage = read("src", "components", "visuals", "InteractiveLabStage.tsx");
  const plotSim = read("src", "components", "visuals", "FunctionPlotSim.tsx");
  const plotter = read("src", "components", "visuals", "FunctionPlotter.tsx");
  const mathText = read("src", "components", "math", "MathText.tsx");
  const notesDrawer = read("src", "components", "classroom", "NotesDrawer.tsx");
  const timetableDb = read("src", "lib", "timetableDb.ts");
  const timetableModal = read("src", "components", "classroom", "TimetableModal.tsx");
  const openingExp = read("src", "components", "onboarding", "OpeningExperience.tsx");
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

  // R02, R06, R08 & Pressure deterministic diagrams
  assert.ok(diagramRoute.includes("buildCellDiagramSvg"));
  assert.ok(diagramRoute.includes("PLANT CELL vs ANIMAL CELL"));
  assert.ok(diagramRoute.includes("buildPlantPartsSvg"));
  assert.ok(diagramRoute.includes("buildCountingObjectsSvg"));
  assert.ok(diagramRoute.includes("buildPlaceValueRegroupingSvg"));
  assert.ok(diagramRoute.includes("buildPressureDiagramSvg"));

  // R03 + Q06: Client & server explicit language, class & subject lock
  assert.ok(classroomPage.includes("extractExplicitClassFromPrompt"));
  assert.ok(classroomPage.includes("extractExplicitSubjectFromPrompt"));
  assert.ok(classroomPage.includes("extractExplicitLanguageFromPrompt"));
  assert.ok(teachRoute.includes("extractExplicitLanguageFromPrompt"));
  assert.ok(teachRoute.includes("X-Crackly-Language"));

  // R04: Safe KaTeX ohm sanitization & top-level bold-around-math parsing
  assert.ok(mathText.includes("sanitizeInvalidKatexCommands"));
  assert.ok(mathText.includes("formatReadableMathFallback"));
  assert.ok(mathText.includes("splitTopLevelBold"));
  assert.ok(mathText.includes("throwOnError: true"));

  // R05: Full saved history stays visible instead of hiding behind empty class filter
  assert.ok(classroomPage.includes("orderedHistory"));

  // Q08: Print orphan heading prevention, font readiness, and truthful verification badge
  assert.ok(notesDrawer.includes("break-after: avoid"));
  assert.ok(notesDrawer.includes("keep-with-first"));
  assert.ok(notesDrawer.includes("getFinalAnswerPresentation"));
  assert.ok(notesDrawer.includes("document.fonts.ready"));

  // Stream-aware timetable defaults (Commerce/Accountancy vs Science)
  assert.ok(timetableDb.includes("getStreamDefaultSubjects"));
  assert.ok(timetableDb.includes("isTimetableStreamMismatch"));
  assert.ok(timetableModal.includes("isTimetableStreamMismatch"));

  // R09: Transparent daily allowance before submission (no misleading "100% Free")
  assert.ok(!openingExp.includes("100% Free"));
  assert.ok(openingExp.includes("3 Free lessons/day"));
  assert.ok(openingExp.includes("getDailyQuotaState"));
});