"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Camera,
  Check,
  ChevronRight,
  FileText,
  GraduationCap,
  Mic,
  PenTool,
  ShieldCheck,
  Sparkles,
  Square,
  Volume2,
} from "lucide-react";
import { TeacherAvatar } from "@/components/avatar/TeacherAvatar";
import { CracklyLogo } from "@/components/branding/CracklyLogo";
import { MagicDemoModal } from "@/components/onboarding/MagicDemoModal";
import { CLASS_BANDS } from "@/data/curriculum";
import { TEACHERS } from "@/data/teachers";
import { cn } from "@/lib/utils";
import { useAppStore } from "@/store/useAppStore";
import type {
  ClassBandId,
  LanguageMode,
  StreamOption,
  TeacherId,
  TeacherProfile,
} from "@/types/curriculum";

interface LocalizedCopy {
  navTag: string;
  skip: string;
  heroBadge: string;
  heroLine1: string;
  heroHighlight: string;
  heroSub: string;
  trustItems: [string, string, string];
  onlineStatus: string;
  speakingStatus: string;
  listen: string;
  stop: string;
  pickTitle: string;
  pickHint: string;
  micLabel: string;
  bandMeta: Record<
    ClassBandId,
    { chip: string; desc: string; previewTags: string[] }
  >;
  demoBadge: string;
  demoTitle: string;
  demoDesc: string;
  demoTopicsLabel: string;
  demoFigureLabel: string;
  scanTitle: string;
  scanSub: string;
  scanAction: string;
  back: string;
  stepClass: string;
  stepStream: string;
  stepSubject: (hasStreams: boolean) => string;
  focusLabel: string;
  focusBoard: string;
  focusEntrance: string;
  summaryTitle: string;
  summaryClass: string;
  summaryStream: string;
  summarySubject: string;
  summaryTeacher: string;
  notPicked: string;
  noLoginHint: string;
  startBtn: string;
  footerLeft: string;
  footerRight: string;
  voiceSoon: string;
  scanSoon: string;
  voiceUnsupported: string;
}

const COPY_BY_LANG: Record<LanguageMode, LocalizedCopy> = {
  hinglish: {
    navTag: "Classes 1–12 • All Streams",
    skip: "Skip",
    heroBadge: "NCERT & All State Boards",
    heroLine1: "Har concept crack karo,",
    heroHighlight: "seedha textbook style me.",
    heroSub:
      "Aapka personal AI teacher — live HB-pencil diagrams, clear voice samjhaav aur instant auto-notes ke saath.",
    trustItems: [
      "HB-Pencil Smart Board",
      "Live Auto-Notes PDF",
      "No Signup Hassle",
    ],
    onlineStatus: "Ready to teach live",
    speakingStatus: "Speaking...",
    listen: "Suno",
    stop: "Roko",
    pickTitle: "Aaj kahan se shuru karein?",
    pickHint: "Apni class chuno — koi login form nahi.",
    micLabel: "Bolkar class batao",
    bandMeta: {
      "class-1-5": {
        chip: "Primary",
        desc: "Stories, strong basics aur visual learning",
        previewTags: ["Maths", "EVS", "English", "Hindi"],
      },
      "class-6-10": {
        chip: "Middle & High",
        desc: "All NCERT & board subjects, step-by-step",
        previewTags: ["Science", "Maths", "SST", "+4"],
      },
      "class-11-12": {
        chip: "Senior Secondary",
        desc: "Har stream aur board/entrance focus",
        previewTags: ["Science", "Commerce", "Arts", "Electives"],
      },
    },
    demoBadge: "Instant • No Login",
    demoTitle: "30-Sec Live Demo",
    demoDesc: "Live pencil highlight aur auto-notes abhi dekho",
    demoTopicsLabel: "Heart • Supply & Demand",
    demoFigureLabel: "Fig 1.1",
    scanTitle: "Seedha apni book ya copy ki photo upload karo",
    scanSub: "Class choose mat karo — exact page se wahin samjho",
    scanAction: "Scan Photo",
    back: "Back",
    stepClass: "1. Apni Class Chuno",
    stepStream: "2. Stream Chuno",
    stepSubject: (hasStreams) =>
      hasStreams ? "3. Subject Chuno" : "2. Subject Chuno",
    focusLabel: "Study Focus",
    focusBoard: "School / Board Exam",
    focusEntrance: "Entrance",
    summaryTitle: "Aapki Class Summary",
    summaryClass: "Class",
    summaryStream: "Stream",
    summarySubject: "Subject",
    summaryTeacher: "Teacher",
    notPicked: "Abhi select nahi",
    noLoginHint:
      "Abhi bina login ke shuru karo. Notes PDF save karte waqt 2-tap me account connect kar lena.",
    startBtn: "Classroom Shuru Karo",
    footerLeft: "Made for Indian students • Classes 1–12, All Streams",
    footerRight: "Phones, tablets & laptops par smooth",
    voiceSoon:
      "Bolkar class selection Phase 3 me live hoga — abhi card par tap karke start karo.",
    scanSoon:
      "Book & copy scanner Phase 4 me enable hoga — abhi apni class chuno ya Live Demo dekho.",
    voiceUnsupported: "Is browser me voice playback supported nahi hai.",
  },
  english: {
    navTag: "Classes 1–12 • All Streams",
    skip: "Skip",
    heroBadge: "NCERT & All State Boards",
    heroLine1: "Every concept explained,",
    heroHighlight: "like a teacher beside you.",
    heroSub:
      "Live HB-pencil diagrams, clear voice guidance, and automatic revision notes built for real understanding.",
    trustItems: [
      "HB-Pencil Smart Board",
      "Live Auto-Notes PDF",
      "No Signup Hassle",
    ],
    onlineStatus: "Ready to teach live",
    speakingStatus: "Speaking...",
    listen: "Listen",
    stop: "Stop",
    pickTitle: "Where should we start today?",
    pickHint: "Pick your class — no login form required.",
    micLabel: "Speak your class",
    bandMeta: {
      "class-1-5": {
        chip: "Primary",
        desc: "Stories, strong fundamentals & visual play",
        previewTags: ["Maths", "EVS", "English", "Hindi"],
      },
      "class-6-10": {
        chip: "Middle & High",
        desc: "Complete NCERT & board subjects, step-by-step",
        previewTags: ["Science", "Maths", "SST", "+4"],
      },
      "class-11-12": {
        chip: "Senior Secondary",
        desc: "Every stream with board & entrance focus",
        previewTags: ["Science", "Commerce", "Arts", "Electives"],
      },
    },
    demoBadge: "Instant • No Login",
    demoTitle: "30-Sec Live Demo",
    demoDesc: "See live pencil highlighting and auto-notes in action",
    demoTopicsLabel: "Heart • Supply & Demand",
    demoFigureLabel: "Fig 1.1",
    scanTitle: "Snap a page from your textbook or notebook",
    scanSub: "Skip menus and jump straight into your exact question",
    scanAction: "Scan Photo",
    back: "Back",
    stepClass: "1. Select Your Class",
    stepStream: "2. Choose Your Stream",
    stepSubject: (hasStreams) =>
      hasStreams ? "3. Pick a Subject" : "2. Pick a Subject",
    focusLabel: "Study Focus",
    focusBoard: "School / Board Exam",
    focusEntrance: "Entrance",
    summaryTitle: "Your Classroom Setup",
    summaryClass: "Class",
    summaryStream: "Stream",
    summarySubject: "Subject",
    summaryTeacher: "Teacher",
    notPicked: "Not selected",
    noLoginHint:
      "Jump straight in without signing up. Connect in two taps whenever you want to save PDF notes.",
    startBtn: "Enter Classroom",
    footerLeft: "Built for Indian students • Classes 1–12, All Streams",
    footerRight: "Smooth across phones, tablets & laptops",
    voiceSoon:
      "Voice class selection unlocks in Phase 3 — tap a card to begin right now.",
    scanSoon:
      "Textbook & notebook scanning unlocks in Phase 4 — pick your class or try the Live Demo.",
    voiceUnsupported: "Voice playback is not supported in this browser.",
  },
  hindi: {
    navTag: "कक्षा 1–12 • सभी स्ट्रीम्स",
    skip: "आगे बढ़ें",
    heroBadge: "NCERT व सभी स्टेट बोर्ड्स",
    heroLine1: "हर कॉन्सेप्ट समझें,",
    heroHighlight: "बिल्कुल असली टीचर की तरह।",
    heroSub:
      "HB-पेंसिल डायग्राम, लाइव आवाज़ और ऑटोमैटिक नोट्स के साथ आपकी अपनी पर्सनल क्लास।",
    trustItems: [
      "HB-पेंसिल स्मार्ट बोर्ड",
      "लाइव ऑटो-नोट्स PDF",
      "बिना साइनअप झंझट",
    ],
    onlineStatus: "लाइव पढ़ाने के लिए तैयार",
    speakingStatus: "बोल रहे हैं...",
    listen: "सुनें",
    stop: "रोकें",
    pickTitle: "आज कहाँ से शुरू करें?",
    pickHint: "अपनी कक्षा चुनें — कोई लॉगिन फॉर्म नहीं।",
    micLabel: "बोलकर कक्षा बताएं",
    bandMeta: {
      "class-1-5": {
        chip: "प्राइमरी",
        desc: "कहानियों और विज़ुअल्स से मज़बूत शुरुआत",
        previewTags: ["गणित", "EVS", "English", "हिंदी"],
      },
      "class-6-10": {
        chip: "मिडिल व हाई स्कूल",
        desc: "सभी NCERT व बोर्ड विषय, आसान स्टेप्स में",
        previewTags: ["विज्ञान", "गणित", "SST", "+4"],
      },
      "class-11-12": {
        chip: "सीनियर सेकेंडरी",
        desc: "हर स्ट्रीम, बोर्ड व प्रवेश परीक्षा फोकस",
        previewTags: ["साइंस", "कॉमर्स", "आर्ट्स", "अन्य"],
      },
    },
    demoBadge: "तुरंत • बिना लॉगिन",
    demoTitle: "30 सेकंड लाइव डेमो",
    demoDesc: "पेंसिल डायग्राम और ऑटो-नोट्स अभी लाइव देखें",
    demoTopicsLabel: "हृदय • मांग व पूर्ति",
    demoFigureLabel: "चित्र 1.1",
    scanTitle: "सीधे अपनी किताब या कॉपी की फोटो अपलोड करें",
    scanSub: "कक्षा चुनने की ज़रूरत नहीं — सवाल से सीधे शुरू करें",
    scanAction: "फोटो स्कैन",
    back: "पीछे",
    stepClass: "1. अपनी कक्षा चुनें",
    stepStream: "2. स्ट्रीम चुनें",
    stepSubject: (hasStreams) =>
      hasStreams ? "3. विषय चुनें" : "2. विषय चुनें",
    focusLabel: "पढ़ाई का लक्ष्य",
    focusBoard: "स्कूल / बोर्ड परीक्षा",
    focusEntrance: "प्रवेश परीक्षा",
    summaryTitle: "आपकी क्लास सेटिंग",
    summaryClass: "कक्षा",
    summaryStream: "स्ट्रीम",
    summarySubject: "विषय",
    summaryTeacher: "टीचर",
    notPicked: "चुनना बाकी",
    noLoginHint:
      "अभी बिना लॉगिन पढ़ाई शुरू करें। नोट्स PDF सेव करते समय 2-टैप में जुड़ सकते हैं।",
    startBtn: "क्लासरूम शुरू करें",
    footerLeft: "भारतीय छात्रों के लिए • कक्षा 1–12, सभी स्ट्रीम्स",
    footerRight: "फोन, टैबलेट और लैपटॉप पर स्मूथ",
    voiceSoon:
      "बोलकर कक्षा चुनने की सुविधा Phase 3 में आएगी — अभी कार्ड पर टैप करें।",
    scanSoon:
      "बुक और कॉपी स्कैनर Phase 4 में चालू होगा — अभी कक्षा चुनें या लाइव डेमो देखें।",
    voiceUnsupported: "इस ब्राउज़र में वॉइस प्लेबैक उपलब्ध नहीं है।",
  },
};

function getTeacherGreeting(
  teacher: TeacherProfile,
  language: LanguageMode
): string {
  if (language === "english") {
    return teacher.id === "aarav"
      ? "Hello! I am Aarav Sir. Pick your class on the right or try the 30-second live demo to see how we break down tough topics."
      : "Hi! I am Ananya Ma'am. Let us make every chapter crystal clear — pick your class or watch a quick live demo.";
  }
  if (language === "hindi") {
    return teacher.id === "aarav"
      ? "नमस्ते! मैं आरव सर हूँ। अपनी कक्षा चुनें या 30 सेकंड का लाइव डेमो देखकर पढ़ाई शुरू करें।"
      : "नमस्ते! मैं अनन्या मैम हूँ। चलिए हर चैप्टर को आसान बनाते हैं — अपनी कक्षा चुनें या डेमो देखें।";
  }
  return teacher.id === "aarav"
    ? "Namaste! Main hoon Aarav Sir. Bolo ya class chuno — aaj ek naya concept bilkul aasan tarike se crack karte hain."
    : "Namaste! Main hoon Ananya Ma'am. Chalo padhai ko simple aur interesting banate hain — aaj kya samajhna hai?";
}

function getTeacherLabel(id: TeacherId, language: LanguageMode): string {
  if (language === "hindi") {
    return id === "aarav" ? "आरव सर" : "अनन्या मैम";
  }
  return id === "aarav" ? "Aarav Sir" : "Ananya Ma'am";
}

function getTeacherTagline(id: TeacherId, language: LanguageMode): string {
  if (language === "hindi") {
    return id === "aarav" ? "शांत व लॉजिकल" : "जोशीली व सरल";
  }
  return id === "aarav" ? "Calm & Logical" : "Energetic & Detailed";
}

const LANGUAGE_OPTIONS: { id: LanguageMode; label: string }[] = [
  { id: "hinglish", label: "Hinglish" },
  { id: "english", label: "English" },
  { id: "hindi", label: "हिंदी" },
];

export function OpeningExperience() {
  const router = useRouter();
  const [showSplash, setShowSplash] = useState(true);
  const [demoOpen, setDemoOpen] = useState(false);
  const [infoToast, setInfoToast] = useState<string | null>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);

  const {
    classBand,
    selectedClass,
    selectedStream,
    selectedSubject,
    teacherId,
    language,
    examMode,
    ensureGuestId,
    setClassBand,
    setSelectedClass,
    setSelectedStream,
    setSelectedSubject,
    setTeacherId,
    setLanguage,
    setExamMode,
    resetSelection,
  } = useAppStore();

  const copy = COPY_BY_LANG[language];
  const teacher = TEACHERS.find((t) => t.id === teacherId) ?? TEACHERS[0];
  const activeBand = CLASS_BANDS.find((b) => b.id === classBand) ?? null;
  const activeStream: StreamOption | null =
    activeBand?.streams?.find((s) => s.id === selectedStream) ?? null;
  const greetingText = getTeacherGreeting(teacher, language);

  useEffect(() => {
    const timer = window.setTimeout(() => setShowSplash(false), 1550);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!infoToast) return;
    const timer = window.setTimeout(() => setInfoToast(null), 3500);
    return () => window.clearTimeout(timer);
  }, [infoToast]);

  // Clean up speech synthesis if component unmounts
  useEffect(() => {
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const stopGreetingSpeech = () => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  };

  const handleToggleGreetingSpeech = () => {
    if (isSpeaking) {
      stopGreetingSpeech();
      return;
    }
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      setInfoToast(copy.voiceUnsupported);
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(greetingText);
    utterance.lang = language === "hindi" ? "hi-IN" : "en-IN";
    utterance.rate = teacher.id === "aarav" ? 0.96 : 1.03;
    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);
    setIsSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

  const handleSwitchTeacher = (id: TeacherId) => {
    stopGreetingSpeech();
    setTeacherId(id);
  };

  const handleSwitchLanguage = (lang: LanguageMode) => {
    stopGreetingSpeech();
    setLanguage(lang);
  };

  const handlePickBand = (bandId: ClassBandId) => {
    stopGreetingSpeech();
    setClassBand(bandId);
  };

  const handleStartClassroom = () => {
    stopGreetingSpeech();
    ensureGuestId();
    const sessionId = `s_${Date.now().toString(36)}`;
    router.push(`/classroom/${sessionId}`);
  };

  const canStart =
    Boolean(selectedClass) &&
    Boolean(selectedSubject) &&
    (classBand !== "class-11-12" || Boolean(selectedStream));

  const subjectList =
    classBand === "class-11-12"
      ? activeStream?.subjects ?? []
      : activeBand?.defaultSubjects ?? [];

  const trustIcons = [PenTool, FileText, ShieldCheck];

  return (
    <div className="bg-paper-grid flex min-h-dvh w-full flex-col">
      <AnimatePresence mode="wait">
        {showSplash ? (
          <motion.main
            key="splash"
            className="relative flex min-h-dvh w-full flex-col items-center justify-center px-6"
            initial={{ opacity: 1 }}
            exit={{ opacity: 0, scale: 0.98 }}
            transition={{ duration: 0.3 }}
          >
            <button
              type="button"
              onClick={() => setShowSplash(false)}
              className="absolute right-6 top-6 rounded-full border border-paper-line bg-paper-surface px-4 py-1.5 text-xs font-semibold text-ink-muted transition hover:border-ink/40 hover:text-ink"
            >
              {copy.skip}
            </button>
            <CracklyLogo size="lg" animate showTagline />
          </motion.main>
        ) : (
          <motion.div
            key="welcome-shell"
            className="flex min-h-dvh w-full flex-col"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.3 }}
          >
            {/* Full-Width Top Navigation Bar */}
            <header className="sticky top-0 z-30 w-full border-b border-paper-line bg-paper/92 backdrop-blur-md">
              <div className="flex h-16 w-full items-center justify-between gap-4 px-4 sm:px-8 lg:px-12 xl:px-16 2xl:px-20">
                <div className="flex items-center gap-4">
                  <button
                    type="button"
                    onClick={() => {
                      stopGreetingSpeech();
                      resetSelection();
                    }}
                    className="whitespace-nowrap text-left focus:outline-none"
                    aria-label="Crackly home"
                  >
                    <CracklyLogo size="sm" animate={false} />
                  </button>
                  <span className="hidden h-5 w-px bg-paper-line sm:inline-block" />
                  <span className="hidden whitespace-nowrap text-xs font-semibold text-ink-muted sm:inline-block">
                    {copy.navTag}
                  </span>
                </div>

                {/* Single-line Language Switcher */}
                <div className="flex shrink-0 items-center rounded-full border border-ink/15 bg-paper-surface p-1 shadow-[2px_2px_0px_#E5E2D9]">
                  {LANGUAGE_OPTIONS.map((lang) => {
                    const active = language === lang.id;
                    return (
                      <button
                        key={lang.id}
                        type="button"
                        onClick={() => handleSwitchLanguage(lang.id)}
                        className={cn(
                          "whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-bold transition",
                          active
                            ? "bg-ink text-paper"
                            : "text-ink-muted hover:text-ink"
                        )}
                      >
                        {lang.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </header>

            {/* Full-Screen Main Canvas */}
            <main className="flex w-full flex-1 flex-col justify-center px-4 py-6 sm:px-8 sm:py-8 lg:px-12 lg:py-8 xl:px-16 2xl:px-20">
              <AnimatePresence mode="wait">
                {!activeBand ? (
                  <motion.div
                    key="step-band"
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.25 }}
                    className="grid w-full items-center gap-8 lg:grid-cols-[1fr_1.15fr] lg:gap-12 xl:gap-16"
                  >
                    {/* LEFT COLUMN: Hero + Illustrated Teacher Greeting Card */}
                    <section className="flex flex-col justify-center space-y-6">
                      <div className="space-y-4">
                        <span className="inline-flex w-fit items-center gap-2 whitespace-nowrap rounded-full border border-ink/15 bg-paper-surface px-3.5 py-1.5 text-xs font-bold text-ink shadow-[2px_2px_0px_#E5E2D9]">
                          <span className="h-2 w-2 rounded-full bg-accent" />
                          {copy.heroBadge}
                        </span>

                        <h1 className="text-3xl font-black leading-[1.15] tracking-tight text-ink sm:text-5xl xl:text-[54px]">
                          {copy.heroLine1}
                          <br />
                          <span
                            className="box-decoration-clone rounded-sm px-1"
                            style={{
                              backgroundImage:
                                "linear-gradient(to top, #FDE047 0%, #FDE047 36%, transparent 36%)",
                            }}
                          >
                            {copy.heroHighlight}
                          </span>
                        </h1>

                        <p className="max-w-xl text-base leading-relaxed text-ink-muted sm:text-lg">
                          {copy.heroSub}
                        </p>
                      </div>

                      {/* Upgraded AI Teacher Card — Matching Stationery Shadow */}
                      <div className="rounded-3xl border-2 border-ink/80 bg-paper-surface p-5 shadow-[5px_5px_0px_#E5E2D9] sm:p-6">
                        <div className="flex items-start gap-4">
                          <TeacherAvatar
                            teacherId={teacher.id}
                            size="lg"
                            isSpeaking={isSpeaking}
                          />

                          <div className="min-w-0 flex-1 space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="whitespace-nowrap text-base font-extrabold text-ink">
                                {getTeacherLabel(teacher.id, language)}
                              </span>
                              <span className="whitespace-nowrap rounded-full border border-paper-line bg-paper px-2.5 py-0.5 text-[11px] font-bold text-ink-muted">
                                {getTeacherTagline(teacher.id, language)}
                              </span>
                              <span
                                className={cn(
                                  "whitespace-nowrap text-[11px] font-bold",
                                  isSpeaking
                                    ? "text-accent"
                                    : "text-emerald-700"
                                )}
                              >
                                •{" "}
                                {isSpeaking
                                  ? copy.speakingStatus
                                  : copy.onlineStatus}
                              </span>
                            </div>
                            <p className="text-sm leading-relaxed text-ink sm:text-[15px]">
                              {greetingText}
                            </p>
                          </div>
                        </div>

                        {/* Single-Line Controls Row */}
                        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-paper-line pt-4">
                          <div className="inline-flex items-center rounded-full border border-paper-line bg-paper p-1">
                            {TEACHERS.map((t) => {
                              const active = t.id === teacherId;
                              return (
                                <button
                                  key={t.id}
                                  type="button"
                                  onClick={() => handleSwitchTeacher(t.id)}
                                  className={cn(
                                    "whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-bold transition",
                                    active
                                      ? "bg-ink text-paper"
                                      : "text-ink-muted hover:text-ink"
                                  )}
                                >
                                  {getTeacherLabel(t.id, language)}
                                </button>
                              );
                            })}
                          </div>

                          <button
                            type="button"
                            onClick={handleToggleGreetingSpeech}
                            className={cn(
                              "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-4 py-1.5 text-xs font-bold transition",
                              isSpeaking
                                ? "border-ink bg-highlight text-ink"
                                : "border-ink/20 bg-paper text-ink hover:border-ink hover:bg-highlight/50"
                            )}
                          >
                            {isSpeaking ? (
                              <>
                                <Square className="h-3 w-3 fill-current" />
                                {copy.stop}
                              </>
                            ) : (
                              <>
                                <Volume2 className="h-3.5 w-3.5" />
                                {copy.listen}
                              </>
                            )}
                          </button>
                        </div>
                      </div>

                      {/* Clean 3-Point Value Strip */}
                      <div className="flex flex-wrap items-center gap-x-6 gap-y-2.5 pt-1">
                        {copy.trustItems.map((label, idx) => {
                          const Icon = trustIcons[idx];
                          return (
                            <div
                              key={label}
                              className="inline-flex items-center gap-2 text-xs font-bold text-ink-muted sm:text-sm"
                            >
                              <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg border border-paper-line bg-paper-surface text-ink">
                                <Icon className="h-3.5 w-3.5" />
                              </span>
                              <span>{label}</span>
                            </div>
                          );
                        })}
                      </div>
                    </section>

                    {/* RIGHT COLUMN: Class 1–12 Grid + Featured Demo Sketch + Scan Bar */}
                    <section className="flex flex-col justify-center space-y-5">
                      <div className="flex items-end justify-between gap-4">
                        <div>
                          <h2 className="text-xl font-black tracking-tight text-ink sm:text-2xl">
                            {copy.pickTitle}
                          </h2>
                          <p className="mt-1 text-sm font-medium text-ink-muted">
                            {copy.pickHint}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setInfoToast(copy.voiceSoon)}
                          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 border-ink bg-paper-surface text-ink shadow-[2px_2px_0px_#1A1A1A] transition hover:-translate-y-0.5 hover:bg-highlight"
                          aria-label={copy.micLabel}
                          title={copy.micLabel}
                        >
                          <Mic className="h-5 w-5" />
                        </button>
                      </div>

                      {/* Spacious 2x2 Action Grid */}
                      <div className="grid gap-4 sm:grid-cols-2">
                        {CLASS_BANDS.map((band) => {
                          const meta = copy.bandMeta[band.id];
                          return (
                            <button
                              key={band.id}
                              type="button"
                              onClick={() => handlePickBand(band.id)}
                              className="group flex min-h-44 flex-col justify-between rounded-3xl border-2 border-ink/20 bg-paper-surface p-5 text-left shadow-[3px_3px_0px_#E5E2D9] transition hover:-translate-y-0.5 hover:border-ink hover:shadow-[5px_5px_0px_#1A1A1A] active:translate-y-0 sm:p-6"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-2">
                                  <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-paper-line bg-paper text-ink transition group-hover:border-ink group-hover:bg-highlight">
                                    {band.id === "class-1-5" ? (
                                      <Sparkles className="h-5 w-5" />
                                    ) : band.id === "class-6-10" ? (
                                      <BookOpen className="h-5 w-5" />
                                    ) : (
                                      <GraduationCap className="h-5 w-5" />
                                    )}
                                  </span>
                                  <span className="whitespace-nowrap rounded-full bg-paper px-2.5 py-1 text-[11px] font-bold text-ink-muted">
                                    {meta.chip}
                                  </span>
                                </span>
                                <ChevronRight className="h-5 w-5 text-ink-muted transition group-hover:translate-x-0.5 group-hover:text-ink" />
                              </div>

                              <div className="mt-4">
                                <h3 className="text-xl font-black tracking-tight text-ink sm:text-2xl">
                                  {band.label}
                                </h3>
                                <p className="mt-1 text-xs font-medium leading-snug text-ink-muted sm:text-sm">
                                  {meta.desc}
                                </p>
                                {/* Quick Subject Chips */}
                                <div className="mt-3 flex flex-wrap gap-1.5">
                                  {meta.previewTags.map((tag) => (
                                    <span
                                      key={tag}
                                      className="rounded-md border border-paper-line bg-paper px-2 py-0.5 text-[10px] font-bold text-ink-muted transition group-hover:border-ink/20 group-hover:text-ink"
                                    >
                                      {tag}
                                    </span>
                                  ))}
                                </div>
                              </div>
                            </button>
                          );
                        })}

                        {/* Featured 30-Sec Live Demo Card with Mini Pencil Sketch */}
                        <button
                          type="button"
                          onClick={() => {
                            stopGreetingSpeech();
                            setDemoOpen(true);
                          }}
                          className="group relative flex min-h-44 flex-col justify-between overflow-hidden rounded-3xl border-2 border-ink bg-highlight p-5 text-left shadow-[4px_4px_0px_#1A1A1A] transition hover:-translate-y-0.5 hover:shadow-[6px_6px_0px_#1A1A1A] active:translate-y-0 sm:p-6"
                        >
                          <div className="relative z-10 flex items-center justify-between gap-2">
                            <span className="inline-flex whitespace-nowrap items-center rounded-full bg-ink px-3 py-1 text-[11px] font-bold text-paper">
                              {copy.demoBadge}
                            </span>
                            <span className="inline-flex h-10 w-10 items-center justify-center rounded-full border-2 border-ink bg-paper-surface text-ink transition group-hover:translate-x-0.5">
                              <ArrowRight className="h-5 w-5" />
                            </span>
                          </div>

                          <div className="relative z-10 mt-4 flex items-end justify-between gap-3">
                            <div>
                              <h3 className="text-xl font-black tracking-tight text-ink sm:text-2xl">
                                {copy.demoTitle}
                              </h3>
                              <p className="mt-1 text-xs font-bold leading-snug text-ink/80 sm:text-sm">
                                {copy.demoDesc}
                              </p>
                              <p className="mt-2.5 inline-flex items-center gap-1 rounded-md border border-ink/20 bg-paper-surface/75 px-2 py-0.5 text-[10px] font-bold text-ink">
                                {copy.demoTopicsLabel}
                              </p>
                            </div>

                            {/* Mini Floating Fig 1.1 HB-Pencil Sketch Card */}
                            <div
                              aria-hidden="true"
                              className="hidden shrink-0 rotate-3 rounded-xl border-2 border-ink bg-paper p-1.5 shadow-[2px_2px_0px_#1A1A1A] transition duration-300 group-hover:rotate-1 sm:block"
                            >
                              <svg
                                viewBox="0 0 64 40"
                                className="h-10 w-16"
                                fill="none"
                              >
                                <path
                                  d="M 8 6 V 34 H 56"
                                  stroke="#1A1A1A"
                                  strokeWidth={1.8}
                                  strokeLinecap="round"
                                />
                                <line
                                  x1={14}
                                  y1={11}
                                  x2={50}
                                  y2={30}
                                  stroke="#2563EB"
                                  strokeWidth={2}
                                  strokeLinecap="round"
                                />
                                <line
                                  x1={14}
                                  y1={30}
                                  x2={50}
                                  y2={11}
                                  stroke="#1A1A1A"
                                  strokeWidth={1.8}
                                  strokeLinecap="round"
                                />
                                <circle
                                  cx={32}
                                  cy={20.5}
                                  r={3.5}
                                  fill="#FDE047"
                                  stroke="#1A1A1A"
                                  strokeWidth={1.5}
                                />
                              </svg>
                              <span className="mt-0.5 block text-center text-[8px] font-extrabold text-ink-muted">
                                {copy.demoFigureLabel}
                              </span>
                            </div>
                          </div>
                        </button>
                      </div>

                      {/* Upgraded Book / Notebook Scan Bar */}
                      <button
                        type="button"
                        onClick={() => setInfoToast(copy.scanSoon)}
                        className="group flex w-full flex-col gap-3 rounded-3xl border-2 border-dashed border-ink/35 bg-paper-surface/95 px-5 py-4 text-left transition hover:border-ink hover:bg-paper-surface hover:shadow-[3px_3px_0px_#E5E2D9] sm:flex-row sm:items-center sm:justify-between sm:px-6"
                      >
                        <div className="flex items-center gap-3.5">
                          <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-accent/20 bg-accent/10 text-accent transition group-hover:border-ink group-hover:bg-accent group-hover:text-white">
                            <Camera className="h-5 w-5" />
                          </span>
                          <div>
                            <p className="text-sm font-extrabold text-ink sm:text-base">
                              {copy.scanTitle}
                            </p>
                            <p className="text-xs font-medium text-ink-muted sm:text-sm">
                              {copy.scanSub}
                            </p>
                          </div>
                        </div>
                        <span className="inline-flex w-fit shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-ink/20 bg-paper px-4 py-2 text-xs font-bold text-ink transition group-hover:border-ink group-hover:bg-highlight">
                          {copy.scanAction}
                          <ArrowRight className="h-3.5 w-3.5" />
                        </span>
                      </button>
                    </section>
                  </motion.div>
                ) : (
                  <motion.div
                    key="step-details"
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.25 }}
                    className="grid w-full items-start gap-6 lg:grid-cols-[1fr_360px] xl:gap-8"
                  >
                    {/* Main Selection Panel */}
                    <section className="rounded-3xl border-2 border-ink/20 bg-paper-surface p-5 shadow-[4px_4px_0px_#E5E2D9] sm:p-8">
                      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-paper-line pb-4">
                        <button
                          type="button"
                          onClick={resetSelection}
                          className="inline-flex items-center gap-1.5 rounded-full border border-paper-line bg-paper px-4 py-2 text-xs font-bold text-ink transition hover:border-ink"
                        >
                          <ArrowLeft className="h-3.5 w-3.5" />
                          {copy.back}
                        </button>
                        <div className="flex items-center gap-2">
                          <span className="rounded-full bg-paper px-3 py-1 text-xs font-bold text-ink-muted">
                            {copy.bandMeta[activeBand.id].chip}
                          </span>
                          <span className="rounded-full border border-ink/20 bg-highlight px-3.5 py-1 text-xs font-black text-ink">
                            {activeBand.label}
                          </span>
                        </div>
                      </div>

                      {/* 1. Exact Class */}
                      <div className="mt-6">
                        <p className="mb-3 text-xs font-extrabold uppercase tracking-wider text-ink-muted">
                          {copy.stepClass}
                        </p>
                        <div className="flex flex-wrap gap-2.5">
                          {activeBand.classes.map((cls) => {
                            const active = selectedClass === cls;
                            return (
                              <button
                                key={cls}
                                type="button"
                                onClick={() => setSelectedClass(cls)}
                                className={cn(
                                  "min-w-24 rounded-2xl border-2 px-5 py-3 text-sm font-extrabold transition sm:text-base",
                                  active
                                    ? "border-ink bg-ink text-paper shadow-[3px_3px_0px_#FDE047]"
                                    : "border-paper-line bg-paper text-ink hover:border-ink/50"
                                )}
                              >
                                Class {cls}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* 2. Stream Selector (Class 11–12) */}
                      {activeBand.streams && (
                        <div className="mt-7">
                          <p className="mb-3 text-xs font-extrabold uppercase tracking-wider text-ink-muted">
                            {copy.stepStream}
                          </p>
                          <div className="grid gap-3 sm:grid-cols-2">
                            {activeBand.streams.map((stream) => {
                              const active = selectedStream === stream.id;
                              return (
                                <button
                                  key={stream.id}
                                  type="button"
                                  onClick={() => setSelectedStream(stream.id)}
                                  className={cn(
                                    "rounded-2xl border-2 p-4 text-left transition",
                                    active
                                      ? "border-ink bg-highlight/45 shadow-[3px_3px_0px_#1A1A1A]"
                                      : "border-paper-line bg-paper hover:border-ink/50"
                                  )}
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-sm font-extrabold text-ink sm:text-base">
                                      {stream.label}
                                    </span>
                                    {active && (
                                      <Check className="h-4 w-4 shrink-0 text-ink" />
                                    )}
                                  </div>
                                  <p className="mt-1 text-xs font-medium text-ink-muted sm:text-sm">
                                    {stream.description}
                                  </p>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* 3. Subject Selector */}
                      {subjectList.length > 0 && (
                        <div className="mt-7">
                          <p className="mb-3 text-xs font-extrabold uppercase tracking-wider text-ink-muted">
                            {copy.stepSubject(Boolean(activeBand.streams))}
                          </p>
                          <div className="flex flex-wrap gap-2.5">
                            {subjectList.map((subject) => {
                              const active = selectedSubject === subject;
                              return (
                                <button
                                  key={subject}
                                  type="button"
                                  onClick={() => setSelectedSubject(subject)}
                                  className={cn(
                                    "rounded-full border-2 px-5 py-2.5 text-sm font-bold transition",
                                    active
                                      ? "border-ink bg-highlight text-ink"
                                      : "border-paper-line bg-paper text-ink hover:border-ink/50"
                                  )}
                                >
                                  {subject}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Optional Exam Focus for Class 11–12 */}
                      {activeBand.streams && activeStream && (
                        <div className="mt-7 rounded-2xl border border-paper-line bg-paper p-4">
                          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                            <span className="text-xs font-extrabold uppercase tracking-wider text-ink-muted">
                              {copy.focusLabel}
                            </span>
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                onClick={() => setExamMode("board")}
                                className={cn(
                                  "whitespace-nowrap rounded-full px-4 py-2 text-xs font-bold transition",
                                  examMode === "board"
                                    ? "bg-ink text-paper"
                                    : "border border-paper-line bg-paper-surface text-ink-muted hover:text-ink"
                                )}
                              >
                                {copy.focusBoard}
                              </button>
                              <button
                                type="button"
                                onClick={() => setExamMode("competitive")}
                                className={cn(
                                  "whitespace-nowrap rounded-full px-4 py-2 text-xs font-bold transition",
                                  examMode === "competitive"
                                    ? "bg-accent text-white"
                                    : "border border-paper-line bg-paper-surface text-ink-muted hover:text-ink"
                                )}
                              >
                                {copy.focusEntrance} (
                                {activeStream.competitiveTags?.join(" / ") ??
                                  "CUET"}
                                )
                              </button>
                            </div>
                          </div>
                        </div>
                      )}
                    </section>

                    {/* Sticky Summary & Launch Card with Teacher Avatar */}
                    <aside className="rounded-3xl border-2 border-ink bg-paper-surface p-5 shadow-[5px_5px_0px_#1A1A1A] lg:sticky lg:top-24 sm:p-6">
                      <div className="flex items-center gap-3">
                        <TeacherAvatar
                          teacherId={teacher.id}
                          size="sm"
                          showStatus={false}
                        />
                        <div>
                          <h2 className="text-base font-black text-ink">
                            {copy.summaryTitle}
                          </h2>
                          <p className="text-xs font-medium text-ink-muted">
                            {getTeacherLabel(teacher.id, language)}
                          </p>
                        </div>
                      </div>

                      <dl className="mt-4 space-y-3 border-y border-paper-line py-4 text-sm">
                        <div className="flex items-center justify-between gap-2">
                          <dt className="font-medium text-ink-muted">
                            {copy.summaryTeacher}
                          </dt>
                          <dd className="font-extrabold text-ink">
                            {getTeacherLabel(teacher.id, language)}
                          </dd>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <dt className="font-medium text-ink-muted">
                            {copy.summaryClass}
                          </dt>
                          <dd className="font-extrabold text-ink">
                            {selectedClass
                              ? `Class ${selectedClass}`
                              : copy.notPicked}
                          </dd>
                        </div>
                        {activeBand.streams && (
                          <div className="flex items-center justify-between gap-2">
                            <dt className="font-medium text-ink-muted">
                              {copy.summaryStream}
                            </dt>
                            <dd className="font-extrabold text-ink">
                              {activeStream?.shortLabel ?? copy.notPicked}
                            </dd>
                          </div>
                        )}
                        <div className="flex items-center justify-between gap-2">
                          <dt className="font-medium text-ink-muted">
                            {copy.summarySubject}
                          </dt>
                          <dd className="text-right font-extrabold text-ink">
                            {selectedSubject ?? copy.notPicked}
                          </dd>
                        </div>
                      </dl>

                      <p className="mt-4 text-xs leading-relaxed text-ink-muted">
                        {copy.noLoginHint}
                      </p>

                      <button
                        type="button"
                        disabled={!canStart}
                        onClick={handleStartClassroom}
                        className={cn(
                          "mt-5 inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl text-sm font-extrabold transition",
                          canStart
                            ? "bg-ink text-paper hover:bg-ink/90"
                            : "cursor-not-allowed bg-paper-line text-ink-muted"
                        )}
                      >
                        {copy.startBtn}
                        <ArrowRight className="h-4 w-4" />
                      </button>
                    </aside>
                  </motion.div>
                )}
              </AnimatePresence>
            </main>

            {/* Full-Width Clean Footer */}
            <footer className="w-full border-t border-paper-line bg-paper/80">
              <div className="flex flex-col items-center justify-between gap-1 px-4 py-3.5 text-center text-xs font-medium text-ink-muted sm:flex-row sm:px-8 sm:text-left lg:px-12 xl:px-16 2xl:px-20">
                <span>{copy.footerLeft}</span>
                <span>{copy.footerRight}</span>
              </div>
            </footer>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Lightweight Toast */}
      <AnimatePresence>
        {infoToast && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            className="fixed bottom-5 left-1/2 z-40 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 rounded-2xl border border-ink bg-ink px-4 py-3 text-center text-xs font-semibold text-paper shadow-lg"
          >
            {infoToast}
          </motion.div>
        )}
      </AnimatePresence>

      {/* 30-Sec Magic Demo Modal */}
      <MagicDemoModal
        open={demoOpen}
        teacher={teacher}
        onClose={() => setDemoOpen(false)}
        onPickClass={() => {
          resetSelection();
        }}
      />
    </div>
  );
}