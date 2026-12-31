"use client";

import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  Eye,
  EyeOff,
  Layers,
  Lightbulb,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trophy,
  XCircle,
  ZoomIn,
} from "lucide-react";
import { MathBlock, MathText } from "@/components/math/MathText";
import {
  canRenderInteractiveLab,
  InteractiveLabStage,
} from "@/components/visuals/InteractiveLabStage";
import { cn } from "@/lib/utils";
import type { LanguageMode } from "@/types/curriculum";
import type {
  LessonBeat,
  LessonPlan,
  LessonRoadmap,
  LessonStep,
  MathVerificationReport,
} from "@/types/lesson";

export type ClassroomViewMode = "board" | "focus" | "overview";
export type PlanningPhase =
  | "idle"
  | "understanding"
  | "planning"
  | "preparing_step1";

export interface BeatStreamBoardProps {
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
  onToggleBreakdown: (stepNum: number) => void;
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

/**
 * Safely wraps bare physics/math tokens (K_max, Φ_0, V_0, ν_0, λ_min, E = 1240/λ)
 * inside $...$ when the AI omits dollar delimiters in recap tables, quizzes, or beats.
 */
function autoFormatMathText(raw: string): string {
  if (!raw) return raw;
  const segments = raw.split(/(\$\$[\s\S]*?\$\$|\$[^$\n]+\$)/g);

  return segments
    .map((seg, idx) => {
      if (idx % 2 === 1 || !seg) return seg;

      let out = seg;

      out = out.replace(
        /\b([EKVF])\s*=\s*(1240\s*\/\s*λ|hc\s*\/\s*λ|hν|h\s*\/\s*p|h\s*\/\s*mv)\b/g,
        (_m, lhs: string, rhs: string) => {
          const cleanRhs = rhs
            .replace(/λ/g, "\\lambda")
            .replace(/ν/g, "\\nu")
            .replace(/\s*\/\s*/g, " / ");
          return `$${lhs} = ${cleanRhs}$`;
        }
      );

      out = out
        .replace(/\bK_\{?max\}?\b/g, "$K_{\\max}$")
        .replace(/\bV_\{?0\}?\b/g, "$V_0$")
        .replace(/(?:Φ|φ|\\Phi)_\{?0\}?/g, "$\\Phi_0$")
        .replace(/(?:ν|\\nu)_\{?0\}?/g, "$\\nu_0$")
        .replace(/(?:λ|\\lambda)_\{?min\}?/g, "$\\lambda_{\\min}$")
        .replace(/(?:λ|\\lambda)_\{?0\}?/g, "$\\lambda_0$")
        .replace(/\bE_\{?0\}?\b/g, "$E_0$")
        .replace(/\bF_\{?e\}?\b/g, "$F_e$")
        .replace(/\bv_\{?0\}?\b/g, "$v_0$")
        .replace(/\bΔG\b/g, "$\\Delta G$");

      return out;
    })
    .join("");
}

function stripStepPrefix(heading: string): string {
  return heading
    .trim()
    .replace(/^(?:step\s*\d+\s*[:.\-–—]\s*|\d+\s*[.):\-–—]\s*)/i, "")
    .trim();
}

export function FinalAnswerVerificationCard({
  finalAnswer,
  verificationNote,
  mathVerification,
  fallbackBadge,
}: {
  finalAnswer: string | null | undefined;
  verificationNote: string | null | undefined;
  mathVerification: MathVerificationReport | null | undefined;
  fallbackBadge: string;
}) {
  if (!finalAnswer && !verificationNote && !mathVerification) return null;

  const status = mathVerification?.status ?? null;
  const isVerified = status === "verified";
  const isFailed = status === "failed_validation";
  const isPending = status === "validation_pending";
  const isNeedsReview = status === "needs_review";

  const borderAndBg = isFailed
    ? "border-rose-400/50 bg-rose-500/[0.08]"
    : isNeedsReview
      ? "border-amber-400/45 bg-amber-500/[0.08]"
      : isPending
        ? "border-[#818CF8]/45 bg-[#818CF8]/[0.08]"
        : isVerified
          ? "border-[#6EE7B7]/45 bg-[#6EE7B7]/[0.08]"
          : !finalAnswer && verificationNote
            ? "border-amber-400/45 bg-amber-500/[0.08]"
            : "border-[#6EE7B7]/35 bg-white/[0.02]";

  const badgeTone = isFailed
    ? "text-rose-300"
    : isNeedsReview || (!finalAnswer && Boolean(verificationNote))
      ? "text-amber-300"
      : isPending
        ? "text-[#C7D2FE]"
        : "text-[#6EE7B7]";

  const badgeLabel = isVerified
    ? "Verified Final Answer"
    : isFailed
      ? "Verification Warning — Check Steps"
      : isPending
        ? "Verification Pending"
        : isNeedsReview
          ? "Needs Manual Review"
          : !finalAnswer && verificationNote
            ? "Domain / Boundary Notice"
            : fallbackBadge;

  const detailText =
    verificationNote?.trim() || mathVerification?.summary?.trim() || null;

  return (
    <div className={cn("rounded-xl border px-4 py-3.5", borderAndBg)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p
          className={cn(
            "inline-flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.14em]",
            badgeTone
          )}
        >
          {isVerified ? (
            <ShieldCheck className="h-3.5 w-3.5" />
          ) : isFailed ? (
            <XCircle className="h-3.5 w-3.5" />
          ) : isPending ? (
            <Clock className="h-3.5 w-3.5" />
          ) : isNeedsReview || (!finalAnswer && Boolean(verificationNote)) ? (
            <AlertTriangle className="h-3.5 w-3.5" />
          ) : (
            <CheckCircle2 className="h-3.5 w-3.5" />
          )}
          <span>{badgeLabel}</span>
        </p>

        {isVerified &&
          mathVerification?.numericError !== null &&
          mathVerification?.numericError !== undefined && (
            <span className="font-mono text-[10px] text-[#6EE7B7]/80">
              residual {mathVerification.numericError.toExponential(1)}
            </span>
          )}
      </div>

      {finalAnswer && (
        <p className="mt-1.5 text-[15px] font-medium text-white">
          <MathText text={autoFormatMathText(finalAnswer)} />
        </p>
      )}

      {detailText && (
        <p className="mt-1.5 text-xs leading-relaxed text-[#D4D4D8]">
          <MathText text={autoFormatMathText(detailText)} />
        </p>
      )}

      {isFailed && mathVerification?.computedAnswer && (
        <p className="mt-1.5 font-mono text-xs text-rose-200">
          Independent check: {mathVerification.computedAnswer}
        </p>
      )}

      {isNeedsReview && (
        <p className="mt-1.5 text-[11px] text-amber-200/85">
          Automated symbolic/numeric validation could not independently confirm
          every step here — cross-check final values against NCERT.
        </p>
      )}

      {mathVerification?.warnings && mathVerification.warnings.length > 0 && (
        <ul className="mt-2 space-y-1 border-t border-white/[0.08] pt-2 text-[11px] text-amber-200/90">
          {mathVerification.warnings.map((w, idx) => (
            <li key={idx} className="flex items-start gap-1.5">
              <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0 text-amber-300" />
              <span>{w}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function getStepBeats(
  step: LessonStep,
  language: LanguageMode
): LessonBeat[] {
  if (step.beats && step.beats.length > 0) {
    return step.beats.map((b, idx) => ({
      beatId: b.beatId || `s${step.stepNumber}-b${idx + 1}`,
      kind: b.kind,
      label: b.label ?? null,
      text: b.text,
      highlightTerms: b.highlightTerms ?? [],
      mathLatex: b.mathLatex ?? null,
      diagramFocus: b.diagramFocus ?? step.diagramFocus ?? null,
      speech: b.speech || b.text,
      voiceScript:
        language === "hinglish"
          ? b.voiceScript?.trim() || b.speech || b.text
          : b.speech || b.text,
    }));
  }

  const lines: LessonBeat[] = [];
  const baseSpeech =
    language === "hinglish"
      ? step.voiceScript?.trim() || step.speech || step.explanation
      : step.speech || step.explanation;

  lines.push({
    beatId: `s${step.stepNumber}-b1`,
    kind: step.mathLatex ? "formula" : "bullet",
    label: step.boardHeading,
    text: step.explanation,
    highlightTerms: step.highlightFormula
      ? [step.highlightFormula]
      : step.ncertKeywords.slice(0, 2),
    mathLatex: step.mathLatex ?? null,
    diagramFocus: step.diagramFocus ?? null,
    speech: baseSpeech,
    voiceScript: baseSpeech,
  });

  step.boardLines.forEach((line, i) => {
    lines.push({
      beatId: `s${step.stepNumber}-b${i + 2}`,
      kind: "bullet",
      label: null,
      text: line,
      highlightTerms: step.ncertKeywords.slice(0, 1),
      mathLatex: null,
      diagramFocus: step.diagramFocus ?? null,
      speech: line,
      voiceScript: line,
    });
  });

  if (step.takeaway) {
    lines.push({
      beatId: `s${step.stepNumber}-b${lines.length + 1}`,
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

  return lines;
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
  const step1Done = phase === "planning" || phase === "preparing_step1";
  const step2Active = phase === "planning";
  const step2Done = phase === "preparing_step1";

  return (
    <div className="crackly-dark-math mx-auto my-auto w-full max-w-xl py-8">
      <div className="space-y-4 border-y border-white/[0.08] py-6">
        <div className="flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.15em] text-[#8A8A93]">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#6EE7B7]" />
            {teacherName} • Preparing Session
          </span>
          <div className="flex items-center gap-3 font-mono text-xs text-[#71717A]">
            <span>{elapsedSec}s</span>
            <button
              type="button"
              onClick={onCancel}
              className="text-[#A1A1AA] transition hover:text-white"
            >
              Cancel
            </button>
          </div>
        </div>

        <h2 className="line-clamp-2 text-lg font-semibold leading-snug tracking-tight text-[#F4F4F0] sm:text-xl">
          <MathText text={autoFormatMathText(roadmap?.title || topic)} />
        </h2>

        <div className="flex flex-wrap items-center gap-4 text-xs">
          <span className="inline-flex items-center gap-1.5 text-[#D4D4D8]">
            <CheckCircle2 className="h-3.5 w-3.5 text-[#6EE7B7]" />
            <span>Understand</span>
          </span>

          <span
            className={cn(
              "inline-flex items-center gap-1.5",
              step2Done
                ? "text-[#D4D4D8]"
                : step2Active
                  ? "text-white"
                  : "text-[#52525B]"
            )}
          >
            {step2Done ? (
              <CheckCircle2 className="h-3.5 w-3.5 text-[#6EE7B7]" />
            ) : step2Active ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#818CF8]" />
            ) : (
              <span className="h-1.5 w-1.5 rounded-full bg-[#3F3F46]" />
            )}
            <span>Plan</span>
          </span>

          <span
            className={cn(
              "inline-flex items-center gap-1.5",
              step1Done ? "text-white" : "text-[#52525B]"
            )}
          >
            {step1Done ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#818CF8]" />
            ) : (
              <span className="h-1.5 w-1.5 rounded-full bg-[#3F3F46]" />
            )}
            <span>First Step</span>
          </span>
        </div>

        {roadmap && roadmap.steps.length > 0 && (
          <div className="space-y-1 border-t border-white/[0.06] pt-3">
            <p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-[#71717A]">
              Roadmap Preview
            </p>
            {roadmap.steps.map((s) => (
              <p key={s.stepNumber} className="truncate text-xs text-[#A1A1AA]">
                <span className="mr-2 font-mono text-[#71717A]">
                  {s.stepNumber}.
                </span>
                <MathText text={autoFormatMathText(s.title)} />
              </p>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function CleanBeatText({ text }: { text: string }) {
  const formatted = useMemo(() => autoFormatMathText(text), [text]);
  return <MathText text={formatted} />;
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
  const [labVisible, setLabVisible] = useState(true);

  const totalSteps = Math.max(
    plan.steps.length,
    roadmap?.steps.length ?? plan.steps.length
  );

  // =========================================================================
  // OVERVIEW MODE (Clean Minimal Grid)
  // =========================================================================
  if (viewMode === "overview") {
    return (
      <div className="crackly-dark-math mx-auto w-full max-w-4xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] pb-3">
          <div>
            <p className="text-[11px] uppercase tracking-[0.15em] text-[#8A8A93]">
              Lesson Overview
            </p>
            <h2 className="mt-1 text-xl font-semibold text-[#F4F4F0]">
              <MathText text={autoFormatMathText(plan.title)} />
            </h2>
          </div>
          <button
            type="button"
            onClick={onExitOverview}
            className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[#F4F4F0] px-4 text-xs font-semibold text-[#111113] transition hover:bg-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Stage</span>
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {Array.from({ length: totalSteps }, (_, idx) => {
            const loaded = plan.steps[idx];
            const outline = roadmap?.steps[idx];
            const isCurrent = !wrapupUnlocked && idx === activeStepIndex;
            return (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  onExitOverview();
                  onSelectStep(idx);
                }}
                className={cn(
                  "rounded-xl border p-4 text-left transition",
                  isCurrent
                    ? "border-[#818CF8]/45 bg-[#818CF8]/[0.08]"
                    : "border-white/[0.07] bg-[#161619] hover:border-white/20"
                )}
              >
                <p className="font-mono text-[11px] text-[#8A8A93]">
                  Step {idx + 1} / {totalSteps}
                </p>
                <p className="mt-1 text-sm font-semibold text-[#F4F4F0]">
                  <MathText
                    text={autoFormatMathText(
                      stripStepPrefix(
                        loaded?.title || outline?.title || `Section ${idx + 1}`
                      )
                    )}
                  />
                </p>
                <p className="mt-1.5 line-clamp-2 text-xs text-[#8A8A93]">
                  <MathText
                    text={autoFormatMathText(
                      loaded?.explanation || outline?.goal || plan.summary
                    )}
                  />
                </p>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // =========================================================================
  // CHECK & RECAP WRAP-UP STAGE
  // =========================================================================
  if (wrapupUnlocked) {
    const recapRows =
      plan.recapRows && plan.recapRows.length > 0
        ? plan.recapRows
        : plan.steps.map((s) => ({
            concept: stripStepPrefix(s.title),
            keyPoint: s.takeaway || s.explanation,
            formulaOrExample: s.highlightFormula ?? null,
          }));

    return (
      <div className="crackly-dark-math mx-auto w-full max-w-3xl space-y-6 pb-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] pb-3.5">
          <div>
            <p className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.15em] text-[#6EE7B7]">
              <Sparkles className="h-3.5 w-3.5" />
              <span>{ui.toQuizBtn}</span>
            </p>
            <h2 className="mt-1 text-xl font-semibold text-[#F4F4F0] sm:text-2xl">
              <MathText text={autoFormatMathText(plan.title)} />
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onReplayLesson}
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-white/[0.12] px-3.5 text-xs font-medium text-[#D4D4D8] hover:bg-white/[0.07] hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Replay</span>
            </button>
            <button
              type="button"
              onClick={onStartPracticeTest}
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#818CF8]/35 bg-[#818CF8]/15 px-3.5 text-xs font-medium text-[#C7D2FE] hover:bg-[#818CF8]/25"
            >
              <Trophy className="h-3.5 w-3.5" />
              <span>{ui.practiceTestBtn}</span>
            </button>
            <button
              type="button"
              onClick={onExportPdf}
              className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[#F4F4F0] px-4 text-xs font-semibold text-[#111113] hover:bg-white"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{ui.notesBtn}</span>
            </button>
          </div>
        </div>

        {wrapupLoading && plan.quickChecks.length === 0 ? (
          <div className="flex items-center gap-2.5 py-6 text-sm text-[#A1A1AA]">
            <Loader2 className="h-4 w-4 animate-spin text-[#818CF8]" />
            <span>Preparing check questions & recap...</span>
          </div>
        ) : (
          <>
            <FinalAnswerVerificationCard
              finalAnswer={plan.finalAnswer}
              verificationNote={plan.verificationNote}
              mathVerification={plan.mathVerification}
              fallbackBadge={ui.finalAnsBadge}
            />

            {plan.quickChecks.length > 0 && (
              <section className="space-y-4">
                <h3 className="text-[11px] font-semibold uppercase tracking-[0.15em] text-[#71717A]">
                  Quick Check
                </h3>
                {plan.quickChecks.map((qc, qIdx) => {
                  const chosen = quizAnswers[qIdx];
                  const answered = chosen !== undefined;
                  return (
                    <div
                      key={qIdx}
                      className="space-y-2.5 border-b border-white/[0.06] pb-4"
                    >
                      <p className="text-[14.5px] font-medium text-[#F4F4F0]">
                        {qIdx + 1}.{" "}
                        <MathText text={autoFormatMathText(qc.question)} />
                      </p>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {qc.options.map((opt, oIdx) => {
                          const isSelected = chosen === oIdx;
                          const isRight = qc.answerIndex === oIdx;
                          return (
                            <button
                              key={oIdx}
                              type="button"
                              onClick={() => onSelectQuizOption(qIdx, oIdx)}
                              className={cn(
                                "flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-left text-xs transition",
                                answered && isRight
                                  ? "border-[#6EE7B7]/45 bg-[#6EE7B7]/10 text-[#6EE7B7]"
                                  : answered && isSelected && !isRight
                                    ? "border-rose-400/45 bg-rose-500/10 text-rose-300"
                                    : "border-white/[0.08] bg-[#161619] text-[#D4D4D8] hover:border-white/20"
                              )}
                            >
                              <span className="min-w-0 flex-1">
                                <MathText text={autoFormatMathText(opt)} />
                              </span>
                              {answered && isRight && (
                                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#6EE7B7]" />
                              )}
                              {answered && isSelected && !isRight && (
                                <XCircle className="h-4 w-4 shrink-0 text-rose-400" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                      {answered && (
                        <p className="text-xs leading-relaxed text-[#A1A1AA]">
                          <MathText text={autoFormatMathText(qc.explanation)} />
                        </p>
                      )}
                    </div>
                  );
                })}
              </section>
            )}

            {recapRows.length > 0 && (
              <section className="space-y-2.5">
                <h3 className="text-[11px] font-semibold uppercase tracking-[0.15em] text-[#71717A]">
                  Recap Summary
                </h3>
                <div className="divide-y divide-white/[0.06] border-y border-white/[0.06]">
                  {recapRows.map((row, i) => (
                    <div
                      key={i}
                      className="grid grid-cols-1 gap-2 py-2.5 text-xs sm:grid-cols-[175px_1fr_auto]"
                    >
                      <span className="font-semibold text-[#F4F4F0]">
                        <MathText text={autoFormatMathText(row.concept)} />
                      </span>
                      <span className="text-[#A1A1AA]">
                        <MathText text={autoFormatMathText(row.keyPoint)} />
                      </span>
                      {row.formulaOrExample && (
                        <span className="font-mono text-[#C7D2FE]">
                          <MathText
                            text={autoFormatMathText(row.formulaOrExample)}
                          />
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}

            {plan.nextTopicSuggestion && (
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="text-xs text-[#8A8A93]">
                  Next topic:{" "}
                  <span className="font-medium text-[#F4F4F0]">
                    <MathText
                      text={autoFormatMathText(plan.nextTopicSuggestion)}
                    />
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onStartNextTopic(plan.nextTopicSuggestion!)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[#818CF8] px-4 text-xs font-semibold text-[#111113] hover:bg-[#939DFA]"
                >
                  <span>Start Next</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </>
        )}
      </div>
    );
  }

  // =========================================================================
  // LOCKED BORDERLESS MATTE STORYBOARD STAGE (SINGLE-SCREEN PROPORTIONS)
  // =========================================================================
  const step = plan.steps[activeStepIndex] ?? plan.steps[0];
  if (!step) return null;

  const beats = getStepBeats(step, language);
  const visibleCount = Math.max(
    1,
    Math.min(beats.length, Math.max(revealedBeatCount, activeBeatIndex + 1))
  );
  const visibleBeats = beats.slice(0, visibleCount);
  const isBreakdownOpen = Boolean(expandedBreakdowns[step.stepNumber]);

  const hasLabSupport =
    viewMode !== "focus" && canRenderInteractiveLab(plan, topicQuery);

  const showDiagramArea =
    viewMode !== "focus" &&
    !hasLabSupport &&
    (plan.needsDiagram || Boolean(diagramUrl) || diagramLoading);

  const cleanHeading =
    stripStepPrefix(step.boardHeading || step.title) ||
    step.boardHeading ||
    step.title;

  return (
    <article className="crackly-dark-math mx-auto w-full max-w-3xl space-y-4">
      {/* Compact Matte Concept Heading */}
      <header className="space-y-1">
        <div className="flex items-center justify-between gap-2 text-[11px] text-[#71717A]">
          <span className="font-mono">
            {activeStepIndex + 1} / {totalSteps}
          </span>
          <div className="flex items-center gap-3">
            {loadingStepNumber !== null && (
              <span className="inline-flex items-center gap-1 text-[#818CF8]">
                <Loader2 className="h-3 w-3 animate-spin" />
                <span>Preparing {loadingStepNumber}...</span>
              </span>
            )}
            {hasLabSupport && (
              <button
                type="button"
                onClick={() => setLabVisible((v) => !v)}
                className="inline-flex items-center gap-1 text-[#8A8A93] transition hover:text-white"
              >
                {labVisible ? (
                  <EyeOff className="h-3 w-3" />
                ) : (
                  <Eye className="h-3 w-3" />
                )}
                <span>{labVisible ? "Hide visual" : "Show visual"}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onTogglePlayPause}
              className="inline-flex items-center gap-1 text-[#A1A1AA] transition hover:text-white"
            >
              {voiceLoading ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : isSpeaking ? (
                <Pause className="h-3 w-3" />
              ) : (
                <Play className="h-3 w-3" />
              )}
              <span>{isSpeaking ? ui.stopVoice : ui.hearStep}</span>
            </button>
          </div>
        </div>

        <h1 className="text-xl font-semibold tracking-tight text-[#F4F4F0] sm:text-2xl">
          <MathText text={autoFormatMathText(cleanHeading)} />
        </h1>
      </header>

      {/* Borderless Interactive Visual & Question-Synced Hairline Sliders */}
      {hasLabSupport && labVisible && (
        <InteractiveLabStage
          plan={plan}
          stepNumber={step.stepNumber}
          stepHeading={step.boardHeading}
          topicQuery={topicQuery}
          diagramFocus={step.diagramFocus}
        />
      )}

      {/* Non-Blocking Bespoke Sketch Diagram (when needed) */}
      {showDiagramArea && (
        <section className="space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[11px] text-[#71717A]">
            <span>
              {plan.diagramTitle || "Visual Diagram"}
              {step.diagramFocus ? ` • ${step.diagramFocus}` : ""}
            </span>
            <div className="flex items-center gap-3">
              {diagramUrl && (
                <button
                  type="button"
                  onClick={onZoomDiagram}
                  className="inline-flex items-center gap-1 text-[#8A8A93] transition hover:text-white"
                >
                  <ZoomIn className="h-3 w-3" />
                  <span>Expand</span>
                </button>
              )}
              <button
                type="button"
                onClick={onRegenerateDiagram}
                className="inline-flex items-center gap-1 text-[#8A8A93] transition hover:text-white"
              >
                <RefreshCw className="h-3 w-3" />
                <span>Refresh</span>
              </button>
            </div>
          </div>

          {diagramLoading ? (
            <div className="flex h-36 items-center justify-center gap-2 rounded-xl border border-white/[0.06] bg-white/[0.02] text-xs text-[#71717A]">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#818CF8]" />
              <span>Sketching visual...</span>
            </div>
          ) : diagramUrl ? (
            <div className="overflow-hidden rounded-xl border border-white/[0.08] bg-[#F8FAFC] p-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={diagramUrl}
                alt={plan.diagramTitle || plan.title}
                className="mx-auto max-h-64 w-full object-contain sm:max-h-72"
              />
            </div>
          ) : diagramError ? (
            <p className="text-xs text-[#71717A]">{diagramError}</p>
          ) : null}
        </section>
      )}

      {/* Voice-Synced Line-by-Line Explanation (Borderless Matte Canvas) */}
      <section className="space-y-3 pt-1">
        <div className="space-y-2.5">
          <AnimatePresence initial={false}>
            {visibleBeats.map((beat, bIdx) => {
              const isCurrent = bIdx === activeBeatIndex;
              return (
                <motion.div
                  key={beat.beatId}
                  initial={{ opacity: 0, y: 5 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.22 }}
                  onClick={() => onPlayBeat(activeStepIndex, bIdx)}
                  className={cn(
                    "cursor-pointer text-[14.5px] leading-[1.68] transition-colors sm:text-[15px]",
                    isCurrent
                      ? "text-[#F4F4F0]"
                      : "text-[#8A8A93] hover:text-[#D4D4D8]"
                  )}
                >
                  <CleanBeatText text={beat.text} />
                  {beat.mathLatex && (
                    <div className="my-2.5 rounded-xl border border-white/[0.06] bg-white/[0.02] px-4 py-2">
                      <MathBlock latex={beat.mathLatex} />
                    </div>
                  )}
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>

        {/* Step Derivation Block (if not already rendered in a beat) */}
        {step.mathLatex &&
          !visibleBeats.some((b) => b.mathLatex === step.mathLatex) && (
            <div className="my-2.5 rounded-xl border border-white/[0.06] bg-white/[0.02] px-4 py-2">
              <MathBlock latex={step.mathLatex} />
            </div>
          )}

        {/* Quiet inline utility row */}
        <div className="flex flex-wrap items-center gap-4 pt-0.5 text-xs text-[#71717A]">
          {visibleCount < beats.length && (
            <button
              type="button"
              onClick={() => onRevealAllBeatsInStep(activeStepIndex)}
              className="text-[#A1A1AA] transition hover:text-white"
            >
              Reveal remaining {beats.length - visibleCount}{" "}
              {beats.length - visibleCount === 1 ? "line" : "lines"}
            </button>
          )}

          {(step.microBreakdown.length > 0 ||
            step.takeaway ||
            deepDetailMode) && (
            <button
              type="button"
              onClick={() => onToggleBreakdown(step.stepNumber)}
              className="inline-flex items-center gap-1.5 text-[#8A8A93] transition hover:text-white"
            >
              <Layers className="h-3.5 w-3.5 text-[#6EE7B7]" />
              <span>
                {isBreakdownOpen ? ui.hideBreakdown : ui.howHappened}
              </span>
              {isBreakdownOpen ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>
          )}
        </div>

        {isBreakdownOpen && (
          <div className="space-y-1.5 border-l border-white/[0.1] pl-3.5 text-xs leading-relaxed text-[#A1A1AA]">
            {step.microBreakdown.map((item, idx) => (
              <p key={idx}>
                <MathText text={autoFormatMathText(item)} />
              </p>
            ))}
            {step.takeaway && (
              <p className="flex items-start gap-1.5 pt-1 text-[#6EE7B7]">
                <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  <MathText text={autoFormatMathText(step.takeaway)} />
                </span>
              </p>
            )}
          </div>
        )}
      </section>

      {/* Clean Section Footer Navigation (Zero Dock Overlap) */}
      <footer className="flex items-center justify-between gap-3 border-t border-white/[0.06] pt-3.5">
        <button
          type="button"
          disabled={activeStepIndex <= 0 && unlockedStepCount <= 1}
          onClick={() => onSelectStep(Math.max(0, activeStepIndex - 1))}
          className="inline-flex h-8 items-center gap-1.5 rounded-full border border-white/[0.1] px-4 text-xs font-medium text-[#D4D4D8] transition hover:bg-white/[0.07] hover:text-white disabled:opacity-25"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Previous</span>
        </button>

        <span className="text-[11px] text-[#52525B]">
          {teacherName} • {visibleCount}/{beats.length}
        </span>

        {activeStepIndex + 1 < totalSteps ? (
          <button
            type="button"
            onClick={() => onSelectStep(activeStepIndex + 1)}
            className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[#F4F4F0] px-4 text-xs font-semibold text-[#111113] transition hover:bg-white"
          >
            <span>Next</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={onJumpToWrapup}
            className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[#6EE7B7] px-4 text-xs font-semibold text-[#111113] transition hover:opacity-90"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>{ui.toQuizBtn}</span>
          </button>
        )}
      </footer>
    </article>
  );
}