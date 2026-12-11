import assert from "node:assert/strict";
import { test } from "node:test";
import { join } from "node:path";
import sharp from "sharp";

const photos = await import("../src/server/profile-photo.ts").catch(() => null);
const onePixelPng = await sharp({ create: { width: 1, height: 1, channels: 3, background: "#cc8844" } }).png().toBuffer();

test("foto permitida é reprocessada para JPEG sem metadados", async () => {
  assert.ok(photos, "serviço de foto deve existir");
  if (!photos) return;
  const result = await photos.normalizeProfilePhoto(onePixelPng, "image/png");
  assert.equal(result.mimeType, "image/jpeg");
  assert.equal(result.buffer.subarray(0, 3).toString("hex"), "ffd8ff");
});

test("conteúdo que não corresponde ao MIME é rejeitado", async () => {
  assert.ok(photos, "serviço de foto deve existir");
  if (!photos) return;
  await assert.rejects(() => photos.normalizeProfilePhoto(onePixelPng, "image/jpeg"));
});

test("conteúdo extra após o fim da imagem é rejeitado", async () => {
  assert.ok(photos, "serviço de foto deve existir");
  if (!photos) return;
  const polyglot = Buffer.concat([onePixelPng, Buffer.from("<html>payload</html>")]);
  await assert.rejects(() => photos.normalizeProfilePhoto(polyglot, "image/png"));
});

test("imagem inválida e chave de arquivo não opaca são rejeitadas", async () => {
  assert.ok(photos, "serviço de foto deve existir");
  if (!photos) return;
  await assert.rejects(() => photos.normalizeProfilePhoto(Buffer.from("nao e imagem"), "image/png"));
  assert.equal(photos.isPhotoKey("../private"), false);
  assert.equal(photos.isPhotoKey("00000000-0000-4000-8000-000000000000"), true);
});

test("tamanho acima do limite é rejeitado antes de decodificar", async () => {
  assert.ok(photos, "serviço de foto deve existir");
  if (!photos) return;
  const oversized = Buffer.alloc(photos.MAX_PROFILE_PHOTO_BYTES + 1);
  await assert.rejects(() => photos.normalizeProfilePhoto(oversized, "image/png"));
});

test("armazenamento configurado dentro de public é rejeitado", () => {
  assert.ok(photos, "serviço de foto deve existir");
  if (!photos) return;
  const previous = process.env.PHOTO_STORAGE_DIR;
  process.env.PHOTO_STORAGE_DIR = join(process.cwd(), "public", "profile-photos");
  try {
    assert.throws(() => photos.profilePhotoDirectory());
  } finally {
    if (previous === undefined) delete process.env.PHOTO_STORAGE_DIR;
    else process.env.PHOTO_STORAGE_DIR = previous;
  }
});
