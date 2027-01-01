#!/usr/bin/env node
/**
 * Jackie — static site generator.
 *
 * Zero dependencies on purpose: a manual that must still build in ten years
 * should not depend on a package tree that rots in ten months.
 *
 *   node build.mjs            build dist/
 *   node build.mjs --check    build, then fail on any broken internal link
 *
 * Inputs
 *   content/outline.json              every card in the book, titled in 5 languages
 *   content/site.json                 interface strings + emergency numbers
 *   content/cards/<tab>/<slug>.<lang>.card   written cards
 *   content/panic.<lang>.card         the panic surface
 *   content/pages/<name>.<lang>.md    long-form pages (about, method)
 *   research/*.md                     verified bibliographies
 *
 * Output
 *   dist/<lang>/...                   one real page per card, per language
 */

import assert from 'node:assert/strict';
import { gameLobby } from './tools/game-lobby.mjs';
import { localizeShopPilot } from './tools/build-shop-pilot.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadBodyMap, validateBodyMap, plateFor, researchKeys, cardSlugs, PLATE_PX } from './src/figures/plates.mjs';
import { stepSequence } from './src/figures/sequence.mjs';
import { mechanicsPlate, MECHANICS_PLATES } from './src/figures/mechanics.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.join(ROOT, 'dist');
const CONTENT = path.join(ROOT, 'content');
const PREVIEW = path.join(CONTENT, 'preview');
const ORIGIN = 'https://jackie.nonarkara.org';
const RESEARCH = path.join(ROOT, 'research');
const SRC = path.join(ROOT, 'src');
const CHECK = process.argv.includes('--check');

/* ------------------------------------------------------------------ utils */

const read = (p) => fs.readFileSync(p, 'utf8');
const exists = (p) => fs.existsSync(p);
const ensureDir = (d) => fs.mkdirSync(d, { recursive: true });
const writeFile = (p, s) => {
  ensureDir(path.dirname(p));
  fs.writeFileSync(p, s);
};
const esc = (s = '') =>
  String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
const t = (obj, lang) => (obj && (obj[lang] ?? obj.en)) || '';

/* --------------------------------------------------------------- markdown */

/** A deliberately small Markdown subset. Anything it cannot express, the
 *  author writes as HTML. Silently dropping syntax would be a lie. */
function md(src, ctx = {}) {
  const cites = ctx.cites || [];
  const cite = (key) => {
    if (!cites.includes(key)) cites.push(key);
    const n = cites.indexOf(key) + 1;
    const counts = ctx.citationCounts ??= new Map();
    const occurrence = (counts.get(key) ?? 0) + 1;
    counts.set(key, occurrence);
    return `<sup class="cite"><a class="cite-link" href="${ctx.sourcesHref || ''}#${esc(key)}" id="cite-${esc(key)}-${occurrence}">${n}</a></sup>`;
  };

  const inline = (s) => {
    let out = esc(s);
    out = out.replace(/\[@([a-z0-9][a-z0-9-]*)\]/gi, (_, k) => cite(k));
    out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    out = out.replace(/(^|[^*])\*([^*]+)\*/g, '$1<em>$2</em>');
    out = out.replace(/`([^`]+)`/g, '<code>$1</code>');
    out = out.replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2">$1</a>');
    return out;
  };

  const lines = String(src).split('\n');
  const out = [];
  let i = 0;

  const isTableSep = (l) => /^\s*\|?[\s:|-]+\|[\s:|-]*$/.test(l) && l.includes('-');

  while (i < lines.length) {
    const line = lines[i];

    if (!line.trim()) { i++; continue; }

    // raw HTML block: a line starting with < at column 0 passes through
    if (/^<(div|section|figure|table|p|ul|ol|aside)\b/.test(line)) {
      const buf = [];
      while (i < lines.length && lines[i].trim()) buf.push(lines[i++]);
      out.push(buf.join('\n'));
      continue;
    }

    const h = line.match(/^(#{1,4})\s+(.*)$/);
    if (h) {
      const level = Math.min(h[1].length + 1, 4);
      out.push(`<h${level}>${inline(h[2])}</h${level}>`);
      i++;
      continue;
    }

    if (/^\s*>\s?/.test(line)) {
      const buf = [];
      while (i < lines.length && /^\s*>\s?/.test(lines[i])) buf.push(lines[i++].replace(/^\s*>\s?/, ''));
      out.push(`<blockquote>${md(buf.join('\n'), ctx)}</blockquote>`);
      continue;
    }

    if (/^\s*[-*]\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*[-*]\s+/, ''));
      out.push(`<ul>${items.map((x) => `<li>${inline(x)}</li>`).join('')}</ul>`);
      continue;
    }

    if (/^\s*\d+\.\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*\d+\.\s+/, ''));
      out.push(`<ol>${items.map((x) => `<li>${inline(x)}</li>`).join('')}</ol>`);
      continue;
    }

    if (line.includes('|') && i + 1 < lines.length && isTableSep(lines[i + 1])) {
      const cells = (l) => l.replace(/^\s*\|/, '').replace(/\|\s*$/, '').split('|').map((c) => c.trim());
      const head = cells(lines[i]);
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].includes('|') && lines[i].trim()) rows.push(cells(lines[i++]));
      out.push(
        `<table><thead><tr>${head.map((c) => `<th>${inline(c)}</th>`).join('')}</tr></thead>` +
        `<tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`
      );
      continue;
    }

    const buf = [];
    while (i < lines.length && lines[i].trim() && !/^(#{1,4}\s|\s*[-*]\s|\s*\d+\.\s|\s*>)/.test(lines[i])) buf.push(lines[i++]);
    out.push(`<p>${inline(buf.join(' '))}</p>`);
  }

  return out.join('\n');
}

/* ------------------------------------------------------------------ cards */

/** Card format:
 *    %%front   title / say / run / do: (list) / figure / figure_caption
 *    %%back    markdown
 *    %%sources list of bibliography keys
 *
 *  A movement is not written in the card. build.mjs names the card and which of
 *  its steps the frames draw (STEP_SEQUENCES), and the caption is that step.
 */
function parseCard(text) {
  const sections = {};
  let name = null;
  let buf = [];
  for (const line of String(text).split('\n')) {
    const m = line.match(/^%%(\w+)\s*$/);
    if (m) {
      if (name) sections[name] = buf.join('\n');
      name = m[1];
      buf = [];
    } else if (name) buf.push(line);
  }
  if (name) sections[name] = buf.join('\n');

  const front = {};
  if (sections.front) {
    let key = null;
    let list = null;
    for (const line of sections.front.split('\n')) {
      const listItem = line.match(/^\s*-\s+(.*)$/);
      const kv = line.match(/^(\w+):\s*(.*)$/);
      if (listItem && list) { list.push(listItem[1].trim()); continue; }
      if (kv) {
        key = kv[1];
        const val = kv[2].trim();
        if (key === 'do' || key === 'practice_frames') { list = []; front[key] = list; if (val) list.push(val); }
        else { front[key] = val; list = null; }
        continue;
      }
      if (line.trim() && list) list.push(line.trim());
    }
  }

  return {
    front,
    back: sections.back || '',
    sources: (sections.sources || '')
      .split('\n')
      .map((l) => l.replace(/^\s*-\s*/, '').trim())
      .filter(Boolean),
  };
}

/* ------------------------------------------------------------ bibliography */

const DOMAIN_LABELS = {
  'public-places': { en: 'Public places', th: 'ที่สาธารณะ', zh: '公共场所', ja: '公共の場所', ko: '공공장소' },
  threat: { en: 'Threat and violence', th: 'ภัยคุกคามและความรุนแรง', zh: '威胁与暴力', ja: '脅威と暴力', ko: '위협과 폭력' },
  programs: { en: 'Does training work', th: 'การฝึกได้ผลหรือไม่', zh: '训练是否有效', ja: '訓練は効くか', ko: '훈련이 효과가 있는가' },
  anatomy: { en: 'Anatomy and injury', th: 'กายวิภาคและการบาดเจ็บ', zh: '解剖与损伤', ja: '解剖と損傷', ko: '해부학과 손상' },
  escape: { en: 'Escape and stress', th: 'การหนีและความเครียด', zh: '脱身与压力', ja: '逃走とストレス', ko: '도망과 스트레스' },
  jungle: { en: 'Jungle survival', th: 'การอยู่รอดในป่า', zh: '丛林生存', ja: 'ジャングルサバイバル', ko: '정글 생존' },
  firstaid: { en: 'First aid', th: 'ปฐมพยาบาล', zh: '急救', ja: '応急手当', ko: '응급처치' },
  law: { en: 'Law', th: 'กฎหมาย', zh: '法律', ja: '法', ko: '법' },
  anthropometry: { en: 'Body size and drawing', th: 'ขนาดร่างกายและการวาด', zh: '体型与绘图', ja: '体格と作画', ko: '체격과 그림' },
  offenders: { en: 'Who commits violence', th: 'ใครก่อความรุนแรง', zh: '谁在施暴', ja: '誰が暴力をふるうか', ko: '누가 폭력을 저지르는가' },
  'emergency-numbers': { en: 'Emergency numbers', th: 'เบอร์ฉุกเฉิน', zh: '紧急电话', ja: '緊急電話', ko: '긴급 전화' },
  women: { en: 'Women', th: 'ผู้หญิง', zh: '女性', ja: '女性', ko: '여성' },
  visual: { en: 'Illustration and animation', th: 'ภาพประกอบและแอนิเมชัน', zh: '插图与动画', ja: 'イラストとアニメーション', ko: '삽화와 애니메이션' },
  // The mechanics research index is the evidence under the mechanics page, so
  // it carries that page's own tab label: one thing, one name.
  mechanics: { en: 'Mechanics', th: 'กลไก', zh: '力学', ja: '仕組み', ko: '역학' },
  selection: { en: 'Who gets chosen', th: 'ใครถูกเลือก', zh: '谁会被选中', ja: '選ばれやすいのは誰か', ko: '누가 선택되는가' },
  'selfdefence-manuals': { en: 'Self-defence manuals', th: 'คู่มือป้องกันตัวเอง', zh: '自卫手册', ja: '護身術の教本', ko: '자기방어 교본' },
};

function parseBibliography() {
  const entries = [];
  if (!exists(RESEARCH)) return entries;
  for (const file of fs.readdirSync(RESEARCH).filter((f) => f.endsWith('.md')).sort()) {
    const domain = file.replace(/\.md$/, '');
    const text = read(path.join(RESEARCH, file));
    const verified = text.split(/^##\s+Unverified/m)[0];
    for (const line of verified.split('\n')) {
      const m = line.match(/^-\s+`([^`]+)`\s*\|\s*(.+)$/);
      if (!m) continue;
      const key = m[1];
      let rest = m[2];
      const checked = (rest.match(/—\s*checked:\s*(.*)$/) || [])[1] || '';
      rest = rest.replace(/\s*—\s*checked:.*$/, '');
      const type = (rest.match(/\[type:\s*([^\]]+)\]/) || [])[1] || '';
      const lang = (rest.match(/\[lang:\s*([^\]]+)\]/) || [])[1] || '';
      const url = (rest.match(/(https?:\/\/\S+)/) || [])[1] || '';
      rest = rest.replace(/\s*\[type:[^\]]+\]\s*/g, ' ').replace(/\s*\[lang:[^\]]+\]\s*/g, ' ').trim();
      // The URL is rendered as its own link, so it is taken out of the citation
      // text instead of being printed twice.
      if (url) rest = rest.replace(url, '').replace(/\s{2,}/g, ' ').trim();
      entries.push({ key, cite: rest, type: type.trim(), lang: lang.trim(), url, checked: checked.trim(), domain });
    }
  }
  return entries;
}

/** A citation carries *emphasis* for the work's title. Escape first, then
 *  turn the markers into real emphasis, so a title never shows its asterisks. */
const citeHtml = (text) => supHtml(text).replace(/\*([^*]+)\*/g, '<em>$1</em>');

/** Superscript signs have no glyph in any shipped face: a checked note that
 *  says "p = 7.5 × 10⁻⁸" would fall back to a system font for one character and
 *  the font gate would fail the build. The run is written as a real <sup> over
 *  base characters instead, so the typography survives and every glyph is
 *  drawn by a face the site ships. Only runs carrying a sign are touched —
 *  plain ² and ³ already render. */
const SUPERSCRIPT = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁻': '-', '⁺': '+' };
const supHtml = (text) =>
  esc(text).replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]*[⁻⁺][⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺]*/g, (run) => `<sup>${[...run].map((c) => SUPERSCRIPT[c] ?? c).join('')}</sup>`);

/* ------------------------------------------------------------------ shell */

const langSwitch = (langs, current, hrefFor) =>
  `<nav class="langs" aria-label="${esc(string(current, 'languageLabel'))}">${langs
    .map((l) =>
      l.id === current
        ? `<span class="lang is-current" lang="${l.id}" aria-current="true">${esc(l.native)}</span>`
        : `<a class="lang" lang="${l.id}" href="${hrefFor(l)}" hreflang="${l.id}">${esc(l.native)}</a>`
    )
    .join('')}</nav>`;

// A tab is a filter, not a place. The home page already lists every tab and
// every card, so a contents page for one or two cards only repeated it and left
// a third of a desktop screen empty. The rail therefore opens the tab's first
// card, and the strip walks the whole book from there.
const tabsNav = (tabs, lang, active) =>
  `<nav class="tabs" aria-label="${esc(string(lang, 'tabsHeading'))}" style="--tab-count: ${tabs.length}">${tabs
    .map((tab) => {
      const cls = tab.id === active ? 'tab is-active' : 'tab';
      const inner = `<span class="tab-label">${esc(t(tab.label, lang))}</span>`;
      return tab.id === active
        ? `<span class="${cls}" aria-current="page">${inner}</span>`
        : `<a class="${cls}" href="${cardHref(lang, cardIndex(tab.id)[0])}">${inner}</a>`;
    })
    .join('')}</nav>`;

function shell({ lang, langs, title, description, body, activeTab = '', canonical, hreflangs = [], bodyClass = '', tabs = [], panic = false, afterFoot = '', langHref = (l) => `/${l.id}/` }) {
  // On a phone the identity band has no room for five 44px language targets,
  // so the switch is repeated at the foot. Same links, one source of truth.
  const footLangs = panic ? '' : `<div class="foot-langs">${langSwitch(langs, lang, langHref)}</div>`;
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
${canonical ? `<link rel="canonical" href="${esc(canonical)}">` : ''}
${hreflangs.map((h) => `<link rel="alternate" hreflang="${h.lang}" href="${esc(h.href)}">`).join('\n')}
<link rel="stylesheet" href="/assets/styles.css">
${exists(path.join(SRC, 'fonts.css')) ? '<link rel="stylesheet" href="/assets/fonts.css">' : ''}
${bodyClass === 'is-home' ? '<link rel="stylesheet" href="/assets/lobby.css">' : ''}
<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
</head>
<body class="lang-${lang}${activeTab ? ` tab-${activeTab}` : ''}${bodyClass ? ` ${bodyClass}` : ''}"${panic ? ' data-panic="1"' : ''}>
${body}
${footLangs}
${afterFoot}
<script src="/assets/app.js" defer></script>
${bodyClass === 'is-home' ? '<script src="/assets/lobby.js" defer></script>' : ''}
</body>
</html>
`;
}

/* ------------------------------------------------------------------ build */

const STR = JSON.parse(read(path.join(CONTENT, 'site.json')));
const OUTLINE = JSON.parse(read(path.join(CONTENT, 'outline.json')));
const LANGS = STR.languages;
const DEFAULT = STR.default;
const string = (lang, key) => STR.strings[lang][key] ?? STR.strings[DEFAULT][key];
const rehearsalLabels = JSON.parse(read(path.join(ROOT, 'assets/shop-pilot/copy.json')));
const PRACTICE_PLATES = {
  'spot/pre-attack': 'spot',
  'run/choose-exit': 'exit',
  'run/crowd-help': 'help',
  'after/emergency-call': 'call',
};
/**
 * Which card shows a movement, and which of its steps the movement draws.
 *
 * The caption is the card's own step — the sentence the reader was already
 * given — so a sequence adds a drawing and no claim. The step is named by its
 * position in the card's `do` list rather than repeated here in five languages:
 * a second copy of the sentence is a second copy to drift.
 */
const STEP_SEQUENCES = {
  'spot/pre-attack': { sequence: 'turn', step: 1 },
};
const published = JSON.parse(read(path.join(PREVIEW, 'cards.json')));
const CARDS = published.map((route) => {
  const entry = OUTLINE.cards.find((c) => `${c.tab}/${c.slug}` === route);
  if (!entry) throw new Error(`Unknown preview card: ${route}`);
  return {
    ...entry,
    title: Object.fromEntries(LANGS.map(({ id }) => [id, loadCard(entry.tab, entry.slug, id).front.title])),
  };
});
const TABS = OUTLINE.tabs.filter((tab) => CARDS.some((c) => c.tab === tab.id));
const cardIndex = (tabId) => CARDS.filter((c) => c.tab === tabId);
const cardHref = (lang, c) => `/${lang}/${c.tab}/${c.slug}/`;

/* ---- the body map ----
   Twelve plates drawn from the measured rig, with the evidence under each one.
   Nothing is drawn unless every source key resolves in research/, and the page
   does not build unless the evidence file exists: a map with no evidence under
   it would be a picture of a body with an opinion attached. */
const BODYMAP = loadBodyMap(ROOT);
const BODYMAP_ERRORS = validateBodyMap(BODYMAP, { keys: researchKeys(ROOT).keys, slugs: cardSlugs(ROOT) });
if (BODYMAP_ERRORS.length) throw new Error(`content/bodymap.json is not drawable:\n  - ${BODYMAP_ERRORS.join('\n  - ')}`);
const EVIDENCE_FILE = path.join(CONTENT, 'bodymap-evidence.json');
if (!exists(EVIDENCE_FILE)) throw new Error('content/bodymap-evidence.json is missing — the map cannot build without the evidence under each plate');
const EVIDENCE = JSON.parse(read(EVIDENCE_FILE));

function loadCard(tab, slug, lang) {
  const file = path.join(PREVIEW, 'cards', tab, `${slug}.${lang}.card`);
  const card = parseCard(read(file));
  if (!card.front.title || !card.front.do?.length || !card.back.trim() || !card.sources.length) {
    throw new Error(`Incomplete preview card: ${tab}/${slug}.${lang}`);
  }
  if (PRACTICE_PLATES[`${tab}/${slug}`] &&
      (!card.front.practice || !(card.front.practice_answer || card.front.say))) {
    throw new Error(`Incomplete practice flap: ${tab}/${slug}.${lang}`);
  }
  return card;
}

const sourceKeys = new Set(STR.emergency.countries.flatMap((c) => c.numbers.map((n) => n.source)));
for (const { tab, slug } of CARDS) {
  for (const { id } of LANGS) {
    for (const key of loadCard(tab, slug, id).sources) sourceKeys.add(key);
  }
}
// The map's sources are published too: a plate the reader can see must be
// traceable on the sources page, or the map is an illustration and not evidence.
for (const target of BODYMAP.targets) for (const key of target.sources) sourceKeys.add(key);
const ALL_BIB = parseBibliography();
// A work can belong to two subjects — the same paper is evidence for both
// "escape" and "threat" — so the corpus is a list of (subject, work) pairs and
// the distinct works are fewer than the pairs. The index counts pairs per
// subject; every headline count counts works. Eleven keys are shared today.
const ALL_BY_KEY = new Map();
for (const entry of ALL_BIB) {
  const seen = ALL_BY_KEY.get(entry.key);
  if (seen && seen.domain === entry.domain) throw new Error(`Duplicate bibliography key within ${entry.domain}: ${entry.key}`);
  if (!seen) ALL_BY_KEY.set(entry.key, entry);
}
const UNIQUE_WORKS = ALL_BY_KEY.size;
// The sources page lists works, so a work cited from two subjects is one row
// there. Without the dedupe a later card citing a shared key would either
// throw on the size check or silently drop one of the two subjects.
const BIB = [...new Set(ALL_BIB.filter((entry) => sourceKeys.has(entry.key)).map((entry) => entry.key))]
  .map((key) => ALL_BY_KEY.get(key));
const BIB_BY_KEY = new Map(BIB.map((entry) => [entry.key, entry]));
if (BIB.length !== BIB_BY_KEY.size) throw new Error('Duplicate published bibliography keys');
for (const key of sourceKeys) {
  if (!BIB_BY_KEY.has(key)) throw new Error(`Unknown published source: ${key}`);
}

// The research index is the whole verified corpus, not the slice the published
// cards happen to cite. Owner's ruling: an index per subject, and the corpus
// itself stays in the repository. So a subject appears here even when no card
// cites it yet — that is the point of the surface.
const RESEARCH_DOMAINS = [...new Set(ALL_BIB.map((entry) => entry.domain))]
  .map((domain) => ({
    domain,
    entries: ALL_BIB.filter((entry) => entry.domain === domain),
    cited: new Set(ALL_BIB.filter((entry) => entry.domain === domain && sourceKeys.has(entry.key)).map((entry) => entry.key)).size,
  }))
  .sort((a, b) => b.entries.length - a.entries.length || a.domain.localeCompare(b.domain));

const helpLink = (lang) => `<a class="ident-help" href="/${lang}/panic/">${esc(string(lang, 'backToPanic'))}</a>`;

// Sources and About were reachable only from the home page, so a reader who
// landed on a tab or a prose page had no way to the evidence. The foot repeats
// the home page's two links and leaves out the page it is on. Research is the
// fourth: the corpus behind the manual, which is larger than what the manual
// cites and is the reason the sources page says "cited in this manual".
const pageFoot = (lang, current) => {
  const s = (k) => t(STR.strings, lang)[k] ?? t(STR.strings, 'en')[k];
  const links = [
    ['map', s('mapTitle')],
    // The mechanics section was reachable only from its own language switcher:
    // a reader could not get to it from the manual at all. It is a reading
    // page, so it sits with the map, ahead of the evidence pages.
    ['mechanics', t(MECHANICS.tab, lang)],
    ['sources', s('sourcesTitle')],
    ['research', s('researchTitle')],
    ['about', s('aboutTitle')],
  ].filter(([id]) => id !== current);
  return `<footer class="foot">${links.map(([id, label]) => `<a href="/${lang}/${id}/">${esc(label)}</a>`).join('')}<p class="preview-note">${esc(s('previewNote'))}</p></footer>`;
};

/* ---- source list block shared by card pages ---- */
function sourcesBlock(lang, keys, counts, byKey = BIB_BY_KEY) {
  const list = keys.map((k) => byKey.get(k)).filter(Boolean);
  if (!list.length) return '';
  const s = (k) => t(STR.strings, lang)[k] ?? t(STR.strings, 'en')[k];
  return `<section class="sources" id="sources">
<h2 class="h-sources">${esc(s('sourcesLabel'))}</h2>
<ol class="source-list">
${list
  .map(
    (e) => `<li id="${esc(e.key)}"><span class="src-cite">${citeHtml(e.cite)}</span>${
      e.url ? ` <a class="src-url" href="${esc(e.url)}" rel="noopener">${esc(e.url.replace(/^https?:\/\//, ''))}</a>` : ''
    }${Array.from({ length: counts.get(e.key) ?? 0 }, (_, i) =>
      ` <a class="src-return" href="#cite-${esc(e.key)}-${i + 1}">${esc(s('backToCitation'))}${counts.get(e.key) > 1 ? ` ${i + 1}` : ''}</a>`
    ).join('')}<span class="src-checked">${esc(s('checkedLabel'))}: ${supHtml(e.checked)}</span></li>`
  )
  .join('\n')}
</ol>
</section>`;
}

/* ---- the action side of a card: say, do, run. Shared by the card page and
   the tab contents, so the contents show the same front the card does. ---- */
/* `practice` is the rehearsal flap. It is emitted inside the steps, because a
   collapsed disclosure is a handle and a compartment of its own around a 134px
   handle is a box four and a half times its content. A card with no steps still
   gets a compartment to hold it. */
const frontHtml = (front, s, practice = '') => `${front.say ? `<p class="say"><span class="label">${esc(s('say'))}</span><span class="say-line">${esc(front.say)}</span></p>` : ''}
    ${
      front.do && front.do.length
        ? `<div class="do"><span class="label">${esc(s('do'))}</span><ol class="do-list">${front.do
            .map((d) => `<li>${esc(d)}</li>`)
            .join('')}</ol>${practice}</div>`
        : practice
          ? `<div class="do">${practice}</div>`
          : ''
    }
    ${front.run ? `<p class="run"><span class="label">${esc(s('run'))}</span><span class="run-line">${esc(front.run)}</span></p>` : ''}`;

function practiceFlap(front, panel, lang, s) {
  const labels = rehearsalLabels[lang];
  const captions = panel === 'exit' ? [labels.door, labels.step, labels.listen] : front.practice_frames;
  if (!Array.isArray(captions) || captions.length !== 3) throw new Error(`Missing rehearsal frames: ${panel}.${lang}`);
  const images = captions.map((_, i) => `/assets/rehearsals/${panel}-${i + 1}.webp`);
  return `<details class="practice" id="practice" data-rehearsal="${panel}">
  <summary>${esc(s('practiceLabel'))}</summary>
  <div class="rehearsal-frames" id="rehearsal-start" aria-live="off">
    ${images.map((src, i) => `<figure class="rehearsal-frame">
      <img src="${src}" width="390" height="242" loading="lazy" alt="${i + 1} / 3. ${esc(captions[i])}">
      <figcaption aria-hidden="true"><span>${i + 1} / 3</span> ${esc(captions[i])}</figcaption>
    </figure>`).join('')}
  </div>
  <div class="rehearsal-controls" hidden>
    <button type="button" data-frame-prev>${esc(labels.previous)}</button>
    <button type="button" data-frame-play data-pause="${esc(labels.pause)}">${esc(labels.play)}</button>
    <button type="button" data-frame-next>${esc(labels.next)}</button>
  </div>
  <p class="practice-prompt">${esc(front.practice)}</p>
  <details class="practice-answer">
    <summary>${esc(s('practiceReveal'))}</summary>
    <p>${esc(front.practice_answer || front.say)}</p>
    <a class="practice-prep" href="/${lang}/prepare/">${esc(s('prepTitle'))}</a>
  </details>
  <div class="mission-finish" hidden>
    <button type="button" data-finish>${esc(s('finishRehearsal'))}</button>
    <span role="status" data-finished hidden>${esc(s('rehearsalComplete'))}</span>
    <a href="/${lang}/" hidden>${esc(s('chooseMission'))} →</a>
  </div>
</details>`;
}

/* ---- one card spread ---- */

/**
 * A card's figure.
 *
 * `figure:` names a body-map target — one of the twelve plates the map page
 * draws, from the same data — and the build inlines the drawing.
 *
 * It used to name a file under assets/figures/ and render an <img>. An SVG
 * loaded that way is a sealed document: it cannot reach the page's Jost, so its
 * lettering fell back to whatever face the device had, and neither the glyph
 * subsetter nor the lettering gate could see it, because both read the page's
 * own markup. A plate no gate can read is a plate nobody is watching.
 *
 * A raster is refused rather than inlined. Every figure in this manual is drawn
 * from the measured rig, so it can be traced to a proportion and to a rule in
 * docs/FIGURE-STYLE.md; a picture nobody can re-derive cannot.
 */
function cardFigure(front, lang, id) {
  if (!front.figure) return '';
  const target = BODYMAP.targets.find((t) => t.card === front.figure);
  if (!target) {
    const known = BODYMAP.targets.map((t) => t.card).join(', ');
    throw new Error(`${id}: figure "${front.figure}" is not a plate the rig can draw. A card's figure names a body-map target (${known}); a file under assets/figures/ is not a figure this manual ships.`);
  }
  if (front.figure_alt) {
    throw new Error(`${id}: figure_alt is not read. The plate carries its own accessible name, drawn from the target's name and gloss — remove the field rather than leave a description nothing renders.`);
  }
  const plate = plateFor(BODYMAP, target, lang);
  // The same gate the map page applies: a plate wider than the narrowest card
  // column would shrink its own lettering under 13 px on the smallest phone.
  if (!(plate.px <= PLATE_PX + 0.5)) {
    throw new Error(`${id}: the plate came out ${plate.px} px wide and a card column holds ${PLATE_PX}`);
  }
  return `<figure class="plate">${plate.svg}${
    front.figure_caption ? `<figcaption>${esc(front.figure_caption)}</figcaption>` : ''
  }</figure>`;
}

/**
 * A card's movement, as frames.
 *
 * Without the script the frames are a strip: the whole turn at a glance, one
 * panel per frame. With it, one frame at a time and three controls. Nothing
 * plays by itself — a movement that starts on its own is a movement a
 * frightened reader did not ask for, and WCAG 2.2.2 says the same to everyone
 * else. Under `prefers-reduced-motion` the Play button is not shown at all and
 * the reader steps by hand.
 *
 * The stage carries the accessible name and the frames are hidden from the
 * assistive tree, so a screen reader hears the step once, as one picture.
 */
function stepsFigure(front, lang, route, s) {
  const spec = STEP_SEQUENCES[route];
  if (!spec) return '';
  if (front.figure) {
    throw new Error(`${route}.${lang}: a card carries one drawing. It already has a plate (figure: "${front.figure}") and a sequence (${spec.sequence}) — two drawings on one card is two things for the reader to look at.`);
  }
  const caption = front.do?.[spec.step];
  if (!caption) {
    throw new Error(`${route}.${lang}: the ${spec.sequence} sequence draws step ${spec.step + 1} of the card's do list, and the card has ${front.do?.length ?? 0}`);
  }
  const seq = stepSequence(spec.sequence);
  return `<figure class="steps" data-steps data-count="${esc(s('stepsCount'))}" data-play="${esc(s('stepsPlay'))}" data-pause="${esc(s('stepsPause'))}">
  <div class="steps-stage" role="img" aria-label="${esc(caption)}">${seq.frames.join('')}</div>
  <p class="steps-cap"><span class="steps-count" aria-live="polite"></span><span class="steps-text">${esc(caption)}</span></p>
  <div class="steps-controls" hidden>
    <button type="button" class="steps-btn" data-steps-prev>${esc(s('stepsPrev'))}</button>
    <button type="button" class="steps-btn steps-play" data-steps-play>${esc(s('stepsPlay'))}</button>
    <button type="button" class="steps-btn" data-steps-next>${esc(s('stepsNext'))}</button>
  </div>
</figure>`;
}

function cardPage(lang, c) {
  const s = (k) => t(STR.strings, lang)[k] ?? t(STR.strings, 'en')[k];
  const card = loadCard(c.tab, c.slug, lang);
  const title = t(c.title, lang);
  // The strip walks the whole book, not the tab. The count above it says "Card
  // 2 of 4"; a strip that cannot reach card 1 contradicts the number it sits
  // under, and leaves the reader no way back except the tab bar.
  const idx = CARDS.indexOf(c);
  const prev = CARDS[idx - 1];
  const next = CARDS[idx + 1];
  const citationCounts = new Map();
  const notes = md(card.back, { cites: [...card.sources], citationCounts });
  const n = idx + 1;
  const m = CARDS.length;
  const panel = PRACTICE_PLATES[`${c.tab}/${c.slug}`];
  const route = `${c.tab}/${c.slug}`;
  const fig = cardFigure(card.front, lang, `${route}.${lang}`);
  const steps = stepsFigure(card.front, lang, route, s);

  const body = `
<header class="ident">
  <a class="brand" href="/${lang}/">${esc(s('siteName'))}</a>
  <span class="ident-sep" aria-hidden="true">/</span>
  <span class="ident-tab">${esc(t(TABS.find((x) => x.id === c.tab).label, lang))}</span>
  <span class="ident-count">${esc(s('cardOf').replace('{n}', n).replace('{m}', m))}</span>
  ${helpLink(lang)}
  ${langSwitch(LANGS, lang, (l) => cardHref(l.id, c))}
</header>
${tabsNav(TABS, lang, c.tab)}
<main class="spread" id="spread">
  <section class="card${card.front.figure || steps ? '' : ' no-figure'}" id="card" aria-labelledby="card-title">
    <div class="situation">
      <h1 class="card-title" id="card-title" tabindex="-1">${esc(card.front.title || title)}</h1>
      ${card.front.when ? `<p class="card-when">${esc(card.front.when)}</p>` : ''}
    </div>
    ${frontHtml(card.front, s, panel ? practiceFlap(card.front, panel, lang, s) : '')}
    ${fig}
    ${steps}
    <!-- The reader's own notes belong under the action, not under the evidence.
         At the foot of the notes column they sat below every quoted source, so
         writing anything meant scrolling past the whole back of the card; and on
         a phone they were only reachable after flipping. On the front they are
         where the reader already is, and they hold the card column open on a
         tall screen instead of leaving a third of it empty. -->
    <div class="pad" hidden data-notes-unavailable="${esc(s('notesUnavailable'))}" data-clear-unavailable="${esc(s('clearUnavailable'))}">
      <label class="pad-label" for="pad">${esc(s('notesLabel'))}</label>
      <p class="pad-hint">${esc(s('notesHint'))}</p>
      <textarea id="pad" class="pad-area" data-key="${lang}/${c.tab}/${c.slug}" placeholder="${esc(s('notesPlaceholder'))}" rows="6"></textarea>
      <p class="pad-status" role="status"></p>
      <button type="button" class="pad-clear" data-clear>${esc(s('clearNotes'))}</button>
    </div>
  </section>
  <section class="notes" id="notes" aria-labelledby="notes-title">
    <div class="evidence">
      <h2 class="notes-title" id="notes-title" tabindex="-1">${esc(title)}</h2>
      <div class="notes-body">${notes}</div>
    </div>
    ${sourcesBlock(lang, card.sources, citationCounts)}
  </section>
</main>
`;

  // The strip is fixed to the bottom of a phone screen but must come after the
  // language row in the document, or focus jumps from the top of the page to
  // the bottom and back up again.
  //
  // The last card has no Next, and an invisible placeholder in that cell left a
  // reserved compartment empty across 157–173px of a 390px strip — the VOID the
  // bento law names. The cell earns its place instead: the way back to the
  // manual, which is where a reader who has finished the deck wants to go.
  const afterFoot = `
<nav class="strip" aria-label="${esc(s('cardNavigation'))}">
  ${prev ? `<a class="step step-prev" href="${cardHref(lang, prev)}" aria-label="${esc(s('prevCard'))} · ${esc(t(prev.title, lang))}">${esc(s('prevCard'))}</a>` : '<span class="step step-none"></span>'}
  <a class="flip" href="#notes-title" data-flip aria-controls="notes"><span data-flip-to-notes>${esc(s('flipToEvidence'))}</span><span data-flip-to-card hidden>${esc(s('flipToCard'))}</span></a>
  ${next ? `<a class="step step-next" href="${cardHref(lang, next)}" aria-label="${esc(s('nextCard'))} · ${esc(t(next.title, lang))}">${esc(s('nextCard'))}</a>` : `<a class="step step-next step-home" href="/${lang}/">${esc(s('panicExit'))}</a>`}
</nav>`;

  return shell({
    lang, langs: LANGS, tabs: TABS,
    title: `${title} · ${s('siteName')}`,
    description: card.front.say || title,
    body,
    afterFoot,
    activeTab: c.tab,
    canonical: `https://jackie.nonarkara.org${cardHref(lang, c)}`,
    hreflangs: LANGS.map((l) => ({ lang: l.id, href: `https://jackie.nonarkara.org${cardHref(l.id, c)}` })),
    bodyClass: 'is-card',
    langHref: (l) => cardHref(l.id, c),
  });
}

/* ---- tab contents page ---- */
/* Every tab carries a summary. The After row was the one row without one, which
   left a cell 18 times wider than its content on the home page. */
const tabSummary = (lang, tab) => t(tab.summary, lang);

/* ---- home ---- */
function homePage(lang) {
  const s = (k) => t(STR.strings, lang)[k] ?? t(STR.strings, 'en')[k];
  const lobby = gameLobby({
    lang, cards: CARDS, plates: PRACTICE_PLATES, href: cardHref, esc,
    sceneCaption: (card, key) => key === 'exit' ? rehearsalLabels[lang].step
      : loadCard(card.tab, card.slug, lang).front.practice_frames[1],
  });

  // The tab label heads its group; it is not a second link to the first card
  // underneath it, because a tab is a filter and not a place.
  const tabBlocks = TABS.map((tab) => {
    const list = cardIndex(tab.id);
    return `<li class="tabrow">
      <span class="tabrow-link">
        <span class="tabrow-label">${esc(t(tab.label, lang))}</span>
        ${tabSummary(lang, tab) ? `<span class="tabrow-sum">${esc(tabSummary(lang, tab))}</span>` : ''}
      </span>
      ${list.map((c) => `<a class="tabrow-first" href="${cardHref(lang, c)}">${esc(t(c.title, lang))}</a>`).join('')}
    </li>`;
  }).join('\n');

  const body = `
<header class="ident">
  <span class="brand">${esc(s('siteName'))}</span>
  <a class="lobby-help" href="/${lang}/panic/">${esc(s('panicCta'))}</a>
  ${langSwitch(LANGS, lang, (l) => `/${l.id}/`)}
</header>
<main class="home">
  ${lobby}
  <section class="index">
    <header class="index-head">
      <h2 class="index-title">${esc(s('tabsHeading'))}</h2>
      <a class="prep-link" href="/${lang}/prepare/">${esc(s('prepTitle'))}</a>
    </header>
    <ul class="tabrows">
${tabBlocks}
    </ul>
  </section>
</main>
<footer class="foot foot-home">
  <a class="step" href="/${lang}/map/">${esc(s('mapTitle'))}</a>
  <a class="step" href="/${lang}/mechanics/">${esc(t(MECHANICS.tab, lang))}</a>
  <a class="step" href="/${lang}/sources/">${esc(s('sourcesTitle'))} (${BIB.length})</a>
  <a class="step" href="/${lang}/research/">${esc(s('researchTitle'))} (${UNIQUE_WORKS})</a>
  <a class="step" href="/${lang}/about/">${esc(s('aboutTitle'))}</a>
  <p class="preview-note">${esc(s('previewNote'))}</p>
</footer>
`;

  return shell({
    lang, langs: LANGS, tabs: TABS,
    title: `${s('siteName')} · ${s('tagline')}`,
    description: s('heroLead'),
    body,
    canonical: `https://jackie.nonarkara.org/${lang}/`,
    hreflangs: LANGS.map((l) => ({ lang: l.id, href: `https://jackie.nonarkara.org/${l.id}/` })),
    bodyClass: 'is-home',
  });
}

function prepPage(lang) {
  const s = (key) => string(lang, key);
  const href = (id) => `/${id}/prepare/`;
  const fields = [['exit', 'prepExit'], ['landmark', 'prepLandmark'], ['contact', 'prepContact']];
  const rows = fields.map(([name, key]) => `
    <div class="prep-row">
      <div class="prep-line">
        <div class="prep-head">
          <label class="prep-check">
            <input type="checkbox" data-prep-key="${name}-checked" aria-label="${esc(s('prepChecked') + ' · ' + s(key))}">
          </label>
          <label class="prep-name" for="prep-${name}">${esc(s(key))}</label>
        </div>
        <textarea id="prep-${name}" data-prep-key="${name}" rows="1" maxlength="500" autocomplete="off"></textarea>
        <p class="prep-print-value" data-print-for="${name}"></p>
      </div>
    </div>`).join('');
  const body = `
<header class="ident">
  <a class="brand" href="/${lang}/">${esc(s('siteName'))}</a>
  ${helpLink(lang)}
  ${langSwitch(LANGS, lang, (l) => href(l.id))}
</header>
<main class="page prep-page">
  <header class="page-head">
    <h1 class="page-title">${esc(s('prepTitle'))}</h1>
    <p class="prep-privacy">${esc(s('prepPrivacy'))}</p>
  </header>
  <section class="prep-sheet" aria-label="${esc(s('prepTitle'))}" data-prep
    data-save-failed="${esc(s('prepSaveFailed'))}" data-clear-failed="${esc(s('prepClearFailed'))}"
    data-cleared="${esc(s('prepCleared'))}" data-confirm="${esc(s('prepConfirm'))}">
    <div class="prep-place prep-line">
      <label for="prep-place">${esc(s('prepPlace'))}</label>
      <textarea id="prep-place" data-prep-key="place" rows="1" maxlength="500" autocomplete="off"></textarea>
      <p class="prep-print-value" data-print-for="place"></p>
    </div>
    ${rows}
    <div class="prep-actions" hidden>
      <button type="button" data-prep-print>${esc(s('prepPrint'))}</button>
      <button type="button" data-prep-clear>${esc(s('prepClear'))}</button>
    </div>
    <p class="prep-status" role="status"></p>
    <noscript><p>${esc(s('prepNoScript'))}</p></noscript>
  </section>
</main>
${pageFoot(lang, 'prepare')}`;
  return shell({
    lang, langs: LANGS, title: `${s('prepTitle')} · ${s('siteName')}`,
    description: s('prepPrivacy'), body, bodyClass: 'is-prep',
    canonical: ORIGIN + href(lang),
    hreflangs: LANGS.map((l) => ({ lang: l.id, href: ORIGIN + href(l.id) })),
    langHref: (l) => href(l.id),
  });
}

/* ---- the body map page ---- */

// A citation key reads as `surname-year-slug`; the reader gets the surname and
// the year, which is enough to find it on the sources page and short enough to
// sit under a plate. A hyphenated surname (`vander-vorst-2003-skull-fracture`)
// used to fall through this and print the raw key at the reader, so a key that
// cannot be read as a citation stops the build instead.
const sourceLabel = (key) => {
  const m = key.match(/^([a-z]+(?:-[a-z]+)*)-(\d{4})(?:-|$)/);
  if (!m) throw new Error(`citation key "${key}" does not read as surname-year-slug`);
  const surname = m[1].split('-').map((w) => `${w[0].toUpperCase()}${w.slice(1)}`).join('-');
  return `${surname} ${m[2]}`;
};

function mapPage(lang) {
  const s = (k) => t(STR.strings, lang)[k] ?? t(STR.strings, 'en')[k];
  const href = (id) => `/${id}/map/`;
  const cells = BODYMAP.targets.map((target) => {
    const plate = plateFor(BODYMAP, target, lang);
    // The same gate tools/bodymap-plates.mjs applies, in the build: a plate that
    // came out wider than the narrowest column would shrink its own lettering
    // under 13 px on the smallest phone the project captures.
    if (!(plate.px <= PLATE_PX + 0.5)) {
      throw new Error(`${target.card}: the plate came out ${plate.px} px wide and a column holds ${PLATE_PX}`);
    }
    const ev = EVIDENCE.evidence?.[target.card];
    if (!ev?.says || !ev?.myth) throw new Error(`content/bodymap-evidence.json has no evidence for ${target.card}`);
    for (const key of [...(ev.basis?.says || []), ...(ev.basis?.myth || [])]) {
      if (!target.sources.includes(key)) throw new Error(`${target.card}: the evidence rests on "${key}", which is not one of the target's sources`);
    }
    const says = ev.says[lang] ?? ev.says.en;
    const myth = ev.myth[lang] ?? ev.myth.en;
    const sources = target.sources
      .map((k) => `<a href="/${lang}/sources/#${esc(k)}">${esc(sourceLabel(k))}</a>`)
      .join(' · ');
    return `<li class="map-cell">
      <figure class="plate map-plate">${plate.svg}</figure>
      <p class="map-says"><span class="label">${esc(s('mapSaysLabel'))}</span>${esc(says)}</p>
      <p class="map-myth"><span class="label">${esc(s('mapMythLabel'))}</span>${esc(myth)}</p>
      <p class="map-src"><span class="label">${esc(s('mapSourcesLabel'))}</span>${sources}</p>
    </li>`;
  }).join('\n');

  const body = `
<header class="ident">
  <a class="brand" href="/${lang}/">${esc(s('siteName'))}</a>
  <span class="ident-sep" aria-hidden="true">/</span>
  <span class="ident-tab">${esc(s('mapTitle'))}</span>
  ${helpLink(lang)}
  ${langSwitch(LANGS, lang, (l) => href(l.id))}
</header>
<main class="page map-page">
  <header class="page-head map-head">
    <h1 class="page-title">${esc(s('mapTitle'))}</h1>
    <p class="map-lead">${esc(s('mapLead'))}</p>
    <p class="map-note">${esc(s('mapNote'))}</p>
  </header>
  <ul class="map-grid">
${cells}
  </ul>
</main>
${pageFoot(lang, 'map')}`;

  return shell({
    lang, langs: LANGS, tabs: TABS,
    title: `${s('mapTitle')} · ${s('siteName')}`,
    description: s('mapLead'),
    body,
    canonical: ORIGIN + href(lang),
    hreflangs: LANGS.map((l) => ({ lang: l.id, href: ORIGIN + href(l.id) })),
    bodyClass: 'is-map',
    langHref: (l) => href(l.id),
  });
}

/* ---- panic surface ---- */
function panicPage(lang) {
  const s = (k) => t(STR.strings, lang)[k] ?? t(STR.strings, 'en')[k];
  const card = parseCard(read(path.join(PREVIEW, `panic.${lang}.card`)));
  if (!card.front.title || !card.front.do?.length) throw new Error(`Incomplete panic page: ${lang}`);
  const items = card.front.do.map((step, i) =>
    `<li class="pstep"><span class="pstep-n" aria-hidden="true">${i + 1}</span><span class="pstep-t">${esc(step)}</span></li>`
  ).join('\n');
  const body = `
<main class="panic">
  <div class="panic-body">
    <!-- The title is the heading of the steps, so it is inside their compartment:
         a compartment of its own around a 183px label was a box 3.5 times its
         content. -->
    <div class="panic-steps">
      <h1 class="panic-title">${esc(card.front.title)}</h1>
      <ol class="psteps" role="list">${items}</ol>
    </div>
    ${card.front.run ? `<p class="panic-run"><span class="run-line">${esc(card.front.run)}</span></p>` : ''}
    <a class="panic-cta directory-link" href="/${lang}/panic/numbers/">${esc(s('emergencyNumbersLabel'))}</a>
    <section class="pbox" data-location hidden>
      <button type="button" class="pbtn" data-locate data-locating="${esc(s('locating'))}" data-denied="${esc(s('locationDenied'))}" data-unavailable="${esc(s('locationUnavailable'))}" data-timeout="${esc(s('locationTimeout'))}">${esc(s('whereAmI'))}</button>
      <p class="pbox-hint">${esc(s('locationHint'))}</p>
      <p class="pout" data-locate-out role="status"></p>
      <button type="button" class="pbtn pbtn-copy" data-copy data-copied="${esc(s('copied'))}" hidden>${esc(s('copyLocation'))}</button>
    </section>
  </div>
  <div class="panic-foot">
    <a href="/${lang}/">${esc(s('panicExit'))}</a>
    ${langSwitch(LANGS, lang, (l) => `/${l.id}/panic/`)}
  </div>
</main>`;

  return shell({
    lang, title: s('panicTitle'), description: s('panicHint'), body,
    canonical: `${ORIGIN}/${lang}/panic/`,
    hreflangs: LANGS.map((l) => ({ lang: l.id, href: `${ORIGIN}/${l.id}/panic/` })),
    bodyClass: 'is-panic', panic: true,
  });
}

function directoryPage(lang) {
  const s = (key) => string(lang, key);
  const countries = STR.emergency.countries;
  const href = (id) => `/${id}/panic/numbers/`;
  const rows = countries.map((country) => {
    const name = esc(t(country.name, lang));
    const numbers = country.numbers.map((number) => {
      const label = esc(t(number.label, lang));
      return `<li><a class="enum" href="tel:${esc(number.num)}" aria-label="${name} · ${label} · ${esc(number.num)}"><span class="enum-num">${esc(number.num)}</span> ${label}</a>
        <a class="number-source" href="/${lang}/sources/#${esc(number.source)}">${esc(s('sourceLabel'))} · <time datetime="${esc(number.reviewed)}">${esc(number.reviewed)}</time></a></li>`;
    }).join('');
    return `<li class="ecountry" id="region-${esc(country.id)}"><h2 class="ecountry-name" tabindex="-1">${name}</h2><ul class="enums">${numbers}</ul></li>`;
  }).join('\n');
  const body = `
<main class="panic directory">
  <!-- The heading and the line that introduces the chips are one message, so
       they are one compartment. Two thin bands stacked say one thing twice. -->
  <header class="directory-head">
    <h1 class="panic-title">${esc(s('emergencyNumbersLabel'))}</h1>
    <p id="region-label">${esc(s('jurisdictionPrompt'))}</p>
  </header>
  <nav class="jump" aria-labelledby="region-label">
    ${countries.map((c) => `<a href="#region-${esc(c.id)}">${esc(t(c.name, lang))}</a>`).join('')}
  </nav>
  <p class="directory-note"><span>${esc(s('unlisted'))}</span></p>
  <ul class="ecountries">${rows}</ul>
  <div class="panic-foot">
    <a href="/${lang}/panic/">${esc(s('backToPanic'))}</a>
    ${langSwitch(LANGS, lang, (l) => href(l.id))}
  </div>
</main>`;
  return shell({
    lang, title: s('emergencyNumbersLabel'), description: s('jurisdictionPrompt'), body,
    canonical: ORIGIN + href(lang),
    hreflangs: LANGS.map((l) => ({ lang: l.id, href: ORIGIN + href(l.id) })),
    bodyClass: 'is-panic', panic: true,
  });
}

function sourcesPage(lang) {
  const s = (k) => t(STR.strings, lang)[k] ?? t(STR.strings, 'en')[k];
  const domains = [...new Set(BIB.map((e) => e.domain))];
  const groups = domains
    .map((d) => {
      const rows = BIB.filter((e) => e.domain === d)
        .map(
          (e) => `<li id="${esc(e.key)}" class="bib"><span class="bib-cite">${citeHtml(e.cite)}</span>${
            e.url ? ` <a class="bib-url" href="${esc(e.url)}" rel="noopener">${esc(e.url.replace(/^https?:\/\//, ''))}</a>` : ''
          }<span class="bib-meta">${esc(e.type)}${e.lang ? ` · ${esc(e.lang)}` : ''} · ${esc(s('checkedLabel'))}: ${supHtml(e.checked)}</span></li>`
        )
        .join('\n');
      return `<section class="bibgroup" id="d-${esc(d)}"><h2 class="bibgroup-title">${esc(t(DOMAIN_LABELS[d] || { en: d }, lang))} <span class="bibgroup-n">${BIB.filter((e) => e.domain === d).length}</span></h2><ul class="bibl">${rows}</ul></section>`;
    })
    .join('\n');

  const body = `
<header class="ident">
  <a class="brand" href="/${lang}/">${esc(s('siteName'))}</a>
  <span class="ident-sep" aria-hidden="true">/</span>
  <span class="ident-tab">${esc(s('sourcesTitle'))}</span>
  ${helpLink(lang)}
  ${langSwitch(LANGS, lang, (l) => `/${l.id}/sources/`)}
</header>
<main class="page page-wide">
  <header class="page-head">
    <h1 class="page-title">${esc(s('sourcesTitle'))}</h1>
    <p class="page-lead">${esc(s('sourcesLead'))}</p>
    <p class="page-meta"><a href="/${lang}/research/">${esc(s('researchTitle'))}</a> · ${esc(fill(s('researchCited'), { n: BIB.length, m: UNIQUE_WORKS }))}</p>
    <nav class="jump" aria-label="${esc(s('filterDomain'))}">${domains.map((d) => `<a href="#d-${esc(d)}">${esc(t(DOMAIN_LABELS[d] || { en: d }, lang))}</a>`).join('')}</nav>
  </header>
  <div class="page-body">
${groups}
  </div>
</main>
${pageFoot(lang, 'sources')}
`;

  return shell({
    lang, langs: LANGS, tabs: TABS,
    title: `${s('sourcesTitle')} · ${s('siteName')}`,
    description: s('sourcesLead'),
    body,
    canonical: `https://jackie.nonarkara.org/${lang}/sources/`,
    hreflangs: LANGS.map((l) => ({ lang: l.id, href: `https://jackie.nonarkara.org/${l.id}/sources/` })),
    bodyClass: 'is-sources',
    langHref: (l) => `/${l.id}/sources/`,
  });
}

/* ---- research index: the whole verified corpus, one page per subject ---- */
// The sources page publishes the slice the cards cite. This publishes the rest.
// Owner's ruling: an index, not the corpus — the works are listed, the reading
// notes stay in research/*.md. So a subject appears here even when no card
// cites it yet, which is exactly what makes the surface worth having.
const researchHref = (lang, domain) => `/${lang}/research/${domain}/`;
const fill = (template, values) => Object.entries(values).reduce((out, [k, v]) => out.replaceAll(`{${k}}`, v), template);

function researchIndexPage(lang) {
  const s = (k) => t(STR.strings, lang)[k] ?? t(STR.strings, 'en')[k];
  const rows = RESEARCH_DOMAINS.map(
    ({ domain, entries, cited }) => `<li class="row"><a href="${researchHref(lang, domain)}">
        <span class="row-title">${esc(t(DOMAIN_LABELS[domain] || { en: domain }, lang))}</span>
        <span class="row-flag">${esc(fill(s('researchWorks'), { n: entries.length }))}${cited ? ` · ${esc(fill(s('researchCitedShort'), { n: cited }))}` : ''}</span>
      </a></li>`
  ).join('\n');

  const body = `
<header class="ident">
  <a class="brand" href="/${lang}/">${esc(s('siteName'))}</a>
  <span class="ident-sep" aria-hidden="true">/</span>
  <span class="ident-tab">${esc(s('researchTitle'))}</span>
  ${helpLink(lang)}
  ${langSwitch(LANGS, lang, (l) => `/${l.id}/research/`)}
</header>
<main class="page page-wide page-index">
  <header class="page-head">
    <h1 class="page-title">${esc(s('researchTitle'))}</h1>
    <p class="page-lead">${esc(s('researchLead'))}</p>
    <p class="page-meta">${esc(fill(s('researchCited'), { n: BIB.length, m: UNIQUE_WORKS }))}</p>
  </header>
  <div class="page-body">
    <ul class="rows">
${rows}
    </ul>
  </div>
</main>
${pageFoot(lang, 'research')}
`;

  return shell({
    lang, langs: LANGS, tabs: TABS,
    title: `${s('researchTitle')} · ${s('siteName')}`,
    description: s('researchLead'),
    body,
    canonical: `https://jackie.nonarkara.org/${lang}/research/`,
    hreflangs: LANGS.map((l) => ({ lang: l.id, href: `https://jackie.nonarkara.org/${l.id}/research/` })),
    bodyClass: 'is-sources is-research',
    langHref: (l) => `/${l.id}/research/`,
  });
}

function researchDomainPage(lang, { domain, entries, cited }) {
  const s = (k) => t(STR.strings, lang)[k] ?? t(STR.strings, 'en')[k];
  const label = t(DOMAIN_LABELS[domain] || { en: domain }, lang);
  const rows = entries
    .map(
      (e) => `<li id="${esc(e.key)}" class="bib"><span class="bib-cite">${citeHtml(e.cite)}</span>${
        e.url ? ` <a class="bib-url" href="${esc(e.url)}" rel="noopener">${esc(e.url.replace(/^https?:\/\//, ''))}</a>` : ''
      }<span class="bib-meta">${esc(e.type)}${e.lang ? ` · ${esc(e.lang)}` : ''} · ${esc(s('checkedLabel'))}: ${supHtml(e.checked)}</span></li>`
    )
    .join('\n');

  const body = `
<header class="ident">
  <a class="brand" href="/${lang}/">${esc(s('siteName'))}</a>
  <span class="ident-sep" aria-hidden="true">/</span>
  <span class="ident-tab">${esc(label)}</span>
  ${helpLink(lang)}
  ${langSwitch(LANGS, lang, (l) => researchHref(l.id, domain))}
</header>
<main class="page page-wide">
  <header class="page-head">
    <h1 class="page-title">${esc(label)}</h1>
    <p class="page-lead">${esc(fill(s('researchWorks'), { n: entries.length }))}${cited ? ` · ${esc(fill(s('researchCitedShort'), { n: cited }))}` : ''}</p>
    <nav class="jump" aria-label="${esc(s('researchTitle'))}"><a href="/${lang}/research/">${esc(s('researchBack'))}</a></nav>
  </header>
  <div class="page-body">
    <section class="bibgroup"><ul class="bibl">
${rows}
    </ul></section>
  </div>
</main>
${pageFoot(lang, 'research')}
`;

  return shell({
    lang, langs: LANGS, tabs: TABS,
    title: `${label} · ${s('researchTitle')} · ${s('siteName')}`,
    description: s('researchLead'),
    body,
    canonical: `https://jackie.nonarkara.org${researchHref(lang, domain)}`,
    hreflangs: LANGS.map((l) => ({ lang: l.id, href: `https://jackie.nonarkara.org${researchHref(l.id, domain)}` })),
    bodyClass: 'is-sources is-research is-subject',
    langHref: (l) => researchHref(l.id, domain),
  });
}

/* ---- long-form pages ---- */
// The manual is a book of 106 cards in six sections and four of them are
// written. The About page said nothing about that, so a reader could not tell
// whether the four cards were the whole book or the first chapter. The scope
// list is the honest answer, in six rows, from the outline that already holds
// every title in five languages.
function scopeBlock(lang) {
  const s = (k) => t(STR.strings, lang)[k] ?? t(STR.strings, 'en')[k];
  const written = new Set(CARDS.map((c) => `${c.tab}/${c.slug}`));
  const total = OUTLINE.cards.length;
  const rows = OUTLINE.tabs
    .map((tab) => {
      const all = OUTLINE.cards.filter((c) => c.tab === tab.id);
      const done = all.filter((c) => written.has(`${c.tab}/${c.slug}`)).length;
      return `<li class="row"><span class="row-line"><span class="row-title">${esc(t(tab.label, lang))}</span><span class="row-flag">${esc(fill(s('scopeWritten'), { n: done, m: all.length }))}</span></span></li>`;
    })
    .join('\n');
  return `<section class="scope" aria-labelledby="scope-title">
  <h2 id="scope-title">${esc(s('scopeTitle'))}</h2>
  <p class="scope-lead">${esc(fill(s('scopeLead'), { n: CARDS.length, m: total }))}</p>
  <ul class="rows">
${rows}
  </ul>
</section>`;
}

function prosePage(lang, name) {
  const s = (k) => t(STR.strings, lang)[k] ?? t(STR.strings, 'en')[k];
  const src = read(path.join(PREVIEW, `${name}.${lang}.md`));
  const title = (src.match(/^#\s+(.*)$/m) || [])[1] || name;
  const body = `
<header class="ident">
  <a class="brand" href="/${lang}/">${esc(s('siteName'))}</a>
  <span class="ident-sep" aria-hidden="true">/</span>
  <span class="ident-tab">${esc(title)}</span>
  ${helpLink(lang)}
  ${langSwitch(LANGS, lang, (l) => `/${l.id}/${name}/`)}
</header>
<main class="page">
<h1>${esc(title)}</h1>
${md(src.replace(/^# .+\n+/, ''), { sourcesHref: `/${lang}/sources/` })}
${name === 'about' ? scopeBlock(lang) : ''}
<p class="legal-note">${esc(s('legalNote'))}</p>
</main>
${pageFoot(lang, name)}
`;

  return shell({
    lang, langs: LANGS, tabs: TABS,
    title: `${title} · ${s('siteName')}`,
    description: s('tagline'),
    body,
    canonical: `https://jackie.nonarkara.org/${lang}/${name}/`,
    hreflangs: LANGS.map((l) => ({ lang: l.id, href: `https://jackie.nonarkara.org/${l.id}/${name}/` })),
    bodyClass: 'is-prose',
    langHref: (l) => `/${l.id}/${name}/`,
  });
}


/* ------------------------------------------------------ the mechanics page */

/**
 * How a body stays up, and how it stops.
 *
 * The copy lives in content/mechanics.json and carries {placeholders} that are
 * filled here from the solver, so a number in the words can never disagree with
 * the drawing beside it. Every source key is checked against research/ before
 * the page is written: a plate with an unresolvable citation is not drawn.
 */
const MECHANICS = JSON.parse(read(path.join(CONTENT, 'mechanics.json')));

function mechanicsPage(lang) {
  const s = (k) => t(STR.strings, lang)[k] ?? t(STR.strings, 'en')[k];
  const pick = (obj) => obj?.[lang] ?? obj?.en ?? '';
  const fill = (text, numbers) => text.replace(/\{(\w+)\}/g, (m, k) => {
    if (!(k in numbers)) throw new Error(`content/mechanics.json: no number "${k}" — the plate does not compute it`);
    return String(numbers[k]);
  });

  const allKeys = [];
  const plates = MECHANICS.plates.map((p) => {
    if (!MECHANICS_PLATES[p.plate]) throw new Error(`content/mechanics.json: no plate "${p.plate}"`);
    for (const k of p.sources) {
      if (!ALL_BY_KEY.has(k)) throw new Error(`content/mechanics.json: source "${k}" is not in research/`);
      allKeys.push(k);
    }
    const numbers = mechanicsPlate(p.plate, { label: pick(p.head) }).numbers;
    // The plate carries no lettering of its own: the words are HTML, below the
    // drawing, so a long sentence can never overflow the plate's frame and the
    // same line is never printed twice.
    const drawn = mechanicsPlate(p.plate, { label: pick(p.head) });
    return `
<section class="mech-plate" id="${esc(p.id)}">
  <figure class="mech-figure">${drawn.svg}</figure>
  <h2>${esc(pick(p.head))}</h2>
  <p>${esc(fill(pick(p.body), numbers))}</p>
  ${p.honest ? `<p class="mech-honest">${esc(fill(pick(p.honest), numbers))}</p>` : ''}
  <p class="say"><span class="label">${esc(s('say'))}</span><span class="say-line">${esc(pick(p.say))}</span></p>
</section>`;
  });

  const sections = ['books', 'underestimated', 'resistance'].map((name) => {
    const sec = MECHANICS[name];
    for (const k of sec.sources) {
      if (!ALL_BY_KEY.has(k)) throw new Error(`content/mechanics.json: source "${k}" is not in research/`);
      allKeys.push(k);
    }
    return `
<section class="mech-prose" id="${esc(name)}">
  <h2>${esc(pick(sec.head))}</h2>
  <p>${esc(pick(sec.body))}</p>
  ${sec.say ? `<p class="say"><span class="label">${esc(s('say'))}</span><span class="say-line">${esc(pick(sec.say))}</span></p>` : ''}
</section>`;
  });

  const counts = new Map();
  for (const k of allKeys) counts.set(k, 0);

  const body = `
<header class="ident">
  <a class="brand" href="/${lang}/">${esc(s('siteName'))}</a>
  <span class="ident-sep" aria-hidden="true">/</span>
  <span class="ident-tab">${esc(pick(MECHANICS.tab))}</span>
  ${helpLink(lang)}
  ${langSwitch(LANGS, lang, (l) => `/${l.id}/mechanics/`)}
</header>
<main class="page">
<h1>${esc(pick(MECHANICS.title))}</h1>
<p class="lede">${esc(pick(MECHANICS.standfirst))}</p>
${plates.join('\n')}
<p class="mech-limits">${esc(pick(MECHANICS.limits))}</p>
${sections.join('\n')}
${sourcesBlock(lang, [...new Set(allKeys)], counts, ALL_BY_KEY)}
<p class="legal-note">${esc(s('legalNote'))}</p>
</main>
${pageFoot(lang, 'mechanics')}
`;

  return shell({
    lang, langs: LANGS, tabs: TABS,
    title: `${pick(MECHANICS.title)} · ${s('siteName')}`,
    description: pick(MECHANICS.standfirst),
    body,
    canonical: `${ORIGIN}/${lang}/mechanics/`,
    hreflangs: LANGS.map((l) => ({ lang: l.id, href: `${ORIGIN}/${l.id}/mechanics/` })),
    bodyClass: 'is-prose',
    langHref: (l) => `/${l.id}/mechanics/`,
  });
}

/* ------------------------------------------------------------------ emit */

function build() {
  fs.rmSync(DIST, { recursive: true, force: true });
  ensureDir(DIST);

  for (const l of LANGS) {
    const lang = l.id;
    writeFile(path.join(DIST, lang, 'index.html'), homePage(lang));
    writeFile(path.join(DIST, lang, 'panic', 'index.html'), panicPage(lang));
    writeFile(path.join(DIST, lang, 'panic', 'numbers', 'index.html'), directoryPage(lang));
    writeFile(path.join(DIST, lang, 'sources', 'index.html'), sourcesPage(lang));
    writeFile(path.join(DIST, lang, 'research', 'index.html'), researchIndexPage(lang));
    for (const subject of RESEARCH_DOMAINS) {
      writeFile(path.join(DIST, lang, 'research', subject.domain, 'index.html'), researchDomainPage(lang, subject));
    }
    writeFile(path.join(DIST, lang, 'map', 'index.html'), mapPage(lang));
    writeFile(path.join(DIST, lang, 'about', 'index.html'), prosePage(lang, 'about'));
    writeFile(path.join(DIST, lang, 'mechanics', 'index.html'), mechanicsPage(lang));
    writeFile(path.join(DIST, lang, 'prepare', 'index.html'), prepPage(lang));

    for (const tab of TABS) {
      for (const c of cardIndex(tab.id)) {
        writeFile(path.join(DIST, lang, tab.id, c.slug, 'index.html'), cardPage(lang, c));
      }
    }
  }

  // root: the reader's language, decided by the browser; English without JS
  writeFile(
    path.join(DIST, 'index.html'),
    `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Jackie</title>
<link rel="canonical" href="https://jackie.nonarkara.org/${DEFAULT}/">
${LANGS.map((l) => `<link rel="alternate" hreflang="${l.id}" href="https://jackie.nonarkara.org/${l.id}/">`).join('\n')}
<script>
(function(){
  var want = (navigator.language || 'en').toLowerCase().slice(0,2);
  var map = {en:1, th:1, zh:1, ja:1, ko:1};
  var target = map[want] ? want : '${DEFAULT}';
  location.replace('/' + target + '/');
})();
</script>
</head><body>
<p><a href="/${DEFAULT}/">Jackie</a></p>
<ul>${LANGS.map((l) => `<li><a href="/${l.id}/" lang="${l.id}">${esc(l.native)}</a></li>`).join('')}</ul>
</body></html>`
  );

  // assets
  ensureDir(path.join(DIST, 'assets'));
  for (const f of ['styles.css', 'app.js', 'lobby.css', 'lobby.js']) {
    if (exists(path.join(SRC, f))) fs.copyFileSync(path.join(SRC, f), path.join(DIST, 'assets', f));
  }
  localizeShopPilot(ROOT, DIST);
  const rehearsalDir = path.join(DIST, 'assets/rehearsals');
  ensureDir(rehearsalDir);
  fs.copyFileSync(path.join(ROOT, 'assets/rehearsals/lobby.webp'), path.join(rehearsalDir, 'lobby.webp'));
  for (const panel of ['spot', 'exit', 'help', 'call']) {
    for (let beat = 1; beat <= 3; beat++) {
      const asset = panel + '-' + beat + '.webp';
      fs.copyFileSync(path.join(ROOT, 'assets/rehearsals', asset), path.join(rehearsalDir, asset));
    }
  }
  const fonts = path.join(ROOT, 'assets', 'fonts');
  if (exists(fonts)) {
    ensureDir(path.join(DIST, 'assets', 'fonts'));
    for (const f of fs.readdirSync(fonts)) fs.copyFileSync(path.join(fonts, f), path.join(DIST, 'assets', 'fonts', f));
  }
  // No figure files are copied: a card's figure is drawn in the build and
  // inlined, so there is no second copy of a drawing to drift from the rig.
  if (exists(path.join(SRC, 'fonts.css'))) fs.copyFileSync(path.join(SRC, 'fonts.css'), path.join(DIST, 'assets', 'fonts.css'));
  if (exists(path.join(SRC, 'favicon.svg'))) fs.copyFileSync(path.join(SRC, 'favicon.svg'), path.join(DIST, 'assets', 'favicon.svg'));

  // sitemap
  const urls = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name === 'index.html') urls.push('/' + path.relative(DIST, p).replace(/index\.html$/, '').replace(/\/$/, '/'));
    }
  };
  walk(DIST);
  writeFile(
    path.join(DIST, 'sitemap.xml'),
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
      .map((u) => `  <url><loc>https://jackie.nonarkara.org${u}</loc></url>`)
      .join('\n')}\n</urlset>\n`
  );
  writeFile(path.join(DIST, 'robots.txt'), // ponytail: no Sitemap line while every page is noindex; add it back at public launch
    'User-agent: *\nAllow: /\n');

  const pages = urls.length;
  console.log(`built ${pages} pages, ${BIB.length} bibliography entries, ${CARDS.length * LANGS.length} localized cards`);
  return { urls, pages };
}

/* ------------------------------------------------------------------ check */

function internalLinkProblem(href, route, pages) {
  const target = new URL(href, ORIGIN + route);
  if (target.origin !== ORIGIN) {
    return /^[a-z]+:/i.test(href) ? '' : `off-origin link ${href}`;
  }
  const pathname = decodeURIComponent(target.pathname);
  const page = pages.get(pathname) ?? pages.get(pathname.replace(/index\.html$/, ''));
  if (!page) {
    const asset = path.join(DIST, pathname);
    return pathname.startsWith('/assets/') && exists(asset) && fs.statSync(asset).isFile()
      ? '' : `dead link ${href}`;
  }
  if (target.hash && page.ids.get(decodeURIComponent(target.hash.slice(1))) !== 1) {
    return `missing or ambiguous fragment ${href}`;
  }
  return '';
}

function check(urls) {
  const problems = [];

  // A research file with no entry in DOMAIN_LABELS falls back to its own
  // filename, so the page title, the heading, the jump nav and the index row
  // all print "selfdefence-manuals" to a reader in five languages. The
  // fallback is silent, which is how three bibliographies shipped that way.
  for (const file of fs.readdirSync(RESEARCH).filter((f) => f.endsWith('.md'))) {
    const domain = file.replace(/\.md$/, '');
    const label = DOMAIN_LABELS[domain];
    if (!label) {
      problems.push(`research/${file} has no entry in DOMAIN_LABELS`);
      continue;
    }
    for (const { id } of LANGS) if (!label[id]) problems.push(`DOMAIN_LABELS['${domain}'] has no ${id}`);
  }

  const pages = new Map(urls.map((route) => {
    const html = read(path.join(DIST, route, 'index.html'));
    const ids = new Map();
    for (const [, id] of html.matchAll(/<[a-z][^<>]*?\sid="([^"]+)"/gi)) {
      ids.set(id, (ids.get(id) ?? 0) + 1);
    }
    return [route, { html, ids }];
  }));

  // A section nothing links to is a section nobody reads. The mechanics pages
  // shipped reachable only from their own language switcher — and the first
  // version of this check was satisfied by exactly that, because the other four
  // languages' mechanics pages link here through their switcher. A page in the
  // section does not count as a way in.
  const isMechanics = (r) => /^\/[a-z]{2}\/mechanics\/$/.test(r);
  for (const { id } of LANGS) {
    const route = `/${id}/mechanics/`;
    const linked = [...pages].some(([r, { html }]) => !isMechanics(r) && html.includes(`href="${route}"`));
    if (!linked) problems.push(`${route} is not linked from any page outside the mechanics section`);
  }

  // Baseline defects that previously passed the build. The clean-path fixture
  // points at a card, because the tab contents pages these used to resolve to
  // are gone: a tab is a filter and the rail opens its first card.
  const spot = '/en/spot/pre-attack/';
  assert.match(internalLinkProblem('//en/run/', spot, pages), /off-origin/);
  assert.match(internalLinkProblem('#sources#protectuk-public-area', spot, pages), /fragment/);
  assert.equal(internalLinkProblem('/en/run/choose-exit/', spot, pages), '');
  assert.equal(internalLinkProblem('#protectuk-public-area', spot, pages), '');

  for (const [route, { html, ids }] of pages) {
    for (const [id, count] of ids) if (count !== 1) problems.push(`${route} duplicate ID ${id}`);
    for (const [, raw] of html.matchAll(/<[a-z][^<>]*?\s(?:href|src)="([^"]*)"/gi)) {
      const problem = internalLinkProblem(raw.replace(/&amp;/g, '&'), route, pages);
      if (problem) problems.push(`${route} ${problem}`);
    }
      for (const match of html.matchAll(/<img\b[^>]*>/gi)) {
      if (!/\salt="[^"]+"/.test(match[0])) problems.push(`${route} image with missing alt`);
    }
    if (/\[@[a-z0-9-]+\]/i.test(html)) problems.push(`${route} unresolved citation`);
  }

  for (const { tab, slug } of CARDS) {
    for (const { id } of LANGS) {
      const card = loadCard(tab, slug, id);
      for (const [, key] of card.back.matchAll(/\[@([a-z0-9-]+)\]/gi)) {
        if (!card.sources.includes(key)) problems.push(`${tab}/${slug}.${id} missing declared citation ${key}`);
      }
    }
  }

  const numbers = STR.emergency.countries.flatMap((country) => country.numbers);
  for (const number of numbers) {
    if (!/^\d+$/.test(number.num) || !/^\d{4}-\d{2}-\d{2}$/.test(number.reviewed)) {
      problems.push(`Invalid emergency entry ${number.num}`);
    }
  }
  for (const { id } of LANGS) {
    const { html } = pages.get(`/${id}/panic/numbers/`);
    assert.deepEqual([...html.matchAll(/href="tel:([^"]+)"/g)].map((match) => match[1]), numbers.map((number) => number.num));
  }

  // The research index claims to be the whole corpus. If a subject is added to
  // research/ and the index does not grow with it, the surface is quietly
  // lying about its own size — so the counts are checked against the corpus,
  // not against whatever the pages happen to say.
  const corpusDomains = new Set(ALL_BIB.map((entry) => entry.domain));
  if (RESEARCH_DOMAINS.length !== corpusDomains.size) problems.push(`Research index covers ${RESEARCH_DOMAINS.length} subjects, corpus has ${corpusDomains.size}`);
  if (RESEARCH_DOMAINS.reduce((n, subject) => n + subject.entries.length, 0) !== ALL_BIB.length) {
    problems.push('Research index entries do not sum to the corpus');
  }
  for (const { id } of LANGS) {
    const index = pages.get(`/${id}/research/`);
    if (!index) { problems.push(`/${id}/research/ missing`); continue; }
    for (const subject of RESEARCH_DOMAINS) {
      if (!index.html.includes(researchHref(id, subject.domain))) problems.push(`/${id}/research/ does not link ${subject.domain}`);
      const page = pages.get(researchHref(id, subject.domain));
      if (!page) { problems.push(`${researchHref(id, subject.domain)} missing`); continue; }
      const listed = (page.html.match(/<li id="[^"]+" class="bib">/g) || []).length;
      if (listed !== subject.entries.length) problems.push(`${researchHref(id, subject.domain)} lists ${listed} works, corpus has ${subject.entries.length}`);
    }
  }

  if (problems.length) {
    console.error(problems.join('\n'));
    process.exitCode = 1;
  } else {
    console.log(`check: ${pages.size} pages, valid navigation and source fragments, ${numbers.length} dial entries in each locale`);
  }
}

const { urls } = build();
if (CHECK) check(urls);
