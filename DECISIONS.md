# DECISIONS

Defaults chosen without Jack, in the order they were made.

**D1. Stand-alone tool first, Gif Studios later.** The open question was "Gif Studios add-on, or stand-alone?". The evaluator called this "a feature for Gif Studios, not a business", and that's probably right. But a feature still needs a home that runs itself, and a free, machine-run page also collects search demand. So it ships stand-alone on GitHub Pages, ready to mount at `3d.gifstudios.com` with one DNS record (OPERATIONS.md, key 1). Gif Studios can link to it or embed it.

**D2. Commodity confirmed, so compete on what AI can't.** A web search on launch day found 3DLogo.io: free, no signup, no watermark, with chrome, gold and glass and PNG, GIF, MP4 and GLB exports. Image and video models can also restyle a logo from a prompt. This tool's edges:
- exact geometry, traced from your own file;
- it runs on-device, so nothing is uploaded, which matters to agencies under NDA;
- marble and neon looks;
- a seamless loop by construction;
- STL output for 3D printing ("SVG to STL" is a real, separate search niche);
- open source.

**D3. The watermark is on by default and can be turned off.** The brief asks for "a small watermark on exported loops". A competitor offers none, so a forced watermark would make this strictly worse. The mark stays as the default, which drives the acquisition loop, and one untick removes it. Money comes from Pro features (4K, transparent video, brand packs), not watermark removal.

**D4. One pipeline: rasterize, then trace.** SVGs are drawn at 1400 px and traced like PNGs, rather than parsed with SVGLoader. Rasterizing handles text, strokes, gradients, clip paths and overlapping fills exactly as they look, with no z-fighting between overlapping shapes. The precision lost against true vectors is far below what a 1080p render shows.

**D5. A dependency-free tracer.** Marching squares on a softened mask (or on the alpha channel itself for transparent PNGs), then Ramer–Douglas–Peucker and even/odd nesting. About 300 lines, unit-tested on discs, rings, islands, saddle cases, specks, colour layers, alpha edges and JPEG noise.

**D6. Bevels go inward.** `bevelOffset = −bevelSize`, sized at about 22% of the logo's average stroke width (2·area/perimeter), keeps letter gaps open and thin strokes intact. The STL comes out a closed solid, which the self-test checks every week.

**D7. Six looks, each with its own studio.**
- **Chrome and gold:** a custom dark studio with softbox strips and a gradient wall, because metals need contrast.
- **Glass:** real transmission with dispersion, over a colourful backdrop.
- **Neon:** tubes along the outlines, drawn brighter than white, with a light bloom, so the wall stays dark.
- **Marble:** a procedural texture kept inside one tile, so no seam shows.
- **Your colours:** k-means colour layers, each a little thicker than the one below, so overlapping edges never fight.

**D8. Seamless by construction.** Every motion is a periodic function of loop time (`motion.js`, tested), including the environment's reflections.

**D9. three.js 0.186.1, bundled.** One minified ESM file (834 KB, 216 KB gzipped) holds three and the addons. That means no import map (which would need an inline script, blocked by the CSP) and no CDN.

**D10. Rights before rendering.** Before the first uploaded logo, a dialog asks the user to confirm they own it or have permission. The sample logos are original geometric designs, and no real brands appear anywhere on the site or in tests.

**D11. Product name "Logo Sculptor".** It nods to the marble-sculpture artwork that started the idea. logosculptor.com is parked for sale on Afternic, not an active product; logosculptor.org was unregistered on 2026-10-25.

**D12. STL at 60 mm.** Slicers assume millimetres; 60 mm on the longest side is a sensible keychain or badge size that users scale anyway.

**D13. Guides.** Eight were written now: five live at launch, and three publish on 1, 8 and 15 November via the Monday rebuild.
