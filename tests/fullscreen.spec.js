import { test, expect } from "@playwright/test";

test("fullscreen preserves playback and hover testing", async ({
  page,
  browserName,
}) => {
  await page.setViewportSize({ width: 1100, height: 750 });
  await page.goto("./");
  await page.locator("#sample").click();
  await page.getByRole("option", { name: "Zoom pulse", exact: true }).click();
  await page.getByRole("radio", { name: "9:16" }).check();
  await page.locator("#loop").selectOption("ping-pong");
  await page.getByRole("button", { name: "Pause animation" }).click();
  const time = page.locator("#time-readout");
  const before = await time.textContent();

  const enter = page.getByRole("button", { name: "Enter fullscreen" });
  await enter.click();
  const dialog = page.getByRole("dialog", {
    name: "Fullscreen animation preview",
  });
  const stage = dialog.locator(".preview-stage");
  await expect(dialog).toBeVisible();
  if (browserName === "chromium") {
    await expect
      .poll(() => stage.evaluate((el) => document.fullscreenElement === el))
      .toBe(true);
  }
  await expect(dialog.locator("#loop")).toHaveValue("ping-pong");
  await expect(dialog.locator("#time-readout")).toHaveText(before);
  const canvas = dialog.locator("#preview");
  const bounds = await canvas.boundingBox();
  const screen = await dialog.boundingBox();
  expect(bounds.width / bounds.height).toBeCloseTo(9 / 16, 2);
  expect(bounds.height).toBeCloseTo(screen.height, 0);

  const hover = dialog.getByRole("checkbox", { name: "Test hover" });
  await hover.check();
  const frame = () => canvas.evaluate((element) => element.toDataURL());
  const still = await frame();
  await canvas.hover();
  await expect.poll(frame).not.toBe(still);
  await expect(dialog.locator(".fullscreen-transport")).toHaveCSS(
    "opacity",
    "0",
  );
  await page.mouse.move(bounds.x + 5, bounds.y + 5);
  await expect(dialog.locator(".fullscreen-transport")).toHaveCSS(
    "opacity",
    "1",
  );

  const timeline = dialog.getByRole("slider", { name: "Timeline" });
  await timeline.fill("1.5");
  await expect(time).toContainText("1.50");
  const exit = dialog.getByRole("button", { name: "Exit fullscreen" });
  const exitBounds = await exit.boundingBox();
  await page.mouse.move(
    exitBounds.x + exitBounds.width / 2,
    exitBounds.y + exitBounds.height / 2,
  );
  await exit.click();
  await expect(dialog).toBeHidden();
  await expect(enter).toBeFocused();
  await expect(page.locator("#scrubber")).toHaveValue("1.5");
  await expect(page.locator("#loop")).toHaveValue("ping-pong");
  await expect(
    page.getByRole("checkbox", { name: "Test hover" }),
  ).toBeChecked();

  await enter.press("f");
  await expect(dialog).toBeVisible();
  if (browserName === "chromium") {
    await expect
      .poll(() => stage.evaluate((el) => document.fullscreenElement === el))
      .toBe(true);
    await page.evaluate(() => document.exitFullscreen());
  } else {
    await page.keyboard.press("f");
  }
  await expect(dialog).toBeHidden();
  await expect(enter).toBeFocused();
});

test("fullscreen fallback fits a phone and exits with Escape", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(document, "fullscreenEnabled", { value: false });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("./");
  await page.locator("#sample").click();
  const enter = page.getByRole("button", { name: "Enter fullscreen" });
  await enter.click();
  const dialog = page.getByRole("dialog", {
    name: "Fullscreen animation preview",
  });
  await expect(dialog).toBeVisible();
  expect(await dialog.boundingBox()).toEqual({
    x: 0,
    y: 0,
    width: 390,
    height: 844,
  });
  await expect(
    dialog.getByRole("button", { name: "Exit fullscreen" }),
  ).toBeInViewport();
  await expect(
    dialog.getByRole("slider", { name: "Timeline" }),
  ).toBeInViewport();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(enter).toBeFocused();
});
