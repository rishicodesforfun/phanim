import { defaults } from "./state.js";
import { effectDefaults } from "../effects/index.js";

export const styleRanges = [
  ["opacity", "Effect opacity", 0, 1, 0.01],
  ["speed", "Speed", 0.1, 3, 0.05],
  ["duration", "Duration (seconds)", 3, 8, 0.5],
  ["pixelSize", "Pixel size", 1, 64, 1],
  ["brightness", "Brightness", -0.5, 0.5, 0.01],
  ["contrast", "Contrast", 0, 2, 0.01],
  ["saturation", "Saturation", 0, 2, 0.01],
  ["hue", "Hue shift", -180, 180, 1],
  ["posterize", "Posterize (0 = off)", 0, 16, 1],
  ["grain", "Grain", 0, 1, 0.01],
  ["vignette", "Vignette", 0, 1, 0.01],
  ["aberration", "Chromatic aberration", 0, 1, 0.01],
  ["scanlines", "Scanlines", 0, 1, 0.01],
];

const choices = {
  easing: ["linear", "ease-in-out", "bounce"],
  blend: ["normal", "multiply", "screen", "overlay", "difference"],
  curve: ["flat", "fade in", "fade out", "pulse"],
  aspect: ["1:1", "9:16", "16:9", "original"],
  fps: [24, 30, 60],
};
const identity = (value) => value;
export const bounded = (value, min, max) => Math.max(min, Math.min(max, value));

export function readEffectParams(effect, input, convert = identity) {
  const params = effectDefaults(effect);
  for (const param of effect.params) {
    const value = convert(input?.[param.key]);
    if (Number.isFinite(value))
      params[param.key] = bounded(value, param.min, param.max);
  }
  return params;
}

export function readStyle(input, convert = identity) {
  const style = { ...defaults };
  for (const [key, , min, max] of styleRanges) {
    const value = convert(input?.[key]);
    if (Number.isFinite(value)) style[key] = bounded(value, min, max);
  }
  for (const [key, options] of Object.entries(choices))
    if (options.includes(input?.[key])) style[key] = input[key];
  if (
    typeof input?.background === "string" &&
    /^#[a-f0-9]{6}$/i.test(input.background)
  )
    style.background = input.background;
  const seed = convert(input?.seed);
  if (Number.isFinite(seed)) style.seed = bounded(Math.round(seed), 0, 99999);
  style.duotone = Number(input?.duotone === true || input?.duotone === 1);
  style.invert = input?.invert === true;
  const feather = convert(input?.feather);
  if (Number.isFinite(feather)) style.feather = bounded(feather, 0, 50);
  return style;
}
