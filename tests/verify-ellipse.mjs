import assert from "node:assert/strict";
import fs from "node:fs";
import module from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

module.registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) {
      const base = path.resolve("src", specifier.slice(2));
      const file = fs.existsSync(base + ".ts") ? base + ".ts" : base + ".tsx";
      return { shortCircuit: true, url: pathToFileURL(file).href };
    }
    return nextResolve(specifier, context);
  },
});

const { validateMathSolution } = await import("../src/lib/mathEval.ts");

const problem =
  "Find the maximum area of a rectangle inscribed in the ellipse x^2/25 + y^2/16 = 1.";

// 1. Canonical expected derivation MUST PASS
const goodReport = validateMathSolution({
  problemText: problem,
  claimedFinalAnswer: "40 sq units",
  stepMathLatex: [
    "Area = (10 \\cos \\theta)(8 \\sin \\theta)",
    "Area = 80 \\sin \\theta \\cos \\theta",
    "Area = 40 \\sin(2\\theta)",
    "\\frac{dA}{d\\theta} = 80 \\cos(2\\theta)",
    "\\frac{d^2A}{d\\theta^2} = -160 \\sin(2\\theta)",
  ],
  stepNarrations: [
    "Area equals (10 cos θ)(8 sin θ) which simplifies to 80 sin θ cos θ.",
    "Using sin(2θ) = 2 sin θ cos θ, we get Area = 40 sin(2θ).",
    "First derivative is 80 cos(2θ) and second derivative is -160 sin(2θ), giving max area 40 at θ = π/4.",
  ],
});
assert.equal(goodReport.status, "verified", "Canonical derivation must pass: " + goodReport.summary);
console.log("[PASS 1] Canonical ellipse derivation verified:", goodReport.summary);

// 2. Forbidden transformation 40 sin θ cos θ = 20 sin(2θ) MUST FAIL
const badDrift = validateMathSolution({
  problemText: problem,
  claimedFinalAnswer: "20 sq units",
  stepMathLatex: [
    "Area = (10 \\cos \\theta)(8 \\sin \\theta)",
    "Area = 40 \\sin \\theta \\cos \\theta",
    "Area = 20 \\sin(2\\theta)",
  ],
});
assert.equal(badDrift.status, "failed_validation", "Forbidden 40 sin θ cos θ = 20 sin(2θ) must be blocked!");
console.log("[PASS 2] Blocked forbidden halving drift:", badDrift.summary);

// 3. Wrong derivative sign/coeff MUST FAIL
const badDeriv = validateMathSolution({
  problemText: problem,
  claimedFinalAnswer: "40 sq units",
  stepMathLatex: [
    "Area = 40 \\sin(2\\theta)",
    "\\frac{dA}{d\\theta} = 40 \\cos(2\\theta)",
    "\\frac{d^2A}{d\\theta^2} = 160 \\sin(2\\theta)",
  ],
});
assert.equal(badDeriv.status, "failed_validation", "Wrong 1st/2nd derivative must be blocked!");
console.log("[PASS 3] Blocked wrong derivatives:", badDeriv.summary);

// 4. Narration/subtitle mismatch against canonical board MUST FAIL
const badNarration = validateMathSolution({
  problemText: problem,
  claimedFinalAnswer: "40 sq units",
  stepMathLatex: [
    "Area = (10 \\cos \\theta)(8 \\sin \\theta)",
    "Area = 80 \\sin \\theta \\cos \\theta",
    "Area = 40 \\sin(2\\theta)",
  ],
  stepNarrations: [
    "So our area simplifies to 20 sin(2θ) and first derivative is 40 cos(2θ).",
  ],
});
assert.equal(badNarration.status, "failed_validation", "Narration coefficient drift must be blocked!");
console.log("[PASS 4] Blocked narration/subtitle drift:", badNarration.summary);

console.log("\nALL 4 ELLIPSE OPTIMIZATION CHECKS PASSED!");