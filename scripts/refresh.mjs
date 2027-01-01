// Manual refresh of the local files; review the diff before committing it.
import { catalogProblems, coverageProblems } from "../src/catalog.mjs";
import { applyChanges, findChanges } from "../src/updates.mjs";
import { outputs } from "../src/render.mjs";
import { read, readJson, write } from "./files.mjs";

const catalog = readJson("data/catalog.json");
try {
  const found = await findChanges(catalog);
  const next = applyChanges(catalog, found, new Date().toISOString().slice(0, 10));
  const problems = [...catalogProblems(next), ...coverageProblems(next, found.snapshot.index)];
  if (problems.length) throw new Error(problems.join("; "));
  write("data/registry-index.json", `${JSON.stringify(found.snapshot.index, null, 1)}\n`);
  write("data/catalog.json", `${JSON.stringify(next, null, 2)}\n`);
  for (const [path, text] of Object.entries(outputs(next, read))) write(path, text);
  for (const change of found.changes) console.log(`${change.priority}: ${change.id}: ${change.what}`);
  console.log(`refreshed to ${found.snapshot.revision}: ${next.panels.length} panels, ${next.held.length} held`);
} catch (error) {
  console.error(`refresh failed, previous files kept: ${error.message}`);
  process.exitCode = 1;
}
