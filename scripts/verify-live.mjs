// `npm run verify:live`: rebuild the phone page from this checkout and compare every file, byte for
// byte, with what postern.dahp.io serves now. Check out a deploy tag (relay-<date>-<commit>) first to
// confirm the live site is exactly that commit.
//
//   npm run verify:live
//   PT_RESOLVE=104.21.43.5 npm run verify:live   # connect to this IP (when local DNS blocks the name)

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import https from "node:https";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const HOST = "postern.dahp.io";
execFileSync("npm", ["run", "build:release"], { cwd: root, stdio: "ignore" });

const publicDir = join(root, "relay/public");
const files = readdirSync(publicDir, { recursive: true })
  .filter((f) => /\.\w+$/.test(f) && !f.startsWith("_"))
  .sort();

const lookup = process.env.PT_RESOLVE
  ? (_host, opts, cb) => (opts?.all ? cb(null, [{ address: process.env.PT_RESOLVE, family: 4 }]) : cb(null, process.env.PT_RESOLVE, 4))
  : undefined;

function get(path) {
  return new Promise((resolve, reject) => {
    https
      .get({ host: HOST, path, lookup, servername: HOST, headers: { "Cache-Control": "no-cache" } }, (res) => {
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => resolve({ status: res.statusCode, body: Buffer.concat(chunks) }));
      })
      .on("error", reject);
  });
}

const sha = (b) => createHash("sha256").update(b).digest("hex");
let differ = 0;
for (const f of files) {
  // Pages are served without ".html" (Cloudflare redirects /x.html to /x).
  const path = f === "index.html" ? "/" : f.endsWith(".html") ? `/${f.slice(0, -5)}` : `/${f}`;
  const { status, body } = await get(path);
  const same = status === 200 && sha(body) === sha(readFileSync(join(publicDir, f)));
  if (!same) {
    differ++;
    console.log(`DIFFERENT  ${path} (HTTP ${status})`);
  }
}
const commit = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
if (differ) {
  console.log(`\n${differ} of ${files.length} files differ from a build of ${commit}.`);
  process.exit(1);
}
console.log(`All ${files.length} files on ${HOST} match a build of ${commit}.`);
