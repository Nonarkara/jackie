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

const LANGS = ['en', 'th', 'zh', 'ja', 'ko'];
const VIEWPORTS = [
  { name: '320', w: 320, h: 700 },
  { name: '390-text-200', w: 390, h: 844, textScale: 2 },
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
  ...LANGS.map((lang) => ({ name: `panic-${lang}`, url: `/${lang}/panic/` })),
  ...LANGS.map((lang) => ({ name: `numbers-${lang}`, url: `/${lang}/panic/numbers/` })),
  { name: 'tab-en', url: '/en/run/' },
  { name: 'step-en', url: '/en/run/choose-exit/' },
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
await cdp('Page.setLifecycleEventsEnabled', { enabled: true });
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
    if (!r.width || !r.height) return null;
    const dense = el.matches('.cite-link, .src-return, .number-source, .jump a, .lang, .tab, .tabrow-first');
    const min = dense ? 32 : 44;
    const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
    const half = min / 2 - 1;
    const badSize = r.height < min || r.width < min;
    const inside = cx - half >= 0 && cx + half < vw && cy - half >= 0 && cy + half < vh;
    const blocked = !badSize && inside && ![
      [cx-half,cy-half], [cx+half,cy-half], [cx-half,cy+half], [cx+half,cy+half],
    ].every(([x, y]) => {
      const hit = document.elementFromPoint(x, y);
      // A fixed strip can cover page content that remains reachable by scrolling.
      return el.contains(hit) || (hit?.closest('.strip, .tabs') && !el.closest('.strip, .tabs'));
    });
    if (!badSize && !blocked) return null;
    return { cls: el.className || el.tagName, w: Math.round(r.width), h: Math.round(r.height), min, blocked };
  }).filter(Boolean);
  const onScreen = (selector) => {
    const r = document.querySelector(selector)?.getBoundingClientRect();
    return r && r.width && r.height && r.top >= 0 && r.bottom <= vh && r.left >= 0 && r.right <= vw;
  };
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
    urgentPathVisible: document.querySelector('.directory-link')
      ? Boolean(onScreen('.pstep') && onScreen('.directory-link'))
      : null,
    chromeHeight: sticky.filter(({cls, pos}) => pos === 'fixed' || cls === 'tabs').reduce((sum, r) => sum + r.h, 0),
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
    report.push({ page: p.name, viewport: v.name, noteFocusVisible, ...m.result.value });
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
  (r) => r.horizontalOverflow || r.imgsNoAlt > 0 || r.noteFocusVisible === false || (r.viewport === '390' &&
    (r.smallTaps.length > 0 || r.chromeHeight > r.vh * 0.15)) ||
    (['390', '390-text-200'].includes(r.viewport) && r.urgentPathVisible === false)
);
console.log(`\n${report.length} captures in shots/, measure.json now holds ${all.length} records`);
if (bad.length) {
  console.log(`\n${bad.length} capture(s) with a defect:`);
  for (const r of bad) {
    console.log(`  ${r.page} @${r.viewport}  scrollWidth=${r.scrollWidth} vw=${r.vw}`);
    if (r.urgentPathVisible === false) console.log('     urgent path below the fold');
    if (r.noteFocusVisible === false) console.log('     focused citation obscured by phone chrome');
    if (r.chromeHeight > r.vh * 0.15) console.log(`     chrome ${r.chromeHeight}px`);
    for (const o of r.overflowing.slice(0, 4)) console.log(`     ${o.tag}.${o.cls} right=${o.right}`);
    for (const t of r.smallTaps.slice(0, 4)) console.log(`     small tap ${t.cls} ${t.w}x${t.h}`);
  }
  process.exitCode = 1;
} else {
  console.log('geometry: no horizontal overflow or missing alt, phone targets and urgent path pass');
}
