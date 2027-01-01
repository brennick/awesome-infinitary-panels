// Intent: the approved plan's update, withdrawal and failed-refresh handling.
// Upstream answers are the 2026-12-31 readings with one deliberate change each.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { catalogProblems, coverageProblems } from "../src/catalog.mjs";
import { applyChanges, findChanges } from "../src/updates.mjs";

const fixture = (name) => readFileSync(new URL(`fixtures/${name}`, import.meta.url), "utf8");
const catalog = JSON.parse(fixture("catalog.json"));
const NEXT = "a".repeat(40);

function upstream({ change = () => {}, manifest = fixture("pomodoro.manifest.json"), extra } = {}) {
  const index = JSON.parse(fixture("registry-index.json"));
  change((id) => index.listings.find((l) => l.id === id));
  if (extra) index.listings.push(extra);
  return async (url) => {
    const answers = [
      [/infinitary-apps\/commits\/registry$/, { sha: catalog.registry.revision, commit: { committer: { date: catalog.registry.committedAt } } }],
      [/index\.json$/, index],
      [/\/manifest\.json$/, manifest],
      [/\/LICENSE$/, fixture("pomodoro.LICENSE")],
      [/repos\/yelenplays\/infinitary-calm-panel$/, { id: 1491868298, private: false }],
      [/infinitary-calm-panel\/tags/, [{ name: "v1.4.0", commit: { sha: "193f65e7268b9d7f69c5f69904c36a8da70218fc" } }]],
    ];
    const [, body] = answers.find(([pattern]) => pattern.test(url)) ?? [];
    assert.ok(body, `unexpected request ${url}`);
    return new Response(typeof body === "string" ? body : JSON.stringify(body));
  };
}
const newVersion = (listing) => listing("pomodoro").versions.push({ version: "1.0.1", commit: NEXT, listedOn: "2027-01-02" });
const nextManifest = (extra) => JSON.stringify({ ...JSON.parse(fixture("pomodoro.manifest.json")), version: "1.0.1", ...extra });
const run = async (options) => {
  const found = await findChanges(catalog, { fetchImpl: upstream(options) });
  return { found, next: applyChanges(catalog, found, "2027-01-02") };
};
const pomodoro = (c) => c.panels.find((p) => p.slug === "pomodoro");

test("plan: unchanged upstream reports nothing", async () => {
  assert.deepEqual((await run()).found.changes, []);
});

test("plan: a withdrawal leaves at once, is reported first and is blocked", async () => {
  const { found, next } = await run({
    change: (listing) => {
      newVersion(listing);
      listing("velocity").withdrawn = { reason: "author" };
    },
    manifest: nextManifest(),
  });
  assert.equal(found.changes[0].id, "velocity");
  assert.ok(!next.panels.some((p) => p.slug === "velocity"));
  assert.ok(next.blocked.some((b) => b.listingId === "velocity"));
});

test("plan: a version with unchanged access advances", async () => {
  const { next } = await run({ change: newVersion, manifest: nextManifest() });
  assert.deepEqual([pomodoro(next).version, pomodoro(next).commit], ["1.0.1", NEXT]);
});

test("plan: a version that asks for more is held at the reviewed one", async () => {
  const { found, next } = await run({ change: newVersion, manifest: nextManifest({ reads: ["tasks.board"] }) });
  assert.equal(found.changes[0].priority, "access");
  assert.equal(pomodoro(next).version, "1.0.0");
  assert.deepEqual(next.held.map((h) => [h.listingId, h.commit]), [["pomodoro", NEXT]]);
});

test("plan: a failed refresh leaves every published file as it was", (t) => {
  const copy = mkdtempSync(join(tmpdir(), "panels-"));
  t.after(() => rmSync(copy, { recursive: true, force: true }));
  const root = fileURLToPath(new URL("..", import.meta.url));
  for (const path of ["package.json", "src", "scripts", "data", "docs", "README.md"]) {
    cpSync(join(root, path), join(copy, path), { recursive: true });
  }
  const files = ["data/catalog.json", "data/registry-index.json", "README.md", "docs/index.html"];
  const before = files.map((f) => readFileSync(join(copy, f), "utf8"));
  const offline = "data:text/javascript,globalThis.fetch=async()=>{throw new Error('offline')}";
  const result = spawnSync(process.execPath, ["--import", offline, join(copy, "scripts/refresh.mjs")], { encoding: "utf8" });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /previous files kept: offline/);
  assert.deepEqual(files.map((f) => readFileSync(join(copy, f), "utf8")), before);
});

const published = (options) => run(options).then(({ found, next }) => ({
  next, problems: [...catalogProblems(next), ...coverageProblems(next, found.snapshot.index)],
}));

test("plan: a changed license withholds that entry and the refresh still publishes", async () => {
  const { next, problems } = await published({ change: (listing) => { listing("velocity").license = "Apache-2.0"; } });
  assert.deepEqual(problems, []);
  assert.ok(!next.panels.some((p) => p.slug === "velocity"));
  assert.ok(next.held.some((h) => h.listingId === "velocity"));
});

test("plan: a new version that cannot be read is withheld without stopping the refresh", async () => {
  const { next, problems } = await published({ change: newVersion, manifest: nextManifest({ shell: true }) });
  assert.deepEqual(problems, []);
  assert.ok(!next.panels.some((p) => p.slug === "pomodoro"));
  assert.match(next.held[0].reason, /unknown keys: shell/);
});

test("plan: an independent panel that joins Community is flagged without stopping the refresh", async () => {
  const { next, problems } = await published({
    change: (listing) => listing("pomodoro"),
    extra: {
      id: "calm", kind: "panel", name: "Calm", description: "Calm", author: "yelenplays", license: "MIT",
      repository: "https://github.com/yelenplays/infinitary-calm-panel", repositoryId: 1491868298,
      versions: [{ version: "1.4.0", commit: "193f65e7268b9d7f69c5f69904c36a8da70218fc", listedOn: "2027-01-02" }],
    },
  });
  assert.deepEqual(problems, []);
  assert.ok(next.held.some((h) => h.listingId === "calm"));
});
