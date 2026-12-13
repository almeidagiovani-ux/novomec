import { auth } from "@/auth";
import { exportAccountData } from "@/server/account-export";

export const dynamic = "force-dynamic";

const headers = {
  "Cache-Control": "private, no-store",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
  "X-Content-Type-Options": "nosniff",
};

export async function GET(request: Request) {
  if (request.headers.get("sec-fetch-site") === "cross-site") return new Response(null, { status: 403, headers });
  const session = await auth();
  if (!session?.user?.id) return new Response(null, { status: 401, headers });
  const result = await exportAccountData(session.user.id);
  if (!result) return new Response(null, { status: 404, headers });
  return new Response(JSON.stringify(result, null, 2), {
    headers: { ...headers, "Content-Type": "application/json; charset=utf-8", "Content-Disposition": 'attachment; filename="freela-limeira-dados.json"' },
  });
}
