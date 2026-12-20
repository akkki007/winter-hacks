from pathlib import Path

import pytest

from evidence import Utterance, Word
from media import SampledFrame
from recipe import Observation, RecipeInvalid, build_catalog, parse_screen_quantities, tidy_note
from recipe import validate_recipe as _validate


def validate_recipe(raw, catalog, duration_ms):
    """Most tests only care about the recipe; pinning has its own tests below."""
    return _validate(raw, catalog, duration_ms).recipe


def utterance(uid: str, text: str, start_ms: int, end_ms: int) -> Utterance:
    return Utterance(
        id=uid,
        text=text,
        start_ms=start_ms,
        end_ms=end_ms,
        words=(Word(text=text, start_ms=start_ms, end_ms=end_ms),),
    )


@pytest.fixture
def catalog():
    return build_catalog(
        [utterance("u1", "तेल गरम मसाला", 1_000, 3_000), utterance("u2", "जब पानी सुख गया", 5_000, 7_000)],
        [SampledFrame(at_s=2.0, path=Path("f1.jpg")), SampledFrame(at_s=6.0, path=Path("f2.jpg"))],
    )


def good_recipe() -> dict:
    return {
        "title": "Rogan Josh",
        "ingredients": [
            {"name": "Oil", "amount": None, "note": None},
            {"name": "Garam masala", "amount": "1 tsp", "note": None},
        ],
        "steps": [
            {
                "id": "s1",
                "instruction": "Heat the oil and add the garam masala.",
                "quote": "तेल गरम मसाला",
                "evidenceIds": ["e1"],
                "visualCue": None,
                "question": None,
            }
        ],
    }


class TestBuildCatalog:
    def test_gives_every_utterance_and_frame_an_id(self, catalog) -> None:
        assert [item.id for item in catalog] == ["e1", "e2", "e3", "e4"]

    def test_tags_speech_and_frames_by_kind(self, catalog) -> None:
        assert [item.kind for item in catalog] == ["speech", "speech", "frame", "frame"]

    def test_carries_utterance_times_through(self, catalog) -> None:
        assert (catalog[0].start_ms, catalog[0].end_ms) == (1_000, 3_000)

    def test_gives_a_frame_a_single_instant(self, catalog) -> None:
        assert (catalog[2].start_ms, catalog[2].end_ms) == (2_000, 2_000)

    def test_remembers_which_source_each_entry_came_from(self, catalog) -> None:
        assert catalog[0].source_id == "u1"
        assert catalog[2].source_path == Path("f1.jpg")


class TestValidateRecipe:
    def test_accepts_a_well_formed_recipe(self, catalog) -> None:
        got = validate_recipe(good_recipe(), catalog, duration_ms=60_000)

        assert got.title == "Rogan Josh"
        assert len(got.steps[0].evidenceIds) == 1

    def test_rejects_a_step_citing_evidence_that_does_not_exist(self, catalog) -> None:
        raw = good_recipe()
        raw["steps"][0]["evidenceIds"] = ["e99"]

        with pytest.raises(RecipeInvalid, match="e99"):
            validate_recipe(raw, catalog, duration_ms=60_000)

    def test_rejects_a_step_that_cites_nothing(self, catalog) -> None:
        raw = good_recipe()
        raw["steps"][0]["evidenceIds"] = []

        with pytest.raises(RecipeInvalid, match="no evidence"):
            validate_recipe(raw, catalog, duration_ms=60_000)

    def test_rejects_a_recipe_with_no_steps(self, catalog) -> None:
        raw = good_recipe()
        raw["steps"] = []

        with pytest.raises(RecipeInvalid, match="no steps"):
            validate_recipe(raw, catalog, duration_ms=60_000)

    def test_rejects_a_missing_title(self, catalog) -> None:
        raw = good_recipe()
        del raw["title"]

        with pytest.raises(RecipeInvalid):
            validate_recipe(raw, catalog, duration_ms=60_000)

    def test_drops_a_visual_cue_that_no_frame_backs(self, catalog) -> None:
        """A claim about what you can see has to rest on a frame, not on the audio."""
        raw = good_recipe()
        raw["steps"][0]["visualCue"] = "The masala darkens"
        raw["steps"][0]["evidenceIds"] = ["e1"]  # speech only

        got = validate_recipe(raw, catalog, duration_ms=60_000)

        assert got.steps[0].visualCue is None

    def test_keeps_a_visual_cue_a_frame_backs(self, catalog) -> None:
        raw = good_recipe()
        raw["steps"][0]["visualCue"] = "The masala darkens"
        raw["steps"][0]["evidenceIds"] = ["e1", "e3"]

        got = validate_recipe(raw, catalog, duration_ms=60_000)

        assert got.steps[0].visualCue == "The masala darkens"

    def test_blanks_an_amount_that_comes_with_a_question(self, catalog) -> None:
        """If the recording left it unclear, the card must not state a number."""
        raw = good_recipe()
        raw["ingredients"][1]["amount"] = "1 tsp"
        raw["ingredients"][1]["question"] = "How much garam masala?"

        got = validate_recipe(raw, catalog, duration_ms=60_000)

        assert got.ingredients[1].amount is None

    def test_keeps_an_amount_the_cook_said(self, catalog) -> None:
        raw = good_recipe()
        raw["ingredients"][1]["amount"] = "1 tsp"
        raw["ingredients"][1]["amountQuote"] = "तेल गरम मसाला"

        got = validate_recipe(raw, catalog, duration_ms=60_000)

        assert got.ingredients[1].amount == "1 tsp"
        assert got.ingredients[1].question is None

    def test_keeps_an_amount_the_screen_wrote(self) -> None:
        shown = build_catalog(
            [utterance("u1", "तेल गरम मसाला", 1_000, 3_000)],
            [],
            [Observation(start_ms=1_000, end_ms=3_000, note="On screen: 2 tbsp yogurt; 250 g mutton")],
        )
        raw = good_recipe()
        raw["ingredients"][1] = {
            "name": "Yogurt",
            "amount": "2 tbsp",
            "amountQuote": "2 tbsp yogurt",
            "note": None,
        }

        got = validate_recipe(raw, shown, duration_ms=60_000)

        assert got.ingredients[1].amount == "2 tbsp"

    def test_drops_an_amount_found_in_neither_source(self, catalog) -> None:
        """A plausible number with no words behind it is still a guess: by eye."""
        raw = good_recipe()
        raw["ingredients"][1]["amount"] = "1 tsp"
        raw["ingredients"][1]["amountQuote"] = "एक चम्मच"

        got = validate_recipe(raw, catalog, duration_ms=60_000)

        assert got.ingredients[1].amount is None
        assert got.ingredients[1].question == "How much garam masala?"

    def test_reads_quantity_lines_and_skips_none(self) -> None:
        assert parse_screen_quantities("- 2 tbsp yogurt\n* 250 g mutton\n\n") == [
            "2 tbsp yogurt",
            "250 g mutton",
        ]
        assert parse_screen_quantities("NONE") == []
        assert parse_screen_quantities("none.") == []

    def test_rejects_evidence_outside_the_clip(self) -> None:
        late = build_catalog([utterance("u1", "x", 59_000, 90_000)], [])

        with pytest.raises(RecipeInvalid, match="outside the clip"):
            validate_recipe(good_recipe(), late, duration_ms=60_000)

    def test_tolerates_a_word_ending_a_hair_past_the_container_duration(self) -> None:
        """ffprobe's container duration and the extracted audio disagree by a
        few milliseconds, and the job must not die on that rounding."""
        edge = build_catalog(
            [
                utterance("u1", "तेल गरम मसाला", 58_000, 60_040),
                utterance("u2", "x", 1_000, 2_000),
            ],
            [],
        )

        got = validate_recipe(good_recipe(), edge, duration_ms=60_000)

        assert got.title == "Rogan Josh"

    def test_deduplicates_repeated_evidence_ids(self, catalog) -> None:
        raw = good_recipe()
        raw["steps"][0]["evidenceIds"] = ["e1", "e1", "e3", "e3"]

        got = validate_recipe(raw, catalog, duration_ms=60_000)

        assert got.steps[0].evidenceIds.count("e3") == 1


    def test_rejects_a_step_that_rests_on_frames_alone(self, catalog) -> None:
        """A step has to come from something the cook said, not from pictures only."""
        raw = good_recipe()
        raw["steps"][0]["evidenceIds"] = ["e3", "e4"]

        with pytest.raises(RecipeInvalid, match="no speech"):
            validate_recipe(raw, catalog, duration_ms=60_000)

    def test_replaces_a_quote_the_cook_never_said(self, catalog) -> None:
        """The model likes to paraphrase in English; the card must show real words."""
        raw = good_recipe()
        raw["steps"][0]["quote"] = "Heat the oil and add spices"
        raw["steps"][0]["evidenceIds"] = ["e1"]

        got = validate_recipe(raw, catalog, duration_ms=60_000)

        assert got.steps[0].quote == "तेल गरम मसाला"

    def test_trims_a_quote_that_runs_past_the_utterance(self, catalog) -> None:
        """The cook talks straight through; a quote can overrun the boundary.

        Keep the part that really was said rather than falling back to the
        whole utterance, which would seek seconds too early.
        """
        raw = good_recipe()
        raw["steps"][0]["quote"] = "गरम मसाला गोश को खूब"
        raw["steps"][0]["evidenceIds"] = ["e1"]

        got = validate_recipe(raw, catalog, duration_ms=60_000)

        assert got.steps[0].quote == "गरम मसाला"

    def test_keeps_a_quote_taken_from_the_cited_speech(self, catalog) -> None:
        raw = good_recipe()
        raw["steps"][0]["quote"] = "गरम मसाला"
        raw["steps"][0]["evidenceIds"] = ["e1"]

        got = validate_recipe(raw, catalog, duration_ms=60_000)

        assert got.steps[0].quote == "गरम मसाला"

    def test_renumbers_step_ids_so_the_ui_can_key_on_them(self, catalog) -> None:
        raw = good_recipe()
        raw["steps"].append(dict(raw["steps"][0], id="s1"))

        got = validate_recipe(raw, catalog, duration_ms=60_000)

        assert [s.id for s in got.steps] == ["s1", "s2"]


class TestTidyNote:
    def test_drops_the_sentence_that_says_nothing_was_cooking(self) -> None:
        got = tidy_note("At 23.9s, no cooking is visible. At 25.0s, meat is being stirred.")

        assert got == "At 25.0s, meat is being stirred."

    def test_keeps_a_single_sentence_whole(self) -> None:
        assert tidy_note("The masala has gone dark brown.") == "The masala has gone dark brown."

    def test_keeps_at_most_two_sentences(self) -> None:
        got = tidy_note("One thing. Two things. Three things. Four things.")

        assert got == "One thing. Two things."

    def test_returns_nothing_when_every_sentence_is_empty(self) -> None:
        assert tidy_note("No cooking visible.") is None

    def test_collapses_stray_whitespace(self) -> None:
        assert tidy_note("  The  oil\n shimmers. ") == "The oil shimmers."


class TestAttachingWhatTheFramesShow:
    """The model will not reliably cite the visual notes, so the server does it.

    Step times are pinned to the words of the quote and observation times come
    from the server too, so overlapping them is exact work, not a judgement.
    """

    @pytest.fixture
    def with_observation(self):
        return build_catalog(
            [
                Utterance(
                    id="u1",
                    text="तेल गरम मसाला",
                    start_ms=1_000,
                    end_ms=2_200,
                    words=(
                        Word(text="तेल", start_ms=1_000, end_ms=1_200),
                        Word(text="गरम", start_ms=1_500, end_ms=1_700),
                        Word(text="मसाला", start_ms=2_000, end_ms=2_200),
                    ),
                )
            ],
            [],
            [Observation(start_ms=1_000, end_ms=3_000, note="The masala has gone dark brown.")],
        )

    def test_sets_the_visual_cue_from_the_overlapping_observation(self, with_observation) -> None:
        raw = good_recipe()
        raw["steps"][0]["evidenceIds"] = ["e1"]

        got = _validate(raw, with_observation, duration_ms=60_000).recipe

        assert got.steps[0].visualCue == "The masala has gone dark brown."

    def test_cites_the_observation_as_evidence(self, with_observation) -> None:
        raw = good_recipe()
        raw["steps"][0]["evidenceIds"] = ["e1"]

        got = _validate(raw, with_observation, duration_ms=60_000).recipe

        assert "e2" in got.steps[0].evidenceIds

    def test_ignores_a_note_that_spans_the_whole_clip(self) -> None:
        """The overview note overlaps every step, so it describes none of them."""
        broad = build_catalog(
            [
                Utterance(
                    id="u1",
                    text="तेल गरम मसाला",
                    start_ms=1_000,
                    end_ms=2_200,
                    words=(Word(text="तेल गरम मसाला", start_ms=1_000, end_ms=2_200),),
                )
            ],
            [],
            [Observation(start_ms=0, end_ms=50_000, note="A dish is cooked and served.")],
        )
        raw = good_recipe()
        raw["steps"][0]["evidenceIds"] = ["e1"]

        got = _validate(raw, broad, duration_ms=60_000).recipe

        assert got.steps[0].visualCue is None

    def test_leaves_a_step_alone_when_no_observation_covers_it(self) -> None:
        far = build_catalog(
            [
                Utterance(
                    id="u1",
                    text="तेल गरम मसाला",
                    start_ms=1_000,
                    end_ms=2_200,
                    words=(Word(text="तेल गरम मसाला", start_ms=1_000, end_ms=2_200),),
                )
            ],
            [],
            [Observation(start_ms=40_000, end_ms=45_000, note="Rice is being served.")],
        )
        raw = good_recipe()
        raw["steps"][0]["evidenceIds"] = ["e1"]

        got = _validate(raw, far, duration_ms=60_000).recipe

        assert got.steps[0].visualCue is None

    def test_keeps_a_cue_the_model_wrote_itself(self, with_observation) -> None:
        raw = good_recipe()
        raw["steps"][0]["evidenceIds"] = ["e1"]
        raw["steps"][0]["visualCue"] = "The oil shimmers."

        got = _validate(raw, with_observation, duration_ms=60_000).recipe

        assert got.steps[0].visualCue == "The oil shimmers."


class TestPinningStepsToTheirQuote:
    def test_points_a_step_at_the_words_of_its_own_quote(self, catalog) -> None:
        """Not at the whole breath the cook said it in."""
        precise = build_catalog(
            [
                Utterance(
                    id="u1",
                    text="तेल गरम मसाला",
                    start_ms=1_000,
                    end_ms=2_200,
                    words=(
                        Word(text="तेल", start_ms=1_000, end_ms=1_200),
                        Word(text="गरम", start_ms=1_500, end_ms=1_700),
                        Word(text="मसाला", start_ms=2_000, end_ms=2_200),
                    ),
                )
            ],
            [],
        )
        raw = good_recipe()
        raw["steps"][0]["quote"] = "गरम मसाला"
        raw["steps"][0]["evidenceIds"] = ["e1"]

        result = _validate(raw, precise, duration_ms=60_000)

        pin = {e.id: e for e in result.evidence}[result.recipe.steps[0].evidenceIds[0]]
        assert (pin.startMs, pin.endMs) == (1_500, 2_200)

    def test_publishes_the_pin_in_the_evidence_catalog(self, catalog) -> None:
        result = _validate(good_recipe(), catalog, duration_ms=60_000)

        cited = result.recipe.steps[0].evidenceIds[0]
        assert cited in {e.id for e in result.evidence}

    def test_keeps_frame_citations_alongside_the_pin(self, catalog) -> None:
        raw = good_recipe()
        raw["steps"][0]["evidenceIds"] = ["e1", "e3"]

        result = _validate(raw, catalog, duration_ms=60_000)

        kinds = {e.id: e.kind for e in result.evidence}
        cited = result.recipe.steps[0].evidenceIds
        assert [kinds[c] for c in cited] == ["speech", "frame"]


class TestTemplateFields:
    """The page follows a printed-recipe template: a summary, prep/cook/servings
    and a tips box. None of those may be invented, so each is kept only when the
    cook's own words back it."""

    @pytest.fixture
    def said(self):
        return build_catalog(
            [
                utterance("u1", "तेल गरम मसाला", 1_000, 3_000),
                utterance("u2", "चालीस मिनट पकाओ पाँच लोगों के लिए", 5_000, 8_000),
                utterance("u3", "मोटे वाले चावल के साथ खाओ", 10_000, 12_000),
            ],
            [],
        )

    def raw(self, **extra) -> dict:
        base = good_recipe()
        base["steps"][0]["evidenceIds"] = ["e1"]
        base.update(extra)
        return base

    def test_keeps_a_short_summary(self, said) -> None:
        got = validate_recipe(
            self.raw(description="A slow mutton curry, red from ratanjot."), said, 60_000
        )

        assert got.description == "A slow mutton curry, red from ratanjot."

    def test_drops_an_essay_of_a_summary(self, said) -> None:
        got = validate_recipe(self.raw(description="word " * 200), said, 60_000)

        assert got.description is None

    def test_keeps_times_and_servings_the_cook_actually_said(self, said) -> None:
        got = validate_recipe(
            self.raw(
                cookMinutes=40,
                servings=5,
                timingQuote="चालीस मिनट पकाओ पाँच लोगों के लिए",
            ),
            said,
            60_000,
        )

        assert (got.cookMinutes, got.servings) == (40, 5)

    def test_drops_times_with_no_spoken_source(self, said) -> None:
        """A model asked for 'prep time' will happily supply a plausible one."""
        got = validate_recipe(self.raw(cookMinutes=40, servings=5), said, 60_000)

        assert (got.prepMinutes, got.cookMinutes, got.servings) == (None, None, None)

    def test_drops_times_whose_quote_the_cook_never_said(self, said) -> None:
        got = validate_recipe(
            self.raw(cookMinutes=40, timingQuote="forty minutes"), said, 60_000
        )

        assert got.cookMinutes is None

    @pytest.mark.parametrize("field,value", [("cookMinutes", 0), ("cookMinutes", 5000), ("servings", -2)])
    def test_drops_a_time_that_cannot_be_real(self, said, field, value) -> None:
        got = validate_recipe(
            self.raw(timingQuote="चालीस मिनट पकाओ", **{field: value}), said, 60_000
        )

        assert getattr(got, field) is None

    def test_keeps_a_tip_the_cook_spoke(self, said) -> None:
        got = validate_recipe(
            self.raw(tips=[{"text": "Serve with thick rice.", "quote": "मोटे वाले चावल के साथ"}]),
            said,
            60_000,
        )

        assert [t.text for t in got.tips] == ["Serve with thick rice."]
        assert got.tips[0].quote == "मोटे वाले चावल के साथ"

    def test_drops_a_tip_with_no_spoken_source(self, said) -> None:
        got = validate_recipe(
            self.raw(tips=[{"text": "Refrigerate for 5 days.", "quote": "refrigerate"}]),
            said,
            60_000,
        )

        assert got.tips == []

    def test_keeps_at_most_five_tips(self, said) -> None:
        tips = [{"text": f"Tip {i}", "quote": "मोटे वाले चावल के साथ"} for i in range(9)]

        got = validate_recipe(self.raw(tips=tips), said, 60_000)

        assert len(got.tips) == 5

    def test_a_recipe_without_any_of_it_is_still_valid(self, said) -> None:
        got = validate_recipe(self.raw(), said, 60_000)

        assert got.description is None and got.tips == []
