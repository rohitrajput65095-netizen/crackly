"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { AuthButton } from "@/components/auth/AuthButton";
import {
  ArrowLeft,
  BookOpen,
  CalendarClock,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  ExternalLink,
  FastForward,
  Flag,
  Globe,
  HelpCircle,
  History,
  LayoutGrid,
  Lightbulb,
  Loader2,
  Maximize2,
  MessageCircleQuestion,
  Mic,
  Minimize2,
  Pause,
  Play,
  Plus,
  RefreshCw,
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
import { MistakeNotebookModal } from "@/components/classroom/MistakeNotebookModal";
import {
  buildPlainTextNotes,
  NotesDrawer,
  type LessonRecordItem,
  type NotesTab,
} from "@/components/classroom/NotesDrawer";
import { PracticeTestModal } from "@/components/classroom/PracticeTestModal";
import {
  InteractiveKeywordBar,
  StepDoubtThread,
  type KeywordExplanationState,
} from "@/components/classroom/StepSmartTools";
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
import { getTodayTimetableProgress } from "@/lib/timetableDb";
import { cn } from "@/lib/utils";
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

const SPEED_OPTIONS = [0.9, 1, 1.15] as const;
const STEP_BREATH_SECONDS = 4;
const BEAT_GAP_MS = 450;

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
    webToggleBtn: "Live Web Search",
    webSearchAction: "Search Web",
    webSearching: "Searching live web...",
    webBadge: "LIVE WEB ANSWER",
    webSources: "Verified Sources",
    webConvertLesson: "Teach as Full Lesson",
    webPlaceholder: "Search latest CBSE/NCERT updates, exam dates, or live facts...",
    listeningPlaceholder: "Listening...",
    aiDisclaimer:
      "Crackly is AI and can make mistakes. Verify important answers with NCERT.",
    webDisclaimer:
      "Crackly is an AI tutor and can make mistakes. Please verify important formulas, final answers, and exam updates with your NCERT textbook or official portals (cbse.gov.in, ncert.nic.in, nta.ac.in).",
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
    clearedToast: "Cleared unstarred history for this subject.",
    heroTitle: "Ask a concept, diagram, or numerical",
    recentHeading: "Recent History",
    loadingTitle: "Preparing your step-by-step lesson...",
    cancel: "Cancel",
    errorTitle: "Couldn't load lesson",
    loadFailFallback: "Something went wrong. Please try again.",
    serverConnError: "Could not reach server. Make sure dev server is running.",
    inputPlaceholder: "Type or ask a topic, diagram, or question...",
    doubtPlaceholder: "Ask about this lesson or type a new topic...",
    teachBtn: "Teach",
    askDoubtBtn: "Ask",
    modeStepDoubt: "Ask on Step",
    modeNewTopic: "New Topic",
    tapKeywordHint: "Tap any term",
    stepDoubtsHeading: "Your Doubts on This Step",
    doubtFail: "Could not answer doubt. Please try again.",
    retryBtn: "Try Again",
    hearStep: "Play",
    stopVoice: "Pause",
    loadingVoice: "Loading...",
    tapToHear: "Tap to Play",
    speakingNow: "Speaking",
    readyToSpeak: "Ready",
    voiceOn: "Voice On",
    voiceOff: "Muted",
    autoOn: "Auto",
    autoOff: "Manual",
    nextInPrefix: "Next step in",
    recapInPrefix: "Check & Recap in",
    skipNowBtn: "Skip",
    stayHereBtn: "Stay",
    focusBtn: "Focus",
    overviewBtn: "Overview",
    finishLessonBtn: "Finish",
    givenTitle: "GIVEN VALUES",
    intuitionTitle: "Big Picture",
    watchOutLabel: "Topper's Tip",
    takeawayLabel: "Key Takeaway",
    simplerBtn: "Explain simpler",
    simplerLabel: "Simple Analogy",
    howHappened: "See micro-steps",
    hideBreakdown: "Hide micro-steps",
    whyLabel: "Why This Matters",
    toQuizBtn: "Check & Recap",
    finalAnsBadge: "VERIFIED FINAL ANSWER",
    reExplainZero: "Re-teach this step from zero",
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
    webToggleBtn: "Live Web Search",
    webSearchAction: "Web Search",
    webSearching: "Live internet par search ho raha hai...",
    webBadge: "LIVE WEB ANSWER",
    webSources: "Verified Sources",
    webConvertLesson: "Full Lesson Me Padhao",
    webPlaceholder: "Latest CBSE/NCERT updates, exam dates ya live info search karo...",
    listeningPlaceholder: "Sun raha hoon...",
    aiDisclaimer:
      "Crackly AI hai aur isse galti ho sakti hai. Zaroori answers NCERT se verify karein.",
    webDisclaimer:
      "Crackly ek AI tutor hai aur isse galtiyan ho sakti hain. Important formulas, final answers aur exam updates apni NCERT textbook ya official websites (cbse.gov.in, ncert.nic.in, nta.ac.in) se zaroor check karein.",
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
    clearedToast: "Is subject ki unstarred history saaf ho gayi.",
    heroTitle: "Concept samjho, diagram dekho ya question solve karo",
    recentHeading: "Recent History",
    loadingTitle: "Step-by-step lesson taiyaar ho raha hai...",
    cancel: "Cancel",
    errorTitle: "Load nahi ho paaya",
    loadFailFallback: "Kuch gadbad ho gayi. Ek baar dubara try karo.",
    serverConnError: "Server se connection fail hua. Dev server check karo.",
    inputPlaceholder: "Topic likho ya question paste karo...",
    doubtPlaceholder: "Is lesson par doubt poochho ya naya topic likho...",
    teachBtn: "Padhao",
    askDoubtBtn: "Ask",
    modeStepDoubt: "Is Step Par Doubt",
    modeNewTopic: "Naya Topic",
    tapKeywordHint: "Term par tap karo",
    stepDoubtsHeading: "Is Step Par Tumhare Doubts",
    doubtFail: "Doubt ka jawab load nahi ho paaya. Dubara try karo.",
    retryBtn: "Dubara Try Karo",
    hearStep: "Play",
    stopVoice: "Pause",
    loadingVoice: "Loading...",
    tapToHear: "Tap to Play",
    speakingNow: "Speaking",
    readyToSpeak: "Ready",
    voiceOn: "Voice On",
    voiceOff: "Muted",
    autoOn: "Auto",
    autoOff: "Manual",
    nextInPrefix: "Agla step",
    recapInPrefix: "Check & Recap",
    skipNowBtn: "Skip",
    stayHereBtn: "Ruko",
    focusBtn: "Focus",
    overviewBtn: "Overview",
    finishLessonBtn: "Finish",
    givenTitle: "GIVEN VALUES",
    intuitionTitle: "Big Picture",
    watchOutLabel: "Topper's Tip",
    takeawayLabel: "Key Takeaway",
    simplerBtn: "Aur easy karo",
    simplerLabel: "Aasaan Bhasha Me",
    howHappened: "Baby steps dekho",
    hideBreakdown: "Baby steps band karo",
    whyLabel: "Kyun Important Hai?",
    toQuizBtn: "Check & Recap",
    finalAnsBadge: "VERIFIED FINAL ANSWER",
    reExplainZero: "Is step ko zero se fir padhao",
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
    webToggleBtn: "लाइव वेब सर्च",
    webSearchAction: "वेब खोजें",
    webSearching: "इंटरनेट पर ताज़ा जानकारी खोज रहे हैं...",
    webBadge: "लाइव वेब उत्तर",
    webSources: "सत्यापित स्रोत",
    webConvertLesson: "पूरा लेसन पढ़ाएं",
    webPlaceholder: "ताज़ा CBSE/NCERT अपडेट, परीक्षा तारीख या वेब जानकारी पूछें...",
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
    clearedToast: "इस विषय की अन-स्टार हिस्ट्री साफ की गई।",
    heroTitle: "डायग्राम देखें, कॉन्सेप्ट समझें या प्रश्न हल करें",
    recentHeading: "हाल की पढ़ाई",
    loadingTitle: "स्टेप-बाय-स्टेप लेसन तैयार हो रहा है...",
    cancel: "रद्द करें",
    errorTitle: "लोड नहीं हो पाया",
    loadFailFallback: "कृपया एक बार फिर से कोशिश करें।",
    serverConnError: "सर्वर से संपर्क नहीं हो पाया।",
    inputPlaceholder: "विषय या प्रश्न लिखें...",
    doubtPlaceholder: "इस लेसन पर डाउट पूछें या नया विषय लिखें...",
    teachBtn: "पढ़ाओ",
    askDoubtBtn: "पूछें",
    modeStepDoubt: "इस स्टेप पर डाउट",
    modeNewTopic: "नया टॉपिक",
    tapKeywordHint: "शब्द पर टैप करें",
    stepDoubtsHeading: "इस स्टेप पर आपके डाउट्स",
    doubtFail: "डाउट का उत्तर नहीं मिल पाया। फिर प्रयास करें।",
    retryBtn: "फिर से कोशिश करें",
    hearStep: "सुनें",
    stopVoice: "रोकें",
    loadingVoice: "लोड...",
    tapToHear: "सुनें",
    speakingNow: "बोल रहे हैं",
    readyToSpeak: "तैयार",
    voiceOn: "आवाज़ चालू",
    voiceOff: "बंद",
    autoOn: "ऑटो",
    autoOff: "मैनुअल",
    nextInPrefix: "अगला स्टेप",
    recapInPrefix: "चेक व रीकैप",
    skipNowBtn: "बढ़ें",
    stayHereBtn: "रुकें",
    focusBtn: "फोकस",
    overviewBtn: "ओवरव्यू",
    finishLessonBtn: "समाप्त",
    givenTitle: "दिए गए मान",
    intuitionTitle: "मुख्य सिद्धांत",
    watchOutLabel: "टॉपर टिप",
    takeawayLabel: "मुख्य बिंदु",
    simplerBtn: "और आसान करें",
    simplerLabel: "आसान उदाहरण",
    howHappened: "छोटे स्टेप्स देखें",
    hideBreakdown: "बंद करें",
    whyLabel: "क्यों ज़रूरी है?",
    toQuizBtn: "चेक और रीकैप",
    finalAnsBadge: "सत्यापित अंतिम उत्तर",
    reExplainZero: "इस स्टेप को शुरुआत से फिर समझाएं",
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

function looksLikeLiveWebQuery(raw: string): boolean {
  const text = raw.trim();
  if (!text) return false;
  return /\b(latest|current\s+affairs?|today'?s?|aaj\s+ka|2026|2027|2028|date\s*sheet|datesheet|admit\s*card|result\s+date|exam\s+date|deleted\s+syllabus|rationali[sz]ed\s+syllabus|new\s+syllabus|official\s+(?:circular|notice|notification|website)|cbse\s+(?:update|news|sample\s+paper|circular|pattern)|nta\s+(?:update|notice|exam)|jee\s+(?:main|advanced)\s+202[6-8]|neet\s+202[6-8]|cuet\s+202[6-8]|cutoff|cut-off|rank\s+predictor|search\s+(?:online|web|google)|browse\s+web|google\s+karo)\b/i.test(
    text
  );
}

const DOUBT_STOP_WORDS = new Set([
  "what",
  "is",
  "are",
  "the",
  "a",
  "an",
  "of",
  "in",
  "on",
  "to",
  "for",
  "and",
  "or",
  "with",
  "by",
  "from",
  "how",
  "why",
  "can",
  "you",
  "me",
  "tell",
  "explain",
  "teach",
  "about",
  "kya",
  "hai",
  "hota",
  "hoti",
  "kaise",
  "kyun",
  "kyu",
  "batao",
  "samjhao",
  "padhao",
  "mujhe",
  "muje",
  "ke",
  "ka",
  "ki",
  "ko",
  "se",
  "me",
  "mein",
  "par",
  "pe",
  "ek",
  "yeh",
  "ye",
  "woh",
  "wo",
  "sir",
  "maam",
  "mam",
  "please",
  "bhai",
  "all",
  "sare",
  "saare",
  "full",
  "chapter",
  "topic",
  "question",
  "ncert",
]);

function looksLikeNewTopicOrQuestion(
  raw: string,
  activePlan: LessonPlan | null
): boolean {
  const text = raw.trim();
  if (!text || !activePlan) return false;

  const explicitStepDoubtRe =
    /\b(this\s+step|is\s+step|iss\s+step|yeh\s+step|ye\s+step|is\s+question|iss\s+question|is\s+sawaal|step\s*\d+|upar|above|pehle\s+wala|last\s+line|previous\s+step|kaise\s+aaya|kaha[n]?\s+se\s+aaya|kyu[n]?\s+(?:kiya|hua|likha|aaya|liya|hota)|why\s+(?:did|is\s+this|are\s+we|do\s+we|not)|how\s+(?:did\s+(?:you|we)|do\s+we\s+get|is\s+this)|samajh\s+n(?:ahi|hi)|nhi\s+samjha|didn'?t\s+understand|explain\s+(?:again|this|more|simpler)|dubara|dobara|phir\s+se|fir\s+se|repeat|aur\s+(?:easy|simple)|short\s+(?:me|trick)|shortcut|iska|iske|isme|yaha[n]?\s+par)\b/i;

  if (explicitStepDoubtRe.test(text)) return false;

  const strongNewQuestionRe =
    /\\int|\\frac|\\sum|\\lim|\\vec|\\hat|\b(solve\s+(?:the|for|this|using)?|evaluate|simplify|factori[sz]e|find\s+the\s+(?:value|area|shortest|equation|derivative|integral|probability|distance|volume|roots|sum|limit|maximum|minimum)|maximize|minimize|maximise|minimise|subject\s+to|prove\s+that|calculate\s+the|integrate|differentiate|all\s+formulas?|saare?\s+formulas?|sare\s+formulas?|sabhi\s+formulas?|formula\s+(?:sheet|list|chart|table)|named\s+reactions?|all\s+reactions?|draw\s+(?:a|the)?|well[-\s]?label(?:led|ed)?|diagram\s+of|class\s*\d{1,2})\b/i;

  if (strongNewQuestionRe.test(text)) return true;

  const hasMultipleEquations = (text.match(/=/g)?.length ?? 0) >= 2;
  const isLongWordProblem =
    text.length >= 75 &&
    /\d/.test(text) &&
    /\b(contains|drawn|random|probability|speed|distance|train|boat|ratio|percent|%|radius|height|triangle|circle|parabola|ellipse|matrix|matrices|vector|force|mass|velocity|charge|current|resistance|voltage|molarity|molality|solution|reaction|emf|half[-\s]?life|find|what\s+is\s+the)\b/i.test(
      text
    );

  if (hasMultipleEquations || isLongWordProblem) return true;

  const lessonCorpus = [
    activePlan.title,
    activePlan.summary,
    activePlan.problemStatement ?? "",
    ...activePlan.keyTerms.map((k) => k.term),
    ...activePlan.steps.map(
      (s) => `${s.title} ${s.boardHeading} ${s.explanation}`
    ),
  ]
    .join(" ")
    .toLowerCase();

  const contentWords = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !DOUBT_STOP_WORDS.has(w));

  if (contentWords.length === 0) return false;
  return contentWords.filter((w) => lessonCorpus.includes(w)).length === 0;
}

function FormattedWebAnswer({ text }: { text: string }) {
  const lines = text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  return (
    <div className="space-y-2.5 text-[15px] leading-relaxed text-slate-800">
      {lines.map((line, idx) => {
        const bulletMatch = /^[-*•]\s+(.*)$/.exec(line);
        if (bulletMatch) {
          return (
            <div key={idx} className="flex items-start gap-2.5 pl-1">
              <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-blue-600" />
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
              className="pt-1 text-base font-black tracking-tight text-slate-950"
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

function CompactWaveform({ active }: { active: boolean }) {
  const bars = [40, 85, 60, 100, 50];
  return (
    <div className="flex h-4 items-center gap-[2.5px]" aria-hidden="true">
      {bars.map((h, i) => (
        <span
          key={i}
          className={cn(
            "w-[2.5px] rounded-full transition-all duration-300",
            active ? "animate-voice-bar bg-blue-600" : "bg-slate-300"
          )}
          style={{
            height: active ? `${h}%` : `${Math.round(h * 0.4)}%`,
            animationDelay: `${i * 0.12}s`,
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
  const autoAdvanceIntervalRef = useRef<number | null>(null);
  const promptInputRef = useRef<HTMLTextAreaElement | null>(null);
  const suppressAutoSpeakRef = useRef(false);
  const historyRef = useRef<SavedLessonRecord[]>([]);
  const roadmapsRef = useRef<Record<string, LessonRoadmap>>({});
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
  const [askDrawerOpen, setAskDrawerOpen] = useState(false);
  const [planMenuOpen, setPlanMenuOpen] = useState(false);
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
  const [inputMode, setInputMode] = useState<"doubt" | "new">("new");
  const [manualModeLock, setManualModeLock] = useState(false);
  const [webSearchMode, setWebSearchMode] = useState(false);
  const [webSearching, setWebSearching] = useState(false);
  const [webResult, setWebResult] = useState<WebSearchResultState | null>(null);
  const [doubtLoadingQ, setDoubtLoadingQ] = useState<string | null>(null);
  const [activeKeyword, setActiveKeyword] =
    useState<KeywordExplanationState | null>(null);

  // 2-Stage Planning & Streaming State
  const [loading, setLoading] = useState(false);
  const [planningPhase, setPlanningPhase] = useState<PlanningPhase>("idle");
  const [planningTopic, setPlanningTopic] = useState("");
  const [planningRoadmap, setPlanningRoadmap] = useState<LessonRoadmap | null>(
    null
  );
  const [roadmapsById, setRoadmapsById] = useState<
    Record<string, LessonRoadmap>
  >({});
  const [loadingStepNumber, setLoadingStepNumber] = useState<number | null>(
    null
  );
  const [wrapupLoading, setWrapupLoading] = useState(false);
  const [lastAttemptTopic, setLastAttemptTopic] = useState("");
  const [elapsedSec, setElapsedSec] = useState(0);
  const [errorInfo, setErrorInfo] = useState<string | null>(null);

  // Beat-by-Beat Classroom Stream State
  const [history, setHistory] = useState<SavedLessonRecord[]>([]);
  const [activeRecordId, setActiveRecordId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<ClassroomViewMode>("board");
  const [activeStepIndex, setActiveStepIndex] = useState(0);
  const [unlockedStepCount, setUnlockedStepCount] = useState(1);
  const [activeBeatIndex, setActiveBeatIndex] = useState(0);
  const [revealedBeatCount, setRevealedBeatCount] = useState(1);
  const [wrapupUnlocked, setWrapupUnlocked] = useState(false);
  const [lessonFinished, setLessonFinished] = useState(false);

  const [deepDetailMode, setDeepDetailMode] = useState(false);
  const [expandedBreakdowns, setExpandedBreakdowns] = useState<
    Record<number, boolean>
  >({});
  const [showSimpler, setShowSimpler] = useState(false);

  // Voice & Flow Control State
  const [voiceOn, setVoiceOn] = useState(true);
  const [autoAdvance, setAutoAdvance] = useState(true);
  const [nextCountdown, setNextCountdown] = useState<{
    seconds: number;
    target: "step" | "wrapup";
  } | null>(null);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [voiceLoading, setVoiceLoading] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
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

  const activeLang: LanguageMode = mounted ? language : "hinglish";
  const ui = UI_COPY[activeLang];
  const activeClass = mounted ? (selectedClass ?? 10) : 10;
  const displaySubject = mounted ? selectedSubject : null;

  const activeScopeKey = `${activeClass}::${normalizeNcertSubject(displaySubject)}`;

  const classHistory = useMemo(
    () =>
      history.filter(
        (item) =>
          item.plan.classLevel === activeClass &&
          subjectsMatch(item.plan.subject, displaySubject)
      ),
    [history, activeClass, displaySubject]
  );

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

  const activeRecord =
    history.find((item) => item.id === activeRecordId) ?? null;
  const activePlan = activeRecord?.plan ?? null;
  const activeRoadmap = activeRecordId
    ? (roadmapsById[activeRecordId] ?? null)
    : null;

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
      return `~${Number.isInteger(m) ? m : m.toFixed(1)} min`;
    }
    if (activePlan?.estimatedMinutes) {
      const m = activePlan.estimatedMinutes;
      return `~${Number.isInteger(m) ? m : m.toFixed(1)} min`;
    }
    if (!activePlan || activePlan.steps.length === 0) return null;
    const totalWords = activePlan.steps.reduce((sum, s) => {
      const spoken =
        activeRecordLang === "hinglish" ? s.voiceScript || s.speech : s.speech;
      return sum + spoken.trim().split(/\s+/).filter(Boolean).length;
    }, 0);
    const estMin = Math.max(1.5, Math.min(8, totalWords / 135));
    const rounded = Math.round(estMin * 2) / 2;
    return `~${Number.isInteger(rounded) ? rounded : rounded.toFixed(1)} min`;
  }, [activeRoadmap, activePlan, activeRecordLang]);

  const autoDetectedWebQuery = useMemo(
    () =>
      Boolean(
        !webSearchMode &&
          !manualModeLock &&
          draftTopic.trim() &&
          looksLikeLiveWebQuery(draftTopic)
      ),
    [webSearchMode, manualModeLock, draftTopic]
  );

  const willRunWebSearch = webSearchMode || autoDetectedWebQuery;

  const autoDetectedNewTopic = useMemo(
    () =>
      Boolean(
        activePlan &&
          activeSpokenStep &&
          !manualModeLock &&
          !willRunWebSearch &&
          draftTopic.trim() &&
          looksLikeNewTopicOrQuestion(draftTopic, activePlan)
      ),
    [activePlan, activeSpokenStep, manualModeLock, willRunWebSearch, draftTopic]
  );

  const effectiveInputMode: "doubt" | "new" =
    !activePlan || !activeSpokenStep || willRunWebSearch
      ? "new"
      : manualModeLock
        ? inputMode
        : autoDetectedNewTopic
          ? "new"
          : inputMode;

  const teacherDisplayName = getTeacherLabel(teacher.id, activeRecordLang);

  const clearAutoAdvance = useCallback(() => {
    if (autoAdvanceTimerRef.current !== null) {
      window.clearTimeout(autoAdvanceTimerRef.current);
      autoAdvanceTimerRef.current = null;
    }
    if (autoAdvanceIntervalRef.current !== null) {
      window.clearInterval(autoAdvanceIntervalRef.current);
      autoAdvanceIntervalRef.current = null;
    }
    setNextCountdown(null);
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
  }, [clearAutoAdvance]);

  // Restore last active lesson for this Class + Subject scope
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

      setActiveRecordId(target.id);
      setActiveStepIndex(clampedStep);
      setUnlockedStepCount(Math.max(1, target.plan.steps.length));
      setActiveBeatIndex(0);
      setRevealedBeatCount(beatsLen);
      setWrapupUnlocked(false);
      setLessonFinished(false);
      setQuizAnswers(target.quizAnswers ?? {});
      setLanguage(target.language);
      setInputMode("doubt");
      setManualModeLock(false);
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
      setInputMode("new");
      setManualModeLock(false);
    }
  }, [
    historyReady,
    mounted,
    activeClass,
    displaySubject,
    activeScopeKey,
    setLanguage,
  ]);

  // Persist lesson progress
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
    setShowSimpler(false);
    setActiveKeyword(null);
    setPlanMenuOpen(false);
    keywordReqIdRef.current += 1;
  }, [activeStepIndex, activeRecordId, clearAutoAdvance]);

  const mic = useVoiceInput({
    language: activeLang,
    onInterim: (spoken) => {
      const base = voiceBaseDraftRef.current;
      setDraftTopic(base ? `${base} ${spoken}` : spoken);
    },
    onFinal: (spoken) => {
      const base = voiceBaseDraftRef.current;
      const merged = base ? `${base} ${spoken}` : spoken;
      setDraftTopic(merged);
      window.setTimeout(() => promptInputRef.current?.focus(), 40);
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

  const handleToggleMic = () => {
    if (mic.listening) {
      mic.stop();
      return;
    }
    stopAudio();
    voiceBaseDraftRef.current = draftTopic.trim();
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

  // =========================================================================
  // 2-STAGE ON-DEMAND & BACKGROUND STEP / WRAPUP FETCHERS (DEDUPLICATED)
  // =========================================================================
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
              classLevel: roadmap.classLevel,
              stream: storeNow.selectedStream,
              subject: roadmap.subject,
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
              diagramLabels: roadmap.diagramLabels.map((l) => l.name),
              diagramFocusHint: outline.diagramFocus ?? null,
            }),
          });

          const data = (await res.json()) as TeachStepApiResponse;
          if (!res.ok || !data.ok) return null;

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

      const hasWrapupAlready =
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
              finalAnswer: latestRec.plan.finalAnswer ?? null,
            }),
          });

          const data = (await res.json()) as TeachWrapupApiResponse;
          if (!res.ok || !data.ok) return null;

          const w = data.wrapup;
          setHistory((prev) =>
            prev.map((rec) => {
              if (rec.id !== recordId) return rec;
              const updated: SavedLessonRecord = {
                ...rec,
                updatedAt: Date.now(),
                plan: {
                  ...rec.plan,
                  finalAnswer: w.finalAnswer ?? rec.plan.finalAnswer,
                  verificationNote:
                    w.verificationNote ?? rec.plan.verificationNote,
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
                },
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

  // =========================================================================
  // AUDIO ENGINE (DEDUPLICATED PREFETCH + ZERO DOUBLE-START)
  // =========================================================================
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
          const res = await fetch("/api/speak", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ text, teacherId, language: langForVoice }),
          });
          if (!res.ok) return null;
          const blob = await res.blob();
          if (!audioCacheRef.current[cacheKey]) {
            audioCacheRef.current[cacheKey] = URL.createObjectURL(blob);
          }
          return audioCacheRef.current[cacheKey];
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
        setToast(`Step ${targetIdx + 1} load nahi ho paaya. Dubara try karo.`);
        return;
      }

      if (!autoPlay) suppressAutoSpeakRef.current = true;
      lastSpokenKeyRef.current = null;
      setWrapupUnlocked(false);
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
    setLessonFinished(true);
    setPlanMenuOpen(false);
    if (activeRecordId) {
      setUnlockedStepCount((prev) => Math.max(prev, totalPlannedSteps));
      void ensureWrapupLoaded(activeRecordId, true);
    }
  }, [
    clearAutoAdvance,
    stopAudio,
    activeRecordId,
    totalPlannedSteps,
    ensureWrapupLoaded,
  ]);

  const startCountdownToNext = useCallback(
    (target: "step" | "wrapup") => {
      clearAutoAdvance();
      let remaining = STEP_BREATH_SECONDS;
      setNextCountdown({ seconds: remaining, target });

      autoAdvanceIntervalRef.current = window.setInterval(() => {
        remaining -= 1;
        if (remaining > 0) {
          setNextCountdown({ seconds: remaining, target });
        } else {
          clearAutoAdvance();
          if (target === "step") {
            void navigateToStep(activeStepIndex + 1, 0, true);
          } else {
            openWrapupSection();
          }
        }
      }, 1000);
    },
    [clearAutoAdvance, navigateToStep, activeStepIndex, openWrapupSection]
  );

  const handleBeatFinished = useCallback(() => {
    if (!autoAdvance || !activePlan || wrapupUnlocked) return;

    if (activeBeatIndex + 1 < activeStepBeats.length) {
      clearAutoAdvance();
      autoAdvanceTimerRef.current = window.setTimeout(() => {
        const nextBeat = activeBeatIndex + 1;
        setActiveBeatIndex(nextBeat);
        setRevealedBeatCount((prev) => Math.max(prev, nextBeat + 1));
      }, BEAT_GAP_MS);
      return;
    }

    if (activeStepIndex + 1 < totalPlannedSteps) {
      startCountdownToNext("step");
      return;
    }

    startCountdownToNext("wrapup");
  }, [
    autoAdvance,
    activePlan,
    wrapupUnlocked,
    activeBeatIndex,
    activeStepBeats.length,
    clearAutoAdvance,
    activeStepIndex,
    totalPlannedSteps,
    startCountdownToNext,
  ]);

  // Keep latest beat-end handler in ref so audio callbacks never go stale or restart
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
      const utterance = new SpeechSynthesisUtterance(text);
      const voices = window.speechSynthesis.getVoices();
      const preferHindi =
        langForVoice === "hindi" || langForVoice === "hinglish";
      const preferred =
        voices.find((v) =>
          preferHindi
            ? v.lang.toLowerCase().startsWith("hi")
            : v.lang.toLowerCase() === "en-in"
        ) ??
        voices.find((v) => v.lang.toLowerCase().startsWith("en")) ??
        voices[0];
      if (preferred) utterance.voice = preferred;
      utterance.lang = preferHindi ? "hi-IN" : "en-IN";
      utterance.rate = playbackRate;
      utterance.onstart = () => {
        setIsSpeaking(true);
        setAutoplayBlocked(false);
      };
      utterance.onend = () => {
        setIsSpeaking(false);
        onDone?.();
      };
      utterance.onerror = () => setIsSpeaking(false);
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
        audio.onplay = () => setIsSpeaking(true);
        audio.onpause = () => {
          if (audio.ended || audio.currentTime === 0) setIsSpeaking(false);
        };
        audio.onended = () => {
          setIsSpeaking(false);
          if (myAudioId === audioReqIdRef.current) onDone?.();
        };
        audio.onerror = () => {
          setIsSpeaking(false);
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

  // EFFECT A: Background Step & Wrapup Prefetch (isolated so it never restarts audio)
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

  // EFFECT B: Beat Playback & Next-Beat Audio Prefetch (strictly keyed — ZERO double-start!)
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

    // Silently prefetch next 2 beats in background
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
            let nextRec: SavedLessonRecord;
            if (!res.ok || !data.ok) {
              nextRec = {
                ...r,
                diagramLoading: false,
                diagramError: !data.ok ? data.message : ui.diagramFail,
              };
            } else {
              nextRec = {
                ...r,
                diagramLoading: false,
                diagramUrl: data.imageDataUrl,
                diagramError: null,
                updatedAt: Date.now(),
              };
            }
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
      setWebResult(null);
      setErrorInfo(null);
      setViewMode("board");
      setLanguage(rec.language);
      setActiveRecordId(rec.id);
      setLastActiveLessonId(rec.id);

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
      setShowSimpler(false);
      setInputMode("doubt");
      setManualModeLock(false);

      if (
        rec.plan.needsDiagram &&
        !rec.plan.visualSpec &&
        !rec.diagramUrl &&
        !rec.diagramLoading
      ) {
        void fetchDiagramForRecord(rec.id, rec.plan, rec.topicQuery);
      }
    },
    [fetchDiagramForRecord, setLanguage, stopAudio]
  );

  // =========================================================================
  // 2-STAGE FAST ASK TEACHER (Roadmap -> Step 1 -> Silent Background Prefetch)
  // =========================================================================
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
    setPlanMenuOpen(false);
    setWebResult(null);
    setManualModeLock(false);

    const storeNow = useAppStore.getState();
    const targetLang = overrideLang ?? storeNow.language ?? activeLang;
    const targetClassLevel =
      overrideMeta?.classLevel ?? storeNow.selectedClass ?? 10;
    const targetSubject =
      overrideMeta?.subject ?? storeNow.selectedSubject ?? "General";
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
    setShowSimpler(false);
    setExpandedBreakdowns({});
    setWrapupUnlocked(false);
    setLessonFinished(false);
    setViewMode("board");

    try {
      // STAGE 1: Fast ~3-5s Roadmap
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
      const roadmapData = (await roadmapRes.json()) as TeachRoadmapApiResponse;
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
        const fullData = (await fullRes.json()) as TeachApiResponse;
        if (myReqId !== requestIdRef.current) return;
        if (!fullRes.ok || !fullData.ok) {
          setErrorInfo(!fullData.ok ? fullData.message : copy.loadFailFallback);
          return;
        }

        setQuota(consumeDailyDoubt());
        const now = Date.now();
        const recordId = `ai_${now.toString(36)}`;
        const wantsVisualDiagram =
          !fullData.lesson.visualSpec &&
          (fullData.lesson.needsDiagram ||
            /\b(ray\s+diagram|convex\s+lens|concave\s+lens|capacitor|resistor|circuit|projectile|draw\s+a|labelled\s+diagram)\b/i.test(
              clean
            ));

        const record: SavedLessonRecord = {
          id: recordId,
          topicQuery: clean,
          language: targetLang,
          model: fullData.model,
          plan: {
            ...fullData.lesson,
            needsDiagram: wantsVisualDiagram,
            classLevel: targetClassLevel,
          },
          diagramUrl: null,
          diagramError: null,
          diagramLoading: wantsVisualDiagram,
          createdAt: now,
          updatedAt: now,
          starred: false,
          lastStageIndex: 0,
          lastRevealedCount: 1,
          quizAnswers: {},
          stepDoubts: {},
        };

        historyRef.current = [record, ...historyRef.current];
        setHistory((prev) => [record, ...prev]);
        setActiveRecordId(recordId);
        setLastActiveLessonId(recordId);
        setActiveStepIndex(0);
        setUnlockedStepCount(1);
        setActiveBeatIndex(0);
        setRevealedBeatCount(1);
        setNotesTab("notes");
        setInputMode("doubt");
        void saveLessonRecord(record);
        if (wantsVisualDiagram) {
          void fetchDiagramForRecord(recordId, record.plan, clean);
        }
        return;
      }

      const roadmap = roadmapData.roadmap;
      setPlanningRoadmap(roadmap);
      setPlanningPhase("preparing_step1");

      // STAGE 2: Fetch Step 1 immediately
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
      const step1Data = (await step1Res.json()) as TeachStepApiResponse;
      if (myReqId !== requestIdRef.current) return;
      if (!step1Res.ok || !step1Data.ok) {
        setErrorInfo(!step1Data.ok ? step1Data.message : copy.loadFailFallback);
        return;
      }

      setQuota(consumeDailyDoubt());

      const now = Date.now();
      const recordId = `ai_${now.toString(36)}`;
      const wantsVisualDiagram =
        !roadmap.visualSpec &&
        (roadmap.needsDiagram ||
          /\b(ray\s+diagram|convex\s+lens|concave\s+lens|capacitor|resistor|circuit|projectile|draw\s+a|labelled\s+diagram)\b/i.test(
            clean
          ));

      const initialPlan: LessonPlan = {
        mode: roadmap.mode,
        syllabusCheck: roadmap.syllabusCheck,
        visualSpec: roadmap.visualSpec ?? null,
        title: roadmap.title,
        subject: roadmap.subject,
        classLevel: targetClassLevel,
        summary: roadmap.summary,
        problemStatement: roadmap.problemStatement ?? null,
        conceptIntuition: roadmap.conceptIntuition ?? null,
        givenData: roadmap.givenData ?? [],
        finalAnswer: null,
        verificationNote: null,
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
          examAnswer: null,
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

      const record: SavedLessonRecord = {
        id: recordId,
        topicQuery: clean,
        language: targetLang,
        model: step1Data.model,
        plan: initialPlan,
        diagramUrl: null,
        diagramError: null,
        diagramLoading: wantsVisualDiagram,
        createdAt: now,
        updatedAt: now,
        starred: false,
        lastStageIndex: 0,
        lastRevealedCount: 1,
        quizAnswers: {},
        stepDoubts: {},
      };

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
      setInputMode("doubt");
      setManualModeLock(false);
      void saveLessonRecord(record);

      if (wantsVisualDiagram) {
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
          classLevel: activeClass,
          subject: displaySubject ?? "General",
          language: activeLang,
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

  // Pending Demo Lesson handoff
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
    const wantsDiagram = Boolean(demo.plan.needsDiagram && !demo.plan.visualSpec);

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
    setInputMode("doubt");
    setManualModeLock(false);
    void saveLessonRecord(record);

    if (wantsDiagram) {
      void fetchDiagramForRecord(record.id, demo.plan, topicQuery);
    }
  }, [historyReady, openSavedRecord, fetchDiagramForRecord, setLanguage]);

  // Pending Photo Scan handoff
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
    const targetClass = payload.detectedClass ?? activeClass;
    const targetSub =
      payload.detectedSubject && payload.detectedSubject !== "General"
        ? payload.detectedSubject
        : displaySubject;

    restoredForScopeRef.current = `${targetClass}::${normalizeNcertSubject(targetSub)}`;

    if (payload.detectedClass) setSelectedClass(payload.detectedClass);
    if (payload.detectedSubject && payload.detectedSubject !== "General") {
      setSelectedSubject(payload.detectedSubject);
    }
    setInputMode("new");
    setManualModeLock(false);
    void askTeacher(payload.text, activeLang, false, {
      classLevel: payload.detectedClass ?? undefined,
      subject:
        payload.detectedSubject && payload.detectedSubject !== "General"
          ? payload.detectedSubject
          : undefined,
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
    if (!clean || !activeRecord || !activePlan || !activeSpokenStep) return;

    const latestQuota = getDailyQuotaState();
    if (!latestQuota.canAsk) {
      setQuota(latestQuota);
      openPricingModal("limit");
      return;
    }

    mic.stop();
    const targetRecordId = activeRecord.id;
    const stepNum = activeSpokenStep.stepNumber;
    stopAudio();
    setDraftTopic("");
    setManualModeLock(false);
    setDoubtLoadingQ(clean);

    try {
      const res = await fetch("/api/doubt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: clean,
          kind: "step_doubt",
          lessonTitle: activePlan.title,
          stepHeading: activeSpokenStep.boardHeading,
          stepExplanation: activeSpokenStep.explanation,
          subject: activePlan.subject,
          classLevel: activePlan.classLevel,
          teacherId,
          language: activeRecord.language,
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
      setActiveRecordId(null);
      setLastActiveLessonId(null);
      setInputMode("new");
      setManualModeLock(false);
    }
    setToast(ui.deletedToast);
  };

  const handleClearUnstarred = () => {
    const toRemoveIds = new Set(
      classHistory.filter((r) => !r.starred).map((r) => r.id)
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
      setActiveRecordId(null);
      setLastActiveLessonId(null);
      setInputMode("new");
      setManualModeLock(false);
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
    setPlanMenuOpen(false);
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
    setInputMode("new");
    setManualModeLock(false);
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
      stopAudio();
      return;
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
      await navigator.clipboard.writeText(buildPlainTextNotes(activeRecord));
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

  const handlePromptSubmit = () => {
    if (!draftTopic.trim() || loading || webSearching || Boolean(doubtLoadingQ))
      return;
    clearAutoAdvance();
    mic.stop();

    if (willRunWebSearch) {
      setManualModeLock(false);
      void runLiveWebSearch(draftTopic);
      return;
    }

    const shouldAskDoubt =
      effectiveInputMode === "doubt" &&
      (manualModeLock || !looksLikeNewTopicOrQuestion(draftTopic, activePlan));
    setManualModeLock(false);
    if (shouldAskDoubt) {
      void handleAskStepDoubt(draftTopic);
    } else {
      void askTeacher(draftTopic);
    }
  };

  const showSyllabusBanner = Boolean(
    !loading &&
      activeRecord &&
      activePlan?.syllabusCheck &&
      activePlan.syllabusCheck.status !== "in_syllabus" &&
      dismissedSyllabusId !== activeRecord.id
  );

  const currentStepDoubts =
    activeRecord && activeSpokenStep
      ? activeRecord.stepDoubts?.[activeSpokenStep.stepNumber] ?? []
      : [];

  const planStepsList = useMemo(() => {
    if (!activePlan) return [];
    const total = Math.max(
      activePlan.steps.length,
      activeRoadmap?.steps.length ?? 0
    );
    return Array.from({ length: total }, (_, idx) => {
      const loaded = activePlan.steps[idx];
      const outline = activeRoadmap?.steps[idx];
      return {
        idx,
        num: idx + 1,
        title: loaded?.title ?? outline?.title ?? `Step ${idx + 1}`,
        done: wrapupUnlocked || idx < activeStepIndex,
        current: !wrapupUnlocked && idx === activeStepIndex,
      };
    });
  }, [activePlan, activeRoadmap, activeStepIndex, wrapupUnlocked]);

  const progressPct = useMemo(() => {
    if (!activePlan || totalPlannedSteps === 0) return 0;
    if (wrapupUnlocked || lessonFinished) return 100;
    const stepFrac = activeStepIndex / totalPlannedSteps;
    const beatFrac =
      activeStepBeats.length > 0
        ? (activeBeatIndex + 1) / (activeStepBeats.length * totalPlannedSteps)
        : 0;
    return Math.min(99, Math.round((stepFrac + beatFrac) * 100));
  }, [
    activePlan,
    totalPlannedSteps,
    wrapupUnlocked,
    lessonFinished,
    activeStepIndex,
    activeBeatIndex,
    activeStepBeats.length,
  ]);

  const liveCaptionText = activeBeat
    ? activeBeat.speech
    : activeSpokenStep?.speech ?? "";

  const renderPromptBar = (compact = false) => (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        handlePromptSubmit();
      }}
      className={cn(
        "min-w-0 rounded-2xl border bg-white transition",
        compact ? "px-3 py-2" : "px-3.5 py-2.5 shadow-sm",
        mic.listening
          ? "border-rose-500 ring-2 ring-rose-100"
          : willRunWebSearch
            ? "border-blue-600 ring-2 ring-blue-100"
            : "border-slate-300 focus-within:border-blue-600"
      )}
    >
      <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
        <textarea
          ref={promptInputRef}
          rows={1}
          value={draftTopic}
          disabled={loading || webSearching || Boolean(doubtLoadingQ)}
          onChange={(e) => {
            const nextVal = e.target.value;
            setDraftTopic(nextVal);
            if (!nextVal.trim()) setManualModeLock(false);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              handlePromptSubmit();
            }
          }}
          placeholder={
            mic.listening
              ? ui.listeningPlaceholder
              : willRunWebSearch
                ? ui.webPlaceholder
                : effectiveInputMode === "doubt"
                  ? ui.doubtPlaceholder
                  : ui.inputPlaceholder
          }
          className="max-h-28 min-h-8 min-w-0 flex-1 resize-none bg-transparent px-1 py-1 text-[14px] font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none disabled:opacity-60"
        />

        <button
          type="button"
          disabled={loading || webSearching || Boolean(doubtLoadingQ)}
          onClick={handleToggleMic}
          title={ui.micBtn}
          aria-label={ui.micBtn}
          className={cn(
            "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition",
            mic.listening
              ? "animate-pulse bg-rose-500 text-white"
              : "text-slate-600 hover:bg-slate-100 hover:text-slate-950"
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
          disabled={
            !draftTopic.trim() ||
            loading ||
            webSearching ||
            Boolean(doubtLoadingQ)
          }
          className={cn(
            "inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-extrabold transition sm:px-3.5",
            draftTopic.trim() && !loading && !webSearching && !doubtLoadingQ
              ? "bg-blue-600 text-white hover:bg-blue-700"
              : "cursor-not-allowed bg-slate-200 text-slate-500"
          )}
        >
          {loading || webSearching || Boolean(doubtLoadingQ) ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Send className="h-3.5 w-3.5" />
          )}
          {!compact && (
            <span className="hidden sm:inline">
              {willRunWebSearch
                ? ui.webSearchAction
                : effectiveInputMode === "doubt"
                  ? ui.askDoubtBtn
                  : ui.teachBtn}
            </span>
          )}
        </button>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2">
        <button
          type="button"
          disabled={loading || webSearching || Boolean(doubtLoadingQ)}
          onClick={() => {
            mic.stop();
            setScanOpen(true);
          }}
          className="inline-flex h-7 shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11px] font-bold text-slate-700 hover:border-slate-900 hover:text-slate-950"
        >
          <Camera className="h-3.5 w-3.5 text-blue-600" />
          <span>{ui.scanPhotoBtn}</span>
        </button>

        <button
          type="button"
          disabled={loading || webSearching || Boolean(doubtLoadingQ)}
          onClick={() => {
            setWebSearchMode((prev) => !prev);
            promptInputRef.current?.focus();
          }}
          className={cn(
            "inline-flex h-7 shrink-0 items-center gap-1 rounded-lg border px-2.5 text-[11px] font-bold transition",
            willRunWebSearch
              ? "border-blue-600 bg-blue-600 text-white"
              : "border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-900 hover:text-slate-950"
          )}
        >
          <Globe className="h-3.5 w-3.5" />
          <span>{autoDetectedWebQuery ? "Auto: Web" : "Web"}</span>
        </button>

        {activePlan && activeSpokenStep && !loading && !willRunWebSearch && (
          <button
            type="button"
            onClick={() => {
              const nextMode =
                effectiveInputMode === "doubt" ? "new" : "doubt";
              setInputMode(nextMode);
              setManualModeLock(true);
              promptInputRef.current?.focus();
            }}
            className={cn(
              "inline-flex h-7 shrink-0 items-center gap-1 rounded-lg border px-2.5 text-[11px] font-bold transition",
              effectiveInputMode === "doubt"
                ? "border-blue-200 bg-blue-50 text-blue-700"
                : "border-slate-200 bg-slate-50 text-slate-700"
            )}
          >
            {effectiveInputMode === "doubt" ? (
              <>
                <MessageCircleQuestion className="h-3.5 w-3.5" />
                <span>Step {activeSpokenStep.stepNumber}</span>
              </>
            ) : (
              <>
                <Plus className="h-3.5 w-3.5" />
                <span>
                  {autoDetectedNewTopic ? "Auto: New" : ui.modeNewTopic}
                </span>
              </>
            )}
          </button>
        )}
      </div>
    </form>
  );

  return (
    <div
      className="flex min-h-dvh w-full flex-col overflow-x-clip bg-[#F8FAFC] text-slate-900"
      style={{
        backgroundImage: "radial-gradient(#CBD5E1 0.9px, transparent 0.9px)",
        backgroundSize: "24px 24px",
      }}
    >
      {/* =====================================================================
          ULTRA-CLEAN SINGLE-ROW TOP HEADER (NO DUPLICATE CONTROLS)
      ===================================================================== */}
      <header className="sticky top-0 z-30 flex h-14 w-full items-center justify-between gap-2 border-b border-slate-200/90 bg-white/95 px-3 backdrop-blur-md sm:px-5">
        {/* Left: Back + Brand + Compact Lesson Plan Pill */}
        <div className="relative flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={handleBackNavigation}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 transition hover:border-slate-900 hover:text-slate-950"
            aria-label="Go back"
            title="Back"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>

          <CracklyLogo size="sm" animate={false} className="shrink-0" />

          {activePlan && !loading && (
            <button
              type="button"
              onClick={() => setPlanMenuOpen((p) => !p)}
              className="flex min-w-0 max-w-[200px] items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-left text-xs transition hover:border-slate-400 sm:max-w-[340px]"
            >
              <span className="shrink-0 rounded-full bg-blue-600 px-1.5 py-0.5 text-[10px] font-black text-white">
                {progressPct}%
              </span>
              <span className="min-w-0 flex-1 truncate font-bold text-slate-900">
                <MathText text={activePlan.title} />
              </span>
              {estimatedDurationLabel && (
                <span className="hidden shrink-0 text-[11px] font-medium text-slate-500 md:inline">
                  {estimatedDurationLabel}
                </span>
              )}
              <ChevronDown
                className={cn(
                  "h-3.5 w-3.5 shrink-0 text-slate-500 transition",
                  planMenuOpen && "rotate-180"
                )}
              />
            </button>
          )}

          {/* Compact Lesson Plan Popover */}
          <AnimatePresence>
            {planMenuOpen && activePlan && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                className="absolute left-0 top-12 z-50 w-72 overflow-hidden rounded-2xl border border-slate-200 bg-white p-2 shadow-xl sm:w-80"
              >
                <div className="flex items-center justify-between px-3 py-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  <span>Lesson Plan</span>
                  <span className="text-slate-600">
                    {wrapupUnlocked
                      ? `${totalPlannedSteps}/${totalPlannedSteps}`
                      : `${activeStepIndex + 1}/${totalPlannedSteps}`}
                  </span>
                </div>
                <div className="max-h-72 space-y-0.5 overflow-y-auto">
                  {planStepsList.map((item) => (
                    <button
                      key={item.num}
                      type="button"
                      onClick={() => {
                        setPlanMenuOpen(false);
                        setViewMode("board");
                        void navigateToStep(item.idx, 0, true);
                      }}
                      className={cn(
                        "flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold transition",
                        item.current
                          ? "bg-blue-50 font-bold text-blue-900"
                          : "text-slate-700 hover:bg-slate-50"
                      )}
                    >
                      <span
                        className={cn(
                          "inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold",
                          item.done
                            ? "bg-emerald-600 text-white"
                            : item.current
                              ? "bg-blue-600 text-white"
                              : "bg-slate-100 text-slate-500"
                        )}
                      >
                        {item.done ? (
                          <Check className="h-3 w-3 stroke-[3]" />
                        ) : (
                          item.num
                        )}
                      </span>
                      <span className="min-w-0 flex-1 truncate">
                        <MathText text={item.title} />
                      </span>
                    </button>
                  ))}

                  <button
                    type="button"
                    onClick={() => {
                      setPlanMenuOpen(false);
                      setViewMode("board");
                      openWrapupSection();
                    }}
                    className={cn(
                      "flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold transition",
                      wrapupUnlocked
                        ? "bg-amber-50 font-bold text-amber-950"
                        : "text-slate-700 hover:bg-slate-50"
                    )}
                  >
                    <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber-200 text-amber-950">
                      <Sparkles className="h-3 w-3" />
                    </span>
                    <span>{ui.toQuizBtn}</span>
                  </button>
                </div>

                <div className="mt-1.5 flex items-center justify-between border-t border-slate-100 px-2 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPlanMenuOpen(false);
                      handleStartNewTopic();
                    }}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-blue-600 hover:bg-blue-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{ui.newTopicBtn} Topic</span>
                  </button>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleToggleStar(activeRecord!.id)}
                      className={cn(
                        "inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100",
                        activeRecord?.starred && "text-amber-500"
                      )}
                      title="Star lesson"
                    >
                      <Star
                        className={cn(
                          "h-3.5 w-3.5",
                          activeRecord?.starred && "fill-current"
                        )}
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPlanMenuOpen(false);
                        void askTeacher(
                          activeRecord!.topicQuery,
                          activeLang,
                          true,
                          {
                            classLevel: activePlan.classLevel,
                            subject: activePlan.subject,
                          }
                        );
                      }}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
                      title="Regenerate lesson"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Right: Clean Classroom Mode Pills + Utilities */}
        <div className="flex shrink-0 items-center gap-1.5">
          {activePlan && !loading && (
            <div className="flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 p-0.5">
              <button
                type="button"
                onClick={() => setNotesOpen(true)}
                className="inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-xs font-bold text-slate-700 transition hover:bg-white hover:text-slate-950"
                title="Revision Notes & PDF"
              >
                <Download className="h-3.5 w-3.5 text-blue-600" />
                <span className="hidden md:inline">{ui.notesBtn}</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  setViewMode((prev) => (prev === "focus" ? "board" : "focus"))
                }
                className={cn(
                  "inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-xs font-bold transition",
                  viewMode === "focus"
                    ? "bg-slate-950 text-white"
                    : "text-slate-700 hover:bg-white hover:text-slate-950"
                )}
                title="Focus Mode"
              >
                {viewMode === "focus" ? (
                  <Minimize2 className="h-3.5 w-3.5" />
                ) : (
                  <Maximize2 className="h-3.5 w-3.5" />
                )}
                <span className="hidden md:inline">{ui.focusBtn}</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  setViewMode((prev) =>
                    prev === "overview" ? "board" : "overview"
                  )
                }
                className={cn(
                  "inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-xs font-bold transition",
                  viewMode === "overview"
                    ? "bg-slate-950 text-white"
                    : "text-slate-700 hover:bg-white hover:text-slate-950"
                )}
                title="Lesson Overview"
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                <span className="hidden md:inline">{ui.overviewBtn}</span>
              </button>

              {!wrapupUnlocked && (
                <button
                  type="button"
                  onClick={openWrapupSection}
                  className="inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-xs font-bold text-slate-700 transition hover:bg-white hover:text-emerald-700"
                  title="Finish & Recap"
                >
                  <Flag className="h-3.5 w-3.5 text-emerald-600" />
                  <span className="hidden lg:inline">{ui.finishLessonBtn}</span>
                </button>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={() => setHistoryOpen(true)}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 transition hover:border-slate-900 hover:text-slate-950"
            title={`${ui.historyBtn} (${classHistory.length})`}
            aria-label={ui.historyBtn}
          >
            <History className="h-4 w-4" />
          </button>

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
      </header>

      {/* =====================================================================
          MAIN WORKSPACE (CALM CENTERED DOTTED NOTEBOOK)
      ===================================================================== */}
      <main
        className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-3 py-5 sm:px-6 sm:py-7"
        onClick={() => {
          if (planMenuOpen) setPlanMenuOpen(false);
        }}
      >
        {/* Web Search Loading */}
        {webSearching && (
          <div className="mx-auto mb-4 flex w-full max-w-[780px] items-center justify-between gap-3 rounded-2xl border border-blue-200 bg-blue-50 px-4 py-3">
            <div className="flex items-center gap-2.5">
              <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
              <span className="text-sm font-bold text-slate-900">
                {ui.webSearching}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs text-slate-600">
                {elapsedSec}s
              </span>
              <button
                type="button"
                onClick={() => {
                  webAbortRef.current?.abort();
                  setWebSearching(false);
                }}
                className="rounded-full border border-slate-300 bg-white px-3 py-0.5 text-xs font-bold text-slate-900"
              >
                {ui.cancel}
              </button>
            </div>
          </div>
        )}

        {/* Web Search Result */}
        <AnimatePresence>
          {webResult && !webSearching && (
            <motion.section
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              className="mx-auto mb-5 w-full max-w-[780px] overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50 px-5 py-3">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-blue-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
                    <Globe className="h-3 w-3" />
                    {ui.webBadge}
                  </span>
                  <p className="truncate text-sm font-bold text-slate-900">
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
                    className="inline-flex h-8 items-center gap-1 rounded-full bg-amber-300 px-3 text-xs font-extrabold text-slate-950 hover:bg-amber-400"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>{ui.webConvertLesson}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setWebResult(null)}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 hover:text-slate-950"
                    aria-label="Close web answer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="px-5 py-4">
                <FormattedWebAnswer text={webResult.answer} />
                {webResult.sources.length > 0 && (
                  <div className="mt-4 border-t border-slate-100 pt-3">
                    <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">
                      {ui.webSources} ({webResult.sources.length})
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {webResult.sources.map((src, idx) => (
                        <a
                          key={idx}
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex max-w-60 items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-bold text-slate-800 transition hover:border-blue-600 hover:text-blue-600"
                        >
                          <Globe className="h-3.5 w-3.5 shrink-0 text-blue-600" />
                          <span className="truncate">
                            {src.domain || src.title}
                          </span>
                          <ExternalLink className="h-3 w-3 shrink-0 opacity-60" />
                        </a>
                      ))}
                    </div>
                  </div>
                )}
                <p className="mt-3 border-t border-slate-100 pt-2.5 text-xs text-slate-500">
                  {ui.webDisclaimer}
                </p>
              </div>
            </motion.section>
          )}
        </AnimatePresence>

        {/* Compact Dismissible Syllabus Alert */}
        {showSyllabusBanner && activeRecord && activePlan?.syllabusCheck && (
          <div className="relative mx-auto mb-4 w-full max-w-[780px]">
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

        {/* Error Alert */}
        {errorInfo && (
          <div className="mx-auto mb-4 flex w-full max-w-[780px] flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-slate-900">
            <div className="min-w-0 flex-1">
              <p className="font-bold">{ui.errorTitle}</p>
              <p className="text-xs text-slate-600">{errorInfo}</p>
            </div>
            {lastAttemptTopic && (
              <button
                type="button"
                onClick={() =>
                  void askTeacher(lastAttemptTopic, undefined, true)
                }
                className="shrink-0 rounded-full bg-slate-950 px-4 py-1.5 text-xs font-bold text-white"
              >
                {ui.retryBtn}
              </button>
            )}
          </div>
        )}

        {/* STATE 1: LIVE 2-STAGE PLANNING CHECKLIST */}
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
          /* STATE 2: CLEAN EMPTY STATE */
          <div className="mx-auto my-auto flex w-full max-w-2xl flex-col items-center py-6 text-center sm:py-12">
            <span className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-1.5 text-xs font-bold text-slate-700 shadow-2xs">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              Class {activeClass}
              {displaySubject ? ` • ${displaySubject}` : ""} • AI Classroom
            </span>

            <h1 className="mt-4 max-w-xl text-2xl font-black tracking-tight text-slate-950 sm:text-4xl">
              {ui.heroTitle}
            </h1>

            <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
              <div className="flex items-center gap-2 rounded-full border border-slate-200 bg-white p-1 pr-2.5 shadow-2xs">
                <TeacherAvatar
                  teacherId={teacher.id}
                  size="sm"
                  isSpeaking={false}
                />
                <div className="flex items-center gap-1">
                  {TEACHERS.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setTeacherId(t.id)}
                      className={cn(
                        "rounded-full px-3 py-1 text-xs font-bold transition",
                        t.id === teacherId
                          ? "bg-slate-950 text-white"
                          : "text-slate-600 hover:text-slate-950"
                      )}
                    >
                      {getTeacherLabel(t.id, activeLang)}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  mic.stop();
                  setScanOpen(true);
                }}
                className="inline-flex h-10 items-center gap-2 rounded-full bg-blue-600 px-4 text-xs font-extrabold text-white shadow-xs transition hover:bg-blue-700"
              >
                <Camera className="h-4 w-4" />
                <span>{ui.scanPhotoBtn}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  mic.stop();
                  setTimetableOpen(true);
                }}
                className="inline-flex h-10 items-center gap-2 rounded-full border border-slate-200 bg-white px-4 text-xs font-bold text-slate-800 transition hover:border-slate-900"
              >
                <CalendarClock className="h-4 w-4 text-blue-600" />
                <span>{ui.timetableBtn}</span>
                {timetableProgress.total > 0 && (
                  <span className="rounded-full bg-amber-200 px-1.5 py-0.5 text-[11px] font-extrabold text-slate-950">
                    {timetableProgress.done}/{timetableProgress.total}
                  </span>
                )}
              </button>
            </div>

            <div className="mt-7 w-full">{renderPromptBar(false)}</div>

            <div className="mt-5 flex flex-wrap justify-center gap-2">
              {suggestions.map((topic) => (
                <button
                  key={topic}
                  type="button"
                  onClick={() => void askTeacher(topic)}
                  className="max-w-full rounded-full border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 shadow-2xs transition hover:border-blue-600 hover:bg-blue-50 hover:text-blue-900"
                >
                  <MathText text={topic} />
                </button>
              ))}
            </div>

            {classHistory.length > 0 && (
              <div className="mt-8 w-full text-left">
                <div className="mb-2.5 flex items-center justify-between px-1">
                  <span className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-500">
                    <History className="h-3.5 w-3.5 text-blue-600" />
                    {ui.recentHeading}
                  </span>
                  <button
                    type="button"
                    onClick={() => setHistoryOpen(true)}
                    className="text-xs font-bold text-blue-600 hover:underline"
                  >
                    View all ({classHistory.length})
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {classHistory.slice(0, 4).map((rec) => (
                    <button
                      key={rec.id}
                      type="button"
                      onClick={() => openSavedRecord(rec, true)}
                      className="flex min-w-0 items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-left shadow-2xs transition hover:border-blue-600"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-slate-950">
                          {rec.plan.title}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          Class {rec.plan.classLevel} • {rec.plan.subject}
                        </p>
                      </div>
                      {rec.starred && (
                        <Star className="h-4 w-4 shrink-0 fill-amber-400 text-amber-500" />
                      )}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <p className="mt-6 text-xs text-slate-500">{ui.aiDisclaimer}</p>
          </div>
        ) : (
          /* STATE 3: CALM VERTICAL BEAT-BY-BEAT CLASSROOM */
          <div className="flex-1 pb-36">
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
                setInputMode("new");
                setManualModeLock(false);
                void askTeacher(nextTopic, activeLang, false);
              }}
              onJumpToWrapup={openWrapupSection}
              onExitOverview={() => setViewMode("board")}
            />
          </div>
        )}
      </main>

      {/* =====================================================================
          FLOATING COMPACT PLAYER + SYNCED 2-LINE CAPTION (ACTIVE LESSON ONLY)
      ===================================================================== */}
      {activePlan && activeRecord && !loading && viewMode !== "overview" && (
        <div className="pointer-events-none fixed inset-x-0 bottom-4 z-30 flex justify-center px-3">
          <div className="pointer-events-auto flex w-full max-w-[580px] flex-col items-end gap-2">
            {/* Skippable 4s Step Breathing Countdown */}
            <AnimatePresence>
              {nextCountdown !== null && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 6 }}
                  className="flex items-center gap-2.5 rounded-full border border-blue-200 bg-white/95 px-3.5 py-1.5 text-xs shadow-lg backdrop-blur-md"
                >
                  <Clock className="h-3.5 w-3.5 text-blue-600" />
                  <span className="font-bold text-slate-900">
                    {nextCountdown.target === "wrapup"
                      ? ui.recapInPrefix
                      : ui.nextInPrefix}{" "}
                    {nextCountdown.seconds}s
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const target = nextCountdown.target;
                      clearAutoAdvance();
                      if (target === "step") {
                        void navigateToStep(activeStepIndex + 1, 0, true);
                      } else {
                        openWrapupSection();
                      }
                    }}
                    className="rounded-full bg-blue-600 px-2.5 py-0.5 text-[11px] font-bold text-white hover:bg-blue-700"
                  >
                    {ui.skipNowBtn}
                  </button>
                  <button
                    type="button"
                    onClick={clearAutoAdvance}
                    className="rounded-full px-1.5 py-0.5 text-[11px] font-bold text-slate-500 hover:text-slate-900"
                  >
                    {ui.stayHereBtn}
                  </button>
                </motion.div>
              )}
            </AnimatePresence>

            {/* 2-Line Live Synced Caption Bubble */}
            {!wrapupUnlocked && captionExpanded && liveCaptionText && (
              <div className="flex w-full items-start justify-between gap-2 rounded-2xl border border-slate-200 bg-white/95 px-4 py-2.5 text-xs leading-relaxed text-slate-800 shadow-lg backdrop-blur-md">
                <p className="line-clamp-2 min-w-0 flex-1 font-medium">
                  <MathText text={liveCaptionText} />
                </p>
                <button
                  type="button"
                  onClick={() => setCaptionExpanded(false)}
                  className="mt-0.5 shrink-0 text-slate-400 hover:text-slate-800"
                  aria-label="Minimize caption"
                >
                  <ChevronDown className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* Compact Floating Audio & Ask Bar */}
            <div className="flex w-full items-center justify-between gap-2 rounded-full border border-slate-200 bg-white/95 px-2.5 py-1.5 shadow-xl backdrop-blur-md">
              {/* Left: Teacher + Waveform + Switch */}
              <button
                type="button"
                onClick={() => {
                  stopAudio();
                  lastSpokenKeyRef.current = null;
                  setTeacherId(teacherId === "aarav" ? "ananya" : "aarav");
                }}
                className="flex min-w-0 items-center gap-2 rounded-full py-0.5 pl-0.5 pr-2 transition hover:bg-slate-100"
                title="Switch teacher voice"
              >
                <TeacherAvatar
                  teacherId={teacher.id}
                  size="sm"
                  isSpeaking={isSpeaking}
                />
                <span className="hidden truncate text-xs font-extrabold text-slate-900 sm:inline">
                  {teacherDisplayName}
                </span>
                <CompactWaveform active={isSpeaking} />
              </button>

              {/* Center: Prev / Play-Pause / Next */}
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={
                    !wrapupUnlocked &&
                    activeStepIndex <= 0 &&
                    activeBeatIndex <= 0
                  }
                  onClick={handlePrevAction}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full text-slate-600 transition hover:bg-slate-100 hover:text-slate-950 disabled:opacity-30"
                  aria-label="Previous"
                  title="Previous"
                >
                  <SkipBack className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  disabled={wrapupUnlocked}
                  onClick={handleTogglePlayPause}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-blue-600 text-white shadow-xs transition hover:bg-blue-700 disabled:opacity-40"
                  aria-label={isSpeaking ? ui.stopVoice : ui.hearStep}
                  title={
                    autoplayBlocked
                      ? ui.tapToHear
                      : isSpeaking
                        ? ui.stopVoice
                        : ui.hearStep
                  }
                >
                  {voiceLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : isSpeaking ? (
                    <Pause className="h-4 w-4" />
                  ) : (
                    <Play className="h-4 w-4 translate-x-[1px] fill-current" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleNextAction}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full text-slate-600 transition hover:bg-slate-100 hover:text-slate-950"
                  aria-label="Next"
                  title="Next"
                >
                  <SkipForward className="h-4 w-4" />
                </button>
              </div>

              {/* Right: Speed, Auto, Caption Toggle, Mute, Ask */}
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    const idx = SPEED_OPTIONS.indexOf(
                      playbackRate as (typeof SPEED_OPTIONS)[number]
                    );
                    setPlaybackRate(
                      SPEED_OPTIONS[(idx + 1) % SPEED_OPTIONS.length]
                    );
                  }}
                  className="rounded-full px-2 py-1 font-mono text-[11px] font-bold text-slate-600 hover:bg-slate-100 hover:text-slate-950"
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
                    "hidden h-7 items-center gap-1 rounded-full px-2 text-[11px] font-bold transition sm:inline-flex",
                    autoAdvance
                      ? "bg-blue-50 text-blue-700"
                      : "text-slate-500 hover:bg-slate-100"
                  )}
                  title="Toggle auto-flow"
                >
                  <FastForward className="h-3 w-3" />
                  <span>{autoAdvance ? ui.autoOn : ui.autoOff}</span>
                </button>

                <button
                  type="button"
                  onClick={handleToggleVoice}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full text-slate-600 hover:bg-slate-100 hover:text-slate-950"
                  aria-label={voiceOn ? ui.voiceOn : ui.voiceOff}
                  title={voiceOn ? ui.voiceOn : ui.voiceOff}
                >
                  {voiceOn ? (
                    <Volume2 className="h-4 w-4" />
                  ) : (
                    <VolumeX className="h-4 w-4 text-slate-400" />
                  )}
                </button>

                {!captionExpanded && !wrapupUnlocked && (
                  <button
                    type="button"
                    onClick={() => setCaptionExpanded(true)}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full text-slate-600 hover:bg-slate-100"
                    title="Show caption"
                    aria-label="Show caption"
                  >
                    <ChevronUp className="h-4 w-4" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setAskDrawerOpen(true);
                    window.setTimeout(() => promptInputRef.current?.focus(), 80);
                  }}
                  className="inline-flex h-8 items-center gap-1.5 rounded-full bg-slate-950 px-3 text-xs font-bold text-white transition hover:bg-slate-800"
                >
                  <MessageCircleQuestion className="h-3.5 w-3.5" />
                  <span>{ui.askDoubtBtn}</span>
                  {currentStepDoubts.length > 0 && (
                    <span className="rounded-full bg-amber-300 px-1.5 text-[10px] font-black text-slate-950">
                      {currentStepDoubts.length}
                    </span>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          SLIDE-OVER ASK & DOUBT DRAWER (ON-DEMAND, KEEPS MAIN BOARD CLEAN)
      ===================================================================== */}
      <AnimatePresence>
        {askDrawerOpen && activePlan && activeRecord && (
          <motion.div
            className="fixed inset-0 z-50 flex justify-end bg-slate-950/30 backdrop-blur-[1px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setAskDrawerOpen(false)}
          >
            <motion.aside
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 28, stiffness: 300 }}
              onClick={(e) => e.stopPropagation()}
              className="flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-2xl"
            >
              {/* Drawer Header */}
              <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-5 py-4">
                <div className="flex items-center gap-2.5">
                  <TeacherAvatar
                    teacherId={teacher.id}
                    size="sm"
                    isSpeaking={isSpeaking}
                  />
                  <div>
                    <h2 className="text-sm font-black text-slate-950">
                      Ask {teacherDisplayName}
                    </h2>
                    <p className="text-[11px] font-medium text-slate-500">
                      Har doubt yahin solve hoga • Step{" "}
                      {activeSpokenStep?.stepNumber ?? 1}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setAskDrawerOpen(false)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 text-slate-600 hover:border-slate-900 hover:text-slate-950"
                  aria-label="Close Ask panel"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Drawer Scrollable Body */}
              <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
                {activeSpokenStep && (
                  <>
                    <InteractiveKeywordBar
                      keywords={activeSpokenStep.ncertKeywords}
                      activeKeyword={activeKeyword}
                      onSelectKeyword={(kw) => void handleExplainKeyword(kw)}
                      onCloseKeyword={() => {
                        keywordReqIdRef.current += 1;
                        setActiveKeyword(null);
                      }}
                      hintLabel={ui.tapKeywordHint}
                    />

                    {(activeSpokenStep.whyThisStep ||
                      activeSpokenStep.realLifeExample) && (
                      <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs leading-relaxed text-slate-700">
                        {activeSpokenStep.whyThisStep && (
                          <p>
                            <strong className="text-slate-950">
                              {ui.whyLabel}:{" "}
                            </strong>
                            <MathText text={activeSpokenStep.whyThisStep} />
                          </p>
                        )}
                        {activeSpokenStep.realLifeExample && (
                          <p className="flex items-start gap-1.5 text-amber-950">
                            <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                            <span>
                              <MathText
                                text={activeSpokenStep.realLifeExample}
                              />
                            </span>
                          </p>
                        )}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setShowSimpler((p) => !p)}
                        className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-bold text-blue-600 hover:border-blue-600"
                      >
                        <HelpCircle className="h-3.5 w-3.5" />
                        <span>{ui.simplerBtn}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          void askTeacher(
                            `${activePlan.title} — explain "${activeSpokenStep.boardHeading}" from absolute zero with the easiest possible example`,
                            activeLang,
                            true,
                            {
                              classLevel: activePlan.classLevel,
                              subject: activePlan.subject,
                            }
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-bold text-slate-700 hover:border-slate-900"
                      >
                        <span>{ui.reExplainZero}</span>
                      </button>
                    </div>

                    {showSimpler && (
                      <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs leading-relaxed text-slate-800">
                        <p className="font-extrabold text-slate-950">
                          {ui.simplerLabel}
                        </p>
                        <p className="mt-1">
                          <MathText
                            text={
                              activeSpokenStep.realLifeExample ||
                              activeSpokenStep.speech
                            }
                          />
                        </p>
                      </div>
                    )}

                    {(currentStepDoubts.length > 0 ||
                      Boolean(doubtLoadingQ)) && (
                      <StepDoubtThread
                        doubts={currentStepDoubts}
                        loadingQuestion={doubtLoadingQ}
                        teacherName={teacherDisplayName}
                        onDeleteDoubt={(doubtId) =>
                          handleDeleteStepDoubt(
                            activeSpokenStep.stepNumber,
                            doubtId
                          )
                        }
                        headingLabel={ui.stepDoubtsHeading}
                      />
                    )}
                  </>
                )}
              </div>

              {/* Drawer Docked Prompt Input */}
              <div className="border-t border-slate-100 bg-slate-50 p-3.5">
                {renderPromptBar(true)}
              </div>
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      {/* =====================================================================
          ALL MODALS & DRAWERS
      ===================================================================== */}
      <HistoryDrawer
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        history={classHistory}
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
        history={classHistory}
        activeRecord={activeRecord}
        onSelectRecord={(rec: LessonRecordItem) => {
          const full = classHistory.find((item) => item.id === rec.id);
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
          setInputMode("new");
          setManualModeLock(false);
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
          setInputMode("new");
          setManualModeLock(false);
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
            setInputMode("new");
            setManualModeLock(false);
            void askTeacher(conceptPrompt, activeLang, true);
          }}
        />
      )}

      {/* Fullscreen Diagram Zoom Modal */}
      <AnimatePresence>
        {zoomOpen && activeRecord?.diagramUrl && (
          <motion.div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setZoomOpen(false)}
          >
            <motion.div
              className="relative max-h-[92dvh] w-full max-w-4xl overflow-auto rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl"
              initial={{ scale: 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => setZoomOpen(false)}
                className="absolute right-4 top-4 inline-flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-900"
                aria-label="Close fullscreen diagram"
              >
                <X className="h-4 w-4" />
              </button>
              <h3 className="mb-3 pr-10 text-base font-black text-slate-950">
                {activeRecord.plan.diagramTitle || activeRecord.plan.title}
              </h3>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={activeRecord.diagramUrl}
                alt={activeRecord.plan.diagramTitle || activeRecord.plan.title}
                className="mx-auto max-h-[78dvh] w-full rounded-xl object-contain"
              />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            className="fixed bottom-24 left-1/2 z-50 w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 rounded-full bg-slate-950 px-5 py-2.5 text-center text-xs font-bold text-white shadow-lg"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}