---
title: How a PNG logo becomes 3D, and how to get cleaner edges
description: What happens when a raster logo is traced into outlines (background detection, edge tracing, holes and colour layers), and what to do when the result is lumpy or missing parts.
publish: 2026-11-15
cta: Trace your logo in 3D
---
A PNG or JPG is a grid of coloured pixels. To build a 3D model, Logo Sculptor first turns it into outlines, a step called tracing or vectorizing, all inside your browser. Knowing the steps makes it easy to fix the cases where it goes wrong.

## The four steps

1. **Find the background.** If the image has transparent pixels, everything opaque is the logo. Otherwise the colour around the image border is taken as the background, and every pixel that differs enough from it counts as logo.
2. **Trace the edges.** An algorithm called marching squares follows the boundary between logo and background with sub-pixel precision. That's why edges come out smooth rather than as stair steps.
3. **Simplify and sort.** Each outline is simplified while sharp corners are kept, and specks smaller than a fraction of the image are dropped. Outlines inside outlines become holes (the middle of an "O"); outlines inside holes become solid again.
4. **Split colours, if needed.** For the "Your colours" style, the logo's main colours are found and each one is traced as its own layer.

## When something looks off

- **Lumpy edges:** the source is too small or heavily compressed. Use a larger PNG (800 pixels or more) or the SVG.
- **Part of the logo is missing:** that part is too close in colour to the background, such as light grey on white. A transparent PNG avoids this.
- **The background became part of the logo:** the logo touches the image border on every side, so the background guess fails. Add some empty margin around the logo, or use a transparent PNG.
- **A shadow or glow became a blob:** soft effects count as logo pixels. Use a flat version of the logo, without effects.
- **Tiny pieces vanished:** they were smaller than the speck filter. Scale them up in the artwork, or accept that they'd be too small to see in 3D.

## SVG files

SVGs are drawn at high resolution and traced the same way, so they trace cleanly. That includes text, strokes and gradients, which are flattened to their outlines.

<details><summary>Is my logo uploaded for tracing?</summary><p>No. Tracing runs in your browser tab, and the result never leaves your device.</p></details>
