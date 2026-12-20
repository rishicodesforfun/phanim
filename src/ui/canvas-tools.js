import { Modal } from "./components/modal.js";
import { Button } from "./components/button.js";

export function mountCanvasTools(root) {
  const q = (selector) => root.querySelector(selector);
  const editor = q(".editor");
  const stage = q(".preview-stage");
  const original = q("#original-preview");
  const zoom = q("#canvas-zoom");
  const pan = q("#canvas-pan");
  const guides = q("#canvas-guides");
  const compare = q("#canvas-compare");
  const focus = q("#focus-mode");
  const shortcuts = q("#shortcuts");
  const controller = new AbortController();
  const options = { signal: controller.signal };
  let x = 0,
    y = 0,
    drag,
    image,
    help,
    holdCompare = false;

  function drawOriginal() {
    if (original.hidden || !image) return;
    const canvas = q("#preview");
    original.width = canvas.width;
    original.height = canvas.height;
    const scale = Math.max(
      canvas.width / image.width,
      canvas.height / image.height,
    );
    const w = image.width * scale;
    const h = image.height * scale;
    original
      .getContext("2d")
      .drawImage(image, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
  }

  function updateCompare() {
    original.hidden =
      !holdCompare && compare.getAttribute("aria-pressed") !== "true";
    if (!original.hidden) drawOriginal();
  }

  function position() {
    const scale = Number(zoom.value);
    const maxX = (stage.clientWidth * (scale - 1)) / 2;
    const maxY = (stage.clientHeight * (scale - 1)) / 2;
    x = Math.max(-maxX, Math.min(maxX, x));
    y = Math.max(-maxY, Math.min(maxY, y));
    stage.style.setProperty("--canvas-x", `${x}px`);
    stage.style.setProperty("--canvas-y", `${y}px`);
    stage.style.setProperty("--canvas-zoom", scale);
  }

  function toggleFocus() {
    const focused = editor.classList.toggle("focus-mode");
    focus.setAttribute("aria-pressed", String(focused));
    focus.setAttribute(
      "aria-label",
      focused ? "Exit focus mode" : "Focus mode",
    );
  }

  const toggles = [
    [pan, "panning"],
    [guides, "show-guides"],
    [compare, "comparing"],
  ];
  for (const [button, name] of toggles) {
    button.setAttribute("aria-pressed", "false");
    button.onclick = () => {
      button.setAttribute("aria-pressed", String(stage.classList.toggle(name)));
      if (button === compare) updateCompare();
    };
  }
  pan.disabled = true;
  zoom.onchange = () => {
    position();
    pan.disabled = zoom.value === "1";
    if (pan.disabled) {
      stage.classList.remove("panning");
      pan.setAttribute("aria-pressed", "false");
    }
  };
  focus.setAttribute("aria-pressed", "false");
  focus.onclick = toggleFocus;
  stage.addEventListener("pointerdown", (event) => {
    if (
      !stage.matches(".preview-viewport .panning") ||
      event.button !== 0 ||
      event.target.closest("button")
    )
      return;
    drag = { id: event.pointerId, x: event.clientX - x, y: event.clientY - y };
    stage.setPointerCapture(event.pointerId);
  });
  stage.addEventListener("pointermove", (event) => {
    if (event.pointerId !== drag?.id) return;
    x = event.clientX - drag.x;
    y = event.clientY - drag.y;
    position();
  });
  stage.addEventListener("lostpointercapture", () => {
    drag = null;
  });
  stage.addEventListener("keydown", (event) => {
    if (event.target !== q("#preview") || !stage.classList.contains("panning"))
      return;
    const delta = {
      ArrowLeft: [-24, 0],
      ArrowRight: [24, 0],
      ArrowUp: [0, -24],
      ArrowDown: [0, 24],
    }[event.key];
    if (!delta) return;
    event.preventDefault();
    x += delta[0];
    y += delta[1];
    position();
  });

  function openHelp() {
    if (help) return;
    help = Modal(
      "Keyboard shortcuts",
      `
      <div class="dialog-head"><h2>Keyboard shortcuts</h2>${Button({ label: "Close shortcuts", glyph: "close", iconOnly: true })}</div>
      <dl class="shortcut-list">
        <dt>Space</dt><dd>Play or pause</dd><dt>F</dt><dd>Toggle fullscreen</dd>
        <dt>Tab on canvas</dt><dd>Toggle focus mode</dd><dt>Backslash (hold)</dt><dd>Compare with original</dd>
        <dt>Ctrl / Cmd + K</dt><dd>Search effects</dd><dt>Ctrl / Cmd + Z</dt><dd>Undo</dd>
        <dt>Ctrl / Cmd + Shift + Z</dt><dd>Redo</dd><dt>?</dt><dd>Show shortcuts</dd>
      </dl>`,
    );
    help.querySelector("button").onclick = () => help.close();
    help.onclose = () => {
      help.remove();
      help = null;
    };
    help.showModal();
  }
  shortcuts.onclick = openHelp;

  const releaseCompare = () => {
    if (!holdCompare) return;
    holdCompare = false;
    updateCompare();
  };
  document.addEventListener(
    "keyup",
    (event) => {
      if (event.code === "Backslash") releaseCompare();
    },
    options,
  );
  window.addEventListener("blur", releaseCompare, options);
  return {
    get helpOpen() {
      return !!help;
    },
    focus: toggleFocus,
    shortcuts: openHelp,
    compare() {
      holdCompare = true;
      updateCompare();
    },
    resize(source, aspect) {
      image = source;
      stage.dataset.aspect = aspect;
      position();
      drawOriginal();
    },
    destroy() {
      controller.abort();
      help?.remove();
    },
  };
}
