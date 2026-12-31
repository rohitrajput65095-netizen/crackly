"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Calendar,
  CalendarClock,
  CheckCircle2,
  Circle,
  Clock,
  Play,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { getNcertChapters, getSubjectsForClass } from "@/data/ncertChapters";
import {
  DAYS_OF_WEEK,
  addCustomSlot,
  clearTimetable,
  deleteSlot,
  formatTime12h,
  generateSmartTimetable,
  getDaysUntilExam,
  getStreamDefaultSubjects,
  getTodayDateKey,
  getTodayDayOfWeek,
  isTimetableStreamMismatch,
  loadTimetable,
  toggleSlotCompletedToday,
  type ClassTimetable,
  type DayOfWeek,
  type PreferredWindow,
  type SlotStudyMode,
} from "@/lib/timetableDb";
import { cn } from "@/lib/utils";
import type { LanguageMode } from "@/types/curriculum";

interface TimetableModalProps {
  open: boolean;
  onClose: () => void;
  classLevel: number;
  activeSubject?: string | null;
  language: LanguageMode;
  onStartStudySlot: (topic: string, subject: string) => void;
  onTimetableUpdated?: () => void;
}

const MODE_META: Record<
  SlotStudyMode,
  { label: string; style: string }
> = {
  concept: {
    label: "Concept",
    style: "border-blue-200 bg-blue-50 text-blue-900",
  },
  formulas: {
    label: "Formulas",
    style: "border-amber-200 bg-amber-50 text-amber-900",
  },
  practice: {
    label: "Practice",
    style: "border-emerald-200 bg-emerald-50 text-emerald-900",
  },
  revision: {
    label: "Revision",
    style: "border-purple-200 bg-purple-50 text-purple-900",
  },
};

const COPY: Record<LanguageMode, Record<string, string>> = {
  english: {
    title: "Study Timetable",
    subtitle: "NCERT chapter-wise daily schedule with 1-tap classroom launch.",
    setupTitle: "Build Your Smart Timetable",
    subjectsLabel: "Select Subjects",
    hoursLabel: "Daily Study Hours",
    windowLabel: "Preferred Study Time",
    examDateLabel: "Target Exam Date (Optional)",
    morning: "Morning",
    evening: "Evening",
    both: "Morning + Evening",
    generateBtn: "Generate Smart Plan",
    regenerateBtn: "Edit Plan",
    addSlotBtn: "Add Slot",
    saveSlotBtn: "Add to Schedule",
    cancelBtn: "Cancel",
    clearBtn: "Reset",
    studyNow: "Study Now",
    todayTag: "Today",
    daysLeft: "days left for exam",
    noSlotsDay: "No sessions scheduled for this day.",
    doneToday: "completed today",
    close: "Close",
    streamSwitchHint: "Saved plan uses another stream.",
    streamSwitchAction: "Switch to current stream",
  },
  hinglish: {
    title: "Study Timetable",
    subtitle:
      "NCERT chapters ke hisaab se smart daily schedule — 1 tap me padhai shuru karo.",
    setupTitle: "Apna Smart Timetable Banao",
    subjectsLabel: "Subjects Chuno",
    hoursLabel: "Roz Kitne Ghante Padhna Hai?",
    windowLabel: "Padhne Ka Best Time",
    examDateLabel: "Exam Date (Optional)",
    morning: "Subah",
    evening: "Shaam",
    both: "Subah + Shaam",
    generateBtn: "Smart Timetable Banao",
    regenerateBtn: "Plan Badlo",
    addSlotBtn: "Slot Jodo",
    saveSlotBtn: "Schedule Me Jodo",
    cancelBtn: "Cancel",
    clearBtn: "Reset",
    studyNow: "Padhai Shuru",
    todayTag: "Aaj",
    daysLeft: "din baaki exam me",
    noSlotsDay: "Is din ke liye koi slot set nahi hai.",
    doneToday: "aaj complete hue",
    close: "Band Karo",
    streamSwitchHint: "Saved plan dusri stream ka hai.",
    streamSwitchAction: "Current stream pe switch karo",
  },
  hindi: {
    title: "स्टडी टाइमटेबल",
    subtitle:
      "NCERT अध्यायों के अनुसार दैनिक शेड्यूल — एक टैप में पढ़ाई शुरू करें।",
    setupTitle: "अपना स्मार्ट टाइमटेबल बनाएं",
    subjectsLabel: "विषय चुनें",
    hoursLabel: "रोज़ाना पढ़ाई के घंटे",
    windowLabel: "पढ़ने का समय",
    examDateLabel: "परीक्षा की तारीख (वैकल्पिक)",
    morning: "सुबह",
    evening: "शाम",
    both: "सुबह + शाम",
    generateBtn: "स्मार्ट प्लान बनाएं",
    regenerateBtn: "प्लान बदलें",
    addSlotBtn: "स्लॉट जोड़ें",
    saveSlotBtn: "शेड्यूल में जोड़ें",
    cancelBtn: "रद्द करें",
    clearBtn: "रीसेट",
    studyNow: "पढ़ाई शुरू करें",
    todayTag: "आज",
    daysLeft: "दिन शेष",
    noSlotsDay: "इस दिन के लिए कोई स्लॉट नहीं है।",
    doneToday: "आज पूरे हुए",
    close: "बंद करें",
    streamSwitchHint: "सेव किया गया प्लान दूसरी स्ट्रीम का है।",
    streamSwitchAction: "वर्तमान स्ट्रीम चुनें",
  },
};

export function TimetableModal({
  open,
  onClose,
  classLevel,
  activeSubject,
  language,
  onStartStudySlot,
  onTimetableUpdated,
}: TimetableModalProps) {
  const copy = COPY[language];
  const todayDay = getTodayDayOfWeek();
  const todayKey = getTodayDateKey();

  const classSubjects = useMemo(
    () => getSubjectsForClass(classLevel),
    [classLevel]
  );

  const streamDefaults = useMemo(
    () => getStreamDefaultSubjects(classLevel, activeSubject),
    [classLevel, activeSubject]
  );

  const [timetable, setTimetable] = useState<ClassTimetable | null>(null);
  const [selectedDay, setSelectedDay] = useState<DayOfWeek>(todayDay);
  const [setupMode, setSetupMode] = useState(false);
  const [addingSlot, setAddingSlot] = useState(false);

  // Setup generator form state
  const [pickedSubjects, setPickedSubjects] = useState<string[]>([]);
  const [dailyHours, setDailyHours] = useState<number>(3);
  const [preferredStart, setPreferredStart] = useState<PreferredWindow>("both");
  const [examDate, setExamDate] = useState<string>("");

  // Custom slot form state
  const [slotSubject, setSlotSubject] = useState<string>("");
  const [slotTopic, setSlotTopic] = useState<string>("");
  const [slotTime, setSlotTime] = useState<string>("18:00");
  const [slotDuration, setSlotDuration] = useState<number>(60);
  const [slotMode, setSlotMode] = useState<SlotStudyMode>("concept");

  useEffect(() => {
    if (!open) return;
    let saved = loadTimetable(classLevel);
    setSelectedDay(getTodayDayOfWeek());
    setAddingSlot(false);

    // If a Class 11-12 timetable belongs to a different stream and has no recorded progress yet,
    // align it automatically to the active stream (e.g. Commerce/Accountancy instead of Physics/Chemistry).
    if (
      saved &&
      isTimetableStreamMismatch(saved, activeSubject) &&
      saved.slots.every((s) => s.completedDates.length === 0)
    ) {
      saved = generateSmartTimetable({
        classLevel,
        subjects: streamDefaults,
        dailyHours: saved.config.dailyHours,
        preferredStart: saved.config.preferredStart,
        examDate: saved.config.examDate,
        activeSubject,
      });
      onTimetableUpdated?.();
    }

    setTimetable(saved);

    if (saved) {
      setSetupMode(false);
      setPickedSubjects(saved.config.focusSubjects);
      setDailyHours(saved.config.dailyHours);
      setPreferredStart(saved.config.preferredStart);
      setExamDate(saved.config.examDate ?? "");
      setSlotSubject(
        activeSubject && classSubjects.includes(activeSubject)
          ? activeSubject
          : saved.config.focusSubjects[0] ??
              streamDefaults[0] ??
              classSubjects[0] ??
              "Mathematics"
      );
    } else {
      setSetupMode(true);
      setPickedSubjects(streamDefaults);
      setDailyHours(3);
      setPreferredStart("both");
      setExamDate("");
      setSlotSubject(
        activeSubject && classSubjects.includes(activeSubject)
          ? activeSubject
          : streamDefaults[0] ?? classSubjects[0] ?? "Mathematics"
      );
    }
  }, [open, classLevel, activeSubject, classSubjects, streamDefaults, onTimetableUpdated]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const chaptersForSlotSubject = useMemo(
    () => getNcertChapters(classLevel, slotSubject),
    [classLevel, slotSubject]
  );

  if (!open) return null;

  const daySlots = (timetable?.slots ?? [])
    .filter((s) => s.day === selectedDay)
    .sort((a, b) => a.startTime.localeCompare(b.startTime));

  const todaySlots = (timetable?.slots ?? []).filter((s) => s.day === todayDay);
  const todayDone = todaySlots.filter((s) =>
    s.completedDates.includes(todayKey)
  ).length;
  const daysLeft = getDaysUntilExam(timetable?.config.examDate ?? null);
  const hasStreamMismatch = isTimetableStreamMismatch(timetable, activeSubject);

  const togglePickedSubject = (sub: string) => {
    setPickedSubjects((prev) => {
      if (prev.includes(sub)) {
        if (prev.length === 1) return prev;
        return prev.filter((item) => item !== sub);
      }
      return [...prev, sub];
    });
  };

  const handleGenerate = () => {
    const generated = generateSmartTimetable({
      classLevel,
      subjects: pickedSubjects.length > 0 ? pickedSubjects : streamDefaults,
      dailyHours,
      preferredStart,
      examDate: examDate.trim() || null,
      activeSubject,
    });
    setTimetable(generated);
    setSetupMode(false);
    setAddingSlot(false);
    onTimetableUpdated?.();
  };

  const handleSwitchToActiveStream = () => {
    const generated = generateSmartTimetable({
      classLevel,
      subjects: streamDefaults,
      dailyHours: timetable?.config.dailyHours ?? dailyHours,
      preferredStart: timetable?.config.preferredStart ?? preferredStart,
      examDate: timetable?.config.examDate ?? (examDate.trim() || null),
      activeSubject,
    });
    setTimetable(generated);
    setPickedSubjects(streamDefaults);
    setSetupMode(false);
    setAddingSlot(false);
    onTimetableUpdated?.();
  };

  const handleToggleDone = (slotId: string) => {
    const next = toggleSlotCompletedToday(classLevel, slotId);
    if (next) {
      setTimetable(next);
      onTimetableUpdated?.();
    }
  };

  const handleDeleteSlot = (slotId: string) => {
    const next = deleteSlot(classLevel, slotId);
    if (next) {
      setTimetable(next);
      onTimetableUpdated?.();
    }
  };

  const handleAddCustom = () => {
    const cleanTopic = slotTopic.trim();
    if (!cleanTopic || !slotSubject) return;
    const next = addCustomSlot(classLevel, {
      day: selectedDay,
      startTime: slotTime || "18:00",
      durationMins: slotDuration,
      subject: slotSubject,
      topic: cleanTopic,
      mode: slotMode,
    });
    setTimetable(next);
    setSlotTopic("");
    setAddingSlot(false);
    onTimetableUpdated?.();
  };

  const handleResetAll = () => {
    clearTimetable(classLevel);
    setTimetable(null);
    setPickedSubjects(streamDefaults);
    setSetupMode(true);
    setAddingSlot(false);
    onTimetableUpdated?.();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/60 p-3 backdrop-blur-xs sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={copy.title}
      onClick={onClose}
    >
      <div
        className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border-2 border-ink bg-paper text-ink shadow-[6px_6px_0px_#1A1A1A]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-paper-line bg-white px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-ink/20 bg-highlight px-2.5 py-0.5 text-[10.5px] font-extrabold text-ink">
                <CalendarClock className="h-3 w-3" />
                <span>Class {classLevel}</span>
              </span>
              {daysLeft !== null && daysLeft >= 0 && (
                <span className="rounded-full border border-accent/30 bg-accent/10 px-2.5 py-0.5 text-[10.5px] font-extrabold text-accent">
                  {daysLeft} {copy.daysLeft}
                </span>
              )}
              {todaySlots.length > 0 && !setupMode && (
                <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[10.5px] font-extrabold text-emerald-800">
                  {todayDone}/{todaySlots.length} {copy.doneToday}
                </span>
              )}
            </div>
            <h2 className="mt-1 text-lg font-black tracking-tight text-ink">
              {copy.title}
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

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5">
          {setupMode || !timetable ? (
            <div className="space-y-5 rounded-3xl border border-paper-line bg-white p-5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 text-sm font-black text-ink sm:text-base">
                  <Sparkles className="h-4 w-4 text-accent" />
                  <span>{copy.setupTitle}</span>
                </h3>
                {timetable && (
                  <button
                    type="button"
                    onClick={() => setSetupMode(false)}
                    className="rounded-full border border-paper-line px-3 py-1 text-xs font-bold text-ink-muted hover:border-ink hover:text-ink"
                  >
                    {copy.cancelBtn}
                  </button>
                )}
              </div>

              {/* Subjects */}
              <div>
                <p className="mb-2 text-[11px] font-extrabold uppercase tracking-wider text-ink-muted">
                  {copy.subjectsLabel}
                </p>
                <div className="flex flex-wrap gap-2">
                  {classSubjects.map((sub) => {
                    const active = pickedSubjects.includes(sub);
                    return (
                      <button
                        key={sub}
                        type="button"
                        onClick={() => togglePickedSubject(sub)}
                        className={cn(
                          "rounded-full border px-3 py-1.5 text-xs font-bold transition",
                          active
                            ? "border-ink bg-ink text-paper"
                            : "border-paper-line bg-paper text-ink hover:border-ink"
                        )}
                      >
                        {sub}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Hours & Window */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <p className="mb-2 text-[11px] font-extrabold uppercase tracking-wider text-ink-muted">
                    {copy.hoursLabel}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {[1, 2, 3, 4, 5, 6].map((h) => (
                      <button
                        key={h}
                        type="button"
                        onClick={() => setDailyHours(h)}
                        className={cn(
                          "h-9 w-11 rounded-xl border text-xs font-extrabold transition",
                          dailyHours === h
                            ? "border-ink bg-highlight text-ink"
                            : "border-paper-line bg-paper text-ink-muted hover:border-ink hover:text-ink"
                        )}
                      >
                        {h}h
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="mb-2 text-[11px] font-extrabold uppercase tracking-wider text-ink-muted">
                    {copy.windowLabel}
                  </p>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: "morning", label: copy.morning },
                        { id: "evening", label: copy.evening },
                        { id: "both", label: copy.both },
                      ] as { id: PreferredWindow; label: string }[]
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setPreferredStart(opt.id)}
                        className={cn(
                          "rounded-xl border px-2 py-2 text-[11px] font-bold transition",
                          preferredStart === opt.id
                            ? "border-ink bg-ink text-paper"
                            : "border-paper-line bg-paper text-ink-muted hover:border-ink hover:text-ink"
                        )}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Exam Date */}
              <div>
                <label className="mb-1.5 block text-[11px] font-extrabold uppercase tracking-wider text-ink-muted">
                  {copy.examDateLabel}
                </label>
                <div className="relative max-w-xs">
                  <Calendar className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
                  <input
                    type="date"
                    value={examDate}
                    onChange={(e) => setExamDate(e.target.value)}
                    className="h-9 w-full rounded-xl border border-paper-line bg-paper pl-9 pr-3 text-xs font-bold text-ink focus:border-ink focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={handleGenerate}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-2xl border-2 border-ink bg-highlight text-sm font-black text-ink shadow-[3px_3px_0px_#1A1A1A] transition hover:brightness-95"
              >
                <Sparkles className="h-4 w-4" />
                <span>{copy.generateBtn}</span>
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {hasStreamMismatch && activeSubject && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs">
                  <span className="font-bold text-amber-950">
                    {copy.streamSwitchHint} ({activeSubject})
                  </span>
                  <button
                    type="button"
                    onClick={handleSwitchToActiveStream}
                    className="rounded-full border border-ink bg-highlight px-3 py-1 text-[11px] font-extrabold text-ink hover:brightness-95"
                  >
                    {copy.streamSwitchAction}
                  </button>
                </div>
              )}

              {/* Day Selector + Actions */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1">
                  {DAYS_OF_WEEK.map((day) => {
                    const isSelected = selectedDay === day;
                    const isToday = day === todayDay;
                    const count = timetable.slots.filter(
                      (s) => s.day === day
                    ).length;

                    return (
                      <button
                        key={day}
                        type="button"
                        onClick={() => setSelectedDay(day)}
                        className={cn(
                          "relative rounded-xl border px-2.5 py-1.5 text-xs font-extrabold transition",
                          isSelected
                            ? "border-ink bg-ink text-paper"
                            : isToday
                              ? "border-accent/40 bg-accent/10 text-accent hover:border-accent"
                              : "border-paper-line bg-white text-ink-muted hover:border-ink hover:text-ink"
                        )}
                      >
                        <span>{day}</span>
                        {count > 0 && (
                          <span
                            className={cn(
                              "ml-1 text-[10px]",
                              isSelected ? "text-highlight" : "text-ink-muted"
                            )}
                          >
                            {count}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setAddingSlot((p) => !p)}
                    className="inline-flex h-8 items-center gap-1 rounded-full border border-ink bg-highlight px-3 text-[11px] font-extrabold text-ink hover:brightness-95"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{copy.addSlotBtn}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSetupMode(true)}
                    className="inline-flex h-8 items-center gap-1 rounded-full border border-paper-line bg-white px-2.5 text-[11px] font-bold text-ink hover:border-ink"
                  >
                    <RefreshCw className="h-3 w-3" />
                    <span className="hidden sm:inline">
                      {copy.regenerateBtn}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={handleResetAll}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-paper-line bg-white text-rose-600 hover:border-rose-400 hover:bg-rose-50"
                    title={copy.clearBtn}
                    aria-label={copy.clearBtn}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Add Custom Slot Form */}
              {addingSlot && (
                <div className="space-y-3 rounded-2xl border-2 border-ink bg-white p-4">
                  <div className="grid gap-2.5 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-[10px] font-extrabold uppercase text-ink-muted">
                        Subject
                      </label>
                      <select
                        value={slotSubject}
                        onChange={(e) => {
                          setSlotSubject(e.target.value);
                          setSlotTopic("");
                        }}
                        className="h-9 w-full rounded-xl border border-paper-line bg-paper px-2.5 text-xs font-bold text-ink focus:border-ink focus:outline-none"
                      >
                        {classSubjects.map((sub) => (
                          <option key={sub} value={sub}>
                            {sub}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-[10px] font-extrabold uppercase text-ink-muted">
                        Start Time
                      </label>
                      <input
                        type="time"
                        value={slotTime}
                        onChange={(e) => setSlotTime(e.target.value)}
                        className="h-9 w-full rounded-xl border border-paper-line bg-paper px-2.5 text-xs font-bold text-ink focus:border-ink focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-[10px] font-extrabold uppercase text-ink-muted">
                        Duration / Mode
                      </label>
                      <div className="grid grid-cols-2 gap-1.5">
                        <select
                          value={slotDuration}
                          onChange={(e) =>
                            setSlotDuration(Number(e.target.value))
                          }
                          className="h-9 rounded-xl border border-paper-line bg-paper px-2 text-xs font-bold text-ink focus:border-ink focus:outline-none"
                        >
                          {[30, 45, 60, 75, 90].map((m) => (
                            <option key={m} value={m}>
                              {m}m
                            </option>
                          ))}
                        </select>
                        <select
                          value={slotMode}
                          onChange={(e) =>
                            setSlotMode(e.target.value as SlotStudyMode)
                          }
                          className="h-9 rounded-xl border border-paper-line bg-paper px-2 text-xs font-bold text-ink focus:border-ink focus:outline-none"
                        >
                          <option value="concept">Concept</option>
                          <option value="formulas">Formulas</option>
                          <option value="practice">Practice</option>
                          <option value="revision">Revision</option>
                        </select>
                      </div>
                    </div>
                  </div>

                  {/* Quick NCERT Chapter Picker for the slot */}
                  {chaptersForSlotSubject.length > 0 && (
                    <div>
                      <label className="mb-1 block text-[10px] font-extrabold uppercase text-ink-muted">
                        Pick Official NCERT Chapter (or type below)
                      </label>
                      <select
                        value=""
                        onChange={(e) => {
                          if (e.target.value) setSlotTopic(e.target.value);
                        }}
                        className="h-9 w-full rounded-xl border border-paper-line bg-paper px-2.5 text-xs font-semibold text-ink focus:border-ink focus:outline-none"
                      >
                        <option value="">— Select NCERT Chapter —</option>
                        {chaptersForSlotSubject.map((ch) => (
                          <option
                            key={ch.number}
                            value={`Ch ${ch.number}: ${ch.title}`}
                          >
                            Ch {ch.number}: {ch.title}
                            {ch.book ? ` (${ch.book})` : ""}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={slotTopic}
                      onChange={(e) => setSlotTopic(e.target.value)}
                      placeholder="Chapter or topic name..."
                      className="h-9 min-w-0 flex-1 rounded-xl border border-paper-line bg-paper px-3 text-xs font-semibold text-ink placeholder:text-ink-muted focus:border-ink focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={!slotTopic.trim()}
                      onClick={handleAddCustom}
                      className="h-9 rounded-xl bg-ink px-4 text-xs font-extrabold text-paper hover:bg-ink/90 disabled:opacity-45"
                    >
                      {copy.saveSlotBtn}
                    </button>
                    <button
                      type="button"
                      onClick={() => setAddingSlot(false)}
                      className="h-9 rounded-xl border border-paper-line px-3 text-xs font-bold text-ink-muted hover:border-ink hover:text-ink"
                    >
                      {copy.cancelBtn}
                    </button>
                  </div>
                </div>
              )}

              {/* Day Slots List */}
              {daySlots.length === 0 ? (
                <div className="rounded-3xl border border-dashed border-paper-line bg-white px-6 py-10 text-center">
                  <CalendarClock className="mx-auto h-7 w-7 text-ink-muted" />
                  <p className="mt-2 text-xs font-bold text-ink-muted">
                    {copy.noSlotsDay}
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {daySlots.map((slot) => {
                    const isDone = slot.completedDates.includes(todayKey);
                    const modeCfg = MODE_META[slot.mode];
                    return (
                      <div
                        key={slot.id}
                        className={cn(
                          "flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-white p-4 transition",
                          isDone
                            ? "border-emerald-300 bg-emerald-50/40"
                            : "border-paper-line hover:border-ink/40"
                        )}
                      >
                        <div className="flex min-w-0 flex-1 items-start gap-3">
                          <button
                            type="button"
                            onClick={() => handleToggleDone(slot.id)}
                            className="mt-0.5 shrink-0 text-ink-muted transition hover:text-emerald-600"
                            aria-label="Toggle completed"
                          >
                            {isDone ? (
                              <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                            ) : (
                              <Circle className="h-5 w-5" />
                            )}
                          </button>

                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="inline-flex items-center gap-1 font-mono text-[11px] font-extrabold text-ink">
                                <Clock className="h-3 w-3 text-accent" />
                                {formatTime12h(slot.startTime)} •{" "}
                                {slot.durationMins}m
                              </span>
                              <span className="rounded-full bg-paper px-2 py-0.5 text-[10px] font-extrabold text-ink">
                                {slot.subject}
                              </span>
                              <span
                                className={cn(
                                  "rounded-full border px-2 py-0.5 text-[10px] font-extrabold",
                                  modeCfg.style
                                )}
                              >
                                {modeCfg.label}
                              </span>
                            </div>

                            <p
                              className={cn(
                                "mt-1 text-sm font-extrabold text-ink",
                                isDone && "line-through opacity-60"
                              )}
                            >
                              {slot.topic}
                            </p>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              const prompt =
                                slot.mode === "formulas"
                                  ? `Class ${classLevel} ${slot.subject} ${slot.topic}`
                                  : `Class ${classLevel} ${slot.subject} — ${slot.topic}`;
                              onClose();
                              onStartStudySlot(prompt, slot.subject);
                            }}
                            className="inline-flex h-8 items-center gap-1.5 rounded-xl bg-ink px-3 text-[11px] font-extrabold text-paper hover:bg-ink/90"
                          >
                            <Play className="h-3 w-3 fill-current" />
                            <span>{copy.studyNow}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDeleteSlot(slot.id)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-paper-line text-ink-muted hover:border-rose-400 hover:bg-rose-50 hover:text-rose-600"
                            aria-label="Delete slot"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}