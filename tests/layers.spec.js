import { test, expect } from "@playwright/test";
import fs from "node:fs/promises";

const sample =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+Xl2sAAAAASUVORK5CYII=";
const artifact = (name) =>
  `artifacts/${process.env.TEST_BROWSER || "chrome"}-${name}.png`;

async function covers(page) {
  await page.route("https://musicbrainz.org/ws/2/**", (route) =>
    route.fulfill({
      json: { "release-groups": [] },
      headers: { "access-control-allow-origin": "*" },
    }),
  );
  await page.route("https://itunes.apple.com/search?**", (route) =>
    route.fulfill({
      json: {
        results: [
          {
            trackName: "Midnight Drift",
            artistName: "Sample Artist",
            collectionName: "Night Studies",
            artworkUrl100: "https://images.mzstatic.com/test/100x100bb.png",
          },
        ],
      },
    }),
  );
  await page.route("https://images.mzstatic.com/**", (route) =>
    route.fulfill({
      contentType: "image/png",
      body: Buffer.from(sample, "base64"),
      headers: { "access-control-allow-origin": "*" },
    }),
  );
}
for (const [width, height] of [
  [1440, 900],
  [768, 1024],
  [390, 844],
]) {
  test(`search and three element layers at ${width}px`, async ({ page }) => {
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    await page.setViewportSize({ width, height });
    await covers(page);
    await page.goto("./");
    await fs.mkdir("artifacts", { recursive: true });
    const search = page.locator(".hero").getByRole("combobox", {
      name: "Search for an album",
    });
    await expect(search).toBeVisible();
    await page.screenshot({ path: artifact(`search-${width}`) });
    await search.fill("Midnight Drift Sample Artist");
    await expect(
      page.getByRole("option", { name: /Night Studies/ }),
    ).toHaveCount(1);
    await page
      .getByRole("option", { name: /Night Studies/ })
      .scrollIntoViewIfNeeded();
    await page.screenshot({ path: artifact(`results-${width}`) });
    await page.getByRole("option", { name: /Night Studies/ }).click();
    await page.getByRole("button", { name: "Animate photo" }).click();
    await expect(page.locator("#preview")).toBeVisible();
    await page.locator(".editor-header .wordmark").click();
    await page.getByRole("button", { name: "Try the sample cover" }).click();
    await page.getByRole("option", { name: "Pixelate/Depixelate", exact: true }).click();
    for (let i = 0; i < 3; i++) {
      await page.locator("#tab-overlays").click();
      await page.getByRole("button", { name: "Focus mask canvas" }).click();
      for (let n = 0; n < i + 1; n++)
        await page.keyboard.press("Shift+ArrowRight");
      await page.keyboard.press("Enter");
      await page.getByRole("button", { name: "Add mask as layer" }).click();
      await expect(page.locator(".layer-item")).toHaveCount(i + 1);
    }
    await page.locator('[data-suggestion="float"]').click();
    await expect(page.locator("#style-picker")).toHaveAccessibleName(
      "Style: Float",
    );
    await page.getByRole("button", { name: "Move down: Element 3" }).click();
    await expect(page.locator(".layer-item").nth(1)).toContainText("Element 3");
    await page.getByRole("button", { name: "Undo", exact: true }).click();
    await expect(page.locator(".layer-item").nth(2)).toContainText("Element 3");
    if (width < 900) await page.locator("#tab-layers").scrollIntoViewIfNeeded();
    await page.screenshot({ path: artifact(`elements-${width}`) });
    await page.locator("#tab-effect").click();
    await page.locator(".preview-stage").scrollIntoViewIfNeeded();
    await page.screenshot({ path: artifact(`three-layers-${width}`) });
    await page.getByRole("button", { name: "Export", exact: true }).click();
    await page.screenshot({ path: artifact(`layer-export-${width}`) });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    expect(errors).toEqual([]);
  });
}

test("layered renderer exports transparent PNG and GIF, plus WebM where supported", async ({
  page,
}) => {
  await page.goto("./");
  const outcome = await page.evaluate(async () => {
    const { Renderer } = await import("/anim-album/src/engine/renderer.js");
    const { makeLayer } = await import("/anim-album/src/engine/layers.js");
    const { effects, effectDefaults } =
      await import("/anim-album/src/effects/index.js");
    const { defaults } = await import("/anim-album/src/engine/state.js");
    const { exportClip, supportedWebM } =
      await import("/anim-album/src/export/exporter.js");
    const { unzipSync } =
      await import("/anim-album/node_modules/fflate/esm/browser.js");
    const c = () =>
      Object.assign(document.createElement("canvas"), {
        width: 64,
        height: 64,
      });
    const image = c(),
      mask = c(),
      target = c();
    const context = image.getContext("2d");
    context.fillStyle = "white";
    context.fillRect(12, 16, 12, 16);
    const m = mask.getContext("2d");
    m.fillStyle = "black";
    m.fillRect(0, 0, 64, 64);
    m.fillStyle = "white";
    m.fillRect(12, 16, 12, 16);
    const layer = await makeLayer(image, mask, {
      effectId: "float",
      params: { height: 0.09, sway: 0.08 },
    });
    const effect = effects.find((e) => e.id === "wave"),
      params = { ...effectDefaults(effect), amplitude: 0 };
    const style = { ...defaults, duration: 3, fps: 24 };
    const r = new Renderer(target);
    r.setImage(image);
    r.render(effect, params, style, 0, { transparent: true, layers: [layer] });
    const error = r.gl.getError();
    const args = {
      image,
      effect,
      params,
      style,
      layers: [layer],
      maxSize: 64,
      transparent: true,
    };
    const step = async (description, perform) => {
      try {
        return await perform();
      } catch (error) {
        throw new Error(description + ": " + error.message);
      }
    };
    const png = await step("PNG export", () =>
      exportClip({ ...args, format: "png" }),
    );
    const gif = await step("GIF export", () =>
      exportClip({ ...args, format: "gif" }),
    );
    const frames = await step("PNG zip read", async () =>
      unzipSync(new Uint8Array(await png.arrayBuffer())),
    );
    const alpha = async (blob) => {
      const url = URL.createObjectURL(blob);
      try {
        const picture = new Image();
        picture.src = url;
        await picture.decode();
        const out = c().getContext("2d");
        out.drawImage(picture, 0, 0);
        return [
          out.getImageData(0, 0, 1, 1).data[3],
          out.getImageData(24, 24, 1, 1).data[3],
        ];
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    let codec, videoWidth;
    if (supportedWebM().length) {
      const webm = await exportClip({
        ...args,
        transparent: false,
        format: "webm",
        onCodec: (value) => (codec = value),
      });
      const url = URL.createObjectURL(webm),
        video = document.createElement("video");
      try {
        await new Promise((resolve, reject) => {
          video.onloadeddata = resolve;
          video.onerror = () => reject(new Error(video.error?.message));
          video.src = url;
        });
        videoWidth = video.videoWidth;
      } finally {
        URL.revokeObjectURL(url);
      }
    }
    r.dispose();
    return {
      error,
      count: Object.keys(frames).length,
      png: await step("PNG alpha decode", () =>
        alpha(new Blob([frames["frame-0001.png"]], { type: "image/png" })),
      ),
      gif: await step("GIF alpha decode", () => alpha(gif)),
      codec,
      videoWidth,
    };
  });
  console.log("Layer export", outcome);
  expect(outcome.error).toBe(0);
  expect(outcome.count).toBe(72);
  expect(outcome.png).toEqual([0, 255]);
  expect(outcome.gif).toEqual([0, 255]);
  if (outcome.codec) expect(outcome.videoWidth).toBe(64);
});

test("layer presets restore masks and can retain styles without regions", async ({
  page,
}) => {
  await page.goto("./");
  await page.getByRole("button", { name: "Try the sample cover" }).click();
  await page.getByRole("option", { name: "Pixelate/Depixelate", exact: true }).click();
  await page.locator("#tab-overlays").click();
  await page.getByRole("button", { name: "Focus mask canvas" }).click();
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Add mask as layer" }).click();
  await page.getByRole("button", { name: "Element 1", exact: true }).waitFor();
  await page.locator('[data-suggestion="float"]').click();
  await page.locator("#tab-effect").click();
  await page.getByText("Presets", { exact: true }).click();
  await page.getByRole("button", { name: "Save locally" }).click();
  const payload = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("anim-album:My preset")),
  );
  expect(payload.layers[0].effectId).toBe("float");
  expect(payload.layers[0].mask).toMatch(/^data:image\/png;base64,/);
  await page.locator("#tab-layers").click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await page.locator("#tab-effect").click();
  await page.getByText("Presets", { exact: true }).click();
  await page.getByRole("button", { name: "Load saved" }).click();
  await expect(page.locator("#toast")).toHaveText("Preset loaded.");
  await page.locator("#tab-layers").click();
  await page.getByRole("button", { name: "Element 1", exact: true }).click();
  await expect(page.locator("#style-picker")).toHaveAccessibleName(
    "Style: Float",
  );
  await expect(
    page.getByRole("button", { name: "Select region for this layer" }),
  ).toHaveCount(0);
  await page.locator("#tab-effect").click();
  await page.getByText("Presets", { exact: true }).click();
  await page.getByRole("checkbox", { name: "Reuse on a new image" }).check();
  await page.getByRole("button", { name: "Load saved" }).click();
  await expect(page.locator("#toast")).toContainText("Select new regions");
  await page.locator("#tab-layers").click();
  await page.getByRole("button", { name: "Element 1", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Select region for this layer" }),
  ).toBeVisible();
});

test("blocked artwork offers a download link", async ({ page }) => {
  await covers(page);
  await page.route(
    "https://images.mzstatic.com/test/1000x1000bb.png",
    (route) => route.abort("failed"),
  );
  await page.goto("./");
  await page
    .locator(".hero")
    .getByRole("combobox", { name: "Search for an album" })
    .fill("Midnight Drift");
  await page.getByRole("option", { name: /Night Studies/ }).click();
  await expect(page.locator(".hero .album-status")).toContainText(
    "Download it and drop it in",
  );
  await expect(
    page.getByRole("link", { name: "Download it and drop it in" }),
  ).toHaveAttribute("href", /600x600bb/);
});
