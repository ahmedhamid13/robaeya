import { NextResponse } from "next/server";
import { IS_LOCAL_MODE } from "@/lib/data-mode";
import { getLocalSessionUser } from "@/lib/local-session";
import { localLogAnalyticsEvent } from "@/lib/local-store";

export async function POST(request: Request) {
  if (!IS_LOCAL_MODE) {
    return NextResponse.json({ error: "Not enabled" }, { status: 404 });
  }

  try {
    const body = (await request.json()) as {
      p_event_name?: string;
      p_path?: string;
      p_referrer?: string | null;
      p_utm_source?: string | null;
      p_device_type?: string;
      p_is_pwa?: boolean;
      p_session_id?: string | null;
      p_meta?: Record<string, unknown>;
    };

    const user = await getLocalSessionUser();
    localLogAnalyticsEvent({
      event_name: String(body.p_event_name ?? ""),
      path: String(body.p_path ?? "/"),
      referrer: body.p_referrer ?? null,
      utm_source: body.p_utm_source ?? null,
      device_type: String(body.p_device_type ?? "unknown"),
      is_pwa: Boolean(body.p_is_pwa),
      session_id: body.p_session_id ?? null,
      user_id: user?.id ?? null,
      meta:
        body.p_meta &&
        typeof body.p_meta === "object" &&
        !Array.isArray(body.p_meta)
          ? body.p_meta
          : {},
    });

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
}
