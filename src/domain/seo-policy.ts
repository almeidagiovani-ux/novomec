import { isIP } from "node:net";

const RESERVED_HOSTS = new Set(["example.com", "example.net", "example.org"]);

export const privateRobotsPaths = [
  "/api/",
  "/admin/",
  "/denunciar",
  "/dev/",
  "/offline.html",
  "/manifest.webmanifest",
] as const;

export function getPublicSiteOrigin(siteUrl: string | undefined, nodeEnvironment: string | undefined) {
  if (nodeEnvironment !== "production" || !siteUrl?.trim()) return null;

  try {
    const url = new URL(siteUrl.trim());
    const hostname = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
    const reservedHost = RESERVED_HOSTS.has(hostname) || hostname.endsWith(".example.com") ||
      hostname.endsWith(".example.net") || hostname.endsWith(".example.org") ||
      hostname.endsWith(".example") || hostname.endsWith(".invalid") || hostname.endsWith(".test");
    const localHost = hostname === "localhost" || hostname.endsWith(".localhost") || hostname.endsWith(".local");

    if (url.protocol !== "https:" || url.username || url.password || url.pathname !== "/" || url.search || url.hash ||
      url.port || isIP(hostname) || localHost || reservedHost) return null;

    return url.origin;
  } catch {
    return null;
  }
}

export function isVacancyIndexable(siteOrigin: string | null, isDemo: boolean) {
  return Boolean(siteOrigin) && !isDemo;
}

export function buildRobotsDocument(siteOrigin: string | null) {
  if (!siteOrigin) return { rules: { userAgent: "*", disallow: "/" } };

  return {
    rules: { userAgent: "*", allow: "/", disallow: [...privateRobotsPaths] },
    sitemap: `${siteOrigin}/sitemap.xml`,
  };
}

export function buildSitemapEntries(siteOrigin: string | null) {
  if (!siteOrigin) return [];
  return [{ url: `${siteOrigin}/`, priority: 1, changeFrequency: "weekly" as const }];
}
