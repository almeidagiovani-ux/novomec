import { spawn } from "node:child_process";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const nextCli = resolve(root, "node_modules/next/dist/bin/next");
const env = {};

for (const key of ["PATH", "SystemRoot", "WINDIR", "TEMP", "TMP", "PATHEXT", "ComSpec"]) {
  if (process.env[key]) env[key] = process.env[key];
}

Object.assign(env, {
  NODE_ENV: "production",
  FREELIMEIRA_RELEASE_BUILD: "1",
  NEXT_TELEMETRY_DISABLED: "1",
  DATABASE_URL: "postgres://build:build@127.0.0.1:1/freelimeira_build_only",
  AUTH_SECRET: "release-build-only-placeholder-not-a-runtime-secret",
  NEXTAUTH_SECRET: "release-build-only-placeholder-not-a-runtime-secret",
  AUTH_GOOGLE_ID: "release-build-only-placeholder-client",
  AUTH_GOOGLE_SECRET: "release-build-only-placeholder-secret",
  CONTACT_PHONE_ENCRYPTION_KEY: "release-build-only-placeholder-phone-key",
  PHONE_CONSENT_TEST_MODE: "false",
  AUTH_URL: "http://127.0.0.1:3000",
  NEXTAUTH_URL: "http://127.0.0.1:3000",
  PUBLIC_SITE_URL: "",
  PHOTO_STORAGE_DIR: join(tmpdir(), "freelimeira-release-build-photos"),
  NEXT_PUBLIC_GOOGLE_MAPS_API_KEY: "",
  NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID: "",
  WEB_PUSH_ENABLED: "false",
  WEB_PUSH_PUBLIC_KEY: "",
  WEB_PUSH_PRIVATE_KEY: "",
  WEB_PUSH_SUBJECT: "",
  WEB_PUSH_SUBSCRIPTION_ENCRYPTION_KEY: "",
  DEMO_MODE: "false",
});

const child = spawn(process.execPath, [nextCli, "build"], {
  cwd: root,
  env,
  stdio: "inherit",
  windowsHide: true,
});

child.once("error", (error) => {
  console.error(`Release build could not start: ${error.message}`);
  process.exitCode = 1;
});

child.once("exit", (code, signal) => {
  if (signal) console.error(`Release build stopped by signal ${signal}.`);
  process.exitCode = code ?? 1;
});
