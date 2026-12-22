import { test, expect } from "@playwright/test";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { unzipSync } from "fflate";

const types = {
  html: "text/html",
  js: "text/javascript",
  json: "application/json",
  png: "image/png",
};

async function serve(files, use) {
  const server = createServer((request, response) => {
    const file = request.url.slice(1);
    const asset = files[file];
    if (!asset) {
      response.writeHead(404);
      response.end();
      return;
    }
    response.writeHead(200, {
      "Content-Type": types[file.split(".").pop()],
      "Access-Control-Allow-Origin": "*",
    });
    response.end(Buffer.from(asset));
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  try {
    return await use(`http://127.0.0.1:${server.address().port}`);
  } finally {
    server.closeAllConnections();
    await new Promise((done) => server.close(done));
  }
}

test("uploaded photo can go straight to website embed settings", async ({ page }) => {
  await page.goto("./");
  const png = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 32;
    canvas.getContext("2d").fillRect(0, 0, 32, 32);
    return canvas.toDataURL().split(",")[1];
  });
  await page.locator("#upload").setInputFiles({
    name: "photo.png",
    mimeType: "image/png",
    buffer: Buffer.from(png, "base64"),
  });
  await expect(page.getByRole("dialog", { name: "Choose what to make" })).toBeVisible();
  await page.getByRole("button", { name: "Add to a website", exact: false }).click();
  await expect(page.locator("#preview")).toBeVisible();
  await expect(page.getByRole("tab", { name: "Website embed" })).toHaveAttribute("aria-selected", "true");
});

test("website ZIP is the default and runs independently with multiple embeds and one WebGL context", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("./");
  await page.getByRole("button", { name: "Try the sample cover" }).click();
  await page.getByRole("option", { name: "Pixelate/Depixelate", exact: true }).click();
  await page.locator("#tab-overlays").click();
  await page.getByRole("button", { name: "Focus mask canvas" }).click();
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Add mask as layer" }).click();
  await expect(page.locator(".layer-item")).toHaveCount(1);
  await page.locator("#tab-overlays").click();
  await page.getByRole("button", { name: "Focus mask canvas" }).click();
  await page.keyboard.press("Shift+ArrowRight");
  await page.keyboard.press("Enter");
  await page.getByLabel("Loop mode").selectOption("ping-pong");
  await page.getByRole("button", { name: "Export", exact: true }).click();
  await expect(
    page.getByRole("tab", { name: "Website embed" }),
  ).toHaveAttribute("aria-selected", "true");
  await expect(
    page.getByRole("button", { name: "Copy embed code" }),
  ).toBeDisabled();
  const copy = page.getByLabel("Embed code", { exact: true });
  await expect(copy).toHaveValue("");
  await page.getByText("Hover interaction (optional)", { exact: true }).click();
  await page.getByLabel("Layer", { exact: true }).selectOption("whole");
  await page.getByLabel("Value on hover", { exact: true }).fill("8");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download website ZIP" }).click();
  await expect(copy).toHaveValue(/integrity="sha384-[\w+/=]+"/);
  await expect(page.getByRole("link", { name: "Download ZIP again" })).toBeVisible();
  const directory = page.getByRole("textbox", { name: "Uploaded folder URL (optional)" });
  await directory.fill("https://example.com/animations/my-photo");
  await expect(copy).toHaveValue(/src="https:\/\/example\.com\/animations\/my-photo\/phanim-player\.js"/);
  await directory.fill("https://example.com/animations/my-photo/index.html");
  await expect(copy).toHaveValue(/src="https:\/\/example\.com\/animations\/my-photo\/animation\.phanim\.json"/);
  await directory.fill("example.com/animations/my-photo");
  await expect(page.getByRole("button", { name: "Copy embed code" })).toBeDisabled();
  await expect(page.getByText("Enter the full folder URL", { exact: false })).toBeVisible();
  await directory.clear();
  await expect(copy).toHaveValue(/src="\.\/animation\.phanim\.json"/);
  const zip = await unzipSync(await readFile(await (await download).path()));
  const files = Object.fromEntries(
    Object.entries(zip).map(([name, data]) => [name, data]),
  );
  const json = JSON.parse(
    Buffer.from(files["animation.phanim.json"]).toString(),
  );
  expect(json.phanim).toBe(1);
  expect(json.layers[0].mask).toBe("mask-1.png");
  expect(json.mask).toBe("whole-mask.png");
  expect(json.loop).toBe("ping-pong");
  expect(json.hover.layer).toBe("whole");
  for (const filename of [
    "phanim-player.js",
    "image.png",
    "poster.png",
    "mask-1.png",
    "whole-mask.png",
  ])
    expect(files[filename].byteLength).toBeGreaterThan(100);
  expect(Buffer.from(files["phanim-player.js"]).toString()).not.toContain(
    "slimsam",
  );

  files["index.html"] = Buffer.from(files["index.html"])
    .toString()
    .replace(
      "</html>",
      '<phanim-player src="./animation.phanim.json" poster="./poster.png" alt="Second animation"></phanim-player></html>',
    );
  files["once.phanim.json"] = JSON.stringify({
    ...json,
    loop: "once",
    style: { ...json.style, duration: 3 },
  });
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    window.phanimWebGL = 0;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      if (type === "webgl2") window.phanimWebGL++;
      return original.call(this, type, ...args);
    };
  });
  await serve(files, async (url) => {
    const app = page.url();
    await page.goto(url + "/index.html");
    expect(new URL(page.url()).origin).not.toBe(new URL(app).origin);
    await expect(
      page.locator('phanim-player[data-state="poster"]'),
    ).toHaveCount(2);
    expect(await page.evaluate(() => window.phanimWebGL)).toBe(0);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await expect(
      page.locator('phanim-player[data-state="playing"]').first(),
    ).toBeVisible();
    await page.locator("phanim-player").last().scrollIntoViewIfNeeded();
    await expect(
      page.locator('phanim-player[data-state="playing"]'),
    ).toHaveCount(2);
    expect(await page.evaluate(() => window.phanimWebGL)).toBe(1);
    await serve(
      {
        "index.html": `<script type="module" src="${url}/phanim-player.js"></script>
      <phanim-player src="${url}/once.phanim.json" poster="${url}/poster.png" style="width: 240px"></phanim-player>`,
      },
      async (origin) => {
        await page.goto(origin + "/index.html");
        await expect(
          page.locator('phanim-player[data-state="playing"]'),
        ).toBeVisible();
        expect(await page.evaluate(() => window.phanimWebGL)).toBe(1);
        const player = page.locator("phanim-player");
        await page.waitForFunction(
          () => document.querySelector("phanim-player").time >= 3,
        );
        const frame = () =>
          player.locator("canvas").evaluate((canvas) => canvas.toDataURL());
        const before = await frame();
        await player.hover();
        await expect.poll(frame).not.toBe(before);
        await page.mouse.move(1, 1);
        await expect.poll(frame).toBe(before);
      },
    );
  });
});

test("invalid recipes, broken assets, and missing WebGL keep a visible poster", async ({
  page,
}) => {
  const root = new URL("../public/embed-demo/", import.meta.url);
  const recipe = JSON.parse(
    await readFile(new URL("animation.phanim.json", root), "utf8"),
  );
  await page.goto("./");
  const runtime = await (await page.request.get("./phanim-player.js")).body();
  const files = {
    "phanim-player.js": runtime,
    "index.html":
      '<script type="module" src="/phanim-player.js"></script><phanim-player src="/invalid.json" poster="/poster.png" style="width:150px"></phanim-player><phanim-player src="/broken.json" poster="/poster.png" style="width:150px"></phanim-player><phanim-player src="/good.json" poster="/poster.png" style="width:150px"></phanim-player>',
    "invalid.json": JSON.stringify({ ...recipe, phanim: 9 }),
    "broken.json": JSON.stringify({ ...recipe, image: "missing.png" }),
    "good.json": JSON.stringify(recipe),
  };
  for (const name of [
    recipe.image,
    recipe.poster,
    ...recipe.layers.map((layer) => layer.mask),
  ])
    files[name] = await readFile(new URL(name, root));
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return type === "webgl2" ? null : original.call(this, type, ...args);
    };
  });
  await serve(files, async (url) => {
    await page.goto(url + "/index.html");
    await expect(
      page.locator('phanim-player[data-state="fallback"]'),
    ).toHaveCount(3);
    await expect
      .poll(() =>
        page
          .locator("phanim-player img")
          .evaluateAll(
            (images) =>
              images.filter(
                (img) => !img.hidden && img.complete && img.naturalWidth > 0,
              ).length,
          ),
      )
      .toBe(3);
  });
});
