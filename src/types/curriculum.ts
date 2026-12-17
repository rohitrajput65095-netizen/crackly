export type ClassBandId = "class-1-5" | "class-6-10" | "class-11-12";

export type StreamId =
  | "science"
  | "commerce"
  | "arts"
  | "languages-electives";

export type TeacherId = "aarav" | "ananya";

export type LanguageMode = "hinglish" | "english" | "hindi";

export type ExamMode = "board" | "competitive";

export interface StreamOption {
  id: StreamId;
  label: string;
  shortLabel: string;
  description: string;
  subjects: string[];
  competitiveTags?: string[];
}

export interface ClassBandOption {
  id: ClassBandId;
  label: string;
  subtitle: string;
  classes: number[];
  defaultSubjects?: string[];
  streams?: StreamOption[];
}

export interface TeacherProfile {
  id: TeacherId;
  name: string;
  tagline: string;
  style: string;
  greetingHinglish: string;
}