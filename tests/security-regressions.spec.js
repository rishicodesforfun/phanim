import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { unzipSync } from "fflate";
import { readResponseBlob } from "../src/engine/response-blob.js";
import { imageDimensions } from "../src/engine/image-dimensions.js";

test("bounds streamed artwork without a content-length header", async () => {
  let canceled = false;
  const response = new Response(
    new ReadableStream({
      pull(controller) {
        controller.enqueue(new Uint8Array(4));
      },
      cancel() {
        canceled = true;
      },
    }),
  );
  await expect(readResponseBlob(response, 6)).rejects.toThrow("size limit");
  expect(canceled).toBe(true);
});

test("validates image headers before decoding", async ({ page }) => {
  await page.goto("./");
  const sizes = await page.evaluate(async () => {
    const { loadImage } = await import("/anim-album/src/engine/image.js");
    const canvas = document.createElement("canvas");
    canvas.width = 20;
    canvas.height = 10;
    return Promise.all(
      ["png", "jpeg", "webp"].map(async (format) => {
        const blob = await new Promise((done) =>
          canvas.toBlob(done, `image/${format}`),
        );
        try {
          await loadImage(blob, { maxPixels: 199 });
          return "accepted";
        } catch (error) {
          return error.message;
        }
      }),
    );
  });
  expect(sizes).toEqual(
    Array(3).fill("The image exceeds the pixel limit. Resize it first."),
  );
  await expect(
    imageDimensions(new Blob(["not an image"], { type: "image/png" })),
  ).rejects.toThrow("image header");
});

test("embed assets require the recipe origin or an explicit allowlist", async ({
  page,
}) => {
  const recipe = JSON.parse(
    await readFile("public/embed-demo/animation.phanim.json", "utf8"),
  );
  await page.goto("./");
  const check = (allowedOrigins) =>
    page.evaluate(
      async ({ recipe, allowedOrigins }) => {
        const { readRecipe } = await import("/anim-album/src/embed/recipe.js");
        return readRecipe(
          recipe,
          "https://publisher.example/animation.phanim.json",
          allowedOrigins,
        );
      },
      { recipe, allowedOrigins },
    );
  expect((await check([])).image).toBe("https://publisher.example/image.png");
  recipe.layers[0].mask = "https://assets.example/layer.png";
  await expect(check([])).rejects.toThrow("invalid");
  expect((await check(["https://assets.example"])).layers[0].mask).toBe(
    recipe.layers[0].mask,
  );
});

test("export dialog restores only an already-playing editor preview", async ({
  page,
}) => {
  await page.goto("./");
  await page.locator("#sample").click();
  await page.getByRole("option", { name: "Zoom pulse", exact: true }).click();
  const exportButton = page.getByRole("button", {
    name: "Export",
    exact: true,
  });
  const close = page.getByRole("button", { name: "Close export" });
  const pause = page.getByRole("button", { name: "Pause animation" });
  const play = page.getByRole("button", { name: "Play animation" });

  await exportButton.click();
  await close.click();
  await expect(pause).toBeVisible();

  await pause.click();
  await exportButton.click();
  await close.click();
  await expect(play).toBeVisible();
});

test("PNG ZIP can stream frames without returning an in-memory archive", async ({
  page,
}) => {
  await page.goto("./");
  const bytes = await page.evaluate(async () => {
    const { exportClip } = await import("/anim-album/src/export/exporter.js");
    const { effects, effectDefaults } =
      await import("/anim-album/src/effects/index.js");
    const { defaults } = await import("/anim-album/src/engine/state.js");
    const effect = effects.find(({ id }) => id === "kenburns");
    const image = document.createElement("canvas");
    image.width = image.height = 16;
    image.getContext("2d").fillRect(0, 0, 16, 16);
    const chunks = [];
    const result = await exportClip({
      image,
      effect,
      params: effectDefaults(effect),
      style: { ...defaults, duration: 3, fps: 24 },
      format: "png",
      maxSize: 16,
      writable: {
        async write(chunk) {
          chunks.push(chunk);
        },
      },
    });
    if (result !== null)
      throw new Error("Streaming should not return a ZIP blob");
    return Array.from(new Uint8Array(await new Blob(chunks).arrayBuffer()));
  });
  const frames = unzipSync(Uint8Array.from(bytes));
  expect(Object.keys(frames)).toHaveLength(72);
  expect(Array.from(frames["frame-0001.png"].slice(0, 4))).toEqual([
    137, 80, 78, 71,
  ]);
});
