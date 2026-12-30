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

function buildLensRaySvg(text: string, title: string): string {
  const isConcave = /\bconcave\s+lens\b/i.test(text);

  const fMatch =
    text.match(/focal\s+length\s*(?:of|=|is)?\s*[+-]?(\d+(?:\.\d+)?)/i) ??
    text.match(/\bf\s*=\s*[+-]?(\d+(?:\.\d+)?)/i);
  const uMatch =
    text.match(
      /(?:at\s+a\s+distance\s+of|distance\s+of|placed\s+at)\s*[+-]?(\d+(?:\.\d+)?)/i
    ) ?? text.match(/\bu\s*=\s*-?(\d+(?:\.\d+)?)/i);
  const hMatch =
    text.match(/height\s*(?:of|=|is)?\s*(\d+(?:\.\d+)?)/i) ??
    text.match(/\bh\s*=\s*(\d+(?:\.\d+)?)/i);

  const fAbs = fMatch ? Math.max(1, parseFloat(fMatch[1])) : 15;
  const f = isConcave ? -fAbs : fAbs;
  let uAbs = uMatch ? Math.max(1, parseFloat(uMatch[1])) : fAbs * 2;
  if (!uMatch) {
    if (/beyond\s+2f/i.test(text)) uAbs = fAbs * 2.5;
    else if (/between\s+f.*2f/i.test(text)) uAbs = fAbs * 1.5;
    else if (/between\s+f.*o|inside\s+f/i.test(text)) uAbs = fAbs * 0.65;
  }
  const h = hMatch ? parseFloat(hMatch[1]) : 5;

  const u = -uAbs;
  const nearFocus = !isConcave && Math.abs(uAbs - fAbs) < 0.05 * fAbs;
  const v = nearFocus ? Infinity : (f * u) / (u + f);
  const m = nearFocus ? Infinity : v / u;
  const hPrime = nearFocus ? Infinity : m * h;

  const ox = 320;
  const axisY = 195;
  const uRatio = uAbs / fAbs;
  const vRatio = Number.isFinite(v) ? Math.abs(v) / fAbs : 2.5;
  const maxRatio = Math.max(2.15, uRatio, Math.min(3.4, vRatio));
  const fPx = Math.max(52, Math.min(86, 225 / maxRatio));

  const objX = ox - uRatio * fPx;
  const objH = 68;
  const objTipY = axisY - objH;

  const isVirtual = !nearFocus && v < 0;
  const imgX = nearFocus ? 595 : ox + (v / fAbs) * fPx;
  const rawImgTipY = nearFocus ? axisY : axisY - m * objH;
  const imgTipY = Math.max(56, Math.min(312, rawImgTipY));

  const f1X = ox - fPx;
  const f2X = ox + fPx;
  const twoF1X = ox - 2 * fPx;
  const twoF2X = ox + 2 * fPx;

  const natureText = nearFocus
    ? "IMAGE AT INFINITY (Parallel Rays)"
    : isVirtual
      ? `VIRTUAL, ERECT (m = +${Math.abs(m).toFixed(2)})`
      : Math.abs(Math.abs(m) - 1) < 0.05
        ? `REAL, INVERTED, SAME SIZE (m = -1)`
        : Math.abs(m) < 1
          ? `REAL, INVERTED, DIMINISHED (m = ${m.toFixed(2)})`
          : `REAL, INVERTED, ENLARGED (m = ${m.toFixed(2)})`;

  const vLabel = nearFocus
    ? "v = ∞"
    : `v = ${v > 0 ? "+" : ""}${Number(v.toFixed(1))} cm`;
  const hPrimeLabel = nearFocus
    ? ""
    : `h' = ${hPrime > 0 ? "+" : ""}${Number(hPrime.toFixed(1))} cm`;

  const ray1EndX = isConcave
    ? 560
    : nearFocus
      ? 575
      : isVirtual
        ? 545
        : Math.min(595, imgX + 36);
  const ray1Slope = isConcave
    ? (objTipY - axisY) / fPx
    : (axisY - objTipY) / fPx;
  const ray1EndY = objTipY + ray1Slope * (ray1EndX - ox);

  const ray2Slope = (axisY - objTipY) / (ox - objX);
  const ray2EndX = nearFocus
    ? 575
    : isVirtual
      ? 545
      : Math.min(595, imgX + 36);
  const ray2EndY = axisY + ray2Slope * (ray2EndX - ox);

  const lensPath = isConcave
    ? `M ${ox - 16} 58 Q ${ox - 2} ${axisY} ${ox - 16} 332 L ${ox + 16} 332 Q ${ox + 2} ${axisY} ${ox + 16} 58 Z`
    : `M ${ox} 56 Q ${ox + 28} ${axisY} ${ox} 334 Q ${ox - 28} ${axisY} ${ox} 56 Z`;

  return `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 385" width="1280" height="770">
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

  <rect width="640" height="385" rx="16" fill="#FFFFFF"/>
  <rect x="16" y="42" width="608" height="325" rx="12" fill="url(#grid)" stroke="#CBD5E1" stroke-width="1.2"/>

  <text x="20" y="28" font-family="system-ui, -apple-system, sans-serif" font-size="14" font-weight="800" fill="#0F172A">
    ${escXml(title.toUpperCase())} (u = -${uAbs} cm, f = ${f > 0 ? "+" : ""}${f} cm)
  </text>

  <line x1="28" y1="${axisY}" x2="612" y2="${axisY}" stroke="#475569" stroke-width="1.8"/>
  <line x1="${ox}" y1="48" x2="${ox}" y2="342" stroke="#64748B" stroke-width="1.2" stroke-dasharray="5 5"/>

  <path d="${lensPath}" fill="url(#lensFill)" stroke="#1D4ED8" stroke-width="2.2"/>
  <text x="${ox}" y="53" text-anchor="middle" font-family="system-ui, sans-serif" font-size="13" font-weight="800" fill="#0F172A">
    ${isConcave ? "Concave Lens" : "Convex Lens"}
  </text>

  ${[
    { x: twoF1X, label: "2F₁", sub: `(-${2 * fAbs} cm)` },
    { x: f1X, label: "F₁", sub: `(-${fAbs} cm)` },
    { x: ox, label: "O", sub: "(0)" },
    { x: f2X, label: "F₂", sub: `(+${fAbs} cm)` },
    { x: twoF2X, label: "2F₂", sub: `(+${2 * fAbs} cm)` },
  ]
    .map(
      (pt) => `
    <circle cx="${pt.x}" cy="${axisY}" r="4" fill="#0F172A"/>
    <text x="${pt.x}" y="${axisY + 20}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="13" font-weight="800" fill="#0F172A">${pt.label}</text>
    <text x="${pt.x}" y="${axisY + 34}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="10.5" font-weight="600" fill="#475569">${pt.sub}</text>
  `
    )
    .join("")}

  <line x1="${objX}" y1="${objTipY}" x2="${ox}" y2="${objTipY}" stroke="#2563EB" stroke-width="2.8" marker-end="url(#arrowBlue)"/>
  <line x1="${ox}" y1="${objTipY}" x2="${ray1EndX}" y2="${ray1EndY}" stroke="#2563EB" stroke-width="2.8" marker-end="url(#arrowBlue)"/>
  <line x1="${objX}" y1="${objTipY}" x2="${ray2EndX}" y2="${ray2EndY}" stroke="#EA580C" stroke-width="2.5" marker-end="url(#arrowOrange)"/>

  ${
    isVirtual
      ? `
  <line x1="${ox}" y1="${objTipY}" x2="${imgX}" y2="${imgTipY}" stroke="#2563EB" stroke-width="2" stroke-dasharray="6 4"/>
  <line x1="${objX}" y1="${objTipY}" x2="${imgX}" y2="${imgTipY}" stroke="#EA580C" stroke-width="2" stroke-dasharray="6 4"/>
  `
      : ""
  }

  <line x1="${objX}" y1="${axisY}" x2="${objX}" y2="${objTipY + 8}" stroke="#1D4ED8" stroke-width="6" stroke-linecap="round"/>
  <polygon points="${objX},${objTipY - 2} ${objX - 9},${objTipY + 14} ${objX + 9},${objTipY + 14}" fill="#1D4ED8"/>
  <text x="${objX}" y="${objTipY - 22}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="13.5" font-weight="800" fill="#1E3A8A">Object AB</text>
  <text x="${objX}" y="${objTipY - 7}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11.5" font-weight="700" fill="#334155">(h = ${h} cm)</text>

  ${
    !nearFocus
      ? `
  <line x1="${imgX}" y1="${axisY}" x2="${imgX}" y2="${imgTipY + (isVirtual ? 8 : -8)}" stroke="${isVirtual ? "#7C3AED" : "#DC2626"}" stroke-width="6" stroke-dasharray="${isVirtual ? "6 4" : "none"}" stroke-linecap="round"/>
  ${
    isVirtual
      ? `<polygon points="${imgX},${imgTipY - 2} ${imgX - 9},${imgTipY + 14} ${imgX + 9},${imgTipY + 14}" fill="#7C3AED"/>`
      : `<polygon points="${imgX},${imgTipY + 2} ${imgX - 9},${imgTipY - 14} ${imgX + 9},${imgTipY - 14}" fill="#DC2626"/>`
  }
  <text x="${Math.min(565, Math.max(95, imgX))}" y="${isVirtual ? Math.max(66, imgTipY - 12) : Math.min(346, imgTipY + 19)}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="13" font-weight="800" fill="${isVirtual ? "#6D28D9" : "#B91C1C"}">Image A'B'</text>
  <text x="${Math.min(565, Math.max(95, imgX))}" y="${isVirtual ? Math.max(80, imgTipY + 2) : Math.min(360, imgTipY + 33)}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11.5" font-weight="700" fill="#334155">(${escXml(hPrimeLabel)})</text>
  `
      : ""
  }

  <rect x="366" y="56" width="244" height="54" rx="10" fill="#FEF9C3" stroke="#EAB308" stroke-width="1.6"/>
  <text x="488" y="77" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11.5" font-weight="800" fill="#854D0E">${escXml(natureText)}</text>
  <text x="488" y="96" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12" font-weight="800" fill="#0F172A">u = -${uAbs} cm   |   ${escXml(vLabel)}</text>

  <line x1="${objX}" y1="348" x2="${ox - 4}" y2="348" stroke="#0F172A" stroke-width="1.6"/>
  <text x="${(objX + ox) / 2}" y="343" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11.5" font-weight="800" fill="#0F172A">u = -${uAbs} cm</text>
  ${
    !nearFocus && !isVirtual
      ? `
  <line x1="${ox + 4}" y1="348" x2="${imgX}" y2="348" stroke="#0F172A" stroke-width="1.6"/>
  <text x="${(ox + imgX) / 2}" y="343" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11.5" font-weight="800" fill="#0F172A">${escXml(vLabel)}</text>
  `
      : ""
  }
</svg>`;
}

function buildCircuitSvg(text: string, title: string): string {
  const isCapacitor = /capacitor|capacitance|µf|uf|farad/i.test(text);
  const isParallel = /\bparallel\b/i.test(text) && !/\bseries\b/i.test(text);
  const vals = Array.from(
    text.matchAll(/(\d+(?:\.\d+)?)\s*(?:µf|uf|mf|pf|ohm|Ω|kΩ)/gi)
  )
    .map((m) => m[0])
    .slice(0, 3);
  const voltMatch = text.match(/(\d+(?:\.\d+)?)\s*v(?:olt)?\b/i);
  const vText = voltMatch ? `${voltMatch[1]} V` : "100 V";
  const compVals =
    vals.length >= 2
      ? vals
      : isCapacitor
        ? ["2 µF", "3 µF", "6 µF"]
        : ["4 Ω", "6 Ω", "12 Ω"];

  const compSymbol = (x: number, y: number, label: string, sub: string) =>
    isCapacitor
      ? `
      <line x1="${x - 8}" y1="${y - 22}" x2="${x - 8}" y2="${y + 22}" stroke="#1D4ED8" stroke-width="4"/>
      <line x1="${x + 8}" y1="${y - 22}" x2="${x + 8}" y2="${y + 22}" stroke="#1D4ED8" stroke-width="4"/>
      <text x="${x}" y="${y - 30}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="13" font-weight="800" fill="#0F172A">${escXml(label)}</text>
      <text x="${x}" y="${y + 40}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12" font-weight="700" fill="#1D4ED8">${escXml(sub)}</text>
    `
      : `
      <polyline points="${x - 28},${y} ${x - 20},${y - 12} ${x - 10},${y + 12} ${x},${y - 12} ${x + 10},${y + 12} ${x + 20},${y - 12} ${x + 28},${y}" fill="none" stroke="#1D4ED8" stroke-width="3"/>
      <text x="${x}" y="${y - 22}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="13" font-weight="800" fill="#0F172A">${escXml(label)}</text>
      <text x="${x}" y="${y + 30}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12" font-weight="700" fill="#1D4ED8">${escXml(sub)}</text>
    `;

  const xs = compVals.length === 2 ? [230, 410] : [180, 320, 460];
  const symPrefix = isCapacitor ? "C" : "R";

  return `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 350" width="1280" height="700">
  <rect width="640" height="350" rx="16" fill="#FFFFFF"/>
  <rect x="16" y="42" width="608" height="292" rx="12" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.2"/>
  <text x="24" y="28" font-family="system-ui, sans-serif" font-size="14" font-weight="800" fill="#0F172A">
    ${escXml(title.toUpperCase())} (${isParallel ? "PARALLEL" : "SERIES"} CIRCUIT)
  </text>

  <path d="M 100 120 L 540 120 L 540 270 L 340 270 M 300 270 L 100 270 L 100 120" fill="none" stroke="#0F172A" stroke-width="2.8"/>

  ${xs.map((x) => `<rect x="${x - 30}" y="95" width="60" height="50" fill="#F8FAFC"/>`).join("")}

  ${xs
    .map((x, i) =>
      compSymbol(x, 120, `${symPrefix}${i + 1}`, compVals[i] ?? "")
    )
    .join("")}

  <line x1="305" y1="248" x2="305" y2="292" stroke="#DC2626" stroke-width="4.5"/>
  <line x1="322" y1="258" x2="322" y2="282" stroke="#0F172A" stroke-width="3.5"/>
  <text x="290" y="254" font-family="system-ui, sans-serif" font-size="14" font-weight="900" fill="#DC2626">+</text>
  <text x="330" y="254" font-family="system-ui, sans-serif" font-size="14" font-weight="900" fill="#0F172A">-</text>
  <rect x="255" y="298" width="130" height="26" rx="8" fill="#FEF9C3" stroke="#EAB308" stroke-width="1.4"/>
  <text x="320" y="316" text-anchor="middle" font-family="system-ui, sans-serif" font-size="13" font-weight="800" fill="#0F172A">Battery V = ${escXml(vText)}</text>

  <text x="320" y="196" text-anchor="middle" font-family="system-ui, sans-serif" font-size="13" font-weight="800" fill="#059669">
    ${isCapacitor ? "Same charge Q flows through every capacitor in series" : "Same current I flows through every resistor in series"}
  </text>
</svg>`;
}

function buildProjectileSvg(text: string, title: string): string {
  const angleMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:°|deg|degree)/i);
  const speedMatch = text.match(/(\d+(?:\.\d+)?)\s*m\/s/i);
  const angle = angleMatch ? angleMatch[1] : "37";
  const speed = speedMatch ? speedMatch[1] : "50";

  return `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360" width="1280" height="720">
  <defs>
    <marker id="arrRed" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="#DC2626"/>
    </marker>
  </defs>
  <rect width="640" height="360" rx="16" fill="#FFFFFF"/>
  <rect x="16" y="42" width="608" height="302" rx="12" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.2"/>
  <text x="24" y="28" font-family="system-ui, sans-serif" font-size="14" font-weight="800" fill="#0F172A">
    ${escXml(title.toUpperCase())} (u = ${speed} m/s, θ = ${angle}°)
  </text>

  <line x1="65" y1="290" x2="585" y2="290" stroke="#0F172A" stroke-width="2.2"/>
  <line x1="65" y1="290" x2="65" y2="72" stroke="#0F172A" stroke-width="2.2"/>
  <text x="580" y="312" font-family="system-ui, sans-serif" font-size="13" font-weight="800" fill="#0F172A">X (Range R)</text>
  <text x="48" y="82" font-family="system-ui, sans-serif" font-size="13" font-weight="800" fill="#0F172A">Y</text>

  <path d="M 65 290 Q 315 -20 565 290" fill="none" stroke="#2563EB" stroke-width="3.4" stroke-dasharray="8 5"/>

  <line x1="65" y1="290" x2="175" y2="175" stroke="#DC2626" stroke-width="3.4" marker-end="url(#arrRed)"/>
  <text x="155" y="168" font-family="system-ui, sans-serif" font-size="13.5" font-weight="800" fill="#DC2626">u = ${speed} m/s</text>
  <text x="115" y="278" font-family="system-ui, sans-serif" font-size="13" font-weight="800" fill="#0F172A">θ = ${angle}°</text>

  <line x1="315" y1="135" x2="315" y2="290" stroke="#059669" stroke-width="2.2" stroke-dasharray="5 4"/>
  <circle cx="315" cy="135" r="6" fill="#059669"/>
  <rect x="242" y="84" width="146" height="40" rx="8" fill="#ECFDF5" stroke="#10B981" stroke-width="1.5"/>
  <text x="315" y="102" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12" font-weight="800" fill="#065F46">Max Height (H)</text>
  <text x="315" y="117" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="#047857">v_y = 0 at top!</text>

  <rect x="245" y="302" width="140" height="28" rx="8" fill="#FEF9C3" stroke="#EAB308" stroke-width="1.4"/>
  <text x="315" y="320" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12.5" font-weight="800" fill="#0F172A">Horizontal Range R</text>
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
  const aStr = Number.isInteger(aVal) ? String(aVal) : aVal.toFixed(1);
  const bPrefix =
    bVal === 1 ? "" : Number.isInteger(bVal) ? String(bVal) : bVal.toFixed(1);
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
    : `√${Number.isInteger(aVal / bVal) ? aVal / bVal : (aVal / bVal).toFixed(1)}`;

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

function buildStructuredConceptSvg(title: string, labels: string[]): string {
  const cleanLabels = (
    labels.length > 0
      ? labels
      : ["Core Principle", "Key Formula", "Application", "Final Result"]
  ).slice(0, 5);
  const colors = [
    { bg: "#EFF6FF", border: "#3B82F6", text: "#1E3A8A" },
    { bg: "#FEF9C3", border: "#EAB308", text: "#854D0E" },
    { bg: "#ECFDF5", border: "#10B981", text: "#065F46" },
    { bg: "#F5F3FF", border: "#8B5CF6", text: "#5B21B6" },
    { bg: "#FFF1F2", border: "#F43F5E", text: "#9F1239" },
  ];

  const rows = cleanLabels
    .map((lbl, idx) => {
      const y = 78 + idx * 54;
      const c = colors[idx % colors.length];
      return `
      <g>
        <rect x="44" y="${y}" width="552" height="42" rx="12" fill="${c.bg}" stroke="${c.border}" stroke-width="1.8"/>
        <circle cx="72" cy="${y + 21}" r="12" fill="${c.border}"/>
        <text x="72" y="${y + 25}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12" font-weight="800" fill="#FFFFFF">${idx + 1}</text>
        <text x="98" y="${y + 26}" font-family="system-ui, sans-serif" font-size="14" font-weight="800" fill="${c.text}">${escXml(lbl.slice(0, 56))}</text>
      </g>`;
    })
    .join("");

  return `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 370" width="1280" height="740">
  <rect width="640" height="370" rx="16" fill="#FFFFFF"/>
  <rect x="16" y="16" width="608" height="338" rx="14" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.4"/>
  <text x="320" y="52" text-anchor="middle" font-family="system-ui, sans-serif" font-size="16" font-weight="900" fill="#0F172A">
    ${escXml(title.slice(0, 52))}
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
    /\b(capacitor|capacitance|resistor|ohm'?s\s+law|series.*battery|parallel.*battery)\b/i.test(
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