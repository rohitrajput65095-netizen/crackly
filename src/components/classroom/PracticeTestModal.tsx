"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Loader2,
  RefreshCw,
  Sparkles,
  Trophy,
  X,
  XCircle,
} from "lucide-react";
import { MathText } from "@/components/math/MathText";
import { cn } from "@/lib/utils";
import type { LanguageMode } from "@/types/curriculum";

interface PracticeQuestion {
  id: number;
  difficulty: "easy" | "medium" | "hard";
  conceptTag: string;
  question: string;
  options: string[];
  answerIndex: number;
  explanation: string;
}

interface PracticeTestData {
  title: string;
  timeLimitSec: number;
  questions: PracticeQuestion[];
}

interface PracticeTestApiResponse {
  ok: boolean;
  test?: PracticeTestData;
  message?: string;
}

type TestPhase = "loading" | "active" | "result" | "error";

const TEST_COPY: Record<
  LanguageMode,
  {
    headerTitle: string;
    loading: string;
    retry: string;
    submitBtn: string;
    prevBtn: string;
    nextBtn: string;
    timeUp: string;
    scoreLabel: string;
    accuracyLabel: string;
    timeTakenLabel: string;
    weakTitle: string;
    allStrong: string;
    reteachBtn: string;
    reviewTitle: string;
    skipped: string;
    yourAns: string;
    correctAns: string;
    newTestBtn: string;
    doneBtn: string;
    loadFail: string;
  }
> = {
  hinglish: {
    headerTitle: "Timed Practice Test",
    loading: "5 graded questions taiyaar ho rahe hain...",
    retry: "Dubara Try Karo",
    submitBtn: "Submit Test",
    prevBtn: "Peechhe",
    nextBtn: "Agla",
    timeUp: "Time Over — Auto-Graded",
    scoreLabel: "Score",
    accuracyLabel: "Accuracy",
    timeTakenLabel: "Time",
    weakTitle: "Weak Concepts",
    allStrong: "Sab concepts solid hain!",
    reteachBtn: "Fir Padhao",
    reviewTitle: "Answer Review",
    skipped: "Skipped",
    yourAns: "Tumhara jawab",
    correctAns: "Sahi jawab",
    newTestBtn: "Naya Test",
    doneBtn: "Done",
    loadFail: "Practice test load nahi ho paaya.",
  },
  english: {
    headerTitle: "Timed Practice Test",
    loading: "Generating 5 graded questions...",
    retry: "Try Again",
    submitBtn: "Submit Test",
    prevBtn: "Back",
    nextBtn: "Next",
    timeUp: "Time Up — Auto-Graded",
    scoreLabel: "Score",
    accuracyLabel: "Accuracy",
    timeTakenLabel: "Time",
    weakTitle: "Weak Concepts",
    allStrong: "All concepts strong!",
    reteachBtn: "Re-teach",
    reviewTitle: "Answer Review",
    skipped: "Skipped",
    yourAns: "Your answer",
    correctAns: "Correct answer",
    newTestBtn: "New Test",
    doneBtn: "Done",
    loadFail: "Could not load practice test.",
  },
  hindi: {
    headerTitle: "टाइम्ड प्रैक्टिस टेस्ट",
    loading: "5 प्रश्न तैयार हो रहे हैं...",
    retry: "फिर कोशिश करें",
    submitBtn: "टेस्ट सबमिट करें",
    prevBtn: "पीछे",
    nextBtn: "अगला",
    timeUp: "समय समाप्त — ऑटो-ग्रेडेड",
    scoreLabel: "स्कोर",
    accuracyLabel: "सटीकता",
    timeTakenLabel: "समय",
    weakTitle: "कमज़ोर टॉपिक्स",
    allStrong: "सभी कॉन्सेप्ट्स मज़बूत हैं!",
    reteachBtn: "फिर पढ़ाओ",
    reviewTitle: "उत्तर समीक्षा",
    skipped: "छोड़ा गया",
    yourAns: "आपका उत्तर",
    correctAns: "सही उत्तर",
    newTestBtn: "नया टेस्ट",
    doneBtn: "बंद करें",
    loadFail: "प्रैक्टिस टेस्ट लोड नहीं हो पाया।",
  },
};

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function getGradeBadge(pct: number): { label: string; style: string } {
  if (pct >= 90)
    return {
      label: "A+ Topper",
      style: "border-emerald-300 bg-emerald-50 text-emerald-900",
    };
  if (pct >= 75)
    return {
      label: "A Strong",
      style: "border-sky-300 bg-sky-50 text-sky-900",
    };
  if (pct >= 50)
    return {
      label: "B Improving",
      style: "border-amber-300 bg-amber-50 text-amber-900",
    };
  return {
    label: "Needs Revision",
    style: "border-rose-300 bg-rose-50 text-rose-900",
  };
}

function getDifficultyStyle(diff: PracticeQuestion["difficulty"]): string {
  if (diff === "easy") return "bg-emerald-50 text-emerald-800 border-emerald-200";
  if (diff === "hard") return "bg-rose-50 text-rose-800 border-rose-200";
  return "bg-amber-50 text-amber-800 border-amber-200";
}

export function PracticeTestModal({
  open,
  onClose,
  topic,
  subject,
  classLevel,
  language,
  examMode,
  summary,
  keyConcepts,
  onReteachConcept,
}: {
  open: boolean;
  onClose: () => void;
  topic: string;
  subject: string;
  classLevel: number;
  language: LanguageMode;
  examMode: "board" | "competitive";
  summary?: string;
  keyConcepts?: string[];
  onReteachConcept: (conceptPrompt: string) => void;
}) {
  const copy = TEST_COPY[language];
  const abortRef = useRef<AbortController | null>(null);
  const loadedKeyRef = useRef<string | null>(null);

  const [phase, setPhase] = useState<TestPhase>("loading");
  const [testData, setTestData] = useState<PracticeTestData | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [timeLeftSec, setTimeLeftSec] = useState(180);
  const [timedOut, setTimedOut] = useState(false);

  const lessonKey = `${topic}|${classLevel}|${subject}|${language}|${examMode}`;

  const fetchTest = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setPhase("loading");
    setErrorMsg(null);
    setCurrentIdx(0);
    setAnswers({});
    setTimedOut(false);

    try {
      const res = await fetch("/api/practice-test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          topic,
          subject,
          classLevel,
          language,
          examMode,
          summary,
          keyConcepts,
        }),
      });
      const data = (await res.json()) as PracticeTestApiResponse;
      if (controller.signal.aborted) return;

      if (!res.ok || !data.ok || !data.test) {
        setErrorMsg(data.message || copy.loadFail);
        setPhase("error");
        return;
      }

      loadedKeyRef.current = lessonKey;
      setTestData(data.test);
      setTimeLeftSec(data.test.timeLimitSec);
      setPhase("active");
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setErrorMsg(copy.loadFail);
      setPhase("error");
    }
  }, [
    classLevel,
    copy.loadFail,
    examMode,
    keyConcepts,
    language,
    lessonKey,
    subject,
    summary,
    topic,
  ]);

  // Fetch when modal opens for a new lesson
  useEffect(() => {
    if (!open) {
      abortRef.current?.abort();
      return;
    }
    if (loadedKeyRef.current !== lessonKey || !testData) {
      void fetchTest();
    }
  }, [open, lessonKey, testData, fetchTest]);

  // Escape key close
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  // Countdown timer while active
  useEffect(() => {
    if (!open || phase !== "active") return;
    const id = window.setInterval(() => {
      setTimeLeftSec((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          setTimedOut(true);
          setPhase("result");
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [open, phase]);

  const grading = useMemo(() => {
    if (!testData) return null;
    const total = testData.questions.length;
    let correct = 0;
    const weakSet = new Set<string>();

    for (const q of testData.questions) {
      const chosen = answers[q.id];
      if (chosen === q.answerIndex) {
        correct += 1;
      } else {
        weakSet.add(q.conceptTag);
      }
    }

    const pct = total > 0 ? Math.round((correct / total) * 100) : 0;
    const timeTaken = Math.max(1, testData.timeLimitSec - timeLeftSec);
    return {
      total,
      correct,
      pct,
      timeTaken,
      weakConcepts: Array.from(weakSet),
      grade: getGradeBadge(pct),
    };
  }, [answers, testData, timeLeftSec]);

  const activeQuestion = testData?.questions[currentIdx] ?? null;
  const answeredCount = Object.keys(answers).length;
  const isLowTime = phase === "active" && timeLeftSec <= 30;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/45 p-3 backdrop-blur-[2px] sm:p-5"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            className="flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border-2 border-ink bg-paper shadow-[6px_6px_0px_#1A1A1A]"
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.2 }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-3 border-b border-paper-line bg-white px-5 py-3.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-ink/20 bg-highlight text-ink">
                  <Trophy className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-black text-ink sm:text-base">
                    {testData?.title || copy.headerTitle}
                  </h2>
                  <p className="truncate text-[11px] font-semibold text-ink-muted">
                    Class {classLevel} • {subject}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                {phase === "active" && (
                  <span
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-xs font-extrabold",
                      isLowTime
                        ? "animate-pulse border-rose-500 bg-rose-50 text-rose-700"
                        : "border-ink/20 bg-paper text-ink"
                    )}
                  >
                    <Clock className="h-3.5 w-3.5" />
                    {formatClock(timeLeftSec)}
                  </span>
                )}

                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-paper-line bg-paper text-ink hover:border-ink"
                  aria-label="Close test"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-5 sm:p-6">
              {phase === "loading" ? (
                <div className="flex flex-col items-center justify-center py-16 text-center">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-ink/15 bg-highlight/60">
                    <Loader2 className="h-5 w-5 animate-spin text-ink" />
                  </div>
                  <p className="mt-4 text-sm font-extrabold text-ink">
                    {copy.loading}
                  </p>
                </div>
              ) : phase === "error" ? (
                <div className="flex flex-col items-center justify-center py-14 text-center">
                  <AlertCircle className="h-8 w-8 text-rose-600" />
                  <p className="mt-3 text-sm font-bold text-ink">
                    {errorMsg || copy.loadFail}
                  </p>
                  <button
                    type="button"
                    onClick={() => void fetchTest()}
                    className="mt-4 inline-flex h-10 items-center gap-1.5 rounded-2xl bg-ink px-5 text-xs font-extrabold text-paper hover:bg-ink/90"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    {copy.retry}
                  </button>
                </div>
              ) : phase === "active" && testData && activeQuestion ? (
                <div className="space-y-5">
                  {/* Question Navigator */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      {testData.questions.map((q, idx) => {
                        const isCurrent = idx === currentIdx;
                        const isAnswered = answers[q.id] !== undefined;
                        return (
                          <button
                            key={q.id}
                            type="button"
                            onClick={() => setCurrentIdx(idx)}
                            className={cn(
                              "inline-flex h-8 w-8 items-center justify-center rounded-xl border text-xs font-extrabold transition",
                              isCurrent
                                ? "border-ink bg-ink text-paper"
                                : isAnswered
                                  ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                                  : "border-paper-line bg-white text-ink-muted hover:border-ink hover:text-ink"
                            )}
                          >
                            {q.id}
                          </button>
                        );
                      })}
                    </div>

                    <span className="text-xs font-bold text-ink-muted">
                      {answeredCount} / {testData.questions.length}
                    </span>
                  </div>

                  {/* Question Card */}
                  <motion.div
                    key={activeQuestion.id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.16 }}
                    className="rounded-3xl border border-paper-line bg-white p-5 shadow-2xs sm:p-6"
                  >
                    <div className="mb-3 flex flex-wrap items-center gap-2">
                      <span className="text-xs font-black text-accent">
                        Q{activeQuestion.id}
                      </span>
                      <span
                        className={cn(
                          "rounded-full border px-2.5 py-0.5 text-[10.5px] font-extrabold capitalize",
                          getDifficultyStyle(activeQuestion.difficulty)
                        )}
                      >
                        {activeQuestion.difficulty}
                      </span>
                      <span className="rounded-full bg-paper px-2.5 py-0.5 text-[10.5px] font-bold text-ink-muted">
                        {activeQuestion.conceptTag}
                      </span>
                    </div>

                    <div className="text-base font-extrabold leading-relaxed text-ink sm:text-lg">
                      <MathText text={activeQuestion.question} />
                    </div>

                    <div className="mt-5 grid gap-2.5">
                      {activeQuestion.options.map((opt, oi) => {
                        const selected = answers[activeQuestion.id] === oi;
                        const letter = String.fromCharCode(65 + oi);
                        return (
                          <button
                            key={oi}
                            type="button"
                            onClick={() =>
                              setAnswers((prev) => ({
                                ...prev,
                                [activeQuestion.id]: oi,
                              }))
                            }
                            className={cn(
                              "flex items-center gap-3 rounded-2xl border-2 px-4 py-3 text-left text-sm font-semibold transition",
                              selected
                                ? "border-ink bg-highlight/45 text-ink shadow-[2px_2px_0px_#1A1A1A]"
                                : "border-paper-line bg-paper text-ink hover:border-ink/50"
                            )}
                          >
                            <span
                              className={cn(
                                "inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-xs font-black",
                                selected
                                  ? "bg-ink text-paper"
                                  : "border border-paper-line bg-white text-ink-muted"
                              )}
                            >
                              {letter}
                            </span>
                            <span className="min-w-0 flex-1">
                              <MathText text={opt} />
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </motion.div>
                </div>
              ) : phase === "result" && testData && grading ? (
                <div className="space-y-5">
                  {timedOut && (
                    <div className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-extrabold text-amber-950">
                      {copy.timeUp}
                    </div>
                  )}

                  {/* Auto-Graded Score Card */}
                  <div className="rounded-3xl border-2 border-ink bg-white p-5 shadow-[4px_4px_0px_#E5E2D9]">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-ink/20 bg-highlight text-ink">
                          <Trophy className="h-6 w-6" />
                        </span>
                        <div>
                          <p className="text-2xl font-black text-ink">
                            {grading.correct} / {grading.total}
                          </p>
                          <p className="text-xs font-bold text-ink-muted">
                            {copy.scoreLabel}
                          </p>
                        </div>
                      </div>

                      <span
                        className={cn(
                          "rounded-full border px-3.5 py-1 text-xs font-black",
                          grading.grade.style
                        )}
                      >
                        {grading.grade.label}
                      </span>
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-3 border-t border-paper-line pt-4">
                      <div className="rounded-2xl bg-paper px-3.5 py-2.5">
                        <p className="text-[11px] font-bold text-ink-muted">
                          {copy.accuracyLabel}
                        </p>
                        <p className="mt-0.5 text-lg font-black text-ink">
                          {grading.pct}%
                        </p>
                      </div>
                      <div className="rounded-2xl bg-paper px-3.5 py-2.5">
                        <p className="text-[11px] font-bold text-ink-muted">
                          {copy.timeTakenLabel}
                        </p>
                        <p className="mt-0.5 font-mono text-lg font-black text-ink">
                          {formatClock(grading.timeTaken)}
                        </p>
                      </div>
                    </div>

                    {/* Weak Concepts Diagnostic */}
                    <div className="mt-4 border-t border-paper-line pt-4">
                      <p className="mb-2 text-[11px] font-extrabold uppercase tracking-wider text-ink-muted">
                        {copy.weakTitle}
                      </p>
                      {grading.weakConcepts.length === 0 ? (
                        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-extrabold text-emerald-900">
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                          <span>{copy.allStrong}</span>
                        </div>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          {grading.weakConcepts.map((tag) => (
                            <button
                              key={tag}
                              type="button"
                              onClick={() => {
                                onClose();
                                onReteachConcept(
                                  `${topic} — focus deeply on "${tag}" with simple examples and common exam traps`
                                );
                              }}
                              className="inline-flex items-center gap-1.5 rounded-full border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-950 transition hover:border-ink hover:bg-highlight hover:text-ink"
                            >
                              <span>{tag}</span>
                              <span className="inline-flex items-center gap-0.5 rounded-full bg-white px-2 py-0.5 text-[10px] font-extrabold text-accent">
                                <Sparkles className="h-2.5 w-2.5" />
                                {copy.reteachBtn}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Full Question-by-Question Review */}
                  <div className="space-y-3">
                    <p className="px-1 text-xs font-extrabold uppercase tracking-wider text-ink-muted">
                      {copy.reviewTitle}
                    </p>
                    {testData.questions.map((q) => {
                      const chosen = answers[q.id];
                      const isCorrect = chosen === q.answerIndex;
                      const isSkipped = chosen === undefined;

                      return (
                        <div
                          key={q.id}
                          className="rounded-2xl border border-paper-line bg-white p-4"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-sm font-extrabold text-ink">
                              Q{q.id}. <MathText text={q.question} />
                            </p>
                            {isCorrect ? (
                              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                            ) : (
                              <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
                            )}
                          </div>

                          <div className="mt-2.5 space-y-1 text-xs">
                            <p
                              className={cn(
                                "font-bold",
                                isCorrect
                                  ? "text-emerald-800"
                                  : "text-rose-700"
                              )}
                            >
                              {copy.yourAns}:{" "}
                              {isSkipped ? (
                                copy.skipped
                              ) : (
                                <MathText text={q.options[chosen]} />
                              )}
                            </p>
                            {!isCorrect && (
                              <p className="font-bold text-emerald-800">
                                {copy.correctAns}:{" "}
                                <MathText text={q.options[q.answerIndex]} />
                              </p>
                            )}
                          </div>

                          <p className="mt-2.5 rounded-xl bg-paper px-3 py-2 text-xs leading-relaxed text-ink/90">
                            <MathText text={q.explanation} />
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : null}
            </div>

            {/* Footer */}
            {phase === "active" && testData && (
              <div className="flex items-center justify-between gap-2 border-t border-paper-line bg-white px-5 py-3">
                <button
                  type="button"
                  disabled={currentIdx === 0}
                  onClick={() => setCurrentIdx((p) => Math.max(0, p - 1))}
                  className="inline-flex h-10 items-center gap-1 rounded-xl border border-paper-line bg-paper px-4 text-xs font-bold text-ink hover:border-ink disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" />
                  {copy.prevBtn}
                </button>

                <div className="flex items-center gap-2">
                  {currentIdx < testData.questions.length - 1 ? (
                    <button
                      type="button"
                      onClick={() =>
                        setCurrentIdx((p) =>
                          Math.min(testData.questions.length - 1, p + 1)
                        )
                      }
                      className="inline-flex h-10 items-center gap-1 rounded-xl bg-ink px-5 text-xs font-extrabold text-paper hover:bg-ink/90"
                    >
                      {copy.nextBtn}
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setPhase("result")}
                      className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-emerald-600 px-5 text-xs font-extrabold text-white hover:bg-emerald-700"
                    >
                      <span>{copy.submitBtn}</span>
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            )}

            {phase === "result" && (
              <div className="flex items-center justify-between gap-2 border-t border-paper-line bg-white px-5 py-3">
                <button
                  type="button"
                  onClick={() => void fetchTest()}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-paper-line bg-paper px-4 text-xs font-bold text-ink hover:border-ink"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  {copy.newTestBtn}
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex h-10 items-center rounded-xl bg-ink px-5 text-xs font-extrabold text-paper hover:bg-ink/90"
                >
                  {copy.doneBtn}
                </button>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}