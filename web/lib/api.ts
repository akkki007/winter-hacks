import type { components } from "./api.generated";

export type JobStatus = components["schemas"]["JobStatus"];
export type Recipe = components["schemas"]["Recipe"];
export type Step = components["schemas"]["Step"];
export type Ingredient = components["schemas"]["Ingredient"];
export type Evidence = components["schemas"]["Evidence"];
export type JobStage = JobStatus["stage"];

export const POLL_MS = 2000;

const API = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://127.0.0.1:8002";

export class ApiError extends Error {}

export async function createJob(video: File): Promise<string> {
  const body = new FormData();
  body.append("video", video);

  const response = await fetch(`${API}/jobs`, { method: "POST", body });
  if (!response.ok) {
    const detail = await response
      .json()
      .then((payload) => payload?.detail)
      .catch(() => null);
    throw new ApiError(detail ?? "We could not accept that video.");
  }

  const { jobId } = await response.json();
  return jobId as string;
}

export async function readJob(jobId: string): Promise<JobStatus> {
  const response = await fetch(`${API}/jobs/${jobId}`, { cache: "no-store" });
  if (!response.ok) {
    throw new ApiError("We lost track of that video. Start again.");
  }
  return (await response.json()) as JobStatus;
}

/**
 * Where the player should land for a step.
 *
 * Speech wins over frames. A step's speech evidence is pinned to the words of
 * its own quote, while its frame note covers a few seconds either side, so
 * taking the earliest of everything would drag every step back to the start
 * of that window and undo the pinning.
 */
export function stepStartMs(step: Step, evidence: Evidence[]): number | null {
  const cited = step.evidenceIds
    .map((id) => evidence.find((item) => item.id === id))
    .filter((item): item is Evidence => Boolean(item));

  const spoken = cited.filter((item) => item.kind === "speech");
  const relevant = spoken.length ? spoken : cited;

  return relevant.length ? Math.min(...relevant.map((item) => item.startMs)) : null;
}

export function formatTime(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

export const STAGE_COPY: Record<JobStage, string> = {
  uploading: "Reading the video",
  transcribing: "Listening to what she says",
  aligning: "Watching the pan",
  ready: "Ready",
  failed: "Stopped",
};
