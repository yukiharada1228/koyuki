import { createServer } from "node:http";
import { readFileSync, existsSync, statSync } from "node:fs";
import { resolve, extname, sep } from "node:path";
const root = resolve(import.meta.dirname, "../.build/website");
const port = Number(process.env.PORT || 4173);
createServer((request, response) => {
  let path;
  try {
    path = decodeURIComponent(
      new URL(request.url, "http://localhost").pathname,
    );
  } catch {
    response.writeHead(400);
    response.end();
    return;
  }
  let file = resolve(root, "." + path);
  if (file !== root && !file.startsWith(root + sep)) {
    response.writeHead(403);
    response.end();
    return;
  }
  if (existsSync(file) && statSync(file).isDirectory())
    file = resolve(file, "index.html");
  const found = existsSync(file) && statSync(file).isFile();
  if (!found) file = resolve(root, "404.html");
  const type =
    {
      ".html": "text/html; charset=utf-8",
      ".js": "text/javascript; charset=utf-8",
      ".css": "text/css; charset=utf-8",
      ".svg": "image/svg+xml",
      ".png": "image/png",
      ".woff2": "font/woff2",
      ".md": "text/plain; charset=utf-8",
      ".ts": "text/plain; charset=utf-8",
      ".tsx": "text/plain; charset=utf-8",
      ".sql": "text/plain; charset=utf-8",
      ".json": "application/json; charset=utf-8",
    }[extname(file)] || "application/octet-stream";
  let body;
  try {
    body = readFileSync(file);
  } catch (error) {
    // A docs build preserves the previous tree before emitting the next one.
    if (error.code !== "ENOENT") throw error;
    response.writeHead(503, {
      "Content-Type": "text/plain; charset=utf-8",
      "Retry-After": "1",
    });
    response.end("Documentation is being rebuilt. Please retry shortly.");
    return;
  }
  response.writeHead(found ? 200 : 404, {
    "Content-Type": type,
    "X-Content-Type-Options": "nosniff",
  });
  response.end(body);
}).listen(port, "127.0.0.1", () =>
  console.log(`Koyuki docs: http://127.0.0.1:${port}`),
);
