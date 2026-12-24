import type { EducationBoard, QuickCheckQuestion, StudentClass } from './core';
import type { GivenDataItem } from './roadmap';
import type { BoardLine } from './step';

export type PdfExportMode =
  | 'TOPIC_NOTES'
  | 'CURIOSITY_NOTES'
  | 'CHAPTER_BOOKLET';

export interface PdfVisualAsset {
  figLabel: string;
  title: string;
  svgMarkup?: string;
  imageDataUrl?: string;
  labels: string[];
}

export interface PdfStepBlock {
  heading: string;
  subHeading?: string;
  lines: BoardLine[];
  memoryAnchor?: string | null;
}

export interface PdfFormulaItem {
  name: string;
  latex: string;
  note?: string;
}

export interface PdfDoubtRecord {
  atStep: number;
  question: string;
  answer: string;
}

export interface PdfExportPayload {
  exportMode: PdfExportMode;
  fileName: string;

  meta: {
    title: string;
    studentClass: StudentClass;
    subjectLabel: string;
    board?: EducationBoard;
    generatedAtIso: string;
    includeExaminerMarks: boolean;
  };

  headerBlock: {
    questionStatement?: string;
    classNotice?: string | null;
    conceptIntuition: string;
    givenData?: GivenDataItem[];
  };

  visuals: PdfVisualAsset[];
  blocks: PdfStepBlock[];
  formulaSheet: PdfFormulaItem[];
  examTraps: string[];
  studentDoubts: PdfDoubtRecord[];
  quickCheck: QuickCheckQuestion[];
}