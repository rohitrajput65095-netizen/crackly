"use client";

import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { TeacherAvatar } from "@/components/avatar/TeacherAvatar";
import { cn } from "@/lib/utils";
import { useAppStore } from "@/store/useAppStore";
import type { LanguageMode, TeacherId, TeacherProfile } from "@/types/curriculum";

type DemoTopicId = "heart" | "economics";

interface LocalizedStep {
  id: string;
  label: Record<LanguageMode, string>;
  speech: Record<LanguageMode, string>;
  note: Record<LanguageMode, string>;
}

interface LocalizedTopic {
  id: DemoTopicId;
  badge: Record<LanguageMode, string>;
  title: Record<LanguageMode, string>;
  subtitle: Record<LanguageMode, string>;
  steps: LocalizedStep[];
}

const DEMO_TOPICS: LocalizedTopic[] = [
  {
    id: "heart",
    badge: {
      hinglish: "Science / Bio",
      english: "Science / Bio",
      hindi: "विज्ञान / जीव विज्ञान",
    },
    title: {
      hinglish: "Human Heart",
      english: "Human Heart",
      hindi: "मानव हृदय",
    },
    subtitle: {
      hinglish: "Chambers & blood flow (HB-pencil schematic)",
      english: "Chambers & blood flow (HB-pencil schematic)",
      hindi: "कक्ष और रक्त प्रवाह (HB-पेंसिल आरेख)",
    },
    steps: [
      {
        id: "right-atrium",
        label: {
          hinglish: "Right Atrium",
          english: "Right Atrium",
          hindi: "दायां आलिंद",
        },
        speech: {
          hinglish:
            "Sabse pehle Right Atrium ko dekho — diagram me yeh viewer ke left side upar dikhta hai. Poori body se deoxygenated blood yahin aakar jama hota hai.",
          english:
            "Start with the Right Atrium — shown at the top-left of the diagram. Deoxygenated blood from the whole body enters and collects right here.",
          hindi:
            "सबसे पहले दाएं आलिंद को देखें — चित्र में यह ऊपर बाईं ओर दिखता है। पूरे शरीर से ऑक्सीजन-रहित रक्त यहीं आकर इकट्ठा होता है।",
        },
        note: {
          hinglish: "Right Atrium: Receives deoxygenated blood from the body.",
          english: "Right Atrium: Receives deoxygenated blood from the body.",
          hindi: "दायां आलिंद: शरीर से ऑक्सीजन-रहित रक्त प्राप्त करता है।",
        },
      },
      {
        id: "right-ventricle",
        label: {
          hinglish: "Right Ventricle",
          english: "Right Ventricle",
          hindi: "दायां निलय",
        },
        speech: {
          hinglish:
            "Ab blood neeche Right Ventricle me utarta hai. Yeh isse pump karke lungs tak bhejta hai taaki wahan oxygen mil sake.",
          english:
            "Next, blood flows down into the Right Ventricle. This chamber pumps it to the lungs so it can pick up fresh oxygen.",
          hindi:
            "अब रक्त नीचे दाएं निलय में आता है। यह इसे पंप करके फेफड़ों तक भेजता है ताकि इसमें ऑक्सीजन मिल सके।",
        },
        note: {
          hinglish: "Right Ventricle: Pumps deoxygenated blood to the lungs.",
          english: "Right Ventricle: Pumps deoxygenated blood to the lungs.",
          hindi: "दायां निलय: ऑक्सीजन-रहित रक्त को फेफड़ों तक पंप करता है।",
        },
      },
      {
        id: "left-ventricle",
        label: {
          hinglish: "Left Ventricle",
          english: "Left Ventricle",
          hindi: "बायां निलय",
        },
        speech: {
          hinglish:
            "Aur yeh sabse strong chamber hai — Left Ventricle! Lungs se aaya oxygen-rich blood yeh poori body tak pump karta hai, isliye iski wall sabse moti hoti hai.",
          english:
            "Finally, the strongest chamber — the Left Ventricle. It pumps oxygen-rich blood to the entire body, which is why its wall is the thickest.",
          hindi:
            "और यह सबसे मज़बूत कक्ष है — बायां निलय। यह फेफड़ों से आए ऑक्सीजन-युक्त रक्त को पूरे शरीर में पंप करता है, इसलिए इसकी दीवार सबसे मोटी होती है।",
        },
        note: {
          hinglish: "Left Ventricle: Thickest wall; pumps oxygenated blood to body.",
          english: "Left Ventricle: Thickest wall; pumps oxygenated blood to body.",
          hindi: "बायां निलय: सबसे मोटी दीवार; पूरे शरीर को शुद्ध रक्त पंप करता है।",
        },
      },
    ],
  },
  {
    id: "economics",
    badge: {
      hinglish: "Commerce / Arts",
      english: "Commerce / Arts",
      hindi: "कॉमर्स / आर्ट्स",
    },
    title: {
      hinglish: "Supply & Demand",
      english: "Supply & Demand",
      hindi: "मांग और पूर्ति",
    },
    subtitle: {
      hinglish: "Equilibrium price & quantity curve",
      english: "Equilibrium price & quantity curve",
      hindi: "संतुलन मूल्य और मात्रा वक्र",
    },
    steps: [
      {
        id: "demand",
        label: {
          hinglish: "Demand Curve (D)",
          english: "Demand Curve (D)",
          hindi: "मांग वक्र (D)",
        },
        speech: {
          hinglish:
            "Demand line upar se neeche gir rahi hai. Simple logic hai — price badhne par log kam kharidte hain, aur price kam hone par demand badh jati hai.",
          english:
            "The Demand curve slopes downward. Simply put, when prices rise people buy less, and when prices fall demand increases.",
          hindi:
            "मांग वक्र ऊपर से नीचे की ओर झुकता है। सीधा नियम है — कीमत बढ़ने पर मांग घटती है, और कीमत घटने पर मांग बढ़ती है।",
        },
        note: {
          hinglish: "Demand (D): Downward slope (inverse relation with Price).",
          english: "Demand (D): Downward slope (inverse relation with Price).",
          hindi: "मांग (D): नीचे झुकता वक्र (कीमत के साथ विपरीत संबंध)।",
        },
      },
      {
        id: "supply",
        label: {
          hinglish: "Supply Curve (S)",
          english: "Supply Curve (S)",
          hindi: "पूर्ति वक्र (S)",
        },
        speech: {
          hinglish:
            "Supply line neeche se upar jati hai. Sellers ko zyada daam milta hai toh woh market me zyada maal supply karne ko ready ho jate hain.",
          english:
            "The Supply curve slopes upward. When market prices are higher, sellers are motivated to offer more quantity.",
          hindi:
            "पूर्ति वक्र नीचे से ऊपर जाता है। जब कीमत ज़्यादा मिलती है, तो विक्रेता बाज़ार में अधिक वस्तुएं बेचने को तैयार होते हैं।",
        },
        note: {
          hinglish: "Supply (S): Upward slope (direct relation with Price).",
          english: "Supply (S): Upward slope (direct relation with Price).",
          hindi: "पूर्ति (S): ऊपर जाता वक्र (कीमत के साथ सीधा संबंध)।",
        },
      },
      {
        id: "equilibrium",
        label: {
          hinglish: "Equilibrium (E)",
          english: "Equilibrium (E)",
          hindi: "संतुलन बिंदु (E)",
        },
        speech: {
          hinglish:
            "Jahan Demand aur Supply dono lines milti hain, wahi Equilibrium Point hai! Yahan market price (P*) aur quantity (Q*) dono balance ho jate hain.",
          english:
            "Where Demand and Supply intersect is the Equilibrium Point. At this spot, market price (P*) and quantity (Q*) balance out.",
          hindi:
            "जहाँ मांग और पूर्ति वक्र एक-दूसरे को काटते हैं, वही संतुलन बिंदु है। इस बिंदु पर कीमत (P*) और मात्रा (Q*) बराबर संतुलन में रहती हैं।",
        },
        note: {
          hinglish: "Equilibrium (E): Demand equals Supply at (P*, Q*).",
          english: "Equilibrium (E): Demand equals Supply at (P*, Q*).",
          hindi: "संतुलन (E): (P*, Q*) पर मांग और पूर्ति बराबर होते हैं।",
        },
      },
    ],
  },
];

const UI_COPY: Record<
  LanguageMode,
  {
    eyebrow: string;
    heading: string;
    voiceOn: string;
    voiceOff: string;
    boardTitle: string;
    stepOf: (curr: number, total: number) => string;
    play: string;
    pause: string;
    explaining: string;
    paused: string;
    notesTitle: string;
    footerPlaying: string;
    footerDone: string;
    cta: string;
    heartCaption: string;
    equilibriumLabel: string;
  }
> = {
  hinglish: {
    eyebrow: "30-Sec Live Demo",
    heading: "Dekho Crackly kaise padhata hai",
    voiceOn: "Voice On",
    voiceOff: "Voice Off",
    boardTitle: "HB-Pencil Smart Board",
    stepOf: (c, t) => `Step ${c} / ${t}`,
    play: "Play",
    pause: "Pause",
    explaining: "Live samjha rahe hain",
    paused: "Step paused",
    notesTitle: "Live Auto-Notes",
    footerPlaying: "Step labels par tap karke khud bhi control kar sakte ho.",
    footerDone: "Pasand aaya? Ab apni class aur subject chun kar shuru karo.",
    cta: "Apni Class Chuno",
    heartCaption: "Schematic view — viewer left shows the heart's right side",
    equilibriumLabel: "Equilibrium",
  },
  english: {
    eyebrow: "30-Sec Live Demo",
    heading: "See how Crackly teaches live",
    voiceOn: "Voice On",
    voiceOff: "Voice Off",
    boardTitle: "HB-Pencil Smart Board",
    stepOf: (c, t) => `Step ${c} / ${t}`,
    play: "Play",
    pause: "Pause",
    explaining: "Explaining live",
    paused: "Step paused",
    notesTitle: "Live Auto-Notes",
    footerPlaying: "Tap any step chip below to jump around at your own pace.",
    footerDone: "Ready to try it for real? Pick your class and subject now.",
    cta: "Choose My Class",
    heartCaption: "Schematic view — viewer left shows the heart's right side",
    equilibriumLabel: "Equilibrium",
  },
  hindi: {
    eyebrow: "30 सेकंड लाइव डेमो",
    heading: "देखें Crackly कैसे पढ़ाता है",
    voiceOn: "आवाज़ चालू",
    voiceOff: "आवाज़ बंद",
    boardTitle: "HB-पेंसिल स्मार्ट बोर्ड",
    stepOf: (c, t) => `स्टेप ${c} / ${t}`,
    play: "चलाएं",
    pause: "रोकें",
    explaining: "लाइव समझा रहे हैं",
    paused: "रुका हुआ",
    notesTitle: "लाइव ऑटो-नोट्स",
    footerPlaying: "अपनी गति से देखने के लिए नीचे किसी भी स्टेप पर टैप करें।",
    footerDone: "अच्छा लगा? अब अपनी कक्षा और विषय चुनकर शुरुआत करें।",
    cta: "अपनी कक्षा चुनें",
    heartCaption: "योजनाबद्ध चित्र — बाईं ओर हृदय का दायां भाग दिखाया गया है",
    equilibriumLabel: "संतुलन",
  },
};

function getTeacherDisplayName(id: TeacherId, lang: LanguageMode): string {
  if (lang === "hindi") return id === "aarav" ? "आरव सर" : "अनन्या मैम";
  return id === "aarav" ? "Aarav Sir" : "Ananya Ma'am";
}

interface MagicDemoModalProps {
  open: boolean;
  teacher: TeacherProfile;
  onClose: () => void;
  onPickClass: () => void;
}

export function MagicDemoModal({
  open,
  teacher,
  onClose,
  onPickClass,
}: MagicDemoModalProps) {
  const language = useAppStore((s) => s.language);
  const copy = UI_COPY[language];

  const [topicId, setTopicId] = useState<DemoTopicId>("heart");
  const [stepIndex, setStepIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [soundOn, setSoundOn] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);

  const topic = DEMO_TOPICS.find((t) => t.id === topicId) ?? DEMO_TOPICS[0];
  const currentStep = topic.steps[stepIndex];
  const isFinished = stepIndex === topic.steps.length - 1 && !isPlaying;

  const stopSpeech = useCallback(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  }, []);

  // Sync voice playback when Voice On is active
  useEffect(() => {
    if (!open || !soundOn) {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
      return;
    }
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      return;
    }

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(currentStep.speech[language]);
    utterance.lang = language === "hindi" ? "hi-IN" : "en-IN";
    utterance.rate = teacher.id === "aarav" ? 0.96 : 1.04;
    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);
    window.speechSynthesis.speak(utterance);

    return () => {
      window.speechSynthesis.cancel();
    };
  }, [open, soundOn, currentStep.speech, language, teacher.id]);

  // Auto-advance timer (setState strictly inside timeout callback)
  useEffect(() => {
    if (!open || !isPlaying) return;
    const timer = window.setTimeout(() => {
      if (stepIndex < topic.steps.length - 1) {
        setStepIndex((prev) => prev + 1);
      } else {
        setIsPlaying(false);
      }
    }, 5200);

    return () => window.clearTimeout(timer);
  }, [open, isPlaying, stepIndex, topic.steps.length]);

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        stopSpeech();
        onClose();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, onClose, stopSpeech]);

  const handleToggleSound = () => {
    if (soundOn) {
      stopSpeech();
      setSoundOn(false);
    } else {
      setSoundOn(true);
    }
  };

  const handleTopicChange = (nextId: DemoTopicId) => {
    stopSpeech();
    setTopicId(nextId);
    setStepIndex(0);
    setIsPlaying(true);
  };

  const handleReplay = () => {
    stopSpeech();
    setStepIndex(0);
    setIsPlaying(true);
  };

  const handleClose = () => {
    stopSpeech();
    onClose();
  };

  const handlePickClass = () => {
    stopSpeech();
    onClose();
    onPickClass();
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-end justify-center bg-ink/50 p-0 backdrop-blur-[2px] sm:items-center sm:p-5"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={handleClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={copy.heading}
            className="flex max-h-[94dvh] w-full max-w-5xl flex-col overflow-hidden rounded-t-3xl border-2 border-ink bg-paper shadow-[6px_6px_0px_#1A1A1A] sm:rounded-3xl"
            initial={{ y: 36, opacity: 0, scale: 0.98 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 28, opacity: 0, scale: 0.98 }}
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-3 border-b border-paper-line bg-paper-surface px-4 py-3.5 sm:px-6">
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-accent">
                  {copy.eyebrow}
                </p>
                <h2 className="text-base font-black text-ink sm:text-xl">
                  {copy.heading}
                </h2>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={handleToggleSound}
                  className={cn(
                    "inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full border-2 px-3.5 text-xs font-bold transition",
                    soundOn
                      ? "border-ink bg-highlight text-ink"
                      : "border-paper-line bg-paper text-ink-muted hover:border-ink/40 hover:text-ink"
                  )}
                  aria-label={soundOn ? copy.voiceOff : copy.voiceOn}
                >
                  {soundOn ? (
                    <Volume2 className="h-3.5 w-3.5" />
                  ) : (
                    <VolumeX className="h-3.5 w-3.5" />
                  )}
                  <span className="hidden sm:inline">
                    {soundOn ? copy.voiceOn : copy.voiceOff}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={handleClose}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border-2 border-paper-line bg-paper text-ink transition hover:border-ink"
                  aria-label="Close demo"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
              {/* Topic Tabs */}
              <div className="mb-4 flex flex-wrap gap-2">
                {DEMO_TOPICS.map((item) => {
                  const active = item.id === topicId;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleTopicChange(item.id)}
                      className={cn(
                        "rounded-full border-2 px-4 py-2 text-xs font-bold transition sm:text-sm",
                        active
                          ? "border-ink bg-ink text-paper shadow-[2px_2px_0px_#FDE047]"
                          : "border-paper-line bg-paper-surface text-ink hover:border-ink/50"
                      )}
                    >
                      <span>{item.title[language]}</span>
                      <span
                        className={cn(
                          "ml-1.5 text-[11px] font-semibold",
                          active ? "text-highlight" : "text-ink-muted"
                        )}
                      >
                        • {item.badge[language]}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Desktop Split: Smart Board Left / Teacher + Notes Right */}
              <div className="grid gap-4 lg:grid-cols-[1.25fr_1fr] lg:items-start">
                {/* Smart Board Canvas */}
                <div className="bg-paper-grid relative overflow-hidden rounded-3xl border-2 border-ink/20 p-4 shadow-[3px_3px_0px_#E5E2D9] sm:p-5">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold text-ink-muted">
                    <span>
                      {copy.boardTitle} • {topic.subtitle[language]}
                    </span>
                    <span className="rounded-full border border-paper-line bg-paper-surface px-2.5 py-0.5 text-ink">
                      {copy.stepOf(stepIndex + 1, topic.steps.length)}
                    </span>
                  </div>

                  <div className="flex min-h-60 items-center justify-center py-2">
                    {topicId === "heart" ? (
                      <HeartBoardSvg
                        activeId={currentStep.id}
                        caption={copy.heartCaption}
                      />
                    ) : (
                      <SupplyDemandSvg
                        activeId={currentStep.id}
                        equilibriumLabel={copy.equilibriumLabel}
                      />
                    )}
                  </div>

                  {/* Step Controls */}
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-ink/10 pt-3">
                    <div className="flex flex-wrap gap-1.5">
                      {topic.steps.map((step, idx) => (
                        <button
                          key={step.id}
                          type="button"
                          onClick={() => {
                            stopSpeech();
                            setStepIndex(idx);
                            setIsPlaying(false);
                          }}
                          className={cn(
                            "rounded-full border-2 px-3 py-1 text-[11px] font-bold transition",
                            idx === stepIndex
                              ? "border-ink bg-highlight text-ink"
                              : "border-paper-line bg-paper-surface text-ink-muted hover:border-ink/40 hover:text-ink"
                          )}
                        >
                          {idx + 1}. {step.label[language]}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setIsPlaying((p) => !p)}
                        className="inline-flex h-8 items-center gap-1 rounded-full border-2 border-ink/20 bg-paper-surface px-3 text-xs font-bold text-ink transition hover:border-ink"
                      >
                        {isPlaying ? (
                          <>
                            <Pause className="h-3.5 w-3.5" /> {copy.pause}
                          </>
                        ) : (
                          <>
                            <Play className="h-3.5 w-3.5" /> {copy.play}
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={handleReplay}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-full border-2 border-ink/20 bg-paper-surface text-ink transition hover:border-ink"
                        aria-label="Replay demo"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Teacher Explanation + Live Notes Stack */}
                <div className="flex flex-col gap-4">
                  {/* Illustrated Teacher Speech Card */}
                  <div className="rounded-3xl border-2 border-ink/80 bg-paper-surface p-4 shadow-[4px_4px_0px_#E5E2D9] sm:p-5">
                    <div className="flex items-start gap-3.5">
                      <TeacherAvatar
                        teacherId={teacher.id}
                        size="md"
                        isSpeaking={isSpeaking}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-extrabold text-ink">
                            {getTeacherDisplayName(teacher.id, language)}
                          </span>
                          <span
                            className={cn(
                              "text-[11px] font-bold",
                              isSpeaking || isPlaying
                                ? "text-emerald-700"
                                : "text-ink-muted"
                            )}
                          >
                            •{" "}
                            {isSpeaking || isPlaying
                              ? copy.explaining
                              : copy.paused}
                          </span>
                        </div>
                        <p className="mt-2 text-sm leading-relaxed text-ink">
                          {currentStep.speech[language]}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Live Auto-Notes Notebook */}
                  <div className="bg-paper-dots rounded-3xl border-2 border-ink/15 p-4 sm:p-5">
                    <div className="mb-2.5 flex items-center justify-between gap-2">
                      <p className="text-[11px] font-extrabold uppercase tracking-wider text-ink-muted">
                        {copy.notesTitle}
                      </p>
                      <span className="rounded-full border border-paper-line bg-paper-surface px-2 py-0.5 text-[10px] font-bold text-ink">
                        {stepIndex + 1} / {topic.steps.length}
                      </span>
                    </div>
                    <ul className="space-y-2 text-xs leading-relaxed text-ink sm:text-sm">
                      {topic.steps.slice(0, stepIndex + 1).map((s) => (
                        <li
                          key={s.id}
                          className={cn(
                            "rounded-xl border px-3 py-2 transition",
                            s.id === currentStep.id
                              ? "border-ink/30 bg-highlight/65 font-bold"
                              : "border-paper-line bg-paper-surface/90 font-medium"
                          )}
                        >
                          • {s.note[language]}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            </div>

            {/* Footer CTA */}
            <div className="flex flex-col gap-3 border-t border-paper-line bg-paper-surface px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <p className="text-xs font-medium text-ink-muted sm:text-sm">
                {isFinished ? copy.footerDone : copy.footerPlaying}
              </p>
              <button
                type="button"
                onClick={handlePickClass}
                className="inline-flex h-11 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-2xl bg-ink px-6 text-sm font-extrabold text-paper transition hover:bg-ink/90"
              >
                {copy.cta}
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function HeartBoardSvg({
  activeId,
  caption,
}: {
  activeId: string;
  caption: string;
}) {
  const isActive = (id: string) => activeId === id;
  const dimOpacity = (id: string) => (isActive(id) ? 1 : 0.28);

  return (
    <svg
      viewBox="0 0 380 224"
      className="mx-auto h-auto w-full max-w-lg"
      role="img"
      aria-label="Simplified human heart HB-pencil diagram"
    >
      <path
        d="M 158 70 V 44 M 170 68 V 44"
        stroke="#1A1A1A"
        strokeWidth={2}
        strokeLinecap="round"
        opacity={0.45}
      />
      <path
        d="M 202 68 C 206 34, 234 36, 234 64"
        fill="none"
        stroke="#1A1A1A"
        strokeWidth={2.2}
        strokeLinecap="round"
        opacity={0.45}
      />

      <motion.path
        d="M 140 96 C 134 72, 168 64, 187 82 V 114 H 142 C 134 109, 136 101, 140 96 Z"
        fill={isActive("right-atrium") ? "#FDE047" : "#FFFFFF"}
        stroke="#1A1A1A"
        strokeWidth={isActive("right-atrium") ? 2.8 : 1.8}
        strokeLinejoin="round"
        animate={{ opacity: dimOpacity("right-atrium") }}
        transition={{ duration: 0.35 }}
      />

      <motion.path
        d="M 142 120 H 187 V 184 C 162 174, 138 152, 142 120 Z"
        fill={isActive("right-ventricle") ? "#FDE047" : "#FFFFFF"}
        stroke="#1A1A1A"
        strokeWidth={isActive("right-ventricle") ? 2.8 : 1.8}
        strokeLinejoin="round"
        animate={{ opacity: dimOpacity("right-ventricle") }}
        transition={{ duration: 0.35 }}
      />

      <motion.path
        d="M 193 82 C 212 64, 246 72, 240 96 C 244 101, 246 109, 238 114 H 193 Z"
        fill="#FFFFFF"
        stroke="#1A1A1A"
        strokeWidth={1.8}
        strokeLinejoin="round"
        opacity={0.28}
      />

      <motion.path
        d="M 193 120 H 238 C 242 152, 218 174, 193 184 Z"
        fill={isActive("left-ventricle") ? "#FDE047" : "#FFFFFF"}
        stroke="#1A1A1A"
        strokeWidth={isActive("left-ventricle") ? 3.2 : 1.8}
        strokeLinejoin="round"
        animate={{ opacity: dimOpacity("left-ventricle") }}
        transition={{ duration: 0.35 }}
      />

      <line
        x1={190}
        y1={82}
        x2={190}
        y2={186}
        stroke="#1A1A1A"
        strokeWidth={2.2}
        strokeDasharray="4 3"
        opacity={0.6}
      />

      <g opacity={dimOpacity("right-atrium")}>
        <line
          x1={144}
          y1={92}
          x2={108}
          y2={78}
          stroke={isActive("right-atrium") ? "#2563EB" : "#1A1A1A"}
          strokeWidth={isActive("right-atrium") ? 2.2 : 1.2}
        />
        <circle cx={144} cy={92} r={3.2} fill="#2563EB" />
        <text
          x={102}
          y={81}
          textAnchor="end"
          fontSize={12}
          fontWeight={isActive("right-atrium") ? 700 : 500}
          fill="#1A1A1A"
        >
          Right Atrium
        </text>
      </g>

      <g opacity={dimOpacity("right-ventricle")}>
        <line
          x1={144}
          y1={152}
          x2={108}
          y2={162}
          stroke={isActive("right-ventricle") ? "#2563EB" : "#1A1A1A"}
          strokeWidth={isActive("right-ventricle") ? 2.2 : 1.2}
        />
        <circle cx={144} cy={152} r={3.2} fill="#2563EB" />
        <text
          x={102}
          y={165}
          textAnchor="end"
          fontSize={12}
          fontWeight={isActive("right-ventricle") ? 700 : 500}
          fill="#1A1A1A"
        >
          Right Ventricle
        </text>
      </g>

      <g opacity={0.32}>
        <line
          x1={236}
          y1={92}
          x2={272}
          y2={78}
          stroke="#1A1A1A"
          strokeWidth={1.2}
        />
        <text x={278} y={81} textAnchor="start" fontSize={12} fill="#1A1A1A">
          Left Atrium
        </text>
      </g>

      <g opacity={dimOpacity("left-ventricle")}>
        <line
          x1={236}
          y1={152}
          x2={272}
          y2={162}
          stroke={isActive("left-ventricle") ? "#2563EB" : "#1A1A1A"}
          strokeWidth={isActive("left-ventricle") ? 2.2 : 1.2}
        />
        <circle cx={236} cy={152} r={3.2} fill="#2563EB" />
        <text
          x={278}
          y={165}
          textAnchor="start"
          fontSize={12}
          fontWeight={isActive("left-ventricle") ? 700 : 500}
          fill="#1A1A1A"
        >
          Left Ventricle
        </text>
      </g>

      <text x={190} y={210} textAnchor="middle" fontSize={10.5} fill="#57534E">
        {caption}
      </text>
    </svg>
  );
}

function SupplyDemandSvg({
  activeId,
  equilibriumLabel,
}: {
  activeId: string;
  equilibriumLabel: string;
}) {
  const isActive = (id: string) => activeId === id;

  return (
    <svg
      viewBox="0 0 380 224"
      className="mx-auto h-auto w-full max-w-lg"
      role="img"
      aria-label="Supply and demand graph HB-pencil sketch"
    >
      <path
        d="M 68 30 V 188 H 316"
        fill="none"
        stroke="#1A1A1A"
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <text
        x={68}
        y={20}
        textAnchor="middle"
        fontSize={11.5}
        fontWeight={700}
        fill="#1A1A1A"
      >
        Price (P)
      </text>
      <text
        x={275}
        y={210}
        textAnchor="middle"
        fontSize={11.5}
        fontWeight={700}
        fill="#1A1A1A"
      >
        Quantity (Q)
      </text>

      {/* Demand Line (D): (98,50) to (268,170), midpoint (183,110) */}
      <motion.line
        x1={98}
        y1={50}
        x2={268}
        y2={170}
        stroke={isActive("demand") ? "#2563EB" : "#1A1A1A"}
        strokeWidth={isActive("demand") ? 3.5 : 2}
        strokeLinecap="round"
        animate={{
          opacity: isActive("demand") || isActive("equilibrium") ? 1 : 0.25,
        }}
        transition={{ duration: 0.35 }}
      />
      <text
        x={276}
        y={174}
        fontSize={12.5}
        fontWeight={700}
        fill={isActive("demand") ? "#2563EB" : "#1A1A1A"}
        opacity={isActive("demand") || isActive("equilibrium") ? 1 : 0.35}
      >
        D
      </text>

      {/* Supply Line (S): (98,170) to (268,50), midpoint (183,110) */}
      <motion.line
        x1={98}
        y1={170}
        x2={268}
        y2={50}
        stroke="#1A1A1A"
        strokeWidth={isActive("supply") ? 3.5 : 2}
        strokeLinecap="round"
        animate={{
          opacity: isActive("supply") || isActive("equilibrium") ? 1 : 0.25,
        }}
        transition={{ duration: 0.35 }}
      />
      <text
        x={276}
        y={54}
        fontSize={12.5}
        fontWeight={700}
        fill="#1A1A1A"
        opacity={isActive("supply") || isActive("equilibrium") ? 1 : 0.35}
      >
        S
      </text>

      {/* Equilibrium Point: exact intersection (183, 110) */}
      <motion.g
        animate={{ opacity: isActive("equilibrium") ? 1 : 0.22 }}
        transition={{ duration: 0.35 }}
      >
        <line
          x1={183}
          y1={110}
          x2={68}
          y2={110}
          stroke="#1A1A1A"
          strokeWidth={1.6}
          strokeDasharray="4 4"
        />
        <line
          x1={183}
          y1={110}
          x2={183}
          y2={188}
          stroke="#1A1A1A"
          strokeWidth={1.6}
          strokeDasharray="4 4"
        />
        <text
          x={58}
          y={114}
          textAnchor="end"
          fontSize={11.5}
          fontWeight={700}
          fill="#1A1A1A"
        >
          P*
        </text>
        <text
          x={183}
          y={206}
          textAnchor="middle"
          fontSize={11.5}
          fontWeight={700}
          fill="#1A1A1A"
        >
          Q*
        </text>
        <circle
          cx={183}
          cy={110}
          r={isActive("equilibrium") ? 8 : 5}
          fill="#FDE047"
          stroke="#1A1A1A"
          strokeWidth={2.2}
        />
        {isActive("equilibrium") && (
          <g>
            <line
              x1={191}
              y1={110}
              x2={216}
              y2={110}
              stroke="#2563EB"
              strokeWidth={1.8}
            />
            <rect
              x={216}
              y={97}
              width={92}
              height={26}
              rx={13}
              fill="#FDE047"
              stroke="#1A1A1A"
              strokeWidth={1.6}
            />
            <text
              x={262}
              y={114}
              textAnchor="middle"
              fontSize={11}
              fontWeight={700}
              fill="#1A1A1A"
            >
              {equilibriumLabel}
            </text>
          </g>
        )}
      </motion.g>
    </svg>
  );
}