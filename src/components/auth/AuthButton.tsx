"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { LogIn, LogOut, UserCheck, X } from "lucide-react";
import { safeRedirectPath } from "@/lib/auth-shared";
import {
  getSupabaseBrowserClient,
  isSupabaseConfigured,
} from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

interface AuthButtonProps {
  className?: string;
  redirectTo?: string;
  onAuthChange?: (user: User | null) => void;
}

export function AuthButton({
  className,
  redirectTo,
  onAuthChange,
}: AuthButtonProps) {
  const router = useRouter();
  const pathname = usePathname();
  const onAuthChangeRef = useRef(onAuthChange);

  const [user, setUser] = useState<User | null>(null);
  const [showConfirm, setShowConfirm] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);

  useEffect(() => {
    onAuthChangeRef.current = onAuthChange;
  }, [onAuthChange]);

  useEffect(() => {
    if (!isSupabaseConfigured()) return;

    const supabase = getSupabaseBrowserClient();
    let active = true;

    void supabase.auth.getUser().then(({ data }) => {
      if (!active) return;
      const current = data.user ?? null;
      setUser(current);
      onAuthChangeRef.current?.(current);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      const current = session?.user ?? null;
      setUser(current);
      onAuthChangeRef.current?.(current);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!showConfirm) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !signingOut) {
        setShowConfirm(false);
        setSignOutError(null);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [showConfirm, signingOut]);

  const openConfirmModal = () => {
    setSignOutError(null);
    setShowConfirm(true);
  };

  const closeConfirmModal = () => {
    if (signingOut) return;
    setShowConfirm(false);
    setSignOutError(null);
  };

  const handleSignOut = async () => {
    if (!isSupabaseConfigured() || signingOut) return;
    setSigningOut(true);
    setSignOutError(null);

    try {
      const supabase = getSupabaseBrowserClient();
      const { error } = await supabase.auth.signOut();

      if (error) {
        setSignOutError("Could not log out. Please try again.");
        return;
      }

      setShowConfirm(false);
      setUser(null);
      onAuthChangeRef.current?.(null);
      router.refresh();
    } catch {
      setSignOutError("Could not log out. Please try again.");
    } finally {
      setSigningOut(false);
    }
  };

  const rawName =
    typeof user?.user_metadata?.full_name === "string"
      ? user.user_metadata.full_name
      : typeof user?.user_metadata?.name === "string"
        ? user.user_metadata.name
        : "";

  const label =
    rawName.trim().split(/\s+/)[0] ||
    user?.email?.split("@")[0] ||
    "Account";

  const candidateNext =
    redirectTo ?? (pathname && pathname !== "/" ? pathname : "");
  const safeNext = safeRedirectPath(candidateNext, "");
  const loginHref =
    safeNext &&
    safeNext !== "/" &&
    !safeNext.startsWith("/login") &&
    !safeNext.startsWith("/signup") &&
    !safeNext.startsWith("/forgot-password") &&
    !safeNext.startsWith("/onboarding")
      ? `/login?next=${encodeURIComponent(safeNext)}`
      : "/login";

  if (user) {
    return (
      <>
        <button
          type="button"
          onClick={openConfirmModal}
          disabled={signingOut}
          title={`${user.email ?? "Signed in"} — Log out`}
          className={cn(
            "inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-emerald-300 bg-emerald-50 px-2.5 text-xs font-extrabold text-emerald-950 transition hover:border-emerald-600 disabled:opacity-60",
            className
          )}
        >
          <UserCheck className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
          <span className="max-w-[76px] truncate">{label}</span>
          <LogOut className="h-3 w-3 shrink-0 opacity-70" />
        </button>

        {showConfirm &&
          typeof document !== "undefined" &&
          createPortal(
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="logout-confirm-title"
              onClick={closeConfirmModal}
              className="fixed inset-0 z-[100] flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-sm rounded-2xl border-2 border-ink bg-white p-5 shadow-xl"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-red-50 text-red-600">
                      <LogOut className="h-4 w-4" />
                    </div>
                    <h2
                      id="logout-confirm-title"
                      className="text-base font-extrabold text-ink"
                    >
                      Log out?
                    </h2>
                  </div>

                  <button
                    type="button"
                    onClick={closeConfirmModal}
                    disabled={signingOut}
                    aria-label="Close"
                    className="rounded-lg p-1 text-neutral-500 transition hover:bg-neutral-100 hover:text-ink disabled:opacity-50"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <p className="mt-3 text-sm text-neutral-600">
                  Are you sure you want to log out of your Crackly account?
                </p>

                {user.email && (
                  <p className="mt-2 truncate rounded-lg bg-neutral-100 px-2.5 py-1.5 text-xs font-medium text-neutral-700">
                    Signed in as {user.email}
                  </p>
                )}

                {signOutError && (
                  <p className="mt-2 text-xs font-semibold text-red-600">
                    {signOutError}
                  </p>
                )}

                <div className="mt-5 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={closeConfirmModal}
                    disabled={signingOut}
                    className="inline-flex h-9 items-center justify-center rounded-xl border border-neutral-300 bg-white px-4 text-xs font-bold text-neutral-700 transition hover:bg-neutral-100 disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSignOut()}
                    disabled={signingOut}
                    className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-red-600 px-4 text-xs font-bold text-white transition hover:bg-red-700 disabled:opacity-60"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>{signingOut ? "Logging out..." : "Log out"}</span>
                  </button>
                </div>
              </div>
            </div>,
            document.body
          )}
      </>
    );
  }

  return (
    <Link
      href={loginHref}
      className={cn(
        "inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-ink bg-white px-2.5 text-xs font-extrabold text-ink transition hover:bg-highlight",
        className
      )}
    >
      <LogIn className="h-3.5 w-3.5 shrink-0" />
      <span>Login</span>
    </Link>
  );
}