import { layerCopy } from "./content.js";
import { toast } from "./components/toast.js";
import { downloadJSON } from "./presets.js";

const prefix = "anim-album:";

export function mountPresetMenu(panel, snapshot, apply, error) {
  const q = (selector) => panel.querySelector(selector);
  async function load(data) {
    if (data.length > 3500000) throw new Error(layerCopy.invalidPreset);
    await apply(JSON.parse(data), !!q("#reuse-preset")?.checked);
  }
  panel.addEventListener("click", async (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    const { id } = button;
    if (
      ![
        "save-preset",
        "load-preset",
        "export-preset",
        "import-preset",
      ].includes(id)
    )
      return;
    try {
      if (id === "export-preset") {
        downloadJSON(snapshot());
        return;
      }
      if (id === "import-preset") {
        q("#preset-file").click();
        return;
      }
      const name = q("#preset-name").value.trim();
      if (!name) throw new Error("Give this preset a name.");
      if (id === "save-preset") {
        localStorage.setItem(prefix + name, JSON.stringify(snapshot()));
        toast(`Saved “${name}” on this device.`);
      } else {
        const data = localStorage.getItem(prefix + name);
        if (!data)
          throw new Error(
            "No saved preset with that name. Enter the name you saved.",
          );
        await load(data);
      }
    } catch (problem) {
      error(problem);
    }
  });
  panel.addEventListener("change", async (event) => {
    if (event.target.id !== "preset-file") return;
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;
    try {
      if (file.size > 3500000) throw new Error(layerCopy.invalidPreset);
      await load(await file.text());
    } catch (problem) {
      error(problem);
    }
  });
}
