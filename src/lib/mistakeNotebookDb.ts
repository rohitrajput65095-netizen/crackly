export interface MistakeEntry {
  id: string;
  classLevel: number;
  subject: string;
  lessonTitle: string;
  topicQuery: string;
  question: string;
  options: string[];
  correctIndex: number;
  lastWrongIndex: number;
  explanation: string;
  wrongCount: number;
  createdAt: number;
  updatedAt: number;
}

type NewMistakeInput = Omit<
  MistakeEntry,
  "id" | "wrongCount" | "createdAt" | "updatedAt"
>;

const STORAGE_KEY = "crackly:mistake_notebook_v1";
const MAX_ITEMS = 150;

function readAll(): MistakeEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as MistakeEntry[]) : [];
  } catch {
    return [];
  }
}

function writeAll(items: MistakeEntry[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(items.slice(0, MAX_ITEMS))
    );
  } catch {
    // ignore quota errors
  }
}

function normQuestion(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, " ");
}

export function loadMistakes(classLevel?: number): MistakeEntry[] {
  const all = readAll().sort((a, b) => b.updatedAt - a.updatedAt);
  if (typeof classLevel === "number") {
    return all.filter((item) => item.classLevel === classLevel);
  }
  return all;
}

export function recordMistake(input: NewMistakeInput): MistakeEntry[] {
  const all = readAll();
  const key = normQuestion(input.question);
  const now = Date.now();

  const existingIdx = all.findIndex(
    (item) =>
      item.classLevel === input.classLevel &&
      normQuestion(item.question) === key
  );

  let next: MistakeEntry[];
  if (existingIdx !== -1) {
    const existing = all[existingIdx];
    const updated: MistakeEntry = {
      ...existing,
      ...input,
      wrongCount: existing.wrongCount + 1,
      updatedAt: now,
    };
    next = [updated, ...all.filter((_, idx) => idx !== existingIdx)];
  } else {
    const created: MistakeEntry = {
      ...input,
      id: `m_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      wrongCount: 1,
      createdAt: now,
      updatedAt: now,
    };
    next = [created, ...all];
  }

  writeAll(next);
  return next.filter((item) => item.classLevel === input.classLevel);
}

export function removeMistake(id: string, classLevel?: number): MistakeEntry[] {
  const next = readAll().filter((item) => item.id !== id);
  writeAll(next);
  return typeof classLevel === "number"
    ? next.filter((item) => item.classLevel === classLevel)
    : next;
}

export function clearMistakesForClass(classLevel: number): MistakeEntry[] {
  const remaining = readAll().filter((item) => item.classLevel !== classLevel);
  writeAll(remaining);
  return [];
}