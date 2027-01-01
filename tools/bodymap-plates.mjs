#!/usr/bin/env node
/**
 * Draw the body map and look at it.
 *
 *   node tools/bodymap-plates.mjs                  every plate, in English
 *   node tools/bodymap-plates.mjs --lang th        ... in another language
 *   node tools/bodymap-plates.mjs --card throat    one card, in all five languages
 *   node tools/bodymap-plates.mjs --no-shoot       write the sheet, do not photograph it
 *
 * Nothing here writes into the site. build.mjs draws the plates it needs from
 * the same module, so a plate on a card and a plate on this sheet cannot drift.
 *
 * Gates. Each of them has been seen to fail before it was trusted:
 *   - every source key resolves in research/, every landmark exists, every
 *     language is present, no target is drawn twice      (validateBodyMap)
 *   - no plate comes out wider than the column it must fit (PLATE_PX)
 *   - no lettering under 13 px, none outside its plate   (tools/figure-shot.mjs)
 */

import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { researchKeys, cardSlugs, loadBodyMap, validateBodyMap, plateFor, PLATE_PX, LANGS } from '../src/figures/plates.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const value = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null);

const { keys, crossListed } = researchKeys(ROOT);
const slugs = cardSlugs(ROOT);
const data = loadBodyMap(ROOT);
const errors = validateBodyMap(data, { keys, slugs });
if (errors.length) {
  console.error(`bodymap.json is not drawable — ${errors.length} problem(s):`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}

const card = value('--card');
const lang = value('--lang') || 'en';
if (!LANGS.includes(lang)) {
  console.error(`--lang must be one of ${LANGS.join(', ')}`);
  process.exit(2);
}
const targets = card ? data.targets.filter((t) => t.card === card) : data.targets;
if (!targets.length) {
  console.error(`no target with card "${card}"`);
  process.exit(2);
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** every plate this run draws, and the width it came out at */
const plates = [];
for (const t of targets) {
  for (const l of card ? LANGS : [lang]) {
    const p = plateFor(data, t, l);
    plates.push({ t, lang: l, ...p });
  }
}

const tooWide = plates.filter((p) => !(p.px <= PLATE_PX + 0.5));
if (tooWide.length) {
  console.error(`GATE plate-wider-than-column: ${tooWide.length} plate(s) came out wider than ${PLATE_PX} px`);
  for (const p of tooWide) console.error(`  - ${p.t.card}.${p.lang}: ${p.px} px`);
  process.exit(1);
}

const cols = card ? 5 : 4;
const width = cols * PLATE_PX + (cols - 1) * 24 + 96;
const cells = plates
  .map(
    (p) => `
  <section class="cell">
    <h2>${esc(p.t.card)}<span class="lang">${p.lang}</span></h2>
    <div class="plate">${p.svg}</div>
    <p class="note">${esc(p.t.landmark)} · view ${p.t.view}° · ${p.t.box.w}×${p.t.box.h} cm · ${p.px} px<br>${esc(p.t.sources.join(', '))}</p>
  </section>`,
  )
  .join('');

const html = `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<title>Body map — ${card ? esc(card) : 'every plate'} — Jackie</title>
<style>
@font-face { font-family: "Jost"; src: url("/assets/fonts/jost.woff2") format("woff2"); font-weight: 400 700; }
@font-face { font-family: "Prompt"; src: url("/assets/fonts/prompt-400.woff2") format("woff2"); font-weight: 400; }
@font-face { font-family: "Prompt"; src: url("/assets/fonts/prompt-700.woff2") format("woff2"); font-weight: 700; }
@font-face { font-family: "Noto Sans SC"; src: url("/assets/fonts/notosanssc.woff2") format("woff2"); font-weight: 400 700; }
@font-face { font-family: "Noto Sans JP"; src: url("/assets/fonts/notosansjp.woff2") format("woff2"); font-weight: 400 700; }
@font-face { font-family: "Noto Sans KR"; src: url("/assets/fonts/notosanskr.woff2") format("woff2"); font-weight: 400 700; }
:root { --paper:#fbfaf7; --ink:#10182b; --muted:#5a6072; --rule:#10182b; }
* { box-sizing: border-box; }
body { margin:0; background:var(--paper); color:var(--ink); font-family:Jost, Prompt, "Noto Sans SC", "Noto Sans JP", "Noto Sans KR", sans-serif; font-size:18px; line-height:1.4; }
header { padding:32px 48px 24px; border-bottom:2px solid var(--rule); }
h1 { font-size:42px; line-height:1.05; margin:0 0 8px; font-weight:700; }
header p { margin:0; max-width:70ch; color:var(--muted); }
main { display:grid; grid-template-columns:repeat(${cols}, ${PLATE_PX}px); gap:24px; padding:32px 48px 48px; }
.cell { display:flex; flex-direction:column; }
h2 { font-size:13px; margin:0 0 8px; font-weight:700; display:flex; justify-content:space-between; text-transform:uppercase; letter-spacing:0.04em; }
h2 .lang { color:var(--muted); }
.plate svg { display:block; }
.note { margin:8px 0 0; font-size:13px; color:var(--muted); }
</style>
</head>
<body>
<header>
  <h1>Body map — ${card ? esc(card) : 'every plate'}</h1>
  <p>${plates.length} plate${plates.length === 1 ? '' : 's'}, each drawn at ${PLATE_PX} px with its lettering at 13 px, from content/bodymap.json.
  Every source key below resolves in research/. One target per plate; the body is drawn, the wound is not.</p>
</header>
<main>${cells}</main>
</body>
</html>`;

const name = card ? `bodymap-${card}` : `bodymap-${lang}`;
const outDir = path.join(ROOT, 'shots', 'figures');
fs.mkdirSync(outDir, { recursive: true });
const htmlPath = path.join(outDir, `${name}.html`);
fs.writeFileSync(htmlPath, html);

console.log(`wrote ${path.relative(ROOT, htmlPath)} — ${plates.length} plate(s), ${keys.size} citation keys in research/`);
if (crossListed.length) console.log(`  ${crossListed.length} key(s) are cross-listed in two files and agree on their DOI: ${crossListed.map((c) => c.key).join(', ')}`);
for (const p of plates) {
  console.log(`  ${p.t.card.padEnd(14)} ${p.lang}  ${String(p.px).padStart(6)} px  ${p.lines.join(' / ')}`);
}

if (flag('--no-shoot')) process.exit(0);

const png = path.join(outDir, `${name}.png`);
const height = card ? 900 : 1900;
const code = await new Promise((resolve) => {
  const child = spawn(process.execPath, [path.join(ROOT, 'tools', 'figure-shot.mjs'), htmlPath, png, String(width), String(height), '2'], {
    stdio: 'inherit',
  });
  child.on('exit', resolve);
});
process.exit(code ?? 1);
