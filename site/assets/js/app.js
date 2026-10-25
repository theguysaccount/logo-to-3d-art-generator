// Logo Sculptor: the tool. A logo file in; a 3D render, a seamless video loop, a PNG and 3D
// files out. Everything runs in this tab: the logo is read from disk and never sent anywhere.
import { traceImage } from "./vectorize.js";
import { track } from "./track.js";

const root = document.getElementById("tool");
const $ = (s) => root.querySelector(s);
const SITE = document.documentElement.dataset;
const SAMPLES = [
  { file: "bolt.svg", name: "Bolt", style: "chrome" },
  { file: "peak.svg", name: "Peak", style: "plastic" },
  { file: "orbit.svg", name: "Orbit", style: "glass" },
  { file: "leaf.svg", name: "Leaf", style: "marble" },
  { file: "monogram.svg", name: "Monogram", style: "gold" },
  { file: "star.png", name: "Star (PNG)", style: "neon" },
];
const SAMPLE_BASE = new URL("../samples/", import.meta.url);
const TRACE_SIZE = 1400;   // longest side the logo is traced at
const SHAPES = { "1:1": [1080, 1080], "9:16": [1080, 1920], "16:9": [1920, 1080] };

let THREE_MOD = null, scene = null, raf = 0, visible = true, started = performance.now();
const state = { style: root.dataset.style || "chrome", logoName: "logo", rights: false, busy: false, result: null };

// ---------- capability check ----------
const canWebGL2 = (() => { try { return !!document.createElement("canvas").getContext("webgl2"); } catch { return false; } })();
if (!canWebGL2) {
  $("#unsupported").hidden = false;
  $("#unsupported").textContent = "This browser can't draw 3D graphics (it needs WebGL 2). Try a recent Chrome, Edge, Firefox or Safari.";
}

// ---------- intake ----------
const fileInput = $("#file");
$("#pick").addEventListener("click", () => fileInput.click());
for (const b of document.querySelectorAll("[data-pick]")) b.addEventListener("click", () => fileInput.click());
$("#change").addEventListener("click", () => fileInput.click());
$("#sample").addEventListener("click", () => loadSample(SAMPLES.find((s) => s.style === state.style) || SAMPLES[0]));
for (const b of document.querySelectorAll("[data-sample]")) b.addEventListener("click", () => loadSample(SAMPLES.find((s) => s.style === state.style) || SAMPLES[0]));
fileInput.addEventListener("change", () => { const f = fileInput.files[0]; fileInput.value = ""; if (f) addFile(f); });
const drop = $("#drop");
for (const ev of ["dragenter", "dragover"]) drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add("over"); });
for (const ev of ["dragleave", "drop"]) drop.addEventListener(ev, () => drop.classList.remove("over"));
drop.addEventListener("drop", (e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) addFile(f); });
root.addEventListener("dragover", (e) => { if (scene) e.preventDefault(); });
root.addEventListener("drop", (e) => { if (!scene || e.defaultPrevented) return; e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) addFile(f); });

const isLogo = (f) => /^image\/(png|jpeg|webp|svg\+xml)$/.test(f.type) || /\.(png|jpe?g|webp|svg)$/i.test(f.name);

async function addFile(file) {
  if (!isLogo(file)) { say("That doesn't look like a logo file. Use PNG, SVG, JPG or WebP."); show("studio"); return; }
  if (file.size > 20 * 1024 * 1024) { say("That file is over 20 MB. Logos are usually much smaller: try a PNG or SVG export."); show("studio"); return; }
  if (!state.rights && !(await askRights())) return;
  track("logo_added");
  await loadLogo(file, file.name.replace(/\.[a-z0-9]+$/i, ""));
}

function askRights() {
  const dlg = $("#rights"), box = $("#rights-ok"), go = $("#rights-go");
  box.checked = false; go.disabled = true;
  box.onchange = () => { go.disabled = !box.checked; };
  dlg.showModal();
  return new Promise((resolve) => dlg.addEventListener("close", () => { state.rights = dlg.returnValue === "ok" && box.checked; resolve(state.rights); }, { once: true }));
}

async function loadSample(sample) {
  track("sample_start");
  const res = await fetch(new URL(sample.file, SAMPLE_BASE));
  const blob = await res.blob();
  setStyle(sample.style);
  await loadLogo(new File([blob], sample.file, { type: blob.type }), sample.name.toLowerCase().replace(/\W+/g, "-"));
}

async function loadLogo(file, name) {
  if (state.busy) return;
  state.busy = true;
  show("studio");
  say("Reading the logo…");
  try {
    const img = await decode(file);
    const data = rasterize(img, /svg/i.test(file.type) || /\.svg$/i.test(file.name));
    img.release();
    say("Tracing the outline…");
    await new Promise((r) => setTimeout(r, 0));
    const traced = traceImage(data);
    if (!traced.silhouette.length) throw new Error("No logo shape found. Try a PNG with a transparent background, or an SVG.");
    await ensureScene();
    scene.setLogo(traced);
    scene.setStyle(state.style);
    state.logoName = name || "logo";
    state.traced = traced;
    const parts = traced.silhouette.length, colours = traced.layers.length;
    say(`Traced ${parts} shape${parts === 1 ? "" : "s"} in ${colours} colour${colours === 1 ? "" : "s"}. Pick a style, then make the video.`);
    root.dataset.ready = "1";
    loop();
  } catch (e) {
    say(errorText(e));
  } finally {
    state.busy = false;
  }
}

function decode(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { img.release = () => URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("This file couldn't be opened as an image.")); };
    img.src = url;
  });
}

/** Draw the logo at a size good for tracing: up to 1400 px on the long side (SVGs always at 1400). */
function rasterize(img, isSvg) {
  let w = img.naturalWidth || 1024, h = img.naturalHeight || 1024;
  const k = isSvg ? TRACE_SIZE / Math.max(w, h) : Math.min(TRACE_SIZE / Math.max(w, h), Math.max(1, 700 / Math.max(w, h)));
  w = Math.max(16, Math.round(w * k)); h = Math.max(16, Math.round(h * k));
  // A margin so logos that touch the edge still trace as closed shapes.
  const pad = Math.round(Math.max(w, h) * 0.03);
  const c = document.createElement("canvas");
  c.width = w + pad * 2; c.height = h + pad * 2;
  const g = c.getContext("2d", { willReadFrequently: true });
  g.imageSmoothingQuality = "high";
  g.drawImage(img, pad, pad, w, h);
  const data = g.getImageData(0, 0, c.width, c.height);
  // An opaque image gets its border colour extended into the margin, so the background stays one colour.
  if (!hasTransparency(data)) {
    const corner = g.getImageData(pad, pad, 1, 1).data;
    g.fillStyle = `rgb(${corner[0]},${corner[1]},${corner[2]})`;
    g.fillRect(0, 0, c.width, pad); g.fillRect(0, c.height - pad, c.width, pad);
    g.fillRect(0, 0, pad, c.height); g.fillRect(c.width - pad, 0, pad, c.height);
    return g.getImageData(0, 0, c.width, c.height);
  }
  return data;
}

function hasTransparency(d) {
  let n = 0;
  for (let i = 3; i < d.data.length; i += 16) if (d.data[i] < 250) n++;
  return n > d.data.length / 16 * 0.02;
}

// ---------- scene ----------
async function ensureScene() {
  if (scene) return;
  THREE_MOD = await import("./scene.js");
  scene = new THREE_MOD.LogoScene($("#view"));
  buildStyleCards();
  buildNeonSwatches();
  readControls();
  resize();
  new ResizeObserver(resize).observe($("#viewport"));
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) loop(); }).observe($("#viewport"));
  document.addEventListener("visibilitychange", () => { if (!document.hidden) loop(); });
}

function resize() {
  if (!scene || state.exporting) return;
  const vp = $("#viewport"), r = vp.getBoundingClientRect();
  scene.setSize(Math.max(64, Math.round(r.width)), Math.max(64, Math.round(r.height)), Math.min(2, devicePixelRatio || 1));
}

function loop() {
  if (raf || !scene || !scene.traced) return;
  const tick = () => {
    raf = 0;
    if (!visible || document.hidden || state.exporting) return;
    scene.render(((performance.now() - started) / 1000) % seconds(), seconds());
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
}

function buildStyleCards() {
  const box = $("#styles");
  box.replaceChildren(...Object.entries(THREE_MOD.STYLES).map(([key, s]) => {
    const l = document.createElement("label");
    l.className = "style-card";
    l.innerHTML = `<input type="radio" name="style" value="${key}"><span class="swatch sw-${key}" aria-hidden="true"></span><span>${s.label}</span>`;
    return l;
  }));
  box.querySelector(`input[value="${state.style}"]`).checked = true;
  box.addEventListener("change", (e) => { if (e.target.name === "style") { setStyle(e.target.value); track(`style_${e.target.value}`); } });
}

function buildNeonSwatches() {
  const box = $("#neon-colors");
  box.replaceChildren(...THREE_MOD.NEON_COLORS.map((c, i) => {
    const l = document.createElement("label");
    l.className = "neon-swatch";
    l.innerHTML = `<input type="radio" name="neon" value="${c}"${i === 0 ? " checked" : ""} aria-label="Neon colour ${c}"><span></span>`;
    l.querySelector("span").style.setProperty("--c", c);   // CSSOM, not an inline style attribute (CSP)
    return l;
  }));
}

function setStyle(style) {
  state.style = style;
  const r = root.querySelector(`#styles input[value="${style}"]`);
  if (r) r.checked = true;
  $("#neon-row").hidden = style !== "neon";
  $("#tint-row").hidden = style !== "glass";
  const transparent = $("#controls").elements.transparent;
  transparent.disabled = style === "neon";
  if (style === "neon") transparent.checked = false;
  if (scene) { scene.setStyle(style); readControls(); }
}

const controls = $("#controls");
controls.addEventListener("input", readControls);
controls.addEventListener("change", readControls);

function readControls() {
  if (!scene) return;
  const el = controls.elements;
  scene.motion = el.motion.value;
  scene.setOptions({
    depth: Number(el.depth.value), bevel: Number(el.bevel.value), tint: el.tint.value,
    neonColor: el.neon?.value || THREE_MOD.NEON_COLORS[0], transparent: el.transparent.checked && state.style !== "neon",
  });
  const [w, h] = SHAPES[el.shape.value];
  $("#viewport").style.aspectRatio = `${w} / ${h}`;
  resize();
}

const seconds = () => Number(controls.elements.seconds.value) || 5;

// ---------- exports ----------
$("#make-video").addEventListener("click", makeVideo);
$("#png").addEventListener("click", () => exportStill());
$("#glb").addEventListener("click", async () => { if (!scene) return; save(await scene.exportGLB(), `${state.logoName}-3d.glb`); track("glb_downloaded"); });
$("#stl").addEventListener("click", () => { if (!scene) return; save(scene.exportSTL(), `${state.logoName}-60mm.stl`); track("stl_downloaded"); });

function outputSize() {
  const [w, h] = SHAPES[controls.elements.shape.value];
  const k = Number(controls.elements.quality.value) / 1080;
  return [Math.round((w * k) / 2) * 2, Math.round((h * k) / 2) * 2];
}

/** Render frames at export size, add the optional mark, and hand each frame to the encoder. */
async function makeVideo() {
  if (!scene || state.exporting) return;
  const [W, H] = outputSize();
  const fps = 30, T = seconds(), frames = Math.round(T * fps);
  state.exporting = true;
  $("#render-box").hidden = false;
  $("#result").hidden = true;
  setButtons(true);
  track("render_start");
  const t0 = performance.now();
  try {
    const { encodeVideo } = await import("./encoder.js");
    scene.setSize(W, H, 1);
    const out = document.createElement("canvas");
    out.width = W; out.height = H;
    const g = out.getContext("2d");
    const result = await encodeVideo({
      width: W, height: H, fps, frames,
      drawFrame: async (f) => {
        const src = scene.render(f / fps, T);
        g.clearRect(0, 0, W, H);
        g.drawImage(src, 0, 0, W, H);
        if (controls.elements.watermark.checked) mark(g, W, H);
        return out;
      },
      onProgress: (x) => { $("#render-status").textContent = `Rendering the loop… ${Math.round(x * 100)}%`; $("#render-bar").style.width = `${Math.round(x * 100)}%`; },
    });
    state.result = { ...result, W, H, T, ms: Math.round(performance.now() - t0) };
    showResult();
    track("video_made");
  } catch (e) {
    $("#render-status").textContent = "Something went wrong: " + errorText(e);
    track("render_failed");
    console.error(e);
  } finally {
    state.exporting = false;
    setButtons(false);
    resize();
    loop();
  }
}

function exportStill() {
  if (!scene || state.exporting) return;
  state.exporting = true;
  const [w, h] = SHAPES[controls.elements.shape.value];
  const k = 2048 / Math.max(w, h);
  const W = Math.round(w * k), H = Math.round(h * k);
  try {
    scene.setSize(W, H, 1);
    const src = scene.render(((performance.now() - started) / 1000) % seconds(), seconds());
    const out = document.createElement("canvas");
    out.width = W; out.height = H;
    const g = out.getContext("2d");
    g.drawImage(src, 0, 0);
    if (controls.elements.watermark.checked) mark(g, W, H);
    out.toBlob((b) => { save(b, `${state.logoName}-${state.style}.png`); }, "image/png");
    track("png_downloaded");
  } finally {
    state.exporting = false;
    resize();
    loop();
  }
}

function mark(g, W, H) {
  const u = Math.min(W, H) / 1080, px = Math.round(24 * u);
  g.save();
  g.font = `700 ${px}px system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif`;
  g.textAlign = "right"; g.textBaseline = "alphabetic";
  g.globalAlpha = 0.72;
  g.shadowColor = "rgba(0,0,0,0.55)"; g.shadowBlur = px * 0.4;
  g.fillStyle = "#fff";
  g.fillText(`made with ${SITE.name || "Logo Sculptor"}`, W - 30 * u, H - 30 * u);
  g.restore();
}

function showResult() {
  const r = state.result;
  if (r.url) URL.revokeObjectURL(r.url);
  r.url = URL.createObjectURL(r.blob);
  r.filename = `${state.logoName}-${state.style}-loop.${r.ext}`;
  $("#render-box").hidden = true;
  $("#result").hidden = false;
  const v = $("#video");
  v.src = r.url;
  v.style.aspectRatio = `${r.W} / ${r.H}`;
  $("#download").href = r.url;
  $("#download").download = r.filename;
  $("#result-meta").textContent = `${r.T} s loop · ${r.W}×${r.H} ${r.ext.toUpperCase()} · ${(r.blob.size / 1048576).toFixed(1)} MB · rendered in ${(r.ms / 1000).toFixed(1)} s on this device`;
  const file = new File([r.blob], r.filename, { type: r.mime });
  $("#share").hidden = !(navigator.canShare && navigator.canShare({ files: [file] }));
  root.dataset.done = "1";
  v.play().catch(() => {});
  $("#result").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "nearest" });
}

$("#download").addEventListener("click", () => track("video_downloaded"));
$("#share").addEventListener("click", async () => {
  const r = state.result;
  if (!r) return;
  try { await navigator.share({ files: [new File([r.blob], r.filename, { type: r.mime })] }); track("video_shared"); } catch { /* closed */ }
});
$("#copy-link").addEventListener("click", async () => {
  const url = document.querySelector('link[rel="canonical"]')?.href || location.href;
  try { await navigator.clipboard.writeText(url); $("#copy-link").textContent = "Link copied"; } catch { prompt("Copy this link:", url); }
  track("link_copied");
});

function save(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}

// ---------- samples strip ----------
function buildSamples() {
  $("#samples").replaceChildren(...SAMPLES.map((s) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "sample";
    b.title = `${s.name} in ${s.style}`;
    b.innerHTML = `<img src="${new URL(s.file, SAMPLE_BASE)}" alt="" width="44" height="44"><span>${s.name}</span>`;
    b.addEventListener("click", () => loadSample(s));
    return b;
  }));
}

// ---------- helpers ----------
function show(stage) {
  for (const el of root.querySelectorAll("[data-stage]")) if (el !== root) el.hidden = el.dataset.stage !== stage;
  root.dataset.stage = stage;
}
function say(t) { $("#status").textContent = t; }
function setButtons(disabled) { for (const id of ["#make-video", "#png", "#glb", "#stl", "#change"]) $(id).disabled = disabled; }
function errorText(e) { return (e && e.message) || String(e); }

buildSamples();
setStyle(state.style);
root.dataset.init = "1";
