import type { MetadataRoute } from "next";

// Phase 7 §3 — the web-app manifest that makes CampusSync installable on phones.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "CampusSync — Campus Coordination Portal",
    short_name: "CampusSync",
    description: "Notices, requests, rules and accountability — on your phone.",
    start_url: "/dashboard",
    display: "standalone",
    background_color: "#0f172a",
    theme_color: "#0f172a",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "maskable" },
    ],
  };
}
