import type { LessonRecordItem } from "@/components/classroom/NotesDrawer";

export interface StepDoubtItem {
  id: string;
  question: string;
  answer: string;
  quickTip?: string | null;
  createdAt: number;
}

export interface SavedLessonRecord extends LessonRecordItem {
  createdAt: number;
  updatedAt: number;
  starred?: boolean;
  lastStageIndex?: number;
  lastRevealedCount?: number;
  quizAnswers?: Record<number, number>;
  stepDoubts?: Record<number, StepDoubtItem[]>;
}

export interface SavedLessonRecord extends LessonRecordItem {
  createdAt: number;
  updatedAt: number;
  starred?: boolean;
  lastStageIndex?: number;
  lastRevealedCount?: number;
  quizAnswers?: Record<number, number>;
}

const DB_NAME = "crackly_classroom_db";
const DB_VERSION = 1;
const STORE_NAME = "lessons";
const LAST_ACTIVE_KEY = "crackly_last_lesson_id";
const MAX_UNSTARRED = 50;

function isIndexedDbAvailable(): boolean {
  return typeof window !== "undefined" && "indexedDB" in window;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!isIndexedDbAvailable()) {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: "id" });
        store.createIndex("updatedAt", "updatedAt", { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Failed to open DB"));
  });
}

function toPersistable(record: SavedLessonRecord): SavedLessonRecord {
  return {
    ...record,
    // Never persist transient loading spinners into offline storage
    diagramLoading: false,
    diagramError: null,
  };
}

export async function loadAllSavedLessons(): Promise<SavedLessonRecord[]> {
  if (!isIndexedDbAvailable()) return [];
  try {
    const db = await openDb();
    return await new Promise<SavedLessonRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = (req.result as SavedLessonRecord[] | undefined) ?? [];
        rows.sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
        resolve(rows);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

async function pruneOldUnstarred(db: IDBDatabase): Promise<void> {
  try {
    const all = await new Promise<SavedLessonRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () =>
        resolve((req.result as SavedLessonRecord[] | undefined) ?? []);
      req.onerror = () => reject(req.error);
    });

    const unstarred = all
      .filter((r) => !r.starred)
      .sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));

    if (unstarred.length <= MAX_UNSTARRED) return;
    const toRemove = unstarred.slice(MAX_UNSTARRED);

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      toRemove.forEach((item) => store.delete(item.id));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // non-fatal prune error
  }
}

export async function saveLessonRecord(
  record: SavedLessonRecord
): Promise<void> {
  if (!isIndexedDbAvailable()) return;
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(toPersistable(record));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    await pruneOldUnstarred(db);
  } catch {
    // ignore private-mode or quota errors gracefully
  }
}

export async function deleteLessonRecord(id: string): Promise<void> {
  if (!isIndexedDbAvailable()) return;
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
}

export async function clearUnstarredLessons(): Promise<void> {
  if (!isIndexedDbAvailable()) return;
  try {
    const all = await loadAllSavedLessons();
    const toDelete = all.filter((r) => !r.starred);
    if (toDelete.length === 0) return;
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      toDelete.forEach((item) => store.delete(item.id));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
}

export function getLastActiveLessonId(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(LAST_ACTIVE_KEY);
  } catch {
    return null;
  }
}

export function setLastActiveLessonId(id: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (id) window.localStorage.setItem(LAST_ACTIVE_KEY, id);
    else window.localStorage.removeItem(LAST_ACTIVE_KEY);
  } catch {
    // ignore
  }
}

