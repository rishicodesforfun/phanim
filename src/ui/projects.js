import { loadImage } from "../engine/image.js";
import { makeLayer, maxLayers } from "../engine/layers.js";
import { loopModes } from "../embed/recipe.js";
import { effects } from "../effects/index.js";
import { validatePreset } from "./presets.js";
import { readStyle } from "../engine/animation-options.js";

const storeName = "projects";
let database;
const pendingWrites = new Set();

function connect() {
  database ??= new Promise((resolve, reject) => {
    const request = indexedDB.open("phanim-projects", 1);
    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore(storeName, {
        keyPath: "id",
      });
      store.createIndex("updated", "updated");
    };
    request.onsuccess = () => {
      request.result.onversionchange = () => {
        request.result.close();
        database = undefined;
      };
      resolve(request.result);
    };
    request.onerror = () => reject(request.error);
  }).catch((error) => {
    database = undefined;
    throw error;
  });
  return database;
}

async function transaction(mode, operation) {
  const db = await connect();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const request = operation(tx.objectStore(storeName));
    tx.oncomplete = () => resolve(request.result);
    tx.onabort = () => reject(tx.error);
  });
}

export async function listProjects() {
  await Promise.all(pendingWrites);
  const db = await connect();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName);
    const cursor = tx
      .objectStore(storeName)
      .index("updated")
      .openCursor(null, "prev");
    const projects = [];
    cursor.onsuccess = () => {
      const row = cursor.result;
      if (!row) return;
      const { id, name, updated } = row.value;
      projects.push({ id, name, updated });
      row.continue();
    };
    tx.oncomplete = () => resolve(projects);
    tx.onabort = () => reject(tx.error);
  });
}

export const deleteProject = (id) =>
  transaction("readwrite", (store) => store.delete(id));

function png(canvas) {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob ? resolve(blob) : reject(new Error("Could not save the image.")),
      "image/png",
    ),
  );
}

async function readMask(blob, image) {
  if (
    !(blob instanceof Blob) ||
    blob.type !== "image/png" ||
    blob.size > 6_000_000
  )
    return null;
  const mask = await loadImage(blob, { maxPixels: 1080 ** 2 }).catch(
    () => null,
  );
  return mask?.width === image.width && mask.height === image.height
    ? mask
    : null;
}

function readHover(hover, effect, layers) {
  const target =
    hover?.layer === "whole"
      ? effect
      : Number.isInteger(hover?.layer) &&
        effects.find((item) => item.id === layers[hover.layer]?.effectId);
  const param = target?.params?.find(
    (item) => item.key === hover?.param && item.type === "range",
  );
  if (!param || !Number.isFinite(hover.to)) return null;
  return {
    layer: hover.layer,
    param: param.key,
    to: Math.max(param.min, Math.min(param.max, hover.to)),
  };
}

export async function openProject(id) {
  const row = await transaction("readonly", (store) => store.get(id));
  if (!row) return null;
  const image = await loadImage(row.image, { maxPixels: 1080 ** 2 });
  const saved = validatePreset(row);
  const effect = effects.find((item) => item.id === saved.effect);
  const rows = Array.isArray(row.layers)
    ? row.layers.slice(0, maxLayers - 1)
    : [];
  const layers = (
    await Promise.all(
      rows.map(async (layer) => {
        if (!layer || !effects.some((item) => item.id === layer.effectId))
          return null;
        const mask = await readMask(layer.mask, image);
        return makeLayer(image, mask, layer);
      }),
    )
  ).filter(Boolean);
  return {
    image,
    name:
      typeof row.name === "string" ? row.name.slice(0, 80) : "Untitled artwork",
    preset: {
      ...saved,
      style: readStyle(row.style),
      effect,
      layers,
      hasStyle: row.hasStyle === true,
      mask: await readMask(row.mask, image),
      loop: loopModes.includes(row.loop) ? row.loop : "loop",
      previewSize: Number.isFinite(row.previewSize) ? row.previewSize : 600,
      hover: readHover(row.hover, effect, layers),
    },
  };
}

export function projectAutosave(id, name, onError) {
  let source,
    imageBlob,
    queue = Promise.resolve(),
    reported = false;
  const masks = new WeakMap();
  function layerRecord({ mask, plate, bbox, center, id, ...settings }) {
    if (!mask) return { ...settings, mask: null };
    if (!masks.has(mask)) masks.set(mask, png(mask));
    return masks.get(mask).then((blob) => ({ ...settings, mask: blob }));
  }
  return (image, state) => {
    if (image !== source) {
      source = image;
      imageBlob = png(image);
    }
    const updated = Date.now();
    const data = Promise.all([
      imageBlob,
      state.mask
        ? new Blob(
            [
              Uint8Array.from(atob(state.mask.split(",")[1]), (char) =>
                char.charCodeAt(0),
              ),
            ],
            { type: "image/png" },
          )
        : null,
      Promise.all(state.layers.map(layerRecord)),
    ]);
    data.catch(() => {});
    queue = queue
      .then(async () => {
        const [artwork, mask, layers] = await data;
        await transaction("readwrite", (store) =>
          store.put({
            ...state,
            version: 1,
            id,
            name,
            updated,
            image: artwork,
            mask,
            layers,
          }),
        );
      })
      .catch(() => {
        if (!reported)
          onError(
            "Autosave is unavailable. Keep this tab open or export a preset.",
          );
        reported = true;
      });
    const pending = queue;
    pendingWrites.add(pending);
    pending.finally(() => pendingWrites.delete(pending));
    return queue;
  };
}
