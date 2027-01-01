// Asks every external link in the built page and README for an answer.
import { read } from "./files.mjs";

const HOSTS = new Set(["github.com", "docs.getinfinitary.com"]);
const found = `${read("docs/index.html")}\n${read("README.md")}`.matchAll(/https:\/\/[^\s"<>()]+/g);
const links = [...new Set([...found].map((m) => m[0].replaceAll("&amp;", "&").split("#")[0].replace(/[.,]$/, "")))];
let broken = 0;
for (let i = 0; i < links.length; i += 8) {
  await Promise.all(links.slice(i, i + 8).map(async (link) => {
    let answer = "refused host";
    if (HOSTS.has(new URL(link).hostname)) {
      try {
        const response = await fetch(link, { method: "HEAD", signal: AbortSignal.timeout(30_000) });
        if (response.ok) return;
        answer = response.status;
      } catch (error) {
        answer = error.message;
      }
    }
    broken += 1;
    console.error(`${answer} ${link}`);
  }));
}
console.log(`${links.length - broken} of ${links.length} links answered`);
process.exitCode = broken ? 1 : 0;
