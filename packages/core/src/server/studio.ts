import fs from "node:fs";
import path from "node:path";
import { serve, type ServerType } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import { resolveApiKey } from "../llm/nexus.js";
import { jestToVitestRecipe } from "../recipes/jest-to-vitest/recipe.js";
import { CapyRun } from "../run/orchestrator.js";
import type { RunEvent } from "../types.js";

export type StudioOptions = {
  port?: number;
  host?: string;
  onRunEnd?: (run: CapyRun) => void;
};

export type StudioHandle = {
  server: ServerType;
  url: string;
  startRun: (body: StartRunBody) => CapyRun;
  close: () => Promise<void>;
};

export type StartRunBody = {
  recipeId?: string;
  targetPath: string;
  maxAiFiles?: number;
  maxAiRounds?: number;
  maxBudgetUsd?: number;
};

const runs = new Map<string, CapyRun>();
let activeRunId: string | null = null;

export function getDemoFixturePath(kind: "quick" | "shop" = "quick"): string {
  const folder = kind === "shop" ? "legacy-shop" : "legacy-jest-app";
  const candidates = [
    kind === "quick" ? process.env.CAPY_FIXTURE_PATH : undefined,
    path.resolve(process.cwd(), "fixtures", folder),
    path.resolve(process.cwd(), "..", "..", "fixtures", folder),
  ].filter((candidate): candidate is string => Boolean(candidate));
  return candidates.find((candidate) => fs.existsSync(path.join(candidate, "package.json"))) ?? candidates[0]!;
}

export function resolveTargetPath(targetPath: string): string {
  if (targetPath === "demo" || targetPath === "quick") return getDemoFixturePath("quick");
  if (targetPath === "shop") return getDemoFixturePath("shop");
  return path.resolve(targetPath);
}

export function createStudioApp(): Hono {
  const app = new Hono();

  app.get("/api/health", async (c) => {
    let hasKey = Boolean(process.env.FIREWORKS_API_KEY);
    if (!hasKey) {
      try {
        await resolveApiKey();
        hasKey = true;
      } catch {
        hasKey = false;
      }
    }
    return c.json({
      ok: true,
      hasKey,
      version: "0.1.0",
      model: "auto",
      providers: "fireworks (open-weight only)",
      fixturePath: getDemoFixturePath(),
      fixtures: {
        quick: getDemoFixturePath("quick"),
        shop: getDemoFixturePath("shop"),
      },
    });
  });

  app.get("/api/recipes", (c) =>
    c.json({
      recipes: [
        {
          id: jestToVitestRecipe.id,
          label: jestToVitestRecipe.label,
          tagline: jestToVitestRecipe.tagline,
          description: jestToVitestRecipe.description,
        },
      ],
    }),
  );

  app.get("/api/runs", (c) =>
    c.json({
      activeRunId,
      runs: [...runs.values()].map((run) => ({
        runId: run.runId,
        status: run.status,
        recipeId: run.snapshot.recipeId,
        sourcePath: run.snapshot.sourcePath,
        startedAt: run.snapshot.startedAt,
        finishedAt: run.snapshot.finishedAt,
        success: run.snapshot.summary.success,
        passed: run.snapshot.summary.final?.passed ?? 0,
        tests: run.snapshot.summary.final?.tests ?? 0,
      })),
    }),
  );

  app.post("/api/runs", async (c) => {
    let body: StartRunBody;
    try {
      body = (await c.req.json()) as StartRunBody;
    } catch {
      return c.json({ error: "Expected a JSON body" }, 400);
    }
    if (!body.targetPath || typeof body.targetPath !== "string") {
      return c.json({ error: "targetPath is required" }, 400);
    }
    if (activeRunId && runs.get(activeRunId)?.status === "running") {
      return c.json({ error: "A migration is already running. Wait for it to finish or abort it." }, 409);
    }
    const targetPath = resolveTargetPath(body.targetPath);
    if (!fs.existsSync(targetPath) || !fs.statSync(targetPath).isDirectory()) {
      return c.json({ error: `Not a directory: ${targetPath}` }, 400);
    }
    try {
      const run = startRun({ ...body, targetPath });
      return c.json({ runId: run.runId }, 201);
    } catch (error) {
      return c.json({ error: error instanceof Error ? error.message : String(error) }, 400);
    }
  });

  app.get("/api/runs/:id", (c) => {
    const run = runs.get(c.req.param("id"));
    if (!run) return c.json({ error: "Run not found" }, 404);
    return c.json(run.snapshot);
  });

  app.post("/api/runs/:id/abort", (c) => {
    const run = runs.get(c.req.param("id"));
    if (!run) return c.json({ error: "Run not found" }, 404);
    run.abort();
    return c.json({ ok: true });
  });

  app.get("/api/runs/:id/report", (c) => {
    const run = runs.get(c.req.param("id"));
    if (!run) return c.json({ error: "Run not found" }, 404);
    const reportPath = run.snapshot.summary.reportPath;
    if (!reportPath || !fs.existsSync(reportPath)) return c.json({ error: "Report not ready" }, 404);
    return c.text(fs.readFileSync(reportPath, "utf8"));
  });

  app.get("/api/runs/:id/patch", (c) => {
    const run = runs.get(c.req.param("id"));
    if (!run) return c.json({ error: "Run not found" }, 404);
    const patchPath = run.snapshot.summary.patchPath;
    if (!patchPath || !fs.existsSync(patchPath)) return c.json({ error: "Patch not ready" }, 404);
    return c.text(fs.readFileSync(patchPath, "utf8"));
  });

  app.get("/api/runs/:id/events", (c) => {
    const run = runs.get(c.req.param("id"));
    if (!run) return c.json({ error: "Run not found" }, 404);
    return streamSSE(c, async (stream) => {
      let closed = false;
      let finish!: () => void;
      const done = new Promise<void>((resolve) => {
        finish = resolve;
      });
      const send = async (event: RunEvent) => {
        if (closed) return;
        try {
          await stream.writeSSE({ data: JSON.stringify(event) });
        } catch {
          closed = true;
        }
      };
      // Flush headers immediately so the browser's EventSource reports "open".
      await stream.writeSSE({ event: "hello", data: "connected" });
      for (const event of run.history) await send(event);
      const unsubscribe = run.events.subscribe((event) => {
        void send(event).then(() => {
          if (event.type === "run-end") {
            setTimeout(finish, 120);
          }
        });
      });
      const heartbeat = setInterval(() => {
        if (closed) return;
        void stream.writeSSE({ event: "ping", data: String(Date.now()) }).catch(() => {
          closed = true;
        });
      }, 15_000);
      stream.onAbort(() => {
        closed = true;
        unsubscribe();
        finish();
      });
      await done;
      clearInterval(heartbeat);
      unsubscribe();
      closed = true;
    });
  });

  const distDir = path.resolve(process.cwd(), "apps", "studio", "dist");
  if (fs.existsSync(path.join(distDir, "index.html"))) {
    const root = path.relative(process.cwd(), distDir).split(path.sep).join("/") || ".";
    app.use("/*", serveStatic({ root }));
    app.get("*", serveStatic({ root, rewriteRequestPath: () => "/index.html" }));
  } else {
    app.get("/", (c) =>
      c.text(
        "Capy Studio is not built yet. Run `pnpm build:studio`, or use `pnpm dev:studio` while developing.\n",
      ),
    );
  }

  return app;
}

export function startRun(body: StartRunBody): CapyRun {
  const run = new CapyRun({
    recipeId: body.recipeId || jestToVitestRecipe.id,
    targetPath: body.targetPath,
    maxAiFiles: body.maxAiFiles,
    maxAiRounds: body.maxAiRounds,
    maxBudgetUsd: body.maxBudgetUsd,
  });
  runs.set(run.runId, run);
  activeRunId = run.runId;
  void run.start().finally(() => {
    if (activeRunId === run.runId) activeRunId = null;
    if (runs.size > 20) {
      const oldest = [...runs.keys()][0];
      if (oldest && runs.get(oldest)?.status !== "running") runs.delete(oldest);
    }
  });
  return run;
}

export function startStudioServer(options: StudioOptions = {}): StudioHandle {
  const app = createStudioApp();
  const port = options.port ?? Number(process.env.CAPY_PORT ?? 8787);
  const hostname = options.host ?? "127.0.0.1";
  const server = serve({ fetch: app.fetch, port, hostname });
  const url = `http://${hostname === "0.0.0.0" ? "localhost" : hostname}:${port}`;
  return {
    server,
    url,
    startRun: (body) => {
      const run = startRun(body);
      run.events.subscribe((event) => {
        if (event.type === "run-end") options.onRunEnd?.(run);
      });
      return run;
    },
    close: async () => {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}

export function listRuns(): CapyRun[] {
  return [...runs.values()];
}
