import { useEffect, useMemo, useRef, useState } from "react";
import { Bot, FlaskConical, FileCode2, ListChecks, Terminal } from "lucide-react";
import type { DiffInfo, RunEvent } from "../lib/types";

const TABS = [
  { id: "all", label: "Everything" },
  { id: "nexus", label: "Nexus Auto" },
  { id: "tests", label: "Tests" },
  { id: "files", label: "Files" },
] as const;

type TabId = (typeof TABS)[number]["id"];

export function ActivityFeed({
  events,
  diffs,
  runStatus,
  onSelectFile,
}: {
  events: RunEvent[];
  diffs: Record<string, DiffInfo>;
  runStatus: string;
  onSelectFile: (path: string) => void;
}) {
  const [tab, setTab] = useState<TabId>("all");
  const [, setTick] = useState(0);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const pinnedRef = useRef(true);

  useEffect(() => {
    const timer = window.setInterval(() => setTick((value) => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const node = scrollRef.current;
    if (node && pinnedRef.current) {
      node.scrollTop = node.scrollHeight;
    }
  }, [events.length, tab]);

  const stream = useMemo(() => {
    let file: string | undefined;
    let text = "";
    let thinking = "";
    let at = 0;
    for (const event of events) {
      if (event.type === "ai-stream") {
        if (event.file !== file) {
          file = event.file;
          text = "";
          thinking = "";
        }
        if (event.kind === "thinking") thinking += event.chunk;
        else text += event.chunk;
        at = Date.now();
      } else if (event.type === "llm" && event.turn.file === file) {
        at = Date.now();
      }
    }
    return { file, text, thinking, fresh: Date.now() - at < 6000 };
  }, [events]);

  const visible = useMemo(() => {
    return events.filter((event) => {
      if (event.type === "ai-stream") return false;
      if (tab === "nexus") return event.type === "llm" || (event.type === "log" && event.level !== "debug");
      if (tab === "tests") return event.type === "tests" || (event.type === "log" && event.level === "debug");
      if (tab === "files") return event.type === "file" || event.type === "diff";
      return event.type !== "log" || event.level !== "debug";
    });
  }, [events, tab]);

  return (
    <section className="panel panel--feed">
      <header className="panel__header">
        <div>
          <h3 className="panel__title">Live from the hot spring</h3>
          <p className="panel__sub">every token, model and test — in order</p>
        </div>
        <div className="feed-tabs">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`feed-tab ${tab === item.id ? "feed-tab--active" : ""}`}
              onClick={() => setTab(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </header>

      {runStatus === "running" && stream.fresh && stream.file && (
        <div className="stream-box">
          <div className="stream-box__head">
            <Bot size={15} />
            <span>Nexus Auto is writing {stream.file}</span>
            <span className="stream-box__caret" />
          </div>
          {stream.thinking && <pre className="stream-think">{lastLines(stream.thinking, 4)}</pre>}
          <pre className="stream-code">{lastLines(stream.text, 18)}</pre>
        </div>
      )}

      <div
        className="panel__scroll feed"
        ref={scrollRef}
        onScroll={(event) => {
          const node = event.currentTarget;
          pinnedRef.current = node.scrollHeight - node.scrollTop - node.clientHeight < 80;
        }}
      >
        {visible.length === 0 && <div className="empty">Waiting for Capy to start…</div>}
        {visible.map((event, index) => (
          <FeedItem
            key={index}
            event={event}
            diff={event.type === "diff" ? diffs[event.path] : undefined}
            onSelectFile={onSelectFile}
          />
        ))}
      </div>
    </section>
  );
}

function lastLines(text: string, count: number): string {
  const lines = text.replace(/\r/g, "").split("\n");
  return lines.slice(-count).join("\n");
}

function FeedItem({
  event,
  diff,
  onSelectFile,
}: {
  event: RunEvent;
  diff?: DiffInfo;
  onSelectFile: (path: string) => void;
}) {
  if (event.type === "phase-start") {
    return (
      <div className="feed-divider">
        <span>{event.message}</span>
      </div>
    );
  }
  if (event.type === "phase-end") {
    return (
      <div className="feed-item feed-item--phase">
        <CheckDot />
        <span>{event.message}</span>
      </div>
    );
  }
  if (event.type === "log") {
    return (
      <div className={`feed-item feed-item--log feed-item--${event.level}`}>
        <span className="feed-item__bullet" />
        <span className={event.level === "debug" ? "feed-mono" : ""}>{event.message}</span>
      </div>
    );
  }
  if (event.type === "file") {
    return (
      <button type="button" className="feed-item feed-item--file" onClick={() => onSelectFile(event.path)}>
        <FileCode2 size={14} />
        <span className="feed-file-path">{event.path}</span>
        <span className={`state-chip state-chip--${event.state}`}>{shortState(event.state)}</span>
      </button>
    );
  }
  if (event.type === "diff") {
    return (
      <button type="button" className="feed-item feed-item--diff" onClick={() => onSelectFile(event.path)}>
        <span className="diff-counts">
          <span className="diff-added">+{event.added}</span>
          <span className="diff-removed">−{event.removed}</span>
        </span>
        <span className="feed-file-path">{event.path}</span>
        <span className="feed-dim">view diff</span>
      </button>
    );
  }
  if (event.type === "tests") {
    const summary = event.summary;
    return (
      <div className={`test-card ${summary.success ? "test-card--ok" : "test-card--fail"}`}>
        <div className="test-card__head">
          <FlaskConical size={16} />
          <strong>{summary.runner === "jest" ? "Jest baseline" : "Vitest run"}</strong>
          <span className={`test-pill ${summary.success ? "test-pill--ok" : "test-pill--fail"}`}>
            {summary.success ? "green" : "failing"}
          </span>
        </div>
        <div className="test-card__numbers">
          <span>
            {summary.passed}/{summary.tests} passed
          </span>
          {summary.failed > 0 && <span className="diff-removed">{summary.failed} failed</span>}
          <span className="feed-dim">{(summary.durationMs / 1000).toFixed(1)}s</span>
        </div>
        {summary.failedFiles.length > 0 && (
          <div className="test-card__fails">
            {summary.failedFiles.slice(0, 4).map((file) => (
              <button key={file} type="button" onClick={() => onSelectFile(file)}>
                {file}
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }
  if (event.type === "llm") {
    const turn = event.turn;
    return (
      <div className={`llm-card ${turn.status === "ok" ? "llm-card--ok" : "llm-card--error"}`}>
        <div className="llm-card__head">
          <Bot size={15} />
          <strong>Nexus Auto</strong>
          <span className="model-chip">{turn.servedModel}</span>
          {turn.file && <span className="llm-card__file">{turn.file}</span>}
        </div>
        <div className="llm-card__meta">
          <span>{(turn.latencyMs / 1000).toFixed(1)}s</span>
          <span>{turn.promptTokens + turn.completionTokens} tokens</span>
          <span className="llm-cost">${turn.costUsd.toFixed(4)}</span>
          <span className="feed-dim">
            Opus would be ${turn.estimatedOpusCostUsd.toFixed(4)}
          </span>
        </div>
        {turn.status === "error" && <div className="llm-card__error">{turn.detail}</div>}
      </div>
    );
  }
  if (event.type === "run-started") {
    return (
      <div className="feed-item feed-item--phase">
        <ListChecks size={14} />
        <span>Workspace ready ({event.mode}) at {event.workPath}</span>
      </div>
    );
  }
  return null;
}

function CheckDot() {
  return <span className="check-dot" />;
}

function shortState(state: string): string {
  const map: Record<string, string> = {
    pending: "queued",
    "codemod-ok": "codemod",
    "needs-ai": "AI queued",
    "ai-ok": "AI fixed",
    passed: "pass",
    "needs-human": "human",
    skipped: "skipped",
  };
  return map[state] ?? state;
}
