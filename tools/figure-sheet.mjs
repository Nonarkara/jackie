#!/usr/bin/env node
/**
 * Write and photograph the FIGURE-STYLE §8 test sheet.
 *
 *   node tools/figure-sheet.mjs            write shots/figures/test-sheet.html + .png
 *
 * The sheet is the gate: no plate is drawn in bulk until it is approved, so
 * this tool exists to put the sheet in front of a person, not to draw plates.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { testSheet } from '../src/figures/sheet.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = path.join(ROOT, 'shots', 'figures');
fs.mkdirSync(dir, { recursive: true });
const html = path.join(dir, 'test-sheet.html');
fs.writeFileSync(html, testSheet());
console.log(`wrote ${path.relative(ROOT, html)}`);

const r = spawnSync(process.execPath, [path.join(ROOT, 'tools', 'figure-shot.mjs'), html, path.join(dir, 'test-sheet.png'), '1440', '1180', '2'], { stdio: 'inherit' });
process.exit(r.status ?? 1);
