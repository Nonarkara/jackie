# Jackie

A pocket manual for getting out of trouble.

The four-card preview covers noticing when to leave, choosing an exit,
asking for help, and making an emergency call. It includes an urgent-help
page and a jurisdiction-based emergency directory in English, ไทย, 中文,
日本語, and 한국어. The work in progress is preserved in the full outline
and manuscripts.

The notebook on each preview card explains the supporting guidance and
links to its source. Emergency directory entries show the source and review
date. The preview awaits fluent language review before public launch.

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
npm run balance   # the pose and mechanics gate (see below)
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

To propose a card, add its title to `content/outline.json` and put the
manuscript in `content/cards/`. For the preview, include the approved route
in `content/preview/cards.json` and provide complete versions in all five
languages in `content/preview/cards/`. The preview derives its tabs, counts,
navigation, and sources from that list.

## The research

`npm run balance` (`node tools/balance-check.mjs`) is the gate on the figures.
It checks that every pose in the rig is a body that could actually stand where
it is drawn — feet on the floor, nothing below it, weight inside its own base of
support — and that the three mechanics claims the manual states are true of the
solver. It also plants eight defects and fails if any of them stops being
caught, so the gate cannot quietly become decoration.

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

Two surfaces are built from it. `/<lang>/sources/` publishes the works the
manual actually cites — 61 today, almost all of them behind the body map. The
research index at `/<lang>/research/` publishes the whole verified corpus: an
index page listing the thirteen subjects and one page per subject listing its
works, 1052 distinct works in all. The build fails if the index stops covering
the corpus or a subject page stops listing its entries, so the surface cannot
quietly shrink.

A work can belong to two subjects — the same paper is evidence for both "escape"
and "threat" — so the corpus is a list of (subject, work) pairs and the distinct
works are fewer than the pairs. Eleven keys are shared today. Headline counts
count works; per-subject counts count pairs.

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
evidence about a phone), captures at 320 / 390 / 390 at 200% text / 1024 / 1440,
and writes the measured numbers — horizontal overflow, tap-target sizes tested by
hit-testing rather than by bounding box, sticky chrome heights, missing alt text
— to `shots/measure.json`. It also drives the one control that holds state: the
stepper on `/{lang}/spot/pre-attack/` is clicked through, so a movement that
starts by itself, a Next that does not move, or a Play that never stops fails
the run rather than the reader.

Three structural laws are judged as well, because a screenshot cannot show them:

- **A pinned card must fit the screen.** A sticky column taller than the
  viewport never scrolls, so its own controls and notes pad sit below the fold
  with no way to reach them. The card is pinned only while it fits; the script
  measures, and without the script the card is static, which is always safe.
- **The action must win by 1.5x.** On a card and on the panic surface the type
  step between the action and the title that names it is measured, so a title
  set at the same size as the thing to do fails the run.
- **Every index row carries a summary.** A row without one is a cell eighteen
  times wider than its content.

And one that a screenshot shows only as "it looks fine":

- **No line of text runs past 75 characters.** The instrument counts the
  characters on each *rendered* line, at every size, because `65ch` in Jost is
  not 65 characters — it is 77 to 96 — and a 13 px caption in a column sized for
  18 px prose runs just as long as body text does. This is what caught the
  bibliography between 640 and 1023 px, where a single column ran 83 to 126
  characters a line.

Each of the four was seen red on a planted defect before it was trusted.

The builder does not sign off on the result. A separate agent audits the
screenshots.

## Figures

The arcade lobby and practice cards use locally shipped 3D game artwork. The technical plates use the measured SVG rig. `src/figures/` resolves a pose on a
measured rig and lofts it into an SVG, so a plate can be traced to a
proportion and to a rule in `docs/FIGURE-STYLE.md`. Each family has a review
sheet that renders it to a PNG, because a drawing nobody has looked at is a
drawing that is wrong:

    node tools/figure-sheet.mjs      # the FIGURE-STYLE §8 test sheet
    node tools/bodymap-plates.mjs    # the twelve body-map plates
    node tools/practice-sheet.mjs    # the three rehearsal scenes
    node tools/sequence-sheet.mjs    # the frames of a movement, one panel each

`tools/figure-shot.mjs` is the camera they all use, and it is also a gate: it
fails a plate whose lettering is under 13 px at the displayed size, whose
lettering falls outside its own viewBox, or whose `url(#id)` reference resolves
to nothing. The last of those shipped three plates whose shading silently did
not paint — an unresolved paint server is not an error in SVG, the shape simply
does not draw.

A movement (`src/figures/sequence.mjs`) is a set of stills from one shared
viewBox, so the figure stays where it stands while it turns. Without the script
the frames are a strip; with it, one frame at a time and three controls. Nothing
plays by itself, and under `prefers-reduced-motion` the Play button is not
offered at all.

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
