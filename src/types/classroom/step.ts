import type { QuickCheckQuestion, SubjectTrack } from './core';

export type BoardLineKind =
  | 'CONCEPT'
  | 'FORMULA'
  | 'CALCULATION'
  | 'FLOW_NODE'
  | 'KEYWORD'
  | 'EXAM_TRAP';

export interface BoardLine {
  id: string;
  kind: BoardLineKind;
  text: string;
  latex?: string;
  examMarksTag?: string;
  isNcertKeyword?: boolean;
  tappableTerms?: Array<{
    term: string;
    shortMeaning: string;
  }>;
}

export interface VoiceSyncCue {
  lineId: string;
  approxStartSec: number;
}

export interface DeepStepPayload {
  lessonId: string;
  stepNumber: number;
  title: string;
  subjectTrack: SubjectTrack;

  activeVisualId: string | null;
  visualHighlightLabels?: string[];

  boardLines: BoardLine[];

  voiceScript: {
    text: string;
    wordCount: number;
    lineSyncCues: VoiceSyncCue[];
  };

  memoryAnchor: {
    heading: 'Kabhi Mat Bhoolna';
    text: string;
  } | null;

  examTrap?: string | null;

  transitionToNext: {
    teaserLine: string;
    pauseSec: 5;
  } | null;

  finalQuickCheck?: QuickCheckQuestion[];
}