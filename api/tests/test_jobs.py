from pathlib import Path
from uuid import uuid4

import pytest

from contracts import Recipe, Step
from evidence import Utterance, Word
from jobs import JobStore, process
from media import MediaRejected
from recipe import Observation, RecipeInvalid, ValidatedRecipe, build_catalog
from transcribe import TranscriptionFailed


class FakeMediaStore:
    """Stands in for S3 and Transcribe."""

    region = "ap-south-1"

    def __init__(self, words=None, fail=None):
        self.words = words or [
            Word(text="तेल", start_ms=1_000, end_ms=1_200),
            Word(text="गरम", start_ms=1_300, end_ms=1_500),
        ]
        self.fail = fail
        self.uploaded: list[str] = []

    def upload(self, local: Path, key: str) -> str:
        self.uploaded.append(key)
        return f"s3://bucket/{key}"

    def playback_url(self, key: str, ttl_seconds: int = 900) -> str:
        return f"https://signed/{key}"

    def transcribe_words(self, job_name, audio_key, output_key, language_options=()):
        if self.fail:
            raise self.fail
        return self.words


def a_recipe() -> ValidatedRecipe:
    catalog = build_catalog(
        [
            Utterance(
                id="u1",
                text="तेल गरम",
                start_ms=1_000,
                end_ms=1_500,
                words=(Word(text="तेल गरम", start_ms=1_000, end_ms=1_500),),
            )
        ],
        [],
        [Observation(start_ms=1_000, end_ms=2_000, note="Oil is heating.")],
    )
    return ValidatedRecipe(
        recipe=Recipe(
            title="Rogan Josh",
            ingredients=[],
            steps=[
                Step(
                    id="s1",
                    instruction="Heat the oil.",
                    quote="तेल गरम",
                    evidenceIds=["e1"],
                    visualCue=None,
                    question=None,
                )
            ],
        ),
        evidence=[],
    )


@pytest.fixture
def store() -> JobStore:
    return JobStore()


def run(store, tiny_mp4, media=None, compose=None, observe=None, pick_photo=None):
    job = store.create()
    process(
        job.id,
        tiny_mp4,
        store=store,
        media=media or FakeMediaStore(),
        model_id="test-model",
        workdir=Path(tiny_mp4).parent,
        observe=observe or (lambda *a, **k: []),
        compose=compose or (lambda *a, **k: a_recipe()),
        pick_photo=pick_photo or (lambda *a, **k: None),
    )
    return store.get(job.id)


class TestJobStore:
    def test_creates_a_job_that_starts_uploading(self, store: JobStore) -> None:
        job = store.create()

        assert store.get(job.id).stage == "uploading"

    def test_gives_each_job_its_own_id(self, store: JobStore) -> None:
        assert store.create().id != store.create().id

    def test_returns_nothing_for_an_id_it_never_issued(self, store: JobStore) -> None:
        assert store.get(uuid4()) is None

    def test_records_a_stage_change(self, store: JobStore) -> None:
        job = store.create()

        store.update(job.id, stage="transcribing")

        assert store.get(job.id).stage == "transcribing"

    def test_sets_the_recipe_before_it_says_ready(self, store: JobStore) -> None:
        """A poll that catches ready-without-a-recipe strands the page forever,
        because the client stops polling on the stage alone."""
        job = store.create()

        store.update(job.id, stage="ready", recipe=a_recipe().recipe)

        assert store.get(job.id).recipe is not None

    def test_refuses_to_call_a_job_ready_with_no_recipe(self, store: JobStore) -> None:
        job = store.create()

        with pytest.raises(ValueError, match="recipe"):
            store.update(job.id, stage="ready")

    def test_remembers_the_stages_a_job_went_through(self, store: JobStore) -> None:
        job = store.create()

        store.update(job.id, stage="transcribing")
        store.update(job.id, stage="aligning")

        assert store.get(job.id).history == ["uploading", "transcribing", "aligning"]


class TestProcess:
    def test_finishes_ready_with_a_recipe(self, store: JobStore, tiny_mp4: Path) -> None:
        job = run(store, tiny_mp4)

        assert job.stage == "ready"
        assert job.recipe.title == "Rogan Josh"

    def test_walks_the_stages_in_order(self, store: JobStore, tiny_mp4: Path) -> None:
        job = run(store, tiny_mp4)

        assert job.history == ["uploading", "transcribing", "aligning", "ready"]

    def test_puts_the_video_in_the_store_so_it_can_be_played_back(
        self, store: JobStore, tiny_mp4: Path
    ) -> None:
        media = FakeMediaStore()

        job = run(store, tiny_mp4, media=media)

        assert any(key.endswith(".mp4") for key in media.uploaded)
        assert job.video_key is not None

    def test_fails_cleanly_when_the_video_is_not_usable(
        self, store: JobStore, not_a_video: Path
    ) -> None:
        job = run(store, not_a_video)

        assert job.stage == "failed"
        assert "not a readable video" in job.error

    def test_fails_cleanly_when_transcription_falls_over(
        self, store: JobStore, tiny_mp4: Path
    ) -> None:
        media = FakeMediaStore(fail=TranscriptionFailed("We could not hear any speech."))

        job = run(store, tiny_mp4, media=media)

        assert job.stage == "failed"
        assert job.error == "We could not hear any speech."

    def test_fails_cleanly_when_the_model_will_not_produce_a_recipe(
        self, store: JobStore, tiny_mp4: Path
    ) -> None:
        def refuse(*args, **kwargs):
            raise RecipeInvalid("The recipe does not fit the contract.")

        job = run(store, tiny_mp4, compose=refuse)

        assert job.stage == "failed"
        assert "does not fit" in job.error

    def test_keeps_going_when_the_frames_cannot_be_read(
        self, store: JobStore, tiny_mp4: Path
    ) -> None:
        """A blind recipe still beats no recipe."""

        def blind(*args, **kwargs):
            raise RuntimeError("vision is down")

        job = run(store, tiny_mp4, observe=blind)

        assert job.stage == "ready"

    def test_clears_up_the_audio_and_frames_it_extracted(
        self, store: JobStore, tiny_mp4: Path, tmp_path: Path
    ) -> None:
        """Three megabytes a job adds up over a night of rehearsals."""
        job = store.create()

        process(
            job.id,
            tiny_mp4,
            store=store,
            media=FakeMediaStore(),
            model_id="test-model",
            workdir=tmp_path,
            observe=lambda *a, **k: [],
            compose=lambda *a, **k: a_recipe(),
        )

        assert list(tmp_path.iterdir()) == []

    def test_clears_up_after_a_failure_too(
        self, store: JobStore, tiny_mp4: Path, tmp_path: Path
    ) -> None:
        def refuse(*args, **kwargs):
            raise RecipeInvalid("no")

        job = store.create()
        process(
            job.id,
            tiny_mp4,
            store=store,
            media=FakeMediaStore(),
            model_id="test-model",
            workdir=tmp_path,
            observe=lambda *a, **k: [],
            compose=refuse,
        )

        assert list(tmp_path.iterdir()) == []

    def test_keeps_a_full_size_photo_of_the_frame_the_model_picked(
        self, store: JobStore, tiny_mp4: Path
    ) -> None:
        from media import SampledFrame

        job = run(
            store,
            tiny_mp4,
            pick_photo=lambda *a, **k: SampledFrame(at_s=1.0, path=Path("ignored.jpg")),
        )

        assert job.stage == "ready"
        assert job.photo is not None and job.photo[:2] == b"\xff\xd8"

    def test_has_no_photo_when_the_model_picks_none(self, store: JobStore, tiny_mp4: Path) -> None:
        job = run(store, tiny_mp4, pick_photo=lambda *a, **k: None)

        assert job.stage == "ready" and job.photo is None

    def test_a_failing_photo_step_does_not_fail_the_recipe(
        self, store: JobStore, tiny_mp4: Path
    ) -> None:
        def boom(*args, **kwargs):
            raise RuntimeError("vision is down")

        job = run(store, tiny_mp4, pick_photo=boom)

        assert job.stage == "ready" and job.photo is None

    def test_does_not_leak_an_unexpected_error_to_the_cook(
        self, store: JobStore, tiny_mp4: Path
    ) -> None:
        def explode(*args, **kwargs):
            raise RuntimeError("boto3 internal detail nobody should read")

        job = run(store, tiny_mp4, compose=explode)

        assert job.stage == "failed"
        assert "boto3" not in job.error
