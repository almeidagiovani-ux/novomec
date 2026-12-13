import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { buildRobotsDocument, buildSitemapEntries, getPublicSiteOrigin, isVacancyIndexable } from "../src/domain/seo-policy.ts";

const appFile = (path: string) => readFileSync(new URL(`../src/app/${path}`, import.meta.url), "utf8");

test("public indexing requires an explicit production HTTPS origin", () => {
  assert.equal(getPublicSiteOrigin(undefined, "production"), null);
  assert.equal(getPublicSiteOrigin("http://public.example.org", "production"), null);
  assert.equal(getPublicSiteOrigin("https://localhost:3000", "production"), null);
  assert.equal(getPublicSiteOrigin("https://preview.test", "production"), null);
  assert.equal(getPublicSiteOrigin("https://preview.invalid", "production"), null);
  assert.equal(getPublicSiteOrigin("https://configured.invalid/path", "production"), null);
  assert.equal(getPublicSiteOrigin("https://configured.invalid", "development"), null);
});

test("without a public origin robots blocks crawling and sitemap contains no local URLs", () => {
  assert.deepEqual(buildRobotsDocument(null), { rules: { userAgent: "*", disallow: "/" } });
  assert.deepEqual(buildSitemapEntries(null), []);
});

test("a configured production sitemap contains only the public home, never demo fixtures", () => {
  const originFixture = "https://seo-check.invalid";
  assert.deepEqual(buildSitemapEntries(originFixture), [
    { url: `${originFixture}/`, priority: 1, changeFrequency: "weekly" },
  ]);
  assert.equal(isVacancyIndexable(originFixture, true), false);
  assert.equal(isVacancyIndexable(originFixture, false), true);
  assert.match(JSON.stringify(buildRobotsDocument(originFixture)), /\/api\//);
  assert.match(JSON.stringify(buildRobotsDocument(originFixture)), /\/dev\//);
});

test("account, demo and utility routes explicitly carry noindex metadata", () => {
  const modules = [
    "conta/layout.tsx",
    "conversas/layout.tsx",
    "dev/layout.tsx",
    "vagas/minhas/layout.tsx",
    "avisos/page.tsx",
    "compromissos/page.tsx",
    "entrar/page.tsx",
    "profissionais/page.tsx",
    "vagas/mapa/page.tsx",
    "vagas/interesses/page.tsx",
    "vagas/nova/page.tsx",
  ];
  for (const path of modules) {
    assert.match(appFile(path), /privatePageMetadata/);
  }
  assert.match(appFile("vagas/page.tsx"), /publicListingMetadata/);
  assert.match(appFile("vagas/[id]/page.tsx"), /isVacancyIndexable\(origin, vacancy\?\.demo \?\? true\)/);
});

test("landing metadata describes the current preview without inventing a canonical domain", () => {
  const layout = appFile("layout.tsx");
  assert.match(layout, /PUBLIC_SITE_URL/);
  assert.match(layout, /metadataBase: publicSiteOrigin \? new URL\(publicSiteOrigin\) : undefined/);
  assert.match(layout, /openGraph:/);
  assert.match(layout, /twitter:/);
  assert.match(layout, /avaliações após o turno/);
  assert.doesNotMatch(layout, /garanti[ar].*pagamento|processa pagamentos/i);
  assert.doesNotMatch(layout, /metadataBase:\s*new URL\("https?:/);
});
