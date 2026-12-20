import {
  AutoProcessor,
  RawImage,
  SamModel,
  env,
} from "@huggingface/transformers";
import asyncModule from "onnxruntime-web/ort-wasm-simd-threaded.asyncify.mjs?url";
import asyncWasm from "onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url";
import compatModule from "onnxruntime-web/ort-wasm-simd-threaded.mjs?url";
import compatWasm from "onnxruntime-web/ort-wasm-simd-threaded.wasm?url";

const modelId = "Xenova/slimsam-77-uniform";
const revision = "5850ab45f587c112167512ffef949107115e26a0";
env.allowLocalModels = false;
env.useFSCache = false;
env.backends.onnx.wasm.numThreads = 1;
const compatibleRuntime = env.backends.onnx.wasm.wasmPaths?.mjs?.endsWith(
  "/ort-wasm-simd-threaded.mjs",
);
env.backends.onnx.wasm.wasmPaths = {
  mjs: new URL(compatibleRuntime ? compatModule : asyncModule, self.location.href).href,
  wasm: new URL(compatibleRuntime ? compatWasm : asyncWasm, self.location.href).href,
};
let processor, model, raw, prepared, embeddings;
let device = "wasm";

const progress_callback = ({ status, progress, file }) => {
  if (status === "progress")
    self.postMessage({ type: "progress", progress, file });
};

async function initialize({ pixels, width, height }) {
  raw = new RawImage(new Uint8ClampedArray(pixels), width, height, 4);
  processor ??= await AutoProcessor.from_pretrained(modelId, {
    revision,
    progress_callback,
  });
  prepared = await processor(raw);
  if (navigator.gpu) {
    try {
      model = await SamModel.from_pretrained(modelId, {
        revision,
        device: "webgpu",
        dtype: "q8",
        progress_callback,
      });
      embeddings = await model.get_image_embeddings(prepared);
      device = "webgpu";
    } catch {
      await model?.dispose();
      model = null;
    }
  }
  if (!model) {
    model = await SamModel.from_pretrained(modelId, {
      revision,
      device: "wasm",
      dtype: "q8",
      progress_callback,
    });
    embeddings = await model.get_image_embeddings(prepared);
  }
  prepared.pixel_values.dispose();
  self.postMessage({ type: "ready", device });
}

async function predict({ points, id }) {
  const imageProcessor = processor.image_processor;
  const input_points = imageProcessor.reshape_input_points(
    [[points.map(({ x, y }) => [x, y])]],
    prepared.original_sizes,
    prepared.reshaped_input_sizes,
  );
  const input_labels = imageProcessor.add_input_labels(
    [[points.map((point) => (point.positive ? 1 : 0))]],
    input_points,
  );
  const output = await model({ ...embeddings, input_points, input_labels });
  const scores = output.iou_scores.data;
  let best = 0;
  for (let i = 1; i < scores.length; i++)
    if (scores[i] > scores[best]) best = i;
  const masks = await processor.post_process_masks(
    output.pred_masks,
    prepared.original_sizes,
    prepared.reshaped_input_sizes,
    { binarize: false },
  );
  const count = raw.width * raw.height;
  const pixels = new Uint8Array(count);
  for (let i = 0; i < count; i++) {
    pixels[i] = Math.round(
      Math.min(1, Math.max(0, 0.5 + masks[0].data[best * count + i] * 0.5)) *
        255,
    );
  }
  input_points.dispose();
  input_labels.dispose();
  output.iou_scores.dispose();
  output.pred_masks.dispose();
  masks.forEach((mask) => mask.dispose());
  self.postMessage(
    {
      type: "mask",
      id,
      width: raw.width,
      height: raw.height,
      pixels: pixels.buffer,
    },
    [pixels.buffer],
  );
}

let queue = Promise.resolve();
self.onmessage = ({ data }) => {
  queue = queue
    .then(() => (data.type === "init" ? initialize(data) : predict(data)))
    .catch((error) =>
      self.postMessage({ type: "error", message: error.message }),
    );
};
