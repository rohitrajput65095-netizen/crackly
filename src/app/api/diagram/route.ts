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

function formatResistance(ohms: number): string {
  if (!Number.isFinite(ohms) || ohms <= 0) return "0 Ω";
  if (ohms >= 1e6) return `${fmtNum(ohms / 1e6, 2)} MΩ`;
  if (ohms >= 1e3) return `${fmtNum(ohms / 1e3, 2)} kΩ`;
  if (ohms < 1) return `${fmtNum(ohms * 1e3, 2)} mΩ`;
  return `${fmtNum(ohms, 2)} Ω`;
}

function formatCurrent(amps: number): string {
  if (!Number.isFinite(amps)) return "∞";
  const abs = Math.abs(amps);
  if (abs === 0) return "0 A";
  if (abs >= 1) return `${fmtNum(amps, 2)} A`;
  if (abs >= 1e-3) return `${fmtNum(amps * 1e3, 2)} mA`;
  if (abs >= 1e-6) return `${fmtNum(amps * 1e6, 2)} µA`;
  return `${fmtNum(amps * 1e9, 2)} nA`;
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
    const m1 = -objH / fPx;
    const m2 = objH / (ox - objX);

    const interX = (axisY - objTipY + m1 * ox - m2 * ox) / (m1 - m2);
    const interY = axisY + m2 * (interX - ox);
    imgX = Math.max(76, Math.min(ox - 18, interX));
    imgTipY = Math.max(66, Math.min(axisY - 14, interY));

    const maxDxUp = Math.min(244, (objTipY - 54) / Math.abs(m1));
    ray1EndX = ox + maxDxUp;
    ray1EndY = objTipY + m1 * maxDxUp;
    virtualRay1BackX = f1X;
    virtualRay1BackY = axisY;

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
 * R01 + D01: Node-and-branch Series/Parallel Circuit SVG for Resistors & Capacitors.
 * - Canonical ohms calculation with strict SI prefix parsing (fixes "6 ohm" -> "6 MΩ" bug).
 * - Formats resistance (mΩ/Ω/kΩ/MΩ) and currents (nA/µA/mA/A) cleanly without rounding to 0 A.
 */
function buildCircuitSvg(text: string, title: string): string {
  const isCapacitor = /capacitor|capacitance|µf|uf|μf|farad/i.test(text);
  const hasParallel = /\bparallel\b/i.test(text);
  const hasSeries = /\bseries\b/i.test(text);
  const isParallel = hasParallel && !hasSeries;

  const unitRegex = isCapacitor
    ? /(\d+(?:\.\d+)?)\s*(µF|uF|μF|mF|nF|pF|F|microfarads?|millifarads?|nanofarads?|picofarads?|farads?)(?=$|[\s,.;:)\]])/gi
    : /(\d+(?:\.\d+)?)\s*(M\s*Ω|M\s*ohms?|megaohms?|k\s*Ω|k\s*ohms?|kiloohms?|m\s*Ω|milliohms?|ohms?|Ω)(?=$|[\s,.;:)\]])/gi;

  const parsedComps: Array<{
    val: number;
    unit: string;
    ohms: number;
    label: string;
  }> = [];

  for (const m of text.matchAll(unitRegex)) {
    const num = parseFloat(m[1]);
    if (!Number.isFinite(num) || num <= 0) continue;
    const rawExact = m[2].trim();
    const rawLower = rawExact.toLowerCase();

    let normUnit = "Ω";
    let ohms = num;

    if (isCapacitor) {
      if (/^p/i.test(rawLower)) normUnit = "pF";
      else if (/^n/i.test(rawLower)) normUnit = "nF";
      else if (/^milli|^mf$/i.test(rawLower)) normUnit = "mF";
      else if (/^[µμu]|^micro/i.test(rawLower)) normUnit = "µF";
      else normUnit = "F";
    } else {
      if (
        /^mega/i.test(rawLower) ||
        (rawExact[0] === "M" && /^M\s*(?:Ω|ohms?)$/i.test(rawExact))
      ) {
        normUnit = "MΩ";
        ohms = num * 1e6;
      } else if (/^k/i.test(rawLower)) {
        normUnit = "kΩ";
        ohms = num * 1e3;
      } else if (
        /^milli/i.test(rawLower) ||
        (rawExact[0] === "m" && /^m\s*(?:Ω|ohms?)$/i.test(rawExact))
      ) {
        normUnit = "mΩ";
        ohms = num * 1e-3;
      } else {
        normUnit = "Ω";
        ohms = num;
      }
    }

    parsedComps.push({
      val: num,
      unit: normUnit,
      ohms,
      label: `${fmtNum(num, 2)} ${normUnit}`,
    });
    if (parsedComps.length >= 3) break;
  }

  const comps =
    parsedComps.length >= 2
      ? parsedComps
      : isCapacitor
        ? [
            { val: 2, unit: "µF", ohms: 2, label: "2 µF" },
            { val: 3, unit: "µF", ohms: 3, label: "3 µF" },
          ]
        : [
            { val: 6, unit: "Ω", ohms: 6, label: "6 Ω" },
            { val: 3, unit: "Ω", ohms: 3, label: "3 Ω" },
          ];

  const voltMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:V|volts?)(?=$|[\s,.;:)\]])/i);
  const vVal = voltMatch
    ? Math.max(0.1, parseFloat(voltMatch[1]))
    : isCapacitor
      ? 100
      : 12;
  const vText = `${fmtNum(vVal, 1)} V`;

  const baseUnit = comps[0].unit;
  const symPrefix = isCapacitor ? "C" : "R";

  // Exact physics calculations in canonical units
  let eqVal = 0;
  let branchMetrics: string[] = [];
  let totalMetricLabel = "";
  let footerNote = "";

  if (!isCapacitor) {
    const ohmed = comps.map((c) => c.ohms);
    if (isParallel) {
      const invSum = ohmed.reduce((acc, r) => acc + 1 / r, 0);
      eqVal = 1 / invSum;
      const branchCurrents = ohmed.map((r) => vVal / r);
      const totalI = branchCurrents.reduce((a, b) => a + b, 0);
      branchMetrics = branchCurrents.map(
        (i, idx) => `I${idx + 1} = ${formatCurrent(i)}`
      );
      totalMetricLabel = `I = ${formatCurrent(totalI)}`;
      footerNote = `Parallel: Same V = ${vText} across each branch  |  Req = ${formatResistance(eqVal)}  |  Total I = ${formatCurrent(totalI)}`;
    } else {
      eqVal = ohmed.reduce((a, b) => a + b, 0);
      const totalI = vVal / eqVal;
      branchMetrics = ohmed.map(
        (r, idx) => `V${idx + 1} = ${fmtNum(totalI * r, 2)} V`
      );
      totalMetricLabel = `I = ${formatCurrent(totalI)}`;
      footerNote = `Series: Same current I = ${formatCurrent(totalI)} through each resistor  |  Req = ${formatResistance(eqVal)}`;
    }
  } else {
    const chargeUnit =
      baseUnit === "µF"
        ? "µC"
        : baseUnit === "mF"
          ? "mC"
          : baseUnit === "nF"
            ? "nC"
            : baseUnit === "pF"
              ? "pC"
              : "C";
    if (isParallel) {
      eqVal = comps.reduce((a, c) => a + c.val, 0);
      const totalQ = eqVal * vVal;
      branchMetrics = comps.map(
        (c, idx) => `Q${idx + 1} = ${fmtNum(c.val * vVal, 1)} ${chargeUnit}`
      );
      totalMetricLabel = `Q = ${fmtNum(totalQ, 1)} ${chargeUnit}`;
      footerNote = `Parallel: Same V = ${vText} on each branch  |  Ceq = ${fmtNum(eqVal, 2)} ${baseUnit}  |  Total Q = ${fmtNum(totalQ, 1)} ${chargeUnit}`;
    } else {
      const invSum = comps.reduce((acc, c) => acc + 1 / c.val, 0);
      eqVal = 1 / invSum;
      const totalQ = eqVal * vVal;
      branchMetrics = comps.map(
        (c, idx) => `V${idx + 1} = ${fmtNum(totalQ / c.val, 1)} V`
      );
      totalMetricLabel = `Q = ${fmtNum(totalQ, 1)} ${chargeUnit}`;
      footerNote = `Series: Same charge Q = ${fmtNum(totalQ, 1)} ${chargeUnit} on each capacitor  |  Ceq = ${fmtNum(eqVal, 2)} ${baseUnit}`;
    }
  }

  const drawComponent = (
    x: number,
    y: number,
    idx: number,
    valLabel: string,
    metric?: string
  ) => {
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
    const leftRail = 152;
    const rightRail = 516;
    const branchYs = comps.length === 2 ? [108, 198] : [92, 162, 232];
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
  const speed = speedMatch ? Math.max(1, parseFloat(speedMatch[1])) : 20;
  const g = gMatch ? Math.max(1, parseFloat(gMatch[1])) : 9.8;

  const rad = (angleDeg * Math.PI) / 180;
  const ux = speed * Math.cos(rad);
  const uy = speed * Math.sin(rad);
  const timeOfFlight = (2 * uy) / g;
  const range = (speed * speed * Math.sin(2 * rad)) / g;
  const maxHeight = (uy * uy) / (2 * g);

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

  const vecLen = 82;
  const vecEndX = originX + vecLen * Math.cos(rad);
  const vecEndY = groundY - vecLen * Math.sin(rad);

  const arcR = 34;
  const arcEndX = originX + arcR * Math.cos(rad);
  const arcEndY = groundY - arcR * Math.sin(rad);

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

/**
 * Force & Pressure SVG (Block on table + Sharp vs Blunt knife comparison).
 */
function buildPressureDiagramSvg(text: string, title: string): string {
  const fMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:N|newtons?)(?=$|[\s,.;:)\]])/i);
  const aMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:m²|m\^2|sq\.?\s*m)/i);
  const force = fMatch ? Math.max(0.1, parseFloat(fMatch[1])) : 20;
  const area = aMatch ? Math.max(0.0001, parseFloat(aMatch[1])) : 0.04;
  const pressure = force / area;

  return `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 375" width="1280" height="750">
  <defs>
    <marker id="arrForceDown" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="#DC2626"/>
    </marker>
  </defs>
  <rect width="640" height="375" rx="16" fill="#FFFFFF"/>
  <rect x="16" y="42" width="608" height="317" rx="12" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.2"/>

  <text x="24" y="28" font-family="system-ui, sans-serif" font-size="14" font-weight="800" fill="#0F172A">
    ${escXml(title.slice(0, 44).toUpperCase())} (P = F / A)
  </text>

  <!-- Left panel: Block resting on table -->
  <rect x="30" y="56" width="280" height="248" rx="10" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="1.2"/>
  <text x="170" y="76" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12" font-weight="800" fill="#1E3A8A">Force Over Contact Area</text>

  <line x1="170" y1="88" x2="170" y2="144" stroke="#DC2626" stroke-width="3.6" marker-end="url(#arrForceDown)"/>
  <text x="182" y="118" font-family="system-ui, sans-serif" font-size="12.5" font-weight="800" fill="#DC2626">F = ${fmtNum(force, 2)} N</text>

  <rect x="96" y="150" width="148" height="72" rx="6" fill="#DBEAFE" stroke="#1D4ED8" stroke-width="2.4"/>
  <text x="170" y="191" text-anchor="middle" font-family="system-ui, sans-serif" font-size="13" font-weight="800" fill="#1E3A8A">Solid Block</text>

  <rect x="96" y="220" width="148" height="8" fill="#F59E0B"/>
  <rect x="52" y="228" width="236" height="14" rx="3" fill="#94A3B8"/>
  <text x="170" y="260" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11.5" font-weight="800" fill="#B45309">Contact Area A = ${fmtNum(area, 4)} m²</text>
  <text x="170" y="286" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12.5" font-weight="900" fill="#059669">P = ${fmtNum(force, 2)} / ${fmtNum(area, 4)} = ${fmtNum(pressure, 1)} Pa</text>

  <!-- Right panel: Sharp vs Blunt comparison -->
  <rect x="330" y="56" width="280" height="248" rx="10" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="1.2"/>
  <text x="470" y="76" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12" font-weight="800" fill="#0F172A">Smaller Area → Higher Pressure</text>

  <polygon points="392,102 414,102 403,166" fill="#E2E8F0" stroke="#1D4ED8" stroke-width="2"/>
  <rect x="366" y="168" width="74" height="22" rx="4" fill="#DCFCE7" stroke="#16A34A" stroke-width="1.5"/>
  <text x="403" y="208" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11.5" font-weight="800" fill="#15803D">Sharp Edge</text>
  <text x="403" y="224" text-anchor="middle" font-family="system-ui, sans-serif" font-size="10.5" font-weight="700" fill="#334155">Tiny Area → High P</text>
  <text x="403" y="239" text-anchor="middle" font-family="system-ui, sans-serif" font-size="10.5" font-weight="700" fill="#15803D">Cuts easily</text>

  <polygon points="518,102 552,102 547,166 523,166" fill="#E2E8F0" stroke="#64748B" stroke-width="2"/>
  <rect x="498" y="168" width="74" height="22" rx="4" fill="#FEE2E2" stroke="#DC2626" stroke-width="1.5"/>
  <text x="535" y="208" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11.5" font-weight="800" fill="#B91C1C">Blunt Edge</text>
  <text x="535" y="224" text-anchor="middle" font-family="system-ui, sans-serif" font-size="10.5" font-weight="700" fill="#334155">Larger Area → Low P</text>
  <text x="535" y="239" text-anchor="middle" font-family="system-ui, sans-serif" font-size="10.5" font-weight="700" fill="#B91C1C">Harder to cut</text>

  <rect x="44" y="316" width="552" height="30" rx="8" fill="#FEF9C3" stroke="#EAB308" stroke-width="1.4"/>
  <text x="320" y="336" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11.8" font-weight="800" fill="#0F172A">
    Pressure P = F / A   |   Same Force F on smaller area A produces much larger Pressure P (1 Pa = 1 N/m²)
  </text>
</svg>`;
}

/**
 * R02: Verified Textbook-Grade Plant Cell vs Animal Cell Labeled Diagram SVG.
 */
function buildCellDiagramSvg(text: string, title: string): string {
  const onlyPlant =
    /\bplant\s+cell\b/i.test(text) && !/\banimal\s+cell\b/i.test(text);
  const onlyAnimal =
    /\banimal\s+cell\b/i.test(text) && !/\bplant\s+cell\b/i.test(text);

  const heading = onlyPlant
    ? "PLANT CELL — LABELED STRUCTURE"
    : onlyAnimal
      ? "ANIMAL CELL — LABELED STRUCTURE"
      : "PLANT CELL vs ANIMAL CELL — LABELED STRUCTURE";

  return `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 400" width="1280" height="800">
  <rect width="640" height="400" rx="16" fill="#FFFFFF"/>
  <rect x="14" y="40" width="612" height="344" rx="12" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.2"/>

  <text x="320" y="27" text-anchor="middle" font-family="system-ui, sans-serif" font-size="14" font-weight="800" fill="#0F172A">
    ${escXml(heading || title.toUpperCase())}
  </text>

  <!-- LEFT: PLANT CELL -->
  <rect x="24" y="52" width="292" height="278" rx="10" fill="#FFFFFF" stroke="#BBF7D0" stroke-width="1.5"/>
  <text x="170" y="72" text-anchor="middle" font-family="system-ui, sans-serif" font-size="13" font-weight="900" fill="#166534">Plant Cell</text>

  <polygon points="104,96 236,96 266,148 266,240 236,288 104,288 74,240 74,148" fill="#DCFCE7" stroke="#15803D" stroke-width="5"/>
  <polygon points="110,104 230,104 256,152 256,236 230,280 110,280 84,236 84,152" fill="#F0FDF4" stroke="#22C55E" stroke-width="2" stroke-dasharray="5 3"/>

  <path d="M 118 158 Q 172 138 222 162 Q 232 214 214 252 Q 168 266 120 248 Q 108 202 118 158 Z" fill="#DBEAFE" stroke="#2563EB" stroke-width="2"/>
  <text x="169" y="206" text-anchor="middle" font-family="system-ui, sans-serif" font-size="10.5" font-weight="800" fill="#1E40AF">Large Central</text>
  <text x="169" y="219" text-anchor="middle" font-family="system-ui, sans-serif" font-size="10.5" font-weight="800" fill="#1E40AF">Vacuole</text>

  <circle cx="122" cy="134" r="19" fill="#DDD6FE" stroke="#6D28D9" stroke-width="2.2"/>
  <circle cx="122" cy="134" r="6" fill="#5B21B6"/>

  <ellipse cx="222" cy="130" rx="16" ry="8" fill="#16A34A" stroke="#14532D" stroke-width="1.4"/>
  <line x1="214" y1="130" x2="230" y2="130" stroke="#DCFCE7" stroke-width="1.3"/>
  <ellipse cx="236" cy="248" rx="14" ry="7.5" fill="#16A34A" stroke="#14532D" stroke-width="1.4"/>

  <ellipse cx="106" cy="250" rx="14" ry="7" fill="#FDBA74" stroke="#C2410C" stroke-width="1.5"/>
  <path d="M 96 250 Q 102 246 106 250 Q 110 254 116 250" fill="none" stroke="#9A3412" stroke-width="1.2"/>

  <line x1="88" y1="108" x2="54" y2="94" stroke="#15803D" stroke-width="1.2"/>
  <text x="30" y="92" font-family="system-ui, sans-serif" font-size="9.5" font-weight="800" fill="#15803D">Cell Wall</text>

  <line x1="104" y1="134" x2="54" y2="134" stroke="#6D28D9" stroke-width="1.2"/>
  <text x="30" y="137" font-family="system-ui, sans-serif" font-size="9.5" font-weight="800" fill="#5B21B6">Nucleus</text>

  <line x1="238" y1="126" x2="262" y2="104" stroke="#14532D" stroke-width="1.2"/>
  <text x="310" y="102" text-anchor="end" font-family="system-ui, sans-serif" font-size="9.5" font-weight="800" fill="#14532D">Chloroplast</text>

  <line x1="256" y1="186" x2="278" y2="186" stroke="#16A34A" stroke-width="1.2"/>
  <text x="312" y="182" text-anchor="end" font-family="system-ui, sans-serif" font-size="9" font-weight="800" fill="#15803D">Cell</text>
  <text x="312" y="193" text-anchor="end" font-family="system-ui, sans-serif" font-size="9" font-weight="800" fill="#15803D">Membrane</text>

  <line x1="106" y1="257" x2="72" y2="298" stroke="#C2410C" stroke-width="1.2"/>
  <text x="32" y="312" font-family="system-ui, sans-serif" font-size="9.5" font-weight="800" fill="#9A3412">Mitochondria</text>

  <text x="242" y="312" text-anchor="middle" font-family="system-ui, sans-serif" font-size="9.5" font-weight="800" fill="#475569">Cytoplasm</text>
  <line x1="226" y1="298" x2="210" y2="270" stroke="#64748B" stroke-width="1.1"/>

  <!-- RIGHT: ANIMAL CELL -->
  <rect x="326" y="52" width="290" height="278" rx="10" fill="#FFFFFF" stroke="#BFDBFE" stroke-width="1.5"/>
  <text x="471" y="72" text-anchor="middle" font-family="system-ui, sans-serif" font-size="13" font-weight="900" fill="#1D4ED8">Animal Cell</text>

  <ellipse cx="471" cy="192" rx="92" ry="84" fill="#EFF6FF" stroke="#2563EB" stroke-width="3.2"/>
  <circle cx="471" cy="186" r="28" fill="#DDD6FE" stroke="#6D28D9" stroke-width="2.4"/>
  <circle cx="471" cy="186" r="9" fill="#5B21B6"/>
  <text x="471" y="226" text-anchor="middle" font-family="system-ui, sans-serif" font-size="10.5" font-weight="800" fill="#5B21B6">Nucleus</text>

  <ellipse cx="416" cy="156" rx="16" ry="7.5" fill="#FDBA74" stroke="#C2410C" stroke-width="1.5"/>
  <path d="M 406 156 Q 411 152 416 156 Q 421 160 426 156" fill="none" stroke="#9A3412" stroke-width="1.2"/>
  <ellipse cx="526" cy="218" rx="16" ry="7.5" fill="#FDBA74" stroke="#C2410C" stroke-width="1.5"/>
  <path d="M 516 218 Q 521 214 526 218 Q 531 222 536 218" fill="none" stroke="#9A3412" stroke-width="1.2"/>

  <circle cx="518" cy="144" r="11" fill="#BAE6FD" stroke="#0284C7" stroke-width="1.6"/>
  <circle cx="426" cy="236" r="9" fill="#BAE6FD" stroke="#0284C7" stroke-width="1.6"/>

  <line x1="398" y1="132" x2="364" y2="104" stroke="#2563EB" stroke-width="1.2"/>
  <text x="334" y="96" font-family="system-ui, sans-serif" font-size="9.5" font-weight="800" fill="#1D4ED8">Cell</text>
  <text x="334" y="107" font-family="system-ui, sans-serif" font-size="9.5" font-weight="800" fill="#1D4ED8">Membrane</text>

  <line x1="528" y1="138" x2="562" y2="114" stroke="#0284C7" stroke-width="1.2"/>
  <text x="608" y="106" text-anchor="end" font-family="system-ui, sans-serif" font-size="9.5" font-weight="800" fill="#0369A1">Small</text>
  <text x="608" y="117" text-anchor="end" font-family="system-ui, sans-serif" font-size="9.5" font-weight="800" fill="#0369A1">Vacuole</text>

  <line x1="540" y1="224" x2="568" y2="254" stroke="#C2410C" stroke-width="1.2"/>
  <text x="610" y="268" text-anchor="end" font-family="system-ui, sans-serif" font-size="9.5" font-weight="800" fill="#9A3412">Mitochondria</text>

  <line x1="408" y1="252" x2="378" y2="294" stroke="#64748B" stroke-width="1.2"/>
  <text x="338" y="308" font-family="system-ui, sans-serif" font-size="9.5" font-weight="800" fill="#475569">Cytoplasm</text>

  <text x="530" y="308" text-anchor="middle" font-family="system-ui, sans-serif" font-size="9.5" font-weight="700" fill="#DC2626">No Cell Wall / No Chloroplast</text>

  <rect x="28" y="340" width="584" height="34" rx="8" fill="#FEF9C3" stroke="#EAB308" stroke-width="1.4"/>
  <text x="320" y="361" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11.2" font-weight="800" fill="#0F172A">
    Plant Cell has Cell Wall, Chloroplasts &amp; Large Vacuole   |   Animal Cell has flexible Membrane &amp; Small Vacuoles
  </text>
</svg>`;
}

/**
 * R08: Verified Labeled Flowering Plant Parts SVG (Zero unlabeled numbers).
 */
function buildPlantPartsSvg(title: string): string {
  return `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 400" width="1280" height="800">
  <rect width="640" height="400" rx="16" fill="#FFFFFF"/>
  <rect x="16" y="40" width="608" height="344" rx="12" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.2"/>

  <text x="320" y="27" text-anchor="middle" font-family="system-ui, sans-serif" font-size="14" font-weight="800" fill="#0F172A">
    ${escXml((title || "PARTS OF A FLOWERING PLANT").slice(0, 48).toUpperCase())}
  </text>

  <rect x="28" y="266" width="584" height="72" rx="8" fill="#FEF3C7" stroke="#D97706" stroke-width="1.2"/>
  <line x1="28" y1="266" x2="612" y2="266" stroke="#92400E" stroke-width="2.4"/>
  <text x="58" y="284" font-family="system-ui, sans-serif" font-size="10.5" font-weight="800" fill="#92400E">SOIL LINE</text>

  <line x1="582" y1="74" x2="582" y2="258" stroke="#15803D" stroke-width="2"/>
  <text x="574" y="168" text-anchor="end" font-family="system-ui, sans-serif" font-size="10.5" font-weight="800" fill="#15803D">Shoot</text>
  <text x="574" y="182" text-anchor="end" font-family="system-ui, sans-serif" font-size="10.5" font-weight="800" fill="#15803D">System</text>

  <line x1="582" y1="272" x2="582" y2="332" stroke="#92400E" stroke-width="2"/>
  <text x="574" y="302" text-anchor="end" font-family="system-ui, sans-serif" font-size="10.5" font-weight="800" fill="#92400E">Root</text>
  <text x="574" y="316" text-anchor="end" font-family="system-ui, sans-serif" font-size="10.5" font-weight="800" fill="#92400E">System</text>

  <path d="M 320 266 L 320 110" stroke="#15803D" stroke-width="7" stroke-linecap="round"/>
  <path d="M 320 218 Q 280 202 248 188" fill="none" stroke="#15803D" stroke-width="3.6"/>
  <path d="M 320 190 Q 362 176 392 166" fill="none" stroke="#15803D" stroke-width="3.6"/>
  <path d="M 320 154 Q 286 140 264 128" fill="none" stroke="#15803D" stroke-width="3.2"/>

  <path d="M 248 188 Q 212 168 198 188 Q 214 208 248 188 Z" fill="#22C55E" stroke="#14532D" stroke-width="2"/>
  <line x1="246" y1="188" x2="206" y2="188" stroke="#14532D" stroke-width="1.2"/>

  <path d="M 392 166 Q 428 144 446 164 Q 428 186 392 166 Z" fill="#22C55E" stroke="#14532D" stroke-width="2"/>
  <line x1="394" y1="166" x2="436" y2="164" stroke="#14532D" stroke-width="1.2"/>

  <path d="M 320 232 Q 354 218 372 232 Q 354 248 320 232 Z" fill="#4ADE80" stroke="#14532D" stroke-width="1.8"/>

  <ellipse cx="260" cy="122" rx="9" ry="13" fill="#F472B6" stroke="#9D174D" stroke-width="1.8"/>
  <path d="M 252 128 Q 260 138 268 128" fill="#16A34A"/>

  <circle cx="364" cy="198" r="13" fill="#EF4444" stroke="#991B1B" stroke-width="2"/>
  <path d="M 358 186 L 364 190 L 370 186" fill="none" stroke="#15803D" stroke-width="2"/>

  <circle cx="320" cy="82" r="14" fill="#FDE047" stroke="#CA8A04" stroke-width="1.8"/>
  <circle cx="302" cy="96" r="14" fill="#FDE047" stroke="#CA8A04" stroke-width="1.8"/>
  <circle cx="338" cy="96" r="14" fill="#FDE047" stroke="#CA8A04" stroke-width="1.8"/>
  <circle cx="308" cy="112" r="13" fill="#FDE047" stroke="#CA8A04" stroke-width="1.8"/>
  <circle cx="332" cy="112" r="13" fill="#FDE047" stroke="#CA8A04" stroke-width="1.8"/>
  <circle cx="320" cy="98" r="11" fill="#EA580C" stroke="#9A3412" stroke-width="1.8"/>

  <path d="M 320 266 Q 318 302 320 330" fill="none" stroke="#92400E" stroke-width="4.5" stroke-linecap="round"/>
  <path d="M 320 278 Q 286 290 258 302" fill="none" stroke="#B45309" stroke-width="2.4"/>
  <path d="M 320 292 Q 292 310 274 326" fill="none" stroke="#B45309" stroke-width="2"/>
  <path d="M 320 282 Q 354 294 382 308" fill="none" stroke="#B45309" stroke-width="2.4"/>
  <path d="M 320 300 Q 348 314 366 328" fill="none" stroke="#B45309" stroke-width="2"/>

  <line x1="348" y1="90" x2="416" y2="76" stroke="#A16207" stroke-width="1.4"/>
  <text x="422" y="80" font-family="system-ui, sans-serif" font-size="11.5" font-weight="800" fill="#854D0E">Flower (Reproduction)</text>

  <line x1="250" y1="120" x2="188" y2="108" stroke="#9D174D" stroke-width="1.4"/>
  <text x="182" y="112" text-anchor="end" font-family="system-ui, sans-serif" font-size="11.5" font-weight="800" fill="#9D174D">Bud (Unopened Flower)</text>

  <line x1="198" y1="188" x2="152" y2="188" stroke="#15803D" stroke-width="1.4"/>
  <text x="146" y="192" text-anchor="end" font-family="system-ui, sans-serif" font-size="11.5" font-weight="800" fill="#14532D">Leaf (Photosynthesis)</text>

  <line x1="446" y1="164" x2="478" y2="144" stroke="#15803D" stroke-width="1.4"/>
  <text x="484" y="148" font-family="system-ui, sans-serif" font-size="11" font-weight="800" fill="#14532D">Leaf Blade</text>

  <line x1="378" y1="198" x2="432" y2="206" stroke="#991B1B" stroke-width="1.4"/>
  <text x="438" y="210" font-family="system-ui, sans-serif" font-size="11.5" font-weight="800" fill="#991B1B">Fruit (Protects Seeds)</text>

  <line x1="316" y1="242" x2="218" y2="242" stroke="#166534" stroke-width="1.4"/>
  <text x="212" y="246" text-anchor="end" font-family="system-ui, sans-serif" font-size="11.5" font-weight="800" fill="#166534">Stem (Water &amp; Support)</text>

  <line x1="258" y1="302" x2="198" y2="314" stroke="#92400E" stroke-width="1.4"/>
  <text x="192" y="318" text-anchor="end" font-family="system-ui, sans-serif" font-size="11.5" font-weight="800" fill="#92400E">Lateral Roots</text>

  <line x1="322" y1="322" x2="416" y2="322" stroke="#78350F" stroke-width="1.4"/>
  <text x="422" y="326" font-family="system-ui, sans-serif" font-size="11.5" font-weight="800" fill="#78350F">Taproot (Absorbs Water)</text>

  <rect x="44" y="346" width="552" height="28" rx="8" fill="#ECFDF5" stroke="#10B981" stroke-width="1.3"/>
  <text x="320" y="364" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" font-weight="800" fill="#065F46">
    Roots absorb water &amp; minerals  →  Stem transports them upward  →  Leaves make food  →  Flower forms fruit &amp; seeds
  </text>
</svg>`;
}

/**
 * R06 (Class 1 Primary Maths): Countable Visual Objects (Apples / Balls / Stars).
 */
function buildCountingObjectsSvg(text: string, title: string): string {
  const isSub = /\b(subtract|minus|take\s+away|left|remove|difference)\b|[-−]/i.test(
    text
  );
  const nums = Array.from(text.matchAll(/\b(\d{1,2})\b/g))
    .map((m) => parseInt(m[1], 10))
    .filter((n) => n >= 1 && n <= 10);

  let a = nums[0] ?? 2;
  let b = nums[1] ?? 3;
  if (/\bclass\s+1\b/i.test(text) && nums.length >= 3 && nums[0] === 1) {
    a = nums[1];
    b = nums[2];
  }
  a = Math.min(8, Math.max(1, a));
  b = Math.min(8, Math.max(1, b));
  if (isSub && b > a) [a, b] = [b, a];

  const total = isSub ? a - b : a + b;
  const objMatch = text.match(
    /\b(apples?|oranges?|balls?|stars?|candies?|mangoes?|marbles?)\b/i
  );
  const itemName = objMatch ? objMatch[1].toLowerCase() : "apples";
  const singular = itemName.endsWith("s") ? itemName.slice(0, -1) : itemName;

  const drawApple = (cx: number, cy: number, num: number, crossed = false) => `
    <g>
      <circle cx="${cx - 4}" cy="${cy}" r="13" fill="${crossed ? "#FCA5A5" : "#EF4444"}" stroke="#B91C1C" stroke-width="1.6"/>
      <circle cx="${cx + 4}" cy="${cy}" r="13" fill="${crossed ? "#FCA5A5" : "#EF4444"}" stroke="#B91C1C" stroke-width="1.6"/>
      <circle cx="${cx}" cy="${cy + 1}" r="11" fill="${crossed ? "#FCA5A5" : "#EF4444"}"/>
      <path d="M ${cx} ${cy - 12} Q ${cx + 2} ${cy - 20} ${cx + 6} ${cy - 22}" fill="none" stroke="#78350F" stroke-width="2.2" stroke-linecap="round"/>
      <ellipse cx="${cx + 8}" cy="${cy - 17}" rx="6" ry="3.2" transform="rotate(-22 ${cx + 8} ${cy - 17})" fill="#22C55E" stroke="#15803D" stroke-width="1"/>
      <circle cx="${cx - 6}" cy="${cy - 4}" r="2.5" fill="#FFFFFF" opacity="0.55"/>
      ${
        crossed
          ? `<line x1="${cx - 15}" y1="${cy - 15}" x2="${cx + 15}" y2="${cy + 15}" stroke="#7F1D1D" stroke-width="3"/>
             <line x1="${cx + 15}" y1="${cy - 15}" x2="${cx - 15}" y2="${cy + 15}" stroke="#7F1D1D" stroke-width="3"/>`
          : ""
      }
      <text x="${cx}" y="${cy + 27}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" font-weight="800" fill="#0F172A">${num}</text>
    </g>
  `;

  const renderGroup = (
    count: number,
    startX: number,
    boxW: number,
    startNum: number,
    crossedCount = 0
  ) => {
    const cols = Math.min(4, count);
    const rows = Math.ceil(count / cols);
    const gapX = cols > 1 ? Math.min(48, (boxW - 44) / (cols - 1)) : 0;
    const baseY = rows === 1 ? 158 : 132;
    let svg = "";
    for (let i = 0; i < count; i++) {
      const r = Math.floor(i / cols);
      const c = i % cols;
      const itemsInRow = r === rows - 1 ? count - r * cols : cols;
      const rowW = (itemsInRow - 1) * gapX;
      const cx = startX + boxW / 2 - rowW / 2 + c * gapX;
      const cy = baseY + r * 56;
      const crossed = crossedCount > 0 && i >= count - crossedCount;
      svg += drawApple(cx, cy, startNum + i, crossed);
    }
    return svg;
  };

  if (isSub) {
    return `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360" width="1280" height="720">
  <rect width="640" height="360" rx="16" fill="#FFFFFF"/>
  <rect x="16" y="40" width="608" height="304" rx="12" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.2"/>
  <text x="320" y="27" text-anchor="middle" font-family="system-ui, sans-serif" font-size="14.5" font-weight="900" fill="#0F172A">
    ${escXml(title.slice(0, 42).toUpperCase())} (${a} − ${b} = ${total})
  </text>

  <rect x="34" y="64" width="320" height="196" rx="12" fill="#FFFFFF" stroke="#93C5FD" stroke-width="1.8"/>
  <text x="194" y="86" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12.5" font-weight="800" fill="#1E3A8A">Start with ${a} ${itemName}, take away ${b}</text>
  ${renderGroup(a, 34, 320, 1, b)}

  <text x="382" y="168" text-anchor="middle" font-family="system-ui, sans-serif" font-size="28" font-weight="900" fill="#0F172A">=</text>

  <rect x="410" y="64" width="196" height="196" rx="12" fill="#ECFDF5" stroke="#10B981" stroke-width="2"/>
  <text x="508" y="86" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12.5" font-weight="800" fill="#065F46">${total} Left</text>
  ${total > 0 ? renderGroup(total, 410, 196, 1, 0) : `<text x="508" y="170" text-anchor="middle" font-family="system-ui, sans-serif" font-size="22" font-weight="900" fill="#065F46">0</text>`}

  <rect x="64" y="284" width="512" height="40" rx="10" fill="#FEF9C3" stroke="#EAB308" stroke-width="1.5"/>
  <text x="320" y="310" text-anchor="middle" font-family="system-ui, sans-serif" font-size="16" font-weight="900" fill="#0F172A">
    ${a} ${itemName} − ${b} ${itemName} = ${total} ${total === 1 ? singular : itemName}
  </text>
</svg>`;
  }

  return `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 365" width="1280" height="730">
  <rect width="640" height="365" rx="16" fill="#FFFFFF"/>
  <rect x="16" y="40" width="608" height="309" rx="12" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.2"/>

  <text x="320" y="27" text-anchor="middle" font-family="system-ui, sans-serif" font-size="14.5" font-weight="900" fill="#0F172A">
    COUNT &amp; ADD OBJECTS: ${a} + ${b} = ${total}
  </text>

  <rect x="28" y="64" width="166" height="198" rx="12" fill="#FFFFFF" stroke="#93C5FD" stroke-width="1.8"/>
  <text x="111" y="86" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12.5" font-weight="800" fill="#1E3A8A">${a} ${a === 1 ? singular : itemName}</text>
  ${renderGroup(a, 28, 166, 1)}

  <text x="212" y="168" text-anchor="middle" font-family="system-ui, sans-serif" font-size="28" font-weight="900" fill="#2563EB">+</text>

  <rect x="230" y="64" width="166" height="198" rx="12" fill="#FFFFFF" stroke="#93C5FD" stroke-width="1.8"/>
  <text x="313" y="86" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12.5" font-weight="800" fill="#1E3A8A">${b} ${b === 1 ? singular : itemName}</text>
  ${renderGroup(b, 230, 166, a + 1)}

  <text x="414" y="168" text-anchor="middle" font-family="system-ui, sans-serif" font-size="28" font-weight="900" fill="#0F172A">=</text>

  <rect x="432" y="64" width="180" height="198" rx="12" fill="#ECFDF5" stroke="#10B981" stroke-width="2"/>
  <text x="522" y="86" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12.5" font-weight="900" fill="#065F46">Total: ${total} ${itemName}</text>
  ${renderGroup(Math.min(12, total), 432, 180, 1)}

  <rect x="74" y="286" width="492" height="42" rx="10" fill="#FEF9C3" stroke="#EAB308" stroke-width="1.5"/>
  <text x="320" y="313" text-anchor="middle" font-family="system-ui, sans-serif" font-size="16" font-weight="900" fill="#0F172A">
    ${a} + ${b} = ${total}   (Count all together: 1 to ${total})
  </text>
</svg>`;
}

/**
 * R06 (Class 2 Primary Maths): Place-Value Tens Rods & Ones Cubes Regrouping SVG (e.g. 34 + 18 = 52).
 */
function buildPlaceValueRegroupingSvg(text: string): string {
  const addMatch = text.match(/\b(\d{2})\s*\+\s*(\d{2})\b/);
  const a = addMatch ? parseInt(addMatch[1], 10) : 34;
  const b = addMatch ? parseInt(addMatch[2], 10) : 18;

  const t1 = Math.floor(a / 10);
  const o1 = a % 10;
  const t2 = Math.floor(b / 10);
  const o2 = b % 10;

  const onesTotal = o1 + o2;
  const carry = Math.floor(onesTotal / 10);
  const onesFinal = onesTotal % 10;
  const tensFinal = t1 + t2 + carry;
  const sum = a + b;

  const drawTenRod = (
    x: number,
    y: number,
    fill = "#3B82F6",
    stroke = "#1D4ED8"
  ) => {
    let segs = "";
    for (let i = 1; i < 10; i++) {
      segs += `<line x1="${x}" y1="${y + i * 7}" x2="${x + 12}" y2="${y + i * 7}" stroke="${stroke}" stroke-width="0.7" opacity="0.65"/>`;
    }
    return `<rect x="${x}" y="${y}" width="12" height="70" rx="2" fill="${fill}" stroke="${stroke}" stroke-width="1.3"/>${segs}`;
  };

  const drawOneCube = (
    x: number,
    y: number,
    fill = "#F59E0B",
    stroke = "#B45309"
  ) =>
    `<rect x="${x}" y="${y}" width="11" height="11" rx="2" fill="${fill}" stroke="${stroke}" stroke-width="1.2"/>`;

  const renderTens = (
    count: number,
    startX: number,
    y: number,
    fill = "#3B82F6",
    stroke = "#1D4ED8"
  ) => {
    let s = "";
    const capped = Math.min(9, count);
    for (let i = 0; i < capped; i++) {
      s += drawTenRod(startX + i * 16, y, fill, stroke);
    }
    return s;
  };

  const renderOnes = (count: number, startX: number, y: number) => {
    let s = "";
    for (let i = 0; i < count; i++) {
      const col = i % 5;
      const row = Math.floor(i / 5);
      s += drawOneCube(startX + col * 15, y + row * 15);
    }
    return s;
  };

  return `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 395" width="1280" height="790">
  <defs>
    <marker id="arrCarry" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="#059669"/>
    </marker>
  </defs>
  <rect width="640" height="395" rx="16" fill="#FFFFFF"/>
  <rect x="16" y="40" width="608" height="339" rx="12" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.2"/>

  <text x="320" y="27" text-anchor="middle" font-family="system-ui, sans-serif" font-size="14.5" font-weight="900" fill="#0F172A">
    PLACE VALUE BLOCKS &amp; REGROUPING: ${a} + ${b} = ${sum}
  </text>

  <rect x="28" y="54" width="276" height="114" rx="10" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.3"/>
  <text x="42" y="74" font-family="system-ui, sans-serif" font-size="12.5" font-weight="900" fill="#1E3A8A">${a} = ${t1} Tens + ${o1} Ones</text>
  ${renderTens(t1, 42, 84)}
  ${renderOnes(o1, 194, 92)}

  <rect x="28" y="180" width="276" height="114" rx="10" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.3"/>
  <text x="42" y="200" font-family="system-ui, sans-serif" font-size="12.5" font-weight="900" fill="#1E3A8A">+ ${b} = ${t2} Tens + ${o2} Ones</text>
  ${renderTens(t2, 42, 210)}
  ${renderOnes(o2, 194, 218)}

  <line x1="308" y1="176" x2="342" y2="176" stroke="#059669" stroke-width="3" marker-end="url(#arrCarry)"/>

  <rect x="352" y="54" width="260" height="240" rx="12" fill="#ECFDF5" stroke="#10B981" stroke-width="2"/>
  <text x="482" y="78" text-anchor="middle" font-family="system-ui, sans-serif" font-size="13.5" font-weight="900" fill="#065F46">
    Sum = ${sum} (${tensFinal} Tens + ${onesFinal} Ones)
  </text>

  ${
    carry > 0
      ? `<rect x="366" y="88" width="232" height="36" rx="8" fill="#FEF9C3" stroke="#EAB308" stroke-width="1.3"/>
         <text x="482" y="103" text-anchor="middle" font-family="system-ui, sans-serif" font-size="10.5" font-weight="800" fill="#854D0E">Regroup Ones: ${o1} + ${o2} = ${onesTotal}</text>
         <text x="482" y="118" text-anchor="middle" font-family="system-ui, sans-serif" font-size="10.5" font-weight="800" fill="#047857">10 Ones → +1 Ten rod, ${onesFinal} Ones left</text>`
      : `<text x="482" y="108" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="#047857">Ones: ${o1} + ${o2} = ${onesTotal} (No carry needed)</text>`
  }

  <text x="424" y="146" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" font-weight="800" fill="#1D4ED8">Tens (${tensFinal})</text>
  ${renderTens(t1 + t2, 368, 156, "#3B82F6", "#1D4ED8")}
  ${carry > 0 ? renderTens(carry, 368 + (t1 + t2) * 16, 156, "#10B981", "#047857") : ""}

  <text x="562" y="146" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" font-weight="800" fill="#B45309">Ones (${onesFinal})</text>
  ${renderOnes(onesFinal, 524, 166)}

  <text x="482" y="274" text-anchor="middle" font-family="system-ui, sans-serif" font-size="18" font-weight="900" fill="#065F46">
    ${tensFinal * 10} + ${onesFinal} = ${sum}
  </text>

  <rect x="34" y="314" width="572" height="50" rx="9" fill="#EFF6FF" stroke="#93C5FD" stroke-width="1.3"/>
  <text x="320" y="335" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11.5" font-weight="800" fill="#1E3A8A">
    Blue Bar = 1 Ten (10 cubes)   |   Green Bar = Regrouped Ten (10 Ones carried)   |   Yellow Cube = 1 One
  </text>
  <text x="320" y="354" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11.5" font-weight="800" fill="#0F172A">
    Check: ${t1} Tens + ${t2} Tens${carry > 0 ? ` + ${carry} Carried Ten` : ""} = ${tensFinal} Tens (${tensFinal * 10}), plus ${onesFinal} Ones = ${sum}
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

  // 1. Physics deterministic SVGs (Optics, Circuits R01, Projectile D06, Force & Pressure)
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
    (/\b(ohm|ohms|kohm|mohm|resistor|resistors|capacitor|capacitors|volt|volts|battery|circuit|current|farad)\b/i.test(
      combined
    ) ||
      /Ω|µF|μF/i.test(combined))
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
  if (
    /\bpressure\b/i.test(combined) &&
    /\b(force|contact\s+area|knife|sharp|blunt|pascal|block|table|thrust)\b/i.test(
      combined
    ) &&
    !/\b(osmotic|vapour|vapor|blood\s+pressure|atmospheric|barometer)\b/i.test(
      combined
    )
  ) {
    return {
      svg: buildPressureDiagramSvg(combined, title),
      model: "crackly-exact-pressure-svg",
    };
  }

  // 2. Biology deterministic SVGs: Plant/Animal Cell (R02) & Flowering Plant Parts (R08)
  if (
    /\b(plant\s+cell|animal\s+cell|cell\s*[—–-]\s*structure|cell\s+structure|cell\s+organelles?|eukaryotic\s+cell)\b/i.test(
      combined
    ) &&
    !/\b(galvanic|voltaic|electrochemical|daniel|fuel|solar|dry\s+cell|battery|emf|electrode|nernst)\b/i.test(
      combined
    )
  ) {
    return {
      svg: buildCellDiagramSvg(combined, title),
      model: "crackly-exact-cell-svg",
    };
  }
  if (
    /\b(parts\s+of\s+(?:a\s+)?(?:flowering\s+)?plant|getting\s+to\s+know\s+plants|roots?,?\s+stems?,?\s+leaves?|flowering\s+plant)\b/i.test(
      combined
    ) &&
    !/\b(plant\s+cell|power\s+plant|nuclear\s+plant)\b/i.test(combined)
  ) {
    return {
      svg: buildPlantPartsSvg(title),
      model: "crackly-exact-plant-parts-svg",
    };
  }

  // 3. Primary Maths deterministic SVGs: Place-Value Regrouping & Countable Objects (R06)
  if (
    /\b(place\s+value|tens\s+and\s+ones|regroup|regrouping|carry\s+over|base[-\s]?ten\s+blocks?)\b/i.test(
      combined
    ) &&
    /\b\d{2}\s*\+\s*\d{2}\b/.test(combined)
  ) {
    return {
      svg: buildPlaceValueRegroupingSvg(combined),
      model: "crackly-exact-place-value-svg",
    };
  }
  if (
    /\b(apples?|oranges?|balls?|stars?|candies?|mangoes?|marbles?)\b/i.test(
      combined
    ) &&
    /\b(add|addition|plus|and|count|pictures?|subtract|minus|take\s+away)\b|[+−-]/i.test(
      combined
    ) &&
    /\b[1-9]\b/.test(combined)
  ) {
    return {
      svg: buildCountingObjectsSvg(combined, title),
      model: "crackly-exact-counting-svg",
    };
  }

  // 4. Class 12 Math 3D & Geometry deterministic SVGs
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

  // 1. Prefer deterministic exact Physics / Biology / Primary & Senior Maths SVG (<10ms)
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