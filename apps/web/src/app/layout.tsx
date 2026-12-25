import type { Metadata } from "next";
import { APP_NAME } from "@fanxi/shared";
import { ENV } from "@/config/env";
import "@/styles/globals.css";

const SOCIAL_TITLE = `${APP_NAME} — Play Cricket With Your Brain.`;
const SOCIAL_DESCRIPTION =
  "Pick your team. Face a rival fan. Play cricket with your knowledge.";

export const metadata: Metadata = {
  metadataBase: new URL(ENV.SITE_URL),
  title: `${APP_NAME} — Brain Cricket`,
  description: SOCIAL_DESCRIPTION,
  icons: {
    icon: "/assets/brand/fanxi-crest.png",
    apple: "/assets/brand/fanxi-crest.png",
  },
  openGraph: {
    title: SOCIAL_TITLE,
    description: SOCIAL_DESCRIPTION,
    type: "website",
    url: "/",
    images: [
      {
        url: "/assets/social/og-card.png",
        width: 1200,
        height: 630,
        alt: SOCIAL_TITLE,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: SOCIAL_TITLE,
    description: SOCIAL_DESCRIPTION,
    images: ["/assets/social/og-card.png"],
  },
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
      </head>
      <body className="min-h-screen">{children}</body>
    </html>
  );
}
