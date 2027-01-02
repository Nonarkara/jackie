/* Jackie figure rig.
 * Solid flat figures, drawn in code. Defender is ink, the other person is coral.
 * Each key pose holds, then snaps to the next. A ghost shows the pose just left.
 */
(function (root) {
  'use strict';

  var INK = '#0b1b3f';
  var CORAL = '#8c1d2c';
  var TEAL = '#0b1b3f';
  var PAPER = '#f7f4ec';
  var SIGNAL = '#ffe100';
  var HOLD = 600;
  var SNAP = 280;

  function pose(kind, x, face) {
    var s = face < 0 ? -1 : 1;
    var base = {
      stand: { face: s, head: [x, 36], neck: [x, 54], hip: [x, 112], lHand: [x - 22 * s, 92], rHand: [x + 22 * s, 92], lFoot: [x - 16, 176], rFoot: [x + 16, 176] },
      guard: { face: s, head: [x, 38], neck: [x, 56], hip: [x, 114], lHand: [x - 10 * s, 46], rHand: [x + 14 * s, 48], lFoot: [x - 18, 176], rFoot: [x + 12, 176] },
      run: {
        face: s,
        head: [x + 2 * s, 23],
        neck: [x + 1 * s, 34],
        hip: [x, 89],
        lHand: [x + 36 * s, 62],
        rHand: [x + 14 * s, 77],
        lFoot: [x - 52 * s, 147],
        rFoot: [x + 27 * s, 175]
      },
      reach: { face: s, head: [x, 36], neck: [x, 54], hip: [x, 112], lHand: [x - 16 * s, 88], rHand: [x + 42 * s, 78], lFoot: [x - 16, 176], rFoot: [x + 18, 176] },
      low: { face: s, head: [x, 58], neck: [x, 76], hip: [x, 128], lHand: [x - 20 * s, 104], rHand: [x + 20 * s, 104], lFoot: [x - 22, 176], rFoot: [x + 22, 176] },
      sit: { face: s, head: [x, 64], neck: [x, 82], hip: [x, 128], lHand: [x - 18 * s, 112], rHand: [x + 18 * s, 112], lFoot: [x - 10, 158], rFoot: [x + 22, 158] },
      cover: { face: s, head: [x, 86], neck: [x, 102], hip: [x + 10, 140], lHand: [x - 8, 78], rHand: [x + 16, 80], lFoot: [x - 36, 158], rFoot: [x + 34, 164] }
    };
    return base[kind] || base.stand;
  }

  function lerp(a, b, t) { return a + (b - a) * t; }
  function lerpPt(a, b, t) { return [lerp(a[0], b[0], t), lerp(a[1], b[1], t)]; }
  function mixPose(a, b, t) {
    if (!a) return b;
    if (!b) return a;
    return {
      face: t < 0.5 ? a.face : b.face,
      head: lerpPt(a.head, b.head, t),
      neck: lerpPt(a.neck, b.neck, t),
      hip: lerpPt(a.hip, b.hip, t),
      lHand: lerpPt(a.lHand, b.lHand, t),
      rHand: lerpPt(a.rHand, b.rHand, t),
      lFoot: lerpPt(a.lFoot, b.lFoot, t),
      rFoot: lerpPt(a.rFoot, b.rFoot, t)
    };
  }

  function limb(x1, y1, x2, y2, color, w) {
    return '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 +
      '" stroke="' + color + '" stroke-width="' + w + '" stroke-linecap="round"/>';
  }

  function person(p, color, opacity) {
    if (!p) return '';
    var h = p.head, n = p.neck, hip = p.hip;
    var face = p.face || 1;
    var eyeX = h[0] + 5 * face;
    var noseX = h[0] + 12 * face;
    var torso = 'M' + (n[0] - 11) + ' ' + n[1] +
      ' L' + (n[0] + 11) + ' ' + n[1] +
      ' L' + (hip[0] + 13) + ' ' + hip[1] +
      ' L' + (hip[0] - 13) + ' ' + hip[1] + ' Z';
    return '<g class="fig" opacity="' + (opacity == null ? 1 : opacity) + '">' +
      '<path d="' + torso + '" fill="' + color + '"/>' +
      limb(n[0], n[1] + 4, p.lHand[0], p.lHand[1], color, 11) +
      limb(n[0], n[1] + 4, p.rHand[0], p.rHand[1], color, 11) +
      limb(hip[0], hip[1], p.lFoot[0], p.lFoot[1], color, 12) +
      limb(hip[0], hip[1], p.rFoot[0], p.rFoot[1], color, 12) +
      '<circle cx="' + p.lHand[0] + '" cy="' + p.lHand[1] + '" r="7" fill="' + color + '"/>' +
      '<circle cx="' + p.rHand[0] + '" cy="' + p.rHand[1] + '" r="7" fill="' + color + '"/>' +
      '<circle cx="' + h[0] + '" cy="' + h[1] + '" r="15" fill="' + color + '"/>' +
      '<circle cx="' + eyeX + '" cy="' + (h[1] - 2) + '" r="2.4" fill="' + PAPER + '"/>' +
      '<path d="M' + noseX + ' ' + (h[1] - 1) + ' l' + (5 * face) + ' 3 l' + (-5 * face) + ' 3" fill="none" stroke="' + PAPER + '" stroke-width="2" stroke-linecap="round"/>' +
      '</g>';
  }

  function scaled(p, color, scale) {
    if (!p) return '';
    if (!scale || scale === 1) return person(p, color);
    var fx = (p.lFoot[0] + p.rFoot[0]) / 2;
    return '<g transform="translate(' + fx + ' 176) scale(' + scale + ') translate(' + (-fx) + ' -176)">' + person(p, color) + '</g>';
  }

  function grip(x, y) {
    return '<g class="grip">' +
      '<circle cx="' + x + '" cy="' + y + '" r="11" fill="none" stroke="' + INK + '" stroke-width="3"/>' +
      '<circle cx="' + x + '" cy="' + y + '" r="3.5" fill="' + INK + '"/>' +
      '</g>';
  }

  function arrow(x1, y1, x2, y2) {
    var ang = Math.atan2(y2 - y1, x2 - x1);
    var a1 = ang + 2.55, a2 = ang - 2.55;
    return '<g class="arrow" stroke="' + TEAL + '" fill="' + TEAL + '" stroke-width="5" stroke-linecap="round">' +
      '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '"/>' +
      '<polygon points="' + x2 + ',' + y2 + ' ' + (x2 + 14 * Math.cos(a1)) + ',' + (y2 + 14 * Math.sin(a1)) + ' ' +
      (x2 + 14 * Math.cos(a2)) + ',' + (y2 + 14 * Math.sin(a2)) + '"/>' +
      '</g>';
  }

  function stick(x, y, face) {
    return limb(x, y, x + 52 * face, y - 10, CORAL, 7);
  }

  function light(x, y) {
    return '<g class="light"><circle cx="' + x + '" cy="' + y + '" r="16" fill="none" stroke="' + INK + '" stroke-width="3"/>' +
      '<circle cx="' + x + '" cy="' + y + '" r="6" fill="' + INK + '"/></g>';
  }

  var SCENES = {
    away: [
      { d: pose('stand', 70, 1), grips: [], arrow: [110, 150, 170, 150], light: [300, 70] },
      { d: pose('run', 150, 1), grips: [], arrow: [180, 150, 250, 150], light: [300, 70] },
      { d: pose('run', 230, 1), grips: [], arrow: [250, 150, 300, 120], light: [300, 70] }
    ],
    followed: [
      { d: pose('stand', 120, -1), a: pose('stand', 250, -1), grips: [], arrow: [200, 150, 90, 150] },
      { d: pose('run', 150, -1), a: pose('stand', 260, -1), grips: [], arrow: [170, 150, 70, 150] },
      { d: pose('run', 90, -1), a: pose('stand', 270, -1), grips: [], arrow: [120, 150, 40, 150] }
    ],
    wrist: [
      { d: pose('stand', 140, 1), a: pose('reach', 230, -1), grips: [[188, 86]], arrow: null },
      { d: pose('low', 140, 1), a: pose('reach', 230, -1), grips: [[168, 96]], arrow: [160, 90, 118, 78] },
      { d: pose('run', 96, -1), a: pose('stand', 240, -1), grips: [], arrow: [130, 150, 48, 150] }
    ],
    collar: [
      { d: pose('guard', 150, 1), a: pose('reach', 228, -1), grips: [[186, 78]], arrow: null },
      { d: pose('low', 148, 1), a: pose('reach', 226, -1), grips: [[184, 100]], arrow: [188, 64, 188, 118] },
      { d: pose('run', 96, -1), a: pose('stand', 240, -1), grips: [], arrow: [130, 150, 48, 150] }
    ],
    behind: [
      { d: pose('stand', 168, 1), a: pose('reach', 214, -1), grips: [[190, 84]], arrow: null },
      { d: pose('low', 156, 1), a: pose('reach', 214, -1), grips: [[186, 108]], arrow: [160, 100, 112, 96] },
      { d: pose('run', 96, -1), a: pose('stand', 240, -1), grips: [], arrow: [130, 150, 48, 150] }
    ],
    punched: [
      { d: pose('guard', 148, 1), a: pose('reach', 230, -1), grips: [], arrow: null },
      { d: pose('guard', 136, 1), a: pose('stand', 240, -1), grips: [], arrow: [168, 150, 88, 150] },
      { d: pose('run', 88, -1), a: pose('stand', 250, -1), grips: [], arrow: [120, 150, 40, 150] }
    ],
    robbery: [
      { d: pose('stand', 136, 1), a: pose('reach', 230, -1), grips: [], arrow: null },
      { d: pose('stand', 112, -1), a: pose('stand', 240, -1), grips: [], arrow: [160, 150, 78, 150] },
      { d: pose('run', 78, -1), a: pose('stand', 250, -1), grips: [], arrow: [110, 150, 36, 150] }
    ],
    knife: [
      { d: pose('stand', 120, 1), a: pose('reach', 230, -1), prop: 'knife', grips: [], arrow: [150, 150, 80, 150] },
      { d: pose('stand', 100, 1), a: pose('stand', 250, -1), prop: 'chair', grips: [], arrow: null },
      { d: pose('run', 70, -1), a: pose('stand', 260, -1), prop: 'chair', grips: [], arrow: [110, 150, 36, 150], light: [36, 70] }
    ],
    protect: [
      { d: pose('stand', 160, 1), grips: [], arrow: null, marks: [[160, 36], [160, 54], [160, 78]] },
      { d: pose('guard', 160, 1), grips: [], arrow: null },
      { d: pose('run', 110, -1), grips: [], arrow: [140, 150, 60, 150] }
    ],
    bottle: [
      { d: pose('guard', 140, 1), a: pose('reach', 240, -1), prop: 'bottle', grips: [], arrow: [160, 150, 90, 150] },
      { d: pose('stand', 110, 1), a: pose('stand', 260, -1), prop: 'chair', grips: [], arrow: null },
      { d: pose('run', 70, -1), a: pose('stand', 270, -1), prop: 'chair', grips: [], arrow: [100, 150, 32, 150], light: [32, 70] }
    ],
    standup: [
      { d: pose('sit', 150, 1), a: pose('stand', 250, -1), grips: [], arrow: null },
      { d: pose('low', 150, 1), a: pose('stand', 250, -1), grips: [], arrow: [150, 140, 150, 110] },
      { d: pose('run', 100, -1), a: pose('stand', 250, -1), grips: [], arrow: [130, 150, 50, 150] }
    ],
    press: [
      { d: pose('stand', 160, 1), grips: [[176, 100]], arrow: null },
      { d: pose('stand', 160, 1), grips: [[150, 108], [186, 108]], arrow: null },
      { d: pose('stand', 160, 1), grips: [], arrow: null, call: '1669' }
    ],
    give: [
      { d: pose('stand', 130, 1), a: pose('reach', 230, -1), prop: 'bag', grips: [], arrow: null },
      { d: pose('stand', 110, 1), a: pose('stand', 240, -1), prop: 'bagdown', grips: [], arrow: [150, 150, 90, 150] },
      { d: pose('run', 70, -1), a: pose('stand', 250, -1), grips: [], arrow: [100, 150, 32, 150] }
    ],
    group: [
      { d: pose('stand', 70, 1), a: pose('stand', 250, -1), a2: pose('stand', 300, -1), prop: 'bystander', grips: [], arrow: [96, 80, 128, 80] },
      { d: pose('stand', 70, 1), a: pose('stand', 250, -1), a2: pose('stand', 300, -1), prop: 'bystander', grips: [], arrow: null, call: '191', phone: [148, 78] },
      { d: pose('low', 120, 1), grips: [], arrow: null, call: '1669' }
    ],
    stick: [
      { d: pose('stand', 108, 1), a: pose('reach', 248, -1), extra: 'stick', grips: [], arrow: [180, 150, 88, 150] },
      { d: pose('guard', 118, 1), a: pose('reach', 248, -1), extra: 'stick', grips: [], arrow: null },
      { d: pose('run', 78, -1), a: pose('stand', 260, -1), extra: 'stick', grips: [], arrow: [110, 150, 36, 150] }
    ],
    bigger: [
      { d: pose('stand', 128, 1), a: pose('stand', 240, -1), grips: [], arrow: [150, 150, 88, 150] },
      { d: pose('low', 140, 1), a: pose('stand', 236, -1), grips: [], arrow: [168, 156, 210, 156] },
      { d: pose('run', 88, -1), a: pose('stand', 250, -1), grips: [], arrow: [120, 150, 40, 150] }
    ],
    transit: [
      { d: pose('sit', 118, 1), a: pose('stand', 230, -1), grips: [], arrow: null },
      { d: pose('stand', 140, 1), a: pose('stand', 240, -1), grips: [], arrow: [160, 150, 220, 150] },
      { d: pose('run', 88, -1), a: pose('stand', 250, -1), grips: [], arrow: [120, 150, 40, 150] }
    ],
    threat: [
      { d: pose('stand', 128, 1), a: pose('stand', 240, -1), grips: [], arrow: null },
      { d: pose('stand', 112, -1), a: pose('stand', 250, -1), grips: [], arrow: [150, 150, 78, 150] },
      { d: pose('run', 78, -1), a: pose('stand', 260, -1), grips: [], arrow: [110, 150, 36, 150] }
    ],
    outnumbered: [
      { d: pose('stand', 140, 1), a: pose('stand', 230, -1), a2: pose('stand', 286, -1), grips: [], arrow: [130, 150, 64, 150] },
      { d: pose('stand', 112, -1), a: pose('stand', 236, -1), a2: pose('stand', 290, -1), grips: [], arrow: [130, 150, 56, 150] },
      { d: pose('run', 78, -1), a: pose('stand', 246, -1), a2: pose('stand', 300, -1), grips: [], arrow: [110, 150, 36, 150] }
    ],
    ground: [
      { d: pose('cover', 150, 1), a: pose('stand', 236, -1), grips: [], arrow: null },
      { d: pose('low', 140, 1), a: pose('stand', 236, -1), grips: [], arrow: [140, 150, 140, 96] },
      { d: pose('run', 88, -1), a: pose('stand', 246, -1), grips: [], arrow: [120, 150, 40, 150] }
    ],
    shout: [
      { d: pose('stand', 140, 1), a: pose('stand', 240, -1), grips: [], arrow: null },
      { d: pose('stand', 140, 1), a: pose('stand', 250, -1), grips: [], arrow: [168, 48, 220, 48] },
      { d: pose('run', 88, -1), a: pose('stand', 250, -1), grips: [], arrow: [120, 150, 40, 150] }
    ],
    choke: [
      {
        d: { face: 1, head: [142, 42], neck: [142, 60], hip: [142, 118], lHand: [124, 100], rHand: [156, 16], lFoot: [126, 176], rFoot: [158, 176] },
        a: { face: -1, head: [220, 36], neck: [220, 54], hip: [220, 114], lHand: [160, 50], rHand: [164, 62], lFoot: [204, 176], rFoot: [236, 176] },
        grips: [[158, 50], [162, 62]],
        arrow: [156, 40, 156, 12]
      },
      {
        d: { face: -1, head: [124, 44], neck: [120, 62], hip: [116, 118], lHand: [98, 104], rHand: [188, 112], lFoot: [100, 176], rFoot: [132, 176] },
        a: { face: -1, head: [228, 36], neck: [228, 54], hip: [228, 114], lHand: [176, 78], rHand: [180, 90], lFoot: [212, 176], rFoot: [244, 176] },
        grips: [[182, 100]],
        arrow: [188, 24, 188, 128]
      },
      {
        d: pose('run', 72, -1),
        a: pose('stand', 236, -1),
        grips: [],
        arrow: [118, 150, 36, 150]
      }
    ],
    after: [
      { d: pose('stand', 170, 1), grips: [], arrow: null },
      { d: pose('stand', 170, 1), grips: [], arrow: [196, 70, 236, 70] },
      { d: pose('stand', 170, 1), grips: [], arrow: null }
    ],
    space: [
      { d: pose('guard', 96, 1), a: pose('stand', 230, -1), dScale: 0.86, aScale: 1.12, gap: [130, 196, 150], say: true, grips: [], arrow: null },
      { d: pose('stand', 88, 1), a: pose('stand', 250, -1), dScale: 0.86, aScale: 1.12, prop: 'chair', grips: [], arrow: null },
      { d: pose('run', 58, -1), a: pose('stand', 250, -1), dScale: 0.86, aScale: 1.12, prop: 'chair', exit: true, grips: [], arrow: [100, 150, 28, 150] }
    ],
    blinkdrill: [
      { d: pose('guard', 108, 1), a: pose('stand', 236, -1), watch: true, grips: [], arrow: null },
      { d: pose('guard', 96, 1), a: pose('reach', 214, -1), foam: true, eye: true, grips: [], arrow: [118, 150, 68, 150] },
      { d: pose('run', 64, -1), a: pose('stand', 230, -1), prop: 'chair', exit: true, grips: [], arrow: [96, 150, 28, 150] }
    ],
    still: [
      { d: pose('stand', 140, 1), a: pose('stand', 230, -1), grips: [], arrow: [168, 150, 96, 150] },
      { d: pose('guard', 140, 1), a: pose('stand', 230, -1), grips: [], arrow: null },
      { d: pose('run', 96, -1), a: pose('stand', 240, -1), grips: [], arrow: [130, 150, 48, 150] }
    ]
  };

  function frames(scene) {
    return SCENES[scene] || SCENES.still;
  }

  function frameSvg(scene, step, label, blend) {
    var list = frames(scene);
    var i = ((step % list.length) + list.length) % list.length;
    var fr = list[i];
    var prev = list[(i + list.length - 1) % list.length];
    var t = blend == null ? 1 : blend;
    var d = mixPose(prev.d, fr.d, t);
    var a = fr.a ? mixPose(prev.a || fr.a, fr.a, t) : null;
    var a2 = fr.a2 ? mixPose(prev.a2 || fr.a2, fr.a2, t) : null;
    var html = '<svg class="rig" viewBox="0 0 340 200" role="img" aria-label="' + (label || '') + '">' +
      '<rect width="340" height="200" fill="' + PAPER + '"/>' +
      '<line x1="16" y1="182" x2="324" y2="182" stroke="#c9cbd2" stroke-width="2"/>';
    if (t < 1) {
      if (prev.a) html += person(prev.a, CORAL, 0.22);
      if (prev.a2) html += person(prev.a2, CORAL, 0.22);
      html += person(prev.d, INK, 0.22);
    } else if (i > 0 || scene === 'away') {
      if (prev.a) html += person(prev.a, CORAL, 0.18);
      html += person(prev.d, INK, 0.18);
    }
    if (fr.light) html += light(fr.light[0], fr.light[1]);
    if (a) html += scaled(a, CORAL, fr.aScale);
    if (a2) html += person(a2, CORAL);
    html += scaled(d, INK, fr.dScale);
    if (fr.extra === 'stick' && a) html += stick(a.rHand[0], a.rHand[1], -1);
    if (fr.prop === 'knife' && a) html += '<rect x="' + (a.lHand[0] - 4) + '" y="' + (a.lHand[1] - 18) + '" width="6" height="28" fill="' + CORAL + '"/>';
    if (fr.prop === 'bottle' && a) html += '<rect x="' + (a.lHand[0] - 5) + '" y="' + (a.lHand[1] - 22) + '" width="8" height="26" rx="2" fill="' + CORAL + '"/>';
    if (fr.prop === 'chair') html += '<rect x="168" y="118" width="36" height="8" fill="none" stroke="' + SIGNAL + '" stroke-width="4"/><path d="M172 126v40M200 126v40" stroke="' + INK + '" stroke-width="4"/>';
    if (fr.watch && d) html += '<path d="M' + (d.head[0] + 16) + ' ' + d.head[1] + ' L250 70 L250 130 Z" fill="' + SIGNAL + '" fill-opacity="0.35" stroke="' + INK + '" stroke-width="1" stroke-dasharray="4 3"/>';
    if (fr.foam && a) html += '<rect x="' + (a.lHand[0] - 46) + '" y="' + (a.lHand[1] - 5) + '" width="46" height="10" rx="5" fill="' + PAPER + '" stroke="' + CORAL + '" stroke-width="2"/>';
    if (fr.eye && d) html += '<g class="rig-eye"><ellipse cx="' + d.head[0] + '" cy="16" rx="10" ry="6" fill="' + PAPER + '" stroke="' + INK + '" stroke-width="1.5"/><circle cx="' + d.head[0] + '" cy="16" r="2.5" fill="' + INK + '"/></g>';
    if (fr.exit) html += '<rect x="18" y="78" width="22" height="48" fill="none" stroke="' + INK + '" stroke-width="2"/><circle cx="34" cy="104" r="2" fill="' + INK + '"/>';
    if (fr.gap) html += '<path d="M' + fr.gap[0] + ' ' + fr.gap[2] + ' H' + fr.gap[1] + '" stroke="' + SIGNAL + '" stroke-width="4"/><path d="M' + (fr.gap[0] + 8) + ' ' + (fr.gap[2] - 6) + ' L' + fr.gap[0] + ' ' + fr.gap[2] + ' L' + (fr.gap[0] + 8) + ' ' + (fr.gap[2] + 6) + '" fill="none" stroke="' + INK + '" stroke-width="2"/><path d="M' + (fr.gap[1] - 8) + ' ' + (fr.gap[2] - 6) + ' L' + fr.gap[1] + ' ' + fr.gap[2] + ' L' + (fr.gap[1] - 8) + ' ' + (fr.gap[2] + 6) + '" fill="none" stroke="' + INK + '" stroke-width="2"/>';
    if (fr.say && d) html += '<text x="' + (d.head[0] - 8) + '" y="22" font-size="12" font-weight="700" fill="' + INK + '">Help!</text>';
    if (fr.prop === 'bystander') html += person(pose('stand', 150, -1), '#8b93a7');
    if (fr.prop === 'bag') html += '<rect x="118" y="100" width="22" height="28" fill="' + INK + '"/>';
    if (fr.prop === 'bagdown') html += '<rect x="168" y="158" width="28" height="18" fill="' + INK + '"/>';
    if (fr.marks) fr.marks.forEach(function (m) { html += '<circle cx="' + m[0] + '" cy="' + m[1] + '" r="7" fill="' + SIGNAL + '" stroke="' + INK + '" stroke-width="2"/>'; });
    if (fr.phone) {
      html += '<rect x="' + fr.phone[0] + '" y="' + fr.phone[1] + '" width="28" height="40" rx="3" fill="' + PAPER + '" stroke="' + INK + '" stroke-width="2"/>';
      html += '<text x="' + (fr.phone[0] + 3) + '" y="' + (fr.phone[1] + 24) + '" font-size="11" font-weight="700" fill="' + INK + '">' + fr.call + '</text>';
    } else if (fr.call) {
      html += '<text x="250" y="48" font-size="22" font-weight="700" fill="' + INK + '">' + fr.call + '</text>';
    }
    (fr.grips || []).forEach(function (g) { html += grip(g[0], g[1]); });
    if (fr.arrow) html += arrow(fr.arrow[0], fr.arrow[1], fr.arrow[2], fr.arrow[3]);
    html += '</svg>';
    return html;
  }

  function snap(t) {
    return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  }

  function mount(el) {
    var scene = el.getAttribute('data-scene') || 'still';
    var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var step = 0;
    var playing = !reduce;
    var stage = el.querySelector('[data-rig-stage]');
    var pauseBtn = el.querySelector('[data-rig-pause]');
    var steps = Array.prototype.slice.call(el.querySelectorAll('[data-rig-step]'));
    var label = el.getAttribute('data-label') || '';
    var count = frames(scene).length;
    var raf = 0;
    var phaseStart = 0;
    var holding = true;

    function paint(blend) {
      if (!stage) return;
      stage.innerHTML = frameSvg(scene, step, label, blend);
      steps.forEach(function (btn, i) {
        btn.setAttribute('aria-pressed', i === step ? 'true' : 'false');
      });
      var now = el.querySelector('[data-rig-now]');
      var packed = el.getAttribute('data-steps');
      if (now && packed) {
        var rows = JSON.parse(packed);
        var row = rows[step] || {};
        var lang = el.getAttribute('data-lang') || 'en';
        var primary = row[lang] || row.en || '';
        var pairLang = lang === 'th' ? 'en' : 'th';
        var pair = lang === 'en' || lang === 'th' ? (row[pairLang] || '') : '';
        now.innerHTML = '<span class="sign"><span class="sign-primary" lang="' + lang + '">' + primary.replace(/</g, '') + '</span>' +
          (pair ? '<span class="sign-pair" lang="' + pairLang + '">' + pair.replace(/</g, '') + '</span>' : '') + '</span>';
      }
    }

    function showStill() {
      if (!stage) return;
      stage.innerHTML = frames(scene).map(function (_, i) {
        return '<figure class="rig-still">' + frameSvg(scene, i, label, 1) + '<figcaption>' + (i + 1) + '</figcaption></figure>';
      }).join('');
    }

    if (reduce) {
      showStill();
      if (pauseBtn) pauseBtn.hidden = true;
      return;
    }

    paint(1);

    function tick(now) {
      if (!playing) { raf = 0; return; }
      if (!phaseStart) phaseStart = now;
      var elapsed = now - phaseStart;
      if (holding) {
        paint(1);
        if (elapsed >= HOLD) {
          holding = false;
          phaseStart = now;
        }
      } else {
        var t = Math.min(1, elapsed / SNAP);
        if (t >= 1) {
          step = (step + 1) % count;
          holding = true;
          phaseStart = now;
          paint(1);
        } else {
          var next = (step + 1) % count;
          var list = frames(scene);
          var saved = step;
          step = next;
          if (stage) stage.innerHTML = frameSvg(scene, next, label, snap(t));
          step = saved;
        }
      }
      raf = window.requestAnimationFrame(tick);
    }

    function start() {
      if (raf) return;
      phaseStart = 0;
      holding = true;
      raf = window.requestAnimationFrame(tick);
    }

    start();

    steps.forEach(function (btn, i) {
      btn.addEventListener('click', function () {
        step = i;
        playing = false;
        if (pauseBtn) pauseBtn.textContent = pauseBtn.getAttribute('data-play');
        paint(1);
      });
    });

    if (pauseBtn) {
      pauseBtn.addEventListener('click', function () {
        playing = !playing;
        pauseBtn.textContent = playing ? pauseBtn.getAttribute('data-pause') : pauseBtn.getAttribute('data-play');
        if (playing) start();
      });
    }
  }

  root.JackieRig = { mount: mount, frameSvg: frameSvg, scenes: Object.keys(SCENES) };
  document.querySelectorAll('[data-rig]').forEach(mount);
})(window);
