// Minimal static file server for local development and the end-to-end test.
//   node scripts/serve.mjs [dir=dist] [port=4317] [--base /ai-memory-videos]
// --base serves the directory under a path prefix, the way GitHub Pages serves a project site.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const TYPES = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8", ".json": "application/json; charset=utf-8", ".xml": "application/xml; charset=utf-8",
  ".txt": "text/plain; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
  ".webp": "image/webp", ".ico": "image/x-icon", ".mp4": "video/mp4", ".webm": "video/webm", ".wasm": "application/wasm",
  ".tflite": "application/octet-stream", ".task": "application/octet-stream", ".webmanifest": "application/manifest+json",
};

export function serve(dir, port = 0, base = "") {
  const root = path.resolve(dir);
  base = base.replace(/\/$/, "");
  const server = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
    if (base) {
      if (p === base) { res.writeHead(301, { Location: base + "/" }); return res.end(); }
      if (!p.startsWith(base + "/")) { res.writeHead(404); return res.end("not found"); }
      p = p.slice(base.length);
    }
    let file = path.join(root, p);
    if (!file.startsWith(root)) { res.writeHead(403); return res.end(); }
    try {
      if (fs.statSync(file).isDirectory()) {
        if (!p.endsWith("/")) { res.writeHead(301, { Location: base + p + "/" }); return res.end(); }
        file = path.join(file, "index.html");
      }
      const body = fs.readFileSync(file);
      res.writeHead(200, { "Content-Type": TYPES[path.extname(file).toLowerCase()] || "application/octet-stream", "Cache-Control": "no-store" });
      res.end(body);
    } catch {
      const nf = path.join(root, "404.html");
      res.writeHead(404, { "Content-Type": "text/html; charset=utf-8" });
      res.end(fs.existsSync(nf) ? fs.readFileSync(nf) : "not found");
    }
  });
  return new Promise((resolve) => server.listen(port, "127.0.0.1", () => resolve(server)));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const bi = args.indexOf("--base");
  const base = bi >= 0 ? args.splice(bi, 2)[1] : "";
  const [dir = "dist", port = "4317"] = args;
  const server = await serve(dir, Number(port), base);
  console.log(`serving ${dir} at http://127.0.0.1:${server.address().port}${base}/`);
}
