import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import sharp from "sharp";

export const MAX_PROFILE_PHOTO_BYTES = 2_000_000;
const formats: Record<string, string> = {
  "image/jpeg": "jpeg",
  "image/png": "png",
  "image/webp": "webp",
};
const pngEnd = Buffer.from("0000000049454e44ae426082", "hex");

function hasStrictFileEnd(input: Buffer, mimeType: string) {
  if (mimeType === "image/jpeg") return input.length >= 4 && input.subarray(-2).equals(Buffer.from([0xff, 0xd9]));
  if (mimeType === "image/png") return input.length >= pngEnd.length && input.subarray(-pngEnd.length).equals(pngEnd);
  if (mimeType === "image/webp") return input.length >= 12 && input.toString("ascii", 0, 4) === "RIFF" && input.readUInt32LE(4) + 8 === input.length;
  return false;
}

export function isPhotoKey(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

export async function normalizeProfilePhoto(input: Buffer, mimeType: string) {
  const format = formats[mimeType];
  if (!format || input.length === 0 || input.length > MAX_PROFILE_PHOTO_BYTES || !hasStrictFileEnd(input, mimeType)) {
    throw new Error("Formato ou tamanho de foto inválido.");
  }
  const image = sharp(input, { failOn: "error", limitInputPixels: 25_000_000 });
  const metadata = await image.metadata();
  if (metadata.format !== format || !metadata.width || !metadata.height || metadata.width > 8000 || metadata.height > 8000) {
    throw new Error("O conteúdo não corresponde a uma imagem permitida.");
  }
  const result = await image.rotate().resize({ width: 512, height: 512, fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 84, mozjpeg: true }).toBuffer();
  return { buffer: result, mimeType: "image/jpeg" as const };
}

export function profilePhotoDirectory() {
  const configured = process.env.PHOTO_STORAGE_DIR;
  const root = resolve(configured || join(process.env.LOCALAPPDATA || homedir(), "Novomec", "photos"));
  const publicRoot = resolve(process.cwd(), "public");
  const relativeToPublic = relative(publicRoot, root);
  if (relativeToPublic === "" || (!relativeToPublic.startsWith(`..${sep}`) && relativeToPublic !== ".." && !isAbsolute(relativeToPublic))) {
    throw new Error("PHOTO_STORAGE_DIR precisa ficar fora da pasta pública.");
  }
  return root;
}

export async function writeProfilePhoto(key: string, image: Buffer) {
  if (!isPhotoKey(key)) throw new Error("Chave de foto inválida.");
  const directory = profilePhotoDirectory();
  await mkdir(directory, { recursive: true });
  const path = join(directory, `${key}.jpg`);
  await writeFile(path, image, { flag: "wx", mode: 0o600 });
  return path;
}

export async function readProfilePhoto(key: string) {
  if (!isPhotoKey(key)) throw new Error("Chave de foto inválida.");
  return readFile(join(profilePhotoDirectory(), `${key}.jpg`));
}

export async function removeProfilePhoto(key: string) {
  if (!isPhotoKey(key)) return;
  try {
    await unlink(join(profilePhotoDirectory(), `${key}.jpg`));
  } catch (error) {
    if (!(error instanceof Error && "code" in error && error.code === "ENOENT")) throw error;
  }
}
