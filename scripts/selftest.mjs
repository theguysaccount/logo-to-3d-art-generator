// End-to-end self-test in headless Chrome: the real tool, on the real pages.
//   node scripts/selftest.mjs                      # serves dist/ locally under /logo-to-3d-art-generator/
//   node scripts/selftest.mjs --url https://theguysaccount.github.io/logo-to-3d-art-generator/
//   options: --report <file.json>   --only pages|styles|exports|upload
// Checks: every page loads with its SEO tags, CSP and no console errors; each of the six styles
// renders the sample logo (pixels differ from the bare background); a video loop exports at the
// right size and length; PNG, GLB and STL download and are valid (the STL is a closed solid, 60 mm
// long); an uploaded PNG asks for rights confirmation and traces; nothing is requested off-site.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";
import { serve } from "./serve.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const opt = (k, d = "") => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const CHROME = process.env.CHROME || [
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium-browser", "/usr/bin/chromium",
].find((p) => fs.existsSync(p));
const only = opt("--only");
const report = { started: new Date().toISOString(), checks: [], ok: true };
const check = (name, pass, detail = "") => {
  report.checks.push({ name, pass: !!pass, detail: String(detail) });
  if (!pass) report.ok = false;
  console.log(`${pass ? "ok  " : "FAIL"} ${name}${detail !== "" ? ` (${detail})` : ""}`);
};

let server = null;
let base = opt("--url");
if (!base) {
  server = await serve(path.join(ROOT, "dist"), 0, "/logo-to-3d-art-generator");
  base = `http://127.0.0.1:${server.address().port}/logo-to-3d-art-generator/`;
}
if (!base.endsWith("/")) base += "/";
const origin = new URL(base).origin;
console.log(`self-test against ${base} with ${CHROME}`);

const browser = await puppeteer.launch({
  executablePath: CHROME, headless: true,
  args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--autoplay-policy=no-user-gesture-required", ...(process.env.CI ? ["--no-sandbox"] : [])],
});
const downloads = fs.mkdtempSync(path.join(os.tmpdir(), "logo-dl-"));

async function open(url, { mobile = false } = {}) {
  const page = await browser.newPage();
  const errors = [], offsite = [];
  page.on("console", (m) => { if (m.type() === "error" && !/favicon/.test(m.text())) errors.push(m.text().slice(0, 300)); });
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 300)));
  page.on("request", (r) => { const u = r.url(); if (!u.startsWith(origin) && !u.startsWith("blob:") && !u.startsWith("data:")) offsite.push(u); });
  if (mobile) await page.emulate({ viewport: { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36" });
  else await page.setViewport({ width: 1280, height: 900 });
  const cdp = await page.createCDPSession();
  await cdp.send("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: downloads });
  const res = await page.goto(url, { waitUntil: "load", timeout: 60000 });
  return { page, errors, offsite, status: res?.status() };
}

async function waitForFile(prefixOrExt, timeout = 60000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    const f = fs.readdirSync(downloads).find((n) => n.endsWith(prefixOrExt) && !n.endsWith(".crdownload"));
    if (f) { await new Promise((r) => setTimeout(r, 300)); return path.join(downloads, f); }
    await new Promise((r) => setTimeout(r, 250));
  }
  return null;
}

// How much the logo area differs from the bare background: mean absolute difference between the
// centre of the canvas and its corners. A blank or failed render scores near zero.
const contrast = (page) => page.evaluate(() => {
  const c = document.getElementById("view");
  const g = document.createElement("canvas"); g.width = 64; g.height = 64;
  const x = g.getContext("2d"); x.drawImage(c, 0, 0, 64, 64);
  const d = x.getImageData(0, 0, 64, 64).data;
  const px = (i, j) => { const k = (j * 64 + i) * 4; return [d[k], d[k + 1], d[k + 2]]; };
  const corner = [px(2, 2), px(61, 2), px(2, 61), px(61, 61)].reduce((a, b) => a.map((v, i) => v + b[i] / 4), [0, 0, 0]);
  let s = 0, n = 0;
  for (let j = 16; j < 48; j++) for (let i = 16; i < 48; i++) { const p = px(i, j); s += Math.abs(p[0] - corner[0]) + Math.abs(p[1] - corner[1]) + Math.abs(p[2] - corner[2]); n++; }
  return s / n / 3;
});

async function setStyle(page, style) {
  await page.evaluate((st) => { const r = document.querySelector(`#styles input[value="${st}"]`); r.checked = true; r.dispatchEvent(new Event("change", { bubbles: true })); }, style);
  await new Promise((r) => setTimeout(r, 1500));
}

function stlStats(file) {
  const b = fs.readFileSync(file);
  const n = b.readUInt32LE(80);
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  const edges = new Map();
  const key = (o) => [0, 1, 2].map((k) => Math.round(b.readFloatLE(o + k * 4) * 1000)).join(",");
  for (let t = 0; t < n; t++) {
    const o = 84 + t * 50 + 12;
    const v = [key(o), key(o + 12), key(o + 24)];
    if (v[0] === v[1] || v[1] === v[2] || v[0] === v[2]) continue;   // degenerate sliver
    for (let k = 0; k < 9; k++) { const val = b.readFloatLE(o + k * 4); lo[k % 3] = Math.min(lo[k % 3], val); hi[k % 3] = Math.max(hi[k % 3], val); }
    for (const [a, c] of [[v[0], v[1]], [v[1], v[2]], [v[2], v[0]]]) { const e = a < c ? a + "|" + c : c + "|" + a; edges.set(e, (edges.get(e) || 0) + 1); }
  }
  let open = 0;
  for (const c of edges.values()) if (c !== 2) open++;
  return { triangles: n, size: hi.map((h, i) => h - lo[i]), openEdgeShare: open / Math.max(1, edges.size), bytes: b.length, expected: 84 + n * 50 };
}

try {
  if (!only || only === "pages") {
    for (const p of ["", "chrome-logo/", "gold-logo/", "marble-logo/", "glass-logo/", "neon-logo/", "logo-animation/", "svg-to-stl/", "privacy/", "guides/"]) {
      const { page, errors, offsite, status } = await open(base + p);
      const seo = await page.evaluate(() => ({
        title: document.title,
        canonical: document.querySelector("link[rel=canonical]")?.href || "",
        desc: document.querySelector("meta[name=description]")?.content || "",
        og: document.querySelector('meta[property="og:image"]')?.content || "",
        csp: document.querySelector('meta[http-equiv="Content-Security-Policy"]')?.content || "",
        h1: document.querySelector("h1")?.textContent || "",
        ld: [...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => { try { return JSON.parse(s.textContent)["@type"]; } catch { return "BAD"; } }),
      }));
      check(`page /${p}: loads`, status === 200, `HTTP ${status}`);
      check(`page /${p}: title, description, h1, canonical, og:image`, seo.title && seo.desc.length > 50 && seo.h1 && seo.canonical && seo.og, seo.title.slice(0, 60));
      check(`page /${p}: CSP allows only this site`, /connect-src 'self' blob:(;|$)/.test(seo.csp), seo.csp.match(/connect-src[^;]*/)?.[0]);
      check(`page /${p}: structured data parses`, !seo.ld.includes("BAD"), seo.ld.join(", "));
      check(`page /${p}: no console errors`, !errors.length, errors.join(" | "));
      check(`page /${p}: no off-site requests`, !offsite.length, offsite.join(" "));
      await page.close();
    }
    for (const f of ["sitemap.xml", "robots.txt", "feed.xml"]) {
      const r = await fetch(base + f);
      check(`/${f} is served`, r.ok, `HTTP ${r.status}`);
    }
  }

  if (!only || only === "styles" || only === "exports") {
    const { page, errors, offsite } = await open(base);
    await page.click("[data-sample]");
    await page.waitForFunction(() => document.getElementById("tool").dataset.ready === "1", { timeout: 120000, polling: 300 });
    check("sample: logo traced", /Traced \d+ shape/.test(await page.$eval("#status", (e) => e.textContent)), await page.$eval("#status", (e) => e.textContent));
    if (!only || only === "styles") {
      for (const style of ["chrome", "gold", "marble", "glass", "neon", "plastic"]) {
        await setStyle(page, style);
        const c = await contrast(page);
        check(`style ${style}: the logo renders`, c > 6, `centre differs from background by ${c.toFixed(1)}`);
      }
    }
    if (!only || only === "exports") {
      await setStyle(page, "chrome");
      await page.evaluate(() => {
        const f = document.getElementById("controls");
        f.elements.quality.value = "720"; f.elements.seconds.value = "3"; f.elements.shape.value = "9:16";
        f.dispatchEvent(new Event("change"));
        document.getElementById("make-video").click();
      });
      await page.waitForFunction(() => document.getElementById("tool").dataset.done === "1" || /went wrong/.test(document.getElementById("render-status").textContent), { timeout: 600000, polling: 500 });
      const failed = await page.$eval("#render-status", (e) => (/went wrong/.test(e.textContent) ? e.textContent : ""));
      check("video: loop rendered", !failed, failed || "done");
      if (!failed) {
        const v = await page.evaluate(async () => {
          const el = document.getElementById("video");
          if (el.readyState < 1) await new Promise((r) => el.addEventListener("loadedmetadata", r, { once: true }));
          const b = await (await fetch(document.getElementById("download").href)).blob();
          return { w: el.videoWidth, h: el.videoHeight, d: el.duration, size: b.size, type: b.type, meta: document.getElementById("result-meta").textContent };
        });
        check("video: 9:16 at 720p", v.w === 720 && v.h === 1280, `${v.w}x${v.h}`);
        check("video: 3-second loop", Math.abs(v.d - 3) < 0.15, `${v.d.toFixed(2)} s`);
        check("video: a real file", v.size > 50000 && /video\/(mp4|webm)/.test(v.type), `${v.type}, ${(v.size / 1e6).toFixed(2)} MB, ${v.meta}`);
      }
      await page.click("#png");
      const png = await waitForFile(".png");
      const pngBuf = png && fs.readFileSync(png);
      check("PNG: downloads a 2048-pixel image", pngBuf && pngBuf.readUInt32BE(16) === 1152 && pngBuf.readUInt32BE(20) === 2048, png ? `${pngBuf.readUInt32BE(16)}x${pngBuf.readUInt32BE(20)}` : "no file");
      await page.click("#glb");
      const glb = await waitForFile(".glb");
      const glbBuf = glb && fs.readFileSync(glb);
      check("GLB: valid glTF 2.0 binary with a mesh", glbBuf && glbBuf.toString("ascii", 0, 4) === "glTF" && glbBuf.readUInt32LE(4) === 2 && glbBuf.toString("utf8", 20, 20 + glbBuf.readUInt32LE(12)).includes('"meshes"'), glb ? `${glbBuf.length} bytes` : "no file");
      await page.click("#stl");
      const stl = await waitForFile(".stl");
      if (stl) {
        const s = stlStats(stl);
        check("STL: well-formed binary", s.bytes === s.expected && s.triangles > 100, `${s.triangles} triangles`);
        check("STL: 60 mm along the longest side", Math.abs(Math.max(s.size[0], s.size[1]) - 60) < 1.5, s.size.map((x) => x.toFixed(1)).join(" × ") + " mm");
        check("STL: closed solid (every edge shared by two faces)", s.openEdgeShare < 0.002, `${(s.openEdgeShare * 100).toFixed(3)}% open edges`);
      } else check("STL: downloads", false, "no file");
    }
    check("tool: no console errors", !errors.length, errors.join(" | "));
    check("tool: no off-site requests", !offsite.length, offsite.join(" "));
    await page.close();
  }

  if (!only || only === "upload") {
    const { page, errors, offsite } = await open(base, { mobile: true });
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "logo-up-"));
    const file = path.join(dir, "my-logo.png");
    fs.copyFileSync(path.join(ROOT, "site/assets/samples/star.png"), file);
    await (await page.$("#file")).uploadFile(file);
    await page.waitForSelector("#rights[open]", { timeout: 10000 });
    check("upload: rights dialog appears before anything is traced", !(await page.$eval("#tool", (t) => t.dataset.ready === "1")));
    check("upload: continue stays disabled until confirmed", await page.$eval("#rights-go", (b) => b.disabled));
    await page.click("#rights-ok");
    await page.click("#rights-go");
    await page.waitForFunction(() => document.getElementById("tool").dataset.ready === "1" || /couldn't|No logo/.test(document.getElementById("status").textContent), { timeout: 120000 });
    const status = await page.$eval("#status", (e) => e.textContent);
    check("upload: PNG traced on a phone-sized screen", /Traced 1 shape in 2 colours/.test(status), status);
    check("upload: renders", (await contrast(page)) > 6);
    const wide = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
    check("upload: no sideways scrolling at 390 px", wide);
    check("upload: no console errors", !errors.length, errors.join(" | "));
    check("upload: no off-site requests", !offsite.length, offsite.join(" "));
    fs.rmSync(dir, { recursive: true, force: true });
    await page.close();
  }
} catch (e) {
  check("self-test ran to the end", false, String(e && e.stack || e).slice(0, 800));
} finally {
  await browser.close();
  server?.close();
  fs.rmSync(downloads, { recursive: true, force: true });
  report.finished = new Date().toISOString();
  if (opt("--report")) fs.writeFileSync(opt("--report"), JSON.stringify(report, null, 2));
  console.log(report.ok ? "SELF-TEST PASSED" : "SELF-TEST FAILED");
  process.exitCode = report.ok ? 0 : 1;
}
