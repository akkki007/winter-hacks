"use client";

import { useEffect, useState } from "react";

import { STAGE_COPY, formatTime, type JobStage } from "../lib/api";
import { Brand } from "./Brand";
import { Icon } from "./Icon";
import { Dabba } from "./landing/Dabba";

const ORDER: JobStage[] = ["uploading", "transcribing", "aligning"];

const DETAIL: Partial<Record<JobStage, string>> = {
  uploading: "Checking the clip and pulling out its sound.",
  transcribing: "Hindi and English, with a time on every word.",
  aligning: "Reading the pan where she says “until”, then writing the steps.",
};

export function Progress({
  stage,
  onCancel,
}: {
  stage: JobStage;
  onCancel: () => void;
}) {
  const reached = Math.max(0, ORDER.indexOf(stage));
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    const started = Date.now();
    const timer = window.setInterval(() => setElapsed(Date.now() - started), 1000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <div className="wait">
      <header className="wait-bar wrap">
        <Brand onClick={onCancel} />
      </header>

      <main className="wait-main">
        <section className="wait-card" aria-labelledby="wait-title">
          <div className="wait-visual" aria-hidden="true">
            <span className="wait-ring" />
            <span className="eq eq-lg">
              <i />
              <i />
              <i />
              <i />
              <i />
            </span>
          </div>

          <p className="wait-kicker">
            Step {reached + 1} of {ORDER.length}
          </p>
          <h1 id="wait-title" aria-live="polite">
            {STAGE_COPY[stage]}
          </h1>
          <p className="wait-note">A minute of video takes about half a minute to read.</p>

          <ol className="wait-steps">
            {ORDER.map((name, index) => {
              const state = index < reached ? "done" : index === reached ? "now" : "waiting";
              return (
                <li key={name} data-state={state}>
                  <span className="wait-marker" aria-hidden="true">
                    {state === "done" ? <Icon name="check" size={13} /> : null}
                  </span>
                  <span className="wait-step-text">
                    <strong>{STAGE_COPY[name]}</strong>
                    <span>{DETAIL[name]}</span>
                  </span>
                  <span className="wait-state">
                    {state === "done" ? "Done" : state === "now" ? "Now" : "Next"}
                  </span>
                </li>
              );
            })}
          </ol>

          <div className="wait-foot">
            <span className="wait-clock">
              <Icon name="clock" size={15} />
              <span>
                <span className="sr-only">Time so far </span>
                {formatTime(elapsed)}
              </span>
            </span>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onCancel}>
              Start over
            </button>
          </div>
        </section>
      </main>

      <div className="wait-dabba" aria-hidden="true">
        <Dabba id="wait" />
      </div>
    </div>
  );
}
