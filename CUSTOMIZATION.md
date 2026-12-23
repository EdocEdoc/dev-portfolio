# Customization

Everything is plain HTML, CSS and JavaScript. There is no build step.

## Colour and type

`styles.css` holds the shared layout and tokens. `cosmos.css` loads after it and turns every
page dark (`<body class="cosmos">`).

| Token | Use |
|---|---|
| `--mango` | Light, main buttons, anything waiting on a person |
| `--void` | The background of space |
| `--text`, `--muted`, `--line` | Copy and rules on dark |
| `--glass` | Panels that sit over the 3D |
| `--ink` | Text on mango |

The typeface is Archivo, self-hosted in `assets/fonts/`. Headings use its narrow width
through `font-stretch`. Geist Mono is used only for file names and commands.

## The 3D flight

Everything is in `js/cosmos.js`.

- **What appears where:** the `PLAN` list. Each row is a place on the page (`selector`, how far down that element, how far down the screen) and what the scene looks like there. The scene eases from one row to the next. The comment above `PLAN` explains every key.
- **The first screen:** `HERO`, just above `PLAN`, places the black hole beside the headline.
- **Particle shapes:** the `SHAPES` functions. Each returns one particle: position, size, colour and opacity.
- **Lines during the fall:** the `beats` in the page choreography block.
- **The dive after picking a problem:** `dive` in `js/cosmos.js`. Scrolling, touching or pressing a key stops it.
- **Product screens:** each product's `data-screen` attribute in `index.html` names its image.
- **Black hole:** the `BG` shader. `bd` is distance, `bi` tilt and `br` roll.
- **Turn it off for everyone:** delete the `cosmos.js` script tag and the small inline script above it in `index.html`.

## Ask, Autopilot and Listen

These are in `js/ask.js`. Ask reads the page itself, so new content is searchable without any extra work.

- **Which parts it reads:** `PARTS`.
- **Words visitors use that the page doesn't:** add them to `ALSO` (single words) or `SAY` (phrases).
- **How sure it must be to answer:** the `2.4` in `search`. Raise it if weak answers appear.
- **Example questions:** the short list under the search box. Check that each one gets a good answer after you edit the page.

## The six problems

Each problem has one short key: `answers`, `manual`, `slow`, `mobile`, `website`, `trust`. To add or rename one, change that key in all of these places:

- `index.html`: the hero picker (`data-pick`), the section (`id="fix-KEY"` and `data-problem`) and the radio buttons in the contact message
- `js/main.js`: `START`, the opening lines of the message
- `js/ask.js`: `FIXES`, the label on the contact button in the bar
- `js/cosmos.js`: the list of shapes in `PLAN`, one per problem in page order. `LINES` holds the three problems shown on a normal scroll

The contact message opens the visitor's own email app or copies the text. The page sends nothing itself.

## Pipeline and safety

The gates listen to the pipeline demo through `sdlc` events sent by `js/main.js`.

Keep the white-out a single slow swell. Repeated flashes can trigger seizures.

## Content

- **Home page:** edit the sections in `index.html`. Keep the JSON-LD in `<head>` and `llms.txt` in step.
- **Pipeline demo:** `STAGES` and `GATES` in `js/main.js`.
- **Search demo:** `DOCS` and `QUERIES` in `js/main.js`.
- **Years of experience:** counted from `START_YEAR` in `js/main.js`.
- **Contact form:** the iframe in `#contact`. Its height is set in `styles.css` (`.contact__form iframe`) so the form never scrolls inside its box. If the Lynkaro page gets longer, raise that number.

## Images

- Screenshots go in `assets/work/` as WebP, 1200 to 1600px wide.
- `black-hole.jpg` is a still from the 3D scene, used on the sub-pages and in calm mode.
- `og-image.jpg` is a 1200 by 630 capture of the hero. Take a new one when the headline changes.
