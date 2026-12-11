import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import http from "node:http";
import { resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import postgres from "postgres";

const port = 3188;
const canonicalHost = "novomec.com.br";
const origin = `https://${canonicalHost}`;
const server = resolve(process.argv[2] ?? ".next-release/standalone/server.js");
const testDatabase = "postgres://domain_qa@127.0.0.1:55439/freelimeira_domain_qa";
const databaseUnavailable = process.env.DOMAIN_QA_UNAVAILABLE === "1";
const configuration = process.env.DOMAIN_QA_GOOGLE ?? "allowed";
assert.ok(["allowed", "single", "missing", "empty", "invalid"].includes(configuration));
const identities = Object.fromEntries(["worker", "hirer", "unlisted", "unverified", "missing-verification", "string-verification", "changed-email"].map((mode) => {
  const subject = randomUUID();
  return [mode, { subject, email: `oauth-${subject}@example.invalid` }];
}));
for (const mode of ["unverified", "missing-verification", "string-verification"]) {
  identities[mode].email = identities.worker.email;
}
identities["changed-email"].subject = identities.worker.subject;
const allowed = configuration === "allowed" || configuration === "single";
const configuredEmails = {
  allowed: ` ${identities.worker.email.toUpperCase()} , ${identities.hirer.email} `,
  single: identities.worker.email,
  empty: "",
  invalid: `${identities.worker.email},*@example.invalid`,
}[configuration];
const sql = databaseUnavailable ? null : postgres(testDatabase, { max: 1, connect_timeout: 3 });
const discovery = `
  import { generateKeyPairSync, sign } from 'node:crypto';
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const key = { ...publicKey.export({ format: 'jwk' }), kid: 'fixture', alg: 'RS256', use: 'sig' };
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (input, ...options) => {
    const url = new URL(input instanceof Request ? input.url : input);
    if (url.href === 'https://accounts.google.com/.well-known/openid-configuration') {
      return Response.json({
        issuer: 'https://accounts.google.com',
        authorization_endpoint: 'https://accounts.google.com/o/oauth2/v2/auth',
        token_endpoint: 'https://oauth2.googleapis.com/token',
        jwks_uri: 'https://www.googleapis.com/oauth2/v3/certs',
        userinfo_endpoint: 'https://openidconnect.googleapis.com/v1/userinfo',
        code_challenge_methods_supported: ['S256'],
      });
    }
    if (url.href === 'https://oauth2.googleapis.com/token') {
      const fields = new URLSearchParams(options[0]?.body);
      const mode = fields.get('code');
      const identity = ${JSON.stringify(identities)}[mode];
      if (!identity || !fields.get('code_verifier')
        || fields.get('redirect_uri') !== '${origin}/api/auth/callback/google') {
        return Response.json({ error: 'invalid_grant' }, { status: 400 });
      }
      const now = Math.floor(Date.now() / 1000);
      const data = encode({ alg: 'RS256', kid: 'fixture' }) + '.' + encode({
        iss: 'https://accounts.google.com', aud: 'synthetic-client', sub: identity.subject,
        name: 'Perfil OAuth fictício', email: identity.email,
        email_verified: mode === 'unverified' ? false : mode === 'missing-verification' ? undefined : mode === 'string-verification' ? 'true' : true,
        iat: now, exp: now + 300,
      });
      const signature = sign('sha256', Buffer.from(data), privateKey).toString('base64url');
      return Response.json({ access_token: 'ephemeral-fixture', token_type: 'Bearer', id_token: data + '.' + signature });
    }
    if (url.href === 'https://www.googleapis.com/oauth2/v3/certs') return Response.json({ keys: [key] });
    if (url.hostname === 'viacep.com.br') return Response.json({
      cep: url.pathname.split('/')[2], logradouro: 'Rua Fictícia', bairro: 'Centro', localidade: 'Limeira', uf: 'SP',
    });
    if (url.hostname !== '127.0.0.1') throw new Error('External network disabled by this verifier');
    return realFetch(input, ...options);
  };
`;

const child = spawn(process.execPath, ["--import", `data:text/javascript,${encodeURIComponent(discovery)}`, server], {
  cwd: resolve(server, ".."),
  env: {
    ...Object.fromEntries(["PATH", "SystemRoot", "WINDIR", "TEMP", "TMP"].filter((name) => process.env[name]).map((name) => [name, process.env[name]])),
    NODE_ENV: "production",
    HOSTNAME: "127.0.0.1",
    PORT: String(port),
    AUTH_URL: origin,
    AUTH_SECRET: "synthetic-domain-verification-only",
    AUTH_GOOGLE_ID: "synthetic-client",
    AUTH_GOOGLE_SECRET: "synthetic-secret",
    ...(configuredEmails === undefined ? {} : { AUTH_GOOGLE_ALLOWED_EMAILS: configuredEmails }),
    DATABASE_URL: databaseUnavailable ? "postgres://domain_qa@127.0.0.1:1/freelimeira_domain_qa" : testDatabase,
    PUBLIC_SITE_URL: "",
    DEMO_MODE: "false",
    WEB_PUSH_ENABLED: "false",
  },
  stdio: ["ignore", "pipe", "pipe"],
  windowsHide: true,
});
const childClosed = once(child, "close");
let logs = "";
child.stdout.on("data", (chunk) => { logs += chunk; });
child.stderr.on("data", (chunk) => { logs += chunk; });

async function request(path, { method = "GET", headers = {}, body } = {}) {
  return new Promise((fulfill, reject) => {
    const req = http.request({
      host: "127.0.0.1", port, path, method, timeout: 20000,
      headers: { host: canonicalHost, "x-forwarded-host": canonicalHost, "x-forwarded-proto": "https", ...headers },
    }, (res) => {
      const chunks = [];
      res.on("data", (chunk) => chunks.push(chunk));
      res.on("end", () => fulfill({ status: res.statusCode, headers: res.headers, text: Buffer.concat(chunks).toString() }));
      res.on("error", reject);
    });
    req.on("timeout", () => req.destroy(new Error(`HTTP verification timed out: ${method} ${path.split("?")[0]}`)));
    req.on("error", reject);
    req.end(body);
  });
}

async function submit(path, fields, { cookie } = {}) {
  const encoded = new Response(fields);
  const body = Buffer.from(await encoded.arrayBuffer());
  return request(path, {
    method: "POST", body,
    headers: {
      origin, "content-type": encoded.headers.get("content-type"), "content-length": body.length,
      ...(cookie ? { cookie } : {}),
    },
  });
}

function profileActionFields(html) {
  const form = [...html.matchAll(/<form\b[^>]*>[\s\S]*?<\/form>/g)].map((match) => match[0])
    .find((item) => item.includes('name="displayName"'));
  assert.ok(form, "profile form is rendered");
  const fields = new FormData();
  for (const [input] of form.matchAll(/<input[^>]*type="hidden"[^>]*>/g)) {
    const name = input.match(/\bname="([^"]*)"/)?.[1];
    const value = input.match(/\bvalue="([^"]*)"/)?.[1] ?? "";
    if (name?.startsWith("$ACTION_")) fields.append(name, value.replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&amp;/g, "&"));
  }
  assert.ok([...fields.keys()].some((name) => name.startsWith("$ACTION_")), "profile exposes its action metadata");
  return fields;
}

async function verify() {
  for (let attempt = 0; !logs.includes("Ready in"); attempt += 1) {
    assert.ok(attempt < 200 && child.exitCode === null, "isolated server did not start");
    await delay(100);
  }
  const health = await request("/api/health");
  assert.match(health.headers["cache-control"], /no-store/);
  if (!sql) {
    assert.equal(health.status, 503);
    assert.deepEqual(JSON.parse(health.text), { status: "unavailable" });
    console.log("Health isolado: 503 genérico sem banco, com no-store.");
    return;
  }
  assert.equal(health.status, 200);
  assert.deepEqual(JSON.parse(health.text), { status: "ok" });
  assert.equal((await request("/api/auth/providers", { headers: { host: "www.novomec.com.br" } })).status, 421);
  assert.equal((await request("/api/auth/providers", { headers: { "x-forwarded-host": "invalid.example" } })).status, 421);
  assert.equal((await request("/api/auth/providers", { headers: { "x-forwarded-proto": "http" } })).status, 421);
  const alias = await request("/entrar", { headers: { host: "www.novomec.com.br" } });
  assert.equal(alias.status, 307);
  assert.equal(alias.headers.location, `${origin}/entrar`);
  const providers = await request("/api/auth/providers");
  assert.equal(providers.status, 200);
  if (!allowed) {
    assert.deepEqual(JSON.parse(providers.text), {});
    const disabled = await request("/entrar");
    assert.equal(disabled.status, 200);
    assert.ok(disabled.text.includes("O acesso com Google ainda não está configurado neste ambiente."));
    assert.ok(!disabled.text.includes("Continuar com Google"));
    console.log(`Google desligado com configuração ${configuration}, apesar das credenciais sintéticas.`);
    return;
  }
  const provider = JSON.parse(providers.text).google;
  assert.equal(provider.callbackUrl, `${origin}/api/auth/callback/google`);

  const csrf = await request("/api/auth/csrf");
  assert.equal(csrf.status, 200);
  assert.ok(csrf.headers["set-cookie"].some((cookie) => cookie.startsWith("__Host-authjs.csrf-token=")));
  const page = await request("/entrar");
  assert.equal(page.status, 200);
  assert.match(page.text, /Continuar com Google/);
  const action = page.text.match(/name="(\$ACTION_ID_[^"]+)"/)?.[1];
  assert.ok(action, "mode form exposes its action");
  const login = (modes) => {
    const fields = new FormData();
    fields.set(action, "");
    for (const mode of modes) fields.append("mode", mode);
    return submit("/entrar", fields);
  };
  for (const invalid of [[], ["worker", "hirer"], ["worker", "worker"], ["both"]]) {
    const rejected = await login(invalid);
    assert.equal(rejected.status, 303);
    assert.match(rejected.headers.location ?? "", /\/entrar\?error=ChooseMode$/);
    assert.ok(!(rejected.headers["set-cookie"] ?? []).some((cookie) => /authjs\.(pkce|state|session)/.test(cookie)));
  }
  assert.equal((page.text.match(/type="radio"[^>]*name="mode"|name="mode"[^>]*type="radio"/g) ?? []).length, 2);
  const signIn = await login(["worker"]);
  assert.equal(signIn.status, 303);
  const redirect = new URL(signIn.headers.location);
  assert.equal(redirect.origin, "https://accounts.google.com");
  assert.equal(redirect.searchParams.get("redirect_uri"), `${origin}/api/auth/callback/google`);
  assert.equal(redirect.searchParams.get("code_challenge_method"), "S256");
  assert.ok(redirect.searchParams.get("state"));
  for (const name of ["freelime-login-modes", "__Secure-authjs.pkce.code_verifier", "__Secure-authjs.state"]) {
    const cookie = signIn.headers["set-cookie"].find((entry) => entry.startsWith(`${name}=`));
    assert.ok(cookie, `${name} is issued`);
    for (const flag of [/; Secure(?:;|$)/i, /; HttpOnly(?:;|$)/i, /; SameSite=Lax(?:;|$)/i]) assert.match(cookie, flag);
    assert.doesNotMatch(cookie, /; Domain=/i);
  }
  const callback = await request("/api/auth/callback/google?code=private-test-sentinel&state=invalid");
  assert.equal(callback.status, 302);
  assert.match(callback.headers.location, /^https:\/\/novomec\.com\.br\/entrar\?error=/);
  assert.doesNotMatch(logs, /private-test-sentinel|synthetic-secret/);
  async function callbackFor(start, identity, modeCookie) {
    const flow = new URL(start.headers.location);
    const pairs = start.headers["set-cookie"].map((entry) => entry.split(";")[0]);
    const cookie = modeCookie === undefined ? pairs.join("; ") : [
      ...pairs.filter((entry) => !entry.startsWith("freelime-login-modes=")),
      ...(modeCookie === null ? [] : [`freelime-login-modes=${modeCookie}`]),
    ].join("; ");
    const query = new URLSearchParams({ code: identity, state: flow.searchParams.get("state") });
    return request(`/api/auth/callback/google?${query}`, { headers: { cookie } });
  }
  const authRowCounts = async () => (await sql`
    select (select count(*)::int from users) as users,
           (select count(*)::int from accounts) as accounts,
           (select count(*)::int from sessions) as sessions
  `)[0];
  async function verifyDenied(identity) {
    const before = await authRowCounts();
    const rejected = await callbackFor(await login(["worker"]), identity);
    assert.equal(rejected.status, 302);
    assert.match(rejected.headers.location, /\/entrar\?error=AccessDenied$/);
    assert.ok(!(rejected.headers["set-cookie"] ?? []).some((cookie) => /authjs\.session-token=.+/.test(cookie)));
    assert.deepEqual({ ...await authRowCounts() }, { ...before }, "denial leaves users, accounts and sessions unchanged");
  }
  const beforeDenied = await authRowCounts();
  for (const identity of ["unlisted", "unverified", "missing-verification", "string-verification"]) {
    await verifyDenied(identity);
  }
  if (configuration === "single") await verifyDenied("hirer");
  for (const invalid of [null, "00", "11"]) {
    const rejected = await callbackFor(await login(["worker"]), "worker", invalid);
    assert.equal(rejected.status, 302);
    assert.match(rejected.headers.location, /\/entrar\?error=/);
    assert.ok(!(rejected.headers["set-cookie"] ?? []).some((cookie) => /authjs\.session-token=.+/.test(cookie)));
  }
  assert.equal((await sql`select 1 from users where email = ${identities.worker.email}`).length, 0);
  const accepted = await callbackFor(signIn, "worker");
  assert.equal(accepted.status, 302);
  assert.equal(accepted.headers.location, `${origin}/conta`);
  assert.deepEqual({ ...await authRowCounts() }, {
    users: beforeDenied.users + 1, accounts: beforeDenied.accounts + 1, sessions: beforeDenied.sessions + 1,
  });
  const session = accepted.headers["set-cookie"].find((entry) => entry.startsWith("__Secure-authjs.session-token="));
  assert.ok(session);
  for (const flag of [/; Secure(?:;|$)/i, /; HttpOnly(?:;|$)/i, /; SameSite=Lax(?:;|$)/i]) assert.match(session, flag);
  assert.doesNotMatch(session, /; Domain=/i);
  const sessionCookie = session.split(";")[0];
  const account = await request("/conta", { headers: { cookie: sessionCookie } });
  assert.equal(account.headers.location, "/conta/perfil");
  const profile = await request("/conta/perfil", { headers: { cookie: sessionCookie } });
  assert.equal(profile.status, 200);
  assert.match(profile.text, /Complete seu perfil/);
  const [user] = await sql`select worker, hirer from users where email = ${identities.worker.email}`;
  assert.deepEqual({ ...user }, { worker: true, hirer: false });
  const signOutCsrf = await request("/api/auth/csrf", { headers: { cookie: sessionCookie } });
  const csrfCookie = signOutCsrf.headers["set-cookie"].find((entry) => entry.startsWith("__Host-authjs.csrf-token="));
  assert.ok(csrfCookie);
  const signOutBody = new URLSearchParams({ csrfToken: JSON.parse(signOutCsrf.text).csrfToken, callbackUrl: "/entrar" }).toString();
  const signedOut = await request("/api/auth/signout", {
    method: "POST", headers: { cookie: `${sessionCookie}; ${csrfCookie.split(";")[0]}`, origin, "content-type": "application/x-www-form-urlencoded", "content-length": Buffer.byteLength(signOutBody) }, body: signOutBody,
  });
  assert.equal(signedOut.status, 302);
  assert.equal(signedOut.headers.location, `${origin}/entrar`);
  const revoked = await request("/conta", { headers: { cookie: sessionCookie } });
  assert.equal(revoked.headers.location, "/entrar");
  assert.equal((await authRowCounts()).sessions, beforeDenied.sessions);
  await verifyDenied("changed-email");
  assertSafeLogs();
  if (configuration === "single") {
    console.log("OIDC com uma conta permitida: entrada e saída passaram, negativas preservaram usuários, vínculos e sessões.");
    return;
  }
  const other = await callbackFor(await login(["hirer"]), "hirer");
  const otherCookie = other.headers["set-cookie"].find((entry) => entry.startsWith("__Secure-authjs.session-token="))?.split(";")[0];
  assert.ok(otherCookie);
  const returning = await callbackFor(await login(["hirer"]), "worker");
  assert.equal(returning.headers.location, `${origin}/conta`);
  const modes = await sql`select worker, hirer from users where email = ${identities.worker.email}`;
  assert.deepEqual({ ...modes[0] }, { worker: true, hirer: false }, "returning Google login preserves the saved mode");
  const sharedFields = {
    displayName: "Pessoa fictícia", postalCode: "12345678", streetNumber: "42",
  };
  for (const [mode, cookie] of [["worker", returning.headers["set-cookie"].find((entry) => entry.startsWith("__Secure-authjs.session-token=")).split(";")[0]], ["hirer", otherCookie]]) {
    const profilePage = await request("/conta/perfil", { headers: { cookie } });
    async function save(values, profileMode = mode) {
      const fields = profileActionFields(profilePage.text);
      for (const [name, value] of Object.entries(sharedFields)) fields.set(name, value);
      for (const value of values) fields.append("mode", value);
      if (profileMode === "worker") {
        fields.set("function-selected-barman", "on");
        fields.set("function-barman", "experiente");
        fields.set("availabilityWeekday", "5");
        fields.set("availabilityStart", "18:00");
        fields.set("availabilityEnd", "23:00");
      } else {
        fields.set("establishmentName", "Bistrô de teste");
        fields.set("establishmentPostalCode", "12345678");
        fields.set("establishmentStreetNumber", "84");
      }
      return submit("/conta/perfil", fields, { cookie });
    }
    for (const invalid of [[], ["worker", "hirer"]]) {
      const rejected = await save(invalid);
      assert.equal(rejected.status, 200);
      assert.match(rejected.text, /Escolha um único modo/);
    }
    const done = await save([mode]);
    assert.equal(done.status, 303);
    assert.match(done.headers.location ?? "", /^\/conta\?salvo=1/);
    const account = await request("/conta", { headers: { cookie } });
    assert.equal(account.status, 200);
    assert.ok(account.text.includes(mode === "worker" ? 'href="/vagas/interesses"' : 'href="/vagas/minhas"'));
    assert.ok(!account.text.includes(mode === "worker" ? 'href="/vagas/minhas"' : 'href="/vagas/interesses"'));
    const cross = await request(mode === "worker" ? "/vagas/nova" : "/vagas/interesses", { headers: { cookie } });
    assert.equal(cross.headers.location, "/conta/perfil");
    if (mode === "worker") {
      const changed = await save(["hirer"], "hirer");
      assert.equal(changed.status, 303);
      assert.match(changed.headers.location ?? "", /^\/conta\?salvo=1/);
      const [persisted] = await sql`
        select worker, hirer, (select count(*)::int from worker_functions where user_id = users.id and active) as functions
        from users where email = ${identities.worker.email}
      `;
      assert.deepEqual({ ...persisted }, { worker: false, hirer: true, functions: 1 });
      assert.equal((await request("/vagas/interesses", { headers: { cookie } })).headers.location, "/conta/perfil");
      assert.equal((await request("/vagas/nova", { headers: { cookie } })).status, 200);
    }
  }
  assertSafeLogs();
  console.log("OIDC isolado: lista exata, identidades recusadas sem escrita, dois modos permitidos, onboarding, saída e health verificados.");
}

function assertSafeLogs() {
  for (const { email } of Object.values(identities)) {
    assert.ok(!logs.toLowerCase().includes(email), "OAuth logs omit fixture emails");
  }
  assert.doesNotMatch(logs, /private-test-sentinel|synthetic-secret|ephemeral-fixture/);
}

try {
  await verify();
} finally {
  child.kill();
  await childClosed;
  if (sql) {
    try {
      await sql`delete from users where email in ${sql(Object.values(identities).map((entry) => entry.email))}`;
    } finally {
      await sql.end();
    }
  }
}
