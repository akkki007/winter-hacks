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
    # Amounts live on ingredients, so the question about an unclear amount has
    # to live here too; a blank amount with no way to ask about it would leave
    # the cook stuck. Steps keep their own question for unclear technique.
    question: str | None = None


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


class Tip(BaseModel):
    text: str
    # The cook's own words the tip came from, so a tip can be replayed like a step.
    quote: str


class Recipe(BaseModel):
    title: str
    ingredients: list[Ingredient]
    steps: list[Step]
    # The printed-recipe template wants a summary, prep/cook time, servings and
    # a tips box. All optional: a video rarely states them, and none may be
    # invented to fill the slot.
    description: str | None = None
    prepMinutes: int | None = None
    cookMinutes: int | None = None
    servings: int | None = None
    tips: list[Tip] = Field(default_factory=list)


class JobStatus(BaseModel):
    stage: JobStage
    recipe: Recipe | None = None
    evidence: list[Evidence] | None = None
    playbackUrl: str | None = None
    photoUrl: str | None = None
    error: str | None = None
