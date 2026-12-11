import assert from "node:assert/strict";

const origin = process.env.VERIFY_ORIGIN ?? "http://127.0.0.1:3000";
const base = new URL(origin);
assert.equal(base.protocol, "http:");
assert.ok(["127.0.0.1", "localhost"].includes(base.hostname), "SEO verification is restricted to loopback");
const healthResponse = await fetch(new URL("/api/health", base), { redirect: "manual" });
assert.ok([200, 503].includes(healthResponse.status), "health endpoint reports database availability without exposing details");
const databaseReady = healthResponse.status === 200;

const homeResponse = await fetch(base, { redirect: "manual" });
assert.equal(homeResponse.status, 200, "landing responds locally");
const home = await homeResponse.text();
assert.match(home, /<title>Freela Limeira \| Diárias e vagas em Limeira e região<\/title>/);
assert.match(home, /<meta name="description" content="Prévia da Freela Limeira: perfis e vagas locais, conversas por aceite e compromissos bilaterais\. Pagamentos e avaliações ainda não estão disponíveis\./);
assert.match(home, /<meta name="robots" content="noindex, nofollow"/);
assert.match(home, /compromisso só se confirma após seleção e aceite dos dois lados/);
assert.match(home, /Pagamentos, avaliações e histórico de comparecimento não estão disponíveis/);
assert.doesNotMatch(home, /ainda não intermedeia conversa nem seleção/i);

const robotsResponse = await fetch(new URL("/robots.txt", base), { redirect: "manual" });
assert.equal(robotsResponse.status, 200);
const robots = await robotsResponse.text();
assert.match(robots, /User-agent:\s*\*/i);
assert.match(robots, /Disallow:\s*\//i, "unconfigured local preview blocks crawlers");
assert.doesNotMatch(robots, /Sitemap:\s*https?:/i, "no production origin is invented");

const sitemapResponse = await fetch(new URL("/sitemap.xml", base), { redirect: "manual" });
assert.equal(sitemapResponse.status, 200);
const sitemap = await sitemapResponse.text();
assert.match(sitemap, /<urlset/);
assert.doesNotMatch(sitemap, /<loc>/, "without an explicitly configured public site URL, no URLs enter the sitemap");
assert.doesNotMatch(sitemap, /fixture|demo|local/i);

for (const pathname of ["/conta", "/avisos", "/compromissos", "/conversas", "/profissionais", "/vagas/nova", "/vagas/interesses", "/vagas/minhas", "/vagas/mapa"]) {
  if (pathname === "/vagas/mapa" && !databaseReady) {
    console.log("NOT CHECKED /vagas/mapa: the health endpoint reports the database is unavailable; route rendering needs PostgreSQL.");
    continue;
  }
  const response = await fetch(new URL(pathname, base), { redirect: "manual" });
  assert.ok([200, 307, 308].includes(response.status), `${pathname} responds or protects the route`);
  if (["/conta", "/avisos", "/compromissos", "/conversas", "/profissionais", "/vagas/nova", "/vagas/interesses", "/vagas/minhas"].includes(pathname)) {
    assert.equal(response.status, 307, `${pathname} remains protected for a visitor`);
    assert.equal(response.headers.get("location"), "/entrar");
  }
}

console.log("SEO local validado por HTTP: copy honesta, prévia noindex, robots bloqueando crawlers sem origem pública, sitemap sem URLs locais/fixture e rotas privadas protegidas. Nenhum navegador foi iniciado.");
