"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowUpRight,
  Pause,
  Play,
  Sparkles,
  Square,
  Volume2,
} from "lucide-react";
import { TeacherAvatar } from "@/components/avatar/TeacherAvatar";
import { cn } from "@/lib/utils";
import type { LanguageMode, TeacherId } from "@/types/curriculum";

type DemoSubjectId = "physics" | "bio" | "maths";

interface DemoStep {
  id: number;
  tag: string;
  markerBg: string;
  heading: Record<LanguageMode, string>;
  body: Record<LanguageMode, string>;
  formula: string;
  subtitle: Record<LanguageMode, string>;
  spokenScript: Record<LanguageMode, string>;
}

interface DemoLesson {
  id: DemoSubjectId;
  tab: Record<LanguageMode, string>;
  subjectName: string;
  classLevel: number;
  chapterTag: string;
  titlePrefix: Record<LanguageMode, string>;
  titleAccent: Record<LanguageMode, string>;
  examFormulaLabel: string;
  examFormulaValue: string;
  examTakeaway: Record<LanguageMode, string>;
  prompt: string;
  steps: DemoStep[];
}

const STEP_DURATION_MS = 4000;

const DEMO_LESSONS: DemoLesson[] = [
  {
    id: "physics",
    tab: { hinglish: "Physics", english: "Physics", hindi: "भौतिकी" },
    subjectName: "Physics",
    classLevel: 10,
    chapterTag: "Class 10 & 12 • Ray Optics",
    titlePrefix: {
      hinglish: "Convex Lens:",
      english: "Convex Lens:",
      hindi: "उत्तल लेंस:",
    },
    titleAccent: {
      hinglish: "Image Formation",
      english: "Image Formation",
      hindi: "प्रतिबिंब निर्माण",
    },
    examFormulaLabel: "Lens Formula",
    examFormulaValue: "1/f = 1/v − 1/u",
    examTakeaway: {
      hinglish:
        "Object 2F₁ ke peeche ⇒ Image real, inverted aur diminished (F₂–2F₂).",
      english:
        "Object beyond 2F₁ ⇒ Real, inverted & diminished between F₂ and 2F₂.",
      hindi:
        "वस्तु 2F₁ से परे ⇒ प्रतिबिंब वास्तविक, उल्टा और छोटा (F₂–2F₂)।",
    },
    prompt:
      "Draw an accurate ray diagram for a convex lens when the object is placed beyond 2F1, and verify image nature with the lens formula.",
    steps: [
      {
        id: 0,
        tag: "Ray 01",
        markerBg: "bg-[#FEF08A] text-[#111113]",
        heading: {
          hinglish: "Parallel ray focus F₂ se mudti hai",
          english: "Parallel ray bends cleanly through F₂",
          hindi: "समानांतर किरण फोकस F₂ से मुड़ती है",
        },
        body: {
          hinglish:
            "Object 2F₁ ke peeche rakha hai. Axis ke parallel aane wali light ray lens se refract hokar seedha focus F₂ se nikalti hai.",
          english:
            "With the object beyond 2F₁, a ray entering parallel to the principal axis refracts straight through the second focus F₂.",
          hindi:
            "मुख्य अक्ष के समानांतर आने वाली प्रकाश किरण उत्तल लेंस से अपवर्तित होकर सीधे फोकस F₂ से गुजरती है।",
        },
        formula: "Parallel to axis  →  passes through F₂",
        subtitle: {
          hinglish:
            "Dekho — pehli ray principal axis ke parallel aati hai aur glass lens se bend hokar exact F₂ se nikalti hai.",
          english:
            "Watch the first ray enter parallel to the axis and refract cleanly through focus F₂.",
          hindi:
            "देखिए — पहली किरण मुख्य अक्ष के समानांतर आती है और लेंस से मुड़कर ठीक फोकस F₂ से गुजरती है।",
        },
        spokenScript: {
          hinglish:
            "Dekho, pehli ray principal axis ke parallel jaati hai aur convex lens se refraction ke baad seedha focus F 2 se guzarti hai.",
          english:
            "Watch how the first ray travels parallel to the principal axis and refracts cleanly through focus F 2.",
          hindi:
            "देखिए, पहली किरण मुख्य अक्ष के समानांतर जाती है और उत्तल लेंस से अपवर्तन के बाद सीधे फोकस एफ टू से गुजरती है।",
        },
      },
      {
        id: 1,
        tag: "Ray 02",
        markerBg: "bg-blue-50 text-blue-900 ring-1 ring-blue-200/80",
        heading: {
          hinglish: "Optical centre O se ray seedhi nikalti hai",
          english: "Ray through optical centre O goes straight",
          hindi: "प्रकाशिक केंद्र O से किरण सीधी निकलती है",
        },
        body: {
          hinglish:
            "Lens ke centre O par dono surfaces parallel act karti hain — isliye dusri ray bina mude seedhi jaakar Ray 1 ko kaat-ti hai.",
          english:
            "At the optical centre O, the ray passes undeviated and intersects the first refracted ray between F₂ and 2F₂.",
          hindi:
            "प्रकाशिक केंद्र O से गुजरने वाली किरण बिना विचलन सीधी जाकर पहली किरण को F₂ व 2F₂ के बीच काटती है।",
        },
        formula: "Through O  →  zero deviation",
        subtitle: {
          hinglish:
            "Dusri ray optical centre O se bina bend hue nikal kar pehli ray ko F₂ aur 2F₂ ke beech kaat-ti hai.",
          english:
            "The second ray goes straight through optical centre O and meets Ray 1 between F₂ and 2F₂.",
          hindi:
            "दूसरी किरण प्रकाशिक केंद्र O से बिना मुड़े निकलकर पहली किरण को F₂ व 2F₂ के बीच काटती है।",
        },
        spokenScript: {
          hinglish:
            "Dusri ray optical centre O se bina mude seedhi nikal jaati hai aur pehli ray ko F 2 aur 2 F 2 ke beech me kaat ti hai.",
          english:
            "The second ray passes straight through optical centre O without bending and meets the first ray between F 2 and 2 F 2.",
          hindi:
            "दूसरी किरण प्रकाशिक केंद्र ओ से बिना मुड़े सीधे निकल जाती है और पहली किरण को एफ टू व टू एफ टू के बीच काटती है।",
        },
      },
      {
        id: 2,
        tag: "Result",
        markerBg: "bg-emerald-50 text-emerald-900 ring-1 ring-emerald-200/80",
        heading: {
          hinglish: "Real, inverted aur chhoti image banti hai",
          english: "Real, inverted & diminished image forms",
          hindi: "वास्तविक, उल्टा व छोटा प्रतिबिंब बनता है",
        },
        body: {
          hinglish:
            "Jahan dono rays actually milti hain, wahan screen par sharp ulta (inverted) aur object se chhota image milta hai.",
          english:
            "Because the rays truly converge between F₂ and 2F₂, the resulting image is real, inverted, and smaller than the object.",
          hindi:
            "दोनों किरणें वास्तव में F₂ व 2F₂ के बीच मिलती हैं, इसलिए प्रतिबिंब वास्तविक, उल्टा और वस्तु से छोटा बनता है।",
        },
        formula: "Position: F₂ to 2F₂  •  |m| < 1",
        subtitle: {
          hinglish:
            "Bas itna hi simple hai — intersection par real, inverted aur diminished image ready!",
          english:
            "Crystal clear — a real, inverted, and diminished image right between F₂ and 2F₂.",
          hindi:
            "बस इतना ही आसान है — कटान बिंदु पर वास्तविक, उल्टा और छोटा प्रतिबिंब तैयार है।",
        },
        spokenScript: {
          hinglish:
            "Jahan dono rays milti hain, wahan F 2 aur 2 F 2 ke beech real, inverted aur object se chhoti image banti hai.",
          english:
            "At the intersection between F 2 and 2 F 2, a real, inverted, and diminished image is formed.",
          hindi:
            "जहाँ दोनों किरणें मिलती हैं, वहाँ एफ टू और टू एफ टू के बीच वास्तविक, उल्टा और वस्तु से छोटा प्रतिबिंब बनता है।",
        },
      },
    ],
  },
  {
    id: "bio",
    tab: { hinglish: "Biology", english: "Biology", hindi: "जीव विज्ञान" },
    subjectName: "Biology",
    classLevel: 11,
    chapterTag: "Class 11 • NEET Human Physiology",
    titlePrefix: {
      hinglish: "Nephron:",
      english: "Nephron:",
      hindi: "नेफ्रॉन:",
    },
    titleAccent: {
      hinglish: "Counter-Current Flow",
      english: "Counter-Current Flow",
      hindi: "प्रति-धारा क्रियाविधि",
    },
    examFormulaLabel: "Osmolarity",
    examFormulaValue: "300 → 1200 mOsm/L",
    examTakeaway: {
      hinglish:
        "Ascending Loop se sirf NaCl bahar; Ascending Vasa Recta se NaCl wapas medulla me.",
      english:
        "Ascending Loop pumps NaCl out; Ascending Vasa Recta returns NaCl to medulla.",
      hindi:
        "आरोही लूप से NaCl बाहर; आरोही वासा रेक्टा से NaCl वापस मेडुला में लौटता है।",
    },
    prompt:
      "Explain the Counter-Current Mechanism in Loop of Henle and Vasa Recta with exact osmolarity gradient (300 to 1200 mOsm/L) and clinical loop diuretic twist.",
    steps: [
      {
        id: 0,
        tag: "Gradient",
        markerBg: "bg-[#FEF08A] text-[#111113]",
        heading: {
          hinglish: "Cortex se deep medulla tak 4× concentration",
          english: "4× osmolarity climb from cortex to medulla",
          hindi: "कॉर्टेक्स से मेडुला तक 4 गुना परासरणीयता",
        },
        body: {
          hinglish:
            "Kidney ke cortex me osmolarity 300 hoti hai jo deep inner medulla tak jaate-jaate 1200 mOsm/L tak pahunchti hai.",
          english:
            "Interstitial osmolarity starts at 300 in the cortex and climbs four-fold to 1200 mOsm/L in the deep inner medulla.",
          hindi:
            "वृक्क के कॉर्टेक्स में ऑस्मोलैरिटी 300 होती है जो गहरे भीतरी मेडुला तक 1200 mOsm/L हो जाती है।",
        },
        formula: "Cortex 300  →  Deep Medulla 1200",
        subtitle: {
          hinglish:
            "Upar cortex 300 par rehta hai aur neeche deep medulla 1200 mOsm/L tak concentrate hota jata hai.",
          english:
            "Osmolarity climbs steadily from 300 in the cortex down to 1200 in the inner medulla.",
          hindi:
            "ऊपर कॉर्टेक्स 300 पर रहता है और नीचे गहरे मेडुला में 1200 mOsm/L तक सांद्रता बढ़ती है।",
        },
        spokenScript: {
          hinglish:
            "Kidney ke cortex me osmolarity 300 hoti hai, jo neeche inner medulla tak jaate jaate 1200 milliosmoles per litre tak pahunch jaati hai.",
          english:
            "In the kidney, osmolarity starts at 300 in the cortex and rises steadily to 1200 milliosmoles per litre in the deep inner medulla.",
          hindi:
            "वृक्क के कॉर्टेक्स में ऑस्मोलैरिटी तीन सौ होती है, जो गहरे मेडुला तक पहुँचते पहुँचते बारह सौ मिलिऑस्मोल प्रति लीटर हो जाती है।",
        },
      },
      {
        id: 1,
        tag: "Multiplier",
        markerBg: "bg-blue-50 text-blue-900 ring-1 ring-blue-200/80",
        heading: {
          hinglish: "Loop of Henle: H₂O neeche, NaCl upar",
          english: "Loop of Henle: H₂O down, NaCl up",
          hindi: "हेनले लूप: नीचे जल बाहर, ऊपर NaCl बाहर",
        },
        body: {
          hinglish:
            "Descending limb se sirf paani bahar nikalta hai, jabki ascending limb water-impermeable rehkar sirf NaCl bahar pump karta hai.",
          english:
            "The descending limb loses water to the medulla, while the ascending limb stays water-impermeable and pumps NaCl out.",
          hindi:
            "अवरोही भुजा से केवल पानी बाहर निकलता है, जबकि आरोही भुजा पानी को रोककर केवल NaCl बाहर निकालती है।",
        },
        formula: "Desc: H₂O out  |  Asc: NaCl out",
        subtitle: {
          hinglish:
            "NEET gold rule: descending limb se sirf paani bahar aur ascending limb se sirf NaCl bahar.",
          english:
            "Key rule: water leaves the descending limb, while only NaCl exits the ascending limb.",
          hindi:
            "मुख्य नियम: अवरोही भुजा से केवल पानी बाहर और आरोही भुजा से केवल NaCl बाहर निकलता है।",
        },
        spokenScript: {
          hinglish:
            "Yaad rakhna, Loop of Henle ke descending limb se sirf paani bahar nikalta hai, aur ascending limb se sirf sodium chloride bahar aata hai.",
          english:
            "Remember this rule: water leaves the descending limb, while the ascending limb is impermeable to water and transports only sodium chloride out.",
          hindi:
            "ध्यान रखें, हेनले लूप की अवरोही भुजा से केवल पानी बाहर निकलता है, और आरोही भुजा से केवल नमक बाहर आता है।",
        },
      },
      {
        id: 2,
        tag: "Exchanger",
        markerBg: "bg-emerald-50 text-emerald-900 ring-1 ring-emerald-200/80",
        heading: {
          hinglish: "Vasa Recta gradient ko wash-out se bachata hai",
          english: "Vasa Recta preserves the medullary gradient",
          hindi: "वासा रेक्टा प्रवणता को सुरक्षित रखता है",
        },
        body: {
          hinglish:
            "Vasa Recta me blood ulte direction me chalta hai — ascending limb se NaCl wapas medulla me chhoot-ta hai, zero washout!",
          english:
            "Opposite capillary flow lets the ascending Vasa Recta return NaCl to the interstitium so the gradient never washes away.",
          hindi:
            "विपरीत रक्त प्रवाह के कारण आरोही वासा रेक्टा NaCl को वापस मेडुला में लौटा देता है।",
        },
        formula: "Asc. Vasa Recta: NaCl out, H₂O in",
        subtitle: {
          hinglish:
            "Ascending Vasa Recta se NaCl wapas interstitium me aata hai — isliye urine 4× concentrate ho paata hai.",
          english:
            "Ascending Vasa Recta returns NaCl to the interstitium, keeping the gradient intact.",
          hindi:
            "आरोही वासा रेक्टा से NaCl वापस मेडुला में लौटता है, जिससे प्रवणता बनी रहती है।",
        },
        spokenScript: {
          hinglish:
            "Vasa recta me blood ulte direction me chalta hai. Uski ascending limb se salt wapas medulla me nikalta hai, isliye gradient wash out nahi hota.",
          english:
            "Blood in the vasa recta flows in the opposite direction. Its ascending limb returns salt back to the medulla so the gradient stays intact.",
          hindi:
            "वासा रेक्टा में रक्त विपरीत दिशा में बहता है। इसकी आरोही भुजा से नमक वापस मेडुला में लौट जाता है, जिससे प्रवणता बनी रहती है।",
        },
      },
    ],
  },
  {
    id: "maths",
    tab: { hinglish: "Maths", english: "Maths", hindi: "गणित" },
    subjectName: "Mathematics",
    classLevel: 12,
    chapterTag: "Class 12 • JEE Conic Sections",
    titlePrefix: {
      hinglish: "Parabola:",
      english: "Parabola:",
      hindi: "परवलय:",
    },
    titleAccent: {
      hinglish: "Tangent & Shaded Area",
      english: "Tangent & Shaded Area",
      hindi: "स्पर्श रेखा व क्षेत्रफल",
    },
    examFormulaLabel: "Exact Area",
    examFormulaValue: "8π − 32/3 sq. units",
    examTakeaway: {
      hinglish:
        "Diagonals PQ = AB = 8 (90° bisect) ⇒ PAQB square, circle radius r = 4.",
      english:
        "Equal perpendicular diagonals PQ = AB = 8 ⇒ square PAQB & radius r = 4.",
      hindi:
        "बराबर लंबवत विकर्ण PQ = AB = 8 ⇒ वर्ग PAQB और वृत्त की त्रिज्या r = 4।",
    },
    prompt:
      "Tangents PA, PB from P(-2,0) to y² = 8x and normals meeting at Q: prove PAQB is a square and find shaded area inside circumcircle but outside parabola.",
    steps: [
      {
        id: 0,
        tag: "Step 01",
        markerBg: "bg-[#FEF08A] text-[#111113]",
        heading: {
          hinglish: "Latus rectum ends A, B aur tangents",
          english: "Contact points A, B & tangents at P",
          hindi: "बिंदु A, B और P पर स्पर्श रेखाएँ",
        },
        body: {
          hinglish:
            "y² = 8x se a = 2 milta hai. Contact points A(2, 4) aur B(2, −4) par tangents directrix ke point P(−2, 0) par milti hain.",
          english:
            "Comparing y² = 8x with 4ax gives a = 2. Tangents at A(2, 4) and B(2, −4) intersect neatly at P(−2, 0).",
          hindi:
            "y² = 8x से a = 2 मिलता है। बिंदु A(2, 4) व B(2, −4) पर स्पर्श रेखाएँ P(−2, 0) पर मिलती हैं।",
        },
        formula: "a = 2  ⇒  A(2, 4), B(2, −4), P(−2, 0)",
        subtitle: {
          hinglish:
            "y² = 8x se a = 2 nikla — dono tangents directrix par P(−2, 0) par 90° me milti hain.",
          english:
            "From y² = 8x we get a = 2, with both tangents meeting perpendicularly at P(−2, 0).",
          hindi:
            "y² = 8x से a = 2 मिलता है और दोनों स्पर्श रेखाएँ P(−2, 0) पर समकोण पर मिलती हैं।",
        },
        spokenScript: {
          hinglish:
            "Sabse pehle y square equal to 8 x se a ki value 2 milti hai, jisse points A 2 comma 4 aur B 2 comma minus 4 par tangents P minus 2 comma 0 par milti hain.",
          english:
            "First, from y squared equals 8 x, we get a equals 2, so tangents at A 2 comma 4 and B 2 comma minus 4 meet at P minus 2 comma 0.",
          hindi:
            "सबसे पहले वाई वर्ग बराबर आठ एक्स से ए का मान दो मिलता है, जिससे दोनों स्पर्श रेखाएँ पी ऋण दो कॉमा शून्य पर मिलती हैं।",
        },
      },
      {
        id: 1,
        tag: "Step 02",
        markerBg: "bg-blue-50 text-blue-900 ring-1 ring-blue-200/80",
        heading: {
          hinglish: "Square PAQB aur circumcircle (r = 4)",
          english: "Prove PAQB is a square & circle (r = 4)",
          hindi: "वर्ग PAQB और परिवृत्त (r = 4)",
        },
        body: {
          hinglish:
            "Normals Q(6, 0) par milti hain. Diagonals PQ = AB = 8 ek dusre ko F(2, 0) par 90° me bisect karte hain — matlab r = 4.",
          english:
            "Normals meet at Q(6, 0). Equal diagonals PQ = AB = 8 bisect at 90° at focus F(2, 0), giving circumcircle radius 4.",
          hindi:
            "अभिलंब Q(6, 0) पर मिलते हैं। विकर्ण PQ = AB = 8 नाभि F(2, 0) पर समकोण पर कटते हैं, जिससे त्रिज्या 4 मिलती है।",
        },
        formula: "(x − 2)² + y² = 16   (centre F, r = 4)",
        subtitle: {
          hinglish:
            "Equal perpendicular diagonals prove karte hain PAQB square hai aur circumcircle ka radius 4 hai.",
          english:
            "Equal perpendicular diagonals prove PAQB is a square with circumcircle radius 4.",
          hindi:
            "समान लंबवत विकर्ण सिद्ध करते हैं कि PAQB एक वर्ग और परिवृत्त की त्रिज्या 4 है।",
        },
        spokenScript: {
          hinglish:
            "Normals Q 6 comma 0 par milti hain. Diagonals P Q aur A B dono length 8 ke hain, isliye P A Q B ek square hai aur circle ka radius 4 hai.",
          english:
            "Normals meet at Q 6 comma 0. Both diagonals have length 8 and bisect at 90 degrees, proving P A Q B is a square with circle radius 4.",
          hindi:
            "अभिलंब क्यू छह कॉमा शून्य पर मिलते हैं। दोनों विकर्णों की लंबाई आठ है, इसलिए यह एक वर्ग है और वृत्त की त्रिज्या चार है।",
        },
      },
      {
        id: 2,
        tag: "Step 03",
        markerBg: "bg-emerald-50 text-emerald-900 ring-1 ring-emerald-200/80",
        heading: {
          hinglish: "Semicircle minus parabola = exact area",
          english: "Left semicircle minus parabola region",
          hindi: "अर्धवृत्त घटा परवलय = सटीक क्षेत्रफल",
        },
        body: {
          hinglish:
            "Left semicircle ka area ½π(4)² = 8π hai. Usme se x = 0 se 2 tak parabola ka area 32/3 minus kar do.",
          english:
            "The left semicircle has area ½π(4)² = 8π. Subtract the parabola region from x = 0 to 2 (32/3) for the exact answer.",
          hindi:
            "बाएँ अर्धवृत्त का क्षेत्रफल 8π है। उसमें से x = 0 से 2 तक परवलय का क्षेत्रफल 32/3 घटाने पर सही उत्तर मिलता है।",
        },
        formula: "Shaded Area = 8π − 32/3 sq. units",
        subtitle: {
          hinglish:
            "Shaded region = semicircle 8π minus parabola 32/3 — exact JEE answer verified!",
          english:
            "Shaded area equals semicircle 8π minus parabola 32/3 — verified.",
          hindi:
            "छायांकित क्षेत्र = अर्धवृत्त 8π घटा परवलय 32/3 — सटीक उत्तर तैयार है।",
        },
        spokenScript: {
          hinglish:
            "Shaded area nikalne ke liye left semicircle 8 pi me se parabola area 32 by 3 minus kar do. Exact answer hai 8 pi minus 32 by 3 square units.",
          english:
            "Subtract the parabola area 32 over 3 from the semicircle area 8 pi to get the exact answer: 8 pi minus 32 over 3 square units.",
          hindi:
            "छायांकित क्षेत्र के लिए अर्धवृत्त आठ पाई में से परवलय का क्षेत्रफल बत्तीस बटा तीन घटा दीजिए। सही उत्तर आठ पाई ऋण बत्तीस बटा तीन है।",
        },
      },
    ],
  },
];

const UI_COPY: Record<
  LanguageMode,
  {
    openBtn: string;
    listen: string;
    stop: string;
    switchTeacher: string;
  }
> = {
  hinglish: {
    openBtn: "Classroom me kholo",
    listen: "Suno",
    stop: "Roko",
    switchTeacher: "Switch",
  },
  english: {
    openBtn: "Open in Classroom",
    listen: "Listen",
    stop: "Stop",
    switchTeacher: "Switch",
  },
  hindi: {
    openBtn: "क्लासरूम में खोलें",
    listen: "सुनें",
    stop: "रोकें",
    switchTeacher: "बदलें",
  },
};

function pickClearVoice(
  voices: SpeechSynthesisVoice[],
  language: LanguageMode,
  teacherId: TeacherId
): SpeechSynthesisVoice | null {
  if (!voices.length) return null;
  const isMale = teacherId === "aarav";
  const preferredNames =
    language === "hindi"
      ? isMale
        ? ["Microsoft Madhur", "Google हिन्दी", "Hemant", "hi-IN"]
        : ["Microsoft Swara", "Google हिन्दी", "Kalpana", "hi-IN"]
      : isMale
        ? [
            "Microsoft Prabhat",
            "Google UK English Male",
            "Microsoft Guy",
            "Rishi",
            "Daniel",
            "Google US English",
          ]
        : [
            "Microsoft Neerja",
            "Google हिन्दी",
            "Microsoft Aria",
            "Microsoft Zira",
            "Google UK English Female",
            "Samantha",
          ];

  for (const needle of preferredNames) {
    const match = voices.find((v) =>
      v.name.toLowerCase().includes(needle.toLowerCase())
    );
    if (match) return match;
  }

  const targetLang = language === "hindi" ? "hi" : "en-in";
  const localeVoices = voices.filter((v) =>
    v.lang.toLowerCase().startsWith(targetLang)
  );
  if (localeVoices.length > 0) {
    return (
      localeVoices.find((v) => /natural|google|online/i.test(v.name)) ??
      localeVoices[0]
    );
  }
  return (
    voices.find(
      (v) =>
        v.lang.toLowerCase().startsWith("en") &&
        /natural|google|online/i.test(v.name)
    ) ??
    voices.find((v) => v.lang.toLowerCase().startsWith("en")) ??
    voices[0]
  );
}

/* ============================================================================
   ILLUSTRATION 1: STUDIO CONVEX LENS OPTICS (Animated Photons + Glass Lens)
============================================================================ */
function RichOpticsIllustration({
  activeStep,
  cycleKey,
}: {
  activeStep: number;
  cycleKey: number;
}) {
  return (
    <svg
      key={`optics-rich-${cycleKey}`}
      viewBox="0 0 420 264"
      className="h-auto w-full select-none"
      role="img"
      aria-label="Illustrated convex lens ray diagram with animated light photons"
    >
      <defs>
        <linearGradient id="lensGlass" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#EFF6FF" stopOpacity="0.95" />
          <stop offset="50%" stopColor="#BFDBFE" stopOpacity="0.82" />
          <stop offset="100%" stopColor="#93C5FD" stopOpacity="0.9" />
        </linearGradient>
        <radialGradient id="objGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FACC15" stopOpacity="0.5" />
          <stop offset="100%" stopColor="#FACC15" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="imgGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#6EE7B7" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#6EE7B7" stopOpacity="0" />
        </radialGradient>
        <marker
          id="richBlueArr"
          viewBox="0 0 6 6"
          refX="5"
          refY="3"
          markerWidth="4.5"
          markerHeight="4.5"
          orient="auto"
        >
          <path d="M 0 0 L 6 3 L 0 6 z" fill="#2563EB" />
        </marker>
        <marker
          id="richAmberArr"
          viewBox="0 0 6 6"
          refX="5"
          refY="3"
          markerWidth="4.5"
          markerHeight="4.5"
          orient="auto"
        >
          <path d="M 0 0 L 6 3 L 0 6 z" fill="#D97706" />
        </marker>
      </defs>

      {/* Crisp white optical bench card */}
      <rect
        x={14}
        y={14}
        width={392}
        height={236}
        rx={18}
        fill="#FFFFFF"
        stroke="#E4E4E7"
        strokeWidth={1.2}
      />

      {/* Optical axis */}
      <line
        x1={28}
        y1={136}
        x2={392}
        y2={136}
        stroke="#D4D4D8"
        strokeWidth={1.3}
        strokeDasharray="5 4"
      />

      {/* Glass Convex Lens + Specular Shine */}
      <path
        d="M 218 32 Q 242 136 218 240 Q 194 136 218 32 Z"
        fill="url(#lensGlass)"
        stroke="#2563EB"
        strokeWidth={1.6}
      />
      <path
        d="M 214 48 Q 204 136 214 224"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth={2.5}
        strokeLinecap="round"
        opacity={0.75}
      />

      {/* Focal points */}
      {[
        { x: 106, label: "2F₁" },
        { x: 162, label: "F₁" },
        { x: 218, label: "O" },
        { x: 274, label: "F₂" },
        { x: 330, label: "2F₂" },
      ].map((m) => (
        <g key={m.label}>
          <circle cx={m.x} cy={136} r={2.8} fill="#3F3F46" />
          <text
            x={m.x + (m.label === "O" ? 8 : 0)}
            y={152}
            fontSize={10}
            fontWeight={700}
            fill="#71717A"
            textAnchor="middle"
          >
            {m.label}
          </text>
        </g>
      ))}

      {/* Object with golden aura */}
      <circle cx={72} cy={84} r={22} fill="url(#objGlow)" />
      <line
        x1={72}
        y1={136}
        x2={72}
        y2={82}
        stroke="#111113"
        strokeWidth={3.2}
        strokeLinecap="round"
      />
      <polygon points="72,74 66,85 78,85" fill="#111113" />
      <rect x={47} y={48} width={50} height={20} rx={10} fill="#FACC15" />
      <text
        x={72}
        y={61.5}
        fontSize={9.5}
        fontWeight={700}
        fill="#111113"
        textAnchor="middle"
      >
        Object
      </text>

      {/* Ray 1: Parallel -> F2 -> Image tip */}
      <motion.line
        x1={72}
        y1={80}
        x2={216}
        y2={80}
        stroke="#2563EB"
        strokeWidth={2.2}
        strokeLinecap="round"
        markerEnd="url(#richBlueArr)"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 0.7, ease: "easeOut" }}
      />
      <motion.line
        x1={218}
        y1={80}
        x2={307}
        y2={169}
        stroke="#2563EB"
        strokeWidth={2.2}
        strokeLinecap="round"
        markerEnd="url(#richBlueArr)"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ delay: 0.65, duration: 0.75, ease: "easeOut" }}
      />

      {/* Glowing Photon gliding along Ray 1 */}
      <motion.circle
        r={4}
        fill="#2563EB"
        stroke="#FFFFFF"
        strokeWidth={1.5}
        initial={{ cx: 72, cy: 80, opacity: 0 }}
        animate={{
          cx: [72, 218, 308.8],
          cy: [80, 80, 170.8],
          opacity: [0, 1, 1, 0],
        }}
        transition={{
          duration: 2.6,
          repeat: Infinity,
          ease: "easeInOut",
          repeatDelay: 0.6,
        }}
      />

      {/* Ray 2: Straight through O */}
      {activeStep >= 1 && (
        <>
          <motion.line
            x1={72}
            y1={80}
            x2={306.5}
            y2={169.8}
            stroke="#D97706"
            strokeWidth={2.2}
            strokeLinecap="round"
            markerEnd="url(#richAmberArr)"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 0.85, ease: "easeOut" }}
          />
          <motion.circle
            r={3.8}
            fill="#D97706"
            stroke="#FFFFFF"
            strokeWidth={1.5}
            initial={{ cx: 72, cy: 80, opacity: 0 }}
            animate={{
              cx: [72, 218, 308.8],
              cy: [80, 136, 170.8],
              opacity: [0, 1, 1, 0],
            }}
            transition={{
              duration: 2.4,
              repeat: Infinity,
              ease: "easeInOut",
              delay: 0.4,
              repeatDelay: 0.8,
            }}
          />
        </>
      )}

      {/* Step 3: Glowing Real Inverted Diminished Image */}
      {activeStep >= 2 && (
        <motion.g
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.45 }}
        >
          <circle cx={308.8} cy={160} r={22} fill="url(#imgGlow)" />
          <line
            x1={308.8}
            y1={136}
            x2={308.8}
            y2={166}
            stroke="#059669"
            strokeWidth={3.2}
            strokeLinecap="round"
          />
          <polygon points="308.8,173 303.5,163 314.1,163" fill="#059669" />

          <rect
            x={252}
            y={184}
            width={128}
            height={42}
            rx={12}
            fill="#ECFDF5"
            stroke="#A7F3D0"
            strokeWidth={1.2}
          />
          <text
            x={316}
            y={201}
            fontSize={10}
            fontWeight={700}
            fill="#065F46"
            textAnchor="middle"
          >
            Real &amp; Inverted
          </text>
          <text
            x={316}
            y={216}
            fontSize={9}
            fontWeight={600}
            fill="#047857"
            textAnchor="middle"
          >
            Diminished (F₂–2F₂)
          </text>
        </motion.g>
      )}
    </svg>
  );
}

/* ============================================================================
   ILLUSTRATION 2: CLEAN NEPHRON & VASA RECTA (Verified Arrows + Pulses)
============================================================================ */
function RichBioIllustration({
  activeStep,
  cycleKey,
}: {
  activeStep: number;
  cycleKey: number;
}) {
  return (
    <svg
      key={`bio-rich-${cycleKey}`}
      viewBox="0 0 420 264"
      className="h-auto w-full select-none"
      role="img"
      aria-label="Illustrated counter-current mechanism in Loop of Henle and Vasa Recta"
    >
      <defs>
        <linearGradient id="kidneyZones" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="52%" stopColor="#FAFAFA" />
          <stop offset="100%" stopColor="#FEF9C3" />
        </linearGradient>
        <marker
          id="bioB"
          viewBox="0 0 6 6"
          refX="5"
          refY="3"
          markerWidth="4.5"
          markerHeight="4.5"
          orient="auto"
        >
          <path d="M 0 0 L 6 3 L 0 6 z" fill="#2563EB" />
        </marker>
        <marker
          id="bioO"
          viewBox="0 0 6 6"
          refX="5"
          refY="3"
          markerWidth="4.5"
          markerHeight="4.5"
          orient="auto"
        >
          <path d="M 0 0 L 6 3 L 0 6 z" fill="#C2410C" />
        </marker>
      </defs>

      {/* Clean medullary gradient backdrop */}
      <rect
        x={14}
        y={14}
        width={392}
        height={236}
        rx={18}
        fill="url(#kidneyZones)"
        stroke="#E4E4E7"
        strokeWidth={1.2}
      />
      <g stroke="#E4E4E7" strokeWidth={1} strokeDasharray="4 4">
        <line x1={22} y1={84} x2={398} y2={84} />
        <line x1={22} y1={164} x2={398} y2={164} />
      </g>

      {/* Osmolarity pills on right */}
      {[
        { y: 40, label: "Cortex", val: "300" },
        { y: 116, label: "Outer Medulla", val: "600–900" },
        { y: 196, label: "Inner Medulla", val: "1200" },
      ].map((z) => (
        <g key={z.label}>
          <rect
            x={312}
            y={z.y - 12}
            width={84}
            height={32}
            rx={10}
            fill="#FFFFFF"
            stroke="#E4E4E7"
            strokeWidth={0.8}
          />
          <text
            x={354}
            y={z.y + 1}
            fontSize={8.5}
            fontWeight={600}
            fill="#71717A"
            textAnchor="middle"
          >
            {z.label}
          </text>
          <text
            x={354}
            y={z.y + 14}
            fontSize={10}
            fontWeight={800}
            fill="#111113"
            textAnchor="middle"
          >
            {z.val}
          </text>
        </g>
      ))}

      {/* Loop of Henle */}
      <text
        x={98}
        y={33}
        fontSize={10.5}
        fontWeight={700}
        fill="#111113"
        textAnchor="middle"
      >
        Loop of Henle
      </text>
      <motion.path
        d="M 66 48 L 66 196 A 32 32 0 0 0 130 196 L 130 48"
        fill="none"
        stroke="#B45309"
        strokeWidth={22}
        strokeLinecap="round"
        opacity={0.2}
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 0.9 }}
      />
      <motion.path
        d="M 66 48 L 66 196 A 32 32 0 0 0 130 196 L 130 48"
        fill="none"
        stroke="#FDE68A"
        strokeWidth={15}
        strokeLinecap="round"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 0.9 }}
      />
      <motion.path
        d="M 66 48 L 66 196 A 32 32 0 0 0 130 196 L 130 48"
        fill="none"
        stroke="#92400E"
        strokeWidth={1.6}
        strokeLinecap="round"
        opacity={0.45}
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 0.9 }}
      />

      {/* Animated filtrate pulse */}
      <motion.circle
        r={4}
        fill="#2563EB"
        stroke="#FFFFFF"
        strokeWidth={1.4}
        animate={{
          cx: [66, 66, 98, 130, 130],
          cy: [58, 196, 228, 196, 58],
        }}
        transition={{ duration: 4.5, repeat: Infinity, ease: "linear" }}
      />

      {/* Step 2: Loop Exchange Arrows */}
      {activeStep >= 1 && (
        <motion.g
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.45 }}
        >
          <line
            x1={52}
            y1={116}
            x2={24}
            y2={116}
            stroke="#2563EB"
            strokeWidth={2.1}
            markerEnd="url(#bioB)"
          />
          <rect x={22} y={96} width={30} height={15} rx={6} fill="#DBEAFE" />
          <text
            x={37}
            y={107}
            fontSize={8.5}
            fontWeight={700}
            fill="#1D4ED8"
            textAnchor="middle"
          >
            H₂O
          </text>

          <line
            x1={144}
            y1={116}
            x2={174}
            y2={116}
            stroke="#C2410C"
            strokeWidth={2.1}
            markerEnd="url(#bioO)"
          />
          <rect x={144} y={96} width={34} height={15} rx={6} fill="#FFEDD5" />
          <text
            x={161}
            y={107}
            fontSize={8.5}
            fontWeight={700}
            fill="#C2410C"
            textAnchor="middle"
          >
            NaCl
          </text>
        </motion.g>
      )}

      {/* Step 3: Vasa Recta with verified NCERT exchange */}
      {activeStep >= 2 && (
        <>
          <text
            x={232}
            y={33}
            fontSize={10.5}
            fontWeight={700}
            fill="#111113"
            textAnchor="middle"
          >
            Vasa Recta
          </text>
          <motion.path
            d="M 204 48 L 204 196 A 28 28 0 0 0 260 196 L 260 48"
            fill="none"
            stroke="#E11D48"
            strokeWidth={16}
            strokeLinecap="round"
            opacity={0.22}
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 0.85 }}
          />
          <motion.path
            d="M 204 48 L 204 196 A 28 28 0 0 0 260 196 L 260 48"
            fill="none"
            stroke="#FDA4AF"
            strokeWidth={11}
            strokeLinecap="round"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 0.85 }}
          />

          <motion.circle
            r={3.5}
            fill="#BE123C"
            stroke="#FFFFFF"
            strokeWidth={1.3}
            animate={{
              cx: [204, 204, 232, 260, 260],
              cy: [58, 196, 224, 196, 58],
            }}
            transition={{ duration: 4.2, repeat: Infinity, ease: "linear" }}
          />

          <motion.g
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.35, duration: 0.4 }}
          >
            <line
              x1={174}
              y1={164}
              x2={195}
              y2={164}
              stroke="#C2410C"
              strokeWidth={1.9}
              markerEnd="url(#bioO)"
            />
            <text x={173} y={157} fontSize={8} fontWeight={700} fill="#C2410C">
              NaCl
            </text>
            <line
              x1={195}
              y1={182}
              x2={174}
              y2={182}
              stroke="#2563EB"
              strokeWidth={1.9}
              markerEnd="url(#bioB)"
            />
            <text x={175} y={194} fontSize={8} fontWeight={700} fill="#1D4ED8">
              H₂O
            </text>

            <line
              x1={270}
              y1={154}
              x2={296}
              y2={154}
              stroke="#C2410C"
              strokeWidth={2}
              markerEnd="url(#bioO)"
            />
            <rect x={270} y={136} width={32} height={14} rx={5} fill="#FFEDD5" />
            <text
              x={286}
              y={146}
              fontSize={8}
              fontWeight={700}
              fill="#C2410C"
              textAnchor="middle"
            >
              NaCl
            </text>

            <line
              x1={296}
              y1={176}
              x2={270}
              y2={176}
              stroke="#2563EB"
              strokeWidth={2}
              markerEnd="url(#bioB)"
            />
            <rect x={272} y={182} width={28} height={14} rx={5} fill="#DBEAFE" />
            <text
              x={286}
              y={192}
              fontSize={8}
              fontWeight={700}
              fill="#1D4ED8"
              textAnchor="middle"
            >
              H₂O
            </text>
          </motion.g>
        </>
      )}
    </svg>
  );
}

/* ============================================================================
   ILLUSTRATION 3: EXACT PARABOLA & CIRCUMCIRCLE (Crisp White Graph Card)
============================================================================ */
function RichMathsIllustration({
  activeStep,
  cycleKey,
}: {
  activeStep: number;
  cycleKey: number;
}) {
  return (
    <svg
      key={`maths-rich-${cycleKey}`}
      viewBox="0 0 420 264"
      className="h-auto w-full select-none"
      role="img"
      aria-label="Exact animated graph of parabola y squared equals 8x, square PAQB and shaded area"
    >
      <defs>
        <linearGradient id="shadedAreaGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FACC15" stopOpacity="0.82" />
          <stop offset="100%" stopColor="#FDE047" stopOpacity="0.52" />
        </linearGradient>
      </defs>

      <rect
        x={14}
        y={14}
        width={392}
        height={236}
        rx={18}
        fill="#FFFFFF"
        stroke="#E4E4E7"
        strokeWidth={1.2}
      />

      {/* Crisp fine graph lines */}
      <g stroke="#F4F4F5" strokeWidth={1}>
        {[80, 124, 168, 212, 256, 300, 344].map((x) => (
          <line key={`mx-${x}`} x1={x} y1={22} x2={x} y2={242} />
        ))}
        {[44, 88, 132, 176, 220].map((y) => (
          <line key={`my-${y}`} x1={26} y1={y} x2={394} y2={y} />
        ))}
      </g>

      {/* Axes */}
      <g stroke="#A1A1AA" strokeWidth={1.3}>
        <line x1={30} y1={132} x2={386} y2={132} />
        <line x1={168} y1={24} x2={168} y2={240} />
      </g>
      <text x={382} y={124} fontSize={10} fontWeight={700} fill="#71717A">
        x
      </text>
      <text x={175} y={32} fontSize={10} fontWeight={700} fill="#71717A">
        y
      </text>

      {/* Step 3: Golden Shaded Area */}
      <motion.path
        d="M 212 44 A 88 88 0 0 0 212 220 Q 124 132 212 44 Z"
        fill="url(#shadedAreaGrad)"
        initial={{ opacity: 0 }}
        animate={{ opacity: activeStep >= 2 ? 0.9 : 0 }}
        transition={{ duration: 0.7 }}
      />

      {/* Parabola y^2 = 8x */}
      <motion.path
        d="M 224 33 Q 112 132 224 231"
        fill="none"
        stroke="#2563EB"
        strokeWidth={2.7}
        strokeLinecap="round"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 0.9, ease: "easeInOut" }}
      />
      <rect x={232} y={24} width={52} height={18} rx={9} fill="#DBEAFE" />
      <text
        x={258}
        y={36.5}
        fontSize={9.5}
        fontWeight={700}
        fill="#1D4ED8"
        textAnchor="middle"
      >
        y² = 8x
      </text>

      {/* Tangents PA, PB */}
      <motion.line
        x1={124}
        y1={132}
        x2={212}
        y2={44}
        stroke="#111113"
        strokeWidth={1.8}
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ delay: 0.4, duration: 0.6 }}
      />
      <motion.line
        x1={124}
        y1={132}
        x2={212}
        y2={220}
        stroke="#111113"
        strokeWidth={1.8}
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ delay: 0.5, duration: 0.6 }}
      />

      {/* Step 2: Normals AQ, BQ + Circumcircle */}
      {activeStep >= 1 && (
        <>
          <motion.line
            x1={212}
            y1={44}
            x2={300}
            y2={132}
            stroke="#D97706"
            strokeWidth={1.8}
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 0.6 }}
          />
          <motion.line
            x1={212}
            y1={220}
            x2={300}
            y2={132}
            stroke="#D97706"
            strokeWidth={1.8}
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ delay: 0.1, duration: 0.6 }}
          />
          <motion.circle
            cx={212}
            cy={132}
            r={88}
            fill="none"
            stroke="#059669"
            strokeWidth={2.2}
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ delay: 0.2, duration: 0.95, ease: "easeInOut" }}
          />
        </>
      )}

      {/* Key Coordinates */}
      {[
        { cx: 124, cy: 132, label: "P(−2,0)", dx: -48, dy: -9, fill: "#111113", show: true },
        { cx: 212, cy: 44, label: "A(2,4)", dx: -20, dy: -10, fill: "#2563EB", show: true },
        { cx: 212, cy: 220, label: "B(2,−4)", dx: -20, dy: 16, fill: "#2563EB", show: true },
        { cx: 212, cy: 132, label: "F(2,0)", dx: 7, dy: 14, fill: "#059669", show: activeStep >= 1 },
        { cx: 300, cy: 132, label: "Q(6,0)", dx: 8, dy: -8, fill: "#D97706", show: activeStep >= 1 },
      ].map(
        (pt) =>
          pt.show && (
            <motion.g
              key={pt.label}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
            >
              <circle
                cx={pt.cx}
                cy={pt.cy}
                r={4}
                fill={pt.fill}
                stroke="#FFFFFF"
                strokeWidth={1.6}
              />
              <text
                x={pt.cx + pt.dx}
                y={pt.cy + pt.dy}
                fontSize={9.5}
                fontWeight={700}
                fill="#111113"
              >
                {pt.label}
              </text>
            </motion.g>
          )
      )}

      {/* Step 3 Shaded Area Pill */}
      {activeStep >= 2 && (
        <motion.g initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }}>
          <rect x={127} y={148} width={76} height={22} rx={11} fill="#111113" />
          <text
            x={165}
            y={162.5}
            fontSize={9.5}
            fontWeight={700}
            fill="#FACC15"
            textAnchor="middle"
          >
            8π − 32/3
          </text>
        </motion.g>
      )}
    </svg>
  );
}

interface LiveBoardPreviewProps {
  language: LanguageMode;
  teacherId: TeacherId;
  onSwitchTeacher?: (id: TeacherId) => void;
  onTryTopic?: (topic: string, classLevel: number, subject: string) => void;
}

export function LiveBoardPreview({
  language,
  teacherId,
  onSwitchTeacher,
  onTryTopic,
}: LiveBoardPreviewProps) {
  const [activeId, setActiveId] = useState<DemoSubjectId>("physics");
  const [stepIdx, setStepIdx] = useState(0);
  const [cycleKey, setCycleKey] = useState(0);
  const [autoPlay, setAutoPlay] = useState(true);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);

  const copy = UI_COPY[language];
  const lesson = useMemo(
    () => DEMO_LESSONS.find((l) => l.id === activeId) ?? DEMO_LESSONS[0],
    [activeId]
  );
  const currentStep = lesson.steps[stepIdx] ?? lesson.steps[0];

  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const loadVoices = () => {
      const list = window.speechSynthesis.getVoices();
      if (list.length > 0) setVoices(list);
    };
    loadVoices();
    window.speechSynthesis.addEventListener?.("voiceschanged", loadVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.("voiceschanged", loadVoices);
    };
  }, []);

  const stopSpeech = useCallback(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  }, []);

  useEffect(() => {
    if (!autoPlay || isSpeaking) return;
    const timer = window.setTimeout(() => {
      if (stepIdx < lesson.steps.length - 1) {
        setStepIdx((prev) => prev + 1);
      } else {
        const order: DemoSubjectId[] = ["physics", "bio", "maths"];
        const nextId = order[(order.indexOf(activeId) + 1) % order.length];
        setActiveId(nextId);
        setStepIdx(0);
        setCycleKey((k) => k + 1);
      }
    }, STEP_DURATION_MS);

    return () => window.clearTimeout(timer);
  }, [activeId, autoPlay, isSpeaking, lesson.steps.length, stepIdx]);

  useEffect(() => {
    return () => stopSpeech();
  }, [stopSpeech]);

  const handleSelectTab = (id: DemoSubjectId) => {
    stopSpeech();
    setActiveId(id);
    setStepIdx(0);
    setCycleKey((k) => k + 1);
    setAutoPlay(true);
  };

  const handleSpeak = () => {
    if (isSpeaking) {
      stopSpeech();
      return;
    }
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    setAutoPlay(false);
    window.speechSynthesis.cancel();

    const available =
      voices.length > 0 ? voices : window.speechSynthesis.getVoices();
    const chosenVoice = pickClearVoice(available, language, teacherId);

    const utter = new SpeechSynthesisUtterance(
      currentStep.spokenScript[language]
    );
    if (chosenVoice) {
      utter.voice = chosenVoice;
      utter.lang = chosenVoice.lang;
    } else {
      utter.lang = language === "hindi" ? "hi-IN" : "en-IN";
    }
    utter.rate = 0.96;
    utter.pitch = 1.0;
    utter.onstart = () => setIsSpeaking(true);
    utter.onend = () => setIsSpeaking(false);
    utter.onerror = () => setIsSpeaking(false);
    setIsSpeaking(true);
    window.speechSynthesis.speak(utter);
  };

  const teacherName =
    language === "hindi"
      ? teacherId === "aarav"
        ? "आरव सर"
        : "अनन्या मैम"
      : teacherId === "aarav"
        ? "Aarav Sir"
        : "Ananya Ma'am";

  return (
    <div className="shadow-notebook mx-auto w-full max-w-[1080px] overflow-hidden rounded-[28px] border border-zinc-200 bg-white">
      {/* Crisp Minimal Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 bg-zinc-50 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-2 w-2 rounded-full bg-[#FACC15] ring-2 ring-[#FEF08A]" />
          <span className="text-xs font-semibold text-zinc-600">
            {lesson.chapterTag}
          </span>
        </div>

        {/* Clean Subject Tabs */}
        <div className="flex items-center gap-1 rounded-full bg-zinc-200/70 p-1">
          {DEMO_LESSONS.map((tab) => {
            const active = tab.id === activeId;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSelectTab(tab.id)}
                className={cn(
                  "rounded-full px-3.5 py-1 text-xs font-semibold transition sm:px-4",
                  active
                    ? "bg-white text-ink shadow-xs"
                    : "text-zinc-600 hover:text-ink"
                )}
              >
                {tab.tab[language]}
              </button>
            );
          })}
        </div>

        {/* Open-in-Classroom Pill */}
        {onTryTopic && (
          <button
            type="button"
            onClick={() => {
              stopSpeech();
              onTryTopic(lesson.prompt, lesson.classLevel, lesson.subjectName);
            }}
            className="hidden items-center gap-1 rounded-full bg-[#111113] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-zinc-800 sm:inline-flex"
          >
            <span>{copy.openBtn}</span>
            <ArrowUpRight className="h-3.5 w-3.5 text-[#FACC15]" />
          </button>
        )}
      </div>

      {/* Hairline Smooth Progress Bar */}
      <div className="h-[2px] w-full bg-zinc-100">
        <motion.div
          key={`${activeId}-${stepIdx}-${autoPlay}`}
          className="h-full bg-[#FACC15]"
          initial={{ width: `${(stepIdx / lesson.steps.length) * 100}%` }}
          animate={{ width: `${((stepIdx + 1) / lesson.steps.length) * 100}%` }}
          transition={{
            duration: autoPlay ? STEP_DURATION_MS / 1000 : 0.3,
            ease: "linear",
          }}
        />
      </div>

      {/* 2-COLUMN SPREAD (Left: Crisp Step Notes | Right: Rich Animated Visual) */}
      <div className="grid lg:grid-cols-[0.95fr_1.05fr]">
        {/* LEFT COLUMN */}
        <div className="flex flex-col justify-between border-b border-zinc-200 bg-white p-5 sm:p-8 lg:border-b-0 lg:border-r">
          <div>
            <h3 className="font-serif text-[26px] leading-[1.15] tracking-tight text-ink sm:text-[32px]">
              {lesson.titlePrefix[language]}{" "}
              <span className="highlighter-mark italic">
                {lesson.titleAccent[language]}
              </span>
            </h3>

            <div className="mt-6 space-y-5">
              {lesson.steps.map((step, i) => {
                const active = i === stepIdx;
                const revealed = i <= stepIdx;

                return (
                  <button
                    key={`${lesson.id}-${step.id}`}
                    type="button"
                    onClick={() => {
                      stopSpeech();
                      setAutoPlay(false);
                      setStepIdx(i);
                    }}
                    className={cn(
                      "group block w-full text-left transition duration-300",
                      !revealed && "opacity-35 hover:opacity-70"
                    )}
                  >
                    <div className="flex items-start gap-3">
                      <span
                        className={cn(
                          "mt-0.5 inline-flex shrink-0 items-center rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider transition",
                          active
                            ? step.markerBg
                            : "bg-zinc-100 text-zinc-500"
                        )}
                      >
                        {step.tag}
                      </span>

                      <div className="min-w-0 flex-1">
                        <p
                          className={cn(
                            "text-sm font-semibold leading-snug text-ink sm:text-[15px]",
                            active &&
                              "underline decoration-[#FACC15] decoration-[3px] underline-offset-4"
                          )}
                        >
                          {step.heading[language]}
                        </p>

                        <p className="mt-1.5 text-xs leading-relaxed text-zinc-600 sm:text-[13px]">
                          {step.body[language]}
                        </p>

                        {active && (
                          <motion.div
                            initial={{ opacity: 0, y: 4 }}
                            animate={{ opacity: 1, y: 0 }}
                            className="mt-2 inline-block rounded-lg bg-zinc-50 px-2.5 py-1 font-mono text-[11px] font-semibold text-ink ring-1 ring-zinc-200"
                          >
                            {step.formula}
                          </motion.div>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step Dots + Play/Pause */}
          <div className="mt-6 flex items-center justify-between pt-4">
            <div className="flex items-center gap-1.5">
              {lesson.steps.map((s, i) => (
                <button
                  key={s.id}
                  type="button"
                  aria-label={`Step ${i + 1}`}
                  onClick={() => {
                    stopSpeech();
                    setAutoPlay(false);
                    setStepIdx(i);
                  }}
                  className={cn(
                    "h-1.5 rounded-full transition-all",
                    i === stepIdx
                      ? "w-7 bg-[#111113]"
                      : "w-1.5 bg-zinc-300 hover:bg-zinc-500"
                  )}
                />
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                stopSpeech();
                setAutoPlay((prev) => !prev);
              }}
              className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium text-zinc-500 transition hover:bg-zinc-100 hover:text-ink"
            >
              {autoPlay ? (
                <>
                  <Pause className="h-3 w-3" />
                  <span>Auto-drawing</span>
                </>
              ) : (
                <>
                  <Play className="h-3 w-3 fill-current" />
                  <span>Resume</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* RIGHT COLUMN: Visual + Key Formula Strip */}
        <div className="bg-paper-dots flex flex-col justify-between p-5 sm:p-7">
          <AnimatePresence mode="wait">
            <motion.div
              key={lesson.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.25 }}
              className="flex flex-1 items-center justify-center"
            >
              {lesson.id === "physics" ? (
                <RichOpticsIllustration activeStep={stepIdx} cycleKey={cycleKey} />
              ) : lesson.id === "bio" ? (
                <RichBioIllustration activeStep={stepIdx} cycleKey={cycleKey} />
              ) : (
                <RichMathsIllustration activeStep={stepIdx} cycleKey={cycleKey} />
              )}
            </motion.div>
          </AnimatePresence>

          {/* Key Formula Snapshot Strip */}
          <div className="mt-4 rounded-2xl border border-zinc-200 bg-white p-3.5 sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                {lesson.examFormulaLabel}
              </span>
              <span className="rounded-md bg-[#FEF08A] px-2.5 py-0.5 font-mono text-xs font-bold text-[#111113]">
                {lesson.examFormulaValue}
              </span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-zinc-600">
              {lesson.examTakeaway[language]}
            </p>
          </div>
        </div>
      </div>

      {/* CRISP VOICE CAPTION BAR */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200 bg-zinc-50 px-4 py-3 sm:px-6">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <TeacherAvatar
            teacherId={teacherId}
            size="sm"
            isSpeaking={isSpeaking}
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-ink">{teacherName}</span>
              {onSwitchTeacher && (
                <button
                  type="button"
                  onClick={() => {
                    stopSpeech();
                    onSwitchTeacher(teacherId === "aarav" ? "ananya" : "aarav");
                  }}
                  className="rounded-full bg-zinc-200/80 px-2 py-0.5 text-[10px] font-semibold text-zinc-600 transition hover:text-ink"
                >
                  {copy.switchTeacher}
                </button>
              )}
            </div>
            <p className="truncate text-xs text-zinc-600 sm:text-[13px]">
              {currentStep.subtitle[language]}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={handleSpeak}
            className={cn(
              "inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-semibold transition",
              isSpeaking
                ? "bg-[#FACC15] text-[#111113] ring-1 ring-amber-400/60"
                : "bg-white text-ink ring-1 ring-zinc-200 hover:ring-zinc-400"
            )}
          >
            {isSpeaking ? (
              <>
                <Square className="h-3 w-3 fill-current" />
                <span>{copy.stop}</span>
              </>
            ) : (
              <>
                <Volume2 className="h-3.5 w-3.5" />
                <span>{copy.listen}</span>
              </>
            )}
          </button>

          {onTryTopic && (
            <button
              type="button"
              onClick={() => {
                stopSpeech();
                onTryTopic(lesson.prompt, lesson.classLevel, lesson.subjectName);
              }}
              className="inline-flex h-9 items-center gap-1 rounded-full bg-[#111113] px-3.5 text-xs font-semibold text-white sm:hidden"
            >
              <span>{copy.openBtn}</span>
              <ArrowUpRight className="h-3.5 w-3.5 text-[#FACC15]" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}