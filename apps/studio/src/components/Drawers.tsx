import { useEffect, useState } from "react";
import { Download, FileText, X } from "lucide-react";
import { patchUrl, reportUrl } from "../lib/api";
import type { DiffInfo, FileRecord } from "../lib/types";

export function DiffDrawer({
  path,
  diff,
  record,
  onClose,
  runId,
}: {
  path: string | null;
  diff: DiffInfo | undefined;
  record: FileRecord | undefined;
  onClose: () => void;
  runId: string;
}) {
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose]);

  if (!path) return null;
  const lines = diff?.diff.split("\n") ?? [];
  return (
    <div className="drawer" role="dialog" aria-modal="true">
      <button type="button" className="drawer__overlay" aria-label="Close diff" onClick={onClose} />
      <aside className="drawer__panel">
        <header className="drawer__header">
          <div>
            <span className="drawer__eyebrow">diff</span>
            <h3>{path}</h3>
            <div className="drawer__meta">
              {record && <span className={`state-chip state-chip--${record.state}`}>{record.state}</span>}
              {diff && (
                <>
                  <span className="diff-added">+{diff.added}</span>
                  <span className="diff-removed">−{diff.removed}</span>
                </>
              )}
              {record?.notes.map((note) => (
                <span key={note} className="drawer__note">
                  {note}
                </span>
              ))}
            </div>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </header>
        {record?.reason && <div className="drawer__reason">{record.reason}</div>}
        <div className="drawer__body">
          {diff ? (
            <div className="diff">
              {lines.map((line, index) => (
                <div key={index} className={diffLineClass(line)}>
                  {line || " "}
                </div>
              ))}
            </div>
          ) : (
            <div className="empty">No textual diff for this file yet.</div>
          )}
        </div>
        <footer className="drawer__footer">
          <a className="ghost-button" href={patchUrl(runId)} target="_blank" rel="noreferrer">
            <Download size={15} /> Download full patch
          </a>
          <span className="drawer__hint">Esc to close</span>
        </footer>
      </aside>
    </div>
  );
}

export function ReportDrawer({
  open,
  runId,
  onClose,
}: {
  open: boolean;
  runId: string;
  onClose: () => void;
}) {
  const [text, setText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setText(null);
    setError(null);
    void fetch(reportUrl(runId))
      .then(async (response) => {
        if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
        setText(await response.text());
      })
      .catch((caught) => setError(caught instanceof Error ? caught.message : String(caught)));
  }, [open, runId]);

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose]);

  if (!open) return null;
  return (
    <div className="drawer" role="dialog" aria-modal="true">
      <button type="button" className="drawer__overlay" aria-label="Close report" onClick={onClose} />
      <aside className="drawer__panel drawer__panel--report">
        <header className="drawer__header">
          <div>
            <span className="drawer__eyebrow">migration report</span>
            <h3>Capy's receipt</h3>
            <div className="drawer__meta">
              <span className="drawer__note">markdown · generated from the actual run</span>
            </div>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </header>
        <div className="drawer__body">
          {error && <div className="error-note">{error}</div>}
          {!text && !error && <div className="empty">Fetching report…</div>}
          {text && <pre className="report-view">{text}</pre>}
        </div>
        <footer className="drawer__footer">
          <a className="ghost-button" href={reportUrl(runId)} target="_blank" rel="noreferrer">
            <FileText size={15} /> Open raw markdown
          </a>
          <span className="drawer__hint">Esc to close</span>
        </footer>
      </aside>
    </div>
  );
}

function diffLineClass(line: string): string {
  if (line.startsWith("+++") || line.startsWith("---")) return "diff__line diff__line--file";
  if (line.startsWith("@@")) return "diff__line diff__line--hunk";
  if (line.startsWith("+")) return "diff__line diff__line--add";
  if (line.startsWith("-")) return "diff__line diff__line--remove";
  if (line.startsWith("\\")) return "diff__line diff__line--meta";
  return "diff__line";
}
