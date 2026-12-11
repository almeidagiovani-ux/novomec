import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { database } from "@/db/client";
import { profiles, users } from "@/db/schema";
import { profileAccountAllowed } from "@/server/profile";
import {
  MAX_PROFILE_PHOTO_BYTES,
  isPhotoKey,
  normalizeProfilePhoto,
  readProfilePhoto,
  removeProfilePhoto,
  writeProfilePhoto,
} from "@/server/profile-photo";

const FORM_OVERHEAD_BYTES = 24_000;

export async function GET() {
  const userId = (await auth())?.user?.id;
  if (!userId) return new Response(null, { status: 401 });
  const [user] = await database().select({ demo: users.demo }).from(users).where(eq(users.id, userId)).limit(1);
  if (!user || !profileAccountAllowed(user.demo)) return new Response(null, { status: 404 });
  const [profile] = await database().select({ photoKey: profiles.photoKey }).from(profiles)
    .where(eq(profiles.userId, userId)).limit(1);
  if (!profile?.photoKey || !isPhotoKey(profile.photoKey)) return new Response(null, { status: 404 });
  try {
    const image = await readProfilePhoto(profile.photoKey);
    return new Response(image, {
      headers: {
        "Content-Type": "image/jpeg",
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response(null, { status: 404 });
  }
}

export async function POST(request: Request) {
  const userId = (await auth())?.user?.id;
  if (!userId) return new Response(null, { status: 401 });
  const [user] = await database().select({ demo: users.demo }).from(users).where(eq(users.id, userId)).limit(1);
  if (!user || !profileAccountAllowed(user.demo)) return new Response(null, { status: 404 });
  const origin = request.headers.get("origin");
  if (!origin || new URL(origin).origin !== new URL(request.url).origin) return new Response(null, { status: 403 });
  const contentLength = Number(request.headers.get("content-length"));
  if (!Number.isInteger(contentLength) || contentLength < 1) return new Response(null, { status: 411 });
  if (contentLength > MAX_PROFILE_PHOTO_BYTES + FORM_OVERHEAD_BYTES) return new Response(null, { status: 413 });

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return new Response(null, { status: 400 });
  }
  const photo = formData.get("photo");
  if (!(photo instanceof File) || photo.size === 0 || photo.size > MAX_PROFILE_PHOTO_BYTES) {
    return new Response(null, { status: 400 });
  }
  const [profile] = await database().select({ photoKey: profiles.photoKey }).from(profiles)
    .where(eq(profiles.userId, userId)).limit(1);
  if (!profile) return NextResponse.redirect(new URL("/conta/perfil?erro=Salve+os+dados+do+perfil+antes+da+foto", request.url), 303);

  let normalized: Awaited<ReturnType<typeof normalizeProfilePhoto>>;
  try {
    normalized = await normalizeProfilePhoto(Buffer.from(await photo.arrayBuffer()), photo.type);
  } catch {
    return NextResponse.redirect(new URL("/conta/perfil?erro=Foto+inv%C3%A1lida+ou+formato+n%C3%A3o+permitido", request.url), 303);
  }

  const key = randomUUID();
  let previousPhotoKey: string | null = profile.photoKey;
  try {
    await database().transaction(async (tx) => {
      const [current] = await tx.select({ photoKey: profiles.photoKey }).from(profiles)
        .where(eq(profiles.userId, userId)).for("update").limit(1);
      if (!current) throw new Error("Perfil removido durante o upload.");
      previousPhotoKey = current.photoKey;
      await writeProfilePhoto(key, normalized.buffer);
      await tx.update(profiles).set({ photoKey: key }).where(eq(profiles.userId, userId));
    });
  } catch {
    await removeProfilePhoto(key).catch(() => undefined);
    return new Response(null, { status: 500 });
  }
  if (previousPhotoKey && previousPhotoKey !== key) await removeProfilePhoto(previousPhotoKey).catch(() => undefined);
  return NextResponse.redirect(new URL("/conta/perfil?foto=salva", request.url), 303);
}
