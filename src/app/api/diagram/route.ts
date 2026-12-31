import { NextResponse } from "next/server";
import { fetchFreeTextbookDiagram } from "@/lib/freeDiagram";
import { DiagramRequestSchema } from "@/types/lesson";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const EXTERNAL_DIAGRAM_TIMEOUT_MS = 8_000;

function escXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function svgToDataUrl(svg: string): string {
  const b64 = Buffer.from(svg.trim(), "utf-8").toString("base64");
  return `data:image/svg+xml;base64,${b64}`;
}

function fmtNum(n: number, maxDecimals = 2): string {
  if (!Number.isFinite(n)) return "∞";
  const rounded = Number(n.toFixed(maxDecimals));
  return Object.is(rounded, -0) ? "0" : String(rounded);
}

function withDiagramTimeout<T>(
  promise: Promise<T>,
  ms: number
): Promise<T | null> {
  return new Promise((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(null);
      }
    }, ms);

    promise
      .then((val) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(val);
        }
      })
      .catch(() => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(null);
        }
      });
  });
}

/**
 * D02 + D07: Exact Cartesian Lens Ray Diagram (1/f = 1/v - 1/u, u < 0).
 * - Strict focal equality tolerance (1e-6 * f) so u = -10.4, f = +10 gives v = +260, m = -25.
 * - Safe viewport clamping with explicit compressed-scale indicator for extreme u or v.
 * - Ray geometry always stays inside canvas and intersects at the drawn image tip.
 */
function buildLensRaySvg(text: string, title: string): string {
  const isConcave = /\bconcave\s+lens\b/i.test(text);

  const fMatch =
    text.match(/focal\s+length\s*(?:of|=|is)?\s*[+-]?(\d+(?:\.\d+)?)/i) ??
    text.match(/\bf\s*=\s*[+-]?(\d+(?:\.\d+)?)/i);
  const uMatch =
    text.match(
      /(?:at\s+a\s+distance\s+of|object\s+distance|distance\s+of|placed\s+at)\s*[+-]?(\d+(?:\.\d+)?)/i
    ) ?? text.match(/\bu\s*=\s*-?(\d+(?:\.\d+)?)/i);
  const hMatch =
    text.match(/height\s*(?:of|=|is)?\s*(\d+(?:\.\d+)?)/i) ??
    text.match(/\bh\s*=\s*(\d+(?:\.\d+)?)/i);

  const fAbs = fMatch ? Math.max(0.5, parseFloat(fMatch[1])) : 15;
  const f = isConcave ? -fAbs : fAbs;
  let uAbs = uMatch ? Math.max(0.5, parseFloat(uMatch[1])) : fAbs * 2;
  if (!uMatch) {
    if (/beyond\s+2f/i.test(text)) uAbs = fAbs * 2.5;
    else if (/between\s+f.*2f/i.test(text)) uAbs = fAbs * 1.5;
    else if (/between\s+f.*o|inside\s+f/i.test(text)) uAbs = fAbs * 0.65;
    else if (/\bat\s+f\b|at\s+focus/i.test(text)) uAbs = fAbs;
  }
  const h = hMatch ? Math.max(0.1, parseFloat(hMatch[1])) : 5;

  const u = -uAbs;
  // D02: Reserve infinity strictly for exact focus within floating-point tolerance
  const atExactFocus = !isConcave && Math.abs(uAbs - fAbs) <= 1e-6 * fAbs;
  const v = atExactFocus ? Infinity : (f * u) / (u + f);
  const m = atExactFocus ? Infinity : v / u;
  const hPrime = atExactFocus ? Infinity : m * h;

  const ox = 320;
  const axisY = 198;
  const uRatio = uAbs / fAbs;
  const vRatio = Number.isFinite(v) ? Math.abs(v) / fAbs : 3.2;

  // D07: Choose focal pixel scale that fits normal cases accurately and compresses extreme cases cleanly
  const MAX_RATIO_LINEAR = 3.25;
  const uCompressed = uRatio > MAX_RATIO_LINEAR;
  const vCompressed = !atExactFocus && vRatio > MAX_RATIO_LINEAR;
  const isCompressed = uCompressed || vCompressed;

  const fitRatio = Math.max(
    2.1,
    Math.min(MAX_RATIO_LINEAR, uRatio),
    atExactFocus ? 2.4 : Math.min(MAX_RATIO_LINEAR, vRatio)
  );
  const fPx = Math.max(54, Math.min(76, 224 / fitRatio));

  const f1X = ox - fPx;
  const f2X = ox + fPx;
  const twoF1X = ox - 2 * fPx;
  const twoF2X = ox + 2 * fPx;

  const objX = uCompressed
    ? 68
    : Math.max(68, Math.min(ox - 24, ox - uRatio * fPx));
  const objH = isConcave ? 66 : 62;
  const objTipY = axisY - objH;
  const isVirtual = !atExactFocus && v < 0;

  // Compute visually consistent image coordinates & rays inside canvas [48..342]
  let imgX = 566;
  let imgTipY = axisY;
  let ray1EndX = 576;
  let ray1EndY = objTipY;
  let ray2EndX = 576;
  let ray2EndY = axisY;
  let virtualRay1BackX = f1X;
  let virtualRay1BackY = axisY;

  if (atExactFocus) {
    // Outgoing rays are strictly parallel with slope = (axisY - objTipY) / fPx
    const parallelSlope = objH / fPx;
    const maxDxRay1 = Math.min(256, (336 - objTipY) / parallelSlope);
    ray1EndX = ox + maxDxRay1;
    ray1EndY = objTipY + parallelSlope * maxDxRay1;

    const maxDxRay2 = Math.min(256, (336 - axisY) / parallelSlope);
    ray2EndX = ox + maxDxRay2;
    ray2EndY = axisY + parallelSlope * maxDxRay2;
  } else if (isConcave) {
    // Concave lens: Ray 1 diverges as if from F1; Ray 2 passes straight through O
    const m1 = -objH / fPx; // negative in SVG y (goes upward as x increases)
    const m2 = objH / (ox - objX); // positive in SVG y (goes downward as x increases)

    // True visual intersection of virtual ray from F1 and central ray through O
    const interX = (axisY - objTipY + m1 * ox - m2 * ox) / (m1 - m2);
    const interY = axisY + m2 * (interX - ox);
    imgX = Math.max(76, Math.min(ox - 18, interX));
    imgTipY = Math.max(66, Math.min(axisY - 14, interY));

    // Clamp diverging Ray 1 inside top border y >= 54
    const maxDxUp = Math.min(244, (objTipY - 54) / Math.abs(m1));
    ray1EndX = ox + maxDxUp;
    ray1EndY = objTipY + m1 * maxDxUp;
    virtualRay1BackX = f1X;
    virtualRay1BackY = axisY;

    // Clamp central Ray 2 inside bottom border y <= 336
    const maxDxDown = Math.min(244, (336 - axisY) / Math.max(0.05, m2));
    ray2EndX = ox + maxDxDown;
    ray2EndY = axisY + m2 * maxDxDown;
  } else if (isVirtual) {
    // Convex lens with object inside F1 -> virtual, erect, magnified image on left
    const rawImgX = ox + (v / fAbs) * fPx;
    imgX = Math.max(72, Math.min(objX - 24, rawImgX));
    const rawImgH = Math.abs(m) * objH;
    const clampedImgH = Math.min(126, Math.max(objH + 14, rawImgH));
    imgTipY = axisY - clampedImgH;

    // Outgoing rays diverge on the right as if coming from (imgX, imgTipY)
    const slope1 = (objTipY - imgTipY) / Math.max(12, ox - imgX);
    const slope2 = (axisY - imgTipY) / Math.max(12, ox - imgX);

    const maxDx1 = Math.min(230, (332 - objTipY) / Math.max(0.05, slope1));
    ray1EndX = ox + maxDx1;
    ray1EndY = objTipY + slope1 * maxDx1;

    const maxDx2 = Math.min(230, (332 - axisY) / Math.max(0.05, slope2));
    ray2EndX = ox + maxDx2;
    ray2EndY = axisY + slope2 * maxDx2;
  } else {
    // Convex lens forming real, inverted image on the right (including near-focus v = +260!)
    const rawImgX = ox + (v / fAbs) * fPx;
    imgX = vCompressed ? 556 : Math.max(f2X + 14, Math.min(556, rawImgX));
    const rawImgH = Math.abs(m) * objH;
    const clampedImgH = Math.min(116, Math.max(20, rawImgH));
    imgTipY = axisY + clampedImgH;

    // Make both drawn rays cleanly meet at (imgX, imgTipY)
    const slope1 = (imgTipY - objTipY) / Math.max(20, imgX - ox);
    const slope2 = (imgTipY - axisY) / Math.max(20, imgX - ox);

    const extX = Math.min(588, imgX + 22);
    ray1EndX = extX;
    ray1EndY = Math.min(342, objTipY + slope1 * (extX - ox));
    ray2EndX = extX;
    ray2EndY = Math.min(342, axisY + slope2 * (extX - ox));
  }

  const natureText = atExactFocus
    ? "IMAGE AT INFINITY (Parallel Rays)"
    : isVirtual
      ? `VIRTUAL, ERECT (m = +${fmtNum(Math.abs(m), 2)})`
      : Math.abs(Math.abs(m) - 1) < 0.02
        ? `REAL, INVERTED, SAME SIZE (m = -1)`
        : Math.abs(m) < 1
          ? `REAL, INVERTED, DIMINISHED (m = ${fmtNum(m, 2)})`
          : `REAL, INVERTED, ENLARGED (m = ${fmtNum(m, 2)})`;

  const vLabel = atExactFocus
    ? "v = ∞"
    : `v = ${v > 0 ? "+" : ""}${fmtNum(v, 1)} cm`;
  const hPrimeLabel = atExactFocus
    ? ""
    : `h' = ${hPrime > 0 ? "+" : ""}${fmtNum(hPrime, 1)} cm`;

  const lensPath = isConcave
    ? `M ${ox - 16} 58 Q ${ox - 2} ${axisY} ${ox - 16} 332 L ${ox + 16} 332 Q ${ox + 2} ${axisY} ${ox + 16} 58 Z`
    : `M ${ox} 56 Q ${ox + 26} ${axisY} ${ox} 334 Q ${ox - 26} ${axisY} ${ox} 56 Z`;

  // Place image label cleanly without overlapping object label or canvas edges
  const imgLabelX = Math.min(562, Math.max(88, imgX));
  const imgLabelY = isVirtual
    ? Math.max(64, imgTipY - 20)
    : Math.min(338, imgTipY + 18);

  return `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 395" width="1280" height="790">
  <defs>
    <pattern id="grid" width="24" height="24" patternUnits="userSpaceOnUse">
      <path d="M 24 0 L 0 0 0 24" fill="none" stroke="#E2E8F0" stroke-width="0.9"/>
    </pattern>
    <linearGradient id="lensFill" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#DBEAFE" stop-opacity="0.9"/>
      <stop offset="50%" stop-color="#EFF6FF" stop-opacity="0.7"/>
      <stop offset="100%" stop-color="#BFDBFE" stop-opacity="0.95"/>
    </linearGradient>
    <marker id="arrowBlue" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="#2563EB"/>
    </marker>
    <marker id="arrowOrange" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="#EA580C"/>
    </marker>
  </defs>

  <rect width="640" height="395" rx="16" fill="#FFFFFF"/>
  <rect x="16" y="42" width="608" height="337" rx="12" fill="url(#grid)" stroke="#CBD5E1" stroke-width="1.2"/>

  <text x="20" y="28" font-family="system-ui, -apple-system, sans-serif" font-size="13.5" font-weight="800" fill="#0F172A">
    ${escXml(title.slice(0, 42).toUpperCase())} (u = -${fmtNum(uAbs, 1)} cm, f = ${f > 0 ? "+" : ""}${fmtNum(f, 1)} cm)
  </text>

  <!-- Principal axis & optical vertical -->
  <line x1="28" y1="${axisY}" x2="612" y2="${axisY}" stroke="#475569" stroke-width="1.8"/>
  <line x1="${ox}" y1="48" x2="${ox}" y2="344" stroke="#64748B" stroke-width="1.2" stroke-dasharray="5 5"/>

  ${
    uCompressed
      ? `<g stroke="#64748B" stroke-width="1.8">
          <rect x="108" y="${axisY - 6}" width="12" height="12" fill="#FFFFFF" stroke="none"/>
          <line x1="110" y1="${axisY + 6}" x2="114" y2="${axisY - 6}"/>
          <line x1="116" y1="${axisY + 6}" x2="120" y2="${axisY - 6}"/>
        </g>`
      : ""
  }
  ${
    vCompressed && !isVirtual
      ? `<g stroke="#64748B" stroke-width="1.8">
          <rect x="494" y="${axisY - 6}" width="12" height="12" fill="#FFFFFF" stroke="none"/>
          <line x1="496" y1="${axisY + 6}" x2="500" y2="${axisY - 6}"/>
          <line x1="502" y1="${axisY + 6}" x2="506" y2="${axisY - 6}"/>
        </g>`
      : ""
  }

  <path d="${lensPath}" fill="url(#lensFill)" stroke="#1D4ED8" stroke-width="2.2"/>
  <text x="${ox}" y="53" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12.5" font-weight="800" fill="#0F172A">
    ${isConcave ? "Concave Lens" : "Convex Lens"}
  </text>

  ${[
    { x: twoF1X, label: "2F₁", sub: `(-${fmtNum(2 * fAbs, 1)})` },
    { x: f1X, label: "F₁", sub: `(-${fmtNum(fAbs, 1)})` },
    { x: ox, label: "O", sub: "(0)" },
    { x: f2X, label: "F₂", sub: `(+${fmtNum(fAbs, 1)})` },
    { x: twoF2X, label: "2F₂", sub: `(+${fmtNum(2 * fAbs, 1)})` },
  ]
    .map(
      (pt) => `
    <circle cx="${pt.x}" cy="${axisY}" r="3.8" fill="#0F172A"/>
    <text x="${pt.x}" y="${axisY + 18}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12" font-weight="800" fill="#0F172A">${pt.label}</text>
    <text x="${pt.x}" y="${axisY + 31}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="10" font-weight="600" fill="#475569">${pt.sub}</text>
  `
    )
    .join("")}

  <!-- Incident & refracted rays -->
  <line x1="${objX}" y1="${objTipY}" x2="${ox}" y2="${objTipY}" stroke="#2563EB" stroke-width="2.6" marker-end="url(#arrowBlue)"/>
  <line x1="${ox}" y1="${objTipY}" x2="${ray1EndX.toFixed(1)}" y2="${ray1EndY.toFixed(1)}" stroke="#2563EB" stroke-width="2.6" marker-end="url(#arrowBlue)"/>
  <line x1="${objX}" y1="${objTipY}" x2="${ray2EndX.toFixed(1)}" y2="${ray2EndY.toFixed(1)}" stroke="#EA580C" stroke-width="2.3" marker-end="url(#arrowOrange)"/>

  ${
    isConcave
      ? `<line x1="${ox}" y1="${objTipY}" x2="${virtualRay1BackX.toFixed(1)}" y2="${virtualRay1BackY.toFixed(1)}" stroke="#2563EB" stroke-width="1.9" stroke-dasharray="6 4"/>`
      : isVirtual
        ? `
          <line x1="${ox}" y1="${objTipY}" x2="${imgX.toFixed(1)}" y2="${imgTipY.toFixed(1)}" stroke="#2563EB" stroke-width="1.9" stroke-dasharray="6 4"/>
          <line x1="${objX}" y1="${objTipY}" x2="${imgX.toFixed(1)}" y2="${imgTipY.toFixed(1)}" stroke="#EA580C" stroke-width="1.9" stroke-dasharray="6 4"/>
        `
        : ""
  }

  <!-- Object AB -->
  <line x1="${objX}" y1="${axisY}" x2="${objX}" y2="${objTipY + 8}" stroke="#1D4ED8" stroke-width="5.5" stroke-linecap="round"/>
  <polygon points="${objX},${objTipY - 2} ${objX - 8},${objTipY + 13} ${objX + 8},${objTipY + 13}" fill="#1D4ED8"/>
  <text x="${Math.max(70, objX)}" y="${objTipY - 20}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12.5" font-weight="800" fill="#1E3A8A">Object AB</text>
  <text x="${Math.max(70, objX)}" y="${objTipY - 6}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="10.5" font-weight="700" fill="#334155">(h = ${fmtNum(h, 1)} cm)</text>

  <!-- Image A'B' -->
  ${
    !atExactFocus
      ? `
  <line x1="${imgX.toFixed(1)}" y1="${axisY}" x2="${imgX.toFixed(1)}" y2="${(imgTipY + (isVirtual ? 8 : -8)).toFixed(1)}" stroke="${isVirtual ? "#7C3AED" : "#DC2626"}" stroke-width="5.5" stroke-dasharray="${isVirtual ? "6 4" : "none"}" stroke-linecap="round"/>
  ${
    isVirtual
      ? `<polygon points="${imgX.toFixed(1)},${(imgTipY - 2).toFixed(1)} ${(imgX - 8).toFixed(1)},${(imgTipY + 13).toFixed(1)} ${(imgX + 8).toFixed(1)},${(imgTipY + 13).toFixed(1)}" fill="#7C3AED"/>`
      : `<polygon points="${imgX.toFixed(1)},${(imgTipY + 2).toFixed(1)} ${(imgX - 8).toFixed(1)},${(imgTipY - 13).toFixed(1)} ${(imgX + 8).toFixed(1)},${(imgTipY - 13).toFixed(1)}" fill="#DC2626"/>`
  }
  <text x="${imgLabelX.toFixed(1)}" y="${imgLabelY.toFixed(1)}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12.5" font-weight="800" fill="${isVirtual ? "#6D28D9" : "#B91C1C"}">Image A'B'</text>
  <text x="${imgLabelX.toFixed(1)}" y="${(imgLabelY + 13).toFixed(1)}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="10.5" font-weight="700" fill="#334155">(${escXml(hPrimeLabel)})</text>
  `
      : ""
  }

  <!-- Summary readout box (top-right, safe inside canvas) -->
  <rect x="358" y="54" width="254" height="${isCompressed ? 66 : 52}" rx="10" fill="#FEF9C3" stroke="#EAB308" stroke-width="1.5"/>
  <text x="485" y="74" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" font-weight="800" fill="#854D0E">${escXml(natureText)}</text>
  <text x="485" y="92" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11.5" font-weight="800" fill="#0F172A">u = -${fmtNum(uAbs, 1)} cm   |   ${escXml(vLabel)}</text>
  ${
    isCompressed
      ? `<text x="485" y="109" text-anchor="middle" font-family="system-ui, sans-serif" font-size="10" font-weight="700" fill="#B45309">Compressed axis (not to scale)</text>`
      : ""
  }

  <!-- Bottom formula bar -->
  <rect x="56" y="346" width="528" height="24" rx="7" fill="#EFF6FF" stroke="#93C5FD" stroke-width="1.2"/>
  <text x="320" y="362" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11.5" font-weight="800" fill="#1E3A8A">
    Lens Formula: 1/f = 1/v - 1/u   |   f = ${f > 0 ? "+" : ""}${fmtNum(f, 1)} cm   |   ${escXml(vLabel)}   |   m = ${atExactFocus ? "∞" : fmtNum(m, 2)}
  </text>
</svg>`;
}

/**
 * D01: Node-and-branch Series/Parallel Circuit SVG for Resistors & Capacitors.
 * Computes Req/Ceq, branch currents/charges, and totals from the exact same model.
 */
function buildCircuitSvg(text: string, title: string): string {
  const isCapacitor = /capacitor|capacitance|µf|uf|μf|farad/i.test(text);
  const hasParallel = /\bparallel\b/i.test(text);
  const hasSeries = /\bseries\b/i.test(text);
  const isParallel = hasParallel && !hasSeries;

  const unitRegex = isCapacitor
    ? /(\d+(?:\.\d+)?)\s*(µF|uF|μF|mF|nF|pF|F|microfarads?|farads?)\b/gi
    : /(\d+(?:\.\d+)?)\s*(kΩ|kohm|k\s*ohm|MΩ|ohms?|Ω)\b/gi;

  const parsedComps: Array<{ val: number; unit: string; label: string }> = [];
  for (const m of text.matchAll(unitRegex)) {
    const num = parseFloat(m[1]);
    if (!Number.isFinite(num) || num <= 0) continue;
    const rawUnit = m[2].toLowerCase();
    const normUnit = isCapacitor
      ? rawUnit.includes("p")
        ? "pF"
        : rawUnit.includes("n")
          ? "nF"
          : rawUnit.includes("m")
            ? "mF"
            : rawUnit.includes("µ") || rawUnit.includes("μ") || rawUnit.includes("u") || rawUnit.includes("micro")
              ? "µF"
              : "F"
      : rawUnit.includes("k")
        ? "kΩ"
        : rawUnit.includes("m")
          ? "MΩ"
          : "Ω";
    parsedComps.push({
      val: num,
      unit: normUnit,
      label: `${fmtNum(num, 2)} ${normUnit}`,
    });
    if (parsedComps.length >= 3) break;
  }

  const comps =
    parsedComps.length >= 2
      ? parsedComps
      : isCapacitor
        ? [
            { val: 2, unit: "µF", label: "2 µF" },
            { val: 3, unit: "µF", label: "3 µF" },
          ]
        : [
            { val: 6, unit: "Ω", label: "6 Ω" },
            { val: 3, unit: "Ω", label: "3 Ω" },
          ];

  const voltMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:V|volts?)\b/i);
  const vVal = voltMatch ? Math.max(0.1, parseFloat(voltMatch[1])) : isCapacitor ? 100 : 12;
  const vText = `${fmtNum(vVal, 1)} V`;

  const sameUnit = comps.every((c) => c.unit === comps[0].unit);
  const baseUnit = comps[0].unit;
  const symPrefix = isCapacitor ? "C" : "R";

  // Exact physics calculations
  let eqVal = 0;
  let branchMetrics: string[] = [];
  let totalMetricLabel = "";
  let footerNote = "";

  if (!isCapacitor) {
    const ohmed = comps.map((c) =>
      c.unit === "kΩ" ? c.val * 1000 : c.unit === "MΩ" ? c.val * 1e6 : c.val
    );
    if (isParallel) {
      const invSum = ohmed.reduce((acc, r) => acc + 1 / r, 0);
      eqVal = 1 / invSum;
      const branchCurrents = ohmed.map((r) => vVal / r);
      const totalI = branchCurrents.reduce((a, b) => a + b, 0);
      branchMetrics = branchCurrents.map((i, idx) => `I${idx + 1} = ${fmtNum(i, 2)} A`);
      totalMetricLabel = `I = ${fmtNum(totalI, 2)} A`;
      const eqStr = sameUnit && baseUnit === "kΩ"
        ? `${fmtNum(eqVal / 1000, 2)} kΩ`
        : `${fmtNum(eqVal, 2)} Ω`;
      footerNote = `Parallel: Same V = ${vText} across each branch  |  Req = ${eqStr}  |  Total I = ${fmtNum(totalI, 2)} A`;
    } else {
      eqVal = ohmed.reduce((a, b) => a + b, 0);
      const totalI = vVal / eqVal;
      branchMetrics = ohmed.map((r, idx) => `V${idx + 1} = ${fmtNum(totalI * r, 2)} V`);
      totalMetricLabel = `I = ${fmtNum(totalI, 2)} A`;
      const eqStr = sameUnit && baseUnit === "kΩ"
        ? `${fmtNum(eqVal / 1000, 2)} kΩ`
        : `${fmtNum(eqVal, 2)} Ω`;
      footerNote = `Series: Same current I = ${fmtNum(totalI, 2)} A through each resistor  |  Req = ${eqStr}`;
    }
  } else {
    const chargeUnit = baseUnit === "µF" ? "µC" : baseUnit === "mF" ? "mC" : baseUnit === "nF" ? "nC" : baseUnit === "pF" ? "pC" : "C";
    if (isParallel) {
      eqVal = comps.reduce((a, c) => a + c.val, 0);
      const totalQ = eqVal * vVal;
      branchMetrics = comps.map((c, idx) => `Q${idx + 1} = ${fmtNum(c.val * vVal, 1)} ${chargeUnit}`);
      totalMetricLabel = `Q = ${fmtNum(totalQ, 1)} ${chargeUnit}`;
      footerNote = `Parallel: Same V = ${vText} on each branch  |  Ceq = ${fmtNum(eqVal, 2)} ${baseUnit}  |  Total Q = ${fmtNum(totalQ, 1)} ${chargeUnit}`;
    } else {
      const invSum = comps.reduce((acc, c) => acc + 1 / c.val, 0);
      eqVal = 1 / invSum;
      const totalQ = eqVal * vVal;
      branchMetrics = comps.map((c, idx) => `V${idx + 1} = ${fmtNum(totalQ / c.val, 1)} V`);
      totalMetricLabel = `Q = ${fmtNum(totalQ, 1)} ${chargeUnit}`;
      footerNote = `Series: Same charge Q = ${fmtNum(totalQ, 1)} ${chargeUnit} on each capacitor  |  Ceq = ${fmtNum(eqVal, 2)} ${baseUnit}`;
    }
  }

  const drawComponent = (x: number, y: number, idx: number, valLabel: string, metric?: string) => {
    const name = `${symPrefix}${idx + 1} = ${valLabel}`;
    if (isCapacitor) {
      return `
        <rect x="${x - 12}" y="${y - 22}" width="24" height="44" fill="#F8FAFC"/>
        <line x1="${x - 7}" y1="${y - 18}" x2="${x - 7}" y2="${y + 18}" stroke="#1D4ED8" stroke-width="3.8"/>
        <line x1="${x + 7}" y1="${y - 18}" x2="${x + 7}" y2="${y + 18}" stroke="#1D4ED8" stroke-width="3.8"/>
        <text x="${x}" y="${y - 24}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12" font-weight="800" fill="#0F172A">${escXml(name)}</text>
        ${metric ? `<text x="${x}" y="${y + 32}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="#059669">${escXml(metric)}</text>` : ""}
      `;
    }
    return `
      <rect x="${x - 32}" y="${y - 14}" width="64" height="28" fill="#F8FAFC"/>
      <polyline points="${x - 30},${y} ${x - 22},${y - 10} ${x - 12},${y + 10} ${x - 2},${y - 10} ${x + 8},${y + 10} ${x + 18},${y - 10} ${x + 26},${y + 10} ${x + 30},${y}" fill="none" stroke="#1D4ED8" stroke-width="2.8" stroke-linejoin="round"/>
      <text x="${x}" y="${y - 18}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12" font-weight="800" fill="#0F172A">${escXml(name)}</text>
      ${metric ? `<text x="${x}" y="${y + 25}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="#059669">${escXml(metric)}</text>` : ""}
    `;
  };

  if (isParallel) {
    // Explicit parallel nodes & separate horizontal branches across the voltage source
    const leftRail = 152;
    const rightRail = 516;
    const branchYs =
      comps.length === 2 ? [108, 198] : [92, 162, 232];
    const topY = branchYs[0];
    const bottomY = 278;

    const branchesSvg = comps
      .map((c, idx) => {
        const y = branchYs[idx];
        return `
          <line x1="${leftRail}" y1="${y}" x2="${rightRail}" y2="${y}" stroke="#0F172A" stroke-width="2.4"/>
          <circle cx="${leftRail}" cy="${y}" r="4.2" fill="#0F172A"/>
          <circle cx="${rightRail}" cy="${y}" r="4.2" fill="#0F172A"/>
          ${
            !isCapacitor
              ? `<line x1="${leftRail + 28}" y1="${y}" x2="${leftRail + 74}" y2="${y}" stroke="#059669" stroke-width="2.2" marker-end="url(#arrGreenCkt)"/>`
              : ""
          }
          ${drawComponent(334, y, idx, c.label, branchMetrics[idx])}
        `;
      })
      .join("");

    return `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 375" width="1280" height="750">
  <defs>
    <marker id="arrGreenCkt" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="#059669"/>
    </marker>
    <marker id="arrRedCkt" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="#DC2626"/>
    </marker>
  </defs>
  <rect width="640" height="375" rx="16" fill="#FFFFFF"/>
  <rect x="16" y="42" width="608" height="317" rx="12" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.2"/>
  <text x="24" y="28" font-family="system-ui, sans-serif" font-size="14" font-weight="800" fill="#0F172A">
    ${escXml(title.slice(0, 44).toUpperCase())} (PARALLEL CIRCUIT)
  </text>

  <!-- Outer source loop + parallel vertical buses -->
  <path d="M 78 ${topY} L ${leftRail} ${topY} L ${leftRail} ${branchYs[branchYs.length - 1]} M ${rightRail} ${topY} L ${rightRail} ${bottomY} L 78 ${bottomY} L 78 212 M 78 182 L 78 ${topY}" fill="none" stroke="#0F172A" stroke-width="2.6"/>

  <!-- Battery on left vertical supply branch -->
  <line x1="56" y1="184" x2="100" y2="184" stroke="#DC2626" stroke-width="4.2"/>
  <line x1="66" y1="204" x2="90" y2="204" stroke="#0F172A" stroke-width="3.4"/>
  <text x="44" y="182" font-family="system-ui, sans-serif" font-size="14" font-weight="900" fill="#DC2626">+</text>
  <text x="45" y="212" font-family="system-ui, sans-serif" font-size="14" font-weight="900" fill="#0F172A">−</text>
  <rect x="30" y="218" width="96" height="24" rx="7" fill="#FEF9C3" stroke="#EAB308" stroke-width="1.3"/>
  <text x="78" y="234" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11.5" font-weight="800" fill="#0F172A">V = ${escXml(vText)}</text>

  <!-- Total current indicator entering split node -->
  <line x1="94" y1="${topY}" x2="136" y2="${topY}" stroke="#DC2626" stroke-width="2.4" marker-end="url(#arrRedCkt)"/>
  <text x="112" y="${topY - 12}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11.5" font-weight="800" fill="#DC2626">${escXml(totalMetricLabel)}</text>

  <!-- Parallel Branches -->
  ${branchesSvg}

  <!-- Summary Banner -->
  <rect x="34" y="314" width="572" height="32" rx="8" fill="#ECFDF5" stroke="#10B981" stroke-width="1.4"/>
  <text x="320" y="335" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11.8" font-weight="800" fill="#065F46">${escXml(footerNote)}</text>
</svg>`;
  }

  // Series Circuit Topology
  const xs = comps.length === 2 ? [232, 412] : [184, 320, 456];
  return `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 365" width="1280" height="730">
  <defs>
    <marker id="arrRedSeries" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="#DC2626"/>
    </marker>
  </defs>
  <rect width="640" height="365" rx="16" fill="#FFFFFF"/>
  <rect x="16" y="42" width="608" height="307" rx="12" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.2"/>
  <text x="24" y="28" font-family="system-ui, sans-serif" font-size="14" font-weight="800" fill="#0F172A">
    ${escXml(title.slice(0, 44).toUpperCase())} (SERIES CIRCUIT)
  </text>

  <path d="M 96 128 L 544 128 L 544 252 L 336 252 M 304 252 L 96 252 L 96 128" fill="none" stroke="#0F172A" stroke-width="2.6"/>

  <line x1="112" y1="128" x2="148" y2="128" stroke="#DC2626" stroke-width="2.4" marker-end="url(#arrRedSeries)"/>
  <text x="128" y="114" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11.5" font-weight="800" fill="#DC2626">${escXml(totalMetricLabel)}</text>

  ${xs
    .map((x, i) =>
      drawComponent(x, 128, i, comps[i].label, branchMetrics[i])
    )
    .join("")}

  <line x1="306" y1="230" x2="306" y2="274" stroke="#DC2626" stroke-width="4.2"/>
  <line x1="324" y1="240" x2="324" y2="264" stroke="#0F172A" stroke-width="3.4"/>
  <text x="292" y="238" font-family="system-ui, sans-serif" font-size="14" font-weight="900" fill="#DC2626">+</text>
  <text x="334" y="238" font-family="system-ui, sans-serif" font-size="14" font-weight="900" fill="#0F172A">−</text>
  <rect x="262" y="276" width="116" height="24" rx="7" fill="#FEF9C3" stroke="#EAB308" stroke-width="1.3"/>
  <text x="320" y="292" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12" font-weight="800" fill="#0F172A">V = ${escXml(vText)}</text>

  <rect x="34" y="308" width="572" height="30" rx="8" fill="#ECFDF5" stroke="#10B981" stroke-width="1.4"/>
  <text x="320" y="328" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11.8" font-weight="800" fill="#065F46">${escXml(footerNote)}</text>
</svg>`;
}

/**
 * D06: Physics-derived Projectile Trajectory SVG.
 * Computes exact R, H, T from speed u, angle θ, and g = 9.8 m/s² (level ground),
 * plots true uniform-scale parabola and launch tangent, and keeps all labels inside canvas.
 */
function buildProjectileSvg(text: string, title: string): string {
  const angleMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:°|deg|degrees?)/i);
  const speedMatch = text.match(/(\d+(?:\.\d+)?)\s*m\s*\/\s*s/i);
  const gMatch = text.match(/\bg\s*=\s*(\d+(?:\.\d+)?)/i);

  const angleDeg = angleMatch
    ? Math.max(5, Math.min(85, parseFloat(angleMatch[1])))
    : 45;
  const speed = speedMatch
    ? Math.max(1, parseFloat(speedMatch[1]))
    : 20;
  const g = gMatch ? Math.max(1, parseFloat(gMatch[1])) : 9.8;

  const rad = (angleDeg * Math.PI) / 180;
  const ux = speed * Math.cos(rad);
  const uy = speed * Math.sin(rad);
  const timeOfFlight = (2 * uy) / g;
  const range = (speed * speed * Math.sin(2 * rad)) / g;
  const maxHeight = (uy * uy) / (2 * g);

  // Uniform physical scale so launch tangent angle matches true θ visually
  const originX = 72;
  const groundY = 286;
  const maxPlotW = 472;
  const maxPlotH = 188;
  const scale = Math.min(
    maxPlotW / Math.max(range, 0.1),
    maxPlotH / Math.max(maxHeight, 0.1)
  );

  const pts: string[] = [];
  const samples = 44;
  for (let i = 0; i <= samples; i++) {
    const t = (i / samples) * timeOfFlight;
    const xm = ux * t;
    const ym = Math.max(0, uy * t - 0.5 * g * t * t);
    const px = originX + xm * scale;
    const py = groundY - ym * scale;
    pts.push(`${px.toFixed(1)},${py.toFixed(1)}`);
  }

  const endX = originX + range * scale;
  const midX = originX + (range * scale) / 2;
  const peakY = groundY - maxHeight * scale;

  // True launch tangent vector of length 82px at exact angle θ
  const vecLen = 82;
  const vecEndX = originX + vecLen * Math.cos(rad);
  const vecEndY = groundY - vecLen * Math.sin(rad);

  const arcR = 34;
  const arcEndX = originX + arcR * Math.cos(rad);
  const arcEndY = groundY - arcR * Math.sin(rad);

  // Place H-box safely inside canvas
  const hBoxX = Math.max(84, Math.min(444, midX - 78));
  const hBoxY = Math.max(54, peakY - 46);

  return `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 375" width="1280" height="750">
  <defs>
    <marker id="arrRedProj" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="#DC2626"/>
    </marker>
  </defs>
  <rect width="640" height="375" rx="16" fill="#FFFFFF"/>
  <rect x="16" y="42" width="608" height="317" rx="12" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.2"/>

  <text x="24" y="28" font-family="system-ui, sans-serif" font-size="13.5" font-weight="800" fill="#0F172A">
    ${escXml(title.slice(0, 38).toUpperCase())} (u = ${fmtNum(speed, 1)} m/s, θ = ${fmtNum(angleDeg, 1)}°)
  </text>

  <!-- Axes (all labels safely inside [24, 614]) -->
  <line x1="${originX}" y1="${groundY}" x2="582" y2="${groundY}" stroke="#0F172A" stroke-width="2"/>
  <line x1="${originX}" y1="${groundY}" x2="${originX}" y2="66" stroke="#0F172A" stroke-width="2"/>
  <text x="608" y="${groundY + 4}" text-anchor="end" font-family="system-ui, sans-serif" font-size="12" font-weight="800" fill="#0F172A">X (m)</text>
  <text x="${originX - 8}" y="62" text-anchor="end" font-family="system-ui, sans-serif" font-size="12" font-weight="800" fill="#0F172A">Y (m)</text>

  <!-- Exact Physics Parabola -->
  <polyline points="${pts.join(" ")}" fill="none" stroke="#2563EB" stroke-width="3.2" stroke-dasharray="8 4"/>

  <!-- Exact Launch Tangent Vector & Angle Arc -->
  <path d="M ${originX + arcR} ${groundY} A ${arcR} ${arcR} 0 0 0 ${arcEndX.toFixed(1)} ${arcEndY.toFixed(1)}" fill="none" stroke="#DC2626" stroke-width="1.5"/>
  <line x1="${originX}" y1="${groundY}" x2="${vecEndX.toFixed(1)}" y2="${vecEndY.toFixed(1)}" stroke="#DC2626" stroke-width="3" marker-end="url(#arrRedProj)"/>
  <text x="${Math.min(540, vecEndX + 8).toFixed(1)}" y="${Math.max(68, vecEndY - 4).toFixed(1)}" font-family="system-ui, sans-serif" font-size="12" font-weight="800" fill="#DC2626">u = ${fmtNum(speed, 1)} m/s</text>
  <text x="${(originX + arcR + 6).toFixed(1)}" y="${(groundY - 6).toFixed(1)}" font-family="system-ui, sans-serif" font-size="11.5" font-weight="800" fill="#0F172A">θ = ${fmtNum(angleDeg, 1)}°</text>

  <!-- Max Height marker -->
  <line x1="${midX.toFixed(1)}" y1="${peakY.toFixed(1)}" x2="${midX.toFixed(1)}" y2="${groundY}" stroke="#059669" stroke-width="2" stroke-dasharray="5 4"/>
  <circle cx="${midX.toFixed(1)}" cy="${peakY.toFixed(1)}" r="5" fill="#059669"/>
  <circle cx="${endX.toFixed(1)}" cy="${groundY}" r="4.5" fill="#2563EB"/>

  <rect x="${hBoxX.toFixed(1)}" y="${hBoxY.toFixed(1)}" width="156" height="36" rx="8" fill="#ECFDF5" stroke="#10B981" stroke-width="1.4"/>
  <text x="${(hBoxX + 78).toFixed(1)}" y="${(hBoxY + 15).toFixed(1)}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11.5" font-weight="800" fill="#065F46">Max Height H = ${fmtNum(maxHeight, 2)} m</text>
  <text x="${(hBoxX + 78).toFixed(1)}" y="${(hBoxY + 29).toFixed(1)}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="10.5" font-weight="700" fill="#047857">v_y = 0 at peak</text>

  <!-- Range tick label -->
  <text x="${Math.min(568, endX).toFixed(1)}" y="${groundY + 16}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" font-weight="800" fill="#1D4ED8">R = ${fmtNum(range, 2)} m</text>

  <!-- Assumptions & Results Banner -->
  <rect x="44" y="316" width="552" height="30" rx="8" fill="#FEF9C3" stroke="#EAB308" stroke-width="1.4"/>
  <text x="320" y="336" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11.5" font-weight="800" fill="#0F172A">
    Range R = ${fmtNum(range, 2)} m   |   H = ${fmtNum(maxHeight, 2)} m   |   T = ${fmtNum(timeOfFlight, 2)} s   (g = ${fmtNum(g, 1)} m/s², level ground)
  </text>
</svg>`;
}

function buildSkewLinesSvg(title: string): string {
  return `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 385" width="1280" height="770">
  <defs>
    <marker id="arrBlueSkew" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="#2563EB"/>
    </marker>
    <marker id="arrGreenSkew" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="#059669"/>
    </marker>
    <marker id="arrPurpleSkew" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="#7C3AED"/>
    </marker>
  </defs>

  <rect width="640" height="385" rx="16" fill="#FFFFFF"/>
  <rect x="16" y="42" width="608" height="327" rx="12" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.2"/>

  <text x="22" y="28" font-family="system-ui, -apple-system, sans-serif" font-size="14" font-weight="800" fill="#0F172A">
    ${escXml(title.slice(0, 56).toUpperCase())}
  </text>

  <polygon points="88,148 470,74 568,128 186,202" fill="#EFF6FF" fill-opacity="0.7" stroke="#93C5FD" stroke-width="1.3" stroke-dasharray="5 4"/>
  <polygon points="74,262 456,188 554,242 172,316" fill="#ECFDF5" fill-opacity="0.75" stroke="#6EE7B7" stroke-width="1.3" stroke-dasharray="5 4"/>

  <line x1="56" y1="112" x2="56" y2="68" stroke="#64748B" stroke-width="1.6"/>
  <line x1="56" y1="112" x2="96" y2="112" stroke="#64748B" stroke-width="1.6"/>
  <line x1="56" y1="112" x2="36" y2="132" stroke="#64748B" stroke-width="1.6"/>
  <text x="52" y="63" font-family="system-ui, sans-serif" font-size="11" font-weight="800" fill="#475569">Z</text>
  <text x="100" y="116" font-family="system-ui, sans-serif" font-size="11" font-weight="800" fill="#475569">Y</text>
  <text x="24" y="140" font-family="system-ui, sans-serif" font-size="11" font-weight="800" fill="#475569">X</text>

  <line x1="128" y1="158" x2="520" y2="108" stroke="#2563EB" stroke-width="3.6" marker-end="url(#arrBlueSkew)"/>
  <circle cx="195" cy="149" r="5" fill="#1D4ED8"/>
  <text x="162" y="136" font-family="system-ui, sans-serif" font-size="12.5" font-weight="800" fill="#1E3A8A">A₁ (a₁)</text>
  <text x="386" y="96" font-family="system-ui, sans-serif" font-size="12.5" font-weight="800" fill="#1D4ED8">Skew Line L₁ (dir b₁)</text>

  <line x1="110" y1="226" x2="522" y2="294" stroke="#059669" stroke-width="3.6" marker-end="url(#arrGreenSkew)"/>
  <circle cx="430" cy="279" r="5" fill="#047857"/>
  <text x="442" y="302" font-family="system-ui, sans-serif" font-size="12.5" font-weight="800" fill="#065F46">A₂ (a₂)</text>
  <text x="104" y="266" font-family="system-ui, sans-serif" font-size="12.5" font-weight="800" fill="#047857">Skew Line L₂ (dir b₂)</text>

  <line x1="195" y1="149" x2="424" y2="275" stroke="#7C3AED" stroke-width="2.2" stroke-dasharray="6 4" marker-end="url(#arrPurpleSkew)"/>
  <rect x="234" y="178" width="60" height="22" rx="6" fill="#FFFFFF" fill-opacity="0.94" stroke="#DDD6FE" stroke-width="1.2"/>
  <text x="264" y="193" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11.5" font-weight="800" fill="#6D28D9">a₂ - a₁</text>

  <line x1="330" y1="132" x2="330" y2="262" stroke="#DC2626" stroke-width="3.4"/>
  <circle cx="330" cy="132" r="5" fill="#DC2626"/>
  <circle cx="330" cy="262" r="5" fill="#DC2626"/>
  <polyline points="330,146 344,144 344,130" fill="none" stroke="#DC2626" stroke-width="1.8"/>
  <polyline points="330,248 344,250 344,264" fill="none" stroke="#DC2626" stroke-width="1.8"/>

  <rect x="346" y="176" width="194" height="44" rx="9" fill="#FEF2F2" stroke="#EF4444" stroke-width="1.5"/>
  <text x="443" y="195" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12" font-weight="800" fill="#991B1B">Shortest Distance d</text>
  <text x="443" y="211" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="#B91C1C">⊥ to both L₁ &amp; L₂ (along b₁ × b₂)</text>

  <rect x="76" y="324" width="488" height="34" rx="9" fill="#FEF9C3" stroke="#EAB308" stroke-width="1.5"/>
  <text x="320" y="346" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12.5" font-weight="800" fill="#0F172A">
    d = |(a₂ - a₁) · (b₁ × b₂)| / |b₁ × b₂|
  </text>
</svg>`;
}

function buildCylinderSvg(text: string, title: string): string {
  const isFixedVolumeMinSA =
    /\b(minimi[sz](?:e|ing)|minimum|least)\b[\s\S]{0,60}\bsurface\s+area\b/i.test(
      text
    ) ||
    /\b(fixed|given|constant)\s+volume\b/i.test(text) ||
    (/\bvolume\s*(?:of|=|is)\s*\d/i.test(text) &&
      !/\b(fixed|given|constant)\s+surface\s+area\b/i.test(text));

  const isFixedSAMaxVolume =
    !isFixedVolumeMinSA &&
    (/\b(maximi[sz](?:e|ing)|maximum|largest|greatest)\b[\s\S]{0,60}\bvolume\b/i.test(
      text
    ) ||
      /\b(fixed|given|constant)\s+surface\s+area\b/i.test(text) ||
      /\bsurface\s+area\s*(?:of|=|is)\s*\d/i.test(text));

  let bottomBanner = "Volume V = πr²h   |   TSA = 2πr² + 2πrh";
  let optBadge = "Optimal shape: h = 2r";

  if (isFixedVolumeMinSA) {
    const vMatch = text.match(
      /volume\s*(?:of|=|is)?\s*(?:V\s*=\s*)?(\d+(?:\.\d+)?\s*(?:\\?pi|π)?(?:\s*(?:cm|m)(?:\^3|³)?)?)/i
    );
    const cleanVal = vMatch
      ? vMatch[1].replace(/\\?pi/gi, "π").replace(/\^3/g, "³").trim()
      : null;
    bottomBanner = cleanVal
      ? `Fixed Volume V = ${cleanVal}   |   Minimize TSA S = 2πr² + 2πrh`
      : "Fixed Volume V = πr²h   |   Minimize TSA S = 2πr² + 2πrh";
    optBadge = "Min Surface Area when h = 2r";
  } else if (isFixedSAMaxVolume) {
    const sMatch = text.match(
      /surface\s+area\s*(?:of|=|is)?\s*(?:S\s*=\s*)?(\d+(?:\.\d+)?\s*(?:\\?pi|π)?(?:\s*(?:cm|m)(?:\^2|²)?)?)/i
    );
    const cleanVal = sMatch
      ? sMatch[1].replace(/\\?pi/gi, "π").replace(/\^2/g, "²").trim()
      : null;
    bottomBanner = cleanVal
      ? `Fixed Surface Area S = ${cleanVal}   |   Maximize Volume V = πr²h`
      : "Fixed Surface Area S = 2πr² + 2πrh   |   Maximize Volume V = πr²h";
    optBadge = "Max Volume when h = 2r";
  }

  return `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 385" width="1280" height="770">
  <rect width="640" height="385" rx="16" fill="#FFFFFF"/>
  <rect x="16" y="42" width="608" height="327" rx="12" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.2"/>

  <text x="22" y="28" font-family="system-ui, -apple-system, sans-serif" font-size="14" font-weight="800" fill="#0F172A">
    ${escXml(title.slice(0, 56).toUpperCase())}
  </text>

  <path d="M 135 112 L 135 286 A 95 28 0 0 0 325 286 L 325 112 Z" fill="#DBEAFE" fill-opacity="0.72" stroke="#1D4ED8" stroke-width="2.6"/>
  <path d="M 135 286 A 95 28 0 0 1 325 286" fill="none" stroke="#1D4ED8" stroke-width="1.8" stroke-dasharray="6 4"/>
  <ellipse cx="230" cy="112" rx="95" ry="28" fill="#EFF6FF" stroke="#1D4ED8" stroke-width="2.6"/>

  <line x1="230" y1="112" x2="230" y2="286" stroke="#475569" stroke-width="1.8" stroke-dasharray="5 4"/>
  <circle cx="230" cy="112" r="4" fill="#0F172A"/>
  <circle cx="230" cy="286" r="4" fill="#0F172A"/>

  <line x1="230" y1="112" x2="325" y2="112" stroke="#DC2626" stroke-width="2.8"/>
  <text x="277" y="103" text-anchor="middle" font-family="system-ui, sans-serif" font-size="14" font-weight="800" fill="#DC2626">r</text>

  <line x1="348" y1="112" x2="348" y2="286" stroke="#059669" stroke-width="2.4"/>
  <line x1="340" y1="112" x2="356" y2="112" stroke="#059669" stroke-width="2.2"/>
  <line x1="340" y1="286" x2="356" y2="286" stroke="#059669" stroke-width="2.2"/>
  <text x="366" y="204" font-family="system-ui, sans-serif" font-size="15" font-weight="800" fill="#047857">h</text>

  <text x="230" y="206" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12" font-weight="800" fill="#1E3A8A">Curved Surface</text>
  <text x="230" y="222" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12" font-weight="700" fill="#1D4ED8">CSA = 2πrh</text>

  <rect x="394" y="88" width="214" height="198" rx="12" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.4"/>
  <text x="501" y="114" text-anchor="middle" font-family="system-ui, sans-serif" font-size="13" font-weight="800" fill="#0F172A">Right Circular Cylinder</text>
  <line x1="412" y1="126" x2="590" y2="126" stroke="#E2E8F0" stroke-width="1.2"/>

  <text x="412" y="150" font-family="system-ui, sans-serif" font-size="12" font-weight="800" fill="#DC2626">• Base Radius: r</text>
  <text x="412" y="174" font-family="system-ui, sans-serif" font-size="12" font-weight="800" fill="#047857">• Height: h</text>
  <text x="412" y="198" font-family="system-ui, sans-serif" font-size="12" font-weight="700" fill="#1E3A8A">• Volume: V = πr²h</text>
  <text x="412" y="222" font-family="system-ui, sans-serif" font-size="12" font-weight="700" fill="#334155">• TSA = 2πr² + 2πrh</text>

  <rect x="406" y="238" width="190" height="34" rx="8" fill="#FEF9C3" stroke="#EAB308" stroke-width="1.4"/>
  <text x="501" y="259" text-anchor="middle" font-family="system-ui, sans-serif" font-size="10.8" font-weight="800" fill="#854D0E">${escXml(optBadge)}</text>

  <rect x="48" y="328" width="544" height="30" rx="8" fill="#EFF6FF" stroke="#3B82F6" stroke-width="1.3"/>
  <text x="320" y="348" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12" font-weight="800" fill="#1E3A8A">${escXml(bottomBanner)}</text>
</svg>`;
}

function buildConeSvg(title: string): string {
  return `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 385" width="1280" height="770">
  <rect width="640" height="385" rx="16" fill="#FFFFFF"/>
  <rect x="16" y="42" width="608" height="327" rx="12" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.2"/>

  <text x="22" y="28" font-family="system-ui, -apple-system, sans-serif" font-size="14" font-weight="800" fill="#0F172A">
    ${escXml(title.slice(0, 56).toUpperCase())}
  </text>

  <path d="M 240 84 L 130 286 A 110 30 0 0 0 350 286 Z" fill="#DBEAFE" fill-opacity="0.72" stroke="#1D4ED8" stroke-width="2.6"/>
  <path d="M 130 286 A 110 30 0 0 1 350 286" fill="none" stroke="#1D4ED8" stroke-width="1.8" stroke-dasharray="6 4"/>

  <line x1="240" y1="84" x2="240" y2="286" stroke="#059669" stroke-width="2.4" stroke-dasharray="5 4"/>
  <line x1="240" y1="286" x2="350" y2="286" stroke="#DC2626" stroke-width="2.8"/>
  <polyline points="240,272 254,272 254,286" fill="none" stroke="#0F172A" stroke-width="1.6"/>
  <circle cx="240" cy="84" r="4.5" fill="#0F172A"/>
  <circle cx="240" cy="286" r="4.5" fill="#0F172A"/>

  <text x="240" y="72" text-anchor="middle" font-family="system-ui, sans-serif" font-size="13" font-weight="800" fill="#0F172A">Apex A</text>
  <text x="226" y="196" text-anchor="end" font-family="system-ui, sans-serif" font-size="14" font-weight="800" fill="#047857">h</text>
  <text x="295" y="278" text-anchor="middle" font-family="system-ui, sans-serif" font-size="14" font-weight="800" fill="#DC2626">r</text>
  <text x="314" y="182" font-family="system-ui, sans-serif" font-size="14" font-weight="800" fill="#1D4ED8">l</text>

  <rect x="404" y="102" width="200" height="176" rx="12" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.4"/>
  <text x="504" y="128" text-anchor="middle" font-family="system-ui, sans-serif" font-size="13" font-weight="800" fill="#0F172A">Right Circular Cone</text>
  <line x1="422" y1="140" x2="586" y2="140" stroke="#E2E8F0" stroke-width="1.2"/>
  <text x="422" y="166" font-family="system-ui, sans-serif" font-size="12" font-weight="700" fill="#047857">• Height: h</text>
  <text x="422" y="190" font-family="system-ui, sans-serif" font-size="12" font-weight="700" fill="#DC2626">• Base Radius: r</text>
  <text x="422" y="214" font-family="system-ui, sans-serif" font-size="12" font-weight="700" fill="#1D4ED8">• Slant Height: l = √(r² + h²)</text>
  <text x="422" y="238" font-family="system-ui, sans-serif" font-size="12" font-weight="700" fill="#334155">• Volume: V = (1/3)πr²h</text>
  <text x="422" y="262" font-family="system-ui, sans-serif" font-size="12" font-weight="700" fill="#334155">• CSA = πrl</text>
</svg>`;
}

function buildParabolaRectSvg(text: string, title: string): string {
  const eqMatch = text.match(
    /y\s*=\s*(\d+(?:\.\d+)?)\s*[-−]\s*(\d+(?:\.\d+)?)?\s*x(?:\^2|²)/i
  );
  const aVal = eqMatch ? parseFloat(eqMatch[1]) : 12;
  const bVal = eqMatch && eqMatch[2] ? parseFloat(eqMatch[2]) : 1;
  const aStr = fmtNum(aVal, 1);
  const bPrefix = bVal === 1 ? "" : fmtNum(bVal, 1);
  const eqStr = `y = ${aStr} - ${bPrefix}x²`;

  const cx = 320;
  const axisY = 294;
  const halfSpanPx = 192;
  const topY = 82;
  const heightPx = axisY - topY;
  const rx = Math.round(halfSpanPx * 0.577);
  const ry = Math.round(heightPx * (2 / 3));

  const rootVal = Math.sqrt(aVal / bVal);
  const rootLabel = Number.isInteger(rootVal)
    ? String(rootVal)
    : `√${fmtNum(aVal / bVal, 1)}`;

  const pts: string[] = [];
  for (let i = -24; i <= 24; i++) {
    const t = i / 24;
    const px = cx + t * halfSpanPx;
    const py = axisY - (1 - t * t) * heightPx;
    pts.push(`${px.toFixed(1)},${py.toFixed(1)}`);
  }

  return `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 385" width="1280" height="770">
  <defs>
    <pattern id="pGrid" width="24" height="24" patternUnits="userSpaceOnUse">
      <path d="M 24 0 L 0 0 0 24" fill="none" stroke="#E2E8F0" stroke-width="0.9"/>
    </pattern>
  </defs>

  <rect width="640" height="385" rx="16" fill="#FFFFFF"/>
  <rect x="16" y="42" width="608" height="327" rx="12" fill="url(#pGrid)" stroke="#CBD5E1" stroke-width="1.2"/>

  <text x="22" y="28" font-family="system-ui, -apple-system, sans-serif" font-size="14" font-weight="800" fill="#0F172A">
    ${escXml(title.slice(0, 48).toUpperCase())} (${escXml(eqStr)})
  </text>

  <line x1="68" y1="${axisY}" x2="572" y2="${axisY}" stroke="#334155" stroke-width="2"/>
  <line x1="${cx}" y1="312" x2="${cx}" y2="62" stroke="#334155" stroke-width="1.8"/>
  <text x="564" y="${axisY - 8}" font-family="system-ui, sans-serif" font-size="12" font-weight="800" fill="#334155">X</text>
  <text x="${cx + 8}" y="72" font-family="system-ui, sans-serif" font-size="12" font-weight="800" fill="#334155">Y</text>

  <polygon points="${cx - halfSpanPx},${axisY} ${pts.join(" ")} ${cx + halfSpanPx},${axisY}" fill="#EFF6FF" fill-opacity="0.72"/>
  <rect x="${cx - rx}" y="${axisY - ry}" width="${2 * rx}" height="${ry}" fill="#FEF9C3" fill-opacity="0.88" stroke="#D97706" stroke-width="2.6"/>
  <polyline points="${pts.join(" ")}" fill="none" stroke="#1D4ED8" stroke-width="3.2"/>

  <circle cx="${cx}" cy="${topY}" r="4.5" fill="#1D4ED8"/>
  <circle cx="${cx + rx}" cy="${axisY - ry}" r="5" fill="#DC2626"/>
  <circle cx="${cx - rx}" cy="${axisY - ry}" r="4.5" fill="#D97706"/>
  <circle cx="${cx}" cy="${axisY}" r="4" fill="#0F172A"/>

  <text x="${cx + 10}" y="${topY + 4}" font-family="system-ui, sans-serif" font-size="12" font-weight="800" fill="#1E3A8A">Vertex (0, ${escXml(aStr)})</text>
  <text x="${cx + rx + 10}" y="${axisY - ry - 4}" font-family="system-ui, sans-serif" font-size="12.5" font-weight="800" fill="#DC2626">P (x, y)</text>
  <text x="${cx - rx - 10}" y="${axisY - ry - 4}" text-anchor="end" font-family="system-ui, sans-serif" font-size="12.5" font-weight="800" fill="#B45309">Q (-x, y)</text>
  <text x="${cx}" y="${axisY - ry + 22}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="13" font-weight="800" fill="#92400E">Width = 2x</text>
  <text x="${cx + rx + 12}" y="${axisY - Math.round(ry / 2)}" font-family="system-ui, sans-serif" font-size="12.5" font-weight="800" fill="#047857">${escXml(eqStr)}</text>

  <text x="${cx - halfSpanPx}" y="${axisY + 18}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11.5" font-weight="700" fill="#1D4ED8">(-${escXml(rootLabel)}, 0)</text>
  <text x="${cx + halfSpanPx}" y="${axisY + 18}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11.5" font-weight="700" fill="#1D4ED8">(${escXml(rootLabel)}, 0)</text>
  <text x="${cx}" y="${axisY + 18}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11.5" font-weight="800" fill="#0F172A">O (0, 0)</text>

  <rect x="68" y="328" width="504" height="30" rx="8" fill="#ECFDF5" stroke="#10B981" stroke-width="1.4"/>
  <text x="320" y="348" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12.5" font-weight="800" fill="#065F46">
    Width = 2x   |   Height ${escXml(eqStr)}   |   Area A(x) = 2x(${escXml(aStr)} - ${escXml(bPrefix)}x²)
  </text>
</svg>`;
}

function buildSemicircleRectSvg(text: string, title: string): string {
  const rMatch =
    text.match(/radius\s*(?:of|=|is)?\s*(\d+(?:\.\d+)?)/i) ??
    text.match(/\b[rR]\s*=\s*(\d+(?:\.\d+)?)/);
  const rLabel = rMatch ? rMatch[1] : "R";

  const cx = 320;
  const cy = 296;
  const R = 185;
  const rx = Math.round(R * 0.707);
  const ry = Math.round(R * 0.707);

  return `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 385" width="1280" height="770">
  <rect width="640" height="385" rx="16" fill="#FFFFFF"/>
  <rect x="16" y="42" width="608" height="327" rx="12" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.2"/>

  <text x="22" y="28" font-family="system-ui, -apple-system, sans-serif" font-size="14" font-weight="800" fill="#0F172A">
    ${escXml(title.slice(0, 56).toUpperCase())} (RADIUS = ${escXml(rLabel)})
  </text>

  <line x1="76" y1="${cy}" x2="564" y2="${cy}" stroke="#475569" stroke-width="2"/>
  <line x1="${cx}" y1="${cy + 16}" x2="${cx}" y2="74" stroke="#64748B" stroke-width="1.5" stroke-dasharray="5 4"/>

  <path d="M ${cx - R} ${cy} A ${R} ${R} 0 0 1 ${cx + R} ${cy}" fill="#EFF6FF" fill-opacity="0.7" stroke="#1D4ED8" stroke-width="3"/>
  <rect x="${cx - rx}" y="${cy - ry}" width="${2 * rx}" height="${ry}" fill="#FEF9C3" fill-opacity="0.82" stroke="#D97706" stroke-width="2.6"/>

  <line x1="${cx}" y1="${cy}" x2="${cx + rx}" y2="${cy - ry}" stroke="#DC2626" stroke-width="2.4" stroke-dasharray="6 4"/>
  <circle cx="${cx}" cy="${cy}" r="4.5" fill="#0F172A"/>
  <circle cx="${cx + rx}" cy="${cy - ry}" r="5" fill="#DC2626"/>
  <circle cx="${cx - rx}" cy="${cy - ry}" r="4.5" fill="#D97706"/>

  <text x="${cx}" y="${cy + 20}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12.5" font-weight="800" fill="#0F172A">O (0, 0)</text>
  <text x="${cx - R}" y="${cy + 20}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12" font-weight="700" fill="#1D4ED8">(-${escXml(rLabel)}, 0)</text>
  <text x="${cx + R}" y="${cy + 20}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12" font-weight="700" fill="#1D4ED8">(${escXml(rLabel)}, 0)</text>

  <text x="${cx + rx + 10}" y="${cy - ry - 6}" font-family="system-ui, sans-serif" font-size="12.5" font-weight="800" fill="#DC2626">P (x, y)</text>
  <text x="${cx - rx - 10}" y="${cy - ry - 6}" text-anchor="end" font-family="system-ui, sans-serif" font-size="12.5" font-weight="800" fill="#B45309">Q (-x, y)</text>
  <text x="${cx + Math.round(rx / 2) - 10}" y="${cy - Math.round(ry / 2) - 8}" font-family="system-ui, sans-serif" font-size="13" font-weight="800" fill="#DC2626">R = ${escXml(rLabel)}</text>
  <text x="${cx + rx + 12}" y="${cy - Math.round(ry / 2)}" font-family="system-ui, sans-serif" font-size="13" font-weight="800" fill="#047857">y = √(${escXml(rLabel)}² - x²)</text>
  <text x="${cx}" y="${cy - ry + 22}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="13" font-weight="800" fill="#92400E">Width = 2x</text>

  <rect x="86" y="328" width="468" height="30" rx="8" fill="#ECFDF5" stroke="#10B981" stroke-width="1.4"/>
  <text x="320" y="348" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12.5" font-weight="800" fill="#065F46">
    x² + y² = ${escXml(rLabel)}²   |   Area A(x) = 2x · √(${escXml(rLabel)}² - x²)
  </text>
</svg>`;
}

function buildTriangleRectSvg(text: string, title: string): string {
  const bMatch = text.match(/base\s*(?:of|=|is)?\s*(\d+(?:\.\d+)?)/i);
  const hMatch = text.match(
    /(?:height|altitude)\s*(?:of|=|is)?\s*(\d+(?:\.\d+)?)/i
  );
  const bLabel = bMatch ? bMatch[1] : "b";
  const hLabel = hMatch ? hMatch[1] : "h";

  return `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 385" width="1280" height="770">
  <rect width="640" height="385" rx="16" fill="#FFFFFF"/>
  <rect x="16" y="42" width="608" height="327" rx="12" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.2"/>

  <text x="22" y="28" font-family="system-ui, -apple-system, sans-serif" font-size="14" font-weight="800" fill="#0F172A">
    ${escXml(title.slice(0, 56).toUpperCase())} (BASE = ${escXml(bLabel)}, HEIGHT = ${escXml(hLabel)})
  </text>

  <polygon points="320,80 120,296 520,296" fill="#EFF6FF" stroke="#1D4ED8" stroke-width="3"/>
  <rect x="220" y="188" width="200" height="108" fill="#FEF9C3" fill-opacity="0.85" stroke="#D97706" stroke-width="2.6"/>

  <line x1="320" y1="80" x2="320" y2="296" stroke="#059669" stroke-width="2" stroke-dasharray="5 4"/>
  <text x="328" y="142" font-family="system-ui, sans-serif" font-size="12.5" font-weight="800" fill="#047857">h - y</text>
  <text x="328" y="248" font-family="system-ui, sans-serif" font-size="13" font-weight="800" fill="#047857">y</text>

  <text x="320" y="180" text-anchor="middle" font-family="system-ui, sans-serif" font-size="13" font-weight="800" fill="#92400E">Width = x</text>
  <text x="320" y="315" text-anchor="middle" font-family="system-ui, sans-serif" font-size="13" font-weight="800" fill="#1D4ED8">Base = ${escXml(bLabel)}</text>

  <line x1="548" y1="80" x2="548" y2="296" stroke="#059669" stroke-width="2"/>
  <line x1="540" y1="80" x2="556" y2="80" stroke="#059669" stroke-width="2"/>
  <line x1="540" y1="296" x2="556" y2="296" stroke="#059669" stroke-width="2"/>
  <text x="564" y="192" font-family="system-ui, sans-serif" font-size="13.5" font-weight="800" fill="#047857">${escXml(hLabel)}</text>

  <rect x="86" y="328" width="468" height="30" rx="8" fill="#ECFDF5" stroke="#10B981" stroke-width="1.4"/>
  <text x="320" y="348" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12.5" font-weight="800" fill="#065F46">
    Similar Triangles: x / ${escXml(bLabel)} = (${escXml(hLabel)} - y) / ${escXml(hLabel)}   |   Max Area = (1/2) · Triangle Area
  </text>
</svg>`;
}

/**
 * D08: Cycle-aware fallback schematic.
 * - For cyclic topics (water cycle, carbon cycle, etc.), draws a closed directed cycle with arrows.
 * - For general topics when textbook lookup is unavailable, explicitly labels it as a Concept Outline.
 */
function buildStructuredConceptSvg(title: string, labels: string[]): string {
  const cleanLabels = (
    labels.length > 0
      ? labels
      : ["Core Principle", "Key Formula", "Application", "Final Result"]
  ).slice(0, 6);

  const colors = [
    { bg: "#EFF6FF", border: "#3B82F6", text: "#1E3A8A" },
    { bg: "#FEF9C3", border: "#EAB308", text: "#854D0E" },
    { bg: "#ECFDF5", border: "#10B981", text: "#065F46" },
    { bg: "#F5F3FF", border: "#8B5CF6", text: "#5B21B6" },
    { bg: "#FFF1F2", border: "#F43F5E", text: "#9F1239" },
    { bg: "#ECFEFF", border: "#06B6D4", text: "#155E75" },
  ];

  const isCycleTopic =
    /\b(cycle|water\s+cycle|carbon\s+cycle|nitrogen\s+cycle|rock\s+cycle|life\s+cycle|krebs|calvin|cell\s+cycle)\b/i.test(
      title
    );

  if (isCycleTopic && cleanLabels.length >= 3) {
    const cx = 320;
    const cy = 205;
    const rx = 188;
    const ry = 104;
    const n = cleanLabels.length;

    const nodes = cleanLabels.map((lbl, idx) => {
      const ang = -Math.PI / 2 + (idx * 2 * Math.PI) / n;
      return {
        x: cx + rx * Math.cos(ang),
        y: cy + ry * Math.sin(ang),
        label: lbl.slice(0, 22),
        color: colors[idx % colors.length],
        idx,
      };
    });

    const arrowsSvg = nodes
      .map((from, i) => {
        const to = nodes[(i + 1) % n];
        const dx = to.x - from.x;
        const dy = to.y - from.y;
        const dist = Math.hypot(dx, dy) || 1;
        const ux = dx / dist;
        const uy = dy / dist;
        const padStart = 58;
        const padEnd = 62;
        const sx = from.x + ux * padStart;
        const sy = from.y + uy * padStart;
        const ex = to.x - ux * padEnd;
        const ey = to.y - uy * padEnd;
        return `<line x1="${sx.toFixed(1)}" y1="${sy.toFixed(1)}" x2="${ex.toFixed(1)}" y2="${ey.toFixed(1)}" stroke="#2563EB" stroke-width="2.4" marker-end="url(#arrCycle)"/>`;
      })
      .join("");

    const nodesSvg = nodes
      .map(
        (nd) => `
      <g>
        <rect x="${(nd.x - 76).toFixed(1)}" y="${(nd.y - 22).toFixed(1)}" width="152" height="44" rx="12" fill="${nd.color.bg}" stroke="${nd.color.border}" stroke-width="2"/>
        <text x="${nd.x.toFixed(1)}" y="${(nd.y + 5).toFixed(1)}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12.5" font-weight="800" fill="${nd.color.text}">${escXml(nd.label)}</text>
      </g>`
      )
      .join("");

    return `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 385" width="1280" height="770">
  <defs>
    <marker id="arrCycle" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="#2563EB"/>
    </marker>
  </defs>
  <rect width="640" height="385" rx="16" fill="#FFFFFF"/>
  <rect x="16" y="16" width="608" height="353" rx="14" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.4"/>
  <text x="320" y="44" text-anchor="middle" font-family="system-ui, sans-serif" font-size="15.5" font-weight="900" fill="#0F172A">
    ${escXml(title.slice(0, 48))}
  </text>
  <text x="320" y="62" text-anchor="middle" font-family="system-ui, sans-serif" font-size="10.5" font-weight="700" fill="#64748B">
    DIRECTED CYCLE SCHEMATIC (CONTINUOUS LOOP)
  </text>
  <ellipse cx="${cx}" cy="${cy}" rx="${rx - 22}" ry="${ry - 16}" fill="none" stroke="#CBD5E1" stroke-width="1.2" stroke-dasharray="5 5"/>
  ${arrowsSvg}
  ${nodesSvg}
  <text x="${cx}" y="${cy + 4}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11.5" font-weight="800" fill="#475569">Continuous Cycle</text>
</svg>`;
  }

  const outlineLabels = cleanLabels.slice(0, 5);
  const rows = outlineLabels
    .map((lbl, idx) => {
      const y = 84 + idx * 52;
      const c = colors[idx % colors.length];
      const connector =
        idx < outlineLabels.length - 1
          ? `<line x1="72" y1="${y + 40}" x2="72" y2="${y + 52}" stroke="#94A3B8" stroke-width="2"/>`
          : "";
      return `
      <g>
        <rect x="44" y="${y}" width="552" height="40" rx="11" fill="${c.bg}" stroke="${c.border}" stroke-width="1.8"/>
        <circle cx="72" cy="${y + 20}" r="11.5" fill="${c.border}"/>
        <text x="72" y="${y + 24}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11.5" font-weight="800" fill="#FFFFFF">${idx + 1}</text>
        <text x="96" y="${y + 25}" font-family="system-ui, sans-serif" font-size="13.5" font-weight="800" fill="${c.text}">${escXml(lbl.slice(0, 56))}</text>
        ${connector}
      </g>`;
    })
    .join("");

  return `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 380" width="1280" height="760">
  <rect width="640" height="380" rx="16" fill="#FFFFFF"/>
  <rect x="16" y="16" width="608" height="348" rx="14" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.4"/>
  <text x="320" y="46" text-anchor="middle" font-family="system-ui, sans-serif" font-size="15.5" font-weight="900" fill="#0F172A">
    ${escXml(title.slice(0, 50))}
  </text>
  <text x="320" y="65" text-anchor="middle" font-family="system-ui, sans-serif" font-size="10.5" font-weight="700" fill="#64748B">
    CONCEPT OUTLINE (TEXTBOOK DIAGRAM UNAVAILABLE)
  </text>
  ${rows}
</svg>`;
}

function tryBuildExactDiagramSvg(data: {
  topic: string;
  diagramTitle?: string | null;
  diagramPrompt?: string | null;
  labels?: string[];
}): { svg: string; model: string } | null {
  const combined = `${data.topic} ${data.diagramTitle ?? ""} ${data.diagramPrompt ?? ""}`;
  const title = data.diagramTitle || data.topic || "Concept Diagram";

  // Physics deterministic SVGs
  if (
    /\b(convex\s+lens|concave\s+lens|lens\s+formula|ray\s+diagram.*lens|image\s+formation.*lens)\b/i.test(
      combined
    )
  ) {
    return {
      svg: buildLensRaySvg(combined, title),
      model: "crackly-exact-optics-svg",
    };
  }
  if (
    /\b(capacitor|capacitance|resistor|resistors|ohm'?s\s+law|series.*battery|parallel.*battery|in\s+parallel|in\s+series)\b/i.test(
      combined
    ) &&
    /\b(ohm|Ω|resistor|capacitor|volt|battery|circuit|current|µf|uf|farad)\b/i.test(
      combined
    )
  ) {
    return {
      svg: buildCircuitSvg(combined, title),
      model: "crackly-exact-circuit-svg",
    };
  }
  if (
    /\b(projectile|trajectory|horizontal\s+range|time\s+of\s+flight)\b/i.test(
      combined
    )
  ) {
    return {
      svg: buildProjectileSvg(combined, title),
      model: "crackly-exact-projectile-svg",
    };
  }

  // Class 12 Math 3D & Geometry deterministic SVGs
  if (
    /\bskew\s+lines?\b/i.test(combined) ||
    (/\bshortest\s+distance\b/i.test(combined) &&
      /\b(lines?|vector|3d|three[-\s]?dimensional|cartesian)\b/i.test(
        combined
      ) &&
      !/\bparallel\b/i.test(combined))
  ) {
    return {
      svg: buildSkewLinesSvg(title),
      model: "crackly-exact-3d-skew-lines-svg",
    };
  }
  if (/\bparabola\b/i.test(combined) && /\brectangle\b/i.test(combined)) {
    return {
      svg: buildParabolaRectSvg(combined, title),
      model: "crackly-exact-parabola-rect-svg",
    };
  }
  if (/\bsemicircle\b/i.test(combined) && /\brectangle\b/i.test(combined)) {
    return {
      svg: buildSemicircleRectSvg(combined, title),
      model: "crackly-exact-semicircle-rect-svg",
    };
  }
  if (/\btriangle\b/i.test(combined) && /\brectangle\b/i.test(combined)) {
    return {
      svg: buildTriangleRectSvg(combined, title),
      model: "crackly-exact-triangle-rect-svg",
    };
  }
  if (
    /\bcylinder\b/i.test(combined) &&
    !/\b(cone|sphere|hemisphere)\b/i.test(combined)
  ) {
    return {
      svg: buildCylinderSvg(combined, title),
      model: "crackly-exact-cylinder-svg",
    };
  }
  if (
    /\bcone\b/i.test(combined) &&
    !/\b(cylinder|sphere|hemisphere)\b/i.test(combined)
  ) {
    return {
      svg: buildConeSvg(title),
      model: "crackly-exact-cone-svg",
    };
  }

  return null;
}

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { ok: false, message: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const parsed = DiagramRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, message: "Invalid diagram request parameters." },
      { status: 400 }
    );
  }

  // 1. Prefer deterministic exact Physics / Math Geometry SVG (<10ms)
  const exactSvg = tryBuildExactDiagramSvg(parsed.data);
  if (exactSvg) {
    return NextResponse.json({
      ok: true,
      model: exactSvg.model,
      mimeType: "image/svg+xml",
      imageDataUrl: svgToDataUrl(exactSvg.svg),
    });
  }

  // 2. Otherwise fetch verified free textbook diagram with strict 8s timeout cap
  const result = await withDiagramTimeout(
    fetchFreeTextbookDiagram(parsed.data),
    EXTERNAL_DIAGRAM_TIMEOUT_MS
  );
  if (result) {
    return NextResponse.json({
      ok: true,
      model: result.model,
      mimeType: result.mimeType,
      imageDataUrl: result.imageDataUrl,
    });
  }

  const fallbackSvg = buildStructuredConceptSvg(
    parsed.data.diagramTitle || parsed.data.topic,
    parsed.data.labels ?? []
  );

  return NextResponse.json({
    ok: true,
    model: "crackly-structured-diagram-svg",
    mimeType: "image/svg+xml",
    imageDataUrl: svgToDataUrl(fallbackSvg),
  });
}