import { wordmark } from "./landing.js";
import { stylePickerMarkup } from "./style-picker.js";
import { layerCopy } from "./content.js";
import { Button } from "./components/button.js";
import { editorHint } from "./components/hint.js";
import { sceneMarkup } from "./scene-controls.js";
import { presetControls } from "./style-controls.js";

export const groups = [
  ["effect", "Effect", "spark"],
  ["look", "Look", "grid"],
  ["motion", "Motion", "motion"],
  ["overlays", "Mask & Overlays", "mask"],
  ["layers", "Layers", "layers"],
];
export const aspects = ["1:1", "9:16", "16:9", "original"];

export function editorLayout() {
  return `
    <main class="editor">
      ${sceneMarkup}
      <header class="editor-header glass">
        ${wordmark}
        <div class="editor-actions">
          ${Button({ id: "change-image", label: "Change image", glyph: "upload", title: "Change image", variant: "ghost" })}
          ${Button({ id: "undo", label: "Undo", glyph: "undo", iconOnly: true, title: "Undo (Ctrl+Z)" })}
          ${Button({ id: "redo", label: "Redo", glyph: "redo", iconOnly: true, title: "Redo (Ctrl+Shift+Z)" })}
          <details class="editor-presets"><summary>Presets</summary><div class="glass glass-3">
            ${Button({ id: "gentle-portrait", label: "Gentle portrait" })}
            ${presetControls()}
          </div></details>
          ${Button({ id: "shortcuts", label: "Keyboard shortcuts", glyph: "keyboard", iconOnly: true, title: "Keyboard shortcuts (?)" })}
        </div>
        <input id="change-file" type="file" accept="image/png,image/jpeg,image/webp" hidden>
      </header>
      <div class="editor-layout">
        <nav class="editor-tools" aria-label="Editor tools">
          ${groups.map(([id, label, glyph]) => Button({ id: "tab-" + id, label, glyph, title: label })).join("")}
        </nav>
        <section class="preview-area" aria-label="Animation preview">
          ${editorHint()}
          <div class="preview-toolbar">
            <div class="subject-tool">${Button({ id: "quick-select", label: "Select subject", glyph: "layers", variant: "primary" })}<small>First use downloads the model (~20 MB) and runtime</small></div>
            <div class="canvas-tools" aria-label="Canvas tools">
              <label>Zoom <select id="canvas-zoom" aria-label="Canvas zoom"><option value="1">Fit</option><option value="1.5">150%</option><option value="2">200%</option><option value="3">300%</option></select></label>
              ${Button({ id: "canvas-pan", label: "Pan", glyph: "pan", iconOnly: true })}
              ${Button({ id: "canvas-guides", label: "Safe-area guides", glyph: "grid", iconOnly: true })}
              ${Button({ id: "canvas-alpha", label: "Show transparency", glyph: "transparency", iconOnly: true })}
              ${Button({ id: "canvas-compare", label: "Compare with original", glyph: "compare", iconOnly: true, title: "Compare with original (hold backslash)" })}
              ${Button({ id: "focus-mode", label: "Focus mode", glyph: "focus", iconOnly: true, title: "Focus mode (Tab from canvas)" })}
            </div>
          </div>
          <div class="preview-top"><p class="eyebrow">Live preview</p><span class="caption" id="preview-size"></span></div>
          <div class="preview-viewport"><div class="preview-stage">
            <div class="preview-frame">
              <canvas id="preview" tabindex="0" aria-label="Animated album cover"></canvas>
              <canvas id="original-preview" aria-hidden="true" hidden></canvas>
              <div class="safe-area" aria-hidden="true"></div>
              <div class="preview-pulse" aria-hidden="true"></div>
              <canvas id="mask-overlay" tabindex="0" aria-label="Mask canvas. Arrow keys move the brush. Enter paints or places a shape." hidden></canvas>
              <canvas id="selection-overlay" tabindex="0" aria-label="${layerCopy.instruction}" hidden></canvas>
            </div>
            ${Button({ id: "fullscreen", label: "Enter fullscreen", glyph: "fullscreen", iconOnly: true, title: "Enter fullscreen (F)" })}
            <div class="fullscreen-transport transport" role="group" aria-label="Fullscreen playback" hidden>
              ${Button({ id: "exit-fullscreen", label: "Exit fullscreen", glyph: "exitFullscreen", iconOnly: true, title: "Exit fullscreen (F or Escape)" })}
            </div>
          </div>
          </div>
          <div class="transport">
            <button id="play" class="icon-only" aria-label="Pause animation" title="Pause animation"></button>
            <input id="scrubber" type="range" aria-label="Timeline" min="0" max="5" step=".01" value="0">
            <span class="time" id="time-readout"></span>
            <span id="export-wrap">${Button({ id: "export", label: "Export", glyph: "download", variant: "primary" })}</span>
          </div>

          <div class="preview-controls">
            <label class="loop-control">Playback <select id="loop" aria-label="Loop mode"><option value="loop">Loop</option><option value="ping-pong">Ping-pong</option><option value="once">Once</option></select></label>
            <fieldset class="quick-aspect"><legend>Aspect</legend><div>${aspects.map((aspect) =>
              `<label><input type="radio" name="quick-aspect" value="${aspect}"><span>${aspect === "original" ? "Original" : aspect}</span></label>`,
            ).join("")}</div></fieldset>
            <label class="preview-size-control">Size <input id="preview-size-slider" type="range" min="280" max="680" step="10" value="600" aria-label="Preview size"><output id="preview-size-value">600px</output></label>
            <label class="hover-preview-toggle"><input id="test-hover" type="checkbox"> Test hover</label>
          </div>
          <p id="editor-error" class="inline-error" role="alert"></p>
        </section>
        <aside class="editor-sidebar" aria-label="Animation styles and settings">
          ${stylePickerMarkup}
          <div id="settings-panel" class="control-panel glass glass-2" aria-label="Editor settings">
          ${groups.map(([id, label]) => `<section data-panel="${id}" aria-label="${label}" ${id === "effect" ? "" : "hidden"}><div class="collapsible-content"></div></section>`).join("")}
          <p class="keyboard-note">Space: play/pause · Ctrl+Z: undo · Double-click slider: reset</p>
          </div>
        </aside>
      </div>
      <dialog class="fullscreen-preview" aria-label="Fullscreen animation preview"></dialog>
      <div class="drop-overlay glass glass-3" hidden><strong>Drop to replace</strong></div>
    </main>`;
}
