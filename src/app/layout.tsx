import type { Metadata, Viewport } from "next";
import {
  Geist_Mono,
  Instrument_Serif,
  Kalam,
  Plus_Jakarta_Sans,
} from "next/font/google";
import { CookieConsentBanner } from "@/components/legal/CookieConsentBanner";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
});

const instrumentSerif = Instrument_Serif({
  variable: "--font-editorial",
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
});

const kalamHand = Kalam({
  variable: "--font-hand",
  subsets: ["latin", "devanagari"],
  weight: ["400", "700"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Crackly — Your Personal AI Teacher for Class 1–12",
  description:
    "Interactive textbook-style lessons, animated accurate diagrams, clear AI voice teachers, Mistake Notebook, and revision PDFs for Class 1–12.",
  openGraph: {
    title: "Crackly — Har Concept Crack Karo, Textbook Style Me",
    description:
      "Voice-guided step-by-step AI notebook lessons, animated Maths & Science diagrams, Photo Scan, and exam-ready PDF notes for Class 1–12.",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#0B0F17",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${plusJakarta.variable} ${instrumentSerif.variable} ${kalamHand.variable} ${geistMono.variable}`}
    >
      <body className="bg-crackly-canvas min-h-dvh text-ink antialiased">
        {children}
        <CookieConsentBanner />
      </body>
    </html>
  );
}