import { defineConfig } from "vite";
import { embedPlayerBundle } from "./scripts/player-bundle.mjs";

const artworkHosts =
  "https://*.mzstatic.com https://coverartarchive.org https://archive.org https://*.archive.org";
const contentSecurityPolicy = [
  "default-src 'self'",
  "base-uri 'none'",
  "object-src 'none'",
  "form-action 'none'",
  "script-src 'self' 'wasm-unsafe-eval' blob: https://cdn.jsdelivr.net/npm/",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: " + artworkHosts,
  "media-src 'self' blob:",
  "worker-src 'self' blob:",
  "connect-src 'self' blob: https://itunes.apple.com https://musicbrainz.org https://huggingface.co https://*.huggingface.co https://*.hf.co https://cdn.jsdelivr.net " +
    artworkHosts,
].join("; ");

export default defineConfig({
  plugins: [
    embedPlayerBundle(),
    {
      name: "phanim-content-security-policy",
      apply: "build",
      transformIndexHtml() {
        return [
          {
            tag: "meta",
            attrs: {
              "http-equiv": "Content-Security-Policy",
              content: contentSecurityPolicy,
            },
            injectTo: "head-prepend",
          },
        ];
      },
    },
  ],
  base: "/anim-album/",
  build: { sourcemap: false },
  worker: { format: "es" },
  server: { host: "127.0.0.1" },
});
