# Proof of Nexus use

Every LLM turn in Capy — during development *and* at runtime — goes through Fireworks Nexus Auto with the model id `auto`, restricted to Fireworks-hosted open-weight models.

## 1. The build itself

The project was written with Codex connected through Nexus CLI:

```toml
model_provider = "fireworks-ai"
model = "nexus/auto"
http_headers = { "x-nexus-providers" = "fireworks" }
```

`nexus codex status` shows the connection. All build traffic appears in **Analytics** on [nexus.fireworks.ai](https://nexus.fireworks.ai).

## 2. Capy's runtime traffic

`packages/core/src/llm/nexus.ts` sends every request to `https://api.fireworks.ai/inference/v1/chat/completions` with `model: "auto"` and the header `x-nexus-providers: fireworks`. No Anthropic or OpenAI credential is ever sent, so Auto can only serve Fireworks-hosted open-weight models (for example `deepseek-v4p1-flash-*-ultrafast` and `glm-5p3`).

The response's `model` field names the model that actually served the turn; Capy surfaces it in the Studio feed, the terminal, and the report.

### Numbers from our recorded runs

| Run | Turns | Served models | Actual cost | Same tokens on Opus 5.5 (estimate) | Saved |
| --- | ---: | --- | ---: | ---: | ---: |
| `legacy-shop` (33 files, 97 tests) | 3 | `deepseek-v4p1-flash-1214-ultrafast` ×3 | $0.0029 | $0.0471 | **93.8%** |
| `legacy-checkout` (8 files, 26 tests) | 2 | `deepseek-v4p1-flash-1214-ultrafast` ×1, `glm-5p3` ×1 | $0.0059 | $0.0294 | **80%** |
| `legacy-jest-hard` (pre-existing failure demo) | 1 | `glm-5p3` ×1 | $0.0025 | $0.0121 | **79%** |

Across these runs, 39 of 42 files in `legacy-shop` (and 11 of 13 in `legacy-checkout`) were migrated by deterministic codemods without spending a single token.

## 3. Screenshots

Required screenshots (captured from the Nexus dashboard after the demo runs):

- **Analytics** — `docs/images/nexus-analytics.png`, filtered to the buildathon dates.
- **Savings** — `docs/images/nexus-savings.png`, showing actual cost vs the Claude Opus 5.5 baseline.

![Nexus Analytics — build-week usage](images/nexus-analytics.png)

![Nexus Savings — actual cost vs Claude Opus 5.5 baseline](images/nexus-savings.png)

## 4. Pull the same numbers via API

```bash
curl -X POST "https://api.fireworks.ai/v1/accounts/$ACCOUNT_ID/usageSavings:query" \
  -H "Authorization: Bearer $FIREWORKS_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "startDate": {"year": 2026, "month": 12, "day": 15},
    "endDate": {"year": 2026, "month": 12, "day": 21},
    "groupBy": ["MODEL"]
  }'
```

Each row returns the actual cost, the cost of the same tokens on Claude Opus 5.5, the estimated savings, the cache hit rate and token counts.

Capy's in-app savings figure uses the same comparison, computed per turn from the `usage.cost` returned by the Fireworks API versus the published Opus 5.5 list price for the same token counts. It is an estimate, not an invoice.
