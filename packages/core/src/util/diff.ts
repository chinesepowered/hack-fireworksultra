import { createTwoFilesPatch } from "diff";
import { truncate } from "./paths.js";

export type DiffInfo = {
  diff: string;
  added: number;
  removed: number;
};

export function makeDiff(filePath: string, before: string, after: string): DiffInfo {
  if (before === after) return { diff: "", added: 0, removed: 0 };
  const oldName = before === "" ? "/dev/null" : `a/${filePath}`;
  const newName = after === "" ? "/dev/null" : `b/${filePath}`;
  const patch = createTwoFilesPatch(
    oldName,
    newName,
    before,
    after,
    "",
    "",
    { context: 3 },
  );
  const lines = patch.split("\n");
  const added = lines.filter((line) => line.startsWith("+") && !line.startsWith("+++")).length;
  const removed = lines.filter((line) => line.startsWith("-") && !line.startsWith("---")).length;
  return { diff: truncate(patch, 60_000), added, removed };
}
