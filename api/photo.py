"""Pick the hero photo: the frame that shows the finished dish best.

A recipe card without a picture looks unfinished, but a wrong picture is worse
than none, so every failure here means "no photo" and never "some photo".
"""

from __future__ import annotations

import re
from pathlib import Path
from typing import Callable

import boto3
from botocore.config import Config

from media import SampledFrame

MAX_CANDIDATES = 8

_ASK = """These {n} images are frames from a home cooking video, numbered 1 to {n} in order.

Which one shows the finished dish best: food that is cooked, plated or in a
serving bowl, filling the frame, well lit, with no person's face and no
caption covering it?

Answer with only the number. If none of them shows a finished dish, answer 0."""


def _spread(frames: list[SampledFrame], limit: int) -> list[SampledFrame]:
    """At most `limit` frames, evenly spread, always keeping the first and last."""
    if len(frames) <= limit:
        return list(frames)
    step = (len(frames) - 1) / (limit - 1)
    return [frames[round(i * step)] for i in range(limit)]


def choose_photo(
    frames: list[SampledFrame],
    model_id: str = "",
    region: str = "",
    *,
    client=None,
    read: Callable[[Path], bytes] = Path.read_bytes,
) -> SampledFrame | None:
    """The frame the vision model names, or None if it names none or anything fails."""
    candidates = _spread(sorted(frames, key=lambda f: f.at_s), MAX_CANDIDATES)
    if not candidates:
        return None

    blocks: list[dict] = [{"text": _ASK.format(n=len(candidates))}]
    try:
        for number, frame in enumerate(candidates, start=1):
            blocks.append({"text": f"Image {number}:"})
            blocks.append({"image": {"format": "jpeg", "source": {"bytes": read(frame.path)}}})

        if client is None:
            client = boto3.client(
                "bedrock-runtime", region_name=region, config=Config(read_timeout=60)
            )
        response = client.converse(
            modelId=model_id,
            messages=[{"role": "user", "content": blocks}],
            inferenceConfig={"maxTokens": 20, "temperature": 0.0},
        )
        text = response["output"]["message"]["content"][0]["text"]
    except Exception:  # noqa: BLE001 - no photo beats a wrong one
        return None

    match = re.search(r"\d+", text)
    if not match:
        return None
    number = int(match.group())
    if not 1 <= number <= len(candidates):
        return None
    return candidates[number - 1]
