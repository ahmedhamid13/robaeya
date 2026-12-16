import fs from "node:fs";
import path from "node:path";
import { unstable_cache } from "next/cache";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { IS_LOCAL_MODE } from "@/lib/data-mode";
import { getCairoTodayISO, isGroupOpenForJoining } from "@/lib/format";
import { localGetNearbyGroups } from "@/lib/local-store";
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

    return await getCachedSupabaseCommunityData();
  } catch {
    return EMPTY_COMMUNITY_DATA;
  }
}

const getCachedSupabaseCommunityData = unstable_cache(
  async (): Promise<HomepageCommunityData> => {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseAnonKey =
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

    if (!supabaseUrl || !supabaseAnonKey) {
      return EMPTY_COMMUNITY_DATA;
    }

    const todayIso = getCairoTodayISO();
    const supabase = createSupabaseClient(supabaseUrl, supabaseAnonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const [upcomingRes, completedCountRes] = await Promise.all([
      supabase
        .from("groups")
        .select(
          "id, mosque_name, mosque_address, event_date, prayer_time, max_members, join_mode"
        )
        .eq("visibility", "public")
        .eq("status", "active")
        .gte("event_date", todayIso)
        .order("event_date", { ascending: true })
        .limit(20),
      supabase
        .from("groups")
        .select("id", { head: true, count: "exact" })
        .eq("visibility", "public")
        .eq("status", "completed"),
    ]);

    if (upcomingRes.error) throw upcomingRes.error;
    if (completedCountRes.error) throw completedCountRes.error;

    const openUpcomingAll: PublicGroupPreview[] = (upcomingRes.data ?? [])
      .map((g) => ({
        id: String(g.id),
        mosque_name: String(g.mosque_name),
        mosque_address: g.mosque_address ? String(g.mosque_address) : null,
        event_date: String(g.event_date),
        prayer_time: (g.prayer_time === "asr" ? "asr" : "dhuhr") as PrayerTime,
        max_members: Number(g.max_members) || 5,
        join_mode: (g.join_mode === "approval" ? "approval" : "instant") as JoinMode,
      }))
      .filter((g) => isGroupOpenForJoining(g.event_date, g.prayer_time, "active"));

    const upcomingGroups = openUpcomingAll.slice(0, 3);
    const activeOpenGroupsCount = openUpcomingAll.length;
    const completedGroupsCount =
      typeof completedCountRes.count === "number" ? completedCountRes.count : 0;

    return {
      activeOpenGroupsCount,
      completedGroupsCount,
      upcomingGroups,
    };
  },
  ["homepage-community-data"],
  { revalidate: 60 }
);
