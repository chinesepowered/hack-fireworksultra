# Capy 🦫

### The calm migration agent.

**Fireworks Ultra-fast Buildathon · Indie track · open-weight models only**

Large codebase migrations — moving a 33-file Jest suite to Vitest, dragging a legacy service into TypeScript — get deferred for years because they are huge, tedious, and mostly mechanical. **Capy is a migration agent that does the boring ~80% with deterministic AST codemods (zero tokens), sends only the genuinely tricky files to Fireworks Nexus Auto, and uses your existing test suite as the source of truth for every change.** It runs in a safe workspace, streams the whole migration live in Capy Studio, and hands back a verified patch, a report with before/after test counts, and a receipt showing which open-weight model served each turn and how much was saved versus closed models.

![Capy Studio running a live Jest → Vitest migration on legacy-shop](docs/images/studio-live.png)

<p align="center">
  <img alt="tests" src="https://img.shields.io/badge/legacy--shop-97%2F97%20green-2e8552?style=flat-square" />
  <img alt="tokens" src="https://img.shields.io/badge/39%20of%2042%20files-0%20tokens-b4703f?style=flat-square" />
  <img alt="cost" src="https://img.shields.io/badge/AI%20cost-%240.0029-2e8552?style=flat-square" />
  <img alt="savings" src="https://img.shields.io/badge/savings-93.8%25%20vs%20Opus%205.5-6b3fa0?style=flat-square" />
  <img alt="model" src="https://img.shields.io/badge/Nexus%20Auto-open--weight%20only-2f8f86?style=flat-square" />
</p>

<p align="center">
  <b>Demo video</b> — 3:42, 1080p, live run + walkthrough + Nexus dashboard proof: <a href="docs/demo/capy-demo.mp4">docs/demo/capy-demo.mp4</a> (<a href="docs/demo/capy-demo.srt">captions</a>) · script in <a href="docs/demo-script.md">docs/demo-script.md</a> · reproducible pipeline in <code>video/</code><br/>
  <b>Pitch deck:</b> <a href="pitch/capy-pitch.pdf">pitch/capy-pitch.pdf</a>
</p>

---

## The problem and our solution

| | |
| --- | --- |
| **Who it helps** | Teams sitting on a legacy test suite or codebase that everyone agrees should be migrated and nobody has a month to migrate. |
| **The pain** | Migrations are 80% mechanical drudgery and 20% genuinely hard edge cases. Doing it by hand is slow. Throwing a general coding agent at it is slow, expensive, and untrustworthy — it rewrites hundreds of files with no proof and no receipt. |
| **Our solution** | **Deterministic first, AI second, tests as the receipt.** Capy rewrites the mechanical bulk with AST codemods at zero token cost, asks Nexus Auto only about the failing/gnarly files, validates every AI rewrite, re-runs the suite, and isolates anything it cannot prove green. |
| **Why Nexus** | The hard 20% is a perfect fit for per-turn routing: easy fixes land on ultra-fast open models, harder ones get a stronger model, and one model id (`auto`) covers both. Every turn reports the served model, tokens and actual cost. |
| **What you get** | A live dashboard, a `git apply`-ready `capy.patch`, a human-readable `report.md`, machine-readable `capy-report.json`, and an honest list of anything that still needs a human. |

### The 45-second pitch

> Most AI migration demos ask an LLM to rewrite files and hope. Capy does the opposite: codemods do the boring 80% for free, Nexus Auto handles only the gnarly 20%, and the test suite proves the result. On our 33-file, 97-test legacy shop it went from **97/97 passing under Jest** to **97/97 passing under Vitest** in **46 seconds**, with **39 of 42 files touched without spending a single token** and **$0.0029 of AI spend** — about **94% cheaper** than the same tokens on Claude Opus 5.5.

---

## Sponsors used

| Sponsor / partner | Role in the event | How Capy uses it |
| --- | --- | --- |
| **Fireworks Nexus** (Nexus Auto + Nexus CLI) | Required routing layer for the Buildathon | Used to build Capy (Codex connected through Nexus CLI with `nexus/auto`) **and** powers Capy's runtime repair loop with the model id `auto`, restricted to Fireworks-hosted open-weight models. |
| **Fireworks AI** (Ultra-fast serverless inference) | Serves open-weight models at up to 1,200+ tokens/sec | Serves every Nexus Auto turn in Capy. The response's served-model name, token counts and `usage.cost` drive the live routing feed, the cost/savings panel and the report. |
| **HackerSquad** | Event platform ("Event Powered by HackerSquad") | Submission portal and demo video hosting for the Buildathon. |

### Fireworks Nexus — how we used it

**1. To build Capy.** The entire project was developed with Codex connected through Nexus CLI:

```toml
model_provider = "fireworks-ai"
model = "nexus/auto"
http_headers = { "x-nexus-providers" = "fireworks" }
```

`nexus codex status` confirms the connection. All build traffic is visible in **Analytics** on [nexus.fireworks.ai](https://nexus.fireworks.ai). See [`docs/nexus-proof.md`](docs/nexus-proof.md) for the proof screenshots and the `usageSavings:query` API call.

**2. Inside the product.** `packages/core/src/llm/nexus.ts` sends every AI request to the OpenAI-compatible endpoint at `https://api.fireworks.ai/inference/v1/chat/completions` with:

```jsonc
{
  "model": "auto",                       // the only model id Capy ever sends
  "stream": true,
  "stream_options": { "include_usage": true }
}
```

and the header `x-nexus-providers: fireworks`. Capy never sends an Anthropic or OpenAI credential, so `auto` can only serve Fireworks-hosted open-weight models — which is also how we stay inside the Indie open-weight-only category.

**3. Per-turn routing we actually observed.** Nexus Auto chose different open models for different files in the same run:

| Run | File | Why it is hard | Model Nexus Auto chose | Latency | Cost |
| --- | --- | --- | --- | ---: | ---: |
| legacy-checkout | `test/api.test.ts` | `jest.requireActual` inside a hoisted mock factory | `deepseek-v4p1-flash-1214-ultrafast` | 1.6s | $0.0048 |
| legacy-checkout | `test/config.test.ts` | `jest.isolateModules` + `require()` + env reload | `glm-5p3` | 4.0s | $0.0029 |
| legacy-shop | `test/catalog-partial-mock.test.ts` | partial module mock + on-demand actual module | `deepseek-v4p1-flash-1214-ultrafast` | 0.8s | $0.0007 |
| legacy-shop | `test/orders-isolate.test.ts` | isolated module registry after env change | `deepseek-v4p1-flash-1214-ultrafast` | — | — |

Every turn is surfaced live in Studio and recorded in the report with served model, tokens, latency, actual cost, and the estimated Opus 5.5 cost for the same tokens.

**4. Why this is the right split.** In our runs, **~93% of files never needed a model at all**. The remaining turns are short, targeted, and cheap: 3 turns and ~5.7k tokens for the 33-file shop. Nexus Auto's one model id means Capy has no model-selection logic to maintain — routing, pricing and model updates stay on Fireworks' side.

### Fireworks AI — Ultra-fast open-weight inference

- **Speed:** the Ultra-fast open-weight model generated ~2,000 tokens in 0.8–1.6 seconds per repair, which is why a 33-file migration finishes in under a minute and is genuinely watchable live.
- **Open weights only:** the Indie track requires open-weight models. Capy enforces this at the request level (`x-nexus-providers: fireworks`, no closed-model keys), and the response's `model` field proves which open model served each turn.
- **Cost transparency:** Fireworks returns `usage.cost` on every response. Capy sums it per run and compares it with the same token counts at Claude Opus 5.5 list prices, using Nexus's published savings method.
- **What it cost:** legacy-shop — **$0.0029 actual** vs **$0.0471 estimated on Opus 5.5** (**$0.0442 saved, 93.8%**). legacy-checkout — **~$0.005 actual** vs **~$0.03 estimated (~85% saved)**.

### HackerSquad

HackerSquad powers the Buildathon event and is where the working project and demo video are submitted. Submission assets are prepared in [`docs/demo-script.md`](docs/demo-script.md) and [`docs/submission.md`](docs/submission.md).

### Open-source stack (not sponsors)

TypeScript everywhere · Node 22+ · pnpm workspaces · ts-morph (AST codemods) · Vitest 5 + Jest (verification) · Hono + SSE (Studio server) · React 19 + Vite 7 (Capy Studio) · OpenAI SDK pointed at Fireworks (OpenAI-compatible) · execa · diff · zod · lucide-react.

---

## Architecture

```mermaid
flowchart LR
    U["User · CLI · Capy Studio"] -->|repo + recipe| O["Orchestrator<br/>7 phases · event bus · SSE"]
    O --> W["Safe workspace<br/>git worktree or temp copy"]
    W --> B["Baseline<br/>Jest + JSON results"]
    B -->|pre-existing red tests| H["Needs human<br/>flagged, never charged to AI"]
    B --> C["Deterministic codemod pass<br/>ts-morph AST · 0 tokens"]
    C --> T["vitest.config.mts · package.json<br/>test files · snapshot keys"]
    C -->|flagged hard files| R["Bounded repair loop"]
    T --> V["Verify<br/>Vitest + JSON results"]
    V -->|green| F["Receipt<br/>capy.patch · report.md · JSON"]
    V -->|failing files only| R
    R -->|"one file + failure output"| N["Fireworks Nexus Auto<br/>model: auto · open-weight only"]
    N -->|"served model · tokens · usage.cost"| L["Validate rewrite<br/>parse · must differ · size guards"]
    L --> V
    R -->|"budget / attempts exhausted"| H
    N -.->|per-turn routing| M1["deepseek-v4p1-flash<br/>ultra-fast open model"]
    N -.->|per-turn routing| M2["glm-5p3<br/>stronger open model"]
    F --> UI["Capy Studio<br/>live queue · stream · diffs · savings"]
    F --> CLI["Terminal summary"]
```

**Design choices that matter**

- **Deterministic first, AI second.** Anything that can be rewritten safely with an AST is rewritten with an AST. The model only sees files that are still failing or that contain constructs with no direct Vitest equivalent.
- **Baseline as oracle.** Capy runs the original Jest suite before touching anything. Already-red tests are flagged as `pre-existing` and never sent to the model.
- **Bounded and validated AI.** One file per turn, complete-file replacement, syntax validation, must-change and size guards, per-file attempt caps, round caps, a USD budget and no-progress detection.
- **Isolation over hallucination.** Files that still fail are marked `needs human` with the exact reason; everything else stays green. The run always ends with a truthful report.
- **Source checkout is sacred.** Work happens in a git worktree (or temp copy); the original directory is never modified.
- **One model id.** No model-selection heuristics to maintain — `auto` handles routing per turn.

---

## Demo results

| Fixture | Test files | Tests | Codemodded free | Nexus Auto repairs | Actual AI cost | Opus 5.5 estimate | Final |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| **`fixtures/legacy-shop`** (flagship) | 33 | 97 | 39 of 42 files | 3 turns (deepseek ultrafast ×3) | **$0.0029** | $0.0471 (**93.8% saved**) | **97/97 green under Vitest**, 46s |
| `fixtures/legacy-jest-app` | 8 | 26 | 11 of 13 files | 2 turns (`deepseek-…-ultrafast`, `glm-5p3`) | ~$0.005 | ~$0.03 (~85% saved) | 26/26 green |
| `fixtures/legacy-jest-hard` | 4 | 5 | 5 files | 1 turn (`glm-5p3`) | ~$0.0025 | ~$0.012 (~79% saved) | 4/5 green; 1 **pre-existing** failure flagged, not hidden |

`legacy-shop` is a 5-package legacy commerce platform (catalog, cart, orders, shipping, billing) covering parameterized tests, custom matchers, fake timers, console spies, module mocks, partial mocks (`jest.requireActual`), isolated module reloads (`jest.isolateModules`), explicit `@jest/globals` imports, path aliases and snapshot tests. Regenerate it with `node scripts/gen-legacy-shop.mjs` and, if you want the committed snapshots rebuilt, run `pnpm exec jest -u` once inside `fixtures/legacy-shop` (after `pnpm install --ignore-workspace`).

### Screenshots

| Landing | Live run |
| --- | --- |
| ![Landing](docs/images/studio-landing.png) | ![Live](docs/images/studio-live.png) |

| Verified summary | Diff drawer |
| --- | --- |
| ![Summary](docs/images/studio-done.png) | ![Diff](docs/images/studio-diff.png) |

---

## Quickstart

Prerequisites: Node 22+, pnpm 11, and a Fireworks/Nexus account.

```bash
pnpm install
pnpm build:studio          # builds Capy Studio
pnpm capy doctor           # checks node, pnpm, key, fixtures
```

Provide a Fireworks API key — either way works:

```bash
export FIREWORKS_API_KEY=fw_...        # PowerShell: $env:FIREWORKS_API_KEY = "fw_..."
# or sign in once and let Capy reuse the key stored by Nexus CLI
nexus login
```

Run the flagship demo (opens Capy Studio and migrates `legacy-shop` live):

```bash
pnpm capy demo             # legacy-shop: 33 files, 97 tests
pnpm capy demo --quick     # legacy-checkout: 8 files, 26 tests
```

Headless and custom targets:

```bash
pnpm capy run shop                        # bundled legacy-shop
pnpm capy run demo                        # bundled legacy-checkout
pnpm capy run fixtures/legacy-jest-hard   # failure-handling demo
pnpm capy run C:\code\your-legacy-repo --max-ai-files 12 --max-budget 2
pnpm capy serve                           # Studio without auto-starting a run
```

---

## Model settings

| Setting | Value | Where |
| --- | --- | --- |
| Model | `auto` | hard-coded by design (`packages/core/src/llm/nexus.ts`) |
| Providers | `fireworks` (open-weight only) | `x-nexus-providers: fireworks` request header |
| Base URL | `https://api.fireworks.ai/inference/v1` | `FIREWORKS_BASE_URL` env var |
| API key | `fw_...` | `FIREWORKS_API_KEY`, or the key stored by `nexus login` |
| Max output tokens | 16,384 | repair requests |
| Guardrails | `--max-ai-files`, `--max-ai-rounds`, `--max-budget` | CLI flags / Studio "Budget & guardrails" |

---

## How Capy works

```
prepare   →  copy the repo into a safe workspace (git worktree or temp copy)
baseline  →  install deps, run the existing Jest suite, record the starting line
codemod   →  classify units, rewrite tests + config + package.json with ASTs (0 tokens)
install   →  swap Jest deps for Vitest and install
verify    →  run the migrated suite with JSON reporting
repair    →  send only failing files to Nexus Auto (auto), validate rewrites, re-run
finalize  →  isolate whatever still fails, write capy.patch + report.md
```

**Jest → Vitest codemods**

- `@jest/globals` imports → `vitest`, plus automatic `vi` and type imports (`Mock`, `MockedFunction`, `MockInstance`)
- `jest.*` → `vi.*` for fns, spies, timers and mock lifecycle calls
- `jest.setTimeout(n)` → `vi.setConfig({ testTimeout: n })`
- `jest.config.*` → `vitest.config.mts` (environment, globals/define, include patterns from `roots`/`testMatch`/`testRegex`, `setupFiles`, `moduleNameMapper` → `resolve.alias`, coverage, clear/restore mocks)
- `package.json` scripts and devDependencies (`jest`, `ts-jest`, `@types/jest` out; `vitest`, `jsdom`, `@vitest/coverage-v8` in as needed)
- Jest **snapshot keys** (`suite test 1`) rewritten to Vitest's `suite > test 1` using the baseline results — snapshot contents carry over untouched

**Nexus Auto prompt contract:** one file, its Vitest failure output, the generated config, known pitfalls (`vi.mock` hoisting, `importOriginal`, `vi.resetModules` + dynamic `import()`), and hard rules — *never delete, skip or weaken a test; keep the assertions; return the complete file; or reply `UNFIXABLE: <reason>`*.

---

## How Capy handles failure

1. **The baseline is the oracle.** Tests that were already red under Jest are flagged `pre-existing` and never sent to the model. (`fixtures/legacy-jest-hard` demonstrates this.)
2. **Validation before application.** AI output that doesn't parse, doesn't change the file, or bloats the file is rejected and retried within budget.
3. **Bounded repair.** Per-file attempt caps, round caps, a USD budget, and no-progress detection (two stagnant rounds = stop).
4. **Isolation, not hallucination.** A file that still fails is marked `needs human` with the exact reason; everything else keeps going.
5. **No key? Still useful.** Codemods and verification run without an API key; only the AI repair step is skipped and reported.
6. **Real-repo resilience.** Lockfile reuse / `pnpm import`, `strictDepBuilds` and deps-check flags, and an `--ignore-scripts` install fallback keep real legacy repos installable.

---

## How this maps to the judging criteria

| Criterion | How Capy addresses it |
| --- | --- |
| **User value (40%)** | A concrete, painful, recurring job: test-framework and codebase migrations. 39 of 42 files cost zero tokens; the whole 33-file shop migrates in 46s for $0.0029 and ends with a verified patch and report. Works on any local repo, not just the demo. |
| **Technical execution (30%)** | Real AST codemods (including snapshot-key translation), test-oracle baseline, validated AI repair loop, budget/stagnation guards, honest failure isolation, SSE-driven live dashboard, unit tests, and full end-to-end runs on three fixtures. |
| **Presentation & demo (25%)** | Capy Studio shows the migration as it happens — streaming Nexus Auto code, served-model badges, live test counts, cost/savings, diffs and report — with a capybara mascot that reacts to every phase. A recorded live run is prepared in [`docs/demo-script.md`](docs/demo-script.md). |
| **Documentation (5%)** | This README covers setup, dependencies, model settings, architecture, failure handling, reproducibility and known limitations. |

---

## Repository layout

```
packages/core                 engine: orchestrator, codemods, Nexus Auto client, test runner,
                              report writer, Studio server (Hono + SSE)
apps/cli                      `capy` command: run, demo, serve, doctor, clean
apps/studio                   Capy Studio: React + Vite dashboard over the run event stream
fixtures/legacy-shop          flagship demo: 5 packages, 33 test files, 97 tests
fixtures/legacy-jest-app      quick demo: 8 suites, 26 tests
fixtures/legacy-jest-hard     failure-handling demo: includes a pre-existing red test
scripts                       fixture generator, screenshot helpers
docs                          Nexus proof, demo script, submission checklist, images
```

## Development

```bash
pnpm typecheck           # typecheck all workspaces
pnpm test                # codemod + config unit tests (7 tests)
pnpm dev:studio          # Studio dev server (proxies /api to :8787)
pnpm capy serve          # API + static Studio on http://127.0.0.1:8787
pnpm capy clean          # remove .capy run artifacts and temp workspaces
node scripts/gen-legacy-shop.mjs   # regenerate the flagship fixture
```

## Known limitations

- Jest-adjacent `__mocks__` folders and automock toggles have no direct Vitest equivalent; Capy flags them instead of guessing.
- Custom `transform` pipelines (Babel plugins) are not carried over; Vitest's esbuild pipeline covers most cases.
- Capy migrates the *test side* by default. Source modules that only work as CommonJS are flagged with a precise reason rather than rewritten wholesale.
- The Jest → Vitest recipe is the flagship; the orchestrator and recipe structure are designed for more (next candidates: Mocha/Chai → Vitest, CommonJS → ESM).
- Windows is the primary dev/test platform; commands are identical on macOS/Linux.

## Nexus proof

All development and all of Capy's runtime traffic went through Nexus. Straight from the dashboard:

| Nexus **Analytics** — build-week usage by model | Nexus **Savings** — spend vs Claude Opus 5.5 |
| --- | --- |
| ![Nexus Analytics](docs/images/nexus-analytics.png) | ![Nexus Savings](docs/images/nexus-savings.png) |

See [`docs/nexus-proof.md`](docs/nexus-proof.md) for the details and the `usageSavings:query` API snippet.
