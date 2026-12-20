import { recordWebM } from "./webm.js";
import { Renderer } from "../engine/renderer.js";
import { dimensions } from "../engine/state.js";
import { setExporting } from "../engine/activity.js";

export const webmTypes = [
  "video/webm;codecs=vp9",
  "video/webm;codecs=vp8",
  "video/webm",
];
export function supportedWebM() {
  return typeof MediaRecorder === "undefined"
    ? []
    : webmTypes.filter((type) => MediaRecorder.isTypeSupported(type));
}
const abort = (signal) => {
  if (signal?.aborted) throw new DOMException("Export canceled.", "AbortError");
};
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
function png(canvas) {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob
          ? resolve(blob)
          : reject(new Error("Could not encode the PNG frame.")),
      "image/png",
    ),
  );
}

export const zipMemoryLimit = 256 * 1024 * 1024;

export function estimatePngZipBytes(image, style, size) {
  const [width, height] = dimensions(style.aspect, image, size);
  return (
    (width * height * 4 + height + 1024) *
    Math.round(style.duration * style.fps)
  );
}

export async function exportClip({
  image,
  effect,
  params,
  layers,
  style,
  format,
  transparent = false,
  signal,
  onProgress = () => {},
  onCodec = () => {},
  onFirstFrame,
  maxSize,
  paletteSize = 256,
  writable,
}) {
  abort(signal);
  const size = maxSize ?? (format === "gif" ? 480 : 1080);
  if (
    format === "png" &&
    !writable &&
    estimatePngZipBytes(image, style, size) > zipMemoryLimit
  )
    throw new Error(
      "Choose a smaller PNG size, lower frame rate, or save directly to disk.",
    );
  const canvas = document.createElement("canvas");
  // GIF uses a capped resolution to keep palette quantization feasible on phones.
  [canvas.width, canvas.height] = dimensions(style.aspect, image, size);
  if (format === "mp4") {
    canvas.width = Math.max(2, Math.round(canvas.width / 2) * 2);
    canvas.height = Math.max(2, Math.round(canvas.height / 2) * 2);
  }
  const renderer = new Renderer(canvas);
  renderer.setImage(image);
  const frames = Math.round(style.duration * style.fps),
    render = (i) =>
      renderer.render(effect, params, style, i / style.fps, {
        transparent,
        layers,
      });
  try {
    setExporting(true);
    if (format === "mp4") {
      const { recordMP4 } = await import("./mp4.js");
      return await recordMP4(canvas, render, style, signal, onProgress);
    }
    if (format === "webm") {
      if (document.hidden)
        throw new Error("Keep this tab visible while recording WebM.");
      const types = supportedWebM().filter(
        (t) => !transparent || t.includes("vp9"),
      );
      if (!types.length)
        throw new Error(
          "This browser cannot record this WebM format. Choose GIF or PNG sequence.",
        );
      return await recordWebM(
        canvas,
        render,
        types,
        style,
        signal,
        onProgress,
        onCodec,
      );
    }
    const read = document.createElement("canvas");
    read.width = canvas.width;
    read.height = canvas.height;
    const ctx = read.getContext("2d", { willReadFrequently: true });
    if (format === "gif") {
      const { GIFEncoder, quantize, applyPalette } = await import("gifenc");
      const gif = GIFEncoder();
      for (let i = 0; i < frames; i++) {
        abort(signal);
        render(i);
        ctx.clearRect(0, 0, read.width, read.height);
        ctx.drawImage(canvas, 0, 0);
        const rgba = ctx.getImageData(0, 0, read.width, read.height).data;
        const palette = quantize(rgba, paletteSize - Number(transparent), {
            format: "rgb565",
          }),
          indexed = applyPalette(rgba, palette, "rgb565");
        let transparentIndex = 0;
        if (transparent) {
          transparentIndex = palette.length;
          palette.push([0, 0, 0]);
          for (let j = 0; j < indexed.length; j++)
            if (rgba[j * 4 + 3] < 128) indexed[j] = transparentIndex;
        }
        gif.writeFrame(indexed, read.width, read.height, {
          palette,
          // Distribute centisecond rounding so the total GIF duration stays exact.
          delay:
            (Math.round(((i + 1) * 100) / style.fps) -
              Math.round((i * 100) / style.fps)) *
            10,
          repeat: 0,
          transparent,
          transparentIndex,
          dispose: 2,
        });
        onProgress((i + 1) / frames);
        await tick();
      }
      gif.finish();
      return new Blob([gif.bytesView()], { type: "image/gif" });
    }
    const { Zip, ZipPassThrough } = await import("fflate");
    const chunks = [];
    let bytes = 0;
    const zip = new Zip((error, data) => {
      if (error) throw error;
      bytes += data.byteLength;
      if (!writable && bytes > zipMemoryLimit)
        throw new Error(
          "This ZIP exceeds the memory limit. Choose a smaller export.",
        );
      chunks.push(data);
    });
    async function flush() {
      if (!writable) return;
      for (const chunk of chunks) {
        abort(signal);
        await writable.write(chunk);
      }
      chunks.length = 0;
    }
    try {
      for (let i = 0; i < frames; i++) {
        abort(signal);
        render(i);
        const blob = await png(canvas);
        if (i === 0) onFirstFrame?.(blob);
        const file = new ZipPassThrough(
          `frame-${String(i + 1).padStart(4, "0")}.png`,
        );
        zip.add(file);
        file.push(new Uint8Array(await blob.arrayBuffer()), true);
        await flush();
        onProgress((i + 1) / frames);
        await tick();
      }
      abort(signal);
      zip.end();
      await flush();
      abort(signal);
    } catch (error) {
      zip.terminate();
      throw error;
    }
    return writable ? null : new Blob(chunks, { type: "application/zip" });
  } finally {
    setExporting(false);
    renderer.dispose();
    renderer.gl.getExtension("WEBGL_lose_context")?.loseContext();
    canvas.width = canvas.height = 1;
  }
}
