/**
 * The mechanics plates — where the weight is, where the feet are, and what a
 * push does to both.
 *
 * Every mark on these plates is computed by `balance.mjs` from the same rig
 * that draws the figure. The plumb line is the centre of mass projected to the
 * floor; the shape under the feet is the convex hull of the sole points that
 * are actually touching; the arrow is the force the solver says is needed.
 * Nothing is drawn to look right.
 *
 * A plate carries one idea. The lettering is drawn under the figure, never
 * across it, and never smaller than 13 px at the width the plate is displayed
 * at (docs/FIGURE-STYLE.md §6).
 */

import { renderFigure, textEm, PALETTE } from './render.mjs';
import { POSES } from './rig.mjs';
import { solvePlanted, balance, tipping, pushPoints } from './balance.mjs';

const f = (n) => +n.toFixed(2);
const escape = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

let clipSeq = 0;

/** the width a mechanics plate is drawn at, in CSS px — the same rule as PLATE_PX */
export const MECHANICS_PX = 252;

/**
 * How far the camera looks down, in degrees.
 *
 * The rig projects orthographically, so at zero pitch the floor is a line and
 * the base of support cannot be drawn as an area at all. Sixteen degrees is
 * enough to open the floor into a readable shape without tipping the figure
 * into a bird's-eye view. Only the mechanics plates use it.
 */
export const DEFAULT_PITCH = 22;

/* ------------------------------------------------------------------ overlays */

/**
 * The base of support, drawn on the floor.
 *
 * The hull is the convex hull of the sole points in contact, projected. It is
 * filled, not outlined, because the reader has to see it as an area — the
 * question a plate answers is "is the dot inside the shape".
 */
export function supportOverlay(P, bal, { colour = PALETTE.way } = {}) {
  if (bal.hull.length < 3) return '';
  const pts = bal.hull.map((h) => P({ x: h.x, y: 0, z: h.z }));
  return (
    `<path d="M${pts.map((p) => `${f(p.x)} ${f(p.y)}`).join(' L')} Z" fill="${colour}" fill-opacity="0.24" ` +
    `stroke="${colour}" stroke-width="0.5" stroke-linejoin="round"/>`
  );
}

/** the centre of mass, its plumb line, and where that line meets the floor */
export function comOverlay(P, bal, { colour = PALETTE.act } = {}) {
  const c = P(bal.com);
  const foot = P({ x: bal.com.x, y: 0, z: bal.com.z });
  const r = 1.6;
  return (
    `<path d="M${f(c.x)} ${f(c.y)} L${f(foot.x)} ${f(foot.y)}" stroke="${colour}" stroke-width="0.45" stroke-dasharray="1.4 1.4" fill="none"/>` +
    `<circle cx="${f(c.x)}" cy="${f(c.y)}" r="${f(r)}" fill="${PALETTE.paper}" stroke="${colour}" stroke-width="0.55"/>` +
    `<circle cx="${f(c.x)}" cy="${f(c.y)}" r="${f(r * 0.42)}" fill="${colour}"/>` +
    `<circle cx="${f(foot.x)}" cy="${f(foot.y)}" r="${f(r * 0.62)}" fill="${colour}"/>`
  );
}

/**
 * A push, drawn as an arrow that ends on the body where the force lands.
 *
 * `len` is the arrow's length in centimetres, so two arrows on one figure can
 * be drawn to the same scale and their lengths compared honestly. A plate that
 * wants to say "this one is harder" passes a longer length for the harder push.
 */
export function pushOverlay(P, at, dir, { len = 26, colour = PALETTE.act } = {}) {
  const tip = P(at);
  const startWorld = { x: at.x - dir.x * len, y: at.y, z: at.z - dir.z * len };
  const start = P(startWorld);
  const d = Math.hypot(tip.x - start.x, tip.y - start.y) || 1;
  const ux = (tip.x - start.x) / d;
  const uy = (tip.y - start.y) / d;
  // stop short of the body so the arrowhead does not sit on the outline
  const end = { x: tip.x - ux * 2.4, y: tip.y - uy * 2.4 };
  const head = 2.8;
  return (
    `<path d="M${f(start.x)} ${f(start.y)} L${f(end.x)} ${f(end.y)}" stroke="${colour}" stroke-width="0.95" stroke-linecap="round" fill="none"/>` +
    `<path d="M${f(end.x)} ${f(end.y)} L${f(end.x - ux * head - uy * head * 0.55)} ${f(end.y - uy * head + ux * head * 0.55)} ` +
    `L${f(end.x - ux * head + uy * head * 0.55)} ${f(end.y - uy * head - ux * head * 0.55)} Z" fill="${colour}"/>`
  );
}

/* --------------------------------------------------------------- the frame */

/**
 * Compose one mechanics plate.
 *
 * `draw` is called with the projection and the solved figure, and returns the
 * overlay in the drawing's own centimetres — so an overlay and the figure
 * cannot drift apart, because there is only one projection.
 *
 * `lines` is a list of { text, colour, weight, dim } drawn in a band under the
 * figure. The band is sized from the widest line, so the plate is never wider
 * than its lettering needs and never narrower than the figure.
 */
export function renderMechanics(solved, opts = {}) {
  const { view = 0, pitch = DEFAULT_PITCH, look = solved.figure, px = MECHANICS_PX, draw = null, extent = [], lines = [], label = '', padX = 5, bandPad = 4, top = null } = opts;

  const fig = renderFigure(solved, { view, pitch, look, width: px });
  const { P, box } = fig;
  const overlay = draw ? draw(P, solved) : '';

  // A plate may be cut at a height above the floor, but not through the neck or
  // the head. Three plates shipped cut at 144 cm on a figure whose neck base is
  // 142.7 cm and whose chin is 145.9 cm: a 1.3 cm stub of neck above the
  // collar, which is exactly the half-drawn head the plates were written to
  // avoid, and which no measurement in the audit could see because the audit
  // reads the page's geometry, not the figure's. A cut is only clean below the
  // neck base, where the figure ends at the shoulders.
  if (top !== null) {
    const neckBase = solved.neckBase.y;
    const crown = solved.headTop.y;
    if (top > neckBase && top < crown) {
      throw new Error(
        `renderMechanics: a cut at ${top} cm slices the ${top < solved.chin.y ? 'neck' : 'head'} — ` +
          `this figure's neck base is ${neckBase.toFixed(1)} cm and its crown ${crown.toFixed(1)} cm. ` +
          'Cut below the neck base, or draw the whole figure.',
      );
    }
  }

  const cut = top === null ? null : -(top * Math.cos((pitch * Math.PI) / 180));
  const boxMinY = cut === null ? box.minY : Math.max(box.minY, cut);
  const boxH = box.minY + box.H - boxMinY;

  // An arrow starts off the body, so the frame has to be told about it: a frame
  // built only from the figure's joints clips the very thing the plate is
  // drawing. `extent` is the list of world points the overlay reaches.
  const ext = extent.map((p) => P(p));
  const minXAll = Math.min(box.minX, ...ext.map((p) => p.x));
  const maxXAll = Math.max(box.minX + box.W, ...ext.map((p) => p.x));
  const boxW = maxXAll - minXAll;

  const cmPerPxGuess = boxW / px;
  const widestLine = lines.length ? Math.max(...lines.map((l) => textEm(l.text))) * 13 * cmPerPxGuess : 0;
  const W = Math.max(boxW + padX * 2, widestLine);
  const minX = minXAll - (W - boxW) / 2;
  const cmPerPx = W / px;
  const size = 13 * cmPerPx; // never smaller than 13px at the displayed size
  // The band has to hold the last line's descenders as well as its baseline:
  // a line's box runs about a quarter of the font size below the baseline, and
  // the lettering gate measures the rendered box, not the baseline.
  const band = lines.length ? bandPad + size * (1.05 + (lines.length - 1) * 1.34 + 0.45) : 0;
  const H = boxH + band;
  const minY = boxMinY;
  const clipId = `mc${++clipSeq}`;

  // The frame is built from the figure's joints plus the points the overlay
  // says it reaches. `extent` widened the frame but never checked the height,
  // so a plate could declare a reach it could not draw: the sideways plate cut
  // at 132 cm while its arrow landed on a shoulder at 140 cm, and shipped with
  // no push in it at all. A plate may not claim a reach outside its own frame.
  for (const p of ext) {
    if (p.x < minX - 0.01 || p.x > minX + W + 0.01 || p.y < minY - 0.01 || p.y > minY + boxH + 0.01) {
      throw new Error(
        `renderMechanics: the overlay reaches (${p.x.toFixed(1)}, ${p.y.toFixed(1)}), outside the frame ` +
          `[${minX.toFixed(1)}..${(minX + W).toFixed(1)}] x [${minY.toFixed(1)}..${(minY + boxH).toFixed(1)}] — ` +
          'raise `top` or shorten the overlay',
      );
    }
  }

  const text = lines
    .map((l, i) => {
      const y = boxMinY + boxH + bandPad + size * (1.05 + i * 1.34);
      return `<text x="${f(minX + W / 2)}" y="${f(y)}" font-size="${f(size)}" font-weight="${l.weight ?? 600}" fill="${l.colour ?? PALETTE.ink}" text-anchor="middle"${l.dim ? ' opacity="0.72"' : ''}>${escape(l.text)}</text>`;
    })
    .join('');

  return (
    `<svg class="figure mechanics" viewBox="${f(minX)} ${f(minY)} ${f(W)} ${f(H)}" width="${f(px)}" height="${f((px * H) / W)}" ` +
    `role="img" aria-label="${escape(label)}" xmlns="http://www.w3.org/2000/svg" font-family="Jost, Prompt, 'Noto Sans SC', 'Noto Sans JP', 'Noto Sans KR', sans-serif">` +
    `<defs>${fig.defs}` +
    (cut === null ? '' : `<clipPath id="${clipId}"><rect x="${f(minX)}" y="${f(minY)}" width="${f(W)}" height="${f(boxH)}"/></clipPath>`) +
    `</defs>` +
    `<rect x="${f(minX)}" y="${f(minY)}" width="${f(W)}" height="${f(H)}" fill="${PALETTE.paper}"/>` +
    (cut === null ? fig.svg + overlay : `<g clip-path="url(#${clipId})">${fig.svg}${overlay}</g>`) +
    text +
    `</svg>`
  );
}

/* ------------------------------------------------------------- the plates */

const pose = (name) => {
  const p = POSES[name];
  if (!p) throw new Error(`no pose "${name}"`);
  return p;
};

/**
 * The plates the manual uses, as data.
 *
 * A plate is a figure, a pose, a view, a function that draws the overlay and a
 * function that returns the numbers it is showing. The words are not here: they
 * live with the content, in five languages, so a plate is redrawn per language
 * rather than having its lettering swapped (docs/FIGURE-STYLE.md §6).
 */
export const MECHANICS_PLATES = {
  /** where the weight is, and the shape it has to stay inside */
  weight: {
    figure: 'woman',
    pose: 'stand',
    view: 0,
    draw: (P, s) => {
      const bal = balance(s);
      return supportOverlay(P, bal) + comOverlay(P, bal);
    },
    numbers: (s) => {
      const bal = balance(s);
      return { marginCm: +bal.margin.toFixed(1), areaCm2: Math.round(bal.areaCm2), heightCm: +bal.com.y.toFixed(0) };
    },
  },

  /**
   * Push them back, not forward.
   *
   * A standing person's weight sits close to their heels: the heel edge of the
   * base of support is about 7 cm behind the centre of mass, while the toe edge
   * is about 18 cm in front of it. The same push therefore needs roughly two
   * and a half times the force to move the weight forward past the toes as it
   * does to move it back past the heels. Both arrows are drawn to one scale.
   */
  pushBack: {
    figure: 'other',
    extent: (s) => {
      const pp = pushPoints(s);
      return [
        { x: pp.shoulder.x, y: pp.shoulder.y, z: pp.shoulder.z - 40 },
        { x: pp.shoulder.x, y: pp.shoulder.y, z: pp.shoulder.z + 40 },
      ];
    },
    pose: 'stand',
    view: 90,
    draw: (P, s) => {
      const bal = balance(s);
      const pp = pushPoints(s);
      const fwd = tipping(s, { at: pp.shoulder, dir: { x: 0, z: 1 }, bal });
      const back = tipping(s, { at: pp.shoulder, dir: { x: 0, z: -1 }, bal });
      const scale = 26 / Math.max(fwd.criticalN, back.criticalN);
      return (
        pushOverlay(P, pp.shoulder, { x: 0, z: 1 }, { len: 6 + fwd.criticalN * scale, colour: PALETTE.ink }) +
        pushOverlay(P, pp.shoulder, { x: 0, z: -1 }, { len: 6 + back.criticalN * scale, colour: PALETTE.act }) +
        comOverlay(P, bal) +
        supportOverlay(P, bal)
      );
    },
    numbers: (s) => {
      const bal = balance(s);
      const pp = pushPoints(s);
      const fwd = tipping(s, { at: pp.shoulder, dir: { x: 0, z: 1 }, bal });
      const back = tipping(s, { at: pp.shoulder, dir: { x: 0, z: -1 }, bal });
      return {
        forwardN: Math.round(fwd.criticalN),
        backN: Math.round(back.criticalN),
        forwardArmCm: +fwd.gravityArmCm.toFixed(1),
        backArmCm: +back.gravityArmCm.toFixed(1),
        // The ratio is taken from the two numbers the copy prints, not from the
        // unrounded forces: a reader who divides 87 by 33 must get the ratio the
        // sentence states.
        ratio: +(Math.round(fwd.criticalN) / Math.round(back.criticalN)).toFixed(2),
      };
    },
  },

  /**
   * The lever: the same force does more when it is applied further from the
   * pivot.
   *
   * The moment arm of a horizontal force about the floor-level edge the body
   * tips over is the height it is applied at, so a push at the shoulder needs
   * less force than the same push at the hip. That is statics, and it is
   * certain. What is NOT certain is the rule people draw from it: the
   * experiments on people recovering from a push do not show that a high push
   * is harder to resist, and in the one direct comparison a push at the pelvis
   * produced a larger response than one at the shoulder. The plate therefore
   * shows the mechanics and the content carries the caveat. See
   * research/mechanics.md §3.
   */
  lever: {
    figure: 'other',
    extent: (s) => {
      const pp = pushPoints(s);
      return [{ x: pp.hip.x, y: pp.hip.y, z: pp.hip.z + 40 }];
    },
    pose: 'stand',
    view: 90,
    draw: (P, s) => {
      const bal = balance(s);
      const pp = pushPoints(s);
      const dir = { x: 0, z: -1 };
      const high = tipping(s, { at: pp.shoulder, dir, bal });
      const low = tipping(s, { at: pp.hip, dir, bal });
      const scale = 26 / Math.max(high.criticalN, low.criticalN);
      return (
        pushOverlay(P, pp.shoulder, dir, { len: 6 + high.criticalN * scale, colour: PALETTE.act }) +
        pushOverlay(P, pp.hip, dir, { len: 6 + low.criticalN * scale, colour: PALETTE.ink }) +
        comOverlay(P, bal) +
        supportOverlay(P, bal)
      );
    },
    numbers: (s) => {
      const bal = balance(s);
      const pp = pushPoints(s);
      const dir = { x: 0, z: -1 };
      const high = tipping(s, { at: pp.shoulder, dir, bal });
      const low = tipping(s, { at: pp.hip, dir, bal });
      return {
        highN: Math.round(high.criticalN),
        lowN: Math.round(low.criticalN),
        highCm: Math.round(high.heightCm),
        lowCm: Math.round(low.heightCm),
        ratio: +(Math.round(low.criticalN) / Math.round(high.criticalN)).toFixed(2),
      };
    },
  },

  /** a person mid-stride is a person who has almost no margin */
  stride: {
    figure: 'woman',
    pose: 'stride',
    view: 90,
    draw: (P, s) => {
      const bal = balance(s);
      return supportOverlay(P, bal) + comOverlay(P, bal);
    },
    numbers: (s) => {
      const bal = balance(s);
      const square = balance(solvePlanted('woman', { ...POSES.stand }));
      return {
        marginCm: Number.isFinite(bal.margin) ? +bal.margin.toFixed(1) : null,
        standingMarginCm: +square.margin.toFixed(1),
      };
    },
  },

  /**
   * The sideways margin is set by how far apart the feet are.
   *
   * This plate used to claim that a standing body's support is narrower across
   * the feet than along them, so that a sideways push is the easy one. That is
   * false. With the weight where a real standing person carries it — about
   * 5 cm in front of the ankles — the base of support is very nearly square,
   * and the nearest edge is the heel, not the side. What the lateral margin
   * does respond to is stance width: the same body with its feet a stride
   * apart needs roughly two-thirds more force to be pushed sideways, and its
   * front and back margins do not move at all.
   */
  sideways: {
    figure: 'other',
    extent: (s) => {
      const pp = pushPoints(s);
      return [{ x: pp.shoulder.x - 40, y: pp.shoulder.y, z: pp.shoulder.z }];
    },
    pose: 'brace',
    view: 0,
    draw: (P, s) => {
      const bal = balance(s);
      const pp = pushPoints(s);
      return (
        pushOverlay(P, pp.shoulder, { x: 1, z: 0 }, { len: 26, colour: PALETTE.act }) +
        comOverlay(P, bal) +
        supportOverlay(P, bal)
      );
    },
    numbers: (s) => {
      const bal = balance(s);
      const pp = pushPoints(s);
      const side = tipping(s, { at: pp.shoulder, dir: { x: 1, z: 0 }, bal });
      const square = solvePlanted('other', pose('stand'));
      const squareBal = balance(square);
      const squareSide = tipping(square, { at: pushPoints(square).shoulder, dir: { x: 1, z: 0 }, bal: squareBal });
      const fwd = tipping(s, { at: pp.shoulder, dir: { x: 0, z: 1 }, bal });
      const squareFwd = tipping(square, { at: pushPoints(square).shoulder, dir: { x: 0, z: 1 }, bal: squareBal });
      return {
        bracedSidewaysN: Math.round(side.criticalN),
        standingSidewaysN: Math.round(squareSide.criticalN),
        bracedArmCm: +side.gravityArmCm.toFixed(1),
        standingArmCm: +squareSide.gravityArmCm.toFixed(1),
        bracedForwardN: Math.round(fwd.criticalN),
        standingForwardN: Math.round(squareFwd.criticalN),
        // taken from the two numbers the copy prints, so a reader who divides
        // them gets the ratio the sentence states
        ratio: +(Math.round(side.criticalN) / Math.round(squareSide.criticalN)).toFixed(2),
      };
    },
  },
};

/**
 * Draw one plate.
 *
 * Returns the SVG, the width it was drawn at, and the numbers the plate is
 * showing — so the content can be checked against the drawing rather than
 * against a figure somebody remembered.
 */
export function mechanicsPlate(name, opts = {}) {
  const spec = MECHANICS_PLATES[name];
  if (!spec) throw new Error(`no mechanics plate "${name}"`);
  const solved = solvePlanted(spec.figure, pose(spec.pose));
  const numbers = spec.numbers(solved);
  const svg = renderMechanics(solved, {
    view: spec.view,
    pitch: opts.pitch ?? DEFAULT_PITCH,
    look: opts.look ?? spec.figure,
    px: opts.px ?? MECHANICS_PX,
    draw: spec.draw,
    extent: spec.extent ? spec.extent(solved) : [],
    top: opts.top ?? spec.top ?? null,
    lines: opts.lines ?? [],
    label: opts.label ?? name,
  });
  const drawn = +(svg.match(/width="([\d.]+)"/)?.[1] ?? NaN);
  return { svg, px: drawn, numbers, figure: spec.figure };
}
