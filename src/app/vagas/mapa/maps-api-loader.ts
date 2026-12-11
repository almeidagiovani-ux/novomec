export type MapsApiLoaderWindow = {
  google?: { maps?: { importLibrary?: (name: string) => Promise<unknown> } };
  gm_authFailure?: () => void;
  [key: string]: unknown;
};

export type MapsApiLoaderScript = {
  src: string;
  async: boolean;
  onerror: ((event: Event) => unknown) | null;
  setAttribute: (name: string, value: string) => void;
  getAttribute: (name: string) => string | null;
  remove: () => void;
};

export type MapsApiLoaderDocument = {
  createElement: (tag: "script") => MapsApiLoaderScript;
  head: { append: (script: MapsApiLoaderScript) => void };
  querySelector: (selector: string) => MapsApiLoaderScript | null;
};

const SCRIPT_SELECTOR = 'script[data-freelimeira-maps="true"]';

export function createMapsApiLoader(
  targetWindow: MapsApiLoaderWindow,
  targetDocument: MapsApiLoaderDocument,
  timeoutMs = 15_000,
) {
  let pending: Promise<void> | undefined;
  let sequence = 0;

  return function loadMapsApi(key: string): Promise<void> {
    if (targetWindow.google?.maps?.importLibrary) return Promise.resolve();
    if (pending) return pending;

    // A hot reload can leave a script whose callback belonged to the old
    // module instance. Remove it before retrying so only one request remains.
    const staleScript = targetDocument.querySelector(SCRIPT_SELECTOR);
    if (staleScript) {
      try {
        const oldCallback = new URL(staleScript.src).searchParams.get("callback");
        if (oldCallback && typeof targetWindow[oldCallback] === "function") delete targetWindow[oldCallback];
      } catch {
        // A malformed stale URL must not prevent a clean retry.
      }
      staleScript.onerror = null;
      staleScript.remove();
    }

    const callbackName = `__freelimeiraMapsReady_${++sequence}`;
    let script: MapsApiLoaderScript | undefined;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    let previousAuthFailure: (() => void) | undefined;
    let authFailureHandler: (() => void) | undefined;
    let settled = false;

    const attempt = new Promise<void>((resolve, reject) => {
      const cleanup = (removeScript: boolean) => {
        if (timeout !== undefined) clearTimeout(timeout);
        if (targetWindow[callbackName] === onReady) delete targetWindow[callbackName];
        if (authFailureHandler && targetWindow.gm_authFailure === authFailureHandler) {
          targetWindow.gm_authFailure = previousAuthFailure;
        }
        if (script) {
          script.onerror = null;
          if (removeScript) script.remove();
        }
      };

      const fail = (reason: Error) => {
        if (settled) return;
        settled = true;
        cleanup(true);
        reject(reason);
      };

      const onReady = () => {
        if (!targetWindow.google?.maps?.importLibrary) {
          fail(new Error("O Google Maps acionou o callback sem disponibilizar importLibrary."));
          return;
        }
        if (settled) return;
        settled = true;
        cleanup(false);
        resolve();
      };

      previousAuthFailure = targetWindow.gm_authFailure;
      authFailureHandler = () => {
        try {
          previousAuthFailure?.();
        } finally {
          fail(new Error("O Google Maps recusou a configuração. Confira a chave, as restrições do projeto e o ID do mapa."));
        }
      };
      targetWindow.gm_authFailure = authFailureHandler;
      targetWindow[callbackName] = onReady;

      script = targetDocument.createElement("script");
      script.async = true;
      script.setAttribute("data-freelimeira-maps", "true");
      script.onerror = () => fail(new Error("Não foi possível carregar o Google Maps. Confira a chave e as restrições do projeto."));

      timeout = setTimeout(
        () => fail(new Error("O carregamento do Google Maps excedeu o tempo limite. Você pode tentar novamente.")),
        timeoutMs,
      );

      const query = new URLSearchParams({
        key,
        v: "weekly",
        loading: "async",
        callback: callbackName,
      });
      script.src = `https://maps.googleapis.com/maps/api/js?${query.toString()}`;

      try {
        targetDocument.head.append(script);
      } catch {
        fail(new Error("Não foi possível iniciar o carregamento do Google Maps."));
      }
    });

    const tracked = attempt.catch((error: unknown) => {
      if (pending === tracked) pending = undefined;
      throw error;
    });
    pending = tracked;
    return tracked;
  };
}

let browserLoader: ((key: string) => Promise<void>) | undefined;

export function loadGoogleMapsApi(key: string) {
  if (!browserLoader) {
    browserLoader = createMapsApiLoader(
      window as unknown as MapsApiLoaderWindow,
      document as unknown as MapsApiLoaderDocument,
    );
  }
  return browserLoader(key);
}
