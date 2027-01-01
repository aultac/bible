import { execFileSync } from "node:child_process";

const ALLOWED_PREFIX = "tools/tabernacle/";

function runGit(args: readonly string[]): string {
  return execFileSync("git", args, { encoding: "utf8" }).replace(/\r?\n$/, "");
}

function resolveBaseRef(): string {
  for (const candidate of ["origin/main", "main"]) {
    try {
      runGit(["rev-parse", "--verify", candidate]);
      return candidate;
    } catch {
      // try next candidate
    }
  }
  throw new Error("Could not resolve origin/main or main for scope comparison.");
}

function collectChangedPaths(): string[] {
  const paths = new Set<string>();
  const baseRef = resolveBaseRef();
  const mergeBase = runGit(["merge-base", baseRef, "HEAD"]);

  // Committed diff between merge-base and HEAD
  const branchDiff = runGit(["diff", "--name-only", `${mergeBase}...HEAD`]);
  for (const line of branchDiff.split("\n")) {
    const trimmed = line.trim();
    if (trimmed) paths.add(trimmed);
  }

  // Uncommitted working tree + staged + untracked files
  const statusOut = runGit(["status", "--porcelain", "-uall"]);
  for (const line of statusOut.split("\n")) {
    if (!line.trim()) continue;
    // Porcelain format: XY <path> or XY <old> -> <new>
    const rawPath = line.slice(3).trim();
    if (rawPath.includes(" -> ")) {
      const parts = rawPath.split(" -> ");
      for (const p of parts) {
        const cleaned = p.replace(/^"|"$/g, "");
        if (cleaned) paths.add(cleaned);
      }
    } else {
      const cleaned = rawPath.replace(/^"|"$/g, "");
      if (cleaned) paths.add(cleaned);
    }
  }

  return Array.from(paths).sort();
}

function main(): void {
  const changed = collectChangedPaths();
  const violations = changed.filter((p) => !p.startsWith(ALLOWED_PREFIX));

  if (violations.length > 0) {
    console.error(`SCOPE GUARD FAILED: Found ${violations.length} path(s) outside "${ALLOWED_PREFIX}":`);
    for (const v of violations) {
      console.error(`  - ${v}`);
    }
    process.exit(1);
  }

  console.log(`SCOPE GUARD PASSED: ${changed.length} changed path(s), all within "${ALLOWED_PREFIX}".`);
}

main();
