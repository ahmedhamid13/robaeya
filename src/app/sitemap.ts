import type { MetadataRoute } from "next";
import { createClient } from "@supabase/supabase-js";
import { IS_LOCAL_MODE } from "@/lib/data-mode";
import { getSiteUrl } from "@/lib/site-url";
import { getCairoTodayISO } from "@/lib/format";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = getSiteUrl();
  const now = new Date();

  const entries: MetadataRoute.Sitemap = [
    {
      url: `${siteUrl}/`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 1.0,
    },
    {
      url: `${siteUrl}/groups`,
      lastModified: now,
      changeFrequency: "hourly",
      priority: 0.9,
    },
    {
      url: `${siteUrl}/about`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.8,
    },
    {
      url: `${siteUrl}/sunnah`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.8,
    },
    {
      url: `${siteUrl}/privacy`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.4,
    },
  ];

  // Include active public groups from Supabase in the sitemap so Google indexes upcoming groups
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!IS_LOCAL_MODE && supabaseUrl && supabaseKey) {
    try {
      const supabase = createClient(supabaseUrl, supabaseKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      });
      const { data } = await supabase
        .from("groups")
        .select("id, created_at")
        .eq("visibility", "public")
        .eq("status", "active")
        .gte("event_date", getCairoTodayISO())
        .order("event_date", { ascending: true })
        .limit(100);

      for (const g of data ?? []) {
        entries.push({
          url: `${siteUrl}/groups/${g.id as string}`,
          lastModified: g.created_at ? new Date(g.created_at as string) : now,
          changeFrequency: "daily",
          priority: 0.7,
        });
      }
    } catch {
      // Sitemap still serves static core routes if DB is unreachable at build time
    }
  }

  return entries;
}
