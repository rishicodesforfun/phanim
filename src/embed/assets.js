import { readResponseBlob } from "../engine/response-blob.js";
import { loadImage, maxImageBytes } from "../engine/image.js";
import { layerCanvas, makeLayer } from "../engine/layers.js";

export async function readAsset(url, signal, limit, type) {
  const response = await fetch(url, {
    signal,
    mode: "cors",
    credentials: "omit",
    redirect: "error",
    referrerPolicy: "no-referrer",
  });
  if (!response.ok || !response.body)
    throw new Error(`Could not load embed asset (${response.status}).`);
  return {
    url: response.url || url,
    blob: await readResponseBlob(response, limit, type),
  };
}

async function artwork(
  url,
  signal,
  { mask = false, maxPixels = 20_000_000 } = {},
) {
  const { blob } = await readAsset(
    url,
    signal,
    mask ? 5 * 1024 * 1024 : maxImageBytes,
  );
  return loadImage(blob, { maxPixels });
}

async function maskImage(url, image, signal, maxPixels) {
  const source = await artwork(url, signal, { mask: true, maxPixels });
  if (source.width === image.width && source.height === image.height)
    return source;
  const canvas = layerCanvas(image.width, image.height);
  canvas.getContext("2d").drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

export async function loadScene(recipe, signal) {
  const image = await artwork(recipe.image, signal);
  const maskCount =
    Number(Boolean(recipe.mask)) +
    recipe.layers.filter((layer) => layer.mask).length;
  // Reserve at most 16 megapixels across every mask in one scene.
  const maskLimit = Math.min(
    4_000_000,
    Math.floor(16_000_000 / Math.max(1, maskCount)),
  );
  const mask =
    recipe.mask && (await maskImage(recipe.mask, image, signal, maskLimit));
  const layers = [];
  for (const [index, settings] of recipe.layers.entries()) {
    signal.throwIfAborted();
    if (!settings.mask) {
      layers.push({ ...settings, mask: null });
      continue;
    }
    const bitmap = await maskImage(settings.mask, image, signal, maskLimit);
    const layer = await makeLayer(
      image,
      bitmap,
      settings,
      `embed-layer-${index}`,
    );
    layers.push(layer ?? { ...settings, index, mask: null });
  }
  signal.throwIfAborted();
  return { image, mask, layers };
}
