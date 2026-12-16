import type { APIRoute } from "astro";
import { posts } from "../data/posts";
import { requireSiteOrigin } from "../lib/site-url";

const staticRoutes = [
  "",
  "services/",
  "ventures/",
  "work/",
  "visuals/",
  "custom/",
  "research/",
  "blog/",
  "contact/",
  "privacy/",
  "terms/",
];

export const GET: APIRoute = () => {
  const origin = requireSiteOrigin();
  const base = new URL(import.meta.env.BASE_URL, origin);
  const routes = [
    ...staticRoutes.map((route) => new URL(route, base).href),
    ...posts.map((post) => new URL(`blog/${post.slug}/`, base).href),
  ];
  const body = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...routes.map((url) => `  <url><loc>${url}</loc></url>`),
    "</urlset>",
    "",
  ].join("\n");
  return new Response(body, {
    headers: { "Content-Type": "application/xml; charset=utf-8" },
  });
};
