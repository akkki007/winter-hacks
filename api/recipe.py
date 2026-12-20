"""Build the evidence catalog, ask the model for a recipe, and refuse to trust it.

The model never invents an identifier: the server numbers every utterance and
every frame first, hands that catalog over, and then checks that each citation
points at something real and inside the clip. A claim about what you can see
survives only if a frame backs it.
"""

from __future__ import annotations

import base64
import json
import re
from dataclasses import dataclass
from pathlib import Path
from typing import Literal

import boto3
from botocore.config import Config
from botocore.exceptions import BotoCoreError, ClientError
from pydantic import ValidationError

from contracts import Evidence, Ingredient, Recipe, Step, Tip
from evidence import Utterance, Word
from media import SampledFrame

MODEL_TIMEOUT_SECONDS = 90
MODEL_ATTEMPTS = 2
# A visual note wider than this is the clip overview, not a note about one step.
ATTACHABLE_NOTE_MS = 10_000
# Slack between the container duration and the extracted audio's own length.
TIMING_TOLERANCE_MS = 500
MAX_DESCRIPTION_CHARS = 320
MAX_TIPS = 5

_FENCE = re.compile(r"^\s*```(?:json)?\s*|\s*```\s*$", re.MULTILINE)


class RecipeInvalid(Exception):
    """The model's output does not describe a recipe we can stand behind."""


@dataclass(frozen=True)
class CatalogItem:
    id: str
    kind: Literal["speech", "frame"]
    start_ms: int
    end_ms: int
    text: str | None = None
    source_id: str | None = None
    source_path: Path | None = None
    words: tuple[Word, ...] = ()


@dataclass(frozen=True)
class ValidatedRecipe:
    """The recipe plus the evidence catalog the client should seek against.

    The catalog grows during validation: each step gets an entry pinned to the
    words of its own quote, so the player lands on the moment that step came
    from rather than on the whole breath the cook said it in.
    """

    recipe: Recipe
    evidence: list[Evidence]


@dataclass(frozen=True)
class Observation:
    """What a small batch of frames shows, written by the model in stage one.

    Handing twenty images to the recipe call does not work: the model answers
    from the transcript and never cites a frame. Shown three or four frames and
    asked one question, it reads them accurately. So the frames are turned into
    text first, against times the server assigns, and the recipe call cites
    those - the frames still speak, but through evidence we control.
    """

    start_ms: int
    end_ms: int
    note: str
    at_ms: int = 0


def build_catalog(
    utterances: list[Utterance],
    frames: list[SampledFrame] | tuple[()] = (),
    observations: list[Observation] | tuple[()] = (),
) -> list[CatalogItem]:
    """One numbered entry per utterance, frame and observation. Server-owned, never the model's."""
    catalog: list[CatalogItem] = []
    counter = 0

    for utterance in utterances:
        counter += 1
        catalog.append(
            CatalogItem(
                id=f"e{counter}",
                kind="speech",
                start_ms=utterance.start_ms,
                end_ms=utterance.end_ms,
                text=utterance.text,
                source_id=utterance.id,
                words=utterance.words,
            )
        )

    for frame in frames:
        counter += 1
        at_ms = int(round(frame.at_s * 1000))
        catalog.append(
            CatalogItem(
                id=f"e{counter}",
                kind="frame",
                start_ms=at_ms,
                end_ms=at_ms,
                source_path=frame.path,
            )
        )

    for observation in observations:
        counter += 1
        catalog.append(
            CatalogItem(
                id=f"e{counter}",
                kind="frame",
                start_ms=observation.start_ms,
                end_ms=observation.end_ms,
                text=observation.note,
            )
        )

    return catalog


def catalog_as_evidence(catalog: list[CatalogItem]) -> list[Evidence]:
    """The wire form the web client gets, without paths or transcript text."""
    return [
        Evidence(id=item.id, kind=item.kind, startMs=item.start_ms, endMs=item.end_ms)
        for item in catalog
    ]


def _grounded_quote(quote: str, spoken: list[CatalogItem]) -> str:
    """Keep the quote only if the cook actually said it; otherwise use their words.

    The model paraphrases into English given half a chance, and a paraphrase
    under a replay button is a lie about what is on the tape.
    """
    candidates = [" ".join((item.text or "").split()) for item in spoken]
    tidy = " ".join(quote.split())
    if not tidy:
        return candidates[0] if candidates else ""

    for text in candidates:
        if tidy in text:
            return tidy

    # The cook talks straight through, so the model's quote often runs past the
    # end of one utterance. Keep the longest leading run that really was said:
    # a shorter true quote beats a whole-utterance fallback that seeks early.
    words = tidy.split()
    for stop in range(len(words) - 1, 0, -1):
        prefix = " ".join(words[:stop])
        for text in candidates:
            if prefix in text:
                return prefix

    return candidates[0] if candidates else tidy


def _quote_span(quote: str, item: CatalogItem) -> tuple[int, int] | None:
    """Where inside an utterance the quote was spoken, in milliseconds."""
    if not item.words:
        return None

    text = " ".join(word.text for word in item.words)
    tidy = " ".join(quote.split())
    position = text.find(tidy)
    if position == -1 or not tidy:
        return None

    first: int | None = None
    last: int | None = None
    cursor = 0
    for word in item.words:
        starts_at, ends_at = cursor, cursor + len(word.text)
        if ends_at > position and first is None:
            first = word.start_ms
        if starts_at < position + len(tidy):
            last = word.end_ms
        cursor = ends_at + 1  # the joining space

    if first is None or last is None:
        return None
    return first, last


def _said(quote: object, catalog: list[CatalogItem]) -> str | None:
    """The quote, tidied, if the cook really said it somewhere in the clip."""
    if not isinstance(quote, str):
        return None
    tidy = " ".join(quote.split())
    if not tidy:
        return None
    for item in catalog:
        if item.kind == "speech" and tidy in " ".join((item.text or "").split()):
            return tidy
    return None


def _written(quote: str, catalog: list[CatalogItem]) -> bool:
    """True if the quote sits in text the video wrote on screen."""
    tidy = " ".join(quote.split()).lower()
    for item in catalog:
        if item.kind == "frame" and (item.text or "").startswith(SCREEN_PREFIX):
            if tidy and tidy in " ".join(item.text.split()).lower():
                return True
    return False


def _grounded_amount(raw_ingredient: dict, catalog: list[CatalogItem]) -> str | None:
    """The amount, if the cook said it or the screen wrote it; otherwise None.

    A model asked for an amount supplies a plausible one whether or not it was
    ever given, so the number is kept only beside words that really appear in
    the speech or in the text read off the frames.
    """
    amount = raw_ingredient.get("amount")
    if not isinstance(amount, (str, int, float)) or isinstance(amount, bool):
        return None
    amount = str(amount).strip()
    quote = raw_ingredient.get("amountQuote")
    if not amount or not isinstance(quote, str):
        return None
    if _said(quote, catalog) is not None or _written(quote, catalog):
        return amount
    return None


def _whole_number(value: object, low: int, high: int) -> int | None:
    # bool is an int in Python, and `true` is not a number of minutes.
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return None
    number = int(value)
    return number if low <= number <= high else None


def _template_fields(raw: dict, catalog: list[CatalogItem]) -> dict:
    """The summary, times and tips a printed-recipe layout has room for.

    A model asked for a prep time supplies a plausible one whether or not the
    cook said it, so the times survive only beside a quote the cook did say,
    and a tip only if it carries one of its own.
    """
    description = raw.get("description")
    if isinstance(description, str):
        description = " ".join(description.split())
    if not isinstance(description, str) or not description or len(description) > MAX_DESCRIPTION_CHARS:
        description = None

    timing_source = _said(raw.get("timingQuote"), catalog)
    prep = cook = servings = None
    if timing_source:
        prep = _whole_number(raw.get("prepMinutes"), 1, 24 * 60)
        cook = _whole_number(raw.get("cookMinutes"), 1, 24 * 60)
        servings = _whole_number(raw.get("servings"), 1, 100)

    tips: list[Tip] = []
    for raw_tip in raw.get("tips") or []:
        if not isinstance(raw_tip, dict):
            continue
        text = " ".join(str(raw_tip.get("text", "")).split())
        quote = _said(raw_tip.get("quote"), catalog)
        if text and quote:
            tips.append(Tip(text=text, quote=quote))
        if len(tips) == MAX_TIPS:
            break

    return {
        "description": description,
        "prepMinutes": prep,
        "cookMinutes": cook,
        "servings": servings,
        "tips": tips,
    }


def validate_recipe(
    raw: dict, catalog: list[CatalogItem], duration_ms: int
) -> ValidatedRecipe:
    """Check every citation, then sanitise the claims the evidence will not carry."""
    # ffprobe reports the container's duration, which disagrees with the
    # extracted audio by a few milliseconds in either direction. Without the
    # tolerance a last word ending on that boundary fails the job, and both
    # attempts re-validate the same catalog, so it fails unrecoverably.
    latest = duration_ms + TIMING_TOLERANCE_MS
    for item in catalog:
        if item.start_ms < 0 or item.end_ms > latest:
            raise RecipeInvalid(f"Evidence {item.id} is outside the clip.")

    by_id = {item.id: item for item in catalog}

    if not isinstance(raw, dict):
        raise RecipeInvalid("The model did not return an object.")

    title = raw.get("title")
    if not isinstance(title, str) or not title.strip():
        raise RecipeInvalid("The recipe has no title.")

    raw_steps = raw.get("steps")
    if not isinstance(raw_steps, list) or not raw_steps:
        raise RecipeInvalid("The recipe has no steps.")

    steps: list[Step] = []
    pinned: list[CatalogItem] = []
    next_id = len(catalog)

    for position, raw_step in enumerate(raw_steps, start=1):
        if not isinstance(raw_step, dict):
            raise RecipeInvalid(f"Step {position} is not an object.")

        cited = raw_step.get("evidenceIds") or []
        if not isinstance(cited, list) or not cited:
            raise RecipeInvalid(f"Step {position} cites no evidence.")

        seen: list[str] = []
        for evidence_id in cited:
            if evidence_id not in by_id:
                raise RecipeInvalid(f"Step {position} cites unknown evidence {evidence_id}.")
            if evidence_id not in seen:
                seen.append(evidence_id)

        spoken = [by_id[e] for e in seen if by_id[e].kind == "speech"]
        if not spoken:
            raise RecipeInvalid(f"Step {position} rests on no speech, only frames.")

        quote = _grounded_quote(str(raw_step.get("quote", "")), spoken)

        # Pin the step to the words of its own quote. Without this a step cites
        # the whole breath it was said in, and the player seeks seconds away
        # from the moment the step is actually about.
        cited = seen
        pin_span: tuple[int, int] | None = None
        for item in spoken:
            span = _quote_span(quote, item)
            if span is None:
                continue
            next_id += 1
            pin = CatalogItem(
                id=f"e{next_id}",
                kind="speech",
                start_ms=span[0],
                end_ms=span[1],
                text=quote,
                source_id=item.source_id,
            )
            pinned.append(pin)
            pin_span = span
            cited = [pin.id] + [e for e in seen if by_id[e].kind == "frame"]
            break

        # Attach what the frames showed at this moment. The model cites speech
        # readily and the visual notes almost never, so the link is made here:
        # both times are the server's own, which makes the overlap exact.
        shown: str | None = None
        if pin_span is not None:
            for item in catalog:
                if item.kind != "frame" or not item.text:
                    continue
                if item.text.startswith(SCREEN_PREFIX):
                    continue  # a list of written amounts, not a view of the pan
                if item.end_ms - item.start_ms > ATTACHABLE_NOTE_MS:
                    continue  # the clip-wide overview overlaps every step, so it describes none
                if item.start_ms > pin_span[1] or item.end_ms < pin_span[0]:
                    continue
                if item.id not in cited:
                    cited = cited + [item.id]
                shown = item.text
                break

        # A claim about what you can see survives only if something visible
        # backs it: either a frame the model cited, or the note just attached.
        visual_cue = raw_step.get("visualCue") or None
        backed_by_frame = any(by_id[e].kind == "frame" for e in seen) or shown is not None
        if visual_cue and not backed_by_frame:
            visual_cue = None
        if not visual_cue:
            visual_cue = shown

        steps.append(
            Step(
                id=f"s{position}",
                instruction=str(raw_step.get("instruction", "")).strip(),
                quote=quote,
                evidenceIds=cited,
                visualCue=visual_cue or None,
                question=(raw_step.get("question") or None),
            )
        )

    ingredients: list[Ingredient] = []
    for raw_ingredient in raw.get("ingredients") or []:
        if not isinstance(raw_ingredient, dict):
            continue
        name = str(raw_ingredient.get("name", "")).strip()
        question = raw_ingredient.get("question") or None
        amount = _grounded_amount(raw_ingredient, catalog)
        if question:
            amount = None  # the recording left it unclear; do not state a number
        elif amount is None:
            question = f"How much {name.lower()}?" if name else None
        ingredients.append(
            Ingredient(
                name=name,
                amount=amount,
                note=raw_ingredient.get("note") or None,
                question=question,
            )
        )

    try:
        recipe = Recipe(
            title=title.strip(),
            ingredients=ingredients,
            steps=steps,
            **_template_fields(raw, catalog),
        )
    except ValidationError as exc:
        raise RecipeInvalid("The recipe does not fit the contract.") from exc

    return ValidatedRecipe(recipe=recipe, evidence=catalog_as_evidence(catalog + pinned))


_INSTRUCTIONS = """You are reading a short home-cooking video from an Indian kitchen.

You get the spoken words, split into numbered utterances, and numbered frames
from the same clip. Every utterance and frame has an evidence id like e3.

Write the recipe the cook is describing. Rules:

- Cite evidence. Every step lists the evidence ids it rests on in evidenceIds.
  Never invent an id. Use only ids from the catalog below.
- EVERY step must cite at least one SPEECH id. The recipe comes from what the
  cook says; frames only show you what it looks like. A step citing frames
  alone will be thrown away.
- Quote what was said. "quote" must be copied character for character from one
  of the speech utterances you cite, in the original Hindi script. Do NOT
  translate or paraphrase it - the quote sits under a replay button, so it has
  to match the audio. The English goes in "instruction" instead.
- Write "instruction" in clear English.
- Write "instruction" in clear, plain English, even though the quote is Hindi.
- The second list below says what the video SHOWS at given times. When one of
  those lines covers the same moment as a step, cite its id too, and put what
  it says a cook could check into "visualCue", in your own words. If no shown
  line covers that step, leave "visualCue" null.
- Write "title", every ingredient "name" and every "question" in English, the
  way a cook who does not read Hindi would need them ("Mutton", "Yogurt",
  "Ratanjot"). Only "quote" stays in Hindi.
- "description": one or two plain sentences saying what the dish is, drawn only
  from what the cook says. No marketing words.
- "prepMinutes", "cookMinutes" and "servings": fill them ONLY if the cook says
  them aloud, and then put the exact Hindi words she said in "timingQuote",
  copied from a speech line. If she does not say them, leave all three null
  and "timingQuote" null. Never estimate.
- "tips": asides that are not steps - what to serve it with, what to watch
  for, how to store it. Each has "text" (English) and "quote" (the exact Hindi
  words, copied from a speech line). Leave the list empty if there are none.
- Amounts: if the cook says one aloud, or the video shows one in writing (a
  line starting "On screen:" in the second list), use that exact quantity, and
  put the words it came from in "amountQuote": the Hindi copied from a speech
  line, or the text copied from the "On screen:" line. Only if neither source
  gives a specific quantity ("thoda sa", "khoob", or nothing at all), leave
  "amount" and "amountQuote" null and write a short "question" on that
  ingredient asking the cook for it. Never guess a number.
- Set a step's "question" only when the technique itself is unclear.

Return ONLY JSON in this shape:

{"title": str, "description": str|null,
 "prepMinutes": int|null, "cookMinutes": int|null, "servings": int|null,
 "timingQuote": str|null,
 "tips": [{"text": str, "quote": str}],
 "ingredients": [{"name": str, "amount": str|null, "amountQuote": str|null,
                  "note": str|null, "question": str|null}],
 "steps": [{"id": str, "instruction": str, "quote": str, "evidenceIds": [str],
            "visualCue": str|null, "question": str|null}]}
"""


_LOOK = """These frames are {span} from a home cooking video, in order.

In ONE sentence, say what is being done to the food and what it looks like
right now: the colour, how thick or dry it is, what is going into the pan.

Describe only the food and the hands. These clips carry burned-in subtitles -
ignore any text on screen completely, and never repeat or mention it. Report
what the pan shows, not what the captions say.

If the frames show a person talking and no food, say exactly:
"No cooking visible."
"""


_READ = """These frames come from a home cooking video.

If an ingredient and its quantity are written on screen - for example
"2 tbsp yogurt", "250 g mutton" or "Salt - 1 tsp" - list each one exactly as
it is written, one per line, and nothing else. Skip any other text.

If no ingredient quantity is written in these frames, answer exactly: NONE
"""

SCREEN_PREFIX = "On screen: "


def parse_screen_quantities(reply: str) -> list[str]:
    """The quantity lines a reply listed, without bullets, blanks or NONE."""
    found: list[str] = []
    for line in reply.splitlines():
        text = " ".join(line.strip().lstrip("-*\u2022 ").split())
        if not text or text.upper().rstrip(".") == "NONE" or len(text) > 80:
            continue
        found.append(text)
    return found


def tidy_note(note: str) -> str | None:
    """Keep the first couple of sentences that actually report something seen."""
    useful = [
        " ".join(sentence.split())
        for sentence in re.split(r"(?<=[.!?])\s+", note)
        if sentence.strip() and "no cooking" not in sentence.lower()
    ]
    return " ".join(useful[:2]) or None


def _observe(
    client, model_id: str, frames: list[SampledFrame], span: str
) -> str | None:
    """Ask one small question about a handful of frames. Returns None if nothing is shown."""
    blocks: list[dict] = [{"text": _LOOK.format(span=span)}]
    for frame in frames:
        try:
            raw = frame.path.read_bytes()
        except OSError:
            continue
        blocks.append({"text": f"At {frame.at_s:.1f}s:"})
        blocks.append({"image": {"format": "jpeg", "source": {"bytes": raw}}})

    if len(blocks) == 1:
        return None

    try:
        response = client.converse(
            modelId=model_id,
            messages=[{"role": "user", "content": blocks}],
            inferenceConfig={"maxTokens": 160, "temperature": 0.0},
        )
    except (BotoCoreError, ClientError):
        return None  # a blind step is worse than no step, but not fatal

    return tidy_note(response["output"]["message"]["content"][0]["text"])


def _read_screen_quantities(
    client, model_id: str, frames: list[SampledFrame], batch: int = 4
) -> list[Observation]:
    """Quantities the video writes on screen, which the cook may never say aloud."""
    seen: set[str] = set()
    readings: list[Observation] = []
    for index in range(0, len(frames), batch):
        group = frames[index : index + batch]
        blocks: list[dict] = [{"text": _READ}]
        for frame in group:
            try:
                raw = frame.path.read_bytes()
            except OSError:
                continue
            blocks.append({"text": f"At {frame.at_s:.1f}s:"})
            blocks.append({"image": {"format": "jpeg", "source": {"bytes": raw}}})
        if len(blocks) == 1:
            continue
        try:
            response = client.converse(
                modelId=model_id,
                messages=[{"role": "user", "content": blocks}],
                inferenceConfig={"maxTokens": 120, "temperature": 0.0},
            )
            reply = response["output"]["message"]["content"][0]["text"]
        except (BotoCoreError, ClientError, KeyError, IndexError):
            continue  # reading the screen is a bonus; never fatal

        fresh = []
        for line in parse_screen_quantities(reply):
            if line.lower() not in seen:
                seen.add(line.lower())
                fresh.append(line)
        if fresh:
            readings.append(
                Observation(
                    at_ms=int(group[0].at_s * 1000),
                    start_ms=int(group[0].at_s * 1000),
                    end_ms=int(group[-1].at_s * 1000),
                    note=SCREEN_PREFIX + "; ".join(fresh),
                )
            )
    return readings


def describe_frames(
    cue_times_ms: list[int],
    frames: list[SampledFrame],
    model_id: str,
    region: str,
    window_s: float = 2.5,
) -> list[Observation]:
    """Stage one: a visual note per cue, plus one overview of the whole clip."""
    client = boto3.client(
        "bedrock-runtime",
        region_name=region,
        config=Config(read_timeout=MODEL_TIMEOUT_SECONDS, retries={"max_attempts": 2}),
    )
    observations: list[Observation] = []

    for at_ms in cue_times_ms:
        at_s = at_ms / 1000
        nearby = [f for f in frames if abs(f.at_s - at_s) <= window_s]
        if not nearby:
            continue
        note = _observe(client, model_id, nearby[:4], f"around {at_s:.0f} seconds")
        if note:
            observations.append(
                Observation(
                    at_ms=at_ms,
                    start_ms=max(0, int((min(f.at_s for f in nearby)) * 1000)),
                    end_ms=int(max(f.at_s for f in nearby) * 1000),
                    note=note,
                )
            )

    observations.extend(_read_screen_quantities(client, model_id, frames))

    cue_seconds = {round(at / 1000) for at in cue_times_ms}
    spread = [f for f in frames if round(f.at_s) not in cue_seconds]
    if spread:
        step = max(1, len(spread) // 4)
        overview = _observe(client, model_id, spread[::step][:4], "spread across the clip")
        if overview:
            observations.append(
                Observation(
                    at_ms=0,
                    start_ms=int(spread[0].at_s * 1000),
                    end_ms=int(spread[-1].at_s * 1000),
                    note=overview,
                )
            )

    return observations


_CLOSING = """Now write the recipe as JSON only.

Reminders, because they are the ones that get dropped:
- Title, ingredient names, instructions and questions all in English. Only
  "quote" is Hindi, copied exactly from a speech line above, never translated.
- Every step cites at least one speech id, plus any shown id covering the
  same moment.
- An amount the cook said or the screen showed is used exactly, with its
  "amountQuote". An amount found in neither is null, with a question on that
  ingredient. Never guess a number.
"""


def _catalog_prompt(catalog: list[CatalogItem]) -> str:
    spoken = ["WHAT THE COOK SAID:"]
    seen = ["WHAT THE VIDEO SHOWS:"]
    for item in catalog:
        when = f"{item.start_ms/1000:.1f}-{item.end_ms/1000:.1f}s"
        if item.kind == "speech":
            spoken.append(f"{item.id} [{when}] {item.text}")
        elif item.text:
            seen.append(f"{item.id} [{when}] {item.text}")
    if len(seen) == 1:
        seen.append("(nothing was legible in the frames)")
    return "\n".join(spoken) + "\n\n" + "\n".join(seen)


def _content_blocks(catalog: list[CatalogItem]) -> list[dict]:
    """Stage two is text only: the frames already spoke, through stage one."""
    return [
        {"text": _INSTRUCTIONS},
        {"text": _catalog_prompt(catalog)},
        {"text": _CLOSING},
    ]


def _parse_json(text: str) -> dict:
    cleaned = _FENCE.sub("", text).strip()
    start, end = cleaned.find("{"), cleaned.rfind("}")
    if start == -1 or end == -1:
        raise RecipeInvalid("The model did not return JSON.")
    try:
        return json.loads(cleaned[start : end + 1])
    except json.JSONDecodeError as exc:
        raise RecipeInvalid("The model's JSON did not parse.") from exc


def generate_recipe(
    catalog: list[CatalogItem],
    duration_ms: int,
    model_id: str,
    region: str,
    attempts: int = MODEL_ATTEMPTS,
) -> ValidatedRecipe:
    """One fresh client per job. Retries once, because invalid output is usually a fluke."""
    client = boto3.client(
        "bedrock-runtime",
        region_name=region,
        config=Config(read_timeout=MODEL_TIMEOUT_SECONDS, retries={"max_attempts": 2}),
    )
    messages = [{"role": "user", "content": _content_blocks(catalog)}]

    last_error: Exception | None = None
    for _ in range(max(1, attempts)):
        try:
            response = client.converse(
                modelId=model_id,
                messages=messages,
                inferenceConfig={"maxTokens": 2500, "temperature": 0.2},
            )
            text = response["output"]["message"]["content"][0]["text"]
            return validate_recipe(_parse_json(text), catalog, duration_ms)
        except (BotoCoreError, ClientError) as exc:
            raise RecipeInvalid("We could not reach the recipe model.") from exc
        except RecipeInvalid as exc:
            last_error = exc

    raise RecipeInvalid(str(last_error) if last_error else "The model's recipe did not check out.")
