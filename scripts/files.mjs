import { readFileSync, renameSync, writeFileSync } from "node:fs";

export const root = new URL("../", import.meta.url);
export const read = (path) => readFileSync(new URL(path, root), "utf8");
export const readJson = (path) => JSON.parse(read(path));

// Rename is atomic, so an interrupted refresh leaves the previous good file.
export function write(path, text) {
  writeFileSync(new URL(`${path}.tmp`, root), text);
  renameSync(new URL(`${path}.tmp`, root), new URL(path, root));
}
