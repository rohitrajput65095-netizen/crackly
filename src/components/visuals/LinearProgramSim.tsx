"use client";

import { useId, useMemo, useState } from "react";
import {
  formatNumericTick,
  generateNiceTicks,
  type Point2D,
} from "@/lib/graphEngine";
import type { LinearConstraint, LinearProgramSpec } from "@/types/lesson";

const VB_W = 680;
const VB_H = 380;
const PAD = { top: 30, right: 34, bottom: 50, left: 58 };
const PLOT_W = VB_W - PAD.left - PAD.right;
const PLOT_H = VB_H - PAD.top - PAD.bottom;

const LINE_COLORS = ["#1D4ED8", "#0F766E", "#7C3AED", "#BE123C", "#B45309"];

interface HalfPlane {
  a: number;
  b: number;
  rhs: number; // normalized to a*x + b*y <= rhs
}

interface CornerEvaluation {
  x: number;
  y: number;
  z: number;
  isOptimal: boolean;
}

function cleanZero(v: number): number {
  return Math.abs(v) < 1e-8 ? 0 : Math.round(v * 10000) / 10000;
}

function formatConstraintEq(c: LinearConstraint): string {
  if (c.label?.trim()) return c.label.trim();
  const parts: string[] = [];
  if (Math.abs(c.a) > 1e-9) {
    parts.push(
      c.a === 1 ? "x" : c.a === -1 ? "-x" : `${formatNumericTick(c.a)}x`
    );
  }
  if (Math.abs(c.b) > 1e-9) {
    const sign = c.b > 0 ? (parts.length ? " + " : "") : parts.length ? " - " : "-";
    const absB = Math.abs(c.b);
    parts.push(`${sign}${absB === 1 ? "y" : `${formatNumericTick(absB)}y`}`);
  }
  const opSym = c.op === ">=" ? "≥" : "≤";
  return `${parts.join("") || "0"} ${opSym} ${formatNumericTick(c.rhs)}`;
}

function formatObjectiveEq(spec: LinearProgramSpec): string {
  if (spec.objectiveLabel?.trim()) return spec.objectiveLabel.trim();
  const xPart =
    spec.cx === 1 ? "x" : spec.cx === -1 ? "-x" : `${formatNumericTick(spec.cx)}x`;
  const ySign = spec.cy >= 0 ? " + " : " - ";
  const absY = Math.abs(spec.cy);
  const yPart = absY === 1 ? "y" : `${formatNumericTick(absY)}y`;
  return `Z = ${xPart}${ySign}${yPart}`;
}

/**
 * Exact Sutherland-Hodgman 2D polygon clipping against a*x + b*y <= rhs.
 */
function clipPolygonByHalfPlane(poly: Point2D[], hp: HalfPlane): Point2D[] {
  if (poly.length === 0) return [];
  const evalHP = (p: Point2D) => hp.a * p.x + hp.b * p.y - hp.rhs;
  const EPS = 1e-7;
  const out: Point2D[] = [];

  for (let i = 0; i < poly.length; i++) {
    const curr = poly[i];
    const next = poly[(i + 1) % poly.length];
    const dCurr = evalHP(curr);
    const dNext = evalHP(next);
    const currIn = dCurr <= EPS;
    const nextIn = dNext <= EPS;

    if (currIn) out.push(curr);

    if ((currIn && !nextIn) || (!currIn && nextIn)) {
      const denom = dCurr - dNext;
      if (Math.abs(denom) > 1e-12) {
        const t = dCurr / denom;
        out.push({
          x: curr.x + t * (next.x - curr.x),
          y: curr.y + t * (next.y - curr.y),
        });
      }
    }
  }

  // Deduplicate adjacent tiny segments
  const cleaned: Point2D[] = [];
  for (const pt of out) {
    const prev = cleaned[cleaned.length - 1];
    if (!prev || Math.hypot(pt.x - prev.x, pt.y - prev.y) > 1e-5) {
      cleaned.push(pt);
    }
  }
  if (
    cleaned.length > 1 &&
    Math.hypot(
      cleaned[0].x - cleaned[cleaned.length - 1].x,
      cleaned[0].y - cleaned[cleaned.length - 1].y
    ) < 1e-5
  ) {
    cleaned.pop();
  }
  return cleaned;
}

/**
 * Clips an infinite line a*x + b*y = rhs cleanly to the viewport rectangle.
 */
function clipLineToViewport(
  a: number,
  b: number,
  rhs: number,
  xMin: number,
  xMax: number,
  yMin: number,
  yMax: number
): [Point2D, Point2D] | null {
  const hits: Point2D[] = [];
  const EPS = 1e-5;

  const tryPush = (x: number, y: number) => {
    if (
      !Number.isFinite(x) ||
      !Number.isFinite(y) ||
      x < xMin - EPS ||
      x > xMax + EPS ||
      y < yMin - EPS ||
      y > yMax + EPS
    ) {
      return;
    }
    if (!hits.some((p) => Math.hypot(p.x - x, p.y - y) < 1e-3)) {
      hits.push({ x, y });
    }
  };

  if (Math.abs(b) > 1e-9) {
    tryPush(xMin, (rhs - a * xMin) / b);
    tryPush(xMax, (rhs - a * xMax) / b);
  }
  if (Math.abs(a) > 1e-9) {
    tryPush((rhs - b * yMin) / a, yMin);
    tryPush((rhs - b * yMax) / a, yMax);
  }

  return hits.length >= 2 ? [hits[0], hits[1]] : null;
}

function solveLinearProgram(spec: LinearProgramSpec) {
  const halfPlanes: HalfPlane[] = spec.constraints.map((c) =>
    c.op === ">="
      ? { a: -c.a, b: -c.b, rhs: -c.rhs }
      : { a: c.a, b: c.b, rhs: c.rhs }
  );

  if (spec.nonNegative) {
    halfPlanes.push({ a: -1, b: 0, rhs: 0 }); // x >= 0
    halfPlanes.push({ a: 0, b: -1, rhs: 0 }); // y >= 0
  }

  // Estimate natural scale from positive intercepts
  const positiveIntercepts: number[] = [];
  for (const c of spec.constraints) {
    if (Math.abs(c.a) > 1e-9) {
      const xi = c.rhs / c.a;
      if (Number.isFinite(xi) && xi > 0 && xi < 1e5) positiveIntercepts.push(xi);
    }
    if (Math.abs(c.b) > 1e-9) {
      const yi = c.rhs / c.b;
      if (Number.isFinite(yi) && yi > 0 && yi < 1e5) positiveIntercepts.push(yi);
    }
  }
  const baseScale = Math.max(8, ...positiveIntercepts, 10);
  const M = baseScale * 12;

  let poly: Point2D[] = spec.nonNegative
    ? [
        { x: 0, y: 0 },
        { x: M, y: 0 },
        { x: M, y: M },
        { x: 0, y: M },
      ]
    : [
        { x: -M, y: -M },
        { x: M, y: -M },
        { x: M, y: M },
        { x: -M, y: M },
      ];

  for (const hp of halfPlanes) {
    poly = clipPolygonByHalfPlane(poly, hp);
    if (poly.length === 0) break;
  }

  const hitsArtificialBound = (p: Point2D) =>
    Math.abs(p.x) > M * 0.92 || Math.abs(p.y) > M * 0.92;
  const isBounded = poly.length >= 3 && !poly.some(hitsArtificialBound);

  const realVertices = poly
    .filter((p) => !hitsArtificialBound(p))
    .map((p) => ({ x: cleanZero(p.x), y: cleanZero(p.y) }));

  // Evaluate Z at all real corner points
  const evals: CornerEvaluation[] = realVertices.map((v) => ({
    x: v.x,
    y: v.y,
    z: cleanZero(spec.cx * v.x + spec.cy * v.y),
    isOptimal: false,
  }));

  let optimalZ: number | null = null;
  if (evals.length > 0) {
    optimalZ =
      spec.sense === "max"
        ? Math.max(...evals.map((e) => e.z))
        : Math.min(...evals.map((e) => e.z));
    for (const e of evals) {
      if (Math.abs(e.z - optimalZ) < 1e-6) e.isOptimal = true;
    }
  }

  // Derive clean, well-proportioned viewport covering all real vertices + visible intercepts
  const maxVertX = Math.max(1, ...realVertices.map((v) => v.x));
  const maxVertY = Math.max(1, ...realVertices.map((v) => v.y));
  const minVertX = Math.min(0, ...realVertices.map((v) => v.x));
  const minVertY = Math.min(0, ...realVertices.map((v) => v.y));

  // Include nearby intercepts (within 2.1x of feasible region) so constraint lines look natural
  let maxDisplayX = maxVertX;
  let maxDisplayY = maxVertY;
  for (const c of spec.constraints) {
    if (Math.abs(c.a) > 1e-9) {
      const xi = c.rhs / c.a;
      if (xi > maxDisplayX && xi <= maxVertX * 2.1) maxDisplayX = xi;
    }
    if (Math.abs(c.b) > 1e-9) {
      const yi = c.rhs / c.b;
      if (yi > maxDisplayY && yi <= maxVertY * 2.1) maxDisplayY = yi;
    }
  }

  const viewXMin = spec.nonNegative
    ? -Math.max(0.6, maxDisplayX * 0.09)
    : minVertX - Math.max(1, (maxDisplayX - minVertX) * 0.15);
  const viewXMax = maxDisplayX + Math.max(1, maxDisplayX * 0.18);
  const viewYMin = spec.nonNegative
    ? -Math.max(0.6, maxDisplayY * 0.1)
    : minVertY - Math.max(1, (maxDisplayY - minVertY) * 0.15);
  const viewYMax = maxDisplayY + Math.max(1, maxDisplayY * 0.18);

  // Clip display polygon strictly to viewport (handles unbounded regions smoothly)
  let displayPoly = [...poly];
  displayPoly = clipPolygonByHalfPlane(displayPoly, { a: 1, b: 0, rhs: viewXMax });
  displayPoly = clipPolygonByHalfPlane(displayPoly, { a: -1, b: 0, rhs: -viewXMin });
  displayPoly = clipPolygonByHalfPlane(displayPoly, { a: 0, b: 1, rhs: viewYMax });
  displayPoly = clipPolygonByHalfPlane(displayPoly, { a: 0, b: -1, rhs: -viewYMin });

  const xTicks = generateNiceTicks(viewXMin, viewXMax, 6);
  const yTicks = generateNiceTicks(viewYMin, viewYMax, 5);

  const lines = spec.constraints.map((c, idx) => ({
    constraint: c,
    label: formatConstraintEq(c),
    color: LINE_COLORS[idx % LINE_COLORS.length],
    segment: clipLineToViewport(
      c.a,
      c.b,
      c.rhs,
      viewXMin,
      viewXMax,
      viewYMin,
      viewYMax
    ),
  }));

  // Polygon centroid for smart outward label placement
  const centroid =
    realVertices.length > 0
      ? {
          x:
            realVertices.reduce((acc, v) => acc + v.x, 0) / realVertices.length,
          y:
            realVertices.reduce((acc, v) => acc + v.y, 0) / realVertices.length,
        }
      : { x: maxDisplayX / 2, y: maxDisplayY / 2 };

  return {
    viewXMin,
    viewXMax,
    viewYMin,
    viewYMax,
    xTicks,
    yTicks,
    displayPoly,
    evals,
    optimalZ,
    isBounded,
    lines,
    centroid,
  };
}

export function LinearProgramSim({
  spec,
  title,
  caption,
}: {
  spec: LinearProgramSpec;
  title?: string;
  caption?: string | null;
}) {
  const clipId = useId();
  const solved = useMemo(() => solveLinearProgram(spec), [spec]);
  const [hoverPt, setHoverPt] = useState<Point2D | null>(null);

  const xSpan = Math.max(1e-9, solved.viewXMax - solved.viewXMin);
  const ySpan = Math.max(1e-9, solved.viewYMax - solved.viewYMin);

  const toSvgX = (x: number) =>
    PAD.left + ((x - solved.viewXMin) / xSpan) * PLOT_W;
  const toSvgY = (y: number) =>
    PAD.top + PLOT_H - ((y - solved.viewYMin) / ySpan) * PLOT_H;

  const xAxisY =
    solved.viewYMin <= 0 && solved.viewYMax >= 0
      ? toSvgY(0)
      : PAD.top + PLOT_H;
  const yAxisX =
    solved.viewXMin <= 0 && solved.viewXMax >= 0 ? toSvgX(0) : PAD.left;

  const polyPath =
    solved.displayPoly.length >= 3
      ? solved.displayPoly
          .map(
            (p, idx) =>
              `${idx === 0 ? "M" : "L"} ${toSvgX(p.x).toFixed(2)} ${toSvgY(p.y).toFixed(2)}`
          )
          .join(" ") + " Z"
      : "";

  const optimalVertex = solved.evals.find((e) => e.isOptimal) ?? null;

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const svgX = ((e.clientX - rect.left) / rect.width) * VB_W;
    const svgY = ((e.clientY - rect.top) / rect.height) * VB_H;
    if (
      svgX < PAD.left ||
      svgX > VB_W - PAD.right ||
      svgY < PAD.top ||
      svgY > PAD.top + PLOT_H
    ) {
      setHoverPt(null);
      return;
    }
    const mx = solved.viewXMin + ((svgX - PAD.left) / PLOT_W) * xSpan;
    const my = solved.viewYMin + ((PAD.top + PLOT_H - svgY) / PLOT_H) * ySpan;
    setHoverPt({ x: mx, y: my });
  };

  const hoverZ =
    hoverPt !== null
      ? Math.round((spec.cx * hoverPt.x + spec.cy * hoverPt.y) * 100) / 100
      : null;

  const isHoverFeasible = useMemo(() => {
    if (!hoverPt) return false;
    if (spec.nonNegative && (hoverPt.x < -1e-4 || hoverPt.y < -1e-4)) {
      return false;
    }
    return spec.constraints.every((c) => {
      const val = c.a * hoverPt.x + c.b * hoverPt.y;
      return c.op === ">=" ? val >= c.rhs - 1e-4 : val <= c.rhs + 1e-4;
    });
  }, [hoverPt, spec]);

  return (
    <div className="flex flex-col gap-3 bg-[#FAF9F6] p-4 sm:p-5">
      {/* Top Legend & Optimal Answer Readout */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          {title && <span className="mr-1 font-extrabold text-ink">{title}</span>}
          <span className="rounded-full border border-paper-line bg-white px-2.5 py-0.5 font-mono text-[11px] font-bold text-ink">
            {spec.sense === "max" ? "Max" : "Min"} {formatObjectiveEq(spec)}
          </span>
          {solved.lines.map((ln, idx) => (
            <span
              key={idx}
              className="inline-flex items-center gap-1.5 rounded-full border border-paper-line bg-white px-2.5 py-0.5 font-mono text-[10.5px] font-bold text-ink"
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: ln.color }}
              />
              {ln.label}
            </span>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
          {optimalVertex && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 text-emerald-900">
              <span className="h-2 w-2 rounded-full bg-emerald-600" />
              {spec.sense === "max" ? "Z_max" : "Z_min"} ={" "}
              {formatNumericTick(optimalVertex.z)} at (
              {formatNumericTick(optimalVertex.x)},{" "}
              {formatNumericTick(optimalVertex.y)})
            </span>
          )}
          {hoverPt && hoverZ !== null && (
            <span className="rounded-full bg-ink px-2.5 py-0.5 font-mono text-[10.5px] text-paper">
              ({formatNumericTick(Math.round(hoverPt.x * 10) / 10)},{" "}
              {formatNumericTick(Math.round(hoverPt.y * 10) / 10)}) • Z ={" "}
              {formatNumericTick(hoverZ)} {isHoverFeasible ? "✓" : "✕"}
            </span>
          )}
        </div>
      </div>

      {/* Exact Coordinate Plane SVG */}
      <div className="overflow-hidden rounded-2xl border border-paper-line bg-white">
        <svg
          viewBox={`0 0 ${VB_W} ${VB_H}`}
          className="h-auto w-full select-none"
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setHoverPt(null)}
          role="img"
          aria-label="Linear Programming Feasible Region Graph"
        >
          <defs>
            <clipPath id={clipId}>
              <rect x={PAD.left} y={PAD.top} width={PLOT_W} height={PLOT_H} />
            </clipPath>
          </defs>

          {/* Clean Nice-Tick Gridlines */}
          <g stroke="#EEEDE9" strokeWidth="1">
            {solved.xTicks.map((t, idx) => {
              const px = toSvgX(t.value);
              return (
                <line
                  key={`gx-${idx}`}
                  x1={px}
                  y1={PAD.top}
                  x2={px}
                  y2={PAD.top + PLOT_H}
                />
              );
            })}
            {solved.yTicks.map((t, idx) => {
              const py = toSvgY(t.value);
              return (
                <line
                  key={`gy-${idx}`}
                  x1={PAD.left}
                  y1={py}
                  x2={PAD.left + PLOT_W}
                  y2={py}
                />
              );
            })}
          </g>

          {/* Clipped Feasible Polygon & All Constraint Boundary Lines */}
          <g clipPath={`url(#${clipId})`}>
            {polyPath && (
              <path
                d={polyPath}
                fill="#2563EB"
                fillOpacity="0.18"
                stroke="#1D4ED8"
                strokeWidth="2"
              />
            )}

            {solved.lines.map((ln, idx) => {
              if (!ln.segment) return null;
              const [p1, p2] = ln.segment;
              return (
                <line
                  key={`line-${idx}`}
                  x1={toSvgX(p1.x)}
                  y1={toSvgY(p1.y)}
                  x2={toSvgX(p2.x)}
                  y2={toSvgY(p2.y)}
                  stroke={ln.color}
                  strokeWidth="2.2"
                  strokeDasharray="6 4"
                  opacity="0.9"
                />
              );
            })}

            {/* Feasible Region Watermark Label inside polygon */}
            {solved.displayPoly.length >= 3 && (
              <text
                x={toSvgX(solved.centroid.x)}
                y={toSvgY(solved.centroid.y)}
                textAnchor="middle"
                fontSize="11"
                fontWeight="800"
                fill="#1E40AF"
                opacity="0.72"
              >
                {solved.isBounded ? "Feasible Region" : "Feasible (Unbounded)"}
              </text>
            )}
          </g>

          {/* Axes */}
          <line
            x1={PAD.left}
            y1={xAxisY}
            x2={PAD.left + PLOT_W}
            y2={xAxisY}
            stroke="#57534E"
            strokeWidth="1.5"
          />
          <line
            x1={yAxisX}
            y1={PAD.top}
            x2={yAxisX}
            y2={PAD.top + PLOT_H}
            stroke="#57534E"
            strokeWidth="1.5"
          />

          {/* X-Axis Ticks */}
          <g>
            {solved.xTicks.map((t, idx) => {
              const px = toSvgX(t.value);
              return (
                <g key={`xt-${idx}`}>
                  <line
                    x1={px}
                    y1={PAD.top + PLOT_H}
                    x2={px}
                    y2={PAD.top + PLOT_H + 5}
                    stroke="#57534E"
                    strokeWidth="1.2"
                  />
                  <text
                    x={px}
                    y={PAD.top + PLOT_H + 19}
                    textAnchor="middle"
                    fontSize="10.5"
                    fontWeight="600"
                    fill="#57534E"
                  >
                    {t.label}
                  </text>
                </g>
              );
            })}
            <text
              x={PAD.left + PLOT_W}
              y={PAD.top + PLOT_H + 37}
              textAnchor="end"
              fontSize="11"
              fontWeight="700"
              fill="#1A1A1A"
            >
              {spec.xLabel || "x"}
            </text>
          </g>

          {/* Y-Axis Ticks */}
          <g>
            {solved.yTicks.map((t, idx) => {
              const py = toSvgY(t.value);
              return (
                <g key={`yt-${idx}`}>
                  <line
                    x1={PAD.left - 5}
                    y1={py}
                    x2={PAD.left}
                    y2={py}
                    stroke="#57534E"
                    strokeWidth="1.2"
                  />
                  <text
                    x={PAD.left - 9}
                    y={py + 3.5}
                    textAnchor="end"
                    fontSize="10.5"
                    fontWeight="600"
                    fill="#57534E"
                  >
                    {t.label}
                  </text>
                </g>
              );
            })}
            <text
              x={PAD.left - 10}
              y={PAD.top - 10}
              textAnchor="end"
              fontSize="11"
              fontWeight="700"
              fill="#1A1A1A"
            >
              {spec.yLabel || "y"}
            </text>
          </g>

          {/* Corner Points (Pushed Outward from Centroid for Zero Overlap) */}
          {solved.evals.map((v, idx) => {
            const px = toSvgX(v.x);
            const py = toSvgY(v.y);
            const cx = toSvgX(solved.centroid.x);
            const cy = toSvgY(solved.centroid.y);
            const dx = px - cx;
            const dy = py - cy;
            const len = Math.hypot(dx, dy) || 1;

            const labelText = v.isOptimal
              ? `(${formatNumericTick(v.x)}, ${formatNumericTick(v.y)}) ★ Z=${formatNumericTick(v.z)}`
              : `(${formatNumericTick(v.x)}, ${formatNumericTick(v.y)})`;
            const pillW = Math.max(46, labelText.length * 6.4 + 12);
            const pillH = 19;

            let pillX = px + (dx / len) * 24 - pillW / 2;
            let pillY = py + (dy / len) * 22 - pillH / 2;

            // Clamp safely inside the plot area so labels never clip off edge
            pillX = Math.max(
              PAD.left + 4,
              Math.min(PAD.left + PLOT_W - pillW - 4, pillX)
            );
            pillY = Math.max(
              PAD.top + 4,
              Math.min(PAD.top + PLOT_H - pillH - 4, pillY)
            );

            return (
              <g key={`v-${idx}`}>
                <circle
                  cx={px}
                  cy={py}
                  r={v.isOptimal ? 6.5 : 4.8}
                  fill={v.isOptimal ? "#10B981" : "#F59E0B"}
                  stroke="#1A1A1A"
                  strokeWidth="1.8"
                />
                <rect
                  x={pillX}
                  y={pillY}
                  width={pillW}
                  height={pillH}
                  rx="9.5"
                  fill={v.isOptimal ? "#ECFDF5" : "#FFFFFF"}
                  fillOpacity="0.95"
                  stroke={v.isOptimal ? "#059669" : "#D97706"}
                  strokeWidth={v.isOptimal ? "1.6" : "1.1"}
                />
                <text
                  x={pillX + pillW / 2}
                  y={pillY + 12.8}
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight="800"
                  fill={v.isOptimal ? "#065F46" : "#78350F"}
                >
                  {labelText}
                </text>
              </g>
            );
          })}

          {/* Hover Probe Dot */}
          {hoverPt && (
            <circle
              cx={toSvgX(hoverPt.x)}
              cy={toSvgY(hoverPt.y)}
              r="4"
              fill={isHoverFeasible ? "#2563EB" : "#EF4444"}
              stroke="#FFFFFF"
              strokeWidth="1.5"
              pointerEvents="none"
            />
          )}
        </svg>
      </div>

      {/* Exact Corner-Point Evaluation Table */}
      {solved.evals.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border border-paper-line bg-white">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-paper-line bg-[#FAF9F6] text-[10.5px] font-extrabold uppercase tracking-wider text-ink-muted">
                <th className="px-3.5 py-2">Corner Point (x, y)</th>
                <th className="px-3.5 py-2">{formatObjectiveEq(spec)}</th>
                <th className="px-3.5 py-2 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-paper-line/70">
              {solved.evals.map((v, idx) => (
                <tr
                  key={idx}
                  className={v.isOptimal ? "bg-emerald-50/70 font-bold" : ""}
                >
                  <td className="px-3.5 py-2 font-mono text-ink">
                    ({formatNumericTick(v.x)}, {formatNumericTick(v.y)})
                  </td>
                  <td className="px-3.5 py-2 font-mono text-ink">
                    {formatNumericTick(v.z)}
                  </td>
                  <td className="px-3.5 py-2 text-right">
                    {v.isOptimal ? (
                      <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-extrabold text-white">
                        {spec.sense === "max" ? "Optimal Max" : "Optimal Min"}
                      </span>
                    ) : (
                      <span className="text-[11px] text-ink-muted">Feasible</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {caption && <p className="text-[11.5px] text-ink-muted">{caption}</p>}
    </div>
  );
}