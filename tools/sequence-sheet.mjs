#!/usr/bin/env node
/**
 * Write and photograph a step sequence, frame by frame.
 *
 *   node tools/sequence-sheet.mjs [name]
 *
 * The same rule as every other sheet: a movement nobody has looked at is a
 * movement that is wrong. This writes shots/figures/sequence.html and shoots it.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { stepSequence, SEQUENCE_NAMES } from '../src/figures/sequence.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = path.join(ROOT, 'shots', 'figures');
fs.mkdirSync(dir, { recursive: true });

const name = process.argv[2] || SEQUENCE_NAMES[0];
const seq = stepSequence(name);

const cell = (svg, i) => `
  <section class="cell">
    <h2>frame ${i + 1}</h2>
    <div class="plate">${svg}</div>
  </section>`;

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Step sequence — Jackie</title>
<style>
@font-face { font-family: "Jost"; src: url("/assets/fonts/jost.woff2") format("woff2"); font-weight: 400 700; }
:root { --paper:#fbfaf7; --ink:#10182b; --muted:#5a6072; --rule:#10182b; }
* { box-sizing: border-box; }
body { margin:0; background:var(--paper); color:var(--ink); font-family:Jost, sans-serif; font-size:18px; line-height:1.4; }
header { padding:32px 40px 24px; border-bottom:2px solid var(--rule); }
h1 { font-size:42px; line-height:1.05; margin:0 0 8px; font-weight:700; }
header p { margin:0; max-width:62ch; color:var(--muted); }
main { display:grid; grid-template-columns:repeat(${seq.count}, minmax(0,1fr)); }
.cell { padding:24px 24px 28px; border-right:2px solid var(--rule); display:flex; flex-direction:column; }
.cell:last-child { border-right:0; }
h2 { font-size:28px; margin:0 0 4px; font-weight:700; }
.plate { flex:1; display:flex; align-items:flex-end; justify-content:center; padding:8px 0 12px; }
.plate svg { display:block; height:460px; width:auto; }
</style>
</head>
<body>
<header>
  <h1>Sequence: ${name}</h1>
  <p>${seq.count} frames, one shared viewBox (${seq.W.toFixed(1)} × ${seq.H.toFixed(1)} cm), one floor rule. Drawn by the same rig as
  every other plate; nothing here plays on its own.</p>
</header>
<main>
${seq.frames.map(cell).join('\n')}
</main>
</body></html>`;

const file = path.join(dir, 'sequence.html');
fs.writeFileSync(file, html);
console.log(`wrote ${path.relative(ROOT, file)}`);

const r = spawnSync(process.execPath, [path.join(ROOT, 'tools', 'figure-shot.mjs'), file, path.join(dir, 'sequence.png'), '1440', '760', '2'], { stdio: 'inherit' });
process.exit(r.status ?? 1);
