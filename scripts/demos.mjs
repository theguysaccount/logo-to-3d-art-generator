// Render the demo loops shown on each page (site/assets/demo/<style>.mp4 and a poster .jpg) with
// the real tool in headless Chrome. Run after a change to the look of a style:
//   node scripts/build.mjs && node scripts/demos.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";
import { serve } from "./serve.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "site/assets/demo");
const CHROME = process.env.CHROME || ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome"].find((p) => fs.existsSync(p));
const DEMOS = [["chrome", "Bolt"], ["gold", "Monogram"], ["marble", "Leaf"], ["glass", "Orbit"], ["neon", "Star (PNG)"], ["plastic", "Peak"]];
const only = process.argv[2];
fs.mkdirSync(OUT, { recursive: true });
const server = await serve(path.join(ROOT, "dist"), 0);
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--enable-unsafe-swiftshader", ...(process.env.CI ? ["--no-sandbox"] : [])] });
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 900 });
  await page.goto(`http://127.0.0.1:${server.address().port}/`, { waitUntil: "load" });
  await page.click("[data-sample]");
  await page.waitForFunction(() => document.getElementById("tool").dataset.ready === "1", { timeout: 60000 });
  for (const [style, sample] of DEMOS) {
    if (only && only !== style) continue;
    await page.evaluate((name) => [...document.querySelectorAll("#samples .sample")].find((b) => b.title.startsWith(name)).click(), sample);
    await page.waitForFunction(() => /Traced/.test(document.getElementById("status").textContent), { timeout: 30000 });
    await page.evaluate((st) => {
      const r = document.querySelector(`#styles input[value="${st}"]`); r.checked = true; r.dispatchEvent(new Event("change", { bubbles: true }));
      const f = document.getElementById("controls");
      f.elements.quality.value = "720"; f.elements.seconds.value = "5"; f.elements.shape.value = "1:1"; f.elements.motion.value = st === "neon" ? "float" : "sway";
      f.dispatchEvent(new Event("change"));
      document.getElementById("tool").dataset.done = "";
      document.getElementById("make-video").click();
    }, style);
    await page.waitForFunction(() => document.getElementById("tool").dataset.done === "1", { timeout: 300000 });
    const { b64, poster } = await page.evaluate(async () => {
      const blob = await (await fetch(document.getElementById("download").href)).blob();
      const buf = new Uint8Array(await blob.arrayBuffer());
      let s = ""; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
      const v = document.createElement("video"); v.muted = true; v.src = document.getElementById("download").href;
      await new Promise((r) => (v.onloadeddata = r)); v.currentTime = 1.25; await new Promise((r) => (v.onseeked = r));
      const c = document.createElement("canvas"); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext("2d").drawImage(v, 0, 0);
      return { b64: btoa(s), poster: c.toDataURL("image/jpeg", 0.82) };
    });
    fs.writeFileSync(path.join(OUT, `${style}.mp4`), Buffer.from(b64, "base64"));
    fs.writeFileSync(path.join(OUT, `${style}.jpg`), Buffer.from(poster.split(",")[1], "base64"));
    console.log(`${style}: ${(Buffer.from(b64, "base64").length / 1e6).toFixed(2)} MB`);
  }
} finally {
  await browser.close();
  server.close();
}
