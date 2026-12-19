"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Calculator,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Download,
  Eye,
  FastForward,
  HelpCircle,
  History,
  Layers,
  Lightbulb,
  Loader2,
  MessageCircleQuestion,
  Mic,
  NotebookPen,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Square,
  Star,
  Trophy,
  Volume2,
  VolumeX,
  X,
  XCircle,
} from "lucide-react";
import { TeacherAvatar } from "@/components/avatar/TeacherAvatar";
import { CracklyLogo } from "@/components/branding/CracklyLogo";
import { DiagramStage } from "@/components/classroom/DiagramStage";
import { HistoryDrawer } from "@/components/classroom/HistoryDrawer";
import {
  buildPlainTextNotes,
  ExamPriorityBadge,
  inferStepPriorityTag,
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
import { MathBlock, MathText } from "@/components/math/MathText";
import {
  PhotoScanModal,
  type ScanConfirmPayload,
} from "@/components/scanner/PhotoScanModal";
import { VisualStage } from "@/components/visuals/VisualStage";
import { CLASS_BANDS } from "@/data/curriculum";
import { SUBJECT_DEMOS } from "@/data/demoLessons";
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
import { cn } from "@/lib/utils";
import { useAppStore } from "@/store/useAppStore";
import type { LanguageMode, TeacherId } from "@/types/curriculum";
import type {
  DiagramApiResponse,
  DoubtApiResponse,
  LessonPlan,
  TeachApiResponse,
} from "@/types/lesson";

const SPEED_OPTIONS = [0.9, 1, 1.15] as const;
const LANGUAGE_OPTIONS: { id: LanguageMode; label: string }[] = [
  { id: "hinglish", label: "Hinglish" },
  { id: "english", label: "English" },
  { id: "hindi", label: "हिंदी" },
];

const UI_COPY: Record<LanguageMode, Record<string, string>> = {
  english: {
    historyBtn: "History",
    notesBtn: "Notes & PDF",
    practiceTestBtn: "Timed Test",
    newTopicBtn: "New",
    scanPhotoBtn: "Scan Photo",
    micBtn: "Speak topic or doubt",
    listeningPlaceholder: "Listening...",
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
    clearedToast: "Cleared unstarred history for this class.",
    heroTitle: "Ask a concept, diagram, or numerical",
    recentHeading: "Recent History",
    loadingTitle: "Preparing your lesson...",
    cancel: "Cancel",
    errorTitle: "Couldn't load lesson",
    loadFailFallback: "Something went wrong. Please try again.",
    serverConnError: "Could not reach server. Make sure dev server is running.",
    inputPlaceholder: "Ask a topic, diagram, or paste a question...",
    doubtPlaceholder: "Ask a doubt on this step...",
    teachBtn: "Teach",
    askDoubtBtn: "Ask Doubt",
    modeStepDoubt: "Ask on Step",
    modeNewTopic: "New Topic",
    tapKeywordHint: "Tap any term",
    stepDoubtsHeading: "Your Doubts on This Step",
    doubtFail: "Could not answer doubt. Please try again.",
    retryBtn: "Try Again",
    hearStep: "Listen",
    stopVoice: "Stop",
    loadingVoice: "Loading...",
    tapToHear: "Tap to Listen",
    voiceOn: "Voice On",
    voiceOff: "Muted",
    autoOn: "Auto-Flow",
    autoOff: "Manual",
    deepDetailOn: "Deep Detail On",
    deepDetailOff: "Deep Detail",
    givenTitle: "Given Data",
    intuitionTitle: "Big Picture",
    watchOutLabel: "Quick Tip",
    takeawayLabel: "Key Takeaway",
    simplerBtn: "Explain simpler",
    simplerLabel: "Simple Analogy",
    howHappened: "See micro-steps",
    hideBreakdown: "Hide micro-steps",
    whyLabel: "Why This Matters",
    nextBoardLine: "Write Next Step",
    showAllSteps: "Show All Steps",
    stepByStep: "Step-by-Step",
    problemBadge: "WHITEBOARD SOLVER",
    finalAnsBadge: "Verified Final Answer",
    verificationLabel: "Verification",
    practiceSimilar: "Practice Similar",
    backToBoard: "Back to Board",
    reExplainZero: "Re-teach this step from zero",
    backBtn: "Back",
    nextStepBtn: "Next Step",
    toExampleBtn: "Solved Example",
    toQuizBtn: "Quick Quiz",
    nextQBtn: "Next Question",
    finishBtn: "Finish & Open Notes",
    diagramFail: "Could not load diagram.",
    showCaption: "Transcript",
    hideCaption: "Hide transcript",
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
    quizTag: "Quick Check",
  },
  hinglish: {
    historyBtn: "History",
    notesBtn: "Notes & PDF",
    practiceTestBtn: "Timed Test",
    newTopicBtn: "New",
    scanPhotoBtn: "Photo Scan",
    micBtn: "Bolkar poochho",
    listeningPlaceholder: "Sun raha hoon...",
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
    clearedToast: "Is class ki unstarred history saaf ho gayi.",
    heroTitle: "Concept samjho, diagram dekho ya question solve karo",
    recentHeading: "Recent History",
    loadingTitle: "Lesson taiyaar ho raha hai...",
    cancel: "Cancel",
    errorTitle: "Load nahi ho paaya",
    loadFailFallback: "Kuch gadbad ho gayi. Ek baar dubara try karo.",
    serverConnError: "Server se connection fail hua. Dev server check karo.",
    inputPlaceholder: "Topic likho ya question paste karo...",
    doubtPlaceholder: "Is step par apna doubt poochho...",
    teachBtn: "Padhao",
    askDoubtBtn: "Poochho",
    modeStepDoubt: "Is Step Par Doubt",
    modeNewTopic: "Naya Topic",
    tapKeywordHint: "Term par tap karo",
    stepDoubtsHeading: "Is Step Par Tumhare Doubts",
    doubtFail: "Doubt ka jawab load nahi ho paaya. Dubara try karo.",
    retryBtn: "Dubara Try Karo",
    hearStep: "Suno",
    stopVoice: "Roko",
    loadingVoice: "Loading...",
    tapToHear: "Sunne ke liye tap karo",
    voiceOn: "Voice On",
    voiceOff: "Muted",
    autoOn: "Auto-Flow",
    autoOff: "Manual",
    deepDetailOn: "Full Detail On",
    deepDetailOff: "Full Detail",
    givenTitle: "Given Data",
    intuitionTitle: "Big Picture",
    watchOutLabel: "Yaad Rakho",
    takeawayLabel: "Golden Takeaway",
    simplerBtn: "Aur easy karo",
    simplerLabel: "Aasaan Bhasha Me",
    howHappened: "Baby steps dekho",
    hideBreakdown: "Baby steps band karo",
    whyLabel: "Kyun Important Hai?",
    nextBoardLine: "Agla Step Likho",
    showAllSteps: "Saare Steps",
    stepByStep: "Ek-Ek Step",
    problemBadge: "WHITEBOARD SOLVER",
    finalAnsBadge: "Verified Final Answer",
    verificationLabel: "Verification Check",
    practiceSimilar: "Similar Question Try Karo",
    backToBoard: "Board Par Wapas",
    reExplainZero: "Is step ko zero se fir padhao",
    backBtn: "Peechhe",
    nextStepBtn: "Agla Step",
    toExampleBtn: "Solved Example",
    toQuizBtn: "Quick Quiz",
    nextQBtn: "Agla Sawaal",
    finishBtn: "Notes & PDF Kholo",
    diagramFail: "Diagram load nahi hua.",
    showCaption: "Transcript",
    hideCaption: "Hide transcript",
    correctPrefix: "Sahi jawab! ",
    wrongPrefix: "Koi baat nahi — ",
    answerLabel: "Final Answer: ",
    coreDefLabel: "Core Concept / Strategy",
    keyFormulasLabel: "Key Formulas",
    memoryTrickLabel: "Memory Trick",
    mistakesLabel: "Common Mistakes",
    boardTipLabel: "Full-Marks Exam Tip",
    conceptNotesLabel: "Detailed Step Notes",
    exampleTag: "Solved Example",
    quizTag: "Quick Check",
  },
  hindi: {
    historyBtn: "हिस्ट्री",
    notesBtn: "नोट्स व PDF",
    practiceTestBtn: "टेस्ट दें",
    newTopicBtn: "नया",
    scanPhotoBtn: "फोटो स्कैन",
    micBtn: "बोलकर पूछें",
    listeningPlaceholder: "सुन रहा हूँ...",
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
    clearedToast: "इस कक्षा की अन-स्टार हिस्ट्री साफ की गई।",
    heroTitle: "डायग्राम देखें, कॉन्सेप्ट समझें या प्रश्न हल करें",
    recentHeading: "हाल की पढ़ाई",
    loadingTitle: "लेसन तैयार हो रहा है...",
    cancel: "रद्द करें",
    errorTitle: "लोड नहीं हो पाया",
    loadFailFallback: "कृपया एक बार फिर से कोशिश करें।",
    serverConnError: "सर्वर से संपर्क नहीं हो पाया।",
    inputPlaceholder: "विषय या प्रश्न लिखें...",
    doubtPlaceholder: "इस स्टेप पर डाउट पूछें...",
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
    tapToHear: "सुनने के लिए टैप करें",
    voiceOn: "आवाज़ चालू",
    voiceOff: "बंद",
    autoOn: "ऑटो-फ्लो",
    autoOff: "मैनुअल",
    deepDetailOn: "विस्तार चालू",
    deepDetailOff: "पूरा विस्तार",
    givenTitle: "दिए गए मान",
    intuitionTitle: "मुख्य सिद्धांत",
    watchOutLabel: "ध्यान दें",
    takeawayLabel: "मुख्य निष्कर्ष",
    simplerBtn: "और आसान करें",
    simplerLabel: "आसान उदाहरण",
    howHappened: "छोटे स्टेप्स देखें",
    hideBreakdown: "बंद करें",
    whyLabel: "क्यों ज़रूरी है?",
    nextBoardLine: "अगला स्टेप लिखें",
    showAllSteps: "सभी स्टेप्स",
    stepByStep: "एक-एक स्टेप",
    problemBadge: "व्हाइटबोर्ड सॉल्वर",
    finalAnsBadge: "सत्यापित अंतिम उत्तर",
    verificationLabel: "सत्यापन",
    practiceSimilar: "ऐसा ही प्रश्न हल करें",
    backToBoard: "बोर्ड पर वापस",
    reExplainZero: "इस स्टेप को शुरुआत से फिर समझाएं",
    backBtn: "पीछे",
    nextStepBtn: "अगला स्टेप",
    toExampleBtn: "हल उदाहरण",
    toQuizBtn: "क्विक चेक",
    nextQBtn: "अगला प्रश्न",
    finishBtn: "नोट्स व PDF खोलें",
    diagramFail: "डायग्राम लोड नहीं हुआ।",
    showCaption: "ट्रांसक्रिप्ट",
    hideCaption: "बंद करें",
    correctPrefix: "बिल्कुल सही! ",
    wrongPrefix: "सही उत्तर: ",
    answerLabel: "अंतिम उत्तर: ",
    coreDefLabel: "मुख्य सिद्धांत / रणनीति",
    keyFormulasLabel: "प्रमुख सूत्र",
    memoryTrickLabel: "याद रखने की ट्रिक",
    mistakesLabel: "सामान्य गलतियाँ",
    boardTipLabel: "परीक्षा टिप",
    conceptNotesLabel: "विस्तृत नोट्स",
    exampleTag: "हल उदाहरण",
    quizTag: "क्विक चेक",
  },
};

function getTeacherLabel(id: TeacherId, lang: LanguageMode): string {
  if (lang === "hindi") return id === "aarav" ? "आरव सर" : "अनन्या मैम";
  return id === "aarav" ? "Aarav Sir" : "Ananya Ma'am";
}

function normalizeTopicKey(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, " ");
}

export default function ClassroomPage() {
  const requestIdRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioCacheRef = useRef<Record<string, string>>({});
  const audioReqIdRef = useRef(0);
  const autoAdvanceTimerRef = useRef<number | null>(null);
  const latestStepEndRef = useRef<HTMLDivElement | null>(null);
  const promptInputRef = useRef<HTMLTextAreaElement | null>(null);
  const suppressAutoSpeakRef = useRef(false);
  const historyRef = useRef<SavedLessonRecord[]>([]);
  const keywordReqIdRef = useRef(0);
  const pendingScanHandledRef = useRef(false);
  const pendingDemoHandledRef = useRef(false);
  const restoredForClassRef = useRef<number | null>(null);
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
  const [scanOpen, setScanOpen] = useState(false);
  const [testOpen, setTestOpen] = useState(false);
  const [zoomOpen, setZoomOpen] = useState(false);
  const [dismissedSyllabusId, setDismissedSyllabusId] = useState<string | null>(
    null
  );

  const [draftTopic, setDraftTopic] = useState("");
  const [inputMode, setInputMode] = useState<"doubt" | "new">("new");
  const [doubtLoadingQ, setDoubtLoadingQ] = useState<string | null>(null);
  const [activeKeyword, setActiveKeyword] =
    useState<KeywordExplanationState | null>(null);

  const [loading, setLoading] = useState(false);
  const [lastAttemptTopic, setLastAttemptTopic] = useState("");
  const [elapsedSec, setElapsedSec] = useState(0);
  const [errorInfo, setErrorInfo] = useState<string | null>(null);

  const [history, setHistory] = useState<SavedLessonRecord[]>([]);
  const [activeRecordId, setActiveRecordId] = useState<string | null>(null);
  const [stageIndex, setStageIndex] = useState(0);
  const [revealedCount, setRevealedCount] = useState(1);
  const [problemQuizOpen, setProblemQuizOpen] = useState(false);
  const [deepDetailMode, setDeepDetailMode] = useState(false);
  const [expandedBreakdowns, setExpandedBreakdowns] = useState<
    Record<number, boolean>
  >({});
  const [showSimpler, setShowSimpler] = useState(false);
  const [showCaption, setShowCaption] = useState(false);

  const [voiceOn, setVoiceOn] = useState(true);
  const [autoAdvance, setAutoAdvance] = useState(true);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [voiceLoading, setVoiceLoading] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [quizAnswers, setQuizAnswers] = useState<Record<number, number>>({});
  const [copied, setCopied] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const {
    selectedClass,
    selectedStream,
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

  useEffect(() => setMounted(true), []);

  // Load saved lessons from IndexedDB once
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
    if (!loading) {
      setElapsedSec(0);
      return;
    }
    const id = window.setInterval(() => setElapsedSec((p) => p + 1), 1000);
    return () => window.clearInterval(id);
  }, [loading]);

  const activeLang: LanguageMode = mounted ? language : "hinglish";
  const ui = UI_COPY[activeLang];
  const displayClass = mounted ? selectedClass : null;
  const activeClass = mounted ? (selectedClass ?? 10) : 10;
  const displayStream = mounted ? selectedStream : null;
  const displaySubject = mounted ? selectedSubject : null;

  // Strictly isolate history & active lesson to the currently selected class
  const classHistory = useMemo(
    () => history.filter((item) => item.plan.classLevel === activeClass),
    [history, activeClass]
  );

  // Restore last active lesson ONLY if it belongs to the currently selected class
  useEffect(() => {
    if (!historyReady || !mounted) return;
    if (restoredForClassRef.current === activeClass) return;
    restoredForClassRef.current = activeClass;

    const hasPendingHandoff =
      typeof window !== "undefined" &&
      (Boolean(window.sessionStorage.getItem("crackly:pending_scan_topic")) ||
        Boolean(window.sessionStorage.getItem("crackly:pending_demo_id")));

    if (hasPendingHandoff) return;

    const lastId = getLastActiveLessonId();
    const target = lastId
      ? historyRef.current.find(
          (r) => r.id === lastId && r.plan.classLevel === activeClass
        )
      : null;

    if (target) {
      suppressAutoSpeakRef.current = true;
      setActiveRecordId(target.id);
      setStageIndex(target.lastStageIndex ?? 0);
      setRevealedCount(target.lastRevealedCount ?? 1);
      setQuizAnswers(target.quizAnswers ?? {});
      setLanguage(target.language);
      setInputMode("doubt");
    } else {
      setActiveRecordId(null);
      setStageIndex(0);
      setRevealedCount(1);
      setQuizAnswers({});
      setProblemQuizOpen(false);
      setInputMode("new");
    }
  }, [historyReady, mounted, activeClass, setLanguage]);

  const teacher = TEACHERS.find((t) => t.id === teacherId) ?? TEACHERS[0];
  const streamInfo = CLASS_BANDS.find(
    (b) => b.id === "class-11-12"
  )?.streams?.find((s) => s.id === displayStream);
  const suggestions = getClassAwareQuickTopics(
    activeClass,
    displaySubject ?? "General"
  );
  const activeRecord =
    classHistory.find((item) => item.id === activeRecordId) ?? null;
  const activePlan = activeRecord?.plan ?? null;
  const isProblemMode = activePlan?.mode === "problem";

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

  const stepCount = activePlan?.steps.length ?? 0;
  const hasWorked = Boolean(activePlan?.workedExample) && !isProblemMode;
  const quizCount = activePlan?.quickChecks.length ?? 0;
  const totalConceptStages = stepCount + (hasWorked ? 1 : 0) + quizCount;

  const isConceptStepStage =
    !isProblemMode && activePlan !== null && stageIndex < stepCount;
  const isWorkedStage =
    !isProblemMode &&
    activePlan !== null &&
    hasWorked &&
    stageIndex === stepCount;
  const quizOffset = stepCount + (hasWorked ? 1 : 0);
  const isConceptQuizStage =
    !isProblemMode &&
    activePlan !== null &&
    stageIndex >= quizOffset &&
    stageIndex < totalConceptStages;
  const activeConceptQuizIndex = isConceptQuizStage
    ? stageIndex - quizOffset
    : -1;

  const activeSpokenStep =
    activePlan === null
      ? null
      : isProblemMode
        ? problemQuizOpen
          ? null
          : activePlan.steps[Math.min(revealedCount - 1, stepCount - 1)] ?? null
        : isConceptStepStage
          ? activePlan.steps[stageIndex] ?? null
          : null;

  const currentConceptQuiz =
    isConceptQuizStage && activePlan
      ? activePlan.quickChecks[activeConceptQuizIndex]
      : null;

  const progressPct = isProblemMode
    ? stepCount > 0
      ? Math.round((Math.min(revealedCount, stepCount) / stepCount) * 100)
      : 0
    : totalConceptStages > 0
      ? Math.round(((stageIndex + 1) / totalConceptStages) * 100)
      : 0;

  const effectiveInputMode: "doubt" | "new" =
    activePlan && activeSpokenStep ? inputMode : "new";

  const teacherDisplayName = getTeacherLabel(
    teacher.id,
    activeRecord?.language ?? activeLang
  );

  useEffect(() => {
    if (!historyReady || !activeRecordId || !activeRecord) return;
    setLastActiveLessonId(activeRecordId);

    const existing = historyRef.current.find((r) => r.id === activeRecordId);
    if (!existing) return;

    const changed =
      existing.lastStageIndex !== stageIndex ||
      existing.lastRevealedCount !== revealedCount ||
      JSON.stringify(existing.quizAnswers ?? {}) !==
        JSON.stringify(quizAnswers);

    if (!changed) return;

    const updated: SavedLessonRecord = {
      ...existing,
      lastStageIndex: stageIndex,
      lastRevealedCount: revealedCount,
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
    stageIndex,
    revealedCount,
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
    setShowSimpler(false);
    setShowCaption(false);
    setActiveKeyword(null);
    keywordReqIdRef.current += 1;
  }, [stageIndex, activeRecordId, revealedCount]);

  useEffect(() => {
    if (isProblemMode && revealedCount > 1 && !problemQuizOpen) {
      latestStepEndRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
      });
    }
  }, [isProblemMode, revealedCount, problemQuizOpen]);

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
  }, [clearAutoAdvance]);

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
      stopAudio();
      Object.values(cache).forEach((url) => URL.revokeObjectURL(url));
    };
  }, [stopAudio]);

  const advanceContinuousFlow = useCallback(() => {
    if (!autoAdvance || !activePlan) return;
    clearAutoAdvance();
    autoAdvanceTimerRef.current = window.setTimeout(() => {
      if (isProblemMode) {
        if (!problemQuizOpen && revealedCount < stepCount) {
          setRevealedCount((prev) => Math.min(stepCount, prev + 1));
        }
      } else if (isConceptStepStage) {
        if (stageIndex < stepCount - 1) setStageIndex((prev) => prev + 1);
        else if (hasWorked) setStageIndex(stepCount);
      }
    }, 1200);
  }, [
    autoAdvance,
    activePlan,
    clearAutoAdvance,
    isProblemMode,
    problemQuizOpen,
    revealedCount,
    stepCount,
    isConceptStepStage,
    stageIndex,
    hasWorked,
  ]);

  const prefetchAudio = useCallback(
    async (text: string, cacheKey: string, langForVoice: LanguageMode) => {
      if (audioCacheRef.current[cacheKey]) return;
      try {
        const res = await fetch("/api/speak", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text, teacherId, language: langForVoice }),
        });
        if (!res.ok) return;
        const blob = await res.blob();
        if (!audioCacheRef.current[cacheKey]) {
          audioCacheRef.current[cacheKey] = URL.createObjectURL(blob);
        }
      } catch {
        // silent prefetch
      }
    },
    [teacherId]
  );

  const playBrowserFallback = useCallback(
    (text: string, langForVoice: LanguageMode) => {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        advanceContinuousFlow();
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
        advanceContinuousFlow();
      };
      utterance.onerror = () => setIsSpeaking(false);
      window.speechSynthesis.speak(utterance);
    },
    [advanceContinuousFlow, playbackRate]
  );

  const speakText = useCallback(
    async (text: string, cacheKey: string, langForVoice: LanguageMode) => {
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
          if (myAudioId === audioReqIdRef.current) advanceContinuousFlow();
        };
        audio.onerror = () => {
          setIsSpeaking(false);
          if (myAudioId === audioReqIdRef.current)
            playBrowserFallback(text, langForVoice);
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
      try {
        const res = await fetch("/api/speak", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text, teacherId, language: langForVoice }),
        });
        if (myAudioId !== audioReqIdRef.current) return;
        if (!res.ok) {
          setVoiceLoading(false);
          playBrowserFallback(text, langForVoice);
          return;
        }
        const blob = await res.blob();
        if (myAudioId !== audioReqIdRef.current) return;
        const blobUrl = URL.createObjectURL(blob);
        audioCacheRef.current[cacheKey] = blobUrl;
        setVoiceLoading(false);
        await playBlobUrl(blobUrl);
      } catch {
        if (myAudioId !== audioReqIdRef.current) return;
        setVoiceLoading(false);
        playBrowserFallback(text, langForVoice);
      }
    },
    [
      advanceContinuousFlow,
      playbackRate,
      playBrowserFallback,
      stopAudio,
      teacherId,
    ]
  );

  useEffect(() => {
    if (
      !activeSpokenStep ||
      !activeRecordId ||
      !activeRecord ||
      loading ||
      testOpen
    ) {
      if (!activeSpokenStep || testOpen) stopAudio();
      return;
    }

    if (suppressAutoSpeakRef.current) {
      suppressAutoSpeakRef.current = false;
      return;
    }

    const nextIdx = isProblemMode ? revealedCount : stageIndex + 1;
    const nextStep = activePlan?.steps[nextIdx];
    if (nextStep && activeRecord.language === activeLang) {
      const nextScript =
        activeRecord.language === "hinglish"
          ? nextStep.voiceScript || nextStep.speech
          : nextStep.speech;
      void prefetchAudio(
        nextScript,
        `${activeRecordId}-${nextStep.stepNumber}-${teacherId}-${activeRecord.language}`,
        activeRecord.language
      );
    }

    if (!voiceOn || activeRecord.language !== activeLang) return;
    const scriptToSpeak =
      activeRecord.language === "hinglish"
        ? activeSpokenStep.voiceScript || activeSpokenStep.speech
        : activeSpokenStep.speech;
    void speakText(
      scriptToSpeak,
      `${activeRecordId}-${activeSpokenStep.stepNumber}-${teacherId}-${activeRecord.language}`,
      activeRecord.language
    );
  }, [
    voiceOn,
    activeRecordId,
    activeRecord,
    activePlan,
    activeSpokenStep,
    isProblemMode,
    revealedCount,
    stageIndex,
    teacherId,
    activeLang,
    loading,
    testOpen,
    prefetchAudio,
    speakText,
    stopAudio,
  ]);

  const fetchDiagramForRecord = useCallback(
    async (recordId: string, plan: LessonPlan, topicQuery: string) => {
      const userExplicitlyAsked =
        /\b(diagram|draw|sketch|chitra|label\s+karo)\b/i.test(topicQuery);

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
              if (!data.ok && data.notFound && !userExplicitlyAsked) {
                nextRec = {
                  ...r,
                  diagramLoading: false,
                  diagramError: null,
                  updatedAt: Date.now(),
                  plan: { ...r.plan, needsDiagram: false },
                };
              } else {
                nextRec = {
                  ...r,
                  diagramLoading: false,
                  diagramError: !data.ok ? data.message : ui.diagramFail,
                };
              }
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
      setTestOpen(false);
      setErrorInfo(null);
      setLanguage(rec.language);
      setActiveRecordId(rec.id);
      setLastActiveLessonId(rec.id);
      setStageIndex(rec.lastStageIndex ?? 0);
      setRevealedCount(rec.lastRevealedCount ?? 1);
      setQuizAnswers(rec.quizAnswers ?? {});
      setProblemQuizOpen(false);
      setExpandedBreakdowns({});
      setShowSimpler(false);
      setInputMode("doubt");

      if (rec.plan.needsDiagram && !rec.diagramUrl && !rec.diagramLoading) {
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
    const storeNow = useAppStore.getState();
    const targetLang = overrideLang ?? storeNow.language ?? activeLang;
    const targetClassLevel =
      overrideMeta?.classLevel ?? storeNow.selectedClass ?? 10;
    const copy = UI_COPY[targetLang];

    if (!forceFresh) {
      const normalized = normalizeTopicKey(clean);
      const existing = historyRef.current.find(
        (rec) =>
          rec.plan.classLevel === targetClassLevel &&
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

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const myReqId = requestIdRef.current + 1;
    requestIdRef.current = myReqId;

    stopAudio();
    suppressAutoSpeakRef.current = false;
    setLoading(true);
    setLastAttemptTopic(clean);
    setErrorInfo(null);
    setDraftTopic("");
    setQuizAnswers({});
    setShowSimpler(false);
    setExpandedBreakdowns({});
    setProblemQuizOpen(false);

    try {
      const res = await fetch("/api/teach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          topic: clean,
          classLevel: targetClassLevel,
          stream: storeNow.selectedStream,
          subject: overrideMeta?.subject ?? storeNow.selectedSubject ?? "General",
          teacherId: storeNow.teacherId,
          language: targetLang,
          examMode: storeNow.examMode,
        }),
      });
      const data = (await res.json()) as TeachApiResponse;
      if (myReqId !== requestIdRef.current) return;
      if (!res.ok || !data.ok) {
        setErrorInfo(!data.ok ? data.message : copy.loadFailFallback);
        return;
      }

      const now = Date.now();
      const recordId = `ai_${now.toString(36)}`;
      const record: SavedLessonRecord = {
        id: recordId,
        topicQuery: clean,
        language: targetLang,
        model: data.model,
        plan: {
          ...data.lesson,
          classLevel: targetClassLevel,
        },
        diagramUrl: null,
        diagramError: null,
        diagramLoading: data.lesson.needsDiagram,
        createdAt: now,
        updatedAt: now,
        starred: false,
        lastStageIndex: 0,
        lastRevealedCount: 1,
        quizAnswers: {},
        stepDoubts: {},
      };

      setHistory((prev) => [record, ...prev]);
      setActiveRecordId(recordId);
      setLastActiveLessonId(recordId);
      setStageIndex(0);
      setRevealedCount(1);
      setNotesTab("notes");
      setInputMode("doubt");
      void saveLessonRecord(record);

      if (data.lesson.needsDiagram) {
        void fetchDiagramForRecord(recordId, record.plan, clean);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      if (myReqId !== requestIdRef.current) return;
      setErrorInfo(copy.serverConnError);
    } finally {
      if (myReqId === requestIdRef.current) setLoading(false);
    }
  };

  askTeacherRef.current = askTeacher;

  // 0ms Instant Subject Demo handoff from Home Page Preview Modal
  useEffect(() => {
    if (!historyReady || pendingDemoHandledRef.current) return;
    if (typeof window === "undefined") return;

    const demoId = window.sessionStorage.getItem("crackly:pending_demo_id");
    if (!demoId) return;

    pendingDemoHandledRef.current = true;
    window.sessionStorage.removeItem("crackly:pending_demo_id");

    const demo = SUBJECT_DEMOS.find((item) => item.id === demoId);
    if (!demo) return;

    restoredForClassRef.current = demo.classLevel;

    const existing = historyRef.current.find((r) => r.id === demo.id);
    if (existing) {
      openSavedRecord(existing, true);
      return;
    }

    const now = Date.now();
    const initialReveal =
      demo.plan.mode === "problem" ? Math.max(1, demo.plan.steps.length) : 1;
    const topicQuery = demo.plan.problemStatement || demo.plan.title;

    const record: SavedLessonRecord = {
      id: demo.id,
      topicQuery,
      language: "hinglish",
      model: "demo-preview",
      plan: demo.plan,
      diagramUrl: null,
      diagramError: null,
      diagramLoading: demo.plan.needsDiagram,
      createdAt: now,
      updatedAt: now,
      starred: false,
      lastStageIndex: 0,
      lastRevealedCount: initialReveal,
      quizAnswers: {},
      stepDoubts: {},
    };

    suppressAutoSpeakRef.current = true;
    setLanguage("hinglish");
    setHistory((prev) => [record, ...prev]);
    setActiveRecordId(record.id);
    setLastActiveLessonId(record.id);
    setStageIndex(0);
    setRevealedCount(initialReveal);
    setQuizAnswers({});
    setProblemQuizOpen(false);
    setNotesTab("notes");
    setInputMode("doubt");
    void saveLessonRecord(record);

    if (demo.plan.needsDiagram) {
      void fetchDiagramForRecord(record.id, demo.plan, topicQuery);
    }
  }, [historyReady, openSavedRecord, fetchDiagramForRecord, setLanguage]);

  // Auto-run scanned or spoken question handed off from Home Page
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
    if (payload.detectedClass) {
      restoredForClassRef.current = payload.detectedClass;
      setSelectedClass(payload.detectedClass);
    }
    if (payload.detectedSubject && payload.detectedSubject !== "General") {
      setSelectedSubject(payload.detectedSubject);
    }
    setInputMode("new");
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

    mic.stop();
    const targetRecordId = activeRecord.id;
    const stepNum = activeSpokenStep.stepNumber;
    stopAudio();
    setDraftTopic("");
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
      setTestOpen(false);
      setActiveRecordId(null);
      setLastActiveLessonId(null);
      setInputMode("new");
    }
    setToast(ui.deletedToast);
  };

  // Clear ONLY unstarred lessons belonging to the current class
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
      setTestOpen(false);
      setActiveRecordId(null);
      setLastActiveLessonId(null);
      setInputMode("new");
    }
    setToast(ui.clearedToast);
  };

  const handleStartNewTopic = () => {
    stopAudio();
    mic.stop();
    setTestOpen(false);
    setActiveRecordId(null);
    setLastActiveLessonId(null);
    setErrorInfo(null);
    setStageIndex(0);
    setRevealedCount(1);
    setQuizAnswers({});
    setProblemQuizOpen(false);
    setInputMode("new");
    window.setTimeout(() => promptInputRef.current?.focus(), 60);
  };

  const handleLanguageChange = (nextLang: LanguageMode) => {
    if (nextLang === activeLang) return;
    stopAudio();
    mic.stop();
    setTestOpen(false);
    setLanguage(nextLang);
    if (!activeRecord || loading) return;

    const cachedRec = classHistory.find(
      (rec) =>
        normalizeTopicKey(rec.topicQuery) ===
          normalizeTopicKey(activeRecord.topicQuery) &&
        rec.language === nextLang
    );
    if (cachedRec) {
      openSavedRecord(cachedRec, false);
      return;
    }
    void askTeacher(activeRecord.topicQuery, nextLang, true);
  };

  const speakSpecificStep = (stepNumber: number) => {
    if (!activePlan || !activeRecordId || !activeRecord) return;
    const step = activePlan.steps.find((s) => s.stepNumber === stepNumber);
    if (!step) return;
    mic.stop();
    setVoiceOn(true);
    const script =
      activeRecord.language === "hinglish"
        ? step.voiceScript || step.speech
        : step.speech;
    void speakText(
      script,
      `${activeRecordId}-${step.stepNumber}-${teacherId}-${activeRecord.language}`,
      activeRecord.language
    );
  };

  const handleStepAudioButton = () => {
    if (!activeSpokenStep) return;
    if (isSpeaking) stopAudio();
    else speakSpecificStep(activeSpokenStep.stepNumber);
  };

  const handleToggleVoice = () => {
    if (voiceOn) {
      stopAudio();
      setVoiceOn(false);
    } else {
      setVoiceOn(true);
      if (activeSpokenStep) speakSpecificStep(activeSpokenStep.stepNumber);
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

  const getNextConceptLabel = () => {
    if (isConceptStepStage) {
      if (stageIndex < stepCount - 1) return ui.nextStepBtn;
      if (hasWorked) return ui.toExampleBtn;
      return quizCount > 0 ? ui.toQuizBtn : ui.finishBtn;
    }
    if (isWorkedStage) return quizCount > 0 ? ui.toQuizBtn : ui.finishBtn;
    if (isConceptQuizStage) {
      return stageIndex < totalConceptStages - 1 ? ui.nextQBtn : ui.finishBtn;
    }
    return ui.nextStepBtn;
  };

  const handleNextConceptStage = () => {
    if (stageIndex < totalConceptStages - 1) {
      setStageIndex((p) => p + 1);
    } else {
      stopAudio();
      setNotesOpen(true);
    }
  };

  const handlePromptSubmit = () => {
    if (!draftTopic.trim() || loading || Boolean(doubtLoadingQ)) return;
    mic.stop();
    if (effectiveInputMode === "doubt") {
      void handleAskStepDoubt(draftTopic);
    } else {
      void askTeacher(draftTopic);
    }
  };

  const renderVoiceBar = () => (
    <div className="flex flex-wrap items-center gap-1 rounded-full border border-paper-line bg-white px-2 py-1 shadow-2xs">
      <button
        type="button"
        onClick={() => {
          stopAudio();
          setTeacherId(teacherId === "aarav" ? "ananya" : "aarav");
        }}
        className="flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-bold text-ink hover:bg-paper"
      >
        <span className="h-2 w-2 rounded-full bg-emerald-500" />
        {teacherDisplayName}
      </button>

      {activeSpokenStep && (
        <button
          type="button"
          onClick={handleStepAudioButton}
          className={cn(
            "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold transition",
            autoplayBlocked
              ? "animate-pulse bg-highlight text-ink"
              : isSpeaking
                ? "bg-accent text-white"
                : "bg-ink text-paper hover:bg-ink/90"
          )}
        >
          {voiceLoading ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : isSpeaking ? (
            <Pause className="h-3 w-3" />
          ) : (
            <Play className="h-3 w-3" />
          )}
          {voiceLoading
            ? ui.loadingVoice
            : isSpeaking
              ? ui.stopVoice
              : autoplayBlocked
                ? ui.tapToHear
                : ui.hearStep}
        </button>
      )}

      <button
        type="button"
        onClick={() => {
          const next = !autoAdvance;
          setAutoAdvance(next);
          if (next && !isSpeaking && !voiceLoading) advanceContinuousFlow();
          else if (!next) clearAutoAdvance();
        }}
        className={cn(
          "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold transition",
          autoAdvance
            ? "bg-highlight/80 text-ink"
            : "text-ink-muted hover:bg-paper hover:text-ink"
        )}
      >
        <FastForward className="h-3 w-3" />
        <span className="hidden sm:inline">
          {autoAdvance ? ui.autoOn : ui.autoOff}
        </span>
      </button>

      <button
        type="button"
        onClick={handleToggleVoice}
        className="inline-flex h-6 w-6 items-center justify-center rounded-full text-ink-muted hover:bg-paper hover:text-ink"
        aria-label={voiceOn ? ui.voiceOn : ui.voiceOff}
      >
        {voiceOn ? (
          <Volume2 className="h-3.5 w-3.5 text-ink" />
        ) : (
          <VolumeX className="h-3.5 w-3.5" />
        )}
      </button>

      <div className="hidden items-center border-l border-paper-line pl-1 sm:flex">
        {SPEED_OPTIONS.map((sp) => (
          <button
            key={sp}
            type="button"
            onClick={() => setPlaybackRate(sp)}
            className={cn(
              "rounded-full px-1.5 py-0.5 text-[10px] font-bold transition",
              playbackRate === sp
                ? "bg-ink text-paper"
                : "text-ink-muted hover:text-ink"
            )}
          >
            {sp}x
          </button>
        ))}
      </div>
    </div>
  );

  const showSplitLayout = Boolean(
    activePlan && !isProblemMode && activePlan.needsDiagram
  );

  const showSyllabusBanner = Boolean(
    !loading &&
      activeRecord &&
      activePlan?.syllabusCheck &&
      activePlan.syllabusCheck.status !== "in_syllabus" &&
      dismissedSyllabusId !== activeRecord.id
  );

  const currentConceptStepDoubts =
    activeRecord && activeSpokenStep
      ? activeRecord.stepDoubts?.[activeSpokenStep.stepNumber] ?? []
      : [];

  const contentWidthClass = showSplitLayout
    ? "max-w-6xl"
    : isProblemMode
      ? "max-w-5xl"
      : "max-w-3xl";

  return (
    <div className="flex min-h-dvh w-full flex-col bg-paper text-ink">
      {/* Slim Top Header */}
      <header className="sticky top-0 z-30 flex h-14 w-full items-center justify-between gap-2 border-b border-paper-line bg-paper/95 px-4 backdrop-blur-md sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-2.5">
          <Link
            href="/"
            onClick={() => {
              stopAudio();
              mic.stop();
            }}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-paper-line bg-white text-ink hover:border-ink"
            aria-label="Back to home"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <CracklyLogo size="sm" animate={false} className="shrink-0" />
          <span className="hidden truncate text-xs font-medium text-ink-muted md:inline">
            {displayClass ? `Class ${displayClass}` : "Class 10"}
            {streamInfo ? ` • ${streamInfo.shortLabel}` : ""}
            {displaySubject ? ` • ${displaySubject}` : ""}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {activePlan && (
            <button
              type="button"
              onClick={handleStartNewTopic}
              className="inline-flex h-8 items-center gap-1 rounded-full border border-paper-line bg-white px-2.5 text-xs font-bold text-ink hover:border-ink"
              title="Start new topic"
            >
              <Plus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{ui.newTopicBtn}</span>
            </button>
          )}

          <div className="flex items-center rounded-full border border-paper-line bg-white p-0.5">
            {LANGUAGE_OPTIONS.map((lang) => (
              <button
                key={lang.id}
                type="button"
                disabled={loading}
                onClick={() => handleLanguageChange(lang.id)}
                className={cn(
                  "whitespace-nowrap rounded-full px-2 py-1 text-[11px] font-bold transition disabled:opacity-50 sm:px-2.5",
                  activeLang === lang.id
                    ? "bg-ink text-paper"
                    : "text-ink-muted hover:text-ink"
                )}
              >
                {lang.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setHistoryOpen(true)}
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-paper-line bg-white px-2.5 text-xs font-bold text-ink transition hover:border-ink sm:px-3"
          >
            <History className="h-3.5 w-3.5 text-accent" />
            <span className="hidden md:inline">{ui.historyBtn}</span>
            {classHistory.length > 0 && (
              <span className="rounded-full bg-paper px-1.5 py-0.5 text-[10px] font-extrabold text-ink">
                {classHistory.length}
              </span>
            )}
          </button>

          {activePlan && !loading && (
            <button
              type="button"
              onClick={handleOpenPracticeTest}
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-ink/25 bg-white px-2.5 text-xs font-bold text-ink transition hover:border-ink hover:bg-highlight/50 sm:px-3"
              title={ui.practiceTestBtn}
            >
              <Trophy className="h-3.5 w-3.5 text-amber-600" />
              <span className="hidden md:inline">{ui.practiceTestBtn}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setNotesOpen(true)}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-bold transition",
              activePlan
                ? "border-ink bg-highlight text-ink hover:brightness-95"
                : "border-paper-line bg-white text-ink-muted hover:border-ink hover:text-ink"
            )}
          >
            <NotebookPen className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{ui.notesBtn}</span>
          </button>
        </div>
      </header>

      {/* Thin Progress Line */}
      {activePlan && !loading && (
        <div className="sticky top-14 z-20 h-0.5 w-full bg-paper-line/60">
          <div
            className="h-full bg-ink transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      )}

      {/* Main Scrollable Lesson Area */}
      <main
        className={cn(
          "mx-auto flex w-full flex-1 flex-col px-4 py-5 pb-8 sm:px-6 sm:py-7 sm:pb-10",
          contentWidthClass
        )}
      >
        <div className="flex flex-1 flex-col">
          {/* Dismissible Syllabus Strip */}
          {showSyllabusBanner && activeRecord && activePlan?.syllabusCheck && (
            <div className="relative mb-4">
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
                className="absolute right-3 top-3 inline-flex h-6 w-6 items-center justify-center rounded-full bg-white/80 text-ink-muted hover:bg-white hover:text-ink"
                aria-label="Dismiss alert"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {errorInfo && (
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ink/20 bg-highlight/40 px-4 py-3 text-sm text-ink">
              <div>
                <p className="font-bold">{ui.errorTitle}</p>
                <p className="text-xs text-ink-muted">{errorInfo}</p>
              </div>
              {lastAttemptTopic && (
                <button
                  type="button"
                  onClick={() =>
                    void askTeacher(lastAttemptTopic, undefined, true)
                  }
                  className="rounded-xl bg-ink px-3.5 py-1.5 text-xs font-bold text-paper hover:bg-ink/90"
                >
                  {ui.retryBtn}
                </button>
              )}
            </div>
          )}

          {loading ? (
            <div className="my-auto flex flex-col items-center py-16 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-ink/15 bg-highlight/60">
                <Loader2 className="h-5 w-5 animate-spin text-ink" />
              </div>
              <h2 className="mt-4 text-lg font-black tracking-tight text-ink">
                {ui.loadingTitle}
              </h2>
              <div className="mt-4 flex items-center gap-3">
                <span className="font-mono text-xs font-semibold text-ink-muted">
                  {elapsedSec}s
                </span>
                <button
                  type="button"
                  onClick={() => {
                    abortRef.current?.abort();
                    requestIdRef.current += 1;
                    setLoading(false);
                  }}
                  className="rounded-full border border-paper-line bg-white px-3.5 py-1 text-xs font-semibold text-ink hover:border-ink"
                >
                  {ui.cancel}
                </button>
              </div>
            </div>
          ) : !activePlan || !activeRecord ? (
            <div className="my-auto flex flex-col items-center py-8 text-center">
              <h1 className="max-w-xl text-3xl font-black tracking-tight text-ink sm:text-4xl">
                {ui.heroTitle}
              </h1>

              <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
                <div className="flex items-center gap-2 rounded-full border border-paper-line bg-white p-1.5 pr-3">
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
                            ? "bg-ink text-paper"
                            : "text-ink-muted hover:text-ink"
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
                  className="inline-flex h-11 items-center gap-2 rounded-full border-2 border-ink bg-highlight px-4 text-xs font-extrabold text-ink shadow-[2px_2px_0px_#1A1A1A] transition hover:-translate-y-0.5 hover:brightness-95"
                >
                  <Camera className="h-4 w-4" />
                  <span>{ui.scanPhotoBtn}</span>
                </button>
              </div>

              {classHistory.length > 0 && (
                <div className="mt-7 w-full max-w-xl text-left">
                  <div className="mb-2 flex items-center justify-between px-1">
                    <span className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-ink-muted">
                      <History className="h-3.5 w-3.5 text-accent" />
                      {ui.recentHeading} (Class {activeClass})
                    </span>
                    <button
                      type="button"
                      onClick={() => setHistoryOpen(true)}
                      className="text-[11px] font-bold text-accent hover:underline"
                    >
                      View all ({classHistory.length})
                    </button>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {classHistory.slice(0, 4).map((rec) => (
                      <button
                        key={rec.id}
                        type="button"
                        onClick={() => openSavedRecord(rec, true)}
                        className="flex items-center justify-between gap-2 rounded-2xl border border-paper-line bg-white px-3.5 py-2.5 text-left transition hover:border-ink"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-extrabold text-ink">
                            {rec.plan.title}
                          </p>
                          <p className="mt-0.5 text-[10.5px] text-ink-muted">
                            Class {rec.plan.classLevel} • {rec.plan.subject}
                          </p>
                        </div>
                        {rec.starred && (
                          <Star className="h-3.5 w-3.5 shrink-0 fill-amber-400 text-amber-500" />
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="mt-6 flex flex-wrap justify-center gap-2">
                {suggestions.map((topic) => (
                  <button
                    key={topic}
                    type="button"
                    onClick={() => void askTeacher(topic)}
                    className="rounded-full border border-paper-line bg-white px-3.5 py-1.5 text-xs font-semibold text-ink transition hover:border-ink hover:bg-highlight/40"
                  >
                    <MathText text={topic} />
                  </button>
                ))}
              </div>
            </div>
          ) : isProblemMode ? (
            /* WHITEBOARD SOLVER */
            <div className="flex flex-1 flex-col">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="shrink-0 rounded-full bg-ink px-2.5 py-0.5 text-[10px] font-extrabold tracking-wider text-paper">
                    {ui.problemBadge}
                  </span>
                  <h1 className="truncate text-sm font-extrabold text-ink">
                    {activePlan.title}
                  </h1>
                  <button
                    type="button"
                    onClick={() => handleToggleStar(activeRecord.id)}
                    className={cn(
                      "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border transition",
                      activeRecord.starred
                        ? "border-amber-300 bg-amber-50 text-amber-600"
                        : "border-paper-line bg-white text-ink-muted hover:border-ink hover:text-ink"
                    )}
                    title={activeRecord.starred ? "Unstar" : "Pin to Starred"}
                    aria-label="Toggle star"
                  >
                    <Star
                      className={cn(
                        "h-3.5 w-3.5",
                        activeRecord.starred && "fill-current"
                      )}
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void askTeacher(activeRecord.topicQuery, activeLang, true)
                    }
                    className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-paper-line bg-white text-ink-muted hover:border-ink hover:text-ink"
                    title="Regenerate"
                    aria-label="Regenerate solution"
                  >
                    <RefreshCw className="h-3 w-3" />
                  </button>
                </div>
                {renderVoiceBar()}
              </div>

              {!problemQuizOpen ? (
                <section className="overflow-hidden rounded-3xl border border-paper-line bg-white shadow-2xs">
                  <div className="border-b border-paper-line bg-[#FAF9F6] px-5 py-5 sm:px-7">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-extrabold uppercase tracking-wider text-accent">
                        {activePlan.subject} • Class {activePlan.classLevel}
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setDeepDetailMode((p) => !p)}
                          className={cn(
                            "inline-flex items-center gap-1 rounded-full border px-3 py-1 text-[11px] font-bold transition",
                            deepDetailMode
                              ? "border-accent bg-accent text-white"
                              : "border-paper-line bg-white text-ink hover:border-ink"
                          )}
                        >
                          <Layers className="h-3 w-3" />
                          {deepDetailMode ? ui.deepDetailOn : ui.deepDetailOff}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setRevealedCount((p) =>
                              p < stepCount ? stepCount : 1
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-full border border-paper-line bg-white px-3 py-1 text-[11px] font-bold text-ink hover:border-ink"
                        >
                          <Eye className="h-3 w-3" />
                          {revealedCount < stepCount
                            ? ui.showAllSteps
                            : ui.stepByStep}
                        </button>
                      </div>
                    </div>
                    <div className="mt-2.5 text-base font-bold leading-relaxed text-ink sm:text-lg">
                      <MathText
                        text={
                          activePlan.problemStatement || activeRecord.topicQuery
                        }
                      />
                    </div>
                  </div>

                  {(activePlan.conceptIntuition ||
                    activePlan.givenData.length > 0) && (
                    <div className="space-y-3.5 border-b border-paper-line/80 bg-white px-5 py-4 sm:px-7">
                      {activePlan.conceptIntuition && (
                        <div className="border-l-2 border-accent pl-3.5">
                          <p className="text-[10px] font-extrabold uppercase tracking-wider text-accent">
                            {ui.intuitionTitle}
                          </p>
                          <p className="mt-1 text-[13.5px] leading-relaxed text-ink/90">
                            <MathText text={activePlan.conceptIntuition} />
                          </p>
                        </div>
                      )}

                      {activePlan.givenData.length > 0 && (
                        <div>
                          <p className="mb-2 text-[10px] font-extrabold uppercase tracking-wider text-ink-muted">
                            {ui.givenTitle}
                          </p>
                          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                            {activePlan.givenData.map((item, gi) => (
                              <div
                                key={gi}
                                className="flex flex-col rounded-xl border border-paper-line/80 bg-[#FAF9F6] px-3 py-2 text-xs"
                              >
                                <div className="flex items-baseline gap-1.5 font-extrabold text-ink">
                                  <MathText text={item.symbol} />
                                  <span className="text-ink-muted">=</span>
                                  <span className="text-accent">
                                    <MathText text={item.value} />
                                  </span>
                                </div>
                                <span className="mt-0.5 text-[11px] text-ink-muted">
                                  <MathText text={item.meaning} />
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {activePlan.visualSpec && (
                    <VisualStage
                      spec={activePlan.visualSpec}
                      activeStepIndex={Math.min(
                        revealedCount - 1,
                        Math.max(0, stepCount - 1)
                      )}
                    />
                  )}

                  <div className="divide-y divide-paper-line/70">
                    {activePlan.steps.slice(0, revealedCount).map((step, idx) => {
                      const isLatest =
                        idx === Math.min(revealedCount, stepCount) - 1;
                      const hasBreakdown = step.microBreakdown.length > 0;
                      const isExpanded =
                        deepDetailMode ||
                        Boolean(expandedBreakdowns[step.stepNumber]);
                      const showExplanationAboveMath =
                        Boolean(step.explanation) &&
                        step.explanation.trim().toLowerCase() !==
                          (step.whyThisStep ?? "").trim().toLowerCase();
                      const stepDoubts =
                        activeRecord.stepDoubts?.[step.stepNumber] ?? [];
                      const stepTag = inferStepPriorityTag(step, activePlan);

                      return (
                        <motion.div
                          key={`${activeRecordId}-wb-${step.stepNumber}`}
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.2 }}
                          className={cn(
                            "px-5 py-5 transition-colors sm:px-7 sm:py-6",
                            isLatest ? "bg-highlight/12" : "bg-white"
                          )}
                        >
                          <div className="grid gap-4 md:grid-cols-[1.55fr_1fr] md:items-start">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span
                                    className={cn(
                                      "inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-black",
                                      isLatest
                                        ? "bg-ink text-paper"
                                        : "bg-paper-line text-ink"
                                    )}
                                  >
                                    {step.stepNumber}
                                  </span>
                                  <h3 className="text-sm font-extrabold text-ink sm:text-[15.5px]">
                                    <MathText text={step.boardHeading} />
                                  </h3>
                                  <ExamPriorityBadge
                                    tag={stepTag}
                                    classLevel={activePlan.classLevel}
                                    subject={activePlan.subject}
                                  />
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    speakSpecificStep(step.stepNumber)
                                  }
                                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-paper-line text-ink-muted hover:border-ink hover:text-ink"
                                  title={ui.hearStep}
                                  aria-label={ui.hearStep}
                                >
                                  <Volume2 className="h-3.5 w-3.5" />
                                </button>
                              </div>

                              {showExplanationAboveMath && (
                                <p className="mt-2.5 text-[13.5px] leading-relaxed text-ink/90 sm:text-sm">
                                  <MathText text={step.explanation} />
                                </p>
                              )}

                              {step.mathLatex ? (
                                <div
                                  className={cn(
                                    "mt-3 rounded-2xl border px-4 py-3",
                                    isLatest
                                      ? "border-ink/20 bg-white"
                                      : "border-paper-line/80 bg-[#FAF9F6]"
                                  )}
                                >
                                  <MathBlock latex={step.mathLatex} />
                                </div>
                              ) : !showExplanationAboveMath ? (
                                <p className="mt-2.5 text-sm leading-relaxed text-ink">
                                  <MathText text={step.explanation} />
                                </p>
                              ) : null}

                              {hasBreakdown && (
                                <div className="mt-3">
                                  {!deepDetailMode && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setExpandedBreakdowns((prev) => ({
                                          ...prev,
                                          [step.stepNumber]:
                                            !prev[step.stepNumber],
                                        }))
                                      }
                                      className="inline-flex items-center gap-1.5 text-xs font-bold text-accent hover:underline"
                                    >
                                      <HelpCircle className="h-3.5 w-3.5" />
                                      {isExpanded
                                        ? ui.hideBreakdown
                                        : ui.howHappened}
                                    </button>
                                  )}

                                  <AnimatePresence>
                                    {isExpanded && (
                                      <motion.div
                                        initial={{ opacity: 0, height: 0 }}
                                        animate={{ opacity: 1, height: "auto" }}
                                        exit={{ opacity: 0, height: 0 }}
                                        className="overflow-hidden"
                                      >
                                        <div className="mt-2.5 space-y-2 border-l-2 border-accent/40 pl-3.5 text-xs leading-relaxed text-ink sm:text-[13.5px]">
                                          {step.microBreakdown.map(
                                            (line, mi) => (
                                              <div
                                                key={mi}
                                                className="flex items-start gap-2"
                                              >
                                                <span className="mt-0.5 font-mono text-[11px] font-bold text-accent">
                                                  →
                                                </span>
                                                <div className="min-w-0 flex-1 overflow-x-auto">
                                                  <MathText text={line} />
                                                </div>
                                              </div>
                                            )
                                          )}
                                        </div>
                                      </motion.div>
                                    )}
                                  </AnimatePresence>
                                </div>
                              )}
                            </div>

                            <div className="flex flex-col gap-3 rounded-2xl bg-[#FAF9F6] p-4 text-[13px] leading-relaxed">
                              <div>
                                <p className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-accent">
                                  <Lightbulb className="h-3.5 w-3.5" />
                                  {ui.whyLabel}
                                </p>
                                <p className="mt-1.5 text-ink/90">
                                  <MathText
                                    text={step.whyThisStep || step.explanation}
                                  />
                                </p>
                              </div>

                              {step.highlightFormula && (
                                <div className="overflow-x-auto rounded-xl bg-highlight/50 px-3 py-2 text-ink">
                                  <MathText
                                    text={step.highlightFormula}
                                    preferDisplayStyle
                                    className="text-[13px] leading-normal"
                                  />
                                </div>
                              )}

                              {step.realLifeExample && (
                                <p className="border-t border-paper-line/80 pt-2.5 text-[12px] text-ink-muted">
                                  <strong className="text-ink">
                                    {ui.watchOutLabel}:{" "}
                                  </strong>
                                  <MathText text={step.realLifeExample} />
                                </p>
                              )}
                            </div>
                          </div>

                          {(stepDoubts.length > 0 ||
                            (isLatest && Boolean(doubtLoadingQ))) && (
                            <StepDoubtThread
                              doubts={stepDoubts}
                              loadingQuestion={isLatest ? doubtLoadingQ : null}
                              teacherName={teacherDisplayName}
                              onDeleteDoubt={(doubtId) =>
                                handleDeleteStepDoubt(step.stepNumber, doubtId)
                              }
                              headingLabel={ui.stepDoubtsHeading}
                            />
                          )}
                        </motion.div>
                      );
                    })}

                    {revealedCount >= stepCount && activePlan.finalAnswer && (
                      <motion.div
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="bg-emerald-50/80 px-5 py-5 sm:px-7"
                      >
                        <p className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-emerald-800">
                          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                          {ui.finalAnsBadge}
                        </p>
                        <div className="mt-1.5 text-lg font-black text-emerald-950 sm:text-xl">
                          <MathText text={activePlan.finalAnswer} />
                        </div>
                        {activePlan.verificationNote && (
                          <div className="mt-3 flex items-start gap-2 rounded-xl border border-emerald-200/90 bg-white/80 px-3.5 py-2.5 text-xs leading-relaxed text-emerald-950">
                            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                            <div>
                              <strong className="font-extrabold">
                                {ui.verificationLabel}:{" "}
                              </strong>
                              <MathText text={activePlan.verificationNote} />
                            </div>
                          </div>
                        )}
                      </motion.div>
                    )}
                  </div>

                  <div
                    ref={latestStepEndRef}
                    className="flex flex-wrap items-center justify-between gap-3 border-t border-paper-line bg-[#FAF9F6] px-5 py-3.5 sm:px-7"
                  >
                    <span className="text-xs font-bold text-ink-muted">
                      Step {Math.min(revealedCount, stepCount)} / {stepCount}
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      {revealedCount < stepCount ? (
                        <button
                          type="button"
                          onClick={() =>
                            setRevealedCount((p) => Math.min(stepCount, p + 1))
                          }
                          className="inline-flex h-10 items-center gap-2 rounded-2xl bg-ink px-5 text-xs font-extrabold text-paper hover:bg-ink/90 sm:text-sm"
                        >
                          <span>{ui.nextBoardLine}</span>
                          <ArrowRight className="h-4 w-4" />
                        </button>
                      ) : (
                        <>
                          {quizCount > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                stopAudio();
                                setProblemQuizOpen(true);
                              }}
                              className="inline-flex h-10 items-center gap-1.5 rounded-2xl border border-paper-line bg-white px-4 text-xs font-extrabold text-ink hover:border-ink sm:text-sm"
                            >
                              <Sparkles className="h-4 w-4 text-accent" />
                              {ui.practiceSimilar}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={handleOpenPracticeTest}
                            className="inline-flex h-10 items-center gap-1.5 rounded-2xl border-2 border-ink bg-highlight px-4 text-xs font-extrabold text-ink hover:brightness-95 sm:text-sm"
                          >
                            <Trophy className="h-4 w-4" />
                            {ui.practiceTestBtn}
                          </button>
                          <button
                            type="button"
                            onClick={() => setNotesOpen(true)}
                            className="inline-flex h-10 items-center gap-1.5 rounded-2xl bg-ink px-5 text-xs font-extrabold text-paper hover:bg-ink/90 sm:text-sm"
                          >
                            <Download className="h-4 w-4" />
                            {ui.notesBtn}
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </section>
              ) : (
                <section className="rounded-3xl border border-paper-line bg-white p-6 shadow-2xs sm:p-8">
                  <div className="mb-5 flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-accent">
                      {ui.quizTag}
                    </span>
                    <button
                      type="button"
                      onClick={() => setProblemQuizOpen(false)}
                      className="inline-flex items-center gap-1 rounded-full border border-paper-line bg-paper px-3 py-1 text-xs font-bold text-ink hover:border-ink"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                      {ui.backToBoard}
                    </button>
                  </div>
                  <div className="space-y-6">
                    {activePlan.quickChecks.map((qc, qi) => {
                      const chosenIdx = quizAnswers[qi];
                      const answered = chosenIdx !== undefined;
                      return (
                        <div
                          key={qi}
                          className={cn(
                            qi > 0 && "border-t border-paper-line pt-6"
                          )}
                        >
                          <p className="text-base font-extrabold leading-relaxed text-ink">
                            Q{qi + 1}. <MathText text={qc.question} />
                          </p>
                          <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
                            {qc.options.map((opt, oi) => {
                              const isCorrect = oi === qc.answerIndex;
                              const isChosen = oi === chosenIdx;
                              return (
                                <button
                                  key={oi}
                                  type="button"
                                  onClick={() =>
                                    setQuizAnswers((p) => ({ ...p, [qi]: oi }))
                                  }
                                  className={cn(
                                    "flex items-center justify-between gap-2 rounded-2xl border px-4 py-3 text-left text-sm font-semibold transition",
                                    !answered &&
                                      "border-paper-line bg-paper text-ink hover:border-ink",
                                    answered &&
                                      isCorrect &&
                                      "border-emerald-600 bg-emerald-50 text-emerald-950",
                                    answered &&
                                      isChosen &&
                                      !isCorrect &&
                                      "border-rose-500 bg-rose-50 text-rose-950",
                                    answered &&
                                      !isChosen &&
                                      !isCorrect &&
                                      "border-paper-line bg-paper text-ink-muted opacity-60"
                                  )}
                                >
                                  <MathText text={opt} />
                                  {answered && isCorrect && (
                                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                                  )}
                                  {answered && isChosen && !isCorrect && (
                                    <XCircle className="h-4 w-4 shrink-0 text-rose-600" />
                                  )}
                                </button>
                              );
                            })}
                          </div>
                          {answered && (
                            <p className="mt-3 rounded-2xl bg-paper p-3.5 text-sm text-ink">
                              <strong>
                                {chosenIdx === qc.answerIndex
                                  ? ui.correctPrefix
                                  : ui.wrongPrefix}
                              </strong>
                              <MathText text={qc.explanation} />
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}
            </div>
          ) : (
            /* CONCEPT MODE */
            <div className="flex flex-1 flex-col">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex min-w-0 items-center gap-2">
                  <p className="truncate text-sm font-black text-ink sm:text-base">
                    {activePlan.title}
                  </p>
                  <button
                    type="button"
                    onClick={() => handleToggleStar(activeRecord.id)}
                    className={cn(
                      "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border transition",
                      activeRecord.starred
                        ? "border-amber-300 bg-amber-50 text-amber-600"
                        : "border-paper-line bg-white text-ink-muted hover:border-ink hover:text-ink"
                    )}
                    title={activeRecord.starred ? "Unstar" : "Pin to Starred"}
                    aria-label="Toggle star"
                  >
                    <Star
                      className={cn(
                        "h-3.5 w-3.5",
                        activeRecord.starred && "fill-current"
                      )}
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void askTeacher(activeRecord.topicQuery, activeLang, true)
                    }
                    className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-paper-line bg-white text-ink-muted hover:border-ink hover:text-ink"
                    title="Regenerate"
                    aria-label="Regenerate lesson"
                  >
                    <RefreshCw className="h-3 w-3" />
                  </button>
                </div>
                {renderVoiceBar()}
              </div>

              <div className="mb-5 flex flex-wrap items-center gap-1.5">
                {activePlan.steps.map((s, idx) => (
                  <button
                    key={s.stepNumber}
                    type="button"
                    onClick={() => setStageIndex(idx)}
                    className={cn(
                      "rounded-full px-3 py-1 text-xs font-bold transition",
                      stageIndex === idx
                        ? "bg-ink text-paper"
                        : stageIndex > idx
                          ? "bg-emerald-50 text-emerald-900"
                          : "border border-paper-line bg-white text-ink-muted hover:text-ink"
                    )}
                  >
                    {idx + 1}. {s.title}
                  </button>
                ))}
                {hasWorked && (
                  <button
                    type="button"
                    onClick={() => setStageIndex(stepCount)}
                    className={cn(
                      "rounded-full px-3 py-1 text-xs font-bold transition",
                      isWorkedStage
                        ? "bg-ink text-paper"
                        : stageIndex > stepCount
                          ? "bg-emerald-50 text-emerald-900"
                          : "border border-paper-line bg-white text-ink-muted hover:text-ink"
                    )}
                  >
                    {ui.exampleTag}
                  </button>
                )}
                {quizCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setStageIndex(quizOffset)}
                    className={cn(
                      "rounded-full px-3 py-1 text-xs font-bold transition",
                      isConceptQuizStage
                        ? "bg-ink text-paper"
                        : "border border-paper-line bg-white text-ink-muted hover:text-ink"
                    )}
                  >
                    {ui.quizTag}
                  </button>
                )}
              </div>

              <div
                className={cn(
                  "grid gap-6",
                  showSplitLayout &&
                    "lg:grid-cols-[minmax(360px,44%)_1fr] lg:items-start"
                )}
              >
                {showSplitLayout && (
                  <DiagramStage
                    className="lg:sticky lg:top-20"
                    title={activePlan.diagramTitle || activePlan.title}
                    imageUrl={activeRecord.diagramUrl}
                    loading={activeRecord.diagramLoading}
                    error={activeRecord.diagramError}
                    labels={activePlan.diagramLabels}
                    activeFocus={activeSpokenStep?.diagramFocus}
                    onRegenerate={() =>
                      void fetchDiagramForRecord(
                        activeRecord.id,
                        activePlan,
                        activeRecord.topicQuery
                      )
                    }
                    onZoom={() => setZoomOpen(true)}
                  />
                )}

                <div className="flex min-w-0 flex-col">
                  <AnimatePresence mode="wait">
                    {isConceptStepStage && activeSpokenStep ? (
                      <motion.article
                        key={`${activeRecordId}-step-${stageIndex}`}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        transition={{ duration: 0.16 }}
                        className="rounded-3xl border border-paper-line bg-white p-6 shadow-2xs sm:p-8"
                      >
                        {stageIndex === 0 && activePlan.conceptIntuition && (
                          <div className="mb-6 border-l-2 border-accent pl-4">
                            <p className="text-[10.5px] font-extrabold uppercase tracking-wider text-accent">
                              {ui.intuitionTitle}
                            </p>
                            <p className="mt-1 text-[13.5px] leading-relaxed text-ink-muted">
                              <MathText text={activePlan.conceptIntuition} />
                            </p>
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[11px] font-extrabold uppercase tracking-wider text-accent">
                              Step {stageIndex + 1} of {stepCount}
                            </span>
                            <ExamPriorityBadge
                              tag={inferStepPriorityTag(
                                activeSpokenStep,
                                activePlan
                              )}
                              classLevel={activePlan.classLevel}
                              subject={activePlan.subject}
                            />
                          </div>
                          {activeSpokenStep.diagramFocus && (
                            <span className="rounded-full bg-highlight/70 px-2.5 py-0.5 text-[11px] font-bold text-ink">
                              Part: {activeSpokenStep.diagramFocus}
                            </span>
                          )}
                        </div>

                        <h1 className="mt-2 text-2xl font-black tracking-tight text-ink sm:text-[26px]">
                          <MathText text={activeSpokenStep.boardHeading} />
                        </h1>

                        <InteractiveKeywordBar
                          keywords={activeSpokenStep.ncertKeywords}
                          activeKeyword={activeKeyword}
                          onSelectKeyword={(kw) =>
                            void handleExplainKeyword(kw)
                          }
                          onCloseKeyword={() => {
                            keywordReqIdRef.current += 1;
                            setActiveKeyword(null);
                          }}
                          hintLabel={ui.tapKeywordHint}
                        />

                        <p className="mt-5 text-[15px] leading-[1.75] text-ink/90 sm:text-[15.5px]">
                          <MathText text={activeSpokenStep.explanation} />
                        </p>

                        {activeSpokenStep.mathLatex ? (
                          <div className="mt-5 rounded-2xl bg-[#FAF9F6] px-5 py-4 text-center">
                            <MathBlock latex={activeSpokenStep.mathLatex} />
                          </div>
                        ) : activeSpokenStep.highlightFormula ? (
                          <div className="mt-5 rounded-2xl bg-highlight/35 px-5 py-3 text-center text-sm font-bold text-ink">
                            <MathText
                              text={activeSpokenStep.highlightFormula}
                              preferDisplayStyle
                            />
                          </div>
                        ) : null}

                        {activeSpokenStep.boardLines.length > 0 && (
                          <ul className="mt-6 space-y-2.5 border-t border-paper-line/70 pt-5 text-[14.5px] leading-relaxed text-ink">
                            {activeSpokenStep.boardLines.map((line, idx) => (
                              <li key={idx} className="flex items-start gap-2.5">
                                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                                <span>
                                  <MathText text={line} />
                                </span>
                              </li>
                            ))}
                          </ul>
                        )}

                        {(activeSpokenStep.whyThisStep ||
                          activeSpokenStep.takeaway) && (
                          <div className="mt-6 space-y-3 border-t border-paper-line/70 pt-5 text-[13.5px] leading-relaxed">
                            {activeSpokenStep.whyThisStep && (
                              <p className="text-ink-muted">
                                <strong className="font-bold text-ink">
                                  {ui.whyLabel}{" "}
                                </strong>
                                <MathText text={activeSpokenStep.whyThisStep} />
                              </p>
                            )}
                            {activeSpokenStep.takeaway && (
                              <div className="rounded-xl bg-highlight/35 px-4 py-2.5 text-ink">
                                <span className="mr-1.5 text-[10.5px] font-extrabold uppercase tracking-wider text-ink">
                                  {ui.takeawayLabel}:
                                </span>
                                <span className="font-semibold">
                                  <MathText text={activeSpokenStep.takeaway} />
                                </span>
                              </div>
                            )}
                          </div>
                        )}

                        <StepDoubtThread
                          doubts={currentConceptStepDoubts}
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

                        <div className="mt-5 flex items-center gap-3 border-t border-paper-line/60 pt-3.5">
                          <button
                            type="button"
                            onClick={() => setShowCaption((p) => !p)}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-ink-muted hover:text-ink"
                          >
                            {showCaption ? (
                              <ChevronUp className="h-3.5 w-3.5" />
                            ) : (
                              <ChevronDown className="h-3.5 w-3.5" />
                            )}
                            {showCaption ? ui.hideCaption : ui.showCaption}
                          </button>
                        </div>

                        {showCaption && (
                          <p className="mt-2.5 rounded-2xl bg-paper px-4 py-3 text-[13px] leading-relaxed text-ink-muted">
                            <strong className="font-bold text-ink">
                              {teacherDisplayName}:{" "}
                            </strong>
                            <MathText text={activeSpokenStep.speech} />
                          </p>
                        )}

                        <AnimatePresence>
                          {showSimpler && (
                            <motion.div
                              initial={{ opacity: 0, y: 6 }}
                              animate={{ opacity: 1, y: 0 }}
                              exit={{ opacity: 0, y: -4 }}
                              className="mt-4 rounded-2xl border border-amber-200 bg-amber-50/70 p-4"
                            >
                              <p className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-amber-900">
                                <Lightbulb className="h-3.5 w-3.5" />
                                {ui.simplerLabel}
                              </p>
                              <p className="mt-1.5 text-sm leading-relaxed text-ink">
                                <MathText
                                  text={
                                    activeSpokenStep.realLifeExample ||
                                    activeSpokenStep.whyThisStep ||
                                    activeSpokenStep.speech
                                  }
                                />
                              </p>
                              <button
                                type="button"
                                onClick={() =>
                                  void askTeacher(
                                    `${activePlan.title} — explain "${activeSpokenStep.boardHeading}" from absolute zero with the easiest possible example`,
                                    activeLang,
                                    true
                                  )
                                }
                                className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-ink/20 bg-white px-3 py-1 text-xs font-bold text-ink hover:border-ink"
                              >
                                {ui.reExplainZero}
                              </button>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </motion.article>
                    ) : isWorkedStage && activePlan.workedExample ? (
                      <motion.article
                        key={`${activeRecordId}-worked`}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        transition={{ duration: 0.16 }}
                        className="rounded-3xl border border-paper-line bg-white p-6 shadow-2xs sm:p-8"
                      >
                        <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-accent">
                          <Calculator className="h-3.5 w-3.5" />
                          {ui.exampleTag}
                        </p>
                        <h1 className="mt-2 text-2xl font-black tracking-tight text-ink">
                          <MathText text={activePlan.workedExample.title} />
                        </h1>
                        <div className="mt-4 rounded-2xl bg-paper p-4 text-sm font-bold text-ink sm:text-base">
                          <MathText text={activePlan.workedExample.problem} />
                        </div>
                        <ol className="mt-5 list-decimal space-y-2.5 pl-5 text-sm leading-relaxed text-ink sm:text-[15px]">
                          {activePlan.workedExample.steps.map((st, si) => (
                            <li key={si}>
                              <MathText text={st} />
                            </li>
                          ))}
                        </ol>
                        <div className="mt-5 inline-block rounded-2xl border border-emerald-300 bg-emerald-50 px-4 py-2 text-sm font-extrabold text-emerald-900">
                          {ui.answerLabel}
                          <MathText
                            text={activePlan.workedExample.finalAnswer}
                          />
                        </div>
                      </motion.article>
                    ) : isConceptQuizStage && currentConceptQuiz ? (
                      <motion.article
                        key={`${activeRecordId}-quiz-${activeConceptQuizIndex}`}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        transition={{ duration: 0.16 }}
                        className="rounded-3xl border border-paper-line bg-white p-6 shadow-2xs sm:p-8"
                      >
                        <p className="text-xs font-bold uppercase tracking-wider text-accent">
                          {ui.quizTag} {activeConceptQuizIndex + 1} /{" "}
                          {quizCount}
                        </p>
                        <h1 className="mt-2 text-xl font-black tracking-tight text-ink sm:text-2xl">
                          <MathText text={currentConceptQuiz.question} />
                        </h1>
                        <div className="mt-5 grid gap-2.5">
                          {currentConceptQuiz.options.map((opt, oi) => {
                            const chosenIdx =
                              quizAnswers[activeConceptQuizIndex];
                            const answered = chosenIdx !== undefined;
                            const isCorrect =
                              oi === currentConceptQuiz.answerIndex;
                            const isChosen = oi === chosenIdx;
                            return (
                              <button
                                key={oi}
                                type="button"
                                onClick={() =>
                                  setQuizAnswers((p) => ({
                                    ...p,
                                    [activeConceptQuizIndex]: oi,
                                  }))
                                }
                                className={cn(
                                  "flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left text-sm font-semibold transition",
                                  !answered &&
                                    "border-paper-line bg-paper text-ink hover:border-ink",
                                  answered &&
                                    isCorrect &&
                                    "border-emerald-600 bg-emerald-50 text-emerald-950",
                                  answered &&
                                    isChosen &&
                                    !isCorrect &&
                                    "border-rose-500 bg-rose-50 text-rose-950",
                                  answered &&
                                    !isChosen &&
                                    !isCorrect &&
                                    "border-paper-line bg-paper text-ink-muted opacity-60"
                                )}
                              >
                                <MathText text={opt} />
                                {answered && isCorrect && (
                                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                                )}
                                {answered && isChosen && !isCorrect && (
                                  <XCircle className="h-4 w-4 shrink-0 text-rose-600" />
                                )}
                              </button>
                            );
                          })}
                        </div>
                        {quizAnswers[activeConceptQuizIndex] !== undefined && (
                          <div className="mt-4 rounded-2xl bg-paper p-4 text-sm leading-relaxed text-ink">
                            <strong className="font-bold">
                              {quizAnswers[activeConceptQuizIndex] ===
                              currentConceptQuiz.answerIndex
                                ? ui.correctPrefix
                                : ui.wrongPrefix}
                            </strong>
                            <MathText text={currentConceptQuiz.explanation} />
                          </div>
                        )}
                      </motion.article>
                    ) : null}
                  </AnimatePresence>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2">
                      {stageIndex > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setStageIndex((p) => Math.max(0, p - 1))
                          }
                          className="inline-flex h-10 items-center gap-1 rounded-2xl border border-paper-line bg-white px-4 text-xs font-bold text-ink hover:border-ink sm:text-sm"
                        >
                          <ChevronLeft className="h-4 w-4" />
                          {ui.backBtn}
                        </button>
                      )}
                      {isConceptStepStage && (
                        <button
                          type="button"
                          onClick={() => setShowSimpler((p) => !p)}
                          className={cn(
                            "inline-flex h-10 items-center gap-1.5 rounded-2xl border px-3.5 text-xs font-bold transition sm:text-sm",
                            showSimpler
                              ? "border-amber-300 bg-amber-50 text-amber-950"
                              : "border-paper-line bg-white text-ink-muted hover:border-ink hover:text-ink"
                          )}
                        >
                          <HelpCircle className="h-4 w-4" />
                          {ui.simplerBtn}
                        </button>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {stageIndex === totalConceptStages - 1 && (
                        <button
                          type="button"
                          onClick={handleOpenPracticeTest}
                          className="inline-flex h-10 items-center gap-1.5 rounded-2xl border-2 border-ink bg-highlight px-4 text-xs font-extrabold text-ink hover:brightness-95 sm:text-sm"
                        >
                          <Trophy className="h-4 w-4" />
                          {ui.practiceTestBtn}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleNextConceptStage}
                        className="inline-flex h-10 items-center gap-2 rounded-2xl bg-ink px-5 text-xs font-extrabold text-paper hover:bg-ink/90 sm:text-sm"
                      >
                        <span>{getNextConceptLabel()}</span>
                        <ArrowRight className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Frozen Bottom Prompt Bar (Always Visible While Scrolling) */}
      <div className="sticky bottom-0 z-20 w-full border-t border-paper-line/80 bg-paper/95 backdrop-blur-md">
        <div
          className={cn(
            "mx-auto flex w-full flex-col gap-2 px-4 py-3 sm:px-6",
            contentWidthClass
          )}
        >
          {activePlan && activeSpokenStep && !loading && (
            <div className="flex flex-wrap items-center gap-1.5 px-1">
              <button
                type="button"
                onClick={() => {
                  setInputMode("doubt");
                  promptInputRef.current?.focus();
                }}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold transition",
                  effectiveInputMode === "doubt"
                    ? "bg-accent text-white shadow-2xs"
                    : "border border-paper-line bg-white text-ink-muted hover:border-ink hover:text-ink"
                )}
              >
                <MessageCircleQuestion className="h-3 w-3" />
                {ui.modeStepDoubt} (Step {activeSpokenStep.stepNumber})
              </button>
              <button
                type="button"
                onClick={() => {
                  setInputMode("new");
                  promptInputRef.current?.focus();
                }}
                className={cn(
                  "inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold transition",
                  effectiveInputMode === "new"
                    ? "bg-ink text-paper shadow-2xs"
                    : "border border-paper-line bg-white text-ink-muted hover:border-ink hover:text-ink"
                )}
              >
                <Plus className="h-3 w-3" />
                {ui.modeNewTopic}
              </button>
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handlePromptSubmit();
            }}
            className={cn(
              "flex items-end gap-2 rounded-2xl border bg-white p-2 shadow-2xs transition",
              mic.listening
                ? "border-rose-400 ring-2 ring-rose-100"
                : effectiveInputMode === "doubt"
                  ? "border-accent/40 focus-within:border-accent"
                  : "border-ink/20 focus-within:border-ink"
            )}
          >
            <button
              type="button"
              disabled={loading || Boolean(doubtLoadingQ)}
              onClick={() => {
                mic.stop();
                setScanOpen(true);
              }}
              title={ui.scanPhotoBtn}
              aria-label={ui.scanPhotoBtn}
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-paper-line bg-paper text-ink-muted transition hover:border-ink hover:bg-highlight hover:text-ink disabled:opacity-50"
            >
              <Camera className="h-4 w-4" />
            </button>

            <button
              type="button"
              disabled={loading || Boolean(doubtLoadingQ)}
              onClick={handleToggleMic}
              title={ui.micBtn}
              aria-label={ui.micBtn}
              className={cn(
                "inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition disabled:opacity-50",
                mic.listening
                  ? "animate-pulse border-rose-600 bg-rose-500 text-white"
                  : "border-paper-line bg-paper text-ink-muted hover:border-ink hover:bg-highlight hover:text-ink"
              )}
            >
              {mic.listening ? (
                <Square className="h-3.5 w-3.5 fill-current" />
              ) : (
                <Mic className="h-4 w-4" />
              )}
            </button>

            <textarea
              ref={promptInputRef}
              rows={1}
              value={draftTopic}
              disabled={loading || Boolean(doubtLoadingQ)}
              onChange={(e) => setDraftTopic(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handlePromptSubmit();
                }
              }}
              placeholder={
                mic.listening
                  ? ui.listeningPlaceholder
                  : effectiveInputMode === "doubt"
                    ? ui.doubtPlaceholder
                    : ui.inputPlaceholder
              }
              className="max-h-36 min-h-10 min-w-0 flex-1 resize-y bg-transparent px-2 py-2 text-sm text-ink placeholder:text-ink-muted focus:outline-none disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={!draftTopic.trim() || loading || Boolean(doubtLoadingQ)}
              className={cn(
                "inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl px-4 text-xs font-bold transition sm:text-sm",
                draftTopic.trim() && !loading && !doubtLoadingQ
                  ? effectiveInputMode === "doubt"
                    ? "bg-accent text-white hover:brightness-95"
                    : "bg-ink text-paper hover:bg-ink/90"
                  : "cursor-not-allowed bg-paper-line text-ink-muted"
              )}
            >
              {loading || Boolean(doubtLoadingQ) ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
              <span>
                {effectiveInputMode === "doubt" ? ui.askDoubtBtn : ui.teachBtn}
              </span>
            </button>
          </form>
        </div>
      </div>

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
            void askTeacher(conceptPrompt, activeLang, true);
          }}
        />
      )}

      <AnimatePresence>
        {zoomOpen && activeRecord?.diagramUrl && (
          <motion.div
            className="fixed inset-0 z-50 flex items-center justify-center bg-ink/75 p-4 backdrop-blur-xs"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setZoomOpen(false)}
          >
            <motion.div
              className="relative max-h-[92dvh] w-full max-w-4xl overflow-auto rounded-3xl border border-ink/20 bg-[#FAF9F6] p-5 shadow-2xl"
              initial={{ scale: 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => setZoomOpen(false)}
                className="absolute right-4 top-4 inline-flex h-8 w-8 items-center justify-center rounded-full border border-paper-line bg-white text-ink"
                aria-label="Close fullscreen diagram"
              >
                <X className="h-4 w-4" />
              </button>
              <h3 className="mb-3 pr-10 text-base font-black text-ink">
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

      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            className="fixed bottom-24 left-1/2 z-40 w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 rounded-2xl bg-ink px-4 py-2.5 text-center text-xs font-semibold text-paper shadow-lg"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}