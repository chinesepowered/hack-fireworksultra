import { Check } from "lucide-react";
import type { Phase, RunEvent } from "../lib/types";

const PHASES: Array<{ id: Phase; label: string }> = [
  { id: "prepare", label: "Workspace" },
  { id: "baseline", label: "Jest baseline" },
  { id: "codemod", label: "Codemods" },
  { id: "install", label: "Install" },
  { id: "verify", label: "Verify" },
  { id: "repair", label: "Nexus Auto" },
  { id: "finalize", label: "Report" },
];

export function phaseTimeline(events: RunEvent[]) {
  const states = new Map<Phase, { state: "pending" | "active" | "done"; message?: string }>();
  for (const event of events) {
    if (event.type === "phase-start") {
      states.set(event.phase, { state: "active", message: event.message });
    }
    if (event.type === "phase-end") {
      states.set(event.phase, { state: "done", message: event.message });
    }
  }
  return PHASES.map((phase) => ({
    ...phase,
    ...(states.get(phase.id) ?? { state: "pending" as const }),
  }));
}

export function PhaseRail({ events }: { events: RunEvent[] }) {
  const timeline = phaseTimeline(events);
  return (
    <nav className="phase-rail">
      {timeline.map((phase, index) => (
        <div key={phase.id} className={`phase phase--${phase.state}`}>
          <div className="phase__node">
            <span className="phase__dot">
              {phase.state === "done" ? <Check size={12} strokeWidth={3} /> : null}
            </span>
            {index < timeline.length - 1 && <span className="phase__connector" />}
          </div>
          <span className="phase__label">{phase.label}</span>
        </div>
      ))}
    </nav>
  );
}
