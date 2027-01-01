/**
 * A movement, as frames.
 *
 * The rig interpolates: `blend` walks a pose from one set of joint angles to
 * another, and the view is a yaw, so a turn is a range of views rather than a
 * second drawing. A sequence is those frames, each its own SVG, all sharing one
 * viewBox — the union of every frame's bounds — so the figure stays where it
 * stands while it turns instead of jumping to a new centre in every panel.
 *
 * Nothing here plays. A sequence is a strip of stills; the page decides whether
 * a reader steps through them one at a time. Motion that starts by itself is
 * motion a frightened reader did not ask for, and WCAG 2.2.2 says the same
 * thing to everyone else.
 *
 * FIGURE-STYLE §2 allows one line of context per figure. A sequence carries one
 * rule along the floor: it is what makes a body rotating in place read as a
 * person turning rather than a figure spinning in the air.
 */

import { POSES, blend } from './rig.mjs';
import { solvePlanted } from './balance.mjs';
import { renderFigure, PALETTE, OUTLINE_CM } from './render.mjs';

const f = (n) => +n.toFixed(2);
const CM_PER_PX = 0.5;

/**
 * The turn: a person walking away from the reader stops and looks back over
 * the right shoulder.
 *
 * The head leads the body, as it does on a person — the eyes go first, the
 * shoulders follow. At the last frame the head has turned 78°, which is as far
 * as a neck goes, and the trunk 75°, so she is looking back past the reader's
 * shoulder rather than square at the camera: a look, not a stare.
 *
 * The view runs 180 → 105 and the head turn 0 → −78 because the head's facing
 * relative to the camera is the sum of the two: 180 at the start (the back of
 * her head) and 27 at the end (toward the reader). Both signs together would
 * have carried the head to 258 — further away, looking at the far wall.
 */
const TURN = {
  figure: 'woman',
  look: 'woman',
  from: POSES.walk,
  to: POSES.stand,
  viewFrom: 180,
  viewTo: 105,
  headFrom: 0,
  headTo: -78,
  headLead: 1.35,
  steps: 4,
  width: 300,
};

/**
 * The poses a sequence draws, in order, with the view each is drawn at.
 *
 * Exported so `tools/balance-check.mjs` can hold the frames to the same
 * standard as the named poses. A frame is a blend, not a pose anybody authored,
 * so nothing else would ever check it — and the turn's first frame drew a shoe
 * below the floor rule it stands on.
 */
export function sequenceFrames(name, opts = {}) {
  const make = SEQUENCES[name];
  if (!make) throw new Error(`No step sequence called "${name}" (there are: ${SEQUENCE_NAMES.join(', ')})`);
  const o = { ...make.defaults, ...opts };
  if (o.steps < 2) throw new Error(`a sequence needs at least two frames, not ${o.steps}`);
  const frames = [];
  for (let i = 0; i < o.steps; i++) {
    const t = i / (o.steps - 1);
    const pose = blend(o.from, o.to, t);
    pose.headTurn = o.headFrom + (o.headTo - o.headFrom) * Math.min(1, t * o.headLead);
    frames.push({ pose, view: o.viewFrom + (o.viewTo - o.viewFrom) * t, figure: o.figure, look: o.look, width: o.width });
  }
  return frames;
}

function turn(opts = {}) {
  const poses = sequenceFrames('turn', opts);
  const figs = poses.map((fr) => renderFigure(solvePlanted(fr.figure, fr.pose), { view: fr.view, look: fr.look, width: fr.width }));

  // One frame for every frame. Each figure's own box already carries a margin
  // for its outline, so the union is the union and nothing is added to it.
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const g of figs) {
    minX = Math.min(minX, g.box.minX);
    maxX = Math.max(maxX, g.box.minX + g.box.W);
    minY = Math.min(minY, g.box.minY);
    maxY = Math.max(maxY, g.box.minY + g.box.H);
  }
  const W = maxX - minX;
  const H = maxY - minY;
  const px = W / CM_PER_PX;
  // The soles stand on y = 0. The rule sits just under them, so the shoes rest
  // on a floor instead of floating above a line or sinking into one.
  const floor = OUTLINE_CM;

  const frames = figs.map(
    (g) =>
      `<svg class="figure steps-frame" viewBox="${f(minX)} ${f(minY)} ${f(W)} ${f(H)}" width="${f(px)}" height="${f((px * H) / W)}" ` +
      `aria-hidden="true" xmlns="http://www.w3.org/2000/svg">` +
      `<defs>${g.defs}</defs>` +
      `<rect x="${f(minX)}" y="${f(minY)}" width="${f(W)}" height="${f(H)}" fill="${PALETTE.paper}"/>` +
      `<path d="M${f(minX)} ${f(floor)} L${f(maxX)} ${f(floor)}" stroke="${PALETTE.ink}" stroke-width="${f(OUTLINE_CM)}"/>` +
      g.svg +
      `</svg>`,
  );

  return { frames, W, H, px, count: figs.length };
}

const SEQUENCES = { turn };
// The defaults a sequence is drawn with, so the gate can walk the same frames
// the page draws without having to restate them.
SEQUENCES.turn.defaults = TURN;

export const SEQUENCE_NAMES = Object.keys(SEQUENCES);

/**
 * The frames of a named sequence, as SVG strings.
 *
 * Throws on a name it does not know, rather than drawing nothing: a card that
 * asked for a movement and got an empty figure is a hole nobody would see.
 */
export function stepSequence(name, opts = {}) {
  const make = SEQUENCES[name];
  if (!make) throw new Error(`No step sequence called "${name}" (there are: ${SEQUENCE_NAMES.join(', ')})`);
  return make(opts);
}
