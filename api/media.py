"""FFmpeg and ffprobe wrappers: validate an upload, pull its audio, sample frames.

Every limit here is a demo guardrail from PLAN.md, not a product decision.
"""

from __future__ import annotations

import json
import subprocess
from dataclasses import dataclass
from pathlib import Path

MAX_UPLOAD_BYTES = 40 * 1024 * 1024
MAX_DURATION_S = 60.0
# A clip cut to a nominal 60 s routinely probes a few hundredths over. Rejecting
# those at the demo would be a self-inflicted failure, so allow a grace window.
DURATION_GRACE_S = 1.0

# Fits frames inside a 640x640 box before they reach the model: a 720x1280
# short becomes 360x640, which keeps the request small without losing the
# detail the cues depend on (colour of the masala, how full a spoon is).
_FRAME_SCALE = "scale='min(640,iw)':'min(640,ih)':force_original_aspect_ratio=decrease"


class MediaRejected(Exception):
    """The upload cannot go through the pipeline. The message is shown to the cook."""


@dataclass(frozen=True)
class MediaInfo:
    duration_s: float
    has_video: bool
    has_audio: bool
    format_name: str


@dataclass(frozen=True)
class SampledFrame:
    at_s: float
    path: Path


def _run(args: list[str]) -> subprocess.CompletedProcess[str]:
    return subprocess.run(args, capture_output=True, text=True, encoding="utf-8", errors="replace")


def probe(path: Path) -> MediaInfo:
    """Read duration, container and stream kinds. Raises MediaRejected if unreadable."""
    result = _run([
        "ffprobe", "-v", "error",
        "-show_entries", "format=duration,format_name",
        "-show_entries", "stream=codec_type",
        "-of", "json", str(path),
    ])
    if result.returncode != 0:
        raise MediaRejected("That file is not a readable video.")

    try:
        parsed = json.loads(result.stdout)
        fmt = parsed["format"]
        streams = parsed.get("streams", [])
    except (json.JSONDecodeError, KeyError) as exc:
        raise MediaRejected("That file is not a readable video.") from exc

    kinds = {stream.get("codec_type") for stream in streams}
    if "video" not in kinds and "audio" not in kinds:
        raise MediaRejected("That file is not a readable video.")

    try:
        duration = float(fmt["duration"])
    except (KeyError, TypeError, ValueError) as exc:
        raise MediaRejected("That file is not a readable video.") from exc

    return MediaInfo(
        duration_s=duration,
        has_video="video" in kinds,
        has_audio="audio" in kinds,
        format_name=fmt.get("format_name", ""),
    )


def validate_video(path: Path, size_bytes: int) -> MediaInfo:
    """Enforce the demo's upload rules. Raises MediaRejected with a cook-facing message."""
    if size_bytes > MAX_UPLOAD_BYTES:
        raise MediaRejected("That video is larger than 40 MB. Trim it and try again.")

    info = probe(path)

    if not info.has_video:
        raise MediaRejected("That file has no video track.")
    if "mp4" not in info.format_name and "mov" not in info.format_name:
        raise MediaRejected("Upload an MP4 video.")
    if not info.has_audio:
        raise MediaRejected("That video has no audio, so there is nothing to listen to.")
    if info.duration_s > MAX_DURATION_S + DURATION_GRACE_S:
        raise MediaRejected("Keep the clip under 60 seconds for the demo.")

    return info


def extract_wav(video: Path, destination: Path) -> Path:
    """Mono 16 kHz PCM on the video's own timebase, so word times map onto frames."""
    destination.parent.mkdir(parents=True, exist_ok=True)
    result = _run([
        "ffmpeg", "-v", "error", "-y",
        "-i", str(video),
        "-vn", "-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le",
        str(destination),
    ])
    if result.returncode != 0 or not destination.exists():
        raise MediaRejected("Could not read the audio from that video.")
    return destination


def extract_photo(video: Path, at_s: float, destination: Path) -> Path:
    """One full-size, high-quality still for the recipe's hero photo.

    The frames sampled for the model are shrunk to fit a 640 box; reusing one
    as the hero would print soft. This re-reads the chosen moment at the
    source's own resolution, never scaling up.
    """
    destination.parent.mkdir(parents=True, exist_ok=True)
    result = _run([
        "ffmpeg", "-v", "error", "-y",
        "-ss", f"{max(at_s, 0):.3f}", "-i", str(video),
        "-frames:v", "1", "-q:v", "2",
        str(destination),
    ])
    if result.returncode != 0 or not destination.exists() or destination.stat().st_size == 0:
        raise MediaRejected("Could not take a photo from that video.")
    return destination


def sample_frames(video: Path, at_seconds: list[float], directory: Path) -> list[SampledFrame]:
    """Write one JPEG per requested time. Times past the clip's end are skipped."""
    directory.mkdir(parents=True, exist_ok=True)
    duration = probe(video).duration_s

    frames: list[SampledFrame] = []
    for at_s in at_seconds:
        if at_s < 0 or at_s >= duration:
            continue
        path = directory / f"frame-{int(round(at_s * 1000)):06d}.jpg"
        result = _run([
            "ffmpeg", "-v", "error", "-y",
            "-ss", f"{at_s:.3f}", "-i", str(video),
            "-frames:v", "1", "-vf", _FRAME_SCALE, "-q:v", "5",
            str(path),
        ])
        if result.returncode == 0 and path.exists() and path.stat().st_size > 0:
            frames.append(SampledFrame(at_s=at_s, path=path))
    return frames
