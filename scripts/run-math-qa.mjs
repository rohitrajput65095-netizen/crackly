import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CLASS12_MATH_BENCHMARK } from "../tests/fixtures/class12MathBenchmark.mjs";
import { evaluateMathLessonQa } from "../src/lib/mathQaEvaluator.ts";
import { analyzeProblem } from "../src/lib/problemGuard.ts";
import { validateInscribedTriangleRectangle } from "../src/lib/geometryOptimizerGuard.ts";
import {
  validateMathSolution,
  validatePracticeMcq,
} from "../src/lib/mathEval.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");
const REPORT_DIR = path.join(ROOT_DIR, "reports");
const REPORT_FILE = path.join(REPORT_DIR, "math-qa-latest.json");

const GUARDS = {
  analyzeProblem,
  validateMathSolution,
  validateInscribedTriangleRectangle,
  validatePracticeMcq,
};

function parseCliArgs(argv) {
  const opts = {
    baseUrl: process.env.QA_BASE_URL || "http://localhost:3000",
    only: null,
    limit: null,
    delayMs: 2500,
    timeoutMs: 70_000,
  };

  for (const arg of argv) {
    if (arg.startsWith("--base-url=")) {
      opts.baseUrl = arg.slice("--base-url=".length).replace(/\/+$/, "");
    } else if (arg.startsWith("--only=")) {
      opts.only = arg.slice("--only=".length).trim().toLowerCase();
    } else if (arg.startsWith("--limit=")) {
      const n = Number(arg.slice("--limit=".length));
      if (Number.isInteger(n) && n > 0) opts.limit = n;
    } else if (arg.startsWith("--delay=")) {
      const ms = Number(arg.slice("--delay=".length));
      if (Number.isFinite(ms) && ms >= 0) opts.delayMs = ms;
    }
  }
  return opts;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchJsonWithTimeout(url, payload, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      json = { ok: false, raw: text.slice(0, 300) };
    }
    return { status: res.status, ok: res.ok, json };
  } finally {
    clearTimeout(timer);
  }
}

async function probeDiagram(baseUrl, testCase, lesson) {
  if (!lesson.needsDiagram || lesson.visualSpec) {
    return { requested: false, ok: true, hasImageData: false };
  }

  try {
    const res = await fetchJsonWithTimeout(
      `${baseUrl}/api/diagram`,
      {
        topic: testCase.prompt,
        subject: testCase.subject,
        classLevel: testCase.classLevel,
        diagramTitle: lesson.diagramTitle ?? lesson.title,
        diagramSearchQuery: lesson.diagramSearchQuery ?? null,
        diagramPrompt: lesson.diagramPrompt ?? null,
        labels: (lesson.diagramLabels ?? []).map((l) => l.name),
      },
      25_000
    );

    const data = res.json ?? {};
    return {
      requested: true,
      httpStatus: res.status,
      ok: res.ok && Boolean(data.ok),
      model: data.model ?? null,
      mimeType: data.mimeType ?? null,
      hasImageData:
        typeof data.imageDataUrl === "string" && data.imageDataUrl.length > 40,
      error: data.ok ? null : (data.message ?? `HTTP ${res.status}`),
    };
  } catch (err) {
    return {
      requested: true,
      httpStatus: 0,
      ok: false,
      model: null,
      mimeType: null,
      hasImageData: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

function evaluateBenchmarkExpectations(testCase, lesson, qa) {
  const exp = testCase.expectations;
  const extraChecks = [];

  if (exp.expectedUnbounded) {
    const ok = !lesson.finalAnswer || lesson.finalAnswer.trim() === "";
    extraChecks.push({
      id: "benchmark_expected_unbounded",
      category: "guard_parity",
      passed: ok,
      severity: "error",
      detail: ok
        ? "Benchmark confirmed unbounded problem returned null finalAnswer."
        : `Benchmark expected unbounded/null finalAnswer, got "${lesson.finalAnswer}".`,
    });
  }

  if (
    !exp.expectedUnbounded &&
    typeof exp.expectedNumericAnswer === "number"
  ) {
    const nums = qa.extracted.claimedFinalNumbers;
    const tol = exp.numericTolerance ?? 0.2;
    const matched = nums.some(
      (n) => Math.abs(n - exp.expectedNumericAnswer) <= tol
    );
    extraChecks.push({
      id: "benchmark_expected_numeric_answer",
      category: "answer_derivation_sync",
      passed: matched,
      severity: "error",
      detail: matched
        ? `Final answer matched benchmark value ≈ ${exp.expectedNumericAnswer.toFixed(4)} (claimed: ${nums.join(", ")}).`
        : `Benchmark expected ≈ ${exp.expectedNumericAnswer.toFixed(4)} (±${tol}), but finalAnswer parsed as [${nums.join(", ")}] ("${lesson.finalAnswer ?? "null"}").`,
    });
  }

  if (Array.isArray(exp.forbiddenNumericAnswers) && exp.forbiddenNumericAnswers.length > 0) {
    const nums = qa.extracted.claimedFinalNumbers;
    const hit = exp.forbiddenNumericAnswers.find((bad) =>
      nums.some((n) => Math.abs(n - bad) < 0.05)
    );
    if (hit !== undefined) {
      extraChecks.push({
        id: "benchmark_forbidden_known_bug_answer",
        category: "answer_derivation_sync",
        passed: false,
        severity: "error",
        detail: `Lesson reproduced known buggy answer ${hit} ("${lesson.finalAnswer ?? ""}").`,
      });
    }
  }

  return extraChecks;
}

function pad(str, len) {
  const s = String(str);
  return s.length >= len ? s.slice(0, len) : s + " ".repeat(len - s.length);
}

async function main() {
  const opts = parseCliArgs(process.argv.slice(2));
  let cases = CLASS12_MATH_BENCHMARK;

  if (opts.only) {
    cases = cases.filter(
      (c) =>
        c.id.toLowerCase().includes(opts.only) ||
        c.category.toLowerCase().includes(opts.only) ||
        c.title.toLowerCase().includes(opts.only)
    );
  }
  if (opts.limit) {
    cases = cases.slice(0, opts.limit);
  }

  if (cases.length === 0) {
    console.error("No benchmark cases matched filter.");
    process.exit(1);
  }

  console.log(
    `\nCrackly Class 12 Math Automated QA — ${cases.length} case(s) against ${opts.baseUrl}\n`
  );

  const results = [];

  for (let i = 0; i < cases.length; i++) {
    const tc = cases[i];
    const started = Date.now();
    process.stdout.write(`[${i + 1}/${cases.length}] Running ${tc.id} ... `);

    try {
      const teachRes = await fetchJsonWithTimeout(
        `${opts.baseUrl}/api/teach`,
        {
          stage: "full",
          topic: tc.prompt,
          classLevel: tc.classLevel,
          subject: tc.subject,
          teacherId: "aarav",
          language: tc.language,
          examMode: tc.examMode,
        },
        opts.timeoutMs
      );

      const elapsedMs = Date.now() - started;

      if (!teachRes.ok || !teachRes.json?.ok || !teachRes.json?.lesson) {
        const msg =
          teachRes.json?.message ||
          teachRes.json?.error ||
          `HTTP ${teachRes.status}`;
        console.log(`FAIL (${(elapsedMs / 1000).toFixed(1)}s) — API error: ${msg}`);
        results.push({
          id: tc.id,
          category: tc.category,
          title: tc.title,
          verdict: "FAIL",
          score: 0,
          elapsedMs,
          model: null,
          finalAnswer: null,
          visualStatus: "n/a",
          error: msg,
          checks: [],
        });
      } else {
        const lesson = teachRes.json.lesson;
        const model = teachRes.json.model ?? "unknown";
        const diagramProbe = await probeDiagram(opts.baseUrl, tc, lesson);

        const qa = evaluateMathLessonQa({
          prompt: tc.prompt,
          subject: tc.subject,
          classLevel: tc.classLevel,
          language: tc.language,
          lesson,
          diagramProbe,
          guards: GUARDS,
        });

        const benchChecks = evaluateBenchmarkExpectations(tc, lesson, qa);
        const allChecks = [...qa.checks, ...benchChecks];
        const failedErrors = allChecks.filter(
          (c) => !c.passed && c.severity === "error"
        ).length;
        const failedWarnings = allChecks.filter(
          (c) => !c.passed && c.severity === "warning"
        ).length;
        const score = Math.max(
          0,
          Math.min(
            10,
            Math.round((10 - failedErrors * 3 - failedWarnings * 1) * 10) / 10
          )
        );
        const verdict =
          failedErrors > 0 ? "FAIL" : failedWarnings > 0 ? "WARN" : "PASS";

        const visualStatus = lesson.visualSpec
          ? `visual:${lesson.visualSpec.type}`
          : diagramProbe.requested
            ? diagramProbe.ok
              ? `diagram:${diagramProbe.model}`
              : `diagram:FAIL(${diagramProbe.httpStatus})`
            : "none";

        console.log(
          `${verdict} (${score}/10, ${(elapsedMs / 1000).toFixed(1)}s, ${model}, ${visualStatus})`
        );

        results.push({
          id: tc.id,
          category: tc.category,
          title: tc.title,
          verdict,
          score,
          elapsedMs,
          model,
          finalAnswer: lesson.finalAnswer ?? null,
          visualStatus,
          diagramProbe,
          failedChecks: allChecks.filter((c) => !c.passed),
          checks: allChecks,
        });
      }
    } catch (err) {
      const elapsedMs = Date.now() - started;
      const msg = err instanceof Error ? err.message : String(err);
      const hint = /ECONNREFUSED|fetch failed/i.test(msg)
        ? `${msg} (Is 'npm run dev' running on ${opts.baseUrl}?)`
        : msg;
      console.log(`FAIL (${(elapsedMs / 1000).toFixed(1)}s) — ${hint}`);
      results.push({
        id: tc.id,
        category: tc.category,
        title: tc.title,
        verdict: "FAIL",
        score: 0,
        elapsedMs,
        model: null,
        finalAnswer: null,
        visualStatus: "n/a",
        error: hint,
        checks: [],
      });
    }

    if (i < cases.length - 1 && opts.delayMs > 0) {
      await sleep(opts.delayMs);
    }
  }

  // Summary Table
  console.log("\n" + "=".repeat(98));
  console.log(
    `${pad("CASE ID", 36)} | ${pad("VERDICT", 7)} | ${pad("SCORE", 5)} | ${pad("TIME", 6)} | VISUAL / NOTES`
  );
  console.log("-".repeat(98));

  for (const r of results) {
    const firstIssue =
      r.error ?? r.failedChecks?.[0]?.detail ?? r.visualStatus;
    console.log(
      `${pad(r.id, 36)} | ${pad(r.verdict, 7)} | ${pad(`${r.score}/10`, 5)} | ${pad(`${(r.elapsedMs / 1000).toFixed(1)}s`, 6)} | ${String(firstIssue).slice(0, 52)}`
    );
  }
  console.log("=".repeat(98));

  const passCount = results.filter((r) => r.verdict === "PASS").length;
  const warnCount = results.filter((r) => r.verdict === "WARN").length;
  const failCount = results.filter((r) => r.verdict === "FAIL").length;
  const avgScore =
    Math.round(
      (results.reduce((acc, r) => acc + r.score, 0) / results.length) * 10
    ) / 10;

  await fs.mkdir(REPORT_DIR, { recursive: true });
  await fs.writeFile(
    REPORT_FILE,
    JSON.stringify(
      {
        generatedAt: new Date().toISOString(),
        baseUrl: opts.baseUrl,
        summary: {
          total: results.length,
          pass: passCount,
          warn: warnCount,
          fail: failCount,
          avgScore,
        },
        results,
      },
      null,
      2
    ),
    "utf-8"
  );

  console.log(
    `\nSummary: PASS=${passCount}, WARN=${warnCount}, FAIL=${failCount} | Avg Score=${avgScore}/10`
  );
  console.log(`Detailed JSON report saved to: ${path.relative(ROOT_DIR, REPORT_FILE)}\n`);

  process.exit(failCount > 0 ? 1 : 0);
}

main();