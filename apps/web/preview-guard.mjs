// Build step for the static Preview of the Pencil in a Year concept.
// It builds nothing: it decides whether this deployment may go ahead, then checks the static files.
// Hosted builds are allowed only when VERCEL_ENV is "preview". Production and every other hosted
// environment fail closed. Outside Vercel, PENCIL_YEAR_LOCAL_BUILD=1 allows a local check.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { pathToFileURL } from "node:url";

export function previewBuildDecision(env) {
  const hosted = Object.keys(env).some(key => key === "VERCEL" || key.startsWith("VERCEL_") || key === "NOW_BUILDER");
  if (env.VERCEL_ENV === "preview") return { allowed: true, reason: "VERCEL_ENV is preview." };
  if (!hosted && env.PENCIL_YEAR_LOCAL_BUILD === "1") return { allowed: true, reason: "Local check outside Vercel." };
  const seen = env.VERCEL_ENV === undefined ? "unset" : JSON.stringify(env.VERCEL_ENV);
  return { allowed: false, reason: `VERCEL_ENV is ${seen}; only "preview" is allowed.` };
}

const EXPECTED = [
  "app.js",
  "evidence.js",
  "fonts/OFL-archivo.txt",
  "fonts/OFL-kalam.txt",
  "fonts/OFL-newsreader.txt",
  "fonts/archivo.woff2",
  "fonts/kalam.woff2",
  "fonts/newsreader.woff2",
  "index.html",
  "paper.svg",
  "provenance.json",
  "styles.css"
];

function listFiles(root, prefix = "") {
  const out = [];
  for (const name of readdirSync(root + "/" + prefix)) {
    const relative = prefix ? prefix + "/" + name : name;
    if (statSync(root + "/" + relative).isDirectory()) out.push(...listFiles(root, relative));
    else out.push(relative);
  }
  return out;
}

export function checkSite(root) {
  const problems = [];
  const found = listFiles(root).sort();
  if (JSON.stringify(found) !== JSON.stringify([...EXPECTED].sort())) problems.push(`unexpected file list: ${found.join(", ")}`);
  if (existsSync("api")) problems.push("an api directory is present");
  const html = readFileSync(`${root}/index.html`, "utf8");
  if (/<script(?![^>]*\ssrc=)[^>]*>/i.test(html)) problems.push("inline script in index.html");
  if (/<style|\sstyle=|\son[a-z]+=/i.test(html)) problems.push("inline style or event handler in index.html");
  if (/(?:src|href)=["'](?:https?:)?\/\//i.test(html)) problems.push("external resource in index.html");
  const code = readFileSync(`${root}/app.js`, "utf8") + readFileSync(`${root}/evidence.js`, "utf8");
  if (/\bfetch\s*\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource|\beval\s*\(|new Function|style=|localStorage|document\.cookie/.test(code)) {
    problems.push("network call, storage, eval or inline style in the scripts");
  }
  const css = readFileSync(`${root}/styles.css`, "utf8");
  if (/url\(\s*["']?(?:data:|https?:|\/\/)/i.test(css) || /@import/i.test(css)) problems.push("data, external or imported URL in styles.css");
  return problems;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const decision = previewBuildDecision(process.env);
  if (!decision.allowed) {
    console.error(`Refusing to build: this branch is a Preview-only static concept. ${decision.reason}`);
    process.exit(1);
  }
  const problems = checkSite("site");
  if (problems.length) {
    console.error("Refusing to build: " + problems.join("; "));
    process.exit(1);
  }
  console.log(`Static Preview allowed. ${decision.reason} ${EXPECTED.length} files checked.`);
}
