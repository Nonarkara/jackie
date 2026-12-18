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

  /* ---- 1. flip ---- */
  var flip = document.querySelector('[data-flip]');
  if (flip) {
    flip.addEventListener('click', function () {
      var flipped = body.classList.toggle('is-flipped');
      flip.querySelector('[data-flip-to-notes]').hidden = flipped;
      flip.querySelector('[data-flip-to-card]').hidden = !flipped;
      window.scrollTo(0, 0);
    });
  }

  /* ---- 2. notes, stored locally ---- */
  var pad = document.querySelector('.pad-area');
  if (pad) {
    var key = 'jackie:' + pad.getAttribute('data-key');
    var load = function () { try { pad.value = window.localStorage.getItem(key) || ''; } catch (e) {} };
    var save = function () { try { window.localStorage.setItem(key, pad.value); } catch (e) {} };
    load();
    pad.addEventListener('input', save);
    var clear = document.querySelector('[data-clear]');
    if (clear) {
      clear.addEventListener('click', function () {
        pad.value = '';
        try { window.localStorage.removeItem(key); } catch (e) {}
        pad.focus();
      });
    }
  }

  /* ---- 3. swipe between cards ---- */
  var prev = document.querySelector('.step-prev');
  var next = document.querySelector('.step-next');
  var x0 = null, y0 = null, t0 = 0;

  document.addEventListener('touchstart', function (e) {
    var t = e.changedTouches[0];
    x0 = t.clientX; y0 = t.clientY; t0 = Date.now();
  }, { passive: true });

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
  if (locate && out) {
    locate.addEventListener('click', function () {
      var denied = locate.getAttribute('data-denied') || '';
      out.textContent = locate.getAttribute('data-locating') || '';
      if (!navigator.geolocation) { out.textContent = denied; return; }
      navigator.geolocation.getCurrentPosition(
        function (p) {
          out.textContent = p.coords.latitude.toFixed(5) + ', ' + p.coords.longitude.toFixed(5);
        },
        function () { out.textContent = denied; },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
      );
    });
  }
})();
