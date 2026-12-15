import assert from "node:assert/strict";
import { test } from "node:test";
import { detectHardConstructs, transformJestFile } from "../src/recipes/jest-to-vitest/codemod.js";

test("rewrites jest globals imports to vitest", () => {
  const result = transformJestFile(
    `import { describe, expect, it, jest } from "@jest/globals";\ndescribe("a", () => { it("b", () => { expect(jest.fn()).toBeDefined(); }); });`,
    "a.test.ts",
  );
  assert.match(result.code, /import \{ describe, expect, it, vi \} from "vitest";/);
  assert.match(result.code, /vi\.fn\(\)/);
  assert.ok(!result.code.includes("@jest/globals"));
  assert.equal(result.needsAi, false);
});

test("maps type positions to vitest type imports", () => {
  const source = `import { jest } from "@jest/globals";\nconst mock = {} as jest.MockedFunction<() => void>;\n`;
  const result = transformJestFile(source, "types.test.ts");
  assert.match(result.code, /as MockedFunction</);
  assert.match(result.code, /type MockedFunction/);
  assert.ok(!result.code.includes("jest."));
});

test("rewrites fake timers and clears the jest namespace", () => {
  const source = `beforeEach(() => { jest.useFakeTimers(); jest.setSystemTime(0); });\nafterEach(() => { jest.useRealTimers(); });`;
  const result = transformJestFile(source, "timers.test.ts");
  assert.match(result.code, /vi\.useFakeTimers\(\)/);
  assert.match(result.code, /vi\.setSystemTime\(0\)/);
  assert.match(result.code, /vi\.useRealTimers\(\)/);
  assert.ok(!result.code.includes("jest."));
});

test("converts jest.setTimeout to vi.setConfig", () => {
  const result = transformJestFile(`jest.setTimeout(5000);`, "timeout.test.ts");
  assert.match(result.code, /vi\.setConfig\(\{ testTimeout: 5000 \}\)/);
});

test("flags hard constructs for the AI pass instead of guessing", () => {
  const reasons = detectHardConstructs(
    `jest.mock("../src/http", () => ({ ...jest.requireActual("../src/http") }));`,
  );
  assert.ok(reasons.some((reason) => reason.includes("requireActual")));
});

test("leaves untouched files unchanged", () => {
  const source = `import { expect } from "vitest";\nexpect(1).toBe(1);\n`;
  const result = transformJestFile(source, "clean.test.ts");
  assert.equal(result.changed, false);
  assert.equal(result.needsAi, false);
});
