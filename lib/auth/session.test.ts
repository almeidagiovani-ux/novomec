import { describe, expect, it } from "vitest";

import { sessionTokenHash } from "./session";

describe("opaque session token", () => {
  it("stores only a deterministic SHA-256 hash", () => {
    const token = "7Gq2qI33dX0O7V9frUIVGuIZePDjdtUHBp0bcGtRySA";
    const hash = sessionTokenHash(token);
    expect(hash).toMatch(/^[a-f0-9]{64}$/);
    expect(hash).not.toContain(token);
  });

  it("changes completely when the token is altered", () => {
    expect(sessionTokenHash("token-a")).not.toBe(sessionTokenHash("token-b"));
  });
});
