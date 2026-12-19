"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  CheckCircle2,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { TeacherAvatar } from "@/components/avatar/TeacherAvatar";
import { DiagramStage } from "@/components/classroom/DiagramStage";
import {
  ExamPriorityBadge,
  inferStepPriorityTag,
} from "@/components/classroom/NotesDrawer";
import { MathBlock, MathText } from "@/components/math/MathText";
import { VisualStage } from "@/components/visuals/VisualStage";
import {
  DEMO_CLASS_GROUPS,
  SUBJECT_DEMOS,
  type DemoClassGroup,
  type SubjectDemoItem,
} from "@/data/demoLessons";
import { cn } from "@/lib/utils";
import { useAppStore } from "@/store/useAppStore";
import type { TeacherProfile } from "@/types/curriculum";
import type { DiagramApiResponse } from "@/types/lesson";

interface DiagramCacheEntry {
  url: string | null;
  loading: boolean;
  error: string | null;
}

const STEP_DURATION_MS = 4500;

export function MagicDemoModal({
  open,
  teacher,
  onClose,
  onPickClass,
}: {
  open: boolean;
  teacher: TeacherProfile;
  onClose: () => void;
  onPickClass: () => void;
}) {
  const router = useRouter();
  const {
    ensureGuestId,
    setClassBand,
    setSelectedClass,
    setSelectedStream,
    setSelectedSubject,
  } = useAppStore();

  const [classGroup, setClassGroup] = useState<DemoClassGroup>("9-10");
  const [selectedId, setSelectedId] = useState<string>("demo_biology");
  const [revealedCount, setRevealedCount] = useState(1);
  const [playing, setPlaying] = useState(true);
  const [voiceOn, setVoiceOn] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [diagramCache, setDiagramCache] = useState<
    Record<string, DiagramCacheEntry>
  >({});
  const [zoomUrl, setZoomUrl] = useState<string | null>(null);

  const fetchedIdsRef = useRef<Set<string>>(new Set());
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioBlobCacheRef = useRef<Record<string, string>>({});
  const speakReqIdRef = useRef(0);
  const advanceTimerRef = useRef<number | null>(null);

  const groupDemos = SUBJECT_DEMOS.filter(
    (item) => item.demoGroup === classGroup
  );
  const demo: SubjectDemoItem =
    groupDemos.find((item) => item.id === selectedId) ??
    groupDemos[0] ??
    SUBJECT_DEMOS[0];
  const { plan } = demo;
  const totalSteps = plan.steps.length;
  const activeStepIdx = Math.min(revealedCount - 1, Math.max(0, totalSteps - 1));
  const activeStep = plan.steps[activeStepIdx] ?? plan.steps[0];

  const clearTimers = useCallback(() => {
    if (advanceTimerRef.current !== null) {
      window.clearTimeout(advanceTimerRef.current);
      advanceTimerRef.current = null;
    }
  }, []);

  const stopVoice = useCallback(() => {
    clearTimers();
    speakReqIdRef.current += 1;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  }, [clearTimers]);

  // Clean up audio on unmount
  useEffect(() => {
    const blobs = audioBlobCacheRef.current;
    return () => {
      stopVoice();
      Object.values(blobs).forEach((url) => URL.revokeObjectURL(url));
    };
  }, [stopVoice]);

  // Reset when closed
  useEffect(() => {
    if (!open) {
      stopVoice();
      setVoiceOn(false);
      setZoomUrl(null);
      return;
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (zoomUrl) setZoomUrl(null);
        else onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose, stopVoice, zoomUrl]);

  // Keep selectedId synced when switching class groups
  const handleSelectGroup = (group: DemoClassGroup) => {
    stopVoice();
    setClassGroup(group);
    const first = SUBJECT_DEMOS.find((item) => item.demoGroup === group);
    if (first) setSelectedId(first.id);
    setRevealedCount(1);
    setPlaying(true);
  };

  const handleSelectDemo = (id: string) => {
    stopVoice();
    setSelectedId(id);
    setRevealedCount(1);
    setPlaying(true);
  };

  // Fetch real 2D diagram from /api/diagram for Biology / EVS / Science demos
  const loadDemoDiagram = useCallback(
    async (target: SubjectDemoItem, force = false) => {
      if (!target.plan.needsDiagram) return;
      if (!force && fetchedIdsRef.current.has(target.id)) return;
      fetchedIdsRef.current.add(target.id);

      setDiagramCache((prev) => ({
        ...prev,
        [target.id]: { url: prev[target.id]?.url ?? null, loading: true, error: null },
      }));

      try {
        const res = await fetch("/api/diagram", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            topic: target.plan.title,
            subject: target.plan.subject,
            classLevel: target.plan.classLevel,
            diagramTitle: target.plan.diagramTitle,
            diagramSearchQuery: target.plan.diagramSearchQuery,
            diagramPrompt: target.plan.diagramPrompt,
            labels: target.plan.diagramLabels.map((l) => l.name),
          }),
        });
        const data = (await res.json()) as DiagramApiResponse;
        if (!res.ok || !data.ok) {
          setDiagramCache((prev) => ({
            ...prev,
            [target.id]: {
              url: null,
              loading: false,
              error: !data.ok ? data.message : "Diagram load nahi hua.",
            },
          }));
          return;
        }
        setDiagramCache((prev) => ({
          ...prev,
          [target.id]: {
            url: data.imageDataUrl,
            loading: false,
            error: null,
          },
        }));
      } catch {
        setDiagramCache((prev) => ({
          ...prev,
          [target.id]: {
            url: null,
            loading: false,
            error: "Diagram load nahi hua.",
          },
        }));
      }
    },
    []
  );

  useEffect(() => {
    if (!open || !demo.plan.needsDiagram) return;
    void loadDemoDiagram(demo);
  }, [open, demo, loadDemoDiagram]);

  // Smooth auto-advance (ONLY when voice is OFF — when voice is ON, audio end triggers advance so it never cuts off)
  useEffect(() => {
    clearTimers();
    if (!open || !playing || voiceOn) return;
    if (revealedCount >= totalSteps) return;

    advanceTimerRef.current = window.setTimeout(() => {
      setRevealedCount((prev) => Math.min(totalSteps, prev + 1));
    }, STEP_DURATION_MS);

    return clearTimers;
  }, [open, playing, voiceOn, revealedCount, totalSteps, clearTimers]);

  // Voice-synced narration using real /api/speak with browser fallback (advances cleanly after speaking ends)
  useEffect(() => {
    if (!open || !voiceOn || !activeStep) {
      stopVoice();
      return;
    }

    stopVoice();
    const myId = speakReqIdRef.current;
    const text = activeStep.voiceScript || activeStep.speech;
    const cacheKey = `${demo.id}-${activeStep.stepNumber}-${teacher.id}`;

    const scheduleNextAfterSpeech = () => {
      if (myId !== speakReqIdRef.current) return;
      if (playing && revealedCount < totalSteps) {
        advanceTimerRef.current = window.setTimeout(() => {
          setRevealedCount((prev) => Math.min(totalSteps, prev + 1));
        }, 850);
      }
    };

    const playFallback = () => {
      if (myId !== speakReqIdRef.current) return;
      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        scheduleNextAfterSpeech();
        return;
      }
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(activeStep.speech);
      u.lang = "hi-IN";
      u.rate = teacher.id === "aarav" ? 0.96 : 1.02;
      u.onstart = () => setIsSpeaking(true);
      u.onend = () => {
        setIsSpeaking(false);
        scheduleNextAfterSpeech();
      };
      u.onerror = () => {
        setIsSpeaking(false);
      };
      window.speechSynthesis.speak(u);
    };

    const playBlobUrl = async (url: string) => {
      if (myId !== speakReqIdRef.current) return;
      const audio = audioRef.current ?? new Audio();
      audioRef.current = audio;
      audio.src = url;
      audio.onplay = () => setIsSpeaking(true);
      audio.onended = () => {
        setIsSpeaking(false);
        scheduleNextAfterSpeech();
      };
      audio.onerror = () => {
        setIsSpeaking(false);
        playFallback();
      };
      try {
        await audio.play();
      } catch {
        setIsSpeaking(false);
        playFallback();
      }
    };

    const run = async () => {
      const cached = audioBlobCacheRef.current[cacheKey];
      if (cached) {
        await playBlobUrl(cached);
        return;
      }
      try {
        const res = await fetch("/api/speak", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text,
            teacherId: teacher.id,
            language: "hinglish",
          }),
        });
        if (myId !== speakReqIdRef.current) return;
        if (!res.ok) {
          playFallback();
          return;
        }
        const blob = await res.blob();
        if (myId !== speakReqIdRef.current) return;
        const url = URL.createObjectURL(blob);
        audioBlobCacheRef.current[cacheKey] = url;
        await playBlobUrl(url);
      } catch {
        if (myId === speakReqIdRef.current) playFallback();
      }
    };

    void run();
  }, [
    open,
    voiceOn,
    activeStep,
    demo.id,
    teacher.id,
    playing,
    revealedCount,
    totalSteps,
    stopVoice,
  ]);

  const handleLaunchInClassroom = () => {
    stopVoice();
    ensureGuestId();
    setClassBand(demo.classBand);
    setSelectedClass(demo.classLevel);
    if (demo.classBand === "class-11-12" && demo.stream) {
      setSelectedStream(demo.stream);
    }
    setSelectedSubject(demo.subject);

    if (typeof window !== "undefined") {
      window.sessionStorage.setItem("crackly:pending_demo_id", demo.id);
    }

    onClose();
    const sessionId = `s_${Date.now().toString(36)}`;
    router.push(`/classroom/${sessionId}`);
  };

  const diagEntry = diagramCache[demo.id] ?? {
    url: null,
    loading: plan.needsDiagram,
    error: null,
  };

  const hasLeftVisual =
    Boolean(plan.visualSpec) ||
    plan.needsDiagram ||
    plan.examNotes.comparisonRows.length > 0;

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
            className="flex max-h-[92dvh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl border-2 border-ink bg-paper shadow-[6px_6px_0px_#1A1A1A]"
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.2 }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Top Bar: Class 1–12 Switcher + Voice + Close */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-paper-line bg-white px-4 py-3 sm:px-6">
              <div className="flex items-center gap-1 rounded-full border border-paper-line bg-paper p-1">
                {DEMO_CLASS_GROUPS.map((grp) => (
                  <button
                    key={grp.id}
                    type="button"
                    onClick={() => handleSelectGroup(grp.id)}
                    className={cn(
                      "whitespace-nowrap rounded-full px-3 py-1 text-xs font-extrabold transition",
                      classGroup === grp.id
                        ? "bg-ink text-paper"
                        : "text-ink-muted hover:text-ink"
                    )}
                  >
                    {grp.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (voiceOn) {
                      stopVoice();
                      setVoiceOn(false);
                    } else {
                      setVoiceOn(true);
                      setPlaying(true);
                    }
                  }}
                  className={cn(
                    "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-bold transition",
                    voiceOn
                      ? "border-ink bg-highlight text-ink"
                      : "border-paper-line bg-paper text-ink-muted hover:border-ink hover:text-ink"
                  )}
                >
                  {voiceOn ? (
                    <Volume2 className="h-3.5 w-3.5" />
                  ) : (
                    <VolumeX className="h-3.5 w-3.5" />
                  )}
                  <span>{voiceOn ? "Voice On" : "Voice Off"}</span>
                </button>

                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-paper-line bg-paper text-ink hover:border-ink"
                  aria-label="Close"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Subject Tabs for Selected Class Group */}
            <div className="flex items-center justify-between gap-3 border-b border-paper-line bg-paper px-4 py-2.5 sm:px-6">
              <div className="flex items-center gap-1.5 overflow-x-auto">
                {groupDemos.map((item) => {
                  const active = item.id === demo.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectDemo(item.id)}
                      className={cn(
                        "shrink-0 rounded-full px-3.5 py-1.5 text-xs font-extrabold transition",
                        active
                          ? "border border-ink bg-highlight text-ink"
                          : "border border-paper-line bg-white text-ink-muted hover:border-ink hover:text-ink"
                      )}
                    >
                      {item.subjectLabel}
                    </button>
                  );
                })}
              </div>

              {/* Live Playback Controls */}
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    if (revealedCount >= totalSteps && !playing) {
                      setRevealedCount(1);
                      setPlaying(true);
                    } else {
                      setPlaying((p) => !p);
                    }
                  }}
                  className="inline-flex h-7 items-center gap-1 rounded-full border border-paper-line bg-white px-2.5 text-[11px] font-bold text-ink hover:border-ink"
                >
                  {playing && revealedCount < totalSteps ? (
                    <Pause className="h-3 w-3" />
                  ) : (
                    <Play className="h-3 w-3" />
                  )}
                  <span>
                    {playing && revealedCount < totalSteps ? "Pause" : "Replay"}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    stopVoice();
                    setRevealedCount(1);
                    setPlaying(true);
                  }}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-paper-line bg-white text-ink-muted hover:border-ink hover:text-ink"
                  aria-label="Restart"
                >
                  <RotateCcw className="h-3 w-3" />
                </button>
              </div>
            </div>

            {/* Smooth Demo Progress Line */}
            <div className="h-1 w-full bg-paper-line/60">
              <motion.div
                className="h-full bg-ink"
                animate={{
                  width: `${Math.round((revealedCount / Math.max(1, totalSteps)) * 100)}%`,
                }}
                transition={{ duration: 0.35 }}
              />
            </div>

            {/* Live Stage Body */}
            <div
              className={cn(
                "grid flex-1 gap-5 overflow-y-auto p-4 sm:p-6",
                hasLeftVisual && "lg:grid-cols-[1.15fr_1fr] lg:items-start"
              )}
            >
              {/* LEFT: Real 2D Diagram OR Live Interactive Graph/Sim OR Comparison Table */}
              {hasLeftVisual && (
                <div className="min-w-0">
                  {plan.needsDiagram ? (
                    <DiagramStage
                      title={plan.diagramTitle || plan.title}
                      imageUrl={diagEntry.url}
                      loading={diagEntry.loading}
                      error={diagEntry.error}
                      labels={plan.diagramLabels}
                      activeFocus={activeStep?.diagramFocus}
                      onRegenerate={() => void loadDemoDiagram(demo, true)}
                      onZoom={() => {
                        if (diagEntry.url) setZoomUrl(diagEntry.url);
                      }}
                    />
                  ) : plan.visualSpec ? (
                    <div className="overflow-hidden rounded-2xl border border-paper-line bg-white">
                      <VisualStage
                        spec={plan.visualSpec}
                        activeStepIndex={activeStepIdx}
                      />
                    </div>
                  ) : (
                    <div className="overflow-hidden rounded-2xl border border-paper-line bg-white p-4">
                      <p className="mb-3 text-xs font-black text-ink">
                        {plan.examNotes.comparisonTitle || demo.headline}
                      </p>
                      <div className="overflow-x-auto">
                        <table className="w-full border-collapse text-left text-xs">
                          <thead>
                            <tr className="border-b border-paper-line bg-[#FAF9F6]">
                              {plan.examNotes.comparisonHeaders.map((h) => (
                                <th
                                  key={h}
                                  className="px-3 py-2 font-extrabold text-ink"
                                >
                                  {h}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-paper-line/70">
                            {plan.examNotes.comparisonRows.map((row, ri) => (
                              <tr key={ri}>
                                {row.map((cell, ci) => (
                                  <td
                                    key={ci}
                                    className={cn(
                                      "px-3 py-2 align-top text-ink/90",
                                      ci === 0 && "font-bold text-ink"
                                    )}
                                  >
                                    <MathText text={cell} />
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* RIGHT: Live Animated Whiteboard Feed */}
              <div className="flex min-w-0 flex-col gap-3">
                {/* Header + Teacher Strip */}
                <div className="flex items-center justify-between gap-3 rounded-2xl border border-paper-line bg-white px-4 py-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <TeacherAvatar
                      teacherId={teacher.id}
                      size="sm"
                      isSpeaking={isSpeaking}
                    />
                    <div className="min-w-0">
                      <span className="block text-[10.5px] font-extrabold uppercase tracking-wider text-accent">
                        {demo.classTag}
                      </span>
                      <h3 className="truncate text-sm font-black text-ink">
                        {demo.headline}
                      </h3>
                    </div>
                  </div>
                  <span className="shrink-0 font-mono text-[11px] font-bold text-ink-muted">
                    {revealedCount}/{totalSteps}
                  </span>
                </div>

                {/* Problem Statement if Problem Mode */}
                {plan.problemStatement && (
                  <div className="rounded-2xl border border-paper-line bg-[#FAF9F6] px-4 py-3 text-sm font-bold text-ink">
                    <MathText text={plan.problemStatement} />
                  </div>
                )}

                {/* Animated Steps Writing Onto Board */}
                <div className="space-y-3">
                  {plan.steps.slice(0, revealedCount).map((step, idx) => {
                    const isLatest = idx === activeStepIdx;
                    return (
                      <motion.div
                        key={`${demo.id}-step-${step.stepNumber}`}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.25 }}
                        onClick={() => {
                          setPlaying(false);
                          setRevealedCount(idx + 1);
                        }}
                        className={cn(
                          "cursor-pointer rounded-2xl border p-4 transition",
                          isLatest
                            ? "border-2 border-ink bg-white shadow-[3px_3px_0px_#E5E2D9]"
                            : "border-paper-line bg-white/85"
                        )}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span
                              className={cn(
                                "inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-black",
                                isLatest
                                  ? "bg-ink text-paper"
                                  : "bg-paper-line text-ink"
                              )}
                            >
                              {step.stepNumber}
                            </span>
                            <h4 className="text-xs font-black text-ink sm:text-sm">
                              <MathText text={step.boardHeading} />
                            </h4>
                          </div>
                          <ExamPriorityBadge
                            tag={inferStepPriorityTag(step, plan)}
                            classLevel={plan.classLevel}
                            subject={plan.subject}
                          />
                        </div>

                        <p className="mt-2 text-xs leading-relaxed text-ink/90">
                          <MathText text={step.explanation} />
                        </p>

                        {step.mathLatex ? (
                          <div className="mt-2.5 rounded-xl border border-paper-line bg-[#FAF9F6] px-3 py-2">
                            <MathBlock latex={step.mathLatex} />
                          </div>
                        ) : step.boardLines.length > 0 ? (
                          <ul className="mt-2.5 space-y-1 text-xs text-ink">
                            {step.boardLines.map((line, li) => (
                              <li key={li} className="flex items-start gap-2">
                                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                                <span>
                                  <MathText text={line} />
                                </span>
                              </li>
                            ))}
                          </ul>
                        ) : null}
                      </motion.div>
                    );
                  })}

                  {/* Final Verified Answer Reveal */}
                  {revealedCount >= totalSteps && plan.finalAnswer && (
                    <motion.div
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="rounded-2xl border border-emerald-300 bg-emerald-50 p-3.5"
                    >
                      <p className="flex items-center gap-1.5 text-xs font-black text-emerald-950">
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                        <MathText text={plan.finalAnswer} />
                      </p>
                      {plan.verificationNote && (
                        <p className="mt-1.5 flex items-start gap-1.5 text-[11.5px] text-emerald-900">
                          <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                          <span>
                            <MathText text={plan.verificationNote} />
                          </span>
                        </p>
                      )}
                    </motion.div>
                  )}
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-paper-line bg-white px-4 py-3 sm:px-6">
              <button
                type="button"
                onClick={() => {
                  stopVoice();
                  onClose();
                  onPickClass();
                }}
                className="h-10 rounded-xl border border-paper-line bg-paper px-4 text-xs font-bold text-ink hover:border-ink sm:text-sm"
              >
                Apni Class Chuno
              </button>

              <button
                type="button"
                onClick={handleLaunchInClassroom}
                className="inline-flex h-10 items-center gap-2 rounded-2xl bg-ink px-5 text-xs font-extrabold text-paper hover:bg-ink/90 sm:text-sm"
              >
                <span>Classroom Me Live Kholo</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </motion.div>

          {/* Fullscreen Diagram Zoom */}
          {zoomUrl && (
            <div
              className="fixed inset-0 z-60 flex items-center justify-center bg-ink/80 p-4"
              onClick={() => setZoomUrl(null)}
            >
              <div
                className="relative max-h-[90dvh] max-w-4xl rounded-3xl bg-white p-4"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  onClick={() => setZoomUrl(null)}
                  className="absolute right-3 top-3 inline-flex h-8 w-8 items-center justify-center rounded-full border border-paper-line bg-white text-ink"
                  aria-label="Close zoom"
                >
                  <X className="h-4 w-4" />
                </button>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={zoomUrl}
                  alt={plan.diagramTitle || plan.title}
                  className="max-h-[82dvh] w-full rounded-xl object-contain"
                />
              </div>
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}