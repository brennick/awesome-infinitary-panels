// Re-reads each entry's pinned public files and compares them with what the
// catalog states. `npm run verify -- <slug>` checks one.
import { catalogProblems } from "../src/catalog.mjs";
import { readGuide, readPinnedFacts, readRepository, readTags } from "../src/upstream.mjs";
import { readJson } from "./files.mjs";

const catalog = readJson("data/catalog.json");
const invalid = catalogProblems(catalog);
if (invalid.length) {
  console.error(invalid.join("\n"));
  process.exit(1);
}
const only = process.argv[2];
const panels = catalog.panels.filter((panel) => !only || panel.slug === only);
if (!panels.length) {
  console.error(`no panel "${only}"`);
  process.exit(1);
}

// GitHub renders a heading as its words in lowercase, joined by hyphens.
const anchors = (markdown) => [...markdown.matchAll(/^#{1,6} +(.+)$/gm)]
  .map((m) => m[1].trim().toLowerCase().replace(/[^\p{L}\p{N} -]/gu, "").replace(/ /g, "-"));

let failed = 0;
for (const panel of panels) {
  const problems = [];
  try {
    const facts = await readPinnedFacts(panel);
    if (facts.version !== panel.version) problems.push(`manifest version is ${facts.version}`);
    for (const key of ["access", "commands", "cards"]) {
      if (JSON.stringify(facts[key]) !== JSON.stringify(panel[key])) problems.push(`${key} differs from the manifest`);
    }
    if (facts.manifestSha256 !== panel.manifestSha256) problems.push("manifest hash differs");
    if (facts.license.sha256 !== panel.license.sha256 || facts.license.path !== panel.license.path) problems.push("license file differs");
    if (panel.license.spdx === "MIT" ? !facts.license.plainMit : true) problems.push("license text needs a person's reading; hold the entry");
    if (panel.source === "independent") {
      const repository = await readRepository(panel);
      if (repository.id !== panel.repositoryId || repository.private) problems.push("repository id or visibility differs");
      const tag = (await readTags(panel)).find((t) => t.name === panel.release.tag);
      if (tag?.commit !== panel.commit) problems.push("release tag does not name the pinned commit");
    }
    if (panel.guide.kind === "author") {
      const guide = await readGuide(panel);
      if (panel.guide.anchor && !anchors(guide).includes(panel.guide.anchor)) problems.push("guide has no such heading");
    }
  } catch (error) {
    problems.push(error.message);
  }
  failed += problems.length ? 1 : 0;
  console.log(`${problems.length ? "HOLD" : "ok  "} ${panel.slug} ${panel.version} ${panel.commit.slice(0, 7)}${problems.length ? `: ${problems.join("; ")}` : ""}`);
}
console.log(`${panels.length - failed} of ${panels.length} verified`);
process.exitCode = failed ? 1 : 0;
