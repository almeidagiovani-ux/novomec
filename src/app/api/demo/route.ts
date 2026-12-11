import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { sessionCookie, sessionDuration } from "@/auth";
import { database } from "@/db/client";
import { sessions, users } from "@/db/schema";
import { demoAllowed } from "@/server/demo-policy";

export async function POST(request: Request) {
  if (!demoAllowed({
    development: process.env.NODE_ENV === "development",
    enabled: process.env.DEMO_MODE === "true",
    origin: request.headers.get("origin"),
    host: request.headers.get("host"),
    database: process.env.DATABASE_URL,
  })) return new Response(null, { status: 404 });

  const id = (await request.formData()).get("profile");
  if (id !== "demo-trabalhador" && id !== "demo-contratante") {
    return new Response(null, { status: 400 });
  }
  const db = database();
  const [user] = await db.select().from(users).where(eq(users.id, id));
  if (!user?.demo) return new Response(null, { status: 404 });

  const sessionToken = randomBytes(32).toString("hex");
  const expires = new Date(Date.now() + sessionDuration * 1000);
  await db.insert(sessions).values({ userId: user.id, sessionToken, expires });
  const response = NextResponse.redirect(new URL("/conta", request.headers.get("origin")!), 303);
  response.cookies.set(sessionCookie, sessionToken, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    expires,
  });
  return response;
}
