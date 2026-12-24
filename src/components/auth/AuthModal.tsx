"use client";

import { useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { CheckCircle2, Mail, ShieldCheck, Sparkles, X } from "lucide-react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  redirectTo?: string;
}

export function AuthModal({ open, onClose, redirectTo }: AuthModalProps) {
  const [email, setEmail] = useState("");
  const [loadingProvider, setLoadingProvider] = useState<
    "google" | "email" | null
  >(null);
  const [sentEmail, setSentEmail] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!open || typeof document === "undefined") return null;

  const getCallbackUrl = () => {
    const origin = window.location.origin;
    const target =
      redirectTo && redirectTo.startsWith("/")
        ? redirectTo
        : `${window.location.pathname}${window.location.search}` || "/";
    return `${origin}/auth/callback?next=${encodeURIComponent(target)}`;
  };

  const handleGoogleLogin = async () => {
    setErrorMsg(null);
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setErrorMsg("Supabase keys .env.local me set nahi hain.");
      return;
    }

    setLoadingProvider("google");
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: getCallbackUrl(),
        },
      });
      if (error) {
        setErrorMsg(error.message);
        setLoadingProvider(null);
      }
    } catch {
      setErrorMsg("Google login start nahi ho paaya. Dubara try karo.");
      setLoadingProvider(null);
    }
  };

  const handleMagicLink = async (e: FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim();
    if (!cleanEmail) return;

    setErrorMsg(null);
    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      setErrorMsg("Supabase keys .env.local me set nahi hain.");
      return;
    }

    setLoadingProvider("email");
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email: cleanEmail,
        options: {
          emailRedirectTo: getCallbackUrl(),
        },
      });
      if (error) {
        setErrorMsg(error.message);
      } else {
        setSentEmail(true);
      }
    } catch {
      setErrorMsg("Login link nahi bhej paaye. Dubara try karo.");
    } finally {
      setLoadingProvider(null);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-ink/55 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Sign in to Crackly"
      onClick={onClose}
    >
      <div
        className="relative max-h-[90vh] w-full max-w-md overflow-y-auto rounded-3xl border-2 border-ink bg-paper p-5 text-ink shadow-[6px_6px_0px_#1A1A1A] sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-paper-line pb-3.5">
          <div>
            <div className="mb-1 inline-flex items-center gap-1.5 rounded-full border border-ink/20 bg-highlight px-2.5 py-0.5 text-[11px] font-extrabold text-ink">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Crackly Account</span>
            </div>
            <h2 className="text-xl font-black tracking-tight text-ink">
              Login & Sync Plan
            </h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              Apna daily quota, study notes aur UPI pass safe rakho.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-paper-line bg-white text-ink hover:border-ink"
            aria-label="Close login modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {errorMsg && (
          <div className="mt-3 rounded-2xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-900">
            {errorMsg}
          </div>
        )}

        {sentEmail ? (
          <div className="mt-4 rounded-2xl border border-emerald-300 bg-emerald-50 p-4 text-center">
            <CheckCircle2 className="mx-auto h-7 w-7 text-emerald-700" />
            <p className="mt-2 text-sm font-black text-emerald-950">
              Login link bhej diya hai!
            </p>
            <p className="mt-1 text-xs text-emerald-900">
              <strong>{email}</strong> ka inbox/spam check karo aur link par tap
              karo.
            </p>
            <button
              type="button"
              onClick={() => setSentEmail(false)}
              className="mt-3 rounded-full border border-emerald-700/30 bg-white px-3.5 py-1 text-xs font-bold text-emerald-950"
            >
              Dusra email try karo
            </button>
          </div>
        ) : (
          <div className="mt-4 space-y-3.5">
            <button
              type="button"
              disabled={loadingProvider !== null}
              onClick={handleGoogleLogin}
              className="flex h-11 w-full items-center justify-center gap-2.5 rounded-2xl border-2 border-ink bg-white px-4 text-sm font-extrabold text-ink shadow-[3px_3px_0px_#1A1A1A] transition hover:-translate-y-0.5 disabled:opacity-50"
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.5-1.14 2.76-2.4 3.6v3h3.88c2.27-2.09 3.54-5.17 3.54-8.84Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.26v3.1C3.23 21.3 7.31 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.29c-.24-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.61H1.26A11.98 11.98 0 0 0 0 12c0 1.94.46 3.77 1.26 5.39l4.02-3.1Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.23 2.7 1.26 6.61l4.02 3.1c.95-2.85 3.6-4.96 6.72-4.96Z"
                />
              </svg>
              <span>
                {loadingProvider === "google"
                  ? "Google se connect ho raha hai..."
                  : "Continue with Google"}
              </span>
            </button>

            <div className="flex items-center gap-3 py-0.5">
              <div className="h-px flex-1 bg-paper-line" />
              <span className="shrink-0 whitespace-nowrap text-[10px] font-extrabold uppercase tracking-wider text-ink-muted">
                ya email link
              </span>
              <div className="h-px flex-1 bg-paper-line" />
            </div>

            <form onSubmit={handleMagicLink} className="space-y-2.5">
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="student@example.com"
                  className="h-11 w-full rounded-2xl border border-paper-line bg-white pl-10 pr-3.5 text-sm text-ink placeholder:text-ink-muted focus:border-ink focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={loadingProvider !== null || !email.trim()}
                className="h-10 w-full rounded-2xl bg-ink text-xs font-extrabold text-paper transition hover:bg-ink/90 disabled:opacity-50"
              >
                {loadingProvider === "email"
                  ? "Link bhej rahe hain..."
                  : "Send Magic Login Link"}
              </button>
            </form>
          </div>
        )}

        <div className="mt-4 flex items-center gap-1.5 border-t border-paper-line pt-3 text-[11px] font-medium text-ink-muted">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-ink" />
          <span>Guest mode bina login ke bhi chalega.</span>
        </div>
      </div>
    </div>,
    document.body
  );
}