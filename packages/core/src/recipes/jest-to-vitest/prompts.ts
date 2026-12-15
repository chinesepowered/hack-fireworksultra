import type { ChatMessage } from "../../llm/nexus.js";
import { truncate } from "../../util/paths.js";

export type RepairPromptInput = {
  filePath: string;
  source: string;
  failureOutput: string;
  reasons: string[];
  vitestConfig: string;
  packageScripts: Record<string, string>;
};

export const REPAIR_SYSTEM_PROMPT = `You are Capy, a meticulous codebase migration engineer.
Your job: convert ONE Jest test file to Vitest 5 so that its tests pass unchanged.

Hard rules:
- Preserve the intent of every test. Never delete a test, skip a test, weaken an assertion, or change what is being tested.
- Keep imports of the code under test intact unless the import itself must change for Vitest.
- Return the COMPLETE replacement file inside one fenced code block, with no prose outside the block.
- The generated Vitest config has globals: true, so describe/it/expect/beforeEach are available. Still prefer explicit \`import { vi } from "vitest"\`.

Vitest migration knowledge:
- \`jest.requireActual("x")\` inside a \`jest.mock\` factory becomes an async factory:
  \`vi.mock("x", async (importOriginal) => { const actual = await importOriginal<typeof import("x")>(); return { ...actual, thing: vi.fn() }; })\`.
- \`jest.requireActual\` outside a factory becomes \`await vi.importActual("x")\` and requires the test to be async.
- \`jest.isolateModules(fn)\` becomes \`vi.resetModules()\` followed by \`const mod = await import("x")\` in an async test.
- \`jest.requireMock\` becomes \`await vi.importMock("x")\`.
- \`jest.resetModules\` becomes \`vi.resetModules\`; \`jest.doMock\` becomes \`vi.doMock\`.
- \`jest.mocked(x)\` becomes \`vi.mocked(x)\`. Type-only \`jest.MockedFunction<T>\` becomes \`MockedFunction<T>\` imported from "vitest".
- \`jest.spyOn\`, \`jest.fn\`, fake timers, \`mockResolvedValue\`, and snapshot matchers are compatible.
- Vitest hoists \`vi.mock\` calls. Do not reference ordinary file-scope variables inside a mock factory unless their name starts with \`mock\`.
- Do not add new runtime dependencies.

If the file genuinely cannot be migrated without changing behavior, return exactly one line:
UNFIXABLE: <short reason>`;

export function buildRepairMessages(input: RepairPromptInput): ChatMessage[] {
  const scripts = Object.entries(input.packageScripts)
    .map(([name, value]) => `  ${name}: ${value}`)
    .join("\n");
  const reasons = input.reasons.length
    ? input.reasons.map((reason) => `- ${reason}`).join("\n")
    : "- The codemod could not make this file pass under Vitest.";

  return [
    { role: "system", content: REPAIR_SYSTEM_PROMPT },
    {
      role: "user",
      content: `Migrate this file: ${input.filePath}

Known issues detected by Capy:
${reasons}

package.json scripts:
${scripts || "  (none)"}

Generated vitest.config.mts:
\`\`\`ts
${input.vitestConfig}
\`\`\`

Current file:
\`\`\`ts
${input.source}
\`\`\`

Vitest failure output for this file:
\`\`\`
${truncate(input.failureOutput, 6000)}
\`\`\``,
    },
  ];
}
