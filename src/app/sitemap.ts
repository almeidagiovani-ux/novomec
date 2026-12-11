import type { MetadataRoute } from "next";
import { buildSitemapEntries, getPublicSiteOrigin } from "@/domain/seo-policy";

export default function sitemap(): MetadataRoute.Sitemap {
  const origin = getPublicSiteOrigin(process.env.PUBLIC_SITE_URL, process.env.NODE_ENV);
  return buildSitemapEntries(origin);
}
