// Both published views come from here, so they cannot disagree. Output depends
// on the catalog alone: no clock and no network.
import { ACCESS_KINDS, CATEGORIES, SOURCES, accessKinds, linksOf, siteOf } from "./catalog.mjs";

const html = (value) => String(value).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
// GitHub renders raw HTML and autolinks inside Markdown, so both are neutralized.
export const md = (value) => String(value)
  .replace(/&/g, "&amp;")
  .replace(/</g, "&lt;")
  .replace(/>/g, "&gt;")
  .replace(/[\\`*_{}[\]()#+\-!|~]/g, "\\$&")
  .replace(/:\/\//g, ":\\/\\/")
  .replace(/@/g, "&#64;")
  .replace(/www\./gi, (m) => `${m.slice(0, 3)}\\.`);

const READ_WORDS = {
  "computers.resources": "computer load, memory and disk",
  "quota.snapshot": "account limits and usage",
  "tasks.board": "your task list",
  "tasks.detail": "task details",
  "batches.list": "task batches",
  "knowledge.directions": "standing directions",
  v_usage_v1: "token usage records",
  v_tasks_v1: "task records",
  v_task_events_v1: "task history",
  v_task_tags_v1: "task tags",
  v_task_links_v1: "links between tasks",
  v_task_time_v1: "time spent on tasks",
  v_projects_v1: "projects",
  v_repos_v1: "repositories",
  v_cards_v1: "cards",
  v_card_answers_v1: "your answers on cards",
  v_card_threads_v1: "card threads",
};
const named = (names) => names.map((n) => (READ_WORDS[n] ? `${READ_WORDS[n]} (${n})` : n)).join(", ");

export function accessLines(panel) {
  const { access } = panel;
  const lines = [];
  if (access.reads.length) lines.push(["Reads", named(access.reads)]);
  if (access.sql.length) lines.push(["Queries record views", named(access.sql)]);
  for (const i of access.integrations) {
    const uses = [...i.actions.map((a) => `action ${a}`), ...i.events.map((e) => `event ${e}`)].join(", ");
    lines.push(["Connected service", `${i.integration} (${uses}). Author’s reason: ${i.why}`]);
  }
  if (access.moves) lines.push(["Changes", "can move your tasks"]);
  if (access.settings.length) lines.push(["Changes", `settings on your click: ${access.settings.join(", ")}`]);
  if (access.offers.length) lines.push(["Offers to your crew", access.offers.join(", ")]);
  if (access.storageBytes) lines.push(["Keeps", `up to ${access.storageBytes} bytes of its own data`]);
  if (!lines.length) lines.push(["Data access", "no data reads, services or changes declared"]);
  if (panel.commands.length) lines.push(["Command search entries", panel.commands.join(", ")]);
  if (panel.cards.length) lines.push(["Opens cards", panel.cards.join(", ")]);
  return lines;
}

const installWords = (panel) => panel.source === "community"
  ? `In Infinitary, open Settings, then Community, search panels for “${panel.name}” and add it. Community adds its newest listed version, which may be later than the one checked here.`
  : `Follow the author’s guide for release ${panel.release.tag}. A tag can be moved, so compare what Infinitary shows with the checked commit.`;

const dates = (panel) => panel.source === "community"
  ? `First listed ${panel.firstListedOn}; this version listed ${panel.listedOn}; checked ${panel.checkedOn}`
  : `Released ${panel.release.publishedOn}; checked ${panel.checkedOn}`;

const sorted = (catalog) => [...catalog.panels].sort((a, b) =>
  a.name.localeCompare(b.name, "en") || a.slug.localeCompare(b.slug, "en"));
// A panel is printed once, under its first category; the filter matches all of them.
const groups = (catalog) => Object.entries(CATEGORIES)
  .map(([id, label]) => ({ id, label, panels: sorted(catalog).filter((p) => p.categories[0] === id) }))
  .filter((group) => group.panels.length);

const NOTICE = "This is an unofficial list. A listing means the license and declared access were read at one commit. It is not a security review or an endorsement: read a panel’s source before you add it.";
const OWNERSHIP = "Summaries are written for this directory. Each panel belongs to its author under the license linked beside it. No pictures or panel code are copied here.";

// One line per panel keeps the whole list readable where the repository is
// opened; everything else about a panel is one link away, on its card on the site.
function readme(catalog) {
  const site = siteOf(catalog);
  const listed = groups(catalog);
  const entry = (panel) => {
    const links = linksOf(panel);
    const summary = /[.!?]$/.test(panel.summary) ? panel.summary : `${panel.summary}.`;
    // No space after the summary breaks, so a narrow page wraps the author, license and details as one.
    const details = site ? `&nbsp;·&nbsp;[Details](${site}#panel-${panel.slug})` : "";
    return `- [${md(panel.name)}](${links.repository}) - ${md(summary)} By&nbsp;[${md(panel.author)}](${links.author})&nbsp;·&nbsp;[${panel.license.spdx}](${links.license})${details}`;
  };
  const pointer = site
    ? ` **Details** beside an entry opens its declared access, requirements, checked version and installation steps in the [searchable directory](${site}).`
    : "";
  const out = [
    "# Awesome Infinitary panels [![Awesome](https://awesome.re/badge.svg)](https://awesome.re)", "",
    "> Open-source panels for [Infinitary](https://github.com/infinitary-labs/infinitary-apps), from its Community list and from individually reviewed independent repositories.", "",
    NOTICE, "",
    `${catalog.panels.length} panels, last checked ${catalog.checkedOn}. If that date is more than a week old, treat the list as out of date.${pointer}`, "",
    "## Contents", "",
    ...listed.map((g) => `- [${g.label}](#${g.label.toLowerCase().replaceAll(" ", "-")})`), "",
  ];
  for (const group of listed) out.push(`## ${group.label}`, "", ...group.panels.map(entry), "");
  out.push(
    "## Contributing", "",
    "[Suggest a panel, correct an entry or ask for removal](CONTRIBUTING.md).", "",
    "## Footnotes", "",
    `- Last checked against [registry revision ${catalog.registry.revision.slice(0, 7)}](https://github.com/infinitary-labs/infinitary-apps/tree/${catalog.registry.revision}).`,
    `- ${OWNERSHIP}`, "",
  );
  return out.join("\n");
}

function card(panel) {
  const links = linksOf(panel);
  const search = [panel.name, panel.author, panel.summary, ...panel.tags]
    .join(" ").toLowerCase();
  const rows = [
    ...accessLines(panel),
    ["Before you add it", panel.prerequisites.join(" ") || "Nothing beyond Infinitary"],
    ["To install", installWords(panel)],
    ["Dates", dates(panel)],
  ];
  return `<article class="panel" id="panel-${panel.slug}" data-search="${html(search)}" data-source="${panel.source}" data-category="${panel.categories.join(" ")}" data-access="${accessKinds(panel.access).join(" ")}">
<h3><a href="#panel-${panel.slug}">${html(panel.name)}</a></h3>
<p class="meta"><span class="source">${SOURCES[panel.source]}</span> by <a href="${html(links.author)}">${html(panel.author)}</a>&nbsp;· version ${html(panel.version)} at <a href="${html(links.source)}"><code>${panel.commit.slice(0, 7)}</code></a>&nbsp;· <a href="${html(links.license)}">${panel.license.spdx} license</a></p>
<p>${html(panel.summary)}</p>
<p class="tags">${panel.categories.map((c) => `<span>${CATEGORIES[c]}</span>`).join(" ")} ${accessKinds(panel.access).map((k) => `<span>${ACCESS_KINDS[k]}</span>`).join(" ")}</p>
<details><summary>Access, requirements and installation<span class="visually-hidden"> for ${html(panel.name)}</span></summary>
<dl>${rows.map(([label, text]) => `<dt>${html(label)}</dt><dd>${html(text)}</dd>`).join("")}</dl>
</details>
<p class="links"><a href="${html(links.repository)}">Repository</a> <a href="${html(links.source)}">Checked source</a> <a href="${html(links.manifest)}">Manifest</a> <a href="${html(links.guide)}">${panel.source === "community" ? "Community guide" : "Author’s guide"}</a></p>
</article>`;
}

const select = (name, label, options) =>
  `<label>${label}<select name="${name}"><option value="">All</option>${Object.entries(options)
    .map(([value, text]) => `<option value="${value}">${html(text)}</option>`).join("")}</select></label>`;

const page = (title, body, script) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; script-src 'self'; style-src 'self'; base-uri 'none'; form-action 'none'">
<meta name="referrer" content="no-referrer">
<title>${title}</title>
<link rel="icon" href="data:,">
<link rel="stylesheet" href="site.css">
${script ? '<script src="filter.js" defer></script>\n' : ""}</head>
<body>
${body}
</body>
</html>
`;

function index(catalog) {
  return page("Awesome Infinitary panels", `<a class="skip" href="#panels">Skip to the panels</a>
<header>
<h1>Awesome Infinitary panels</h1>
<p>Open-source panels for <a href="https://github.com/infinitary-labs/infinitary-apps">Infinitary</a>, from its Community list and from individually reviewed independent repositories.</p>
<p class="notice">${NOTICE}</p>
<p class="meta">Last checked <time datetime="${catalog.checkedOn}">${catalog.checkedOn}</time>. <a href="contributing.html">Suggest, correct or remove a listing</a></p>
<p class="stale" role="status" hidden>This list has not been checked for over a week. Versions and withdrawals may be out of date.</p>
<noscript><p>Search and filters need JavaScript. Every panel is listed below, grouped by use.</p></noscript>
</header>
<form class="filters" role="search" hidden>
<label class="search">Search<input type="search" name="q" autocomplete="off" placeholder="Title, author, purpose or tag"></label>
${select("category", "Category", CATEGORIES)}
${select("source", "Source", SOURCES)}
${select("access", "Declared access", ACCESS_KINDS)}
<button type="reset">Clear filters</button>
</form>
<main id="panels" tabindex="-1">
<p class="count" role="status">${catalog.panels.length} panels</p>
<p class="empty" hidden>No panel matches. <button type="button" class="clear">Clear filters</button></p>
${groups(catalog).map((g) => `<section aria-labelledby="group-${g.id}">
<h2 id="group-${g.id}">${g.label}</h2>
<div class="grid">
${g.panels.map(card).join("\n")}
</div>
</section>`).join("\n")}
</main>
<footer><p>${OWNERSHIP}</p></footer>`, true);
}

function contributing(catalog) {
  const where = catalog.repository
    ? `<a href="${html(catalog.repository)}/issues/new/choose">Open a form in the repository</a>`
    : "Use the forms in this project’s repository. It has no public address yet";
  return page("Suggest, correct or remove a listing", `<header><p><a href="./">Back to the panels</a></p><h1>Suggest, correct or remove a listing</h1></header>
<main>
<p>${where}.</p>
<h2>Suggest a panel</h2>
<p>A new Community listing goes to <a href="https://github.com/infinitary-labs/infinitary-apps/tree/registry#list-a-panel-or-runbook">Infinitary’s registry</a>, and appears here after a check. For an independent panel, give the public repository, folder, release, license, installation guide and what the panel reads or changes.</p>
<h2>Correct or remove</h2>
<p>Authors and rights holders may ask for a correction or removal at any time. Name the panel and say what is wrong.</p>
<h2>Sensitive problems</h2>
<p>Do not describe a security or privacy problem in a public issue. Use the repository’s private vulnerability report, and report a harmful Community panel to Infinitary’s registry.</p>
</main>`, false);
}

export function outputs(catalog, read) {
  return {
    "README.md": readme(catalog),
    "docs/index.html": index(catalog),
    "docs/contributing.html": contributing(catalog),
    "docs/site.css": read("src/site/site.css"),
    "docs/filter.js": read("src/site/filter.js"),
  };
}
