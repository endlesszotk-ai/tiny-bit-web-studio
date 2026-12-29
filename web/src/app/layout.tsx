import type { Metadata } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans_Thai, Press_Start_2P } from "next/font/google";
import localFont from "next/font/local";
import "./globals.css";
import "./pixel-theme.css";
import { SITE_URL } from "@/lib/site";
import { TOWN_RETURN_SCRIPT } from "@/town/townSave";

// These fonts are built at build time and served from this site.
// A Google @import in the CSS never loaded on production.
const plexThai = IBM_Plex_Sans_Thai({
  subsets: ["thai", "latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
  variable: "--font-plex-thai",
});

const plexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  variable: "--font-plex-mono",
});

const pressStart = Press_Start_2P({
  subsets: ["latin"],
  weight: "400",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  variable: "--font-press-start",
});

const thaiPixelFont = localFont({
  src: "./fonts/ta-gba-monothai-max.otf",
  display: "swap",
  style: "normal",
  weight: "400",
  variable: "--font-thai-pixel",
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "ศิริโชค พลสุวรรณ (จ๋าย) | AI-First Full-Stack Builder & Product Engineer",
  description:
    "ศิริโชค พลสุวรรณ (จ๋าย) AI-First Full-Stack Builder & Product Engineer เปิดรับงานประจำ (Bangkok / Hybrid) รวมผลงาน เดโมโต้ตอบ และสรุปวิศวกรรม/QA",
  openGraph: {
    title: "ศิริโชค พลสุวรรณ (จ๋าย) | AI-First Full-Stack Builder & Product Engineer",
    description:
      "ศิริโชค พลสุวรรณ (จ๋าย) AI-First Full-Stack Builder & Product Engineer เปิดรับงานประจำ (Bangkok / Hybrid) รวมผลงาน เดโมโต้ตอบ และสรุปวิศวกรรม/QA",
    locale: "th_TH",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="th" className={`${thaiPixelFont.variable} ${plexThai.variable} ${plexMono.variable} ${pressStart.variable}`}>
      <head>
        {/*
          A returning visitor opens straight on the town (Owner, 2026-12-17):
          before the first paint, hide the loading screen and hero select when
          this device has a saved town (localStorage only; see townSave.ts).
        */}
        <script dangerouslySetInnerHTML={{ __html: TOWN_RETURN_SCRIPT }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
