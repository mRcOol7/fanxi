import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "FanXI — Brain Cricket",
    short_name: "FanXI",
    description: "Real-time multiplayer IPL fan quiz and Brain Cricket game.",
    start_url: "/",
    display: "standalone",
    background_color: "#F5F2E9",
    theme_color: "#185440",
    icons: [
      {
        src: "/assets/brand/fanxi-crest.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };
}
