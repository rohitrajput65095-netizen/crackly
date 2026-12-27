"use client";

import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";

type PopupVariant = "formula" | "diagram" | "pill";

interface AmbientItem {
  id: string;
  variant: PopupVariant;
  tag: string;
  title: string;
  dot: string;
  side: "left" | "right";
  offsetX: string;
  top: string;
  duration: string;
  delay: string;
  maxOpacity: number;
  featured?: boolean;
  glyph?: "parabola" | "lens" | "wave" | "ring";
}

const AMBIENT_ITEMS: AmbientItem[] = [
  // Left outer column (strictly outside center content & below navbar)
  {
    id: "left-1",
    variant: "formula",
    tag: "Calculus · 12",
    title: "∫ cos(x) dx = sin(x) + C",
    dot: "bg-[#FACC15]",
    side: "left",
    offsetX: "3%",
    top: "22%",
    duration: "19s",
    delay: "-2s",
    maxOpacity: 0.92,
    featured: true,
  },
  {
    id: "left-2",
    variant: "diagram",
    tag: "Ray Optics",
    title: "2F₁ → Real & Inverted",
    dot: "bg-blue-500",
    side: "left",
    offsetX: "5%",
    top: "54%",
    duration: "22s",
    delay: "-10s",
    maxOpacity: 0.85,
    glyph: "lens",
  },
  {
    id: "left-3",
    variant: "pill",
    tag: "Biology · NEET",
    title: "Loop of Henle · 1200 mOsm",
    dot: "bg-emerald-500",
    side: "left",
    offsetX: "3%",
    top: "78%",
    duration: "21s",
    delay: "-16s",
    maxOpacity: 0.82,
  },

  // Right outer column (anchored cleanly to right edge)
  {
    id: "right-1",
    variant: "diagram",
    tag: "Conic Sections",
    title: "y² = 8x · 8π − 32/3",
    dot: "bg-[#FACC15]",
    side: "right",
    offsetX: "3%",
    top: "20%",
    duration: "20s",
    delay: "-6s",
    maxOpacity: 0.92,
    featured: true,
    glyph: "parabola",
  },
  {
    id: "right-2",
    variant: "diagram",
    tag: "Waves · Physics",
    title: "y = A sin(kx − ωt)",
    dot: "bg-sky-500",
    side: "right",
    offsetX: "5%",
    top: "52%",
    duration: "23s",
    delay: "-14s",
    maxOpacity: 0.84,
    glyph: "wave",
  },
  {
    id: "right-3",
    variant: "diagram",
    tag: "Organic Chem",
    title: "Aldol Condensation",
    dot: "bg-amber-500",
    side: "right",
    offsetX: "3%",
    top: "76%",
    duration: "21s",
    delay: "-4s",
    maxOpacity: 0.84,
    glyph: "ring",
  },
];

function MiniGlyph({ glyph }: { glyph: AmbientItem["glyph"] }) {
  if (glyph === "parabola") {
    return (
      <svg viewBox="0 0 28 20" className="h-5 w-7 shrink-0" aria-hidden="true">
        <path
          d="M 24 3 Q 4 10 24 17"
          fill="none"
          stroke="#2563EB"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <line x1="2" y1="10" x2="26" y2="10" stroke="#D4D4D8" strokeWidth="1" />
        <circle cx="14" cy="10" r="2.2" fill="#FACC15" />
      </svg>
    );
  }
  if (glyph === "lens") {
    return (
      <svg viewBox="0 0 28 20" className="h-5 w-7 shrink-0" aria-hidden="true">
        <path
          d="M 14 2 Q 19 10 14 18 Q 9 10 14 2 Z"
          fill="#DBEAFE"
          stroke="#2563EB"
          strokeWidth="1.4"
        />
        <line x1="2" y1="6" x2="14" y2="6" stroke="#F59E0B" strokeWidth="1.3" />
        <line x1="14" y1="6" x2="26" y2="14" stroke="#F59E0B" strokeWidth="1.3" />
      </svg>
    );
  }
  if (glyph === "wave") {
    return (
      <svg viewBox="0 0 28 20" className="h-5 w-7 shrink-0" aria-hidden="true">
        <path
          d="M 2 10 Q 8 2 14 10 T 26 10"
          fill="none"
          stroke="#0EA5E9"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  if (glyph === "ring") {
    return (
      <svg viewBox="0 0 24 20" className="h-5 w-6 shrink-0" aria-hidden="true">
        <polygon
          points="12,2 19,6 19,14 12,18 5,14 5,6"
          fill="#FEF9C3"
          stroke="#D97706"
          strokeWidth="1.4"
        />
        <circle cx="12" cy="10" r="3" fill="none" stroke="#D97706" strokeWidth="1.1" />
      </svg>
    );
  }
  return null;
}

export function AmbientTopicPopups() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-0 overflow-hidden select-none"
    >
      {AMBIENT_ITEMS.map((item) => {
        const style: CSSProperties & { "--popup-opacity": number } = {
          ...(item.side === "left"
            ? { left: item.offsetX }
            : { right: item.offsetX }),
          top: item.top,
          animationDuration: item.duration,
          animationDelay: item.delay,
          "--popup-opacity": item.maxOpacity,
        };

        return (
          <div
            key={item.id}
            style={style}
            className={cn(
              "crackly-ambient-popup absolute hidden items-center gap-3 rounded-2xl border bg-white/95 px-4 py-3 shadow-soft backdrop-blur-sm xl:flex",
              item.featured
                ? "border-amber-300/80 ring-1 ring-[#FEF08A]"
                : "border-zinc-200/90"
            )}
          >
            {item.glyph && <MiniGlyph glyph={item.glyph} />}

            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", item.dot)} />
                <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                  {item.tag}
                </span>
              </div>
              <p
                className={cn(
                  "mt-0.5 whitespace-nowrap text-xs font-semibold text-ink",
                  item.variant === "formula" && "font-mono text-[11px]"
                )}
              >
                {item.title}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}