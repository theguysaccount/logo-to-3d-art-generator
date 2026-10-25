// Screenshots of the key screens at desktop (1280 px) and phone (390 px) widths, into docs/screens/.
//   node scripts/screens.mjs [site url]     (default: serves dist/ locally)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";
import { serve } from "./serve.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "docs", "screens");
const CHROME = process.env.CHROME || ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome"].find((p) => fs.existsSync(p));
let base = process.argv[2], server = null;
if (!base) { server = await serve(path.join(ROOT, "dist"), 0); base = `http://127.0.0.1:${server.address().port}/`; }
if (!base.endsWith("/")) base += "/";
fs.mkdirSync(OUT, { recursive: true });

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ["--hide-scrollbars", ...(process.env.CI ? ["--no-sandbox", "--enable-unsafe-swiftshader"] : [])] });
const sizes = { desktop: { width: 1280, height: 860, deviceScaleFactor: 1 }, phone: { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true } };

async function shot(name, size, url, prepare) {
  const page = await browser.newPage();
  await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: "light" }, { name: "prefers-reduced-motion", value: "reduce" }]);
  await page.setViewport(sizes[size]);
  await page.goto(base + url, { waitUntil: "load" });
  if (prepare) await prepare(page);
  await new Promise((r) => setTimeout(r, 600));
  const file = path.join(OUT, `${name}-${size}.png`);
  await page.screenshot({ path: file });
  console.log("saved", path.relative(ROOT, file));
  await page.close();
}

const studio = (style) => async (page) => {
  await page.click("[data-sample]");
  await page.waitForFunction(() => document.getElementById("tool").dataset.ready === "1", { timeout: 120000 });
  if (style) await page.evaluate((st) => { const r = document.querySelector(`#styles input[value="${st}"]`); r.checked = true; r.dispatchEvent(new Event("change", { bubbles: true })); }, style);
  await new Promise((r) => setTimeout(r, 1200));
  await page.evaluate(() => document.querySelector('[data-stage="studio"]').scrollIntoView());
};
const exported = async (page) => {
  await studio("gold")(page);
  await page.evaluate(() => { const f = document.getElementById("controls"); f.elements.quality.value = "720"; f.elements.seconds.value = "3"; f.dispatchEvent(new Event("change")); document.getElementById("make-video").click(); });
  await page.waitForFunction(() => document.getElementById("tool").dataset.done === "1", { timeout: 300000 });
  await page.evaluate(async () => { const v = document.getElementById("video"); v.pause(); v.currentTime = 1; await new Promise((r) => (v.onseeked = r)); document.getElementById("result").scrollIntoView(); });
};

try {
  for (const size of ["desktop", "phone"]) {
    await shot("home", size, "");
    await shot("studio-chrome", size, "", studio("chrome"));
    await shot("studio-neon", size, "neon-logo/", studio(null));
    await shot("result", size, "", exported);
  }
  await shot("studio-marble", "desktop", "marble-logo/", studio(null));
  await shot("studio-glass", "desktop", "glass-logo/", studio(null));
  await shot("svg-to-stl", "desktop", "svg-to-stl/");
  await shot("guide", "desktop", "guides/how-to-make-a-3d-logo/");
} finally {
  await browser.close();
  server?.close();
}
