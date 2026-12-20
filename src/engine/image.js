import { imageDimensions } from "./image-dimensions.js";

export const maxImageBytes = 30 * 1024 * 1024;

export async function loadImage(file, { maxPixels = 40_000_000 } = {}) {
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type))
    throw new Error("Choose a PNG, JPG or WEBP image.");
  if (file.size > maxImageBytes)
    throw new Error(
      "That image is over 30 MB. Save a smaller copy and try again.",
    );
  const [width, height] = await imageDimensions(file);
  if (width * height > maxPixels)
    throw new Error("The image exceeds the pixel limit. Resize it first.");
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    if (image.naturalWidth * image.naturalHeight > maxPixels)
      throw new Error("The image exceeds the pixel limit. Resize it first.");
    const scale = Math.min(
      1,
      1080 / Math.max(image.naturalWidth, image.naturalHeight),
    );
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}
export function sampleCover(size = 1080) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const x = c.getContext("2d"),
    s = size / 1080;
  x.scale(s, s);
  const color = (n) =>
    getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const dark = color("--sample-ink"),
    light = color("--sample-text");
  const grad = x.createLinearGradient(0, 0, 1080, 1080);
  grad.addColorStop(0, color("--sample-indigo"));
  grad.addColorStop(0.52, color("--sample-magenta"));
  grad.addColorStop(1, color("--sample-coral"));
  x.fillStyle = grad;
  x.fillRect(0, 0, 1080, 1080);
  x.save();
  x.translate(540, 500);
  x.rotate(-0.35);
  for (let i = 12; i > 0; i--) {
    x.strokeStyle = i % 2 ? dark : light;
    x.lineWidth = 22;
    x.beginPath();
    x.ellipse(0, 0, 40 + i * 30, 50 + i * 26, 0, 0, Math.PI * 2);
    x.stroke();
  }
  x.restore();
  x.fillStyle = dark;
  x.fillRect(55, 55, 220, 45);
  x.fillStyle = light;
  x.font = "500 21px monospace";
  x.fillText("AA / STUDY 001", 70, 85);
  x.fillStyle = light;
  x.font = "800 113px sans-serif";
  x.fillText("AFTER", 54, 900);
  x.fillText("HOURS", 54, 1008);
  x.font = "20px monospace";
  x.fillText("SOUND IN SHAPES", 785, 1000);
  return c;
}
