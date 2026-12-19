"use client";

import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Calculator,
  Clock,
  History,
  ImageIcon,
  Search,
  Star,
  Trash2,
  X,
} from "lucide-react";
import type { SavedLessonRecord } from "@/lib/lessonHistoryDb";
import { cn } from "@/lib/utils";
import type { LanguageMode } from "@/types/curriculum";

function formatRelativeTime(ts: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return new Date(ts).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
  });
}

export function HistoryDrawer({
  open,
  onClose,
  history,
  activeRecordId,
  onSelectRecord,
  onToggleStar,
  onDeleteRecord,
  onClearUnstarred,
  language,
}: {
  open: boolean;
  onClose: () => void;
  history: SavedLessonRecord[];
  activeRecordId: string | null;
  onSelectRecord: (rec: SavedLessonRecord) => void;
  onToggleStar: (id: string) => void;
  onDeleteRecord: (id: string) => void;
  onClearUnstarred: () => void;
  language: LanguageMode;
}) {
  const [query, setQuery] = useState("");
  const [onlyStarred, setOnlyStarred] = useState(false);
  const [subjectFilter, setSubjectFilter] = useState<string>("all");

  const subjects = useMemo(() => {
    const set = new Set<string>();
    history.forEach((r) => {
      if (r.plan.subject) set.add(r.plan.subject);
    });
    return Array.from(set).sort();
  }, [history]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return history.filter((rec) => {
      if (onlyStarred && !rec.starred) return false;
      if (subjectFilter !== "all" && rec.plan.subject !== subjectFilter) {
        return false;
      }
      if (!q) return true;
      return (
        rec.plan.title.toLowerCase().includes(q) ||
        rec.topicQuery.toLowerCase().includes(q) ||
        rec.plan.subject.toLowerCase().includes(q)
      );
    });
  }, [history, query, onlyStarred, subjectFilter]);

  const starredCount = useMemo(
    () => history.filter((r) => r.starred).length,
    [history]
  );

  const hasUnstarred = history.some((r) => !r.starred);

  const copy =
    language === "hindi"
      ? {
          title: "सेव्ड हिस्ट्री",
          subtitle: "पुराने प्रश्न व डायग्राम सुरक्षित हैं",
          searchPlaceholder: "टॉपिक या प्रश्न खोजें...",
          all: "सभी",
          starred: "स्टार किए",
          empty:
            "अभी कोई सेव्ड क्लास नहीं है। जो भी टॉपिक पढ़ोगे, वह यहाँ ऑटो-सेव हो जाएगा।",
          noMatch: "इस खोज से कोई सेव्ड टॉपिक नहीं मिला।",
          clearOld: "अन-स्टार हिस्ट्री साफ करें",
        }
      : language === "english"
        ? {
            title: "Saved History",
            subtitle: "Auto-saved offline on this device",
            searchPlaceholder: "Search past topics or questions...",
            all: "All",
            starred: "Starred",
            empty:
              "No saved lessons yet. Every topic and diagram you study is auto-saved here.",
            noMatch: "No saved lessons match your search.",
            clearOld: "Clear unstarred",
          }
        : {
            title: "Saved History",
            subtitle: "Purane topics aur diagrams offline safe hain",
            searchPlaceholder: "Purana topic ya question dhoondho...",
            all: "Sabhi",
            starred: "Starred",
            empty:
              "Abhi koi saved topic nahi hai. Jo bhi padhoge, yahan auto-save ho jayega.",
            noMatch: "Is search se koi purana topic nahi mila.",
            clearOld: "Unstarred saaf karo",
          };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex justify-end bg-ink/35 backdrop-blur-[2px]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.aside
            className="flex h-full w-full max-w-md flex-col border-l border-ink/15 bg-paper p-5 shadow-2xl"
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="mb-4 flex items-start justify-between gap-2">
              <div>
                <h2 className="flex items-center gap-2 text-base font-black text-ink">
                  <History className="h-4 w-4 text-accent" />
                  {copy.title}
                  <span className="rounded-full bg-paper-line/80 px-2 py-0.5 text-[11px] font-bold text-ink">
                    {history.length}
                  </span>
                </h2>
                <p className="mt-0.5 text-[11.5px] text-ink-muted">
                  {copy.subtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-paper-line bg-paper-surface text-ink hover:border-ink"
                aria-label="Close history"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Search Input */}
            <div className="relative mb-3">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={copy.searchPlaceholder}
                className="h-9 w-full rounded-xl border border-paper-line bg-white pl-9 pr-8 text-xs text-ink placeholder:text-ink-muted focus:border-ink focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink"
                  aria-label="Clear search"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Filter Row */}
            <div className="mb-3 flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setOnlyStarred(false);
                  setSubjectFilter("all");
                }}
                className={cn(
                  "rounded-full px-2.5 py-1 text-[11px] font-bold transition",
                  !onlyStarred && subjectFilter === "all"
                    ? "bg-ink text-paper"
                    : "border border-paper-line bg-white text-ink-muted hover:text-ink"
                )}
              >
                {copy.all}
              </button>

              <button
                type="button"
                onClick={() => setOnlyStarred((p) => !p)}
                className={cn(
                  "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold transition",
                  onlyStarred
                    ? "bg-amber-400 text-ink"
                    : "border border-paper-line bg-white text-ink-muted hover:text-ink"
                )}
              >
                <Star
                  className={cn("h-3 w-3", onlyStarred && "fill-current")}
                />
                {copy.starred} ({starredCount})
              </button>

              {subjects.map((sub) => (
                <button
                  key={sub}
                  type="button"
                  onClick={() =>
                    setSubjectFilter((prev) => (prev === sub ? "all" : sub))
                  }
                  className={cn(
                    "rounded-full px-2.5 py-1 text-[11px] font-bold transition",
                    subjectFilter === sub
                      ? "bg-accent text-white"
                      : "border border-paper-line bg-white text-ink-muted hover:text-ink"
                  )}
                >
                  {sub}
                </button>
              ))}
            </div>

            {/* Saved Lessons List */}
            <div className="flex-1 space-y-2 overflow-y-auto pr-1">
              {history.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-paper-line bg-paper-surface p-6 text-center text-xs leading-relaxed text-ink-muted">
                  {copy.empty}
                </div>
              ) : filtered.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-paper-line bg-paper-surface p-6 text-center text-xs text-ink-muted">
                  {copy.noMatch}
                </div>
              ) : (
                filtered.map((rec) => {
                  const isActive = rec.id === activeRecordId;
                  const totalSteps = rec.plan.steps.length;
                  const savedStep =
                    rec.plan.mode === "problem"
                      ? Math.min(rec.lastRevealedCount ?? 1, totalSteps)
                      : Math.min((rec.lastStageIndex ?? 0) + 1, totalSteps);

                  return (
                    <div
                      key={rec.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => {
                        onSelectRecord(rec);
                        onClose();
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          onSelectRecord(rec);
                          onClose();
                        }
                      }}
                      className={cn(
                        "group relative flex cursor-pointer flex-col gap-1.5 rounded-2xl border p-3.5 transition",
                        isActive
                          ? "border-ink bg-highlight/30 shadow-2xs"
                          : "border-paper-line bg-white hover:border-ink/50"
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="line-clamp-2 text-[13px] font-extrabold leading-snug text-ink">
                          {rec.plan.title}
                        </p>

                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleStar(rec.id);
                            }}
                            className={cn(
                              "inline-flex h-7 w-7 items-center justify-center rounded-full transition",
                              rec.starred
                                ? "bg-amber-100 text-amber-600"
                                : "text-ink-muted hover:bg-paper hover:text-ink"
                            )}
                            title={rec.starred ? "Unstar" : "Pin important"}
                            aria-label={rec.starred ? "Unstar" : "Star"}
                          >
                            <Star
                              className={cn(
                                "h-3.5 w-3.5",
                                rec.starred && "fill-current"
                              )}
                            />
                          </button>

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteRecord(rec.id);
                            }}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-full text-ink-muted opacity-70 transition hover:bg-rose-50 hover:text-rose-600 hover:opacity-100"
                            title="Delete"
                            aria-label="Delete saved lesson"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {rec.topicQuery.toLowerCase() !==
                        rec.plan.title.toLowerCase() && (
                        <p className="line-clamp-1 text-[11px] text-ink-muted">
                          {rec.topicQuery}
                        </p>
                      )}

                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[10.5px] font-semibold text-ink-muted">
                        <span className="rounded-md bg-paper px-1.5 py-0.5 font-bold text-ink">
                          Class {rec.plan.classLevel} • {rec.plan.subject}
                        </span>
                        <span className="uppercase">{rec.language}</span>
                        {rec.plan.mode === "problem" ? (
                          <span className="inline-flex items-center gap-0.5 text-accent">
                            <Calculator className="h-3 w-3" />
                            Solver
                          </span>
                        ) : rec.diagramUrl ? (
                          <span className="inline-flex items-center gap-0.5 text-emerald-700">
                            <ImageIcon className="h-3 w-3" />
                            Diagram
                          </span>
                        ) : null}
                        <span>
                          Step {savedStep}/{totalSteps}
                        </span>
                        <span className="ml-auto inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {formatRelativeTime(rec.updatedAt)}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Footer Cleanup */}
            {hasUnstarred && (
              <div className="mt-3 border-t border-paper-line pt-3">
                <button
                  type="button"
                  onClick={onClearUnstarred}
                  className="w-full rounded-xl border border-paper-line bg-white py-2 text-[11.5px] font-bold text-ink-muted transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700"
                >
                  {copy.clearOld}
                </button>
              </div>
            )}
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}