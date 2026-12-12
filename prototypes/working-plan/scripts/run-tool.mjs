// Run the repository's own Vite or TypeScript (the versions apps/web uses), never a separate install.
// Usage: node scripts/run-tool.mjs <vite|tsc> [...args]
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const proto = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const fromApp = createRequire(path.resolve(proto, "../../apps/web/package.json"));
const [tool, ...args] = process.argv.slice(2);
const bins = {
  vite: () => path.join(path.dirname(fromApp.resolve("vite/package.json")), "bin/vite.js"),
  tsc: () => path.join(path.dirname(fromApp.resolve("typescript/package.json")), "bin/tsc")
};
if (!bins[tool]) throw new Error(`unknown tool ${tool}`);
const result = spawnSync(process.execPath, [bins[tool](), ...args], { cwd: proto, stdio: "inherit" });
process.exit(result.status ?? 1);
