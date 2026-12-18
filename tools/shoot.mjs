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
 *   node tools/shoot.mjs            capture + measure the audit set
 *   node tools/shoot.mjs --all      every page
 *   node tools/shoot.mjs --full     also write whole-page captures to shots/full/
 *   node tools/shoot.mjs --only=panic-en,home-en   re-measure named pages only
 *
 * Writes shots/*.png and shots/measure.json.
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const OUT = path.join(ROOT, 'shots');
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const ALL = process.argv.includes('--all');
// A viewport capture only proves the first screen. --full writes the whole
// page as well, so a change below the fold can be looked at, not assumed.
const FULL = process.argv.includes('--full');

const VIEWPORTS = [
  { name: '390', w: 390, h: 844 },
  { name: '1024', w: 1024, h: 768 },
  { name: '1440', w: 1440, h: 900 },
];

const AUDIT_PAGES = [
  { name: 'home-en', url: '/en/' },
  { name: 'home-th', url: '/th/' },
  { name: 'card-en', url: '/en/spot/pre-attack/' },
  { name: 'card-th', url: '/th/spot/pre-attack/' },
  { name: 'card-ja', url: '/ja/spot/pre-attack/' },
  { name: 'card-zh', url: '/zh/spot/pre-attack/' },
  { name: 'card-ko', url: '/ko/spot/pre-attack/' },
  { name: 'panic-en', url: '/en/panic/' },
  { name: 'panic-th', url: '/th/panic/' },
  { name: 'tab-en', url: '/en/strike/' },
  { name: 'sources-en', url: '/en/sources/' },
  { name: 'about-en', url: '/en/about/' },
];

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
await cdp('Runtime.enable');

/* ----------------------------------------------------------------- measure */

const MEASURE = `(() => {
  const de = document.scrollingElement;
  const vw = window.innerWidth, vh = window.innerHeight;
  const rects = (sel) => [...document.querySelectorAll(sel)].map(el => {
    const r = el.getBoundingClientRect();
    return { sel, x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), text: (el.textContent||'').trim().slice(0,40) };
  });
  const overflowing = [...document.querySelectorAll('body *')].filter(el => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && (r.right > vw + 1 || r.left < -1);
  }).slice(0, 12).map(el => {
    const r = el.getBoundingClientRect();
    return { tag: el.tagName.toLowerCase(), cls: el.className && String(el.className).slice(0,40), right: Math.round(r.right), vw };
  });
  const sticky = [...document.querySelectorAll('*')].filter(el => {
    const p = getComputedStyle(el).position;
    return p === 'fixed' || p === 'sticky';
  }).map(el => {
    const r = el.getBoundingClientRect();
    return { cls: String(el.className).slice(0,30), pos: getComputedStyle(el).position, h: Math.round(r.height) };
  });
  const taps = [...document.querySelectorAll('a,button,textarea,input')].map(el => {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return null;
    const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
    // real hit area, including any pseudo-element that extends it. Corners
    // that fall outside the viewport cannot be tested, so those elements fall
    // back to the bounding-box test.
    const pts = [[cx-21, cy-21], [cx+21, cy-21], [cx-21, cy+21], [cx+21, cy+21]];
    const testable = pts.filter(([x, y]) => x >= 0 && x <= vw && y >= 0 && y <= vh);
    let hit = null;
    if (testable.length === 4) {
      let ok = 0;
      for (const [x, y] of testable) {
        const e = document.elementFromPoint(x, y);
        if (e && (e === el || el.contains(e))) ok++;
      }
      hit = ok === 4;
    }
    const rectOk = r.height >= 44 && r.width >= 44;
    return { cls: String(el.className).slice(0,26) || el.tagName.toLowerCase(), w: Math.round(r.width), h: Math.round(r.height), hit, rectOk };
  }).filter(t => t && (t.hit === false || (t.hit === null && !t.rectOk)));
  const imgsNoAlt = [...document.querySelectorAll('img')].filter(i => !i.getAttribute('alt')).length;
  const lastStep = document.querySelector('.pstep:last-child');
  return {
    url: location.pathname,
    vw, vh,
    scrollWidth: de.scrollWidth,
    scrollHeight: de.scrollHeight,
    horizontalOverflow: de.scrollWidth > vw,
    overflowing,
    sticky,
    smallTaps: taps.slice(0, 10),
    imgsNoAlt,
    lastStepBottom: lastStep ? Math.round(lastStep.getBoundingClientRect().bottom) : null,
    fontsLoaded: document.fonts.status,
    lang: document.documentElement.lang,
    boxes: rects('.card, .notes, .cover, .index, .page-head, .page-body, .panic, .tabs, .strip').slice(0, 12),
  };
})()`;

/* ------------------------------------------------------------------ pages */

let pages = AUDIT_PAGES;
if (ALL) {
  pages = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name === 'index.html') {
        const rel = '/' + path.relative(DIST, p).replace(/index\.html$/, '');
        pages.push({ name: rel.replace(/\//g, '_').replace(/^_/, '') || 'root', url: rel });
      }
    }
  };
  walk(DIST);
}

fs.mkdirSync(OUT, { recursive: true });
const only = (process.argv.find((a) => a.startsWith('--only=')) || '').slice(7);
if (only) pages = pages.filter((p) => only.split(',').includes(p.name));
const report = [];

for (const p of pages) {
  for (const v of VIEWPORTS) {
    await cdp('Emulation.setDeviceMetricsOverride', {
      width: v.w, height: v.h, deviceScaleFactor: 1, mobile: false,
    });
    await cdp('Page.navigate', { url: `http://127.0.0.1:${port}${p.url}` });
    // wait for load, then for fonts
    await new Promise((r) => setTimeout(r, 700));
    await cdp('Runtime.evaluate', {
      expression: 'document.fonts.ready.then(()=>1)',
      awaitPromise: true,
    });
    await new Promise((r) => setTimeout(r, 250));

    const m = await cdp('Runtime.evaluate', { expression: MEASURE, returnByValue: true });
    const shot = await cdp('Page.captureScreenshot', { format: 'png' });
    const file = path.join(OUT, `${p.name}.${v.name}.png`);
    fs.writeFileSync(file, Buffer.from(shot.data, 'base64'));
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
    report.push({ page: p.name, viewport: v.name, ...m.result.value });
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

// The 44px tap rule is a phone rule (L13). On desktop a superscript citation
// is allowed to be small, so it is only judged at 390.
const bad = report.filter(
  (r) => r.horizontalOverflow || r.imgsNoAlt > 0 || (r.viewport === '390' && r.smallTaps.length > 0)
);
console.log(`\n${report.length} captures in shots/, measure.json now holds ${all.length} records`);
if (bad.length) {
  console.log(`\n${bad.length} capture(s) with a defect:`);
  for (const r of bad) {
    console.log(`  ${r.page} @${r.viewport}  scrollWidth=${r.scrollWidth} vw=${r.vw}`);
    for (const o of r.overflowing.slice(0, 4)) console.log(`     ${o.tag}.${o.cls} right=${o.right}`);
    for (const t of r.smallTaps.slice(0, 4)) console.log(`     small tap ${t.cls} ${t.w}x${t.h}`);
  }
  process.exitCode = 1;
} else {
  console.log('no horizontal overflow, no missing alt, no sub-44px tap target at 390');
}
