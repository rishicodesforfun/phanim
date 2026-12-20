// Mount the scene, scheduling work only while its hero is visible.
import { isExporting } from "../engine/activity.js";
import { LOOP, quality, timing } from "./config.js";
import { sceneState, sceneTransition } from "./state.js";
import { SceneRenderer } from "./renderer.js";

// Carry the landscape through in-app navigation, including weather transitions.
const selection = sceneState();
const transition = sceneTransition(selection);
let elapsed = 0;
let autoTime = 0;

export function mountScene(
  canvas,
  { hero = canvas.parentElement, bloom } = {},
) {
  const backdrop = canvas.parentElement;
  const renderer = new SceneRenderer(canvas, transition, bloom);
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  let frame = 0,
    last = 0,
    nextDraw = 0,
    atlasAt = -Infinity;
  let alive = true,
    visible = false,
    dirty = true,
    atlasDirty = true,
    low = false,
    instant = false;
  let windowAt = 0,
    windowCost = 0,
    windowFrames = 0,
    scroll = 0;

  function schedule() {
    const active =
      alive && renderer.cols && visible && !document.hidden && !isExporting();
    if (!active) {
      cancelAnimationFrame(frame);
      frame = 0;
      last = 0;
      nextDraw = 0;
    } else if (!frame) frame = requestAnimationFrame(tick);
  }
  function measure() {
    const { clientWidth, clientHeight } = backdrop;
    if (!clientWidth || !clientHeight) return;
    if (renderer.resize(clientWidth, clientHeight, low)) atlasDirty = true;
    invalidate();
  }
  function invalidate() {
    dirty = true;
    schedule();
  }
  function announce(changePalette = true) {
    if (changePalette) {
      transition.choose();
      atlasDirty = true;
    }
    invalidate();
  }
  function tick(now) {
    frame = 0;
    if (isExporting()) return;
    if (!dirty && now < nextDraw) {
      schedule();
      return;
    }
    const interval = 1000 / quality.fps;
    if (!last) nextDraw = now + interval;
    else if (now >= nextDraw)
      nextDraw = now + interval - ((now - nextDraw) % interval);
    const start = performance.now();
    const gentle = reduce.matches;
    const dt = last ? Math.min(0.15, (now - last) / 1000) : 0;
    last = now;
    elapsed = (elapsed + dt * (gentle ? 0.5 : 1)) % LOOP;
    if (selection.auto) autoTime += dt;
    if (autoTime >= timing.auto) {
      autoTime -= timing.auto;
      selection.mood = (selection.mood + 1) % 4;
      if (selection.mood === 0) selection.season = (selection.season + 1) % 4;
      announce();
    }
    const changing = transition.advance(dt, instant);
    instant = false;
    if (
      atlasDirty ||
      (changing && now - atlasAt >= 1000 / quality.atlasHz) ||
      (changing && !transition.active)
    ) {
      renderer.paintAtlas();
      atlasAt = now;
      atlasDirty = false;
    }
    renderer.gust *= Math.exp((-dt * 3) / timing.gust);
    renderer.render(
      elapsed / LOOP,
      gentle ? 0 : scroll,
      !gentle,
    );
    dirty = false;
    if (!windowAt) windowAt = now;
    windowCost += performance.now() - start;
    windowFrames++;
    if (now - windowAt >= quality.sampleMs) {
      const average = windowCost / windowFrames;
      if (import.meta.env.DEV)
        console.debug(
          `Signal Hill: ${average.toFixed(2)} ms/frame (${renderer.cols} × ${renderer.rows}, target ${quality.targetMs} ms)`,
        );
      if (average > quality.slowFrame) {
        if (!document.documentElement.classList.contains("lite"))
          document.documentElement.classList.add("lite");
        else if (!low) {
          low = true;
          measure();
        }
      }
      windowAt = now;
      windowCost = windowFrames = 0;
    }
    schedule();
  }
  function scrolled() {
    const rect = backdrop.getBoundingClientRect();
    scroll = Math.max(0, Math.min(1, -rect.top / Math.max(1, rect.height)));
  }
  function gust(event) {
    if (reduce.matches || !visible) return;
    const rect = backdrop.getBoundingClientRect();
    renderer.gustX = ((event.clientX - rect.left) / rect.width) * renderer.cols;
    renderer.gustY = ((event.clientY - rect.top) / rect.height) * renderer.rows;
    renderer.gust = 2.4;
  }
  function motion() {
    last = 0;
    renderer.gust = 0;
    invalidate();
  }
  const resize = new ResizeObserver(measure);
  const intersection = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    schedule();
  });
  resize.observe(backdrop);
  intersection.observe(backdrop);
  window.addEventListener("scroll", scrolled, { passive: true });
  window.addEventListener("resize", measure);
  hero.addEventListener("pointermove", gust, { passive: true });
  hero.addEventListener("pointerdown", gust, { passive: true });
  document.addEventListener("visibilitychange", schedule);
  document.addEventListener("exportactivitychange", schedule);
  reduce.addEventListener("change", motion);
  measure();
  scrolled();
  document.fonts
    ?.load('500 16px "Geist Mono Variable"')
    .then(() => {
      if (!alive) return;
      renderer.atlasMask = null;
      atlasDirty = true;
      invalidate();
    })
    .catch(() => {});

  return {
    setSeason(season) {
      if (!Number.isInteger(season) || season < 0 || season > 3) return;
      selection.season = season;
      selection.auto = false;
      instant = true;
      announce();
    },
    setMood(mood) {
      if (!Number.isInteger(mood) || mood < 0 || mood > 3) return;
      selection.mood = mood;
      selection.auto = false;
      instant = true;
      announce();
    },
    setAuto(auto) {
      selection.auto = !!auto;
      autoTime = 0;
      announce(false);
    },
    destroy() {
      alive = false;
      schedule();
      resize.disconnect();
      intersection.disconnect();
      window.removeEventListener("scroll", scrolled);
      window.removeEventListener("resize", measure);
      hero.removeEventListener("pointermove", gust);
      hero.removeEventListener("pointerdown", gust);
      document.removeEventListener("visibilitychange", schedule);
      document.removeEventListener("exportactivitychange", schedule);
      reduce.removeEventListener("change", motion);
    },
  };
}
