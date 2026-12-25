import type { Metadata } from "next";
import { APP_NAME } from "@fanxi/shared";
import "@/styles/globals.css";

export const metadata: Metadata = {
  title: `${APP_NAME} — Brain Cricket`,
  description: "Real-time anonymous multiplayer knowledge game for IPL fans.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
