#!/usr/bin/env node
/**
 * Pose repair — an authoring aid, not a gate.
 *
 * A pose in `src/figures/rig.mjs` is a set of joint angles, and nothing in the
 * rig forces those angles to describe a body that could stand. This tool takes
 * a pose that `tools/balance-check.mjs` rejects and searches for the nearest
 * pose it accepts, so a repair is a measured change rather than a guess.
 *
 * It prints the suggested angles and the size of the change. It does NOT write
 * to `rig.mjs`: a pose carries meaning — `strike` is a strike — and a search
 * that silently rewrote it would lose that. Somebody reads the delta and
 * decides.
 *
 * Run:  node tools/pose-repair.mjs [poseName ...]
 */

import { POSES, STAND } from '../src/figures/rig.mjs';
import { solvePlanted, validatePose, balance } from '../src/figures/balance.mjs';

const FIGURES = ['man', 'woman', 'other'];

/** the angles a repair may move, how far, and what moving it costs */
const KNOBS = {
  spine: [12, 1.5], lean: [8, 1.5], head: [10, 0.6],
  armLfwd: [24, 0.4], armRfwd: [24, 0.4],
  legLfwd: [18, 1.2], legRfwd: [18, 1.2],
  legLout: [8, 1], legRout: [8, 1],
  legLknee: [40, 0.8], legRknee: [40, 0.8],
  legLfoot: [40, 0.5], legRfoot: [40, 0.5],
};

/** a pose is a standing one when it declares both feet planted */
const isStanding = (pose) => (pose.plant ?? ['legL', 'legR']).length === 2;

/**
 * How bad a pose is, continuously, so a search has a gradient to climb.
 *
 * Every term is a real physical violation measured off the solved figure: a
 * foot under the floor, a planted foot floating, too few points bearing
 * weight, weight outside the base of support. Lower is better; zero means the
 * gate would accept it.
 */
function penalty(pose) {
  let total = 0;
  const standing = isStanding(pose);
  for (const figure of FIGURES) {
    const s = solvePlanted(figure, pose);
    const feet = [s.legL.heel, s.legL.toe, s.legR.heel, s.legR.toe];
    for (const p of feet) if (p.y < 0) total += -p.y * 3;

    const plant = pose.plant ?? ['legL', 'legR'];
    for (const side of plant) {
      const low = Math.min(s[side].heel.y, s[side].toe.y);
      if (low > 0.5) total += (low - 0.5) * 3;
    }

    if (!standing) continue;
    const bal = balance(s);
    const n = bal.contacts.length;
    if (n < 3) total += (3 - n) * 5;
    else if (!(bal.margin > 1)) total += (1 - bal.margin) * 2;
  }
  return total;
}

function cost(pose, original) {
  let c = 0;
  for (const [k, [, w]] of Object.entries(KNOBS)) {
    const d = (pose[k] ?? STAND[k]) - (original[k] ?? STAND[k]);
    c += w * d * d;
  }
  return c;
}

const LAMBDA = 0.02;
const score = (pose, original) => -penalty(pose) - LAMBDA * cost(pose, original);

function repair(original) {
  let best = { ...original };
  let bestScore = score(best, original);
  for (let round = 0; round < 40; round++) {
    let improved = false;
    for (const [knob, [range, ]] of Object.entries(KNOBS)) {
      for (const step of [16, 8, 4, 2, 1, 0.5]) {
        for (const sign of [-1, 1]) {
          const from = original[knob] ?? STAND[knob];
          const next = (best[knob] ?? STAND[knob]) + step * sign;
          if (Math.abs(next - from) > range) continue;
          const trial = { ...best, [knob]: next };
          const sc = score(trial, original);
          if (sc > bestScore + 1e-9) {
            best = trial;
            bestScore = sc;
            improved = true;
          }
        }
      }
    }
    if (!improved) break;
  }
  return best;
}

const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(POSES);

console.log('pose        before  after   cost   change');
const suggestions = [];
for (const name of names) {
  const original = POSES[name];
  if (!original) {
    console.log(`no pose "${name}"`);
    continue;
  }
  const before = penalty(original);
  const errs = [];
  for (const figure of FIGURES) {
    const s = solvePlanted(figure, original);
    for (const e of validatePose(s, { standing: isStanding(original) })) errs.push(`${figure}: ${e}`);
  }
  if (!errs.length && before === 0) {
    console.log(`${name.padEnd(11)} ok`);
    continue;
  }
  const fixed = repair(original);
  const after = penalty(fixed);
  const deltas = Object.keys(KNOBS)
    .map((k) => [k, (fixed[k] ?? STAND[k]) - (original[k] ?? STAND[k])])
    .filter(([, d]) => Math.abs(d) > 0.01)
    .map(([k, d]) => `${k} ${d > 0 ? '+' : ''}${d.toFixed(1)}`);
  const afterErrs = [];
  for (const figure of FIGURES) {
    const s = solvePlanted(figure, fixed);
    for (const e of validatePose(s, { standing: isStanding(fixed) })) afterErrs.push(`${figure}: ${e}`);
  }
  console.log(
    `${name.padEnd(11)} ${before.toFixed(1).padStart(6)} ${after.toFixed(1).padStart(6)} ${cost(fixed, original).toFixed(0).padStart(6)}   ${deltas.join(', ')}`,
  );
  for (const e of errs.slice(0, 2)) console.log(`            was: ${e}`);
  for (const e of afterErrs.slice(0, 2)) console.log(`            still: ${e}`);
  suggestions.push({ name, fixed, deltas });
}

console.log('');
console.log('A repair is a suggestion. Read the delta, decide whether the pose still');
console.log('means what it was drawn to mean, then edit src/figures/rig.mjs by hand.');
