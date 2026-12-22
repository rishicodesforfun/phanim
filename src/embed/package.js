import { zip } from "fflate";
import { Renderer } from "../engine/renderer.js";
import { dimensions } from "../engine/state.js";
import { readResponseBlob } from "../engine/response-blob.js";
import {
  readRecipe,
  embedCode,
  embedColors,
  recipeName,
  playerName,
} from "./recipe.js";

const encode = (text) => new TextEncoder().encode(text);
const png = (canvas) =>
  new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) =>
        blob
          ? resolve(blob.arrayBuffer())
          : reject(new Error("Could not encode an embed image.")),
      "image/png",
    );
  });
const collectZip = (files) =>
  new Promise((resolve, reject) => {
    zip(files, { level: 5 }, (error, bytes) =>
      error
        ? reject(error)
        : resolve(new Blob([bytes], { type: "application/zip" })),
    );
  });

export async function embedPackage({
  image,
  effect,
  params,
  style,
  layers,
  mask,
  loop,
  hover,
  signal,
}) {
  const accent =
    getComputedStyle(document.documentElement)
      .getPropertyValue("--accent")
      .trim() || embedColors.accent;
  const recipe = {
    phanim: 1,
    image: "image.png",
    poster: "poster.png",
    whole: { effect: effect.id, params },
    layers: layers.map(
      (
        {
          name,
          effectId,
          params: settings,
          opacity,
          feather,
          blend,
          visible,
          mask,
        },
        index,
      ) => ({
        name,
        effect: effectId,
        params: settings,
        opacity,
        feather,
        blend,
        visible,
        mask: mask ? `mask-${index + 1}.png` : null,
      }),
    ),
    style,
    loop,
    accent,
    ...(mask ? { mask: "whole-mask.png" } : {}),
    ...(hover ? { hover } : {}),
  };
  const normalized = readRecipe(recipe, location.href);
  const [w, h] = dimensions(
    style.aspect,
    image,
    Math.min(1080, Math.max(image.width, image.height)),
  );
  const poster = document.createElement("canvas");
  poster.width = w;
  poster.height = h;
  const renderer = new Renderer(poster);
  let posterBytes;
  try {
    renderer.setImage(image);
    renderer.render(effect, params, style, 0, {
      layers,
      sourceMask: mask,
      useMask: !!mask,
    });
    posterBytes = new Uint8Array(await png(poster));
  } finally {
    renderer.dispose();
    renderer.gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
  signal?.throwIfAborted();
  const files = { "poster.png": [posterBytes, { level: 0 }] };
  const addImage = async (name, source) => {
    files[name] = [new Uint8Array(await png(source)), { level: 0 }];
  };
  await Promise.all([
    addImage(recipe.image, image),
    ...layers.map(
      (layer, idx) =>
        layer.mask && addImage(recipe.layers[idx].mask, layer.mask),
    ),
    mask && addImage(recipe.mask, mask),
  ]);
  const player = await fetch(`${import.meta.env.BASE_URL}${playerName}`, {
    signal,
    credentials: "omit",
    redirect: "error",
  });
  if (!player.ok) throw new Error("Could not download the phanim player.");
  const playerBlob = await readResponseBlob(player, 512 * 1024);
  const playerBytes = new Uint8Array(await playerBlob.arrayBuffer());
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-384", playerBytes));
  const integrity = "sha384-" + btoa(String.fromCharCode(...hash));
  const snippet = embedCode(undefined, undefined, undefined, integrity);
  signal?.throwIfAborted();
  files[playerName] = playerBytes;
  if (hover) recipe.hover.to = normalized.hover.to;
  files[recipeName] = encode(JSON.stringify(recipe, null, 2) + "\n");
  files["index.html"] = encode(`<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>phanim animation</title>
<style>body{margin:24px auto;padding:0 16px;max-width:640px}phanim-player{display:block;width:100%;aspect-ratio:${w}/${h}}phanim-player>img{display:block;width:100%;height:100%;object-fit:contain}</style>
${snippet.replace("></phanim-player>", '><img src="./poster.png" alt="Animated image"></phanim-player>')}
</html>
`);
  files["README.txt"] = encode(
    `1. Upload this folder to your website or web host. Keep the files together.
2. Open the uploaded index.html in your browser to preview the animation.
3. In phanim, enter the folder or preview page URL and choose Copy embed code. Leave the URL blank if the page you are editing is in that same folder.
4. Paste the code into a custom HTML block or your page's HTML where you want the animation to appear.

If the files are hosted on a different origin, configure the file host to allow your website's origin in Access-Control-Allow-Origin.
`,
  );
  const maskBytes = Object.entries(files)
    .filter(([name]) => name.includes("mask") && name.endsWith(".png"))
    .reduce((total, [, [data]]) => total + data.length, 0);
  const blob = await collectZip(files);
  signal?.throwIfAborted();
  return {
    blob,
    integrity,
    sizes: {
      player: playerBytes.length,
      image: files[recipe.image][0].length,
      masks: maskBytes,
      poster: posterBytes.length,
    },
  };
}
