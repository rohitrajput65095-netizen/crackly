"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  BookOpen,
  Lightbulb,
  Loader2,
  MessageCircleQuestion,
  Trash2,
  X,
} from "lucide-react";
import { MathText } from "@/components/math/MathText";
import type { StepDoubtItem } from "@/lib/lessonHistoryDb";
import { cn } from "@/lib/utils";

export interface KeywordExplanationState {
  keyword: string;
  loading: boolean;
  answer: string | null;
  quickTip: string | null;
  error: string | null;
}

export function InteractiveKeywordBar({
  keywords,
  activeKeyword,
  onSelectKeyword,
  onCloseKeyword,
  hintLabel,
}: {
  keywords: string[];
  activeKeyword: KeywordExplanationState | null;
  onSelectKeyword: (keyword: string) => void;
  onCloseKeyword: () => void;
  hintLabel: string;
}) {
  if (keywords.length === 0) return null;

  return (
    <div className="mt-3">
      <div className="flex flex-wrap items-center gap-1.5">
        {keywords.map((kw, ki) => {
          const isSelected = activeKeyword?.keyword === kw;
          return (
            <button
              key={`${kw}-${ki}`}
              type="button"
              onClick={() =>
                isSelected ? onCloseKeyword() : onSelectKeyword(kw)
              }
              title={hintLabel}
              className={cn(
                "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-bold transition",
                isSelected
                  ? "border-ink bg-ink text-paper"
                  : "border-paper-line bg-paper text-ink hover:border-ink/60 hover:bg-highlight/45"
              )}
            >
              <BookOpen className="h-2.5 w-2.5 opacity-70" />
              <span>{kw}</span>
            </button>
          );
        })}
        <span className="ml-1 text-[10px] font-medium text-ink-muted">
          {hintLabel}
        </span>
      </div>

      <AnimatePresence>
        {activeKeyword && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.14 }}
            className="mt-2.5 rounded-2xl border border-ink/15 bg-[#FAF9F6] px-4 py-3 text-xs leading-relaxed"
          >
            <div className="flex items-start justify-between gap-2">
              <p className="font-extrabold text-ink">{activeKeyword.keyword}</p>
              <button
                type="button"
                onClick={onCloseKeyword}
                className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-ink-muted hover:bg-paper hover:text-ink"
                aria-label="Close definition"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {activeKeyword.loading ? (
              <p className="mt-1.5 inline-flex items-center gap-1.5 text-ink-muted">
                <Loader2 className="h-3 w-3 animate-spin" />
                Explaining term...
              </p>
            ) : activeKeyword.error ? (
              <p className="mt-1 text-rose-700">{activeKeyword.error}</p>
            ) : (
              <>
                {activeKeyword.answer && (
                  <p className="mt-1 text-[13px] text-ink/90">
                    <MathText text={activeKeyword.answer} />
                  </p>
                )}
                {activeKeyword.quickTip && (
                  <p className="mt-1.5 flex items-start gap-1.5 text-[11.5px] text-ink-muted">
                    <Lightbulb className="mt-0.5 h-3 w-3 shrink-0 text-amber-600" />
                    <span>
                      <MathText text={activeKeyword.quickTip} />
                    </span>
                  </p>
                )}
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function StepDoubtThread({
  doubts,
  loadingQuestion,
  teacherName,
  onDeleteDoubt,
  headingLabel,
}: {
  doubts: StepDoubtItem[];
  loadingQuestion: string | null;
  teacherName: string;
  onDeleteDoubt: (id: string) => void;
  headingLabel: string;
}) {
  if (doubts.length === 0 && !loadingQuestion) return null;

  return (
    <div className="mt-6 border-t border-paper-line/70 pt-4">
      <p className="mb-3 flex items-center gap-1.5 text-[10.5px] font-extrabold uppercase tracking-wider text-accent">
        <MessageCircleQuestion className="h-3.5 w-3.5" />
        {headingLabel} ({doubts.length})
      </p>

      <div className="space-y-3">
        {doubts.map((item) => (
          <div
            key={item.id}
            className="rounded-2xl border border-paper-line bg-[#FAF9F6] p-3.5 text-xs leading-relaxed sm:text-[13px]"
          >
            <div className="flex items-start justify-between gap-2">
              <p className="font-extrabold text-ink">Q: {item.question}</p>
              <button
                type="button"
                onClick={() => onDeleteDoubt(item.id)}
                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-ink-muted hover:bg-white hover:text-rose-600"
                title="Remove doubt"
                aria-label="Remove doubt"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
            <p className="mt-1.5 text-ink/90">
              <strong className="font-bold text-ink">{teacherName}: </strong>
              <MathText text={item.answer} />
            </p>
            {item.quickTip && (
              <p className="mt-2 flex items-start gap-1.5 rounded-xl bg-highlight/35 px-3 py-1.5 text-[12px] text-ink">
                <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" />
                <span>
                  <MathText text={item.quickTip} />
                </span>
              </p>
            )}
          </div>
        ))}

        {loadingQuestion && (
          <div className="rounded-2xl border border-paper-line bg-[#FAF9F6] p-3.5 text-xs">
            <p className="font-extrabold text-ink">Q: {loadingQuestion}</p>
            <p className="mt-1.5 inline-flex items-center gap-1.5 text-ink-muted">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" />
              {teacherName} jawab likh rahi hain...
            </p>
          </div>
        )}
      </div>
    </div>
  );
}