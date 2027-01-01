// Serves docs/ under the same path GitHub Pages will use, on this computer only.
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { root } from "./files.mjs";

const BASE = "/awesome-infinitary-panels/";
const TYPES = { html: "text/html", css: "text/css", js: "text/javascript" };
const port = Number(process.env.PORT ?? 4173);
createServer((request, response) => {
  const path = new URL(request.url, "http://localhost").pathname;
  const name = path === BASE ? "index.html" : path.startsWith(BASE) ? path.slice(BASE.length) : null;
  try {
    if (!name || !/^[a-z-]+\.(html|css|js)$/.test(name)) throw new Error("not served");
    const body = readFileSync(new URL(`docs/${name}`, root));
    response.writeHead(200, { "content-type": `${TYPES[name.split(".").pop()]}; charset=utf-8` }).end(body);
  } catch {
    response.writeHead(404).end("Not found");
  }
}).listen(port, "127.0.0.1", () => console.log(`http://127.0.0.1:${port}${BASE}`));
