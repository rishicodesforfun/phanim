import {
  BufferTarget,
  CanvasSource,
  Mp4OutputFormat,
  Output,
  canEncodeVideo,
} from "mediabunny";

export async function recordMP4(canvas, render, style, signal, onProgress) {
  const { width, height } = canvas;
  const frames = Math.round(style.duration * style.fps);
  const bitrate = Math.max(
    1_200_000,
    Math.round(width * height * style.fps * 0.12),
  );
  if (!(await canEncodeVideo("avc", { width, height, bitrate }))) {
    throw new Error(
      "H.264 encoding is unavailable at this size. Choose WebM or GIF.",
    );
  }
  signal?.throwIfAborted();
  const target = new BufferTarget();
  const output = new Output({ format: new Mp4OutputFormat(), target });
  const source = new CanvasSource(canvas, {
    codec: "avc",
    bitrate,
    latencyMode: "quality",
  });
  output.addVideoTrack(source, { frameRate: style.fps });
  const cancel = () => {
    output.cancel().catch(() => {});
  };
  signal?.addEventListener("abort", cancel, { once: true });
  try {
    await output.start();
    for (let frame = 0; frame < frames; frame++) {
      signal?.throwIfAborted();
      render(frame);
      await source.add(frame / style.fps, 1 / style.fps);
      onProgress((frame + 1) / frames);
    }
    source.close();
    await output.finalize();
    signal?.throwIfAborted();
    return new Blob([target.buffer], { type: "video/mp4" });
  } catch (error) {
    await output.cancel().catch(() => {});
    signal?.throwIfAborted();
    throw error;
  } finally {
    signal?.removeEventListener("abort", cancel);
  }
}
