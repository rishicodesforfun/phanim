import { escapeHTML } from "./components/text.js";
import { toast } from "./components/toast.js";
import { embedCode } from "../embed/recipe.js";

export function embedExportMarkup(layers) {
  return `<section class="embed-export">
    <ol class="embed-steps"><li><h3>Download the website ZIP</h3>
    <p>The ZIP contains your animation, its player, and a preview page.</p>
    <details class="collapsible" id="embed-hover"><summary>Hover interaction (optional)</summary>
      <div class="collapsible-content">
        <p>Choose what changes when someone moves their pointer over the image.</p>
        <label class="control">Layer<select id="embed-hover-layer" aria-label="Layer">
          <option value="">Off</option><option value="whole">Whole image</option>
          ${layers.map((layer, index) => (layer.visible && layer.mask ? `<option value="${index}">${escapeHTML(layer.name)}</option>` : "")).join("")}
        </select></label>
        <label class="control" id="embed-param-field" hidden>Parameter<select id="embed-hover-param" aria-label="Parameter"></select></label>
        <label class="control" id="embed-value-field" hidden>Value on hover<input id="embed-hover-value" type="number" aria-label="Value on hover"></label>
      </div>
    </details><div class="website-actions"></div></li>
    <li><h3>Upload the unzipped files</h3>
      <p>Extract the ZIP and upload the folder to your website or web host. Keep all the files together. Open the uploaded <code>index.html</code> to preview the animation.</p>
      <label class="control">Uploaded folder URL (optional)
        <input id="embed-directory" type="url" placeholder="https://example.com/animations/my-photo/" aria-describedby="embed-directory-help embed-directory-error" disabled>
      </label>
      <p id="embed-directory-help">Paste the folder or preview page’s web address. Leave it blank if the page you’re editing is in that same folder.</p>
      <p id="embed-directory-error" class="inline-error" role="status"></p>
      <details class="collapsible"><summary>Hosting files on a different domain?</summary>
        <div class="collapsible-content"><p>Ask your file host to allow requests from your website by enabling CORS for your site’s origin.</p></div>
      </details>
    </li>
    <li><h3>Paste the code into your page</h3>
    <p>Copy the code below and paste it into a custom HTML block or directly into your page’s HTML where you want the animation to appear. Publish the page to see it live.</p>
    <label class="control" for="embed-code">Embed code</label><textarea id="embed-code" readonly rows="4" placeholder="Your code will appear after the ZIP is ready."></textarea>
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
  const directoryError = root.querySelector("#embed-directory-error");
  const copy = root.querySelector("#copy-embed");
  let integrity;
  function updateCode() {
    let path;
    directory.setCustomValidity("");
    if (integrity && directory.value.trim()) {
      try {
        const url = new URL(directory.value.trim());
        if (!["https:", "http:"].includes(url.protocol) || url.username || url.password || url.search || url.hash) throw new Error();
        url.pathname = url.pathname.replace(/\/index\.html$/, "/").replace(/\/?$/, "/");
        path = url.href;
      } catch {
        directory.setCustomValidity("Enter the full folder URL, starting with https:// or http://.");
      }
    }
    directoryError.textContent = directory.validationMessage;
    directory.setAttribute("aria-invalid", String(!directory.validity.valid));
    copy.disabled = !integrity || !directory.validity.valid;
    code.value = copy.disabled ? "" : embedCode(path, undefined, undefined, integrity);
  }
  directory.oninput = updateCode;
  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(code.value);
      toast("Code copied. Paste it into your page’s HTML.");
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
