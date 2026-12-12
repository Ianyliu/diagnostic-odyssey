// Containment for Node tests: every module the prototype's tests load must resolve inside this
// repository checkout (worktree). A fall-through into another checkout's node_modules fails loudly.
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";
import path from "node:path";

const repo = path.resolve(fileURLToPath(new URL("../../../../", import.meta.url)));
registerHooks({
  resolve(specifier, context, next) {
    const resolved = next(specifier, context);
    if (resolved.url.startsWith("file:")) {
      const file = fileURLToPath(resolved.url);
      if (!file.startsWith(repo + path.sep)) throw new Error(`escaped the repository: ${specifier} -> ${file}`);
    }
    return resolved;
  }
});
