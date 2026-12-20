// Checks shared by `npm run deploy` and `npm run package`: ship only committed, pushed code from main,
// so whatever goes live can be matched to a commit (and rebuilt from it with `npm run verify:live`).

import { execFileSync } from "node:child_process";

const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();

export function requireReleasableTree({ allowOtherBranch = false } = {}) {
  const problems = [];
  if (git("status", "--porcelain")) problems.push("there are uncommitted changes (commit or stash them)");
  const branch = git("rev-parse", "--abbrev-ref", "HEAD");
  if (branch !== "main" && !allowOtherBranch) problems.push(`you're on "${branch}", not main`);
  try {
    git("fetch", "--quiet", "origin", "main");
    if (git("rev-parse", "HEAD") !== git("rev-parse", "origin/main") && branch === "main") {
      problems.push("main isn't the same as origin/main (push or pull first)");
    }
  } catch {
    problems.push("couldn't reach GitHub to check main is pushed");
  }
  if (problems.length) {
    console.error(`Not releasing: ${problems.join("; ")}.`);
    process.exit(1);
  }
  return { commit: git("rev-parse", "HEAD"), short: git("rev-parse", "--short", "HEAD") };
}

/** Create an annotated tag at HEAD and push it, unless it already exists. */
export function tagAndPush(name, message) {
  try {
    git("rev-parse", "--verify", "--quiet", `refs/tags/${name}`);
    console.log(`Tag ${name} already exists.`);
    return;
  } catch {
    // doesn't exist yet
  }
  git("tag", "-a", name, "-m", message);
  git("push", "--quiet", "origin", `refs/tags/${name}`);
  console.log(`Tagged ${name} and pushed it.`);
}
