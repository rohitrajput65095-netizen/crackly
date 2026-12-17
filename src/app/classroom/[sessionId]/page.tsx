"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  Camera,
  Download,
  Mic,
  NotebookPen,
  Send,
  Sparkles,
  Square,
  Volume2,
  X,
} from "lucide-react";
import { TeacherAvatar } from "@/components/avatar/TeacherAvatar";
import { CracklyLogo } from "@/components/branding/CracklyLogo";
import { CLASS_BANDS } from "@/data/curriculum";
import { TEACHERS } from "@/data/teachers";
import { cn } from "@/lib/utils";
import { useAppStore } from "@/store/useAppStore";
import type { LanguageMode, TeacherId } from "@/types/curriculum";

const LANGUAGE_OPTIONS: { id: LanguageMode; label: string }[] = [
  { id: "hinglish", label: "Hinglish" },
  { id: "english", label: "English" },
  { id: "hindi", label: "हिंदी" },
];

const QUICK_TOPICS: Record<string, string[]> = {
  Physics: ["Ohm's Law", "Projectile Motion", "Snell's Law & Refraction"],
  Chemistry: ["Periodic Trends", "Hybridisation", "Balancing Redox Equations"],
  Biology: ["Human Heart", "Photosynthesis", "Mitosis vs Meiosis"],
  Science: ["Human Heart", "Light Reflection", "Acids, Bases & Salts"],
  Maths: ["Quadratic Formula", "Pythagoras Theorem", "Integration Basics"],
  "Applied Maths": ["Compound Interest", "Linear Inequalities", "Probability"],
  Accountancy: ["Trial Balance", "Journal Entries", "Depreciation Basics"],
  Economics: ["Supply & Demand", "Elasticity of Demand", "GDP & National Income"],
  "Business Studies": ["Principles of Management", "Marketing Mix (4Ps)", "Planning Steps"],
  History: ["Revolt of 1857", "Harappan Civilisation", "French Revolution"],
  Geography: ["Water Cycle", "Monsoon Mechanism", "Plate Tectonics"],
  "Political Science": ["Fundamental Rights", "Federalism", "Parliament Functions"],
  EVS: ["Water Cycle", "Parts of a Plant", "Food Chain"],
  English: ["Active & Passive Voice", "Letter Writing Format", "Tenses Quick Map"],
  Hindi: ["संधि और प्रकार", "पत्र लेखन प्रारूप", "अलंकार के उदाहरण"],
};

const DEFAULT_TOPICS = [
  "Human Heart",
  "Supply & Demand",
  "Pythagoras Theorem",
  "Water Cycle",
];

const COPY: Record<
  LanguageMode,
  {
    notesBtn: string;
    boardBadge: string;
    studentPip: string;
    readyTitle: string;
    readyDesc: string;
    queuedBadge: string;
    queuedDesc: string;
    pickClassHint: string;
    pickClassBtn: string;
    quickTopicsLabel: string;
    inputPlaceholder: string;
    sendLabel: string;
    micSoon: string;
    scanSoon: string;
    pdfSoon: string;
    listen: string;
    stop: string;
    notesTitle: string;
    notesEmpty: string;
    notesPdfBtn: string;
    selectedLabel: string;
    noClass: string;
    sessionLabel: string;
    boardPhaseNote: string;
  }
> = {
  hinglish: {
    notesBtn: "Notes",
    boardBadge: "HB-Pencil Smart Board",
    studentPip: "Student Cam (Phase 4)",
    readyTitle: "Smart Board Taiyaar Hai",
    readyDesc:
      "Neeche apna topic likho ya quick suggestion par tap karo. Phase 2 me Gemini AI yahin live HB-pencil diagram aur step-by-step explanation draw karega.",
    queuedBadge: "Topic Selected • Phase 2 Ready",
    queuedDesc:
      "Yeh topic board aur Auto-Notes queue me jud gaya hai. Agle step me Gemini API jodte hi teacher isse live voice aur diagram ke saath padhayega.",
    pickClassHint: "Abhi koi class selected nahi hai — home se pick kar lo.",
    pickClassBtn: "Class Chuno",
    quickTopicsLabel: "Quick starter topics",
    inputPlaceholder: "Koi bhi topic ya doubt likho (jaise: Ohm's Law)...",
    sendLabel: "Padhao",
    micSoon: "Noise-filtered live mic Phase 4 me connect hoga.",
    scanSoon: "Book / question photo scanner Phase 4 me connect hoga.",
    pdfSoon: "One-tap printable PDF notes export Phase 5 me enable hoga.",
    listen: "Suno",
    stop: "Roko",
    notesTitle: "Live Auto-Notes",
    notesEmpty:
      "Jaise-jaise topics add honge, bullet points, formulas aur labeled diagram snapshot yahin auto-save honge.",
    notesPdfBtn: "Export PDF (Phase 5)",
    selectedLabel: "Selected",
    noClass: "No class selected",
    sessionLabel: "Session",
    boardPhaseNote: "Local preview • Gemini AI connects in Phase 2",
  },
  english: {
    notesBtn: "Notes",
    boardBadge: "HB-Pencil Smart Board",
    studentPip: "Student Cam (Phase 4)",
    readyTitle: "Smart Board Is Ready",
    readyDesc:
      "Type a topic below or tap a quick suggestion. In Phase 2, Gemini AI will draw live HB-pencil diagrams and walk through every step right here.",
    queuedBadge: "Topic Queued • Phase 2 Ready",
    queuedDesc:
      "This topic is saved in your board and Auto-Notes queue. Once Gemini API is connected next, your teacher will explain it live with diagrams.",
    pickClassHint: "No class selected yet — head back home to choose one.",
    pickClassBtn: "Pick Class",
    quickTopicsLabel: "Quick starter topics",
    inputPlaceholder: "Type any topic or doubt (e.g. Ohm's Law)...",
    sendLabel: "Teach",
    micSoon: "Noise-filtered live microphone connects in Phase 4.",
    scanSoon: "Textbook & question photo scanner connects in Phase 4.",
    pdfSoon: "One-tap printable PDF export unlocks in Phase 5.",
    listen: "Listen",
    stop: "Stop",
    notesTitle: "Live Auto-Notes",
    notesEmpty:
      "As topics are taught, bullet summaries, formulas, and labeled diagram snapshots appear right here.",
    notesPdfBtn: "Export PDF (Phase 5)",
    selectedLabel: "Selected",
    noClass: "No class selected",
    sessionLabel: "Session",
    boardPhaseNote: "Local preview • Gemini AI connects in Phase 2",
  },
  hindi: {
    notesBtn: "नोट्स",
    boardBadge: "HB-पेंसिल स्मार्ट बोर्ड",
    studentPip: "कैमरा PiP (Phase 4)",
    readyTitle: "स्मार्ट बोर्ड तैयार है",
    readyDesc:
      "नीचे कोई टॉपिक लिखें या किसी सुझाव पर टैप करें। Phase 2 में Gemini AI यहीं लाइव HB-पेंसिल डायग्राम और आसान स्टेप्स में समझाएगा।",
    queuedBadge: "टॉपिक चुना गया • Phase 2 तैयार",
    queuedDesc:
      "यह टॉपिक बोर्ड और ऑटो-नोट्स लिस्ट में जुड़ गया है। अगले स्टेप में Gemini API जुड़ते ही टीचर इसे लाइव आवाज़ और डायग्राम के साथ पढ़ाएंगे।",
    pickClassHint: "अभी कोई कक्षा चुनी नहीं गई है — होम से अपनी कक्षा चुनें।",
    pickClassBtn: "कक्षा चुनें",
    quickTopicsLabel: "शुरुआती टॉपिक सुझाव",
    inputPlaceholder: "कोई भी टॉपिक या सवाल लिखें (जैसे: ओम का नियम)...",
    sendLabel: "पढ़ाएं",
    micSoon: "नॉइज़-फिल्टर लाइव माइक Phase 4 में जुड़ेगा।",
    scanSoon: "किताब व कॉपी फोटो स्कैनर Phase 4 में जुड़ेगा।",
    pdfSoon: "PDF नोट्स डाउनलोड सुविधा Phase 5 में चालू होगी।",
    listen: "सुनें",
    stop: "रोकें",
    notesTitle: "लाइव ऑटो-नोट्स",
    notesEmpty:
      "जैसे-जैसे टॉपिक पढ़ाए जाएंगे, मुख्य बिंदु, सूत्र और डायग्राम यहीं अपने आप सेव होंगे।",
    notesPdfBtn: "PDF डाउनलोड (Phase 5)",
    selectedLabel: "चयनित",
    noClass: "कक्षा चुनी नहीं",
    sessionLabel: "सेशन",
    boardPhaseNote: "लोकल प्रीव्यू • Gemini AI Phase 2 में जुड़ेगा",
  },
};

function getTeacherLabel(id: TeacherId, lang: LanguageMode): string {
  if (lang === "hindi") return id === "aarav" ? "आरव सर" : "अनन्या मैम";
  return id === "aarav" ? "Aarav Sir" : "Ananya Ma'am";
}

function getGreeting(
  teacherId: TeacherId,
  lang: LanguageMode,
  subject: string | null
): string {
  const topicText = subject ? ` ${subject}` : "";
  if (lang === "english") {
    return teacherId === "aarav"
      ? `Welcome to class! Tell me which${topicText} topic we should start with today.`
      : `Hey! Ready to crack${topicText || " something new"} together? Pick a topic below.`;
  }
  if (lang === "hindi") {
    return teacherId === "aarav"
      ? `क्लास में स्वागत है! बताएं आज${topicText} का कौन सा टॉपिक समझना है।`
      : `चलिए शुरू करते हैं! नीचे लिखें या चुनें कि आज${topicText} में क्या पढ़ना है।`;
  }
  return teacherId === "aarav"
    ? `Class me welcome! Bolo aaj${topicText} ka kaunsa topic step-by-step samjhein?`
    : `Chalo start karte hain! Neeche likho ya tap karo — aaj${topicText} me kya crack karna hai?`;
}

export default function ClassroomPage() {
  const params = useParams<{ sessionId: string }>();
  const [notesOpen, setNotesOpen] = useState(false);
  const [draftTopic, setDraftTopic] = useState("");
  const [queuedTopics, setQueuedTopics] = useState<string[]>([]);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const {
    selectedClass,
    selectedStream,
    selectedSubject,
    teacherId,
    language,
    examMode,
    setTeacherId,
    setLanguage,
  } = useAppStore();

  const copy = COPY[language];
  const teacher = TEACHERS.find((t) => t.id === teacherId) ?? TEACHERS[0];
  const streamInfo = CLASS_BANDS.find(
    (b) => b.id === "class-11-12"
  )?.streams?.find((s) => s.id === selectedStream);

  const suggestions =
    (selectedSubject && QUICK_TOPICS[selectedSubject]) || DEFAULT_TOPICS;
  const activeTopic = queuedTopics[queuedTopics.length - 1] ?? null;

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const stopSpeech = () => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  };

  const handleToggleSpeak = () => {
    if (isSpeaking) {
      stopSpeech();
      return;
    }
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      setToast("Voice playback is browser par supported nahi hai.");
      return;
    }
    const text = activeTopic
      ? language === "hindi"
        ? `बढ़िया! "${activeTopic}" बोर्ड पर जुड़ गया है। Phase 2 में Gemini AI इसे लाइव डायग्राम के साथ समझाएगा।`
        : language === "english"
          ? `Got it! "${activeTopic}" is queued on the board. In Phase 2, Gemini AI will explain it with live pencil diagrams.`
          : `Badhiya! "${activeTopic}" board par add ho gaya hai. Phase 2 me Gemini AI isse live diagram ke saath padhayega.`
      : getGreeting(teacher.id, language, selectedSubject);

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = language === "hindi" ? "hi-IN" : "en-IN";
    utterance.rate = teacher.id === "aarav" ? 0.96 : 1.03;
    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);
    setIsSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

  const addTopic = (raw: string) => {
    const clean = raw.trim();
    if (!clean) return;
    setQueuedTopics((prev) =>
      prev.includes(clean) ? prev : [...prev, clean]
    );
    setDraftTopic("");
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    addTopic(draftTopic);
  };

  const notesContent = (
    <div className="flex h-full flex-col">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <NotebookPen className="h-4 w-4 text-ink" />
          <h2 className="text-sm font-black text-ink">{copy.notesTitle}</h2>
        </div>
        <button
          type="button"
          onClick={() => setNotesOpen(false)}
          className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-paper-line bg-paper-surface text-ink lg:hidden"
          aria-label="Close notes"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Session Meta Card */}
      <div className="mb-3 rounded-2xl border border-paper-line bg-paper-surface p-3.5 text-xs leading-relaxed">
        <p className="font-bold text-ink">
          {copy.selectedLabel}:{" "}
          {selectedClass ? `Class ${selectedClass}` : copy.noClass}
          {streamInfo ? ` • ${streamInfo.shortLabel}` : ""}
          {selectedSubject ? ` • ${selectedSubject}` : ""}
        </p>
        <p className="mt-1 font-mono text-[11px] text-ink-muted">
          {copy.sessionLabel}: {params.sessionId}
        </p>
      </div>

      {/* Notes Feed */}
      <div className="flex-1 space-y-2.5 overflow-y-auto pr-0.5 text-xs leading-relaxed">
        {queuedTopics.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-ink/25 bg-paper-surface/80 p-3.5 text-ink-muted">
            {copy.notesEmpty}
          </div>
        ) : (
          queuedTopics.map((topic, idx) => (
            <div
              key={`${topic}-${idx}`}
              className={cn(
                "rounded-2xl border p-3.5",
                idx === queuedTopics.length - 1
                  ? "border-ink/40 bg-highlight/55 text-ink"
                  : "border-paper-line bg-paper-surface text-ink"
              )}
            >
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-ink-muted">
                Topic {idx + 1}
              </p>
              <p className="mt-1 text-sm font-bold text-ink">• {topic}</p>
            </div>
          ))
        )}
      </div>

      {/* Export PDF Button */}
      <button
        type="button"
        onClick={() => setToast(copy.pdfSoon)}
        className="mt-4 inline-flex h-11 w-full items-center justify-center gap-2 rounded-2xl border-2 border-ink bg-paper-surface text-xs font-extrabold text-ink shadow-[2px_2px_0px_#1A1A1A] transition hover:-translate-y-0.5 hover:bg-highlight"
      >
        <Download className="h-4 w-4" />
        {copy.notesPdfBtn}
      </button>
    </div>
  );

  return (
    <div className="flex min-h-dvh w-full flex-col bg-paper">
      {/* Full-Width Top Bar */}
      <header className="sticky top-0 z-30 flex h-16 w-full items-center justify-between gap-3 border-b border-paper-line bg-paper/92 px-4 backdrop-blur-md sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href="/"
            onClick={stopSpeech}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 border-paper-line bg-paper-surface text-ink transition hover:border-ink"
            aria-label="Back to home"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <CracklyLogo size="sm" animate={false} className="shrink-0" />

          {/* Active Class Chips (hidden on very small phones to stay clean) */}
          <div className="hidden min-w-0 items-center gap-1.5 text-[11px] font-bold md:flex">
            {selectedClass && (
              <span className="whitespace-nowrap rounded-full border border-ink/15 bg-highlight px-2.5 py-1 text-ink">
                Class {selectedClass}
              </span>
            )}
            {streamInfo && (
              <span className="whitespace-nowrap rounded-full border border-paper-line bg-paper-surface px-2.5 py-1 text-ink">
                {streamInfo.shortLabel}
              </span>
            )}
            {selectedSubject && (
              <span className="truncate rounded-full bg-ink px-2.5 py-1 text-paper">
                {selectedSubject}
              </span>
            )}
            {selectedClass && selectedClass >= 11 && (
              <span className="whitespace-nowrap rounded-full border border-accent/30 bg-accent/10 px-2.5 py-1 text-accent">
                {examMode === "competitive" ? "Entrance" : "Board"}
              </span>
            )}
          </div>
        </div>

        {/* Right Controls */}
        <div className="flex shrink-0 items-center gap-2">
          <div className="hidden items-center rounded-full border border-paper-line bg-paper-surface p-0.5 sm:flex">
            {LANGUAGE_OPTIONS.map((lang) => {
              const active = language === lang.id;
              return (
                <button
                  key={lang.id}
                  type="button"
                  onClick={() => {
                    stopSpeech();
                    setLanguage(lang.id);
                  }}
                  className={cn(
                    "whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-bold transition",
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

          <button
            type="button"
            onClick={() => setNotesOpen(true)}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border-2 border-ink bg-highlight px-3.5 text-xs font-extrabold text-ink lg:hidden"
          >
            <NotebookPen className="h-3.5 w-3.5" />
            {copy.notesBtn}
            {queuedTopics.length > 0 && (
              <span className="rounded-full bg-ink px-1.5 text-[10px] text-paper">
                {queuedTopics.length}
              </span>
            )}
          </button>
        </div>
      </header>

      {/* Main Full-Screen Split Workspace */}
      <main className="grid w-full flex-1 gap-4 p-4 sm:p-6 lg:grid-cols-[1fr_360px] xl:grid-cols-[1fr_400px] lg:px-8">
        {/* LEFT: HB-Pencil Smart Board + Prompt Bar */}
        <div className="flex min-h-[calc(100dvh-7.5rem)] flex-col gap-4">
          <section className="bg-paper-grid relative flex flex-1 flex-col justify-between rounded-3xl border-2 border-ink/20 p-4 shadow-[4px_4px_0px_#E5E2D9] sm:p-6">
            {/* Top Floating PiP Row */}
            <div className="flex flex-wrap items-start justify-between gap-3">
              {/* Floating Teacher PiP */}
              <div className="flex items-center gap-3 rounded-2xl border-2 border-ink/80 bg-paper-surface/95 p-2 pr-3.5 shadow-[3px_3px_0px_#E5E2D9]">
                <TeacherAvatar
                  teacherId={teacher.id}
                  size="sm"
                  isSpeaking={isSpeaking}
                />
                <div className="leading-tight">
                  <p className="text-xs font-extrabold text-ink">
                    {getTeacherLabel(teacher.id, language)}
                  </p>
                  <div className="mt-1 flex items-center gap-1.5">
                    {TEACHERS.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          stopSpeech();
                          setTeacherId(t.id);
                        }}
                        className={cn(
                          "rounded-full px-1.5 py-0.5 text-[9px] font-bold transition",
                          t.id === teacherId
                            ? "bg-ink text-paper"
                            : "bg-paper text-ink-muted hover:text-ink"
                        )}
                      >
                        {t.id === "aarav" ? "AS" : "AM"}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={handleToggleSpeak}
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold transition",
                        isSpeaking
                          ? "border-ink bg-highlight text-ink"
                          : "border-paper-line bg-paper text-ink hover:border-ink"
                      )}
                    >
                      {isSpeaking ? (
                        <>
                          <Square className="h-2.5 w-2.5 fill-current" />
                          {copy.stop}
                        </>
                      ) : (
                        <>
                          <Volume2 className="h-2.5 w-2.5" />
                          {copy.listen}
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {/* Student Camera PiP Slot (Phase 4) */}
              <div className="rounded-2xl border border-dashed border-ink/30 bg-paper-surface/90 px-3.5 py-2 text-[11px] font-semibold text-ink-muted">
                {copy.studentPip}
              </div>
            </div>

            {/* Center Board Canvas */}
            <div className="mx-auto my-8 flex max-w-xl flex-col items-center text-center">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-ink/15 bg-paper-surface px-3 py-1 text-[11px] font-bold text-ink">
                <Sparkles className="h-3.5 w-3.5 text-accent" />
                {activeTopic ? copy.queuedBadge : copy.boardBadge}
              </span>

              <h1 className="mt-4 text-2xl font-black tracking-tight text-ink sm:text-3xl">
                {activeTopic ?? copy.readyTitle}
              </h1>

              <p className="mt-2.5 text-sm leading-relaxed text-ink-muted sm:text-base">
                {activeTopic ? copy.queuedDesc : copy.readyDesc}
              </p>

              {!selectedClass && (
                <div className="mt-5 flex flex-wrap items-center justify-center gap-2 rounded-2xl border border-paper-line bg-paper-surface px-4 py-2.5 text-xs font-medium text-ink-muted">
                  <span>{copy.pickClassHint}</span>
                  <Link
                    href="/"
                    className="rounded-full bg-ink px-3 py-1 font-bold text-paper hover:bg-ink/90"
                  >
                    {copy.pickClassBtn}
                  </Link>
                </div>
              )}

              {/* Quick Subject-Aware Topic Chips */}
              <div className="mt-6 w-full">
                <p className="mb-2.5 text-[11px] font-extrabold uppercase tracking-wider text-ink-muted">
                  {copy.quickTopicsLabel}
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  {suggestions.map((topic) => (
                    <button
                      key={topic}
                      type="button"
                      onClick={() => addTopic(topic)}
                      className={cn(
                        "rounded-full border-2 px-4 py-2 text-xs font-bold transition",
                        activeTopic === topic
                          ? "border-ink bg-highlight text-ink shadow-[2px_2px_0px_#1A1A1A]"
                          : "border-paper-line bg-paper-surface text-ink hover:border-ink hover:bg-highlight/40"
                      )}
                    >
                      {topic}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Bottom Board Status */}
            <div className="text-center text-[11px] font-semibold text-ink-muted">
              {copy.boardPhaseNote}
            </div>
          </section>

          {/* Bottom Interactive Input Bar */}
          <form
            onSubmit={handleSubmit}
            className="flex items-center gap-2 rounded-3xl border-2 border-ink bg-paper-surface p-2 shadow-[4px_4px_0px_#1A1A1A]"
          >
            <button
              type="button"
              onClick={() => setToast(copy.scanSoon)}
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-paper-line bg-paper text-accent transition hover:border-ink"
              aria-label="Upload book photo"
            >
              <Camera className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setToast(copy.micSoon)}
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-paper-line bg-paper text-ink transition hover:border-ink"
              aria-label="Speak topic"
            >
              <Mic className="h-4 w-4" />
            </button>
            <input
              type="text"
              value={draftTopic}
              onChange={(e) => setDraftTopic(e.target.value)}
              placeholder={copy.inputPlaceholder}
              className="min-w-0 flex-1 bg-transparent px-2 text-sm font-medium text-ink placeholder:text-ink-muted focus:outline-none"
            />
            <button
              type="submit"
              disabled={!draftTopic.trim()}
              className={cn(
                "inline-flex h-10 shrink-0 items-center gap-1.5 rounded-2xl px-4 text-xs font-extrabold transition sm:text-sm",
                draftTopic.trim()
                  ? "bg-ink text-paper hover:bg-ink/90"
                  : "cursor-not-allowed bg-paper-line text-ink-muted"
              )}
            >
              <Send className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{copy.sendLabel}</span>
            </button>
          </form>
        </div>

        {/* RIGHT: Desktop Live Auto-Notes Notebook */}
        <aside className="bg-paper-dots hidden rounded-3xl border-2 border-ink/80 p-5 shadow-[4px_4px_0px_#E5E2D9] lg:block lg:h-[calc(100dvh-7.5rem)] lg:sticky lg:top-20">
          {notesContent}
        </aside>
      </main>

      {/* Mobile Auto-Notes Slide-Up Drawer */}
      <AnimatePresence>
        {notesOpen && (
          <motion.div
            className="fixed inset-0 z-50 flex items-end bg-ink/45 backdrop-blur-[2px] lg:hidden"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setNotesOpen(false)}
          >
            <motion.aside
              className="bg-paper-dots max-h-[82dvh] w-full overflow-y-auto rounded-t-3xl border-t-2 border-ink p-5 shadow-2xl"
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
            >
              {notesContent}
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Lightweight Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            className="fixed bottom-5 left-1/2 z-40 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 rounded-2xl border border-ink bg-ink px-4 py-3 text-center text-xs font-semibold text-paper shadow-lg"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}