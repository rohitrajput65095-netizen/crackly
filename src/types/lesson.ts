import { z } from "zod";

export const LessonPacingTierSchema = z.enum(["quick", "standard", "deep"]);
export type LessonPacingTier = z.infer<typeof LessonPacingTierSchema>;

export const MathVerificationStatusSchema = z.enum([
  "generated",
  "validation_pending",
  "verified",
  "needs_review",
  "failed_validation",
]);
export type MathVerificationStatus = z.infer<
  typeof MathVerificationStatusSchema
>;

export const MathCheckItemSchema = z.object({
  check: z.string().trim().min(1),
  passed: z.boolean(),
  detail: z.string().trim().min(1),
});
export type MathCheckItem = z.infer<typeof MathCheckItemSchema>;

export const MathVerificationReportSchema = z.object({
  status: MathVerificationStatusSchema.default("generated"),
  summary: z.string().trim().min(1),
  problemType: z.string().trim().nullish(),
  claimedAnswer: z.string().trim().nullish(),
  computedAnswer: z.string().trim().nullish(),
  numericError: z.number().finite().nullish(),
  checks: z.array(MathCheckItemSchema).default([]),
  warnings: z.array(z.string().trim().min(1)).default([]),
  retried: z.boolean().default(false),
  verifiedAt: z.number().int().nullish(),
});
export type MathVerificationReport = z.infer<
  typeof MathVerificationReportSchema
>;

export const TeachRequestSchema = z.object({
  stage: z.enum(["full", "roadmap"]).default("full"),
  topic: z.string().trim().min(2).max(3000),
  classLevel: z.number().int().min(1).max(12),
  stream: z
    .enum(["science", "commerce", "arts", "languages-electives"])
    .nullable()
    .optional(),
  subject: z.string().trim().min(1).max(80).default("General"),
  teacherId: z.enum(["aarav", "ananya"]).default("aarav"),
  language: z.enum(["hinglish", "english", "hindi"]).default("hinglish"),
  examMode: z.enum(["board", "competitive"]).default("board"),
});

export type TeachRequest = z.infer<typeof TeachRequestSchema>;

export const ExamPriorityTagSchema = z.enum([
  "board_imp",
  "exam_trap",
  "diagram_must",
  "formula_key",
  "core_concept",
]);
export type ExamPriorityTag = z.infer<typeof ExamPriorityTagSchema>;

export const DiagramLabelSchema = z.object({
  name: z.string().trim().min(1),
  role: z.string().trim().min(1),
});

export const DiagramNodeSchema = z.object({
  id: z.string().trim().min(1),
  label: z.string().trim().min(1),
  sublabel: z.string().trim().nullish(),
  shape: z
    .enum(["chamber", "oval", "box", "circle", "tube"])
    .default("chamber"),
  x: z.coerce.number().min(8).max(92).default(50),
  y: z.coerce.number().min(8).max(92).default(50),
  w: z.coerce.number().min(10).max(34).default(18),
  h: z.coerce.number().min(8).max(26).default(13),
  tone: z
    .enum(["neutral", "blue", "red", "green", "amber"])
    .default("neutral"),
  stepNumber: z.coerce.number().int().min(1).nullish(),
  role: z.string().trim().nullish(),
});
export type DiagramNode = z.infer<typeof DiagramNodeSchema>;

export const DiagramFlowSchema = z.object({
  fromId: z.string().trim().min(1),
  toId: z.string().trim().min(1),
  label: z.string().trim().nullish(),
  tone: z.enum(["blue", "red", "green", "amber", "ink"]).default("ink"),
  stepNumber: z.coerce.number().int().min(1).nullish(),
  animated: z.boolean().default(true),
});
export type DiagramFlow = z.infer<typeof DiagramFlowSchema>;

export const DiagramBlueprintSchema = z.object({
  caption: z.string().trim().nullish(),
  nodes: z.array(DiagramNodeSchema).min(2),
  flows: z.array(DiagramFlowSchema).default([]),
  drawingSteps: z.array(z.string().trim().min(1)).default([]),
});
export type DiagramBlueprint = z.infer<typeof DiagramBlueprintSchema>;

export const GivenItemSchema = z.object({
  symbol: z.string().trim().min(1),
  value: z.string().trim().min(1),
  meaning: z.string().trim().min(1),
});
export type GivenItem = z.infer<typeof GivenItemSchema>;

export const GalvanicCellSpecSchema = z.object({
  anodeMetal: z.string().trim().min(1).default("Zn"),
  anodeIon: z.string().trim().min(1).default("Zn^{2+}"),
  anodeConc: z.coerce.number().positive().max(100).default(0.01),
  anodeE0: z.coerce.number().min(-5).max(5).default(-0.76),
  anodeElectrons: z.coerce.number().int().min(1).max(6).default(2),
  cathodeMetal: z.string().trim().min(1).default("Cu"),
  cathodeIon: z.string().trim().min(1).default("Cu^{2+}"),
  cathodeConc: z.coerce.number().positive().max(100).default(0.1),
  cathodeE0: z.coerce.number().min(-5).max(5).default(0.34),
  cathodeElectrons: z.coerce.number().int().min(1).max(6).default(2),
  rtByF: z.coerce.number().positive().max(0.2).default(0.0591),
  temperatureK: z.coerce.number().positive().max(1000).default(298),
  saltBridge: z.string().trim().default("KCl"),
});
export type GalvanicCellSpec = z.infer<typeof GalvanicCellSpecSchema>;

export const FunctionPlotSpecSchema = z.object({
  expression: z.string().trim().min(1),
  label: z.string().trim().default("f(x)"),
  secondExpression: z.string().trim().nullish(),
  secondLabel: z.string().trim().nullish(),
  xMin: z.coerce.number().default(-2),
  xMax: z.coerce.number().default(5),
  shadeFrom: z.coerce.number().nullish(),
  shadeTo: z.coerce.number().nullish(),
  yLabel: z.string().trim().default("y"),
  xLabel: z.string().trim().default("x"),
  xPiTicks: z.boolean().default(false),
  keyPoints: z
    .array(
      z.object({
        x: z.coerce.number(),
        y: z.coerce.number().nullish(),
        label: z.string().trim(),
      })
    )
    .default([]),
});
export type FunctionPlotSpec = z.infer<typeof FunctionPlotSpecSchema>;

export const LinearConstraintSchema = z.object({
  a: z.coerce.number(),
  b: z.coerce.number(),
  op: z.enum(["<=", ">="]).default("<="),
  rhs: z.coerce.number(),
  label: z.string().trim().optional(),
});
export type LinearConstraint = z.infer<typeof LinearConstraintSchema>;

export const LinearProgramSpecSchema = z.object({
  sense: z.enum(["max", "min"]).default("max"),
  cx: z.coerce.number(),
  cy: z.coerce.number(),
  objectiveLabel: z.string().trim().optional(),
  constraints: z.array(LinearConstraintSchema).min(1),
  nonNegative: z.boolean().default(true),
  xLabel: z.string().trim().default("x"),
  yLabel: z.string().trim().default("y"),
});
export type LinearProgramSpec = z.infer<typeof LinearProgramSpecSchema>;

export const ElectricFieldSpecSchema = z.object({
  charges: z
    .array(
      z.object({
        qMicroC: z.coerce.number(),
        x: z.coerce.number(),
        label: z.string().trim().optional(),
      })
    )
    .min(1),
  nullPointX: z.coerce.number().nullish(),
  unitLabel: z.string().trim().default("m"),
});
export type ElectricFieldSpec = z.infer<typeof ElectricFieldSpecSchema>;

export const ProcessFlowNodeSchema = z.object({
  stage: z.string().trim().min(1),
  subtitle: z.string().trim().nullish(),
  detail: z.string().trim().min(1),
  tag: z.string().trim().nullish(),
  stepNumber: z.coerce.number().int().min(1).nullish(),
});
export type ProcessFlowNode = z.infer<typeof ProcessFlowNodeSchema>;

export const ProcessFlowSpecSchema = z.object({
  nodes: z.array(ProcessFlowNodeSchema).min(2),
  outcome: z.string().trim().nullish(),
});
export type ProcessFlowSpec = z.infer<typeof ProcessFlowSpecSchema>;

export const VisualSpecSchema = z.object({
  type: z.enum([
    "galvanic_cell",
    "function_plot",
    "linear_program",
    "electric_field",
    "process_flow",
  ]),
  title: z.string().trim().min(1),
  caption: z.string().trim().nullish(),
  galvanicCell: GalvanicCellSpecSchema.nullish(),
  functionPlot: FunctionPlotSpecSchema.nullish(),
  linearProgram: LinearProgramSpecSchema.nullish(),
  electricField: ElectricFieldSpecSchema.nullish(),
  processFlow: ProcessFlowSpecSchema.nullish(),
});
export type VisualSpec = z.infer<typeof VisualSpecSchema>;

// Beat-by-beat visual + voice reveal unit inside each step
export const LessonBeatKindSchema = z.enum([
  "bullet",
  "formula",
  "example",
  "trap",
  "diagram_focus",
  "table_row",
]);
export type LessonBeatKind = z.infer<typeof LessonBeatKindSchema>;

export const LessonBeatSchema = z.object({
  beatId: z.string().trim().min(1),
  kind: LessonBeatKindSchema.default("bullet"),
  label: z.string().trim().nullish(),
  text: z.string().trim().min(1),
  highlightTerms: z.array(z.string().trim().min(1)).default([]),
  mathLatex: z.string().trim().nullish(),
  diagramFocus: z.string().trim().nullish(),
  speech: z.string().trim().min(1),
  voiceScript: z.string().trim().nullish(),
});
export type LessonBeat = z.infer<typeof LessonBeatSchema>;

export const RecapRowSchema = z.object({
  concept: z.string().trim().min(1),
  keyPoint: z.string().trim().min(1),
  formulaOrExample: z.string().trim().nullish(),
});
export type RecapRow = z.infer<typeof RecapRowSchema>;

export const LessonStepSchema = z.object({
  stepNumber: z.coerce.number().int().min(1).default(1),
  title: z.string().trim().min(1),
  speech: z.string().trim().min(1),
  voiceScript: z.string().trim().nullish(),
  boardHeading: z.string().trim().min(1),
  explanation: z.string().trim().min(1),
  mathLatex: z.string().trim().nullish(),
  whyThisStep: z.string().trim().nullish(),
  takeaway: z.string().trim().nullish(),
  priorityTag: ExamPriorityTagSchema.nullish(),
  ncertKeywords: z.array(z.string().trim().min(1)).default([]),
  microBreakdown: z.array(z.string().trim().min(1)).default([]),
  boardLines: z.array(z.string().trim().min(1)).default([]),
  highlightFormula: z.string().trim().nullish(),
  realLifeExample: z.string().trim().nullish(),
  diagramFocus: z.string().trim().nullish(),
  noteHeading: z.string().trim().min(1),
  noteBullets: z.array(z.string().trim().min(1)).default([]),
  beats: z.array(LessonBeatSchema).optional(),
});
export type LessonStep = z.infer<typeof LessonStepSchema>;

export const WorkedExampleSchema = z.object({
  title: z.string().trim().min(1),
  problem: z.string().trim().min(1),
  steps: z.array(z.string().trim().min(1)).min(1),
  finalAnswer: z.string().trim().min(1),
});

export const KeyTermSchema = z.object({
  term: z.string().trim().min(1),
  definition: z.string().trim().min(1),
});

export const ExamNotesSchema = z.object({
  coreDefinition: z.string().trim().min(1),
  flowSummary: z.array(z.string().trim().min(1)).default([]),
  examAnswer: z.string().trim().nullish(),
  keyFormulas: z.array(z.string().trim().min(1)).default([]),
  comparisonTitle: z.string().trim().nullish(),
  comparisonHeaders: z.array(z.string().trim().min(1)).default([]),
  comparisonRows: z.array(z.array(z.string().trim())).default([]),
  commonMistakes: z.array(z.string().trim().min(1)).default([]),
  memoryTrick: z.string().trim().nullish(),
  boardExamTip: z.string().trim().nullish(),
});

export const QuickCheckSchema = z.object({
  question: z.string().trim().min(1),
  options: z.array(z.string().trim().min(1)).min(2),
  answerIndex: z.coerce.number().int().min(0).default(0),
  explanation: z.string().trim().min(1),
  verificationStatus: MathVerificationStatusSchema.optional(),
});

export const SyllabusCheckSchema = z.object({
  status: z
    .enum([
      "in_syllabus",
      "foundation_lower_class",
      "advanced_higher_class",
      "different_subject",
    ])
    .default("in_syllabus"),
  message: z.string().trim().nullish(),
  recommendedTopics: z.array(z.string().trim().min(1)).default([]),
});
export type SyllabusCheck = z.infer<typeof SyllabusCheckSchema>;

export const LessonPlanSchema = z.object({
  mode: z.enum(["concept", "problem"]).default("concept"),
  syllabusCheck: SyllabusCheckSchema.optional(),
  visualSpec: VisualSpecSchema.nullish(),
  title: z.string().trim().min(1),
  subject: z.string().trim().min(1),
  classLevel: z.coerce.number().int().min(1).max(12).default(10),
  summary: z.string().trim().min(1),
  problemStatement: z.string().trim().nullish(),
  conceptIntuition: z.string().trim().nullish(),
  givenData: z.array(GivenItemSchema).default([]),
  finalAnswer: z.string().trim().nullish(),
  verificationNote: z.string().trim().nullish(),
  mathVerification: MathVerificationReportSchema.nullish(),
  needsDiagram: z.boolean().default(false),
  diagramTitle: z.string().trim().nullish(),
  diagramSearchQuery: z.string().trim().nullish(),
  diagramPrompt: z.string().trim().nullish(),
  diagramLabels: z.array(DiagramLabelSchema).default([]),
  diagramBlueprint: DiagramBlueprintSchema.nullish(),
  steps: z.array(LessonStepSchema).min(1),
  workedExample: WorkedExampleSchema.nullish(),
  examNotes: ExamNotesSchema,
  keyTerms: z.array(KeyTermSchema).default([]),
  quickChecks: z.array(QuickCheckSchema).default([]),
  pacingTier: LessonPacingTierSchema.nullish(),
  estimatedMinutes: z.coerce.number().min(1).max(12).nullish(),
  recapRows: z.array(RecapRowSchema).optional(),
  nextTopicSuggestion: z.string().trim().nullish(),
});
export type LessonPlan = z.infer<typeof LessonPlanSchema>;

// ============================================================================
// 2-STAGE FAST CLASSROOM SCHEMAS (Stage 1: Roadmap -> Stage 2: Step -> Wrapup)
// ============================================================================

export const RoadmapStepOutlineSchema = z.object({
  stepNumber: z.coerce.number().int().min(1),
  title: z.string().trim().min(1),
  goal: z.string().trim().min(1),
  estimatedSec: z.coerce.number().int().min(20).max(180).default(60),
  diagramFocus: z.string().trim().nullish(),
});
export type RoadmapStepOutline = z.infer<typeof RoadmapStepOutlineSchema>;

export const LessonRoadmapSchema = z.object({
  mode: z.enum(["concept", "problem"]).default("concept"),
  syllabusCheck: SyllabusCheckSchema.optional(),
  title: z.string().trim().min(1),
  subject: z.string().trim().min(1),
  classLevel: z.coerce.number().int().min(1).max(12).default(10),
  summary: z.string().trim().min(1),
  problemStatement: z.string().trim().nullish(),
  conceptIntuition: z.string().trim().nullish(),
  givenData: z.array(GivenItemSchema).default([]),
  pacingTier: LessonPacingTierSchema.default("standard"),
  estimatedMinutes: z.coerce.number().min(1.5).max(8).default(4),
  needsDiagram: z.boolean().default(false),
  diagramTitle: z.string().trim().nullish(),
  diagramSearchQuery: z.string().trim().nullish(),
  diagramPrompt: z.string().trim().nullish(),
  diagramLabels: z.array(DiagramLabelSchema).default([]),
  visualSpec: VisualSpecSchema.nullish(),
  steps: z.array(RoadmapStepOutlineSchema).min(2).max(5),
  nextTopicSuggestion: z.string().trim().nullish(),
});
export type LessonRoadmap = z.infer<typeof LessonRoadmapSchema>;

export const TeachStepRequestSchema = z.object({
  stage: z.literal("step"),
  topic: z.string().trim().min(2).max(3000),
  lessonTitle: z.string().trim().min(1).max(300),
  mode: z.enum(["concept", "problem"]).default("concept"),
  classLevel: z.number().int().min(1).max(12),
  stream: z
    .enum(["science", "commerce", "arts", "languages-electives"])
    .nullable()
    .optional(),
  subject: z.string().trim().min(1).max(80).default("General"),
  teacherId: z.enum(["aarav", "ananya"]).default("aarav"),
  language: z.enum(["hinglish", "english", "hindi"]).default("hinglish"),
  examMode: z.enum(["board", "competitive"]).default("board"),
  pacingTier: LessonPacingTierSchema.default("standard"),
  stepNumber: z.number().int().min(1).max(6),
  totalSteps: z.number().int().min(1).max(6),
  stepTitle: z.string().trim().min(1).max(200),
  stepGoal: z.string().trim().min(1).max(400),
  previousStepTitles: z.array(z.string().trim()).default([]),
  previousStepEquations: z.array(z.string().trim()).default([]),
  diagramLabels: z.array(z.string().trim()).default([]),
  diagramFocusHint: z.string().trim().nullish(),
});
export type TeachStepRequest = z.infer<typeof TeachStepRequestSchema>;

export const TeachWrapupRequestSchema = z.object({
  stage: z.literal("wrapup"),
  topic: z.string().trim().min(2).max(3000),
  lessonTitle: z.string().trim().min(1).max(300),
  mode: z.enum(["concept", "problem"]).default("concept"),
  classLevel: z.number().int().min(1).max(12),
  subject: z.string().trim().min(1).max(80).default("General"),
  teacherId: z.enum(["aarav", "ananya"]).default("aarav"),
  language: z.enum(["hinglish", "english", "hindi"]).default("hinglish"),
  examMode: z.enum(["board", "competitive"]).default("board"),
  stepHeadings: z.array(z.string().trim().min(1)).default([]),
  stepMathLatex: z.array(z.string().trim()).default([]),
  finalAnswer: z.string().trim().nullish(),
});
export type TeachWrapupRequest = z.infer<typeof TeachWrapupRequestSchema>;

export const LessonWrapupSchema = z.object({
  finalAnswer: z.string().trim().nullish(),
  verificationNote: z.string().trim().nullish(),
  mathVerification: MathVerificationReportSchema.nullish(),
  workedExample: WorkedExampleSchema.nullish(),
  examNotes: ExamNotesSchema,
  keyTerms: z.array(KeyTermSchema).default([]),
  quickChecks: z.array(QuickCheckSchema).default([]),
  recapRows: z.array(RecapRowSchema).default([]),
  nextTopicSuggestion: z.string().trim().nullish(),
});
export type LessonWrapup = z.infer<typeof LessonWrapupSchema>;

export const DiagramRequestSchema = z.object({
  topic: z.string().trim().min(2).max(3000),
  subject: z.string().trim().max(80).default("Science"),
  classLevel: z.number().int().min(1).max(12).default(10),
  diagramTitle: z.string().trim().nullish(),
  diagramSearchQuery: z.string().trim().nullish(),
  diagramPrompt: z.string().trim().nullish(),
  labels: z.array(z.string().trim().min(1)).default([]),
});

export const SpeakRequestSchema = z.object({
  text: z.string().trim().min(1).max(2000),
  teacherId: z.enum(["aarav", "ananya"]).default("aarav"),
  language: z.enum(["hinglish", "english", "hindi"]).default("hinglish"),
});

export type TeachApiErrorCode =
  | "INVALID_REQUEST"
  | "MISSING_API_KEY"
  | "RATE_LIMITED"
  | "AUTH_ERROR"
  | "INVALID_AI_OUTPUT"
  | "UPSTREAM_ERROR";

export type TeachApiResponse =
  | { ok: true; source: "gemini"; model: string; lesson: LessonPlan }
  | { ok: false; error: TeachApiErrorCode; message: string };

export type TeachRoadmapApiResponse =
  | {
      ok: true;
      source: "gemini";
      stage: "roadmap";
      model: string;
      roadmap: LessonRoadmap;
    }
  | { ok: false; error: TeachApiErrorCode; message: string };

export type TeachStepApiResponse =
  | {
      ok: true;
      source: "gemini";
      stage: "step";
      model: string;
      step: LessonStep;
    }
  | { ok: false; error: TeachApiErrorCode; message: string };

export type TeachWrapupApiResponse =
  | {
      ok: true;
      source: "gemini";
      stage: "wrapup";
      model: string;
      wrapup: LessonWrapup;
    }
  | { ok: false; error: TeachApiErrorCode; message: string };

export type DiagramApiResponse =
  | { ok: true; model: string; mimeType: string; imageDataUrl: string }
  | { ok: false; notFound?: boolean; message: string };

export const DoubtRequestSchema = z.object({
  question: z.string().trim().min(1).max(1000),
  kind: z.enum(["step_doubt", "keyword"]).default("step_doubt"),
  lessonTitle: z.string().trim().min(1).max(300),
  stepHeading: z.string().trim().max(300).optional(),
  stepExplanation: z.string().trim().max(2500).optional(),
  subject: z.string().trim().max(80).default("General"),
  classLevel: z.number().int().min(1).max(12).default(10),
  teacherId: z.enum(["aarav", "ananya"]).default("aarav"),
  language: z.enum(["hinglish", "english", "hindi"]).default("hinglish"),
});
export type DoubtRequest = z.infer<typeof DoubtRequestSchema>;

export type DoubtApiResponse =
  | { ok: true; answer: string; quickTip: string | null; model: string }
  | { ok: false; message: string };