import type { Health, RecipeInfo, RunSnapshot } from "./types";

async function json<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error || `${response.status} ${response.statusText}`);
  }
  return (await response.json()) as T;
}

export function getHealth(): Promise<Health> {
  return json<Health>("/api/health");
}

export function getRecipes(): Promise<{ recipes: RecipeInfo[] }> {
  return json("/api/recipes");
}

export function getRun(runId: string): Promise<RunSnapshot> {
  return json(`/api/runs/${runId}`);
}

export function startRun(body: {
  targetPath: string;
  recipeId?: string;
  maxAiFiles?: number;
  maxAiRounds?: number;
  maxBudgetUsd?: number;
}): Promise<{ runId: string }> {
  return json("/api/runs", { method: "POST", body: JSON.stringify(body) });
}

export function abortRun(runId: string): Promise<{ ok: boolean }> {
  return json(`/api/runs/${runId}/abort`, { method: "POST" });
}

export function reportUrl(runId: string): string {
  return `/api/runs/${runId}/report`;
}

export function patchUrl(runId: string): string {
  return `/api/runs/${runId}/patch`;
}
