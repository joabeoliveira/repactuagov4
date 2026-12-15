import { expect, test, type Page } from "@playwright/test";

async function openArea(page: Page, group: "Visão geral" | "PCFP" | "Apoio contratual" | "Recomposição de custos", item: RegExp) {
  if (await page.getByRole("button", { name: "Abrir menu principal" }).isVisible().catch(() => false)) {
    await page.getByRole("button", { name: "Abrir menu principal" }).click();
  }
  const sidebar = page.locator("#app-sidebar");
  const groupSummary = sidebar.locator("summary").filter({ hasText: group });
  const section = groupSummary.locator("xpath=ancestor::details[1]");
  if (!(await section.evaluate((node) => (node as HTMLDetailsElement).open))) await groupSummary.click();
  await sidebar.getByRole("button", { name: item }).click();
}

test.beforeEach(async ({ page }) => {
  await page.route("**/api/auth/get-session", (route) => route.fulfill({ status: 200, contentType: "application/json", body: "null" }));
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Planilha de custos e formação de preços" })).toBeVisible();
  // The page is server-rendered before React hydrates its local navigation handlers.
  await expect(page.locator(".sidebar-footer-title")).not.toHaveText("Consultando acesso");
});

test("percorre as quatro etapas e preserva o rascunho ao alternar entre áreas", async ({ page }) => {
  const steps = page.getByRole("navigation", { name: "Etapas da planilha" });
  await expect(steps.getByRole("button")).toHaveCount(4);

  await page.getByLabel("Município (código)").fill("BR-E2E");
  await steps.getByRole("button", { name: /Postos de trabalho/ }).click();
  await expect(page.getByRole("heading", { name: "Postos de trabalho" })).toBeVisible();
  await steps.getByRole("button", { name: "Insumos" }).click();
  await expect(page.getByRole("heading", { name: "Insumos e benefícios" })).toBeVisible();
  await expect(page.getByRole("tablist", { name: "Categorias de insumos e benefícios" }).getByRole("tab")).toHaveCount(5);
  await steps.getByRole("button", { name: "Auditoria orientativa" }).click();
  await expect(page.getByText("PASSO 4 DE 4")).toBeVisible();

  await openArea(page, "Apoio contratual", /Revisão Tributária CBS\/IBS/);
  await expect(page.getByRole("heading", { level: 1, name: /Revisão Tributária/ })).toBeVisible();
  await openArea(page, "Apoio contratual", /Renovação \(Ano 2\+\)/);
  await expect(page.getByRole("heading", { level: 1, name: /Renovação/ })).toBeVisible();
  await openArea(page, "Visão geral", /Painel/);
  await expect(page.getByRole("heading", { name: "Painel" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Resumo do cenário atual" })).toBeVisible();
  await page.getByRole("button", { name: "Abrir planilha de licitação" }).click();
  await expect(page.getByRole("heading", { name: "Planilha de custos e formação de preços" })).toBeVisible();
  await openArea(page, "PCFP", /Licitação/);
  await steps.getByRole("button", { name: /Escopo e parâmetros/ }).click();
  await expect(page.getByLabel("Município (código)")).toHaveValue("BR-E2E");
  await expect(steps.getByRole("button")).toHaveCount(4);
});

test("configura os quatro perfis tributários disponíveis na PCFP", async ({ page }) => {
  const profile = page.getByLabel("Perfil tributário");
  await profile.selectOption("LUCRO_PRESUMIDO");
  await expect(page.getByLabel("PIS")).toBeVisible();
  await profile.selectOption("LUCRO_REAL");
  await expect(page.getByLabel("COFINS")).toBeVisible();
  await profile.selectOption("SIMPLES_ANEXO_IV");
  await expect(page.getByLabel("PIS")).toBeVisible();
  await profile.selectOption("DESONERADO_CPRB");
  await expect(page.getByLabel("CPRB")).toBeVisible();
  await expect(page.getByLabel("Reoneração")).toBeVisible();
  await expect(page.getByText(/reoneração fica registrada como premissa, mas ainda não é aplicada/)).toBeVisible();
});

test("edita as cinco abas de Insumos e retorna da Auditoria sem perder valores", async ({ page }) => {
  const steps = page.getByRole("navigation", { name: "Etapas da planilha" });
  await steps.getByRole("button", { name: "Insumos" }).click();
  const tabs = page.getByRole("tablist", { name: "Categorias de insumos e benefícios" });
  const materials = page.locator("#inputs-panel-materials");
  const uniforms = page.locator("#inputs-panel-uniforms");
  const epis = page.locator("#inputs-panel-epis");
  const transport = page.locator("#inputs-panel-transport");
  const food = page.locator("#inputs-panel-food");

  const materialsTab = tabs.getByRole("tab", { name: "Materiais" });
  await materialsTab.focus();
  await page.keyboard.press("Enter");
  const addMaterial = page.getByRole("button", { name: /Adicionar material/ });
  await addMaterial.focus();
  await page.keyboard.press("Enter");
  await materials.getByLabel("Descrição").fill("Material E2E");
  await materials.getByLabel("Unidade de fornecimento").selectOption("UN");

  const uniformsTab = tabs.getByRole("tab", { name: "Uniformes" });
  await uniformsTab.focus();
  await page.keyboard.press("Enter");
  const addUniform = page.getByRole("button", { name: /Adicionar uniforme/ });
  await addUniform.focus();
  await page.keyboard.press("Enter");
  await uniforms.getByLabel("Descrição").fill("Uniforme E2E");
  await uniforms.getByLabel("Intervalo de reposição (meses)").fill("6");

  const episTab = tabs.getByRole("tab", { name: "EPIs" });
  await episTab.focus();
  await page.keyboard.press("Enter");
  const addEpi = page.getByRole("button", { name: /Adicionar EPI/ });
  await addEpi.focus();
  await page.keyboard.press("Enter");
  await epis.getByLabel("Descrição").fill("EPI E2E");
  await epis.getByLabel("Certificado de Aprovação (CA)").fill("CA-E2E");

  const transportTab = tabs.getByRole("tab", { name: "Vale-transporte" });
  await transportTab.focus();
  await page.keyboard.press("Enter");
  await transport.getByLabel("Tarifa por passagem (R$)").fill("550");
  await expect(transport.getByLabel("Tarifa por passagem (R$)")).toHaveValue("R$ 5,50");
  await transport.getByRole("button", { name: "Adicionar modalidade" }).click();
  await expect(transport.getByLabel("Tarifa por passagem (R$)")).toHaveCount(2);

  const foodTab = tabs.getByRole("tab", { name: "Vale-alimentação" });
  await foodTab.focus();
  await page.keyboard.press("Enter");
  await food.getByLabel("Vale-alimentação mensal (R$)").fill("30000");
  await expect(food.getByLabel("Vale-alimentação mensal (R$)")).toHaveValue("R$ 300,00");

  await steps.getByRole("button", { name: "Auditoria orientativa" }).click();
  await expect(page.getByText("PASSO 4 DE 4")).toBeVisible();
  await page.getByRole("button", { name: /Voltar aos insumos/ }).click();
  const returnedTabs = page.getByRole("tablist", { name: "Categorias de insumos e benefícios" });
  const returnedMaterialsTab = returnedTabs.getByRole("tab", { name: "Materiais" });
  await returnedMaterialsTab.focus();
  await page.keyboard.press("Enter");
  await expect(materials.getByLabel("Descrição")).toHaveValue("Material E2E");
  const returnedUniformsTab = returnedTabs.getByRole("tab", { name: "Uniformes" });
  await returnedUniformsTab.focus();
  await page.keyboard.press("Enter");
  await expect(uniforms.getByLabel("Descrição")).toHaveValue("Uniforme E2E");
  const returnedEpisTab = returnedTabs.getByRole("tab", { name: "EPIs" });
  await returnedEpisTab.focus();
  await page.keyboard.press("Enter");
  await expect(epis.getByLabel("Descrição")).toHaveValue("EPI E2E");
  await expect(epis.getByLabel("Certificado de Aprovação (CA)")).toHaveValue("CA-E2E");
  const returnedTransportTab = returnedTabs.getByRole("tab", { name: "Vale-transporte" });
  await returnedTransportTab.focus();
  await page.keyboard.press("Enter");
  await expect(transport.getByLabel("Tarifa por passagem (R$)").first()).toHaveValue("R$ 5,50");
  const returnedFoodTab = returnedTabs.getByRole("tab", { name: "Vale-alimentação" });
  await returnedFoodTab.focus();
  await page.keyboard.press("Enter");
  await expect(food.getByLabel("Vale-alimentação mensal (R$)")).toHaveValue("R$ 300,00");
});

test("simula Revisão Tributária CBS/IBS e mantém as opções durante a navegação", async ({ page }) => {
  await openArea(page, "Apoio contratual", /Revisão Tributária CBS\/IBS/);
  await page.getByLabel("Incluir simulação CBS/IBS").check();
  await page.getByLabel("Alíquota alvo CBS/IBS (%)").fill("6.8");
  await page.getByLabel("Incluir CBS/IBS estimado na base de cálculo do ISS").check();
  await expect(page.getByText("Simulado por mês")).toBeVisible();

  await openArea(page, "Apoio contratual", /Conta-Depósito Vinculada/);
  await openArea(page, "Apoio contratual", /Revisão Tributária CBS\/IBS/);
  await expect(page.getByLabel("Alíquota alvo CBS/IBS (%)")).toHaveValue("6.8");
  await expect(page.getByLabel("Incluir CBS/IBS estimado na base de cálculo do ISS")).toBeChecked();
  await expect(page.getByText(/não reconhece automaticamente direito a reequil/i)).toBeVisible();
});

test("simula Repactuação por índice e salário do posto", async ({ page }) => {
  await openArea(page, "Recomposição de custos", /Repactuação/);
  await page.getByLabel("Ativar simulação de repactuação").check();
  await page.getByLabel("Índice geral de insumos (%)").fill("4.5");
  await page.getByLabel("Meses retroativos").fill("2");
  await page.getByLabel(/Novo salário-base \(R\$\)/).first().fill("2200");
  await expect(page.getByText("Total revisado por mês")).toBeVisible();
  await expect(page.getByText(/Retroativo estimado \(2 meses\)/)).toBeVisible();
  await expect(page.getByRole("table").getByRole("columnheader", { name: "Variação/mês" })).toBeVisible();
});

test("projeta Renovação Ano 2+ e mostra a composição da Conta-Depósito Vinculada", async ({ page }) => {
  await openArea(page, "Apoio contratual", /Renovação \(Ano 2\+\)/);
  await page.getByLabel("Ano projetado").fill("3");
  await expect(page.getByText("Mensal renovado")).toBeVisible();
  await expect(page.getByText("Economia anual projetada")).toBeVisible();

  await openArea(page, "Apoio contratual", /Conta-Depósito Vinculada/);
  await expect(page.getByText("Retenção mensal estimada")).toBeVisible();
  await expect(page.getByRole("table").getByRole("columnheader", { name: "Férias + 1/3" })).toBeVisible();
  await expect(page.getByRole("table").getByRole("columnheader", { name: "Multa FGTS" })).toBeVisible();
});

test("compõe um serviço sem dedicação exclusiva por quantidade e preço e exporta a composição", async ({ page }) => {
  await openArea(page, "PCFP", /Serviços sem dedicação exclusiva/);
  await expect(page.getByRole("heading", { name: "Composição sem dedicação exclusiva" })).toBeVisible();
  await expect(page.getByText(/soma apenas quantidade mensal × preço unitário/)).toBeVisible();
  await page.getByRole("button", { name: "Adicionar item de serviço" }).click();
  await page.getByLabel("Descrição do serviço").fill("Inspeção técnica mensal");
  await page.getByLabel("Unidade de medição").fill("visita");
  await page.getByLabel("Quantidade mensal").fill("4");
  await page.getByLabel("Preço unitário (R$)").fill("12500");
  await expect(page.getByRole("row", { name: /Inspeção técnica mensal/ }).getByRole("cell", { name: "R$ 500,00" })).toBeVisible();

  const responsePromise = page.waitForResponse((response) => response.url().includes("/api/export/xlsx") && response.request().method() === "POST");
  await page.getByRole("button", { name: "Baixar composição XLSX" }).click();
  const response = await responsePromise;
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain("spreadsheetml.sheet");
  const payload = response.request().postDataJSON() as { semDemo?: { items?: Array<{ description: string; monthlyQuantity: string; unitPrice: string }> }; snapshot?: unknown };
  expect(payload.snapshot).toBeUndefined();
  expect(payload.semDemo?.items).toEqual(expect.arrayContaining([
    expect.objectContaining({ description: "Inspeção técnica mensal", monthlyQuantity: "4", unitPrice: "125.00" }),
  ]));
  expect(response.headers()["content-disposition"]).toMatch(/\.xlsx/i);
});

test("simula Reajuste com índice acumulado sobre a base contratual selecionada", async ({ page }) => {
  await openArea(page, "Recomposição de custos", /Reajuste/);
  await expect(page.getByRole("heading", { name: "Reajuste em sentido estrito" })).toBeVisible();
  await page.getByLabel("Ativar simulação de reajuste").check();
  await page.getByLabel("Índice acumulado (%)").fill("5");
  await page.getByLabel("Meses retroativos").fill("3");
  await page.getByLabel("Aplicar ao preço contratual total após o Módulo 6").check();
  await expect(page.getByText("Total reajustado por mês")).toBeVisible();
  await expect(page.getByText(/Retroativo estimado \(3 meses\)/)).toBeVisible();

  await openArea(page, "PCFP", /Licitação/);
  await page.getByRole("navigation", { name: "Etapas da planilha" }).getByRole("button", { name: /Auditoria orientativa/ }).click();
  const auditReadjustment = page.locator(".audit-section").filter({ has: page.getByRole("heading", { name: "Simulação de reajuste" }) });
  await expect(auditReadjustment).toContainText("índice informado");
  await expect(page.getByText(/base preço contratual consolidado após o Módulo 6/)).toBeVisible();
});

test("exporta XLSX com opções de sessão e inclui as abas auxiliares configuradas", async ({ page }) => {
  await openArea(page, "Apoio contratual", /Revisão Tributária CBS\/IBS/);
  await page.getByLabel("Incluir simulação CBS/IBS").check();
  await openArea(page, "Recomposição de custos", /Repactuação/);
  await page.getByLabel("Ativar simulação de repactuação").check();
  await page.getByLabel("Índice geral de insumos (%)").fill("3");
  await openArea(page, "Recomposição de custos", /Reajuste/);
  await page.getByLabel("Ativar simulação de reajuste").check();
  await page.getByLabel("Índice acumulado (%)").fill("5");
  await page.getByLabel("Meses retroativos").fill("3");
  await page.getByLabel("Aplicar ao preço contratual total após o Módulo 6").check();
  await openArea(page, "Apoio contratual", /Renovação \(Ano 2\+\)/);
  await page.getByLabel("Ano projetado").fill("3");
  await openArea(page, "PCFP", /Licitação/);

  const responsePromise = page.waitForResponse((response) => response.url().includes("/api/export/xlsx") && response.request().method() === "POST");
  await page.getByRole("button", { name: "Baixar Excel" }).click();
  const response = await responsePromise;
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain("spreadsheetml.sheet");

  const payload = response.request().postDataJSON() as { adjustments: Record<string, unknown> };
  expect(payload.adjustments).toHaveProperty("renewal");
  expect(payload.adjustments).toHaveProperty("repactuation");
  expect(payload.adjustments).toHaveProperty("taxTransition");
  expect(payload.adjustments).toHaveProperty("readjustment");
  expect(response.headers()["content-disposition"]).toMatch(/\.xlsx/i);
});

test("mantém apenas Reequilíbrio/Revisão sinalizado até existir fluxo próprio", async ({ page }) => {
  const sidebar = page.locator("#app-sidebar");
  await expect(sidebar.locator(".sidebar-link-disabled").filter({ hasText: "Reequilíbrio/Revisão" })).toContainText("fluxo e critérios pendentes");
});
