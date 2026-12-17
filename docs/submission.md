# HackerSquad submission checklist

**Deadline:** Monday, Dec 21, 07:59 UTC (Sunday, Dec 20, 23:59 Pacific).
**Track:** Indie — open-weight models only.

## What to submit

- [ ] Working project link (public repository) with setup steps, dependencies and model settings — see the [README](../README.md).
- [ ] Demo video covering: the problem → walkthrough (what we built, how we designed it, how we used Nexus and our model option) → live demo on real input → “My favorite feature about Fireworks Nexus is…” with an example from this build. Script: [`demo-script.md`](demo-script.md).
- [ ] Demo video file (3:42, 1080p): [`demo/capy-demo.mp4`](demo/capy-demo.mp4) · captions: [`demo/capy-demo.srt`](demo/capy-demo.srt).
- [ ] **Proof of Nexus use: Analytics screenshot** → `docs/images/nexus-analytics.png`.
- [ ] **Proof of Nexus use: Savings screenshot** → `docs/images/nexus-savings.png`.
- [ ] Confirm the repository is public and contains no secrets (`.env`, API keys, tokens).

## Suggested HackerSquad copy

**Title:** Capy — the calm migration agent

**Tagline:** Codemods do the boring 80% for free, Nexus Auto handles the gnarly 20%, and your tests prove the result.

**Description:**

Large migrations — like moving a 33-file Jest suite to Vitest — get deferred for years because they are huge, tedious, and mostly mechanical. Capy runs your existing tests to record a baseline, rewrites the mechanical bulk with deterministic AST codemods at zero token cost, and sends only the still-failing or genuinely tricky files to Fireworks Nexus Auto (model `auto`, open-weight only). Every AI rewrite is validated, the suite is re-run, and anything Capy cannot prove green is isolated with an exact reason instead of hidden. On our 33-file, 97-test legacy shop, Capy went from 97/97 passing under Jest to 97/97 passing under Vitest in 46 seconds, with 39 of 42 files touched for zero tokens and $0.0029 of AI spend — about 94% cheaper than the same tokens on Claude Opus 5.5. It was built with Codex connected through Nexus (nexus/auto, open-weight only) and ships with Capy Studio, a live dashboard that streams the migration, the served model for every turn, test counts, diffs and the savings receipt.

**Built with:** Fireworks Nexus (Nexus Auto, Nexus CLI), Fireworks AI (Ultra-fast open-weight inference), TypeScript, pnpm, ts-morph, Vitest, React, Vite, Hono.

## Final pre-submit checks

1. `pnpm install && pnpm build:studio && pnpm test && pnpm typecheck` pass from a clean clone.
2. `pnpm capy demo` runs end to end with `FIREWORKS_API_KEY` set (or after `nexus login`).
3. README renders (mermaid diagram, screenshots, sponsor table, model settings).
4. Nexus Analytics + Savings screenshots are committed in `docs/images/`.
5. Video is uploaded (unlisted/public link) and the closing line mentions “My favorite feature about Fireworks Nexus is…”.
6. No secrets in git history: `git grep -n "sk_"` / `git grep -n "fw_"` returns only placeholders.
