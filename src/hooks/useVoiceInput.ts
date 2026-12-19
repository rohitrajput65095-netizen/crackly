"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ClassBandId, LanguageMode, StreamId } from "@/types/curriculum";

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionResultListLike {
  length: number;
  [index: number]: SpeechRecognitionResultLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: SpeechRecognitionResultListLike;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

type WindowWithSpeech = Window & {
  SpeechRecognition?: SpeechRecognitionCtor;
  webkitSpeechRecognition?: SpeechRecognitionCtor;
};

function getRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as WindowWithSpeech;
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function getSpeechLangCode(language: LanguageMode): string {
  if (language === "hindi") return "hi-IN";
  return "en-IN";
}

function getFriendlyVoiceError(code: string, language: LanguageMode): string {
  if (code === "not-allowed" || code === "service-not-allowed") {
    return language === "hindi"
      ? "माइक की अनुमति (Mic permission) दें।"
      : language === "english"
        ? "Please allow microphone access in your browser."
        : "Browser me microphone permission allow karo.";
  }
  if (code === "no-speech") {
    return language === "hindi"
      ? "आवाज़ सुनाई नहीं दी — फिर से बोलें।"
      : language === "english"
        ? "Didn't catch that — try speaking again."
        : "Awaaz sunai nahi di — dobara bolo.";
  }
  if (code === "audio-capture") {
    return language === "hindi"
      ? "माइक्रोफ़ोन नहीं मिला।"
      : language === "english"
        ? "No microphone detected."
        : "Microphone detect nahi hua.";
  }
  return language === "hindi"
    ? "वॉइस इनपुट रुक गया, फिर कोशिश करें।"
    : language === "english"
      ? "Voice input stopped. Please try again."
      : "Voice input ruk gaya, dobara try karo.";
}

export interface UseVoiceInputOptions {
  language: LanguageMode;
  onInterim?: (text: string) => void;
  onFinal?: (text: string) => void;
  onError?: (message: string) => void;
}

export function useVoiceInput({
  language,
  onInterim,
  onFinal,
  onError,
}: UseVoiceInputOptions) {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const finalBufferRef = useRef("");
  const latestTranscriptRef = useRef("");
  const deliveredRef = useRef(false);

  const onInterimRef = useRef(onInterim);
  const onFinalRef = useRef(onFinal);
  const onErrorRef = useRef(onError);
  const languageRef = useRef(language);

  useEffect(() => {
    onInterimRef.current = onInterim;
    onFinalRef.current = onFinal;
    onErrorRef.current = onError;
    languageRef.current = language;
  }, [onInterim, onFinal, onError, language]);

  useEffect(() => {
    setSupported(Boolean(getRecognitionCtor()));
    return () => {
      try {
        recognitionRef.current?.abort();
      } catch {
        // ignore cleanup errors
      }
      recognitionRef.current = null;
    };
  }, []);

  const stop = useCallback(() => {
    try {
      recognitionRef.current?.stop();
    } catch {
      setListening(false);
    }
  }, []);

  const start = useCallback(() => {
    const Ctor = getRecognitionCtor();
    if (!Ctor) {
      onErrorRef.current?.(
        languageRef.current === "hindi"
          ? "इस ब्राउज़र में वॉइस इनपुट उपलब्ध नहीं है (Chrome इस्तेमाल करें)।"
          : languageRef.current === "english"
            ? "Voice input is not supported in this browser (try Chrome)."
            : "Is browser me mic support nahi hai (Chrome use karo)."
      );
      return;
    }

    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }

    const recognition = new Ctor();
    recognition.lang = getSpeechLangCode(languageRef.current);
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    finalBufferRef.current = "";
    latestTranscriptRef.current = "";
    deliveredRef.current = false;

    recognition.onstart = () => {
      setListening(true);
    };

    recognition.onresult = (event: SpeechRecognitionEventLike) => {
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        const piece = result[0]?.transcript ?? "";
        if (result.isFinal) {
          finalBufferRef.current = `${finalBufferRef.current} ${piece}`.trim();
        } else {
          interim = `${interim} ${piece}`.trim();
        }
      }
      const combined = `${finalBufferRef.current} ${interim}`.trim();
      latestTranscriptRef.current = combined;
      if (combined) {
        onInterimRef.current?.(combined);
      }
    };

    recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
      setListening(false);
      if (event.error === "aborted") return;
      onErrorRef.current?.(
        getFriendlyVoiceError(event.error, languageRef.current)
      );
    };

    recognition.onend = () => {
      setListening(false);
      recognitionRef.current = null;
      const finalText = (
        finalBufferRef.current || latestTranscriptRef.current
      ).trim();
      if (finalText && !deliveredRef.current) {
        deliveredRef.current = true;
        onFinalRef.current?.(finalText);
      }
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      setListening(false);
      recognitionRef.current = null;
      onErrorRef.current?.(
        getFriendlyVoiceError("unknown", languageRef.current)
      );
    }
  }, []);

  const toggle = useCallback(() => {
    if (listening) stop();
    else start();
  }, [listening, start, stop]);

  return { supported, listening, start, stop, toggle };
}

export interface ParsedVoiceStart {
  classLevel: number | null;
  classBand: ClassBandId | null;
  stream: StreamId | null;
  subject: string | null;
  topicPrompt: string | null;
}

const WORD_NUMBERS: Record<string, number> = {
  first: 1,
  one: 1,
  pehli: 1,
  second: 2,
  two: 2,
  doosri: 2,
  third: 3,
  three: 3,
  teesri: 3,
  fourth: 4,
  four: 4,
  fifth: 5,
  five: 5,
  sixth: 6,
  six: 6,
  seventh: 7,
  seven: 7,
  eighth: 8,
  eight: 8,
  ninth: 9,
  nine: 9,
  tenth: 10,
  ten: 10,
  dasvi: 10,
  dasvin: 10,
  eleventh: 11,
  eleven: 11,
  gyarahvi: 11,
  twelfth: 12,
  twelve: 12,
  barahvi: 12,
  barvi: 12,
};

const SUBJECT_MATCHERS: Array<{ re: RegExp; subject: string; stream?: StreamId }> = [
  { re: /\b(physics|bhautik|भौतिक)\b/i, subject: "Physics", stream: "science" },
  { re: /\b(chemistry|rasayan|रसायन)\b/i, subject: "Chemistry", stream: "science" },
  { re: /\b(biology|bio|jeev\s*vigyan|जीव\s*विज्ञान)\b/i, subject: "Biology", stream: "science" },
  { re: /\b(computer\s*science|computer|cs)\b/i, subject: "Computer Science", stream: "science" },
  { re: /\b(applied\s*maths?|applied\s*mathematics)\b/i, subject: "Applied Maths", stream: "commerce" },
  { re: /\b(maths?|mathematics|ganit|गणित)\b/i, subject: "Maths", stream: "science" },
  { re: /\b(science|vigyan|विज्ञान)\b/i, subject: "Science" },
  { re: /\b(evs|environmental)\b/i, subject: "EVS" },
  { re: /\b(accountancy|accounts|accounting)\b/i, subject: "Accountancy", stream: "commerce" },
  { re: /\b(economics|eco|arthshastra)\b/i, subject: "Economics", stream: "commerce" },
  { re: /\b(business\s*studies|bst|business)\b/i, subject: "Business Studies", stream: "commerce" },
  { re: /\b(history|itihas|इतिहास)\b/i, subject: "History", stream: "arts" },
  { re: /\b(geography|bhugol|भूगोल)\b/i, subject: "Geography", stream: "arts" },
  { re: /\b(political\s*science|polity|civics|राजनीति)\b/i, subject: "Political Science", stream: "arts" },
  { re: /\b(sociology)\b/i, subject: "Sociology", stream: "arts" },
  { re: /\b(psychology)\b/i, subject: "Psychology", stream: "arts" },
  { re: /\b(sst|social\s*science|social\s*studies)\b/i, subject: "Social Science" },
  { re: /\b(english|angrezi|अंग्रेज़ी)\b/i, subject: "English" },
  { re: /\b(hindi|हिंदी|हिन्दी)\b/i, subject: "Hindi" },
];

/**
 * Extracts class, stream, subject, and optional study topic from a spoken Home Page command.
 * Examples: "Class 12 Physics", "Class 10 Biology Human Heart", "Explain Ohm's Law"
 */
export function parseVoiceStartCommand(raw: string): ParsedVoiceStart {
  const clean = raw.trim();
  const lower = clean.toLowerCase();

  let classLevel: number | null = null;
  const numMatch =
    /\b(?:class|kaksha|grade|std|standard|कक्षा)?\s*(1[0-2]|[1-9])(?:st|nd|rd|th)?\b/i.exec(
      clean
    );
  if (numMatch) {
    const n = Number(numMatch[1]);
    if (n >= 1 && n <= 12) classLevel = n;
  } else {
    for (const [word, num] of Object.entries(WORD_NUMBERS)) {
      if (new RegExp(`\\b${word}\\b`, "i").test(lower)) {
        classLevel = num;
        break;
      }
    }
  }

  let stream: StreamId | null = null;
  if (/\b(science|pcm|pcb|pcmb|साइंस)\b/i.test(lower)) stream = "science";
  else if (/\b(commerce|कॉमर्स)\b/i.test(lower)) stream = "commerce";
  else if (/\b(arts|humanities|आर्ट्स)\b/i.test(lower)) stream = "arts";

  let subject: string | null = null;
  for (const matcher of SUBJECT_MATCHERS) {
    if (matcher.re.test(clean)) {
      subject = matcher.subject;
      if (!stream && matcher.stream) stream = matcher.stream;
      break;
    }
  }

  const classBand: ClassBandId | null =
    classLevel === null
      ? null
      : classLevel <= 5
        ? "class-1-5"
        : classLevel <= 10
          ? "class-6-10"
          : "class-11-12";

  // Check if user only spoke class/stream/subject OR also spoke an actual topic/question
  const stripped = clean
    .replace(/\b(class|kaksha|grade|std|standard|कक्षा|stream|subject|padhao|padha|do|open|start|shuru|karo|mein|me|ka|ki|ke|for|in|from|chuno|select)\b/gi, " ")
    .replace(/\b(1[0-2]|[1-9])(?:st|nd|rd|th)?\b/gi, " ")
    .replace(/\b(science|commerce|arts|humanities|pcm|pcb|pcmb|physics|chemistry|biology|bio|maths?|mathematics|evs|sst|social\s*science|accountancy|accounts|economics|business\s*studies|history|geography|political\s*science|computer\s*science|english|hindi)\b/gi, " ")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

  const topicPrompt = stripped.length >= 3 ? clean : null;

  return { classLevel, classBand, stream, subject, topicPrompt };
}