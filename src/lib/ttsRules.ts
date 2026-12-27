import type { ContractLanguageMode } from "./lessonContract";

export interface VoiceLocalePolicy {
  language: ContractLanguageMode;
  primaryBcp47: string;
  fallbackBcp47: readonly string[];
  defaultRate: number;
}

export interface SpeechTaskSuccess<T> {
  ok: true;
  value: T;
  elapsedMs: number;
}

export interface SpeechTaskFallback {
  ok: false;
  fallbackMode: "board_only";
  reason: "timeout" | "error";
  errorMessage: string;
  elapsedMs: number;
}

export type DecoupledSpeechResult<T> =
  | SpeechTaskSuccess<T>
  | SpeechTaskFallback;

interface SpokenLexicon {
  minus: string;
  plus: string;
  equals: string;
  notEquals: string;
  lessEqual: string;
  greaterEqual: string;
  lessThan: string;
  greaterThan: string;
  times: string;
  over: string;
  squared: string;
  cubed: string;
  powerOf: string;
  prime: string;
  doublePrime: string;
  of: string;
  theta: string;
  pi: string;
  infinity: string;
  integralOf: string;
  sin: string;
  cos: string;
  tan: string;
  squareRootOf: string;
  toRange: string;
}

const VOICE_POLICIES: Record<ContractLanguageMode, VoiceLocalePolicy> = {
  english: Object.freeze({
    language: "english",
    primaryBcp47: "en-IN",
    fallbackBcp47: Object.freeze(["en-US", "en-GB"]),
    defaultRate: 1.0,
  }),
  hinglish: Object.freeze({
    language: "hinglish",
    primaryBcp47: "en-IN",
    fallbackBcp47: Object.freeze(["hi-IN", "en-GB"]),
    defaultRate: 1.0,
  }),
  hindi: Object.freeze({
    language: "hindi",
    primaryBcp47: "hi-IN",
    fallbackBcp47: Object.freeze(["en-IN"]),
    defaultRate: 0.98,
  }),
};

const LEXICON: Record<ContractLanguageMode, SpokenLexicon> = {
  english: {
    minus: "minus",
    plus: "plus",
    equals: "equals",
    notEquals: "not equal to",
    lessEqual: "less than or equal to",
    greaterEqual: "greater than or equal to",
    lessThan: "less than",
    greaterThan: "greater than",
    times: "times",
    over: "over",
    squared: "squared",
    cubed: "cubed",
    powerOf: "to the power of",
    prime: "prime",
    doublePrime: "double prime",
    of: "of",
    theta: "theta",
    pi: "pi",
    infinity: "infinity",
    integralOf: "integral of",
    sin: "sine",
    cos: "cos",
    tan: "tan",
    squareRootOf: "square root of",
    toRange: "to",
  },
  hinglish: {
    minus: "minus",
    plus: "plus",
    equals: "equals",
    notEquals: "not equal to",
    lessEqual: "less than or equal to",
    greaterEqual: "greater than or equal to",
    lessThan: "less than",
    greaterThan: "greater than",
    times: "into",
    over: "by",
    squared: "squared",
    cubed: "cubed",
    powerOf: "power",
    prime: "prime",
    doublePrime: "double prime",
    of: "of",
    theta: "theta",
    pi: "pi",
    infinity: "infinity",
    integralOf: "integral of",
    sin: "sine",
    cos: "cos",
    tan: "tan",
    squareRootOf: "root",
    toRange: "to",
  },
  hindi: {
    minus: "माइनस",
    plus: "प्लस",
    equals: "बराबर",
    notEquals: "बराबर नहीं",
    lessEqual: "से छोटा या बराबर",
    greaterEqual: "से बड़ा या बराबर",
    lessThan: "से छोटा",
    greaterThan: "से बड़ा",
    times: "गुणा",
    over: "बटा",
    squared: "वर्ग",
    cubed: "घन",
    powerOf: "की घात",
    prime: "प्राइम",
    doublePrime: "डबल प्राइम",
    of: "ऑफ",
    theta: "थीटा",
    pi: "पाई",
    infinity: "अनंत",
    integralOf: "समाकलन",
    sin: "साइन",
    cos: "कॉस",
    tan: "टैन",
    squareRootOf: "वर्गमूल",
    toRange: "से",
  },
};

export function getVoiceLocalePolicy(
  language: ContractLanguageMode
): VoiceLocalePolicy {
  return VOICE_POLICIES[language];
}

/**
 * Deterministically converts math/LaTeX notation into clean, TTS-safe spoken text
 * for the locked language mode without mangling hyphenated words or dropping signs.
 */
export function verbalizeMathForTts(
  input: string,
  language: ContractLanguageMode
): string {
  const lex = LEXICON[language];

  // 1. Strip LaTeX math delimiters and display formatting noise
  let text = input
    .replace(/\$\$/g, " ")
    .replace(/\$/g, " ")
    .replace(/\\left|\\right/g, "")
    .replace(/\\[,;:!]/g, " ")
    .replace(/[\u2212\u2013\u2014]/g, "-")
    .replace(/′′|″/g, "''")
    .replace(/′/g, "'");

  // 2. Protect axis & hyphenated English words before touching minus signs
  const protectedTokens: string[] = [];
  const stash = (value: string): string => {
    const idx = protectedTokens.length;
    protectedTokens.push(value);
    return `__TTS_KEEP_${idx}__`;
  };

  // Protect "x-axis", "y-axis", "z-axis"
  text = text.replace(/\b([xyz])-axis\b/gi, (_, axis: string) =>
    stash(`${axis} axis`)
  );

  // Protect "Class 1-12" style ranges
  text = text.replace(
    /\b(Class)\s+(\d+)\s*-\s*(\d+)\b/gi,
    (_, label: string, a: string, b: string) =>
      stash(`${label} ${a} ${lex.toRange} ${b}`)
  );

  // Protect multi-letter hyphenated words (e.g. step-by-step, Counter-Current, non-zero)
  text = text.replace(/\b([a-zA-Z]{2,}(?:-[a-zA-Z]{2,})+)\b/g, (word) =>
    stash(word.replace(/-/g, " "))
  );

  // 3. Leibniz derivatives before generic \frac
  text = text.replace(
    /\\frac\s*\{\s*d\^2\s*([a-zA-Z])\s*\}\s*\{\s*d\s*([a-zA-Z\\]+)\^2\s*\}/g,
    (_, num: string, den: string) =>
      `d squared ${num} ${lex.over} d ${den} ${lex.squared}`
  );
  text = text.replace(
    /\\frac\s*\{\s*d\s*([a-zA-Z])\s*\}\s*\{\s*d\s*([a-zA-Z\\]+)\s*\}/g,
    (_, num: string, den: string) => `d ${num} ${lex.over} d ${den}`
  );

  // 4. General LaTeX fractions and square roots
  text = text.replace(
    /\\frac\s*\{([^{}]+)\}\s*\{([^{}]+)\}/g,
    (_, num: string, den: string) => ` ${num} ${lex.over} ${den} `
  );
  text = text.replace(
    /\\sqrt\s*\{([^{}]+)\}/g,
    (_, inner: string) => ` ${lex.squareRootOf} ${inner} `
  );

  // 5. Greek symbols, trig, integral, infinity, operators
  text = text
    .replace(/\\theta\b|θ/g, ` ${lex.theta} `)
    .replace(/\\pi\b|π/g, ` ${lex.pi} `)
    .replace(/\\infty\b|∞/g, ` ${lex.infinity} `)
    .replace(/\\int\b|∫/g, ` ${lex.integralOf} `)
    .replace(/\\sin\b/g, ` ${lex.sin} `)
    .replace(/\\cos\b/g, ` ${lex.cos} `)
    .replace(/\\tan\b/g, ` ${lex.tan} `)
    .replace(/\\times\b|\\cdot\b|×/g, ` ${lex.times} `)
    .replace(/\\neq\b|!=|≠/g, ` ${lex.notEquals} `)
    .replace(/\\leq\b|<=|≤/g, ` ${lex.lessEqual} `)
    .replace(/\\geq\b|>=|≥/g, ` ${lex.greaterEqual} `)
    .replace(/\\max\b/g, "max")
    .replace(/\\min\b/g, "min");

  // 6. Double-prime & single-prime derivatives (must run before stripping quotes)
  text = text.replace(
    /\b([a-zA-Z])''\s*\(\s*([^()]+)\s*\)/g,
    (_, fn: string, arg: string) => `${fn} ${lex.doublePrime} ${lex.of} ${arg}`
  );
  text = text.replace(
    /\b([a-zA-Z])'\s*\(\s*([^()]+)\s*\)/g,
    (_, fn: string, arg: string) => `${fn} ${lex.prime} ${lex.of} ${arg}`
  );
  text = text.replace(
    /\b([a-zA-Z])''(?=\s|$|[=+\-*/.,;:])/g,
    (_, fn: string) => `${fn} ${lex.doublePrime}`
  );
  text = text.replace(
    /\b([a-zA-Z])'(?=\s|$|[=+\-*/.,;:])/g,
    (_, fn: string) => `${fn} ${lex.prime}`
  );

  // 7. Powers (Unicode & caret)
  text = text
    .replace(/([a-zA-Z0-9)])\s*\^\s*\{?2\}?\b/g, `$1 ${lex.squared}`)
    .replace(/([a-zA-Z0-9)])\s*\^\s*\{?3\}?\b/g, `$1 ${lex.cubed}`)
    .replace(/([a-zA-Z0-9)])²/g, `$1 ${lex.squared}`)
    .replace(/([a-zA-Z0-9)])³/g, `$1 ${lex.cubed}`)
    .replace(
      /([a-zA-Z0-9)])\s*\^\s*\{([^}]+)\}/g,
      (_, base: string, exp: string) => `${base} ${lex.powerOf} ${exp}`
    )
    .replace(
      /([a-zA-Z0-9)])\s*\^\s*([a-zA-Z0-9]+)/g,
      (_, base: string, exp: string) => `${base} ${lex.powerOf} ${exp}`
    );

  // 8. Inline slash fractions like 1/f, 1/v, pi/4, 32/3
  text = text.replace(
    /\b([a-zA-Z0-9]+)\s*\/\s*([a-zA-Z0-9]+)\b/g,
    (_, num: string, den: string) => `${num} ${lex.over} ${den}`
  );

  // 9. Explicit unary & binary minus signs (never dropped!)
  // Unary minus before number or variable: "-30", "-5x", "(-2, 0)", "= -160"
  text = text.replace(
    /(^|[=+(,\[<>:\s])-\s*(\d+(?:\.\d+)?|[a-zA-Z]\b)/g,
    (_, prefix: string, term: string) => `${prefix} ${lex.minus} ${term}`
  );
  // Binary subtraction: "a - b", "x-1", "1 over v - 1 over u"
  text = text.replace(/\s*-\s*/g, ` ${lex.minus} `);

  // 10. Plus, equals, comparisons
  text = text
    .replace(/\s*\+\s*/g, ` ${lex.plus} `)
    .replace(/\s*=\s*/g, ` ${lex.equals} `)
    .replace(/\s*<\s*/g, ` ${lex.lessThan} `)
    .replace(/\s*>\s*/g, ` ${lex.greaterThan} `);

  // 11. Strip remaining LaTeX braces & backslashes
  text = text.replace(/[{}]/g, " ").replace(/\\[a-zA-Z]+/g, " ");

  // 12. Restore protected words
  text = text.replace(/__TTS_KEEP_(\d+)__/g, (_, idx: string) => {
    const i = Number(idx);
    return protectedTokens[i] ?? "";
  });

  // 13. Clean whitespace & spacing before punctuation
  return text
    .replace(/\s+([.,;:?!])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Runs a TTS synthesis/playback task behind a strict timeout budget.
 * Never throws or blocks board reveal: timeouts/errors cleanly degrade to "board_only".
 */
export async function runDecoupledSpeechTask<T>(
  task: (signal: AbortSignal) => Promise<T>,
  timeoutMs = 3500
): Promise<DecoupledSpeechResult<T>> {
  const startedAt = Date.now();
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;

  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new Error(`TTS_TIMEOUT_AFTER_${timeoutMs}MS`));
    }, timeoutMs);
  });

  try {
    const value = await Promise.race([task(controller.signal), timeoutPromise]);
    return {
      ok: true,
      value,
      elapsedMs: Date.now() - startedAt,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const isTimeout =
      controller.signal.aborted || message.startsWith("TTS_TIMEOUT_AFTER_");
    return {
      ok: false,
      fallbackMode: "board_only",
      reason: isTimeout ? "timeout" : "error",
      errorMessage: message,
      elapsedMs: Date.now() - startedAt,
    };
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}