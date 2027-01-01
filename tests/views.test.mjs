// Intent: the approved plan's two views from one catalog, safe and repeatable,
// and the later ask that the README read as a compact Awesome list whose
// entries lead to the full details on the site.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { outputs } from "../src/render.mjs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const reviewed = () => JSON.parse(read("tests/fixtures/catalog.json"));
const CALM = "https://github.com/yelenplays/infinitary-calm-panel";
const CALM_FILES = `${CALM}/blob/193f65e7268b9d7f69c5f69904c36a8da70218fc`;

test("ask: a README entry is one line with the linked repository, summary, author, license and details", () => {
  const lines = outputs(reviewed(), read)["README.md"].split("\n");
  assert.equal(
    lines.find((line) => line.startsWith("- [Calm]")),
    `- [Calm](${CALM}) - A Pomodoro focus timer and a guided 4\\-7\\-8 breathing exercise. By&nbsp;[yelenplays](https://github.com/yelenplays)&nbsp;·&nbsp;[MIT](${CALM_FILES}/LICENSE)&nbsp;·&nbsp;[Details](https://brennick.github.io/awesome-infinitary-panels/#panel-calm)`,
  );
});

test("ask: the README is an introduction, linked Contents and one list per category, with no block per panel", () => {
  const lines = outputs(reviewed(), read)["README.md"].split("\n");
  assert.deepEqual(lines.filter((line) => line.startsWith("#")), [
    "# Awesome Infinitary panels [![Awesome](https://awesome.re/badge.svg)](https://awesome.re)",
    "## Contents",
    "## Focus and desktop",
    "## Accounts and usage",
    "## Computers",
    "## Work in progress",
    "## Decisions and delivery",
    "## Contributing",
    "## Footnotes",
  ]);
  const under = (heading) => {
    const rest = lines.slice(lines.indexOf(heading) + 1);
    return rest.slice(0, rest.findIndex((line) => line.startsWith("#"))).filter(Boolean);
  };
  assert.deepEqual(under("## Contents"), [
    "- [Focus and desktop](#focus-and-desktop)",
    "- [Accounts and usage](#accounts-and-usage)",
    "- [Computers](#computers)",
    "- [Work in progress](#work-in-progress)",
    "- [Decisions and delivery](#decisions-and-delivery)",
  ]);
  assert.deepEqual(under("## Computers").map((line) => line.slice(0, line.indexOf("]") + 1)), [
    "- [Computer load]",
    "- [Computers]",
    "- [infinitary\\-panel\\-computers]",
  ]);
});

test("ask: the README keeps the review caveats, the check date, the submission link and whose work each panel is", () => {
  const readme = outputs(reviewed(), read)["README.md"];
  for (const kept of [
    "This is an unofficial list. A listing means the license and declared access were read at one commit. It is not a security review or an endorsement: read a panel’s source before you add it.",
    "26 panels, last checked 2026-12-31. If that date is more than a week old, treat the list as out of date.",
    "[registry revision 0011183](https://github.com/infinitary-labs/infinitary-apps/tree/001118345158575929f65d3082d06caa171ef73d)",
    "[Suggest a panel, correct an entry or ask for removal](CONTRIBUTING.md)",
    "Each panel belongs to its author under the license linked beside it.",
  ]) assert.ok(readme.includes(kept), kept);
});

test("ask: README and site list the same panels, and every Details link lands on that panel's card", () => {
  const catalog = reviewed();
  const views = outputs(catalog, read);
  const found = (view, pattern) => [...view.matchAll(pattern)].map((match) => match[1]).sort();
  const slugs = catalog.panels.map((panel) => panel.slug).sort();
  assert.deepEqual(found(views["docs/index.html"], /<article class="panel" id="panel-([\w-]+)"/g), slugs);
  assert.deepEqual(found(views["README.md"], /\[Details\]\(https:\/\/brennick\.github\.io\/awesome-infinitary-panels\/#panel-([\w-]+)\)$/gm), slugs);
  assert.deepEqual(
    found(views["README.md"], /^- \[[^\]]+\]\((https:\/\/github\.com\/[^)]+)\) - /gm),
    catalog.panels.map((panel) => panel.repository).sort(),
  );
});

test("plan: a panel's card on the site links its repository, author, checked source, manifest, license and guide", () => {
  const page = outputs(reviewed(), read)["docs/index.html"];
  const card = page.slice(page.indexOf('id="panel-calm"'), page.indexOf('id="panel-clock"'));
  for (const link of [
    CALM,
    "https://github.com/yelenplays",
    `${CALM}/tree/193f65e7268b9d7f69c5f69904c36a8da70218fc`,
    `${CALM_FILES}/manifest.json`,
    `${CALM_FILES}/LICENSE`,
    `${CALM_FILES}/README.md#add-it-to-infinitary`,
  ]) assert.ok(card.includes(`href="${link}"`), link);
});

test("plan: the output depends on the catalog's content, not its order", () => {
  const shuffled = reviewed();
  shuffled.panels.reverse();
  assert.deepEqual(outputs(shuffled, read), outputs(reviewed(), read));
});

test("plan: submitted text is inert in HTML and Markdown", () => {
  const catalog = reviewed();
  Object.assign(catalog.panels[0], {
    summary: '<img src=x onerror=alert(1)> [run](javascript:alert(1)) https://example.invalid @everyone "',
    name: '"><script>x</script>',
  });
  const views = outputs(catalog, read);
  assert.doesNotMatch(views["docs/index.html"], /<img|<script>x/);
  assert.doesNotMatch(views["README.md"], /<img|<script|\[run\]\(|https:\/\/example\.invalid|@everyone/);
});

test("plan: the site loads nothing from another host", () => {
  const page = outputs(reviewed(), read)["docs/index.html"];
  const loaded = [...page.matchAll(/<(?:script|img|iframe|link)\b[^>]*?(?:src|href)="([^"]*)"/g)].map((m) => m[1]);
  assert.deepEqual(loaded, ["data:,", "site.css", "filter.js"]);
});

test("plan: searching focus finds Pomodoro and Calm, not every panel in a category", () => {
  const page = outputs(reviewed(), read)["docs/index.html"];
  const found = [...page.matchAll(/id="panel-([\w-]+)" data-search="([^"]*)"/g)]
    .filter(([, , text]) => text.includes("focus")).map(([, slug]) => slug).sort();
  assert.deepEqual(found, ["calm", "pomodoro"]);
});
