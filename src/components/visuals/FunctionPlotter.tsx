"use client";

import { useEffect, useMemo, useState } from "react";
import { RotateCcw } from "lucide-react";
import {
  compileMathExpression,
  estimateDefiniteIntegral,
} from "@/lib/mathEval";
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
  return Number.isInteger(rounded) ? rounded.toFixed(0) : rounded.toFixed(1);
}

export function FunctionPlotter({ spec }: { spec: FunctionPlotSpec }) {
  const fn = useMemo(
    () => compileMathExpression(spec.expression),
    [spec.expression]
  );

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
  }, [spec.expression, spec.shadeTo, hasShade, xMax]);

  const chartData = useMemo(() => {
    if (!fn) return null;
    const samples = 260;
    const pts: { x: number; y: number }[] = [];
    const finiteYs: number[] = [];

    for (let i = 0; i < samples; i++) {
      const x = xMin + ((i + 0.5) / samples) * (xMax - xMin);
      const y = fn(x);
      pts.push({ x, y });
      if (Number.isFinite(y) && Math.abs(y) < 1e4) finiteYs.push(y);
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

    let shadePath = "";
    let approxArea: number | null = null;
    if (hasShade) {
      const a = spec.shadeFrom as number;
      const b = Math.min(Math.max(upperLimit, a), xMax);
      if (b > a) {
        approxArea = estimateDefiniteIntegral(fn, a, b, 240);
        const yZeroSvg = toSvgY(Math.min(Math.max(0, yMin), yMax)).toFixed(1);
        const areaPts: string[] = [`M ${toSvgX(a).toFixed(1)} ${yZeroSvg}`];
        const steps = 100;
        for (let i = 0; i <= steps; i++) {
          const x = a + ((i + 0.001) / (steps + 0.002)) * (b - a);
          const y = fn(x);
          if (Number.isFinite(y) && Math.abs(y) < 1e4) {
            const cy = Math.min(Math.max(y, yMin), yMax);
            areaPts.push(`L ${toSvgX(x).toFixed(1)} ${toSvgY(cy).toFixed(1)}`);
          }
        }
        areaPts.push(`L ${toSvgX(b).toFixed(1)} ${yZeroSvg} Z`);
        shadePath = areaPts.join(" ");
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
      shadePath,
      approxArea,
      xTicks,
      yTicks,
      usePi,
    };
  }, [fn, hasShade, spec.shadeFrom, spec.xPiTicks, upperLimit, xMax, xMin]);

  if (!fn || !chartData) {
    return (
      <div className="rounded-2xl border border-paper-line bg-[#FAF9F6] p-4 text-center text-xs text-ink-muted">
        Could not plot expression:{" "}
        <code className="font-mono">{spec.expression}</code>
      </div>
    );
  }

  const hoverY = hoverX !== null ? fn(hoverX) : NaN;
  const xAxisY = chartData.toSvgY(
    Math.min(Math.max(0, chartData.yMin), chartData.yMax)
  );
  const yAxisX = chartData.toSvgX(Math.min(Math.max(0, xMin), xMax));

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

          {/* Shaded integral area */}
          {chartData.shadePath && (
            <path d={chartData.shadePath} fill="#2563eb" opacity="0.2" />
          )}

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

          {/* Curve segments */}
          {chartData.segments.map((d, idx) => (
            <path
              key={idx}
              d={d}
              fill="none"
              stroke="#2563eb"
              strokeWidth="2.6"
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
            </span>
          ) : (
            <span className="text-ink-muted">
              Hover curve to inspect (x, f(x))
            </span>
          )}
        </div>

        {hasShade && (
          <div className="flex flex-wrap items-center gap-3">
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

            {chartData.approxArea !== null && (
              <span className="rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 font-mono text-[11px] font-extrabold text-blue-900">
                Area ≈ {chartData.approxArea.toFixed(4)}
              </span>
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