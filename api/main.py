from __future__ import annotations

import logging
import shutil
import tempfile
import threading
from dataclasses import dataclass, field
from pathlib import Path
from typing import Literal
from uuid import UUID

from fastapi import BackgroundTasks, FastAPI, HTTPException, Request, Response, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic_settings import BaseSettings, SettingsConfigDict

from contracts import JobAccepted, JobStatus
from jobs import JobStore, process
from media import MAX_UPLOAD_BYTES, MediaRejected, validate_video
from transcribe import MediaStore

log = logging.getLogger(__name__)

UPLOAD_CHUNK = 1024 * 1024


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=Path(__file__).with_name(".env"), extra="ignore")

    web_origin: str = "http://localhost:3000"
    aws_region: str = "ap-south-1"
    demo_bucket: str = ""
    bedrock_model_id: str = "apac.amazon.nova-pro-v1:0"


settings = Settings()


@dataclass
class State:
    """Everything the routes need, in one place the tests can swap out."""

    store: JobStore = field(default_factory=JobStore)
    workdir: Path = field(default_factory=lambda: Path(tempfile.gettempdir()) / "andaaz")
    launch: callable = None

    def media(self) -> MediaStore:
        return MediaStore(bucket=settings.demo_bucket, region=settings.aws_region)


def launch_pipeline(job_id: UUID, video: Path) -> None:
    """Run the pipeline off the request thread so the upload returns at once."""

    def work() -> None:
        try:
            process(
                job_id,
                video,
                store=state.store,
                media=state.media(),
                model_id=settings.bedrock_model_id,
                workdir=state.workdir,
            )
        finally:
            # The whole holding directory, not just the clip: create_job makes
            # a fresh mkdtemp per upload, and an empty one per job is still a
            # leak over a night of rehearsals.
            shutil.rmtree(video.parent, ignore_errors=True)

    threading.Thread(target=work, daemon=True).start()


state = State(launch=launch_pipeline)

app = FastAPI(title="Andaaz Se API")
app.add_middleware(
    CORSMiddleware,
    # WEB_ORIGIN may list several origins, comma-separated.
    allow_origins=[o.strip() for o in settings.web_origin.split(",") if o.strip()],
    allow_methods=["GET", "POST"],
)


@app.get("/health")
def health() -> dict[str, Literal["ok"]]:
    return {"status": "ok"}


def _save_within_cap(upload: UploadFile, destination: Path) -> None:
    """Write the upload to disk, stopping the moment it goes over the cap."""
    written = 0
    with destination.open("wb") as handle:
        while chunk := upload.file.read(UPLOAD_CHUNK):
            written += len(chunk)
            if written > MAX_UPLOAD_BYTES:
                raise HTTPException(
                    status_code=413,
                    detail="That video is larger than 40 MB. Trim it and try again.",
                )
            handle.write(chunk)


@app.post("/jobs", response_model=JobAccepted, status_code=202)
async def create_job(video: UploadFile, background: BackgroundTasks) -> JobAccepted:
    state.workdir.mkdir(parents=True, exist_ok=True)
    holding = Path(tempfile.mkdtemp(dir=state.workdir)) / "source.mp4"

    try:
        _save_within_cap(video, holding)
        validate_video(holding, holding.stat().st_size)
    except HTTPException:
        shutil.rmtree(holding.parent, ignore_errors=True)
        raise
    except MediaRejected as exc:
        shutil.rmtree(holding.parent, ignore_errors=True)
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    job = state.store.create()
    background.add_task(state.launch, job.id, holding)
    return JobAccepted(jobId=job.id)


@app.get("/jobs/{job_id}/photo")
def job_photo(job_id: UUID) -> Response:
    """Served through the API rather than S3 so the web page can fetch it for the
    PDF: the bucket has no CORS rules, and an <img> does not need them but a
    fetch does."""
    job = state.store.get(job_id)
    if job is None or job.photo is None:
        raise HTTPException(status_code=404, detail="That recipe has no photo.")
    return Response(
        content=job.photo,
        media_type="image/jpeg",
        headers={"Cache-Control": "private, max-age=3600"},
    )


@app.get("/jobs/{job_id}", response_model=JobStatus)
def get_job(job_id: UUID, request: Request) -> JobStatus:
    job = state.store.get(job_id)
    if job is None:
        raise HTTPException(status_code=404, detail="We have no job with that id.")

    playback_url = None
    if job.stage == "ready" and job.video_key:
        try:
            playback_url = state.media().playback_url(job.video_key)
        except Exception:  # noqa: BLE001 - the recipe is still worth serving
            log.exception("job %s: could not sign a playback url", job_id)

    return JobStatus(
        stage=job.stage,
        recipe=job.recipe,
        evidence=job.evidence,
        playbackUrl=playback_url,
        photoUrl=str(request.url_for("job_photo", job_id=job_id)) if job.photo else None,
        error=job.error,
    )
