// Build the static site into dist/: landing pages around the tool, guides published by date,
// sitemap, robots.txt, Atom feed, IndexNow key file and dist-urls.txt (for IndexNow after deploy).
//
//   BASE_URL=https://theguysaccount.github.io/logo-to-3d-art-generator node scripts/build.mjs
//
// Optional settings (all empty by default; see .env.example and OPERATIONS.md):
//   GOATCOUNTER_URL  https://<code>.goatcounter.com/count   cookieless counts, off when empty
//   SUPPORT_URL      a donation or sponsor link              footer "Support this free tool"
//   PRO_URL          the paid version (4K, brand packs)      the money slot under the tool
//   BUILD_DATE       YYYY-MM-DD                              guides dated after this stay unpublished
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { markdown, frontMatter, escapeHtml as esc } from "./lib/markdown.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SITE = path.join(ROOT, "site");
const OUT = path.resolve(ROOT, process.env.OUT_DIR || "dist");
const BASE = (process.env.BASE_URL || "http://127.0.0.1:4318").replace(/\/$/, "");
const COUNTER = (process.env.GOATCOUNTER_URL || "").trim();
const SUPPORT = (process.env.SUPPORT_URL || "").trim();
const PRO = (process.env.PRO_URL || "").trim();
const TODAY = process.env.BUILD_DATE || new Date().toISOString().slice(0, 10);
const NAME = "Logo Sculptor";
const HOST = BASE.replace(/^https?:\/\//, "");
const KEY = fs.readFileSync(path.join(SITE, "indexnow-key.txt"), "utf8").trim();
const ASSET_V = Date.now().toString(36);

for (const u of [COUNTER, SUPPORT, PRO]) if (u && !/^https:\/\/[^\s"'<>]+$/.test(u)) throw new Error(`Not an https URL: ${u}`);

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
fs.cpSync(path.join(SITE, "assets"), path.join(OUT, "assets"), { recursive: true });
for (const f of ["favicon.svg", "apple-touch-icon.png", "og.png", "manifest.webmanifest"]) {
  if (fs.existsSync(path.join(SITE, f))) fs.copyFileSync(path.join(SITE, f), path.join(OUT, f));
}

const toolPartial = fs.readFileSync(path.join(SITE, "partials", "tool.html"), "utf8");
const pages = [];   // {path, title, lastmod, priority}

// ---------- layout ----------
function csp() {
  const counter = COUNTER ? " " + new URL(COUNTER).origin : "";
  return [
    "default-src 'self'", "script-src 'self' 'wasm-unsafe-eval'", "style-src 'self'",
    "img-src 'self' blob: data:", "media-src 'self' blob:", `connect-src 'self' blob:${counter}`,
    "worker-src 'self' blob:", "font-src 'self'", "object-src 'none'", "base-uri 'self'", "form-action 'self'",
  ].join("; ");
}

const rel = (p, depth) => (depth ? "../".repeat(depth) : "./") + p;

function layout({ urlPath, title, description, body, jsonld = [], tool = false, ogType = "website", image = "og.png", current = "", noindex = false }) {
  const depth = urlPath.split("/").filter(Boolean).length;
  const canonical = BASE + urlPath;
  const a = (p) => rel(p, depth);
  const nav = [["", "3D logo maker"], ["chrome-logo/", "Chrome"], ["neon-logo/", "Neon"], ["svg-to-stl/", "SVG to STL"], ["guides/", "Guides"], ["privacy/", "Privacy"]];
  return `<!doctype html>
<html lang="en" data-name="${esc(NAME)}" data-host="${esc(HOST)}"${COUNTER ? ` data-counter="${esc(COUNTER)}"` : ""}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="${csp()}">
<meta name="referrer" content="strict-origin-when-cross-origin">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
${noindex ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${canonical}">`}
<meta property="og:type" content="${ogType}">
<meta property="og:site_name" content="${esc(NAME)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${canonical}">
<meta property="og:image" content="${BASE}/${image}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#f6f6f9" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#0f1015" media="(prefers-color-scheme: dark)">
<link rel="icon" href="${a("favicon.svg")}" type="image/svg+xml">
<link rel="apple-touch-icon" href="${a("apple-touch-icon.png")}">
<link rel="manifest" href="${a("manifest.webmanifest")}">
<link rel="alternate" type="application/atom+xml" title="${esc(NAME)} guides" href="${BASE}/feed.xml">
<link rel="stylesheet" href="${a("assets/css/app.css")}?v=${ASSET_V}">
${jsonld.map((j) => `<script type="application/ld+json">${JSON.stringify(j).replace(/</g, "\\u003c")}</script>`).join("\n")}
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<div class="wrap">
<header class="site">
  <a class="brand" href="${a("")}" aria-label="${esc(NAME)} home"><svg viewBox="0 0 32 32" aria-hidden="true"><path d="M4 24 L16 4 L28 24 Z" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/><path d="M16 4 L16 15 L28 24 M16 15 L4 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M4 24 L16 15 L28 24 L16 29 Z" fill="currentColor"/></svg>${esc(NAME)}</a>
  <nav class="top" aria-label="Main">${nav.map(([p, l]) => `<a href="${a(p)}"${current === p ? ' aria-current="page"' : ""}>${l}</a>`).join("")}</nav>
</header>
<main id="main">
${body}
</main>
<footer class="site">
  <nav aria-label="Footer">${nav.map(([p, l]) => `<a href="${a(p)}">${l}</a>`).join("")}<a href="${a("gold-logo/")}">Gold</a><a href="${a("marble-logo/")}">Marble</a><a href="${a("glass-logo/")}">Glass</a><a href="${a("logo-animation/")}">Logo animation</a><a href="https://github.com/theguysaccount/logo-to-3d-art-generator">Source code</a>${SUPPORT ? `<a href="${esc(SUPPORT)}" rel="noopener">Support this free tool</a>` : ""}</nav>
  <p>${esc(NAME)} runs entirely in your browser: your logo, the 3D model and the video never leave your device. Free, no account, open source (MIT). Only use logos you own or have permission to use.</p>
</footer>
</div>
<script type="module" src="${a("assets/js/page.js")}?v=${ASSET_V}"></script>
${tool ? `<script type="module" src="${a("assets/js/app.js")}?v=${ASSET_V}"></script>` : ""}
</body>
</html>
`;
}

function write(urlPath, html, { priority = 0.6, lastmod = TODAY, title = "" } = {}) {
  const file = path.join(OUT, urlPath, urlPath.endsWith(".html") ? "" : "index.html");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, html);
  if (!urlPath.endsWith(".html")) pages.push({ path: urlPath, priority, lastmod, title });
}

function faqLd(html) {
  const items = [...html.matchAll(/<details>\s*<summary>([\s\S]*?)<\/summary>([\s\S]*?)<\/details>/g)];
  if (!items.length) return null;
  const text = (h) => h.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
  return { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: items.map((m) => ({ "@type": "Question", name: text(m[1]), acceptedAnswer: { "@type": "Answer", text: text(m[2]) } })) };
}

const appLd = (urlPath, name, description) => ({
  "@context": "https://schema.org", "@type": "WebApplication", name, url: BASE + urlPath, description,
  applicationCategory: "DesignApplication", operatingSystem: "Any (runs in a web browser)", browserRequirements: "Requires WebGL 2",
  offers: { "@type": "Offer", price: "0", priceCurrency: "USD" }, isAccessibleForFree: true,
});

const crumbs = (items) => ({
  "@context": "https://schema.org", "@type": "BreadcrumbList",
  itemListElement: items.map(([name, p], i) => ({ "@type": "ListItem", position: i + 1, name, item: BASE + p })),
});

// ---------- landing pages (site/pages/*.html: JSON front matter in a leading comment) ----------
const guideList = loadGuides();
const published = guideList.filter((g) => g.publish <= TODAY);

for (const f of fs.readdirSync(path.join(SITE, "pages")).filter((f) => f.endsWith(".html")).sort()) {
  const src = fs.readFileSync(path.join(SITE, "pages", f), "utf8").replace(/\{\{base\}\}/g, BASE);
  const m = /^<!--(\{[\s\S]*?\})-->\s*/.exec(src);
  if (!m) throw new Error(`${f}: missing front matter`);
  const meta = JSON.parse(m[1]);
  let content = src.slice(m[0].length)
    .replace(/\{\{guides\}\}/g, () => guideCards(published.slice(0, 6), meta.path))
    .replace(/\{\{counterNote\}\}/g, COUNTER ? " (and an anonymous visit counter, which never receives your logo or anything you type)" : "")
    .replace(/\{\{counterPolicy\}\}/g, COUNTER
      ? "This site counts visits and a few anonymous events, such as \u201ca video was made\u201d, with GoatCounter, which sets no cookies. The counter receives the page address and the event name, never your logo, file names or anything you type. Counting is skipped when your browser sends Do Not Track or Global Privacy Control."
      : "This site doesn't count visits at the moment. If counting is switched on later, it will be cookieless, it will never receive your logo, file names or anything you type, and it will be skipped when your browser sends Do Not Track or Global Privacy Control.");
  const tool = !!meta.preset;
  const hero = meta.h1 ? `<section class="hero">
  <div>
    ${meta.crumb ? `<p class="crumbs"><a href="${rel("", meta.path.split("/").filter(Boolean).length)}">${esc(NAME)}</a> › ${esc(meta.crumb)}</p>` : ""}
    <h1>${meta.h1}</h1>
    <p class="lede">${meta.lede}</p>
    ${tool ? `<div class="hero-cta"><button class="btn primary big" type="button" data-pick>Choose your logo</button><button class="btn ghost" type="button" data-sample>${esc(meta.sampleLabel || "Try a sample logo")}</button></div>` : ""}
    <ul class="proof"><li>Runs on your device</li><li>No upload, no account</li><li>MP4 loop, PNG, GLB and STL</li></ul>
  </div>
  ${meta.demo === false ? "" : `<figure class="demo-still"><video src="${rel(`assets/demo/${meta.demo || "chrome"}.mp4`, meta.path.split("/").filter(Boolean).length)}" poster="${rel(`assets/demo/${meta.demo || "chrome"}.jpg`, meta.path.split("/").filter(Boolean).length)}" muted loop playsinline preload="metadata" data-autoplay aria-label="Example: a sample logo rendered in ${esc(meta.demo || "chrome")} by this tool"></video><figcaption>${esc(meta.demoCaption || "A sample logo, made with this tool in your browser.")}</figcaption></figure>`}
</section>` : "";
  const toolHtml = tool ? toolPartial.replace("{{style}}", meta.preset).replace("{{dropTitle}}", esc(meta.dropTitle || "Drop your logo here")) : "";
  const slot = tool && PRO ? `<aside class="slot"><b>Need 4K, transparent video or a whole brand pack?</b> <a href="${esc(PRO)}" rel="noopener">Get ${esc(NAME)} Pro</a>.</aside>` : "";
  const body = `${hero}\n${toolHtml}\n${slot}\n${content}`;
  const jsonld = [];
  if (tool) jsonld.push(appLd(meta.path, meta.appName || NAME, meta.description));
  const faq = faqLd(content); if (faq) jsonld.push(faq);
  if (meta.crumb) jsonld.push(crumbs([[NAME, "/"], [meta.crumb, meta.path]]));
  if (meta.jsonld) jsonld.push(...meta.jsonld);
  write(meta.path, layout({ urlPath: meta.path, title: meta.title, description: meta.description, body, jsonld, tool, current: meta.nav || meta.path.slice(1) }), { priority: meta.priority ?? 0.8, title: meta.title });
}

// ---------- guides ----------
function loadGuides() {
  const dir = path.join(ROOT, "content", "guides");
  return fs.readdirSync(dir).filter((f) => f.endsWith(".md")).map((f) => {
    const { meta, body } = frontMatter(fs.readFileSync(path.join(dir, f), "utf8"));
    for (const k of ["title", "description", "publish"]) if (!meta[k]) throw new Error(`${f}: missing ${k}`);
    return { ...meta, slug: f.replace(/\.md$/, ""), body };
  }).sort((a, b) => (a.publish === b.publish ? a.slug.localeCompare(b.slug) : a.publish < b.publish ? 1 : -1));
}

function guideCards(list, fromPath) {
  const depth = fromPath.split("/").filter(Boolean).length;
  return `<ul class="cards">${list.map((g) => `<li><a href="${rel(`guides/${g.slug}/`, depth)}"><b>${esc(g.title)}</b><span>${esc(g.description)}</span></a></li>`).join("")}</ul>`;
}

for (const g of published) {
  const urlPath = `/guides/${g.slug}/`;
  const others = published.filter((x) => x.slug !== g.slug).slice(0, 4);
  const body = `<article class="prose">
<p class="crumbs"><a href="../../">${esc(NAME)}</a> › <a href="../">Guides</a></p>
<h1>${esc(g.title)}</h1>
<p class="meta">Published ${g.publish}${g.updated ? ` · updated ${g.updated}` : ""}</p>
${markdown(g.body)}
<aside class="slot"><b>Ready to try it?</b> <a href="../../${g.tool || ""}">${esc(g.cta || "Turn your logo into 3D")}</a>. It's free, and your logo never leaves your device.</aside>
</article>
<section class="band"><h2>More guides</h2>${guideCards(others, urlPath)}</section>`;
  const jsonld = [
    { "@context": "https://schema.org", "@type": "Article", headline: g.title, description: g.description, datePublished: g.publish, dateModified: g.updated || g.publish, mainEntityOfPage: BASE + urlPath, image: `${BASE}/og.png`, author: { "@type": "Organization", name: NAME, url: BASE + "/" }, publisher: { "@type": "Organization", name: NAME, url: BASE + "/" } },
    crumbs([[NAME, "/"], ["Guides", "/guides/"], [g.title, urlPath]]),
  ];
  const faq = faqLd(markdown(g.body)); if (faq) jsonld.push(faq);
  write(urlPath, layout({ urlPath, title: `${g.title} · ${NAME}`, description: g.description, body, jsonld, ogType: "article", current: "guides/" }), { priority: 0.6, lastmod: g.updated || g.publish, title: g.title });
}

write("/guides/", layout({
  urlPath: "/guides/", title: `Guides: 3D logos, logo animations and 3D printing · ${NAME}`,
  description: "Practical guides for turning a flat logo into 3D: preparing the file, choosing a material, making a seamless loop for social media, and 3D printing a logo from SVG.",
  body: `<section class="prose"><p class="crumbs"><a href="../">${esc(NAME)}</a> › Guides</p><h1>Guides</h1><p class="lede">How to prepare a logo, pick a look and get a 3D render, loop or print that's worth using.</p></section>${guideCards(published, "/guides/")}`,
  jsonld: [crumbs([[NAME, "/"], ["Guides", "/guides/"]])], current: "guides/",
}), { priority: 0.5 });

// ---------- 404, sitemap, robots, feed, IndexNow ----------
write("404.html", layout({
  urlPath: "/404/", title: `Page not found · ${NAME}`, description: "This page doesn't exist.", noindex: true,
  body: `<section class="prose"><h1>That page isn't here.</h1><p><a href="${BASE}/">Turn a logo into 3D</a> or read the <a href="${BASE}/guides/">guides</a>.</p></section>`,
}).replace(/(href|src)="(?:\.\.\/)+/g, `$1="${BASE}/`));

const urls = pages.map((p) => BASE + p.path);
fs.writeFileSync(path.join(OUT, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pages.map((p) => `  <url><loc>${BASE}${p.path}</loc><lastmod>${p.lastmod}</lastmod><priority>${p.priority.toFixed(1)}</priority></url>`).join("\n")}
</urlset>
`);
fs.writeFileSync(path.join(OUT, "robots.txt"), `User-agent: *\nAllow: /\n\nSitemap: ${BASE}/sitemap.xml\n`);
fs.writeFileSync(path.join(OUT, `${KEY}.txt`), KEY);
fs.writeFileSync(path.join(OUT, "feed.xml"), `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>${esc(NAME)} guides</title>
  <link href="${BASE}/guides/"/>
  <link rel="self" href="${BASE}/feed.xml"/>
  <id>${BASE}/guides/</id>
  <updated>${(published[0]?.updated || published[0]?.publish || TODAY)}T00:00:00Z</updated>
${published.map((g) => `  <entry><title>${esc(g.title)}</title><link href="${BASE}/guides/${g.slug}/"/><id>${BASE}/guides/${g.slug}/</id><updated>${g.updated || g.publish}T00:00:00Z</updated><summary>${esc(g.description)}</summary></entry>`).join("\n")}
</feed>
`);
fs.writeFileSync(path.resolve(ROOT, process.env.URLS_OUT || "dist-urls.txt"), urls.join("\n") + "\n");
const pending = guideList.length - published.length;
console.log(`built ${pages.length} pages into ${path.relative(ROOT, OUT)} for ${BASE} (${published.length} guides live, ${pending} scheduled)`);
