import { z } from "zod";

/**
 * Phase 1 Canonical Lesson Contract (Single Source of Truth)
 * Board LaTeX, subtitles, narration, wrap-up, and PDF export must all read
 * from this frozen payload—never re-compute answers independently.
 */

export const LanguageModeSchema = z.enum(["hinglish", "english", "hindi"]);
export type ContractLanguageMode = z.infer<typeof LanguageModeSchema>;

export const ProblemTypeSchema = z.enum([
  "optimization",
  "curve_tangent",
  "integral",
  "algebra",
  "geometry",
  "physics_numerical",
  "conceptual",
  "general",
]);
export type ProblemType = z.infer<typeof ProblemTypeSchema>;

export const VerificationStatusSchema = z.enum([
  "verified",
  "unbounded_or_ill_posed",
  "needs_review",
  "not_applicable",
]);
export type VerificationStatus = z.infer<typeof VerificationStatusSchema>;

export const ProblemSpecSchema = z.object({
  rawPrompt: z.string().trim().min(1),
  normalizedPrompt: z.string().trim().min(1),
  classLevel: z.number().int().min(1).max(12),
  subject: z.string().trim().min(1),
  language: LanguageModeSchema,
  problemType: ProblemTypeSchema,
  domainInterval: z.string().trim().min(1).nullable().default(null),
  singularitiesChecked: z.boolean().default(false),
});
export type ProblemSpec = z.infer<typeof ProblemSpecSchema>;

export const ValidatorWarningSchema = z.object({
  code: z.string().trim().min(1),
  /** Must strictly match ProblemSpec.problemType to prevent cross-topic warning leaks */
  problemType: ProblemTypeSchema,
  message: z.string().trim().min(1),
});
export type ValidatorWarning = z.infer<typeof ValidatorWarningSchema>;

export const VisualGateSchema = z.object({
  allowed: z.boolean(),
  visualType: z.string().trim().min(1).nullable().default(null),
});
export type VisualGate = z.infer<typeof VisualGateSchema>;

export const CanonicalStepSchema = z.object({
  stepIndex: z.number().int().min(1),
  title: z.string().trim().min(1),
  boardLatex: z.array(z.string().trim().min(1)).default([]),
  subtitleText: z.string().trim().min(1),
  narrationText: z.string().trim().min(1),
  visualGate: VisualGateSchema.default({ allowed: false, visualType: null }),
});
export type CanonicalStep = z.infer<typeof CanonicalStepSchema>;

export const FinalVerdictSchema = z.object({
  status: VerificationStatusSchema,
  /** Must be null when status is "unbounded_or_ill_posed" (never fabricate a finite value) */
  lockedAnswerLatex: z.string().trim().min(1).nullable(),
  lockedAnswerPlain: z.string().trim().min(1),
  reasoningSummary: z.string().trim().min(1),
  singularityReason: z.string().trim().min(1).nullable().default(null),
  validatorWarning: ValidatorWarningSchema.nullable().default(null),
});
export type FinalVerdict = z.infer<typeof FinalVerdictSchema>;

export const CanonicalLessonPayloadSchema = z
  .object({
    schemaVersion: z.literal(1).default(1),
    sessionId: z.string().trim().min(1),
    problemSpec: ProblemSpecSchema,
    steps: z.array(CanonicalStepSchema),
    finalVerdict: FinalVerdictSchema,
    verificationStatus: VerificationStatusSchema,
    /** Only true once steps exist and verificationStatus + finalVerdict are settled */
    isComplete: z.boolean(),
  })
  .superRefine((payload, ctx) => {
    // Rule 1: Root verificationStatus and finalVerdict.status must never diverge
    if (payload.verificationStatus !== payload.finalVerdict.status) {
      ctx.addIssue({
        code: "custom",
        path: ["verificationStatus"],
        message:
          "Root verificationStatus must match finalVerdict.status exactly.",
      });
    }

    // Rule 2: Unbounded / ill-posed problems cannot lock a fake finite LaTeX answer
    if (payload.verificationStatus === "unbounded_or_ill_posed") {
      if (payload.finalVerdict.lockedAnswerLatex !== null) {
        ctx.addIssue({
          code: "custom",
          path: ["finalVerdict", "lockedAnswerLatex"],
          message:
            "unbounded_or_ill_posed status requires lockedAnswerLatex to be null.",
        });
      }
      if (!payload.finalVerdict.singularityReason) {
        ctx.addIssue({
          code: "custom",
          path: ["finalVerdict", "singularityReason"],
          message:
            "unbounded_or_ill_posed status requires an explicit singularityReason.",
        });
      }
    }

    // Rule 3: Non-numerical/conceptual lessons cannot carry math validator warnings
    if (
      payload.verificationStatus === "not_applicable" &&
      payload.finalVerdict.validatorWarning !== null
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["finalVerdict", "validatorWarning"],
        message:
          "not_applicable lessons must not attach a math validatorWarning.",
      });
    }

    // Rule 4: Problem-scoped warning guard (prevents ellipse warnings leaking onto tangent problems)
    if (
      payload.finalVerdict.validatorWarning &&
      payload.finalVerdict.validatorWarning.problemType !==
        payload.problemSpec.problemType
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["finalVerdict", "validatorWarning", "problemType"],
        message: `Warning scope "${payload.finalVerdict.validatorWarning.problemType}" does not match problemType "${payload.problemSpec.problemType}".`,
      });
    }

    // Rule 5: 100% completion gate requires at least one step
    if (payload.isComplete && payload.steps.length === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["isComplete"],
        message: "Lesson cannot be marked complete without rendered steps.",
      });
    }
  });

export type CanonicalLessonPayload = z.infer<
  typeof CanonicalLessonPayloadSchema
>;

/**
 * Parse and freeze a canonical lesson payload.
 * Throws a ZodError if any Phase 1 invariant is violated.
 */
export function parseCanonicalLessonPayload(
  input: unknown
): Readonly<CanonicalLessonPayload> {
  const parsed = CanonicalLessonPayloadSchema.parse(input);
  return Object.freeze(parsed);
}

/**
 * Read-only Wrap-Up view derived strictly from the locked payload.
 * Guarantees wrap-up can never disagree with board steps or PDF export.
 */
export function toWrapUpView(payload: Readonly<CanonicalLessonPayload>) {
  return Object.freeze({
    sessionId: payload.sessionId,
    subject: payload.problemSpec.subject,
    classLevel: payload.problemSpec.classLevel,
    verificationStatus: payload.verificationStatus,
    lockedAnswerLatex: payload.finalVerdict.lockedAnswerLatex,
    lockedAnswerPlain: payload.finalVerdict.lockedAnswerPlain,
    reasoningSummary: payload.finalVerdict.reasoningSummary,
    singularityReason: payload.finalVerdict.singularityReason,
    validatorWarning: payload.finalVerdict.validatorWarning,
    stepCount: payload.steps.length,
    isComplete: payload.isComplete,
  });
}

/**
 * Read-only Revision PDF view derived strictly from the locked payload.
 * Uses the exact same lockedAnswer and step sequence as Wrap-Up.
 */
export function toPdfExportView(payload: Readonly<CanonicalLessonPayload>) {
  return Object.freeze({
    sessionId: payload.sessionId,
    title: payload.problemSpec.normalizedPrompt,
    meta: Object.freeze({
      classLevel: payload.problemSpec.classLevel,
      subject: payload.problemSpec.subject,
      language: payload.problemSpec.language,
      problemType: payload.problemSpec.problemType,
      verificationStatus: payload.verificationStatus,
    }),
    steps: Object.freeze(
      payload.steps.map((s) =>
        Object.freeze({
          stepIndex: s.stepIndex,
          title: s.title,
          boardLatex: Object.freeze([...s.boardLatex]),
          summary: s.subtitleText,
        })
      )
    ),
    lockedAnswerLatex: payload.finalVerdict.lockedAnswerLatex,
    lockedAnswerPlain: payload.finalVerdict.lockedAnswerPlain,
    reasoningSummary: payload.finalVerdict.reasoningSummary,
    singularityReason: payload.finalVerdict.singularityReason,
    warningBanner: payload.finalVerdict.validatorWarning?.message ?? null,
  });
}