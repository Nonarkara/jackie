/**
 * The numbers a figure is built from.
 *
 * Every value here is either MEASURED — taken from a sample that published it,
 * with the key into `research/anthropometry.md` — or DERIVED, which means no
 * opened source measured it and a rule was used instead. The rig never hides
 * the difference: `basis` is carried through to the plate, and the test sheet
 * prints it. A figure whose proportions were quietly invented is exactly the
 * thing this file exists to prevent.
 *
 * Ratios are taken from the sample that measured them and applied to the
 * target stature. That is a scaling assumption — adult proportions are close to
 * scale-invariant — and it is stated rather than buried. Where two samples
 * measured the same landmark under different definitions, the research file
 * says "do not average or mix", so this file picks one and says which.
 */

/** Samples, exactly as the research table records them. cm unless noted. */
export const SAMPLES = {
  'rahman-2018-four-asian-countries': {
    note: '200 students, four Asian countries; Yodpijit et al. 2004 Thai column',
    male: { stature: 168.6, eyeHeight: 156.4, shoulderHeight: 139.6 },
    female: { stature: 157.5, eyeHeight: 145.8, shoulderHeight: 131.1 },
  },
  'chittawatanarat-2012-height-prediction-thai': {
    note: 'Chiang Mai community sample, n=500 per sex, under 60',
    male: { stature: 166.1, kneeHeight: 48.6, handLength: 18.4 },
    female: { stature: 155.1, kneeHeight: 42.1, handLength: 17.1 },
  },
  'jitapunkul-1998-long-bone-thai': {
    note: 'hospital sample, 18+; arm span measured erect',
    male: { stature: 167.0, armSpan: 169.3, footLength: 24.9 },
    female: { stature: 158.2, armSpan: 158.1, footLength: 22.5 },
  },
  'tanprom-2014-physical-measurement-database': {
    note: 'medical students 20-35; not a population sample',
    male: { stature: 174.6, headCircumference: 57.47 },
    female: { stature: 160.15, headCircumference: 54.73 },
  },
  'buri-1985-shoulder-chest-waist-hip-thai': {
    note: 'Siriraj 1985, n=2,008 adults 15-88; "shoulder girdle" diameter, closest to biacromial, not bideltoid',
    male: { shoulderGirdle: 37.1 },
    female: { shoulderGirdle: 33.2 },
  },
};

/** Head breadth and depth from circumference, from the samples that published both. */
const HEAD_FROM_CIRCUMFERENCE = {
  breadth: 0.277, // 154/561 Chinese 50th; 160.5/573.5 Korean 20s
  depth: 0.328, //   184/561 Chinese 50th; 185.5/573.5 Korean 20s
  source: 'gbt-10000-1988-chinese-adult-dimensions, sizekorea-2021-body-dimensions',
};

/**
 * The two lead figures. Stature and head height are the project's own rulings
 * in docs/FIGURE-STYLE.md §3, not this file's invention.
 */
export const FIGURES = {
  man: {
    id: 'man',
    label: { en: 'The man' },
    stature: 176,
    heads: 7.45, // 176 / 23.6
    headHeightCm: 23.6,
    sex: 'male',
  },
  woman: {
    id: 'woman',
    label: { en: 'The woman' },
    stature: 160,
    heads: 7.25, // 160 / 22.1
    headHeightCm: 22.1,
    sex: 'female',
  },
  // The other person is drawn at the population mean, not at the lead's
  // height: docs/FIGURE-STYLE.md §4 says the other is drawn from what the
  // evidence says predicts violence, and stature is not one of those things.
  // 169.5 cm is the SizeThailand national mean for Thai adult men (§3).
  other: {
    id: 'other',
    label: { en: 'The other person' },
    stature: 169.5,
    heads: 7.18, // 169.5 / 23.6
    headHeightCm: 23.6,
    sex: 'male',
  },
};

/** ratio of a landmark to stature, from the sample that measured it */
function ratio(sampleKey, sex, field) {
  const s = SAMPLES[sampleKey][sex];
  return { value: s[field] / s.stature, source: sampleKey };
}

/**
 * Build the landmark table for one figure. Returns cm, measured from the floor.
 * `basis` is 'measured' or 'derived'; `rule` explains a derived value.
 */
export function landmarks(figureId) {
  const fig = FIGURES[figureId];
  const sex = fig.sex;
  const H = fig.stature;
  // Head height does not scale with stature — which is exactly why the woman
  // has a higher head-to-body ratio than the man (§3 rule 2). It is held at the
  // figure's own value rather than recomputed from a ratio.
  const headHeight = fig.headHeightCm ?? H / fig.heads;

  const eye = ratio('rahman-2018-four-asian-countries', sex, 'eyeHeight');
  const shoulder = ratio('rahman-2018-four-asian-countries', sex, 'shoulderHeight');
  const knee = ratio('chittawatanarat-2012-height-prediction-thai', sex, 'kneeHeight');
  const span = ratio('jitapunkul-1998-long-bone-thai', sex, 'armSpan');
  const girdle = SAMPLES['buri-1985-shoulder-chest-waist-hip-thai'][sex].shoulderGirdle;
  const hand = SAMPLES['chittawatanarat-2012-height-prediction-thai'][sex].handLength;
  const foot = SAMPLES['jitapunkul-1998-long-bone-thai'][sex].footLength;
  const headCirc = SAMPLES['tanprom-2014-physical-measurement-database'][sex].headCircumference;

  const cm = (r) => +(H * r.value).toFixed(2);

  // Arm: span is fingertip to fingertip, so it is the shoulder girdle plus two
  // arms. Subtracting the girdle is arithmetic, not a new measurement.
  const armLength = (H * span.value - girdle) / 2;
  const upperAndFore = armLength - hand;

  const L = {
    headTop: { cm: H, basis: 'measured', source: 'docs/FIGURE-STYLE.md §3 (ruling)' },
    headHeight: { cm: +headHeight.toFixed(2), basis: 'measured', source: 'docs/FIGURE-STYLE.md §3 (ruling)' },
    eye: { cm: cm(eye), basis: 'measured', source: eye.source },
    chin: {
      cm: +(H - headHeight).toFixed(2),
      basis: 'derived',
      rule: 'top of head minus head height',
    },
    shoulder: { cm: cm(shoulder), basis: 'measured', source: shoulder.source },
    knee: { cm: cm(knee), basis: 'measured', source: knee.source },
    shoulderGirdle: { cm: girdle, basis: 'measured', source: 'buri-1985-shoulder-chest-waist-hip-thai' },
    handLength: { cm: hand, basis: 'measured', source: 'chittawatanarat-2012-height-prediction-thai' },
    footLength: { cm: foot, basis: 'measured', source: 'jitapunkul-1998-long-bone-thai' },
    footBreadth: {
      cm: +(foot * 0.39).toFixed(2),
      basis: 'derived',
      rule: 'foot length x 0.39; Chinese adult men 96/247, Korean men in their 20s 100/254.5. No female breadth was found, so the same ratio is used',
      source: 'research/anthropometry.md (gbt-10000-1988, sizekorea-2021)',
    },
    headBreadth: {
      cm: +(headCirc * HEAD_FROM_CIRCUMFERENCE.breadth).toFixed(2),
      basis: 'derived',
      rule: `head circumference x ${HEAD_FROM_CIRCUMFERENCE.breadth}; ratio from ${HEAD_FROM_CIRCUMFERENCE.source}`,
    },
    headDepth: {
      cm: +(headCirc * HEAD_FROM_CIRCUMFERENCE.depth).toFixed(2),
      basis: 'derived',
      rule: `head circumference x ${HEAD_FROM_CIRCUMFERENCE.depth}; ratio from ${HEAD_FROM_CIRCUMFERENCE.source}`,
    },
    armLength: {
      cm: +armLength.toFixed(2),
      basis: 'derived',
      rule: '(arm span - shoulder girdle) / 2; span and girdle both measured',
    },

    // Nothing in an opened source measured these for Thai adults. They are
    // named, listed, and flagged so a plate can say so.
    neckBase: {
      cm: +(cm(shoulder) + 2.3).toFixed(2),
      basis: 'derived',
      rule: 'just above the acromion line; no opened source measured Thai cervical height',
    },
    upperArm: {
      cm: +(upperAndFore * 0.45).toFixed(2),
      basis: 'derived',
      rule: '45% of arm minus hand; NO opened source measured the Thai elbow split',
    },
    forearm: {
      cm: +(upperAndFore * 0.55).toFixed(2),
      basis: 'derived',
      rule: '55% of arm minus hand; NO opened source measured the Thai elbow split',
    },
    hip: {
      cm: +(H * 0.53).toFixed(2),
      basis: 'derived',
      rule: 'hip joint centre at 0.53 stature; NO opened source measured Thai hip joint height',
    },
    ankle: {
      cm: +(H * 0.039).toFixed(2),
      basis: 'derived',
      rule: 'ankle joint at 0.039 stature; NO opened source measured Thai ankle height',
    },
    hipJointSpacing: {
      cm: +(H * 0.105).toFixed(2),
      basis: 'derived',
      rule: 'hip joint centres at 0.105 stature apart; NO opened source measured this for Thai adults',
    },
    hipBreadth: {
      cm: +(H * 0.19).toFixed(2),
      basis: 'derived',
      rule: 'outer hip breadth at 0.19 stature; NO opened source measured this for Thai adults',
    },
    waistBreadth: {
      cm: +(girdle * 0.84).toFixed(2),
      basis: 'derived',
      rule: 'waist at 84% of the shoulder girdle; NO opened source measured Thai waist breadth',
    },
    chestDepth: {
      cm: +(H * 0.115).toFixed(2),
      basis: 'derived',
      rule: 'chest depth at 0.115 stature, used only in the side view; NO opened source measured Thai chest depth',
    },
  };

  L.thigh = { cm: +(L.hip.cm - L.knee.cm).toFixed(2), basis: 'derived', rule: 'hip minus knee' };
  L.shank = { cm: +(L.knee.cm - L.ankle.cm).toFixed(2), basis: 'derived', rule: 'knee minus ankle' };

  // Three more the drawing cannot do without. None of them was measured for
  // Thai adults in an opened source, so all three are flagged the same way.
  L.neckBreadth = {
    cm: +(L.headBreadth.cm * 0.72).toFixed(2),
    basis: 'derived',
    rule: 'neck at 72% of head breadth; NO opened source measured Thai neck circumference or breadth',
  };
  L.handBreadth = {
    cm: +(hand * 0.42).toFixed(2),
    basis: 'derived',
    rule: 'hand breadth at 42% of hand length; NO opened source measured Thai hand breadth',
  };
  L.crotch = {
    cm: +(H * 0.47).toFixed(2),
    basis: 'derived',
    rule: 'crotch height at 0.47 stature; NO opened source measured Thai crotch height',
  };
  return L;
}

/** which landmarks are invented rather than measured — the test sheet prints this */
export function derivedLandmarks(figureId) {
  const L = landmarks(figureId);
  return Object.entries(L).filter(([, v]) => v.basis === 'derived').map(([k, v]) => ({ name: k, ...v }));
}
