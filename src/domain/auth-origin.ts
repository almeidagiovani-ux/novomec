const loopbackHosts = new Set(["localhost", "127.0.0.1", "[::1]"]);

export function parseAuthOrigin(value: string | undefined): URL | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.username || url.password || url.pathname !== "/" || url.search || url.hash) return null;
    if (url.protocol === "https:" || (url.protocol === "http:" && loopbackHosts.has(url.hostname))) return url;
  } catch {
    return null;
  }
  return null;
}

export function authRequestMatchesOrigin(headers: Headers, origin: URL): boolean {
  const host = headers.get("host")?.toLowerCase();
  const forwardedHost = headers.get("x-forwarded-host")?.toLowerCase();
  const protocol = headers.get("x-forwarded-proto")?.toLowerCase() ?? "http";
  return host === origin.host && (!forwardedHost || forwardedHost === origin.host) && protocol === origin.protocol.slice(0, -1);
}
