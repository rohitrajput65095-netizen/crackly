"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { AnimatePresence, motion } from "framer-motion";
import InstallAppButton from "../InstallAppButton";
import {
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  Camera,
  Check,
  Menu,
  Mic,
  Square,
  X,
} from "lucide-react";
import { AuthButton } from "@/components/auth/AuthButton";
import { TeacherAvatar } from "@/components/avatar/TeacherAvatar";
import { CracklyLogo } from "@/components/branding/CracklyLogo";
import { TimetableModal } from "@/components/classroom/TimetableModal";
import {
  LandingSections,
  type BillingCycle,
  type PlanId,
} from "@/components/landing/LandingSections";
import { LiveBoardPreview } from "@/components/landing/LiveBoardPreview";
import {
  PhotoScanModal,
  type ScanConfirmPayload,
} from "@/components/scanner/PhotoScanModal";
import { CLASS_BANDS } from "@/data/curriculum";
import { TEACHERS } from "@/data/teachers";
import { parseVoiceStartCommand, useVoiceInput } from "@/hooks/useVoiceInput";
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
  navPricing: string;
  navFaq: string;
  timetableBtn: string;
  heroBadge: string;
  heroLine1: string;
  heroHighlight: string;
  heroSub: string;
  ctaStart: string;
  ctaScan: string;
  micLabel: string;
  listeningLabel: string;
  voiceNoMatch: string;
  trustLine: string;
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
  freeActiveToast: string;
  paidPlanToast: (planName: string, priceLabel: string) => string;
}

const COPY_BY_LANG: Record<LanguageMode, LocalizedCopy> = {
  hinglish: {
    navFeatures: "Features",
    navSubjects: "Subjects",
    navPricing: "Pricing",
    navFaq: "FAQ",
    timetableBtn: "Timetable",
    heroBadge: "Class 1–12 • CBSE, ICSE & State Boards",
    heroLine1: "Har concept crack karo,",
    heroHighlight: "seedha textbook style me.",
    heroSub:
      "Aarav Sir aur Ananya Ma'am har topic ko live diagram, clear voice aur topper-style notes ke saath step-by-step samjhate hain.",
    ctaStart: "Start Free Lesson",
    ctaScan: "Scan Book Photo",
    micLabel: "Bolkar topic batao",
    listeningLabel: "Sun raha hoon...",
    voiceNoMatch: "Class ya topic clear nahi mila — dobara bolo.",
    trustLine: "Free starter • Koi credit card nahi • Hinglish, English & हिंदी",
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
    freeActiveToast:
      "Free plan ready hai! Neeche apni class ya koi bhi doubt chuno.",
    paidPlanToast: (planName, priceLabel) =>
      `${planName} (${priceLabel}) selected — UPI checkout jald live hoga. Abhi beta me free padho!`,
  },
  english: {
    navFeatures: "Features",
    navSubjects: "Subjects",
    navPricing: "Pricing",
    navFaq: "FAQ",
    timetableBtn: "Timetable",
    heroBadge: "Class 1–12 • CBSE, ICSE & State Boards",
    heroLine1: "Every concept explained,",
    heroHighlight: "like a teacher beside you.",
    heroSub:
      "Aarav Sir and Ananya Ma'am draw live textbook diagrams, explain step-by-step in clear voice, and turn every chapter into crisp revision notes.",
    ctaStart: "Start Free Lesson",
    ctaScan: "Scan Book Photo",
    micLabel: "Speak a topic or question",
    listeningLabel: "Listening...",
    voiceNoMatch: "Didn't catch a class or topic — try again.",
    trustLine: "Free starter • No credit card • Hinglish, English & Hindi",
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
    freeActiveToast: "Free plan is ready! Pick a class or question below.",
    paidPlanToast: (planName, priceLabel) =>
      `${planName} (${priceLabel}) selected — UPI checkout launches soon. Enjoy free beta access now!`,
  },
  hindi: {
    navFeatures: "फीचर्स",
    navSubjects: "विषय",
    navPricing: "प्राइसिंग",
    navFaq: "सवाल-जवाब",
    timetableBtn: "टाइमटेबल",
    heroBadge: "कक्षा 1–12 • CBSE, ICSE और राज्य बोर्ड",
    heroLine1: "हर कॉन्सेप्ट समझें,",
    heroHighlight: "बिल्कुल असली टीचर की तरह।",
    heroSub:
      "आरव सर और अनन्या मैम लाइव डायग्राम, साफ आवाज़ और टॉपर-स्टाइल नोट्स के साथ हर अध्याय को आसान बनाते हैं।",
    ctaStart: "फ्री लेसन शुरू करें",
    ctaScan: "फोटो स्कैन करें",
    micLabel: "बोलकर सवाल पूछें",
    listeningLabel: "सुन रहा हूँ...",
    voiceNoMatch: "कक्षा या टॉपिक समझ नहीं आया — फिर बोलें।",
    trustLine: "फ्री शुरुआत • बिना कार्ड के • हिंदी, Hinglish और English",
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
    freeActiveToast: "फ्री प्लान तैयार है! नीचे अपनी कक्षा या सवाल चुनें।",
    paidPlanToast: (planName, priceLabel) =>
      `${planName} (${priceLabel}) चुना गया — UPI भुगतान जल्द शुरू होगा। अभी बीटा में फ्री पढ़ें!`,
  },
};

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
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [showDetails, setShowDetails] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showStickyMobileBar, setShowStickyMobileBar] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);
  const [timetableOpen, setTimetableOpen] = useState(false);
  const [timetableProgress, setTimetableProgress] = useState({
    total: 0,
    done: 0,
  });
  const [infoToast, setInfoToast] = useState<string | null>(null);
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

  const effectiveClass = selectedClass ?? 10;
  const copy = COPY_BY_LANG[language];
  const teacher = TEACHERS.find((t) => t.id === teacherId) ?? TEACHERS[0];
  const activeBand = CLASS_BANDS.find((b) => b.id === classBand) ?? null;
  const activeStream: StreamOption | null =
    activeBand?.streams?.find((s) => s.id === selectedStream) ?? null;

  useEffect(() => {
    setTimetableProgress(getTodayTimetableProgress(effectiveClass));
  }, [effectiveClass]);

  useEffect(() => {
    const onScroll = () => {
      setShowStickyMobileBar(window.scrollY > 460);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const stopAnySpeech = useCallback(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  const scrollToSubjects = useCallback(() => {
    setMobileMenuOpen(false);
    setShowDetails(false);
    window.requestAnimationFrame(() => {
      const el = document.getElementById("subjects");
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    });
  }, []);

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

  const handleSelectPlan = (planId: PlanId, billing: BillingCycle) => {
    if (planId === "free") {
      setInfoToast(copy.freeActiveToast);
      scrollToSubjects();
      return;
    }

    const planLabel = planId === "pro" ? "Pro" : "Max";
    const monthlyRate =
      planId === "pro"
        ? billing === "yearly"
          ? 159
          : 199
        : billing === "yearly"
          ? 319
          : 399;
    const priceLabel = `₹${monthlyRate}/mo`;

    if (!currentUser) {
      router.push(`/signup?plan=${planId}&billing=${billing}`);
      return;
    }

    setInfoToast(copy.paidPlanToast(planLabel, priceLabel));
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
    { href: "#features", label: copy.navFeatures },
    { href: "#subjects", label: copy.navSubjects },
    { href: "#pricing", label: copy.navPricing },
    { href: "#faq", label: copy.navFaq },
  ];

  return (
    <div className="flex min-h-dvh w-full flex-col text-ink">
      {/* ================================================================
          FLOATING CENTERED FROSTED PILL NAVBAR
      ================================================================ */}
      <header className="sticky top-3 z-40 mx-auto w-full max-w-[1080px] px-3 sm:top-4 sm:px-6">
        <div className="shadow-soft flex h-13 items-center justify-between gap-2 rounded-full border border-paper-line/90 bg-paper-surface/88 px-3.5 backdrop-blur-md sm:h-14 sm:px-5">
          {/* Left: Logo */}
          <button
            type="button"
            onClick={handleBackToHome}
            className="shrink-0 whitespace-nowrap text-left focus:outline-none"
            aria-label="Crackly home"
          >
            <CracklyLogo size="sm" animate={false} />
          </button>

          {/* Center: Clean Anchor Links */}
          {!showDetails && (
            <nav
              aria-label="Primary navigation"
              className="hidden items-center gap-6 lg:flex"
            >
              {navLinks.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  className="text-xs font-medium text-ink-muted transition hover:text-ink"
                >
                  {item.label}
                </a>
              ))}
            </nav>
          )}

          {/* Right: Desktop Controls */}
          <div className="hidden items-center gap-2 md:flex">
            <button
              type="button"
              onClick={() => {
                stopAnySpeech();
                voice.stop();
                setTimetableOpen(true);
              }}
              className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-paper-line bg-paper px-3 text-xs font-medium text-ink transition hover:border-ink/25"
            >
              <CalendarClock className="h-3.5 w-3.5 text-accent" />
              <span>{copy.timetableBtn}</span>
              {timetableProgress.total > 0 && (
                <span className="rounded-full bg-[#FEF08A] px-1.5 py-0.5 text-[10px] font-bold text-ink">
                  {timetableProgress.done}/{timetableProgress.total}
                </span>
              )}
            </button>

            <InstallAppButton />

            <div className="flex shrink-0 items-center rounded-full bg-[#F1EBE0] p-0.5">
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
                        ? "bg-paper-surface text-ink shadow-2xs"
                        : "text-ink-muted hover:text-ink"
                    )}
                  >
                    {lang.label}
                  </button>
                );
              })}
            </div>

            <AuthButton
              redirectTo="/"
              onAuthChange={(u) => setCurrentUser(u)}
            />
          </div>

          {/* Right: Mobile Compact Controls */}
          <div className="flex items-center gap-2 md:hidden">
            <AuthButton
              redirectTo="/"
              onAuthChange={(u) => setCurrentUser(u)}
            />
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
              aria-expanded={mobileMenuOpen}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-paper-line bg-paper text-ink transition hover:border-ink/30"
            >
              {mobileMenuOpen ? (
                <X className="h-4 w-4" />
              ) : (
                <Menu className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        {/* Mobile Floating Dropdown Card */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.18 }}
              className="shadow-notebook mt-2 overflow-hidden rounded-3xl border border-paper-line bg-paper-surface p-4 md:hidden"
            >
              <div className="space-y-3.5">
                {!showDetails && (
                  <nav className="grid grid-cols-2 gap-2">
                    {navLinks.map((item) => (
                      <a
                        key={item.href}
                        href={item.href}
                        onClick={() => setMobileMenuOpen(false)}
                        className="rounded-xl border border-paper-line bg-paper px-3.5 py-2.5 text-xs font-semibold text-ink"
                      >
                        {item.label}
                      </a>
                    ))}
                  </nav>
                )}

                <div className="flex items-center justify-between gap-1 rounded-full bg-[#F1EBE0] p-1">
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
                            ? "bg-paper-surface text-ink shadow-2xs"
                            : "text-ink-muted hover:text-ink"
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
                    className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-full border border-paper-line bg-paper px-4 text-xs font-semibold text-ink"
                  >
                    <CalendarClock className="h-4 w-4 text-accent" />
                    <span>{copy.timetableBtn}</span>
                    {timetableProgress.total > 0 && (
                      <span className="rounded-full bg-[#FEF08A] px-1.5 py-0.5 text-[10px] font-bold text-ink">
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
          MAIN BODY: EDITORIAL LANDING vs FOCUSED CLASS PICKER
      ================================================================ */}
      <main className="flex w-full flex-1 flex-col">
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
                  EFFORTLESS CALM HERO + OPEN-NOTEBOOK LIVING DEMO
              ------------------------------------------------------ */}
              <section className="w-full px-4 pb-8 pt-10 sm:px-8 sm:pb-12 sm:pt-16">
                <div className="mx-auto max-w-2xl text-center">
                  <span className="inline-flex items-center gap-2 rounded-full border border-paper-line bg-paper-surface/90 px-3.5 py-1 text-xs font-medium text-ink-muted shadow-2xs">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    {copy.heroBadge}
                  </span>

                  <h1 className="mt-5 font-serif text-[40px] leading-[1.05] tracking-[-0.02em] text-ink sm:text-[62px] lg:text-[72px]">
                    {copy.heroLine1}
                    <br />
                    <span className="highlighter-mark italic">
                      {copy.heroHighlight}
                    </span>
                  </h1>

                  <p className="mx-auto mt-5 max-w-xl text-sm leading-relaxed text-ink-muted sm:text-base lg:text-[17px]">
                    {copy.heroSub}
                  </p>

                  {/* Clean Calm CTA Row */}
                  <div className="mt-7 flex flex-wrap items-center justify-center gap-2.5 sm:gap-3">
                    <button
                      type="button"
                      onClick={scrollToSubjects}
                      className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-ink px-7 text-sm font-semibold text-paper shadow-sm transition hover:-translate-y-0.5 hover:bg-ink/90"
                    >
                      <span>{copy.ctaStart}</span>
                      <ArrowRight className="h-4 w-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        stopAnySpeech();
                        voice.stop();
                        setScanOpen(true);
                      }}
                      className="inline-flex h-12 items-center justify-center gap-2 rounded-full border border-paper-line bg-paper-surface px-6 text-sm font-semibold text-ink shadow-2xs transition hover:-translate-y-0.5 hover:border-ink/30"
                    >
                      <Camera className="h-4 w-4 text-accent" />
                      <span>{copy.ctaScan}</span>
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
                        "inline-flex h-12 items-center justify-center gap-2 rounded-full border transition",
                        voice.listening
                          ? "animate-pulse border-rose-500 bg-rose-500 px-5 text-xs font-semibold text-white"
                          : "w-12 border-paper-line bg-paper-surface text-ink shadow-2xs hover:border-ink/30"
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
                  </div>

                  {/* Live Spoken Transcript Pill (Only when mic is active) */}
                  <AnimatePresence>
                    {voice.listening && (
                      <motion.div
                        initial={{ opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        className="mx-auto mt-3.5 inline-flex max-w-md items-center gap-2 rounded-full border border-rose-200 bg-rose-50 px-4 py-1.5 text-xs font-medium text-rose-900"
                      >
                        <span className="h-2 w-2 shrink-0 animate-ping rounded-full bg-rose-500" />
                        <span className="truncate">
                          {liveVoiceText || copy.listeningLabel}
                        </span>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  <p className="mt-4 text-xs text-ink-muted">
                    {copy.trustLine}
                  </p>
                </div>

                {/* Open 2-Page Living Smart Notebook Demo */}
                <div className="mt-10 sm:mt-14">
                  <LiveBoardPreview
                    language={language}
                    teacherId={teacherId}
                    onSwitchTeacher={(id) => setTeacherId(id)}
                    onTryTopic={(topic, cls, subj) =>
                      launchTopicInClassroom(topic, cls, subj)
                    }
                  />
                </div>
              </section>

              {/* ------------------------------------------------------
                  ALL EDITORIAL STORYTELLING SECTIONS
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
                onSelectPlan={handleSelectPlan}
              />

              {/* Mobile bottom clearance for sticky bar */}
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
              <section className="shadow-notebook rounded-[26px] bg-paper-surface p-5 sm:p-8">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-paper-line pb-4">
                  <button
                    type="button"
                    onClick={handleBackToHome}
                    className="inline-flex items-center gap-1.5 rounded-full border border-paper-line bg-paper px-4 py-2 text-xs font-semibold text-ink transition hover:border-ink/30"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    {copy.back}
                  </button>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-paper px-3 py-1 text-xs font-medium text-ink-muted">
                      {copy.bandChip[activeBand.id]}
                    </span>
                    <span className="rounded-full bg-[#FEF08A] px-3.5 py-1 text-xs font-semibold text-ink">
                      {activeBand.label}
                    </span>
                  </div>
                </div>

                {/* 1. Exact Class */}
                <div className="mt-6">
                  <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-ink-muted">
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
                              ? "border-ink bg-ink text-paper shadow-xs"
                              : "border-paper-line bg-paper text-ink hover:border-ink/30"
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
                    <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-ink-muted">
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
                                ? "border-ink bg-[#FEF08A]/35 shadow-xs"
                                : "border-paper-line bg-paper hover:border-ink/30"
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
                            <p className="mt-1 text-xs text-ink-muted">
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
                    <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-ink-muted">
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
                                ? "border-ink bg-[#FEF08A] text-ink"
                                : "border-paper-line bg-paper text-ink hover:border-ink/30"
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
                  <div className="mt-7 rounded-2xl border border-paper-line bg-paper p-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <span className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                        {copy.focusLabel}
                      </span>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => setExamMode("board")}
                          className={cn(
                            "whitespace-nowrap rounded-full px-4 py-2 text-xs font-semibold transition",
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
                            "whitespace-nowrap rounded-full px-4 py-2 text-xs font-semibold transition",
                            examMode === "competitive"
                              ? "bg-accent text-white"
                              : "border border-paper-line bg-paper-surface text-ink-muted hover:text-ink"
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
              <aside className="shadow-notebook rounded-[26px] bg-paper-surface p-6 lg:sticky lg:top-24">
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
                    <p className="text-xs text-ink-muted">
                      {getTeacherLabel(teacher.id, language)}
                    </p>
                  </div>
                </div>

                <dl className="mt-5 space-y-3 border-y border-paper-line py-4 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-ink-muted">{copy.summaryTeacher}</dt>
                    <dd className="font-semibold text-ink">
                      {getTeacherLabel(teacher.id, language)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-ink-muted">{copy.summaryClass}</dt>
                    <dd className="font-semibold text-ink">
                      {selectedClass
                        ? `Class ${selectedClass}`
                        : copy.notPicked}
                    </dd>
                  </div>
                  {activeBand.streams && (
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-ink-muted">{copy.summaryStream}</dt>
                      <dd className="font-semibold text-ink">
                        {activeStream?.shortLabel ?? copy.notPicked}
                      </dd>
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-ink-muted">{copy.summarySubject}</dt>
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
                    "mt-5 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full text-sm font-semibold transition",
                    canStart
                      ? "bg-ink text-paper hover:bg-ink/90"
                      : "cursor-not-allowed bg-paper-line text-ink-muted"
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
            className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-paper-line bg-paper-surface/95 px-4 pt-2.5 backdrop-blur-md md:hidden"
          >
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={scrollToSubjects}
                className="inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full bg-ink px-4 text-xs font-semibold text-paper"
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
                className="inline-flex h-11 items-center justify-center gap-1.5 rounded-full border border-paper-line bg-paper px-4 text-xs font-semibold text-ink"
              >
                <Camera className="h-4 w-4 text-accent" />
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
            className="fixed bottom-20 left-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 rounded-full bg-ink px-5 py-3 text-center text-xs font-medium text-paper shadow-lg md:bottom-6"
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