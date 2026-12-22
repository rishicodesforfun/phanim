# phanim

phanim is a browser editor for turning photos and album covers into short animations. Animate the whole image or just one part, then download a clip or embed an interactive version on your website. Image editing and export happen on your device.

**[Open phanim](https://rishicodesforfun.github.io/album-cover-animation/)** and choose **Try the sample cover** to see an animation before uploading anything.

[![The phanim editor showing the generated After Hours cover, the Zoom pulse effect, and timeline controls](docs/phanim-editor.png)](https://rishicodesforfun.github.io/album-cover-animation/)

## Make your first animation

1. **Start with an image.** Try the sample cover, upload a PNG, JPEG, or WebP, or search for an album and choose its artwork.
2. **Choose a style.** Try **Zoom pulse** for gentle movement or **Wave ripple** for a more visible effect. Scrub the timeline to inspect a frame and adjust the speed, duration, or aspect ratio.
3. **Animate a region if you like.** Use **Select subject** and mark the area you want to animate. You can also draw a mask in **Mask & Overlays** and choose **Add mask as layer**.
4. **Export it.** Use **Download media** for a clip or **Website embed** for an animation you can host. The **Artist release pack** contains a square MP4, a vertical MP4, and a GIF. Save a preset from the header to reuse a style.

Projects autosave on this device and reopen from **Recent projects**. Press **F** for fullscreen, **Ctrl/Cmd+K** to search effects, or **?** for shortcuts. Focus mode is available from the preview toolbar and with **Tab** while the canvas has focus.

| Output | Use it for |
| --- | --- |
| **MP4** | H.264 video for sharing. Requires a browser and device with WebCodecs H.264 encoding support. |
| **WebM** | A video clip. Recording support depends on the browser. Keep the tab visible while recording. |
| **GIF** | A looping image for sharing. GIF uses a limited color palette. |
| **PNG ZIP** | Individual lossless frames for editing or compositing, including full transparency. Large exports can be saved directly to disk in supported browsers. |
| **Website embed** | An interactive image with a still poster and an optional effect that responds to hover. |

## Put an animation on your website

1. In the editor, open **Export**, choose **Website embed**, and select **Download website ZIP**.
2. Unzip the download and upload the folder to your website or web host. Keep the files together and open the uploaded `index.html` to preview the animation.
3. Paste the folder or preview page’s web address into **Uploaded folder URL** in phanim. Leave it blank if the page you’re editing is in that same folder.
4. Select **Copy embed code**, then paste it into a custom HTML block or directly into your page’s HTML where you want the animation to appear. The code includes an integrity value for the player in that ZIP. Download a new ZIP and replace the snippet when you update the player.

To preview an extracted ZIP locally with Python 3, run `python -m http.server 8080` inside the folder and open [localhost:8080](http://localhost:8080/).

If the embed files are on a different origin from the page, configure CORS to allow the page’s origin. The player expects recipe assets on the recipe’s origin by default. For assets hosted elsewhere, add their origins to the player’s space-separated `asset-origins` attribute. Use final URLs because the player rejects redirects.

## Run locally

Install **Node.js 22** and **npm**, then run:

```sh
git clone https://github.com/rishicodesforfun/album-cover-animation.git
cd album-cover-animation
npm ci
npm run dev
```

Open [http://127.0.0.1:5173/anim-album/](http://127.0.0.1:5173/anim-album/). Live artwork preview requires a browser with WebGL2.

```sh
npm run build
npm run preview
```

The production build writes to `dist/`. The [GitHub Pages workflow](.github/workflows/deploy.yml) builds with the repository name as the public path and deploys pushes to `main`.

For a deployment with response-header enforcement and independent browser storage, connect the repository to its own Netlify site. The included Netlify configuration builds at `/` and the build writes `dist/_headers` with the CSP, framing restrictions, and other security headers. GitHub Pages uses the CSP meta tag and shares a storage origin with other projects on the same GitHub Pages hostname. Review the [security audit](docs/security-review.md) for the deployment differences.

## Privacy and artwork

phanim processes uploaded images locally. Autosave stores artwork, masks, and settings in this browser’s IndexedDB. Use **Delete** in Recent projects or clear the site's data to remove saved artwork. Album search sends your search text to iTunes and, when needed, MusicBrainz. Cover images come from Apple or the Cover Art Archive. The selection tool downloads a pinned SlimSAM model from Hugging Face on first use and loads ONNX Runtime from the same server as phanim. Use artwork you own or have permission to use.

MP4 export uses [Mediabunny 1.66.8](https://github.com/Vanilagy/mediabunny/tree/v1.66.8), licensed under the MPL 2.0.

## Contributing and support

Open a [GitHub issue](https://github.com/rishicodesforfun/album-cover-animation/issues) for bugs or ideas. See [CONTRIBUTING.md](CONTRIBUTING.md) for pull request guidelines and [BROWSER_NOTES.md](BROWSER_NOTES.md) for browser and export test results.

```sh
npx playwright install chromium
npm test
```

Local tests use installed Chrome by default. CI uses Playwright Chromium. The [CI workflow](.github/workflows/ci.yml) runs the contrast check, production build, and browser tests.

The renderer lives in [`src/engine/`](src/engine/), effects in [`src/effects/`](src/effects/), and the standalone website player in [`src/embed/`](src/embed/).
