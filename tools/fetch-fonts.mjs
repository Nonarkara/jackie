#!/usr/bin/env node
/**
 * Download the source fonts once, into assets/fonts-src/ (git-ignored).
 *
 * All five are SIL Open Font License faces from the google/fonts repository.
 * They are downloaded whole and then subset to the characters this site
 * actually uses, so the shipped site carries a few hundred kilobytes rather
 * than forty megabytes.
 *
 *   node tools/fetch-fonts.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'assets', 'fonts-src');

const FONTS = [
  { file: 'Jost[wght].ttf', url: 'https://github.com/google/fonts/raw/main/ofl/jost/Jost%5Bwght%5D.ttf' },
  { file: 'Prompt-Regular.ttf', url: 'https://github.com/google/fonts/raw/main/ofl/prompt/Prompt-Regular.ttf' },
  { file: 'Prompt-Bold.ttf', url: 'https://github.com/google/fonts/raw/main/ofl/prompt/Prompt-Bold.ttf' },
  { file: 'NotoSansSC[wght].ttf', url: 'https://github.com/google/fonts/raw/main/ofl/notosanssc/NotoSansSC%5Bwght%5D.ttf' },
  { file: 'NotoSansJP[wght].ttf', url: 'https://github.com/google/fonts/raw/main/ofl/notosansjp/NotoSansJP%5Bwght%5D.ttf' },
  { file: 'NotoSansKR[wght].ttf', url: 'https://github.com/google/fonts/raw/main/ofl/notosanskr/NotoSansKR%5Bwght%5D.ttf' },
];

fs.mkdirSync(OUT, { recursive: true });

for (const f of FONTS) {
  const dest = path.join(OUT, f.file);
  if (fs.existsSync(dest) && fs.statSync(dest).size > 10000) {
    console.log(`have  ${f.file}`);
    continue;
  }
  process.stdout.write(`fetch ${f.file} … `);
  const res = await fetch(f.url, { redirect: 'follow' });
  if (!res.ok) {
    console.log(`FAILED ${res.status}`);
    process.exitCode = 1;
    continue;
  }
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(dest, buf);
  console.log(`${(buf.length / 1024 / 1024).toFixed(1)} MB`);
}
