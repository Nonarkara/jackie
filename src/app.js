/* Jackie — the only JavaScript on the site.
 *
 * Four jobs, all of them things the page cannot do by itself:
 *   1. flip a card between its two sides (phone)
 *   2. keep the reader's own notes on their own device
 *   3. swipe to the previous / next card
 *   4. ask the device where it is (panic surface only)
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
        e.target.closest('a, button, input, textarea, select, label, .pad, .langs')) return;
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
})();
