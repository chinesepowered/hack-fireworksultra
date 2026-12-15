import fs from "node:fs";
import path from "node:path";
import type { FileRecord, RunEvent } from "../../types.js";
import { makeDiff } from "../../util/diff.js";
import { walkFiles } from "../../util/fs.js";
import { relativeTo, toPosix } from "../../util/paths.js";
import { transformJestFile, mergeSetupImports } from "./codemod.js";
import {
  findJestConfigFile,
  generateVitestConfig,
  loadJestConfig,
  type JestConfigShape,
} from "./config.js";
import { transformPackageJson } from "./package.js";
import { migrateSnapshotKeys } from "./snapshots.js";

export type DetectResult = {
  ok: boolean;
  summary: string;
  details: string[];
  testFiles: string[];
  configFile?: string;
};

export type TransformOutput = {
  files: FileRecord[];
  vitestConfig: string;
  vitestConfigPath: string;
  reasonsByFile: Record<string, string[]>;
  notes: string[];
};

const TEST_FILE_RE = /(?:^|[/\\])(?:__tests__[/\\].*|.*\.(?:test|spec)\.[cm]?[jt]sx?)$/i;

export const jestToVitestRecipe = {
  id: "jest-to-vitest",
  label: "Jest → Vitest",
  tagline: "Swap the test runner, keep every test.",
  description:
    "Rewrites Jest suites, mocks, config and package scripts for Vitest 5. Mechanical changes are codemods; gnarly mocks are handed to Nexus Auto.",
  baselineRunner: "jest" as const,
  verifyRunner: "vitest" as const,

  async detect(workPath: string): Promise<DetectResult> {
    const details: string[] = [];
    const packagePath = path.join(workPath, "package.json");
    if (!fs.existsSync(packagePath)) {
      return { ok: false, summary: "No package.json found", details: ["Capy needs a JavaScript or TypeScript project."], testFiles: [] };
    }
    const pkg = JSON.parse(fs.readFileSync(packagePath, "utf8")) as {
      devDependencies?: Record<string, string>;
      dependencies?: Record<string, string>;
      scripts?: Record<string, string>;
    };
    const allDeps = { ...(pkg.dependencies ?? {}), ...(pkg.devDependencies ?? {}) };
    const configFile = findJestConfigFile(workPath);
    const hasJest = Boolean(allDeps.jest || allDeps["@jest/core"] || configFile);
    if (!hasJest) {
      return {
        ok: false,
        summary: "This repo does not look like it uses Jest",
        details: ["No jest dependency, @jest/core, or jest.config.* file was found."],
        testFiles: [],
      };
    }
    if (allDeps.vitest) {
      details.push("vitest is already in package.json; Capy will still migrate the remaining Jest suites");
    }
    const config = configFile ? loadJestConfig(workPath, configFile) : undefined;
    if (configFile) details.push(`Config: ${path.basename(configFile)}`);
    if (config?.testEnvironment) details.push(`testEnvironment: ${config.testEnvironment}`);
    if (config?.moduleNameMapper) {
      details.push(`moduleNameMapper entries: ${Object.keys(config.moduleNameMapper).length}`);
    }

    const allFiles = await walkFiles(workPath);
    const testFiles = allFiles
      .filter((file) => TEST_FILE_RE.test(toPosix(file)))
      .map((file) => relativeTo(workPath, file));
    details.push(`Test files: ${testFiles.length}`);
    if (pkg.scripts?.test) details.push(`test script: ${pkg.scripts.test}`);

    return {
      ok: testFiles.length > 0,
      summary: testFiles.length > 0 ? "Jest project detected" : "No test files matched Jest's patterns",
      details,
      testFiles,
      configFile,
    };
  },

  async transform(
    workPath: string,
    emit: (event: RunEvent) => void,
    knownTestFiles: string[],
    baselineResultsFile: string,
  ): Promise<TransformOutput> {
    const configFile = findJestConfigFile(workPath);
    const jestConfig: JestConfigShape | undefined = configFile
      ? loadJestConfig(workPath, configFile)
      : undefined;
    const configNotes: string[] = [];

    if (!jestConfig) {
      configNotes.push(
        configFile
          ? `Could not evaluate ${path.basename(configFile)}; generated a Vitest config with safe defaults.`
          : "No jest.config.* found; generated a Vitest config with safe defaults.",
      );
    }
    if (jestConfig?.moduleNameMapper) {
      configNotes.push(`moduleNameMapper → resolve.alias (${Object.keys(jestConfig.moduleNameMapper).length} entries)`);
    }
    if (jestConfig?.setupFilesAfterEnv?.length) {
      configNotes.push("setupFilesAfterEnv → setupFiles");
    }
    if (jestConfig?.testEnvironment === "jsdom") {
      configNotes.push("testEnvironment jsdom → environment jsdom");
    }

    const files: FileRecord[] = [];
    const reasonsByFile: Record<string, string[]> = {};

    const snapshotSummary = await migrateSnapshotKeys(workPath, baselineResultsFile, emit);
    for (const snapshot of snapshotSummary) {
      const abs = path.join(workPath, snapshot.path);
      const size = fs.existsSync(abs) ? fs.readFileSync(abs, "utf8").length : 0;
      files.push({
        path: snapshot.path,
        state: "codemod-ok",
        notes: [
          `rewrote ${snapshot.rewritten} Jest snapshot keys for Vitest`,
          ...(snapshot.unmatched ? [`${snapshot.unmatched} keys left as-is`] : []),
        ],
        attempts: 0,
        bytesBefore: size,
        bytesAfter: size,
      });
    }

    const setupFiles = [
      ...(jestConfig?.setupFiles ?? []),
      ...(jestConfig?.setupFilesAfterEnv ?? []),
    ].map((entry) => entry.replace(/<rootDir>\/?/g, "").replace(/^\.\//, ""));

    const transformPaths = [...new Set([...knownTestFiles, ...setupFiles])].filter((rel) =>
      fs.existsSync(path.join(workPath, rel)),
    );

    for (const rel of transformPaths) {
      const abs = path.join(workPath, rel);
      const before = fs.readFileSync(abs, "utf8");
      const result = transformJestFile(mergeSetupImports(before), rel);
      let { code } = result;
      if (setupFiles.includes(rel) && code !== before) {
        code = mergeSetupImports(code);
      }
      if (result.needsAi) reasonsByFile[rel] = result.reasons;
      const record: FileRecord = {
        path: rel,
        state: result.needsAi ? "needs-ai" : "codemod-ok",
        reason: result.needsAi ? result.reasons.join("; ") : undefined,
        notes: result.notes,
        attempts: 0,
        bytesBefore: before.length,
        bytesAfter: code.length,
      };
      if (code !== before) {
        fs.writeFileSync(abs, code, "utf8");
        const info = makeDiff(rel, before, code);
        record.diff = info.diff;
        emit({ type: "diff", path: rel, diff: info.diff, added: info.added, removed: info.removed });
      }
      files.push(record);
      emit({
        type: "file",
        path: rel,
        state: record.state,
        reason: record.reason,
        notes: record.notes,
      });
    }

    const coverageUsed = Boolean(
      jestConfig?.collectCoverage ||
        jestConfig?.collectCoverageFrom?.length ||
        Object.values(
          (JSON.parse(fs.readFileSync(path.join(workPath, "package.json"), "utf8")) as {
            scripts?: Record<string, string>;
          }).scripts ?? {},
        ).some((script) => script.includes("--coverage")),
    );
    const environment = jestConfig?.testEnvironment ?? "node";
    const packageBefore = fs.readFileSync(path.join(workPath, "package.json"), "utf8");
    const packageResult = transformPackageJson(workPath, { environment, coverageUsed });
    const vitestConfig = generateVitestConfig(jestConfig, { coverageUsed });
    const vitestConfigPath = path.join(workPath, "vitest.config.mts");
    fs.writeFileSync(vitestConfigPath, vitestConfig, "utf8");

    const configRel = "vitest.config.mts";
    const configDiff = makeDiff(configRel, "", vitestConfig);
    emit({ type: "diff", path: configRel, diff: configDiff.diff, added: configDiff.added, removed: 0 });
    files.push({
      path: configRel,
      state: "codemod-ok",
      notes: ["generated from jest.config.*", ...configNotes],
      attempts: 0,
      bytesBefore: 0,
      bytesAfter: vitestConfig.length,
      diff: configDiff.diff,
    });
    emit({ type: "file", path: configRel, state: "codemod-ok", notes: ["generated from jest.config.*"] });

    if (configFile) {
      const configRelOld = relativeTo(workPath, configFile);
      const oldConfig = fs.readFileSync(configFile, "utf8");
      fs.rmSync(configFile, { force: true });
      const removalDiff = makeDiff(configRelOld, oldConfig, "");
      emit({ type: "diff", path: configRelOld, diff: removalDiff.diff, added: 0, removed: removalDiff.removed });
      files.push({
        path: configRelOld,
        state: "codemod-ok",
        notes: ["removed after generating vitest.config.mts"],
        attempts: 0,
        bytesBefore: oldConfig.length,
        bytesAfter: 0,
        diff: removalDiff.diff,
      });
      emit({ type: "file", path: configRelOld, state: "codemod-ok", notes: ["removed"] });
    }

    const packageRel = "package.json";
    const packageAfter = fs.readFileSync(path.join(workPath, packageRel), "utf8");
    const packageDiff = makeDiff(packageRel, packageBefore, packageAfter);
    emit({ type: "diff", path: packageRel, diff: packageDiff.diff, added: packageDiff.added, removed: packageDiff.removed });
    files.push({
      path: packageRel,
      state: "codemod-ok",
      notes: packageResult.notes,
      attempts: 0,
      bytesBefore: packageBefore.length,
      bytesAfter: packageAfter.length,
      diff: packageDiff.diff,
    });
    emit({ type: "file", path: packageRel, state: "codemod-ok", notes: packageResult.notes });

    return {
      files,
      vitestConfig,
      vitestConfigPath,
      reasonsByFile,
      notes: [...configNotes, ...packageResult.notes],
    };
  },
};

