export function mountFullscreen(root, refreshPreview) {
  const dialog = root.querySelector(".fullscreen-preview");
  const viewport = root.querySelector(".preview-viewport");
  const stage = root.querySelector(".preview-stage");
  const enter = root.querySelector("#fullscreen");
  const exit = root.querySelector("#exit-fullscreen");
  const controls = root.querySelector(".fullscreen-transport");
  const exportSlot = root.querySelector("#export-wrap");
  const transport = exportSlot.parentElement;
  const playback = [...transport.children].filter(
    (element) => element !== exportSlot,
  );
  const loop = root.querySelector("#loop").closest("label");
  const hover = root.querySelector("#test-hover").closest("label");
  const settings = loop.parentElement;
  const listeners = new AbortController();
  let idleTimer;
  let native = false;

  function showControls() {
    dialog.classList.remove("controls-idle");
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => dialog.classList.add("controls-idle"), 2000);
  }

  function open() {
    controls.hidden = false;
    enter.hidden = true;
    exit.before(...playback, loop, hover);
    dialog.append(stage);
    dialog.showModal();
    exit.focus({ preventScroll: true });
    refreshPreview();
    showControls();
    // The modal also fills the viewport if the browser declines native fullscreen.
    if (document.fullscreenEnabled) stage.requestFullscreen?.().catch(() => {});
  }

  function close(restoreFocus = true) {
    if (!dialog.open) return;
    native = false;
    clearTimeout(idleTimer);
    dialog.close();
    transport.prepend(...playback);
    settings.prepend(loop);
    settings.append(hover);
    viewport.append(stage);
    controls.hidden = true;
    enter.hidden = false;
    if (restoreFocus) {
      refreshPreview();
      enter.focus({ preventScroll: true });
    }
  }

  function leave() {
    if (document.fullscreenElement === stage) {
      document.exitFullscreen().then(
        () => close(),
        () => close(),
      );
    } else close();
  }

  function fullscreenChanged() {
    if (document.fullscreenElement === stage) {
      native = true;
      if (!dialog.open) document.exitFullscreen().catch(() => {});
    } else if (native) close();
  }

  function toggle() {
    if (dialog.open) leave();
    else open();
  }

  enter.onclick = toggle;
  exit.onclick = leave;
  dialog.oncancel = (event) => {
    event.preventDefault();
    leave();
  };
  for (const event of [
    "pointermove",
    "pointerdown",
    "pointerup",
    "keydown",
    "focusin",
  ]) {
    dialog.addEventListener(event, showControls, { signal: listeners.signal });
  }
  document.addEventListener("fullscreenchange", fullscreenChanged, {
    signal: listeners.signal,
  });
  return {
    get active() {
      return dialog.open;
    },
    toggle,
    destroy() {
      listeners.abort();
      if (document.fullscreenElement === stage)
        document.exitFullscreen().catch(() => {});
      close(false);
    },
  };
}
