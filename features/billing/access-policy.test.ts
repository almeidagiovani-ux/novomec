import { describe, expect, it } from "vitest";

import { decideTenantAccess } from "./access-policy";

const now = new Date("2026-07-29T12:00:00.000Z");

describe("matriz de acesso por cobrança", () => {
  it("mantém acesso past_due enquanto o período já pago não terminou", () => {
    expect(
      decideTenantAccess(
        {
          tenantStatus: "ACTIVE",
          billingExempt: false,
          billingStatus: "PAST_DUE",
          accessUntil: new Date("2026-07-30T12:00:00.000Z"),
        },
        now,
      ),
    ).toMatchObject({ operational: true, warning: "PAST_DUE" });
  });

  it("bloqueia operação sem apagar o tenant após o período pago", () => {
    expect(
      decideTenantAccess(
        {
          tenantStatus: "PAYMENT_REQUIRED",
          billingExempt: false,
          billingStatus: "PAST_DUE",
          accessUntil: new Date("2026-07-28T12:00:00.000Z"),
        },
        now,
      ),
    ).toEqual({
      operational: false,
      billingOnly: true,
      warning: null,
      reason: "PAYMENT_REQUIRED",
    });
  });

  it("permite tenant legado explicitamente isento", () => {
    expect(
      decideTenantAccess({
        tenantStatus: "ACTIVE",
        billingExempt: true,
        billingStatus: null,
        accessUntil: null,
      }),
    ).toMatchObject({ operational: true });
  });
});
