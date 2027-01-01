#!/usr/bin/env node
/**
 * Render a figure sheet to PNG so it can be looked at.
 *
 * A figure system that is never seen is a figure system that is wrong. This is
 * the only way this repository gets an image of a plate: everything drawn by
 * src/figures/ is judged on the picture, never on the source.
 *
 * Why CDP and not `--screenshot`: macOS Chrome will not make a window narrower
 * than about 500 CSS px, so `--window-size=390,844` is a 500px layout cropped
 * to 390 — not evidence about a phone. Same reason as tools/shoot.mjs.
 *
 *   node tools/figure-shot.mjs <file.html|file.svg> <out.png> [width] [height] [scale] [--root=dir]
 *
 * The file is served over http from the project root so the shipped fonts in
 * assets/fonts/ resolve — a plate lettered in a fallback font is not a plate
 * that has been checked. `--root=dist` serves the built site instead, which is
 * how a page that is already assembled gets its lettering measured.
 */

import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rootArg = process.argv.find((a) => a.startsWith('--root='));
const SERVE = rootArg ? path.resolve(rootArg.slice('--root='.length)) : ROOT;
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

const [src, out, wArg = '1200', hArg = '900', scaleArg = '2'] = process.argv.slice(2).filter((a) => !a.startsWith('--root='));
if (!src || !out) {
  console.error('usage: node tools/figure-shot.mjs <file.html|file.svg> <out.png> [w] [h] [scale]');
  process.exit(2);
}
const width = +wArg;
const height = +hArg;
const scale = +scaleArg;
const abs = path.resolve(src);
if (!fs.existsSync(abs)) {
  console.error(`no such file: ${abs}`);
  process.exit(2);
}

const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript',
  '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json',
};

const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  const file = path.join(SERVE, url);
  if (!file.startsWith(SERVE) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404);
    res.end('not found');
    return;
  }
  res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});

await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const rel = '/' + path.relative(SERVE, abs).split(path.sep).join('/');

const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'jackie-fig-'));
const chrome = spawn(CHROME, [
  '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run',
  '--no-default-browser-check', '--disable-extensions',
  `--user-data-dir=${profile}`, '--remote-debugging-port=0', 'about:blank',
], { stdio: ['ignore', 'ignore', 'pipe'] });

let wsUrl = null;
await new Promise((resolve, reject) => {
  let buf = '';
  const timer = setTimeout(() => reject(new Error('Chrome did not report a DevTools endpoint')), 30000);
  chrome.stderr.on('data', (d) => {
    buf += d.toString();
    const m = buf.match(/DevTools listening on (ws:\/\/\S+)/);
    if (m) {
      wsUrl = m[1];
      clearTimeout(timer);
      resolve();
    }
  });
  chrome.on('exit', (code) => reject(new Error(`Chrome exited early (${code})`)));
});

const ws = new WebSocket(wsUrl);
await new Promise((r, j) => {
  ws.addEventListener('open', r, { once: true });
  ws.addEventListener('error', j, { once: true });
});

let nextId = 1;
const pending = new Map();
const events = [];
ws.addEventListener('message', (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(msg.error.message));
    else resolve(msg.result);
  } else if (msg.method) events.push(msg);
});
const send = (method, params = {}, sessionId) =>
  new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params, sessionId }));
  });

const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
const S = (method, params) => send(method, params, sessionId);

await S('Page.enable');
await S('Runtime.enable');
await S('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile: false });
await S('Page.navigate', { url: `http://127.0.0.1:${port}${rel}` });

// Wait for load, then for fonts. A sheet captured before its lettering has
// loaded is a sheet judged on the wrong typeface.
const deadline = Date.now() + 30000;
for (;;) {
  const ready = await S('Runtime.evaluate', {
    expression: `document.readyState === 'complete' && document.fonts.status === 'loaded'`,
    returnByValue: true,
  });
  if (ready.result.value === true) break;
  if (Date.now() > deadline) {
    console.error('timed out waiting for the page and its fonts');
    process.exit(1);
  }
  await new Promise((r) => setTimeout(r, 100));
}

// Report what the browser actually used, so a fallback face cannot pass as
// the house face silently.
const fonts = await S('Runtime.evaluate', {
  expression: `(() => {
    const out = [];
    for (const f of document.fonts) if (f.status === 'loaded') out.push(f.family + ' ' + f.weight);
    const missing = [...document.fonts].filter(f => f.status === 'error').map(f => f.family);
    return { loaded: out, missing, chars: document.body ? document.body.innerText.length : 0 };
  })()`,
  returnByValue: true,
});

/* ------------------------------------------------------------------ gates
   Three rules from docs/FIGURE-STYLE.md §6 that a machine can check, and that
   have all been broken by a drawing already this session:

   - no lettering smaller than 13 px at the plate's displayed size
   - no lettering outside the plate's own viewBox, which is what a clipped
     label looks like
   - no reference to a definition that is not in the document

   The third exists because of the practice plates: they were assembled from a
   figure's markup without the figure's <defs>, so both stipple patterns were
   referenced and neither was defined. An unresolved paint server is not an
   error in SVG — the shape simply does not paint — so the halftone shading
   went missing and every other gate passed, because the shapes were still
   there and only their fill was gone.

   All three are measured in the browser, from what was actually rendered.
   None can pass by construction: a plate with no text reports nothing, and a
   plate with text below the limit, outside its frame, or painting from a
   missing definition reports a violation. */
const gate = await S('Runtime.evaluate', {
  expression: `(() => {
    const small = [];
    const outside = [];
    const dangling = [];
    for (const svg of document.querySelectorAll('svg')) {
      const vb = svg.viewBox && svg.viewBox.baseVal;
      if (!vb || !vb.width) continue;
      // Chrome reports an SVG font-size in user units; the reader sees it
      // multiplied by the viewBox scale. Measuring the user-unit value alone
      // would call a 13 px label 6.5 px, or a 6.5 px label 13 px.
      const shown = svg.getBoundingClientRect().width / vb.width;
      for (const t of svg.querySelectorAll('text')) {
        const px = parseFloat(getComputedStyle(t).fontSize) * shown;
        if (px < 12.95) small.push({ text: t.textContent, px: +px.toFixed(2) });
        let b;
        try { b = t.getBBox(); } catch { continue; }
        const slack = 0.01;
        if (b.x < vb.x - slack || b.y < vb.y - slack || b.x + b.width > vb.x + vb.width + slack || b.y + b.height > vb.y + vb.height + slack) {
          outside.push({ text: t.textContent, box: [b.x, b.y, b.width, b.height].map(n => +n.toFixed(1)), viewBox: [vb.x, vb.y, vb.width, vb.height].map(n => +n.toFixed(1)) });
        }
      }
    }
    // A url(#id) that resolves to nothing paints nothing. The id has to be in
    // this document: an inline SVG cannot reach a definition in another file,
    // and an SVG loaded by <img> cannot be measured here at all.
    const seen = new Set();
    for (const el of document.querySelectorAll('svg, svg *')) {
      for (const attr of el.attributes) {
        const m = /url\\(#([^)]+)\\)/.exec(attr.value);
        if (!m || seen.has(m[1])) continue;
        seen.add(m[1]);
        if (!document.getElementById(m[1])) dangling.push({ id: m[1], attr: attr.name, tag: el.tagName.toLowerCase() });
      }
    }
    return { small, outside, dangling, texts: document.querySelectorAll('svg text').length, refs: seen.size };
  })()`,
  returnByValue: true,
});

const shot = await S('Page.captureScreenshot', { format: 'png' });
fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
fs.writeFileSync(path.resolve(out), Buffer.from(shot.data, 'base64'));

const errors = events.filter((e) => e.method === 'Runtime.exceptionThrown');
console.log(`wrote ${out} (${width}x${height} @${scale}x)`);
console.log(`fonts loaded: ${[...new Set(fonts.result.value.loaded)].join(', ') || 'none'}`);
if (fonts.result.value.missing.length) console.log(`FONTS FAILED: ${fonts.result.value.missing.join(', ')}`);
if (errors.length) console.log(`PAGE ERRORS: ${errors.map((e) => e.params.exceptionDetails.text).join(' | ')}`);

const g = gate.result.value;
console.log(`lettering: ${g.texts} text elements checked; ${g.refs} url(#id) reference(s) checked`);
if (g.small.length) console.log(`GATE lettering-under-13px: ${g.small.length} violation(s) — ${g.small.map((s) => `"${s.text}" at ${s.px}px`).join('; ')}`);
if (g.outside.length) console.log(`GATE lettering-outside-plate: ${g.outside.length} violation(s) — ${g.outside.map((s) => `"${s.text}" box ${s.box} vs viewBox ${s.viewBox}`).join('; ')}`);
if (g.dangling.length) console.log(`GATE undefined-reference: ${g.dangling.length} violation(s) — ${g.dangling.map((d) => `${d.tag}[${d.attr}] -> #${d.id}`).join('; ')}`);

ws.close();
chrome.kill();
server.close();
try {
  fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
} catch { /* a leftover profile directory is not a failure */ }
process.exit(g.small.length || g.outside.length || g.dangling.length ? 1 : 0);
