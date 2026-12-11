import { sql } from "drizzle-orm";
import { database } from "@/db/client";

export const dynamic = "force-dynamic";

const HEADERS = {
  "Cache-Control": "no-store, max-age=0",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
};

export async function GET() {
  try {
    await database().execute(sql`select 1`);
    return Response.json({ status: "ok" }, { status: 200, headers: HEADERS });
  } catch {
    return Response.json({ status: "unavailable" }, { status: 503, headers: HEADERS });
  }
}
