import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

function isAuthorized(request: Request): boolean {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization") ?? "";
  if (!cronSecret) return false;
  const expected = `Bearer ${cronSecret}`;
  const a = Buffer.from(authHeader);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

async function runCleanup(request: Request) {
  const noStoreHeaders = { "Cache-Control": "no-store" };
  if (!isAuthorized(request)) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401, headers: noStoreHeaders }
    );
  }

  try {
    const admin = createAdminClient();
    const { data, error } = await admin.rpc("cleanup_expired_groups");

    if (error) {
      console.error("[cron/cleanup] RPC error:", error.message);
      return NextResponse.json(
        { error: "Cleanup failed" },
        { status: 500, headers: noStoreHeaders }
      );
    }

    return NextResponse.json(
      { deletedGroups: data ?? 0 },
      { headers: noStoreHeaders }
    );
  } catch (err) {
    console.error("[cron/cleanup] Unexpected error:", err);
    return NextResponse.json(
      { error: "Cleanup failed" },
      { status: 500, headers: noStoreHeaders }
    );
  }
}

/**
 * Optional HTTP fallback for monthly expired-group cleanup (supports Vercel Cron GET + manual POST).
 * Primary cleanup is scheduled automatically inside Supabase via pg_cron.
 */
export async function GET(request: Request) {
  return runCleanup(request);
}

export async function POST(request: Request) {
  return runCleanup(request);
}
