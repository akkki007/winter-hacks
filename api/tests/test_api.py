from pathlib import Path
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from contracts import Recipe, Step
from main import app, state
from media import MAX_UPLOAD_BYTES


@pytest.fixture
def client(monkeypatch) -> TestClient:
    """A client whose pipeline never actually runs: launching is what we assert on."""
    launched: list[tuple] = []
    state.store = type(state.store)()
    monkeypatch.setattr(state, "launch", lambda *args: launched.append(args))
    test_client = TestClient(app)
    test_client.launched = launched
    return test_client


def upload(client: TestClient, path: Path, name: str = "clip.mp4"):
    with path.open("rb") as handle:
        return client.post("/jobs", files={"video": (name, handle, "video/mp4")})


class TestHealth:
    def test_reports_ok(self, client: TestClient) -> None:
        assert client.get("/health").json() == {"status": "ok"}


class TestCreateJob:
    def test_accepts_a_short_mp4_and_returns_a_job_id(self, client: TestClient, tiny_mp4: Path) -> None:
        response = upload(client, tiny_mp4)

        assert response.status_code == 202
        assert response.json()["jobId"]

    def test_starts_the_pipeline_off_the_request(self, client: TestClient, tiny_mp4: Path) -> None:
        upload(client, tiny_mp4)

        assert len(client.launched) == 1

    def test_rejects_a_file_that_is_not_a_video(self, client: TestClient, not_a_video: Path) -> None:
        response = upload(client, not_a_video, name="notes.txt")

        assert response.status_code == 400
        assert "video" in response.json()["detail"].lower()

    def test_rejects_a_video_with_no_audio(self, client: TestClient, silent_mp4: Path) -> None:
        response = upload(client, silent_mp4)

        assert response.status_code == 400
        assert "audio" in response.json()["detail"].lower()

    def test_rejects_a_video_past_the_duration_cap(self, client: TestClient, long_mp4: Path) -> None:
        response = upload(client, long_mp4)

        assert response.status_code == 400
        assert "60 seconds" in response.json()["detail"]

    def test_stops_reading_a_file_over_the_size_cap(self, client: TestClient, tmp_path: Path) -> None:
        huge = tmp_path / "huge.mp4"
        huge.write_bytes(b"\0" * (MAX_UPLOAD_BYTES + 1024))

        response = upload(client, huge)

        assert response.status_code == 413
        assert "40 MB" in response.json()["detail"]

    def test_does_not_launch_anything_for_a_rejected_upload(
        self, client: TestClient, not_a_video: Path
    ) -> None:
        upload(client, not_a_video, name="notes.txt")

        assert client.launched == []


class TestPhoto:
    def finish(self, client: TestClient, tiny_mp4: Path, photo: bytes | None):
        from uuid import UUID

        job_id = upload(client, tiny_mp4).json()["jobId"]
        state.store.update(
            UUID(job_id),
            photo=photo,
            recipe=Recipe(title="Rogan Josh", ingredients=[], steps=[]),
            stage="ready",
        )
        return job_id

    def test_serves_the_photo_as_a_jpeg(self, client: TestClient, tiny_mp4: Path) -> None:
        job_id = self.finish(client, tiny_mp4, b"\xff\xd8jpegbytes")

        response = client.get(f"/jobs/{job_id}/photo")

        assert response.status_code == 200
        assert response.headers["content-type"] == "image/jpeg"
        assert response.content == b"\xff\xd8jpegbytes"

    def test_announces_the_photo_url_once_ready(self, client: TestClient, tiny_mp4: Path) -> None:
        job_id = self.finish(client, tiny_mp4, b"\xff\xd8x")

        body = client.get(f"/jobs/{job_id}").json()

        assert body["photoUrl"].endswith(f"/jobs/{job_id}/photo")
        assert body["photoUrl"].startswith("http")

    def test_has_no_photo_url_when_there_is_no_photo(self, client: TestClient, tiny_mp4: Path) -> None:
        job_id = self.finish(client, tiny_mp4, None)

        assert client.get(f"/jobs/{job_id}").json()["photoUrl"] is None
        assert client.get(f"/jobs/{job_id}/photo").status_code == 404

    def test_404s_for_a_job_it_never_issued(self, client: TestClient) -> None:
        assert client.get(f"/jobs/{uuid4()}/photo").status_code == 404


class TestGetJob:
    def test_reports_the_stage_of_a_running_job(self, client: TestClient, tiny_mp4: Path) -> None:
        job_id = upload(client, tiny_mp4).json()["jobId"]

        body = client.get(f"/jobs/{job_id}").json()

        assert body["stage"] == "uploading"

    def test_answers_404_for_a_job_it_never_issued(self, client: TestClient) -> None:
        assert client.get(f"/jobs/{uuid4()}").status_code == 404

    def test_hands_over_the_recipe_once_it_is_ready(self, client: TestClient, tiny_mp4: Path) -> None:
        job_id = upload(client, tiny_mp4).json()["jobId"]
        state.store.update(
            __import__("uuid").UUID(job_id),
            stage="ready",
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
        )

        body = client.get(f"/jobs/{job_id}").json()

        assert body["stage"] == "ready"
        assert body["recipe"]["title"] == "Rogan Josh"

    def test_reports_a_failure_with_its_message(self, client: TestClient, tiny_mp4: Path) -> None:
        job_id = upload(client, tiny_mp4).json()["jobId"]
        state.store.update(
            __import__("uuid").UUID(job_id), stage="failed", error="We could not hear any speech."
        )

        body = client.get(f"/jobs/{job_id}").json()

        assert body["stage"] == "failed"
        assert body["error"] == "We could not hear any speech."
