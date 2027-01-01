/**
 * The body map — one plate per target, drawn from content/bodymap.json.
 *
 * docs/FIGURE-STYLE.md §5 is the whole specification: the body, not the wound;
 * a named landmark, never a vague zone; one target per plate. This module is
 * the only thing that turns that data into a drawing, so a plate cannot be
 * drawn for a target whose evidence is missing — `validateBodyMap` refuses, and
 * every rule in it has been seen to fail on bad data before it was trusted.
 *
 * The plates the site uses are drawn here, in the build, from the same data the
 * review sheets are drawn from. A plate on a card and a plate on a sheet cannot
 * drift, because there is no second copy of the drawing to drift.
 */

import fs from 'node:fs';
import path from 'node:path';
import { POSES, project } from './rig.mjs';
import { solvePlanted } from './balance.mjs';
import { renderPlate, renderFigure, LANDMARKS, textEm } from './render.mjs';
import { FIGURES } from './measurements.mjs';
import { CHARACTERS } from './characters.mjs';

export const LANGS = ['en', 'th', 'zh', 'ko', 'ja'];

/**
 * The width a plate is drawn at, in CSS px — the narrowest column it will ever
 * sit in, which is a card on the smallest phone the project captures.
 *
 * At 320 CSS px the page padding (16 px each side) and the card padding (16 px
 * each side) leave 256 px, and the plate's own rule takes two more. An inline
 * SVG scales with its column, so a plate drawn wider than that would shrink its
 * own lettering under 13 px on that phone — the failure docs/FIGURE-STYLE.md §6
 * exists to prevent. Drawn at 252, the lettering is 13 px at 320 and grows on
 * every wider screen.
 */
export const PLATE_PX = 252;

/** a citation key, as research/*.md writes one */
const KEY = /^- `([a-z0-9][a-z0-9-]*)`\s*\|(.*)$/gm;
const DOI = /10\.\d{4,9}\/[^\s,\]]+/;

/**
 * Every citation key in research/, mapped to the file that defines it.
 *
 * A key may be cross-listed — the same work written out in two files — because
 * two bibliographies were compiled separately. It may not point at two different
 * works: that is a citation that would resolve to whichever file was read last,
 * and it throws. Cross-listings are returned so a caller can report them.
 */
export function researchKeys(root) {
  const dir = path.join(root, 'research');
  const keys = new Map();
  const crossListed = [];
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.md')).sort()) {
    const text = fs.readFileSync(path.join(dir, file), 'utf8');
    for (const m of text.matchAll(KEY)) {
      const doi = (s) => (s.match(DOI)?.[0] || '').toLowerCase().replace(/[.,]$/, '');
      if (keys.has(m[1])) {
        const first = keys.get(m[1]);
        const a = doi(first.body);
        const b = doi(m[2]);
        if (a && b && a !== b) {
          throw new Error(`citation key "${m[1]}" points at two different works: ${first.file} (${a}) and ${file} (${b})`);
        }
        crossListed.push({ key: m[1], files: [first.file, file] });
        continue;
      }
      keys.set(m[1], { file, body: m[2] });
    }
  }
  return { keys: new Map([...keys].map(([k, v]) => [k, v.file])), crossListed };
}

/** every card slug the book has planned */
export function cardSlugs(root) {
  const outline = JSON.parse(fs.readFileSync(path.join(root, 'content', 'outline.json'), 'utf8'));
  return new Set(outline.cards.map((c) => c.slug));
}

export function loadBodyMap(root) {
  return JSON.parse(fs.readFileSync(path.join(root, 'content', 'bodymap.json'), 'utf8'));
}

/**
 * How much lettering fits across a plate's window, in em.
 *
 * The lettering is 13 px at the displayed size whatever the scale, so the wider
 * the window in centimetres, the smaller the lettering is in centimetres and
 * the more of it fits. The answer is what the gloss is wrapped to.
 */
export function maxEmFor(box, px = PLATE_PX) {
  const w = box.w ?? box.W;
  if (!(w > 0)) throw new Error(`maxEmFor needs a width in centimetres, got ${JSON.stringify(box)}`);
  const cmPerPx = w / px;
  return Math.max(4, (w - 5) / (13 * cmPerPx));
}

/**
 * Wrap a gloss to the plate, in as few lines as it takes and never wider than
 * the plate holds.
 *
 * Two lines are preferred, split as evenly as the words allow; a gloss that
 * cannot fit in two is filled line by line instead. A script with no spaces to
 * break at — Chinese, Japanese — is cut after punctuation where there is any.
 */
export function wrapGloss(text, maxEm, maxLines = 3) {
  if (textEm(text) <= maxEm) return [text];
  const words = text.split(' ').filter(Boolean);
  if (words.length < 2) {
    const lines = [];
    let rest = text;
    while (rest.length) {
      if (textEm(rest) <= maxEm) {
        lines.push(rest);
        break;
      }
      let cut = 0;
      let w = 0;
      for (const ch of rest) {
        const cw = textEm(ch);
        if (w + cw > maxEm) break;
        w += cw;
        cut += ch.length;
      }
      const stops = [...rest.slice(0, cut).matchAll(/[、，。,.!?;：；]/g)].map((m) => m.index + 1).filter((i) => i >= cut * 0.5);
      if (stops.length) cut = stops[stops.length - 1];
      if (!cut) cut = 1;
      lines.push(rest.slice(0, cut));
      rest = rest.slice(cut);
    }
    return lines;
  }
  // The most even split into two lines that both fit; then into three. A greedy
  // fill would leave a single word alone on the last line, which is a widow the
  // reader's eye trips on.
  const joins = (from, to) => words.slice(from, to).join(' ');
  for (const k of [2, 3]) {
    let best = null;
    const cuts = [];
    const walk = (start, left) => {
      if (left === 0) {
        const lines = [];
        let from = 0;
        for (const c of cuts) {
          lines.push(joins(from, c));
          from = c;
        }
        lines.push(joins(from, words.length));
        if (lines.every((l) => textEm(l) <= maxEm)) {
          const d = Math.max(...lines.map(textEm)) - Math.min(...lines.map(textEm));
          if (!best || d < best.d) best = { d, lines };
        }
        return;
      }
      for (let i = start + 1; i <= words.length - left; i++) {
        cuts.push(i);
        walk(i, left - 1);
        cuts.pop();
      }
    };
    walk(0, k - 1); // k lines take k − 1 cuts
    if (best) return best.lines;
  }
  const lines = [];
  let cur = '';
  for (const word of words) {
    const next = cur ? `${cur} ${word}` : word;
    if (cur && textEm(next) > maxEm) {
      lines.push(cur);
      cur = word;
    } else cur = next;
  }
  if (cur) lines.push(cur);
  return lines.slice(0, maxLines);
}

/**
 * Every reason a body map may not be drawn.
 *
 * Returns the list rather than throwing, so a caller can print all of them at
 * once; an empty list is the only thing that lets a plate be drawn.
 */
export function validateBodyMap(data, { keys, slugs } = {}) {
  const errors = [];
  if (!data || !Array.isArray(data.targets) || !data.targets.length) return ['bodymap.json has no targets'];
  if (!Object.keys(FIGURES).includes(data.figure)) errors.push(`figure "${data.figure}" is not a measured figure`);
  if (data.look && !CHARACTERS[data.look]) errors.push(`look "${data.look}" is not a character the renderer knows`);
  if (!POSES[data.pose]) errors.push(`pose "${data.pose}" is not a pose the rig can solve`);

  const seen = new Set();
  for (const [i, t] of data.targets.entries()) {
    const id = t.card || `target ${i + 1}`;
    if (!t.card) errors.push(`${id}: no card`);
    else if (slugs && !slugs.has(t.card)) errors.push(`${id}: there is no card "${t.card}" in content/outline.json`);

    if (!t.landmark) errors.push(`${id}: no landmark`);
    else if (!LANDMARKS[t.landmark]) errors.push(`${id}: landmark "${t.landmark}" is not one the rig can place`);

    if (typeof t.view !== 'number' || !Number.isFinite(t.view)) errors.push(`${id}: view must be a number of degrees`);
    if (!t.box || !(t.box.w > 0) || !(t.box.h > 0)) errors.push(`${id}: box must be a width and a height in centimetres`);
    else if (t.box.w / t.box.h > 2.2 || t.box.h / t.box.w > 2.2) errors.push(`${id}: box ${t.box.w}×${t.box.h} cm is a strip, not a window`);

    for (const lang of LANGS) {
      if (!t.name?.[lang]) errors.push(`${id}: no name in ${lang}`);
      if (!t.gloss?.[lang]) errors.push(`${id}: no gloss in ${lang}`);
    }
    if (t.box?.w > 0 && t.name && t.gloss) {
      const max = maxEmFor(t.box);
      for (const lang of LANGS) {
        if (t.name[lang] && textEm(t.name[lang]) > max) errors.push(`${id}: the ${lang} name is ${textEm(t.name[lang]).toFixed(1)} em wide and the plate holds ${max.toFixed(1)}`);
        if (t.gloss[lang] && textEm(t.gloss[lang]) > max * 3) errors.push(`${id}: the ${lang} gloss is ${textEm(t.gloss[lang]).toFixed(1)} em wide and three lines hold ${(max * 3).toFixed(1)}`);
      }
    }

    if (!Array.isArray(t.sources) || !t.sources.length) errors.push(`${id}: no sources — a plate with no evidence is not drawn`);
    else if (keys) for (const k of t.sources) if (!keys.has(k)) errors.push(`${id}: source "${k}" is not in research/`);

    const pair = `${t.card}:${t.landmark}`;
    if (seen.has(pair)) errors.push(`${id}: ${pair} is drawn twice — one target per plate`);
    seen.add(pair);
  }
  return errors;
}

/**
 * The window a target is drawn in: the landmark at its centre, in centimetres,
 * and held inside the figure's own bounds so that no plate shows paper where
 * there is no body. A crown landmark centred in its window would otherwise
 * spend a third of the plate on the air above the head.
 */
export function windowFor(solved, view, landmark, box, bounds) {
  const p = project(landmark(solved, solved.L), view);
  let minX = p.x - box.w / 2;
  let minY = -p.y - box.h / 2;
  let W = box.w;
  let H = box.h;
  if (bounds) {
    const M = 3; // a margin of paper round the body, and no more
    const lo = { x: bounds.minX - M, y: bounds.minY - M };
    const hi = { x: bounds.minX + bounds.W + M, y: bounds.minY + bounds.H + M };
    W = Math.min(W, hi.x - lo.x);
    H = Math.min(H, hi.y - lo.y);
    minX = Math.max(lo.x, Math.min(minX, hi.x - W));
    minY = Math.max(lo.y, Math.min(minY, hi.y - H));
  }
  return { minX, minY, W, H };
}

/**
 * One plate, in one language.
 *
 * Returns the SVG and the width it was drawn at, so a caller can refuse a plate
 * that came out wider than the column it has to fit.
 */
export function plateFor(data, target, lang, opts = {}) {
  const px = opts.px ?? PLATE_PX;
  // The gate checks the planted solve; drawing the raw one meant a shipped card
  // could put a foot through the floor line the gate had already approved.
  const solved = solvePlanted(target.figure || data.figure, POSES[target.pose || data.pose]);
  const view = target.view ?? 0;
  const landmark = LANDMARKS[target.landmark];
  if (!landmark) throw new Error(`${target.card}: no landmark "${target.landmark}"`);
  const look = target.look || data.look || 'map';
  // the figure's own bounds, from a first drawing: the window is held inside them
  const bounds = renderFigure(solved, { view, look, width: 100 }).box;
  const window = windowFor(solved, view, landmark, target.box, bounds);
  const cmPerPx = window.W / px;
  const max = maxEmFor(window, px);
  if (!Number.isFinite(max)) throw new Error(`${target.card}: the plate has no usable width`);
  const name = target.name[lang];
  if (textEm(name) > max) throw new Error(`${target.card}.${lang}: the name is ${textEm(name).toFixed(1)} em wide and the plate holds ${max.toFixed(1)}`);
  const gloss = wrapGloss(target.gloss[lang], max);
  if (gloss.length > 3) throw new Error(`${target.card}.${lang}: the gloss needs ${gloss.length} lines and a plate carries three`);
  for (const line of gloss) {
    if (textEm(line) > max) throw new Error(`${target.card}.${lang}: a gloss line is ${textEm(line).toFixed(1)} em wide and the plate holds ${max.toFixed(1)}`);
  }
  const svg = renderPlate(solved, {
    view,
    look,
    window,
    cmPerPx,
    labelSide: 'below',
    label: `${name}: ${target.gloss[lang]}`,
    targets: [{ at: target.landmark, label: name, gloss, radius: target.radius }],
  });
  // The width the plate actually came out at, read back from the drawing rather
  // than assumed: renderPlate widens a plate whose lettering does not fit, and a
  // caller has to be able to see that.
  const drawn = +(svg.match(/width="([\d.]+)"/)?.[1] ?? NaN);
  return { svg, px: drawn, lines: [name, ...gloss], cmPerPx };
}
