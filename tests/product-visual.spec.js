import { test, expect } from "@playwright/test";
import fs from "node:fs/promises";
import { albumRoutes } from "./fixtures/albums.js";

const widths = [
  [1440, 900],
  [768, 1024],
  [390, 844],
];
const folder = `artifacts/${process.env.TEST_BROWSER || "chrome"}/phanim`;

for (const [width, height] of widths) {
  test(`phanim at ${width}×${height}`, async ({ page }) => {
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    await albumRoutes(page);
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("./?test=1");
    await expect(page.locator(".site-header button")).toHaveCount(0);
    const header = page.locator(".site-header");
    await expect(header).not.toHaveClass(/glass/);
    await expect(header.locator(".wordmark")).toBeInViewport();
    await expect(header.getByRole("link", { name: /^(Examples|How it works)$/ })).toHaveCount(0);
    await page.evaluate(() => window.scrollTo({ top: 180, behavior: "instant" }));
    await expect(header.locator(".wordmark")).not.toBeInViewport();
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await expect(header.locator(".wordmark")).toBeInViewport();
    expect(
      await header.evaluate((el) => getComputedStyle(el).backgroundColor),
    ).toBe("rgba(0, 0, 0, 0)");
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      "Animate any photo for your website.",
    );
    await expect(page.getByRole("heading", { name: "Try an example" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "How it works" })).toBeVisible();
    if (width === 1440) await expect(page.locator(".embed-demo")).toBeInViewport();
    const shoot = async (name, locator) => {
      if (width === 768) return;
      await fs.mkdir(folder, { recursive: true });
      if (locator) await locator.scrollIntoViewIfNeeded();
      await page.evaluate(
        () =>
          new Promise((done) =>
            requestAnimationFrame(() => requestAnimationFrame(done)),
          ),
      );
      await page.screenshot({ path: `${folder}/${name}-${width}.png` });
    };
    await shoot("landing");
    await shoot("embed-demo", page.locator(".embed-demo"));
    const input = page.locator(".hero").getByRole("combobox");
    await input.scrollIntoViewIfNeeded();
    await input.fill("Evening");
    const row = page.getByRole("option").first();
    await expect(row).toBeVisible();
    await shoot("search");
    await row.click();
    const picker = page.getByRole("dialog", { name: "Choose artwork" });
    await expect(picker).toBeVisible();
    await shoot("artwork-picker");
    await page.getByRole("button", { name: "Close artwork picker" }).click();
    if (width === 1440) {
      for (const [season, index] of [
        "spring",
        "summer",
        "autumn",
        "winter",
      ].map((label, i) => [label, i])) {
        await page.evaluate((value) => {
          window.scrollTo({ top: 0, behavior: "instant" });
          window.__phanimScene.setSeason(value);
          window.__phanimScene.setMood(0);
        }, index);
        await shoot(season);
      }
    }
    await page.getByRole("button", { name: "Try the sample cover" }).click();
    await expect(page.locator("#preview")).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    await shoot("editor");
    expect(errors).toEqual([]);
  });
}
