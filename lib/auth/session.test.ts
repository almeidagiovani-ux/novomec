import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  createSessionToken,
  verifySessionToken,
} from "./session";

const originalSecret = process.env.NOVOMEC_AUTH_SECRET;

describe("auth session", () => {
  beforeEach(() => {
    process.env.NOVOMEC_AUTH_SECRET =
      "qa-session-secret-with-at-least-thirty-two-characters";
  });

  afterEach(() => {
    if (originalSecret === undefined) delete process.env.NOVOMEC_AUTH_SECRET;
    else process.env.NOVOMEC_AUTH_SECRET = originalSecret;
  });

  it("creates and verifies a signed session", () => {
    const now = Date.UTC(2026, 6, 23, 12);
    const token = createSessionToken("amaro", now, 3600);

    expect(verifySessionToken(token, now + 1_000)?.username).toBe("amaro");
  });

  it("rejects tampered and expired sessions", () => {
    const now = Date.UTC(2026, 6, 23, 12);
    const token = createSessionToken("james", now, 1);

    expect(verifySessionToken(`${token}x`, now)).toBeNull();
    expect(verifySessionToken(token, now + 2_000)).toBeNull();
  });
});
