import { mkdirSync } from "node:fs";
import { catalogProblems } from "../src/catalog.mjs";
import { outputs } from "../src/render.mjs";
import { read, readJson, root, write } from "./files.mjs";

const catalog = readJson("data/catalog.json");
const problems = catalogProblems(catalog);
if (problems.length) {
  for (const problem of problems) console.error(problem);
  process.exit(1);
}
mkdirSync(new URL("docs/", root), { recursive: true });
for (const [path, text] of Object.entries(outputs(catalog, read))) write(path, text);
console.log(`built ${catalog.panels.length} panels`);
