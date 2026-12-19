"use client";

import { useMemo, useState } from "react";
import { RotateCcw } from "lucide-react";
import type { GalvanicCellSpec } from "@/types/lesson";
import { cn } from "@/lib/utils";

function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}

function lcm(a: number, b: number): number {
  return Math.abs(a * b) / gcd(a, b);
}

function metalColor(sym: string): string {
  const s = sym.toLowerCase();
  if (s.includes("cu")) return "#c2784a";
  if (s.includes("ag")) return "#cbd5e1";
  if (s.includes("zn")) return "#94a3b8";
  if (s.includes("fe")) return "#64748b";
  if (s.includes("au")) return "#eab308";
  if (s.includes("mg") || s.includes("al")) return "#b0b8c1";
  return "#78716c";
}

function solutionColor(ion: string): string {
  const s = ion.toLowerCase();
  if (s.includes("cu")) return "#bae6fd";
  if (s.includes("fe") || s.includes("ni")) return "#bbf7d0";
  if (s.includes("cr")) return "#c7d2fe";
  return "#e2e8f0";
}

function prettyIon(ion: string): string {
  return ion.replace(/\^\{([^}]+)\}/g, "$1").replace(/\^(\d*[+-])/g, "$1");
}

// Slider maps index 0..6 -> 0.001, 0.005, 0.01, 0.05, 0.1, 0.5, 1.0 M
const CONC_STEPS = [0.001, 0.005, 0.01, 0.05, 0.1, 0.5, 1];

export function GalvanicCellSim({
  spec,
  activeStepIndex = 0,
}: {
  spec: GalvanicCellSpec;
  activeStepIndex?: number;
}) {
  const [anodeConc, setAnodeConc] = useState<number>(spec.anodeConc);
  const [cathodeConc, setCathodeConc] = useState<number>(spec.cathodeConc);

  const calc = useMemo(() => {
    const n = lcm(spec.anodeElectrons, spec.cathodeElectrons);
    const aCoeff = n / spec.anodeElectrons;
    const cCoeff = n / spec.cathodeElectrons;
    const e0Cell = spec.cathodeE0 - spec.anodeE0;
    const q = Math.pow(anodeConc, aCoeff) / Math.pow(cathodeConc, cCoeff);
    const logQ = Math.log10(q);
    const eCell = e0Cell - (spec.rtByF / n) * logQ;
    return { n, aCoeff, cCoeff, e0Cell, q, logQ, eCell };
  }, [anodeConc, cathodeConc, spec]);

  const isForward = calc.eCell > 0.0005;
  const isEq = Math.abs(calc.eCell) <= 0.0005;

  const hlElectrodes = activeStepIndex === 0;
  const hlWire = activeStepIndex === 1;
  const hlBeakers = activeStepIndex === 2;
  const hlMeter = activeStepIndex >= 3;

  const electronPath = isForward
    ? "M 135 162 L 135 58 L 465 58 L 465 162"
    : "M 465 162 L 465 58 L 135 58 L 135 162";

  const modified =
    Math.abs(anodeConc - spec.anodeConc) > 1e-6 ||
    Math.abs(cathodeConc - spec.cathodeConc) > 1e-6;

  return (
    <div className="space-y-3">
      <div className="overflow-hidden rounded-2xl border border-paper-line bg-[#FAF9F6] p-2 sm:p-3">
        <svg viewBox="0 0 600 285" className="h-auto w-full" role="img" aria-label="Interactive Galvanic Cell">
          {/* Wire */}
          <path
            d="M 135 162 L 135 58 L 465 58 L 465 162"
            fill="none"
            stroke={hlWire ? "#2563eb" : "#1a1a1a"}
            strokeWidth={hlWire ? 3.5 : 2.5}
            strokeLinejoin="round"
          />

          {/* Voltmeter */}
          <g>
            <circle
              cx="300"
              cy="58"
              r="30"
              fill={hlMeter ? "#ecfdf5" : "#ffffff"}
              stroke={hlMeter ? "#059669" : isForward ? "#1a1a1a" : "#dc2626"}
              strokeWidth={hlMeter ? 3.2 : 2.2}
            />
            <text
              x="300"
              y="52"
              textAnchor="middle"
              fontSize="8.5"
              fontWeight="800"
              fill="#64748b"
            >
              VOLTMETER
            </text>
            <text
              x="300"
              y="68"
              textAnchor="middle"
              fontSize="13.5"
              fontWeight="900"
              fill={isForward ? "#047857" : isEq ? "#b45309" : "#b91c1c"}
            >
              {calc.eCell >= 0 ? "+" : ""}
              {calc.eCell.toFixed(2)} V
            </text>
          </g>

          {/* Animated Electrons */}
          {!isEq &&
            [0, 0.7, 1.4, 2.1].map((delay, idx) => (
              <g key={idx}>
                <circle r="5.5" fill="#facc15" stroke="#1a1a1a" strokeWidth="1.2">
                  <animateMotion
                    dur="2.8s"
                    begin={`${delay}s`}
                    repeatCount="indefinite"
                    path={electronPath}
                  />
                </circle>
                <text
                  fontSize="7"
                  fontWeight="900"
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill="#1a1a1a"
                >
                  e⁻
                  <animateMotion
                    dur="2.8s"
                    begin={`${delay}s`}
                    repeatCount="indefinite"
                    path={electronPath}
                  />
                </text>
              </g>
            ))}

          {/* Direction labels on wire */}
          <text x="205" y="47" textAnchor="middle" fontSize="10" fontWeight="700" fill="#2563eb">
            {isForward ? "e⁻ flow →" : isEq ? "Equilibrium" : "← reverse e⁻"}
          </text>
          <text x="395" y="47" textAnchor="middle" fontSize="10" fontWeight="700" fill="#475569">
            E° = {calc.e0Cell >= 0 ? "+" : ""}{calc.e0Cell.toFixed(2)} V
          </text>

          {/* Salt Bridge */}
          <path
            d="M 218 190 L 218 118 Q 218 102 234 102 L 366 102 Q 382 102 382 118 L 382 190"
            fill="none"
            stroke={hlBeakers ? "#f59e0b" : "#94a3b8"}
            strokeWidth="16"
            strokeLinecap="round"
            opacity="0.45"
          />
          <path
            d="M 218 190 L 218 118 Q 218 102 234 102 L 366 102 Q 382 102 382 118 L 382 190"
            fill="none"
            stroke="#334155"
            strokeWidth="1.6"
            strokeDasharray="4 3"
          />
          <rect x="260" y="92" width="80" height="20" rx="10" fill="#fef3c7" stroke="#d97706" strokeWidth="1" />
          <text x="300" y="105" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#92400e">
            Salt Bridge ({spec.saltBridge})
          </text>

          {/* Left Beaker (Anode) */}
          <g>
            <rect
              x="76"
              y="165"
              width="162"
              height="82"
              rx="6"
              fill={solutionColor(spec.anodeIon)}
              opacity="0.82"
            />
            <path
              d="M 74 134 L 74 240 Q 74 250 84 250 L 230 250 Q 240 250 240 240 L 240 134"
              fill="none"
              stroke={hlBeakers ? "#2563eb" : "#1a1a1a"}
              strokeWidth={hlBeakers ? 3 : 2.2}
            />
            <rect
              x="120"
              y="128"
              width="30"
              height="100"
              rx="4"
              fill={metalColor(spec.anodeMetal)}
              stroke={hlElectrodes ? "#dc2626" : "#1a1a1a"}
              strokeWidth={hlElectrodes ? 3 : 1.8}
            />
            <text x="135" y="182" textAnchor="middle" fontSize="11" fontWeight="900" fill="#0f172a">
              {spec.anodeMetal}
            </text>
            <text x="157" y="216" textAnchor="middle" fontSize="10" fontWeight="800" fill="#1e293b">
              {prettyIon(spec.anodeIon)}
            </text>
            <text x="157" y="232" textAnchor="middle" fontSize="10.5" fontWeight="900" fill="#0369a1">
              {anodeConc} M
            </text>
            <text x="157" y="269" textAnchor="middle" fontSize="11" fontWeight="800" fill="#b91c1c">
              ANODE (−) • Oxidation
            </text>
          </g>

          {/* Right Beaker (Cathode) */}
          <g>
            <rect
              x="362"
              y="165"
              width="162"
              height="82"
              rx="6"
              fill={solutionColor(spec.cathodeIon)}
              opacity="0.82"
            />
            <path
              d="M 360 134 L 360 240 Q 360 250 370 250 L 516 250 Q 526 250 526 240 L 526 134"
              fill="none"
              stroke={hlBeakers ? "#2563eb" : "#1a1a1a"}
              strokeWidth={hlBeakers ? 3 : 2.2}
            />
            <rect
              x="450"
              y="128"
              width="30"
              height="100"
              rx="4"
              fill={metalColor(spec.cathodeMetal)}
              stroke={hlElectrodes ? "#059669" : "#1a1a1a"}
              strokeWidth={hlElectrodes ? 3 : 1.8}
            />
            <text x="465" y="182" textAnchor="middle" fontSize="11" fontWeight="900" fill="#0f172a">
              {spec.cathodeMetal}
            </text>
            <text x="443" y="216" textAnchor="middle" fontSize="10" fontWeight="800" fill="#1e293b">
              {prettyIon(spec.cathodeIon)}
            </text>
            <text x="443" y="232" textAnchor="middle" fontSize="10.5" fontWeight="900" fill="#0369a1">
              {cathodeConc} M
            </text>
            <text x="443" y="269" textAnchor="middle" fontSize="11" fontWeight="800" fill="#047857">
              CATHODE (+) • Reduction
            </text>
          </g>
        </svg>
      </div>

      {/* Interactive Concentration Sliders */}
      <div className="grid gap-3 rounded-2xl border border-paper-line bg-white p-3.5 sm:grid-cols-[1fr_1fr_auto] sm:items-center">
        <div>
          <div className="flex items-center justify-between text-[11px] font-bold text-ink">
            <span>[{prettyIon(spec.anodeIon)}] Anode</span>
            <span className="font-mono text-accent">{anodeConc} M</span>
          </div>
          <input
            type="range"
            min={0}
            max={CONC_STEPS.length - 1}
            step={1}
            value={Math.max(
              0,
              CONC_STEPS.reduce(
                (best, v, idx) =>
                  Math.abs(v - anodeConc) < Math.abs(CONC_STEPS[best] - anodeConc)
                    ? idx
                    : best,
                0
              )
            )}
            onChange={(e) => setAnodeConc(CONC_STEPS[Number(e.target.value)])}
            className="mt-1.5 w-full accent-ink"
          />
        </div>

        <div>
          <div className="flex items-center justify-between text-[11px] font-bold text-ink">
            <span>[{prettyIon(spec.cathodeIon)}] Cathode</span>
            <span className="font-mono text-accent">{cathodeConc} M</span>
          </div>
          <input
            type="range"
            min={0}
            max={CONC_STEPS.length - 1}
            step={1}
            value={Math.max(
              0,
              CONC_STEPS.reduce(
                (best, v, idx) =>
                  Math.abs(v - cathodeConc) <
                  Math.abs(CONC_STEPS[best] - cathodeConc)
                    ? idx
                    : best,
                0
              )
            )}
            onChange={(e) => setCathodeConc(CONC_STEPS[Number(e.target.value)])}
            className="mt-1.5 w-full accent-ink"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:justify-end">
          <div
            className={cn(
              "rounded-xl border px-3 py-1.5 text-[11px] font-extrabold",
              isForward
                ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                : "border-amber-300 bg-amber-50 text-amber-900"
            )}
          >
            n = {calc.n} • log Q = {calc.logQ.toFixed(2)}
          </div>
          {modified && (
            <button
              type="button"
              onClick={() => {
                setAnodeConc(spec.anodeConc);
                setCathodeConc(spec.cathodeConc);
              }}
              className="inline-flex h-8 items-center gap-1 rounded-xl border border-paper-line px-2.5 text-[11px] font-bold text-ink hover:border-ink"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </button>
          )}
        </div>
      </div>
    </div>
  );
}