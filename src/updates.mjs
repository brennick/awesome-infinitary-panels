// Compares the reviewed catalog with what is public now. It never writes: the
// report is for a person, and `refresh` applies only what needs no judgment.
import { identityOf } from "./catalog.mjs";
import { Unfit, readPinnedFacts, readRepository, readSnapshot, readTags } from "./upstream.mjs";

// Lower comes first: a withdrawal or a rights or access change cannot wait for the weekly batch.
const PRIORITY = { withdrawn: 0, rights: 1, access: 2, routine: 3 };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export async function findChanges(catalog, { fetchImpl } = {}) {
  const snapshot = await readSnapshot(fetchImpl);
  const changes = [];
  const add = (priority, id, what, extra = {}) => changes.push({ priority, id, what, ...extra });
  const listings = snapshot.index.listings;

  for (const listing of listings) {
    const panel = catalog.panels.find((p) =>
      p.listingId === listing.id || identityOf(p) === identityOf(listing));
    if (listing.withdrawn) {
      if (panel) add("withdrawn", panel.slug, `withdrawn upstream (${listing.withdrawn.reason})`, { listing });
      continue;
    }
    if (listing.kind !== "panel") continue;
    const newest = listing.versions.at(-1);
    if (!panel) {
      const known = catalog.excluded.some((e) => e.listingId === listing.id) ||
        catalog.held.some((h) => h.listingId === listing.id && h.commit === newest.commit);
      if (!known) add("routine", listing.id, `new Community panel ${newest.version}`, { listing });
      continue;
    }
    if (panel.source === "independent") {
      add("routine", panel.slug, "now listed in Community: merge into one Community entry", { listing });
      continue;
    }
    if (listing.license !== panel.license.spdx) add("rights", panel.slug, `license now ${listing.license}`, { listing });
    if (listing.repository !== panel.repository || listing.repositoryId !== panel.repositoryId) {
      add("rights", panel.slug, "repository moved or replaced: review by hand", { listing });
      continue;
    }
    if (newest.commit === panel.commit) {
      if (listing.name !== panel.name) add("routine", panel.slug, "renamed in Community", { listing, renamed: true });
      continue;
    }
    if (catalog.held.some((h) => h.listingId === listing.id && h.commit === newest.commit)) continue;
    let facts;
    try {
      facts = await readPinnedFacts({ ...panel, commit: newest.commit }, fetchImpl);
    } catch (error) {
      if (!(error instanceof Unfit || error instanceof SyntaxError)) throw error;
      add("rights", panel.slug, `new version ${newest.version} cannot be checked: ${error.message}`, { listing });
      continue;
    }
    const changed = !same(facts.access, panel.access);
    const licensed = facts.license.plainMit && panel.license.spdx === "MIT" && listing.license === "MIT";
    add(!licensed ? "rights" : changed ? "access" : "routine", panel.slug,
      `new version ${newest.version}${changed ? " with changed access" : ""}${licensed ? "" : ", license needs review"}`,
      { listing, facts, applicable: !changed && licensed && facts.version === newest.version });
  }

  for (const panel of catalog.panels) {
    if (panel.source === "community") {
      if (!listings.some((l) => l.id === panel.listingId)) {
        add("withdrawn", panel.slug, "no longer in the registry");
      }
      continue;
    }
    const repository = await readRepository(panel, fetchImpl);
    if (repository.private || repository.id !== panel.repositoryId) {
      add("withdrawn", panel.slug, "repository is private or was replaced");
      continue;
    }
    const tags = await readTags(panel, fetchImpl);
    const pinned = tags.find((tag) => tag.name === panel.release.tag);
    if (pinned?.commit !== panel.commit) add("rights", panel.slug, `release ${panel.release.tag} was moved or removed`);
    if (tags.length && tags[0].commit !== panel.commit && tags[0].name !== panel.release.tag) {
      add("routine", panel.slug, `repository has tag ${tags[0].name.slice(0, 60)}: check for a newer release`);
    }
  }
  changes.sort((a, b) => PRIORITY[a.priority] - PRIORITY[b.priority] || a.id.localeCompare(b.id));
  return { snapshot, changes };
}

/**
 * A new catalog from a whole, successful comparison: withdrawals leave at once,
 * unchanged-access versions advance, a doubt about rights withholds the entry,
 * and everything else is held for a person.
 */
export function applyChanges(catalog, { snapshot, changes }, today) {
  const next = structuredClone(catalog);
  const activeHeld = (h) => snapshot.index.listings.some((l) => l.id === h.listingId && !l.withdrawn);
  next.held = next.held.filter(activeHeld);
  for (const change of changes) {
    const panel = next.panels.find((p) => p.slug === change.id);
    const newest = change.listing?.versions.at(-1);
    if (change.priority === "withdrawn" && panel) {
      next.panels = next.panels.filter((p) => p !== panel);
      next.blocked.push({
        repositoryId: panel.repositoryId, folder: panel.folder, listingId: panel.listingId ?? panel.slug,
        reason: change.what, since: today,
      });
    } else if (change.renamed && panel) {
      panel.name = change.listing.name;
    } else if (change.applicable && panel) {
      const { facts } = change;
      Object.assign(panel, {
        name: change.listing.name, version: newest.version, commit: newest.commit, listedOn: newest.listedOn,
        manifestSha256: facts.manifestSha256, commands: facts.commands, cards: facts.cards, checkedOn: today,
        license: { spdx: panel.license.spdx, path: facts.license.path, sha256: facts.license.sha256 },
      });
      next.held = next.held.filter((h) => h.listingId !== panel.listingId);
    } else {
      if (change.priority === "rights" && panel) {
        next.panels = next.panels.filter((p) => p !== panel);
        if (!change.listing) next.excluded.push({ repository: panel.repository, reason: change.what });
      }
      if (newest && change.listing.kind === "panel") {
        next.held = next.held.filter((h) => h.listingId !== change.listing.id);
        next.held.push({ listingId: change.listing.id, commit: newest.commit, reason: change.what });
      }
    }
  }
  next.registry = { revision: snapshot.revision, committedAt: snapshot.committedAt };
  next.checkedOn = today;
  return next;
}
