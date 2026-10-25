// Raster logo → vector outlines, on the device. Pure functions over ImageData-like objects
// ({width, height, data: RGBA bytes}), shared by the browser and the Node tests.
//
// 1. Decide what the background is: transparent pixels, or the colour around the border.
// 2. Mark logo pixels, then find their outlines with marching squares (sub-pixel, smooth).
// 3. Simplify the outlines, drop specks, and nest them: outlines inside outlines are holes,
//    islands inside holes are solid again.
// 4. Optionally split the logo into its main colours, one layer per colour.

/** Background: transparent pixels, or the median colour of a two-pixel band around the edge. */
export function backgroundOf(img) {
  const { width: w, height: h, data } = img;
  let clear = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i] < 200) clear++;
  if (clear > 0.02 * w * h) return { mode: "alpha" };
  const rs = [], gs = [], bs = [];
  const take = (x, y) => { const i = (y * w + x) * 4; rs.push(data[i]); gs.push(data[i + 1]); bs.push(data[i + 2]); };
  for (let x = 0; x < w; x++) for (const y of [0, 1, h - 2, h - 1]) if (y >= 0 && y < h) take(x, y);
  for (let y = 2; y < h - 2; y++) for (const x of [0, 1, w - 2, w - 1]) if (x >= 0 && x < w) take(x, y);
  const med = (a) => a.sort((p, q) => p - q)[a.length >> 1];
  return { mode: "color", rgb: [med(rs), med(gs), med(bs)] };
}

/** Logo pixels as a 0/1 mask: opaque pixels, or pixels that differ from the background colour. */
export function logoMask(img, bg, { tolerance = 40 } = {}) {
  const { width: w, height: h, data } = img;
  const mask = new Uint8Array(w * h);
  if (bg.mode === "alpha") {
    for (let p = 0; p < w * h; p++) mask[p] = data[p * 4 + 3] >= 128 ? 1 : 0;
  } else {
    const [R, G, B] = bg.rgb, t2 = tolerance * tolerance;
    for (let p = 0; p < w * h; p++) {
      const i = p * 4, a = data[i + 3] / 255;
      // Treat any transparency as blending towards the background.
      const dr = (data[i] * a + R * (1 - a)) - R, dg = (data[i + 1] * a + G * (1 - a)) - G, db = (data[i + 2] * a + B * (1 - a)) - B;
      mask[p] = dr * dr + dg * dg + db * db > t2 ? 1 : 0;
    }
  }
  return mask;
}

/** A soft field from a hard mask (3×3 blur, twice), so contours come out smooth rather than stepped. */
export function softField(mask, w, h) {
  let a = Float32Array.from(mask);
  for (let pass = 0; pass < 2; pass++) {
    const b = new Float32Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let s = 0, n = 0;
        for (let dy = -1; dy <= 1; dy++) {
          const yy = y + dy; if (yy < 0 || yy >= h) { n += 3; continue; }
          for (let dx = -1; dx <= 1; dx++) {
            const xx = x + dx; n++;
            if (xx >= 0 && xx < w) s += a[yy * w + xx];
          }
        }
        b[y * w + x] = s / n;
      }
    }
    a = b;
  }
  return a;
}

/**
 * Marching squares at `iso` over a w×h field (outside the image counts as 0, so every outline
 * closes). Returns closed contours as flat arrays [x0, y0, x1, y1, ...] in pixel coordinates,
 * with pixel centres at (x + 0.5, y + 0.5).
 */
export function marchingSquares(field, w, h, iso = 0.5) {
  const W = w + 2, H = h + 2;   // padded grid: cell corners run from -1 to w
  const v = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : field[y * w + x]);
  // Edge ids: horizontal edge from corner (x,y) to (x+1,y) → 2·(y·W + x); vertical (x,y)-(x,y+1) → +1.
  const pt = new Map();
  const next = new Map();
  const point = (id, x0, y0, x1, y1, a, b) => {
    if (!pt.has(id)) {
      const t = a === b ? 0.5 : (iso - a) / (b - a);
      pt.set(id, [x0 + (x1 - x0) * t + 0.5, y0 + (y1 - y0) * t + 0.5]);
    }
    return id;
  };
  for (let y = -1; y < h; y++) {
    for (let x = -1; x < w; x++) {
      const a = v(x, y), b = v(x + 1, y), c = v(x + 1, y + 1), d = v(x, y + 1);
      const k = (a >= iso ? 8 : 0) | (b >= iso ? 4 : 0) | (c >= iso ? 2 : 0) | (d >= iso ? 1 : 0);
      if (k === 0 || k === 15) continue;
      const gx = x + 1, gy = y + 1;
      const top = () => point(2 * (gy * W + gx), x, y, x + 1, y, a, b);
      const right = () => point(2 * (gy * W + gx + 1) + 1, x + 1, y, x + 1, y + 1, b, c);
      const bottom = () => point(2 * ((gy + 1) * W + gx), x, y + 1, x + 1, y + 1, d, c);
      const left = () => point(2 * (gy * W + gx) + 1, x, y, x, y + 1, a, d);
      // Segments run with the logo on their right (in image coordinates), so outer outlines and
      // holes come out with opposite windings.
      const seg = (p, q) => next.set(p, q);
      const centre = (a + b + c + d) / 4 >= iso;
      switch (k) {
        case 1: seg(left(), bottom()); break;
        case 2: seg(bottom(), right()); break;
        case 3: seg(left(), right()); break;
        case 4: seg(right(), top()); break;
        case 5: if (centre) { seg(left(), top()); seg(right(), bottom()); } else { seg(left(), bottom()); seg(right(), top()); } break;
        case 6: seg(bottom(), top()); break;
        case 7: seg(left(), top()); break;
        case 8: seg(top(), left()); break;
        case 9: seg(top(), bottom()); break;
        case 10: if (centre) { seg(top(), right()); seg(bottom(), left()); } else { seg(top(), left()); seg(bottom(), right()); } break;
        case 11: seg(top(), right()); break;
        case 12: seg(right(), left()); break;
        case 13: seg(right(), bottom()); break;
        case 14: seg(bottom(), left()); break;
      }
    }
  }
  const contours = [];
  const seen = new Set();
  for (const start of next.keys()) {
    if (seen.has(start)) continue;
    const out = [];
    let id = start;
    for (let guard = 0; guard <= next.size && !seen.has(id); guard++) {
      seen.add(id);
      const [px, py] = pt.get(id);
      out.push(px, py);
      id = next.get(id);
      if (id === undefined) break;
    }
    if (out.length >= 6) contours.push(Float64Array.from(out));
  }
  return contours;
}

/** Signed area (image coordinates, y down): positive for clockwise on screen. */
export function signedArea(c) {
  let s = 0;
  for (let i = 0, n = c.length; i < n; i += 2) {
    const j = (i + 2) % n;
    s += c[i] * c[j + 1] - c[j] * c[i + 1];
  }
  return s / 2;
}

/** Ramer–Douglas–Peucker for a closed outline: keeps sharp corners, drops the staircase. */
export function simplifyClosed(c, eps = 0.6) {
  const n = c.length / 2;
  if (n < 8) return c;
  // Split at vertex 0 and the vertex farthest from it, simplify both open halves.
  let far = 0, best = -1;
  for (let i = 1; i < n; i++) {
    const d = (c[i * 2] - c[0]) ** 2 + (c[i * 2 + 1] - c[1]) ** 2;
    if (d > best) { best = d; far = i; }
  }
  const keep = new Uint8Array(n);
  keep[0] = keep[far] = 1;
  const stack = [[0, far], [far, n]];
  while (stack.length) {
    const [s, e] = stack.pop();
    const ax = c[s * 2], ay = c[s * 2 + 1], bx = c[(e % n) * 2], by = c[(e % n) * 2 + 1];
    const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1e-9;
    let idx = -1, dmax = eps;
    for (let i = s + 1; i < e; i++) {
      const d = Math.abs((c[i * 2] - ax) * dy - (c[i * 2 + 1] - ay) * dx) / len;
      if (d > dmax) { dmax = d; idx = i; }
    }
    if (idx > 0) { keep[idx] = 1; stack.push([s, idx], [idx, e]); }
  }
  const out = [];
  for (let i = 0; i < n; i++) if (keep[i]) out.push(c[i * 2], c[i * 2 + 1]);
  return out.length >= 6 ? Float64Array.from(out) : c;
}

function inside(c, x, y) {
  let hit = false;
  for (let i = 0, n = c.length, j = n - 2; i < n; j = i, i += 2) {
    const xi = c[i], yi = c[i + 1], xj = c[j], yj = c[j + 1];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

/** Turn outlines into shapes: even nesting depth → solid outline, odd → hole in its parent. */
export function nest(contours) {
  const items = contours.map((c) => ({ c, area: Math.abs(signedArea(c)), parent: null, depth: 0, holes: [] }))
    .sort((a, b) => b.area - a.area);
  for (let k = 0; k < items.length; k++) {
    const it = items[k];
    // Test a point midway along the first edge: it can't sit on a neighbouring outline's vertex.
    const x = (it.c[0] + it.c[2]) / 2, y = (it.c[1] + it.c[3]) / 2;
    for (let j = k - 1; j >= 0; j--) {
      if (items[j].area > it.area && inside(items[j].c, x, y)) { it.parent = items[j]; it.depth = items[j].depth + 1; break; }
    }
  }
  const shapes = [];
  for (const it of items) {
    if (it.depth % 2 === 0) shapes.push(it.shape = { outer: it.c, holes: [] });
  }
  for (const it of items) if (it.depth % 2 === 1 && it.parent?.shape) it.parent.shape.holes.push(it.c);
  return shapes;
}

/** Outlines of one mask: contours → simplified → specks dropped → nested into shapes. */
export function shapesFromMask(mask, w, h, { minArea = 0.00015, eps = 0.6, field = null } = {}) {
  const f = field || softField(mask, w, h);
  const min = minArea * w * h;
  const contours = marchingSquares(f, w, h, 0.5)
    .map((c) => simplifyClosed(c, eps))
    .filter((c) => Math.abs(signedArea(c)) >= min);
  return nest(contours);
}

/** Up to maxColors main colours of the logo pixels (k-means++, then near-duplicates merged). */
export function quantize(img, mask, { maxColors = 5, seed = 1 } = {}) {
  const { data } = img;
  const idx = [];
  for (let p = 0; p < mask.length; p++) if (mask[p]) idx.push(p);
  if (!idx.length) return { palette: [], labels: new Int8Array(mask.length).fill(-1) };
  let s = seed >>> 0;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const step = Math.max(1, Math.floor(idx.length / 20000));
  const sample = [];
  for (let i = 0; i < idx.length; i += step) { const q = idx[i] * 4; sample.push([data[q], data[q + 1], data[q + 2]]); }
  const d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
  const centers = [sample[Math.floor(rnd() * sample.length)]];
  while (centers.length < Math.min(maxColors, sample.length)) {
    const dist = sample.map((p) => Math.min(...centers.map((c) => d2(p, c))));
    const total = dist.reduce((a, b) => a + b, 0);
    if (total === 0) break;
    let r = rnd() * total, i = 0;
    while (r > dist[i]) r -= dist[i++];
    centers.push(sample[Math.min(i, sample.length - 1)]);
  }
  for (let iter = 0; iter < 12; iter++) {
    const sum = centers.map(() => [0, 0, 0, 0]);
    for (const p of sample) {
      let bi = 0, bd = Infinity;
      centers.forEach((c, k) => { const d = d2(p, c); if (d < bd) { bd = d; bi = k; } });
      const t = sum[bi]; t[0] += p[0]; t[1] += p[1]; t[2] += p[2]; t[3]++;
    }
    sum.forEach((t, k) => { if (t[3]) centers[k] = [t[0] / t[3], t[1] / t[3], t[2] / t[3]]; });
  }
  // Merge colours closer than ~40 (RGB distance), then drop colours under 1% of the logo.
  let palette = [];
  for (const c of centers) if (!palette.some((q) => d2(q, c) < 1600)) palette.push(c);
  const assign = (r, g, b) => { let bi = 0, bd = Infinity; palette.forEach((c, k) => { const d = (r - c[0]) ** 2 + (g - c[1]) ** 2 + (b - c[2]) ** 2; if (d < bd) { bd = d; bi = k; } }); return bi; };
  for (let round = 0; round < 2; round++) {
    const count = new Array(palette.length).fill(0);
    for (const p of idx) count[assign(data[p * 4], data[p * 4 + 1], data[p * 4 + 2])]++;
    const kept = palette.filter((_, k) => count[k] >= 0.01 * idx.length);
    if (kept.length === palette.length || !kept.length) break;
    palette = kept;
  }
  const labels = new Int8Array(mask.length).fill(-1);
  for (const p of idx) labels[p] = assign(data[p * 4], data[p * 4 + 1], data[p * 4 + 2]);
  return { palette: palette.map((c) => c.map(Math.round)), labels };
}

/**
 * Everything at once for a raster logo.
 * @returns {{width, height, background, silhouette: Shape[], layers: {color:number[], shapes: Shape[]}[]}}
 */
export function traceImage(img, { tolerance = 40, maxColors = 5, minArea = 0.00015 } = {}) {
  const { width: w, height: h } = img;
  const background = backgroundOf(img);
  const mask = logoMask(img, background, { tolerance });
  let field = null;
  if (background.mode === "alpha") {
    // Use the alpha channel itself: it carries the logo's own anti-aliasing.
    field = new Float32Array(w * h);
    for (let p = 0; p < w * h; p++) field[p] = img.data[p * 4 + 3] / 255;
  }
  const silhouette = shapesFromMask(mask, w, h, { minArea, field });
  const { palette, labels } = quantize(img, mask, { maxColors });
  const layers = palette.length > 1
    ? palette.map((color, k) => {
      const m = new Uint8Array(w * h);
      for (let p = 0; p < m.length; p++) m[p] = labels[p] === k ? 1 : 0;
      return { color, shapes: shapesFromMask(m, w, h, { minArea }) };
    }).filter((l) => l.shapes.length)
    : [{ color: palette[0] || [40, 40, 40], shapes: silhouette }];
  return { width: w, height: h, background, silhouette, layers };
}
