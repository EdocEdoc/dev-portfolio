# Vince Aaron Genodipa — Portfolio

Personal site for Vince Aaron Genodipa, a software engineer who builds AI systems
(agent orchestration, semantic search, grounded assistants, governed AI SDLC) and the
iOS, Android and web products they live in.

Live: https://edocedoc.github.io/dev-portfolio/

## Stack

Plain static site with no build step. GitHub Pages deploys it from `main` via
`.github/workflows/static.yml`.

- `index.html`: all content is in the HTML, so crawlers and AI engines can read it. Includes JSON-LD (Person, ProfilePage, ItemList, FAQPage), Open Graph and Twitter tags.
- `styles.css`: design tokens live on `:root`. See [CUSTOMIZATION.md](CUSTOMIZATION.md).
- `cosmos.css`: the dark theme for every page, plus the full-motion layout of the home page (`html.fx`).
- `js/cosmos.js`: the 3D flight behind the home page. Raw WebGL2, no libraries: a ray-traced black hole, about 150,000 particles that change shape (56,000 on small screens), three approval gates, curved product screens and a sunrise, all driven by the scroll position. It steps its resolution down on slow machines.
- `js/mind.js`: a small neural network (6,484 numbers) that starts from random weights on every visit and learns the portrait on the visitor's device, in a Web Worker. The hero portrait is its live output, not the photo. The training code is written by hand, with no library.
- `js/ask.js`: the bar at the bottom of the home page. **Ask** searches the page and quotes it word for word; it is a search engine, not a language model, and says so when the page has no answer. **Autopilot** scrolls the page. **Listen** turns the network's activity into sound. Nothing typed leaves the browser.
- `js/main.js`: dependency-free. Runs the menu and the three demos:
  - the SDLC pipeline, which stops at each gate until the visitor approves or sends it back
  - the clinical assistant replay
  - the semantic search map
- `assets/fonts/`: self-hosted Archivo and Geist Mono (both SIL Open Font License).
- `llms.txt`, `robots.txt`, `sitemap.xml`: SEO and generative-engine (GEO) discovery.
- `404.html`: GitHub Pages not-found page.

## Case studies & blog (no CMS — add by hand)

```
case-studies/index.html            listing page
case-studies/<slug>/index.html     one folder per case study
blog/index.html                    post list
blog/<slug>/index.html             one folder per post
_templates/case-study.html         copy this for a new case study
_templates/blog-post.html          copy this for a new post
```

To add a case study or post:

1. Copy the template into a new folder, e.g. `case-studies/my-project/index.html`, and replace every `TODO`. Delete the `noindex` robots tag.
2. **Case study:** add a card to `case-studies/index.html`, plus its JSON-LD `ItemList`. Optionally add it to the "All case studies" block on the home page. Then update the prev/next pager links on neighbouring pages.
3. **Blog post:** add a `.post-row` to `blog/index.html`, newest first, plus a `BlogPosting` entry in its JSON-LD.
4. Add the URL to `sitemap.xml` and `llms.txt`.

Always link folders with a trailing slash (`case-studies/my-project/`). The interactive demos (`data-chat`, `data-sdlc`, `data-vec`) work on any page that loads `js/main.js`.

## Local preview

```bash
npx http-server .   # or: python -m http.server 8000
```

Open the printed URL.

Use a local server, not a `file://` path: the browser won't let the page read the portrait's pixels from a file.

## Motion

Full motion is on by default. It is off when the visitor's system asks for reduced motion, when WebGL2 is missing, or when they press "Calm mode" in the menu (remembered in `localStorage` under `motion`). The page then becomes a normal, still document with the same content.

## Editing content

- **Products and case studies:** edit the sections in `index.html`. Keep the matching JSON-LD `ItemList` / `FAQPage` entries and `llms.txt` in sync.
- **SDLC stages:** edit the `STAGES` array in `js/main.js`.
- **Screenshots:** live in `assets/work/` as 1200–1600px WebP.
- **Custom domain:** update the canonical, `og:*`, JSON-LD, `sitemap.xml` and `robots.txt` URLs (search for `edocedoc.github.io`).

## License

MIT. See [LICENSE.txt](LICENSE.txt).
