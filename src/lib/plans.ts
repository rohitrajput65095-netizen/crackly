export type PlanId = "free" | "starter" | "pro" | "topper";

export const FREE_DAILY_DOUBT_LIMIT = 3;
export const AD_UNLOCK_BONUS_DOUBTS = 2;
export const MAX_AD_UNLOCKS_PER_DAY = 2;

export interface PlanConfig {
  id: PlanId;
  name: string;
  tagline: string;
  priceInr: number;
  billingLabel: string;
  badge?: string;
  dailyAiDoubtLimit: number | null; // null = unlimited
  highlights: string[];
  features: {
    cachedLessons: boolean;
    photoScan: boolean;
    fastVoice: boolean;
    pdfNotes: boolean;
    diagramDownload: boolean;
    mockTests: boolean;
    priorityQueue: boolean;
    adFree: boolean;
  };
}

export const PLANS: Record<PlanId, PlanConfig> = {
  free: {
    id: "free",
    name: "Free",
    tagline: "Daily habit ke liye",
    priceInr: 0,
    billingLabel: "Free forever",
    dailyAiDoubtLimit: FREE_DAILY_DOUBT_LIMIT,
    highlights: [
      "Roz 3 AI lessons / doubts free",
      "Watch 1 short ad → +2 extra doubts",
      "Cached lessons & diagrams unlimited",
    ],
    features: {
      cachedLessons: true,
      photoScan: false,
      fastVoice: false,
      pdfNotes: false,
      diagramDownload: false,
      mockTests: false,
      priorityQueue: false,
      adFree: false,
    },
  },
  starter: {
    id: "starter",
    name: "Starter",
    tagline: "Daily school homework ke liye",
    priceInr: 99,
    billingLabel: "/month • Direct UPI",
    dailyAiDoubtLimit: null,
    highlights: [
      "Unlimited AI lessons & doubts",
      "100% Ad-free distraction-free study",
      "Basic diagrams & NCERT key notes",
    ],
    features: {
      cachedLessons: true,
      photoScan: false,
      fastVoice: false,
      pdfNotes: false,
      diagramDownload: false,
      mockTests: false,
      priorityQueue: false,
      adFree: true,
    },
  },
  pro: {
    id: "pro",
    name: "Pro",
    tagline: "Sabse popular board prep pack",
    priceInr: 159,
    billingLabel: "/month • Direct UPI",
    badge: "Most Popular",
    dailyAiDoubtLimit: null,
    highlights: [
      "Unlimited AI lessons & step doubts",
      "Book / copy Photo Scan solving",
      "Fast AI Teacher Voice playback",
      "Printable PDF notes & diagram downloads",
    ],
    features: {
      cachedLessons: true,
      photoScan: true,
      fastVoice: true,
      pdfNotes: true,
      diagramDownload: true,
      mockTests: false,
      priorityQueue: false,
      adFree: true,
    },
  },
  topper: {
    id: "topper",
    name: "Exam Topper",
    tagline: "Boards + JEE / NEET / CUET edge",
    priceInr: 299,
    billingLabel: "/month • Direct UPI",
    badge: "Full Power",
    dailyAiDoubtLimit: null,
    highlights: [
      "Pro ke saare features included",
      "Timed Practice Tests & auto-grading",
      "Priority fastest AI response queue",
      "Multi-chapter exam revision packs",
    ],
    features: {
      cachedLessons: true,
      photoScan: true,
      fastVoice: true,
      pdfNotes: true,
      diagramDownload: true,
      mockTests: true,
      priorityQueue: true,
      adFree: true,
    },
  },
};

export const PAID_PLAN_ORDER: PlanId[] = ["starter", "pro", "topper"];

export interface DailyQuotaState {
  dateKey: string;
  planId: PlanId;
  used: number;
  bonusDoubts: number;
  adUnlocksUsed: number;
  totalLimit: number | null; // null = unlimited
  remaining: number | null; // null = unlimited
  canAsk: boolean;
  canUnlockWithAd: boolean;
}

const PLAN_STORAGE_KEY = "crackly:active_plan_v1";
const QUOTA_STORAGE_KEY = "crackly:daily_quota_v1";
export const QUOTA_UPDATED_EVENT = "crackly:quota-updated";

interface StoredQuotaRecord {
  dateKey: string;
  used: number;
  bonusDoubts: number;
  adUnlocksUsed: number;
}

function getLocalDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function notifyQuotaUpdated() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(QUOTA_UPDATED_EVENT));
  }
}

export function getActivePlanId(): PlanId {
  if (typeof window === "undefined") return "free";
  try {
    const raw = window.localStorage.getItem(PLAN_STORAGE_KEY);
    if (raw === "starter" || raw === "pro" || raw === "topper") {
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return "free";
}

// Note: Production launch par plan activation sirf verified Razorpay/Cashfree webhook + DB se karna.
export function setActivePlanId(planId: PlanId): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PLAN_STORAGE_KEY, planId);
    notifyQuotaUpdated();
  } catch {
    // ignore storage errors
  }
}

function readTodayRecord(): StoredQuotaRecord {
  const today = getLocalDateKey();
  const fresh: StoredQuotaRecord = {
    dateKey: today,
    used: 0,
    bonusDoubts: 0,
    adUnlocksUsed: 0,
  };

  if (typeof window === "undefined") return fresh;

  try {
    const raw = window.localStorage.getItem(QUOTA_STORAGE_KEY);
    if (!raw) return fresh;
    const parsed = JSON.parse(raw) as Partial<StoredQuotaRecord>;
    if (parsed.dateKey !== today) return fresh;
    return {
      dateKey: today,
      used: Math.max(0, Number(parsed.used) || 0),
      bonusDoubts: Math.max(0, Number(parsed.bonusDoubts) || 0),
      adUnlocksUsed: Math.max(0, Number(parsed.adUnlocksUsed) || 0),
    };
  } catch {
    return fresh;
  }
}

function writeTodayRecord(record: StoredQuotaRecord): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(QUOTA_STORAGE_KEY, JSON.stringify(record));
    notifyQuotaUpdated();
  } catch {
    // ignore storage errors
  }
}

export function getDailyQuotaState(): DailyQuotaState {
  const planId = getActivePlanId();
  const plan = PLANS[planId];
  const record = readTodayRecord();

  if (plan.dailyAiDoubtLimit === null) {
    return {
      dateKey: record.dateKey,
      planId,
      used: record.used,
      bonusDoubts: record.bonusDoubts,
      adUnlocksUsed: record.adUnlocksUsed,
      totalLimit: null,
      remaining: null,
      canAsk: true,
      canUnlockWithAd: false,
    };
  }

  const totalLimit = plan.dailyAiDoubtLimit + record.bonusDoubts;
  const remaining = Math.max(0, totalLimit - record.used);

  return {
    dateKey: record.dateKey,
    planId,
    used: record.used,
    bonusDoubts: record.bonusDoubts,
    adUnlocksUsed: record.adUnlocksUsed,
    totalLimit,
    remaining,
    canAsk: remaining > 0,
    canUnlockWithAd: record.adUnlocksUsed < MAX_AD_UNLOCKS_PER_DAY,
  };
}

export function consumeDailyDoubt(): DailyQuotaState {
  const state = getDailyQuotaState();
  if (state.totalLimit === null) return state;

  const record = readTodayRecord();
  writeTodayRecord({
    ...record,
    used: record.used + 1,
  });
  return getDailyQuotaState();
}

export function grantAdUnlockBonus(): DailyQuotaState {
  const record = readTodayRecord();
  if (record.adUnlocksUsed >= MAX_AD_UNLOCKS_PER_DAY) {
    return getDailyQuotaState();
  }
  writeTodayRecord({
    ...record,
    bonusDoubts: record.bonusDoubts + AD_UNLOCK_BONUS_DOUBTS,
    adUnlocksUsed: record.adUnlocksUsed + 1,
  });
  return getDailyQuotaState();
}