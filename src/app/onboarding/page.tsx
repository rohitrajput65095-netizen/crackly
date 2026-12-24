"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  CheckCircle2,
  Loader2,
  LogOut,
  ShieldCheck,
} from "lucide-react";
import { CracklyLogo } from "@/components/branding/CracklyLogo";
import {
  PENDING_CONSENT_KEY,
  PRIVACY_VERSION,
  TERMS_VERSION,
  computeIsMinorFromDob,
  isValidEmail,
  normalizeOptionalIndianPhone,
  safeRedirectPath,
  type PendingConsentPayload,
} from "@/lib/auth-shared";
import {
  getSupabaseBrowserClient,
  isSupabaseConfigured,
} from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

type BoardOption = "CBSE" | "ICSE" | "STATE" | "OTHER";
type StreamOption = "science" | "commerce" | "arts" | "languages-electives";
type LanguageOption = "hinglish" | "english" | "hindi";
type TeacherOption = "aarav" | "ananya";
type ExamModeOption = "board" | "competitive";

const CLASSES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;

const BOARDS: { value: BoardOption; label: string }[] = [
  { value: "CBSE", label: "CBSE" },
  { value: "ICSE", label: "ICSE" },
  { value: "STATE", label: "State Board" },
  { value: "OTHER", label: "Other" },
];

const STREAMS: { value: StreamOption; label: string }[] = [
  { value: "science", label: "Science" },
  { value: "commerce", label: "Commerce" },
  { value: "arts", label: "Arts / Humanities" },
  { value: "languages-electives", label: "Languages & Electives" },
];

const LANGUAGES: { value: LanguageOption; label: string; hint: string }[] = [
  { value: "hinglish", label: "Hinglish", hint: "Hindi + English mix" },
  { value: "english", label: "English", hint: "Textbook English" },
  { value: "hindi", label: "Hindi", hint: "Clear Hindi" },
];

const TEACHERS: { value: TeacherOption; label: string; hint: string }[] = [
  { value: "aarav", label: "Aarav", hint: "Step-by-step coach" },
  { value: "ananya", label: "Ananya", hint: "Warm & visual guide" },
];

const EXAM_MODES: { value: ExamModeOption; label: string; hint: string }[] = [
  { value: "board", label: "School & Boards", hint: "NCERT & exam writing" },
  { value: "competitive", label: "Competitive", hint: "JEE / NEET / CUET style" },
];

const COPY = {
  title: "Set up your study profile",
  subtitle: "Tell Crackly your class and defaults so your notes and lessons stay synced.",
  signOut: "Sign out",
  nameLabel: "Full name",
  namePlaceholder: "Enter your full name",
  phoneLabel: "Mobile number (optional)",
  phonePlaceholder: "98765 43210",
  phoneHint: "Saved unverified for support updates only. Mobile OTP login will come later.",
  classLabel: "Select your class",
  boardLabel: "Education board",
  streamLabel: "Select your stream",
  languageLabel: "Preferred explanation language",
  teacherLabel: "Default AI teacher",
  examModeLabel: "Primary study goal",
  consentHeading: "Safety & Consent",
  consentDoneTitle: "Terms & age consent already recorded",
  consentDoneNote: "Your consent from signup is safely saved.",
  dobLabel: "Date of birth",
  dobHint: "Required for student safety and age-appropriate privacy settings.",
  dobLockedHint: "Date of birth is locked. Contact support if it needs correction.",
  minorBadge: "Under 18 — Parent / Guardian Email Required",
  minorHint:
    "Because the student is under 18, please enter a parent or guardian's email address to record consent.",
  parentEmailLabel: "Parent / Guardian email",
  parentEmailPlaceholder: "parent@example.com",
  parentConsentText:
    "I confirm that a parent or legal guardian knows about and permits using this Crackly account.",
  termsPrefix: "I agree to the",
  termsLink: "Terms & Conditions",
  andWord: "and",
  privacyLink: "Privacy Policy",
  submitBtn: "Save & start studying",
  submittingBtn: "Saving profile...",
  errMissingConfig:
    "Auth is not configured. Check .env.local keys and restart the server.",
  errInvalidName: "Please enter your full name (at least 2 characters).",
  errInvalidPhone: "Enter a valid 10-digit Indian mobile number, or leave it blank.",
  errClassRequired: "Please select your class (1 to 12).",
  errStreamRequired: "Please select your stream for Class 11 or 12.",
  errInvalidDob: "Please select a valid date of birth.",
  errParentEmailRequired: "Please enter a valid parent or guardian email address.",
  errParentEmailSame:
    "Parent/guardian email must be different from your account email.",
  errParentConsentRequired:
    "Please confirm parent or guardian permission to continue.",
  errTermsRequired: "Please accept the Terms & Conditions and Privacy Policy.",
  errSaveFailed: "Could not save your profile right now. Please try again.",
} as const;

function OnboardingForm() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const rawNext = safeRedirectPath(searchParams.get("next"), "/");
  const nextPath =
    rawNext.startsWith("/login") ||
    rawNext.startsWith("/signup") ||
    rawNext.startsWith("/onboarding")
      ? "/"
      : rawNext;

  const [initializing, setInitializing] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [todayStr, setTodayStr] = useState("");

  const [hasConsentRow, setHasConsentRow] = useState(false);
  const [consentAlreadyAccepted, setConsentAlreadyAccepted] = useState(false);
  const [savedDob, setSavedDob] = useState<string | null>(null);
  const [savedParentEmail, setSavedParentEmail] = useState<string | null>(null);
  const [savedParentRequestedAt, setSavedParentRequestedAt] = useState<
    string | null
  >(null);

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [classLevel, setClassLevel] = useState<number | null>(null);
  const [board, setBoard] = useState<BoardOption>("CBSE");
  const [stream, setStream] = useState<StreamOption | null>(null);
  const [preferredLanguage, setPreferredLanguage] =
    useState<LanguageOption>("hinglish");
  const [preferredTeacher, setPreferredTeacher] =
    useState<TeacherOption>("aarav");
  const [examMode, setExamMode] = useState<ExamModeOption>("board");

  const [dob, setDob] = useState("");
  const [parentEmail, setParentEmail] = useState("");
  const [parentConfirmed, setParentConfirmed] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);

  const [saving, setSaving] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isMinor = useMemo(() => (dob ? computeIsMinorFromDob(dob) : null), [dob]);
  const needsStream = classLevel !== null && classLevel >= 11;
  const needsConsentInputs = !consentAlreadyAccepted;

  useEffect(() => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    setTodayStr(`${y}-${m}-${d}`);
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured()) {
      setErrorMsg(COPY.errMissingConfig);
      setInitializing(false);
      return;
    }

    let cancelled = false;
    const supabase = getSupabaseBrowserClient();

    const loadState = async () => {
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();

        if (cancelled) return;

        if (!user) {
          const loginTarget =
            nextPath !== "/"
              ? `/login?next=${encodeURIComponent(nextPath)}`
              : "/login";
          router.replace(loginTarget);
          return;
        }

        setUserId(user.id);
        setUserEmail(user.email ?? null);

        const [{ data: profile }, { data: consent }] = await Promise.all([
          supabase
            .from("profiles")
            .select(
              "full_name, phone, class_level, board, stream, preferred_language, preferred_teacher, exam_mode, onboarding_completed"
            )
            .eq("id", user.id)
            .maybeSingle(),
          supabase
            .from("user_consents")
            .select(
              "terms_accepted_at, date_of_birth, parent_email, parent_consent_requested_at"
            )
            .eq("user_id", user.id)
            .maybeSingle(),
        ]);

        if (cancelled) return;

        // Already onboarded and consented — continue directly to destination
        if (profile?.onboarding_completed && consent?.terms_accepted_at) {
          router.replace(nextPath);
          router.refresh();
          return;
        }

        const metaName =
          typeof user.user_metadata?.full_name === "string"
            ? user.user_metadata.full_name
            : typeof user.user_metadata?.name === "string"
              ? user.user_metadata.name
              : "";

        setFullName(profile?.full_name || metaName || "");
        if (profile?.phone) {
          setPhone(profile.phone.replace(/^\+91/, ""));
        }
        if (typeof profile?.class_level === "number") {
          setClassLevel(profile.class_level);
        }
        if (
          profile?.board === "CBSE" ||
          profile?.board === "ICSE" ||
          profile?.board === "STATE" ||
          profile?.board === "OTHER"
        ) {
          setBoard(profile.board);
        }
        if (
          profile?.stream === "science" ||
          profile?.stream === "commerce" ||
          profile?.stream === "arts" ||
          profile?.stream === "languages-electives"
        ) {
          setStream(profile.stream);
        }
        if (
          profile?.preferred_language === "hinglish" ||
          profile?.preferred_language === "english" ||
          profile?.preferred_language === "hindi"
        ) {
          setPreferredLanguage(profile.preferred_language);
        }
        if (
          profile?.preferred_teacher === "aarav" ||
          profile?.preferred_teacher === "ananya"
        ) {
          setPreferredTeacher(profile.preferred_teacher);
        }
        if (
          profile?.exam_mode === "board" ||
          profile?.exam_mode === "competitive"
        ) {
          setExamMode(profile.exam_mode);
        }

        if (consent) {
          setHasConsentRow(true);
          setConsentAlreadyAccepted(Boolean(consent.terms_accepted_at));
          if (consent.date_of_birth) {
            setSavedDob(consent.date_of_birth);
            setDob(consent.date_of_birth);
          }
          if (consent.parent_email) {
            setSavedParentEmail(consent.parent_email);
            setParentEmail(consent.parent_email);
          }
          if (consent.parent_consent_requested_at) {
            setSavedParentRequestedAt(consent.parent_consent_requested_at);
          }
        } else {
          // Prefill DOB / parent email only if user typed them before Google OAuth redirect
          try {
            const rawPending = window.localStorage.getItem(PENDING_CONSENT_KEY);
            if (rawPending) {
              const parsed = JSON.parse(rawPending) as Partial<PendingConsentPayload>;
              if (
                typeof parsed.dateOfBirth === "string" &&
                computeIsMinorFromDob(parsed.dateOfBirth) !== null
              ) {
                setDob(parsed.dateOfBirth);
              }
              if (
                typeof parsed.parentEmail === "string" &&
                isValidEmail(parsed.parentEmail)
              ) {
                setParentEmail(parsed.parentEmail);
              }
            }
          } catch {
            // ignore storage parsing errors
          }
        }
      } catch {
        if (!cancelled) {
          setErrorMsg(COPY.errSaveFailed);
        }
      } finally {
        if (!cancelled) {
          setInitializing(false);
        }
      }
    };

    void loadState();
    return () => {
      cancelled = true;
    };
  }, [nextPath, router]);

  const handleSignOut = async () => {
    if (!isSupabaseConfigured() || signingOut) return;
    setSigningOut(true);
    try {
      const supabase = getSupabaseBrowserClient();
      await supabase.auth.signOut();
      router.replace("/login");
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!isSupabaseConfigured() || !userId) {
      setErrorMsg(COPY.errMissingConfig);
      return;
    }

    const cleanName = fullName.trim();
    if (cleanName.length < 2) {
      setErrorMsg(COPY.errInvalidName);
      return;
    }

    const phoneResult = normalizeOptionalIndianPhone(phone);
    if (!phoneResult.valid) {
      setErrorMsg(COPY.errInvalidPhone);
      return;
    }

    if (classLevel === null || classLevel < 1 || classLevel > 12) {
      setErrorMsg(COPY.errClassRequired);
      return;
    }

    const finalStream = classLevel >= 11 ? stream : null;
    if (classLevel >= 11 && !finalStream) {
      setErrorMsg(COPY.errStreamRequired);
      return;
    }

    const cleanDob = (savedDob ?? dob).trim();
    const cleanParentEmail = parentEmail.trim().toLowerCase();
    let minorStatus: boolean | null = null;

    if (needsConsentInputs || !savedDob) {
      minorStatus = computeIsMinorFromDob(cleanDob);
      if (minorStatus === null) {
        setErrorMsg(COPY.errInvalidDob);
        return;
      }
    } else {
      minorStatus = computeIsMinorFromDob(savedDob);
    }

    if (needsConsentInputs) {
      if (minorStatus) {
        if (!isValidEmail(cleanParentEmail)) {
          setErrorMsg(COPY.errParentEmailRequired);
          return;
        }
        if (userEmail && cleanParentEmail === userEmail.toLowerCase()) {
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
    }

    setSaving(true);
    try {
      const supabase = getSupabaseBrowserClient();
      const nowIso = new Date().toISOString();

      // 1. Save study profile defaults
      const { error: profileError } = await supabase.from("profiles").upsert(
        {
          id: userId,
          email: userEmail,
          full_name: cleanName,
          phone: phoneResult.value,
          class_level: classLevel,
          board,
          stream: finalStream,
          preferred_language: preferredLanguage,
          preferred_teacher: preferredTeacher,
          exam_mode: examMode,
          onboarding_completed: true,
        },
        { onConflict: "id" }
      );

      if (profileError) {
        setErrorMsg(profileError.message || COPY.errSaveFailed);
        return;
      }

      // 2. Save consent record if not already accepted (respects DOB immutability trigger)
      if (needsConsentInputs) {
        const nextParentEmail = minorStatus ? cleanParentEmail : null;
        const parentRequestedAt = minorStatus
          ? savedParentEmail === nextParentEmail && savedParentRequestedAt
            ? savedParentRequestedAt
            : nowIso
          : null;

        if (hasConsentRow) {
          const updatePayload: Record<string, string | null> = {
            terms_version: TERMS_VERSION,
            privacy_version: PRIVACY_VERSION,
            terms_accepted_at: nowIso,
            privacy_accepted_at: nowIso,
            parent_email: nextParentEmail,
            parent_consent_requested_at: parentRequestedAt,
          };
          if (!savedDob && cleanDob) {
            updatePayload.date_of_birth = cleanDob;
          }

          const { error: consentError } = await supabase
            .from("user_consents")
            .update(updatePayload)
            .eq("user_id", userId);

          if (consentError) {
            setErrorMsg(consentError.message || COPY.errSaveFailed);
            return;
          }
        } else {
          const { error: consentError } = await supabase
            .from("user_consents")
            .insert({
              user_id: userId,
              terms_version: TERMS_VERSION,
              privacy_version: PRIVACY_VERSION,
              terms_accepted_at: nowIso,
              privacy_accepted_at: nowIso,
              date_of_birth: cleanDob,
              parent_email: nextParentEmail,
              parent_consent_requested_at: parentRequestedAt,
            });

          if (consentError) {
            setErrorMsg(consentError.message || COPY.errSaveFailed);
            return;
          }
        }
      }

      try {
        window.localStorage.removeItem(PENDING_CONSENT_KEY);
      } catch {
        // ignore storage errors
      }

      router.replace(nextPath);
      router.refresh();
    } catch {
      setErrorMsg(COPY.errSaveFailed);
    } finally {
      setSaving(false);
    }
  };

  if (initializing) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-paper text-ink">
        <Loader2 className="h-6 w-6 animate-spin text-ink-muted" />
        <p className="text-xs font-semibold text-ink-muted">
          Loading your profile...
        </p>
      </div>
    );
  }

  const consentReady =
    !needsConsentInputs ||
    (termsAccepted && (isMinor === true ? parentConfirmed : true));

  return (
    <div className="flex min-h-dvh flex-col bg-paper px-4 py-6 text-ink sm:px-6">
      {/* Top Minimal Header */}
      <div className="mx-auto flex w-full max-w-lg items-center justify-between">
        <CracklyLogo size="sm" animate={false} />
        <button
          type="button"
          onClick={() => void handleSignOut()}
          disabled={signingOut || saving}
          className="inline-flex h-8 items-center gap-1.5 rounded-full border border-paper-line bg-white px-3 text-xs font-bold text-ink-muted transition hover:border-ink hover:text-ink disabled:opacity-60"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>{COPY.signOut}</span>
        </button>
      </div>

      <main className="mx-auto my-auto w-full max-w-lg py-6">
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

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
            {/* Name & Optional Phone */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="onboard-name"
                  className="mb-1.5 block text-xs font-extrabold text-ink"
                >
                  {COPY.nameLabel}
                </label>
                <input
                  id="onboard-name"
                  type="text"
                  autoComplete="name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  disabled={saving}
                  placeholder={COPY.namePlaceholder}
                  className="h-11 w-full rounded-xl border border-paper-line bg-[#FAF9F6] px-3.5 text-sm text-ink placeholder:text-ink-muted/70 focus:border-ink focus:bg-white focus:outline-none disabled:opacity-60"
                />
              </div>

              <div>
                <label
                  htmlFor="onboard-phone"
                  className="mb-1.5 block text-xs font-extrabold text-ink"
                >
                  {COPY.phoneLabel}
                </label>
                <div className="flex h-11 overflow-hidden rounded-xl border border-paper-line bg-[#FAF9F6] focus-within:border-ink focus-within:bg-white">
                  <span className="inline-flex items-center border-r border-paper-line px-2.5 text-xs font-extrabold text-ink-muted">
                    +91
                  </span>
                  <input
                    id="onboard-phone"
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    disabled={saving}
                    placeholder={COPY.phonePlaceholder}
                    className="h-full w-full bg-transparent px-3 text-sm text-ink placeholder:text-ink-muted/70 focus:outline-none disabled:opacity-60"
                  />
                </div>
                <p className="mt-1 text-[10.5px] leading-snug text-ink-muted">
                  {COPY.phoneHint}
                </p>
              </div>
            </div>

            {/* Class 1-12 */}
            <div>
              <p className="mb-2 text-xs font-extrabold text-ink">
                {COPY.classLabel}
              </p>
              <div className="grid grid-cols-6 gap-2 sm:grid-cols-6">
                {CLASSES.map((lvl) => {
                  const active = classLevel === lvl;
                  return (
                    <button
                      key={lvl}
                      type="button"
                      disabled={saving}
                      onClick={() => {
                        setClassLevel(lvl);
                        if (lvl < 11) setStream(null);
                      }}
                      className={cn(
                        "inline-flex h-10 items-center justify-center rounded-xl border text-xs font-black transition",
                        active
                          ? "border-2 border-ink bg-highlight text-ink"
                          : "border-paper-line bg-[#FAF9F6] text-ink-muted hover:border-ink hover:text-ink"
                      )}
                    >
                      {lvl}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Stream (Class 11-12 only) */}
            {needsStream && (
              <div>
                <p className="mb-2 text-xs font-extrabold text-ink">
                  {COPY.streamLabel}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {STREAMS.map((item) => {
                    const active = stream === item.value;
                    return (
                      <button
                        key={item.value}
                        type="button"
                        disabled={saving}
                        onClick={() => setStream(item.value)}
                        className={cn(
                          "inline-flex h-10 items-center justify-center rounded-xl border px-3 text-xs font-extrabold transition",
                          active
                            ? "border-2 border-ink bg-highlight text-ink"
                            : "border-paper-line bg-[#FAF9F6] text-ink-muted hover:border-ink hover:text-ink"
                        )}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Board */}
            <div>
              <p className="mb-2 text-xs font-extrabold text-ink">
                {COPY.boardLabel}
              </p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {BOARDS.map((item) => {
                  const active = board === item.value;
                  return (
                    <button
                      key={item.value}
                      type="button"
                      disabled={saving}
                      onClick={() => setBoard(item.value)}
                      className={cn(
                        "inline-flex h-10 items-center justify-center rounded-xl border px-2 text-xs font-extrabold transition",
                        active
                          ? "border-2 border-ink bg-highlight text-ink"
                          : "border-paper-line bg-[#FAF9F6] text-ink-muted hover:border-ink hover:text-ink"
                      )}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Language */}
            <div>
              <p className="mb-2 text-xs font-extrabold text-ink">
                {COPY.languageLabel}
              </p>
              <div className="grid grid-cols-3 gap-2">
                {LANGUAGES.map((item) => {
                  const active = preferredLanguage === item.value;
                  return (
                    <button
                      key={item.value}
                      type="button"
                      disabled={saving}
                      onClick={() => setPreferredLanguage(item.value)}
                      className={cn(
                        "flex flex-col items-center justify-center rounded-xl border px-2 py-2.5 text-center transition",
                        active
                          ? "border-2 border-ink bg-highlight text-ink"
                          : "border-paper-line bg-[#FAF9F6] text-ink-muted hover:border-ink hover:text-ink"
                      )}
                    >
                      <span className="text-xs font-black">{item.label}</span>
                      <span className="mt-0.5 text-[10px] opacity-80">
                        {item.hint}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Teacher & Exam Mode */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <p className="mb-2 text-xs font-extrabold text-ink">
                  {COPY.teacherLabel}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {TEACHERS.map((item) => {
                    const active = preferredTeacher === item.value;
                    return (
                      <button
                        key={item.value}
                        type="button"
                        disabled={saving}
                        onClick={() => setPreferredTeacher(item.value)}
                        className={cn(
                          "flex flex-col items-center justify-center rounded-xl border px-2 py-2.5 text-center transition",
                          active
                            ? "border-2 border-ink bg-highlight text-ink"
                            : "border-paper-line bg-[#FAF9F6] text-ink-muted hover:border-ink hover:text-ink"
                        )}
                      >
                        <span className="text-xs font-black">{item.label}</span>
                        <span className="mt-0.5 text-[10px] opacity-80">
                          {item.hint}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <p className="mb-2 text-xs font-extrabold text-ink">
                  {COPY.examModeLabel}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {EXAM_MODES.map((item) => {
                    const active = examMode === item.value;
                    return (
                      <button
                        key={item.value}
                        type="button"
                        disabled={saving}
                        onClick={() => setExamMode(item.value)}
                        className={cn(
                          "flex flex-col items-center justify-center rounded-xl border px-2 py-2.5 text-center transition",
                          active
                            ? "border-2 border-ink bg-highlight text-ink"
                            : "border-paper-line bg-[#FAF9F6] text-ink-muted hover:border-ink hover:text-ink"
                        )}
                      >
                        <span className="text-xs font-black">{item.label}</span>
                        <span className="mt-0.5 text-[10px] opacity-80">
                          {item.hint}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Safety & Consent Section */}
            <div className="border-t border-paper-line pt-4">
              <p className="mb-3 text-xs font-extrabold uppercase tracking-wider text-ink-muted">
                {COPY.consentHeading}
              </p>

              {consentAlreadyAccepted ? (
                <div className="flex items-start gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-emerald-950">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                  <div>
                    <p className="text-xs font-extrabold">
                      {COPY.consentDoneTitle}
                    </p>
                    <p className="mt-0.5 text-[11px] text-emerald-900/80">
                      {COPY.consentDoneNote}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="space-y-3.5">
                  <div>
                    <label
                      htmlFor="onboard-dob"
                      className="mb-1.5 block text-xs font-extrabold text-ink"
                    >
                      {COPY.dobLabel}
                    </label>
                    <input
                      id="onboard-dob"
                      type="date"
                      min="1920-01-01"
                      max={todayStr || undefined}
                      value={dob}
                      onChange={(e) => {
                        if (savedDob) return;
                        setDob(e.target.value);
                        setParentConfirmed(false);
                      }}
                      disabled={saving || Boolean(savedDob)}
                      className="h-11 w-full rounded-xl border border-paper-line bg-[#FAF9F6] px-3.5 text-sm text-ink focus:border-ink focus:bg-white focus:outline-none disabled:opacity-60"
                    />
                    <p className="mt-1 text-[11px] text-ink-muted">
                      {savedDob ? COPY.dobLockedHint : COPY.dobHint}
                    </p>
                  </div>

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
                          htmlFor="onboard-parent-email"
                          className="mb-1 block text-xs font-extrabold text-amber-950"
                        >
                          {COPY.parentEmailLabel}
                        </label>
                        <input
                          id="onboard-parent-email"
                          type="email"
                          value={parentEmail}
                          onChange={(e) => setParentEmail(e.target.value)}
                          disabled={saving}
                          placeholder={COPY.parentEmailPlaceholder}
                          className="h-10 w-full rounded-xl border border-amber-300 bg-white px-3 text-sm text-ink placeholder:text-ink-muted/70 focus:border-ink focus:outline-none disabled:opacity-60"
                        />
                      </div>

                      <label className="flex cursor-pointer items-start gap-2.5 text-[11.5px] leading-snug text-amber-950">
                        <input
                          type="checkbox"
                          checked={parentConfirmed}
                          onChange={(e) => setParentConfirmed(e.target.checked)}
                          disabled={saving}
                          className="mt-0.5 h-4 w-4 shrink-0 accent-[#1A1A1A]"
                        />
                        <span>{COPY.parentConsentText}</span>
                      </label>
                    </div>
                  )}

                  <label className="flex cursor-pointer items-start gap-2.5 text-[11.5px] leading-snug text-ink-muted">
                    <input
                      type="checkbox"
                      checked={termsAccepted}
                      onChange={(e) => setTermsAccepted(e.target.checked)}
                      disabled={saving}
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
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={saving || !consentReady}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-2xl border-2 border-ink bg-highlight px-4 text-sm font-black text-ink transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{saving ? COPY.submittingBtn : COPY.submitBtn}</span>
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}

export default function OnboardingPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center bg-paper text-ink">
          <Loader2 className="h-6 w-6 animate-spin text-ink-muted" />
        </div>
      }
    >
      <OnboardingForm />
    </Suspense>
  );
}