"use client";

import { useEffect, useRef, useState } from "react";
import {
  BookX,
  CalendarClock,
  Crown,
  Layers,
  SlidersHorizontal,
  Trophy,
} from "lucide-react";
import InstallAppButton from "@/components/InstallAppButton";
import { PLANS, type DailyQuotaState } from "@/lib/plans";
import { cn } from "@/lib/utils";
import type { LanguageMode } from "@/types/curriculum";

const LANGUAGE_OPTIONS: { id: LanguageMode; label: string; short: string }[] = [
  { id: "hinglish", label: "Hinglish", short: "Hinglish" },
  { id: "english", label: "English", short: "EN" },
  { id: "hindi", label: "हिंदी", short: "हिंदी" },
];

interface HeaderMenuProps {
  activeLang: LanguageMode;
  loading: boolean;
  mounted: boolean;
  quota: DailyQuotaState;
  hasActivePlan: boolean;
  practiceTestLabel: string;
  mistakeCount: number;
  timetableProgress: { total: number; done: number };
  onLanguageChange: (lang: LanguageMode) => void;
  onOpenPricing: () => void;
  onOpenPracticeTest: () => void;
  onOpenFlashcards: () => void;
  onOpenMistakes: () => void;
  onOpenTimetable: () => void;
}

export function HeaderMenu({
  activeLang,
  loading,
  mounted,
  quota,
  hasActivePlan,
  practiceTestLabel,
  mistakeCount,
  timetableProgress,
  onLanguageChange,
  onOpenPricing,
  onOpenPracticeTest,
  onOpenFlashcards,
  onOpenMistakes,
  onOpenTimetable,
}: HeaderMenuProps) {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [open]);

  const currentLang =
    LANGUAGE_OPTIONS.find((l) => l.id === activeLang) ?? LANGUAGE_OPTIONS[0];
  const isQuotaEmpty =
    mounted && quota.planId === "free" && quota.remaining === 0;
  const hasPendingToday =
    timetableProgress.total > 0 &&
    timetableProgress.done < timetableProgress.total;

  return (
    <div ref={menuRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={cn(
          "relative inline-flex h-8 items-center gap-1.5 rounded-full border px-2.5 text-xs font-bold transition",
          open
            ? "border-ink bg-ink text-paper"
            : "border-paper-line bg-white text-ink hover:border-ink"
        )}
        aria-expanded={open}
        aria-label="Classroom settings & tools"
      >
        <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
        <span className="hidden sm:inline">{currentLang.short}</span>
        {(isQuotaEmpty || mistakeCount > 0 || hasPendingToday) && (
          <span
            className={cn(
              "absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-white",
              isQuotaEmpty ? "bg-rose-500" : "bg-amber-500"
            )}
          />
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-10 z-50 w-64 rounded-2xl border-2 border-ink bg-white p-3.5 text-ink shadow-[5px_5px_0px_#1A1A1A]">
          <div>
            <p className="mb-1.5 text-[10px] font-extrabold uppercase tracking-wider text-ink-muted">
              Teaching Language
            </p>
            <div className="grid grid-cols-3 gap-1 rounded-xl border border-paper-line bg-paper p-1">
              {LANGUAGE_OPTIONS.map((lang) => (
                <button
                  key={lang.id}
                  type="button"
                  disabled={loading}
                  onClick={() => {
                    onLanguageChange(lang.id);
                    setOpen(false);
                  }}
                  className={cn(
                    "rounded-lg py-1.5 text-[11px] font-bold transition disabled:opacity-50",
                    activeLang === lang.id
                      ? "bg-ink text-paper shadow-2xs"
                      : "text-ink-muted hover:text-ink"
                  )}
                >
                  {lang.label}
                </button>
              ))}
            </div>
          </div>

          {mounted && (
            <div className="mt-3 border-t border-paper-line pt-3">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onOpenPricing();
                }}
                className={cn(
                  "flex w-full items-center justify-between rounded-xl border px-3 py-2 text-xs font-extrabold transition",
                  quota.planId !== "free"
                    ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                    : quota.remaining === 0
                      ? "border-rose-300 bg-rose-50 text-rose-800"
                      : "border-ink/20 bg-highlight/60 text-ink hover:border-ink"
                )}
              >
                <span className="inline-flex items-center gap-1.5">
                  <Crown className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    {quota.planId !== "free"
                      ? PLANS[quota.planId].name
                      : `${quota.remaining ?? 0}/${quota.totalLimit ?? 3} Free Left`}
                  </span>
                </span>
                <span className="text-[10px] underline">
                  {quota.planId !== "free" ? "Manage" : "Upgrade"}
                </span>
              </button>
            </div>
          )}

          <div className="mt-2.5 space-y-2 border-t border-paper-line pt-2.5">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onOpenTimetable();
              }}
              className="flex w-full items-center justify-between gap-2 rounded-xl border border-paper-line bg-paper px-3 py-2 text-xs font-bold text-ink transition hover:border-ink hover:bg-highlight/50"
            >
              <span className="inline-flex items-center gap-2">
                <CalendarClock className="h-3.5 w-3.5 shrink-0 text-accent" />
                <span>Study Timetable</span>
              </span>
              {timetableProgress.total > 0 ? (
                <span
                  className={cn(
                    "rounded-full px-1.5 py-0.5 text-[10px] font-extrabold",
                    timetableProgress.done >= timetableProgress.total
                      ? "bg-emerald-600 text-white"
                      : "bg-ink text-paper"
                  )}
                >
                  {timetableProgress.done}/{timetableProgress.total}
                </span>
              ) : (
                <span className="rounded-full bg-highlight px-1.5 py-0.5 text-[10px] font-extrabold text-ink">
                  Set
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onOpenMistakes();
              }}
              className="flex w-full items-center justify-between gap-2 rounded-xl border border-paper-line bg-paper px-3 py-2 text-xs font-bold text-ink transition hover:border-ink hover:bg-rose-50/70"
            >
              <span className="inline-flex items-center gap-2">
                <BookX className="h-3.5 w-3.5 shrink-0 text-rose-600" />
                <span>Mistake Notebook</span>
              </span>
              {mistakeCount > 0 && (
                <span className="rounded-full bg-rose-600 px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                  {mistakeCount}
                </span>
              )}
            </button>

            {hasActivePlan && !loading && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onOpenFlashcards();
                  }}
                  className="flex w-full items-center gap-2 rounded-xl border border-paper-line bg-paper px-3 py-2 text-xs font-bold text-ink transition hover:border-ink hover:bg-highlight/50"
                >
                  <Layers className="h-3.5 w-3.5 shrink-0 text-accent" />
                  <span>Quick Flashcards</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onOpenPracticeTest();
                  }}
                  className="flex w-full items-center gap-2 rounded-xl border border-paper-line bg-paper px-3 py-2 text-xs font-bold text-ink transition hover:border-ink hover:bg-highlight/40"
                >
                  <Trophy className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                  <span>{practiceTestLabel}</span>
                </button>
              </>
            )}

            <div className="flex items-center justify-between">
              <InstallAppButton />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}