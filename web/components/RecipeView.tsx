"use client";

import { type RefObject, useState } from "react";

import { formatTime, stepStartMs, type Evidence, type JobStatus } from "../lib/api";

type Props = {
  job: JobStatus;
  playerRef: RefObject<HTMLVideoElement | null>;
  onSeek: (ms: number) => void;
  onReset: () => void;
};

export function RecipeView({ job, playerRef, onSeek, onReset }: Props) {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [playing, setPlaying] = useState<string | null>(null);

  const recipe = job.recipe!;
  const evidence: Evidence[] = job.evidence ?? [];
  const unanswered = recipe.ingredients.filter((item) => item.question);
  const known = recipe.ingredients.filter((item) => !item.question);

  const replay = (stepId: string, ms: number) => {
    setPlaying(stepId);
    onSeek(ms);
  };

  return (
    <main className="recipe">
      <header className="recipe-top">
        <p className="wordmark">Andaaz Se</p>
        <button type="button" className="secondary" onClick={onReset}>
          Start over
        </button>
      </header>

      <div className="recipe-grid">
        <aside className="stage-pane">
          <div className="player-frame">
            {job.playbackUrl ? (
              <video
                ref={playerRef}
                src={job.playbackUrl}
                controls
                playsInline
                preload="metadata"
              />
            ) : (
              <p className="player-empty">
                The video is not loaded here, so the steps below cannot be
                replayed. The recipe still reads correctly.
              </p>
            )}
          </div>
        </aside>

        <div className="recipe-body">
          <h1>{recipe.title}</h1>

          {unanswered.length > 0 ? (
            <section className="asks">
              <h2>What she never said</h2>
              <p className="asks-why">
                She cooked these by eye. Fill in what you know and the recipe
                updates; leave them and they stay honest about the gap.
              </p>

              <ul className="ask-list">
                {unanswered.map((item) => {
                  const answer = answers[item.name]?.trim();
                  return (
                    <li key={item.name} data-answered={answer ? "yes" : "no"}>
                      <div className="ask-head">
                        <span className="ask-name">{item.name}</span>
                        <span className="ask-amount">{answer || "by eye"}</span>
                      </div>
                      <label className="ask-field">
                        <span>{item.question}</span>
                        <input
                          type="text"
                          inputMode="text"
                          placeholder="e.g. two tablespoons"
                          value={answers[item.name] ?? ""}
                          onChange={(event) =>
                            setAnswers((current) => ({
                              ...current,
                              [item.name]: event.target.value,
                            }))
                          }
                        />
                      </label>
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}

          {known.length > 0 ? (
            <section className="knowns">
              <h2>She did say</h2>
              <ul>
                {known.map((item) => (
                  <li key={item.name}>
                    <span>{item.name}</span>
                    <span className="known-amount">{item.amount ?? "—"}</span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <section className="steps">
            <h2>Her steps</h2>

            <ol>
              {recipe.steps.map((step) => {
                const at = stepStartMs(step, evidence);
                return (
                  <li key={step.id} data-playing={playing === step.id ? "yes" : "no"}>
                    <div className="step-when">
                      {at === null ? (
                        <span className="step-time">—</span>
                      ) : (
                        <button
                          type="button"
                          className="step-time"
                          onClick={() => replay(step.id, at)}
                          disabled={!job.playbackUrl}
                          aria-label={`Play what she said at ${formatTime(at)}`}
                        >
                          {formatTime(at)}
                        </button>
                      )}
                    </div>

                    <div className="step-what">
                      <p className="said" lang="hi">
                        {step.quote}
                      </p>
                      <p className="meant">{step.instruction}</p>

                      {step.visualCue ? (
                        <p className="seen">
                          <span className="seen-tag">On screen</span>
                          {step.visualCue}
                        </p>
                      ) : null}

                      {step.question ? (
                        <p className="step-ask">{step.question}</p>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>
        </div>
      </div>
    </main>
  );
}
