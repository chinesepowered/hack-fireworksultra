import { useState } from "react";
import {
  ArrowRight,
  Check,
  ChevronDown,
  FolderGit2,
  Gauge,
  KeyRound,
  Sparkles,
  TestTube2,
  Wand2,
} from "lucide-react";
import type { Health, RecipeInfo } from "../lib/types";
import { Mascot } from "./Mascot";

type Props = {
  health: Health | null;
  recipes: RecipeInfo[];
  starting: boolean;
  error: string | null;
  onStart: (body: {
    targetPath: string;
    recipeId?: string;
    maxAiFiles?: number;
    maxAiRounds?: number;
    maxBudgetUsd?: number;
  }) => void;
};

export function Landing({ health, recipes, starting, error, onStart }: Props) {
  const [targetPath, setTargetPath] = useState("shop");
  const [recipeId, setRecipeId] = useState(recipes[0]?.id ?? "jest-to-vitest");
  const [advanced, setAdvanced] = useState(false);
  const [maxAiFiles, setMaxAiFiles] = useState(12);
  const [maxAiRounds, setMaxAiRounds] = useState(4);
  const [maxBudgetUsd, setMaxBudgetUsd] = useState(2);
  const recipe = recipes.find((candidate) => candidate.id === recipeId) ?? recipes[0];

  const start = () => {
    onStart({
      targetPath: targetPath.trim() || "demo",
      recipeId,
      maxAiFiles,
      maxAiRounds,
      maxBudgetUsd,
    });
  };

  return (
    <main className="landing">
      <section className="hero">
        <div className="hero__copy">
          <div className="eyebrow">
            <span className="eyebrow__dot" />
            Fireworks Ultra-fast Buildathon · Indie
          </div>
          <h1 className="hero__title">
            Migrations,
            <br />
            <span>without the dread.</span>
          </h1>
          <p className="hero__lede">
            Capy does the boring 80% with deterministic codemods, sends only the gnarly 20% to
            Nexus Auto, and proves the whole thing with your test suite.
          </p>
          <div className="hero__badges">
            <span className="badge">
              <Wand2 size={15} /> AST codemods
            </span>
            <span className="badge">
              <Sparkles size={15} /> Nexus Auto routing
            </span>
            <span className="badge">
              <TestTube2 size={15} /> tests as the receipt
            </span>
          </div>
        </div>
        <div className="hero__scene">
          <div className="speech speech--hero">
            <strong>Hi, I'm Capy.</strong>
            <span>Point me at a legacy repo. I'll soak while the tests run.</span>
          </div>
          <Mascot mood="idle" size={310} />
          <div className="scene-caption">
            <span className="scene-caption__steam" />
            currently: warm, calm, and suspicious of Jest configs
          </div>
        </div>
      </section>

      <section className="setup-card">
        <div className="setup-card__head">
          <div>
            <h2>Start a migration</h2>
            <p>Runs in a separate workspace. Your checkout is never modified.</p>
          </div>
          <span className={`key-note ${health === null ? "key-note--checking" : health.hasKey ? "key-note--ok" : "key-note--warn"}`}>
            <KeyRound size={14} />
            {health === null
              ? "Checking Fireworks key…"
              : health.hasKey
                ? "Fireworks key found"
                : "No Fireworks key — AI repairs will be skipped"}
          </span>
        </div>

        <div className="setup-card__grid">
          <div className="setup-main">
            <label className="field">
              <span className="field__label">Repository</span>
              <div className="input-row">
                <FolderGit2 size={18} className="input-row__icon" />
                <input
                  className="input"
                  value={targetPath}
                  onChange={(event) => setTargetPath(event.target.value)}
                  placeholder="C:\code\legacy-app or shop"
                  spellCheck={false}
                />
                <button className="chip-button" type="button" onClick={() => setTargetPath("shop")}>
                  legacy shop
                </button>
                <button className="chip-button" type="button" onClick={() => setTargetPath("demo")}>
                  legacy checkout
                </button>
              </div>
              <span className="field__hint">
                {targetPath === "shop" ? (
                  <>
                    Using <code>fixtures/legacy-shop</code> — 5 packages, 33 test files, 97 tests,
                    snapshots, fake timers, spies and 3 gnarly mocks.
                  </>
                ) : targetPath === "demo" ? (
                  <>
                    Using <code>fixtures/legacy-jest-app</code> — 8 suites, 26 tests, one very 2019
                    mocking style.
                  </>
                ) : (
                  <>A local path to a Jest project. Capy copies it into a temp workspace.</>
                )}
              </span>
            </label>

            <div className="field">
              <span className="field__label">Recipe</span>
              <div className="recipe-list">
                {(recipes.length ? recipes : [fallbackRecipe]).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={`recipe-card ${item.id === recipeId ? "recipe-card--active" : ""}`}
                    onClick={() => setRecipeId(item.id)}
                  >
                    <span className="recipe-card__logos">
                      <span className="logo-badge logo-badge--jest">J</span>
                      <ArrowRight size={16} />
                      <span className="logo-badge logo-badge--vitest">V</span>
                    </span>
                    <span className="recipe-card__copy">
                      <strong>{item.label}</strong>
                      <small>{item.tagline}</small>
                    </span>
                    {item.id === recipeId && <Check size={18} className="recipe-card__check" />}
                  </button>
                ))}
              </div>
              {recipe && <p className="recipe-desc">{recipe.description}</p>}
            </div>

            <button
              type="button"
              className="advanced-toggle"
              onClick={() => setAdvanced((value) => !value)}
            >
              <ChevronDown size={16} className={advanced ? "rotated" : ""} />
              Budget & guardrails
            </button>
            {advanced && (
              <div className="advanced-grid">
                <label className="field field--compact">
                  <span className="field__label">Max AI files</span>
                  <input
                    className="input input--number"
                    type="number"
                    min={1}
                    max={50}
                    value={maxAiFiles}
                    onChange={(event) => setMaxAiFiles(Number(event.target.value))}
                  />
                </label>
                <label className="field field--compact">
                  <span className="field__label">Max repair rounds</span>
                  <input
                    className="input input--number"
                    type="number"
                    min={1}
                    max={10}
                    value={maxAiRounds}
                    onChange={(event) => setMaxAiRounds(Number(event.target.value))}
                  />
                </label>
                <label className="field field--compact">
                  <span className="field__label">AI budget (USD)</span>
                  <input
                    className="input input--number"
                    type="number"
                    min={0.01}
                    step={0.5}
                    value={maxBudgetUsd}
                    onChange={(event) => setMaxBudgetUsd(Number(event.target.value))}
                  />
                </label>
              </div>
            )}
          </div>

          <aside className="setup-side">
            <div className="setup-side__mascot">
              <Mascot mood={starting ? "thinking" : "idle"} size={150} />
              <div className="setup-side__bubble">
                {starting ? "Sniffing out the repo…" : "I'll keep the easy stuff token-free."}
              </div>
            </div>
            <button className="primary-button" type="button" onClick={start} disabled={starting}>
              {starting ? (
                <>
                  <span className="spinner" /> Warming up…
                </>
              ) : (
                <>
                  Start migration <ArrowRight size={18} />
                </>
              )}
            </button>
            {error && <div className="error-note">{error}</div>}
            <div className="setup-side__meta">
              <span>
                <Gauge size={14} /> model <code>auto</code>
              </span>
              <span>
                <Sparkles size={14} /> open-weight only
              </span>
            </div>
          </aside>
        </div>
      </section>

      <section className="feature-strip">
        <article className="feature">
          <span className="feature__icon feature__icon--caramel">
            <Wand2 size={20} />
          </span>
          <h3>Codemods first</h3>
          <p>
            Imports, mocks, timers, config, package scripts and snapshot keys are rewritten with
            ASTs. Zero tokens, zero guessing.
          </p>
        </article>
        <article className="feature">
          <span className="feature__icon feature__icon--teal">
            <Sparkles size={20} />
          </span>
          <h3>Nexus Auto for the hard 20%</h3>
          <p>
            Only failing or ambiguous files reach <code>auto</code>. Easy turns go to ultrafast
            open models; gnarly mocks get a stronger one.
          </p>
        </article>
        <article className="feature">
          <span className="feature__icon feature__icon--yuzu">
            <TestTube2 size={20} />
          </span>
          <h3>Tests are the receipt</h3>
          <p>
            Every claim is backed by a structured test run. If a file still fails, Capy says so and
            isolates it instead of pretending.
          </p>
        </article>
      </section>
    </main>
  );
}

const fallbackRecipe: RecipeInfo = {
  id: "jest-to-vitest",
  label: "Jest → Vitest",
  tagline: "Swap the test runner, keep every test.",
  description:
    "Rewrites Jest suites, mocks, config and package scripts for Vitest 5. Mechanical changes are codemods; gnarly mocks are handed to Nexus Auto.",
};
