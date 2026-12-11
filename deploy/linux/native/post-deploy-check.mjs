import assert from "node:assert/strict";
import http from "node:http";
import https from "node:https";
import { pathToFileURL } from "node:url";

const canonical = "novomec.com.br";
const temporary = "qa-novomec.novomec.com.br";
const loopback = (port) => `http://127.0.0.1:${port}`;
const tunnelHeaders = (host, scheme = "https") => ({
  Host: host,
  "X-Forwarded-Proto": scheme,
  "CF-Connecting-IP": "192.0.2.10",
});

function status(response, ...expected) {
  assert.ok(expected.includes(response.status), `HTTP ${response.status}; esperado ${expected.join(" ou ")}`);
}

function json(body) {
  try {
    return JSON.parse(body);
  } catch {
    throw new Error("Resposta JSON inválida.");
  }
}

function previewSignInDestination(origin) {
  let url;
  try {
    url = new URL(origin);
  } catch {
    throw new Error("Informe a origem HTTPS de AUTH_URL para a prévia.");
  }
  assert.ok(url.protocol === "https:" && [url.origin, url.origin + "/"].includes(origin),
    "Informe uma origem HTTPS sem credenciais, caminho, parâmetros ou fragmento.");
  return url.origin + "/entrar";
}

export function request(target, headers = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(target);
    const transport = url.protocol === "https:" ? https : http;
    const req = transport.get(url, { agent: false, rejectUnauthorized: true, headers }, (response) => {
      const chunks = [];
      let bytes = 0;
      response.on("data", (chunk) => {
        bytes += chunk.length;
        if (bytes > 1024 * 1024) response.destroy(new Error("Resposta acima de 1 MiB."));
        else chunks.push(chunk);
      });
      response.on("error", reject);
      response.on("end", () => resolve({
        status: response.statusCode,
        headers: response.headers,
        body: Buffer.concat(chunks).toString("utf8"),
      }));
    });
    const deadline = setTimeout(() => req.destroy(new Error("Tempo de resposta esgotado.")), 12000);
    req.on("close", () => clearTimeout(deadline));
    req.on("error", reject);
  });
}

function noindex(header) {
  assert.match(header ?? "", /\bnoindex\b/i, "Faltou noindex no cabeçalho.");
  assert.match(header ?? "", /\bnofollow\b/i, "Faltou nofollow no cabeçalho.");
}

function cookieFlags(response, secure) {
  const cookies = response.headers["set-cookie"] ?? [];
  const expected = `${secure ? "__Host-" : ""}authjs.csrf-token`;
  const csrf = cookies.filter((cookie) => cookie.startsWith(`${expected}=`));
  assert.equal(csrf.length, 1, "Esperado um cookie CSRF do Auth.js para a origem testada.");
  assert.ok(!cookies.some((cookie) => /^(?:__Secure-)?authjs\.session-token(?:\.\d+)?=/i.test(cookie)),
    "A visita anônima emitiu um cookie de sessão.");
  const [, ...parameters] = csrf[0].split(";").map((part) => part.trim().toLowerCase());
  for (const flag of ["httponly", "samesite=lax", "path=/"]) {
    assert.ok(parameters.includes(flag), `Faltou o atributo ${flag} no CSRF.`);
  }
  assert.equal(parameters.includes("secure"), secure, "O atributo Secure diverge da origem testada.");
  assert.ok(!parameters.some((parameter) => /^domain(?:=|$)/.test(parameter)), "O CSRF tem atributo Domain.");
}

function accessDenied(response, host) {
  status(response, 302, 303, 401, 403);
  if (response.status >= 400) return;
  let redirect;
  try {
    redirect = new URL(response.headers.location, `https://${host}`);
  } catch {
    throw new Error("O redirecionamento anônimo do Access é inválido.");
  }
  assert.ok(redirect.protocol === "https:" && !redirect.username && !redirect.password &&
    (redirect.hostname === host || redirect.hostname.endsWith(".cloudflareaccess.com")) &&
    redirect.pathname.startsWith("/cdn-cgi/access/"), "O visitante recebeu um redirecionamento fora do Cloudflare Access.");
}

const demoRoutes = ["/dev/demo", "/api/demo"];
const disabledMessage = /O acesso com Google ainda não está configurado neste ambiente\./;
const authRoutes = ["/entrar", "/api/auth/providers", "/api/auth/csrf"];

async function checkApplication(get, check, { indexedHeader, auth, secure = false, signInRedirect }) {
  await check("home da Freela Limeira com noindex/nofollow", async () => {
    const response = await get("/");
    status(response, 200);
    assert.match(response.body, /Freela Limeira/i, "A página servida não parece ser a Freela Limeira.");
    assert.match(response.body, /<meta\s+name="robots"\s+content="noindex,\s*nofollow(?:[^"]*)"/i, "Faltou a meta robots esperada.");
    if (indexedHeader) noindex(response.headers["x-robots-tag"]);
  });
  await check("health com banco, no-store e noindex", async () => {
    const response = await get("/api/health");
    status(response, 200);
    assert.ok(json(response.body)?.status === "ok", "O health não confirmou o banco.");
    assert.match(response.headers["cache-control"] ?? "", /\bno-store\b/i, "Faltou no-store no health.");
    noindex(response.headers["x-robots-tag"]);
    assert.ok(!/^(?:hit|stale|updating|revalidated)$/i.test(response.headers["cf-cache-status"] ?? ""), "Health servido de cache.");
  });
  await check("robots bloqueia rastreio e sitemap está vazio", async () => {
    const robots = await get("/robots.txt");
    status(robots, 200);
    assert.match(robots.body, /^User-Agent:\s*\*\s*\r?\nDisallow:[ \t]*\/[ \t]*$/im, "robots.txt não bloqueia toda a origem.");
    assert.doesNotMatch(robots.body, /^Sitemap:/im, "robots.txt divulga um sitemap.");
    const sitemap = await get("/sitemap.xml");
    status(sitemap, 200);
    assert.match(sitemap.body, /<urlset\b[^>]*>\s*<\/urlset>/i, "O sitemap está diferente de um urlset vazio.");
  });
  for (const path of demoRoutes) {
    await check(`${path} indisponível`, async () => status(await get(path), 404));
  }
  if (auth === "blocked") {
    for (const path of authRoutes) {
      await check(`${path} bloqueado no proxy de prévia`, async () => status(await get(path), 404));
    }
    return;
  }
  await check("conta exige autenticação", async () => {
    const response = await get("/conta");
    status(response, 307);
    assert.ok(response.headers.location === "/entrar", "Destino de conta anônima diferente de /entrar.");
  });
  if (auth === "origin-mismatch") {
    if (signInRedirect) {
      await check("entrada da prévia redireciona à origem esperada", async () => {
        const response = await get("/entrar");
        status(response, 307);
        assert.ok(response.headers.location === signInRedirect, "Destino da entrada difere da origem esperada.");
      });
    }
    for (const path of authRoutes.slice(1)) {
      await check(`${path} recusado fora da origem configurada`, async () => status(await get(path), 421));
    }
    return;
  }
  await check("tela de entrada informa Google desativado", async () => {
    const response = await get("/entrar");
    status(response, 200);
    assert.match(response.body, disabledMessage, "Faltou o estado de Google desativado.");
  });
  await check("provedores vazios", async () => {
    const response = await get("/api/auth/providers");
    status(response, 200);
    assert.match(response.body, /^\s*\{\s*\}\s*$/, "A lista de provedores não está vazia.");
  });
  await check("CSRF sem sessão e com atributos da origem", async () => {
    const response = await get("/api/auth/csrf");
    status(response, 200);
    const token = json(response.body)?.csrfToken;
    assert.ok(typeof token === "string" && token.length > 0, "O Auth.js não retornou um CSRF.");
    assert.ok(!/^(?:hit|stale|updating|revalidated)$/i.test(response.headers["cf-cache-status"] ?? ""), "CSRF servido de cache.");
    cookieFlags(response, secure);
  });
}

async function redirects(get, aliasGet, host, check, edge) {
  const path = "/entrar?origem=aceite";
  await check("HTTP redireciona à URL HTTPS canônica", async () => {
    const response = await get(path);
    status(response, ...(edge ? [301, 308] : [308]));
    assert.ok(response.headers.location === `https://${host}${path}`, "Destino incorreto ou caminho/consulta perdidos.");
  });
  await check("alias HTTPS redireciona à URL canônica", async () => {
    const response = await aliasGet(path);
    status(response, 308);
    assert.ok(response.headers.location === `https://${host}${path}`, "Destino incorreto ou caminho/consulta perdidos.");
  });
  await check("callback pelo alias recebe 421", async () => {
    status(await aliasGet("/api/auth/callback/google"), 421);
  });
}

export async function verify(mode, option, extra, send = request, log = console.log, access = {
  CF_ACCESS_CLIENT_ID: process.env.CF_ACCESS_CLIENT_ID,
  CF_ACCESS_CLIENT_SECRET: process.env.CF_ACCESS_CLIENT_SECRET,
}) {
  let passed = 0;
  let failed = 0;
  const check = async (name, run) => {
    try {
      await run();
      passed++;
      log(`OK ${name}`);
    } catch (error) {
      failed++;
      // Print only our check labels and fixed diagnostics. Responses may carry credentials.
      const detail = error instanceof assert.AssertionError ? error.message
        : ["ECONNREFUSED", "ENOTFOUND", "ECONNRESET", "CERT_HAS_EXPIRED", "ERR_TLS_CERT_ALTNAME_INVALID", "UNABLE_TO_VERIFY_LEAF_SIGNATURE", "DEPTH_ZERO_SELF_SIGNED_CERT"]
          .includes(error.code) ? error.code : "Erro ao consultar ou interpretar a resposta.";
      log(`FALHA ${name} — ${detail}`);
    }
  };
  const via = (origin, headers) => (path) => send(origin + path, headers);
  const usage = "Uso: post-deploy-check.mjs preview [3180|3181|loopback-split|https AUTH_ORIGIN] | preview-proxy | first-access [loopback|https] | tunnel-origin qa [--alias-configurado] | tunnel-origin canonical | qa-edge | canonical-edge --corte-autorizado";

  if (mode === "preview" && (option === "https" || option === "loopback-split")) {
    if (option === "loopback-split" && extra !== undefined) throw new Error(usage);
    const signInRedirect = option === "https" ? previewSignInDestination(extra) : loopback(3180) + "/entrar";
    await checkApplication(via(loopback(3181)), check, { auth: "origin-mismatch", signInRedirect });
    return { passed, failed };
  }
  if (extra && !(mode === "tunnel-origin" && option === "qa" && extra === "--alias-configurado")) throw new Error(usage);
  if (mode === "preview" && [undefined, "3180", "3181"].includes(option)) {
    await checkApplication(via(loopback(3181), { Host: `127.0.0.1:${option ?? "3180"}` }), check, {});
  } else if (mode === "preview-proxy" && !option) {
    await checkApplication(via(loopback(3180)), check, { auth: "blocked", indexedHeader: true });
  } else if (mode === "first-access" && [undefined, "loopback", "https"].includes(option)) {
    await checkApplication(via(loopback(3182)), check, { auth: option === "https" ? "origin-mismatch" : undefined });
  } else if (mode === "tunnel-origin" && ["qa", "canonical"].includes(option)) {
    const host = option === "qa" ? temporary : canonical;
    const origin = loopback(3183);
    await check("túnel rejeita host desconhecido", async () => status(await via(origin, tunnelHeaders("outro.invalid"))("/"), 421));
    await check("túnel rejeita requisição sem IP do visitante", async () => {
      status(await via(origin, { Host: host, "X-Forwarded-Proto": "https" })("/"), 421);
    });
    await checkApplication(via(origin, tunnelHeaders(host)), check, { secure: true, indexedHeader: true });
    const plain = via(origin, tunnelHeaders(host, "http"));
    await check("callback entregue como HTTP recebe 421", async () => status(await plain("/api/auth/callback/google"), 421));
    if (option === "canonical" || extra) {
      await redirects(plain, via(origin, tunnelHeaders(`www.${host}`)), host, check, false);
    } else {
      await check("HTTP redireciona à origem HTTPS temporária", async () => {
        const response = await plain("/entrar");
        status(response, 308);
        assert.ok(response.headers.location === `https://${host}/entrar`, "Destino HTTPS temporário incorreto.");
      });
    }
  } else if (mode === "qa-edge" && !option) {
    const base = `https://${temporary}`;
    for (const path of ["/", "/api/health", "/robots.txt", "/api/auth/csrf"]) {
      await check(`Access bloqueia visitante anônimo em ${path}`, async () => accessDenied(await send(base + path), temporary));
    }
    if (failed) return { passed, failed };
    const id = access.CF_ACCESS_CLIENT_ID;
    const secret = access.CF_ACCESS_CLIENT_SECRET;
    if (!id || !secret || /[^\x21-\x7e]/.test(id + secret)) {
      log("PENDENTE sondas autorizadas. Use as credenciais de serviço já aprovadas para o QA.");
      return { passed, failed, pending: true };
    }
    await checkApplication(via(base, { "CF-Access-Client-Id": id, "CF-Access-Client-Secret": secret }), check,
      { secure: true, indexedHeader: true });
  } else if (mode === "canonical-edge" && option === "--corte-autorizado") {
    await checkApplication(via(`https://${canonical}`), check, { secure: true, indexedHeader: true });
    await redirects(via(`http://${canonical}`), via(`https://www.${canonical}`), canonical, check, true);
  } else {
    throw new Error(usage);
  }
  return { passed, failed };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [mode, option, extra, ...rest] = process.argv.slice(2);
  try {
    if (rest.length) throw new Error("Argumentos em excesso.");
    const { passed, failed, pending } = await verify(mode, option, extra);
    console.log(`Resultado: ${passed} aprovadas, ${failed} falhas${pending ? ", verificação parcial" : ""}.`);
    process.exitCode = failed ? 1 : pending ? 3 : 0;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}
