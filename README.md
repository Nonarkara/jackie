# Jackie

A pocket manual for getting out of trouble.

This build publishes the written cards of the manual: reading a situation,
getting away, striking only to escape, situations that apply to women,
jungle survival, and care afterwards. It includes an urgent-help page and a
jurisdiction-based emergency directory in English, ไทย, 中文, 日本語, and
한국어. Cards that are still only titles stay on the home index as planned,
without links.

The notebook on each written card explains the supporting evidence and
links to its source. Emergency directory entries show the source and review
date. The Thai, Chinese, Japanese, and Korean text still awaits fluent
language review before public launch.

For Chef Jackie Liang.

---

## What is here

```
content/
  outline.json              every card in the book, titled in five languages
  site.json                 interface strings, emergency numbers
  panic.<lang>.card         the panic surface: five actions, huge type
  cards/<tab>/<slug>.<lang>.card    written cards
  pages/about.<lang>.md     original about, method, limits
  preview/                  release list and the copy rendered in this preview
research/                   the verified bibliographies (one file per domain)
src/                        styles.css, app.js, favicon, generated fonts.css
tools/                      fonts, subsetting, screenshot + measurement
assets/fonts/               the subset faces the site actually serves
assets/reference/           the two reference drawings the figure style was set from
docs/FIGURE-STYLE.md        the illustration specification
build.mjs                   the static site generator (zero dependencies)
STYLE.md                    design decisions and their reasons
dist/                       the built site (not committed)
```

## Build

```bash
npm run build     # node build.mjs           -> dist/
npm run check     # node build.mjs --check   -> fails on dead links,
                  #                            unresolved citations, empty alt
npm run fonts     # fetch + subset fonts     -> assets/fonts/, src/fonts.css
npm run shoot     # capture and measure      -> shots/*.png, shots/measure.json
npm run serve     # http://localhost:8080
```

There are no npm dependencies and there is no bundler. `build.mjs` is one file
of Node, so the site still builds in ten years.

`npm run fonts` needs Python with `fonttools` and `brotli`:

```bash
python3 -m pip install fonttools brotli
```

## How a card is written

A card is two sides. The front is what you use in the moment; the back is why
it works, what the evidence says, and what it does not support.

```
%%front
title: What precedes an attack
say: "I'm not looking for trouble. I'm going."
do:
- Watch what is being done, not who is doing it.
- Learn the order: insult, then threat, then a step closer, then hands.
- Leave while it is still a conversation.
run: The window is before the first blow, not after it.
%%back
## The finding
An attack is usually the end of a process, not the start of one … [@fein-vossekuil-1999-assassination]
%%sources
- fein-vossekuil-1999-assassination
```

`[@key]` resolves to a numbered citation and to an entry in the bibliography.
`node build.mjs --check` fails the build if a key does not resolve, so a claim
cannot ship without its source.

Demonstration videos live in `content/videos.json`. Each entry names the
cards it belongs to, the uploader, the source URL, and a caption in five
languages. The page shows a play control first. The Facebook or YouTube
player loads only after that tap, and the file itself is never copied onto
this site. A video with `resolved` false is left off the page.

To propose a card, add its title to `content/outline.json` and put the
manuscript in `content/cards/`. A card ships when its outline status is
`ready` and all five language files exist. The build derives tabs, counts,
navigation, and sources from those ready cards. `content/preview/` keeps the
earlier four-card review copy.

## The research

`research/` holds one bibliography per domain. Each file has the same shape:

- **Verified** — every entry with what was actually opened to confirm it.
- **Unverified — do not ship** — entries that could not be confirmed. The
  build never reads this section.
- **Evidence table** — the specific claims the literature supports, and its
  strength.
- **Notes** — the ten most important works, and the myths the literature does
  not support.

The rule the research was done under: an entry that cannot be confirmed is
quarantined, and a field that cannot be confirmed is omitted rather than
guessed. No invented DOIs, no invented ISBNs, no invented page numbers.

`research/emergency-numbers.md` is the same rule applied to the numbers on the
panic surface: every number printed in `content/site.json` is listed there with
the official page that states it, and a number that is not in that file does not
ship.

## The panic surface

`/{lang}/panic/` puts three urgent actions and the emergency-directory link
on the first phone screen. `/{lang}/panic/numbers/` groups the dial links by
jurisdiction. Both routes work without JavaScript. With JavaScript, the
location control asks the device for its coordinates on request.

## Design

The design law is Non's `DESIGN-PRINCIPLES.md` and
`ULTIMATE-DESIGN-SYSTEM-CANON.md`. `STYLE.md` records the choices this project
takes, with reasons, and the two places it departs from the canon (five script
faces instead of two, because five scripts need five faces; and a `sans-serif`
final fallback that the font gate should never let the browser reach).

The instrument is `tools/shoot.mjs`. It drives headless Chrome over the
DevTools Protocol, sets a real viewport with `Emulation.setDeviceMetricsOverride`
(a `--window-size` capture on macOS is a 500px layout cropped to 390 and is not
evidence about a phone), captures at 390 / 1024 / 1440, and writes the measured
numbers — horizontal overflow, tap-target sizes tested by hit-testing rather
than by bounding box, sticky chrome heights, missing alt text — to
`shots/measure.json`.

The builder does not sign off on the result. A separate agent audits the
screenshots.

## Deployment

The site is static. `npm run build` produces `dist/`. Serve the preview
on loopback for review. The planned public host is `https://jackie.nonarkara.org`.
The preview HTML carries a noindex directive.

## Licence

Code: MIT. Text and research: CC BY 4.0. Both are © 2026 Non Arkaraprasertkul
and spelled out in [`LICENSE`](LICENSE). Fonts: Jost, Prompt and Noto Sans are
SIL Open Font License, self-hosted and subset.

## This is not advice

This is information, not legal or medical advice. The law where you are decides
what you may do. The medical guidance here is first aid, not treatment.
