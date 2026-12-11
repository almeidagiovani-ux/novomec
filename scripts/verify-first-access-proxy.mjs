import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { mkdir, mkdtemp, readFile, unlink, writeFile } from "node:fs/promises";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const [releaseArg, nginxArg, opensslArg] = process.argv.slice(2);
assert.ok(releaseArg && nginxArg && opensslArg, "Uso: node scripts/verify-first-access-proxy.mjs RELEASE NGINX OPENSSL");
const release = resolve(releaseArg);
const nginx = resolve(nginxArg);
const openssl = resolve(opensslArg);
const server = join(release, ".next-release", "standalone", "server.js");
const canonical = "novomec.com.br";
const alias = "www.novomec.com.br";
const httpPort = 8087;
const tlsPort = 8443;
const appPort = 3182;
const out = await mkdtemp(join(tmpdir(), "freelimeira-ingress-evidence-"));
console.log("Evidência:", out);
const normalize = (path) => path.replaceAll("\\", "/");
const config = join(out, "nginx.conf");
const site = join(out, "freelimeira.conf");
const key = join(out, "test.key");
const certificate = join(out, "test.pem");
const nginxArgs = ["-p", normalize(out) + "/", "-c", normalize(config), "-e", normalize(join(out, "nginx-control.log"))];
const checks = [];

async function free(port) {
  const listener = net.createServer();
  listener.listen(port, "127.0.0.1");
  await once(listener, "listening");
  await new Promise((done, reject) => listener.close((error) => error ? reject(error) : done()));
}

await Promise.all([httpPort, tlsPort, appPort].map(free));
await Promise.all(["logs", "temp"].map((name) => mkdir(join(out, name))));
execFileSync(openssl, ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-sha256", "-days", "1",
  "-subj", "/CN=novomec.com.br", "-addext", "subjectAltName=DNS:novomec.com.br,DNS:www.novomec.com.br",
  "-keyout", key, "-out", certificate], { cwd: out, stdio: "pipe", windowsHide: true });
const ca = await readFile(certificate);
const template = await readFile(join(release, "deploy/linux/native/nginx-public.conf.example"), "utf8");
const adapted = template
  .replace("listen 80;", `listen 127.0.0.1:${httpPort};`)
  .replaceAll("listen 443 ssl;", `listen 127.0.0.1:${tlsPort} ssl;`)
  .replaceAll("/APPROVED_CERT_PATH/fullchain.pem", `"${normalize(certificate)}"`)
  .replaceAll("/APPROVED_CERT_PATH/privkey.pem", `"${normalize(key)}"`)
  .replaceAll("/var/log/nginx/", "logs/");
assert.equal((adapted.match(/listen 127\.0\.0\.1:/g) ?? []).length, 3);
await writeFile(site, adapted);
await writeFile(config, `
daemon off;
worker_processes 1;
pid logs/nginx.pid;
error_log logs/site-error.log notice;
events { worker_connections 128; }
http {
    server {
        listen 127.0.0.1:${httpPort} default_server;
        server_name _;
        return 421;
    }
    server {
        listen 127.0.0.1:${tlsPort} ssl default_server;
        server_name _;
        ssl_certificate "${normalize(certificate)}";
        ssl_certificate_key "${normalize(key)}";
        ssl_protocols TLSv1.2 TLSv1.3;
        return 421;
    }
    server {
        listen 127.0.0.1:${httpPort};
        server_name existing.invalid;
        return 200 "vizinho preservado";
    }
    include "${normalize(site)}";
}
`);

const trustedHeaders = `
  import { Server } from 'node:http';
  const emit = Server.prototype.emit;
  Server.prototype.emit = function(event, ...args) {
    const h = args[0]?.headers;
    if (event === 'request' && h?.['x-qa-proxy-probe'] === 'ingress') {
      const names = ['host','x-forwarded-host','x-forwarded-proto','x-forwarded-port','x-forwarded-for','x-real-ip','forwarded'];
      process.stdout.write('PROXY_QA ' + JSON.stringify(Object.fromEntries(names.map(n => [n,h[n] ?? null]))) + '\\n');
    }
    return emit.call(this, event, ...args);
  };
`;
const app = spawn(process.execPath, ["--import", `data:text/javascript,${encodeURIComponent(trustedHeaders)}`, server], {
  cwd: dirname(server),
  env: {
    ...Object.fromEntries(["PATH", "SystemRoot", "WINDIR", "TEMP", "TMP"].flatMap((name) => process.env[name] ? [[name, process.env[name]]] : [])),
    NODE_ENV: "production", HOSTNAME: "127.0.0.1", PORT: String(appPort), AUTH_URL: `https://${canonical}`,
    AUTH_SECRET: "synthetic-ingress-qa-only", AUTH_GOOGLE_ID: "", AUTH_GOOGLE_SECRET: "",
    DATABASE_URL: "postgres://ingress_qa@127.0.0.1:55439/freelimeira_ingress_qa",
    DEMO_MODE: "false", PUBLIC_SITE_URL: "", WEB_PUSH_ENABLED: "false", PHOTO_STORAGE_DIR: out,
  },
  windowsHide: true, stdio: ["ignore", "pipe", "pipe"],
});
const appClosed = once(app, "close");
let appOutput = "";
for (const stream of [app.stdout, app.stderr]) stream.on("data", (data) => { appOutput += data; });
let proxy;
let proxyClosed;
let proxyOutput = "";

function request(path, { host = canonical, tls = true, direct = false, sni = host, headers = {}, body } = {}) {
  return new Promise((done, reject) => {
    const transport = tls ? https : http;
    const req = transport.request({
      hostname: "127.0.0.1", port: direct ? appPort : tls ? tlsPort : httpPort,
      path, headers: { host, ...headers }, method: body ? "POST" : "GET", agent: false,
      ...(tls ? { servername: sni, ca, rejectUnauthorized: true } : {}),
    }, (response) => {
      const chunks = [];
      response.on("data", (chunk) => chunks.push(chunk));
      response.on("end", () => done({
        status: response.statusCode, headers: response.headers, body: Buffer.concat(chunks).toString("utf8"),
        tls: tls ? response.socket?.getProtocol() : undefined,
      }));
      response.on("error", reject);
    });
    req.setTimeout(20000, () => req.destroy(new Error(`Tempo de resposta esgotado: ${path}`)));
    req.on("error", reject);
    req.end(body);
  });
}

function control(...args) {
  const child = spawnSync(nginx, [...nginxArgs, ...args], { cwd: out, windowsHide: true, encoding: "utf8" });
  if (child.error) throw child.error;
  const output = (child.stdout + child.stderr).trim();
  assert.equal(child.status, 0, output);
  checks.push({ nginx: args.join(" "), output });
}

function check(response, status, message) {
  assert.equal(response.status, status, message);
  checks.push({ message, status });
  return response;
}

try {
  for (let attempt = 0; !appOutput.includes("Ready in"); attempt += 1) {
    assert.ok(attempt < 200 && app.exitCode === null, "standalone deve iniciar");
    await delay(100);
  }
  control("-t");
  proxy = spawn(nginx, nginxArgs, { cwd: out, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
  proxyClosed = once(proxy, "close");
  for (const stream of [proxy.stdout, proxy.stderr]) stream.on("data", (data) => { proxyOutput += data; });
  let ready;
  for (let attempt = 0; attempt < 50 && !ready; attempt += 1) {
    assert.equal(proxy.exitCode, null, proxyOutput);
    ready = await request("/", { tls: false, host: "existing.invalid" }).catch(() => null);
    if (!ready) await delay(100);
  }
  assert.ok(ready);
  assert.equal(check(ready, 200, "vhost vizinho antes do ensaio").body, "vizinho preservado");
  check(await request("/api/health", { tls: false, direct: true }), 200, "standalone local pronto");
  const home = check(await request("/"), 200, "home HTTPS canônica");
  assert.match(home.tls ?? "", /^TLSv1\.[23]$/);
  checks.push({ tls: home.tls, validation: "certificado e nome verificados com CA explícita" });
  assert.match(home.headers["x-robots-tag"], /noindex/);
  assert.match(home.body, /name="robots" content="noindex, nofollow"/);
  assert.equal(home.headers["referrer-policy"], "no-referrer");
  const aliasRequest = check(await request("/entrar?origem=teste", { host: alias }), 308, "www redireciona ao canônico");
  assert.equal(aliasRequest.headers.location, `https://${canonical}/entrar?origem=teste`);
  assert.equal(check(await request("/vagas", { tls: false }), 308, "HTTP redireciona ao HTTPS").headers.location, `https://${canonical}/vagas`);
  check(await request("/api/auth/callback/google?code=sentinela-qa-www", { host: alias }), 421, "callback no www rejeitado");
  check(await request("/api/auth/callback/google?code=sentinela-qa-http", { tls: false }), 421, "callback sem TLS rejeitado");
  check(await request("/", { host: "unknown.invalid", sni: canonical }), 421, "host desconhecido rejeitado pelo vhost de guarda");
  const health = check(await request("/api/health", { headers: {
    "x-qa-proxy-probe": "ingress", "x-forwarded-host": "spoof.invalid", "x-forwarded-proto": "http",
    "x-forwarded-port": "80", "x-forwarded-for": "192.0.2.4", "x-real-ip": "192.0.2.5",
    forwarded: "host=spoof.invalid;proto=http",
  } }), 200, "health HTTPS pelo proxy");
  assert.deepEqual(JSON.parse(health.body), { status: "ok" });
  assert.match(health.headers["cache-control"], /no-store/);
  const headerLine = appOutput.split(/\r?\n/).find((line) => line.startsWith("PROXY_QA "));
  assert.ok(headerLine);
  const observed = JSON.parse(headerLine.slice("PROXY_QA ".length));
  assert.deepEqual(observed, {
    host: canonical, "x-forwarded-host": canonical, "x-forwarded-proto": "https",
    "x-forwarded-port": "443", "x-forwarded-for": "127.0.0.1", "x-real-ip": "127.0.0.1", forwarded: null,
  });
  checks.push({ message: "cabeçalhos observados no Node após tentativa de sobrescrita", observed });
  assert.match(check(await request("/robots.txt"), 200, "robots servido").body, /Disallow:\s*\//);
  assert.doesNotMatch(check(await request("/sitemap.xml"), 200, "sitemap servido").body, /<loc>/);
  for (const path of ["/dev/demo", "/dev/mapa-fixture", "/api/demo"]) {
    check(await request(path), 404, `${path} bloqueado externamente`);
    check(await request(path, { tls: false, direct: true }), 404, `${path} ausente no build do pacote`);
  }
  const login = check(await request("/entrar"), 200, "tela de login sem configuração Google");
  assert.match(login.body, /O acesso com Google ainda não está configurado neste ambiente/);
  assert.doesNotMatch(login.body, /<button[^>]*>\s*(?:<[^>]*>\s*)*Continuar com Google/);
  assert.deepEqual(JSON.parse(check(await request("/api/auth/providers"), 200, "providers sem Google").body), {});
  const action = login.body.match(/name="(\$ACTION_ID_[^"]+)"/)?.[1];
  assert.ok(action, "formulário da página inclui a ação de entrada");
  const fields = new FormData();
  fields.set(action, "");
  fields.set("mode", "worker");
  const encoded = new Response(fields);
  const body = Buffer.from(await encoded.arrayBuffer());
  const disabled = check(await request("/entrar", { body, headers: {
    origin: `https://${canonical}`, "content-type": encoded.headers.get("content-type"), "content-length": body.length,
  } }), 303, "a ação de login também permanece desabilitada");
  assert.equal(disabled.headers.location, "/entrar?error=GoogleUnavailable");
  assert.equal(disabled.headers["set-cookie"], undefined);
  assert.equal(check(await request("/conta"), 307, "conta protegida").headers.location, "/entrar");
  check(await request("/api/auth/providers", { tls: false, direct: true }), 421, "Auth.js rejeita origem direta sem HTTPS");
  await assert.rejects(request("/", { sni: "unknown.invalid" }), { code: "ERR_TLS_CERT_ALTNAME_INVALID" });
  checks.push({ message: "certificado recusado com nome não coberto" });
  const attempts = [];
  for (let index = 0; index < 22; index += 1) attempts.push((await request("/api/auth/providers")).status);
  assert.ok(attempts.includes(429));
  checks.push({ message: "limite de ingestão no Nginx", rejected: attempts.filter((status) => status === 429).length });
  const log = await readFile(join(out, "logs", "freelimeira-access.log"), "utf8");
  assert.doesNotMatch(log, /sentinela-qa|origem=teste/);
  checks.push({ message: "log de acesso sem query" });

  await writeFile(join(out, "freelimeira-ensaiado.conf"), adapted);
  await writeFile(site, "# include do Freela Limeira desativado no ensaio de rollback\n");
  control("-t");
  control("-s", "reload");
  let removed;
  for (let attempt = 0; attempt < 50 && !removed; attempt += 1) {
    const response = await request("/").catch(() => null);
    if (response?.status === 421) removed = response;
    else await delay(100);
  }
  assert.ok(removed, "rollback deve retirar o vhost do Freela Limeira");
  assert.equal(check(await request("/", { tls: false, host: "existing.invalid" }), 200, "vhost vizinho após rollback").body, "vizinho preservado");
  checks.push({ message: "reload retirou apenas o vhost do Freela Limeira" });
  console.log(`${checks.length} verificações passaram.`);
} catch (error) {
  checks.push({ error: error.message });
  throw error;
} finally {
  try {
    if (proxy?.exitCode === null) {
      try {
        control("-s", "quit");
      } catch {
        proxy.kill();
      }
      await proxyClosed;
    }
  } finally {
    app.kill();
    await appClosed;
    await unlink(key);
    await writeFile(join(out, "resultado.json"), JSON.stringify(checks, null, 2));
  }
}
