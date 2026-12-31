// This branch is a static archive of earlier designs. It builds nothing; it only decides whether a hosted
// deployment may go ahead. Anything other than a Vercel Preview is refused, so it can never be production.
import { existsSync, readdirSync } from "node:fs";
if (process.env.VERCEL_ENV !== "preview" && process.env.DESIGN_ARCHIVE_LOCAL !== "1") {
  console.error(`Refused: VERCEL_ENV is ${process.env.VERCEL_ENV ?? "unset"}; the design archive is for Previews only.`);
  process.exit(1);
}
const versions = existsSync("site") ? readdirSync("site").filter(name => /^h\d\d$/.test(name)) : [];
if (versions.length === 0 || !versions.every(id => existsSync(`site/${id}/index.html`))) { console.error("The archive is incomplete."); process.exit(1); }
console.log(`Design archive: ${versions.length} versions.`);
