import { expect, test } from "@playwright/test";

test("cadastro ativa e provisiona uma nova oficina no celular", async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/cadastro");

  await page.getByLabel("Nome da oficina").fill("Oficina Cadastro QA");
  await page.getByLabel("Seu nome").fill("Responsável QA");
  await page.getByLabel("E-mail").fill("cadastro.qa@example.com");
  await page.getByLabel("Telefone").fill("11999990000");
  for (const checkbox of await page.getByRole("checkbox").all()) {
    await checkbox.check();
  }
  const registrationResponsePromise = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/registration") &&
      response.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Confirmar e-mail" }).click();
  const registrationResponse = await registrationResponsePromise;
  expect(
    registrationResponse.ok(),
    await registrationResponse.text(),
  ).toBe(true);
  await expect(page).toHaveURL(/\/ativar\?/);
  const intentId = new URL(page.url()).searchParams.get("intent");
  expect(intentId).toBeTruthy();

  const mailboxResponse = await page.request.get("/api/dev/mailbox");
  expect(mailboxResponse.ok()).toBe(true);
  const messages = (await mailboxResponse.json()) as Array<{
    recipient: string;
    code: string | null;
  }>;
  const activation = messages.find((message) =>
    message.recipient.endsWith("@example.com"),
  );
  expect(activation?.code).toMatch(/^\d{6}$/);

  await page.getByLabel("Código de seis dígitos").fill(activation!.code!);
  await page.getByRole("button", { name: "Confirmar código" }).click();
  await expect(page).toHaveURL(/\/criar-senha\?token=/, { timeout: 30_000 });
  const passwordToken = new URL(page.url()).searchParams.get("token");
  const activationReplay = await page.request.post("/api/activation/verify", {
    data: { intentId, code: activation!.code },
  });
  expect(activationReplay.ok()).toBe(true);
  expect((await activationReplay.json()).passwordToken).toBe(passwordToken);

  const password = "senha-qa-2026-segura";
  await page.getByLabel("Crie sua senha").fill(password);
  await page.getByLabel("Confirme a senha").fill(password);
  await page.getByRole("button", { name: "Criar senha e continuar" }).click();

  await expect(page).toHaveURL("/cobranca", { timeout: 60_000 });
  await expect(page.getByRole("heading", { name: "Novomec Essencial" })).toBeVisible();
  await expect(page.getByText("R$ 127,00")).toBeVisible();
  await expect(page.getByText("Dados da oficina")).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    ),
  ).toBe(true);
});
