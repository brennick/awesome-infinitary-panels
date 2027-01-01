// Reads public files as data. Nothing fetched here is imported, evaluated or
// run, and only these hosts are ever contacted.
import { createHash } from "node:crypto";
import { isSafePath, slugOf } from "./catalog.mjs";

export const REGISTRY = "infinitary-labs/infinitary-apps";
const HOSTS = new Set(["api.github.com", "raw.githubusercontent.com"]);
const MAX_BYTES = 300_000;

/** The public files themselves are unfit, as opposed to a read that failed and may work later. */
export class Unfit extends Error {}

export async function fetchText(url, fetchImpl = fetch) {
  const address = new URL(url);
  if (address.protocol !== "https:" || !HOSTS.has(address.hostname) || address.username || address.port) {
    throw new Error(`refused address ${url}`);
  }
  const response = await fetchImpl(url, {
    redirect: "error",
    signal: AbortSignal.timeout(30_000),
    headers: { "user-agent": "panel-directory-check" },
  });
  if (!response.ok) {
    const Kind = response.status === 404 ? Unfit : Error;
    throw new Kind(`${url} answered ${response.status}`);
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > MAX_BYTES) throw new Unfit(`${url} is larger than ${MAX_BYTES} bytes`);
    chunks.push(chunk);
  }
  return new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks));
}

const json = async (url, fetchImpl) => JSON.parse(await fetchText(url, fetchImpl));
export const sha256 = (text) => createHash("sha256").update(text).digest("hex");

export async function readSnapshot(fetchImpl) {
  const head = await json(`https://api.github.com/repos/${REGISTRY}/commits/registry`, fetchImpl);
  if (!/^[0-9a-f]{40}$/.test(head.sha)) throw new Error("registry head is not a commit");
  const index = await json(`https://raw.githubusercontent.com/${REGISTRY}/${head.sha}/index.json`, fetchImpl);
  if (index.version !== 1 || !Array.isArray(index.listings) || index.listings.length === 0) {
    throw new Error("registry index is empty or of an unknown version");
  }
  return { revision: head.sha, committedAt: head.commit.committer.date, index };
}

const rawUrl = (panel, path) =>
  `https://raw.githubusercontent.com/${slugOf(panel.repository)}/${panel.commit}/${path.split("/").map(encodeURIComponent).join("/")}`;

const MANIFEST_KEYS = new Set([
  "api", "name", "version", "title", "placement", "order", "size", "newestLast", "presence", "cards",
  "header", "commands", "reads", "moves", "actions", "sql", "integrations", "offers", "storage", "origin",
]);

/** The access a manifest declares. A key this reader does not know could widen access, so it throws. */
export function manifestFacts(text) {
  const manifest = JSON.parse(text);
  const unknown = Object.keys(manifest).filter((key) => !MANIFEST_KEYS.has(key));
  if (unknown.length) throw new Unfit(`manifest has unknown keys: ${unknown.join(", ")}`);
  return {
    title: manifest.title,
    version: manifest.version,
    access: {
      reads: manifest.reads ?? [],
      sql: manifest.sql ?? [],
      moves: manifest.moves === true,
      settings: manifest.actions ?? [],
      integrations: (manifest.integrations ?? []).map((i) => ({
        integration: i.integration, actions: i.actions ?? [], events: i.events ?? [], why: i.why,
      })),
      storageBytes: manifest.storage?.kv?.maxBytes ?? null,
      offers: Object.keys(manifest.offers ?? {}),
    },
    commands: (manifest.commands ?? []).map((c) => c.label),
    cards: Object.values(manifest.cards ?? {}).map((c) => c.title),
  };
}

const normal = (text) => text.toLowerCase().replace(/[“”"']/g, "").replace(/\s+/g, " ").trim();
const MIT_GRANT = normal(`Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions: The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.`);

/**
 * Only the unaltered MIT text is recognized by machine: a title, copyright lines
 * and the grant. Extra terms make it ambiguous, and every other license is a
 * person's reading, so both are held.
 */
export function isPlainMit(text) {
  const [before, after, ...more] = normal(text).split(MIT_GRANT);
  if (after !== "" || more.length) return false;
  const lines = text.split("\n").map((line) => line.trim()).filter(Boolean);
  const header = lines.slice(0, lines.findIndex((line) => line.startsWith("Permission is hereby")));
  return before !== undefined && header.every((line) => /^(the )?mit license( \(mit\))?$|^copyright\b|^all rights reserved\.?$/i.test(line));
}

/** The applicable license: the panel folder's own, else the repository's. */
async function readLicense(panel, fetchImpl) {
  const paths = [...(panel.folder ? [`${panel.folder}/LICENSE`] : []), "LICENSE"];
  for (const path of paths) {
    try {
      return { path, text: await fetchText(rawUrl(panel, path), fetchImpl) };
    } catch (error) {
      if (!/answered 404/.test(error.message)) throw error;
    }
  }
  throw new Unfit("no LICENSE file at the pinned commit");
}

export async function readPinnedFacts(panel, fetchImpl) {
  if (panel.folder && !isSafePath(panel.folder)) throw new Error("unsafe folder");
  const manifestText = await fetchText(rawUrl(panel, `${panel.folder ? `${panel.folder}/` : ""}manifest.json`), fetchImpl);
  const license = await readLicense(panel, fetchImpl);
  return {
    ...manifestFacts(manifestText),
    manifestSha256: sha256(manifestText),
    license: { path: license.path, sha256: sha256(license.text), plainMit: isPlainMit(license.text) },
  };
}

export const readRepository = (panel, fetchImpl) =>
  json(`https://api.github.com/repos/${slugOf(panel.repository)}`, fetchImpl);

export async function readTags(panel, fetchImpl) {
  const tags = await json(`https://api.github.com/repos/${slugOf(panel.repository)}/tags?per_page=100`, fetchImpl);
  return tags.map((tag) => ({ name: tag.name, commit: tag.commit.sha }));
}

export async function readGuide(panel, fetchImpl) {
  return fetchText(rawUrl(panel, panel.guide.path), fetchImpl);
}
