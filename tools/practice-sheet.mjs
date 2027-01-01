#!/usr/bin/env node
/**
 * Write and photograph the three rehearsal plates.
 *
 *   node tools/practice-sheet.mjs
 *
 * Same rule as the test sheet: a plate that has never been looked at is a
 * plate that is wrong. This writes shots/figures/practice.html and shoots it.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { practiceScene, PRACTICE_PANELS } from '../src/figures/practice.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = path.join(ROOT, 'shots', 'figures');
fs.mkdirSync(dir, { recursive: true });

const NOTES = {
  exit: 'run/choose-exit — a woman walks toward an open doorway. One door edge, one teal line along the floor.',
  help: 'run/crowd-help — a woman speaks to a shop worker across a counter. The helper is drawn from the same body as the other person, on purpose: appearance never marks danger (FIGURE-STYLE §4).',
  call: 'after/emergency-call — a woman speaks on a phone beside a building entrance. The phone is ink, not a colour.',
};

const cell = (panel) => `
  <section class="cell">
    <h2>${panel}</h2>
    <div class="plate">${practiceScene(panel, NOTES[panel])}</div>
    <p class="note">${NOTES[panel]}</p>
  </section>`;

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Practice plates — Jackie</title>
<style>
@font-face { font-family: "Jost"; src: url("/assets/fonts/jost.woff2") format("woff2"); font-weight: 400 700; }
:root { --paper:#fbfaf7; --ink:#10182b; --muted:#5a6072; --rule:#10182b; }
* { box-sizing: border-box; }
body { margin:0; background:var(--paper); color:var(--ink); font-family:Jost, sans-serif; font-size:18px; line-height:1.4; }
header { padding:32px 40px 24px; border-bottom:2px solid var(--rule); }
h1 { font-size:42px; line-height:1.05; margin:0 0 8px; font-weight:700; }
header p { margin:0; max-width:62ch; color:var(--muted); }
main { display:grid; grid-template-columns:repeat(3, minmax(0,1fr)); }
.cell { padding:24px 32px 28px; border-right:2px solid var(--rule); display:flex; flex-direction:column; }
.cell:last-child { border-right:0; }
h2 { font-size:28px; margin:0 0 4px; font-weight:700; }
.plate { flex:1; display:flex; align-items:flex-end; justify-content:flex-start; padding:8px 0 12px; }
.plate svg { display:block; height:420px; width:auto; }
.note { margin:0; font-size:13px; color:var(--muted); max-width:52ch; }
</style>
</head>
<body>
<header>
  <h1>Practice plates</h1>
  <p>Drawn by the same rig as every other plate, at one scale, in one frame. No lettering: these are scenes, and the
  sentence the reader rehearses is on the card.</p>
</header>
<main>
${PRACTICE_PANELS.map(cell).join('\n')}
</main>
</body></html>`;

const file = path.join(dir, 'practice.html');
fs.writeFileSync(file, html);
console.log(`wrote ${path.relative(ROOT, file)}`);

const r = spawnSync(process.execPath, [path.join(ROOT, 'tools', 'figure-shot.mjs'), file, path.join(dir, 'practice.png'), '1440', '760', '2'], { stdio: 'inherit' });
process.exit(r.status ?? 1);
