import { createServerClient } from "@supabase/ssr";
import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import {
  PRIVACY_VERSION,
  TERMS_VERSION,
  safeRedirectPath,
} from "@/lib/auth-shared";

type CookieEntry = {
  name: string;
  value: string;
  options?: Parameters<NextResponse["cookies"]["set"]>[2];
};

function getRequestOrigin(request: NextRequest): string {
  const url = new URL(request.url);
  const forwardedHost = request.headers.get("x-forwarded-host");
  const forwardedProto = request.headers.get("x-forwarded-proto") ?? "https";
  const isLocal = process.env.NODE_ENV === "development";

  if (!isLocal && forwardedHost) {
    return `${forwardedProto}://${forwardedHost}`;
  }
  return url.origin;
}

export async function GET(request: NextRequest) {
  const requestUrl = new URL(request.url);
  const origin = getRequestOrigin(request);
  const code = requestUrl.searchParams.get("code");
  const tokenHash = requestUrl.searchParams.get("token_hash");
  const otpType = requestUrl.searchParams.get("type") as EmailOtpType | null;
  const nextPath = safeRedirectPath(requestUrl.searchParams.get("next"), "/");

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const supabaseAnonKey =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    "";

  if (!supabaseUrl || !supabaseAnonKey) {
    return NextResponse.redirect(`${origin}/login?error=auth_config_missing`);
  }

  const cookieMap = new Map<string, string>();
  request.cookies.getAll().forEach((c) => cookieMap.set(c.name, c.value));
  const pendingCookies: CookieEntry[] = [];

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return Array.from(cookieMap.entries()).map(([name, value]) => ({
          name,
          value,
        }));
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value, options }) => {
          cookieMap.set(name, value);
          pendingCookies.push({ name, value, options });
        });
      },
    },
  });

  const redirectWithCookies = (targetUrl: string) => {
    const res = NextResponse.redirect(targetUrl);
    for (const { name, value, options } of pendingCookies) {
      res.cookies.set(name, value, options);
    }
    return res;
  };

  let authError: string | null = null;

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) authError = error.message;
  } else if (tokenHash && otpType) {
    const { error } = await supabase.auth.verifyOtp({
      type: otpType,
      token_hash: tokenHash,
    });
    if (error) authError = error.message;
  } else {
    return redirectWithCookies(`${origin}/login?error=missing_auth_code`);
  }

  if (authError) {
    return redirectWithCookies(
      `${origin}/login?error=${encodeURIComponent("auth_failed")}`
    );
  }

  // Password recovery links go directly to their target page
  if (otpType === "recovery" || nextPath.startsWith("/forgot-password")) {
    return redirectWithCookies(`${origin}${nextPath}`);
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return redirectWithCookies(`${origin}/login?error=no_session`);
  }

  // If user agreed to Terms during email signup before session existed, persist it now
  const { data: consent } = await supabase
    .from("user_consents")
    .select("terms_accepted_at, date_of_birth")
    .eq("user_id", user.id)
    .maybeSingle();

  const meta = user.user_metadata ?? {};
  const metaAcceptedAt =
    typeof meta.terms_accepted_at === "string" ? meta.terms_accepted_at : null;

  if (!consent?.terms_accepted_at && metaAcceptedAt) {
    const metaDob =
      typeof meta.date_of_birth === "string" && /^\d{4}-\d{2}-\d{2}$/.test(meta.date_of_birth)
        ? meta.date_of_birth
        : null;
    const metaParentEmail =
      typeof meta.parent_email === "string" && meta.parent_email.trim()
        ? meta.parent_email.trim()
        : null;

    await supabase.from("user_consents").upsert(
      {
        user_id: user.id,
        terms_version:
          typeof meta.terms_version === "string"
            ? meta.terms_version
            : TERMS_VERSION,
        privacy_version:
          typeof meta.privacy_version === "string"
            ? meta.privacy_version
            : PRIVACY_VERSION,
        terms_accepted_at: metaAcceptedAt,
        privacy_accepted_at: metaAcceptedAt,
        date_of_birth: consent?.date_of_birth ?? metaDob,
        parent_email: metaParentEmail,
        parent_consent_requested_at: metaParentEmail
          ? new Date().toISOString()
          : null,
      },
      { onConflict: "user_id" }
    );
  }

  const [{ data: profile }, { data: latestConsent }] = await Promise.all([
    supabase
      .from("profiles")
      .select("onboarding_completed")
      .eq("id", user.id)
      .maybeSingle(),
    supabase
      .from("user_consents")
      .select("terms_accepted_at")
      .eq("user_id", user.id)
      .maybeSingle(),
  ]);

  if (!profile?.onboarding_completed || !latestConsent?.terms_accepted_at) {
    const onboardUrl = new URL(`${origin}/onboarding`);
    if (nextPath !== "/") onboardUrl.searchParams.set("next", nextPath);
    return redirectWithCookies(onboardUrl.toString());
  }

  return redirectWithCookies(`${origin}${nextPath}`);
}