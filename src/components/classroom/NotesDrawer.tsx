"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  BookOpen,
  Brain,
  Check,
  Copy,
  Eye,
  EyeOff,
  Flame,
  Lightbulb,
  Printer,
  RotateCcw,
  Sparkles,
  Target,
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
  model: string;
  plan: LessonPlan;
  diagramUrl: string | null;
  diagramError: string | null;
  diagramLoading: boolean;
}

function getDetailedDisclaimer(language: LanguageMode): string {
  if (language === "hindi") {
    return "Crackly एक AI ट्यूटर है और इससे गलतियाँ हो सकती हैं। ज़रूरी सूत्र, अंतिम उत्तर और परीक्षा अपडेट अपनी NCERT किताब या आधिकारिक वेबसाइट (cbse.gov.in, ncert.nic.in, nta.ac.in) से ज़रूर जांच लें।";
  }
  if (language === "english") {
    return "Crackly is an AI tutor and can make mistakes. Please verify important formulas, final answers, and exam updates with your NCERT textbook or official portals (cbse.gov.in, ncert.nic.in, nta.ac.in).";
  }
  return "Crackly ek AI tutor hai aur isse galtiyan ho sakti hain. Important formulas, final answers aur exam updates apni NCERT textbook ya official websites (cbse.gov.in, ncert.nic.in, nta.ac.in) se zaroor check karein.";
}

function getShortPdfFooterNote(language: LanguageMode): string {
  if (language === "hindi") {
    return "AI द्वारा तैयार • NCERT से जांच लें";
  }
  if (language === "english") {
    return "AI-generated • Verify with NCERT";
  }
  return "AI-generated • NCERT se verify karein";
}

export function inferStepPriorityTag(
  step: LessonStep,
  plan?: Pick<LessonPlan, "needsDiagram" | "mode">
): ExamPriorityTag {
  if (step.priorityTag) return step.priorityTag;
  if (step.diagramFocus || (plan?.needsDiagram && step.stepNumber === 1)) {
    return "diagram_must";
  }
  const combinedText = `${step.realLifeExample ?? ""} ${step.whyThisStep ?? ""}`.toLowerCase();
  if (/\b(trap|mistake|error|sign|careful|wrong|galti|dhyan)\b/.test(combinedText)) {
    return "exam_trap";
  }
  if (step.highlightFormula || step.mathLatex) {
    return "formula_key";
  }
  if (step.takeaway || step.ncertKeywords.length >= 3) {
    return "board_imp";
  }
  return "core_concept";
}

export function ExamPriorityBadge({
  tag,
  classLevel = 10,
  subject,
  className,
}: {
  tag: ExamPriorityTag;
  classLevel?: number;
  subject?: string;
  className?: string;
}) {
  const isSenior = classLevel >= 11;
  const isBio = /bio/i.test(subject ?? "");

  const meta: Record<
    ExamPriorityTag,
    { label: string; style: string; icon: typeof Flame }
  > = {
    board_imp: {
      label: "Board Imp",
      style: "border-blue-200 bg-blue-50 text-blue-900",
      icon: Target,
    },
    exam_trap: {
      label: isSenior ? (isBio ? "NEET Trap" : "JEE/NEET Trap") : "Exam Trap",
      style: "border-rose-200 bg-rose-50 text-rose-900",
      icon: AlertTriangle,
    },
    diagram_must: {
      label: "Diagram Must",
      style: "border-emerald-200 bg-emerald-50 text-emerald-900",
      icon: Sparkles,
    },
    formula_key: {
      label: "Key Formula",
      style: "border-amber-200 bg-amber-50 text-amber-900",
      icon: Flame,
    },
    core_concept: {
      label: "Core Concept",
      style: "border-paper-line bg-paper text-ink-muted",
      icon: BookOpen,
    },
  };

  const cfg = meta[tag];
  const Icon = cfg.icon;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-extrabold tracking-wide",
        cfg.style,
        className
      )}
    >
      <Icon className="h-2.5 w-2.5 shrink-0" />
      <span>{cfg.label}</span>
    </span>
  );
}

/**
 * Converts plain-text formulas (like x^n, tan^-1(x), ∫, √) into KaTeX-ready $...$ strings
 * while leaving already-wrapped LaTeX untouched.
 */
function normalizeFormulaText(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";

  if (/\$[^$\n]+\$|\$\$[\s\S]*?\$\$/.test(trimmed)) {
    return trimmed;
  }

  // Handle "Label: formula" pattern (e.g. "Power Rule: \int x^n dx = ...")
  const colonIdx = trimmed.indexOf(":");
  if (colonIdx > 1 && colonIdx < 42) {
    const label = trimmed.slice(0, colonIdx).trim();
    const expr = trimmed.slice(colonIdx + 1).trim();
    if (expr && !/[=^_\\∫√]/.test(label)) {
      return `**${label}:** ${normalizeFormulaText(expr)}`;
    }
  }

  const converted = trimmed
    .replace(/∫/g, "\\int ")
    .replace(/∞/g, "\\infty")
    .replace(/π/g, "\\pi")
    .replace(/±/g, "\\pm ")
    .replace(/≤/g, "\\le ")
    .replace(/≥/g, "\\ge ")
    .replace(/≠/g, "\\neq ")
    .replace(/×/g, "\\times ")
    .replace(/·/g, "\\cdot ")
    .replace(/=>/g, "\\Rightarrow ")
    .replace(/->/g, "\\rightarrow ")
    .replace(/√\(([^)]+)\)/g, "\\sqrt{$1}")
    .replace(/√([a-zA-Z0-9]+)/g, "\\sqrt{$1}")
    .replace(/\b(sin|cos|tan|sec|csc|cot)\s*\^\s*-1\b/gi, "\\$1^{-1}")
    .replace(/\bcosec\s*\^\s*-1\b/gi, "\\operatorname{cosec}^{-1}")
    .replace(
      /(?<!\\)\b(sin|cos|tan|sec|csc|cot|log|ln)\b(?=\s*[\^(\[a-zA-Z0-9])/g,
      "\\$1"
    )
    .replace(/\^\(([^)]+)\)/g, "^{$1}")
    .replace(/_\(([^)]+)\)/g, "_{$1}");

  const looksLikeMath = /\\[a-zA-Z]+|[=^_]|\/[a-zA-Z0-9(]/.test(converted);
  if (!looksLikeMath) return trimmed;

  const nonMathProseWords = converted
    .replace(/\\[a-zA-Z]+/g, " ")
    .match(/\b(?!sin|cos|tan|sec|csc|cosec|cot|log|exp|lim|max|min|det|adj|mod|arc)[a-zA-Z]{4,}\b/gi);

  if (nonMathProseWords && nonMathProseWords.length >= 2) {
    return trimmed;
  }

  return `$${converted}$`;
}

function stripOuterMathDelimiters(raw: string): string {
  return raw
    .trim()
    .replace(/^\$\$\s*|\s*\$\$$/g, "")
    .replace(/^\$\s*|\s*\$$/g, "")
    .trim();
}

function RecallText({
  text,
  recallMode,
  idPrefix,
  revealedMap,
  onReveal,
  blurWhole = false,
}: {
  text: string;
  recallMode: boolean;
  idPrefix: string;
  revealedMap: Record<string, boolean>;
  onReveal: (key: string) => void;
  blurWhole?: boolean;
}) {
  if (!recallMode) {
    return <MathText text={text} />;
  }

  if (blurWhole) {
    const key = `${idPrefix}-whole`;
    const isOpen = Boolean(revealedMap[key]);
    return (
      <button
        type="button"
        onClick={() => onReveal(key)}
        className={cn(
          "inline-block rounded-lg text-left transition-all",
          isOpen
            ? "bg-emerald-50/70 px-1.5 py-0.5"
            : "cursor-pointer select-none bg-amber-100/70 px-2 py-1 hover:bg-amber-100"
        )}
        title={isOpen ? "Revealed" : "Tap to reveal answer"}
      >
        <span
          className={cn(
            "transition-all duration-200",
            isOpen ? "blur-0" : "blur-[5px]"
          )}
        >
          <MathText text={text} />
        </span>
      </button>
    );
  }

  const parts = text.split(/(\*\*[^*]+\*\*|\$[^$\n]+\$)/g);
  const hasBlankable = parts.some(
    (p, idx) => idx % 2 === 1 && p.trim().length > 0
  );

  if (!hasBlankable && text.length > 28) {
    const cut = text.indexOf(" ", Math.floor(text.length * 0.42));
    if (cut > 8 && cut < text.length - 6) {
      const lead = text.slice(0, cut + 1);
      const tail = text.slice(cut + 1);
      const key = `${idPrefix}-tail`;
      const isOpen = Boolean(revealedMap[key]);
      return (
        <span>
          <MathText text={lead} />
          <button
            type="button"
            onClick={() => onReveal(key)}
            className={cn(
              "inline rounded-md px-1.5 py-0.5 text-left align-baseline transition-all",
              isOpen
                ? "bg-emerald-50 text-emerald-950"
                : "cursor-pointer select-none bg-amber-100/80 hover:bg-amber-200/70"
            )}
            title={isOpen ? "Revealed" : "Tap to reveal"}
          >
            <span
              className={cn(
                "transition-all duration-200",
                isOpen ? "blur-0" : "blur-[5px]"
              )}
            >
              <MathText text={tail} />
            </span>
          </button>
        </span>
      );
    }
  }

  return (
    <span>
      {parts.map((part, idx) => {
        if (!part) return null;
        if (idx % 2 === 0) {
          return <MathText key={idx} text={part} />;
        }
        const key = `${idPrefix}-${idx}`;
        const isOpen = Boolean(revealedMap[key]);
        return (
          <button
            key={idx}
            type="button"
            onClick={() => onReveal(key)}
            className={cn(
              "mx-0.5 inline rounded-md px-1.5 py-0.5 align-baseline transition-all",
              isOpen
                ? "bg-emerald-100/80 text-emerald-950"
                : "cursor-pointer select-none bg-amber-200/70 hover:bg-amber-200"
            )}
            title={isOpen ? "Revealed" : "Tap to reveal keyword"}
          >
            <span
              className={cn(
                "inline-block transition-all duration-200",
                isOpen ? "blur-0" : "blur-[5px]"
              )}
            >
              <MathText text={part} />
            </span>
          </button>
        );
      })}
    </span>
  );
}

export function buildPlainTextNotes(record: LessonRecordItem): string {
  const { plan } = record;
  const lines: string[] = [
    `${plan.title} (Class ${plan.classLevel} • ${plan.subject})`,
    "=".repeat(54),
    "",
  ];

  if (plan.problemStatement) {
    lines.push("PROBLEM:", plan.problemStatement, "");
  }
  if (plan.diagramLabels.length > 0) {
    lines.push(`DIAGRAM PARTS (${plan.diagramTitle || plan.title}):`);
    plan.diagramLabels.forEach((dl, i) =>
      lines.push(`   ${i + 1}. ${dl.name}: ${dl.role}`)
    );
    lines.push("");
  }
  if (plan.examNotes.coreDefinition) {
    lines.push("CORE CONCEPT:", plan.examNotes.coreDefinition, "");
  }
  if (plan.examNotes.flowSummary.length > 0) {
    lines.push("QUICK PATHWAY:", plan.examNotes.flowSummary.join(" -> "), "");
  }

  lines.push("STEP-BY-STEP REVISION NOTES:");
  plan.steps.forEach((step) => {
    lines.push(`\n${step.stepNumber}. ${step.noteHeading || step.boardHeading}`);
    if (step.highlightFormula) lines.push(`   Formula: ${step.highlightFormula}`);
    step.noteBullets.forEach((b) => lines.push(`   • ${b}`));
    if (step.takeaway) lines.push(`   Takeaway: ${step.takeaway}`);
  });

  if (plan.finalAnswer) {
    lines.push("\nFINAL ANSWER:", plan.finalAnswer);
  }
  if (plan.verificationNote) {
    lines.push("\nVERIFICATION:", plan.verificationNote);
  }
  if (plan.examNotes.examAnswer) {
    lines.push("\nBOARD EXAM ANSWER:", plan.examNotes.examAnswer);
  }
  if (plan.examNotes.keyFormulas.length > 0) {
    lines.push("\nKEY FORMULAS:");
    plan.examNotes.keyFormulas.forEach((f) => lines.push(`   • ${f}`));
  }
  if (plan.examNotes.commonMistakes.length > 0) {
    lines.push("\nCOMMON MISTAKES TO AVOID:");
    plan.examNotes.commonMistakes.forEach((m) => lines.push(`   • ${m}`));
  }
  if (plan.examNotes.memoryTrick) {
    lines.push("\nMEMORY TRICK:", plan.examNotes.memoryTrick);
  }
  if (plan.examNotes.boardExamTip) {
    lines.push("\nFULL-MARKS EXAM TIP:", plan.examNotes.boardExamTip);
  }
  if (plan.keyTerms.length > 0) {
    lines.push("\nKEY TERMS:");
    plan.keyTerms.forEach((kt) => lines.push(`   • ${kt.term}: ${kt.definition}`));
  }

  lines.push("", "—", getDetailedDisclaimer(record.language));

  return lines.join("\n");
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Formats prose with **bold** while preserving $...$ and $$...$$ intact for KaTeX auto-render,
 * and auto-wraps stray plain-text powers/inverse trig (e.g. x^n, tan^-1(x)) so raw text never leaks in PDF.
 */
function formatRichHtml(raw: string): string {
  const segments = raw.split(/(\$\$[\s\S]*?\$\$|\$[^$\n]+\$)/g);
  return segments
    .map((seg, idx) => {
      if (idx % 2 === 1) {
        return escapeHtml(seg);
      }

      const upgraded = seg
        .replace(
          /\b(sin|cos|tan|sec|csc|cot)\s*\^\s*-1(?:\s*\(([^)]+)\))?/gi,
          (_, fn: string, arg?: string) =>
            arg ? `$\\${fn.toLowerCase()}^{-1}(${arg})$` : `$\\${fn.toLowerCase()}^{-1}$`
        )
        .replace(
          /\b([a-zA-Z])\^(\{[^}]+\}|\([^)]+\)|-?\d+|[nmkx])\b/g,
          (_, base: string, exp: string) => {
            const cleanExp =
              exp.startsWith("(") && exp.endsWith(")")
                ? `{${exp.slice(1, -1)}}`
                : exp.startsWith("{")
                  ? exp
                  : `{${exp}}`;
            return `$${base}^${cleanExp}$`;
          }
        );

      return upgraded
        .split(/(\$[^$\n]+\$)/g)
        .map((sub, subIdx) => {
          if (subIdx % 2 === 1) return escapeHtml(sub);
          return escapeHtml(sub)
            .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
            .replace(/\n/g, "<br />");
        })
        .join("");
    })
    .join("");
}

function priorityTagLabel(
  tag: ExamPriorityTag,
  classLevel: number,
  subject: string
): { label: string; bg: string; color: string; border: string } {
  const isSenior = classLevel >= 11;
  const isBio = /bio/i.test(subject);
  switch (tag) {
    case "board_imp":
      return {
        label: "Board Imp",
        bg: "#EFF6FF",
        color: "#1E3A8A",
        border: "#BFDBFE",
      };
    case "exam_trap":
      return {
        label: isSenior ? (isBio ? "NEET Trap" : "JEE/NEET Trap") : "Exam Trap",
        bg: "#FFF1F2",
        color: "#881337",
        border: "#FECDD3",
      };
    case "diagram_must":
      return {
        label: "Diagram Must",
        bg: "#ECFDF5",
        color: "#065F46",
        border: "#A7F3D0",
      };
    case "formula_key":
      return {
        label: "Key Formula",
        bg: "#FFFBEB",
        color: "#78350F",
        border: "#FDE68A",
      };
    default:
      return {
        label: "Core Concept",
        bg: "#F5F5F4",
        color: "#44403C",
        border: "#E7E5E4",
      };
  }
}

/**
 * Captures the live rendered vector SVG (FunctionPlot, LPP Feasible Region, Galvanic Cell, Electric Field)
 * + any companion LPP corner-point table directly from the active classroom DOM.
 */
function captureLiveVisualForPdf(plan: LessonPlan): {
  svgHtml: string | null;
  tableHtml: string | null;
} {
  if (typeof document === "undefined" || !plan.visualSpec) {
    return { svgHtml: null, tableHtml: null };
  }

  let targetSvg: SVGSVGElement | null = null;
  if (plan.visualSpec.type === "linear_program") {
    targetSvg = document.querySelector(
      'svg[aria-label*="Linear Programming"]'
    ) as SVGSVGElement | null;
  } else if (plan.visualSpec.type === "function_plot") {
    targetSvg = document.querySelector(
      'svg[aria-label^="Graph of"]'
    ) as SVGSVGElement | null;
  } else if (plan.visualSpec.type === "galvanic_cell") {
    targetSvg = document.querySelector(
      'svg[viewBox="0 0 640 210"]'
    ) as SVGSVGElement | null;
  } else if (plan.visualSpec.type === "electric_field") {
    targetSvg = document.querySelector(
      'svg[viewBox="0 0 640 150"]'
    ) as SVGSVGElement | null;
  }

  if (!targetSvg) return { svgHtml: null, tableHtml: null };

  const clone = targetSvg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  clone.removeAttribute("class");
  clone.setAttribute(
    "style",
    "width: 100%; max-height: 360px; height: auto; display: block; margin: 0 auto;"
  );
  clone
    .querySelectorAll('[pointer-events="none"]')
    .forEach((node) => node.remove());

  const svgHtml = new XMLSerializer().serializeToString(clone);

  let tableHtml: string | null = null;
  const wrapper = targetSvg.closest(".flex.flex-col");
  const tableEl = wrapper?.querySelector("table");
  if (tableEl) {
    tableHtml = tableEl.outerHTML;
  }

  return { svgHtml, tableHtml };
}

function getInheritedKatexCssLinks(): string {
  if (typeof document === "undefined") return "";
  const links = Array.from(
    document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')
  )
    .map((el) => el.href)
    .filter((href) => /katex/i.test(href));

  return links
    .map((href) => `<link rel="stylesheet" href="${escapeHtml(href)}" />`)
    .join("\n  ");
}

function openPrintableNotesWindow(
  record: LessonRecordItem,
  disclaimerOverride?: string
) {
  if (typeof window === "undefined") return;
  const { plan, diagramUrl } = record;
  const win = window.open("", "_blank", "width=980,height=820");
  if (!win) {
    window.print();
    return;
  }

  const capturedVisual = captureLiveVisualForPdf(plan);
  const inheritedKatexCss = getInheritedKatexCssLinks();
  const generatedDate = new Date().toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  const disclaimerText =
    disclaimerOverride?.trim() || getDetailedDisclaimer(record.language);
  const shortFooterNote = getShortPdfFooterNote(record.language);

  // 1. Given Data Grid
  const givenHtml =
    plan.givenData.length > 0
      ? `<div class="section-block">
          <h2>Given Data & Parameters</h2>
          <div class="given-grid">
            ${plan.givenData
              .map(
                (g) => `
              <div class="given-card">
                <div class="given-eq">${formatRichHtml(g.symbol)} = <span class="accent">${formatRichHtml(g.value)}</span></div>
                <div class="given-meaning">${formatRichHtml(g.meaning)}</div>
              </div>`
              )
              .join("")}
          </div>
        </div>`
      : "";

  // 2. Science / Biology 2D Diagram + Detailed Labelled Parts Table
  const diagramSectionHtml =
    diagramUrl || plan.diagramLabels.length > 0
      ? `<div class="section-block diagram-section">
          <h2>Detailed Diagram & Labelled Structure</h2>
          <div class="diagram-box">
            <div class="diagram-title">${escapeHtml(plan.diagramTitle || plan.title)}</div>
            ${
              diagramUrl
                ? `<img class="diagram-img" src="${escapeHtml(diagramUrl)}" alt="${escapeHtml(plan.diagramTitle || plan.title)}" />`
                : ""
            }
          </div>
          ${
            plan.diagramLabels.length > 0
              ? `<table class="data-table">
                  <thead>
                    <tr>
                      <th style="width: 38px;">#</th>
                      <th style="width: 28%;">Part / Structure</th>
                      <th>Detailed Function & Exam Role</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${plan.diagramLabels
                      .map(
                        (dl, idx) => `
                      <tr>
                        <td class="num-cell">${idx + 1}</td>
                        <td class="part-cell">${formatRichHtml(dl.name)}</td>
                        <td>${formatRichHtml(dl.role)}</td>
                      </tr>`
                      )
                      .join("")}
                  </tbody>
                </table>`
              : ""
          }
        </div>`
      : "";

  // 3. Live Math / LPP / Chemistry / Physics Vector Graph
  const visualMetaPills: string[] = [];
  if (plan.visualSpec?.type === "function_plot" && plan.visualSpec.functionPlot) {
    const fp = plan.visualSpec.functionPlot;
    visualMetaPills.push(`${fp.label || "y₁"} = ${fp.expression}`);
    if (fp.secondExpression) {
      visualMetaPills.push(
        `${fp.secondLabel || "y₂"} = ${fp.secondExpression}`
      );
    }
    if (fp.shadeFrom != null && fp.shadeTo != null) {
      visualMetaPills.push(`Interval: [${fp.shadeFrom}, ${fp.shadeTo}]`);
    }
  } else if (
    plan.visualSpec?.type === "linear_program" &&
    plan.visualSpec.linearProgram
  ) {
    const lp = plan.visualSpec.linearProgram;
    visualMetaPills.push(
      `${lp.sense === "max" ? "Maximize" : "Minimize"} ${lp.objectiveLabel || `Z = ${lp.cx}x + ${lp.cy}y`}`
    );
    lp.constraints.forEach((c) => {
      if (c.label) visualMetaPills.push(c.label);
    });
  }

  const liveVisualSectionHtml =
    capturedVisual.svgHtml && plan.visualSpec
      ? `<div class="section-block diagram-section">
          <h2>${escapeHtml(plan.visualSpec.title || "Mathematical Graph & Visual")}</h2>
          ${
            visualMetaPills.length > 0
              ? `<div class="pill-row">${visualMetaPills
                  .map((p) => `<span class="meta-pill">${escapeHtml(p)}</span>`)
                  .join("")}</div>`
              : ""
          }
          <div class="diagram-box">${capturedVisual.svgHtml}</div>
          ${
            capturedVisual.tableHtml
              ? `<div class="lpp-table-wrap">${capturedVisual.tableHtml}</div>`
              : ""
          }
          ${
            plan.visualSpec.caption
              ? `<p class="caption-note">${formatRichHtml(plan.visualSpec.caption)}</p>`
              : ""
          }
        </div>`
      : "";

  // 4. Quick Flow Pathway
  const flowHtml =
    plan.examNotes.flowSummary.length > 0
      ? `<div class="section-block">
          <h2>Quick Revision Pathway</h2>
          <div class="flow-chain">
            ${plan.examNotes.flowSummary
              .map(
                (st, i) =>
                  `<span class="flow-node">${formatRichHtml(st)}</span>${
                    i < plan.examNotes.flowSummary.length - 1
                      ? `<span class="flow-arrow">→</span>`
                      : ""
                  }`
              )
              .join("")}
          </div>
        </div>`
      : "";

  // 5. Full Detailed Steps
  const stepsHtml = plan.steps
    .map((s) => {
      const tag = inferStepPriorityTag(s, plan);
      const badge = priorityTagLabel(tag, plan.classLevel, plan.subject);
      const bullets = s.noteBullets.length > 0 ? s.noteBullets : s.boardLines;
      const cleanLatex = s.mathLatex ? stripOuterMathDelimiters(s.mathLatex) : null;
      const cleanHighlight = s.highlightFormula
        ? normalizeFormulaText(s.highlightFormula)
        : null;

      return `
        <div class="card step-card">
          <div class="step-head">
            <h3><span class="step-num">${s.stepNumber}</span> ${formatRichHtml(s.noteHeading || s.boardHeading)}</h3>
            <span class="badge" style="background:${badge.bg};color:${badge.color};border-color:${badge.border};">${escapeHtml(badge.label)}</span>
          </div>
          ${s.diagramFocus ? `<div class="focus-chip">Active Diagram Part: <strong>${escapeHtml(s.diagramFocus)}</strong></div>` : ""}
          ${s.explanation ? `<p class="step-exp">${formatRichHtml(s.explanation)}</p>` : ""}
          ${cleanLatex ? `<div class="math-box">$$${escapeHtml(cleanLatex)}$$</div>` : ""}
          ${cleanHighlight ? `<div class="formula">${formatRichHtml(cleanHighlight)}</div>` : ""}
          ${
            bullets.length > 0
              ? `<ul>${bullets.map((b) => `<li>${formatRichHtml(b)}</li>`).join("")}</ul>`
              : ""
          }
          ${s.whyThisStep ? `<p class="sub-note"><strong>Why It Matters:</strong> ${formatRichHtml(s.whyThisStep)}</p>` : ""}
          ${s.takeaway ? `<p class="takeaway"><strong>Golden Takeaway:</strong> ${formatRichHtml(s.takeaway)}</p>` : ""}
          ${s.realLifeExample ? `<p class="sub-note"><strong>Quick Tip / Example:</strong> ${formatRichHtml(s.realLifeExample)}</p>` : ""}
        </div>`;
    })
    .join("");

  // 6. Comparison Table
  const comparisonHtml =
    plan.examNotes.comparisonHeaders.length > 0 &&
    plan.examNotes.comparisonRows.length > 0
      ? `<div class="section-block">
          <h2>${escapeHtml(plan.examNotes.comparisonTitle || "Comparison Table")}</h2>
          <table class="data-table">
            <thead>
              <tr>${plan.examNotes.comparisonHeaders.map((h) => `<th>${formatRichHtml(h)}</th>`).join("")}</tr>
            </thead>
            <tbody>
              ${plan.examNotes.comparisonRows
                .map(
                  (row) =>
                    `<tr>${row.map((cell) => `<td>${formatRichHtml(cell)}</td>`).join("")}</tr>`
                )
                .join("")}
            </tbody>
          </table>
        </div>`
      : "";

  // 7. Key Formulas, Mistakes, Tricks, Terms
  const formulasHtml =
    plan.examNotes.keyFormulas.length > 0
      ? `<div class="section-block">
          <h2>Key Formulas & Identities</h2>
          <div class="formula-grid">
            ${plan.examNotes.keyFormulas
              .map(
                (f) =>
                  `<div class="formula-item">${formatRichHtml(normalizeFormulaText(f))}</div>`
              )
              .join("")}
          </div>
        </div>`
      : "";

  const mistakesHtml =
    plan.examNotes.commonMistakes.length > 0
      ? `<div class="section-block">
          <h2>Common Exam Mistakes to Avoid</h2>
          <div class="card danger-card">
            <ul>${plan.examNotes.commonMistakes.map((m) => `<li>${formatRichHtml(m)}</li>`).join("")}</ul>
          </div>
        </div>`
      : "";

  const termsHtml =
    plan.keyTerms.length > 0
      ? `<div class="section-block">
          <h2>Key Terms Glossary</h2>
          <table class="data-table">
            <thead>
              <tr><th style="width:28%;">Term</th><th>Definition</th></tr>
            </thead>
            <tbody>
              ${plan.keyTerms
                .map(
                  (kt) =>
                    `<tr><td class="part-cell">${formatRichHtml(kt.term)}</td><td>${formatRichHtml(kt.definition)}</td></tr>`
                )
                .join("")}
            </tbody>
          </table>
        </div>`
      : "";

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(plan.title)} — Crackly Study Notes</title>
  ${inheritedKatexCss}
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css" />
  <style>
    /* margin: 0 removes Chrome/Edge browser-injected "about:blank" & timestamp headers/footers */
    @page { size: A4; margin: 0; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    html, body {
      margin: 0;
      padding: 0;
      background: #ffffff;
      color: #1a1a1a;
      font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
      line-height: 1.58;
      font-size: 13px;
    }
    .screen-wrap {
      max-width: 840px;
      margin: 0 auto;
      padding: 18px 20px 44px;
    }
    .print-shell {
      width: 100%;
      border-collapse: collapse;
    }
    .print-shell > thead,
    .print-shell > tfoot {
      display: none;
    }
    .print-body {
      padding: 0;
      vertical-align: top;
    }
    .print-toolbar {
      position: sticky;
      top: 10px;
      z-index: 20;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      background: #1a1a1a;
      color: #faf9f6;
      padding: 10px 16px;
      border-radius: 12px;
      margin-bottom: 18px;
      box-shadow: 0 6px 20px rgba(0, 0, 0, 0.14);
    }
    .print-toolbar span { font-size: 12px; font-weight: 600; }
    .print-btn {
      background: #facc15;
      color: #1a1a1a;
      border: none;
      border-radius: 999px;
      padding: 7px 16px;
      font-size: 12px;
      font-weight: 800;
      cursor: pointer;
      white-space: nowrap;
    }
    header {
      border-bottom: 2.5px solid #1a1a1a;
      padding-bottom: 12px;
      margin-bottom: 18px;
    }
    .brand {
      font-size: 11px;
      font-weight: 800;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: #2563eb;
    }
    h1 { margin: 4px 0 0; font-size: 21px; line-height: 1.25; }
    .meta { color: #57534e; font-size: 12px; margin-top: 5px; font-weight: 600; }
    h2 {
      font-size: 11.5px;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: #1d4ed8;
      margin: 18px 0 8px;
      border-bottom: 1px solid #e7e5e4;
      padding-bottom: 4px;
      break-after: avoid;
      page-break-after: avoid;
    }
    h3 { margin: 0; font-size: 14px; display: flex; align-items: center; gap: 7px; }
    .section-block { margin-bottom: 14px; }
    .diagram-section { break-inside: avoid; page-break-inside: avoid; }
    .card {
      border: 1px solid #e7e5e4;
      border-radius: 12px;
      padding: 13px 15px;
      margin-bottom: 12px;
      background: #ffffff;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    /* Allow tall formula-sheet steps to flow across pages cleanly without giant blank gaps */
    .step-card {
      break-inside: auto;
      page-break-inside: auto;
    }
    .step-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
      margin-bottom: 8px;
      break-after: avoid;
      page-break-after: avoid;
    }
    .step-num {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 22px;
      height: 22px;
      border-radius: 999px;
      background: #1a1a1a;
      color: #ffffff;
      font-size: 11px;
      font-weight: 800;
      flex-shrink: 0;
    }
    .badge {
      display: inline-block;
      border: 1px solid #e7e5e4;
      border-radius: 999px;
      padding: 2px 9px;
      font-size: 10px;
      font-weight: 800;
      white-space: nowrap;
    }
    .focus-chip {
      display: inline-block;
      background: #fef9c3;
      border: 1px solid #fde047;
      border-radius: 8px;
      padding: 2px 9px;
      font-size: 11px;
      margin-bottom: 7px;
    }
    .step-exp { margin: 4px 0 8px; color: #292524; }
    .math-box {
      background: #faf9f6;
      border: 1px solid #e7e5e4;
      border-radius: 10px;
      padding: 10px 12px;
      margin: 8px 0;
      text-align: center;
      overflow-x: auto;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .math-box .katex-display {
      margin: 0.25em 0 !important;
      overflow-x: auto;
      overflow-y: hidden;
    }
    .formula {
      background: #fef9c3;
      border: 1px solid #fde68a;
      padding: 7px 11px;
      border-radius: 9px;
      font-weight: 700;
      margin: 7px 0;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .formula-grid {
      display: grid;
      grid-template-columns: 1fr;
      gap: 7px;
    }
    .formula-item {
      border: 1px solid #e7e5e4;
      background: #faf9f6;
      border-radius: 10px;
      padding: 8px 12px;
      font-size: 12.5px;
      font-weight: 600;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    ul { margin: 6px 0 4px 18px; padding: 0; }
    li { margin-bottom: 4px; }
    .sub-note { font-size: 12px; color: #44403c; margin: 6px 0 0; }
    .takeaway {
      background: #f5f5f4;
      border-left: 3px solid #2563eb;
      padding: 6px 10px;
      border-radius: 6px;
      font-size: 12px;
      margin: 8px 0 0;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .diagram-box {
      border: 1.5px solid #d6d3d1;
      border-radius: 14px;
      background: #faf9f6;
      padding: 12px;
      text-align: center;
      margin-bottom: 10px;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .diagram-title {
      font-size: 12.5px;
      font-weight: 800;
      margin-bottom: 8px;
      color: #1a1a1a;
    }
    .diagram-img {
      max-width: 100%;
      max-height: 410px;
      width: auto;
      object-fit: contain;
      display: block;
      margin: 0 auto;
      border-radius: 8px;
      background: #ffffff;
    }
    .pill-row { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 8px; }
    .meta-pill {
      background: #f5f5f4;
      border: 1px solid #d6d3d1;
      border-radius: 999px;
      padding: 2px 9px;
      font-size: 11px;
      font-family: ui-monospace, SFMono-Regular, monospace;
      font-weight: 700;
    }
    .caption-note { font-size: 11.5px; color: #57534e; margin: 4px 0 0; }
    .given-grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 8px;
    }
    .given-card {
      border: 1px solid #e7e5e4;
      background: #faf9f6;
      border-radius: 10px;
      padding: 8px 10px;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .given-eq { font-weight: 800; font-size: 12.5px; }
    .given-eq .accent { color: #1d4ed8; }
    .given-meaning { font-size: 11px; color: #57534e; margin-top: 2px; }
    .flow-chain { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
    .flow-node {
      background: #faf9f6;
      border: 1px solid #d6d3d1;
      border-radius: 8px;
      padding: 4px 9px;
      font-size: 11.5px;
      font-weight: 700;
    }
    .flow-arrow { font-weight: 800; color: #57534e; }
    .data-table, .lpp-table-wrap table {
      width: 100%;
      border-collapse: collapse;
      font-size: 12px;
      margin-top: 6px;
      background: #ffffff;
    }
    .data-table tr, .lpp-table-wrap tr {
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .data-table th, .data-table td,
    .lpp-table-wrap th, .lpp-table-wrap td {
      border: 1px solid #e7e5e4;
      padding: 7px 10px;
      text-align: left;
      vertical-align: top;
    }
    .data-table th, .lpp-table-wrap th {
      background: #faf9f6;
      font-weight: 800;
      font-size: 11px;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: #44403c;
    }
    .num-cell { font-weight: 800; text-align: center !important; color: #1d4ed8; }
    .part-cell { font-weight: 800; color: #1a1a1a; }
    .answer {
      background: #ecfdf5;
      border: 1.5px solid #6ee7b7;
      padding: 12px 15px;
      border-radius: 12px;
      font-weight: 800;
      font-size: 14.5px;
      color: #064e3b;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .verify-box {
      margin-top: 8px;
      background: #ffffff;
      border: 1px solid #a7f3d0;
      border-radius: 9px;
      padding: 8px 11px;
      font-size: 12px;
      font-weight: 500;
      color: #065f46;
    }
    .danger-card { background: #fff1f2; border-color: #fecdd3; color: #881337; }
    .tip-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .tip-card { background: #fffbeb; border-color: #fde68a; }
    .exam-tip-card { background: #ecfdf5; border-color: #a7f3d0; }
    .ai-disclaimer {
      margin: 22px 0 6px;
      padding-top: 10px;
      border-top: 1px dashed #d6d3d1;
      font-size: 10.5px;
      line-height: 1.5;
      color: #78716c;
      text-align: center;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .running-footer {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      border-top: 1px solid #e7e5e4;
      padding-top: 5px;
      font-size: 9.5px;
      font-weight: 600;
      color: #78716c;
    }
    @media print {
      .screen-wrap {
        max-width: 100%;
        padding: 0;
      }
      .no-print { display: none !important; }
      .print-shell > thead { display: table-header-group; }
      .print-shell > tfoot { display: table-footer-group; }
      .print-spacer-top { height: 12mm; }
      .print-spacer-bottom {
        height: 14mm;
        vertical-align: bottom;
        padding: 0 14mm 5mm;
      }
      .print-body { padding: 0 14mm; }
      .math-box { overflow: visible; }
      .math-box .katex { font-size: 0.96em; }
    }
  </style>
</head>
<body>
  <div class="screen-wrap">
    <div class="print-toolbar no-print">
      <span>Crackly Clean PDF — Save as PDF me "Background graphics" ON rakhein</span>
      <button class="print-btn" onclick="window.print()">Download / Print PDF</button>
    </div>

    <table class="print-shell">
      <thead>
        <tr><td class="print-spacer-top"></td></tr>
      </thead>
      <tbody>
        <tr>
          <td class="print-body">
            <header>
              <div class="brand">Crackly Study Notes</div>
              <h1>${formatRichHtml(plan.title)}</h1>
              <div class="meta">Class ${plan.classLevel} • ${escapeHtml(plan.subject)} • ${plan.mode === "problem" ? "Step-by-Step Solver" : "Deep Concept Notes"} • ${escapeHtml(generatedDate)}</div>
            </header>

            ${
              plan.problemStatement
                ? `<div class="card"><strong>Question:</strong> ${formatRichHtml(plan.problemStatement)}</div>`
                : ""
            }

            ${
              plan.conceptIntuition
                ? `<div class="card"><strong>Big Picture:</strong> ${formatRichHtml(plan.conceptIntuition)}</div>`
                : ""
            }

            ${givenHtml}
            ${diagramSectionHtml}
            ${liveVisualSectionHtml}

            <div class="section-block">
              <h2>Core Concept</h2>
              <div class="card">${formatRichHtml(plan.examNotes.coreDefinition)}</div>
            </div>

            ${flowHtml}

            <div class="section-block">
              <h2>Detailed Step-by-Step Breakdown</h2>
              ${stepsHtml}
            </div>

            ${
              plan.finalAnswer
                ? `<div class="section-block">
                    <h2>Verified Final Answer</h2>
                    <div class="answer">
                      <div>${formatRichHtml(plan.finalAnswer)}</div>
                      ${
                        plan.verificationNote
                          ? `<div class="verify-box"><strong>Verification Check:</strong> ${formatRichHtml(plan.verificationNote)}</div>`
                          : ""
                      }
                    </div>
                  </div>`
                : ""
            }

            ${
              plan.examNotes.examAnswer
                ? `<div class="section-block">
                    <h2>Ready-to-Write Board Exam Answer</h2>
                    <div class="card">${formatRichHtml(plan.examNotes.examAnswer)}</div>
                  </div>`
                : ""
            }

            ${formulasHtml}
            ${comparisonHtml}
            ${mistakesHtml}

            ${
              plan.examNotes.memoryTrick || plan.examNotes.boardExamTip
                ? `<div class="section-block tip-grid">
                    ${
                      plan.examNotes.memoryTrick
                        ? `<div class="card tip-card"><strong>Memory Trick:</strong><br />${formatRichHtml(plan.examNotes.memoryTrick)}</div>`
                        : ""
                    }
                    ${
                      plan.examNotes.boardExamTip
                        ? `<div class="card exam-tip-card"><strong>Full-Marks Exam Tip:</strong><br />${formatRichHtml(plan.examNotes.boardExamTip)}</div>`
                        : ""
                    }
                  </div>`
                : ""
            }

            ${termsHtml}

            <p class="ai-disclaimer">${escapeHtml(disclaimerText)}</p>
          </td>
        </tr>
      </tbody>
      <tfoot>
        <tr>
          <td class="print-spacer-bottom">
            <div class="running-footer">
              <span>Crackly • Class ${plan.classLevel} ${escapeHtml(plan.subject)} • ${escapeHtml(shortFooterNote)}</span>
              <span>${escapeHtml(plan.title)}</span>
            </div>
          </td>
        </tr>
      </tfoot>
    </table>
  </div>

  <script>
    (function () {
      function loadScript(src, fallbackSrc) {
        return new Promise(function (resolve) {
          var s = document.createElement("script");
          s.src = src;
          s.onload = function () { resolve(true); };
          s.onerror = function () {
            if (!fallbackSrc) { resolve(false); return; }
            var f = document.createElement("script");
            f.src = fallbackSrc;
            f.onload = function () { resolve(true); };
            f.onerror = function () { resolve(false); };
            document.head.appendChild(f);
          };
          document.head.appendChild(s);
        });
      }

      function waitForImages() {
        var imgs = Array.from(document.querySelectorAll("img"));
        return Promise.all(
          imgs.map(function (img) {
            if (img.complete && img.naturalWidth > 0) return Promise.resolve();
            return new Promise(function (resolve) {
              var done = function () { resolve(); };
              img.addEventListener("load", done, { once: true });
              img.addEventListener("error", done, { once: true });
              setTimeout(done, 4000);
            });
          })
        );
      }

      function initPdf() {
        loadScript(
          "https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.js",
          "https://unpkg.com/katex@0.16.11/dist/katex.min.js"
        )
          .then(function () {
            return loadScript(
              "https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/contrib/auto-render.min.js",
              "https://unpkg.com/katex@0.16.11/dist/contrib/auto-render.min.js"
            );
          })
          .then(function () {
            try {
              if (typeof window.renderMathInElement === "function") {
                window.renderMathInElement(document.body, {
                  delimiters: [
                    { left: "$$", right: "$$", display: true },
                    { left: "$", right: "$", display: false },
                    { left: "\\\\[", right: "\\\\]", display: true },
                    { left: "\\\\(", right: "\\\\)", display: false }
                  ],
                  throwOnError: false,
                  strict: "ignore"
                });
              }
            } catch (e) {}

            var fontWait = document.fonts && document.fonts.ready
              ? document.fonts.ready
              : Promise.resolve();

            return Promise.all([waitForImages(), fontWait]);
          })
          .then(function () {
            setTimeout(function () {
              window.focus();
              window.print();
            }, 300);
          });
      }

      if (document.readyState === "complete") {
        initPdf();
      } else {
        window.addEventListener("load", initPdf, { once: true });
      }
    })();
  </script>
</body>
</html>`;

  win.document.open();
  win.document.write(html);
  win.document.close();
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
}: {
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
}) {
  const [recallMode, setRecallMode] = useState(false);
  const [revealedMap, setRevealedMap] = useState<Record<string, boolean>>({});
  const [revealAllFlag, setRevealAllFlag] = useState(false);

  useEffect(() => {
    setRevealedMap({});
    setRevealAllFlag(false);
  }, [activeRecord?.id, recallMode]);

  const handleRevealOne = (key: string) => {
    setRevealedMap((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const revealedCount = Object.values(revealedMap).filter(Boolean).length;
  const effectiveRecall = recallMode && !revealAllFlag;

  const plan = activeRecord?.plan ?? null;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex justify-end bg-ink/35 backdrop-blur-[2px]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.aside
            className="flex h-full w-full max-w-xl flex-col border-l border-ink/15 bg-paper p-5 shadow-2xl"
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="mb-3.5 flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="truncate text-base font-black text-ink">
                  {ui.notebookTitle}
                </h2>
                {plan && (
                  <p className="mt-0.5 truncate text-[11.5px] text-ink-muted">
                    {plan.title} • Class {plan.classLevel} ({plan.subject})
                  </p>
                )}
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                {activeRecord && (
                  <>
                    <button
                      type="button"
                      onClick={onCopyNotes}
                      className="inline-flex h-8 items-center gap-1 rounded-full border border-paper-line bg-white px-2.5 text-[11px] font-bold text-ink hover:border-ink"
                    >
                      {copied ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      <span>{copied ? ui.copied : ui.copy}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        openPrintableNotesWindow(activeRecord, ui.webDisclaimer)
                      }
                      className="inline-flex h-8 items-center gap-1 rounded-full bg-ink px-3 text-[11px] font-bold text-paper hover:bg-ink/90"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">{ui.savePdf}</span>
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-paper-line bg-white text-ink hover:border-ink"
                  aria-label="Close notes"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {!activeRecord || !plan ? (
              <div className="flex flex-1 items-center justify-center">
                <div className="max-w-xs rounded-2xl border border-dashed border-paper-line bg-white p-6 text-center text-xs leading-relaxed text-ink-muted">
                  {ui.notebookEmpty}
                </div>
              </div>
            ) : (
              <>
                {/* Smart Revision Active Recall Toggle Bar */}
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-paper-line bg-white px-3.5 py-2.5">
                  <button
                    type="button"
                    onClick={() => setRecallMode((p) => !p)}
                    className={cn(
                      "inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-extrabold transition",
                      recallMode
                        ? "bg-amber-400 text-ink shadow-2xs"
                        : "border border-paper-line bg-paper text-ink hover:border-ink"
                    )}
                  >
                    <Brain className="h-3.5 w-3.5" />
                    <span>
                      {recallMode
                        ? "Active Recall ON (Blur)"
                        : "Test Memory (Blur Keywords)"}
                    </span>
                  </button>

                  {recallMode ? (
                    <div className="flex items-center gap-1.5 text-[11px]">
                      {revealedCount > 0 && !revealAllFlag && (
                        <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-bold text-emerald-800">
                          {revealedCount} revealed
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => setRevealAllFlag((p) => !p)}
                        className="inline-flex items-center gap-1 rounded-full border border-paper-line bg-paper px-2.5 py-1 font-bold text-ink hover:border-ink"
                      >
                        {revealAllFlag ? (
                          <>
                            <EyeOff className="h-3 w-3" />
                            Hide Again
                          </>
                        ) : (
                          <>
                            <Eye className="h-3 w-3" />
                            Reveal All
                          </>
                        )}
                      </button>
                      {revealedCount > 0 && !revealAllFlag && (
                        <button
                          type="button"
                          onClick={() => setRevealedMap({})}
                          className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-paper-line text-ink-muted hover:border-ink hover:text-ink"
                          title="Reset all blurred items"
                          aria-label="Reset blurred items"
                        >
                          <RotateCcw className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  ) : (
                    <span className="text-[11px] font-medium text-ink-muted">
                      Hide key terms to self-test
                    </span>
                  )}
                </div>

                {/* Quick Topic Switcher */}
                {history.length > 1 && (
                  <div className="mb-3 flex items-center gap-1.5 overflow-x-auto pb-1">
                    {history.slice(0, 6).map((rec) => (
                      <button
                        key={rec.id}
                        type="button"
                        onClick={() => onSelectRecord(rec)}
                        className={cn(
                          "max-w-44 shrink-0 truncate rounded-full px-2.5 py-1 text-[11px] font-bold transition",
                          rec.id === activeRecord.id
                            ? "bg-ink text-paper"
                            : "border border-paper-line bg-white text-ink-muted hover:text-ink"
                        )}
                      >
                        {rec.plan.title}
                      </button>
                    ))}
                  </div>
                )}

                {/* Tabs */}
                <div className="mb-4 grid grid-cols-3 gap-1 rounded-xl border border-paper-line bg-white p-1">
                  {(
                    [
                      { id: "notes", label: ui.tabNotes },
                      { id: "exam", label: ui.tabExam },
                      {
                        id: "terms",
                        label: `${ui.tabTerms} (${plan.keyTerms.length})`,
                      },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setNotesTab(tab.id)}
                      className={cn(
                        "rounded-lg py-1.5 text-xs font-extrabold transition",
                        notesTab === tab.id
                          ? "bg-ink text-paper"
                          : "text-ink-muted hover:text-ink"
                      )}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {/* Scrollable Body */}
                <div className="flex-1 space-y-4 overflow-y-auto pr-1 text-[13.5px] leading-relaxed">
                  {notesTab === "notes" && (
                    <>
                      {/* Core Definition */}
                      <div className="rounded-2xl border border-paper-line bg-white p-4">
                        <p className="text-[10.5px] font-extrabold uppercase tracking-wider text-accent">
                          {ui.coreDefLabel}
                        </p>
                        <p className="mt-1.5 text-ink/90">
                          <RecallText
                            text={plan.examNotes.coreDefinition}
                            recallMode={effectiveRecall}
                            idPrefix="core-def"
                            revealedMap={revealedMap}
                            onReveal={handleRevealOne}
                          />
                        </p>
                      </div>

                      {/* Quick Revision Pathway */}
                      {plan.examNotes.flowSummary.length > 0 && (
                        <div className="rounded-2xl border border-paper-line bg-white p-4">
                          <p className="mb-2 text-[10.5px] font-extrabold uppercase tracking-wider text-accent">
                            Quick Flow Chain
                          </p>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {plan.examNotes.flowSummary.map((stage, idx) => (
                              <div
                                key={idx}
                                className="flex items-center gap-1.5"
                              >
                                <span className="rounded-lg border border-paper-line bg-[#FAF9F6] px-2.5 py-1 text-xs font-bold text-ink">
                                  <RecallText
                                    text={stage}
                                    recallMode={effectiveRecall && idx > 0}
                                    idPrefix={`flow-${idx}`}
                                    revealedMap={revealedMap}
                                    onReveal={handleRevealOne}
                                    blurWhole={idx > 0}
                                  />
                                </span>
                                {idx < plan.examNotes.flowSummary.length - 1 && (
                                  <span className="font-bold text-ink-muted">
                                    →
                                  </span>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Detailed Step-by-Step Notes with Exam Priority Badges */}
                      <div className="space-y-3">
                        <p className="px-1 text-[10.5px] font-extrabold uppercase tracking-wider text-ink-muted">
                          {ui.conceptNotesLabel}
                        </p>
                        {plan.steps.map((step) => {
                          const tag = inferStepPriorityTag(step, plan);
                          const bullets =
                            step.noteBullets.length > 0
                              ? step.noteBullets
                              : step.boardLines;
                          const cleanLatex = step.mathLatex
                            ? stripOuterMathDelimiters(step.mathLatex)
                            : null;

                          return (
                            <div
                              key={step.stepNumber}
                              className="rounded-2xl border border-paper-line bg-white p-4"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <h3 className="text-sm font-extrabold text-ink">
                                  {step.stepNumber}.{" "}
                                  <MathText
                                    text={step.noteHeading || step.boardHeading}
                                  />
                                </h3>
                                <ExamPriorityBadge
                                  tag={tag}
                                  classLevel={plan.classLevel}
                                  subject={plan.subject}
                                />
                              </div>

                              {cleanLatex && (
                                <div className="mt-2.5 overflow-x-auto rounded-xl border border-paper-line/80 bg-[#FAF9F6] px-3 py-2.5">
                                  <MathBlock latex={cleanLatex} />
                                </div>
                              )}

                              {step.highlightFormula && (
                                <div className="mt-2.5 rounded-xl bg-highlight/45 px-3 py-2 text-xs font-bold text-ink">
                                  <RecallText
                                    text={normalizeFormulaText(
                                      step.highlightFormula
                                    )}
                                    recallMode={effectiveRecall}
                                    idPrefix={`step-f-${step.stepNumber}`}
                                    revealedMap={revealedMap}
                                    onReveal={handleRevealOne}
                                    blurWhole
                                  />
                                </div>
                              )}

                              {bullets.length > 0 && (
                                <ul className="mt-2.5 space-y-1.5 text-[13px] text-ink/90">
                                  {bullets.map((b, bi) => (
                                    <li
                                      key={bi}
                                      className="flex items-start gap-2"
                                    >
                                      <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                                      <span className="min-w-0 flex-1">
                                        <RecallText
                                          text={b}
                                          recallMode={effectiveRecall}
                                          idPrefix={`step-${step.stepNumber}-b-${bi}`}
                                          revealedMap={revealedMap}
                                          onReveal={handleRevealOne}
                                        />
                                      </span>
                                    </li>
                                  ))}
                                </ul>
                              )}

                              {step.takeaway && (
                                <p className="mt-2.5 border-t border-paper-line/70 pt-2 text-xs text-ink-muted">
                                  <strong className="text-ink">
                                    Takeaway:{" "}
                                  </strong>
                                  <RecallText
                                    text={step.takeaway}
                                    recallMode={effectiveRecall}
                                    idPrefix={`step-tk-${step.stepNumber}`}
                                    revealedMap={revealedMap}
                                    onReveal={handleRevealOne}
                                  />
                                </p>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {plan.finalAnswer && (
                        <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-4">
                          <p className="text-[10.5px] font-extrabold uppercase tracking-wider text-emerald-800">
                            {ui.finalAnsBadge}
                          </p>
                          <div className="mt-1 font-extrabold text-emerald-950">
                            <RecallText
                              text={plan.finalAnswer}
                              recallMode={effectiveRecall}
                              idPrefix="final-ans"
                              revealedMap={revealedMap}
                              onReveal={handleRevealOne}
                              blurWhole
                            />
                          </div>
                          {plan.verificationNote && (
                            <p className="mt-2 border-t border-emerald-200 pt-2 text-xs text-emerald-900">
                              <strong>Check: </strong>
                              <MathText text={plan.verificationNote} />
                            </p>
                          )}
                        </div>
                      )}
                    </>
                  )}

                  {notesTab === "exam" && (
                    <>
                      {plan.examNotes.examAnswer && (
                        <div className="rounded-2xl border border-paper-line bg-white p-4">
                          <div className="mb-2 flex items-center justify-between gap-2">
                            <p className="text-[10.5px] font-extrabold uppercase tracking-wider text-accent">
                              Ready-to-Write Board Answer
                            </p>
                            <ExamPriorityBadge
                              tag="board_imp"
                              classLevel={plan.classLevel}
                              subject={plan.subject}
                            />
                          </div>
                          <div className="whitespace-pre-line text-[13px] leading-relaxed text-ink/90">
                            <RecallText
                              text={plan.examNotes.examAnswer}
                              recallMode={effectiveRecall}
                              idPrefix="exam-ans"
                              revealedMap={revealedMap}
                              onReveal={handleRevealOne}
                            />
                          </div>
                        </div>
                      )}

                      {plan.examNotes.keyFormulas.length > 0 && (
                        <div className="rounded-2xl border border-paper-line bg-white p-4">
                          <div className="mb-2.5 flex items-center justify-between gap-2">
                            <p className="text-[10.5px] font-extrabold uppercase tracking-wider text-accent">
                              {ui.keyFormulasLabel}
                            </p>
                            <ExamPriorityBadge
                              tag="formula_key"
                              classLevel={plan.classLevel}
                              subject={plan.subject}
                            />
                          </div>
                          <div className="space-y-2">
                            {plan.examNotes.keyFormulas.map((f, fi) => (
                              <div
                                key={fi}
                                className="overflow-x-auto rounded-xl bg-[#FAF9F6] px-3 py-2 text-xs font-bold text-ink"
                              >
                                <RecallText
                                  text={normalizeFormulaText(f)}
                                  recallMode={effectiveRecall}
                                  idPrefix={`formula-${fi}`}
                                  revealedMap={revealedMap}
                                  onReveal={handleRevealOne}
                                  blurWhole
                                />
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {plan.examNotes.comparisonHeaders.length > 0 &&
                        plan.examNotes.comparisonRows.length > 0 && (
                          <div className="overflow-x-auto rounded-2xl border border-paper-line bg-white p-4">
                            <p className="mb-2.5 text-[10.5px] font-extrabold uppercase tracking-wider text-accent">
                              {plan.examNotes.comparisonTitle ||
                                "Quick Comparison Table"}
                            </p>
                            <table className="w-full border-collapse text-left text-xs">
                              <thead>
                                <tr className="border-b border-paper-line bg-[#FAF9F6]">
                                  {plan.examNotes.comparisonHeaders.map(
                                    (h, hi) => (
                                      <th
                                        key={hi}
                                        className="px-2.5 py-2 font-extrabold text-ink"
                                      >
                                        <MathText text={h} />
                                      </th>
                                    )
                                  )}
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-paper-line/70">
                                {plan.examNotes.comparisonRows.map(
                                  (row, ri) => (
                                    <tr key={ri}>
                                      {row.map((cell, ci) => (
                                        <td
                                          key={ci}
                                          className="px-2.5 py-2 align-top text-ink/90"
                                        >
                                          <RecallText
                                            text={cell}
                                            recallMode={
                                              effectiveRecall && ci > 0
                                            }
                                            idPrefix={`cmp-${ri}-${ci}`}
                                            revealedMap={revealedMap}
                                            onReveal={handleRevealOne}
                                            blurWhole={ci > 0}
                                          />
                                        </td>
                                      ))}
                                    </tr>
                                  )
                                )}
                              </tbody>
                            </table>
                          </div>
                        )}

                      {plan.examNotes.commonMistakes.length > 0 && (
                        <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-4">
                          <div className="mb-2 flex items-center justify-between gap-2">
                            <p className="text-[10.5px] font-extrabold uppercase tracking-wider text-rose-900">
                              {ui.mistakesLabel}
                            </p>
                            <ExamPriorityBadge
                              tag="exam_trap"
                              classLevel={plan.classLevel}
                              subject={plan.subject}
                            />
                          </div>
                          <ul className="space-y-1.5 text-xs text-rose-950">
                            {plan.examNotes.commonMistakes.map((m, mi) => (
                              <li key={mi} className="flex items-start gap-2">
                                <span className="mt-1 font-bold text-rose-600">
                                  ✕
                                </span>
                                <span>
                                  <MathText text={m} />
                                </span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {plan.examNotes.memoryTrick && (
                        <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 text-xs text-ink">
                          <p className="flex items-center gap-1.5 text-[10.5px] font-extrabold uppercase tracking-wider text-amber-900">
                            <Lightbulb className="h-3.5 w-3.5" />
                            {ui.memoryTrickLabel}
                          </p>
                          <p className="mt-1.5 leading-relaxed">
                            <MathText text={plan.examNotes.memoryTrick} />
                          </p>
                        </div>
                      )}

                      {plan.examNotes.boardExamTip && (
                        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 text-xs text-emerald-950">
                          <p className="text-[10.5px] font-extrabold uppercase tracking-wider text-emerald-800">
                            {ui.boardTipLabel}
                          </p>
                          <p className="mt-1.5 leading-relaxed">
                            <MathText text={plan.examNotes.boardExamTip} />
                          </p>
                        </div>
                      )}
                    </>
                  )}

                  {notesTab === "terms" && (
                    <div className="space-y-2.5">
                      {plan.keyTerms.length === 0 ? (
                        <div className="rounded-2xl border border-dashed border-paper-line bg-white p-6 text-center text-xs text-ink-muted">
                          No key terms listed for this lesson.
                        </div>
                      ) : (
                        plan.keyTerms.map((kt, idx) => (
                          <div
                            key={idx}
                            className="rounded-2xl border border-paper-line bg-white p-3.5"
                          >
                            <p className="text-xs font-extrabold text-ink">
                              <MathText text={kt.term} />
                            </p>
                            <div className="mt-1.5 text-xs leading-relaxed text-ink-muted">
                              <RecallText
                                text={kt.definition}
                                recallMode={effectiveRecall}
                                idPrefix={`term-${idx}`}
                                revealedMap={revealedMap}
                                onReveal={handleRevealOne}
                                blurWhole
                              />
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>

                {/* Subtle AI Disclaimer Footer */}
                <p className="mt-3 shrink-0 border-t border-paper-line/70 pt-2.5 text-center text-[10.5px] leading-relaxed text-ink-muted">
                  {ui.webDisclaimer ||
                    getDetailedDisclaimer(activeRecord.language)}
                </p>
              </>
            )}
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}