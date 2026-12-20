import { test, expect } from "@playwright/test";

for (const width of [1100, 390]) {
  test(`aspect changes keep the active control in place at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 700 });
    await page.goto("./");
    await page.locator("#sample").click();
    await page.getByRole("option", { name: "Zoom pulse", exact: true }).click();
    const aspect = page.locator(".quick-aspect");
    await aspect.scrollIntoViewIfNeeded();
    const initial = await aspect.boundingBox();
    for (const ratio of ["9:16", "16:9", "1:1"]) {
      const option = aspect.getByRole("radio", { name: ratio });
      await option.check();
      await expect(option).toBeFocused();
      const bounds = await aspect.boundingBox();
      expect(Math.abs(bounds.y - initial.y)).toBeLessThan(2);
      const [w, h] = ratio.split(":").map(Number);
      const frame = await page.locator(".preview-stage").boundingBox();
      expect(frame.width / frame.height).toBeCloseTo(w / h, 2);
    }
    await page.locator("#tab-layers").click();
    await expect(page.locator('[data-panel="layers"]')).toBeVisible();
  });
}

test("style choices preview in motion before edit controls appear", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("./");
  await page.getByRole("button", { name: "Try the sample cover" }).click();
  const canvas = page.locator("#preview");
  const frame = () => canvas.evaluate((element) => element.toDataURL());
  await expect(page.locator("#style-menu")).toBeVisible();
  await expect(page.locator("#settings-panel")).toBeVisible();
  await expect(page.getByRole("button", { name: "Export", exact: true })).toBeDisabled();
  const image = await canvas.boundingBox();
  const styles = await page.locator(".editor-sidebar").boundingBox();
  expect(image.x + image.width).toBeLessThan(styles.x);
  await page.getByRole("button", { name: "Pause animation" }).click();
  await page.locator("#style-picker").click();
  const option = page.getByRole("option", { name: "Zoom pulse", exact: true });
  await option.hover();
  await expect(page.getByText("Previewing", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Pause animation" })).toBeVisible();
  const first = await frame();
  await expect.poll(frame).not.toBe(first);
  await option.click();
  await expect(page.locator("#settings-panel")).toBeVisible();
  await expect(page.locator(".panel-title")).toHaveText("Zoom pulse");
});

test("hover and arrow previews render on the image, cancel, and commit one undo step", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("./");
  await page.getByRole("button", { name: "Try the sample cover" }).click();
  const trigger = page.locator("#style-picker");
  const canvas = page.locator("#preview");
  const frame = () => canvas.evaluate((element) => element.toDataURL());
  await expect
    .poll(() => canvas.evaluate((element) => element.width))
    .toBeGreaterThan(300);
  await page.waitForFunction(
    () => document.querySelector("#time-readout").textContent.length > 0,
  );
  await page.getByRole("button", { name: "Pause animation" }).click();
  await trigger.click();
  const before = await frame();
  await expect(
    page.getByRole("button", { name: "Undo", exact: true }),
  ).toBeDisabled();
  await expect(page.locator("#style-menu")).toBeVisible();
  await expect(page.locator("#settings-panel")).toBeVisible();
  const filter = page.getByRole("combobox", { name: "Find a style" });
  await filter.fill("Halftone");
  const option = page.getByRole("option", { name: "Halftone", exact: true });
  await option.hover();
  await expect(page.getByText("Previewing", { exact: true })).toBeVisible();
  await expect.poll(frame).not.toBe(before);
  await page.mouse.move(0, 0);
  await expect.poll(frame).toBe(before);
  await filter.press("ArrowDown");
  await expect(page.getByText("Previewing", { exact: true })).toBeVisible();
  await filter.press("Escape");
  await expect.poll(frame).toBe(before);
  await expect(trigger).toBeFocused();
  await expect(
    page.getByRole("button", { name: "Undo", exact: true }),
  ).toBeDisabled();

  await trigger.click();
  await filter.fill("Halftone");
  await filter.press("ArrowDown");
  await filter.press("Enter");
  await expect(trigger).toHaveAccessibleName("Style: Halftone");
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(trigger).not.toHaveAccessibleName("Style: Halftone");
  await expect(
    page.getByRole("button", { name: "Undo", exact: true }),
  ).toBeDisabled();
});

test("touch preview requires Apply", async ({ browser, baseURL }) => {
  const context = await browser.newContext({
    baseURL,
    hasTouch: true,
    viewport: { width: 390, height: 844 },
    reducedMotion: "reduce",
  });
  try {
    const page = await context.newPage();
    await page.goto("./");
    await page.getByRole("button", { name: "Try the sample cover" }).tap();
    const trigger = page.locator("#style-picker");
    await expect(page.locator("#style-menu")).toBeVisible();
    await page
      .getByRole("combobox", { name: "Find a style" })
      .fill("Wave ripple");
    await page.getByRole("option", { name: "Wave ripple", exact: true }).tap();
    await expect(page.getByText("Previewing", { exact: true })).toBeVisible();
    await expect(trigger).not.toHaveAccessibleName("Style: Wave ripple");
    await page.getByRole("button", { name: "Apply", exact: true }).tap();
    await expect(trigger).toHaveAccessibleName("Style: Wave ripple");
  } finally {
    await context.close();
  }
});
