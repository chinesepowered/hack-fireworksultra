import fs from "node:fs";
import path from "node:path";
import type { RunSummary } from "../types.js";

export type ReportPaths = {
  reportPath: string;
  patchPath: string;
  jsonPath: string;
};

export function writeReports(runDir: string, summary: RunSummary): ReportPaths {
  fs.mkdirSync(runDir, { recursive: true });
  const reportPath = path.join(runDir, "report.md");
  const patchPath = path.join(runDir, "capy.patch");
  const jsonPath = path.join(runDir, "capy-report.json");

  const patch = summary.files
    .map((file) => file.diff ?? "")
    .filter((diff) => diff.trim().length > 0)
    .join("\n");
  fs.writeFileSync(patchPath, patch, "utf8");
  fs.writeFileSync(jsonPath, `${JSON.stringify(summary, null, 2)}\n`, "utf8");
  fs.writeFileSync(reportPath, renderMarkdown(summary, patchPath), "utf8");
  return { reportPath, patchPath, jsonPath };
}

export function savingsNumbers(summary: RunSummary): {
  costUsd: number;
  opusCostUsd: number;
  savedUsd: number;
  savingsRate: number;
} {
  const costUsd = summary.llm.costUsd;
  const opusCostUsd = summary.llm.estimatedOpusCostUsd;
  const savedUsd = Math.max(0, opusCostUsd - costUsd);
  const savingsRate = opusCostUsd > 0 ? savedUsd / opusCostUsd : 0;
  return { costUsd, opusCostUsd, savedUsd, savingsRate };
}

function renderMarkdown(summary: RunSummary, patchPath: string): string {
  const { costUsd, opusCostUsd, savedUsd, savingsRate } = savingsNumbers(summary);
  const elapsed = summary.finishedAt ? (summary.finishedAt - summary.startedAt) / 1000 : 0;
  const baseline = summary.baseline;
  const final = summary.final;
  const codemodFiles = summary.files.filter((file) => file.notes.length > 0 && file.state !== "needs-human").length;
  const aiFiles = summary.files.filter((file) => file.attempts > 0).length;
  const needsHuman = summary.files.filter((file) => file.state === "needs-human");

  const lines: string[] = [];
  lines.push(`# Capy migration report`);
  lines.push("");
  lines.push(`**Run:** \`${summary.runId}\`  `);
  lines.push(`**Recipe:** ${summary.recipeId}  `);
  lines.push(`**Source:** \`${summary.sourcePath}\`  `);
  lines.push(`**Workspace:** \`${summary.workPath}\` (${summary.mode})  `);
  const preExistingCount = summary.files.filter(
    (file) => file.state === "needs-human" && file.reason?.includes("pre-existing"),
  ).length;
  lines.push(
    `**Result:** ${
      summary.success
        ? preExistingCount > 0
          ? `✅ All migrated files pass (${preExistingCount} pre-existing failure${preExistingCount === 1 ? "" : "s"} flagged)`
          : "✅ All migrated tests pass"
        : "⚠️ Migration finished with files that need a human"
    }  `,
  );
  lines.push(`**Elapsed:** ${elapsed.toFixed(1)}s`);
  lines.push("");

  lines.push(`## Tests`);
  lines.push("");
  lines.push(`| | Runner | Suites | Tests | Passed | Failed |`);
  lines.push(`| --- | --- | ---: | ---: | ---: | ---: |`);
  if (baseline) {
    lines.push(`| Before | ${baseline.runner} | ${baseline.suites} | ${baseline.tests} | ${baseline.passed} | ${baseline.failed} |`);
  }
  if (final) {
    lines.push(`| After | ${final.runner} | ${final.suites} | ${final.tests} | ${final.passed} | ${final.failed} |`);
  }
  lines.push("");

  lines.push(`## How the work was split`);
  lines.push("");
  lines.push(`- **Deterministic codemods:** ${codemodFiles} files touched without spending a single token`);
  lines.push(
    `- **Nexus Auto:** ${aiFiles} file${aiFiles === 1 ? "" : "s"} repaired across ${summary.llm.turns} turn${summary.llm.turns === 1 ? "" : "s"}`,
  );
  lines.push(`- **Needs a human:** ${needsHuman.length} file${needsHuman.length === 1 ? "" : "s"}`);
  lines.push("");

  const preExisting = needsHuman.filter((file) => file.reason?.includes("pre-existing"));
  if (preExisting.length > 0) {
    lines.push(
      `> ${preExisting.length} file${preExisting.length === 1 ? "" : "s"} already failed under Jest before the migration. Capy detected this at the baseline and did not spend tokens on it.`,
    );
    lines.push("");
  }

  if (needsHuman.length > 0) {
    lines.push(`### Files that need a human`);
    lines.push("");
    for (const file of needsHuman) {
      lines.push(`- \`${file.path}\` — ${file.reason ?? "still failing after the AI repair budget"}`);
    }
    lines.push("");
  }

  lines.push(`## Nexus Auto usage`);
  lines.push("");
  lines.push(`| Metric | Value |`);
  lines.push(`| --- | ---: |`);
  lines.push(`| Turns | ${summary.llm.turns} |`);
  lines.push(`| Prompt tokens | ${summary.llm.promptTokens.toLocaleString("en-US")} |`);
  lines.push(`| Completion tokens | ${summary.llm.completionTokens.toLocaleString("en-US")} |`);
  lines.push(`| Actual cost (Fireworks) | $${costUsd.toFixed(4)} |`);
  lines.push(`| Same tokens on Claude Opus 5.5 (estimate) | $${opusCostUsd.toFixed(4)} |`);
  lines.push(`| Estimated savings | $${savedUsd.toFixed(4)} (${(savingsRate * 100).toFixed(1)}%) |`);
  lines.push("");
  lines.push(`Models served by Nexus Auto:`);
  lines.push("");
  for (const [model, count] of Object.entries(summary.llm.servedModels)) {
    lines.push(`- \`${model}\`: ${count} turn${count === 1 ? "" : "s"}`);
  }
  lines.push("");

  lines.push(`## Files`);
  lines.push("");
  lines.push(`| File | State | AI attempts | Notes |`);
  lines.push(`| --- | --- | ---: | --- |`);
  for (const file of summary.files) {
    const notes = [...(file.reason ? [file.reason] : []), ...file.notes]
      .slice(0, 3)
      .join("; ")
      .replace(/\|/g, "\\|");
    lines.push(`| \`${file.path}\` | ${file.state} | ${file.attempts} | ${notes} |`);
  }
  lines.push("");

  lines.push(`## Apply the result`);
  lines.push("");
  if (summary.mode === "worktree") {
    lines.push(`The migration is checked out in a separate git worktree: \`${summary.workPath}\`.`);
    lines.push(`Review it there, or export the patch: \`git apply "${patchPath}"\`.`);
  } else {
    lines.push(`The source directory was never modified. The migrated copy lives at \`${summary.workPath}\`.`);
    lines.push(`Apply the patch to your repo with: \`git apply "${patchPath}"\`.`);
  }
  lines.push("");
  lines.push(`> Savings are an estimate using Nexus's published method: the same token counts priced at Claude Opus 5.5 list prices, compared with the actual cost returned by the Fireworks API.`);
  lines.push("");
  return lines.join("\n");
}
