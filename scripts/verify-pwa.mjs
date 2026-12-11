import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import vm from "node:vm";

const root = process.cwd();
const origin = process.env.VERIFY_ORIGIN ?? "http://127.0.0.1:3000";
const originUrl = new URL(origin);
assert.equal(originUrl.protocol, "http:", "a verificação HTTP local usa loopback");
assert.ok(["127.0.0.1", "localhost"].includes(originUrl.hostname), "PWA de verificação restrita a loopback");

const workerSource = await readFile(path.join(root, "public/sw.js"), "utf8");
const offlineMarkup = await readFile(path.join(root, "public/offline.html"), "utf8");
const listeners = new Map();
const stores = new Map([
  ["freelimeira-pwa-shell-v0", new Map([["/legacy", new Response("old")]])],
  ["outro-aplicativo", new Map([["/preserve", new Response("keep")]])],
]);
const cachedWrites = [];
let networkOffline = false;
let skippedWaiting = false;
let claimed = false;
const shownNotifications = [];
const navigatedClients = [];
const fakeWindowClient = {
  url: `${origin}/conta`,
  async navigate(url) { this.url = url; navigatedClients.push(url); return this; },
  async focus() { return this; },
};

function cacheKey(input) {
  const value = typeof input === "string" ? input : input.url;
  return new URL(value, origin).pathname;
}

async function fakeFetch(input) {
  if (networkOffline) throw new Error("synthetic offline connection");
  const pathname = cacheKey(input);
  if (pathname === "/offline.html") {
    return new Response(offlineMarkup, { headers: { "Content-Type": "text/html; charset=utf-8" } });
  }
  if (pathname === "/avisos") {
    return new Response("<html>private authenticated page</html>", { headers: { "Content-Type": "text/html; charset=utf-8" } });
  }
  return new Response(`synthetic asset ${pathname}`, { headers: { "Content-Type": pathname.endsWith(".png") ? "image/png" : "application/octet-stream" } });
}

function cacheApi(name) {
  if (!stores.has(name)) stores.set(name, new Map());
  const entries = stores.get(name);
  return {
    async addAll(urls) {
      for (const url of urls) {
        const response = await fakeFetch(url);
        entries.set(cacheKey(url), response.clone());
        cachedWrites.push({ cache: name, path: cacheKey(url) });
      }
    },
    async match(input) { return entries.get(cacheKey(input))?.clone(); },
    async put(input, response) {
      entries.set(cacheKey(input), response.clone());
      cachedWrites.push({ cache: name, path: cacheKey(input) });
    },
  };
}

const fakeCaches = {
  async open(name) { return cacheApi(name); },
  async keys() { return [...stores.keys()]; },
  async delete(name) { return stores.delete(name); },
};
const fakeSelf = {
  location: { origin },
  registration: { async showNotification(title, options) { shownNotifications.push({ title, options }); } },
  clients: {
    async claim() { claimed = true; },
    async matchAll() { return [fakeWindowClient]; },
    async openWindow(url) { navigatedClients.push(url); return fakeWindowClient; },
  },
  addEventListener(name, handler) { listeners.set(name, handler); },
  async skipWaiting() { skippedWaiting = true; },
};

vm.runInNewContext(workerSource, { self: fakeSelf, caches: fakeCaches, fetch: fakeFetch, URL, Response });

async function runLifecycle(name) {
  let task;
  listeners.get(name)?.({ waitUntil(promise) { task = Promise.resolve(promise); } });
  assert.ok(task, `${name} waits for its cache lifecycle work`);
  await task;
}

await runLifecycle("install");
const currentCacheName = [...stores.keys()].find((name) => name.startsWith("freelimeira-pwa-shell-v") && name !== "freelimeira-pwa-shell-v0");
assert.ok(currentCacheName, "install created the current app cache");
assert.equal(skippedWaiting, true, "new worker can activate immediately");
const currentStore = stores.get(currentCacheName);
const expectedAssets = ["/offline.html", "/manifest.webmanifest", "/icons/pwa-192.png", "/icons/pwa-512.png", "/icons/apple-touch-icon.png"];
assert.deepEqual([...currentStore.keys()].sort(), [...expectedAssets].sort(), "install caches only the offline page and required public shell assets");

await runLifecycle("activate");
assert.equal(stores.has("freelimeira-pwa-shell-v0"), false, "activation removes older caches owned by this app");
assert.equal(stores.has("outro-aplicativo"), true, "activation preserves unrelated Cache Storage");
assert.equal(claimed, true, "active worker takes control of current tabs");

async function fetchThroughWorker(request) {
  let result;
  listeners.get("fetch")?.({ request, respondWith(value) { result = Promise.resolve(value); } });
  return result;
}

const privateNavigation = await fetchThroughWorker({ method: "GET", mode: "navigate", url: `${origin}/avisos` });
assert.ok(privateNavigation, "same-origin page navigations use network-first handling");
assert.match(await privateNavigation.text(), /private authenticated page/);
assert.equal(currentStore.has("/avisos"), false, "authenticated HTML never enters Cache Storage");

networkOffline = true;
const offlineNavigation = await fetchThroughWorker({ method: "GET", mode: "navigate", url: `${origin}/conversas/fixture-privada` });
const offlineHtml = await offlineNavigation.text();
assert.match(offlineHtml, /Sem conexão agora/);
assert.match(offlineHtml, /dados pessoais não são guardados/);
assert.equal(currentStore.has("/conversas/fixture-privada"), false);

const cachedIcon = await fetchThroughWorker({ method: "GET", mode: "cors", url: `${origin}/icons/pwa-192.png` });
assert.ok(cachedIcon, "approved public icon is available from cache offline");
assert.equal((await cachedIcon.text()).startsWith("synthetic asset /icons/pwa-192.png"), true);

for (const request of [
  { method: "GET", mode: "cors", url: `${origin}/api/conta` },
  { method: "GET", mode: "cors", url: `${origin}/conversas?_rsc=private` },
  { method: "GET", mode: "cors", url: `${origin}/freelancer-limeira-hero.png` },
  { method: "POST", mode: "cors", url: `${origin}/api/auth/session` },
]) {
  assert.equal(await fetchThroughWorker(request), undefined, `${new URL(request.url).pathname} is not handled or cached`);
}
assert.equal(cachedWrites.some((entry) => entry.path.startsWith("/api/") || entry.path.startsWith("/conversas") || entry.path.includes("freelancer-limeira")), false);

let pushTask;
listeners.get("push")?.({
  data: { json: () => ({ title: "PRIVATE SENTINEL", body: "private body", url: "https://attacker.invalid/" }) },
  waitUntil(promise) { pushTask = Promise.resolve(promise); },
});
await pushTask;
assert.deepEqual(shownNotifications.map(({ title }) => title), ["Freela Limeira"], "push always displays a fixed title and ignores supplied data");
assert.equal(shownNotifications[0].options.body, "Você tem um novo aviso. Abra o app para conferir.");
assert.equal(shownNotifications[0].options.data.path, "/avisos");
assert.doesNotMatch(JSON.stringify(shownNotifications), /PRIVATE SENTINEL|private body|attacker\.invalid/);

let clickTask;
let notificationClosed = false;
listeners.get("notificationclick")?.({
  notification: { data: { path: "https://attacker.invalid/" }, close() { notificationClosed = true; } },
  waitUntil(promise) { clickTask = Promise.resolve(promise); },
});
await clickTask;
assert.equal(notificationClosed, true);
assert.deepEqual(navigatedClients, [`${origin}/avisos`], "notification clicks navigate only to the internal avisos route");

const manifestResponse = await fetch(new URL("/manifest.webmanifest", origin));
assert.equal(manifestResponse.status, 200, "manifest is served by the local app");
const manifest = await manifestResponse.json();
assert.equal(manifest.display, "standalone");
assert.equal(manifest.start_url, "/");
assert.ok(manifest.icons.some((icon) => icon.sizes === "192x192"));
assert.ok(manifest.icons.some((icon) => icon.sizes === "512x512"));

const swResponse = await fetch(new URL("/sw.js", origin));
assert.equal(swResponse.status, 200, "service worker is served by the local app");
assert.match(swResponse.headers.get("content-type") ?? "", /javascript/);
const servedWorker = await swResponse.text();
assert.match(servedWorker, /const CACHE_NAME = .*v1/);

const offlineResponse = await fetch(new URL("/offline.html", origin));
assert.equal(offlineResponse.status, 200);
assert.match(offlineResponse.headers.get("content-type") ?? "", /text\/html/);
const servedOffline = await offlineResponse.text();
assert.match(servedOffline, /Sem conexão agora/);
assert.doesNotMatch(servedOffline, /demo-trabalhador|demo-contratante|@example|token|R\$|wa\.me/i);

for (const iconPath of ["/icons/pwa-192.png", "/icons/pwa-512.png", "/icons/apple-touch-icon.png"]) {
  const iconResponse = await fetch(new URL(iconPath, origin));
  assert.equal(iconResponse.status, 200, `${iconPath} is served`);
  assert.match(iconResponse.headers.get("content-type") ?? "", /image\/png/);
  assert.ok(Number(iconResponse.headers.get("content-length") ?? "0") > 100);
}

console.log("PWA validada sem navegador: manifest/ícones/worker via HTTP; offline genérico; HTML autenticado/API/sessão fora do cache; atualização limpa somente caches antigos do próprio app e preserva caches alheios.");
