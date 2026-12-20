# Security review

The review covered dependency advisories, browser storage, uploads, remote artwork and recipe inputs, HTML insertion points, subject-selection downloads, website ZIPs, and GitHub Actions. The repository has no accounts or server-side upload endpoint.

| Area | Finding and action |
| --- | --- |
| Runtime supply chain | The CSP previously allowed jsDelivr as a script and connection source. Vite now bundles the pinned ONNX runtime files and the selection worker loads them from the app origin. Both the model and its processor resolve to a specific Hugging Face commit. |
| Clickjacking | The build generates response headers containing `frame-ancestors 'none'` and `X-Frame-Options: DENY`. Netlify and the local production preview apply them. GitHub Pages requires a different host to enforce those headers. |
| Storage isolation | GitHub Pages projects on the same hostname share browser storage. A separate Netlify site gives the editor its own origin. Artwork, masks, and presets stored on the editor’s origin are accessible to scripts running on that origin. The app stores project data and preferences. |
| Stored and remote data | Restored project and session settings pass through the animation validators. PNG masks and artwork pass through format and size checks. Search responses have byte limits, artwork URLs use HTTPS with approved hosts, and DOM text and attributes are handled through DOM APIs or escaping. |
| Embed distribution | The exported HTML and copied snippet use the SHA-384 integrity value of the exact player in the ZIP. Recipe assets use the recipe origin by default, with an explicit allowlist for other origins. Standalone player requests omit credentials, refuse redirects, and have byte and pixel limits. |
| Dependencies and CI | npm reported zero known advisories at the time of the review. GitHub Actions uses SHA-pinned actions, read-only default permissions, and job-scoped deployment privileges. |

Both GitHub Pages paths checked during the review returned HTTP 404. The staging configuration and local production checks cover the built application. The response headers and separate origin depend on the chosen production host.
