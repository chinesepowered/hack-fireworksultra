import assert from "node:assert/strict";
import { test } from "node:test";
import { generateVitestConfig } from "../src/recipes/jest-to-vitest/config.js";

test("generates a vitest config from a jest config", () => {
  const config = generateVitestConfig(
    {
      testEnvironment: "node",
      roots: ["<rootDir>/src", "<rootDir>/test"],
      setupFilesAfterEnv: ["<rootDir>/test/setup.ts"],
      moduleNameMapper: { "^@/(.*)$": "<rootDir>/src/$1" },
      clearMocks: true,
      testTimeout: 10_000,
      collectCoverageFrom: ["src/**/*.ts", "!src/**/*.d.ts"],
    },
    { coverageUsed: true },
  );
  assert.match(config, /environment: "node"/);
  assert.match(config, /globals: true/);
  assert.match(config, /setupFiles: \["test\/setup\.ts"\]/);
  assert.match(config, /find: \/\^@\\\/\(\.\*\)\$\//);
  assert.match(config, /fileURLToPath/);
  assert.match(config, /exclude: \["src\/\*\*\/\*\.d\.ts"\]/);
  assert.match(config, /testTimeout: 10000/);
});
