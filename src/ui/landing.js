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
import { thumbnails } from "./thumbnails.js";
import { deleteProject, listProjects } from "./projects.js";

export const wordmark =
  '<a class="wordmark" href="#" aria-label="phanim home">phanim</a>';
function command(label) {
  return `<div class="command-bar glass glass-2"><div class="command-search"></div>
    ${Button({ label, glyph: "upload", variant: "primary" })}</div>`;
}
const demo = "./embed-demo/";
const examples = [
  ["rings", "kenburns", "After Hours"],
  ["solar", "glow", "Solar"],
  ["drift", "wave", "Drift"],
];
const useCases = [
  ["Release artwork", "Turn one cover into a square post, vertical video, and GIF with the Artist release pack."],
  ["Festival greetings", "Animate a diya flame or decorative lights and share a small GIF on WhatsApp."],
  ["Study diagrams", "Animate the highlighted part of a diagram when someone hovers over it in their notes."],
  ["Portfolios and GitHub", "Export a GIF banner with a Markdown snippet, or embed an interactive portrait."],
  ["Discord and Twitch", "Make transparent emotes with dedicated size presets."],
  ["Family photos", "Add subtle motion with the Gentle portrait look."],
  ["Newsletters", "Use the Email GIF preset for an animation under 1 MB."],
  ["Cafes and shops", "Animate steam or a glowing sign and put it on your website."],
];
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

export function landing(root, open, resumeProject) {
  root.innerHTML = `
    <header class="site-header">
      <div class="header-inner">
        ${wordmark}
      </div>
    </header>
    <main>
      <section class="hero">
        ${sceneMarkup}
        <div class="hero-content">
          <h1>Animate any photo <em class="gradient-text">for your website.</em></h1>
          <p class="lead">Upload a photo, add motion to the whole image or just one part, and put it on your site.</p>
          ${command("Upload photo")}
          <p id="landing-error" class="inline-error" role="alert"></p>
          ${Button({ id: "sample", label: "Try the sample cover", glyph: "play" })}
          <p class="hero-privacy">${icon("lock")} Free, no signup. Images stay in your browser.</p>
        </div>
        <figure class="embed-demo glass glass-2">
          <phanim-player src="${demo}${recipeName}" poster="${demo}poster.png" alt="Animated Solar artwork" style="--phanim-ratio: 1">
            <img src="${demo}poster.png" alt="Solar artwork" width="480" height="480">
          </phanim-player>
          <figcaption>
            <span>Live website embed</span>
            ${Button({ id: "demo-play", label: "Pause demo", variant: "ghost" })}
          </figcaption>
          <details class="demo-code"><summary>Embed this example</summary>
            <p>Paste this code into a custom HTML block or directly into your page to display this demo.</p>
            <pre><code>${escapeHTML(demoCode)}</code></pre>
            ${Button({ id: "copy-demo", label: "Copy embed code", variant: "ghost" })}
          </details>
        </figure>
      </section>
      <section id="recent-projects" class="section" hidden><h2>Recent projects</h2><ul class="project-list"></ul></section>
      <section id="examples" class="section">
        <h2>Try an example</h2>
        <div class="cover-examples">${examples.map(([cover, effect, name]) =>
          `<button type="button" data-cover="${cover}"><canvas width="144" height="144" data-thumbnail="${effect}" aria-hidden="true"></canvas><span>${name}</span></button>`,
        ).join("")}</div>
      </section>
      <section id="how-it-works" class="section">
        <h2>How it works</h2>
        <ol class="landing-steps">
          <li><h3>Start with an image</h3><p>Upload a PNG, JPG, or WebP, search for an album, or open a sample.</p></li>
          <li><h3>Choose what moves</h3><p>Apply an effect to the whole image or select a subject and animate it on its own layer.</p></li>
          <li><h3>Download your website files</h3><p>In the editor, open Export, choose Website embed, and download the ZIP.</p></li>
          <li><h3>Add it to your page</h3><p>Unzip the download, upload the files to your site, then paste the embed code into your page’s HTML.</p></li>
        </ol>
      </section>
      <section class="section landing-use-cases">
        <h2>What you can make</h2>
        <div class="landing-uses">${useCases.map(([name, description]) =>
          `<article><h3>${name}</h3><p>${description}</p></article>`,
        ).join("")}</div>
      </section>
    </main>
    <footer class="footer">${wordmark}<div><p>${coverCopy.privacy}</p><p>${coverCopy.rights}</p></div>
      <a href="https://github.com/rishicodesforfun/album-cover-animation" target="_blank" rel="noopener">GitHub</a>
    </footer>
    <input id="upload" type="file" accept="image/png,image/jpeg,image/webp" hidden>
    <div class="drop-overlay glass glass-3" hidden><strong>Drop to animate</strong></div>`;

  const q = (selector) => root.querySelector(selector);
  startPlayer();
  const player = q("phanim-player");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const playDemo = q("#demo-play");
  const updateDemo = () => {
    playDemo.textContent = player.hasAttribute("paused") ||
      (motion.matches && !player.hasAttribute("autoplay"))
      ? "Play demo"
      : "Pause demo";
  };
  updateDemo();
  motion.addEventListener("change", updateDemo);
  playDemo.onclick = () => {
    if (playDemo.textContent === "Play demo") {
      if (motion.matches) player.setAttribute("autoplay", "always");
      player.removeAttribute("paused");
    } else player.setAttribute("paused", "");
    updateDemo();
  };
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
  async function usePhoto(image, name = "Album artwork") {
    const intent = await choosePhotoIntent(image);
    if (mounted && intent) open(image, undefined, undefined, intent, name);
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
      if (mounted) usePhoto(image, file.name.slice(0, 80));
    } catch (problem) {
      if (mounted) fail(problem);
    }
  }
  input.onchange = () => {
    upload(input.files[0]);
    input.value = "";
  };
  const choose = () => input.click();
  q("#sample").onclick = () => open(generatedCover("rings"), undefined, undefined, undefined, "After Hours");
  const stopExamples = examples.map(([cover, effect, name]) => {
    const card = q(`[data-cover="${cover}"]`);
    const image = generatedCover(cover);
    card.onclick = () => open(image, effect, undefined, undefined, name);
    return thumbnails(card, image, null, { maxLive: 1 });
  });
  const stops = [...root.querySelectorAll(".command-bar")].map((bar) => {
    bar.querySelector(".primary").onclick = choose;
    return mountAlbumSearch(bar.querySelector(".command-search"), {
      select: (image) => usePhoto(image),
      upload: choose,
      rotate: bar.closest(".hero") !== null,
    });
  });
  const stopScene = mountSceneControls(q(".hero"));
  const stopDrop = mountFileDrop(q(".drop-overlay"), upload);
  const recent = q("#recent-projects");
  async function renderProjects() {
    const projects = await listProjects().catch(() => []);
    if (!mounted) return;
    recent.hidden = !projects.length;
    recent.querySelector("ul").replaceChildren(...projects.map(({ id, name }) => {
      const row = document.createElement("li");
      const button = document.createElement("button");
      button.textContent = typeof name === "string" ? name : "Untitled artwork";
      button.onclick = () => resumeProject(id);
      const remove = document.createElement("button");
      remove.textContent = "Delete";
      remove.setAttribute("aria-label", `Delete ${button.textContent}`);
      remove.onclick = async () => {
        if (!window.confirm(`Delete “${button.textContent}” from this device?`)) return;
        await deleteProject(id).then(renderProjects, fail);
      };
      row.append(button, remove);
      return row;
    }));
  }
  renderProjects();
  return () => {
    mounted = false;
    stops.forEach((stop) => stop());
    stopScene();
    stopDrop();
    stopExamples.forEach((stop) => stop());
    motion.removeEventListener("change", updateDemo);
  };
}
