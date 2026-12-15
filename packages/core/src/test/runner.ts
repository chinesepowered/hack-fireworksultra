import fs from "node:fs/promises";
import path from "node:path";
import { execa, type ResultPromise } from "execa";
import type { TestSummary } from "../types.js";
import { truncate } from "../util/paths.js";

type JestLikeResults = {
  success?: boolean;
  numTotalTestSuites?: number;
  numTotalTests?: number;
  numPassedTests?: number;
  numFailedTests?: number;
  numPendingTests?: number;
  testResults?: Array<{
    name?: string;
    status?: string;
    message?: string;
    assertionResults?: Array<{
      fullName?: string;
      status?: string;
      failureMessages?: string[];
    }>;
  }>;
};

export type RunTestOptions = {
  cwd: string;
  runner: "jest" | "vitest";
  resultsFile: string;
  timeoutMs?: number;
  onOutput?: (chunk: string) => void;
};

export async function runTests(options: RunTestOptions): Promise<TestSummary> {
  const args =
    options.runner === "jest"
      ? [
          "--config.verify-deps-before-run=false",
          "exec",
          "jest",
          "--json",
          `--outputFile=${options.resultsFile}`,
          "--silent",
          "--colors=false",
        ]
      : [
          "--config.verify-deps-before-run=false",
          "exec",
          "vitest",
          "run",
          "--reporter=default",
          "--reporter=json",
          `--outputFile=${options.resultsFile}`,
        ];

  const startedAt = Date.now();
  const child = execa("pnpm", args, {
    cwd: options.cwd,
    reject: false,
    timeout: options.timeoutMs ?? 420_000,
  }) as ResultPromise;

  const forward = (stream: NodeJS.ReadableStream | null) => {
    if (!stream) return;
    stream.on("data", (chunk: Buffer) => {
      options.onOutput?.(chunk.toString());
    });
  };
  forward(child.stdout);
  forward(child.stderr);

  const result = await child;
  const durationMs = Date.now() - startedAt;
  const raw = await readResults(options.resultsFile);

  if (!raw) {
    return {
      runner: options.runner,
      command: `pnpm ${args.join(" ")}`,
      durationMs,
      suites: 0,
      tests: 0,
      passed: 0,
      failed: 0,
      pending: 0,
      success: false,
      failedFiles: [],
      consoleError: truncate(
        `${result.stdout ?? ""}\n${result.stderr ?? ""}`.trim() ||
          "Test runner produced no results file.",
        4000,
      ),
    };
  }

  const failedFiles = (raw.testResults ?? [])
    .filter((suite) => suite.status === "failed")
    .map((suite) => suite.name)
    .filter((name): name is string => Boolean(name))
    .map((name) => normalizePath(name, options.cwd));

  return {
    runner: options.runner,
    command: `pnpm ${args.join(" ")}`,
    durationMs,
    suites: raw.testResults?.length ?? raw.numTotalTestSuites ?? 0,
    tests: raw.numTotalTests ?? 0,
    passed: raw.numPassedTests ?? 0,
    failed: raw.numFailedTests ?? 0,
    pending: raw.numPendingTests ?? 0,
    success: Boolean(raw.success),
    failedFiles,
  };
}

async function readResults(resultsFile: string): Promise<JestLikeResults | undefined> {
  try {
    const text = await fs.readFile(resultsFile, "utf8");
    return JSON.parse(text) as JestLikeResults;
  } catch {
    return undefined;
  }
}

function normalizePath(absolute: string, cwd: string): string {
  const rel = path.relative(cwd, absolute).split(path.sep).join("/");
  return rel || absolute;
}

export async function installDependencies(
  cwd: string,
  onOutput?: (chunk: string) => void,
  options: { timeoutMs?: number; frozen?: boolean } = {},
): Promise<void> {
  const frozenArgs = options.frozen ? ["--frozen-lockfile"] : ["--no-frozen-lockfile"];
  const forward = (stream: NodeJS.ReadableStream | null) => {
    if (!stream) return;
    stream.on("data", (chunk: Buffer) => onOutput?.(chunk.toString()));
  };
  const runInstall = async (extraArgs: string[]) => {
    const child = execa(
      "pnpm",
      [
        "install",
        "--ignore-workspace",
        "--prefer-offline",
        ...frozenArgs,
        "--config.strict-dep-builds=false",
        ...extraArgs,
      ],
      { cwd, reject: false, timeout: options.timeoutMs ?? 600_000 },
    ) as ResultPromise;
    forward(child.stdout);
    forward(child.stderr);
    return child;
  };

  let result = await runInstall([]);
  // Some repos ship lifecycle scripts that assume a specific environment
  // (husky's `prepare`, postinstall scaffolds). The migration does not need
  // them, so fall back to a script-less install instead of giving up.
  if (result.exitCode !== 0) {
    onOutput?.("\n[pnpm] install failed once; retrying with --ignore-scripts\n");
    result = await runInstall(["--ignore-scripts"]);
  }
  if (result.exitCode !== 0) {
    throw new Error(
      `pnpm install failed (exit ${result.exitCode}):\n${truncate(String(result.stderr || result.stdout || ""), 4000)}`,
    );
  }
}

export async function readFailureOutput(
  resultsFile: string,
  relativePath: string,
  workPath: string,
): Promise<string> {
  const raw = await readResults(resultsFile);
  if (!raw?.testResults) return "The test runner reported a failure, but did not include details.";
  const suite = raw.testResults.find((candidate) => {
    if (!candidate.name) return false;
    return normalizePath(candidate.name, workPath) === relativePath;
  });
  if (!suite) return "The test runner reported a failure, but did not include details for this file.";
  const parts: string[] = [];
  if (suite.message) parts.push(suite.message);
  for (const assertion of suite.assertionResults ?? []) {
    if (assertion.status !== "failed") continue;
    parts.push(`● ${assertion.fullName ?? "(unknown test)"}`);
    for (const message of assertion.failureMessages ?? []) {
      parts.push(message);
    }
  }
  return parts.join("\n\n") || "The suite failed without an assertion message.";
}
