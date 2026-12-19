"use client";

import { useMemo, useState } from "react";
import { RotateCcw } from "lucide-react";
import type { ElectricFieldSpec } from "@/types/lesson";

const W = 620;
const H = 290;

function computeField(
  charges: { qMicroC: number; x: number }[],
  px: number,
  py: number
) {
  let ex = 0;
  let ey = 0;
  for (const c of charges) {
    const dx = px - c.x;
    const dy = py;
    const r2 = dx * dx + dy * dy;
    if (r2 < 0.002) return { ex: 0, ey: 0, hit: true };
    const r3 = Math.pow(r2, 1.5);
    ex += (c.qMicroC * dx) / r3;
    ey += (c.qMicroC * dy) / r3;
  }
  return { ex, ey, hit: false };
}

function findNullPointOnAxis(charges: { qMicroC: number; x: number }[]): number | null {
  if (charges.length !== 2) return null;
  const [c1, c2] = charges;
  if (c1.qMicroC === 0 || c2.qMicroC === 0 || c1.x === c2.x) return null;
  const q1 = Math.abs(c1.qMicroC);
  const q2 = Math.abs(c2.qMicroC);
  const d = c2.x - c1.x;
  const root = Math.sqrt(q1 / q2);

  if (c1.qMicroC * c2.qMicroC > 0) {
    // Same sign -> between charges
    return c1.x + (root / (1 + root)) * d;
  }
  // Opposite sign -> outside nearer smaller magnitude charge
  if (Math.abs(q1 - q2) < 1e-6) return null;
  return q1 > q2 ? c2.x + d / (root - 1) : c1.x - d / (1 / root - 1);
}

export function ElectricFieldSim({ spec }: { spec: ElectricFieldSpec }) {
  const [charges, setCharges] = useState(spec.charges);
  const [probe, setProbe] = useState<{ x: number; y: number } | null>(null);

  const nullX = useMemo(
    () => findNullPointOnAxis(charges) ?? (charges.length === 2 ? null : spec.nullPointX ?? null),
    [charges, spec.nullPointX]
  );

  const scene = useMemo(() => {
    const xs = charges.map((c) => c.x);
    if (nullX !== null && Number.isFinite(nullX)) xs.push(nullX);
    const minVal = Math.min(...xs);
    const maxVal = Math.max(...xs);
    const span = Math.max(maxVal - minVal, 3);
    const worldMinX = minVal - span * 0.25;
    const worldMaxX = maxVal + span * 0.25;
    const worldSpanX = worldMaxX - worldMinX;
    const scale = (W - 60) / worldSpanX;
    const toSvgX = (wx: number) => 30 + (wx - worldMinX) * scale;
    const toSvgY = (wy: number) => H / 2 - wy * scale;
    const toWorld = (sx: number, sy: number) => ({
      x: worldMinX + (sx - 30) / scale,
      y: (H / 2 - sy) / scale,
    });

    // Trace field lines radially from every charge
    const lines: string[] = [];
    const perCharge = charges.length <= 2 ? 10 : 7;
    const step = worldSpanX / 220;

    charges.forEach((c) => {
      if (Math.abs(c.qMicroC) < 0.05) return;
      const dir = c.qMicroC > 0 ? 1 : -1;
      for (let k = 0; k < perCharge; k++) {
        const ang = (2 * Math.PI * k) / perCharge;
        let wx = c.x + Math.cos(ang) * (step * 2.5);
        let wy = Math.sin(ang) * (step * 2.5);
        const pts: string[] = [`M ${toSvgX(wx).toFixed(1)} ${toSvgY(wy).toFixed(1)}`];

        for (let iter = 0; iter < 180; iter++) {
          const { ex, ey, hit } = computeField(charges, wx, wy);
          const mag = Math.hypot(ex, ey);
          if (hit || mag < 1e-4) break;
          const nx = (ex / mag) * dir;
          const ny = (ey / mag) * dir;
          wx += nx * step;
          wy += ny * step;

          // Stop when close to another charge
          if (charges.some((o) => Math.hypot(wx - o.x, wy) < step * 1.9)) {
            pts.push(`L ${toSvgX(wx).toFixed(1)} ${toSvgY(wy).toFixed(1)}`);
            break;
          }
          const sx = toSvgX(wx);
          const sy = toSvgY(wy);
          if (sx < -10 || sx > W + 10 || sy < -10 || sy > H + 10) break;
          pts.push(`L ${sx.toFixed(1)} ${sy.toFixed(1)}`);
        }
        if (pts.length > 3) lines.push(pts.join(" "));
      }
    });

    return { toSvgX, toSvgY, toWorld, lines, worldMinX, worldMaxX };
  }, [charges, nullX]);

  const probeField = probe ? computeField(charges, probe.x, probe.y) : null;
  const probeMagKn =
    probeField && !probeField.hit ? Math.hypot(probeField.ex, probeField.ey) * 9 : 0; // k=9e9, q in uC -> kN/C

  const modified = charges.some((c, i) => c.qMicroC !== spec.charges[i]?.qMicroC);

  const handleMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const sx = ((e.clientX - rect.left) / rect.width) * W;
    const sy = ((e.clientY - rect.top) / rect.height) * H;
    setProbe(scene.toWorld(sx, sy));
  };

  return (
    <div className="space-y-3">
      <div className="overflow-hidden rounded-2xl border border-paper-line bg-[#FAF9F6] p-2 sm:p-3">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="h-auto w-full cursor-crosshair select-none"
          onMouseMove={handleMove}
          onMouseLeave={() => setProbe(null)}
          role="img"
          aria-label="Interactive Electric Field Visualizer"
        >
          {/* Main axis */}
          <line x1="20" y1={H / 2} x2={W - 20} y2={H / 2} stroke="#cbd5e1" strokeDasharray="5 4" strokeWidth="1.5" />

          {/* Field lines */}
          {scene.lines.map((d, i) => (
            <path key={i} d={d} fill="none" stroke="#64748b" strokeWidth="1.3" opacity="0.6" />
          ))}

          {/* Null point pin */}
          {nullX !== null && Number.isFinite(nullX) && (
            <g>
              <circle
                cx={scene.toSvgX(nullX)}
                cy={H / 2}
                r="9"
                fill="#ecfdf5"
                stroke="#059669"
                strokeWidth="2.5"
                strokeDasharray="3 2"
              />
              <circle cx={scene.toSvgX(nullX)} cy={H / 2} r="3" fill="#059669" />
              <rect
                x={scene.toSvgX(nullX) - 52}
                y={H / 2 - 42}
                width="104"
                height="24"
                rx="8"
                fill="#059669"
              />
              <text
                x={scene.toSvgX(nullX)}
                y={H / 2 - 26}
                textAnchor="middle"
                fontSize="10.5"
                fontWeight="900"
                fill="#ffffff"
              >
                E = 0 at {nullX.toFixed(2)} {spec.unitLabel}
              </text>
            </g>
          )}

          {/* Point charges */}
          {charges.map((c, idx) => {
            const cx = scene.toSvgX(c.x);
            const isPos = c.qMicroC >= 0;
            return (
              <g key={idx}>
                <circle
                  cx={cx}
                  cy={H / 2}
                  r="19"
                  fill={isPos ? "#ef4444" : "#2563eb"}
                  stroke="#1a1a1a"
                  strokeWidth="2"
                />
                <text
                  x={cx}
                  y={H / 2 + 4}
                  textAnchor="middle"
                  fontSize="11.5"
                  fontWeight="900"
                  fill="#ffffff"
                >
                  {c.qMicroC > 0 ? `+${c.qMicroC}` : c.qMicroC}
                </text>
                <text
                  x={cx}
                  y={H / 2 + 34}
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight="800"
                  fill="#1e293b"
                >
                  x = {c.x} {spec.unitLabel} ({c.qMicroC > 0 ? "+" : ""}{c.qMicroC} μC)
                </text>
              </g>
            );
          })}

          {/* Test probe vector arrow */}
          {probe && probeField && !probeField.hit && (
            <g>
              {(() => {
                const mag = Math.hypot(probeField.ex, probeField.ey);
                if (mag < 1e-4) return null;
                const sx = scene.toSvgX(probe.x);
                const sy = scene.toSvgY(probe.y);
                const len = Math.min(44, Math.max(16, Math.log10(mag + 1) * 32));
                const tx = sx + (probeField.ex / mag) * len;
                const ty = sy - (probeField.ey / mag) * len;
                return (
                  <>
                    <line x1={sx} y1={sy} x2={tx} y2={ty} stroke="#1a1a1a" strokeWidth="2.8" />
                    <circle cx={sx} cy={sy} r="4.5" fill="#facc15" stroke="#1a1a1a" strokeWidth="1.5" />
                    <circle cx={tx} cy={ty} r="3" fill="#1a1a1a" />
                  </>
                );
              })()}
            </g>
          )}
        </svg>
      </div>

      {/* Live probe readout + charge sliders */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-paper-line bg-white px-4 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-4">
          {charges.slice(0, 2).map((c, idx) => (
            <label key={idx} className="flex items-center gap-2 text-[11px] font-bold text-ink">
              <span>q{idx + 1}:</span>
              <input
                type="range"
                min={-8}
                max={8}
                step={1}
                value={c.qMicroC}
                onChange={(e) => {
                  const next = Number(e.target.value);
                  if (next === 0) return;
                  setCharges((prev) =>
                    prev.map((item, i) => (i === idx ? { ...item, qMicroC: next } : item))
                  );
                }}
                className="w-20 accent-ink"
              />
              <span className="font-mono text-accent">
                {c.qMicroC > 0 ? `+${c.qMicroC}` : c.qMicroC} μC
              </span>
            </label>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <span className="font-mono text-[11px] font-bold text-ink-muted">
            {probe
              ? `x=${probe.x.toFixed(2)}${spec.unitLabel} • |E|≈${probeMagKn.toFixed(1)} kN/C`
              : "Move cursor to test E vector"}
          </span>
          {modified && (
            <button
              type="button"
              onClick={() => setCharges(spec.charges)}
              className="inline-flex h-7 items-center gap-1 rounded-lg border border-paper-line px-2 text-[11px] font-bold text-ink hover:border-ink"
            >
              <RotateCcw className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}