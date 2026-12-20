# Setup

## Run the scaffold locally

Install Node.js 22+, Python 3.12, and uv. Open two terminals from the repository root.

```sh
cd api
cp .env.example .env
uv sync --locked
uv run --locked uvicorn main:app --port 8002
```

```sh
cd web
cp .env.example .env
npm ci
npm run dev
```

Open http://localhost:3000 and check that it shows **API connected**. FastAPI docs are at http://localhost:8002/docs. The job endpoints describe the agreed contract and currently return HTTP 501.

Update the generated web types after editing the API contract.

```sh
(cd api && uv run --locked python export_openapi.py)
(cd web && npm run generate:api && npm run typecheck)
```

Commit both generated files with schema changes.

## Setup for human

- For the cloud integration, install FFmpeg/ffprobe and AWS CLI v2. Sign in with SSO or an assigned role, and verify `aws sts get-caller-identity`.
- Choose a region that supports Transcribe and the Bedrock vision model. Create a private S3 bucket there with a short lifecycle for the demo prefix. Verify an image inference and a transcription with the demo credentials.
- Enter `AWS_REGION`, `DEMO_BUCKET`, and `BEDROCK_MODEL_ID` in `api/.env` for the cloud workstream. Use `AWS_PROFILE` if your sandbox uses a named profile.
- Record a consented 30–60 second MP4. Frame the pan and hands, keep one amount intentionally unclear, and write down three timestamps. Store raw footage outside Git.

## Setup that can be done using AI agent

- Give each coding agent [PLAN.md](PLAN.md), a workstream, and agreed file ownership. Use one branch per workstream. Merge the shared contract before starting parallel implementation.
- Use the existing Next.js scaffold in `web/` and FastAPI scaffold in `api/`. Run the local setup above and use the generated API types when building fixtures or client code.
- Have the web agent import [design/tokens.css](design/tokens.css) once, implement the fixture first, and check mobile overflow, focus, and video seeking.
- Have the backend agents generate a small test fixture, validate responses against the shared schema, and dry-run upload and failure states. Use the human-provisioned cloud role for the real smoke test.
- Give an integration agent the three annotated timestamps. Ask it to run the ship checks and report which mode it exercised, the clip duration, and any cue or amount that needs human review.
