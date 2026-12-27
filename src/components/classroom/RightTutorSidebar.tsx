"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Camera,
  CheckCircle2,
  CornerDownRight,
  HelpCircle,
  Lightbulb,
  Loader2,
  MessageCircleQuestion,
  Mic,
  Send,
  Sparkles,
  Square,
  Trash2,
  X,
} from "lucide-react";
import { TeacherAvatar } from "@/components/avatar/TeacherAvatar";
import type { KeywordExplanationState } from "@/components/classroom/StepSmartTools";
import { MathText } from "@/components/math/MathText";
import type { StepDoubtItem } from "@/lib/lessonHistoryDb";
import { cn } from "@/lib/utils";
import type { TeacherId } from "@/types/curriculum";

export type TutorQuickAction =
  | "explain_step"
  | "explain_simpler"
  | "hint"
  | "check_answer";

export interface RightTutorSidebarProps {
  teacherId: TeacherId;
  teacherName: string;
  isSpeaking: boolean;
  stepNumber: number;
  stepTitle: string;
  keywords: string[];
  activeKeyword: KeywordExplanationState | null;
  doubts: StepDoubtItem[];
  loadingQuestion: string | null;
  whyThisStep?: string | null;
  realLifeExample?: string | null;
  draft: string;
  micListening: boolean;
  disabled?: boolean;
  onDraftChange: (value: string) => void;
  onSelectKeyword: (keyword: string) => void;
  onCloseKeyword: () => void;
  onAskQuestion: (question: string) => void;
  onQuickAction?: (action: TutorQuickAction, studentAttempt?: string) => void;
  onDeleteDoubt: (doubtId: string) => void;
  onToggleMic: () => void;
  onOpenPhotoScan: () => void;
  onSwitchTeacher: () => void;
  onCloseMobile?: () => void;
  className?: string;
}

const FOLLOW_UP_CHIPS = [
  "Give me another quick example",
  "Where do students usually make a mistake here?",
  "Ask me a 1-line check question",
] as const;

export function RightTutorSidebar({
  teacherId,
  teacherName,
  isSpeaking,
  stepNumber,
  stepTitle,
  keywords,
  activeKeyword,
  doubts,
  loadingQuestion,
  whyThisStep,
  realLifeExample,
  draft,
  micListening,
  disabled = false,
  onDraftChange,
  onSelectKeyword,
  onCloseKeyword,
  onAskQuestion,
  onQuickAction,
  onDeleteDoubt,
  onToggleMic,
  onOpenPhotoScan,
  onSwitchTeacher,
  onCloseMobile,
  className,
}: RightTutorSidebarProps) {
  const [checkAnswerMode, setCheckAnswerMode] = useState(false);
  const threadEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  const isBusy = disabled || Boolean(loadingQuestion);

  useEffect(() => {
    setCheckAnswerMode(false);
  }, [stepNumber]);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [doubts.length, loadingQuestion, activeKeyword?.keyword]);

  const triggerAction = (action: TutorQuickAction) => {
    if (isBusy) return;

    if (action === "check_answer") {
      setCheckAnswerMode(true);
      window.setTimeout(() => inputRef.current?.focus(), 40);
      return;
    }

    setCheckAnswerMode(false);
    if (onQuickAction) {
      onQuickAction(action);
      return;
    }

    if (action === "explain_step") {
      onAskQuestion(
        `Explain Section ${stepNumber} ("${stepTitle}") step by step with intuition.`
      );
    } else if (action === "explain_simpler") {
      onAskQuestion(
        `Explain Section ${stepNumber} in much simpler words with an everyday example.`
      );
    } else if (action === "hint") {
      onAskQuestion(
        `Give me a small hint for Section ${stepNumber} without revealing the full answer.`
      );
    }
  };

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const clean = draft.trim();
    if (!clean || isBusy) return;

    if (checkAnswerMode) {
      setCheckAnswerMode(false);
      onDraftChange("");
      if (onQuickAction) {
        onQuickAction("check_answer", clean);
      } else {
        onAskQuestion(
          `Check my answer for Section ${stepNumber}: "${clean}". Tell me if it is right, and if wrong, point out the exact mistake.`
        );
      }
      return;
    }

    onDraftChange("");
    onAskQuestion(clean);
  };

  return (
    <aside
      className={cn(
        "crackly-dark-math flex h-full flex-col bg-[#090E1A] text-slate-100",
        className
      )}
    >
      {/* Persistent AI Teacher Header */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 px-4 py-3.5">
        <button
          type="button"
          onClick={onSwitchTeacher}
          className="flex min-w-0 items-center gap-2.5 rounded-xl py-0.5 pr-2 text-left transition hover:bg-slate-800/50"
          title="Switch AI Teacher"
        >
          <TeacherAvatar
            teacherId={teacherId}
            size="sm"
            isSpeaking={isSpeaking}
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h2 className="truncate text-sm font-bold text-white">
                {teacherName}
              </h2>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[9.5px] font-semibold text-emerald-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                Live
              </span>
            </div>
            <p className="mt-0.5 truncate text-[11px] text-slate-400">
              Section {stepNumber}: {stepTitle}
            </p>
          </div>
        </button>

        {onCloseMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-800 hover:text-white"
            aria-label="Close AI Teacher panel"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* 4 Context-Aware Tutor Actions */}
      <div className="border-b border-slate-800/70 bg-[#0B1120] px-3.5 py-3">
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            disabled={isBusy}
            onClick={() => triggerAction("explain_step")}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-[#0F172A] px-2.5 py-2 text-left text-[11.5px] font-medium text-slate-200 transition hover:border-cyan-400/40 hover:bg-slate-800/80 hover:text-white disabled:opacity-45"
          >
            <MessageCircleQuestion className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
            <span className="truncate">Explain step</span>
          </button>

          <button
            type="button"
            disabled={isBusy}
            onClick={() => triggerAction("explain_simpler")}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-[#0F172A] px-2.5 py-2 text-left text-[11.5px] font-medium text-slate-200 transition hover:border-indigo-400/40 hover:bg-slate-800/80 hover:text-white disabled:opacity-45"
          >
            <HelpCircle className="h-3.5 w-3.5 shrink-0 text-indigo-400" />
            <span className="truncate">Explain simply</span>
          </button>

          <button
            type="button"
            disabled={isBusy}
            onClick={() => triggerAction("hint")}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-[#0F172A] px-2.5 py-2 text-left text-[11.5px] font-medium text-slate-200 transition hover:border-sky-400/40 hover:bg-slate-800/80 hover:text-white disabled:opacity-45"
          >
            <Lightbulb className="h-3.5 w-3.5 shrink-0 text-sky-300" />
            <span className="truncate">Give a hint</span>
          </button>

          <button
            type="button"
            disabled={isBusy}
            onClick={() => triggerAction("check_answer")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-left text-[11.5px] font-medium transition disabled:opacity-45",
              checkAnswerMode
                ? "border-emerald-400/60 bg-emerald-500/20 text-emerald-200"
                : "border-slate-800 bg-[#0F172A] text-slate-200 hover:border-emerald-400/40 hover:bg-slate-800/80 hover:text-white"
            )}
          >
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
            <span className="truncate">Check my answer</span>
          </button>
        </div>
      </div>

      {/* Scrollable Terms + Live Context-Aware Thread */}
      <div className="no-scrollbar flex-1 space-y-4 overflow-y-auto px-3.5 py-4">
        {/* Tap-to-Explain Key Terms */}
        {keywords.length > 0 && (
          <div className="space-y-2">
            <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-slate-400">
              Key Terms in Section {stepNumber}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {keywords.slice(0, 6).map((kw) => {
                const isSelected = activeKeyword?.keyword === kw;
                return (
                  <button
                    key={kw}
                    type="button"
                    onClick={() => onSelectKeyword(kw)}
                    className={cn(
                      "rounded-lg px-2.5 py-1 text-[11px] font-medium transition",
                      isSelected
                        ? "bg-cyan-400 font-semibold text-slate-950"
                        : "bg-slate-800/80 text-slate-300 hover:bg-slate-700 hover:text-white"
                    )}
                  >
                    {kw}
                  </button>
                );
              })}
            </div>

            <AnimatePresence>
              {activeKeyword && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  className="rounded-xl border border-cyan-500/35 bg-cyan-500/[0.08] p-3 text-xs leading-relaxed text-slate-100"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-cyan-300">
                      {activeKeyword.keyword}
                    </span>
                    <button
                      type="button"
                      onClick={onCloseKeyword}
                      className="text-slate-400 hover:text-white"
                      aria-label="Close term explanation"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  {activeKeyword.loading ? (
                    <div className="mt-2 flex items-center gap-2 text-slate-300">
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-cyan-400" />
                      <span>Explaining term...</span>
                    </div>
                  ) : activeKeyword.error ? (
                    <p className="mt-1.5 text-rose-300">{activeKeyword.error}</p>
                  ) : (
                    <>
                      {activeKeyword.answer && (
                        <p className="mt-1.5">
                          <MathText text={activeKeyword.answer} />
                        </p>
                      )}
                      {activeKeyword.quickTip && (
                        <p className="mt-2 border-t border-slate-700/70 pt-1.5 text-[11px] text-cyan-200">
                          <strong className="mr-1">Tip:</strong>
                          <MathText text={activeKeyword.quickTip} />
                        </p>
                      )}
                    </>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}

        {/* Initial Teacher Prompt Card (when thread is empty) */}
        {doubts.length === 0 && !loadingQuestion && (
          <div className="space-y-2.5 rounded-2xl border border-slate-800/90 bg-[#0D1424] p-3.5 text-xs leading-relaxed text-slate-300">
            <div className="flex items-center gap-1.5 font-semibold text-cyan-300">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Interactive Tutor • Section {stepNumber}</span>
            </div>
            <p className="text-slate-300">
              Koi bhi formula, step, ya concept samajh na aaye toh yahin poochho
              — ya <strong className="text-emerald-300">Check my answer</strong>{" "}
              dabakar apna khud ka solution verify karwao.
            </p>
            {whyThisStep && (
              <p className="border-t border-slate-800 pt-2 text-[11.5px] text-slate-300">
                <strong className="text-indigo-300">Focus: </strong>
                <MathText text={whyThisStep} />
              </p>
            )}
            {realLifeExample && (
              <p className="flex items-start gap-1.5 text-[11.5px] text-cyan-100/90">
                <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan-400" />
                <span>
                  <MathText text={realLifeExample} />
                </span>
              </p>
            )}
          </div>
        )}

        {/* Live Q&A Conversation Thread */}
        {doubts.length > 0 && (
          <div className="space-y-3">
            {doubts.map((item) => (
              <div key={item.id} className="space-y-2">
                {/* Student Message */}
                <div className="flex justify-end">
                  <div className="max-w-[88%] rounded-2xl rounded-br-sm bg-indigo-500/25 px-3.5 py-2 text-xs leading-relaxed text-white ring-1 ring-indigo-400/35">
                    <MathText text={item.question} />
                  </div>
                </div>

                {/* AI Teacher Response */}
                <div className="group relative rounded-2xl rounded-tl-sm border border-slate-800 bg-[#0D1424] p-3 text-xs leading-relaxed text-slate-200">
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <span className="text-[10.5px] font-semibold text-cyan-300">
                      {teacherName}
                    </span>
                    <button
                      type="button"
                      onClick={() => onDeleteDoubt(item.id)}
                      className="text-slate-500 opacity-0 transition hover:text-rose-300 group-hover:opacity-100"
                      title="Delete message"
                      aria-label="Delete message"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>

                  <div>
                    <MathText text={item.answer} />
                  </div>

                  {item.quickTip && (
                    <div className="mt-2 flex items-start gap-1.5 rounded-lg border border-cyan-500/20 bg-cyan-500/[0.08] px-2.5 py-1.5 text-[11px] text-cyan-100">
                      <Lightbulb className="mt-0.5 h-3 w-3 shrink-0 text-cyan-400" />
                      <span>
                        <MathText text={item.quickTip} />
                      </span>
                    </div>
                  )}
                </div>
              </div>
            ))}

            {/* Quick Follow-Up Suggestions */}
            {!loadingQuestion && (
              <div className="space-y-1.5 pt-1">
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                  Follow-up
                </p>
                <div className="flex flex-col gap-1">
                  {FOLLOW_UP_CHIPS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      disabled={isBusy}
                      onClick={() => onAskQuestion(prompt)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800/80 bg-[#0C1322] px-2.5 py-1.5 text-left text-[11px] text-slate-300 transition hover:border-cyan-400/35 hover:text-cyan-200"
                    >
                      <CornerDownRight className="h-3 w-3 shrink-0 text-cyan-400" />
                      <span className="truncate">{prompt}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Thinking State */}
        {loadingQuestion && (
          <div className="space-y-2">
            <div className="flex justify-end">
              <div className="max-w-[88%] rounded-2xl rounded-br-sm bg-indigo-500/25 px-3.5 py-2 text-xs text-white">
                {loadingQuestion}
              </div>
            </div>
            <div className="flex items-center gap-2 rounded-2xl rounded-tl-sm border border-slate-800 bg-[#0D1424] px-3.5 py-2.5 text-xs text-slate-300">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-cyan-400" />
              <span>{teacherName} is preparing an answer...</span>
            </div>
          </div>
        )}

        <div ref={threadEndRef} />
      </div>

      {/* Persistent Sticky Composer */}
      <div className="border-t border-slate-800/80 bg-[#070B14] p-3">
        {checkAnswerMode && (
          <div className="mb-2 flex items-center justify-between gap-2 rounded-lg border border-emerald-500/35 bg-emerald-500/12 px-2.5 py-1.5 text-[11px] text-emerald-200">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
              <span>Write your answer or step to evaluate</span>
            </span>
            <button
              type="button"
              onClick={() => setCheckAnswerMode(false)}
              className="text-emerald-200/80 hover:text-white"
              aria-label="Cancel answer check mode"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          className={cn(
            "rounded-2xl border bg-[#0D1424] p-2 transition",
            micListening
              ? "border-rose-500/70"
              : checkAnswerMode
                ? "border-emerald-400/60"
                : "border-slate-800 focus-within:border-cyan-400/60"
          )}
        >
          <textarea
            ref={inputRef}
            rows={2}
            value={draft}
            disabled={isBusy}
            onChange={(e) => onDraftChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                handleSubmit();
              }
            }}
            placeholder={
              micListening
                ? "Listening... speak your question"
                : checkAnswerMode
                  ? "Type your answer here..."
                  : `Ask ${teacherName} about Section ${stepNumber}...`
            }
            className="max-h-28 w-full resize-none bg-transparent px-1.5 py-1 text-xs leading-relaxed text-white placeholder:text-slate-500 focus:outline-none disabled:opacity-50"
          />

          <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-slate-800/80 pt-1.5">
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={isBusy}
                onClick={onToggleMic}
                title="Ask by voice"
                aria-label="Ask by voice"
                className={cn(
                  "inline-flex h-7 w-7 items-center justify-center rounded-lg transition",
                  micListening
                    ? "animate-pulse bg-rose-500 text-white"
                    : "text-slate-400 hover:bg-slate-800 hover:text-white"
                )}
              >
                {micListening ? (
                  <Square className="h-3 w-3 fill-current" />
                ) : (
                  <Mic className="h-3.5 w-3.5" />
                )}
              </button>

              <button
                type="button"
                disabled={isBusy}
                onClick={onOpenPhotoScan}
                title="Scan question photo"
                aria-label="Scan question photo"
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-800 hover:text-white"
              >
                <Camera className="h-3.5 w-3.5" />
              </button>
            </div>

            <button
              type="submit"
              disabled={!draft.trim() || isBusy}
              className={cn(
                "inline-flex h-7 items-center gap-1 rounded-lg px-3 text-[11px] font-bold transition",
                draft.trim() && !isBusy
                  ? checkAnswerMode
                    ? "bg-emerald-400 text-slate-950 hover:bg-emerald-300"
                    : "bg-cyan-400 text-slate-950 hover:bg-cyan-300"
                  : "cursor-not-allowed bg-slate-800 text-slate-500"
              )}
            >
              {loadingQuestion ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Send className="h-3 w-3" />
              )}
              <span>{checkAnswerMode ? "Check" : "Ask"}</span>
            </button>
          </div>
        </form>
      </div>
    </aside>
  );
}