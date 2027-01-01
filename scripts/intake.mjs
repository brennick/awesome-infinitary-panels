// Turns a reviewed submission into a draft catalog entry from the pinned public
// files. It prints the draft; a person writes the summary and adds it.
import { identityOf, submissionProblems } from "../src/catalog.mjs";
import { readGuide, readPinnedFacts, readRepository, readTags } from "../src/upstream.mjs";
import { readJson } from "./files.mjs";

const catalog = readJson("data/catalog.json");
const submission = readJson(process.argv[2]);
const problems = submissionProblems(submission, catalog, readJson("data/registry-index.json"));
if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
const tag = (await readTags(submission)).find((t) => t.name === submission.tag);
if (!tag) throw new Error("no such release tag");
const panel = { ...submission, commit: tag.commit, guide: { path: submission.guidePath } };
const repository = await readRepository(panel);
if (repository.private) throw new Error("repository is private");
const identity = identityOf({ repositoryId: repository.id, folder: submission.folder });
if ([...catalog.panels, ...catalog.blocked].some((item) => identityOf(item) === identity)) {
  throw new Error("this repository and folder are already listed or were removed, under another address");
}
const facts = await readPinnedFacts(panel);
await readGuide(panel);
if (facts.version !== submission.version) throw new Error(`manifest version is ${facts.version}`);
if (submission.license !== "MIT" || !facts.license.plainMit) {
  console.error("HOLD: the license text is not the plain MIT text. Read it yourself before adding the entry.");
}
const today = new Date().toISOString().slice(0, 10);
console.log(JSON.stringify({
  slug: submission.repository.split("/").pop().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""),
  source: "independent", repository: submission.repository, repositoryId: repository.id, folder: submission.folder,
  name: facts.title, author: repository.owner.login, summary: "", categories: [], tags: [],
  version: facts.version, commit: tag.commit, release: { tag: tag.name, publishedOn: "" },
  license: { spdx: submission.license, path: facts.license.path, sha256: facts.license.sha256 },
  manifestSha256: facts.manifestSha256, access: facts.access, commands: facts.commands, cards: facts.cards,
  prerequisites: [],
  guide: { kind: "author", path: submission.guidePath, ...(submission.guideAnchor ? { anchor: submission.guideAnchor } : {}) },
  checkedOn: today,
}, null, 2));
