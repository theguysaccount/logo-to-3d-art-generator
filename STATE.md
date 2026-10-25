# STATE: 2026-10-25

**Before this session:** one Apple Note from January 2023 ("Upload your logo get an output like this", linking two Douyin clips of a 3D marble artwork). No code, no domain, no users.

**Works now:**
- Live on GitHub Pages: logo (SVG, PNG, JPG, WebP) → traced on-device → extruded 3D in chrome, gold, marble, glass, neon or its own colours → a seamless MP4 loop, PNG, GLB or STL.
- It runs on desktop and phone, and asks for rights confirmation before working on an uploaded logo.
- Six original sample logos, one demo loop per style, 8 tool pages plus privacy, 5 guides live and 3 scheduled weekly, a sitemap, feed, structured data, OG card and IndexNow.
- 17 unit and build tests. A headless end-to-end self-test checks every style and every export, including that the STL is a closed solid. It gates each deploy and runs weekly against the live site.

**Known gaps:**
- Neon follows outlines, not centrelines, so filled letters become double tubes.
- No GIF export (MP4 is smaller and accepted everywhere). No transparent video.
- Watermark-free 4K and brand packs need paid hosting (key 3). There are no counts until the GoatCounter key, and no custom domain.

**Worth reusing:** `vectorize.js` (dependency-free raster→vector tracer with holes and colour layers), `scene.js` (logo → styled three.js scene, GLB/STL), `motion.js` (seamless loop poses), `selftest.mjs` (headless checks of WebGL output and downloaded files).
