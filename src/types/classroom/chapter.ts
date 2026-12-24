import type {
  EducationBoard,
  QuickCheckQuestion,
  StudentClass,
  SubjectTrack,
} from './core';

export type ModuleFocusRole =
  | 'FOUNDATION'
  | 'THEORY_DERIVATION'
  | 'VISUAL_MECHANISM'
  | 'NUMERICALS_APPS'
  | 'TRAPS_PYQ';

export type ModuleStatus = 'LOCKED' | 'READY' | 'IN_PROGRESS' | 'COMPLETED';

export interface ChapterModuleSpec {
  moduleNumber: number;
  title: string;
  focusRole: ModuleFocusRole;
  estimatedMin: number;
  seedPrompt: string;
  plannedVisualCount: number;
  checkpoint: [QuickCheckQuestion, QuickCheckQuestion];
  status: ModuleStatus;
}

export interface ChapterPlan {
  chapterId: string;
  studentClass: StudentClass;
  board: EducationBoard;
  subjectTrack: SubjectTrack;
  chapterTitle: string;
  totalEstimatedMin: number;
  modules: ChapterModuleSpec[];

  resumeState: {
    currentModuleNumber: number;
    currentStepNumber: number;
    completedModuleNumbers: number[];
    lastUpdatedIso: string;
  };
}