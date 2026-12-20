import { test, expect } from "@playwright/test";
const snapshot = (canvas) => canvas.evaluate((element) => element.toDataURL());

test("the landing embed keeps its 24 fps cadence on a 60 Hz display", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("./");
  const player = page.locator("phanim-player");
  await player.scrollIntoViewIfNeeded();
  await expect(player).toHaveAttribute("data-state", "playing");
  const frames = await player.evaluate((element) => {
    element.recipe.style.fps = 24;
    element.resetClock();
    let draws = 0;
    for (let frame = 0; frame < 60; frame++) {
      const previous = element.last;
      element.draw(1000 + (frame * 1000) / 60);
      if (element.last !== previous) draws++;
    }
    return draws;
  });
  expect(frames).toBe(24);
});

test("Signal Hill animates and suspends rendering offscreen", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("./?test=1");
  await page.evaluate(() => {
    window.__phanimScene.setSeason(1);
    window.__phanimScene.setMood(0);
  });
  const canvas = page.locator("#signal-hill");
  await expect
    .poll(() => canvas.evaluate((el) => el.width))
    .toBeGreaterThan(300);
  const first = await snapshot(canvas);
  await expect.poll(() => snapshot(canvas)).not.toBe(first);
  await page.evaluate(() => {
    const spacer = document.createElement("div");
    spacer.style.height = "100vh";
    document.querySelector(".hero").after(spacer);
  });
  await page.locator(".footer").scrollIntoViewIfNeeded();
  await page.waitForTimeout(150);
  const hidden = await snapshot(canvas);
  await page.waitForTimeout(180);
  expect(await snapshot(canvas)).toBe(hidden);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await expect.poll(() => snapshot(canvas)).not.toBe(hidden);
});

test("the ASCII landscape keeps moving across navigation while the scene font is pending", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 720 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.addInitScript(() => {
    const load = document.fonts.load.bind(document.fonts);
    document.fonts.load = (font, ...args) => font.includes("Geist Mono")
      ? new Promise(() => {})
      : load(font, ...args);
  });
  await page.goto("./");
  const canvas = page.locator("#signal-hill");
  async function expectMovingLandscape() {
    const first = await snapshot(canvas);
    await expect.poll(() => snapshot(canvas)).not.toBe(first);
    const second = await snapshot(canvas);
    await expect.poll(() => snapshot(canvas)).not.toBe(second);
  }
  await expectMovingLandscape();
  await page.getByRole("button", { name: "Try the sample cover" }).click();
  await expect(page.locator(".editor")).toBeVisible();
  await expectMovingLandscape();
  await page.setViewportSize({ width: 412, height: 800 });
  await expect.poll(() => canvas.evaluate(el => {
    const bounds = el.getBoundingClientRect();
    return Math.abs((el.width / el.height) / (bounds.width / bounds.height) - 1);
  })).toBeLessThan(0.08);
  await expectMovingLandscape();
  await page.locator(".editor .wordmark").click();
  await expect(page.locator(".hero")).toBeVisible();
  await expectMovingLandscape();
});

test("reduced motion animates the landscape while the artwork demo waits for play", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce", colorScheme: "light" });
  await page.goto("./?test=1");
  const canvas = page.locator("#signal-hill");
  await expect
    .poll(() => canvas.evaluate((el) => el.width))
    .toBeGreaterThan(300);
  const bucketStats = () =>
    canvas.evaluate((el) => {
      const { data } = el
        .getContext("2d")
        .getImageData(0, 0, el.width, el.height);
      const buckets = new Set();
      let total = 0,
        count = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] < 48) continue;
        const [r, g, b] = [data[i], data[i + 1], data[i + 2]].map(
          (value) => value / 255,
        );
        const max = Math.max(r, g, b),
          delta = max - Math.min(r, g, b);
        const sat = max ? delta / max : 0;
        total += sat;
        count++;
        if (sat < 0.24 || !delta) continue;
        const hue =
          max === r
            ? (g - b) / delta
            : max === g
              ? 2 + (b - r) / delta
              : 4 + (r - g) / delta;
        buckets.add(Math.floor(((hue + 6) % 6) * 2));
      }
      return [buckets.size, count ? total / count : 0];
    });
  for (let season = 0; season < 4; season++) {
    await page.evaluate((value) => {
      window.__phanimScene.setSeason(value);
      window.__phanimScene.setMood(0);
    }, season);
    await page.evaluate(
      () =>
        new Promise((done) =>
          requestAnimationFrame(() => requestAnimationFrame(done)),
        ),
    );
    const [buckets, average] = await bucketStats();
    expect(buckets, `season ${season + 1} hue buckets`).toBeGreaterThanOrEqual(
      3,
    );
    expect(average, `season ${season + 1} saturation`).toBeGreaterThanOrEqual(
      0.35,
    );
  }
  const first = await snapshot(canvas);
  await expect.poll(() => snapshot(canvas)).not.toBe(first);
  const embed = page.locator("phanim-player");
  await expect(embed).toHaveAttribute("data-state", "poster");
  await page.getByRole("button", { name: "Play demo" }).click();
  await expect(embed).toHaveAttribute("data-state", "playing");
  const art = embed.locator("canvas");
  const artwork = await snapshot(art);
  await expect.poll(() => snapshot(art)).not.toBe(artwork);
  await page.getByRole("button", { name: "Pause demo" }).click();
  await expect(embed).toHaveAttribute("data-state", "paused");
  await expect(page.locator(".theme-toggle")).toHaveCount(0);
  await expect(page.locator("html")).toHaveCSS("color-scheme", "dark");
});

test("the editor autoplays before and after choosing a style with reduced motion enabled", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("./");
  await page.getByRole("button", { name: "Try the sample cover" }).click();
  const background = page.locator("#signal-hill");
  const sceneFrame = await snapshot(background);
  await expect.poll(() => snapshot(background)).not.toBe(sceneFrame);
  const canvas = page.locator("#preview");
  const first = await snapshot(canvas);
  await expect.poll(() => snapshot(canvas)).not.toBe(first);
  await page.getByRole("option", { name: "Wave ripple", exact: true }).click();
  const applied = await snapshot(canvas);
  await expect.poll(() => snapshot(canvas)).not.toBe(applied);
  await expect(page.getByRole("button", { name: "Pause animation" })).toBeVisible();
});
