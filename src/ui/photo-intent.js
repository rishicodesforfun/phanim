import { Button } from "./components/button.js";
import { Modal } from "./components/modal.js";

export function choosePhotoIntent(image) {
  return new Promise((resolve) => {
    const dialog = Modal(
      "Choose what to make",
      `<div class="dialog-head"><h2>What would you like to make?</h2>${Button({ id: "close-photo-intent", label: "Close", glyph: "close", iconOnly: true, variant: "ghost" })}</div>
      <div class="photo-intent-preview"><canvas aria-label="Selected photo preview"></canvas></div>
      <p class="panel-help">Your photo is ready. Choose how you want to use it.</p>
      <div class="photo-intent-actions">
        <button type="button" data-intent="animate" class="photo-intent-option"><strong>Animate photo</strong><span>Add motion, adjust effects, and download a clip.</span></button>
        <button type="button" data-intent="embed" class="photo-intent-option"><strong>Add to a website</strong><span>Get the animation files and HTML code for your page.</span></button>
      </div>`,
    );
    dialog.classList.add("glass", "glass-3", "photo-intent-dialog");
    const preview = dialog.querySelector("canvas");
    const scale = Math.min(1, 280 / Math.max(image.width, image.height));
    preview.width = Math.max(1, Math.round(image.width * scale));
    preview.height = Math.max(1, Math.round(image.height * scale));
    preview.getContext("2d").drawImage(image, 0, 0, preview.width, preview.height);
    let intent = null;
    dialog.querySelector("#close-photo-intent").onclick = () => dialog.close();
    dialog.querySelectorAll("[data-intent]").forEach((button) => {
      button.onclick = () => {
        intent = button.dataset.intent;
        dialog.close();
      };
    });
    dialog.onclose = () => {
      dialog.remove();
      resolve(intent);
    };
    dialog.showModal();
    dialog.querySelector('[data-intent="animate"]').focus();
  });
}
