import { isExporting } from "../engine/activity.js";
import { Renderer } from "../engine/renderer.js";
import { defaults } from "../engine/state.js";
import { effects, effectDefaults } from "../effects/index.js";
export function thumbnails(
  root,
  image,
  onError,
  { maxLive = Infinity, posters = false } = {},
) {
  const source = document.createElement("canvas");
  source.width = source.height = 144;
  let renderer;
  try {
    renderer = new Renderer(source);
    renderer.setImage(image);
  } catch (e) {
    for (const canvas of root.querySelectorAll("[data-thumbnail]"))
      canvas
        .getContext("2d")
        .drawImage(image, 0, 0, canvas.width, canvas.height);
    onError?.(e);
    return Object.assign(() => {}, { refresh() {} });
  }
  const tracked = new Map();
  const visible = new Set();
  const io = new IntersectionObserver((entries) => {
    for (const e of entries)
      if (e.isIntersecting) visible.add(e.target);
      else visible.delete(e.target);
  });
  let targets = [];
  function refresh() {
    const canvases = new Set(root.querySelectorAll("[data-thumbnail]"));
    for (const canvas of tracked.keys()) {
      if (canvases.has(canvas)) continue;
      io.unobserve(canvas);
      visible.delete(canvas);
      tracked.delete(canvas);
    }
    for (const canvas of canvases) {
      if (tracked.has(canvas)) continue;
      const effect = effects.find((e) => e.id === canvas.dataset.thumbnail);
      tracked.set(canvas, {
        canvas,
        ctx: canvas.getContext("2d"),
        effect,
        params: effectDefaults(effect),
      });
      io.observe(canvas);
    }
    targets = [...tracked.values()];
  }
  refresh();
  let frame,
    last = 0,
    cursor = 0;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  function paint(target, t, still) {
    renderer.render(
      target.effect,
      target.params,
      defaults,
      still ? 1.25 : (t / 1000) % 5,
      { useMask: false },
    );
    target.ctx.clearRect(0, 0, 144, 144);
    target.ctx.drawImage(source, 0, 0);
    target.drawn = true;
  }
  const draw = (t) => {
    if (!document.hidden && !isExporting() && t - last > 32) {
      last = t;
      const focused = targets.find(
        (target) =>
          visible.has(target.canvas) &&
          target.canvas.parentElement.matches(":hover, :focus-visible"),
      );
      const undrawn =
        (posters || reduced.matches) &&
        targets.find(
          (target) => !target.drawn && (posters || visible.has(target.canvas)),
        );
      const live = targets
        .filter((target) => visible.has(target.canvas))
        .slice(0, maxLive);
      const target =
        (!reduced.matches && focused) ||
        undrawn ||
        (!reduced.matches && live[cursor++ % live.length]);
      if (target) {
        try {
          paint(
            target,
            t,
            reduced.matches ||
              (target === undrawn && !visible.has(target.canvas)),
          );
        } catch (e) {
          onError?.(e);
          cancelAnimationFrame(frame);
          return;
        }
      }
    }
    frame = requestAnimationFrame(draw);
  };
  frame = requestAnimationFrame(draw);
  const stop = () => {
    cancelAnimationFrame(frame);
    io.disconnect();
    renderer.dispose();
    renderer.gl.getExtension("WEBGL_lose_context")?.loseContext();
  };
  return Object.assign(stop, { refresh });
}
