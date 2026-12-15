import type { MetadataRoute } from "next";
import { getSiteUrl } from "@/lib/site-url";

export default function robots(): MetadataRoute.Robots {
  const siteUrl = getSiteUrl();

  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/groups", "/groups/", "/about", "/privacy"],
        disallow: [
          "/api/",
          "/auth/",
          "/login",
          "/profile",
          "/my-group",
          "/notifications",
          "/join",
          "/groups/new",
          "/offline",
        ],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
