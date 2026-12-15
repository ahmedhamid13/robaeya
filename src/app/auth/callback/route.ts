import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import type { EmailOtpType } from "@supabase/supabase-js";
import { IS_LOCAL_MODE } from "@/lib/data-mode";
import { sanitizeNextPath } from "@/lib/format";
import {
  LOCAL_SESSION_COOKIE,
  localUpsertGoogleUser,
} from "@/lib/local-store";
import { getSiteUrl } from "@/lib/site-url";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const forwardedHost = request.headers.get("x-forwarded-host");
  const isProd = process.env.NODE_ENV === "production";
  const siteUrl = getSiteUrl();
  const allowedHost = new URL(siteUrl).host;
  const redirectOrigin =
    isProd && forwardedHost === allowedHost ? `https://${allowedHost}` : isProd ? siteUrl : origin;

  const code = searchParams.get("code");
  const recoveryDefault =
    searchParams.get("type") === "recovery" ? "/reset-password" : "/groups";
  const nextParam = IS_LOCAL_MODE
    ? (searchParams.get("state") ?? searchParams.get("next") ?? "/groups")
    : (searchParams.get("next") ?? recoveryDefault);
  const safeNext = sanitizeNextPath(nextParam);

  // Local mode: handle real Google OAuth 2.0 callback directly
  if (IS_LOCAL_MODE) {
    if (!code) {
      return NextResponse.redirect(`${origin}/login?error=auth_failed`);
    }

    const clientId = process.env.GOOGLE_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
    if (!clientId || !clientSecret) {
      return NextResponse.redirect(`${origin}/login?error=auth_failed`);
    }

    try {
      const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          code,
          client_id: clientId,
          client_secret: clientSecret,
          redirect_uri: `${origin}/auth/callback`,
          grant_type: "authorization_code",
        }),
      });

      if (!tokenRes.ok) {
        return NextResponse.redirect(`${origin}/login?error=auth_failed`);
      }

      const tokens = (await tokenRes.json()) as { access_token?: string };
      if (!tokens.access_token) {
        return NextResponse.redirect(`${origin}/login?error=auth_failed`);
      }

      const userInfoRes = await fetch(
        "https://www.googleapis.com/oauth2/v2/userinfo",
        {
          headers: { Authorization: `Bearer ${tokens.access_token}` },
        }
      );

      if (!userInfoRes.ok) {
        return NextResponse.redirect(`${origin}/login?error=auth_failed`);
      }

      const profile = (await userInfoRes.json()) as {
        email?: string;
        name?: string;
        picture?: string;
      };

      if (!profile.email) {
        return NextResponse.redirect(`${origin}/login?error=auth_failed`);
      }

      const localUser = localUpsertGoogleUser(
        profile.email,
        profile.name ?? "",
        profile.picture ?? null
      );

      const cookieStore = await cookies();
      cookieStore.set(LOCAL_SESSION_COOKIE, localUser.id, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 60 * 60 * 24 * 30,
      });

      return NextResponse.redirect(`${origin}${safeNext}`);
    } catch {
      return NextResponse.redirect(`${origin}/login?error=auth_failed`);
    }
  }

  // Production mode: Supabase Auth callback
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;

  const supabase = await createClient();
  let authSucceeded = false;

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    authSucceeded = !error;
  } else if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type,
    });
    authSucceeded = !error;
  }

  if (authSucceeded) {
    return NextResponse.redirect(`${redirectOrigin}${safeNext}`);
  }

  return NextResponse.redirect(`${redirectOrigin}/login?error=auth_failed`);
}
