"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Layers,
  RotateCcw,
  Shuffle,
  Sparkles,
  X,
} from "lucide-react";
import { MathBlock, MathText } from "@/components/math/MathText";
import { cn } from "@/lib/utils";
import type { LanguageMode } from "@/types/curriculum";
import type { LessonPlan } from "@/types/lesson";

type CardCategory = "formula" | "term" | "trick";
type FilterMode = "all" | "formula" | "term";

interface FlashcardItem {
  id: string;
  category: CardCategory;
  badge: string;
  frontPrompt: string;
  frontHelper: string;
  backText: string;
  backLatex?: string | null;
  backNote?: string | null;
}

interface FlashcardsModalProps {
  open: boolean;
  onClose: () => void;
  plan: LessonPlan;
  language: LanguageMode;
}

const COPY: Record<LanguageMode, Record<string, string>> = {
  english: {
    title: "Quick Flashcards",
    all: "All",
    formulas: "Formulas",
    terms: "Terms",
    tapToFlip: "Tap card or press Space to flip",
    answerSide: "Answer",
    reviewAgain: "Review Again",
    gotIt: "Got It",
    shuffle: "Shuffle",
    reset: "Reset",
    mastered: "mastered",
    doneTitle: "Deck Complete!",
    doneAllMsg: "You reviewed and mastered every card in this lesson.",
    doneReviewMsg: "You still have cards to revise. Run a quick missed round?",
    practiceMissed: "Revise Missed Cards",
    startOver: "Start Over",
    emptyTitle: "No flashcards available yet",
    emptyMsg: "Open a concept or formula lesson to auto-generate cards.",
    close: "Close",
    recallFormula: "Complete the formula / identity",
    recallTerm: "Define this NCERT term",
    recallStep: "Recall the key formula or rule",
    recallTrick: "Memory trick for this chapter",
  },
  hinglish: {
    title: "Quick Flashcards",
    all: "All",
    formulas: "Formulas",
    terms: "Terms",
    tapToFlip: "Flip karne ke liye card tap karo (ya Space dabao)",
    answerSide: "Sahi Jawab",
    reviewAgain: "Dobara Dekho",
    gotIt: "Yaad Ho Gaya",
    shuffle: "Shuffle",
    reset: "Reset",
    mastered: "yaad hue",
    doneTitle: "Deck Complete!",
    doneAllMsg: "Is lesson ke saare flashcards tumne revise kar liye hain.",
    doneReviewMsg: "Kuch cards abhi baaki hain — sirf unka quick round karein?",
    practiceMissed: "Missed Cards Revise Karo",
    startOver: "Shuru Se Karo",
    emptyTitle: "Is lesson me flashcards nahi mile",
    emptyMsg: "Koi formula sheet ya concept lesson kholo to cards auto-ban jayenge.",
    close: "Band Karo",
    recallFormula: "Formula / identity poori karo",
    recallTerm: "Is NCERT term ki definition socho",
    recallStep: "Is step ka main formula ya rule yaad karo",
    recallTrick: "Is chapter ki memory trick",
  },
  hindi: {
    title: "क्विक फ्लैशकार्ड्स",
    all: "सभी",
    formulas: "सूत्र",
    terms: "मुख्य शब्द",
    tapToFlip: "पलटने के लिए कार्ड पर टैप करें (या Space दबाएं)",
    answerSide: "सही उत्तर",
    reviewAgain: "फिर से देखें",
    gotIt: "याद हो गया",
    shuffle: "शफल",
    reset: "रीसेट",
    mastered: "याद हुए",
    doneTitle: "डेक पूरा हुआ!",
    doneAllMsg: "आपने इस लेसन के सभी कार्ड्स रिवाइज़ कर लिए हैं।",
    doneReviewMsg: "कुछ कार्ड्स अभी दोबारा देखने हैं। उनका क्विक राउंड शुरू करें?",
    practiceMissed: "छूटे कार्ड्स दोहराएं",
    startOver: "शुरुआत से शुरू करें",
    emptyTitle: "कोई फ्लैशकार्ड उपलब्ध नहीं",
    emptyMsg: "कोई कॉन्सेप्ट या सूत्र लेसन खोलने पर कार्ड्स अपने आप बन जाएंगे।",
    close: "बंद करें",
    recallFormula: "सूत्र पूरा करें",
    recallTerm: "इस NCERT शब्द का अर्थ याद करें",
    recallStep: "इस स्टेप का मुख्य सूत्र या नियम बताएं",
    recallTrick: "याद रखने की ट्रिक",
  },
};

function normKey(raw: string): string {
  return raw.toLowerCase().replace(/[\s${}\\]/g, "");
}

function splitFormulaForRecall(
  raw: string,
  index: number,
  fallbackHelper: string
): { frontPrompt: string; frontHelper: string; backText: string } {
  const trimmed = raw.trim();

  // Case 1: Entire formula is wrapped in a single $...$ pair with a top-level "="
  if (
    trimmed.startsWith("$") &&
    trimmed.endsWith("$") &&
    trimmed.indexOf("$", 1) === trimmed.length - 1
  ) {
    const inner = trimmed.slice(1, -1).trim();
    let depth = 0;
    let eqIdx = -1;

    for (let i = 0; i < inner.length; i++) {
      const ch = inner[i];
      if (ch === "{") depth += 1;
      else if (ch === "}") depth = Math.max(0, depth - 1);
      else if (ch === "=" && depth === 0) {
        const prev = i > 0 ? inner[i - 1] : "";
        const next = i < inner.length - 1 ? inner[i + 1] : "";
        if (
          prev !== "<" &&
          prev !== ">" &&
          prev !== "!" &&
          prev !== "\\" &&
          next !== "="
        ) {
          eqIdx = i;
          break;
        }
      }
    }

    if (eqIdx > 0) {
      const lhs = inner.slice(0, eqIdx).trim();
      const rhs = inner.slice(eqIdx + 1).trim();
      if (lhs.length >= 1 && rhs.length >= 1) {
        return {
          frontPrompt: `$${lhs} = \\; ?$`,
          frontHelper: fallbackHelper,
          backText: trimmed,
        };
      }
    }
  }

  // Case 2: "Label: $formula$"
  const colonIdx = trimmed.indexOf(":");
  if (colonIdx > 1 && colonIdx < 48) {
    const before = trimmed.slice(0, colonIdx).trim();
    const after = trimmed.slice(colonIdx + 1).trim();
    if (!before.includes("$") && after.length > 0) {
      return {
        frontPrompt: before,
        frontHelper: fallbackHelper,
        backText: after,
      };
    }
  }

  // Fallback
  return {
    frontPrompt: `Formula #${index + 1}`,
    frontHelper: fallbackHelper,
    backText: trimmed,
  };
}

function buildFlashcards(
  plan: LessonPlan,
  copy: Record<string, string>
): FlashcardItem[] {
  const cards: FlashcardItem[] = [];
  const seen = new Set<string>();

  // 1. Key Formulas from Exam Notes
  (plan.examNotes.keyFormulas ?? []).forEach((rawFormula, idx) => {
    const clean = rawFormula.trim();
    if (!clean) return;
    const key = normKey(clean);
    if (seen.has(key)) return;
    seen.add(key);

    const parsed = splitFormulaForRecall(clean, idx, copy.recallFormula);
    cards.push({
      id: `f_${idx}`,
      category: "formula",
      badge: "Formula",
      frontPrompt: parsed.frontPrompt,
      frontHelper: parsed.frontHelper,
      backText: parsed.backText,
    });
  });

  // 2. Step Highlights / Grouped Formulas
  plan.steps.forEach((step) => {
    const backLatex = step.mathLatex?.trim() || null;
    const backText =
      step.highlightFormula?.trim() || step.takeaway?.trim() || "";
    if (!backLatex && !backText) return;

    const dedupeKey = normKey(backLatex || backText);
    if (seen.has(dedupeKey)) return;
    seen.add(dedupeKey);

    cards.push({
      id: `s_${step.stepNumber}`,
      category: "formula",
      badge: `Step ${step.stepNumber}`,
      frontPrompt: step.boardHeading,
      frontHelper: copy.recallStep,
      backText: backText,
      backLatex,
      backNote:
        backLatex && step.takeaway ? step.takeaway : null,
    });
  });

  // 3. Key Terms
  (plan.keyTerms ?? []).forEach((kt, idx) => {
    const term = kt.term.trim();
    const def = kt.definition.trim();
    if (!term || !def) return;
    const key = `t_${normKey(term)}`;
    if (seen.has(key)) return;
    seen.add(key);

    cards.push({
      id: `t_${idx}`,
      category: "term",
      badge: "Key Term",
      frontPrompt: term,
      frontHelper: copy.recallTerm,
      backText: def,
    });
  });

  // 4. Memory Trick (bonus card)
  if (plan.examNotes.memoryTrick?.trim()) {
    cards.push({
      id: "trick_0",
      category: "trick",
      badge: "Memory Trick",
      frontPrompt: plan.title,
      frontHelper: copy.recallTrick,
      backText: plan.examNotes.memoryTrick.trim(),
    });
  }

  return cards;
}

export function FlashcardsModal({
  open,
  onClose,
  plan,
  language,
}: FlashcardsModalProps) {
  const copy = COPY[language];
  const allCards = useMemo(() => buildFlashcards(plan, copy), [plan, copy]);

  const formulaCount = allCards.filter((c) => c.category === "formula").length;
  const termCount = allCards.filter((c) => c.category === "term").length;

  const [filter, setFilter] = useState<FilterMode>("all");
  const [customOrder, setCustomOrder] = useState<string[] | null>(null);
  const [missedOnlyIds, setMissedOnlyIds] = useState<string[] | null>(null);
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [masteredIds, setMasteredIds] = useState<Set<string>>(() => new Set());
  const [reviewIds, setReviewIds] = useState<Set<string>>(() => new Set());
  const [roundFinished, setRoundFinished] = useState(false);

  const deck = useMemo(() => {
    const filtered = allCards.filter((card) => {
      if (missedOnlyIds) return missedOnlyIds.includes(card.id);
      if (filter === "formula") return card.category === "formula";
      if (filter === "term") return card.category === "term";
      return true;
    });

    if (!customOrder) return filtered;
    const rank = new Map(customOrder.map((id, i) => [id, i]));
    return [...filtered].sort(
      (a, b) => (rank.get(a.id) ?? 999) - (rank.get(b.id) ?? 999)
    );
  }, [allCards, filter, customOrder, missedOnlyIds]);

  const safeIndex = deck.length > 0 ? Math.min(index, deck.length - 1) : 0;
  const currentCard = deck[safeIndex] ?? null;

  const handleFilterChange = (nextFilter: FilterMode) => {
    setFilter(nextFilter);
    setMissedOnlyIds(null);
    setCustomOrder(null);
    setIndex(0);
    setFlipped(false);
    setRoundFinished(false);
  };

  const handleShuffle = () => {
    const ids = deck.map((c) => c.id);
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
    setCustomOrder(ids);
    setIndex(0);
    setFlipped(false);
    setRoundFinished(false);
  };

  const handleReset = () => {
    setMissedOnlyIds(null);
    setCustomOrder(null);
    setMasteredIds(new Set());
    setReviewIds(new Set());
    setIndex(0);
    setFlipped(false);
    setRoundFinished(false);
  };

  const goPrev = useCallback(() => {
    if (deck.length === 0) return;
    setRoundFinished(false);
    setFlipped(false);
    setIndex((prev) => Math.max(0, prev - 1));
  }, [deck.length]);

  const goNext = useCallback(() => {
    if (deck.length === 0) return;
    setFlipped(false);
    if (safeIndex < deck.length - 1) {
      setIndex(safeIndex + 1);
    } else {
      setRoundFinished(true);
    }
  }, [deck.length, safeIndex]);

  const markCard = (status: "got" | "review") => {
    if (!currentCard) return;
    if (status === "got") {
      setMasteredIds((prev) => {
        const next = new Set(prev);
        next.add(currentCard.id);
        return next;
      });
      setReviewIds((prev) => {
        const next = new Set(prev);
        next.delete(currentCard.id);
        return next;
      });
    } else {
      setReviewIds((prev) => {
        const next = new Set(prev);
        next.add(currentCard.id);
        return next;
      });
      setMasteredIds((prev) => {
        const next = new Set(prev);
        next.delete(currentCard.id);
        return next;
      });
    }
    goNext();
  };

  const startMissedRound = () => {
    const ids = allCards
      .filter((c) => reviewIds.has(c.id))
      .map((c) => c.id);
    if (ids.length === 0) {
      handleReset();
      return;
    }
    setMissedOnlyIds(ids);
    setIndex(0);
    setFlipped(false);
    setRoundFinished(false);
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (e.key === "Escape") {
        onClose();
        return;
      }
      if (roundFinished || deck.length === 0) return;
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        goPrev();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        goNext();
      } else if (e.key === " " && tag !== "BUTTON" && tag !== "INPUT") {
        e.preventDefault();
        setFlipped((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose, roundFinished, deck.length, goPrev, goNext]);

  if (!open) return null;

  const masteredInDeck = deck.filter((c) => masteredIds.has(c.id)).length;
  const progressPct =
    deck.length > 0 ? Math.round(((safeIndex + 1) / deck.length) * 100) : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/60 p-3 backdrop-blur-xs sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={copy.title}
      onClick={onClose}
    >
      <div
        className="flex max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border-2 border-ink bg-paper text-ink shadow-[6px_6px_0px_#1A1A1A]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-paper-line bg-white px-5 py-4">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-ink/20 bg-highlight px-2.5 py-0.5 text-[10.5px] font-extrabold text-ink">
              <Layers className="h-3 w-3" />
              <span>{copy.title}</span>
            </div>
            <h2 className="mt-1 truncate text-base font-black tracking-tight text-ink sm:text-lg">
              {plan.title}
            </h2>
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

        {/* Filter & Utility Row */}
        {allCards.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-paper-line/80 bg-[#FAF9F6] px-5 py-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: "all", label: `${copy.all} (${allCards.length})` },
                  ...(formulaCount > 0
                    ? [
                        {
                          id: "formula" as FilterMode,
                          label: `${copy.formulas} (${formulaCount})`,
                        },
                      ]
                    : []),
                  ...(termCount > 0
                    ? [
                        {
                          id: "term" as FilterMode,
                          label: `${copy.terms} (${termCount})`,
                        },
                      ]
                    : []),
                ] as { id: FilterMode; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleFilterChange(tab.id)}
                  className={cn(
                    "rounded-full px-2.5 py-1 text-[11px] font-bold transition",
                    !missedOnlyIds && filter === tab.id
                      ? "bg-ink text-paper"
                      : "border border-paper-line bg-white text-ink-muted hover:border-ink hover:text-ink"
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleShuffle}
                className="inline-flex items-center gap-1 rounded-full border border-paper-line bg-white px-2.5 py-1 text-[11px] font-bold text-ink hover:border-ink"
                title={copy.shuffle}
              >
                <Shuffle className="h-3 w-3" />
                <span className="hidden sm:inline">{copy.shuffle}</span>
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1 rounded-full border border-paper-line bg-white px-2.5 py-1 text-[11px] font-bold text-ink-muted hover:border-ink hover:text-ink"
                title={copy.reset}
              >
                <RotateCcw className="h-3 w-3" />
                <span className="hidden sm:inline">{copy.reset}</span>
              </button>
            </div>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5">
          {allCards.length === 0 ? (
            <div className="rounded-2xl border border-paper-line bg-white px-6 py-10 text-center">
              <Sparkles className="mx-auto h-7 w-7 text-accent" />
              <p className="mt-2 text-sm font-black text-ink">
                {copy.emptyTitle}
              </p>
              <p className="mt-1 text-xs text-ink-muted">{copy.emptyMsg}</p>
            </div>
          ) : roundFinished ? (
            <div className="rounded-3xl border-2 border-ink bg-white px-6 py-10 text-center shadow-[4px_4px_0px_#1A1A1A]">
              <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
              <h3 className="mt-3 text-xl font-black text-ink">
                {copy.doneTitle}
              </h3>
              <p className="mt-1.5 text-sm font-bold text-emerald-800">
                {masteredInDeck} / {deck.length} {copy.mastered}
              </p>
              <p className="mt-1 text-xs text-ink-muted">
                {reviewIds.size > 0 ? copy.doneReviewMsg : copy.doneAllMsg}
              </p>

              <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                {reviewIds.size > 0 && (
                  <button
                    type="button"
                    onClick={startMissedRound}
                    className="inline-flex h-10 items-center gap-1.5 rounded-2xl border-2 border-ink bg-highlight px-4 text-xs font-extrabold text-ink hover:brightness-95"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>
                      {copy.practiceMissed} ({reviewIds.size})
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex h-10 items-center gap-1.5 rounded-2xl bg-ink px-5 text-xs font-extrabold text-paper hover:bg-ink/90"
                >
                  {copy.startOver}
                </button>
              </div>
            </div>
          ) : currentCard ? (
            <div className="space-y-4">
              {/* Progress Bar */}
              <div className="flex items-center justify-between text-[11px] font-bold text-ink-muted">
                <span>
                  Card {safeIndex + 1} / {deck.length}
                </span>
                <span className="text-emerald-700">
                  {masteredInDeck} {copy.mastered}
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-paper-line">
                <div
                  className="h-full rounded-full bg-ink transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>

              {/* 3D Flip Card */}
              <div
                className="cursor-pointer select-none"
                style={{ perspective: "1200px" }}
                onClick={() => setFlipped((prev) => !prev)}
                role="button"
                tabIndex={0}
                aria-label="Flip flashcard"
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setFlipped((prev) => !prev);
                  }
                }}
              >
                <div
                  className="relative h-64 w-full transition-transform duration-500 sm:h-72"
                  style={{
                    transformStyle: "preserve-3d",
                    transform: flipped ? "rotateY(180deg)" : "rotateY(0deg)",
                  }}
                >
                  {/* Front Face */}
                  <div
                    className={cn(
                      "absolute inset-0 flex flex-col overflow-y-auto rounded-3xl border-2 border-ink bg-white p-5 shadow-[4px_4px_0px_#1A1A1A]",
                      flipped && "pointer-events-none"
                    )}
                    style={{
                      backfaceVisibility: "hidden",
                      WebkitBackfaceVisibility: "hidden",
                    }}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={cn(
                          "rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider",
                          currentCard.category === "formula"
                            ? "bg-highlight text-ink"
                            : currentCard.category === "trick"
                              ? "bg-amber-100 text-amber-900"
                              : "bg-accent/15 text-accent"
                        )}
                      >
                        {currentCard.badge}
                      </span>
                      {masteredIds.has(currentCard.id) && (
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      )}
                    </div>

                    <div className="my-auto py-3 text-center">
                      <div className="overflow-x-auto text-lg font-black leading-relaxed text-ink sm:text-xl">
                        <MathText
                          text={currentCard.frontPrompt}
                          preferDisplayStyle
                        />
                      </div>
                      <p className="mt-2 text-xs font-medium text-ink-muted">
                        {currentCard.frontHelper}
                      </p>
                    </div>

                    <p className="text-center text-[10.5px] font-bold text-ink-muted/80">
                      {copy.tapToFlip}
                    </p>
                  </div>

                  {/* Back Face */}
                  <div
                    className={cn(
                      "absolute inset-0 flex flex-col overflow-y-auto rounded-3xl border-2 border-ink bg-[#FAF9F6] p-5 shadow-[4px_4px_0px_#1A1A1A]",
                      !flipped && "pointer-events-none"
                    )}
                    style={{
                      backfaceVisibility: "hidden",
                      WebkitBackfaceVisibility: "hidden",
                      transform: "rotateY(180deg)",
                    }}
                  >
                    <div className="flex items-center justify-between">
                      <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-emerald-900">
                        {copy.answerSide}
                      </span>
                      <span className="text-[10px] font-bold text-ink-muted">
                        {currentCard.badge}
                      </span>
                    </div>

                    <div className="my-auto space-y-3 py-3 text-center">
                      {currentCard.backLatex && (
                        <div className="overflow-x-auto rounded-2xl border border-paper-line bg-white px-3 py-2.5">
                          <MathBlock latex={currentCard.backLatex} />
                        </div>
                      )}

                      {currentCard.backText && (
                        <div className="overflow-x-auto text-sm font-bold leading-relaxed text-ink sm:text-base">
                          <MathText
                            text={currentCard.backText}
                            preferDisplayStyle
                          />
                        </div>
                      )}

                      {currentCard.backNote && (
                        <p className="rounded-xl bg-highlight/50 px-3 py-2 text-xs font-semibold text-ink">
                          <MathText text={currentCard.backNote} />
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Action Controls */}
              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  disabled={safeIndex === 0}
                  onClick={goPrev}
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-paper-line bg-white text-ink transition hover:border-ink disabled:opacity-35"
                  aria-label="Previous card"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>

                <div className="flex flex-1 items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => markCard("review")}
                    className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-2xl border border-amber-300 bg-amber-50 px-3 text-xs font-extrabold text-amber-950 transition hover:border-amber-500"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>{copy.reviewAgain}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => markCard("got")}
                    className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-2xl border border-emerald-600 bg-emerald-600 px-3 text-xs font-extrabold text-white transition hover:bg-emerald-700"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>{copy.gotIt}</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={goNext}
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-paper-line bg-white text-ink transition hover:border-ink"
                  aria-label="Next card"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}