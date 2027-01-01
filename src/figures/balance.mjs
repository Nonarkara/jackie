/**
 * Balance: where a body's weight is, where its feet are, and how much force it
 * takes to put it over.
 *
 * This module is the reason the manual can say "push high, not low" and mean
 * something. It computes three things from the same rig that draws the figures,
 * so a plate and its number cannot disagree:
 *
 *   1. the centre of mass, from published segment inertial properties;
 *   2. the base of support — the polygon the feet actually draw on the floor;
 *   3. the force that tips the body over an edge of that polygon.
 *
 * Nothing here is a rule of thumb. The segment table is a published
 * anthropometric one (see SEGMENTS), the polygon is the convex hull of the
 * contact points the rig solved, and the tipping force is a moment balance.
 * What is NOT modelled is stated in LIMITS, because a number a reader trusts
 * in an emergency has to be a number that was earned.
 *
 * The one assumption worth naming: the body is treated as a rigid linkage that
 * does not step. A real person takes a step long before the static threshold,
 * which is why the manual teaches a push to *create a step*, not to throw
 * anyone. See LIMITS.
 */

import { solve } from './rig.mjs';
import { FIGURES, landmarks } from './measurements.mjs';

const G = 9.80665; // m/s², standard gravity

/**
 * Segment inertial properties.
 *
 * Mass fraction and centre-of-mass location from David A. Winter,
 * *Biomechanics and Motor Control of Human Movement*, Table 4.1 (the Dempster
 * 1955 data), the table every whole-body mechanics calculation in the
 * literature is built on. `com` is the fraction of the segment's length from
 * its proximal joint to its distal end, measured from the proximal joint.
 *
 * The fractions sum to 1.000, which `validateSegments` enforces — a table that
 * has been edited into not summing to one is the single most likely way this
 * file would silently start lying.
 *
 * `key` is the citation key in research/mechanics.md.
 */
export const SEGMENTS = {
  key: 'winter-2009-biomechanics-motor-control',
  source: 'Winter, D. A. (2009). Biomechanics and Motor Control of Human Movement (4th ed.). Table 4.1, anthropometric data (Dempster, 1955).',
  // Head and neck. Winter's table reports the centre of mass at 1.00 of a
  // segment whose distal endpoint is not the vertex of the head, so the value
  // cannot be applied to this rig's neckBase→headTop segment directly. The
  // rig knows where the head's geometric centre is, and that is used instead.
  // `headComSensitivity` reports what that substitution is worth. This is the
  // only segment not taken straight from the table.
  head: { mass: 0.081, com: null, from: 'neckBase', to: 'headCentre', note: 'centre of mass taken at the head\'s geometric centre, not at Winter\'s 1.00 — see headComSensitivity' },
  trunk: { mass: 0.497, com: 0.5, from: 'neckBase', to: 'pelvis' },
  upperArm: { mass: 0.028, com: 0.436, from: 'shoulder', to: 'elbow' },
  forearm: { mass: 0.016, com: 0.43, from: 'elbow', to: 'wrist' },
  hand: { mass: 0.006, com: 0.506, from: 'wrist', to: 'tip' },
  thigh: { mass: 0.1, com: 0.433, from: 'hip', to: 'knee' },
  shank: { mass: 0.0465, com: 0.433, from: 'knee', to: 'ankle' },
  foot: { mass: 0.0145, com: 0.5, from: 'heel', to: 'toe' },
};

/** the eleven segments, in the order they are summed */
const SEGMENT_NAMES = ['head', 'trunk', 'upperArm', 'forearm', 'hand', 'thigh', 'shank', 'foot'];
const PAIRED = ['upperArm', 'forearm', 'hand', 'thigh', 'shank', 'foot'];

/**
 * Body mass, in kilograms.
 *
 * Neither lead figure's mass was measured; the project's anthropometry records
 * stature and the population's mass, not an individual's. The rule used here is
 * the population mean BMI for the figure's sex, applied to the figure's own
 * stature — the same scaling assumption measurements.mjs makes for every other
 * derived landmark, and flagged the same way. It is an assumption, not a
 * measurement, and `massBasis` says so.
 */
const POPULATION_BMI = {
  // SizeThailand national 3D survey means, as recorded in research/anthropometry.md
  // (srichaikul-charoensiriwath-2009-sizethailand): male 169.46 cm / 68.83 kg,
  // female 157.0 cm / 57.4 kg.
  male: 68.83 / (1.6946 ** 2),
  female: 57.4 / (1.57 ** 2),
  key: 'srichaikul-charoensiriwath-2009-sizethailand',
};

export function massKg(figureId) {
  const fig = FIGURES[figureId];
  if (!fig) throw new Error(`no figure "${figureId}"`);
  const bmi = POPULATION_BMI[fig.sex];
  const kg = bmi * (fig.stature / 100) ** 2;
  return {
    kg: +kg.toFixed(1),
    basis: 'derived',
    rule: `population mean BMI for ${fig.sex} adults (${bmi.toFixed(2)} kg/m²) applied to a stature of ${fig.stature} cm`,
    source: POPULATION_BMI.key,
  };
}

/* ------------------------------------------------------------------ helpers */

const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t });

/** the two points a segment runs between, for one side of the body */
function endpoints(solved, name, side) {
  const s = solved;
  switch (name) {
    case 'head':
      return [s.neckBase, s.headCentre];
    case 'trunk':
      return [s.neckBase, s.pelvis];
    case 'upperArm':
      return [s[side].shoulder, s[side].elbow];
    case 'forearm':
      return [s[side].elbow, s[side].wrist];
    case 'hand':
      return [s[side].wrist, s[side].tip];
    case 'thigh':
      return [s[side].hip, s[side].knee];
    case 'shank':
      return [s[side].knee, s[side].ankle];
    case 'foot':
      return [s[side].heel, s[side].toe];
    default:
      throw new Error(`no segment "${name}"`);
  }
}

/**
 * Every reason the segment table may not be used.
 *
 * Returns a list rather than throwing, so a caller can print all of them at
 * once. An empty list is the only thing that lets a number be published.
 */
export function validateSegments(table = SEGMENTS) {
  const errors = [];
  let total = 0;
  for (const name of SEGMENT_NAMES) {
    const seg = table[name];
    if (!seg) {
      errors.push(`no segment "${name}"`);
      continue;
    }
    if (!(seg.mass > 0)) errors.push(`${name}: mass ${seg.mass} is not a positive fraction`);
    if (seg.com !== null && !(seg.com >= 0 && seg.com <= 1)) {
      errors.push(`${name}: centre of mass at ${seg.com} is outside the segment`);
    }
    total += seg.mass * (PAIRED.includes(name) ? 2 : 1);
  }
  if (Math.abs(total - 1) > 1e-9) {
    errors.push(`the mass fractions sum to ${total.toFixed(6)}, not to 1 — the table has been edited`);
  }
  if (!table.key) errors.push('the table cites no source');
  return errors;
}

/**
 * What the head's centre-of-mass substitution costs.
 *
 * Winter's Table 4.1 puts the head-and-neck centre at 1.00 of a segment this
 * rig does not have, so `SEGMENTS.head` takes the head's geometric centre
 * instead. A guess inside a published table has to say what it is worth, and
 * this file used to promise a `headComSensitivity` that was never written.
 *
 * This moves the head's centre to the chin and to the crown — the lowest and
 * the highest a head-and-neck centre could plausibly sit — and reports how far
 * the whole-body centre of mass moves. The head is 8.1% of the body's mass, so
 * the answer is a couple of centimetres, and the page's one printed centre-of-
 * mass height sits inside that band rather than on a knife edge.
 */
export function headComSensitivity(solved) {
  const parts = segmentsOf(solved);
  const head = parts.find((p) => p.name === 'head');
  const sum = (at) => {
    let m = 0;
    let y = 0;
    for (const p of parts) {
      const point = p === head ? at : p.at;
      m += p.mass;
      y += p.mass * point.y;
    }
    return y / m;
  };
  const centre = sum(head.at);
  const chin = sum(solved.chin);
  const crown = sum(solved.headTop);
  return {
    centreCm: +centre.toFixed(1),
    chinCm: +chin.toFixed(1),
    crownCm: +crown.toFixed(1),
    rangeCm: +(crown - chin).toFixed(1),
    fractionOfStature: +(centre / (solved.L.stature?.cm ?? solved.headTop.y)).toFixed(3),
  };
}

/* ------------------------------------------------------ centre of mass */

function segmentsOf(solved) {
  const out = [];
  for (const name of SEGMENT_NAMES) {
    const seg = SEGMENTS[name];
    // An arm or a leg exists twice; the trunk and the head once. Which sides a
    // segment lives on is decided by the segment, not by the pose.
    const sides = ['upperArm', 'forearm', 'hand'].includes(name)
      ? ['armL', 'armR']
      : ['thigh', 'shank', 'foot'].includes(name)
        ? ['legL', 'legR']
        : [null];
    for (const side of sides) {
      const [a, b] = endpoints(solved, name, side);
      // A centre of mass given as null is placed at `to` — see SEGMENTS.head.
      const at = seg.com === null ? b : lerp(a, b, seg.com);
      out.push({ name, side, mass: seg.mass, at, from: a, to: b });
    }
  }
  return out;
}

/**
 * The centre of mass of a solved pose, in centimetres, in the rig's frame.
 *
 * Returns the point, the per-segment table that produced it, and the mass it
 * was computed for — so a plate can be checked against its own arithmetic
 * instead of against a number somebody remembered.
 */
export function centreOfMass(solved, opts = {}) {
  const errors = validateSegments();
  if (errors.length) throw new Error(`balance: the segment table is not usable — ${errors.join('; ')}`);
  const parts = segmentsOf(solved);
  let m = 0;
  let x = 0;
  let y = 0;
  let z = 0;
  for (const p of parts) {
    m += p.mass;
    x += p.mass * p.at.x;
    y += p.mass * p.at.y;
    z += p.mass * p.at.z;
  }
  const com = { x: x / m, y: y / m, z: z / m };
  const body = opts.massKg ?? massKg(solved.figure).kg;
  return { com, parts, fractionSum: m, massKg: body };
}

/* ------------------------------------------------------ base of support */

/** how far above the floor a sole point may be and still count as bearing weight */
export const CONTACT_TOLERANCE_CM = 3;

const FIGURES_BREADTH = (figure) => landmarks(figure).footBreadth.cm;

/** how many points along each sole are sampled when the base of support is built */
export const SOLE_SAMPLES = 10;

/**
 * The points where the body is resting on the floor.
 *
 * A foot is a solid object, not a heel and a toe. Sampling the sole gives a
 * foot that is up on its ball a real — and small — patch of support, which is
 * what it actually has; treating it as a single point would report a body
 * standing on its toes as having no base of support at all, and would push
 * every such pose toward being drawn flat-footed when flat feet are not what
 * the pose is about.
 *
 * The tolerance is the thickness of a shoe and a sole. A foot that has been
 * lifted clear of the ground by the pose contributes nothing.
 */
export function contacts(solved, tolerance = CONTACT_TOLERANCE_CM, samples = SOLE_SAMPLES) {
  const out = [];
  for (const side of ['legL', 'legR']) {
    const { heel, toe } = solved[side];
    // A sole has two edges. Sampling only its centre line put the edge of the
    // base of support down the middle of each shoe and understated every
    // sideways margin by half a foot.
    const len = Math.hypot(toe.x - heel.x, toe.z - heel.z) || 1;
    const half = FIGURES_BREADTH(solved.figure) / 2;
    const ox = ((toe.z - heel.z) / len) * half;
    const oz = (-(toe.x - heel.x) / len) * half;
    for (let i = 0; i <= samples; i++) {
      const t = i / samples;
      const p = {
        x: heel.x + (toe.x - heel.x) * t,
        y: heel.y + (toe.y - heel.y) * t,
        z: heel.z + (toe.z - heel.z) * t,
      };
      if (p.y <= tolerance) {
        const part = i === 0 ? 'heel' : i === samples ? 'toe' : 'sole';
        for (const k of [-1, 1]) out.push({ x: p.x + ox * k, y: p.y, z: p.z + oz * k, side, part, t });
      }
    }
  }
  return out;
}

/**
 * Convex hull of a set of floor points, counter-clockwise.
 *
 * Monotone chain. The base of support of a standing body is the convex hull of
 * its contact points, not the outline of the feet — the space between the feet
 * is support, because a rigid body on two feet behaves as if it stood on one
 * plate.
 */
export function convexHull(points) {
  const pts = points.map((p) => ({ x: p.x, z: p.z })).sort((a, b) => a.x - b.x || a.z - b.z);
  if (pts.length < 3) return pts;
  const cross = (o, a, b) => (a.x - o.x) * (b.z - o.z) - (a.z - o.z) * (b.x - o.x);
  const lower = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper = [];
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}

/**
 * Signed distance from a floor point to a convex polygon.
 *
 * Positive inside, negative outside, in centimetres. The value is the shortest
 * perpendicular distance to any edge, which for a point inside a convex polygon
 * is the distance to the nearest edge — the margin the body has before it goes
 * over that edge.
 */
export function signedDistance(p, hull) {
  if (hull.length < 3) return -Infinity;
  let best = Infinity;
  let inside = true;
  for (let i = 0; i < hull.length; i++) {
    const a = hull[i];
    const b = hull[(i + 1) % hull.length];
    const ex = b.x - a.x;
    const ez = b.z - a.z;
    const len = Math.hypot(ex, ez) || 1e-9;
    // outward normal for a counter-clockwise hull in the (x, z) plane
    const nx = ez / len;
    const nz = -ex / len;
    const d = (p.x - a.x) * nx + (p.z - a.z) * nz;
    if (d > 0) inside = false;
    best = Math.min(best, Math.abs(d));
  }
  return inside ? best : -best;
}

/* ---------------------------------------------------------------- balance */

/**
 * Everything the manual needs to say about one pose's balance.
 *
 * `margin` is the signed distance from the centre-of-mass projection to the
 * nearest edge of the base of support, in centimetres. Positive means the
 * weight is inside the support and the pose is self-supporting; negative means
 * the pose cannot be held without a step, a lean or a hand on something.
 */
export function balance(solved, opts = {}) {
  const { com, parts, massKg: kg } = centreOfMass(solved, opts);
  const pts = contacts(solved, opts.tolerance);
  const hull = convexHull(pts);
  const projection = { x: com.x, z: com.z };
  const margin = hull.length >= 3 ? signedDistance(projection, hull) : -Infinity;
  let area = 0;
  for (let i = 0; i < hull.length; i++) {
    const a = hull[i];
    const b = hull[(i + 1) % hull.length];
    area += a.x * b.z - b.x * a.z;
  }
  return {
    figure: solved.figure,
    com,
    projection,
    contacts: pts,
    hull,
    margin,
    areaCm2: Math.abs(area) / 2,
    heightCm: com.y,
    massKg: kg,
    weightN: kg * G,
    parts,
  };
}

/* ---------------------------------------------------------------- tipping */

/**
 * The edge a body tips over when it is pushed in a direction.
 *
 * A steady push moves the point the floor pushes back at straight along the
 * push. The body goes over when that point reaches the boundary, so the pivot
 * is the edge a ray from the centre-of-mass projection leaves through, and
 * `gravityArm` is the distance along that ray.
 *
 * This used to pick the edge whose normal pointed most nearly along the push.
 * On a square stance that is the same edge. On a slanted base, mid-stride, it
 * is a short edge off to one side, and the force came out wrong.
 */
export function pivotEdge(bal, dir) {
  const len = Math.hypot(dir.x, dir.z);
  if (!(len > 0)) throw new Error('a push needs a direction');
  const d = { x: dir.x / len, z: dir.z / len };
  let best = null;
  for (let i = 0; i < bal.hull.length; i++) {
    const a = bal.hull[i];
    const b = bal.hull[(i + 1) % bal.hull.length];
    const l = Math.hypot(b.x - a.x, b.z - a.z) || 1e-9;
    const n = { x: (b.z - a.z) / l, z: -(b.x - a.x) / l };
    const align = n.x * d.x + n.z * d.z;
    if (align <= 1e-9) continue; // the push runs along this edge, or away from it
    const inside = -((bal.projection.x - a.x) * n.x + (bal.projection.z - a.z) * n.z);
    const arm = inside / align;
    if (!best || arm < best.gravityArm) best = { a, b, normal: n, align, gravityArm: arm };
  }
  if (!best) throw new Error('the pose has no base of support to tip over');
  return best;
}

/**
 * How much horizontal force it takes to put a body over.
 *
 * A horizontal force F applied at height h above the floor turns the body
 * about the pivot edge with a moment of F·h — the moment arm of a horizontal
 * force about a floor-level axis is the height it is applied at, wherever it is
 * applied along the body. The body's own weight resists with m·g·d, where d is
 * the distance from the pivot edge to the centre-of-mass projection. The body
 * goes over when the first exceeds the second:
 *
 *     F_crit = m · g · d / h
 *
 * The point of the formula, and the reason the manual teaches it: **h is in the
 * numerator of the required force's denominator.** Doubling the height at
 * which you push halves the force you need. Pushing a shoulder is worth twice
 * a push at the hip, and a push at the hip is worth nothing at all against a
 * braced, wide-stanced person — which is why the second half of the lesson is
 * that d is what you actually change. A person whose weight is 3 cm inside
 * their support needs a twentieth of the force of a person whose weight is
 * 60 cm inside it.
 *
 * `at` is a point on the body in the rig's frame; `dir` is a horizontal
 * direction. Both are returned in the result so a caller can draw them.
 */
export function tipping(solved, { at, dir, bal = balance(solved), massKg: kg = bal.massKg } = {}) {
  const edge = pivotEdge(bal, dir);
  const h = at.y - Math.min(...bal.contacts.map((c) => c.y));
  // A push below ankle height cannot put a body over: the moment arm of a
  // horizontal force about a floor-level edge is the height it is applied at, so
  // at the floor the force required is infinite. The threshold is 1 cm rather
  // than 0 because grounding leaves floating-point noise of the order of
  // 1e-15 cm, and `h > 0` would accept a push at the floor as a real one.
  if (!(h > 1)) {
    throw new Error(`a push ${h.toFixed(2)} cm above the floor cannot tip anything over`);
  }
  const restoring = kg * G * edge.gravityArm; // N·cm
  const criticalN = restoring / h;
  return {
    edge,
    heightCm: h,
    gravityArmCm: edge.gravityArm,
    restoringNcm: restoring,
    criticalN,
    criticalKgf: criticalN / G,
    massKg: kg,
    at,
    dir,
    /** true when the weight is already outside the pivot edge: the pose is falling */
    alreadyFalling: edge.gravityArm < 0,
    /**
     * What a force of this size is, in words a reader can hold. A newton is
     * about the weight of a 100 g apple; a push of 50 N is a firm shove.
     */
    note:
      edge.gravityArm < 0
        ? 'the weight is already past this edge — no push is needed'
        : `a force of ${criticalN.toFixed(0)} N (about ${(criticalN / G).toFixed(1)} kg on a scale) at ${h.toFixed(0)} cm is where this body starts to go over`,
  };
}

/* ------------------------------------------------------------------ limits */

/**
 * What this model does not do. Read this before quoting any number from it.
 */
export const LIMITS = [
  'The segment table is Winter\'s Table 4.1, which is Dempster\'s 1955 cadaver data and is not split by sex. The woman is therefore computed with a male-derived table. research/mechanics.md records de Leva (1996) as the sex-specific alternative; it re-references the segment centres to joint centres, so its rows must not be blended with Winter\'s. Switching the woman to de Leva is a real fidelity improvement and is not done here.',
  'The whole-body centre of mass is computed at 0.586 of stature, and research/mechanics.md quotes the literature at roughly 0.55–0.57. The two are not reconciled here. Moving the head\'s centre between the chin and the crown — the most the head substitution can be worth — moves the answer by 1.9 cm, which does not close the gap. The height is printed on the weight plate; no force on the page depends on it, because a tipping force is set by the height the push is applied at, not by the height of the centre of mass.',
  'The standing pose leans the whole leg back from the hip by 3.8° to put the weight where Winter et al. (1998) measured it, about 5 cm in front of the ankles. A real standing leg tilts at the ankle and the knee, not as one straight line from the hip. The simplification puts the weight in the measured place and leaves the rest of the posture approximate.',
  'The body is a rigid linkage. It does not bend at the waist, absorb with the ankle, or lean into the push.',
  'The body does not step. In the literature a standing adult takes a step well before the static tipping threshold is reached, which is the whole reason a push buys distance rather than a throw. The number here is the threshold at which the body must step or fall, not the force that produces a fall.',
  'The mass of the two lead figures is derived from a population mean BMI, not measured. A real person 10 kg heavier needs 15% more force.',
  'Friction is not modelled: the feet are assumed to hold. On a wet or loose floor a push large enough to slide the feet never reaches the tipping threshold at all.',
  'Each foot is a rectangle as wide as its widest part (0.39 of its length, from male samples). A real foot narrows at the heel, so the sideways figures are on the high side.',
  'The force is horizontal and steady. A real shove is a short impulse, and the body resists a short impulse better than a steady force.',
];

/** the named points a push can be applied at, for content and for plates */
export function pushPoints(solved) {
  return {
    head: solved.headCentre,
    shoulder: solved.chest,
    chest: lerp(solved.chest, solved.pelvis, 0.25),
    hip: solved.pelvis,
    knee: solved.legR.knee,
  };
}

/* ------------------------------------------------------------- convenience */

/** solve a named pose and report its balance in one call */
export function balanceOf(figureId, pose, opts = {}) {
  return balance(solve(figureId, pose), opts);
}

/* --------------------------------------------------------------- grounding */

/**
 * Solve a pose with the body resting on the floor rather than through it.
 *
 * `solve` places the pelvis at a fixed height and hangs everything from it, so
 * a pose that swings a leg back leaves that foot in the air and a pose that
 * bends the knees pushes the feet below the floor. Neither is a drawing a
 * reader can trust. This lifts the whole figure by exactly the amount needed to
 * put its lowest foot point on the floor, and changes nothing else — every
 * joint keeps the angle it was given.
 *
 * It does NOT make a bad pose good. A pose whose trailing foot is thirty
 * centimetres in the air is still floating after grounding; `validatePose`
 * says so. Grounding removes penetration, not an impossible pose.
 */
export function solveGrounded(figureId, pose) {
  const first = solve(figureId, pose);
  const feet = [first.legL.heel, first.legL.toe, first.legR.heel, first.legR.toe];
  const lowest = Math.min(...feet.map((p) => p.y));
  if (Math.abs(lowest) < 1e-6) return first;
  return solve(figureId, { ...first.pose, rootY: (first.pose.rootY ?? 0) - lowest });
}

/** how far below the floor a foot point may sit before it is called a penetration */
export const FLOOR_TOLERANCE_CM = 0.5;

/** how far above the floor a foot point may be and still count as bearing weight */
const PLANT_TOLERANCE_CM = 0.5;

const footLow = (leg) => Math.min(leg.heel.y, leg.toe.y);

/**
 * Solve a pose with the declared feet actually on the floor.
 *
 * `solve` hangs the legs from a pelvis at a fixed height, so a pose with the
 * legs at different angles cannot have both feet on the ground: whichever foot
 * is lower defines the floor and the other one floats. A real body closes that
 * gap by bending the knee of the lower leg. This does the same: it raises the
 * lower foot by increasing that leg's knee bend until the two feet are level,
 * then grounds the figure.
 *
 * A pose declares which feet it means to plant (`plant` on the pose, defaulting
 * to both). `run` plants nothing, because a run is drawn in its flight phase;
 * `stride` plants the leading foot only, because the trailing foot is leaving
 * the ground. A pose that plants a foot and then floats it is a defect, and
 * `validatePose` refuses it.
 */
export function solvePlanted(figureId, pose) {
  const plant = pose.plant ?? ['legL', 'legR'];

  // A pose that plants nothing is in the air — a run in its flight phase. It is
  // lifted off the floor if it would otherwise cut through it, and is never
  // pulled down onto it, because pulling it down would draw a flight as a stand.
  if (plant.length === 0) {
    const s = solve(figureId, pose);
    const lowest = Math.min(footLow(s.legL), footLow(s.legR));
    return lowest < 0 ? solve(figureId, { ...s.pose, rootY: (s.pose.rootY ?? 0) - lowest }) : s;
  }

  // One foot planted, the other leaving the ground: put the planted foot down.
  if (plant.length === 1) {
    const s = solve(figureId, pose);
    const low = footLow(s[plant[0]]);
    return solve(figureId, { ...s.pose, rootY: (s.pose.rootY ?? 0) - low });
  }

  const first = solve(figureId, pose);
  const [a, b] = plant;
  const ya = footLow(first[a]);
  const yb = footLow(first[b]);
  if (Math.abs(ya - yb) <= PLANT_TOLERANCE_CM) return solveGrounded(figureId, pose);

  // The lower foot has to come up to meet the higher one, by bending its knee.
  const lowSide = ya < yb ? a : b;
  const lowKey = lowSide === 'legL' ? 'legLknee' : 'legRknee';
  const target = Math.max(ya, yb);
  const base = first.pose[lowKey] ?? 0;

  let best = null;
  for (let add = 0; add <= 110; add += 0.5) {
    const trial = { ...first.pose, [lowKey]: base + add };
    const s = solve(figureId, trial);
    const err = Math.abs(footLow(s[lowSide]) - target);
    if (!best || err < best.err) best = { err, pose: trial };
    if (err <= PLANT_TOLERANCE_CM) break;
  }
  return solveGrounded(figureId, best.pose);
}

/**
 * Every reason a solved pose is not a body that could stand there.
 *
 * Returns a list rather than throwing, so a caller can print all of them at
 * once. `standing` says whether the pose is meant to be a standing one: a
 * running figure in its flight phase has no foot on the floor and that is
 * correct, while a figure meant to be standing has to be able to stand.
 *
 * This is the check that found the existing action poses. See `solvePlanted`
 * for the cause and the cure.
 */
export function validatePose(solved, { standing = true, tolerance = CONTACT_TOLERANCE_CM, plant = null } = {}) {
  const errors = [];
  const feet = [
    ['left heel', solved.legL.heel],
    ['left toe', solved.legL.toe],
    ['right heel', solved.legR.heel],
    ['right toe', solved.legR.toe],
  ];
  for (const [name, p] of feet) {
    if (p.y < -FLOOR_TOLERANCE_CM) {
      errors.push(`the ${name} is ${(-p.y).toFixed(1)} cm below the floor`);
    }
  }
  if (!standing) return errors;

  // A pose that declares which feet it plants is held to that, and only that.
  // The declaration lives on the pose, so a plate cannot quietly stop planting
  // a foot without the pose saying so.
  const wanted = plant ?? solved.pose?.plant ?? ['legL', 'legR'];
  for (const side of wanted) {
    const low = footLow(solved[side]);
    if (low > PLANT_TOLERANCE_CM) {
      errors.push(`the ${side === 'legL' ? 'left' : 'right'} foot is planted but floats ${low.toFixed(1)} cm off the floor`);
    }
  }
  const pts = contacts(solved, tolerance);
  const feetDown = new Set(pts.map((c) => c.side)).size;
  if (feetDown < 2 && wanted.length === 2) {
    errors.push(`only ${feetDown} foot bears weight`);
  }
  if (pts.length >= 3) {
    const bal = balance(solved, { tolerance });
    if (!(bal.margin > 0)) {
      errors.push(`the weight is ${(-bal.margin).toFixed(1)} cm outside the base of support — this pose cannot stand`);
    }
  }
  return errors;
}

