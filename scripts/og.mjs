// Draw the share card (site/og.png, 1200×630) from the demo posters, and the touch icon
// (site/apple-touch-icon.png), in headless Chrome. Run after scripts/demos.mjs.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CHROME = process.env.CHROME || ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome"].find((p) => fs.existsSync(p));
const poster = (s) => "data:image/jpeg;base64," + fs.readFileSync(path.join(ROOT, `site/assets/demo/${s}.jpg`)).toString("base64");
const icon = fs.readFileSync(path.join(ROOT, "site/favicon.svg"), "utf8");
const tiles = [["chrome", "Chrome"], ["gold", "Gold"], ["marble", "Marble"], ["glass", "Glass"], ["neon", "Neon"]];

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: process.env.CI ? ["--no-sandbox"] : [] });
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1200, height: 630 });
  await page.setContent(`<!doctype html><html><head><style>
    html,body{margin:0;width:1200px;height:630px;background:#f6f6f9;font-family:-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;color:#15161c;overflow:hidden}
    .brand{position:absolute;left:56px;top:44px;display:flex;align-items:center;gap:14px;font-weight:850;font-size:30px;letter-spacing:-.02em}
    .brand svg{width:44px;height:44px}
    h1{position:absolute;left:56px;top:104px;margin:0;font-size:68px;line-height:1.02;letter-spacing:-.035em;font-weight:850}
    p{position:absolute;left:58px;top:188px;margin:0;font-size:27px;color:#5d6070;width:1090px}
    .row{position:absolute;left:56px;right:56px;bottom:52px;display:flex;gap:14px}
    .f{position:relative;flex:1;aspect-ratio:1;border-radius:18px;overflow:hidden}
    .f img{width:100%;height:100%;object-fit:cover;display:block}
    .f span{position:absolute;left:12px;top:10px;color:#fff;font-weight:800;font-size:22px;text-shadow:0 1px 6px rgba(0,0,0,.7)}
  </style></head><body>
    <div class="brand">${icon}Logo Sculptor</div>
    <h1>Turn your logo into 3D art.</h1>
    <p>Chrome, gold, marble, glass or neon. A seamless video loop, PNG or 3D model, free and in your browser.</p>
    <div class="row">${tiles.map(([s, l]) => `<div class="f"><img src="${poster(s)}"><span>${l}</span></div>`).join("")}</div>
  </body></html>`);
  await page.screenshot({ path: path.join(ROOT, "site/og.png") });
  await page.setViewport({ width: 180, height: 180 });
  await page.setContent(`<html><body style="margin:0">${icon.replace("<svg ", '<svg width="180" height="180" ')}</body></html>`);
  await page.screenshot({ path: path.join(ROOT, "site/apple-touch-icon.png"), clip: { x: 0, y: 0, width: 180, height: 180 } });
  console.log("wrote site/og.png and site/apple-touch-icon.png");
} finally {
  await browser.close();
}
