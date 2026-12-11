import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import postgres from "postgres";
import { setTimeout as delay } from "node:timers/promises";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.VISUAL_QA_PLAYWRIGHT || "playwright");
const browserOptions = { channel: "chromium", headless: true, executablePath: process.env.VISUAL_QA_CHROMIUM };
const base = "http://127.0.0.1:3189";
const dbUrl = "postgres://visual_qa@127.0.0.1:55439/freelimeira_visual_qa";
const server = resolve(process.argv[2] || ".next-release/standalone/server.js");
const out = await mkdtemp(join(tmpdir(), "freelimeira-browser-evidence-"));
console.log("Evidências:", out);
const sql = postgres(dbUrl, { max: 1, connect_timeout: 3 });
const errors = [];
const checks = [];
const issues = [];
const external = new Set();
const profile = await mkdtemp(join(tmpdir(), "freelimeira-chromium-profile-"));
const fixtureIds = [];
const serverIntercept = `
  const nativeFetch = globalThis.fetch;
  globalThis.fetch = async (input, ...args) => {
    const url = new URL(input instanceof Request ? input.url : input);
    if (url.origin === 'https://viacep.com.br' && /^\\/ws\\/0000000[12]\\/json\\/$/.test(url.pathname)) {
      return Response.json({ cep: url.pathname.split('/')[2], logradouro: 'Rua QA Fictícia', bairro: 'Centro', localidade: 'Limeira', uf: 'SP' });
    }
    if (!['127.0.0.1', 'localhost'].includes(url.hostname)) throw new Error('External access disabled in browser QA');
    return nativeFetch(input, ...args);
  };
`;

const child = spawn(process.execPath, ["--import", `data:text/javascript,${encodeURIComponent(serverIntercept)}`, server], {
  cwd: dirname(server),
  env: {
    ...Object.fromEntries(["PATH", "SystemRoot", "WINDIR", "TEMP", "TMP"].flatMap((key) => process.env[key] ? [[key, process.env[key]]] : [])),
    HOSTNAME: "127.0.0.1", PORT: "3189", NODE_ENV: "production", AUTH_URL: base,
    AUTH_SECRET: "ephemeral-synthetic-browser-qa", AUTH_GOOGLE_ID: "", AUTH_GOOGLE_SECRET: "",
    DATABASE_URL: dbUrl, DEMO_MODE: "false", PUBLIC_SITE_URL: "", WEB_PUSH_ENABLED: "false",
    PHOTO_STORAGE_DIR: out,
  },
  stdio: ["ignore", "pipe", "pipe"], windowsHide: true,
});
const closed = once(child, "close");
let serverOutput = "";
child.stdout.on("data", (chunk) => { serverOutput += chunk; });
child.stderr.on("data", (chunk) => { serverOutput += chunk; });

async function goto(page, path) {
  const response = await page.goto(base + path, { waitUntil: "domcontentloaded" });
  assert.ok(response?.ok(), path);
}

async function layout(page, stage, width, screenshot = true) {
  const metrics = await page.evaluate(async () => {
    await document.fonts.ready;
    const main = document.querySelector("main");
    return {
      width: innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
      mainRight: Math.round(main?.getBoundingClientRect().right ?? 0),
      mains: document.querySelectorAll("main").length,
    };
  });
  assert.equal(metrics.width, width);
  if (metrics.scrollWidth > width || metrics.mainRight > width || metrics.mains !== 1) {
    issues.push({ stage, width, ...metrics });
  }
  checks.push({ stage, ...metrics });
  if (screenshot) await page.screenshot({ path: join(out, `${width}-${stage}.png`), animations: "disabled" });
}

async function headerContrast(page, width) {
  const ratio = await page.locator(".brandLocal").evaluate((element) => {
    const color = getComputedStyle(element).color;
    const background = getComputedStyle(element.closest("header")).backgroundColor;
    const luminance = (value) => {
      const rgb = value.match(/[\d.]+/g).slice(0, 3).map((channel) => {
        const unit = Number(channel) / 255;
        return unit <= 0.04045 ? unit / 12.92 : ((unit + 0.055) / 1.055) ** 2.4;
      });
      return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
    };
    const values = [luminance(color), luminance(background)].sort((a, b) => a - b);
    return (values[1] + 0.05) / (values[0] + 0.05);
  });
  checks.push({ width, readableBrandContrast: Number(ratio.toFixed(2)) });
  if (ratio < 4.5) issues.push({ width, issue: "contraste da marca em fundo claro", ratio });
}

async function keyboard(page, locator, key = "Enter") {
  await locator.scrollIntoViewIfNeeded();
  for (let steps = 0; steps < 260; steps += 1) {
    if (await locator.evaluate((element) => element === document.activeElement)) {
      const focus = await locator.evaluate((element) => {
        const style = getComputedStyle(element);
        const box = element.getBoundingClientRect();
        const x = box.left + box.width / 2;
        const y = box.top + box.height / 2;
        const foreground = document.elementFromPoint(x, y);
        return {
          visible: element.matches(":focus-visible"),
          outlined: style.outlineStyle !== "none" && parseFloat(style.outlineWidth) >= 2,
          unobscured: element.contains(foreground),
        };
      });
      assert.ok(focus.visible && focus.outlined && focus.unobscured, "controle com foco de teclado visível e sem sobreposição");
      await page.keyboard.press(key);
      return;
    }
    await page.keyboard.press("Tab");
  }
  throw new Error("Controle não alcançável com Tab");
}

async function syntheticSession(context, id, mode) {
  const token = randomBytes(32).toString("hex");
  await sql`insert into users (id,name,worker,hirer) values (${id},${mode === "worker" ? "Lia QA" : "Rui QA"},${mode === "worker"},${mode === "hirer"})`;
  fixtureIds.push(id);
  await sql`insert into sessions ("sessionToken","userId",expires) values (${token},${id},${new Date(Date.now()+3600000).toISOString()}::timestamp)`;
  await context.addCookies([{ name: "authjs.session-token", value: token, url: base, httpOnly: true, sameSite: "Lax" }]);
}

async function fields(page, list) {
  for (const [name, value] of Object.entries(list)) await page.locator(`form [name="${name}"]`).fill(value);
}

async function onboard(page, mode, width) {
  await goto(page, "/conta");
  await page.waitForURL("**/conta/perfil");
  await page.getByRole("heading", { name: "Complete seu perfil" }).waitFor();
  await fields(page, { postalCode: "00000-001", street: "RESIDÊNCIA SINTÉTICA QA", streetNumber: "99", neighborhood: "Centro" });
  const tabs = page.getByRole("tab");
  const basic = tabs.first();
  await keyboard(page, basic, mode === "worker" ? "ArrowRight" : "End");
  if (mode === "worker") {
    const garcom = page.getByRole("checkbox", { name: "Garçom", exact: true });
    await keyboard(page, garcom, "Space");
    const cumim = page.getByRole("checkbox", { name: "Cumim", exact: true });
    await keyboard(page, cumim, "Space");
    await page.locator('[name="function-garcom"]').selectOption("experiente");
    await page.locator('[name="function-cumim"]').selectOption("intermediario");
    await page.locator('[name="availabilityWeekday"]').first().selectOption("5");
    await page.locator('[name="availabilityStart"]').first().fill("18:00");
    await page.locator('[name="availabilityEnd"]').first().fill("23:00");
  } else {
    await fields(page, {
      establishmentName: "Bistrô Sintético QA", establishmentPostalCode: "00000-002",
      establishmentStreet: "Rua Comercial de Teste", establishmentStreetNumber: "15", establishmentNeighborhood: "Centro",
    });
  }
  await layout(page, mode === "worker" ? "perfil-profissional" : "perfil-contratante", width);
  await keyboard(page, page.getByRole("button", { name: "Concluir perfil" }));
  await page.waitForURL("**/conta?salvo=1");
}

function datePlus(days) {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  return new Date(Date.parse(today + "T12:00:00Z") + days * 86_400_000).toISOString().slice(0, 10);
}

async function offline(context, page, width) {
  await goto(page, "/compromissos");
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  const cache = await page.evaluate(async () => {
    const keys = await caches.keys();
    return Object.fromEntries(await Promise.all(keys.map(async (key) => [key, (await (await caches.open(key)).keys()).map((request) => new URL(request.url).pathname).sort()])));
  });
  assert.deepEqual(cache, { "freelimeira-pwa-shell-v1": ["/icons/apple-touch-icon.png", "/icons/pwa-192.png", "/icons/pwa-512.png", "/manifest.webmanifest", "/offline.html"] });
  await context.setOffline(true);
  try {
    await page.getByText("Sem conexão.", { exact: true }).waitFor();
    await page.goto(base + "/compromissos", { waitUntil: "domcontentloaded" });
    await page.getByRole("heading", { name: "Sem conexão agora" }).waitFor();
    assert.doesNotMatch(await page.locator("body").innerText(), /Lia QA|Rui QA|Bistrô Sintético|180,00|Confirmado pelos dois lados/);
    await layout(page, "offline-neutro", width);
  } finally {
    await context.setOffline(false);
  }
  await goto(page, "/compromissos");
  await page.getByText("Confirmado pelos dois lados", { exact: true }).waitFor();
  checks.push({ width, pwa: "Cache allowlist, perda de rede, fallback privado e retorno aprovados" });
}

function record(page) {
  page.on("pageerror", (error) => { errors.push(error.message); });
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (["http:", "https:"].includes(url.protocol) && url.origin !== base) external.add(url.origin);
  });
}

async function journey(browser, width) {
  const settings = { viewport: { width, height: width < 500 ? 844 : 900 }, reducedMotion: "reduce", locale: "pt-BR" };
  const cp = await browser.newContext(settings);
  const cw = await browser.newContext(settings);
  try {
    const hirer = await cp.newPage();
    const worker = await cw.newPage();
    record(hirer);
    record(worker);
    await goto(hirer, "/");
    await layout(hirer, "home", width);
    if (width === 360) await headerContrast(hirer, width);
    await keyboard(hirer, hirer.getByRole("link", { name: "Entre agora", exact: true }).first());
    await hirer.waitForURL("**/entrar");
    await hirer.getByText("O acesso com Google ainda não está configurado neste ambiente.").waitFor();
    await headerContrast(hirer, width);
    await keyboard(hirer, hirer.getByRole("checkbox", { name: "Quero contratar" }), "Space");
    assert.ok(await hirer.getByRole("checkbox", { name: "Quero contratar" }).isChecked());
    await layout(hirer, "entrada-sem-google", width);
    await syntheticSession(cp, `visual-hirer-${width}-${randomUUID()}`, "hirer");
    await syntheticSession(cw, `visual-worker-${width}-${randomUUID()}`, "worker");
    await onboard(hirer, "hirer", width);
    await onboard(worker, "worker", width);

    await goto(hirer, "/vagas/nova");
    const title = `Diária fictícia de Garçom QA ${width}`;
    await fields(hirer, {
      title, description: "Atendimento de salão nesta diária fictícia de QA.",
      workDate: datePlus(4), closesOn: datePlus(3), amount: "180,00",
    });
    await hirer.locator('[name="functionSlug"]').selectOption("garcom");
    await layout(hirer, "publicacao", width);
    await keyboard(hirer, hirer.getByRole("button", { name: "Publicar vaga" }));
    await hirer.waitForURL("**/vagas?publicada=1");

    await goto(worker, "/vagas?function=garcom");
    const card = worker.getByRole("article").filter({ hasText: title });
    await card.waitFor();
    await layout(worker, "busca", width);
    await keyboard(worker, card.getByRole("link", { name: "Ver detalhes" }));
    await worker.getByRole("heading", { name: title }).waitFor();
    assert.doesNotMatch(await worker.locator("main").innerText(), /RESIDÊNCIA SINTÉTICA QA|Rua Comercial de Teste/);
    await layout(worker, "detalhe", width);
    await keyboard(worker, worker.getByRole("button", { name: "Demonstrar interesse" }));
    await worker.waitForURL("**/*?interesse=enviado");

    await goto(hirer, "/vagas/minhas");
    await keyboard(hirer, hirer.getByRole("article").filter({ hasText: title }).getByRole("link", { name: "Ver candidaturas" }));
    const choose = hirer.getByRole("button", { name: /selecionar.*aceite/i });
    await choose.waitFor();
    assert.doesNotMatch(await hirer.locator("main").innerText(), /RESIDÊNCIA SINTÉTICA QA/);
    await layout(hirer, "candidaturas", width);
    await keyboard(hirer, choose);
    await hirer.waitForURL("**/compromissos?selecionado=1");
    await hirer.getByText("Aguardando aceite do profissional", { exact: true }).waitFor();
    await goto(worker, "/compromissos");
    const accept = worker.getByRole("button", { name: "Aceitar o combinado" });
    await accept.waitFor();
    await layout(worker, "aceite-pendente", width);
    await keyboard(worker, accept);
    await worker.waitForURL("**/compromissos?aceito=1");
    await goto(hirer, "/compromissos");
    for (const page of [worker, hirer]) {
      await page.getByText("Confirmado pelos dois lados", { exact: true }).waitFor();
      const summary = await page.locator("main").innerText();
      assert.match(summary, /18:00 às 23:00/);
      assert.match(summary, /180,00/);
      assert.match(summary, /Centro.*Limeira|Limeira.*Centro/);
      assert.doesNotMatch(summary, /RESIDÊNCIA SINTÉTICA QA/);
    }
    await layout(hirer, "confirmado", width);
    await goto(hirer, "/vagas/mapa");
    await hirer.getByRole("heading", { name: "Google Maps ainda não está configurado" }).waitFor();
    await layout(hirer, "mapa-lista", width);
    await goto(hirer, "/avisos");
    await hirer.getByText(/desligadas nesta prévia/).waitFor();
    await layout(hirer, "push-desligado", width);
    await offline(cw, worker, width);
    console.log(`${width}px: onboarding, vaga, busca, interesse, seleção, confirmação, teclado e offline/online concluídos.`);
  } finally {
    await Promise.all([cp.close(), cw.close()]);
  }
}

async function installPwa() {
  const context = await chromium.launchPersistentContext(profile, {
    ...browserOptions, headless: process.env.VISUAL_QA_HEADED_INSTALL !== "1", viewport: null,
  });
  const manifestId = base + "/";
  let cdp;
  let installed = false;
  try {
    const page = context.pages()[0];
    await goto(page, "/");
    await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
    cdp = await context.newCDPSession(page);
    const installability = await cdp.send("Page.getInstallabilityErrors");
    assert.deepEqual(installability.installabilityErrors, []);
    await cdp.send("PWA.install", { manifestId, installUrlOrBundleUrl: manifestId });
    installed = true;
    const osState = await cdp.send("PWA.getOsAppState", { manifestId });
    checks.push({ pwa: "Chromium aceitou a instalação", osState });
    await cdp.send("PWA.changeAppUserSettings", { manifestId, displayMode: "standalone" });
    const launch = await cdp.send("PWA.launch", { manifestId });
    assert.ok(launch.targetId);
    const visibleModes = new Set();
    for (let attempt = 0; attempt < 20; attempt += 1) {
      for (const candidate of context.pages().filter((item) => item.url() === manifestId)) {
        const standalone = await candidate.evaluate(() => matchMedia("(display-mode: standalone)").matches).catch(() => false);
        visibleModes.add(standalone ? "standalone" : "browser");
        if (standalone) {
          await candidate.screenshot({ path: join(out, "desktop-pwa-instalado.png"), animations: "disabled" });
          checks.push({ pwa: "Instalação e abertura standalone pelo CDP em perfil descartável" });
          return;
        }
      }
      await delay(200);
    }
    throw new Error(`Chromium instalou e retornou um alvo, mas as páginas acessíveis em CDP reportaram: ${[...visibleModes].join(", ") || "nenhum modo"}`);
  } finally {
    if (installed) await cdp.send("PWA.uninstall", { manifestId });
    await context.close();
  }
}

let browser;
let failed = false;
try {
  for (let attempt = 0; !serverOutput.includes("Ready in"); attempt += 1) {
    assert.ok(attempt < 200 && child.exitCode === null, "servidor local isolado deve iniciar");
    await delay(100);
  }
  assert.equal((await fetch(base + "/api/health")).status, 200);
  browser = await chromium.launch(browserOptions);
  checks.push({ chromium: browser.version() });
  for (const width of process.env.VISUAL_QA_INSTALL_ONLY === "1" ? [] : [360, 1440]) {
    try {
      await journey(browser, width);
    } catch (error) {
      errors.push(`${width}px: ${error.message}`);
      failed = true;
    }
  }
  try {
    await installPwa();
  } catch (error) {
    errors.push(`Instalação PWA: ${error.message}`);
    failed = true;
  }
} finally {
  await browser?.close();
  child.kill();
  await closed;
  try {
    if (fixtureIds.length) await sql.begin(async (tx) => {
      await tx`delete from commitment_events where actor_user_id in ${tx(fixtureIds)}`;
      await tx`delete from commitments where hirer_user_id in ${tx(fixtureIds)}`;
      await tx`delete from users where id in ${tx(fixtureIds)}`;
    });
  } catch (error) {
    errors.push(`Limpeza no banco descartável: ${error.message}`);
  }
  await sql.end();
  await mkdir(out, { recursive: true });
  await writeFile(join(out, "resultado.json"), JSON.stringify({ checks, issues, errors, external: [...external] }, null, 2));
  console.log(JSON.stringify({ checks: checks.length, issues, errors, external: [...external] }, null, 2));
}
if (failed || issues.length || errors.length || external.size) process.exitCode = 1;
