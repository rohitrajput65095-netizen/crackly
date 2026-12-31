import test from "node:test";
import assert from "node:assert/strict";
import {
  analyzeCircuit,
  buildCircuitSvg,
  buildLensRaySvg,
  buildProjectileSvg,
  buildStructuredConceptSvg,
  computeLensOptics,
  computeProjectileMotion,
  tryBuildExactDiagramSvg,
} from "../src/lib/diagramSvgBuilders.ts";

function assertAllLineCoordsInCanvas(svg, maxW, maxH) {
  const lineMatches = svg.matchAll(
    /<line\b[^>]*x1="([^"]+)"[^>]*y1="([^"]+)"[^>]*x2="([^"]+)"[^>]*y2="([^"]+)"/g
  );
  for (const m of lineMatches) {
    const [x1, y1, x2, y2] = [m[1], m[2], m[3], m[4]].map(Number);
    assert.ok(x1 >= 0 && x1 <= maxW, `x1=${x1} out of [0,${maxW}]`);
    assert.ok(x2 >= 0 && x2 <= maxW, `x2=${x2} out of [0,${maxW}]`);
    assert.ok(y1 >= 0 && y1 <= maxH, `y1=${y1} out of [0,${maxH}]`);
    assert.ok(y2 >= 0 && y2 <= maxH, `y2=${y2} out of [0,${maxH}]`);
  }
}

test("D01: 6 ohm and 3 ohm resistors in parallel across 12 V", () => {
  const prompt = "6 ohm and 3 ohm resistors in parallel across 12 V";
  const model = analyzeCircuit(prompt);

  assert.equal(model.kind, "resistor");
  assert.equal(model.topology, "parallel");
  assert.equal(model.branches.length, 2);
  assert.equal(model.equivalentSI, 2);
  assert.equal(model.totalCurrentA, 6);
  assert.equal(model.branches[0].currentA, 2);
  assert.equal(model.branches[1].currentA, 4);

  const svg = buildCircuitSvg(prompt, "Parallel resistors");
  assert.match(svg, /PARALLEL CIRCUIT/);
  assert.match(svg, /Node A/);
  assert.match(svg, /Node B/);
  assert.match(svg, /2 A/);
  assert.match(svg, /4 A/);
  assert.match(svg, /2 Ω/);
  assert.match(svg, /6 A/);
  assert.doesNotMatch(svg, /in series/i);

  const routed = tryBuildExactDiagramSvg({
    topic: prompt,
    diagramTitle: "Parallel resistors",
  });
  assert.equal(routed?.model, "crackly-exact-circuit-svg");
});

test("D01: parallel and series capacitors compute correct C_eq and units", () => {
  const parallelCap = analyzeCircuit(
    "2 µF and 3 µF capacitors in parallel across 10 V"
  );
  assert.equal(parallelCap.kind, "capacitor");
  assert.equal(parallelCap.topology, "parallel");
  assert.equal(parallelCap.equivalentDisplay, "5 µF");
  assert.ok(Math.abs((parallelCap.totalChargeC ?? 0) - 50e-6) < 1e-12);

  const seriesCap = analyzeCircuit(
    "3 µF and 6 µF capacitors in series across 12 V"
  );
  assert.equal(seriesCap.kind, "capacitor");
  assert.equal(seriesCap.topology, "series");
  assert.equal(seriesCap.equivalentDisplay, "2 µF");
  assert.ok(Math.abs((seriesCap.totalChargeC ?? 0) - 24e-6) < 1e-12);
});

test("D02: near-focus convex lens f=+10, u=-10.4 yields finite v=+260 and m=-25", () => {
  const prompt = "Convex lens focal length 10 cm object at distance of 10.4 cm";
  const opt = computeLensOptics(prompt);

  assert.equal(opt.atFocus, false);
  assert.ok(Math.abs(opt.v - 260) < 1e-6);
  assert.ok(Math.abs(opt.m - -25) < 1e-6);
  assert.equal(opt.nonScaleInset, true);

  const svg = buildLensRaySvg(prompt, "Convex Lens Near Focus");
  assert.match(svg, /\+260 cm/);
  assert.match(svg, /-25/);
  assert.match(svg, /DISTANT IMAGE INSET/);
  assert.doesNotMatch(svg, /IMAGE AT INFINITY/);
  assertAllLineCoordsInCanvas(svg, 640, 400);
});

test("D02/D07: lens matrix across focus, virtual, real, far object, and concave", () => {
  const atFocus = computeLensOptics(
    "Convex lens focal length 10 cm object at distance of 10 cm"
  );
  assert.equal(atFocus.atFocus, true);
  assert.equal(atFocus.v, Infinity);

  const insideNear = computeLensOptics(
    "Convex lens focal length 10 cm object at distance of 9.6 cm"
  );
  assert.equal(insideNear.atFocus, false);
  assert.ok(Math.abs(insideNear.v - -240) < 1e-6);
  assert.ok(Math.abs(insideNear.m - 25) < 1e-6);

  const between = computeLensOptics(
    "Convex lens focal length 10 cm object at distance of 15 cm"
  );
  assert.ok(Math.abs(between.v - 30) < 1e-6);
  assert.ok(Math.abs(between.m - -2) < 1e-6);

  const farSvg = buildLensRaySvg(
    "Convex lens focal length 10 cm object at distance of 100 cm",
    "Far Object"
  );
  assert.match(farSvg, /NOT TO SCALE/);
  assert.match(farSvg, /\+11\.1 cm/);
  assertAllLineCoordsInCanvas(farSvg, 640, 400);

  const concaveOpt = computeLensOptics(
    "Concave lens focal length 10 cm object at distance of 30 cm"
  );
  assert.ok(Math.abs(concaveOpt.v - -7.5) < 1e-6);
  assert.ok(Math.abs(concaveOpt.m - 0.25) < 1e-6);
  const concaveSvg = buildLensRaySvg(
    "Concave lens focal length 10 cm object at distance of 30 cm",
    "Concave Lens"
  );
  assertAllLineCoordsInCanvas(concaveSvg, 640, 400);
});

test("D06: projectile SVG derives geometry from speed and angle inside canvas", () => {
  const m60 = computeProjectileMotion("Launch speed 20 m/s at 60 degrees");
  assert.ok(Math.abs(m60.range - 35.3479) < 0.02);
  assert.ok(Math.abs(m60.maxHeight - 15.3061) < 0.02);

  const svg15 = buildProjectileSvg("Launch speed 20 m/s at 15 degrees", "Projectile");
  const svg45 = buildProjectileSvg("Launch speed 20 m/s at 45 degrees", "Projectile");
  const svg60 = buildProjectileSvg("Launch speed 20 m/s at 60 degrees", "Projectile");
  const svg60Fast = buildProjectileSvg("Launch speed 40 m/s at 60 degrees", "Projectile");

  assert.notEqual(svg15, svg45);
  assert.notEqual(svg45, svg60);
  assert.notEqual(svg60, svg60Fast);
  assert.match(svg60, /35\.35 m/);
  assert.match(svg60, /15\.31 m/);

  assertAllLineCoordsInCanvas(svg15, 640, 380);
  assertAllLineCoordsInCanvas(svg45, 640, 380);
  assertAllLineCoordsInCanvas(svg60, 640, 380);
});

test("D08: water cycle renders directed cycle template; non-cycle fallback is labeled outline", () => {
  const waterSvg = buildStructuredConceptSvg("Water cycle", [
    "Evaporation",
    "Condensation",
    "Precipitation",
  ]);
  assert.match(waterSvg, /CYCLE DIAGRAM/);
  assert.match(waterSvg, /marker-end="url\(#cycleArrow\)"/);
  assert.match(waterSvg, /Evaporation/);
  assert.match(waterSvg, /Condensation/);
  assert.match(waterSvg, /Precipitation/);

  const outlineSvg = buildStructuredConceptSvg("Photosynthesis Steps", [
    "Light absorption",
    "Water splitting",
    "Calvin cycle",
  ]);
  assert.match(outlineSvg, /CONCEPT OUTLINE \(NO VERIFIED DIAGRAM\)/);
  assert.match(outlineSvg, /Verified textbook diagram unavailable/);
});