import { useEffect, useState } from "react";
import { Clock, GitBranch, Zap } from "lucide-react";
import type { RunEvent, RunSnapshot } from "../lib/types";
import { Mascot, type MascotMood } from "./Mascot";
import { phaseTimeline } from "./PhaseRail";

export function StatsPanel({ snapshot, events }: { snapshot: RunSnapshot; events: RunEvent[] }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const timeline = phaseTimeline(events);
  const current = timeline.find((phase) => phase.state === "active");
  const summary = snapshot.summary;
  const llm = summary.llm;
  const saved = Math.max(0, llm.estimatedOpusCostUsd - llm.costUsd);
  const rate = llm.estimatedOpusCostUsd > 0 ? (saved / llm.estimatedOpusCostUsd) * 100 : 0;
  const maxModelTurns = Math.max(1, ...Object.values(llm.servedModels));
  const mood = moodFor(snapshot, current?.id);
  const message = messageFor(snapshot, current);

  return (
    <aside className="stats">
      <section className="panel panel--mascot">
        <Mascot mood={mood} size={230} />
        <div className="speech speech--stats">{message}</div>
      </section>

      <section className="panel panel--stat">
        <header className="panel__header">
          <h3 className="panel__title">Tests</h3>
        </header>
        <div className="test-compare">
          <div className="test-compare__row">
            <span className="test-compare__label">Before</span>
            <span className="test-compare__runner">jest</span>
            <span className="test-compare__value">
              {summary.baseline ? `${summary.baseline.passed}/${summary.baseline.tests}` : "—"}
            </span>
          </div>
          <div className="test-compare__row">
            <span className="test-compare__label">After</span>
            <span className="test-compare__runner">vitest</span>
            <span className={`test-compare__value ${summary.final?.success ? "test-compare__value--ok" : ""}`}>
              {summary.final ? `${summary.final.passed}/${summary.final.tests}` : "—"}
            </span>
          </div>
        </div>
      </section>

      <section className="panel panel--stat">
        <header className="panel__header">
          <h3 className="panel__title">Nexus Auto</h3>
          <span className="panel__hint">
            <Zap size={13} /> {llm.turns} turns
          </span>
        </header>
        <div className="cost-grid">
          <div className="cost-cell">
            <span className="cost-cell__label">actual</span>
            <span className="cost-cell__value">${llm.costUsd.toFixed(4)}</span>
          </div>
          <div className="cost-cell">
            <span className="cost-cell__label">opus 5.5 est.</span>
            <span className="cost-cell__value cost-cell__value--muted">
              ${llm.estimatedOpusCostUsd.toFixed(4)}
            </span>
          </div>
          <div className="cost-cell cost-cell--saved">
            <span className="cost-cell__label">saved</span>
            <span className="cost-cell__value">
              ${saved.toFixed(4)} <small>{rate.toFixed(0)}%</small>
            </span>
          </div>
        </div>
        <div className="routes">
          {Object.entries(llm.servedModels).length === 0 && (
            <div className="empty">Auto has not needed a turn yet — codemods are free.</div>
          )}
          {Object.entries(llm.servedModels).map(([model, count]) => (
            <div key={model} className="route-row">
              <span className="route-row__model">{model}</span>
              <span className="route-row__bar">
                <span style={{ width: `${(count / maxModelTurns) * 100}%` }} />
              </span>
              <span className="route-row__count">×{count}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="panel panel--stat panel--meta">
        <div className="meta-row">
          <Clock size={14} />
          <span>elapsed {formatElapsed(snapshot.startedAt, now)}</span>
        </div>
        <div className="meta-row">
          <GitBranch size={14} />
          <span>
            {summary.mode === "worktree" ? "git worktree" : "copied workspace"} · source untouched
          </span>
        </div>
        <div className="meta-row meta-row--dim">
          <span>run {snapshot.runId}</span>
        </div>
      </section>
    </aside>
  );
}

function moodFor(snapshot: RunSnapshot, phase?: string): MascotMood {
  if (snapshot.status === "success") return "happy";
  if (snapshot.status === "failed" || snapshot.status === "aborted") return "worried";
  switch (phase) {
    case "prepare":
      return "thinking";
    case "baseline":
    case "verify":
      return "testing";
    case "codemod":
    case "install":
      return "working";
    case "repair":
      return "thinking";
    case "finalize":
      return "happy";
    default:
      return "idle";
  }
}

function messageFor(snapshot: RunSnapshot, phase?: { id: string; message?: string }): string {
  if (snapshot.status === "success") return "All green. Time for a yuzu.";
  if (snapshot.status === "aborted") return "Okay, stepping out of the spring.";
  if (snapshot.status === "failed") return "Some files still need a human. I wrote it all down.";
  switch (phase?.id) {
    case "prepare":
      return "Copying the repo somewhere safe…";
    case "baseline":
      return "Counting the tests we must keep green…";
    case "codemod":
      return "Codemods are doing the boring 80%. Free of charge.";
    case "install":
      return "Swapping Jest for Vitest…";
    case "verify":
      return "Tests are soaking. I'll wait.";
    case "repair":
      return "Nexus Auto is untangling the gnarly bits…";
    case "finalize":
      return "Writing the receipt…";
    default:
      return "Warming up the spring…";
  }
}

function formatElapsed(startedAt: number, now: number): string {
  const seconds = Math.max(0, Math.floor((now - startedAt) / 1000));
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return minutes > 0 ? `${minutes}m ${String(rest).padStart(2, "0")}s` : `${rest}s`;
}
