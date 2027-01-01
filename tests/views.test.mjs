// Intent: the approved plan's two views from one catalog, safe and repeatable.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { linksOf } from "../src/catalog.mjs";
import { outputs } from "../src/render.mjs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const reviewed = () => JSON.parse(read("tests/fixtures/catalog.json"));

test("plan: README and site carry the same panels, links, versions and licenses", () => {
  const catalog = reviewed();
  const views = outputs(catalog, read);
  for (const panel of catalog.panels) {
    for (const view of [views["README.md"], views["docs/index.html"]]) {
      assert.ok(view.includes(`id="panel-${panel.slug}"`), panel.slug);
      for (const [name, link] of Object.entries(linksOf(panel))) assert.ok(view.includes(link), `${panel.slug} ${name}`);
    }
  }
  const linked = (view) => new Set(view.match(/github\.com\/[\w.-]+\/[\w.-]+\/tree\/[0-9a-f]{40}/g)
    .filter((link) => !link.includes("/infinitary-apps/")));
  assert.deepEqual(linked(views["README.md"]), linked(views["docs/index.html"]));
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
