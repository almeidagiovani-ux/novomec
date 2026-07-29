import "server-only";

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import type { NextRequest } from "next/server";

export function publicApplicationUrl(request: NextRequest): string {
  const configured = process.env.NOVOMEC_PUBLIC_URL?.trim();
  if (configured && /^https:\/\//.test(configured)) return configured.replace(/\/$/, "");

  const forwardedHost = request.headers.get("x-forwarded-host");
  if (
    forwardedHost &&
    /^[a-z0-9-]+\.trycloudflare\.com$/i.test(forwardedHost) &&
    request.headers.get("x-forwarded-proto") === "https"
  ) {
    return `https://${forwardedHost}`;
  }

  try {
    const current = readFileSync(
      resolve(process.cwd(), ".tmp", "novomec-runtime", "public-url.txt"),
      "utf8",
    ).trim();
    if (/^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/.test(current)) return current;
  } catch {
    // Local access remains useful for development even without a tunnel.
  }
  return request.nextUrl.origin.replace(/\/$/, "");
}
