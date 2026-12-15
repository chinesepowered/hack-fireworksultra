import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execa } from "execa";
import { prepareWorkspace } from "../git/workspace.js";
import { MissingApiKeyError, NexusAutoClient, resolveApiKey } from "../llm/nexus.js";
import { jestToVitestRecipe } from "../recipes/jest-to-vitest/recipe.js";
import { buildRepairMessages } from "../recipes/jest-to-vitest/prompts.js";
import { extractProposedFile } from "../recipes/jest-to-vitest/validate.js";
import { writeReports } from "../report/report.js";
import {
  installDependencies,
  readFailureOutput,
  runTests,
} from "../test/runner.js";
import type {
  FileRecord,
  LlmTurn,
  Phase,
  RunEvent,
  RunOptions,
  RunSummary,
  TestSummary,
} from "../types.js";
import { makeDiff } from "../util/diff.js";
import { EventBus } from "../util/eventbus.js";
import { newRunId } from "../util/id.js";
import { sanitizeSegment } from "../util/paths.js";

export type RunStatus = "running" | "success" | "failed" | "aborted";

export type RunSnapshot = {
  runId: string;
  status: RunStatus;
  recipeId: string;
  sourcePath: string;
  workPath: string;
  mode: "copy" | "worktree";
  startedAt: number;
  finishedAt?: number;
  summary: RunSummary;
  events: RunEvent[];
};

const DEFAULTS = {
  maxAiFiles: 12,
  maxAiRounds: 4,
  maxAiAttemptsPerFile: 3,
  maxBudgetUsd: 2,
};

export class CapyRun {
  readonly runId = newRunId();
  readonly events = new EventBus<RunEvent>();
  readonly history: RunEvent[] = [];
  status: RunStatus = "running";

  private readonly options: Required<Omit<RunOptions, "headless">>;
  private readonly runDir: string;
  private workPath = "";
  private mode: "copy" | "worktree" = "copy";
  private summary: RunSummary;
  private readonly fileMap = new Map<string, FileRecord>();
  private reasonsByFile: Record<string, string[]> = {};
  private vitestConfig = "";
  private readonly llmTurns: LlmTurn[] = [];
  private readonly baselineFailed = new Set<string>();
  private readonly aiAttempts = new Map<string, number>();
  private spentUsd = 0;
  private client?: NexusAutoClient;
  private aborted = false;
  private readonly startedAt = Date.now();

  constructor(options: RunOptions) {
    this.options = {
      recipeId: options.recipeId,
      targetPath: path.resolve(options.targetPath),
      maxAiFiles: options.maxAiFiles ?? DEFAULTS.maxAiFiles,
      maxAiRounds: options.maxAiRounds ?? DEFAULTS.maxAiRounds,
      maxAiAttemptsPerFile: options.maxAiAttemptsPerFile ?? DEFAULTS.maxAiAttemptsPerFile,
      maxBudgetUsd: options.maxBudgetUsd ?? DEFAULTS.maxBudgetUsd,
    };
    this.runDir = path.join(process.cwd(), ".capy", "runs", this.runId);
    this.summary = {
      runId: this.runId,
      recipeId: this.options.recipeId,
      sourcePath: this.options.targetPath,
      workPath: "",
      mode: "copy",
      startedAt: this.startedAt,
      success: false,
      files: [],
      llm: {
        turns: 0,
        promptTokens: 0,
        completionTokens: 0,
        costUsd: 0,
        estimatedOpusCostUsd: 0,
        servedModels: {},
      },
    };
  }

  get snapshot(): RunSnapshot {
    return {
      runId: this.runId,
      status: this.status,
      recipeId: this.options.recipeId,
      sourcePath: this.options.targetPath,
      workPath: this.workPath,
      mode: this.mode,
      startedAt: this.startedAt,
      finishedAt: this.summary.finishedAt,
      summary: this.summary,
      events: this.history.slice(-1200),
    };
  }

  abort(): void {
    this.aborted = true;
    this.log("warn", "Abort requested. Capy will stop at the next safe checkpoint.");
  }

  async start(): Promise<RunSummary> {
    try {
      await this.execute();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.summary.error = message;
      this.summary.success = false;
      this.summary.finishedAt = Date.now();
      if (this.status !== "aborted") this.status = "failed";
      this.log("error", message);
      this.finalizeReports();
      this.emit({ type: "run-end", summary: this.summary });
    }
    return this.summary;
  }

  private async execute(): Promise<void> {
    fs.mkdirSync(this.runDir, { recursive: true });
    const workRoot = process.env.CAPY_WORK_DIR || path.join(os.tmpdir(), "capy-work");
    this.workPath = path.join(workRoot, this.runId, "repo");
    const branch = `capy/${sanitizeSegment(this.options.recipeId)}-${this.runId}`;

    this.phaseStart("prepare", "Creating a safe workspace outside your checkout");
    this.mode = await prepareWorkspace(this.options.targetPath, this.workPath, branch);
    this.summary.mode = this.mode;
    this.summary.workPath = this.workPath;
    await this.reuseSourceLockfile();
    this.emit({
      type: "run-started",
      runId: this.runId,
      recipeId: this.options.recipeId,
      sourcePath: this.options.targetPath,
      workPath: this.workPath,
      mode: this.mode,
    });
    this.log("info", `Workspace ready (${this.mode}). The source directory is untouched.`);

    const recipe = this.options.recipeId === "jest-to-vitest" ? jestToVitestRecipe : undefined;
    if (!recipe) throw new Error(`Unknown recipe: ${this.options.recipeId}`);

    const detected = await recipe.detect(this.workPath);
    for (const detail of detected.details) this.log("info", detail);
    if (!detected.ok) throw new Error(detected.summary);
    this.phaseEnd("prepare", `${detected.summary}: ${detected.testFiles.length} test files`);
    this.checkAbort();

    this.phaseStart("baseline", "Running the existing Jest suite so we know the starting line");
    await this.ensureDependencies();
    const baseline = await this.runSuite("jest", "baseline");
    this.summary.baseline = baseline;
    for (const file of baseline.failedFiles) this.baselineFailed.add(file);
    if (!baseline.success) {
      this.log(
        "warn",
        `Baseline already has ${baseline.failed} failing test${baseline.failed === 1 ? "" : "s"}; Capy will not count those against the migration.`,
      );
    }
    if (baseline.tests === 0) throw new Error("The Jest baseline found zero tests.");
    this.phaseEnd("baseline", `${baseline.passed}/${baseline.tests} tests passing before migration`);
    this.checkAbort();

    this.phaseStart("codemod", "Planning units and applying deterministic codemods");
    const transformed = await recipe.transform(
      this.workPath,
      (event) => this.emit(event),
      detected.testFiles,
      path.join(this.runDir, "jest-results.json"),
    );
    this.reasonsByFile = transformed.reasonsByFile;
    this.vitestConfig = transformed.vitestConfig;
    for (const file of transformed.files) this.fileMap.set(file.path, file);
    const aiCandidates = transformed.files.filter((file) => file.state === "needs-ai").length;
    this.phaseEnd(
      "codemod",
      `${transformed.files.length} files updated; ${aiCandidates} flagged for Nexus Auto`,
    );
    this.checkAbort();

    this.phaseStart("install", "Swapping Jest dependencies for Vitest");
    this.emit({ type: "install-started", message: "pnpm install" });
    await this.ensureDependencies(true);
    this.phaseEnd("install", "Dependencies installed");
    this.checkAbort();

    this.phaseStart("verify", "Running the migrated suite under Vitest");
    let final = await this.runSuite("vitest", "verify");
    this.summary.final = final;
    if (final.tests === 0) {
      throw new Error(
        "Vitest ran zero tests. The generated vitest.config.mts probably has include patterns that match nothing — check the report for details.",
      );
    }
    this.phaseEnd(
      "verify",
      final.success
        ? `${final.passed}/${final.tests} tests passing under Vitest`
        : `${final.failed} test${final.failed === 1 ? "" : "s"} still failing`,
    );
    this.checkAbort();

    if (!final.success) {
      this.phaseStart("repair", "Handing only the failing files to Nexus Auto");
      final = await this.repairLoop(final);
      this.summary.final = final;
      this.phaseEnd(
        "repair",
        final.success
          ? "Nexus Auto closed the gap; the migrated suite is green"
          : `${final.failed} test${final.failed === 1 ? " still needs" : "s still need"} a human`,
      );
    }

    this.phaseStart("finalize", "Writing the diff, report and receipt");
    this.markFinalStates(final);
    const newFailures = final.failedFiles.filter((file) => !this.baselineFailed.has(file));
    this.summary.success = final.tests > 0 && newFailures.length === 0;
    if (this.summary.success && this.baselineFailed.size > 0) {
      this.log(
        "info",
        `Every migrated file is green. ${this.baselineFailed.size} pre-existing Jest failure${this.baselineFailed.size === 1 ? " is" : "s are"} flagged for a human, not hidden.`,
      );
    }
    this.summary.finishedAt = Date.now();
    this.status = final.success ? "success" : "failed";
    this.finalizeReports();
    this.phaseEnd("finalize", "Report ready");
    this.emit({ type: "run-end", summary: this.summary });
  }

  private async repairLoop(initial: TestSummary): Promise<TestSummary> {
    let final = initial;
    let previousFailed = final.failed;
    let stagnation = 0;

    for (let round = 1; round <= this.options.maxAiRounds; round += 1) {
      if (this.aborted) break;
      const failing = final.failedFiles.filter((file) => !this.baselineFailed.has(file));
      if (failing.length === 0) break;

      const client = await this.ensureClient();
      if (!client) {
        for (const file of failing) {
          this.markNeedsHuman(file, "No Fireworks API key, so Nexus Auto could not be used");
        }
        break;
      }

      this.log("info", `Repair round ${round}: ${failing.length} file${failing.length === 1 ? "" : "s"} to look at`);
      for (const file of failing) {
        if (this.aborted) break;
        if (this.spentUsd >= this.options.maxBudgetUsd) {
          this.markNeedsHuman(file, `AI budget of $${this.options.maxBudgetUsd.toFixed(2)} reached`);
          continue;
        }
        if (this.aiAttempts.size >= this.options.maxAiFiles) {
          this.markNeedsHuman(file, `AI file limit of ${this.options.maxAiFiles} reached`);
          continue;
        }
        const attempts = this.aiAttempts.get(file) ?? 0;
        if (attempts >= this.options.maxAiAttemptsPerFile) {
          this.markNeedsHuman(file, `Still failing after ${attempts} Nexus Auto attempts`);
          continue;
        }
        const abs = path.join(this.workPath, file);
        if (!fs.existsSync(abs)) {
          this.markNeedsHuman(file, "The failing file no longer exists in the workspace");
          continue;
        }

        const source = fs.readFileSync(abs, "utf8");
        const failureOutput = await readFailureOutput(
          path.join(this.runDir, "vitest-results.json"),
          file,
          this.workPath,
        );
        this.aiAttempts.set(file, attempts + 1);
        const record = this.fileMap.get(file) ?? this.newFileRecord(file, source.length);
        record.attempts = attempts + 1;
        record.state = "needs-ai";
        record.reason = "Nexus Auto is repairing this file";
        this.emit({ type: "file", path: file, state: "needs-ai", reason: record.reason });
        this.log("info", `Nexus Auto → ${file} (attempt ${attempts + 1})`);

        let lastStream = 0;
        const onToken = (chunk: string, kind: "thinking" | "text") => {
          const now = Date.now();
          if (now - lastStream > 120 || chunk.includes("\n")) {
            lastStream = now;
            this.emit({ type: "ai-stream", file, chunk, kind });
          }
        };
        try {
          const messages = buildRepairMessages({
            filePath: file,
            source,
            failureOutput,
            reasons: this.reasonsByFile[file] ?? [],
            vitestConfig: this.vitestConfig,
            packageScripts: this.readScripts(),
          });
          const result = await client.chat(
            { messages, streamToken: onToken },
            { kind: "repair", file },
          );
          const validated = extractProposedFile(result.text, source);
          if (!validated.ok) {
            this.log("warn", `Rejected Nexus Auto's patch for ${file}: ${validated.reason}`);
            record.reason = validated.reason;
            if (validated.unfixable) this.markNeedsHuman(file, validated.reason);
            continue;
          }
          fs.writeFileSync(abs, validated.code, "utf8");
          const info = makeDiff(file, source, validated.code);
          record.state = "ai-ok";
          record.reason = undefined;
          record.bytesAfter = validated.code.length;
          record.diff = info.diff;
          record.notes.push(`repaired by ${result.turn.servedModel}`);
          this.emit({ type: "diff", path: file, diff: info.diff, added: info.added, removed: info.removed });
          this.emit({ type: "file", path: file, state: "ai-ok", notes: record.notes });
          this.log("info", `${file}: applied Nexus Auto's rewrite (${result.turn.servedModel})`);
        } catch (error) {
          this.log(
            "warn",
            `Nexus Auto could not repair ${file}: ${error instanceof Error ? error.message : String(error)}`,
          );
        }

      }

      this.checkAbort();
      final = await this.runSuite("vitest", "repair");
      this.summary.final = final;
      if (final.success) break;
      if (final.failed >= previousFailed) {
        stagnation += 1;
      } else {
        stagnation = 0;
      }
      previousFailed = final.failed;
      if (stagnation >= 2) {
        this.log("warn", "No progress across two repair rounds; stopping so we do not burn tokens.");
        break;
      }
    }
    return final;
  }

  private async ensureClient(): Promise<NexusAutoClient | undefined> {
    if (this.client) return this.client;
    try {
      const key = await resolveApiKey();
      this.client = new NexusAutoClient(key);
      this.client.events.subscribe((turn) => {
        this.llmTurns.push(turn);
        if (turn.status === "ok") this.spentUsd += turn.costUsd;
        this.emit({ type: "llm", turn });
      });
      return this.client;
    } catch (error) {
      if (error instanceof MissingApiKeyError) {
        this.log("error", error.message);
      } else {
        this.log("error", `Could not initialize Nexus Auto: ${error instanceof Error ? error.message : String(error)}`);
      }
      return undefined;
    }
  }

  private async ensureDependencies(force = false): Promise<void> {
    const nodeModules = path.join(this.workPath, "node_modules");
    if (!force && fs.existsSync(nodeModules) && fs.readdirSync(nodeModules).length > 0) {
      this.log("info", "node_modules already present; skipping install");
      return;
    }
    const logger = this.lineLogger("pnpm");
    const frozen = !force && fs.existsSync(path.join(this.workPath, "pnpm-lock.yaml"));
    await installDependencies(this.workPath, logger, { frozen });
  }

  /**
   * Worktrees only contain tracked files, so an untracked pnpm-lock.yaml would
   * be missing and a fresh resolution could drift from the source install.
   * Reuse whatever the source repo resolved against.
   */
  private async reuseSourceLockfile(): Promise<void> {
    const lockPath = path.join(this.workPath, "pnpm-lock.yaml");
    if (fs.existsSync(lockPath)) return;
    const sourceLock = path.join(this.options.targetPath, "pnpm-lock.yaml");
    if (fs.existsSync(sourceLock)) {
      fs.copyFileSync(sourceLock, lockPath);
      this.log("info", "Reusing the repo's pnpm lockfile so the baseline installs the same versions.");
      return;
    }
    const hasOtherLock =
      fs.existsSync(path.join(this.options.targetPath, "yarn.lock")) ||
      fs.existsSync(path.join(this.options.targetPath, "package-lock.json"));
    if (!hasOtherLock) return;
    try {
      await execa("pnpm", ["import"], { cwd: this.workPath, timeout: 120_000 });
      if (fs.existsSync(lockPath)) {
        this.log("info", "Imported the repo's lockfile so the baseline installs the same versions.");
      }
    } catch {
      this.log("warn", "Could not import the repo's lockfile; installing with a fresh resolution.");
    }
  }

  private async runSuite(runner: "jest" | "vitest", phase: "baseline" | "verify" | "repair"): Promise<TestSummary> {
    const resultsFile = path.join(this.runDir, runner === "jest" ? "jest-results.json" : "vitest-results.json");
    const logger = this.lineLogger(runner);
    const summary = await runTests({
      cwd: this.workPath,
      runner,
      resultsFile,
      onOutput: logger,
    });
    this.emit({ type: "tests", phase, summary });
    this.log(
      summary.success ? "info" : "warn",
      `${runner}: ${summary.passed}/${summary.tests} passed${summary.failed ? `, ${summary.failed} failed` : ""} in ${(summary.durationMs / 1000).toFixed(1)}s`,
    );
    return summary;
  }

  private markFinalStates(final: TestSummary): void {
    const failed = new Set(final.failedFiles);
    for (const record of this.fileMap.values()) {
      if (record.path === "package.json" || record.path.startsWith("vitest.config") || record.path.startsWith("jest.config")) {
        continue;
      }
      if (!final.success && failed.has(record.path)) {
        if (this.baselineFailed.has(record.path)) {
          record.state = "needs-human";
          record.reason = "Failed under Jest before the migration too (pre-existing)";
        } else if (record.state !== "needs-human") {
          record.state = "needs-human";
          record.reason = record.reason ?? "Still failing after the migration";
        }
      } else {
        record.state = record.attempts > 0 ? "ai-ok" : "passed";
        record.reason = undefined;
      }
      this.emit({ type: "file", path: record.path, state: record.state, reason: record.reason, notes: record.notes });
    }
    this.summary.files = [...this.fileMap.values()].sort((a, b) => a.path.localeCompare(b.path));
  }

  private markNeedsHuman(file: string, reason: string): void {
    const record = this.fileMap.get(file) ?? this.newFileRecord(file, 0);
    record.state = "needs-human";
    record.reason = reason;
    this.fileMap.set(file, record);
    this.emit({ type: "file", path: file, state: "needs-human", reason });
  }

  private newFileRecord(file: string, bytes: number): FileRecord {
    const record: FileRecord = {
      path: file,
      state: "pending",
      notes: [],
      attempts: 0,
      bytesBefore: bytes,
      bytesAfter: bytes,
    };
    this.fileMap.set(file, record);
    return record;
  }

  private readScripts(): Record<string, string> {
    try {
      const pkg = JSON.parse(fs.readFileSync(path.join(this.workPath, "package.json"), "utf8")) as {
        scripts?: Record<string, string>;
      };
      return pkg.scripts ?? {};
    } catch {
      return {};
    }
  }

  private finalizeReports(): void {
    const okTurns = this.llmTurns.filter((turn) => turn.status === "ok");
    this.summary.llm = {
      turns: this.llmTurns.length,
      promptTokens: okTurns.reduce((total, turn) => total + turn.promptTokens, 0),
      completionTokens: okTurns.reduce((total, turn) => total + turn.completionTokens, 0),
      costUsd: okTurns.reduce((total, turn) => total + turn.costUsd, 0),
      estimatedOpusCostUsd: okTurns.reduce((total, turn) => total + turn.estimatedOpusCostUsd, 0),
      servedModels: okTurns.reduce<Record<string, number>>((models, turn) => {
        models[turn.servedModel] = (models[turn.servedModel] ?? 0) + 1;
        return models;
      }, {}),
    };
    if (!this.summary.files.length) {
      this.summary.files = [...this.fileMap.values()].sort((a, b) => a.path.localeCompare(b.path));
    }
    try {
      const paths = writeReports(this.runDir, this.summary);
      this.summary.reportPath = paths.reportPath;
      this.summary.patchPath = paths.patchPath;
    } catch (error) {
      this.log("warn", `Could not write the report: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  private lineLogger(prefix: string): (chunk: string) => void {
    let buffer = "";
    return (chunk: string) => {
      buffer += chunk;
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        this.emit({ type: "log", level: "debug", message: `${prefix}: ${trimmed}` });
      }
    };
  }

  private phaseStart(phase: Phase, message: string): void {
    this.emit({ type: "phase-start", phase, message });
  }

  private phaseEnd(phase: Phase, message: string): void {
    this.emit({ type: "phase-end", phase, message });
  }

  private log(level: "info" | "warn" | "error" | "debug", message: string): void {
    this.emit({ type: "log", level, message });
  }

  private checkAbort(): void {
    if (!this.aborted) return;
    this.summary.success = false;
    this.summary.error = "Aborted by user";
    this.summary.finishedAt = Date.now();
    this.status = "aborted";
    throw new Error("Aborted by user");
  }

  private emit(event: RunEvent): void {
    this.history.push(event);
    if (this.history.length > 6000) this.history.splice(0, this.history.length - 6000);
    this.events.emit(event);
  }
}

