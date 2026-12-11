import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const iconDirectory = path.resolve("public/icons");
const source = await readFile(path.join(iconDirectory, "pwa-source.svg"));
await mkdir(iconDirectory, { recursive: true });

for (const [size, filename] of [
  [192, "pwa-192.png"],
  [512, "pwa-512.png"],
  [180, "apple-touch-icon.png"],
]) {
  await sharp(source).resize(size, size).png({ compressionLevel: 9 }).toFile(path.join(iconDirectory, filename));
}

process.stdout.write("Ícones PWA gerados: 192×192, 512×512 e Apple touch 180×180.\n");
