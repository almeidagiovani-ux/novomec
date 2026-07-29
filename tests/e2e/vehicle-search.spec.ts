import { expect, test } from "@playwright/test";

const unavailable = {
  estado: "indisponivel",
  confianca: "baixa",
  pontuacao: null,
  motivos: ["nenhuma fonte compativel"],
  fontes: [],
  conflitos: [],
};

test.beforeEach(async ({ page }, testInfo) => {
  if (
    testInfo.title.startsWith("login ") ||
    testInfo.title.startsWith("landing ")
  ) {
    return;
  }
  const response = await page.request.post("/api/auth/login", {
    data: { username: "qa", password: "qa-password" },
  });
  expect(response.ok()).toBe(true);
});

test("login protege a aplicacao e aceita credencial valida", async ({ page }) => {
  await page.goto("/consulta");
  await expect(page).toHaveURL(/\/login(?:\?|$)/);
  await expect(page.getByRole("heading", { name: "Acesso à oficina" })).toBeVisible();

  await page.getByLabel("E-mail ou usuário").fill("qa");
  const passwordField = page.getByRole("textbox", {
    name: "Senha",
    exact: true,
  });
  await passwordField.fill("senha-incorreta");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByText("Usuário ou senha incorretos.")).toBeVisible();

  await passwordField.fill("qa-password");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL("/consulta");
  await expect(page.getByLabel("Placa do veiculo")).toBeVisible();
});

test("landing apresenta a marca e conduz ao login no celular", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/");

  await expect(page.getByRole("heading", { name: "Novomec" })).toBeVisible();
  await expect(page.locator("header svg.lucide-car-front")).toBeVisible();
  await page.getByRole("link", { name: "Entrar na oficina" }).click();
  await expect(page).toHaveURL("/login");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});

test("consulta principal apresenta a evidencia deterministica", async ({ page }) => {
  await page.route("**/api/consulta/ABC1D23", async (route) => {
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        fonte: "api",
        placa: "ABC1D23",
        marca: "MARCA QA",
        modelo: "MODELO QA LX",
        motor: "1.5 16V",
        ano_modelo: 2024,
        ano_fabricacao: 2023,
        cor: "PRATA",
        combustivel: "Flex",
        modelo_fipe: "MODELO QA LX 1.5 16V 4p",
        codigo_fipe: "999999-9",
        valor_fipe: "R$ 99.999,00",
        mes_referencia: "julho de 2026",
        filtro_encontrado: true,
        filtros: {
          aplicacao_display: "MARCA QA MODELO QA LX | Motor: 1.5 16V | 2024-2024",
          origem: "catalogo_local",
          nivel_confianca: "alta",
          match_score: 100,
          filtros: { oleo: { codigo: "QA100" } },
        },
        lubrificantes: {
          oleo: {
            viscosity: "5W-30",
            capacityL: 4.5,
            certification: "NORMA QA-1",
            verificado: true,
            viscosidade_verificada: true,
            capacidade_verificada: true,
            fonte: "Fonte sintetica controlada",
          },
        },
        ia: null,
        curadoria: {
          motor: "deterministico-v1",
          filtros: {
            estado: "confirmado",
            confianca: "alta",
            pontuacao: 100,
            motivos: ["aplicacao exata"],
            fontes: [{ nome: "catalogo QA", versao: "QA-1", verificado: true }],
            conflitos: [],
          },
          oleo: {
            estado: "confirmado",
            confianca: "alta",
            pontuacao: 100,
            motivos: ["aplicacao exata"],
            fontes: [
              { nome: "Fonte sintetica controlada", versao: "QA-1", verificado: true },
            ],
            conflitos: [],
          },
        },
      }),
    });
  });

  await page.goto("/consulta");
  await expect(page.locator("header svg.lucide-car-front")).toBeVisible();
  await page.getByLabel("Placa do veiculo").fill("ABC1D23");
  await page.getByRole("button", { name: "Consultar" }).click();

  await expect(page.getByText("MODELO QA LX", { exact: true })).toBeVisible();
  await expect(page.getByText("5W-30")).toBeVisible();
  await expect(page.getByText("4,5 L")).toBeVisible();
  await expect(page.getByText("MODELO QA LX 1.5 16V 4p")).toBeVisible();
  await expect(page.getByText("999999-9")).toBeVisible();
  await expect(page.getByText("R$ 99.999,00")).toBeVisible();
  await expect(page.getByText("julho de 2026")).toBeVisible();
  await expect(page.getByText(/nenhuma IA define filtro/i)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});

test("motocicleta apresenta oleo curado sem link externo ou alerta de filtro", async ({ page }) => {
  await page.route("**/api/consulta/CBT2F90", async (route) => {
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        fonte: "cache",
        placa: "CBT2F90",
        marca: "HONDA",
        modelo: "HONDA/CG 125 TITAN",
        motor: "124,1 CM3, 4T, MONOCILINDRICO OHV",
        ano_modelo: 1997,
        ano_fabricacao: 1997,
        filtro_encontrado: true,
        filtros: {
          aplicacao_display: "HONDA CG125 FAN / TITAN / CARGO | 1995-2007",
          origem: "catalogo_local",
          nivel_confianca: "alta",
          match_score: 90,
          filtros: {
            ar_motor: { codigo: "ARM443/1" },
            combustivel: { codigo: "GU87" },
          },
        },
        lubrificantes: {
          oleo: {
            viscosity: "SAE 20W-50",
            capacityL: 0.8,
            certification: "API-SF",
            verificado: true,
            viscosidade_verificada: true,
            capacidade_verificada: true,
            fonte: "Manual tecnico Honda, pagina 28",
            motorizacao: "124,1 CM3, 4T, MONOCILINDRICO OHV",
          },
        },
        evidencias_tecnicas: null,
        ia: null,
        curadoria: {
          motor: "deterministico-v1",
          filtros: {
            ...unavailable,
            estado: "confirmado",
            confianca: "alta",
            pontuacao: 90,
          },
          oleo: {
            ...unavailable,
            estado: "confirmado",
            confianca: "alta",
            pontuacao: 95,
          },
        },
      }),
    });
  });

  await page.goto("/consulta");
  await page.getByLabel("Placa do veiculo").fill("CBT2F90");
  await page.getByRole("button", { name: "Consultar" }).click();

  await expect(page.getByText("SAE 20W-50")).toBeVisible();
  await expect(page.getByText("0,8 L")).toBeVisible();
  await expect(page.getByText("API-SF")).toBeVisible();
  await expect(page.getByText("124,1 CM3, 4T, MONOCILINDRICO OHV", { exact: true })).toBeVisible();
  await expect(page.getByText("ARM443/1", { exact: true })).toBeVisible();
  await expect(page.getByText("GU87", { exact: true })).toBeVisible();
  await expect(page.getByText(/filtro de oleo nao identificado/i)).toHaveCount(0);
  await expect(page.getByText(/manual tecnico honda/i)).toHaveCount(0);
  await expect(page.locator('a[href^="http"]')).toHaveCount(0);
});

test("referencia consolidada preenche os campos e pede conferencia", async ({ page }) => {
  await page.route("**/api/consulta/NFR7I48", async (route) => {
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        fonte: "cache",
        placa: "NFR7I48",
        marca: "VOLKSWAGEN",
        modelo: "VW/FOX 1.6",
        motor: "1.6 8V",
        ano_modelo: 2004,
        ano_fabricacao: 2004,
        filtro_encontrado: true,
        filtros: {
          aplicacao_display: "VOLKSWAGEN VW/FOX 1.6 | Motor identificado: 1.6 8V | 2004",
          origem: "catalogo_local",
          nivel_confianca: "media",
          match_score: 90,
          filtros: { oleo: { codigo: "PSL560" } },
        },
        lubrificantes: {
          oleo: {
            viscosity: "SAE 5W-40",
            capacityL: 4,
            certification: "API-SN; VW 502 00 / 505 00",
            verificado: false,
            viscosidade_verificada: true,
            capacidade_verificada: false,
            aviso:
              "Referencia tecnica consolidada para a mesma familia de motor. Confira a aplicacao no manual do veiculo antes da troca.",
          },
        },
        ia: null,
        curadoria: {
          motor: "deterministico-v1",
          filtros: { ...unavailable, estado: "recomendado", confianca: "media", pontuacao: 90 },
          oleo: { ...unavailable, estado: "recomendado", confianca: "media", pontuacao: 85 },
        },
      }),
    });
  });

  await page.goto("/consulta");
  await page.getByLabel("Placa do veiculo").fill("NFR7I48");
  await page.getByRole("button", { name: "Consultar" }).click();

  await expect(page.getByText("SAE 5W-40")).toBeVisible();
  await expect(page.getByText("4,0 L", { exact: true })).toBeVisible();
  await expect(page.getByText("API-SN; VW 502 00 / 505 00")).toBeVisible();
  await expect(page.getByText("1.6 8V", { exact: true })).toBeVisible();
  await expect(page.getByText(/confira a aplicacao no manual/i)).toBeVisible();
  await expect(page.getByText("Indisponivel", { exact: true })).toHaveCount(0);
  await expect(page.locator('a[href^="http"]')).toHaveCount(0);
});

test("conflito tecnico e exibido e nao vira recomendacao", async ({ page }) => {
  await page.route("**/api/consulta/ABC1D23", async (route) => {
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        fonte: "cache",
        placa: "ABC1D23",
        marca: "MARCA QA",
        modelo: "MODELO QA",
        ano_modelo: 2024,
        filtro_encontrado: false,
        filtros: null,
        lubrificantes: null,
        ia: null,
        curadoria: {
          motor: "deterministico-v1",
          filtros: unavailable,
          oleo: {
            ...unavailable,
            estado: "conflito",
            conflitos: ["Fonte A x Fonte B: capacidade divergente"],
          },
        },
      }),
    });
  });

  await page.goto("/consulta");
  await page.getByLabel("Placa do veiculo").fill("ABC1D23");
  await page.getByRole("button", { name: "Consultar" }).click();

  await expect(page.getByText("Especificacao de oleo indisponivel")).toBeVisible();
  await expect(page.getByText(/capacidade divergente/)).toBeVisible();
  await expect(page.getByText("5W-30")).toHaveCount(0);
});

test("manual de ano proximo preenche os campos com aviso de conferencia", async ({ page }) => {
  await page.route("**/api/consulta/MYI6C06", async (route) => {
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        fonte: "cache",
        placa: "MYI6C06",
        marca: "CHEVROLET",
        modelo: "GM/ZAFIRA ELITE",
        motor: "2.0 8V e 16V",
        ano_modelo: 2005,
        ano_fabricacao: 2004,
        filtro_encontrado: true,
        filtros: { filtros: { oleo: { codigo: "PSL619" } } },
        lubrificantes: {
          oleo: {
            viscosity: "SAE 5W-30",
            capacityL: 4.5,
            certification: "API-SJ ou superior; abastecimento de fabrica API-SL",
            verificado: false,
            viscosidade_verificada: false,
            capacidade_verificada: false,
            aviso:
              "Referencia tecnica compativel. Confira a aplicacao no manual do ano do veiculo antes da troca.",
          },
        },
        evidencias_tecnicas: {
          oleo: [
            {
              id: "zafira-2008",
              estado: "fonte_oficial_proxima",
              confianca: "media",
              viscosidade_referencia: "SAE 5W-30",
              viscosidades_alternativas: ["SAE 15W-40"],
              capacidade_com_filtro_l: 4.5,
              capacidade_sem_filtro_l: 4.25,
              certificacao: "API-SJ ou superior; abastecimento de fabrica API-SL",
              aplicabilidade: "Manual oficial de ano proximo (2008); aplicabilidade ao ano 2005 precisa de confirmacao.",
              fonte: {
                id: "manual-zafira",
                fabricante: "GENERAL MOTORS DO BRASIL",
                titulo: "Manual do Proprietario Chevrolet Zafira 2008",
                url: "https://www.chevrolet.com.br/manual-zafira-2008.pdf",
                pagina_inicio: 130,
                pagina_fim: 133,
                oficial: true,
                consultado_em: "2026-07-14",
              },
            },
          ],
        },
        ia: null,
        curadoria: {
          motor: "deterministico-v1",
          filtros: { ...unavailable, estado: "confirmado", confianca: "alta", pontuacao: 100 },
          oleo: { ...unavailable, estado: "recomendado", confianca: "media", pontuacao: 70 },
        },
      }),
    });
  });

  await page.goto("/consulta");
  await page.getByLabel("Placa do veiculo").fill("MYI6C06");
  await page.getByRole("button", { name: "Consultar" }).click();

  await expect(page.getByText("2.0 8V e 16V", { exact: true })).toBeVisible();
  await expect(page.getByText("SAE 5W-30")).toBeVisible();
  await expect(page.getByText("4,5 L")).toBeVisible();
  await expect(page.getByText(/confira a aplicacao no manual/i)).toBeVisible();
  await expect(page.getByText(/Manual do Proprietario Chevrolet/i)).toHaveCount(0);
  await expect(page.locator('a[href^="http"]')).toHaveCount(0);
});

test("aplicacoes de motor ambiguas exibem somente filtros em consenso", async ({ page }) => {
  await page.route("**/api/consulta/CXW1965", async (route) => {
    await route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        fonte: "cache",
        placa: "CXW1965",
        marca: "CHEVROLET",
        modelo: "CORSA WIND",
        motor: "1.0 EFI",
        ano_modelo: 1999,
        ano_fabricacao: 1998,
        filtro_encontrado: true,
        filtros: {
          aplicacao_display: "CHEVROLET CORSA WIND | Ano 1999 | Motor identificado: 1.0 EFI | Aplicacoes compativeis: 1.0 16V 68cv / 1.0 8V 60cv",
          origem: "catalogo_local",
          nivel_confianca: "media",
          match_score: 97,
          filtros: {
            ar_cabine: { codigo: "ACP003" },
            ar_motor: { codigo: "ARL8832" },
            oleo: { codigo: "PSL619" },
            combustivel: { codigo: "TM3" },
          },
        },
        lubrificantes: null,
        evidencias_tecnicas: null,
        ia: null,
        curadoria: {
          motor: "deterministico-v1",
          filtros: {
            estado: "requer_validacao",
            confianca: "media",
            pontuacao: 97,
            motivos: [
              "Somente filtros com o mesmo codigo em todas as aplicacoes compativeis foram exibidos.",
            ],
            fontes: [{ nome: "catalogo local", versao: "qa", verificado: true }],
            conflitos: [
              "segundo filtro de combustivel: as aplicacoes divergem; este item foi omitido.",
            ],
          },
          oleo: unavailable,
        },
      }),
    });
  });

  await page.goto("/consulta");
  await page.getByLabel("Placa do veiculo").fill("CXW1965");
  await page.getByRole("button", { name: "Consultar" }).click();

  await expect(page.getByText("1.0 EFI", { exact: true })).toBeVisible();
  await expect(page.getByText("Aplicacao parcialmente validada")).toBeVisible();
  for (const code of ["ACP003", "ARL8832", "PSL619", "TM3"]) {
    await expect(page.getByText(code, { exact: true }).first()).toBeVisible();
  }
  await expect(page.getByText(/segundo filtro de combustivel.*foi omitido/i)).toBeVisible();
  await expect(page.getByText("GI04/7", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Todas as marcas compativeis:")).toHaveCount(0);
  await expect(page.getByText("Equivalentes verificados:")).toHaveCount(0);
});
