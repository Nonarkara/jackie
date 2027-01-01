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
 *   content/videos.json               demonstration videos attached to cards
 *   research/*.md                     verified bibliographies
 *
 * Output
 *   dist/<lang>/...                   one real page per card, per language
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { attachDoors } from './src/doors-build.mjs';
import { gameLobby } from './tools/game-lobby.mjs';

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
 *    %%front   title / say / run / do: (list) / figure / figure_alt
 *    %%back    markdown
 *    %%sources list of bibliography keys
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
  mechanics: { en: 'Balance', th: 'การทรงตัว', zh: '平衡', ja: 'バランス', ko: '균형' },
  bystander: { en: 'Bystander help', th: 'การช่วยคนอื่น', zh: '旁观者帮助', ja: '周囲の助け', ko: '주변의 도움' },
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
      // The same work can be verified in two domain files. Keep the first
      // listing so a published key still resolves to one bibliography entry.
      if (entries.some((e) => e.key === key)) continue;
      entries.push({ key, cite: rest, type: type.trim(), lang: lang.trim(), url, checked: checked.trim(), domain });
    }
  }
  return entries;
}

/** A citation carries *emphasis* for the work's title. Escape first, then
 *  turn the markers into real emphasis, so a title never shows its asterisks. */
const citeHtml = (text) => esc(text).replace(/\*([^*]+)\*/g, '<em>$1</em>');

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
      const first = cardIndex(tab.id)[0];
      if (tab.id === active) return `<span class="${cls}" aria-current="page">${inner}</span>`;
      if (!first) return `<span class="${cls}">${inner}</span>`;
      return `<a class="${cls}" href="${cardHref(lang, first)}">${inner}</a>`;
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
${bodyClass === 'is-learn is-practice' ? '<link rel="stylesheet" href="/assets/lobby.css">' : ''}
<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
</head>
<body class="lang-${lang}${activeTab ? ` tab-${activeTab}` : ''}${bodyClass ? ` ${bodyClass}` : ''}"${panic ? ' data-panic="1"' : ''}>
${body}
${footLangs}
${afterFoot}
<script src="/assets/rig.js" defer></script>
<script src="/assets/app.js" defer></script>
${bodyClass === 'is-learn is-practice' ? '<script src="/assets/lobby.js" defer></script>' : ''}
</body>
</html>
`;
}

/* ------------------------------------------------------------------ build */

const STR = JSON.parse(read(path.join(CONTENT, 'site.json')));
const OUTLINE = JSON.parse(read(path.join(CONTENT, 'outline.json')));
const VIDEOS = JSON.parse(read(path.join(CONTENT, 'videos.json'))).videos.filter((video) => video.resolved);
const AWAY = JSON.parse(read(path.join(CONTENT, 'away.json')));
if (AWAY.ways.length !== 100) throw new Error(`David vs Goliath needs 100 ways, found ${AWAY.ways.length}`);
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
const cardFile = (tab, slug, lang) => path.join(CONTENT, 'cards', tab, `${slug}.${lang}.card`);
const cardComplete = (tab, slug) => LANGS.every(({ id }) => exists(cardFile(tab, slug, id)));
const CARDS = OUTLINE.cards
  .filter((entry) => entry.status === 'ready' && cardComplete(entry.tab, entry.slug))
  .map((entry) => ({
    ...entry,
    title: Object.fromEntries(LANGS.map(({ id }) => [id, loadCard(entry.tab, entry.slug, id).front.title])),
  }));
if (!CARDS.length) throw new Error('No ready cards to publish');
const TABS = OUTLINE.tabs;
const cardIndex = (tabId) => CARDS.filter((c) => c.tab === tabId);
const outlineIndex = (tabId) => OUTLINE.cards.filter((c) => c.tab === tabId);
const cardHref = (lang, c) => `/${lang}/${c.tab}/${c.slug}/`;
const published = CARDS.map((c) => `${c.tab}/${c.slug}`);

function loadCard(tab, slug, lang) {
  const file = cardFile(tab, slug, lang);
  const card = parseCard(read(file));
  if (!card.front.title || !card.front.do?.length || !card.back.trim() || !card.sources.length) {
    throw new Error(`Incomplete card: ${tab}/${slug}.${lang}`);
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
for (const { id } of LANGS) {
  const about = read(path.join(CONTENT, 'pages', `about.${id}.md`));
  for (const [, key] of about.matchAll(/\[@([a-z0-9-]+)\]/gi)) sourceKeys.add(key);
}
for (const way of AWAY.ways) for (const key of way.sources) sourceKeys.add(key);
const DOORS = attachDoors({
  STR, LANGS, ORIGIN, CONTENT, VIDEOS, AWAY, CARDS,
  read, path, esc, t, md, shell, langSwitch, sourcesBlock: () => '', BIB_BY_KEY: new Map(),
});
for (const key of DOORS.collectSources()) sourceKeys.add(key);
const BIB = parseBibliography().filter((entry) => sourceKeys.has(entry.key));
const BIB_BY_KEY = new Map(BIB.map((entry) => [entry.key, entry]));
if (BIB.length !== BIB_BY_KEY.size) throw new Error('Duplicate published bibliography keys');
for (const key of sourceKeys) {
  if (!BIB_BY_KEY.has(key)) throw new Error(`Unknown published source: ${key}`);
}
const helpLink = (lang) => `<a class="ident-help" href="/${lang}/now/">${esc(string(lang, 'backToPanic'))}</a>`;

// Sources and About were reachable only from the home page, so a reader who
// landed on a tab or a prose page had no way to the evidence. The foot repeats
// the home page's two links and leaves out the page it is on.
const pageFoot = (lang, current) => {
  const s = (k) => t(STR.strings, lang)[k] ?? t(STR.strings, 'en')[k];
  const links = [['sources', s('sourcesTitle')], ['about', s('aboutTitle')]].filter(([id]) => id !== current);
  return `<footer class="foot">${links.map(([id, label]) => `<a href="/${lang}/${id}/">${esc(label)}</a>`).join('')}<p class="preview-note">${esc(s('previewNote'))}</p></footer>`;
};

/* ---- source list block shared by card pages ---- */
function sourcesBlock(lang, keys, counts, { notes = true } = {}) {
  const list = keys.map((k) => BIB_BY_KEY.get(k)).filter(Boolean);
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
    ).join('')}${notes ? `<span class="src-checked">${esc(s('checkedLabel'))}: ${esc(e.checked)}</span>` : ''}</li>`
  )
  .join('\n')}
</ol>
</section>`;
}

const DOORS_READY = attachDoors({
  STR, LANGS, ORIGIN, CONTENT, VIDEOS, AWAY, CARDS,
  read, path, esc, t, md, shell, langSwitch, sourcesBlock, BIB_BY_KEY,
});

/* ---- the action side of a card: say, do, run. Shared by the card page and
   the tab contents, so the contents show the same front the card does. ---- */
const frontHtml = (front, s) => `${front.when ? `<p class="card-when">${esc(front.when)}</p>` : ''}
    ${front.say ? `<p class="say"><span class="label">${esc(s('say'))}</span><span class="say-line">${esc(front.say)}</span></p>` : ''}
    ${
      front.do && front.do.length
        ? `<div class="do"><span class="label">${esc(s('do'))}</span><ol class="do-list">${front.do
            .map((d) => `<li>${esc(d)}</li>`)
            .join('')}</ol></div>`
        : ''
    }
    ${front.run ? `<p class="run"><span class="label">${esc(s('run'))}</span><span class="run-line">${esc(front.run)}</span></p>` : ''}`;

function videoBlock(lang, tab, slug, s) {
  const list = VIDEOS.filter((video) => video.cards.includes(`${tab}/${slug}`));
  if (!list.length) return '';
  return list.map((video) => `<figure class="demo demo-${esc(video.aspect)}" data-demo>
  <div class="demo-stage">
    <button type="button" class="demo-play" data-demo-play data-embed="${esc(video.embed)}" data-title="${esc(video.title)}">${esc(s('videoPlay'))}</button>
    <noscript><p><a class="demo-fallback" href="${esc(video.source)}">${esc(s('videoOpen'))}</a></p></noscript>
  </div>
  <figcaption class="demo-credit">${esc(s('videoCredit'))}: ${esc(video.uploader)}. <a class="demo-source" href="${esc(video.source)}">${esc(s('videoSource'))}</a></figcaption>
  <p class="demo-caption">${esc(t(video.caption, lang))}</p>
</figure>`).join('\n');
}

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
    <a href="/${lang}/practice/" hidden>${esc(s('chooseMission'))} →</a>
  </div>
</details>`;
}

/* ---- one card spread ---- */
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
  const fig = card.front.figure
    ? `<figure class="plate"><img src="/assets/figures/${esc(card.front.figure)}" alt="${esc(card.front.figure_alt || '')}" loading="lazy">${
        card.front.figure_caption ? `<figcaption>${esc(card.front.figure_caption)}</figcaption>` : ''
      }</figure>`
    : '';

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
  <section class="card${card.front.figure ? '' : ' no-figure'}" id="card" aria-labelledby="card-title">
    <h1 class="card-title" id="card-title" tabindex="-1">${esc(card.front.title || title)}</h1>
    ${frontHtml(card.front, s)}
    ${fig}
    ${videoBlock(lang, c.tab, c.slug, s)}
    ${panel ? practiceFlap(card.front, panel, lang, s) : ''}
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
    <h2 class="notes-title" id="notes-title" tabindex="-1">${esc(title)}</h2>
    <div class="notes-body">${notes}</div>
    ${sourcesBlock(lang, card.sources, citationCounts)}
  </section>
</main>
`;

  // The strip is fixed to the bottom of a phone screen but must come after the
  // language row in the document, or focus jumps from the top of the page to
  // the bottom and back up again.
  const afterFoot = `
<nav class="strip" aria-label="${esc(s('cardNavigation'))}">
  ${prev ? `<a class="step step-prev" href="${cardHref(lang, prev)}" aria-label="${esc(s('prevCard'))} · ${esc(t(prev.title, lang))}">${esc(s('prevCard'))}</a>` : '<span class="step step-none"></span>'}
  <a class="flip" href="#notes-title" data-flip aria-controls="notes"><span data-flip-to-notes>${esc(s('flipToEvidence'))}</span><span data-flip-to-card hidden>${esc(s('flipToCard'))}</span></a>
  ${next ? `<a class="step step-next" href="${cardHref(lang, next)}" aria-label="${esc(s('nextCard'))} · ${esc(t(next.title, lang))}">${esc(s('nextCard'))}</a>` : '<span class="step step-none"></span>'}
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
const tabSummary = (lang, tab) => tab.id === 'after' ? '' : t(tab.summary, lang);

/* ---- home ---- */
function homePage(lang) {
  const s = (k) => t(STR.strings, lang)[k] ?? t(STR.strings, 'en')[k];
  const total = CARDS.length;

  // The tab label heads its group; it is not a second link to the first card
  // underneath it, because a tab is a filter and not a place.
  const tabBlocks = TABS.map((tab) => {
    const planned = outlineIndex(tab.id);
    const ready = new Set(cardIndex(tab.id).map((c) => c.slug));
    const cards = planned.map((c) => {
      const title = esc(t(c.title, lang));
      if (ready.has(c.slug)) {
        return `<a class="tabrow-first" href="${cardHref(lang, c)}">${title}</a>`;
      }
      return `<span class="tabrow-planned">${title}<span class="tabrow-flag">${esc(s('plannedLabel'))}</span></span>`;
    }).join('');
    return `<li class="tabrow">
      <span class="tabrow-link">
        <span class="tabrow-label">${esc(t(tab.label, lang))}</span>
        ${tabSummary(lang, tab) ? `<span class="tabrow-sum">${esc(tabSummary(lang, tab))}</span>` : ''}
      </span>
      <div class="tabrow-cards">${cards}</div>
    </li>`;
  }).join('\n');

  const body = `
<header class="ident">
  <span class="brand">${esc(s('siteName'))}</span>
  <span class="ident-count">${total} ${esc(s('cardsLabel'))}</span>
  ${langSwitch(LANGS, lang, (l) => `/${l.id}/`)}
</header>
<main class="home">
  <section class="cover">
    <p class="cover-tag">${esc(s('tagline'))}</p>
    <h1 class="cover-title">${esc(s('heroHeadline'))}</h1>
    <p class="cover-lead">${esc(s('heroLead'))}</p>
    <a class="panic-cta" href="/${lang}/panic/">${esc(s('panicCta'))}</a>
    <p class="panic-hint">${esc(s('panicHint'))}</p>
  </section>
  <section class="index">
    <header class="index-head">
      <h2 class="index-title">${esc(s('tabsHeading'))}</h2>
      <a class="prep-link" href="/${lang}/away/">${esc(s('awayTitle'))}</a>
    <a class="prep-link" href="/${lang}/prepare/">${esc(s('prepTitle'))}</a>
    </header>
    <ul class="tabrows">
${tabBlocks}
    </ul>
  </section>
</main>
<footer class="foot foot-home">
  <a class="step" href="/${lang}/sources/">${esc(s('sourcesTitle'))} (${BIB.length})</a>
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

/* ---- the four illustrated missions ---- */
function practicePage(lang) {
  const s = (k) => string(lang, k);
  const href = (id) => `/${id}/practice/`;
  const lobby = gameLobby({
    lang, done: esc(s('rehearsalComplete')), cards: CARDS, plates: PRACTICE_PLATES, href: cardHref, esc,
    sceneCaption: (card, key) => key === 'exit' ? rehearsalLabels[lang].step
      : loadCard(card.tab, card.slug, lang).front.practice_frames[1],
  });
  return shell({
    lang, langs: LANGS,
    title: `${s('practiceLabel')} · ${s('siteName')}`,
    description: s('chooseMission'),
    body: `
<header class="ident">
  <a class="brand" href="/${lang}/">${esc(s('siteName'))}</a>
  <a class="ident-tab" href="/${lang}/learn/">${esc(DOORS_READY.ui(lang, 'backLearn'))}</a>
  ${helpLink(lang)}
  ${langSwitch(LANGS, lang, (l) => href(l.id))}
</header>
<main class="page">
  ${lobby}
</main>
${pageFoot(lang, 'practice')}`,
    canonical: `${ORIGIN}${href(lang)}`,
    hreflangs: LANGS.map((l) => ({ lang: l.id, href: `${ORIGIN}${href(l.id)}` })),
    bodyClass: 'is-learn is-practice',
    langHref: (l) => href(l.id),
  });
}

function prepPage(lang) {
  const s = (key) => string(lang, key);
  const href = (id) => `/${id}/prepare/`;
  const fields = [['exit', 'prepExit'], ['landmark', 'prepLandmark'], ['contact', 'prepContact']];
  const rows = fields.map(([name, key]) => `
    <div class="prep-row">
      <label class="prep-check">
        <input type="checkbox" data-prep-key="${name}-checked" aria-label="${esc(s('prepChecked') + ' · ' + s(key))}">
      </label>
      <div class="prep-line">
        <label for="prep-${name}">${esc(s(key))}</label>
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

/* ---- panic surface ---- */
function panicPage(lang) {
  const s = (k) => t(STR.strings, lang)[k] ?? t(STR.strings, 'en')[k];
  const card = parseCard(read(path.join(CONTENT, `panic.${lang}.card`)));
  if (!card.front.title || !card.front.do?.length) throw new Error(`Incomplete panic page: ${lang}`);
  const items = card.front.do.map((step, i) =>
    `<li class="pstep"><span class="pstep-n" aria-hidden="true">${i + 1}</span><span class="pstep-t">${esc(step)}</span></li>`
  ).join('\n');
  const body = `
<main class="panic">
  <div class="panic-body">
    <h1 class="panic-title">${esc(card.front.title)}</h1>
    <ol class="psteps" role="list">${items}</ol>
    ${card.front.run ? `<p class="panic-run">${esc(card.front.run)}</p>` : ''}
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
  <h1 class="panic-title">${esc(s('emergencyNumbersLabel'))}</h1>
  <p id="region-label">${esc(s('jurisdictionPrompt'))}</p>
  <nav class="jump" aria-labelledby="region-label">
    ${countries.map((c) => `<a href="#region-${esc(c.id)}">${esc(t(c.name, lang))}</a>`).join('')}
  </nav>
  <p>${esc(s('unlisted'))}</p>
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
          }<span class="bib-meta">${esc(e.type)}${e.lang ? ` · ${esc(e.lang)}` : ''} · ${esc(s('checkedLabel'))}: ${esc(e.checked)}</span></li>`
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

/* ---- long-form pages ---- */
function prosePage(lang, name) {
  const s = (k) => t(STR.strings, lang)[k] ?? t(STR.strings, 'en')[k];
  const src = read(path.join(CONTENT, 'pages', `${name}.${lang}.md`));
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

/* ---- David vs Goliath ---- */
const awayHref = (lang, slug) => `/${lang}/away/${slug}/`;
const awayGroupHref = (lang, id) => `/${lang}/away/g/${id}/`;

function awayIndex(lang) {
  const s = (k) => t(STR.strings, lang)[k] ?? t(STR.strings, 'en')[k];
  const groups = AWAY.groups.map((group) => {
    const n = AWAY.ways.filter((way) => way.group === group.id).length;
    return `<li><a class="away-link" href="${awayGroupHref(lang, group.id)}">${esc(t(group.label, lang))}<span class="away-count">${n}</span></a></li>`;
  }).join('');
  const body = `
<header class="ident">
  <a class="brand" href="/${lang}/">${esc(s('siteName'))}</a>
  <span class="ident-sep" aria-hidden="true">/</span>
  <span class="ident-tab">${esc(s('awayTitle'))}</span>
  ${helpLink(lang)}
  ${langSwitch(LANGS, lang, (l) => `/${l.id}/away/`)}
</header>
<main class="page away-index">
  <h1>${esc(t(AWAY.title, lang))}</h1>
  <p class="page-lead">${esc(t(AWAY.lead, lang))}</p>
  <p>${esc(s('awayCaveat'))}</p>
  <ol class="away-groups">${groups}</ol>
</main>
${pageFoot(lang, 'away')}`;
  return shell({
    lang, langs: LANGS, tabs: TABS,
    title: `${t(AWAY.title, lang)} · ${s('siteName')}`,
    description: t(AWAY.lead, lang),
    body,
    canonical: `https://jackie.nonarkara.org/${lang}/away/`,
    hreflangs: LANGS.map((l) => ({ lang: l.id, href: `https://jackie.nonarkara.org/${l.id}/away/` })),
    bodyClass: 'is-prose',
    langHref: (l) => `/${l.id}/away/`,
  });
}

function awayGroup(lang, group) {
  const s = (k) => t(STR.strings, lang)[k] ?? t(STR.strings, 'en')[k];
  const ways = AWAY.ways.filter((way) => way.group === group.id);
  const list = ways.map((way, i) => `<li><a class="away-link" href="${awayHref(lang, way.slug)}">${esc(t(way.title, lang))}</a></li>`).join('');
  const body = `
<header class="ident">
  <a class="brand" href="/${lang}/">${esc(s('siteName'))}</a>
  <span class="ident-sep" aria-hidden="true">/</span>
  <a class="ident-tab" href="/${lang}/away/">${esc(s('awayTitle'))}</a>
  ${helpLink(lang)}
  ${langSwitch(LANGS, lang, (l) => awayGroupHref(l.id, group.id))}
</header>
<main class="page">
  <h1>${esc(t(group.label, lang))}</h1>
  <figure class="plate"><img src="/assets/figures/away-${esc(group.id)}.svg" width="320" height="180" alt="${esc(s('awayFigure'))}"></figure>
  <ol class="away-groups">${list}</ol>
  <p><a class="away-link" href="/${lang}/away/">${esc(s('awayBack'))}</a></p>
</main>
${pageFoot(lang, 'away')}`;
  return shell({
    lang, langs: LANGS, tabs: TABS,
    title: `${t(group.label, lang)} · ${s('siteName')}`,
    description: t(AWAY.lead, lang),
    body,
    canonical: `https://jackie.nonarkara.org${awayGroupHref(lang, group.id)}`,
    hreflangs: LANGS.map((l) => ({ lang: l.id, href: `https://jackie.nonarkara.org${awayGroupHref(l.id, group.id)}` })),
    bodyClass: 'is-prose',
    langHref: (l) => awayGroupHref(l.id, group.id),
  });
}

function awayWay(lang, way) {
  const s = (k) => t(STR.strings, lang)[k] ?? t(STR.strings, 'en')[k];
  const idx = AWAY.ways.indexOf(way);
  const prev = AWAY.ways[idx - 1];
  const next = AWAY.ways[idx + 1];
  const citationCounts = new Map();
  const cites = way.sources.map((key) => `[@${key}]`).join(' ');
  const why = md(`${t(way.why, lang)} ${cites}`, { cites: way.sources, citationCounts });
  const group = AWAY.groups.find((item) => item.id === way.group);
  const body = `
<header class="ident">
  <a class="brand" href="/${lang}/">${esc(s('siteName'))}</a>
  <span class="ident-sep" aria-hidden="true">/</span>
  <a class="ident-tab" href="${awayGroupHref(lang, way.group)}">${esc(t(group.label, lang))}</a>
  <span class="ident-count">${idx + 1} / 100</span>
  ${helpLink(lang)}
  ${langSwitch(LANGS, lang, (l) => awayHref(l.id, way.slug))}
</header>
<main class="spread" id="spread">
  <section class="card" id="card" aria-labelledby="card-title">
    <h1 class="card-title" id="card-title" tabindex="-1">${esc(t(way.title, lang))}</h1>
    <p class="say"><span class="label">${esc(s('say'))}</span><span class="say-line">${esc(t(way.say, lang))}</span></p>
    <figure class="plate"><img src="/assets/figures/away-${esc(way.group)}.svg" width="320" height="180" alt="${esc(s('awayFigure'))}"></figure>
    <div class="do"><span class="label">${esc(s('do'))}</span><ol class="do-list">${way.do[lang].map((step) => `<li>${esc(step)}</li>`).join('')}</ol></div>
    ${videoBlock(lang, 'away', way.slug, s)}
  </section>
  <section class="notes" id="notes" aria-labelledby="notes-title">
    <h2 class="notes-title" id="notes-title" tabindex="-1">${esc(s('awayWhy'))}</h2>
    <div class="notes-body">${why}</div>
    <p class="legal-note">${esc(s('awayCaveat'))}</p>
    ${sourcesBlock(lang, way.sources, citationCounts)}
  </section>
</main>`;
  const afterFoot = `
<nav class="strip" aria-label="${esc(s('cardNavigation'))}">
  ${prev ? `<a class="step step-prev" href="${awayHref(lang, prev.slug)}">${esc(s('prevCard'))}</a>` : '<span class="step step-none"></span>'}
  <a class="flip" href="#notes-title" data-flip aria-controls="notes"><span data-flip-to-notes>${esc(s('flipToEvidence'))}</span><span data-flip-to-card hidden>${esc(s('flipToCard'))}</span></a>
  ${next ? `<a class="step step-next" href="${awayHref(lang, next.slug)}">${esc(s('nextCard'))}</a>` : '<span class="step step-none"></span>'}
</nav>`;
  return shell({
    lang, langs: LANGS, tabs: TABS,
    title: `${t(way.title, lang)} · ${s('siteName')}`,
    description: t(way.say, lang),
    body,
    afterFoot,
    canonical: `https://jackie.nonarkara.org${awayHref(lang, way.slug)}`,
    hreflangs: LANGS.map((l) => ({ lang: l.id, href: `https://jackie.nonarkara.org${awayHref(l.id, way.slug)}` })),
    bodyClass: 'is-card',
    langHref: (l) => awayHref(l.id, way.slug),
  });
}

/* ------------------------------------------------------------------ emit */

function build() {
  fs.rmSync(DIST, { recursive: true, force: true });
  ensureDir(DIST);

  DOORS_READY.emit(writeFile, DIST);

  for (const l of LANGS) {
    const lang = l.id;
    writeFile(path.join(DIST, lang, 'index.html'), DOORS_READY.homePage(lang));
    writeFile(path.join(DIST, lang, 'panic', 'index.html'), panicPage(lang));
    writeFile(path.join(DIST, lang, 'panic', 'numbers', 'index.html'), directoryPage(lang));
    writeFile(path.join(DIST, lang, 'sources', 'index.html'), sourcesPage(lang));
    writeFile(path.join(DIST, lang, 'about', 'index.html'), prosePage(lang, 'about'));
    writeFile(path.join(DIST, lang, 'prepare', 'index.html'), prepPage(lang));
    writeFile(path.join(DIST, lang, 'practice', 'index.html'), practicePage(lang));
    writeFile(path.join(DIST, lang, 'away', 'index.html'), awayIndex(lang));
    for (const group of AWAY.groups) {
      writeFile(path.join(DIST, lang, 'away', 'g', group.id, 'index.html'), awayGroup(lang, group));
    }
    for (const way of AWAY.ways) {
      writeFile(path.join(DIST, lang, 'away', way.slug, 'index.html'), awayWay(lang, way));
    }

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
  for (const f of ['styles.css', 'app.js', 'rig.js', 'lobby.css', 'lobby.js']) {
    if (exists(path.join(SRC, f))) fs.copyFileSync(path.join(SRC, f), path.join(DIST, 'assets', f));
  }
  if (exists(path.join(SRC, 'sw.js'))) fs.copyFileSync(path.join(SRC, 'sw.js'), path.join(DIST, 'sw.js'));
  const fonts = path.join(ROOT, 'assets', 'fonts');
  if (exists(fonts)) {
    ensureDir(path.join(DIST, 'assets', 'fonts'));
    for (const f of fs.readdirSync(fonts)) fs.copyFileSync(path.join(fonts, f), path.join(DIST, 'assets', 'fonts', f));
  }
  const figures = new Set(CARDS.flatMap((c) => LANGS.map((l) => loadCard(c.tab, c.slug, l.id).front.figure)).filter(Boolean));
  for (const group of AWAY.groups) figures.add(`away-${group.id}.svg`);
  for (const figure of figures) {
    ensureDir(path.join(DIST, 'assets', 'figures'));
    fs.copyFileSync(path.join(ROOT, 'assets', 'figures', figure), path.join(DIST, 'assets', 'figures', figure));
  }
  if (exists(path.join(SRC, 'fonts.css'))) fs.copyFileSync(path.join(SRC, 'fonts.css'), path.join(DIST, 'assets', 'fonts.css'));
  if (exists(path.join(SRC, 'favicon.svg'))) fs.copyFileSync(path.join(SRC, 'favicon.svg'), path.join(DIST, 'assets', 'favicon.svg'));

  fs.cpSync(path.join(ROOT, 'assets', 'rehearsals'), path.join(DIST, 'assets', 'rehearsals'), { recursive: true });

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
  const pages = new Map(urls.map((route) => {
    const html = read(path.join(DIST, route, 'index.html'));
    const ids = new Map();
    for (const [, id] of html.matchAll(/<[a-z][^<>]*?\sid="([^"]+)"/gi)) {
      ids.set(id, (ids.get(id) ?? 0) + 1);
    }
    return [route, { html, ids }];
  }));

  // Baseline defects that previously passed the build. The clean-path fixture
  // points at a card, because the tab contents pages these used to resolve to
  // are gone: a tab is a filter and the rail opens its first card.
  const spot = '/en/spot/pre-attack/';
  assert.match(internalLinkProblem('//en/run/', spot, pages), /off-origin/);
  assert.match(internalLinkProblem('#sources#fein-vossekuil-1999-assassination', spot, pages), /fragment/);
  assert.equal(internalLinkProblem('/en/run/choose-exit/', spot, pages), '');
  assert.equal(internalLinkProblem('#fein-vossekuil-1999-assassination', spot, pages), '');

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

  const ready = new Set(CARDS.map((card) => `${card.tab}/${card.slug}`));
  for (const way of AWAY.ways) ready.add(`away/${way.slug}`);
  if (!pages.has('/en/now/choke/')) problems.push('Help now is missing the front-choke situation');
  if (!pages.has('/en/someone/transit/')) problems.push('Help someone is missing the transit page');
  if (!pages.has('/en/learn/hold/')) problems.push('Learn is missing the hold chapter');
  for (const { id } of LANGS) {
    const learn = pages.get(`/${id}/learn/`).html;
    for (const route of [`/${id}/practice/`, `/${id}/learn/balance/`]) {
      if (!pages.has(route) || !learn.includes(`href="${route}"`)) problems.push(`${route} is missing or not linked from Learn`);
    }
    const starts = pages.get(`/${id}/practice/`).html.match(/#rehearsal-start/g) ?? [];
    if (starts.length !== 4) problems.push(`/${id}/practice/ has ${starts.length} missions, not 4`);
  }
  const choke = pages.get('/en/now/choke/');
  if (choke && !choke.html.includes('tel:1300')) problems.push('Front-choke Help now page is missing 1300');
  if (choke && !choke.html.includes('data-scene="choke"')) problems.push('Front-choke page is missing its animation');
  const home = pages.get('/en/');
  if (home && (!home.html.includes('/en/now/') || !home.html.includes('/en/someone/') || !home.html.includes('/en/learn/'))) {
    problems.push('Home is missing one of the three doors');
  }
  for (const video of VIDEOS) {
    if (!/^https:\/\//.test(video.source) || !/^https:\/\//.test(video.embed)) {
      problems.push(`Video ${video.id} is missing an https source or embed`);
    }
    for (const route of video.cards) {
      if (!ready.has(route)) problems.push(`Video ${video.id} points at unpublished card ${route}`);
    }
    for (const { id } of LANGS) {
      if (!video.caption?.[id]) problems.push(`Video ${video.id} missing ${id} caption`);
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

  if (problems.length) {
    console.error(problems.join('\n'));
    process.exitCode = 1;
  } else {
    console.log(`check: ${pages.size} pages, valid navigation and source fragments, ${numbers.length} dial entries in each locale`);
  }
}

const { urls } = build();
if (CHECK) check(urls);
