"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  BookOpen,
  Calculator,
  Check,
  Copy,
  Download,
  Lightbulb,
  Palette,
  Pencil,
  Sparkles,
  X,
} from "lucide-react";
import { MathBlock, MathText } from "@/components/math/MathText";
import { cn } from "@/lib/utils";
import type { LanguageMode } from "@/types/curriculum";
import type {
  ExamPriorityTag,
  LessonPlan,
  LessonStep,
} from "@/types/lesson";

export type NotesTab = "notes" | "exam" | "terms";

export interface LessonRecordItem {
  id: string;
  topicQuery: string;
  language: LanguageMode;
  model?: string;
  plan: LessonPlan;
  diagramUrl: string | null;
  diagramError: string | null;
  diagramLoading: boolean;
  starred?: boolean;
  createdAt?: number;
  updatedAt?: number;
}

export function inferStepPriorityTag(
  step: LessonStep,
  _isProblemMode?: boolean
): ExamPriorityTag {
  if (step.priorityTag) return step.priorityTag;

  const textCorpus = `${step.boardHeading} ${step.explanation} ${step.takeaway ?? ""}`.toLowerCase();
  if (
    /trap|mistake|confus|careful|avoid|galti|not\s+oxygenated|never/.test(
      textCorpus
    )
  ) {
    return "exam_trap";
  }
  if (step.mathLatex || step.highlightFormula) {
    return "formula_key";
  }
  if (step.diagramFocus) {
    return "diagram_must";
  }
  if (step.stepNumber === 1) {
    return "board_imp";
  }
  return "core_concept";
}

const PRIORITY_BADGE_META: Record<
  ExamPriorityTag,
  {
    en: string;
    hi: string;
    className: string;
  }
> = {
  board_imp: {
    en: "Board Imp",
    hi: "बोर्ड महत्वपूर्ण",
    className: "border-amber-300 bg-amber-100 text-amber-900",
  },
  exam_trap: {
    en: "Exam Trap",
    hi: "एग्ज़ाम ट्रैप",
    className: "border-rose-300 bg-rose-100 text-rose-900",
  },
  diagram_must: {
    en: "Diagram Must",
    hi: "डायग्राम ज़रूरी",
    className: "border-sky-300 bg-sky-100 text-sky-900",
  },
  formula_key: {
    en: "Key Formula",
    hi: "मुख्य सूत्र",
    className: "border-indigo-300 bg-indigo-100 text-indigo-900",
  },
  core_concept: {
    en: "Core Concept",
    hi: "मुख्य सिद्धांत",
    className: "border-emerald-300 bg-emerald-100 text-emerald-900",
  },
};

export function ExamPriorityBadge({
  tag,
  priorityTag,
  step,
  language = "hinglish",
  compact = false,
  className,
}: {
  tag?: ExamPriorityTag | null;
  priorityTag?: ExamPriorityTag | null;
  step?: LessonStep;
  language?: LanguageMode;
  compact?: boolean;
  className?: string;
}) {
  const resolvedTag: ExamPriorityTag =
    tag ?? priorityTag ?? (step ? inferStepPriorityTag(step) : "core_concept");
  const meta =
    PRIORITY_BADGE_META[resolvedTag] ?? PRIORITY_BADGE_META.core_concept;

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border font-bold uppercase tracking-wider",
        compact ? "px-2 py-0.5 text-[10px]" : "px-2.5 py-0.5 text-[11px]",
        meta.className,
        className
      )}
    >
      {language === "hindi" ? meta.hi : meta.en}
    </span>
  );
}

interface NotesDrawerProps {
  open: boolean;
  onClose: () => void;
  notesTab: NotesTab;
  setNotesTab: (tab: NotesTab) => void;
  history: LessonRecordItem[];
  activeRecord: LessonRecordItem | null;
  onSelectRecord: (rec: LessonRecordItem) => void;
  copied: boolean;
  onCopyNotes: () => void;
  ui: Record<string, string>;
}

const DARK_MATH_FIX =
  "[&_strong]:!text-[#FFFDF8] [&_strong]:font-semibold [&_b]:!text-[#FFFDF8] [&_.text-slate-950]:!text-[#FFFDF8] [&_.text-slate-900]:!text-[#F2EFE8] [&_.text-slate-800]:!text-[#E4DFD4] [&_.text-slate-700]:!text-[#CBC5B9] [&_.text-blue-700]:!text-amber-300 [&_.text-blue-600]:!text-amber-300 [&_.katex]:!text-[#FDE68A] [&_.katex-display]:!text-[#FDE68A] [&_code]:!bg-white/10 [&_code]:!text-amber-200";

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function stripStepPrefix(heading: string): string {
  return heading
    .trim()
    .replace(/^(?:step\s*\d+\s*[:.\-–—]\s*|\d+\s*[.):\-–—]\s*)/i, "")
    .trim();
}

function formatInlineProse(segment: string): string {
  const escaped = escapeHtml(segment);
  return escaped
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/([A-Za-z0-9)\]])\^\{([^{}]+)\}/g, "$1<sup>$2</sup>")
    .replace(/([A-Za-z0-9)\]])\^(-?\d+(?:\/\d+)?)/g, "$1<sup>$2</sup>")
    .replace(/\n/g, "<br/>");
}

function formatRichHtml(raw: string): string {
  const parts = raw.split(/(\$\$[\s\S]+?\$\$|\$[^$\n]+\$)/g);
  return parts
    .map((part) => {
      if (
        (part.startsWith("$$") && part.endsWith("$$")) ||
        (part.startsWith("$") && part.endsWith("$"))
      ) {
        return escapeHtml(part);
      }
      return formatInlineProse(part);
    })
    .join("");
}

function prepareDisplayLatex(raw: string): string {
  const stripped = raw
    .trim()
    .replace(/^\$\$|\$\$$/g, "")
    .replace(/^\$|\$$/g, "")
    .trim();
  if (!stripped) return "";
  if (
    !/\\begin\{/.test(stripped) &&
    /\r?\n/.test(stripped) &&
    !/\\\\/.test(stripped)
  ) {
    const lines = stripped
      .split(/\r?\n+/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length > 1) {
      return `\\begin{aligned} ${lines.join(" \\\\ ")} \\end{aligned}`;
    }
  }
  return stripped;
}

function formatTableFormula(raw: string | null | undefined): string {
  if (!raw || !raw.trim()) return "—";
  const trimmed = raw.trim();
  if (trimmed.includes("$")) return formatRichHtml(trimmed);
  if (/\\[a-zA-Z]+|[_^{}]/.test(trimmed)) {
    const singleLine = trimmed
      .replace(/\\begin\{[a-z*]+\}|\\end\{[a-z*]+\}/gi, "")
      .split(/\\\\|\r?\n/)
      .map((s) => s.replace(/&/g, " ").trim())
      .filter(Boolean)
      .slice(0, 2)
      .join(",\\; ");
    if (singleLine) {
      return escapeHtml(`$${singleLine}$`);
    }
  }
  return formatRichHtml(trimmed);
}

function normalizeFingerprint(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/\*\*|`|[$]/g, "")
    .replace(/\\(?:text|mathrm|frac|dfrac|tfrac|left|right)\b/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function buildCleanStepBullets(step: LessonStep, maxItems = 5): string[] {
  const excluded = new Set<string>();
  const addExcluded = (s?: string | null) => {
    if (!s) return;
    const fp = normalizeFingerprint(s);
    if (fp) excluded.add(fp);
  };
  addExcluded(step.explanation);
  addExcluded(step.takeaway);

  const candidates: Array<string | null | undefined> = [
    ...step.noteBullets,
    ...step.boardLines,
    ...step.microBreakdown,
    ...(step.beats
      ?.filter((b) => {
        const lbl = (b.label ?? "").trim().toLowerCase();
        return (
          lbl !== "key takeaway" &&
          lbl !== "takeaway" &&
          lbl !== "exam takeaway"
        );
      })
      .map((b) => (b.label ? `**${b.label}:** ${b.text}` : b.text)) ?? []),
  ];

  const out: string[] = [];
  const seen: string[] = [];

  for (const raw of candidates) {
    const clean = raw?.trim();
    if (!clean) continue;

    const withoutLabel = clean.replace(
      /^(?:\*\*)?(?:key\s+takeaway|exam\s+takeaway|takeaway)(?:\*\*)?\s*:\s*/i,
      ""
    );
    const fp = normalizeFingerprint(withoutLabel);
    if (!fp) continue;
    if (excluded.has(fp)) continue;

    const isDupOfExcluded = Array.from(excluded).some(
      (ex) =>
        ex.length > 16 &&
        fp.length > 16 &&
        (ex.includes(fp) || fp.includes(ex))
    );
    if (isDupOfExcluded) continue;

    const isDupOfSeen = seen.some(
      (s) =>
        s === fp ||
        (s.length > 16 && fp.includes(s)) ||
        (fp.length > 16 && s.includes(fp))
    );
    if (isDupOfSeen) continue;

    seen.push(fp);
    out.push(clean);
    if (out.length >= maxItems) break;
  }

  return out;
}

function getFinalAnswerPresentation(plan: LessonPlan): {
  label: string;
  cssClass: string;
  noteFallback: string | null;
} {
  const status = String(plan.mathVerification?.status ?? "").toLowerCase();

  if (status === "verified" || status === "passed") {
    return {
      label: "Verified Final Answer:",
      cssClass: "final-ans",
      noteFallback: null,
    };
  }

  if (status === "failed_validation") {
    return {
      label: "Final Answer (Verification Warning — Check Steps):",
      cssClass: "final-ans final-ans-warn",
      noteFallback:
        "Independent numerical validation flagged a potential discrepancy. Verify steps carefully with NCERT.",
    };
  }

  if (status === "needs_review" || status === "validation_pending") {
    return {
      label: "Final Answer (Unverified — Review Recommended):",
      cssClass: "final-ans final-ans-review",
      noteFallback:
        "This problem type was not independently verified by the symbolic/numeric checker. Cross-check against NCERT.",
    };
  }

  return {
    label: "Final Answer:",
    cssClass: "final-ans",
    noteFallback: null,
  };
}

async function toPencilDataUrl(src: string): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const maxDim = 1100;
        const scale = Math.min(
          1,
          maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1)
        );
        const w = Math.max(1, Math.round((img.naturalWidth || 720) * scale));
        const h = Math.max(1, Math.round((img.naturalHeight || 520) * scale));

        const base = document.createElement("canvas");
        base.width = w;
        base.height = h;
        const ctx = base.getContext("2d");
        if (!ctx) {
          resolve(src);
          return;
        }

        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);

        const srcPixels = ctx.getImageData(0, 0, w, h).data;

        const inv = document.createElement("canvas");
        inv.width = w;
        inv.height = h;
        const invCtx = inv.getContext("2d");
        if (!invCtx) {
          resolve(src);
          return;
        }

        const invImg = invCtx.createImageData(w, h);
        const grayArr = new Uint8ClampedArray(w * h);
        for (let i = 0, p = 0; i < srcPixels.length; i += 4, p++) {
          const g = Math.round(
            0.299 * srcPixels[i] +
              0.587 * srcPixels[i + 1] +
              0.114 * srcPixels[i + 2]
          );
          grayArr[p] = g;
          const v = 255 - g;
          invImg.data[i] = v;
          invImg.data[i + 1] = v;
          invImg.data[i + 2] = v;
          invImg.data[i + 3] = 255;
        }
        invCtx.putImageData(invImg, 0, 0);

        const blur = document.createElement("canvas");
        blur.width = w;
        blur.height = h;
        const blurCtx = blur.getContext("2d");
        if (!blurCtx) {
          resolve(src);
          return;
        }

        blurCtx.filter = "blur(4px)";
        blurCtx.drawImage(inv, 0, 0);
        const blurred = blurCtx.getImageData(0, 0, w, h).data;

        const outImg = ctx.createImageData(w, h);
        for (let i = 0, p = 0; i < outImg.data.length; i += 4, p++) {
          const g = grayArr[p];
          const b = blurred[i];
          const dodge =
            b >= 254 ? 255 : Math.min(255, Math.round((g * 255) / (255 - b)));
          const crisp = g < 95 ? g * 0.72 : Math.min(255, g * 1.08);
          let val = Math.round(dodge * 0.76 + crisp * 0.24);
          val =
            val < 234
              ? Math.max(14, Math.round(Math.pow(val / 255, 1.38) * 255))
              : 255;

          outImg.data[i] = val;
          outImg.data[i + 1] = val;
          outImg.data[i + 2] = val;
          outImg.data[i + 3] = 255;
        }

        ctx.putImageData(outImg, 0, 0);
        resolve(base.toDataURL("image/png"));
      } catch {
        resolve(src);
      }
    };
    img.onerror = () => resolve(src);
    img.src = src;
  });
}

export function buildPlainTextNotes(record: LessonRecordItem): string {
  const { plan } = record;
  const lines: string[] = [];

  lines.push(`${plan.title.toUpperCase()}`);
  lines.push(`Class ${plan.classLevel} | ${plan.subject}`);
  lines.push("=".repeat(48));
  lines.push("");

  lines.push("1. SIMPLE SUMMARY & CORE IDEA");
  lines.push(plan.summary);
  if (plan.conceptIntuition) lines.push(`Intuition: ${plan.conceptIntuition}`);
  if (plan.examNotes.coreDefinition) {
    lines.push(`Core Definition: ${plan.examNotes.coreDefinition}`);
  }
  lines.push("");

  if (plan.problemStatement) {
    lines.push(`Question: ${plan.problemStatement}`);
    if (plan.givenData.length > 0) {
      lines.push("Given:");
      plan.givenData.forEach((g) =>
        lines.push(`- ${g.meaning}: ${g.symbol} = ${g.value}`)
      );
    }
    lines.push("");
  }

  lines.push("2. DETAILED STEP-BY-STEP THEORY");
  plan.steps.forEach((step) => {
    lines.push(`\nStep ${step.stepNumber}: ${stripStepPrefix(step.boardHeading)}`);
    lines.push(step.explanation);
    if (step.whyThisStep) lines.push(`Why it matters: ${step.whyThisStep}`);
    if (step.realLifeExample) lines.push(`Simple Example: ${step.realLifeExample}`);
    if (step.mathLatex || step.highlightFormula) {
      lines.push(`Formula: ${step.mathLatex || step.highlightFormula}`);
    }
    const detailedPoints = buildCleanStepBullets(step, 5);
    detailedPoints.forEach((pt) => lines.push(`  • ${pt}`));
    if (step.takeaway) lines.push(`Key Takeaway: ${step.takeaway}`);
  });
  lines.push("");

  if (plan.finalAnswer) {
    const pres = getFinalAnswerPresentation(plan);
    lines.push(`${pres.label.toUpperCase()} ${plan.finalAnswer}`);
    const note = plan.verificationNote || pres.noteFallback;
    if (note) lines.push(`Check: ${note}`);
    lines.push("");
  }

  if (plan.diagramLabels.length > 0) {
    lines.push("3. DIAGRAM PARTS & ROLES");
    plan.diagramLabels.forEach((lbl, idx) =>
      lines.push(`${idx + 1}. ${lbl.name} — ${lbl.role}`)
    );
    lines.push("");
  }

  if (plan.workedExample) {
    lines.push(`4. SOLVED EXAMPLE: ${plan.workedExample.title}`);
    lines.push(`Problem: ${plan.workedExample.problem}`);
    plan.workedExample.steps.forEach((st, i) => lines.push(`${i + 1}. ${st}`));
    lines.push(`Final Answer: ${plan.workedExample.finalAnswer}`);
    lines.push("");
  }

  if (plan.examNotes.keyFormulas.length > 0) {
    lines.push("5. KEY FORMULAS");
    plan.examNotes.keyFormulas.forEach((f) => lines.push(`- ${f}`));
    lines.push("");
  }

  if (plan.examNotes.commonMistakes.length > 0) {
    lines.push("6. COMMON MISTAKES TO AVOID");
    plan.examNotes.commonMistakes.forEach((m) => lines.push(`- ${m}`));
    lines.push("");
  }

  if (plan.examNotes.memoryTrick) {
    lines.push(`Memory Trick: ${plan.examNotes.memoryTrick}`);
  }
  if (plan.examNotes.boardExamTip) {
    lines.push(`Exam Tip: ${plan.examNotes.boardExamTip}`);
  }

  if (plan.keyTerms.length > 0) {
    lines.push("\n7. KEY TERMS");
    plan.keyTerms.forEach((kt) => lines.push(`- ${kt.term}: ${kt.definition}`));
  }

  return lines.join("\n").trim();
}

export function buildPrintablePdfHtml(
  record: LessonRecordItem,
  diagramSrc: string | null,
  diagramMode: "pencil" | "color"
): string {
  const { plan } = record;
  const dateStr = new Date().toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  const rawRecapRows =
    plan.recapRows && plan.recapRows.length > 0
      ? plan.recapRows
      : plan.examNotes.flowSummary.length > 0
        ? plan.examNotes.flowSummary.map((line, i) => ({
            concept: plan.steps[i]
              ? stripStepPrefix(plan.steps[i].boardHeading)
              : `Step ${i + 1}`,
            keyPoint: line,
            formulaOrExample:
              plan.examNotes.keyFormulas[i] ??
              plan.steps[i]?.highlightFormula ??
              plan.steps[i]?.mathLatex ??
              null,
          }))
        : plan.steps.map((st, i) => ({
            concept: stripStepPrefix(st.boardHeading) || `Step ${st.stepNumber}`,
            keyPoint: st.takeaway || st.explanation,
            formulaOrExample:
              st.highlightFormula ??
              st.mathLatex ??
              plan.examNotes.keyFormulas[i] ??
              null,
          }));

  const recapRows = rawRecapRows.map((r, i) => ({
    concept: r.concept,
    keyPoint: r.keyPoint,
    formulaOrExample:
      r.formulaOrExample?.trim() ||
      plan.examNotes.keyFormulas[i]?.trim() ||
      plan.steps[i]?.highlightFormula?.trim() ||
      plan.steps[i]?.mathLatex?.trim() ||
      null,
  }));

  const renderStepBlock = (step: LessonStep) => {
    const mergedPoints = buildCleanStepBullets(step, 5);
    const formulaStr = step.mathLatex || step.highlightFormula;
    const preparedLatex = formulaStr ? prepareDisplayLatex(formulaStr) : "";
    const cleanHeading = stripStepPrefix(step.boardHeading);

    return `
      <div class="step-block">
        <div class="step-head">
          <span class="step-num">Step ${step.stepNumber}</span>
          <h3>${formatRichHtml(cleanHeading || step.boardHeading)}</h3>
        </div>

        <p class="step-main">${formatRichHtml(step.explanation)}</p>

        ${
          step.whyThisStep
            ? `<p class="soft-callout"><strong>Simple Samajh (Why it matters):</strong> ${formatRichHtml(
                step.whyThisStep
              )}</p>`
            : ""
        }

        ${
          preparedLatex
            ? `<div class="formula-box">$$${escapeHtml(preparedLatex)}$$</div>`
            : ""
        }

        ${
          mergedPoints.length > 0
            ? `<ul class="detail-list">${mergedPoints
                .map((pt) => `<li>${formatRichHtml(pt)}</li>`)
                .join("")}</ul>`
            : ""
        }

        ${
          step.realLifeExample
            ? `<p class="example-note"><strong>Easy Real-Life Example:</strong> ${formatRichHtml(
                step.realLifeExample
              )}</p>`
            : ""
        }

        ${
          step.takeaway
            ? `<p class="takeaway-line"><strong>Exam Takeaway:</strong> ${formatRichHtml(
                step.takeaway
              )}</p>`
            : ""
        }

        ${
          step.ncertKeywords.length > 0
            ? `<p class="kw-line"><strong>NCERT Keywords:</strong> ${step.ncertKeywords
                .map((k) => `<span class="kw">${escapeHtml(k)}</span>`)
                .join(" ")}</p>`
            : ""
        }
      </div>
    `;
  };

  // Q08: Bind the section heading directly with the first step so it can never orphan at the bottom of a page
  const stepsSectionNum = diagramSrc || plan.diagramLabels.length > 0 ? "3" : "2";
  const firstStepHtml = plan.steps.length > 0 ? renderStepBlock(plan.steps[0]) : "";
  const remainingStepsHtml = plan.steps.slice(1).map(renderStepBlock).join("");

  const diagramHtml =
    diagramSrc || plan.diagramLabels.length > 0
      ? `
        <section class="section avoid-break">
          <h2>2. ${escapeHtml(plan.diagramTitle || `${plan.title} — Diagram & Parts`)}</h2>
          ${
            diagramSrc
              ? `
                <div class="diagram-wrap">
                  <img
                    src="${diagramSrc}"
                    alt="${escapeHtml(plan.diagramTitle || plan.title)}"
                    class="diagram-img"
                  />
                  <p class="diagram-caption">
                    ${
                      diagramMode === "pencil"
                        ? "NCERT-style Pencil Sketch Reference"
                        : "Labeled Color Diagram Reference"
                    }
                  </p>
                </div>
              `
              : ""
          }
          ${
            plan.diagramLabels.length > 0
              ? `
                <table>
                  <thead>
                    <tr>
                      <th style="width:28%">Part / Label</th>
                      <th>Simple Role &amp; Function</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${plan.diagramLabels
                      .map(
                        (lbl) => `
                        <tr>
                          <td><strong>${formatRichHtml(lbl.name)}</strong></td>
                          <td>${formatRichHtml(lbl.role)}</td>
                        </tr>`
                      )
                      .join("")}
                  </tbody>
                </table>
              `
              : ""
          }
          ${
            plan.diagramBlueprint?.drawingSteps?.length
              ? `
                <div class="sub-box">
                  <strong>Exam me Diagram Draw karne ke Steps:</strong>
                  <ol>${plan.diagramBlueprint.drawingSteps
                    .map((s) => `<li>${formatRichHtml(s)}</li>`)
                    .join("")}</ol>
                </div>
              `
              : ""
          }
        </section>
      `
      : "";

  const finalAnswerPres = getFinalAnswerPresentation(plan);
  const finalCheckNote = plan.verificationNote || finalAnswerPres.noteFallback;

  const workedHtml = plan.workedExample
    ? `
      <section class="section avoid-break">
        <h2>Solved Example — ${formatRichHtml(plan.workedExample.title)}</h2>
        <p><strong>Question:</strong> ${formatRichHtml(plan.workedExample.problem)}</p>
        <ol class="detail-list">
          ${plan.workedExample.steps
            .map((s) => `<li>${formatRichHtml(s)}</li>`)
            .join("")}
        </ol>
        <p class="final-ans"><strong>Final Answer:</strong> ${formatRichHtml(
          plan.workedExample.finalAnswer
        )}</p>
      </section>
    `
    : "";

  const comparisonHtml =
    plan.examNotes.comparisonHeaders.length > 0 &&
    plan.examNotes.comparisonRows.length > 0
      ? `
        <section class="section avoid-break">
          <h2>${escapeHtml(plan.examNotes.comparisonTitle || "Quick Comparison")}</h2>
          <table>
            <thead>
              <tr>${plan.examNotes.comparisonHeaders
                .map((h) => `<th>${formatRichHtml(h)}</th>`)
                .join("")}</tr>
            </thead>
            <tbody>
              ${plan.examNotes.comparisonRows
                .map(
                  (row) =>
                    `<tr>${row
                      .map((cell) => `<td>${formatRichHtml(cell)}</td>`)
                      .join("")}</tr>`
                )
                .join("")}
            </tbody>
          </table>
        </section>
      `
      : "";

  const hasExamPrepContent = Boolean(
    plan.examNotes.examAnswer ||
      plan.examNotes.keyFormulas.length > 0 ||
      plan.examNotes.memoryTrick ||
      plan.examNotes.commonMistakes.length > 0 ||
      plan.examNotes.boardExamTip
  );

  const examPrepHtml = hasExamPrepContent
    ? `
      <section class="section avoid-break">
        <h2>Full-Marks Exam Preparation</h2>
        ${
          plan.examNotes.examAnswer
            ? `<div class="sub-box"><strong>Model Board Answer:</strong><p>${formatRichHtml(
                plan.examNotes.examAnswer
              )}</p></div>`
            : ""
        }
        ${
          plan.examNotes.keyFormulas.length > 0
            ? `<p><strong>Important Formulas:</strong></p>
              <ul class="detail-list">${plan.examNotes.keyFormulas
                .map((f) => `<li>${formatRichHtml(f)}</li>`)
                .join("")}</ul>`
            : ""
        }
        ${
          plan.examNotes.memoryTrick
            ? `<p class="example-note"><strong>Memory Trick:</strong> ${formatRichHtml(
                plan.examNotes.memoryTrick
              )}</p>`
            : ""
        }
        ${
          plan.examNotes.commonMistakes.length > 0
            ? `<p><strong>Common Exam Mistakes to Avoid:</strong></p>
              <ul class="detail-list">${plan.examNotes.commonMistakes
                .map((m) => `<li>${formatRichHtml(m)}</li>`)
                .join("")}</ul>`
            : ""
        }
        ${
          plan.examNotes.boardExamTip
            ? `<p class="takeaway-line"><strong>Full-Marks Tip:</strong> ${formatRichHtml(
                plan.examNotes.boardExamTip
              )}</p>`
            : ""
        }
      </section>
    `
    : "";

  const recapHtml =
    recapRows.length > 0
      ? `
        <section class="section avoid-break">
          <h2>Quick Revision Recap Table</h2>
          <table>
            <thead>
              <tr>
                <th style="width:24%">Concept</th>
                <th>Key Point</th>
                <th style="width:30%">Formula / Example</th>
              </tr>
            </thead>
            <tbody>
              ${recapRows
                .map(
                  (r) => `
                  <tr>
                    <td><strong>${formatRichHtml(r.concept)}</strong></td>
                    <td>${formatRichHtml(r.keyPoint)}</td>
                    <td>${formatTableFormula(r.formulaOrExample)}</td>
                  </tr>`
                )
                .join("")}
            </tbody>
          </table>
        </section>
      `
      : "";

  const quizHtml =
    plan.quickChecks.length > 0
      ? `
        <section class="section avoid-break">
          <h2>Self-Check Practice Questions</h2>
          ${plan.quickChecks
            .map(
              (qc, i) => `
              <div class="quiz-item">
                <p><strong>Q${i + 1}.</strong> ${formatRichHtml(qc.question)}</p>
                <p class="quiz-opts">${qc.options
                  .map(
                    (o, oi) =>
                      `<span><strong>${String.fromCharCode(65 + oi)})</strong> ${formatRichHtml(
                        o
                      )}</span>`
                  )
                  .join(" &nbsp;&nbsp; ")}</p>
                <p class="quiz-ans"><strong>Answer (${String.fromCharCode(
                  65 + qc.answerIndex
                )}):</strong> ${formatRichHtml(qc.explanation)}</p>
              </div>`
            )
            .join("")}
        </section>
      `
      : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(plan.title)} — Crackly Complete Study Notes</title>
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css" />
  <style>
    @page { size: A4; margin: 14mm 15mm; }
    * { box-sizing: border-box; }
    body {
      font-family: "Inter", "Segoe UI", -apple-system, BlinkMacSystemFont, sans-serif;
      color: #171717;
      line-height: 1.62;
      font-size: 11pt;
      margin: 0;
      padding: 20px 26px;
      background: #ffffff;
    }
    .doc-header {
      border-bottom: 2.5px solid #111827;
      padding-bottom: 12px;
      margin-bottom: 18px;
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 16px;
    }
    .brand {
      font-size: 9pt;
      font-weight: 800;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: #b45309;
      margin-bottom: 4px;
    }
    h1 {
      font-family: Georgia, "Times New Roman", serif;
      font-size: 21pt;
      margin: 0;
      line-height: 1.2;
      color: #0f172a;
    }
    .meta {
      text-align: right;
      font-size: 9pt;
      color: #4b5563;
      white-space: nowrap;
    }
    h2 {
      font-family: Georgia, "Times New Roman", serif;
      font-size: 13.5pt;
      margin: 20px 0 8px;
      padding-bottom: 4px;
      border-bottom: 1px solid #e5e7eb;
      color: #111827;
      break-after: avoid;
      page-break-after: avoid;
    }
    h3 {
      font-size: 11.5pt;
      margin: 0;
      color: #0f172a;
      break-after: avoid;
      page-break-after: avoid;
    }
    p { margin: 6px 0; }
    .section { margin-bottom: 16px; }
    .avoid-break { break-inside: avoid; page-break-inside: avoid; }
    .keep-with-first { break-inside: avoid; page-break-inside: avoid; }
    .overview-box {
      background: #faf8f4;
      border-left: 3.5px solid #d97706;
      padding: 10px 14px;
      margin-bottom: 14px;
    }
    .step-block {
      padding: 10px 0 12px;
      border-bottom: 1px dashed #d1d5db;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .step-head {
      display: flex;
      align-items: baseline;
      gap: 8px;
      margin-bottom: 4px;
      break-after: avoid;
      page-break-after: avoid;
    }
    .step-num {
      font-size: 8.5pt;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: #b45309;
      background: #fef3c7;
      padding: 2px 7px;
      border-radius: 999px;
      flex-shrink: 0;
    }
    .step-main { font-size: 10.8pt; color: #111827; }
    .soft-callout {
      background: #f8fafc;
      border-left: 3px solid #64748b;
      padding: 6px 10px;
      font-size: 10pt;
      color: #334155;
    }
    .example-note {
      background: #fffbeb;
      border-left: 3px solid #f59e0b;
      padding: 6px 10px;
      font-size: 10pt;
      color: #78350f;
    }
    .takeaway-line {
      background: #ecfdf5;
      border-left: 3px solid #10b981;
      padding: 6px 10px;
      font-size: 10pt;
      color: #065f46;
    }
    .formula-box {
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      padding: 8px 12px;
      margin: 8px 0;
      text-align: center;
      font-weight: 600;
    }
    .detail-list {
      margin: 6px 0 8px 18px;
      padding: 0;
    }
    .detail-list li { margin: 4px 0; font-size: 10.3pt; }
    .kw-line { font-size: 9.2pt; color: #475569; margin-top: 6px; }
    .kw {
      display: inline-block;
      background: #f1f5f9;
      border: 1px solid #cbd5e1;
      border-radius: 4px;
      padding: 1px 6px;
      margin: 2px 3px 0 0;
      font-size: 8.8pt;
      color: #0f172a;
    }
    .diagram-wrap {
      text-align: center;
      margin: 10px 0 12px;
      padding: 10px;
      border: 1px solid #e5e7eb;
      border-radius: 8px;
      background: #ffffff;
    }
    .diagram-img {
      max-width: 100%;
      max-height: 290px;
      object-fit: contain;
      display: block;
      margin: 0 auto;
    }
    .diagram-caption {
      font-size: 9pt;
      color: #6b7280;
      margin-top: 6px;
      font-style: italic;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin: 8px 0 12px;
      font-size: 9.8pt;
    }
    th, td {
      border: 1px solid #d1d5db;
      padding: 6px 9px;
      text-align: left;
      vertical-align: top;
    }
    th { background: #f3f4f6; font-weight: 700; color: #111827; }
    .final-ans {
      background: #ecfdf5;
      border: 1px solid #6ee7b7;
      border-radius: 6px;
      padding: 8px 12px;
      color: #064e3b;
    }
    .final-ans-review {
      background: #fffbeb;
      border-color: #fcd34d;
      color: #78350f;
    }
    .final-ans-warn {
      background: #fff1f2;
      border-color: #fda4af;
      color: #881337;
    }
    .sub-box {
      background: #f9fafb;
      border: 1px solid #e5e7eb;
      border-radius: 6px;
      padding: 8px 12px;
      margin-top: 8px;
      font-size: 10pt;
    }
    .quiz-item {
      padding: 8px 0;
      border-bottom: 1px solid #e5e7eb;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .quiz-opts { font-size: 9.8pt; color: #374151; }
    .quiz-ans { font-size: 9.6pt; color: #065f46; }
    .footer {
      margin-top: 22px;
      padding-top: 8px;
      border-top: 1px solid #e5e7eb;
      font-size: 8.5pt;
      color: #6b7280;
      display: flex;
      justify-content: space-between;
    }
    @media print {
      body { padding: 0; }
      .no-print { display: none !important; }
    }
  </style>
</head>
<body>
  <div class="doc-header">
    <div>
      <div class="brand">Crackly • Complete Simple Study Notes</div>
      <h1>${formatRichHtml(plan.title)}</h1>
    </div>
    <div class="meta">
      <div><strong>Class ${plan.classLevel} • ${escapeHtml(plan.subject)}</strong></div>
      <div>${dateStr}</div>
    </div>
  </div>

  <section class="section">
    <h2>1. Simple Overview &amp; Core Concept</h2>
    <div class="overview-box">
      <p><strong>Summary:</strong> ${formatRichHtml(plan.summary)}</p>
      ${
        plan.conceptIntuition
          ? `<p><strong>Easy Samajh (Intuition):</strong> ${formatRichHtml(
              plan.conceptIntuition
            )}</p>`
          : ""
      }
      ${
        plan.examNotes.coreDefinition &&
        plan.examNotes.coreDefinition !== plan.summary
          ? `<p><strong>NCERT Core Definition:</strong> ${formatRichHtml(
              plan.examNotes.coreDefinition
            )}</p>`
          : ""
      }
    </div>
    ${
      plan.problemStatement
        ? `<p><strong>Problem Statement:</strong> ${formatRichHtml(plan.problemStatement)}</p>`
        : ""
    }
    ${
      plan.givenData.length > 0
        ? `<table>
            <thead><tr><th>Quantity</th><th>Symbol</th><th>Value</th></tr></thead>
            <tbody>${plan.givenData
              .map(
                (g) =>
                  `<tr><td>${formatRichHtml(g.meaning)}</td><td>${formatRichHtml(
                    g.symbol
                  )}</td><td><strong>${formatRichHtml(g.value)}</strong></td></tr>`
              )
              .join("")}</tbody>
          </table>`
        : ""
    }
  </section>

  ${diagramHtml}

  <section class="section">
    <div class="keep-with-first">
      <h2>${stepsSectionNum}. Detailed Step-by-Step Theory (Simple Language)</h2>
      ${firstStepHtml}
    </div>
    ${remainingStepsHtml}
  </section>

  ${
    plan.finalAnswer
      ? `<section class="section avoid-break">
          <div class="${finalAnswerPres.cssClass}">
            <strong>${escapeHtml(finalAnswerPres.label)}</strong> ${formatRichHtml(plan.finalAnswer)}
            ${
              finalCheckNote
                ? `<div style="margin-top:4px;font-size:9.6pt;">Check: ${formatRichHtml(
                    finalCheckNote
                  )}</div>`
                : ""
            }
          </div>
        </section>`
      : ""
  }

  ${workedHtml}
  ${comparisonHtml}
  ${examPrepHtml}
  ${recapHtml}

  ${
    plan.keyTerms.length > 0
      ? `<section class="section avoid-break">
          <h2>Important Key Terms</h2>
          <table>
            <thead><tr><th style="width:28%">Term</th><th>Simple Definition</th></tr></thead>
            <tbody>${plan.keyTerms
              .map(
                (kt) =>
                  `<tr><td><strong>${formatRichHtml(kt.term)}</strong></td><td>${formatRichHtml(
                    kt.definition
                  )}</td></tr>`
              )
              .join("")}</tbody>
          </table>
        </section>`
      : ""
  }

  ${quizHtml}

  <div class="footer">
    <span>Generated with Crackly AI Classroom</span>
    <span>Verify critical board exam values with NCERT textbook</span>
  </div>

  <script defer src="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.js"></script>
  <script defer src="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/contrib/auto-render.min.js"></script>
  <script>
    window.addEventListener("load", function () {
      try {
        if (window.renderMathInElement) {
          window.renderMathInElement(document.body, {
            delimiters: [
              { left: "$$", right: "$$", display: true },
              { left: "$", right: "$", display: false }
            ],
            throwOnError: false
          });
        }
      } catch (e) {}

      var printed = false;
      function triggerPrint() {
        if (printed) return;
        printed = true;
        window.focus();
        window.print();
      }

      if (document.fonts && document.fonts.ready) {
        Promise.race([
          document.fonts.ready,
          new Promise(function (resolve) { setTimeout(resolve, 1200); })
        ]).then(function () {
          setTimeout(triggerPrint, 180);
        });
      } else {
        setTimeout(triggerPrint, 450);
      }
    });
  </script>
</body>
</html>`;
}

export function NotesDrawer({
  open,
  onClose,
  notesTab,
  setNotesTab,
  history,
  activeRecord,
  onSelectRecord,
  copied,
  onCopyNotes,
  ui,
}: NotesDrawerProps) {
  const [pdfDiagramMode, setPdfDiagramMode] = useState<"pencil" | "color">(
    "pencil"
  );
  const [exportingPdf, setExportingPdf] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const handlePrintPdf = async () => {
    if (!activeRecord) return;
    setExportingPdf(true);

    try {
      let diagramSrc = activeRecord.diagramUrl;
      if (diagramSrc && pdfDiagramMode === "pencil") {
        diagramSrc = await toPencilDataUrl(diagramSrc);
      }

      const html = buildPrintablePdfHtml(
        activeRecord,
        diagramSrc,
        pdfDiagramMode
      );

      const popup = window.open("", "_blank", "width=920,height=780");
      if (popup) {
        popup.document.open();
        popup.document.write(html);
        popup.document.close();
      } else {
        const iframe = document.createElement("iframe");
        iframe.style.position = "fixed";
        iframe.style.right = "0";
        iframe.style.bottom = "0";
        iframe.style.width = "0";
        iframe.style.height = "0";
        iframe.style.border = "0";
        document.body.appendChild(iframe);
        const doc = iframe.contentWindow?.document;
        if (doc) {
          doc.open();
          doc.write(html);
          doc.close();
          window.setTimeout(() => {
            try {
              iframe.contentWindow?.focus();
              iframe.contentWindow?.print();
            } finally {
              window.setTimeout(() => iframe.remove(), 2500);
            }
          }, 700);
        }
      }
    } finally {
      setExportingPdf(false);
    }
  };

  const plan = activeRecord?.plan ?? null;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-xs"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.aside
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", damping: 28, stiffness: 300 }}
            onClick={(e) => e.stopPropagation()}
            className={cn(
              "flex h-full w-full max-w-xl flex-col border-l border-white/[0.08] bg-[#111110] text-[#F5F2EB] shadow-2xl",
              DARK_MATH_FIX
            )}
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-3 border-b border-white/[0.07] px-5 py-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <BookOpen className="h-4 w-4 text-amber-400" />
                  <h2 className="text-sm font-semibold text-[#F5F2EB]">
                    {ui.notebookTitle || "Revision Notes"}
                  </h2>
                </div>
                {plan && (
                  <p className="mt-0.5 truncate text-xs text-[#8E897F]">
                    {plan.title} • Class {plan.classLevel} {plan.subject}
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={onClose}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#9E998E] hover:bg-white/10 hover:text-white"
                aria-label="Close notes"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Action Strip */}
            {activeRecord && plan && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] bg-white/[0.02] px-5 py-3">
                <div className="flex items-center gap-2">
                  {activeRecord.diagramUrl && (
                    <div className="inline-flex items-center gap-0.5 rounded-full bg-white/[0.05] p-0.5">
                      <button
                        type="button"
                        onClick={() => setPdfDiagramMode("pencil")}
                        className={cn(
                          "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition",
                          pdfDiagramMode === "pencil"
                            ? "bg-amber-400 text-black"
                            : "text-[#A8A399] hover:text-white"
                        )}
                      >
                        <Pencil className="h-3 w-3" />
                        <span>Pencil PDF</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPdfDiagramMode("color")}
                        className={cn(
                          "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition",
                          pdfDiagramMode === "color"
                            ? "bg-amber-400 text-black"
                            : "text-[#A8A399] hover:text-white"
                        )}
                      >
                        <Palette className="h-3 w-3" />
                        <span>Color PDF</span>
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onCopyNotes}
                    className="inline-flex h-8 items-center gap-1.5 rounded-full bg-white/[0.06] px-3 text-xs font-medium text-[#E5E2DA] transition hover:bg-white/12"
                  >
                    {copied ? (
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    <span>{copied ? ui.copied : ui.copy}</span>
                  </button>

                  <button
                    type="button"
                    disabled={exportingPdf}
                    onClick={() => void handlePrintPdf()}
                    className="inline-flex h-8 items-center gap-1.5 rounded-full bg-amber-400 px-3.5 text-xs font-bold text-black transition hover:bg-amber-300 disabled:opacity-60"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>
                      {exportingPdf
                        ? "Preparing PDF..."
                        : ui.savePdf || "Save / Print PDF"}
                    </span>
                  </button>
                </div>
              </div>
            )}

            {/* Tabs + Lesson Switcher */}
            {activeRecord && plan && (
              <div className="flex items-center justify-between gap-2 border-b border-white/[0.07] px-5 pt-2.5">
                <div className="flex items-center gap-4">
                  {(
                    [
                      { id: "notes", label: ui.tabNotes || "Full Notes" },
                      { id: "exam", label: ui.tabExam || "Exam Prep" },
                      { id: "terms", label: ui.tabTerms || "Key Terms" },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setNotesTab(tab.id)}
                      className={cn(
                        "border-b-2 pb-2.5 text-xs font-semibold transition",
                        notesTab === tab.id
                          ? "border-amber-400 text-amber-300"
                          : "border-transparent text-[#8E897F] hover:text-[#EAE6DD]"
                      )}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {history.length > 1 && (
                  <select
                    aria-label="Switch lesson notes"
                    value={activeRecord.id}
                    onChange={(e) => {
                      const next = history.find((h) => h.id === e.target.value);
                      if (next) onSelectRecord(next);
                    }}
                    className="mb-2 max-w-[170px] truncate rounded-lg bg-white/[0.05] px-2 py-1 text-[11px] text-[#D6D2C8] focus:outline-none"
                  >
                    {history.map((item) => (
                      <option
                        key={item.id}
                        value={item.id}
                        className="bg-[#141413] text-[#F5F2EB]"
                      >
                        {item.plan.title}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-5 py-5">
              {!activeRecord || !plan ? (
                <div className="flex h-full flex-col items-center justify-center text-center text-sm text-[#8E897F]">
                  <BookOpen className="mb-3 h-7 w-7 text-amber-400/60" />
                  <p>{ui.notebookEmpty}</p>
                </div>
              ) : notesTab === "notes" ? (
                <div className="space-y-6">
                  <section className="space-y-2 border-l-2 border-amber-400/70 pl-3.5">
                    <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-amber-400">
                      {ui.coreDefLabel || "Core Concept"}
                    </p>
                    <p className="text-sm leading-relaxed text-[#EFECE5]">
                      <MathText text={plan.summary} />
                    </p>
                    {plan.conceptIntuition && (
                      <p className="text-xs leading-relaxed text-[#B7B2A6]">
                        <MathText text={plan.conceptIntuition} />
                      </p>
                    )}
                  </section>

                  {activeRecord.diagramUrl && (
                    <section className="space-y-2">
                      <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#8E897F]">
                        Included Diagram (
                        {pdfDiagramMode === "pencil" ? "Pencil Sketch" : "Color"}
                        )
                      </p>
                      <div className="overflow-hidden rounded-xl bg-[#FAF6EE] p-2.5 ring-1 ring-white/10">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={activeRecord.diagramUrl}
                          alt={plan.diagramTitle || plan.title}
                          className={cn(
                            "mx-auto max-h-52 w-full object-contain",
                            pdfDiagramMode === "pencil" &&
                              "grayscale contrast-[1.6] brightness-[1.05]"
                          )}
                        />
                      </div>
                      {plan.diagramLabels.length > 0 && (
                        <ul className="space-y-1 pt-1 text-xs text-[#C8C3B8]">
                          {plan.diagramLabels.map((lbl, idx) => (
                            <li key={idx}>
                              <strong className="!text-amber-200">
                                {lbl.name}:
                              </strong>{" "}
                              <MathText text={lbl.role} />
                            </li>
                          ))}
                        </ul>
                      )}
                    </section>
                  )}

                  <section className="space-y-5 divide-y divide-white/[0.07]">
                    <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#8E897F]">
                      {ui.conceptNotesLabel || "Detailed Step Notes"} (Included
                      in PDF)
                    </p>

                    {plan.steps.map((step) => {
                      const detailedLines = buildCleanStepBullets(step, 5);
                      return (
                        <div key={step.stepNumber} className="space-y-2.5 pt-4">
                          <h3 className="font-serif text-base font-semibold italic text-[#FBF2E3]">
                            {step.stepNumber}.{" "}
                            <MathText
                              text={
                                stripStepPrefix(step.boardHeading) ||
                                step.boardHeading
                              }
                            />
                          </h3>

                          <p className="text-[13.5px] leading-relaxed text-[#E4DFD4]">
                            <MathText text={step.explanation} />
                          </p>

                          {step.whyThisStep && (
                            <p className="text-xs leading-relaxed text-[#ACA79D]">
                              <strong className="!text-amber-300">
                                Simple samajh:{" "}
                              </strong>
                              <MathText text={step.whyThisStep} />
                            </p>
                          )}

                          {(step.mathLatex || step.highlightFormula) && (
                            <div className="overflow-x-auto rounded-lg bg-white/[0.03] px-3 py-2 text-center text-sm ring-1 ring-white/[0.07]">
                              <MathBlock
                                latex={
                                  (step.mathLatex ||
                                    step.highlightFormula) as string
                                }
                              />
                            </div>
                          )}

                          {detailedLines.length > 0 && (
                            <ul className="list-disc space-y-1.5 pl-4 text-[13px] text-[#CFCAC0]">
                              {detailedLines.map((pt, i) => (
                                <li key={i}>
                                  <MathText text={pt} />
                                </li>
                              ))}
                            </ul>
                          )}

                          {step.realLifeExample && (
                            <p className="flex items-start gap-1.5 text-xs text-amber-200/90">
                              <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                              <span>
                                <MathText text={step.realLifeExample} />
                              </span>
                            </p>
                          )}

                          {step.takeaway && (
                            <p className="border-l-2 border-emerald-400/70 pl-2.5 text-xs text-emerald-200">
                              <MathText text={step.takeaway} />
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </section>

                  {plan.workedExample && (
                    <section className="space-y-2 border-t border-white/[0.07] pt-5">
                      <p className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-amber-400">
                        <Calculator className="h-3.5 w-3.5" />
                        <span>{ui.exampleTag || "Solved Example"}</span>
                      </p>
                      <p className="text-sm font-medium text-[#F5F2EB]">
                        <MathText text={plan.workedExample.problem} />
                      </p>
                      <ol className="list-decimal space-y-1.5 pl-4 text-xs text-[#CFCAC0]">
                        {plan.workedExample.steps.map((s, idx) => (
                          <li key={idx}>
                            <MathText text={s} />
                          </li>
                        ))}
                      </ol>
                      <p className="text-xs font-semibold text-emerald-300">
                        {ui.answerLabel}
                        <MathText text={plan.workedExample.finalAnswer} />
                      </p>
                    </section>
                  )}
                </div>
              ) : notesTab === "exam" ? (
                <div className="space-y-6">
                  {plan.examNotes.examAnswer && (
                    <section className="space-y-1.5 border-l-2 border-amber-400/70 pl-3.5">
                      <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-amber-400">
                        Model Board Answer
                      </p>
                      <p className="text-[13.5px] leading-relaxed text-[#EFECE5]">
                        <MathText text={plan.examNotes.examAnswer} />
                      </p>
                    </section>
                  )}

                  {plan.examNotes.keyFormulas.length > 0 && (
                    <section className="space-y-2">
                      <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#8E897F]">
                        {ui.keyFormulasLabel || "Key Formulas"}
                      </p>
                      <ul className="space-y-2">
                        {plan.examNotes.keyFormulas.map((f, idx) => (
                          <li
                            key={idx}
                            className="rounded-lg bg-white/[0.03] px-3 py-2 text-sm text-amber-200 ring-1 ring-white/[0.07]"
                          >
                            <MathText text={f} />
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}

                  {plan.examNotes.memoryTrick && (
                    <section className="space-y-1 border-l-2 border-amber-400/60 pl-3.5">
                      <p className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-amber-300">
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>{ui.memoryTrickLabel || "Memory Trick"}</span>
                      </p>
                      <p className="text-sm text-[#EAE6DD]">
                        <MathText text={plan.examNotes.memoryTrick} />
                      </p>
                    </section>
                  )}

                  {plan.examNotes.commonMistakes.length > 0 && (
                    <section className="space-y-2">
                      <p className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-rose-300">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        <span>{ui.mistakesLabel || "Common Mistakes"}</span>
                      </p>
                      <ul className="list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-[#E4DFD4]">
                        {plan.examNotes.commonMistakes.map((m, idx) => (
                          <li key={idx}>
                            <MathText text={m} />
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}

                  {plan.examNotes.boardExamTip && (
                    <section className="border-l-2 border-emerald-400/70 pl-3.5">
                      <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-emerald-400">
                        {ui.boardTipLabel || "Full-Marks Exam Tip"}
                      </p>
                      <p className="mt-1 text-sm text-emerald-100">
                        <MathText text={plan.examNotes.boardExamTip} />
                      </p>
                    </section>
                  )}
                </div>
              ) : (
                <div className="divide-y divide-white/[0.07]">
                  {plan.keyTerms.length === 0 ? (
                    <p className="text-xs text-[#8E897F]">
                      Key terms will appear once lesson wrap-up finishes.
                    </p>
                  ) : (
                    plan.keyTerms.map((kt, idx) => (
                      <div key={idx} className="py-3 first:pt-0">
                        <p className="text-sm font-semibold text-amber-200">
                          <MathText text={kt.term} />
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-[#CFCAC0]">
                          <MathText text={kt.definition} />
                        </p>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}