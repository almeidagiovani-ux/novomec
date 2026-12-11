import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createMapsApiLoader,
  type MapsApiLoaderDocument,
  type MapsApiLoaderScript,
  type MapsApiLoaderWindow,
} from "../src/app/vagas/mapa/maps-api-loader.ts";

type FakeScript = MapsApiLoaderScript & {
  attributes: Map<string, string>;
  removed: boolean;
};

function createHarness(timeoutMs = 100) {
  const targetWindow: MapsApiLoaderWindow = {};
  const scripts: FakeScript[] = [];
  const targetDocument: MapsApiLoaderDocument = {
    createElement: () => {
      const attributes = new Map<string, string>();
      const script: FakeScript = {
        src: "",
        async: false,
        onerror: null,
        attributes,
        removed: false,
        setAttribute: (name, value) => attributes.set(name, value),
        getAttribute: (name) => attributes.get(name) ?? null,
        remove: () => { script.removed = true; },
      };
      scripts.push(script);
      return script;
    },
    head: { append: () => undefined },
    querySelector: (selector) => selector === 'script[data-freelimeira-maps="true"]'
      ? scripts.find((script) => !script.removed && script.getAttribute("data-freelimeira-maps") === "true") ?? null
      : null,
  };
  const load = createMapsApiLoader(targetWindow, targetDocument, timeoutMs);
  return { targetWindow, scripts, load };
}

function triggerReady(targetWindow: MapsApiLoaderWindow, script: FakeScript) {
  targetWindow.google = { maps: { importLibrary: async () => ({}) } };
  const callbackName = new URL(script.src).searchParams.get("callback");
  assert.ok(callbackName, "script must have a unique callback parameter");
  const callback = targetWindow[callbackName];
  assert.equal(typeof callback, "function");
  (callback as () => void)();
}

test("aguarda o callback async do Maps em vez do evento load do script", async () => {
  const { targetWindow, scripts, load } = createHarness();
  let settled = false;
  const loading = load("fake-key").then(() => { settled = true; });
  const script = scripts[0];
  assert.ok(script);
  assert.equal(script.async, true);
  assert.equal(new URL(script.src).searchParams.get("loading"), "async");
  assert.equal((script as FakeScript & { onload?: unknown }).onload, undefined);
  assert.equal(settled, false);

  triggerReady(targetWindow, script);
  await loading;
  assert.equal(settled, true);
  const callbackName = new URL(script.src).searchParams.get("callback")!;
  assert.equal(targetWindow[callbackName], undefined, "callback global must be removed after success");
  assert.equal(script.removed, false, "successful script remains loaded");
});

test("rejeita callback prematuro, limpa a tentativa e permite retry quando a API estiver pronta", async () => {
  const { targetWindow, scripts, load } = createHarness();
  const firstAttempt = load("fake-key");
  const firstScript = scripts[0]!;
  const firstCallbackName = new URL(firstScript.src).searchParams.get("callback")!;
  const firstCallback = targetWindow[firstCallbackName];
  assert.equal(typeof firstCallback, "function");

  // Reproduz a corrida reportada: o callback global chega antes de
  // google.maps.importLibrary estar disponível.
  (firstCallback as () => void)();
  await assert.rejects(firstAttempt, /callback sem disponibilizar importLibrary/);
  assert.equal(firstScript.removed, true);
  assert.equal(targetWindow[firstCallbackName], undefined);

  const retry = load("fake-key");
  assert.equal(scripts.length, 2);
  assert.equal(scripts.filter((script) => !script.removed).length, 1);
  triggerReady(targetWindow, scripts[1]!);
  await retry;
});

test("falha de rede limpa o script e permite retry sem duplicar requisições ativas", async () => {
  const { targetWindow, scripts, load } = createHarness();
  const firstAttempt = load("fake-key");
  const firstScript = scripts[0]!;
  firstScript.onerror?.(new Event("error"));
  await assert.rejects(firstAttempt, /Não foi possível carregar/);
  assert.equal(firstScript.removed, true);

  const retry = load("fake-key");
  assert.equal(scripts.length, 2);
  assert.equal(scripts.filter((script) => !script.removed).length, 1);
  triggerReady(targetWindow, scripts[1]!);
  await retry;
});

test("callback authFailure rejeita com mensagem clara e deixa retry possível", async () => {
  const { targetWindow, scripts, load } = createHarness();
  let priorFailureCalled = false;
  targetWindow.gm_authFailure = () => { priorFailureCalled = true; };
  const firstAttempt = load("fake-key");
  targetWindow.gm_authFailure?.();
  await assert.rejects(firstAttempt, /recusou a configuração/);
  assert.equal(priorFailureCalled, true);
  assert.equal(scripts[0]!.removed, true);

  const retry = load("fake-key");
  assert.equal(scripts.filter((script) => !script.removed).length, 1);
  triggerReady(targetWindow, scripts[1]!);
  await retry;
});

test("timeout limpa callback/script e o retry não duplica a tentativa expirada", async () => {
  const { targetWindow, scripts, load } = createHarness(10);
  const firstAttempt = load("fake-key");
  await assert.rejects(firstAttempt, /tempo limite/);
  const firstScript = scripts[0]!;
  assert.equal(firstScript.removed, true);
  const firstCallback = new URL(firstScript.src).searchParams.get("callback")!;
  assert.equal(targetWindow[firstCallback], undefined);

  const retry = load("fake-key");
  assert.equal(scripts.length, 2);
  assert.equal(scripts.filter((script) => !script.removed).length, 1);
  triggerReady(targetWindow, scripts[1]!);
  await retry;
});
