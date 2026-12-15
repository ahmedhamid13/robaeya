import { NextResponse } from "next/server";
import { IS_LOCAL_MODE } from "@/lib/data-mode";

export async function GET(request: Request) {
  if (!IS_LOCAL_MODE) {
    return NextResponse.json({ error: "Not enabled" }, { status: 404 });
  }

  const { searchParams, origin } = new URL(request.url);
  const next = searchParams.get("next") ?? "/groups";
  const safeNext =
    next.startsWith("/") && !next.startsWith("//") ? next : "/groups";

  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) {
    return NextResponse.redirect(`${origin}/login?error=missing_google_config`);
  }

  const redirectUri = `${origin}/auth/callback`;
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "openid email profile",
    access_type: "online",
    prompt: "select_account",
    state: safeNext,
  });

  return NextResponse.redirect(
    `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`
  );
}
