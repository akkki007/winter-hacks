# Design system

ClipCook's visual language is a home kitchen in daylight: cream paper,
espresso ink, terracotta clay and the steel of a masala dabba. The landing
page at [studio.kmrnx.me](https://studio.kmrnx.me/) was a reference for
rhythm and polish only. The layout, palette, type and illustrations here are
ClipCook's own, and they are about cooking.

[tokens.css](tokens.css) is imported once in `web/app/layout.tsx`. Components
are styled in `web/app/globals.css`.

## Type

| Role | Family | Notes |
| --- | --- | --- |
| Headlines, recipe titles, section heads, step numbers | Young Serif 400 | A sturdy cookbook serif. It has no italic, so emphasis is clay colour, never slanted |
| UI and body | Instrument Sans (variable) | 550 to 650 for controls and labels |
| Her quotes | Noto Sans Devanagari 400 and 500 | Any element with `lang="hi"` switches to it |
| Kitchen ticket header | The system monospace | Only on the hero ticket, like a kitchen printer |

All three web fonts are self-hosted through Fontsource, so nothing loads from a
font CDN.

## Colour

| Token family | Use |
| --- | --- |
| `--cc-paper*`, `--cc-surface`, `--cc-line*` | Page, cards and hairlines, all warm |
| `--cc-ink`, `--cc-muted`, `--cc-faint` | Text, from primary to metadata |
| `--cc-clay*`, `--cc-ember`, `--cc-peach` | Primary actions, structure, headline emphasis, "Look for" and saved states |
| `--cc-night*` | The one dark section, a roasted brown |
| `--cc-steel*` | Quiet chrome, and the tin in the illustrations |
| `--cc-turmeric*` | Only for an amount given by eye, and the questions about it |
| `--cc-chili*` | Only for errors |

The two spice accents carry meaning and are never decorative. A reader who
learns that turmeric means "she did not say how much" can trust it everywhere.
White text on clay is 5.5:1, and muted text on paper is 6:1.

## Components

- **Buttons**: primary (clay), secondary (white with a hairline), ghost, and
  light variants for the clay and dark panels. Controls are at least 44 px
  tall, except the 38 px buttons in bars.
- **Recipe card**: ingredient rows with a "by eye" chip and the reader's own
  measure in an input-like box. Used in the hero and the "For families" mock.
- **Kitchen ticket**: a paper slip with a zig-zag tear for the step being
  spoken in the hero.
- **Pantry list**: the tools ClipCook runs on, set like a recipe's ingredient
  list with dotted leaders.
- **Method**: "How it works" is numbered like a recipe's method, with large
  serif numerals and a tiled panel for each mock-up.
- **Search**: a combobox in the recipe bar. `/` or Ctrl+K focuses it, arrow keys
  move, Enter jumps to the match and Esc clears it. Romanised Hindi and English
  kitchen words match the Devanagari in her quotes (`web/lib/search.ts`).

## Motion

Entrances rise 14 to 22 px and fade over 0.7 to 0.9 s on `--cc-ease`. Sections
reveal once as they scroll into view, and content already on screen is never
hidden first. In the hero her quote is read word by word; the ticket follows
the step, and the recipe card types the reader's measure as she speaks.
Everything stops under `prefers-reduced-motion`.

## Illustrations

There are no stock photos or clip art. The masala dabba
(`web/components/landing/Dabba.tsx`) is an SVG: a steel tin with seven katoris
of chili, haldi, jeera, dhania, salt, rai and garam masala, shaded with
gradients and grain. Seeds are placed by a seeded generator, so the server and
client render identical markup. The pan is a stack of CSS gradients
(`--cc-curry`), and the product mock-ups are built from the same components as
the app. The hero picks up `web/public/sample-photo.jpg` if it exists.
