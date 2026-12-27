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
          "relative inline-flex h-8 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition",
          open
            ? "border-white/25 bg-white/[0.12] text-white"
            : "border-white/[0.1] bg-white/[0.04] text-[#D4D4D8] hover:border-white/20 hover:bg-white/[0.08] hover:text-white"
        )}
        aria-expanded={open}
        aria-label="Classroom settings & tools"
      >
        <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-[#A1A1AA]" />
        <span className="hidden sm:inline">{currentLang.short}</span>
        {(isQuotaEmpty || mistakeCount > 0 || hasPendingToday) && (
          <span
            className={cn(
              "absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#111113]",
              isQuotaEmpty ? "bg-rose-400" : "bg-[#818CF8]"
            )}
          />
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-10 z-50 w-64 rounded-2xl border border-white/[0.1] bg-[#18181B]/95 p-3.5 text-[#F4F4F0] shadow-[0_20px_50px_rgba(0,0,0,0.72)] backdrop-blur-xl">
          {/* Teaching Language */}
          <div>
            <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8A8A93]">
              Teaching Language
            </p>
            <div className="grid grid-cols-3 gap-1 rounded-xl border border-white/[0.07] bg-[#111113] p-1">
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
                    "rounded-lg py-1.5 text-[11px] font-semibold transition disabled:opacity-45",
                    activeLang === lang.id
                      ? "bg-[#F4F4F0] text-[#111113]"
                      : "text-[#9A9AA3] hover:text-white"
                  )}
                >
                  {lang.label}
                </button>
              ))}
            </div>
          </div>

          {/* Plan / Quota Status */}
          {mounted && (
            <div className="mt-3 border-t border-white/[0.07] pt-3">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onOpenPricing();
                }}
                className={cn(
                  "flex w-full items-center justify-between rounded-xl border px-3 py-2 text-xs font-semibold transition",
                  quota.planId !== "free"
                    ? "border-[#6EE7B7]/25 bg-[#6EE7B7]/[0.08] text-[#6EE7B7] hover:bg-[#6EE7B7]/[0.14]"
                    : quota.remaining === 0
                      ? "border-rose-400/30 bg-rose-500/10 text-rose-300 hover:bg-rose-500/15"
                      : "border-[#818CF8]/25 bg-[#818CF8]/[0.08] text-[#C7D2FE] hover:bg-[#818CF8]/[0.15]"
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
                <span className="text-[10.5px] opacity-85 underline underline-offset-2">
                  {quota.planId !== "free" ? "Manage" : "Upgrade"}
                </span>
              </button>
            </div>
          )}

          {/* Classroom Tools */}
          <div className="mt-2.5 space-y-1.5 border-t border-white/[0.07] pt-2.5">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onOpenTimetable();
              }}
              className="flex w-full items-center justify-between gap-2 rounded-xl border border-transparent bg-white/[0.03] px-3 py-2 text-xs font-medium text-[#E4E4E7] transition hover:border-white/[0.08] hover:bg-white/[0.07] hover:text-white"
            >
              <span className="inline-flex items-center gap-2">
                <CalendarClock className="h-3.5 w-3.5 shrink-0 text-[#818CF8]" />
                <span>Study Timetable</span>
              </span>
              {timetableProgress.total > 0 ? (
                <span
                  className={cn(
                    "rounded-full px-1.5 py-0.5 font-mono text-[10px] font-semibold",
                    timetableProgress.done >= timetableProgress.total
                      ? "bg-[#6EE7B7]/20 text-[#6EE7B7]"
                      : "bg-white/[0.1] text-[#F4F4F0]"
                  )}
                >
                  {timetableProgress.done}/{timetableProgress.total}
                </span>
              ) : (
                <span className="rounded-full bg-[#818CF8]/15 px-2 py-0.5 text-[10px] font-semibold text-[#C7D2FE]">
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
              className="flex w-full items-center justify-between gap-2 rounded-xl border border-transparent bg-white/[0.03] px-3 py-2 text-xs font-medium text-[#E4E4E7] transition hover:border-white/[0.08] hover:bg-white/[0.07] hover:text-white"
            >
              <span className="inline-flex items-center gap-2">
                <BookX className="h-3.5 w-3.5 shrink-0 text-rose-400" />
                <span>Mistake Notebook</span>
              </span>
              {mistakeCount > 0 && (
                <span className="rounded-full bg-rose-500/20 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-rose-300">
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
                  className="flex w-full items-center gap-2 rounded-xl border border-transparent bg-white/[0.03] px-3 py-2 text-xs font-medium text-[#E4E4E7] transition hover:border-white/[0.08] hover:bg-white/[0.07] hover:text-white"
                >
                  <Layers className="h-3.5 w-3.5 shrink-0 text-[#6EE7B7]" />
                  <span>Quick Flashcards</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onOpenPracticeTest();
                  }}
                  className="flex w-full items-center gap-2 rounded-xl border border-transparent bg-white/[0.03] px-3 py-2 text-xs font-medium text-[#E4E4E7] transition hover:border-white/[0.08] hover:bg-white/[0.07] hover:text-white"
                >
                  <Trophy className="h-3.5 w-3.5 shrink-0 text-[#818CF8]" />
                  <span>{practiceTestLabel}</span>
                </button>
              </>
            )}

            <div className="pt-1 [&_button]:!border-white/10 [&_button]:!bg-white/[0.04] [&_button]:!text-[#D4D4D8] [&_button:hover]:!bg-white/[0.1] [&_button:hover]:!text-white">
              <InstallAppButton />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}