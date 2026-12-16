/** Public origin of the deployed site, from PUBLIC_SITE_URL at build time. */
export function getSiteOrigin(): URL | null {
  const raw = import.meta.env.PUBLIC_SITE_URL?.trim();
  if (!raw) return null;
  try {
    return new URL(raw);
  } catch {
    throw new Error(`PUBLIC_SITE_URL is not a valid URL: ${raw}`);
  }
}

/** Origin for generated files; local dev falls back to the dev server. */
export function requireSiteOrigin(): URL {
  const origin = getSiteOrigin();
  if (origin) return origin;
  if (import.meta.env.DEV) return new URL("http://localhost:4321");
  throw new Error(
    "PUBLIC_SITE_URL is not set. Add it as an environment variable before building so canonical links, sitemap.xml and robots.txt use the live address.",
  );
}
