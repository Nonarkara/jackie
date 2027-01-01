#!/usr/bin/env node
/**
 * The balance gate.
 *
 * Every figure plate in this project is drawn from a jointed rig. This file is
 * the check that the rig's poses are bodies that could actually stand where
 * they are drawn, and that the mechanics numbers the manual quotes come from
 * the solver rather than from anybody's memory.
 *
 * Run:  node tools/balance-check.mjs
 * Exit: 0 when every guard passes, 1 when any guard fails.
 *
 * Each guard is proved against a planted defect before it is believed: the
 * bottom of this file breaks the thing the guard watches and requires the guard
 * to notice. A guard that cannot fail is worse than none.
 */

import { solve, POSES } from '../src/figures/rig.mjs';
import { mechanicsPlate, MECHANICS_PLATES } from '../src/figures/mechanics.mjs';
import { sequenceFrames, SEQUENCE_NAMES } from '../src/figures/sequence.mjs';
import {
  SEGMENTS,
  validateSegments,
  validatePose,
  solveGrounded,
  solvePlanted,
  balance,
  balanceOf,
  tipping,
  pivotEdge,
  pushPoints,
  massKg,
  centreOfMass,
  LIMITS,
} from '../src/figures/balance.mjs';

const out = [];
let failed = 0;

function guard(name, problems) {
  const list = Array.isArray(problems) ? problems : [problems].filter(Boolean);
  if (list.length) {
    failed++;
    out.push(`FAIL  ${name}`);
    for (const p of list) out.push(`        ${p}`);
  } else {
    out.push(`ok    ${name}`);
  }
}

/* ------------------------------------------------- 1. the segment table */

guard('the segment table sums to one and cites its source', validateSegments());

/* ------------------------------------------------------ 2. the grounded poses */

// A pose declares which feet it plants (`plant` on the pose). `run` plants
// nothing — it is drawn in its flight phase — and `stride` plants the leading
// foot only. Everything else has to be able to stand.
const NOT_STANDING = new Set(['run', 'stride']);

const figures = ['man', 'woman', 'other'];
const poseProblems = [];
for (const figure of figures) {
  for (const name of Object.keys(POSES)) {
    const s = solvePlanted(figure, POSES[name]);
    const errs = validatePose(s, { standing: !NOT_STANDING.has(name) });
    for (const e of errs) poseProblems.push(`${figure}/${name}: ${e}`);
  }
}
guard('every planted pose is a body that could stand there', poseProblems);

/* ----------------------------------- 3. no foot is drawn below the floor */

const below = [];
for (const figure of figures) {
  for (const name of Object.keys(POSES)) {
    const s = solvePlanted(figure, POSES[name]);
    for (const [label, p] of [
      ['left heel', s.legL.heel],
      ['left toe', s.legL.toe],
      ['right heel', s.legR.heel],
      ['right toe', s.legR.toe],
    ]) {
      if (p.y < -0.5) below.push(`${figure}/${name}: the ${label} is ${(-p.y).toFixed(1)} cm below the floor`);
    }
  }
}
guard('no grounded pose puts a foot below the floor', below);

/* ------------------------------- 4. the standing poses carry their weight */

const falling = [];
for (const figure of figures) {
  for (const name of Object.keys(POSES)) {
    if (NOT_STANDING.has(name)) continue;
    const bal = balance(solvePlanted(figure, POSES[name]));
    if (!(bal.margin > 0)) falling.push(`${figure}/${name}: margin ${bal.margin.toFixed(1)} cm`);
  }
}
guard('every standing pose has its weight inside its base of support', falling);

/* ------------------------------- 4b. the frames the sequences actually draw */

// A sequence frame is a blend between two authored poses, so it is not in
// POSES and nothing above would ever look at it. The turn's first frame drew a
// shoe below the floor rule it was standing on, and the gate passed, because
// the gate only knew about poses somebody had written down.
const frameProblems = [];
for (const name of SEQUENCE_NAMES) {
  for (const [i, fr] of sequenceFrames(name).entries()) {
    const s = solvePlanted(fr.figure, fr.pose);
    for (const e of validatePose(s)) frameProblems.push(`${name} frame ${i}: ${e}`);
  }
}
guard('every sequence frame is a body that could stand there', frameProblems);

/* ------------------------------------- 5. the mechanics the manual quotes */

// These are the numbers the content is allowed to state. They are recomputed
// here on every run, so a change to the rig or the table cannot leave a stale
// figure in the copy.
const quoted = [];
const man = solvePlanted('man', POSES.stand);
const woman = solvePlanted('woman', POSES.stand);
const other = solvePlanted('other', POSES.stand);

for (const [label, s] of [['man', man], ['woman', woman], ['other', other]]) {
  const bal = balance(s);
  const pp = pushPoints(s);
  const atShoulder = tipping(s, { at: pp.shoulder, dir: { x: 0, z: 1 } });
  const atHip = tipping(s, { at: pp.hip, dir: { x: 0, z: 1 } });
  const sideways = tipping(s, { at: pp.shoulder, dir: { x: 1, z: 0 } });
  quoted.push({
    label,
    s,
    massKg: bal.massKg,
    comHeightCm: +bal.com.y.toFixed(1),
    marginCm: +bal.margin.toFixed(1),
    areaCm2: Math.round(bal.areaCm2),
    shoulderHeightCm: +atShoulder.heightCm.toFixed(0),
    hipHeightCm: +atHip.heightCm.toFixed(0),
    pushShoulderN: Math.round(atShoulder.criticalN),
    pushHipN: Math.round(atHip.criticalN),
    pushSidewaysN: Math.round(sideways.criticalN),
    ratioHipToShoulder: +(atHip.criticalN / atShoulder.criticalN).toFixed(2),
  });
}

/**
 * The three claims the manual makes out loud. Each is a statement about the
 * solver's own output, so a guard can check it; if the rig or the table changed
 * and a claim stopped being true, the build fails here rather than in the copy.
 */
const claims = [];

// Claim 1 — a push at the shoulder needs less force than the same push at the
// hip, for every figure. This is the "push high" lesson.
for (const q of quoted) {
  if (!(q.pushShoulderN < q.pushHipN)) {
    claims.push(`${q.label}: a shoulder push (${q.pushShoulderN} N) is not easier than a hip push (${q.pushHipN} N)`);
  }
}

// Claim 2 — the ratio of the two forces is the INVERSE ratio of the two
// heights, because the moment arm of a horizontal force about a floor-level
// edge is its height: F = m·g·d/h, so F_hip/F_shoulder = h_shoulder/h_hip.
// This is the check that the solver is really doing moment balance and not
// something that merely looks like it.
for (const q of quoted) {
  const expected = q.shoulderHeightCm / q.hipHeightCm;
  if (Math.abs(expected - q.ratioHipToShoulder) > 0.02) {
    claims.push(`${q.label}: hip/shoulder force ratio is ${q.ratioHipToShoulder} but the heights give ${expected.toFixed(2)}`);
  }
}

// Claim 3 — the sideways margin is set by stance width and by nothing else.
// The braced pose needs more force to be pushed sideways than the standing
// pose, and the same force to be pushed forward.
//
// This used to read "a sideways push is easier than a forward one, because a
// standing person's support is narrower across the feet than along them". That
// was an artefact of a rig that stacked the weight directly over the ankles:
// with the weight where a real standing person carries it the base of support
// is very nearly square, and the claim is false. The guard failed the moment
// the standing pose was corrected, which is exactly what it is for.
function stanceClaim(label, standing, braced) {
  const problems = [];
  const sb = balance(standing);
  const sp = pushPoints(standing);
  const standingSide = Math.round(tipping(standing, { at: sp.shoulder, dir: { x: 1, z: 0 }, bal: sb }).criticalN);
  const standingFwd = Math.round(tipping(standing, { at: sp.shoulder, dir: { x: 0, z: 1 }, bal: sb }).criticalN);
  const bb = balance(braced);
  const bp = pushPoints(braced);
  const bracedSide = Math.round(tipping(braced, { at: bp.shoulder, dir: { x: 1, z: 0 }, bal: bb }).criticalN);
  const bracedFwd = Math.round(tipping(braced, { at: bp.shoulder, dir: { x: 0, z: 1 }, bal: bb }).criticalN);
  if (!(bracedSide > standingSide)) {
    problems.push(`${label}: a braced stance (${bracedSide} N) is not harder to push sideways than standing (${standingSide} N)`);
  }
  if (Math.abs(bracedFwd - standingFwd) > 2) {
    problems.push(`${label}: a braced stance changed the forward push from ${standingFwd} N to ${bracedFwd} N — stance width must not move the front and back margins`);
  }
  return problems;
}

for (const q of quoted) {
  claims.push(...stanceClaim(q.label, q.s, solvePlanted(q.label, POSES.brace)));
}
guard('the three mechanics claims the manual states are true of the solver', claims);

// The pivot is the edge the push actually crosses. On this slanted strip the
// edge facing the push most directly is 10 away; the weight leaves after 1.
{
  const strip = { hull: [{ x: 0, z: -1 }, { x: 10, z: 9 }, { x: 10, z: 11 }, { x: 0, z: 1 }], projection: { x: 0.5, z: 0.5 } };
  const arm = pivotEdge(strip, { x: 0, z: 1 }).gravityArm;
  guard('a push on a slanted base is measured to the edge it crosses', Math.abs(arm - 1) < 1e-6 ? [] : [`expected 1, got ${arm}`]);
}

// The base of support has to reach the outer edge of each shoe, not its middle.
const soleProblems = [];
for (const s of [man, woman, other]) {
  const outer = Math.max(...balance(s).hull.map((h) => h.x)) - Math.max(s.legL.heel.x, s.legR.heel.x);
  if (outer < 4) soleProblems.push(`${s.figure}: support stops ${outer.toFixed(1)} cm outside the middle of the foot`);
}
guard('the base of support reaches the outer edge of the foot', soleProblems);

/* ---------------------------------------------- 6. the model is documented */

guard('the limits of the model are stated', LIMITS.length >= 4 ? [] : ['LIMITS is too short to be honest']);

/* --------------------------------- 7. every plate draws the whole figure */

// Three plates shipped cut at 144 cm on a figure whose neck base is 142.7 cm,
// leaving a 1.3 cm stub of neck above the collar — the half-drawn head their
// own comments were written to avoid. Nothing caught it, because every other
// guard here reads the solver or the page's geometry, and none of them asked
// whether the figure had been cut in a place a body cannot be cut. A plate that
// crops its figure has to say so; these do not crop at all.
const cropped = [];
for (const [name, spec] of Object.entries(MECHANICS_PLATES)) {
  if (spec.top != null) cropped.push(`${name}: cropped at ${spec.top} cm`);
}
guard('no plate crops its figure', cropped);

/* ------------------------------------------------ 8. the guard bites back */

// A guard that has never been seen red is not a guard. Each of these plants a
// defect and requires the matching check to notice it. If a plant stops being
// caught, this file fails — which is the only thing that keeps the guards above
// from quietly becoming decoration.
const bites = [];

function plant(name, problems) {
  if (problems.length) bites.push(`ok    planted: ${name} was caught`);
  else bites.push(`FAIL  planted: ${name} was NOT caught — the guard is decoration`);
}

// a segment table that has been edited so it no longer sums to one
{
  const broken = { ...SEGMENTS, thigh: { ...SEGMENTS.thigh, mass: 0.2 } };
  plant('a segment table that sums to 1.2', validateSegments(broken));
}

// a pose drawn with a foot under the floor
{
  const s = solve('man', { ...POSES.stand, rootY: -8 });
  plant('a figure drawn 8 cm into the floor', validatePose(s));
}

// a pose whose weight is outside its support — a body leaning past its toes
{
  const s = solvePlanted('man', { ...POSES.stand, spine: 40, legLfwd: -40, legRfwd: -40 });
  plant('a body leaning past its own feet', validatePose(s));
}

// a pose with no foot on the floor at all
{
  const s = solve('man', { ...POSES.stand, rootY: 30 });
  plant('a figure floating 30 cm off the floor', validatePose(s));
}

// a claim that is false: the same push at the knee must be harder than at the hip
{
  const bal = balance(man);
  const pp = pushPoints(man);
  const knee = tipping(man, { at: pp.knee, dir: { x: 0, z: 1 } });
  const hip = tipping(man, { at: pp.hip, dir: { x: 0, z: 1 } });
  if (knee.criticalN > hip.criticalN) bites.push('ok    planted: a knee push is harder than a hip push');
  else bites.push('FAIL  planted: a knee push is NOT harder than a hip push — the height law is broken');
  void bal;
}

// a stance claim that is false: a "braced" pose whose feet are closer together
// than the standing pose must be refused by the same comparison the guard runs
{
  const narrow = solvePlanted('man', { ...POSES.brace, legLout: 0, legRout: 0 });
  plant('a braced stance that is narrower than standing', stanceClaim('man', man, narrow));
}

// a sequence guard that walked an empty list would print "ok" forever
{
  const frames = sequenceFrames('turn');
  let threw = false;
  try {
    sequenceFrames('turn', { steps: 1 });
  } catch {
    threw = true;
  }
  if (frames.length >= 2 && threw) bites.push('ok    planted: a sequence with no frames is refused');
  else bites.push('FAIL  planted: the sequence guard would pass on an empty frame list');
}

// the solver must refuse a push at floor level rather than divide by nothing
{
  const bal = balance(man);
  let threw = false;
  try {
    tipping(man, { at: { x: 0, y: 0, z: 0 }, dir: { x: 0, z: 1 }, bal });
  } catch {
    threw = true;
  }
  if (threw) bites.push('ok    planted: a push at floor level is refused');
  else bites.push('FAIL  planted: a push at floor level was accepted');
}

// the solver must refuse a pose with no base of support rather than report a
// nonsense margin
{
  const s = solve('man', { ...POSES.stand, rootY: 30 });
  const bal = balance(s);
  if (bal.contacts.length === 0 && !Number.isFinite(bal.margin)) {
    bites.push('ok    planted: a floating figure reports no margin rather than a wrong one');
  } else {
    bites.push('FAIL  planted: a floating figure reported a margin');
  }
}

// a broken table must stop the solver, not quietly produce a wrong centre
{
  const broken = { ...SEGMENTS, trunk: { ...SEGMENTS.trunk, mass: 0.9 } };
  let threw = false;
  const original = SEGMENTS.trunk.mass;
  SEGMENTS.trunk.mass = 0.9;
  try {
    centreOfMass(man);
  } catch {
    threw = true;
  } finally {
    SEGMENTS.trunk.mass = original;
  }
  void broken;
  if (threw) bites.push('ok    planted: a broken segment table stops the solver');
  else bites.push('FAIL  planted: a broken segment table was accepted');
}

// a plate cut through the neck must be refused rather than drawn with a stub
{
  let threw = false;
  try {
    mechanicsPlate('pushBack', { top: 144 });
  } catch {
    threw = true;
  }
  if (threw) bites.push('ok    planted: a plate cut through the neck is refused');
  else bites.push('FAIL  planted: a plate cut through the neck was drawn with a neck stub');
}

for (const b of bites) {
  if (b.startsWith('FAIL')) failed++;
  out.push(b);
}

/* -------------------------------------------------------------- report */

console.log(out.join('\n'));
console.log('');
console.log('The mechanics the manual may quote (recomputed on every run):');
console.log('');
console.log('  figure  mass   COM    margin  support   shoulder  hip   push@shoulder  push@hip  push@side');
for (const q of quoted) {
  console.log(
    `  ${q.label.padEnd(7)} ${String(q.massKg).padStart(4)}kg ${String(q.comHeightCm).padStart(5)}cm ${String(q.marginCm).padStart(5)}cm ${String(q.areaCm2).padStart(6)}cm² ${String(q.shoulderHeightCm).padStart(6)}cm ${String(q.hipHeightCm).padStart(4)}cm ${String(q.pushShoulderN).padStart(9)}N ${String(q.pushHipN).padStart(8)}N ${String(q.pushSidewaysN).padStart(9)}N`,
  );
}
console.log('');
console.log(`mass basis: ${massKg('man').rule} [${massKg('man').source}]`);
console.log(`segment table: ${SEGMENTS.source}`);
console.log('');
console.log(failed ? `FAILED — ${failed} guard(s)` : 'PASS — every guard held, and every planted defect was caught');
process.exit(failed ? 1 : 0);
