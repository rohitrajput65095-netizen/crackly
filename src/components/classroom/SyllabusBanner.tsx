"use client";

import { AlertCircle, ArrowRight } from "lucide-react";
import { MathText } from "@/components/math/MathText";
import type { LanguageMode } from "@/types/curriculum";
import type { SyllabusCheck } from "@/types/lesson";

interface SyllabusBannerProps {
  check: SyllabusCheck;
  classLevel: number;
  subject: string;
  language: LanguageMode;
  onSelectTopic: (topic: string) => void;
}

export function SyllabusBanner({
  check,
  classLevel,
  subject,
  language,
  onSelectTopic,
}: SyllabusBannerProps) {
  if (check.status === "in_syllabus") return null;

  const badgeText =
    language === "hindi"
      ? `सिलेबस अलर्ट • कक्षा ${classLevel} ${subject}`
      : `Syllabus Alert • Class ${classLevel} ${subject}`;

  const switchLabel =
    language === "hindi"
      ? `कक्षा ${classLevel} के असली चैप्टर्स पढ़ें:`
      : language === "hinglish"
        ? `Class ${classLevel} ${subject} ke asli chapters:`
        : `Official Class ${classLevel} ${subject} chapters:`;

  return (
    <div className="mb-5 rounded-2xl border-2 border-amber-400 bg-amber-50/95 p-4 text-ink shadow-xs sm:p-5">
      <div className="flex items-start gap-3">
        <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-extrabold uppercase tracking-wider text-amber-900">
            {badgeText}
          </p>
          {check.message && (
            <p className="mt-1 text-sm font-medium leading-relaxed text-ink">
              <MathText text={check.message} />
            </p>
          )}

          {check.recommendedTopics.length > 0 && (
            <div className="mt-3">
              <p className="text-xs font-bold text-amber-950">{switchLabel}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {check.recommendedTopics.map((topic) => (
                  <button
                    key={topic}
                    type="button"
                    onClick={() => onSelectTopic(topic)}
                    className="inline-flex items-center gap-1 rounded-full border border-ink/25 bg-white px-3 py-1.5 text-xs font-bold text-ink transition hover:border-ink hover:bg-highlight"
                  >
                    <span>{topic}</span>
                    <ArrowRight className="h-3 w-3" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}