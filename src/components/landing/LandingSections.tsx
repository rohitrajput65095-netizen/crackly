"use client";

import { type FormEvent, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Camera,
  Check,
  ChevronDown,
  FileText,
  Layers,
  RotateCw,
  ShieldCheck,
  Target,
} from "lucide-react";
import { CracklyLogo } from "@/components/branding/CracklyLogo";
import { cn } from "@/lib/utils";
import type { ClassBandId, LanguageMode } from "@/types/curriculum";

export type PlanId = "free" | "pro" | "max";
export type BillingCycle = "monthly" | "yearly";

export interface LandingSectionsProps {
  language: LanguageMode;
  onStartFree: () => void;
  onOpenScan: () => void;
  onPickBand: (bandId: ClassBandId) => void;
  onQuickTopic: (topic: string, classLevel: number, subject: string) => void;
  onSelectPlan: (planId: PlanId, billing: BillingCycle) => void;
}

interface StudentDoubtItem {
  subject: string;
  badgeColor: string;
  classLevel: number;
  text: Record<LanguageMode, string>;
  prompt: string;
}

const STUDENT_DOUBTS: StudentDoubtItem[] = [
  {
    subject: "Physics",
    badgeColor: "text-blue-700 bg-blue-50",
    classLevel: 10,
    text: {
      hinglish:
        "Convex lens me jab object 2F₁ ke peeche ho toh image ulta aur chhota kyun banta hai?",
      english:
        "Why does a convex lens form a real, inverted, diminished image when the object is beyond 2F₁?",
      hindi:
        "उत्तल लेंस में जब वस्तु 2F₁ से परे हो तो प्रतिबिंब वास्तविक, उल्टा और छोटा क्यों बनता है?",
    },
    prompt:
      "Draw an accurate ray diagram for a convex lens when the object is placed beyond 2F1, and explain image nature step by step.",
  },
  {
    subject: "Maths",
    badgeColor: "text-amber-800 bg-amber-50",
    classLevel: 12,
    text: {
      hinglish:
        "Parabola y² = 8x par tangents aur normals se PAQB square kaise prove karein aur shaded area kaise nikalein?",
      english:
        "How do we prove PAQB is a square for parabola y² = 8x and find the exact shaded area?",
      hindi:
        "परवलय y² = 8x पर स्पर्श रेखाओं और अभिलंबों से PAQB को वर्ग कैसे सिद्ध करें और छायांकित क्षेत्रफल निकालें?",
    },
    prompt:
      "Tangents PA, PB from P(-2,0) to y² = 8x and normals meeting at Q: prove PAQB is a square and find shaded area inside circumcircle but outside parabola.",
  },
  {
    subject: "Biology",
    badgeColor: "text-emerald-800 bg-emerald-50",
    classLevel: 11,
    text: {
      hinglish:
        "Loop of Henle aur Vasa Recta me Counter-Current Mechanism se urine 4× concentrate kaise hota hai?",
      english:
        "How do the Loop of Henle and Vasa Recta work together in the Counter-Current Mechanism?",
      hindi:
        "हेनले लूप और वासा रेक्टा मिलकर प्रति-धारा क्रियाविधि से मूत्र को 4 गुना सांद्र कैसे बनाते हैं?",
    },
    prompt:
      "Explain the Counter-Current Mechanism in Loop of Henle and Vasa Recta with exact osmolarity gradient (300 to 1200 mOsm/L).",
  },
  {
    subject: "Chemistry",
    badgeColor: "text-violet-800 bg-violet-50",
    classLevel: 12,
    text: {
      hinglish:
        "Aldol Condensation aur Cannizzaro Reaction me alpha-hydrogen ka exact difference kya hota hai?",
      english:
        "What is the exact role of alpha-hydrogen in distinguishing Aldol Condensation from Cannizzaro Reaction?",
      hindi:
        "एल्डोल संघनन और कैनिज़ारो अभिक्रिया में अल्फा-हाइड्रोजन की भूमिका क्या होती है?",
    },
    prompt:
      "Explain Aldol Condensation vs Cannizzaro Reaction with mechanism, alpha-hydrogen rule, and board exam questions.",
  },
  {
    subject: "Commerce",
    badgeColor: "text-orange-800 bg-orange-50",
    classLevel: 12,
    text: {
      hinglish:
        "Cash Flow Statement me Operating, Investing aur Financing activities ko bina confuse hue kaise alag karein?",
      english:
        "How do I separate Operating, Investing, and Financing activities cleanly in a Cash Flow Statement?",
      hindi:
        "कैश फ्लो स्टेटमेंट में ऑपरेटिंग, इन्वेस्टिंग और फाइनेंसिंग गतिविधियों को आसानी से कैसे पहचानें?",
    },
    prompt:
      "Explain Cash Flow Statement Operating, Investing, and Financing activities with a simple solved Class 12 example.",
  },
  {
    subject: "Class 10 Maths",
    badgeColor: "text-rose-800 bg-rose-50",
    classLevel: 10,
    text: {
      hinglish:
        "Trigonometry ke identities aur proofs bina ratta maare 5 minute me kaise yaad rakhein?",
      english:
        "How do I remember and prove Class 10 Trigonometry identities without mugging them up?",
      hindi:
        "कक्षा 10 त्रिकोणमिति की सर्वसमिकाओं को बिना रटे आसानी से कैसे सिद्ध करें?",
    },
    prompt:
      "Teach Class 10 Trigonometry identities and step-by-step proof tricks with board exam questions.",
  },
];

const SUBJECT_MARQUEE_ROW_1 = [
  { label: "Conic Sections", style: "highlighter-mark", subject: "Mathematics", cls: 12 },
  { label: "Ray Optics", style: "", subject: "Physics", cls: 10 },
  { label: "Human Physiology", style: "highlighter-mint", subject: "Biology", cls: 11 },
  { label: "Organic Chemistry", style: "", subject: "Chemistry", cls: 12 },
  { label: "Trigonometry", style: "highlighter-sky", subject: "Maths", cls: 10 },
  { label: "Macroeconomics", style: "", subject: "Economics", cls: 12 },
  { label: "Electrostatics", style: "highlighter-lavender", subject: "Physics", cls: 12 },
  { label: "Accountancy", style: "", subject: "Accountancy", cls: 12 },
];

const SUBJECT_MARQUEE_ROW_2 = [
  { label: "Quadratic Equations", style: "", subject: "Maths", cls: 10 },
  { label: "Genetics & DNA", style: "highlighter-sky", subject: "Biology", cls: 12 },
  { label: "Ohm's Law & Circuits", style: "", subject: "Science", cls: 10 },
  { label: "Definite Integration", style: "highlighter-mark", subject: "Mathematics", cls: 12 },
  { label: "Nationalism in India", style: "", subject: "Social Science", cls: 10 },
  { label: "Chemical Bonding", style: "highlighter-lavender", subject: "Chemistry", cls: 11 },
  { label: "Fractions & Geometry", style: "highlighter-mint", subject: "Maths", cls: 5 },
  { label: "English Grammar", style: "", subject: "English", cls: 8 },
];

const CLASS_CARDS: {
  id: ClassBandId;
  tagBg: string;
  tagLabel: Record<LanguageMode, string>;
  title: Record<LanguageMode, string>;
  desc: Record<LanguageMode, string>;
  subjects: string[];
}[] = [
  {
    id: "class-1-5",
    tagBg: "bg-[#FEF08A]",
    tagLabel: { hinglish: "Primary", english: "Primary", hindi: "प्राइमरी" },
    title: { hinglish: "Class 1–5", english: "Class 1–5", hindi: "कक्षा 1–5" },
    desc: {
      hinglish:
        "Visual kahaniyon, neat diagrams aur friendly voice ke saath strong basics.",
      english:
        "Visual stories, neat drawings, and gentle voice guidance that build early curiosity.",
      hindi:
        "रंगीन डायग्राम और सरल आवाज़ के साथ शुरुआती कॉन्सेप्ट्स की पक्की नींव।",
    },
    subjects: ["Maths", "EVS", "English", "Hindi"],
  },
  {
    id: "class-6-10",
    tagBg: "bg-[#D9F9E6]",
    tagLabel: {
      hinglish: "Middle & Boards",
      english: "Middle & Boards",
      hindi: "मिडिल व बोर्ड",
    },
    title: { hinglish: "Class 6–10", english: "Class 6–10", hindi: "कक्षा 6–10" },
    desc: {
      hinglish:
        "NCERT chapters, board-style diagrams, numericals aur Mistake Notebook practice.",
      english:
        "NCERT mastery, accurate ray & bio diagrams, solved numericals, and board prep.",
      hindi:
        "NCERT अध्याय, सटीक डायग्राम, न्यूमेरिकल हल और बोर्ड परीक्षा की पूरी तैयारी।",
    },
    subjects: ["Science", "Maths", "Social Science", "English"],
  },
  {
    id: "class-11-12",
    tagBg: "bg-[#DBEAFE]",
    tagLabel: {
      hinglish: "Boards + JEE / NEET",
      english: "Boards + JEE / NEET",
      hindi: "बोर्ड + JEE / NEET",
    },
    title: { hinglish: "Class 11–12", english: "Class 11–12", hindi: "कक्षा 11–12" },
    desc: {
      hinglish:
        "Science, Commerce aur Arts streams ke deep derivations, graphs aur entrance twists.",
      english:
        "Deep derivations, exact coordinate plots, and entrance twists across Science, Commerce & Arts.",
      hindi:
        "साइंस, कॉमर्स व आर्ट्स स्ट्रीम के गहरे कॉन्सेप्ट्स, ग्राफ और प्रवेश परीक्षा अभ्यास।",
    },
    subjects: ["Physics", "Maths / Bio", "Chemistry", "Commerce / Arts"],
  },
];

const COPY: Record<
  LanguageMode,
  {
    doubtsEyebrow: string;
    doubtsTitlePre: string;
    doubtsTitleEm: string;
    doubtsSub: string;
    doubtsInputPlaceholder: string;
    doubtsAskBtn: string;
    doubtsHint: string;
    toolsEyebrow: string;
    toolsTitlePre: string;
    toolsTitleEm: string;
    toolsSub: string;
    scanTitle: string;
    scanDesc: string;
    scanCta: string;
    mistakeTitle: string;
    mistakeDesc: string;
    flashTitle: string;
    flashDesc: string;
    flashHint: string;
    subjectsEyebrow: string;
    subjectsTitlePre: string;
    subjectsTitleEm: string;
    subjectsSub: string;
    pickClassCta: string;
    notesEyebrow: string;
    notesTitlePre: string;
    notesTitleEm: string;
    stickyNotes: { quote: string; sub: string; bg: string; tilt: string }[];
    pricingEyebrow: string;
    pricingTitlePre: string;
    pricingTitleEm: string;
    pricingSub: string;
    monthlyLabel: string;
    yearlyLabel: string;
    saveBadge: string;
    perMonth: string;
    billedYearly: (total: number) => string;
    popularBadge: string;
    plans: {
      id: PlanId;
      name: string;
      tagline: string;
      monthlyPrice: number;
      yearlyMonthlyPrice: number;
      cta: string;
      features: string[];
    }[];
    pricingFoot: string;
    faqEyebrow: string;
    faqTitlePre: string;
    faqTitleEm: string;
    faqs: { q: string; a: string }[];
    ctaTitlePre: string;
    ctaTitleEm: string;
    ctaSub: string;
    ctaPrimary: string;
    ctaSecondary: string;
    footerTagline: string;
    footerRights: string;
  }
> = {
  hinglish: {
    doubtsEyebrow: "Real classroom questions",
    doubtsTitlePre: "Students Crackly par",
    doubtsTitleEm: "kya laate hain",
    doubtsSub:
      "Kisi bhi doubt par click karo — seedha Aarav Sir ya Ananya Ma'am ka live smart notebook khul jayega.",
    doubtsInputPlaceholder: "Ya apna khud ka koi bhi doubt yahan likho...",
    doubtsAskBtn: "Samjhao",
    doubtsHint: "Kisi bhi line par tap karke direct classroom khol sakte ho",
    toolsEyebrow: "Built like a topper's desk",
    toolsTitlePre: "Scan, samjho, aur",
    toolsTitleEm: "exam-ready bano.",
    toolsSub:
      "Sirf answers read karne se marks nahi aate — Crackly ke 3 study tools har chapter ko yaad rakhte hain.",
    scanTitle: "Photo Scan Solver",
    scanDesc:
      "Book ka page ho ya copy ka handwritten doubt — photo khichte hi step-by-step visual board ready.",
    scanCta: "Scan Photo",
    mistakeTitle: "Auto Mistake Notebook",
    mistakeDesc:
      "Mid-lesson quiz me jo sawal galat hua, woh khud save ho jata hai taaki exam se pehle wahi revise ho.",
    flashTitle: "Flashcards & Revision PDF",
    flashDesc:
      "Har lesson ke formula flip-cards aur 1-3-7 day spaced revision sheet — neeche card tap karke flip karo.",
    flashHint: "Tap to flip",
    subjectsEyebrow: "Class 1 to 12 • All Boards",
    subjectsTitlePre: "Jo syllabus me hai,",
    subjectsTitleEm: "sab draw hoga.",
    subjectsSub:
      "CBSE, ICSE aur State Boards ke saare subjects — apni class chuno ya kisi bhi topic par click karo.",
    pickClassCta: "Class & subjects chuno",
    notesEyebrow: "Why students stay",
    notesTitlePre: "Woh moment jab tough topic",
    notesTitleEm: "achanak click kar jaye.",
    stickyNotes: [
      {
        quote:
          "\"Normal AI ek saath 40 line ka paragraph phenk deta hai. Crackly ek-ek step aur diagram draw karta hai, bilkul ghar ke tutor jaisa.\"",
        sub: "Step-by-step pacing, zero text dump",
        bg: "bg-[#FFFDF5]",
        tilt: "md:-rotate-2",
      },
      {
        quote:
          "\"Bio me Counter-Current aur Physics me Ray Diagrams pehli baar bina ratta maare samajh aaye — arrows ekdum textbook exact the.\"",
        sub: "Verified diagrams & crisp formulas",
        bg: "bg-[#FEF3C7]",
        tilt: "md:rotate-1",
      },
      {
        quote:
          "\"Jo questions galat hue woh Mistake Notebook me save ho gaye, aur exam se ek raat pehle 1-click Revision PDF ne bacha liya.\"",
        sub: "Auto Mistake Notebook + Revision PDF",
        bg: "bg-[#E2F8EB]",
        tilt: "md:-rotate-1",
      },
    ],
    pricingEyebrow: "Simple student pricing",
    pricingTitlePre: "Free shuru karo.",
    pricingTitleEm: "Zaroorat par upgrade karo.",
    pricingSub:
      "Ek mahine ki tuition fees se 10× sasta — bina kisi lock-in ya hidden charge ke.",
    monthlyLabel: "Monthly",
    yearlyLabel: "Yearly",
    saveBadge: "Save 20%",
    perMonth: "/mo",
    billedYearly: (total) => `₹${total.toLocaleString("en-IN")} billed yearly`,
    popularBadge: "Most Popular",
    plans: [
      {
        id: "free",
        name: "Free",
        tagline: "Daily doubts aur Crackly try karne ke liye perfect.",
        monthlyPrice: 0,
        yearlyMonthlyPrice: 0,
        cta: "Start Free",
        features: [
          "Class 1–12 saare subjects ka access",
          "Daily 5 interactive voice lessons",
          "Hinglish, English & हिंदी switch",
          "3 Photo Scans per day",
          "Quick Check quizzes",
        ],
      },
      {
        id: "pro",
        name: "Pro",
        tagline: "Regular school aur board exams (Class 6–12) ke liye best.",
        monthlyPrice: 199,
        yearlyMonthlyPrice: 159,
        cta: "Choose Pro",
        features: [
          "Unlimited step-by-step AI lessons",
          "Unlimited Photo Scan doubt solver",
          "Auto Mistake Notebook + Smart Retry",
          "Quick Flashcards & Formula Sheets",
          "Topper-Style Revision PDF downloads",
          "Personalized daily Study Timetable",
        ],
      },
      {
        id: "max",
        name: "Max",
        tagline: "Boards 95%+ aur JEE / NEET / CUET toppers ke liye.",
        monthlyPrice: 399,
        yearlyMonthlyPrice: 319,
        cta: "Unlock Max",
        features: [
          "Pro ke saare features included",
          "Full 25–30 min Deep Chapter Mode",
          "JEE, NEET & CUET entrance-level twists",
          "Unlimited Timed Mock Tests & Analytics",
          "Priority fast AI model + crisp voice",
          "Exam-week smart revision planner",
        ],
      },
    ],
    pricingFoot: "UPI & Cards supported • Cancel anytime • Zero hidden fees.",
    faqEyebrow: "FAQ",
    faqTitlePre: "Good questions,",
    faqTitleEm: "from students and parents.",
    faqs: [
      {
        q: "Kya Crackly CBSE, ICSE aur State Boards sabke liye kaam karta hai?",
        a: "Haan! Class 1 se 12 tak NCERT, CBSE, ICSE aur major State Boards ke saare subjects (Science, Maths, Commerce, Arts, SST, English, Hindi) covered hain.",
      },
      {
        q: "Kya phone par bina app install kiye bhi smooth chalega?",
        a: "Bilkul. Crackly mobile-first bana hai — phone browser me fast chalta hai aur Chrome se 'Install App' karke home screen par add kar sakte ho.",
      },
      {
        q: "Hinglish, English aur Hindi me voice kaise kaam karti hai?",
        a: "Top bar se kabhi bhi Hinglish, English ya हिंदी switch kar sakte ho. Aarav Sir aur Ananya Ma'am usi language me explain karenge aur notes bhi update honge.",
      },
      {
        q: "Photo Scan me kya handwritten copy ke sawal bhi samajh aate hain?",
        a: "Haan, printed textbook page ho ya saaf handwritten notebook question — Photo Scan text read karke seedha classroom board par step-by-step solve karta hai.",
      },
      {
        q: "Free plan me kitna padh sakte hain? Kya card dena zaroori hai?",
        a: "Bilkul nahi. Free plan bina kisi card ke shuru hota hai — daily lessons, voice tutor aur photo scan try karke pasand aaye tabhi Pro (₹199/mo) ya Max (₹399/mo) lena.",
      },
      {
        q: "Pro aur Max me main farq kya hai?",
        a: "Pro (₹199/mo) school aur board exams ke unlimited lessons, Mistake Notebook, Flashcards aur PDFs ke liye perfect hai. Max (₹399/mo) me JEE/NEET entrance depth, 25–30 min deep chapter mode aur unlimited timed mock tests milte hain.",
      },
    ],
    ctaTitlePre: "Ready",
    ctaTitleEm: "when you are.",
    ctaSub:
      "Apna sabse tough topic 5 minute me clear karo — bina credit card ke free shuru karo.",
    ctaPrimary: "Start Free Lesson",
    ctaSecondary: "Scan Book Photo",
    footerTagline:
      "India's warm, textbook-style AI teacher for Class 1–12 students.",
    footerRights: "Built for Indian students • Class 1–12",
  },
  english: {
    doubtsEyebrow: "Real classroom questions",
    doubtsTitlePre: "What students bring",
    doubtsTitleEm: "to Crackly",
    doubtsSub:
      "Click any question below to open a live, voice-guided smart notebook lesson immediately.",
    doubtsInputPlaceholder: "Or type your own question or chapter here...",
    doubtsAskBtn: "Explain",
    doubtsHint: "Click any line to try it live in the classroom",
    toolsEyebrow: "Built like a topper's desk",
    toolsTitlePre: "Scan, understand,",
    toolsTitleEm: "and remember.",
    toolsSub:
      "Reading long answers rarely boosts scores — Crackly's three study tools turn every lesson into exam memory.",
    scanTitle: "Photo Scan Solver",
    scanDesc:
      "Snap a printed NCERT page or handwritten notebook doubt to launch a step-by-step visual board.",
    scanCta: "Scan Photo",
    mistakeTitle: "Auto Mistake Notebook",
    mistakeDesc:
      "Every missed checkpoint question saves automatically so you revise your exact weak spots before exams.",
    flashTitle: "Flashcards & Revision PDF",
    flashDesc:
      "Chapter formula flip-cards and 1-3-7 day spaced revision sheets — tap the card below to flip it.",
    flashHint: "Tap to flip",
    subjectsEyebrow: "Class 1 to 12 • All Boards",
    subjectsTitlePre: "If it's in your syllabus,",
    subjectsTitleEm: "it can be drawn.",
    subjectsSub:
      "Covers CBSE, ICSE, and State Boards — pick your class band or tap any highlighted topic.",
    pickClassCta: "Pick class & subjects",
    notesEyebrow: "Why students stay",
    notesTitlePre: "People stay for the feeling",
    notesTitleEm: "of finally getting it.",
    stickyNotes: [
      {
        quote:
          "\"Generic AI dumps 40 lines at once. Crackly draws one step and diagram at a time — it genuinely feels like a patient teacher beside you.\"",
        sub: "Step-by-step pacing, zero text dump",
        bg: "bg-[#FFFDF5]",
        tilt: "md:-rotate-2",
      },
      {
        quote:
          "\"Counter-Current Mechanism in Bio and Convex Lens rays finally clicked without mugging up — every arrow matched NCERT.\"",
        sub: "Verified textbook diagrams & formulas",
        bg: "bg-[#FEF3C7]",
        tilt: "md:rotate-1",
      },
      {
        quote:
          "\"Wrong quiz answers land straight in my Mistake Notebook, and the 1-click Revision PDF saved me the night before boards.\"",
        sub: "Auto Mistake Notebook + Revision PDF",
        bg: "bg-[#E2F8EB]",
        tilt: "md:-rotate-1",
      },
    ],
    pricingEyebrow: "Simple student pricing",
    pricingTitlePre: "Start free.",
    pricingTitleEm: "Stay curious.",
    pricingSub:
      "A fraction of monthly tuition fees — transparent pricing with zero lock-in.",
    monthlyLabel: "Monthly",
    yearlyLabel: "Yearly",
    saveBadge: "Save 20%",
    perMonth: "/mo",
    billedYearly: (total) => `₹${total.toLocaleString("en-IN")} billed yearly`,
    popularBadge: "Most Popular",
    plans: [
      {
        id: "free",
        name: "Free",
        tagline: "Perfect for daily doubts and trying Crackly risk-free.",
        monthlyPrice: 0,
        yearlyMonthlyPrice: 0,
        cta: "Start Free",
        features: [
          "Access to all Class 1–12 subjects",
          "5 interactive voice lessons per day",
          "Hinglish, English & Hindi switching",
          "3 Photo Scans per day",
          "Quick Check quizzes",
        ],
      },
      {
        id: "pro",
        name: "Pro",
        tagline: "Best for daily school prep and Class 6–12 board exams.",
        monthlyPrice: 199,
        yearlyMonthlyPrice: 159,
        cta: "Choose Pro",
        features: [
          "Unlimited step-by-step AI lessons",
          "Unlimited Photo Scan doubt solver",
          "Auto Mistake Notebook + Smart Retry",
          "Quick Flashcards & Formula Sheets",
          "Topper-Style Revision PDF downloads",
          "Personalized daily Study Timetable",
        ],
      },
      {
        id: "max",
        name: "Max",
        tagline: "Built for 95%+ Board scorers and JEE / NEET / CUET prep.",
        monthlyPrice: 399,
        yearlyMonthlyPrice: 319,
        cta: "Unlock Max",
        features: [
          "Everything in Pro included",
          "Full 25–30 min Deep Chapter Mode",
          "JEE, NEET & CUET entrance-level twists",
          "Unlimited Timed Mock Tests & Analytics",
          "Priority fast AI model + crisp voice",
          "Exam-week smart revision planner",
        ],
      },
    ],
    pricingFoot: "UPI & Cards supported • Cancel anytime • Zero hidden fees.",
    faqEyebrow: "FAQ",
    faqTitlePre: "Good questions,",
    faqTitleEm: "from students and parents.",
    faqs: [
      {
        q: "Does Crackly cover CBSE, ICSE, and State Boards?",
        a: "Yes. Crackly supports Class 1–12 across NCERT, CBSE, ICSE, and major State Boards covering Science, Maths, Commerce, Arts, SST, and Languages.",
      },
      {
        q: "Does it work smoothly on mobile phones?",
        a: "Yes! Crackly is designed mobile-first so it loads fast on any Android or iOS browser, and you can install it directly to your home screen as an app.",
      },
      {
        q: "Can I switch between Hinglish, English, and Hindi?",
        a: "Anytime from the top bar. Both the board explanations and Aarav Sir / Ananya Ma'am's voice adapt to your selected language.",
      },
      {
        q: "Can Photo Scan read handwritten notebook questions?",
        a: "Yes — clean handwritten doubts as well as printed textbook pages work with Photo Scan and open straight into a guided solution.",
      },
      {
        q: "Do I need a card to try the Free plan?",
        a: "No card needed. Start free with daily lessons, voice tutoring, and Photo Scan, and upgrade to Pro (₹199/mo) or Max (₹399/mo) whenever you want unlimited access.",
      },
      {
        q: "What is the difference between Pro and Max?",
        a: "Pro (₹199/mo) unlocks unlimited school/board lessons, Mistake Notebook, Flashcards, and PDFs. Max (₹399/mo) adds full 25–30 min deep chapter sessions, JEE/NEET/CUET depth, and unlimited timed mock tests.",
      },
    ],
    ctaTitlePre: "Ready",
    ctaTitleEm: "when you are.",
    ctaSub:
      "Crack your toughest topic in 5 minutes — start free without a credit card.",
    ctaPrimary: "Start Free Lesson",
    ctaSecondary: "Scan Book Photo",
    footerTagline:
      "Warm, interactive textbook-style AI teacher for Class 1–12 students.",
    footerRights: "Built for students • Class 1–12",
  },
  hindi: {
    doubtsEyebrow: "असली कक्षा के सवाल",
    doubtsTitlePre: "छात्र Crackly पर",
    doubtsTitleEm: "क्या लेकर आते हैं",
    doubtsSub:
      "नीचे किसी भी सवाल पर क्लिक करें — तुरंत आरव सर या अनन्या मैम का लाइव स्मार्ट बोर्ड खुल जाएगा।",
    doubtsInputPlaceholder: "या अपना खुद का कोई भी सवाल यहाँ लिखें...",
    doubtsAskBtn: "समझाएँ",
    doubtsHint: "किसी भी पंक्ति पर टैप करके सीधे क्लासरूम खोलें",
    toolsEyebrow: "टॉपर की डेस्क जैसा अनुभव",
    toolsTitlePre: "स्कैन करें, समझें, और",
    toolsTitleEm: "हमेशा याद रखें।",
    toolsSub:
      "सिर्फ लंबे उत्तर पढ़ने से नंबर नहीं बढ़ते — Crackly के 3 स्मार्ट टूल्स हर अध्याय को पक्का बनाते हैं।",
    scanTitle: "फोटो स्कैन सॉल्वर",
    scanDesc:
      "किताब का पेज हो या कॉपी में हाथ से लिखा सवाल — फोटो खींचते ही स्टेप-बाय-स्टेप बोर्ड तैयार।",
    scanCta: "फोटो स्कैन",
    mistakeTitle: "ऑटो मिस्टेक नोटबुक",
    mistakeDesc:
      "क्विज़ में जो सवाल गलत हो, वह खुद सेव होता है ताकि परीक्षा से पहले वही कमज़ोर हिस्से रिवाइज़ हों।",
    flashTitle: "फ्लैशकार्ड्स व रिवीजन PDF",
    flashDesc:
      "अध्याय के मुख्य सूत्र फ्लिप-कार्ड्स में और 1-3-7 दिन का रिवीजन PDF — नीचे कार्ड पर टैप करके देखें।",
    flashHint: "पलटें",
    subjectsEyebrow: "कक्षा 1 से 12 • सभी बोर्ड",
    subjectsTitlePre: "जो सिलेबस में है,",
    subjectsTitleEm: "सब ड्रॉ होगा।",
    subjectsSub:
      "CBSE, ICSE और राज्य बोर्ड के सभी मुख्य विषय — अपनी कक्षा चुनें या किसी भी टॉपिक पर टैप करें।",
    pickClassCta: "कक्षा व विषय चुनें",
    notesEyebrow: "छात्र क्यों पसंद करते हैं",
    notesTitlePre: "वह पल जब कठिन विषय",
    notesTitleEm: "अचानक आसान लग जाए।",
    stickyNotes: [
      {
        quote:
          "\"आम AI एक साथ 40 लाइन का टेक्स्ट दे देता है। Crackly एक-एक स्टेप और डायग्राम बनाकर समझाता है, बिल्कुल असली टीचर की तरह।\"",
        sub: "स्टेप-बाय-स्टेप गति, कोई टेक्स्ट ढेर नहीं",
        bg: "bg-[#FFFDF5]",
        tilt: "md:-rotate-2",
      },
      {
        quote:
          "\"बायोलॉजी की प्रति-धारा क्रियाविधि और उत्तल लेंस के किरण आरेख पहली बार बिना रटे समझ आए — हर तीर बिल्कुल NCERT जैसा था।\"",
        sub: "सटीक डायग्राम और साफ सूत्र",
        bg: "bg-[#FEF3C7]",
        tilt: "md:rotate-1",
      },
      {
        quote:
          "\"जो सवाल गलत हुए वे मिस्टेक नोटबुक में सेव हो गए, और परीक्षा से एक रात पहले 1-क्लिक रिवीजन PDF ने पूरा सिलेबस बचा लिया।\"",
        sub: "ऑटो मिस्टेक नोटबुक + रिवीजन PDF",
        bg: "bg-[#E2F8EB]",
        tilt: "md:-rotate-1",
      },
    ],
    pricingEyebrow: "सरल छात्र प्लान",
    pricingTitlePre: "फ्री शुरू करें।",
    pricingTitleEm: "ज़रूरत पर अपग्रेड करें।",
    pricingSub:
      "महीने की ट्यूशन फीस से कई गुना सस्ता — बिना किसी छिपे शुल्क के।",
    monthlyLabel: "मासिक",
    yearlyLabel: "वार्षिक",
    saveBadge: "20% बचत",
    perMonth: "/माह",
    billedYearly: (total) => `₹${total.toLocaleString("en-IN")} वार्षिक बिलिंग`,
    popularBadge: "सबसे लोकप्रिय",
    plans: [
      {
        id: "free",
        name: "Free",
        tagline: "रोज़ के डाउट्स और Crackly आज़माने के लिए बढ़िया।",
        monthlyPrice: 0,
        yearlyMonthlyPrice: 0,
        cta: "फ्री शुरू करें",
        features: [
          "कक्षा 1–12 सभी विषयों का एक्सेस",
          "रोज़ 5 इंटरैक्टिव वॉइस लेसन",
          "हिंदी, Hinglish और English विकल्प",
          "रोज़ 3 फोटो स्कैन",
          "क्विक चेक क्विज़",
        ],
      },
      {
        id: "pro",
        name: "Pro",
        tagline: "रोज़ की स्कूल और बोर्ड परीक्षा तैयारी के लिए सबसे बढ़िया।",
        monthlyPrice: 199,
        yearlyMonthlyPrice: 159,
        cta: "Pro चुनें",
        features: [
          "अनलिमिटेड स्टेप-बाय-स्टेप AI लेसन",
          "अनलिमिटेड फोटो स्कैन डाउट सॉल्वर",
          "ऑटो मिस्टेक नोटबुक + स्मार्ट प्रैक्टिस",
          "क्विक फ्लैशकार्ड्स और फॉर्मूला शीट",
          "टॉपर-स्टाइल रिवीजन PDF डाउनलोड",
          "पर्सनल डेली स्टडी टाइमटेबल",
        ],
      },
      {
        id: "max",
        name: "Max",
        tagline: "बोर्ड 95%+ और JEE / NEET / CUET तैयारी के लिए।",
        monthlyPrice: 399,
        yearlyMonthlyPrice: 319,
        cta: "Max अनलॉक करें",
        features: [
          "Pro के सभी फीचर्स शामिल",
          "25–30 मिनट फुल डीप चैप्टर मोड",
          "JEE, NEET और CUET स्तर के कठिन प्रश्न",
          "अनलिमिटेड टाइम्ड मॉक टेस्ट और एनालिटिक्स",
          "प्रायोरिटी फास्ट AI मॉडल + स्पष्ट आवाज़",
          "एग्ज़ाम-वीक स्मार्ट रिवीजन प्लानर",
        ],
      },
    ],
    pricingFoot:
      "UPI और कार्ड स्वीकार्य • कभी भी कैंसल करें • कोई छिपा शुल्क नहीं।",
    faqEyebrow: "सवाल-जवाब",
    faqTitlePre: "अच्छे सवाल,",
    faqTitleEm: "छात्रों और अभिभावकों की ओर से।",
    faqs: [
      {
        q: "क्या Crackly CBSE, ICSE और राज्य बोर्ड सभी के लिए उपयोगी है?",
        a: "जी हाँ! कक्षा 1 से 12 तक NCERT, CBSE, ICSE और राज्य बोर्ड के सभी मुख्य विषय उपलब्ध हैं।",
      },
      {
        q: "क्या यह मोबाइल फोन पर आसानी से चलता है?",
        a: "बिल्कुल। यह मोबाइल-फर्स्ट डिज़ाइन है और आप इसे Chrome से अपने होम स्क्रीन पर ऐप की तरह इंस्टॉल भी कर सकते हैं।",
      },
      {
        q: "क्या मैं कभी भी हिंदी, Hinglish या English बदल सकता हूँ?",
        a: "हाँ, ऊपर के बार से एक टैप में भाषा बदलते ही बोर्ड के नोट्स और टीचर की आवाज़ दोनों बदल जाते हैं।",
      },
      {
        q: "क्या फोटो स्कैन हाथ से लिखे सवाल भी पढ़ लेता है?",
        a: "हाँ, छपी हुई किताब हो या साफ लिखा हुआ नोटबुक प्रश्न — फोटो स्कैन उसे पढ़कर क्लासरूम बोर्ड पर हल करता है।",
      },
      {
        q: "क्या फ्री प्लान के लिए कार्ड देना ज़रूरी है?",
        a: "बिल्कुल नहीं। बिना किसी कार्ड के फ्री शुरू करें और पसंद आने पर ही Pro (₹199/माह) या Max (₹399/माह) चुनें।",
      },
      {
        q: "Pro और Max में क्या अंतर है?",
        a: "Pro (₹199/माह) स्कूल और बोर्ड की अनलिमिटेड तैयारी व PDF के लिए है, जबकि Max (₹399/माह) में 25–30 मिनट फुल चैप्टर मोड, JEE/NEET स्तर के प्रश्न और अनलिमिटेड मॉक टेस्ट मिलते हैं।",
      },
    ],
    ctaTitlePre: "जब आप तैयार हों,",
    ctaTitleEm: "शुरू करें।",
    ctaSub:
      "आज का सबसे कठिन टॉपिक 5 मिनट में समझें — बिना कार्ड के फ्री शुरू करें।",
    ctaPrimary: "फ्री लेसन शुरू करें",
    ctaSecondary: "फोटो स्कैन करें",
    footerTagline: "कक्षा 1–12 के छात्रों के लिए सरल व सटीक AI टीचर।",
    footerRights: "भारतीय छात्रों के लिए • कक्षा 1–12",
  },
};

export function LandingSections({
  language,
  onStartFree,
  onOpenScan,
  onPickBand,
  onQuickTopic,
  onSelectPlan,
}: LandingSectionsProps) {
  const [customDoubt, setCustomDoubt] = useState("");
  const [billing, setBilling] = useState<BillingCycle>("monthly");
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [flashFlipped, setFlashFlipped] = useState(false);

  const copy = COPY[language];

  const handleCustomDoubtSubmit = (e: FormEvent) => {
    e.preventDefault();
    const clean = customDoubt.trim();
    if (!clean) return;
    onQuickTopic(clean, 10, "General");
  };

  return (
    <div className="w-full">
      {/* ================================================================
          SECTION 1: REAL STUDENT DOUBTS PAPER SHEET
      ================================================================ */}
      <section className="mx-auto w-full max-w-[920px] px-4 py-14 sm:px-8 sm:py-22">
        <div className="mx-auto max-w-xl text-center">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-ink-muted">
            {copy.doubtsEyebrow}
          </p>
          <h2 className="mt-2.5 font-serif text-3xl leading-[1.12] tracking-tight text-ink sm:text-5xl">
            {copy.doubtsTitlePre}{" "}
            <span className="highlighter-mark italic">{copy.doubtsTitleEm}</span>
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-ink-muted sm:text-base">
            {copy.doubtsSub}
          </p>
        </div>

        {/* Tactile Ruled Paper Sheet */}
        <div className="shadow-notebook mt-9 overflow-hidden rounded-[26px] bg-paper-surface">
          <div className="divide-y divide-paper-line/80">
            {STUDENT_DOUBTS.map((item) => (
              <button
                key={item.subject}
                type="button"
                onClick={() =>
                  onQuickTopic(item.prompt, item.classLevel, item.subject)
                }
                className="group flex w-full flex-col gap-1.5 px-5 py-4 text-left transition hover:bg-[#FAF5EB]/70 sm:flex-row sm:items-center sm:gap-5 sm:px-7"
              >
                <span
                  className={cn(
                    "inline-flex w-fit shrink-0 items-center rounded-md px-2.5 py-0.5 text-[11px] font-bold sm:w-28 sm:justify-center",
                    item.badgeColor
                  )}
                >
                  {item.subject}
                </span>
                <span className="flex-1 text-sm font-medium leading-snug text-ink group-hover:text-ink">
                  {item.text[language]}
                </span>
                <ArrowUpRight className="hidden h-4 w-4 shrink-0 text-ink-muted/60 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-ink sm:block" />
              </button>
            ))}
          </div>

          {/* Inline Custom Doubt Prompt at Bottom of Paper Sheet */}
          <form
            onSubmit={handleCustomDoubtSubmit}
            className="flex items-center gap-2 border-t border-paper-line bg-[#FBF7EE] px-4 py-3 sm:px-6"
          >
            <input
              type="text"
              value={customDoubt}
              onChange={(e) => setCustomDoubt(e.target.value)}
              placeholder={copy.doubtsInputPlaceholder}
              className="h-10 min-w-0 flex-1 bg-transparent px-2 text-xs text-ink placeholder:text-ink-muted/70 focus:outline-none sm:text-sm"
            />
            <button
              type="submit"
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-ink px-4 text-xs font-semibold text-paper transition hover:bg-ink/90"
            >
              <span>{copy.doubtsAskBtn}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </form>
        </div>

        <p className="mt-4 text-center text-xs text-ink-muted">
          {copy.doubtsHint}
        </p>
      </section>

      {/* ================================================================
          SECTION 2: 3 PAPER-PINNED STUDY CARDS (#features)
      ================================================================ */}
      <section
        id="features"
        className="mx-auto w-full max-w-[1080px] scroll-mt-24 px-4 py-12 sm:px-8 sm:py-20"
      >
        <div className="mx-auto max-w-xl text-center">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-ink-muted">
            {copy.toolsEyebrow}
          </p>
          <h2 className="mt-2.5 font-serif text-3xl leading-[1.12] tracking-tight text-ink sm:text-5xl">
            {copy.toolsTitlePre}{" "}
            <span className="italic">{copy.toolsTitleEm}</span>
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-ink-muted sm:text-base">
            {copy.toolsSub}
          </p>
        </div>

        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {/* Card 1: Photo Scan */}
          <div className="shadow-soft relative flex flex-col justify-between rounded-[24px] border border-paper-line bg-paper-surface p-6 pt-7">
            {/* Subtle top paper tab */}
            <span
              aria-hidden="true"
              className="absolute -top-2 left-1/2 h-3.5 w-14 -translate-x-1/2 rounded-sm bg-[#FEF08A]/90 ring-1 ring-amber-300/50"
            />
            <div>
              <div className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-[#FAF5EB] text-accent ring-1 ring-paper-line">
                <Camera className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-lg font-bold tracking-tight text-ink">
                {copy.scanTitle}
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-ink-muted sm:text-sm">
                {copy.scanDesc}
              </p>
            </div>

            <div className="mt-6 rounded-2xl border border-dashed border-ink/20 bg-[#FAF5EB]/80 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-semibold text-ink">
                  x² − 5x + 6 = 0
                </span>
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                  OCR Ready
                </span>
              </div>
              <button
                type="button"
                onClick={onOpenScan}
                className="mt-3 inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-full bg-ink text-xs font-semibold text-paper transition hover:bg-ink/90"
              >
                <Camera className="h-3.5 w-3.5" />
                <span>{copy.scanCta}</span>
              </button>
            </div>
          </div>

          {/* Card 2: Auto Mistake Notebook */}
          <div className="shadow-soft relative flex flex-col justify-between rounded-[24px] border border-paper-line bg-paper-surface p-6 pt-7">
            <span
              aria-hidden="true"
              className="absolute -top-2 left-1/2 h-3.5 w-14 -translate-x-1/2 rounded-sm bg-[#D9F9E6]/95 ring-1 ring-emerald-300/50"
            />
            <div>
              <div className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 ring-1 ring-rose-200/70">
                <Target className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-lg font-bold tracking-tight text-ink">
                {copy.mistakeTitle}
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-ink-muted sm:text-sm">
                {copy.mistakeDesc}
              </p>
            </div>

            <div className="mt-6 rounded-2xl border border-paper-line bg-[#FAF5EB]/80 p-3.5">
              <div className="flex items-center justify-between text-[10px] font-bold">
                <span className="rounded-full bg-rose-100 px-2 py-0.5 text-rose-800">
                  Saved from Quiz
                </span>
                <span className="text-ink-muted">Bio • Ch 19</span>
              </div>
              <p className="mt-2 text-xs font-semibold text-ink">
                Water-impermeable limb of Loop of Henle?
              </p>
              <p className="mt-1.5 text-[11px] font-semibold text-emerald-700">
                ✓ Ascending limb (NaCl only)
              </p>
            </div>
          </div>

          {/* Card 3: Interactive Flip Flashcard + Revision PDF */}
          <div className="shadow-soft relative flex flex-col justify-between rounded-[24px] border border-paper-line bg-paper-surface p-6 pt-7">
            <span
              aria-hidden="true"
              className="absolute -top-2 left-1/2 h-3.5 w-14 -translate-x-1/2 rounded-sm bg-[#DBEAFE]/95 ring-1 ring-blue-300/50"
            />
            <div>
              <div className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-blue-50 text-accent ring-1 ring-blue-200/70">
                <Layers className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-lg font-bold tracking-tight text-ink">
                {copy.flashTitle}
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-ink-muted sm:text-sm">
                {copy.flashDesc}
              </p>
            </div>

            <div className="mt-6 space-y-2">
              <button
                type="button"
                onClick={() => setFlashFlipped((prev) => !prev)}
                className={cn(
                  "block w-full rounded-2xl border p-3.5 text-left transition",
                  flashFlipped
                    ? "border-ink bg-ink text-paper"
                    : "border-paper-line bg-[#FAF5EB] text-ink hover:border-ink/30"
                )}
              >
                <div className="flex items-center justify-between text-[10px] font-semibold">
                  <span
                    className={
                      flashFlipped ? "text-highlight" : "text-ink-muted"
                    }
                  >
                    {flashFlipped ? "Formula Answer" : "Class 12 Calculus"}
                  </span>
                  <span className="inline-flex items-center gap-1 opacity-75">
                    <RotateCw className="h-3 w-3" />
                    {copy.flashHint}
                  </span>
                </div>
                <p className="mt-1.5 font-mono text-xs font-bold">
                  {flashFlipped
                    ? "∫ cos(x) dx = sin(x) + C"
                    : "Integral of cos(x) dx = ?"}
                </p>
              </button>

              <div className="flex items-center justify-between rounded-xl border border-paper-line bg-paper px-3 py-2 text-[11px] font-medium text-ink-muted">
                <span className="inline-flex items-center gap-1.5 text-ink">
                  <FileText className="h-3.5 w-3.5 text-emerald-700" />
                  Revision PDF
                </span>
                <span>☐ Day 1 · ☐ Day 3 · ☐ Day 7</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================
          SECTION 3: GIANT EDITORIAL SUBJECT STRIP + CLASS CARDS (#subjects)
      ================================================================ */}
      <section id="subjects" className="w-full scroll-mt-24 py-14 sm:py-22">
        <div className="mx-auto max-w-xl px-4 text-center sm:px-8">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-ink-muted">
            {copy.subjectsEyebrow}
          </p>
          <h2 className="mt-2.5 font-serif text-3xl leading-[1.12] tracking-tight text-ink sm:text-5xl">
            {copy.subjectsTitlePre}{" "}
            <span className="italic">{copy.subjectsTitleEm}</span>
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-ink-muted sm:text-base">
            {copy.subjectsSub}
          </p>
        </div>

        {/* Full-Bleed Editorial Highlighted Subject Marquee (2 gentle rows) */}
        <div className="mt-10 space-y-4 overflow-hidden py-2">
          <div className="animate-crackly-marquee items-center gap-4">
            {[...SUBJECT_MARQUEE_ROW_1, ...SUBJECT_MARQUEE_ROW_1].map(
              (item, idx) => (
                <button
                  key={`r1-${item.label}-${idx}`}
                  type="button"
                  onClick={() =>
                    onQuickTopic(
                      `Teach ${item.label} for Class ${item.cls} with neat diagrams and exam tips.`,
                      item.cls,
                      item.subject
                    )
                  }
                  className="mx-2 inline-flex items-center gap-4 whitespace-nowrap font-serif text-2xl text-ink transition hover:opacity-75 sm:text-4xl"
                >
                  <span className={cn(item.style && `${item.style} px-2 py-0.5`)}>
                    {item.label}
                  </span>
                  <span className="text-base text-ink/25">·</span>
                </button>
              )
            )}
          </div>

          <div
            className="animate-crackly-marquee items-center gap-4"
            style={{ animationDuration: "40s", animationDirection: "reverse" }}
          >
            {[...SUBJECT_MARQUEE_ROW_2, ...SUBJECT_MARQUEE_ROW_2].map(
              (item, idx) => (
                <button
                  key={`r2-${item.label}-${idx}`}
                  type="button"
                  onClick={() =>
                    onQuickTopic(
                      `Teach ${item.label} for Class ${item.cls} with neat diagrams and exam tips.`,
                      item.cls,
                      item.subject
                    )
                  }
                  className="mx-2 inline-flex items-center gap-4 whitespace-nowrap font-serif text-2xl text-ink/85 transition hover:text-ink sm:text-4xl"
                >
                  <span className={cn(item.style && `${item.style} px-2 py-0.5`)}>
                    {item.label}
                  </span>
                  <span className="text-base text-ink/25">·</span>
                </button>
              )
            )}
          </div>
        </div>

        {/* Clean 3 Pastel-Tagged Class Selector Cards */}
        <div className="mx-auto mt-12 grid max-w-[1080px] gap-5 px-4 sm:px-8 md:grid-cols-3">
          {CLASS_CARDS.map((card) => (
            <button
              key={card.id}
              type="button"
              onClick={() => onPickBand(card.id)}
              className="shadow-soft group flex flex-col justify-between rounded-[24px] border border-paper-line bg-paper-surface p-6 text-left transition hover:-translate-y-1 hover:border-ink/25"
            >
              <div>
                <span
                  className={cn(
                    "inline-block rounded-md px-2.5 py-0.5 text-[11px] font-bold text-ink",
                    card.tagBg
                  )}
                >
                  {card.tagLabel[language]}
                </span>
                <h3 className="mt-3 font-serif text-3xl text-ink">
                  {card.title[language]}
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-ink-muted sm:text-sm">
                  {card.desc[language]}
                </p>
              </div>

              <div className="mt-5 border-t border-paper-line/80 pt-4">
                <div className="flex flex-wrap gap-1.5">
                  {card.subjects.map((s) => (
                    <span
                      key={s}
                      className="rounded-full bg-[#FAF5EB] px-2.5 py-0.5 text-[11px] font-medium text-ink-muted"
                    >
                      {s}
                    </span>
                  ))}
                </div>
                <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-ink transition group-hover:text-accent">
                  <span>{copy.pickClassCta}</span>
                  <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
                </span>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* ================================================================
          SECTION 4: FULL-BLEED DEEP INK BAND WITH TILTED STICKY NOTES
      ================================================================ */}
      <section className="my-6 w-full bg-[#171614] py-16 text-paper sm:py-24">
        <div className="mx-auto max-w-[1080px] px-4 sm:px-8">
          <div className="mx-auto max-w-xl text-center">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#FDE047]">
              {copy.notesEyebrow}
            </p>
            <h2 className="mt-2.5 font-serif text-3xl leading-[1.12] tracking-tight text-paper sm:text-5xl">
              {copy.notesTitlePre}{" "}
              <span className="italic text-[#FEF08A]">{copy.notesTitleEm}</span>
            </h2>
          </div>

          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {copy.stickyNotes.map((note) => (
              <div
                key={note.sub}
                className={cn(
                  "flex flex-col justify-between rounded-2xl p-6 text-ink shadow-xl transition hover:rotate-0",
                  note.bg,
                  note.tilt
                )}
              >
                <p className="font-serif text-xl leading-snug text-ink sm:text-[22px]">
                  {note.quote}
                </p>
                <p className="mt-6 border-t border-ink/10 pt-3 text-xs font-semibold text-ink-muted">
                  {note.sub}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ================================================================
          SECTION 5: OPEN-SPREAD PRICING (#pricing) — ₹0 / ₹199 / ₹399
      ================================================================ */}
      <section
        id="pricing"
        className="mx-auto w-full max-w-[1080px] scroll-mt-24 px-4 py-16 sm:px-8 sm:py-24"
      >
        <div className="mx-auto max-w-xl text-center">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-ink-muted">
            {copy.pricingEyebrow}
          </p>
          <h2 className="mt-2.5 font-serif text-3xl leading-[1.12] tracking-tight text-ink sm:text-5xl">
            {copy.pricingTitlePre}{" "}
            <span className="highlighter-mark italic">
              {copy.pricingTitleEm}
            </span>
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-ink-muted sm:text-base">
            {copy.pricingSub}
          </p>

          {/* Warm Billing Pill */}
          <div className="mt-6 inline-flex items-center rounded-full border border-paper-line bg-paper-surface p-1 shadow-2xs">
            <button
              type="button"
              onClick={() => setBilling("monthly")}
              className={cn(
                "rounded-full px-4 py-1.5 text-xs font-semibold transition",
                billing === "monthly"
                  ? "bg-ink text-paper"
                  : "text-ink-muted hover:text-ink"
              )}
            >
              {copy.monthlyLabel}
            </button>
            <button
              type="button"
              onClick={() => setBilling("yearly")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition",
                billing === "yearly"
                  ? "bg-ink text-paper"
                  : "text-ink-muted hover:text-ink"
              )}
            >
              <span>{copy.yearlyLabel}</span>
              <span className="rounded-full bg-[#FEF08A] px-2 py-0.5 text-[10px] font-bold text-ink">
                {copy.saveBadge}
              </span>
            </button>
          </div>
        </div>

        {/* 3 Tactile Pricing Cards */}
        <div className="mt-10 grid gap-5 lg:grid-cols-3 lg:items-stretch">
          {copy.plans.map((plan) => {
            const isPro = plan.id === "pro";
            const isMax = plan.id === "max";
            const displayPrice =
              billing === "monthly" ? plan.monthlyPrice : plan.yearlyMonthlyPrice;
            const yearlyTotal = plan.yearlyMonthlyPrice * 12;

            return (
              <div
                key={plan.id}
                className={cn(
                  "relative flex flex-col justify-between rounded-[26px] p-6 transition sm:p-7",
                  isMax
                    ? "shadow-notebook bg-[#171614] text-paper"
                    : isPro
                      ? "shadow-notebook bg-paper-surface ring-2 ring-ink"
                      : "shadow-soft border border-paper-line bg-paper-surface"
                )}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3
                      className={cn(
                        "font-serif text-3xl",
                        isMax ? "text-paper" : "text-ink"
                      )}
                    >
                      {plan.name}
                    </h3>
                    {isPro && (
                      <span className="rounded-full bg-[#FEF08A] px-2.5 py-0.5 text-[11px] font-bold text-ink">
                        {copy.popularBadge}
                      </span>
                    )}
                    {isMax && (
                      <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#FEF08A]">
                        JEE / NEET
                      </span>
                    )}
                  </div>

                  <p
                    className={cn(
                      "mt-2 text-xs leading-relaxed sm:text-sm",
                      isMax ? "text-paper/70" : "text-ink-muted"
                    )}
                  >
                    {plan.tagline}
                  </p>

                  <div className="mt-6 flex items-baseline gap-1">
                    <span
                      className={cn(
                        "text-4xl font-bold tracking-tight",
                        isMax ? "text-paper" : "text-ink"
                      )}
                    >
                      ₹{displayPrice}
                    </span>
                    {displayPrice > 0 && (
                      <span
                        className={cn(
                          "text-sm font-medium",
                          isMax ? "text-paper/60" : "text-ink-muted"
                        )}
                      >
                        {copy.perMonth}
                      </span>
                    )}
                  </div>

                  <p className="mt-1.5 min-h-4 text-xs font-medium">
                    {displayPrice > 0 && billing === "yearly" ? (
                      <span
                        className={
                          isMax ? "text-[#FEF08A]" : "text-emerald-700"
                        }
                      >
                        {copy.billedYearly(yearlyTotal)}
                      </span>
                    ) : displayPrice === 0 ? (
                      <span className="text-ink-muted">
                        Free forever starter
                      </span>
                    ) : (
                      <span
                        className={isMax ? "text-paper/50" : "text-ink-muted"}
                      >
                        Cancel anytime
                      </span>
                    )}
                  </p>

                  <ul
                    className={cn(
                      "mt-6 space-y-2.5 border-t pt-6 text-sm",
                      isMax
                        ? "border-white/10 text-paper/85"
                        : "border-paper-line text-ink"
                    )}
                  >
                    {plan.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2.5">
                        <Check
                          className={cn(
                            "mt-0.5 h-4 w-4 shrink-0",
                            isMax
                              ? "text-[#FEF08A]"
                              : isPro
                                ? "text-ink"
                                : "text-emerald-600"
                          )}
                        />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => onSelectPlan(plan.id, billing)}
                  className={cn(
                    "mt-8 inline-flex h-11 w-full items-center justify-center gap-2 rounded-full text-sm font-semibold transition",
                    isMax
                      ? "bg-[#FEF08A] text-ink hover:bg-[#FDE047]"
                      : isPro
                        ? "bg-ink text-paper hover:bg-ink/90"
                        : "bg-[#FAF5EB] text-ink ring-1 ring-paper-line hover:bg-ink hover:text-paper"
                  )}
                >
                  <span>{plan.cta}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            );
          })}
        </div>

        <p className="mt-8 flex items-center justify-center gap-2 text-center text-xs font-medium text-ink-muted">
          <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-700" />
          <span>{copy.pricingFoot}</span>
        </p>
      </section>

      {/* ================================================================
          SECTION 6: COMPACT 2-COLUMN FAQ (#faq)
      ================================================================ */}
      <section
        id="faq"
        className="mx-auto w-full max-w-[960px] scroll-mt-24 px-4 py-12 sm:px-8 sm:py-20"
      >
        <div className="mx-auto max-w-xl text-center">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-ink-muted">
            {copy.faqEyebrow}
          </p>
          <h2 className="mt-2.5 font-serif text-3xl leading-[1.12] tracking-tight text-ink sm:text-5xl">
            {copy.faqTitlePre}{" "}
            <span className="italic">{copy.faqTitleEm}</span>
          </h2>
        </div>

        <div className="mt-10 grid gap-3.5 md:grid-cols-2 md:items-start">
          {copy.faqs.map((item, idx) => {
            const isOpen = openFaqIdx === idx;
            return (
              <div
                key={item.q}
                className={cn(
                  "rounded-2xl border bg-paper-surface transition",
                  isOpen
                    ? "shadow-soft border-ink/20"
                    : "border-paper-line hover:border-ink/20"
                )}
              >
                <button
                  type="button"
                  onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                  aria-expanded={isOpen}
                  className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left"
                >
                  <span className="text-sm font-semibold text-ink">
                    {item.q}
                  </span>
                  <ChevronDown
                    className={cn(
                      "h-4 w-4 shrink-0 text-ink-muted transition-transform duration-200",
                      isOpen && "rotate-180 text-ink"
                    )}
                  />
                </button>
                {isOpen && (
                  <div className="border-t border-paper-line/70 px-5 pb-4 pt-3 text-sm leading-relaxed text-ink-muted">
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* ================================================================
          SECTION 7: CALM FLOATING FINAL CTA CARD
      ================================================================ */}
      <section className="mx-auto w-full max-w-[820px] px-4 pb-16 pt-6 sm:px-8 sm:pb-24">
        <div className="shadow-notebook bg-paper-dots rounded-[30px] px-6 py-12 text-center sm:px-12 sm:py-16">
          <h2 className="font-serif text-4xl leading-tight tracking-tight text-ink sm:text-5xl">
            {copy.ctaTitlePre}{" "}
            <span className="highlighter-mark italic">{copy.ctaTitleEm}</span>
          </h2>
          <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-ink-muted sm:text-base">
            {copy.ctaSub}
          </p>

          <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <button
              type="button"
              onClick={onStartFree}
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-ink px-8 text-sm font-semibold text-paper transition hover:bg-ink/90 sm:w-auto"
            >
              <span>{copy.ctaPrimary}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onOpenScan}
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full border border-paper-line bg-paper-surface px-7 text-sm font-semibold text-ink transition hover:border-ink/35 sm:w-auto"
            >
              <Camera className="h-4 w-4 text-accent" />
              <span>{copy.ctaSecondary}</span>
            </button>
          </div>
        </div>
      </section>

      {/* ================================================================
          SECTION 8: CLEAN EDITORIAL DARK FOOTER
      ================================================================ */}
      <footer className="w-full border-t border-white/10 bg-[#171614] text-paper">
        <div className="mx-auto flex w-full max-w-[1080px] flex-col gap-8 px-4 py-12 sm:px-8 md:flex-row md:items-center md:justify-between">
          <div className="space-y-3">
            <div className="inline-flex rounded-xl bg-paper px-3 py-1.5">
              <CracklyLogo size="sm" animate={false} />
            </div>
            <p className="max-w-xs text-xs leading-relaxed text-paper/65">
              {copy.footerTagline}
            </p>
          </div>

          <div className="flex flex-wrap gap-x-7 gap-y-2 text-xs font-medium text-paper/75">
            <a href="#features" className="transition hover:text-paper">
              Features
            </a>
            <a href="#subjects" className="transition hover:text-paper">
              Subjects
            </a>
            <a href="#pricing" className="transition hover:text-paper">
              Pricing
            </a>
            <a href="#faq" className="transition hover:text-paper">
              FAQ
            </a>
          </div>
        </div>

        <div className="border-t border-white/10">
          <div className="mx-auto flex w-full max-w-[1080px] flex-col items-center justify-between gap-2 px-4 py-5 text-xs text-paper/50 sm:flex-row sm:px-8">
            <span>
              © {new Date().getFullYear()} Crackly. All rights reserved.
            </span>
            <span>{copy.footerRights}</span>
          </div>
        </div>
      </footer>
    </div>
  );
}