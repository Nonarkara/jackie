/* Jackie — the only JavaScript on the site.
 *
 * Enhancements for the static pages:
 *   1. flip a card between its two sides (phone)
 *   2. keep the reader's own notes on their own device
 *   3. swipe to the previous / next card
 *   4. ask the device where it is (panic surface only)
 *   5. copy coordinates on request
 *   6. keep the prep checklist on the reader's device
 *
 * No analytics, no network calls, nothing that runs before the reader acts.
 */
(function () {
  'use strict';

  var body = document.body;
  var phone = window.matchMedia('(max-width: 1023px)');

  /* ---- 0. demonstration video: load the third-party player only after a tap ---- */
  document.querySelectorAll('[data-demo-play]').forEach(function (button) {
    button.addEventListener('click', function () {
      var stage = button.parentElement;
      var demo = button.closest('[data-demo]');
      var frame = document.createElement('iframe');
      frame.src = button.getAttribute('data-embed');
      frame.title = button.getAttribute('data-title') || '';
      frame.setAttribute('allow', 'autoplay; encrypted-media; picture-in-picture; fullscreen');
      frame.setAttribute('allowfullscreen', '');
      frame.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
      if (demo) demo.classList.add('is-playing');
      stage.replaceChildren(frame);
    });
  });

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
    practice.addEventListener('toggle', function () {
      if (!practice.open) {
        answer.open = false;
        return;
      }
      if (phone.matches && reveal.getBoundingClientRect().bottom > strip.getBoundingClientRect().top) {
        practice.scrollIntoView({ block: 'start' });
        if (!practice.querySelector('summary').matches(':focus-visible')) {
          reveal.scrollIntoView({ block: 'nearest' });
        }
      }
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
        e.target.closest('a, button, input, textarea, select, label, .pad, .langs, .practice')) return;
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

  /* ---- 7. dim Help now, remember Learn progress, keep the manual offline ---- */
  var dim = document.querySelector('[data-dim]');
  if (dim) {
    var dimKey = 'jackie:dim';
    var applyDim = function (on) {
      document.body.classList.toggle('is-dim', on);
      dim.textContent = on ? dim.dataset.off : dim.dataset.on;
    };
    try { applyDim(window.localStorage.getItem(dimKey) === '1'); } catch (e) {}
    dim.addEventListener('click', function () {
      var on = !document.body.classList.contains('is-dim');
      applyDim(on);
      try { window.localStorage.setItem(dimKey, on ? '1' : '0'); } catch (e) {}
    });
  }

  var readKey = 'jackie:learn:v1';
  var readSet = function () {
    try { return JSON.parse(window.localStorage.getItem(readKey) || '{}') || {}; }
    catch (e) { return {}; }
  };
  var mark = document.querySelector('[data-mark-read]');
  if (mark) {
    var lesson = mark.getAttribute('data-lesson');
    var saved = readSet();
    if (saved[lesson]) mark.textContent = mark.dataset.done;
    mark.addEventListener('click', function () {
      var next = readSet();
      next[lesson] = true;
      try { window.localStorage.setItem(readKey, JSON.stringify(next)); } catch (e) {}
      mark.textContent = mark.dataset.done;
    });
  }
  document.querySelectorAll('[data-lesson]').forEach(function (link) {
    if (readSet()[link.getAttribute('data-lesson')]) link.classList.add('is-read');
  });

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch(function () {});
  }
})();
