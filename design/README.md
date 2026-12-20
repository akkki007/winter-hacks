# Design system

Extracted from the reference landing page at commit `3b456fb73a2c8e2f4595976d9a63c09c50d944b8` in `akkki007/best-design-works`. The reference repository requires access.

| Source | What was extracted |
| --- | --- |
| `app/layout.tsx`, `app/globals.css` | Inter for UI text with optical sizing, Figtree 600/700 for the brand, and the body font stack |
| `app/page.module.css` | Color palette, role-specific type, spacing, responsive card geometry, exact gradient layers, shadows, control states, and focus values |

[Import tokens.css](tokens.css) once in the root layout or global CSS. Load Inter with the `opsz` axis and expose it as `--font-inter`. Load Figtree as `--font-brand`. Both use `display: swap` in the reference. Add a Devanagari-capable fallback for original Hindi quotes when the Latin subset cannot render them.

| UI element | Token family and usage |
| --- | --- |
| Main app | Canvas, surface, ink, line, card radius and shadow. The source card is 600 px wide with a 70.6 px gutter. At the source breakpoint of 640 px, it uses a 24 px gutter and 16 px radius. |
| Welcome panel | Hero gradient and headline roles. Use an original Andaaz Se composition with the upload action and sample link available together. |
| Evidence cards | Cue-card radius/shadow, body text, and the caption scale for secondary metadata. Put the action and replay control next to the quote. |
| Controls | Source button families include the blue face/edge/lip, sheen, active shadow, motion, and a 2 px focus ring. Preserve these primitives in the app’s own controls. |

The CSS preserves the reference values. For the cooking flow, give tappable controls at least a 44 px hit area, use dark ink on the lighter blue where needed for text contrast, and check contrast on gradients and muted text. Use those as application styles without changing the reference tokens.
