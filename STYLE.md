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
| paper | `#fbfaf7` | the page |
| ink | `#10182b` | text, rules |
| muted | `#5a6072` | secondary text, checked-notes |
| coral | `#e4572e` | **act now** — the active tab, the panic entry, the line to say |
| teal | `#1b7a72` | **the way out** — the run line, and nothing else |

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

Reading and urgent actions stay still. In an illustrated rehearsal the reader may start a sequence once, or advance one frame at a time. Reduced motion uses manual steps.

## Audit

`node tools/shoot.mjs` captures 390, 1024 and 1440. The builder does not sign
off on the result; a separate agent runs the Part 4 checklist against the
screenshots.

## Illustrated rehearsal cards

The practice lobby and rehearsals use the owner’s premium 3D arcade reference. Show movement at adult proportions and use expressive game-character close-ups for a glance, request or response. Carry the same cobalt jacket, gold shoulder bag and loaf-shaped bakery sign through the four scenes. Navy grounds the player controls and gold marks the action. Each practice flap tells one story in three captioned frames. The reader can step through the frames or play them once. Use manual steps for reduced motion and all three stills on paper. Keep the action and the emergency links ahead of the optional rehearsal.
