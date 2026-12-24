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

test("reglages : volumes separes, qualite graphique et persistance", async ({ page }) => {
  test.slow();
  const tracked = trackErrors(page);
  await page.goto("./?debug=1");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.getByRole("button", { name: "Commencer la nuit" })).toBeVisible();
  await page.locator(".st-settings-open").first().click();
  const dialog = page.getByRole("dialog", { name: "Réglages" });
  await expect(dialog).toBeVisible();
  await expectAxeClean(page, "reglages 1440 x 900");
  const setRange = async (selector: string, value: number) => {
    await page.locator(selector).evaluate((el, v) => {
      const input = el as HTMLInputElement;
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
      setter.call(input, String(v));
      input.dispatchEvent(new Event("input", { bubbles: true }));
    }, value);
  };
  await setRange("#st-music-volume", 30);
  await setRange("#st-sfx-volume", 50);
  await page.locator('.st-qbtn[data-quality="low"]').click();
  await expect(page.locator('.st-qbtn[data-quality="low"]')).toHaveAttribute("aria-pressed", "true");
  const low = await page.evaluate(() => {
    const api = (window as unknown as { __game: Record<string, any> }).__game;
    const save = JSON.parse(localStorage.getItem("atelier-des-lutins-v1") || "{}");
    return {
      music: Number(api.audio.musicVolume),
      sfx: Number(api.audio.sfxVolume),
      shadows: Boolean(api.renderer.shadowMap.enabled),
      quality: String(api.quality.id),
      saveQuality: save.quality,
      saveMusic: Number(save.music),
      saveSfx: Number(save.sfx),
    };
  });
  expect(low.music).toBeCloseTo(0.3, 5);
  expect(low.sfx).toBeCloseTo(0.5, 5);
  expect(low.shadows).toBe(false);
  expect(low.quality).toBe("low");
  expect(low.saveQuality).toBe("low");
  expect(low.saveMusic).toBeCloseTo(0.3, 5);
  expect(low.saveSfx).toBeCloseTo(0.5, 5);
  await page.locator('.st-qbtn[data-quality="high"]').click();
  await expect
    .poll(async () =>
      page.evaluate(() => Boolean((window as unknown as { __game: { renderer: { shadowMap: { enabled: boolean } } } }).__game.renderer.shadowMap.enabled)),
    )
    .toBe(true);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();

  await page.reload();
  await page.locator(".st-settings-open").first().click();
  await expect(page.locator("#st-music-volume")).toHaveValue("30");
  await expect(page.locator("#st-sfx-volume")).toHaveValue("50");
  await expect(page.locator('.st-qbtn[data-quality="high"]')).toHaveAttribute("aria-pressed", "true");
  await page.locator("#st-settings-close").click();
  await expect(dialog).toBeHidden();
  await page.getByRole("button", { name: "Commencer la nuit" }).click();
  await expect.poll(async () => (await simState(page)).status).toBe("playing");
  const restored = await page.evaluate(() => {
    const api = (window as unknown as { __game: Record<string, any> }).__game;
    return {
      music: Number(api.audio.musicVolume),
      sfx: Number(api.audio.sfxVolume),
      shadows: Boolean(api.renderer.shadowMap.enabled),
      quality: String(api.quality.id),
    };
  });
  expect(restored.music).toBeCloseTo(0.3, 5);
  expect(restored.sfx).toBeCloseTo(0.5, 5);
  expect(restored.shadows).toBe(true);
  expect(restored.quality).toBe("high");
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

  // On demonte l'emballeuse pour que la chaine ne gagne pas avant l'aube :
  // la fin attendue ici est l'expiration du temps, pas la hotte pleine.
  await page.getByRole("button", { name: /Démolir/ }).click();
  await page.mouse.click(cell95.x, cell95.y);
  await expect
    .poll(async () =>
      page.evaluate(() => {
        const b = (window as unknown as { __game: { debug: { sim: { cell: (x: number, z: number) => { kind: string } | null } } } }).__game.debug.sim.cell(9, 5);
        return b?.kind ?? "none";
      }),
    )
    .toBe("none");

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
  const hudSizes = await page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>(".st-topright .st-speed")].map((el) => {
      const rect = el.getBoundingClientRect();
      return { label: el.getAttribute("aria-label") || el.title || "", w: rect.width, h: rect.height };
    }),
  );
  expect(hudSizes.length).toBeGreaterThanOrEqual(6);
  for (const item of hudSizes) {
    expect(item.w, `${item.label} : largeur`).toBeGreaterThanOrEqual(44);
    expect(item.h, `${item.label} : hauteur`).toBeGreaterThanOrEqual(44);
  }

  // Pincement a deux doigts : zoome la scene 3D, puis un glissement deplace la camera.
  const cdp = await context.newCDPSession(page);
  const scaleBefore = await page.evaluate(() => window.visualViewport?.scale ?? 1);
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
  const scaleAfterPinch = await page.evaluate(() => window.visualViewport?.scale ?? 1);
  expect(scaleAfterPinch).toBeCloseTo(scaleBefore, 3);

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
  const settingsButton = await page.locator(".st-settings-open").first().boundingBox();
  expect(settingsButton).not.toBeNull();
  expect(settingsButton!.height).toBeGreaterThanOrEqual(44);
  await page.locator(".st-settings-open").first().tap();
  const dialog = page.getByRole("dialog", { name: "Réglages" });
  await expect(dialog).toBeVisible();
  const dialogBox = await dialog.boundingBox();
  expect(dialogBox).not.toBeNull();
  expect(dialogBox!.x).toBeGreaterThanOrEqual(0);
  expect(dialogBox!.x + dialogBox!.width).toBeLessThanOrEqual(321);
  const panelSizes = await page.evaluate(() => {
    const rect = (sel: string) => {
      const r = document.querySelector(sel)!.getBoundingClientRect();
      return { w: r.width, h: r.height };
    };
    return {
      q: [...document.querySelectorAll(".st-qbtn")].map((el) => {
        const r = el.getBoundingClientRect();
        return { w: r.width, h: r.height };
      }),
      slider: rect("#st-music-volume"),
      close: rect("#st-settings-close"),
    };
  });
  expect(panelSizes.q).toHaveLength(3);
  for (const q of panelSizes.q) {
    expect(q.w).toBeGreaterThanOrEqual(44);
    expect(q.h).toBeGreaterThanOrEqual(44);
  }
  expect(panelSizes.slider.h).toBeGreaterThanOrEqual(44);
  expect(panelSizes.close.w).toBeGreaterThanOrEqual(44);
  expect(panelSizes.close.h).toBeGreaterThanOrEqual(44);
  await page.locator("#st-settings-close").tap();
  await expect(dialog).toBeHidden();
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

test("campagne, difficulte, reprise de la nuit et nuit suivante", async ({ page }) => {
  test.slow();
  const tracked = trackErrors(page);
  await page.goto("./?debug=1");
  await expect(page.locator(".st-night")).toHaveCount(3);
  await expect(page.locator(".st-night").nth(1)).toBeDisabled();
  await expect(page.locator(".st-diff-btn")).toHaveCount(3);
  await page.getByRole("button", { name: "Apprenti", exact: true }).click();
  await expect(page.getByRole("button", { name: "Apprenti", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect
    .poll(async () =>
      page.evaluate(() => {
        const raw = localStorage.getItem("atelier-des-lutins-v1");
        return raw ? JSON.parse(raw).difficulty : null;
      }),
    )
    .toBe("apprenti");
  await page.reload();
  await expect(page.getByRole("button", { name: "Apprenti", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expectAxeClean(page, "menu campagne 1440 x 900");

  await page.getByRole("button", { name: "Commencer la nuit" }).click();
  await expect(page.locator(".st-intro")).toHaveCount(0);
  await expect.poll(async () => (await simState(page)).status).toBe("playing");
  const started = await page.evaluate(() => {
    const sim = (window as unknown as { __game: { debug: { sim: { night: number; giftTarget: number; difficulty: string; gold: number } } } }).__game.debug.sim;
    return { night: sim.night, target: sim.giftTarget, difficulty: sim.difficulty, gold: sim.gold };
  });
  expect(started).toEqual({ night: 1, target: 30, difficulty: "apprenti", gold: 530 });

  await page.getByRole("button", { name: /Tapis/ }).first().click();
  const cell11 = await cellAt(page, 1, 1);
  await page.mouse.click(cell11.x, cell11.y);
  await expect
    .poll(async () =>
      page.evaluate(() => {
        const b = (window as unknown as { __game: { debug: { sim: { cell: (x: number, z: number) => { kind: string } | null } } } }).__game.debug.sim.cell(1, 1);
        return b?.kind ?? "none";
      }),
    )
    .toBe("conveyor");
  await expect
    .poll(async () =>
      page.evaluate(() => {
        const raw = localStorage.getItem("atelier-des-lutins-v1");
        if (!raw) return false;
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed.inProgress?.buildings) && parsed.inProgress.buildings.some((b: { kind: string; x: number; z: number }) => b.kind === "conveyor" && b.x === 1 && b.z === 1);
      }),
    )
    .toBe(true);
  const saved = await page.evaluate(() => {
    const snap = JSON.parse(localStorage.getItem("atelier-des-lutins-v1")!).inProgress;
    return { gold: snap.gold, timeLeft: snap.timeLeft };
  });
  expect(saved.gold).toBe(520);

  await page.reload();
  const resume = page.getByRole("button", { name: "Reprendre la nuit 1" });
  await expect(resume).toBeVisible();
  await expect(page.getByRole("button", { name: "Commencer la nuit" })).toBeVisible();
  await resume.click();
  await expect(page.locator(".st-intro")).toHaveCount(0);
  await expect.poll(async () => (await simState(page)).status).toBe("playing");
  const restored = await page.evaluate(() => {
    const sim = (window as unknown as { __game: { debug: { sim: { night: number; difficulty: string; gold: number; timeLeft: number; cell: (x: number, z: number) => { kind: string } | null } } } }).__game.debug.sim;
    return { night: sim.night, difficulty: sim.difficulty, gold: sim.gold, timeLeft: sim.timeLeft, cell: sim.cell(1, 1)?.kind ?? "none" };
  });
  expect(restored.night).toBe(1);
  expect(restored.difficulty).toBe("apprenti");
  expect(restored.gold).toBe(saved.gold);
  expect(restored.cell).toBe("conveyor");
  expect(restored.timeLeft).toBeLessThanOrEqual(saved.timeLeft + 0.01);
  expect(restored.timeLeft).toBeGreaterThan(saved.timeLeft - 10);

  // Construire la cabine et l'emballeuse au clic, puis livrer le dernier cadeau via la vraie simulation.
  await page.getByRole("button", { name: /Cabine/ }).click();
  const cell85 = await cellAt(page, 8, 5);
  await page.mouse.click(cell85.x, cell85.y);
  await page.getByRole("button", { name: /Emballeuse/ }).click();
  const cell95 = await cellAt(page, 9, 5);
  await page.mouse.click(cell95.x, cell95.y);
  await expect
    .poll(async () =>
      page.evaluate(() => {
        const sim = (window as unknown as { __game: { debug: { sim: { cell: (x: number, z: number) => { kind: string } | null } } } }).__game.debug.sim;
        return `${sim.cell(8, 5)?.kind ?? "none"}:${sim.cell(9, 5)?.kind ?? "none"}`;
      }),
    )
    .toBe("painter:wrapper");
  const takeoff = await page.evaluate(() => {
    const sim = (window as unknown as { __game: { debug: { sim: { gifts: number; giftTarget: number; status: string; step: () => void } } } }).__game.debug.sim;
    sim.gifts = sim.giftTarget - 1;
    let steps = 0;
    while (sim.status === "playing" && steps < 2000) {
      sim.step();
      steps += 1;
    }
    return { status: sim.status, steps };
  });
  expect(takeoff.status).toBe("takeoff");
  // Le décollage est une cinématique de 7,2 s : sous WebGL logiciel lent, on l'avance via l'API de debug.
  await page.evaluate(() => {
    const game = (window as unknown as {
      __game: { setSpeed: (n: number) => void; env: { sleigh: { takeoffT: number } } };
    }).__game;
    game.setSpeed(3);
    game.env.sleigh.takeoffT = 7.3;
  });
  await expect(page.locator(".st-end")).toBeVisible({ timeout: 30_000 });
  await expect(page.locator(".st-end .st-title")).toContainText("Mission accomplie");
  await expect(page.locator(".st-end")).toContainText("Apprenti");
  await expectAxeClean(page, "bilan victoire 1440 x 900");
  const recorded = await page.evaluate(() => {
    const raw = localStorage.getItem("atelier-des-lutins-v1");
    if (!raw) return null;
    const save = JSON.parse(raw);
    return {
      completed: save.completed,
      unlocked: save.unlocked,
      inProgress: save.inProgress,
      stars: save.best?.["apprenti:1"]?.stars ?? 0,
    };
  });
  expect(recorded).toMatchObject({ completed: [1], inProgress: null });
  expect(recorded!.unlocked).toBeGreaterThanOrEqual(2);
  expect(recorded!.stars).toBeGreaterThanOrEqual(1);

  const next = page.getByRole("button", { name: /Nuit suivante/ });
  await expect(next).toContainText("Le Réveillon");
  await next.click();
  await expect(page.locator(".st-end")).toHaveCount(0);
  await expect
    .poll(async () =>
      page.evaluate(() => {
        const sim = (window as unknown as { __game: { debug: { sim: { night: number; giftTarget: number; status: string; difficulty: string } } } }).__game.debug.sim;
        return { night: sim.night, target: sim.giftTarget, status: sim.status, difficulty: sim.difficulty };
      }),
    )
    .toEqual({ night: 2, target: 36, status: "playing", difficulty: "apprenti" });
  await expect(page.locator(".st-topright")).toContainText("NUIT 2");
  expect(tracked.errors).toEqual([]);
  expect(tracked.external).toEqual([]);
});

test("pannes : bourrage d'emballeuse et surchauffe reparee aux clics", async ({ page }) => {
  test.slow();
  const tracked = trackErrors(page);
  await page.goto("./?debug=1");
  await page.getByRole("button", { name: "Commencer la nuit" }).click();
  await expect(page.locator(".st-intro")).toHaveCount(0);
  await expect.poll(async () => (await simState(page)).status).toBe("playing");

  // Un jouet non peint arrive dans l'emballeuse posee juste apres l'etabli : bourrage.
  await page.getByRole("button", { name: /Emballeuse/ }).click();
  const cell85 = await cellAt(page, 8, 5);
  await page.mouse.click(cell85.x, cell85.y);
  await expect
    .poll(async () =>
      page.evaluate(() => {
        const b = (window as unknown as { __game: { debug: { sim: { cell: (x: number, z: number) => { kind: string } | null } } } }).__game.debug.sim.cell(8, 5);
        return b?.kind ?? "none";
      }),
    )
    .toBe("wrapper");
  const jam = await page.evaluate(() => {
    const sim = (window as unknown as { __game: { debug: { sim: { cell: (x: number, z: number) => { phase: string; item: unknown } | null; step: () => void } } } }).__game.debug.sim;
    let steps = 0;
    while (sim.cell(8, 5)?.phase !== "jammed" && steps < 3000) {
      sim.step();
      steps += 1;
    }
    return { steps, phase: sim.cell(8, 5)?.phase, hasItem: !!sim.cell(8, 5)?.item };
  });
  expect(jam.steps).toBeGreaterThan(0);
  expect(jam.phase).toBe("jammed");
  expect(jam.hasItem).toBe(true);
  await expect(page.locator(".st-banner")).toContainText("Bourrage", { timeout: 45_000 });
  const unjam = await page.evaluate(() => {
    const sim = (window as unknown as {
      __game: {
        debug: {
          sim: {
            events: { t: string; why?: string }[];
            step: () => void;
          };
        };
      };
    }).__game.debug.sim;
    let steps = 0;
    while (!sim.events.some((e) => e.t === "unjam") && steps < 200) {
      sim.step();
      steps += 1;
    }
    return {
      steps,
      hasUnjam: sim.events.some((e) => e.t === "unjam"),
      hasScrap: sim.events.some((e) => e.t === "itemGone" && e.why === "scrap"),
    };
  });
  expect(unjam.steps).toBeGreaterThan(0);
  expect(unjam.hasUnjam).toBe(true);
  expect(unjam.hasScrap).toBe(true);

  // On remplace l'emballeuse par cabine + emballeuse, puis on approche le seuil de surchauffe.
  await page.getByRole("button", { name: /Démolir/ }).click();
  await page.mouse.click(cell85.x, cell85.y);
  await expect
    .poll(async () =>
      page.evaluate(() => {
        const b = (window as unknown as { __game: { debug: { sim: { cell: (x: number, z: number) => { kind: string } | null } } } }).__game.debug.sim.cell(8, 5);
        return b?.kind ?? "none";
      }),
    )
    .toBe("none");
  await page.getByRole("button", { name: /Cabine/ }).click();
  await page.mouse.click(cell85.x, cell85.y);
  await page.getByRole("button", { name: /Emballeuse/ }).click();
  const cell95 = await cellAt(page, 9, 5);
  await page.mouse.click(cell95.x, cell95.y);
  await expect
    .poll(async () =>
      page.evaluate(() => {
        const sim = (window as unknown as { __game: { debug: { sim: { cell: (x: number, z: number) => { kind: string } | null } } } }).__game.debug.sim;
        return `${sim.cell(8, 5)?.kind ?? "none"}:${sim.cell(9, 5)?.kind ?? "none"}`;
      }),
    )
    .toBe("painter:wrapper");
  const broken = await page.evaluate(() => {
    const sim = (window as unknown as {
      __game: {
        debug: {
          sim: {
            overheatEvery: number;
            opsCount: number;
            step: () => void;
            buildings: Map<number, { broken: boolean; x: number; z: number; kind: string }>;
          };
        };
      };
    }).__game.debug.sim;
    sim.opsCount = sim.overheatEvery - 1;
    let steps = 0;
    while (steps < 3000) {
      sim.step();
      steps += 1;
      for (const b of sim.buildings.values()) {
        if (b.broken) return { steps, x: b.x, z: b.z, kind: b.kind };
      }
    }
    return null;
  });
  expect(broken).not.toBeNull();
  await expect(page.locator(".st-banner")).toContainText("en panne", { timeout: 45_000 });
  const brokenCell = await cellAt(page, broken!.x, broken!.z);
  await page.mouse.click(brokenCell.x, brokenCell.y);
  await expect(page.locator(".st-context")).toContainText("en panne");
  const repairBtn = page.getByRole("button", { name: /Réparer/ });
  await expect(repairBtn).toContainText("1 / 3");
  await repairBtn.click();
  await repairBtn.click();
  await expect
    .poll(async () =>
      page.evaluate(
        ({ x, z }) => {
          const b = (window as unknown as { __game: { debug: { sim: { cell: (x: number, z: number) => { broken: boolean; repairClicks: number } | null } } } }).__game.debug.sim.cell(x, z);
          return b ? { broken: b.broken, repairClicks: b.repairClicks } : null;
        },
        { x: broken!.x, z: broken!.z },
      ),
    )
    .toEqual({ broken: false, repairClicks: 0 });
  await expect(page.locator(".st-context")).toHaveCount(0);
  expect(tracked.errors).toEqual([]);
  expect(tracked.external).toEqual([]);
});
