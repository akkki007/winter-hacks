import { describe, expect, it } from "vitest";

import {
  MAX_POLL_FAILURES,
  POLL_MS,
  REFRESH_MS,
  formatTime,
  isWaiting,
  nextPollDelay,
  stepStartMs,
  type Evidence,
  type JobStatus,
  type Step,
} from "./api";

function step(evidenceIds: string[]): Step {
  return {
    id: "s1",
    instruction: "Heat the oil.",
    quote: "तेल गरम",
    evidenceIds,
    visualCue: null,
    question: null,
  };
}

const CATALOG: Evidence[] = [
  { id: "e1", kind: "frame", startMs: 23_920, endMs: 27_920 },
  { id: "e2", kind: "speech", startMs: 25_520, endMs: 26_880 },
  { id: "e3", kind: "speech", startMs: 30_110, endMs: 32_240 },
];

describe("stepStartMs", () => {
  it("lands on the words of the step, not the frame window around them", () => {
    expect(stepStartMs(step(["e2", "e1"]), CATALOG)).toBe(25_520);
  });

  it("takes the earliest when a step cites several speech spans", () => {
    expect(stepStartMs(step(["e3", "e2"]), CATALOG)).toBe(25_520);
  });

  it("falls back to a frame when that is all the step has", () => {
    expect(stepStartMs(step(["e1"]), CATALOG)).toBe(23_920);
  });

  it("ignores an id the catalog does not know", () => {
    expect(stepStartMs(step(["e99", "e2"]), CATALOG)).toBe(25_520);
  });

  it("gives nothing when no cited id resolves", () => {
    expect(stepStartMs(step(["e99"]), CATALOG)).toBeNull();
  });

  it("gives nothing when a step cites nothing", () => {
    expect(stepStartMs(step([]), CATALOG)).toBeNull();
  });
});

describe("formatTime", () => {
  it("writes minutes and padded seconds", () => {
    expect(formatTime(95_000)).toBe("1:35");
  });

  it("writes a sub-minute time", () => {
    expect(formatTime(25_520)).toBe("0:26");
  });

  it("never goes negative", () => {
    expect(formatTime(-5)).toBe("0:00");
  });
});

describe("isWaiting", () => {
  const ready = (recipe: unknown): JobStatus =>
    ({ stage: "ready", recipe }) as JobStatus;

  it("keeps waiting on a ready job whose recipe has not landed yet", () => {
    // The server writes the recipe before the stage, but a client that
    // stopped on the stage alone would hang on the progress screen forever.
    expect(isWaiting(ready(null))).toBe(true);
  });

  it("stops once the recipe is there", () => {
    expect(isWaiting(ready({ title: "Rogan Josh" }))).toBe(false);
  });

  it("stops on failure", () => {
    expect(isWaiting({ stage: "failed", error: "no" } as JobStatus)).toBe(false);
  });

  it("keeps waiting while the pipeline runs", () => {
    expect(isWaiting({ stage: "transcribing" } as JobStatus)).toBe(true);
  });
});

describe("nextPollDelay", () => {
  it("polls steadily while the pipeline runs", () => {
    expect(nextPollDelay("transcribing", 0)).toBe(POLL_MS);
  });

  it("keeps a slow beat once ready, to re-sign the playback url before it expires", () => {
    expect(nextPollDelay("ready", 0)).toBe(REFRESH_MS);
  });

  it("stops for good on failure", () => {
    expect(nextPollDelay("failed", 0)).toBeNull();
  });

  it("backs off rather than giving up on one dropped request", () => {
    const delay = nextPollDelay("transcribing", 1);

    expect(delay).not.toBeNull();
    expect(delay!).toBeGreaterThan(POLL_MS);
  });

  it("gives up once the failures stop looking transient", () => {
    expect(nextPollDelay("transcribing", MAX_POLL_FAILURES)).toBeNull();
  });
});
