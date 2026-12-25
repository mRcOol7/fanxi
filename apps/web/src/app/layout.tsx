import type { Metadata } from "next";
import { APP_NAME } from "@fanxi/shared";
import "@/styles/globals.css";

export const metadata: Metadata = {
  title: `${APP_NAME} — Brain Cricket`,
  description: "Pick your IPL team. Face a rival fan. Play cricket with your knowledge.",
  openGraph: {
    title: `${APP_NAME} — Brain Cricket`,
    description: "Pick your IPL team. Face a rival fan. Play cricket with your knowledge.",
    images: [{ url: "/assets/social/og-card.png", width: 1200, height: 630, alt: "FanXI" }],
  },
  twitter: {
    card: "summary_large_image",
    title: `${APP_NAME} — Brain Cricket`,
    description: "Pick your IPL team. Face a rival fan. Play cricket with your knowledge.",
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
