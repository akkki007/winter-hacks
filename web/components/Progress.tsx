"use client";

import { STAGE_COPY, type JobStage } from "../lib/api";

const ORDER: JobStage[] = ["uploading", "transcribing", "aligning"];

export function Progress({
  stage,
  onCancel,
}: {
  stage: JobStage;
  onCancel: () => void;
}) {
  const reached = ORDER.indexOf(stage);

  return (
    <main className="progress">
      <h2>{STAGE_COPY[stage]}</h2>

      <ol className="stages">
        {ORDER.map((name, index) => {
          const state = index < reached ? "done" : index === reached ? "now" : "waiting";
          return (
            <li key={name} data-state={state}>
              <span className="stage-dot" aria-hidden="true" />
              {STAGE_COPY[name]}
            </li>
          );
        })}
      </ol>

      <p className="note">A minute of video takes about half a minute to read.</p>

      <button type="button" className="secondary" onClick={onCancel}>
        Start over
      </button>
    </main>
  );
}
