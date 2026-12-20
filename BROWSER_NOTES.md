# Browser notes

Tested on Windows on 12 December 2026. All processing and recording tests used local files and the local Vite server. No artwork was uploaded.

## Codec checks

`scripts/browser-probe.mjs` tests MIME support, records an actual three-second canvas clip, then loads the resulting Blob into a video element. Raw observations are saved in `artifacts/browser-probe.json`.

| Browser                               | WebGL2     | Selected WebM codec     | Observed behavior                                                                                        |
| ------------------------------------- | ---------- | ----------------------- | -------------------------------------------------------------------------------------------------------- |
| Installed Google Chrome 159, headless | Yes        | `video/webm;codecs=vp9` | Recorded and decoded successfully                                                                        |
| Playwright Chromium 160               | Yes        | `video/webm;codecs=vp9` | Recorded and decoded successfully                                                                        |
| Playwright Firefox 162                | Yes        | `video/webm;codecs=vp8` | VP9 was not advertised; VP8 recorded and decoded successfully                                            |
| Playwright WebKit 27.2 on Windows     | Yes        | None                    | No supported WebM encoder; the UI disables WebM export and offers GIF/PNG                                |
| Actual Safari on macOS/iOS            | Not tested | Unknown                 | This Windows environment cannot run Safari. WebKit results must not be presented as Safari certification |

The first codec probes were run as soon as the renderer and export code existed, before completing the editor. Installed browsers and Playwright browser downloads became available at different times; subsequent probes and integration tests verified the completed application.

## Recording issue found and fixed

Initial WebGL capture sometimes produced a 110-byte WebM containing only headers, despite `isTypeSupported()` returning true. This was intermittent and became repeatable when export followed shader initialization or a longer browser suite. An isolated successful export was not sufficient evidence.

The final exporter copies each WebGL render into a 2D capture surface, suspends live preview rendering, starts timeline timing from the recorder's `start` event, requests frames on browser paint cycles, and drains the final frame before stopping. It rejects recordings without frame data and tries the next supported codec. Stream tracks and temporary canvases are released on success, failure, and cancellation. The full-resolution 1080px WebM dialog test subsequently passed in Chrome and Firefox.

WebM remains a real-time recording. Keep the tab in the foreground. On slow devices, the encoder may drop frames; use PNG sequence or GIF when deterministic timeline sampling matters.

## Rendering and UI checks

Final result: **8/8 checks passed in Chrome, 8/8 in Firefox, and 8/8 in WebKit**. The WebKit WebM check verifies the disabled-format fallback; it does not claim WebM encoding. Both the default `/anim-album/` build and the repository Pages-path build succeeded. A production-preview smoke test exported and decoded a 480×480 GIF (1,445,928 bytes), with no console errors.

The browser suite checks:

- Landing and editor at 1440×900, 768×1024, and 390×844, with no horizontal page overflow or console errors.
- All six WebGL shaders and live image thumbnails.
- Upload validation, local downscaling, reduced motion, keyboard masking, undo/redo, and named presets.
- Mask pixel parity between preview and exported PNG frames, plus the expected PNG archive frame count.
- GIF encoding and preservation of source transparency in both GIF and PNG.
- Export cancellation and release of exporter ownership.
- An actionable inline error when WebGL2 is unavailable.
- Actual full-resolution WebM decoding where supported; the disabled-format alternative where not supported.

Screenshots are in `artifacts/` for Chrome and browser-named subdirectories for other engines. They are generated locally and excluded from Git; CI uploads its screenshots as a workflow artifact.

## Alpha and timing limitations

VP9 MIME support does **not** prove that a browser's MediaRecorder retains alpha, nor that its video decoder displays alpha. WebM alpha round-trip is not certified here. The UI only offers the WebM transparency toggle when VP9 is advertised and explains that PNG is the reliable lossless option. Firefox's VP8-only path disables the toggle. Transparency preserves existing source alpha; it does not remove an opaque image background.

GIF supports binary alpha and 256 colors. Frame delays use cumulative centisecond rounding to keep the requested duration. Players can impose their own minimum delay, especially at 60 FPS. PNG preserves full alpha and exact frame order.

On 20 December 2026, Playwright Chromium encoded and decoded an H.264 MP4 through WebCodecs. Installed Chrome built the release ZIP with a square MP4, a vertical MP4, and a GIF. H.264 export depends on the browser and device offering the encoder at the selected resolution.

## Reproduce

Start `npm run dev` in one terminal, then run:

```sh
npx playwright install chromium firefox webkit
npm test
node scripts/browser-probe.mjs
```

To run the full suite in another engine from PowerShell:

```powershell
$env:TEST_BROWSER = 'firefox' # or 'webkit'
npm test
Remove-Item Env:TEST_BROWSER
```

CI uses Playwright Chromium. Local default tests use installed Chrome. Real Safari and physical iOS/Android devices remain separate manual validation targets.

## Cover search and layered export

The updated app was tested on Windows. A live Chrome request to the iTunes search endpoint returned HTTP 200. A selected 1000px image from `is1-ssl.mzstatic.com` returned HTTP 200 with a readable CORS response. That result verifies one artwork host and asset; the UI retains the download path for other assets and providers. The responsive search screenshots use an intercepted fixture, so tests do not spend the provider's quota or save real cover art in the repo.

The production preview downloaded SlimSAM from Hugging Face in Chrome. A keyboard point produced a mask and **Confirm** created an element layer. This verified local inference on the Windows test machine. Device selection and performance will vary with the browser and GPU.

The layered export test checks a moved selection against an originally transparent image. PNG export produced 72 frames at 3 seconds × 24 fps. PNG and GIF preserved a fully transparent corner and a solid pixel in the moved selection.

| Browser engine on Windows  | Layered WebM                           | Layered PNG and GIF |
| -------------------------- | -------------------------------------- | ------------------- |
| Chrome                     | VP9 recorded and decoded               | Alpha checks passed |
| Firefox through Playwright | VP8 recorded and decoded               | Alpha checks passed |
| WebKit through Playwright  | Windows build reported no WebM encoder | Alpha checks passed |
| Safari on macOS or iOS     | Unverified                             | Unverified          |

The WebM codec checks cover decoding the layered recording. PNG and GIF are the verified alpha formats. Actual Safari and physical devices were unavailable.

## Album search provider checks, 14 December 2026

- Cover Art Archive: from a localhost page, CORS requests in installed Chrome and Playwright Firefox returned HTTP 200 for the Rumours release-group JSON, the front-500 shortcut and all six URLs in the returned Front and Back entries. Those entries supplied 250px and 500px thumbnails plus the original image for each side. The image requests followed redirects to archive.org and returned image/jpeg. This is a sample of one release group. The picker probes each archive thumbnail and checks the full image before enabling animation.
- iTunes: five paired US-storefront requests used entity=album, with and without attribute=albumTerm. Rumours, Blonde, OK Computer, Discovery, and Currents all returned identical top five titles and artists within each pair. The app omits the attribute and ranks albums locally.
- No real artwork was saved to the repository. Safari on Apple hardware was not tested.

## Liquid glass landing and bundle

At 1440×900, a cold Chrome load of the production preview transferred about 97 kB including headers: about 33 kB of compressed JavaScript, 10 kB of compressed CSS, and 53 kB of font files plus the HTML. The editor, archive picker and archive client remain separate entry points. Opening the landing page did not request the segmentation worker, its WASM runtime, or the model.

The desktop visual check captured the hero, reel, effect-library modal, search dropdown, artwork picker, closing action, four scene palettes, and editor in Chromium, Firefox, and Playwright WebKit. The native Safari application was not available. The new landing has a single dark theme, brighter colored glyphs, and fewer sections than the earlier screenshots. The effects live in the reel, the editor, and a modal.

On this Windows Chrome run at 1440×900, Signal Hill used its 160×56 top-tier grid. The two Spring Calm windows averaged 1.93–3.63 ms of scene work per frame. Winter Storm windows averaged 3.60–5.24 ms, so the heaviest samples exceeded the 4 ms target. The bloom updates on every third animated frame.
