// Check that the hosted build can run under the production Content-Security-Policy unchanged:
// no inline scripts, no inline styles or style attributes in the HTML, no data: URIs in CSS
// (img-src/font-src 'self'), and no eval-like code in the bundle.
// Usage: node scripts/check-hosted-build.mjs [distDir]
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const proto = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.resolve(process.argv[2] ?? path.join(proto, "dist"));
const failures = [];
const html = readFileSync(path.join(dist, "index.html"), "utf8");
for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)) {
  if (!/\bsrc=/.test(match[1] ?? "")) failures.push("inline <script> in index.html");
  if ((match[2] ?? "").trim()) failures.push("script element with inline content");
}
if (/<style\b/i.test(html)) failures.push("inline <style> in index.html");
if (/\sstyle=/i.test(html)) failures.push("style attribute in index.html");
const assets = readdirSync(path.join(dist, "assets"));
for (const name of assets) {
  const text = name.endsWith(".js") || name.endsWith(".css") ? readFileSync(path.join(dist, "assets", name), "utf8") : "";
  if (name.endsWith(".css") && /url\(\s*["']?data:/.test(text)) failures.push(`${name}: data: URI in CSS (blocked by img-src/font-src 'self')`);
  if (name.endsWith(".js") && /\beval\(|new Function\(/.test(text)) failures.push(`${name}: eval-like code`);
  if (name.endsWith(".js") && /\bfetch\(|XMLHttpRequest|navigator\.sendBeacon|WebSocket\(/.test(text)) failures.push(`${name}: network call in the prototype bundle`);
}
const fonts = assets.filter(name => name.endsWith(".woff2"));
if (fonts.length !== 5) failures.push(`expected 5 self-hosted font files, found ${fonts.length}`);
if (failures.length) { console.error(failures.join("\n")); process.exit(1); }
console.log(`hosted build is CSP-compatible: ${assets.length} external assets, ${fonts.length} fonts, no inline code`);
