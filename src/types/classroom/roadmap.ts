import type {
  ClassMatchStatus,
  StudentClass,
  SubjectTrack,
  TimeTier,
  VisualSpec,
} from './core';

export interface GivenDataItem {
  label: string;
  value: string;
  unit?: string;
  signNote?: string;
}

export interface StepOutline {
  stepNumber: number;
  title: string;
  goal: string;
  visualId: string | null;
  wordQuota: number;
  estimatedSec: number;
}

export interface RoadmapPlan {
  lessonId: string;
  question: string;
  studentClass: StudentClass;
  detectedLevel: StudentClass | 'GENERAL';
  subjectTrack: SubjectTrack;

  classMatch: {
    status: ClassMatchStatus;
    noticeStripText: string | null;
    includeInWeeklyExam: boolean;
    adaptedToneNote: string;
  };

  pacing: {
    tier: TimeTier;
    maxDurationSec: number;
    roadmapIntroSec: number;
    transitionPauseSec: 5;
    totalSteps: number;
    maxTotalWords: number;
  };

  questionBreakdown: {
    summary: string;
    conceptIntuition: string;
    givenData?: GivenDataItem[];
    toFind?: string;
  };

  roadmapAudioScript: string;
  visualPlan: VisualSpec[];
  stepOutlines: StepOutline[];
}