export const loginModesCookie = "freelime-login-modes";

export type AccountMode = "worker" | "hirer";
export type LoginModes = { worker: true; hirer: false } | { worker: false; hirer: true };

export function accountModeOf({ worker, hirer }: { worker: boolean; hirer: boolean }): AccountMode | null {
  if (worker === hirer) return null;
  return worker ? "worker" : "hirer";
}

export function readAccountMode(formData: FormData): AccountMode | null {
  if (formData.has("mode-worker") || formData.has("mode-hirer")) return null;
  const values = formData.getAll("mode");
  const mode = values[0];
  return values.length === 1 && (mode === "worker" || mode === "hirer") ? mode : null;
}

export function encodeLoginMode(mode: AccountMode) {
  return mode === "worker" ? "10" : "01";
}

export function decodeLoginModes(value: string | undefined): LoginModes | null {
  if (value === "10") return { worker: true, hirer: false };
  if (value === "01") return { worker: false, hirer: true };
  return null;
}
