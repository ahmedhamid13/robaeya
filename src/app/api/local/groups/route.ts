import { NextResponse } from "next/server";
import { IS_LOCAL_MODE } from "@/lib/data-mode";
import { getLocalSessionUser } from "@/lib/local-session";
import { localCreateGroup, localGetNearbyGroups } from "@/lib/local-store";
import type { GroupVisibility, PrayerTime } from "@/types/database";

export async function GET(request: Request) {
  if (!IS_LOCAL_MODE) {
    return NextResponse.json({ error: "Not enabled" }, { status: 404 });
  }

  const { searchParams } = new URL(request.url);
  const lat = Number(searchParams.get("lat") ?? "31.2016");
  const lng = Number(searchParams.get("lng") ?? "29.9032");
  const radius = Number(searchParams.get("radius") ?? "25");

  const groups = localGetNearbyGroups(lat, lng, radius);
  return NextResponse.json({ groups });
}

export async function POST(request: Request) {
  if (!IS_LOCAL_MODE) {
    return NextResponse.json({ error: "Not enabled" }, { status: 404 });
  }

  const user = await getLocalSessionUser();
  if (!user) {
    return NextResponse.json(
      { error: "يجب تسجيل الدخول أولاً لإنشاء مجموعة." },
      { status: 401 }
    );
  }

  try {
    const body = (await request.json()) as {
      event_date: string;
      prayer_time: PrayerTime;
      mosque_name: string;
      mosque_address: string | null;
      mosque_osm_id: string;
      mosque_lat: number;
      mosque_lng: number;
      max_members: number;
      visibility: GroupVisibility;
      description: string | null;
    };

    const group = localCreateGroup(user.id, body);
    return NextResponse.json({ group });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "تعذر إنشاء المجموعة." },
      { status: 400 }
    );
  }
}
