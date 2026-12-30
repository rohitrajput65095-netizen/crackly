"use client";

import { useEffect, useMemo, useState } from "react";
import { RotateCcw } from "lucide-react";
import { MathText } from "@/components/math/MathText";
import type { VerificationStatus, VisualGate } from "@/lib/lessonContract";
import { analyzeProblem } from "@/lib/problemGuard";
import { cn } from "@/lib/utils";
import { validateRequestedVisual } from "@/lib/visualGate";
import type { LessonPlan } from "@/types/lesson";

export interface InteractiveLabStageProps {
  plan: LessonPlan;
  stepNumber: number;
  stepHeading: string;
  topicQuery: string;
  diagramFocus?: string | null;
  verificationStatus?: VerificationStatus;
  visualGate?: VisualGate | null;
  className?: string;
}

type LabKind =
  | "charged_spheres"
  | "photoelectric"
  | "projectile"
  | "circuit"
  | "calculus"
  | "ellipse_opt"
  | "parabola_rect"
  | "kinetics"
  | "circulation"
  | "none";

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function toPct(val: number, min: number, max: number): number {
  if (max <= min) return 50;
  return clamp(((val - min) / (max - min)) * 100, 0, 100);
}

function fromPct(pct: number, min: number, max: number): number {
  return min + (clamp(pct, 0, 100) / 100) * (max - min);
}

function getSafeClassLevel(plan: LessonPlan): number {
  const raw = (plan as { classLevel?: unknown }).classLevel;
  if (typeof raw === "number" && Number.isFinite(raw)) {
    return clamp(Math.round(raw), 1, 12);
  }
  return 11;
}

function parseParabolaParams(text: string): { a: number; b: number } {
  const m =
    /y\s*=\s*(\d+(?:\.\d+)?)\s*[-−]\s*(\d+(?:\.\d+)?)?\s*x(?:\^\{?2\}?|²)/i.exec(
      text
    );
  const a = m ? Math.max(1, Number(m[1])) : 12;
  const b = m && m[2] ? Math.max(0.1, Number(m[2])) : 1;
  return {
    a: Number.isFinite(a) ? a : 12,
    b: Number.isFinite(b) ? b : 1,
  };
}

function detectLabKind(
  plan: LessonPlan,
  topicQuery: string,
  verificationStatus?: VerificationStatus,
  visualGate?: VisualGate | null
): LabKind {
  // 1. Respect explicit upstream visual gate block
  if (visualGate && !visualGate.allowed) {
    return "none";
  }

  const primaryPrompt = (topicQuery?.trim() || plan.title || "").trim();
  if (!primaryPrompt) return "none";

  const subject = (plan.subject ?? "General").trim();
  const subjectLow = subject.toLowerCase();

  // 2. Run Phase 2A Problem Guard (classification + tangent singularity check)
  const guard = analyzeProblem({
    prompt: primaryPrompt,
    classLevel: getSafeClassLevel(plan),
    subject,
    language: "hinglish",
  });

  const effectiveStatus = verificationStatus ?? guard.initialVerificationStatus;

  // 3. Never render interactive optimization/area labs on unbounded or ill-posed problems
  if (effectiveStatus === "unbounded_or_ill_posed") {
    return "none";
  }

  // Match only against canonical topic/title (never let stray words in stepHeading hijack lab kind)
  const topicText = `${primaryPrompt} ${plan.title ?? ""}`.toLowerCase();

  const isBiology = /\b(bio|biology|zoology|botany)\b/.test(subjectLow);
  const isChemistry = /\b(chem|chemistry)\b/.test(subjectLow);
  const isMath = /\b(math|mathematics|calculus|algebra|geometry)\b/.test(
    subjectLow
  );
  const isHumanities =
    /\b(history|civics|geography|english|hindi|social|sst|political|economics|commerce|business)\b/.test(
      subjectLow
    );

  if (isHumanities) {
    return "none";
  }

  // 4. Math labs strictly gated through Phase 2C visualGate allowlist + parabola rectangle interactive lab
  if (
    validateRequestedVisual(
      guard.problemSpec,
      "ellipse_optimization",
      effectiveStatus
    ).allowed
  ) {
    return "ellipse_opt";
  }

  if (/\bparabola\b/.test(topicText) && /\brectangle\b/.test(topicText)) {
    return "parabola_rect";
  }

  if (
    validateRequestedVisual(
      guard.problemSpec,
      "integral_area_slider",
      effectiveStatus
    ).allowed
  ) {
    return "calculus";
  }

  // 5. Physics labs (blocked on Biology/Chemistry/Pure Math unless topic explicitly matches)
  if (!isBiology && !isMath) {
    if (
      /\b(photoelectric|photon|work\s*function|threshold\s+frequency|stopping\s+voltage|stopping\s+potential|de\s+broglie|dual\s+nature|matter\s+wave)\b/.test(
        topicText
      )
    ) {
      return "photoelectric";
    }

    if (
      /\b(charged\s+spheres?|coulomb'?s?\s+law|hanging\s+spheres?|electrostatic\s+force|electric\s+charge|charged\s+pendulum)\b/.test(
        topicText
      )
    ) {
      return "charged_spheres";
    }

    if (
      /\b(projectile|trajectory|max(?:imum)?\s+height|parabolic\s+motion|launch\s+angle)\b/.test(
        topicText
      )
    ) {
      return "projectile";
    }

    const hasNonElectricCurrent =
      /\b(counter[\s-]?current|ocean\s+current|convection\s+current|water\s+current|air\s+current|ac\s+generator|dc\s+motor)\b/.test(
        topicText
      );
    if (
      !isChemistry &&
      !hasNonElectricCurrent &&
      /\b(ohm'?s?\s+law|electric\s+circuit|resistor|resistance|kirchhoff|series\s+circuit|parallel\s+circuit|potential\s+difference)\b/.test(
        topicText
      )
    ) {
      return "circuit";
    }
  }

  // 6. Chemistry lab
  if (
    !isBiology &&
    !isMath &&
    /\b(chemical\s+kinetics|rate\s+constant|first[\s-]?order\s+reaction|half[\s-]?life|arrhenius|radioactive\s+decay)\b/.test(
      topicText
    )
  ) {
    return "kinetics";
  }

  // 7. Biology cardiac lab (do not hijack nephron/loop of Henle or unrelated bio topics)
  if (
    !isMath &&
    !isChemistry &&
    /\b(heart\s+rate|cardiac\s+output|cardiac\s+cycle|double\s+circulation|stroke\s+volume|electrocardiogram|\becg\b)\b/.test(
      topicText
    )
  ) {
    return "circulation";
  }

  return "none";
}

export function canRenderInteractiveLab(
  plan: LessonPlan,
  topicQuery: string,
  verificationStatus?: VerificationStatus,
  visualGate?: VisualGate | null
): boolean {
  return (
    detectLabKind(plan, topicQuery, verificationStatus, visualGate) !== "none"
  );
}

interface ParsedSeed {
  pctA: number;
  pctB: number;
  synced: boolean;
  wavelengthNm?: number | null;
}

function extractSeedFromQuestion(
  labKind: LabKind,
  topicQuery: string,
  stepHeading: string,
  plan: LessonPlan
): ParsedSeed {
  const givenText = (plan.givenData ?? [])
    .map((g) => `${g.symbol} = ${g.value} ${g.meaning}`)
    .join(" ");
  const fullText = `${topicQuery} ${givenText}`;
  const headingLow = stepHeading.toLowerCase();

  if (labKind === "photoelectric") {
    const FREQ_MIN = 3.0;
    const FREQ_MAX = 18.0;
    const PHI_MIN = 1.0;
    const PHI_MAX = 5.5;

    let synced = false;
    let freq14 = 10.0;
    let phiEv = 2.0;
    let pickedNm: number | null = null;

    const wfMatch =
      /(?:work\s*function|phi_?0|φ_?0|Φ_?0)[^0-9]{0,24}(\d+(?:\.\d+)?)\s*eV/i.exec(
        fullText
      ) || /(\d+(?:\.\d+)?)\s*eV/i.exec(fullText);
    if (wfMatch) {
      const parsedPhi = Number(wfMatch[1]);
      if (Number.isFinite(parsedPhi) && parsedPhi >= 0.5 && parsedPhi <= 8) {
        phiEv = clamp(parsedPhi, PHI_MIN, PHI_MAX);
        synced = true;
      }
    }

    const headingNmMatch = /\b(\d+(?:\.\d+)?)\s*nm\b/i.exec(stepHeading);
    const allNmMatches = Array.from(
      fullText.matchAll(/\b(\d+(?:\.\d+)?)\s*nm\b/gi)
    )
      .map((m) => Number(m[1]))
      .filter((n) => Number.isFinite(n) && n >= 120 && n <= 1200);

    if (headingNmMatch) {
      pickedNm = Number(headingNmMatch[1]);
    } else if (allNmMatches.length > 0) {
      const wantsSecond =
        allNmMatches.length >= 2 &&
        /\b(700|threshold|no emission|will.*emit|emission check|longer wavelength|cutoff|part\s*4|red light)\b/i.test(
          headingLow
        );
      pickedNm = wantsSecond
        ? allNmMatches[allNmMatches.length - 1]
        : allNmMatches[0];
    }

    if (pickedNm && pickedNm > 0) {
      freq14 = clamp(3000 / pickedNm, FREQ_MIN, FREQ_MAX);
      synced = true;
    } else {
      const freqMatch =
        /(\d+(?:\.\d+)?)\s*(?:×|x|\*|\\times)\s*10\^?\{?14\}?\s*Hz/i.exec(
          fullText
        );
      if (freqMatch) {
        const f = Number(freqMatch[1]);
        if (Number.isFinite(f)) {
          freq14 = clamp(f, FREQ_MIN, FREQ_MAX);
          synced = true;
        }
      }
    }

    return {
      pctA: toPct(freq14, FREQ_MIN, FREQ_MAX),
      pctB: toPct(phiEv, PHI_MIN, PHI_MAX),
      synced,
      wavelengthNm: pickedNm,
    };
  }

  if (labKind === "charged_spheres") {
    let synced = false;
    let qMicro = 1.2;
    let massG = 15;

    const qMatch = /(\d+(?:\.\d+)?)\s*(?:μ|µ|u|\\mu)\s*C/i.exec(fullText);
    if (qMatch) {
      const val = Number(qMatch[1]);
      if (Number.isFinite(val) && val > 0) {
        qMicro = clamp(val, 0.2, 5.0);
        synced = true;
      }
    }

    const mMatch = /(\d+(?:\.\d+)?)\s*g\b/i.exec(fullText);
    if (mMatch) {
      const val = Number(mMatch[1]);
      if (Number.isFinite(val) && val > 0) {
        massG = clamp(val, 2, 50);
        synced = true;
      }
    }

    return {
      pctA: toPct(qMicro, 0.2, 5.0),
      pctB: toPct(massG, 2, 50),
      synced,
    };
  }

  if (labKind === "projectile") {
    let synced = false;
    let v0 = 25;
    let deg = 45;

    const vMatch = /(\d+(?:\.\d+)?)\s*m\s*\/\s*s/i.exec(fullText);
    if (vMatch) {
      const val = Number(vMatch[1]);
      if (Number.isFinite(val) && val > 0) {
        v0 = clamp(val, 5, 60);
        synced = true;
      }
    }

    const degMatch = /(\d+(?:\.\d+)?)\s*(?:°|deg|degree)/i.exec(fullText);
    if (degMatch) {
      const val = Number(degMatch[1]);
      if (Number.isFinite(val) && val >= 5 && val <= 85) {
        deg = clamp(val, 10, 80);
        synced = true;
      }
    }

    return {
      pctA: toPct(v0, 5, 60),
      pctB: toPct(deg, 10, 80),
      synced,
    };
  }

  if (labKind === "circuit") {
    let synced = false;
    let v = 12;
    let r = 6;

    const vMatch = /(\d+(?:\.\d+)?)\s*(?:V|volt|volts)\b/i.exec(fullText);
    if (vMatch) {
      const val = Number(vMatch[1]);
      if (Number.isFinite(val) && val > 0) {
        v = clamp(val, 1, 30);
        synced = true;
      }
    }

    const rMatch = /(\d+(?:\.\d+)?)\s*(?:Ω|ohm|ohms)\b/i.exec(fullText);
    if (rMatch) {
      const val = Number(rMatch[1]);
      if (Number.isFinite(val) && val > 0) {
        r = clamp(val, 1, 30);
        synced = true;
      }
    }

    return {
      pctA: toPct(v, 1, 30),
      pctB: toPct(r, 1, 30),
      synced,
    };
  }

  if (labKind === "ellipse_opt") {
    return {
      pctA: toPct(45, 5, 85),
      pctB: 50,
      synced: true,
    };
  }

  if (labKind === "parabola_rect") {
    const { a, b } = parseParabolaParams(fullText);
    const xMax = Math.sqrt(a / b);
    const xOpt = Math.sqrt(a / (3 * b));
    return {
      pctA: toPct(xOpt, 0.08 * xMax, 0.95 * xMax),
      pctB: 50,
      synced: true,
    };
  }

  return { pctA: 46, pctB: 38, synced: false };
}

function solveEquilibriumThetaRad(
  qMicroC: number,
  massGrams: number,
  lengthMeters = 0.4
): number {
  const k = 8.98755e9;
  const q = qMicroC * 1e-6;
  const m = massGrams * 1e-3;
  const g = 9.8;
  const rhs = (k * q * q) / (4 * lengthMeters * lengthMeters * m * g);

  let lo = 0.005;
  let hi = Math.PI / 2 - 0.04;
  for (let iter = 0; iter < 32; iter++) {
    const mid = (lo + hi) / 2;
    const lhs = Math.sin(mid) * Math.sin(mid) * Math.tan(mid);
    if (lhs < rhs) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

export function InteractiveLabStage({
  plan,
  stepNumber,
  stepHeading,
  topicQuery,
  diagramFocus,
  verificationStatus,
  visualGate,
  className,
}: InteractiveLabStageProps) {
  const labKind = useMemo(
    () => detectLabKind(plan, topicQuery, verificationStatus, visualGate),
    [plan, topicQuery, verificationStatus, visualGate]
  );

  const seed = useMemo(
    () => extractSeedFromQuestion(labKind, topicQuery, stepHeading, plan),
    [labKind, topicQuery, stepHeading, plan]
  );

  const [paramA, setParamA] = useState(seed.pctA);
  const [paramB, setParamB] = useState(seed.pctB);

  useEffect(() => {
    setParamA(seed.pctA);
    setParamB(seed.pctB);
  }, [seed.pctA, seed.pctB, stepNumber, labKind]);

  const config = useMemo(() => {
    switch (labKind) {
      case "charged_spheres": {
        const qMicro = fromPct(paramA, 0.2, 5.0);
        const massG = fromPct(paramB, 2, 50);
        const thetaRad = solveEquilibriumThetaRad(qMicro, massG, 0.4);
        const thetaDeg = (thetaRad * 180) / Math.PI;
        const visualRad = clamp(thetaRad, 0.16, 0.72);
        const lenPx = 112;
        const pivotX = 320;
        const pivotY = 20;
        const dx = Math.sin(visualRad) * lenPx;
        const dy = Math.cos(visualRad) * lenPx;
        const lx = pivotX - dx;
        const rx = pivotX + dx;
        const by = pivotY + dy;
        const arcR = 36;
        const arcEndX = pivotX - Math.sin(visualRad) * arcR;
        const arcEndY = pivotY + Math.cos(visualRad) * arcR;
        const tMidLx = pivotX - dx * 0.56;
        const tMidLy = pivotY + dy * 0.56;
        const tMidRx = pivotX + dx * 0.56;
        const tMidRy = pivotY + dy * 0.56;

        return {
          title: "Electrostatic Force Balance",
          labelA: "Charge $q$",
          displayA: `${qMicro.toFixed(1)} μC`,
          labelB: "Mass $m$",
          displayB: `${massG.toFixed(0)} g`,
          readout: `$\\theta = ${thetaDeg.toFixed(1)}^{\\circ}$`,
          svg: (
            <svg
              viewBox="0 0 640 190"
              className="mx-auto h-auto max-h-[178px] w-full select-none"
            >
              <defs>
                <marker
                  id="arrow-indigo"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 1 2 L 9 5 L 1 8 z" fill="#818CF8" />
                </marker>
                <marker
                  id="arrow-mint"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 1 2 L 9 5 L 1 8 z" fill="#6EE7B7" />
                </marker>
              </defs>

              <line
                x1="230"
                y1={pivotY}
                x2="410"
                y2={pivotY}
                stroke="#D4D4D8"
                strokeWidth="1.2"
              />
              {Array.from({ length: 18 }, (_, i) => {
                const hx = 236 + i * 10;
                return (
                  <line
                    key={i}
                    x1={hx}
                    y1={pivotY}
                    x2={hx + 6}
                    y2={pivotY - 6}
                    stroke="#52525B"
                    strokeWidth="1"
                  />
                );
              })}

              <line
                x1={pivotX}
                y1={pivotY}
                x2={pivotX}
                y2={by + 12}
                stroke="#3F3F46"
                strokeDasharray="4 4"
                strokeWidth="1"
              />

              <path
                d={`M ${pivotX} ${pivotY + arcR} A ${arcR} ${arcR} 0 0 1 ${arcEndX.toFixed(1)} ${arcEndY.toFixed(1)}`}
                fill="none"
                stroke="#71717A"
                strokeWidth="1"
              />
              <text
                x={pivotX - 15}
                y={pivotY + arcR + 12}
                fill="#A1A1AA"
                fontSize="11"
                fontStyle="italic"
              >
                θ
              </text>

              <line
                x1={pivotX}
                y1={pivotY}
                x2={lx}
                y2={by}
                stroke="#E4E4E7"
                strokeWidth="1.25"
              />
              <line
                x1={pivotX}
                y1={pivotY}
                x2={rx}
                y2={by}
                stroke="#E4E4E7"
                strokeWidth="1.25"
              />

              <line
                x1={lx}
                y1={by}
                x2={tMidLx}
                y2={tMidLy}
                stroke="#818CF8"
                strokeWidth="1.5"
                markerEnd="url(#arrow-indigo)"
              />
              <line
                x1={rx}
                y1={by}
                x2={tMidRx}
                y2={tMidRy}
                stroke="#818CF8"
                strokeWidth="1.5"
                markerEnd="url(#arrow-indigo)"
              />
              <text
                x={tMidLx - 15}
                y={tMidLy + 4}
                fill="#818CF8"
                fontSize="12"
                fontStyle="italic"
              >
                T
              </text>
              <text
                x={tMidRx + 7}
                y={tMidRy + 4}
                fill="#818CF8"
                fontSize="12"
                fontStyle="italic"
              >
                T
              </text>

              <line
                x1={lx - 15}
                y1={by}
                x2={lx - 58}
                y2={by}
                stroke="#6EE7B7"
                strokeWidth="1.5"
                markerEnd="url(#arrow-mint)"
              />
              <line
                x1={rx + 15}
                y1={by}
                x2={rx + 58}
                y2={by}
                stroke="#6EE7B7"
                strokeWidth="1.5"
                markerEnd="url(#arrow-mint)"
              />
              <text
                x={lx - 76}
                y={by + 4}
                fill="#6EE7B7"
                fontSize="12"
                fontStyle="italic"
              >
                Fₑ
              </text>
              <text
                x={rx + 65}
                y={by + 4}
                fill="#6EE7B7"
                fontSize="12"
                fontStyle="italic"
              >
                Fₑ
              </text>

              <line
                x1={lx}
                y1={by + 15}
                x2={lx}
                y2={by + 44}
                stroke="#818CF8"
                strokeWidth="1.5"
                markerEnd="url(#arrow-indigo)"
              />
              <line
                x1={rx}
                y1={by + 15}
                x2={rx}
                y2={by + 44}
                stroke="#818CF8"
                strokeWidth="1.5"
                markerEnd="url(#arrow-indigo)"
              />
              <text
                x={lx}
                y={by + 58}
                textAnchor="middle"
                fill="#818CF8"
                fontSize="12"
                fontStyle="italic"
              >
                mg
              </text>
              <text
                x={rx}
                y={by + 58}
                textAnchor="middle"
                fill="#818CF8"
                fontSize="12"
                fontStyle="italic"
              >
                mg
              </text>

              <circle
                cx={lx}
                cy={by}
                r="14"
                fill="#111113"
                stroke="#E4E4E7"
                strokeWidth="1.3"
              />
              <circle
                cx={rx}
                cy={by}
                r="14"
                fill="#111113"
                stroke="#E4E4E7"
                strokeWidth="1.3"
              />
              <text
                x={lx}
                y={by + 3}
                textAnchor="middle"
                fill="#F4F4F0"
                fontSize="9"
                fontStyle="italic"
              >
                +q, m
              </text>
              <text
                x={rx}
                y={by + 3}
                textAnchor="middle"
                fill="#F4F4F0"
                fontSize="9"
                fontStyle="italic"
              >
                +q, m
              </text>
            </svg>
          ),
        };
      }

      case "photoelectric": {
        const freq14 = fromPct(paramA, 3.0, 18.0);
        const phiEv = fromPct(paramB, 1.0, 5.5);
        const hEv14 = 0.41357;
        const photonEv = hEv14 * freq14;
        const lambdaNm = Math.round(3000 / freq14);
        const nu0 = phiEv / hEv14;
        const kMaxEv = Math.max(0, photonEv - phiEv);
        const emitted = freq14 > nu0 + 0.02;

        const mapX = (nu: number) => 90 + (nu / 19) * 465;
        const mapY = (v: number) => 138 - (v / 6.5) * 108;
        const xStart = mapX(Math.min(18.2, nu0));
        const xEnd = mapX(18.2);
        const yEnd = mapY(Math.max(0, hEv14 * 18.2 - phiEv));
        const curX = mapX(freq14);
        const curY = mapY(kMaxEv);

        return {
          title: `Photoelectric Graph (λ ≈ ${lambdaNm} nm)`,
          labelA: "Frequency $\\nu$",
          displayA: `${freq14.toFixed(1)} × 10¹⁴ Hz`,
          labelB: "Work fn $\\Phi_0$",
          displayB: `${phiEv.toFixed(2)} eV`,
          readout: emitted
            ? `$K_{\\max} = ${kMaxEv.toFixed(2)}\\text{ eV}$`
            : "No Emission ($E < \\Phi_0$)",
          svg: (
            <svg
              viewBox="0 0 640 176"
              className="mx-auto h-auto max-h-[168px] w-full select-none"
            >
              <line
                x1="90"
                y1="138"
                x2="575"
                y2="138"
                stroke="rgba(255,255,255,0.22)"
                strokeWidth="1.15"
              />
              <line
                x1="90"
                y1="20"
                x2="90"
                y2="164"
                stroke="rgba(255,255,255,0.22)"
                strokeWidth="1.15"
              />
              <text
                x="572"
                y="156"
                textAnchor="end"
                fill="#71717A"
                fontSize="10.5"
              >
                ν (× 10¹⁴ Hz)
              </text>
              <text
                x="80"
                y="28"
                textAnchor="end"
                fill="#71717A"
                fontSize="10.5"
              >
                V₀ (V)
              </text>

              <line
                x1="90"
                y1={Math.min(168, mapY(-phiEv))}
                x2={xStart}
                y2="138"
                stroke="#52525B"
                strokeDasharray="4 4"
                strokeWidth="1.1"
              />

              <line
                x1={xStart}
                y1="138"
                x2={xEnd}
                y2={Math.max(22, yEnd)}
                stroke="#818CF8"
                strokeWidth="2"
              />

              <circle cx={xStart} cy="138" r="3.5" fill="#6EE7B7" />
              <text
                x={xStart}
                y="154"
                textAnchor="middle"
                fill="#6EE7B7"
                fontSize="10.5"
              >
                ν₀ = {nu0.toFixed(1)}
              </text>

              <line
                x1={curX}
                y1="138"
                x2={curX}
                y2={curY}
                stroke="rgba(129,140,248,0.45)"
                strokeDasharray="3 3"
                strokeWidth="1"
              />
              <circle
                cx={curX}
                cy={curY}
                r="5"
                fill={emitted ? "#F4F4F0" : "#52525B"}
                stroke={emitted ? "#818CF8" : "#71717A"}
                strokeWidth="2"
              />
              <text
                x={Math.min(485, curX + 10)}
                y={Math.max(30, curY - 9)}
                fill="#E4E4E7"
                fontSize="10.5"
              >
                E = {photonEv.toFixed(2)} eV ({lambdaNm} nm)
              </text>
            </svg>
          ),
        };
      }

      case "projectile": {
        const v0 = fromPct(paramA, 5, 60);
        const deg = fromPct(paramB, 10, 80);
        const g = 9.8;
        const rad = (deg * Math.PI) / 180;
        const range = (v0 * v0 * Math.sin(2 * rad)) / g;
        const hMax = (v0 * v0 * Math.sin(rad) ** 2) / (2 * g);
        const pts: string[] = [];
        const spanX = clamp(range * 1.4, 140, 480);
        const peakY = clamp(hMax * 1.25, 32, 128);
        for (let i = 0; i <= 44; i++) {
          const t = i / 44;
          const x = 76 + t * spanX;
          const y = 152 - 4 * t * (1 - t) * peakY;
          pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
        }
        const midX = 76 + spanX / 2;
        const topY = 152 - peakY;

        return {
          title: "Projectile Trajectory",
          labelA: "Speed $v_0$",
          displayA: `${v0.toFixed(1)} m/s`,
          labelB: "Angle $\\theta$",
          displayB: `${deg.toFixed(0)}°`,
          readout: `$R = ${range.toFixed(1)}\\text{ m}$`,
          svg: (
            <svg
              viewBox="0 0 640 176"
              className="mx-auto h-auto max-h-[168px] w-full select-none"
            >
              <line
                x1="60"
                y1="152"
                x2="584"
                y2="152"
                stroke="rgba(255,255,255,0.2)"
                strokeWidth="1.15"
              />
              <line
                x1={midX}
                y1="152"
                x2={midX}
                y2={topY}
                stroke="#3F3F46"
                strokeDasharray="4 4"
                strokeWidth="1"
              />
              <polyline
                fill="none"
                stroke="#818CF8"
                strokeWidth="2"
                points={pts.join(" ")}
              />
              <circle cx="76" cy="152" r="4" fill="#6EE7B7" />
              <circle cx={midX} cy={topY} r="3.5" fill="#F4F4F0" />
              <text x={midX + 8} y={topY + 4} fill="#A1A1AA" fontSize="10.5">
                Hmax = {hMax.toFixed(1)} m
              </text>
            </svg>
          ),
        };
      }

      case "calculus": {
        const k = fromPct(paramA, 0.4, 2.6);
        const limitB = fromPct(paramB, 1.0, 4.5);
        const f = (x: number) => 0.45 + 0.25 * k * x * x;
        const area = 0.45 * limitB + (k * limitB * limitB * limitB) / 12;

        const mapX = (x: number) => 84 + (x / 5) * 460;
        const mapY = (y: number) => Math.max(20, 150 - (y / 14) * 124);

        const curvePts: string[] = [];
        const shadePts: string[] = [`M ${mapX(0)} 150`];
        for (let i = 0; i <= 50; i++) {
          const x = (i / 50) * 4.8;
          const px = mapX(x);
          const py = mapY(f(x));
          curvePts.push(
            `${i === 0 ? "M" : "L"} ${px.toFixed(1)} ${py.toFixed(1)}`
          );
          if (x <= limitB + 0.01) {
            shadePts.push(`L ${px.toFixed(1)} ${py.toFixed(1)}`);
          }
        }
        shadePts.push(`L ${mapX(limitB).toFixed(1)} 150 Z`);

        return {
          title: "Definite Integral Area",
          labelA: "Curvature $k$",
          displayA: k.toFixed(2),
          labelB: "Upper limit $b$",
          displayB: limitB.toFixed(2),
          readout: `$\\text{Area} = ${area.toFixed(2)}$`,
          svg: (
            <svg
              viewBox="0 0 640 176"
              className="mx-auto h-auto max-h-[168px] w-full select-none"
            >
              <line
                x1="84"
                y1="150"
                x2="564"
                y2="150"
                stroke="rgba(255,255,255,0.22)"
                strokeWidth="1.15"
              />
              <line
                x1="84"
                y1="20"
                x2="84"
                y2="150"
                stroke="rgba(255,255,255,0.22)"
                strokeWidth="1.15"
              />
              <path
                d={shadePts.join(" ")}
                fill="rgba(129, 140, 248, 0.18)"
              />
              <path
                d={curvePts.join(" ")}
                fill="none"
                stroke="#818CF8"
                strokeWidth="2"
              />
              <line
                x1={mapX(limitB)}
                y1="150"
                x2={mapX(limitB)}
                y2={mapY(f(limitB))}
                stroke="#6EE7B7"
                strokeDasharray="4 3"
                strokeWidth="1.2"
              />
              <text
                x={mapX(limitB)}
                y="166"
                textAnchor="middle"
                fill="#6EE7B7"
                fontSize="10.5"
              >
                b = {limitB.toFixed(1)}
              </text>
            </svg>
          ),
        };
      }

      case "kinetics": {
        const k = fromPct(paramA, 0.06, 0.5);
        const t = fromPct(paramB, 1.0, 14.0);
        const remPct = 100 * Math.exp(-k * t);
        const tHalf = Math.LN2 / k;

        const mapX = (val: number) => 84 + (val / 15) * 476;
        const mapY = (pct: number) => 150 - (pct / 100) * 124;
        const pathParts: string[] = [];
        for (let i = 0; i <= 48; i++) {
          const xi = (i / 48) * 15;
          const yi = 100 * Math.exp(-k * xi);
          pathParts.push(
            `${i === 0 ? "M" : "L"} ${mapX(xi).toFixed(1)} ${mapY(yi).toFixed(1)}`
          );
        }

        return {
          title: "First-Order Concentration Decay",
          labelA: "Rate $k$",
          displayA: `${k.toFixed(2)} s⁻¹`,
          labelB: "Time $t$",
          displayB: `${t.toFixed(1)} s`,
          readout: `$[R] = ${remPct.toFixed(1)}\\%$`,
          svg: (
            <svg
              viewBox="0 0 640 176"
              className="mx-auto h-auto max-h-[168px] w-full select-none"
            >
              <line
                x1="84"
                y1="150"
                x2="564"
                y2="150"
                stroke="rgba(255,255,255,0.22)"
                strokeWidth="1.15"
              />
              <line
                x1="84"
                y1="22"
                x2="84"
                y2="150"
                stroke="rgba(255,255,255,0.22)"
                strokeWidth="1.15"
              />
              <path
                d={pathParts.join(" ")}
                fill="none"
                stroke="#6EE7B7"
                strokeWidth="2"
              />
              {tHalf <= 15 && (
                <>
                  <line
                    x1={mapX(tHalf)}
                    y1="150"
                    x2={mapX(tHalf)}
                    y2={mapY(50)}
                    stroke="#3F3F46"
                    strokeDasharray="4 4"
                    strokeWidth="1"
                  />
                  <text
                    x={mapX(tHalf)}
                    y="166"
                    textAnchor="middle"
                    fill="#71717A"
                    fontSize="10"
                  >
                    t½={tHalf.toFixed(1)}s
                  </text>
                </>
              )}
              <circle
                cx={mapX(t)}
                cy={mapY(remPct)}
                r="4.5"
                fill="#F4F4F0"
                stroke="#818CF8"
                strokeWidth="2"
              />
            </svg>
          ),
        };
      }

      case "circulation": {
        const hr = fromPct(paramA, 55, 130);
        const sv = fromPct(paramB, 50, 95);
        const co = (hr * sv) / 1000;
        const cycles = Math.max(2, Math.round(hr / 28));
        const segW = 480 / cycles;
        const amp = 38 + (sv - 50) * 0.45;
        const parts: string[] = [];
        for (let c = 0; c < cycles; c++) {
          const sx = 80 + c * segW;
          parts.push(
            `${c === 0 ? "M" : "L"} ${sx.toFixed(1)} 96`,
            `L ${(sx + segW * 0.25).toFixed(1)} 96`,
            `L ${(sx + segW * 0.34).toFixed(1)} ${(96 - amp * 0.2).toFixed(1)}`,
            `L ${(sx + segW * 0.42).toFixed(1)} 96`,
            `L ${(sx + segW * 0.48).toFixed(1)} ${(96 + amp * 0.24).toFixed(1)}`,
            `L ${(sx + segW * 0.54).toFixed(1)} ${(96 - amp).toFixed(1)}`,
            `L ${(sx + segW * 0.6).toFixed(1)} ${(96 + amp * 0.35).toFixed(1)}`,
            `L ${(sx + segW * 0.68).toFixed(1)} 96`,
            `L ${(sx + segW).toFixed(1)} 96`
          );
        }

        return {
          title: "Cardiac Output Rhythm",
          labelA: "Heart Rate",
          displayA: `${hr.toFixed(0)} bpm`,
          labelB: "Stroke Vol.",
          displayB: `${sv.toFixed(0)} mL`,
          readout: `$CO = ${co.toFixed(2)}\\text{ L/min}$`,
          svg: (
            <svg
              viewBox="0 0 640 168"
              className="mx-auto h-auto max-h-[160px] w-full select-none"
            >
              <line
                x1="72"
                y1="96"
                x2="568"
                y2="96"
                stroke="rgba(255,255,255,0.08)"
                strokeWidth="1"
              />
              <path
                d={parts.join(" ")}
                fill="none"
                stroke="#6EE7B7"
                strokeWidth="1.9"
              />
            </svg>
          ),
        };
      }

      case "circuit": {
        const v = fromPct(paramA, 1, 30);
        const r = fromPct(paramB, 1, 30);
        const iVal = v / r;

        return {
          title: "Ohm's Law Circuit",
          labelA: "Voltage $V$",
          displayA: `${v.toFixed(1)} V`,
          labelB: "Resistance $R$",
          displayB: `${r.toFixed(1)} Ω`,
          readout: `$I = ${iVal.toFixed(2)}\\text{ A}$`,
          svg: (
            <svg
              viewBox="0 0 640 172"
              className="mx-auto h-auto max-h-[164px] w-full select-none"
            >
              <defs>
                <marker
                  id="arrow-current"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto"
                >
                  <path d="M 1 2 L 9 5 L 1 8 z" fill="#6EE7B7" />
                </marker>
              </defs>

              <path
                d="M 160 44 L 265 44 L 275 33 L 290 55 L 305 33 L 320 55 L 335 33 L 350 55 L 360 44 L 480 44 L 480 138 L 160 138 L 160 102 M 160 82 L 160 44"
                fill="none"
                stroke="#E4E4E7"
                strokeWidth="1.35"
              />
              <line
                x1="142"
                y1="82"
                x2="178"
                y2="82"
                stroke="#818CF8"
                strokeWidth="2.2"
              />
              <line
                x1="150"
                y1="102"
                x2="170"
                y2="102"
                stroke="#818CF8"
                strokeWidth="1.5"
              />
              <line
                x1="395"
                y1="44"
                x2="440"
                y2="44"
                stroke="#6EE7B7"
                strokeWidth="1.8"
                markerEnd="url(#arrow-current)"
              />

              <text
                x="128"
                y="96"
                textAnchor="end"
                fill="#818CF8"
                fontSize="11.5"
              >
                {v.toFixed(1)} V
              </text>
              <text
                x="315"
                y="24"
                textAnchor="middle"
                fill="#A1A1AA"
                fontSize="11.5"
              >
                R = {r.toFixed(1)} Ω
              </text>
              <text
                x="418"
                y="34"
                textAnchor="middle"
                fill="#6EE7B7"
                fontSize="11.5"
              >
                I = {iVal.toFixed(2)} A
              </text>
            </svg>
          ),
        };
      }

      case "ellipse_opt": {
        let a = 5;
        let b = 4;
        const std =
          /\\frac\s*\{\s*x\^2\s*\}\s*\{\s*(\d+(?:\.\d+)?)\s*\}\s*\+\s*\\frac\s*\{\s*y\^2\s*\}\s*\{\s*(\d+(?:\.\d+)?)\s*\}/i.exec(
            topicQuery
          ) ||
          /x\^2\s*\/\s*(\d+(?:\.\d+)?)\s*\+\s*y\^2\s*\/\s*(\d+(?:\.\d+)?)/i.exec(
            topicQuery
          );
        if (std) {
          const a2 = Number(std[1]);
          const b2 = Number(std[2]);
          if (a2 > 0 && b2 > 0) {
            a = Math.sqrt(a2);
            b = Math.sqrt(b2);
          }
        }
        const deg = fromPct(paramA, 5, 85);
        const rad = (deg * Math.PI) / 180;
        const area = 2 * a * b * Math.sin(2 * rad);
        const maxArea = 2 * a * b;
        const cx = 320;
        const cy = 88;
        const rx = 155;
        const ry = clamp(Math.round((rx * b) / a), 56, 72);
        const halfW = rx * Math.cos(rad);
        const halfH = ry * Math.sin(rad);
        return {
          title: "Inscribed Rectangle in Ellipse",
          labelA: "Angle $\\theta$",
          displayA: deg.toFixed(0) + "°",
          labelB: "",
          displayB: "",
          readout:
            "$A = " +
            area.toFixed(2) +
            "$ (max $" +
            maxArea.toFixed(0) +
            "$)",
          svg: (
            <svg
              viewBox="0 0 640 176"
              className="mx-auto h-auto max-h-[168px] w-full select-none"
            >
              <line
                x1="120"
                y1={cy}
                x2="520"
                y2={cy}
                stroke="rgba(255,255,255,0.16)"
                strokeWidth="1"
              />
              <line
                x1={cx}
                y1="10"
                x2={cx}
                y2="166"
                stroke="rgba(255,255,255,0.16)"
                strokeWidth="1"
              />
              <ellipse
                cx={cx}
                cy={cy}
                rx={rx}
                ry={ry}
                fill="rgba(129, 140, 248, 0.08)"
                stroke="#818CF8"
                strokeWidth="2"
              />
              <rect
                x={cx - halfW}
                y={cy - halfH}
                width={halfW * 2}
                height={halfH * 2}
                fill="rgba(110, 231, 183, 0.16)"
                stroke="#6EE7B7"
                strokeWidth="1.8"
              />
              <circle cx={cx + halfW} cy={cy - halfH} r="4" fill="#6EE7B7" />
              <text
                x={cx + halfW + 8}
                y={cy - halfH - 6}
                fill="#D4D4D8"
                fontSize="11"
              >
                ({a.toFixed(0)} cos θ, {b.toFixed(0)} sin θ)
              </text>
            </svg>
          ),
        };
      }

      case "parabola_rect": {
        const givenText = (plan.givenData ?? [])
          .map((g) => `${g.symbol} = ${g.value}`)
          .join(" ");
        const { a, b } = parseParabolaParams(`${topicQuery} ${givenText}`);
        const xMax = Math.sqrt(a / b);
        const xOpt = Math.sqrt(a / (3 * b));
        const x = fromPct(paramA, 0.08 * xMax, 0.95 * xMax);
        const y = Math.max(0, a - b * x * x);
        const area = 2 * x * y;
        const maxArea = 2 * xOpt * (a - b * xOpt * xOpt);

        const cx = 320;
        const axisY = 152;
        const topY = 22;
        const heightPx = axisY - topY;
        const halfSpanPx = 190;

        const pts: string[] = [];
        for (let i = -28; i <= 28; i++) {
          const t = i / 28;
          const px = cx + t * halfSpanPx;
          const py = axisY - (1 - t * t) * heightPx;
          pts.push(`${px.toFixed(1)},${py.toFixed(1)}`);
        }

        const tCur = clamp(x / xMax, 0.05, 0.96);
        const halfW = tCur * halfSpanPx;
        const rectH = clamp((y / a) * heightPx, 6, heightPx);

        const aStr = Number.isInteger(a) ? String(a) : a.toFixed(1);
        const bPrefix =
          b === 1 ? "" : Number.isInteger(b) ? String(b) : b.toFixed(1);
        const eqLabel = `y = ${aStr} - ${bPrefix}x²`;
        const rootLabel = Number.isInteger(xMax)
          ? String(xMax)
          : `√${Number.isInteger(a / b) ? a / b : (a / b).toFixed(1)}`;

        return {
          title: `Inscribed Rectangle under Parabola (${eqLabel})`,
          labelA: "Half-width $x$",
          displayA: `${x.toFixed(2)} (w=${(2 * x).toFixed(1)})`,
          labelB: "",
          displayB: "",
          readout: `$A = ${area.toFixed(2)}$ (max $${maxArea.toFixed(2)}$)`,
          svg: (
            <svg
              viewBox="0 0 640 182"
              className="mx-auto h-auto max-h-[176px] w-full select-none"
            >
              <line
                x1="96"
                y1={axisY}
                x2="544"
                y2={axisY}
                stroke="rgba(255,255,255,0.22)"
                strokeWidth="1.2"
              />
              <line
                x1={cx}
                y1="12"
                x2={cx}
                y2={axisY + 14}
                stroke="rgba(255,255,255,0.18)"
                strokeDasharray="4 4"
                strokeWidth="1.1"
              />

              <polygon
                points={`${cx - halfSpanPx},${axisY} ${pts.join(" ")} ${cx + halfSpanPx},${axisY}`}
                fill="rgba(129, 140, 248, 0.08)"
              />

              <rect
                x={cx - halfW}
                y={axisY - rectH}
                width={halfW * 2}
                height={rectH}
                fill="rgba(110, 231, 183, 0.16)"
                stroke="#6EE7B7"
                strokeWidth="2"
              />

              <polyline
                points={pts.join(" ")}
                fill="none"
                stroke="#818CF8"
                strokeWidth="2.2"
              />

              <circle cx={cx} cy={topY} r="3.5" fill="#818CF8" />
              <circle cx={cx + halfW} cy={axisY - rectH} r="4.5" fill="#6EE7B7" />
              <circle cx={cx - halfW} cy={axisY - rectH} r="3.5" fill="#6EE7B7" />

              <text
                x={cx + 8}
                y={topY + 4}
                fill="#C7D2FE"
                fontSize="10.5"
              >
                (0, {aStr})
              </text>
              <text
                x={Math.min(520, cx + halfW + 9)}
                y={Math.max(26, axisY - rectH - 5)}
                fill="#6EE7B7"
                fontSize="11"
              >
                P({x.toFixed(1)}, {y.toFixed(1)})
              </text>
              <text
                x={cx}
                y={Math.min(axisY - 8, axisY - rectH + 16)}
                textAnchor="middle"
                fill="#F4F4F0"
                fontSize="10.5"
              >
                Width = 2x = {(2 * x).toFixed(1)}
              </text>
              <text
                x={cx - halfSpanPx}
                y={axisY + 15}
                textAnchor="middle"
                fill="#71717A"
                fontSize="10"
              >
                (-{rootLabel}, 0)
              </text>
              <text
                x={cx + halfSpanPx}
                y={axisY + 15}
                textAnchor="middle"
                fill="#71717A"
                fontSize="10"
              >
                ({rootLabel}, 0)
              </text>
            </svg>
          ),
        };
      }

      case "none":
      default:
        return null;
    }
  }, [labKind, paramA, paramB, topicQuery, plan.givenData]);

  if (labKind === "none" || !config) return null;

  return (
    <section className={cn("crackly-dark-math py-1", className)}>
      <div className="mb-1 flex items-center justify-between gap-2 text-[11px] text-[#71717A]">
        <div className="flex items-center gap-2">
          <span>{config.title}</span>
          {seed.synced && (
            <span className="rounded-full bg-[#6EE7B7]/10 px-2 py-0.5 text-[10px] text-[#6EE7B7]">
              Synced
            </span>
          )}
          {diagramFocus && (
            <span className="text-[#A1A1AA]">• {diagramFocus}</span>
          )}
        </div>
        <button
          type="button"
          onClick={() => {
            setParamA(seed.pctA);
            setParamB(seed.pctB);
          }}
          className="inline-flex items-center gap-1 text-[#71717A] transition hover:text-[#F4F4F0]"
          title="Reset to question values"
        >
          <RotateCcw className="h-3 w-3" />
          <span>Reset</span>
        </button>
      </div>

      <div className="mx-auto max-w-2xl">{config.svg}</div>

      <div className="mx-auto mt-2 grid max-w-xl grid-cols-1 items-center gap-4 sm:grid-cols-[1fr_auto]">
        <div className="space-y-1.5">
          <label className="grid grid-cols-[88px_1fr_92px] items-center gap-3 text-xs">
            <span className="text-[#8A8A93]">
              <MathText text={config.labelA} />
            </span>
            <input
              type="range"
              min={0}
              max={100}
              value={paramA}
              onChange={(e) => setParamA(Number(e.target.value))}
              className="crackly-hairline-slider w-full"
            />
            <span className="text-right font-mono text-[11px] text-[#D4D4D8]">
              {config.displayA}
            </span>
          </label>

          {config.labelB && (
            <label className="grid grid-cols-[88px_1fr_92px] items-center gap-3 text-xs">
              <span className="text-[#8A8A93]">
                <MathText text={config.labelB} />
              </span>
              <input
                type="range"
                min={0}
                max={100}
                value={paramB}
                onChange={(e) => setParamB(Number(e.target.value))}
                className="crackly-hairline-slider w-full"
              />
              <span className="text-right font-mono text-[11px] text-[#D4D4D8]">
                {config.displayB}
              </span>
            </label>
          )}
        </div>

        <div className="text-left text-[15px] font-medium text-[#F4F4F0] sm:pl-4 sm:text-right">
          <MathText text={config.readout} />
        </div>
      </div>
    </section>
  );
}