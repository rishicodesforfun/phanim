// Mount the scene, scheduling work only while its hero is visible.
import { isExporting } from "../engine/activity.js";
import { LOOP, quality, timing } from "./config.js";
import { sceneState, sceneTransition } from "./state.js";
import { SceneRenderer } from "./renderer.js";

export function mountScene(
  canvas,
  { hero = canvas.parentElement, bloom, alwaysAnimate = false } = {},
) {
  const selection = sceneState();
  const transition = sceneTransition(selection);
  const renderer = new SceneRenderer(canvas, transition, bloom);
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  let frame = 0,
    last = 0,
    nextDraw = 0,
    elapsed = 0,
    autoTime = 0,
    atlasAt = -Infinity;
  let alive = true,
    ready = false,
    visible = false,
    dirty = true,
    atlasDirty = true,
    low = false,
    instant = false;
  const reduced = () => reduce.matches && !alwaysAnimate;
  let windowAt = 0,
    windowCost = 0,
    windowFrames = 0,
    scroll = 0;

  function schedule() {
    const active =
      alive && ready && visible && !document.hidden && !isExporting();
    if (!active || (reduced() && !dirty)) {
      cancelAnimationFrame(frame);
      frame = 0;
      last = 0;
      nextDraw = 0;
    } else if (!frame) frame = requestAnimationFrame(tick);
  }
  function measure() {
    const { clientWidth, clientHeight } = hero;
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
    if (!reduced() && !dirty && now < nextDraw) {
      schedule();
      return;
    }
    const interval = 1000 / quality.fps;
    if (!last) nextDraw = now + interval;
    else if (now >= nextDraw)
      nextDraw = now + interval - ((now - nextDraw) % interval);
    const start = performance.now();
    const still = reduced();
    const dt = still || !last ? 0 : Math.min(0.15, (now - last) / 1000);
    last = now;
    elapsed = (elapsed + dt) % LOOP;
    if (selection.auto) autoTime += dt;
    if (autoTime >= timing.auto) {
      autoTime -= timing.auto;
      selection.mood = (selection.mood + 1) % 4;
      if (selection.mood === 0) selection.season = (selection.season + 1) % 4;
      announce();
    }
    const changing = transition.advance(dt, still || instant);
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
      reduced() ? 0 : elapsed / LOOP,
      reduced() ? 0 : scroll,
      !still,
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
    const rect = hero.getBoundingClientRect();
    scroll = Math.max(0, Math.min(1, -rect.top / Math.max(1, rect.height)));
  }
  function gust(event) {
    if (reduced() || !visible) return;
    const rect = hero.getBoundingClientRect();
    renderer.gustX = ((event.clientX - rect.left) / rect.width) * renderer.cols;
    renderer.gustY = ((event.clientY - rect.top) / rect.height) * renderer.rows;
    renderer.gust = 2.4;
  }
  function motion() {
    if (alwaysAnimate) return;
    last = 0;
    elapsed = 0;
    renderer.gust = 0;
    invalidate();
  }
  const resize = new ResizeObserver(measure);
  const intersection = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    schedule();
  });
  resize.observe(hero);
  intersection.observe(hero);
  window.addEventListener("scroll", scrolled, { passive: true });
  window.addEventListener("resize", measure);
  hero.addEventListener("pointermove", gust, { passive: true });
  hero.addEventListener("pointerdown", gust, { passive: true });
  document.addEventListener("visibilitychange", schedule);
  document.addEventListener("exportactivitychange", schedule);
  reduce.addEventListener("change", motion);
  document.fonts
    .load('500 16px "Geist Mono Variable"')
    .catch(() => {})
    .then(() => {
      if (!alive) return;
      ready = true;
      measure();
      scrolled();
    });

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
