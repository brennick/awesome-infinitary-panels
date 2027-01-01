// Read-only change detection. Exit 0: nothing changed. 2: changes need review.
// 1: the check failed, and the last good catalog stands.
import { findChanges } from "../src/updates.mjs";
import { readJson } from "./files.mjs";

const catalog = readJson("data/catalog.json");
try {
  const { snapshot, changes } = await findChanges(catalog);
  console.log(`registry ${snapshot.revision}; catalog last checked ${catalog.checkedOn} at ${catalog.registry.revision}`);
  for (const change of changes) console.log(`${change.priority.padEnd(9)} ${change.id}: ${change.what.replace(/\s+/g, " ")}`);
  console.log(changes.length ? `${changes.length} change(s) need review` : "no changes");
  process.exitCode = changes.length ? 2 : 0;
} catch (error) {
  console.error(`check failed, catalog of ${catalog.checkedOn} kept: ${error.message}`);
  process.exitCode = 1;
}
