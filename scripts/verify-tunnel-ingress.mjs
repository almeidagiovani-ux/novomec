import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import http from "node:http";
import net from "node:net";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const [releaseArg, nginxArg, configArg] = process.argv.slice(2);
assert.ok(releaseArg && nginxArg, "Uso: node scripts/verify-tunnel-ingress.mjs RELEASE NGINX [CONFIG]");
const release = resolve(releaseArg);
const nginx = resolve(nginxArg);
const canonical = process.env.TUNNEL_QA_TEST_HOST || "novomec.com.br";
assert.ok(["novomec.com.br", "qa-novomec.novomec.com.br"].includes(canonical), "Hostname local de QA inesperado");
const alias = `www.${canonical}`;
const port = 3183;
const appPort = 3182;
const server = join(release, ".next-release", "standalone", "server.js");
const results = [];
const windowsPaths = (path) => path.replaceAll("\\", "/");
const out = await mkdtemp(join(tmpdir(), "freelimeira-tunnel-evidence-"));
console.log("Evidência:", out);

for (const portToCheck of [port, appPort]) {
  const listener = net.createServer();
  listener.listen(portToCheck, "127.0.0.1");
  await once(listener, "listening");
  await new Promise((done, reject) => listener.close((error) => error ? reject(error) : done()));
}

await Promise.all(["logs", "temp"].map((name) => mkdir(join(out, name))));
const source = await readFile(configArg ?? join(release, "deploy/linux/native/nginx-tunnel.conf.example"), "utf8");
const site = join(out, "tunnel.conf");
await writeFile(site, source.replaceAll("novomec.com.br", canonical).replaceAll("/var/log/nginx/", "logs/"));
const config = join(out, "nginx.conf");
await writeFile(config, `
daemon off;
worker_processes 1;
pid logs/nginx.pid;
error_log logs/nginx.log notice;
events { worker_connections 128; }
http {
    server_names_hash_bucket_size 64;
    include "${windowsPaths(site)}";
}
`);
const nginxArgs = ["-p", windowsPaths(out) + "/", "-c", windowsPaths(config), "-e", windowsPaths(join(out, "control.log"))];
function control(...args) {
  const run = spawnSync(nginx, [...nginxArgs, ...args], { cwd: out, windowsHide: true, encoding: "utf8" });
  if (run.error) throw run.error;
  assert.equal(run.status, 0, run.stderr);
  results.push({ command: `nginx ${args.join(" ")}`, output: (run.stdout + run.stderr).trim() });
}
control("-t");

const probe = `
  import { Server } from 'node:http';
  const emit = Server.prototype.emit;
  Server.prototype.emit = function(event, ...args) {
    const h = args[0]?.headers;
    if (event === 'request' && h?.['x-qa-proxy-probe'] === 'tunnel') {
      const names = ['host','x-forwarded-host','x-forwarded-proto','x-forwarded-port','x-forwarded-for','x-real-ip','forwarded','cf-connecting-ip','cf-connecting-ipv6','true-client-ip'];
      process.stdout.write('TUNNEL_QA ' + JSON.stringify(Object.fromEntries(names.map(n => [n,h[n] ?? null]))) + '\\n');
    }
    return emit.call(this, event, ...args);
  };
`;
const app = spawn(process.execPath, ["--import", `data:text/javascript,${encodeURIComponent(probe)}`, server], {
  cwd: dirname(server),
  env: {
    ...Object.fromEntries(["PATH", "SystemRoot", "WINDIR", "TEMP", "TMP"].flatMap((n) => process.env[n] ? [[n, process.env[n]]] : [])),
    NODE_ENV: "production", HOSTNAME: "127.0.0.1", PORT: String(appPort), AUTH_URL: `https://${canonical}`,
    AUTH_SECRET: "synthetic-tunnel-qa-only", AUTH_GOOGLE_ID: "", AUTH_GOOGLE_SECRET: "",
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

function request(path, { host = canonical, ip = "192.0.2.10", scheme = "https", headers = {}, body } = {}) {
  return new Promise((done, reject) => {
    const requestHeaders = { host, ...headers };
    if (ip !== null) requestHeaders["cf-connecting-ip"] = ip;
    if (scheme !== null) requestHeaders["x-forwarded-proto"] = scheme;
    const req = http.request({ hostname: "127.0.0.1", port, path, agent: false, method: body ? "POST" : "GET", headers: requestHeaders }, (response) => {
      const chunks = [];
      response.on("data", (chunk) => chunks.push(chunk));
      response.on("end", () => done({ status: response.statusCode, headers: response.headers, body: Buffer.concat(chunks).toString() }));
      response.on("error", reject);
    });
    req.setTimeout(20000, () => req.destroy(new Error(`Tempo de resposta esgotado: ${path}`)));
    req.on("error", reject);
    req.end(body);
  });
}

function check(response, status, message) {
  assert.equal(response.status, status, message);
  results.push({ message, status });
  return response;
}

try {
  for (let attempt = 0; !appOutput.includes("Ready in"); attempt += 1) {
    assert.ok(attempt < 200 && app.exitCode === null, "standalone deve iniciar");
    await delay(100);
  }
  proxy = spawn(nginx, nginxArgs, { cwd: out, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
  proxyClosed = once(proxy, "close");
  for (const stream of [proxy.stdout, proxy.stderr]) stream.on("data", (data) => { proxyOutput += data; });
  let ready;
  for (let attempt = 0; attempt < 50 && !ready; attempt += 1) {
    assert.equal(proxy.exitCode, null, proxyOutput);
    ready = await request("/", { host: "other.invalid" }).catch(() => null);
    if (!ready) await delay(100);
  }
  assert.ok(ready);
  check(ready, 421, "host fora do canônico e do www rejeitado");
  check(await request("/", { scheme: null }), 421, "requisição sem protocolo do visitante rejeitada");
  check(await request("/", { scheme: "https,http" }), 421, "protocolo ambíguo rejeitado");
  check(await request("/", { ip: null }), 421, "requisição sem IP do visitante rejeitada");
  check(await request("/", { ip: "unknown" }), 421, "IP inválido rejeitado");
  check(await request("/", { ip: "999.0.2.10" }), 421, "endereço fora da faixa rejeitado");
  check(await request("/", { ip: "192.0.2.10, 192.0.2.11" }), 421, "lista de IPs rejeitada");
  const redirect = `https://${canonical}/entrar?origem=teste`;
  assert.equal(check(await request("/entrar?origem=teste", { host: alias }), 308, "www redireciona com caminho e consulta").headers.location, redirect);
  assert.equal(check(await request("/entrar?origem=teste", { scheme: "http" }), 308, "HTTP redireciona a HTTPS canônico").headers.location, redirect);
  check(await request("/api/auth/callback/google", { host: alias }), 421, "callback em www rejeitado");
  check(await request("/api/auth/callback/google", { scheme: "http" }), 421, "callback em HTTP rejeitado");
  const home = check(await request("/"), 200, "home com HTTPS externo por HTTP local");
  assert.match(home.body, /name="robots" content="noindex, nofollow"/);
  assert.match(home.headers["x-robots-tag"], /noindex/);
  assert.equal(home.headers["referrer-policy"], "no-referrer");
  assert.match(check(await request("/robots.txt"), 200, "robots servido").body, /Disallow:\s*\//);
  assert.doesNotMatch(check(await request("/sitemap.xml"), 200, "sitemap servido").body, /<loc>/);
  for (const path of ["/dev/demo", "/dev/mapa-fixture", "/api/demo"]) {
    check(await request(path), 404, `${path} bloqueado`);
  }
  for (const ip of ["192.0.2.12", "2001:db8::12"]) {
    const health = check(await request("/api/health", { ip, headers: {
      "x-qa-proxy-probe": "tunnel", "x-forwarded-for": "192.0.2.123", "x-real-ip": "192.0.2.123",
      "x-forwarded-host": "other.invalid", "x-forwarded-port": "80", "forwarded": "host=other.invalid;proto=http",
      "true-client-ip": "192.0.2.124", "cf-connecting-ipv6": "2001:db8::124",
    } }), 200, `health com IP do visitante ${ip}`);
    assert.deepEqual(JSON.parse(health.body), { status: "ok" });
    assert.match(health.headers["cache-control"], /no-store/);
    const line = appOutput.split(/\r?\n/).filter((value) => value.startsWith("TUNNEL_QA ")).at(-1);
    assert.ok(line);
    const observed = JSON.parse(line.slice("TUNNEL_QA ".length));
    assert.deepEqual(observed, {
      host: canonical, "x-forwarded-host": canonical, "x-forwarded-proto": "https", "x-forwarded-port": "443",
      "x-forwarded-for": ip, "x-real-ip": ip, forwarded: null, "cf-connecting-ip": null, "cf-connecting-ipv6": null, "true-client-ip": null,
    });
    results.push({ message: "cabeçalhos efetivos no Node", observed });
  }
  const login = check(await request("/entrar"), 200, "tela de login com Google ausente");
  assert.match(login.body, /O acesso com Google ainda não está configurado/);
  assert.deepEqual(JSON.parse(check(await request("/api/auth/providers"), 200, "lista sem provedor").body), {});
  const action = login.body.match(/name="(\$ACTION_ID_[^"]+)"/)?.[1];
  assert.ok(action, "formulário contém a Server Action de entrada");
  const fields = new FormData();
  fields.set(action, "");
  fields.set("mode", "worker");
  const encoded = new Response(fields);
  const body = Buffer.from(await encoded.arrayBuffer());
  const disabled = check(await request("/entrar", { body, headers: {
    origin: `https://${canonical}`, "content-type": encoded.headers.get("content-type"), "content-length": body.length,
  } }), 303, "envio do formulário com Google desabilitado");
  assert.equal(disabled.headers.location, "/entrar?error=GoogleUnavailable");
  assert.equal(disabled.headers["set-cookie"], undefined);
  assert.equal(check(await request("/conta"), 307, "área da conta exige sessão").headers.location, "/entrar");
  const csrf = check(await request("/api/auth/csrf"), 200, "cookie CSRF emitido para HTTPS externo");
  const cookie = csrf.headers["set-cookie"]?.find((entry) => entry.startsWith("__Host-authjs.csrf-token="));
  assert.ok(cookie);
  for (const flag of [/; Secure(?:;|$)/i, /; HttpOnly(?:;|$)/i, /; SameSite=Lax(?:;|$)/i, /; Path=\/(?:;|$)/i]) assert.match(cookie, flag);
  assert.doesNotMatch(cookie, /; Domain=/i);
  results.push({ message: "atributos do cookie CSRF conferidos, sem guardar o valor" });
  const limits = [];
  for (let index = 0; index < 20; index += 1) {
    limits.push((await request("/api/auth/providers", { ip: "192.0.2.20", headers: { "x-forwarded-for": `192.0.2.${100 + index}` } })).status);
  }
  assert.ok(limits.includes(429));
  check(await request("/entrar", { ip: "192.0.2.20" }), 429, "entrar compartilha o limite de autenticação do visitante");
  check(await request("/api/auth/providers", { ip: "192.0.2.21" }), 200, "outro IPv4 preserva sua cota no mesmo conector");
  check(await request("/api/auth/providers", { ip: "2001:db8::20" }), 200, "visitante IPv6 preserva sua cota no mesmo conector");
  results.push({ message: "limite usa CF-Connecting-IP normalizado, separado de X-Forwarded-For", rejected: limits.filter((status) => status === 429).length });
  const log = await readFile(join(out, "logs/freelimeira-tunnel-access.log"), "utf8");
  assert.doesNotMatch(log, /origem=teste|192\.0\.2\.|2001:db8/);
  results.push({ message: "log de acesso sem query e sem IP" });
  console.log(`${results.length} verificações passaram para ${canonical}.`);
} catch (error) {
  results.push({ error: error.message });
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
    await writeFile(join(out, "resultado.json"), JSON.stringify(results, null, 2));
  }
}
