"use client";

import { useMemo, useState } from "react";
import { ChevronDown, ChevronUp, Sparkles } from "lucide-react";
import { FunctionPlotSim } from "@/components/visuals/FunctionPlotSim";
import { LinearProgramSim } from "@/components/visuals/LinearProgramSim";
import { formatNumericTick } from "@/lib/graphEngine";
import type {
  ElectricFieldSpec,
  GalvanicCellSpec,
  VisualSpec,
} from "@/types/lesson";

function gcd(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y !== 0) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x || 1;
}

function BuiltInGalvanicSim({
  spec,
  caption,
}: {
  spec: GalvanicCellSpec;
  caption?: string | null;
}) {
  const [anodeConc, setAnodeConc] = useState(spec.anodeConc);
  const [cathodeConc, setCathodeConc] = useState(spec.cathodeConc);

  const n = useMemo(() => {
    const g = gcd(spec.anodeElectrons, spec.cathodeElectrons);
    return (spec.anodeElectrons * spec.cathodeElectrons) / g;
  }, [spec.anodeElectrons, spec.cathodeElectrons]);

  const e0Cell = spec.cathodeE0 - spec.anodeE0;
  const expAnode = n / spec.anodeElectrons;
  const expCathode = n / spec.cathodeElectrons;
  const qVal = Math.pow(anodeConc, expAnode) / Math.pow(cathodeConc, expCathode);
  const eCell = e0Cell - (spec.rtByF / n) * Math.log10(Math.max(1e-12, qVal));

  return (
    <div className="flex flex-col gap-3 bg-[#FAF9F6] p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-mono font-bold text-ink">
          {spec.anodeMetal}(s) | {spec.anodeIon} ({anodeConc.toFixed(3)} M) ||{" "}
          {spec.cathodeIon} ({cathodeConc.toFixed(3)} M) | {spec.cathodeMetal}(s)
        </span>
        <span className="rounded-full bg-emerald-50 px-3 py-1 font-mono text-xs font-extrabold text-emerald-900 border border-emerald-200">
          E_cell = {eCell.toFixed(4)} V (E° = {e0Cell.toFixed(2)} V, n = {n})
        </span>
      </div>

      <div className="overflow-hidden rounded-2xl border border-paper-line bg-white p-3">
        <svg viewBox="0 0 640 210" className="h-auto w-full select-none">
          {/* Wire + Voltmeter */}
          <path
            d="M 150 65 L 150 28 L 285 28 M 355 28 L 490 28 L 490 65"
            fill="none"
            stroke="#1A1A1A"
            strokeWidth="2.2"
          />
          <circle cx="320" cy="28" r="24" fill="#FEF08A" stroke="#1A1A1A" strokeWidth="2" />
          <text x="320" y="32" textAnchor="middle" fontSize="11" fontWeight="900" fill="#1A1A1A">
            {eCell.toFixed(2)}V
          </text>
          <text x="215" y="21" textAnchor="middle" fontSize="10" fontWeight="800" fill="#2563EB">
            e⁻ flow →
          </text>

          {/* Left Beaker (Anode) */}
          <rect x="85" y="75" width="130" height="110" rx="10" fill="#EFF6FF" stroke="#1D4ED8" strokeWidth="2" />
          <rect x="140" y="60" width="20" height="95" rx="4" fill="#64748B" stroke="#1A1A1A" strokeWidth="1.6" />
          <text x="150" y="176" textAnchor="middle" fontSize="11" fontWeight="800" fill="#1E3A8A">
            Anode ({spec.anodeMetal}) • Oxidation
          </text>

          {/* Salt Bridge */}
          <path
            d="M 195 115 L 195 62 C 195 48, 210 48, 224 48 L 416 48 C 430 48, 445 48, 445 62 L 445 115"
            fill="none"
            stroke="#D97706"
            strokeWidth="12"
            strokeLinecap="round"
            opacity="0.35"
          />
          <text x="320" y="74" textAnchor="middle" fontSize="10" fontWeight="800" fill="#92400E">
            Salt Bridge ({spec.saltBridge})
          </text>

          {/* Right Beaker (Cathode) */}
          <rect x="425" y="75" width="130" height="110" rx="10" fill="#FEF2F2" stroke="#DC2626" strokeWidth="2" />
          <rect x="480" y="60" width="20" height="95" rx="4" fill="#B45309" stroke="#1A1A1A" strokeWidth="1.6" />
          <text x="490" y="176" textAnchor="middle" fontSize="11" fontWeight="800" fill="#991B1B">
            Cathode ({spec.cathodeMetal}) • Reduction
          </text>
        </svg>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 text-xs">
        <label className="flex flex-col gap-1 rounded-xl border border-paper-line bg-white px-3 py-2">
          <span className="font-bold text-ink">
            [{spec.anodeIon}] Anode: {anodeConc.toFixed(3)} M
          </span>
          <input
            type="range"
            min={0.001}
            max={1}
            step={0.005}
            value={anodeConc}
            onChange={(e) => setAnodeConc(Number(e.target.value))}
          />
        </label>
        <label className="flex flex-col gap-1 rounded-xl border border-paper-line bg-white px-3 py-2">
          <span className="font-bold text-ink">
            [{spec.cathodeIon}] Cathode: {cathodeConc.toFixed(3)} M
          </span>
          <input
            type="range"
            min={0.001}
            max={1}
            step={0.005}
            value={cathodeConc}
            onChange={(e) => setCathodeConc(Number(e.target.value))}
          />
        </label>
      </div>
      {caption && <p className="text-[11.5px] text-ink-muted">{caption}</p>}
    </div>
  );
}

function BuiltInElectricFieldSim({
  spec,
  caption,
}: {
  spec: ElectricFieldSpec;
  caption?: string | null;
}) {
  const xs = spec.charges.map((c) => c.x);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const span = Math.max(1, maxX - minX);
  const viewMin = minX - span * 0.45;
  const viewMax = maxX + span * 0.45;

  const toSvgX = (x: number) => 50 + ((x - viewMin) / (viewMax - viewMin)) * 540;

  return (
    <div className="flex flex-col gap-2.5 bg-[#FAF9F6] p-4 sm:p-5">
      <div className="overflow-hidden rounded-2xl border border-paper-line bg-white p-3">
        <svg viewBox="0 0 640 150" className="h-auto w-full select-none">
          <line x1="40" y1="80" x2="600" y2="80" stroke="#94A3B8" strokeWidth="1.6" />
          {spec.charges.map((ch, idx) => {
            const px = toSvgX(ch.x);
            const isPos = ch.qMicroC >= 0;
            return (
              <g key={idx}>
                <circle
                  cx={px}
                  cy="80"
                  r="18"
                  fill={isPos ? "#FEE2E2" : "#DBEAFE"}
                  stroke={isPos ? "#DC2626" : "#2563EB"}
                  strokeWidth="2.2"
                />
                <text
                  x={px}
                  y="84"
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="900"
                  fill={isPos ? "#991B1B" : "#1E3A8A"}
                >
                  {ch.qMicroC > 0 ? `+${ch.qMicroC}` : ch.qMicroC}μC
                </text>
                <text
                  x={px}
                  y="116"
                  textAnchor="middle"
                  fontSize="10"
                  fontWeight="700"
                  fill="#57534E"
                >
                  x = {formatNumericTick(ch.x)} {spec.unitLabel}
                </text>
              </g>
            );
          })}
          {typeof spec.nullPointX === "number" &&
            Number.isFinite(spec.nullPointX) && (
              <g>
                <circle
                  cx={toSvgX(spec.nullPointX)}
                  cy="80"
                  r="6"
                  fill="#10B981"
                  stroke="#1A1A1A"
                  strokeWidth="1.6"
                />
                <text
                  x={toSvgX(spec.nullPointX)}
                  y="52"
                  textAnchor="middle"
                  fontSize="10.5"
                  fontWeight="800"
                  fill="#065F46"
                >
                  Null Point ({formatNumericTick(spec.nullPointX)} {spec.unitLabel})
                </text>
              </g>
            )}
        </svg>
      </div>
      {caption && <p className="text-[11.5px] text-ink-muted">{caption}</p>}
    </div>
  );
}

export function VisualStage({
  spec,
}: {
  spec: VisualSpec;
  activeStepIndex?: number;
  onSelectStep?: (idx: number) => void;
}) {
  const [open, setOpen] = useState(true);

  const hasRenderable =
    (spec.type === "function_plot" && Boolean(spec.functionPlot)) ||
    (spec.type === "linear_program" && Boolean(spec.linearProgram)) ||
    (spec.type === "galvanic_cell" && Boolean(spec.galvanicCell)) ||
    (spec.type === "electric_field" && Boolean(spec.electricField));

  if (!hasRenderable) return null;

  const badgeText =
    spec.type === "linear_program"
      ? "FEASIBLE REGION"
      : spec.type === "function_plot"
        ? "LIVE 2D GRAPH"
        : spec.type === "galvanic_cell"
          ? "GALVANIC CELL"
          : "ELECTRIC FIELD";

  return (
    <div className="border-b border-paper-line bg-white">
      <div className="flex items-center justify-between gap-2 border-b border-paper-line/70 px-5 py-2.5 sm:px-7">
        <div className="flex min-w-0 items-center gap-2">
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-highlight px-2.5 py-0.5 text-[10px] font-extrabold tracking-wider text-ink">
            <Sparkles className="h-3 w-3" />
            {badgeText}
          </span>
          <span className="truncate text-xs font-extrabold text-ink">
            {spec.title}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setOpen((p) => !p)}
          className="inline-flex shrink-0 items-center gap-1 rounded-full border border-paper-line bg-white px-2.5 py-1 text-[11px] font-bold text-ink-muted hover:border-ink hover:text-ink"
        >
          {open ? (
            <>
              <ChevronUp className="h-3 w-3" />
              Hide Visual
            </>
          ) : (
            <>
              <ChevronDown className="h-3 w-3" />
              Show Visual
            </>
          )}
        </button>
      </div>

      {open && (
        <div>
          {spec.type === "linear_program" && spec.linearProgram && (
            <LinearProgramSim
              spec={spec.linearProgram}
              caption={spec.caption}
            />
          )}
          {spec.type === "function_plot" && spec.functionPlot && (
            <FunctionPlotSim spec={spec.functionPlot} caption={spec.caption} />
          )}
          {spec.type === "galvanic_cell" && spec.galvanicCell && (
            <BuiltInGalvanicSim
              spec={spec.galvanicCell}
              caption={spec.caption}
            />
          )}
          {spec.type === "electric_field" && spec.electricField && (
            <BuiltInElectricFieldSim
              spec={spec.electricField}
              caption={spec.caption}
            />
          )}
        </div>
      )}
    </div>
  );
}