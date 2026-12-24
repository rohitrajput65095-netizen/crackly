"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Eye, EyeOff, Loader2, LogIn } from "lucide-react";
import { CracklyLogo } from "@/components/branding/CracklyLogo";
import { isValidEmail, safeRedirectPath } from "@/lib/auth-shared";
import {
  getSupabaseBrowserClient,
  isSupabaseConfigured,
} from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

const COPY = {
  backHome: "Back",
  title: "Sign in to Crackly",
  subtitle: "Sync your class, saved notes, and daily progress.",
  googleBtn: "Continue with Google",
  orDivider: "or with email",
  emailLabel: "Email address",
  emailPlaceholder: "student@example.com",
  passwordLabel: "Password",
  passwordPlaceholder: "Enter your password",
  forgotLink: "Forgot password?",
  submitBtn: "Sign in",
  submittingBtn: "Signing in...",
  noAccount: "New to Crackly?",
  signupLink: "Create account",
  mobileNote: "Sign in with Google or Email. Mobile OTP login is coming soon.",
  legalNotePrefix: "By signing in, you agree to Crackly's",
  termsLink: "Terms",
  andWord: "and",
  privacyLink: "Privacy Policy",
  errMissingConfig:
    "Auth is not configured. Check .env.local keys and restart the server.",
  errInvalidEmail: "Please enter a valid email address.",
  errEmptyPassword: "Please enter your password.",
  errInvalidCreds: "Incorrect email or password. Please try again.",
  errEmailUnconfirmed:
    "Please verify your email from your inbox before signing in.",
  errGeneric: "Could not sign in right now. Please try again.",
} as const;

function mapCallbackError(code: string | null): string | null {
  if (!code) return null;
  if (code === "auth_config_missing") return COPY.errMissingConfig;
  if (
    code === "missing_auth_code" ||
    code === "auth_failed" ||
    code === "no_session"
  ) {
    return COPY.errGeneric;
  }
  return COPY.errGeneric;
}

function GoogleIcon() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.52 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.58-5.17 3.58-8.83Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.94-2.9l-3.88-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.71-4.95H1.28v3.1A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.29 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.28a12 12 0 0 0 0 10.8l4.01-3.1Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.6l4.01 3.1C6.23 6.86 8.88 4.75 12 4.75Z"
      />
    </svg>
  );
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loadingEmail, setLoadingEmail] = useState(false);
  const [loadingGoogle, setLoadingGoogle] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const rawNext = safeRedirectPath(searchParams.get("next"), "/");
  const nextPath =
    rawNext.startsWith("/login") || rawNext.startsWith("/signup")
      ? "/"
      : rawNext;
  const callbackErrorCode = searchParams.get("error");

  const routeAfterAuth = async (userId: string) => {
    const supabase = getSupabaseBrowserClient();
    const [{ data: profile }, { data: consent }] = await Promise.all([
      supabase
        .from("profiles")
        .select("onboarding_completed")
        .eq("id", userId)
        .maybeSingle(),
      supabase
        .from("user_consents")
        .select("terms_accepted_at")
        .eq("user_id", userId)
        .maybeSingle(),
    ]);

    if (!profile?.onboarding_completed || !consent?.terms_accepted_at) {
      const target =
        nextPath !== "/"
          ? `/onboarding?next=${encodeURIComponent(nextPath)}`
          : "/onboarding";
      router.replace(target);
      router.refresh();
      return;
    }

    router.replace(nextPath);
    router.refresh();
  };

  useEffect(() => {
    if (!isSupabaseConfigured()) return;

    let cancelled = false;
    const supabase = getSupabaseBrowserClient();

    void supabase.auth.getUser().then(async ({ data }) => {
      if (cancelled || !data.user) return;
      await routeAfterAuth(data.user.id);
    });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!callbackErrorCode) return;
    setErrorMsg(mapCallbackError(callbackErrorCode));
  }, [callbackErrorCode]);

  const handleGoogleLogin = async () => {
    setErrorMsg(null);
    if (!isSupabaseConfigured()) {
      setErrorMsg(COPY.errMissingConfig);
      return;
    }

    setLoadingGoogle(true);
    try {
      const supabase = getSupabaseBrowserClient();
      const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`;
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo },
      });
      if (error) {
        setErrorMsg(error.message || COPY.errGeneric);
        setLoadingGoogle(false);
      }
    } catch {
      setErrorMsg(COPY.errGeneric);
      setLoadingGoogle(false);
    }
  };

  const handleEmailLogin = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!isSupabaseConfigured()) {
      setErrorMsg(COPY.errMissingConfig);
      return;
    }

    const cleanEmail = email.trim().toLowerCase();
    if (!isValidEmail(cleanEmail)) {
      setErrorMsg(COPY.errInvalidEmail);
      return;
    }
    if (!password) {
      setErrorMsg(COPY.errEmptyPassword);
      return;
    }

    setLoadingEmail(true);
    try {
      const supabase = getSupabaseBrowserClient();
      const { data, error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });

      if (error) {
        const msg = error.message.toLowerCase();
        if (msg.includes("invalid login credentials")) {
          setErrorMsg(COPY.errInvalidCreds);
        } else if (msg.includes("email not confirmed")) {
          setErrorMsg(COPY.errEmailUnconfirmed);
        } else {
          setErrorMsg(error.message || COPY.errGeneric);
        }
        return;
      }

      if (!data.user) {
        setErrorMsg(COPY.errGeneric);
        return;
      }

      await routeAfterAuth(data.user.id);
    } catch {
      setErrorMsg(COPY.errGeneric);
    } finally {
      setLoadingEmail(false);
    }
  };

  const busy = loadingEmail || loadingGoogle;

  return (
    <div className="flex min-h-dvh flex-col bg-paper px-4 py-6 text-ink sm:px-6">
      {/* Top Minimal Header */}
      <div className="mx-auto flex w-full max-w-md items-center justify-between">
        <Link
          href="/"
          className="inline-flex h-8 items-center gap-1.5 rounded-full border border-paper-line bg-white px-3 text-xs font-bold text-ink transition hover:border-ink"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>{COPY.backHome}</span>
        </Link>
        <CracklyLogo size="sm" animate={false} />
      </div>

      {/* Main Textbook-Notebook Card */}
      <main className="mx-auto my-auto w-full max-w-md py-8">
        <div className="rounded-3xl border-2 border-ink bg-white p-6 shadow-[4px_4px_0px_#1A1A1A] sm:p-7">
          <div className="mb-5">
            <h1 className="text-2xl font-black tracking-tight text-ink">
              {COPY.title}
            </h1>
            <p className="mt-1.5 text-xs leading-relaxed text-ink-muted sm:text-[13px]">
              {COPY.subtitle}
            </p>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-900"
            >
              {errorMsg}
            </div>
          )}

          {/* Google Sign-In */}
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleGoogleLogin()}
            className="inline-flex h-11 w-full items-center justify-center gap-2.5 rounded-2xl border border-ink/25 bg-paper px-4 text-sm font-extrabold text-ink transition hover:border-ink hover:bg-white disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loadingGoogle ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <GoogleIcon />
            )}
            <span>{COPY.googleBtn}</span>
          </button>

          <div className="my-5 flex items-center gap-3">
            <span className="h-px flex-1 bg-paper-line" />
            <span className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
              {COPY.orDivider}
            </span>
            <span className="h-px flex-1 bg-paper-line" />
          </div>

          {/* Email / Password Form */}
          <form onSubmit={(e) => void handleEmailLogin(e)} className="space-y-4">
            <div>
              <label
                htmlFor="login-email"
                className="mb-1.5 block text-xs font-extrabold text-ink"
              >
                {COPY.emailLabel}
              </label>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={busy}
                placeholder={COPY.emailPlaceholder}
                className="h-11 w-full rounded-xl border border-paper-line bg-[#FAF9F6] px-3.5 text-sm text-ink placeholder:text-ink-muted/70 focus:border-ink focus:bg-white focus:outline-none disabled:opacity-60"
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label
                  htmlFor="login-password"
                  className="text-xs font-extrabold text-ink"
                >
                  {COPY.passwordLabel}
                </label>
                <Link
                  href="/forgot-password"
                  className="text-[11px] font-bold text-accent hover:underline"
                >
                  {COPY.forgotLink}
                </Link>
              </div>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={busy}
                  placeholder={COPY.passwordPlaceholder}
                  className="h-11 w-full rounded-xl border border-paper-line bg-[#FAF9F6] pl-3.5 pr-10 text-sm text-ink placeholder:text-ink-muted/70 focus:border-ink focus:bg-white focus:outline-none disabled:opacity-60"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((p) => !p)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-ink-muted hover:text-ink"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className={cn(
                "inline-flex h-11 w-full items-center justify-center gap-2 rounded-2xl border-2 border-ink bg-highlight px-4 text-sm font-black text-ink transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-60"
              )}
            >
              {loadingEmail ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <LogIn className="h-4 w-4" />
              )}
              <span>{loadingEmail ? COPY.submittingBtn : COPY.submitBtn}</span>
            </button>
          </form>

          <p className="mt-5 text-center text-xs text-ink-muted">
            {COPY.noAccount}{" "}
            <Link
              href={
                nextPath !== "/"
                  ? `/signup?next=${encodeURIComponent(nextPath)}`
                  : "/signup"
              }
              className="font-extrabold text-ink underline decoration-ink/40 underline-offset-2 hover:text-accent"
            >
              {COPY.signupLink}
            </Link>
          </p>

          <p className="mt-4 border-t border-paper-line/80 pt-3 text-center text-[10.5px] leading-relaxed text-ink-muted">
            {COPY.mobileNote}
          </p>
        </div>

        <p className="mt-4 text-center text-[11px] text-ink-muted">
          {COPY.legalNotePrefix}{" "}
          <Link href="/terms" className="font-bold text-ink hover:underline">
            {COPY.termsLink}
          </Link>{" "}
          {COPY.andWord}{" "}
          <Link href="/privacy" className="font-bold text-ink hover:underline">
            {COPY.privacyLink}
          </Link>
          .
        </p>
      </main>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center bg-paper text-ink">
          <Loader2 className="h-6 w-6 animate-spin text-ink-muted" />
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}