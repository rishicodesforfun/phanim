import { escapeHTML } from "./components/text.js";
import { toast } from "./components/toast.js";
import { embedCode } from "../embed/recipe.js";

export function embedExportMarkup(layers) {
  return `<section class="embed-export">
    <ol class="embed-steps"><li><h3>Build the website ZIP</h3>
    <details class="collapsible"><summary>Hover interaction</summary>
      <div class="collapsible-content">
        <label class="control">Layer<select id="embed-hover-layer" aria-label="Layer">
          <option value="">Off</option><option value="whole">Whole image</option>
          ${layers.map((layer, index) => (layer.visible && layer.mask ? `<option value="${index}">${escapeHTML(layer.name)}</option>` : "")).join("")}
        </select></label>
        <label class="control" id="embed-param-field" hidden>Parameter<select id="embed-hover-param" aria-label="Parameter"></select></label>
        <label class="control" id="embed-value-field" hidden>Value on hover<input id="embed-hover-value" type="number" aria-label="Value on hover"></label>
      </div>
    </details><div class="website-actions"></div></li>
    <li><h3>Host the files together</h3><p>Unzip the download and upload the entire folder to your site. For a different host, allow your site’s origin in the folder’s CORS settings.</p>
      <label class="control">Hosted folder URL (optional)<input id="embed-directory" type="url" placeholder="https://example.com/artwork/" disabled></label>
    </li>
    <li><h3>Copy the embed code</h3>
    <label class="control" for="embed-code">Embed code</label><textarea id="embed-code" readonly rows="6" placeholder="Build the website ZIP to generate your code."></textarea>
    <button id="copy-embed" type="button" disabled>Copy embed code</button></li>
    </ol>
  </section>`;
}

export function mountEmbedExport(
  root,
  effect,
  params,
  layers,
  effects,
  initialHover,
) {
  const code = root.querySelector("#embed-code");
  const directory = root.querySelector("#embed-directory");
  const copy = root.querySelector("#copy-embed");
  let integrity;
  function updateCode() {
    let path;
    directory.setCustomValidity("");
    if (integrity && directory.value.trim()) {
      try {
        const url = new URL(directory.value.trim());
        if (!["https:", "http:"].includes(url.protocol) || url.username || url.password || url.search || url.hash) throw new Error();
        url.pathname = url.pathname.replace(/\/?$/, "/");
        path = url.href;
      } catch {
        directory.setCustomValidity("Enter a full HTTP or HTTPS folder URL.");
      }
    }
    copy.disabled = !integrity || !directory.validity.valid;
    code.value = copy.disabled ? "" : embedCode(path, undefined, undefined, integrity);
  }
  directory.oninput = updateCode;
  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(code.value);
      toast("Embed code copied.");
    } catch {
      code.focus();
      code.select();
      toast("Select and copy the embed code.");
    }
  };
  const layer = root.querySelector("#embed-hover-layer");
  const param = root.querySelector("#embed-hover-param");
  const value = root.querySelector("#embed-hover-value");
  let definitions = [];
  function updateValue() {
    const current = definitions.find((item) => item.key === param.value);
    root.querySelector("#embed-value-field").hidden = !current;
    if (!current) return;
    value.min = current.min;
    value.max = current.max;
    value.step = "any";
    const currentParams =
      layer.value === "whole" ? params : layers[Number(layer.value)].params;
    value.value = currentParams[current.key] ?? current.default;
  }
  layer.onchange = () => {
    const target =
      layer.value === "whole"
        ? effect
        : effects.find(
            (item) => item.id === layers[Number(layer.value)]?.effectId,
          );
    definitions = layer.value
      ? (target?.params.filter((item) => item.type === "range") ?? [])
      : [];
    param.replaceChildren(
      ...definitions.map((item) => new Option(item.label, item.key)),
    );
    root.querySelector("#embed-param-field").hidden = !definitions.length;
    updateValue();
  };
  param.onchange = updateValue;
  if (initialHover) {
    layer.value = String(initialHover.layer);
    layer.onchange();
    if (initialHover.param) {
      param.value = initialHover.param;
      updateValue();
      if (Number.isFinite(initialHover.to)) value.value = initialHover.to;
    }
  }
  function readHover() {
    if (!param.value || !layer.value) return null;
    const number = value.valueAsNumber;
    if (!Number.isFinite(number))
      throw new Error("Enter a value for the hover interaction.");
    return {
      layer: layer.value === "whole" ? "whole" : Number(layer.value),
      param: param.value,
      to: number,
    };
  }
  return {
    readHover,
    setIntegrity(value) {
      integrity = value;
      directory.disabled = !value;
      updateCode();
    },
  };
}
