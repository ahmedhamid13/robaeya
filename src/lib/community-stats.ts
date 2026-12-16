import fs from "node:fs";
import path from "node:path";
import { IS_LOCAL_MODE } from "@/lib/data-mode";
import { getCairoTodayISO } from "@/lib/format";
import { localGetNearbyGroups } from "@/lib/local-store";
import { createClient } from "@/lib/supabase/server";
import type { JoinMode, PrayerTime } from "@/types/database";

export interface PublicGroupPreview {
  id: string;
  mosque_name: string;
  mosque_address: string | null;
  event_date: string;
  prayer_time: PrayerTime;
  max_members: number;
  join_mode: JoinMode;
}

export interface HomepageCommunityData {
  activeOpenGroupsCount: number;
  completedGroupsCount: number;
  upcomingGroups: PublicGroupPreview[];
}

const EMPTY_COMMUNITY_DATA: HomepageCommunityData = {
  activeOpenGroupsCount: 0,
  completedGroupsCount: 0,
  upcomingGroups: [],
};

function getLocalCompletedPublicGroupsCount(): number {
  try {
    const dataFile = path.resolve(process.cwd(), ".local-data", "robaeya.json");
    if (!fs.existsSync(dataFile)) return 0;
    const raw = fs.readFileSync(dataFile, "utf8");
    const parsed = JSON.parse(raw) as {
      groups?: Array<{ visibility?: string; status?: string }>;
    };
    return (parsed.groups ?? []).filter(
      (g) => g.visibility === "public" && g.status === "completed"
    ).length;
  } catch {
    return 0;
  }
}

export async function getHomepageCommunityData(): Promise<HomepageCommunityData> {
  try {
    if (IS_LOCAL_MODE) {
      const openGroups = localGetNearbyGroups(31.2016, 29.9032, 25000);
      const upcomingGroups: PublicGroupPreview[] = [...openGroups]
        .sort((a, b) => a.event_date.localeCompare(b.event_date))
        .slice(0, 3)
        .map((g) => ({
          id: g.id,
          mosque_name: g.mosque_name,
          mosque_address: g.mosque_address,
          event_date: g.event_date,
          prayer_time: g.prayer_time,
          max_members: g.max_members,
          join_mode: g.join_mode ?? "instant",
        }));

      return {
        activeOpenGroupsCount: openGroups.length,
        completedGroupsCount: getLocalCompletedPublicGroupsCount(),
        upcomingGroups,
      };
    }

    const todayIso = getCairoTodayISO();
    const supabase = await createClient();

    const [upcomingRes, activeCountRes, completedCountRes] = await Promise.all([
      supabase
        .from("groups")
        .select(
          "id, mosque_name, mosque_address, event_date, prayer_time, max_members, join_mode"
        )
        .eq("visibility", "public")
        .eq("status", "active")
        .gte("event_date", todayIso)
        .order("event_date", { ascending: true })
        .limit(3),
      supabase
        .from("groups")
        .select("id", { head: true, count: "exact" })
        .eq("visibility", "public")
        .eq("status", "active")
        .gte("event_date", todayIso),
      supabase
        .from("groups")
        .select("id", { head: true, count: "exact" })
        .eq("visibility", "public")
        .eq("status", "completed"),
    ]);

    const upcomingGroups: PublicGroupPreview[] = (upcomingRes.data ?? []).map(
      (g) => ({
        id: String(g.id),
        mosque_name: String(g.mosque_name),
        mosque_address: g.mosque_address ? String(g.mosque_address) : null,
        event_date: String(g.event_date),
        prayer_time: g.prayer_time === "asr" ? "asr" : "dhuhr",
        max_members: Number(g.max_members) || 5,
        join_mode: g.join_mode === "approval" ? "approval" : "instant",
      })
    );

    const activeOpenGroupsCount =
      typeof activeCountRes.count === "number"
        ? activeCountRes.count
        : upcomingGroups.length;
    const completedGroupsCount =
      typeof completedCountRes.count === "number" ? completedCountRes.count : 0;

    return {
      activeOpenGroupsCount,
      completedGroupsCount,
      upcomingGroups,
    };
  } catch {
    return EMPTY_COMMUNITY_DATA;
  }
}
