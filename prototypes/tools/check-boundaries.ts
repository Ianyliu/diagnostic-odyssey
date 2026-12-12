/**
 * Fails when prototype source reaches around the kit or uses styling the production CSP would block.
 * Usage: node --experimental-strip-types prototypes/tools/check-boundaries.ts [prototype ...]
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const names = process.argv.slice(2).length > 0 ? process.argv.slice(2) : ["folio", "triptych"];

const rules: { pattern: RegExp; applies: RegExp; message: string }[] = [
  { pattern: /from\s+["'][^"']*apps\/web/, applies: /\.(ts|tsx)$/, message: "imports the application directly; go through @kit" },
  { pattern: /from\s+["']@diagnostic-odyssey\//, applies: /\.(ts|tsx)$/, message: "imports a workspace package directly; go through @kit" },
  { pattern: /artifacts\/(reviewed|candidates)\//, applies: /\.(ts|tsx)$/, message: "names an artifact path; use the kit loaders" },
  { pattern: /\bstyle=\{/, applies: /\.tsx$/, message: "inline style prop (blocked by style-src-attr 'none')" },
  { pattern: /\.style\.|setProperty\(|cssText/, applies: /\.(ts|tsx)$/, message: "writes styles from script" },
  { pattern: /dangerouslySetInnerHTML/, applies: /\.tsx$/, message: "raw HTML injection" },
  { pattern: /url\(\s*["']?data:/, applies: /\.css$/, message: "data: URL in CSS (blocked by img-src/font-src 'self')" },
  { pattern: /@import\s+url\(\s*["']?https?:/, applies: /\.css$/, message: "remote stylesheet" },
  { pattern: /\bfetch\(|XMLHttpRequest|navigator\.sendBeacon|new WebSocket/, applies: /\.(ts|tsx)$/, message: "network call; prototypes are static" }
];

function walk(directory: string): string[] {
  return readdirSync(directory).flatMap(entry => {
    const path = join(directory, entry);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

let failures = 0;
let checked = 0;
for (const name of names) {
  const source = join(root, name, "src");
  if (!existsSync(source)) { console.log(`skip ${name}: no src directory`); continue; }
  for (const file of walk(source)) {
    const text = readFileSync(file, "utf8");
    checked += 1;
    for (const rule of rules) {
      if (!rule.applies.test(file)) continue;
      const lines = text.split("\n");
      lines.forEach((line, index) => {
        if (rule.pattern.test(line)) {
          failures += 1;
          console.log(`FAIL ${relative(root, file)}:${index + 1} ${rule.message}`);
        }
      });
    }
  }
}
console.log(`boundary check: ${checked} files, ${failures} failures`);
process.exit(failures === 0 ? 0 : 1);
