/**
 * Turn a single-chunk prototype build into one self-contained HTML file for offline sharing.
 * The result uses inline script and style, so it does not satisfy the production CSP; the hosted
 * build is the ordinary external JS/CSS output.
 * Usage: node --experimental-strip-types prototypes/tools/inline-html.ts <built index.html> <output.html>
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const [input, output] = process.argv.slice(2);
if (!input || !output) throw new Error("usage: inline-html.ts <built index.html> <output.html>");
const directory = dirname(input);
let html = readFileSync(input, "utf8");
const escapeScript = (text: string) => text.replace(/<\/script/gi, "<\\/script");

const styles = [...html.matchAll(/<link[^>]+rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/g)];
const modules = [...html.matchAll(/<script[^>]+type="module"[^>]*src="([^"]+)"[^>]*><\/script>/g)];
const classics = [...html.matchAll(/<script(?![^>]*type="module")[^>]*src="([^"]+)"[^>]*><\/script>/g)];
if (styles.length !== 1 || modules.length !== 1) {
  throw new Error(`expected one stylesheet and one module script, found ${styles.length} and ${modules.length}`);
}
for (const match of styles) {
  html = html.replace(match[0], () => `<style>${readFileSync(join(directory, match[1]!), "utf8")}</style>`);
}
for (const match of classics) {
  html = html.replace(match[0], () => `<script>${escapeScript(readFileSync(join(directory, match[1]!), "utf8"))}</script>`);
}
for (const match of modules) {
  html = html.replace(match[0], () => `<script type="module">${escapeScript(readFileSync(join(directory, match[1]!), "utf8"))}</script>`);
}
html = html.replace(/<link[^>]+rel="modulepreload"[^>]*>/g, "");
writeFileSync(output, html);
console.log(`wrote ${output} (${Math.round(html.length / 1024)} KiB)`);
