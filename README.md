# phanim

phanim is a browser editor for turning photos and album covers into short animations. Animate the whole image or just one part, then download a clip or embed an interactive version on your website. Image editing and export happen on your device.

**[Open phanim](https://rishicodesforfun.github.io/album-cover-animation/)** and choose **Try the sample cover** to see an animation before uploading anything.

[![The phanim editor showing the generated After Hours cover, the Zoom pulse effect, and timeline controls](docs/phanim-editor.png)](https://rishicodesforfun.github.io/album-cover-animation/)

## Make your first animation

1. **Start with an image.** Try the sample cover, upload a PNG, JPEG, or WebP, or search for an album and choose its artwork.
2. **Choose a style.** Try **Zoom pulse** for gentle movement or **Wave ripple** for a more visible effect. Scrub the timeline to inspect a frame and adjust the speed, duration, or aspect ratio.
3. **Animate a region if you like.** Open **Layers**, choose **Select element**, and mark the area you want to animate. You can also draw a mask in **Overlays** and choose **Add mask as layer**.
4. **Export it.** Use **Download media** for a clip or **Website embed** for an animation you can host. Save a preset if you want to reuse the style later.

| Output | Use it for |
| --- | --- |
| **WebM** | A video clip. Recording support depends on the browser. Keep the tab visible while recording. |
| **GIF** | A looping image for sharing. GIF uses a limited color palette. |
| **PNG ZIP** | Individual lossless frames for editing or compositing, including full transparency. Large exports can be saved directly to disk in supported browsers. |
| **Website embed** | An interactive image with a still poster and an optional effect that responds to hover. |

## Put an animation on your website

1. In the editor, open **Export**, choose **Website embed**, and select **Build website ZIP**.
2. Extract the ZIP into a folder your site serves over HTTP or HTTPS. Keep the player, recipe, image, poster, and masks together. Open the included `index.html` to check the result.
3. Copy the embed code from phanim into your page and update its paths to point to that folder.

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

## Privacy and artwork

phanim processes uploaded images locally. Album search sends your search text to iTunes and, when needed, MusicBrainz. Cover images come from Apple or the Cover Art Archive. The subject selection tool downloads the SlimSAM model from Hugging Face on first use and runs it in your browser. Use artwork you own or have permission to use.

## Contributing and support

Open a [GitHub issue](https://github.com/rishicodesforfun/album-cover-animation/issues) for bugs or ideas. See [CONTRIBUTING.md](CONTRIBUTING.md) for pull request guidelines and [BROWSER_NOTES.md](BROWSER_NOTES.md) for browser and export test results.

```sh
npx playwright install chromium
npm test
```

Local tests use installed Chrome by default. CI uses Playwright Chromium. The [CI workflow](.github/workflows/ci.yml) runs the contrast check, production build, and browser tests.

The renderer lives in [`src/engine/`](src/engine/), effects in [`src/effects/`](src/effects/), and the standalone website player in [`src/embed/`](src/embed/).
