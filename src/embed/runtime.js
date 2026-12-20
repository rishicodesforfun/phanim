import { Renderer } from "../engine/renderer.js";
import { dimensions } from "../engine/state.js";

const players = new Set();
let frame = 0;
let renderer,
  currentImage,
  unavailable = false;
const reduced = matchMedia("(prefers-reduced-motion: reduce)");

function tick(now) {
  frame = 0;
  if (document.hidden) return;
  for (const player of players) {
    if (!player.readyToDraw) continue;
    try {
      player.draw(now);
    } catch (error) {
      player.fallback(error);
    }
  }
  wake();
}

export function wake() {
  const active =
    !document.hidden &&
    [...players].some((player) => player.readyToDraw);
  if (active && !frame) frame = requestAnimationFrame(tick);
  else if (!active && frame) {
    cancelAnimationFrame(frame);
    frame = 0;
  }
}

function resetTimes() {
  for (const player of players) player.resetClock();
  wake();
}

export function subscribe(player) {
  if (!players.size) {
    document.addEventListener("visibilitychange", resetTimes);
    reduced.addEventListener("change", resetTimes);
  }
  players.add(player);
}
export function unsubscribe(player) {
  players.delete(player);
  if (!players.size) {
    document.removeEventListener("visibilitychange", resetTimes);
    reduced.removeEventListener("change", resetTimes);
  }
  wake();
}

export function renderScene(output, scene, recipe, time, mix) {
  if (unavailable)
    throw new Error("Live playback is unavailable. Showing the poster.");
  if (!renderer) {
    try {
      const canvas = document.createElement("canvas");
      renderer = new Renderer(canvas);
      canvas.addEventListener("renderererror", () => {
        unavailable = true;
        for (const player of players)
          player.fallback(new Error("Live playback was interrupted."));
      });
    } catch (error) {
      unavailable = true;
      throw error;
    }
  }
  const host = output.getRootNode().host;
  const cap = Math.min(
    1080,
    Math.max(
      1,
      Math.round(
        Math.max(host.clientWidth, host.clientHeight) *
          Math.min(devicePixelRatio, 1.5),
      ),
    ),
  );
  const [width, height] = dimensions(recipe.style.aspect, scene.image, cap);
  const canvas = renderer.canvas;
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  if (output.width !== width || output.height !== height) {
    output.width = width;
    output.height = height;
  }
  if (currentImage !== scene.image) {
    renderer.setImage(scene.image, { shared: true });
    currentImage = scene.image;
  }
  const hover = recipe.hover;
  let params = recipe.whole.params;
  let layers = scene.layers;
  if (hover && mix > 0) {
    const value = hover.from + (hover.to - hover.from) * mix;
    if (hover.layer === "whole") params = { ...params, [hover.param]: value };
    else
      layers = layers.map((layer, index) =>
        index === hover.layer
          ? { ...layer, params: { ...layer.params, [hover.param]: value } }
          : layer,
      );
  }
  renderer.render(recipe.whole.effect, params, recipe.style, time, {
    layers,
    sourceMask: scene.mask,
    accent: recipe.accentRGB,
    retainTextures: true,
  });
  const ctx = output.getContext("2d");
  ctx.globalCompositeOperation = "copy";
  ctx.drawImage(canvas, 0, 0);
}

export function releaseScene(scene) {
  if (!scene || !renderer) return;
  renderer.releaseSource(scene.image);
  renderer.releaseSource(scene.mask);
  for (const layer of scene.layers) {
    renderer.releaseSource(layer.mask);
    renderer.releaseSource(layer.plate);
  }
  if (currentImage === scene.image) currentImage = null;
}
