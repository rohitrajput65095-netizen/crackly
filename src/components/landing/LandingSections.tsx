"use client";

import { type FormEvent, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Camera,
  ChevronDown,
  FileText,
  Layers,
  RotateCw,
  Target,
} from "lucide-react";
import { CracklyLogo } from "@/components/branding/CracklyLogo";
import { cn } from "@/lib/utils";
import type { ClassBandId, LanguageMode } from "@/types/curriculum";

export interface LandingSectionsProps {
  language: LanguageMode;
  onStartFree: () => void;
  onOpenScan: () => void;
  onPickBand: (bandId: ClassBandId) => void;
  onQuickTopic: (topic: string, classLevel: number, subject: string) => void;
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
    badgeColor: "text-blue-700 bg-blue-50 ring-1 ring-blue-200/70",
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
    badgeColor: "text-amber-900 bg-[#FEF9C3] ring-1 ring-amber-300/70",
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
    badgeColor: "text-emerald-800 bg-emerald-50 ring-1 ring-emerald-200/70",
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
    badgeColor: "text-violet-800 bg-violet-50 ring-1 ring-violet-200/70",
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
    badgeColor: "text-orange-800 bg-orange-50 ring-1 ring-orange-200/70",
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
    badgeColor: "text-rose-800 bg-rose-50 ring-1 ring-rose-200/70",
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

const QUICK_SUBJECT_TOPICS = [
  { label: "Conic Sections", subject: "Mathematics", cls: 12, featured: true },
  { label: "Ray Optics", subject: "Physics", cls: 10 },
  { label: "Human Physiology", subject: "Biology", cls: 11 },
  { label: "Organic Chemistry", subject: "Chemistry", cls: 12 },
  { label: "Definite Integration", subject: "Mathematics", cls: 12, featured: true },
  { label: "Trigonometry", subject: "Maths", cls: 10 },
  { label: "Electrostatics", subject: "Physics", cls: 12 },
  { label: "Genetics & DNA", subject: "Biology", cls: 12 },
  { label: "Ohm's Law & Circuits", subject: "Science", cls: 10 },
  { label: "Macroeconomics", subject: "Economics", cls: 12 },
  { label: "Accountancy", subject: "Accountancy", cls: 12 },
  { label: "Chemical Bonding", subject: "Chemistry", cls: 11 },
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
    tagBg: "bg-[#FEF08A] text-[#111113]",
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
    tagBg: "bg-emerald-50 text-emerald-900 ring-1 ring-emerald-200/80",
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
    tagBg: "bg-blue-50 text-blue-900 ring-1 ring-blue-200/80",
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
    highlights: { tag: string; quote: string; sub: string }[];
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
      "Kisi bhi doubt par click karo — seedha Aarav Sir ya Ananya Ma'am ka live smart classroom khul jayega.",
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
    highlights: [
      {
        tag: "Step-by-Step Pacing",
        quote:
          "\"Normal AI ek saath 40 line ka paragraph phenk deta hai. Crackly ek-ek step aur diagram draw karta hai, bilkul ghar ke tutor jaisa.\"",
        sub: "Zero text dump • Guided classroom flow",
      },
      {
        tag: "Visual Clarity",
        quote:
          "\"Bio me Counter-Current aur Physics me Ray Diagrams pehli baar bina ratta maare samajh aaye — arrows ekdum textbook exact the.\"",
        sub: "Verified diagrams & crisp formulas",
      },
      {
        tag: "Exam Memory",
        quote:
          "\"Jo questions galat hue woh Mistake Notebook me save ho gaye, aur exam se ek raat pehle 1-click Revision PDF ne bacha liya.\"",
        sub: "Auto Mistake Notebook + Revision PDF",
      },
    ],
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
        q: "Kya har lesson ke baad Revision Notes aur PDF milte hain?",
        a: "Haan! Har completed lesson se clean exam-ready notes, formulas, quick check quiz, aur downloadable Revision PDF turant mil jata hai.",
      },
      {
        q: "Kya school boards ke saath JEE / NEET / CUET preparation bhi kar sakte hain?",
        a: "Bilkul. Class 11–12 select karne par tum 'School / Board Exam' ya 'Entrance (JEE / NEET / CUET)' mode choose kar sakte ho.",
      },
    ],
    ctaTitlePre: "Ready",
    ctaTitleEm: "when you are.",
    ctaSub:
      "Apna sabse tough topic 5 minute me clear karo — seedha apni class chuno aur start karo.",
    ctaPrimary: "Start Learning Free",
    ctaSecondary: "Scan Book Photo",
    footerTagline:
      "India's clear, textbook-style AI teacher for Class 1–12 students.",
    footerRights: "Built for Indian students • Class 1–12",
  },
  english: {
    doubtsEyebrow: "Real classroom questions",
    doubtsTitlePre: "What students bring",
    doubtsTitleEm: "to Crackly",
    doubtsSub:
      "Click any question below to open a live, voice-guided smart classroom lesson immediately.",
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
    highlights: [
      {
        tag: "Step-by-Step Pacing",
        quote:
          "\"Generic AI dumps 40 lines at once. Crackly draws one step and diagram at a time — it genuinely feels like a patient teacher beside you.\"",
        sub: "Zero text dump • Guided classroom flow",
      },
      {
        tag: "Visual Clarity",
        quote:
          "\"Counter-Current Mechanism in Bio and Convex Lens rays finally clicked without mugging up — every arrow matched NCERT.\"",
        sub: "Verified textbook diagrams & formulas",
      },
      {
        tag: "Exam Memory",
        quote:
          "\"Wrong quiz answers land straight in my Mistake Notebook, and the 1-click Revision PDF saved me the night before boards.\"",
        sub: "Auto Mistake Notebook + Revision PDF",
      },
    ],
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
        q: "Do I get downloadable Revision Notes after each lesson?",
        a: "Yes. Every lesson generates structured exam-ready notes, formulas, practice checkpoints, and a clean Revision PDF.",
      },
      {
        q: "Can Class 11–12 students prepare for JEE, NEET, or CUET?",
        a: "Yes — once you pick Class 11 or 12, you can toggle between School / Board Exam mode and Entrance mode for deeper derivations and numericals.",
      },
    ],
    ctaTitlePre: "Ready",
    ctaTitleEm: "when you are.",
    ctaSub:
      "Crack your toughest topic in 5 minutes — pick your class and enter the classroom right away.",
    ctaPrimary: "Start Learning Free",
    ctaSecondary: "Scan Book Photo",
    footerTagline:
      "Clear, interactive textbook-style AI teacher for Class 1–12 students.",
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
    highlights: [
      {
        tag: "स्टेप-बाय-स्टेप गति",
        quote:
          "\"आम AI एक साथ 40 लाइन का टेक्स्ट दे देता है। Crackly एक-एक स्टेप और डायग्राम बनाकर समझाता है, बिल्कुल असली टीचर की तरह।\"",
        sub: "कोई टेक्स्ट ढेर नहीं • साफ क्लासरूम अनुभव",
      },
      {
        tag: "सटीक डायग्राम",
        quote:
          "\"बायोलॉजी की प्रति-धारा क्रियाविधि और उत्तल लेंस के किरण आरेख पहली बार बिना रटे समझ आए — हर तीर बिल्कुल NCERT जैसा था।\"",
        sub: "सटीक डायग्राम और साफ सूत्र",
      },
      {
        tag: "परीक्षा की तैयारी",
        quote:
          "\"जो सवाल गलत हुए वे मिस्टेक नोटबुक में सेव हो गए, और परीक्षा से एक रात पहले 1-क्लिक रिवीजन PDF ने पूरा सिलेबस बचा लिया।\"",
        sub: "ऑटो मिस्टेक नोटबुक + रिवीजन PDF",
      },
    ],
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
        q: "क्या हर लेसन के बाद रिवीजन नोट्स और PDF मिलते हैं?",
        a: "हाँ, हर लेसन के अंत में मुख्य सूत्र, बोर्ड-स्टाइल नोट्स, प्रैक्टिस क्विज़ और रिवीजन PDF तुरंत तैयार मिलते हैं।",
      },
      {
        q: "क्या कक्षा 11–12 के छात्र JEE, NEET और CUET की तैयारी भी कर सकते हैं?",
        a: "जी हाँ, कक्षा 11 या 12 चुनने पर आप बोर्ड परीक्षा या प्रवेश परीक्षा (JEE / NEET / CUET) मोड चुन सकते हैं।",
      },
    ],
    ctaTitlePre: "जब आप तैयार हों,",
    ctaTitleEm: "शुरू करें।",
    ctaSub:
      "आज का सबसे कठिन टॉपिक 5 मिनट में समझें — अपनी कक्षा चुनें और क्लासरूम शुरू करें।",
    ctaPrimary: "फ्री पढ़ना शुरू करें",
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
}: LandingSectionsProps) {
  const [customDoubt, setCustomDoubt] = useState("");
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
          SECTION 1: REAL STUDENT DOUBTS CARD
      ================================================================ */}
      <section className="mx-auto w-full max-w-[920px] px-4 py-14 sm:px-8 sm:py-22">
        <div className="mx-auto max-w-xl text-center">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-zinc-500">
            {copy.doubtsEyebrow}
          </p>
          <h2 className="mt-2.5 font-serif text-3xl leading-[1.12] tracking-tight text-ink sm:text-5xl">
            {copy.doubtsTitlePre}{" "}
            <span className="highlighter-mark italic">{copy.doubtsTitleEm}</span>
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-zinc-600 sm:text-base">
            {copy.doubtsSub}
          </p>
        </div>

        {/* Crisp White Questions Sheet */}
        <div className="shadow-notebook mt-9 overflow-hidden rounded-[26px] border border-zinc-200 bg-white">
          <div className="divide-y divide-zinc-200/80">
            {STUDENT_DOUBTS.map((item) => (
              <button
                key={item.subject}
                type="button"
                onClick={() =>
                  onQuickTopic(item.prompt, item.classLevel, item.subject)
                }
                className="group flex w-full flex-col gap-1.5 px-5 py-4 text-left transition hover:bg-zinc-50 sm:flex-row sm:items-center sm:gap-5 sm:px-7"
              >
                <span
                  className={cn(
                    "inline-flex w-fit shrink-0 items-center rounded-md px-2.5 py-0.5 text-[11px] font-bold sm:w-28 sm:justify-center",
                    item.badgeColor
                  )}
                >
                  {item.subject}
                </span>
                <span className="flex-1 text-sm font-medium leading-snug text-ink">
                  {item.text[language]}
                </span>
                <ArrowUpRight className="hidden h-4 w-4 shrink-0 text-zinc-400 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-ink sm:block" />
              </button>
            ))}
          </div>

          {/* Inline Custom Doubt Prompt */}
          <form
            onSubmit={handleCustomDoubtSubmit}
            className="flex items-center gap-2 border-t border-zinc-200 bg-zinc-50 px-4 py-3 sm:px-6"
          >
            <input
              type="text"
              value={customDoubt}
              onChange={(e) => setCustomDoubt(e.target.value)}
              placeholder={copy.doubtsInputPlaceholder}
              className="h-10 min-w-0 flex-1 bg-transparent px-2 text-xs text-ink placeholder:text-zinc-400 focus:outline-none sm:text-sm"
            />
            <button
              type="submit"
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-[#111113] px-4 text-xs font-semibold text-white transition hover:bg-zinc-800"
            >
              <span>{copy.doubtsAskBtn}</span>
              <ArrowRight className="h-3.5 w-3.5 text-[#FACC15]" />
            </button>
          </form>
        </div>

        <p className="mt-4 text-center text-xs text-zinc-500">
          {copy.doubtsHint}
        </p>
      </section>

      {/* ================================================================
          SECTION 2: 3 MODERN STUDY TOOL CARDS (#features)
      ================================================================ */}
      <section
        id="features"
        className="mx-auto w-full max-w-[1080px] scroll-mt-24 px-4 py-12 sm:px-8 sm:py-20"
      >
        <div className="mx-auto max-w-xl text-center">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-zinc-500">
            {copy.toolsEyebrow}
          </p>
          <h2 className="mt-2.5 font-serif text-3xl leading-[1.12] tracking-tight text-ink sm:text-5xl">
            {copy.toolsTitlePre}{" "}
            <span className="italic">{copy.toolsTitleEm}</span>
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-zinc-600 sm:text-base">
            {copy.toolsSub}
          </p>
        </div>

        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {/* Card 1: Photo Scan */}
          <div className="shadow-soft flex flex-col justify-between rounded-[24px] border border-zinc-200 bg-white p-6 transition hover:border-zinc-300">
            <div>
              <div className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-[#FEF9C3] text-amber-800 ring-1 ring-amber-300/60">
                <Camera className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-lg font-bold tracking-tight text-ink">
                {copy.scanTitle}
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-zinc-600 sm:text-sm">
                {copy.scanDesc}
              </p>
            </div>

            <div className="mt-6 rounded-2xl border border-dashed border-zinc-300 bg-zinc-50 p-3.5">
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
                className="mt-3 inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-full bg-[#111113] text-xs font-semibold text-white transition hover:bg-zinc-800"
              >
                <Camera className="h-3.5 w-3.5 text-[#FACC15]" />
                <span>{copy.scanCta}</span>
              </button>
            </div>
          </div>

          {/* Card 2: Auto Mistake Notebook */}
          <div className="shadow-soft flex flex-col justify-between rounded-[24px] border border-zinc-200 bg-white p-6 transition hover:border-zinc-300">
            <div>
              <div className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 ring-1 ring-rose-200/70">
                <Target className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-lg font-bold tracking-tight text-ink">
                {copy.mistakeTitle}
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-zinc-600 sm:text-sm">
                {copy.mistakeDesc}
              </p>
            </div>

            <div className="mt-6 rounded-2xl border border-zinc-200 bg-zinc-50 p-3.5">
              <div className="flex items-center justify-between text-[10px] font-bold">
                <span className="rounded-full bg-rose-100 px-2 py-0.5 text-rose-800">
                  Saved from Quiz
                </span>
                <span className="text-zinc-500">Bio • Ch 19</span>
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
          <div className="shadow-soft flex flex-col justify-between rounded-[24px] border border-zinc-200 bg-white p-6 transition hover:border-zinc-300">
            <div>
              <div className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-blue-50 text-blue-600 ring-1 ring-blue-200/70">
                <Layers className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-lg font-bold tracking-tight text-ink">
                {copy.flashTitle}
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-zinc-600 sm:text-sm">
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
                    ? "border-[#111113] bg-[#111113] text-white"
                    : "border-zinc-200 bg-zinc-50 text-ink hover:border-zinc-400"
                )}
              >
                <div className="flex items-center justify-between text-[10px] font-semibold">
                  <span
                    className={
                      flashFlipped ? "text-[#FACC15]" : "text-zinc-500"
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

              <div className="flex items-center justify-between rounded-xl border border-zinc-200 bg-white px-3 py-2 text-[11px] font-medium text-zinc-500">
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
          SECTION 3: INTERACTIVE TOPIC CHIPS + CLASS CARDS (#subjects)
      ================================================================ */}
      <section id="subjects" className="w-full scroll-mt-24 py-14 sm:py-22">
        <div className="mx-auto max-w-xl px-4 text-center sm:px-8">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-zinc-500">
            {copy.subjectsEyebrow}
          </p>
          <h2 className="mt-2.5 font-serif text-3xl leading-[1.12] tracking-tight text-ink sm:text-5xl">
            {copy.subjectsTitlePre}{" "}
            <span className="italic">{copy.subjectsTitleEm}</span>
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-zinc-600 sm:text-base">
            {copy.subjectsSub}
          </p>
        </div>

        {/* Clean Interactive Topic Chips */}
        <div className="mx-auto mt-8 flex max-w-[920px] flex-wrap items-center justify-center gap-2.5 px-4 sm:px-8">
          {QUICK_SUBJECT_TOPICS.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() =>
                onQuickTopic(
                  `Teach ${item.label} for Class ${item.cls} with neat diagrams and exam tips.`,
                  item.cls,
                  item.subject
                )
              }
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-xs font-semibold transition hover:-translate-y-0.5 hover:border-[#111113]",
                item.featured
                  ? "border-amber-300 bg-[#FEF9C3] text-[#111113] hover:bg-[#FACC15]"
                  : "border-zinc-200 bg-white text-zinc-700 hover:text-ink"
              )}
            >
              <span>{item.label}</span>
              <ArrowUpRight className="h-3.5 w-3.5 opacity-60" />
            </button>
          ))}
        </div>

        {/* Clean 3 Class Selector Cards */}
        <div className="mx-auto mt-10 grid max-w-[1080px] gap-5 px-4 sm:px-8 md:grid-cols-3">
          {CLASS_CARDS.map((card) => (
            <button
              key={card.id}
              type="button"
              onClick={() => onPickBand(card.id)}
              className="shadow-soft group flex flex-col justify-between rounded-[24px] border border-zinc-200 bg-white p-6 text-left transition hover:-translate-y-1 hover:border-[#111113]/40"
            >
              <div>
                <span
                  className={cn(
                    "inline-block rounded-md px-2.5 py-0.5 text-[11px] font-bold",
                    card.tagBg
                  )}
                >
                  {card.tagLabel[language]}
                </span>
                <h3 className="mt-3 font-serif text-3xl text-ink">
                  {card.title[language]}
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-zinc-600 sm:text-sm">
                  {card.desc[language]}
                </p>
              </div>

              <div className="mt-5 border-t border-zinc-100 pt-4">
                <div className="flex flex-wrap gap-1.5">
                  {card.subjects.map((s) => (
                    <span
                      key={s}
                      className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-[11px] font-medium text-zinc-600"
                    >
                      {s}
                    </span>
                  ))}
                </div>
                <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-ink transition group-hover:text-amber-600">
                  <span>{copy.pickClassCta}</span>
                  <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
                </span>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* ================================================================
          SECTION 4: HIGH-CONTRAST DARK STUDIO BAND (ALIGNED CLEAN CARDS)
      ================================================================ */}
      <section className="my-6 w-full bg-[#111113] py-16 text-white sm:py-24">
        <div className="mx-auto max-w-[1080px] px-4 sm:px-8">
          <div className="mx-auto max-w-xl text-center">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#FACC15]">
              {copy.notesEyebrow}
            </p>
            <h2 className="mt-2.5 font-serif text-3xl leading-[1.12] tracking-tight text-white sm:text-5xl">
              {copy.notesTitlePre}{" "}
              <span className="italic text-[#FACC15]">{copy.notesTitleEm}</span>
            </h2>
          </div>

          <div className="mt-12 grid gap-5 md:grid-cols-3">
            {copy.highlights.map((item) => (
              <div
                key={item.tag}
                className="flex flex-col justify-between rounded-[22px] border border-white/10 bg-[#18181B] p-6 transition hover:border-[#FACC15]/40"
              >
                <div>
                  <span className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[#FACC15]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#FACC15]" />
                    {item.tag}
                  </span>
                  <p className="mt-4 font-serif text-xl leading-snug text-zinc-100 sm:text-[21px]">
                    {item.quote}
                  </p>
                </div>
                <p className="mt-6 border-t border-white/10 pt-3.5 text-xs font-medium text-zinc-400">
                  {item.sub}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ================================================================
          SECTION 5: COMPACT 2-COLUMN FAQ (#faq)
      ================================================================ */}
      <section
        id="faq"
        className="mx-auto w-full max-w-[960px] scroll-mt-24 px-4 py-14 sm:px-8 sm:py-22"
      >
        <div className="mx-auto max-w-xl text-center">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-zinc-500">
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
                  "rounded-2xl border bg-white transition",
                  isOpen
                    ? "shadow-soft border-zinc-300"
                    : "border-zinc-200 hover:border-zinc-300"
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
                      "h-4 w-4 shrink-0 text-zinc-400 transition-transform duration-200",
                      isOpen && "rotate-180 text-ink"
                    )}
                  />
                </button>
                {isOpen && (
                  <div className="border-t border-zinc-100 px-5 pb-4 pt-3 text-sm leading-relaxed text-zinc-600">
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* ================================================================
          SECTION 6: CRISP FINAL CTA CARD
      ================================================================ */}
      <section className="mx-auto w-full max-w-[820px] px-4 pb-16 pt-4 sm:px-8 sm:pb-24">
        <div className="shadow-notebook bg-paper-dots rounded-[30px] border border-zinc-200 px-6 py-12 text-center sm:px-12 sm:py-16">
          <h2 className="font-serif text-4xl leading-tight tracking-tight text-ink sm:text-5xl">
            {copy.ctaTitlePre}{" "}
            <span className="highlighter-mark italic">{copy.ctaTitleEm}</span>
          </h2>
          <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-zinc-600 sm:text-base">
            {copy.ctaSub}
          </p>

          <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <button
              type="button"
              onClick={onStartFree}
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#FACC15] px-8 text-sm font-bold text-[#111113] shadow-sm ring-1 ring-amber-400/60 transition hover:bg-[#EAB308] sm:w-auto"
            >
              <span>{copy.ctaPrimary}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onOpenScan}
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full border border-zinc-200 bg-white px-7 text-sm font-semibold text-ink transition hover:border-zinc-400 sm:w-auto"
            >
              <Camera className="h-4 w-4 text-zinc-700" />
              <span>{copy.ctaSecondary}</span>
            </button>
          </div>
        </div>
      </section>

      {/* ================================================================
          SECTION 7: CLEAN DARK FOOTER (NO PRICING LINK)
      ================================================================ */}
      <footer className="w-full border-t border-white/10 bg-[#111113] text-white">
        <div className="mx-auto flex w-full max-w-[1080px] flex-col gap-8 px-4 py-12 sm:px-8 md:flex-row md:items-center md:justify-between">
          <div className="space-y-3">
            <div className="inline-flex rounded-xl bg-white px-3 py-1.5">
              <CracklyLogo size="sm" animate={false} />
            </div>
            <p className="max-w-xs text-xs leading-relaxed text-zinc-400">
              {copy.footerTagline}
            </p>
          </div>

          <div className="flex flex-wrap gap-x-7 gap-y-2 text-xs font-medium text-zinc-400">
            <a href="#features" className="transition hover:text-[#FACC15]">
              Features
            </a>
            <a href="#subjects" className="transition hover:text-[#FACC15]">
              Subjects
            </a>
            <a href="#faq" className="transition hover:text-[#FACC15]">
              FAQ
            </a>
          </div>
        </div>

        <div className="border-t border-white/10">
          <div className="mx-auto flex w-full max-w-[1080px] flex-col items-center justify-between gap-2 px-4 py-5 text-xs text-zinc-500 sm:flex-row sm:px-8">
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