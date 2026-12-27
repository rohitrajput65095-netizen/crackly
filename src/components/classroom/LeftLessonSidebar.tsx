"use client";

import {
  Check,
  Clock,
  Plus,
  RefreshCw,
  Sparkles,
  Star,
} from "lucide-react";
import { MathText } from "@/components/math/MathText";
import { cn } from "@/lib/utils";

export interface LeftLessonSubtopic {
  id: string;
  label: string;
  beatIdx: number;
}

export interface LeftLessonStepItem {
  idx: number;
  num: number;
  title: string;
  estimatedSec?: number;
  done: boolean;
  current: boolean;
  subtopics?: LeftLessonSubtopic[];
}

export interface LeftLessonSidebarProps {
  title: string;
  subject: string;
  classLevel: number;
  steps: LeftLessonStepItem[];
  activeBeatIndex: number;
  wrapupUnlocked: boolean;
  progressPct: number;
  estimatedDurationLabel: string | null;
  starred: boolean;
  toQuizLabel: string;
  newTopicLabel: string;
  onSelectStep: (stepIdx: number) => void;
  onSelectSubtopic?: (stepIdx: number, beatIdx: number) => void;
  onOpenWrapup: () => void;
  onNewTopic: () => void;
  onToggleStar: () => void;
  onRegenerate: () => void;
  className?: string;
}

function formatStepDuration(sec?: number): string {
  const safeSec = sec && Number.isFinite(sec) ? sec : 60;
  if (safeSec < 60) return `${Math.round(safeSec)}s`;
  const mins = Math.round((safeSec / 60) * 10) / 10;
  return `~${Number.isInteger(mins) ? mins : mins.toFixed(1)}m`;
}

export function LeftLessonSidebar({
  steps,
  activeBeatIndex,
  wrapupUnlocked,
  progressPct,
  estimatedDurationLabel,
  starred,
  toQuizLabel,
  newTopicLabel,
  onSelectStep,
  onSelectSubtopic,
  onOpenWrapup,
  onNewTopic,
  onToggleStar,
  onRegenerate,
  className,
}: LeftLessonSidebarProps) {
  const clampedPct = Math.max(0, Math.min(100, Math.round(progressPct)));

  return (
    <aside
      className={cn(
        "crackly-dark-math flex h-full flex-col bg-[#111113] text-[#F4F4F0]",
        className
      )}
    >
      {/* Whisper-quiet Roadmap Header */}
      <div className="px-5 pt-7 pb-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[#71717A]">
            Roadmap
          </span>
          <div className="flex items-center gap-2 font-mono text-[10.5px] text-[#71717A]">
            {estimatedDurationLabel && (
              <span className="inline-flex items-center gap-1">
                <Clock className="h-2.5 w-2.5" />
                <span>{estimatedDurationLabel}</span>
              </span>
            )}
            <span className="text-[#A1A1AA]">{clampedPct}%</span>
          </div>
        </div>

        {/* Hairline Progress Bar */}
        <div className="mt-2.5 h-[1.5px] w-full overflow-hidden rounded-full bg-white/[0.08]">
          <div
            className="h-full rounded-full bg-[#818CF8] transition-all duration-500"
            style={{ width: `${clampedPct}%` }}
          />
        </div>
      </div>

      {/* Borderless Vertical Step List */}
      <div className="no-scrollbar flex-1 overflow-y-auto px-3.5 py-2">
        <nav className="space-y-1" aria-label="Lesson roadmap">
          {steps.map((item) => {
            const dur = formatStepDuration(item.estimatedSec);
            return (
              <div key={item.num} className="space-y-1">
                <button
                  type="button"
                  onClick={() => onSelectStep(item.idx)}
                  className={cn(
                    "group flex w-full items-start gap-2.5 rounded-lg px-2 py-2 text-left transition",
                    item.current
                      ? "text-[#F4F4F0]"
                      : item.done
                        ? "text-[#8A8A93] hover:text-[#D4D4D8]"
                        : "text-[#63636B] hover:text-[#A1A1AA]"
                  )}
                >
                  {/* Minimal Status Marker */}
                  <span className="mt-1 flex h-3.5 w-3.5 shrink-0 items-center justify-center">
                    {item.done ? (
                      <Check className="h-3 w-3 stroke-[2.5] text-[#6EE7B7]" />
                    ) : item.current ? (
                      <span className="h-1.5 w-1.5 rounded-full bg-[#F4F4F0] shadow-[0_0_8px_rgba(244,244,240,0.65)]" />
                    ) : (
                      <span className="h-1 w-1 rounded-full bg-[#3F3F46] transition group-hover:bg-[#71717A]" />
                    )}
                  </span>

                  <span className="min-w-0 flex-1">
                    <span
                      className={cn(
                        "block text-[13px] leading-snug",
                        item.current ? "font-semibold" : "font-normal"
                      )}
                    >
                      <span className="mr-1.5 font-mono text-[11px] opacity-70">
                        {item.num}.
                      </span>
                      <MathText text={item.title} />
                    </span>

                    {item.current && (
                      <span className="mt-0.5 block font-mono text-[10px] text-[#71717A]">
                        {dur}
                      </span>
                    )}
                  </span>
                </button>

                {/* Subtle Active Subtopics */}
                {item.current &&
                  item.subtopics &&
                  item.subtopics.length > 0 && (
                    <div className="ml-4 space-y-0.5 border-l border-white/[0.08] pl-3 pb-1">
                      {item.subtopics.map((sub) => {
                        const isBeatCurrent = sub.beatIdx === activeBeatIndex;
                        const isBeatPast = sub.beatIdx < activeBeatIndex;
                        return (
                          <button
                            key={sub.id}
                            type="button"
                            onClick={() =>
                              onSelectSubtopic?.(item.idx, sub.beatIdx)
                            }
                            className={cn(
                              "flex w-full items-center gap-2 rounded-md px-1.5 py-1 text-left text-[11.5px] transition",
                              isBeatCurrent
                                ? "font-medium text-[#C7D2FE]"
                                : isBeatPast
                                  ? "text-[#8A8A93] hover:text-[#D4D4D8]"
                                  : "text-[#52525B] hover:text-[#8A8A93]"
                            )}
                          >
                            <span
                              className={cn(
                                "h-1 w-1 shrink-0 rounded-full",
                                isBeatCurrent
                                  ? "bg-[#818CF8]"
                                  : isBeatPast
                                    ? "bg-[#6EE7B7]/70"
                                    : "bg-[#3F3F46]"
                              )}
                            />
                            <span className="min-w-0 flex-1 truncate">
                              <MathText text={sub.label} />
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
              </div>
            );
          })}

          {/* Check & Recap Node */}
          <button
            type="button"
            onClick={onOpenWrapup}
            className={cn(
              "mt-2 flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left text-[12.5px] transition",
              wrapupUnlocked
                ? "font-semibold text-[#6EE7B7]"
                : "text-[#63636B] hover:text-[#D4D4D8]"
            )}
          >
            <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center">
              <Sparkles
                className={cn(
                  "h-3 w-3",
                  wrapupUnlocked ? "text-[#6EE7B7]" : "text-[#71717A]"
                )}
              />
            </span>
            <span className="min-w-0 flex-1 truncate">{toQuizLabel}</span>
          </button>
        </nav>
      </div>

      {/* Quiet Footer Actions (extra bottom padding clears Next.js dev badge) */}
      <div className="flex items-center justify-between gap-2 px-4 pt-2 pb-14">
        <button
          type="button"
          onClick={onNewTopic}
          className="inline-flex h-7 items-center gap-1.5 rounded-full border border-white/[0.1] bg-white/[0.03] px-3 text-[11.5px] font-medium text-[#D4D4D8] transition hover:border-white/20 hover:bg-white/[0.07] hover:text-white"
        >
          <Plus className="h-3 w-3" />
          <span>{newTopicLabel}</span>
        </button>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onToggleStar}
            className={cn(
              "inline-flex h-7 w-7 items-center justify-center rounded-full text-[#71717A] transition hover:bg-white/[0.06] hover:text-[#F4F4F0]",
              starred && "text-[#818CF8]"
            )}
            title={starred ? "Remove Star" : "Star Lesson"}
            aria-label={starred ? "Remove Star" : "Star Lesson"}
          >
            <Star className={cn("h-3.5 w-3.5", starred && "fill-current")} />
          </button>

          <button
            type="button"
            onClick={onRegenerate}
            className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[#71717A] transition hover:bg-white/[0.06] hover:text-[#F4F4F0]"
            title="Regenerate Lesson"
            aria-label="Regenerate Lesson"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </aside>
  );
}