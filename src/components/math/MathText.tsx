"use client";

import "katex/dist/katex.min.css";
import katex from "katex";
import { Fragment, type ReactNode } from "react";
import { cn } from "@/lib/utils";

const UNICODE_SUB_MAP: Record<string, string> = {
  "₀": "0",
  "₁": "1",
  "₂": "2",
  "₃": "3",
  "₄": "4",
  "₅": "5",
  "₆": "6",
  "₇": "7",
  "₈": "8",
  "₉": "9",
  "₋": "-",
  "₊": "+",
  "ₓ": "x",
  "ₜ": "t",
  "ₐ": "a",
  "ₙ": "n",
  "∞": "\\infty",
};

const UNICODE_SUP_MAP: Record<string, string> = {
  "⁰": "0",
  "¹": "1",
  "²": "2",
  "³": "3",
  "⁴": "4",
  "⁵": "5",
  "⁶": "6",
  "⁷": "7",
  "⁸": "8",
  "⁹": "9",
  "⁻": "-",
  "⁺": "+",
  "ˣ": "x",
  "ᵗ": "t",
  "ⁿ": "n",
};

const BARE_LATEX_CMD_REGEX =
  /\\(?:frac|dfrac|tfrac|int|oint|sum|prod|lim|sqrt|sin|cos|tan|sec|csc|cot|arcsin|arccos|arctan|ln|log|exp|pi|theta|alpha|beta|gamma|delta|Delta|sigma|omega|phi|lambda|mu|circ|infty|cdot|times|div|pm|mp|le|leq|ge|geq|neq|approx|equiv|to|rightarrow|Rightarrow|Leftarrow|quad|qquad|left|right|vec|hat|bar|overline|underline|text|mathrm|mathbf|mathbb|begin|end)\b/;

const AUTO_INLINE_MATH_RE =
  /(\d+(?:\.\d+)?)\s*[x×]\s*10\^\{?([+-]?\d+)\}?|\b(s|sec|min|hr|m|cm|mm|km|mol|L|dm|kg|g)\^\{?([+-]?\d+)\}?|\b10\^([+-]?\d+)\b|([A-Za-z0-9]+(?:\^\\circ|\^\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\}|_\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\})+)/g;

const PROTECTED_ENV_REGEX =
  /\\begin\{(?:cases|dcases|rcases|pmatrix|bmatrix|vmatrix|Bmatrix|Vmatrix|matrix|smallmatrix|array|tabular)\}/;

function decodeUnicodeMap(run: string, table: Record<string, string>): string {
  return Array.from(run)
    .map((ch) => table[ch] ?? ch)
    .join("");
}

function stripMathDelimiters(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith("$$") && trimmed.endsWith("$$") && trimmed.length > 4) {
    return trimmed.slice(2, -2).trim();
  }
  if (
    trimmed.startsWith("\\[") &&
    trimmed.endsWith("\\]") &&
    trimmed.length > 4
  ) {
    return trimmed.slice(2, -2).trim();
  }
  if (
    trimmed.startsWith("\\(") &&
    trimmed.endsWith("\\)") &&
    trimmed.length > 4
  ) {
    return trimmed.slice(2, -2).trim();
  }
  if (trimmed.startsWith("$") && trimmed.endsWith("$") && trimmed.length > 2) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function convertUnicodeMathToLatex(input: string): string {
  let s = input;

  // Integral with Unicode bounds like ∫₀ˣ or ∫₋₁¹
  s = s.replace(
    /∫\s*([₀-₉₋₊ₓₜₐₙ∞]+)\s*([⁰-⁹⁻⁺ˣᵗⁿ∞]+)/g,
    (_m, lo: string, hi: string) =>
      `\\int_{${decodeUnicodeMap(lo, UNICODE_SUB_MAP)}}^{${decodeUnicodeMap(
        hi,
        UNICODE_SUP_MAP
      )}} `
  );
  s = s.replace(/∫/g, "\\int ");

  // Inverse trig with Unicode ⁻¹ (e.g., tan⁻¹, sin⁻¹)
  s = s.replace(
    /\\?(sin|cos|tan|sec|csc|cosec|cot)⁻¹/gi,
    (_m, fn: string) =>
      `\\${fn.toLowerCase() === "cosec" ? "csc" : fn.toLowerCase()}^{-1}`
  );

  // Remaining Unicode superscript & subscript runs (e.g., t², t⁴, x₀)
  s = s.replace(
    /([⁰-⁹⁻⁺ˣᵗⁿ]+)/g,
    (_m, run: string) => `^{${decodeUnicodeMap(run, UNICODE_SUP_MAP)}}`
  );
  s = s.replace(
    /([₀-₉₋₊ₓₜₐₙ]+)/g,
    (_m, run: string) => `_{${decodeUnicodeMap(run, UNICODE_SUB_MAP)}}`
  );

  // Square roots like √(a²+4) or √2
  s = s.replace(/√\s*\(([^()]+)\)/g, "\\sqrt{$1}");
  s = s.replace(/√\s*([a-zA-Z0-9.]+)/g, "\\sqrt{$1}");

  return s
    .replace(/−|–|—/g, "-")
    .replace(/×/g, "\\times ")
    .replace(/·|⋅/g, "\\cdot ")
    .replace(/÷/g, "\\div ")
    .replace(/≤/g, "\\le ")
    .replace(/≥/g, "\\ge ")
    .replace(/≠/g, "\\neq ")
    .replace(/≈/g, "\\approx ")
    .replace(/∞/g, "\\infty ")
    .replace(/π/g, "\\pi ")
    .replace(/θ/g, "\\theta ")
    .replace(/ε/g, "\\varepsilon ")
    .replace(/α/g, "\\alpha ")
    .replace(/β/g, "\\beta ")
    .replace(/Δ/g, "\\Delta ");
}

function stripAlignmentAmpersands(line: string): string {
  return line
    .replace(/\\&/g, "__CRACKLY_ESC_AMP__")
    .replace(/&/g, " ")
    .replace(/__CRACKLY_ESC_AMP__/g, "\\&")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function normalizeDisplayMultilineLatex(cleaned: string): string {
  if (!cleaned || PROTECTED_ENV_REGEX.test(cleaned)) return cleaned;

  const envMatch =
    /^\\begin\{(aligned|align\*?|gather\*?)\}([\s\S]*)\\end\{\1\}$/.exec(
      cleaned
    );

  let rawLines: string[] | null = null;

  if (envMatch) {
    const inner = envMatch[2];
    if (PROTECTED_ENV_REGEX.test(inner)) return cleaned;
    rawLines = inner
      .split(/\\\\(?:\[[^\]]*\])?|\r?\n+/)
      .map((l) => stripAlignmentAmpersands(l))
      .filter(Boolean);
  } else if (!/\\begin\{/.test(cleaned) && (/\\\\/.test(cleaned) || /\r?\n/.test(cleaned))) {
    rawLines = cleaned
      .split(/\\\\(?:\[[^\]]*\])?|\r?\n+/)
      .map((l) => stripAlignmentAmpersands(l))
      .filter(Boolean);
  }

  if (!rawLines || rawLines.length <= 1) return cleaned;

  const formattedRows = rawLines.map((line) => `\\displaystyle ${line}`);
  return `\\begin{array}{l} ${formattedRows.join(" \\\\[0.55em] ")} \\end{array}`;
}

function normalizeLatexInput(rawLatex: string): string {
  return convertUnicodeMathToLatex(stripMathDelimiters(rawLatex));
}

function looksLikePureLatex(raw: string): boolean {
  const s = raw.trim();
  if (!s) return false;
  if (!BARE_LATEX_CMD_REGEX.test(s) && !/[∫]/.test(s)) return false;

  const withoutCmds = s
    .replace(/\\(?:text|mathrm|mathbf|operatorname)\s*\{[^{}]*\}/g, " ")
    .replace(/\\[a-zA-Z]+/g, " ")
    .replace(/[{}\[\]()^_0-9+\-*/=.,:;<>|!?∫₀-₉⁰-⁹ˣᵗ⁻⁺π√]/g, " ")
    .trim();
  const longWords = withoutCmds
    .split(/\s+/)
    .filter((w) => w.length >= 4 && /^[a-zA-Z]+$/.test(w));
  return longWords.length === 0;
}

function autoWrapInlineMath(segment: string): string {
  if (!segment) return segment;

  let out = segment;

  // Auto-wrap bare Unicode integral expressions (e.g., ∫₀ˣ (t² + 1)/(t⁴ + 1) dt = π/4)
  if (out.includes("∫")) {
    out = out.replace(
      /(∫[^\n,;.?!]*?\bd[a-zA-Z]\b(?:\s*=\s*[^\n,;.?!]+)?)/g,
      (full) => `$${convertUnicodeMathToLatex(full.trim())}$`
    );
  }

  if (!/(\\|[\^_])/.test(out)) return out;

  return out.replace(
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
  const baseCleaned = normalizeLatexInput(rawLatex);
  if (!baseCleaned) return "";
  const cleaned = displayMode
    ? normalizeDisplayMultilineLatex(baseCleaned)
    : baseCleaned;
  const expr =
    !displayMode &&
    preferDisplayStyle &&
    /\\(?:frac|dfrac|int|sum|lim)\b/.test(cleaned)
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
        <strong key={`${keyPrefix}-b-${idx}`} className="font-bold">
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
          className="crackly-math-inline inline align-baseline"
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
  const isWideSingleLine = latex.length > 85 && !latex.includes("\\\\");
  return (
    <div
      className={cn(
        "crackly-math-block w-full max-w-full overflow-x-auto overflow-y-hidden py-2 text-center",
        isWideSingleLine
          ? "text-[15.5px] sm:text-[17.5px]"
          : "text-[17px] sm:text-[19px]",
        className
      )}
    >
      <div
        className="inline-block min-w-fit px-2 text-left"
        dangerouslySetInnerHTML={{ __html: html }}
      />
    </div>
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
    const isComplex = /\\(?:begin|frac|dfrac|int|sum|lim)\b|∫/.test(text);
    return (
      <span
        className={cn(
          "crackly-math-inline inline-block max-w-full align-middle py-0.5",
          className
        )}
        dangerouslySetInnerHTML={{
          __html: renderLatexToHtml(
            text,
            false,
            preferDisplayStyle || isComplex
          ),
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
          {renderPlainWithAutoMath(
            text.slice(lastIndex, start),
            `p-${tokenIndex}`
          )}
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
          className="crackly-math-block my-2.5 block w-full max-w-full overflow-x-auto overflow-y-hidden py-2 text-center text-[17px] sm:text-[19px]"
        >
          <span
            className="inline-block min-w-fit px-2 text-left"
            dangerouslySetInnerHTML={{ __html: html }}
          />
        </span>
      ) : (
        <span
          key={`math-${tokenIndex}`}
          className="crackly-math-inline inline align-baseline"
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