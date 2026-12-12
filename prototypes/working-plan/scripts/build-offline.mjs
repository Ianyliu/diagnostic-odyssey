// Offline convenience: turn the hosted build (dist/, external JS/CSS for the strict CSP) into one
// self-contained HTML file that opens from file:// with no server. The hosted build is untouched.
// Usage: node scripts/build-offline.mjs [distDir] [outFile]
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const proto = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.resolve(process.argv[2] ?? path.join(proto, "dist"));
const out = path.resolve(process.argv[3] ?? path.join(proto, "dist-offline", "working-plan.html"));
const read = relative => readFileSync(path.join(dist, relative.replace(/^\.\//, "")));
const MIME = { ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png" };
const dataUri = relative => `data:${MIME[path.extname(relative)] ?? "application/octet-stream"};base64,${read(relative).toString("base64")}`;

let html = readFileSync(path.join(dist, "index.html"), "utf8");
let inlinedScripts = 0;
let inlinedStyles = 0;

html = html.replace(/<link rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/g, (_, href) => {
  const cssDir = path.dirname(href);
  const css = read(href).toString("utf8").replace(/url\(["']?([^"')]+\.woff2)["']?\)/g, (_m, font) => `url(${dataUri(path.join(cssDir, font))})`);
  inlinedStyles += 1;
  return `<style>${css}</style>`;
});
html = html.replace(/<script type="module" crossorigin src="([^"]+)"><\/script>/g, (_, src) => {
  inlinedScripts += 1;
  return `<script type="module">${read(src).toString("utf8").replaceAll("</script", "<\\/script")}</script>`;
});
html = html.replace(/<script src="([^"]+)"><\/script>/g, (_, src) => {
  inlinedScripts += 1;
  return `<script>${read(src).toString("utf8")}</script>`;
});
html = html.replace(/<link rel="modulepreload"[^>]*>/g, "");
html = html.replace(/href="(\.\/favicon\.svg)"/, (_, href) => `href="${dataUri(href)}"`);

if (inlinedScripts < 2 || inlinedStyles < 1) throw new Error(`offline build incomplete: ${inlinedScripts} scripts, ${inlinedStyles} styles inlined`);
if (/(?:src|href)="\.\/assets\//.test(html)) throw new Error("offline build still references ./assets/");
mkdirSync(path.dirname(out), { recursive: true });
writeFileSync(out, html);
console.log(`offline single file: ${out} (${(Buffer.byteLength(html) / 1024).toFixed(0)} KB)`);
