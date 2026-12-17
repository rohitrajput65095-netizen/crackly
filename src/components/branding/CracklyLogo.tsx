"use client";

import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

interface CracklyLogoProps {
  size?: "sm" | "md" | "lg";
  animate?: boolean;
  showWordmark?: boolean;
  showTagline?: boolean;
  className?: string;
}

const SIZE_MAP = {
  sm: { icon: 32, text: "text-lg", tag: "text-[11px]" },
  md: { icon: 40, text: "text-xl", tag: "text-xs" },
  lg: { icon: 76, text: "text-4xl sm:text-5xl", tag: "text-sm sm:text-base" },
};

export function CracklyLogo({
  size = "md",
  animate = true,
  showWordmark = true,
  showTagline = false,
  className,
}: CracklyLogoProps) {
  const s = SIZE_MAP[size];
  const drawEase = [0.22, 1, 0.36, 1] as const;

  return (
    <div
      className={cn(
        "inline-flex select-none items-center",
        size === "lg" ? "flex-col gap-3 text-center" : "gap-2.5",
        className
      )}
    >
      <svg
        width={s.icon}
        height={s.icon}
        viewBox="0 0 64 64"
        fill="none"
        role="img"
        aria-label="Crackly pencil spark logo"
        className="shrink-0 overflow-visible"
      >
        {/* Subtle paper baseline sketch */}
        <motion.path
          d="M 10 56 Q 32 54 54 56"
          stroke="#1A1A1A"
          strokeOpacity={0.22}
          strokeWidth={2}
          strokeLinecap="round"
          initial={animate ? { pathLength: 0, opacity: 0 } : false}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={{ duration: 0.5, delay: 0.55, ease: drawEase }}
        />

        {/* HB Pencil rotated at -45 deg (tip lands at ~44,20) */}
        <g transform="rotate(-45 30 34)">
          {/* Soft yellow fill accent on pencil barrel */}
          <motion.rect
            x={16}
            y={28}
            width={22}
            height={12}
            fill="#FDE047"
            fillOpacity={0.65}
            initial={animate ? { opacity: 0 } : false}
            animate={{ opacity: 0.65 }}
            transition={{ duration: 0.35, delay: 0.7 }}
          />

          {/* Eraser cap */}
          <motion.path
            d="M 12 28 H 9 A 3 3 0 0 0 6 31 V 37 A 3 3 0 0 0 9 40 H 12 Z"
            fill="#E5E2D9"
            stroke="#1A1A1A"
            strokeWidth={2.2}
            strokeLinejoin="round"
            initial={animate ? { pathLength: 0 } : false}
            animate={{ pathLength: 1 }}
            transition={{ duration: 0.4, ease: drawEase }}
          />

          {/* Ferrule band */}
          <motion.rect
            x={12}
            y={28}
            width={4}
            height={12}
            fill="#2563EB"
            fillOpacity={0.85}
            stroke="#1A1A1A"
            strokeWidth={2.2}
            initial={animate ? { opacity: 0 } : false}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.25, delay: 0.25 }}
          />

          {/* Pencil body outline */}
          <motion.path
            d="M 16 28 H 38 V 40 H 16 Z"
            stroke="#1A1A1A"
            strokeWidth={2.2}
            strokeLinejoin="round"
            initial={animate ? { pathLength: 0 } : false}
            animate={{ pathLength: 1 }}
            transition={{ duration: 0.55, delay: 0.1, ease: drawEase }}
          />

          {/* Inner facet lines (classic HB hex pencil look) */}
          <motion.path
            d="M 16 32 H 38 M 16 36 H 38"
            stroke="#1A1A1A"
            strokeWidth={1.3}
            strokeOpacity={0.65}
            initial={animate ? { pathLength: 0 } : false}
            animate={{ pathLength: 1 }}
            transition={{ duration: 0.45, delay: 0.35, ease: drawEase }}
          />

          {/* Sharpened wooden cone */}
          <motion.path
            d="M 38 28 L 50 34 L 38 40 Z"
            fill="#FAF9F6"
            stroke="#1A1A1A"
            strokeWidth={2.2}
            strokeLinejoin="round"
            initial={animate ? { pathLength: 0 } : false}
            animate={{ pathLength: 1 }}
            transition={{ duration: 0.45, delay: 0.4, ease: drawEase }}
          />

          {/* Graphite tip */}
          <motion.path
            d="M 46 32 L 50 34 L 46 36 Z"
            fill="#1A1A1A"
            initial={animate ? { opacity: 0 } : false}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.2, delay: 0.65 }}
          />
        </g>

        {/* Main highlighter yellow spark */}
        <motion.path
          d="M 50 6 L 51.8 12.2 L 58 14 L 51.8 15.8 L 50 22 L 48.2 15.8 L 42 14 L 48.2 12.2 Z"
          fill="#FDE047"
          stroke="#1A1A1A"
          strokeWidth={1.8}
          strokeLinejoin="round"
          initial={animate ? { scale: 0, opacity: 0, rotate: -25 } : false}
          animate={{ scale: 1, opacity: 1, rotate: 0 }}
          transition={{ duration: 0.45, delay: 0.78, ease: drawEase }}
          style={{ transformOrigin: "50px 14px" }}
        />

        {/* Tiny companion spark accents */}
        <motion.circle
          cx={56}
          cy={25}
          r={2}
          fill="#2563EB"
          initial={animate ? { scale: 0, opacity: 0 } : false}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.25, delay: 0.95 }}
        />
        <motion.circle
          cx={38}
          cy={8}
          r={1.6}
          fill="#1A1A1A"
          initial={animate ? { scale: 0, opacity: 0 } : false}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.25, delay: 1.0 }}
        />
      </svg>

      {showWordmark && (
        <div className={cn(size === "lg" ? "space-y-1.5" : "leading-none")}>
          <motion.span
            className={cn(
              "block font-extrabold tracking-tight text-ink",
              s.text
            )}
            initial={animate ? { opacity: 0, y: 6 } : false}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.35, ease: drawEase }}
          >
            Crackly
            <span className="ml-0.5 inline-block h-2 w-2 rounded-full bg-accent align-baseline" />
          </motion.span>
          {showTagline && (
            <motion.p
              className={cn("font-medium text-ink-muted", s.tag)}
              initial={animate ? { opacity: 0, y: 4 } : false}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.55 }}
            >
              Your Personal AI Teacher for Class 1–12
            </motion.p>
          )}
        </div>
      )}
    </div>
  );
}