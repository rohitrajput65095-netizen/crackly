"use client";

import { useEffect, useMemo, useState } from "react";
import { RotateCcw } from "lucide-react";
import { computeSignedAndGeometricIntegral } from "@/lib/graphEngine";
import { compileMathExpression } from "@/lib/mathEval";
import type { FunctionPlotSpec } from "@/types/lesson";

const W = 620;
const H = 290;
const PAD = { top: 24, right: 28, bottom: 38, left: 48 };
const PLOT_W = W - PAD.left - PAD.right;
const PLOT_H = H - PAD.top - PAD.bottom;

function formatPiTick(val: number): string {
  const ratio = val / Math.PI;
  if (Math.abs(ratio) < 0.02) return "0";
  const rounded4 = Math.round(ratio * 4) / 4;
  if (Math.abs(ratio - rounded4) > 0.04) return val.toFixed(2);
  const num = Math.round(rounded4 * 4);
  const den = 4;
  const g = (a: number, b: number): number =>
    b === 0 ? Math.abs(a) : g(b, a % b);
  const d = g(num, den);
  const n = num / d;
  const q = den / d;
  const sign = n < 0 ? "-" : "";
  const absN = Math.abs(n);
  if (q === 1) return absN === 1 ? `${sign}π` : `${sign}${absN}π`;
  return absN === 1 ? `${sign}π/${q}` : `${sign}${absN}π/${q}`;
}

function formatAxisTick(val: number): string {
  const rounded = Number(val.toFixed(1));
  const clean = Object.is(rounded, -0) ? 0 : rounded;
  return Number.isInteger(clean) ? clean.toFixed(0) : clean.toFixed(1);
}

function formatFixedClean(val: number, digits = 4): string {
  const clean = Math.abs(val) < 1e-10 ? 0 : val;
  return clean.toFixed(digits);
}

interface ShadeChunk {
  d: string;
  sign: 1 | -1;
}

function buildCurvePaths(
  pts: Array<{ x: number; y: number }>,
  yMin: number,
  yMax: number,
  span: number,
  toSvgX: (x: number) => number,
  toSvgY: (y: number) => number
): string[] {
  const segments: string[] = [];
  let current = "";
  let prevY: number | null = null;
  const jumpCap = span * 2.2;

  for (const p of pts) {
    if (
      !Number.isFinite(p.y) ||
      Math.abs(p.y) > 1e4 ||
      p.y < yMin - span ||
      p.y > yMax + span
    ) {
      if (current) segments.push(current);
      current = "";
      prevY = null;
      continue;
    }
    if (prevY !== null && Math.abs(p.y - prevY) > jumpCap) {
      if (current) segments.push(current);
      current = "";
    }
    const sx = toSvgX(p.x).toFixed(1);
    const sy = toSvgY(Math.min(Math.max(p.y, yMin), yMax)).toFixed(1);
    current += current ? ` L ${sx} ${sy}` : `M ${sx} ${sy}`;
    prevY = p.y;
  }
  if (current) segments.push(current);
  return segments;
}

export function FunctionPlotter({ spec }: { spec: FunctionPlotSpec }) {
  const fn = useMemo(
    () => compileMathExpression(spec.expression),
    [spec.expression]
  );

  const fn2 = useMemo(
    () =>
      spec.secondExpression?.trim()
        ? compileMathExpression(spec.secondExpression.trim())
        : null,
    [spec.secondExpression]
  );

  const hasTwoCurves = Boolean(fn2);

  const xMin = spec.xMin;
  const xMax = spec.xMax > spec.xMin ? spec.xMax : spec.xMin + 4;
  const hasShade =
    typeof spec.shadeFrom === "number" &&
    typeof spec.shadeTo === "number" &&
    spec.shadeTo > spec.shadeFrom;

  const [upperLimit, setUpperLimit] = useState<number>(
    hasShade ? (spec.shadeTo as number) : xMax
  );
  const [hoverX, setHoverX] = useState<number | null>(null);

  useEffect(() => {
    setUpperLimit(hasShade ? (spec.shadeTo as number) : xMax);
    setHoverX(null);
  }, [spec.expression, spec.secondExpression, spec.shadeTo, hasShade, xMax]);

  const chartData = useMemo(() => {
    if (!fn) return null;
    const samples = 260;
    const pts: Array<{ x: number; y: number }> = [];
    const pts2: Array<{ x: number; y: number }> = [];
    const finiteYs: number[] = [];

    for (let i = 0; i < samples; i++) {
      const x = xMin + ((i + 0.5) / samples) * (xMax - xMin);
      const y = fn(x);
      pts.push({ x, y });
      if (Number.isFinite(y) && Math.abs(y) < 1e4) finiteYs.push(y);

      if (fn2) {
        const y2 = fn2(x);
        pts2.push({ x, y: y2 });
        if (Number.isFinite(y2) && Math.abs(y2) < 1e4) finiteYs.push(y2);
      }
    }

    if (finiteYs.length === 0) return null;
    const sorted = [...finiteYs].sort((a, b) => a - b);
    let yMin = sorted[Math.floor(sorted.length * 0.03)];
    let yMax = sorted[Math.ceil(sorted.length * 0.97) - 1];
    if (yMin > 0) yMin = Math.min(0, yMin);
    if (yMax < 0) yMax = Math.max(0, yMax);
    const span = Math.max(yMax - yMin, 1);
    yMin -= span * 0.14;
    yMax += span * 0.14;

    const toSvgX = (x: number) =>
      PAD.left + ((x - xMin) / (xMax - xMin)) * PLOT_W;
    const toSvgY = (y: number) =>
      PAD.top + (1 - (y - yMin) / (yMax - yMin)) * PLOT_H;
    const clampY = (y: number) => Math.min(Math.max(y, yMin), yMax);

    const segments = buildCurvePaths(pts, yMin, yMax, span, toSvgX, toSvgY);
    const secondSegments = fn2
      ? buildCurvePaths(pts2, yMin, yMax, span, toSvgX, toSvgY)
      : [];

    const shadeChunks: ShadeChunk[] = [];
    let signedIntegral: number | null = null;
    let geometricArea: number | null = null;
    let hasSignCrossing = false;

    if (hasShade) {
      const a = spec.shadeFrom as number;
      const b = Math.min(Math.max(upperLimit, a), xMax);
      if (b > a) {
        const diffFn = fn2 ? (x: number) => fn(x) - fn2(x) : fn;
        const integralRes = computeSignedAndGeometricIntegral(diffFn, a, b, 240);
        signedIntegral = integralRes.signedIntegral;
        geometricArea = integralRes.geometricArea;
        hasSignCrossing = integralRes.hasSignCrossing;

        const steps = 140;

        if (fn2) {
          let topRun: Array<{ x: number; y: number }> = [];
          let botRun: Array<{ x: number; y: number }> = [];
          let activeSign: 0 | 1 | -1 = 0;

          const flushTwo = (chunkSign: 1 | -1) => {
            if (topRun.length >= 2 && botRun.length >= 2) {
              const all = [...topRun, ...botRun.slice().reverse()];
              const d =
                all
                  .map(
                    (p, idx) =>
                      `${idx === 0 ? "M" : "L"} ${toSvgX(p.x).toFixed(1)} ${toSvgY(clampY(p.y)).toFixed(1)}`
                  )
                  .join(" ") + " Z";
              shadeChunks.push({ d, sign: chunkSign });
            }
            topRun = [];
            botRun = [];
          };

          for (let i = 0; i <= steps; i++) {
            const x = i === 0 ? a : i === steps ? b : a + (i / steps) * (b - a);
            const y1 = fn(x);
            const y2 = fn2(x);
            if (
              !Number.isFinite(y1) ||
              !Number.isFinite(y2) ||
              Math.abs(y1) > 1e4 ||
              Math.abs(y2) > 1e4
            ) {
              flushTwo(activeSign === -1 ? -1 : 1);
              activeSign = 0;
              continue;
            }
            const diff = y1 - y2;
            const sign: 0 | 1 | -1 =
              Math.abs(diff) < 1e-6 ? 0 : diff > 0 ? 1 : -1;
            if (
              activeSign !== 0 &&
              sign !== 0 &&
              sign !== activeSign &&
              topRun.length > 0
            ) {
              const prevX = topRun[topRun.length - 1].x;
              const prevDiff = fn(prevX) - fn2(prevX);
              const t =
                Math.abs(prevDiff) / (Math.abs(prevDiff) + Math.abs(diff));
              const crossX = prevX + (x - prevX) * t;
              const crossY = fn(crossX);
              if (Number.isFinite(crossY)) {
                topRun.push({ x: crossX, y: crossY });
                botRun.push({ x: crossX, y: crossY });
                flushTwo(activeSign);
                topRun.push({ x: crossX, y: crossY });
                botRun.push({ x: crossX, y: crossY });
              } else {
                flushTwo(activeSign);
              }
            }
            topRun.push({ x, y: Math.max(y1, y2) });
            botRun.push({ x, y: Math.min(y1, y2) });
            if (sign !== 0) activeSign = sign;
          }
          flushTwo(activeSign === -1 ? -1 : 1);
        } else {
          const yZeroSvg = toSvgY(clampY(0)).toFixed(1);
          let run: Array<{ x: number; y: number }> = [];
          let activeSign: 0 | 1 | -1 = 0;

          const flushSingle = (chunkSign: 1 | -1) => {
            if (run.length >= 2) {
              const parts: string[] = [
                `M ${toSvgX(run[0].x).toFixed(1)} ${yZeroSvg}`,
              ];
              for (const p of run) {
                parts.push(
                  `L ${toSvgX(p.x).toFixed(1)} ${toSvgY(clampY(p.y)).toFixed(1)}`
                );
              }
              parts.push(
                `L ${toSvgX(run[run.length - 1].x).toFixed(1)} ${yZeroSvg} Z`
              );
              shadeChunks.push({ d: parts.join(" "), sign: chunkSign });
            }
            run = [];
          };

          for (let i = 0; i <= steps; i++) {
            const x = i === 0 ? a : i === steps ? b : a + (i / steps) * (b - a);
            const y = fn(x);
            if (!Number.isFinite(y) || Math.abs(y) > 1e4) {
              flushSingle(activeSign === -1 ? -1 : 1);
              activeSign = 0;
              continue;
            }
            const sign: 0 | 1 | -1 = Math.abs(y) < 1e-6 ? 0 : y > 0 ? 1 : -1;
            if (
              activeSign !== 0 &&
              sign !== 0 &&
              sign !== activeSign &&
              run.length > 0
            ) {
              const prev = run[run.length - 1];
              const t = Math.abs(prev.y) / (Math.abs(prev.y) + Math.abs(y));
              const crossX = prev.x + (x - prev.x) * t;
              run.push({ x: crossX, y: 0 });
              flushSingle(activeSign);
              run.push({ x: crossX, y: 0 });
            }
            run.push({ x, y });
            if (sign !== 0) activeSign = sign;
          }
          flushSingle(activeSign === -1 ? -1 : 1);
        }
      } else {
        signedIntegral = 0;
        geometricArea = 0;
      }
    }

    const usePi =
      spec.xPiTicks ||
      Math.abs(xMax - Math.PI) < 0.2 ||
      Math.abs(xMax - Math.PI / 4) < 0.1;
    const xTicks: number[] = [];
    if (usePi && xMax - xMin <= Math.PI * 2.2) {
      const step = xMax - xMin <= Math.PI / 2 ? Math.PI / 16 : Math.PI / 4;
      const start = Math.ceil(xMin / step) * step;
      for (let t = start; t <= xMax + 1e-4; t += step) xTicks.push(t);
    } else {
      for (let i = 0; i <= 5; i++) xTicks.push(xMin + (i / 5) * (xMax - xMin));
    }

    const yTicks: number[] = [];
    for (let i = 0; i <= 4; i++) yTicks.push(yMin + (i / 4) * (yMax - yMin));

    return {
      yMin,
      yMax,
      toSvgX,
      toSvgY,
      segments,
      secondSegments,
      shadeChunks,
      signedIntegral,
      geometricArea,
      hasSignCrossing,
      xTicks,
      yTicks,
      usePi,
    };
  }, [fn, fn2, hasShade, spec.shadeFrom, spec.xPiTicks, upperLimit, xMax, xMin]);

  if (!fn || !chartData) {
    return (
      <div className="rounded-2xl border border-paper-line bg-[#FAF9F6] p-4 text-center text-xs text-ink-muted">
        Could not plot expression:{" "}
        <code className="font-mono">{spec.expression}</code>
      </div>
    );
  }

  const hoverY = hoverX !== null ? fn(hoverX) : NaN;
  const hoverY2 = hoverX !== null && fn2 ? fn2(hoverX) : NaN;
  const xAxisY = chartData.toSvgY(
    Math.min(Math.max(0, chartData.yMin), chartData.yMax)
  );
  const yAxisX = chartData.toSvgX(Math.min(Math.max(0, xMin), xMax));

  const signedDiffersFromArea =
    !hasTwoCurves &&
    chartData.signedIntegral !== null &&
    chartData.geometricArea !== null &&
    (chartData.hasSignCrossing ||
      Math.abs(chartData.signedIntegral - chartData.geometricArea) > 1e-4);

  const handleMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * W;
    const x = xMin + ((px - PAD.left) / PLOT_W) * (xMax - xMin);
    if (x >= xMin && x <= xMax) setHoverX(x);
    else setHoverX(null);
  };

  return (
    <div className="space-y-3">
      <div className="overflow-hidden rounded-2xl border border-paper-line bg-[#FAF9F6] p-2 sm:p-3">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="h-auto w-full cursor-crosshair select-none"
          onMouseMove={handleMove}
          onMouseLeave={() => setHoverX(null)}
          role="img"
          aria-label="Interactive 2D Function Graph"
        >
          {/* Grid */}
          {chartData.xTicks.map((t, i) => (
            <line
              key={`gx-${i}`}
              x1={chartData.toSvgX(t)}
              y1={PAD.top}
              x2={chartData.toSvgX(t)}
              y2={H - PAD.bottom}
              stroke="#e7e5e4"
              strokeDasharray="3 3"
            />
          ))}
          {chartData.yTicks.map((t, i) => (
            <line
              key={`gy-${i}`}
              x1={PAD.left}
              y1={chartData.toSvgY(t)}
              x2={W - PAD.right}
              y2={chartData.toSvgY(t)}
              stroke="#e7e5e4"
              strokeDasharray="3 3"
            />
          ))}

          {/* Sign-split shaded integral regions (positive = blue, negative = rose) */}
          {chartData.shadeChunks.map((chunk, idx) => {
            const fillColor = hasTwoCurves
              ? chunk.sign === 1
                ? "#2563eb"
                : "#0f766e"
              : chunk.sign === 1
                ? "#2563eb"
                : "#e11d48";
            return (
              <path
                key={`sh-${idx}`}
                d={chunk.d}
                fill={fillColor}
                opacity="0.22"
              />
            );
          })}

          {/* Axes */}
          <line
            x1={PAD.left}
            y1={xAxisY}
            x2={W - PAD.right}
            y2={xAxisY}
            stroke="#1a1a1a"
            strokeWidth="1.6"
          />
          <line
            x1={yAxisX}
            y1={PAD.top}
            x2={yAxisX}
            y2={H - PAD.bottom}
            stroke="#1a1a1a"
            strokeWidth="1.6"
          />

          {/* Primary curve segments */}
          {chartData.segments.map((d, idx) => (
            <path
              key={`c1-${idx}`}
              d={d}
              fill="none"
              stroke="#2563eb"
              strokeWidth="2.6"
              strokeLinecap="round"
            />
          ))}

          {/* Optional secondary curve segments */}
          {chartData.secondSegments.map((d, idx) => (
            <path
              key={`c2-${idx}`}
              d={d}
              fill="none"
              stroke="#0f766e"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
          ))}

          {/* Key Points with edge-safe label alignment */}
          {spec.keyPoints.map((kp, i) => {
            const py = typeof kp.y === "number" ? kp.y : fn(kp.x);
            if (!Number.isFinite(py)) return null;
            const cx = chartData.toSvgX(kp.x);
            const cy = chartData.toSvgY(
              Math.min(Math.max(py, chartData.yMin), chartData.yMax)
            );
            const nearRight = cx > W - 125;
            const nearTop = cy < PAD.top + 16;
            return (
              <g key={i}>
                <circle
                  cx={cx}
                  cy={cy}
                  r="4.5"
                  fill="#facc15"
                  stroke="#1a1a1a"
                  strokeWidth="1.5"
                />
                <text
                  x={nearRight ? cx - 8 : cx + 8}
                  y={nearTop ? cy + 14 : cy - 8}
                  textAnchor={nearRight ? "end" : "start"}
                  fontSize="10"
                  fontWeight="800"
                  fill="#1a1a1a"
                >
                  {kp.label}
                </text>
              </g>
            );
          })}

          {/* Hover crosshair */}
          {hoverX !== null && Number.isFinite(hoverY) && (
            <g>
              <line
                x1={chartData.toSvgX(hoverX)}
                y1={PAD.top}
                x2={chartData.toSvgX(hoverX)}
                y2={H - PAD.bottom}
                stroke="#64748b"
                strokeDasharray="4 3"
              />
              <circle
                cx={chartData.toSvgX(hoverX)}
                cy={chartData.toSvgY(
                  Math.min(Math.max(hoverY, chartData.yMin), chartData.yMax)
                )}
                r="5"
                fill="#1a1a1a"
                stroke="#facc15"
                strokeWidth="2"
              />
              {Number.isFinite(hoverY2) && (
                <circle
                  cx={chartData.toSvgX(hoverX)}
                  cy={chartData.toSvgY(
                    Math.min(Math.max(hoverY2, chartData.yMin), chartData.yMax)
                  )}
                  r="4.5"
                  fill="#0f766e"
                  stroke="#ffffff"
                  strokeWidth="1.8"
                />
              )}
            </g>
          )}

          {/* Tick labels */}
          {chartData.xTicks.map((t, i) => (
            <text
              key={`tx-${i}`}
              x={chartData.toSvgX(t)}
              y={H - PAD.bottom + 16}
              textAnchor="middle"
              fontSize="10"
              fontWeight="700"
              fill="#57534e"
            >
              {chartData.usePi ? formatPiTick(t) : formatAxisTick(t)}
            </text>
          ))}
          {chartData.yTicks.map((t, i) => (
            <text
              key={`ty-${i}`}
              x={PAD.left - 8}
              y={chartData.toSvgY(t) + 3}
              textAnchor="end"
              fontSize="10"
              fontWeight="700"
              fill="#57534e"
            >
              {formatAxisTick(t)}
            </text>
          ))}

          {/* Axis labels */}
          <text
            x={W - PAD.right + 10}
            y={xAxisY + 4}
            fontSize="11"
            fontWeight="900"
            fill="#1a1a1a"
          >
            {spec.xLabel}
          </text>
          <text
            x={yAxisX + 6}
            y={PAD.top - 6}
            fontSize="11"
            fontWeight="900"
            fill="#1a1a1a"
          >
            {spec.yLabel}
          </text>
        </svg>
      </div>

      {/* Live readout & integral upper limit slider */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-paper-line bg-white px-4 py-2.5 text-xs">
        <div className="font-mono font-bold text-ink">
          {hoverX !== null && Number.isFinite(hoverY) ? (
            <span>
              x = {hoverX.toFixed(3)} • f(x) = {hoverY.toFixed(3)}
              {Number.isFinite(hoverY2) && ` • g(x) = ${hoverY2.toFixed(3)}`}
            </span>
          ) : (
            <span className="text-ink-muted">
              Hover curve to inspect (x, f(x))
            </span>
          )}
        </div>

        {hasShade && (
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="flex items-center gap-2 text-[11px] font-bold text-ink">
              <span>Upper limit b:</span>
              <input
                type="range"
                min={spec.shadeFrom as number}
                max={xMax}
                step={(xMax - (spec.shadeFrom as number)) / 80}
                value={upperLimit}
                onChange={(e) => setUpperLimit(Number(e.target.value))}
                className="w-24 accent-ink"
              />
              <span className="font-mono text-accent">
                {chartData.usePi
                  ? formatPiTick(upperLimit)
                  : upperLimit.toFixed(2)}
              </span>
            </label>

            {hasTwoCurves ? (
              chartData.geometricArea !== null && (
                <span className="rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 font-mono text-[11px] font-extrabold text-blue-900">
                  Area ≈ {formatFixedClean(chartData.geometricArea, 4)}
                </span>
              )
            ) : signedDiffersFromArea &&
              chartData.signedIntegral !== null &&
              chartData.geometricArea !== null ? (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 font-mono text-[11px] font-extrabold text-rose-900">
                  ∫ ≈ {formatFixedClean(chartData.signedIntegral, 4)}
                </span>
                <span className="rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 font-mono text-[11px] font-extrabold text-blue-900">
                  Area ≈ {formatFixedClean(chartData.geometricArea, 4)}
                </span>
              </div>
            ) : (
              chartData.geometricArea !== null && (
                <span className="rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 font-mono text-[11px] font-extrabold text-blue-900">
                  ∫ = Area ≈ {formatFixedClean(chartData.geometricArea, 4)}
                </span>
              )
            )}

            {Math.abs(upperLimit - (spec.shadeTo as number)) > 0.02 && (
              <button
                type="button"
                onClick={() => setUpperLimit(spec.shadeTo as number)}
                className="inline-flex h-7 items-center gap-1 rounded-lg border border-paper-line px-2 text-[11px] font-bold text-ink hover:border-ink"
              >
                <RotateCcw className="h-3 w-3" />
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}