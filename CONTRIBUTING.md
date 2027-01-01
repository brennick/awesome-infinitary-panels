# Contributing

This directory holds facts about panels, not panels. Nothing from a listed repository is ever built, imported or run here.

## Suggest a panel

A panel not yet in Infinitary's Community list can be shared there: follow [the registry's guide](https://github.com/infinitary-labs/infinitary-apps/tree/registry#list-a-panel-or-runbook). It appears here after the next check.

For a panel listed only here, open the **Suggest a panel** form, or a pull request that adds one file, `data/submissions/<name>.json`:

```json
{
  "repository": "https://github.com/octocat/clock",
  "folder": "",
  "version": "1.0.0",
  "tag": "v1.0.0",
  "license": "MIT",
  "guidePath": "README.md",
  "guideAnchor": "install",
  "access": "Reads nothing, changes nothing and connects to no service."
}
```

A panel is eligible when it is standalone, in a public GitHub repository, released under a tag, under an OSI-approved license in a `LICENSE` file, with an installation guide and a `manifest.json` at the same commit. Missing, unclear or conflicting license terms hold the entry until the author clarifies them. A public repository alone grants no right to reuse it.

## Correct or remove

Open the **Correct or remove** form. Authors and rights holders may ask for removal at any time.

Do not describe a security or privacy problem in a public issue: see [SECURITY.md](SECURITY.md).

## For maintainers

Node.js 22 or later, no install.

| Command | What it does |
| --- | --- |
| `npm test` | Tests |
| `npm run check` | Validates the catalog, its coverage of the registry snapshot and that `README.md` and `docs/` are current |
| `npm run build` | Writes `README.md` and `docs/` from `data/catalog.json` |
| `npm run intake -- data/submissions/<name>.json` | Drafts an entry from a submission's pinned files |
| `npm run verify` | Re-reads every entry's pinned files, license, repository and release |
| `npm run updates` | Read-only: reports what changed upstream. Exit 0 none, 2 review needed, 1 check failed |
| `npm run refresh` | Applies a comparison to the local files |
| `npm run links` | Asks every external link for an answer |
| `npm run serve` | Previews the site on this computer under its Pages path |

### Adding an independent entry

1. Read the submission's diff and open the repository.
2. Run `npm run intake`, then write the summary in your own words, and fill categories, tags, prerequisites and the release date. Add the entry to `data/catalog.json`.
3. Read the license and the installation guide at that commit.
4. Run `npm run build`, `npm run check` and `npm run verify -- <slug>`, then delete the submission file.

Summaries are our own words. Entries are text only: add a picture only with documented image rights or the author's explicit permission, attribution, any required notice and nothing personal in it.

### Identity

An entry is one repository id and folder, whatever its name or address. A panel that joins Community becomes that one Community entry: keep the old slug in `aliases`. Review forks and moved repositories by hand. A withdrawn or removed panel goes in `blocked`, and no source may list it again.

### Updates

The scheduled workflow only reads and reports. Handle withdrawals, rights complaints and changed access at once; batch other changes weekly. `npm run refresh` removes withdrawn entries, advances versions whose access and license are unchanged, takes an entry down while its license, repository or newest files are in doubt, and holds everything else at the reviewed version until a person updates it. A new Community panel is held until someone writes its entry and removes it from `held`. If any read fails, nothing is written and the site keeps the last good list, with its check date; the page warns once that date is over a week old.

GitHub pauses scheduled workflows in a repository with no activity for 60 days. Run **Check for upstream changes** by hand, or `npm run updates` locally.
