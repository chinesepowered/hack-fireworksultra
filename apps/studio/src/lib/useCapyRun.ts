import { useEffect, useRef, useState } from "react";
import { getRun } from "./api";
import type { DiffInfo, RunEvent, RunSnapshot, RunSummary } from "./types";

type RunState = {
  snapshot: RunSnapshot | null;
  events: RunEvent[];
  diffs: Record<string, DiffInfo>;
  connected: boolean;
  error: string | null;
};

export function useCapyRun(runId: string | null): RunState {
  const [snapshot, setSnapshot] = useState<RunSnapshot | null>(null);
  const [events, setEvents] = useState<RunEvent[]>([]);
  const [diffs, setDiffs] = useState<Record<string, DiffInfo>>({});
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sourceRef = useRef<EventSource | null>(null);

  useEffect(() => {
    if (!runId) {
      setSnapshot(null);
      setEvents([]);
      setDiffs({});
      setConnected(false);
      setError(null);
      return;
    }
    let cancelled = false;
    let retryTimer: number | undefined;

    const connect = async () => {
      if (cancelled) return;
      try {
        const snap = await getRun(runId);
        if (cancelled) return;
        setSnapshot(snap);
        setEvents(snap.events);
        setDiffs(collectDiffs(snap.events));
        setError(null);
        sourceRef.current?.close();
        const source = new EventSource(`/api/runs/${runId}/events?replay=0`);
        sourceRef.current = source;
        source.onopen = () => setConnected(true);
        source.onmessage = (message) => {
          const event = JSON.parse(message.data) as RunEvent;
          setEvents((previous) => [...previous, event].slice(-2000));
          setSnapshot((previous) => (previous ? applyEvent(previous, event) : previous));
          if (event.type === "diff") {
            setDiffs((previous) => ({
              ...previous,
              [event.path]: { diff: event.diff, added: event.added, removed: event.removed },
            }));
          }
        };
        source.onerror = () => {
          setConnected(false);
          source.close();
          if (!cancelled) retryTimer = window.setTimeout(connect, 1500);
        };
      } catch (caught) {
        if (cancelled) return;
        setError(caught instanceof Error ? caught.message : String(caught));
        retryTimer = window.setTimeout(connect, 1500);
      }
    };

    void connect();
    return () => {
      cancelled = true;
      sourceRef.current?.close();
      if (retryTimer) window.clearTimeout(retryTimer);
    };
  }, [runId]);

  return { snapshot, events, diffs, connected, error };
}

function collectDiffs(events: RunEvent[]): Record<string, DiffInfo> {
  const out: Record<string, DiffInfo> = {};
  for (const event of events) {
    if (event.type === "diff") {
      out[event.path] = { diff: event.diff, added: event.added, removed: event.removed };
    }
  }
  return out;
}

function applyEvent(snapshot: RunSnapshot, event: RunEvent): RunSnapshot {
  switch (event.type) {
    case "run-started":
      return { ...snapshot, workPath: event.workPath, mode: event.mode };
    case "file": {
      const files = [...snapshot.summary.files];
      const index = files.findIndex((file) => file.path === event.path);
      if (index >= 0) {
        files[index] = {
          ...files[index]!,
          state: event.state,
          reason: event.reason,
          notes: event.notes ?? files[index]!.notes,
        };
      } else {
        files.push({
          path: event.path,
          state: event.state,
          reason: event.reason,
          notes: event.notes ?? [],
          attempts: 0,
          bytesBefore: 0,
          bytesAfter: 0,
        });
      }
      return { ...snapshot, summary: { ...snapshot.summary, files } };
    }
    case "tests": {
      if (event.phase === "baseline") {
        return { ...snapshot, summary: { ...snapshot.summary, baseline: event.summary } };
      }
      return { ...snapshot, summary: { ...snapshot.summary, final: event.summary } };
    }
    case "llm": {
      const turn = event.turn;
      if (turn.status !== "ok") return snapshot;
      const llm = snapshot.summary.llm;
      return {
        ...snapshot,
        summary: {
          ...snapshot.summary,
          llm: {
            turns: llm.turns + 1,
            promptTokens: llm.promptTokens + turn.promptTokens,
            completionTokens: llm.completionTokens + turn.completionTokens,
            costUsd: llm.costUsd + turn.costUsd,
            estimatedOpusCostUsd: llm.estimatedOpusCostUsd + turn.estimatedOpusCostUsd,
            servedModels: {
              ...llm.servedModels,
              [turn.servedModel]: (llm.servedModels[turn.servedModel] ?? 0) + 1,
            },
          },
        },
      };
    }
    case "run-end": {
      const summary: RunSummary = event.summary;
      return {
        ...snapshot,
        status: summary.success ? "success" : snapshot.status === "aborted" ? "aborted" : "failed",
        finishedAt: summary.finishedAt,
        summary,
      };
    }
    default:
      return snapshot;
  }
}
