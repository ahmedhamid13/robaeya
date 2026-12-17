import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

const DEV_SW_UNREGISTER_SCRIPT = `
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
      .then(() => self.registration.unregister())
      .then(() => self.clients.matchAll({ type: "window" }))
      .then((clients) => {
        clients.forEach((client) => client.navigate(client.url));
      })
  );
});
`;

export async function proxy(request: NextRequest) {
  if (request.nextUrl.pathname === "/sw.js") {
    if (process.env.NODE_ENV === "development") {
      return new NextResponse(DEV_SW_UNREGISTER_SCRIPT, {
        status: 200,
        headers: {
          "Content-Type": "application/javascript; charset=utf-8",
          "Cache-Control": "no-store, no-cache, must-revalidate",
        },
      });
    }
    return NextResponse.next();
  }

  const pathname = request.nextUrl.pathname;
  if (
    pathname.endsWith("/opengraph-image") ||
    pathname === "/llms.txt" ||
    pathname === "/robots.txt" ||
    pathname === "/sitemap.xml" ||
    pathname === "/about" ||
    pathname === "/sunnah" ||
    pathname === "/privacy" ||
    pathname === "/offline" ||
    pathname === "/api/cron/cleanup" ||
    pathname === "/api/mosques" ||
    pathname === "/api/feedback"
  ) {
    return NextResponse.next();
  }

  return updateSession(request);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|manifest.json|swe-worker-.*\\.js|maplibre-gl-worker\\.mjs|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
