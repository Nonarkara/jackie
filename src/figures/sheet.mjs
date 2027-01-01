/**
 * The test sheet docs/FIGURE-STYLE.md §8 requires before any plate is drawn in
 * bulk. Five items, on one sheet, judged against that file and not against
 * taste:
 *
 *   1. the man at 176 cm, front, with a height scale beside him
 *   2. the woman at 160 cm, front, on the same scale
 *   3. one anatomy plate: head and neck, three-quarter, one coral ring, labelled
 *   4. one action plate: the man mid-stride, running, with the teal exit line
 *   5. one other person: a drunk young man, mid-escalation
 *
 * The sheet also prints every landmark the rig derived rather than measured,
 * with the rule that produced it, because a figure whose proportions were
 * quietly invented is the failure this whole system exists to prevent.
 */

import { solve, POSES, project } from './rig.mjs';
import { renderFigure, renderPlate, PALETTE } from './render.mjs';
import { FIGURES, landmarks, derivedLandmarks } from './measurements.mjs';

const CM_PER_PX = 0.5; // one scale for the whole sheet, so plates can be compared
const f = (n) => +n.toFixed(2);

/** items 1 and 2: both leads in one drawing, on one ruler */
function leadsOnOneScale() {
  const manS = solve('man', POSES.stand);
  const womS = solve('woman', POSES.stand);
  const man = renderFigure(manS, { view: 0, look: 'man', width: 100 });
  const wom = renderFigure(womS, { view: 0, look: 'woman', width: 100 });

  const rulerX = man.box.minX - 18;
  const dx = man.box.minX + man.box.W + 12 - wom.box.minX;
  const minX = rulerX - 24;
  const maxX = dx + wom.box.minX + wom.box.W;
  const minY = man.box.minY;
  const W = maxX - minX;
  const H = man.box.H + 7;
  const size = 13 * CM_PER_PX;

  let ruler = `<path d="M${f(rulerX)} 0 L${f(rulerX)} ${f(-180)}" stroke="${PALETTE.ink}" stroke-width="0.35"/>`;
  for (let cm = 0; cm <= 180; cm += 10) {
    const long = cm % 50 === 0;
    ruler += `<path d="M${f(rulerX - (long ? 4 : 2))} ${f(-cm)} L${f(rulerX)} ${f(-cm)}" stroke="${PALETTE.ink}" stroke-width="0.3"/>`;
    if (long) ruler += `<text x="${f(rulerX - 5.5)}" y="${f(-cm + size * 0.34)}" font-size="${f(size)}" fill="${PALETTE.ink}" text-anchor="end">${cm}</text>`;
  }
  // the two statures, ruled across to the heads they belong to
  const marks = [
    { cm: FIGURES.man.stature, to: man.box.minX + man.box.W * 0.5, x: 0 },
    { cm: FIGURES.woman.stature, to: dx + wom.box.minX + wom.box.W * 0.5, x: dx },
  ];
  for (const m of marks) {
    ruler += `<path d="M${f(rulerX)} ${f(-m.cm)} L${f(m.to)} ${f(-m.cm)}" stroke="${PALETTE.ink}" stroke-width="0.3" stroke-dasharray="1.6 1.6"/>`;
    ruler += `<text x="${f(rulerX + 3)}" y="${f(-m.cm + size * 1.05)}" font-size="${f(size)}" font-weight="600" fill="${PALETTE.ink}">${m.cm} cm</text>`;
  }

  return (
    `<svg viewBox="${f(minX)} ${f(minY)} ${f(W)} ${f(H)}" width="${f(W / CM_PER_PX)}" role="img" ` +
    `aria-label="The man at 176 cm and the woman at 160 cm, standing, front view, on one height scale" xmlns="http://www.w3.org/2000/svg" font-family="Jost, sans-serif">` +
    // Both leads are drawn in this one svg, so both sets of stipple patterns
    // have to be defined in it. Only the man's were, and the woman's shading
    // did not paint.
    `<defs>${man.defs}${wom.defs}</defs>` +
    `<rect x="${f(minX)}" y="${f(minY)}" width="${f(W)}" height="${f(H)}" fill="${PALETTE.paper}"/>` +
    ruler +
    `<g>${man.svg}</g>` +
    `<g transform="translate(${f(dx)} 0)">${wom.svg}</g>` +
    `</svg>`
  );
}

/** item 3: the head and neck, three-quarter, one coral ring, one label */
function headNeckPlate() {
  const s = solve('man', POSES.map);
  const view = 35;
  const top = project(s.headTop, view);
  const base = project(s.neckBase, view);
  const c = project(s.headCentre, view);
  const chest = project(s.chest, view);
  const minX = c.x - 21;
  const minY = -top.y - 5;
  // the window runs from above the crown to the mid-chest, so the plate has
  // the proportions of the cell it sits in and not a void above it
  const window = { minX, minY, W: 42, H: -chest.y + 20 - minY };
  return renderPlate(s, {
    view,
    look: 'anatomy',
    neckLines: true,
    window,
    cmPerPx: 0.19,
    labelSide: 'right',
    label: 'The head and neck in three-quarter view. One coral ring marks the carotid triangle.',
    targets: [
      {
        at: 'carotid-triangle',
        side: 'right',
        label: 'Carotid triangle',
        gloss: 'beside the windpipe',
      },
    ],
  });
}

/** item 4: mid-stride, with the teal exit line */
function runPlate() {
  const s = solve('man', POSES.run);
  return renderPlate(s, {
    view: 90,
    look: 'man',
    cmPerPx: CM_PER_PX,
    padRight: 86,
    labelSide: 'right',
    label: 'The man running, mid-stride, with a teal line marking the way out.',
    extra: () =>
      // one line of context — the floor — and the way out along it
      `<path d="M-64 0 L92 0" stroke="${PALETTE.ink}" stroke-width="0.35"/>` +
      `<path d="M54 -4 L84 -4" stroke="${PALETTE.way}" stroke-width="1.7"/>` +
      `<path d="M84 -4 l-8 -3.6 l0 7.2 z" fill="${PALETTE.way}"/>`,
  });
}

/** item 5: the other person, mid-escalation */
function otherPlate() {
  const s = solve('other', POSES.escalate);
  return renderPlate(s, {
    view: 55,
    look: 'other',
    cmPerPx: CM_PER_PX,
    labelSide: 'left',
    label: 'A young man, intoxicated, mid-escalation: one step closer, an arm out.',
  });
}

const cell = (n, title, note, svg, cls = '') => `
  <section class="cell ${cls}">
    <h2><span class="n">${n}</span>${title}</h2>
    <div class="plate">${svg}</div>
    <p class="note">${note}</p>
  </section>`;

export function testSheet() {
  const derived = derivedLandmarks('man');
  const measured = Object.entries(landmarks('man')).filter(([, v]) => v.basis === 'measured');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Figure test sheet — Jackie</title>
<style>
@font-face { font-family: "Jost"; src: url("/assets/fonts/jost.woff2") format("woff2"); font-weight: 400 700; }
:root { --paper:#fbfaf7; --ink:#10182b; --muted:#5a6072; --coral:#e4572e; --teal:#1b7a72; --rule:#10182b; }
* { box-sizing: border-box; }
body { margin:0; background:var(--paper); color:var(--ink); font-family:Jost, sans-serif; font-size:18px; line-height:1.4; }
header { padding:32px 40px 24px; border-bottom:2px solid var(--rule); }
h1 { font-size:42px; line-height:1.05; margin:0 0 8px; font-weight:700; letter-spacing:-0.01em; }
header p { margin:0; max-width:62ch; color:var(--muted); }
main { display:grid; grid-template-columns:repeat(3, minmax(0,1fr)); gap:0; }
.cell { padding:24px 32px 28px; border-bottom:2px solid var(--rule); border-right:2px solid var(--rule); display:flex; flex-direction:column; }
.cell:nth-child(3n) { border-right:0; }
.cell.wide { grid-column:span 2; }
.cell.full { grid-column:span 3; border-right:0; }
.cell.full p { max-width:110ch; }
h2 { font-size:28px; margin:0 0 4px; font-weight:700; display:flex; gap:12px; align-items:baseline; }
h2 .n { font-size:13px; font-weight:700; color:var(--paper); background:var(--ink); padding:2px 7px; }
.plate { flex:1; display:flex; align-items:flex-end; justify-content:flex-start; padding:8px 0 12px; }
.plate svg { display:block; max-width:100%; height:auto; }
.note { margin:0; font-size:13px; color:var(--muted); max-width:52ch; }
table { border-collapse:collapse; width:100%; font-size:13px; }
th, td { text-align:left; padding:6px 10px 6px 0; border-bottom:1px solid var(--rule); vertical-align:top; }
th { font-weight:700; }
td.k { font-weight:600; white-space:nowrap; }
.legend { display:flex; gap:24px; font-size:13px; color:var(--muted); margin-top:12px; }
.legend b { color:var(--ink); }
</style>
</head>
<body>
<header>
  <h1>Figure test sheet</h1>
  <p>Judged against <b>docs/FIGURE-STYLE.md §8</b>, not against taste. Five items on one sheet, one scale
  for every plate (0.5 cm to the pixel), two accents and no third colour.</p>
</header>
<main>
  ${cell('1 + 2', 'The two leads on one scale', 'The man at 176 cm and the woman at 160 cm, front view, on the same ruler. She is 9% shorter and her head is only about 5% smaller, so her head-to-body ratio is higher: she is not a scaled-down man.', leadsOnOneScale())}
  ${cell('3', 'Anatomy plate', 'Head and neck, three-quarter. One coral ring on one named landmark, its anatomical name with a plain-language gloss. The body is drawn; the wound is not.', headNeckPlate())}
  ${cell('4', 'Action plate', 'The man mid-stride, running. One ruled line of context — the floor — and the teal exit line along it. Teal means where you go, and nothing else is teal.', runPlate())}
  ${cell('5', 'The other person', 'A young man, intoxicated, at the threat stage of the escalation sequence in research/threat.md: one step closer, an arm out. Drawn at the population mean stature, not the lead\'s.', otherPlate())}
  ${cell('—', 'What this sheet is not', 'It is not a plate. Nothing here ships until the sheet is approved. The lettering is Jost 600 at 13 px or larger at the displayed size; the leader line is one pixel of ink; the label never sits on the drawing. Coral means act now; teal means the way out.', '', 'wide')}
  <section class="cell full">
    <h2>What the rig derived, and what it measured</h2>
    <table>
      <thead><tr><th>Landmark</th><th>cm</th><th>Rule</th></tr></thead>
      <tbody>
        ${derived.map((d) => `<tr><td class="k">${d.name}</td><td>${d.cm}</td><td>${d.rule}</td></tr>`).join('')}
      </tbody>
    </table>
    <p class="note" style="margin-top:12px">Measured, from a sample that published it: ${measured.map(([k]) => k).join(', ')}.
    Everything above is derived, and every plate that depends on one says so.</p>
  </section>
</main>
</body>
</html>`;
}
