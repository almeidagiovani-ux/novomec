import { expect, test } from "@playwright/test";

test("fluxo mobile transforma consulta persistida em checklist e ordem de servico", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const login = await page.request.post("/api/auth/login", {
    data: { username: "qa", password: "qa-password" },
  });
  expect(login.ok()).toBe(true);

  const checklistResponse = await page.request.post("/api/checklists", {
    data: { placa: "DKE0G96" },
  });
  expect(checklistResponse.ok()).toBe(true);
  const checklist = await checklistResponse.json();

  for (const [index, item] of checklist.itens.entries()) {
    const response = await page.request.patch(`/api/checklists/${checklist.id}`, {
      data: {
        item: {
          id: item.id,
          status: index === 0 ? "atencao" : "ok",
          observacao: index === 0 ? "Confirmar troca com o cliente" : null,
        },
      },
    });
    expect(response.ok()).toBe(true);
  }
  expect(
    (
      await page.request.patch(`/api/checklists/${checklist.id}`, {
        data: { action: "concluir" },
      })
    ).ok(),
  ).toBe(true);

  await page.goto(`/checklist/${checklist.id}`);
  await expect(page.getByText("Etapa 2", { exact: true })).toBeVisible();
  await expect(page.getByText("100%")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Transformar em ordem de serviço" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    ),
  ).toBe(true);
  await page.screenshot({ path: ".tmp/checklist-mobile.png", fullPage: true });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.reload();
  await expect(
    page.getByRole("img", { name: "Automóvel interativo com as áreas do checklist" }),
  ).toBeVisible();
  await page
    .getByRole("link", { name: /Pneus e rodas: 3 de 3 verificados/i })
    .first()
    .click({ position: { x: 26, y: 12 } });
  await expect(page).toHaveURL(/#pneus-e-rodas$/);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    ),
  ).toBe(true);
  await page.screenshot({ path: ".tmp/checklist-desktop.png", fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });

  const orderResponse = await page.request.post("/api/ordens-servico", {
    data: { checklist_id: checklist.id },
  });
  expect(orderResponse.ok()).toBe(true);
  let order = await orderResponse.json();
  expect(order.itens).toHaveLength(1);

  const updateResponse = await page.request.patch(`/api/ordens-servico/${order.id}`, {
    data: {
      fields: { cliente_nome: "Cliente QA" },
      item: { id: order.itens[0].id, valor_centavos: 25000 },
    },
  });
  expect(updateResponse.ok()).toBe(true);
  order = await updateResponse.json();

  await page.goto(`/ordem-servico/${order.id}`);
  await expect(page.getByText(order.numero)).toBeVisible();
  await expect(page.getByText("Etapa 3", { exact: true })).toBeVisible();
  await expect(page.getByText("R$ 250,00").last()).toBeVisible();
  await expect(page.getByRole("button", { name: "Solicitar aprovação" })).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    ),
  ).toBe(true);
  await page.screenshot({ path: ".tmp/os-mobile.png", fullPage: true });

  for (const [action, expectedStatus] of [
    ["solicitar_aprovacao", "aguardando_aprovacao"],
    ["aprovar", "aprovada"],
    ["iniciar", "em_execucao"],
    ["concluir", "concluida"],
  ] as const) {
    const transition = await page.request.patch(`/api/ordens-servico/${order.id}`, {
      data: { action },
    });
    expect(transition.ok()).toBe(true);
    expect((await transition.json()).status).toBe(expectedStatus);
  }
});
