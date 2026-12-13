import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path: string) => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("release build is standalone and does not reuse preview or QA output", () => {
  const config = read("next.config.mjs");
  const builder = read("scripts/build-release.mjs");
  assert.match(config, /output:\s*["']standalone["']/);
  assert.match(config, /FREELIMEIRA_RELEASE_BUILD[\s\S]*?\.next-release/);
  assert.match(builder, /FREELIMEIRA_RELEASE_BUILD:\s*["']1["']/);
  assert.match(builder, /PUBLIC_SITE_URL:\s*["']['"]/);
  assert.match(builder, /DEMO_MODE:\s*["']false["']/);
  assert.match(builder, /WEB_PUSH_ENABLED:\s*["']false["']/);
  assert.match(builder, /NEXT_PUBLIC_GOOGLE_MAPS_API_KEY:\s*["']['"]/);
});

test("Linux package allowlist excludes local secrets, demo routes, fixtures and QA scripts", () => {
  const packager = read("scripts/package-linux.mjs");
  assert.match(packager, /fileAllowlist/);
  assert.match(packager, /src\/app\/dev/);
  assert.match(packager, /src\/app\/api\/demo/);
  assert.match(packager, /client_secret_/);
  assert.match(packager, /fixture/);
  assert.match(packager, /packageJson\.scripts\s*=\s*\{/);
  assert.match(packager, /"db:migrate"/);
  assert.doesNotMatch(packager, /"db:seed"/);
});

test("Compose binds the app to loopback and keeps data durable with integrations disabled", () => {
  const compose = read("deploy/linux/compose.yml");
  const dbBlock = compose.split("\n  migrate:")[0];
  assert.match(compose, /127\.0\.0\.1:3000:3000/);
  assert.doesNotMatch(dbBlock, /ports:/);
  assert.match(compose, /\/postgres:\/var\/lib\/postgresql\/data/);
  assert.match(compose, /\/photos:\/var\/lib\/freelimeira\/photos/);
  assert.match(compose, /PUBLIC_SITE_URL:\s*["']['"]/);
  assert.match(compose, /DEMO_MODE:\s*["']false["']/);
  assert.match(compose, /WEB_PUSH_ENABLED:\s*["']false["']/);
  assert.match(compose, /NEXT_PUBLIC_GOOGLE_MAPS_API_KEY:\s*["']['"]/);
  assert.match(compose, /condition: service_healthy/);
  assert.match(compose, /api\/health/);
});

test("migrations include the schema and backups pause writes for a consistent DB/photo snapshot", () => {
  const dockerfile = read("Dockerfile");
  const backup = read("deploy/linux/backup.sh");
  const restore = read("deploy/linux/restore-verify.sh");
  assert.match(dockerfile, /FROM dependencies AS migrator[\s\S]*?COPY src\/db\/schema\.ts \.\/src\/db\/schema\.ts/);
  assert.match(backup, /current-release/);
  assert.match(backup, /ps --status running --quiet app/);
  assert.match(backup, /stop --timeout 60 app/);
  assert.match(backup, /start --wait app/);
  assert.match(backup, /pg_dump[\s\S]*?cp -a/);
  assert.match(restore, /current-release/);
  assert.match(restore, /freelimeira_restore_/);
});

test("health endpoint reveals only a generic state and is not cacheable", () => {
  const route = read("src/app/api/health/route.ts");
  assert.match(route, /select 1/i);
  assert.match(route, /status: "ok"/);
  assert.match(route, /status: "unavailable"/);
  assert.match(route, /Cache-Control.*no-store/);
  assert.doesNotMatch(route, /error\.message|DATABASE_URL|password|endpoint/i);
});

test("pacote Linux sai com LF mesmo quando o checkout no Windows tem CRLF", () => {
  const packager = read("scripts/package-linux.mjs");
  const attributes = read(".gitattributes");
  assert.match(attributes, /^\* text=auto eol=lf$/m);
  assert.match(attributes, /^\*\.jpg binary$/m);
  assert.match(packager, /function isTextPath/);
  assert.match(packager, /"\.service", "\.example"/);
  assert.match(packager, /Carriage returns remain in text files/);
});
