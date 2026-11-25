import { expect, test } from "@playwright/test";
import { validEvent, type AnalyticsEvent } from "../lib/analytics/contract";

test("emite mudanças reais, pareia persistência e exclui conteúdo dos formulários", async ({ page }) => {
  const events: AnalyticsEvent[] = [];
  await page.route("**/api/analytics/config", (route) => route.fulfill({ json: { enabled: true, environment: "test", app_version: "v2-e2e" } }));
  await page.route("**/api/analytics/events", async (route) => {
    events.push(...route.request().postDataJSON().events);
    await route.fulfill({ json: { accepted: 25 } });
  });
  await page.route("**/api/live/rainfall*", (route) => route.fulfill({ status: 503, json: {} }));
  await page.goto("/");
  await expect.poll(() => events.filter((e) => e.event_name === "screen_entered").length).toBe(1);
  expect(events.filter((e) => e.event_name === "overlay_changed")).toHaveLength(0);
  await page.getByTestId("v2-indicator-sanitation").click();
  await page.getByTestId("v2-indicator-sanitation").click();
  await page.getByRole("button", { name: "Configurar visibilidade do mapa" }).click();
  await page.getByTestId("v2-view-neighborhood").click();
  await page.getByRole("button", { name: "Fechar opções de visibilidade" }).click();
  await page.getByTestId("v2-ranking-search").fill("Boa Viagem");
  await page.getByTestId("v2-actions-trigger").click();
  const panel = page.getByTestId("v2-territorial-actions-panel");
  await panel.getByRole("button", { name: "Nova ação" }).click();
  const form = panel.getByRole("region", { name: "Nova ação" });
  await form.getByLabel("Título").fill("Conteúdo privado nunca enviado");
  await form.getByLabel("Local de referência").fill("Rua privada 123");
  await form.getByLabel("Responsável").fill("pessoa@example.com");
  await form.getByLabel("Prazo").fill("2026-12-15");
  await form.getByLabel("Distrito Sanitário").selectOption({ index: 1 });
  await form.getByRole("button", { name: "Registrar ação" }).click();
  await expect.poll(() => events.filter((e) => e.event_name === "local_record_saved").length, { timeout: 10_000 }).toBe(1);
  expect(events.filter((e) => e.event_name === "indicator_changed")).toHaveLength(1);
  const result = events.find((e) => e.event_name === "local_record_saved")!;
  const start = events.find((e) => e.event_name === "action_started" && e.properties.action_id === result.properties.action_id)!;
  expect(start.properties.action_type).toBe("create");
  expect(result.properties.result_scope).toBe("browser_local");
  expect(events.every(validEvent)).toBe(true);
  const raw = JSON.stringify(events);
  for (const secret of ["Conteúdo privado", "Rua privada", "pessoa@example.com", "Boa Viagem", "2026-12-15"]) expect(raw).not.toContain(secret);
  // Storage denial records a failure rather than another successful save.
  await page.evaluate(() => { Storage.prototype.setItem = () => { throw new DOMException("Denied", "QuotaExceededError"); }; });
  await panel.getByRole("button", { name: "Nova ação" }).click();
  await form.getByLabel("Título").fill("Falha sintética");
  await form.getByLabel("Local de referência").fill("Local sintético");
  await form.getByLabel("Responsável").fill("Equipe sintética");
  await form.getByLabel("Prazo").fill("2026-12-15");
  await form.getByLabel("Distrito Sanitário").selectOption({ index: 1 });
  await form.getByRole("button", { name: "Registrar ação" }).click();
  await expect.poll(() => events.filter((e) => e.event_name === "local_record_save_failed").length, { timeout: 10_000 }).toBe(1);
  const failed = events.find((e) => e.event_name === "local_record_save_failed")!;
  expect(events.some((e) => e.event_name === "action_started" && e.properties.action_id === failed.properties.action_id)).toBe(true);
});

test("pausa exposição em hidden, preserva lacuna de suspensão e retoma sem contar atividade", async ({ page }) => {
  const events: AnalyticsEvent[] = [];
  await page.clock.install();
  await page.route("**/api/analytics/config", (route) => route.fulfill({ json: { enabled: true, environment: "test", app_version: "v2-e2e" } }));
  await page.route("**/api/analytics/events", async (route) => { events.push(...route.request().postDataJSON().events); await route.fulfill({ json: {} }); });
  await page.route("**/api/live/rainfall*", (route) => route.fulfill({ status: 503, json: {} }));
  await page.goto("/");
  await expect.poll(() => events.some((e) => e.event_name === "screen_entered")).toBe(true);
  await page.clock.fastForward(60_000);
  const visibility = async (state: string) => page.evaluate((value) => {
    Object.defineProperty(document, "visibilityState", { configurable: true, value });
    document.dispatchEvent(new Event("visibilitychange"));
  }, state);
  await visibility("hidden");
  await page.clock.fastForward(600_000);
  await visibility("visible");
  await page.clock.fastForward(60_000);
  await visibility("hidden");
  await expect.poll(() => events.filter((e) => e.event_name === "visibility_changed").length).toBe(3);
  const seconds = events.filter((e) => e.event_name === "exposure_checkpoint").reduce((n, e) => n + Number(e.properties.duration_seconds), 0);
  expect(seconds).toBeGreaterThanOrEqual(120);
  expect(seconds).toBeLessThan(125);
  expect(events.filter((e) => e.event_name === "action_started")).toHaveLength(0);
  await visibility("visible");
  await page.clock.fastForward(180_000);
  await visibility("hidden");
  await expect.poll(() => events.some((e) => Number(e.properties.unknown_duration_seconds) >= 180)).toBe(true);
});

test("desativado não cria identificadores persistentes nem envia eventos", async ({ page }) => {
  let posts = 0;
  await page.route("**/api/analytics/config", (route) => route.fulfill({ json: { enabled: false } }));
  await page.route("**/api/analytics/events", async (route) => { posts++; await route.fulfill({ json: {} }); });
  await page.route("**/api/live/rainfall*", (route) => route.fulfill({ status: 503, json: {} }));
  await page.goto("/");
  await page.getByTestId("v2-indicator-sanitation").click();
  expect(posts).toBe(0);
  expect(await page.evaluate(() => Object.keys(localStorage).filter((key) => key.includes("analytics")))).toHaveLength(0);
});
