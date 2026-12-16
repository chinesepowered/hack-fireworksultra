# Demo video script

**Final cut length:** 3:42 · 1920×1080 · 30 fps
**Voice:** warm, bright young female narrator
**Required closing line:** “My favorite feature about Fireworks Nexus is…” + an example from this build.

## Scene plan

| # | Time | Visual | Narration |
| --- | --- | --- | --- |
| 1 | 0:00–0:12 | Capy Studio landing page, hero mascot in the onsen, title overlay “Capy — the calm migration agent” | Meet Capy: the calm migration agent. Point it at a legacy repo, take a hot-spring break, and come back to green tests. |
| 2 | 0:12–0:34 | Problem card: “Migrations get deferred for years” with three beats: 80% mechanical · 20% gnarly · agents rewrite everything with no proof | Big migrations get put off for years. Moving a huge Jest suite to Vitest, or a legacy codebase to TypeScript, is tedious, risky, and mostly mechanical. Doing it by hand is slow. Throwing a general coding agent at it is expensive and hard to trust — it rewrites hundreds of files and gives you no real proof that anything still works. |
| 3 | 0:34–1:04 | Architecture card: Baseline → Codemods (0 tokens) → Nexus Auto (only failing files) → Tests verify → Patch + report. Highlight the “80% free / 20% AI” split. | Capy splits the work the way a good engineer would. First it runs your existing test suite to record a baseline. Then deterministic AST codemods do the boring eighty percent — imports, mocks, timers, config, package scripts, even Jest snapshot keys — with zero tokens. Only files that still fail go to Fireworks Nexus Auto, one file per turn, with strict validation and a bounded budget. Finally, your tests decide what is done. Everything runs in a safe workspace; your checkout is never touched. |
| 4 | 1:04–1:24 | “Built with Nexus” card: Codex → Nexus CLI → `nexus/auto`, open-weight only; Capy runtime → `model: "auto"` + `x-nexus-providers: fireworks` | Capy was built with Codex connected through Nexus, using Nexus Auto in open-weight-only mode. Inside the product, every model call uses one model id: auto. No provider keys, no closed models, no model-selection logic to maintain. Nexus routes each turn, and every response tells us which open model served it — and exactly what it cost. |
| 5 | 1:24–2:25 | **Live demo.** Capy Studio on `legacy-shop`: click Start migration, watch baseline (Jest 97/97), codemods (42 files, 39 token-free), verify, Nexus Auto streaming + turn cards, final 97/97, summary card, open the diff drawer, open the report. | Let's run it live on a thirty-three file, ninety-seven test legacy commerce repo. Capy copies it into a safe workspace and runs the original Jest suite: ninety-seven tests pass, that's our starting line. Now the codemod pass — forty-two files updated in seconds, and thirty-nine of them never touch a model. Under Vitest, most of the suite passes right away. Three gnarly files still fail, the exact ones the codemods flagged: partial mocks with require actual, and an isolated module reload. Nexus Auto streams a fix for the first file, validates it, and applies it. Two more turns, and the suite is green: ninety-seven out of ninety-seven. Here's the receipt: three turns, about fifty seconds, and roughly a third of a cent of AI spend — about ninety-four percent cheaper than the same tokens on Claude Opus 5.5. Every change is in a git-apply-ready patch, with a per-file report. |
| 6 | 2:25–2:43 | Failure-handling card / Studio screenshot on `legacy-jest-hard`: “1 pre-existing Jest failure flagged, not hidden” | And Capy is honest about what it can't do. On a repo with a test that was already failing under Jest, it flags that file at the baseline, never spends tokens on it, and reports it for a human instead of hiding it. |
| 7 | 2:43–3:06 | Favorite-feature card: `deepseek-v4p1-flash-…-ultrafast` ×1 and `glm-5p3` ×1, one `auto` id | My favorite feature about Fireworks Nexus is Nexus Auto's per-turn routing. In one run, an easy mock fix went to DeepSeek Ultra-fast in under two seconds, while a trickier module-isolation case was routed to a stronger GLM model — all through the same auto model id. I never picked a model, and I still got the routing, the receipts, and the savings. |
| 8 | 3:06–3:22 | **Proof of Nexus use:** real Nexus Analytics screenshot (355.29M tokens by open-weight model) + real Nexus Savings screenshot ($70 saved this month, 96% cache hit rate, $6 vs est. $76 on Claude Opus 5.5) | And here's the proof, right in the Nexus dashboard. Analytics shows the week's traffic across open-weight models. Savings compares our spend to Claude Opus 5.5: six dollars versus about seventy-six, with a ninety-six percent cache hit rate. |
| 9 | 3:22–3:42 | Outro card: “Codemods for the boring 80%. Nexus Auto for the gnarly 20%. Tests as the receipt.” + `pnpm capy demo` | Capy. Deterministic codemods for the boring eighty percent. Nexus Auto for the gnarly twenty. And tests as the receipt. Try it with `pnpm capy demo`. |

## Recording checklist

1. `pnpm build:studio` and `pnpm capy serve --no-open` on a quiet desktop (notifications off).
2. Warm the pnpm store once (`pnpm capy run shop` → let it finish; the store stays warm).
3. Open `http://127.0.0.1:8787` at 1920×1080 with the landing page visible.
4. Start screen recording, click **Start migration** (target: `shop`), and let the full run play in real time.
5. After the summary card appears: click an AI-fixed file → diff drawer, scroll; close; click **View report**; scroll; close.
6. Record a short second cut on `fixtures/legacy-jest-hard` for the failure-handling beat (or use the saved screenshot).
7. Capture the Nexus **Analytics** and **Savings** dashboards (see [`nexus-proof.md`](nexus-proof.md)) — include the Savings view briefly in the favorite-feature beat if available.
8. Assemble: title/problem/architecture/favorite/outro cards + live demo + voiceover. Export 1080p H.264 + AAC.

## Numbers to keep straight

- `legacy-shop`: 33 test files, 97 tests, 42 files updated, 39 token-free, 3 Nexus Auto turns, **97/97 green under Vitest**, ~46s, **$0.0029 actual** vs **$0.0471** estimated on Claude Opus 5.5 (**93.8% saved**).
- `legacy-checkout`: 8 test files, 26 tests, 2 turns, 26/26 green, ~$0.005 actual, ~85% saved. Models: `deepseek-v4p1-flash-1214-ultrafast` for `test/api.test.ts`, `glm-5p3` for `test/config.test.ts`.
- `legacy-jest-hard`: 4/5 green; 1 pre-existing failure flagged at baseline and never sent to the model.
- Model id sent by Capy: `auto`; header `x-nexus-providers: fireworks`; no Anthropic/OpenAI keys.
