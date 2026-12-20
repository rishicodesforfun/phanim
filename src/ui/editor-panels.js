import { Slider, Toggle } from "./components.js";
import { Button } from "./components/button.js";
import { Collapsible } from "./components/collapsible.js";
import { effectParams, layerControls } from "./layer-controls.js";
import { styleControls } from "./style-controls.js";
import { layerCopy } from "./content.js";
import { escapeHTML } from "./components/text.js";

export function renderPanel(
  tab,
  { effect, params, style, painter, layers, selected, selection, whole },
) {
  const controls = () => {
    const regular = effect.params.filter((param) => !param.advanced);
    const main = effectParams({ params: regular.slice(0, 3) }, params);
    const advanced = [
      ...regular.slice(3),
      ...effect.params.filter((param) => param.advanced),
    ];
    return (
      main +
      (advanced.length
        ? Collapsible("Advanced", effectParams({ params: advanced }, params))
        : "")
    );
  };
  if (tab === "effect")
    return `
    <p class="editing-target">Editing <strong>${escapeHTML(selected ? selected.name : layerCopy.whole)}</strong></p>
    <h2 class="panel-title">${effect.name}</h2>
    ${controls()}
    <div class="button-row">
      ${Button({ id: "randomize", label: "Randomize", glyph: "shuffle", size: "dense" })}
      ${Button({ id: "reset-effect", label: "Reset effect", size: "dense" })}
    </div>`;
  if (tab === "layers")
    return (
      layerControls(layers, selected, selection, whole) +
      (selected ? controls() : "")
    );
  if (tab !== "overlays") return styleControls(style, tab);
  return (
    styleControls(style, tab) +
    Collapsible(
      "Paint a mask",
      `
    <p class="panel-help">Paint where the effect should appear. Clearing the mask restores the full image.</p>
    <div class="tool-buttons" role="group" aria-label="Mask tools">${[
      "brush",
      "rectangle",
      "ellipse",
    ]
      .map(
        (tool) =>
          `<button data-tool="${tool}" aria-pressed="${painter.tool === tool}">${tool[0].toUpperCase() + tool.slice(1)}</button>`,
      )
      .join("")}</div>
    ${Slider({ key: "brushSize", label: "Brush / shape size", min: 10, max: 300, step: 1, default: 90 }, painter.size, "mask")}
    ${Slider({ key: "feather", label: "Feather", min: 0, max: 50, step: 1, default: 0 }, style.feather)}
    ${Toggle("Invert mask", "invert", style.invert)}
    <div class="button-row">
      ${Button({ id: "clear-mask", label: "Clear mask", size: "dense" })}
      ${Button({ id: "add-mask-layer", label: layerCopy.addMask, size: "dense" })}
    </div>
    ${Button({ id: "focus-mask", label: "Focus mask canvas", variant: "ghost", size: "dense" })}
  `,
      { open: true },
    )
  );
}
