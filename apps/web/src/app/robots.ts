import type { MetadataRoute } from "next";
import { ENV } from "@/config/env";

export default function robots(): MetadataRoute.Robots {
  const baseUrl = ENV.SITE_URL.replace(/\/+$/, "");

  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/api/",
          "/match/",
          "/friend/",
          "/history",
          "/history/",
          "/play",
          "/practice",
          "/dev/",
        ],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
