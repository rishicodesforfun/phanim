import { Button } from "./components/button.js";
import { toast } from "./components/toast.js";
import { mountAlbumSearch } from "./album-search.js";
import {
  mountSceneControls,
  sceneMarkup,
} from "./scene-controls.js";
import { coverCopy } from "./content.js";
import { icon } from "./icons.js";
import { generatedCover } from "../showcase/covers.js";
import { loadImage } from "../engine/image.js";
import { embedCode, playerName, recipeName } from "../embed/recipe.js";
import { escapeHTML } from "./components/text.js";
import { mountFileDrop } from "./components/file-drop.js";
import { choosePhotoIntent } from "./photo-intent.js";

export const wordmark =
  '<a class="wordmark" href="#" aria-label="phanim home">phanim<span aria-hidden="true"></span></a>';
function command(label) {
  return `<div class="command-bar glass glass-2"><div class="command-search"></div>
    ${Button({ label, glyph: "upload", variant: "primary" })}</div>`;
}
const demo = "./embed-demo/";
const site = new URL(import.meta.env.BASE_URL, document.baseURI);
const demoCode = embedCode(
  new URL(demo, site).href,
  "Animated Solar artwork",
  new URL(playerName, site).href,
);

function startPlayer() {
  if (document.querySelector("script[data-phanim-runtime]")) return;
  const script = document.createElement("script");
  script.type = "module";
  script.src = import.meta.env.BASE_URL + playerName;
  script.dataset.phanimRuntime = "";
  document.head.append(script);
}

export function landing(root, open) {
  root.innerHTML = `
    <header class="site-header">
      ${wordmark}
    </header>
    <main>
      <section class="hero">
        ${sceneMarkup}
        <div class="hero-content">
          <p class="hero-chip glass">Interactive images for the web</p>
          <h1>Make any photo <em class="gradient-text">interactive.</em></h1>
          <p class="lead">Animate the whole image or just one part, then embed it on your website.</p>
          ${command("Upload")}
          <p id="landing-error" class="inline-error" role="alert"></p>
          ${Button({ id: "sample", label: "or try the sample cover", variant: "ghost" })}
          <p class="hero-privacy">${icon("lock")} Images are processed in your browser</p>
        </div>
        <figure class="embed-demo glass glass-2">
          <phanim-player autoplay="always" src="${demo}${recipeName}" poster="${demo}poster.png" alt="Animated Solar artwork" style="--phanim-ratio: 1">
            <img src="${demo}poster.png" alt="Solar artwork" width="480" height="480">
          </phanim-player>
          <figcaption>
            <span>Website embed</span>
            ${Button({ id: "copy-demo", label: "Copy embed code", variant: "ghost" })}
          </figcaption>
          <pre><code>${escapeHTML(demoCode)}</code></pre>
        </figure>
      </section>
    </main>
    <footer class="footer">${wordmark}<div><p>${coverCopy.privacy}</p><p>${coverCopy.rights}</p></div>
      <a href="https://github.com/rishicodesforfun/album-cover-animation" target="_blank" rel="noopener">GitHub</a>
    </footer>
    <input id="upload" type="file" accept="image/png,image/jpeg,image/webp" hidden>
    <div class="drop-overlay glass glass-3" hidden><strong>Drop to animate</strong></div>`;

  const q = (selector) => root.querySelector(selector);
  startPlayer();
  q("#copy-demo").onclick = async () => {
    try {
      await navigator.clipboard.writeText(demoCode);
      toast("Embed code copied.");
    } catch {
      const selection = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(q(".embed-demo code"));
      selection.removeAllRanges();
      selection.addRange(range);
      toast("Select and copy the embed code.");
    }
  };
  const input = q("#upload"),
    error = q("#landing-error");
  let mounted = true;
  async function usePhoto(image) {
    const intent = await choosePhotoIntent(image);
    if (mounted && intent) open(image, undefined, undefined, intent);
  }
  function fail(problem) {
    error.textContent = problem.message;
    toast(problem.message);
  }
  async function upload(file) {
    if (!file) return;
    error.textContent = "";
    try {
      const image = await loadImage(file);
      if (mounted) usePhoto(image);
    } catch (problem) {
      if (mounted) fail(problem);
    }
  }
  input.onchange = () => {
    upload(input.files[0]);
    input.value = "";
  };
  const choose = () => input.click();
  q("#sample").onclick = () => open(generatedCover("rings"));
  const stops = [...root.querySelectorAll(".command-bar")].map((bar) => {
    bar.querySelector(".primary").onclick = choose;
    return mountAlbumSearch(bar.querySelector(".command-search"), {
      select: usePhoto,
      upload: choose,
      rotate: bar.closest(".hero") !== null,
    });
  });
  const stopScene = mountSceneControls(q(".hero"));
  const stopDrop = mountFileDrop(q(".drop-overlay"), upload);
  return () => {
    mounted = false;
    stops.forEach((stop) => stop());
    stopScene();
    stopDrop();
  };
}
