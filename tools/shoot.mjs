#!/usr/bin/env node
/**
 * Measure and capture the built site through the Chrome DevTools Protocol.
 *
 * Why CDP and not `--screenshot`: macOS Chrome refuses to make a window
 * narrower than about 500 CSS px, so a 390px capture taken with --window-size
 * is a 500px layout cropped to 390. That is not evidence about a phone.
 * Emulation.setDeviceMetricsOverride sets the real viewport, and lets us read
 * the numbers back instead of eyeballing a picture.
 *
 *   node tools/shoot.mjs            capture + measure every page the build made
 *   node tools/shoot.mjs --full     also write whole-page captures to shots/full/
 *   node tools/shoot.mjs --only=en_panic,en   re-measure named pages only
 *
 * The audit set is read from dist/, never from a list in this file: a list
 * names the pages someone remembered, and the page nobody measured is exactly
 * where a void hides.
 *
 * Writes shots/*.png and shots/measure.json.
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const OUT = path.join(ROOT, 'shots');
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

/* The build under measurement must hold still. A capture taken while another
   process rewrites dist/ is a photograph of a moving object: the page can be
   read before its stylesheet is written, and the audit then reports the
   browser's default layout as the site's geometry. Fingerprint the tree before
   and after, and refuse to issue a verdict if it moved. */
function distFingerprint() {
  const h = crypto.createHash('sha256');
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else {
        const s = fs.statSync(p);
        h.update(`${p}:${s.size}:${s.mtimeMs}\n`);
      }
    }
  };
  walk(DIST);
  return h.digest('hex');
}
const fingerprintBefore = distFingerprint();
// A viewport capture only proves the first screen. --full writes the whole
// page as well, so a change below the fold can be looked at, not assumed.
const FULL = process.argv.includes('--full');

const VIEWPORTS = [
  { name: '320', w: 320, h: 700 },
  { name: '390-text-200', w: 390, h: 844, textScale: 2 },
  { name: '390', w: 390, h: 844 },
  { name: '1024', w: 1024, h: 768 },
  { name: '1440', w: 1440, h: 900 },
];

/* The audit set is whatever the build produced, never a hand-written list. A
   list drifts: it names the pages someone remembered, and the page nobody
   measured is exactly where a void hides. It did — the Thai, Chinese and Korean
   about pages failed at 1440 while the default set, which named only about-en,
   reported clean. */
function pagesFromDist() {
  if (!fs.existsSync(DIST)) throw new Error(`no build at ${DIST} — run node build.mjs first`);
  const found = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name === 'index.html') {
        const rel = '/' + path.relative(DIST, p).replace(/index\.html$/, '');
        // The root is a script redirect stub: it never fires a load event for
        // the loader we navigated, so it cannot be measured here.
        if (rel === '/') continue;
        found.push({ name: rel.replace(/\//g, '_').replace(/^_/, '').replace(/_$/, '') || 'root', url: rel });
      }
    }
  };
  walk(DIST);
  return found.sort((a, b) => a.url.localeCompare(b.url));
}

const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript',
  '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.webp': 'image/webp', '.xml': 'application/xml', '.txt': 'text/plain',
};

/* ------------------------------------------------------------------ server */

const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  let file = path.join(DIST, url);
  if (url.endsWith('/')) file = path.join(file, 'index.html');
  if (!file.startsWith(DIST) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404, { 'content-length': 9 });
    res.end('not found');
    return;
  }
  res.writeHead(200, {
    'content-type': MIME[path.extname(file)] || 'application/octet-stream',
    'content-length': fs.statSync(file).size,
  });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

/* ------------------------------------------------------------------ chrome */

const profile = fs.mkdtempSync(path.join(ROOT, '.chrome-'));
const chrome = spawn(CHROME, [
  '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run',
  '--no-default-browser-check', `--user-data-dir=${profile}`, '--remote-debugging-port=0',
  'about:blank',
], { stdio: ['ignore', 'ignore', 'pipe'] });

const wsUrl = await new Promise((resolve, reject) => {
  let buf = '';
  const timer = setTimeout(() => reject(new Error('Chrome did not expose a DevTools endpoint')), 30000);
  chrome.stderr.on('data', (d) => {
    buf += d.toString();
    const m = buf.match(/DevTools listening on (ws:\/\/\S+)/);
    if (m) { clearTimeout(timer); resolve(m[1]); }
  });
});

const ws = new WebSocket(wsUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });

let nextId = 1;
const pending = new Map();
const events = [];
ws.onmessage = (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result);
  } else if (msg.method) events.push(msg);
};
const send = (method, params = {}, sessionId) =>
  new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params, sessionId }));
  });

const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
const cdp = (m, p) => send(m, p, sessionId);
await cdp('Page.enable');
await cdp('Page.setLifecycleEventsEnabled', { enabled: true });
await cdp('Runtime.enable');

/* ----------------------------------------------------------------- measure */

const MEASURE = `(() => {
  const de = document.scrollingElement;
  const vw = window.innerWidth, vh = window.innerHeight;
  // An SVG element's className is an SVGAnimatedString, which stringifies to
  // "[object SVGAnimatedString]" — a report nobody can act on.
  const cls = (el) => (el.getAttribute && el.getAttribute('class')) || '';
  const rects = (sel) => [...document.querySelectorAll(sel)].map(el => {
    const r = el.getBoundingClientRect();
    return { sel, x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), text: (el.textContent||'').trim().slice(0,40) };
  });
  const overflowing = [...document.querySelectorAll('body *')].filter(el => {
    if (!el.checkVisibility()) return false;
    const r = el.getBoundingClientRect();
    // An inline SVG clips to its own box (the UA stylesheet sets
    // svg:not(:root) { overflow: hidden }), so nothing inside it can paint
    // outside that box — but getBoundingClientRect on a shape reports the
    // unclipped geometry, and a plate that crops a shoulder to its window
    // would be reported as overflow that no reader can see. The svg element
    // itself is still measured.
    const svg = el.closest?.('svg');
    if (svg && svg !== el) return false;
    return r.width > 0 && (r.right > vw + 1 || r.left < -1);
  }).slice(0, 12).map(el => {
    const r = el.getBoundingClientRect();
    return { tag: el.tagName.toLowerCase(), cls: cls(el).slice(0,40), right: Math.round(r.right), vw };
  });
  const sticky = [...document.querySelectorAll('*')].filter(el => {
    const p = getComputedStyle(el).position;
    return p === 'fixed' || p === 'sticky';
  }).map(el => {
    const r = el.getBoundingClientRect();
    return { cls: cls(el).slice(0,30), pos: getComputedStyle(el).position, h: Math.round(r.height) };
  });
  const taps = [...document.querySelectorAll('a,button,textarea,summary,input:not([type="checkbox"]),label:has(> input[type="checkbox"])')].map(el => {
    // Closed details can still report a layout rectangle for hidden descendants.
    if (!el.checkVisibility()) return null;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return null;
    // One threshold, no carve-outs. A class list of exceptions is how a 44px
    // law becomes a 32px law: the instrument is changed instead of the page.
    const min = 44;
    const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
    const half = min / 2 - 1;
    // Owner's ruling (MSH, 21 Dec 2026): a link inside running text keeps the
    // line's height and gets an invisible hit area, not a 44px box. The rule is
    // structural, not a class list: the link is display:inline, it sits in a
    // paragraph or list item with other text, and its hit area is an absolutely
    // positioned ::after. That ::after is measured against the same 44px. Its
    // neighbours may overlap it, so the corner hit-test does not apply.
    const cs = getComputedStyle(el);
    const block = el.closest('p, li');
    const inText = cs.display === 'inline' && block && block.textContent.trim().length > el.textContent.trim().length;
    if (inText) {
      const after = getComputedStyle(el, '::after');
      const hitW = after.position === 'absolute' ? Math.max(r.width, parseFloat(after.width) || 0) : r.width;
      const hitH = after.position === 'absolute' ? Math.max(r.height, parseFloat(after.height) || 0) : r.height;
      if (hitW >= min && hitH >= min) return null;
      return { cls: el.className || el.tagName, w: Math.round(hitW), h: Math.round(hitH), min, inText: true };
    }
    const badSize = r.height < min || r.width < min;
    const inside = cx - half >= 0 && cx + half < vw && cy - half >= 0 && cy + half < vh;
    const corners = [
      [cx-half,cy-half], [cx+half,cy-half], [cx-half,cy+half], [cx+half,cy+half],
    ].map(([x, y]) => document.elementFromPoint(x, y));
    // A null hit is not evidence of an obstruction. Chrome's hit-testable area
    // stops half a pixel short of innerHeight — in an 844px viewport a probe at
    // y=843.6 returns null with the target painted right under it. The notes pad
    // lands there once the page has scrolled the practice reveal clear of the
    // fixed strip (src/app.js), and it was being reported as covered by nothing
    // at all. Reading null as "covered" invented a defect the page does not have.
    //
    // This cannot hide a real overlay. A target that passes the size test is at
    // least 44px wide and tall, so its centre is at least 22px from every edge
    // and the top-left probe sits at x >= 1, y >= 1 and at least 42px from the
    // right and bottom edges — never in a half-pixel band. A veil painted over
    // the target therefore always returns a hit on that corner, and the covered
    // test below still fires.
    //
    // A target whose four corners all return null is not being measured at all,
    // and an unmeasured target must never pass.
    const unmeasured = corners.every((hit) => !hit);
    const covered = corners.some((hit) => hit && !el.contains(hit) &&
      // A fixed strip can cover page content that remains reachable by scrolling.
      !(hit.closest('.strip, .tabs') && !el.closest('.strip, .tabs')));
    const blocked = !badSize && inside && (unmeasured || covered);
    if (!badSize && !blocked) return null;
    return { cls: el.className || el.tagName, w: Math.round(r.width), h: Math.round(r.height), min, blocked };
  }).filter(Boolean);
  const onScreen = (selector) => {
    const r = document.querySelector(selector)?.getBoundingClientRect();
    return r && r.width && r.height && r.top >= 0 && r.bottom <= vh && r.left >= 0 && r.right <= vw;
  };
  // Dead void, measured as the law states it: the largest empty region on the
  // first screen. The page is rasterised into a coarse grid and a cell is
  // occupied only where a mark actually is — the ink of a text node, a rule's
  // own band, an image, a colour block, or fixed chrome. Three things a simpler
  // measure gets wrong, and this one does not:
  //   - an element's box is not its ink, so a min-height block with one line of
  //     text cannot hide the empty paper under that line;
  //   - a region is two-dimensional, so a narrow column floating on a wide page
  //     leaves a void beside it, not under it;
  //   - a full-height image is content, not a wrapper.
  // A region counts only if it is at least a third of the viewport wide, so a
  // gutter between columns is not mistaken for a void.
  const voidRect = (() => {
    const COLS = 24, ROW = 4;
    const R = Math.ceil(vh / ROW), C = COLS;
    const occ = new Uint8Array(R * C);
    const mark = (r) => {
      if (!(r.width > 0) || !(r.height > 0)) return;
      const x0 = Math.max(0, Math.floor(r.left / vw * C));
      const x1 = Math.min(C, Math.ceil(r.right / vw * C));
      const y0 = Math.max(0, Math.floor(r.top / ROW));
      const y1 = Math.min(R, Math.ceil(r.bottom / ROW));
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) occ[y * C + x] = 1;
    };
    const range = document.createRange();
    for (const el of document.querySelectorAll('body *')) {
      if (!el.checkVisibility()) continue;
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) continue;
      const cs = getComputedStyle(el);
      if (cs.visibility === 'hidden' || cs.display === 'none') continue;
      const pos = cs.position;
      // Opaque chrome covers whatever is behind it, so its whole band is
      // occupied. A sticky block with no background of its own does not cover
      // anything, so it is measured by its ink like everything else.
      if ((pos === 'fixed' || pos === 'sticky') && cs.backgroundColor !== 'rgba(0, 0, 0, 0)') { mark(r); continue; }
      const tag = el.tagName.toUpperCase();
      if (tag === 'SVG') {
        // An inline SVG is not an image. Its box can be mostly paper — a plate
        // is a window on a body — so marking the box would hide a real void
        // inside it, and marking nothing (which is what this did: an inline
        // svg's tagName is lowercase, so the regex above never matched it)
        // reports the whole drawing as a dead void. Mark the shapes that
        // actually paint, each clipped to the svg's own box, because a plate
        // crops its drawing to a window and a shape's unclipped box would mark
        // paper the reader never sees.
        let painted = 0;
        for (const sh of el.querySelectorAll('path,circle,ellipse,rect,line,polyline,polygon,text,use,image')) {
          if (sh.closest('defs,clipPath,pattern,mask,marker')) continue;
          const sr = sh.getBoundingClientRect();
          const left = Math.max(sr.left, r.left), right = Math.min(sr.right, r.right);
          const top = Math.max(sr.top, r.top), bottom = Math.min(sr.bottom, r.bottom);
          if (right > left && bottom > top) {
            mark({ left, right, top, bottom, width: right - left, height: bottom - top });
            painted++;
          }
        }
        // An svg whose shapes cannot be measured — a sprite, a filter — is
        // treated as an image rather than as paper.
        if (!painted) mark(r);
        continue;
      }
      if (/^(IMG|TEXTAREA|INPUT|CANVAS|VIDEO|HR|BUTTON|SELECT)$/.test(tag)) { mark(r); continue; }      // Text marks the rows its lines actually occupy, not the box around them.
      let inked = false;
      for (const n of el.childNodes) {
        if (n.nodeType !== 3 || !n.textContent.trim()) continue;
        range.selectNodeContents(n);
        for (const line of range.getClientRects()) { mark(line); inked = true; }
      }
      // A rule is a mark only where the rule is.
      const bt = parseFloat(cs.borderTopWidth) || 0;
      const bb = parseFloat(cs.borderBottomWidth) || 0;
      const bl = parseFloat(cs.borderLeftWidth) || 0;
      const br = parseFloat(cs.borderRightWidth) || 0;
      if (bt > 0) mark({ left: r.left, right: r.right, top: r.top, bottom: r.top + bt, width: r.width, height: bt });
      if (bb > 0) mark({ left: r.left, right: r.right, top: r.bottom - bb, bottom: r.bottom, width: r.width, height: bb });
      if (bl > 0) mark({ left: r.left, right: r.left + bl, top: r.top, bottom: r.bottom, width: bl, height: r.height });
      if (br > 0) mark({ left: r.right - br, right: r.right, top: r.top, bottom: r.bottom, width: br, height: r.height });
      // A colour block or a pattern fills its box, so the box is the mark.
      if (cs.backgroundImage !== 'none' ||
          (cs.backgroundColor !== 'rgba(0, 0, 0, 0)' && el.children.length === 0 && !inked)) mark(r);
    }
    // Largest empty rectangle at least half the viewport wide. A third would
    // flag the reading margin of a prose column, which the canon allows and B1
    // lets you name; half the screen is empty paper nobody chose.
    const minCols = Math.ceil(C / 2);
    let best = { h: 0, w: 0, x: 0, y: 0 };
    for (let i = 0; i < R; i++) {
      let mask = (1 << C) - 1;
      for (let j = i; j < R; j++) {
        let rowEmpty = 0;
        for (let x = 0; x < C; x++) if (!occ[j * C + x]) rowEmpty |= (1 << x);
        mask &= rowEmpty;
        if (!mask) break;
        let run = 0, runStart = 0, bestRun = 0, bestStart = 0;
        for (let x = 0; x <= C; x++) {
          if (x < C && ((mask >> x) & 1)) { if (run === 0) runStart = x; run++; }
          else { if (run > bestRun) { bestRun = run; bestStart = runStart; } run = 0; }
        }
        if (bestRun < minCols) continue;
        const h = (j - i + 1) * ROW;
        if (h > best.h) best = { h, w: Math.round(bestRun * vw / C), x: Math.round(bestStart * vw / C), y: i * ROW };
      }
    }
    return best;
  })();
  const imgsNoAlt = [...document.querySelectorAll('img')].filter(i => !i.getAttribute('alt')).length;
  // A url(#id) that resolves to nothing paints nothing. An unresolved paint
  // server is not an error in SVG — the shape simply does not paint — so a
  // plate whose stipple patterns were never defined loses its shading and every
  // other check still passes. Three plates shipped that way. The id has to be
  // in this document: an inline SVG cannot reach a definition in another file,
  // and an SVG loaded by <img> cannot be measured here at all.
  const dangling = [];
  {
    const seen = new Set();
    for (const el of document.querySelectorAll('svg, svg *')) {
      for (const attr of el.attributes) {
        const m = /url\\(#([^)]+)\\)/.exec(attr.value);
        if (!m || seen.has(m[1])) continue;
        seen.add(m[1]);
        if (!document.getElementById(m[1])) dangling.push(el.tagName.toLowerCase() + '[' + attr.name + '] -> #' + m[1]);
      }
    }
  }
  const lastStep = document.querySelector('.pstep:last-child');
  // A pinned column taller than the screen never scrolls, so its own controls
  // and notes pad sit below the fold with no way to reach them. The rule is
  // structural — pinned and taller than the viewport is the defect, whatever
  // the class is called — so it is measured, not inferred from a class name.
  const cardEl = document.querySelector('.card');
  const cardPin = cardEl ? {
    pinned: getComputedStyle(cardEl).position === 'sticky',
    h: Math.round(cardEl.offsetHeight),
  } : null;
  // The action is the focal point (STYLE.md): it must sit at least one and a
  // half type steps above the title that names it. A card and a panic surface
  // that set both at the same size have no focal point at all.
  const sizeOf = (sel) => { const el = document.querySelector(sel); return el ? parseFloat(getComputedStyle(el).fontSize) : null; };
  const stepOf = (action, title) => {
    const a = sizeOf(action), t = sizeOf(title);
    return a && t ? { action: a, title: t, step: Math.round((a / t) * 100) / 100 } : null;
  };
  const focalStep = stepOf('.say-line', '.card-title') || stepOf('.pstep-t', '.panic-title');
  // Every row of the home index names what its tab holds. A row without a
  // summary is a cell eighteen times wider than its content.
  // Line length, measured the way a reader meets it: the characters on each
  // rendered line, not the width of the box around them. Over 75 characters a
  // reader loses the return to the next line. The gate covers every visible
  // text node at every size, because a 13 px caption in a wide column runs just
  // as long as prose does. Lettering inside a figure is measured by
  // tools/figure-shot.mjs instead, at the size it is displayed.
  const longLines = [];
  const unmeasuredLines = [];
  {
    const range = document.createRange();
    const LIMIT = 75;
    const label = (el) => el.tagName.toLowerCase() + (el.className && el.className.baseVal === undefined && el.className ? '.' + String(el.className).split(' ')[0] : '');
    for (const el of document.querySelectorAll('body *')) {
      if (el.closest('svg, textarea')) continue;
      if (!el.checkVisibility()) continue;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      for (const node of el.childNodes) {
        if (node.nodeType !== 3) continue;
        const text = node.textContent;
        if (!text.trim()) continue;
        try {
          range.selectNodeContents(node);
          const rects = [...range.getClientRects()].filter((r) => r.width > 0 && r.height > 0);
          if (!rects.length) continue;
          const tops = [];
          for (const r of rects) {
            if (!tops.length || Math.abs(tops[tops.length - 1] - r.top) >= 2) tops.push(r.top);
          }
          const topAt = (i) => {
            range.setStart(node, i);
            range.setEnd(node, Math.min(i + 1, text.length));
            return range.getBoundingClientRect().top;
          };
          const startOf = (top, lo, hi) => {
            let a = lo, b = hi;
            while (a < b) { const mid = (a + b) >> 1; if (topAt(mid) < top - 2) a = mid + 1; else b = mid; }
            return a;
          };
          let prev = 0;
          for (let i = 1; i < tops.length; i++) {
            const at = startOf(tops[i], prev, text.length);
            if (at - prev > LIMIT) longLines.push({ sel: label(el), fs: parseFloat(cs.fontSize), chars: at - prev, text: text.slice(prev, at).slice(0, 60) });
            prev = at;
          }
          if (text.length - prev > LIMIT) {
            longLines.push({ sel: label(el), fs: parseFloat(cs.fontSize), chars: text.length - prev, text: text.slice(prev).slice(0, 60) });
          }
        } catch (error) {
          // A text node that cannot be measured has not passed anything.
          unmeasuredLines.push(label(el) + ': ' + error.message);
        }
      }
    }
  }
  const tabrows = [...document.querySelectorAll('.tabrow')];
  const rowsWithoutSummary = tabrows.filter((li) => !li.querySelector('.tabrow-sum')).length;

  // A page that draws no tab rail must not reserve the rail's column. When it
  // did, main sat in column 2 and its centre measured 820px on a 1440px
  // window whose own centre is 720 — 100px right of centre with 200px of
  // nothing along the left edge, on About, Prepare and Sources.
  const railOffset = (() => {
    const main = document.querySelector('main');
    if (!main || document.querySelector('.tabs')) return null;
    const r = main.getBoundingClientRect();
    return Math.round((r.left + r.right) / 2 - vw / 2);
  })();

  // A stack of three or more panels of the same kind must share a width. The
  // seven jurisdiction panels measured 345, 378, 378, 313, 400, 400 and 416px,
  // all from the same left edge: seven right edges, which reads as boxes sized
  // by their text rather than as a drawn grid. Only framed children count, so a
  // flex row of links — which legitimately differ — is not a stack.
  const raggedStack = (() => {
    const STRIPS = '.card, .notes, .panic-body, .map-grid, .index, .tabrows, .panic.directory, .ecountries, .map-page, .page-body, .rows, .bibl, .page';
    let worst = { spread: 0, sig: '', n: 0 };
    for (const strip of document.querySelectorAll(STRIPS)) {
      const groups = new Map();
      for (const c of strip.children) {
        if (parseFloat(getComputedStyle(c).borderTopWidth) < 2) continue;
        const sig = c.tagName + '.' + (c.getAttribute('class') || '');
        if (!groups.has(sig)) groups.set(sig, []);
        groups.get(sig).push(c.getBoundingClientRect().width);
      }
      for (const [sig, ws] of groups) {
        if (ws.length < 3) continue;
        const spread = Math.round(Math.max(...ws) - Math.min(...ws));
        if (spread > worst.spread) worst = { spread, sig, n: ws.length };
      }
    }
    return worst;
  })();

  return {
    cardPin,
    focalStep,
    tabrowCount: tabrows.length,
    railOffset,
    raggedStack,
    longLines: longLines.slice(0, 12),
    longLineCount: longLines.length,
    unmeasuredLines: unmeasuredLines.slice(0, 6),
    rowsWithoutSummary,
    url: location.pathname,
    vw, vh,
    scrollWidth: de.scrollWidth,
    scrollHeight: de.scrollHeight,
    horizontalOverflow: de.scrollWidth > vw,
    overflowing,
    sticky,
    smallTaps: taps.slice(0, 10),
    imgsNoAlt,
    dangling,
    voidRect,
    // At 390 the first action and the way to the numbers must both be on the
    // first screen. At 200% text the reader has already chosen to enlarge, so
    // the requirement is that the first action is readable and nothing is
    // clipped — not that the whole page still fits, which would force the
    // panic type back down to body size.
    //
    // Owner's ruling (21 Dec 2026): keep this, with the cost written down. At
    // 200% on a 390x844 screen only step 1 fits and the emergency-numbers link
    // sits about 400px below the fold; the reader scrolls to reach it. The
    // alternative was shrinking the panic type, which is the one thing a reader
    // who enlarged the text asked not to happen. This is a decision, not an
    // oversight, and the next person to see the gate should know it was taken.
    urgentPathVisible: document.querySelector('.directory-link')
      ? Boolean(onScreen('.pstep') && onScreen('.directory-link'))
      : null,
    firstActionVisible: document.querySelector('.pstep') ? Boolean(onScreen('.pstep')) : null,
    prepEntryVisible: document.querySelector('.prep-link') ? Boolean(onScreen('.prep-link')) : null,
    chromeHeight: sticky.filter(({cls, pos}) => pos === 'fixed' || cls === 'tabs').reduce((sum, r) => sum + r.h, 0),
    lastStepBottom: lastStep ? Math.round(lastStep.getBoundingClientRect().bottom) : null,
    fontsLoaded: document.fonts.status,
    // A page measured before its stylesheet applied reports the browser's
    // default layout as the site's geometry: an 8px body margin, 22px tap
    // targets, a void the size of the viewport. That is not a defect in the
    // page, and this audit printed it as one — five findings on two research
    // pages that were clean a minute later, because a build was rewriting
    // dist/assets/styles.css while the audit read it. Every page links the one
    // stylesheet, so the root custom property it defines is the check.
    styled: (() => {
      const links = [...document.querySelectorAll('link[rel="stylesheet"]')]
        .map((l) => l.getAttribute('href') || '');
      if (!links.some((h) => h.includes('styles.css'))) return null;
      return getComputedStyle(document.documentElement).getPropertyValue('--rule').trim() !== '';
    })(),
    lang: document.documentElement.lang,
    boxes: rects('.card, .notes, .cover, .index, .page-head, .page-body, .panic, .tabs, .strip').slice(0, 12),
  };
})()`;

/* ------------------------------------------------------------------ pages */

let pages = pagesFromDist();

fs.mkdirSync(OUT, { recursive: true });
const only = (process.argv.find((a) => a.startsWith('--only=')) || '').slice(7);
if (only) pages = pages.filter((p) => only.split(',').includes(p.name));
const report = [];

for (const p of pages) {
  for (const v of VIEWPORTS) {
    await cdp('Emulation.setDeviceMetricsOverride', {
      width: v.w, height: v.h, deviceScaleFactor: 1, mobile: false,
    });
    events.length = 0;
    const navigation = await cdp('Page.navigate', { url: `http://127.0.0.1:${port}${p.url}` });
    if (navigation.errorText) throw new Error(`${p.url}: ${navigation.errorText}`);
    const deadline = Date.now() + 5000;
    while (!events.some(({ method, params }) => method === 'Page.lifecycleEvent' &&
      params.name === 'load' && params.loaderId === navigation.loaderId)) {
      if (Date.now() > deadline) throw new Error(`Page did not load: ${p.url}`);
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    if (v.textScale) {
      await cdp('Runtime.evaluate', { expression: `document.documentElement.style.fontSize = '${100 * v.textScale}%'` });
    }
    await cdp('Runtime.evaluate', {
      expression: 'document.fonts.ready.then(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))',
      awaitPromise: true,
    });
    const m = await cdp('Runtime.evaluate', { expression: MEASURE, returnByValue: true });
    if (p.url !== '/' && m.result.value.url !== p.url) throw new Error(`Unexpected page: ${m.result.value.url}`);
    const shot = await cdp('Page.captureScreenshot', { format: 'png' });
    const file = path.join(OUT, `${p.name}.${v.name}.png`);
    fs.writeFileSync(file, Buffer.from(shot.data, 'base64'));

    // The notes side of a card is hidden until it is flipped, so a tap target
    // there is invisible to a measurement of the front. Flip, measure, flip back.
    let flippedTaps = [];
    if (v.name === '390') {
      const hasFlip = await cdp('Runtime.evaluate', {
        expression: 'document.querySelector("[data-flip]") ? 1 : 0', returnByValue: true,
      });
      if (hasFlip.result.value) {
        await cdp('Runtime.evaluate', { expression: 'document.querySelector("[data-flip]").click()' });
        await new Promise((r) => setTimeout(r, 250));
        const flipped = await cdp('Runtime.evaluate', { expression: MEASURE, returnByValue: true });
        flippedTaps = flipped.result.value.smallTaps.map((t) => ({ ...t, side: 'notes' }));
        await cdp('Runtime.evaluate', { expression: 'document.querySelector("[data-flip]").click()' });
        await new Promise((r) => setTimeout(r, 150));
      }
    }
    // A control that only appears after the reader acts is still a control. The
    // Copy button stays hidden until the coordinates arrive, so a measurement of
    // the page as loaded never sees it — and it was 32–43px wide in three
    // languages while the instrument reported zero small taps. Reveal, measure,
    // hide again.
    let revealedTaps = [];
    if (v.name === '390') {
      const hasHidden = await cdp('Runtime.evaluate', {
        expression: 'document.querySelectorAll("[data-copy][hidden], [data-location][hidden]").length',
        returnByValue: true,
      });
      if (hasHidden.result.value) {
        await cdp('Runtime.evaluate', {
          expression: 'document.querySelectorAll("[data-copy][hidden], [data-location][hidden]").forEach(e => { e.dataset.wasHidden = "1"; e.hidden = false; })',
        });
        await new Promise((r) => setTimeout(r, 200));
        const revealed = await cdp('Runtime.evaluate', { expression: MEASURE, returnByValue: true });
        revealedTaps = revealed.result.value.smallTaps.map((t) => ({ ...t, side: 'revealed' }));
        await cdp('Runtime.evaluate', {
          expression: 'document.querySelectorAll("[data-was-hidden]").forEach(e => { e.hidden = true; delete e.dataset.wasHidden; })',
        });
        await new Promise((r) => setTimeout(r, 150));
      }
    }
    let practiceTaps = [];
    let practiceOverflow = false;
    let practiceRevealVisible = null;
    if (v.name === '390' || v.textScale) {
      const practice = await cdp('Runtime.evaluate', {
        expression: `(async () => {
          const flap = document.querySelector('.practice');
          if (!flap) return null;
          const ready = new Promise(resolve => flap.addEventListener('toggle', resolve, { once: true }));
          flap.querySelector('summary').click();
          await ready;
          const answer = flap.querySelector('.practice-answer');
          const reveal = answer.querySelector('summary').getBoundingClientRect();
          const strip = document.querySelector('.strip').getBoundingClientRect();
          const tabs = document.querySelector('.tabs').getBoundingClientRect();
          answer.open = true;
          return reveal.top >= tabs.bottom && reveal.bottom <= strip.top;
        })()`,
        awaitPromise: true, returnByValue: true,
      });
      practiceRevealVisible = practice.result.value;
      if (practiceRevealVisible !== null) {
        const opened = await cdp('Runtime.evaluate', { expression: MEASURE, returnByValue: true });
        if (v.name === '390') practiceTaps = opened.result.value.smallTaps.map((t) => ({ ...t, side: 'practice' }));
        practiceOverflow = opened.result.value.horizontalOverflow;
        await cdp('Runtime.evaluate', {
          expression: 'document.querySelectorAll(".practice, .practice-answer").forEach(flap => { flap.open = false; })',
        });
      }
    }
    let steps = null;
    {
      // A stepper is the one control on this site that holds state, so it is
      // driven, not just measured: nothing may play by itself, Next must move
      // one frame, Play must run to the last frame and stop, and the controls
      // must come back to where they started for the next measurement.
      const driven = await cdp('Runtime.evaluate', {
        expression: `(async () => {
          const fig = document.querySelector('[data-steps]');
          if (!fig) return null;
          const frames = [...fig.querySelectorAll('.steps-frame')];
          const counter = fig.querySelector('.steps-count');
          const prev = fig.querySelector('[data-steps-prev]');
          const play = fig.querySelector('[data-steps-play]');
          const next = fig.querySelector('[data-steps-next]');
          const shown = () => frames.findIndex((f) => getComputedStyle(f).display !== 'none');
          const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
          const problems = [];
          const expect = (ok, what) => { if (!ok) problems.push(what); };

          await sleep(1200);
          expect(shown() === 0, 'the sequence moved before the reader touched it');
          expect(prev.disabled && !next.disabled, 'the ends are not disabled at the first frame');
          expect(counter.textContent === fig.dataset.count.replace('{n}', 1).replace('{m}', frames.length), 'the counter does not read step 1 of ' + frames.length);

          next.click();
          expect(shown() === 1, 'Next did not move one frame');
          expect(counter.textContent === fig.dataset.count.replace('{n}', 2).replace('{m}', frames.length), 'the counter did not follow Next');

          play.click();
          expect(play.textContent === fig.dataset.pause, 'Play does not offer a pause while it plays');
          await sleep(900 * (frames.length - 1) + 700);
          expect(shown() === frames.length - 1, 'Play did not reach the last frame');
          expect(play.textContent === fig.dataset.play, 'Play did not return to its own label when it stopped');
          expect(next.disabled && !prev.disabled, 'the ends are not disabled at the last frame');

          for (let i = 0; i < frames.length; i++) prev.click();
          expect(shown() === 0, 'the sequence did not return to the first frame');
          return { frames: frames.length, problems };
        })()`,
        awaitPromise: true, returnByValue: true,
      });
      steps = driven.result.value;
      // The claim that a reader who asked for less motion gets no Play button
      // is a claim about a media query, so it is measured with the media query
      // actually on — not asserted from the stylesheet.
      if (steps) {
        await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
        const calm = await cdp('Runtime.evaluate', {
          expression: `(() => {
            const fig = document.querySelector('[data-steps]');
            const play = fig.querySelector('[data-steps-play]');
            const next = fig.querySelector('[data-steps-next]');
            const frames = [...fig.querySelectorAll('.steps-frame')];
            const before = frames.findIndex((f) => getComputedStyle(f).display !== 'none');
            const box = next.getBoundingClientRect();
            next.click();
            const after = frames.findIndex((f) => getComputedStyle(f).display !== 'none');
            for (let i = 0; i < frames.length; i++) fig.querySelector('[data-steps-prev]').click();
            return {
              playHidden: getComputedStyle(play).display === 'none',
              nextVisible: box.width > 0 && box.height > 0,
              stepped: after === before + 1,
            };
          })()`,
          returnByValue: true,
        });
        await cdp('Emulation.setEmulatedMedia', { features: [] });
        if (!calm.result.value.playHidden) steps.problems.push('Play is still offered under prefers-reduced-motion');
        if (!calm.result.value.nextVisible) steps.problems.push('Next is not on the page under prefers-reduced-motion');
        if (!calm.result.value.stepped) steps.problems.push('stepping by hand does not work under prefers-reduced-motion');
      }
    }
    if (FULL) {
      // A tall viewport rather than captureBeyondViewport: the latter stalls on
      // headless Chrome for long pages. Capped, because the sources page is
      // tens of thousands of pixels tall and a capture of it helps nobody.
      const tall = Math.min(m.result.value.scrollHeight, 8000);
      await cdp('Emulation.setDeviceMetricsOverride', {
        width: v.w, height: tall, deviceScaleFactor: 1, mobile: false,
      });
      await new Promise((r) => setTimeout(r, 250));
      const whole = await cdp('Page.captureScreenshot', { format: 'png' });
      fs.mkdirSync(path.join(OUT, 'full'), { recursive: true });
      fs.writeFileSync(path.join(OUT, 'full', `${p.name}.${v.name}.png`), Buffer.from(whole.data, 'base64'));
      await cdp('Emulation.setDeviceMetricsOverride', {
        width: v.w, height: v.h, deviceScaleFactor: 1, mobile: false,
      });
    }
    let noteFocusVisible = null;
    if (v.textScale && m.result.value.url === '/en/spot/pre-attack/') {
      await cdp('Runtime.evaluate', { expression: 'document.querySelector("[data-flip]").click()' });
      await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
      await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
      const focus = await cdp('Runtime.evaluate', {
        expression: `new Promise(resolve => requestAnimationFrame(() => {
          const link = document.activeElement;
          const rect = link.getBoundingClientRect();
          const tabBottom = document.querySelector('.tabs').getBoundingClientRect().bottom;
          const stripTop = document.querySelector('.strip').getBoundingClientRect().top;
          resolve(link.matches('.cite-link') && rect.top >= tabBottom && rect.bottom <= stripTop &&
            getComputedStyle(link).outlineStyle !== 'none');
        }))`,
        awaitPromise: true, returnByValue: true,
      });
      noteFocusVisible = focus.result.value;
      const notesShot = await cdp('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(path.join(OUT, 'notes-en.390-text-200.png'), Buffer.from(notesShot.data, 'base64'));
    }
    report.push({
      page: p.name,
      viewport: v.name,
      noteFocusVisible,
      ...m.result.value,
      smallTaps: [...m.result.value.smallTaps, ...flippedTaps, ...revealedTaps, ...practiceTaps],
      practiceOverflow,
      practiceRevealVisible,
      steps,
    });
  }
  console.log(`measured ${p.name}`);
}

// A partial run must not erase the evidence of a full one: records for the
// pages just captured replace their old selves, everything else is kept.
const measureFile = path.join(OUT, 'measure.json');
let kept = [];
if (only && fs.existsSync(measureFile)) {
  try {
    const old = JSON.parse(fs.readFileSync(measureFile, 'utf8'));
    const fresh = new Set(report.map((r) => `${r.page}@${r.viewport}`));
    kept = old.filter((r) => !fresh.has(`${r.page}@${r.viewport}`));
  } catch {}
}
const all = [...kept, ...report];
fs.writeFileSync(measureFile, JSON.stringify(all, null, 2));

ws.close();
chrome.kill();
server.close();
try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch {}

/* ----------------------------------------------------------------- verdict */

// A capture is only evidence if the build it came from was the same build at
// the start and at the end. Checked before the findings are read, so a moving
// tree cannot hide behind a list of defects that happen to look plausible.
const fingerprintAfter = distFingerprint();
if (fingerprintAfter !== fingerprintBefore) {
  console.log('\nDIST CHANGED DURING THE AUDIT — these captures were taken against a build that was being rewritten.');
  console.log('  Nothing in this run is evidence. Re-run the audit with nothing else touching dist/.');
  process.exit(1);
}

// The 44px tap rule is a phone rule (L13), judged at 390 with no exceptions.
// Dead void is judged at every width: no empty band on the first screen may
// exceed a third of it (L2). The verdict runs over `all`, not over this run's
// captures: a --only subset that judged only its own fresh records could print
// a pass while failures from an earlier run were still sitting in the file.
const isBad = (r) =>
  r.styled === false ||
  r.horizontalOverflow || r.practiceOverflow || r.practiceRevealVisible === false ||
  r.imgsNoAlt > 0 || (r.dangling && r.dangling.length > 0) || r.noteFocusVisible === false ||
  r.fontsLoaded !== 'loaded' ||
  (r.steps && r.steps.problems.length > 0) ||
  (r.cardPin && r.cardPin.pinned && r.cardPin.h > r.vh) ||
  (r.focalStep && r.focalStep.step < 1.499) ||
  (r.tabrowCount > 0 && r.rowsWithoutSummary > 0) ||
  (r.longLineCount > 0) || (r.unmeasuredLines && r.unmeasuredLines.length > 0) ||
  r.voidRect.h > r.vh / 3 ||
  (r.viewport === '390' && (r.smallTaps.length > 0 || r.chromeHeight > r.vh * 0.15)) ||
  (r.viewport === '390' && (r.urgentPathVisible === false || r.prepEntryVisible === false)) ||
  (r.viewport === '390-text-200' && r.firstActionVisible === false) ||
  (typeof r.railOffset === 'number' && Math.abs(r.railOffset) > 8) ||
  (r.raggedStack && r.raggedStack.spread > 8);
const bad = all.filter(isBad);
const carried = all.length - report.length;
// An empty run is not a pass. A name filter that matches nothing would
// otherwise print the all-clear line for a site nobody measured.
if (all.length === 0) {
  console.log('\nNO CAPTURES — nothing was measured, so nothing passed.');
  if (only) console.log(`  --only=${only} matched no page. Names look like: ${pagesFromDist().slice(0, 6).map((p) => p.name).join(', ')}`);
  process.exit(1);
}
console.log(`\n${report.length} captures in shots/, measure.json now holds ${all.length} records` +
  (carried ? ` (${carried} carried over from earlier runs and judged with these)` : ''));
if (bad.length) {
  console.log(`\n${bad.length} capture(s) with a defect:`);
  for (const r of bad) {
    console.log(`  ${r.page} @${r.viewport}  scrollWidth=${r.scrollWidth} vw=${r.vw}`);
    if (r.styled === false) console.log('     the stylesheet did not apply — everything below is the browser default, not this page');
    if (r.fontsLoaded !== 'loaded') console.log(`     fonts ${r.fontsLoaded}`);
    if (r.urgentPathVisible === false) console.log('     urgent path below the fold');
    if (r.prepEntryVisible === false) console.log('     prep entry below the fold');
    if (r.practiceOverflow) console.log('     open practice flap overflows');
    if (r.practiceRevealVisible === false) console.log('     open practice has a covered Reveal control');
    if (r.firstActionVisible === false) console.log('     first action below the fold');
    if (r.noteFocusVisible === false) console.log('     focused citation obscured by phone chrome');
    for (const p of (r.steps?.problems || [])) console.log(`     stepper: ${p}`);
    if (r.cardPin && r.cardPin.pinned && r.cardPin.h > r.vh) console.log(`     pinned card is ${r.cardPin.h}px tall in a ${r.vh}px viewport — its own content cannot be reached`);
    if (r.focalStep && r.focalStep.step < 1.499) console.log(`     focal step ${r.focalStep.step}x (action ${r.focalStep.action}px over title ${r.focalStep.title}px) — the action must win by 1.5x`);
    if (r.tabrowCount > 0 && r.rowsWithoutSummary > 0) console.log(`     ${r.rowsWithoutSummary} of ${r.tabrowCount} index rows carry no summary`);
    if (r.longLineCount > 0) {
      console.log(`     ${r.longLineCount} line(s) over 75 characters`);
      for (const l of r.longLines.slice(0, 4)) console.log(`       ${l.sel} at ${l.fs}px: ${l.chars} characters`);
    }
    for (const u of (r.unmeasuredLines || []).slice(0, 3)) console.log(`     unmeasured text ${u}`);
    if (r.viewport === '390' && r.chromeHeight > r.vh * 0.15) console.log(`     chrome ${r.chromeHeight}px`);
    if (r.voidRect.h > r.vh / 3) console.log(`     dead void ${r.voidRect.h}px tall x ${r.voidRect.w}px wide of ${r.vh}px, at x=${r.voidRect.x} y=${r.voidRect.y}`);
    for (const o of r.overflowing.slice(0, 4)) console.log(`     ${o.tag}.${o.cls} right=${o.right}`);
    for (const d of (r.dangling || []).slice(0, 4)) console.log(`     undefined reference ${d}`);
    for (const t of r.smallTaps.slice(0, 4)) console.log(`     small tap ${t.cls} ${t.w}x${t.h}`);
    if (typeof r.railOffset === 'number' && Math.abs(r.railOffset) > 8) console.log(`     main is ${r.railOffset}px off the window's centre and the page draws no tab rail`);
    if (r.raggedStack && r.raggedStack.spread > 8) console.log(`     ${r.raggedStack.n} panels of ${r.raggedStack.sig} differ by ${r.raggedStack.spread}px in width`);
  }
  process.exitCode = 1;
} else {
  console.log('geometry: no overflow, no missing alt, 44px targets, urgent path and void budget pass');
}
