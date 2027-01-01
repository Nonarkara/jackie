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

## Panels — the page is drawn as a manga page

**Direction, 27 Dec 2026, from the owner:** "use tight, balanced, bento style
inspired by Japanese manga." This replaces the earlier choice that the
notebook's structure is drawn with rules and not with containers.

A page is a set of **panels of unequal size standing on the page's own white**,
each sized to what is in it — the bento rule, drawn the way a printed manga page
is drawn. Three rules hold the system together:

1. **A panel is a sheet of paper with its own 2px ink edge.** The gutter between
   two panels is 8px of page white. There is no strip of ink anywhere on the
   page: an ink ground forced every panel to fill its strip or show the ink
   beside it as a black rectangle, and a short line in a wide column then left
   air *inside* the panel — 622px of balloon for a 288px line on the spot card,
   which the bento law calls a `HOLE-W`. A panel that sizes to its content cannot
   have that hole: the box is the content, and the paper beside it is the page's
   margin rather than a box with nothing in it.
2. **A panel takes no outer margin.** Its spacing is the strip's gutter. A margin
   left on a panel makes the gutter uneven, and the component rules that set
   those margins are older than the panel system, so each one that survives is
   named and removed rather than left to be discovered.
3. **A strip inside a strip is a container, not a panel.** `body.is-map .map-grid`,
   `body.is-sources .page-body`, `.directory .ecountries` and `.index .tabrows`
   hold panels and carry no edge and no padding of their own.

The mechanism is one declaration: `justify-items: start` on every strip. A grid
item sized that way is `min(max-content, available)` — a paragraph longer than
the column fills the column and wraps there, and a short line stops where its
words stop.

**A strip's own heading row takes the strip's width.** `.index-head` and the
page heads are rows *of* the strip, not panels that happen to sit in it, so they
stretch and their parts sit at the two ends. The air between the heading and its
link is the gap; the same air inside a content panel would be a hole.

**Two weights, and only two.** 2px is a panel edge or a page band (the identity
band, the tab strip, the pager). 1px is a rule *inside* a compartment (a list
separator, a citation rule, a caption rule). A third weight is how a page starts
to look drawn by several hands. The teal "way out" bar on the run line, the map
note and the panic run line is 2px like everything else; it used to be 4px and
that was the third weight.

**A band that touches a framed strip takes no rule of its own.** The strip's
frame is the line, and two 2px lines in contact are a 4px band. So the foot and
the language row carry no top rule, and the identity band carries its rule only
on a card page, where it is the top line of the tab strip and of the rail.

**A band above a framed strip keeps a paper gutter.** On a phone the tab strip
sits directly over the card, and once the page is taller than the screen the
card's auto margins collapse and the strip's bottom rule lands on the panel's top
frame — solid ink from y 94 to 98 at 390x844. A band that touches a strip takes
no rule; a band that sits *above* a strip keeps its own and gets 8px of paper.

**A reserved cell is a hole even when it is invisible.** The pager is
`1fr auto 1fr` so the middle control stays centred, and on the last card the
right-hand cell held an invisible placeholder: 157–173px of a 390px strip with
nothing in it. The cell now holds the way back to the manual.

**A table is read, not scanned across.** The emergency numbers are capped at 30rem:
at 52rem the head compartment was 828px for a 258px title, every country row
carried a 490px gap between a number and its source, and the foot was 2.1–2.5
times its content.

**A panel is as wide as its content; the text inside it is capped at the measure.**
This is the reverse of the ink-ground rule it replaced, where a compartment had
to fill its strip and only its text was capped. It has a cost, and the cost is
named here: **panels in one column no longer share a right edge.** On the numbers
page the head panel is 294px, the chips 416px, Thailand 345px and Japan 377px,
because each is as wide as its own longest line. That raggedness is the manga
panel grid, not a mistake, but it is the thing to look at when judging the page.

**And the hug has a hard limit: it sizes to the *unwrapped* line, not to the
block the text actually sets.** `min(max-content, available)` takes the paragraph's
max-content — one unbroken line — and clamps it to the column. Where the text
wraps, the panel is as wide as the column and the block inside it may be much
narrower. That is invisible in English, Thai, Chinese and Japanese, where a line
fills the measure. It is not invisible in Korean: Hangul words are long, so at
390 the balloon's sentence breaks after "저는 이제" and the block is 205.8px wide
in a 358px panel — a 134×161 empty rectangle, 37.5% of the box, and 42.3% at
1024. The panel cannot hug that, because max-content (385.6px) is wider than the
column. The two ways out both cost something real: break Hangul words mid-syllable
so the lines fill, or shrink the action type — which the focal-step guard forbids,
because the action must be at least 1.5× the 28px title that names it. This is
recorded as a known limit, not as a fixed defect.

**A container-query container cannot hug.** `container-type: inline-size` gives
the box no intrinsic inline size at all, so a start-aligned grid item sizes it to
fit-content — which is zero. Measured on the built sources page: `.page-body` was
0px wide and the first bibliography panel came out 58px, one letter to a line.
A container has to take its column; the panels inside it hug.

**Under max-content sizing an `fr` track inflates past its content.** The track's
contribution is its item's max-content divided by its flex factor and scaled by
the total, so on the home page `5fr 7fr` made the index track 673px for 556px of
panels and left 117px of white inside it — the block was centred and the panels
still were not. Where one column should be exactly as wide as its content, write
`auto`, and let the `fr` column take what is left.

**A strip carries the page margin on a phone.** Every other surface insets its
panels 16px; the card strip lost that in the rebuild and its panels sat at x=0,
width 390, with the 2px frame flush to the screen. `.card, .notes` carry
`padding: 8px 16px` below 1024 and nothing above it, where the spread's own
margin does the job. The prose and checklist pages are panels themselves, so they
take `margin-inline: 16px` for the same reason.

**A panel's last child carries no bottom margin.** A paragraph's 16px left 16px
of dead air inside the box: the numbers head was 294.6×120.1 for 258.6×71.2 of ink.

**A band under a strip keeps a gutter even when the strip is centred.** The panic
page centres its body with auto margins, and once the page is taller than the
screen those margins collapse and the last panel's 2px bottom edge lands on the
foot's 2px top rule — a 4px band, measured at 390 with 200% text in all five
languages. The foot takes `margin-top: 8px`.

**A two-column row becomes one column before the label eats the row.** The index
rows were `minmax(5ch, 9ch) minmax(0, 1fr)`; at 200% text on a 390px phone the
label track alone was 194px, leaving 112px for the summary — words broke
mid-word, rows grew to 345–602px, and each row panel carried a 228×412 empty
rectangle, 45% of the box. Below 640px the row stacks and the summary takes the
whole width.

**A print rule must outrank the rule it is undoing.** `.ident a { display:
inline-flex }` is (0,1,1) and a bare `.ident-help` is (0,1,0), so the print rule
lost and the urgent-help link printed on every surface; the desktop language
switch was never in the print list at all. The print block now uses the band's own
selector. The earlier print check probed the pager, the tabs, the pad and the
location box and called the surface clean without ever looking at the header.

**A narrow figure goes beside its words — where the column has room for both.**
A standing figure is 142px wide and the card column is 622; centred, the drawing
filled 15% of its own compartment. So the stepper puts its caption beside the
frame at the frame's mid-height, the way a manga caption balloon sits.

The rehearsal is the exception, and it is stacked. It used to put its question
beside the scene on a container query at 560px, but the panel it lives in is
capped at the prose measure — `.do-list` is `max-width: 48ch`, which is 518px at
18px — so the compartment could never reach 560 and the branch was dead. Worse,
the containment that made the query possible gave the flap no intrinsic width at
all, so a card whose `.do` held a rehearsal and no list would have sized its
panel to nothing. Stacked, the question gets the whole measure: two lines instead
of seven, and nothing that can collapse.

**Two blocks, not three, in a figure's grid.** The rehearsal's scene and question
are one block and the sample answer is another under it. When the answer was a
third grid item its own width grew the first track and squeezed the question —
a grid item sizes the tracks it spans. The stepper's controls moved under the
caption for the same reason: spanning the whole row, they left the right-hand
column empty from the caption down to the buttons, 444 by 216.

**A row of chips is a wrapped row of content-width chips.** Seven jurisdictions
in a four-column grid left the fourth cell of the second row reserved and empty,
and every chip was 193px wide for a 26px label. Flex-wrap reserves nothing.

**The balloon is the signature.** The line you say sits in a rectangular balloon
with a tail — the manga form for a spoken line — and that balloon is the one
colour block on the fold. A rectangular balloon also respects radius 0.

**The figure is not framed.** `docs/FIGURE-STYLE.md` requires a paper-white
ground with no scenery, no vignette and no screentone behind a figure, and a
framed narrow figure in a wide compartment leaves an empty rectangle over a third
of the box. The figure stands on the compartment's own paper; the compartments
frame the text groups.

**A page that is one idea is one panel.** The about page and the checklist are a
single framed compartment, capped at the measure and centred, so the paper either
side of them is the page's margin and not a hole inside a panel.

**A pinned compartment is a hole.** The card pins while it fits the screen, and
the cover on the home page does not pin at all: a compartment that has moved away
from its own place leaves the strip's ink showing where it used to be.

## Colours, and the job of each

| Token | Value | Job |
|---|---|---|
| paper | `#fbfaf7` | the page |
| ink | `#10182b` | text, rules |
| muted | `#5a6072` | secondary text, checked-notes |
| coral | `#e4572e` | **act now** — the line to say, the panic entry, the home entry. Never navigation |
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

**Measure.** Prose is capped at 48ch, not 65ch. `ch` is the width of Jost's
zero, which is 0.6em, so a 65ch column renders 77–96 characters a line — past
the 45–75 a reader can follow. Measured over the built site, 48ch lands at 68
characters at 13px and 73 at 18px. The cap is written in `ch` of the Latin face
so Thai, Chinese, Japanese and Korean get the same physical width rather than
the same character count.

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

**Coral block, one per fold, as structure.** On a card it is the balloon — the
line to say. On the panic surface it is the emergency-numbers action. On the home
page it is the entry into the manual. Never navigation: the active tab is ink.

**Radius 0 everywhere.** No exceptions taken.

**The active tab is ink, not coral.** Coral's one job is "act now" and a tab that
says "you are here" is not that; a coral tab beside the coral balloon also put
two colour blocks on one fold.

**Rules inside a panel, 1px, in ink.** Lists, citation blocks and captions
are separated by hairlines, never by a container of their own. There are no
cards-within-cards anywhere: a strip's children are panels, and a panel's
children are text.

## States, and paper

**A control answers the pointer.** Every live control inverts to ink on paper —
tabs, pager cells, stepper buttons, chips, the panic action, the location button
— and a text link thickens its rule. No third tone, no transition: the page has
two colours and no motion.

**Paper has no pager.** In print the fixed strip, the tab strip, the language
row, the notes pad's Clear button and the panic page's location control are all
removed, and the card stops being sticky. What prints is the card, its evidence
and a box to write in. The checklist page was already print-first and is
unchanged.

## Ruled by the owner — 27 Dec 2026

Four rulings came back from the questionnaire of that date. They are decisions,
not preferences, and a later agent must not quietly undo them.

1. **Panels hug their content.** The second of the three ways out of the wide
   compartment problem: panels carry their own 2px edges on white paper and size
   to their text. This is the manga panel grid rather than the bento grid, and it
   was a rebuild of the panel system rather than a tweak. The measurements that
   raised it are in `shots/measure.json`; the independent review is in
   `/tmp/jackie-review3/`.
2. **Keep the scalp plate's ring on the hair.** The crown is where the scalp is;
   the caption carries the precision.
3. **The research surface is an index only.** A page per domain listing the
   works. The corpus stays in the repository.
4. **Hold the commit** until the panel question was settled. It is settled; the
   rebuild still has to pass the audit and an independent review before any
   commit is proposed.

## Added 30 Dec 2026 — the research index, and three laws the hug needed

**The research index exists.** Ruling 3 above is built: `/{lang}/research/` lists
the thirteen subjects and `/{lang}/research/{subject}/` lists the works, in all
five languages. The site went from 56 pages to 126.

**A work is not a (subject, work) pair.** Eleven works are cited under two
subjects each — the same paper is evidence for both "escape" and "threat" — so
the corpus is 1111 pairs and 1052 distinct works. Every headline count counts
works; every per-subject count counts pairs. `UNIQUE_WORKS` in `build.mjs` is
the only place the distinction is made, and the check fails if the index stops
covering the corpus or a subject page stops listing its entries.

**A page that draws no rail must not reserve the rail's column.** About, Prepare
and Sources reserved `var(--rail)` and rendered no `.tabs`, so their content sat
in column 2: `main` measured 527–1113 on About and 581–1059 on Prepare, centred
at 820px on a 1440px window whose own centre is 720. A column reserved for a
thing that is not there is a hole the reader sees. `tools/shoot.mjs` now fails
any rail-less page whose `main` is more than 8px off the window's centre.

**A stack of three or more panels of the same kind shares a width.** The seven
jurisdiction panels measured 345, 378, 378, 313, 400, 400 and 416px from the
same left edge — seven right edges, which reads as boxes sized by their text
rather than as a drawn grid. The strip sizes itself to its widest panel and every
panel fills it. The guard counts only framed children, so a flex row of links —
which legitimately differ — is not a stack.

**A wrapped row reserves no cell; a grid does.** `.jump` was a three-column grid
sized for exactly three domains, so a fourth cited domain would have put one chip
alone beside two reserved empty cells, and the subject pages already put one chip
in a three-column grid. It is a wrapped flex row now, like `.directory .jump`.
The seven jurisdiction chips wrap 5 + 2 and that is not a defect: nothing is
reserved, so nothing is empty.

**A figure belongs beside its subject, not at a far edge.** Right-aligned across
a 770px row, a count left 500px of air between itself and its label. The research
index puts the count beside the label and lets the list hug.

**A tick belongs to the sentence it ticks.** On the prep sheet the checkbox was a
grid column of its own, centred down a row that is label-then-writing-line, so it
sat between the previous field's line and its own label. It is on the label's
line now, and the 44px target is optically aligned to the writing line's left
edge.

**Superscript signs have no glyph in any shipped face.** Publishing the corpus
put `p = 7.5 × 10⁻⁸` on the site and the font gate failed on U+207B. The run is
written as a real `<sup>` over base characters in `supHtml`, so the typography
survives and no glyph falls back to a system font. Only runs carrying a sign are
touched — plain ² and ³ already render.

**The About page states the book's scope.** Six sections, 106 cards, four
written. A reader could not otherwise tell whether the four cards were the whole
book or the first chapter.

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

`node tools/shoot.mjs` captures 320, 390, 390 at 200% text, 1024 and 1440. As
well as geometry it fails on three structural laws a screenshot cannot show: a
pinned card taller than the viewport (its own controls and notes pad become
unreachable), a focal step under 1.5x between the action and the title that
names it, and an index row with no summary. The builder does not sign off on the
result; a separate agent runs the Part 4 checklist against the screenshots.

## Illustrated rehearsal cards

The practice lobby and rehearsals use the owner’s premium 3D arcade reference. Show movement at adult proportions and use expressive game-character close-ups for a glance, request or response. Carry the same cobalt jacket, gold shoulder bag and loaf-shaped bakery sign through the four scenes. Navy grounds the player controls and gold marks the action. Each practice flap tells one story in three captioned frames. The reader can step through the frames or play them once. Use manual steps for reduced motion and all three stills on paper. Keep the action and the emergency links ahead of the optional rehearsal.

## Added 1 Jan 2027 — the mechanics section, and what the balance solver found

The section at `/{lang}/mechanics/` teaches five things about balance. Every
number on it is computed by `src/figures/balance.mjs` at build time and filled
into `content/mechanics.json`, so a figure in the words cannot disagree with the
drawing beside it. A placeholder with no matching number fails the build.

**A pose is not a drawing, it is a claim about a body.** The rig used to build
limb directions in the trunk's frame, so a trunk leaning 18° forward turned a
leg swung 22° back into one swung 40° back, and because `solve` pins the pelvis
the foot left the floor. `tools/balance-check.mjs` found eight of the thirteen
poses physically impossible: `stride` drew its trailing heel 34.7 cm in the air,
and `strike` and `escalate` drew figures whose weight was outside their own base
of support. Legs are now built in the world frame, `solvePlanted` puts the
declared feet on the floor by bending the lower knee, and the gate refuses any
pose that cannot stand. **A figure that could not stand is a defect, not a
style.**

**A guard is only a guard once it has been seen red.** `tools/balance-check.mjs`
plants eight defects — a segment table that no longer sums to one, a figure
drawn into the floor, a body leaning past its feet, a floating figure, a push at
floor level, a broken table — and fails if any of them stops being caught.

**The floor has to be seen to be read.** The rig projected orthographically, so
the base of support collapsed to a line and could not be drawn as an area at
all. `project()` takes an optional `pitch`; only the mechanics plates use it, so
no earlier plate changed.

**The lever is arithmetic, and the rule people draw from it is not.** A push at
the shoulder needs less force to tip a rigid body than the same push at the hip,
and the gate checks that the ratio of the two forces is the inverse ratio of the
two heights. That is statics. It is **not** a rule that a high push beats a low
one: the one experiment that compared the two directly found a pelvis push
produced the larger response, and a shoulder pull left people more stable. The
plate shows the mechanics and the page says so in a ruled note. **A manual that
teaches a rule the evidence does not support is worse than one that teaches
less.**

**Say what the model cannot do.** The body is rigid and does not step; the
woman is computed with a table that is not split by sex; the head's centre of
mass uses the head's geometric centre because the published value's segment
definition does not match the rig. All three are in `LIMITS`, and the page says
in plain words that a push buys a step, not a fall.

## Added 1 Jan 2027 — what the independent review found, and what it cost

The mechanics section was built, then handed to a reviewer who had not built
it. The verdict was **no**, and it was right. The physics held and the gate
bit, but the page stated things its own cited sources contradicted, one plate
drew nothing, and two of the five languages had errors in them. Every finding
below was fixed rather than argued with.

**A standing body is not a plumb line.** The rig stacked the leg vertically, so
the weight sat 0.3 cm in front of the ankles. Winter, Patla, Prince, Ishac &
Gielo-Perczak (1998) measured people standing with the centre of mass about
5 cm anterior to the ankle joints. Correcting the pose (`QUIET_LEAN_DEG` in
`src/figures/rig.mjs`, cited as
`winter-1998-stiffness-control-quiet-standing`) changed the numbers the page
prints — and it broke a claim the page had been making.

**The gate caught the consequence, which is what a gate is for.** The old plate
said a standing body's support is narrower across the feet than along them, so a
sideways push is the easy one. With the weight where a real person carries it
the base of support is very nearly square and the nearest edge is the heel, so
that claim is simply false. The plate now makes the true claim on the same
subject — stance width sets the sideways margin and nothing else — and
`tools/balance-check.mjs` checks the comparison it makes, with a planted defect
that proves the check bites.

**A plate may not claim a reach outside its own frame.** The sideways plate cut
at 132 cm while its arrow landed on a shoulder at 140 cm, so it shipped showing
no push at all. `renderMechanics` now throws when an overlay point falls outside
the drawn frame.

**The gate must check what the site draws, not what the gate finds convenient.**
`tools/balance-check.mjs` validated `solvePlanted`; the shipped plates, practice
scenes and step sequences called raw `solve`, so a card could put a shoe below
the floor rule it was standing on while the gate passed. Every shipped path now
solves planted, and the gate walks the interpolated sequence frames — the frames
nobody authored, which is exactly where the defect was.

**A promise in a comment is a defect.** `balance.mjs` said a
`headComSensitivity` reported what the head substitution cost; no such function
existed. It exists now, and `LIMITS` says plainly that the computed centre-of-mass
height (0.586 of stature) is not reconciled with the 0.55–0.57 the literature
quotes, that the head substitution is worth at most 1.9 cm of the gap, and that
no force on the page depends on the height anyway.

**An unlinked section is an unread section.** The mechanics pages were reachable
only from their own language switcher. They are now in the foot of every page
and on the home page, and the build fails if any language's mechanics page is
not linked from anywhere else.

## Added 1 Jan 2027 — the headless plates, and the port onto the other branch

**A plate may not be cut through the neck.** Three plates shipped cut at 144 cm
on a figure whose neck base is 142.7 cm and whose chin is 145.9 cm, leaving a
1.3 cm stub of neck above the collar — the half-drawn head their own comments
were written to avoid. The comment said "cut just above the shoulder, below the
chin"; the number was never checked against the figure, and it landed inside the
neck. `renderMechanics` now refuses any cut between the neck base and the crown,
`tools/balance-check.mjs` fails if any plate crops at all, and a planted defect
proves the refusal bites. All five plates now draw the whole figure: +464 px
across the page, 2.51 → 3.09 screens of plates at 1024×800.

**An audit that measures the page cannot see the figure.** The 725-capture audit
reported zero defects while three figures were cut through the neck. It reads
boxes, voids, overflow, contrast and tap size — none of which change when a
drawing is cropped badly. The instrument was not wrong; it was never asked. A
visual pass on a page of drawings needs a check that reads the drawings.

**The plate is a panel: white ground, 2px ink edge.** On the integrated site the
page is cream, so a bare white rectangle read as pasted on. The panel now carries
its own edge, so it is a figure panel on any ground.

**The mechanics section ports onto the other branch additively.** Their branch
has 62 cards × 5 languages, 100 escape ways and demonstration videos, and no
figure rig; this branch has the rig, the solver and the gates at 146 pages. The
section lands in scoped `.mech-*` CSS with one import, five `DOMAIN_LABELS`
entries, an unfiltered bibliography map, a `byKey` parameter on `sourcesBlock`,
one emit line, one footer link and a reachability guard — 1911 → 1916 pages. Two
things are not additive and must be done by hand: their `:root` has no
`--frame`, so the plate's borders are silently dropped until it is defined; and
the union of both content sets needs 2893 characters of font subset, not 1982.
