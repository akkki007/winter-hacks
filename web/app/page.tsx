"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import sample from "../fixtures/sample.json";
import { ApiError, createJob, readJob, POLL_MS, type JobStatus } from "../lib/api";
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

    const tick = async () => {
      try {
        const next = await readJob(jobId);
        if (!live) return;
        setJob(next);
        if (next.stage !== "ready" && next.stage !== "failed") {
          window.setTimeout(tick, POLL_MS);
        }
      } catch (error) {
        if (!live) return;
        setJob({ stage: "failed", error: (error as Error).message });
      }
    };

    tick();
    return () => {
      live = false;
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

  const seek = useCallback((ms: number) => {
    const video = player.current;
    if (!video) return;
    video.currentTime = ms / 1000;
    void video.play().catch(() => undefined);
  }, []);

  if (job?.stage === "ready" && job.recipe) {
    return <RecipeView job={job} playerRef={player} onSeek={seek} onReset={reset} />;
  }

  if (job && job.stage !== "failed") {
    return <Progress stage={job.stage} />;
  }

  return <Intro onPick={start} onSample={showSample} error={uploadError ?? job?.error ?? null} />;
}
