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
  const [playbackBroken, setPlaybackBroken] = useState(false);

  const recipe = job.recipe!;
  const evidence: Evidence[] = job.evidence ?? [];

  // Keyed by position, not by name: nothing stops the model writing "Oil"
  // twice, and two ingredients sharing one answer field is worse than ugly.
  const asked = recipe.ingredients
    .map((item, index) => ({ item, key: `${index}` }))
    .filter(({ item }) => item.question);
  const stated = recipe.ingredients.filter((item) => !item.question);
  const answeredCount = asked.filter(({ key }) => answers[key]?.trim()).length;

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
                onError={() => setPlaybackBroken(true)}
                onLoadedMetadata={() => setPlaybackBroken(false)}
              />
            ) : (
              <p className="player-empty">
                The video is not loaded here, so the steps below cannot be
                replayed. The recipe still reads correctly.
              </p>
            )}
          </div>

          {playbackBroken ? (
            <p className="error" role="alert">
              The link to this video has expired. Reload the page to get a
              fresh one; the recipe below is unchanged.
            </p>
          ) : null}
        </aside>

        <div className="recipe-body">
          <h1>{recipe.title}</h1>

          {asked.length > 0 ? (
            <section className="asks">
              <h2>What she never said</h2>
              <p className="asks-why">
                She cooked these by eye.{" "}
                {answeredCount > 0
                  ? `${answeredCount} of ${asked.length} filled in.`
                  : "Fill in what you know; leave the rest and the recipe stays honest about the gap."}
              </p>

              <ul className="ask-list">
                {asked.map(({ item, key }) => {
                  const answer = answers[key]?.trim();
                  return (
                    <li key={key} data-answered={answer ? "yes" : "no"}>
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
                          value={answers[key] ?? ""}
                          onChange={(event) =>
                            setAnswers((current) => ({
                              ...current,
                              [key]: event.target.value,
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

          {stated.length > 0 ? (
            <section className="knowns">
              <h2>She did say</h2>
              <ul>
                {stated.map((item, index) => (
                  <li key={index}>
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
