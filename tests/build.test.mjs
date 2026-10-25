import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { markdown, frontMatter, inline } from "../scripts/lib/markdown.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("markdown: headings, lists, links, emphasis, escaping", () => {
  const html = markdown("## Hello world\n\nA *b* **c** `d<e>` [f](https://x.org/?a=1&b=2)\n\n- one\n- two\n\n1. first\n2. second\n\n> quote\n\n<details><summary>Q</summary><p>A</p></details>");
  assert.match(html, /<h2 id="hello-world">Hello world<\/h2>/);
  assert.match(html, /<em>b<\/em> <strong>c<\/strong> <code>d&lt;e&gt;<\/code>/);
  assert.match(html, /<a href="https:\/\/x.org\/\?a=1&amp;b=2" rel="noopener">f<\/a>/);
  assert.match(html, /<ul><li>one<\/li><li>two<\/li><\/ul>/);
  assert.match(html, /<ol><li>first<\/li><li>second<\/li><\/ol>/);
  assert.match(html, /<blockquote><p>quote<\/p><\/blockquote>/);
  assert.match(markdown("| A | B |\n|---|---|\n| 1 | **2** |"), /<table><thead><tr><th>A<\/th><th>B<\/th><\/tr><\/thead><tbody><tr><td>1<\/td><td><strong>2<\/strong><\/td><\/tr><\/tbody><\/table>/);
  assert.match(html, /<details><summary>Q<\/summary><p>A<\/p><\/details>/);
  assert.equal(inline("<script>"), "&lt;script&gt;");
  assert.deepEqual(frontMatter("---\ntitle: Hi: there\npublish: 2026-01-01\n---\nbody").meta, { title: "Hi: there", publish: "2026-01-01" });
});

test("build: pages, SEO tags, sitemap, IndexNow key, scheduled guides", () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "logo-build-"));
  const urls = path.join(out, "urls.txt");
  execFileSync(process.execPath, [path.join(ROOT, "scripts/build.mjs")], {
    env: { ...process.env, BASE_URL: "https://example.org/sculptor", OUT_DIR: out, URLS_OUT: urls, BUILD_DATE: "2026-10-25", GOATCOUNTER_URL: "", PRO_URL: "", SUPPORT_URL: "" },
    stdio: "pipe",
  });
  const home = fs.readFileSync(path.join(out, "index.html"), "utf8");
  assert.match(home, /<link rel="canonical" href="https:\/\/example.org\/sculptor\/">/);
  assert.match(home, /<meta property="og:image" content="https:\/\/example.org\/sculptor\/og.png">/);
  assert.match(home, /connect-src 'self' blob:;/);
  assert.match(home, /"@type":"WebApplication"/);
  assert.match(home, /"@type":"FAQPage"/);
  assert.match(home, /id="tool" data-style="chrome"/);
  assert.match(home, /assets\/demo\/chrome\.mp4/);
  assert.doesNotMatch(home, /\{\{/);
  assert.doesNotMatch(home, /data-counter/);
  assert.doesNotMatch(home, /<script>(?!.*ld\+json)/);   // no inline scripts besides JSON-LD
  for (const p of ["chrome-logo", "gold-logo", "marble-logo", "glass-logo", "neon-logo", "logo-animation", "svg-to-stl", "privacy", "guides"]) {
    const html = fs.readFileSync(path.join(out, p, "index.html"), "utf8");
    assert.match(html, new RegExp(`<link rel="canonical" href="https://example.org/sculptor/${p}/">`), p);
    assert.doesNotMatch(html, /\{\{/, p);
  }
  const sitemap = fs.readFileSync(path.join(out, "sitemap.xml"), "utf8");
  const listed = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  assert.ok(listed.includes("https://example.org/sculptor/"));
  assert.ok(!listed.some((u) => u.includes("404")));
  // Every listed page exists, and every guide in the sitemap is published (dated on or before the build date).
  for (const u of listed) assert.ok(fs.existsSync(path.join(out, u.replace("https://example.org/sculptor/", ""), "index.html")), u);
  const guides = fs.readdirSync(path.join(ROOT, "content/guides")).filter((f) => f.endsWith(".md"));
  for (const f of guides) {
    const { meta } = frontMatter(fs.readFileSync(path.join(ROOT, "content/guides", f), "utf8"));
    const live = listed.includes(`https://example.org/sculptor/guides/${f.replace(".md", "")}/`);
    assert.equal(live, meta.publish <= "2026-10-25", `${f} publish ${meta.publish}`);
  }
  const key = fs.readFileSync(path.join(ROOT, "site/indexnow-key.txt"), "utf8").trim();
  assert.match(key, /^[0-9a-f]{32}$/);
  assert.equal(fs.readFileSync(path.join(out, `${key}.txt`), "utf8"), key);
  assert.match(fs.readFileSync(path.join(out, "robots.txt"), "utf8"), /Sitemap: https:\/\/example.org\/sculptor\/sitemap.xml/);
  assert.equal(fs.readFileSync(urls, "utf8").trim().split("\n").length, listed.length);
  // No broken internal links: every relative or same-site href/src in every page resolves to a file.
  const broken = [];
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
  for (const file of walk(out).filter((f) => f.endsWith(".html") && !f.endsWith("404.html"))) {
    const html = fs.readFileSync(file, "utf8");
    for (const m of html.matchAll(/(?:href|src|poster)="([^"]+)"/g)) {
      let u = m[1].replace(/[?#].*$/, "");
      if (/^(https?:|mailto:|data:|blob:)/.test(m[1]) && !m[1].startsWith("https://example.org/sculptor")) continue;
      if (!u) continue;
      const target = u.startsWith("https://example.org/sculptor") ? path.join(out, u.slice("https://example.org/sculptor".length)) : path.resolve(path.dirname(file), u);
      const ok = fs.existsSync(target) && (fs.statSync(target).isFile() || fs.existsSync(path.join(target, "index.html")));
      if (!ok) broken.push(`${path.relative(out, file)} → ${m[1]}`);
    }
  }
  assert.deepEqual(broken, []);
  fs.rmSync(out, { recursive: true, force: true });
});

test("build: optional keys switch on counts, support link and the paid slot", () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "logo-build-"));
  execFileSync(process.execPath, [path.join(ROOT, "scripts/build.mjs")], {
    env: { ...process.env, BASE_URL: "https://example.org", OUT_DIR: out, URLS_OUT: path.join(out, "u.txt"), GOATCOUNTER_URL: "https://demo.goatcounter.com/count", SUPPORT_URL: "https://example.org/support", PRO_URL: "https://example.org/pro" },
    stdio: "pipe",
  });
  const home = fs.readFileSync(path.join(out, "index.html"), "utf8");
  assert.match(home, /data-counter="https:\/\/demo.goatcounter.com\/count"/);
  assert.match(home, /connect-src 'self' blob: https:\/\/demo.goatcounter.com;/);
  assert.match(home, /Support this free tool/);
  assert.match(home, /href="https:\/\/example.org\/pro"/);
  assert.match(fs.readFileSync(path.join(out, "privacy/index.html"), "utf8"), /GoatCounter/);
  fs.rmSync(out, { recursive: true, force: true });
  assert.throws(() => execFileSync(process.execPath, [path.join(ROOT, "scripts/build.mjs")], { env: { ...process.env, OUT_DIR: out, PRO_URL: "javascript:alert(1)" }, stdio: "pipe" }));
  fs.rmSync(out, { recursive: true, force: true });
});
