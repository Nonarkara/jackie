/**
 * Who is drawn.
 *
 * Two readers, one other person, and the people who help — exactly as
 * docs/FIGURE-STYLE.md §4 allows: the man and the woman the manual is written
 * for, a figure drawn from what the evidence says predicts violence — male,
 * young adult, intoxicated or agitated, and doing the escalation sequence —
 * and the bystanders the manual tells the reader to go to. Nothing else
 * varies, because nothing else in the evidence varies.
 *
 * `anatomy` is not a person. It is the bare body the target plates use: no
 * clothes, no face, no hair, because the reader is looking for a landmark.
 *
 * The skin tone is the same for every figure on purpose. §4 forbids using
 * skin colour to mark who is dangerous, and the research behind it found no
 * demographic profile that identifies a violent person. What varies between
 * the other people in this manual is what they are doing.
 */

export const CHARACTERS = {
  man: {
    build: 'broad',
    hair: 'buzz',
    hairFront: 0.8, //  where the hairline sits, as a fraction of head height
    hairSide: 0.62,
    glasses: true, //   the man's signature, and only his
    tie: true,
    pin: true,
    earring: true,
    cuffBands: true,
    outfit: 'suit',
    brow: 0,
  },
  woman: {
    build: 'slim',
    hair: 'long',
    hairFront: 0.86,
    hairSide: 0.58,
    glasses: false,
    outfit: 'jacket',
    brow: 0,
  },
  other: {
    build: 'broad',
    hair: 'crop',
    hairFront: 0.78,
    hairSide: 0.6,
    glasses: false,
    outfit: 'tee',
    bottle: true,
    brow: 1, //        brows down: the face carries the state, the body carries the information
  },
  // The same body, drawn for the target map: no bottle, no expression. A map
  // plate is about where, not who, and a prop in the hand would be a second
  // thing for the reader to look at.
  map: {
    build: 'broad',
    hair: 'crop',
    hairFront: 0.78,
    hairSide: 0.6,
    glasses: false,
    outfit: 'tee',
    brow: 0,
  },
  // The person who helps — a shop worker, a passer-by. Drawn from the same
  // body as the other person, on purpose: FIGURE-STYLE §4 says appearance is
  // never what marks danger, so the reader must not be able to tell a helper
  // from a threat by looking. What differs is what they are doing.
  bystander: {
    build: 'broad',
    hair: 'crop',
    hairFront: 0.78,
    hairSide: 0.6,
    glasses: false,
    outfit: 'tee',
    brow: 0,
  },
  anatomy: {
    build: 'broad',
    hair: null,
    glasses: false,
    outfit: 'none',
  },
};
