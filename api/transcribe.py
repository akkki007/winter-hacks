"""Private S3 storage and Amazon Transcribe batch jobs.

Transcribe is the only way we learn *when* each word was said, and those times
are what every cue, frame and seek in the product hangs off.
"""

from __future__ import annotations

import json
import time
from dataclasses import dataclass
from pathlib import Path

import boto3
from botocore.config import Config
from botocore.exceptions import BotoCoreError, ClientError

from evidence import Word

# A clause ends at a danda or western sentence mark; a comma does not end one.
_SENTENCE_MARKS = {"।", "॥", ".", "?", "!"}

CONTENT_TYPES = {".mp4": "video/mp4", ".mov": "video/quicktime", ".wav": "audio/wav"}

POLL_SECONDS = 3.0
POLL_TIMEOUT_SECONDS = 300.0
PLAYBACK_URL_TTL_SECONDS = 900


class TranscriptionFailed(Exception):
    """Transcribe produced nothing we can build a recipe from."""


def parse_words(payload: dict) -> list[Word]:
    """Timed words from a Transcribe result, with clause ends marked."""
    try:
        items = payload["results"]["items"]
    except (KeyError, TypeError) as exc:
        raise TranscriptionFailed("The transcript came back in a shape we cannot read.") from exc

    words: list[Word] = []
    for item in items:
        if item.get("type") == "punctuation":
            content = (item.get("alternatives") or [{}])[0].get("content", "")
            if words and content in _SENTENCE_MARKS:
                words[-1] = Word(
                    text=words[-1].text,
                    start_ms=words[-1].start_ms,
                    end_ms=words[-1].end_ms,
                    ends_clause=True,
                )
            continue

        if item.get("type") != "pronunciation":
            continue

        try:
            start_ms = int(round(float(item["start_time"]) * 1000))
            end_ms = int(round(float(item["end_time"]) * 1000))
            text = item["alternatives"][0]["content"]
        except (KeyError, IndexError, TypeError, ValueError):
            continue  # an item without usable times cannot anchor evidence

        words.append(Word(text=text, start_ms=start_ms, end_ms=end_ms))

    if not words:
        raise TranscriptionFailed("We could not hear any speech in that video.")

    return words


@dataclass
class MediaStore:
    """Private S3 prefix plus the Transcribe job that reads from it."""

    bucket: str
    region: str

    def _s3(self):
        # Pinned to the regional endpoint and SigV4 on purpose. The default
        # global host answers a presigned GET for an ap-south-1 bucket with a
        # redirect, and the signature does not survive it, so playback 400s.
        return boto3.client(
            "s3",
            region_name=self.region,
            endpoint_url=f"https://s3.{self.region}.amazonaws.com",
            config=Config(signature_version="s3v4", s3={"addressing_style": "virtual"}),
        )

    def _transcribe(self):
        return boto3.client("transcribe", region_name=self.region)

    def upload(self, local: Path, key: str) -> str:
        # Without an explicit type S3 serves binary/octet-stream and the
        # browser downloads the clip instead of playing it.
        content_type = CONTENT_TYPES.get(local.suffix.lower(), "application/octet-stream")
        self._s3().upload_file(
            str(local), self.bucket, key, ExtraArgs={"ContentType": content_type}
        )
        return f"s3://{self.bucket}/{key}"

    def playback_url(self, key: str, ttl_seconds: int = PLAYBACK_URL_TTL_SECONDS) -> str:
        """Short-lived signed URL. The bucket blocks public access, so this is the only way in."""
        return self._s3().generate_presigned_url(
            "get_object",
            Params={"Bucket": self.bucket, "Key": key},
            ExpiresIn=ttl_seconds,
        )

    def transcribe_words(
        self,
        job_name: str,
        audio_key: str,
        output_key: str,
        language_options: tuple[str, ...] = ("hi-IN", "en-US"),
    ) -> list[Word]:
        """Run one batch job to completion and return its timed words."""
        client = self._transcribe()
        try:
            client.start_transcription_job(
                TranscriptionJobName=job_name,
                Media={"MediaFileUri": f"s3://{self.bucket}/{audio_key}"},
                OutputBucketName=self.bucket,
                OutputKey=output_key,
                IdentifyMultipleLanguages=True,
                LanguageOptions=list(language_options),
            )
        except (BotoCoreError, ClientError) as exc:
            raise TranscriptionFailed("We could not start transcription.") from exc

        deadline = time.monotonic() + POLL_TIMEOUT_SECONDS
        while True:
            try:
                job = client.get_transcription_job(TranscriptionJobName=job_name)
            except (BotoCoreError, ClientError) as exc:
                raise TranscriptionFailed("We lost track of the transcription job.") from exc

            status = job["TranscriptionJob"]["TranscriptionJobStatus"]
            if status == "COMPLETED":
                break
            if status == "FAILED":
                reason = job["TranscriptionJob"].get("FailureReason", "")
                raise TranscriptionFailed(f"Transcription failed. {reason}".strip())
            if time.monotonic() > deadline:
                raise TranscriptionFailed("Transcription took too long.")
            time.sleep(POLL_SECONDS)

        try:
            body = self._s3().get_object(Bucket=self.bucket, Key=output_key)["Body"].read()
            payload = json.loads(body.decode("utf-8"))
        except (BotoCoreError, ClientError, UnicodeDecodeError, json.JSONDecodeError) as exc:
            raise TranscriptionFailed("We could not read the finished transcript.") from exc

        return parse_words(payload)
