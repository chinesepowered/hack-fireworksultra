import { AlertTriangle, ArrowUpRight, Download, FileText, RotateCcw, Sparkles } from "lucide-react";
import type { RunSnapshot } from "../lib/types";
import { patchUrl } from "../lib/api";
import { Mascot } from "./Mascot";

export function SummaryCard({
  snapshot,
  onOpenReport,
  onSelectFile,
  onReset,
}: {
  snapshot: RunSnapshot;
  onOpenReport: () => void;
  onSelectFile: (path: string) => void;
  onReset: () => void;
}) {
  const summary = snapshot.summary;
  const llm = summary.llm;
  const saved = Math.max(0, llm.estimatedOpusCostUsd - llm.costUsd);
  const rate = llm.estimatedOpusCostUsd > 0 ? (saved / llm.estimatedOpusCostUsd) * 100 : 0;
  const aiFiles = summary.files.filter((file) => file.attempts > 0).length;
  const tokenFree = summary.files.filter(
    (file) => file.attempts === 0 && (file.state === "codemod-ok" || file.state === "passed"),
  ).length;
  const needsHuman = summary.files.filter((file) => file.state === "needs-human");
  const final = summary.final;

  return (
    <section className={`summary-card ${summary.success ? "summary-card--ok" : "summary-card--warn"}`}>
      <div className="summary-card__mascot">
        <Mascot mood={summary.success ? "happy" : "worried"} size={150} />
      </div>
      <div className="summary-card__body">
        <div className="summary-card__eyebrow">
          {summary.success ? <Sparkles size={14} /> : <AlertTriangle size={14} />}
          {summary.success
            ? needsHuman.length > 0
              ? "migration verified · pre-existing failures flagged"
              : "migration verified"
            : "finished with notes"}
        </div>
        <h2>
          {summary.success
            ? "Migrated. Verified. Calm."
            : `${needsHuman.length} file${needsHuman.length === 1 ? "" : "s"} need a human.`}
        </h2>
        <p>
          {summary.success
            ? `${final?.passed ?? 0}/${final?.tests ?? 0} tests pass under ${final?.runner ?? "vitest"}. The source checkout was never touched.${
                needsHuman.length > 0
                  ? ` ${needsHuman.length} pre-existing Jest failure${needsHuman.length === 1 ? " is" : "s are"} flagged, not hidden.`
                  : ""
              }`
            : "Capy isolated the hard cases, wrote down exactly why, and kept the rest of the suite green."}
        </p>
        <div className="summary-stats">
          <SummaryStat label="tests" value={`${final?.passed ?? 0}/${final?.tests ?? 0}`} tone="ok" />
          <SummaryStat label="token-free files" value={String(tokenFree)} />
          <SummaryStat label="AI repairs" value={String(aiFiles)} tone="ai" />
          <SummaryStat label="actual cost" value={`$${llm.costUsd.toFixed(4)}`} />
          <SummaryStat label="saved vs Opus" value={`$${saved.toFixed(3)}`} hint={`${rate.toFixed(0)}%`} tone="ok" />
        </div>
        {needsHuman.length > 0 && (
          <div className="summary-human">
            {needsHuman.map((file) => (
              <button key={file.path} type="button" onClick={() => onSelectFile(file.path)}>
                <AlertTriangle size={13} />
                <span>{file.path}</span>
                <small>{file.reason ?? "still failing"}</small>
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="summary-card__actions">
        <button type="button" className="primary-button primary-button--small" onClick={onOpenReport}>
          <FileText size={16} /> View report
        </button>
        <a className="ghost-button" href={patchUrl(snapshot.runId)} target="_blank" rel="noreferrer">
          <Download size={16} /> capy.patch
        </a>
        <button type="button" className="ghost-button" onClick={onReset}>
          <RotateCcw size={16} /> Run again
        </button>
        <a className="text-link" href={patchUrl(snapshot.runId)} target="_blank" rel="noreferrer">
          inspect the diff <ArrowUpRight size={14} />
        </a>
      </div>
    </section>
  );
}

function SummaryStat({
  label,
  value,
  hint,
  tone,
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: "ok" | "ai";
}) {
  return (
    <div className={`summary-stat ${tone ? `summary-stat--${tone}` : ""}`}>
      <span className="summary-stat__value">{value}</span>
      {hint && <span className="summary-stat__hint">{hint}</span>}
      <span className="summary-stat__label">{label}</span>
    </div>
  );
}
