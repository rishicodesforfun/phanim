import { test, expect } from "@playwright/test";
import { readFile } from "node:fs/promises";

async function startProject(page) {
  await page.goto("./");
  await page.getByRole("button", { name: "Try the sample cover" }).click();
  await page.getByRole("option", { name: "Zoom pulse", exact: true }).click();
}

test("a project keeps its artwork, layer, style, and loop across refresh", async ({
  page,
}) => {
  await startProject(page);
  await page.getByRole("radio", { name: "9:16" }).check();
  await page.getByLabel("Loop mode").selectOption("ping-pong");
  await page.getByRole("button", { name: "Mask & Overlays" }).click();
  await page.getByRole("button", { name: "Focus mask canvas" }).click();
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Add mask as layer" }).click();
  await expect(
    page.getByRole("button", { name: "Element 1", exact: true }),
  ).toBeVisible();
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const request = indexedDB.open("phanim-projects", 1);
        const db = await new Promise((resolve, reject) => {
          request.onsuccess = () => resolve(request.result);
          request.onerror = reject;
        });
        try {
          const get = db
            .transaction("projects")
            .objectStore("projects")
            .get(history.state.projectId);
          return await new Promise((resolve) => {
            get.onsuccess = () => resolve(get.result?.layers?.length);
          });
        } finally {
          db.close();
        }
      }),
    )
    .toBe(1);
  await page.reload();
  await expect(page.getByRole("radio", { name: "9:16" })).toBeChecked();
  await expect(page.getByLabel("Loop mode")).toHaveValue("ping-pong");
  await expect(page.locator("#preview")).toBeVisible();
  await page.getByRole("button", { name: "Layers", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Element 1", exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "phanim home" }).click();
  await page
    .locator("#recent-projects")
    .getByRole("button", { name: "After Hours", exact: true })
    .click();
  await expect(page.getByRole("radio", { name: "9:16" })).toBeChecked();
});

test("command search, focus mode and canvas tools work together", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await startProject(page);
  await page.keyboard.press("Control+k");
  const search = page.getByRole("combobox", { name: "Find a style" });
  await expect(search).toBeFocused();
  await search.fill("Glow");
  await search.press("ArrowDown");
  await search.press("Enter");
  await expect(page.locator("#style-picker")).toHaveAccessibleName(
    "Style: Glow pulse",
  );
  await page.getByLabel("Canvas zoom").selectOption("2");
  await expect(
    page.getByRole("button", { name: "Pan", exact: true }),
  ).toBeEnabled();
  await page.getByRole("button", { name: "Safe-area guides" }).click();
  await expect(page.locator(".safe-area")).toBeVisible();
  const canvas = page.locator("#preview");
  await canvas.focus();
  await page.keyboard.down("Backslash");
  await expect(page.locator("#original-preview")).toBeVisible();
  await page.keyboard.up("Backslash");
  await expect(page.locator("#original-preview")).toBeHidden();
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("navigation", { name: "Editor tools" }),
  ).toBeHidden();
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("navigation", { name: "Editor tools" }),
  ).toBeVisible();
  await page.keyboard.press("?");
  await expect(
    page.getByRole("dialog", { name: "Keyboard shortcuts" }),
  ).toBeVisible();
});

test("Discord preset downloads a square GIF under the size limit", async ({
  page,
}) => {
  await startProject(page);
  await page.getByRole("button", { name: "Export", exact: true }).click();
  await page.getByRole("tab", { name: "Download media" }).click();
  await page.getByLabel("Export preset").selectOption("discord");
  await page.getByRole("button", { name: "Export clip" }).click();
  await expect(
    page.getByRole("button", { name: "Copy README Markdown" }),
  ).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download GIF" }).click();
  const bytes = await readFile(await (await download).path());
  expect(bytes.subarray(0, 3).toString()).toBe("GIF");
  expect(bytes.readUInt16LE(6)).toBe(bytes.readUInt16LE(8));
  expect(bytes.length).toBeLessThan(256_000);
});

test("WebCodecs MP4 export writes a playable H.264 file when supported", async ({
  page,
}) => {
  await page.goto("./");
  const result = await page.evaluate(async () => {
    if (!window.VideoEncoder) return null;
    const config = await VideoEncoder.isConfigSupported({
      codec: "avc1.42001f",
      width: 64,
      height: 64,
      bitrate: 1_200_000,
    });
    if (!config.supported) return null;
    const { exportClip } = await import("/anim-album/src/export/exporter.js");
    const { effects, effectDefaults } =
      await import("/anim-album/src/effects/index.js");
    const { defaults } = await import("/anim-album/src/engine/state.js");
    const image = document.createElement("canvas");
    image.width = image.height = 64;
    const ctx = image.getContext("2d");
    ctx.fillStyle = "#8855ff";
    ctx.fillRect(0, 0, 64, 64);
    const effect = effects.find((item) => item.id === "kenburns");
    const clip = await exportClip({
      image,
      effect,
      params: effectDefaults(effect),
      style: { ...defaults, fps: 24, duration: 1 },
      maxSize: 64,
      format: "mp4",
    });
    const bytes = new Uint8Array(await clip.arrayBuffer());
    const video = document.createElement("video");
    const url = URL.createObjectURL(clip);
    try {
      await new Promise((resolve, reject) => {
        video.onloadedmetadata = resolve;
        video.onerror = () => reject(new Error(video.error.message));
        video.src = url;
      });
      return [
        clip.type,
        String.fromCharCode(...bytes.subarray(4, 8)),
        video.videoWidth,
        video.duration,
      ];
    } finally {
      URL.revokeObjectURL(url);
    }
  });
  test.skip(result === null, "This browser has no H.264 WebCodecs encoder.");
  expect(result).toEqual(["video/mp4", "ftyp", 64, 1]);
});
