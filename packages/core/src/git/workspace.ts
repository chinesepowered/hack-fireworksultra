import fs from "node:fs/promises";
import path from "node:path";
import { execa } from "execa";
import { COPY_EXCLUDES } from "../util/paths.js";

export type WorkspaceMode = "copy" | "worktree";

export async function prepareWorkspace(
  targetPath: string,
  workPath: string,
  branchName: string,
): Promise<WorkspaceMode> {
  await fs.mkdir(path.dirname(workPath), { recursive: true });
  await removeExisting(workPath);

  const gitPath = path.join(targetPath, ".git");
  let hasGit = false;
  try {
    await fs.access(gitPath);
    hasGit = true;
  } catch {
    hasGit = false;
  }

  if (hasGit) {
    try {
      await execa("git", ["worktree", "add", workPath, "-b", branchName], {
        cwd: targetPath,
      });
      return "worktree";
    } catch (error) {
      throw new Error(
        `Could not create a git worktree in ${workPath}: ${error instanceof Error ? error.message : String(error)}. Tip: uncommitted work in the target repo blocks Capy's safety branch.`,
      );
    }
  }

  await copyTree(targetPath, workPath);
  return "copy";
}

async function removeExisting(workPath: string): Promise<void> {
  await fs.rm(workPath, { recursive: true, force: true });
  // If the path used to be a git worktree, prune its metadata too.
  try {
    await execa("git", ["worktree", "prune"], { cwd: path.dirname(workPath) });
  } catch {
    // not a git repo; nothing to prune
  }
}

async function copyTree(source: string, dest: string): Promise<void> {
  await fs.cp(source, dest, {
    recursive: true,
    filter: (src) => {
      const rel = path.relative(source, src);
      if (!rel) return true;
      const segments = rel.split(path.sep);
      return !segments.some((segment) => COPY_EXCLUDES.includes(segment));
    },
  });
}
