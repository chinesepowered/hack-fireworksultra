import { useEffect, useState } from "react";
import { getHealth, getRecipes, startRun } from "./lib/api";
import type { Health, RecipeInfo } from "./lib/types";
import { useCapyRun } from "./lib/useCapyRun";
import { Topbar } from "./components/Topbar";
import { Landing } from "./components/Landing";
import { RunView } from "./components/RunView";

export function App() {
  const [health, setHealth] = useState<Health | null>(null);
  const [recipes, setRecipes] = useState<RecipeInfo[]>([]);
  const [runId, setRunId] = useState<string | null>(() => new URLSearchParams(location.search).get("run"));
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const { snapshot, events, diffs, connected, error } = useCapyRun(runId);

  useEffect(() => {
    void getHealth().then(setHealth).catch(() => setHealth(null));
    void getRecipes()
      .then((response) => setRecipes(response.recipes))
      .catch(() => setRecipes([]));
  }, []);

  useEffect(() => {
    if (!runId) return;
    const url = new URL(location.href);
    url.searchParams.set("run", runId);
    history.replaceState(null, "", url);
  }, [runId]);

  const begin = async (body: {
    targetPath: string;
    recipeId?: string;
    maxAiFiles?: number;
    maxAiRounds?: number;
    maxBudgetUsd?: number;
  }) => {
    setStarting(true);
    setStartError(null);
    try {
      const response = await startRun(body);
      setRunId(response.runId);
    } catch (caught) {
      setStartError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setStarting(false);
    }
  };

  const reset = () => {
    setRunId(null);
    const url = new URL(location.href);
    url.searchParams.delete("run");
    history.replaceState(null, "", url);
  };

  return (
    <div className="app">
      <div className="app__glow app__glow--one" />
      <div className="app__glow app__glow--two" />
      <Topbar health={health} connected={connected} runActive={Boolean(runId)} />
      {runId ? (
        <RunView
          runId={runId}
          snapshot={snapshot}
          events={events}
          diffs={diffs}
          connected={connected}
          error={error}
          onReset={reset}
        />
      ) : (
        <Landing
          health={health}
          recipes={recipes}
          starting={starting}
          error={startError}
          onStart={begin}
        />
      )}
    </div>
  );
}
