"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import sample from "../fixtures/sample.json";
import {
  ApiError,
  MAX_POLL_FAILURES,
  createJob,
  isWaiting,
  nextPollDelay,
  readJob,
  type JobStage,
  type JobStatus,
} from "../lib/api";
import { Intro } from "../components/Intro";
import { Progress } from "../components/Progress";
import { RecipeView } from "../components/RecipeView";

export default function Home() {
  const [job, setJob] = useState<JobStatus | null>(null);
  const [jobId, setJobId] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const player = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    if (!jobId) return;
    let live = true;
    let timer = 0;
    let failures = 0;

    const tick = async () => {
      let stage: JobStage = "uploading";
      try {
        const next = await readJob(jobId);
        if (!live) return;
        failures = 0;
        stage = next.stage;
        setJob(next);
      } catch (error) {
        if (!live) return;
        failures += 1;
        // One dropped request during a thirty second pipeline is not a dead
        // job. Only give up once the failures stop looking transient.
        if (failures >= MAX_POLL_FAILURES) {
          setJob({ stage: "failed", error: (error as Error).message });
          return;
        }
      }

      const delay = nextPollDelay(stage, failures);
      if (delay !== null) timer = window.setTimeout(tick, delay);
    };

    void tick();
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [jobId]);

  const start = useCallback(async (video: File) => {
    setUploadError(null);
    setJob({ stage: "uploading" });
    try {
      setJobId(await createJob(video));
    } catch (error) {
      setJob(null);
      setUploadError(
        error instanceof ApiError
          ? error.message
          : "We could not reach the kitchen. Is the server running?",
      );
    }
  }, []);

  const showSample = useCallback(() => {
    setUploadError(null);
    setJobId(null);
    setJob(sample as JobStatus);
  }, []);

  const reset = useCallback(() => {
    setJob(null);
    setJobId(null);
    setUploadError(null);
  }, []);

  // A new screen starts at its top, not wherever the last one was scrolled to.
  const screen =
    job?.stage === "ready" && job.recipe ? "recipe" : job && isWaiting(job) ? "wait" : "intro";
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [screen]);

  const seek = useCallback((ms: number) => {
    const video = player.current;
    if (!video) return;
    video.currentTime = ms / 1000;
    void video.play().catch(() => undefined);
  }, []);

  if (job?.stage === "ready" && job.recipe) {
    return <RecipeView job={job} playerRef={player} onSeek={seek} onReset={reset} />;
  }

  if (job && isWaiting(job)) {
    return <Progress stage={job.stage} onCancel={reset} />;
  }

  return <Intro onPick={start} onSample={showSample} error={uploadError ?? job?.error ?? null} />;
}
