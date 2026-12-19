"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  ArrowRight,
  Camera,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import { MathText } from "@/components/math/MathText";
import { cn } from "@/lib/utils";
import type { LanguageMode } from "@/types/curriculum";

export interface ScanConfirmPayload {
  text: string;
  detectedSubject: string;
  detectedClass: number | null;
}

interface ScanApiResponse {
  ok: boolean;
  message?: string;
  extractedText?: string;
  detectedSubject?: string;
  detectedClass?: number | null;
  multipleQuestionsFound?: boolean;
  shortNote?: string | null;
}

const SCAN_COPY: Record<
  LanguageMode,
  {
    title: string;
    uploadBtn: string;
    cameraBtn: string;
    hintPlaceholder: string;
    scanBtn: string;
    rescanBtn: string;
    scanning: string;
    changePhoto: string;
    extractedLabel: string;
    previewLabel: string;
    solveBtn: string;
    cancelBtn: string;
    multiWarn: string;
    invalidFile: string;
    compressError: string;
    networkError: string;
  }
> = {
  hinglish: {
    title: "Photo Scanner",
    uploadBtn: "Photo Upload",
    cameraBtn: "Camera",
    hintPlaceholder: "Q.3 only...",
    scanBtn: "Scan",
    rescanBtn: "Re-scan",
    scanning: "Scanning...",
    changePhoto: "Change",
    extractedLabel: "Question",
    previewLabel: "Preview",
    solveBtn: "Solve Karo",
    cancelBtn: "Cancel",
    multiWarn: "Multiple sawaal mile — Q. number daal kar Re-scan kar sakte ho.",
    invalidFile: "Sirf JPG, PNG ya WebP image upload karo.",
    compressError: "Image load nahi ho paayi.",
    networkError: "Scan fail hua. Dubara try karo.",
  },
  english: {
    title: "Photo Scanner",
    uploadBtn: "Upload",
    cameraBtn: "Camera",
    hintPlaceholder: "Q.3 only...",
    scanBtn: "Scan",
    rescanBtn: "Re-scan",
    scanning: "Scanning...",
    changePhoto: "Change",
    extractedLabel: "Question",
    previewLabel: "Preview",
    solveBtn: "Solve",
    cancelBtn: "Cancel",
    multiWarn: "Multiple questions found — enter a Q. number and Re-scan if needed.",
    invalidFile: "Choose a JPG, PNG, or WebP image.",
    compressError: "Could not load this image.",
    networkError: "Scan failed. Try again.",
  },
  hindi: {
    title: "फोटो स्कैनर",
    uploadBtn: "अपलोड",
    cameraBtn: "कैमरा",
    hintPlaceholder: "केवल Q.3...",
    scanBtn: "स्कैन",
    rescanBtn: "फिर स्कैन",
    scanning: "स्कैन हो रहा है...",
    changePhoto: "बदलें",
    extractedLabel: "प्रश्न",
    previewLabel: "प्रीव्यू",
    solveBtn: "हल करें",
    cancelBtn: "रद्द करें",
    multiWarn: "कई प्रश्न मिले — प्रश्न संख्या लिखकर फिर स्कैन करें।",
    invalidFile: "केवल JPG, PNG या WebP इमेज चुनें।",
    compressError: "इमेज लोड नहीं हुई।",
    networkError: "स्कैन नहीं हो पाया। फिर कोशिश करें।",
  },
};

async function compressImageToJpegDataUrl(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Image load failed"));
      el.src = objectUrl;
    });

    const maxDim = 1600;
    let width = img.naturalWidth || img.width;
    let height = img.naturalHeight || img.height;

    if (width > maxDim || height > maxDim) {
      if (width >= height) {
        height = Math.round((height * maxDim) / width);
        width = maxDim;
      } else {
        width = Math.round((width * maxDim) / height);
        height = maxDim;
      }
    }

    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, width);
    canvas.height = Math.max(1, height);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas unavailable");

    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    return canvas.toDataURL("image/jpeg", 0.86);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function PhotoScanModal({
  open,
  onClose,
  language,
  onConfirmQuestion,
}: {
  open: boolean;
  onClose: () => void;
  language: LanguageMode;
  onConfirmQuestion: (payload: ScanConfirmPayload) => void;
}) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [userHint, setUserHint] = useState("");
  const [scanning, setScanning] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [extractedText, setExtractedText] = useState("");
  const [detectedSubject, setDetectedSubject] = useState("General");
  const [detectedClass, setDetectedClass] = useState<number | null>(null);
  const [multiWarn, setMultiWarn] = useState<string | null>(null);
  const [hasScanned, setHasScanned] = useState(false);

  const copy = SCAN_COPY[language];

  const resetAll = useCallback(() => {
    setPreviewUrl(null);
    setUserHint("");
    setScanning(false);
    setDragOver(false);
    setError(null);
    setExtractedText("");
    setDetectedSubject("General");
    setDetectedClass(null);
    setMultiWarn(null);
    setHasScanned(false);
  }, []);

  useEffect(() => {
    if (!open) resetAll();
  }, [open, resetAll]);

  const runOcrScan = useCallback(
    async (dataUrl: string, hintText: string) => {
      setScanning(true);
      setError(null);
      setMultiWarn(null);

      try {
        const res = await fetch("/api/scan", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            imageBase64: dataUrl,
            mimeType: "image/jpeg",
            userHint: hintText.trim() || undefined,
            language,
          }),
        });
        const data = (await res.json()) as ScanApiResponse;

        if (!res.ok || !data.ok || !data.extractedText) {
          setError(data.message || copy.networkError);
          return;
        }

        setExtractedText(data.extractedText);
        setDetectedSubject(data.detectedSubject || "General");
        setDetectedClass(
          typeof data.detectedClass === "number" ? data.detectedClass : null
        );
        setHasScanned(true);
        if (data.multipleQuestionsFound) {
          setMultiWarn(data.shortNote || copy.multiWarn);
        }
      } catch {
        setError(copy.networkError);
      } finally {
        setScanning(false);
      }
    },
    [copy.multiWarn, copy.networkError, language]
  );

  const handleImageFile = useCallback(
    async (file: File) => {
      if (!file.type.startsWith("image/")) {
        setError(copy.invalidFile);
        return;
      }
      setError(null);
      setHasScanned(false);
      setExtractedText("");
      setMultiWarn(null);

      try {
        const jpegDataUrl = await compressImageToJpegDataUrl(file);
        setPreviewUrl(jpegDataUrl);
        await runOcrScan(jpegDataUrl, userHint);
      } catch {
        setError(copy.compressError);
      }
    },
    [copy.compressError, copy.invalidFile, runOcrScan, userHint]
  );

  useEffect(() => {
    if (!open) return;

    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith("image/")) {
          const blob = item.getAsFile();
          if (blob) {
            e.preventDefault();
            void handleImageFile(blob);
            break;
          }
        }
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };

    window.addEventListener("paste", handlePaste);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("paste", handlePaste);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, handleImageFile, onClose]);

  const handleConfirm = () => {
    const clean = extractedText.trim();
    if (!clean) return;
    onConfirmQuestion({
      text: clean,
      detectedSubject,
      detectedClass,
    });
    onClose();
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/45 p-3 backdrop-blur-[2px] sm:p-5"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            className="flex max-h-[90dvh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border-2 border-ink bg-paper shadow-[6px_6px_0px_#1A1A1A]"
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.2 }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-3 border-b border-paper-line bg-white px-5 py-3.5">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-ink/20 bg-highlight text-ink">
                  <Camera className="h-4 w-4" />
                </span>
                <h2 className="text-base font-black text-ink">{copy.title}</h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-paper-line bg-paper text-ink hover:border-ink"
                aria-label="Close scanner"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleImageFile(file);
                e.target.value = "";
              }}
            />
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleImageFile(file);
                e.target.value = "";
              }}
            />

            <div className="flex-1 space-y-4 overflow-y-auto p-5">
              {!previewUrl ? (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOver(true);
                  }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragOver(false);
                    const file = e.dataTransfer.files?.[0];
                    if (file) void handleImageFile(file);
                  }}
                  className={cn(
                    "flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-12 text-center transition",
                    dragOver
                      ? "border-accent bg-accent/5"
                      : "border-ink/25 bg-white"
                  )}
                >
                  <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-paper-line bg-paper text-accent">
                    <Upload className="h-5 w-5" />
                  </span>

                  <div className="mt-5 flex flex-wrap justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex h-10 items-center gap-2 rounded-2xl bg-ink px-5 text-xs font-extrabold text-paper hover:bg-ink/90 sm:text-sm"
                    >
                      <Upload className="h-4 w-4" />
                      {copy.uploadBtn}
                    </button>
                    <button
                      type="button"
                      onClick={() => cameraInputRef.current?.click()}
                      className="inline-flex h-10 items-center gap-2 rounded-2xl border-2 border-ink bg-highlight px-5 text-xs font-extrabold text-ink hover:brightness-95 sm:text-sm"
                    >
                      <Camera className="h-4 w-4" />
                      {copy.cameraBtn}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3.5">
                  <div className="relative overflow-hidden rounded-2xl border border-paper-line bg-white p-2.5">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={previewUrl}
                      alt="Uploaded preview"
                      className="mx-auto max-h-52 w-auto rounded-xl object-contain"
                    />
                    <button
                      type="button"
                      onClick={resetAll}
                      disabled={scanning}
                      className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full border border-ink/20 bg-white/95 px-2.5 py-1 text-[11px] font-bold text-ink shadow-xs hover:border-ink disabled:opacity-50"
                    >
                      <RefreshCw className="h-3 w-3" />
                      {copy.changePhoto}
                    </button>
                  </div>

                  {/* Compact Re-scan Input */}
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={userHint}
                      disabled={scanning}
                      onChange={(e) => setUserHint(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && previewUrl && !scanning) {
                          e.preventDefault();
                          void runOcrScan(previewUrl, userHint);
                        }
                      }}
                      placeholder={copy.hintPlaceholder}
                      className="h-10 min-w-0 flex-1 rounded-xl border border-paper-line bg-white px-3 text-xs font-medium text-ink placeholder:text-ink-muted focus:border-ink focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={scanning}
                      onClick={() => void runOcrScan(previewUrl, userHint)}
                      className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-ink bg-highlight px-3.5 text-xs font-extrabold text-ink hover:brightness-95 disabled:opacity-60"
                    >
                      {scanning ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="h-3.5 w-3.5" />
                      )}
                      {hasScanned ? copy.rescanBtn : copy.scanBtn}
                    </button>
                  </div>

                  {scanning && (
                    <div className="flex items-center gap-2.5 rounded-2xl border border-accent/25 bg-accent/5 px-4 py-2.5 text-xs font-bold text-ink">
                      <Loader2 className="h-4 w-4 shrink-0 animate-spin text-accent" />
                      <span>{copy.scanning}</span>
                    </div>
                  )}

                  {multiWarn && !scanning && (
                    <div className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950">
                      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                      <span>{multiWarn}</span>
                    </div>
                  )}

                  {hasScanned && !scanning && (
                    <div className="space-y-2.5 rounded-2xl border border-paper-line bg-white p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 text-xs font-extrabold text-emerald-800">
                          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                          {copy.extractedLabel}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span className="rounded-full bg-paper px-2 py-0.5 text-[10.5px] font-bold text-ink">
                            {detectedSubject}
                          </span>
                          {detectedClass && (
                            <span className="rounded-full bg-highlight/70 px-2 py-0.5 text-[10.5px] font-bold text-ink">
                              Class {detectedClass}
                            </span>
                          )}
                        </div>
                      </div>

                      <textarea
                        rows={3}
                        value={extractedText}
                        onChange={(e) => setExtractedText(e.target.value)}
                        className="w-full rounded-xl border border-paper-line bg-paper p-2.5 font-mono text-xs leading-relaxed text-ink focus:border-ink focus:outline-none"
                      />

                      {extractedText.trim() && (
                        <div className="rounded-xl border border-paper-line/80 bg-[#FAF9F6] px-3 py-2">
                          <p className="mb-1 text-[10px] font-extrabold uppercase tracking-wider text-accent">
                            {copy.previewLabel}
                          </p>
                          <div className="text-sm leading-relaxed text-ink">
                            <MathText text={extractedText} />
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {error && (
                <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-900">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  <span>{error}</span>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-paper-line bg-white px-5 py-3">
              <button
                type="button"
                onClick={onClose}
                className="h-9 rounded-xl border border-paper-line bg-paper px-3.5 text-xs font-bold text-ink hover:border-ink"
              >
                {copy.cancelBtn}
              </button>
              <button
                type="button"
                disabled={scanning || !extractedText.trim()}
                onClick={handleConfirm}
                className={cn(
                  "inline-flex h-9 items-center gap-1.5 rounded-xl px-4 text-xs font-extrabold transition sm:text-sm",
                  !scanning && extractedText.trim()
                    ? "bg-ink text-paper hover:bg-ink/90"
                    : "cursor-not-allowed bg-paper-line text-ink-muted"
                )}
              >
                <span>{copy.solveBtn}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}