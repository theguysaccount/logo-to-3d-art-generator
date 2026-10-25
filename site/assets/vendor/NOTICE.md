# Vendored files

Served from this site so the page never loads code from another origin.

| Path | What | Version | Licence | Source |
|---|---|---|---|---|
| `three.mjs` | three.js, bundled with the addons this site uses (SVGLoader, RoomEnvironment, EffectComposer, RenderPass, UnrealBloomPass, OutputPass, GLTFExporter, STLExporter, BufferGeometryUtils) | 0.186.1 | MIT | npm `three@0.186.1`, bundled by esbuild from `scripts/vendor/three-entry.mjs` |
| `mp4-muxer.mjs` | mp4-muxer by Vanilagy | 5.2.2 | MIT | npm `mp4-muxer@5.2.2` |
| `webm-muxer.mjs` | webm-muxer by Vanilagy | 5.1.4 | MIT | npm `webm-muxer@5.1.4` |

To rebuild `three.mjs` (from a folder where `three@0.186.1` and `esbuild` are installed):

    npx esbuild scripts/vendor/three-entry.mjs --bundle --format=esm --minify --legal-comments=eof --outfile=site/assets/vendor/three.mjs

The bundle's licence comments are kept at the end of the file.
