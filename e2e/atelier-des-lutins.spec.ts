import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

interface SimState {
  status: string;
  gold: number;
  gifts: number;
  delivered: number;
  wrong: number;
  orders: number;
}

async function simState(page: Page): Promise<SimState> {
  return page.evaluate(() => {
    const api = (window as unknown as { __game?: Record<string, any> }).__game;
    if (!api) throw new Error("API de debug absente");
    const sim = api.debug.sim;
    return {
      status: String(sim.status),
      gold: Number(sim.gold),
      gifts: Number(sim.gifts),
      delivered: Number(sim.delivered),
      wrong: Number(sim.wrong),
      orders: sim.orders.length,
    };
  });
}

async function cellAt(page: Page, x: number, z: number): Promise<{ x: number; y: number }> {
  return page.evaluate(
    ({ gx, gz }) => {
      const api = (window as unknown as { __game: { projectCell: (x: number, z: number) => { x: number; y: number } } }).__game;
      return api.projectCell(gx, gz);
    },
    { gx: x, gz: z },
  );
}

function trackErrors(page: Page) {
  const errors: string[] = [];
  const external: string[] = [];
  const base = test.info().project.use.baseURL;
  const allowed = base ? new URL(base).origin : "http://127.0.0.1:4178";
  page.on("pageerror", (error) => errors.push(String(error)));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("request", (request) => {
    const url = request.url();
    if (!/^https?:/i.test(url)) return;
    try {
      if (new URL(url).origin !== allowed) external.push(url);
    } catch {
      external.push(url);
    }
  });
  return { errors, external };
}

async function expectAxeClean(page: Page, label: string) {
  const results = await new AxeBuilder({ page }).analyze();
  const summary = results.violations.map(
    (violation) => `${violation.id} [${violation.impact}] ${violation.nodes.map((node) => node.target.join(" ")).join(" | ")}`,
  );
  expect(summary, `${label} : ${summary.join(" ; ")}`).toEqual([]);
}

test("accueil, credits et accessibilite", async ({ page }) => {
  test.slow();
  const tracked = trackErrors(page);
  await page.goto("./");
  await expect(page).toHaveTitle(/L'Atelier des Lutins/);
  await expect(page.locator(".st-intro .st-title")).toContainText("L’ATELIER DES LUTINS");
  await expect(page.locator(".st-credits").first()).toContainText("Geoffroy Streit (Hylst)");
  await expect(page.locator(".st-credits").first()).toContainText("Graphismes générés par IA");
  await expect(page.getByRole("button", { name: "Commencer la nuit" })).toBeVisible();
  await expectAxeClean(page, "accueil 1440 x 900");
  expect(tracked.errors).toEqual([]);
  expect(tracked.external).toEqual([]);
});

test("partie, construction, commande, aide, pause et fin", async ({ page }) => {
  test.slow();
  const tracked = trackErrors(page);
  await page.goto("./?debug=1");
  await page.getByRole("button", { name: "Commencer la nuit" }).click();
  await expect(page.locator(".st-intro")).toHaveCount(0);
  await expect.poll(async () => (await simState(page)).status).toBe("playing");

  await page.getByRole("button", { name: /Cabine/ }).click();
  const cell85 = await cellAt(page, 8, 5);
  await page.mouse.click(cell85.x, cell85.y);
  await expect
    .poll(async () =>
      page.evaluate(() => {
        const b = (window as unknown as { __game: { debug: { sim: { cell: (x: number, z: number) => { kind: string; variant: string } | null } } } }).__game.debug.sim.cell(8, 5);
        return b ? `${b.kind}:${b.variant}` : "none";
      }),
    )
    .toBe("painter:red");

  await page.getByRole("button", { name: /Emballeuse/ }).click();
  const cell95 = await cellAt(page, 9, 5);
  await page.mouse.click(cell95.x, cell95.y);
  await expect
    .poll(async () =>
      page.evaluate(() => {
        const b = (window as unknown as { __game: { debug: { sim: { cell: (x: number, z: number) => { kind: string } | null } } } }).__game.debug.sim.cell(9, 5);
        return b?.kind ?? "none";
      }),
    )
    .toBe("wrapper");

  await page.evaluate(() => {
    const sim = (window as unknown as { __game: { debug: { sim: { step: () => void; delivered: number } } } }).__game.debug.sim;
    for (let i = 0; i < 900 && sim.delivered < 1; i++) sim.step();
  });
  await expect.poll(async () => (await simState(page)).gifts, { timeout: 15_000 }).toBeGreaterThanOrEqual(1);
  const afterDelivery = await simState(page);
  expect(afterDelivery.delivered).toBeGreaterThanOrEqual(1);
  expect(afterDelivery.wrong).toBe(0);

  await page.getByRole("button", { name: /Trieur/ }).click();
  const cell125 = await cellAt(page, 12, 5);
  await page.mouse.click(cell125.x, cell125.y);
  await expect(page.locator(".st-context")).toContainText("Trieur intelligent");
  await page.getByRole("button", { name: "Filtre", exact: true }).click();
  await page.getByRole("button", { name: "Rouge", exact: true }).click();
  await page.getByRole("button", { name: "Fermer le panneau" }).click();
  await expect(page.locator(".st-context")).toHaveCount(0);

  await page.getByRole("button", { name: "Pause / reprendre (Espace)" }).click();
  await expect(page.getByText("PAUSE", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Pause / reprendre (Espace)" }).click();
  await expect(page.getByText("PAUSE", { exact: true })).toHaveCount(0);

  const mute = page.getByRole("button", { name: "Couper le son" });
  await mute.click();
  await expect(page.getByRole("button", { name: "Activer le son" })).toBeVisible();
  await page.getByRole("button", { name: "Activer le son" }).click();
  await expect(page.getByRole("button", { name: "Couper le son" })).toBeVisible();

  await page.getByRole("button", { name: "Aide et commandes" }).click();
  await expect(page.getByText("Commandes & astuces")).toBeVisible();
  await expectAxeClean(page, "aide 1440 x 900");
  await page.getByRole("button", { name: "Compris !" }).click();
  await expect(page.getByText("Commandes & astuces")).toHaveCount(0);

  await expectAxeClean(page, "partie 1440 x 900");

  // La nuit se termine par la vraie horloge de simulation, pas par un raccourci.
  const left = await page.evaluate(() => {
    const sim = (window as unknown as { __game: { debug: { sim: { step: () => void; timeLeft: number } } } }).__game.debug.sim;
    let steps = 0;
    while (sim.timeLeft > 0 && steps < 30000) {
      sim.step();
      steps += 1;
    }
    return { steps, timeLeft: sim.timeLeft };
  });
  expect(left.timeLeft).toBe(0);
  expect(left.steps).toBeGreaterThan(1000);
  await expect(page.locator(".st-end")).toBeVisible({ timeout: 10_000 });
  await expect(page.locator(".st-end .st-title")).toContainText("L’aube se lève");
  await expectAxeClean(page, "bilan 1440 x 900");
  await page.getByRole("button", { name: "Rejouer une nuit" }).click();
  await expect(page.locator(".st-end")).toHaveCount(0);
  await expect.poll(async () => (await simState(page)).status).toBe("playing");
  expect(tracked.errors).toEqual([]);
  expect(tracked.external).toEqual([]);
});

test("mobile 390 x 844 : construction au doigt, pincement, cibles et aucun debordement", async ({ browser }) => {
  test.slow();
  const context = await browser.newContext({
    baseURL: test.info().project.use.baseURL,
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();
  const tracked = trackErrors(page);
  await page.goto("./?debug=1");
  const overflowIntro = await page.evaluate(() => ({
    sw: document.documentElement.scrollWidth,
    cw: document.documentElement.clientWidth,
  }));
  expect(overflowIntro.sw).toBeLessThanOrEqual(overflowIntro.cw + 1);
  await expectAxeClean(page, "accueil 390 x 844");

  await page.getByRole("button", { name: "Commencer la nuit" }).tap();
  await expect(page.locator(".st-intro")).toHaveCount(0);
  await expect(page.locator(".st-dockwrap")).toBeVisible();
  const dockBox = await page.locator(".st-dockwrap .st-dock").first().boundingBox();
  expect(dockBox).not.toBeNull();
  expect(dockBox!.width).toBeGreaterThanOrEqual(44);
  expect(dockBox!.height).toBeGreaterThanOrEqual(44);

  // Pincement a deux doigts : zoome la scene 3D, puis un glissement deplace la camera.
  const cdp = await context.newCDPSession(page);
  const canvasBox = await page.locator("canvas").boundingBox();
  expect(canvasBox).not.toBeNull();
  const cx = canvasBox!.x + canvasBox!.width / 2;
  const cy = canvasBox!.y + canvasBox!.height / 2;
  const camState = () =>
    page.evaluate(() => {
      const game = (
        window as unknown as {
          __game: { debug: { game: { zoomTarget: number; camTarget: { x: number; z: number } } } };
        }
      ).__game.debug.game;
      return { zoom: game.zoomTarget, x: game.camTarget.x, z: game.camTarget.z };
    });
  const beforePinch = await camState();
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [
      { x: cx - 35, y: cy, id: 1 },
      { x: cx + 35, y: cy, id: 2 },
    ],
  });
  for (let step = 1; step <= 4; step += 1) {
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [
        { x: cx - 35 - step * 15, y: cy, id: 1 },
        { x: cx + 35 + step * 15, y: cy, id: 2 },
      ],
    });
    await page.waitForTimeout(30);
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await expect.poll(async () => (await camState()).zoom).toBeGreaterThan(beforePinch.zoom + 0.1);

  const beforePan = await camState();
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x: cx, y: cy, id: 3 }],
  });
  for (let step = 1; step <= 4; step += 1) {
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x: cx + step * 16, y: cy + step * 4, id: 3 }],
    });
    await page.waitForTimeout(30);
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await expect
    .poll(async () => {
      const after = await camState();
      return Math.hypot(after.x - beforePan.x, after.z - beforePan.z);
    })
    .toBeGreaterThan(0.1);

  await page.getByRole("button", { name: /Tapis/ }).first().tap();
  const cell = await cellAt(page, 1, 1);
  await page.touchscreen.tap(cell.x, cell.y);
  await expect
    .poll(async () =>
      page.evaluate(() => {
        const b = (window as unknown as { __game: { debug: { sim: { cell: (x: number, z: number) => { kind: string } | null } } } }).__game.debug.sim.cell(1, 1);
        return b?.kind ?? "none";
      }),
    )
    .toBe("conveyor");

  const overflowGame = await page.evaluate(() => ({
    sw: document.documentElement.scrollWidth,
    cw: document.documentElement.clientWidth,
  }));
  expect(overflowGame.sw).toBeLessThanOrEqual(overflowGame.cw + 1);
  await expectAxeClean(page, "partie 390 x 844");
  expect(tracked.errors).toEqual([]);
  expect(tracked.external).toEqual([]);
  await context.close();
});

test("mobile 320 x 568 : accueil et partie sans debordement", async ({ browser }) => {
  test.slow();
  const context = await browser.newContext({
    baseURL: test.info().project.use.baseURL,
    viewport: { width: 320, height: 568 },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();
  const tracked = trackErrors(page);
  await page.goto("./?debug=1");
  const overflowIntro = await page.evaluate(() => ({
    sw: document.documentElement.scrollWidth,
    cw: document.documentElement.clientWidth,
  }));
  expect(overflowIntro.sw).toBeLessThanOrEqual(overflowIntro.cw + 1);
  await page.getByRole("button", { name: "Commencer la nuit" }).tap();
  await expect(page.locator(".st-intro")).toHaveCount(0);
  const overflowGame = await page.evaluate(() => ({
    sw: document.documentElement.scrollWidth,
    cw: document.documentElement.clientWidth,
  }));
  expect(overflowGame.sw).toBeLessThanOrEqual(overflowGame.cw + 1);
  expect(tracked.errors).toEqual([]);
  expect(tracked.external).toEqual([]);
  await context.close();
});


test("mouvement reduit : attribut pose, aucune erreur", async ({ page }) => {
  test.slow();
  await page.emulateMedia({ reducedMotion: "reduce" });
  const tracked = trackErrors(page);
  await page.goto("./?debug=1");
  await expect(page.locator('[data-reduced-motion="true"]')).toHaveCount(1);
  const flag = await page.evaluate(() => Boolean((window as unknown as { __game?: { debug?: { game?: { reducedMotion?: boolean } } } }).__game?.debug?.game?.reducedMotion));
  expect(flag).toBe(true);
  await page.getByRole("button", { name: "Commencer la nuit" }).click();
  await expect(page.locator(".st-intro")).toHaveCount(0);
  await expect.poll(async () => (await simState(page)).status).toBe("playing");
  await expectAxeClean(page, "partie mouvement reduit");
  expect(tracked.errors).toEqual([]);
  expect(tracked.external).toEqual([]);
});
