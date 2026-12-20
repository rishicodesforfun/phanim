import { effects } from "../effects/index.js";
import {
  bounded,
  readEffectParams,
  readStyle,
} from "../engine/animation-options.js";
import { blendModes, maxLayers } from "../engine/layers.js";

export const recipeName = "animation.phanim.json";
export const playerName = "phanim-player.js";
export const loopModes = ["loop", "ping-pong", "once"];
export const embedColors = { accent: "#7c6cff", background: "#07070c" };
const hex = (value, fallback) =>
  typeof value === "string" && /^#[\da-f]{6}$/i.test(value) ? value : fallback;
const invalid = () =>
  new Error("This phanim website recipe is invalid or unsupported.");

export function assetURL(value, base) {
  if (typeof value !== "string" || !value.trim() || value.length > 2048)
    throw invalid();
  const url = new URL(value, base);
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password
  )
    throw invalid();
  return url.href;
}

function effectSettings(input) {
  const effect = effects.find((item) => item.id === input?.effect);
  if (!effect) throw invalid();
  return { effect, params: readEffectParams(effect, input.params) };
}

export function readRecipe(input, base, allowedOrigins = []) {
  if (
    input?.phanim !== 1 ||
    !Array.isArray(input.layers) ||
    input.layers.length >= maxLayers
  )
    throw invalid();
  const origins = new Set([new URL(base).origin, ...allowedOrigins]);
  function recipeAsset(value) {
    const url = assetURL(value, base);
    if (!origins.has(new URL(url).origin)) throw invalid();
    return url;
  }
  const image = recipeAsset(input.image);
  const poster = recipeAsset(input.poster);
  const style = readStyle({
    ...input.style,
    background: hex(input.style?.background, embedColors.background),
  });
  style.invert = input.style?.invert === true;
  const whole = effectSettings(input.whole);
  const layers = input.layers.map((item) => {
    const { effect, params } = effectSettings(item);
    return {
      effect,
      effectId: effect.id,
      params,
      name: typeof item.name === "string" ? item.name.slice(0, 48) : "Element",
      mask: item.mask == null ? null : recipeAsset(item.mask),
      opacity: Number.isFinite(item.opacity) ? bounded(item.opacity, 0, 1) : 1,
      feather: Number.isFinite(item.feather) ? bounded(item.feather, 0, 50) : 2,
      blend: blendModes.includes(item.blend) ? item.blend : "normal",
      visible: item.visible !== false,
    };
  });
  let hover = null;
  if (input.hover != null) {
    const { layer, param, to } = input.hover;
    const target =
      layer === "whole"
        ? whole
        : Number.isInteger(layer)
          ? layers[layer]
          : null;
    const definition = target?.effect.params.find(
      (item) => item.key === param && item.type === "range",
    );
    if (!definition || !Number.isFinite(to)) throw invalid();
    hover = {
      layer,
      param,
      to: bounded(to, definition.min, definition.max),
      from: target.params[param],
    };
  }
  return {
    image,
    poster,
    whole,
    layers,
    style,
    hover,
    mask: input.mask == null ? null : recipeAsset(input.mask),
    accent: hex(input.accent, embedColors.accent),
    loop: loopModes.includes(input.loop) ? input.loop : "loop",
  };
}

export function embedCode(
  directory = "./",
  name = "Animated image",
  script = directory + playerName,
  integrity = "",
) {
  const escape = (value) => value.replace(
    /[&"<>]/g,
    (char) => ({ "&": "&amp;", '"': "&quot;", "<": "&lt;", ">": "&gt;" })[char],
  );
  const sri = integrity ? ` integrity="${escape(integrity)}" crossorigin="anonymous"` : "";
  return `<script type="module" src="${escape(script)}"${sri}></script>
<phanim-player src="${escape(directory + recipeName)}" poster="${escape(directory + "poster.png")}" alt="${escape(name)}"></phanim-player>`;
}
