// The 3D side: logo outlines → extruded, bevelled mesh (or neon tubes) → lit, styled and animated
// with three.js (MIT), drawn on the visitor's own graphics chip.
import * as THREE from "../vendor/three.mjs";
import { pose, strokeWidth, TAU } from "./motion.js";

export { pose, strokeWidth };

export const STYLES = {
  chrome: { label: "Chrome", bg: ["#3a404c", "#090a0d"] },
  gold: { label: "Gold", bg: ["#4a3417", "#0c0805"] },
  marble: { label: "Marble", bg: ["#f6f3ee", "#d8d1c6"] },
  glass: { label: "Glass", bg: ["#ffd9ec", "#9fc0ff"] },
  neon: { label: "Neon", bg: ["#1a1430", "#05040a"] },
  plastic: { label: "Your colours", bg: ["#fffdf9", "#e8e1d6"] },
};
export const MOTIONS = { sway: "Sway", spin: "Spin", float: "Float", still: "Still" };
export const NEON_COLORS = ["#ff2bd6", "#22e4ff", "#ffe14a", "#7cff4f", "#ff5a36"];

const NEON_GAIN = 3.0;   // tubes are drawn brighter than white so the bloom picks them up

export class LogoScene {
  constructor(canvas) {
    const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true, powerPreference: "high-performance" });
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer = r;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(26, 1, 0.1, 100);
    this.pivot = new THREE.Group();
    this.scene.add(this.pivot);
    const pmrem = new THREE.PMREMGenerator(r);
    this.envSoft = pmrem.fromScene(new THREE.RoomEnvironment(), 0.03).texture;
    this.envStudio = pmrem.fromScene(studioScene(), 0.02).texture;
    pmrem.dispose();
    this.scene.environment = this.envSoft;
    this.key = new THREE.DirectionalLight(0xffffff, 1.6);
    this.key.position.set(2.5, 3.5, 5);
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(2048, 2048);
    this.key.shadow.radius = 6;
    this.key.shadow.bias = -0.0005;
    Object.assign(this.key.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 0.5, far: 20 });
    this.scene.add(this.key);
    this.rim = new THREE.DirectionalLight(0xffffff, 0.9);
    this.rim.position.set(-4, 2, -3);
    this.scene.add(this.rim);
    // A backdrop plane (not scene.background) so glass has something real to refract.
    this.backdrop = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ toneMapped: false, depthWrite: false }));
    this.backdrop.renderOrder = -1;
    this.scene.add(this.backdrop);
    this.shadowCatcher = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShadowMaterial({ opacity: 0.22 }));
    this.shadowCatcher.receiveShadow = true;
    this.scene.add(this.shadowCatcher);
    this.style = "chrome";
    this.motion = "sway";
    this.opts = { depth: 0.5, bevel: 0.5, neonColor: NEON_COLORS[0], tint: "#cfe8ff", transparent: false };
    this.logo = null;
    this.aspect = 1;
    this.textures = {};
  }

  /** Logo outlines in pixel coordinates (from vectorize.traceImage). */
  setLogo(traced) {
    this.traced = traced;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const s of traced.silhouette) for (let i = 0; i < s.outer.length; i += 2) {
      x0 = Math.min(x0, s.outer[i]); x1 = Math.max(x1, s.outer[i]); y0 = Math.min(y0, s.outer[i + 1]); y1 = Math.max(y1, s.outer[i + 1]);
    }
    const scale = 2 / Math.max(x1 - x0, y1 - y0 || 1);
    this.norm = { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, scale, w: (x1 - x0) * scale, h: (y1 - y0) * scale };
    this.stroke = strokeWidth(traced.silhouette) * scale;
    this.rebuild();
  }

  toShapes(list) {
    const { cx, cy, scale } = this.norm;
    const pts = (c) => { const out = []; for (let i = 0; i < c.length; i += 2) out.push(new THREE.Vector2((c[i] - cx) * scale, -(c[i + 1] - cy) * scale)); return out; };
    return list.map((s) => {
      const shape = new THREE.Shape(pts(s.outer));
      for (const h of s.holes) shape.holes.push(new THREE.Path(pts(h)));
      return shape;
    });
  }

  extrude(shapes, depth) {
    const bevel = this.opts.bevel;
    // Keep the bevel inside the outline and well under half the typical stroke, so thin
    // lettering doesn't fold over itself.
    const size = bevel <= 0 ? 0 : Math.min(0.035, Math.max(0.002, this.stroke * 0.22)) * Math.min(1.6, bevel * 2);
    const geo = new THREE.ExtrudeGeometry(shapes, {
      depth, steps: 1, curveSegments: 4,
      bevelEnabled: size > 0, bevelThickness: size * 1.1, bevelSize: size, bevelOffset: -size, bevelSegments: 5,
    });
    geo.translate(0, 0, -depth / 2);
    return THREE.toCreasedNormals(geo, 0.6);
  }

  rebuild() {
    if (!this.traced) return;
    for (const c of [...this.pivot.children]) { this.pivot.remove(c); c.geometry?.dispose(); }
    this.neonMesh = null;
    const depth = 0.06 + this.opts.depth * 0.5;
    if (this.style === "neon") {
      const { cx, cy, scale } = this.norm;
      const radius = Math.max(0.006, Math.min(0.02, this.stroke * 0.12));
      const tube = (c) => {
        const pts = [];
        for (let i = 0; i < c.length; i += 2) pts.push(new THREE.Vector3((c[i] - cx) * scale, -(c[i + 1] - cy) * scale, 0));
        if (pts.length < 3) return null;
        const curve = new THREE.CatmullRomCurve3(pts, true, "centripetal");
        return new THREE.TubeGeometry(curve, Math.min(1600, Math.max(32, pts.length * 3)), radius, 8, true);
      };
      const tubes = [];
      for (const s of this.traced.silhouette) for (const c of [s.outer, ...s.holes]) { const g = tube(c); if (g) tubes.push(g); }
      const geo = THREE.mergeGeometries(tubes, false);
      tubes.forEach((g) => g.dispose());
      this.neonMesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ toneMapped: false }));
      this.pivot.add(this.neonMesh);
      // A dark acrylic plate behind the tubes, like a sign.
      const plate = new THREE.Mesh(this.extrude(this.toShapes(this.traced.silhouette), 0.03), new THREE.MeshPhysicalMaterial({ color: 0x0b0a12, roughness: 0.35, metalness: 0, clearcoat: 1, transparent: true, opacity: 0.55 }));
      plate.position.z = -radius * 2.5;
      this.pivot.add(plate);
    } else if (this.style === "plastic" && this.traced.layers.length > 1) {
      // Each colour is its own layer, a little thicker than the one below, so overlapping edges
      // never fight for the same surface.
      const layers = [...this.traced.layers].sort((a, b) => area(b.shapes) - area(a.shapes));
      layers.forEach((layer, k) => {
        const mesh = new THREE.Mesh(this.extrude(this.toShapes(layer.shapes), depth + k * 0.02), plasticMaterial(layer.color));
        mesh.castShadow = true;
        this.pivot.add(mesh);
      });
    } else {
      const mesh = new THREE.Mesh(this.extrude(this.toShapes(this.traced.silhouette), depth));
      mesh.castShadow = true;
      this.pivot.add(mesh);
    }
    this.applyStyle();
  }

  setStyle(style) {
    const rebuildNeeded = (style === "neon") !== (this.style === "neon") || style === "plastic" || this.style === "plastic";
    this.style = style;
    if (rebuildNeeded) this.rebuild(); else this.applyStyle();
  }

  setOptions(o) {
    const geo = ("depth" in o && o.depth !== this.opts.depth) || ("bevel" in o && o.bevel !== this.opts.bevel);
    Object.assign(this.opts, o);
    if (geo) this.rebuild(); else this.applyStyle();
  }

  applyStyle() {
    const s = this.style, scene = this.scene;
    scene.environmentRotation = new THREE.Euler();
    scene.environment = s === "chrome" || s === "gold" ? this.envStudio : this.envSoft;
    this.key.intensity = 1.6; this.rim.intensity = 0.9;
    scene.environmentIntensity = 1;
    let mat = null;
    if (s === "chrome") { mat = new THREE.MeshPhysicalMaterial({ color: 0xf6f8fc, metalness: 1, roughness: 0.05 }); scene.environmentIntensity = 1.1; this.key.intensity = 1.2; }
    if (s === "gold") { mat = new THREE.MeshPhysicalMaterial({ color: 0xf2c15a, metalness: 1, roughness: 0.16 }); scene.environmentIntensity = 1.15; this.key.intensity = 1.6; }
    if (s === "marble") { mat = new THREE.MeshPhysicalMaterial({ map: this.marble(), roughness: 0.18, metalness: 0, clearcoat: 0.9, clearcoatRoughness: 0.08 }); scene.environmentIntensity = 0.8; this.key.intensity = 1.8; }
    if (s === "glass") {
      mat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(this.opts.tint), metalness: 0, roughness: 0.03, transmission: 1, thickness: 0.6, ior: 1.5, dispersion: 0.25, clearcoat: 1, attenuationColor: new THREE.Color(this.opts.tint), attenuationDistance: 2.5 });
      scene.environmentIntensity = 1.1;
    }
    if (s === "plastic" && this.traced?.layers.length <= 1) mat = plasticMaterial(this.traced?.layers[0]?.color || [60, 70, 200]);
    for (const m of this.pivot.children) {
      if (m === this.neonMesh) continue;
      if (mat && s !== "neon") { m.material?.dispose?.(); m.material = mat; }
      m.castShadow = s !== "neon" && s !== "glass";
    }
    if (s === "neon") { this.neonMesh.material.color.set(this.opts.neonColor).multiplyScalar(NEON_GAIN); scene.environmentIntensity = 0.25; this.key.intensity = 0.2; this.rim.intensity = 0.1; }
    this.shadowCatcher.visible = !this.opts.transparent && s !== "neon";
    this.backdrop.visible = !this.opts.transparent;
    this.backdrop.material.map?.dispose();
    this.backdrop.material.map = s === "glass" ? glassBackdrop(STYLES.glass.bg) : s === "neon" ? neonWall(STYLES.neon.bg) : gradient(STYLES[s].bg);
    this.backdrop.material.needsUpdate = true;
    this.composer = null;
    this.frame();
  }

  /** Size the drawing buffer and frame the logo: about 62% of the shorter side, with room to turn. */
  setSize(w, h, pixelRatio = 1) {
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(w, h, false);
    this.aspect = w / h;
    this.composer = null;
    this.frame();
  }

  frame() {
    const cam = this.camera, a = this.aspect;
    cam.aspect = a;
    const n = this.norm || { w: 2, h: 2 };
    const tan = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    const fill = 0.62;
    const dist = Math.max(n.h / (2 * tan * fill), n.w / (2 * tan * fill * a));
    cam.position.set(0, 0, dist);
    cam.near = dist / 20; cam.far = dist + 20;
    cam.updateProjectionMatrix();
    // Backdrop well behind the logo, large enough to fill any frame shape.
    const back = 2.2;
    const hgt = 2 * (dist + back) * tan * 1.15;
    this.backdrop.position.set(0, 0, -back);
    this.backdrop.scale.set(hgt * Math.max(a, 1), hgt * Math.max(1, 1 / a) , 1);
    this.shadowCatcher.position.set(0, 0, -back + 0.01);
    this.shadowCatcher.scale.copy(this.backdrop.scale);
  }

  /** Draw the loop at time t of T seconds. */
  render(t, T) {
    const p = pose(this.motion, t, T);
    this.pivot.rotation.set(p.rx, p.ry, p.rz);
    this.pivot.position.y = p.y;
    if (this.style === "chrome" || this.style === "gold") this.scene.environmentRotation.set(0, p.env, 0);
    const r = this.renderer;
    r.setClearColor(0x000000, this.opts.transparent ? 0 : 1);
    if (this.style === "neon") {
      const hum = 1 + 0.04 * Math.sin(((t % T) / T) * TAU * 3);
      this.neonMesh.material.color.set(this.opts.neonColor).multiplyScalar(NEON_GAIN * hum);
      if (!this.composer) this.composer = makeComposer(r, this.scene, this.camera);
      this.composer.render();
    } else {
      r.render(this.scene, this.camera);
    }
    return r.domElement;
  }

  marble() {
    if (!this.textures.marble) {
      const t = marbleTexture();
      // Cap UVs are the logo's own x/y (−1…1). Scale and shift them into the middle of the
      // texture (0.1…0.9), so the logo never crosses the texture's edge and shows no seam.
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(0.4, 0.4);
      t.offset.set(0.5, 0.5);
      this.textures.marble = t;
    }
    return this.textures.marble;
  }

  /** The logo as a binary glTF file (materials included). */
  async exportGLB() {
    const exporter = new THREE.GLTFExporter();
    const group = this.pivot.clone();
    group.rotation.set(0, 0, 0); group.position.set(0, 0, 0);
    const buf = await exporter.parseAsync(group, { binary: true });
    return new Blob([buf], { type: "model/gltf-binary" });
  }

  /** The logo as a binary STL for 3D printing: 60 mm across, as solid as it's drawn. */
  exportSTL() {
    const group = this.pivot.clone();
    group.rotation.set(0, 0, 0); group.position.set(0, 0, 0);
    group.scale.setScalar(30);
    group.updateMatrixWorld(true);
    const data = new THREE.STLExporter().parse(group, { binary: true });
    return new Blob([data], { type: "model/stl" });
  }

  dispose() {
    this.renderer.dispose();
  }
}

function area(shapes) {
  let a = 0;
  for (const s of shapes) for (let i = 0, c = s.outer, n = c.length; i < n; i += 2) { const j = (i + 2) % n; a += c[i] * c[j + 1] - c[j] * c[i + 1]; }
  return Math.abs(a / 2);
}

function plasticMaterial(rgb) {
  const color = new THREE.Color().setRGB(rgb[0] / 255, rgb[1] / 255, rgb[2] / 255, THREE.SRGBColorSpace);
  return new THREE.MeshPhysicalMaterial({ color, roughness: 0.32, metalness: 0, clearcoat: 0.7, clearcoatRoughness: 0.12, sheen: 0.2 });
}

// A dark studio with softbox strips: what makes chrome and gold read as polished metal.
function studioScene() {
  const sc = new THREE.Scene();
  const room = new THREE.Mesh(new THREE.BoxGeometry(20, 12, 20), new THREE.MeshBasicMaterial({ color: 0x0c0d11, side: THREE.BackSide }));
  sc.add(room);
  const panel = (w, h, x, y, z, ry, rx, c, k) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.rotation.set(rx, ry, 0);
    sc.add(m);
  };
  panel(9, 2.2, 0, 5.8, 0, 0, Math.PI / 2, 0xffffff, 6);        // top softbox
  panel(1.2, 8, -9.5, 0.5, 1, Math.PI / 2, 0, 0xffffff, 8);      // left strip
  panel(1.2, 8, 9.5, 0.5, -1, -Math.PI / 2, 0, 0xfff4e8, 6);     // right strip, warm
  panel(14, 1.2, 0, -2.5, -9.5, 0, 0, 0xdfe8ff, 3);             // low back strip, cool
  // Behind the camera: a tall gradient wall, so flat faces mirror light at the top fading to dark.
  const grad = document.createElement("canvas");
  grad.width = 4; grad.height = 256;
  const gg = grad.getContext("2d"), lg = gg.createLinearGradient(0, 0, 0, 256);
  lg.addColorStop(0, "#ffffff"); lg.addColorStop(0.45, "#9aa3b5"); lg.addColorStop(0.7, "#2a2e38"); lg.addColorStop(1, "#08090c");
  gg.fillStyle = lg; gg.fillRect(0, 0, 4, 256);
  const tex = new THREE.CanvasTexture(grad);
  tex.colorSpace = THREE.SRGBColorSpace;
  const front = new THREE.Mesh(new THREE.PlaneGeometry(16, 11), new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(1.6, 1.6, 1.6) }));
  front.position.set(0, 0.3, 9.6); front.rotation.y = Math.PI;
  sc.add(front);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.MeshBasicMaterial({ color: 0x2a2c33 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -5.9;
  sc.add(floor);
  return sc;
}

function makeComposer(renderer, scene, camera) {
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const target = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 });
  const c = new THREE.EffectComposer(renderer, target);
  c.setPixelRatio(1);
  c.setSize(size.x, size.y);
  c.addPass(new THREE.RenderPass(scene, camera));
  c.addPass(new THREE.UnrealBloomPass(new THREE.Vector2(size.x, size.y), 1.05, 0.32, 0.8));
  c.addPass(new THREE.OutputPass());
  return c;
}

function canvasTexture(w, h, draw) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function gradient([inner, outer]) {
  return canvasTexture(512, 512, (g, w, h) => {
    const r = g.createRadialGradient(w / 2, h * 0.45, 0, w / 2, h / 2, w * 0.75);
    r.addColorStop(0, inner); r.addColorStop(1, outer);
    g.fillStyle = r; g.fillRect(0, 0, w, h);
  });
}

function glassBackdrop([a, b]) {
  return canvasTexture(1024, 1024, (g, w, h) => {
    const lin = g.createLinearGradient(0, 0, w, h);
    lin.addColorStop(0, a); lin.addColorStop(1, b);
    g.fillStyle = lin; g.fillRect(0, 0, w, h);
    // Soft colour blobs give the glass something to bend.
    for (const [x, y, r, col] of [[0.25, 0.3, 0.28, "#ff8fc7"], [0.75, 0.35, 0.25, "#7fe0ff"], [0.5, 0.75, 0.3, "#ffe08a"], [0.2, 0.8, 0.18, "#b49bff"]]) {
      const rg = g.createRadialGradient(x * w, y * h, 0, x * w, y * h, r * w);
      rg.addColorStop(0, col); rg.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = rg; g.fillRect(0, 0, w, h);
    }
    // Thin stripes show refraction clearly.
    g.globalAlpha = 0.18; g.fillStyle = "#ffffff";
    for (let i = 0; i < 24; i++) g.fillRect(0, (i + 0.5) * h / 24, w, 3);
  });
}

function neonWall([inner, outer]) {
  return canvasTexture(1024, 1024, (g, w, h) => {
    const r = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w * 0.7);
    r.addColorStop(0, inner); r.addColorStop(1, outer);
    g.fillStyle = r; g.fillRect(0, 0, w, h);
    // Faint brick courses.
    g.strokeStyle = "rgba(255,255,255,0.035)"; g.lineWidth = 3;
    const bh = h / 22, bw = bh * 2.4;
    for (let row = 0; row < 23; row++) {
      g.beginPath(); g.moveTo(0, row * bh); g.lineTo(w, row * bh); g.stroke();
      for (let x = (row % 2) * bw / 2; x < w; x += bw) { g.beginPath(); g.moveTo(x, row * bh); g.lineTo(x, row * bh + bh); g.stroke(); }
    }
  });
}

// White marble: layered value noise bent into veins.
function marbleTexture() {
  const S = 512;
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const G = 32, grid = new Float32Array((G + 1) * (G + 1)).map(() => rnd());
  const noise = (x, y) => {
    const xi = Math.floor(x) % G, yi = Math.floor(y) % G, xf = x - Math.floor(x), yf = y - Math.floor(y);
    const v = (i, j) => grid[((yi + j) % G) * (G + 1) + ((xi + i) % G)];
    const sx = xf * xf * (3 - 2 * xf), sy = yf * yf * (3 - 2 * yf);
    return (v(0, 0) * (1 - sx) + v(1, 0) * sx) * (1 - sy) + (v(0, 1) * (1 - sx) + v(1, 1) * sx) * sy;
  };
  const fbm = (x, y) => { let s = 0, a = 0.5, f = 1; for (let o = 0; o < 5; o++) { s += a * noise(x * f, y * f); a *= 0.5; f *= 2; } return s; };
  return canvasTexture(S, S, (g) => {
    const img = g.createImageData(S, S);
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const u = (x / S) * 7, v = (y / S) * 7;
        const turb = fbm(u, v);
        const vein = Math.abs(Math.sin((u * 0.9 + v * 0.45) * 1.3 + turb * 8));
        const fine = Math.pow(1 - Math.abs(Math.sin((u * 2.3 - v) * 1.9 + turb * 12)), 40) * 0.55;
        const wisp = Math.pow(1 - Math.abs(Math.sin((u * 0.4 - v * 1.2) * 2.1 + turb * 6)), 6) * 0.12;
        const dark = Math.min(1, Math.pow(1 - vein, 14) * 0.9 + fine + wisp);
        const base = 246 - fbm(u * 2, v * 2) * 14;
        const i = (y * S + x) * 4;
        // Veins run from soft grey to a warm grey-gold at their darkest.
        img.data[i] = base - dark * 105; img.data[i + 1] = base - dark * 110; img.data[i + 2] = base - dark * 122; img.data[i + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
  });
}
