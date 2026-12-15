import fs from "node:fs";
import path from "node:path";

export const COPY_EXCLUDES = [
  "node_modules",
  ".git",
  ".capy",
  "dist",
  "build",
  "out",
  "coverage",
  ".jest-cache",
  ".turbo",
  ".next",
  ".vite",
];

export function isDirectory(p: string): boolean {
  try {
    return fs.statSync(p).isDirectory();
  } catch {
    return false;
  }
}

export async function pathExists(p: string): Promise<boolean> {
  return fs.existsSync(p);
}

export function toPosix(p: string): string {
  return p.split(path.sep).join("/");
}

export function relativeTo(root: string, target: string): string {
  return toPosix(path.relative(root, target)) || ".";
}

export function sanitizeSegment(value: string): string {
  return value.replace(/[^a-zA-Z0-9_-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48) || "run";
}

export function countWords(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}

export function truncate(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  return `${text.slice(0, maxChars)}\n… [truncated ${text.length - maxChars} chars]`;
}
