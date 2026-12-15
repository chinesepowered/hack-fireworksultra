import { BookOpen, Flame, Radio } from "lucide-react";
import type { Health } from "../lib/types";
import { CapyMark } from "./CapyMark";

type Props = {
  health: Health | null;
  connected: boolean;
  runActive: boolean;
};

export function Topbar({ health, connected, runActive }: Props) {
  return (
    <header className="topbar">
      <a className="brand" href="/" onClick={(event) => {
        if (runActive) {
          event.preventDefault();
          location.href = "/";
        }
      }}>
        <span className="brand__mark">
          <CapyMark size={26} />
        </span>
        <span className="brand__text">
          <strong>Capy</strong>
          <small>the calm migration agent</small>
        </span>
      </a>
      <div className="topbar__right">
        <span className={`pill ${connected ? "pill--live" : "pill--muted"}`}>
          <Radio size={13} />
          {connected ? "live" : runActive ? "connecting" : "local"}
        </span>
        <span className="pill pill--nexus">
          <Flame size={14} />
          Nexus Auto
        </span>
        {health && (
          <span className={`pill ${health.hasKey ? "pill--key" : "pill--warn"}`}>
            <span className="pill__dot" />
            {health.hasKey ? "key ready" : "no key"}
          </span>
        )}
        <a className="topbar__link" href="https://docs.fireworks.ai/nexus" target="_blank" rel="noreferrer">
          <BookOpen size={15} />
          docs
        </a>
      </div>
    </header>
  );
}
