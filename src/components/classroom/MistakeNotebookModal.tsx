"use client";

import { useEffect, useMemo, useState } from "react";
import {
  BookX,
  CheckCircle2,
  RotateCcw,
  Sparkles,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import { MathText } from "@/components/math/MathText";
import type { MistakeEntry } from "@/lib/mistakeNotebookDb";
import { cn } from "@/lib/utils";
import type { LanguageMode } from "@/types/curriculum";

interface MistakeNotebookModalProps {
  open: boolean;
  onClose: () => void;
  classLevel: number;
  language: LanguageMode;
  mistakes: MistakeEntry[];
  onMarkMastered: (id: string) => void;
  onClearAll: () => void;
  onReteachTopic: (topicPrompt: string) => void;
}

const COPY: Record<LanguageMode, Record<string, string>> = {
  english: {
    title: "Mistake Notebook",
    subtitle: "Wrong quiz answers are saved here for fast exam revision.",
    all: "All",
    emptyTitle: "Zero mistakes saved!",
    emptyMsg:
      "Whenever you miss a Quick Check question, it will automatically appear here.",
    wrongTimes: "missed",
    retryHint: "Tap an option to retry this question:",
    correctRetry: "Nailed it! Ready to clear this mistake.",
    wrongRetry: "Still tricky — check the explanation below:",
    markMastered: "Mark Mastered",
    reteach: "Re-teach Topic",
    clearAll: "Clear All",
    close: "Close",
  },
  hinglish: {
    title: "Mistake Notebook",
    subtitle: "Quiz me jo sawal galat hote hain, exam revision ke liye yahan save rehte hain.",
    all: "All",
    emptyTitle: "Abhi koi mistake saved nahi hai!",
    emptyMsg:
      "Quick Check me koi bhi sawal galat hone par woh apne aap yahan add ho jayega.",
    wrongTimes: "baar galat",
    retryHint: "Dobara try karne ke liye option par tap karo:",
    correctRetry: "Ab bilkul sahi! Isko mastered mark kar sakte ho.",
    wrongRetry: "Koi baat nahi — neeche explanation dekho:",
    markMastered: "Mastered (Hatao)",
    reteach: "Fir Se Padhao",
    clearAll: "Sab Saaf Karo",
    close: "Band Karo",
  },
  hindi: {
    title: "मिस्टेक नोटबुक",
    subtitle: "क्विज़ में गलत हुए प्रश्न परीक्षा रिवीज़न के लिए यहाँ सेव रहते हैं।",
    all: "सभी",
    emptyTitle: "कोई गलती सेव नहीं है!",
    emptyMsg: "क्विक चेक में कोई भी प्रश्न गलत होने पर वह अपने आप यहाँ जुड़ जाएगा।",
    wrongTimes: "बार गलत",
    retryHint: "फिर से हल करने के लिए विकल्प चुनें:",
    correctRetry: "बिल्कुल सही! अब इसे हटाया जा सकता है।",
    wrongRetry: "नीचे सही व्याख्या देखें:",
    markMastered: "याद हो गया (हटाएं)",
    reteach: "फिर से पढ़ाएं",
    clearAll: "सभी हटाएं",
    close: "बंद करें",
  },
};

export function MistakeNotebookModal({
  open,
  onClose,
  classLevel,
  language,
  mistakes,
  onMarkMastered,
  onClearAll,
  onReteachTopic,
}: MistakeNotebookModalProps) {
  const copy = COPY[language];
  const [subjectFilter, setSubjectFilter] = useState<string>("all");
  const [retryChoices, setRetryChoices] = useState<Record<string, number>>({});

  const subjects = useMemo(() => {
    const unique = Array.from(new Set(mistakes.map((m) => m.subject))).filter(
      Boolean
    );
    return unique;
  }, [mistakes]);

  const filtered = useMemo(() => {
    if (subjectFilter === "all") return mistakes;
    return mistakes.filter((m) => m.subject === subjectFilter);
  }, [mistakes, subjectFilter]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (subjectFilter !== "all" && !subjects.includes(subjectFilter)) {
      setSubjectFilter("all");
    }
  }, [subjectFilter, subjects]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/60 p-3 backdrop-blur-xs sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={copy.title}
      onClick={onClose}
    >
      <div
        className="flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border-2 border-ink bg-paper text-ink shadow-[6px_6px_0px_#1A1A1A]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-paper-line bg-white px-5 py-4">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-rose-300 bg-rose-50 px-2.5 py-0.5 text-[10.5px] font-extrabold text-rose-800">
              <BookX className="h-3 w-3" />
              <span>Class {classLevel}</span>
            </div>
            <h2 className="mt-1 text-lg font-black tracking-tight text-ink">
              {copy.title}{" "}
              {mistakes.length > 0 && (
                <span className="text-sm font-bold text-ink-muted">
                  ({mistakes.length})
                </span>
              )}
            </h2>
            <p className="mt-0.5 text-xs text-ink-muted">{copy.subtitle}</p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-paper-line bg-paper text-ink hover:border-ink"
            aria-label={copy.close}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Subject Filter & Clear */}
        {mistakes.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-paper-line/80 bg-[#FAF9F6] px-5 py-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSubjectFilter("all")}
                className={cn(
                  "rounded-full px-2.5 py-1 text-[11px] font-bold transition",
                  subjectFilter === "all"
                    ? "bg-ink text-paper"
                    : "border border-paper-line bg-white text-ink-muted hover:border-ink hover:text-ink"
                )}
              >
                {copy.all} ({mistakes.length})
              </button>
              {subjects.map((sub) => (
                <button
                  key={sub}
                  type="button"
                  onClick={() => setSubjectFilter(sub)}
                  className={cn(
                    "rounded-full px-2.5 py-1 text-[11px] font-bold transition",
                    subjectFilter === sub
                      ? "bg-ink text-paper"
                      : "border border-paper-line bg-white text-ink-muted hover:border-ink hover:text-ink"
                  )}
                >
                  {sub}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                setRetryChoices({});
                onClearAll();
              }}
              className="inline-flex items-center gap-1 rounded-full border border-paper-line bg-white px-2.5 py-1 text-[11px] font-bold text-rose-700 hover:border-rose-400 hover:bg-rose-50"
            >
              <Trash2 className="h-3 w-3" />
              <span>{copy.clearAll}</span>
            </button>
          </div>
        )}

        {/* Mistakes List */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5">
          {filtered.length === 0 ? (
            <div className="rounded-3xl border border-paper-line bg-white px-6 py-12 text-center">
              <Sparkles className="mx-auto h-8 w-8 text-emerald-600" />
              <p className="mt-3 text-base font-black text-ink">
                {copy.emptyTitle}
              </p>
              <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-ink-muted">
                {copy.emptyMsg}
              </p>
            </div>
          ) : (
            filtered.map((item) => {
              const chosen = retryChoices[item.id];
              const answered = chosen !== undefined;
              const gotRight = chosen === item.correctIndex;

              return (
                <article
                  key={item.id}
                  className="rounded-2xl border border-paper-line bg-white p-4 shadow-2xs sm:p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full bg-paper px-2.5 py-0.5 text-[10.5px] font-extrabold text-ink">
                        {item.subject}
                      </span>
                      <span className="truncate text-xs font-bold text-ink-muted">
                        {item.lessonTitle}
                      </span>
                    </div>
                    <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-extrabold text-rose-700">
                      {item.wrongCount}x {copy.wrongTimes}
                    </span>
                  </div>

                  <p className="mt-2.5 text-sm font-extrabold leading-relaxed text-ink sm:text-[15px]">
                    <MathText text={item.question} />
                  </p>

                  {!answered && (
                    <p className="mt-2 text-[11px] font-semibold text-ink-muted">
                      {copy.retryHint}
                    </p>
                  )}

                  <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
                    {item.options.map((opt, oi) => {
                      const isCorrect = oi === item.correctIndex;
                      const isChosen = oi === chosen;

                      return (
                        <button
                          key={oi}
                          type="button"
                          onClick={() =>
                            setRetryChoices((prev) => ({
                              ...prev,
                              [item.id]: oi,
                            }))
                          }
                          className={cn(
                            "flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs font-semibold transition sm:text-[13px]",
                            !answered &&
                              "border-paper-line bg-paper text-ink hover:border-ink",
                            answered &&
                              isCorrect &&
                              "border-emerald-600 bg-emerald-50 text-emerald-950",
                            answered &&
                              isChosen &&
                              !isCorrect &&
                              "border-rose-500 bg-rose-50 text-rose-950",
                            answered &&
                              !isChosen &&
                              !isCorrect &&
                              "border-paper-line bg-paper text-ink-muted opacity-60"
                          )}
                        >
                          <MathText text={opt} />
                          {answered && isCorrect && (
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                          )}
                          {answered && isChosen && !isCorrect && (
                            <XCircle className="h-4 w-4 shrink-0 text-rose-600" />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {answered && (
                    <div
                      className={cn(
                        "mt-3 rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed",
                        gotRight
                          ? "border-emerald-200 bg-emerald-50/70 text-emerald-950"
                          : "border-amber-200 bg-amber-50/70 text-ink"
                      )}
                    >
                      <p className="font-extrabold">
                        {gotRight ? copy.correctRetry : copy.wrongRetry}
                      </p>
                      <p className="mt-1">
                        <MathText text={item.explanation} />
                      </p>
                    </div>
                  )}

                  <div className="mt-3.5 flex flex-wrap items-center justify-end gap-2 border-t border-paper-line/70 pt-3">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onReteachTopic(item.topicQuery || item.lessonTitle);
                      }}
                      className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-paper-line bg-paper px-3 text-[11px] font-bold text-ink hover:border-ink"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>{copy.reteach}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setRetryChoices((prev) => {
                          const next = { ...prev };
                          delete next[item.id];
                          return next;
                        });
                        onMarkMastered(item.id);
                      }}
                      className={cn(
                        "inline-flex h-8 items-center gap-1.5 rounded-xl px-3 text-[11px] font-extrabold transition",
                        gotRight
                          ? "bg-emerald-600 text-white hover:bg-emerald-700"
                          : "border border-emerald-300 bg-emerald-50 text-emerald-900 hover:border-emerald-600"
                      )}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>{copy.markMastered}</span>
                    </button>
                  </div>
                </article>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}