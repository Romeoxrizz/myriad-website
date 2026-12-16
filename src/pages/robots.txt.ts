import type { APIRoute } from "astro";
import { requireSiteOrigin } from "../lib/site-url";

export const GET: APIRoute = () => {
  const origin = requireSiteOrigin();
  const base = new URL(import.meta.env.BASE_URL, origin);
  const body = [
    "User-agent: *",
    "Allow: /",
    "",
    `Sitemap: ${new URL("sitemap.xml", base).href}`,
    "",
  ].join("\n");
  return new Response(body, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
};
