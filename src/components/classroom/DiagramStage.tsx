"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Download,
  Loader2,
  Maximize2,
  PenTool,
  RefreshCw,
} from "lucide-react";
import { MathText } from "@/components/math/MathText";
import { cn } from "@/lib/utils";

export interface DiagramLabelItem {
  name: string;
  role: string;
}

const pencilSketchCache = new Map<string, string>();
const MAX_SKETCH_CACHE = 40;

function normalizeFocusText(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function findMatchingLabel(
  labels: DiagramLabelItem[],
  activeFocus?: string | null
): DiagramLabelItem | null {
  if (!activeFocus || labels.length === 0) return null;
  const focusNorm = normalizeFocusText(activeFocus);
  if (!focusNorm) return null;

  // 1. Exact normalized match
  const exact = labels.find((l) => normalizeFocusText(l.name) === focusNorm);
  if (exact) return exact;

  // 2. Substring match
  const partial = labels.find((l) => {
    const labelNorm = normalizeFocusText(l.name);
    return (
      labelNorm.length > 0 &&
      (labelNorm.includes(focusNorm) || focusNorm.includes(labelNorm))
    );
  });
  if (partial) return partial;

  // 3. Token overlap match (handles slight wording differences from AI steps)
  const focusTokens = focusNorm.split(" ").filter((t) => t.length >= 3);
  if (focusTokens.length === 0) return null;

  let best: DiagramLabelItem | null = null;
  let bestScore = 0;
  for (const label of labels) {
    const labelNorm = normalizeFocusText(label.name);
    const score = focusTokens.filter((t) => labelNorm.includes(t)).length;
    if (score > bestScore) {
      bestScore = score;
      best = label;
    }
  }
  return bestScore > 0 ? best : null;
}

// Clean Pencil-Outline Converter (removes heavy color fills, preserves crisp outlines & labels)
function convertImageToNotebookPencil(src: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const maxDim = 1150;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height, 1));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));

        const baseCanvas = document.createElement("canvas");
        baseCanvas.width = w;
        baseCanvas.height = h;
        const bCtx = baseCanvas.getContext("2d");
        if (!bCtx) return reject(new Error("Canvas unavailable"));

        bCtx.fillStyle = "#FFFFFF";
        bCtx.fillRect(0, 0, w, h);
        bCtx.filter = "grayscale(100%)";
        bCtx.drawImage(img, 0, 0, w, h);
        bCtx.filter = "none";

        const origData = bCtx.getImageData(0, 0, w, h);

        const blurCanvas = document.createElement("canvas");
        blurCanvas.width = w;
        blurCanvas.height = h;
        const blCtx = blurCanvas.getContext("2d");
        if (!blCtx) return reject(new Error("Canvas unavailable"));

        blCtx.fillStyle = "#000000";
        blCtx.fillRect(0, 0, w, h);
        blCtx.filter = "grayscale(100%) invert(100%) blur(2.2px)";
        blCtx.drawImage(img, 0, 0, w, h);
        blCtx.filter = "none";

        bCtx.globalCompositeOperation = "color-dodge";
        bCtx.drawImage(blurCanvas, 0, 0, w, h);
        bCtx.globalCompositeOperation = "source-over";

        const out = bCtx.getImageData(0, 0, w, h);
        const px = out.data;
        const srcPx = origData.data;

        for (let i = 0; i < px.length; i += 4) {
          const origGray = srcPx[i];
          const edge = px[i];

          let pencil =
            edge > 238
              ? 255
              : Math.max(
                  22,
                  Math.min(255, Math.round(255 - (255 - edge) * 2.1))
                );

          if (origGray < 65 && edge < 246) {
            pencil = Math.min(pencil, Math.round(origGray * 0.85));
          }

          px[i] = Math.round((pencil * 250) / 255);
          px[i + 1] = Math.round((pencil * 249) / 255);
          px[i + 2] = Math.round((pencil * 246) / 255);
          px[i + 3] = 255;
        }

        bCtx.putImageData(out, 0, 0);
        resolve(baseCanvas.toDataURL("image/png"));
      } catch (err) {
        reject(err);
      }
    };
    img.onerror = () => reject(new Error("Image load failed"));
    img.src = src;
  });
}

export function DiagramStage({
  title,
  imageUrl,
  loading,
  error,
  labels,
  activeFocus,
  onRegenerate,
  onZoom,
  className,
}: {
  title: string;
  imageUrl: string | null;
  loading: boolean;
  error: string | null;
  labels: DiagramLabelItem[];
  activeFocus?: string | null;
  onRegenerate: () => void;
  onZoom: () => void;
  className?: string;
}) {
  const [viewMode, setViewMode] = useState<"pencil" | "color">("pencil");
  const [sketchUrl, setSketchUrl] = useState<string | null>(() =>
    imageUrl ? (pencilSketchCache.get(imageUrl) ?? null) : null
  );
  const [sketching, setSketching] = useState(false);
  const [labelsOpen, setLabelsOpen] = useState(true);
  const [expandedLabel, setExpandedLabel] = useState<string | null>(
    activeFocus ?? labels[0]?.name ?? null
  );

  const labelsListRef = useRef<HTMLDivElement | null>(null);
  const itemRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const matchedFocusLabel = useMemo(
    () => findMatchingLabel(labels, activeFocus),
    [labels, activeFocus]
  );

  useEffect(() => {
    if (!imageUrl) {
      setSketchUrl(null);
      setSketching(false);
      return;
    }

    const cached = pencilSketchCache.get(imageUrl);
    if (cached) {
      setSketchUrl(cached);
      setSketching(false);
      return;
    }

    let cancelled = false;
    setSketching(true);
    convertImageToNotebookPencil(imageUrl)
      .then((converted) => {
        if (pencilSketchCache.size >= MAX_SKETCH_CACHE) {
          const oldest = pencilSketchCache.keys().next().value;
          if (oldest) pencilSketchCache.delete(oldest);
        }
        pencilSketchCache.set(imageUrl, converted);
        if (!cancelled) {
          setSketchUrl(converted);
          setSketching(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setSketchUrl(null);
          setSketching(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [imageUrl]);

  // Auto-expand and softly scroll ONLY the Key Parts list to the active teacher focus
  useEffect(() => {
    if (matchedFocusLabel) {
      setExpandedLabel(matchedFocusLabel.name);
      const listEl = labelsListRef.current;
      const itemEl = itemRefs.current[matchedFocusLabel.name];
      if (labelsOpen && listEl && itemEl) {
        const targetTop = Math.max(0, itemEl.offsetTop - 8);
        listEl.scrollTo({ top: targetTop, behavior: "smooth" });
      }
      return;
    }

    if (labels.length > 0) {
      setExpandedLabel((prev) =>
        prev && labels.some((l) => l.name === prev) ? prev : labels[0].name
      );
    }
  }, [matchedFocusLabel, labels, labelsOpen]);

  const displayedImageUrl =
    viewMode === "pencil" && sketchUrl ? sketchUrl : imageUrl;

  const handleDownload = () => {
    if (!displayedImageUrl) return;
    const link = document.createElement("a");
    link.href = displayedImageUrl;
    const safeName = title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "");
    link.download = `${safeName || "crackly-diagram"}${viewMode === "pencil" ? "-pencil" : ""}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const activeFocusLabelText = matchedFocusLabel?.name ?? activeFocus ?? null;

  return (
    <section
      className={cn(
        "overflow-hidden rounded-3xl border border-paper-line bg-white shadow-2xs",
        className
      )}
    >
      {/* Minimal Responsive Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-paper-line/80 px-3.5 py-2.5 sm:px-4">
        <h2 className="min-w-0 flex-1 truncate text-xs font-extrabold text-ink">
          {title}
        </h2>

        <div className="flex shrink-0 items-center gap-1.5">
          <div className="flex items-center rounded-full border border-paper-line bg-paper p-0.5">
            <button
              type="button"
              onClick={() => setViewMode("pencil")}
              className={cn(
                "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-bold transition",
                viewMode === "pencil"
                  ? "bg-ink text-paper"
                  : "text-ink-muted hover:text-ink"
              )}
            >
              <PenTool className="h-2.5 w-2.5" />
              Pencil
            </button>
            <button
              type="button"
              onClick={() => setViewMode("color")}
              className={cn(
                "rounded-full px-2 py-0.5 text-[10.5px] font-bold transition",
                viewMode === "color"
                  ? "bg-ink text-paper"
                  : "text-ink-muted hover:text-ink"
              )}
            >
              Color
            </button>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={onRegenerate}
            className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-paper-line bg-white text-ink-muted hover:border-ink hover:text-ink disabled:opacity-50"
            title="Next diagram"
            aria-label="Next diagram"
          >
            <RefreshCw className={cn("h-3 w-3", loading && "animate-spin")} />
          </button>

          {displayedImageUrl && (
            <>
              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-paper-line bg-white text-ink-muted hover:border-ink hover:text-ink"
                title="Download PNG"
                aria-label="Download PNG"
              >
                <Download className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={onZoom}
                className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-ink text-paper hover:bg-ink/90"
                title="Full View"
                aria-label="Full View"
              >
                <Maximize2 className="h-3 w-3" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Clean Canvas Stage */}
      <div className="relative flex min-h-60 flex-col items-center justify-center bg-[#FAF9F6] p-3 sm:p-4">
        {loading ? (
          <div className="flex flex-col items-center gap-2.5 py-10 text-center">
            <Loader2 className="h-5 w-5 animate-spin text-ink" />
            <p className="text-xs font-semibold text-ink-muted">
              Loading clean 2D diagram...
            </p>
          </div>
        ) : displayedImageUrl ? (
          <>
            {activeFocusLabelText && (
              <div className="mb-2.5 flex w-full flex-col gap-0.5 rounded-2xl border border-amber-300 bg-amber-50/90 px-3 py-2 text-left">
                <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-amber-950">
                  <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-amber-600" />
                  <span className="truncate">
                    Active Part: {activeFocusLabelText}
                  </span>
                </div>
                {matchedFocusLabel?.role && (
                  <p className="pl-3.5 text-[11.5px] leading-snug text-amber-900/90">
                    <MathText text={matchedFocusLabel.role} />
                  </p>
                )}
              </div>
            )}

            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={displayedImageUrl}
              alt={title}
              onClick={onZoom}
              className={cn(
                "max-h-96 w-full cursor-zoom-in rounded-xl object-contain transition",
                viewMode === "pencil" &&
                  !sketchUrl &&
                  "grayscale contrast-125 brightness-110"
              )}
            />

            {viewMode === "pencil" && sketching && (
              <span className="mt-1.5 text-[10px] font-medium text-ink-muted">
                Preparing pencil outline...
              </span>
            )}
          </>
        ) : (
          <div className="flex flex-col items-center gap-2 py-8 text-center">
            <AlertCircle className="h-5 w-5 text-rose-500" />
            <p className="max-w-xs text-xs text-ink-muted">
              {error || "Diagram load nahi ho paaya."}
            </p>
            <button
              type="button"
              onClick={onRegenerate}
              className="rounded-full bg-ink px-3.5 py-1 text-xs font-bold text-paper hover:bg-ink/90"
            >
              Retry
            </button>
          </div>
        )}
      </div>

      {/* Single Clean Numbered Accordion */}
      {labels.length > 0 && (
        <div className="border-t border-paper-line/80 bg-white">
          <button
            type="button"
            onClick={() => setLabelsOpen((p) => !p)}
            className="flex w-full items-center justify-between px-4 py-2.5 text-left text-[11px] font-extrabold uppercase tracking-wider text-ink-muted hover:text-ink"
          >
            <span>Key Parts ({labels.length})</span>
            {labelsOpen ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>

          {labelsOpen && (
            <div
              ref={labelsListRef}
              className="relative max-h-56 divide-y divide-paper-line/60 overflow-y-auto border-t border-paper-line/60"
            >
              {labels.map((item, idx) => {
                const isExpanded = item.name === expandedLabel;
                const isStepFocus = matchedFocusLabel?.name === item.name;

                return (
                  <button
                    key={`${item.name}-${idx}`}
                    ref={(el) => {
                      itemRefs.current[item.name] = el;
                    }}
                    type="button"
                    onClick={() =>
                      setExpandedLabel((prev) =>
                        prev === item.name ? null : item.name
                      )
                    }
                    className={cn(
                      "block w-full px-4 py-2 text-left transition",
                      isStepFocus
                        ? "border-l-4 border-l-amber-500 bg-amber-50/70"
                        : isExpanded
                          ? "bg-highlight/25"
                          : "hover:bg-paper/70"
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-2 text-xs font-bold text-ink">
                        <span
                          className={cn(
                            "inline-flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full px-1 text-[9.5px] font-black",
                            isStepFocus
                              ? "bg-amber-600 text-white"
                              : isExpanded
                                ? "bg-ink text-paper"
                                : "bg-paper-line/80 text-ink-muted"
                          )}
                        >
                          {idx + 1}
                        </span>
                        <span className="truncate">{item.name}</span>
                      </span>
                      {isStepFocus && (
                        <span className="shrink-0 rounded-full bg-amber-200 px-2 py-0.5 text-[9.5px] font-extrabold text-amber-950">
                          Active
                        </span>
                      )}
                    </div>

                    {isExpanded && (
                      <p className="mt-1.5 pl-6 text-[12px] leading-relaxed text-ink-muted">
                        <MathText text={item.role} />
                      </p>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}