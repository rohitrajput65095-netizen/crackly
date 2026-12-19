"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type {
  ClassBandId,
  ExamMode,
  LanguageMode,
  StreamId,
  TeacherId,
} from "@/types/curriculum";

interface AppState {
  guestId: string | null;
  studentName: string;
  classBand: ClassBandId | null;
  selectedClass: number | null;
  selectedStream: StreamId | null;
  selectedSubject: string | null;
  teacherId: TeacherId;
  language: LanguageMode;
  examMode: ExamMode;

  ensureGuestId: () => string;
  setStudentName: (name: string) => void;
  setClassBand: (band: ClassBandId | null) => void;
  setSelectedClass: (cls: number | null) => void;
  setSelectedStream: (stream: StreamId | null) => void;
  setSelectedSubject: (subject: string | null) => void;
  setTeacherId: (teacher: TeacherId) => void;
  setLanguage: (lang: LanguageMode) => void;
  setExamMode: (mode: ExamMode) => void;
  resetSelection: () => void;
}

function createGuestId(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return `guest_${crypto.randomUUID()}`;
  }
  return `guest_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      guestId: null,
      studentName: "",
      classBand: null,
      selectedClass: null,
      selectedStream: null,
      selectedSubject: null,
      teacherId: "aarav",
      language: "hinglish",
      examMode: "board",

      ensureGuestId: () => {
        const existing = get().guestId;
        if (existing) return existing;
        const nextId = createGuestId();
        set({ guestId: nextId });
        return nextId;
      },
      setStudentName: (studentName) => set({ studentName }),
      setClassBand: (classBand) =>
        set({
          classBand,
          selectedClass: null,
          selectedStream: null,
          selectedSubject: null,
        }),
      setSelectedClass: (selectedClass) => set({ selectedClass }),
      setSelectedStream: (selectedStream) =>
        set({ selectedStream, selectedSubject: null }),
      setSelectedSubject: (selectedSubject) => set({ selectedSubject }),
      setTeacherId: (teacherId) => set({ teacherId }),
      setLanguage: (language) => set({ language }),
      setExamMode: (examMode) => set({ examMode }),
      resetSelection: () =>
        set({
          classBand: null,
          selectedClass: null,
          selectedStream: null,
          selectedSubject: null,
        }),
    }),
    {
      name: "crackly-app-state-v1",
      partialize: (state) => ({
        guestId: state.guestId,
        studentName: state.studentName,
        classBand: state.classBand,
        selectedClass: state.selectedClass,
        selectedStream: state.selectedStream,
        selectedSubject: state.selectedSubject,
        teacherId: state.teacherId,
        language: state.language,
        examMode: state.examMode,
      }),
    }
  )
);