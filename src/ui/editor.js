import { mountEditorLayers } from "./editor-layers.js";
import { coverGlow } from "./cover-glow.js";
import { mountPlayback } from "./editor-playback.js";
import { mountFullscreen } from "./editor-fullscreen.js";
import { mountCanvasTools } from "./canvas-tools.js";
import { mountPresetMenu } from "./editor-presets.js";
import { mountImageChange } from "./editor-image.js";
import { editorLayout, groups } from "./editor-layout.js";
import { renderPanel } from "./editor-panels.js";
import { mountHint } from "./components/hint.js";
import { mountFileDrop } from "./components/file-drop.js";
import { loadImage } from "../engine/image.js";
import { mountScene } from "../scene/index.js";
import {
  wholeLayerId,
  serializeLayers,
  readLayers,
  imageKey,
} from "../engine/layers.js";
import { createSelection } from "./element-selection.js";
import { layerCopy } from "./content.js";
import { mountStylePicker } from "./style-picker.js";
import { Renderer } from "../engine/renderer.js";
import { defaults, dimensions } from "../engine/state.js";
import { getMask, setMask } from "../engine/mask.js";
import { effects, effectDefaults } from "../effects/index.js";
import { refreshSlider, toast } from "./components.js";
import { History } from "./history.js";
import { MaskPainter } from "./mask-painter.js";
import { exportDialog } from "./export-dialog.js";
import { validatePreset } from "./presets.js";
import { readEffectParams, readStyle } from "../engine/animation-options.js";

const defaultPreview = effects.find((effect) => effect.id === "kenburns");
const defaultPreviewParams = effectDefaults(defaultPreview);

export function editor(
  root,
  image,
  initialEffect = "pixelate",
  onHome,
  initialPreset,
  intent,
  autosave,
) {
  let restored = null;
  if (!initialPreset && initialEffect === "pixelate") {
    try {
      const saved = JSON.parse(sessionStorage.getItem("phanim-session") || "null");
      if (saved && effects.some((e) => e.id === saved.effect)) restored = saved;
    } catch {}
  }
  let effect =
      initialPreset?.effect ??
      (restored
        ? effects.find((e) => e.id === restored.effect)
        : effects.find((e) => e.id === initialEffect) || effects[0]),
    params = initialPreset
      ? { ...initialPreset.params }
      : restored?.params
        ? readEffectParams(effect, restored.params)
        : effectDefaults(effect),
    style = {
      ...defaults,
      ...(image.width !== image.height ? { aspect: "original" } : {}),
      ...(restored ? readStyle(restored.style) : {}),
      ...initialPreset?.style,
    },
    tab = "effect",
    restoring = false,
    closeExport,
    hoverConfig = initialPreset?.hover ?? null,
    hoveringPreview = false,
    imageVersion = 0;
  let hasStyle = initialPreset?.hasStyle ?? Boolean(initialPreset || restored || initialEffect !== "pixelate" || intent === "embed");
  const selectedLayer = () => layerState.selected();
  const activeEffect = () =>
    effects.find((item) => item.id === selectedLayer()?.effectId) || effect;
  const activeParams = () => selectedLayer()?.params || params;
  const copyLayers = (items) =>
    items.map((layer) => ({ ...layer, params: { ...layer.params } }));
  setMask(null);
  root.innerHTML = editorLayout();
  const editorRoot = root.querySelector(".editor");
  editorRoot.dataset.hasStyle = String(hasStyle);
  const q = (s) => root.querySelector(s),
    canvas = q("#preview"),
    alpha = q("#canvas-alpha"),
    renderer = new Renderer(canvas),
    overlay = q("#mask-overlay");
  const canvasTools = mountCanvasTools(root);
  const scene = mountScene(q("#signal-hill"), {
    hero: q(".editor"),
    bloom: q(".scene-bloom"),
  });
  mountHint(q("#dismiss-hint"));
  renderer.setImage(image);
  const tint = coverGlow(q(".preview-area"));
  tint(image);
  canvas.addEventListener("renderererror", (e) => fail(new Error(e.detail)));
  const painter = new MaskPainter(overlay, image, () => commit());
  painter.feather = style.feather;
  if (initialPreset?.mask) painter.restore(initialPreset.mask).catch(fail);
  const selectionOverlay = q("#selection-overlay");
  const elementSelection = createSelection(
    selectionOverlay,
    painter,
    () => image,
    updateSelection,
    fail,
  );
  const layerState = mountEditorLayers(q("#settings-panel"), {
    painter,
    selection: elementSelection,
    refreshSelection: updateSelection,
    panel,
    fail,
    image: () => image,
    imageVersion: () => imageVersion,
    style: () => style,
    activeEffect,
    activeParams,
    pickEffect,
    setWholeEffect(next) {
      effect = next;
      params = effectDefaults(next);
    },
    changed() {
      resize();
      panel();
      commit();
    },
    added() {
      resize();
      setTab("layers");
      commit();
    },
  });
  if (initialPreset?.layers?.length)
    layerState.items = copyLayers(initialPreset.layers);
  function updateSelection() {
    const controls = q("#selection-controls");
    if (!controls) return;
    const status = controls.querySelector(".selection-status"),
      progress = controls.querySelector("progress"),
      confirm = controls.querySelector("#confirm-element");
    if (status) status.textContent = elementSelection.status;
    if (progress) {
      progress.hidden = !elementSelection.downloading;
      progress.value = elementSelection.progress;
    }
    if (confirm) confirm.disabled = !elementSelection.mask || layerState.busy;
  }
  const snapshot = () => ({
    effect: effect.id,
    params: { ...params },
    style: { ...style },
    mask: painter.snapshot(),
    layers: copyLayers(layerState.items),
    selectedId: layerState.selectedId,
  });
  const history = new History(snapshot(), (old) => ({
    ...old,
    params: { ...old.params },
    style: { ...old.style },
    layers: copyLayers(old.layers),
  }));
  let trial = null;
  const playback = mountPlayback(
    root,
    () => style.duration,
    (time) => {
      const whole = trial && !trial.layer;
      let renderParams = whole ? trial.params : params;
      let layers = trial?.layer
        ? layerState.items.map((item) =>
            item.id === trial.layer
              ? { ...item, effectId: trial.effect.id, params: trial.params }
              : item,
          )
        : layerState.items;
      if (hoveringPreview && q("#test-hover")?.checked) {
        if (hoverConfig?.layer === "whole") {
          renderParams = { ...renderParams, [hoverConfig.param]: hoverConfig.to };
        } else if (
          Number.isInteger(hoverConfig?.layer) &&
          layers[hoverConfig.layer]
        ) {
          layers = layers.map((item, idx) =>
            idx === hoverConfig.layer
              ? {
                  ...item,
                  params: { ...item.params, [hoverConfig.param]: hoverConfig.to },
                }
              : item,
          );
        } else {
          const def = effect.params.find((p) => p.type === "range");
          if (def) {
            const current = renderParams[def.key] ?? def.default;
            renderParams = {
              ...renderParams,
              [def.key]: current + (def.max - current) * 0.5,
            };
          }
        }
      }
      renderer.render(
        !hasStyle && !trial ? defaultPreview : whole ? trial.effect : effect,
        !hasStyle && !trial ? defaultPreviewParams : renderParams,
        style,
        time,
        { layers, transparent: alpha.getAttribute("aria-pressed") === "true" },
      );
    },
    fail,
  );
  const loopSelect = q("#loop");
  if (initialPreset?.loop) loopSelect.value = initialPreset.loop;
  loopSelect.addEventListener("change", () => saveSession());
  const picker = mountStylePicker(q(".style-picker"), {
    image: () => image,
    getEffect: activeEffect,
    hasStyle: () => hasStyle,
    preview(id) {
      const next = effects.find((item) => item.id === id);
      if (next && !matchMedia("(prefers-reduced-motion: reduce)").matches)
        playback.play();
      trial = next
        ? {
            effect: next,
            params:
              next.id === activeEffect().id
                ? activeParams()
                : effectDefaults(next),
            layer: selectedLayer()?.id,
          }
        : null;
      playback.invalidate();
    },
    commit: pickEffect,
  });
  const fullscreen = mountFullscreen(root, () => {
    picker.close();
    playback.resize();
  });
  const changeImage = mountImageChange(root, replaceImage, fail);
  const stopDrop = mountFileDrop(q(".drop-overlay"), async (file) => {
    try {
      replaceImage(await loadImage(file));
    } catch (error) {
      fail(error);
    }
  });
  q("#quick-select").onclick = () => {
    setTab("layers");
    q("#select-element").click();
  };
  const testHover = q("#test-hover");
  alpha.setAttribute("aria-pressed", "false");
  alpha.onclick = () => {
    alpha.setAttribute("aria-pressed", String(alpha.getAttribute("aria-pressed") !== "true"));
    playback.invalidate();
  };
  const setHover = (next) => {
    if (hoveringPreview === next) return;
    hoveringPreview = next;
    playback.invalidate();
  };
  canvas.addEventListener("pointerenter", () => setHover(true));
  canvas.addEventListener("pointerleave", () => setHover(false));
  testHover.onchange = () => playback.invalidate();
  const sizeSlider = q("#preview-size-slider");
  const sizeValue = q("#preview-size-value");
  const quickAspect = q(".quick-aspect");
  function setPreviewSize(px) {
    const clamped = Math.max(280, Math.min(680, Number(px) || 360));
    sizeSlider.value = clamped;
    sizeValue.textContent = `${clamped}px`;
    q(".preview-stage").style.setProperty("--preview-size", `${clamped}px`);
    refreshSlider(sizeSlider);
  }
  setPreviewSize(initialPreset?.previewSize ?? restored?.previewSize ?? 600);
  sizeSlider.oninput = () => setPreviewSize(sizeSlider.value);
  sizeSlider.onchange = () => saveSession();
  sizeSlider.ondblclick = () => {
    setPreviewSize(600);
    saveSession();
  };
  quickAspect.onchange = (event) => {
    style.aspect = event.target.value;
    resize();
    const panelAspect = q('#settings-panel [data-key="aspect"]');
    if (panelAspect) panelAspect.value = style.aspect;
    commit();
  };
  function fail(e) {
    q("#editor-error").textContent = e.message;
    toast(e.message);
  }
  function saveSession() {
    if (autosave) {
      autosave(image, {
        ...snapshot(), hasStyle, hover: hoverConfig,
        loop: loopSelect.value, previewSize: Number(sizeSlider.value),
      });
      return;
    }
    try {
      sessionStorage.setItem(
        "phanim-session",
        JSON.stringify({
          effect: effect.id,
          params,
          style,
          previewSize: Number(sizeSlider?.value) || 600,
        }),
      );
    } catch {}
  }
  function commit() {
    if (restoring) return;
    const hint = q(".editor-hint");
    if (hint && !hint.hidden) hint.hidden = true;
    playback.invalidate();
    history.push(snapshot());
    historyButtons();
    saveSession();
  }
  function historyButtons() {
    q("#undo").disabled = !history.canUndo || restoring;
    q("#redo").disabled = !history.canRedo || restoring;
  }
  async function restore(data) {
    if (!data || restoring) return;
    restoring = true;
    historyButtons();
    effect = effects.find((e) => e.id === data.effect);
    params = data.params;
    style = data.style;
    layerState.items = data.layers;
    layerState.selectedId = data.selectedId;
    elementSelection.cancel();
    painter.feather = style.feather;
    await painter.restore(data.mask);
    restoring = false;
    resize();
    panel();
    selection();
    historyButtons();
    saveSession();
  }
  function resize() {
    const [w, h] = dimensions(
      style.aspect,
      image,
      Math.min(
        layerState.items.length >= 3 ? 640 : 1080,
        Math.max(image.width, image.height),
      ),
    );
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = overlay.width = selectionOverlay.width = w;
      canvas.height = overlay.height = selectionOverlay.height = h;
    }
    q(".preview-stage").style.setProperty("--frame-ratio", w / h);
    q("#preview-size").textContent = `${w} × ${h} · ${style.fps} FPS`;
    const aspectButton = quickAspect.querySelector(`[value="${style.aspect}"]`);
    if (aspectButton) aspectButton.checked = true;
    canvasTools.resize(image, style.aspect);
    playback.resize();
    painter.draw();
    elementSelection.draw();
  }
  function selection() {
    picker.update();
    root
      .querySelectorAll("[data-effect]")
      .forEach((b) =>
        b.setAttribute("aria-pressed", b.dataset.effect === activeEffect().id),
      );
  }
  function panel() {
    picker.close();
    const group = q(`[data-panel="${tab}"]`);
    overlay.hidden = tab !== "overlays";
    painter.active = !overlay.hidden;
    painter.draw();
    if (!group) return;
    const el = group.querySelector(".collapsible-content");
    const current = document.activeElement;
    const focusedId = el.contains(current) ? current.id : "";
    const opened = [...el.querySelectorAll("details")].map(
      (details) => details.open,
    );
    el.innerHTML = renderPanel(tab, {
      effect: activeEffect(),
      params: activeParams(),
      style,
      painter,
      layers: layerState.items,
      selected: selectedLayer(),
      selection: elementSelection,
      whole: effect,
    });
    el.querySelectorAll("details").forEach((details, i) => {
      if (opened[i] !== undefined) details.open = opened[i];
    });
    if (focusedId)
      el.querySelector("#" + CSS.escape(focusedId))?.focus({
        preventScroll: true,
      });
    selection();
  }

  function setTab(next) {
    if (next !== "layers") elementSelection.cancel();
    q(`[data-panel="${tab}"] .collapsible-content`)?.replaceChildren();
    tab = next;
    for (const group of root.querySelectorAll("[data-panel]"))
      group.hidden = group.dataset.panel !== tab;
    for (const [id] of groups)
      q("#tab-" + id).setAttribute("aria-pressed", String(id === tab));
    panel();
  }
  for (const [id] of groups) {
    q("#tab-" + id).onclick = () => {
      setTab(id);
      if (id === "effect" && !hasStyle) picker.open();
    };
  }
  function updateInput(input) {
    const { key, group } = input.dataset;
    if (!key) return;
    let value =
      input.type === "checkbox"
        ? input.checked
        : input.type === "range" || input.type === "number"
          ? Number(input.value)
          : input.value;
    if (group === "params") activeParams()[key] = Number(value);
    else if (group === "layer" && selectedLayer()) selectedLayer()[key] = value;
    else if (group === "mask") painter.size = Number(value);
    else if (group === "style") {
      if (key === "fps" || key === "duotone") value = Number(value);
      if (key === "seed")
        value = Math.max(0, Math.min(99999, Math.round(value || 0)));
      style[key] = value;
      if (key === "feather") {
        painter.feather = value;
        painter.publish();
      }
      if (key === "aspect" || key === "duration" || key === "fps") resize();
    }
    playback.invalidate();
    if (input.type === "range") refreshSlider(input);
    painter.draw();
  }
  q("#settings-panel").addEventListener("input", (e) => updateInput(e.target));
  q("#settings-panel").addEventListener("change", (e) => {
    if (e.target.dataset.key) commit();
  });
  q("#settings-panel").addEventListener("dblclick", (e) => {
    if (e.target.type === "range") {
      e.target.value = e.target.dataset.default;
      updateInput(e.target);
      commit();
    }
  });
  function syncExport() {
    q("#export").disabled = !hasStyle;
    q("#export-wrap").title = hasStyle ? "" : "Choose an effect to enable export";
  }
  function pickEffect(id) {
    const shader = effects.find((e) => e.id === id);
    if (!shader) return;
    if (!hasStyle) playback.play();
    hasStyle = true;
    editorRoot.dataset.hasStyle = "true";
    syncExport();
    const layer = selectedLayer();
    if (layer) {
      layer.effectId = id;
      layer.params = effectDefaults(shader);
    } else {
      effect = shader;
      params = effectDefaults(effect);
    }
    panel();
    selection();
    commit();
  }
  q("#undo").onclick = () => restore(history.undo());
  q("#redo").onclick = () => restore(history.redo());
  function randomize() {
    const randomized = Object.fromEntries(
      activeEffect().params.map((p) => [
        p.key,
        Number(
          (
            p.min +
            Math.round((Math.random() * (p.max - p.min)) / p.step) * p.step
          ).toFixed(4),
        ),
      ]),
    );
    if (selectedLayer()) selectedLayer().params = randomized;
    else params = randomized;
    style.seed = Math.floor(Math.random() * 100000);
    panel();
    commit();
  }
  function replaceImage(nextImage) {
    try {
      imageVersion++;
      elementSelection.reset();
      layerState.items = [];
      layerState.selectedId = wholeLayerId;
      image = nextImage;
      renderer.setImage(image);
      picker.setImage();
      tint(image);
      painter.canvas.width = image.width;
      painter.canvas.height = image.height;
      painter.cursor = { x: image.width / 2, y: image.height / 2 };
      painter.clear();
      history.items = [snapshot()];
      history.index = 0;
      historyButtons();
      resize();
      panel();
      selection();
      saveSession();
      toast("Image changed. Resized locally.");
    } catch (error) {
      fail(error);
    }
  }
  q("#export").onclick = () => {
    picker.close();
    const wasPlaying = playback.pause();
    closeExport = exportDialog({
      image,
      effect,
      params: { ...params },
      style: { ...style },
      layers: copyLayers(layerState.items),
      mask: getMask().source,
      loop: q("#loop").value,
      hover: hoverConfig,
      onClose: (nextHover) => {
        if (nextHover !== undefined) hoverConfig = nextHover;
        closeExport = null;
        saveSession();
        if (wasPlaying) playback.play();
        if (hasStyle) q("#export").focus();
        else picker.open();
      },
    });
  };
  q(".wordmark").onclick = (e) => {
    e.preventDefault();
    onHome();
  };
  const preset = () => ({
    version: 1,
    imageKey: imageKey(image),
    layers: serializeLayers(layerState.items),
    effect: effect.id,
    params: { ...params },
    style: { ...style },
  });
  const applyPreset = async (data, reuseMasks) => {
    const parsed = validatePreset(data);
    const version = imageVersion;
    const reuse =
      reuseMasks || (data.imageKey && data.imageKey !== imageKey(image));
    const nextLayers = await readLayers(image, data.layers, reuse);
    if (version !== imageVersion) return;
    effect = effects.find((e) => e.id === parsed.effect);
    params = parsed.params;
    hasStyle = true;
    editorRoot.dataset.hasStyle = "true";
    syncExport();
    layerState.items = nextLayers;
    layerState.selectedId = wholeLayerId;
    style = { ...parsed.style, invert: style.invert, feather: style.feather };
    resize();
    selection();
    panel();
    commit();
    toast(
      reuse && layerState.items.length
        ? layerCopy.reselectNotice
        : "Preset loaded.",
    );
  };
  mountPresetMenu(q(".editor-presets"), preset, applyPreset, fail);
  const presetMenu = q(".editor-presets");
  editorRoot.addEventListener("pointerdown", (event) => {
    if (!presetMenu.contains(event.target)) presetMenu.open = false;
  });
  presetMenu.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && presetMenu.open) {
      presetMenu.open = false;
      presetMenu.querySelector("summary").focus();
    }
  });
  q("#gentle-portrait").onclick = () => {
    pickEffect("kenburns");
    style.opacity = 0.5;
    style.speed = 0.65;
    style.duration = 6;
    presetMenu.open = false;
    presetMenu.querySelector("summary").focus();
    resize();
    commit();
  };
  q("#settings-panel").addEventListener("click", async (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    try {
      if (b.dataset.tool) {
        painter.tool = b.dataset.tool;
        panel();
      }
      if (b.id === "randomize") randomize();
      if (b.id === "reset-effect") {
        if (selectedLayer())
          selectedLayer().params = effectDefaults(activeEffect());
        else params = effectDefaults(effect);
        panel();
        commit();
      }
      if (b.id === "clear-mask") painter.clear();
      if (b.id === "focus-mask") overlay.focus();
      if (b.id === "random-seed") {
        style.seed = Math.floor(Math.random() * 100000);
        panel();
        commit();
      }
    } catch (error) {
      fail(error);
    }
  });
  function keyboard(e) {
    if (closeExport || changeImage.open || canvasTools.helpOpen) return;
    const editingControl = e.target.closest(
      "input,select,textarea,[contenteditable]",
    );
    if (!fullscreen.active && (e.ctrlKey || e.metaKey) && e.code === "KeyK") {
      e.preventDefault();
      picker.search();
      return;
    }
    if (
      !e.defaultPrevented &&
      !e.repeat &&
      !e.altKey &&
      !e.ctrlKey &&
      !e.metaKey &&
      e.key.toLowerCase() === "f" &&
      (fullscreen.active || !editingControl)
    ) {
      e.preventDefault();
      fullscreen.toggle();
      return;
    }
    if (editingControl) return;
    if (!fullscreen.active && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (e.key === "?") {
        e.preventDefault();
        picker.close();
        canvasTools.shortcuts();
        return;
      }
      if (e.code === "Backslash" && !e.repeat) {
        e.preventDefault();
        canvasTools.compare();
      }
      if (e.key === "Tab" && !e.shiftKey && e.target === canvas) {
        e.preventDefault();
        picker.close();
        canvasTools.focus();
      }
    }
    if (
      e.code === "Space" &&
      e.target !== overlay &&
      e.target !== selectionOverlay &&
      !e.target.closest("button,summary,a")
    ) {
      e.preventDefault();
      playback.toggle();
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
      e.preventDefault();
      if (!restoring) restore(e.shiftKey ? history.redo() : history.undo());
    }
  }
  document.addEventListener("keydown", keyboard);
  resize();
  setTab("effect");
  selection();
  historyButtons();
  syncExport();
  saveSession();
  q("#play").focus({ preventScroll: true });
  if (!hasStyle) picker.open();
  if (intent === "embed") q("#export").click();
  return () => {
    fullscreen.destroy();
    canvasTools.destroy();
    scene.destroy();
    stopDrop();
    playback.destroy();
    closeExport?.();
    changeImage.destroy();
    picker.destroy();
    elementSelection.reset();
    imageVersion++;
    renderer.dispose();
    setMask(null);
    document.removeEventListener("keydown", keyboard);
  };
}
