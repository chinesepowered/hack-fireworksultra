import ts from "typescript";

export type ValidationResult =
  | { ok: true; code: string }
  | { ok: false; reason: string; unfixable?: boolean };

export function extractProposedFile(
  response: string,
  currentSource: string,
): ValidationResult {
  const trimmed = response.trim();
  if (/^UNFIXABLE\s*:/i.test(trimmed)) {
    return { ok: false, reason: trimmed, unfixable: true };
  }

  const fence = /```(?:ts|tsx|js|jsx|typescript|javascript)?\s*\n([\s\S]*?)```/i.exec(response);
  const code = (fence?.[1] ?? response).trim();
  if (!code) return { ok: false, reason: "The model returned an empty file." };
  if (code === currentSource.trim()) {
    return { ok: false, reason: "The model returned the file unchanged." };
  }
  if (code.length > currentSource.length * 4 + 2000) {
    return { ok: false, reason: "The proposed file grew suspiciously large; refusing to apply it." };
  }
  if (!/\b(describe|it|test|expect)\b/.test(code)) {
    return { ok: false, reason: "The proposed file does not look like a test file." };
  }

  const result = ts.transpileModule(code, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
      jsx: ts.JsxEmit.Preserve,
    },
    reportDiagnostics: true,
  });
  const syntaxError = result.diagnostics?.find(
    (diagnostic) => diagnostic.category === ts.DiagnosticCategory.Error,
  );
  if (syntaxError) {
    const message = ts.flattenDiagnosticMessageText(syntaxError.messageText, "\n");
    return { ok: false, reason: `The proposed file has a syntax error: ${message}` };
  }

  return { ok: true, code: `${code}\n` };
}
