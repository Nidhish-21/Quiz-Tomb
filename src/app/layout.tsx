import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Inter } from "next/font/google";
import { ToastProvider, Toaster } from "@/components/ui/toast";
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
    default: "Sportify Arena — Live multiplayer sport quizzes",
    template: "%s · Sportify Arena",
  },
  description:
    "Zero-install live multiplayer quizzes. A host opens a room, shares one link, and players compete in real time on their own devices.",
  applicationName: "Sportify Arena",
  keywords: [
    "live quiz",
    "kabaddi quiz",
    "sports trivia",
    "multiplayer quiz",
    "quiz night",
    "Sportify Arena",
  ],
  openGraph: {
    type: "website",
    siteName: "Sportify Arena",
    url: siteUrl,
    title: "Sportify Arena",
    description:
      "Zero-install live multiplayer quizzes. One link, every device, a live leaderboard.",
  },
  twitter: {
    card: "summary_large_image",
    title: "Sportify Arena",
    description:
      "Zero-install live multiplayer quizzes. One link, every device, a live leaderboard.",
  },
  alternates: { canonical: "/" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#07120d",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-IN" className={`${display.variable} ${body.variable} h-full`}>
      <body className="min-h-full antialiased">
        <ToastProvider>
          <a
            href="#main"
            className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[70] focus:rounded-full focus:bg-lime-400 focus:px-4 focus:py-2 focus:text-arena-950"
          >
            Skip to content
          </a>
          <JsonLd data={homeJsonLd()} />
          {children}
          <Toaster />
        </ToastProvider>
      </body>
    </html>
  );
}