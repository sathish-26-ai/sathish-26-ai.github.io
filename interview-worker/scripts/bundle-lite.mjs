// Builds dist/interview-me.js without installing anything: joins the source modules into one ES module.
// Same result shape as `npm run bundle` (wrangler), for the Cloudflare API or connector upload.
import { readFileSync, writeFileSync } from "node:fs";
const dir = new URL("..", import.meta.url).pathname;
const src = (f) => readFileSync(dir + "src/" + f, "utf8");
const strip = (code) => code
  .replace(/^import[\s\S]*?from\s+"[^"]+";\s*$/gm, "")
  .replace(/^export (const|function|async function|class) /gm, "$1 ");
const out = [
  '// Built by scripts/bundle-lite.mjs from src/. Edit src/, then run `node scripts/bundle-lite.mjs`.',
  'import { DurableObject } from "cloudflare:workers";',
  "// src/profile.json", "const rawProfile = " + JSON.stringify(JSON.parse(src("profile.json")), null, 2) + ";",
  "// src/prompt.js", strip(src("prompt.js")),
  "// src/core.js", strip(src("core.js")),
  "// src/stats-page.js", strip(src("stats-page.js")),
  "// src/index.js", src("index.js")
    .replace(/^import[\s\S]*?from\s+"[^"]+";\s*$/gm, "")
    .replace(/^export default \{/m, "const worker = {")
    .replace(/^export class Guard/m, "class Guard"),
  "export { Guard, worker as default };", "",
].join("\n");
writeFileSync(dir + "dist/interview-me.js", out);
console.log("dist/interview-me.js", out.length, "bytes");
