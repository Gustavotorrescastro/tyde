import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.route("**/api/live/rainfall*", (route) => route.fulfill({
    status: 503,
    contentType: "application/json",
    body: JSON.stringify({ error: "Fonte simulada indisponível" }),
  }));
  await page.goto("/");
  await expect(page.getByTestId("tyde-v2")).toBeVisible();
});

test("alterna a unidade territorial, busca um bairro e muda indicador e tema", async ({ page }) => {
  await page.getByRole("button", { name: "Configurar visibilidade do mapa" }).click();
  await expect(page.getByTestId("v2-view-district")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#v2-priority-queue .v2-queue-list button")).toHaveCount(8);

  await page.getByTestId("v2-view-neighborhood").click();
  await expect(page.getByTestId("v2-view-neighborhood")).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Fechar opções de visibilidade" }).click();
  await expect(page.locator("#v2-priority-queue .v2-queue-list button")).toHaveCount(94);
  await page.getByTestId("v2-ranking-search").fill("Boa Viagem");
  await expect(page.locator("#v2-priority-queue .v2-queue-list button")).toHaveCount(1);
  await page.locator("#v2-priority-queue .v2-queue-list button").click();
  await expect(page.locator(".v2-decision-dock h2")).toHaveText("Boa Viagem");

  await page.getByTestId("v2-indicator-sanitation").click();
  await expect(page.getByTestId("v2-indicator-sanitation")).toHaveAttribute("aria-pressed", "true");
  const oldTheme = await page.getByTestId("tyde-v2").getAttribute("data-theme");
  await page.getByTestId("v2-theme-toggle").click();
  await expect(page.getByTestId("tyde-v2")).toHaveAttribute("data-theme", oldTheme === "light" ? "dark" : "light");
});

test("Esc volta à visão geral e mostra o distrito mais prioritário", async ({ page }) => {
  const ranking = page.locator("#v2-priority-queue .v2-queue-list button");
  const firstDistrict = await ranking.first().locator("strong").innerText();
  const secondDistrict = await ranking.nth(1).locator("strong").innerText();

  await ranking.nth(1).click();
  await expect(page.locator(".v2-decision-dock h2")).toHaveText(secondDistrict);

  await page.keyboard.press("Escape");
  await expect(page.locator(".v2-decision-dock h2")).toHaveText(firstDistrict);
  await expect(ranking.first()).toHaveAttribute("aria-pressed", "true");
});

test("abre fontes e maré e mantém o endpoint da base alinhado à visualização", async ({ page }) => {
  let finishRefresh!: () => void;
  const refreshHeld = new Promise<void>((resolve) => { finishRefresh = resolve; });
  await page.route("**/api/sources/refresh", async (route) => {
    await refreshHeld;
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ checkedAt: new Date().toISOString(), sources: [] }) });
  });

  await page.getByRole("button", { name: "Abrir conexões, fontes e limitações" }).click();
  await expect(page.getByTestId("v2-sources-sheet")).toBeVisible();
  await expect(page.getByTestId("v2-sources-sheet").locator(".v2-base-endpoint")).toHaveAttribute("href", "/api/public/districts");
  await expect(page.locator(".v2-refresh-feedback")).toHaveClass(/loading/);
  await page.getByRole("button", { name: "Fechar fontes", exact: true }).click();
  await page.getByRole("button", { name: "Configurar visibilidade do mapa" }).click();
  await page.getByTestId("v2-view-neighborhood").click();
  await page.getByRole("button", { name: "Fechar opções de visibilidade" }).click();
  await page.getByRole("button", { name: "Abrir conexões, fontes e limitações" }).click();
  await expect(page.getByTestId("v2-sources-sheet").locator(".v2-base-endpoint")).toHaveAttribute("href", "/api/public/neighborhoods");
  await page.getByRole("button", { name: "Fechar fontes", exact: true }).click();
  finishRefresh();
  await page.getByRole("button", { name: "Abrir tábua de maré" }).click();
  await expect(page.getByTestId("v2-tide-panel")).toBeVisible();
});

test("registra uma ação territorial e a recupera após recarregar", async ({ page }) => {
  await page.getByTestId("v2-actions-trigger").click();
  const panel = page.getByTestId("v2-territorial-actions-panel");
  await expect(panel).toBeVisible();
  await panel.getByRole("button", { name: "Nova ação" }).click();
  const form = panel.getByRole("region", { name: "Nova ação" });
  await form.getByLabel("Título").fill("Vistoriar drenagem");
  await form.getByLabel("Local de referência").fill("Rua de teste");
  await form.getByLabel("Responsável").fill("Equipe territorial");
  await form.getByLabel("Prazo").fill("2026-12-15");
  await form.getByLabel("Distrito Sanitário").selectOption({ index: 1 });
  await form.getByRole("button", { name: "Registrar ação" }).click();
  await expect(panel.getByRole("heading", { name: "Vistoriar drenagem" })).toBeVisible();
  await page.reload();
  await page.getByTestId("v2-actions-trigger").click();
  await expect(page.getByTestId("v2-territorial-actions-panel").getByRole("heading", { name: "Vistoriar drenagem" })).toBeVisible();
});

test("rejeita ano sem base oficial na API de ocorrências", async ({ request }) => {
  const response = await request.get("/api/public/occurrences?year=2022");
  expect(response.status()).toBe(400);
  const payload = await response.json();
  expect(payload.error).toBe("Ano sem base anual válida da Defesa Civil.");
  expect(payload.availableYears).toContain(2024);
});

test("entrega atendimentos para investigar distritos", async ({ request }) => {
  const response = await request.get("/api/public/occurrences?year=2024");
  expect(response.status()).toBe(200);
  const data = await response.json();
  expect(data.year).toBe(2024);
  expect(data.matchedRecords).toBeGreaterThan(0);
  expect(data.records.length).toBeGreaterThan(0);
});

test("Investigar distrito abre com os dois anos carregados mesmo sem conexão com a fonte", async ({ page }) => {
  await page.route("**/api/public/occurrences*", (route) => route.abort());
  await page.reload();
  await page.getByRole("button", { name: /Investigar .* por bairro e atendimentos/ }).click();
  const panel = page.getByTestId("v2-investigation-panel");
  await expect(panel).toBeVisible();
  await expect(panel.locator(".v2-investigation-summary strong").first()).not.toHaveText("0");
  await panel.getByLabel("Ano dos atendimentos").selectOption("2023");
  await expect(panel.locator(".v2-investigation-summary strong").first()).not.toHaveText("0");
  await expect(panel.getByText(/Consultando a base oficial/)).toHaveCount(0);
  await expect(panel.locator(".v2-investigation-error")).toHaveCount(0);
});
