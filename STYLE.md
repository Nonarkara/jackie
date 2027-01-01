# STYLE.md — Jackie

Design decisions for this manual, and the written reasons that protect them.
House law: `DESIGN-PRINCIPLES.md` (9 Nov 2026) and `ULTIMATE-DESIGN-SYSTEM-CANON.md`.
Where this file names a choice, that choice is deliberate and must not be
"cleaned up" by a later agent. Where this file is silent, the canon wins.

## Surface type

**Document, phone-first.** A manual that is read standing up, often frightened,
sometimes in the dark. Density follows from that: reading density for the
notebook side, and the highest possible legibility for the panic surface.

## Reader and one job

A person who may be in trouble, or may be preparing for it. The one job:
**get the next useful action in front of them with the least reading.**

## Focal point, in order

1. The action on the card (the line to say, the thing to do).
2. The card title.
3. The evidence on the notebook side.

On the panic surface: the five actions, then the emergency number.

## Grid

Column grid. Spacing scale is the 4px scale (4, 8, 16, 24, 32, 48, 64).
Desktop is three columns: index-tab rail, card, notebook. Phone is one column
and the card flips. Nothing is positioned absolutely except the phone's bottom
strip and the sticky tab bar, both of which are chrome, not content.

## Colours, and the job of each

| Token | Value | Job |
|---|---|---|
| paper | `#f7f4ec` | the page, warm like a printed card |
| ink | `#0b1b3f` | text, rules, the person using the manual |
| signal | `#ffe100` | the current step and the Help now door, ink on yellow, never decoration |
| action | `#b42318` | Help now and the call numerals |
| attacker | `#8c1d2c` | the other person in the figure, named in the legend |

Two accents, two stated jobs. No third accent. No status-colour scale, because
the site states no statuses. Purple is not used anywhere.

Contrast: ink on paper 16:1, muted on paper 5.1:1, coral-ink on paper 6.4:1,
teal on paper 4.7:1, ink on coral 4.7:1. All above 4.5:1.

## Type

Sizes, all of them: 13 / 18 / 28 / 42 / 63. Five sizes.
Steps between levels that compete for attention are at least 1.5x
(18→28 is 1.56x, 28→42 is 1.5x, 42→63 is 1.5x). 13 is a caption role, never a
competing level.

**Faces:** Jost (Latin), Prompt (Thai), Noto Sans SC / JP / KR (Chinese,
Japanese, Korean). All SIL OFL, all self-hosted and subset to the characters the
site actually uses.

**Exception to "at most two families", with reason.** The canon caps a product
at two families. This manual ships in five scripts, and no single face covers
Latin, Thai, Chinese, Japanese and Korean. Five faces is the floor, not a
choice. Each individual page renders in at most two of them: its Latin face and
its own script face.

**Exception to "no bare system stack", with reason.** `sans-serif` appears only
as the last entry of every stack, as a fallback for a device that fails to load
the fonts. `tools/subset-fonts.py` fails the build if any character on the site
is not covered by a shipped face, so the fallback should never be reached.

## Named choices, protected

**Ruled lines on the notes pad.** The note area is a writing surface, so it has
ruled lines. Implemented as an SVG pattern, not a gradient. Functional, not
decorative: it is what makes the area read as paper you can write on.

**Coral block on the active tab.** One colour block per fold, as structure. The
active tab is the only element on the page that carries a full colour fill.

**Radius 0 everywhere.** No exceptions taken.

**Hairline rules, 1px, in ink.** The notebook's structure is drawn with rules,
not with containers. There are no cards-within-cards anywhere.

## Deliberately not done

**No leather, no texture, no shadow, no page curl.** The brief's reference is a
field notebook in a leather wallet. This site takes that object's *architecture*
— two facing sides, index tabs on the edge, a card slot, a ruled note area, a
pen — and draws it in flat paper and ink. A skeuomorphic leather texture would
need gradients, shadows and images that the canon bans, and it would make the
text harder to read in a hurry. If the owner wants the material look, that is a
decision to record here first.

**No infinite scroll.** Every card is a page with a number, and the strip moves
between cards one at a time. A reader can always answer "where am I in this
book".

**No bleeding.** Nothing crosses the edge of the page. No full-bleed images, no
elements running off the right edge, no horizontal scroll at 390 or 320.

**No page scroll on the panic surface.** It is designed to fit one screen at
390x844; if it does not, that is a defect.

## Chrome budget

Phone 390x844: sticky tab bar 48px, bottom strip 56px, total 104px = 12.3% of
the viewport, under the 15% cap. Desktop 1440x900: identity band 45px, tab rail
is a column rather than a band, so band chrome is 5% of the height.

## Motion

The three doors use one teaching motion: a solid figure that holds each key
pose, then snaps to the next. A faint ghost shows the pose just left. The
reader can pause it, or tap a step to jump there.
`prefers-reduced-motion` replaces the loop with three still frames. The home
page uses the same rig once, under the headline, for a figure stepping out
toward light. Nothing else on the page moves on its own.

The line to say is larger and heavier. It has no coloured bar beside it.

## Three doors

Home offers Help now, Help someone, and Learn, and nothing else competing.
Help now is one-thumb and can dim. Help someone uses Right To Be's 5Ds.
Learn is the reading path. The old card and way pages stay reachable from a
lesson, so the sourced text is not thrown away.

## Audit

`node tools/shoot.mjs` captures 390, 1024 and 1440. The builder does not sign
off on the result; a separate agent runs the Part 4 checklist against the
screenshots.

## Practice: the illustrated missions

Four missions (notice, find people, ask, call) live at `/{lang}/practice/`, linked
at the top of Learn. Each opens a card's three illustrated beats and a spoken
rehearsal.

- **Named exception.** The arcade art is full colour, with painted light and
  depth. It comes from the owner's own reference and is kept as drawn.
- **Scope.** The exception covers the pictures only. Everything around them uses
  the sign system: ink block, signal-yellow action, radius 0, no gradient, glow
  or shadow. The art never appears on Home, Help now or Help someone.
- Every Practice page keeps the Urgent help link in its top band.

## Balance plates

`/{lang}/learn/balance/` is drawn and measured by `src/figures/`. Its numbers are
filled at build time and never typed into the copy. `tools/balance-check.mjs`
runs in `npm run check`. The page is about the reader's own balance. The model
does not step or move, so the page never advises pushing anyone.
