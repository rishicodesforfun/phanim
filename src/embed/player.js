import { assetURL, readRecipe } from "./recipe.js";
import { loadScene, readAsset } from "./assets.js";
import { imageDimensions } from "../engine/image-dimensions.js";
import {
  releaseScene,
  renderScene,
  subscribe,
  unsubscribe,
  wake,
} from "./runtime.js";

const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const markup = `<style>
  :host { display: block; position: relative; width: 100%; aspect-ratio: var(--phanim-ratio, 1); }
  img, canvas, slot { display: block; position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; }
  img[hidden], canvas[hidden], slot[hidden] { display: none; }
  canvas { pointer-events: none; }
</style>
<slot></slot><img part="poster" referrerpolicy="no-referrer" hidden><canvas part="canvas" role="img" hidden></canvas>`;

class PhanimPlayer extends HTMLElement {
  static observedAttributes = ["src", "poster", "alt", "paused", "autoplay"];

  constructor() {
    super();
    const root = this.attachShadow({ mode: "open" });
    root.innerHTML = markup;
    this.poster = root.querySelector("img");
    this.canvas = root.querySelector("canvas");
    this.fallbackSlot = root.querySelector("slot");
    this.setHover = (event) => {
      if (event.pointerType !== "mouse") return;
      this.hovering = event.type === "pointerenter";
      wake();
    };
    this.motion = () => {
      if (!this.motionAllowed) {
        this.hovering = false;
        this.mix = 0;
        this.showPoster("poster");
      } else {
        this.resetClock();
        this.dirty = true;
        this.prepare();
      }
      wake();
    };
  }

  get motionAllowed() {
    return this.getAttribute("autoplay") === "always" || !reduced.matches;
  }

  connectedCallback() {
    subscribe(this);
    this.observer = new IntersectionObserver(([entry]) => {
      this.visible = entry.isIntersecting;
      this.resetClock();
      if (this.visible) this.prepare();
      wake();
    });
    this.observer.observe(this);
    this.resizeObserver = new ResizeObserver(() => {
      this.dirty = true;
      wake();
    });
    this.resizeObserver.observe(this);
    this.addEventListener("pointerenter", this.setHover);
    this.addEventListener("pointerleave", this.setHover);
    reduced.addEventListener("change", this.motion);
    this.start();
  }

  disconnectedCallback() {
    this.observer.disconnect();
    this.resizeObserver.disconnect();
    this.removeEventListener("pointerenter", this.setHover);
    this.removeEventListener("pointerleave", this.setHover);
    reduced.removeEventListener("change", this.motion);
    this.request?.abort();
    if (this.recipePoster) URL.revokeObjectURL(this.recipePoster);
    releaseScene(this.scene);
    this.scene = null;
    this.visible = false;
    unsubscribe(this);
  }

  attributeChangedCallback(name) {
    if (!this.isConnected || !this.observer) return;
    if (name === "src") this.start();
    else if (name === "autoplay") this.motion();
    else if (name === "paused") {
      this.resetClock();
      if (this.hasAttribute("paused")) this.dataset.state = "paused";
      wake();
    }
    else this.updatePoster();
  }

  resetClock() {
    this.last = 0;
    this.nextDraw = 0;
  }

  updatePoster() {
    const alt = this.getAttribute("alt") ?? "Animated image";
    this.poster.alt = alt;
    this.canvas.setAttribute("aria-label", alt);
    let url = this.recipePoster;
    if (this.hasAttribute("poster")) {
      try {
        url = assetURL(this.getAttribute("poster"), this.baseURI);
      } catch {
        /* A valid recipe poster or a slotted image can still be shown. */
      }
    }
    if (url) {
      if (this.poster.src !== url) this.poster.src = url;
    } else this.poster.removeAttribute("src");
    const visible = !this.canvas.hidden && this.motionAllowed;
    this.poster.hidden = visible || !url;
    this.fallbackSlot.hidden = visible || !!url;
  }

  showPoster(state) {
    this.dataset.state = state;
    this.canvas.hidden = true;
    this.updatePoster();
  }

  fallback(error) {
    this.failed = true;
    releaseScene(this.scene);
    this.scene = null;
    this.showPoster("fallback");
    this.dispatchEvent(
      new CustomEvent("phanimerror", { detail: error.message }),
    );
    wake();
  }

  async start() {
    this.request?.abort();
    if (this.recipePoster) URL.revokeObjectURL(this.recipePoster);
    releaseScene(this.scene);
    this.scene = this.recipe = this.recipePoster = null;
    this.style.removeProperty("--phanim-ratio");
    this.failed = this.loading = this.hovering = false;
    this.time = this.mix = 0;
    this.resetClock();
    this.dirty = true;
    this.showPoster("loading");
    const controller = (this.request = new AbortController());
    try {
      const url = assetURL(this.getAttribute("src"), this.baseURI);
      const signal = AbortSignal.any([
        controller.signal,
        AbortSignal.timeout(15000),
      ]);
      const asset = await readAsset(url, signal, 128 * 1024);
      const input = JSON.parse(await asset.blob.text());
      if (controller.signal.aborted) return;
      const allowedOrigins = (this.getAttribute("asset-origins") ?? "")
        .split(/\s+/)
        .filter(Boolean)
        .map((origin) => new URL(assetURL(origin, asset.url)).origin);
      this.recipe = readRecipe(input, asset.url, allowedOrigins);
      if (!this.hasAttribute("poster")) {
        readAsset(this.recipe.poster, signal, 5 * 1024 * 1024)
          .then(async ({ blob }) => {
            const [width, height] = await imageDimensions(blob);
            if (controller.signal.aborted || width * height > 4_000_000) return;
            this.recipePoster = URL.createObjectURL(blob);
            this.updatePoster();
          })
          .catch(() => {});
      }
      this.recipe.accentRGB = this.recipe.accent
        .slice(1)
        .match(/../g)
        .map((value) => parseInt(value, 16) / 255);
      const ratio = this.recipe.style.aspect;
      if (ratio !== "original")
        this.style.setProperty("--phanim-ratio", ratio.replace(":", " / "));
      if (!this.motionAllowed) this.showPoster("poster");
      else this.prepare();
    } catch (error) {
      if (!controller.signal.aborted) this.fallback(error);
    }
  }

  async prepare() {
    if (
      !this.recipe ||
      this.scene ||
      this.loading ||
      this.failed ||
      !this.motionAllowed ||
      !this.visible
    )
      return;
    const request = this.request;
    this.loading = true;
    try {
      const signal = AbortSignal.any([
        request.signal,
        AbortSignal.timeout(20000),
      ]);
      const scene = await loadScene(this.recipe, signal);
      if (request.signal.aborted) return;
      this.scene = scene;
      if (this.recipe.style.aspect === "original")
        this.style.setProperty(
          "--phanim-ratio",
          `${scene.image.width} / ${scene.image.height}`,
        );
      this.dirty = true;
      wake();
    } catch (error) {
      if (!request.signal.aborted) this.fallback(error);
    } finally {
      if (this.request === request) this.loading = false;
    }
  }

  get readyToDraw() {
    return (
      this.visible &&
      !this.hasAttribute("paused") &&
      this.motionAllowed &&
      this.scene &&
      !this.failed &&
      (this.dirty ||
        this.recipe.loop !== "once" ||
        this.time < this.recipe.style.duration ||
        (this.recipe.hover && this.mix !== Number(this.hovering)))
    );
  }

  draw(now) {
    if (!this.dirty && now < this.nextDraw) return;
    const interval = 1000 / this.recipe.style.fps;
    if (!this.last) this.nextDraw = now + interval;
    else if (now >= this.nextDraw)
      this.nextDraw = now + interval - ((now - this.nextDraw) % interval);
    const delta = this.last ? Math.min((now - this.last) / 1000, 0.12) : 0;
    this.last = now;
    const { duration } = this.recipe.style;
    const loop = this.recipe.loop;
    if (loop === "once") this.time = Math.min(duration, this.time + delta);
    else
      this.time =
        (this.time + delta) % (loop === "ping-pong" ? 2 * duration : duration);
    const time =
      loop === "ping-pong" && this.time > duration
        ? 2 * duration - this.time
        : this.time;
    if (this.recipe.hover)
      this.mix = this.hovering
        ? Math.min(1, this.mix + delta / 0.18)
        : Math.max(0, this.mix - delta / 0.18);
    renderScene(this.canvas, this.scene, this.recipe, time, this.mix);
    this.dirty = false;
    this.canvas.hidden = false;
    this.poster.hidden = this.fallbackSlot.hidden = true;
    this.dataset.state = "playing";
    if (!this.readyToDraw) this.resetClock();
  }
}

if (!customElements.get("phanim-player"))
  customElements.define("phanim-player", PhanimPlayer);
