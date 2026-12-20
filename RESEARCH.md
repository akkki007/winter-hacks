# Research and MVP choice

## What similar products already do

| Product | First-party description | Implication for Andaaz Se |
| --- | --- | --- |
| ReciMe | Imports recipes from Instagram, TikTok, YouTube, screenshots, and handwritten recipe photos. [Product site](https://recime.app/) | Recipe extraction from video or family material is already familiar. Demo a private kitchen recording where what you see changes the recipe. |
| Samsung Food | Saves recipes from websites into a digital recipe box. [Product site](https://www.samsungfood.com/) | A polished recipe card is table stakes. The key interaction is replaying the exact action behind a cooking cue. |
| Mealie | Imports from URLs and lets families enter recipes manually. [Project README](https://github.com/mealie-recipes/mealie) | Give the cook a small confirmation step where footage is ambiguous. |

## What to build

1. **Connect speech to visible action.** Get batch word timestamps from Amazon Transcribe. AWS documents an English–Hindi multi-language example. Use sparse frames plus frames around vague phrases or cooking transitions to give the model evidence it can cite. [Batch inputs](https://docs.aws.amazon.com/transcribe/latest/dg/how-input.html) · [Batch language identification](https://docs.aws.amazon.com/transcribe/latest/dg/lang-id-batch.html)
2. **Keep the evidence playable.** Use server-assigned frame and utterance IDs throughout. Let the model return typed recipe steps through Strands structured output. Retrieve the source video from private S3 with a short-lived presigned URL and seek to the cited times. [Nova image understanding](https://docs.aws.amazon.com/nova/latest/userguide/modalities-image.html) · [Strands structured output](https://strandsagents.com/latest/documentation/docs/user-guide/concepts/agents/structured-output/) · [S3 presigned URLs](https://docs.aws.amazon.com/AmazonS3/latest/userguide/using-presigned-url.html)
3. **Preserve the cook’s judgment.** For “thoda sa,” show “she tips a small spoon once” if the frames support it. If the spoon size is unclear, ask “What size spoon did you use?” Keep the original quote and replay button beside the question. For the carrot cue, have the cook verify which visible change signals that it is time to add milk.

## Evidence to collect during the hackathon

Label three moments in the same clip before running it: a visible gesture, the carrot texture or color before milk, and an amount that is genuinely unclear. Run the same recipe schema with the timed transcript alone and then with the transcript plus frames. Log each result’s cited time, whether a cook confirms the cue, whether any unsupported amount appeared, and end-to-end latency. Demo the side-by-side where the frames contributed a verified cue, alongside the case that still needs a question.

The documentation confirms service capabilities. Model access, Hindi/Hinglish accuracy, image limits, and runtime on the team’s recording need the hour-one smoke test.
