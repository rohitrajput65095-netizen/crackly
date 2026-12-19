"use client";

import { useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Download,
  Pause,
  PenTool,
  Play,
  Sparkles,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { DiagramBlueprint, DiagramNode } from "@/types/lesson";

interface LayoutNode extends DiagramNode {
  cx: number;
  cy: number;
  pxW: number;
  pxH: number;
}

const VB_W = 800;
const VB_H = 500;

const TONE_PALETTE = {
  neutral: {
    pencilFill: "#FFFFFF",
    colorFill: "#F5F5F4",
    stroke: "#292524",
    text: "#1A1A1A",
  },
  blue: {
    pencilFill: "#F2F7FD",
    colorFill: "#DBEAFE",
    stroke: "#1D4ED8",
    text: "#1E3A8A",
  },
  red: {
    pencilFill: "#FDF2F3",
    colorFill: "#FEE2E2",
    stroke: "#DC2626",
    text: "#991B1B",
  },
  green: {
    pencilFill: "#F1FBF5",
    colorFill: "#DCFCE7",
    stroke: "#15803D",
    text: "#14532D",
  },
  amber: {
    pencilFill: "#FEFBE8",
    colorFill: "#FEF3C7",
    stroke: "#B45309",
    text: "#78350F",
  },
} as const;

const FLOW_STROKE = {
  blue: "#2563EB",
  red: "#DC2626",
  green: "#16A34A",
  amber: "#D97706",
  ink: "#292524",
} as const;

function wrapLines(text: string, maxChars: number): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    if (!cur) {
      cur = w;
    } else if ((cur + " " + w).length <= maxChars) {
      cur += " " + w;
    } else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines.slice(0, 2);
}

// Automatically keeps nodes cleanly separated so labels NEVER overlap on any topic
function computeCleanLayout(nodes: DiagramNode[]): LayoutNode[] {
  const laid: LayoutNode[] = nodes.map((n, idx) => {
    const pxW = Math.max(108, Math.min(205, n.w * 7.6));
    const pxH = Math.max(48, Math.min(92, n.h * 4.6));
    const cx = Number.isFinite(n.x)
      ? Math.max(pxW / 2 + 28, Math.min(VB_W - pxW / 2 - 28, (n.x / 100) * VB_W))
      : 160 + (idx % 3) * 240;
    const cy = Number.isFinite(n.y)
      ? Math.max(pxH / 2 + 28, Math.min(VB_H - pxH / 2 - 28, (n.y / 100) * VB_H))
      : 120 + Math.floor(idx / 3) * 150;
    return { ...n, cx, cy, pxW, pxH };
  });

  // Gentle repulsion iterations to guarantee breathing room for arrows & labels
  const padX = 24;
  const padY = 22;
  for (let iter = 0; iter < 18; iter++) {
    for (let i = 0; i < laid.length; i++) {
      for (let j = i + 1; j < laid.length; j++) {
        const a = laid[i];
        const b = laid[j];
        const minDx = (a.pxW + b.pxW) / 2 + padX;
        const minDy = (a.pxH + b.pxH) / 2 + padY;
        const dx = b.cx - a.cx;
        const dy = b.cy - a.cy;

        if (Math.abs(dx) < minDx && Math.abs(dy) < minDy) {
          const pushX = (minDx - Math.abs(dx)) * 0.35;
          const pushY = (minDy - Math.abs(dy)) * 0.35;
          if (Math.abs(dx) >= Math.abs(dy)) {
            const sign = dx >= 0 ? 1 : -1;
            a.cx -= sign * pushX;
            b.cx += sign * pushX;
          } else {
            const sign = dy >= 0 ? 1 : -1;
            a.cy -= sign * pushY;
            b.cy += sign * pushY;
          }
        }
      }
    }

    for (const n of laid) {
      n.cx = Math.max(n.pxW / 2 + 24, Math.min(VB_W - n.pxW / 2 - 24, n.cx));
      n.cy = Math.max(n.pxH / 2 + 24, Math.min(VB_H - n.pxH / 2 - 24, n.cy));
    }
  }

  return laid;
}

function getBoundaryPoint(
  from: LayoutNode,
  targetX: number,
  targetY: number
): { x: number; y: number } {
  const dx = targetX - from.cx;
  const dy = targetY - from.cy;
  if (Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01) {
    return { x: from.cx, y: from.cy };
  }
  const rx = from.pxW / 2 + 4;
  const ry = from.pxH / 2 + 4;

  if (from.shape === "oval" || from.shape === "circle") {
    const r = from.shape === "circle" ? Math.min(rx, ry) : rx;
    const ryUse = from.shape === "circle" ? r : ry;
    const angle = Math.atan2(dy, dx);
    return {
      x: from.cx + Math.cos(angle) * r,
      y: from.cy + Math.sin(angle) * ryUse,
    };
  }

  const scaleX = Math.abs(dx) > 0.001 ? rx / Math.abs(dx) : Infinity;
  const scaleY = Math.abs(dy) > 0.001 ? ry / Math.abs(dy) : Infinity;
  const t = Math.min(scaleX, scaleY);
  return { x: from.cx + dx * t, y: from.cy + dy * t };
}

export function SketchBlueprintSim({
  title,
  blueprint,
  activeStepIndex = 0,
  activeFocus,
  onSelectLabel,
}: {
  title: string;
  blueprint: DiagramBlueprint;
  activeStepIndex?: number;
  activeFocus?: string | null;
  onSelectLabel?: (label: string) => void;
}) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [pencilMode, setPencilMode] = useState(true);
  const [flowRunning, setFlowRunning] = useState(true);
  const [manualNodeId, setManualNodeId] = useState<string | null>(null);
  const [guideOpen, setGuideOpen] = useState(true);

  const layoutNodes = useMemo(
    () => computeCleanLayout(blueprint.nodes),
    [blueprint.nodes]
  );

  const nodeMap = useMemo(() => {
    const m = new Map<string, LayoutNode>();
    layoutNodes.forEach((n) => m.set(n.id, n));
    return m;
  }, [layoutNodes]);

  const activeStepNum = activeStepIndex + 1;

  const syncedNodeIds = useMemo(() => {
    const focus = (activeFocus ?? "").trim().toLowerCase();
    const hits = new Set<string>();

    if (focus) {
      for (const n of layoutNodes) {
        const lbl = n.label.toLowerCase();
        const idLow = n.id.toLowerCase();
        if (
          lbl === focus ||
          lbl.includes(focus) ||
          focus.includes(lbl) ||
          idLow === focus
        ) {
          hits.add(n.id);
        }
      }
    }

    for (const n of layoutNodes) {
      if (n.stepNumber === activeStepNum) hits.add(n.id);
    }

    if (hits.size === 0 && layoutNodes.length > 0) {
      hits.add(layoutNodes[Math.min(activeStepIndex, layoutNodes.length - 1)].id);
    }

    return hits;
  }, [layoutNodes, activeFocus, activeStepNum, activeStepIndex]);

  const highlightedNodeIds = useMemo(() => {
    if (manualNodeId && nodeMap.has(manualNodeId)) {
      return new Set([manualNodeId]);
    }
    return syncedNodeIds;
  }, [manualNodeId, nodeMap, syncedNodeIds]);

  const primaryNode =
    layoutNodes.find((n) => highlightedNodeIds.has(n.id)) ?? layoutNodes[0];

  const validFlows = useMemo(() => {
    return blueprint.flows.filter(
      (f) => nodeMap.has(f.fromId) && nodeMap.has(f.toId) && f.fromId !== f.toId
    );
  }, [blueprint.flows, nodeMap]);

  const handleDownloadSketch = () => {
    const svgEl = svgRef.current;
    if (!svgEl) return;
    const serializer = new XMLSerializer();
    const svgStr = serializer.serializeToString(svgEl);
    const svgBlob = new Blob([svgStr], {
      type: "image/svg+xml;charset=utf-8",
    });
    const url = URL.createObjectURL(svgBlob);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = VB_W * 2;
      canvas.height = VB_H * 2;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.fillStyle = "#FAF9F6";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const pngUrl = canvas.toDataURL("image/png");
        const a = document.createElement("a");
        a.href = pngUrl;
        const safe = title
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/(^-|-$)/g, "");
        a.download = `${safe || "crackly-sketch"}-notebook.png`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      }
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  return (
    <div className="flex w-full flex-col gap-3">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold">
          <span className="inline-flex items-center gap-1.5 text-amber-800">
            <span className="h-2.5 w-2.5 rounded-full border border-amber-600 bg-yellow-300" />
            Active Part (Click any part)
          </span>
          {validFlows.length > 0 && (
            <span className="inline-flex items-center gap-1.5 text-accent">
              <span className="h-2 w-2 rounded-full bg-accent" />
              Live Process Flow
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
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
            {pencilMode ? "Pencil Mode" : "Color Mode"}
          </button>

          {validFlows.length > 0 && (
            <button
              type="button"
              onClick={() => setFlowRunning((p) => !p)}
              className="inline-flex items-center gap-1 rounded-full border border-paper-line bg-white px-2.5 py-1 text-[11px] font-bold text-ink hover:border-ink"
            >
              {flowRunning ? (
                <>
                  <Pause className="h-3 w-3" /> Pause
                </>
              ) : (
                <>
                  <Play className="h-3 w-3" /> Flow
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={handleDownloadSketch}
            className="inline-flex items-center gap-1 rounded-full border border-paper-line bg-white px-2.5 py-1 text-[11px] font-bold text-ink hover:border-ink"
            title="Download Notebook Sketch PNG"
          >
            <Download className="h-3 w-3" />
            PNG
          </button>
        </div>
      </div>

      {/* Universal Pencil-Drawn Interactive Schematic SVG */}
      <div className="overflow-hidden rounded-2xl border border-paper-line bg-[#FAF9F6]">
        <svg
          ref={svgRef}
          xmlns="http://www.w3.org/2000/svg"
          viewBox={`0 0 ${VB_W} ${VB_H}`}
          className="h-auto w-full select-none"
          role="img"
          aria-label={title}
        >
          <defs>
            <filter
              id="universalPencil"
              x="-5%"
              y="-5%"
              width="110%"
              height="110%"
            >
              <feTurbulence
                type="fractalNoise"
                baseFrequency="0.035"
                numOctaves="2"
                result="noise"
              />
              <feDisplacementMap
                in="SourceGraphic"
                in2="noise"
                scale={pencilMode ? "1.35" : "0"}
              />
            </filter>

            <pattern
              id="universalHatch"
              width="7"
              height="7"
              patternTransform="rotate(35 0 0)"
              patternUnits="userSpaceOnUse"
            >
              <line
                x1="0"
                y1="0"
                x2="0"
                y2="7"
                stroke="#1A1A1A"
                strokeOpacity={pencilMode ? "0.07" : "0.02"}
                strokeWidth="1"
              />
            </pattern>

            {(Object.keys(FLOW_STROKE) as Array<keyof typeof FLOW_STROKE>).map(
              (toneKey) => (
                <marker
                  key={toneKey}
                  id={`u-arr-${toneKey}`}
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="6.5"
                  markerHeight="6.5"
                  orient="auto"
                >
                  <path d="M 0 1 L 10 5 L 0 9 z" fill={FLOW_STROKE[toneKey]} />
                </marker>
              )
            )}
          </defs>

          {/* Warm Notebook Paper + Faint Ruled Grid */}
          <rect width={VB_W} height={VB_H} fill="#FAF9F6" />
          {pencilMode && (
            <g stroke="#E7E5E4" strokeWidth="0.65" opacity="0.6">
              {Array.from({ length: 16 }).map((_, i) => (
                <line
                  key={`line-${i}`}
                  x1="0"
                  y1={(i + 1) * 30}
                  x2={VB_W}
                  y2={(i + 1) * 30}
                />
              ))}
            </g>
          )}

          {/* PROCESS FLOW ARROWS & LIVE ANIMATED PARTICLES */}
          {validFlows.map((flow, idx) => {
            const fromNode = nodeMap.get(flow.fromId);
            const toNode = nodeMap.get(flow.toId);
            if (!fromNode || !toNode) return null;

            const hasReverse = validFlows.some(
              (other) =>
                other.fromId === flow.toId && other.toId === flow.fromId
            );

            const dx = toNode.cx - fromNode.cx;
            const dy = toNode.cy - fromNode.cy;
            const dist = Math.hypot(dx, dy) || 1;
            const perpX = -dy / dist;
            const perpY = dx / dist;

            // Gentle curve so bidirectional/adjacent paths stay cleanly separated
            const curveMag = hasReverse ? 42 : Math.min(28, dist * 0.12);
            const midX = (fromNode.cx + toNode.cx) / 2 + perpX * curveMag;
            const midY = (fromNode.cy + toNode.cy) / 2 + perpY * curveMag;

            const startPt = getBoundaryPoint(fromNode, midX, midY);
            const endPt = getBoundaryPoint(toNode, midX, midY);
            const pathD = `M ${startPt.x.toFixed(1)} ${startPt.y.toFixed(1)} Q ${midX.toFixed(1)} ${midY.toFixed(1)} ${endPt.x.toFixed(1)} ${endPt.y.toFixed(1)}`;

            // Point on curve at t=0.5 for label placement
            const lblX = 0.25 * startPt.x + 0.5 * midX + 0.25 * endPt.x;
            const lblY = 0.25 * startPt.y + 0.5 * midY + 0.25 * endPt.y;

            const isFlowLit =
              flow.stepNumber === activeStepNum ||
              highlightedNodeIds.has(flow.fromId) ||
              highlightedNodeIds.has(flow.toId);

            const strokeColor =
              FLOW_STROKE[flow.tone] ?? FLOW_STROKE.ink;

            return (
              <g key={`flow-${idx}`}>
                <path
                  d={pathD}
                  fill="none"
                  stroke={isFlowLit ? strokeColor : "#78716C"}
                  strokeWidth={isFlowLit ? "3.4" : "2.1"}
                  strokeDasharray={flow.animated ? undefined : "5 4"}
                  strokeLinecap="round"
                  markerEnd={`url(#u-arr-${flow.tone})`}
                  opacity={isFlowLit ? 1 : 0.45}
                />

                {flowRunning && flow.animated && (
                  <>
                    {[0, 1.4].map((delay, bi) => (
                      <circle
                        key={`bead-${idx}-${bi}`}
                        r={isFlowLit ? 5 : 3.6}
                        fill={strokeColor}
                        stroke="#FFFFFF"
                        strokeWidth="1.4"
                        opacity={isFlowLit ? 1 : 0.4}
                      >
                        <animateMotion
                          dur="2.8s"
                          begin={`${delay}s`}
                          repeatCount="indefinite"
                          path={pathD}
                        />
                      </circle>
                    ))}
                  </>
                )}

                {flow.label && (
                  <g transform={`translate(${lblX.toFixed(1)}, ${lblY.toFixed(1)})`}>
                    <rect
                      x={-(Math.min(flow.label.length, 20) * 3.4 + 10)}
                      y="-11"
                      width={Math.min(flow.label.length, 20) * 6.8 + 20}
                      height="21"
                      rx="10"
                      fill={isFlowLit ? "#FEF9C3" : "#FFFFFF"}
                      stroke={isFlowLit ? "#D97706" : "#D6D3D1"}
                      strokeWidth="1.2"
                    />
                    <text
                      x="0"
                      y="3"
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight="800"
                      fill="#1A1A1A"
                    >
                      {flow.label.length > 22
                        ? `${flow.label.slice(0, 20)}…`
                        : flow.label}
                    </text>
                  </g>
                )}
              </g>
            );
          })}

          {/* INTERACTIVE NOTEBOOK-DRAWABLE PARTS / STRUCTURES */}
          {layoutNodes.map((node, idx) => {
            const isLit = highlightedNodeIds.has(node.id);
            const palette = TONE_PALETTE[node.tone] ?? TONE_PALETTE.neutral;
            const fill = isLit
              ? "#FEF08A"
              : pencilMode
                ? palette.pencilFill
                : palette.colorFill;
            const stroke = isLit
              ? "#D97706"
              : pencilMode
                ? "#262626"
                : palette.stroke;

            const x0 = node.cx - node.pxW / 2;
            const y0 = node.cy - node.pxH / 2;
            const lines = wrapLines(node.label, Math.floor(node.pxW / 7.8));
            const circleR = Math.min(node.pxW, node.pxH) / 2;

            return (
              <g
                key={node.id}
                onClick={() => {
                  setManualNodeId((prev) => (prev === node.id ? null : node.id));
                  onSelectLabel?.(node.label);
                }}
                className="cursor-pointer"
              >
                {/* Pulsing Active Highlight Halo */}
                {isLit &&
                  (node.shape === "oval" ? (
                    <ellipse
                      cx={node.cx}
                      cy={node.cy}
                      rx={node.pxW / 2 + 6}
                      ry={node.pxH / 2 + 6}
                      fill="none"
                      stroke="#F59E0B"
                      strokeWidth="2.5"
                      strokeDasharray="5 4"
                      opacity="0.85"
                    />
                  ) : node.shape === "circle" ? (
                    <circle
                      cx={node.cx}
                      cy={node.cy}
                      r={circleR + 6}
                      fill="none"
                      stroke="#F59E0B"
                      strokeWidth="2.5"
                      strokeDasharray="5 4"
                      opacity="0.85"
                    />
                  ) : (
                    <rect
                      x={x0 - 5}
                      y={y0 - 5}
                      width={node.pxW + 10}
                      height={node.pxH + 10}
                      rx={node.shape === "tube" ? 999 : 18}
                      fill="none"
                      stroke="#F59E0B"
                      strokeWidth="2.5"
                      strokeDasharray="5 4"
                      opacity="0.85"
                    />
                  ))}

                {/* Main Pencil-Styled Shape */}
                <g filter="url(#universalPencil)">
                  {node.shape === "oval" ? (
                    <>
                      <ellipse
                        cx={node.cx}
                        cy={node.cy}
                        rx={node.pxW / 2}
                        ry={node.pxH / 2}
                        fill={fill}
                        stroke={stroke}
                        strokeWidth={isLit ? "3" : "2.1"}
                      />
                      <ellipse
                        cx={node.cx}
                        cy={node.cy}
                        rx={node.pxW / 2}
                        ry={node.pxH / 2}
                        fill="url(#universalHatch)"
                      />
                    </>
                  ) : node.shape === "circle" ? (
                    <>
                      <circle
                        cx={node.cx}
                        cy={node.cy}
                        r={circleR}
                        fill={fill}
                        stroke={stroke}
                        strokeWidth={isLit ? "3" : "2.1"}
                      />
                      <circle
                        cx={node.cx}
                        cy={node.cy}
                        r={circleR}
                        fill="url(#universalHatch)"
                      />
                    </>
                  ) : (
                    <>
                      <rect
                        x={x0}
                        y={y0}
                        width={node.pxW}
                        height={node.pxH}
                        rx={
                          node.shape === "tube"
                            ? node.pxH / 2
                            : node.shape === "chamber"
                              ? 18
                              : 9
                        }
                        fill={fill}
                        stroke={stroke}
                        strokeWidth={isLit ? "3" : "2.1"}
                      />
                      <rect
                        x={x0}
                        y={y0}
                        width={node.pxW}
                        height={node.pxH}
                        rx={
                          node.shape === "tube"
                            ? node.pxH / 2
                            : node.shape === "chamber"
                              ? 18
                              : 9
                        }
                        fill="url(#universalHatch)"
                      />
                    </>
                  )}
                </g>

                {/* Numbered Exam Label Badge */}
                <circle
                  cx={node.shape === "circle" ? node.cx - circleR + 4 : x0 + 8}
                  cy={node.shape === "circle" ? node.cy - circleR + 4 : y0 + 8}
                  r="9.5"
                  fill={isLit ? "#1A1A1A" : "#FFFFFF"}
                  stroke={isLit ? "#1A1A1A" : stroke}
                  strokeWidth="1.5"
                />
                <text
                  x={node.shape === "circle" ? node.cx - circleR + 4 : x0 + 8}
                  y={node.shape === "circle" ? node.cy - circleR + 7.5 : y0 + 11.5}
                  textAnchor="middle"
                  fontSize="9.5"
                  fontWeight="900"
                  fill={isLit ? "#FAF9F6" : "#1A1A1A"}
                  pointerEvents="none"
                >
                  {idx + 1}
                </text>

                {/* Crisp Text Inside Shape */}
                {lines.map((line, li) => (
                  <text
                    key={li}
                    x={node.cx}
                    y={
                      node.cy +
                      (lines.length === 1
                        ? node.sublabel
                          ? -3
                          : 4
                        : li === 0
                          ? -5
                          : 10)
                    }
                    textAnchor="middle"
                    fontSize="11.5"
                    fontWeight="800"
                    fill={pencilMode ? "#1A1A1A" : palette.text}
                    pointerEvents="none"
                  >
                    {line}
                  </text>
                ))}

                {node.sublabel && (
                  <text
                    x={node.cx}
                    y={node.cy + (lines.length === 1 ? 13 : 22)}
                    textAnchor="middle"
                    fontSize="9.5"
                    fontWeight="600"
                    fill="#57534E"
                    pointerEvents="none"
                  >
                    {node.sublabel.length > 22
                      ? `${node.sublabel.slice(0, 20)}…`
                      : node.sublabel}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {/* Live Highlighted Part Bar */}
      {primaryNode && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50/85 px-3.5 py-2.5 text-xs">
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1.5 font-extrabold text-amber-950">
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-amber-700" />
              Highlighted Part: {primaryNode.label}
            </p>
            {(primaryNode.role || primaryNode.sublabel) && (
              <p className="mt-0.5 text-ink/90">
                {primaryNode.role || primaryNode.sublabel}
              </p>
            )}
          </div>
          {manualNodeId && (
            <button
              type="button"
              onClick={() => setManualNodeId(null)}
              className="shrink-0 rounded-full border border-amber-400 bg-white px-2.5 py-1 text-[10.5px] font-bold text-amber-950 hover:bg-amber-100"
            >
              Sync with Teacher
            </button>
          )}
        </div>
      )}

      {/* 4-Step Easy Notebook Drawing Guide */}
      {blueprint.drawingSteps.length > 0 && (
        <div className="rounded-xl border border-paper-line bg-white px-3.5 py-2.5">
          <button
            type="button"
            onClick={() => setGuideOpen((p) => !p)}
            className="flex w-full items-center justify-between gap-2 text-left text-[11px] font-extrabold uppercase tracking-wider text-ink"
          >
            <span className="flex items-center gap-1.5">
              <PenTool className="h-3.5 w-3.5 text-accent" />
              Notebook Me Kaise Banayein ({blueprint.drawingSteps.length} Easy
              Steps)
            </span>
            {guideOpen ? (
              <ChevronUp className="h-3.5 w-3.5 text-ink-muted" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5 text-ink-muted" />
            )}
          </button>

          {guideOpen && (
            <ol className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-ink/90">
              {blueprint.drawingSteps.map((step, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-highlight text-[10px] font-black text-ink">
                    {i + 1}
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
    </div>
  );
}