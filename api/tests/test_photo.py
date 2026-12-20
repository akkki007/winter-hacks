from pathlib import Path

from media import SampledFrame, extract_photo
from photo import choose_photo


def frames(n: int) -> list[SampledFrame]:
    return [SampledFrame(at_s=float(i * 5), path=Path(f"f{i}.jpg")) for i in range(n)]


class FakeClient:
    """Returns a canned answer and remembers what it was shown."""

    def __init__(self, answer: str | Exception):
        self.answer = answer
        self.shown = 0

    def converse(self, **kwargs):
        if isinstance(self.answer, Exception):
            raise self.answer
        self.shown = sum(
            1 for block in kwargs["messages"][0]["content"] if "image" in block
        )
        return {"output": {"message": {"content": [{"text": self.answer}]}}}


def read_ok(path: Path) -> bytes:
    return b"jpeg"


class TestChoosePhoto:
    def test_returns_the_frame_the_model_names(self) -> None:
        shown = frames(8)  # few enough that all of them are shown

        got = choose_photo(shown, client=FakeClient("3"), read=read_ok)

        assert got == shown[2]

    def test_numbers_are_one_based_over_the_frames_it_showed(self) -> None:
        shown = frames(3)

        got = choose_photo(shown, client=FakeClient("1"), read=read_ok)

        assert got == shown[0]

    def test_returns_nothing_when_the_model_sees_no_food(self) -> None:
        assert choose_photo(frames(4), client=FakeClient("0"), read=read_ok) is None

    def test_ignores_an_answer_that_is_not_a_number(self) -> None:
        assert choose_photo(frames(4), client=FakeClient("the pan"), read=read_ok) is None

    def test_ignores_a_number_past_the_end(self) -> None:
        assert choose_photo(frames(3), client=FakeClient("9"), read=read_ok) is None

    def test_takes_the_first_number_in_a_chatty_answer(self) -> None:
        shown = frames(5)

        got = choose_photo(shown, client=FakeClient("Image 4 shows it best."), read=read_ok)

        assert got == shown[3]

    def test_a_failing_model_means_no_photo_rather_than_a_wrong_one(self) -> None:
        assert choose_photo(frames(4), client=FakeClient(RuntimeError("down")), read=read_ok) is None

    def test_shows_a_bounded_number_of_images(self) -> None:
        client = FakeClient("1")

        choose_photo(frames(40), client=client, read=read_ok)

        assert 0 < client.shown <= 8

    def test_has_nothing_to_choose_from_with_no_frames(self) -> None:
        assert choose_photo([], client=FakeClient("1"), read=read_ok) is None


class TestExtractPhoto:
    def test_writes_a_full_size_jpeg(self, tiny_mp4: Path, tmp_path: Path) -> None:
        out = extract_photo(tiny_mp4, 1.0, tmp_path / "photo.jpg")

        assert out.read_bytes()[:2] == b"\xff\xd8"

    def test_does_not_shrink_a_small_source_up(self, tiny_mp4: Path, tmp_path: Path) -> None:
        from media import probe

        out = extract_photo(tiny_mp4, 1.0, tmp_path / "photo.jpg")

        assert probe(out).has_video
