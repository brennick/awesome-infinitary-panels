// Intent: a fix. The Check workflow's pull request step compared the default
// branch with itself, so it passed every pull request. Each test runs that step
// as written, in a shallow clone like the job's, on this repository's own files.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const text = (path) => readFileSync(join(root, path), "utf8");
const step = text(".github/workflows/check.yml").match(/^ {8}run: \|\n((?: {10}.*\n)+)/m)[1].replace(/^ {10}/gm, "");
const documented = () => JSON.parse(text("CONTRIBUTING.md").match(/```json\n([\s\S]*?)```/)[1]);

const temp = mkdtempSync(join(tmpdir(), "check-workflow-"));
after(() => rmSync(temp, { recursive: true, force: true }));
const env = {
  PATH: process.env.PATH, HOME: temp, GIT_CONFIG_NOSYSTEM: "1",
  GIT_AUTHOR_NAME: "Octocat", GIT_AUTHOR_EMAIL: "octocat@example.com",
  GIT_COMMITTER_NAME: "Octocat", GIT_COMMITTER_EMAIL: "octocat@example.com",
};

// The pull request forks from the first commit, then the default branch moves on.
function check(name, edit) {
  const origin = join(temp, name, "origin");
  const job = join(temp, name, "job");
  const runner = join(temp, name, "runner");
  const git = (...args) => execFileSync("git", args, { cwd: origin, env, encoding: "utf8", stdio: "pipe" }).trim();
  const commit = () => { git("add", "-A"); git("commit", "-qm", "change"); return git("rev-parse", "HEAD"); };
  const json = (path, value) => writeFileSync(join(origin, path), JSON.stringify(value, null, 2));
  mkdirSync(join(origin, "data/submissions"), { recursive: true });
  mkdirSync(runner);
  for (const path of ["package.json", "scripts", "src", "data"]) cpSync(join(root, path), join(origin, path), { recursive: true });
  git("init", "-q", "-b", "master");
  json("data/submissions/waiting.json", { ...documented(), repository: "https://github.com/octocat/waiting" });
  commit();
  git("checkout", "-qb", "pull");
  edit({ origin, json });
  const PULL = commit();
  git("checkout", "-q", "master");
  writeFileSync(join(origin, "later.txt"), "later\n");
  const BASE = commit();
  execFileSync("git", ["clone", "-q", "--depth=1", pathToFileURL(origin).href, job], { env, stdio: "pipe" });
  const ran = spawnSync("bash", ["-e", "-c", step], { cwd: job, env: { ...env, BASE, PULL, RUNNER_TEMP: runner }, encoding: "utf8" });
  return { status: ran.status, output: ran.stdout + ran.stderr };
}

test("fix: a pull request with the documented submission passes", () => {
  const { status, output } = check("valid", ({ json }) => json("data/submissions/clock.json", documented()));
  assert.equal(status, 0, output);
});

test("fix: a pull request's incomplete submission fails, even when it replaces the checker", () => {
  const { license, ...incomplete } = documented();
  const { status, output } = check("submission", ({ origin, json }) => {
    json("data/submissions/clock.json", incomplete);
    writeFileSync(join(origin, "scripts/check.mjs"), "process.exit(0);\n");
  });
  assert.equal(status, 1, output);
  assert.match(output, /submission: missing field "license"/);
});

test("fix: a submission renamed by a pull request is still read", () => {
  const { status, output } = check("renamed", ({ origin, json }) => {
    renameSync(join(origin, "data/submissions/waiting.json"), join(origin, "data/submissions/clock.json"));
    json("data/submissions/clock.json", { ...documented(), version: "latest" });
  });
  assert.equal(status, 1, output);
  assert.match(output, /submission: version must be a version number/);
});

test("fix: a pull request's broken catalog fails", () => {
  const { checkedOn, ...broken } = JSON.parse(text("data/catalog.json"));
  const { status, output } = check("catalog", ({ json }) => json("data/catalog.json", broken));
  assert.equal(status, 1, output);
  assert.match(output, /catalog: missing field "checkedOn"/);
});
