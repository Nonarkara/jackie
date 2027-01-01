/* Jackie figure rig.
 * Faceless two-colour figures. One motion per step. Data in, SVG out.
 * Defender is ink. The other person is coral. Teal marks the part or direction that matters.
 */
(function (root) {
  'use strict';

  var INK = '#10182b';
  var CORAL = '#e4572e';
  var TEAL = '#1b7a72';
  var PAPER = '#fbfaf7';

  function limb(x1, y1, x2, y2, color, w) {
    return '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 +
      '" stroke="' + color + '" stroke-width="' + (w || 7) + '" stroke-linecap="round"/>';
  }

  function person(p, color) {
    var h = p.head, n = p.neck, hip = p.hip;
    return '<g class="fig">' +
      '<circle cx="' + h[0] + '" cy="' + h[1] + '" r="11" fill="' + color + '"/>' +
      limb(n[0], n[1], hip[0], hip[1], color, 8) +
      limb(n[0], n[1], p.lHand[0], p.lHand[1], color) +
      limb(n[0], n[1], p.rHand[0], p.rHand[1], color) +
      limb(hip[0], hip[1], p.lFoot[0], p.lFoot[1], color) +
      limb(hip[0], hip[1], p.rFoot[0], p.rFoot[1], color) +
      '</g>';
  }

  function pose(kind, x, face) {
    var s = face < 0 ? -1 : 1;
    var base = {
      stand: { head: [x, 38], neck: [x, 52], hip: [x, 108], lHand: [x - 16 * s, 86], rHand: [x + 16 * s, 86], lFoot: [x - 12, 168], rFoot: [x + 12, 168] },
      guard: { head: [x, 40], neck: [x, 54], hip: [x, 110], lHand: [x - 8 * s, 48], rHand: [x + 10 * s, 50], lFoot: [x - 14, 168], rFoot: [x + 10, 168] },
      run: { head: [x + 6 * s, 40], neck: [x + 4 * s, 54], hip: [x, 108], lHand: [x - 18 * s, 78], rHand: [x + 20 * s, 70], lFoot: [x - 22, 164], rFoot: [x + 18, 168] },
      reach: { head: [x, 38], neck: [x, 52], hip: [x, 108], lHand: [x - 10 * s, 80], rHand: [x + 34 * s, 78], lFoot: [x - 12, 168], rFoot: [x + 14, 168] },
      low: { head: [x, 58], neck: [x, 72], hip: [x, 122], lHand: [x - 14 * s, 96], rHand: [x + 14 * s, 96], lFoot: [x - 16, 168], rFoot: [x + 16, 168] },
      sit: { head: [x, 62], neck: [x, 76], hip: [x, 118], lHand: [x - 14 * s, 100], rHand: [x + 14 * s, 100], lFoot: [x - 8, 150], rFoot: [x + 16, 150] },
      cover: { head: [x, 78], neck: [x, 90], hip: [x + 8, 128], lHand: [x - 6, 70], rHand: [x + 10, 72], lFoot: [x - 28, 150], rFoot: [x + 30, 156] }
    };
    return base[kind] || base.stand;
  }

  function mark(x, y) {
    return '<circle class="mark" cx="' + x + '" cy="' + y + '" r="16" fill="none" stroke="' + TEAL + '" stroke-width="3"/>';
  }

  function arrow(x1, y1, x2, y2) {
    var ang = Math.atan2(y2 - y1, x2 - x1);
    var a1 = ang + 2.6, a2 = ang - 2.6;
    return '<g class="arrow" stroke="' + TEAL + '" fill="' + TEAL + '" stroke-width="3">' +
      '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '"/>' +
      '<polygon points="' + x2 + ',' + y2 + ' ' + (x2 + 10 * Math.cos(a1)) + ',' + (y2 + 10 * Math.sin(a1)) + ' ' +
      (x2 + 10 * Math.cos(a2)) + ',' + (y2 + 10 * Math.sin(a2)) + '"/>' +
      '</g>';
  }

  function stick(x, y, face) {
    var x2 = x + 46 * face;
    return limb(x, y, x2, y - 8, CORAL, 5);
  }

  var SCENES = {
    followed: [
      { d: pose('stand', 120, 1), a: pose('stand', 250, -1), mark: [250, 38], arrow: [200, 150, 90, 150] },
      { d: pose('run', 150, -1), a: pose('stand', 260, -1), mark: [150, 90], arrow: [170, 150, 70, 150] },
      { d: pose('run', 90, -1), a: pose('stand', 270, -1), mark: [70, 120], arrow: [120, 150, 40, 150] }
    ],
    wrist: [
      { d: pose('stand', 140, 1), a: pose('reach', 230, -1), mark: [188, 80], arrow: null },
      { d: pose('low', 140, 1), a: pose('reach', 230, -1), mark: [150, 70], arrow: [160, 80, 120, 70] },
      { d: pose('run', 100, -1), a: pose('stand', 240, -1), mark: [90, 100], arrow: [130, 150, 50, 150] }
    ],
    collar: [
      { d: pose('guard', 150, 1), a: pose('reach', 230, -1), mark: [150, 48], arrow: null },
      { d: pose('low', 150, 1), a: pose('reach', 226, -1), mark: [190, 86], arrow: [190, 70, 190, 110] },
      { d: pose('run', 100, -1), a: pose('stand', 240, -1), mark: [90, 100], arrow: [130, 150, 50, 150] }
    ],
    behind: [
      { d: pose('stand', 170, 1), a: pose('reach', 210, -1), mark: [190, 80], arrow: null },
      { d: pose('low', 160, 1), a: pose('reach', 214, -1), mark: [160, 120], arrow: [160, 90, 120, 90] },
      { d: pose('run', 100, -1), a: pose('stand', 240, -1), mark: [90, 100], arrow: [130, 150, 50, 150] }
    ],
    punched: [
      { d: pose('guard', 150, 1), a: pose('reach', 230, -1), mark: [150, 46], arrow: null },
      { d: pose('guard', 140, 1), a: pose('stand', 240, -1), mark: [140, 90], arrow: [170, 150, 90, 150] },
      { d: pose('run', 90, -1), a: pose('stand', 250, -1), mark: [80, 100], arrow: [120, 150, 40, 150] }
    ],
    robbery: [
      { d: pose('stand', 140, 1), a: pose('reach', 230, -1), mark: [140, 80], arrow: null },
      { d: pose('stand', 120, -1), a: pose('stand', 240, -1), mark: [200, 100], arrow: [160, 150, 80, 150] },
      { d: pose('run', 80, -1), a: pose('stand', 250, -1), mark: [70, 110], arrow: [110, 150, 36, 150] }
    ],
    stick: [
      { d: pose('stand', 110, 1), a: pose('reach', 250, -1), extra: 'stick', mark: [250, 70], arrow: [180, 150, 90, 150] },
      { d: pose('guard', 120, 1), a: pose('reach', 250, -1), extra: 'stick', mark: [120, 48], arrow: null },
      { d: pose('run', 80, -1), a: pose('stand', 260, -1), extra: 'stick', mark: [70, 110], arrow: [110, 150, 36, 150] }
    ],
    bigger: [
      { d: pose('stand', 130, 1), a: pose('stand', 240, -1), mark: [130, 90], arrow: [150, 150, 90, 150] },
      { d: pose('low', 140, 1), a: pose('stand', 236, -1), mark: [200, 150], arrow: [160, 150, 200, 150] },
      { d: pose('run', 90, -1), a: pose('stand', 250, -1), mark: [80, 110], arrow: [120, 150, 40, 150] }
    ],
    transit: [
      { d: pose('sit', 120, 1), a: pose('stand', 230, -1), mark: [120, 70], arrow: null },
      { d: pose('stand', 140, 1), a: pose('stand', 240, -1), mark: [200, 60], arrow: [150, 140, 210, 140] },
      { d: pose('run', 90, -1), a: pose('stand', 250, -1), mark: [80, 110], arrow: [120, 150, 40, 150] }
    ],
    threat: [
      { d: pose('stand', 130, 1), a: pose('stand', 240, -1), mark: [185, 90], arrow: null },
      { d: pose('stand', 120, -1), a: pose('stand', 250, -1), mark: [120, 80], arrow: [150, 150, 80, 150] },
      { d: pose('run', 80, -1), a: pose('stand', 260, -1), mark: [70, 110], arrow: [110, 150, 36, 150] }
    ],
    outnumbered: [
      { d: pose('stand', 150, 1), a: pose('stand', 240, -1), a2: pose('stand', 290, -1), mark: [150, 90], arrow: [140, 150, 70, 150] },
      { d: pose('stand', 120, -1), a: pose('stand', 240, -1), a2: pose('stand', 290, -1), mark: [90, 120], arrow: [130, 150, 60, 150] },
      { d: pose('run', 80, -1), a: pose('stand', 250, -1), a2: pose('stand', 300, -1), mark: [70, 110], arrow: [110, 150, 36, 150] }
    ],
    ground: [
      { d: pose('cover', 150, 1), a: pose('stand', 230, -1), mark: [150, 74], arrow: null },
      { d: pose('low', 140, 1), a: pose('stand', 230, -1), mark: [140, 120], arrow: [140, 140, 140, 100] },
      { d: pose('run', 90, -1), a: pose('stand', 240, -1), mark: [80, 110], arrow: [120, 150, 40, 150] }
    ],
    shout: [
      { d: pose('stand', 140, 1), a: pose('stand', 240, -1), mark: [140, 38], arrow: null },
      { d: pose('stand', 140, 1), a: pose('stand', 250, -1), mark: [200, 50], arrow: [160, 50, 210, 50] },
      { d: pose('run', 90, -1), a: pose('stand', 250, -1), mark: [80, 110], arrow: [120, 150, 40, 150] }
    ],
    choke: [
      { d: { head: [150, 46], neck: [150, 60], hip: [150, 114], lHand: [142, 52], rHand: [158, 18], lFoot: [136, 168], rFoot: [164, 168] }, a: pose('reach', 214, -1), mark: [150, 52], arrow: [158, 40, 158, 16] },
      { d: { head: [138, 44], neck: [132, 58], hip: [128, 112], lHand: [118, 100], rHand: [168, 96], lFoot: [114, 168], rFoot: [142, 168] }, a: pose('reach', 214, -1), mark: [176, 88], arrow: [168, 40, 168, 108] },
      { d: pose('run', 90, -1), a: pose('stand', 240, -1), mark: [80, 110], arrow: [120, 150, 40, 150] }
    ],
    after: [
      { d: pose('stand', 160, 1), a: null, mark: [160, 90], arrow: null },
      { d: pose('stand', 160, 1), a: null, mark: [190, 70], arrow: [170, 70, 210, 70] },
      { d: pose('stand', 160, 1), a: null, mark: [160, 120], arrow: null }
    ],
    still: [
      { d: pose('stand', 140, 1), a: pose('stand', 230, -1), mark: [185, 100], arrow: [160, 150, 90, 150] },
      { d: pose('guard', 140, 1), a: pose('stand', 230, -1), mark: [140, 50], arrow: null },
      { d: pose('run', 100, -1), a: pose('stand', 240, -1), mark: [90, 110], arrow: [130, 150, 50, 150] }
    ]
  };

  function frameSvg(scene, step, label) {
    var fr = (SCENES[scene] || SCENES.still)[step] || SCENES.still[0];
    var html = '<svg class="rig" viewBox="0 0 340 190" role="img" aria-label="' + (label || '') + '">' +
      '<rect width="340" height="190" fill="' + PAPER + '"/>' +
      '<line x1="16" y1="172" x2="324" y2="172" stroke="#c9cbd2" stroke-width="2"/>';
    if (fr.a) html += person(fr.a, CORAL);
    if (fr.a2) html += person(fr.a2, CORAL);
    html += person(fr.d, INK);
    if (fr.extra === 'stick' && fr.a) html += stick(fr.a.rHand[0], fr.a.rHand[1], -1);
    if (fr.mark) html += mark(fr.mark[0], fr.mark[1]);
    if (fr.arrow) html += arrow(fr.arrow[0], fr.arrow[1], fr.arrow[2], fr.arrow[3]);
    html += '</svg>';
    return html;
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

    function draw() {
      if (!stage) return;
      if (reduce) {
        stage.innerHTML = [0, 1, 2].map(function (i) {
          return '<figure class="rig-still">' + frameSvg(scene, i, label) + '<figcaption>' + (i + 1) + '</figcaption></figure>';
        }).join('');
        return;
      }
      stage.innerHTML = frameSvg(scene, step, label);
      steps.forEach(function (btn, i) {
        btn.setAttribute('aria-pressed', i === step ? 'true' : 'false');
      });
    }

    draw();
    if (reduce) {
      if (pauseBtn) pauseBtn.hidden = true;
      return;
    }

    var timer = window.setInterval(function () {
      if (!playing) return;
      step = (step + 1) % 3;
      draw();
    }, 1400);

    steps.forEach(function (btn, i) {
      btn.addEventListener('click', function () {
        step = i;
        playing = false;
        if (pauseBtn) pauseBtn.textContent = pauseBtn.getAttribute('data-play');
        draw();
      });
    });

    if (pauseBtn) {
      pauseBtn.addEventListener('click', function () {
        playing = !playing;
        pauseBtn.textContent = playing ? pauseBtn.getAttribute('data-pause') : pauseBtn.getAttribute('data-play');
      });
    }

    el.addEventListener('jackie:stop', function () {
      window.clearInterval(timer);
    });
  }

  root.JackieRig = { mount: mount, frameSvg: frameSvg, scenes: Object.keys(SCENES) };

  document.querySelectorAll('[data-rig]').forEach(mount);
})(window);
