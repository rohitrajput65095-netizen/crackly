"use client";

import { useEffect, useState } from "react";
import {
  Check,
  Crown,
  PlayCircle,
  ShieldCheck,
  Sparkles,
  X,
  Zap,
} from "lucide-react";
import {
  AD_UNLOCK_BONUS_DOUBTS,
  PAID_PLAN_ORDER,
  PLANS,
  QUOTA_UPDATED_EVENT,
  getDailyQuotaState,
  grantAdUnlockBonus,
  setActivePlanId,
  type DailyQuotaState,
  type PlanId,
} from "@/lib/plans";
import { cn } from "@/lib/utils";

interface PricingModalProps {
  open: boolean;
  onClose: () => void;
  reason?: "limit" | "feature" | "upgrade";
  featureLabel?: string;
  onUnlocked?: () => void;
}

export function PricingModal({
  open,
  onClose,
  reason = "upgrade",
  featureLabel,
  onUnlocked,
}: PricingModalProps) {
  const [quota, setQuota] = useState<DailyQuotaState>(() =>
    getDailyQuotaState()
  );
  const [selectedPlan, setSelectedPlan] = useState<PlanId>("pro");
  const [adSecondsLeft, setAdSecondsLeft] = useState<number | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const isDevMode = process.env.NODE_ENV === "development";

  useEffect(() => {
    const syncQuota = () => setQuota(getDailyQuotaState());
    window.addEventListener(QUOTA_UPDATED_EVENT, syncQuota);
    window.addEventListener("storage", syncQuota);
    return () => {
      window.removeEventListener(QUOTA_UPDATED_EVENT, syncQuota);
      window.removeEventListener("storage", syncQuota);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && adSecondsLeft === null) {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, adSecondsLeft, onClose]);

  useEffect(() => {
    if (adSecondsLeft === null) return;

    if (adSecondsLeft === 0) {
      const doneTimer = window.setTimeout(() => {
        const updated = grantAdUnlockBonus();
        setQuota(updated);
        setAdSecondsLeft(null);
        setStatusMsg(
          `+${AD_UNLOCK_BONUS_DOUBTS} extra doubts unlock ho gaye! Ab dubara poochh sakte ho.`
        );
        onUnlocked?.();
      }, 250);
      return () => window.clearTimeout(doneTimer);
    }

    const tick = window.setTimeout(() => {
      setAdSecondsLeft((prev) => (prev !== null ? prev - 1 : null));
    }, 1000);
    return () => window.clearTimeout(tick);
  }, [adSecondsLeft, onUnlocked]);

  if (!open) return null;

  const activeSelectedConfig = PLANS[selectedPlan];

  const handleClose = () => {
    if (adSecondsLeft !== null) return;
    setStatusMsg(null);
    onClose();
  };

  const handleStartAdUnlock = () => {
    if (!quota.canUnlockWithAd || adSecondsLeft !== null) return;
    setStatusMsg(null);
    // Rewarded Ad SDK (AdSense/AdMob web) integrate hone par yahan callback hook lagega
    setAdSecondsLeft(5);
  };

  const handleUpiCheckout = (planId: PlanId) => {
    const plan = PLANS[planId];
    setSelectedPlan(planId);

    // Production me yahan POST /api/payments/create-order (Razorpay / Cashfree UPI) call hoga
    if (isDevMode) {
      setActivePlanId(planId);
      setQuota(getDailyQuotaState());
      setStatusMsg(
        `[Dev Preview] ${plan.name} (₹${plan.priceInr}/mo) activate ho gaya!`
      );
      onUnlocked?.();
      return;
    }

    setStatusMsg(
      `${plan.name} (₹${plan.priceInr}/month) UPI checkout jald live hoga — GPay, PhonePe & Paytm supported.`
    );
  };

  const headline =
    reason === "limit"
      ? "Aaj ke free doubts poore ho gaye!"
      : reason === "feature" && featureLabel
        ? `${featureLabel} unlock karo`
        : "Crackly Study Pass — Direct UPI";

  const subtext =
    reason === "limit"
      ? "Roz 3 free AI lessons/doubts milte hain. Ya toh chhota ad dekh kar +2 free doubts lo, ya unlimited pass unlock karo."
      : "Zero Play Store commission — seedha UPI (GPay / PhonePe / Paytm) se instant activation.";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/55 p-3 backdrop-blur-xs sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Crackly Plans"
      onClick={handleClose}
    >
      <div
        className="relative max-h-[92dvh] w-full max-w-3xl overflow-y-auto rounded-3xl border-2 border-ink bg-paper p-4 text-ink shadow-[6px_6px_0px_#1A1A1A] sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-paper-line pb-3.5">
          <div>
            <div className="mb-1 inline-flex items-center gap-1.5 rounded-full border border-ink/20 bg-highlight px-2.5 py-0.5 text-[11px] font-extrabold text-ink">
              <Crown className="h-3.5 w-3.5" />
              <span>
                Current Plan: {PLANS[quota.planId].name}
                {quota.remaining !== null
                  ? ` • ${quota.remaining} left today`
                  : " • Unlimited"}
              </span>
            </div>
            <h2 className="text-lg font-black tracking-tight text-ink sm:text-2xl">
              {headline}
            </h2>
            <p className="mt-0.5 text-xs text-ink-muted sm:text-sm">
              {subtext}
            </p>
          </div>

          <button
            type="button"
            onClick={handleClose}
            disabled={adSecondsLeft !== null}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-paper-line bg-white text-ink transition hover:border-ink disabled:opacity-40"
            aria-label="Close pricing modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Status Banner */}
        {statusMsg && (
          <div className="mt-3 rounded-2xl border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 text-xs font-bold text-emerald-900">
            {statusMsg}
          </div>
        )}

        {/* Free Ad-Unlock Strip */}
        {quota.planId === "free" && (
          <div className="mt-4 flex flex-col gap-2.5 rounded-2xl border-2 border-dashed border-ink/30 bg-paper-surface p-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5">
              <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-ink/15 bg-highlight text-ink">
                <PlayCircle className="h-5 w-5" />
              </span>
              <div>
                <p className="text-xs font-extrabold text-ink sm:text-sm">
                  Abhi paise nahi kharchne? +{AD_UNLOCK_BONUS_DOUBTS} Free
                  Doubts lo
                </p>
                <p className="text-[11px] text-ink-muted">
                  {quota.canUnlockWithAd
                    ? "5-sec short sponsor card dekho aur turant study continue karo."
                    : "Aaj ke sabhi ad-unlocks use ho chuke hain. Kal reset hoga ya plan upgrade karo."}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleStartAdUnlock}
              disabled={!quota.canUnlockWithAd || adSecondsLeft !== null}
              className={cn(
                "inline-flex h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-4 text-xs font-extrabold transition",
                adSecondsLeft !== null
                  ? "bg-highlight text-ink"
                  : quota.canUnlockWithAd
                    ? "bg-ink text-paper hover:opacity-90 active:scale-95"
                    : "cursor-not-allowed bg-paper-line text-ink-muted"
              )}
            >
              {adSecondsLeft !== null ? (
                <>Unlocking in {adSecondsLeft}s...</>
              ) : (
                <>
                  <Zap className="h-3.5 w-3.5" />
                  Watch & Unlock (+{AD_UNLOCK_BONUS_DOUBTS})
                </>
              )}
            </button>
          </div>
        )}

        {/* 3-Tier Paid Plans Grid */}
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {PAID_PLAN_ORDER.map((planId) => {
            const plan = PLANS[planId];
            const isPopular = planId === "pro";
            const isCurrent = quota.planId === planId;
            const isSelected = selectedPlan === planId;

            return (
              <div
                key={plan.id}
                onClick={() => setSelectedPlan(plan.id)}
                className={cn(
                  "relative flex cursor-pointer flex-col justify-between rounded-2xl border-2 p-4 transition",
                  isPopular
                    ? "border-ink bg-highlight/25 shadow-[4px_4px_0px_#1A1A1A]"
                    : isSelected
                      ? "border-ink bg-white shadow-[3px_3px_0px_#1A1A1A]"
                      : "border-paper-line bg-white hover:border-ink/60"
                )}
              >
                {plan.badge && (
                  <span
                    className={cn(
                      "absolute -top-2.5 right-3 inline-flex items-center gap-1 rounded-full border border-ink px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wide",
                      isPopular
                        ? "bg-ink text-paper"
                        : "bg-paper-surface text-ink"
                    )}
                  >
                    <Sparkles className="h-2.5 w-2.5" />
                    {plan.badge}
                  </span>
                )}

                <div>
                  <h3 className="text-base font-black text-ink">{plan.name}</h3>
                  <p className="text-[11px] font-medium text-ink-muted">
                    {plan.tagline}
                  </p>

                  <div className="mt-3 flex items-baseline gap-1">
                    <span className="text-2xl font-black tracking-tight text-ink">
                      ₹{plan.priceInr}
                    </span>
                    <span className="text-[11px] font-semibold text-ink-muted">
                      /month
                    </span>
                  </div>

                  <ul className="mt-3 space-y-2 border-t border-paper-line pt-3">
                    {plan.highlights.map((item) => (
                      <li
                        key={item}
                        className="flex items-start gap-1.5 text-xs font-medium text-ink"
                      >
                        <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  disabled={isCurrent}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleUpiCheckout(plan.id);
                  }}
                  className={cn(
                    "mt-4 inline-flex h-10 w-full items-center justify-center rounded-xl text-xs font-extrabold transition active:scale-[0.98]",
                    isCurrent
                      ? "cursor-default border border-emerald-300 bg-emerald-50 text-emerald-800"
                      : isPopular
                        ? "bg-ink text-paper hover:bg-ink/90"
                        : "border-2 border-ink bg-paper text-ink hover:bg-highlight"
                  )}
                >
                  {isCurrent
                    ? "Active Plan"
                    : `Pay ₹${plan.priceInr} via UPI`}
                </button>
              </div>
            );
          })}
        </div>

        {/* Trust Footer */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-paper-line pt-3 text-[11px] font-semibold text-ink-muted">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-ink" />
            Direct UPI (GPay • PhonePe • Paytm) • Instant access • Cancel anytime
          </span>
          {isDevMode && quota.planId !== "free" && (
            <button
              type="button"
              onClick={() => {
                setActivePlanId("free");
                setQuota(getDailyQuotaState());
                setStatusMsg("[Dev Preview] Wapas Free plan par switch ho gaya.");
              }}
              className="underline hover:text-ink"
            >
              Reset to Free (Dev)
            </button>
          )}
          {!isDevMode && (
            <span>Selected: {activeSelectedConfig.name}</span>
          )}
        </div>
      </div>
    </div>
  );
}