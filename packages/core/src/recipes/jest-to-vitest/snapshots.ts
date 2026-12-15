import fs from "node:fs";
import path from "node:path";
import type { RunEvent } from "../../types.js";
import { makeDiff } from "../../util/diff.js";
import { walkFiles } from "../../util/fs.js";
import { relativeTo } from "../../util/paths.js";

type AssertionResult = {
  fullName?: string;
  title?: string;
  ancestorTitles?: string[];
};

type JestResults = {
  testResults?: Array<{
    assertionResults?: AssertionResult[];
  }>;
};

export type SnapshotSummary = {
  path: string;
  rewritten: number;
  unmatched: number;
};

export async function migrateSnapshotKeys(
  workPath: string,
  baselineResultsFile: string,
  emit: (event: RunEvent) => void,
): Promise<SnapshotSummary[]> {
  let results: JestResults | undefined;
  try {
    results = JSON.parse(fs.readFileSync(baselineResultsFile, "utf8")) as JestResults;
  } catch {
    return [];
  }

  // Jest snapshot keys look like `describe1 describe2 test title 1`.
  // Vitest snapshot keys look like `describe1 > describe2 > test title 1`.
  // The baseline Jest results tell us exactly which titles make up each key.
  const vitestBaseByJestBase = new Map<string, string>();
  for (const suite of results.testResults ?? []) {
    for (const assertion of suite.assertionResults ?? []) {
      const titles = [...(assertion.ancestorTitles ?? []), assertion.title ?? ""].filter(Boolean);
      if (titles.length < 2) continue;
      const jestBase = titles.join(" ");
      const vitestBase = titles.join(" > ");
      if (!vitestBaseByJestBase.has(jestBase)) {
        vitestBaseByJestBase.set(jestBase, vitestBase);
      }
    }
  }
  if (vitestBaseByJestBase.size === 0) return [];

  const allFiles = await walkFiles(workPath);
  const snapFiles = allFiles.filter(
    (file) => file.split(path.sep).includes("__snapshots__") && file.endsWith(".snap"),
  );
  const summary: SnapshotSummary[] = [];

  for (const snapFile of snapFiles) {
    const before = fs.readFileSync(snapFile, "utf8");
    let rewritten = 0;
    let unmatched = 0;
    const after = before.replace(/exports\[`([^`]*)`\]/g, (match, key: string) => {
      const counterMatch = /^(.*) (\d+)$/.exec(key);
      if (!counterMatch) {
        unmatched += 1;
        return match;
      }
      const [, jestBase, counter] = counterMatch;
      const vitestBase = vitestBaseByJestBase.get(jestBase ?? "");
      if (!vitestBase) {
        unmatched += 1;
        return match;
      }
      rewritten += 1;
      return `exports[\`${vitestBase} ${counter}\`]`;
    });
    if (rewritten === 0) continue;
    fs.writeFileSync(snapFile, after, "utf8");
    const rel = relativeTo(workPath, snapFile);
    const info = makeDiff(rel, before, after);
    emit({ type: "diff", path: rel, diff: info.diff, added: info.added, removed: info.removed });
    emit({
      type: "file",
      path: rel,
      state: "codemod-ok",
      notes: [`rewrote ${rewritten} Jest snapshot keys for Vitest`],
    });
    summary.push({ path: rel, rewritten, unmatched });
  }
  return summary;
}
