import type { Metadata, Viewport } from "next";
import { APP_NAME } from "@fanxi/shared";
import { ENV } from "@/config/env";
import "@/styles/globals.css";

const SEO_TITLE = `${APP_NAME} – IPL Fan Quiz & Multiplayer Cricket Game`;
const SEO_DESCRIPTION =
  "Pick your IPL team and compete in real-time Brain Cricket trivia. Answer general knowledge, cricket, and IPL questions to score runs, take wickets, and climb global fan rankings.";

const googleVerification =
  process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION?.trim() || undefined;

export const viewport: Viewport = {
  themeColor: "#185440",
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  metadataBase: new URL(ENV.SITE_URL),
  title: {
    default: SEO_TITLE,
    template: `%s | ${APP_NAME}`,
  },
  description: SEO_DESCRIPTION,
  applicationName: `${APP_NAME} — Brain Cricket`,
  keywords: [
    "FanXI",
    "Brain Cricket",
    "IPL quiz",
    "IPL fan game",
    "multiplayer cricket trivia",
    "IPL team rankings",
    "cricket knowledge game",
  ],
  alternates: {
    canonical: "/",
  },
  verification: googleVerification ? { google: googleVerification } : undefined,
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/assets/brand/fanxi-crest.png", type: "image/png" },
    ],
    shortcut: "/assets/brand/fanxi-crest.png",
    apple: [
      { url: "/assets/brand/fanxi-crest.png", type: "image/png" },
    ],
  },
  openGraph: {
    title: SEO_TITLE,
    description: SEO_DESCRIPTION,
    siteName: APP_NAME,
    locale: "en_IN",
    type: "website",
    url: "/",
    images: [
      {
        url: "/assets/social/og-card.png",
        width: 1200,
        height: 630,
        type: "image/png",
        alt: `${APP_NAME} — Play Cricket With Your Brain`,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: SEO_TITLE,
    description: SEO_DESCRIPTION,
    images: ["/assets/social/og-card.png"],
  },
};

const structuredData = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      name: `${APP_NAME} — Brain Cricket`,
      url: ENV.SITE_URL,
      description: SEO_DESCRIPTION,
      inLanguage: "en-IN",
    },
    {
      "@type": "Game",
      name: `${APP_NAME} — Brain Cricket`,
      url: ENV.SITE_URL,
      description: SEO_DESCRIPTION,
      genre: ["Trivia", "Cricket", "Multiplayer"],
      numberOfPlayers: {
        "@type": "QuantitativeValue",
        minValue: 1,
        maxValue: 2,
      },
      applicationCategory: "Game",
      operatingSystem: "Web",
    },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600&family=Newsreader:opsz,wght@6..72,400;6..72,500;6..72,600;6..72,700&display=swap"
          rel="stylesheet"
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
        />
      </head>
      <body className="min-h-screen">{children}</body>
    </html>
  );
}
