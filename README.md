# Capy 🦫

> The calm migration agent. Point Capy at a legacy repo, take a hot-spring break, come back to green tests.

Capy migrates codebases the way a good engineer would: **deterministic codemods do the boring 80%, Fireworks Nexus Auto handles only the gnarly 20%, and the test suite signs off on every claim.**

![Capy Studio running a live Jest → Vitest migration](docs/images/studio-live.png)

## Why

Big migrations in large legacy codebases get deferred for years. They are huge, tedious, and mostly *simple* — which makes them a terrible use of senior engineering time and a perfect fit for a tiered agent:

- **Easy work should be free.** Import rewrites, `jest.*` → `vi.*`, config translation, package scripts and even snapshot-key rewrites are mechanical. Capy does them with AST codemods and **zero tokens**.
- **Hard work should go to a strong model — but only that work.** `jest.requireActual` inside a hoisted mock factory, `jest.isolateModules`, interop edge cases: those go to Nexus Auto, per turn, at the lowest cost that can do the job.
- **"Done" must mean something.** Capy runs your test suite *before* it starts (the baseline), migrates in a separate workspace, and only calls a file done when its tests pass.

Built for the [Fireworks Ultra-fast Buildathon](https://ultra-fast-buildathon.fireworks.ai/) (Indie track, open-weight models only).

## Quickstart

Prerequisites: Node 22+, pnpm 11 (`corepack enable` or `npm i -g pnpm`), and a Fireworks/Nexus account.

```bash
pnpm install
pnpm build:studio          # builds Capy Studio (the web dashboard)
pnpm capy doctor           # checks node, pnpm, your Fireworks key, the demo fixture
```

Give Capy a Fireworks API key — either way works:

```bash
export FIREWORKS_API_KEY=fw_...        # PowerShell: $env:FIREWORKS_API_KEY = "fw_..."
# or sign in once and let Capy reuse the key Nexus CLI stores locally
nexus login
```

Then run the bundled demo (opens Studio in your browser and migrates a real legacy repo):

```bash
pnpm capy demo
```

Or migrate a repo headlessly:

```bash
pnpm capy run fixtures/legacy-jest-app
pnpm capy run C:\code\your-legacy-repo --max-ai-files 12 --max-budget 2
pnpm capy serve            # Studio without auto-starting a run
```

> Tip: `pnpm capy run fixtures/legacy-jest-hard` shows failure handling — that repo contains a test that was already red before the migration.

### What you get

- A live dashboard: phase rail, migration queue, streaming Nexus Auto output, model routing, cost and savings.
- `capy.patch` — a `git apply`-ready diff of the whole migration.
- `report.md` — before/after test counts, per-file notes, which model served each AI turn, tokens, actual cost, and estimated savings vs Claude Opus 5.5.
- `capy-report.json` — the same data machine-readable.

Everything lands in `.capy/runs/<run-id>/`. Your source checkout is never modified; migrations happen in a git worktree (if the target is a git repo) or a copied workspace.

## Model settings

Every Capy turn uses **one model id: `auto`** (Nexus Auto), called through the OpenAI-compatible endpoint at `https://api.fireworks.ai/inference/v1`:

| Setting | Value | Where |
| --- | --- | --- |
| Model | `auto` | hard-coded by design |
| Providers | `fireworks` (open-weight only) | `x-nexus-providers: fireworks` request header |
| Base URL | `https://api.fireworks.ai/inference/v1` | `FIREWORKS_BASE_URL` env var |
| API key | `fw_...` | `FIREWORKS_API_KEY` env var, or the key stored by `nexus login` |

Nexus Auto picks the serving model **per turn**. In our runs it routed simple repairs to `deepseek-v4p1-flash-*-ultrafast` (~1,200 tok/s) and trickier ones to `glm-5p3`. Capy prints the served model, latency, tokens and cost for every turn, in the terminal and in the Studio feed. Capy never sends an Anthropic/OpenAI key, so `auto` is restricted to Fireworks-hosted open-weight models — which is also how the Indie track stays open-weight-only.

Spend guardrails: `--max-ai-files`, `--max-ai-rounds`, `--max-budget` (USD). The AI step only ever sees the files that actually need it.

## How Capy works

```
prepare   →  copy the repo into a safe workspace (git worktree or temp copy)
baseline  →  install deps, run the existing Jest suite, record the starting line
codemod   →  classify units, rewrite test files + config + package.json with ASTs (0 tokens)
install   →  swap Jest deps for Vitest and install
verify    →  run the migrated suite with JSON reporting
repair    →  send only failing files to Nexus Auto (auto), validate rewrites, re-run
finalize  →  isolate whatever still fails, write capy.patch + report.md
```

The Jest → Vitest codemods handle the mechanical bulk:

- `@jest/globals` imports → `vitest`, plus automatic `vi` and type imports (`Mock`, `MockedFunction`, `MockInstance`)
- value-side `jest.*` → `vi.*` for fns, spies, timers and mock lifecycle calls
- `jest.setTimeout(n)` → `vi.setConfig({ testTimeout: n })`
- `jest.config.*` → `vitest.config.mts` (environment, globals, include patterns, `setupFiles`, `moduleNameMapper` → `resolve.alias`, coverage)
- `package.json` scripts and devDependencies (remove `jest`/`ts-jest`/`@types/jest`, add `vitest`, `jsdom`, `@vitest/coverage-v8` as needed)
- Jest **snapshot keys** (`suite test 1`) rewritten into Vitest's `suite > test 1` format using the baseline results — snapshot contents carry over untouched

The AI step gets a tightly scoped prompt: one file, its Vitest failure output, known pitfalls (`vi.mock` hoisting, `importOriginal`, `vi.resetModules` + dynamic `import()`), and hard rules: *never delete, skip or weaken a test; keep the assertions; return the complete file*. Every proposed rewrite is validated (must parse, must differ, size guards) before it is applied, and the suite is re-run after each round.

## How Capy handles failure

This is the part most agent demos skip, so it is built in from the start:

1. **The baseline is the oracle.** Capy runs Jest first. If a test was already red, Capy detects it and refuses to spend Nexus Auto tokens chasing a bug it did not cause — it flags the file as `pre-existing` instead. (`fixtures/legacy-jest-hard` has one.)
2. **Validation before application.** AI output that doesn't parse, doesn't change the file, or bloats the file is rejected and retried with a fresh budget.
3. **Bounded repair.** Per-file attempt caps, round caps, a USD budget, and no-progress detection (two stagnant rounds = stop).
4. **Isolation, not hallucination.** A file that still fails is marked `needs human` with the exact reason; everything else keeps going. The run always ends with a truthful report.
5. **No key? Still useful.** Codemods and verification run without an API key; only the AI repair step is skipped (and reported as such).

## Repository layout

```
packages/core                 migration engine: orchestrator, codemods, Nexus Auto client,
                              test runner, report writer, Studio server (Hono + SSE)
apps/cli                      the `capy` command (run, demo, serve, doctor, clean)
apps/studio                   Capy Studio: React + Vite dashboard over the run event stream
fixtures/legacy-jest-app      the demo repo: 8 suites, 26 tests, mocks, timers, snapshots
fixtures/legacy-jest-hard     the failure-handling demo: + a pre-existing red test
scripts                       headless browser helpers used to capture the screenshots
```

## Development

```bash
pnpm typecheck           # typecheck all workspaces
pnpm dev:studio          # Studio dev server (proxies /api to :8787)
pnpm capy serve          # API + static Studio on http://127.0.0.1:8787
pnpm capy clean          # remove .capy run artifacts and temp workspaces
```

Reproduce the headline demo numbers:

```bash
pnpm capy run fixtures/legacy-jest-app
# Baseline:   26/26 passing under Jest
# Codemods:   ~11 files rewritten, 0 tokens
# Nexus Auto: 2 files repaired (≈ $0.005, ~85% less than Opus 5.5 list price)
# Final:      26/26 passing under Vitest
```

Exact AI cost varies with the served models, but it is a few cents for this repo.

## Known limitations

- Jest-adjacent `__mocks__` folders and Jest's automock toggles have no direct Vitest equivalent; Capy flags them instead of guessing.
- Custom `transform` pipelines (Babel plugins) are not carried over; Vitest's esbuild pipeline covers most cases.
- Capy migrates the *test side* by default. Source modules that only work as CommonJS are flagged with a precise reason rather than rewritten wholesale.
- Windows is the primary dev/test platform; install steps are identical on macOS/Linux.

## Nexus proof

All development and all of Capy's runtime traffic went through Nexus: the build ran on Codex configured with `nexus/auto` (open-weight only), and Capy's own agent loop calls `auto` for every turn. See [`docs/nexus-proof.md`](docs/nexus-proof.md) for the Analytics/Savings screenshots and the `usageSavings:query` API snippet.
