// The one owner of what the reviewed catalog may hold. Submissions are data from
// strangers, so every field is allowlisted and no URL is taken as written: links
// are built here from parts that passed these rules.

export const CATEGORIES = {
  "focus-desktop": "Focus and desktop",
  "accounts-usage": "Accounts and usage",
  computers: "Computers",
  "work-progress": "Work in progress",
  "decisions-delivery": "Decisions and delivery",
};
export const SOURCES = { community: "Community", independent: "Independent" };
export const ACCESS_KINDS = {
  none: "No data reads or changes declared",
  "app-data": "Reads Infinitary data",
  service: "Uses a connected service",
  changes: "Can change tasks or settings",
};

// OSI-approved identifiers this catalog accepts; anything else is held.
export const OSI_LICENSES = [
  "0BSD", "AGPL-3.0-only", "AGPL-3.0-or-later", "Apache-2.0", "BSD-2-Clause", "BSD-3-Clause",
  "GPL-2.0-only", "GPL-2.0-or-later", "GPL-3.0-only", "GPL-3.0-or-later", "ISC",
  "LGPL-2.1-only", "LGPL-2.1-or-later", "LGPL-3.0-only", "LGPL-3.0-or-later", "MIT",
  "MPL-2.0", "Unlicense", "Zlib",
];

// Control, format and line-separator characters can reorder or hide text.
const HIDDEN = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u;
const LOGIN = "[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}";
const REPOSITORY = new RegExp(`^https://github\\.com/${LOGIN}/(?!\\.{1,2}$)(?!.*\\.git$)[A-Za-z0-9._-]{1,100}$`);
const COMMIT = /^[0-9a-f]{40}$/;
const SHA256 = /^[0-9a-f]{64}$/;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const VERSION = /^\d+(?:\.\d+){0,2}(?:-[0-9A-Za-z.-]+)?$/;
const TAG = /^[A-Za-z0-9][A-Za-z0-9._-]{0,59}$/;
const NAME_PART = /^[A-Za-z0-9._ -]{1,100}$/;

export const isSafePath = (path) =>
  typeof path === "string" && path.length <= 200 && !HIDDEN.test(path) && !path.includes("\\") &&
  path.split("/").every((part) => NAME_PART.test(part) && ![".", "..", ".git", "node_modules"].includes(part));

export const isText = (value, max) =>
  typeof value === "string" && value.length > 0 && value.length <= max &&
  value === value.trim() && !HIDDEN.test(value);

export const slugOf = (repository) => repository.slice("https://github.com/".length);
export const identityOf = (panel) => `${panel.repositoryId}:${(panel.folder ?? "").toLowerCase()}`;
const encodePath = (path) => path.split("/").map(encodeURIComponent).join("/");

export function linksOf(panel) {
  const inFolder = panel.folder ? `${encodePath(panel.folder)}/` : "";
  const blob = `${panel.repository}/blob/${panel.commit}/`;
  return {
    repository: panel.repository,
    author: `https://github.com/${panel.author}`,
    source: `${panel.repository}/tree/${panel.commit}${panel.folder ? `/${encodePath(panel.folder)}` : ""}`,
    manifest: `${blob}${inFolder}manifest.json`,
    license: `${blob}${encodePath(panel.license.path)}`,
    guide: panel.guide.kind === "community"
      ? "https://docs.getinfinitary.com/settings/#community"
      : `${blob}${encodePath(panel.guide.path)}${panel.guide.anchor ? `#${panel.guide.anchor}` : ""}`,
  };
}

// GitHub publishes a repository's site at this address unless it sets a custom domain.
export function siteOf(catalog) {
  if (!catalog.repository) return null;
  const [owner, name] = slugOf(catalog.repository).split("/");
  return `https://${owner.toLowerCase()}.github.io/${name}/`;
}

export function accessKinds(access) {
  const kinds = [];
  if (access.reads.length || access.sql.length) kinds.push("app-data");
  if (access.integrations.length) kinds.push("service");
  if (access.moves || access.settings.length) kinds.push("changes");
  return kinds.length ? kinds : ["none"];
}

function shape(value, required, optional, where, problems) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    problems.push(`${where}: must be an object`);
    return false;
  }
  for (const key of Object.keys(value)) {
    if (!required.includes(key) && !optional.includes(key)) problems.push(`${where}: unexpected field "${key.slice(0, 60)}"`);
  }
  const missing = required.filter((key) => !(key in value));
  for (const key of missing) problems.push(`${where}: missing field "${key}"`);
  return missing.length === 0;
}

const list = (value, max, test) => Array.isArray(value) && value.length <= max && value.every(test);
const words = (max) => (value) => isText(value, max);

const PANEL_FIELDS = [
  "slug", "source", "repository", "repositoryId", "folder", "name", "author", "summary",
  "categories", "tags", "version", "commit", "license", "manifestSha256", "access",
  "commands", "cards", "prerequisites", "guide", "checkedOn",
];
const PANEL_OPTIONAL = ["aliases", "listingId", "firstListedOn", "listedOn", "release"];

function panelProblems(panel, where, problems) {
  if (!shape(panel, PANEL_FIELDS, PANEL_OPTIONAL, where, problems)) return;
  const need = (ok, field) => { if (!ok) problems.push(`${where}: invalid ${field}`); };
  need(SLUG.test(panel.slug) && panel.slug.length <= 80, "slug");
  need(!panel.aliases || list(panel.aliases, 10, (a) => SLUG.test(a)), "aliases");
  need(Object.hasOwn(SOURCES, panel.source), "source");
  need(REPOSITORY.test(panel.repository), "repository (must be https://github.com/owner/name)");
  need(Number.isInteger(panel.repositoryId) && panel.repositoryId > 0, "repositoryId");
  need(panel.folder === "" || isSafePath(panel.folder), "folder");
  need(isText(panel.name, 60), "name");
  need(new RegExp(`^${LOGIN}$`).test(panel.author), "author");
  need(isText(panel.summary, 300), "summary");
  need(list(panel.categories, 3, (c) => Object.hasOwn(CATEGORIES, c)) && panel.categories.length > 0, "categories");
  need(list(panel.tags, 12, words(30)), "tags");
  need(VERSION.test(panel.version), "version");
  need(COMMIT.test(panel.commit), "commit (must be 40 lowercase hex characters)");
  need(SHA256.test(panel.manifestSha256), "manifestSha256");
  need(list(panel.commands, 20, words(80)), "commands");
  need(list(panel.cards, 20, words(80)), "cards");
  need(list(panel.prerequisites, 8, words(300)), "prerequisites");
  need(DATE.test(panel.checkedOn), "checkedOn");

  const license = panel.license;
  if (shape(license, ["spdx", "path", "sha256"], [], `${where} license`, problems)) {
    need(OSI_LICENSES.includes(license.spdx), "license (no accepted OSI-approved identifier, so the entry is held)");
    need(isSafePath(license.path), "license path");
    need(SHA256.test(license.sha256), "license sha256");
  }

  const access = panel.access;
  if (shape(access, ["reads", "sql", "moves", "settings", "integrations", "storageBytes", "offers"], [], `${where} access`, problems)) {
    need(list(access.reads, 40, words(60)), "access.reads");
    need(list(access.sql, 64, words(60)), "access.sql");
    need(typeof access.moves === "boolean", "access.moves");
    need(list(access.settings, 40, words(60)), "access.settings");
    need(access.storageBytes === null || Number.isInteger(access.storageBytes), "access.storageBytes");
    need(list(access.offers, 40, words(80)), "access.offers");
    need(list(access.integrations, 10, (i) =>
      i && typeof i === "object" && isText(i.integration, 60) && isText(i.why, 300) &&
      list(i.actions, 40, words(80)) && list(i.events, 40, words(80)) &&
      Object.keys(i).every((k) => ["integration", "actions", "events", "why"].includes(k))), "access.integrations");
  }

  const guide = panel.guide;
  if (guide?.kind === "community") {
    shape(guide, ["kind"], [], `${where} guide`, problems);
    need(panel.source === "community", "guide (only a Community entry installs through Community)");
  } else if (shape(guide, ["kind", "path"], ["anchor"], `${where} guide`, problems)) {
    need(guide.kind === "author" && isSafePath(guide.path), "guide path");
    need(guide.anchor === undefined || SLUG.test(guide.anchor), "guide anchor");
  }

  if (panel.source === "community") {
    need(SLUG.test(panel.listingId ?? ""), "listingId");
    need(DATE.test(panel.listedOn ?? "") && DATE.test(panel.firstListedOn ?? ""), "listing dates");
  } else {
    need(!panel.listingId, "listingId (independent entries have none)");
    const release = panel.release;
    if (shape(release, ["tag", "publishedOn"], [], `${where} release`, problems)) {
      need(TAG.test(release.tag) && DATE.test(release.publishedOn), "release");
    }
  }
}

/** Every reason the catalog may not be published; an empty list means it may. */
export function catalogProblems(catalog) {
  const problems = [];
  const fields = ["version", "repository", "registry", "checkedOn", "panels", "excluded", "held", "blocked"];
  if (!shape(catalog, fields, [], "catalog", problems)) return problems;
  if (catalog.version !== 1) problems.push("catalog: unknown version");
  if (catalog.repository !== null && !REPOSITORY.test(catalog.repository)) problems.push("catalog: invalid repository");
  if (!DATE.test(catalog.checkedOn)) problems.push("catalog: invalid checkedOn");
  if (!COMMIT.test(catalog.registry?.revision ?? "")) problems.push("catalog: invalid registry revision");
  for (const key of ["panels", "excluded", "held", "blocked"]) {
    if (!Array.isArray(catalog[key])) return [...problems, `catalog: ${key} must be a list`];
  }

  const seen = new Map();
  const claim = (kind, value, where) => {
    const key = `${kind} ${value}`;
    if (seen.has(key)) problems.push(`${where}: duplicate ${kind} "${value}", already used by ${seen.get(key)}`);
    else seen.set(key, where);
  };
  catalog.panels.forEach((panel, index) => {
    const where = `panel ${typeof panel?.slug === "string" ? panel.slug.slice(0, 80) : index}`;
    const before = problems.length;
    panelProblems(panel, where, problems);
    if (problems.length > before) return;
    claim("identity (repository and folder)", identityOf(panel), where);
    for (const slug of [panel.slug, ...(panel.aliases ?? [])]) claim("slug", slug, where);
    if (panel.listingId) claim("listing id", panel.listingId, where);
  });

  for (const gone of catalog.blocked) {
    const back = catalog.panels.find((panel) =>
      (gone.repositoryId && identityOf(gone) === identityOf(panel)) ||
      (gone.listingId && [panel.listingId, panel.slug, ...(panel.aliases ?? [])].includes(gone.listingId)));
    if (back) problems.push(`panel ${back.slug}: withdrawn or removed (${gone.reason}), so no source may list it`);
  }
  return problems;
}

/** Every active standalone panel in the snapshot is listed, held or excluded, and nothing else claims to be Community. */
export function coverageProblems(catalog, snapshot) {
  const problems = [];
  const listings = new Map(snapshot.listings.map((l) => [l.id, l]));
  for (const listing of snapshot.listings) {
    if (listing.kind !== "panel" || listing.withdrawn) continue;
    const newest = listing.versions.at(-1);
    const panel = catalog.panels.find((p) => p.listingId === listing.id);
    const excluded = catalog.excluded.some((e) => e.listingId === listing.id);
    const held = catalog.held.some((h) => h.listingId === listing.id && h.commit === newest.commit);
    if (!panel) {
      if (!excluded && !held) problems.push(`listing ${listing.id}: neither listed, held nor excluded`);
      continue;
    }
    if (panel.repositoryId !== listing.repositoryId || panel.repository !== listing.repository) {
      problems.push(`panel ${panel.slug}: repository differs from the registry`);
    }
    if ((panel.folder ?? "") !== (listing.folder ?? "")) problems.push(`panel ${panel.slug}: folder differs from the registry`);
    if (panel.name !== listing.name && !held) problems.push(`panel ${panel.slug}: name differs from the registry`);
    if (panel.license.spdx !== listing.license) problems.push(`panel ${panel.slug}: license differs from the registry`);
    if (!held && (panel.commit !== newest.commit || panel.version !== newest.version)) {
      problems.push(`panel ${panel.slug}: not the newest listed version, and not held`);
    }
  }
  for (const panel of catalog.panels) {
    const listing = panel.listingId && listings.get(panel.listingId);
    if (panel.source === "community" && !(listing && listing.kind === "panel" && !listing.withdrawn)) {
      problems.push(`panel ${panel.slug}: not an active Community panel in the snapshot`);
    }
    if (panel.source === "independent" && snapshot.listings.some((l) =>
      l.repositoryId === panel.repositoryId && (l.folder ?? "") === panel.folder &&
      (l.withdrawn || !catalog.held.some((h) => h.listingId === l.id)))) {
      problems.push(`panel ${panel.slug}: the registry lists it, so it belongs to Community or is withdrawn`);
    }
  }
  return problems;
}

const SUBMISSION_FIELDS = ["repository", "folder", "version", "tag", "license", "guidePath", "guideAnchor", "access"];

/** A stranger's suggestion of an independent panel: the facts asked for, and nothing else. */
export function submissionProblems(submission, catalog, snapshot) {
  const problems = [];
  if (!shape(submission, SUBMISSION_FIELDS, [], "submission", problems)) return problems;
  const need = (ok, what) => { if (!ok) problems.push(`submission: ${what}`); };
  need(REPOSITORY.test(submission.repository), "repository must be https://github.com/owner/name");
  need(submission.folder === "" || isSafePath(submission.folder), "folder must be a plain path inside the repository");
  need(VERSION.test(submission.version), "version must be a version number");
  need(TAG.test(submission.tag), "tag must name a public release");
  need(OSI_LICENSES.includes(submission.license), "license must be an accepted OSI-approved identifier");
  need(isSafePath(submission.guidePath) && submission.guidePath.endsWith(".md"), "guidePath must be a Markdown file in the repository");
  need(submission.guideAnchor === "" || SLUG.test(submission.guideAnchor), "guideAnchor must be a heading anchor or empty");
  need(isText(submission.access, 1000), "access must say in one line what the panel reads, changes and connects to");
  if (problems.length) return problems;

  const repository = submission.repository.toLowerCase();
  const folder = submission.folder.toLowerCase();
  const sameItem = (item) => item.repository?.toLowerCase() === repository && (item.folder ?? "").toLowerCase() === folder;
  need(!catalog.panels.some(sameItem), "this panel is already listed");
  const registered = snapshot.listings.find(sameItem);
  need(!registered || registered.withdrawn, "Community lists this panel; changes go to Infinitary’s registry");
  need(!registered?.withdrawn, "this panel was withdrawn");
  return problems;
}
