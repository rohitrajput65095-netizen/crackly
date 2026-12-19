"use client";

import { Fragment, useEffect, useState } from "react";
import { ArrowDown, ArrowRight, CheckCircle2, Sparkles } from "lucide-react";
import { MathText } from "@/components/math/MathText";
import { cn } from "@/lib/utils";
import type { ProcessFlowSpec } from "@/types/lesson";

export function ProcessFlowSim({
  spec,
  activeStepIndex = 0,
  onSelectStep,
}: {
  spec: ProcessFlowSpec;
  activeStepIndex?: number;
  onSelectStep?: (stepIndex: number) => void;
}) {
  const nodes = spec.nodes;
  const syncedIndex = Math.min(Math.max(0, activeStepIndex), nodes.length - 1);
  const [selectedIndex, setSelectedIndex] = useState(syncedIndex);

  useEffect(() => {
    setSelectedIndex(syncedIndex);
  }, [syncedIndex, spec]);

  const activeNode = nodes[selectedIndex] ?? nodes[0];

  const handleNodeClick = (idx: number) => {
    setSelectedIndex(idx);
    const targetStep = nodes[idx]?.stepNumber
      ? Math.max(0, (nodes[idx].stepNumber as number) - 1)
      : idx;
    onSelectStep?.(targetStep);
  };

  return (
    <div className="space-y-3">
      {/* Connected Stage Cards */}
      <div className="rounded-2xl border border-paper-line bg-[#FAF9F6] p-3.5 sm:p-4">
        <div className="flex flex-col items-stretch gap-2 md:flex-row md:items-center md:gap-1.5">
          {nodes.map((node, idx) => {
            const isSelected = idx === selectedIndex;
            const isDone = idx < syncedIndex;
            return (
              <Fragment key={idx}>
                <button
                  type="button"
                  onClick={() => handleNodeClick(idx)}
                  className={cn(
                    "group flex flex-1 flex-col items-start rounded-2xl border p-3 text-left transition",
                    isSelected
                      ? "border-ink bg-highlight/55 shadow-xs ring-2 ring-ink/10"
                      : isDone
                        ? "border-emerald-300 bg-emerald-50/70 hover:border-ink"
                        : "border-paper-line bg-white hover:border-ink/60"
                  )}
                >
                  <div className="flex w-full items-center justify-between gap-1.5">
                    <span
                      className={cn(
                        "inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[10px] font-black",
                        isSelected
                          ? "bg-ink text-paper"
                          : isDone
                            ? "bg-emerald-600 text-white"
                            : "bg-paper-line text-ink"
                      )}
                    >
                      {idx + 1}
                    </span>
                    {node.tag && (
                      <span className="truncate rounded-full border border-ink/15 bg-white/90 px-2 py-0.5 text-[9.5px] font-extrabold text-accent">
                        <MathText text={node.tag} />
                      </span>
                    )}
                  </div>

                  <p className="mt-2 text-xs font-extrabold leading-snug text-ink sm:text-[13px]">
                    <MathText text={node.stage} />
                  </p>
                  {node.subtitle && (
                    <p className="mt-0.5 text-[11px] leading-snug text-ink-muted">
                      <MathText text={node.subtitle} />
                    </p>
                  )}
                </button>

                {idx < nodes.length - 1 && (
                  <div className="flex shrink-0 items-center justify-center text-ink-muted">
                    <ArrowRight className="hidden h-4 w-4 md:block" />
                    <ArrowDown className="h-4 w-4 md:hidden" />
                  </div>
                )}
              </Fragment>
            );
          })}
        </div>

        {/* Active Stage Focused Explanation */}
        {activeNode && (
          <div className="mt-3 rounded-xl border border-ink/15 bg-white px-4 py-3 text-xs leading-relaxed text-ink sm:text-[13px]">
            <p className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-accent">
              <Sparkles className="h-3 w-3" />
              Stage {selectedIndex + 1}: <MathText text={activeNode.stage} />
            </p>
            <p className="mt-1 text-ink/90">
              <MathText text={activeNode.detail} />
            </p>
          </div>
        )}
      </div>

      {/* Final Outcome Strip */}
      {spec.outcome && (
        <div className="flex items-start gap-2 rounded-2xl border border-emerald-300 bg-emerald-50/80 px-4 py-2.5 text-xs font-bold text-emerald-950">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          <span>
            <MathText text={spec.outcome} />
          </span>
        </div>
      )}
    </div>
  );
}