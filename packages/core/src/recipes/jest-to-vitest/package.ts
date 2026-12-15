import fs from "node:fs";
import path from "node:path";

export type PackageTransformResult = {
  notes: string[];
  coverageUsed: boolean;
};

const JEST_DEP_PREFIXES = ["jest", "@jest/", "ts-jest", "babel-jest", "@types/jest"];

export const VITEST_VERSION = "^5.1.2";

export function transformPackageJson(
  workPath: string,
  options: { environment?: string; coverageUsed: boolean },
): PackageTransformResult {
  const packagePath = path.join(workPath, "package.json");
  const raw = fs.readFileSync(packagePath, "utf8");
  const pkg = JSON.parse(raw) as {
    scripts?: Record<string, string>;
    devDependencies?: Record<string, string>;
  };
  const notes: string[] = [];

  pkg.scripts = pkg.scripts ?? {};
  for (const [name, script] of Object.entries(pkg.scripts)) {
    if (!/\bjest\b/.test(script)) continue;
    pkg.scripts[name] = rewriteScript(script, name);
    notes.push(`script "${name}": ${script} → ${pkg.scripts[name]}`);
  }

  pkg.devDependencies = pkg.devDependencies ?? {};
  for (const dep of Object.keys(pkg.devDependencies)) {
    if (JEST_DEP_PREFIXES.some((prefix) => dep === prefix || dep.startsWith(prefix))) {
      delete pkg.devDependencies[dep];
      notes.push(`removed devDependency ${dep}`);
    }
  }

  const coverageUsed =
    options.coverageUsed ||
    Object.values(pkg.scripts).some((script) => script.includes("--coverage"));

  pkg.devDependencies["vitest"] = VITEST_VERSION;
  notes.push(`added devDependency vitest@${VITEST_VERSION}`);
  if (options.environment === "jsdom" || options.environment === "happy-dom") {
    pkg.devDependencies[options.environment] = "^26.1.0";
    notes.push(`added devDependency ${options.environment} for testEnvironment`);
  }
  if (coverageUsed) {
    pkg.devDependencies["@vitest/coverage-v8"] = VITEST_VERSION;
    notes.push("added devDependency @vitest/coverage-v8");
  }

  fs.writeFileSync(packagePath, `${JSON.stringify(pkg, null, 2)}\n`, "utf8");
  return { notes, coverageUsed };
}

function rewriteScript(script: string, name: string): string {
  const isWatch = /--watch|-w\b/.test(script) || /watch/.test(name);
  let next = script.replace(/\bjest\b/g, isWatch ? "vitest" : "vitest run");
  next = next.replace(/\s*--watch\b/g, "");
  next = next.replace(/\s*--coverage\b/g, "");
  if (/coverage/.test(name) || script.includes("--coverage")) {
    next = `${next} --coverage`.trim();
  }
  return next.trim();
}
