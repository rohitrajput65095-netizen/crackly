import test from "node:test";
import assert from "node:assert/strict";
import {
  getVoiceLocalePolicy,
  runDecoupledSpeechTask,
  verbalizeMathForTts,
} from "../src/lib/ttsRules.ts";

test("1. Preserves unary and binary minus signs in equations and lens formula", () => {
  const lens = verbalizeMathForTts(
    "Apply 1/f = 1/v - 1/u with u = -30 cm",
    "english"
  );
  assert.equal(
    lens,
    "Apply 1 over f equals 1 over v minus 1 over u with u equals minus 30 cm"
  );

  const quad = verbalizeMathForTts("x^2 - 5x + 6 = 0", "english");
  assert.equal(quad, "x squared minus 5x plus 6 equals 0");
});

test("2. Verbalizes prime, double-prime, and Leibniz derivatives clearly", () => {
  const primes = verbalizeMathForTts(
    "Check f'(a) = 0 and f''(x) = 6x - 12",
    "english"
  );
  assert.equal(
    primes,
    "Check f prime of a equals 0 and f double prime of x equals 6x minus 12"
  );

  const leibniz = verbalizeMathForTts(
    "\\frac{dA}{d\\theta} = 80 \\cos(2\\theta)",
    "english"
  );
  assert.match(leibniz, /d A over d theta equals 80 cos/i);
  assert.match(leibniz, /theta/i);

  const secondDeriv = verbalizeMathForTts("A'' = -160 \\sin(2\\theta)", "english");
  assert.match(secondDeriv, /A double prime equals minus 160 sine/i);
});

test("3. Protects hyphenated words, axes, and class ranges from turning into 'minus'", () => {
  const spoken = verbalizeMathForTts(
    "Learn step-by-step how Counter-Current works on the x-axis for Class 1-12",
    "english"
  );
  assert.equal(
    spoken,
    "Learn step by step how Counter Current works on the x axis for Class 1 to 12"
  );
  assert.equal(spoken.includes("minus"), false);
});

test("4. Respects language lock across English, Hinglish, and Hindi policies", () => {
  assert.equal(getVoiceLocalePolicy("english").primaryBcp47, "en-IN");
  assert.equal(getVoiceLocalePolicy("hinglish").primaryBcp47, "en-IN");
  assert.ok(getVoiceLocalePolicy("hinglish").fallbackBcp47.includes("hi-IN"));
  assert.equal(getVoiceLocalePolicy("hindi").primaryBcp47, "hi-IN");

  const hinglish = verbalizeMathForTts("Area = 1/2 * b - c", "hinglish");
  assert.match(hinglish, /1 by 2/i);
  assert.match(hinglish, /minus c/i);

  const hindi = verbalizeMathForTts("f'(a) = -3", "hindi");
  assert.equal(hindi, "f प्राइम ऑफ a बराबर माइनस 3");
});

test("5. Decoupled TTS task succeeds normally when within timeout budget", async () => {
  const res = await runDecoupledSpeechTask(async () => "audio_buffer_ok", 200);
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.value, "audio_buffer_ok");
  }
});

test("6. Decoupled TTS task aborts on timeout and falls back to board_only without throwing", async () => {
  let signalAborted = false;

  const res = await runDecoupledSpeechTask(
    (signal) =>
      new Promise((resolve) => {
        const t = setTimeout(() => resolve("too_late"), 5000);
        signal.addEventListener("abort", () => {
          signalAborted = true;
          clearTimeout(t);
        });
      }),
    40
  );

  assert.equal(res.ok, false);
  if (!res.ok) {
    assert.equal(res.fallbackMode, "board_only");
    assert.equal(res.reason, "timeout");
  }
  assert.equal(signalAborted, true);
});

test("7. Decoupled TTS task degrades cleanly to board_only on provider error", async () => {
  const res = await runDecoupledSpeechTask(async () => {
    throw new Error("TTS_503_UNAVAILABLE");
  }, 200);

  assert.equal(res.ok, false);
  if (!res.ok) {
    assert.equal(res.fallbackMode, "board_only");
    assert.equal(res.reason, "error");
    assert.equal(res.errorMessage, "TTS_503_UNAVAILABLE");
  }
});