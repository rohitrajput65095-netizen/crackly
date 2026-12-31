import { getNcertChapters, getSubjectsForClass } from "@/data/ncertChapters";

export const DAYS_OF_WEEK = [
  "Mon",
  "Tue",
  "Wed",
  "Thu",
  "Fri",
  "Sat",
  "Sun",
] as const;

export type DayOfWeek = (typeof DAYS_OF_WEEK)[number];
export type SlotStudyMode = "concept" | "formulas" | "practice" | "revision";
export type PreferredWindow = "morning" | "evening" | "both";

export interface TimetableSlot {
  id: string;
  day: DayOfWeek;
  startTime: string; // "HH:MM" 24-hour format
  durationMins: number;
  subject: string;
  topic: string;
  mode: SlotStudyMode;
  completedDates: string[]; // ["YYYY-MM-DD"]
}

export interface TimetableConfig {
  classLevel: number;
  dailyHours: number;
  preferredStart: PreferredWindow;
  examDate: string | null;
  focusSubjects: string[];
  updatedAt: number;
}

export interface ClassTimetable {
  config: TimetableConfig;
  slots: TimetableSlot[];
}

const STORAGE_KEY = "crackly:study_timetable_v1";

type SeniorStreamKind = "science_pcm" | "science_pcb" | "commerce" | "arts";

function inferSeniorStream(
  subject?: string | null
): SeniorStreamKind | null {
  if (!subject) return null;
  const low = subject.trim().toLowerCase();
  if (!low || low === "general") return null;

  if (
    /\b(accountancy|accounts|business\s+studies|bst|economics|eco)\b/.test(low)
  ) {
    return "commerce";
  }
  if (
    /\b(history|geography|political\s+science|civics|sociology|psychology)\b/.test(
      low
    )
  ) {
    return "arts";
  }
  if (/\b(biology|botany|zoology)\b/.test(low)) {
    return "science_pcb";
  }
  if (/\b(physics|chemistry|maths?|mathematics|computer\s+science|cs)\b/.test(low)) {
    return "science_pcm";
  }
  return null;
}

/**
 * Returns stream-aligned default subjects for Classes 11–12 when an activeSubject is known,
 * so Commerce (Accountancy) never defaults to Physics/Chemistry slots.
 */
export function getStreamDefaultSubjects(
  classLevel: number,
  activeSubject?: string | null
): string[] {
  const allClassSubjects = getSubjectsForClass(classLevel);
  const findCanonical = (candidate: string): string | null => {
    const low = candidate.toLowerCase();
    return (
      allClassSubjects.find((s) => s.toLowerCase() === low) ??
      allClassSubjects.find((s) => s.toLowerCase().includes(low)) ??
      null
    );
  };

  const activeCanonical = activeSubject ? findCanonical(activeSubject) : null;

  if (classLevel >= 11) {
    const stream = inferSeniorStream(activeSubject);
    const streamOrder: Record<SeniorStreamKind, string[]> = {
      commerce: ["Accountancy", "Business Studies", "Economics", "English"],
      arts: ["History", "Geography", "Political Science", "English"],
      science_pcb: ["Biology", "Chemistry", "Physics", "English"],
      science_pcm: ["Physics", "Chemistry", "Maths", "Computer Science"],
    };

    if (stream) {
      const matched = streamOrder[stream]
        .map((s) => findCanonical(s) ?? s)
        .filter((v, i, arr) => arr.indexOf(v) === i);

      if (activeCanonical && matched.includes(activeCanonical)) {
        return [
          activeCanonical,
          ...matched.filter((s) => s !== activeCanonical),
        ].slice(0, 4);
      }
      return matched.slice(0, 4);
    }
  }

  const base = allClassSubjects.slice(0, 4);
  if (activeCanonical) {
    return [activeCanonical, ...base.filter((s) => s !== activeCanonical)].slice(
      0,
      4
    );
  }
  return base;
}

/**
 * Checks whether an existing Class 11–12 timetable belongs to a completely different stream
 * than the currently active subject (e.g. cached Science timetable when Commerce is selected).
 */
export function isTimetableStreamMismatch(
  timetable: ClassTimetable | null,
  activeSubject?: string | null
): boolean {
  if (!timetable || timetable.config.classLevel < 11 || !activeSubject) {
    return false;
  }
  const activeStream = inferSeniorStream(activeSubject);
  if (!activeStream) return false;

  const focus = timetable.config.focusSubjects;
  if (!focus || focus.length === 0) return false;

  const hasMatchingSubject = focus.some(
    (s) => s.toLowerCase() === activeSubject.trim().toLowerCase()
  );
  if (hasMatchingSubject) return false;

  const focusStreams = focus
    .map((s) => inferSeniorStream(s))
    .filter((s): s is SeniorStreamKind => s !== null);

  if (focusStreams.length === 0) return false;
  return !focusStreams.includes(activeStream);
}

function readMap(): Record<string, ClassTimetable> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object"
      ? (parsed as Record<string, ClassTimetable>)
      : {};
  } catch {
    return {};
  }
}

function writeMap(map: Record<string, ClassTimetable>): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

export function getTodayDateKey(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function getTodayDayOfWeek(): DayOfWeek {
  const idx = new Date().getDay(); // 0 = Sun, 1 = Mon ...
  const map: DayOfWeek[] = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  return map[idx] ?? "Mon";
}

export function getDaysUntilExam(examDate: string | null): number | null {
  if (!examDate) return null;
  const target = new Date(`${examDate}T00:00:00`);
  if (Number.isNaN(target.getTime())) return null;
  const now = new Date();
  const todayMidnight = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  );
  const diffMs = target.getTime() - todayMidnight.getTime();
  return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
}

export function formatTime12h(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(":");
  const h = Number(hStr);
  const m = Number(mStr ?? "0");
  if (!Number.isFinite(h) || !Number.isFinite(m)) return hhmm;
  const period = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${period}`;
}

function addMinutesToTime(hhmm: string, addMins: number): string {
  const [hStr, mStr] = hhmm.split(":");
  const total = Number(hStr || "0") * 60 + Number(mStr || "0") + addMins;
  const wrapped = ((total % 1440) + 1440) % 1440;
  const h = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function loadTimetable(classLevel: number): ClassTimetable | null {
  const map = readMap();
  return map[String(classLevel)] ?? null;
}

export function saveTimetable(timetable: ClassTimetable): void {
  const map = readMap();
  map[String(timetable.config.classLevel)] = timetable;
  writeMap(map);
}

export function clearTimetable(classLevel: number): void {
  const map = readMap();
  delete map[String(classLevel)];
  writeMap(map);
}

function getSlotStartTimes(
  slotCount: number,
  slotDuration: number,
  preferredStart: PreferredWindow
): string[] {
  const times: string[] = [];

  if (preferredStart === "morning") {
    let cur = "06:00";
    for (let i = 0; i < slotCount; i++) {
      times.push(cur);
      cur = addMinutesToTime(cur, slotDuration + 15);
    }
    return times;
  }

  if (preferredStart === "evening") {
    let cur = "16:30";
    for (let i = 0; i < slotCount; i++) {
      times.push(cur);
      cur = addMinutesToTime(cur, slotDuration + 15);
    }
    return times;
  }

  // "both" -> split between morning and evening
  const morningCount = Math.max(1, Math.floor(slotCount / 2));
  let curMorning = "06:30";
  for (let i = 0; i < morningCount; i++) {
    times.push(curMorning);
    curMorning = addMinutesToTime(curMorning, slotDuration + 15);
  }

  let curEvening = "17:30";
  for (let i = morningCount; i < slotCount; i++) {
    times.push(curEvening);
    curEvening = addMinutesToTime(curEvening, slotDuration + 15);
  }

  return times;
}

export function generateSmartTimetable(input: {
  classLevel: number;
  subjects: string[];
  dailyHours: number;
  preferredStart: PreferredWindow;
  examDate: string | null;
  activeSubject?: string | null;
}): ClassTimetable {
  const availableSubjects =
    input.subjects.length > 0
      ? input.subjects
      : getStreamDefaultSubjects(input.classLevel, input.activeSubject);

  const clampedHours = Math.min(8, Math.max(1, Math.round(input.dailyHours)));
  const slotsPerDay =
    clampedHours <= 1 ? 1 : clampedHours <= 2 ? 2 : clampedHours <= 4 ? 3 : 4;
  const slotDuration = Math.max(
    45,
    Math.min(90, Math.round((clampedHours * 60) / slotsPerDay / 15) * 15)
  );

  const chapterCursor: Record<string, number> = {};
  const chapterMap: Record<string, ReturnType<typeof getNcertChapters>> = {};
  availableSubjects.forEach((sub) => {
    chapterCursor[sub] = 0;
    chapterMap[sub] = getNcertChapters(input.classLevel, sub);
  });

  const slots: TimetableSlot[] = [];
  let subPointer = 0;
  let idSeq = 1;

  const weekdays: DayOfWeek[] = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const startTimes = getSlotStartTimes(
    slotsPerDay,
    slotDuration,
    input.preferredStart
  );

  weekdays.forEach((day, dayIdx) => {
    for (let s = 0; s < slotsPerDay; s++) {
      const subject = availableSubjects[subPointer % availableSubjects.length];
      subPointer += 1;

      const chapters = chapterMap[subject] ?? [];
      let topic = `${subject} NCERT Core Practice`;
      let mode: SlotStudyMode =
        s === slotsPerDay - 1 && dayIdx % 2 === 1 ? "practice" : "concept";

      if (chapters.length > 0) {
        const cIdx = chapterCursor[subject] % chapters.length;
        const ch = chapters[cIdx];
        chapterCursor[subject] += 1;

        if (dayIdx === 5 && ch.hasFormulas) {
          mode = "formulas";
          topic = `Ch ${ch.number}: ${ch.title} — All Formulas & Quick Revision`;
        } else if (mode === "practice") {
          topic = `Ch ${ch.number}: ${ch.title} — Important NCERT PYQs`;
        } else {
          topic = `Ch ${ch.number}: ${ch.title}`;
        }
      }

      slots.push({
        id: `tt_${Date.now().toString(36)}_${idSeq++}`,
        day,
        startTime: startTimes[s] ?? "17:00",
        durationMins: slotDuration,
        subject,
        topic,
        mode,
        completedDates: [],
      });
    }
  });

  // Sunday: Weekly Revision + Mistake Notebook + Mock Test
  const sunTimes = getSlotStartTimes(
    Math.min(2, slotsPerDay),
    60,
    input.preferredStart === "evening" ? "evening" : "morning"
  );

  slots.push({
    id: `tt_${Date.now().toString(36)}_${idSeq++}`,
    day: "Sun",
    startTime: sunTimes[0] ?? "09:00",
    durationMins: 60,
    subject: availableSubjects[0] ?? "General",
    topic: "Weekly Revision + Mistake Notebook Review",
    mode: "revision",
    completedDates: [],
  });

  if (sunTimes[1]) {
    slots.push({
      id: `tt_${Date.now().toString(36)}_${idSeq++}`,
      day: "Sun",
      startTime: sunTimes[1],
      durationMins: 60,
      subject: availableSubjects[1] ?? availableSubjects[0] ?? "General",
      topic: "Timed Practice Test + Formula Flashcards",
      mode: "practice",
      completedDates: [],
    });
  }

  const timetable: ClassTimetable = {
    config: {
      classLevel: input.classLevel,
      dailyHours: clampedHours,
      preferredStart: input.preferredStart,
      examDate: input.examDate,
      focusSubjects: availableSubjects,
      updatedAt: Date.now(),
    },
    slots,
  };

  saveTimetable(timetable);
  return timetable;
}

export function toggleSlotCompletedToday(
  classLevel: number,
  slotId: string
): ClassTimetable | null {
  const existing = loadTimetable(classLevel);
  if (!existing) return null;

  const today = getTodayDateKey();
  const next: ClassTimetable = {
    ...existing,
    config: { ...existing.config, updatedAt: Date.now() },
    slots: existing.slots.map((slot) => {
      if (slot.id !== slotId) return slot;
      const done = slot.completedDates.includes(today);
      return {
        ...slot,
        completedDates: done
          ? slot.completedDates.filter((d) => d !== today)
          : [...slot.completedDates, today],
      };
    }),
  };

  saveTimetable(next);
  return next;
}

export function addCustomSlot(
  classLevel: number,
  input: Omit<TimetableSlot, "id" | "completedDates">
): ClassTimetable {
  const existing = loadTimetable(classLevel) ?? {
    config: {
      classLevel,
      dailyHours: 3,
      preferredStart: "both" as PreferredWindow,
      examDate: null,
      focusSubjects: [input.subject],
      updatedAt: Date.now(),
    },
    slots: [],
  };

  const newSlot: TimetableSlot = {
    ...input,
    id: `tt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    completedDates: [],
  };

  const nextSlots = [...existing.slots, newSlot].sort((a, b) =>
    a.startTime.localeCompare(b.startTime)
  );

  const next: ClassTimetable = {
    ...existing,
    config: { ...existing.config, updatedAt: Date.now() },
    slots: nextSlots,
  };

  saveTimetable(next);
  return next;
}

export function deleteSlot(
  classLevel: number,
  slotId: string
): ClassTimetable | null {
  const existing = loadTimetable(classLevel);
  if (!existing) return null;

  const next: ClassTimetable = {
    ...existing,
    config: { ...existing.config, updatedAt: Date.now() },
    slots: existing.slots.filter((s) => s.id !== slotId),
  };

  saveTimetable(next);
  return next;
}

export function getTodayTimetableProgress(classLevel: number): {
  total: number;
  done: number;
} {
  const tt = loadTimetable(classLevel);
  if (!tt) return { total: 0, done: 0 };

  const todayDay = getTodayDayOfWeek();
  const todayKey = getTodayDateKey();
  const todaySlots = tt.slots.filter((s) => s.day === todayDay);
  const done = todaySlots.filter((s) =>
    s.completedDates.includes(todayKey)
  ).length;

  return { total: todaySlots.length, done };
}