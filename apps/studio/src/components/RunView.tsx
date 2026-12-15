import { useMemo, useState } from "react";
import { AlertTriangle, CircleStop, FolderGit2 } from "lucide-react";
import { abortRun } from "../lib/api";
import type { DiffInfo, RunEvent, RunSnapshot } from "../lib/types";
import { ActivityFeed } from "./ActivityFeed";
import { DiffDrawer, ReportDrawer } from "./Drawers";
import { FileQueue } from "./FileQueue";
import { Mascot } from "./Mascot";
import { PhaseRail } from "./PhaseRail";
import { StatsPanel } from "./StatsPanel";
import { SummaryCard } from "./SummaryCard";

type Props = {
  runId: string;
  snapshot: RunSnapshot | null;
  events: RunEvent[];
  diffs: Record<string, DiffInfo>;
  connected: boolean;
  error: string | null;
  onReset: () => void;
};

export function RunView({ runId, snapshot, events, diffs, connected, error, onReset }: Props) {
  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const [reportOpen, setReportOpen] = useState(false);

  const record = useMemo(
    () => snapshot?.summary.files.find((file) => file.path === selectedFile),
    [snapshot, selectedFile],
  );

  if (!snapshot) {
    return (
      <main className="run run--loading">
        <div className="loading-card">
          <Mascot mood="thinking" size={220} />
          <h2>Capy is sniffing out the repo…</h2>
          <p>Creating a safe workspace and connecting to the run stream.</p>
          {error && <div className="error-note">{error}</div>}
          <span className={`pill ${connected ? "pill--live" : "pill--muted"}`}>
            {connected ? "live" : "connecting"}
          </span>
        </div>
      </main>
    );
  }

  const summary = snapshot.summary;
  const done = snapshot.status !== "running";
  const running = snapshot.status === "running";
  const humanCount = summary.files.filter((file) => file.state === "needs-human").length;

  return (
    <main className="run">
      <div className="run__head">
        <div className="run__repo">
          <span className="run__icon">
            <FolderGit2 size={18} />
          </span>
          <div>
            <span className="run__eyebrow">migrating</span>
            <h1>
              {summary.sourcePath.includes("legacy-shop")
                ? "legacy-shop"
                : summary.sourcePath.includes("legacy-jest-app")
                ? "legacy-checkout"
                : shortenPath(summary.sourcePath)}
            </h1>
            <p>
              {summary.sourcePath.includes("legacy-") ? "bundled demo · " : ""}
              {snapshot.mode === "worktree" ? "git worktree" : "safe copy"} ·{" "}
              {summary.files.length} files in scope · run {runId.slice(-6)}
            </p>
          </div>
        </div>
        <div className="run__status">
          <span className={`status-pill status-pill--${snapshot.status}`}>
            {running ? "migrating" : snapshot.status === "success" ? "verified" : snapshot.status === "aborted" ? "aborted" : "needs a human"}
          </span>
          {humanCount > 0 && (
            <span className="status-pill status-pill--warn">
              <AlertTriangle size={13} /> {humanCount} for you
            </span>
          )}
          {running && (
            <button
              type="button"
              className="ghost-button ghost-button--small"
              onClick={() => void abortRun(runId)}
            >
              <CircleStop size={15} /> Stop
            </button>
          )}
        </div>
      </div>

      <PhaseRail events={events} />
      {error && <div className="error-note error-note--wide">{error}</div>}

      {done && (
        <SummaryCard
          snapshot={snapshot}
          onOpenReport={() => setReportOpen(true)}
          onSelectFile={setSelectedFile}
          onReset={onReset}
        />
      )}

      <div className="run-grid">
        <FileQueue files={summary.files} selected={selectedFile} onSelect={setSelectedFile} />
        <ActivityFeed
          events={events}
          diffs={diffs}
          runStatus={snapshot.status}
          onSelectFile={setSelectedFile}
        />
        <StatsPanel snapshot={snapshot} events={events} />
      </div>

      <DiffDrawer
        path={selectedFile}
        diff={selectedFile ? diffs[selectedFile] : undefined}
        record={record}
        onClose={() => setSelectedFile(null)}
        runId={runId}
      />
      <ReportDrawer open={reportOpen} runId={runId} onClose={() => setReportOpen(false)} />
    </main>
  );
}

function shortenPath(value: string): string {
  const parts = value.split(/[\\/]/).filter(Boolean);
  return parts.length <= 2 ? value : `…/${parts.slice(-2).join("/")}`;
}
