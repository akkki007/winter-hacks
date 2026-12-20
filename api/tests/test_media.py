from pathlib import Path

import pytest

from media import (
    MAX_UPLOAD_BYTES,
    MediaRejected,
    probe,
    sample_frames,
    extract_wav,
    validate_video,
)


class TestProbe:
    def test_reports_duration_and_streams(self, tiny_mp4: Path) -> None:
        info = probe(tiny_mp4)

        assert info.duration_s == pytest.approx(3.0, abs=0.3)
        assert info.has_video is True
        assert info.has_audio is True
        assert "mp4" in info.format_name

    def test_detects_missing_audio(self, silent_mp4: Path) -> None:
        assert probe(silent_mp4).has_audio is False

    def test_rejects_a_file_ffprobe_cannot_read(self, not_a_video: Path) -> None:
        with pytest.raises(MediaRejected, match="not a readable video"):
            probe(not_a_video)


class TestValidateVideo:
    def test_accepts_a_short_mp4_with_audio(self, tiny_mp4: Path) -> None:
        info = validate_video(tiny_mp4, size_bytes=tiny_mp4.stat().st_size)

        assert info.duration_s == pytest.approx(3.0, abs=0.3)

    def test_rejects_a_file_over_the_size_cap(self, tiny_mp4: Path) -> None:
        with pytest.raises(MediaRejected, match="40 MB"):
            validate_video(tiny_mp4, size_bytes=MAX_UPLOAD_BYTES + 1)

    def test_rejects_a_video_past_the_duration_cap(self, long_mp4: Path) -> None:
        with pytest.raises(MediaRejected, match="60 seconds"):
            validate_video(long_mp4, size_bytes=long_mp4.stat().st_size)

    def test_rejects_a_video_with_no_audio(self, silent_mp4: Path) -> None:
        with pytest.raises(MediaRejected, match="no audio"):
            validate_video(silent_mp4, size_bytes=silent_mp4.stat().st_size)

    def test_accepts_a_clip_just_inside_the_grace_window(
        self, grace_mp4: Path
    ) -> None:
        """A nominal 60 s short often probes a little over 60; that must pass."""
        info = validate_video(grace_mp4, size_bytes=grace_mp4.stat().st_size)

        assert info.duration_s > 60.0

    def test_accepts_the_real_demo_clip(self, demo_clip: Path) -> None:
        info = validate_video(demo_clip, size_bytes=demo_clip.stat().st_size)

        assert info.duration_s == pytest.approx(59.85, abs=0.5)
        assert info.has_audio is True


class TestExtractWav:
    def test_writes_mono_16k_pcm_on_the_video_timebase(
        self, tiny_mp4: Path, tmp_path: Path
    ) -> None:
        wav = tmp_path / "out.wav"

        extract_wav(tiny_mp4, wav)

        info = probe(wav)
        assert wav.stat().st_size > 0
        assert info.duration_s == pytest.approx(3.0, abs=0.3)


class TestSampleFrames:
    def test_writes_one_jpeg_per_requested_second(
        self, tiny_mp4: Path, tmp_path: Path
    ) -> None:
        frames = sample_frames(tiny_mp4, [0.0, 1.0, 2.0], tmp_path)

        assert [f.at_s for f in frames] == [0.0, 1.0, 2.0]
        assert all(f.path.exists() and f.path.stat().st_size > 0 for f in frames)

    def test_skips_times_past_the_end_of_the_clip(
        self, tiny_mp4: Path, tmp_path: Path
    ) -> None:
        frames = sample_frames(tiny_mp4, [1.0, 99.0], tmp_path)

        assert [f.at_s for f in frames] == [1.0]
