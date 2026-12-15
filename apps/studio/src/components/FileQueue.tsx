import { useMemo, useState } from "react";
import { AlertTriangle, Sparkles, Wand2, Check } from "lucide-react";
import type { FileRecord, FileState } from "../lib/types";

const PRIORITY: Record<FileState, number> = {
  "needs-human": 0,
  "needs-ai": 1,
  "ai-ok": 2,
  "codemod-ok": 3,
  passed: 4,
  pending: 5,
  skipped: 6,
};

const FILTERS = [
  { id: "all", label: "All" },
  { id: "ai", label: "AI" },
  { id: "codemod", label: "Codemods" },
  { id: "attention", label: "Needs human" },
] as const;

type FilterId = (typeof FILTERS)[number]["id"];

export function FileQueue({
  files,
  selected,
  onSelect,
}: {
  files: FileRecord[];
  selected: string | null;
  onSelect: (path: string) => void;
}) {
  const [filter, setFilter] = useState<FilterId>("all");

  const counts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const file of files) map[file.state] = (map[file.state] ?? 0) + 1;
    return map;
  }, [files]);

  const visible = useMemo(() => {
    const filtered = files.filter((file) => {
      if (filter === "all") return true;
      if (filter === "ai") return file.state === "needs-ai" || file.attempts > 0;
      if (filter === "codemod") return file.state === "codemod-ok" || file.state === "passed";
      return file.state === "needs-human";
    });
    return [...filtered].sort(
      (a, b) => PRIORITY[a.state] - PRIORITY[b.state] || a.path.localeCompare(b.path),
    );
  }, [files, filter]);

  const tokenFree = files.filter(
    (file) => (file.state === "codemod-ok" || file.state === "passed") && file.attempts === 0,
  ).length;

  return (
    <section className="panel panel--queue">
      <header className="panel__header">
        <div>
          <h3 className="panel__title">Migration queue</h3>
          <p className="panel__sub">
            {files.length} units · {tokenFree} token-free
          </p>
        </div>
        <div className="queue-badges">
          <StateBadge state="needs-ai" count={counts["needs-ai"] ?? 0} />
          <StateBadge state="needs-human" count={counts["needs-human"] ?? 0} />
        </div>
      </header>
      <div className="feed-tabs">
        {FILTERS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`feed-tab ${filter === item.id ? "feed-tab--active" : ""}`}
            onClick={() => setFilter(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div className="panel__scroll">
        {visible.length === 0 && <div className="empty">Nothing here yet.</div>}
        {visible.map((file) => (
          <button
            key={file.path}
            type="button"
            className={`file-row ${selected === file.path ? "file-row--selected" : ""}`}
            onClick={() => onSelect(file.path)}
          >
            <StateIcon state={file.state} />
            <span className="file-row__copy">
              <span className="file-row__path">{file.path}</span>
              <span className="file-row__meta">
                {file.reason ? (
                  <span className="file-row__reason">{file.reason}</span>
                ) : file.notes.length > 0 ? (
                  <span>{file.notes[0]}</span>
                ) : (
                  <span className="file-row__muted">clean</span>
                )}
              </span>
            </span>
            <StateChip state={file.state} />
          </button>
        ))}
      </div>
    </section>
  );
}

function StateIcon({ state }: { state: FileState }) {
  if (state === "needs-human") return <AlertTriangle size={16} className="state-icon state-icon--warn" />;
  if (state === "needs-ai") return <Sparkles size={16} className="state-icon state-icon--ai" />;
  if (state === "ai-ok") return <Sparkles size={16} className="state-icon state-icon--ai" />;
  if (state === "passed") return <Check size={16} className="state-icon state-icon--ok" />;
  return <Wand2 size={16} className="state-icon state-icon--codemod" />;
}

function StateChip({ state }: { state: FileState }) {
  const labels: Record<FileState, string> = {
    pending: "queued",
    "codemod-ok": "codemod",
    "needs-ai": "AI queued",
    "ai-ok": "AI fixed",
    passed: "pass",
    "needs-human": "human",
    skipped: "skipped",
  };
  return <span className={`state-chip state-chip--${state}`}>{labels[state]}</span>;
}

function StateBadge({ state, count }: { state: FileState; count: number }) {
  if (count === 0) return null;
  return (
    <span className={`state-chip state-chip--${state} state-chip--badge`}>
      {count} {state === "needs-ai" ? "for AI" : "for you"}
    </span>
  );
}
