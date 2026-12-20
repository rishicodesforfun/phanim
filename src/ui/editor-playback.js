import { isExporting } from "../engine/activity.js";
import { getMask } from "../engine/mask.js";
import { refreshSlider } from "./components/slider.js";
import { icon } from "./icons.js";

export function mountPlayback(root, duration, draw, onError) {
  const play = root.querySelector("#play");
  const preview = root.querySelector("#preview");
  const pulse = root.querySelector(".preview-pulse");
  const scrubber = root.querySelector("#scrubber");
  const readout = root.querySelector("#time-readout");
  const loop = root.querySelector("#loop");
  let playing = true,
    time = 0,
    direction = 1,
    last = 0,
    frame = 0;
  let dirty = true,
    revision = -1;
  function setPlaying(next) {
    playing = next;
    const label = next ? "Pause animation" : "Play animation";
    play.innerHTML = icon(next ? "pause" : "play");
    play.title = label;
    play.setAttribute("aria-label", label);
    dirty = true;
  }
  function toggle() {
    if (time >= duration()) {
      direction = 1;
      time = 0;
    }
    setPlaying(!playing);
  }
  function tick(now) {
    const delta = last ? Math.min((now - last) / 1000, 0.1) : 0;
    last = now;
    if (!document.hidden && !isExporting()) {
      const end = duration();
      if (playing) {
        time += delta * direction;
        if (time >= end) {
          if (loop.value === "once") {
            time = end;
            setPlaying(false);
          } else if (loop.value === "ping-pong") {
            time = end;
            direction = -1;
          } else time = 0;
        } else if (time < 0) {
          time = 0;
          direction = 1;
        }
        dirty = true;
      }
      const nextRevision = getMask().revision;
      if (dirty || revision !== nextRevision) {
        try {
          draw(time);
        } catch (error) {
          setPlaying(false);
          onError(error);
          return;
        }
        dirty = false;
        revision = nextRevision;
        scrubber.value = time;
        refreshSlider(scrubber);
        readout.textContent = `${time.toFixed(2)} / ${end.toFixed(1)}s`;
      }
    }
    frame = requestAnimationFrame(tick);
  }
  play.onclick = toggle;
  if (preview)
    preview.onclick = () => {
      toggle();
      if (!pulse) return;
      pulse.innerHTML = icon(playing ? "play" : "pause");
      pulse.classList.remove("show");
      void pulse.offsetWidth;
      pulse.classList.add("show");
    };
  scrubber.oninput = () => {
    time = Number(scrubber.value);
    setPlaying(false);
  };
  loop.onchange = () => {
    direction = 1;
  };
  setPlaying(playing);
  frame = requestAnimationFrame(tick);
  return {
    toggle,
    pause() {
      const wasPlaying = playing;
      setPlaying(false);
      return wasPlaying;
    },
    play: () => {
      if (time >= duration()) {
        direction = 1;
        time = 0;
      }
      setPlaying(true);
    },
    invalidate: () => {
      dirty = true;
    },
    resize() {
      scrubber.max = duration();
      time = Math.min(time, duration());
      dirty = true;
    },
    destroy() {
      cancelAnimationFrame(frame);
      play.onclick = null;
      if (preview) preview.onclick = null;
    },
  };
}
