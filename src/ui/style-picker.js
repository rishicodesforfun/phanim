import { effects } from "../effects/index.js";
import { escapeHTML } from "./components/text.js";
import { thumbnails } from "./thumbnails.js";

const groups = [
  ["motion", "Motion"],
  ["distort", "Distort"],
  ["digital", "Digital"],
  ["light", "Light"],
];
export const stylePickerMarkup = `<div class="style-picker">
  <button id="style-picker" type="button" aria-expanded="false" aria-controls="style-menu"><span>Style</span><strong></strong><span aria-hidden="true">⌄</span></button>
  <div id="style-menu" class="style-menu glass glass-3" hidden>
    <label class="style-search"><span>Find a style</span><input type="search" role="combobox" aria-controls="style-options" aria-expanded="false" aria-autocomplete="list" autocomplete="off"></label>
    <div id="style-options" role="listbox" aria-label="Animation styles"></div>
    <p class="style-empty" role="status" hidden>No styles match your search.</p>
    <button type="button" class="primary style-apply" hidden>Apply</button>
  </div>
  <span class="style-preview" role="status" hidden>Previewing</span>
</div>`;

export function mountStylePicker(root, { getEffect, hasStyle, preview, commit, image }) {
  const trigger = root.querySelector("#style-picker");
  const menu = root.querySelector("#style-menu");
  const input = menu.querySelector("input");
  const list = menu.querySelector("#style-options");
  const apply = menu.querySelector(".style-apply");
  const badge = root.querySelector(".style-preview");
  let options = [],
    selected,
    timer,
    pending,
    current,
    touch = false,
    renderThumbnails;

  function update() {
    const effect = getEffect();
    current = effect.id;
    const label = hasStyle() ? effect.name : "Choose an effect";
    trigger.querySelector("strong").textContent = label;
    trigger.setAttribute("aria-label", `Style: ${label}`);
  }
  function clear() {
    clearTimeout(timer);
    pending = selected = null;
    apply.hidden = badge.hidden = true;
    input.removeAttribute("aria-activedescendant");
    for (const option of options) option.setAttribute("aria-selected", "false");
    preview(null);
  }
  function renderList() {
    clear();
    const query = input.value.trim().toLowerCase();
    list.innerHTML = groups
      .map(([tag, label]) => {
        const group = effects.filter(
          (effect) =>
            effect.tags[0] === tag &&
            `${effect.name} ${label}`.toLowerCase().includes(query),
        );
        return group.length
          ? `<div role="group" aria-label="${label}">
        <p class="eyebrow" aria-hidden="true">${label}</p>${group
          .map(
            (effect) =>
              `<div id="style-${effect.id}" role="option" aria-selected="false" data-style="${effect.id}" ${hasStyle() && effect.id === current ? 'data-current="true"' : ""}><canvas width="144" height="144" data-thumbnail="${effect.id}" aria-hidden="true"></canvas><span>${escapeHTML(effect.name)}</span></div>`,
          )
          .join("")}</div>`
          : "";
      })
      .join("");
    options = [...list.querySelectorAll("[role=option]")];
    menu.querySelector(".style-empty").hidden = !!options.length;
    list.scrollTop = 0;
    if (renderThumbnails) renderThumbnails.refresh();
    else if (options.length) renderThumbnails = thumbnails(list, image(), null, { maxLive: 6, posters: true });
  }
  function close(focus = false) {
    if (menu.hidden) return;
    menu.hidden = true;
    trigger.setAttribute("aria-expanded", "false");
    input.setAttribute("aria-expanded", "false");
    clear();
    if (focus) trigger.focus();
  }
  function open(focusSearch = false) {
    update();
    input.value = "";
    touch = false;
    menu.hidden = false;
    trigger.setAttribute("aria-expanded", "true");
    input.setAttribute("aria-expanded", "true");
    renderList();
    if (focusSearch) input.focus({ preventScroll: true });
  }
  function search() {
    if (menu.hidden) open(true);
    else input.focus({ preventScroll: true });
  }
  function highlight(option, immediate = false) {
    const id = option?.dataset.style;
    if (!id || selected === option) return;
    clearTimeout(timer);
    selected = option;
    pending = null;
    apply.hidden = true;
    input.setAttribute("aria-activedescendant", option.id);
    for (const row of options)
      row.setAttribute("aria-selected", String(row === option));
    const activate = () => {
      if (menu.hidden || selected !== option) return;
      pending = id;
      badge.hidden = false;
      preview(id);
      apply.hidden = !touch;
    };
    if (immediate) activate();
    else timer = setTimeout(activate, 120);
  }
  function choose(id) {
    close(true);
    if (id !== current || !hasStyle()) commit(id);
  }
  trigger.onclick = () => (menu.hidden ? open(!matchMedia("(pointer: coarse)").matches) : close());
  input.oninput = renderList;
  menu.onkeydown = (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      close(true);
      return;
    }
    if (event.target !== input) return;
    if (event.key === "Enter" && selected) {
      event.preventDefault();
      choose(selected.dataset.style);
      return;
    }
    if (
      !options.length ||
      !["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)
    )
      return;
    event.preventDefault();
    touch = false;
    const index = options.indexOf(selected);
    const next =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? options.length - 1
          : index < 0
            ? event.key === "ArrowDown"
              ? 0
              : options.length - 1
            : (index + options.length + (event.key === "ArrowDown" ? 1 : -1)) %
              options.length;
    highlight(options[next]);
    options[next].scrollIntoView({ block: "nearest" });
  };
  list.onpointermove = (event) => {
    if (event.pointerType !== "mouse") return;
    touch = false;
    highlight(event.target.closest("[role=option]"));
  };
  list.onpointerdown = (event) => {
    if (!event.target.closest("[role=option]")) return;
    touch = event.pointerType === "touch" || event.pointerType === "pen";
    if (!touch) event.preventDefault();
  };
  list.onclick = (event) => {
    const option = event.target.closest("[role=option]");
    if (!option) return;
    if (touch) {
      selected = null;
      highlight(option, true);
    } else choose(option.dataset.style);
  };
  apply.onclick = () => {
    if (pending) choose(pending);
  };
  menu.addEventListener("pointerleave", (event) => {
    if (event.pointerType === "mouse" && !menu.hidden) clear();
  });
  root.addEventListener("focusout", (event) => {
    if (event.relatedTarget && !root.contains(event.relatedTarget)) close();
  });
  function outside(event) {
    if (!root.contains(event.target)) close();
  }
  document.addEventListener("pointerdown", outside);
  update();
  return {
    update,
    close,
    open,
    search,
    setImage() {
      renderThumbnails?.();
      renderThumbnails = null;
      if (!menu.hidden) renderList();
    },
    destroy() {
      clearTimeout(timer);
      renderThumbnails?.();
      document.removeEventListener("pointerdown", outside);
    },
  };
}
