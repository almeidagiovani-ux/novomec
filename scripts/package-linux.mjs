import { spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { copyFile, lstat, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, join, resolve, sep } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";

const textExtensions = new Set([".sh", ".service", ".example", ".py", ".yml", ".yaml", ".md", ".json", ".ts", ".tsx", ".js", ".mjs", ".cjs", ".css", ".sql", ".conf", ".txt", ".html", ".webmanifest", ".svg"]);
/** Arquivos de texto do pacote, por extensão ou nome conhecido. */
function isTextPath(path) {
  const name = path.split("/").pop() ?? "";
  if (name === "Dockerfile" || name === ".dockerignore") return true;
  const dot = name.lastIndexOf(".");
  return dot > 0 && textExtensions.has(name.slice(dot).toLowerCase());
}

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const outputIndex = process.argv.indexOf("--out");
const requestedOutput = outputIndex >= 0 ? process.argv[outputIndex + 1] : null;
if (outputIndex >= 0 && (!requestedOutput || requestedOutput.startsWith("--"))) {
  throw new Error("Use --out followed by a new .tar.gz path.");
}

const suffix = `${new Date().toISOString().replaceAll(/[:.]/g, "-")}-${randomBytes(4).toString("hex")}`;
const archivePath = resolve(requestedOutput ?? join(tmpdir(), `freelimeira-linux-${suffix}.tar.gz`));
const staging = await mkdtemp(join(tmpdir(), "freelimeira-linux-package-"));

const fileAllowlist = [
  ".dockerignore",
  "Dockerfile",
  "package.json",
  "package-lock.json",
  "next.config.mjs",
  "drizzle.config.ts",
  "tsconfig.json",
  "postcss.config.mjs",
  "scripts/build-release.mjs",
];
const directoryAllowlist = ["src", "public", "drizzle", "deploy/linux"];
const deniedPath = /(^|\/)(?:\.env(?:\..*)?|node_modules|\.next(?:-[^/]*)?|__pycache__|[^/]*\.pyc|tests?|fixtures?|__fixtures__|client_secret_[^/]*\.json)(?:\/|$)/i;

function normalized(value) {
  return value.split(sep).join("/");
}

function mustExclude(relativePath) {
  const path = normalized(relativePath);
  return deniedPath.test(path) ||
    path === "src/app/dev" || path.startsWith("src/app/dev/") ||
    path === "src/app/api/demo" || path.startsWith("src/app/api/demo/") ||
    path === "public/freela-demo-worker.png" ||
    /(^|\/)(?:seed|fixture|verify)[^/]*\.(?:[cm]?js|[jt]sx?)$/i.test(path);
}

async function copyAllowedFile(relativePath) {
  const source = join(root, relativePath);
  const destination = join(staging, relativePath);
  const info = await lstat(source);
  if (info.isSymbolicLink() || !info.isFile()) throw new Error(`Expected a regular allowlisted file: ${relativePath}`);
  await mkdir(dirname(destination), { recursive: true });
  await copyFile(source, destination);
}

async function copyAllowedTree(relativePath) {
  const sourceDirectory = join(root, relativePath);
  const destinationDirectory = join(staging, relativePath);
  const info = await lstat(sourceDirectory);
  if (info.isSymbolicLink() || !info.isDirectory()) throw new Error(`Expected an allowlisted directory: ${relativePath}`);
  await mkdir(destinationDirectory, { recursive: true });

  async function walk(currentSource, currentRelative) {
    for (const entry of (await readdir(currentSource, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
      const childRelative = normalized(join(currentRelative, entry.name));
      if (mustExclude(childRelative)) continue;
      if (entry.isSymbolicLink()) throw new Error(`Refusing symlink in release source: ${childRelative}`);
      const sourcePath = join(currentSource, entry.name);
      const targetPath = join(staging, childRelative);
      if (entry.isDirectory()) {
        await mkdir(targetPath, { recursive: true });
        await walk(sourcePath, childRelative);
      } else if (entry.isFile()) {
        await mkdir(dirname(targetPath), { recursive: true });
        await copyFile(sourcePath, targetPath);
      }
    }
  }

  await walk(sourceDirectory, relativePath);
}

try {
  for (const file of fileAllowlist) await copyAllowedFile(file);
  for (const directory of directoryAllowlist) await copyAllowedTree(directory);

  const packageJsonPath = join(staging, "package.json");
  const packageJson = JSON.parse(await readFile(packageJsonPath, "utf8"));
  packageJson.scripts = {
    "build:release": "node scripts/build-release.mjs",
    "db:migrate": "drizzle-kit migrate",
  };
  await writeFile(packageJsonPath, `${JSON.stringify(packageJson, null, 2)}\n`);

  const files = [];
  async function collect(directory, prefix = "") {
    for (const entry of (await readdir(directory, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
      const child = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) await collect(join(directory, entry.name), child);
      else if (entry.isFile()) files.push(child);
    }
  }
  await collect(staging);

  const rejected = files.filter((path) => mustExclude(path));
  if (rejected.length) throw new Error(`Release allowlist check rejected paths: ${rejected.join(", ")}`);
  for (const required of ["Dockerfile", "package-lock.json", "src/app", "public/sw.js", "drizzle", "deploy/linux/compose.yml", "deploy/linux/RUNBOOK.md"]) {
    if (required.endsWith("/")) continue;
    const requiredFile = join(staging, required);
    try { await lstat(requiredFile); } catch { throw new Error(`Release package is missing required path: ${required}`); }
  }
  if (files.some((path) => path.startsWith("src/app/dev/") || path.startsWith("src/app/api/demo/"))) {
    throw new Error("Development demo routes must not enter the Linux package.");
  }

  // Quebras de linha do Windows quebram scripts e a comparação da unidade systemd no servidor.
  // Normalizamos CRLF para LF nos arquivos de texto antes do manifesto (o repositório guarda LF).
  let normalized = 0;
  for (const path of files) {
    if (!isTextPath(path)) continue;
    const contents = await readFile(join(staging, path));
    if (!contents.includes(13)) continue;
    const text = contents.toString("utf8");
    if (Buffer.from(text, "utf8").compare(contents) !== 0) throw new Error(`Text file is not valid UTF-8: ${path}`);
    await writeFile(join(staging, path), text.replace(/\r\n/g, "\n"));
    normalized += 1;
  }
  const crlfLeft = [];
  for (const path of files.filter(isTextPath)) {
    if ((await readFile(join(staging, path))).includes(13)) crlfLeft.push(path);
  }
  if (crlfLeft.length) throw new Error(`Carriage returns remain in text files: ${crlfLeft.join(", ")}`);
  if (normalized) console.log(`Normalized CRLF to LF in ${normalized} text file(s).`);

  const manifest = [];
  for (const path of files) {
    const contents = await readFile(join(staging, path));
    const digest = createHash("sha256").update(contents).digest("hex");
    manifest.push(`${digest}  ${path}`);
  }
  await writeFile(join(staging, "SOURCE-MANIFEST.sha256"), `${manifest.join("\n")}\n`);

  try {
    await lstat(archivePath);
    throw new Error("Output already exists; choose a new archive path.");
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
  }
  await mkdir(dirname(archivePath), { recursive: true });
  const tar = spawnSync("tar", ["-czf", archivePath, "-C", staging, "."], { encoding: "utf8", windowsHide: true });
  if (tar.error) throw new Error(`Could not run tar: ${tar.error.message}`);
  if (tar.status !== 0) throw new Error(`tar failed with status ${tar.status}: ${tar.stderr.trim()}`);

  const listing = spawnSync("tar", ["-tzf", archivePath], { encoding: "utf8", windowsHide: true });
  if (listing.error || listing.status !== 0) throw new Error(`Could not inspect release archive: ${listing.error?.message ?? listing.stderr.trim()}`);
  const archiveMembers = listing.stdout.split(/\r?\n/).map((line) => line.replace(/^\.\//, "").replace(/\/$/, "")).filter(Boolean);
  const unsafeMembers = archiveMembers.filter((path) => path === ".." || path.startsWith("../") || isAbsolute(path) || mustExclude(path));
  if (unsafeMembers.length) throw new Error(`Archive contains forbidden paths: ${unsafeMembers.join(", ")}`);

  const archiveContents = await readFile(archivePath);
  const archiveHash = createHash("sha256").update(archiveContents).digest("hex");
  console.log(`Linux source archive: ${archivePath}`);
  console.log(`SHA-256: ${archiveHash}`);
  console.log(`Allowlisted files: ${files.length + 1} (including source manifest)`);
  console.log("Excluded: env files, client secrets, build/cache directories, demo routes/assets, seeds, fixtures, tests, verification scripts.");
} finally {
  await rm(staging, { recursive: true, force: true });
}
