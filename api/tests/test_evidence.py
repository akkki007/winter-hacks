"""Cue detection is calibrated against the real Rogan Josh transcript, but the
fixtures here are synthetic: short Hindi phrases that carry the same patterns,
so the suite neither ships someone else's speech nor needs the clip."""

from evidence import (
    MAX_MODEL_IMAGES,
    Word,
    find_cues,
    group_utterances,
    plan_frame_times,
)


def words(*pairs: tuple[str, int]) -> list[Word]:
    """(text, start_ms) pairs, each word 200 ms long."""
    return [Word(text=t, start_ms=s, end_ms=s + 200) for t, s in pairs]


class TestGroupUtterances:
    def test_splits_on_a_pause(self) -> None:
        got = group_utterances(words(("तेल", 0), ("गरम", 200), ("दही", 2000)), gap_ms=600)

        assert [u.text for u in got] == ["तेल गरम", "दही"]

    def test_keeps_words_inside_the_gap_together(self) -> None:
        got = group_utterances(words(("तेल", 0), ("गरम", 300), ("मसाला", 600)), gap_ms=600)

        assert len(got) == 1
        assert got[0].start_ms == 0
        assert got[0].end_ms == 800

    def test_assigns_stable_sequential_ids(self) -> None:
        got = group_utterances(words(("एक", 0), ("दो", 2000)), gap_ms=600)

        assert [u.id for u in got] == ["u1", "u2"]

    def test_splits_an_utterance_that_runs_too_long(self) -> None:
        long_run = words(*[(f"w{i}", i * 300) for i in range(60)])

        got = group_utterances(long_run, gap_ms=600, max_ms=12_000)

        assert len(got) > 1
        assert all(u.end_ms - u.start_ms <= 12_000 for u in got)

    def test_returns_nothing_for_no_words(self) -> None:
        assert group_utterances([], gap_ms=600) == []

    def test_breaks_after_a_word_that_ends_a_clause(self) -> None:
        """Transcribe marks sentence ends; a quote that stops there reads properly."""
        spoken = [
            Word(text="तेल", start_ms=0, end_ms=200, ends_clause=False),
            Word(text="डालो", start_ms=200, end_ms=400, ends_clause=True),
            Word(text="फिर", start_ms=400, end_ms=600, ends_clause=False),
        ]

        got = group_utterances(spoken, gap_ms=600)

        assert [u.text for u in got] == ["तेल डालो", "फिर"]


class TestFindCues:
    def test_flags_a_hedged_amount(self) -> None:
        utterances = group_utterances(words(("थोड़ा", 0), ("सा", 200), ("नमक", 400)))

        cues = find_cues(utterances)

        assert [c.kind for c in cues] == ["vague_amount"]
        assert cues[0].phrase == "थोड़ा सा"
        assert cues[0].at_ms == 0

    def test_flags_a_visible_state_transition(self) -> None:
        utterances = group_utterances(words(("जब", 0), ("पानी", 200), ("सुख", 400), ("गया", 600)))

        cues = find_cues(utterances)

        assert [c.kind for c in cues] == ["transition"]
        assert "सुख" in cues[0].phrase

    def test_flags_a_colour_change(self) -> None:
        utterances = group_utterances(words(("लाल", 0), ("रंग", 200), ("आएगा", 400)))

        assert [c.kind for c in find_cues(utterances)] == ["transition"]

    def test_flags_a_by_feel_technique(self) -> None:
        utterances = group_utterances(words(("खूब", 0), ("गुन", 200), ("करके", 400)))

        assert [c.kind for c in find_cues(utterances)] == ["vague_amount"]

    def test_flags_romanised_hinglish_too(self) -> None:
        utterances = group_utterances(words(("add", 0), ("thoda", 200), ("sa", 400), ("oil", 600)))

        assert [c.kind for c in find_cues(utterances)] == ["vague_amount"]

    def test_ignores_plain_narration(self) -> None:
        utterances = group_utterances(words(("कश्मीर", 0), ("बहुत", 200), ("सुंदर", 400)))

        assert find_cues(utterances) == []

    def test_reports_the_utterance_each_cue_came_from(self) -> None:
        utterances = group_utterances(
            words(("कश्मीर", 0), ("सुंदर", 200), ("थोड़ा", 3000), ("सा", 3200))
        )

        cues = find_cues(utterances)

        assert [c.utterance_id for c in cues] == ["u2"]

    def test_records_one_cue_per_phrase_in_order(self) -> None:
        utterances = group_utterances(
            words(("थोड़ा", 0), ("सा", 200), ("दही", 3000), ("जब", 6000), ("सुख", 6200), ("गया", 6400))
        )

        cues = find_cues(utterances)

        assert [c.kind for c in cues] == ["vague_amount", "transition"]
        assert [c.at_ms for c in cues] == [0, 6000]


class TestPlanFrameTimes:
    def test_samples_every_five_seconds_for_context(self) -> None:
        times = plan_frame_times(duration_s=20.0, cue_times_ms=[], every_s=5.0)

        assert times == [0.0, 5.0, 10.0, 15.0]

    def test_brackets_each_cue(self) -> None:
        times = plan_frame_times(duration_s=30.0, cue_times_ms=[10_000], every_s=100.0)

        assert 8.0 in times and 10.0 in times and 12.0 in times

    def test_never_leaves_the_clip(self) -> None:
        times = plan_frame_times(duration_s=5.0, cue_times_ms=[1_000, 4_500], every_s=100.0)

        assert all(0.0 <= t < 5.0 for t in times)

    def test_deduplicates_and_sorts(self) -> None:
        times = plan_frame_times(duration_s=30.0, cue_times_ms=[5_000], every_s=5.0)

        assert times == sorted(times)
        assert len(times) == len(set(times))

    def test_stays_within_the_model_image_limit(self) -> None:
        many = [i * 1_000 for i in range(50)]

        times = plan_frame_times(duration_s=60.0, cue_times_ms=many, every_s=5.0)

        assert len(times) <= MAX_MODEL_IMAGES

    def test_keeps_cue_frames_when_it_has_to_drop_some(self) -> None:
        """Context frames are the ones that go; the cue is the evidence."""
        times = plan_frame_times(duration_s=60.0, cue_times_ms=[30_000], every_s=0.5)

        assert 30.0 in times
