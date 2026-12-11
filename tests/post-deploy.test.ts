import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { IncomingMessage, ServerResponse } from "node:http";
import { once } from "node:events";
import test from "node:test";
import { verify, request } from "../deploy/linux/native/post-deploy-check.mjs";

const flags = { "x-robots-tag": "noindex, nofollow" };
const approved = { CF_ACCESS_CLIENT_ID: "synthetic-client", CF_ACCESS_CLIENT_SECRET: "synthetic-client-secret" };

function fixture(req: IncomingMessage, res: ServerResponse) {
  const url = new URL(req.url ?? "/", `http://${req.headers.host}`);
  const host = url.hostname;
  const respond = (status: number, body = "", headers = {}) => res.writeHead(status, headers).end(body);
  if (req.method !== "GET") return respond(405);
  if (host.startsWith("www.")) {
    if (url.pathname.startsWith("/api/auth/")) return respond(421);
    return respond(308, "", { location: `https://novomec.com.br${req.url}` });
  }
  if (host === "novomec.com.br" && req.headers["x-fixture-scheme"] === "http") {
    return respond(301, "", { location: `https://novomec.com.br${req.url}` });
  }
  if (host.startsWith("qa-") && req.headers["cf-access-client-secret"] !== approved.CF_ACCESS_CLIENT_SECRET) {
    if (req.headers["x-fixture-anonymous"] === "leak") return respond(200, "synthetic-client-secret");
    return respond(302, "", { location: "https://fictional.cloudflareaccess.com/cdn-cgi/access/login/qa-novomec" });
  }
  switch (url.pathname) {
    case "/": return respond(200, '<meta name="robots" content="noindex, nofollow"><title>Freela Limeira</title>', flags);
    case "/api/health": return respond(200, '{"status":"ok"}', { ...flags, "cache-control": "no-store" });
    case "/robots.txt": return respond(200, "User-Agent: *\r\nDisallow: /\r\n");
    case "/sitemap.xml": return respond(200, '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"></urlset>');
    case "/conta": return respond(307, "", { location: "/entrar" });
    case "/entrar": return respond(200, "O acesso com Google ainda não está configurado neste ambiente.");
    case "/api/auth/providers": return respond(200, req.headers["x-fixture-auth"] === "on" ? '{"google":{}}' : "{}");
    case "/api/auth/csrf": return respond(200, '{"csrfToken":"synthetic-csrf"}', {
      "set-cookie": `__Host-authjs.csrf-token=synthetic-csrf; Path=/; Secure; HttpOnly; SameSite=Lax${req.headers["x-fixture-auth"] === "on" ? "; Domain=novomec.com.br" : ""}`,
    });
    default: return respond(404);
  }
}

test("post-deploy edge checks use only GET and treat Access, OAuth and redirects independently", async () => {
  const server = createServer(fixture);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const address = server.address();
    assert.ok(address && typeof address !== "string");
    const calls: Array<{ url: string; authorized: boolean }> = [];
    const messages: string[] = [];
    const send = (url: string, headers?: Record<string, string>) => {
      calls.push({ url, authorized: Boolean(headers?.["CF-Access-Client-Secret"]) });
      const parsed = new URL(url);
      return request(`http://127.0.0.1:${address.port}${parsed.pathname}${parsed.search}`, {
        ...headers, Host: parsed.host, "X-Fixture-Scheme": parsed.protocol.slice(0, -1),
      });
    };
    const log = (line: string) => messages.push(line);

    await assert.rejects(verify("canonical-edge", undefined, undefined, send, log), /corte-autorizado/);
    assert.equal(calls.length, 0);
    assert.deepEqual(await verify("qa-edge", undefined, undefined, send, log, {
      CF_ACCESS_CLIENT_ID: undefined, CF_ACCESS_CLIENT_SECRET: undefined,
    }), { passed: 4, failed: 0, pending: true });
    assert.ok(calls.every((call) => !call.authorized));
    calls.length = 0;
    assert.deepEqual(await verify("qa-edge", undefined, undefined, send, log, approved), { passed: 13, failed: 0 });
    assert.ok(calls.slice(0, 4).every((call) => !call.authorized));
    assert.ok(calls.slice(4).every((call) => call.authorized && call.url.startsWith("https://qa-novomec.novomec.com.br/")));

    const leaked = await verify("qa-edge", undefined, undefined, (url, headers) =>
      send(url, { ...headers, "X-Fixture-Anonymous": "leak" }), log, approved);
    assert.deepEqual(leaked, { passed: 0, failed: 4 });
    assert.ok(calls.slice(-4).every((call) => !call.authorized));

    assert.deepEqual(await verify("canonical-edge", "--corte-autorizado", undefined, send, log), { passed: 12, failed: 0 });
    const broken = await verify("canonical-edge", "--corte-autorizado", undefined,
      (url, headers) => send(url, { ...headers, "X-Fixture-Auth": "on" }), log);
    assert.deepEqual(broken, { passed: 10, failed: 2 });
    assert.ok(messages.some((line) => /CSRF.*atributo Domain/i.test(line)));
    assert.doesNotMatch(messages.join("\n"), /synthetic-client-secret|synthetic-csrf/);
  } finally {
    server.close();
    await once(server, "close");
  }
});

test("HTTPS preview requires opt-in, the exact redirect and both 421 responses", async () => {
  const origin = "https://qa-novomec.novomec.com.br";
  const csrf = "/api/auth/csrf";
  let location = origin + "/entrar";
  let csrfStatus = 421;
  const paths: string[] = [];
  const logs: string[] = [];
  const server = createServer((req, res) => {
    if (req.method !== "GET") return res.writeHead(405).end();
    if (req.url === "/entrar") return res.writeHead(307, { Location: location }).end();
    if (req.url === "/api/auth/providers") return res.writeHead(421).end();
    if (req.url === csrf) return res.writeHead(csrfStatus).end();
    fixture(req, res);
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const address = server.address();
    assert.ok(address && typeof address !== "string");
    const send = (url: string, headers?: Record<string, string>) => {
      const target = new URL(url);
      assert.equal(target.origin, "http://127.0.0.1:3181");
      paths.push(target.pathname);
      return request(`http://127.0.0.1:${address.port}${target.pathname}`, headers);
    };
    const log = (line: string) => logs.push(line);
    for (const invalid of [undefined, "http://127.0.0.1:3181", origin + "/entrar", origin + "?", "https://token@qa-novomec.novomec.com.br"]) {
      await assert.rejects(verify("preview", "https", invalid, send, log), /origem HTTPS/);
    }
    assert.equal(paths.length, 0);
    assert.deepEqual(await verify("preview", "https", origin, send, log), { passed: 9, failed: 0 });
    assert.deepEqual(paths.slice(-3), ["/entrar", "/api/auth/providers", csrf]);

    location = "https://wrong.invalid/entrar?code=synthetic-secret";
    assert.deepEqual(await verify("preview", "https", origin, send, log), { passed: 8, failed: 1 });
    assert.doesNotMatch(logs.join("\n"), /synthetic-secret|wrong\.invalid/);

    location = origin + "/entrar";
    csrfStatus = 404;
    assert.deepEqual(await verify("preview", "https", origin, send, log), { passed: 8, failed: 1 });
    csrfStatus = 421;
    assert.deepEqual(await verify("preview", "3181", undefined, send, log), { passed: 6, failed: 3 });
  } finally {
    server.close();
    await once(server, "close");
  }
});

test("split loopback preview only probes 3181 and requires the exact 3180 redirect", async () => {
  const expected = "http://127.0.0.1:3180/entrar";
  let location = expected;
  const paths: string[] = [];
  const server = createServer((req, res) => {
    if (req.url === "/entrar") return res.writeHead(307, { Location: location }).end();
    if (req.url?.startsWith("/api/auth/")) return res.writeHead(421).end();
    fixture(req, res);
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    const address = server.address();
    assert.ok(address && typeof address !== "string");
    const send = (url: string, headers?: Record<string, string>) => {
      const target = new URL(url);
      paths.push(url);
      assert.equal(target.origin, "http://127.0.0.1:3181");
      assert.equal(headers, undefined);
      return request(`http://127.0.0.1:${address.port}${target.pathname}`);
    };
    const log = () => {};
    await assert.rejects(verify("preview", "loopback-split", "3182", send, log), /Uso:/);
    assert.equal(paths.length, 0);
    assert.deepEqual(await verify("preview", "loopback-split", undefined, send, log), { passed: 9, failed: 0 });
    assert.deepEqual(paths.slice(-3), ["/entrar", "/api/auth/providers", "/api/auth/csrf"].map(path => "http://127.0.0.1:3181" + path));
    for (const wrong of ["http://127.0.0.1:3181/entrar", "https://127.0.0.1:3180/entrar", expected + "?extra=1"]) {
      location = wrong;
      assert.deepEqual(await verify("preview", "loopback-split", undefined, send, log), { passed: 8, failed: 1 });
    }
  } finally {
    server.close();
    await once(server, "close");
  }
});
