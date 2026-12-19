"use client";

import { useMemo, useState } from "react";
import { Pause, PenTool, Play, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

type HeartPartId =
  | "vena_cava"
  | "right_atrium"
  | "right_ventricle"
  | "pulmonary_artery"
  | "lungs"
  | "pulmonary_vein"
  | "left_atrium"
  | "left_ventricle"
  | "aorta"
  | "septum"
  | "valves";

interface PartMeta {
  id: HeartPartId;
  label: string;
  role: string;
  stepHint: number;
}

const HEART_PARTS: Record<HeartPartId, PartMeta> = {
  vena_cava: {
    id: "vena_cava",
    label: "Superior & Inferior Vena Cava",
    role: "Poori body se deoxygenated (CO2-rich) blood laakar Right Atrium me daalti hain.",
    stepHint: 0,
  },
  right_atrium: {
    id: "right_atrium",
    label: "Right Atrium (RA)",
    role: "Body ka deoxygenated blood receive karta hai aur Tricuspid Valve ke through Right Ventricle me bhejta hai.",
    stepHint: 0,
  },
  right_ventricle: {
    id: "right_ventricle",
    label: "Right Ventricle (RV)",
    role: "Deoxygenated blood ko Pulmonary Artery ke through Lungs tak pump karta hai.",
    stepHint: 1,
  },
  pulmonary_artery: {
    id: "pulmonary_artery",
    label: "Pulmonary Artery",
    role: "Deoxygenated blood ko Right Ventricle se Lungs tak le jaati hai (oxygenation ke liye).",
    stepHint: 1,
  },
  lungs: {
    id: "lungs",
    label: "Lungs (Pulmonary Capillaries)",
    role: "Yahan blood CO2 chhodta hai aur fresh O2 lekar oxygenated (red) ban jata hai.",
    stepHint: 1,
  },
  pulmonary_vein: {
    id: "pulmonary_vein",
    label: "Pulmonary Veins",
    role: "Lungs se fresh oxygenated blood lekar seedha Left Atrium me laati hain.",
    stepHint: 2,
  },
  left_atrium: {
    id: "left_atrium",
    label: "Left Atrium (LA)",
    role: "Lungs se aaya oxygenated blood receive karta hai aur Bicuspid (Mitral) Valve se Left Ventricle me bhejta hai.",
    stepHint: 2,
  },
  left_ventricle: {
    id: "left_ventricle",
    label: "Left Ventricle (LV)",
    role: "Sabse thick muscular wall wala chamber — oxygenated blood ko high pressure se Aorta me pump karta hai.",
    stepHint: 3,
  },
  aorta: {
    id: "aorta",
    label: "Aorta",
    role: "Body ki sabse badi artery — oxygenated blood ko Left Ventricle se poori body ke organs tak pahunchati hai.",
    stepHint: 3,
  },
  septum: {
    id: "septum",
    label: "Interventricular Septum",
    role: "Beech ki muscular deewar jo left (oxygenated) aur right (deoxygenated) blood ko kabhi mix nahi hone deti.",
    stepHint: 0,
  },
  valves: {
    id: "valves",
    label: "Tricuspid & Bicuspid Valves",
    role: "One-way gates jo blood ko hamesha aage (Atrium → Ventricle) jaane dete hain, backflow rokte hain.",
    stepHint: 0,
  },
};

function resolveActiveParts(
  stepIndex: number,
  focusText?: string | null
): HeartPartId[] {
  const f = (focusText ?? "").toLowerCase();
  const matched: HeartPartId[] = [];

  if (/vena\s*cava|svc|ivc/.test(f)) matched.push("vena_cava", "right_atrium");
  if (/right\s*atrium|\bra\b/.test(f)) matched.push("right_atrium", "vena_cava");
  if (/right\s*ventricle|\brv\b/.test(f))
    matched.push("right_ventricle", "pulmonary_artery");
  if (/pulmonary\s*arter|pulmonary\s*trunk/.test(f))
    matched.push("pulmonary_artery", "right_ventricle", "lungs");
  if (/lung|oxygenat/.test(f))
    matched.push("lungs", "pulmonary_artery", "pulmonary_vein");
  if (/pulmonary\s*vein/.test(f)) matched.push("pulmonary_vein", "left_atrium");
  if (/left\s*atrium|\bla\b/.test(f)) matched.push("left_atrium", "pulmonary_vein");
  if (/left\s*ventricle|\blv\b/.test(f)) matched.push("left_ventricle", "aorta");
  if (/aorta|systemic/.test(f)) matched.push("aorta", "left_ventricle");
  if (/septum/.test(f)) matched.push("septum");
  if (/valve|tricuspid|bicuspid|mitral|semilunar/.test(f)) matched.push("valves");

  if (matched.length > 0) return Array.from(new Set(matched));

  // Default step-based Double Circulation progression
  const idx = Math.max(0, Math.min(3, stepIndex));
  if (idx === 0) return ["vena_cava", "right_atrium", "valves"];
  if (idx === 1) return ["right_ventricle", "pulmonary_artery", "lungs"];
  if (idx === 2) return ["lungs", "pulmonary_vein", "left_atrium"];
  return ["left_ventricle", "aorta"];
}

export function HeartCirculationSim({
  activeStepIndex = 0,
  activeFocus,
  onSelectLabel,
}: {
  activeStepIndex?: number;
  activeFocus?: string | null;
  onSelectLabel?: (label: string) => void;
}) {
  const [pencilMode, setPencilMode] = useState(true);
  const [flowRunning, setFlowRunning] = useState(true);
  const [manualPart, setManualPart] = useState<HeartPartId | null>(null);

  const syncedParts = useMemo(
    () => resolveActiveParts(activeStepIndex, activeFocus),
    [activeStepIndex, activeFocus]
  );

  const highlightedParts = manualPart ? [manualPart] : syncedParts;
  const isLit = (part: HeartPartId) => highlightedParts.includes(part);
  const primaryPart = HEART_PARTS[highlightedParts[0] ?? "right_atrium"];

  const stepStage = Math.max(0, Math.min(3, activeStepIndex));
  const deoxActive =
    highlightedParts.includes("vena_cava") ||
    highlightedParts.includes("right_atrium") ||
    highlightedParts.includes("right_ventricle") ||
    highlightedParts.includes("pulmonary_artery") ||
    stepStage <= 1;
  const oxActive =
    highlightedParts.includes("pulmonary_vein") ||
    highlightedParts.includes("left_atrium") ||
    highlightedParts.includes("left_ventricle") ||
    highlightedParts.includes("aorta") ||
    stepStage >= 2;

  const handleClickPart = (id: HeartPartId) => {
    setManualPart((prev) => (prev === id ? null : id));
    onSelectLabel?.(HEART_PARTS[id].label);
  };

  // Colors adapt smoothly between Graphite Pencil Notebook Mode & Textbook Color Mode
  const strokeInk = pencilMode ? "#262626" : "#1E293B";
  const rightChamberFill = pencilMode ? "#EBF2FA" : "#DBEAFE";
  const leftChamberFill = pencilMode ? "#FCEEEF" : "#FEE2E2";
  const wallFill = pencilMode ? "#F5F2EB" : "#FDE2E2";
  const glowFill = "#FEF08A";

  return (
    <div className="flex w-full flex-col gap-3">
      {/* Top Mini Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold">
          <span className="inline-flex items-center gap-1.5 text-blue-700">
            <span className="h-2.5 w-2.5 rounded-full bg-blue-600" />
            Deoxygenated (CO₂)
          </span>
          <span className="inline-flex items-center gap-1.5 text-rose-700">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-600" />
            Oxygenated (O₂)
          </span>
          <span className="inline-flex items-center gap-1.5 text-amber-800">
            <span className="h-2.5 w-2.5 rounded-full border border-amber-600 bg-yellow-300" />
            Active Part
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setPencilMode((p) => !p)}
            className={cn(
              "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold transition",
              pencilMode
                ? "border-ink bg-ink text-paper"
                : "border-paper-line bg-white text-ink hover:border-ink"
            )}
          >
            <PenTool className="h-3 w-3" />
            {pencilMode ? "Pencil Sketch" : "Color View"}
          </button>

          <button
            type="button"
            onClick={() => setFlowRunning((p) => !p)}
            className="inline-flex items-center gap-1 rounded-full border border-paper-line bg-white px-2.5 py-1 text-[11px] font-bold text-ink hover:border-ink"
          >
            {flowRunning ? (
              <>
                <Pause className="h-3 w-3" /> Pause Flow
              </>
            ) : (
              <>
                <Play className="h-3 w-3" /> Play Flow
              </>
            )}
          </button>
        </div>
      </div>

      {/* Interactive Hand-Drawn Pencil-Style Sectional Heart SVG */}
      <div className="relative overflow-hidden rounded-2xl border border-paper-line bg-[#FAF9F6]">
        <svg
          viewBox="0 0 760 500"
          className="h-auto w-full select-none"
          role="img"
          aria-label="Sectional Human Heart and Double Circulation Interactive Diagram"
        >
          <defs>
            {/* Subtle graphite pencil displacement filter */}
            <filter id="pencilStroke" x="-5%" y="-5%" width="110%" height="110%">
              <feTurbulence
                type="fractalNoise"
                baseFrequency="0.04"
                numOctaves="2"
                result="noise"
              />
              <feDisplacementMap
                in="SourceGraphic"
                in2="noise"
                scale={pencilMode ? "1.6" : "0"}
              />
            </filter>

            {/* Notebook cross-hatch pencil shading pattern */}
            <pattern
              id="pencilHatch"
              width="6"
              height="6"
              patternTransform="rotate(35 0 0)"
              patternUnits="userSpaceOnUse"
            >
              <line
                x1="0"
                y1="0"
                x2="0"
                y2="6"
                stroke="#1A1A1A"
                strokeOpacity={pencilMode ? "0.09" : "0.03"}
                strokeWidth="1"
              />
            </pattern>

            <marker
              id="arrBlue"
              viewBox="0 0 10 10"
              refX="7"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#2563EB" />
            </marker>
            <marker
              id="arrRed"
              viewBox="0 0 10 10"
              refX="7"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#DC2626" />
            </marker>
          </defs>

          {/* Warm Notebook Background */}
          <rect width="760" height="500" fill="#FAF9F6" />

          {/* Subtle notebook graph lines in pencil mode */}
          {pencilMode && (
            <g stroke="#E7E5E4" strokeWidth="0.6" opacity="0.55">
              {Array.from({ length: 16 }).map((_, i) => (
                <line
                  key={`h-${i}`}
                  x1="0"
                  y1={(i + 1) * 30}
                  x2="760"
                  y2={(i + 1) * 30}
                />
              ))}
            </g>
          )}

          {/* TOP NODE: LUNGS (PULMONARY CAPILLARIES) */}
          <g
            onClick={() => handleClickPart("lungs")}
            className="cursor-pointer"
            filter="url(#pencilStroke)"
          >
            <rect
              x="265"
              y="16"
              width="230"
              height="54"
              rx="22"
              fill={isLit("lungs") ? glowFill : "#FFFFFF"}
              stroke={isLit("lungs") ? "#D97706" : strokeInk}
              strokeWidth={isLit("lungs") ? "3" : "2"}
            />
            <text
              x="380"
              y="39"
              textAnchor="middle"
              fontSize="13"
              fontWeight="800"
              fill="#1A1A1A"
            >
              LUNGS (Pulmonary Capillaries)
            </text>
            <text
              x="380"
              y="56"
              textAnchor="middle"
              fontSize="10.5"
              fontWeight="600"
              fill="#57534E"
            >
              CO₂ Out • Fresh O₂ In (Oxygenation)
            </text>
          </g>

          {/* BOTTOM NODE: BODY TISSUES */}
          <g filter="url(#pencilStroke)">
            <rect
              x="265"
              y="436"
              width="230"
              height="48"
              rx="20"
              fill="#FFFFFF"
              stroke={strokeInk}
              strokeWidth="2"
            />
            <text
              x="380"
              y="457"
              textAnchor="middle"
              fontSize="12.5"
              fontWeight="800"
              fill="#1A1A1A"
            >
              BODY TISSUES &amp; ORGANS
            </text>
            <text
              x="380"
              y="473"
              textAnchor="middle"
              fontSize="10.5"
              fontWeight="600"
              fill="#57534E"
            >
              Uses O₂ • Releases CO₂
            </text>
          </g>

          {/* OUTER HEART MUSCULAR WALL */}
          <g filter="url(#pencilStroke)">
            <path
              d="M 380 150 C 310 118, 222 162, 232 252 C 240 328, 305 385, 380 412 C 455 385, 520 328, 528 252 C 538 162, 450 118, 380 150 Z"
              fill={wallFill}
              stroke={strokeInk}
              strokeWidth="2.6"
            />
            <path
              d="M 380 150 C 310 118, 222 162, 232 252 C 240 328, 305 385, 380 412 C 455 385, 520 328, 528 252 C 538 162, 450 118, 380 150 Z"
              fill="url(#pencilHatch)"
            />
          </g>

          {/* 4 INTERNAL CHAMBERS (Clickable + Highlightable) */}
          <g filter="url(#pencilStroke)">
            {/* RIGHT ATRIUM (Viewer's Left Top) */}
            <path
              onClick={() => handleClickPart("right_atrium")}
              className="cursor-pointer transition-opacity hover:opacity-90"
              d="M 262 184 C 254 220, 266 250, 305 256 L 368 256 L 368 170 C 325 152, 272 160, 262 184 Z"
              fill={isLit("right_atrium") ? glowFill : rightChamberFill}
              stroke={isLit("right_atrium") ? "#D97706" : strokeInk}
              strokeWidth={isLit("right_atrium") ? "3" : "2"}
            />
            <text
              x="312"
              y="211"
              textAnchor="middle"
              fontSize="12"
              fontWeight="800"
              fill="#1E3A8A"
              pointerEvents="none"
            >
              Right
            </text>
            <text
              x="312"
              y="226"
              textAnchor="middle"
              fontSize="12"
              fontWeight="800"
              fill="#1E3A8A"
              pointerEvents="none"
            >
              Atrium
            </text>

            {/* RIGHT VENTRICLE (Viewer's Left Bottom) */}
            <path
              onClick={() => handleClickPart("right_ventricle")}
              className="cursor-pointer transition-opacity hover:opacity-90"
              d="M 272 272 C 276 324, 316 368, 368 386 L 368 272 Z"
              fill={isLit("right_ventricle") ? glowFill : rightChamberFill}
              stroke={isLit("right_ventricle") ? "#D97706" : strokeInk}
              strokeWidth={isLit("right_ventricle") ? "3" : "2"}
            />
            <text
              x="324"
              y="322"
              textAnchor="middle"
              fontSize="11.5"
              fontWeight="800"
              fill="#1E3A8A"
              pointerEvents="none"
            >
              Right
            </text>
            <text
              x="324"
              y="337"
              textAnchor="middle"
              fontSize="11.5"
              fontWeight="800"
              fill="#1E3A8A"
              pointerEvents="none"
            >
              Ventricle
            </text>

            {/* LEFT ATRIUM (Viewer's Right Top) */}
            <path
              onClick={() => handleClickPart("left_atrium")}
              className="cursor-pointer transition-opacity hover:opacity-90"
              d="M 498 184 C 506 220, 494 250, 455 256 L 392 256 L 392 170 C 435 152, 488 160, 498 184 Z"
              fill={isLit("left_atrium") ? glowFill : leftChamberFill}
              stroke={isLit("left_atrium") ? "#D97706" : strokeInk}
              strokeWidth={isLit("left_atrium") ? "3" : "2"}
            />
            <text
              x="448"
              y="211"
              textAnchor="middle"
              fontSize="12"
              fontWeight="800"
              fill="#991B1B"
              pointerEvents="none"
            >
              Left
            </text>
            <text
              x="448"
              y="226"
              textAnchor="middle"
              fontSize="12"
              fontWeight="800"
              fill="#991B1B"
              pointerEvents="none"
            >
              Atrium
            </text>

            {/* LEFT VENTRICLE (Viewer's Right Bottom — thicker wall) */}
            <path
              onClick={() => handleClickPart("left_ventricle")}
              className="cursor-pointer transition-opacity hover:opacity-90"
              d="M 488 272 C 484 324, 444 368, 392 386 L 392 272 Z"
              fill={isLit("left_ventricle") ? glowFill : leftChamberFill}
              stroke={isLit("left_ventricle") ? "#D97706" : strokeInk}
              strokeWidth={isLit("left_ventricle") ? "3" : "2"}
            />
            <text
              x="436"
              y="322"
              textAnchor="middle"
              fontSize="11.5"
              fontWeight="800"
              fill="#991B1B"
              pointerEvents="none"
            >
              Left
            </text>
            <text
              x="436"
              y="337"
              textAnchor="middle"
              fontSize="11.5"
              fontWeight="800"
              fill="#991B1B"
              pointerEvents="none"
            >
              Ventricle
            </text>

            {/* SEPTUM (Dividing Wall) */}
            <rect
              onClick={() => handleClickPart("septum")}
              className="cursor-pointer"
              x="371"
              y="168"
              width="18"
              height="226"
              rx="7"
              fill={isLit("septum") ? glowFill : "#E7E5E4"}
              stroke={isLit("septum") ? "#D97706" : strokeInk}
              strokeWidth={isLit("septum") ? "2.6" : "1.8"}
            />
            <text
              x="380"
              y="292"
              textAnchor="middle"
              fontSize="9.5"
              fontWeight="800"
              fill="#1A1A1A"
              transform="rotate(-90 380 292)"
              pointerEvents="none"
            >
              SEPTUM
            </text>

            {/* TRICUSPID & BICUSPID VALVES */}
            <g onClick={() => handleClickPart("valves")} className="cursor-pointer">
              <path
                d="M 304 256 L 316 271 L 328 256"
                fill="none"
                stroke={isLit("valves") ? "#D97706" : "#1D4ED8"}
                strokeWidth={isLit("valves") ? "3.5" : "2.4"}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M 432 256 L 444 271 L 456 256"
                fill="none"
                stroke={isLit("valves") ? "#D97706" : "#DC2626"}
                strokeWidth={isLit("valves") ? "3.5" : "2.4"}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </g>
          </g>

          {/* BLOOD VESSEL PATHWAYS (DOUBLE CIRCULATION CIRCUIT) */}
          {/* 1. Vena Cava: Body Tissues -> Right Atrium (Blue) */}
          <path
            id="path-vena-cava"
            onClick={() => handleClickPart("vena_cava")}
            className="cursor-pointer"
            d="M 265 460 L 148 460 C 118 460, 118 430, 118 398 L 118 228 C 118 198, 142 198, 178 198 L 266 198"
            fill="none"
            stroke={isLit("vena_cava") ? "#D97706" : "#2563EB"}
            strokeWidth={isLit("vena_cava") ? "6" : "4"}
            strokeLinecap="round"
            markerEnd="url(#arrBlue)"
            opacity={deoxActive ? 1 : 0.45}
          />

          {/* 1b. Internal RA -> RV drop */}
          <path
            id="path-ra-rv"
            d="M 316 232 L 316 300"
            fill="none"
            stroke="#2563EB"
            strokeWidth="2.4"
            strokeDasharray="4 4"
            markerEnd="url(#arrBlue)"
            opacity={deoxActive ? 0.95 : 0.4}
          />

          {/* 2. Pulmonary Artery: Right Ventricle -> Lungs (Blue) */}
          <path
            id="path-pulm-artery"
            onClick={() => handleClickPart("pulmonary_artery")}
            className="cursor-pointer"
            d="M 294 344 L 182 344 C 154 344, 154 318, 154 286 L 154 78 C 154 44, 180 44, 214 44 L 260 44"
            fill="none"
            stroke={isLit("pulmonary_artery") ? "#D97706" : "#2563EB"}
            strokeWidth={isLit("pulmonary_artery") ? "6" : "4"}
            strokeLinecap="round"
            markerEnd="url(#arrBlue)"
            opacity={deoxActive ? 1 : 0.45}
          />

          {/* 3. Pulmonary Vein: Lungs -> Left Atrium (Red) */}
          <path
            id="path-pulm-vein"
            onClick={() => handleClickPart("pulmonary_vein")}
            className="cursor-pointer"
            d="M 498 44 L 570 44 C 602 44, 602 70, 602 102 L 602 174 C 602 198, 582 198, 550 198 L 494 198"
            fill="none"
            stroke={isLit("pulmonary_vein") ? "#D97706" : "#DC2626"}
            strokeWidth={isLit("pulmonary_vein") ? "6" : "4"}
            strokeLinecap="round"
            markerEnd="url(#arrRed)"
            opacity={oxActive ? 1 : 0.45}
          />

          {/* 3b. Internal LA -> LV drop */}
          <path
            id="path-la-lv"
            d="M 444 232 L 444 300"
            fill="none"
            stroke="#DC2626"
            strokeWidth="2.4"
            strokeDasharray="4 4"
            markerEnd="url(#arrRed)"
            opacity={oxActive ? 0.95 : 0.4}
          />

          {/* 4. Aorta: Left Ventricle -> Body Tissues (Red) */}
          <path
            id="path-aorta"
            onClick={() => handleClickPart("aorta")}
            className="cursor-pointer"
            d="M 466 344 L 608 344 C 640 344, 640 368, 640 398 L 640 434 C 640 460, 616 460, 582 460 L 498 460"
            fill="none"
            stroke={isLit("aorta") ? "#D97706" : "#DC2626"}
            strokeWidth={isLit("aorta") ? "6" : "4"}
            strokeLinecap="round"
            markerEnd="url(#arrRed)"
            opacity={oxActive ? 1 : 0.45}
          />

          {/* LIVE ANIMATED BLOOD CELLS FLOWING THROUGH CIRCUIT */}
          {flowRunning && (
            <g pointerEvents="none">
              {/* Blue Blood: Vena Cava */}
              {[0, 1.3, 2.6].map((delay, i) => (
                <circle
                  key={`vc-${i}`}
                  r={isLit("vena_cava") ? 6 : 4.5}
                  fill="#1D4ED8"
                  stroke="#FFFFFF"
                  strokeWidth="1.4"
                  opacity={deoxActive ? 1 : 0.35}
                >
                  <animateMotion
                    dur="3.9s"
                    begin={`${delay}s`}
                    repeatCount="indefinite"
                    path="M 265 460 L 148 460 C 118 460, 118 430, 118 398 L 118 228 C 118 198, 142 198, 178 198 L 266 198"
                  />
                </circle>
              ))}

              {/* Blue Blood: Pulmonary Artery */}
              {[0.2, 1.5, 2.8].map((delay, i) => (
                <circle
                  key={`pa-${i}`}
                  r={isLit("pulmonary_artery") ? 6 : 4.5}
                  fill="#1D4ED8"
                  stroke="#FFFFFF"
                  strokeWidth="1.4"
                  opacity={deoxActive ? 1 : 0.35}
                >
                  <animateMotion
                    dur="3.9s"
                    begin={`${delay}s`}
                    repeatCount="indefinite"
                    path="M 294 344 L 182 344 C 154 344, 154 318, 154 286 L 154 78 C 154 44, 180 44, 214 44 L 260 44"
                  />
                </circle>
              ))}

              {/* Red Blood: Pulmonary Vein */}
              {[0, 1.1, 2.2].map((delay, i) => (
                <circle
                  key={`pv-${i}`}
                  r={isLit("pulmonary_vein") ? 6 : 4.5}
                  fill="#DC2626"
                  stroke="#FFFFFF"
                  strokeWidth="1.4"
                  opacity={oxActive ? 1 : 0.35}
                >
                  <animateMotion
                    dur="3.3s"
                    begin={`${delay}s`}
                    repeatCount="indefinite"
                    path="M 498 44 L 570 44 C 602 44, 602 70, 602 102 L 602 174 C 602 198, 582 198, 550 198 L 494 198"
                  />
                </circle>
              ))}

              {/* Red Blood: Aorta */}
              {[0.3, 1.4, 2.5].map((delay, i) => (
                <circle
                  key={`ao-${i}`}
                  r={isLit("aorta") ? 6 : 4.5}
                  fill="#DC2626"
                  stroke="#FFFFFF"
                  strokeWidth="1.4"
                  opacity={oxActive ? 1 : 0.35}
                >
                  <animateMotion
                    dur="3.3s"
                    begin={`${delay}s`}
                    repeatCount="indefinite"
                    path="M 466 344 L 608 344 C 640 344, 640 368, 640 398 L 640 434 C 640 460, 616 460, 582 460 L 498 460"
                  />
                </circle>
              ))}
            </g>
          )}

          {/* CRISP TEXTBOOK LABELS WITH NUMBERED STAGE BADGES */}
          {/* Label 1: Vena Cava */}
          <g onClick={() => handleClickPart("vena_cava")} className="cursor-pointer">
            <rect
              x="12"
              y="374"
              width="94"
              height="42"
              rx="10"
              fill={isLit("vena_cava") ? glowFill : "#FFFFFF"}
              stroke={isLit("vena_cava") ? "#D97706" : "#CBD5E1"}
              strokeWidth="1.5"
            />
            <text x="59" y="392" textAnchor="middle" fontSize="11" fontWeight="800" fill="#1E3A8A">
              1. Vena Cava
            </text>
            <text x="59" y="407" textAnchor="middle" fontSize="9.5" fontWeight="600" fill="#57534E">
              Body → RA
            </text>
          </g>

          {/* Label 2: Pulmonary Artery */}
          <g
            onClick={() => handleClickPart("pulmonary_artery")}
            className="cursor-pointer"
          >
            <rect
              x="12"
              y="88"
              width="126"
              height="42"
              rx="10"
              fill={isLit("pulmonary_artery") ? glowFill : "#FFFFFF"}
              stroke={isLit("pulmonary_artery") ? "#D97706" : "#CBD5E1"}
              strokeWidth="1.5"
            />
            <text x="75" y="106" textAnchor="middle" fontSize="11" fontWeight="800" fill="#1E3A8A">
              2. Pulmonary Artery
            </text>
            <text x="75" y="121" textAnchor="middle" fontSize="9.5" fontWeight="600" fill="#57534E">
              RV → Lungs (CO₂)
            </text>
          </g>

          {/* Label 3: Pulmonary Vein */}
          <g
            onClick={() => handleClickPart("pulmonary_vein")}
            className="cursor-pointer"
          >
            <rect
              x="618"
              y="88"
              width="128"
              height="42"
              rx="10"
              fill={isLit("pulmonary_vein") ? glowFill : "#FFFFFF"}
              stroke={isLit("pulmonary_vein") ? "#D97706" : "#CBD5E1"}
              strokeWidth="1.5"
            />
            <text x="682" y="106" textAnchor="middle" fontSize="11" fontWeight="800" fill="#991B1B">
              3. Pulmonary Vein
            </text>
            <text x="682" y="121" textAnchor="middle" fontSize="9.5" fontWeight="600" fill="#57534E">
              Lungs → LA (O₂)
            </text>
          </g>

          {/* Label 4: Aorta */}
          <g onClick={() => handleClickPart("aorta")} className="cursor-pointer">
            <rect
              x="654"
              y="374"
              width="94"
              height="42"
              rx="10"
              fill={isLit("aorta") ? glowFill : "#FFFFFF"}
              stroke={isLit("aorta") ? "#D97706" : "#CBD5E1"}
              strokeWidth="1.5"
            />
            <text x="701" y="392" textAnchor="middle" fontSize="11" fontWeight="800" fill="#991B1B">
              4. Aorta
            </text>
            <text x="701" y="407" textAnchor="middle" fontSize="9.5" fontWeight="600" fill="#57534E">
              LV → Body
            </text>
          </g>

          {/* Valve small callouts */}
          <text
            x="230"
            y="269"
            textAnchor="end"
            fontSize="9.5"
            fontWeight="700"
            fill="#57534E"
          >
            Tricuspid Valve
          </text>
          <text
            x="530"
            y="269"
            textAnchor="start"
            fontSize="9.5"
            fontWeight="700"
            fill="#57534E"
          >
            Bicuspid (Mitral)
          </text>
        </svg>
      </div>

      {/* Live Highlighted Part Spotlight Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50/80 px-3.5 py-2.5 text-xs">
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 font-extrabold text-amber-950">
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-amber-700" />
            Highlighted Now: {primaryPart.label}
          </p>
          <p className="mt-0.5 text-ink/90">{primaryPart.role}</p>
        </div>
        {manualPart && (
          <button
            type="button"
            onClick={() => setManualPart(null)}
            className="shrink-0 rounded-full border border-amber-400 bg-white px-2.5 py-1 text-[10.5px] font-bold text-amber-950 hover:bg-amber-100"
          >
            Sync with Teacher
          </button>
        )}
      </div>
    </div>
  );
}