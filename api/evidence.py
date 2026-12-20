"""Turn timed words into utterances, find the moments worth looking at, and
decide which frames the model gets to see.

The cue patterns are the product: "andaaz se" cooking hedges every amount
("thoda sa", "khoob") and gates every step on something you can see ("jab
paani sukh gaya", "laal rang aayega"). Those two families are what we detect.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Literal

# Nova accepts a generous number of images per request; 20 keeps latency and
# payload sane while still covering a 60 s clip at 5 s plus cue brackets.
MAX_MODEL_IMAGES = 20

DEFAULT_GAP_MS = 600
DEFAULT_MAX_UTTERANCE_MS = 12_000
CUE_OFFSETS_S = (-2.0, 0.0, 2.0)

CueKind = Literal["vague_amount", "transition"]

# An amount or technique given by feel rather than by measure.
_VAGUE = re.compile(
    r"थोड़ा(?:\s+सा)?|थोडा(?:\s+सा)?|ज़रा|जरा|अंदाज़|अंदाज|खूब|हल्का(?:\s+सा)?"
    r"|अच्छे\s+से|अच्छी\s+तरह|स्वाद\s*अनुसार|कुछ\s+देर"
    r"|\bthoda(?:\s+sa)?\b|\bzara\b|\bandaa?z\b|\bkhoob\b|\bhalka\b"
    r"|\bto\s+taste\b|\ba\s+little\b",
    re.IGNORECASE,
)

# A step gated on a visible change: something dries, browns, or turns colour.
_TRANSITION = re.compile(
    r"जब\s+(?:\S+\s+){0,3}?(?:सुख|पक|गल|उबल|भुन|तैयार|छोड़)"
    r"|जब\s+तक|रंग|तैयार\s+हो|हो\s+जाए|सुनहरा|उबाल\s+आ"
    r"|\bjab\s+tak\b|\brang\b|\buntil\s+\w+\b|\bgolden\b",
    re.IGNORECASE,
)

_PATTERNS: tuple[tuple[CueKind, re.Pattern[str]], ...] = (
    ("vague_amount", _VAGUE),
    ("transition", _TRANSITION),
)


@dataclass(frozen=True)
class Word:
    text: str
    start_ms: int
    end_ms: int
    # True when Transcribe put sentence punctuation straight after this word.
    # Cutting there keeps a cited quote readable instead of ending mid-clause.
    ends_clause: bool = False


@dataclass(frozen=True)
class Utterance:
    id: str
    text: str
    start_ms: int
    end_ms: int
    words: tuple[Word, ...]


@dataclass(frozen=True)
class Cue:
    utterance_id: str
    kind: CueKind
    phrase: str
    at_ms: int


def group_utterances(
    words: list[Word],
    gap_ms: int = DEFAULT_GAP_MS,
    max_ms: int = DEFAULT_MAX_UTTERANCE_MS,
) -> list[Utterance]:
    """Break the word stream at pauses, and again if one run gets too long to seek to."""
    if not words:
        return []

    runs: list[list[Word]] = [[words[0]]]
    for word in words[1:]:
        current = runs[-1]
        paused = word.start_ms - current[-1].end_ms > gap_ms
        too_long = word.end_ms - current[0].start_ms > max_ms
        if current[-1].ends_clause or paused or too_long:
            runs.append([word])
        else:
            current.append(word)

    return [
        Utterance(
            id=f"u{index}",
            text=" ".join(w.text for w in run),
            start_ms=run[0].start_ms,
            end_ms=run[-1].end_ms,
            words=tuple(run),
        )
        for index, run in enumerate(runs, start=1)
    ]


def _word_at_offset(utterance: Utterance, char_offset: int) -> Word:
    """Map a position in the joined text back to the word that starts there."""
    cursor = 0
    for word in utterance.words:
        if cursor + len(word.text) > char_offset:
            return word
        cursor += len(word.text) + 1  # the joining space
    return utterance.words[-1]


def find_cues(utterances: list[Utterance]) -> list[Cue]:
    """Every hedge and every visible-state gate, in the order they are spoken."""
    cues: list[Cue] = []

    for utterance in utterances:
        matches: list[tuple[int, int, CueKind, str]] = []
        for kind, pattern in _PATTERNS:
            for match in pattern.finditer(utterance.text):
                matches.append((match.start(), match.end(), kind, match.group(0)))

        matches.sort(key=lambda m: (m[0], -(m[1] - m[0])))

        claimed_to = -1
        for start, end, kind, phrase in matches:
            if start < claimed_to:
                continue  # already covered by a longer, earlier match
            claimed_to = end
            cues.append(
                Cue(
                    utterance_id=utterance.id,
                    kind=kind,
                    phrase=phrase.strip(),
                    at_ms=_word_at_offset(utterance, start).start_ms,
                )
            )

    return cues


def plan_frame_times(
    duration_s: float,
    cue_times_ms: list[int],
    every_s: float = 5.0,
    limit: int = MAX_MODEL_IMAGES,
) -> list[float]:
    """Frames to sample: cue brackets first, context fill second, capped at the limit.

    Cue frames are the evidence a step cites, so when the budget runs out the
    context frames are what gets dropped.
    """

    def inside(t: float) -> bool:
        return 0.0 <= t < duration_s

    ordered: list[float] = []

    for at_ms in cue_times_ms:
        for offset in CUE_OFFSETS_S:
            t = round(at_ms / 1000 + offset, 3)
            if inside(t):
                ordered.append(t)

    steps = int(duration_s / every_s) + 1 if every_s > 0 else 0
    for index in range(steps):
        t = round(index * every_s, 3)
        if inside(t):
            ordered.append(t)

    seen: set[float] = set()
    kept: list[float] = []
    for t in ordered:
        if t not in seen:
            seen.add(t)
            kept.append(t)
        if len(kept) == limit:
            break

    return sorted(kept)
