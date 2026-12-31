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
  /\\(?:frac|dfrac|tfrac|int|oint|sum|prod|lim|sqrt|sin|cos|tan|sec|csc|cot|arcsin|arccos|arctan|ln|log|exp|pi|theta|alpha|beta|gamma|delta|Delta|sigma|omega|Omega|phi|lambda|mu|circ|infty|cdot|times|div|pm|mp|le|leq|ge|geq|neq|approx|equiv|to|rightarrow|Rightarrow|Leftarrow|quad|qquad|left|right|vec|hat|bar|overline|underline|text|mathrm|mathbf|mathbb|begin|end|ohm|degree)\b/;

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

function sanitizeInvalidKatexCommands(input: string): string {
  let s = input;

  // Replace non-KaTeX macros commonly emitted by LLMs (prevents red KaTeX errors)
  s = s
    .replace(/\\ohms?\b/gi, "\\Omega")
    .replace(/\\degrees?\b/gi, "^{\\circ}")
    .replace(/\\celsius\b/gi, "^{\\circ}\\text{C}")
    .replace(/\\micro\b/gi, "\\mu");

  // Move math-mode \Omega / Ω / \mu / µ out of \text{...} or \mathrm{...} so KaTeX never throws
  s = s.replace(
    /\\(?:text|mathrm)\{([^{}]*?)(\s*(?:\\Omega|Ω|\\mu|µ|μ)\s*)([^{}]*?)\}/g,
    (_m, before: string, sym: string, after: string) => {
      const cleanSym = sym.includes("m") || /[µμ]/.test(sym) ? "\\mu" : "\\Omega";
      const left = before.trim() ? `\\text{${before}}` : "";
      const right = after.trim() ? `\\text{${after}}` : "";
      return `${left}\\,${cleanSym}${right}`;
    }
  );

  // Clean stray markdown bold asterisks accidentally placed inside $...$
  s = s.replace(/\*\*/g, "");

  return s;
}

function convertUnicodeMathToLatex(input: string): string {
  let s = sanitizeInvalidKatexCommands(input);

  // Integral with Unicode bounds like ∫₀ˣ or ∫₋₁¹ (includes Latin-1 ¹²³)
  s = s.replace(
    /∫\s*([₀-₉₋₊ₓₜₐₙ∞]+)\s*([⁰¹²³⁴-⁹⁻⁺ˣᵗⁿ∞]+)/g,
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

  // Remaining Unicode superscript & subscript runs (including ¹²³)
  s = s.replace(
    /([⁰¹²³⁴-⁹⁻⁺ˣᵗⁿ]+)/g,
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
    .replace(/±/g, "\\pm ")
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
    .replace(/Δ/g, "\\Delta ")
    .replace(/Ω/g, "\\Omega ")
    .replace(/[µμ]/g, "\\mu ")
    .replace(/°/g, "^{\\circ}");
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
  } else if (
    !/\\begin\{/.test(cleaned) &&
    (/\\\\/.test(cleaned) || /\r?\n/.test(cleaned))
  ) {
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

function formatReadableMathFallback(expr: string): string {
  const readable = expr
    .replace(/\\Omega\b/g, "Ω")
    .replace(/\\mu\b/g, "µ")
    .replace(/\\pi\b/g, "π")
    .replace(/\\theta\b/g, "θ")
    .replace(/\\times\b/g, "×")
    .replace(/\\cdot\b/g, "·")
    .replace(/\\pm\b/g, "±")
    .replace(/\\le(?:q)?\b/g, "≤")
    .replace(/\\ge(?:q)?\b/g, "≥")
    .replace(/\\neq\b/g, "≠")
    .replace(/\\approx\b/g, "≈")
    .replace(/\\(?:text|mathrm|mathbf)\{([^{}]*)\}/g, "$1")
    .replace(/\\d?t?frac\{([^{}]*)\}\{([^{}]*)\}/g, "($1)/($2)")
    .replace(/\\[,;!]/g, " ")
    .replace(/[{}]/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();

  return readable
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function looksLikePureLatex(raw: string): boolean {
  const s = raw.trim();
  if (!s) return false;
  if (!BARE_LATEX_CMD_REGEX.test(s) && !/[∫]/.test(s)) return false;

  const withoutCmds = s
    .replace(/\\(?:text|mathrm|mathbf|operatorname)\s*\{[^{}]*\}/g, " ")
    .replace(/\\[a-zA-Z]+/g, " ")
    .replace(/[{}\[\]()^_0-9+\-*/=.,:;<>|!?∫₀-₉⁰¹²³⁴-⁹ˣᵗ⁻⁺π√Ω]/g, " ")
    .trim();
  const longWords = withoutCmds
    .split(/\s+/)
    .filter((w) => w.length >= 4 && /^[a-zA-Z]+$/.test(w));
  return longWords.length === 0;
}

function autoWrapInlineMath(segment: string): string {
  if (!segment) return segment;

  let out = segment;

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
      throwOnError: true,
      strict: false,
      trust: false,
    });
  } catch {
    // Never emit red KaTeX parse-error spans in Notes or Classroom Board
    return formatReadableMathFallback(cleaned);
  }
}

/**
 * R04: Splits top-level **...** bold spans BEFORE inline $...$ splitting so phrases
 * like "**$R_1 = 6\,\Omega$ and $R_2 = 3\,\Omega$ across $12\text{ V}$**" render cleanly
 * without leaking literal "**" asterisks.
 */
function splitTopLevelBold(
  text: string
): Array<{ bold: boolean; content: string }> {
  if (!text.includes("**")) {
    return [{ bold: false, content: text }];
  }

  const out: Array<{ bold: boolean; content: string }> = [];
  let inSingleDollar = false;
  let inDoubleDollar = false;
  let boldStart = -1;
  let cursor = 0;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === "\\" && i + 1 < text.length) {
      i += 1;
      continue;
    }

    if (ch === "$") {
      if (text[i + 1] === "$") {
        if (!inSingleDollar) {
          inDoubleDollar = !inDoubleDollar;
          i += 1;
        }
      } else if (!inDoubleDollar) {
        inSingleDollar = !inSingleDollar;
      }
      continue;
    }

    if (
      !inSingleDollar &&
      !inDoubleDollar &&
      ch === "*" &&
      text[i + 1] === "*"
    ) {
      if (boldStart === -1) {
        if (i > cursor) {
          out.push({ bold: false, content: text.slice(cursor, i) });
        }
        boldStart = i + 2;
        i += 1;
      } else {
        const inner = text.slice(boldStart, i);
        if (inner.length > 0) {
          out.push({ bold: true, content: inner });
        }
        boldStart = -1;
        cursor = i + 2;
        i += 1;
      }
    }
  }

  if (boldStart !== -1) {
    // Unclosed "**" — strip stray opening markers instead of rendering raw "**"
    out.push({ bold: false, content: text.slice(boldStart) });
  } else if (cursor < text.length) {
    out.push({ bold: false, content: text.slice(cursor) });
  }

  return out;
}

function renderPlainWithAutoMath(plain: string, keyPrefix: string): ReactNode {
  const wrapped = autoWrapInlineMath(plain);
  if (wrapped === plain) return plain;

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
    return <Fragment key={`${keyPrefix}-ap-${i}`}>{chunk}</Fragment>;
  });
}

function renderMathTokens(
  text: string,
  keyPrefix: string,
  preferDisplayStyle: boolean
): ReactNode {
  if (!text) return null;

  const regex =
    /(\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|\$(?!\s)([^$\n]+?)(?<!\s)\$)/g;
  const matches = Array.from(text.matchAll(regex));

  if (matches.length === 0 && looksLikePureLatex(text)) {
    const isComplex = /\\(?:begin|frac|dfrac|int|sum|lim)\b|∫/.test(text);
    return (
      <span
        className="crackly-math-inline inline-block max-w-full align-middle py-0.5"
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
        <Fragment key={`${keyPrefix}-plain-${tokenIndex}`}>
          {renderPlainWithAutoMath(
            text.slice(lastIndex, start),
            `${keyPrefix}-p-${tokenIndex}`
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
          key={`${keyPrefix}-math-${tokenIndex}`}
          className="crackly-math-block my-2.5 block w-full max-w-full overflow-x-auto overflow-y-hidden py-2 text-center text-[17px] sm:text-[19px]"
        >
          <span
            className="inline-block min-w-fit px-2 text-left"
            dangerouslySetInnerHTML={{ __html: html }}
          />
        </span>
      ) : (
        <span
          key={`${keyPrefix}-math-${tokenIndex}`}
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
      <Fragment key={`${keyPrefix}-tail-${tokenIndex}`}>
        {renderPlainWithAutoMath(
          text.slice(lastIndex),
          `${keyPrefix}-tail-${tokenIndex}`
        )}
      </Fragment>
    );
  }

  return nodes;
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

  const segments = splitTopLevelBold(text);

  return (
    <span className={className}>
      {segments.map((seg, idx) =>
        seg.bold ? (
          <strong key={`seg-${idx}`} className="font-bold">
            {renderMathTokens(seg.content, `b-${idx}`, preferDisplayStyle)}
          </strong>
        ) : (
          <Fragment key={`seg-${idx}`}>
            {renderMathTokens(seg.content, `t-${idx}`, preferDisplayStyle)}
          </Fragment>
        )
      )}
    </span>
  );
}