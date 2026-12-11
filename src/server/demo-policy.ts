type DemoContext = {
  development: boolean;
  enabled: boolean;
  origin: string | null;
  host: string | null;
  database: string | undefined;
};

export function demoAllowed(context: DemoContext) {
  const origin = URL.parse(context.origin ?? "");
  const database = URL.parse(context.database ?? "");
  return context.development && context.enabled &&
    origin?.protocol === "http:" &&
    ["localhost", "127.0.0.1"].includes(origin.hostname) &&
    origin.host === context.host &&
    database?.protocol === "postgres:" &&
    database.hostname === "127.0.0.1" &&
    database.pathname === "/novomec_demo";
}

export function demoAccountAllowed(isDemo: boolean, context: {
  development: boolean;
  enabled: boolean;
  appUrl: string | undefined;
  database: string | undefined;
}) {
  if (!isDemo) return true;
  const appUrl = URL.parse(context.appUrl ?? "");
  return demoAllowed({
    development: context.development,
    enabled: context.enabled,
    origin: context.appUrl ?? null,
    host: appUrl?.host ?? null,
    database: context.database,
  });
}
