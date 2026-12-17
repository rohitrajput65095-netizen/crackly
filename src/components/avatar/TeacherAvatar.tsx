"use client";

import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import type { TeacherId } from "@/types/curriculum";

interface TeacherAvatarProps {
  teacherId: TeacherId;
  size?: "sm" | "md" | "lg";
  isSpeaking?: boolean;
  showStatus?: boolean;
  className?: string;
}

const SIZE_CLASSES = {
  sm: "h-10 w-10 rounded-xl",
  md: "h-14 w-14 rounded-2xl",
  lg: "h-16 w-16 rounded-2xl sm:h-[72px] sm:w-[72px]",
};

export function TeacherAvatar({
  teacherId,
  size = "lg",
  isSpeaking = false,
  showStatus = true,
  className,
}: TeacherAvatarProps) {
  return (
    <div
      className={cn(
        "relative flex shrink-0 items-center justify-center border-2 border-ink bg-highlight shadow-[2px_2px_0px_#1A1A1A]",
        SIZE_CLASSES[size],
        className
      )}
    >
      {/* Subtle pulse ring when teacher speaks */}
      {isSpeaking && (
        <motion.span
          aria-hidden="true"
          className="pointer-events-none absolute -inset-1 rounded-[18px] border-2 border-accent"
          initial={{ opacity: 0.85, scale: 0.96 }}
          animate={{ opacity: 0, scale: 1.12 }}
          transition={{ duration: 1, repeat: Infinity, ease: "easeOut" }}
        />
      )}

      <svg
        viewBox="0 0 64 64"
        className="h-full w-full overflow-hidden rounded-[inherit]"
        role="img"
        aria-label={
          teacherId === "aarav"
            ? "Aarav Sir illustrated portrait"
            : "Ananya Ma'am illustrated portrait"
        }
      >
        {teacherId === "aarav" ? (
          <g>
            {/* Shoulders & Royal Blue shirt */}
            <path
              d="M 13 64 C 13 49, 21 44, 32 44 C 43 44, 51 49, 51 64 Z"
              fill="#2563EB"
              stroke="#1A1A1A"
              strokeWidth={2.2}
            />
            {/* Shirt collar */}
            <path
              d="M 26 44 L 32 52 L 38 44"
              fill="#FAF9F6"
              stroke="#1A1A1A"
              strokeWidth={1.8}
              strokeLinejoin="round"
            />
            {/* Neck */}
            <rect
              x={28}
              y={36}
              width={8}
              height={10}
              rx={3}
              fill="#F3C9A8"
              stroke="#1A1A1A"
              strokeWidth={1.8}
            />
            {/* Ears */}
            <circle
              cx={19}
              cy={28}
              r={3}
              fill="#F3C9A8"
              stroke="#1A1A1A"
              strokeWidth={1.8}
            />
            <circle
              cx={45}
              cy={28}
              r={3}
              fill="#F3C9A8"
              stroke="#1A1A1A"
              strokeWidth={1.8}
            />
            {/* Face */}
            <ellipse
              cx={32}
              cy={27}
              rx={13}
              ry={13.5}
              fill="#FBE0C8"
              stroke="#1A1A1A"
              strokeWidth={2.2}
            />
            {/* Neat hair */}
            <path
              d="M 19 25 C 18 13, 26 9, 34 10 C 42 10, 46 15, 45 25 C 43 19, 39 16, 32 16 C 25 16, 21 19, 19 25 Z"
              fill="#1A1A1A"
            />
            {/* Eyebrows */}
            <path
              d="M 23.5 21.5 Q 27 20.3 30 21.5"
              fill="none"
              stroke="#1A1A1A"
              strokeWidth={1.5}
              strokeLinecap="round"
            />
            <path
              d="M 34 21.5 Q 37 20.3 40.5 21.5"
              fill="none"
              stroke="#1A1A1A"
              strokeWidth={1.5}
              strokeLinecap="round"
            />
            {/* Round spectacles */}
            <circle
              cx={26.8}
              cy={27.2}
              r={4.2}
              fill="#FFFFFF"
              fillOpacity={0.55}
              stroke="#1A1A1A"
              strokeWidth={1.7}
            />
            <circle
              cx={37.2}
              cy={27.2}
              r={4.2}
              fill="#FFFFFF"
              fillOpacity={0.55}
              stroke="#1A1A1A"
              strokeWidth={1.7}
            />
            <line
              x1={31}
              y1={27.2}
              x2={33}
              y2={27.2}
              stroke="#1A1A1A"
              strokeWidth={1.7}
            />
            {/* Eyes */}
            <circle cx={26.8} cy={27.5} r={1.3} fill="#1A1A1A" />
            <circle cx={37.2} cy={27.5} r={1.3} fill="#1A1A1A" />
            {/* Mouth */}
            {isSpeaking ? (
              <motion.ellipse
                cx={32}
                cy={34.8}
                rx={2.7}
                ry={2}
                fill="#1A1A1A"
                animate={{ ry: [1, 2.7, 1.3, 2.4, 1] }}
                transition={{ duration: 0.45, repeat: Infinity }}
              />
            ) : (
              <path
                d="M 28.5 34 Q 32 37.2 35.5 34"
                fill="none"
                stroke="#1A1A1A"
                strokeWidth={1.9}
                strokeLinecap="round"
              />
            )}
          </g>
        ) : (
          <g>
            {/* Back hair */}
            <path
              d="M 16 26 C 15 11, 24 8, 32 8 C 40 8, 49 11, 48 26 L 49 45 C 49 48, 45 50, 42 47 L 22 47 C 19 50, 15 48, 15 45 Z"
              fill="#1A1A1A"
            />
            {/* Shoulders & Warm Paper kurta */}
            <path
              d="M 13 64 C 13 49, 21 44, 32 44 C 43 44, 51 49, 51 64 Z"
              fill="#FAF9F6"
              stroke="#1A1A1A"
              strokeWidth={2.2}
            />
            {/* Royal Blue neckline trim */}
            <path
              d="M 24.5 44.5 Q 32 53 39.5 44.5"
              fill="none"
              stroke="#2563EB"
              strokeWidth={3.5}
              strokeLinecap="round"
            />
            <path
              d="M 24.5 44.5 Q 32 53 39.5 44.5"
              fill="none"
              stroke="#1A1A1A"
              strokeWidth={1.2}
              strokeLinecap="round"
            />
            {/* Neck */}
            <rect
              x={28}
              y={36}
              width={8}
              height={10}
              rx={3}
              fill="#F3C9A8"
              stroke="#1A1A1A"
              strokeWidth={1.8}
            />
            {/* Face */}
            <ellipse
              cx={32}
              cy={27}
              rx={12.5}
              ry={13.5}
              fill="#FBE0C8"
              stroke="#1A1A1A"
              strokeWidth={2.2}
            />
            {/* Subtle earrings */}
            <circle
              cx={19.4}
              cy={31.2}
              r={1.7}
              fill="#FDE047"
              stroke="#1A1A1A"
              strokeWidth={1.2}
            />
            <circle
              cx={44.6}
              cy={31.2}
              r={1.7}
              fill="#FDE047"
              stroke="#1A1A1A"
              strokeWidth={1.2}
            />
            {/* Front hair framing face */}
            <path
              d="M 19.5 25 C 20 14, 27 11.5, 34 11.5 C 41 11.5, 44.5 15.5, 44.5 25 C 42 19, 37 16.5, 31 16.5 C 25 16.5, 21.5 19.5, 19.5 25 Z"
              fill="#1A1A1A"
            />
            {/* Tiny bindi */}
            <circle cx={32} cy={22.2} r={1} fill="#991B1B" />
            {/* Eyebrows */}
            <path
              d="M 23.8 24 Q 26.8 22.8 29.5 24"
              fill="none"
              stroke="#1A1A1A"
              strokeWidth={1.4}
              strokeLinecap="round"
            />
            <path
              d="M 34.5 24 Q 37.2 22.8 40.2 24"
              fill="none"
              stroke="#1A1A1A"
              strokeWidth={1.4}
              strokeLinecap="round"
            />
            {/* Eyes + catchlights */}
            <circle cx={26.6} cy={27.4} r={1.6} fill="#1A1A1A" />
            <circle cx={26.1} cy={26.9} r={0.5} fill="#FFFFFF" />
            <circle cx={37.4} cy={27.4} r={1.6} fill="#1A1A1A" />
            <circle cx={36.9} cy={26.9} r={0.5} fill="#FFFFFF" />
            {/* Warm subtle cheek tint */}
            <ellipse
              cx={23.2}
              cy={31}
              rx={2.1}
              ry={1.1}
              fill="#F59E0B"
              fillOpacity={0.28}
            />
            <ellipse
              cx={40.8}
              cy={31}
              rx={2.1}
              ry={1.1}
              fill="#F59E0B"
              fillOpacity={0.28}
            />
            {/* Mouth */}
            {isSpeaking ? (
              <motion.ellipse
                cx={32}
                cy={34.8}
                rx={2.6}
                ry={2}
                fill="#1A1A1A"
                animate={{ ry: [1, 2.6, 1.3, 2.2, 1] }}
                transition={{ duration: 0.45, repeat: Infinity }}
              />
            ) : (
              <path
                d="M 28.5 34 Q 32 37.2 35.5 34"
                fill="none"
                stroke="#1A1A1A"
                strokeWidth={1.9}
                strokeLinecap="round"
              />
            )}
          </g>
        )}
      </svg>

      {showStatus && (
        <span
          className={cn(
            "absolute -bottom-1 -right-1 h-4 w-4 rounded-full border-2 border-paper-surface",
            isSpeaking ? "bg-accent" : "bg-emerald-500"
          )}
        />
      )}
    </div>
  );
}