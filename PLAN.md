# 10-hour technical plan

**Demo:** Upload one 30–60 second gajar ka halwa MP4. Open a timestamped card that shows what the carrots look like just before the milk goes in. Review one “thoda sa” gesture and resolve one amount the recording leaves unclear.

**Stack:** Next.js + TypeScript, Python 3.12 + FastAPI, FFmpeg, private S3, Amazon Transcribe batch, and one Strands Agent on a vision-capable Bedrock model. Run one API worker and hold jobs in memory for the live demo. A restart clears the live job list.

| Hours | Workstream | Implement and hand off |
| --- | --- | --- |
| 0–1 | Lead + all | Scaffold `web/` and `api/`, commit lockfiles and the shared response contract. Verify one real Transcribe and one Bedrock image request in the chosen region. Capture a consented clip and label three moments by hand. |
| 1–4 | A · Ingest | `api/main.py`: upload cap 40 MB, validate MP4 and 60 s duration with ffprobe, assign UUID, return job ID. `api/transcribe.py`: extract mono PCM WAV on the video’s timebase, put MP4 + WAV in S3, poll Transcribe and persist timestamped words in job state. Prefer `IdentifyMultipleLanguages` with `hi-IN,en-US` and try `hi-IN` if the sample is garbled. |
| 1–4 | B · Cues | `api/evidence.py` and `api/recipe.py`: group words into timed utterances, find vague phrases and transitions, sample timestamped JPEGs, then call a fresh Strands Agent per job for validated recipe JSON. Develop against a stub transcript and frame set. |
| 1–4 | C · Web | `web/app/page.tsx` and `web/components/`: upload or “Try sample,” show job progress, render the draft with linked cues, seek one video player by timestamp, and let the cook edit the answer to a clarification. Build against fixture JSON. |
| 4–6 | A + B + C | Wire the upload, job poll, preview URLs, and structured result. Exercise a real upload. Handle failed transcription, invalid model output, and expired playback. |
| 6–8 | Lead + A + B | Run the audio-only vs. audio+frames check in [RESEARCH.md](RESEARCH.md). Fix bad timestamps, missed gestures, and unsupported measurements. Store a labeled demo fixture and its shareable sample media only with explicit consent. |
| 8–10 | C + lead | Verify the flow at 390 px and desktop, including keyboard use and review. Rehearse the live flow and fallback. Freeze changes by hour 9 and reserve the final hour for demo recovery. |

## Integration contract

- `POST /jobs` accepts multipart `video` and returns HTTP 202 with `{jobId}`. Invalid files return 4xx. Run the pipeline off the request thread.
- `GET /jobs/{id}` returns `{stage, recipe?, playbackUrl?, error?}`. Stages are `uploading`, `transcribing`, `aligning`, `ready`, and `failed`. Poll every 2 seconds until terminal. Generate a fresh short-lived signed playback URL on a ready poll or explicit refresh. Serve only to the demo operator during the hackathon.
- Recipe fields are `title`, `ingredients[]` (`name`, nullable `amount`, optional `note`) and `steps[]` (`id`, `instruction`, `quote`, `evidenceIds[]`, nullable `visualCue`, nullable `question`). Return an `evidence[]` catalog with server-generated `id`, `kind` (`speech` or `frame`), `startMs`, and `endMs`. Point the player at the earliest relevant cited time for the selected cue. Keep edits in browser state for the demo.
- Sample a frame every 5 s for context plus frames around each selected phrase (roughly `−2 s, 0 s, +2 s`). Prioritize visible gestures and ingredient transitions within the model’s verified image limit. Include ordered frame IDs and times beside the matching utterances. Validate that all IDs exist, are within the clip, and match the claimed evidence kind. Leave unmeasured or ambiguous quantities blank and supply a question.
- Keep a separate, clearly labeled fixture for “Try sample,” using the same JSON contract and the matching video. Hold media in a private S3 prefix, with public access blocked and a short lifecycle rule.

## Ship checks

- A first-timer can replay the carrot readiness cue and the gesture within ±2 seconds of the human labels.
- A hidden or unclear amount prompts a question with a blank amount. The cook can enter the answer and see the revised step.
- A bad upload and a failed cloud job each show a clear retry path. The labeled sample works offline from AWS.
- Prioritize upload → evidence → review. Defer live capture, accounts, long videos, and recipe sharing.
