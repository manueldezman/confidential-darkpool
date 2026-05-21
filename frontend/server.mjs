import { createReadStream, existsSync } from "fs";
import { extname, join, normalize, resolve } from "path";
import { createServer } from "http";

const root = resolve(import.meta.dirname);
const repoRoot = resolve(root, "..");
const port = Number(process.env.PORT || 5173);

const vendor = new Map([
  ["/vendor/ethers.js", join(repoRoot, "node_modules", "ethers", "dist", "ethers.js")],
  [
    "/vendor/relayer-sdk-js.js",
    join(repoRoot, "node_modules", "@zama-fhe", "relayer-sdk", "bundle", "relayer-sdk-js.js"),
  ],
]);

const contentTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
};

function fileForUrl(url) {
  const pathname = new URL(url, "http://localhost").pathname;
  if (vendor.has(pathname)) return vendor.get(pathname);

  const requested = pathname === "/" ? "/index.html" : pathname;
  const file = normalize(join(root, requested));
  if (!file.startsWith(root)) return null;
  return file;
}

createServer((request, response) => {
  const file = fileForUrl(request.url || "/");
  if (!file || !existsSync(file)) {
    response.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
    response.end("Not found");
    return;
  }

  response.writeHead(200, { "content-type": contentTypes[extname(file)] || "application/octet-stream" });
  createReadStream(file).pipe(response);
}).listen(port, () => {
  console.log(`Confidential Dark Pool frontend: http://localhost:${port}`);
});
