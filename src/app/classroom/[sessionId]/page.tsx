"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { AuthButton } from "@/components/auth/AuthButton";
import {
  AlertTriangle,
  ArrowLeft,
  CalendarClock,
  Camera,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  FastForward,
  Globe,
  History,
  LayoutGrid,
  Loader2,
  Mic,
  PanelLeftOpen,
  Pause,
  Play,
  Send,
  SkipBack,
  SkipForward,
  Sparkles,
  Square,
  Star,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { TeacherAvatar } from "@/components/avatar/TeacherAvatar";
import { CracklyLogo } from "@/components/branding/CracklyLogo";
import {
  BeatStreamBoard,
  getStepBeats,
  LivePlanningCard,
  type ClassroomViewMode,
  type PlanningPhase,
} from "@/components/classroom/BeatStreamBoard";
import { FlashcardsModal } from "@/components/classroom/FlashcardsModal";
import { HeaderMenu } from "@/components/classroom/HeaderMenu";
import { HistoryDrawer } from "@/components/classroom/HistoryDrawer";
import {
  LeftLessonSidebar,
  type LeftLessonStepItem,
} from "@/components/classroom/LeftLessonSidebar";
import { MistakeNotebookModal } from "@/components/classroom/MistakeNotebookModal";
import {
  buildPlainTextNotes,
  NotesDrawer,
  type LessonRecordItem,
  type NotesTab,
} from "@/components/classroom/NotesDrawer";
import { PracticeTestModal } from "@/components/classroom/PracticeTestModal";
import {
  RightTutorSidebar,
  type TutorQuickAction,
} from "@/components/classroom/RightTutorSidebar";
import type { KeywordExplanationState } from "@/components/classroom/StepSmartTools";
import { SyllabusBanner } from "@/components/classroom/SyllabusBanner";
import { TimetableModal } from "@/components/classroom/TimetableModal";
import { MathText } from "@/components/math/MathText";
import { PricingModal } from "@/components/monetization/PricingModal";
import {
  PhotoScanModal,
  type ScanConfirmPayload,
} from "@/components/scanner/PhotoScanModal";
import { SUBJECT_DEMOS } from "@/data/demoLessons";
import { normalizeNcertSubject } from "@/data/ncertChapters";
import { getClassAwareQuickTopics } from "@/data/syllabus";
import { TEACHERS } from "@/data/teachers";
import { useVoiceInput } from "@/hooks/useVoiceInput";
import {
  parseCanonicalLessonPayload,
  toPdfExportView,
  toWrapUpView,
  type VerificationStatus,
  type VisualGate,
} from "@/lib/lessonContract";
import {
  deleteLessonRecord,
  getLastActiveLessonId,
  loadAllSavedLessons,
  saveLessonRecord,
  setLastActiveLessonId,
  type SavedLessonRecord,
  type StepDoubtItem,
} from "@/lib/lessonHistoryDb";
import {
  clearMistakesForClass,
  loadMistakes,
  recordMistake,
  removeMistake,
  type MistakeEntry,
} from "@/lib/mistakeNotebookDb";
import {
  QUOTA_UPDATED_EVENT,
  consumeDailyDoubt,
  getDailyQuotaState,
  type DailyQuotaState,
} from "@/lib/plans";
import {
  analyzeProblem,
  type ProblemGuardResult,
} from "@/lib/problemGuard";
import { getTodayTimetableProgress } from "@/lib/timetableDb";
import {
  getVoiceLocalePolicy,
  runDecoupledSpeechTask,
  verbalizeMathForTts,
} from "@/lib/ttsRules";
import { cn } from "@/lib/utils";
import { resolveVisualGate } from "@/lib/visualGate";
import { useAppStore } from "@/store/useAppStore";
import type { LanguageMode, TeacherId } from "@/types/curriculum";
import type {
  DiagramApiResponse,
  DoubtApiResponse,
  LessonPlan,
  LessonRoadmap,
  LessonStep,
  LessonWrapup,
  TeachApiResponse,
  TeachRoadmapApiResponse,
  TeachStepApiResponse,
  TeachWrapupApiResponse,
} from "@/types/lesson";

const SPEED_OPTIONS = [0.9, 1, 1.15, 1.3] as const;
const BEAT_GAP_MS = 380;
const STEP_GAP_MS = 850;
const WRAPUP_GAP_MS = 1000;
const TTS_FETCH_TIMEOUT_MS = 8000;

const MATTE_MATH_SURFACE =
  "crackly-dark-math [&_strong]:!text-white [&_strong]:font-semibold [&_b]:!text-white [&_.text-slate-950]:!text-white [&_.text-slate-900]:!text-[#F4F4F0] [&_.text-slate-800]:!text-[#E4E4E7] [&_.text-slate-700]:!text-[#D4D4D8] [&_.text-blue-700]:!text-[#C7D2FE] [&_.text-blue-600]:!text-[#C7D2FE] [&_code]:!bg-white/[0.08] [&_code]:!text-[#C7D2FE]";

interface LessonContractMeta {
  problemSpec: ProblemGuardResult["problemSpec"];
  verificationStatus: VerificationStatus;
  singularityRoots: number[];
  singularityReason: string | null;
  validatorWarning: ProblemGuardResult["validatorWarning"];
  visualGate: VisualGate;
  visualBlockedReason: string | null;
}

type WithContractMeta<T> = T & {
  contractMeta?: LessonContractMeta;
};

interface WebSearchSource {
  title: string;
  url: string;
  domain: string;
}

interface WebSearchResultState {
  query: string;
  answer: string;
  sources: WebSearchSource[];
  searchQueries: string[];
  model: string;
  searchedAt: number;
}

const UI_COPY: Record<LanguageMode, Record<string, string>> = {
  english: {
    historyBtn: "History",
    notesBtn: "Notes",
    mistakeBtn: "Mistakes",
    practiceTestBtn: "Timed Test",
    timetableBtn: "Timetable",
    newTopicBtn: "New",
    scanPhotoBtn: "Photo Scan",
    micBtn: "Speak topic or doubt",
    webSearchAction: "Search Web",
    webSearching: "Searching live web...",
    webBadge: "LIVE WEB ANSWER",
    webSources: "Verified Sources",
    webConvertLesson: "Teach as Full Lesson",
    webPlaceholder:
      "Search latest CBSE/NCERT updates, exam dates, or live facts...",
    listeningPlaceholder: "Listening...",
    aiDisclaimer:
      "Crackly is AI and can make mistakes. Verify important answers with NCERT.",
    webDisclaimer:
      "Crackly is an AI tutor and can make mistakes. Please verify important formulas, final answers, and exam updates with NCERT or official portals (cbse.gov.in, ncert.nic.in, nta.ac.in).",
    notebookTitle: "Revision Notes",
    tabNotes: "Full Notes",
    tabExam: "Exam Prep",
    tabTerms: "Key Terms",
    notebookEmpty: "Start a topic to see your notes here.",
    savePdf: "Save / Print PDF",
    copy: "Copy",
    copied: "Copied",
    copiedToast: "Revision notes copied!",
    copyFailToast: "Could not copy notes.",
    openedSavedToast: "Opened from saved history.",
    pinnedToast: "Pinned to Starred History.",
    unpinnedToast: "Removed from Starred.",
    deletedToast: "Removed from history.",
    clearedToast: "Cleared unstarred history.",
    heroTitle: "Master any concept visually, step by step",
    recentHeading: "Recent Sessions",
    cancel: "Cancel",
    errorTitle: "Couldn't load lesson",
    loadFailFallback: "Something went wrong. Please try again.",
    serverConnError: "Could not reach server. Make sure dev server is running.",
    inputPlaceholder: "Type a topic, paste a numerical, or ask a question...",
    teachBtn: "Start Class",
    askDoubtBtn: "Ask AI",
    doubtFail: "Could not answer doubt. Please try again.",
    retryBtn: "Try Again",
    hearStep: "Play",
    resumeVoice: "Resume",
    stopVoice: "Pause",
    tapToHear: "Tap to Play",
    voiceOn: "Voice On",
    voiceOff: "Muted",
    autoOn: "Auto",
    autoOff: "Manual",
    focusBtn: "Focus",
    overviewBtn: "Overview",
    finishLessonBtn: "Finish",
    howHappened: "See micro-steps",
    hideBreakdown: "Hide micro-steps",
    toQuizBtn: "Check & Recap",
    finalAnsBadge: "FINAL ANSWER",
    diagramFail: "Could not load diagram.",
    correctPrefix: "Spot on! ",
    wrongPrefix: "Not quite — ",
    answerLabel: "Final Answer: ",
    coreDefLabel: "Core Concept / Strategy",
    keyFormulasLabel: "Key Formulas",
    memoryTrickLabel: "Memory Trick",
    mistakesLabel: "Common Mistakes",
    boardTipLabel: "Full-Marks Exam Tip",
    conceptNotesLabel: "Detailed Step Notes",
    exampleTag: "Solved Example",
    quizTag: "Check Question",
  },
  hinglish: {
    historyBtn: "History",
    notesBtn: "Notes",
    mistakeBtn: "Mistakes",
    practiceTestBtn: "Timed Test",
    timetableBtn: "Timetable",
    newTopicBtn: "New",
    scanPhotoBtn: "Photo Scan",
    micBtn: "Bolkar poochho",
    webSearchAction: "Web Search",
    webSearching: "Live internet par search ho raha hai...",
    webBadge: "LIVE WEB ANSWER",
    webSources: "Verified Sources",
    webConvertLesson: "Full Lesson Me Padhao",
    webPlaceholder:
      "Latest CBSE/NCERT updates, exam dates ya live info search karo...",
    listeningPlaceholder: "Sun raha hoon...",
    aiDisclaimer:
      "Crackly AI hai aur isse galti ho sakti hai. Zaroori answers NCERT se verify karein.",
    webDisclaimer:
      "Crackly ek AI tutor hai aur isse galtiyan ho sakti hain. Important formulas, final answers aur exam updates NCERT textbook ya official websites (cbse.gov.in, ncert.nic.in, nta.ac.in) se zaroor check karein.",
    notebookTitle: "Revision Notes",
    tabNotes: "Full Notes",
    tabExam: "Exam Prep",
    tabTerms: "Key Terms",
    notebookEmpty: "Koi topic ya question start karo, notes yahan milenge.",
    savePdf: "Save / Print PDF",
    copy: "Copy",
    copied: "Copied",
    copiedToast: "Revision notes copy ho gaye!",
    copyFailToast: "Copy nahi ho paaya.",
    openedSavedToast: "Saved history se khol diya.",
    pinnedToast: "Starred history me pin ho gaya!",
    unpinnedToast: "Star hata diya.",
    deletedToast: "History se delete ho gaya.",
    clearedToast: "Unstarred history saaf ho gayi.",
    heroTitle: "Har concept ko visually, step-by-step samjho",
    recentHeading: "Recent Sessions",
    cancel: "Cancel",
    errorTitle: "Load nahi ho paaya",
    loadFailFallback: "Kuch gadbad ho gayi. Ek baar dubara try karo.",
    serverConnError: "Server se connection fail hua. Dev server check karo.",
    inputPlaceholder: "Topic likho ya numerical question paste karo...",
    teachBtn: "Start Class",
    askDoubtBtn: "Ask AI",
    doubtFail: "Doubt ka jawab load nahi ho paaya. Dubara try karo.",
    retryBtn: "Dubara Try Karo",
    hearStep: "Play",
    resumeVoice: "Resume",
    stopVoice: "Pause",
    tapToHear: "Tap to Play",
    voiceOn: "Voice On",
    voiceOff: "Muted",
    autoOn: "Auto",
    autoOff: "Manual",
    focusBtn: "Focus",
    overviewBtn: "Overview",
    finishLessonBtn: "Finish",
    howHappened: "Baby steps dekho",
    hideBreakdown: "Baby steps band karo",
    toQuizBtn: "Check & Recap",
    finalAnsBadge: "FINAL ANSWER",
    diagramFail: "Diagram load nahi hua.",
    correctPrefix: "Bilkul sahi! ",
    wrongPrefix: "Poora sahi nahi — ",
    answerLabel: "Final Answer: ",
    coreDefLabel: "Core Concept / Strategy",
    keyFormulasLabel: "Key Formulas",
    memoryTrickLabel: "Memory Trick",
    mistakesLabel: "Common Mistakes",
    boardTipLabel: "Full-Marks Exam Tip",
    conceptNotesLabel: "Detailed Step Notes",
    exampleTag: "Solved Example",
    quizTag: "Check Question",
  },
  hindi: {
    historyBtn: "हिस्ट्री",
    notesBtn: "नोट्स",
    mistakeBtn: "मिस्टेक्स",
    practiceTestBtn: "टेस्ट दें",
    timetableBtn: "टाइमटेबल",
    newTopicBtn: "नया",
    scanPhotoBtn: "फोटो स्कैन",
    micBtn: "बोलकर पूछें",
    webSearchAction: "वेब खोजें",
    webSearching: "इंटरनेट पर ताज़ा जानकारी खोज रहे हैं...",
    webBadge: "लाइव वेब उत्तर",
    webSources: "सत्यापित स्रोत",
    webConvertLesson: "पूरा लेसन पढ़ाएं",
    webPlaceholder:
      "ताज़ा CBSE/NCERT अपडेट, परीक्षा तारीख या वेब जानकारी पूछें...",
    listeningPlaceholder: "सुन रहा हूँ...",
    aiDisclaimer:
      "Crackly AI है और इससे गलती हो सकती है। ज़रूरी उत्तर NCERT से जांच लें।",
    webDisclaimer:
      "Crackly एक AI ट्यूटर है और इससे गलतियाँ हो सकती हैं। ज़रूरी सूत्र, अंतिम उत्तर और परीक्षा अपडेट अपनी NCERT किताब या आधिकारिक वेबसाइट (cbse.gov.in, ncert.nic.in, nta.ac.in) से ज़रूर जांच लें।",
    notebookTitle: "रिवीज़न नोट्स",
    tabNotes: "पूरे नोट्स",
    tabExam: "परीक्षा तैयारी",
    tabTerms: "मुख्य शब्द",
    notebookEmpty: "कोई भी विषय या प्रश्न पूछें, नोट्स यहाँ मिलेंगे।",
    savePdf: "PDF सेव / प्रिंट करें",
    copy: "कॉपी",
    copied: "कॉपी हुआ",
    copiedToast: "रिवीज़न नोट्स कॉपी हो गए!",
    copyFailToast: "कॉपी नहीं हो पाया।",
    openedSavedToast: "सेव्ड हिस्ट्री से खुल गया।",
    pinnedToast: "स्टार हिस्ट्री में पिन किया गया।",
    unpinnedToast: "स्टार हटाया गया।",
    deletedToast: "हिस्ट्री से हटाया गया।",
    clearedToast: "अन-स्टार हिस्ट्री साफ की गई।",
    heroTitle: "हर कॉन्सेप्ट को विज़ुअली और स्टेप-बाय-स्टेप समझें",
    recentHeading: "हाल की पढ़ाई",
    cancel: "रद्द करें",
    errorTitle: "लोड नहीं हो पाया",
    loadFailFallback: "कृपया एक बार फिर से कोशिश करें।",
    serverConnError: "सर्वर से संपर्क नहीं हो पाया।",
    inputPlaceholder: "विषय या प्रश्न लिखें...",
    teachBtn: "क्लास शुरू करें",
    askDoubtBtn: "Ask AI",
    doubtFail: "डाउट का उत्तर नहीं मिल पाया। फिर प्रयास करें।",
    retryBtn: "फिर से कोशिश करें",
    hearStep: "सुनें",
    resumeVoice: "जारी रखें",
    stopVoice: "रोकें",
    tapToHear: "सुनें",
    voiceOn: "आवाज़ चालू",
    voiceOff: "बंद",
    autoOn: "ऑटो",
    autoOff: "मैनुअल",
    focusBtn: "फोकस",
    overviewBtn: "ओवरव्यू",
    finishLessonBtn: "समाप्त",
    howHappened: "छोटे स्टेप्स देखें",
    hideBreakdown: "बंद करें",
    toQuizBtn: "चेक और रीकैप",
    finalAnsBadge: "अंतिम उत्तर",
    diagramFail: "डायग्राम लोड नहीं हुआ।",
    correctPrefix: "बिल्कुल सही! ",
    wrongPrefix: "पूरा सही नहीं — ",
    answerLabel: "अंतिम उत्तर: ",
    coreDefLabel: "मुख्य सिद्धांत / रणनीति",
    keyFormulasLabel: "प्रमुख सूत्र",
    memoryTrickLabel: "याद रखने की ट्रिक",
    mistakesLabel: "सामान्य गलतियाँ",
    boardTipLabel: "परीक्षा टिप",
    conceptNotesLabel: "विस्तृत नोट्स",
    exampleTag: "हल उदाहरण",
    quizTag: "चेक प्रश्न",
  },
};

function getTeacherLabel(id: TeacherId, lang: LanguageMode): string {
  if (lang === "hindi") return id === "aarav" ? "आरव सर" : "अनन्या मैम";
  return id === "aarav" ? "Aarav Sir" : "Ananya Ma'am";
}

function normalizeTopicKey(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, " ");
}

function subjectsMatch(
  a: string | null | undefined,
  b: string | null | undefined
): boolean {
  const na = normalizeNcertSubject(a);
  const nb = normalizeNcertSubject(b);
  if (!na || na === "general" || !nb || nb === "general") return true;
  return na === nb;
}

/**
 * R03: Explicit language instruction in user prompt takes precedence and syncs UI + narration + notes.
 */
function extractExplicitLanguageFromPrompt(raw: string): LanguageMode | null {
  const text = raw.trim();
  if (!text) return null;

  if (
    /\b(?:in\s+hinglish|hinglish\s+(?:mein|me|language)|explain\s+in\s+hinglish|teach\s+in\s+hinglish)\b/i.test(
      text
    )
  ) {
    return "hinglish";
  }
  if (
    /\b(?:in\s+(?:pure\s+|simple\s+|clear\s+)?hindi|hindi\s+(?:mein|me|language)|explain\s+in\s+hindi|teach\s+in\s+hindi|devanagari)\b/i.test(
      text
    ) ||
    /हिं?दी\s*में/.test(text)
  ) {
    return "hindi";
  }
  if (
    /\b(?:in\s+(?:simple\s+|clear\s+|pure\s+)?english|english\s+(?:mein|me|only|language)|explain\s+in\s+english|teach\s+in\s+english|strictly\s+english)\b/i.test(
      text
    )
  ) {
    return "english";
  }
  return null;
}

/**
 * Q06: Resolve explicit class intent from the user prompt before falling back to store/10.
 */
function extractExplicitClassFromPrompt(raw: string): number | null {
  const text = raw.trim();
  if (!text) return null;

  const patterns = [
    /\b(?:class|grade|std\.?|standard|kaksha)\s*[-:]?\s*(1[0-2]|[1-9])(?:st|nd|rd|th)?\b/i,
    /कक्षा\s*[-:]?\s*(1[0-2]|[1-9])\b/i,
    /\b(1[0-2]|[1-9])(?:st|nd|rd|th)\s+(?:class|grade|std\.?|board|cbse|ncert|physics|chemistry|biology|maths?|mathematics|science|economics|accountancy|history|geography|english|hindi|evs)\b/i,
  ];

  for (const re of patterns) {
    const m = re.exec(text);
    if (m) {
      const parsed = Number(m[1]);
      if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 12) {
        return parsed;
      }
    }
  }

  return null;
}

/**
 * Q06: Resolve explicit subject prefix or class+subject declaration (e.g., "Class 12 Physics: ...").
 */
function extractExplicitSubjectFromPrompt(raw: string): string | null {
  const text = raw.trim();
  if (!text) return null;

  const subjectAliases: Array<[RegExp, string]> = [
    [/\bphysics\b/i, "Physics"],
    [/\bchemistry\b/i, "Chemistry"],
    [/\b(?:biology|zoology|botany)\b/i, "Biology"],
    [/\b(?:mathematics|maths|math)\b/i, "Mathematics"],
    [/\b(?:computer\s+science|cs|python|informatics)\b/i, "Computer Science"],
    [/\b(?:economics|eco)\b/i, "Economics"],
    [/\b(?:accountancy|accounts)\b/i, "Accountancy"],
    [/\bbusiness\s+studies\b/i, "Business Studies"],
    [/\bgeography\b/i, "Geography"],
    [/\bhistory\b/i, "History"],
    [/\b(?:civics|political\s+science)\b/i, "Political Science"],
    [/\b(?:evs|environmental\s+studies)\b/i, "EVS"],
    [/\bscience\b/i, "Science"],
    [/\benglish\b/i, "English"],
    [/\bhindi\b/i, "Hindi"],
  ];

  const lead = text.slice(0, 64);
  const hasExplicitHeaderCue =
    /\b(?:class|grade|std\.?|kaksha)\s*(?:1[0-2]|[1-9])\b|^\s*[A-Za-z ]{3,22}:/i.test(
      lead
    );

  if (hasExplicitHeaderCue) {
    for (const [re, canonical] of subjectAliases) {
      if (re.test(lead)) return canonical;
    }
  }

  return null;
}

function looksLikeLiveWebQuery(raw: string): boolean {
  const text = raw.trim();
  if (!text) return false;
  return /\b(latest|current\s+affairs?|today'?s?|aaj\s+ka|2026|2027|2028|date\s*sheet|datesheet|admit\s*card|result\s+date|exam\s+date|deleted\s+syllabus|rationali[sz]ed\s+syllabus|new\s+syllabus|official\s+(?:circular|notice|notification|website)|cbse\s+(?:update|news|sample\s+paper|circular|pattern)|nta\s+(?:update|notice|exam)|jee\s+(?:main|advanced)\s+202[6-8]|neet\s+202[6-8]|cuet\s+202[6-8]|cutoff|cut-off|rank\s+predictor|search\s+(?:online|web|google)|browse\s+web|google\s+karo)\b/i.test(
    text
  );
}

function shouldUseValidatedFullMathSolve(
  topic: string,
  subject: string
): boolean {
  const isMathSubject =
    /\b(math|maths|mathematics|calculus|algebra|geometry|trigonometry)\b/i.test(
      subject
    );
  const hasMathExpression =
    /\\int|∫|\\frac|\\sum|\\lim|=|x\^2|x\^3|y\^2|²|³/.test(topic);
  const hasSolveCue =
    /\b(solve|evaluate|find\s+(?:all|the|karo)|nikal(?:o|ein|na)|gyat\s+karo|hal\s+karo|satisfying|roots|integrate|differentiate|calculate|exact\s+value|maximi[sz]e|minimi[sz]e|maximum|minimum|tangent|normal|area\s+of\s+triangle|inscribed|kitna\s+hoga|kab\s+hoga)\b/i.test(
      topic
    );
  return (
    (hasMathExpression && hasSolveCue) ||
    (isMathSubject && /\\int|∫/.test(topic))
  );
}

function needsAutoVisualDiagram(
  topic: string,
  title?: string | null
): boolean {
  const combined = `${topic} ${title ?? ""}`;
  return (
    /\b(ray\s+diagram|convex\s+lens|concave\s+lens|capacitor|capacitors|resistor|resistors|circuit|in\s+parallel|in\s+series|projectile|draw\s+a|labelled\s+diagram|labeled\s+diagram|parabola|semicircle|inscribed\s+rectangle|inscribed\s+triangle|right\s+circular\s+cylinder|cylinder|cone|ellipse|skew\s+lines|shortest\s+distance|water\s+cycle|carbon\s+cycle|nitrogen\s+cycle|plant\s+cell|animal\s+cell|cell\s*[—–-]\s*structure|cell\s+structure|parts\s+of\s+(?:a\s+)?(?:flowering\s+)?plant|getting\s+to\s+know\s+plants|roots?,?\s+stems?,?\s+leaves?|place\s+value|tens\s+and\s+ones|regrouping|regroup|base[-\s]?ten\s+blocks?)\b/i.test(
      combined
    ) ||
    (/\b(apples?|oranges?|balls?|stars?|candies?|mangoes?|marbles?)\b/i.test(
      combined
    ) &&
      /\b(add|addition|plus|count|pictures?|subtract|minus|take\s+away)\b|[+−-]/i.test(
        combined
      )) ||
    (/\bpressure\b/i.test(combined) &&
      /\b(force|contact\s+area|knife|sharp|blunt|pascal|block|table|thrust)\b/i.test(
        combined
      ) &&
      !/\b(osmotic|vapour|vapor|blood\s+pressure|atmospheric|barometer)\b/i.test(
        combined
      ))
  );
}

function sanitizeCaptionText(raw: string, lang: LanguageMode): string {
  if (!raw || !raw.trim()) return "";
  const trimmed = raw.trim();

  const hasBlockMath =
    /\$\$|\\\[|\\begin\{(?:vmatrix|bmatrix|pmatrix|matrix|Bmatrix|Vmatrix|cases|aligned|align\*?|array)\}|\\\\/.test(
      trimmed
    );

  if (!hasBlockMath) return trimmed;

  const cleaned = trimmed
    .replace(
      /\$\$[\s\S]*?\\begin\{(?:vmatrix|bmatrix|pmatrix|matrix|Bmatrix|Vmatrix)\}[\s\S]*?\$\$/gi,
      " determinant "
    )
    .replace(
      /\\begin\{(?:vmatrix|bmatrix|pmatrix|matrix|Bmatrix|Vmatrix)\}[\s\S]*?\\end\{(?:vmatrix|bmatrix|pmatrix|matrix|Bmatrix|Vmatrix)\}/gi,
      " determinant "
    )
    .replace(/\$\$[\s\S]*?\$\$/g, (block) => {
      const spoken = verbalizeMathForTts(block, lang);
      return spoken ? ` ${spoken} ` : " ";
    })
    .replace(/\\\[[\s\S]*?\\\]/g, (block) => {
      const spoken = verbalizeMathForTts(block, lang);
      return spoken ? ` ${spoken} ` : " ";
    })
    .replace(/\\begin\{[a-z*]+\}|\\end\{[a-z*]+\}/gi, " ")
    .replace(/\\\\/g, ", ")
    .replace(/\s+/g, " ")
    .trim();

  return cleaned || verbalizeMathForTts(trimmed, lang);
}

function formatSidebarSubtopicLabel(
  label: string | null | undefined,
  fallbackText: string
): string {
  const source = (label?.trim() || fallbackText.trim() || "").replace(
    /\s+/g,
    " "
  );
  if (!source) return "Step point";

  const hasMatrixOrBlock =
    /\$\$|\\\[|\\begin\{(?:vmatrix|bmatrix|pmatrix|matrix|Bmatrix|Vmatrix|cases|aligned|align\*?|array)\}|\\\\/.test(
      source
    );

  if (!hasMatrixOrBlock && source.length <= 46) {
    const dollarCount = (source.replace(/\\\$/g, "").match(/\$/g) ?? []).length;
    if (dollarCount % 2 === 0) return source;
  }

  const plain = source
    .replace(
      /\$\$[\s\S]*?\\begin\{(?:vmatrix|bmatrix|pmatrix|matrix|Bmatrix|Vmatrix)\}[\s\S]*?\$\$/gi,
      "Determinant"
    )
    .replace(
      /\\begin\{(?:vmatrix|bmatrix|pmatrix|matrix|Bmatrix|Vmatrix)\}[\s\S]*?\\end\{(?:vmatrix|bmatrix|pmatrix|matrix|Bmatrix|Vmatrix)\}/gi,
      "Determinant"
    )
    .replace(/\$\$?/g, "")
    .replace(/\\\[|\\\]/g, "")
    .replace(/\\begin\{[a-z*]+\}|\\end\{[a-z*]+\}/gi, "")
    .replace(/\\\\/g, " ")
    .replace(/\\vec\{([^{}]+)\}/g, "$1")
    .replace(/\\hat\{([^{}]+)\}/g, "$1")
    .replace(/\\(?:text|mathrm|mathbf)\{([^{}]+)\}/g, "$1")
    .replace(/\\times\b/g, "×")
    .replace(/\\cdot\b/g, "·")
    .replace(/\\(?:frac|dfrac|tfrac)\{([^{}]+)\}\{([^{}]+)\}/g, "($1)/($2)")
    .replace(/\\[a-zA-Z]+/g, " ")
    .replace(/[{}]/g, "")
    .replace(/\s+/g, " ")
    .trim();

  if (!plain) return "Step point";
  return plain.length > 44 ? `${plain.slice(0, 43).trimEnd()}…` : plain;
}

function resolveLessonContractMeta(
  topicQuery: string,
  classLevel: number,
  subject: string,
  language: LanguageMode,
  serverMeta?: LessonContractMeta | null
): LessonContractMeta {
  if (serverMeta) return serverMeta;
  const guard = analyzeProblem({
    prompt: topicQuery,
    classLevel,
    subject,
    language,
  });
  const visual = resolveVisualGate(
    guard.problemSpec,
    guard.initialVerificationStatus
  );
  return {
    problemSpec: guard.problemSpec,
    verificationStatus: guard.initialVerificationStatus,
    singularityRoots: guard.singularityRoots,
    singularityReason: guard.singularityReason,
    validatorWarning: guard.validatorWarning,
    visualGate: visual.gate,
    visualBlockedReason: visual.blockedReason,
  };
}

function applyContractLockToPlan(
  plan: LessonPlan,
  meta: LessonContractMeta
): LessonPlan {
  if (
    meta.verificationStatus === "unbounded_or_ill_posed" &&
    meta.singularityReason
  ) {
    return {
      ...plan,
      finalAnswer: null,
      verificationNote: meta.singularityReason,
      needsDiagram: false,
      examNotes: {
        ...plan.examNotes,
        examAnswer: meta.singularityReason,
      },
    };
  }

  const trimmedFinal = plan.finalAnswer?.trim() ?? "";
  if (trimmedFinal.length > 0 && plan.examNotes.examAnswer !== trimmedFinal) {
    return {
      ...plan,
      finalAnswer: trimmedFinal,
      examNotes: {
        ...plan.examNotes,
        examAnswer: trimmedFinal,
      },
    };
  }

  return plan;
}

function buildCanonicalContractViews(
  record: SavedLessonRecord,
  meta: LessonContractMeta,
  isComplete: boolean
) {
  try {
    const rawMathStatus = String(record.plan.mathVerification?.status ?? "");
    const effectiveStatus: VerificationStatus =
      meta.verificationStatus === "unbounded_or_ill_posed"
        ? "unbounded_or_ill_posed"
        : meta.verificationStatus === "not_applicable"
          ? "not_applicable"
          : rawMathStatus === "verified" || rawMathStatus === "passed"
            ? "verified"
            : "needs_review";

    const steps = record.plan.steps.map((s, idx) => {
      const boardLatex = [
        s.mathLatex ?? "",
        ...(s.beats?.map((b) => b.mathLatex ?? "") ?? []),
      ]
        .map((m) => m.trim())
        .filter(Boolean);

      return {
        stepIndex: Math.max(1, s.stepNumber || idx + 1),
        title: s.boardHeading?.trim() || s.title?.trim() || `Section ${idx + 1}`,
        boardLatex,
        subtitleText:
          s.explanation?.trim() ||
          s.speech?.trim() ||
          s.title?.trim() ||
          "Step summary",
        narrationText:
          s.speech?.trim() ||
          s.explanation?.trim() ||
          s.title?.trim() ||
          "Step narration",
        visualGate: meta.visualGate,
      };
    });

    const isUnbounded = effectiveStatus === "unbounded_or_ill_posed";
    const singularityReason = isUnbounded
      ? meta.singularityReason ||
        "Horizontal tangent or domain singularity causes the expression to diverge."
      : null;

    const lockedAnswerPlain = isUnbounded
      ? singularityReason!
      : record.plan.finalAnswer?.trim() ||
        record.plan.summary?.trim() ||
        record.plan.title;

    const payload = parseCanonicalLessonPayload({
      schemaVersion: 1,
      sessionId: record.id,
      problemSpec: meta.problemSpec,
      steps,
      finalVerdict: {
        status: effectiveStatus,
        lockedAnswerLatex: isUnbounded
          ? null
          : record.plan.finalAnswer?.trim() || null,
        lockedAnswerPlain,
        reasoningSummary:
          record.plan.verificationNote?.trim() ||
          record.plan.summary?.trim() ||
          record.plan.title,
        singularityReason,
        validatorWarning:
          effectiveStatus === "not_applicable" ? null : meta.validatorWarning,
      },
      verificationStatus: effectiveStatus,
      isComplete: Boolean(isComplete && steps.length > 0),
    });

    return {
      payload,
      wrapUp: toWrapUpView(payload),
      pdf: toPdfExportView(payload),
    };
  } catch {
    return null;
  }
}

function FormattedWebAnswer({ text }: { text: string }) {
  const lines = text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  return (
    <div
      className={cn(
        "space-y-2.5 text-[14.5px] leading-relaxed text-[#D4D4D8]",
        MATTE_MATH_SURFACE
      )}
    >
      {lines.map((line, idx) => {
        const bulletMatch = /^[-*•]\s+(.*)$/.exec(line);
        if (bulletMatch) {
          return (
            <div key={idx} className="flex items-start gap-2.5 pl-1">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#818CF8]" />
              <span className="min-w-0 flex-1">
                <MathText text={bulletMatch[1]} />
              </span>
            </div>
          );
        }

        const headingMatch = /^#{1,3}\s+(.*)$/.exec(line);
        if (headingMatch) {
          return (
            <h3
              key={idx}
              className="pt-1 text-base font-semibold tracking-tight text-white"
            >
              <MathText text={headingMatch[1]} />
            </h3>
          );
        }

        return (
          <p key={idx}>
            <MathText text={line} />
          </p>
        );
      })}
    </div>
  );
}

function SubtleWaveform({ active }: { active: boolean }) {
  const bars = [35, 70, 100, 60, 85, 45, 75, 40, 65, 30];
  return (
    <div className="flex h-4 items-center gap-[2.5px]" aria-hidden="true">
      {bars.map((h, i) => (
        <span
          key={i}
          className={cn(
            "w-[2px] rounded-full transition-all duration-300",
            active ? "animate-voice-bar bg-[#818CF8]" : "bg-white/[0.16]"
          )}
          style={{
            height: active ? `${h}%` : `${Math.round(h * 0.38)}%`,
            animationDelay: `${i * 0.08}s`,
          }}
        />
      ))}
    </div>
  );
}

export default function ClassroomPage() {
  const router = useRouter();
  const requestIdRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const webAbortRef = useRef<AbortController | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioCacheRef = useRef<Record<string, string>>({});
  const audioInFlightRef = useRef<Record<string, Promise<string | null>>>({});
  const audioReqIdRef = useRef(0);
  const lastSpokenKeyRef = useRef<string | null>(null);
  const onBeatEndedRef = useRef<() => void>(() => {});
  const autoAdvanceTimerRef = useRef<number | null>(null);
  const promptInputRef = useRef<HTMLTextAreaElement | null>(null);
  const stageScrollRef = useRef<HTMLElement | null>(null);
  const suppressAutoSpeakRef = useRef(false);
  const historyRef = useRef<SavedLessonRecord[]>([]);
  const roadmapsRef = useRef<Record<string, LessonRoadmap>>({});
  const contractMetaRef = useRef<Record<string, LessonContractMeta>>({});
  const stepInFlightRef = useRef<Record<string, Promise<LessonStep | null>>>(
    {}
  );
  const wrapupInFlightRef = useRef<
    Record<string, Promise<LessonWrapup | null>>
  >({});
  const keywordReqIdRef = useRef(0);
  const pendingScanHandledRef = useRef(false);
  const pendingDemoHandledRef = useRef(false);
  const restoredForScopeRef = useRef<string | null>(null);
  const voiceBaseDraftRef = useRef("");
  const voiceTargetRef = useRef<"topic" | "tutor">("topic");
  const askTeacherRef = useRef<
    | ((
        rawTopic: string,
        overrideLang?: LanguageMode,
        forceFresh?: boolean,
        overrideMeta?: { classLevel?: number; subject?: string }
      ) => Promise<void>)
    | null
  >(null);
  const keywordCacheRef = useRef<
    Record<string, { answer: string; quickTip: string | null }>
  >({});

  const [mounted, setMounted] = useState(false);
  const [historyReady, setHistoryReady] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const [notesTab, setNotesTab] = useState<NotesTab>("notes");
  const [mobilePlanOpen, setMobilePlanOpen] = useState(false);
  const [askDrawerOpen, setAskDrawerOpen] = useState(false);
  const [captionExpanded, setCaptionExpanded] = useState(true);
  const [scanOpen, setScanOpen] = useState(false);
  const [testOpen, setTestOpen] = useState(false);
  const [flashcardsOpen, setFlashcardsOpen] = useState(false);
  const [mistakesOpen, setMistakesOpen] = useState(false);
  const [mistakes, setMistakes] = useState<MistakeEntry[]>([]);
  const [timetableOpen, setTimetableOpen] = useState(false);
  const [timetableProgress, setTimetableProgress] = useState({
    total: 0,
    done: 0,
  });
  const [zoomOpen, setZoomOpen] = useState(false);
  const [pricingOpen, setPricingOpen] = useState(false);
  const [pricingReason, setPricingReason] = useState<
    "limit" | "feature" | "upgrade"
  >("upgrade");
  const [pricingFeatureLabel, setPricingFeatureLabel] = useState<
    string | undefined
  >(undefined);
  const [quota, setQuota] = useState<DailyQuotaState>(() =>
    getDailyQuotaState()
  );
  const [dismissedSyllabusId, setDismissedSyllabusId] = useState<string | null>(
    null
  );

  const [draftTopic, setDraftTopic] = useState("");
  const [tutorDraft, setTutorDraft] = useState("");
  const [webSearchMode, setWebSearchMode] = useState(false);
  const [webSearching, setWebSearching] = useState(false);
  const [webResult, setWebResult] = useState<WebSearchResultState | null>(null);
  const [doubtLoadingQ, setDoubtLoadingQ] = useState<string | null>(null);
  const [activeKeyword, setActiveKeyword] =
    useState<KeywordExplanationState | null>(null);

  const [loading, setLoading] = useState(false);
  const [planningPhase, setPlanningPhase] = useState<PlanningPhase>("idle");
  const [planningTopic, setPlanningTopic] = useState("");
  const [planningRoadmap, setPlanningRoadmap] = useState<LessonRoadmap | null>(
    null
  );
  const [roadmapsById, setRoadmapsById] = useState<
    Record<string, LessonRoadmap>
  >({});
  const [contractMetaById, setContractMetaById] = useState<
    Record<string, LessonContractMeta>
  >({});
  const [loadingStepNumber, setLoadingStepNumber] = useState<number | null>(
    null
  );
  const [wrapupLoading, setWrapupLoading] = useState(false);
  const [lastAttemptTopic, setLastAttemptTopic] = useState("");
  const [elapsedSec, setElapsedSec] = useState(0);
  const [errorInfo, setErrorInfo] = useState<string | null>(null);

  const [history, setHistory] = useState<SavedLessonRecord[]>([]);
  const [activeRecordId, setActiveRecordId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<ClassroomViewMode>("board");
  const [activeStepIndex, setActiveStepIndex] = useState(0);
  const [unlockedStepCount, setUnlockedStepCount] = useState(1);
  const [activeBeatIndex, setActiveBeatIndex] = useState(0);
  const [revealedBeatCount, setRevealedBeatCount] = useState(1);
  const [wrapupUnlocked, setWrapupUnlocked] = useState(false);
  const [lessonFinished, setLessonFinished] = useState(false);

  const [deepDetailMode] = useState(false);
  const [expandedBreakdowns, setExpandedBreakdowns] = useState<
    Record<number, boolean>
  >({});

  const [voiceOn, setVoiceOn] = useState(true);
  const [autoAdvance, setAutoAdvance] = useState(true);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [voiceLoading, setVoiceLoading] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [quizAnswers, setQuizAnswers] = useState<Record<number, number>>({});
  const [copied, setCopied] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const {
    selectedClass,
    selectedSubject,
    teacherId,
    language,
    examMode,
    setSelectedClass,
    setSelectedSubject,
    setTeacherId,
    setLanguage,
  } = useAppStore();

  useEffect(() => {
    historyRef.current = history;
  }, [history]);

  useEffect(() => {
    roadmapsRef.current = roadmapsById;
  }, [roadmapsById]);

  useEffect(() => {
    contractMetaRef.current = contractMetaById;
  }, [contractMetaById]);

  useEffect(() => {
    setMounted(true);
    const syncQuota = () => setQuota(getDailyQuotaState());
    syncQuota();
    window.addEventListener(QUOTA_UPDATED_EVENT, syncQuota);
    window.addEventListener("storage", syncQuota);
    return () => {
      window.removeEventListener(QUOTA_UPDATED_EVENT, syncQuota);
      window.removeEventListener("storage", syncQuota);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    void loadAllSavedLessons().then((saved) => {
      if (cancelled) return;
      historyRef.current = saved;
      setHistory(saved);
      setHistoryReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!loading && !webSearching) {
      setElapsedSec(0);
      return;
    }
    const id = window.setInterval(() => setElapsedSec((p) => p + 1), 1000);
    return () => window.clearInterval(id);
  }, [loading, webSearching]);

  useEffect(() => {
    if (stageScrollRef.current) {
      stageScrollRef.current.scrollTo({ top: 0, behavior: "instant" });
    }
  }, [activeStepIndex, wrapupUnlocked, activeRecordId]);

  const activeLang: LanguageMode = mounted ? language : "hinglish";
  const ui = UI_COPY[activeLang];
  const activeClass = mounted ? (selectedClass ?? 10) : 10;
  const displaySubject = mounted ? selectedSubject : null;
  const activeScopeKey = `${activeClass}::${normalizeNcertSubject(displaySubject)}`;

  // R05: Never hide saved lessons behind an empty class/subject filter.
  // Prioritize matching class/subject first while keeping all saved lessons accessible in HistoryDrawer.
  const orderedHistory = useMemo(() => {
    return [...history].sort((a, b) => {
      const aInScope =
        a.plan.classLevel === activeClass &&
        subjectsMatch(a.plan.subject, displaySubject)
          ? 1
          : 0;
      const bInScope =
        b.plan.classLevel === activeClass &&
        subjectsMatch(b.plan.subject, displaySubject)
          ? 1
          : 0;
      if (aInScope !== bInScope) return bInScope - aInScope;
      return (b.updatedAt ?? b.createdAt ?? 0) - (a.updatedAt ?? a.createdAt ?? 0);
    });
  }, [history, activeClass, displaySubject]);

  const recentSessions = useMemo(() => {
    const inScope = history.filter(
      (item) =>
        item.plan.classLevel === activeClass &&
        subjectsMatch(item.plan.subject, displaySubject)
    );
    return inScope.length > 0 ? inScope : orderedHistory;
  }, [history, orderedHistory, activeClass, displaySubject]);

  useEffect(() => {
    if (!mounted) return;
    setMistakes(loadMistakes(activeClass));
    setTimetableProgress(getTodayTimetableProgress(activeClass));
  }, [mounted, activeClass]);

  const teacher = TEACHERS.find((t) => t.id === teacherId) ?? TEACHERS[0];
  const suggestions = getClassAwareQuickTopics(
    activeClass,
    displaySubject ?? "General"
  );

  const rawActiveRecord =
    history.find((item) => item.id === activeRecordId) ?? null;

  const activeContractMeta = useMemo<LessonContractMeta | null>(() => {
    if (!rawActiveRecord) return null;
    const cached = contractMetaById[rawActiveRecord.id];
    return resolveLessonContractMeta(
      rawActiveRecord.topicQuery,
      rawActiveRecord.plan.classLevel,
      rawActiveRecord.plan.subject,
      rawActiveRecord.language,
      cached
    );
  }, [rawActiveRecord, contractMetaById]);

  const activeRecord = useMemo<SavedLessonRecord | null>(() => {
    if (!rawActiveRecord || !activeContractMeta) return rawActiveRecord;
    const lockedPlan = applyContractLockToPlan(
      rawActiveRecord.plan,
      activeContractMeta
    );
    if (lockedPlan === rawActiveRecord.plan) return rawActiveRecord;
    return {
      ...rawActiveRecord,
      plan: lockedPlan,
    };
  }, [rawActiveRecord, activeContractMeta]);

  const activePlan = activeRecord?.plan ?? null;
  const activeRoadmap = activeRecordId
    ? (roadmapsById[activeRecordId] ?? null)
    : null;

  const canonicalViews = useMemo(() => {
    if (!activeRecord || !activeContractMeta) return null;
    return buildCanonicalContractViews(
      activeRecord,
      activeContractMeta,
      lessonFinished
    );
  }, [activeRecord, activeContractMeta, lessonFinished]);

  const totalPlannedSteps = useMemo(() => {
    if (!activePlan) return 0;
    return Math.max(activePlan.steps.length, activeRoadmap?.steps.length ?? 0);
  }, [activePlan, activeRoadmap]);

  const activeSpokenStep = useMemo(() => {
    if (!activePlan || wrapupUnlocked) return null;
    return activePlan.steps[activeStepIndex] ?? activePlan.steps[0] ?? null;
  }, [activePlan, activeStepIndex, wrapupUnlocked]);

  const activeStepBeats = useMemo(() => {
    if (!activeSpokenStep || !activeRecord) return [];
    return getStepBeats(activeSpokenStep, activeRecord.language);
  }, [activeSpokenStep, activeRecord]);

  const activeBeat = activeStepBeats[activeBeatIndex] ?? null;
  const activeBeatId = activeBeat?.beatId ?? null;
  const activeRecordLang = activeRecord?.language ?? activeLang;

  const practiceKeyConcepts = useMemo(() => {
    if (!activePlan) return [];
    const items = [
      ...activePlan.steps.map((s) => s.title),
      ...activePlan.keyTerms.map((k) => k.term),
    ]
      .map((s) => s.trim())
      .filter(Boolean);
    return Array.from(new Set(items)).slice(0, 10);
  }, [activePlan]);

  const estimatedDurationLabel = useMemo(() => {
    if (activeRoadmap?.estimatedMinutes) {
      const m = activeRoadmap.estimatedMinutes;
      return `~${Number.isInteger(m) ? m : m.toFixed(1)}m`;
    }
    if (activePlan?.estimatedMinutes) {
      const m = activePlan.estimatedMinutes;
      return `~${Number.isInteger(m) ? m : m.toFixed(1)}m`;
    }
    if (!activePlan || activePlan.steps.length === 0) return null;
    const totalWords = activePlan.steps.reduce((sum, s) => {
      const spoken =
        activeRecordLang === "hinglish" ? s.voiceScript || s.speech : s.speech;
      return sum + spoken.trim().split(/\s+/).filter(Boolean).length;
    }, 0);
    const estMin = Math.max(1.5, Math.min(8, totalWords / 135));
    const rounded = Math.round(estMin * 2) / 2;
    return `~${Number.isInteger(rounded) ? rounded : rounded.toFixed(1)}m`;
  }, [activeRoadmap, activePlan, activeRecordLang]);

  const autoDetectedWebQuery = useMemo(
    () =>
      Boolean(
        !webSearchMode &&
          draftTopic.trim() &&
          looksLikeLiveWebQuery(draftTopic)
      ),
    [webSearchMode, draftTopic]
  );

  const willRunWebSearch = webSearchMode || autoDetectedWebQuery;
  const teacherDisplayName = getTeacherLabel(teacher.id, activeRecordLang);

  const clearAutoAdvance = useCallback(() => {
    if (autoAdvanceTimerRef.current !== null) {
      window.clearTimeout(autoAdvanceTimerRef.current);
      autoAdvanceTimerRef.current = null;
    }
  }, []);

  const stopAudio = useCallback(() => {
    clearAutoAdvance();
    audioReqIdRef.current += 1;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setVoiceLoading(false);
    setIsSpeaking(false);
    setIsPaused(false);
  }, [clearAutoAdvance]);

  const pauseAudio = useCallback(() => {
    clearAutoAdvance();
    let pausedAny = false;
    if (
      audioRef.current &&
      !audioRef.current.paused &&
      !audioRef.current.ended
    ) {
      audioRef.current.pause();
      pausedAny = true;
    } else if (
      typeof window !== "undefined" &&
      "speechSynthesis" in window &&
      window.speechSynthesis.speaking &&
      !window.speechSynthesis.paused
    ) {
      window.speechSynthesis.pause();
      pausedAny = true;
    }
    setIsSpeaking(false);
    setIsPaused(pausedAny);
  }, [clearAutoAdvance]);

  const fetchDiagramForRecord = useCallback(
    async (recordId: string, plan: LessonPlan, topicQuery: string) => {
      setHistory((prev) =>
        prev.map((r) =>
          r.id === recordId
            ? { ...r, diagramLoading: true, diagramError: null }
            : r
        )
      );
      try {
        const res = await fetch("/api/diagram", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            topic: topicQuery,
            subject: plan.subject,
            classLevel: plan.classLevel,
            diagramTitle: plan.diagramTitle,
            diagramSearchQuery: plan.diagramSearchQuery,
            diagramPrompt: plan.diagramPrompt,
            labels: plan.diagramLabels.map((l) => l.name),
          }),
        });
        const data = (await res.json()) as DiagramApiResponse;
        setHistory((prev) =>
          prev.map((r) => {
            if (r.id !== recordId) return r;
            const nextRec: SavedLessonRecord =
              !res.ok || !data.ok
                ? {
                    ...r,
                    diagramLoading: false,
                    diagramError: !data.ok ? data.message : ui.diagramFail,
                  }
                : {
                    ...r,
                    plan: {
                      ...r.plan,
                      needsDiagram: true,
                    },
                    diagramLoading: false,
                    diagramUrl: data.imageDataUrl,
                    diagramError: null,
                    updatedAt: Date.now(),
                  };
            void saveLessonRecord(nextRec);
            return nextRec;
          })
        );
      } catch {
        setHistory((prev) =>
          prev.map((r) =>
            r.id === recordId
              ? { ...r, diagramLoading: false, diagramError: ui.diagramFail }
              : r
          )
        );
      }
    },
    [ui.diagramFail]
  );

  useEffect(() => {
    if (!historyReady || !mounted) return;
    if (restoredForScopeRef.current === activeScopeKey) return;
    restoredForScopeRef.current = activeScopeKey;

    const hasPendingHandoff =
      typeof window !== "undefined" &&
      (Boolean(window.sessionStorage.getItem("crackly:pending_scan_topic")) ||
        Boolean(window.sessionStorage.getItem("crackly:pending_demo_id")));

    if (hasPendingHandoff) return;

    const lastId = getLastActiveLessonId();
    const target = lastId
      ? historyRef.current.find(
          (r) =>
            r.id === lastId &&
            r.plan.classLevel === activeClass &&
            subjectsMatch(r.plan.subject, displaySubject)
        )
      : null;

    if (target) {
      suppressAutoSpeakRef.current = true;
      lastSpokenKeyRef.current = null;
      const clampedStep = Math.min(
        Math.max(0, target.lastStageIndex ?? 0),
        Math.max(0, target.plan.steps.length - 1)
      );
      const stepObj = target.plan.steps[clampedStep];
      const beatsLen = stepObj
        ? getStepBeats(stepObj, target.language).length
        : 1;

      const meta = resolveLessonContractMeta(
        target.topicQuery,
        target.plan.classLevel,
        target.plan.subject,
        target.language,
        contractMetaRef.current[target.id]
      );
      contractMetaRef.current = {
        ...contractMetaRef.current,
        [target.id]: meta,
      };
      setContractMetaById((prev) => ({ ...prev, [target.id]: meta }));

      setActiveRecordId(target.id);
      setActiveStepIndex(clampedStep);
      setUnlockedStepCount(Math.max(1, target.plan.steps.length));
      setActiveBeatIndex(0);
      setRevealedBeatCount(beatsLen);
      setWrapupUnlocked(false);
      setLessonFinished(false);
      setQuizAnswers(target.quizAnswers ?? {});
      setLanguage(target.language);

      const wantsDiagram =
        meta.verificationStatus !== "unbounded_or_ill_posed" &&
        !target.plan.visualSpec &&
        (target.plan.needsDiagram ||
          needsAutoVisualDiagram(target.topicQuery, target.plan.title));

      if (wantsDiagram && !target.diagramUrl && !target.diagramLoading) {
        void fetchDiagramForRecord(target.id, target.plan, target.topicQuery);
      }
    } else {
      lastSpokenKeyRef.current = null;
      setActiveRecordId(null);
      setActiveStepIndex(0);
      setUnlockedStepCount(1);
      setActiveBeatIndex(0);
      setRevealedBeatCount(1);
      setWrapupUnlocked(false);
      setLessonFinished(false);
      setQuizAnswers({});
    }
  }, [
    historyReady,
    mounted,
    activeClass,
    displaySubject,
    activeScopeKey,
    setLanguage,
    fetchDiagramForRecord,
  ]);

  useEffect(() => {
    if (!historyReady || !activeRecordId || !activeRecord) return;
    setLastActiveLessonId(activeRecordId);

    const existing = historyRef.current.find((r) => r.id === activeRecordId);
    if (!existing) return;

    const changed =
      existing.lastStageIndex !== activeStepIndex ||
      existing.lastRevealedCount !== unlockedStepCount ||
      JSON.stringify(existing.quizAnswers ?? {}) !==
        JSON.stringify(quizAnswers);

    if (!changed) return;

    const updated: SavedLessonRecord = {
      ...existing,
      lastStageIndex: activeStepIndex,
      lastRevealedCount: unlockedStepCount,
      quizAnswers,
      updatedAt: Date.now(),
    };
    setHistory((prev) =>
      prev.map((r) => (r.id === activeRecordId ? updated : r))
    );
    void saveLessonRecord(updated);
  }, [
    historyReady,
    activeRecordId,
    activeRecord,
    activeStepIndex,
    unlockedStepCount,
    quizAnswers,
  ]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2800);
    return () => window.clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (audioRef.current) audioRef.current.playbackRate = playbackRate;
  }, [playbackRate]);

  useEffect(() => {
    clearAutoAdvance();
    setActiveKeyword(null);
    setMobilePlanOpen(false);
    keywordReqIdRef.current += 1;
  }, [activeStepIndex, activeRecordId, clearAutoAdvance]);

  const mic = useVoiceInput({
    language: activeLang,
    onInterim: (spoken) => {
      const base = voiceBaseDraftRef.current;
      const merged = base ? `${base} ${spoken}` : spoken;
      if (voiceTargetRef.current === "tutor") setTutorDraft(merged);
      else setDraftTopic(merged);
    },
    onFinal: (spoken) => {
      const base = voiceBaseDraftRef.current;
      const merged = base ? `${base} ${spoken}` : spoken;
      if (voiceTargetRef.current === "tutor") {
        setTutorDraft(merged);
      } else {
        setDraftTopic(merged);
        window.setTimeout(() => promptInputRef.current?.focus(), 40);
      }
    },
    onError: (msg) => {
      setToast(msg);
    },
  });

  const handleBackNavigation = () => {
    stopAudio();
    mic.stop();
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
    } else {
      router.push("/learn");
    }
  };

  const openPricingModal = useCallback(
    (
      reason: "limit" | "feature" | "upgrade" = "upgrade",
      featureLabel?: string
    ) => {
      stopAudio();
      mic.stop();
      setPricingReason(reason);
      setPricingFeatureLabel(featureLabel);
      setPricingOpen(true);
    },
    [mic, stopAudio]
  );

  const handleToggleMic = (target: "topic" | "tutor") => {
    if (mic.listening) {
      mic.stop();
      return;
    }
    pauseAudio();
    voiceTargetRef.current = target;
    voiceBaseDraftRef.current =
      target === "tutor" ? tutorDraft.trim() : draftTopic.trim();
    mic.start();
  };

  const handleOpenPracticeTest = () => {
    if (!activePlan) return;
    stopAudio();
    mic.stop();
    setTestOpen(true);
  };

  useEffect(() => {
    const cache = audioCacheRef.current;
    return () => {
      abortRef.current?.abort();
      webAbortRef.current?.abort();
      stopAudio();
      Object.values(cache).forEach((url) => URL.revokeObjectURL(url));
    };
  }, [stopAudio]);

  const ensureStepLoaded = useCallback(
    async (
      recordId: string,
      stepNumber: number,
      showIndicator = false
    ): Promise<LessonStep | null> => {
      const existingRec = historyRef.current.find((r) => r.id === recordId);
      const alreadyLoaded = existingRec?.plan.steps[stepNumber - 1];
      if (alreadyLoaded) return alreadyLoaded;

      const roadmap = roadmapsRef.current[recordId];
      if (!existingRec || !roadmap) return null;
      const outline = roadmap.steps[stepNumber - 1];
      if (!outline) return null;

      const flightKey = `${recordId}:s${stepNumber}`;
      const existingPromise = stepInFlightRef.current[flightKey];
      if (existingPromise) {
        if (showIndicator) setLoadingStepNumber(stepNumber);
        const res = await existingPromise;
        if (showIndicator)
          setLoadingStepNumber((cur) => (cur === stepNumber ? null : cur));
        return res;
      }

      if (showIndicator) setLoadingStepNumber(stepNumber);

      const storeNow = useAppStore.getState();
      const lockedClassLevel =
        existingRec.plan.classLevel || roadmap.classLevel;
      const lockedSubject = existingRec.plan.subject || roadmap.subject;

      const promise = (async (): Promise<LessonStep | null> => {
        try {
          const res = await fetch("/api/teach", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              stage: "step",
              topic: existingRec.topicQuery,
              lessonTitle: roadmap.title,
              mode: roadmap.mode,
              classLevel: lockedClassLevel,
              stream: storeNow.selectedStream,
              subject: lockedSubject,
              teacherId: storeNow.teacherId,
              language: existingRec.language,
              examMode: storeNow.examMode,
              pacingTier: roadmap.pacingTier,
              stepNumber,
              totalSteps: roadmap.steps.length,
              stepTitle: outline.title,
              stepGoal: outline.goal,
              previousStepTitles: roadmap.steps
                .slice(0, stepNumber - 1)
                .map((s) => s.title),
              previousStepEquations: existingRec.plan.steps
                .filter((s) => s.stepNumber < stepNumber)
                .flatMap((s) => [
                  s.mathLatex ?? "",
                  ...(s.beats?.map((b) => b.mathLatex ?? "") ?? []),
                ])
                .map((m) => m.trim())
                .filter(Boolean)
                .slice(0, 12),
              diagramLabels: roadmap.diagramLabels.map((l) => l.name),
              diagramFocusHint: outline.diagramFocus ?? null,
            }),
          });

          const data =
            (await res.json()) as WithContractMeta<TeachStepApiResponse>;
          if (!res.ok || !data.ok) return null;

          if (data.contractMeta) {
            const meta = data.contractMeta;
            contractMetaRef.current = {
              ...contractMetaRef.current,
              [recordId]: meta,
            };
            setContractMetaById((prev) => ({ ...prev, [recordId]: meta }));
          }

          const newStep = data.step;
          setHistory((prev) =>
            prev.map((rec) => {
              if (rec.id !== recordId) return rec;
              const mergedSteps = [...rec.plan.steps];
              const existingIdx = mergedSteps.findIndex(
                (s) => s.stepNumber === stepNumber
              );
              if (existingIdx >= 0) mergedSteps[existingIdx] = newStep;
              else mergedSteps.push(newStep);
              mergedSteps.sort((a, b) => a.stepNumber - b.stepNumber);

              const updated: SavedLessonRecord = {
                ...rec,
                updatedAt: Date.now(),
                plan: {
                  ...rec.plan,
                  steps: mergedSteps,
                },
              };
              void saveLessonRecord(updated);
              return updated;
            })
          );
          return newStep;
        } catch {
          return null;
        } finally {
          delete stepInFlightRef.current[flightKey];
        }
      })();

      stepInFlightRef.current[flightKey] = promise;
      const result = await promise;
      if (showIndicator) {
        setLoadingStepNumber((cur) => (cur === stepNumber ? null : cur));
      }
      return result;
    },
    []
  );

  const ensureWrapupLoaded = useCallback(
    async (
      recordId: string,
      showIndicator = false
    ): Promise<LessonWrapup | null> => {
      const existingRec = historyRef.current.find((r) => r.id === recordId);
      if (!existingRec) return null;

      const needsMathValidation =
        existingRec.plan.mode === "problem" &&
        (!existingRec.plan.mathVerification ||
          existingRec.plan.mathVerification.status === "validation_pending");

      const hasWrapupAlready =
        !needsMathValidation &&
        existingRec.plan.quickChecks.length > 0 &&
        (existingRec.plan.recapRows?.length ?? 0) > 0;
      if (hasWrapupAlready) return null;

      const existingFlight = wrapupInFlightRef.current[recordId];
      if (existingFlight) {
        if (showIndicator) setWrapupLoading(true);
        const res = await existingFlight;
        if (showIndicator) setWrapupLoading(false);
        return res;
      }

      if (showIndicator) setWrapupLoading(true);

      const storeNow = useAppStore.getState();
      const roadmap = roadmapsRef.current[recordId];

      const promise = (async (): Promise<LessonWrapup | null> => {
        try {
          const latestRec =
            historyRef.current.find((r) => r.id === recordId) ?? existingRec;
          const headings =
            roadmap?.steps.map((s) => s.title) ??
            latestRec.plan.steps.map((s) => s.boardHeading);
          const stepMathLatex = latestRec.plan.steps
            .flatMap((s) => [
              s.mathLatex ?? "",
              ...(s.beats?.map((b) => b.mathLatex ?? "") ?? []),
            ])
            .map((m) => m.trim())
            .filter(Boolean);

          const res = await fetch("/api/teach", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              stage: "wrapup",
              topic: latestRec.topicQuery,
              lessonTitle: latestRec.plan.title,
              mode: latestRec.plan.mode,
              classLevel: latestRec.plan.classLevel,
              subject: latestRec.plan.subject,
              teacherId: storeNow.teacherId,
              language: latestRec.language,
              examMode: storeNow.examMode,
              stepHeadings: headings,
              stepMathLatex,
              finalAnswer: latestRec.plan.finalAnswer ?? null,
            }),
          });

          const data =
            (await res.json()) as WithContractMeta<TeachWrapupApiResponse>;
          if (!res.ok || !data.ok) return null;

          const resolvedMeta = resolveLessonContractMeta(
            latestRec.topicQuery,
            latestRec.plan.classLevel,
            latestRec.plan.subject,
            latestRec.language,
            data.contractMeta ?? contractMetaRef.current[recordId]
          );

          contractMetaRef.current = {
            ...contractMetaRef.current,
            [recordId]: resolvedMeta,
          };
          setContractMetaById((prev) => ({
            ...prev,
            [recordId]: resolvedMeta,
          }));

          const w = data.wrapup;
          setHistory((prev) =>
            prev.map((rec) => {
              if (rec.id !== recordId) return rec;
              const mergedPlan: LessonPlan = {
                ...rec.plan,
                finalAnswer: w.finalAnswer ?? rec.plan.finalAnswer,
                verificationNote:
                  w.verificationNote ?? rec.plan.verificationNote,
                mathVerification:
                  w.mathVerification ?? rec.plan.mathVerification ?? null,
                workedExample: w.workedExample ?? rec.plan.workedExample,
                examNotes: w.examNotes,
                keyTerms:
                  w.keyTerms.length > 0 ? w.keyTerms : rec.plan.keyTerms,
                quickChecks:
                  w.quickChecks.length > 0
                    ? w.quickChecks
                    : rec.plan.quickChecks,
                recapRows:
                  w.recapRows.length > 0 ? w.recapRows : rec.plan.recapRows,
                nextTopicSuggestion:
                  w.nextTopicSuggestion ?? rec.plan.nextTopicSuggestion,
              };

              const lockedPlan = applyContractLockToPlan(
                mergedPlan,
                resolvedMeta
              );

              const updated: SavedLessonRecord = {
                ...rec,
                updatedAt: Date.now(),
                plan: lockedPlan,
              };
              void saveLessonRecord(updated);
              return updated;
            })
          );
          return w;
        } catch {
          return null;
        } finally {
          delete wrapupInFlightRef.current[recordId];
        }
      })();

      wrapupInFlightRef.current[recordId] = promise;
      const result = await promise;
      if (showIndicator) setWrapupLoading(false);
      return result;
    },
    []
  );

  const fetchAudioBlobUrl = useCallback(
    async (
      text: string,
      cacheKey: string,
      langForVoice: LanguageMode
    ): Promise<string | null> => {
      const existingUrl = audioCacheRef.current[cacheKey];
      if (existingUrl) return existingUrl;

      const inflight = audioInFlightRef.current[cacheKey];
      if (inflight) return inflight;

      const promise = (async (): Promise<string | null> => {
        try {
          const outcome = await runDecoupledSpeechTask<string | null>(
            async (signal) => {
              const res = await fetch("/api/speak", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                signal,
                body: JSON.stringify({
                  text,
                  teacherId,
                  language: langForVoice,
                }),
              });
              if (!res.ok) return null;
              const blob = await res.blob();
              if (signal.aborted) return null;
              if (!audioCacheRef.current[cacheKey]) {
                audioCacheRef.current[cacheKey] = URL.createObjectURL(blob);
              }
              return audioCacheRef.current[cacheKey];
            },
            TTS_FETCH_TIMEOUT_MS
          );

          return outcome.ok ? outcome.value : null;
        } catch {
          return null;
        } finally {
          delete audioInFlightRef.current[cacheKey];
        }
      })();

      audioInFlightRef.current[cacheKey] = promise;
      return promise;
    },
    [teacherId]
  );

  const navigateToStep = useCallback(
    async (targetIdx: number, beatIdx = 0, autoPlay = true) => {
      if (!activeRecordId) return;
      clearAutoAdvance();

      const total = Math.max(
        activePlan?.steps.length ?? 0,
        activeRoadmap?.steps.length ?? 0
      );
      if (targetIdx < 0 || targetIdx >= total) return;

      const loaded = await ensureStepLoaded(activeRecordId, targetIdx + 1, true);
      if (!loaded) {
        setToast(`Section ${targetIdx + 1} load nahi ho paaya. Dubara try karo.`);
        return;
      }

      if (!autoPlay) suppressAutoSpeakRef.current = true;
      lastSpokenKeyRef.current = null;
      setWrapupUnlocked(false);
      setMobilePlanOpen(false);
      setUnlockedStepCount((prev) => Math.max(prev, targetIdx + 1));
      setActiveStepIndex(targetIdx);
      setActiveBeatIndex(beatIdx);
      setRevealedBeatCount(Math.max(1, beatIdx + 1));
    },
    [
      activeRecordId,
      activePlan?.steps.length,
      activeRoadmap?.steps.length,
      clearAutoAdvance,
      ensureStepLoaded,
    ]
  );

  const openWrapupSection = useCallback(() => {
    clearAutoAdvance();
    stopAudio();
    lastSpokenKeyRef.current = null;
    setWrapupUnlocked(true);
    setMobilePlanOpen(false);

    if (!activeRecordId) {
      setLessonFinished(true);
      return;
    }

    setUnlockedStepCount((prev) => Math.max(prev, totalPlannedSteps));

    void (async () => {
      const wrapup = await ensureWrapupLoaded(activeRecordId, true);
      const latestRec = historyRef.current.find((r) => r.id === activeRecordId);
      if (!latestRec) {
        setLessonFinished(false);
        return;
      }

      const meta = resolveLessonContractMeta(
        latestRec.topicQuery,
        latestRec.plan.classLevel,
        latestRec.plan.subject,
        latestRec.language,
        contractMetaRef.current[activeRecordId]
      );

      if (meta.verificationStatus === "unbounded_or_ill_posed") {
        setLessonFinished(true);
        return;
      }

      if (meta.verificationStatus === "not_applicable") {
        setLessonFinished(true);
        return;
      }

      const isProblemLesson = latestRec.plan.mode === "problem";
      const finalAnswer =
        wrapup?.finalAnswer ?? latestRec.plan.finalAnswer ?? null;
      const verificationStatus =
        wrapup?.mathVerification?.status ??
        latestRec.plan.mathVerification?.status ??
        null;

      if (!isProblemLesson) {
        setLessonFinished(true);
        return;
      }

      if (verificationStatus === "failed_validation") {
        setLessonFinished(false);
        setToast(
          "Final mathematical validation flagged an inconsistency — please review the derivation before completing."
        );
        return;
      }

      if (finalAnswer && verificationStatus !== "validation_pending") {
        setLessonFinished(true);
      } else {
        setLessonFinished(false);
      }
    })();
  }, [
    clearAutoAdvance,
    stopAudio,
    activeRecordId,
    totalPlannedSteps,
    ensureWrapupLoaded,
  ]);

  const handleBeatFinished = useCallback(() => {
    if (!autoAdvance || !activePlan || wrapupUnlocked) return;

    clearAutoAdvance();

    if (activeBeatIndex + 1 < activeStepBeats.length) {
      autoAdvanceTimerRef.current = window.setTimeout(() => {
        const nextBeat = activeBeatIndex + 1;
        setActiveBeatIndex(nextBeat);
        setRevealedBeatCount((prev) => Math.max(prev, nextBeat + 1));
      }, BEAT_GAP_MS);
      return;
    }

    if (activeStepIndex + 1 < totalPlannedSteps) {
      autoAdvanceTimerRef.current = window.setTimeout(() => {
        void navigateToStep(activeStepIndex + 1, 0, true);
      }, STEP_GAP_MS);
      return;
    }

    autoAdvanceTimerRef.current = window.setTimeout(() => {
      openWrapupSection();
    }, WRAPUP_GAP_MS);
  }, [
    autoAdvance,
    activePlan,
    wrapupUnlocked,
    clearAutoAdvance,
    activeBeatIndex,
    activeStepBeats.length,
    activeStepIndex,
    totalPlannedSteps,
    navigateToStep,
    openWrapupSection,
  ]);

  useEffect(() => {
    onBeatEndedRef.current = handleBeatFinished;
  }, [handleBeatFinished]);

  const playBrowserFallback = useCallback(
    (text: string, langForVoice: LanguageMode, onDone?: () => void) => {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        onDone?.();
        return;
      }
      window.speechSynthesis.cancel();
      const policy = getVoiceLocalePolicy(langForVoice);
      const spokenText = verbalizeMathForTts(text, langForVoice);
      if (!spokenText) {
        onDone?.();
        return;
      }

      const utterance = new SpeechSynthesisUtterance(spokenText);
      const voices = window.speechSynthesis.getVoices();
      const preferHindi =
        langForVoice === "hindi" || langForVoice === "hinglish";
      const preferred =
        voices.find((v) =>
          preferHindi
            ? v.lang.toLowerCase().startsWith("hi")
            : v.lang.toLowerCase() === policy.primaryBcp47.toLowerCase()
        ) ??
        voices.find((v) =>
          policy.fallbackBcp47.some((loc) =>
            v.lang.toLowerCase().startsWith(loc.split("-")[0].toLowerCase())
          )
        ) ??
        voices[0];
      if (preferred) utterance.voice = preferred;
      utterance.lang = preferHindi ? "hi-IN" : policy.primaryBcp47;
      utterance.rate = playbackRate * policy.defaultRate;
      utterance.onstart = () => {
        setIsSpeaking(true);
        setIsPaused(false);
        setAutoplayBlocked(false);
      };
      utterance.onend = () => {
        setIsSpeaking(false);
        setIsPaused(false);
        onDone?.();
      };
      utterance.onerror = () => {
        setIsSpeaking(false);
        setIsPaused(false);
        onDone?.();
      };
      window.speechSynthesis.speak(utterance);
    },
    [playbackRate]
  );

  const speakText = useCallback(
    async (
      text: string,
      cacheKey: string,
      langForVoice: LanguageMode,
      onDone?: () => void
    ) => {
      stopAudio();
      const myAudioId = audioReqIdRef.current;
      setAutoplayBlocked(false);

      const playBlobUrl = async (url: string) => {
        if (myAudioId !== audioReqIdRef.current) return;
        const audio = audioRef.current ?? new Audio();
        audioRef.current = audio;
        audio.src = url;
        audio.playbackRate = playbackRate;
        audio.onplay = () => {
          setIsSpeaking(true);
          setIsPaused(false);
        };
        audio.onpause = () => {
          setIsSpeaking(false);
        };
        audio.onended = () => {
          setIsSpeaking(false);
          setIsPaused(false);
          if (myAudioId === audioReqIdRef.current) onDone?.();
        };
        audio.onerror = () => {
          setIsSpeaking(false);
          setIsPaused(false);
          if (myAudioId === audioReqIdRef.current) {
            playBrowserFallback(text, langForVoice, onDone);
          }
        };
        try {
          await audio.play();
        } catch {
          setIsSpeaking(false);
          setAutoplayBlocked(true);
        }
      };

      const cached = audioCacheRef.current[cacheKey];
      if (cached) {
        await playBlobUrl(cached);
        return;
      }

      setVoiceLoading(true);
      const blobUrl = await fetchAudioBlobUrl(text, cacheKey, langForVoice);
      if (myAudioId !== audioReqIdRef.current) return;
      setVoiceLoading(false);
      if (!blobUrl) {
        playBrowserFallback(text, langForVoice, onDone);
        return;
      }
      await playBlobUrl(blobUrl);
    },
    [fetchAudioBlobUrl, playbackRate, playBrowserFallback, stopAudio]
  );

  useEffect(() => {
    if (!activeRecordId || loading || wrapupUnlocked) return;
    if (activeStepIndex + 1 < totalPlannedSteps) {
      void ensureStepLoaded(activeRecordId, activeStepIndex + 2, false);
    } else if (totalPlannedSteps > 0) {
      void ensureWrapupLoaded(activeRecordId, false);
    }
  }, [
    activeRecordId,
    activeStepIndex,
    totalPlannedSteps,
    loading,
    wrapupUnlocked,
    ensureStepLoaded,
    ensureWrapupLoaded,
  ]);

  useEffect(() => {
    const blockedByModal =
      testOpen || flashcardsOpen || mistakesOpen || timetableOpen || pricingOpen;

    if (
      !activeRecordId ||
      !activeBeatId ||
      wrapupUnlocked ||
      loading ||
      webSearching ||
      blockedByModal
    ) {
      if (!activeBeatId || wrapupUnlocked || blockedByModal) {
        stopAudio();
      }
      return;
    }

    const rec = historyRef.current.find((r) => r.id === activeRecordId);
    const stepObj = rec?.plan.steps[activeStepIndex];
    if (!rec || !stepObj) return;

    const beats = getStepBeats(stepObj, rec.language);
    const beat = beats[activeBeatIndex];
    if (!beat) return;

    if (suppressAutoSpeakRef.current) {
      suppressAutoSpeakRef.current = false;
      return;
    }

    const lang = rec.language;
    const speakKey = `${activeRecordId}-${beat.beatId}-${teacherId}-${lang}`;

    const upcomingBeats: Array<{ key: string; script: string }> = [];
    for (let offset = 1; offset <= 2; offset++) {
      const candidate = beats[activeBeatIndex + offset];
      if (candidate) {
        upcomingBeats.push({
          key: `${activeRecordId}-${candidate.beatId}-${teacherId}-${lang}`,
          script:
            lang === "hinglish"
              ? candidate.voiceScript || candidate.speech
              : candidate.speech,
        });
      }
    }
    if (upcomingBeats.length < 2 && rec.plan.steps[activeStepIndex + 1]) {
      const nextStepObj = rec.plan.steps[activeStepIndex + 1];
      const nextFirstBeat = getStepBeats(nextStepObj, lang)[0];
      if (nextFirstBeat) {
        upcomingBeats.push({
          key: `${activeRecordId}-${nextFirstBeat.beatId}-${teacherId}-${lang}`,
          script:
            lang === "hinglish"
              ? nextFirstBeat.voiceScript || nextFirstBeat.speech
              : nextFirstBeat.speech,
        });
      }
    }

    let cancelled = false;
    if (upcomingBeats.length > 0 && lang === activeLang) {
      void (async () => {
        for (const item of upcomingBeats) {
          if (cancelled) return;
          await fetchAudioBlobUrl(item.script, item.key, lang);
        }
      })();
    }

    if (!voiceOn || lang !== activeLang) return;
    if (lastSpokenKeyRef.current === speakKey) return;

    lastSpokenKeyRef.current = speakKey;
    const scriptToSpeak =
      lang === "hinglish" ? beat.voiceScript || beat.speech : beat.speech;
    void speakText(scriptToSpeak, speakKey, lang, () =>
      onBeatEndedRef.current()
    );

    return () => {
      cancelled = true;
    };
  }, [
    voiceOn,
    activeRecordId,
    activeStepIndex,
    activeBeatIndex,
    activeBeatId,
    wrapupUnlocked,
    teacherId,
    activeLang,
    loading,
    webSearching,
    testOpen,
    flashcardsOpen,
    mistakesOpen,
    timetableOpen,
    pricingOpen,
    fetchAudioBlobUrl,
    speakText,
    stopAudio,
  ]);

  const openSavedRecord = useCallback(
    (rec: SavedLessonRecord, silentVoice = true) => {
      stopAudio();
      suppressAutoSpeakRef.current = silentVoice;
      lastSpokenKeyRef.current = null;
      setTestOpen(false);
      setFlashcardsOpen(false);
      setMistakesOpen(false);
      setTimetableOpen(false);
      setAskDrawerOpen(false);
      setMobilePlanOpen(false);
      setWebResult(null);
      setErrorInfo(null);
      setViewMode("board");
      setLanguage(rec.language);
      setActiveRecordId(rec.id);
      setLastActiveLessonId(rec.id);

      const meta = resolveLessonContractMeta(
        rec.topicQuery,
        rec.plan.classLevel,
        rec.plan.subject,
        rec.language,
        contractMetaRef.current[rec.id]
      );
      contractMetaRef.current = {
        ...contractMetaRef.current,
        [rec.id]: meta,
      };
      setContractMetaById((prev) => ({ ...prev, [rec.id]: meta }));

      const safeStepIdx = Math.min(
        Math.max(0, rec.lastStageIndex ?? 0),
        Math.max(0, rec.plan.steps.length - 1)
      );
      const stepObj = rec.plan.steps[safeStepIdx];
      const beatCount = stepObj
        ? getStepBeats(stepObj, rec.language).length
        : 1;

      setActiveStepIndex(safeStepIdx);
      setUnlockedStepCount(Math.max(1, rec.plan.steps.length));
      setActiveBeatIndex(0);
      setRevealedBeatCount(silentVoice ? beatCount : 1);
      setWrapupUnlocked(false);
      setLessonFinished(false);
      setQuizAnswers(rec.quizAnswers ?? {});
      setExpandedBreakdowns({});

      const wantsDiagram =
        meta.verificationStatus !== "unbounded_or_ill_posed" &&
        !rec.plan.visualSpec &&
        (rec.plan.needsDiagram ||
          needsAutoVisualDiagram(rec.topicQuery, rec.plan.title));

      if (wantsDiagram && !rec.diagramUrl && !rec.diagramLoading) {
        void fetchDiagramForRecord(rec.id, rec.plan, rec.topicQuery);
      }
    },
    [fetchDiagramForRecord, setLanguage, stopAudio]
  );

  const askTeacher = async (
    rawTopic: string,
    overrideLang?: LanguageMode,
    forceFresh = false,
    overrideMeta?: { classLevel?: number; subject?: string }
  ) => {
    const clean = rawTopic.trim();
    if (!clean) return;
    mic.stop();
    setTestOpen(false);
    setFlashcardsOpen(false);
    setMistakesOpen(false);
    setTimetableOpen(false);
    setAskDrawerOpen(false);
    setMobilePlanOpen(false);
    setWebResult(null);

    const storeNow = useAppStore.getState();

    // R03: Explicit prompt language ("in Hindi", "in English", "in Hinglish") takes precedence
    const explicitLang = extractExplicitLanguageFromPrompt(clean);
    const targetLang =
      overrideLang ?? explicitLang ?? storeNow.language ?? activeLang;
    if (targetLang !== storeNow.language) {
      setLanguage(targetLang);
    }

    // Q06: Resolve explicit class & subject from the prompt before defaulting to store/Class 10
    const explicitClass = extractExplicitClassFromPrompt(clean);
    const explicitSubject = extractExplicitSubjectFromPrompt(clean);
    const targetClassLevel =
      overrideMeta?.classLevel ?? explicitClass ?? storeNow.selectedClass ?? 10;
    const targetSubject =
      overrideMeta?.subject ??
      explicitSubject ??
      storeNow.selectedSubject ??
      "General";

    const nextScopeSub =
      targetSubject && targetSubject !== "General"
        ? targetSubject
        : storeNow.selectedSubject;
    restoredForScopeRef.current = `${targetClassLevel}::${normalizeNcertSubject(nextScopeSub)}`;
    if (targetClassLevel !== storeNow.selectedClass) {
      setSelectedClass(targetClassLevel);
    }
    if (
      targetSubject &&
      targetSubject !== "General" &&
      !subjectsMatch(targetSubject, storeNow.selectedSubject)
    ) {
      setSelectedSubject(targetSubject);
    }

    const copy = UI_COPY[targetLang];

    if (!forceFresh) {
      const normalized = normalizeTopicKey(clean);
      const existing = historyRef.current.find(
        (rec) =>
          rec.plan.classLevel === targetClassLevel &&
          subjectsMatch(rec.plan.subject, targetSubject) &&
          rec.language === targetLang &&
          (normalizeTopicKey(rec.topicQuery) === normalized ||
            normalizeTopicKey(rec.plan.title) === normalized)
      );
      if (existing) {
        setDraftTopic("");
        openSavedRecord(existing, false);
        setToast(copy.openedSavedToast);
        return;
      }
    }

    const latestQuota = getDailyQuotaState();
    if (!latestQuota.canAsk) {
      setQuota(latestQuota);
      openPricingModal("limit");
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const myReqId = requestIdRef.current + 1;
    requestIdRef.current = myReqId;

    stopAudio();
    suppressAutoSpeakRef.current = false;
    lastSpokenKeyRef.current = null;
    setLoading(true);
    setPlanningPhase("understanding");
    setPlanningTopic(clean);
    setPlanningRoadmap(null);
    setLastAttemptTopic(clean);
    setErrorInfo(null);
    setDraftTopic("");
    setQuizAnswers({});
    setExpandedBreakdowns({});
    setWrapupUnlocked(false);
    setLessonFinished(false);
    setViewMode("board");

    const runFullValidatedLesson = async () => {
      setPlanningPhase("preparing_step1");
      const fullRes = await fetch("/api/teach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          stage: "full",
          topic: clean,
          classLevel: targetClassLevel,
          stream: storeNow.selectedStream,
          subject: targetSubject,
          teacherId: storeNow.teacherId,
          language: targetLang,
          examMode: storeNow.examMode,
        }),
      });
      const fullData =
        (await fullRes.json()) as WithContractMeta<TeachApiResponse>;
      if (myReqId !== requestIdRef.current) return;
      if (!fullRes.ok || !fullData.ok) {
        setErrorInfo(!fullData.ok ? fullData.message : copy.loadFailFallback);
        return;
      }

      setQuota(consumeDailyDoubt());
      const now = Date.now();
      const recordId = `ai_${now.toString(36)}`;
      const resolvedSubject =
        explicitSubject ??
        (fullData.lesson.subject && fullData.lesson.subject !== "General"
          ? fullData.lesson.subject
          : targetSubject);

      const contractMeta = resolveLessonContractMeta(
        clean,
        targetClassLevel,
        resolvedSubject,
        targetLang,
        fullData.contractMeta
      );

      const isUnbounded =
        contractMeta.verificationStatus === "unbounded_or_ill_posed";
      const wantsVisualDiagram =
        !isUnbounded &&
        !fullData.lesson.visualSpec &&
        (fullData.lesson.needsDiagram ||
          needsAutoVisualDiagram(clean, fullData.lesson.title));

      const lockedPlan = applyContractLockToPlan(
        {
          ...fullData.lesson,
          subject: resolvedSubject,
          needsDiagram: wantsVisualDiagram,
          classLevel: targetClassLevel,
        },
        contractMeta
      );

      const record: SavedLessonRecord = {
        id: recordId,
        topicQuery: clean,
        language: targetLang,
        model: fullData.model,
        plan: lockedPlan,
        diagramUrl: null,
        diagramError: null,
        diagramLoading: lockedPlan.needsDiagram,
        createdAt: now,
        updatedAt: now,
        starred: false,
        lastStageIndex: 0,
        lastRevealedCount: 1,
        quizAnswers: {},
        stepDoubts: {},
      };

      contractMetaRef.current = {
        ...contractMetaRef.current,
        [recordId]: contractMeta,
      };
      setContractMetaById((prev) => ({ ...prev, [recordId]: contractMeta }));
      historyRef.current = [record, ...historyRef.current];
      setHistory((prev) => [record, ...prev]);
      setActiveRecordId(recordId);
      setLastActiveLessonId(recordId);
      setActiveStepIndex(0);
      setUnlockedStepCount(1);
      setActiveBeatIndex(0);
      setRevealedBeatCount(1);
      setNotesTab("notes");
      void saveLessonRecord(record);
      if (lockedPlan.needsDiagram) {
        void fetchDiagramForRecord(recordId, lockedPlan, clean);
      }
    };

    try {
      if (shouldUseValidatedFullMathSolve(clean, targetSubject)) {
        await runFullValidatedLesson();
        return;
      }

      setPlanningPhase("planning");
      const roadmapRes = await fetch("/api/teach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          stage: "roadmap",
          topic: clean,
          classLevel: targetClassLevel,
          stream: storeNow.selectedStream,
          subject: targetSubject,
          teacherId: storeNow.teacherId,
          language: targetLang,
          examMode: storeNow.examMode,
        }),
      });
      const roadmapData =
        (await roadmapRes.json()) as WithContractMeta<TeachRoadmapApiResponse>;
      if (myReqId !== requestIdRef.current) return;

      if (!roadmapRes.ok || !roadmapData.ok) {
        if (
          !roadmapData.ok &&
          (roadmapData.error === "AUTH_ERROR" ||
            roadmapData.error === "MISSING_API_KEY" ||
            roadmapData.error === "RATE_LIMITED")
        ) {
          setErrorInfo(roadmapData.message);
          return;
        }
        await runFullValidatedLesson();
        return;
      }

      const resolvedSubject =
        explicitSubject ??
        (roadmapData.roadmap.subject && roadmapData.roadmap.subject !== "General"
          ? roadmapData.roadmap.subject
          : targetSubject);

      const roadmap: LessonRoadmap = {
        ...roadmapData.roadmap,
        classLevel: targetClassLevel,
        subject: resolvedSubject,
      };
      setPlanningRoadmap(roadmap);
      setPlanningPhase("preparing_step1");

      const firstOutline = roadmap.steps[0];
      const step1Res = await fetch("/api/teach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          stage: "step",
          topic: clean,
          lessonTitle: roadmap.title,
          mode: roadmap.mode,
          classLevel: targetClassLevel,
          stream: storeNow.selectedStream,
          subject: roadmap.subject,
          teacherId: storeNow.teacherId,
          language: targetLang,
          examMode: storeNow.examMode,
          pacingTier: roadmap.pacingTier,
          stepNumber: 1,
          totalSteps: roadmap.steps.length,
          stepTitle: firstOutline.title,
          stepGoal: firstOutline.goal,
          previousStepTitles: [],
          diagramLabels: roadmap.diagramLabels.map((l) => l.name),
          diagramFocusHint: firstOutline.diagramFocus ?? null,
        }),
      });
      const step1Data =
        (await step1Res.json()) as WithContractMeta<TeachStepApiResponse>;
      if (myReqId !== requestIdRef.current) return;
      if (!step1Res.ok || !step1Data.ok) {
        setErrorInfo(!step1Data.ok ? step1Data.message : copy.loadFailFallback);
        return;
      }

      setQuota(consumeDailyDoubt());

      const now = Date.now();
      const recordId = `ai_${now.toString(36)}`;
      const contractMeta = resolveLessonContractMeta(
        clean,
        targetClassLevel,
        roadmap.subject || targetSubject,
        targetLang,
        step1Data.contractMeta ?? roadmapData.contractMeta
      );

      const isUnbounded =
        contractMeta.verificationStatus === "unbounded_or_ill_posed";
      const wantsVisualDiagram =
        !isUnbounded &&
        !roadmap.visualSpec &&
        (roadmap.needsDiagram || needsAutoVisualDiagram(clean, roadmap.title));

      const rawInitialPlan: LessonPlan = {
        mode: roadmap.mode,
        syllabusCheck: roadmap.syllabusCheck,
        visualSpec: isUnbounded ? null : (roadmap.visualSpec ?? null),
        title: roadmap.title,
        subject: roadmap.subject,
        classLevel: targetClassLevel,
        summary: roadmap.summary,
        problemStatement: roadmap.problemStatement ?? null,
        conceptIntuition: roadmap.conceptIntuition ?? null,
        givenData: roadmap.givenData ?? [],
        finalAnswer: null,
        verificationNote: isUnbounded ? contractMeta.singularityReason : null,
        mathVerification:
          roadmap.mode === "problem" && !isUnbounded
            ? {
                status: "validation_pending",
                summary:
                  "Independent mathematical verification will run once the final answer is computed.",
                problemType: null,
                claimedAnswer: null,
                computedAnswer: null,
                numericError: null,
                checks: [],
                warnings: [],
                retried: false,
                verifiedAt: null,
              }
            : null,
        needsDiagram: wantsVisualDiagram,
        diagramTitle: roadmap.diagramTitle ?? roadmap.title,
        diagramSearchQuery: roadmap.diagramSearchQuery ?? null,
        diagramPrompt: roadmap.diagramPrompt ?? null,
        diagramLabels: roadmap.diagramLabels ?? [],
        diagramBlueprint: null,
        steps: [step1Data.step],
        workedExample: null,
        examNotes: {
          coreDefinition: roadmap.summary,
          flowSummary: roadmap.steps.map((s) => s.title),
          examAnswer: isUnbounded ? contractMeta.singularityReason : null,
          keyFormulas: [],
          comparisonTitle: null,
          comparisonHeaders: [],
          comparisonRows: [],
          commonMistakes: [],
          memoryTrick: null,
          boardExamTip: null,
        },
        keyTerms: [],
        quickChecks: [],
        pacingTier: roadmap.pacingTier,
        estimatedMinutes: roadmap.estimatedMinutes,
        recapRows: [],
        nextTopicSuggestion: roadmap.nextTopicSuggestion ?? null,
      };

      const initialPlan = applyContractLockToPlan(rawInitialPlan, contractMeta);

      const record: SavedLessonRecord = {
        id: recordId,
        topicQuery: clean,
        language: targetLang,
        model: step1Data.model,
        plan: initialPlan,
        diagramUrl: null,
        diagramError: null,
        diagramLoading: initialPlan.needsDiagram,
        createdAt: now,
        updatedAt: now,
        starred: false,
        lastStageIndex: 0,
        lastRevealedCount: 1,
        quizAnswers: {},
        stepDoubts: {},
      };

      contractMetaRef.current = {
        ...contractMetaRef.current,
        [recordId]: contractMeta,
      };
      setContractMetaById((prev) => ({ ...prev, [recordId]: contractMeta }));
      roadmapsRef.current = { ...roadmapsRef.current, [recordId]: roadmap };
      setRoadmapsById((prev) => ({ ...prev, [recordId]: roadmap }));
      historyRef.current = [record, ...historyRef.current];
      setHistory((prev) => [record, ...prev]);
      setActiveRecordId(recordId);
      setLastActiveLessonId(recordId);
      setActiveStepIndex(0);
      setUnlockedStepCount(1);
      setActiveBeatIndex(0);
      setRevealedBeatCount(1);
      setNotesTab("notes");
      void saveLessonRecord(record);

      if (initialPlan.needsDiagram) {
        void fetchDiagramForRecord(recordId, initialPlan, clean);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      if (myReqId !== requestIdRef.current) return;
      setErrorInfo(copy.serverConnError);
    } finally {
      if (myReqId === requestIdRef.current) {
        setLoading(false);
        setPlanningPhase("idle");
      }
    }
  };

  askTeacherRef.current = askTeacher;

  const runLiveWebSearch = async (rawQuery: string) => {
    const clean = rawQuery.trim();
    if (!clean) return;

    const latestQuota = getDailyQuotaState();
    if (!latestQuota.canAsk) {
      setQuota(latestQuota);
      openPricingModal("limit");
      return;
    }

    mic.stop();
    stopAudio();
    webAbortRef.current?.abort();
    const controller = new AbortController();
    webAbortRef.current = controller;

    setDraftTopic("");
    setAskDrawerOpen(false);
    setErrorInfo(null);
    setWebSearching(true);

    try {
      const res = await fetch("/api/web-search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          query: clean,
          classLevel: extractExplicitClassFromPrompt(clean) ?? activeClass,
          subject:
            extractExplicitSubjectFromPrompt(clean) ??
            displaySubject ??
            "General",
          language: extractExplicitLanguageFromPrompt(clean) ?? activeLang,
        }),
      });
      const data = (await res.json()) as
        | ({ ok: true } & WebSearchResultState)
        | { ok: false; message: string };

      if (!res.ok || !data.ok) {
        setToast(!data.ok ? data.message : "Live web search failed.");
        return;
      }

      setQuota(consumeDailyDoubt());
      setWebResult({
        query: data.query,
        answer: data.answer,
        sources: data.sources,
        searchQueries: data.searchQueries,
        model: data.model,
        searchedAt: data.searchedAt,
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setToast(ui.serverConnError);
    } finally {
      setWebSearching(false);
    }
  };

  useEffect(() => {
    if (!historyReady || pendingDemoHandledRef.current) return;
    if (typeof window === "undefined") return;

    const demoId = window.sessionStorage.getItem("crackly:pending_demo_id");
    if (!demoId) return;

    pendingDemoHandledRef.current = true;
    window.sessionStorage.removeItem("crackly:pending_demo_id");

    const demo = SUBJECT_DEMOS.find((item) => item.id === demoId);
    if (!demo) return;

    restoredForScopeRef.current = `${demo.classLevel}::${normalizeNcertSubject(demo.plan.subject)}`;

    const existing = historyRef.current.find((r) => r.id === demo.id);
    if (existing) {
      openSavedRecord(existing, true);
      return;
    }

    const now = Date.now();
    const topicQuery = demo.plan.problemStatement || demo.plan.title;
    const wantsDiagram = Boolean(
      demo.plan.needsDiagram && !demo.plan.visualSpec
    );

    const record: SavedLessonRecord = {
      id: demo.id,
      topicQuery,
      language: "hinglish",
      model: "demo-preview",
      plan: { ...demo.plan, needsDiagram: wantsDiagram },
      diagramUrl: null,
      diagramError: null,
      diagramLoading: wantsDiagram,
      createdAt: now,
      updatedAt: now,
      starred: false,
      lastStageIndex: 0,
      lastRevealedCount: Math.max(1, demo.plan.steps.length),
      quizAnswers: {},
      stepDoubts: {},
    };

    suppressAutoSpeakRef.current = true;
    lastSpokenKeyRef.current = null;
    setLanguage("hinglish");
    historyRef.current = [record, ...historyRef.current];
    setHistory((prev) => [record, ...prev]);
    setActiveRecordId(record.id);
    setLastActiveLessonId(record.id);
    setActiveStepIndex(0);
    setUnlockedStepCount(Math.max(1, demo.plan.steps.length));
    setActiveBeatIndex(0);
    setRevealedBeatCount(
      demo.plan.steps[0]
        ? getStepBeats(demo.plan.steps[0], "hinglish").length
        : 1
    );
    setQuizAnswers({});
    setWrapupUnlocked(false);
    setNotesTab("notes");
    void saveLessonRecord(record);

    if (wantsDiagram) {
      void fetchDiagramForRecord(record.id, demo.plan, topicQuery);
    }
  }, [historyReady, openSavedRecord, fetchDiagramForRecord, setLanguage]);

  useEffect(() => {
    if (!historyReady || pendingScanHandledRef.current) return;
    if (typeof window === "undefined") return;

    const pending = window.sessionStorage.getItem("crackly:pending_scan_topic");
    if (!pending) return;

    pendingScanHandledRef.current = true;
    window.sessionStorage.removeItem("crackly:pending_scan_topic");
    void askTeacherRef.current?.(pending);
  }, [historyReady]);

  const handleClassroomScanConfirm = (payload: ScanConfirmPayload) => {
    stopAudio();
    mic.stop();
    const explicitClass = extractExplicitClassFromPrompt(payload.text);
    const explicitSubject = extractExplicitSubjectFromPrompt(payload.text);
    const targetClass = payload.detectedClass ?? explicitClass ?? activeClass;
    const targetSub =
      payload.detectedSubject && payload.detectedSubject !== "General"
        ? payload.detectedSubject
        : explicitSubject ?? displaySubject;

    restoredForScopeRef.current = `${targetClass}::${normalizeNcertSubject(targetSub)}`;

    if (targetClass) setSelectedClass(targetClass);
    if (targetSub && targetSub !== "General") {
      setSelectedSubject(targetSub);
    }
    void askTeacher(payload.text, undefined, false, {
      classLevel: targetClass,
      subject: targetSub && targetSub !== "General" ? targetSub : undefined,
    });
  };

  const handleExplainKeyword = async (keyword: string) => {
    if (!activePlan || !activeRecordId) return;
    const cleanKw = keyword.trim();
    const low = cleanKw.toLowerCase();
    const cacheKey = `${activeRecordId}:${low}:${activeLang}`;

    const cached = keywordCacheRef.current[cacheKey];
    if (cached) {
      setActiveKeyword({
        keyword: cleanKw,
        loading: false,
        answer: cached.answer,
        quickTip: cached.quickTip,
        error: null,
      });
      return;
    }

    const localTerm = activePlan.keyTerms.find(
      (kt) =>
        kt.term.toLowerCase() === low ||
        kt.term.toLowerCase().includes(low) ||
        low.includes(kt.term.toLowerCase())
    );
    if (localTerm) {
      setActiveKeyword({
        keyword: cleanKw,
        loading: false,
        answer: localTerm.definition,
        quickTip: null,
        error: null,
      });
      return;
    }

    const localLabel = activePlan.diagramLabels.find(
      (dl) =>
        dl.name.toLowerCase() === low ||
        dl.name.toLowerCase().includes(low) ||
        low.includes(dl.name.toLowerCase())
    );
    if (localLabel) {
      setActiveKeyword({
        keyword: cleanKw,
        loading: false,
        answer: localLabel.role,
        quickTip: null,
        error: null,
      });
      return;
    }

    const reqId = keywordReqIdRef.current + 1;
    keywordReqIdRef.current = reqId;
    setActiveKeyword({
      keyword: cleanKw,
      loading: true,
      answer: null,
      quickTip: null,
      error: null,
    });

    try {
      const res = await fetch("/api/doubt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: cleanKw,
          kind: "keyword",
          lessonTitle: activePlan.title,
          stepHeading: activeSpokenStep?.boardHeading,
          stepExplanation: activeSpokenStep?.explanation,
          subject: activePlan.subject,
          classLevel: activePlan.classLevel,
          teacherId,
          language: activeLang,
        }),
      });
      const data = (await res.json()) as DoubtApiResponse;
      if (reqId !== keywordReqIdRef.current) return;

      if (!res.ok || !data.ok) {
        setActiveKeyword({
          keyword: cleanKw,
          loading: false,
          answer: null,
          quickTip: null,
          error: !data.ok ? data.message : ui.doubtFail,
        });
        return;
      }

      keywordCacheRef.current[cacheKey] = {
        answer: data.answer,
        quickTip: data.quickTip,
      };
      setActiveKeyword({
        keyword: cleanKw,
        loading: false,
        answer: data.answer,
        quickTip: data.quickTip,
        error: null,
      });
    } catch {
      if (reqId !== keywordReqIdRef.current) return;
      setActiveKeyword({
        keyword: cleanKw,
        loading: false,
        answer: null,
        quickTip: null,
        error: ui.doubtFail,
      });
    }
  };

  const handleAskStepDoubt = async (rawQuestion: string) => {
    const clean = rawQuestion.trim();
    const stepForContext = activeSpokenStep ?? activePlan?.steps[0] ?? null;
    if (!clean || !activeRecord || !activePlan || !stepForContext) return;

    const latestQuota = getDailyQuotaState();
    if (!latestQuota.canAsk) {
      setQuota(latestQuota);
      openPricingModal("limit");
      return;
    }

    mic.stop();
    const targetRecordId = activeRecord.id;
    const stepNum = stepForContext.stepNumber;
    pauseAudio();
    setDoubtLoadingQ(clean);

    try {
      const res = await fetch("/api/doubt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: clean,
          kind: "step_doubt",
          lessonTitle: activePlan.title,
          stepHeading: stepForContext.boardHeading,
          stepExplanation: stepForContext.explanation,
          subject: activePlan.subject,
          classLevel: activePlan.classLevel,
          teacherId,
          language:
            extractExplicitLanguageFromPrompt(clean) ?? activeRecord.language,
        }),
      });
      const data = (await res.json()) as DoubtApiResponse;
      if (!res.ok || !data.ok) {
        setToast(!data.ok ? data.message : ui.doubtFail);
        return;
      }

      setQuota(consumeDailyDoubt());

      const newDoubt: StepDoubtItem = {
        id: `d_${Date.now().toString(36)}`,
        question: clean,
        answer: data.answer,
        quickTip: data.quickTip,
        createdAt: Date.now(),
      };

      setHistory((prev) =>
        prev.map((r) => {
          if (r.id !== targetRecordId) return r;
          const prevMap = r.stepDoubts ?? {};
          const updated: SavedLessonRecord = {
            ...r,
            updatedAt: Date.now(),
            stepDoubts: {
              ...prevMap,
              [stepNum]: [...(prevMap[stepNum] ?? []), newDoubt],
            },
          };
          void saveLessonRecord(updated);
          return updated;
        })
      );
    } catch {
      setToast(ui.doubtFail);
    } finally {
      setDoubtLoadingQ(null);
    }
  };

  const handleTutorQuickAction = (
    action: TutorQuickAction,
    studentAttempt?: string
  ) => {
    const stepForContext = activeSpokenStep ?? activePlan?.steps[0] ?? null;
    if (!stepForContext) return;
    const n = stepForContext.stepNumber;

    if (action === "explain_step") {
      void handleAskStepDoubt(
        `Explain Section ${n} ("${stepForContext.boardHeading}") step-by-step with clear intuition.`
      );
    } else if (action === "explain_simpler") {
      void handleAskStepDoubt(
        `Explain Section ${n} in much simpler words with an easy real-life analogy.`
      );
    } else if (action === "hint") {
      void handleAskStepDoubt(
        `Give me a small hint for Section ${n} without revealing the full answer.`
      );
    } else if (action === "check_answer" && studentAttempt?.trim()) {
      void handleAskStepDoubt(
        `Check my answer for Section ${n}: "${studentAttempt.trim()}". Tell me clearly if it is right, and if wrong, point out the exact mistake and next hint.`
      );
    }
  };

  const handleDeleteStepDoubt = (stepNum: number, doubtId: string) => {
    if (!activeRecordId) return;
    setHistory((prev) =>
      prev.map((r) => {
        if (r.id !== activeRecordId) return r;
        const prevMap = r.stepDoubts ?? {};
        const nextList = (prevMap[stepNum] ?? []).filter(
          (item) => item.id !== doubtId
        );
        const updated: SavedLessonRecord = {
          ...r,
          updatedAt: Date.now(),
          stepDoubts: { ...prevMap, [stepNum]: nextList },
        };
        void saveLessonRecord(updated);
        return updated;
      })
    );
  };

  const handleToggleStar = (id: string) => {
    const target = historyRef.current.find((r) => r.id === id);
    if (!target) return;
    const nextStarred = !target.starred;
    const updated: SavedLessonRecord = {
      ...target,
      starred: nextStarred,
      updatedAt: Date.now(),
    };
    setHistory((prev) => prev.map((r) => (r.id === id ? updated : r)));
    void saveLessonRecord(updated);
    setToast(nextStarred ? ui.pinnedToast : ui.unpinnedToast);
  };

  const handleDeleteRecord = (id: string) => {
    void deleteLessonRecord(id);
    setHistory((prev) => prev.filter((r) => r.id !== id));
    if (activeRecordId === id) {
      stopAudio();
      lastSpokenKeyRef.current = null;
      setTestOpen(false);
      setFlashcardsOpen(false);
      setMistakesOpen(false);
      setAskDrawerOpen(false);
      setMobilePlanOpen(false);
      setActiveRecordId(null);
      setLastActiveLessonId(null);
    }
    setToast(ui.deletedToast);
  };

  const handleClearUnstarred = () => {
    const toRemoveIds = new Set(
      orderedHistory.filter((r) => !r.starred).map((r) => r.id)
    );
    if (toRemoveIds.size === 0) return;

    toRemoveIds.forEach((id) => {
      void deleteLessonRecord(id);
    });

    setHistory((prev) => prev.filter((r) => !toRemoveIds.has(r.id)));

    if (activeRecordId && toRemoveIds.has(activeRecordId)) {
      stopAudio();
      lastSpokenKeyRef.current = null;
      setTestOpen(false);
      setFlashcardsOpen(false);
      setMistakesOpen(false);
      setAskDrawerOpen(false);
      setMobilePlanOpen(false);
      setActiveRecordId(null);
      setLastActiveLessonId(null);
    }
    setToast(ui.clearedToast);
  };

  const handleStartNewTopic = () => {
    stopAudio();
    mic.stop();
    lastSpokenKeyRef.current = null;
    setTestOpen(false);
    setFlashcardsOpen(false);
    setMistakesOpen(false);
    setTimetableOpen(false);
    setAskDrawerOpen(false);
    setMobilePlanOpen(false);
    setWebResult(null);
    setActiveRecordId(null);
    setLastActiveLessonId(null);
    setErrorInfo(null);
    setActiveStepIndex(0);
    setUnlockedStepCount(1);
    setActiveBeatIndex(0);
    setRevealedBeatCount(1);
    setWrapupUnlocked(false);
    setLessonFinished(false);
    setViewMode("board");
    setQuizAnswers({});
    window.setTimeout(() => promptInputRef.current?.focus(), 60);
  };

  const handleLanguageChange = (nextLang: LanguageMode) => {
    if (nextLang === activeLang) return;
    stopAudio();
    mic.stop();
    lastSpokenKeyRef.current = null;
    setTestOpen(false);
    setFlashcardsOpen(false);
    setMistakesOpen(false);
    setLanguage(nextLang);
    if (!activeRecord || loading) return;

    const cachedRec = historyRef.current.find(
      (rec) =>
        rec.plan.classLevel === activeRecord.plan.classLevel &&
        normalizeTopicKey(rec.topicQuery) ===
          normalizeTopicKey(activeRecord.topicQuery) &&
        rec.language === nextLang
    );
    if (cachedRec) {
      openSavedRecord(cachedRec, false);
      return;
    }
    void askTeacher(activeRecord.topicQuery, nextLang, true, {
      classLevel: activeRecord.plan.classLevel,
      subject: activeRecord.plan.subject,
    });
  };

  const handlePlayBeat = (stepIdx: number, beatIdx: number) => {
    if (!activePlan || !activeRecordId || !activeRecord) return;
    mic.stop();
    clearAutoAdvance();
    setVoiceOn(true);

    if (stepIdx !== activeStepIndex || wrapupUnlocked) {
      void navigateToStep(stepIdx, beatIdx, true);
      return;
    }

    const beat = activeStepBeats[beatIdx];
    if (!beat) return;
    const lang = activeRecord.language;
    const speakKey = `${activeRecordId}-${beat.beatId}-${teacherId}-${lang}`;
    lastSpokenKeyRef.current = speakKey;
    setActiveBeatIndex(beatIdx);
    setRevealedBeatCount((prev) => Math.max(prev, beatIdx + 1));

    const script =
      lang === "hinglish" ? beat.voiceScript || beat.speech : beat.speech;
    void speakText(script, speakKey, lang, () => onBeatEndedRef.current());
  };

  const handleTogglePlayPause = () => {
    if (!activeBeat || !activeRecordId || !activeRecord) return;

    if (isSpeaking) {
      pauseAudio();
      return;
    }

    if (isPaused) {
      if (
        audioRef.current &&
        audioRef.current.src &&
        !audioRef.current.ended &&
        audioRef.current.currentTime > 0
      ) {
        audioRef.current.playbackRate = playbackRate;
        void audioRef.current
          .play()
          .then(() => {
            setIsPaused(false);
            setIsSpeaking(true);
          })
          .catch(() => {
            setAutoplayBlocked(true);
          });
        return;
      }
      if (
        typeof window !== "undefined" &&
        "speechSynthesis" in window &&
        window.speechSynthesis.paused
      ) {
        window.speechSynthesis.resume();
        setIsPaused(false);
        setIsSpeaking(true);
        return;
      }
    }

    setVoiceOn(true);
    const lang = activeRecord.language;
    const speakKey = `${activeRecordId}-${activeBeat.beatId}-${teacherId}-${lang}`;
    lastSpokenKeyRef.current = speakKey;
    const script =
      lang === "hinglish"
        ? activeBeat.voiceScript || activeBeat.speech
        : activeBeat.speech;
    void speakText(script, speakKey, lang, () => onBeatEndedRef.current());
  };

  const handleToggleVoice = () => {
    if (voiceOn) {
      stopAudio();
      lastSpokenKeyRef.current = null;
      setVoiceOn(false);
    } else {
      lastSpokenKeyRef.current = null;
      setVoiceOn(true);
    }
  };

  const handleCopyNotes = async () => {
    if (!activeRecord) return;
    try {
      let plainNotes = buildPlainTextNotes(activeRecord);
      if (
        canonicalViews?.pdf.meta.verificationStatus ===
          "unbounded_or_ill_posed" &&
        canonicalViews.pdf.singularityReason &&
        !plainNotes.includes(canonicalViews.pdf.singularityReason)
      ) {
        plainNotes += `\n\nVerification Notice (Unbounded / Ill-Posed):\n${canonicalViews.pdf.singularityReason}`;
      }
      await navigator.clipboard.writeText(plainNotes);
      setCopied(true);
      setToast(ui.copiedToast);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setToast(ui.copyFailToast);
    }
  };

  const handlePrevAction = () => {
    clearAutoAdvance();
    if (wrapupUnlocked) {
      setWrapupUnlocked(false);
      return;
    }
    if (activeBeatIndex > 0) {
      lastSpokenKeyRef.current = null;
      setActiveBeatIndex((p) => p - 1);
      return;
    }
    if (activeStepIndex > 0) {
      void navigateToStep(activeStepIndex - 1, 0, true);
    }
  };

  const handleNextAction = () => {
    clearAutoAdvance();
    if (wrapupUnlocked) {
      stopAudio();
      setNotesOpen(true);
      return;
    }
    if (activeBeatIndex + 1 < activeStepBeats.length) {
      const nextB = activeBeatIndex + 1;
      lastSpokenKeyRef.current = null;
      setActiveBeatIndex(nextB);
      setRevealedBeatCount((prev) => Math.max(prev, nextB + 1));
      return;
    }
    if (activeStepIndex + 1 < totalPlannedSteps) {
      void navigateToStep(activeStepIndex + 1, 0, true);
      return;
    }
    openWrapupSection();
  };

  const handleSelectQuizOption = (quizIdx: number, optionIdx: number) => {
    const alreadyAnswered = quizAnswers[quizIdx] !== undefined;
    setQuizAnswers((prev) => ({ ...prev, [quizIdx]: optionIdx }));

    if (!activePlan || !activeRecord) return;
    const qc = activePlan.quickChecks[quizIdx];
    if (!qc) return;

    const isCorrect = optionIdx === qc.answerIndex;

    if (!alreadyAnswered && !isCorrect) {
      setMistakes(
        recordMistake({
          classLevel: activePlan.classLevel,
          subject: activePlan.subject,
          lessonTitle: activePlan.title,
          topicQuery: activeRecord.topicQuery,
          question: qc.question,
          options: qc.options,
          correctIndex: qc.answerIndex,
          lastWrongIndex: optionIdx,
          explanation: qc.explanation,
        })
      );
      setToast(
        activeLang === "hindi"
          ? "गलत प्रश्न Mistake Notebook में सेव हो गया।"
          : activeLang === "english"
            ? "Saved to Mistake Notebook for revision."
            : "Mistake Notebook me save ho gaya — baad me revise karna!"
      );
    }

    if (voiceOn) {
      const prefix = isCorrect ? ui.correctPrefix : ui.wrongPrefix;
      const feedback = `${prefix}${qc.explanation}`;
      void speakText(
        feedback,
        `${activeRecord.id}-quiz-${quizIdx}-${optionIdx}-${teacherId}-${activeRecord.language}`,
        activeRecord.language
      );
    }
  };

  const handleEmptyStateSubmit = () => {
    if (!draftTopic.trim() || loading || webSearching) return;
    clearAutoAdvance();
    mic.stop();
    if (willRunWebSearch) {
      void runLiveWebSearch(draftTopic);
      return;
    }
    void askTeacher(draftTopic);
  };

  const showSyllabusBanner = Boolean(
    !loading &&
      activeRecord &&
      activePlan?.syllabusCheck &&
      activePlan.syllabusCheck.status !== "in_syllabus" &&
      dismissedSyllabusId !== activeRecord.id
  );

  const contextStepForTutor = activeSpokenStep ?? activePlan?.steps[0] ?? null;

  const currentStepDoubts =
    activeRecord && contextStepForTutor
      ? activeRecord.stepDoubts?.[contextStepForTutor.stepNumber] ?? []
      : [];

  const leftSidebarSteps = useMemo<LeftLessonStepItem[]>(() => {
    if (!activePlan) return [];
    const total = Math.max(
      activePlan.steps.length,
      activeRoadmap?.steps.length ?? 0
    );
    return Array.from({ length: total }, (_, idx) => {
      const loaded = activePlan.steps[idx];
      const outline = activeRoadmap?.steps[idx];
      const beats = loaded ? getStepBeats(loaded, activeRecordLang) : [];
      const subtopics = beats.map((b, bIdx) => ({
        id: b.beatId,
        label: formatSidebarSubtopicLabel(b.label, b.text),
        beatIdx: bIdx,
      }));
      return {
        idx,
        num: idx + 1,
        title: loaded?.title ?? outline?.title ?? `Section ${idx + 1}`,
        estimatedSec: outline?.estimatedSec,
        done: wrapupUnlocked || idx < activeStepIndex,
        current: !wrapupUnlocked && idx === activeStepIndex,
        subtopics: subtopics.length > 1 ? subtopics : undefined,
      };
    });
  }, [
    activePlan,
    activeRoadmap,
    activeRecordLang,
    activeStepIndex,
    wrapupUnlocked,
  ]);

  const progressPct = useMemo(() => {
    if (!activePlan || totalPlannedSteps === 0) return 0;
    if (lessonFinished) return 100;
    if (wrapupUnlocked) return 95;
    const stepFrac = activeStepIndex / totalPlannedSteps;
    const beatFrac =
      activeStepBeats.length > 0
        ? (activeBeatIndex + 1) / (activeStepBeats.length * totalPlannedSteps)
        : 0;
    return Math.min(94, Math.round((stepFrac + beatFrac) * 100));
  }, [
    activePlan,
    totalPlannedSteps,
    wrapupUnlocked,
    lessonFinished,
    activeStepIndex,
    activeBeatIndex,
    activeStepBeats.length,
  ]);

  const rawCaptionText = activeBeat
    ? activeBeat.speech
    : activeSpokenStep?.speech ?? "";

  const liveCaptionText = useMemo(
    () => sanitizeCaptionText(rawCaptionText, activeRecordLang),
    [rawCaptionText, activeRecordLang]
  );

  const isBoardWorkspace = Boolean(
    activePlan && activeRecord && !loading && viewMode === "board"
  );

  const showVoiceDock = Boolean(
    activePlan && activeRecord && !loading && viewMode !== "overview"
  );

  const renderContractSingularityBanner = () => {
    if (
      loading ||
      !activeContractMeta ||
      activeContractMeta.verificationStatus !== "unbounded_or_ill_posed" ||
      !activeContractMeta.singularityReason
    ) {
      return null;
    }

    return (
      <div className="mx-auto mb-4 flex w-full max-w-3xl items-start gap-3 rounded-xl border border-amber-400/35 bg-amber-500/10 px-4 py-3 text-left text-amber-100">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-amber-300">
            Unbounded / Domain Singularity Detected
          </p>
          <p className="text-xs leading-relaxed text-amber-100/90">
            {activeContractMeta.singularityReason}
          </p>
        </div>
      </div>
    );
  };

  const renderVoiceDockStrip = () => {
    if (!showVoiceDock) return null;
    return (
      <div className="shrink-0 flex flex-col items-center gap-2 border-t border-white/[0.04] bg-[#111113]/96 px-4 pt-2 pb-3 backdrop-blur-md">
        {!wrapupUnlocked && captionExpanded && liveCaptionText && (
          <div
            className={cn(
              "flex max-h-14 max-w-xl items-start justify-center gap-2 overflow-hidden text-center text-[12.5px] leading-snug text-[#D4D4D8]",
              MATTE_MATH_SURFACE
            )}
          >
            <p className="line-clamp-2">
              <MathText text={liveCaptionText} />
            </p>
            <button
              type="button"
              onClick={() => setCaptionExpanded(false)}
              className="mt-0.5 shrink-0 text-[#71717A] transition hover:text-white"
              aria-label="Hide caption"
            >
              <ChevronDown className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <div className="flex items-center gap-2 rounded-full border border-white/[0.09] bg-[#1C1C20]/95 px-2.5 py-1.5 shadow-[0_10px_32px_rgba(0,0,0,0.6)] backdrop-blur-xl">
          <button
            type="button"
            onClick={() => {
              stopAudio();
              lastSpokenKeyRef.current = null;
              setTeacherId(teacherId === "aarav" ? "ananya" : "aarav");
            }}
            className="shrink-0 rounded-full transition hover:opacity-90"
            title={`Switch teacher (${teacherDisplayName})`}
          >
            <TeacherAvatar
              teacherId={teacher.id}
              size="sm"
              isSpeaking={isSpeaking}
            />
          </button>

          <button
            type="button"
            disabled={
              !wrapupUnlocked && activeStepIndex <= 0 && activeBeatIndex <= 0
            }
            onClick={handlePrevAction}
            className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[#A1A1AA] transition hover:bg-white/[0.08] hover:text-white disabled:opacity-25"
            aria-label="Previous"
            title="Previous"
          >
            <SkipBack className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            disabled={wrapupUnlocked}
            onClick={handleTogglePlayPause}
            className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#F4F4F0] text-[#111113] transition hover:bg-white disabled:opacity-40"
            aria-label={
              isSpeaking
                ? ui.stopVoice
                : isPaused
                  ? ui.resumeVoice
                  : ui.hearStep
            }
            title={
              autoplayBlocked
                ? ui.tapToHear
                : isSpeaking
                  ? ui.stopVoice
                  : isPaused
                    ? ui.resumeVoice
                    : ui.hearStep
            }
          >
            {voiceLoading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : isSpeaking ? (
              <Pause className="h-3.5 w-3.5 fill-current" />
            ) : (
              <Play className="h-3.5 w-3.5 translate-x-[1px] fill-current" />
            )}
          </button>

          <button
            type="button"
            onClick={handleNextAction}
            className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[#A1A1AA] transition hover:bg-white/[0.08] hover:text-white"
            aria-label="Next"
            title="Next"
          >
            <SkipForward className="h-3.5 w-3.5" />
          </button>

          <div className="hidden px-1.5 sm:block">
            <SubtleWaveform active={isSpeaking} />
          </div>

          <button
            type="button"
            onClick={() => {
              const idx = SPEED_OPTIONS.indexOf(
                playbackRate as (typeof SPEED_OPTIONS)[number]
              );
              setPlaybackRate(SPEED_OPTIONS[(idx + 1) % SPEED_OPTIONS.length]);
            }}
            className="rounded-full bg-white/[0.06] px-2.5 py-1 font-mono text-[11px] font-medium text-[#D4D4D8] transition hover:bg-white/[0.12] hover:text-white"
            title="Playback speed"
          >
            {playbackRate}x
          </button>

          <button
            type="button"
            onClick={() => {
              const next = !autoAdvance;
              setAutoAdvance(next);
              if (!next) clearAutoAdvance();
            }}
            className={cn(
              "hidden h-7 items-center gap-1 rounded-full px-2 text-[10.5px] font-medium transition sm:inline-flex",
              autoAdvance
                ? "text-[#C7D2FE]"
                : "text-[#71717A] hover:text-[#D4D4D8]"
            )}
            title="Toggle continuous lecture flow"
          >
            <FastForward className="h-3 w-3" />
          </button>

          <button
            type="button"
            onClick={handleToggleVoice}
            className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[#A1A1AA] transition hover:bg-white/[0.08] hover:text-white"
            aria-label={voiceOn ? ui.voiceOn : ui.voiceOff}
            title={voiceOn ? ui.voiceOn : ui.voiceOff}
          >
            {voiceOn ? (
              <Volume2 className="h-3.5 w-3.5" />
            ) : (
              <VolumeX className="h-3.5 w-3.5 text-[#52525B]" />
            )}
          </button>

          {!captionExpanded && !wrapupUnlocked && (
            <button
              type="button"
              onClick={() => setCaptionExpanded(true)}
              className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[#A1A1AA] transition hover:bg-white/[0.08] hover:text-white"
              title="Show caption"
              aria-label="Show caption"
            >
              <ChevronUp className="h-3.5 w-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setAskDrawerOpen(true);
              handleToggleMic("tutor");
            }}
            className={cn(
              "inline-flex h-7 w-7 items-center justify-center rounded-full transition",
              mic.listening && voiceTargetRef.current === "tutor"
                ? "animate-pulse bg-rose-500 text-white"
                : "text-[#A1A1AA] hover:bg-white/[0.08] hover:text-white"
            )}
            title="Ask a voice doubt"
            aria-label="Ask a voice doubt"
          >
            <Mic className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    );
  };

  const renderEmptyPromptBar = () => (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        handleEmptyStateSubmit();
      }}
      className={cn(
        "min-w-0 rounded-2xl border bg-[#161619] px-4 py-3 transition",
        mic.listening
          ? "border-rose-400/60"
          : willRunWebSearch
            ? "border-[#818CF8]/60"
            : "border-white/[0.08] focus-within:border-white/20"
      )}
    >
      <div className="flex min-w-0 items-center gap-2">
        <textarea
          ref={promptInputRef}
          rows={1}
          value={draftTopic}
          disabled={loading || webSearching}
          onChange={(e) => setDraftTopic(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              handleEmptyStateSubmit();
            }
          }}
          placeholder={
            mic.listening
              ? ui.listeningPlaceholder
              : willRunWebSearch
                ? ui.webPlaceholder
                : ui.inputPlaceholder
          }
          className="max-h-28 min-h-8 min-w-0 flex-1 resize-none bg-transparent px-1 py-1 text-[14.5px] text-[#F4F4F0] placeholder:text-[#71717A] focus:outline-none disabled:opacity-60"
        />

        <button
          type="button"
          disabled={loading || webSearching}
          onClick={() => handleToggleMic("topic")}
          title={ui.micBtn}
          aria-label={ui.micBtn}
          className={cn(
            "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition",
            mic.listening
              ? "animate-pulse bg-rose-500 text-white"
              : "text-[#8A8A93] hover:bg-white/[0.07] hover:text-white"
          )}
        >
          {mic.listening ? (
            <Square className="h-3.5 w-3.5 fill-current" />
          ) : (
            <Mic className="h-4 w-4" />
          )}
        </button>

        <button
          type="submit"
          disabled={!draftTopic.trim() || loading || webSearching}
          className={cn(
            "inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-full px-4 text-xs font-semibold transition",
            draftTopic.trim() && !loading && !webSearching
              ? "bg-[#F4F4F0] text-[#111113] hover:bg-white"
              : "cursor-not-allowed bg-white/[0.06] text-[#52525B]"
          )}
        >
          {loading || webSearching ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Send className="h-3.5 w-3.5" />
          )}
          <span className="hidden sm:inline">
            {willRunWebSearch ? ui.webSearchAction : ui.teachBtn}
          </span>
        </button>
      </div>

      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={loading || webSearching}
            onClick={() => {
              mic.stop();
              setScanOpen(true);
            }}
            className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full bg-white/[0.04] px-3 text-[11px] font-medium text-[#D4D4D8] transition hover:bg-white/[0.09] hover:text-white"
          >
            <Camera className="h-3.5 w-3.5 text-[#818CF8]" />
            <span>{ui.scanPhotoBtn}</span>
          </button>

          <button
            type="button"
            disabled={loading || webSearching}
            onClick={() => {
              setWebSearchMode((prev) => !prev);
              promptInputRef.current?.focus();
            }}
            className={cn(
              "inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full px-3 text-[11px] font-medium transition",
              willRunWebSearch
                ? "bg-[#818CF8]/25 text-[#E0E7FF]"
                : "bg-white/[0.04] text-[#D4D4D8] hover:bg-white/[0.09] hover:text-white"
            )}
          >
            <Globe className="h-3.5 w-3.5" />
            <span>{autoDetectedWebQuery ? "Auto: Web" : "Web Search"}</span>
          </button>
        </div>

        {/* R09: Transparent daily allowance readout directly at lesson entry point */}
        {mounted && typeof quota.remaining === "number" && (
          <button
            type="button"
            onClick={() => openPricingModal("upgrade")}
            className="text-[11px] font-medium text-[#A1A1AA] transition hover:text-white"
            title="Daily free lessons remaining"
          >
            {quota.remaining > 0
              ? `${quota.remaining} free ${quota.remaining === 1 ? "lesson" : "lessons"} left today`
              : "Daily free limit reached — unlock more"}
          </button>
        )}
      </div>
    </form>
  );

  return (
    <div className="crackly-classroom-dark flex h-dvh w-full flex-col overflow-hidden bg-[#111113] text-[#F4F4F0]">
      <header className="z-30 grid h-14 w-full shrink-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 border-b border-white/[0.06] bg-[#111113]/95 px-3 backdrop-blur-md sm:px-5">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={handleBackNavigation}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#8A8A93] transition hover:bg-white/[0.06] hover:text-white"
            aria-label="Go back"
            title="Back"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>

          {activePlan && !loading && (
            <button
              type="button"
              onClick={() => setMobilePlanOpen(true)}
              className={cn(
                "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#A1A1AA] transition hover:bg-white/[0.06] hover:text-white",
                isBoardWorkspace && "xl:hidden"
              )}
              aria-label="Open Lesson Roadmap"
              title="Roadmap"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          )}

          <div className="shrink-0 [&_span]:!text-[#F4F4F0] [&_.text-slate-950]:!text-[#F4F4F0] [&_.text-slate-900]:!text-[#F4F4F0]">
            <CracklyLogo size="sm" animate={false} />
          </div>
        </div>

        <div className="min-w-0 px-2 text-center">
          {activePlan && !loading && (
            <div
              className={cn(
                "hidden flex-col items-center sm:flex",
                MATTE_MATH_SURFACE
              )}
            >
              <p
                title={activePlan.title}
                className="w-full max-w-[320px] truncate text-[13px] font-medium text-[#F4F4F0] md:max-w-[540px] lg:max-w-[680px] xl:max-w-[820px]"
              >
                <MathText text={activePlan.title} />
              </p>
              <p className="text-[11px] text-[#71717A]">
                Class {activePlan.classLevel} • {activePlan.subject}
              </p>
            </div>
          )}
        </div>

        <div className="flex shrink-0 items-center justify-end gap-1">
          {activePlan && !loading && (
            <>
              <button
                type="button"
                onClick={() => setNotesOpen(true)}
                className="hidden h-8 items-center rounded-full px-3 text-xs font-medium text-[#A1A1AA] transition hover:bg-white/[0.06] hover:text-white md:inline-flex"
              >
                {ui.notesBtn}
              </button>

              <button
                type="button"
                onClick={() =>
                  setViewMode((prev) => (prev === "focus" ? "board" : "focus"))
                }
                className={cn(
                  "hidden h-8 items-center rounded-full px-3 text-xs font-medium transition md:inline-flex",
                  viewMode === "focus"
                    ? "bg-white/[0.1] text-white"
                    : "text-[#A1A1AA] hover:bg-white/[0.06] hover:text-white"
                )}
              >
                {ui.focusBtn}
              </button>

              <button
                type="button"
                onClick={() =>
                  setViewMode((prev) =>
                    prev === "overview" ? "board" : "overview"
                  )
                }
                className={cn(
                  "inline-flex h-8 w-8 items-center justify-center rounded-full text-[#A1A1AA] transition hover:bg-white/[0.06] hover:text-white",
                  viewMode === "overview" && "bg-white/[0.1] text-white"
                )}
                title="Overview"
                aria-label="Overview"
              >
                <LayoutGrid className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={() => setAskDrawerOpen((p) => !p)}
                className={cn(
                  "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition",
                  askDrawerOpen
                    ? "border-[#818CF8]/45 bg-[#818CF8]/20 text-white"
                    : "border-white/[0.12] bg-white/[0.05] text-[#F4F4F0] hover:border-white/25 hover:bg-white/[0.1]"
                )}
              >
                <span>{ui.askDoubtBtn}</span>
                {currentStepDoubts.length > 0 && (
                  <span className="rounded-full bg-[#818CF8]/30 px-1.5 font-mono text-[10px] text-[#E0E7FF]">
                    {currentStepDoubts.length}
                  </span>
                )}
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => setHistoryOpen(true)}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#8A8A93] transition hover:bg-white/[0.06] hover:text-white"
            title={`${ui.historyBtn} (${orderedHistory.length})`}
            aria-label={ui.historyBtn}
          >
            <History className="h-4 w-4" />
          </button>

          <div className="flex items-center gap-1.5 pl-0.5">
            <AuthButton
              redirectTo={`/classroom/${activeRecord?.id ?? "session"}`}
            />

            <HeaderMenu
              activeLang={activeLang}
              loading={loading || webSearching}
              mounted={mounted}
              quota={quota}
              hasActivePlan={Boolean(activePlan)}
              practiceTestLabel={ui.practiceTestBtn}
              mistakeCount={mistakes.length}
              timetableProgress={timetableProgress}
              onLanguageChange={handleLanguageChange}
              onOpenPricing={() => openPricingModal("upgrade")}
              onOpenPracticeTest={handleOpenPracticeTest}
              onOpenFlashcards={() => {
                stopAudio();
                mic.stop();
                setFlashcardsOpen(true);
              }}
              onOpenMistakes={() => {
                stopAudio();
                mic.stop();
                setMistakesOpen(true);
              }}
              onOpenTimetable={() => {
                stopAudio();
                mic.stop();
                setTimetableOpen(true);
              }}
            />
          </div>
        </div>
      </header>

      {isBoardWorkspace && activePlan && activeRecord ? (
        <div className="grid min-h-0 w-full flex-1 grid-cols-1 overflow-hidden xl:grid-cols-[240px_minmax(0,1fr)]">
          <div className="hidden h-full min-h-0 overflow-hidden xl:block">
            <LeftLessonSidebar
              title={activePlan.title}
              subject={activePlan.subject}
              classLevel={activePlan.classLevel}
              steps={leftSidebarSteps}
              activeBeatIndex={activeBeatIndex}
              wrapupUnlocked={wrapupUnlocked}
              progressPct={progressPct}
              estimatedDurationLabel={estimatedDurationLabel}
              starred={Boolean(activeRecord.starred)}
              toQuizLabel={ui.toQuizBtn}
              newTopicLabel={ui.newTopicBtn}
              onSelectStep={(idx) => void navigateToStep(idx, 0, true)}
              onSelectSubtopic={(sIdx, bIdx) => handlePlayBeat(sIdx, bIdx)}
              onOpenWrapup={openWrapupSection}
              onNewTopic={handleStartNewTopic}
              onToggleStar={() => handleToggleStar(activeRecord.id)}
              onRegenerate={() =>
                void askTeacher(activeRecord.topicQuery, activeLang, true, {
                  classLevel: activePlan.classLevel,
                  subject: activePlan.subject,
                })
              }
            />
          </div>

          <div className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden">
            <main
              ref={stageScrollRef}
              className="no-scrollbar min-h-0 flex-1 overflow-y-auto px-4 pt-4 pb-4 sm:px-8 xl:px-10"
            >
              {showSyllabusBanner && activePlan.syllabusCheck && (
                <div className="relative mx-auto mb-4 w-full max-w-3xl text-slate-900">
                  <SyllabusBanner
                    check={activePlan.syllabusCheck}
                    classLevel={activePlan.classLevel}
                    subject={activePlan.subject}
                    language={activeLang}
                    onSelectTopic={(t) => void askTeacher(t)}
                  />
                  <button
                    type="button"
                    onClick={() => setDismissedSyllabusId(activeRecord.id)}
                    className="absolute right-3 top-3 inline-flex h-7 w-7 items-center justify-center rounded-full bg-white text-slate-600 shadow-xs hover:text-slate-950"
                    aria-label="Dismiss alert"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}

              {renderContractSingularityBanner()}

              {errorInfo && (
                <div className="mx-auto mb-4 flex w-full max-w-3xl flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-100">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-rose-300">
                      {ui.errorTitle}
                    </p>
                    <p className="text-xs text-rose-100/85">{errorInfo}</p>
                  </div>
                  {lastAttemptTopic && (
                    <button
                      type="button"
                      onClick={() =>
                        void askTeacher(lastAttemptTopic, undefined, true)
                      }
                      className="shrink-0 rounded-full bg-[#F4F4F0] px-4 py-1.5 text-xs font-semibold text-[#111113] hover:bg-white"
                    >
                      {ui.retryBtn}
                    </button>
                  )}
                </div>
              )}

              <BeatStreamBoard
                plan={activePlan}
                roadmap={activeRoadmap}
                topicQuery={activeRecord.topicQuery}
                language={activeRecord.language}
                teacherName={teacherDisplayName}
                viewMode={viewMode}
                unlockedStepCount={unlockedStepCount}
                activeStepIndex={activeStepIndex}
                activeBeatIndex={activeBeatIndex}
                revealedBeatCount={revealedBeatCount}
                loadingStepNumber={loadingStepNumber}
                wrapupLoading={wrapupLoading}
                wrapupUnlocked={wrapupUnlocked}
                lessonFinished={lessonFinished}
                isSpeaking={isSpeaking}
                voiceLoading={voiceLoading}
                deepDetailMode={deepDetailMode}
                expandedBreakdowns={expandedBreakdowns}
                diagramUrl={activeRecord.diagramUrl}
                diagramLoading={activeRecord.diagramLoading}
                diagramError={activeRecord.diagramError}
                quizAnswers={quizAnswers}
                ui={ui}
                onSelectStep={(idx) => void navigateToStep(idx, 0, true)}
                onPlayBeat={handlePlayBeat}
                onTogglePlayPause={handleTogglePlayPause}
                onRevealAllBeatsInStep={(idx) => {
                  const stepObj = activePlan.steps[idx];
                  if (!stepObj) return;
                  setRevealedBeatCount(
                    getStepBeats(stepObj, activeRecord.language).length
                  );
                }}
                onToggleBreakdown={(stepNum) =>
                  setExpandedBreakdowns((prev) => ({
                    ...prev,
                    [stepNum]: !prev[stepNum],
                  }))
                }
                onRegenerateDiagram={() =>
                  void fetchDiagramForRecord(
                    activeRecord.id,
                    activePlan,
                    activeRecord.topicQuery
                  )
                }
                onZoomDiagram={() => setZoomOpen(true)}
                onSelectQuizOption={handleSelectQuizOption}
                onReplayLesson={() => {
                  lastSpokenKeyRef.current = null;
                  setWrapupUnlocked(false);
                  setLessonFinished(false);
                  setUnlockedStepCount(1);
                  setActiveStepIndex(0);
                  setActiveBeatIndex(0);
                  setRevealedBeatCount(1);
                  setVoiceOn(true);
                }}
                onExportPdf={() => setNotesOpen(true)}
                onStartPracticeTest={handleOpenPracticeTest}
                onStartNextTopic={(nextTopic) => {
                  void askTeacher(nextTopic, activeLang, false);
                }}
                onJumpToWrapup={openWrapupSection}
                onExitOverview={() => setViewMode("board")}
              />
            </main>

            {renderVoiceDockStrip()}
          </div>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <main
            ref={stageScrollRef}
            className="no-scrollbar mx-auto flex min-h-0 w-full max-w-4xl flex-1 flex-col overflow-y-auto px-4 py-6 sm:px-6"
          >
            {webSearching && (
              <div className="mx-auto mb-5 flex w-full max-w-3xl items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#161619] px-4 py-3">
                <div className="flex items-center gap-2.5">
                  <Loader2 className="h-4 w-4 animate-spin text-[#818CF8]" />
                  <span className="text-sm font-medium text-[#F4F4F0]">
                    {ui.webSearching}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono text-xs text-[#71717A]">
                    {elapsedSec}s
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      webAbortRef.current?.abort();
                      setWebSearching(false);
                    }}
                    className="text-xs font-medium text-[#A1A1AA] hover:text-white"
                  >
                    {ui.cancel}
                  </button>
                </div>
              </div>
            )}

            <AnimatePresence>
              {webResult && !webSearching && (
                <motion.section
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  className="mx-auto mb-6 w-full max-w-3xl rounded-2xl border border-white/[0.08] bg-[#161619] p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#818CF8]/15 px-2.5 py-0.5 text-[10px] font-semibold tracking-wider text-[#C7D2FE]">
                        <Globe className="h-3 w-3" />
                        {ui.webBadge}
                      </span>
                      <p className="truncate text-sm font-semibold text-white">
                        {webResult.query}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const q = webResult.query;
                          setWebSearchMode(false);
                          void askTeacher(q);
                        }}
                        className="inline-flex h-7 items-center gap-1 rounded-full bg-[#6EE7B7] px-3 text-xs font-semibold text-[#111113] hover:opacity-90"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>{ui.webConvertLesson}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setWebResult(null)}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[#8A8A93] hover:bg-white/[0.08] hover:text-white"
                        aria-label="Close web answer"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  <FormattedWebAnswer text={webResult.answer} />
                  {webResult.sources.length > 0 && (
                    <div className="mt-4 border-t border-white/[0.07] pt-3">
                      <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#71717A]">
                        {ui.webSources} ({webResult.sources.length})
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {webResult.sources.map((src, idx) => (
                          <a
                            key={idx}
                            href={src.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex max-w-60 items-center gap-1.5 rounded-full bg-white/[0.05] px-3 py-1 text-xs font-medium text-[#D4D4D8] transition hover:bg-white/[0.1] hover:text-white"
                          >
                            <Globe className="h-3 w-3 shrink-0 text-[#818CF8]" />
                            <span className="truncate">
                              {src.domain || src.title}
                            </span>
                            <ExternalLink className="h-3 w-3 shrink-0 opacity-60" />
                          </a>
                        ))}
                      </div>
                    </div>
                  )}
                  <p className="mt-3 text-xs text-[#71717A]">
                    {ui.webDisclaimer}
                  </p>
                </motion.section>
              )}
            </AnimatePresence>

            {errorInfo && (
              <div className="mx-auto mb-5 flex w-full max-w-3xl flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-100">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-rose-300">{ui.errorTitle}</p>
                  <p className="text-xs text-rose-100/85">{errorInfo}</p>
                </div>
                {lastAttemptTopic && (
                  <button
                    type="button"
                    onClick={() =>
                      void askTeacher(lastAttemptTopic, undefined, true)
                    }
                    className="shrink-0 rounded-full bg-[#F4F4F0] px-4 py-1.5 text-xs font-semibold text-[#111113] hover:bg-white"
                  >
                    {ui.retryBtn}
                  </button>
                )}
              </div>
            )}

            {loading ? (
              <LivePlanningCard
                topic={planningTopic || lastAttemptTopic}
                phase={planningPhase}
                roadmap={planningRoadmap}
                elapsedSec={elapsedSec}
                teacherName={teacherDisplayName}
                onCancel={() => {
                  abortRef.current?.abort();
                  requestIdRef.current += 1;
                  setLoading(false);
                  setPlanningPhase("idle");
                }}
              />
            ) : !activePlan || !activeRecord ? (
              <div
                className={cn(
                  "mx-auto my-auto flex w-full max-w-2xl flex-col items-center py-4 text-center sm:py-8",
                  MATTE_MATH_SURFACE
                )}
              >
                <p className="inline-flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.16em] text-[#8A8A93]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#6EE7B7]" />
                  Class {activeClass}
                  {displaySubject ? ` • ${displaySubject}` : ""}
                </p>

                <h1 className="mt-4 max-w-xl text-3xl font-semibold tracking-tight text-[#F4F4F0] sm:text-4xl">
                  {ui.heroTitle}
                </h1>

                <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
                  <div className="flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-[#161619] p-1 pr-2">
                    <TeacherAvatar
                      teacherId={teacher.id}
                      size="sm"
                      isSpeaking={false}
                    />
                    {TEACHERS.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setTeacherId(t.id)}
                        className={cn(
                          "rounded-full px-3 py-1 text-xs font-medium transition",
                          t.id === teacherId
                            ? "bg-[#F4F4F0] text-[#111113]"
                            : "text-[#8A8A93] hover:text-white"
                        )}
                      >
                        {getTeacherLabel(t.id, activeLang)}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      mic.stop();
                      setScanOpen(true);
                    }}
                    className="inline-flex h-9 items-center gap-2 rounded-full border border-white/[0.1] bg-white/[0.05] px-4 text-xs font-medium text-[#F4F4F0] transition hover:bg-white/[0.1]"
                  >
                    <Camera className="h-3.5 w-3.5 text-[#818CF8]" />
                    <span>{ui.scanPhotoBtn}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      mic.stop();
                      setTimetableOpen(true);
                    }}
                    className="inline-flex h-9 items-center gap-2 rounded-full border border-white/[0.08] bg-[#161619] px-4 text-xs font-medium text-[#D4D4D8] transition hover:bg-white/[0.08]"
                  >
                    <CalendarClock className="h-3.5 w-3.5 text-[#6EE7B7]" />
                    <span>{ui.timetableBtn}</span>
                    {timetableProgress.total > 0 && (
                      <span className="font-mono text-[11px] text-[#A1A1AA]">
                        {timetableProgress.done}/{timetableProgress.total}
                      </span>
                    )}
                  </button>
                </div>

                <div className="mt-7 w-full">{renderEmptyPromptBar()}</div>

                <div className="mt-5 flex flex-wrap justify-center gap-2">
                  {suggestions.map((topic) => (
                    <button
                      key={topic}
                      type="button"
                      onClick={() => void askTeacher(topic)}
                      className="max-w-full rounded-full border border-white/[0.07] bg-white/[0.02] px-3.5 py-1.5 text-xs font-medium text-[#A1A1AA] transition hover:border-white/20 hover:text-white"
                    >
                      <MathText text={topic} />
                    </button>
                  ))}
                </div>

                {recentSessions.length > 0 && (
                  <div className="mt-9 w-full text-left">
                    <div className="mb-3 flex items-center justify-between">
                      <span className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[#71717A]">
                        {ui.recentHeading}
                      </span>
                      <button
                        type="button"
                        onClick={() => setHistoryOpen(true)}
                        className="text-xs font-medium text-[#A1A1AA] hover:text-white"
                      >
                        View all ({orderedHistory.length})
                      </button>
                    </div>
                    <div className="divide-y divide-white/[0.06] border-y border-white/[0.06]">
                      {recentSessions.slice(0, 4).map((rec) => (
                        <button
                          key={rec.id}
                          type="button"
                          onClick={() => openSavedRecord(rec, true)}
                          className="flex w-full min-w-0 items-center justify-between gap-3 py-3 text-left transition hover:text-white"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium text-[#F4F4F0]">
                              {rec.plan.title}
                            </p>
                            <p className="mt-0.5 text-xs text-[#71717A]">
                              Class {rec.plan.classLevel} • {rec.plan.subject}
                            </p>
                          </div>
                          {rec.starred && (
                            <Star className="h-3.5 w-3.5 shrink-0 fill-[#818CF8] text-[#818CF8]" />
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <p className="mt-6 text-xs text-[#52525B]">{ui.aiDisclaimer}</p>
              </div>
            ) : (
              <>
                {renderContractSingularityBanner()}
                <BeatStreamBoard
                  plan={activePlan}
                  roadmap={activeRoadmap}
                  topicQuery={activeRecord.topicQuery}
                  language={activeRecord.language}
                  teacherName={teacherDisplayName}
                  viewMode={viewMode}
                  unlockedStepCount={unlockedStepCount}
                  activeStepIndex={activeStepIndex}
                  activeBeatIndex={activeBeatIndex}
                  revealedBeatCount={revealedBeatCount}
                  loadingStepNumber={loadingStepNumber}
                  wrapupLoading={wrapupLoading}
                  wrapupUnlocked={wrapupUnlocked}
                  lessonFinished={lessonFinished}
                  isSpeaking={isSpeaking}
                  voiceLoading={voiceLoading}
                  deepDetailMode={deepDetailMode}
                  expandedBreakdowns={expandedBreakdowns}
                  diagramUrl={activeRecord.diagramUrl}
                  diagramLoading={activeRecord.diagramLoading}
                  diagramError={activeRecord.diagramError}
                  quizAnswers={quizAnswers}
                  ui={ui}
                  onSelectStep={(idx) => void navigateToStep(idx, 0, true)}
                  onPlayBeat={handlePlayBeat}
                  onTogglePlayPause={handleTogglePlayPause}
                  onRevealAllBeatsInStep={(idx) => {
                    const stepObj = activePlan.steps[idx];
                    if (!stepObj) return;
                    setRevealedBeatCount(
                      getStepBeats(stepObj, activeRecord.language).length
                    );
                  }}
                  onToggleBreakdown={(stepNum) =>
                    setExpandedBreakdowns((prev) => ({
                      ...prev,
                      [stepNum]: !prev[stepNum],
                    }))
                  }
                  onRegenerateDiagram={() =>
                    void fetchDiagramForRecord(
                      activeRecord.id,
                      activePlan,
                      activeRecord.topicQuery
                    )
                  }
                  onZoomDiagram={() => setZoomOpen(true)}
                  onSelectQuizOption={handleSelectQuizOption}
                  onReplayLesson={() => {
                    lastSpokenKeyRef.current = null;
                    setWrapupUnlocked(false);
                    setLessonFinished(false);
                    setUnlockedStepCount(1);
                    setActiveStepIndex(0);
                    setActiveBeatIndex(0);
                    setRevealedBeatCount(1);
                    setVoiceOn(true);
                  }}
                  onExportPdf={() => setNotesOpen(true)}
                  onStartPracticeTest={handleOpenPracticeTest}
                  onStartNextTopic={(nextTopic) => {
                    void askTeacher(nextTopic, activeLang, false);
                  }}
                  onJumpToWrapup={openWrapupSection}
                  onExitOverview={() => setViewMode("board")}
                />
              </>
            )}
          </main>

          {renderVoiceDockStrip()}
        </div>
      )}

      <AnimatePresence>
        {mobilePlanOpen && activePlan && activeRecord && (
          <motion.div
            className="fixed inset-0 z-50 flex justify-start bg-black/65 backdrop-blur-xs"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setMobilePlanOpen(false)}
          >
            <motion.div
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "spring", damping: 28, stiffness: 300 }}
              onClick={(e) => e.stopPropagation()}
              className="relative h-full w-72 max-w-[85vw] border-r border-white/[0.08] shadow-2xl"
            >
              <button
                type="button"
                onClick={() => setMobilePlanOpen(false)}
                className="absolute right-3 top-3 z-10 inline-flex h-7 w-7 items-center justify-center rounded-full bg-white/[0.08] text-[#D4D4D8] hover:text-white"
                aria-label="Close roadmap"
              >
                <X className="h-4 w-4" />
              </button>
              <LeftLessonSidebar
                title={activePlan.title}
                subject={activePlan.subject}
                classLevel={activePlan.classLevel}
                steps={leftSidebarSteps}
                activeBeatIndex={activeBeatIndex}
                wrapupUnlocked={wrapupUnlocked}
                progressPct={progressPct}
                estimatedDurationLabel={estimatedDurationLabel}
                starred={Boolean(activeRecord.starred)}
                toQuizLabel={ui.toQuizBtn}
                newTopicLabel={ui.newTopicBtn}
                onSelectStep={(idx) => {
                  setViewMode("board");
                  void navigateToStep(idx, 0, true);
                }}
                onSelectSubtopic={(sIdx, bIdx) => {
                  setViewMode("board");
                  handlePlayBeat(sIdx, bIdx);
                }}
                onOpenWrapup={() => {
                  setViewMode("board");
                  openWrapupSection();
                }}
                onNewTopic={handleStartNewTopic}
                onToggleStar={() => handleToggleStar(activeRecord.id)}
                onRegenerate={() =>
                  void askTeacher(activeRecord.topicQuery, activeLang, true, {
                    classLevel: activePlan.classLevel,
                    subject: activePlan.subject,
                  })
                }
              />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {askDrawerOpen && activePlan && activeRecord && contextStepForTutor && (
          <motion.div
            className="fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-xs"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setAskDrawerOpen(false)}
          >
            <motion.div
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 28, stiffness: 300 }}
              onClick={(e) => e.stopPropagation()}
              className="h-full w-full max-w-md border-l border-white/[0.08] shadow-2xl"
            >
              <RightTutorSidebar
                teacherId={teacher.id}
                teacherName={teacherDisplayName}
                isSpeaking={isSpeaking}
                stepNumber={contextStepForTutor.stepNumber}
                stepTitle={contextStepForTutor.boardHeading}
                keywords={contextStepForTutor.ncertKeywords}
                activeKeyword={activeKeyword}
                doubts={currentStepDoubts}
                loadingQuestion={doubtLoadingQ}
                whyThisStep={contextStepForTutor.whyThisStep}
                realLifeExample={contextStepForTutor.realLifeExample}
                draft={tutorDraft}
                micListening={
                  mic.listening && voiceTargetRef.current === "tutor"
                }
                disabled={loading || webSearching}
                onDraftChange={setTutorDraft}
                onSelectKeyword={(kw) => void handleExplainKeyword(kw)}
                onCloseKeyword={() => {
                  keywordReqIdRef.current += 1;
                  setActiveKeyword(null);
                }}
                onAskQuestion={(q) => void handleAskStepDoubt(q)}
                onQuickAction={handleTutorQuickAction}
                onDeleteDoubt={(doubtId) =>
                  handleDeleteStepDoubt(contextStepForTutor.stepNumber, doubtId)
                }
                onToggleMic={() => handleToggleMic("tutor")}
                onOpenPhotoScan={() => {
                  mic.stop();
                  setAskDrawerOpen(false);
                  setScanOpen(true);
                }}
                onSwitchTeacher={() => {
                  stopAudio();
                  lastSpokenKeyRef.current = null;
                  setTeacherId(teacherId === "aarav" ? "ananya" : "aarav");
                }}
                onCloseMobile={() => setAskDrawerOpen(false)}
              />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <HistoryDrawer
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        history={orderedHistory}
        activeRecordId={activeRecordId}
        onSelectRecord={(rec) => openSavedRecord(rec, true)}
        onToggleStar={handleToggleStar}
        onDeleteRecord={handleDeleteRecord}
        onClearUnstarred={handleClearUnstarred}
        language={activeLang}
      />

      <NotesDrawer
        open={notesOpen}
        onClose={() => setNotesOpen(false)}
        notesTab={notesTab}
        setNotesTab={setNotesTab}
        history={orderedHistory}
        activeRecord={activeRecord}
        onSelectRecord={(rec: LessonRecordItem) => {
          const full = orderedHistory.find((item) => item.id === rec.id);
          if (full) openSavedRecord(full, true);
        }}
        copied={copied}
        onCopyNotes={() => void handleCopyNotes()}
        ui={ui}
      />

      <PhotoScanModal
        open={scanOpen}
        onClose={() => setScanOpen(false)}
        language={activeLang}
        onConfirmQuestion={handleClassroomScanConfirm}
      />

      <PricingModal
        open={pricingOpen}
        onClose={() => setPricingOpen(false)}
        reason={pricingReason}
        featureLabel={pricingFeatureLabel}
        onUnlocked={() => {
          setQuota(getDailyQuotaState());
        }}
      />

      {activePlan && activeRecord && (
        <FlashcardsModal
          key={activeRecord.id}
          open={flashcardsOpen}
          onClose={() => setFlashcardsOpen(false)}
          plan={activePlan}
          language={activeLang}
        />
      )}

      <MistakeNotebookModal
        open={mistakesOpen}
        onClose={() => setMistakesOpen(false)}
        classLevel={activeClass}
        language={activeLang}
        mistakes={mistakes}
        onMarkMastered={(id) => setMistakes(removeMistake(id, activeClass))}
        onClearAll={() => setMistakes(clearMistakesForClass(activeClass))}
        onReteachTopic={(topicPrompt) => {
          void askTeacher(topicPrompt, activeLang, false);
        }}
      />

      <TimetableModal
        open={timetableOpen}
        onClose={() => setTimetableOpen(false)}
        classLevel={activeClass}
        activeSubject={displaySubject}
        language={activeLang}
        onStartStudySlot={(topicPrompt, slotSubject) => {
          restoredForScopeRef.current = `${activeClass}::${normalizeNcertSubject(slotSubject)}`;
          setSelectedSubject(slotSubject);
          void askTeacher(topicPrompt, activeLang, false, {
            classLevel: activeClass,
            subject: slotSubject,
          });
        }}
        onTimetableUpdated={() => {
          setTimetableProgress(getTodayTimetableProgress(activeClass));
        }}
      />

      {activePlan && (
        <PracticeTestModal
          open={testOpen}
          onClose={() => setTestOpen(false)}
          topic={activePlan.title}
          subject={activePlan.subject}
          classLevel={activePlan.classLevel}
          language={activeLang}
          examMode={examMode}
          summary={activePlan.summary}
          keyConcepts={practiceKeyConcepts}
          onReteachConcept={(conceptPrompt) => {
            void askTeacher(conceptPrompt, activeLang, true);
          }}
        />
      )}

      <AnimatePresence>
        {zoomOpen && activeRecord?.diagramUrl && (
          <motion.div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-xs"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setZoomOpen(false)}
          >
            <motion.div
              className="relative max-h-[92dvh] w-full max-w-4xl overflow-auto rounded-2xl border border-white/[0.08] bg-[#161619] p-5 shadow-2xl"
              initial={{ scale: 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => setZoomOpen(false)}
                className="absolute right-4 top-4 inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/[0.08] text-white hover:bg-white/[0.15]"
                aria-label="Close fullscreen diagram"
              >
                <X className="h-4 w-4" />
              </button>
              <h3 className="mb-3 pr-10 text-base font-semibold text-[#F4F4F0]">
                {activeRecord.plan.diagramTitle || activeRecord.plan.title}
              </h3>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={activeRecord.diagramUrl}
                alt={activeRecord.plan.diagramTitle || activeRecord.plan.title}
                className="mx-auto max-h-[78dvh] w-full rounded-xl bg-[#F8FAFC] object-contain p-3"
              />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            className="fixed bottom-24 left-1/2 z-50 w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 rounded-full border border-white/[0.1] bg-[#1C1C20] px-5 py-2.5 text-center text-xs font-medium text-[#F4F4F0] shadow-2xl"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}