# Andaaz Se

Turn a family cooking video into a recipe a first-timer can follow, without
flattening the cook's judgment into numbers she never gave.

Indian home cooking is taught *andaaz se* — by estimation. "Thoda sa." "Khoob
gun karke." "Jab paani sukh gaya." None of it is a measurement, and all of it
is the recipe. Andaaz Se reads a minute of that, writes the steps down in her
own words, points each one at the second she said it, and asks her for the
amounts the recording cannot show.

## What it does

Upload a short Hindi or Hinglish MP4. The app transcribes it with word-level
times, finds the moments where an amount is given by feel or a step is gated
on something visible, looks at the frames around those moments, and writes a
recipe where every step cites its evidence.

The result is laid out like a printed recipe: title, summary and
prep/cook/servings beside a photo taken from the video, a bullet list of
ingredients, numbered preparation and a tips box. Each step also carries what
she said, what the pan looked like, and a timestamp that seeks the video there.
Prep and cook time, servings and tips appear only when she says them aloud.

Amounts she never stated are marked *by eye*. In **My version** the cook types
their own quantity beside each one and presses **Save My Details**; the
original recipe is never changed. Either version downloads as a PDF in the
same layout, with the cook's own quantities marked.

## How it is put together

| Stage | What happens |
| --- | --- |
| Ingest | ffprobe checks the clip, ffmpeg pulls mono 16 kHz audio on the video's timebase |
| Transcribe | Amazon Transcribe batch, Hindi and English, word-level times |
| Cues | Utterances split at pauses and sentence marks; hedges and visible-state gates detected |
| Look | Frames around each cue read by a vision model, three or four at a time |
| Compose | A recipe written from the transcript and those notes, then checked against a server-owned evidence catalog |

The server owns every identifier. The model cites them; it never invents one.
A step that rests on frames alone is rejected, a quote the cook never said is
replaced with words she did say, and a step is pinned to the words of its own
quote so the player lands on the right second rather than the right paragraph.

| File | What it covers |
| --- | --- |
| [PLAN.md](PLAN.md) | The 10-hour build, parallel workstreams, and demo acceptance checks |
| [setup.md](setup.md) | Running it locally, and what the cloud side needs |
| [RESEARCH.md](RESEARCH.md) | Comparable products, AWS capability checks, the audio vs. video experiment |
| [Design system](design/README.md) | Provenance and use of the [CSS tokens](design/tokens.css) |

## Status

The pipeline runs end to end against a real clip: upload to recipe in about
thirty seconds. Jobs are held in memory and a restart clears them, which is
what the hackathon demo needs and nothing more.
