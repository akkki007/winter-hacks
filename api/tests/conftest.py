"""Shared fixtures. Synthetic media is generated with ffmpeg so the suite runs
without the gitignored demo clips."""

import subprocess
from pathlib import Path

import pytest

DEMO_CLIP = Path(__file__).resolve().parents[2] / "Recipe Videos" / "Rogan Josh.mp4"


def _ffmpeg(*args: str) -> None:
    subprocess.run(["ffmpeg", "-v", "error", "-y", *args], check=True)


@pytest.fixture(scope="session")
def tiny_mp4(tmp_path_factory: pytest.TempPathFactory) -> Path:
    """A 3 s MP4 with both a video and an audio stream."""
    path = tmp_path_factory.mktemp("media") / "tiny.mp4"
    _ffmpeg(
        "-f", "lavfi", "-i", "testsrc=size=320x240:rate=10:duration=3",
        "-f", "lavfi", "-i", "sine=frequency=440:duration=3",
        "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac",
        "-shortest", str(path),
    )
    return path


@pytest.fixture(scope="session")
def silent_mp4(tmp_path_factory: pytest.TempPathFactory) -> Path:
    """A 3 s MP4 with no audio stream at all."""
    path = tmp_path_factory.mktemp("media") / "silent.mp4"
    _ffmpeg(
        "-f", "lavfi", "-i", "testsrc=size=320x240:rate=10:duration=3",
        "-c:v", "libx264", "-pix_fmt", "yuv420p", str(path),
    )
    return path


@pytest.fixture(scope="session")
def long_mp4(tmp_path_factory: pytest.TempPathFactory) -> Path:
    """A 64 s MP4: past the duration cap even with the grace window."""
    path = tmp_path_factory.mktemp("media") / "long.mp4"
    _ffmpeg(
        "-f", "lavfi", "-i", "testsrc=size=160x120:rate=5:duration=64",
        "-f", "lavfi", "-i", "sine=frequency=440:duration=64",
        "-c:v", "libx264", "-pix_fmt", "yuv420p", "-preset", "ultrafast",
        "-c:a", "aac", "-shortest", str(path),
    )
    return path


@pytest.fixture(scope="session")
def grace_mp4(tmp_path_factory: pytest.TempPathFactory) -> Path:
    """A 60.4 s MP4: over the nominal cap, inside the grace window."""
    path = tmp_path_factory.mktemp("media") / "grace.mp4"
    _ffmpeg(
        "-f", "lavfi", "-i", "testsrc=size=160x120:rate=5:duration=60.4",
        "-f", "lavfi", "-i", "sine=frequency=440:duration=60.4",
        "-c:v", "libx264", "-pix_fmt", "yuv420p", "-preset", "ultrafast",
        "-c:a", "aac", "-shortest", str(path),
    )
    return path


@pytest.fixture(scope="session")
def not_a_video(tmp_path_factory: pytest.TempPathFactory) -> Path:
    path = tmp_path_factory.mktemp("media") / "notes.txt"
    path.write_text("tel garam masala gosht", encoding="utf-8")
    return path


@pytest.fixture(scope="session")
def demo_clip() -> Path:
    if not DEMO_CLIP.exists():
        pytest.skip(f"demo clip not present: {DEMO_CLIP}")
    return DEMO_CLIP
