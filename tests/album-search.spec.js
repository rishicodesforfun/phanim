import { test, expect } from "@playwright/test";
import { groupEditions } from "../src/search/rank.js";
import { AppleLimiter, RateLimit } from "../src/search/limiter.js";
import { config } from "../src/search/config.js";

import { albumRoutes } from "./fixtures/albums.js";

test("ranking prefers album titles and groups editions stably", () => {
  const rows = [
    { title: "Evening Sky - Single", artist: "Fixture", art100: "1" },
    { title: "After Dark", artist: "Evening Sky", art100: "2" },
    { title: "Evening Sky", artist: "Fixture", art100: "3" },
    { title: "Evening Sky (Deluxe Edition)", artist: "Fixture", art100: "4" },
  ];
  const grouped = groupEditions(rows, "evening sky");
  expect(grouped.map((row) => row.title)).toEqual([
    "Evening Sky",
    "After Dark",
  ]);
  expect(grouped[0].editions).toHaveLength(2);
});

test("typeahead leaves six explicit Apple requests available", () => {
  const limiter = new AppleLimiter();
  for (let i = 0; i < config.TYPEAHEAD_CAP; i++) limiter.take("typeahead", i);
  expect(() => limiter.take("typeahead", 20)).toThrow(
    new RateLimit("explicit"),
  );
  for (let i = 0; i < config.RESERVED_CALLS; i++)
    limiter.take("explicit", 21 + i);
  expect(() => limiter.take("explicit", 29)).toThrow(RateLimit);
  expect(() => limiter.take("typeahead", config.WINDOW_MS + 40)).not.toThrow();
});

test("combobox and edition picker work by keyboard", async ({ page }) => {
  await albumRoutes(page);
  await page.goto("./");
  const search = page.locator(".hero").getByRole("combobox");
  await search.fill("Evening");
  await expect(page.getByRole("option")).toHaveCount(1);
  await search.press("ArrowDown");
  await expect(search).toHaveAttribute("aria-activedescendant", /-0$/);
  await search.press("Enter");
  await expect(
    page.getByRole("dialog", { name: "Choose artwork" }),
  ).toBeVisible();
  const deluxe = page.getByRole("button", {
    name: "Evening Sky (Deluxe Edition)",
  });
  await page.getByRole("button", { name: "Evening Sky", exact: true }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(deluxe).toHaveAttribute("aria-pressed", "true");
  const animate = page.getByRole("button", { name: "Use this photo" });
  await expect(animate).toBeEnabled();
  await animate.press("Enter");
  await page.getByRole("button", { name: "Animate photo" }).click();
  await expect(page.locator("#preview")).toBeVisible();
});

test("search results stay above the landing example", async ({ page }) => {
  await albumRoutes(
    page,
    Array.from({ length: 6 }, (_, i) => ({
      collectionId: i + 100,
      collectionName: `Currents ${i + 1}`,
      artistName: `Fixture Artist ${i + 1}`,
      releaseDate: "2024-02-02",
      artworkUrl100: `https://images.mzstatic.com/fixture/${i + 100}/100x100bb.png`,
    })),
  );
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("./");
  await page.locator(".hero").getByRole("combobox").fill("Currents");
  await expect(page.locator(".hero .album-dropdown")).toBeVisible();
  const result = await page.evaluate(() => {
    const menu = document.querySelector(".hero .album-dropdown");
    const example = document.querySelector(".embed-demo");
    const a = menu.getBoundingClientRect();
    const b = example.getBoundingClientRect();
    const left = Math.max(a.left, b.left);
    const right = Math.min(a.right, b.right);
    const top = Math.max(a.top, b.top);
    const bottom = Math.min(a.bottom, b.bottom);
    const x = (left + right) / 2;
    const y = (top + bottom) / 2;
    return right <= left || bottom <= top || menu.contains(document.elementFromPoint(x, y));
  });
  expect(result).toBe(true);
});

for (const state of ["empty", "offline", "limited"]) {
  test(`album search shows the ${state} state`, async ({ page }) => {
    await albumRoutes(page, []);
    if (state !== "empty")
      await page.route("https://itunes.apple.com/search?**", (route) =>
        state === "offline"
          ? route.abort("internetdisconnected")
          : route.fulfill({
              status: 429,
              headers: { "access-control-allow-origin": "*" },
            }),
      );
    await page.goto("./");
    await page.locator(".hero").getByRole("combobox").fill("No matches here");
    await expect(page.locator(".hero .album-status")).toContainText(
      {
        empty: "Nothing found",
        offline: "Check your connection",
        limited: "Search limit reached",
      }[state],
    );
    await expect(
      page
        .locator(".hero")
        .getByRole("button", { name: "Upload", exact: true }),
    ).toBeVisible();
  });
}
