# Setup

## Run it locally

Install Node.js 22+, Python 3.12, uv, and FFmpeg (both `ffmpeg` and `ffprobe`
on PATH). Open two terminals from the repository root.

```sh
cd api
cp .env.example .env     # then fill in DEMO_BUCKET
uv sync --locked
uv run --locked uvicorn main:app --port 8002
```

```sh
cd web
cp .env.example .env.local
npm ci
npm run dev
```

Open http://localhost:3000. FastAPI docs are at http://localhost:8002/docs.

**Try the sample** works with no AWS at all: it reads
`web/fixtures/sample.json`, a recipe captured from a real run. For the replay
buttons and the hero photo to work, drop the matching clip at
`web/public/sample.mp4` and a still from it at `web/public/sample-photo.jpg`
(`ffmpeg -ss 20 -i clip.mp4 -frames:v 1 -q:v 2 sample-photo.jpg`). Both are
derived from the clip and gitignored, so neither is in the repository. The
summary, tips and photo fields in that fixture were added by hand from the
transcript rather than captured from a run.

## What the cloud side needs

- AWS credentials with Transcribe, S3 and Bedrock access:
  `aws sts get-caller-identity`.
- A private S3 bucket in your region with all four public-access blocks on and
  a short lifecycle rule on the demo prefix. The pipeline writes everything
  under `jobs/`, so that is the prefix to expire. On the bucket used here it is
  set to 7 days:

  ```sh
  aws s3api put-bucket-lifecycle-configuration --bucket "$DEMO_BUCKET" \
    --lifecycle-configuration '{"Rules":[{"ID":"expire-demo-jobs-after-7-days","Status":"Enabled","Filter":{"Prefix":"jobs/"},"Expiration":{"Days":7},"AbortIncompleteMultipartUpload":{"DaysAfterInitiation":1}}]}'
  ```
- **Bedrock model access is granted per account in the console, and an IAM
  policy does not substitute for it.** On the account used here every
  Anthropic and OpenAI profile returned `AccessDenied` despite
  `AdministratorAccess`, while the Amazon Nova profiles worked. Check before
  the build, not during it:

  ```sh
  aws bedrock-runtime converse --region "$AWS_REGION" \
    --model-id apac.amazon.nova-pro-v1:0 \
    --messages '[{"role":"user","content":[{"text":"Say OK"}]}]' \
    --inference-config maxTokens=20
  ```

  Most models need an inference profile id (`apac.`, `in.`, `global.`) rather
  than the bare model id. List them with
  `aws bedrock list-inference-profiles --region "$AWS_REGION"`.
- Fill in `AWS_REGION`, `DEMO_BUCKET` and `BEDROCK_MODEL_ID` in `api/.env`.
  Use `AWS_PROFILE` if your sandbox uses a named profile.

## Tests

```sh
cd api && uv run --locked pytest
cd web && npm run typecheck && npm run build
```

Tests generate their own synthetic media with FFmpeg, so the suite runs
without any clip present and without touching AWS. The one test that uses the
real demo clip skips when it is absent.

## After changing the API contract

```sh
(cd api && uv run --locked python export_openapi.py)
(cd web && npm run generate:api && npm run typecheck)
```

Commit both generated files with the schema change.

## Recording your own clip

Thirty to sixty seconds, MP4, with the cook's voice on it. Frame the pan and
the hands. Leave at least one amount genuinely unstated — that is the case the
product exists for. Keep raw footage out of Git, and only share a clip you
have the subject's consent to share.
