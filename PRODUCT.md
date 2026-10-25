# PRODUCT: Logo Sculptor

**User.** Small brands, creators, freelancers and social managers who want premium-looking 3D brand visuals: a chrome logo for a drop, a gold one for an anniversary, a neon one for a venue, a spinning intro for YouTube. Plus makers who want their logo 3D printed. None of them have 3D skills or a 3D artist's budget.

**Painful job.** Getting a flat logo into a convincing 3D render or loop. The options today are Blender (hours and skill), a Fiverr artist (days and money), prompting AI image models (the logo comes back wrong and off-brand), and template sites that upload your file and gate exports behind sign-up.

**Promise.** "Turn your logo into 3D art." Upload it, pick a material and get a seamless loop, a PNG or a 3D file in seconds. It's free and private, because the logo never leaves your device, and the logo's geometry is traced, so the shape stays exactly yours.

**Wedge.** Material-specific search intents (chrome logo, neon logo, gold logo, marble logo, glass logo), "3D logo animation" and "SVG to STL" for 3D printing, where an exact-geometry, on-device tool is better than both AI image tools and upload-first template sites. Every exported loop carries a small, optional "made with Logo Sculptor" mark.

**Why now.** WebGL2 PBR rendering (three.js transmission, clearcoat, bloom) and WebCodecs H.264 now ship in every major browser, iOS included, so a studio-quality render and an MP4 encode run in a static page at zero marginal cost.

**Activation metric.** `video_made`: a visitor exports a video loop. Supporting events: `sample_start`, `logo_added`, `style_<name>`, `png_downloaded`, `glb_downloaded`, `stl_downloaded`, `video_shared`, `render_failed`. Counted once the GoatCounter key is set.

**First revenue event.** A purchase of the Pro tier on other hosting: 4K and transparent-background video, brand packs (every style and shape in one zip) and custom backgrounds. It goes behind the `PRO_URL` key. GitHub Pages is non-commercial, so v1 stays free.

**v1 deliberately won't:**
- generate or "imagine" logos (no AI image generation; geometry is traced from the user's file);
- render other brands' logos without a rights confirmation;
- export GIF, transparent video or 4K;
- do neon along centrelines or custom 3D scenes;
- upload, store or need an account.
