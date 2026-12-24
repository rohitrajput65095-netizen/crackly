"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  ShieldCheck,
  UserPlus,
} from "lucide-react";
import { CracklyLogo } from "@/components/branding/CracklyLogo";
import {
  PENDING_CONSENT_KEY,
  PRIVACY_VERSION,
  TERMS_VERSION,
  computeIsMinorFromDob,
  isValidEmail,
  safeRedirectPath,
  type PendingConsentPayload,
} from "@/lib/auth-shared";
import {
  getSupabaseBrowserClient,
  isSupabaseConfigured,
} from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

const COPY = {
  backHome: "Back",
  title: "Create your Crackly account",
  subtitle: "Save your notes, track progress, and study across devices.",
  googleBtn: "Continue with Google",
  orDivider: "or sign up with email",
  nameLabel: "Full name",
  namePlaceholder: "Enter your full name",
  emailLabel: "Email address",
  emailPlaceholder: "student@example.com",
  passwordLabel: "Password",
  passwordPlaceholder: "Minimum 8 characters",
  dobLabel: "Date of birth",
  dobHint: "Required for student safety and age-appropriate privacy settings.",
  minorBadge: "Under 18 — Parent / Guardian Email Required",
  minorHint:
    "Because the student is under 18, please enter a parent or guardian's email address so we can record consent for this account.",
  parentEmailLabel: "Parent / Guardian email",
  parentEmailPlaceholder: "parent@example.com",
  parentConsentText:
    "I confirm that a parent or legal guardian knows about and permits creating this Crackly account.",
  termsPrefix: "I agree to the",
  termsLink: "Terms & Conditions",
  andWord: "and",
  privacyLink: "Privacy Policy",
  submitBtn: "Create account",
  submittingBtn: "Creating account...",
  haveAccount: "Already have an account?",
  loginLink: "Sign in",
  mobileNote: "Mobile OTP signup is coming soon. Please use Google or Email for now.",
  verifyTitle: "Check your email inbox",
  verifyBodyPrefix: "We sent a verification link to",
  verifyBodySuffix:
    "Click the link in that email to activate your account and complete setup.",
  verifyParentNote:
    "Your parent/guardian email has been recorded. Automated parent verification emails will be enabled before commercial launch.",
  resendBtn: "Resend verification email",
  resendCooldownPrefix: "Resend in",
  goToLogin: "Back to Sign in",
  errMissingConfig:
    "Auth is not configured. Check .env.local keys and restart the server.",
  errInvalidName: "Please enter your full name (at least 2 characters).",
  errInvalidEmail: "Please enter a valid email address.",
  errShortPassword: "Password must be at least 8 characters long.",
  errInvalidDob: "Please select a valid date of birth.",
  errParentEmailRequired: "Please enter a valid parent or guardian email address.",
  errParentEmailSame:
    "Parent/guardian email must be different from the student's email.",
  errTermsRequired: "Please accept the Terms & Conditions and Privacy Policy.",
  errParentConsentRequired:
    "Please confirm parent or guardian permission to continue.",
  errAlreadyExists:
    "An account with this email already exists. Try signing in instead.",
  errRateLimit: "Too many attempts right now. Please wait a minute and try again.",
  errGeneric: "Could not create your account right now. Please try again.",
  resendSent: "Verification email sent again. Check your inbox and spam folder.",
} as const;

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

function SignupForm() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [dob, setDob] = useState("");
  const [todayStr, setTodayStr] = useState("");
  const [parentEmail, setParentEmail] = useState("");
  const [parentConfirmed, setParentConfirmed] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);

  const [loadingEmail, setLoadingEmail] = useState(false);
  const [loadingGoogle, setLoadingGoogle] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [successEmail, setSuccessEmail] = useState<string | null>(null);
  const [successWasMinor, setSuccessWasMinor] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [resendLoading, setResendLoading] = useState(false);
  const [resendMsg, setResendMsg] = useState<string | null>(null);

  const rawNext = safeRedirectPath(searchParams.get("next"), "/");
  const nextPath =
    rawNext.startsWith("/login") || rawNext.startsWith("/signup")
      ? "/"
      : rawNext;

  const isMinor = useMemo(() => (dob ? computeIsMinorFromDob(dob) : null), [dob]);

  useEffect(() => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    setTodayStr(`${y}-${m}-${d}`);
  }, []);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    let cancelled = false;
    const supabase = getSupabaseBrowserClient();

    void supabase.auth.getUser().then(({ data }) => {
      if (cancelled || !data.user) return;
      const target =
        nextPath !== "/"
          ? `/onboarding?next=${encodeURIComponent(nextPath)}`
          : "/onboarding";
      router.replace(target);
      router.refresh();
    });

    return () => {
      cancelled = true;
    };
  }, [nextPath, router]);

  const handleGoogleSignup = async () => {
    setErrorMsg(null);
    if (!isSupabaseConfigured()) {
      setErrorMsg(COPY.errMissingConfig);
      return;
    }

    // Save any consent info the user already filled so /onboarding can reuse it
    try {
      const dobValid = dob ? computeIsMinorFromDob(dob) : null;
      if (termsAccepted && dobValid !== null) {
        const cleanParent =
          dobValid && isValidEmail(parentEmail.trim())
            ? parentEmail.trim().toLowerCase()
            : null;
        if (!dobValid || (cleanParent && parentConfirmed)) {
          const payload: PendingConsentPayload = {
            termsVersion: TERMS_VERSION,
            privacyVersion: PRIVACY_VERSION,
            acceptedAt: new Date().toISOString(),
            dateOfBirth: dob.trim(),
            parentEmail: cleanParent,
          };
          window.localStorage.setItem(
            PENDING_CONSENT_KEY,
            JSON.stringify(payload)
          );
        }
      }
    } catch {
      // non-blocking; /onboarding will collect consent if unavailable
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

  const handleEmailSignup = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!isSupabaseConfigured()) {
      setErrorMsg(COPY.errMissingConfig);
      return;
    }

    const cleanName = fullName.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanDob = dob.trim();
    const minorStatus = computeIsMinorFromDob(cleanDob);
    const cleanParentEmail = parentEmail.trim().toLowerCase();

    if (cleanName.length < 2) {
      setErrorMsg(COPY.errInvalidName);
      return;
    }
    if (!isValidEmail(cleanEmail)) {
      setErrorMsg(COPY.errInvalidEmail);
      return;
    }
    if (password.length < 8) {
      setErrorMsg(COPY.errShortPassword);
      return;
    }
    if (minorStatus === null) {
      setErrorMsg(COPY.errInvalidDob);
      return;
    }
    if (minorStatus) {
      if (!isValidEmail(cleanParentEmail)) {
        setErrorMsg(COPY.errParentEmailRequired);
        return;
      }
      if (cleanParentEmail === cleanEmail) {
        setErrorMsg(COPY.errParentEmailSame);
        return;
      }
      if (!parentConfirmed) {
        setErrorMsg(COPY.errParentConsentRequired);
        return;
      }
    }
    if (!termsAccepted) {
      setErrorMsg(COPY.errTermsRequired);
      return;
    }

    const acceptedAt = new Date().toISOString();
    setLoadingEmail(true);

    try {
      const supabase = getSupabaseBrowserClient();
      const emailRedirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`;

      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          emailRedirectTo,
          data: {
            full_name: cleanName,
            terms_version: TERMS_VERSION,
            privacy_version: PRIVACY_VERSION,
            terms_accepted_at: acceptedAt,
            date_of_birth: cleanDob,
            parent_email: minorStatus ? cleanParentEmail : null,
          },
        },
      });

      if (error) {
        const msg = error.message.toLowerCase();
        if (msg.includes("already registered") || msg.includes("already exists")) {
          setErrorMsg(COPY.errAlreadyExists);
        } else if (msg.includes("rate limit") || msg.includes("too many")) {
          setErrorMsg(COPY.errRateLimit);
        } else {
          setErrorMsg(error.message || COPY.errGeneric);
        }
        return;
      }

      if (!data.user) {
        setErrorMsg(COPY.errGeneric);
        return;
      }

      // Supabase returns empty identities when email enumeration protection hides duplicate signups
      if (
        Array.isArray(data.user.identities) &&
        data.user.identities.length === 0
      ) {
        setErrorMsg(COPY.errAlreadyExists);
        return;
      }

      // If email confirmation is disabled and a session is immediately active, persist consent now
      if (data.session) {
        await Promise.all([
          supabase.from("profiles").update({ full_name: cleanName }).eq("id", data.user.id),
          supabase.from("user_consents").upsert(
            {
              user_id: data.user.id,
              terms_version: TERMS_VERSION,
              privacy_version: PRIVACY_VERSION,
              terms_accepted_at: acceptedAt,
              privacy_accepted_at: acceptedAt,
              date_of_birth: cleanDob,
              parent_email: minorStatus ? cleanParentEmail : null,
              parent_consent_requested_at: minorStatus ? acceptedAt : null,
            },
            { onConflict: "user_id" }
          ),
        ]);

        const onboardTarget =
          nextPath !== "/"
            ? `/onboarding?next=${encodeURIComponent(nextPath)}`
            : "/onboarding";
        router.replace(onboardTarget);
        router.refresh();
        return;
      }

      setSuccessEmail(cleanEmail);
      setSuccessWasMinor(minorStatus);
      setResendCooldown(60);
    } catch {
      setErrorMsg(COPY.errGeneric);
    } finally {
      setLoadingEmail(false);
    }
  };

  const handleResendEmail = async () => {
    if (!successEmail || resendCooldown > 0 || resendLoading) return;
    setResendMsg(null);
    setResendLoading(true);
    try {
      const supabase = getSupabaseBrowserClient();
      const emailRedirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`;
      const { error } = await supabase.auth.resend({
        type: "signup",
        email: successEmail,
        options: { emailRedirectTo },
      });
      if (error) {
        setResendMsg(error.message || COPY.errRateLimit);
      } else {
        setResendMsg(COPY.resendSent);
        setResendCooldown(60);
      }
    } catch {
      setResendMsg(COPY.errGeneric);
    } finally {
      setResendLoading(false);
    }
  };

  const busy = loadingEmail || loadingGoogle;
  const consentReady =
    termsAccepted && (isMinor === true ? parentConfirmed : true);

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

      <main className="mx-auto my-auto w-full max-w-md py-8">
        <div className="rounded-3xl border-2 border-ink bg-white p-6 shadow-[4px_4px_0px_#1A1A1A] sm:p-7">
          {successEmail ? (
            <div className="text-center">
              <div className="mx-auto mb-4 inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-emerald-200 bg-emerald-50 text-emerald-700">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <h1 className="text-xl font-black tracking-tight text-ink">
                {COPY.verifyTitle}
              </h1>
              <p className="mt-2 text-xs leading-relaxed text-ink-muted sm:text-[13px]">
                {COPY.verifyBodyPrefix}{" "}
                <strong className="font-bold text-ink">{successEmail}</strong>.{" "}
                {COPY.verifyBodySuffix}
              </p>

              {successWasMinor && (
                <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50/70 p-3 text-left text-[11.5px] leading-relaxed text-amber-950">
                  {COPY.verifyParentNote}
                </div>
              )}

              {resendMsg && (
                <p className="mt-3 rounded-xl border border-paper-line bg-[#FAF9F6] px-3 py-2 text-[11.5px] font-semibold text-ink">
                  {resendMsg}
                </p>
              )}

              <div className="mt-5 flex flex-col gap-2.5">
                <button
                  type="button"
                  disabled={resendCooldown > 0 || resendLoading}
                  onClick={() => void handleResendEmail()}
                  className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-2xl border border-ink/25 bg-paper px-4 text-xs font-extrabold text-ink transition hover:border-ink disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {resendLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>
                    {resendCooldown > 0
                      ? `${COPY.resendCooldownPrefix} ${resendCooldown}s`
                      : COPY.resendBtn}
                  </span>
                </button>
                <Link
                  href="/login"
                  className="inline-flex h-10 w-full items-center justify-center rounded-2xl border-2 border-ink bg-highlight px-4 text-xs font-black text-ink transition hover:brightness-95"
                >
                  {COPY.goToLogin}
                </Link>
              </div>
            </div>
          ) : (
            <>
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

              {/* Google Sign-Up */}
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleGoogleSignup()}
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

              {/* Email Registration Form */}
              <form
                onSubmit={(e) => void handleEmailSignup(e)}
                className="space-y-3.5"
              >
                <div>
                  <label
                    htmlFor="signup-name"
                    className="mb-1.5 block text-xs font-extrabold text-ink"
                  >
                    {COPY.nameLabel}
                  </label>
                  <input
                    id="signup-name"
                    type="text"
                    autoComplete="name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    disabled={busy}
                    placeholder={COPY.namePlaceholder}
                    className="h-11 w-full rounded-xl border border-paper-line bg-[#FAF9F6] px-3.5 text-sm text-ink placeholder:text-ink-muted/70 focus:border-ink focus:bg-white focus:outline-none disabled:opacity-60"
                  />
                </div>

                <div>
                  <label
                    htmlFor="signup-email"
                    className="mb-1.5 block text-xs font-extrabold text-ink"
                  >
                    {COPY.emailLabel}
                  </label>
                  <input
                    id="signup-email"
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
                  <label
                    htmlFor="signup-password"
                    className="mb-1.5 block text-xs font-extrabold text-ink"
                  >
                    {COPY.passwordLabel}
                  </label>
                  <div className="relative">
                    <input
                      id="signup-password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="new-password"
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

                <div>
                  <label
                    htmlFor="signup-dob"
                    className="mb-1.5 block text-xs font-extrabold text-ink"
                  >
                    {COPY.dobLabel}
                  </label>
                  <input
                    id="signup-dob"
                    type="date"
                    min="1920-01-01"
                    max={todayStr || undefined}
                    value={dob}
                    onChange={(e) => {
                      setDob(e.target.value);
                      setParentConfirmed(false);
                    }}
                    disabled={busy}
                    className="h-11 w-full rounded-xl border border-paper-line bg-[#FAF9F6] px-3.5 text-sm text-ink focus:border-ink focus:bg-white focus:outline-none disabled:opacity-60"
                  />
                  <p className="mt-1 text-[11px] text-ink-muted">{COPY.dobHint}</p>
                </div>

                {/* Under-18 Parent/Guardian Consent Section */}
                {isMinor === true && (
                  <div className="space-y-3 rounded-2xl border border-amber-300 bg-amber-50/70 p-3.5">
                    <div className="flex items-start gap-2">
                      <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-800" />
                      <div>
                        <p className="text-xs font-extrabold text-amber-950">
                          {COPY.minorBadge}
                        </p>
                        <p className="mt-0.5 text-[11px] leading-relaxed text-amber-900/90">
                          {COPY.minorHint}
                        </p>
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="signup-parent-email"
                        className="mb-1 block text-xs font-extrabold text-amber-950"
                      >
                        {COPY.parentEmailLabel}
                      </label>
                      <input
                        id="signup-parent-email"
                        type="email"
                        value={parentEmail}
                        onChange={(e) => setParentEmail(e.target.value)}
                        disabled={busy}
                        placeholder={COPY.parentEmailPlaceholder}
                        className="h-10 w-full rounded-xl border border-amber-300 bg-white px-3 text-sm text-ink placeholder:text-ink-muted/70 focus:border-ink focus:outline-none disabled:opacity-60"
                      />
                    </div>

                    <label className="flex cursor-pointer items-start gap-2.5 text-[11.5px] leading-snug text-amber-950">
                      <input
                        type="checkbox"
                        checked={parentConfirmed}
                        onChange={(e) => setParentConfirmed(e.target.checked)}
                        disabled={busy}
                        className="mt-0.5 h-4 w-4 shrink-0 accent-[#1A1A1A]"
                      />
                      <span>{COPY.parentConsentText}</span>
                    </label>
                  </div>
                )}

                {/* Unticked Terms & Privacy Checkbox */}
                <label className="flex cursor-pointer items-start gap-2.5 pt-1 text-[11.5px] leading-snug text-ink-muted">
                  <input
                    type="checkbox"
                    checked={termsAccepted}
                    onChange={(e) => setTermsAccepted(e.target.checked)}
                    disabled={busy}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-[#1A1A1A]"
                  />
                  <span>
                    {COPY.termsPrefix}{" "}
                    <Link
                      href="/terms"
                      target="_blank"
                      className="font-bold text-ink underline decoration-ink/40 underline-offset-2 hover:text-accent"
                    >
                      {COPY.termsLink}
                    </Link>{" "}
                    {COPY.andWord}{" "}
                    <Link
                      href="/privacy"
                      target="_blank"
                      className="font-bold text-ink underline decoration-ink/40 underline-offset-2 hover:text-accent"
                    >
                      {COPY.privacyLink}
                    </Link>
                    .
                  </span>
                </label>

                <button
                  type="submit"
                  disabled={busy || !consentReady}
                  className={cn(
                    "mt-1 inline-flex h-11 w-full items-center justify-center gap-2 rounded-2xl border-2 border-ink bg-highlight px-4 text-sm font-black text-ink transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-50"
                  )}
                >
                  {loadingEmail ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <UserPlus className="h-4 w-4" />
                  )}
                  <span>{loadingEmail ? COPY.submittingBtn : COPY.submitBtn}</span>
                </button>
              </form>

              <p className="mt-5 text-center text-xs text-ink-muted">
                {COPY.haveAccount}{" "}
                <Link
                  href={
                    nextPath !== "/"
                      ? `/login?next=${encodeURIComponent(nextPath)}`
                      : "/login"
                  }
                  className="font-extrabold text-ink underline decoration-ink/40 underline-offset-2 hover:text-accent"
                >
                  {COPY.loginLink}
                </Link>
              </p>

              <p className="mt-4 border-t border-paper-line/80 pt-3 text-center text-[10.5px] leading-relaxed text-ink-muted">
                {COPY.mobileNote}
              </p>
            </>
          )}
        </div>
      </main>
    </div>
  );
}

export default function SignupPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center bg-paper text-ink">
          <Loader2 className="h-6 w-6 animate-spin text-ink-muted" />
        </div>
      }
    >
      <SignupForm />
    </Suspense>
  );
}