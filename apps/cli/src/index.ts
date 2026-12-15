#!/usr/bin/env node
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execa } from "execa";
import pc from "picocolors";
import { Command } from "commander";
import {
  CapyRun,
  getDemoFixturePath,
  jestToVitestRecipe,
  resolveApiKey,
  startStudioServer,
  type RunEvent,
  type RunSummary,
} from "@capy/core";

const program = new Command();

program
  .name("capy")
  .description("Capy — the calm migration agent")
  .version("0.1.0");

program
  .command("demo")
  .description("Open Capy Studio and migrate the bundled legacy shop repo (33 files, 97 tests)")
  .option("--port <port>", "Studio port", "8787")
  .option("--quick", "Use the smaller legacy-checkout fixture (8 files, 26 tests)")
  .option("--no-open", "Do not open the browser")
  .action(async (options: { port: string; open: boolean; quick?: boolean }) => {
    warnIfStudioMissing();
    const studio = startStudioServer({ port: Number(options.port) });
    const targetPath = options.quick ? "demo" : "shop";
    console.log(pc.bold(pc.green("\n  Capy is awake.\n")));
    console.log(`  Studio: ${pc.cyan(studio.url)}`);
    console.log(`  Fixture: ${pc.dim(getDemoFixturePath(options.quick ? "quick" : "shop"))}\n`);
    const run = studio.startRun({
      recipeId: jestToVitestRecipe.id,
      targetPath,
    });
    console.log(`  Run: ${pc.dim(run.runId)}\n`);
    if (options.open) await openBrowser(`${studio.url}/?run=${run.runId}`);
    await new Promise<void>((resolve) => {
      run.events.subscribe((event) => {
        if (event.type === "run-end") {
          printSummary(event.summary);
          resolve();
        }
      });
    });
    console.log(pc.dim("\n  Studio is still running. Ctrl+C to stop.\n"));
    await new Promise<void>(() => {});
  });

program
  .command("run <repo>")
  .description("Run a migration headlessly")
  .option("--recipe <id>", "Migration recipe", jestToVitestRecipe.id)
  .option("--max-ai-files <n>", "Maximum files sent to Nexus Auto", "12")
  .option("--max-ai-rounds <n>", "Maximum repair rounds", "4")
  .option("--max-budget <usd>", "Maximum AI spend in USD", "2")
  .action(
    async (
      repo: string,
      options: { recipe: string; maxAiFiles: string; maxAiRounds: string; maxBudget: string },
    ) => {
      const target =
        repo === "demo" || repo === "quick"
          ? getDemoFixturePath("quick")
          : repo === "shop"
            ? getDemoFixturePath("shop")
            : path.resolve(repo);
      if (!fs.existsSync(target)) {
        console.error(pc.red(`No such directory: ${target}`));
        process.exitCode = 1;
        return;
      }
      const run = new CapyRun({
        recipeId: options.recipe,
        targetPath: target,
        maxAiFiles: Number(options.maxAiFiles),
        maxAiRounds: Number(options.maxAiRounds),
        maxBudgetUsd: Number(options.maxBudget),
      });
      run.events.subscribe((event) => printEvent(event));
      const summary = await run.start();
      printSummary(summary);
      process.exitCode = summary.success ? 0 : 1;
    },
  );

program
  .command("serve")
  .description("Run Capy Studio without starting a migration")
  .option("--port <port>", "Studio port", "8787")
  .option("--no-open", "Do not open the browser")
  .action(async (options: { port: string; open: boolean }) => {
    warnIfStudioMissing();
    const studio = startStudioServer({ port: Number(options.port) });
    console.log(`Capy Studio: ${pc.cyan(studio.url)}`);
    if (options.open) await openBrowser(studio.url);
    await new Promise<void>(() => {});
  });

program
  .command("doctor")
  .description("Check the local setup")
  .action(async () => {
    const checks: Array<[string, boolean, string]> = [];
    checks.push(["node", true, process.version]);
    try {
      const pnpm = await execa("pnpm", ["--version"], { reject: false });
      checks.push(["pnpm", pnpm.exitCode === 0, pnpm.stdout.trim()]);
    } catch {
      checks.push(["pnpm", false, "not found"]);
    }
    try {
      const key = await resolveApiKey();
      checks.push(["Fireworks key", true, `${key.slice(0, 6)}… (${key.length} chars)`]);
    } catch (error) {
      checks.push(["Fireworks key", false, error instanceof Error ? error.message : String(error)]);
    }
    checks.push(["demo fixture", fs.existsSync(getDemoFixturePath()), getDemoFixturePath()]);
    checks.push(["shop fixture", fs.existsSync(getDemoFixturePath("shop")), getDemoFixturePath("shop")]);
    checks.push(["studio build", fs.existsSync(path.resolve("apps/studio/dist/index.html")), "apps/studio/dist"]);
    for (const [name, ok, detail] of checks) {
      console.log(`${ok ? pc.green("✓") : pc.red("✗")} ${name.padEnd(16)} ${pc.dim(detail)}`);
    }
    if (checks.some(([, ok]) => !ok)) process.exitCode = 1;
  });

program
  .command("clean")
  .description("Remove local run reports and temporary workspaces")
  .action(async () => {
    const targets = [
      path.resolve(".capy"),
      path.join(os.tmpdir(), "capy-work"),
    ];
    for (const target of targets) {
      if (fs.existsSync(target)) {
        fs.rmSync(target, { recursive: true, force: true });
        console.log(`removed ${target}`);
      }
    }
  });

program.parseAsync(process.argv).catch((error) => {
  console.error(pc.red(error instanceof Error ? error.message : String(error)));
  process.exitCode = 1;
});

function printEvent(event: RunEvent): void {
  switch (event.type) {
    case "phase-start":
      console.log(`\n${pc.cyan("▸")} ${pc.bold(event.message)}`);
      break;
    case "phase-end":
      console.log(`${pc.green("✓")} ${pc.dim(event.message)}`);
      break;
    case "log":
      if (event.level === "debug") return;
      if (event.level === "warn") console.log(`${pc.yellow("!")} ${event.message}`);
      else if (event.level === "error") console.log(`${pc.red("✗")} ${event.message}`);
      else console.log(`${pc.dim("·")} ${event.message}`);
      break;
    case "file":
      console.log(`  ${stateGlyph(event.state)} ${event.path}${event.reason ? pc.dim(` — ${event.reason}`) : ""}`);
      break;
    case "tests":
      console.log(
        `  ${event.summary.success ? pc.green("tests green") : pc.yellow("tests failing")} ${event.summary.passed}/${event.summary.tests} in ${(event.summary.durationMs / 1000).toFixed(1)}s`,
      );
      break;
    case "llm":
      if (event.turn.status === "ok") {
        console.log(
          `  ${pc.magenta("Nexus Auto")} → ${pc.bold(event.turn.servedModel)} · ${event.turn.promptTokens + event.turn.completionTokens} tokens · ${pc.green(`$${event.turn.costUsd.toFixed(4)}`)}`,
        );
      }
      break;
    default:
      break;
  }
}

function printSummary(summary: RunSummary): void {
  const saved = Math.max(0, summary.llm.estimatedOpusCostUsd - summary.llm.costUsd);
  const rate = summary.llm.estimatedOpusCostUsd > 0 ? (saved / summary.llm.estimatedOpusCostUsd) * 100 : 0;
  console.log(`\n${summary.success ? pc.green(pc.bold("Capy is done: all migrated tests pass.")) : pc.yellow(pc.bold("Capy is done, with files that need a human."))}`);
  if (summary.final) {
    console.log(`  tests   ${summary.final.passed}/${summary.final.tests} passing (${summary.final.runner})`);
  }
  console.log(`  files   ${summary.files.length} touched`);
  console.log(`  AI      ${summary.llm.turns} turns, $${summary.llm.costUsd.toFixed(4)} actual, ~$${saved.toFixed(4)} saved (${rate.toFixed(1)}%)`);
  if (Object.keys(summary.llm.servedModels).length > 0) {
    console.log(`  models  ${Object.entries(summary.llm.servedModels).map(([model, count]) => `${model} ×${count}`).join(", ")}`);
  }
  if (summary.reportPath) console.log(`  report  ${summary.reportPath}`);
  if (summary.patchPath) console.log(`  patch   ${summary.patchPath}`);
  if (summary.error) console.log(`  error   ${summary.error}`);
  console.log("");
}

function stateGlyph(state: string): string {
  if (state === "needs-human") return pc.red("✗");
  if (state === "needs-ai") return pc.magenta("✦");
  if (state === "ai-ok") return pc.magenta("✓");
  if (state === "passed") return pc.green("✓");
  return pc.green("·");
}

async function openBrowser(url: string): Promise<void> {
  try {
    if (process.platform === "win32") {
      await execa("cmd", ["/c", "start", "", url], { reject: false });
    } else if (process.platform === "darwin") {
      await execa("open", [url], { reject: false });
    } else {
      await execa("xdg-open", [url], { reject: false });
    }
  } catch {
    // opening a browser is a convenience, not a requirement
  }
}

function warnIfStudioMissing(): void {
  if (!fs.existsSync(path.resolve("apps/studio/dist/index.html"))) {
    console.log(
      pc.yellow(
        "Capy Studio is not built yet. Run `pnpm build:studio` first (or `pnpm dev:studio` for the dev server).",
      ),
    );
  }
}
