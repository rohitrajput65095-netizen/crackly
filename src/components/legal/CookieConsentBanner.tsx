"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { Cookie, ShieldCheck, SlidersHorizontal, X } from "lucide-react";
import {
  COOKIE_EVENT_NAME,
  COOKIE_STORAGE_KEY,
  type CookiePref,
} from "@/lib/auth-shared";
import {
  getSupabaseBrowserClient,
  isSupabaseConfigured,
} from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

const COPY = {
  title: "Cookies & Privacy",
  desc: "Essential cookies keep login and security working. Optional analytics stay off unless you allow them.",
  privacyLink: "Privacy Policy",
  essentialBtn: "Essential Only",
  acceptAllBtn: "Accept All",
  manageBtn: "Manage",
  savePrefBtn: "Save Choice",
  essentialTitle: "Essential Cookies",
  essentialDesc:
    "Required for login sessions, security, and class/language preferences.",
  alwaysOn: "Always ON",
  analyticsTitle: "Optional Analytics",
  analyticsDesc:
    "Helps improve app reliability using anonymous metrics. No behavioral ad tracking.",
} as const;

export function CookieConsentBanner() {
  const [mounted, setMounted] = useState(false);
  const [visible, setVisible] = useState(false);
  const [manageOpen, setManageOpen] = useState(false);
  const [analyticsEnabled, setAnalyticsEnabled] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setMounted(true);
    try {
      const saved = window.localStorage.getItem(COOKIE_STORAGE_KEY);
      if (saved !== "essential_only" && saved !== "accepted_all") {
        setVisible(true);
      }
    } catch {
      setVisible(true);
    }
  }, []);

  const persistChoice = async (pref: CookiePref) => {
    setSaving(true);
    try {
      window.localStorage.setItem(COOKIE_STORAGE_KEY, pref);
      window.dispatchEvent(
        new CustomEvent(COOKIE_EVENT_NAME, { detail: pref })
      );
    } catch {
      // ignore localStorage write errors
    }

    // Best-effort sync to Supabase if a user session already exists
    if (isSupabaseConfigured()) {
      try {
        const supabase = getSupabaseBrowserClient();
        const {
          data: { user },
        } = await supabase.auth.getUser();

        if (user) {
          await supabase.from("user_consents").upsert(
            {
              user_id: user.id,
              cookie_pref: pref,
              cookie_updated_at: new Date().toISOString(),
            },
            { onConflict: "user_id" }
          );
        }
      } catch {
        // non-blocking; local preference is already saved
      }
    }

    setSaving(false);
    setManageOpen(false);
    setVisible(false);
  };

  if (!mounted) return null;

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="cookie-consent-banner"
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 18 }}
          transition={{ duration: 0.2 }}
          className="fixed bottom-3 left-3 right-3 z-40 sm:bottom-5 sm:left-auto sm:right-5 sm:max-w-md"
          role="dialog"
          aria-label="Cookie preferences"
        >
          <div className="rounded-2xl border-2 border-ink bg-paper-surface p-4 shadow-[4px_4px_0px_#1A1A1A]">
            <div className="flex items-start justify-between gap-2.5">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-ink/15 bg-highlight/80 text-ink">
                  <Cookie className="h-4 w-4" />
                </span>
                <h2 className="text-sm font-black text-ink">{COPY.title}</h2>
              </div>

              {manageOpen && (
                <button
                  type="button"
                  onClick={() => setManageOpen(false)}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-paper-line bg-paper text-ink-muted hover:border-ink hover:text-ink"
                  aria-label="Close cookie details"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <p className="mt-2 text-xs leading-relaxed text-ink-muted">
              {COPY.desc}{" "}
              <Link
                href="/privacy"
                className="font-bold text-ink underline decoration-ink/40 underline-offset-2 hover:text-accent"
              >
                {COPY.privacyLink}
              </Link>
            </p>

            {manageOpen && (
              <div className="mt-3 space-y-2 rounded-xl border border-paper-line bg-paper p-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="flex items-center gap-1 text-xs font-extrabold text-ink">
                      <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                      {COPY.essentialTitle}
                    </p>
                    <p className="mt-0.5 text-[11px] leading-snug text-ink-muted">
                      {COPY.essentialDesc}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-900">
                    {COPY.alwaysOn}
                  </span>
                </div>

                <div className="border-t border-paper-line pt-2">
                  <label className="flex cursor-pointer items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-extrabold text-ink">
                        {COPY.analyticsTitle}
                      </p>
                      <p className="mt-0.5 text-[11px] leading-snug text-ink-muted">
                        {COPY.analyticsDesc}
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={analyticsEnabled}
                      onChange={(e) => setAnalyticsEnabled(e.target.checked)}
                      className="mt-1 h-4 w-4 shrink-0 accent-[#1A1A1A]"
                    />
                  </label>
                </div>
              </div>
            )}

            <div className="mt-3.5 flex flex-wrap items-center justify-end gap-2">
              {!manageOpen ? (
                <>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => setManageOpen(true)}
                    className="mr-auto inline-flex items-center gap-1 text-[11px] font-bold text-ink-muted hover:text-ink"
                  >
                    <SlidersHorizontal className="h-3 w-3" />
                    <span>{COPY.manageBtn}</span>
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void persistChoice("essential_only")}
                    className="inline-flex h-8 items-center rounded-full border border-ink/25 bg-paper px-3 text-[11px] font-bold text-ink transition hover:border-ink disabled:opacity-60"
                  >
                    {COPY.essentialBtn}
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void persistChoice("accepted_all")}
                    className={cn(
                      "inline-flex h-8 items-center rounded-full border-2 border-ink bg-highlight px-3.5 text-[11px] font-extrabold text-ink transition hover:brightness-95 disabled:opacity-60"
                    )}
                  >
                    {COPY.acceptAllBtn}
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void persistChoice("essential_only")}
                    className="inline-flex h-8 items-center rounded-full border border-ink/25 bg-paper px-3 text-[11px] font-bold text-ink transition hover:border-ink disabled:opacity-60"
                  >
                    {COPY.essentialBtn}
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() =>
                      void persistChoice(
                        analyticsEnabled ? "accepted_all" : "essential_only"
                      )
                    }
                    className="inline-flex h-8 items-center rounded-full border-2 border-ink bg-highlight px-3.5 text-[11px] font-extrabold text-ink transition hover:brightness-95 disabled:opacity-60"
                  >
                    {COPY.savePrefBtn}
                  </button>
                </>
              )}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}