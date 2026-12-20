from pathlib import Path
from typing import Literal
from uuid import UUID

from fastapi import FastAPI, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic_settings import BaseSettings, SettingsConfigDict

from contracts import JobAccepted, JobStatus


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=Path(__file__).with_name(".env"), extra="ignore")

    web_origin: str = "http://localhost:3000"
    aws_region: str = ""
    demo_bucket: str = ""
    bedrock_model_id: str = ""


settings = Settings()
app = FastAPI(title="Andaaz Se API")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.web_origin],
    allow_methods=["GET", "POST"],
)


@app.get("/health")
def health() -> dict[str, Literal["ok"]]:
    return {"status": "ok"}


@app.post("/jobs", response_model=JobAccepted, status_code=202)
async def create_job(video: UploadFile) -> JobAccepted:
    raise HTTPException(status_code=501, detail="Video processing is not available yet.")


@app.get("/jobs/{job_id}", response_model=JobStatus, response_model_exclude_unset=True)
def get_job(job_id: UUID) -> JobStatus:
    raise HTTPException(status_code=501, detail="Job status is not available yet.")
