"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Mail,
} from "lucide-react";
import { CracklyLogo } from "@/components/branding/CracklyLogo";
import { isValidEmail } from "@/lib/auth-shared";
import {
  getSupabaseBrowserClient,
  isSupabaseConfigured,
} from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

const COPY = {
  backLogin: "Back to Sign in",
  requestTitle: "Reset your password",
  requestSubtitle:
    "Enter the email linked to your Crackly account and we will send a password reset link.",
  emailLabel: "Email address",
  emailPlaceholder: "student@example.com",
  sendBtn: "Send reset link",
  sendingBtn: "Sending link...",
  rememberedPrefix: "Remembered your password?",
  loginLink: "Sign in",

  sentTitle: "Check your email inbox",
  sentBodyPrefix: "If an account exists for",
  sentBodySuffix:
    "you will receive a password reset link shortly. Open it on this browser to set a new password.",
  resendBtn: "Resend reset link",
  resendCooldownPrefix: "Resend in",
  resendSuccess: "Reset link sent again. Check your inbox and spam folder.",
  tryDifferentEmail: "Use a different email",

  resetTitle: "Set a new password",
  resetSubtitle: "Choose a strong password (at least 8 characters) for your account.",
  newPasswordLabel: "New password",
  newPasswordPlaceholder: "Minimum 8 characters",
  confirmPasswordLabel: "Confirm new password",
  confirmPasswordPlaceholder: "Re-enter your new password",
  updateBtn: "Update password",
  updatingBtn: "Updating...",

  expiredTitle: "Reset link expired or invalid",
  expiredBody:
    "This password reset link may have expired or already been used. Please request a fresh link below.",
  requestNewLinkBtn: "Request a new link",

  updatedTitle: "Password updated",
  updatedBody: "Your Crackly password has been changed successfully.",
  continueBtn: "Continue to Crackly",

  errMissingConfig:
    "Auth is not configured. Check .env.local keys and restart the server.",
  errInvalidEmail: "Please enter a valid email address.",
  errShortPassword: "Password must be at least 8 characters long.",
  errMismatch: "Both passwords must match.",
  errSamePassword: "New password must be different from your previous password.",
  errRateLimit: "Too many requests right now. Please wait a minute and try again.",
  errGeneric: "Something went wrong. Please try again.",
} as const;

function ForgotPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isResetParam = searchParams.get("mode") === "reset";

  const [mode, setMode] = useState<"request" | "reset">(
    isResetParam ? "reset" : "request"
  );
  const [checkingSession, setCheckingSession] = useState(isResetParam);
  const [hasValidSession, setHasValidSession] = useState(false);

  const [email, setEmail] = useState("");
  const [sentEmail, setSentEmail] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [resendMsg, setResendMsg] = useState<string | null>(null);
  const [resendLoading, setResendLoading] = useState(false);

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [passwordUpdated, setPasswordUpdated] = useState(false);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setMode(isResetParam ? "reset" : "request");
  }, [isResetParam]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  useEffect(() => {
    if (!isSupabaseConfigured()) {
      setCheckingSession(false);
      return;
    }

    const supabase = getSupabaseBrowserClient();
    let active = true;

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === "PASSWORD_RECOVERY" && session?.user) {
        setMode("reset");
        setHasValidSession(true);
        setCheckingSession(false);
        setErrorMsg(null);
      }
    });

    if (isResetParam) {
      setCheckingSession(true);
      void supabase.auth.getUser().then(({ data }) => {
        if (!active) return;
        setHasValidSession(Boolean(data.user));
        setCheckingSession(false);
      });
    } else {
      setCheckingSession(false);
    }

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [isResetParam]);

  const sendResetEmail = async (targetEmail: string) => {
    const supabase = getSupabaseBrowserClient();
    const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(
      "/forgot-password?mode=reset"
    )}`;
    return supabase.auth.resetPasswordForEmail(targetEmail, { redirectTo });
  };

  const handleRequestSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMsg(null);
    setResendMsg(null);

    if (!isSupabaseConfigured()) {
      setErrorMsg(COPY.errMissingConfig);
      return;
    }

    const cleanEmail = email.trim().toLowerCase();
    if (!isValidEmail(cleanEmail)) {
      setErrorMsg(COPY.errInvalidEmail);
      return;
    }

    setLoading(true);
    try {
      const { error } = await sendResetEmail(cleanEmail);
      if (error) {
        const msg = error.message.toLowerCase();
        if (msg.includes("rate limit") || msg.includes("too many")) {
          setErrorMsg(COPY.errRateLimit);
        } else {
          setErrorMsg(error.message || COPY.errGeneric);
        }
        return;
      }

      setSentEmail(cleanEmail);
      setResendCooldown(60);
    } catch {
      setErrorMsg(COPY.errGeneric);
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (!sentEmail || resendCooldown > 0 || resendLoading) return;
    setResendMsg(null);
    setResendLoading(true);

    try {
      const { error } = await sendResetEmail(sentEmail);
      if (error) {
        setResendMsg(error.message || COPY.errRateLimit);
      } else {
        setResendMsg(COPY.resendSuccess);
        setResendCooldown(60);
      }
    } catch {
      setResendMsg(COPY.errGeneric);
    } finally {
      setResendLoading(false);
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!isSupabaseConfigured()) {
      setErrorMsg(COPY.errMissingConfig);
      return;
    }

    if (newPassword.length < 8) {
      setErrorMsg(COPY.errShortPassword);
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg(COPY.errMismatch);
      return;
    }

    setLoading(true);
    try {
      const supabase = getSupabaseBrowserClient();
      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      });

      if (error) {
        const msg = error.message.toLowerCase();
        if (msg.includes("different from the old")) {
          setErrorMsg(COPY.errSamePassword);
        } else if (msg.includes("rate limit") || msg.includes("too many")) {
          setErrorMsg(COPY.errRateLimit);
        } else {
          setErrorMsg(error.message || COPY.errGeneric);
        }
        return;
      }

      setPasswordUpdated(true);
    } catch {
      setErrorMsg(COPY.errGeneric);
    } finally {
      setLoading(false);
    }
  };

  const switchToRequestMode = () => {
    setErrorMsg(null);
    setResendMsg(null);
    setSentEmail(null);
    setPasswordUpdated(false);
    setMode("request");
    router.replace("/forgot-password");
  };

  return (
    <div className="flex min-h-dvh flex-col bg-paper px-4 py-6 text-ink sm:px-6">
      {/* Top Minimal Header */}
      <div className="mx-auto flex w-full max-w-md items-center justify-between">
        <Link
          href="/login"
          className="inline-flex h-8 items-center gap-1.5 rounded-full border border-paper-line bg-white px-3 text-xs font-bold text-ink transition hover:border-ink"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>{COPY.backLogin}</span>
        </Link>
        <CracklyLogo size="sm" animate={false} />
      </div>

      <main className="mx-auto my-auto w-full max-w-md py-8">
        <div className="rounded-3xl border-2 border-ink bg-white p-6 shadow-[4px_4px_0px_#1A1A1A] sm:p-7">
          {mode === "reset" ? (
            checkingSession ? (
              <div className="flex flex-col items-center justify-center py-8 text-center">
                <Loader2 className="h-6 w-6 animate-spin text-ink-muted" />
                <p className="mt-3 text-xs font-semibold text-ink-muted">
                  Verifying reset link...
                </p>
              </div>
            ) : passwordUpdated ? (
              <div className="text-center">
                <div className="mx-auto mb-4 inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-emerald-200 bg-emerald-50 text-emerald-700">
                  <CheckCircle2 className="h-6 w-6" />
                </div>
                <h1 className="text-xl font-black tracking-tight text-ink">
                  {COPY.updatedTitle}
                </h1>
                <p className="mt-2 text-xs leading-relaxed text-ink-muted sm:text-[13px]">
                  {COPY.updatedBody}
                </p>
                <Link
                  href="/"
                  className="mt-5 inline-flex h-11 w-full items-center justify-center rounded-2xl border-2 border-ink bg-highlight px-4 text-sm font-black text-ink transition hover:brightness-95"
                >
                  {COPY.continueBtn}
                </Link>
              </div>
            ) : !hasValidSession ? (
              <div className="text-center">
                <div className="mx-auto mb-4 inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-rose-200 bg-rose-50 text-rose-700">
                  <AlertCircle className="h-6 w-6" />
                </div>
                <h1 className="text-xl font-black tracking-tight text-ink">
                  {COPY.expiredTitle}
                </h1>
                <p className="mt-2 text-xs leading-relaxed text-ink-muted sm:text-[13px]">
                  {COPY.expiredBody}
                </p>
                <button
                  type="button"
                  onClick={switchToRequestMode}
                  className="mt-5 inline-flex h-11 w-full items-center justify-center rounded-2xl border-2 border-ink bg-highlight px-4 text-sm font-black text-ink transition hover:brightness-95"
                >
                  {COPY.requestNewLinkBtn}
                </button>
              </div>
            ) : (
              <>
                <div className="mb-5">
                  <h1 className="text-2xl font-black tracking-tight text-ink">
                    {COPY.resetTitle}
                  </h1>
                  <p className="mt-1.5 text-xs leading-relaxed text-ink-muted sm:text-[13px]">
                    {COPY.resetSubtitle}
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

                <form
                  onSubmit={(e) => void handleUpdatePassword(e)}
                  className="space-y-4"
                >
                  <div>
                    <label
                      htmlFor="new-password"
                      className="mb-1.5 block text-xs font-extrabold text-ink"
                    >
                      {COPY.newPasswordLabel}
                    </label>
                    <div className="relative">
                      <input
                        id="new-password"
                        type={showNewPassword ? "text" : "password"}
                        autoComplete="new-password"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        disabled={loading}
                        placeholder={COPY.newPasswordPlaceholder}
                        className="h-11 w-full rounded-xl border border-paper-line bg-[#FAF9F6] pl-3.5 pr-10 text-sm text-ink placeholder:text-ink-muted/70 focus:border-ink focus:bg-white focus:outline-none disabled:opacity-60"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword((p) => !p)}
                        aria-label={
                          showNewPassword ? "Hide password" : "Show password"
                        }
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-ink-muted hover:text-ink"
                      >
                        {showNewPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="confirm-password"
                      className="mb-1.5 block text-xs font-extrabold text-ink"
                    >
                      {COPY.confirmPasswordLabel}
                    </label>
                    <div className="relative">
                      <input
                        id="confirm-password"
                        type={showConfirmPassword ? "text" : "password"}
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        disabled={loading}
                        placeholder={COPY.confirmPasswordPlaceholder}
                        className="h-11 w-full rounded-xl border border-paper-line bg-[#FAF9F6] pl-3.5 pr-10 text-sm text-ink placeholder:text-ink-muted/70 focus:border-ink focus:bg-white focus:outline-none disabled:opacity-60"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword((p) => !p)}
                        aria-label={
                          showConfirmPassword ? "Hide password" : "Show password"
                        }
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-ink-muted hover:text-ink"
                      >
                        {showConfirmPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className={cn(
                      "inline-flex h-11 w-full items-center justify-center gap-2 rounded-2xl border-2 border-ink bg-highlight px-4 text-sm font-black text-ink transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-60"
                    )}
                  >
                    {loading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <KeyRound className="h-4 w-4" />
                    )}
                    <span>{loading ? COPY.updatingBtn : COPY.updateBtn}</span>
                  </button>
                </form>
              </>
            )
          ) : sentEmail ? (
            <div className="text-center">
              <div className="mx-auto mb-4 inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-emerald-200 bg-emerald-50 text-emerald-700">
                <Mail className="h-6 w-6" />
              </div>
              <h1 className="text-xl font-black tracking-tight text-ink">
                {COPY.sentTitle}
              </h1>
              <p className="mt-2 text-xs leading-relaxed text-ink-muted sm:text-[13px]">
                {COPY.sentBodyPrefix}{" "}
                <strong className="font-bold text-ink">{sentEmail}</strong>,{" "}
                {COPY.sentBodySuffix}
              </p>

              {resendMsg && (
                <p className="mt-3 rounded-xl border border-paper-line bg-[#FAF9F6] px-3 py-2 text-[11.5px] font-semibold text-ink">
                  {resendMsg}
                </p>
              )}

              <div className="mt-5 flex flex-col gap-2.5">
                <button
                  type="button"
                  disabled={resendCooldown > 0 || resendLoading}
                  onClick={() => void handleResend()}
                  className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-2xl border border-ink/25 bg-paper px-4 text-xs font-extrabold text-ink transition hover:border-ink disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {resendLoading && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  )}
                  <span>
                    {resendCooldown > 0
                      ? `${COPY.resendCooldownPrefix} ${resendCooldown}s`
                      : COPY.resendBtn}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setSentEmail(null);
                    setResendMsg(null);
                    setErrorMsg(null);
                  }}
                  className="inline-flex h-9 w-full items-center justify-center rounded-2xl text-xs font-bold text-ink-muted hover:text-ink"
                >
                  {COPY.tryDifferentEmail}
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="mb-5">
                <h1 className="text-2xl font-black tracking-tight text-ink">
                  {COPY.requestTitle}
                </h1>
                <p className="mt-1.5 text-xs leading-relaxed text-ink-muted sm:text-[13px]">
                  {COPY.requestSubtitle}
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

              <form
                onSubmit={(e) => void handleRequestSubmit(e)}
                className="space-y-4"
              >
                <div>
                  <label
                    htmlFor="reset-email"
                    className="mb-1.5 block text-xs font-extrabold text-ink"
                  >
                    {COPY.emailLabel}
                  </label>
                  <input
                    id="reset-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    disabled={loading}
                    placeholder={COPY.emailPlaceholder}
                    className="h-11 w-full rounded-xl border border-paper-line bg-[#FAF9F6] px-3.5 text-sm text-ink placeholder:text-ink-muted/70 focus:border-ink focus:bg-white focus:outline-none disabled:opacity-60"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className={cn(
                    "inline-flex h-11 w-full items-center justify-center gap-2 rounded-2xl border-2 border-ink bg-highlight px-4 text-sm font-black text-ink transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-60"
                  )}
                >
                  {loading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Mail className="h-4 w-4" />
                  )}
                  <span>{loading ? COPY.sendingBtn : COPY.sendBtn}</span>
                </button>
              </form>

              <p className="mt-5 text-center text-xs text-ink-muted">
                {COPY.rememberedPrefix}{" "}
                <Link
                  href="/login"
                  className="font-extrabold text-ink underline decoration-ink/40 underline-offset-2 hover:text-accent"
                >
                  {COPY.loginLink}
                </Link>
              </p>
            </>
          )}
        </div>
      </main>
    </div>
  );
}

export default function ForgotPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center bg-paper text-ink">
          <Loader2 className="h-6 w-6 animate-spin text-ink-muted" />
        </div>
      }
    >
      <ForgotPasswordForm />
    </Suspense>
  );
}