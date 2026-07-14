type LogLevel = "info" | "warn" | "error";

type DiagnosticEvent = {
  category: "api" | "curation" | "database";
  operation: string;
  requestId: string;
  result: "success" | "not_found" | "rejected" | "unavailable" | "error";
  durationMs: number;
  errorCode?: string;
};

export function logDiagnostic(level: LogLevel, event: DiagnosticEvent): void {
  const payload = JSON.stringify({
    timestamp: new Date().toISOString(),
    ...event,
    durationMs: Math.round(event.durationMs),
  });

  if (level === "error") console.error(payload);
  else if (level === "warn") console.warn(payload);
  else console.info(payload);
}
