// Offline gate. A submitted catalog or submission file is validated by this
// trusted code as data, without checking out the branch it came from.
import { readFileSync } from "node:fs";
import { catalogProblems, coverageProblems, submissionProblems } from "../src/catalog.mjs";
import { outputs } from "../src/render.mjs";
import { read, readJson } from "./files.mjs";

const [kind, file] = process.argv.slice(2);
const given = file ? JSON.parse(readFileSync(file, "utf8")) : null;
const catalog = kind === "--catalog" ? given : readJson("data/catalog.json");
let problems = [];
if (kind === "--submission") {
  problems = submissionProblems(given, catalog, readJson("data/registry-index.json"));
} else {
  problems = catalogProblems(catalog);
  if (!problems.length && !given) {
    problems = coverageProblems(catalog, readJson("data/registry-index.json"));
    for (const [path, text] of Object.entries(outputs(catalog, read))) {
      let current;
      try { current = read(path); } catch { current = null; }
      if (current !== text) problems.push(`${path}: out of date, run npm run build`);
    }
  }
}
for (const problem of problems) console.error(problem);
console.log(problems.length ? `${problems.length} problem(s)` : `ok: ${catalog.panels.length} panels`);
process.exitCode = problems.length ? 1 : 0;
