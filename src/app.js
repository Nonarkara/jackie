/* Jackie — the only JavaScript on the site.
 *
 * Enhancements for the static pages:
 *   1. flip a card between its two sides (phone)
 *   2. keep the reader's own notes on their own device
 *   3. swipe to the previous / next card
 *   4. ask the device where it is (panic surface only)
 *   5. copy coordinates on request
 *   6. keep the prep checklist on the reader's device
 *   7. step a movement forward and back, on request
 *   8. pin the card beside the notes only while the whole card fits the screen
 *
 * No analytics, no network calls, nothing that runs before the reader acts.
 */
(function () {
  'use strict';

  var body = document.body;
  var phone = window.matchMedia('(max-width: 1023px)');

  /* ---- 1. flip ---- */
  var flip = document.querySelector('[data-flip]');
  if (flip) {
    var notes = document.getElementById('notes');
    function showNotes(flipped) {
      body.classList.toggle('is-flipped', flipped);
      flip.querySelector('[data-flip-to-notes]').hidden = flipped;
      flip.querySelector('[data-flip-to-card]').hidden = !flipped;
      flip.setAttribute('aria-expanded', String(flipped));
      flip.setAttribute('href', flipped ? '#card-title' : '#notes-title');
    }
    function syncFragment() {
      var target = document.getElementById(location.hash.slice(1));
      showNotes(notes.contains(target));
      if (target && phone.matches) target.scrollIntoView();
    }
    flip.addEventListener('click', function (event) {
      if (!phone.matches || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      var flipped = !body.classList.contains('is-flipped');
      showNotes(flipped);
      var heading = document.getElementById(flipped ? 'notes-title' : 'card-title');
      history.replaceState(null, '', flipped ? '#notes-title' : location.pathname + location.search);
      heading.focus({ preventScroll: true });
      heading.scrollIntoView();
    });
    body.classList.add('can-flip');
    syncFragment();
    window.addEventListener('hashchange', syncFragment);
  }

  // Every frame remains readable on paper and when scripting is unavailable.
  function enableRehearsal(flap) {
    var stage = flap.querySelector('.rehearsal-frames');
    if (!stage) return;
    var frames = Array.from(stage.children);
    var controls = flap.querySelector('.rehearsal-controls');
    var previous = controls.querySelector('[data-frame-prev]');
    var next = controls.querySelector('[data-frame-next]');
    var play = controls.querySelector('[data-frame-play]');
    var playLabel = play.textContent;
    var reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    var timer;
    var current = 0;
    var finishRow = flap.querySelector('.mission-finish');
    var finish = finishRow.querySelector('button');
    var status = finishRow.querySelector('[data-finished]');
    var lobby = finishRow.querySelector('a');
    finish.addEventListener('click', function () {
      stop();
      try { window.sessionStorage.setItem('jackie:rehearsed:' + flap.dataset.rehearsal, '1'); } catch {}
      finish.hidden = true;
      status.hidden = false;
      lobby.hidden = false;
      lobby.focus();
    });
    function show(index) {
      current = index;
      finishRow.hidden = current !== frames.length - 1;
      finish.hidden = false;
      status.hidden = true;
      lobby.hidden = true;
      frames.forEach(function (frame, i) { frame.hidden = i !== current; });
      previous.setAttribute('aria-disabled', String(current === 0));
      next.setAttribute('aria-disabled', String(current === frames.length - 1));
    }
    function stop() {
      window.clearInterval(timer);
      timer = undefined;
      play.textContent = playLabel;
      play.hidden = reduced.matches;
      stage.setAttribute('aria-live', 'polite');
    }
    previous.addEventListener('click', function () { stop(); if (current > 0) show(current - 1); });
    next.addEventListener('click', function () { stop(); if (current < frames.length - 1) show(current + 1); });
    play.addEventListener('click', function () {
      if (timer !== undefined || reduced.matches) { stop(); return; }
      stage.setAttribute('aria-live', 'off');
      show(0);
      play.textContent = play.dataset.pause;
      timer = window.setInterval(function () {
        show(current + 1);
        if (current === frames.length - 1) stop();
      }, 3000);
    });
    document.addEventListener('pointerdown', function (event) { if (event.target !== play) stop(); });
    document.addEventListener('keydown', function (event) {
      if (event.target !== play || (event.key !== 'Enter' && event.key !== ' ')) stop();
    });
    document.addEventListener('focusin', function (event) { if (event.target !== play) stop(); });
    document.addEventListener('wheel', stop, { passive: true });
    document.addEventListener('visibilitychange', stop);
    window.addEventListener('pagehide', stop);
    window.addEventListener('hashchange', stop);
    window.addEventListener('beforeprint', stop);
    flap.addEventListener('toggle', function () { if (!flap.open) { stop(); show(0); } });
    reduced.addEventListener('change', stop);
    stage.classList.add('can-step');
    controls.hidden = false;
    stop();
    show(0);
  }

  var practice = document.querySelector('.practice');
  if (practice) {
    enableRehearsal(practice);
    function openPracticeLink() { if (location.hash === '#practice' || location.hash === '#rehearsal-start') practice.open = true; }
    openPracticeLink();
    window.addEventListener('hashchange', openPracticeLink);
    var answer = practice.querySelector('.practice-answer');
    var reveal = answer.querySelector('summary');
    var strip = document.querySelector('.strip');
    var tabs = document.querySelector('.tabs');
    practice.addEventListener('toggle', function () {
      if (!practice.open) {
        answer.open = false;
        return;
      }
      if (!phone.matches) return;
      // The band a reader can actually see: under the sticky tabs, over the
      // fixed strip. Both grow with the text, so both are measured, never
      // assumed — at 200% the strip is 123px and a 64px scroll-padding left the
      // Reveal control underneath it.
      var top = tabs ? tabs.getBoundingClientRect().bottom : 0;
      var bottom = strip ? strip.getBoundingClientRect().top : window.innerHeight;
      var box = reveal.getBoundingClientRect();
      if (box.bottom <= bottom && box.top >= top) return;
      practice.scrollIntoView({ block: 'start' });
      box = reveal.getBoundingClientRect();
      // A flap taller than the band cannot show its own top and its own
      // control at once. The control wins: it is the way to the answer.
      if (box.bottom > bottom) window.scrollBy(0, box.bottom - bottom + 8);
      else if (box.top < top) window.scrollBy(0, box.top - top - 8);
    });
  }

  /* ---- 2. notes, stored locally ---- */
  var pad = document.querySelector('.pad-area');
  if (pad) {
    var panel = pad.closest('.pad');
    var status = panel.querySelector('.pad-status');
    var key = 'jackie:' + pad.getAttribute('data-key');
    panel.hidden = false;
    try { pad.value = window.localStorage.getItem(key) || ''; }
    catch { status.textContent = panel.dataset.notesUnavailable; }
    var save = function () {
      try {
        window.localStorage.setItem(key, pad.value);
        status.textContent = '';
      } catch { status.textContent = panel.dataset.notesUnavailable; }
    };
    pad.addEventListener('input', save);
    var clear = document.querySelector('[data-clear]');
    if (clear) {
      clear.addEventListener('click', function () {
        try {
          window.localStorage.removeItem(key);
          pad.value = '';
          status.textContent = '';
        } catch { status.textContent = panel.dataset.clearUnavailable; }
        pad.focus();
      });
    }
  }

  /* ---- 3. swipe between cards ---- */
  var prev = document.querySelector('.step-prev');
  var next = document.querySelector('.step-next');
  var x0 = null, y0 = null, t0 = 0;

  document.addEventListener('touchstart', function (e) {
    x0 = null;
    if (!phone.matches || e.touches.length !== 1 ||
        !e.target.closest('.spread') ||
        e.target.closest('a, button, input, textarea, select, label, .pad, .langs, .practice, .steps')) return;
    var t = e.changedTouches[0];
    x0 = t.clientX; y0 = t.clientY; t0 = Date.now();
  }, { passive: true });
  document.addEventListener('touchcancel', function () { x0 = null; }, { passive: true });

  document.addEventListener('touchend', function (e) {
    if (x0 === null) return;
    var t = e.changedTouches[0];
    var dx = t.clientX - x0, dy = t.clientY - y0, dt = Date.now() - t0;
    x0 = null;
    if (dt > 600 || Math.abs(dx) < 70 || Math.abs(dy) > Math.abs(dx)) return;
    var target = dx < 0 ? next : prev;
    if (target && target.getAttribute('href')) window.location.href = target.getAttribute('href');
  }, { passive: true });

  /* ---- 4. where am I ---- */
  var locate = document.querySelector('[data-locate]');
  var out = document.querySelector('[data-locate-out]');
  var copy = document.querySelector('[data-copy]');
  if (locate && out) {
    locate.closest('[data-location]').hidden = false;
    locate.addEventListener('click', function () {
      out.textContent = locate.dataset.locating;
      if (!navigator.geolocation) { out.textContent = locate.dataset.unavailable; return; }
      if (locate.getAttribute('aria-disabled') === 'true') return;
      locate.setAttribute('aria-disabled', 'true');
      navigator.geolocation.getCurrentPosition(
        function (p) {
          out.textContent = p.coords.latitude.toFixed(5) + ', ' + p.coords.longitude.toFixed(5);
          locate.removeAttribute('aria-disabled');
          if (copy) copy.hidden = false;
        },
        function (error) {
          var messages = { 1: locate.dataset.denied, 2: locate.dataset.unavailable, 3: locate.dataset.timeout };
          out.textContent = messages[error.code] || locate.dataset.unavailable;
          locate.removeAttribute('aria-disabled');
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
      );
    });
  }

  /* ---- 5. copy the coordinates ----
     Five decimals is not something a frightened caller can read out, so the
     button puts the same text on the clipboard. If the clipboard is refused the
     coordinates stay on screen and nothing claims to have copied them. */
  if (copy && out) {
    copy.addEventListener('click', function () {
      var value = out.textContent;
      if (!value || !navigator.clipboard) return;
      navigator.clipboard.writeText(value).then(function () {
        var label = copy.textContent;
        copy.textContent = copy.dataset.copied;
        window.setTimeout(function () { copy.textContent = label; }, 2000);
      }, function () {});
    });
  }

  /* ---- 6. prep checklist, shared across languages on this origin ---- */
  var prep = document.querySelector('[data-prep]');
  if (prep) {
    var planKey = 'jackie:prep:v1';
    var fields = Array.from(prep.querySelectorAll('[data-prep-key]'));
    var mirrors = Array.from(prep.querySelectorAll('[data-print-for]'));
    var planStatus = prep.querySelector('.prep-status');
    var readPlan = function () {
      var saved = JSON.parse(window.localStorage.getItem(planKey) || '{}');
      return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
    };
    var refreshPrint = function () {
      for (var mirror of mirrors) {
        mirror.textContent = fields.find(function (field) {
          return field.dataset.prepKey === mirror.dataset.printFor;
        }).value;
      }
    };
    var showPlan = function (plan) {
      for (var field of fields) {
        var value = plan[field.dataset.prepKey];
        if (field.type === 'checkbox') field.checked = value === true;
        else field.value = typeof value === 'string' ? value : '';
      }
      refreshPrint();
    };
    try { showPlan(readPlan()); }
    catch { planStatus.textContent = prep.dataset.saveFailed; }
    prep.querySelector('.prep-actions').hidden = false;
    prep.addEventListener('input', function (event) {
      var field = event.target;
      if (!field.hasAttribute('data-prep-key')) return;
      refreshPrint();
      try {
        var plan = readPlan();
        plan[field.dataset.prepKey] = field.type === 'checkbox' ? field.checked : field.value;
        window.localStorage.setItem(planKey, JSON.stringify(plan));
        planStatus.textContent = '';
      } catch { planStatus.textContent = prep.dataset.saveFailed; }
    });
    window.addEventListener('storage', function (event) {
      if (event.key !== planKey && event.key !== null) return;
      try { showPlan(readPlan()); }
      catch { planStatus.textContent = prep.dataset.saveFailed; }
    });
    prep.querySelector('[data-prep-print]').addEventListener('click', function () {
      refreshPrint();
      window.print();
    });
    prep.querySelector('[data-prep-clear]').addEventListener('click', function () {
      if (!window.confirm(prep.dataset.confirm)) return;
      try {
        window.localStorage.removeItem(planKey);
        showPlan({});
        planStatus.textContent = prep.dataset.cleared;
        fields[0].focus();
      } catch { planStatus.textContent = prep.dataset.clearFailed; }
    });
  }
  /* ---- 7. a movement, one frame at a time ----
     The frames are already on the page as a strip, so a reader with no script
     sees the whole turn. Here they become a stepper: one frame, a counter, and
     three buttons. Nothing starts by itself, Play runs through once and stops,
     and under prefers-reduced-motion the stylesheet removes Play altogether, so
     the only motion left is the reader's own click. */
  var stepsEl = document.querySelector('[data-steps]');
  if (stepsEl) {
    var stage = stepsEl.querySelector('.steps-stage');
    var frames = Array.prototype.slice.call(stage.querySelectorAll('.steps-frame'));
    var counter = stepsEl.querySelector('.steps-count');
    var stepPrev = stepsEl.querySelector('[data-steps-prev]');
    var stepPlay = stepsEl.querySelector('[data-steps-play]');
    var stepNext = stepsEl.querySelector('[data-steps-next]');
    var at = 0;
    var timer = null;

    var show = function (i) {
      at = Math.max(0, Math.min(frames.length - 1, i));
      frames.forEach(function (frame, k) { frame.classList.toggle('is-current', k === at); });
      counter.textContent = stepsEl.dataset.count.replace('{n}', at + 1).replace('{m}', frames.length);
      stepPrev.disabled = at === 0;
      stepNext.disabled = at === frames.length - 1;
    };
    var stop = function () {
      if (timer === null) return;
      window.clearInterval(timer);
      timer = null;
      stepPlay.textContent = stepsEl.dataset.play;
    };
    stepPrev.addEventListener('click', function () { stop(); show(at - 1); });
    stepNext.addEventListener('click', function () { stop(); show(at + 1); });
    stepPlay.addEventListener('click', function () {
      if (timer !== null) { stop(); return; }
      if (at === frames.length - 1) show(0);
      stepPlay.textContent = stepsEl.dataset.pause;
      timer = window.setInterval(function () {
        if (at === frames.length - 1) { stop(); return; }
        show(at + 1);
      }, 900);
    });

    stepsEl.classList.add('is-live');
    stepsEl.querySelector('.steps-controls').hidden = false;
    show(0);
  }

  /* ---- 8. pin the card only while it fits ----
     A pinned column taller than the screen never scrolls: its own controls and
     notes pad sit below the fold with no way to reach them. So the card is
     pinned only when all of it is on the screen, and the stylesheet leaves it
     static otherwise — which is also what a reader without this script gets. */
  var card = document.querySelector('.card');
  if (card) {
    var fitCard = function () {
      card.classList.toggle('can-stick', card.offsetHeight <= window.innerHeight);
    };
    fitCard();
    window.addEventListener('resize', fitCard);
    /* opening Practice grows the card; the webfont changes its height too */
    card.addEventListener('toggle', fitCard, true);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitCard);
  }
})();
