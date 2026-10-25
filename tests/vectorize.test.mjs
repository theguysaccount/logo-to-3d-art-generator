import test from "node:test";
import assert from "node:assert/strict";
import { backgroundOf, logoMask, marchingSquares, signedArea, simplifyClosed, nest, shapesFromMask, quantize, traceImage } from "../site/assets/js/vectorize.js";

// Draw test images: f(x, y) → [r, g, b, a] per pixel.
function image(w, h, f) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data.set(f(x + 0.5, y + 0.5), (y * w + x) * 4);
  return { width: w, height: h, data };
}
const WHITE = [255, 255, 255, 255], NAVY = [20, 30, 90, 255], ORANGE = [240, 120, 20, 255];
const disc = (cx, cy, r) => (x, y) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r;

test("background: border colour, or transparency", () => {
  assert.deepEqual(backgroundOf(image(40, 30, (x, y) => (disc(20, 15, 8)(x, y) ? NAVY : WHITE))), { mode: "color", rgb: [255, 255, 255] });
  assert.deepEqual(backgroundOf(image(40, 30, (x, y) => (disc(20, 15, 8)(x, y) ? NAVY : [0, 0, 0, 0]))), { mode: "alpha" });
  // Light logo on a dark background works the same way.
  const dark = image(40, 30, (x, y) => (disc(20, 15, 8)(x, y) ? WHITE : [12, 12, 14, 255]));
  assert.deepEqual(backgroundOf(dark).rgb, [12, 12, 14]);
});

test("a filled disc becomes one outline with the right area", () => {
  const img = image(120, 120, (x, y) => (disc(60, 60, 40)(x, y) ? NAVY : WHITE));
  const mask = logoMask(img, backgroundOf(img));
  const shapes = shapesFromMask(mask, 120, 120);
  assert.equal(shapes.length, 1);
  assert.equal(shapes[0].holes.length, 0);
  const area = Math.abs(signedArea(shapes[0].outer));
  assert.ok(Math.abs(area - Math.PI * 1600) / (Math.PI * 1600) < 0.03, `area ${area}`);
  // Simplification keeps it compact: a circle of radius 40 needs far fewer points than its pixels.
  assert.ok(shapes[0].outer.length / 2 < 120, `${shapes[0].outer.length / 2} points`);
});

test("a ring becomes an outline with a hole; an island in the hole is solid again", () => {
  const ring = (x, y) => disc(60, 60, 50)(x, y) && !disc(60, 60, 30)(x, y);
  const img = image(120, 120, (x, y) => (ring(x, y) || disc(60, 60, 12)(x, y) ? NAVY : WHITE));
  const shapes = shapesFromMask(logoMask(img, backgroundOf(img)), 120, 120);
  assert.equal(shapes.length, 2);
  const big = shapes.find((s) => s.holes.length === 1);
  assert.ok(big, "ring has one hole");
  assert.ok(Math.abs(Math.abs(signedArea(big.holes[0])) - Math.PI * 900) / (Math.PI * 900) < 0.05);
  const island = shapes.find((s) => s !== big);
  assert.equal(island.holes.length, 0);
  // Outer outlines and holes wind in opposite directions.
  assert.ok(Math.sign(signedArea(big.outer)) !== Math.sign(signedArea(big.holes[0])));
});

test("separate parts stay separate; specks are dropped", () => {
  const img = image(200, 100, (x, y) => {
    if (x > 20 && x < 80 && y > 20 && y < 80) return NAVY;
    if (x > 120 && x < 180 && y > 20 && y < 80) return NAVY;
    if (x > 100 && x < 101.5 && y > 5 && y < 6.5) return NAVY;   // a 1-pixel speck
    return WHITE;
  });
  const shapes = shapesFromMask(logoMask(img, backgroundOf(img)), 200, 100);
  assert.equal(shapes.length, 2);
});

test("marching squares: every contour is closed and the saddle cases are consistent", () => {
  // A checkerboard of 2×2 blocks is full of saddle points.
  const w = 16, h = 16, f = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) f[y * w + x] = ((x >> 1) + (y >> 1)) % 2;
  const cs = marchingSquares(f, w, h);
  assert.ok(cs.length > 0);
  for (const c of cs) assert.ok(c.length >= 6 && c.length % 2 === 0);
  // Total enclosed area equals the number of foreground pixels (no gaps, no overlaps).
  const fg = f.reduce((a, b) => a + b, 0);
  const total = cs.reduce((a, c) => a + signedArea(c), 0);
  assert.ok(Math.abs(Math.abs(total) - fg) / fg < 0.2, `${total} vs ${fg}`);
});

test("simplify keeps corners of a square", () => {
  const pts = [];
  for (let i = 0; i <= 40; i++) pts.push(i, 0);
  for (let i = 1; i <= 40; i++) pts.push(40, i);
  for (let i = 39; i >= 0; i--) pts.push(i, 40);
  for (let i = 39; i >= 1; i--) pts.push(0, i);
  const s = simplifyClosed(Float64Array.from(pts), 0.5);
  assert.equal(s.length / 2, 4);
  assert.ok(Math.abs(Math.abs(signedArea(s)) - 1600) < 1e-9);
});

test("nest: depth decides solid or hole", () => {
  const sq = (a, b) => Float64Array.from([a, a, b, a, b, b, a, b]);
  const shapes = nest([sq(0, 100), sq(10, 90), sq(20, 80), sq(30, 70)]);
  assert.equal(shapes.length, 2);
  assert.ok(shapes.every((s) => s.holes.length === 1));
});

test("colours: a two-colour logo splits into two layers", () => {
  const img = image(160, 100, (x, y) => (disc(42, 50, 30)(x, y) ? NAVY : disc(118, 50, 30)(x, y) ? ORANGE : WHITE));
  const bg = backgroundOf(img);
  const mask = logoMask(img, bg);
  const { palette } = quantize(img, mask, { maxColors: 5 });
  assert.equal(palette.length, 2, JSON.stringify(palette));
  const r = traceImage(img);
  assert.equal(r.silhouette.length, 2);
  assert.equal(r.layers.length, 2);
  const navy = r.layers.find((l) => l.color[2] > l.color[0]);
  assert.ok(navy && navy.shapes.length === 1);
});

test("transparent PNG: alpha anti-aliasing is used directly", () => {
  const img = image(100, 100, (x, y) => {
    const d = Math.hypot(x - 50, y - 50) - 30;
    const a = Math.max(0, Math.min(1, 0.5 - d));   // one-pixel anti-aliased edge
    return [200, 20, 40, Math.round(a * 255)];
  });
  const r = traceImage(img);
  assert.equal(r.background.mode, "alpha");
  assert.equal(r.silhouette.length, 1);
  const area = Math.abs(signedArea(r.silhouette[0].outer));
  assert.ok(Math.abs(area - Math.PI * 900) / (Math.PI * 900) < 0.02, `area ${area}`);
});

test("JPEG-like noise on the background doesn't become logo", () => {
  let s = 7;
  const noise = () => ((s = (s * 1103515245 + 12345) >>> 0) % 13) - 6;
  const img = image(100, 100, (x, y) => (disc(50, 50, 25)(x, y) ? NAVY : [250 + noise() % 5, 250 + noise() % 5, 248 + noise() % 5, 255]));
  const r = traceImage(img);
  assert.equal(r.silhouette.length, 1);
});
