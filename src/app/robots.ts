import type { MetadataRoute } from "next";
import { buildRobotsDocument, getPublicSiteOrigin } from "@/domain/seo-policy";

export default function robots(): MetadataRoute.Robots {
  const origin = getPublicSiteOrigin(process.env.PUBLIC_SITE_URL, process.env.NODE_ENV);
  return buildRobotsDocument(origin);
}
