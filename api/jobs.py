"""In-memory job state and the pipeline that fills it.

One worker, one dict, no database: a restart clears the live job list, which
is what PLAN.md asks for during the hackathon. Everything the cook sees about
a failure comes from an exception message we wrote; anything else is logged
and replaced, because a boto3 stack trace is not an answer.
"""

from __future__ import annotations

import logging
import shutil
import uuid
from dataclasses import dataclass, field
from pathlib import Path
from uuid import UUID

from contracts import Evidence, JobStage, Recipe
from evidence import find_cues, group_utterances, plan_frame_times
from media import MediaRejected, extract_wav, sample_frames, validate_video
from recipe import RecipeInvalid, build_catalog, describe_frames, generate_recipe
from transcribe import TranscriptionFailed

log = logging.getLogger(__name__)

GENERIC_FAILURE = "Something went wrong while reading that video. Please try again."


@dataclass
class Job:
    id: UUID
    stage: JobStage = "uploading"
    recipe: Recipe | None = None
    evidence: list[Evidence] | None = None
    video_key: str | None = None
    error: str | None = None
    history: list[JobStage] = field(default_factory=lambda: ["uploading"])


class JobStore:
    """Not thread-safe by design: one API worker, one pipeline at a time."""

    def __init__(self) -> None:
        self._jobs: dict[UUID, Job] = {}

    def create(self) -> Job:
        job = Job(id=uuid.uuid4())
        self._jobs[job.id] = job
        return job

    def get(self, job_id: UUID) -> Job | None:
        return self._jobs.get(job_id)

    def update(self, job_id: UUID, **fields) -> Job | None:
        """Stage goes last, always.

        A reader on the request thread sees `stage` and `recipe` as separate
        loads. If `stage` became "ready" first, a poll landing between the two
        would get a ready job with no recipe, and the client stops polling on
        the stage alone - so the page would wait for a job that already
        finished. Writing the payload first closes that window.
        """
        job = self._jobs.get(job_id)
        if job is None:
            return None

        stage = fields.pop("stage", None)
        for name, value in fields.items():
            setattr(job, name, value)

        if stage is not None:
            if stage == "ready" and job.recipe is None:
                raise ValueError("a ready job must carry a recipe")
            if stage != job.stage:
                job.history.append(stage)
            job.stage = stage

        return job


def process(
    job_id: UUID,
    video: Path,
    *,
    store: JobStore,
    media,
    model_id: str,
    workdir: Path,
    observe=describe_frames,
    compose=generate_recipe,
) -> None:
    """Upload, transcribe, look, compose. Every exit leaves the job in a terminal stage."""
    wav = workdir / f"{job_id}.wav"
    frame_dir = workdir / str(job_id)

    try:
        info = validate_video(video, video.stat().st_size)

        video_key = f"jobs/{job_id}/source.mp4"
        audio_key = f"jobs/{job_id}/audio.wav"
        media.upload(video, video_key)
        store.update(job_id, video_key=video_key)

        store.update(job_id, stage="transcribing")
        extract_wav(video, wav)
        media.upload(wav, audio_key)
        words = media.transcribe_words(
            job_name=f"andaaz-{job_id}",
            audio_key=audio_key,
            output_key=f"jobs/{job_id}/transcript.json",
        )

        store.update(job_id, stage="aligning")
        utterances = group_utterances(words)
        cues = find_cues(utterances)
        frames = sample_frames(
            video, plan_frame_times(info.duration_s, [c.at_ms for c in cues]), frame_dir
        )

        try:
            observations = observe([c.at_ms for c in cues], frames, model_id, media.region)
        except Exception:  # noqa: BLE001 - a blind recipe still beats no recipe
            log.exception("job %s: could not read the frames", job_id)
            observations = []

        catalog = build_catalog(utterances, [], observations)
        result = compose(catalog, int(info.duration_s * 1000), model_id, media.region)

        store.update(
            job_id,
            stage="ready",
            recipe=result.recipe,
            evidence=result.evidence,
            error=None,
        )

    except (MediaRejected, TranscriptionFailed, RecipeInvalid) as exc:
        store.update(job_id, stage="failed", error=str(exc))
    except Exception:  # noqa: BLE001 - never show the cook an internal error
        log.exception("job %s: unexpected failure", job_id)
        store.update(job_id, stage="failed", error=GENERIC_FAILURE)
    finally:
        # The clip is already in S3 and the recipe is in memory, so the
        # working copies are dead weight the moment the job is terminal.
        wav.unlink(missing_ok=True)
        shutil.rmtree(frame_dir, ignore_errors=True)
