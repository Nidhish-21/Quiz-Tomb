import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Inter } from "next/font/google";
import { ToastProvider, Toaster } from "@/components/ui/toast";
import SmoothScrollProvider from "@/components/SmoothScrollProvider";
import { homeJsonLd } from "@/lib/seo";
import { JsonLd } from "@/components/seo/json-ld";
import "./globals.css";

const display = Bricolage_Grotesque({
  subsets: ["latin"],
  variable: "--font-bricolage",
  display: "swap",
  weight: ["400", "600", "700", "800"],
});

const body = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Quiz Tomb — Live multiplayer quiz nights",
    template: "%s · Quiz Tomb",
  },
  description:
    "Live multiplayer quizzes. A host opens a room, shares one link, and players compete in real time on their own devices.",
  applicationName: "Quiz Tomb",
  keywords: [
    "live quiz",
    "kabaddi quiz",
    "sports trivia",
    "multiplayer quiz",
    "quiz night",
    "Quiz Tomb",
  ],
  openGraph: {
    type: "website",
    siteName: "Quiz Tomb",
    url: siteUrl,
    title: "Quiz Tomb",
    description:
      "Live multiplayer quizzes. One link, every device, a live leaderboard.",
  },
  twitter: {
    card: "summary_large_image",
    title: "Quiz Tomb",
    description:
      "Live multiplayer quizzes. One link, every device, a live leaderboard.",
  },
  alternates: { canonical: "/" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#070314",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-IN" className={`${display.variable} ${body.variable} h-full`}>
      <body className="min-h-full antialiased">
        <ToastProvider>
          <a
            href="#main"
            className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[70] focus:rounded-full focus:bg-gradient-flux focus:px-4 focus:py-2 focus:text-white"
          >
            Skip to content
          </a>
          <JsonLd data={homeJsonLd()} />
          <SmoothScrollProvider>{children}</SmoothScrollProvider>
          <Toaster />
        </ToastProvider>
      </body>
    </html>
  );
}