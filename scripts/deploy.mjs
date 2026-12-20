// `npm run deploy`: tests, a production build and `wrangler deploy` of the relay and phone page to
// postern.dahp.io, only from committed, pushed main. Each deploy is tagged relay-<date>-<commit>, so
// anyone can rebuild exactly what is live and compare (`npm run verify:live`).

import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { requireReleasableTree, tagAndPush } from "./release-checks.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const run = (cmd, args, cwd = root) => execFileSync(cmd, args, { cwd, stdio: "inherit", env: process.env });

const { short } = requireReleasableTree();
run("npm", ["run", "build:release"]); // first: the tests include the built npm package
run("npm", ["test"]);
run("npx", ["wrangler", "deploy"], join(root, "relay"));
const date = new Date().toISOString().slice(0, 10);
tagAndPush(`relay-${date}-${short}`, `Relay and phone page deployed to postern.dahp.io on ${date}`);
