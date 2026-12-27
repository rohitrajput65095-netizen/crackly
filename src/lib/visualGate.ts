import type {
  ProblemSpec,
  ProblemType,
  VerificationStatus,
  VisualGate,
} from "./lessonContract";

export type KnownVisualType =
  | "ellipse_optimization"
  | "integral_area_slider"
  | "ray_optics_lens"
  | "parabola_conic"
  | "nephron_counter_current"
  | "wave_motion"
  | "quadratic_roots_plot";

export type VisualBlockCode =
  | "UNBOUNDED_PROBLEM_VISUAL_BLOCKED"
  | "UNKNOWN_OR_UNREGISTERED_VISUAL"
  | "PROBLEM_TYPE_MISMATCH"
  | "TOPIC_KEYWORD_MISMATCH"
  | "NO_MATCHING_VISUAL";

export interface VisualGateDecision {
  gate: Readonly<VisualGate>;
  allowed: boolean;
  visualType: KnownVisualType | null;
  blockCode: VisualBlockCode | null;
  blockedReason: string | null;
}

interface VisualRule {
  visualType: KnownVisualType;
  allowedProblemTypes: readonly ProblemType[];
  promptPattern: RegExp;
  excludePattern?: RegExp;
}

const VISUAL_RULES: readonly VisualRule[] = [
  {
    visualType: "ellipse_optimization",
    allowedProblemTypes: ["optimization", "geometry"],
    promptPattern:
      /\bellipse\b(?=.*\b(?:rectangle|inscribed|area|max|min|optimi[sz]))|(?:\b(?:rectangle|inscribed|area|max|min|optimi[sz])\b.*\bellipse\b)/i,
  },
  {
    visualType: "integral_area_slider",
    allowedProblemTypes: ["integral"],
    promptPattern:
      /\b(?:integral|integrate|integration|definite\s+integral|area\s+under|riemann)\b|∫|\\int/i,
  },
  {
    visualType: "ray_optics_lens",
    allowedProblemTypes: ["physics_numerical", "conceptual"],
    promptPattern:
      /\b(?:convex\s+lens|concave\s+lens|ray\s+diagram|lens\s+formula|refraction\s+through|optical\s+centre|focal\s+length|image\s+formation)\b/i,
  },
  {
    visualType: "parabola_conic",
    allowedProblemTypes: ["geometry", "curve_tangent", "algebra"],
    promptPattern:
      /\bparabola\b|y\s*\^\s*2\s*=\s*\d*\s*x|x\s*\^\s*2\s*=\s*\d*\s*y/i,
  },
  {
    visualType: "nephron_counter_current",
    allowedProblemTypes: ["conceptual"],
    promptPattern:
      /\b(?:loop\s+of\s+henle|nephron|vasa\s+recta|counter[\s-]?current)\b/i,
  },
  {
    visualType: "wave_motion",
    allowedProblemTypes: ["physics_numerical", "conceptual"],
    promptPattern:
      /\b(?:transverse\s+wave|longitudinal\s+wave|standing\s+wave|simple\s+harmonic|wavelength|y\s*=\s*a\s*sin)\b/i,
  },
  {
    visualType: "quadratic_roots_plot",
    allowedProblemTypes: ["algebra"],
    promptPattern:
      /\b(?:quadratic|middle\s+term|factori[sz](?:e|ation)|roots)\b|x\s*\^\s*2\s*[+-][^=]*=\s*0/i,
    excludePattern: /\btangents?\b|\bellipse\b|\bintegral\b/i,
  },
];

const VISUAL_RULE_MAP = new Map<string, VisualRule>(
  VISUAL_RULES.map((r) => [r.visualType, r])
);

function blockedDecision(
  blockCode: VisualBlockCode,
  blockedReason: string
): VisualGateDecision {
  return Object.freeze({
    gate: Object.freeze({ allowed: false, visualType: null }),
    allowed: false,
    visualType: null,
    blockCode,
    blockedReason,
  });
}

function allowedDecision(visualType: KnownVisualType): VisualGateDecision {
  return Object.freeze({
    gate: Object.freeze({ allowed: true, visualType }),
    allowed: true,
    visualType,
    blockCode: null,
    blockedReason: null,
  });
}

function matchesRule(rule: VisualRule, spec: ProblemSpec): boolean {
  if (!rule.allowedProblemTypes.includes(spec.problemType)) {
    return false;
  }
  if (rule.excludePattern && rule.excludePattern.test(spec.normalizedPrompt)) {
    return false;
  }
  return rule.promptPattern.test(spec.normalizedPrompt);
}

/**
 * Deterministically picks the single topic-gated visual allowed for a ProblemSpec.
 * Returns { allowed: false, visualType: null } whenever the problem is unbounded
 * or has no exact matching interactive visual.
 */
export function resolveVisualGate(
  spec: ProblemSpec,
  verificationStatus?: VerificationStatus
): VisualGateDecision {
  if (verificationStatus === "unbounded_or_ill_posed") {
    return blockedDecision(
      "UNBOUNDED_PROBLEM_VISUAL_BLOCKED",
      "Interactive area/optimization visuals are disabled for unbounded or ill-posed problems."
    );
  }

  for (const rule of VISUAL_RULES) {
    if (matchesRule(rule, spec)) {
      return allowedDecision(rule.visualType);
    }
  }

  return blockedDecision(
    "NO_MATCHING_VISUAL",
    `No interactive visual registered for problemType "${spec.problemType}" and topic "${spec.normalizedPrompt}".`
  );
}

/**
 * Validates an LLM-requested or UI-requested visual type against the strict allowlist.
 * Prevents stray integral/curvature sliders or cross-subject diagram hallucinations.
 */
export function validateRequestedVisual(
  spec: ProblemSpec,
  requestedVisualType: string | null | undefined,
  verificationStatus?: VerificationStatus
): VisualGateDecision {
  if (!requestedVisualType || !requestedVisualType.trim()) {
    return blockedDecision(
      "NO_MATCHING_VISUAL",
      "No visualType requested."
    );
  }

  if (verificationStatus === "unbounded_or_ill_posed") {
    return blockedDecision(
      "UNBOUNDED_PROBLEM_VISUAL_BLOCKED",
      `Blocked "${requestedVisualType}" because the problem is unbounded or ill-posed.`
    );
  }

  const normalizedKey = requestedVisualType.trim().toLowerCase();
  const rule = VISUAL_RULE_MAP.get(normalizedKey);

  if (!rule) {
    return blockedDecision(
      "UNKNOWN_OR_UNREGISTERED_VISUAL",
      `Blocked unregistered visual "${requestedVisualType}".`
    );
  }

  if (!rule.allowedProblemTypes.includes(spec.problemType)) {
    return blockedDecision(
      "PROBLEM_TYPE_MISMATCH",
      `Visual "${rule.visualType}" is not permitted for problemType "${spec.problemType}".`
    );
  }

  if (
    (rule.excludePattern && rule.excludePattern.test(spec.normalizedPrompt)) ||
    !rule.promptPattern.test(spec.normalizedPrompt)
  ) {
    return blockedDecision(
      "TOPIC_KEYWORD_MISMATCH",
      `Visual "${rule.visualType}" does not match the prompt topic.`
    );
  }

  return allowedDecision(rule.visualType);
}