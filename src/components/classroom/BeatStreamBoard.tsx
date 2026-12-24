"use client";

import { useEffect, useMemo, useRef } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  BookOpen,
  Calculator,
  Check,
  CheckCircle2,
  Clock,
  Download,
  HelpCircle,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trophy,
  Volume2,
  XCircle,
} from "lucide-react";
import { DiagramStage } from "@/components/classroom/DiagramStage";
import { MathBlock, MathText } from "@/components/math/MathText";
import { VisualStage } from "@/components/visuals/VisualStage";
import { cn } from "@/lib/utils";
import type { LanguageMode } from "@/types/curriculum";
import type {
  LessonBeat,
  LessonPlan,
  LessonRoadmap,
  LessonStep,
} from "@/types/lesson";

export type ClassroomViewMode = "board" | "focus" | "overview";
export type PlanningPhase =
  | "idle"
  | "understanding"
  | "planning"
  | "preparing_step1";

export function getStepBeats(
  step: LessonStep,
  language: LanguageMode
): LessonBeat[] {
  if (step.beats && step.beats.length > 0) return step.beats;

  const fallback: LessonBeat[] = [];
  const baseVoice =
    language === "hinglish"
      ? step.voiceScript?.trim() || step.speech
      : step.speech;

  fallback.push({
    beatId: `s${step.stepNumber}-b1`,
    kind: step.mathLatex ? "formula" : "bullet",
    label: step.mathLatex ? step.boardHeading : "Core Idea",
    text: step.explanation,
    highlightTerms: step.ncertKeywords.slice(0, 2),
    mathLatex: step.mathLatex ?? null,
    diagramFocus: step.diagramFocus ?? null,
    speech: step.speech,
    voiceScript: baseVoice,
  });

  step.boardLines.slice(0, 3).forEach((line, idx) => {
    fallback.push({
      beatId: `s${step.stepNumber}-b${idx + 2}`,
      kind: "bullet",
      label: null,
      text: line,
      highlightTerms: [],
      mathLatex: null,
      diagramFocus: step.diagramFocus ?? null,
      speech: line,
      voiceScript: line,
    });
  });

  if (step.takeaway) {
    fallback.push({
      beatId: `s${step.stepNumber}-b${fallback.length + 1}`,
      kind: "trap",
      label: "Key Takeaway",
      text: step.takeaway,
      highlightTerms: [],
      mathLatex: null,
      diagramFocus: step.diagramFocus ?? null,
      speech: step.takeaway,
      voiceScript: step.takeaway,
    });
  }

  return fallback;
}

// Prevent printing the exact same formula twice (once in beat.text, once in MathBlock)
function isDuplicateFormulaText(beat: LessonBeat): boolean {
  if (!beat.mathLatex) return false;
  const t = beat.text.trim();
  if (!t) return true;
  if (
    beat.kind === "formula" &&
    (t.includes("$") || t.includes("=")) &&
    t.length < 110
  ) {
    return true;
  }
  const strip = (s: string) =>
    s
      .replace(/\\text\{[^}]*\}|\\mathrm\{[^}]*\}|[\s{}\\$^_(),.:;]/g, "")
      .toLowerCase();
  const nLatex = strip(beat.mathLatex);
  const nText = strip(t);
  return (
    nText.length > 0 &&
    nLatex.length > 0 &&
    (nLatex.includes(nText) || nText.includes(nLatex))
  );
}

interface BeatStreamBoardProps {
  plan: LessonPlan;
  roadmap: LessonRoadmap | null;
  topicQuery: string;
  language: LanguageMode;
  teacherName: string;
  viewMode: ClassroomViewMode;
  unlockedStepCount: number;
  activeStepIndex: number;
  activeBeatIndex: number;
  revealedBeatCount: number;
  loadingStepNumber: number | null;
  wrapupLoading: boolean;
  wrapupUnlocked: boolean;
  lessonFinished: boolean;
  isSpeaking: boolean;
  voiceLoading: boolean;
  deepDetailMode: boolean;
  expandedBreakdowns: Record<number, boolean>;
  diagramUrl: string | null;
  diagramLoading: boolean;
  diagramError: string | null;
  quizAnswers: Record<number, number>;
  ui: Record<string, string>;
  onSelectStep: (stepIdx: number) => void;
  onPlayBeat: (stepIdx: number, beatIdx: number) => void;
  onTogglePlayPause: () => void;
  onRevealAllBeatsInStep: (stepIdx: number) => void;
  onToggleBreakdown: (stepNumber: number) => void;
  onRegenerateDiagram: () => void;
  onZoomDiagram: () => void;
  onSelectQuizOption: (quizIdx: number, optionIdx: number) => void;
  onReplayLesson: () => void;
  onExportPdf: () => void;
  onStartPracticeTest: () => void;
  onStartNextTopic: (nextTopic: string) => void;
  onJumpToWrapup: () => void;
  onExitOverview: () => void;
}

export function LivePlanningCard({
  topic,
  phase,
  roadmap,
  elapsedSec,
  teacherName,
  onCancel,
}: {
  topic: string;
  phase: PlanningPhase;
  roadmap: LessonRoadmap | null;
  elapsedSec: number;
  teacherName: string;
  onCancel: () => void;
}) {
  const checks = [
    {
      id: "understanding",
      label: "Question & NCERT syllabus check",
      done: phase === "planning" || phase === "preparing_step1",
      active: phase === "understanding",
    },
    {
      id: "planning",
      label: roadmap
        ? `Plan ready • ${roadmap.steps.length} steps (~${roadmap.estimatedMinutes} min)`
        : "Lesson roadmap & pacing setup",
      done: phase === "preparing_step1",
      active: phase === "planning",
    },
    {
      id: "preparing_step1",
      label: roadmap
        ? `Starting: ${roadmap.steps[0]?.title ?? "Step 1"}`
        : "Step 1 aur voice script taiyaar ho rahe hain",
      done: false,
      active: phase === "preparing_step1",
    },
  ];

  return (
    <div className="mx-auto my-auto w-full max-w-lg py-10">
      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-blue-600">
              {teacherName}
            </p>
            <h2 className="mt-0.5 text-lg font-black tracking-tight text-slate-950">
              <MathText text={roadmap?.title || topic} />
            </h2>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <span className="font-mono text-xs font-semibold text-slate-500">
              {elapsedSec}s
            </span>
            <button
              type="button"
              onClick={onCancel}
              className="rounded-full border border-slate-200 px-2.5 py-0.5 text-[11px] font-bold text-slate-600 hover:border-slate-900 hover:text-slate-950"
            >
              Cancel
            </button>
          </div>
        </div>

        <div className="mt-5 space-y-2.5">
          {checks.map((item) => (
            <div
              key={item.id}
              className={cn(
                "flex items-center gap-3 text-sm font-medium transition",
                item.done
                  ? "text-emerald-700"
                  : item.active
                    ? "font-bold text-slate-950"
                    : "text-slate-400"
              )}
            >
              {item.done ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              ) : item.active ? (
                <Loader2 className="h-4 w-4 shrink-0 animate-spin text-blue-600" />
              ) : (
                <span className="h-4 w-4 shrink-0 rounded-full border border-slate-300" />
              )}
              <span className="min-w-0 flex-1">
                <MathText text={item.label} />
              </span>
            </div>
          ))}
        </div>

        {roadmap && roadmap.steps.length > 0 && (
          <div className="mt-5 border-t border-slate-100 pt-4">
            <div className="mb-2 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400">
              <span>Lesson Plan</span>
              <span className="inline-flex items-center gap-1 text-slate-600">
                <Clock className="h-3 w-3" />~{roadmap.estimatedMinutes} min
              </span>
            </div>
            <ol className="space-y-1.5 text-sm text-slate-700">
              {roadmap.steps.map((st, idx) => (
                <li key={st.stepNumber} className="flex items-center gap-2.5">
                  <span className="w-5 font-mono text-xs font-bold text-slate-400">
                    0{st.stepNumber}
                  </span>
                  <span
                    className={cn(
                      "min-w-0 flex-1 truncate",
                      idx === 0 && "font-bold text-slate-950"
                    )}
                  >
                    <MathText text={st.title} />
                  </span>
                </li>
              ))}
            </ol>
          </div>
        )}
      </div>
    </div>
  );
}

export function BeatStreamBoard({
  plan,
  roadmap,
  topicQuery,
  language,
  teacherName,
  viewMode,
  unlockedStepCount,
  activeStepIndex,
  activeBeatIndex,
  revealedBeatCount,
  loadingStepNumber,
  wrapupLoading,
  wrapupUnlocked,
  lessonFinished,
  isSpeaking,
  voiceLoading,
  deepDetailMode,
  expandedBreakdowns,
  diagramUrl,
  diagramLoading,
  diagramError,
  quizAnswers,
  ui,
  onSelectStep,
  onPlayBeat,
  onTogglePlayPause,
  onRevealAllBeatsInStep,
  onToggleBreakdown,
  onRegenerateDiagram,
  onZoomDiagram,
  onSelectQuizOption,
  onReplayLesson,
  onExportPdf,
  onStartPracticeTest,
  onStartNextTopic,
  onJumpToWrapup,
  onExitOverview,
}: BeatStreamBoardProps) {
  const activeStepRef = useRef<HTMLDivElement | null>(null);
  const wrapupRef = useRef<HTMLDivElement | null>(null);

  const isProblemMode = plan.mode === "problem";
  const totalPlannedSteps = Math.max(
    plan.steps.length,
    roadmap?.steps.length ?? 0
  );

  const activeStep = plan.steps[activeStepIndex] ?? plan.steps[0] ?? null;
  const activeBeats = useMemo(
    () => (activeStep ? getStepBeats(activeStep, language) : []),
    [activeStep, language]
  );
  const activeBeat = activeBeats[activeBeatIndex] ?? null;
  const activeDiagramFocus =
    activeBeat?.diagramFocus ?? activeStep?.diagramFocus ?? null;

  useEffect(() => {
    if (viewMode === "overview") return;
    if (wrapupUnlocked || lessonFinished) {
      wrapupRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
      });
      return;
    }
    activeStepRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "nearest",
    });
  }, [
    activeStepIndex,
    revealedBeatCount,
    wrapupUnlocked,
    lessonFinished,
    viewMode,
  ]);

  // =========================================================================
  // OVERVIEW MODE (Clean Lesson Map)
  // =========================================================================
  if (viewMode === "overview") {
    const stepItems = Array.from({ length: totalPlannedSteps }, (_, idx) => {
      const loaded = plan.steps[idx] ?? null;
      const outline = roadmap?.steps[idx] ?? null;
      return {
        idx,
        stepNumber: idx + 1,
        title: loaded?.title ?? outline?.title ?? `Step ${idx + 1}`,
        goal:
          loaded?.explanation ??
          outline?.goal ??
          "Ready to open",
        completed: idx < activeStepIndex || lessonFinished,
        current: idx === activeStepIndex && !lessonFinished,
      };
    });

    return (
      <div className="mx-auto w-full max-w-3xl space-y-5 py-2">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-blue-600">
              Class {plan.classLevel} • {plan.subject}
            </p>
            <h2 className="mt-1 text-2xl font-black tracking-tight text-slate-950">
              <MathText text={plan.title} />
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
              <MathText text={plan.summary} />
            </p>
          </div>
          <button
            type="button"
            onClick={onExitOverview}
            className="shrink-0 rounded-full bg-slate-950 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800"
          >
            Back to Board
          </button>
        </div>

        <div className="divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white">
          {stepItems.map((item) => (
            <button
              key={item.stepNumber}
              type="button"
              onClick={() => {
                onSelectStep(item.idx);
                onExitOverview();
              }}
              className={cn(
                "flex w-full items-start gap-4 px-5 py-4 text-left transition hover:bg-slate-50",
                item.current && "bg-blue-50/60"
              )}
            >
              <span
                className={cn(
                  "mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold",
                  item.current
                    ? "bg-blue-600 text-white"
                    : item.completed
                      ? "bg-emerald-600 text-white"
                      : "bg-slate-100 text-slate-500"
                )}
              >
                {item.completed ? (
                  <Check className="h-3.5 w-3.5 stroke-[3]" />
                ) : (
                  item.stepNumber
                )}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-extrabold text-slate-950">
                  <MathText text={item.title} />
                </p>
                <p className="mt-0.5 line-clamp-2 text-xs text-slate-600">
                  <MathText text={item.goal} />
                </p>
              </div>
              <ArrowRight className="mt-1 h-4 w-4 shrink-0 text-slate-400" />
            </button>
          ))}

          <button
            type="button"
            onClick={() => {
              onJumpToWrapup();
              onExitOverview();
            }}
            className="flex w-full items-center justify-between gap-4 bg-amber-50/50 px-5 py-4 text-left transition hover:bg-amber-50"
          >
            <div className="flex items-center gap-4">
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-amber-400 text-xs font-black text-slate-950">
                <Sparkles className="h-3.5 w-3.5" />
              </span>
              <div>
                <p className="text-sm font-extrabold text-slate-950">
                  Check Question &amp; Recap Table
                </p>
                <p className="text-xs text-slate-600">
                  Quick quiz + summary sheet
                </p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 text-slate-500" />
          </button>
        </div>
      </div>
    );
  }

  // =========================================================================
  // CALM SINGLE-COLUMN VERTICAL NOTEBOOK STREAM (ZERO CLUTTER)
  // =========================================================================
  const visibleSteps = plan.steps.slice(
    0,
    Math.min(plan.steps.length, Math.max(1, unlockedStepCount))
  );

  // Strictly ONE visual source — never stack a pencil diagram AND an SVG simulator
  const showInteractiveVisual = Boolean(plan.visualSpec);
  const showStaticDiagram = Boolean(plan.needsDiagram && !showInteractiveVisual);

  const recapRowsToShow =
    plan.recapRows && plan.recapRows.length > 0
      ? plan.recapRows
      : plan.examNotes.flowSummary.map((line, i) => ({
          concept: `Point ${i + 1}`,
          keyPoint: line,
          formulaOrExample: plan.examNotes.keyFormulas[i] ?? null,
        }));

  return (
    <div className="mx-auto w-full max-w-[780px] space-y-6 pb-8">
      {/* Problem Statement (only in problem mode) */}
      {isProblemMode && (
        <div className="rounded-2xl border border-slate-200 bg-white px-5 py-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-blue-600">
            Question • Class {plan.classLevel} {plan.subject}
          </p>
          <div className="mt-1.5 overflow-x-auto text-base font-bold leading-relaxed text-slate-950">
            <MathText text={plan.problemStatement || topicQuery} />
          </div>
          {plan.givenData.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
              {plan.givenData.map((g, gi) => (
                <span
                  key={gi}
                  className="rounded-lg bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 ring-1 ring-slate-200"
                >
                  <MathText text={g.meaning} />:{" "}
                  <strong className="text-slate-950">
                    <MathText text={g.symbol} /> = <MathText text={g.value} />
                  </strong>
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Calm 1-line Lesson Intuition */}
      {!isProblemMode && plan.conceptIntuition && (
        <p className="px-1 text-[15px] leading-relaxed text-slate-600">
          <MathText text={plan.conceptIntuition} />
        </p>
      )}

      {/* STACKED NOTEBOOK STEP SHEETS */}
      {visibleSteps.map((step, sIdx) => {
        const isCurrentStep = sIdx === activeStepIndex && !wrapupUnlocked;
        const isPastStep = sIdx < activeStepIndex || wrapupUnlocked;
        const beats = getStepBeats(step, language);
        const visibleBeatLimit = isCurrentStep
          ? Math.min(beats.length, Math.max(1, revealedBeatCount))
          : beats.length;
        const isBreakdownOpen =
          deepDetailMode || Boolean(expandedBreakdowns[step.stepNumber]);
        const shouldMountVisualHere =
          (showInteractiveVisual || showStaticDiagram) && sIdx === 0;

        return (
          <motion.article
            key={`stream-step-${step.stepNumber}`}
            ref={isCurrentStep ? activeStepRef : undefined}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
            className={cn(
              "rounded-3xl border bg-white px-5 py-5 transition sm:px-8 sm:py-7",
              isCurrentStep
                ? "border-blue-500/70 shadow-sm"
                : "border-slate-200/90 shadow-2xs"
            )}
          >
            {/* Clean Minimal Step Header */}
            <div className="flex items-start justify-between gap-3 pb-4">
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Step {step.stepNumber} of {totalPlannedSteps}
                  {isPastStep ? " • Done" : ""}
                </p>
                <h2 className="mt-1 text-xl font-black tracking-tight text-slate-950 sm:text-2xl">
                  <span className="decoration-amber-300 decoration-4 underline-offset-4 underline">
                    <MathText text={step.boardHeading} />
                  </span>
                </h2>
              </div>

              <button
                type="button"
                onClick={() => {
                  if (isCurrentStep) {
                    onTogglePlayPause();
                  } else {
                    onSelectStep(sIdx);
                    onPlayBeat(sIdx, 0);
                  }
                }}
                className={cn(
                  "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-bold transition",
                  isCurrentStep && isSpeaking
                    ? "border-amber-300 bg-amber-100 text-amber-950"
                    : "border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-900 hover:text-slate-950"
                )}
              >
                {isCurrentStep && voiceLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : isCurrentStep && isSpeaking ? (
                  <Pause className="h-3.5 w-3.5" />
                ) : (
                  <Play className="h-3 w-3 fill-current" />
                )}
                <span>
                  {isCurrentStep && isSpeaking
                    ? "Pause"
                    : isPastStep
                      ? "Hear again"
                      : "Play"}
                </span>
              </button>
            </div>

            {/* Step-level Math Derivation (only if no formula beat already holds it) */}
            {step.mathLatex && !beats.some((b) => Boolean(b.mathLatex)) && (
              <div className="mb-5 overflow-x-auto rounded-2xl bg-amber-50/70 px-5 py-4 text-center text-lg font-bold text-slate-950">
                <MathBlock latex={step.mathLatex} />
              </div>
            )}

            {/* CLEAN LINE-BY-LINE BEATS (NO NESTED BOX CLUTTER!) */}
            <div className="space-y-3.5">
              <AnimatePresence initial={false}>
                {beats.slice(0, visibleBeatLimit).map((beat, bIdx) => {
                  const isBeatActive =
                    isCurrentStep && bIdx === activeBeatIndex;
                  const hideRedundantText = isDuplicateFormulaText(beat);
                  const isHighlightRow =
                    beat.kind === "formula" || beat.kind === "trap";

                  return (
                    <motion.div
                      key={beat.beatId}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.22 }}
                      onClick={() => onPlayBeat(sIdx, bIdx)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          onPlayBeat(sIdx, bIdx);
                        }
                      }}
                      className={cn(
                        "group flex cursor-pointer items-start justify-between gap-3 rounded-xl px-3.5 py-2.5 transition",
                        isBeatActive
                          ? "border-l-4 border-l-blue-600 bg-blue-50/60"
                          : isHighlightRow
                            ? "bg-amber-50/55 hover:bg-amber-50"
                            : "hover:bg-slate-50"
                      )}
                    >
                      <div className="min-w-0 flex-1 space-y-2">
                        {beat.label && (
                          <p
                            className={cn(
                              "text-[11px] font-extrabold uppercase tracking-wider",
                              beat.kind === "trap"
                                ? "text-amber-800"
                                : "text-blue-700"
                            )}
                          >
                            <MathText text={beat.label} />
                          </p>
                        )}

                        {!hideRedundantText && (
                          <div className="overflow-x-auto text-[15.5px] leading-relaxed text-slate-900 sm:text-base">
                            <MathText text={beat.text} />
                          </div>
                        )}

                        {beat.mathLatex && (
                          <div className="overflow-x-auto py-1 text-left text-base font-bold text-slate-950 sm:text-lg">
                            <MathBlock latex={beat.mathLatex} />
                          </div>
                        )}
                      </div>

                      <span
                        className={cn(
                          "mt-1 shrink-0 text-slate-400 transition",
                          isBeatActive && isSpeaking
                            ? "text-blue-600 opacity-100"
                            : "opacity-0 group-hover:opacity-100"
                        )}
                        aria-hidden="true"
                      >
                        {isBeatActive && isSpeaking ? (
                          <Volume2 className="h-4 w-4 animate-pulse" />
                        ) : (
                          <Play className="h-3.5 w-3.5 fill-current" />
                        )}
                      </span>
                    </motion.div>
                  );
                })}
              </AnimatePresence>

              {/* Soft reveal link if student wants to read ahead */}
              {isCurrentStep && visibleBeatLimit < beats.length && (
                <button
                  type="button"
                  onClick={() => onRevealAllBeatsInStep(sIdx)}
                  className="px-3.5 pt-1 text-xs font-bold text-slate-400 hover:text-blue-600"
                >
                  + Show remaining {beats.length - visibleBeatLimit} line
                  {beats.length - visibleBeatLimit > 1 ? "s" : ""}
                </button>
              )}
            </div>

            {/* SINGLE VISUAL RIGHT INSIDE STEP 1 (NEVER DUPLICATED) */}
            {shouldMountVisualHere && (
              <div className="mt-6">
                {showInteractiveVisual && plan.visualSpec ? (
                  <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-50/40">
                    <VisualStage
                      spec={plan.visualSpec}
                      activeStepIndex={activeStepIndex}
                    />
                  </div>
                ) : (
                  showStaticDiagram && (
                    <DiagramStage
                      key={`${plan.diagramTitle || plan.title}`}
                      title={plan.diagramTitle || plan.title}
                      imageUrl={diagramUrl}
                      loading={diagramLoading}
                      error={diagramError}
                      labels={plan.diagramLabels}
                      activeFocus={activeDiagramFocus}
                      onRegenerate={onRegenerateDiagram}
                      onZoom={onZoomDiagram}
                    />
                  )
                )}
              </div>
            )}

            {/* Quiet expandable micro-steps (only in Problem mode or when present) */}
            {step.microBreakdown.length > 0 && (
              <div className="mt-4 border-t border-slate-100 pt-3">
                {!deepDetailMode && (
                  <button
                    type="button"
                    onClick={() => onToggleBreakdown(step.stepNumber)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-blue-600"
                  >
                    <HelpCircle className="h-3.5 w-3.5" />
                    <span>
                      {isBreakdownOpen ? ui.hideBreakdown : ui.howHappened}
                    </span>
                  </button>
                )}
                {isBreakdownOpen && (
                  <div className="mt-2.5 space-y-1.5 pl-2 text-sm text-slate-700">
                    {step.microBreakdown.map((line, mi) => (
                      <div key={mi}>
                        → <MathText text={line} />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </motion.article>
        );
      })}

      {/* Minimal inline loader for next step */}
      {loadingStepNumber !== null && (
        <div className="flex items-center gap-2.5 px-3 py-2 text-sm font-medium text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
          <span>
            {teacherName} Step {loadingStepNumber} likh rahe hain...
          </span>
        </div>
      )}

      {/* Problem Mode Verified Final Answer */}
      {isProblemMode &&
        unlockedStepCount >= totalPlannedSteps &&
        plan.finalAnswer && (
          <div className="rounded-3xl border border-emerald-300 bg-emerald-50/70 px-6 py-5">
            <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-800">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              {ui.finalAnsBadge}
            </p>
            <div className="mt-2 overflow-x-auto text-xl font-black text-emerald-950">
              <MathText text={plan.finalAnswer} />
            </div>
            {plan.verificationNote && (
              <p className="mt-2 flex items-start gap-2 text-sm text-emerald-900/90">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <span>
                  <MathText text={plan.verificationNote} />
                </span>
              </p>
            )}
          </div>
        )}

      {/* Worked Example (if Concept Mode has one) */}
      {!isProblemMode && wrapupUnlocked && plan.workedExample && (
        <div className="space-y-3 rounded-3xl border border-slate-200 bg-white px-6 py-6">
          <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-blue-600">
            <Calculator className="h-4 w-4" />
            {ui.exampleTag}
          </p>
          <h3 className="text-lg font-black text-slate-950">
            <MathText text={plan.workedExample.title} />
          </h3>
          <p className="text-[15px] font-semibold text-slate-900">
            <MathText text={plan.workedExample.problem} />
          </p>
          <ol className="space-y-2 text-sm text-slate-700">
            {plan.workedExample.steps.map((st, si) => (
              <li key={si} className="flex gap-2.5">
                <span className="font-mono font-bold text-blue-600">
                  {si + 1}.
                </span>
                <span className="min-w-0 flex-1">
                  <MathText text={st} />
                </span>
              </li>
            ))}
          </ol>
          <div className="rounded-xl bg-emerald-50 px-4 py-2.5 text-sm font-bold text-emerald-950">
            {ui.answerLabel}
            <MathText text={plan.workedExample.finalAnswer} />
          </div>
        </div>
      )}

      {/* END-OF-LESSON CHECK QUESTION + RECAP TABLE + COMPLETE CARD */}
      {(wrapupUnlocked || lessonFinished) && (
        <div ref={wrapupRef} className="space-y-5">
          {wrapupLoading && plan.quickChecks.length === 0 && (
            <div className="flex items-center gap-2.5 px-3 py-2 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
              <span>Check Question aur Recap taiyaar ho rahe hain...</span>
            </div>
          )}

          {plan.quickChecks.length > 0 && (
            <section className="space-y-4 rounded-3xl border border-slate-200 bg-white px-5 py-6 sm:px-8">
              <p className="text-xs font-extrabold uppercase tracking-wider text-blue-600">
                {ui.quizTag}
              </p>

              {plan.quickChecks.map((qc, qi) => {
                const chosenIdx = quizAnswers[qi];
                const answered = chosenIdx !== undefined;
                return (
                  <div
                    key={qi}
                    className={cn(qi > 0 && "border-t border-slate-100 pt-4")}
                  >
                    <p className="text-[15.5px] font-bold text-slate-950">
                      <MathText text={qc.question} />
                    </p>
                    <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {qc.options.map((opt, oi) => {
                        const isCorrect = oi === qc.answerIndex;
                        const isChosen = oi === chosenIdx;
                        const letter = String.fromCharCode(65 + oi);
                        return (
                          <button
                            key={oi}
                            type="button"
                            onClick={() => onSelectQuizOption(qi, oi)}
                            className={cn(
                              "flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left text-sm font-semibold transition",
                              !answered &&
                                "border-slate-200 bg-slate-50/70 text-slate-900 hover:border-blue-600 hover:bg-white",
                              answered &&
                                isCorrect &&
                                "border-emerald-500 bg-emerald-50 text-emerald-950",
                              answered &&
                                isChosen &&
                                !isCorrect &&
                                "border-rose-400 bg-rose-50 text-rose-950",
                              answered &&
                                !isChosen &&
                                !isCorrect &&
                                "border-slate-100 bg-white opacity-55"
                            )}
                          >
                            <span className="min-w-0 flex-1">
                              <span className="mr-1.5 font-bold text-blue-700">
                                {letter})
                              </span>
                              <MathText text={opt} />
                            </span>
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
                      <p
                        className={cn(
                          "mt-3 rounded-xl px-3.5 py-2.5 text-sm leading-relaxed",
                          chosenIdx === qc.answerIndex
                            ? "bg-emerald-50 text-emerald-950"
                            : "bg-amber-50 text-amber-950"
                        )}
                      >
                        <strong>
                          {chosenIdx === qc.answerIndex
                            ? ui.correctPrefix
                            : ui.wrongPrefix}
                        </strong>
                        <MathText text={qc.explanation} />
                      </p>
                    )}
                  </div>
                );
              })}
            </section>
          )}

          {recapRowsToShow.length > 0 && (
            <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white">
              <div className="flex items-center gap-2 border-b border-slate-100 px-6 py-4">
                <BookOpen className="h-4 w-4 text-blue-600" />
                <h3 className="text-sm font-black uppercase tracking-wider text-slate-900">
                  Recap
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <tbody className="divide-y divide-slate-100">
                    {recapRowsToShow.map((row, idx) => (
                      <motion.tr
                        key={idx}
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: idx * 0.06 }}
                      >
                        <td className="px-6 py-3 font-bold text-slate-950">
                          <MathText text={row.concept} />
                        </td>
                        <td className="px-4 py-3 text-slate-700">
                          <MathText text={row.keyPoint} />
                        </td>
                        <td className="px-6 py-3 font-semibold text-blue-700">
                          {row.formulaOrExample ? (
                            <MathText text={row.formulaOrExample} />
                          ) : (
                            ""
                          )}
                        </td>
                      </motion.tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          <section className="space-y-4 rounded-3xl border border-emerald-200 bg-emerald-50/60 px-6 py-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-black text-emerald-950">
                  Lesson complete!
                </h3>
                <p className="text-xs text-emerald-800">
                  Notes saved — replay anytime or export PDF.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onReplayLesson}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full border border-emerald-300 bg-white px-3.5 text-xs font-bold text-emerald-900 hover:bg-emerald-100"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Replay</span>
                </button>
                <button
                  type="button"
                  onClick={onExportPdf}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full bg-blue-600 px-3.5 text-xs font-bold text-white hover:bg-blue-700"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>PDF</span>
                </button>
                <button
                  type="button"
                  onClick={onStartPracticeTest}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full bg-slate-950 px-3.5 text-xs font-bold text-white hover:bg-slate-800"
                >
                  <Trophy className="h-3.5 w-3.5 text-amber-300" />
                  <span>Test</span>
                </button>
              </div>
            </div>

            {(plan.nextTopicSuggestion || roadmap?.nextTopicSuggestion) && (
              <button
                type="button"
                onClick={() =>
                  onStartNextTopic(
                    (plan.nextTopicSuggestion ||
                      roadmap?.nextTopicSuggestion) as string
                  )
                }
                className="flex w-full items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3.5 text-left transition hover:border-blue-600"
              >
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-blue-600">
                    Next Topic
                  </p>
                  <p className="mt-0.5 truncate text-sm font-black text-slate-950">
                    <MathText
                      text={
                        (plan.nextTopicSuggestion ||
                          roadmap?.nextTopicSuggestion) as string
                      }
                    />
                  </p>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-blue-600" />
              </button>
            )}
          </section>
        </div>
      )}

      {/* Subtle upcoming outline text (fixed raw LaTeX rendering) */}
      {roadmap && unlockedStepCount < roadmap.steps.length && (
        <p className="px-2 text-xs text-slate-400">
          Next:{" "}
          <span className="font-semibold text-slate-600">
            <MathText text={roadmap.steps[unlockedStepCount].title} />
          </span>
        </p>
      )}
    </div>
  );
}