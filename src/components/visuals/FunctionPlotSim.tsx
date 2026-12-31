"use client";

import { useId, useMemo, useState } from "react";
import {
  buildGraphModel,
  formatNumericTick,
  type Point2D,
} from "@/lib/graphEngine";
import type { FunctionPlotSpec } from "@/types/lesson";

const VB_W = 680;
const VB_H = 370;
const PAD = { top: 30, right: 34, bottom: 54, left: 60 };
const PLOT_W = VB_W - PAD.left - PAD.right;
const PLOT_H = VB_H - PAD.top - PAD.bottom;

export function FunctionPlotSim({
  spec,
  title,
  caption,
}: {
  spec: FunctionPlotSpec;
  title?: string;
  caption?: string | null;
}) {
  const clipId = useId();
  const model = useMemo(() => buildGraphModel(spec), [spec]);
  const [hoverX, setHoverX] = useState<number | null>(null);

  const xSpan = Math.max(1e-9, model.viewXMax - model.viewXMin);
  const ySpan = Math.max(1e-9, model.viewYMax - model.viewYMin);

  const toSvgX = (x: number) =>
    PAD.left + ((x - model.viewXMin) / xSpan) * PLOT_W;
  const toSvgY = (y: number) =>
    PAD.top + PLOT_H - ((y - model.viewYMin) / ySpan) * PLOT_H;

  const xAxisInside = model.viewYMin <= 0 && model.viewYMax >= 0;
  const yAxisInside = model.viewXMin <= 0 && model.viewXMax >= 0;
  const xAxisY = xAxisInside ? toSvgY(0) : PAD.top + PLOT_H;
  const yAxisX = yAxisInside ? toSvgX(0) : PAD.left;

  const polylinePath = (pts: Point2D[]) =>
    pts
      .map(
        (p, idx) =>
          `${idx === 0 ? "M" : "L"} ${toSvgX(p.x).toFixed(2)} ${toSvgY(p.y).toFixed(2)}`
      )
      .join(" ");

  const polygonPath = (pts: Point2D[]) => `${polylinePath(pts)} Z`;

  const hasInterval =
    model.shadeFrom !== null &&
    model.shadeTo !== null &&
    model.shadeTo > model.shadeFrom;

  const intervalPxStart = hasInterval ? toSvgX(model.shadeFrom!) : null;
  const intervalPxEnd = hasInterval ? toSvgX(model.shadeTo!) : null;

  const isNearIntervalBoundary = (tickX: number) => {
    if (!hasInterval) return false;
    const px = toSvgX(tickX);
    const nearStart =
      intervalPxStart !== null && Math.abs(px - intervalPxStart) < 24;
    const nearEnd =
      intervalPxEnd !== null && Math.abs(px - intervalPxEnd) < 24;
    return nearStart || nearEnd;
  };

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const svgX = ((e.clientX - rect.left) / rect.width) * VB_W;
    if (svgX < PAD.left || svgX > VB_W - PAD.right) {
      setHoverX(null);
      return;
    }
    const mathX = model.viewXMin + ((svgX - PAD.left) / PLOT_W) * xSpan;
    setHoverX(mathX);
  };

  const hoverY1 = hoverX !== null ? model.evaluate(hoverX) : NaN;
  const hoverY2 =
    hoverX !== null && model.evaluateSecond
      ? model.evaluateSecond(hoverX)
      : NaN;

  const validY1 =
    hoverX !== null &&
    Number.isFinite(hoverY1) &&
    hoverY1 >= model.viewYMin &&
    hoverY1 <= model.viewYMax;
  const validY2 =
    hoverX !== null &&
    Number.isFinite(hoverY2) &&
    hoverY2 >= model.viewYMin &&
    hoverY2 <= model.viewYMax;
  const showHover = validY1 || validY2;

  const formatBound = (v: number): string => {
    if (model.usePiTicks) {
      const exactTick = model.xTicks.find((t) => Math.abs(t.value - v) < 1e-3);
      if (exactTick) return exactTick.label;
    }
    return formatNumericTick(v);
  };

  const formatMetric = (v: number): string =>
    formatNumericTick(Math.round(v * 10000) / 10000);

  const intervalLabel = hasInterval
    ? `[${formatBound(model.shadeFrom!)}, ${formatBound(model.shadeTo!)}]`
    : null;

  const primaryLegend = spec.label?.includes("=")
    ? spec.label
    : `${spec.label || "y₁"} = ${spec.expression}`;
  const secondaryLegend = model.secondExpression
    ? spec.secondLabel?.includes("=")
      ? spec.secondLabel
      : `${spec.secondLabel || "y₂"} = ${model.secondExpression}`
    : null;

  const signedDiffersFromArea =
    !model.hasTwoCurves &&
    model.signedIntegral !== null &&
    model.geometricArea !== null &&
    (model.hasSignCrossing ||
      Math.abs(model.signedIntegral - model.geometricArea) > 1e-4);

  return (
    <div className="flex flex-col gap-2.5 bg-[#FAF9F6] p-4 sm:p-5">
      {/* Legend + Exact Signed Integral & Geometric Area Readout */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          {title && <span className="font-extrabold text-ink">{title}</span>}
          <span className="inline-flex items-center gap-1.5 rounded-full border border-paper-line bg-white px-2.5 py-0.5 font-mono text-[11px] font-bold text-ink">
            <span className="h-2 w-2 rounded-full bg-[#1A1A1A]" />
            {primaryLegend}
          </span>
          {secondaryLegend && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-200 bg-teal-50/70 px-2.5 py-0.5 font-mono text-[11px] font-bold text-teal-900">
              <span className="h-2 w-2 rounded-full bg-[#0F766E]" />
              {secondaryLegend}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
          {intervalLabel && (
            <span className="inline-flex flex-wrap items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-blue-900">
              <span
                className={
                  signedDiffersFromArea &&
                  model.signedIntegral !== null &&
                  model.signedIntegral < 0
                    ? "h-2 w-2 rounded-full bg-rose-600"
                    : "h-2 w-2 rounded-full bg-blue-600"
                }
              />
              <span>
                {model.hasTwoCurves ? "Enclosed" : "Interval"} {intervalLabel}
              </span>
              {model.hasTwoCurves ? (
                model.geometricArea !== null && (
                  <span className="font-mono text-blue-700">
                    • Area ≈ {formatMetric(model.geometricArea)}
                  </span>
                )
              ) : signedDiffersFromArea &&
                model.signedIntegral !== null &&
                model.geometricArea !== null ? (
                <>
                  <span className="font-mono text-rose-700">
                    • ∫ ≈ {formatMetric(model.signedIntegral)}
                  </span>
                  <span className="font-mono text-blue-700">
                    • Area ≈ {formatMetric(model.geometricArea)}
                  </span>
                </>
              ) : (
                model.signedIntegral !== null &&
                model.geometricArea !== null && (
                  <span className="font-mono text-blue-700">
                    • ∫ = Area ≈ {formatMetric(model.geometricArea)}
                  </span>
                )
              )}
            </span>
          )}

          {showHover && hoverX !== null && (
            <span className="rounded-full bg-ink px-2.5 py-0.5 font-mono text-[11px] text-paper">
              x = {formatNumericTick(Math.round(hoverX * 100) / 100)}
              {validY1 &&
                ` • y₁ = ${formatNumericTick(Math.round(hoverY1 * 100) / 100)}`}
              {validY2 &&
                ` • y₂ = ${formatNumericTick(Math.round(hoverY2 * 100) / 100)}`}
              {validY1 &&
                validY2 &&
                ` • Δy = ${formatNumericTick(
                  Math.round(Math.abs(hoverY1 - hoverY2) * 100) / 100
                )}`}
            </span>
          )}
        </div>
      </div>

      {/* Coordinate Plane SVG */}
      <div className="overflow-hidden rounded-2xl border border-paper-line bg-white">
        <svg
          viewBox={`0 0 ${VB_W} ${VB_H}`}
          className="h-auto w-full select-none"
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setHoverX(null)}
          role="img"
          aria-label={`Graph of ${spec.expression}${
            model.secondExpression ? ` and ${model.secondExpression}` : ""
          }`}
        >
          <defs>
            <clipPath id={clipId}>
              <rect x={PAD.left} y={PAD.top} width={PLOT_W} height={PLOT_H} />
            </clipPath>
          </defs>

          {/* Gridlines */}
          <g stroke="#EEEDE9" strokeWidth="1">
            {model.xTicks.map((t, idx) => {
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
            {model.yTicks.map((t, idx) => {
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

          {/* Clipped Shaded Region & Curves (positive = blue, negative = rose on single-curve) */}
          <g clipPath={`url(#${clipId})`}>
            {model.shadedRegions.map((region, idx) => {
              const fillColor = model.hasTwoCurves
                ? region.sign === 1
                  ? "#2563EB"
                  : "#0F766E"
                : region.sign === 1
                  ? "#2563EB"
                  : "#E11D48";
              return (
                <path
                  key={`shade-${idx}`}
                  d={polygonPath(region.points)}
                  fill={fillColor}
                  fillOpacity="0.22"
                  stroke="none"
                />
              );
            })}

            {/* Vertical boundary drop-lines */}
            {hasInterval &&
              [model.shadeFrom!, model.shadeTo!].map((bx, idx) => {
                const px = toSvgX(bx);
                const y1 = model.evaluate(bx);
                const y2 = model.evaluateSecond ? model.evaluateSecond(bx) : 0;
                if (!Number.isFinite(y1) || !Number.isFinite(y2)) return null;
                const pyTop = toSvgY(Math.max(y1, y2, 0));
                const pyBot = toSvgY(Math.min(y1, y2, 0));
                return (
                  <line
                    key={`drop-${idx}`}
                    x1={px}
                    y1={pyBot}
                    x2={px}
                    y2={pyTop}
                    stroke="#2563EB"
                    strokeWidth="1.4"
                    strokeDasharray="4 3"
                    opacity="0.75"
                  />
                );
              })}

            {/* Live Hover Vertical Slice between Two Curves */}
            {showHover && hoverX !== null && validY1 && validY2 && (
              <line
                x1={toSvgX(hoverX)}
                y1={toSvgY(hoverY1)}
                x2={toSvgX(hoverX)}
                y2={toSvgY(hoverY2)}
                stroke="#2563EB"
                strokeWidth="3"
                opacity="0.85"
              />
            )}

            {/* Primary Curve */}
            {model.curveSegments.map((seg, idx) => (
              <path
                key={`curve1-${idx}`}
                d={polylinePath(seg)}
                fill="none"
                stroke="#1A1A1A"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ))}

            {/* Secondary Curve (for Area Between Two Curves) */}
            {model.secondCurveSegments.map((seg, idx) => (
              <path
                key={`curve2-${idx}`}
                d={polylinePath(seg)}
                fill="none"
                stroke="#0F766E"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ))}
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

          {/* Highlighted Integration Interval Bar on X-Axis */}
          {hasInterval && intervalPxStart !== null && intervalPxEnd !== null && (
            <g>
              <line
                x1={intervalPxStart}
                y1={xAxisY}
                x2={intervalPxEnd}
                y2={xAxisY}
                stroke="#2563EB"
                strokeWidth="4.5"
                strokeLinecap="round"
              />
              {[
                { val: model.shadeFrom!, px: intervalPxStart },
                { val: model.shadeTo!, px: intervalPxEnd },
              ].map((b, idx) => (
                <g key={`ib-${idx}`}>
                  <circle
                    cx={b.px}
                    cy={xAxisY}
                    r="4"
                    fill="#2563EB"
                    stroke="#FFFFFF"
                    strokeWidth="1.5"
                  />
                  <rect
                    x={b.px - 19}
                    y={PAD.top + PLOT_H + 8}
                    width="38"
                    height="18"
                    rx="9"
                    fill="#2563EB"
                  />
                  <text
                    x={b.px}
                    y={PAD.top + PLOT_H + 20.5}
                    textAnchor="middle"
                    fontSize="10.5"
                    fontWeight="800"
                    fill="#FFFFFF"
                  >
                    {formatBound(b.val)}
                  </text>
                </g>
              ))}
            </g>
          )}

          {/* X-Axis Ticks */}
          <g>
            {model.xTicks.map((t, idx) => {
              const px = toSvgX(t.value);
              const hideLabel = isNearIntervalBoundary(t.value);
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
                  {!hideLabel && (
                    <text
                      x={px}
                      y={PAD.top + PLOT_H + 20}
                      textAnchor="middle"
                      fontSize="10.5"
                      fontWeight="600"
                      fill="#57534E"
                    >
                      {t.label}
                    </text>
                  )}
                </g>
              );
            })}
            <text
              x={PAD.left + PLOT_W}
              y={PAD.top + PLOT_H + 40}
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
            {model.yTicks.map((t, idx) => {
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

          {/* Interval Curve Endpoints */}
          {model.intervalEndpoints.map((ep, idx) => (
            <circle
              key={`ep-${idx}`}
              cx={toSvgX(ep.x)}
              cy={toSvgY(ep.y)}
              r="3.5"
              fill="#2563EB"
              stroke="#FFFFFF"
              strokeWidth="1.5"
            />
          ))}

          {/* Collision-Free Key Points with Crisp White Pill Halos */}
          {model.keyPoints.map((pt, idx) => {
            const px = toSvgX(pt.x);
            const py = toSvgY(pt.y);
            const estW = Math.max(46, Math.min(155, pt.label.length * 6.5 + 14));
            const placeLeft = px + estW + 14 > PAD.left + PLOT_W;
            const placeBelow = py < PAD.top + 32;
            const pillX = placeLeft ? px - estW - 10 : px + 10;
            const pillY = placeBelow ? py + 8 : py - 24;

            return (
              <g key={`kp-${idx}`}>
                <line
                  x1={px}
                  y1={py}
                  x2={px}
                  y2={xAxisY}
                  stroke="#D97706"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                  opacity="0.65"
                />
                <line
                  x1={px}
                  y1={py}
                  x2={yAxisX}
                  y2={py}
                  stroke="#D97706"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                  opacity="0.65"
                />
                <circle
                  cx={px}
                  cy={py}
                  r="5"
                  fill="#F59E0B"
                  stroke="#1A1A1A"
                  strokeWidth="1.8"
                />
                <rect
                  x={pillX}
                  y={pillY}
                  width={estW}
                  height="19"
                  rx="9.5"
                  fill="#FFFFFF"
                  fillOpacity="0.94"
                  stroke="#F59E0B"
                  strokeWidth="1.2"
                />
                <text
                  x={pillX + estW / 2}
                  y={pillY + 12.8}
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight="800"
                  fill="#92400E"
                >
                  {pt.label}
                </text>
              </g>
            );
          })}

          {/* Hover Crosshair & Curve Dots */}
          {showHover && hoverX !== null && (
            <g pointerEvents="none">
              <line
                x1={toSvgX(hoverX)}
                y1={PAD.top}
                x2={toSvgX(hoverX)}
                y2={PAD.top + PLOT_H}
                stroke="#94A3B8"
                strokeWidth="1"
                strokeDasharray="3 3"
              />
              {validY1 && (
                <circle
                  cx={toSvgX(hoverX)}
                  cy={toSvgY(hoverY1)}
                  r="4.5"
                  fill="#1A1A1A"
                  stroke="#FFFFFF"
                  strokeWidth="1.8"
                />
              )}
              {validY2 && (
                <circle
                  cx={toSvgX(hoverX)}
                  cy={toSvgY(hoverY2)}
                  r="4.5"
                  fill="#0F766E"
                  stroke="#FFFFFF"
                  strokeWidth="1.8"
                />
              )}
            </g>
          )}
        </svg>
      </div>

      {caption && <p className="text-[11.5px] text-ink-muted">{caption}</p>}
    </div>
  );
}