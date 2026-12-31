"use client";

import { type FormEvent, useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import InstallAppButton from "../InstallAppButton";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  Camera,
  Check,
  Menu,
  Mic,
  Sparkles,
  Square,
  X,
} from "lucide-react";
import { AuthButton } from "@/components/auth/AuthButton";
import { TeacherAvatar } from "@/components/avatar/TeacherAvatar";
import { CracklyLogo } from "@/components/branding/CracklyLogo";
import { TimetableModal } from "@/components/classroom/TimetableModal";
import { AmbientTopicPopups } from "@/components/landing/AmbientTopicPopups";
import { LandingSections } from "@/components/landing/LandingSections";
import { LiveBoardPreview } from "@/components/landing/LiveBoardPreview";
import {
  PhotoScanModal,
  type ScanConfirmPayload,
} from "@/components/scanner/PhotoScanModal";
import { CLASS_BANDS } from "@/data/curriculum";
import { TEACHERS } from "@/data/teachers";
import { parseVoiceStartCommand, useVoiceInput } from "@/hooks/useVoiceInput";
import {
  QUOTA_UPDATED_EVENT,
  getDailyQuotaState,
  type DailyQuotaState,
} from "@/lib/plans";
import { getTodayTimetableProgress } from "@/lib/timetableDb";
import { cn } from "@/lib/utils";
import { useAppStore } from "@/store/useAppStore";
import type {
  ClassBandId,
  LanguageMode,
  StreamOption,
  TeacherId,
} from "@/types/curriculum";

interface LocalizedCopy {
  navFeatures: string;
  navSubjects: string;
  navFaq: string;
  timetableBtn: string;
  heroBadge: string;
  heroLine1: string;
  heroHighlight: string;
  heroSub: string;
  heroInputPlaceholder: string;
  heroAskBtn: string;
  ctaStart: string;
  ctaScan: string;
  micLabel: string;
  listeningLabel: string;
  voiceNoMatch: string;
  trustLine: string;
  quotaLeft: (n: number) => string;
  quotaExhausted: string;
  scrollDemoLabel: string;
  demoEyebrow: string;
  demoHeadingPre: string;
  demoHeadingEm: string;
  bandChip: Record<ClassBandId, string>;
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
  scanShort: string;
}

const COPY_BY_LANG: Record<LanguageMode, LocalizedCopy> = {
  hinglish: {
    navFeatures: "Features",
    navSubjects: "Subjects",
    navFaq: "FAQ",
    timetableBtn: "Timetable",
    heroBadge: "Class 1–12 • CBSE, ICSE & State Boards",
    heroLine1: "Har concept crack karo,",
    heroHighlight: "seedha textbook style me.",
    heroSub:
      "Aarav Sir aur Ananya Ma'am har topic ko live diagram, clear voice aur topper-style notes ke saath step-by-step samjhate hain.",
    heroInputPlaceholder:
      "Koi bhi chapter ya sawal likho (e.g. Convex lens ray diagram)...",
    heroAskBtn: "Start Lesson",
    ctaStart: "Browse Subjects",
    ctaScan: "Scan Photo",
    micLabel: "Bolkar topic batao",
    listeningLabel: "Sun raha hoon...",
    voiceNoMatch: "Class ya topic clear nahi mila — dobara bolo.",
    trustLine:
      "3 Free lessons/day + bonus unlocks • Live voice & diagrams • Hinglish, English & हिंदी",
    quotaLeft: (n) =>
      `Aaj ke ${n} free ${n === 1 ? "lesson" : "lessons"} baaki hain (plus bonus unlocks)`,
    quotaExhausted:
      "Aaj ki free limit poori ho gayi — bonus unlock ya kal dobara try karo",
    scrollDemoLabel: "Live interactive classroom dekho",
    demoEyebrow: "Live Classroom Preview",
    demoHeadingPre: "Dekho kaise",
    demoHeadingEm: "step-by-step draw hota hai.",
    bandChip: {
      "class-1-5": "Primary",
      "class-6-10": "Middle & High",
      "class-11-12": "Senior Secondary",
    },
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
    scanShort: "Scan",
  },
  english: {
    navFeatures: "Features",
    navSubjects: "Subjects",
    navFaq: "FAQ",
    timetableBtn: "Timetable",
    heroBadge: "Class 1–12 • CBSE, ICSE & State Boards",
    heroLine1: "Every concept explained,",
    heroHighlight: "like a teacher beside you.",
    heroSub:
      "Aarav Sir and Ananya Ma'am draw live textbook diagrams, explain step-by-step in clear voice, and turn every chapter into crisp revision notes.",
    heroInputPlaceholder:
      "Ask any chapter or question (e.g. Convex lens beyond 2F₁)...",
    heroAskBtn: "Start Lesson",
    ctaStart: "Browse Subjects",
    ctaScan: "Scan Photo",
    micLabel: "Speak a topic or question",
    listeningLabel: "Listening...",
    voiceNoMatch: "Didn't catch a class or topic — try again.",
    trustLine:
      "3 Free lessons/day + bonus unlocks • Live voice & diagrams • Hinglish, English & Hindi",
    quotaLeft: (n) =>
      `${n} free ${n === 1 ? "lesson" : "lessons"} left today (plus bonus unlocks)`,
    quotaExhausted:
      "Daily free limit reached — bonus unlocks or Pro plans available in classroom",
    scrollDemoLabel: "Scroll to watch the live classroom",
    demoEyebrow: "Live Classroom Preview",
    demoHeadingPre: "See a lesson",
    demoHeadingEm: "come alive step by step.",
    bandChip: {
      "class-1-5": "Primary",
      "class-6-10": "Middle & High",
      "class-11-12": "Senior Secondary",
    },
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
    scanShort: "Scan",
  },
  hindi: {
    navFeatures: "फीचर्स",
    navSubjects: "विषय",
    navFaq: "सवाल-जवाब",
    timetableBtn: "टाइमटेबल",
    heroBadge: "कक्षा 1–12 • CBSE, ICSE और राज्य बोर्ड",
    heroLine1: "हर कॉन्सेप्ट समझें,",
    heroHighlight: "बिल्कुल असली टीचर की तरह।",
    heroSub:
      "आरव सर और अनन्या मैम लाइव डायग्राम, साफ आवाज़ और टॉपर-स्टाइल नोट्स के साथ हर अध्याय को आसान बनाते हैं।",
    heroInputPlaceholder:
      "कोई भी अध्याय या सवाल लिखें (जैसे उत्तल लेंस किरण आरेख)...",
    heroAskBtn: "लेसन शुरू करें",
    ctaStart: "विषय चुनें",
    ctaScan: "फोटो स्कैन",
    micLabel: "बोलकर सवाल पूछें",
    listeningLabel: "सुन रहा हूँ...",
    voiceNoMatch: "कक्षा या टॉपिक समझ नहीं आया — फिर बोलें।",
    trustLine:
      "रोज़ाना 3 फ्री लेसन + बोनस अनलॉक • लाइव आवाज़ व डायग्राम • हिंदी, Hinglish और English",
    quotaLeft: (n) => `आज के ${n} फ्री लेसन शेष हैं (बोनस अनलॉक के साथ)`,
    quotaExhausted:
      "आज की फ्री सीमा पूरी हो गई — क्लासरूम में बोनस अनलॉक या कल फिर प्रयास करें",
    scrollDemoLabel: "लाइव क्लासरूम देखने के लिए स्क्रॉल करें",
    demoEyebrow: "लाइव क्लासरूम झलक",
    demoHeadingPre: "देखें हर कॉन्सेप्ट",
    demoHeadingEm: "स्टेप-बाय-स्टेप कैसे बनता है।",
    bandChip: {
      "class-1-5": "प्राइमरी",
      "class-6-10": "मिडिल व हाई स्कूल",
      "class-11-12": "सीनियर सेकेंडरी",
    },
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
    scanShort: "स्कैन",
  },
};

const HERO_QUICK_PROMPTS = [
  {
    label: "Convex Lens Ray Diagram",
    cls: 10,
    subject: "Physics",
    prompt:
      "Draw an accurate ray diagram for a convex lens when the object is placed beyond 2F1, and explain image nature step by step.",
  },
  {
    label: "Parabola y² = 8x Area",
    cls: 12,
    subject: "Mathematics",
    prompt:
      "Tangents PA, PB from P(-2,0) to y² = 8x and normals meeting at Q: prove PAQB is a square and find shaded area inside circumcircle but outside parabola.",
  },
  {
    label: "Loop of Henle (NEET)",
    cls: 11,
    subject: "Biology",
    prompt:
      "Explain the Counter-Current Mechanism in Loop of Henle and Vasa Recta with exact osmolarity gradient (300 to 1200 mOsm/L).",
  },
];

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
  const [mounted, setMounted] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showStickyMobileBar, setShowStickyMobileBar] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);
  const [timetableOpen, setTimetableOpen] = useState(false);
  const [timetableProgress, setTimetableProgress] = useState({
    total: 0,
    done: 0,
  });
  const [quota, setQuota] = useState<DailyQuotaState>(() =>
    getDailyQuotaState()
  );
  const [infoToast, setInfoToast] = useState<string | null>(null);
  const [liveVoiceText, setLiveVoiceText] = useState("");
  const [heroPrompt, setHeroPrompt] = useState("");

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

  const effectiveClass = selectedClass ?? 10;
  const copy = COPY_BY_LANG[language];
  const teacher = TEACHERS.find((t) => t.id === teacherId) ?? TEACHERS[0];
  const activeBand = CLASS_BANDS.find((b) => b.id === classBand) ?? null;
  const activeStream: StreamOption | null =
    activeBand?.streams?.find((s) => s.id === selectedStream) ?? null;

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
    setTimetableProgress(getTodayTimetableProgress(effectiveClass));
  }, [effectiveClass]);

  useEffect(() => {
    const onScroll = () => {
      setShowStickyMobileBar(window.scrollY > 560);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const stopAnySpeech = useCallback(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  const scrollToSection = useCallback((id: string) => {
    setMobileMenuOpen(false);
    setShowDetails(false);
    window.requestAnimationFrame(() => {
      const el = document.getElementById(id);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    });
  }, []);

  const scrollToSubjects = useCallback(() => {
    scrollToSection("subjects");
  }, [scrollToSection]);

  const launchTopicInClassroom = useCallback(
    (topic: string, overrideClass?: number, overrideSubject?: string) => {
      const clean = topic.trim();
      if (!clean) return;
      stopAnySpeech();
      ensureGuestId();

      const targetClass = overrideClass ?? selectedClass ?? 10;
      const bandId: ClassBandId =
        targetClass <= 5
          ? "class-1-5"
          : targetClass <= 10
            ? "class-6-10"
            : "class-11-12";

      setClassBand(bandId);
      setSelectedClass(targetClass);
      if (bandId === "class-11-12") {
        setSelectedStream(
          overrideSubject
            ? inferStreamFromSubject(overrideSubject)
            : selectedStream ?? "science"
        );
      }
      if (overrideSubject) {
        setSelectedSubject(overrideSubject);
      } else if (!selectedSubject) {
        setSelectedSubject("General");
      }

      if (typeof window !== "undefined") {
        window.sessionStorage.setItem("crackly:pending_scan_topic", clean);
      }

      const sessionId = `s_${Date.now().toString(36)}`;
      router.push(`/classroom/${sessionId}`);
    },
    [
      ensureGuestId,
      router,
      selectedClass,
      selectedStream,
      selectedSubject,
      setClassBand,
      setSelectedClass,
      setSelectedStream,
      setSelectedSubject,
      stopAnySpeech,
    ]
  );

  const handleHeroSubmit = (e: FormEvent) => {
    e.preventDefault();
    const clean = heroPrompt.trim();
    if (!clean) {
      scrollToSubjects();
      return;
    }
    launchTopicInClassroom(clean);
  };

  const handleVoiceCommandFinal = useCallback(
    (transcript: string) => {
      setLiveVoiceText("");
      const parsed = parseVoiceStartCommand(transcript);

      if (parsed.topicPrompt) {
        launchTopicInClassroom(
          parsed.topicPrompt,
          parsed.classLevel ?? undefined,
          parsed.subject ?? undefined
        );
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
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }

      if (transcript.trim().length > 3) {
        launchTopicInClassroom(transcript.trim());
        return;
      }

      setInfoToast(copy.voiceNoMatch);
    },
    [
      classBand,
      copy.voiceNoMatch,
      launchTopicInClassroom,
      setClassBand,
      setSelectedClass,
      setSelectedStream,
      setSelectedSubject,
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
    if (!infoToast) return;
    const timer = window.setTimeout(() => setInfoToast(null), 3500);
    return () => window.clearTimeout(timer);
  }, [infoToast]);

  const handleSwitchLanguage = (lang: LanguageMode) => {
    stopAnySpeech();
    voice.stop();
    setLanguage(lang);
  };

  const handlePickBand = (bandId: ClassBandId) => {
    stopAnySpeech();
    voice.stop();
    setMobileMenuOpen(false);
    setClassBand(bandId);
    setShowDetails(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleBackToHome = () => {
    stopAnySpeech();
    voice.stop();
    setMobileMenuOpen(false);
    setShowDetails(false);
    resetSelection();
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleStartClassroom = () => {
    stopAnySpeech();
    voice.stop();
    ensureGuestId();
    const sessionId = `s_${Date.now().toString(36)}`;
    router.push(`/classroom/${sessionId}`);
  };

  const handleScannedQuestion = (payload: ScanConfirmPayload) => {
    voice.stop();
    launchTopicInClassroom(
      payload.text,
      payload.detectedClass ?? undefined,
      payload.detectedSubject && payload.detectedSubject !== "General"
        ? payload.detectedSubject
        : undefined
    );
  };

  const canStart =
    Boolean(selectedClass) &&
    Boolean(selectedSubject) &&
    (classBand !== "class-11-12" || Boolean(selectedStream));

  const subjectList =
    classBand === "class-11-12"
      ? activeStream?.subjects ?? []
      : activeBand?.defaultSubjects ?? [];

  const navLinks = [
    { href: "#live-demo", label: "Live Board" },
    { href: "#features", label: copy.navFeatures },
    { href: "#subjects", label: copy.navSubjects },
    { href: "#faq", label: copy.navFaq },
  ];

  return (
    <div className="relative flex min-h-dvh w-full flex-col text-ink">
      {/* ================================================================
          FLOATING CRISP GLASS NAVBAR
      ================================================================ */}
      <header className="sticky top-3 z-40 mx-auto w-full max-w-[1080px] px-3 sm:top-4 sm:px-6">
        <div className="shadow-soft flex h-13 items-center justify-between gap-2 rounded-full border border-zinc-200/90 bg-white/92 px-3.5 backdrop-blur-md sm:h-14 sm:px-5">
          <button
            type="button"
            onClick={handleBackToHome}
            className="shrink-0 whitespace-nowrap text-left focus:outline-none"
            aria-label="Crackly home"
          >
            <CracklyLogo size="sm" animate={false} />
          </button>

          {!showDetails && (
            <nav
              aria-label="Primary navigation"
              className="hidden items-center gap-6 lg:flex"
            >
              {navLinks.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  className="text-xs font-medium text-zinc-600 transition hover:text-ink"
                >
                  {item.label}
                </a>
              ))}
            </nav>
          )}

          <div className="hidden items-center gap-2 md:flex">
            <button
              type="button"
              onClick={() => {
                stopAnySpeech();
                voice.stop();
                setTimetableOpen(true);
              }}
              className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-zinc-200 bg-white px-3 text-xs font-medium text-ink transition hover:border-zinc-400"
            >
              <CalendarClock className="h-3.5 w-3.5 text-amber-500" />
              <span>{copy.timetableBtn}</span>
              {timetableProgress.total > 0 && (
                <span className="rounded-full bg-[#FACC15] px-1.5 py-0.5 text-[10px] font-bold text-ink">
                  {timetableProgress.done}/{timetableProgress.total}
                </span>
              )}
            </button>

            <InstallAppButton />

            <div className="flex shrink-0 items-center rounded-full bg-zinc-100 p-0.5">
              {LANGUAGE_OPTIONS.map((lang) => {
                const active = language === lang.id;
                return (
                  <button
                    key={lang.id}
                    type="button"
                    onClick={() => handleSwitchLanguage(lang.id)}
                    className={cn(
                      "shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-medium transition",
                      active
                        ? "bg-white text-ink shadow-2xs"
                        : "text-zinc-500 hover:text-ink"
                    )}
                  >
                    {lang.label}
                  </button>
                );
              })}
            </div>

            <AuthButton redirectTo="/" onAuthChange={() => undefined} />
          </div>

          <div className="flex items-center gap-2 md:hidden">
            <AuthButton redirectTo="/" onAuthChange={() => undefined} />
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
              aria-expanded={mobileMenuOpen}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-zinc-200 bg-white text-ink transition hover:border-zinc-400"
            >
              {mobileMenuOpen ? (
                <X className="h-4 w-4" />
              ) : (
                <Menu className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.18 }}
              className="shadow-notebook mt-2 overflow-hidden rounded-3xl border border-zinc-200 bg-white p-4 md:hidden"
            >
              <div className="space-y-3.5">
                {!showDetails && (
                  <nav className="grid grid-cols-2 gap-2">
                    {navLinks.map((item) => (
                      <a
                        key={item.href}
                        href={item.href}
                        onClick={() => setMobileMenuOpen(false)}
                        className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2.5 text-center text-xs font-semibold text-ink"
                      >
                        {item.label}
                      </a>
                    ))}
                  </nav>
                )}

                <div className="flex items-center justify-between gap-1 rounded-full bg-zinc-100 p-1">
                  {LANGUAGE_OPTIONS.map((lang) => {
                    const active = language === lang.id;
                    return (
                      <button
                        key={lang.id}
                        type="button"
                        onClick={() => handleSwitchLanguage(lang.id)}
                        className={cn(
                          "flex-1 rounded-full py-1.5 text-xs font-semibold transition",
                          active
                            ? "bg-white text-ink shadow-2xs"
                            : "text-zinc-500 hover:text-ink"
                        )}
                      >
                        {lang.label}
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      stopAnySpeech();
                      voice.stop();
                      setTimetableOpen(true);
                    }}
                    className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-full border border-zinc-200 bg-zinc-50 px-4 text-xs font-semibold text-ink"
                  >
                    <CalendarClock className="h-4 w-4 text-amber-500" />
                    <span>{copy.timetableBtn}</span>
                    {timetableProgress.total > 0 && (
                      <span className="rounded-full bg-[#FACC15] px-1.5 py-0.5 text-[10px] font-bold text-ink">
                        {timetableProgress.done}/{timetableProgress.total}
                      </span>
                    )}
                  </button>
                  <InstallAppButton />
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      {/* ================================================================
          MAIN BODY
      ================================================================ */}
      <main className="relative z-10 flex w-full flex-1 flex-col">
        <AnimatePresence mode="wait">
          {!showDetails || !activeBand ? (
            <motion.div
              key="landing-home"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.22 }}
              className="flex w-full flex-col"
            >
              {/* ------------------------------------------------------
                  SECTION 0: FULL-VIEWPORT STUDIO HERO (100% FIRST SCREEN)
              ------------------------------------------------------ */}
              <section className="relative flex min-h-[calc(100dvh-76px)] w-full flex-col items-center justify-between overflow-hidden px-4 pb-8 pt-10 sm:px-8 sm:pb-10 sm:pt-12">
                {/* Clean outer-edge slow vertical pop-ups framed on the hero */}
                <AmbientTopicPopups />

                {/* Top spacer to keep visual center balanced */}
                <div className="hidden h-2 sm:block" />

                {/* Centerpiece Hero Content */}
                <div className="relative z-10 mx-auto flex w-full max-w-[780px] flex-col items-center text-center">
                  <span className="inline-flex items-center gap-2 rounded-full border border-zinc-200 bg-white/95 px-3.5 py-1.5 text-xs font-semibold text-zinc-700 shadow-2xs">
                    <span className="h-2 w-2 rounded-full bg-[#FACC15] ring-2 ring-[#FEF08A]" />
                    {copy.heroBadge}
                  </span>

                  <h1 className="mt-6 font-serif text-[44px] leading-[1.03] tracking-[-0.025em] text-ink sm:text-[66px] lg:text-[78px]">
                    {copy.heroLine1}
                    <br />
                    <span className="highlighter-mark italic">
                      {copy.heroHighlight}
                    </span>
                  </h1>

                  <p className="mx-auto mt-5 max-w-xl text-sm leading-relaxed text-zinc-600 sm:text-base lg:text-[18px]">
                    {copy.heroSub}
                  </p>

                  {/* Signature Interactive AI Command Bar */}
                  <form
                    onSubmit={handleHeroSubmit}
                    className="shadow-notebook mt-8 flex w-full max-w-[660px] flex-col gap-2 rounded-[26px] border border-zinc-200/90 bg-white p-2 transition focus-within:border-[#111113] focus-within:ring-4 focus-within:ring-[#FEF08A]/70 sm:flex-row sm:items-center sm:rounded-full sm:p-2 sm:pl-5"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2.5 px-2 sm:px-0">
                      <Sparkles className="h-4 w-4 shrink-0 text-amber-500" />
                      <input
                        type="text"
                        value={heroPrompt}
                        onChange={(e) => setHeroPrompt(e.target.value)}
                        placeholder={copy.heroInputPlaceholder}
                        className="h-11 min-w-0 flex-1 bg-transparent text-sm text-ink placeholder:text-zinc-400 focus:outline-none"
                      />
                    </div>

                    <div className="flex items-center justify-end gap-1.5 px-1 pb-1 sm:p-0">
                      <button
                        type="button"
                        onClick={() => {
                          stopAnySpeech();
                          voice.stop();
                          setScanOpen(true);
                        }}
                        title={copy.ctaScan}
                        aria-label={copy.ctaScan}
                        className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full border border-zinc-200 bg-zinc-50 px-3.5 text-xs font-semibold text-zinc-700 transition hover:border-zinc-400 hover:bg-white hover:text-ink"
                      >
                        <Camera className="h-4 w-4" />
                        <span className="hidden sm:inline">{copy.scanShort}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          stopAnySpeech();
                          voice.toggle();
                        }}
                        aria-label={copy.micLabel}
                        title={copy.micLabel}
                        className={cn(
                          "inline-flex h-10 items-center justify-center gap-1.5 rounded-full border transition",
                          voice.listening
                            ? "animate-pulse border-rose-500 bg-rose-500 px-3.5 text-xs font-semibold text-white"
                            : "w-10 border-zinc-200 bg-zinc-50 text-zinc-700 hover:border-zinc-400 hover:bg-white hover:text-ink"
                        )}
                      >
                        {voice.listening ? (
                          <>
                            <Square className="h-3.5 w-3.5 fill-current" />
                            <span>{copy.listeningLabel}</span>
                          </>
                        ) : (
                          <Mic className="h-4 w-4" />
                        )}
                      </button>

                      <button
                        type="submit"
                        className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-[#FACC15] px-5 text-xs font-bold text-[#111113] shadow-2xs ring-1 ring-amber-400/60 transition hover:bg-[#EAB308] sm:h-11 sm:px-6 sm:text-sm"
                      >
                        <span>{copy.heroAskBtn}</span>
                        <ArrowRight className="h-4 w-4" />
                      </button>
                    </div>
                  </form>

                  {/* Live Spoken Transcript Pill */}
                  <AnimatePresence>
                    {voice.listening && (
                      <motion.div
                        initial={{ opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        className="mx-auto mt-3 inline-flex max-w-md items-center gap-2 rounded-full border border-rose-200 bg-rose-50 px-4 py-1.5 text-xs font-medium text-rose-900"
                      >
                        <span className="h-2 w-2 shrink-0 animate-ping rounded-full bg-rose-500" />
                        <span className="truncate">
                          {liveVoiceText || copy.listeningLabel}
                        </span>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* Instant Try Chips */}
                  <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                    {HERO_QUICK_PROMPTS.map((item) => (
                      <button
                        key={item.label}
                        type="button"
                        onClick={() =>
                          launchTopicInClassroom(
                            item.prompt,
                            item.cls,
                            item.subject
                          )
                        }
                        className="rounded-full border border-zinc-200/90 bg-white/90 px-3.5 py-1.5 text-xs font-medium text-zinc-600 transition hover:border-[#111113] hover:bg-[#FEF9C3] hover:text-ink"
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>

                  {/* R09: Transparent daily allowance readout before submission */}
                  <p className="mt-4 text-xs text-zinc-600">{copy.trustLine}</p>
                  {mounted && typeof quota.remaining === "number" && (
                    <p
                      className={cn(
                        "mt-1.5 inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 text-[11px] font-semibold",
                        quota.remaining > 0
                          ? "border-emerald-200 bg-emerald-50/90 text-emerald-800"
                          : "border-amber-200 bg-amber-50/90 text-amber-900"
                      )}
                    >
                      <span
                        className={cn(
                          "h-1.5 w-1.5 rounded-full",
                          quota.remaining > 0 ? "bg-emerald-500" : "bg-amber-500"
                        )}
                      />
                      <span>
                        {quota.remaining > 0
                          ? copy.quotaLeft(quota.remaining)
                          : copy.quotaExhausted}
                      </span>
                    </p>
                  )}
                </div>

                {/* Bottom Scroll Cue into Live Demo Section */}
                <div className="relative z-10 mt-8 flex flex-col items-center">
                  <button
                    type="button"
                    onClick={() => scrollToSection("live-demo")}
                    className="group inline-flex items-center gap-2 rounded-full border border-zinc-200 bg-white/90 px-4 py-2 text-xs font-semibold text-zinc-600 shadow-2xs transition hover:border-[#111113] hover:text-ink"
                  >
                    <span>{copy.scrollDemoLabel}</span>
                    <ArrowDown className="h-3.5 w-3.5 text-amber-500 transition group-hover:translate-y-0.5" />
                  </button>
                </div>
              </section>

              {/* ------------------------------------------------------
                  SECTION 1: DEDICATED SCROLL-REVEAL LIVE CLASSROOM DEMO
              ------------------------------------------------------ */}
              <section
                id="live-demo"
                className="w-full scroll-mt-20 border-t border-zinc-200/70 bg-zinc-50/50 px-4 py-16 sm:px-8 sm:py-24"
              >
                <div className="mx-auto max-w-xl text-center">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-zinc-500">
                    {copy.demoEyebrow}
                  </p>
                  <h2 className="mt-2.5 font-serif text-3xl leading-[1.12] tracking-tight text-ink sm:text-5xl">
                    {copy.demoHeadingPre}{" "}
                    <span className="highlighter-mark italic">
                      {copy.demoHeadingEm}
                    </span>
                  </h2>
                </div>

                <motion.div
                  initial={{ opacity: 0, y: 36, scale: 0.985 }}
                  whileInView={{ opacity: 1, y: 0, scale: 1 }}
                  viewport={{ once: true, amount: 0.18 }}
                  transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                  className="mt-10 sm:mt-12"
                >
                  <LiveBoardPreview
                    language={language}
                    teacherId={teacherId}
                    onSwitchTeacher={(id) => setTeacherId(id)}
                    onTryTopic={(topic, cls, subj) =>
                      launchTopicInClassroom(topic, cls, subj)
                    }
                  />
                </motion.div>
              </section>

              {/* ------------------------------------------------------
                  ALL LANDING SECTIONS (NO PRICING)
              ------------------------------------------------------ */}
              <LandingSections
                language={language}
                onStartFree={scrollToSubjects}
                onOpenScan={() => {
                  stopAnySpeech();
                  voice.stop();
                  setScanOpen(true);
                }}
                onPickBand={handlePickBand}
                onQuickTopic={(topic, cls, subj) =>
                  launchTopicInClassroom(topic, cls, subj)
                }
              />

              <div className="h-16 md:hidden" />
            </motion.div>
          ) : (
            /* ==========================================================
               FOCUSED CLASS / STREAM / SUBJECT PICKER VIEW
            ========================================================== */
            <motion.div
              key="step-details"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.22 }}
              className="mx-auto grid w-full max-w-[1080px] items-start gap-6 px-4 py-10 sm:px-8 sm:py-14 lg:grid-cols-[1fr_340px] xl:gap-8"
            >
              <section className="shadow-notebook rounded-[26px] border border-zinc-200 bg-white p-5 sm:p-8">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 pb-4">
                  <button
                    type="button"
                    onClick={handleBackToHome}
                    className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-zinc-50 px-4 py-2 text-xs font-semibold text-ink transition hover:border-zinc-400"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    {copy.back}
                  </button>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-zinc-100 px-3 py-1 text-xs font-medium text-zinc-600">
                      {copy.bandChip[activeBand.id]}
                    </span>
                    <span className="rounded-full bg-[#FACC15] px-3.5 py-1 text-xs font-bold text-[#111113]">
                      {activeBand.label}
                    </span>
                  </div>
                </div>

                {/* 1. Exact Class */}
                <div className="mt-6">
                  <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-zinc-500">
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
                            "min-w-24 rounded-2xl border px-5 py-3 text-sm font-semibold transition",
                            active
                              ? "border-[#111113] bg-[#111113] text-white shadow-xs"
                              : "border-zinc-200 bg-zinc-50 text-ink hover:border-zinc-400"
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
                    <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-zinc-500">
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
                              "rounded-2xl border p-4 text-left transition",
                              active
                                ? "border-[#111113] bg-[#FEF9C3] shadow-xs"
                                : "border-zinc-200 bg-zinc-50 hover:border-zinc-400"
                            )}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-sm font-semibold text-ink">
                                {stream.label}
                              </span>
                              {active && (
                                <Check className="h-4 w-4 shrink-0 text-ink" />
                              )}
                            </div>
                            <p className="mt-1 text-xs text-zinc-600">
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
                    <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-zinc-500">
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
                              "rounded-full border px-5 py-2.5 text-sm font-medium transition",
                              active
                                ? "border-[#111113] bg-[#FACC15] font-semibold text-[#111113]"
                                : "border-zinc-200 bg-zinc-50 text-ink hover:border-zinc-400"
                            )}
                          >
                            {subject}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Exam Focus */}
                {activeBand.streams && activeStream && (
                  <div className="mt-7 rounded-2xl border border-zinc-200 bg-zinc-50 p-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <span className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                        {copy.focusLabel}
                      </span>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => setExamMode("board")}
                          className={cn(
                            "whitespace-nowrap rounded-full px-4 py-2 text-xs font-semibold transition",
                            examMode === "board"
                              ? "bg-[#111113] text-white"
                              : "border border-zinc-200 bg-white text-zinc-600 hover:text-ink"
                          )}
                        >
                          {copy.focusBoard}
                        </button>
                        <button
                          type="button"
                          onClick={() => setExamMode("competitive")}
                          className={cn(
                            "whitespace-nowrap rounded-full px-4 py-2 text-xs font-semibold transition",
                            examMode === "competitive"
                              ? "bg-[#FACC15] text-[#111113]"
                              : "border border-zinc-200 bg-white text-zinc-600 hover:text-ink"
                          )}
                        >
                          {copy.focusEntrance} (
                          {activeStream.competitiveTags?.join(" / ") ?? "CUET"})
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </section>

              {/* Sticky Summary Card */}
              <aside className="shadow-notebook rounded-[26px] border border-zinc-200 bg-white p-6 lg:sticky lg:top-24">
                <div className="flex items-center gap-3">
                  <TeacherAvatar
                    teacherId={teacher.id}
                    size="sm"
                    showStatus={false}
                  />
                  <div>
                    <h2 className="font-serif text-2xl text-ink">
                      {copy.summaryTitle}
                    </h2>
                    <p className="text-xs text-zinc-500">
                      {getTeacherLabel(teacher.id, language)}
                    </p>
                  </div>
                </div>

                <dl className="mt-5 space-y-3 border-y border-zinc-200 py-4 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-zinc-500">{copy.summaryTeacher}</dt>
                    <dd className="font-semibold text-ink">
                      {getTeacherLabel(teacher.id, language)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-zinc-500">{copy.summaryClass}</dt>
                    <dd className="font-semibold text-ink">
                      {selectedClass
                        ? `Class ${selectedClass}`
                        : copy.notPicked}
                    </dd>
                  </div>
                  {activeBand.streams && (
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-zinc-500">{copy.summaryStream}</dt>
                      <dd className="font-semibold text-ink">
                        {activeStream?.shortLabel ?? copy.notPicked}
                      </dd>
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-zinc-500">{copy.summarySubject}</dt>
                    <dd className="text-right font-semibold text-ink">
                      {selectedSubject ?? copy.notPicked}
                    </dd>
                  </div>
                </dl>

                <button
                  type="button"
                  disabled={!canStart}
                  onClick={handleStartClassroom}
                  className={cn(
                    "mt-5 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full text-sm font-bold transition",
                    canStart
                      ? "bg-[#FACC15] text-[#111113] shadow-sm hover:bg-[#EAB308]"
                      : "cursor-not-allowed bg-zinc-100 text-zinc-400"
                  )}
                >
                  <span>{copy.startBtn}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </aside>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* ================================================================
          MOBILE STICKY BOTTOM BAR
      ================================================================ */}
      <AnimatePresence>
        {!showDetails && showStickyMobileBar && (
          <motion.div
            initial={{ y: 80, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 80, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-zinc-200 bg-white/95 px-4 pt-2.5 backdrop-blur-md md:hidden"
          >
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={scrollToSubjects}
                className="inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full bg-[#FACC15] px-4 text-xs font-bold text-[#111113]"
              >
                <span>{copy.ctaStart}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  stopAnySpeech();
                  voice.stop();
                  setScanOpen(true);
                }}
                className="inline-flex h-11 items-center justify-center gap-1.5 rounded-full border border-zinc-200 bg-white px-4 text-xs font-semibold text-ink"
              >
                <Camera className="h-4 w-4 text-zinc-700" />
                <span>{copy.scanShort}</span>
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Toast */}
      <AnimatePresence>
        {infoToast && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            className="fixed bottom-20 left-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 rounded-full bg-[#111113] px-5 py-3 text-center text-xs font-medium text-white shadow-lg md:bottom-6"
          >
            {infoToast}
          </motion.div>
        )}
      </AnimatePresence>

      <PhotoScanModal
        open={scanOpen}
        onClose={() => setScanOpen(false)}
        language={language}
        onConfirmQuestion={handleScannedQuestion}
      />

      <TimetableModal
        open={timetableOpen}
        onClose={() => setTimetableOpen(false)}
        classLevel={effectiveClass}
        activeSubject={selectedSubject}
        language={language}
        onStartStudySlot={(topicPrompt, slotSubject) => {
          launchTopicInClassroom(topicPrompt, effectiveClass, slotSubject);
        }}
        onTimetableUpdated={() => {
          setTimetableProgress(getTodayTimetableProgress(effectiveClass));
        }}
      />
    </div>
  );
}