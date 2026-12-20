import { imageDimensions } from "./image-dimensions.js";
import { effects, effectDefaults } from "../effects/index.js";

export const maxLayers = 8;
export const blendModes = [
  "normal",
  "multiply",
  "screen",
  "overlay",
  "difference",
];
export const wholeLayerId = "whole";

export function layerCanvas(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

export function maskFromAlpha(source, invert = false) {
  const mask = layerCanvas(source.width, source.height);
  const context = mask.getContext("2d", { willReadFrequently: true });
  context.drawImage(source, 0, 0);
  const data = context.getImageData(0, 0, mask.width, mask.height);
  for (let i = 0; i < data.data.length; i += 4) {
    const value = invert ? 255 - data.data[i + 3] : data.data[i + 3];
    data.data[i] = data.data[i + 1] = data.data[i + 2] = value;
    data.data[i + 3] = 255;
  }
  context.putImageData(data, 0, 0);
  return mask;
}

function geometry(mask) {
  const { width, height } = mask;
  const pixels = mask.getContext("2d").getImageData(0, 0, width, height).data;
  let left = width,
    right = 0,
    top = height,
    bottom = 0,
    sumX = 0,
    sumY = 0,
    count = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (pixels[(y * width + x) * 4] < 128) continue;
      left = Math.min(left, x);
      right = Math.max(right, x + 1);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y + 1);
      sumX += x + 0.5;
      sumY += y + 0.5;
      count++;
    }
  }
  if (!count) return null;
  return {
    bbox: [left / width, 1 - bottom / height, right / width, 1 - top / height],
    center: [sumX / count / width, 1 - sumY / count / height],
  };
}

// Fill a downsampled hole with nearby original RGBA pixels, then smooth on upscale.
// Transparent neighbors remain transparent in the resulting plate.
export async function buildPlate(image, mask) {
  await new Promise((resolve) => setTimeout(resolve, 0));
  const scale = Math.min(1, 240 / Math.max(image.width, image.height));
  const w = Math.max(1, Math.round(image.width * scale)),
    h = Math.max(1, Math.round(image.height * scale));
  const small = layerCanvas(w, h),
    ctx = small.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(mask, 0, 0, w, h);
  const selection = ctx.getImageData(0, 0, w, h).data;
  const hole = new Uint8Array(w * h);
  const dilation = Math.max(1, Math.round(8 * scale));
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (selection[(y * w + x) * 4] < 96) continue;
      for (let dy = -dilation; dy <= dilation; dy++) {
        if (y + dy < 0 || y + dy >= h) continue;
        hole.fill(
          1,
          (y + dy) * w + Math.max(0, x - dilation),
          (y + dy) * w + Math.min(w, x + dilation + 1),
        );
      }
    }
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(image, 0, 0, w, h);
  const fill = ctx.getImageData(0, 0, w, h),
    filled = new Uint8Array(w * h),
    queue = new Int32Array(w * h);
  let end = 0;
  for (let i = 0; i < hole.length; i++)
    if (!hole[i]) {
      queue[end++] = i;
      filled[i] = 1;
    }
  if (!end) return layerCanvas(image.width, image.height);
  for (let start = 0; start < end; start++) {
    const i = queue[start],
      x = i % w;
    for (const j of [
      x > 0 ? i - 1 : -1,
      x + 1 < w ? i + 1 : -1,
      i - w,
      i + w,
    ]) {
      if (j < 0 || j >= hole.length || filled[j]) continue;
      filled[j] = 1;
      queue[end++] = j;
      fill.data.copyWithin(j * 4, i * 4, i * 4 + 4);
    }
  }
  ctx.putImageData(fill, 0, 0);
  const plate = layerCanvas(image.width, image.height);
  plate.getContext("2d").drawImage(small, 0, 0, plate.width, plate.height);
  return plate;
}

export async function makeLayer(
  image,
  mask,
  settings = {},
  id = crypto.randomUUID(),
) {
  const bounds = mask
    ? geometry(mask)
    : { bbox: [0, 0, 1, 1], center: [0.5, 0.5] };
  if (!bounds) return null;
  const effect =
    effects.find((effect) => effect.id === settings.effectId) || effects[0];
  const params = effectDefaults(effect);
  for (const p of effect.params) {
    const value = settings.params?.[p.key];
    if (Number.isFinite(value))
      params[p.key] = Math.max(p.min, Math.min(p.max, value));
  }
  return {
    id,
    name: typeof settings.name === "string" && settings.name ? settings.name.slice(0, 48) : "Element",
    mask,
    plate: mask ? await buildPlate(image, mask) : null,
    ...bounds,
    effectId: effect.id,
    params,
    opacity: Number.isFinite(settings.opacity)
      ? Math.max(0, Math.min(1, settings.opacity))
      : 1,
    feather: Number.isFinite(settings.feather)
      ? Math.max(0, Math.min(50, settings.feather))
      : 2,
    blend: blendModes.includes(settings.blend) ? settings.blend : "normal",
    visible: settings.visible !== false,
  };
}

export function serializeLayers(layers) {
  return layers.map(({ mask, plate, bbox, center, id, ...settings }) => {
    if (!mask) return { ...settings, mask: null };
    const scale = Math.min(1, 384 / Math.max(mask.width, mask.height));
    const small = layerCanvas(
      Math.max(1, Math.round(mask.width * scale)),
      Math.max(1, Math.round(mask.height * scale)),
    );
    small.getContext("2d").drawImage(mask, 0, 0, small.width, small.height);
    return { ...settings, mask: small.toDataURL("image/png") };
  });
}

export function imageKey(image) {
  const sample = layerCanvas(32, 32);
  const ctx = sample.getContext("2d");
  ctx.drawImage(image, 0, 0, 32, 32);
  let sum = 2166136261;
  for (const v of ctx.getImageData(0, 0, 32, 32).data)
    sum = Math.imul(sum ^ v, 16777619);
  return `${image.width}x${image.height}:${sum >>> 0}`;
}

export async function readLayers(image, rows, reuse) {
  if (!Array.isArray(rows)) return [];
  const result = [];
  for (const row of rows.slice(0, maxLayers - 1)) {
    if (!row || !effects.some((e) => e.id === row.effectId)) continue;
    if (reuse || !row.mask) {
      result.push(await makeLayer(image, null, row));
      continue;
    }
    if (
      typeof row.mask !== "string" ||
      row.mask.length > 450000 ||
      !/^data:image\/png;base64,[\w+/=]+$/.test(row.mask)
    )
      continue;
    const bytes = Uint8Array.from(atob(row.mask.split(",")[1]), (char) =>
      char.charCodeAt(0),
    );
    const blob = new Blob([bytes], { type: "image/png" });
    const dimensions = await imageDimensions(blob).catch(() => null);
    if (!dimensions || Math.max(...dimensions) > 384) continue;
    const source = new Image();
    source.src = row.mask;
    await source.decode();
    if (Math.max(source.width, source.height) > 384) continue;
    const mask = layerCanvas(image.width, image.height);
    mask.getContext("2d").drawImage(source, 0, 0, mask.width, mask.height);
    const layer = await makeLayer(image, mask, row);
    if (layer) result.push(layer);
  }
  return result;
}
