/**
 * A jointed figure rig, in three dimensions.
 *
 * A pose is a set of joint angles, not a drawing. The same rig draws every
 * plate and every frame, so the reader is the same person on page 1 and page
 * 40, and a pose can be interpolated to make a step animate. Bone lengths come
 * from `measurements.mjs`; nothing here decides how long a femur is.
 *
 * The figure stands on the floor at the origin, faces +z, +x is its left and
 * +y is up, all in centimetres. A view is a yaw angle about the vertical axis:
 * 0 is the front view, 90 is a side view facing screen-right, and anything in
 * between is a three-quarter view. Because the body is resolved in three
 * dimensions and only projected at the end, the three-quarter head of the
 * anatomy plate is the same head as the front view of the running plate — not a
 * second drawing that happens to look similar.
 *
 * Angles are degrees. Limb angles are measured from straight down: `fwd`
 * swings the limb toward +z (the way the figure faces), `out` swings it
 * sideways, away from the midline. The elbow bends forward, the knee bends
 * backward, as on a body.
 */

import { landmarks } from './measurements.mjs';

const rad = (deg) => (deg * Math.PI) / 180;

/* ------------------------------------------------------------------ vectors */

export const v = (x, y, z) => ({ x, y, z });
const add = (a, b) => v(a.x + b.x, a.y + b.y, a.z + b.z);
const mul = (a, s) => v(a.x * s, a.y * s, a.z * s);
const cross = (a, b) =>
  v(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
const norm = (a) => {
  const l = Math.hypot(a.x, a.y, a.z) || 1e-9;
  return v(a.x / l, a.y / l, a.z / l);
};

/** Rodrigues rotation of `p` about `axis` by `ang` radians. */
function rotate(p, axis, ang) {
  const k = norm(axis);
  const c = Math.cos(ang);
  const s = Math.sin(ang);
  const kxp = cross(k, p);
  const kdp = k.x * p.x + k.y * p.y + k.z * p.z;
  return v(
    p.x * c + kxp.x * s + k.x * kdp * (1 - c),
    p.y * c + kxp.y * s + k.y * kdp * (1 - c),
    p.z * c + kxp.z * s + k.z * kdp * (1 - c),
  );
}

/**
 * Project a world point for a view. Returns screen x and y in centimetres
 * (y still up — the renderer flips it once, where the lettering is) and the
 * depth, which is how close the point is to the reader. Depth is what decides
 * which limb is drawn in front; it is never guessed from the pose.
 */
export function project(p, yawDeg = 0, pitchDeg = 0) {
  const a = rad(yawDeg);
  const c = Math.cos(a);
  const s = Math.sin(a);
  const x = p.x * c + p.z * s;
  const z = -p.x * s + p.z * c;
  if (!pitchDeg) return { x, y: p.y, z };
  // A camera looking down by `pitchDeg`. Without it the floor is seen exactly
  // edge-on, so anything drawn on the floor — the base of support above all —
  // collapses to a line and cannot be read as an area. A point further from
  // the reader rises on the screen, and a higher point comes closer.
  const t = rad(pitchDeg);
  const ct = Math.cos(t);
  const st = Math.sin(t);
  return { x, y: p.y * ct - z * st, z: z * ct + p.y * st };
}

/* -------------------------------------------------------------------- poses */

/** the neutral standing pose every other pose is described against */
export const STAND = {
  rootX: 0, rootY: 0, rootZ: 0, //  the whole figure: lift, shift, step
  spine: 0, //                    trunk pitch, + leans the way the figure faces
  lean: 0, //                     trunk side lean, + toward the figure's left
  head: 0, headTurn: 0, headTilt: 0, // pitch, yaw and roll of the head
  armLout: 8, armLfwd: 0, armLelbow: 8,
  armRout: 8, armRfwd: 0, armRelbow: 8,
  // A hand closed round an object is shorter than an open hand: the fingers
  // wrap instead of reaching. 1 is an open hand, 0.5 a hand holding a phone.
  handCurl: 1,
  legLout: 3, legLfwd: 0, legLknee: 0, legLfoot: 0,
  legRout: 3, legRfwd: 0, legRknee: 0, legRfoot: 0,
};

/**
 * Quiet standing is not a plumb line.
 *
 * Winter, Patla, Prince, Ishac & Gielo-Perczak (1998) measured that people
 * routinely stand with the centre of mass about 5 cm in front of the ankle
 * joints: the leg leans forward from the ankle, which is why a standing person
 * is already resting on their calves. A rig that stacks the leg vertically
 * puts the weight directly over the ankles instead — 0.3 cm in front, not
 * 5 — and every number that depends on where the weight sits comes out wrong:
 * the heel margin, the toe margin, and the ratio between them. The old
 * vertical stack claimed a push from the front needed 2.64 times the force of
 * a push from behind; measured against a real standing posture the ratio is
 * about 1.3, because the weight is nowhere near the heels.
 *
 * The leg is tilted back from the hip by `QUIET_LEAN_DEG` and the foot is
 * pitched by the same angle so the sole stays flat on the floor. A real
 * standing leg tilts at the ankle and the knee rather than as one straight
 * line from the hip; three or four degrees of straight tilt is a
 * simplification that puts the weight in the measured place, and `LIMITS` in
 * balance.mjs says so.
 *
 * Key: `winter-1998-stiffness-control-quiet-standing` in research/mechanics.md.
 */
export const QUIET_LEAN_DEG = 3.8;

/** the pose a person actually stands in — what `POSES.stand` and the other standing poses are built on */
export const QUIET_STAND = {
  ...STAND,
  legLfwd: -QUIET_LEAN_DEG, legRfwd: -QUIET_LEAN_DEG,
  // The foot is drawn square to the shank and then pitched, so the same angle
  // has to be taken back out or the sole tilts toe-down and the heel lifts.
  legLfoot: -QUIET_LEAN_DEG, legRfoot: -QUIET_LEAN_DEG,
};

/** Linear blend between two poses, for animation. */
export function blend(a, b, t) {
  const out = {};
  for (const k of Object.keys(STAND)) {
    const va = a[k] ?? STAND[k];
    const vb = b[k] ?? STAND[k];
    out[k] = va + (vb - va) * t;
  }
  return out;
}

/* -------------------------------------------------------------------- solve */

/**
 * Resolve a pose into joint positions in world centimetres.
 *
 * `sgn` is +1 for the figure's left limbs (which sit at +x) and -1 for its
 * right. Nothing here knows about the view: the renderer projects afterwards.
 */
export function solve(figureId, pose = STAND) {
  const L = landmarks(figureId);
  const p = { ...STAND, ...pose };

  // The trunk frame. Pitch leans it toward +z, lean tips it toward +x.
  const bodyUp = rotate(rotate(v(0, 1, 0), v(0, 0, 1), -rad(p.lean)), v(1, 0, 0), rad(p.spine));
  const bodyRight = rotate(rotate(v(1, 0, 0), v(0, 0, 1), -rad(p.lean)), v(1, 0, 0), rad(p.spine));
  const bodyFwd = rotate(rotate(v(0, 0, 1), v(0, 0, 1), -rad(p.lean)), v(1, 0, 0), rad(p.spine));

  const pelvis = v(p.rootX, L.hip.cm + p.rootY, p.rootZ);
  const chest = add(pelvis, mul(bodyUp, L.shoulder.cm - L.hip.cm));
  const neckBase = add(chest, mul(bodyUp, L.neckBase.cm - L.shoulder.cm));

  // The head frame: turned, then tilted, then pitched — in that order, so a
  // head turned to one side still nods about its own axis.
  let hUp = bodyUp;
  let hRight = rotate(bodyRight, bodyUp, rad(p.headTurn));
  let hFwd = rotate(bodyFwd, bodyUp, rad(p.headTurn));
  hUp = rotate(hUp, hFwd, rad(p.headTilt));
  hRight = rotate(hRight, hFwd, rad(p.headTilt));
  hUp = rotate(hUp, hRight, rad(p.head));
  hFwd = rotate(hFwd, hRight, rad(p.head));

  const chin = add(neckBase, mul(hUp, L.chin.cm - L.neckBase.cm));
  const headCentre = add(chin, mul(hUp, L.headHeight.cm / 2));
  const headTop = add(chin, mul(hUp, L.headHeight.cm));

  /** a limb direction in the body frame, from its two angles */
  const dir = (sgn, out, fwd) => {
    const o = rad(out);
    const f = rad(fwd);
    const lx = sgn * Math.sin(o);
    const ly = -Math.cos(o) * Math.cos(f);
    const lz = Math.cos(o) * Math.sin(f);
    return norm(add(add(mul(bodyRight, lx), mul(bodyUp, ly)), mul(bodyFwd, lz)));
  };

  const arm = (sgn, out, fwd, elbow) => {
    const shoulder = add(chest, mul(bodyRight, (sgn * L.shoulderGirdle.cm) / 2));
    const upper = dir(sgn, out, fwd);
    const elbowPt = add(shoulder, mul(upper, L.upperArm.cm));
    // The elbow bends forward: the axis is perpendicular to both the arm and
    // the way the figure faces. If the arm already points that way the cross
    // product vanishes, and the trunk's own axis is the fallback.
    let axis = cross(upper, bodyFwd);
    if (Math.hypot(axis.x, axis.y, axis.z) < 1e-6) axis = bodyRight;
    const fore = rotate(upper, axis, rad(elbow));
    const wrist = add(elbowPt, mul(fore, L.forearm.cm));
    const tip = add(wrist, mul(fore, L.handLength.cm * p.handCurl));
    return { shoulder, elbow: elbowPt, wrist, tip, upperDir: upper, foreDir: fore };
  };

  /**
   * A leg direction in the WORLD frame, from its two angles.
   *
   * Arms are swung relative to the trunk, which is what an arm does — you
   * reach with the shoulder, and a leaning trunk carries the arm with it. Legs
   * are not. A leg is driven by the pelvis and the floor, and its angle is
   * read against the vertical, not against a trunk that happens to be leaning.
   *
   * This was the cause of a real defect. With legs built in the trunk's frame,
   * a pose that leaned the trunk 18° forward turned a leg swung 22° back into
   * one swung 40° back, and because `solve` pins the pelvis at a fixed height
   * the trailing foot left the floor: `stride` drew its back heel 34.7 cm in
   * the air and 63.6 cm behind the hip, and `strike` and `escalate` drew
   * figures whose weight was outside their own base of support. See
   * `tools/balance-check.mjs`, which now refuses to let any of that ship again.
   */
  const dirWorld = (sgn, out, fwd) => {
    const o = rad(out);
    const f = rad(fwd);
    const lx = sgn * Math.sin(o);
    const ly = -Math.cos(o) * Math.cos(f);
    const lz = Math.cos(o) * Math.sin(f);
    return norm(v(lx, ly, lz));
  };

  const WORLD_RIGHT = v(1, 0, 0);
  const WORLD_FWD = v(0, 0, 1);

  const leg = (sgn, out, fwd, knee, foot) => {
    // The hip joints still sit on the pelvis, so a trunk that leans sideways
    // carries the hips with it; only the leg's own direction is world-relative.
    const hip = add(pelvis, mul(bodyRight, (sgn * L.hipJointSpacing.cm) / 2));
    const thigh = dirWorld(sgn, out, fwd);
    const kneePt = add(hip, mul(thigh, L.thigh.cm));
    // The knee bends backward, so the axis is taken against the facing.
    let axis = cross(thigh, mul(WORLD_FWD, -1));
    if (Math.hypot(axis.x, axis.y, axis.z) < 1e-6) axis = WORLD_RIGHT;
    const shank = rotate(thigh, axis, rad(knee));
    const ankle = add(kneePt, mul(shank, L.shank.cm));
    // The foot points forward and stays square to the shank, then pitches.
    let footDir = norm(mul(cross(WORLD_RIGHT, shank), -1));
    footDir = rotate(footDir, WORLD_RIGHT, rad(foot));
    const heel = add(add(ankle, mul(footDir, -L.footLength.cm * 0.26)), v(0, -L.ankle.cm, 0));
    const toe = add(add(ankle, mul(footDir, L.footLength.cm * 0.74)), v(0, -L.ankle.cm, 0));
    return { hip, knee: kneePt, ankle, heel, toe, thighDir: thigh, shankDir: shank, footDir };
  };

  return {
    figure: figureId,
    pose: p,
    L,
    frame: { up: bodyUp, right: bodyRight, fwd: bodyFwd },
    headFrame: { up: hUp, right: hRight, fwd: hFwd },
    pelvis, chest, neckBase, chin, headCentre, headTop,
    armL: arm(1, p.armLout, p.armLfwd, p.armLelbow),
    armR: arm(-1, p.armRout, p.armRfwd, p.armRelbow),
    legL: leg(1, p.legLout, p.legLfwd, p.legLknee, p.legLfoot),
    legR: leg(-1, p.legRout, p.legRfwd, p.legRknee, p.legRfoot),
  };
}

/**
 * Named poses. Angles only — the same rig draws them all.
 *
 * These describe what a body does, not what a technique is called. The text
 * that goes with a plate is written separately and sourced separately; a pose
 * is never evidence.
 *
 * Every pose below is checked by `tools/balance-check.mjs`, which refuses any
 * figure whose feet are off the floor, below it, or whose weight is outside
 * its own base of support. Several of these poses were re-authored on
 * 1 Jan 2027 after that gate found them physically impossible; where a value
 * carries a `lean`, it is the body shifting over its stance foot, which is
 * what a real stride does and what the solver needed to make the pose stand.
 */
export const POSES = {
  stand: QUIET_STAND,

  // Feet apart on purpose. The sideways margin of a standing body is set by how
  // far apart the feet are and by nothing else: the front and back margins do
  // not move. This is the pose the stance plate compares against `stand`, and
  // `tools/balance-check.mjs` checks the comparison it makes.
  brace: { ...QUIET_STAND, legLout: 9, legRout: 9 },

  // The body map needs the arms clear of the trunk so the landmarks on the
  // flank and the armpit are not hidden behind a forearm.
  map: { ...QUIET_STAND, armLout: 26, armRout: 26, armLelbow: 4, armRelbow: 4, legLout: 7, legRout: 7 },

  // Mid-stride, running. The near (right) leg reaches forward to land, the far
  // leg trails, the trunk leans into the run and the arms counter-swing.
  // `plant: []` — this is the flight phase, so no foot is meant to be down, and
  // `solvePlanted` will not pull the figure onto the floor to make it look
  // planted. See src/figures/balance.mjs.
  run: {
    plant: [],
    rootY: 2, spine: 18, head: -10,
    armLfwd: 52, armLelbow: 88, armLout: 8,
    armRfwd: -48, armRelbow: 84, armRout: 8,
    legRfwd: 52, legRknee: 58, legRfoot: 8,
    legLfwd: -34, legLknee: 62, legLfoot: 48,
  },

  // The first stride out of a standstill: weight forward, back foot leaving.
  // `plant: ['legR']` — the leading foot is down, the trailing one is lifting.
  stride: {
    plant: ['legR'],
    spine: 18, head: -6,
    armLfwd: -28, armLelbow: 50, armRfwd: 38, armRelbow: 62,
    legRfwd: 30, legRknee: 32, legRfoot: -6,
    // The trailing foot is pitched UP, not down: with the toe down the planted
    // leading foot put the trailing toe 10.5 cm through the floor.
    legLfwd: -18, legLknee: 14, legLfoot: -25,
  },

  // One short strike to the eyes, then the body is already turning away.
  strike: {
    spine: 7.5, lean: -3, head: -2,
    armRfwd: 84, armRelbow: 10, armRout: 4,
    armLfwd: -14, armLelbow: 24, armLout: 10,
    legRfwd: 16, legRknee: 10, legLfwd: -13.5, legLknee: 8,
  },

  // Turning to go: the strike arm is already dropping and the body is leaving.
  turn: {
    spine: 17.5, lean: -4, head: -10.5, headTurn: 30,
    armRfwd: 19, armRelbow: 46, armLfwd: -37, armLelbow: 60,
    legRfwd: 32, legRknee: 44, legLfwd: -23, legLknee: 16, legLout: 8.5,
  },

  // Hands up, open, at chest height — the de-escalating posture.
  handsUp: {
    ...QUIET_STAND,
    spine: -3, head: 3,
    armLout: 26, armRout: 26, armLfwd: 38, armRfwd: 38, armLelbow: 96, armRelbow: 96,
    legLout: 8, legRout: 8, legLknee: 6, legRknee: 6,
    // The foot is drawn square to the shank, so a bent knee tilts the sole
    // further and the pitch has to take the knee's 6° back out as well as the
    // standing lean's 3.8°. Solved against the rig, not eyeballed: at -3.8 the
    // heel rides 2.4 cm above the toe.
    legLfoot: -10, legRfoot: -10,
  },

  // Wrist held: the arm is pulled forward and across, the body drops weight.
  wristHeld: {
    spine: 10.5, lean: -5.5, head: -6,
    armRfwd: 62, armRelbow: 28, armRout: -8,
    armLfwd: -8, armLelbow: 16,
    legRfwd: 18, legRknee: 20, legLfwd: -14.5, legLknee: 12, legLfoot: -0.5,
  },

  // Mid-escalation, for the other person: one step closer, weight forward,
  // an arm out. Drawn from the escalation sequence in research/threat.md —
  // identity attack, influence attempts, threats, then the physical attack —
  // so this is the threat stage, not a caricature of drunkenness.
  escalate: {
    rootZ: 6, spine: 8, lean: -2, head: 8, headTilt: -5,
    armRfwd: 58, armRelbow: 22, armRout: 6,
    armLout: 16, armLfwd: -6, armLelbow: 34,
    legRfwd: 16, legRknee: 12, legLout: 5, legLfwd: -10, legLknee: 10,
  },

  // Asking someone for help: one arm out at chest height, open, the weight on
  // the front foot. The hand is empty — the plate is about the sentence, not
  // about an object.
  ask: {
    spine: 1.5, lean: -2, head: -2,
    armRfwd: 48, armRelbow: 64, armRout: 6,
    armLout: 10, armLfwd: 8, armLelbow: 18,
    legRfwd: 10, legRknee: 8, legLfwd: -8, legLknee: 4,
  },

  // Listening, for the person being asked: standing square, head turned a
  // little toward the speaker.
  listen: {
    ...QUIET_STAND,
    spine: -2, head: 2, headTurn: -14,
    armLout: 9, armRout: 9, armLelbow: 10, armRelbow: 10,
    legLout: 5, legRout: 5,
  },

  // A phone at the ear. The upper arm goes out and down, the elbow folds hard,
  // and the hand closes round the phone, so the fingertips land beside the ear
  // instead of past the head. Solved against the rig, not eyeballed: with an
  // open hand the same arm overshoots the ear by ten centimetres.
  phone: {
    ...QUIET_STAND,
    spine: 2, head: 4, headTilt: -6,
    armRout: 40, armRfwd: 8, armRelbow: 176, handCurl: 0.45,
    armLout: 10, armLfwd: -4, armLelbow: 14,
    legLout: 5, legRout: 5,
  },

  // Walking, not running: a stride you can keep up, arms swinging at the side.
  walk: {
    spine: 1.5, lean: -5.5, head: -2,
    armLfwd: -17, armLelbow: 18, armRfwd: 17, armRelbow: 22,
    legRfwd: 22, legRknee: 14, legRfoot: -4,
    legLfwd: -16, legLknee: 12, legLfoot: 6,
  },
};
