import {
  estimatePngZipBytes,
  exportClip,
  supportedWebM,
  zipMemoryLimit,
} from "../export/exporter.js";
import { effects } from "../effects/index.js";
import { Select, Slider, Toggle, refreshSlider, toast } from "./components.js";
import { Button } from "./components/button.js";
import { Modal } from "./components/modal.js";
import { Tabs, mountTabs } from "./components/tabs.js";
import { embedExportMarkup, mountEmbedExport } from "./embed-export.js";
import { exportProfile, exportProfiles } from "../export/profiles.js";

export function exportDialog({
  image,
  effect,
  params,
  style,
  layers,
  mask,
  loop,
  hover: initialHover,
  onClose,
}) {
  let mode = "website",
    format = "webm",
    url,
    controller,
    busy = false;
  const pngSizes = [1080, 720, 480, 360];
  const initialPngSize =
    pngSizes.find(
      (size) => estimatePngZipBytes(image, style, size) <= zipMemoryLimit,
    ) ?? pngSizes.at(-1);
  const dialog = Modal(
    "Export your animation",
    `
    <div class="dialog-head"><h2>Export animation</h2>${Button({ id: "close-export", label: "Close export", glyph: "close", iconOnly: true, variant: "ghost" })}</div>
    ${Tabs(
      "Output",
      [
        ["website", "Website embed"],
        ["media", "Download media"],
      ],
      "website",
      "output-panel",
    )}
    <div id="output-panel" role="tabpanel" aria-labelledby="option-website">
      ${embedExportMarkup(layers)}
      <div class="media-export" hidden>
        <label class="control">Export preset<select id="export-profile">
          <option value="">Custom</option>
          ${Object.entries(exportProfiles).map(([id, profile]) => `<option value="${id}">${profile.label}</option>`).join("")}
        </select></label>
        ${Tabs(
          "Media format",
          [
            ["webm", "WebM"],
            ["mp4", "MP4"],
            ["gif", "GIF"],
            ["png", "PNG ZIP"],
          ],
          "webm",
          "media-panel",
        )}
        <div id="media-panel" role="tabpanel" aria-labelledby="option-webm">
          <div class="export-fields">
            ${Slider({ key: "duration", label: "Duration (seconds)", min: 3, max: 8, step: 0.5, default: 5 }, style.duration, "export")}
            ${Select("Frames per second", "fps", [24, 30, 60], style.fps, "export")}
            <div class="export-wide">${Select("Aspect ratio", "aspect", ["1:1", "9:16", "16:9", "original"], style.aspect, "export")}
              ${Toggle("Transparent background", "transparent", false, "export")}
            </div>
          </div>
          <div id="png-size" hidden>${Select("PNG size", "pngSize", pngSizes, initialPngSize, "export")}</div>
          <p id="format-note" class="keyboard-note"></p>
        </div>
      </div>
    </div>
    <p id="export-error" class="inline-error" role="alert"></p>
    <div class="media-actions"><button id="start-export" class="primary export-start">Download website ZIP</button></div>
    <button id="save-png" class="quiet" hidden>Save PNG ZIP to disk</button>
    <div class="export-progress" hidden><progress value="0" max="1" aria-label="Export progress"></progress>
      <p class="export-status" role="status"></p><button id="cancel-export" class="quiet">Cancel export</button>
    </div>
    <a id="download" class="download-button" hidden>Download</a>`,
  );
  dialog.classList.add("glass", "glass-3");
  const q = (selector) => dialog.querySelector(selector);
  const embed = mountEmbedExport(
    dialog,
    effect,
    params,
    layers,
    effects,
    initialHover,
  );
  const download = q("#download");
  const start = q("#start-export");
  const savePng = q("#save-png");
  const progress = q(".export-progress");
  const status = q(".export-status");
  const error = q("#export-error");
  const cancel = q("#cancel-export");
  const profileSelect = q("#export-profile");
  const profile = () => exportProfiles[profileSelect.value];
  let resultDialog, frameUrl;

  function closeResult() {
    resultDialog?.remove();
    resultDialog = null;
    if (frameUrl) URL.revokeObjectURL(frameUrl);
    frameUrl = null;
    dialog.append(download);
    download.hidden = true;
  }

  function showResult(firstFrame, outputFormat, filename) {
    resultDialog = Modal(
      "Export complete",
      `
      <div class="dialog-head"><h2>Export complete</h2>${Button({ label: "Close preview", glyph: "close", iconOnly: true })}</div>
      <div class="result-layout"><figure></figure><div class="result-actions"></div></div>`,
    );
    resultDialog.classList.add("glass", "glass-3", "export-result");
    const media = document.createElement(["webm", "mp4"].includes(outputFormat) ? "video" : "img");
    if (media instanceof HTMLVideoElement) {
      media.controls = media.muted = media.playsInline = true;
      media.autoplay = !matchMedia("(prefers-reduced-motion: reduce)").matches;
    } else
      media.alt = firstFrame ? "First exported frame" : "Exported animation";
    if (firstFrame) frameUrl = URL.createObjectURL(firstFrame);
    media.src = frameUrl || url;
    resultDialog.querySelector("figure").append(media);
    resultDialog.querySelector(".result-actions").append(download);
    if (outputFormat === "gif") {
      const markdown = document.createElement("textarea");
      markdown.rows = 3;
      markdown.readOnly = true;
      markdown.setAttribute("aria-label", "README Markdown");
      markdown.value = `![Animated artwork](./${filename})`;
      const copy = document.createElement("button");
      copy.textContent = "Copy README Markdown";
      copy.onclick = async () => {
        try {
          await navigator.clipboard.writeText(markdown.value);
          toast("Markdown copied.");
        } catch {
          markdown.focus();
          markdown.select();
        }
      };
      resultDialog.querySelector(".result-actions").append(markdown, copy);
    }
    const dismiss = () => {
      closeResult();
      start.focus();
    };
    resultDialog.querySelector("button").onclick = dismiss;
    resultDialog.oncancel = (event) => {
      event.preventDefault();
      dismiss();
    };
    resultDialog.showModal();
  }

  function close() {
    controller?.abort();
    if (resultDialog) closeResult();
    if (url) URL.revokeObjectURL(url);
    let currentHover = initialHover ?? null;
    try {
      currentHover = embed.readHover();
    } catch {}
    dialog.close();
    dialog.remove();
    onClose?.(currentHover);
  }
  q("#close-export").onclick = close;
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    close();
  });
  function mediaOptions() {
    return {
      ...style,
      duration: Number(q("[data-key=duration]").value),
      fps: Number(q("[data-key=fps]").value),
      aspect: q("[data-key=aspect]").value,
    };
  }
  const pngSize = () => Number(q("[data-key=pngSize]").value);
  function update() {
    const website = mode === "website";
    const preset = profile();
    const outputFormat = preset?.format ?? format;
    q(".embed-export").hidden = !website;
    q(".media-export").hidden = website;
    const actions = q(website ? ".website-actions" : ".media-actions");
    if (start.parentElement !== actions) actions.append(start, error, progress, download);
    start.hidden = website && !download.hidden;
    start.textContent = website ? "Download website ZIP" : preset === exportProfiles.release ? "Build release pack" : "Export clip";
    const supported = supportedWebM();
    const alpha = ["gif", "png"].includes(outputFormat) ||
      (outputFormat === "webm" && supported.some((type) => type.includes("vp9")));
    const toggle = q("[data-key=transparent]");
    toggle.disabled = !alpha || busy || preset?.transparent === true;
    toggle.closest("label").title = alpha
      ? "Preserves existing transparent pixels."
      : "Use GIF or PNG for transparency.";
    if (!alpha) toggle.checked = false;
    const png = !website && outputFormat === "png";
    q(".media-export > .tabs").hidden = !!preset;
    q("[data-key=fps]").closest("label").hidden = !!preset;
    q("[data-key=duration]").closest("label").hidden = !!preset?.duration;
    q("[data-key=aspect]").closest("label").hidden = !!preset?.aspect || outputFormat === "zip";
    q("#png-size").hidden = !png;
    savePng.hidden = !png || typeof window.showSaveFilePicker !== "function";
    savePng.disabled = busy;
    const mp4 = "VideoEncoder" in window;
    q("#format-note").textContent = preset
      ? preset.note + (!mp4 && ["mp4", "zip"].includes(outputFormat) ? " This browser has no WebCodecs encoder." : "")
      : {
      webm: supported.length
        ? "1080px max. Keep this tab visible during recording. VP9 alpha playback varies by browser."
        : "WebM recording is unavailable here. Choose GIF or PNG ZIP.",
      gif: "480px max. GIF uses 256 colors and binary transparency.",
      mp4: mp4 ? "H.264 video · 1080px max for custom exports." : "This browser has no WebCodecs encoder.",
      png: png
        ? `Up to approximately ${Math.ceil(estimatePngZipBytes(image, mediaOptions(), pngSize()) / 1024 ** 2)} MB before PNG compression. Downloads over 256 MB estimated size need a smaller size or direct disk saving.`
        : "",
    }[format];
    start.disabled =
      busy || (!website && ((outputFormat === "webm" && !supported.length) ||
        (["mp4", "zip"].includes(outputFormat) && !mp4)));
  }
  function resetOutput() {
    if (url) URL.revokeObjectURL(url);
    url = null;
    download.hidden = progress.hidden = true;
    embed.setIntegrity(null);
    error.textContent = "";
  }
  mountTabs(q(".tabs"), (next) => {
    if (busy) return false;
    if (mode !== next) resetOutput();
    mode = next;
    q("#output-panel").setAttribute("aria-labelledby", "option-" + mode);
    update();
    return true;
  });
  mountTabs(q(".media-export .tabs"), (next) => {
    if (busy) return false;
    if (format !== next) resetOutput();
    format = next;
    q("#media-panel").setAttribute("aria-labelledby", "option-" + format);
    update();
    return true;
  });
  dialog.addEventListener("input", (event) => {
    if (event.target.type === "range") refreshSlider(event.target);
    if (busy) return;
    if (mode === "website" && !download.hidden && event.target.closest("#embed-hover")) {
      resetOutput();
    }
    update();
  });
  profileSelect.onchange = () => {
    resetOutput();
    update();
  };
  cancel.onclick = () => controller?.abort();

  async function runExport(toDisk = false) {
    if (busy) return;
    resetOutput();
    busy = true;
    controller = new AbortController();
    progress.hidden = cancel.hidden = false;
    q("progress").value = 0;
    status.textContent =
      mode === "website" ? "Packaging website files…" : "Preparing frames…";
    const controls = [
      ...dialog.querySelectorAll("input,select,[data-tab]"),
    ].filter((element) => !element.disabled);
    controls.forEach((element) => {
      element.disabled = true;
    });
    update();
    const preset = profile();
    const outputFormat = preset?.format ?? format;
    let writable;
    try {
      let blob, filename, label, firstFrame;
      if (mode === "website") {
        const { embedPackage } = await import("../embed/package.js");
        const result = await embedPackage({
          image,
          effect,
          params,
          style,
          layers,
          mask,
          loop,
          hover: embed.readHover(),
          signal: controller.signal,
        });
        blob = result.blob;
        embed.setIntegrity(result.integrity);
        label = "Download ZIP again";
        filename = "phanim-website.zip";
      } else {
        filename = `phanim-${profileSelect.value || effect.id}.${outputFormat === "png" ? "zip" : outputFormat}`;
        if (toDisk) {
          const handle = await window.showSaveFilePicker({
            suggestedName: filename,
            types: [
              {
                description: "PNG sequence ZIP",
                accept: { "application/zip": [".zip"] },
              },
            ],
          });
          controller.signal.throwIfAborted();
          writable = await handle.createWritable();
        }
        const options = {
          writable,
          maxSize: format === "png" ? pngSize() : undefined,
          onFirstFrame: (frame) => {
            firstFrame = frame;
          },
          image,
          effect,
          params,
          layers,
          style: mediaOptions(),
          format: outputFormat,
          transparent: q("[data-key=transparent]").checked,
          signal: controller.signal,
          onCodec: (codec) => toast(`Recording with ${codec}.`),
          onProgress: (value) => {
            q("progress").value = value;
            status.textContent = `Rendering · ${Math.round(value * 100)}%`;
          },
        };
        blob = await (preset ? exportProfile(preset, options) : exportClip(options));
        if (writable) {
          await writable.close();
          writable = null;
        }
        label = `Download ${outputFormat === "png" ? "ZIP" : outputFormat.toUpperCase()}`;
        status.textContent = "Export complete.";
      }
      if (!dialog.isConnected) return;
      q("progress").value = 1;
      if (!blob) return;
      url = URL.createObjectURL(blob);
      download.href = url;
      download.download = filename;
      download.textContent = label;
      download.hidden = false;
      if (mode === "website") {
        progress.hidden = true;
        download.click();
      }
      if (mode === "media" && outputFormat !== "zip") showResult(firstFrame, outputFormat, filename);
      download.focus();
    } catch (problem) {
      await writable?.abort().catch(() => {});
      if (!dialog.isConnected) return;
      error.textContent =
        problem.name === "AbortError"
          ? "Export canceled."
          : `Export failed. ${problem.message}`;
      status.textContent = "";
      progress.hidden = true;
    } finally {
      busy = false;
      if (dialog.isConnected) {
        controls.forEach((element) => {
          element.disabled = false;
        });
        cancel.hidden = true;
        update();
      }
    }
  }
  start.onclick = () => runExport();
  savePng.onclick = () => runExport(true);
  update();
  dialog.showModal();
  return close;
}
