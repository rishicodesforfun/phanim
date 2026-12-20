import { test, expect } from "@playwright/test";
import fs from "node:fs/promises";
const artifactDir = process.env.TEST_BROWSER
  ? `artifacts/${process.env.TEST_BROWSER}`
  : "artifacts";

for (const [width, height] of [
  [1440, 900],
  [768, 1024],
  [390, 844],
])
  test(`landing and full editor at ${width}px`, async ({ page }) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    await page.setViewportSize({ width, height });
    await page.goto("./");
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(900);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await expect(page.locator("h1")).toHaveText("Make any photo interactive.");
    await fs.mkdir(artifactDir, { recursive: true });
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await page.waitForTimeout(150);
    await page.screenshot({
      path: `${artifactDir}/landing-${width}x${height}.png`,
      fullPage: false,
    });
    await page.getByRole("button", { name: "or try the sample cover" }).click();
    await page.getByRole("option", { name: "Pixelate/Depixelate", exact: true }).click();
    await expect(page.locator("#preview")).toBeVisible();
    await page.waitForTimeout(600);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    for (const effect of [
      "Glitch slice",
      "Halftone",
      "Wave ripple",
      "VHS scanlines",
      "Zoom pulse",
      "Wave ripple",
    ]) {
      await page.locator("#style-picker").click();
      await page.getByRole("combobox", { name: "Find a style" }).fill(effect);
      await page.getByRole("option", { name: effect, exact: true }).click();
      await expect(page.locator(".panel-title")).toHaveText(effect);
    }
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await page.waitForTimeout(150);
    await page.screenshot({
      path: `${artifactDir}/editor-${width}x${height}.png`,
      fullPage: false,
    });
    await page.locator("#tab-overlays").click();
    await page.getByRole("button", { name: "Focus mask canvas" }).click();
    await page.keyboard.press("Enter");
    await expect(
      page.getByRole("button", { name: "Undo", exact: true }),
    ).toBeEnabled();
    await page.getByRole("button", { name: "Undo", exact: true }).click();
    await page.getByRole("button", { name: "Redo", exact: true }).click();
    await page.locator("#tab-look").click();
    await page.getByLabel("Aspect ratio", { exact: true }).selectOption("9:16");
    expect(
      await page.locator("#preview").evaluate((c) => c.width < c.height),
    ).toBe(true);
    await page.locator("#tab-effect").click();
    await page.getByText("Presets", { exact: true }).click();
    await page.getByLabel("Preset name").fill("Test");
    await page.getByRole("button", { name: "Save locally" }).click();
    await page.locator("#tab-look").click();
    await page.getByLabel("Aspect ratio", { exact: true }).selectOption("16:9");
    await page.locator("#tab-effect").click();
    await page.getByText("Presets", { exact: true }).click();
    await page.getByLabel("Preset name").fill("Test");
    await page.getByRole("button", { name: "Load saved" }).click();
    await page.locator("#tab-look").click();
    await expect(page.getByLabel("Aspect ratio", { exact: true })).toHaveValue(
      "9:16",
    );
    await page.getByRole("button", { name: "Export", exact: true }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page
      .getByRole("tab", { name: "Download media", exact: true })
      .click();
    await page.getByRole("tab", { name: "GIF", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "Export clip" }),
    ).toBeEnabled();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect(errors).toEqual([]);
  });

test("upload validation, resize and reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("./");
  await page.locator("#upload").setInputFiles({
    name: "bad.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("bad"),
  });
  await expect(page.locator("#landing-error")).toContainText("Choose a PNG");
  const png = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 2000;
    c.height = 1000;
    const x = c.getContext("2d");
    x.fillStyle = "lime";
    x.fillRect(0, 0, 2000, 1000);
    return c.toDataURL().split(",")[1];
  });
  await page.locator("#upload").setInputFiles({
    name: "cover.png",
    mimeType: "image/png",
    buffer: Buffer.from(png, "base64"),
  });
  await page.getByRole("button", { name: "Animate photo" }).click();
  await expect(
    page.getByRole("button", { name: "Pause animation", exact: true }),
  ).toBeVisible();
  expect(
    await page.locator("#preview").evaluate((c) => Math.max(c.width, c.height)),
  ).toBe(1080);
});

test("every shader renders, masks composite correctly, GIF and ZIP encode real frames", async ({
  page,
}) => {
  await page.goto("./");
  const result = await page.evaluate(async () => {
    const { Renderer } = await import("/anim-album/src/engine/renderer.js");
    const { effects, effectDefaults } =
      await import("/anim-album/src/effects/index.js");
    const { defaults } = await import("/anim-album/src/engine/state.js");
    const { setMask } = await import("/anim-album/src/engine/mask.js");
    const { exportClip } = await import("/anim-album/src/export/exporter.js");
    const { unzipSync } =
      await import("/anim-album/node_modules/fflate/esm/browser.js");
    const source = document.createElement("canvas");
    source.width = source.height = 64;
    const x = source.getContext("2d");
    x.fillStyle = "white";
    x.fillRect(0, 0, 64, 64);
    x.fillStyle = "black";
    x.fillRect(32, 0, 32, 64);
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const r = new Renderer(c);
    r.setImage(source);
    const read = () => {
      const p = new Uint8Array(64 * 64 * 4);
      r.gl.readPixels(0, 0, 64, 64, r.gl.RGBA, r.gl.UNSIGNED_BYTE, p);
      return p;
    };
    const shaders = effects.map((e) => {
      r.render(e, effectDefaults(e), defaults, 1);
      return {
        id: e.id,
        error: r.gl.getError(),
        nonEmpty: read().some((v) => v > 0),
      };
    });
    const mask = document.createElement("canvas");
    mask.width = mask.height = 64;
    const m = mask.getContext("2d");
    m.fillStyle = "black";
    m.fillRect(0, 0, 64, 64);
    m.fillStyle = "white";
    m.fillRect(0, 0, 32, 64);
    setMask(mask);
    const e = effects[3];
    const style = { ...defaults, brightness: -0.5, duration: 3, fps: 24 };
    r.render(e, { ...effectDefaults(e), amplitude: 0 }, style, 0);
    const pixels = read();
    const inside = pixels[(32 * 64 + 16) * 4],
      outside = pixels[(32 * 64 + 48) * 4];
    const zip = await exportClip({
      image: source,
      effect: e,
      params: { ...effectDefaults(e), amplitude: 0 },
      style,
      format: "png",
      maxSize: 64,
    });
    const files = unzipSync(new Uint8Array(await zip.arrayBuffer()));
    const blob = new Blob([files["frame-0001.png"]], { type: "image/png" });
    const bitmap = await createImageBitmap(blob);
    const target = document.createElement("canvas");
    target.width = target.height = 64;
    const t = target.getContext("2d");
    t.drawImage(bitmap, 0, 0);
    const pngInside = t.getImageData(16, 32, 1, 1).data[0],
      pngOutside = t.getImageData(48, 32, 1, 1).data[0];
    bitmap.close();
    const gif = await exportClip({
      image: source,
      effect: effects[0],
      params: effectDefaults(effects[0]),
      style,
      format: "gif",
      maxSize: 64,
    });
    const signature = new TextDecoder().decode(
      new Uint8Array(await gif.arrayBuffer()).slice(0, 6),
    );
    setMask(null);
    r.dispose();
    return {
      shaders,
      inside,
      outside,
      pngInside,
      pngOutside,
      frames: Object.keys(files).length,
      signature,
      gifBytes: gif.size,
    };
  });
  expect(result.shaders.every((s) => s.error === 0 && s.nonEmpty)).toBe(true);
  expect(result.inside).toBeGreaterThan(100);
  expect(result.inside).toBeLessThan(150);
  expect(result.outside).toBe(0);
  expect(result.pngInside).toBe(result.inside);
  expect(result.pngOutside).toBe(result.outside);
  expect(result.frames).toBe(72);
  expect(result.signature).toBe("GIF89a");
  expect(result.gifBytes).toBeGreaterThan(100);
});

test("WebM dialog produces a decodable download", async ({ page }) => {
  await page.goto("./");
  await page.getByRole("button", { name: "or try the sample cover" }).click();
  await page.getByRole("option", { name: "Pixelate/Depixelate", exact: true }).click();
  await page.getByRole("button", { name: "Export", exact: true }).click();
  await page.getByRole("tab", { name: "Download media", exact: true }).click();
  if (await page.getByRole("button", { name: "Export clip" }).isDisabled()) {
    await page.getByRole("tab", { name: "GIF", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "Export clip" }),
    ).toBeEnabled();
    return;
  }
  await page
    .getByRole("dialog")
    .getByRole("slider", { name: "Duration (seconds)" })
    .fill("3");
  await page.getByRole("button", { name: "Export clip" }).click();
  const download = page.locator("#download");
  await expect(download).toBeVisible({ timeout: 30000 });
  await expect(page.getByRole("dialog", { name: "Export complete" }).locator("video")).toBeVisible();
  const result = await download.evaluate(async (a) => {
    const response = await fetch(a.href);
    const blob = await response.blob();
    const v = document.createElement("video");
    v.src = a.href;
    await new Promise((resolve, reject) => {
      v.onloadeddata = resolve;
      v.onerror = () => reject(new Error(v.error.message));
      v.load();
    });
    return { size: blob.size, width: v.videoWidth, height: v.videoHeight };
  });
  expect(result.size).toBeGreaterThan(1000);
  expect(result.width).toBe(1080);
  expect(result.height).toBe(1080);
  await page.getByRole("button", { name: "Close preview" }).click();
  await page.getByRole("button", { name: "Close export" }).click();
  await page.goBack();
  await expect(page.locator("#sample")).toBeVisible();
  await page.goForward();
  await expect(page.locator("#preview")).toBeVisible();
});

test("transparent GIF and PNG preserve alpha; cancel releases export ownership", async ({
  page,
}) => {
  await page.goto("./");
  const result = await page.evaluate(async () => {
    const { exportClip } = await import("/anim-album/src/export/exporter.js");
    const { isExporting } = await import("/anim-album/src/engine/activity.js");
    const { effects, effectDefaults } =
      await import("/anim-album/src/effects/index.js");
    const { defaults } = await import("/anim-album/src/engine/state.js");
    const { unzipSync } =
      await import("/anim-album/node_modules/fflate/esm/browser.js");
    const image = document.createElement("canvas");
    image.width = image.height = 32;
    const ctx = image.getContext("2d");
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, 16, 32);
    const options = {
      image,
      effect: effects[3],
      params: { ...effectDefaults(effects[3]), amplitude: 0 },
      style: { ...defaults, duration: 0.25, fps: 24 },
      transparent: true,
      maxSize: 32,
    };
    const alpha = async (blob) => {
      const img = new Image(),
        url = URL.createObjectURL(blob);
      try {
        img.src = url;
        await img.decode();
        const c = document.createElement("canvas");
        c.width = c.height = 32;
        const x = c.getContext("2d");
        x.drawImage(img, 0, 0);
        return [
          x.getImageData(4, 16, 1, 1).data[3],
          x.getImageData(28, 16, 1, 1).data[3],
        ];
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    const gif = await exportClip({ ...options, format: "gif" });
    const zip = await exportClip({ ...options, format: "png" });
    const files = unzipSync(new Uint8Array(await zip.arrayBuffer()));
    const png = new Blob([files["frame-0001.png"]], { type: "image/png" });
    const controller = new AbortController();
    let canceled = false;
    try {
      await exportClip({
        ...options,
        format: "png",
        signal: controller.signal,
        onProgress: () => controller.abort(),
      });
    } catch (e) {
      canceled = e.name === "AbortError";
    }
    return {
      gif: await alpha(gif),
      png: await alpha(png),
      canceled,
      busy: isExporting(),
    };
  });
  expect(result.gif).toEqual([255, 0]);
  expect(result.png).toEqual([255, 0]);
  expect(result.canceled).toBe(true);
  expect(result.busy).toBe(false);
});

test("WebGL unavailable shows an actionable inline error", async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return type === "webgl2" ? null : original.call(this, type, ...args);
    };
  });
  await page.goto("./");
  await page.getByRole("button", { name: "or try the sample cover" }).click();
  await expect(page.locator("#landing-error")).toContainText(
    "Enable hardware acceleration",
  );
});
