import type { Metadata, Viewport } from "next";
import { Amiri, Cairo } from "next/font/google";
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
  applicationName: "رباعية",
  title: {
    default: "رباعية — مجموعات الأعمال الصالحة (صيام، جنازة، إطعام، عيادة مريض)",
    template: "%s | رباعية",
  },
  description:
    "تطبيق رباعية لتكوين مجموعات صغيرة (حتى ٥ أفراد) للتعاون على إتمام خصال حديث أبي بكر الأربعة في يوم واحد: الصيام، اتباع جنازة، إطعام مسكين، وعيادة مريض. ابحث عن أقرب مجموعة في مسجد حولك.",
  keywords: [
    "رباعية",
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
  alternates: {
    canonical: "/",
  },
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
    siteName: "رباعية",
    title: "رباعية — مجموعات الأعمال الصالحة",
    description:
      "تعاون مع مجموعة صغيرة (حتى ٥ أفراد) لإتمام الصيام واتباع جنازة وإطعام مسكين وعيادة مريض في يوم واحد.",
    images: [{ url: "/icons/icon-512x512.png", width: 512, height: 512, alt: "شعار تطبيق رباعية" }],
  },
  twitter: {
    card: "summary",
    title: "رباعية — مجموعات الأعمال الصالحة",
    description:
      "تعاون مع مجموعة صغيرة (حتى ٥ أفراد) لإتمام أعمال الحديث الأربعة في يوم واحد.",
    images: ["/icons/icon-512x512.png"],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "رباعية",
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
      className={`${cairo.variable} ${amiri.variable} antialiased`}
    >
      <body className="min-h-dvh bg-[#faf8f5] font-sans text-stone-900">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
