export interface CircuitNode {
  id: string;
  label: string;
}

export interface CircuitBranch {
  id: string;
  componentLabel: string;
  valueSI: number;
  valueDisplay: string;
  fromNode: string;
  toNode: string;
  voltageV: number;
  currentA?: number;
  chargeC?: number;
}

export interface CircuitModel {
  kind: "resistor" | "capacitor";
  topology: "series" | "parallel";
  voltageV: number;
  nodes: CircuitNode[];
  branches: CircuitBranch[];
  equivalentSI: number;
  equivalentDisplay: string;
  totalCurrentA?: number;
  totalChargeC?: number;
  summaryNote: string;
}

export interface LensOpticsResult {
  isConcave: boolean;
  f: number;
  u: number;
  h: number;
  atFocus: boolean;
  v: number;
  m: number;
  hPrime: number;
  isVirtual: boolean;
  nonScaleInset: boolean;
  isFarObject: boolean;
  isFarImage: boolean;
  natureText: string;
}

export interface ProjectileMetrics {
  speed: number;
  angleDeg: number;
  g: number;
  ux: number;
  uy: number;
  timeOfFlight: number;
  maxHeight: number;
  range: number;
  points: Array<{ x: number; y: number }>;
}

const AT_FOCUS_REL_EPS = 1e-6;

export function escXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function fmtNum(val: number, maxDecimals = 2): string {
  if (!Number.isFinite(val)) return "∞";
  const rounded = Number(val.toFixed(maxDecimals));
  return Object.is(rounded, -0) ? "0" : String(rounded);
}

function fmtSigned(val: number, maxDecimals = 2): string {
  if (!Number.isFinite(val)) return "∞";
  const rounded = Number(val.toFixed(maxDecimals));
  if (Math.abs(rounded) < 1e-9) return "0";
  return `${rounded > 0 ? "+" : ""}${rounded}`;
}

function formatResistance(ohms: number): string {
  if (ohms >= 1e6) return `${fmtNum(ohms / 1e6)} MΩ`;
  if (ohms >= 1e3) return `${fmtNum(ohms / 1e3)} kΩ`;
  return `${fmtNum(ohms)} Ω`;
}

function formatCapacitance(farads: number): string {
  if (farads >= 1) return `${fmtNum(farads)} F`;
  if (farads >= 1e-3) return `${fmtNum(farads * 1e3)} mF`;
  if (farads >= 1e-6) return `${fmtNum(farads * 1e6)} µF`;
  if (farads >= 1e-9) return `${fmtNum(farads * 1e9)} nF`;
  return `${fmtNum(farads * 1e12)} pF`;
}

function formatCurrent(amps: number): string {
  if (amps > 0 && amps < 0.01) return `${fmtNum(amps * 1e3)} mA`;
  return `${fmtNum(amps)} A`;
}

function formatCharge(coulombs: number): string {
  if (coulombs >= 1) return `${fmtNum(coulombs)} C`;
  if (coulombs >= 1e-3) return `${fmtNum(coulombs * 1e3)} mC`;
  if (coulombs >= 1e-6) return `${fmtNum(coulombs * 1e6)} µC`;
  if (coulombs >= 1e-9) return `${fmtNum(coulombs * 1e9)} nC`;
  return `${fmtNum(coulombs * 1e12)} pC`;
}

function parseComponentToSI(
  value: number,
  rawUnit: string,
  kind: "resistor" | "capacitor"
): number {
  const unit = rawUnit.trim().toLowerCase().replace(/\s+/g, "");
  if (kind === "capacitor") {
    if (unit === "pf") return value * 1e-12;
    if (unit === "nf") return value * 1e-9;
    if (unit === "µf" || unit === "μf" || unit === "uf") return value * 1e-6;
    if (unit === "mf") return value * 1e-3;
    return value;
  }
  if (unit.startsWith("mω") || unit.startsWith("mohm")) return value * 1e6;
  if (unit.startsWith("k")) return value * 1e3;
  return value;
}

function clipSegmentToBox(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  minX: number,
  minY: number,
  maxX: number,
  maxY: number
): { x1: number; y1: number; x2: number; y2: number } | null {
  const dx = x2 - x1;
  const dy = y2 - y1;
  let t0 = 0;
  let t1 = 1;
  const checks: Array<[number, number]> = [
    [-dx, x1 - minX],
    [dx, maxX - x1],
    [-dy, y1 - minY],
    [dy, maxY - y1],
  ];

  for (const [p, q] of checks) {
    if (Math.abs(p) < 1e-9) {
      if (q < 0) return null;
    } else {
      const r = q / p;
      if (p < 0) {
        if (r > t1) return null;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return null;
        if (r < t1) t1 = r;
      }
    }
  }

  return {
    x1: Number((x1 + t0 * dx).toFixed(1)),
    y1: Number((y1 + t0 * dy).toFixed(1)),
    x2: Number((x1 + t1 * dx).toFixed(1)),
    y2: Number((y1 + t1 * dy).toFixed(1)),
  };
}

// ============================================================================
// D02 / D07 — LENS OPTICS & RAY DIAGRAM
// ============================================================================

export function computeLensOptics(text: string): LensOpticsResult {
  const fRawMatch =
    text.match(/focal\s+length\s*(?:of|=|is)?\s*([+-]?\d+(?:\.\d+)?)/i) ??
    text.match(/\bf\s*=\s*([+-]?\d+(?:\.\d+)?)/i);
  const fSigned = fRawMatch ? parseFloat(fRawMatch[1]) : 15;
  const isConcave = /\bconcave\s+lens\b/i.test(text) || fSigned < 0;

  const fAbs = Math.max(0.1, Math.abs(fSigned));
  const f = isConcave ? -fAbs : fAbs;

  const uMatch =
    text.match(
      /(?:at\s+a\s+distance\s+of|object\s+(?:distance|at|placed\s+at)\s*(?:of|=|is)?|distance\s+of|placed\s+at)\s*([+-]?\d+(?:\.\d+)?)/i
    ) ?? text.match(/\bu\s*=\s*([+-]?\d+(?:\.\d+)?)/i);

  let uAbs = uMatch ? Math.max(0.05, Math.abs(parseFloat(uMatch[1]))) : fAbs * 2;
  if (!uMatch) {
    if (/beyond\s+2f/i.test(text)) uAbs = fAbs * 2.5;
    else if (/between\s+f.*2f/i.test(text)) uAbs = fAbs * 1.5;
    else if (/between\s+f.*o|inside\s+f/i.test(text)) uAbs = fAbs * 0.65;
    else if (/\bat\s+(?:the\s+)?focus\b|\bat\s+f\b/i.test(text)) uAbs = fAbs;
  }

  const hMatch =
    text.match(/height\s*(?:of|=|is)?\s*(\d+(?:\.\d+)?)/i) ??
    text.match(/\bh\s*=\s*(\d+(?:\.\d+)?)/i);
  const h = hMatch ? Math.max(0.1, parseFloat(hMatch[1])) : 5;

  const u = -uAbs;
  const denom = u + f;
  const atFocus =
    !isConcave && Math.abs(denom) <= AT_FOCUS_REL_EPS * Math.max(1, fAbs);

  const v = atFocus ? Infinity : (f * u) / denom;
  const m = atFocus ? Infinity : v / u;
  const hPrime = atFocus ? Infinity : m * h;
  const isVirtual = !atFocus && v < 0;

  const uRatio = uAbs / fAbs;
  const vRatio = Number.isFinite(v) ? Math.abs(v) / fAbs : 0;
  const isFarObject = uRatio > 5.0;
  const isFarImage = !atFocus && (vRatio > 5.0 || Math.abs(m) > 3.0);
  const nonScaleInset = isFarObject || isFarImage;

  const natureText = atFocus
    ? "IMAGE AT INFINITY (Parallel Rays)"
    : isVirtual
      ? Math.abs(m) < 1
        ? `VIRTUAL, ERECT, DIMINISHED (m = ${fmtSigned(m)})`
        : `VIRTUAL, ERECT, ENLARGED (m = ${fmtSigned(m)})`
      : Math.abs(Math.abs(m) - 1) < 0.02
        ? "REAL, INVERTED, SAME SIZE (m = -1)"
        : Math.abs(m) < 1
          ? `REAL, INVERTED, DIMINISHED (m = ${fmtSigned(m)})`
          : `REAL, INVERTED, ENLARGED (m = ${fmtSigned(m)})`;

  return {
    isConcave,
    f,
    u,
    h,
    atFocus,
    v,
    m,
    hPrime,
    isVirtual,
    nonScaleInset,
    isFarObject,
    isFarImage,
    natureText,
  };
}

export function buildLensRaySvg(text: string, title: string): string {
  const opt = computeLensOptics(text);
  const fAbs = Math.abs(opt.f);
  const uAbs = Math.abs(opt.u);
  const uRatio = uAbs / fAbs;
  const vRatio = Number.isFinite(opt.v) ? Math.abs(opt.v) / fAbs : 2.5;

  // Viewport: 640x400. Dedicated ray plot box: x=[32, 608], y=[76, 304].
  // Summary bar sits cleanly below the plot at y=[334, 386] so rays never overlap text.
  const ox = 320;
  const axisY = 202;
  const PLOT_MIN_X = 34;
  const PLOT_MAX_X = 606;
  const PLOT_MIN_Y = 78;
  const PLOT_MAX_Y = 304;

  const effectiveURatio = opt.isFarObject ? 3.4 : uRatio;
  const effectiveVRatio = opt.isFarImage ? 2.5 : Math.min(4.8, vRatio);
  const maxRatio = Math.max(2.15, effectiveURatio, effectiveVRatio);
  const fPx = Math.max(44, Math.min(78, 224 / maxRatio));

  const f1X = ox - fPx;
  const f2X = ox + fPx;
  const twoF1X = ox - 2 * fPx;
  const twoF2X = ox + 2 * fPx;

  const maxMagForHeight =
    !opt.atFocus && !opt.isFarImage ? Math.max(1, Math.abs(opt.m)) : 1;
  const objH = Math.max(28, Math.min(58, 86 / maxMagForHeight));
  const objTipY = axisY - objH;

  // Object X: exact when in scale, compressed with explicit axis break when far beyond 2F1,
  // and visibly offset from F1 when near focus so outgoing rays visibly converge/diverge.
  let objX: number;
  if (opt.isFarObject) {
    objX = 72;
  } else if (opt.isFarImage && !opt.isConcave) {
    const minOffset = 10;
    const rawX = ox - uRatio * fPx;
    objX =
      uAbs > fAbs
        ? Math.min(f1X - minOffset, rawX)
        : Math.max(f1X + minOffset, rawX);
  } else {
    objX = ox - uRatio * fPx;
  }

  const exactImgX =
    opt.atFocus || opt.isFarImage ? null : ox + (opt.v / fAbs) * fPx;
  const exactImgTipY =
    opt.atFocus || opt.isFarImage ? null : axisY - opt.m * objH;

  // Build ray segments and clip strictly to the plot box
  const raySegments: string[] = [];

  // Ray 1 (incident): parallel to principal axis from object tip to lens
  raySegments.push(
    `<line x1="${fmtNum(objX, 1)}" y1="${fmtNum(objTipY, 1)}" x2="${ox}" y2="${fmtNum(objTipY, 1)}" stroke="#2563EB" stroke-width="2.6" marker-end="url(#arrowBlue)"/>`
  );

  // Ray 1 (refracted): through F2 (convex) or appearing from F1 (concave)
  const ray1Slope = opt.isConcave
    ? (objTipY - axisY) / fPx
    : (axisY - objTipY) / fPx;
  const ray1RawEndX =
    !opt.isConcave && exactImgX !== null && !opt.isVirtual
      ? Math.min(PLOT_MAX_X, Math.max(exactImgX + 26, f2X + 30))
      : PLOT_MAX_X;
  const ray1RawEndY = objTipY + ray1Slope * (ray1RawEndX - ox);
  const ray1Clipped = clipSegmentToBox(
    ox,
    objTipY,
    ray1RawEndX,
    ray1RawEndY,
    PLOT_MIN_X,
    PLOT_MIN_Y,
    PLOT_MAX_X,
    PLOT_MAX_Y
  );
  if (ray1Clipped) {
    raySegments.push(
      `<line x1="${ray1Clipped.x1}" y1="${ray1Clipped.y1}" x2="${ray1Clipped.x2}" y2="${ray1Clipped.y2}" stroke="#2563EB" stroke-width="2.6" marker-end="url(#arrowBlue)"/>`
    );
  }

  // Ray 2 (through optical center O)
  if (opt.isFarObject && exactImgX !== null && exactImgTipY !== null) {
    // True optical-center ray passes through O to the real image; show axis-break segment from far object
    const trueSlope = (exactImgTipY - axisY) / (exactImgX - ox);
    const breakX = Math.max(objX + 28, twoF1X - 42);
    const ray2After = clipSegmentToBox(
      breakX,
      axisY + trueSlope * (breakX - ox),
      Math.min(PLOT_MAX_X, exactImgX + 26),
      axisY + trueSlope * (Math.min(PLOT_MAX_X, exactImgX + 26) - ox),
      PLOT_MIN_X,
      PLOT_MIN_Y,
      PLOT_MAX_X,
      PLOT_MAX_Y
    );
    raySegments.push(
      `<line x1="${fmtNum(objX, 1)}" y1="${fmtNum(objTipY, 1)}" x2="${fmtNum(breakX, 1)}" y2="${fmtNum(axisY + trueSlope * (breakX - ox), 1)}" stroke="#EA580C" stroke-width="2.3" stroke-dasharray="5 4"/>`
    );
    if (ray2After) {
      raySegments.push(
        `<line x1="${ray2After.x1}" y1="${ray2After.y1}" x2="${ray2After.x2}" y2="${ray2After.y2}" stroke="#EA580C" stroke-width="2.4" marker-end="url(#arrowOrange)"/>`
      );
    }
  } else {
    const ray2Slope = (axisY - objTipY) / (ox - objX);
    const ray2TargetX =
      !opt.isConcave && exactImgX !== null && !opt.isVirtual
        ? Math.min(PLOT_MAX_X, Math.max(exactImgX + 26, ox + 120))
        : PLOT_MAX_X;
    const ray2Clipped = clipSegmentToBox(
      objX,
      objTipY,
      ray2TargetX,
      axisY + ray2Slope * (ray2TargetX - ox),
      PLOT_MIN_X,
      PLOT_MIN_Y,
      PLOT_MAX_X,
      PLOT_MAX_Y
    );
    if (ray2Clipped) {
      raySegments.push(
        `<line x1="${ray2Clipped.x1}" y1="${ray2Clipped.y1}" x2="${ray2Clipped.x2}" y2="${ray2Clipped.y2}" stroke="#EA580C" stroke-width="2.4" marker-end="url(#arrowOrange)"/>`
      );
    }
  }

  // Virtual backward extensions (dashed)
  if (opt.isVirtual && exactImgX !== null && exactImgTipY !== null) {
    const ext1 = clipSegmentToBox(
      ox,
      objTipY,
      opt.isConcave ? f1X : exactImgX,
      opt.isConcave ? axisY : exactImgTipY,
      PLOT_MIN_X,
      PLOT_MIN_Y,
      PLOT_MAX_X,
      PLOT_MAX_Y
    );
    if (ext1) {
      raySegments.push(
        `<line x1="${ext1.x1}" y1="${ext1.y1}" x2="${ext1.x2}" y2="${ext1.y2}" stroke="#2563EB" stroke-width="1.9" stroke-dasharray="6 4"/>`
      );
    }
    if (!opt.isConcave) {
      const ext2 = clipSegmentToBox(
        objX,
        objTipY,
        exactImgX,
        exactImgTipY,
        PLOT_MIN_X,
        PLOT_MIN_Y,
        PLOT_MAX_X,
        PLOT_MAX_Y
      );
      if (ext2) {
        raySegments.push(
          `<line x1="${ext2.x1}" y1="${ext2.y1}" x2="${ext2.x2}" y2="${ext2.y2}" stroke="#EA580C" stroke-width="1.9" stroke-dasharray="6 4"/>`
        );
      }
    }
  }

  const vLabel = opt.atFocus
    ? "v = ∞"
    : `v = ${fmtSigned(opt.v, 1)} cm`;
  const mLabel = opt.atFocus ? "m = ∞" : `m = ${fmtSigned(opt.m, 2)}`;
  const hPrimeLabel = opt.atFocus
    ? "h' = ∞"
    : `h' = ${fmtSigned(opt.hPrime, 1)} cm`;

  // Lens outline clipped within [78, 304]
  const lensPath = opt.isConcave
    ? `M ${ox - 14} 82 Q ${ox - 2} ${axisY} ${ox - 14} 300 L ${ox + 14} 300 Q ${ox + 2} ${axisY} ${ox + 14} 82 Z`
    : `M ${ox} 80 Q ${ox + 24} ${axisY} ${ox} 302 Q ${ox - 24} ${axisY} ${ox} 80 Z`;

  // Axis break graphic for far object
  const breakX = Math.max(objX + 26, twoF1X - 42);
  const farObjectBreakSvg = opt.isFarObject
    ? `
    <rect x="${fmtNum(breakX - 10, 1)}" y="${axisY - 9}" width="20" height="18" fill="#FFFFFF"/>
    <line x1="${fmtNum(breakX - 6, 1)}" y1="${axisY + 9}" x2="${fmtNum(breakX, 1)}" y2="${axisY - 9}" stroke="#0F172A" stroke-width="2"/>
    <line x1="${fmtNum(breakX + 1, 1)}" y1="${axisY + 9}" x2="${fmtNum(breakX + 7, 1)}" y2="${axisY - 9}" stroke="#0F172A" stroke-width="2"/>
    <text x="${fmtNum(breakX, 1)}" y="${axisY + 26}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="9.5" font-weight="700" fill="#B45309">axis break</text>
    `
    : "";

  // Inset card when image is far off-scale (e.g., u = -10.4 cm -> v = +260 cm, m = -25)
  const insetX = opt.isVirtual ? 36 : 418;
  const distantImageInsetSvg = opt.isFarImage
    ? `
    <rect x="${insetX}" y="84" width="184" height="96" rx="10" fill="#FFFBEB" stroke="#D97706" stroke-width="1.6"/>
    <text x="${insetX + 92}" y="102" text-anchor="middle" font-family="system-ui, sans-serif" font-size="10.5" font-weight="900" fill="#92400E">DISTANT IMAGE INSET</text>
    <text x="${insetX + 92}" y="117" text-anchor="middle" font-family="system-ui, sans-serif" font-size="9.5" font-weight="700" fill="#B45309">(Off-canvas, not to scale)</text>
    <text x="${insetX + 92}" y="136" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12" font-weight="800" fill="#0F172A">${escXml(vLabel)} (${fmtNum(Math.abs(opt.v) / fAbs, 1)}f)</text>
    <text x="${insetX + 92}" y="153" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11.5" font-weight="800" fill="${opt.isVirtual ? "#6D28D9" : "#B91C1C"}">${escXml(mLabel)}  |  ${escXml(hPrimeLabel)}</text>
    <text x="${insetX + 92}" y="170" text-anchor="middle" font-family="system-ui, sans-serif" font-size="10" font-weight="700" fill="#334155">${opt.isVirtual ? "Virtual rays meet far left" : "Real rays converge far right"}</text>
    `
    : "";

  // Drawn image arrow when finite and on-canvas
  let imageSvg = "";
  if (exactImgX !== null && exactImgTipY !== null) {
    const imgColor = opt.isVirtual ? "#7C3AED" : "#DC2626";
    const imgTextColor = opt.isVirtual ? "#6D28D9" : "#B91C1C";
    const imgHeightPx = Math.abs(axisY - exactImgTipY);
    const headSize = Math.min(11, Math.max(6, imgHeightPx * 0.45));
    const clampedLabelX = Math.min(554, Math.max(86, exactImgX));
    const labelY = opt.isVirtual
      ? Math.max(92, exactImgTipY - 22)
      : Math.min(286, exactImgTipY + 18);

    const arrowTip = opt.isVirtual
      ? `<polygon points="${fmtNum(exactImgX, 1)},${fmtNum(exactImgTipY, 1)} ${fmtNum(exactImgX - headSize * 0.65, 1)},${fmtNum(exactImgTipY + headSize, 1)} ${fmtNum(exactImgX + headSize * 0.65, 1)},${fmtNum(exactImgTipY + headSize, 1)}" fill="${imgColor}"/>`
      : `<polygon points="${fmtNum(exactImgX, 1)},${fmtNum(exactImgTipY, 1)} ${fmtNum(exactImgX - headSize * 0.65, 1)},${fmtNum(exactImgTipY - headSize, 1)} ${fmtNum(exactImgX + headSize * 0.65, 1)},${fmtNum(exactImgTipY - headSize, 1)}" fill="${imgColor}"/>`;

    imageSvg = `
    <line x1="${fmtNum(exactImgX, 1)}" y1="${axisY}" x2="${fmtNum(exactImgX, 1)}" y2="${fmtNum(exactImgTipY + (opt.isVirtual ? headSize * 0.6 : -headSize * 0.6), 1)}" stroke="${imgColor}" stroke-width="4.5" stroke-dasharray="${opt.isVirtual ? "5 3" : "none"}" stroke-linecap="round"/>
    ${arrowTip}
    <text x="${fmtNum(clampedLabelX, 1)}" y="${fmtNum(labelY, 1)}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11.5" font-weight="800" fill="${imgTextColor}">Image A&apos;B&apos;</text>
    <text x="${fmtNum(clampedLabelX, 1)}" y="${fmtNum(labelY + 13, 1)}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="10.5" font-weight="700" fill="#334155">(${escXml(hPrimeLabel)})</text>
    `;
  }

  const objLabelX = Math.max(76, Math.min(265, objX));
  const scaleBadge = opt.nonScaleInset
    ? `<rect x="448" y="47" width="166" height="22" rx="6" fill="#FEF3C7" stroke="#D97706" stroke-width="1.2"/>
       <text x="531" y="62" text-anchor="middle" font-family="system-ui, sans-serif" font-size="10" font-weight="800" fill="#92400E">NOT TO SCALE (INSET / BREAK)</text>`
    : "";

  const focalMarks = [
    { x: twoF1X, label: "2F₁", sub: `-${fmtNum(2 * fAbs, 1)}` },
    { x: f1X, label: "F₁", sub: `-${fmtNum(fAbs, 1)}` },
    { x: ox, label: "O", sub: "0" },
    { x: f2X, label: "F₂", sub: `+${fmtNum(fAbs, 1)}` },
    { x: twoF2X, label: "2F₂", sub: `+${fmtNum(2 * fAbs, 1)}` },
  ];

  return `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 400" width="1280" height="800">
  <defs>
    <pattern id="grid" width="24" height="24" patternUnits="userSpaceOnUse">
      <path d="M 24 0 L 0 0 0 24" fill="none" stroke="#E2E8F0" stroke-width="0.9"/>
    </pattern>
    <linearGradient id="lensFill" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#DBEAFE" stop-opacity="0.9"/>
      <stop offset="50%" stop-color="#EFF6FF" stop-opacity="0.7"/>
      <stop offset="100%" stop-color="#BFDBFE" stop-opacity="0.95"/>
    </linearGradient>
    <marker id="arrowBlue" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="#2563EB"/>
    </marker>
    <marker id="arrowOrange" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="#EA580C"/>
    </marker>
  </defs>

  <rect width="640" height="400" rx="16" fill="#FFFFFF"/>
  <rect x="16" y="42" width="608" height="284" rx="12" fill="url(#grid)" stroke="#CBD5E1" stroke-width="1.2"/>

  <text x="20" y="28" font-family="system-ui, -apple-system, sans-serif" font-size="13.5" font-weight="800" fill="#0F172A">
    ${escXml(title.slice(0, 40).toUpperCase())} (u = -${fmtNum(uAbs, 1)} cm, f = ${fmtSigned(opt.f, 1)} cm)
  </text>

  ${scaleBadge}

  <line x1="28" y1="${axisY}" x2="612" y2="${axisY}" stroke="#475569" stroke-width="1.8"/>
  <line x1="${ox}" y1="74" x2="${ox}" y2="308" stroke="#64748B" stroke-width="1.2" stroke-dasharray="5 5"/>

  <path d="${lensPath}" fill="url(#lensFill)" stroke="#1D4ED8" stroke-width="2.2"/>
  <text x="${ox}" y="66" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12.5" font-weight="800" fill="#0F172A">
    ${opt.isConcave ? "Concave Lens" : "Convex Lens"}
  </text>

  ${focalMarks
    .map(
      (pt) => `
    <circle cx="${fmtNum(pt.x, 1)}" cy="${axisY}" r="3.5" fill="#0F172A"/>
    <text x="${fmtNum(pt.x, 1)}" y="${axisY + 18}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11.5" font-weight="800" fill="#0F172A">${pt.label}</text>
    <text x="${fmtNum(pt.x, 1)}" y="${axisY + 31}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="9.5" font-weight="600" fill="#475569">(${pt.sub})</text>
  `
    )
    .join("")}

  ${farObjectBreakSvg}
  ${raySegments.join("\n  ")}

  <line x1="${fmtNum(objX, 1)}" y1="${axisY}" x2="${fmtNum(objX, 1)}" y2="${fmtNum(objTipY + 7, 1)}" stroke="#1D4ED8" stroke-width="5" stroke-linecap="round"/>
  <polygon points="${fmtNum(objX, 1)},${fmtNum(objTipY - 1, 1)} ${fmtNum(objX - 7, 1)},${fmtNum(objTipY + 12, 1)} ${fmtNum(objX + 7, 1)},${fmtNum(objTipY + 12, 1)}" fill="#1D4ED8"/>
  <text x="${fmtNum(objLabelX, 1)}" y="${fmtNum(Math.max(92, objTipY - 22), 1)}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12" font-weight="800" fill="#1E3A8A">Object AB</text>
  <text x="${fmtNum(objLabelX, 1)}" y="${fmtNum(Math.max(105, objTipY - 9), 1)}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="10.5" font-weight="700" fill="#334155">(u = -${fmtNum(uAbs, 1)} cm, h = ${fmtNum(opt.h, 1)})</text>

  ${imageSvg}
  ${distantImageInsetSvg}

  <rect x="16" y="334" width="608" height="52" rx="10" fill="#FEF9C3" stroke="#EAB308" stroke-width="1.5"/>
  <text x="320" y="355" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12" font-weight="800" fill="#854D0E">${escXml(opt.natureText)}</text>
  <text x="320" y="374" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12" font-weight="800" fill="#0F172A">
    f = ${fmtSigned(opt.f, 1)} cm   |   u = -${fmtNum(uAbs, 1)} cm   |   ${escXml(vLabel)}   |   ${escXml(mLabel)}
  </text>
</svg>`;
}

// ============================================================================
// D01 — EXPLICIT NODE/BRANCH CIRCUIT MODEL & SVG
// ============================================================================

export function analyzeCircuit(text: string): CircuitModel {
  const isCapacitor = /capacitor|capacitance|µf|μf|uf|pf|nf|farad/i.test(text);
  const kind: "resistor" | "capacitor" = isCapacitor ? "capacitor" : "resistor";

  const hasParallel = /\bparallel\b/i.test(text);
  const hasSeries = /\bseries\b/i.test(text);
  const topology: "series" | "parallel" =
    hasParallel && !hasSeries
      ? "parallel"
      : hasParallel && /\bin\s+parallel\b/i.test(text) && !/\bin\s+series\b/i.test(text)
        ? "parallel"
        : "series";

  const voltMatch =
    text.match(/(\d+(?:\.\d+)?)\s*(?:v(?:olts?)?)\b/i) ??
    text.match(/\bV\s*=\s*(\d+(?:\.\d+)?)/i);
  const voltageV = voltMatch ? Math.max(0.1, parseFloat(voltMatch[1])) : 12;

  const compRegex = isCapacitor
    ? /(\d+(?:\.\d+)?)\s*(µF|μF|uF|mF|nF|pF|F)(?![a-zA-Z])/gi
    : /(\d+(?:\.\d+)?)\s*(MΩ|kΩ|Ω|m\s*ohms?|k\s*ohms?|ohms?)(?![a-zA-Z])/gi;

  const parsedComponents: Array<{ valueSI: number; valueDisplay: string }> = [];
  for (const match of text.matchAll(compRegex)) {
    const rawNum = parseFloat(match[1]);
    if (!Number.isFinite(rawNum) || rawNum <= 0) continue;
    const valueSI = parseComponentToSI(rawNum, match[2], kind);
    const valueDisplay =
      kind === "capacitor"
        ? formatCapacitance(valueSI)
        : formatResistance(valueSI);
    parsedComponents.push({ valueSI, valueDisplay });
    if (parsedComponents.length >= 3) break;
  }

  const components =
    parsedComponents.length >= 2
      ? parsedComponents
      : kind === "capacitor"
        ? [
            { valueSI: 2e-6, valueDisplay: "2 µF" },
            { valueSI: 3e-6, valueDisplay: "3 µF" },
            { valueSI: 6e-6, valueDisplay: "6 µF" },
          ]
        : topology === "parallel"
          ? [
              { valueSI: 6, valueDisplay: "6 Ω" },
              { valueSI: 3, valueDisplay: "3 Ω" },
            ]
          : [
              { valueSI: 4, valueDisplay: "4 Ω" },
              { valueSI: 6, valueDisplay: "6 Ω" },
              { valueSI: 12, valueDisplay: "12 Ω" },
            ];

  const symPrefix = kind === "capacitor" ? "C" : "R";

  if (topology === "parallel") {
    const nodes: CircuitNode[] = [
      { id: "A", label: "Node A (+)" },
      { id: "B", label: "Node B (-)" },
    ];

    if (kind === "resistor") {
      const invSum = components.reduce((acc, c) => acc + 1 / c.valueSI, 0);
      const req = 1 / invSum;
      const totalCurrentA = voltageV / req;
      const branches: CircuitBranch[] = components.map((c, idx) => ({
        id: `B${idx + 1}`,
        componentLabel: `${symPrefix}${idx + 1}`,
        valueSI: c.valueSI,
        valueDisplay: c.valueDisplay,
        fromNode: "A",
        toNode: "B",
        voltageV,
        currentA: voltageV / c.valueSI,
      }));

      const branchCurrentsText = branches
        .map((b) => formatCurrent(b.currentA ?? 0))
        .join(" + ");

      return {
        kind,
        topology,
        voltageV,
        nodes,
        branches,
        equivalentSI: req,
        equivalentDisplay: formatResistance(req),
        totalCurrentA,
        summaryNote: `Parallel: Same V = ${fmtNum(voltageV)} V across each branch | R_eq = ${formatResistance(req)} | I_total = ${branchCurrentsText} = ${formatCurrent(totalCurrentA)}`,
      };
    }

    const ceq = components.reduce((acc, c) => acc + c.valueSI, 0);
    const totalChargeC = ceq * voltageV;
    const branches: CircuitBranch[] = components.map((c, idx) => ({
      id: `B${idx + 1}`,
      componentLabel: `${symPrefix}${idx + 1}`,
      valueSI: c.valueSI,
      valueDisplay: c.valueDisplay,
      fromNode: "A",
      toNode: "B",
      voltageV,
      chargeC: c.valueSI * voltageV,
    }));

    const branchChargesText = branches
      .map((b) => formatCharge(b.chargeC ?? 0))
      .join(" + ");

    return {
      kind,
      topology,
      voltageV,
      nodes,
      branches,
      equivalentSI: ceq,
      equivalentDisplay: formatCapacitance(ceq),
      totalChargeC,
      summaryNote: `Parallel: Same V = ${fmtNum(voltageV)} V across each capacitor | C_eq = ${formatCapacitance(ceq)} | Q_total = ${branchChargesText} = ${formatCharge(totalChargeC)}`,
    };
  }

  // Series topology: explicit chain N0 -> N1 -> ... -> Nk
  const nodes: CircuitNode[] = components.map((_, idx) => ({
    id: `N${idx}`,
    label: idx === 0 ? "N0 (+)" : `N${idx}`,
  }));
  nodes.push({ id: `N${components.length}`, label: `N${components.length} (-)` });

  if (kind === "resistor") {
    const req = components.reduce((acc, c) => acc + c.valueSI, 0);
    const totalCurrentA = voltageV / req;
    const branches: CircuitBranch[] = components.map((c, idx) => ({
      id: `S${idx + 1}`,
      componentLabel: `${symPrefix}${idx + 1}`,
      valueSI: c.valueSI,
      valueDisplay: c.valueDisplay,
      fromNode: `N${idx}`,
      toNode: `N${idx + 1}`,
      voltageV: totalCurrentA * c.valueSI,
      currentA: totalCurrentA,
    }));

    return {
      kind,
      topology,
      voltageV,
      nodes,
      branches,
      equivalentSI: req,
      equivalentDisplay: formatResistance(req),
      totalCurrentA,
      summaryNote: `Series: Same current I = ${formatCurrent(totalCurrentA)} flows through every resistor | R_eq = ${formatResistance(req)}`,
    };
  }

  const invSum = components.reduce((acc, c) => acc + 1 / c.valueSI, 0);
  const ceq = 1 / invSum;
  const totalChargeC = ceq * voltageV;
  const branches: CircuitBranch[] = components.map((c, idx) => ({
    id: `S${idx + 1}`,
    componentLabel: `${symPrefix}${idx + 1}`,
    valueSI: c.valueSI,
    valueDisplay: c.valueDisplay,
    fromNode: `N${idx}`,
    toNode: `N${idx + 1}`,
    voltageV: totalChargeC / c.valueSI,
    chargeC: totalChargeC,
  }));

  return {
    kind,
    topology,
    voltageV,
    nodes,
    branches,
    equivalentSI: ceq,
    equivalentDisplay: formatCapacitance(ceq),
    totalChargeC,
    summaryNote: `Series: Same charge Q = ${formatCharge(totalChargeC)} on every capacitor | C_eq = ${formatCapacitance(ceq)}`,
  };
}

function renderComponentSymbol(
  x: number,
  y: number,
  kind: "resistor" | "capacitor",
  label: string,
  valueText: string
): string {
  if (kind === "capacitor") {
    return `
      <rect x="${x - 16}" y="${y - 24}" width="32" height="48" fill="#F8FAFC"/>
      <line x1="${x - 8}" y1="${y - 20}" x2="${x - 8}" y2="${y + 20}" stroke="#1D4ED8" stroke-width="4"/>
      <line x1="${x + 8}" y1="${y - 20}" x2="${x + 8}" y2="${y + 20}" stroke="#1D4ED8" stroke-width="4"/>
      <text x="${x}" y="${y - 26}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12" font-weight="800" fill="#0F172A">${escXml(label)} = ${escXml(valueText)}</text>
    `;
  }

  return `
    <rect x="${x - 30}" y="${y - 16}" width="60" height="32" fill="#F8FAFC"/>
    <polyline points="${x - 28},${y} ${x - 20},${y - 11} ${x - 10},${y + 11} ${x},${y - 11} ${x + 10},${y + 11} ${x + 20},${y - 11} ${x + 28},${y}" fill="none" stroke="#1D4ED8" stroke-width="3"/>
    <text x="${x}" y="${y - 18}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12" font-weight="800" fill="#0F172A">${escXml(label)} = ${escXml(valueText)}</text>
  `;
}

export function buildCircuitSvg(text: string, title: string): string {
  const model = analyzeCircuit(text);
  const vText = `${fmtNum(model.voltageV)} V`;
  const eqLabel =
    model.kind === "capacitor"
      ? `C_eq = ${model.equivalentDisplay}`
      : `R_eq = ${model.equivalentDisplay}`;
  const totalLabel =
    model.kind === "capacitor"
      ? `Q_total = ${formatCharge(model.totalChargeC ?? 0)}`
      : `I_total = ${formatCurrent(model.totalCurrentA ?? 0)}`;

  if (model.topology === "parallel") {
    const branchYs =
      model.branches.length === 2 ? [118, 212] : [96, 168, 240];
    const topY = branchYs[0];
    const bottomY = branchYs[branchYs.length - 1];
    const leftRailX = 200;
    const rightRailX = 504;
    const battX = 88;
    const battMidY = Math.round((topY + bottomY) / 2);

    const branchSvg = model.branches
      .map((branch, idx) => {
        const y = branchYs[idx];
        const metricText =
          model.kind === "capacitor"
            ? `Q${idx + 1} = ${formatCharge(branch.chargeC ?? 0)}`
            : `I${idx + 1} = ${formatCurrent(branch.currentA ?? 0)}`;

        return `
        <line x1="${leftRailX}" y1="${y}" x2="${rightRailX}" y2="${y}" stroke="#0F172A" stroke-width="2.6"/>
        <circle cx="${leftRailX}" cy="${y}" r="4.5" fill="#0F172A"/>
        <circle cx="${rightRailX}" cy="${y}" r="4.5" fill="#0F172A"/>
        <line x1="${leftRailX + 18}" y1="${y}" x2="${leftRailX + 76}" y2="${y}" stroke="#059669" stroke-width="2.6" marker-end="url(#arrGreenCircuit)"/>
        <text x="${leftRailX + 48}" y="${y - 9}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11.5" font-weight="800" fill="#047857">${escXml(metricText)}</text>
        ${renderComponentSymbol(368, y, model.kind, branch.componentLabel, branch.valueDisplay)}
        <text x="368" y="${y + 28}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="#475569">V = ${escXml(vText)}</text>
      `;
      })
      .join("");

    return `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 390" width="1280" height="780">
  <defs>
    <marker id="arrGreenCircuit" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="#059669"/>
    </marker>
    <marker id="arrRedCircuit" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="#DC2626"/>
    </marker>
  </defs>

  <rect width="640" height="390" rx="16" fill="#FFFFFF"/>
  <rect x="16" y="42" width="608" height="334" rx="12" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.2"/>
  <text x="24" y="28" font-family="system-ui, sans-serif" font-size="14" font-weight="800" fill="#0F172A">
    ${escXml(title.slice(0, 42).toUpperCase())} (PARALLEL CIRCUIT)
  </text>

  <!-- Main feed and return wires -->
  <path d="M ${battX} ${battMidY - 14} L ${battX} ${topY} L ${leftRailX} ${topY}" fill="none" stroke="#0F172A" stroke-width="2.8"/>
  <path d="M ${rightRailX} ${topY} L ${rightRailX} ${bottomY + 34} L ${battX} ${bottomY + 34} L ${battX} ${battMidY + 14}" fill="none" stroke="#0F172A" stroke-width="2.8"/>
  <line x1="${leftRailX}" y1="${topY}" x2="${leftRailX}" y2="${bottomY}" stroke="#0F172A" stroke-width="2.8"/>
  <line x1="${rightRailX}" y1="${topY}" x2="${rightRailX}" y2="${bottomY}" stroke="#0F172A" stroke-width="2.8"/>

  <!-- Total current / charge arrow on supply feed -->
  <line x1="${battX + 20}" y1="${topY}" x2="${leftRailX - 24}" y2="${topY}" stroke="#DC2626" stroke-width="2.8" marker-end="url(#arrRedCircuit)"/>
  <text x="${(battX + leftRailX) / 2}" y="${topY - 10}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11.5" font-weight="800" fill="#DC2626">${escXml(totalLabel)}</text>

  <!-- Explicit node labels -->
  <text x="${leftRailX}" y="${topY - 16}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11.5" font-weight="900" fill="#1E3A8A">Node A</text>
  <text x="${rightRailX + 46}" y="${battMidY}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11.5" font-weight="900" fill="#1E3A8A">Node B</text>

  <!-- Battery on left rail -->
  <line x1="${battX - 22}" y1="${battMidY - 12}" x2="${battX + 22}" y2="${battMidY - 12}" stroke="#DC2626" stroke-width="4.5"/>
  <line x1="${battX - 12}" y1="${battMidY + 12}" x2="${battX + 12}" y2="${battMidY + 12}" stroke="#0F172A" stroke-width="3.5"/>
  <text x="${battX - 28}" y="${battMidY - 16}" font-family="system-ui, sans-serif" font-size="14" font-weight="900" fill="#DC2626">+</text>
  <text x="${battX - 26}" y="${battMidY + 26}" font-family="system-ui, sans-serif" font-size="14" font-weight="900" fill="#0F172A">-</text>
  <rect x="26" y="${battMidY + 34}" width="124" height="24" rx="7" fill="#FEF9C3" stroke="#EAB308" stroke-width="1.3"/>
  <text x="88" y="${battMidY + 50}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11.5" font-weight="800" fill="#0F172A">Source V = ${escXml(vText)}</text>

  ${branchSvg}

  <!-- Derived model summary -->
  <rect x="30" y="302" width="580" height="60" rx="10" fill="#ECFDF5" stroke="#10B981" stroke-width="1.5"/>
  <text x="320" y="324" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12.5" font-weight="900" fill="#065F46">
    ${escXml(eqLabel)}   |   ${escXml(totalLabel)}   |   Source V = ${escXml(vText)}
  </text>
  <text x="320" y="346" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11.5" font-weight="700" fill="#047857">
    ${escXml(model.summaryNote)}
  </text>
</svg>`;
  }

  // Series circuit SVG with explicit nodes and derived metrics
  const xs = model.branches.length === 2 ? [230, 410] : [180, 320, 460];
  const nodeXs =
    model.branches.length === 2 ? [110, 320, 530] : [100, 250, 390, 540];

  return `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 380" width="1280" height="760">
  <defs>
    <marker id="arrGreenSeries" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="#059669"/>
    </marker>
  </defs>
  <rect width="640" height="380" rx="16" fill="#FFFFFF"/>
  <rect x="16" y="42" width="608" height="324" rx="12" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.2"/>
  <text x="24" y="28" font-family="system-ui, sans-serif" font-size="14" font-weight="800" fill="#0F172A">
    ${escXml(title.slice(0, 42).toUpperCase())} (SERIES CIRCUIT)
  </text>

  <path d="M 100 124 L 540 124 L 540 256 L 340 256 M 300 256 L 100 256 L 100 124" fill="none" stroke="#0F172A" stroke-width="2.8"/>

  ${xs
    .map((x, idx) => {
      const b = model.branches[idx];
      return `
        ${renderComponentSymbol(x, 124, model.kind, b.componentLabel, b.valueDisplay)}
        <text x="${x}" y="160" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="#475569">V${idx + 1} = ${fmtNum(b.voltageV)} V</text>
      `;
    })
    .join("")}

  ${nodeXs
    .map(
      (nx, idx) => `
      <circle cx="${nx}" cy="124" r="3.8" fill="#1E3A8A"/>
      <text x="${nx}" y="182" text-anchor="middle" font-family="system-ui, sans-serif" font-size="10" font-weight="700" fill="#64748B">N${idx}</text>
    `
    )
    .join("")}

  <line x1="100" y1="226" x2="100" y2="170" stroke="#059669" stroke-width="2.6" marker-end="url(#arrGreenSeries)"/>
  <text x="112" y="206" font-family="system-ui, sans-serif" font-size="11.5" font-weight="800" fill="#047857">${escXml(totalLabel)}</text>

  <line x1="305" y1="236" x2="305" y2="276" stroke="#DC2626" stroke-width="4.5"/>
  <line x1="322" y1="246" x2="322" y2="266" stroke="#0F172A" stroke-width="3.5"/>
  <text x="288" y="242" font-family="system-ui, sans-serif" font-size="14" font-weight="900" fill="#DC2626">+</text>
  <text x="330" y="242" font-family="system-ui, sans-serif" font-size="14" font-weight="900" fill="#0F172A">-</text>
  <rect x="252" y="280" width="136" height="24" rx="7" fill="#FEF9C3" stroke="#EAB308" stroke-width="1.3"/>
  <text x="320" y="296" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11.5" font-weight="800" fill="#0F172A">Battery V = ${escXml(vText)}</text>

  <rect x="30" y="312" width="580" height="44" rx="10" fill="#ECFDF5" stroke="#10B981" stroke-width="1.4"/>
  <text x="320" y="330" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12" font-weight="900" fill="#065F46">
    ${escXml(eqLabel)}   |   ${escXml(totalLabel)}
  </text>
  <text x="320" y="347" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="#047857">
    ${escXml(model.summaryNote)}
  </text>
</svg>`;
}

// ============================================================================
// D06 — PHYSICS-DERIVED PROJECTILE MOTION SVG
// ============================================================================

export function computeProjectileMotion(text: string): ProjectileMetrics {
  const angleMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:°|deg(?:rees?)?)\b/i);
  const speedMatch = text.match(/(\d+(?:\.\d+)?)\s*m\/s\b/i);
  const gMatch = text.match(/\bg\s*=\s*(\d+(?:\.\d+)?)/i);

  const angleDeg = Math.max(
    5,
    Math.min(85, angleMatch ? parseFloat(angleMatch[1]) : 45)
  );
  const speed = Math.max(1, speedMatch ? parseFloat(speedMatch[1]) : 20);
  const g = Math.max(0.1, gMatch ? parseFloat(gMatch[1]) : 9.8);

  const rad = (angleDeg * Math.PI) / 180;
  const ux = speed * Math.cos(rad);
  const uy = speed * Math.sin(rad);
  const timeOfFlight = (2 * uy) / g;
  const maxHeight = (uy * uy) / (2 * g);
  const range = ux * timeOfFlight;

  const steps = 40;
  const points: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * timeOfFlight;
    const x = ux * t;
    const y = Math.max(0, uy * t - 0.5 * g * t * t);
    points.push({ x, y });
  }

  return { speed, angleDeg, g, ux, uy, timeOfFlight, maxHeight, range, points };
}

export function buildProjectileSvg(text: string, title: string): string {
  const p = computeProjectileMotion(text);
  const originX = 68;
  const originY = 274;
  const maxPlotW = 472; // x up to 540 (safe inside 624)
  const maxPlotH = 178; // y down to 96 (safe below title/header)

  // Isotropic 1:1 scale so the geometric launch angle and H/R ratio are exact
  const scale = Math.min(
    maxPlotW / Math.max(p.range, 1e-3),
    maxPlotH / Math.max(p.maxHeight, 1e-3)
  );

  const toSvgX = (x: number) => originX + x * scale;
  const toSvgY = (y: number) => originY - y * scale;

  const pathPoints = p.points
    .map((pt) => `${fmtNum(toSvgX(pt.x), 1)},${fmtNum(toSvgY(pt.y), 1)}`)
    .join(" ");

  const landX = toSvgX(p.range);
  const apexX = toSvgX(p.range / 2);
  const apexY = toSvgY(p.maxHeight);

  // Launch velocity tangent vector along true angle θ
  const rad = (p.angleDeg * Math.PI) / 180;
  const vecLen = Math.max(58, Math.min(108, 42 + p.speed * 1.6));
  const vecEndX = Math.min(590, originX + vecLen * Math.cos(rad));
  const vecEndY = Math.max(70, originY - vecLen * Math.sin(rad));

  // Angle arc near origin
  const arcR = 32;
  const arcEndX = originX + arcR * Math.cos(rad);
  const arcEndY = originY - arcR * Math.sin(rad);
  const angleLabelX = originX + (arcR + 20) * Math.cos(rad / 2);
  const angleLabelY = originY - (arcR + 14) * Math.sin(rad / 2);

  // Apex callout safely clamped inside canvas
  const hBoxW = 148;
  const hBoxX = Math.max(82, Math.min(606 - hBoxW, apexX - hBoxW / 2));
  const hBoxY = Math.max(56, apexY - 46);

  // Velocity label safely clamped inside canvas
  const uLabelX = Math.max(106, Math.min(550, vecEndX + 10));
  const uLabelY = Math.max(66, Math.min(originY - 18, vecEndY - 6));

  return `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 380" width="1280" height="760">
  <defs>
    <marker id="arrRedProj" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="#DC2626"/>
    </marker>
  </defs>
  <rect width="640" height="380" rx="16" fill="#FFFFFF"/>
  <rect x="16" y="42" width="608" height="324" rx="12" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.2"/>
  <text x="24" y="28" font-family="system-ui, sans-serif" font-size="13.5" font-weight="800" fill="#0F172A">
    ${escXml(title.slice(0, 38).toUpperCase())} (u = ${fmtNum(p.speed)} m/s, θ = ${fmtNum(p.angleDeg)}°, g = ${fmtNum(p.g)} m/s²)
  </text>

  <!-- Axes -->
  <line x1="${originX}" y1="${originY}" x2="588" y2="${originY}" stroke="#0F172A" stroke-width="2.2"/>
  <line x1="${originX}" y1="${originY}" x2="${originX}" y2="68" stroke="#0F172A" stroke-width="2.2"/>
  <text x="606" y="295" text-anchor="end" font-family="system-ui, sans-serif" font-size="11.5" font-weight="800" fill="#0F172A">X (meters)</text>
  <text x="${originX - 10}" y="76" text-anchor="end" font-family="system-ui, sans-serif" font-size="11.5" font-weight="800" fill="#0F172A">Y (m)</text>
  <text x="606" y="64" text-anchor="end" font-family="system-ui, sans-serif" font-size="10.5" font-weight="700" fill="#475569">1:1 scale · level ground · no air drag</text>

  <!-- Computed parabolic trajectory -->
  <polyline points="${pathPoints}" fill="none" stroke="#2563EB" stroke-width="3.2" stroke-dasharray="7 4"/>

  <!-- Launch tangent velocity vector -->
  <line x1="${originX}" y1="${originY}" x2="${fmtNum(vecEndX, 1)}" y2="${fmtNum(vecEndY, 1)}" stroke="#DC2626" stroke-width="3.2" marker-end="url(#arrRedProj)"/>
  <path d="M ${originX + arcR} ${originY} A ${arcR} ${arcR} 0 0 0 ${fmtNum(arcEndX, 1)} ${fmtNum(arcEndY, 1)}" fill="none" stroke="#0F172A" stroke-width="1.6"/>
  <text x="${fmtNum(angleLabelX, 1)}" y="${fmtNum(angleLabelY, 1)}" font-family="system-ui, sans-serif" font-size="11.5" font-weight="800" fill="#0F172A">θ = ${fmtNum(p.angleDeg)}°</text>
  <text x="${fmtNum(uLabelX, 1)}" y="${fmtNum(uLabelY, 1)}" font-family="system-ui, sans-serif" font-size="12" font-weight="800" fill="#DC2626">u = ${fmtNum(p.speed)} m/s</text>

  <!-- Max height guide -->
  <line x1="${fmtNum(apexX, 1)}" y1="${fmtNum(apexY, 1)}" x2="${fmtNum(apexX, 1)}" y2="${originY}" stroke="#059669" stroke-width="2" stroke-dasharray="5 4"/>
  <circle cx="${fmtNum(apexX, 1)}" cy="${fmtNum(apexY, 1)}" r="5" fill="#059669"/>
  <rect x="${fmtNum(hBoxX, 1)}" y="${fmtNum(hBoxY, 1)}" width="${hBoxW}" height="36" rx="8" fill="#ECFDF5" stroke="#10B981" stroke-width="1.4"/>
  <text x="${fmtNum(hBoxX + hBoxW / 2, 1)}" y="${fmtNum(hBoxY + 15, 1)}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11.5" font-weight="800" fill="#065F46">H = ${fmtNum(p.maxHeight)} m</text>
  <text x="${fmtNum(hBoxX + hBoxW / 2, 1)}" y="${fmtNum(hBoxY + 29, 1)}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="10" font-weight="700" fill="#047857">v_y = 0 at apex</text>

  <!-- Landing marker -->
  <circle cx="${fmtNum(landX, 1)}" cy="${originY}" r="4.5" fill="#1D4ED8"/>
  <text x="${fmtNum(Math.min(548, landX), 1)}" y="${originY + 17}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" font-weight="800" fill="#1D4ED8">R = ${fmtNum(p.range)} m</text>

  <!-- Computed summary strip -->
  <rect x="30" y="310" width="580" height="44" rx="10" fill="#FEF9C3" stroke="#EAB308" stroke-width="1.4"/>
  <text x="320" y="328" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12" font-weight="900" fill="#0F172A">
    Range R = ${fmtNum(p.range)} m   |   Max Height H = ${fmtNum(p.maxHeight)} m   |   Flight Time T = ${fmtNum(p.timeOfFlight)} s
  </text>
  <text x="320" y="346" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="#854D0E">
    u_x = ${fmtNum(p.ux)} m/s   |   u_y = ${fmtNum(p.uy)} m/s   |   Assumes g = ${fmtNum(p.g)} m/s² &amp; equal launch/landing height
  </text>
</svg>`;
}

// ============================================================================
// EXISTING MATH GEOMETRY SVGS (PRESERVED)
// ============================================================================

export function buildSkewLinesSvg(title: string): string {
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

export function buildCylinderSvg(text: string, title: string): string {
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

export function buildConeSvg(title: string): string {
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

export function buildParabolaRectSvg(text: string, title: string): string {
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

export function buildSemicircleRectSvg(text: string, title: string): string {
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

export function buildTriangleRectSvg(text: string, title: string): string {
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

// ============================================================================
// D08 — VERIFIED CYCLE TEMPLATE & EXPLICIT CONCEPT OUTLINE FALLBACK
// ============================================================================

interface CycleTemplate {
  defaultStages: string[];
  edgeLabels: Record<string, string>;
}

const VERIFIED_CYCLE_TEMPLATES: Array<{ pattern: RegExp; template: CycleTemplate }> = [
  {
    pattern: /\bwater\s+cycle\b|\bhydrologic(?:al)?\s+cycle\b/i,
    template: {
      defaultStages: ["Evaporation", "Condensation", "Precipitation", "Collection"],
      edgeLabels: {
        "evaporation->condensation": "Vapor rises & cools",
        "condensation->precipitation": "Droplets fall as rain/snow",
        "precipitation->evaporation": "Runoff & collection",
        "precipitation->collection": "Surface runoff & seepage",
        "collection->evaporation": "Solar heating",
      },
    },
  },
  {
    pattern: /\bcarbon\s+cycle\b/i,
    template: {
      defaultStages: ["Photosynthesis", "Consumption", "Respiration & Decay", "Atmospheric CO₂"],
      edgeLabels: {},
    },
  },
  {
    pattern: /\bnitrogen\s+cycle\b/i,
    template: {
      defaultStages: ["Nitrogen Fixation", "Nitrification", "Assimilation", "Denitrification"],
      edgeLabels: {},
    },
  },
  {
    pattern: /\brock\s+cycle\b/i,
    template: {
      defaultStages: ["Igneous Rock", "Weathering & Erosion", "Sedimentary Rock", "Metamorphic Rock"],
      edgeLabels: {},
    },
  },
  {
    pattern: /\bcell\s+cycle\b/i,
    template: {
      defaultStages: ["G1 Phase", "S Phase (DNA Synthesis)", "G2 Phase", "M Phase (Mitosis)"],
      edgeLabels: {},
    },
  },
];

function buildDirectedCycleSvg(
  title: string,
  stages: string[],
  edgeLabels: Record<string, string>
): string {
  const cleanStages = stages.slice(0, 6);
  const n = cleanStages.length;
  const cx = 320;
  const cy = 202;
  const rx = 182;
  const ry = 92;
  const boxW = 148;
  const boxH = 42;

  const palette = [
    { bg: "#EFF6FF", border: "#2563EB", text: "#1E3A8A" },
    { bg: "#ECFDF5", border: "#059669", text: "#065F46" },
    { bg: "#FEF9C3", border: "#D97706", text: "#92400E" },
    { bg: "#F5F3FF", border: "#7C3AED", text: "#5B21B6" },
    { bg: "#FFF1F2", border: "#E11D48", text: "#9F1239" },
    { bg: "#ECFEFF", border: "#0891B2", text: "#155E75" },
  ];

  const nodes = cleanStages.map((label, idx) => {
    const angle = -Math.PI / 2 + (2 * Math.PI * idx) / n;
    return {
      label,
      angle,
      x: cx + rx * Math.cos(angle),
      y: cy + ry * Math.sin(angle),
      color: palette[idx % palette.length],
    };
  });

  // Directed curved arrows closing the cycle (i -> (i+1) % n)
  const arrowsSvg = nodes
    .map((from, idx) => {
      const to = nodes[(idx + 1) % n];
      const midAngle =
        from.angle +
        (((to.angle - from.angle + 2 * Math.PI) % (2 * Math.PI)) / 2);

      // Start & end points inset along the chord so arrowheads land cleanly near each box
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const dist = Math.hypot(dx, dy) || 1;
      const pad = 62;
      const sx = from.x + (dx / dist) * Math.min(pad, dist * 0.34);
      const sy = from.y + (dy / dist) * Math.min(pad, dist * 0.34);
      const ex = to.x - (dx / dist) * Math.min(pad, dist * 0.34);
      const ey = to.y - (dy / dist) * Math.min(pad, dist * 0.34);

      const ctrlX = cx + (rx + 42) * Math.cos(midAngle);
      const ctrlY = cy + (ry + 36) * Math.sin(midAngle);

      const key = `${from.label.trim().toLowerCase()}->${to.label.trim().toLowerCase()}`;
      const edgeText = edgeLabels[key] ?? "";
      const labelX = Math.max(92, Math.min(548, 0.25 * sx + 0.5 * ctrlX + 0.25 * ex));
      const labelY = Math.max(78, Math.min(326, 0.25 * sy + 0.5 * ctrlY + 0.25 * ey));

      return `
      <path d="M ${fmtNum(sx, 1)} ${fmtNum(sy, 1)} Q ${fmtNum(ctrlX, 1)} ${fmtNum(ctrlY, 1)} ${fmtNum(ex, 1)} ${fmtNum(ey, 1)}" fill="none" stroke="#1D4ED8" stroke-width="2.6" marker-end="url(#cycleArrow)"/>
      ${
        edgeText
          ? `<rect x="${fmtNum(labelX - 66, 1)}" y="${fmtNum(labelY - 10, 1)}" width="132" height="19" rx="6" fill="#FFFFFF" fill-opacity="0.94" stroke="#CBD5E1" stroke-width="1"/>
             <text x="${fmtNum(labelX, 1)}" y="${fmtNum(labelY + 3, 1)}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="9.5" font-weight="700" fill="#334155">${escXml(edgeText)}</text>`
          : ""
      }
    `;
    })
    .join("");

  const nodesSvg = nodes
    .map(
      (node, idx) => `
      <g>
        <rect x="${fmtNum(node.x - boxW / 2, 1)}" y="${fmtNum(node.y - boxH / 2, 1)}" width="${boxW}" height="${boxH}" rx="12" fill="${node.color.bg}" stroke="${node.color.border}" stroke-width="2"/>
        <circle cx="${fmtNum(node.x - boxW / 2 + 18, 1)}" cy="${fmtNum(node.y, 1)}" r="10" fill="${node.color.border}"/>
        <text x="${fmtNum(node.x - boxW / 2 + 18, 1)}" y="${fmtNum(node.y + 4, 1)}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" font-weight="800" fill="#FFFFFF">${idx + 1}</text>
        <text x="${fmtNum(node.x + 10, 1)}" y="${fmtNum(node.y + 4, 1)}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="12" font-weight="800" fill="${node.color.text}">${escXml(node.label.slice(0, 18))}</text>
      </g>
    `
    )
    .join("");

  return `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 380" width="1280" height="760">
  <defs>
    <marker id="cycleArrow" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="#1D4ED8"/>
    </marker>
  </defs>
  <rect width="640" height="380" rx="16" fill="#FFFFFF"/>
  <rect x="16" y="42" width="608" height="324" rx="12" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.3"/>

  <text x="24" y="28" font-family="system-ui, sans-serif" font-size="14" font-weight="900" fill="#0F172A">
    ${escXml(title.slice(0, 42).toUpperCase())} — CYCLE DIAGRAM
  </text>
  <rect x="444" y="10" width="180" height="24" rx="7" fill="#EFF6FF" stroke="#3B82F6" stroke-width="1.2"/>
  <text x="534" y="26" text-anchor="middle" font-family="system-ui, sans-serif" font-size="10.5" font-weight="800" fill="#1E40AF">DIRECTED CYCLE TEMPLATE</text>

  ${arrowsSvg}
  ${nodesSvg}

  <circle cx="${cx}" cy="${cy}" r="30" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.3" stroke-dasharray="4 3"/>
  <text x="${cx}" y="${cy - 2}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="10" font-weight="800" fill="#334155">Continuous</text>
  <text x="${cx}" y="${cy + 11}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="10" font-weight="800" fill="#1D4ED8">Cycle</text>
</svg>`;
}

export function buildStructuredConceptSvg(
  title: string,
  labels: string[]
): string {
  const matchedCycle = VERIFIED_CYCLE_TEMPLATES.find((entry) =>
    entry.pattern.test(title)
  );
  const isGenericCycle = !matchedCycle && /\bcycle\b/i.test(title);

  if (matchedCycle || (isGenericCycle && labels.length >= 3)) {
    const stages =
      labels.length >= 3
        ? labels
        : matchedCycle?.template.defaultStages ?? labels;
    return buildDirectedCycleSvg(
      title,
      stages,
      matchedCycle?.template.edgeLabels ?? {}
    );
  }

  // Non-cycle fallback: explicitly identified as an outline (not a verified diagram)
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
      const y = 98 + idx * 50;
      const c = colors[idx % colors.length];
      return `
      <g>
        <rect x="44" y="${y}" width="552" height="40" rx="10" fill="${c.bg}" stroke="${c.border}" stroke-width="1.6"/>
        <circle cx="70" cy="${y + 20}" r="11" fill="${c.border}"/>
        <text x="70" y="${y + 24}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11.5" font-weight="800" fill="#FFFFFF">${idx + 1}</text>
        <text x="94" y="${y + 25}" font-family="system-ui, sans-serif" font-size="13.5" font-weight="800" fill="${c.text}">${escXml(lbl.slice(0, 56))}</text>
      </g>`;
    })
    .join("");

  return `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 380" width="1280" height="760">
  <rect width="640" height="380" rx="16" fill="#FFFFFF"/>
  <rect x="16" y="16" width="608" height="348" rx="14" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.4"/>
  <rect x="44" y="28" width="248" height="22" rx="6" fill="#FEF3C7" stroke="#D97706" stroke-width="1.2"/>
  <text x="168" y="43" text-anchor="middle" font-family="system-ui, sans-serif" font-size="10.5" font-weight="900" fill="#92400E">CONCEPT OUTLINE (NO VERIFIED DIAGRAM)</text>
  <text x="44" y="72" font-family="system-ui, sans-serif" font-size="16" font-weight="900" fill="#0F172A">
    ${escXml(title.slice(0, 48))} — Outline
  </text>
  <text x="44" y="88" font-family="system-ui, sans-serif" font-size="10.5" font-weight="600" fill="#64748B">
    Verified textbook diagram unavailable; showing structured study outline instead.
  </text>
  ${rows}
</svg>`;
}

export function tryBuildExactDiagramSvg(data: {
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
    /\b(capacitors?|capacitance|resistors?|ohm'?s\s+law|series.*(?:battery|circuit|resistors?|capacitors?)|parallel.*(?:battery|circuit|resistors?|capacitors?))\b/i.test(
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