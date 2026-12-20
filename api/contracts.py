from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field

JobStage = Literal["uploading", "transcribing", "aligning", "ready", "failed"]


class JobAccepted(BaseModel):
    jobId: UUID


class Ingredient(BaseModel):
    name: str
    amount: str | None
    note: str | None = None


class Step(BaseModel):
    id: str
    instruction: str
    quote: str
    evidenceIds: list[str]
    visualCue: str | None
    question: str | None


class Evidence(BaseModel):
    id: str
    kind: Literal["speech", "frame"]
    startMs: int = Field(ge=0)
    endMs: int = Field(ge=0)


class Recipe(BaseModel):
    title: str
    ingredients: list[Ingredient]
    steps: list[Step]


class JobStatus(BaseModel):
    stage: JobStage
    recipe: Recipe | None = None
    evidence: list[Evidence] | None = None
    playbackUrl: str | None = None
    error: str | None = None
