/**
 * Draw a solved rig as SVG, in the house manga style.
 *
 * The rules are docs/FIGURE-STYLE.md and they are not negotiable here: one
 * even silhouette weight and one lighter interior weight, flat cel colour with
 * a hard edge, halftone stipple for shadow (dots, never a gradient), plain
 * paper behind the figure, and nothing that bleeds off the plate.
 *
 * Two ideas carry the whole file:
 *
 * 1. A body is drawn as surfaces, not as sticks. The trunk and the head are
 *    lofted from elliptical cross-sections, so a three-quarter view is the same
 *    head turned, not a second drawing. Limbs are tubes whose radii come from
 *    the bone, and a shoe is a box, so a foot seen from the front is short and
 *    a foot seen from the side is long — which is what a foot does.
 *
 * 2. Parts that belong to one garment are drawn stroke-first, fill-second, so
 *    the outline falls only around the outside of the garment. That is what
 *    removes the jointed-mannequin look: no circle at the elbow, no line where
 *    the thigh meets the hip.
 *
 * Everything is computed in screen centimetres with y pointing down, so the
 * paths are already in SVG orientation and the lettering is never flipped.
 */

import { project } from './rig.mjs';
import { CHARACTERS } from './characters.mjs';

export const PALETTE = {
  paper: '#fbfaf7',
  ink: '#10182b',
  skin: '#e2b48c',
  skinShadow: '#c6916a',
  cloth: '#3a3d45',
  clothShadow: '#262930',
  shirt: '#ffffff',
  act: '#e4572e', //    coral: what to do to the other person
  way: '#1b7a72', //    teal: where you go
  burst: '#f2c230', //  accent burst only
};

/**
 * The silhouette weight in centimetres: one even outline, everywhere.
 *
 * Scenery drawn outside a figure — a door edge, a counter — imports this, so a
 * plate has a single outline weight instead of a figure at 1.24 cm and a door
 * at 0.35 cm. That mismatch shipped: at the practice plate's displayed size
 * (340 px for a 210 cm scene, about 1.6 px per cm) the door rendered at 0.57 px
 * and read as a hairline beside a 2 px figure.
 */
export const OUTLINE_CM = 1.24;

const f = (n) => +n.toFixed(2);
let uid = 0;
const nextId = (p) => `${p}${++uid}`;

/* ---------------------------------------------------------------- geometry */

/** Catmull-Rom through a closed ring of points, as cubic Béziers. */
function closedPath(pts, corners = new Set()) {
  const n = pts.length;
  if (n < 3) return '';
  const at = (i) => pts[((i % n) + n) % n];
  let d = `M${f(pts[0].x)} ${f(pts[0].y)}`;
  for (let i = 0; i < n; i++) {
    const p0 = at(i - 1);
    const p1 = at(i);
    const p2 = at(i + 1);
    const p3 = at(i + 2);
    const sharp = corners.has(i);
    const c1 = sharp ? p1 : { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 };
    const c2 = sharp ? p2 : { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 };
    d += ` C${f(c1.x)} ${f(c1.y)} ${f(c2.x)} ${f(c2.y)} ${f(p2.x)} ${f(p2.y)}`;
  }
  return d + 'Z';
}

/**
 * The outline of a tube around a polyline with a radius at each point.
 * Caps are sampled half-circles, so no arc sweep flag can be wrong.
 */
function tubePath(pts, radii, capStart = true, capEnd = true) {
  const n = pts.length;
  const left = [];
  const right = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(n - 1, i + 1)];
    let tx = b.x - a.x;
    let ty = b.y - a.y;
    const l = Math.hypot(tx, ty) || 1e-6;
    tx /= l;
    ty /= l;
    left.push({ x: pts[i].x - ty * radii[i], y: pts[i].y + tx * radii[i] });
    right.push({ x: pts[i].x + ty * radii[i], y: pts[i].y - tx * radii[i] });
  }
  const cap = (c, from, to, tx, ty, r, sign) => {
    // walk from `from` round the outside of the tube to `to`
    const a0 = Math.atan2(from.y - c.y, from.x - c.x);
    const a1 = Math.atan2(to.y - c.y, to.x - c.x);
    let da = a1 - a0;
    while (da > Math.PI) da -= Math.PI * 2;
    while (da < -Math.PI) da += Math.PI * 2;
    // the outside is the half-turn that points away from the tube
    const mid = a0 + da / 2;
    const out = Math.cos(mid) * tx + Math.sin(mid) * ty;
    if (out * sign < 0) da = da > 0 ? da - Math.PI * 2 : da + Math.PI * 2;
    const steps = 7;
    const ring = [];
    for (let k = 1; k < steps; k++) {
      const a = a0 + (da * k) / steps;
      ring.push({ x: c.x + Math.cos(a) * r, y: c.y + Math.sin(a) * r });
    }
    return ring;
  };
  const t0 = norm2(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
  const t1 = norm2(pts[n - 1].x - pts[n - 2].x, pts[n - 1].y - pts[n - 2].y);
  const ring = [];
  for (let i = 0; i < n; i++) ring.push(left[i]);
  if (capEnd) ring.push(...cap(pts[n - 1], left[n - 1], right[n - 1], t1.x, t1.y, radii[n - 1], 1));
  for (let i = n - 1; i >= 0; i--) ring.push(right[i]);
  if (capStart) ring.push(...cap(pts[0], right[0], left[0], t0.x, t0.y, radii[0], -1));
  return closedPath(ring);
}

const norm2 = (x, y) => {
  const l = Math.hypot(x, y) || 1e-6;
  return { x: x / l, y: y / l };
};

function pointInPoly(p, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** Convex hull, monotone chain. Used for boxes and for a head seen whole. */
function hull(points) {
  const p = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  const cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lower = [];
  for (const q of p) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop();
    lower.push(q);
  }
  const upper = [];
  for (let i = p.length - 1; i >= 0; i--) {
    const q = p[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop();
    upper.push(q);
  }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}

/**
 * The silhouette of a lofted body: for each elliptical cross-section, the
 * leftmost and rightmost point it projects to. Returns the two chains, which
 * the caller closes into a path. Exact for any view, because nothing assumes
 * the section is seen side-on.
 */
function loftChains(sections, P) {
  const left = [];
  const right = [];
  for (const s of sections) {
    let l = null;
    let r = null;
    for (let k = 0; k < 28; k++) {
      const az = (k / 28) * Math.PI * 2;
      const p = P({
        x: s.c.x + s.right.x * s.a * Math.sin(az) + s.fwd.x * s.b * Math.cos(az),
        y: s.c.y + s.right.y * s.a * Math.sin(az) + s.fwd.y * s.b * Math.cos(az),
        z: s.c.z + s.right.z * s.a * Math.sin(az) + s.fwd.z * s.b * Math.cos(az),
      });
      if (!l || p.x < l.x) l = p;
      if (!r || p.x > r.x) r = p;
    }
    left.push(l);
    right.push(r);
  }
  return { left, right };
}

function loftPath(sections, P) {
  const { left, right } = loftChains(sections, P);
  const ring = [...left, ...right.reverse()];
  return closedPath(ring);
}

/* ------------------------------------------------------------- the surfaces */

/** Head cross-section at fraction t of head height, chin 0 to crown 1. */
function headSection(t, L) {
  const B = L.headBreadth.cm / 2;
  const D = L.headDepth.cm / 2;
  let k;
  if (t < 0.58) k = 0.58 + 0.42 * Math.sin((Math.PI / 2) * Math.pow(t / 0.58, 0.75));
  else k = Math.sqrt(Math.max(0, 1 - Math.pow((t - 0.58) / 0.42, 2)));
  return {
    a: B * k,
    b: D * k * (t < 0.3 ? 1.04 : 1),
    // the chin sits forward of the axis, the crown does not
    o: D * 0.34 * Math.pow(1 - t, 1.5),
  };
}

/** Trunk cross-section at height h above the floor. */
function trunkSection(h, L, grow = 0) {
  const H = L.headTop.cm;
  const hipH = L.hip.cm;
  const shH = L.shoulder.cm;
  const neckH = L.neckBase.cm;
  const girdle = L.shoulderGirdle.cm / 2;
  const waist = L.waistBreadth.cm / 2;
  const hip = L.hipBreadth.cm / 2;
  const depth = L.chestDepth.cm / 2;
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = (t) => t * t * (3 - 2 * t);
  if (h <= hipH) {
    const t = ease(Math.max(0, (h - L.crotch.cm) / (hipH - L.crotch.cm)));
    return { a: lerp(hip * 0.82, hip, t), b: depth * lerp(0.9, 1.0, t) };
  }
  if (h <= shH - 6) {
    const t = ease((h - hipH) / (shH - 6 - hipH));
    return { a: lerp(hip, waist, t), b: depth * lerp(1.0, 0.86, t) };
  }
  if (h <= shH) {
    const t = ease((h - (shH - 6)) / 6);
    // a jacket's shoulder seam sits a little outside the joint it covers
    return { a: lerp(waist, girdle * 0.96 + (grow ? 1.6 : 0), t), b: depth * lerp(0.86, 1.0, t) };
  }
  if (h <= neckH + 3) {
    const shoulderA = girdle * 0.96 + (grow ? 1.6 : 0);
    // the trapezius slope: full width at the acromion, falling away to the
    // neck over about five centimetres, not all at once
    const t = Math.max(0, (h - shH) / (neckH + 3 - shH));
    return { a: lerp(shoulderA, L.neckBreadth.cm / 2, Math.pow(t, 0.55)), b: depth * lerp(1.0, 0.62, t) };
  }
  return { a: L.neckBreadth.cm / 2, b: L.neckBreadth.cm / 2 };
}

/** a point on the trunk surface, at height h and azimuth az (0 is the front) */
function trunkPoint(s, h, az, L, grow = 0) {
  const sec = trunkSection(h, L);
  const up = s.frame.up;
  const base = {
    x: s.pelvis.x + up.x * (h - L.hip.cm),
    y: s.pelvis.y + up.y * (h - L.hip.cm),
    z: s.pelvis.z + up.z * (h - L.hip.cm),
  };
  const a = sec.a + grow;
  const b = sec.b + grow;
  return {
    x: base.x + s.frame.right.x * a * Math.sin(az) + s.frame.fwd.x * b * Math.cos(az),
    y: base.y + s.frame.right.y * a * Math.sin(az) + s.frame.fwd.y * b * Math.cos(az),
    z: base.z + s.frame.right.z * a * Math.sin(az) + s.frame.fwd.z * b * Math.cos(az),
  };
}

/** a point on the head surface, at fraction t of head height and azimuth az */
function headPoint(s, t, az, L, grow = 0) {
  const sec = headSection(t, L);
  const hf = s.headFrame;
  const hh = L.headHeight.cm;
  const base = {
    x: s.chin.x + hf.up.x * hh * t,
    y: s.chin.y + hf.up.y * hh * t,
    z: s.chin.z + hf.up.z * hh * t,
  };
  const a = sec.a + grow;
  const b = sec.b + grow;
  const o = sec.o;
  return {
    x: base.x + hf.right.x * a * Math.sin(az) + hf.fwd.x * (b * Math.cos(az) + o),
    y: base.y + hf.right.y * a * Math.sin(az) + hf.fwd.y * (b * Math.cos(az) + o),
    z: base.z + hf.right.z * a * Math.sin(az) + hf.fwd.z * (b * Math.cos(az) + o),
  };
}

/** a point on the neck, at fraction t from its base (0) to the chin (1) */
function neckPoint(s, t, az, L) {
  const r = L.neckBreadth.cm / 2;
  const up = s.frame.up;
  const base = {
    x: s.neckBase.x + up.x * (L.chin.cm - L.neckBase.cm) * t,
    y: s.neckBase.y + up.y * (L.chin.cm - L.neckBase.cm) * t,
    z: s.neckBase.z + up.z * (L.chin.cm - L.neckBase.cm) * t,
  };
  return {
    x: base.x + s.frame.right.x * r * Math.sin(az) + s.frame.fwd.x * r * Math.cos(az),
    y: base.y + s.frame.right.y * r * Math.sin(az) + s.frame.fwd.y * r * Math.cos(az),
    z: base.z + s.frame.right.z * r * Math.sin(az) + s.frame.fwd.z * r * Math.cos(az),
  };
}

/**
 * Named anatomical landmarks, as points on the body the rig drew.
 *
 * A coral ring may only sit on one of these (FIGURE-STYLE §5): "the side of
 * the neck" is not a target, the carotid triangle is. Each entry is a function
 * of the solved figure, so a landmark stays on the same place of the same
 * body whatever the pose and whatever the view.
 *
 * The names are the anatomical ones; the plain-language gloss is written in
 * the plate, in the reader's language, not here.
 */
export const LANDMARKS = {
  'carotid-triangle': (s, L) => neckPoint(s, 0.42, -0.62, L),
  larynx: (s, L) => neckPoint(s, 0.62, 0, L),
  eye: (s, L) => headPoint(s, 0.5, -0.38, L, 0.2),
  nose: (s, L) => headPoint(s, 0.4, 0, L, 0.4),
  'mandible-angle': (s, L) => headPoint(s, 0.24, -1.15, L, 0),
  // The crown, a little forward of the very top: a ring on the apex itself would
  // sit half outside the silhouette, and the scalp is the skin over the skull.
  headTop: (s, L) => headPoint(s, 0.93, 0, L),
  // Mid-clavicle: about half way out along the collarbone, which runs from the
  // notch to the acromion. Placed by azimuth on the girdle section, so it has to
  // stay well inside the shoulder joint or the ring lands on the deltoid.
  clavicle: (s, L) => trunkPoint(s, L.shoulder.cm - 2, -0.5, L),
  sternum: (s, L) => trunkPoint(s, L.shoulder.cm - 12, 0, L),
  'costal-margin': (s, L) => trunkPoint(s, L.shoulder.cm - 27, -0.6, L),
  epigastrium: (s, L) => trunkPoint(s, L.shoulder.cm - 30, 0, L),
  groin: (s, L) => trunkPoint(s, L.crotch.cm + 3, 0, L),
  'iliac-crest': (s, L) => trunkPoint(s, L.hip.cm + 8, -0.8, L),
  knee: (s, L) => s.legR.knee,
  shin: (s, L) => ({
    x: (s.legR.knee.x + s.legR.ankle.x) / 2,
    y: (s.legR.knee.y + s.legR.ankle.y) / 2,
    z: (s.legR.knee.z + s.legR.ankle.z) / 2,
  }),
  ankle: (s, L) => s.legR.ankle,
  instep: (s, L) => ({
    x: s.legR.ankle.x + (s.legR.toe.x - s.legR.ankle.x) * 0.5,
    y: s.legR.ankle.y - L.ankle.cm * 0.6,
    z: s.legR.ankle.z + (s.legR.toe.z - s.legR.ankle.z) * 0.5,
  }),
  toes: (s, L) => s.legR.toe,
  'small-joints': (s, L) => s.armR.tip,
  shoulder: (s, L) => s.armR.shoulder,
};

/** how much of a surface at azimuth az faces the reader: 1 front-on, 0 edge-on */
function facing(s, az, yaw) {
  const hf = s.headFrame;
  const n = {
    x: hf.right.x * Math.sin(az) + hf.fwd.x * Math.cos(az),
    y: hf.right.y * Math.sin(az) + hf.fwd.y * Math.cos(az),
    z: hf.right.z * Math.sin(az) + hf.fwd.z * Math.cos(az),
  };
  return project(n, yaw).z;
}

/**
 * The same question for the trunk, which turns with the body and not with the
 * head. A jacket's opening, a tie and a crew neckline are all on the front, and
 * the collar points are symmetric about the front, so from behind they project
 * exactly as far apart as they do from the front — a width test alone cannot
 * tell the back of a jacket from the front of one.
 */
function trunkFacing(s, az, yaw) {
  const fr = s.frame;
  const n = {
    x: fr.right.x * Math.sin(az) + fr.fwd.x * Math.cos(az),
    y: fr.right.y * Math.sin(az) + fr.fwd.y * Math.cos(az),
    z: fr.right.z * Math.sin(az) + fr.fwd.z * Math.cos(az),
  };
  return project(n, yaw).z;
}

/* ------------------------------------------------------------------ drawing */

/**
 * One part: stroke first, fill second, so a group of parts drawn this way
 * shows a single outline around the outside of the group.
 */
function part(d, fill, sw, extra = '') {
  return (
    `<path d="${d}" fill="none" stroke="${PALETTE.ink}" stroke-width="${f(sw * 2)}" stroke-linejoin="round"/>` +
    `<path d="${d}" fill="${fill}"/>${extra}`
  );
}

/** A group of parts that share one garment: outlines, then all the fills. */
function union(parts, sw) {
  const strokes = parts.map((p) => `<path d="${p.d}" fill="none" stroke="${PALETTE.ink}" stroke-width="${f(sw * 2)}" stroke-linejoin="round"/>`).join('');
  const fills = parts.map((p) => `<path d="${p.d}" fill="${p.fill}"/>`).join('');
  return strokes + fills;
}

/**
 * The shadow tone on one side of a form, as a hard-edged crescent.
 *
 * The form is filled with the shadow tone, then the base tone is drawn over it
 * again, shifted toward the light and clipped to the form. What is left is a
 * crescent along the edge away from the light — one tone, one hard edge, no
 * gradient, which is the cel rule in FIGURE-STYLE §1.
 *
 * The clip sits on a group and the shift on the path inside it. A clip-path is
 * evaluated in the user space of the element that references it, transform
 * included, so putting both on one path moved the clip along with the shape:
 * the shifted fill was drawn unclipped and spilled a band of skin outside the
 * outline of every figure in the manual.
 */
function shaded(d, fill, tone, clipId, shift) {
  return (
    `<clipPath id="${clipId}"><path d="${d}"/></clipPath>` +
    `<path d="${d}" fill="url(#${patNs}-stipple-${tone})"/>` +
    `<g clip-path="url(#${clipId})"><path d="${d}" fill="${fill}" transform="translate(${f(-shift.x)} ${f(-shift.y)})"/></g>`
  );
}

/**
 * The pattern namespace of the figure being drawn.
 *
 * Twelve plates inlined in one page would otherwise define `stipple-skin`
 * twelve times: the browser would use the first, and the build's duplicate-id
 * check would fail. Each figure takes its own namespace while it is drawn.
 */
let patNs = 'p';

const STIPPLE = (id, colour, dot = 0.3, step = 1.5, opacity = 0.5) =>
  `<pattern id="${patNs}-stipple-${id}" width="${step}" height="${step}" patternUnits="userSpaceOnUse" patternTransform="rotate(32)">` +
  `<rect width="${step}" height="${step}" fill="${colour}"/>` +
  `<circle cx="${f(step * 0.3)}" cy="${f(step * 0.3)}" r="${dot}" fill="${PALETTE.ink}" opacity="${opacity}"/>` +
  `<circle cx="${f(step * 0.8)}" cy="${f(step * 0.8)}" r="${dot}" fill="${PALETTE.ink}" opacity="${opacity}"/>` +
  `</pattern>`;

/**
 * The width of a line of lettering, in em.
 *
 * Latin letters in Jost average a little over half an em; a Chinese, Japanese
 * or Korean glyph is a full em; Thai sits between the two. Counting characters
 * instead of measuring them would call an eight-character Chinese gloss half as
 * wide as it is, and the plate would clip it.
 */
export function textEm(s) {
  let w = 0;
  for (const ch of String(s)) {
    const c = ch.codePointAt(0);
    const wide = (c >= 0x3000 && c <= 0x9fff) || (c >= 0xac00 && c <= 0xd7af) || (c >= 0xff00 && c <= 0xffef);
    w += wide ? 1 : c >= 0x0e00 && c <= 0x0e7f ? 0.55 : 0.56;
  }
  return w;
}

/**
 * Render one figure.
 *
 * opts.view     yaw in degrees: 0 front, 90 side facing screen-right
 * opts.look     a key of CHARACTERS, or 'anatomy' for the bare body map figure
 * opts.width    displayed width in CSS px; the viewBox is in centimetres
 * opts.label    the accessible name — required, because a figure with no name
 *               is a picture a screen reader cannot read
 */
export function renderFigure(solved, opts = {}) {
  const { view = 0, pitch = 0, look = solved.figure, width = 320, label = '' } = opts;
  patNs = nextId('p'); // this figure's own pattern ids, so twelve plates can share a page
  const s = solved;
  const L = s.L;
  const ch = CHARACTERS[look] || CHARACTERS.man;
  const anatomy = look === 'anatomy';
  const sw = OUTLINE_CM / 2; // silhouette weight in centimetres, so it scales with the figure
  const swIn = 0.3; //  interior weight

  // `pitch` tilts the camera down so the floor is not seen exactly edge-on.
  // It defaults to 0, so every plate drawn before it existed is unchanged.
  // The `facing` tests below deliberately stay un-pitched: they ask whether a
  // surface faces the reader, which is a question about azimuth, not about
  // where the camera is standing.
  const P = (p) => {
    const q = project(p, view, pitch);
    return { x: q.x, y: -q.y, z: q.z };
  };

  const cloth = anatomy ? PALETTE.skin : PALETTE.cloth;
  const clothTone = anatomy ? 'skin' : 'cloth';

  /* ------------------------------------------------------------- the limbs */

  const armRadii = ch.build === 'slim'
    ? { shoulder: L.upperArm.cm * 0.108, upper: L.upperArm.cm * 0.1, elbow: L.upperArm.cm * 0.082, fore: L.forearm.cm * 0.088, wrist: L.forearm.cm * 0.066 }
    : { shoulder: L.upperArm.cm * 0.122, upper: L.upperArm.cm * 0.114, elbow: L.upperArm.cm * 0.094, fore: L.forearm.cm * 0.1, wrist: L.forearm.cm * 0.076 };
  const legRadii = ch.build === 'slim'
    ? { hip: L.thigh.cm * 0.175, thigh: L.thigh.cm * 0.16, knee: L.thigh.cm * 0.105, calf: L.shank.cm * 0.105, ankle: L.shank.cm * 0.07 }
    : { hip: L.thigh.cm * 0.19, thigh: L.thigh.cm * 0.175, knee: L.thigh.cm * 0.118, calf: L.shank.cm * 0.118, ankle: L.shank.cm * 0.082 };

  const along = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t });

  const armChain = (a) => {
    const pts = [along(a.shoulder, a.elbow, 0.2), along(a.shoulder, a.elbow, 0.55), along(a.shoulder, a.elbow, 0.86), a.elbow,
      along(a.elbow, a.wrist, 0.2), along(a.elbow, a.wrist, 0.6), a.wrist];
    const r = [armRadii.shoulder * 0.94, armRadii.upper, armRadii.upper * 0.97, armRadii.elbow,
      armRadii.fore, armRadii.fore * 0.94, armRadii.wrist];
    return { pts: pts.map(P), r };
  };
  const legChain = (l) => {
    const pts = [l.hip, along(l.hip, l.knee, 0.5), along(l.hip, l.knee, 0.88), l.knee,
      along(l.knee, l.ankle, 0.22), along(l.knee, l.ankle, 0.62), l.ankle];
    // A trouser leg is cut straighter than the leg inside it: the cloth hangs
    // from the thigh and does not follow the calf.
    const w = anatomy ? 1 : 1.24;
    const hem = anatomy ? 1 : 1.38;
    const r = [legRadii.hip, legRadii.thigh, legRadii.thigh * 0.95, legRadii.knee * w,
      legRadii.calf * w, legRadii.calf * 0.94 * w, legRadii.ankle * hem];
    return { pts: pts.map(P), r };
  };

  /**
   * The hand's own axes. A relaxed hand is not flat to the front: it is
   * pronated about forty degrees, so its width runs forward and a little
   * outward, and its thickness runs across that. Drawing the hand as a round
   * tube — which is what a limb is — makes it a paddle from the front and a
   * paddle from the side, and a hand is neither.
   */
  const handAxes = (a) => {
    const sgn = a === s.armL ? 1 : -1;
    const w = {
      x: s.frame.fwd.x * 0.77 + s.frame.right.x * 0.64 * sgn,
      y: s.frame.fwd.y * 0.77 + s.frame.right.y * 0.64 * sgn,
      z: s.frame.fwd.z * 0.77 + s.frame.right.z * 0.64 * sgn,
    };
    const d = a.foreDir;
    const n = {
      x: d.y * w.z - d.z * w.y,
      y: d.z * w.x - d.x * w.z,
      z: d.x * w.y - d.y * w.x,
    };
    const nl = Math.hypot(n.x, n.y, n.z) || 1;
    return { w, n: { x: n.x / nl, y: n.y / nl, z: n.z / nl } };
  };

  const handShape = (a) => {
    const hb2 = L.handBreadth.cm / 2;
    const { w, n } = handAxes(a);
    const profile = [
      { t: 0, a: 0.62, b: 0.42 },
      { t: 0.3, a: 0.96, b: 0.44 },
      { t: 0.66, a: 0.9, b: 0.38 },
      { t: 1, a: 0.52, b: 0.26 },
    ];
    const secs = profile.map((q) => {
      const c = along(a.wrist, a.tip, q.t);
      return { c, a: hb2 * q.a, b: hb2 * q.b, right: w, fwd: n };
    });
    return loftPath(secs, P);
  };
  const thumbShape = (a) => {
    const { w } = handAxes(a);
    const hb2 = L.handBreadth.cm / 2;
    const base = along(a.wrist, a.tip, 0.12);
    const mid = along(a.wrist, a.tip, 0.46);
    const tipPt = {
      x: mid.x + w.x * hb2 * 1.05,
      y: mid.y + w.y * hb2 * 1.05,
      z: mid.z + w.z * hb2 * 1.05,
    };
    return tubePath([P(base), P(tipPt)], [hb2 * 0.44, hb2 * 0.34]);
  };

  /**
   * A shoe: sections along the foot's own axis, wider at the ball than at the
   * heel, flat on the floor, and pitched with the foot. The outline is the
   * hull of every section point, because a shoe seen from the front is short
   * and a shoe seen from the side is long — the left/right chains that suit a
   * standing body would collapse it to a sliver.
   */
  const shoeShape = (l) => {
    const axis = { x: l.toe.x - l.heel.x, y: l.toe.y - l.heel.y, z: l.toe.z - l.heel.z };
    const len = Math.hypot(axis.x, axis.y, axis.z) || 1;
    const dir = { x: axis.x / len, y: axis.y / len, z: axis.z / len };
    const worldUp = { x: 0, y: 1, z: 0 };
    let side = { x: dir.z, y: 0, z: -dir.x };
    const sl = Math.hypot(side.x, side.z) || 1;
    side = { x: side.x / sl, y: 0, z: side.z / sl };
    // the section's own "up": perpendicular to the foot, in the vertical plane.
    // It has to be dir × side. The other way round points down, and every shoe
    // in the manual hung below the floor with a gap under the trouser hem.
    const upv = {
      x: dir.y * side.z - dir.z * side.y,
      y: dir.z * side.x - dir.x * side.z,
      z: dir.x * side.y - dir.y * side.x,
    };
    const pts = [];
    const stations = [
      { t: -0.26, a: 0.15, h: 6.6 },
      { t: -0.1, a: 0.178, h: 7.4 },
      { t: 0.2, a: 0.19, h: 5.2 },
      { t: 0.55, a: 0.2, h: 3.6 },
      { t: 0.74, a: 0.15, h: 2.4 },
    ];
    for (const st of stations) {
      const c = {
        x: l.ankle.x + dir.x * L.footLength.cm * st.t,
        y: l.ankle.y - L.ankle.cm + dir.y * L.footLength.cm * st.t,
        z: l.ankle.z + dir.z * L.footLength.cm * st.t,
      };
      const half = L.footLength.cm * st.a;
      for (let k = 0; k < 16; k++) {
        const az = (k / 16) * Math.PI * 2;
        pts.push(P({
          x: c.x + side.x * half * Math.sin(az) + upv.x * st.h * 0.5 * (1 + Math.cos(az)),
          y: c.y + side.y * half * Math.sin(az) + upv.y * st.h * 0.5 * (1 + Math.cos(az)),
          z: c.z + side.z * half * Math.sin(az) + upv.z * st.h * 0.5 * (1 + Math.cos(az)),
        }));
      }
    }
    return closedPath(hull(pts));
  };

  // One light, from the upper left of the plate, for every plate: the shadow
  // falls on the right and lower edges. A figure whose light changes from
  // plate to plate is a figure drawn twice.
  const LIGHT = { x: 1.9, y: 1.1 };

  const drawArm = (a) => {
    const { pts, r } = armChain(a);
    const sleeve = tubePath(pts, r);
    const hand = handShape(a);
    const thumb = thumbShape(a);
    const handGroup = union([{ d: hand, fill: PALETTE.skin }, { d: thumb, fill: PALETTE.skin }], sw * 0.85);
    // The fingers are three rules across the width of the hand. A hand
    // hanging at the side has its width running forward and back, so the
    // rules are spread along that axis — which is why a mitten with no
    // fingers reads as a paddle at plate size.
    const widthAxis = handAxes(a).w;
    const hb3 = L.handBreadth.cm / 2;
    let fingers = '';
    for (const off of [-0.34, 0, 0.34]) {
      const k0 = along(a.wrist, a.tip, 0.56);
      const k1 = along(a.wrist, a.tip, 0.95);
      const q0 = P({ x: k0.x + widthAxis.x * hb3 * off, y: k0.y + widthAxis.y * hb3 * off, z: k0.z + widthAxis.z * hb3 * off });
      const q1 = P({ x: k1.x + widthAxis.x * hb3 * off, y: k1.y + widthAxis.y * hb3 * off, z: k1.z + widthAxis.z * hb3 * off });
      fingers += `<path d="M${f(q0.x)} ${f(q0.y)} L${f(q1.x)} ${f(q1.y)}" stroke="${PALETTE.ink}" stroke-width="${f(swIn * 0.9)}" stroke-linecap="round"/>`;
    }
    const cuffPts = [P(along(a.elbow, a.wrist, 0.88)), P(a.wrist)].map((q, i) => (i ? q : q));
    const cuff = tubePath(cuffPts, [r[6] * 1.14, r[6] * 1.14]);
    if (anatomy) {
      return union([{ d: sleeve, fill: cloth }, { d: hand, fill: PALETTE.skin }, { d: thumb, fill: PALETTE.skin }], sw) +
        shaded(sleeve, cloth, 'skin', nextId('c'), LIGHT);
    }
    // The cuff bands are the man's signature. FIGURE-STYLE §1 asks for
    // red-white-blue; §2 allows no colour but coral and teal, and coral means
    // "act now". The bands are therefore drawn in ink and paper — the same
    // detail, without a third colour that would mean something.
    const band = ch.cuffBands
      ? `<path d="${tubePath([P(along(a.elbow, a.wrist, 0.93)), P(along(a.elbow, a.wrist, 0.97))], [r[6] * 1.16, r[6] * 1.16])}" fill="${PALETTE.ink}"/>`
      : '';
    // A shirt cuff is a white band at the wrist. A tee has no shirt under it,
    // so its sleeve ends in cloth: the white band would be a second bright
    // mark on a plate that is allowed exactly one (FIGURE-STYLE §5).
    const cuffFill = ch.outfit === 'tee' ? cloth : PALETTE.shirt;
    return union([{ d: sleeve, fill: cloth }], sw) + shaded(sleeve, cloth, clothTone, nextId('c'), LIGHT) +
      `<path d="${cuff}" fill="${cuffFill}" stroke="${PALETTE.ink}" stroke-width="${f(swIn)}"/>` + band +
      (ch.bottle && a === farArm ? bottleShape(a) : '') +
      (opts.phone && a === s.armR ? phoneShape(a) : '') +
      handGroup + fingers;
  };

  /**
   * A phone, held to the ear. Ink, not a colour: the plate's only accents are
   * coral and teal, and a phone is neither an action nor a way out.
   */
  const phoneShape = (a) => {
    // Held against the side of the head, so it runs along the head's own up
    // axis, not along the forearm — the forearm is folded back on itself and
    // would carry the phone across the face.
    const h = s.headFrame.up;
    const p0 = P({ x: a.tip.x - h.x * 6, y: a.tip.y - h.y * 6, z: a.tip.z - h.z * 6 });
    const p1 = P({ x: a.tip.x + h.x * 8, y: a.tip.y + h.y * 8, z: a.tip.z + h.z * 8 });
    const ux = p1.x - p0.x;
    const uy = p1.y - p0.y;
    const len = Math.hypot(ux, uy) || 1;
    const nx = (-uy / len) * 3.3;
    const ny = (ux / len) * 3.3;
    const pts = [[p0.x - nx, p0.y - ny], [p1.x - nx, p1.y - ny], [p1.x + nx, p1.y + ny], [p0.x + nx, p0.y + ny]];
    return `<path d="M${pts.map(([x, y]) => `${f(x)} ${f(y)}`).join(' L')} Z" fill="${PALETTE.ink}" stroke="${PALETTE.ink}" stroke-width="${f(swIn)}" stroke-linejoin="round"/>`;
  };

  /**
   * A bottle, held. Alcohol is involved in at least half of sexual
   * victimisation incidents and is a causal contributor to aggression
   * (research/threat.md), so the other person is drawn with one rather than
   * with a comic stagger: the object is the evidence, the posture is not a
   * joke.
   */
  const bottleShape = (a) => {
    const dir = {
      x: a.foreDir.x, y: a.foreDir.y, z: a.foreDir.z,
    };
    const at = (t) => P({
      x: a.tip.x + dir.x * t,
      y: a.tip.y + dir.y * t,
      z: a.tip.z + dir.z * t,
    });
    const body = tubePath([at(-7), at(4), at(11)], [3.1, 3.2, 2.9]);
    const neck = tubePath([at(11), at(17)], [1.5, 1.3]);
    return part(body, PALETTE.shirt, sw * 0.8) +
      `<path d="${body}" fill="url(#${patNs}-stipple-cloth)" opacity="0.35"/>` +
      part(neck, PALETTE.shirt, sw * 0.8);
  };

  const drawLeg = (l) => {
    const { pts, r } = legChain(l);
    const trouser = tubePath(pts, r);
    const shoe = shoeShape(l);
    if (anatomy) {
      return union([{ d: trouser, fill: cloth }, { d: shoe, fill: cloth }], sw) + shaded(trouser, cloth, 'skin', nextId('c'), LIGHT);
    }
    return union([{ d: trouser, fill: cloth }], sw) + shaded(trouser, cloth, clothTone, nextId('c'), LIGHT) +
      part(shoe, PALETTE.ink, sw * 0.9);
  };

  /* ------------------------------------------------------------- the trunk */

  const hem = anatomy ? L.crotch.cm : L.crotch.cm - (ch.outfit === 'tee' ? -4 : 6);
  const stations = [];
  for (let h = hem; h <= L.neckBase.cm + 3.01; h += (L.neckBase.cm + 3 - hem) / 16) stations.push(h);
  const grow = anatomy ? 0 : 1.1;
  const trunkSections = stations.map((h) => {
    const sec = trunkSection(h, L, grow);
    const up = s.frame.up;
    return {
      c: { x: s.pelvis.x + up.x * (h - L.hip.cm), y: s.pelvis.y + up.y * (h - L.hip.cm), z: s.pelvis.z + up.z * (h - L.hip.cm) },
      a: sec.a + grow,
      b: sec.b + grow,
      right: s.frame.right,
      fwd: s.frame.fwd,
    };
  });
  const trunkChains = loftChains(trunkSections, P);
  const trunkPoly = [...trunkChains.left, ...[...trunkChains.right].reverse()];
  const trunk = closedPath(trunkPoly);

  /* -------------------------------------------------------------- the head */

  const headSections = [];
  // Even steps in height would leave two samples across the whole crown and
  // draw a cone where the head has a dome. The stations bunch toward the top.
  const headStations = [];
  for (let i = 0; i <= 8; i++) headStations.push((i / 8) * 0.58);
  for (let j = 1; j <= 10; j++) headStations.push(0.58 + 0.42 * Math.sin((j / 10) * (Math.PI / 2)));
  for (const t of headStations) {
    const sec = headSection(t, L);
    const hf = s.headFrame;
    headSections.push({
      c: {
        x: s.chin.x + hf.up.x * L.headHeight.cm * t + hf.fwd.x * sec.o,
        y: s.chin.y + hf.up.y * L.headHeight.cm * t + hf.fwd.y * sec.o,
        z: s.chin.z + hf.up.z * L.headHeight.cm * t + hf.fwd.z * sec.o,
      },
      a: sec.a,
      b: sec.b,
      right: hf.right,
      fwd: hf.fwd,
    });
  }
  const headOutline = loftPath(headSections, P);
  const neck = tubePath([P(s.neckBase), P(along(s.neckBase, s.chin, 0.55)), P(s.chin)], [L.neckBreadth.cm / 2, L.neckBreadth.cm / 2 * 0.96, L.neckBreadth.cm / 2 * 0.9]);

  /* ----------------------------------------------------------------- hair */

  const hairline = (az) => {
    const a = Math.abs(((az + Math.PI) % (Math.PI * 2)) - Math.PI);
    const front = ch.hairFront ?? 0.8;
    const side = ch.hairSide ?? 0.58;
    if (a < 0.7) return front - (front - side) * 0.12 * (a / 0.7) ** 2;
    if (a < 1.6) return front - (front - side) * (0.12 + 0.88 * ((a - 0.7) / 0.9));
    return side - 0.04;
  };
  /**
   * The hair, as a surface that follows the scalp from the hairline to the
   * crown, clipped to the head.
   *
   * Two earlier shapes were wrong in ways only a rendered picture shows. A
   * single closed polygon left the crown bare, because its closing edge crossed
   * the head. A fan of triangles from the hairline to one apex above the head
   * made a cone: its straight sides cut inside the dome, so the upper sides of
   * the head stayed skin. Neither could be seen while the fill itself was
   * broken — the hair had never painted at all until this session.
   *
   * Only the half that faces the reader is drawn. The far half is behind the
   * head, and painted on top of it, its opposite winding cancelled the near
   * half under the non-zero fill rule.
   */
  /**
   * How much of the scalp at (t, az) faces the reader.
   *
   * `facing` above approximates the surface normal as (sin, cos), which is the
   * normal of a circle. The head's cross-section is an ellipse, and the true
   * normal of an ellipse is (sin/a, cos/b). Using the circle's normal put the
   * silhouette well inside the real one, so the hair stopped a couple of
   * centimetres short of the edge of the head and left a band of skin down the
   * back of it. The approximation is fine for an eye or an ear; it is not fine
   * for a cap that has to reach the silhouette.
   */
  const scalpFacing = (t, az) => {
    const sec = headSection(t, L);
    const hf = s.headFrame;
    const nr = Math.sin(az) / sec.a;
    const nf = Math.cos(az) / sec.b;
    const len = Math.hypot(nr, nf) || 1;
    return project({
      x: (hf.right.x * nr + hf.fwd.x * nf) / len,
      y: (hf.right.y * nr + hf.fwd.y * nf) / len,
      z: (hf.right.z * nr + hf.fwd.z * nf) / len,
    }, view).z;
  };

  const hairRegion = () => {
    const N = 44; // around the head
    const M = 8; //  up it, from the hairline to the crown
    const grid = [];
    for (let k = 0; k <= N; k++) {
      const az = -Math.PI + (k / N) * Math.PI * 2;
      const t0 = hairline(az);
      const col = [];
      for (let j = 0; j <= M; j++) {
        const t = t0 + (1 - t0) * (j / M);
        col.push({ p: P(headPoint(s, t, az, L, 0.2)), t });
      }
      grid.push({ az, col });
    }
    let d = '';
    for (let k = 0; k < N; k++) {
      const az = (grid[k].az + grid[k + 1].az) / 2;
      for (let j = 0; j < M; j++) {
        const a = grid[k].col[j];
        const b = grid[k + 1].col[j];
        const c = grid[k + 1].col[j + 1];
        const e = grid[k].col[j + 1];
        if (scalpFacing((a.t + c.t) / 2, az) <= 0) continue;
        d += `M${f(a.p.x)} ${f(a.p.y)} L${f(b.p.x)} ${f(b.p.y)} L${f(c.p.x)} ${f(c.p.y)} L${f(e.p.x)} ${f(e.p.y)} Z `;
      }
    }
    return d;
  };
  const hairFill = ch.hair === 'long' ? PALETTE.ink : `url(#${patNs}-stipple-hair)`;

  /* ----------------------------------------------------------------- face */

  const faceParts = (hairOverHead = false) => {
    const out = [];
    const eyeT = 0.5;
    const eyeAz = 0.38;
    const rEye = L.headBreadth.cm * 0.125;
    const eye = (az) => {
      const vis = facing(s, az, view);
      if (vis < 0.08) return;
      const c = P(headPoint(s, eyeT, az, L, 0.15));
      const rx = rEye * Math.max(0.25, vis);
      out.push(`<ellipse cx="${f(c.x)}" cy="${f(c.y)}" rx="${f(rx)}" ry="${f(rEye * 0.92)}" fill="${PALETTE.shirt}" stroke="${PALETTE.ink}" stroke-width="${f(swIn * 0.8)}"/>`);
      out.push(`<circle cx="${f(c.x + (c.x - P(s.headCentre).x) * 0.06)}" cy="${f(c.y + rEye * 0.06)}" r="${f(Math.min(rx, rEye) * 0.4)}" fill="${PALETTE.ink}"/>`);
      // the upper lid carries the expression: one heavy stroke over the eye
      out.push(`<path d="M${f(c.x - rx * 1.05)} ${f(c.y + rEye * 0.1)} Q${f(c.x)} ${f(c.y - rEye * 1.35)} ${f(c.x + rx * 1.05)} ${f(c.y + rEye * 0.1)}" stroke="${PALETTE.ink}" stroke-width="${f(swIn * 2.3)}" fill="none" stroke-linecap="round"/>`);
      // the brow carries the emotion: `brow` tilts it
      const b0 = P(headPoint(s, eyeT + 0.125, az - 0.2, L, 0.2));
      const b1 = P(headPoint(s, eyeT + 0.125 + (ch.brow ?? 0) * 0.045, az + 0.2, L, 0.2));
      out.push(`<path d="M${f(b0.x)} ${f(b0.y)} L${f(b1.x)} ${f(b1.y)}" stroke="${PALETTE.ink}" stroke-width="${f(swIn * 1.25)}" stroke-linecap="round"/>`);
    };
    eye(-eyeAz);
    eye(eyeAz);

    // the nose: one short mark, drawn only where it reads
    const nv = facing(s, 0, view);
    if (nv > 0.2) {
      const n0 = P(headPoint(s, 0.42, 0.05, L, 0.3));
      const n1 = P(headPoint(s, 0.33, -0.02, L, 0.5));
      out.push(`<path d="M${f(n0.x)} ${f(n0.y)} L${f(n1.x)} ${f(n1.y)}" stroke="${PALETTE.ink}" stroke-width="${f(swIn)}" stroke-linecap="round"/>`);
    }
    // the mouth
    const mv = facing(s, 0, view);
    if (mv > 0.2) {
      const m0 = P(headPoint(s, 0.22, -0.2, L, 0.1));
      const m1 = P(headPoint(s, 0.215, 0, L, 0.25));
      const m2 = P(headPoint(s, 0.22, 0.2, L, 0.1));
      out.push(`<path d="M${f(m0.x)} ${f(m0.y)} Q${f(m1.x)} ${f(m1.y)} ${f(m2.x)} ${f(m2.y)}" stroke="${PALETTE.ink}" stroke-width="${f(swIn * 1.2)}" fill="none" stroke-linecap="round"/>`);
    }
    // glasses: two lenses on the face, a bridge, and a temple arm back to the ear
    if (ch.glasses) {
      const lens = (az) => {
        const vis = facing(s, az, view);
        if (vis < 0.08) return;
        const c = P(headPoint(s, eyeT, az, L, 0.5));
        const rx = rEye * 1.5 * Math.max(0.25, vis);
        out.push(`<ellipse cx="${f(c.x)}" cy="${f(c.y)}" rx="${f(rx)}" ry="${f(rEye * 1.4)}" fill="none" stroke="${PALETTE.ink}" stroke-width="${f(swIn * 1.1)}"/>`);
        return c;
      };
      const lc = lens(-eyeAz);
      const rc = lens(eyeAz);
      if (lc && rc) out.push(`<path d="M${f(lc.x)} ${f(lc.y)} L${f(rc.x)} ${f(rc.y)}" stroke="${PALETTE.ink}" stroke-width="${f(swIn)}"/>`);
      for (const az of [-eyeAz, eyeAz]) {
        const earVis = facing(s, Math.sign(az) * 1.5, view);
        if (earVis < 0.05) continue;
        const c = P(headPoint(s, eyeT, az, L, 0.5));
        const ear = P(headPoint(s, 0.5, Math.sign(az) * 1.45, L, 0.2));
        out.push(`<path d="M${f(c.x)} ${f(c.y)} L${f(ear.x)} ${f(ear.y)}" stroke="${PALETTE.ink}" stroke-width="${f(swIn)}"/>`);
      }
    }
    // ears, where they can be seen
    //
    // Not when the hair is drawn over the head: from behind, a long-haired
    // head has no ear in it, and an ear painted on top of the hair is a hole
    // in the drawing — a skin-coloured lens in the middle of a dark head.
    for (const sgn of [-1, 1]) {
      if (hairOverHead) break;
      const vis = facing(s, sgn * 1.5, view);
      if (vis < 0.05) continue;
      const c = P(headPoint(s, 0.47, sgn * 1.5, L, 0.1));
      const ex = L.headBreadth.cm * 0.05 * Math.max(0.35, vis);
      const ey = L.headHeight.cm * 0.095;
      // the ear opens toward the head: the arc bulges away from the midline
      const away = c.x >= P(s.headCentre).x ? 1 : 0;
      out.push(`<path d="M${f(c.x)} ${f(c.y - ey)} A${f(ex)} ${f(ey)} 0 1 ${away} ${f(c.x)} ${f(c.y + ey)}" fill="${PALETTE.skin}" stroke="${PALETTE.ink}" stroke-width="${f(swIn)}" stroke-linecap="round"/>`);
      if (ch.earring && sgn === 1) {
        const e = P(headPoint(s, 0.39, sgn * 1.5, L, 0.4));
        out.push(`<path d="M${f(e.x - 0.9)} ${f(e.y)} L${f(e.x + 0.9)} ${f(e.y)} M${f(e.x)} ${f(e.y - 0.9)} L${f(e.x)} ${f(e.y + 0.9)}" stroke="${PALETTE.ink}" stroke-width="${f(swIn * 1.3)}" stroke-linecap="round"/>`);
      }
    }
    return out.join('');
  };

  /* ------------------------------------------------------------- the torso */

  const torsoMarkup = () => {
    if (anatomy) {
      return union([{ d: trunk, fill: cloth }, { d: neck, fill: PALETTE.skin }], sw) +
        shaded(trunk, cloth, 'skin', nextId('c'), LIGHT) +
        landmarkLines(s, L, P, swIn, opts.neckLines === true);
    }
    const jacket = union([{ d: trunk, fill: cloth }, { d: neck, fill: PALETTE.skin }], sw) + shaded(trunk, cloth, clothTone, nextId('c'), LIGHT);

    // the front opening: shirt, tie and lapels, drawn from points on the
    // chest surface so they turn with the body
    const collarH = L.neckBase.cm - 0.5;
    const buttonH = L.hip.cm + (L.shoulder.cm - L.hip.cm) * 0.42;
    const cL = P(trunkPoint(s, collarH, 0.62, L, grow));
    const cR = P(trunkPoint(s, collarH, -0.62, L, grow));
    const btn = P(trunkPoint(s, buttonH, 0, L, grow));
    const width = Math.hypot(cL.x - cR.x, cL.y - cR.y);
    // The opening is on the front of the body. From behind there is nothing to
    // draw: the collar points are symmetric about the front, so from the back
    // they project as far apart as they do from the front, and the width test
    // below passed — which drew a white shirt V and two lapels on the back of
    // the jacket. Nothing in the manual had ever been drawn from behind, so no
    // plate showed it.
    const chest = trunkFacing(s, 0, view);
    let front = '';
    if (ch.outfit === 'tee') {
      // A tee has no front opening. The jacket's shirt V drawn on a tee is a
      // white panel on the chest, which on a target plate reads as a second
      // mark beside the coral ring. One crew neckline instead: a single arc
      // dipping below the neck base.
      const nH = L.neckBase.cm - 1.2;
      const nL = P(trunkPoint(s, nH, 0.56, L, grow));
      const nR = P(trunkPoint(s, nH, -0.56, L, grow));
      const nM = P(trunkPoint(s, nH - 3.4, 0, L, grow));
      if (chest < 0) {
        // the back of a tee is plain
      } else if (Math.hypot(nL.x - nR.x, nL.y - nR.y) > 3) {
        front += `<path d="M${f(nL.x)} ${f(nL.y)} Q${f(nM.x)} ${f(nM.y)} ${f(nR.x)} ${f(nR.y)}" fill="none" stroke="${PALETTE.ink}" stroke-width="${f(swIn)}" stroke-linecap="round"/>`;
      } else {
        // side view: the neckline shows as one short rule
        const k = P(trunkPoint(s, nH, 0.3, L, grow));
        front += `<path d="M${f(k.x)} ${f(k.y)} l0 3" stroke="${PALETTE.ink}" stroke-width="${f(swIn)}"/>`;
      }
      return jacket + front + part(headOutline, PALETTE.skin, sw);
    }
    if (chest < 0) {
      // the back of a jacket is plain
    } else if (width > 3) {
      const vPath = `M${f(cL.x)} ${f(cL.y)} L${f(btn.x)} ${f(btn.y)} L${f(cR.x)} ${f(cR.y)} Z`;
      front += `<path d="${vPath}" fill="${PALETTE.shirt}" stroke="${PALETTE.ink}" stroke-width="${f(swIn)}" stroke-linejoin="round"/>`;
      if (ch.tie) {
        const k0 = P(trunkPoint(s, collarH - 0.5, 0, L, grow));
        const k1 = P(trunkPoint(s, buttonH + 1, 0.16, L, grow));
        const k2 = P(trunkPoint(s, buttonH + 1, -0.16, L, grow));
        front += `<path d="M${f(k0.x - (k1.x - k2.x) * 0.3)} ${f(k0.y)} L${f(k1.x)} ${f(k1.y)} L${f(k2.x)} ${f(k2.y)} L${f(k0.x + (k1.x - k2.x) * 0.3)} ${f(k0.y)} Z" fill="${PALETTE.ink}"/>`;
      }
      // lapel edges, so the jacket reads as a jacket and not as a vest
      const l0 = P(trunkPoint(s, collarH - 1, 0.78, L, grow));
      const l1 = P(trunkPoint(s, buttonH + 6, 0.2, L, grow));
      const r0 = P(trunkPoint(s, collarH - 1, -0.78, L, grow));
      const r1 = P(trunkPoint(s, buttonH + 6, -0.2, L, grow));
      front += `<path d="M${f(l0.x)} ${f(l0.y)} L${f(l1.x)} ${f(l1.y)} M${f(r0.x)} ${f(r0.y)} L${f(r1.x)} ${f(r1.y)}" stroke="${PALETTE.ink}" stroke-width="${f(swIn)}" fill="none"/>`;
      if (ch.pin) {
        const pin = P(trunkPoint(s, buttonH + 14, 0.5, L, grow + 0.2));
        front += `<circle cx="${f(pin.x)}" cy="${f(pin.y)}" r="${f(0.9)}" fill="${PALETTE.shirt}" stroke="${PALETTE.ink}" stroke-width="${f(swIn)}"/>`;
      }
    } else {
      // side view: the collar shows as one short rule
      const k = P(trunkPoint(s, collarH, 0.3, L, grow));
      front += `<path d="M${f(k.x)} ${f(k.y)} l0 3" stroke="${PALETTE.ink}" stroke-width="${f(swIn)}"/>`;
    }
    return jacket + front + part(headOutline, PALETTE.skin, sw);
  };

  /* ---------------------------------------------------------- hair + face */

  const headMarkup = () => {
    const hairClip = nextId('h');
    // A long-haired head carries a mass round the back of it. Drawn before the
    // head it sits behind the face, which is what a front view wants; drawn
    // after, it covers the skull, which is what a view from behind wants. From
    // behind the old order showed a bare nape with a dark rim round it — a
    // head drawn from the front and looked at from the back. Nothing in the
    // manual had been drawn from behind until the turn sequence.
    //
    // The switch is at a third of the way past profile, not at profile itself:
    // just past profile the near eye is still visible at the edge of the face,
    // and hair drawn over it would put an eye on the back of a head. Between
    // the two positions the mass changes sides in one step, which a continuous
    // animation would show as a flip; every sequence in this manual is a set of
    // stills, and no frame is drawn inside that band.
    let mass = '';
    if (ch.hair === 'long') {
      const secs = [];
      for (let i = 0; i <= 12; i++) {
        const t = 0.1 + (i / 12) * 0.9;
        const sec = headSection(Math.max(0.12, t), L);
        const hf = s.headFrame;
        secs.push({
          c: {
            x: s.chin.x + hf.up.x * L.headHeight.cm * t,
            y: s.chin.y + hf.up.y * L.headHeight.cm * t,
            z: s.chin.z + hf.up.z * L.headHeight.cm * t,
          },
          a: sec.a + 1.6,
          b: sec.b + 1.8,
          right: hf.right,
          fwd: hf.fwd,
        });
      }
      mass = part(loftPath(secs, P), PALETTE.ink, sw);
    }
    const turnedAway = facing(s, 0, view) < -0.35;
    let out = turnedAway ? '' : mass;
    out += part(headOutline, PALETTE.skin, sw);
    out += shaded(headOutline, PALETTE.skin, 'skin', nextId('c'), { x: 1.1, y: 0.7 });
    if (!anatomy && ch.hair) {
      out += `<clipPath id="${hairClip}"><path d="${headOutline}"/></clipPath>` +
        `<path d="${hairRegion()}" fill="${hairFill}" clip-path="url(#${hairClip})"/>` +
        // The hair is clipped to the head's own path, so it covers the inner
        // half of the silhouette stroke wherever it reaches the edge. Drawing
        // the outline again puts the full weight back, so the silhouette is one
        // even line over skin and over hair alike.
        `<path d="${headOutline}" fill="none" stroke="${PALETTE.ink}" stroke-width="${f(sw * 2)}" stroke-linejoin="round"/>`;
    }
    if (turnedAway) out += mass;
    if (!anatomy) out += faceParts(turnedAway);
    return out;
  };

  /* ------------------------------------------------------- depth and order */

  const depthOf = (...pts) => pts.reduce((a, p) => a + P(p).z, 0) / pts.length;
  const zArmL = depthOf(s.armL.elbow, s.armL.wrist);
  const zArmR = depthOf(s.armR.elbow, s.armR.wrist);
  const zLegL = depthOf(s.legL.knee, s.legL.ankle);
  const zLegR = depthOf(s.legR.knee, s.legR.ankle);
  const zTrunk = depthOf(s.chest, s.pelvis);

  const leftIsFar = zArmL <= zArmR;
  const farArm = leftIsFar ? s.armL : s.armR;

  if (anatomy) {
    // The body map is one body. Every part is drawn stroke-first, fill-second
    // in a single group, so the outline falls only around the outside of the
    // figure — no seam at the hip, no circle at the elbow. A reader looking
    // for a landmark must not have to read a joint first.
    const parts = [
      { d: trunk, fill: cloth },
      { d: neck, fill: PALETTE.skin },
      { d: headOutline, fill: PALETTE.skin },
    ];
    for (const a of [s.armL, s.armR]) {
      const { pts, r } = armChain(a);
      parts.push({ d: tubePath(pts, r), fill: cloth }, { d: handShape(a), fill: PALETTE.skin }, { d: thumbShape(a), fill: PALETTE.skin });
    }
    for (const l of [s.legL, s.legR]) {
      const { pts, r } = legChain(l);
      parts.push({ d: tubePath(pts, r), fill: cloth }, { d: shoeShape(l), fill: cloth });
    }
    const id = nextId('u');
    const clip = parts.map((q) => `<path d="${q.d}"/>`).join('');
    const body =
      union(parts, sw) +
      `<clipPath id="${id}">${clip}</clipPath>` +
      `<g clip-path="url(#${id})">` +
      parts.map((q) => `<path d="${q.d}" fill="url(#${patNs}-stipple-skin)"/>`).join('') +
      `<g transform="translate(${f(-LIGHT.x)} ${f(-LIGHT.y)})">${parts.map((q) => `<path d="${q.d}" fill="${PALETTE.skin}"/>`).join('')}</g>` +
      `</g>` +
      landmarkLines(s, L, P, swIn, opts.neckLines === true);
    return finish(body, { P, s, width, label, sw, swIn });
  }
  // An arm that hangs beside the trunk is drawn behind it, so the shoulder
  // line of the jacket stays clean; an arm that crosses the body, or that is
  // raised to the head, is drawn in front. Depth decides everything else.
  const crosses = (a) => [P(a.wrist), P(a.tip), P(a.elbow)].some((q) => pointInPoly(q, trunkPoly));
  const raised = (a) => P(a.wrist).y < P(s.chest).y - 4;
  const armZ = (z, a) => (Math.abs(z - zTrunk) >= 6 ? z : crosses(a) || raised(a) ? zTrunk + 1 : zTrunk - 1);

  const layers = [
    { key: 'legFar', z: Math.min(zLegL, zLegR), draw: () => drawLeg(leftIsFar ? s.legL : s.legR) },
    { key: 'legNear', z: Math.max(zLegL, zLegR), draw: () => drawLeg(leftIsFar ? s.legR : s.legL) },
    { key: 'torso', z: zTrunk, draw: () => torsoMarkup() + headMarkup() },
    { key: 'armFar', z: armZ(Math.min(zArmL, zArmR), leftIsFar ? s.armL : s.armR), draw: () => drawArm(leftIsFar ? s.armL : s.armR) },
    { key: 'armNear', z: armZ(Math.max(zArmL, zArmR), leftIsFar ? s.armR : s.armL), draw: () => drawArm(leftIsFar ? s.armR : s.armL) },
  ];
  // Canonical order first; depth only overrides it when the difference is real.
  // At the front view every part is at the same depth, and a sort that trusted
  // depth there would put one arm behind the trunk for no reason.
  layers.sort((a, b) => {
    if (Math.abs(a.z - b.z) < 6) return 0;
    return a.z - b.z;
  });

  const body = layers.map((l) => l.draw()).join('');
  return finish(body, { P, s, width, label, sw, swIn });
}

/** the frame: what the plate is drawn into, and how big it is */
function finish(body, { P, s, width, label }) {

  const all = [
    P(s.headTop), P(s.pelvis), P(s.armL.tip), P(s.armR.tip), P(s.armL.elbow), P(s.armR.elbow),
    P(s.legL.toe), P(s.legR.toe), P(s.legL.heel), P(s.legR.heel), P(s.legL.knee), P(s.legR.knee),
    P(s.legL.ankle), P(s.legR.ankle),
  ];
  const margin = 7;
  const minX = Math.min(...all.map((p) => p.x)) - margin;
  const maxX = Math.max(...all.map((p) => p.x)) + margin;
  const minY = Math.min(...all.map((p) => p.y)) - margin;
  const maxY = Math.max(0, ...all.map((p) => p.y)) + 3;
  const W = maxX - minX;
  const H = maxY - minY;

  const defs =
    STIPPLE('skin', PALETTE.skinShadow) +
    STIPPLE('cloth', PALETTE.clothShadow) +
    STIPPLE('hair', PALETTE.skinShadow, 0.36, 0.95, 0.92);

  return {
    svg: body,
    defs,
    box: { minX, minY, W, H },
    width,
    label,
    P,
    scale: W / width, // centimetres per displayed pixel, for lettering
  };
}

/**
 * A few anatomical surface lines, so a body map reads as a body and not as a
 * bare mannequin. Each is a named landmark in the drawing's own geometry; the
 * names are the ones the plates label.
 */
function landmarkLines(s, L, P, sw, neckLines = false) {
  const out = [];
  const line = (pts, opacity = 0.34) =>
    `<path d="M${pts.map((p) => `${f(P(p).x)} ${f(P(p).y)}`).join(' L')}" stroke="${PALETTE.ink}" stroke-width="${f(sw)}" fill="none" stroke-linecap="round" opacity="${opacity}"/>`;
  const sh = L.shoulder.cm;
  const notch = sh - 2;
  const xiphoid = sh - 21;
  // clavicles only where the neck is the subject: on a whole-body map they
  // read as a neckline, and a reader looking for a landmark should not have
  // to wonder whether the figure is wearing something.
  if (neckLines) {
    for (const sgn of [-1, 1]) {
      out.push(line([0, 1, 2, 3].map((i) => trunkPoint(s, notch + (i / 3) * 2.5, sgn * (0.12 + (i / 3) * 1.03), L)), 0.6));
    }
  }
  // the sternum, from the notch to the xiphoid
  out.push(line([0, 1, 2].map((i) => trunkPoint(s, notch - (i / 2) * (notch - xiphoid), 0, L))));
  // the costal margin: an inverted V from the xiphoid down and out
  for (const sgn of [-1, 1]) {
    out.push(line([0, 1, 2].map((i) => trunkPoint(s, xiphoid - (i / 2) * 13, sgn * (i / 2) * 0.85, L))));
  }
  // iliac crests
  for (const sgn of [-1, 1]) {
    out.push(line([0, 1, 2].map((i) => trunkPoint(s, L.hip.cm + 9 - (i / 2) * 3, sgn * (0.85 - (i / 2) * 0.4), L))));
  }
  if (neckLines) {
    // The two sternocleidomastoid muscles run from behind the ear to the
    // notch. Between them, low in the neck, is the carotid triangle — the
    // landmark the head-and-neck plate marks.
    for (const sgn of [-1, 1]) {
      const a = headPoint(s, 0.3, sgn * 1.35, L, 0);
      const b = trunkPoint(s, L.neckBase.cm, sgn * 0.16, L);
      out.push(line([a, b], 0.7));
    }
    // the larynx: one short mark on the midline
    out.push(line([headPoint(s, 0.16, 0.12, L, 0.2), headPoint(s, 0.1, 0, L, 0.3), headPoint(s, 0.16, -0.12, L, 0.2)], 0.7));
  }
  return out.join('');
}

/**
 * Compose a plate: one figure, its targets, and its lettering, in one SVG.
 *
 * A plate is redrawn per language rather than having its lettering swapped,
 * because a label must never sit on top of the drawing (FIGURE-STYLE §6).
 */
export function renderPlate(solved, opts = {}) {
  const { targets = [], width = 320, cmPerPx, label = '', labelSide = 'right' } = opts;
  const fig = renderFigure(solved, opts);
  const { P } = fig;
  // A plate may be a window onto part of the figure — the head and neck, say —
  // rather than the whole body. The window is in the same centimetres, so the
  // drawing inside it is not redrawn or rescaled, only framed.
  const box = opts.window || fig.box;
  const below = labelSide === 'below';
  // A gloss may be one line or several: the plate wraps it rather than letting a
  // long sentence push the drawing off the card.
  const linesOf = (t) => [t.label, ...(Array.isArray(t.gloss) ? t.gloss : t.gloss ? [t.gloss] : [])].filter(Boolean);
  const longest = targets.reduce((m, t) => Math.max(m, ...linesOf(t).map(textEm)), 0);
  const mostLines = targets.reduce((m, t) => Math.max(m, linesOf(t).length), 0);
  // Room for the lettering is reserved from the label's own length. A plate
  // that fits its drawing and clips its label has failed §6 as surely as one
  // with no label at all.
  const scaleGuess = cmPerPx || box.W / width;
  const sizeGuess = 13 * scaleGuess;
  const textPad = longest ? longest * sizeGuess + 3 : 0;
  const padLeft = opts.padLeft ?? (labelSide === 'left' ? textPad || 6 : 6);
  const padRight = opts.padRight ?? (labelSide === 'right' ? textPad || 6 : 6);
  // no lettering, no lettering margin: an empty 46 cm gutter is a void
  const gutter = targets.length ? null : 6;
  // Under the drawing the lettering needs height instead of width, and the plate
  // widens only when a label cannot fit the window it was given. The drawing is
  // never shrunk to make room for words.
  const band = below && targets.length ? mostLines * sizeGuess * 1.34 + 2.5 : 0;
  const W = below
    ? Math.max(box.W, longest * sizeGuess + 4)
    : box.W + (gutter ?? padLeft) + (gutter ?? padRight);
  const minX = below ? box.minX - (W - box.W) / 2 : box.minX - (gutter ?? padLeft);
  const H = box.H + band;
  const minY = box.minY;
  // A plate can be drawn at a fixed scale instead of fitted to a width, so the
  // 176 cm man and the 160 cm woman can stand on the same ruler — which is the
  // whole point of the first two items on the test sheet.
  const px = cmPerPx ? W / cmPerPx : width;
  const scale = W / px;

  const marks = [];
  const extra = opts.extra ? opts.extra(P, solved) : '';
  for (const t of targets) {
    const at = typeof t.at === 'string' ? LANDMARKS[t.at] : t.at;
    const p = P(at(solved, solved.L));
    const r = t.radius ?? 3.4;
    const size = 13 * scale; // never smaller than 13px at the displayed size
    const ring =
      `<circle cx="${f(p.x)}" cy="${f(p.y)}" r="${f(r)}" fill="none" stroke="${PALETTE.act}" stroke-width="${f(0.9)}"/>` +
      `<circle cx="${f(p.x)}" cy="${f(p.y)}" r="${f(r * 0.22)}" fill="${PALETTE.act}"/>`;
    const lines = linesOf(t);
    if (below) {
      // The label sits under the drawing, centred on the ring, so the plate is as
      // wide as the body part and the words never cross it.
      const widest = Math.max(...lines.map(textEm)) * size;
      const bandTop = box.minY + box.H;
      const lx = Math.max(minX + widest / 2 + 1, Math.min(minX + W - widest / 2 - 1, p.x));
      marks.push(
        ring +
        `<path d="M${f(p.x)} ${f(p.y + r)} L${f(lx)} ${f(bandTop + size * 0.25)}" stroke="${PALETTE.ink}" stroke-width="${f(scale)}" fill="none"/>`,
      );
      lines.forEach((s, i) => {
        marks.push(
          `<text x="${f(lx)}" y="${f(bandTop + size * (1.2 + i * 1.34))}" font-size="${f(size)}" font-weight="${i ? 400 : 600}" fill="${PALETTE.ink}" text-anchor="middle"${i ? ' opacity="0.72"' : ''}>${escape(s)}</text>`,
        );
      });
      continue;
    }
    const dir = t.side === 'left' ? -1 : 1;
    const edge = dir > 0 ? minX + W - padRight + 3 : minX + padLeft - 3;
    const lx = edge;
    const ly = p.y + (t.dy ?? 0);
    marks.push(
      ring +
      `<path d="M${f(p.x + dir * r)} ${f(p.y)} L${f(lx)} ${f(ly)}" stroke="${PALETTE.ink}" stroke-width="${f(scale)}" fill="none"/>`,
    );
    const anchor = dir > 0 ? 'start' : 'end';
    const tx = lx + dir * 1.2;
    marks.push(
      `<text x="${f(tx)}" y="${f(ly - 0.4)}" font-size="${f(size)}" font-weight="600" fill="${PALETTE.ink}" text-anchor="${anchor}">${escape(lines[0] || '')}</text>`,
    );
    for (const [i, s] of lines.slice(1).entries()) {
      marks.push(
        `<text x="${f(tx)}" y="${f(ly + size * (1.25 + i * 1.25))}" font-size="${f(size)}" font-weight="400" fill="${PALETTE.ink}" text-anchor="${anchor}" opacity="0.72">${escape(s)}</text>`,
      );
    }
  }

  // A window is a window: the drawing is cut at its edge, so a shoulder cannot
  // reach into the lettering beside the plate or the band under it. Without this
  // the figure simply carried on into the words, and the label sat on the jacket.
  const clipped = Boolean(opts.window);
  const clipId = nextId('win');

  return (
    `<svg class="figure" viewBox="${f(minX)} ${f(minY)} ${f(W)} ${f(H)}" width="${f(px)}" height="${f((px * H) / W)}" ` +
    `role="img" aria-label="${escape(label)}" xmlns="http://www.w3.org/2000/svg" font-family="Jost, Prompt, 'Noto Sans SC', 'Noto Sans JP', 'Noto Sans KR', sans-serif">` +
    `<defs>${fig.defs}${clipped ? `<clipPath id="${clipId}"><rect x="${f(box.minX)}" y="${f(box.minY)}" width="${f(box.W)}" height="${f(box.H)}"/></clipPath>` : ''}</defs>` +
    `<rect x="${f(minX)}" y="${f(minY)}" width="${f(W)}" height="${f(H)}" fill="${PALETTE.paper}"/>` +
    (clipped ? `<g clip-path="url(#${clipId})">${fig.svg}${extra}</g>` : fig.svg + extra) + marks.join('') +
    `</svg>`
  );
}

const escape = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
