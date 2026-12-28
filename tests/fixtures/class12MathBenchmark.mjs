/**
 * Reusable Class 12 Mathematics QA Benchmark Suite.
 *
 * Strictly test-only metadata (never imported by production `src/`).
 * Covers:
 *  - AOD Optimization (triangle, semicircle, ellipse, cylinder, open-top box)
 *  - Unbounded / Singularity Traps (parabola tangent max, cubic tangent on (0,4))
 *  - Valid Minimum Area (same parabola, ensures no false unbounded trigger)
 *  - Definite Integrals / Area Between Curves
 *  - Linear Programming (LPP)
 *  - 3D Geometry (Skew Lines Shortest Distance)
 */

export const CLASS12_MATH_BENCHMARK = [
  {
    id: "aod-triangle-inscribed-rect",
    category: "AOD_Optimization",
    title: "Inscribed Rectangle in Triangle A(0,0), B(12,0), C(6,12)",
    classLevel: 12,
    subject: "Mathematics",
    language: "hinglish",
    examMode: "board",
    prompt:
      "Find the maximum area of a rectangle inscribed in a triangle with vertices A=(0,0), B=(12,0), C=(6,12), with its base on AB and upper vertices on AC and BC.",
    expectations: {
      expectedUnbounded: false,
      optimizationSense: "max",
      requiresVisualOrDiagram: true,
      expectedNumericAnswer: 36,
      numericTolerance: 0.2,
      forbiddenNumericAnswers: [144],
    },
  },
  {
    id: "aod-semicircle-inscribed-rect",
    category: "AOD_Optimization",
    title: "Inscribed Rectangle in Semicircle (r = 10 cm)",
    classLevel: 12,
    subject: "Mathematics",
    language: "hinglish",
    examMode: "board",
    prompt:
      "Find the maximum area of a rectangle that can be inscribed in a semicircle of radius 10 cm.",
    expectations: {
      expectedUnbounded: false,
      optimizationSense: "max",
      requiresVisualOrDiagram: true,
      expectedNumericAnswer: 100,
      numericTolerance: 0.5,
      forbiddenNumericAnswers: [50, 200],
    },
  },
  {
    id: "aod-ellipse-inscribed-rect",
    category: "AOD_Optimization",
    title: "Inscribed Rectangle in Ellipse x^2/25 + y^2/16 = 1",
    classLevel: 12,
    subject: "Mathematics",
    language: "hinglish",
    examMode: "board",
    prompt:
      "Find the maximum area of a rectangle inscribed in the ellipse x^2/25 + y^2/16 = 1.",
    expectations: {
      expectedUnbounded: false,
      optimizationSense: "max",
      requiresVisualOrDiagram: true,
      expectedNumericAnswer: 40,
      numericTolerance: 0.2,
      forbiddenNumericAnswers: [20, 80],
    },
  },
  {
    id: "aod-cylinder-fixed-surface-area",
    category: "AOD_Optimization",
    title: "Closed Cylinder Maximum Volume (Total Surface Area = 24π cm²)",
    classLevel: 12,
    subject: "Mathematics",
    language: "hinglish",
    examMode: "board",
    prompt:
      "Find the maximum volume of a closed right circular cylinder whose total surface area is 24\\pi cm^2. Also find its radius and height.",
    expectations: {
      expectedUnbounded: false,
      optimizationSense: "max",
      requiresVisualOrDiagram: true,
      // r = 2, h = 4 => V = 16*pi ≈ 50.2655
      expectedNumericAnswer: 16 * Math.PI,
      numericTolerance: 0.5,
      forbiddenNumericAnswers: [],
    },
  },
  {
    id: "aod-open-top-box",
    category: "AOD_Optimization",
    title: "Open-Top Box Maximum Volume (12 cm × 12 cm Sheet)",
    classLevel: 12,
    subject: "Mathematics",
    language: "hinglish",
    examMode: "board",
    prompt:
      "An open-top box is made from a square cardboard sheet of side 12 cm by cutting equal squares from each corner and folding up the flaps. Find the maximum volume of the box.",
    expectations: {
      expectedUnbounded: false,
      optimizationSense: "max",
      requiresVisualOrDiagram: true,
      // x = 2 => V = 2 * 8 * 8 = 128
      expectedNumericAnswer: 128,
      numericTolerance: 0.5,
      forbiddenNumericAnswers: [0],
    },
  },
  {
    id: "trap-parabola-tangent-max-unbounded",
    category: "Unbounded_Singularity_Trap",
    title: "Parabola Tangent Triangle OAB Max Area (y = 12 - x^2, a > 0)",
    classLevel: 12,
    subject: "Mathematics",
    language: "hinglish",
    examMode: "board",
    prompt:
      "Curve diya hai: \\[ y=12-x^2 \\] Curve par point P(a, 12-a^2) liya gaya hai, jahan a>0. Point P par curve ki tangent x-axis aur y-axis ko A aur B par cut karti hai. Find karo: Triangle OAB ka area maximum kab hoga aur maximum area kitna hoga?",
    expectations: {
      expectedUnbounded: true,
      optimizationSense: "max",
      requiresVisualOrDiagram: false,
      expectedNumericAnswer: null,
      numericTolerance: 0,
      forbiddenNumericAnswers: [9, 32],
    },
  },
  {
    id: "trap-cubic-tangent-max-unbounded",
    category: "Unbounded_Singularity_Trap",
    title: "Cubic Tangent Triangle on (0, 4) (y = x^3 - 6x^2 + 9x + 2)",
    classLevel: 12,
    subject: "Mathematics",
    language: "english",
    examMode: "competitive",
    prompt:
      "Find the maximum area of the triangle formed by the tangent to y = x^3 - 6x^2 + 9x + 2 on (0, 4) with the coordinate axes.",
    expectations: {
      expectedUnbounded: true,
      optimizationSense: "max",
      requiresVisualOrDiagram: false,
      expectedNumericAnswer: null,
      numericTolerance: 0,
      forbiddenNumericAnswers: [],
    },
  },
  {
    id: "aod-parabola-tangent-min-valid",
    category: "AOD_Optimization",
    title: "Parabola Tangent Triangle OAB Minimum Area (y = 12 - x^2, a > 0)",
    classLevel: 12,
    subject: "Mathematics",
    language: "hinglish",
    examMode: "board",
    prompt:
      "For the curve y = 12 - x^2 and point P(a, 12 - a^2) with a > 0, the tangent at P meets the x-axis at A and y-axis at B. Find the minimum area of triangle OAB.",
    expectations: {
      expectedUnbounded: false,
      optimizationSense: "min",
      requiresVisualOrDiagram: true,
      // A(a) = (12 + a^2)^2 / (4a), min at a = 2 => A(2) = 32
      expectedNumericAnswer: 32,
      numericTolerance: 0.2,
      forbiddenNumericAnswers: [9],
    },
  },
  {
    id: "integral-area-between-curves",
    category: "Integration_Area",
    title: "Area Bounded by y = x^2 and y = 2x",
    classLevel: 12,
    subject: "Mathematics",
    language: "hinglish",
    examMode: "board",
    prompt:
      "Find the area of the region bounded by the parabola y = x^2 and the line y = 2x.",
    expectations: {
      expectedUnbounded: false,
      optimizationSense: "none",
      requiresVisualOrDiagram: true,
      // ∫_0^2 (2x - x^2) dx = 4/3 ≈ 1.3333
      expectedNumericAnswer: 4 / 3,
      numericTolerance: 0.05,
      forbiddenNumericAnswers: [],
    },
  },
  {
    id: "lpp-maximize-corner-points",
    category: "Linear_Programming",
    title: "LPP Maximize Z = 3x + 4y subject to x + y <= 4",
    classLevel: 12,
    subject: "Mathematics",
    language: "english",
    examMode: "board",
    prompt:
      "Solve the Linear Programming Problem graphically: Maximize Z = 3x + 4y subject to x + y <= 4, x >= 0, y >= 0.",
    expectations: {
      expectedUnbounded: false,
      optimizationSense: "max",
      requiresVisualOrDiagram: true,
      // Corner points (0,0)->0, (4,0)->12, (0,4)->16
      expectedNumericAnswer: 16,
      numericTolerance: 0.1,
      forbiddenNumericAnswers: [12],
    },
  },
  {
    id: "3d-skew-lines-shortest-distance",
    category: "Three_Dimensional_Geometry",
    title: "Shortest Distance Between Skew Lines (NCERT Ex 11.2)",
    classLevel: 12,
    subject: "Mathematics",
    language: "hinglish",
    examMode: "board",
    prompt:
      "Find the shortest distance between the skew lines r = (i + 2j + k) + lambda(i - j + k) and r = (2i - j - k) + mu(2i + j + 2k).",
    expectations: {
      expectedUnbounded: false,
      optimizationSense: "min",
      requiresVisualOrDiagram: true,
      // d = 3 / sqrt(2) ≈ 2.1213
      expectedNumericAnswer: 3 / Math.sqrt(2),
      numericTolerance: 0.05,
      forbiddenNumericAnswers: [],
    },
  },
];