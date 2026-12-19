"use client";

import "katex/dist/katex.min.css";
import katex from "katex";
import { Fragment, type ReactNode } from "react";
import { cn } from "@/lib/utils";

const BARE_LATEX_CMD_REGEX =
  /\\(?:frac|dfrac|tfrac|int|oint|sum|prod|lim|sqrt|sin|cos|tan|sec|csc|cot|arcsin|arccos|arctan|ln|log|exp|pi|theta|alpha|beta|gamma|delta|Delta|sigma|omega|phi|lambda|mu|circ|infty|cdot|times|div|pm|mp|le|leq|ge|geq|neq|approx|equiv|to|rightarrow|Rightarrow|Leftarrow|quad|qquad|left|right|vec|hat|bar|overline|underline|text|mathrm|mathbf|mathbb|begin|end)\b/;

const AUTO_INLINE_MATH_RE =
  /(\d+(?:\.\d+)?)\s*[x×]\s*10\^\{?([+-]?\d+)\}?|\b(s|sec|min|hr|m|cm|mm|km|mol|L|dm|kg|g)\^\{?([+-]?\d+)\}?|\b10\^([+-]?\d+)\b|([A-Za-z0-9]+(?:\^\\circ|\^\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\}|_\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\})+)/g;

function stripMathDelimiters(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith("$$") && trimmed.endsWith("$$") && trimmed.length > 4) {
    return trimmed.slice(2, -2).trim();
  }
  if (trimmed.startsWith("\\[") && trimmed.endsWith("\\]") && trimmed.length > 4) {
    return trimmed.slice(2, -2).trim();
  }
  if (trimmed.startsWith("\\(") && trimmed.endsWith("\\)") && trimmed.length > 4) {
    return trimmed.slice(2, -2).trim();
  }
  if (trimmed.startsWith("$") && trimmed.endsWith("$") && trimmed.length > 2) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function looksLikePureLatex(raw: string): boolean {
  const s = raw.trim();
  if (!s || !BARE_LATEX_CMD_REGEX.test(s)) return false;
  const withoutCmds = s
    .replace(/\\(?:text|mathrm|mathbf|operatorname)\s*\{[^{}]*\}/g, " ")
    .replace(/\\[a-zA-Z]+/g, " ")
    .replace(/[{}\[\]()^_0-9+\-*/=.,:;<>|!?]/g, " ")
    .trim();
  const longWords = withoutCmds
    .split(/\s+/)
    .filter((w) => w.length >= 4 && /^[a-zA-Z]+$/.test(w));
  return longWords.length === 0;
}

function autoWrapInlineMath(segment: string): string {
  if (!segment || !/(\\|[\^_])/.test(segment)) return segment;
  return segment.replace(
    AUTO_INLINE_MATH_RE,
    (
      full,
      sciBase?: string,
      sciExp?: string,
      unit?: string,
      unitExp?: string,
      pow10?: string,
      bareChem?: string
    ) => {
      if (sciBase && sciExp) return `$${sciBase} \\times 10^{${sciExp}}$`;
      if (unit && unitExp) return `$\\text{${unit}}^{${unitExp}}$`;
      if (pow10) return `$10^{${pow10}}$`;
      if (bareChem) return `$${bareChem}$`;
      return full;
    }
  );
}

export function renderLatexToHtml(
  rawLatex: string,
  displayMode = false,
  preferDisplayStyle = false
): string {
  const cleaned = stripMathDelimiters(rawLatex);
  if (!cleaned) return "";
  const expr =
    !displayMode && preferDisplayStyle && /\\(?:frac|int|sum|lim)\b/.test(cleaned)
      ? `\\displaystyle ${cleaned}`
      : cleaned;
  try {
    return katex.renderToString(expr, {
      displayMode,
      throwOnError: false,
      strict: false,
      trust: false,
    });
  } catch {
    return cleaned
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;");
  }
}

function renderBoldSegments(text: string, keyPrefix: string): ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={`${keyPrefix}-b-${idx}`} className="font-extrabold text-ink">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <Fragment key={`${keyPrefix}-t-${idx}`}>{part}</Fragment>;
  });
}

function renderPlainWithAutoMath(plain: string, keyPrefix: string): ReactNode {
  const wrapped = autoWrapInlineMath(plain);
  if (wrapped === plain) return renderBoldSegments(plain, keyPrefix);

  const subMatches = wrapped.split(/(\$(?!\s)[^$\n]+?(?<!\s)\$)/g);
  return subMatches.map((chunk, i) => {
    if (chunk.startsWith("$") && chunk.endsWith("$") && chunk.length > 2) {
      return (
        <span
          key={`${keyPrefix}-am-${i}`}
          className="inline-block align-middle"
          dangerouslySetInnerHTML={{ __html: renderLatexToHtml(chunk, false) }}
        />
      );
    }
    return (
      <Fragment key={`${keyPrefix}-ap-${i}`}>
        {renderBoldSegments(chunk, `${keyPrefix}-${i}`)}
      </Fragment>
    );
  });
}

export function MathBlock({
  latex,
  className,
}: {
  latex: string;
  className?: string;
}) {
  const html = renderLatexToHtml(latex, true);
  const isWide = latex.length > 70 && !latex.includes("\\\\");
  return (
    <div
      className={cn(
        "overflow-x-auto py-1 text-center text-ink",
        isWide ? "text-xs sm:text-sm" : "text-sm sm:text-base",
        className
      )}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

export function MathText({
  text,
  className,
  preferDisplayStyle = false,
}: {
  text: string;
  className?: string;
  preferDisplayStyle?: boolean;
}) {
  if (!text) return null;

  const regex =
    /(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|\$(?!\s)([^$\n]+?)(?<!\s)\$)/g;
  const matches = Array.from(text.matchAll(regex));

  if (matches.length === 0 && looksLikePureLatex(text)) {
    return (
      <span
        className={cn("inline-block max-w-full align-middle", className)}
        dangerouslySetInnerHTML={{
          __html: renderLatexToHtml(text, false, preferDisplayStyle),
        }}
      />
    );
  }

  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let tokenIndex = 0;

  for (const match of matches) {
    const start = match.index ?? 0;
    if (start > lastIndex) {
      nodes.push(
        <Fragment key={`plain-${tokenIndex}`}>
          {renderPlainWithAutoMath(text.slice(lastIndex, start), `p-${tokenIndex}`)}
        </Fragment>
      );
    }

    const token = match[0];
    const isDisplay = token.startsWith("$$") || token.startsWith("\\[");
    const html = renderLatexToHtml(token, isDisplay, preferDisplayStyle);

    nodes.push(
      isDisplay ? (
        <span
          key={`math-${tokenIndex}`}
          className="my-2 block overflow-x-auto text-center"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      ) : (
        <span
          key={`math-${tokenIndex}`}
          className="inline-block align-middle"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      )
    );

    lastIndex = start + token.length;
    tokenIndex += 1;
  }

  if (lastIndex < text.length) {
    nodes.push(
      <Fragment key={`tail-${tokenIndex}`}>
        {renderPlainWithAutoMath(text.slice(lastIndex), `tail-${tokenIndex}`)}
      </Fragment>
    );
  }

  return <span className={className}>{nodes}</span>;
}