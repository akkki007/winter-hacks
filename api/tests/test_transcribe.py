import pytest

from transcribe import TranscriptionFailed, parse_words


def payload(*items: dict) -> dict:
    return {"results": {"transcripts": [{"transcript": "x"}], "items": list(items)}}


def spoken(content: str, start: str, end: str) -> dict:
    return {
        "type": "pronunciation",
        "start_time": start,
        "end_time": end,
        "alternatives": [{"content": content, "confidence": "0.99"}],
    }


def mark(content: str) -> dict:
    return {"type": "punctuation", "alternatives": [{"content": content}]}


class TestParseWords:
    def test_converts_seconds_to_milliseconds(self) -> None:
        got = parse_words(payload(spoken("तेल", "0.159", "0.4")))

        assert len(got) == 1
        assert got[0].text == "तेल"
        assert got[0].start_ms == 159
        assert got[0].end_ms == 400

    def test_marks_a_word_followed_by_a_danda_as_ending_a_clause(self) -> None:
        got = parse_words(payload(spoken("डालो", "1.0", "1.2"), mark("।")))

        assert got[0].ends_clause is True

    @pytest.mark.parametrize("punctuation", [".", "?", "!", "।"])
    def test_treats_every_sentence_mark_as_a_clause_end(self, punctuation: str) -> None:
        got = parse_words(payload(spoken("डालो", "1.0", "1.2"), mark(punctuation)))

        assert got[0].ends_clause is True

    def test_does_not_end_a_clause_on_a_comma(self) -> None:
        got = parse_words(payload(spoken("तेल", "1.0", "1.2"), mark(",")))

        assert got[0].ends_clause is False

    def test_drops_punctuation_from_the_word_list(self) -> None:
        got = parse_words(payload(spoken("तेल", "0", "0.2"), mark("।"), spoken("फिर", "1", "1.2")))

        assert [w.text for w in got] == ["तेल", "फिर"]

    def test_keeps_words_in_spoken_order(self) -> None:
        got = parse_words(
            payload(spoken("एक", "0", "0.2"), spoken("दो", "0.3", "0.5"), spoken("तीन", "0.6", "0.8"))
        )

        assert [w.text for w in got] == ["एक", "दो", "तीन"]

    def test_rejects_a_payload_with_no_results(self) -> None:
        with pytest.raises(TranscriptionFailed):
            parse_words({"status": "FAILED"})

    def test_rejects_a_transcript_with_no_speech(self) -> None:
        with pytest.raises(TranscriptionFailed, match="could not hear any speech"):
            parse_words(payload(mark("।")))

    def test_skips_an_item_missing_its_times(self) -> None:
        broken = {"type": "pronunciation", "alternatives": [{"content": "x"}]}

        got = parse_words(payload(spoken("तेल", "0", "0.2"), broken))

        assert [w.text for w in got] == ["तेल"]
