/**
 * The three rehearsal plates.
 *
 * Each card's practice flap shows one scene: the situation the reader is
 * asked to rehearse a sentence for. They are drawn by the same rig as every
 * other plate in the manual, at one scale, from the same measurements — the
 * raster triptych these replace was drawn by a model and could not be traced
 * to a source, a proportion or a rule.
 *
 * FIGURE-STYLE §2 allows one line of context per figure. These plates use a
 * door edge, a counter and a door edge again: the smallest mark that says
 * where the reader is standing. Teal appears only where the reader is being
 * told to go.
 *
 * Every scene is drawn floor to lintel at one scale, so the three figures are
 * the same size on the page. The widths differ, because a doorway and a
 * counter are not the same width — the page fixes the height instead.
 */

import { POSES } from './rig.mjs';
import { solvePlanted } from './balance.mjs';
import { renderFigure, PALETTE, OUTLINE_CM } from './render.mjs';

const f = (n) => +n.toFixed(2);
const CM_PER_PX = 0.5;
const TOP = -206;
const BOTTOM = 4;
const PAD = 6;

const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * Compose one scene. `marks` is everything that is not a figure — a door, a
 * counter — as [x0, x1] pairs, so the frame is cut from what is actually drawn
 * and never crops a heel or leaves a band of empty paper beside it.
 */
const scene = (label, figs, marks, extra) => {
  let minX = Infinity;
  let maxX = -Infinity;
  for (const [fig, dx] of figs) {
    minX = Math.min(minX, fig.box.minX + dx);
    maxX = Math.max(maxX, fig.box.minX + fig.box.W + dx);
  }
  for (const [x0, x1] of marks) {
    minX = Math.min(minX, x0);
    maxX = Math.max(maxX, x1);
  }
  const W = maxX - minX + PAD * 2;
  const H = BOTTOM - TOP;
  const px = W / CM_PER_PX;
  // A figure's stipple patterns live in its own defs. Assembling the scene
  // without them shipped three plates whose shading was referenced and never
  // defined: an unresolved paint server is not an error in SVG, the shape just
  // does not paint, so the halftone went missing and every other gate passed.
  const defs = figs.map(([fig]) => fig.defs).join('');
  const body = figs.map(([fig, dx]) => `<g transform="translate(${f(dx)} 0)">${fig.svg}</g>`).join('');
  return (
    `<svg class="figure" viewBox="${f(minX - PAD)} ${f(TOP)} ${f(W)} ${f(H)}" width="${f(px)}" height="${f((px * H) / W)}" ` +
    `role="img" aria-label="${esc(label)}" xmlns="http://www.w3.org/2000/svg" font-family="Jost, sans-serif">` +
    `<defs>${defs}</defs>` +
    `<rect x="${f(minX - PAD)}" y="${f(TOP)}" width="${f(W)}" height="${f(H)}" fill="${PALETTE.paper}"/>` +
    body + extra +
    `</svg>`
  );
};

/* A door edge: one jamb and the lintel it meets. Two rules, one corner — the
   smallest mark that reads as a way in. It carries the figure's own outline
   weight: a plate with one even outline, not a figure and a hairline. */
const door = (x, w, h = 200) =>
  `<path d="M${f(x)} 0 L${f(x)} ${f(-h)} L${f(x + w)} ${f(-h)}" fill="none" stroke="${PALETTE.ink}" stroke-width="${f(OUTLINE_CM)}" stroke-linejoin="miter"/>`;

/* The way out, along the floor. Teal means where you go and nothing else is
   teal (FIGURE-STYLE §2). */
const wayOut = (x0, x1, y = -3) =>
  `<path d="M${f(x0)} ${f(y)} L${f(x1)} ${f(y)}" stroke="${PALETTE.way}" stroke-width="1.7"/>` +
  `<path d="M${f(x1)} ${f(y)} l-8 -3.6 l0 7.2 z" fill="${PALETTE.way}"/>`;

/** run/choose-exit — "A woman walks toward an open doorway." */
function exitScene(label) {
  const fig = renderFigure(solvePlanted('woman', POSES.walk), { view: 62, look: 'woman', width: 300 });
  const dx = -fig.box.minX;
  const doorX = fig.box.W + 44;
  return scene(label, [[fig, dx]], [[doorX, doorX + 52]],
    door(doorX, 52) + wayOut(doorX - 36, doorX - 6));
}

/** run/crowd-help — "A woman speaks to a shop worker across a counter." */
function helpScene(label) {
  const woman = renderFigure(solvePlanted('woman', POSES.ask), { view: 68, look: 'woman', width: 300 });
  const worker = renderFigure(solvePlanted('other', POSES.listen), { view: 296, look: 'bystander', width: 300 });
  const dxW = -woman.box.minX;
  const dxB = woman.box.W + 34 - worker.box.minX;
  // The counter is one ruled line at counter height, and it crosses the
  // worker: that is what puts the worker behind it and the reader in front.
  // It used to stop at 62% of the worker's width, which left the rule ending
  // inside the torso — a junction with no meaning. It now runs across the whole
  // worker and out to the plate's own edge, so the worker stands behind a
  // counter that continues out of frame. The mark still defines the frame, so
  // the stroke is drawn to the edge minus half its weight: the rule touches the
  // edge without the frame clipping its end.
  const c0 = woman.box.W + 6;
  // the worker's right edge in scene coordinates, the way scene() measures it
  const right = dxB + worker.box.minX + worker.box.W;
  const c1 = right + PAD - OUTLINE_CM / 2;
  return scene(label, [[woman, dxW], [worker, dxB]], [[c0, right]],
    `<path d="M${f(c0)} ${f(-94)} L${f(c1)} ${f(-94)}" stroke="${PALETTE.ink}" stroke-width="${f(OUTLINE_CM)}"/>`);
}

/** after/emergency-call — "A woman speaks on a phone beside a building entrance." */
function callScene(label) {
  const fig = renderFigure(solvePlanted('woman', POSES.phone), { view: 58, look: 'woman', width: 300, phone: true });
  const dx = -fig.box.minX;
  const doorX = fig.box.W + 24;
  return scene(label, [[fig, dx]], [[doorX, doorX + 46]], door(doorX, 46));
}

const SCENES = { exit: exitScene, help: helpScene, call: callScene };

/** The scene for a practice panel, as an SVG string. */
export function practiceScene(panel, label) {
  const make = SCENES[panel];
  if (!make) throw new Error(`No practice scene called "${panel}"`);
  return make(label);
}

export const PRACTICE_PANELS = Object.keys(SCENES);
