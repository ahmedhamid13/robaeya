import type { Metadata, Viewport } from "next";
import Script from "next/script";
import { Amiri, Cairo } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { AnalyticsTracker } from "@/components/analytics/AnalyticsTracker";
import { AppShell } from "@/components/layout/AppShell";
import { getSiteUrl } from "@/lib/site-url";
import "./globals.css";

const cairo = Cairo({
  variable: "--font-cairo",
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
});

const amiri = Amiri({
  variable: "--font-amiri",
  subsets: ["arabic"],
  weight: ["400", "700"],
  display: "swap",
});

const SITE_URL = getSiteUrl();

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  applicationName: "رُبَاعِيَّة",
  title: {
    default: "رُبَاعِيَّة",
    template: "%s | رُبَاعِيَّة",
  },
  description:
    "مجموعات صغيرة (حتى ٥ أفراد) تجتمع في يوم واحد لإتمام خصال حديث أبي بكر الأربعة: الصيام، اتباع جنازة، إطعام مسكين، وعيادة مريض.",
  keywords: [
    "رباعية",
    "رُبَاعِيَّة",
    "تطبيق رباعية",
    "مجموعات رباعية",
    "حديث أبي بكر الصديق",
    "من أصبح منكم اليوم صائما",
    "اتباع جنازة",
    "إطعام مسكين",
    "عيادة مريض",
    "أعمال صالحة",
    "تعاون على البر والتقوى",
    "Robaeya",
  ],
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  manifest: "/manifest.json",
  openGraph: {
    type: "website",
    locale: "ar_EG",
    url: SITE_URL,
    siteName: "رُبَاعِيَّة",
    title: "رُبَاعِيَّة",
    description:
      "مجموعات صغيرة (حتى ٥ أفراد) تجتمع في يوم واحد لإتمام الصيام واتباع جنازة وإطعام مسكين وعيادة مريض.",
  },
  twitter: {
    card: "summary_large_image",
    title: "رُبَاعِيَّة",
    description:
      "مجموعات صغيرة (حتى ٥ أفراد) تجتمع في يوم واحد لإتمام الصيام واتباع جنازة وإطعام مسكين وعيادة مريض.",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "رُبَاعِيَّة",
  },
  icons: {
    icon: "/icons/icon-192x192.png",
    apple: "/icons/apple-touch-icon.png",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#065f46",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="ar"
      dir="rtl"
      suppressHydrationWarning
      className={`${cairo.variable} ${amiri.variable} antialiased`}
    >
      <head>
        <Script id="robaeya-theme-init" strategy="beforeInteractive">
          {`(function(){try{var t=localStorage.getItem('robaeya_theme');var d=t==='dark'||(!t&&window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.classList.toggle('dark',d);}catch(e){}})();`}
        </Script>
      </head>
      <body className="min-h-dvh bg-[#faf8f5] font-sans text-stone-900">
        <AppShell>{children}</AppShell>
        <AnalyticsTracker />
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
