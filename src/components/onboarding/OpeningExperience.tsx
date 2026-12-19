"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Camera,
  Check,
  ChevronRight,
  GraduationCap,
  Mic,
  Sparkles,
  Square,
  Volume2,
} from "lucide-react";
import { TeacherAvatar } from "@/components/avatar/TeacherAvatar";
import { CracklyLogo } from "@/components/branding/CracklyLogo";
import { MagicDemoModal } from "@/components/onboarding/MagicDemoModal";
import {
  PhotoScanModal,
  type ScanConfirmPayload,
} from "@/components/scanner/PhotoScanModal";
import { CLASS_BANDS } from "@/data/curriculum";
import { TEACHERS } from "@/data/teachers";
import { parseVoiceStartCommand, useVoiceInput } from "@/hooks/useVoiceInput";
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
  heroLine1: string;
  heroHighlight: string;
  listen: string;
  stop: string;
  pickTitle: string;
  micLabel: string;
  listeningLabel: string;
  voiceNoMatch: string;
  bandMeta: Record<ClassBandId, { chip: string; previewTags: string[] }>;
  demoTitle: string;
  demoTopicsLabel: string;
  demoFigureLabel: string;
  scanTitle: string;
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
  startBtn: string;
  voiceUnsupported: string;
}

const COPY_BY_LANG: Record<LanguageMode, LocalizedCopy> = {
  hinglish: {
    navTag: "Classes 1–12",
    skip: "Skip",
    heroLine1: "Har concept crack karo,",
    heroHighlight: "seedha textbook style me.",
    listen: "Suno",
    stop: "Roko",
    pickTitle: "Aaj kahan se shuru karein?",
    micLabel: "Bolkar class ya topic batao",
    listeningLabel: "Sun raha hoon...",
    voiceNoMatch: "Class ya topic clear nahi mila — dobara bolo.",
    bandMeta: {
      "class-1-5": {
        chip: "Primary",
        previewTags: ["Maths", "EVS", "English", "Hindi"],
      },
      "class-6-10": {
        chip: "Middle & High",
        previewTags: ["Science", "Maths", "SST", "+4"],
      },
      "class-11-12": {
        chip: "Senior Secondary",
        previewTags: ["Science", "Commerce", "Arts", "Electives"],
      },
    },
    demoTitle: "30-Sec Live Demo",
    demoTopicsLabel: "Class 1–12 • All Subjects",
    demoFigureLabel: "Fig 1.1",
    scanTitle: "Book ya copy ki photo se solve karo",
    scanAction: "Scan Photo",
    back: "Back",
    stepClass: "1. Apni Class Chuno",
    stepStream: "2. Stream Chuno",
    stepSubject: (hasStreams) =>
      hasStreams ? "3. Subject Chuno" : "2. Subject Chuno",
    focusLabel: "Study Focus",
    focusBoard: "School / Board Exam",
    focusEntrance: "Entrance",
    summaryTitle: "Class Summary",
    summaryClass: "Class",
    summaryStream: "Stream",
    summarySubject: "Subject",
    summaryTeacher: "Teacher",
    notPicked: "Select nahi",
    startBtn: "Classroom Shuru Karo",
    voiceUnsupported: "Is browser me voice playback supported nahi hai.",
  },
  english: {
    navTag: "Classes 1–12",
    skip: "Skip",
    heroLine1: "Every concept explained,",
    heroHighlight: "like a teacher beside you.",
    listen: "Listen",
    stop: "Stop",
    pickTitle: "Where should we start?",
    micLabel: "Speak a class or topic",
    listeningLabel: "Listening...",
    voiceNoMatch: "Didn't catch a class or topic — try again.",
    bandMeta: {
      "class-1-5": {
        chip: "Primary",
        previewTags: ["Maths", "EVS", "English", "Hindi"],
      },
      "class-6-10": {
        chip: "Middle & High",
        previewTags: ["Science", "Maths", "SST", "+4"],
      },
      "class-11-12": {
        chip: "Senior Secondary",
        previewTags: ["Science", "Commerce", "Arts", "Electives"],
      },
    },
    demoTitle: "30-Sec Live Demo",
    demoTopicsLabel: "Class 1–12 • All Subjects",
    demoFigureLabel: "Fig 1.1",
    scanTitle: "Solve directly from a book or notebook photo",
    scanAction: "Scan Photo",
    back: "Back",
    stepClass: "1. Select Your Class",
    stepStream: "2. Choose Your Stream",
    stepSubject: (hasStreams) =>
      hasStreams ? "3. Pick a Subject" : "2. Pick a Subject",
    focusLabel: "Study Focus",
    focusBoard: "School / Board Exam",
    focusEntrance: "Entrance",
    summaryTitle: "Class Summary",
    summaryClass: "Class",
    summaryStream: "Stream",
    summarySubject: "Subject",
    summaryTeacher: "Teacher",
    notPicked: "Not selected",
    startBtn: "Enter Classroom",
    voiceUnsupported: "Voice playback is not supported in this browser.",
  },
  hindi: {
    navTag: "कक्षा 1–12",
    skip: "आगे बढ़ें",
    heroLine1: "हर कॉन्सेप्ट समझें,",
    heroHighlight: "बिल्कुल असली टीचर की तरह।",
    listen: "सुनें",
    stop: "रोकें",
    pickTitle: "आज कहाँ से शुरू करें?",
    micLabel: "बोलकर कक्षा या टॉपिक बताएं",
    listeningLabel: "सुन रहा हूँ...",
    voiceNoMatch: "कक्षा या टॉपिक समझ नहीं आया — फिर बोलें।",
    bandMeta: {
      "class-1-5": {
        chip: "प्राइमरी",
        previewTags: ["गणित", "EVS", "English", "हिंदी"],
      },
      "class-6-10": {
        chip: "मिडिल व हाई स्कूल",
        previewTags: ["विज्ञान", "गणित", "SST", "+4"],
      },
      "class-11-12": {
        chip: "सीनियर सेकेंडरी",
        previewTags: ["साइंस", "कॉमर्स", "आर्ट्स", "अन्य"],
      },
    },
    demoTitle: "30 सेकंड लाइव डेमो",
    demoTopicsLabel: "कक्षा 1–12 • सभी विषय",
    demoFigureLabel: "चित्र 1.1",
    scanTitle: "किताब या कॉपी की फोटो से सीधे हल करें",
    scanAction: "फोटो स्कैन",
    back: "पीछे",
    stepClass: "1. अपनी कक्षा चुनें",
    stepStream: "2. स्ट्रीम चुनें",
    stepSubject: (hasStreams) =>
      hasStreams ? "3. विषय चुनें" : "2. विषय चुनें",
    focusLabel: "पढ़ाई का लक्ष्य",
    focusBoard: "स्कूल / बोर्ड परीक्षा",
    focusEntrance: "प्रवेश परीक्षा",
    summaryTitle: "क्लास सेटिंग",
    summaryClass: "कक्षा",
    summaryStream: "स्ट्रीम",
    summarySubject: "विषय",
    summaryTeacher: "टीचर",
    notPicked: "चुनना बाकी",
    startBtn: "क्लासरूम शुरू करें",
    voiceUnsupported: "इस ब्राउज़र में वॉइस प्लेबैक उपलब्ध नहीं है।",
  },
};

function getTeacherGreeting(
  teacher: TeacherProfile,
  language: LanguageMode
): string {
  if (language === "english") {
    return teacher.id === "aarav"
      ? "Hello! I am Aarav Sir. Pick your class or scan a question to get started."
      : "Hi! I am Ananya Ma'am. Pick your class and let us simplify your next chapter.";
  }
  if (language === "hindi") {
    return teacher.id === "aarav"
      ? "नमस्ते! मैं आरव सर हूँ। अपनी कक्षा चुनें या सवाल स्कैन करके शुरू करें।"
      : "नमस्ते! मैं अनन्या मैम हूँ। अपनी कक्षा चुनें और आज का टॉपिक आसान बनाएं।";
  }
  return teacher.id === "aarav"
    ? "Namaste! Main hoon Aarav Sir. Class chuno ya question scan karke shuru karo."
    : "Namaste! Main hoon Ananya Ma'am. Chalo aaj ka topic bilkul simple banate hain.";
}

function getTeacherLabel(id: TeacherId, language: LanguageMode): string {
  if (language === "hindi") {
    return id === "aarav" ? "आरव सर" : "अनन्या मैम";
  }
  return id === "aarav" ? "Aarav Sir" : "Ananya Ma'am";
}

function inferStreamFromSubject(
  subject: string
): "science" | "commerce" | "arts" | "languages-electives" {
  const s = subject.toLowerCase();
  if (/(physics|chem|math|bio|computer|science)/.test(s)) return "science";
  if (/(account|econ|business|commerce)/.test(s)) return "commerce";
  if (/(history|geo|politic|socio|psych|arts)/.test(s)) return "arts";
  return "languages-electives";
}

const LANGUAGE_OPTIONS: { id: LanguageMode; label: string }[] = [
  { id: "hinglish", label: "Hinglish" },
  { id: "english", label: "English" },
  { id: "hindi", label: "हिंदी" },
];

export function OpeningExperience() {
  const router = useRouter();
  const [showSplash, setShowSplash] = useState(true);
  const [showDetails, setShowDetails] = useState(false);
  const [demoOpen, setDemoOpen] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);
  const [infoToast, setInfoToast] = useState<string | null>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [liveVoiceText, setLiveVoiceText] = useState("");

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

  const stopGreetingSpeech = useCallback(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  }, []);

  const handleVoiceCommandFinal = useCallback(
    (transcript: string) => {
      setLiveVoiceText("");
      const parsed = parseVoiceStartCommand(transcript);

      if (parsed.topicPrompt) {
        stopGreetingSpeech();
        ensureGuestId();

        const targetClass = parsed.classLevel ?? selectedClass ?? 10;
        const bandId: ClassBandId =
          parsed.classBand ??
          (targetClass <= 5
            ? "class-1-5"
            : targetClass <= 10
              ? "class-6-10"
              : "class-11-12");

        setClassBand(bandId);
        setSelectedClass(targetClass);
        if (bandId === "class-11-12") {
          setSelectedStream(
            parsed.stream ??
              (parsed.subject
                ? inferStreamFromSubject(parsed.subject)
                : "science")
          );
        }
        if (parsed.subject) {
          setSelectedSubject(parsed.subject);
        } else if (!selectedSubject) {
          setSelectedSubject("General");
        }

        if (typeof window !== "undefined") {
          window.sessionStorage.setItem(
            "crackly:pending_scan_topic",
            parsed.topicPrompt
          );
        }

        const sessionId = `s_${Date.now().toString(36)}`;
        router.push(`/classroom/${sessionId}`);
        return;
      }

      if (parsed.classBand || parsed.subject || parsed.stream) {
        const bandId: ClassBandId =
          parsed.classBand ??
          (parsed.stream ? "class-11-12" : classBand ?? "class-6-10");

        setClassBand(bandId);
        if (parsed.classLevel) {
          setSelectedClass(parsed.classLevel);
        }
        if (bandId === "class-11-12") {
          const nextStream =
            parsed.stream ??
            (parsed.subject ? inferStreamFromSubject(parsed.subject) : null);
          if (nextStream) setSelectedStream(nextStream);
        }
        if (parsed.subject) {
          setSelectedSubject(parsed.subject);
        }
        setShowDetails(true);
        return;
      }

      setInfoToast(copy.voiceNoMatch);
    },
    [
      classBand,
      copy.voiceNoMatch,
      ensureGuestId,
      router,
      selectedClass,
      selectedSubject,
      setClassBand,
      setSelectedClass,
      setSelectedStream,
      setSelectedSubject,
      stopGreetingSpeech,
    ]
  );

  const voice = useVoiceInput({
    language,
    onInterim: (text) => setLiveVoiceText(text),
    onFinal: handleVoiceCommandFinal,
    onError: (msg) => {
      setLiveVoiceText("");
      setInfoToast(msg);
    },
  });

  useEffect(() => {
    const timer = window.setTimeout(() => setShowSplash(false), 1200);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!infoToast) return;
    const timer = window.setTimeout(() => setInfoToast(null), 3000);
    return () => window.clearTimeout(timer);
  }, [infoToast]);

  useEffect(() => {
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const handleToggleGreetingSpeech = () => {
    voice.stop();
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
    voice.stop();
    setLanguage(lang);
  };

  const handlePickBand = (bandId: ClassBandId) => {
    stopGreetingSpeech();
    voice.stop();
    setClassBand(bandId);
    setShowDetails(true);
  };

  const handleBackToHome = () => {
    stopGreetingSpeech();
    voice.stop();
    setShowDetails(false);
    resetSelection();
  };

  const handleStartClassroom = () => {
    stopGreetingSpeech();
    voice.stop();
    ensureGuestId();
    const sessionId = `s_${Date.now().toString(36)}`;
    router.push(`/classroom/${sessionId}`);
  };

  const handleScannedQuestion = (payload: ScanConfirmPayload) => {
    stopGreetingSpeech();
    voice.stop();
    ensureGuestId();

    const targetClass = payload.detectedClass ?? selectedClass ?? 10;
    const bandId: ClassBandId =
      targetClass <= 5
        ? "class-1-5"
        : targetClass <= 10
          ? "class-6-10"
          : "class-11-12";

    setClassBand(bandId);
    setSelectedClass(targetClass);
    if (bandId === "class-11-12") {
      setSelectedStream(inferStreamFromSubject(payload.detectedSubject));
    }
    if (payload.detectedSubject && payload.detectedSubject !== "General") {
      setSelectedSubject(payload.detectedSubject);
    } else if (!selectedSubject) {
      setSelectedSubject("General");
    }

    if (typeof window !== "undefined") {
      window.sessionStorage.setItem("crackly:pending_scan_topic", payload.text);
    }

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

  return (
    <div className="bg-paper-grid flex min-h-dvh w-full flex-col">
      <AnimatePresence mode="wait">
        {showSplash ? (
          <motion.main
            key="splash"
            className="relative flex min-h-dvh w-full flex-col items-center justify-center px-6"
            initial={{ opacity: 1 }}
            exit={{ opacity: 0, scale: 0.98 }}
            transition={{ duration: 0.25 }}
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
            transition={{ duration: 0.25 }}
          >
            {/* Top Navigation Bar */}
            <header className="sticky top-0 z-30 w-full border-b border-paper-line bg-paper/92 backdrop-blur-md">
              <div className="flex h-16 w-full items-center justify-between gap-4 px-4 sm:px-8 lg:px-12 xl:px-16 2xl:px-20">
                <div className="flex items-center gap-3.5">
                  <button
                    type="button"
                    onClick={handleBackToHome}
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

            {/* Main Canvas */}
            <main className="flex w-full flex-1 flex-col justify-center px-4 py-6 sm:px-8 sm:py-8 lg:px-12 lg:py-8 xl:px-16 2xl:px-20">
              <AnimatePresence mode="wait">
                {!showDetails || !activeBand ? (
                  <motion.div
                    key="step-band"
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.25 }}
                    className="grid w-full items-center gap-8 lg:grid-cols-[1fr_1.15fr] lg:gap-12 xl:gap-16"
                  >
                    {/* LEFT COLUMN: Clean Headline + Teacher Card */}
                    <section className="flex flex-col justify-center space-y-6">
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

                      {/* Teacher Card */}
                      <div className="rounded-3xl border-2 border-ink/80 bg-paper-surface p-5 shadow-[5px_5px_0px_#E5E2D9] sm:p-6">
                        <div className="flex items-start gap-4">
                          <TeacherAvatar
                            teacherId={teacher.id}
                            size="lg"
                            isSpeaking={isSpeaking}
                          />

                          <div className="min-w-0 flex-1 space-y-1.5">
                            <span className="block whitespace-nowrap text-base font-extrabold text-ink">
                              {getTeacherLabel(teacher.id, language)}
                            </span>
                            <p className="text-sm leading-relaxed text-ink sm:text-[15px]">
                              {greetingText}
                            </p>
                          </div>
                        </div>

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
                    </section>

                    {/* RIGHT COLUMN: Class Grid + Demo + Scan + Live Voice Mic */}
                    <section className="flex flex-col justify-center space-y-5">
                      <div className="flex items-center justify-between gap-4">
                        <h2 className="text-xl font-black tracking-tight text-ink sm:text-2xl">
                          {copy.pickTitle}
                        </h2>
                        <button
                          type="button"
                          onClick={() => {
                            stopGreetingSpeech();
                            voice.toggle();
                          }}
                          className={cn(
                            "inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full border-2 border-ink shadow-[2px_2px_0px_#1A1A1A] transition",
                            voice.listening
                              ? "animate-pulse bg-rose-500 px-4 text-xs font-extrabold text-white"
                              : "w-11 bg-paper-surface text-ink hover:-translate-y-0.5 hover:bg-highlight"
                          )}
                          aria-label={copy.micLabel}
                          title={copy.micLabel}
                        >
                          {voice.listening ? (
                            <>
                              <Square className="h-3.5 w-3.5 fill-current" />
                              <span>{copy.listeningLabel}</span>
                            </>
                          ) : (
                            <Mic className="h-5 w-5" />
                          )}
                        </button>
                      </div>

                      {/* Live Spoken Transcript Pill (only while mic is active) */}
                      <AnimatePresence>
                        {voice.listening && (
                          <motion.div
                            initial={{ opacity: 0, y: -4 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -4 }}
                            className="flex items-center gap-2.5 rounded-2xl border border-rose-300 bg-rose-50/90 px-4 py-2.5 text-xs font-bold text-rose-950"
                          >
                            <span className="h-2 w-2 shrink-0 animate-ping rounded-full bg-rose-500" />
                            <span className="truncate">
                              {liveVoiceText || copy.listeningLabel}
                            </span>
                          </motion.div>
                        )}
                      </AnimatePresence>

                      <div className="grid gap-4 sm:grid-cols-2">
                        {CLASS_BANDS.map((band) => {
                          const meta = copy.bandMeta[band.id];
                          return (
                            <button
                              key={band.id}
                              type="button"
                              onClick={() => handlePickBand(band.id)}
                              className="group flex min-h-40 flex-col justify-between rounded-3xl border-2 border-ink/20 bg-paper-surface p-5 text-left shadow-[3px_3px_0px_#E5E2D9] transition hover:-translate-y-0.5 hover:border-ink hover:shadow-[5px_5px_0px_#1A1A1A] active:translate-y-0 sm:p-6"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-2">
                                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-paper-line bg-paper text-ink transition group-hover:border-ink group-hover:bg-highlight">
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
                                <div className="mt-2.5 flex flex-wrap gap-1.5">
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

                        {/* 30-Sec Live Demo Card */}
                        <button
                          type="button"
                          onClick={() => {
                            stopGreetingSpeech();
                            voice.stop();
                            setDemoOpen(true);
                          }}
                          className="group relative flex min-h-40 flex-col justify-between overflow-hidden rounded-3xl border-2 border-ink bg-highlight p-5 text-left shadow-[4px_4px_0px_#1A1A1A] transition hover:-translate-y-0.5 hover:shadow-[6px_6px_0px_#1A1A1A] active:translate-y-0 sm:p-6"
                        >
                          <div className="relative z-10 flex items-center justify-end">
                            <span className="inline-flex h-10 w-10 items-center justify-center rounded-full border-2 border-ink bg-paper-surface text-ink transition group-hover:translate-x-0.5">
                              <ArrowRight className="h-5 w-5" />
                            </span>
                          </div>

                          <div className="relative z-10 mt-3 flex items-end justify-between gap-3">
                            <div>
                              <h3 className="text-xl font-black tracking-tight text-ink sm:text-2xl">
                                {copy.demoTitle}
                              </h3>
                              <p className="mt-2 inline-flex items-center gap-1 rounded-md border border-ink/20 bg-paper-surface/75 px-2 py-0.5 text-[10px] font-bold text-ink">
                                {copy.demoTopicsLabel}
                              </p>
                            </div>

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

                      {/* Clean Photo Scan Bar */}
                      <button
                        type="button"
                        onClick={() => {
                          stopGreetingSpeech();
                          voice.stop();
                          setScanOpen(true);
                        }}
                        className="group flex w-full items-center justify-between gap-3 rounded-3xl border-2 border-dashed border-ink/35 bg-paper-surface/95 px-5 py-3.5 text-left transition hover:border-ink hover:bg-paper-surface hover:shadow-[3px_3px_0px_#E5E2D9] sm:px-6"
                      >
                        <div className="flex items-center gap-3">
                          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-accent/20 bg-accent/10 text-accent transition group-hover:border-ink group-hover:bg-accent group-hover:text-white">
                            <Camera className="h-5 w-5" />
                          </span>
                          <p className="text-sm font-extrabold text-ink sm:text-base">
                            {copy.scanTitle}
                          </p>
                        </div>
                        <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-ink/20 bg-paper px-4 py-2 text-xs font-bold text-ink transition group-hover:border-ink group-hover:bg-highlight">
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
                          onClick={handleBackToHome}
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

                      {/* 2. Stream Selector */}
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

                      {/* Exam Focus for Class 11–12 */}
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

                    {/* Sticky Summary Card */}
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

      <MagicDemoModal
        open={demoOpen}
        teacher={teacher}
        onClose={() => setDemoOpen(false)}
        onPickClass={handleBackToHome}
      />

      <PhotoScanModal
        open={scanOpen}
        onClose={() => setScanOpen(false)}
        language={language}
        onConfirmQuestion={handleScannedQuestion}
      />
    </div>
  );
}