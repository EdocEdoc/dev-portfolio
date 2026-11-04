# Vince Aaron Genodipa — Portfolio

Personal site for Vince Aaron Genodipa, a software engineer who builds AI systems
(agent orchestration, semantic search, grounded assistants, governed AI SDLC) and the
iOS, Android and web products they live in.

Live: https://edocedoc.github.io/dev-portfolio/

## Stack

Plain static site with no build step. GitHub Pages deploys it from `main` via
`.github/workflows/static.yml`.

- `index.html`: all content is in the HTML, so crawlers and AI engines can read it. Includes JSON-LD (Person, ProfilePage, ItemList, FAQPage), Open Graph and Twitter tags.
- `styles.css`: design tokens live on `:root` (one accent: `--accent`).
- `js/main.js`: dependency-free. Handles:
  - the asset preloader
  - scroll reveals, tilt and magnetic buttons
  - the interactive case-study demos: SDLC pipeline, chat replay and vector space
- `js/scene.js`: the hero WebGL "agent swarm" (Three.js `0.160.0`, pinned via import map from jsDelivr). It falls back to a static gradient when WebGL or the CDN is unavailable.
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

## Preloader

The preloader waits for real work to finish: web fonts, every `img[data-preload]`, and
the WebGL scene's first frame (`scene:ready` event). A 9-second safety cap keeps it
from hanging. Add `data-preload` to any new image that should be ready before reveal.

## Local preview

```bash
npx http-server .   # or: python -m http.server 8000
```

Open the printed URL. ES modules don't run from `file://`.

## Editing content

- **Products and case studies:** edit the sections in `index.html`. Keep the matching JSON-LD `ItemList` / `FAQPage` entries and `llms.txt` in sync.
- **SDLC stages:** edit the `STAGES` array in `js/main.js`.
- **Screenshots:** live in `assets/work/` as 1200–1600px WebP.
- **Custom domain:** update the canonical, `og:*`, JSON-LD, `sitemap.xml` and `robots.txt` URLs (search for `edocedoc.github.io`).

## License

MIT. See [LICENSE.txt](LICENSE.txt).
