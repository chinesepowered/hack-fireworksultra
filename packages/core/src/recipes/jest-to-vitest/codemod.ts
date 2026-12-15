import {
  Node,
  Project,
  QuoteKind,
  SyntaxKind,
  type ImportDeclaration,
  type SourceFile,
} from "ts-morph";

export type CodemodResult = {
  code: string;
  changed: boolean;
  notes: string[];
  reasons: string[];
  needsAi: boolean;
};

const HARD_PATTERNS: Array<{ pattern: RegExp; reason: string }> = [
  { pattern: /\bjest\.requireActual\b/, reason: "jest.requireActual needs an async vi.mock factory" },
  { pattern: /\bjest\.requireMock\b/, reason: "jest.requireMock needs vi.importMock" },
  { pattern: /\bjest\.isolateModules\b/, reason: "jest.isolateModules needs dynamic import + vi.resetModules" },
  { pattern: /\bjest\.doMock\b/, reason: "jest.doMock has different hoisting semantics in Vitest" },
  { pattern: /\bjest\.unmock\b/, reason: "jest.unmock has no direct Vitest equivalent" },
  { pattern: /\bjest\.setMock\b/, reason: "jest.setMock has no direct Vitest equivalent" },
  { pattern: /\bjest\.genMockFromModule\b/, reason: "jest.genMockFromModule is not supported" },
  { pattern: /\bjest\.createMockFromModule\b/, reason: "jest.createMockFromModule is not supported" },
  { pattern: /\bjest\.(autoMockOn|autoMockOff|enableAutomock|disableAutomock)\b/, reason: "automock toggles are not supported" },
  { pattern: /\bjest\.mock\s*\([^)]*,\s*[^,)]*,\s*\{\s*virtual\s*:/, reason: "virtual mocks are not supported" },
  { pattern: /__mocks__/, reason: "adjacent __mocks__ folders behave differently in Vitest" },
];

const JEST_TYPE_MAP: Record<string, string> = {
  Mock: "Mock",
  Mocked: "Mocked",
  MockedFunction: "MockedFunction",
  MockedClass: "MockedClass",
  MockedObject: "MockedObject",
  MockInstance: "MockInstance",
  SpyInstance: "MockInstance",
};

const JEST_METHOD_MAP: Record<string, string> = {
  fn: "fn",
  spyOn: "spyOn",
  mock: "mock",
  unmock: "unmock",
  resetModules: "resetModules",
  clearAllMocks: "clearAllMocks",
  resetAllMocks: "resetAllMocks",
  restoreAllMocks: "restoreAllMocks",
  useFakeTimers: "useFakeTimers",
  useRealTimers: "useRealTimers",
  setSystemTime: "setSystemTime",
  getRealSystemTime: "getRealSystemTime",
  advanceTimersByTime: "advanceTimersByTime",
  advanceTimersToNextTimer: "advanceTimersToNextTimer",
  runAllTimers: "runAllTimers",
  runOnlyPendingTimers: "runOnlyPendingTimers",
  runAllTicks: "runAllTicks",
  getTimerCount: "getTimerCount",
  mocked: "mocked",
};

const VITEST_GLOBALS = ["describe", "it", "test", "expect", "beforeEach", "afterEach", "beforeAll", "afterAll"];

export function detectHardConstructs(source: string): string[] {
  const reasons = HARD_PATTERNS.filter(({ pattern }) => pattern.test(source)).map(({ reason }) => reason);
  if (/\brequire\s*\(/.test(source) && !/\bimport\s*\(/.test(source)) {
    reasons.push("CommonJS require() needs an ESM import");
  }
  return reasons;
}

export function transformJestFile(source: string, fileName: string): CodemodResult {
  const reasons = detectHardConstructs(source);
  const notes: string[] = [];
  const project = new Project({
    useInMemoryFileSystem: true,
    skipAddingFilesFromTsConfig: true,
    skipFileDependencyResolution: true,
    skipLoadingLibFiles: true,
    manipulationSettings: { quoteKind: QuoteKind.Double },
  });
  const file = project.createSourceFile(fileName, source, { overwrite: true });

  rewriteSetTimeout(file, notes);
  rewriteTypeQualifiedNames(file, notes);
  rewriteJestImports(file, notes);
  renameJestIdentifier(file, notes);
  ensureVitestImport(file, notes);
  ensureTypeImports(file, notes);

  const code = file.getFullText();
  return {
    code,
    changed: code !== source,
    notes,
    reasons,
    needsAi: reasons.length > 0,
  };
}

function rewriteSetTimeout(file: SourceFile, notes: string[]): void {
  for (const call of file.getDescendantsOfKind(SyntaxKind.CallExpression)) {
    const expression = call.getExpression();
    if (!Node.isPropertyAccessExpression(expression)) continue;
    if (expression.getExpression().getText() !== "jest" || expression.getName() !== "setTimeout") continue;
    const arg = call.getArguments()[0]?.getText() ?? "0";
    call.replaceWithText(`vi.setConfig({ testTimeout: ${arg} })`);
    notes.push("jest.setTimeout → vi.setConfig");
  }
}

function rewriteTypeQualifiedNames(file: SourceFile, notes: string[]): void {
  const qualified = file.getDescendantsOfKind(SyntaxKind.QualifiedName);
  for (const name of qualified) {
    if (name.getLeft().getText() !== "jest") continue;
    const right = name.getRight().getText();
    const mapped = JEST_TYPE_MAP[right];
    if (!mapped) {
      notes.push(`unmapped Jest type: jest.${right}`);
      continue;
    }
    name.replaceWithText(mapped);
    notes.push(`jest.${right} type → ${mapped}`);
  }
}

function rewriteJestImports(file: SourceFile, notes: string[]): void {
  const jestImports = file
    .getImportDeclarations()
    .filter((decl) => decl.getModuleSpecifierValue() === "@jest/globals");
  for (const decl of jestImports) {
    const vitestImport = file
      .getImportDeclarations()
      .find((other) => other !== decl && other.getModuleSpecifierValue() === "vitest");
    const named = decl.getNamedImports();
    for (const specifier of named) {
      const imported = specifier.getName();
      const local = specifier.getAliasNode()?.getText() ?? imported;
      if (imported === "jest") {
        specifier.setName("vi");
        notes.push("@jest/globals jest → vitest vi");
      } else if (VITEST_GLOBALS.includes(imported) || imported === "vi") {
        notes.push(`@jest/globals ${imported} → vitest`);
      }
      if (vitestImport) {
        const exists = vitestImport
          .getNamedImports()
          .some((candidate) => candidate.getName() === (imported === "jest" ? "vi" : imported));
        if (!exists) {
          vitestImport.addNamedImport(local === imported ? imported : { name: imported, alias: local });
        }
      }
    }
    if (vitestImport) {
      decl.remove();
    } else {
      decl.setModuleSpecifier("vitest");
    }
  }
}

function renameJestIdentifier(file: SourceFile, notes: string[]): void {
  const identifiers = file
    .getDescendantsOfKind(SyntaxKind.Identifier)
    .filter((id) => id.getText() === "jest")
    .filter((id) => !isDeclarationName(id))
    .filter((id) => !isPropertyName(id))
    .filter((id) => !Node.isQualifiedName(id.getParent()))
    .filter((id) => !Node.isImportSpecifier(id.getParent()))
    .filter((id) => !Node.isImportClause(id.getParent()));

  for (const id of identifiers) {
    const parent = id.getParent();
    if (Node.isPropertyAccessExpression(parent) && parent.getExpression() === id) {
      const method = parent.getName();
      if (!JEST_METHOD_MAP[method]) {
        notes.push(`unmapped Jest method: jest.${method}`);
      }
      id.replaceWithText("vi");
      continue;
    }
    id.replaceWithText("vi");
  }
  if (identifiers.length > 0) {
    notes.push("jest namespace → vi");
  }
}

function ensureVitestImport(file: SourceFile, notes: string[]): void {
  const usesVi = file
    .getDescendantsOfKind(SyntaxKind.Identifier)
    .some((id) => id.getText() === "vi" && !Node.isImportSpecifier(id.getParent()) && !isDeclarationName(id));
  if (!usesVi) return;
  const existing = file.getImportDeclarations().find((decl) => decl.getModuleSpecifierValue() === "vitest");
  if (existing) {
    if (!existing.getNamedImports().some((specifier) => specifier.getName() === "vi")) {
      existing.addNamedImport("vi");
      notes.push("added vi to the vitest import");
    }
    return;
  }
  file.insertImportDeclaration(0, {
    moduleSpecifier: "vitest",
    namedImports: ["vi"],
  });
  notes.push("added import { vi } from 'vitest'");
}

function ensureTypeImports(file: SourceFile, notes: string[]): void {
  const needed = new Set<string>();
  for (const typeRef of file.getDescendantsOfKind(SyntaxKind.TypeReference)) {
    const text = typeRef.getTypeName().getText();
    if (JEST_TYPE_MAP[text]) needed.add(JEST_TYPE_MAP[text]);
  }
  if (needed.size === 0) return;
  const existing = file.getImportDeclarations().find((decl) => decl.getModuleSpecifierValue() === "vitest");
  for (const name of needed) {
    const already = existing?.getNamedImports().some((specifier) => specifier.getName() === name);
    if (already) continue;
    if (existing) {
      existing.addNamedImport({ name, isTypeOnly: true });
    } else {
      file.insertImportDeclaration(0, {
        moduleSpecifier: "vitest",
        namedImports: [{ name, isTypeOnly: true }],
      });
    }
    notes.push(`added type ${name} from vitest`);
  }
}

function isDeclarationName(node: Node): boolean {
  const parent = node.getParent();
  return (
    Node.isVariableDeclaration(parent) ||
    Node.isFunctionDeclaration(parent) ||
    Node.isClassDeclaration(parent) ||
    Node.isParameterDeclaration(parent) ||
    Node.isBindingElement(parent) ||
    Node.isPropertyAssignment(parent) ||
    Node.isMethodDeclaration(parent) ||
    Node.isPropertySignature(parent)
  );
}

function isPropertyName(node: Node): boolean {
  const parent = node.getParent();
  return (
    (Node.isPropertyAccessExpression(parent) && parent.getNameNode() === node) ||
    (Node.isPropertyAssignment(parent) && parent.getNameNode() === node) ||
    (Node.isPropertySignature(parent) && parent.getNameNode() === node) ||
    (Node.isMethodDeclaration(parent) && parent.getNameNode() === node)
  );
}

export function mergeSetupImports(source: string): string {
  if (!/from\s+["']@testing-library\/jest-dom["']/.test(source)) return source;
  return source.replace(/@testing-library\/jest-dom(["'])/g, "@testing-library/jest-dom/vitest$1");
}

export function listImports(source: string): string[] {
  const project = new Project({
    useInMemoryFileSystem: true,
    skipAddingFilesFromTsConfig: true,
    skipFileDependencyResolution: true,
    skipLoadingLibFiles: true,
  });
  const file = project.createSourceFile("file.ts", source, { overwrite: true });
  return file.getImportDeclarations().map((decl: ImportDeclaration) => decl.getModuleSpecifierValue());
}
