import { expect, test } from "@playwright/test";
import { createHash, randomBytes } from "node:crypto";
import { resolve } from "node:path";
import { PrismaClient } from "@prisma/client";
import { PrismaClient as ControlPrismaClient } from "../../generated/control";

const control = new ControlPrismaClient({
  datasourceUrl: process.env.CONTROL_DATABASE_URL,
});
let prisma: PrismaClient;
let tenantId: string;

test.beforeAll(async () => {
  const tenant = await control.tenant.findUniqueOrThrow({
    where: { slug: "oficina-local" },
  });
  tenantId = tenant.id;
  const database = resolve(
    process.cwd(),
    process.env.NOVOMEC_DATA_ROOT || "data",
    "tenants",
    tenant.storageKey,
    "tenant.db",
  );
  prisma = new PrismaClient({
    datasourceUrl: `file:${database.replace(/\\/g, "/")}`,
  });
});

test.afterAll(async () => {
  await prisma.$disconnect();
  await control.$disconnect();
});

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
  const tireZone = page
    .getByRole("link", { name: /Pneus e rodas: 3 de 3 verificados/i })
    .first();
  await tireZone.focus();
  await tireZone.press("Enter");
  await expect(page.getByRole("heading", { name: "Pneus", exact: true })).toBeVisible();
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
      fields: {
        cliente_nome: "Cliente QA",
        cliente_email: "cliente.qa@example.com",
        cliente_telefone: "(19) 99999-0000",
        cliente_documento: "529.982.247-25",
      },
      item: { id: order.itens[0].id, valor_centavos: 25000 },
    },
  });
  expect(updateResponse.ok()).toBe(true);
  order = await updateResponse.json();

  await page.goto(`/ordem-servico/${order.id}`);
  await expect(page.getByText(order.numero)).toBeVisible();
  await expect(page.getByText("Etapa 3", { exact: true })).toBeVisible();
  const unitPrice = page.getByLabel("Valor unitário").first();
  await unitPrice.fill("0");
  await unitPrice.blur();
  await expect(page.getByText("Informe um valor maior que R$ 0,00.")).toBeVisible();
  await unitPrice.fill("25000");
  await expect(unitPrice).toHaveValue("R$ 250,00");
  await unitPrice.blur();
  await expect(page.getByText("Informe um valor maior que R$ 0,00.")).toBeHidden();
  await expect(page.getByText("R$ 250,00").last()).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Enviar orçamento pelo WhatsApp" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    ),
  ).toBe(true);
  await page.screenshot({ path: ".tmp/os-mobile.png", fullPage: true });

  const token = randomBytes(32).toString("base64url");
  const approvalSnapshot = JSON.stringify({
    numero: order.numero,
    placa: order.placa,
    veiculo: order.veiculo,
    cliente: {
      nome: order.cliente_nome,
      email: order.cliente_email,
      telefone: order.cliente_telefone,
      documento: order.cliente_documento,
    },
    odometro: order.odometro,
    relato_cliente: order.relato_cliente,
    itens: order.itens.map(
      (item: {
        tipo: string;
        descricao: string;
        quantidade: number;
        valor_centavos: number;
      }) => ({
        tipo: item.tipo,
        descricao: item.descricao,
        quantidade: item.quantidade,
        valor_centavos: item.valor_centavos,
      }),
    ),
    desconto_centavos: order.desconto_centavos,
    total_centavos: order.total_centavos,
  });
  await prisma.ordens_servico.update({
    where: { id: order.id },
    data: {
      status: "aguardando_aprovacao",
      orcamento_token_hash: createHash("sha256").update(token).digest("hex"),
      orcamento_expira_em: new Date(Date.now() + 86_400_000).toISOString(),
      aprovacao_snapshot_hash: createHash("sha256").update(approvalSnapshot).digest("hex"),
    },
  });
  await control.publicResourceToken.create({
    data: {
      tenantId,
      resourceType: "SERVICE_ORDER",
      resourceId: String(order.id),
      tokenHash: createHash("sha256").update(token).digest("hex"),
      expiresAt: new Date(Date.now() + 86_400_000),
    },
  });
  await page.context().clearCookies();
  await page.goto(`/orcamento/${token}`);
  await expect(page.getByText(order.numero)).toBeVisible();
  await expect(page.getByText("R$ 250,00").last()).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: ".tmp/orcamento-mobile.png", fullPage: true });
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Aprovar orçamento" }).click();
  await expect(page.getByRole("heading", { name: "Orçamento aprovado" })).toBeVisible();

  const relogin = await page.request.post("/api/auth/login", {
    data: { username: "qa", password: "qa-password" },
  });
  expect(relogin.ok()).toBe(true);

  for (const [action, expectedStatus] of [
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
