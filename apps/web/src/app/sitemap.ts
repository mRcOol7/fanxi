import type { MetadataRoute } from "next";
import { ENV } from "@/config/env";
import { IPL_TEAMS } from "@/config/teams";

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = ENV.SITE_URL.replace(/\/+$/, "");
  const now = new Date();

  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: `${baseUrl}/`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 1,
    },
    {
      url: `${baseUrl}/how-to-play`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.8,
    },
    {
      url: `${baseUrl}/hall-of-fame`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.8,
    },
  ];

  const teamRoutes: MetadataRoute.Sitemap = IPL_TEAMS.flatMap((team) => [
    {
      url: `${baseUrl}/teams/${team.id}/fans`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.7,
    },
    {
      url: `${baseUrl}/teams/${team.id}/rivals`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.6,
    },
  ]);

  return [...staticRoutes, ...teamRoutes];
}
