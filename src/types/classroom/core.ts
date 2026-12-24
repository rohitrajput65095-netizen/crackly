export type StudentClass = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12;

export type EducationBoard = 'CBSE' | 'ICSE' | 'STATE' | 'JEE_NEET';

export type SubjectTrack =
  | 'PHYSICS_PCHEM'
  | 'BIOLOGY'
  | 'MATHS'
  | 'ORG_INORG_CHEM'
  | 'GENERAL_UNIVERSAL';

export type TimeTier = 'QUICK' | 'STANDARD' | 'DEEP';

export type ClassMatchStatus =
  | 'SAME_CLASS'
  | 'HIGHER_CLASS'
  | 'LOWER_CLASS'
  | 'BONUS_TOPIC';

export type VisualEngineType =
  | 'PARAMETRIC_SVG'
  | 'VERIFIED_DIAGRAM'
  | 'VECTOR_FLOWCHART';

export interface WhatIfSlider {
  id: string;
  label: string;
  symbol: string;
  unit: string;
  min: number;
  max: number;
  step: number;
  defaultValue: number;
}

export interface VisualSpec {
  visualId: string;
  figLabel: string;
  title: string;
  engine: VisualEngineType;
  templateKey?: string;
  params?: Record<string, number | string>;
  labels: string[];
  sliders?: WhatIfSlider[];
}

export interface QuickCheckQuestion {
  id: string;
  question: string;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  explanation: string;
}