import { defineConfig } from "astro/config";
import tailwindcss from "@tailwindcss/vite";

// The public origin for canonical links, social cards, sitemap.xml and
// robots.txt comes from PUBLIC_SITE_URL at build time (see src/lib/site-url.ts).
// Production pages live under /myriad-website/ unless MYRIAD_BASE
// overrides it (use "/" when serving from a domain root). `pnpm dev` sets
// MYRIAD_BASE=/ so local preview opens at the root.
const requestedBasePath = process.env.MYRIAD_BASE?.trim() || "/myriad-website/";
const basePath = requestedBasePath.endsWith("/") ? requestedBasePath : `${requestedBasePath}/`;

export default defineConfig({
  base: basePath,
  output: "static",
  vite: {
    server: {
      // The workspace preview sets this so it takes the assigned port even if
      // a stale IPv6 socket from a previous run is still listed as listening.
      strictPort: process.env.MYRIAD_STRICT_PORT === "1",
    },
    plugins: [tailwindcss()],
  },
});
