import { NextResponse } from "next/server";
import { fetchFreeTextbookDiagram } from "@/lib/freeDiagram";
import { DiagramRequestSchema } from "@/types/lesson";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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

function buildLensRaySvg(text: string, title: string): string {
  const isConcave = /\bconcave\s+lens\b/i.test(text);

  const fMatch =
    text.match(/focal\s+length\s*(?:of|=|is)?\s*[+-]?(\d+(?:\.\d+)?)/i) ??
    text.match(/\bf\s*=\s*[+-]?(\d+(?:\.\d+)?)/i);
  const uMatch =
    text.match(/(?:at\s+a\s+distance\s+of|distance\s+of|placed\s+at)\s*[+-]?(\d+(?:\.\d+)?)/i) ??
    text.match(/\bu\s*=\s*-?(\d+(?:\.\d+)?)/i);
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
  const imgX = nearFocus
    ? 595
    : ox + (v / fAbs) * fPx;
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

  // Extend real rays slightly past intersection for textbook clarity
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

  <!-- Top Title Bar -->
  <text x="20" y="28" font-family="system-ui, -apple-system, sans-serif" font-size="14" font-weight="800" fill="#0F172A">
    ${escXml(title.toUpperCase())} (u = -${uAbs} cm, f = ${f > 0 ? "+" : ""}${f} cm)
  </text>

  <!-- Principal Axis -->
  <line x1="28" y1="${axisY}" x2="612" y2="${axisY}" stroke="#475569" stroke-width="1.8"/>
  <line x1="${ox}" y1="48" x2="${ox}" y2="342" stroke="#64748B" stroke-width="1.2" stroke-dasharray="5 5"/>

  <!-- Lens -->
  <path d="${lensPath}" fill="url(#lensFill)" stroke="#1D4ED8" stroke-width="2.2"/>
  <text x="${ox}" y="53" text-anchor="middle" font-family="system-ui, sans-serif" font-size="13" font-weight="800" fill="#0F172A">
    ${isConcave ? "Concave Lens" : "Convex Lens"}
  </text>

  <!-- Focal Markers -->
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

  <!-- Ray 1: Parallel to Principal Axis -> Through F2 -->
  <line x1="${objX}" y1="${objTipY}" x2="${ox}" y2="${objTipY}" stroke="#2563EB" stroke-width="2.8" marker-end="url(#arrowBlue)"/>
  <line x1="${ox}" y1="${objTipY}" x2="${ray1EndX}" y2="${ray1EndY}" stroke="#2563EB" stroke-width="2.8" marker-end="url(#arrowBlue)"/>

  <!-- Ray 2: Straight through Optical Center O -->
  <line x1="${objX}" y1="${objTipY}" x2="${ray2EndX}" y2="${ray2EndY}" stroke="#EA580C" stroke-width="2.5" marker-end="url(#arrowOrange)"/>

  ${
    isVirtual
      ? `
  <!-- Virtual Back-traced Rays -->
  <line x1="${ox}" y1="${objTipY}" x2="${imgX}" y2="${imgTipY}" stroke="#2563EB" stroke-width="2" stroke-dasharray="6 4"/>
  <line x1="${objX}" y1="${objTipY}" x2="${imgX}" y2="${imgTipY}" stroke="#EA580C" stroke-width="2" stroke-dasharray="6 4"/>
  `
      : ""
  }

  <!-- Object Arrow (Blue) -->
  <line x1="${objX}" y1="${axisY}" x2="${objX}" y2="${objTipY + 8}" stroke="#1D4ED8" stroke-width="6" stroke-linecap="round"/>
  <polygon points="${objX},${objTipY - 2} ${objX - 9},${objTipY + 14} ${objX + 9},${objTipY + 14}" fill="#1D4ED8"/>
  <text x="${objX}" y="${objTipY - 22}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="13.5" font-weight="800" fill="#1E3A8A">Object AB</text>
  <text x="${objX}" y="${objTipY - 7}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11.5" font-weight="700" fill="#334155">(h = ${h} cm)</text>

  <!-- Image Arrow (Red/Purple) -->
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

  <!-- Callout Summary Badge -->
  <rect x="366" y="56" width="244" height="54" rx="10" fill="#FEF9C3" stroke="#EAB308" stroke-width="1.6"/>
  <text x="488" y="77" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11.5" font-weight="800" fill="#854D0E">${escXml(natureText)}</text>
  <text x="488" y="96" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12" font-weight="800" fill="#0F172A">u = -${uAbs} cm   |   ${escXml(vLabel)}</text>

  <!-- Bottom Distance Dimension Arrows -->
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

  <!-- Main Loop Wire -->
  <path d="M 100 120 L 540 120 L 540 270 L 340 270 M 300 270 L 100 270 L 100 120" fill="none" stroke="#0F172A" stroke-width="2.8"/>

  <!-- White masks behind components -->
  ${xs.map((x) => `<rect x="${x - 30}" y="95" width="60" height="50" fill="#F8FAFC"/>`).join("")}

  <!-- Components -->
  ${xs
    .map((x, i) =>
      compSymbol(x, 120, `${symPrefix}${i + 1}`, compVals[i] ?? "")
    )
    .join("")}

  <!-- Battery Source at bottom -->
  <line x1="305" y1="248" x2="305" y2="292" stroke="#DC2626" stroke-width="4.5"/>
  <line x1="322" y1="258" x2="322" y2="282" stroke="#0F172A" stroke-width="3.5"/>
  <text x="290" y="254" font-family="system-ui, sans-serif" font-size="14" font-weight="900" fill="#DC2626">+</text>
  <text x="330" y="254" font-family="system-ui, sans-serif" font-size="14" font-weight="900" fill="#0F172A">-</text>
  <rect x="255" y="298" width="130" height="26" rx="8" fill="#FEF9C3" stroke="#EAB308" stroke-width="1.4"/>
  <text x="320" y="316" text-anchor="middle" font-family="system-ui, sans-serif" font-size="13" font-weight="800" fill="#0F172A">Battery V = ${escXml(vText)}</text>

  <!-- Current / Charge Arrow -->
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
    <marker id="arrP" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="#2563EB"/>
    </marker>
    <marker id="arrRed" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="#DC2626"/>
    </marker>
  </defs>
  <rect width="640" height="360" rx="16" fill="#FFFFFF"/>
  <rect x="16" y="42" width="608" height="302" rx="12" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.2"/>
  <text x="24" y="28" font-family="system-ui, sans-serif" font-size="14" font-weight="800" fill="#0F172A">
    ${escXml(title.toUpperCase())} (u = ${speed} m/s, θ = ${angle}°)
  </text>

  <!-- Axes -->
  <line x1="65" y1="290" x2="585" y2="290" stroke="#0F172A" stroke-width="2.2"/>
  <line x1="65" y1="290" x2="65" y2="72" stroke="#0F172A" stroke-width="2.2"/>
  <text x="580" y="312" font-family="system-ui, sans-serif" font-size="13" font-weight="800" fill="#0F172A">X (Range R)</text>
  <text x="48" y="82" font-family="system-ui, sans-serif" font-size="13" font-weight="800" fill="#0F172A">Y</text>

  <!-- Parabolic Trajectory -->
  <path d="M 65 290 Q 315 -20 565 290" fill="none" stroke="#2563EB" stroke-width="3.4" stroke-dasharray="8 5"/>

  <!-- Initial Velocity Vector u -->
  <line x1="65" y1="290" x2="175" y2="175" stroke="#DC2626" stroke-width="3.4" marker-end="url(#arrRed)"/>
  <text x="155" y="168" font-family="system-ui, sans-serif" font-size="13.5" font-weight="800" fill="#DC2626">u = ${speed} m/s</text>
  <text x="115" y="278" font-family="system-ui, sans-serif" font-size="13" font-weight="800" fill="#0F172A">θ = ${angle}°</text>

  <!-- Max Height H -->
  <line x1="315" y1="135" x2="315" y2="290" stroke="#059669" stroke-width="2.2" stroke-dasharray="5 4"/>
  <circle cx="315" cy="135" r="6" fill="#059669"/>
  <rect x="242" y="84" width="146" height="40" rx="8" fill="#ECFDF5" stroke="#10B981" stroke-width="1.5"/>
  <text x="315" y="102" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12" font-weight="800" fill="#065F46">Max Height (H)</text>
  <text x="315" y="117" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="#047857">v_y = 0 at top!</text>

  <!-- Range Label -->
  <rect x="245" y="302" width="140" height="28" rx="8" fill="#FEF9C3" stroke="#EAB308" stroke-width="1.4"/>
  <text x="315" y="320" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12.5" font-weight="800" fill="#0F172A">Horizontal Range R</text>
</svg>`;
}

function buildStructuredConceptSvg(
  title: string,
  labels: string[]
): string {
  const cleanLabels = (labels.length > 0 ? labels : ["Core Principle", "Key Formula", "Application", "Final Result"]).slice(0, 5);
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

function tryBuildSmartPhysicsSvg(data: {
  topic: string;
  diagramTitle?: string | null;
  diagramPrompt?: string | null;
  labels?: string[];
}): { svg: string; model: string } | null {
  const combined = `${data.topic} ${data.diagramTitle ?? ""} ${data.diagramPrompt ?? ""}`;
  const title = data.diagramTitle || data.topic || "Concept Diagram";

  if (/\b(convex\s+lens|concave\s+lens|lens\s+formula|ray\s+diagram.*lens|image\s+formation.*lens)\b/i.test(combined)) {
    return { svg: buildLensRaySvg(combined, title), model: "crackly-exact-optics-svg" };
  }
  if (/\b(capacitor|capacitance|resistor|ohm'?s\s+law|series.*battery|parallel.*battery)\b/i.test(combined)) {
    return { svg: buildCircuitSvg(combined, title), model: "crackly-exact-circuit-svg" };
  }
  if (/\b(projectile|trajectory|horizontal\s+range|time\s+of\s+flight)\b/i.test(combined)) {
    return { svg: buildProjectileSvg(combined, title), model: "crackly-exact-projectile-svg" };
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

  // 1. Prefer exact numerical Physics SVG when it's Optics / Circuits / Projectile
  const exactSvg = tryBuildSmartPhysicsSvg(parsed.data);
  if (exactSvg) {
    return NextResponse.json({
      ok: true,
      model: exactSvg.model,
      mimeType: "image/svg+xml",
      imageDataUrl: svgToDataUrl(exactSvg.svg),
    });
  }

  // 2. Otherwise fetch verified free textbook diagram, falling back cleanly to structured SVG
  try {
    const result = await fetchFreeTextbookDiagram(parsed.data);
    if (result) {
      return NextResponse.json({
        ok: true,
        model: result.model,
        mimeType: result.mimeType,
        imageDataUrl: result.imageDataUrl,
      });
    }
  } catch {
    // Fall through to structured diagram fallback below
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