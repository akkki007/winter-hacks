# Setup

The commands below describe the planned scaffold. This starter currently contains the docs and design tokens.

## Setup for human

- Clone `akkki007/winter-hacks`. Install Node.js 22+, Python 3.12, FFmpeg/ffprobe, and AWS CLI v2.
- Sign in to your AWS sandbox with SSO or an assigned role. Choose a region where Transcribe and your Bedrock vision model are available. Verify `aws sts get-caller-identity`.
- Create a private S3 bucket in that region, block public access, and set a short lifecycle for the demo prefix. Grant the role access to that prefix, the Transcribe job, and the chosen Bedrock model. Run an image inference and a transcription with the demo credentials.
- Record a consented 30–60 second MP4. Frame the pan and hands, keep one amount intentionally unclear, and write down three timestamps for comparison. Store raw family footage outside Git.
- Once scaffolded, copy the example env files. Set `AWS_REGION`, `DEMO_BUCKET`, and `BEDROCK_MODEL_ID` in the API configuration. Use `AWS_PROFILE` if your sandbox uses a named AWS profile. Set `NEXT_PUBLIC_API_BASE_URL=http://localhost:8000` in the web configuration. Keep cloud credentials server-side.
- From `api/`, create and activate a virtual environment, install locked dependencies, and run `python -m uvicorn main:app --port 8000`. From `web/`, run `npm ci` and `npm run dev`. Open `http://localhost:3000` and try the sample before a live upload.

## Setup that can be done using AI agent

- Give each coding agent [PLAN.md](PLAN.md), a workstream, and agreed file ownership. Use one branch per workstream. Merge the shared contract before starting parallel implementation.
- Have an agent scaffold Next.js + TypeScript in `web/` and FastAPI in `api/`. Commit Python and npm dependency locks, env examples with placeholder values, and ignores for env files, clips, and generated output. Make the API load its local config and allow the web dev origin.
- Have the web agent import [design/tokens.css](design/tokens.css) once, implement the fixture first, and check mobile overflow, focus, and video seeking.
- Have the backend agents generate a small test fixture, validate responses against the shared schema, and dry-run upload and failure states. Use the human-provisioned cloud role for the real smoke test.
- Give an integration agent the three annotated timestamps. Ask it to run the ship checks and report which mode it exercised, the clip duration, and any cue or amount that needs human review.
