import { exportClip } from "./exporter.js";

export const exportProfiles = {
  reels: {
    label: "Instagram Reels",
    format: "mp4",
    aspect: "9:16",
    size: 1920,
    fps: 30,
    note: "1080 × 1920 · 30 fps",
  },
  spotify: {
    label: "Spotify Canvas",
    format: "mp4",
    aspect: "9:16",
    size: 1024,
    fps: 30,
    note: "576 × 1024 · 3–8 seconds",
  },
  whatsapp: {
    label: "WhatsApp GIF",
    format: "gif",
    sizes: [360, 270, 180, 120],
    fps: 12,
    limit: 2_000_000,
    note: "Targets a GIF under 2 MB",
  },
  email: {
    label: "Email GIF",
    format: "gif",
    aspect: "16:9",
    sizes: [360, 270, 180, 120],
    fps: 10,
    limit: 1_000_000,
    note: "Targets a GIF under 1 MB",
  },
  discord: {
    label: "Discord emoji",
    format: "gif",
    aspect: "1:1",
    sizes: [128, 96, 64, 48],
    fps: 10,
    duration: 3,
    transparent: true,
    limit: 256_000,
    note: "Transparent square · under 256 KB",
  },
  twitch: {
    label: "Twitch emote",
    format: "gif",
    aspect: "1:1",
    sizes: [112, 112],
    fps: 15,
    duration: 3,
    transparent: true,
    limit: 1_000_000,
    note: "112 × 112 · up to 45 frames · under 1 MB",
  },
  release: {
    label: "Artist release pack",
    format: "zip",
    note: "Square MP4, vertical MP4, and GIF",
  },
};

export async function exportProfile(profile, options) {
  if (profile === exportProfiles.release) {
    const { zipSync } = await import("fflate");
    const items = [
      ["square.mp4", { format: "mp4", aspect: "1:1", size: 1080, fps: 30 }],
      ["vertical.mp4", exportProfiles.spotify],
      ["loop.gif", { format: "gif", aspect: "1:1", size: 360, fps: 15 }],
    ];
    const files = {};
    for (const [index, [name, settings]] of items.entries()) {
      const clip = await exportProfile(settings, {
        ...options,
        onProgress: (value) =>
          options.onProgress((index + value) / items.length),
      });
      files[name] = new Uint8Array(await clip.arrayBuffer());
    }
    options.signal?.throwIfAborted();
    return new Blob([zipSync(files, { level: 0 })], {
      type: "application/zip",
    });
  }
  const sizes = profile.sizes ?? [profile.size];
  for (const [index, size] of sizes.entries()) {
    const clip = await exportClip({
      ...options,
      format: profile.format,
      maxSize: size,
      transparent:
        profile.transparent ??
        (profile.format === "gif" && options.transparent),
      paletteSize: [128, 64, 48, 32][index],
      style: {
        ...options.style,
        aspect: profile.aspect ?? options.style.aspect,
        duration: profile.duration ?? options.style.duration,
        fps: index && profile === exportProfiles.twitch ? 10 : profile.fps,
      },
      onProgress: (value) => options.onProgress((index + value) / sizes.length),
    });
    if (!profile.limit || clip.size < profile.limit) {
      options.onProgress(1);
      return clip;
    }
  }
  throw new Error(
    "This animation exceeds the preset’s size limit. Try a simpler effect or shorter duration.",
  );
}
