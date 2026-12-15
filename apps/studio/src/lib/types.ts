export type Phase =
  | "prepare"
  | "baseline"
  | "codemod"
  | "install"
  | "verify"
  | "repair"
  | "finalize";

export type FileState =
  | "pending"
  | "codemod-ok"
  | "needs-ai"
  | "ai-ok"
  | "passed"
  | "needs-human"
  | "skipped";

export type TestSummary = {
  runner: "jest" | "vitest";
  command: string;
  durationMs: number;
  suites: number;
  tests: number;
  passed: number;
  failed: number;
  pending: number;
  success: boolean;
  failedFiles: string[];
  consoleError?: string;
};

export type LlmTurn = {
  kind: "repair" | "plan";
  file?: string;
  servedModel: string;
  latencyMs: number;
  promptTokens: number;
  completionTokens: number;
  cachedTokens: number;
  costUsd: number;
  estimatedOpusCostUsd: number;
  status: "ok" | "error";
  detail?: string;
};

export type FileRecord = {
  path: string;
  state: FileState;
  reason?: string;
  notes: string[];
  attempts: number;
  bytesBefore: number;
  bytesAfter: number;
};

export type RunSummary = {
  runId: string;
  recipeId: string;
  sourcePath: string;
  workPath: string;
  mode: "copy" | "worktree";
  startedAt: number;
  finishedAt?: number;
  success: boolean;
  baseline?: TestSummary;
  final?: TestSummary;
  files: FileRecord[];
  llm: {
    turns: number;
    promptTokens: number;
    completionTokens: number;
    costUsd: number;
    estimatedOpusCostUsd: number;
    servedModels: Record<string, number>;
  };
  reportPath?: string;
  patchPath?: string;
  error?: string;
};

export type RunEvent =
  | { type: "run-started"; runId: string; recipeId: string; sourcePath: string; workPath: string; mode: "copy" | "worktree" }
  | { type: "phase-start"; phase: Phase; message: string }
  | { type: "phase-end"; phase: Phase; message: string; data?: unknown }
  | { type: "log"; level: "info" | "warn" | "error" | "debug"; message: string; data?: unknown }
  | { type: "file"; path: string; state: FileState; reason?: string; notes?: string[] }
  | { type: "diff"; path: string; diff: string; added: number; removed: number }
  | { type: "tests"; phase: Phase; summary: TestSummary }
  | { type: "llm"; turn: LlmTurn }
  | { type: "ai-stream"; file?: string; chunk: string; kind: "thinking" | "text" }
  | { type: "install-started"; message: string }
  | { type: "run-end"; summary: RunSummary };

export type RunSnapshot = {
  runId: string;
  status: "running" | "success" | "failed" | "aborted";
  recipeId: string;
  sourcePath: string;
  workPath: string;
  mode: "copy" | "worktree";
  startedAt: number;
  finishedAt?: number;
  summary: RunSummary;
  events: RunEvent[];
};

export type Health = {
  ok: boolean;
  hasKey: boolean;
  version: string;
  model: string;
  providers: string;
  fixturePath: string;
  fixtures?: { quick: string; shop: string };
};

export type RecipeInfo = {
  id: string;
  label: string;
  tagline: string;
  description: string;
};

export type DiffInfo = { diff: string; added: number; removed: number };
