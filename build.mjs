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

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.join(ROOT, 'dist');
const CONTENT = path.join(ROOT, 'content');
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
    return `<sup class="cite"><a class="cite-link" href="${ctx.sourcesHref || '#sources'}#${esc(key)}" id="cite-${esc(key)}">${n}</a><span class="cite-num">${n}</span></sup>`;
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
        if (key === 'do') { list = []; front.do = list; if (val) list.push(val); }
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
      entries.push({ key, cite: rest, type: type.trim(), lang: lang.trim(), url, checked: checked.trim(), domain });
    }
  }
  return entries;
}

/* ------------------------------------------------------------------ shell */

const langSwitch = (langs, current, hrefFor) =>
  `<nav class="langs" aria-label="Language">${langs
    .map((l) =>
      l.id === current
        ? `<span class="lang is-current" lang="${l.id}" aria-current="true">${esc(l.native)}</span>`
        : `<a class="lang" lang="${l.id}" href="${hrefFor(l)}" hreflang="${l.id}">${esc(l.native)}</a>`
    )
    .join('')}</nav>`;

const tabsNav = (tabs, lang, active, prefix) =>
  `<nav class="tabs" aria-label="${esc(t(prefix + 'tabsHeading'))}">${tabs
    .map((tab) => {
      const cls = tab.id === active ? 'tab is-active' : 'tab';
      const inner = `<span class="tab-label">${esc(t(tab.label, lang))}</span>`;
      return tab.id === active
        ? `<span class="${cls}" aria-current="page">${inner}</span>`
        : `<a class="${cls}" href="${prefix === '' ? '/' : prefix}/${lang}/${tab.id}/">${inner}</a>`;
    })
    .join('')}</nav>`;

function shell({ lang, langs, title, description, body, activeTab = '', canonical, hreflangs = [], bodyClass = '', tabs = [], panic = false, langHref = (l) => `/${l.id}/` }) {
  const s = (k) => t(STR.strings, lang)[k] ?? t(STR.strings, 'en')[k] ?? k;
  // On a phone the identity band has no room for five 44px language targets,
  // so the switch is repeated at the foot. Same links, one source of truth.
  const footLangs = panic ? '' : `<div class="foot-langs">${langSwitch(langs, lang, langHref)}</div>`;
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
${canonical ? `<link rel="canonical" href="${esc(canonical)}">` : ''}
${hreflangs.map((h) => `<link rel="alternate" hreflang="${h.lang}" href="${esc(h.href)}">`).join('\n')}
<link rel="stylesheet" href="/assets/styles.css">
${exists(path.join(SRC, 'fonts.css')) ? '<link rel="stylesheet" href="/assets/fonts.css">' : ''}
<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
</head>
<body class="lang-${lang}${activeTab ? ` tab-${activeTab}` : ''}${bodyClass ? ` ${bodyClass}` : ''}"${panic ? ' data-panic="1"' : ''}>
${body}
${footLangs}
<script src="/assets/app.js" defer></script>
</body>
</html>
`;
}

/* ------------------------------------------------------------------ build */

const STR = JSON.parse(read(path.join(CONTENT, 'site.json')));
const OUTLINE = JSON.parse(read(path.join(CONTENT, 'outline.json')));
const LANGS = STR.languages;
const DEFAULT = STR.default;
const TABS = OUTLINE.tabs;
const CARDS = OUTLINE.cards;
const BIB = parseBibliography();
const BIB_BY_KEY = new Map(BIB.map((e) => [e.key, e]));

const cardIndex = (tabId) => CARDS.filter((c) => c.tab === tabId);
const cardHref = (lang, c) => `/${lang}/${c.tab}/${c.slug}/`;

function loadCard(tab, slug, lang) {
  const p = path.join(CONTENT, 'cards', tab, `${slug}.${lang}.card`);
  if (!exists(p)) return null;
  return parseCard(read(p));
}

const written = new Set();
for (const c of CARDS) {
  for (const l of LANGS) if (loadCard(c.tab, c.slug, l.id)) written.add(`${c.tab}/${c.slug}/${l.id}`);
}
const isWritten = (c, lang) => written.has(`${c.tab}/${c.slug}/${lang}`);

/* ---- source list block shared by card pages ---- */
function sourcesBlock(lang, keys) {
  const list = keys.map((k) => BIB_BY_KEY.get(k)).filter(Boolean);
  if (!list.length) return '';
  const s = (k) => t(STR.strings, lang)[k] ?? t(STR.strings, 'en')[k];
  return `<section class="sources" id="sources">
<h2 class="h-sources">${esc(s('sourcesLabel'))}</h2>
<ol class="source-list">
${list
  .map(
    (e) => `<li id="${esc(e.key)}"><span class="src-cite">${esc(e.cite)}</span>${
      e.url ? ` <a class="src-url" href="${esc(e.url)}" rel="noopener">${esc(e.url.replace(/^https?:\/\//, '').slice(0, 60))}</a>` : ''
    }<span class="src-checked">${esc(s('checkedLabel'))}: ${esc(e.checked)}</span></li>`
  )
  .join('\n')}
</ol>
</section>`;
}

/* ---- one card spread ---- */
function cardPage(lang, c, idx, list) {
  const s = (k) => t(STR.strings, lang)[k] ?? t(STR.strings, 'en')[k];
  const card = loadCard(c.tab, c.slug, lang);
  const title = t(c.title, lang);
  // neighbours are the nearest cards that actually exist in this language,
  // so the strip never points at a page that was never written
  const writtenIdx = list.map((x, i) => (isWritten(x, lang) ? i : -1)).filter((i) => i >= 0);
  const pos = writtenIdx.indexOf(idx);
  const prev = pos > 0 ? list[writtenIdx[pos - 1]] : null;
  const next = pos >= 0 && pos < writtenIdx.length - 1 ? list[writtenIdx[pos + 1]] : null;
  const n = idx + 1;
  const m = list.length;
  const fig = card.front.figure
    ? `<figure class="plate"><img src="/assets/figures/${esc(card.front.figure)}" alt="${esc(card.front.figure_alt || '')}" loading="lazy">${
        card.front.figure_caption ? `<figcaption>${esc(card.front.figure_caption)}</figcaption>` : ''
      }</figure>`
    : '';

  const body = `
<header class="ident">
  <a class="brand" href="/${lang}/">${esc(s('siteName'))}</a>
  <span class="ident-sep" aria-hidden="true">/</span>
  <a class="ident-tab" href="/${lang}/${c.tab}/">${esc(t(TABS.find((x) => x.id === c.tab).label, lang))}</a>
  <span class="ident-count">${esc(s('cardOf').replace('{n}', n).replace('{m}', m))}</span>
  ${langSwitch(LANGS, lang, (l) => (isWritten(c, l.id) ? cardHref(l.id, c) : `/${l.id}/${c.tab}/`))}
</header>
${tabsNav(TABS, lang, c.tab, '')}
<main class="spread" id="spread">
  <section class="card${card.front.figure ? '' : ' no-figure'}" id="card" aria-labelledby="card-title">
    <h1 class="card-title" id="card-title">${esc(card.front.title || title)}</h1>
    ${card.front.say ? `<p class="say"><span class="label">${esc(s('say'))}</span><span class="say-line">${esc(card.front.say)}</span></p>` : ''}
    ${
      card.front.do && card.front.do.length
        ? `<div class="do"><span class="label">${esc(s('do'))}</span><ol class="do-list">${card.front.do
            .map((d) => `<li>${esc(d)}</li>`)
            .join('')}</ol></div>`
        : ''
    }
    ${card.front.run ? `<p class="run"><span class="label">${esc(s('run'))}</span><span class="run-line">${esc(card.front.run)}</span></p>` : ''}
    ${fig}
  </section>
  <section class="notes" id="notes" aria-labelledby="notes-title">
    <h2 class="notes-title" id="notes-title">${esc(title)}</h2>
    <div class="notes-body">${md(card.back, { cites: card.sources, sourcesHref: '#sources' })}</div>
    <div class="pad">
      <label class="pad-label" for="pad">${esc(s('notesLabel'))}</label>
      <p class="pad-hint">${esc(s('notesHint'))}</p>
      <textarea id="pad" class="pad-area" data-key="${lang}/${c.tab}/${c.slug}" placeholder="${esc(s('notesPlaceholder'))}" rows="6"></textarea>
      <button type="button" class="pad-clear" data-clear>${esc(s('clearNotes'))}</button>
    </div>
    ${sourcesBlock(lang, card.sources)}
  </section>
</main>
<nav class="strip" aria-label="Card">
  ${prev ? `<a class="step step-prev" href="${cardHref(lang, prev)}">${esc(s('prevCard'))}: ${esc(t(prev.title, lang))}</a>` : '<span class="step step-none"></span>'}
  <button type="button" class="flip" data-flip aria-controls="spread"><span data-flip-to-notes>${esc(s('flipToNotes'))}</span><span data-flip-to-card hidden>${esc(s('flipToCard'))}</span></button>
  ${next ? `<a class="step step-next" href="${cardHref(lang, next)}">${esc(s('nextCard'))}: ${esc(t(next.title, lang))}</a>` : '<span class="step step-none"></span>'}
</nav>
`;

  return shell({
    lang, langs: LANGS, tabs: TABS,
    title: `${title} · ${s('siteName')}`,
    description: card.front.say || title,
    body,
    activeTab: c.tab,
    canonical: `https://jackie.nonarkara.org${cardHref(lang, c)}`,
    hreflangs: LANGS.filter((l) => isWritten(c, l.id)).map((l) => ({ lang: l.id, href: `https://jackie.nonarkara.org${cardHref(l.id, c)}` })),
    bodyClass: 'is-card',
    langHref: (l) => (isWritten(c, l.id) ? cardHref(l.id, c) : `/${l.id}/${c.tab}/`),
  });
}

/* ---- tab contents page ---- */
function tabPage(lang, tab) {
  const s = (k) => t(STR.strings, lang)[k] ?? t(STR.strings, 'en')[k];
  const list = cardIndex(tab.id);
  const rows = list
    .map((c, i) => {
      const ok = isWritten(c, lang);
      const num = String(i + 1).padStart(2, '0');
      return ok
        ? `<li class="row is-written"><a href="${cardHref(lang, c)}"><span class="row-num">${num}</span><span class="row-title">${esc(t(c.title, lang))}</span></a></li>`
        : `<li class="row is-planned"><span class="row-num">${num}</span><span class="row-title">${esc(t(c.title, lang))}</span><span class="row-flag">${esc(s('plannedLabel'))}</span></li>`;
    })
    .join('\n');

  const body = `
<header class="ident">
  <a class="brand" href="/${lang}/">${esc(s('siteName'))}</a>
  <span class="ident-sep" aria-hidden="true">/</span>
  <span class="ident-tab">${esc(t(tab.label, lang))}</span>
  <span class="ident-count">${list.length} ${esc(s('cardsLabel'))}</span>
  ${langSwitch(LANGS, lang, (l) => `/${l.id}/${tab.id}/`)}
</header>
${tabsNav(TABS, lang, tab.id, '')}
<main class="page">
  <header class="page-head">
    <h1 class="page-title">${esc(t(tab.label, lang))}</h1>
    <p class="page-lead">${esc(t(tab.summary, lang))}</p>
    <p class="note">${esc(s('skeletonNote'))}</p>
  </header>
  <div class="page-body">
    <ol class="rows">
${rows}
    </ol>
  </div>
</main>
`;

  return shell({
    lang, langs: LANGS, tabs: TABS,
    title: `${t(tab.label, lang)} · ${s('siteName')}`,
    description: t(tab.summary, lang),
    body,
    activeTab: tab.id,
    canonical: `https://jackie.nonarkara.org/${lang}/${tab.id}/`,
    hreflangs: LANGS.map((l) => ({ lang: l.id, href: `https://jackie.nonarkara.org/${l.id}/${tab.id}/` })),
    bodyClass: 'is-index',
    langHref: (l) => `/${l.id}/${tab.id}/`,
  });
}

/* ---- home ---- */
function homePage(lang) {
  const s = (k) => t(STR.strings, lang)[k] ?? t(STR.strings, 'en')[k];
  const total = CARDS.length;
  const done = CARDS.filter((c) => isWritten(c, lang)).length;

  const tabBlocks = TABS.map((tab) => {
    const list = cardIndex(tab.id);
    const first = list.find((c) => isWritten(c, lang));
    return `<li class="tabrow">
      <a class="tabrow-link" href="/${lang}/${tab.id}/">
        <span class="tabrow-label">${esc(t(tab.label, lang))}</span>
        <span class="tabrow-sum">${esc(t(tab.summary, lang))}</span>
        <span class="tabrow-count">${list.length} ${esc(s('cardsLabel'))}</span>
      </a>
      ${first ? `<a class="tabrow-first" href="${cardHref(lang, first)}">${esc(t(first.title, lang))}</a>` : ''}
    </li>`;
  }).join('\n');

  const body = `
<header class="ident">
  <span class="brand">${esc(s('siteName'))}</span>
  <span class="ident-count">${done}/${total} ${esc(s('cardsLabel'))}</span>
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
    <h2 class="index-title">${esc(s('tabsHeading'))}</h2>
    <ul class="tabrows">
${tabBlocks}
    </ul>
    <p class="note">${esc(s('skeletonNote'))}</p>
  </section>
</main>
<footer class="foot foot-home">
  <a class="step" href="/${lang}/sources/">${esc(s('sourcesTitle'))} (${BIB.length})</a>
  <a class="step" href="/${lang}/about/">${esc(s('aboutTitle'))}</a>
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

/* ---- panic surface ---- */
function panicPage(lang) {
  const s = (k) => t(STR.strings, lang)[k] ?? t(STR.strings, 'en')[k];
  const p = path.join(CONTENT, `panic.${lang}.card`);
  const fallback = path.join(CONTENT, `panic.${DEFAULT}.card`);
  const card = parseCard(read(exists(p) ? p : fallback));
  const items = (card.front.do || []).map((d, i) => `<li class="pstep"><span class="pstep-n">${i + 1}</span><span class="pstep-t">${esc(d)}</span></li>`).join('\n');

  // Every number in site.json is drawn. A number that exists in the data but
  // never reaches the screen is a number nobody can dial.
  const countries = STR.emergency.countries
    .map((c) => {
      const nums = c.numbers
        .map(
          (n) =>
            `<a class="enum" href="tel:${esc(n.num)}"><span class="enum-num">${esc(n.num)}</span><span class="enum-label">${esc(t(n.label, lang))}</span></a>`
        )
        .join('');
      return `<li class="ecountry"><span class="ecountry-name">${esc(t(c.name, lang))}</span><span class="enums">${nums}</span></li>`;
    })
    .join('\n');

  const body = `
<main class="panic">
  <h1 class="panic-title">${esc(card.front.title || s('panicTitle'))}</h1>
  <ol class="psteps">
${items}
  </ol>
  ${card.front.run ? `<p class="panic-run">${esc(card.front.run)}</p>` : ''}
  <section class="pbox">
    <button type="button" class="pbtn" data-locate data-locating="${esc(s('locating'))}" data-denied="${esc(s('locationDenied'))}">${esc(s('whereAmI'))}</button>
    <p class="pout" data-locate-out aria-live="polite"></p>
  </section>
  <section class="pbox">
    <h2 class="pbox-title">${esc(s('emergencyNumbersLabel'))}</h2>
    <ul class="ecountries">
${countries}
    </ul>
  </section>
  <div class="panic-foot">
    <a href="/${lang}/">${esc(s('panicExit'))}</a>
    ${langSwitch(LANGS, lang, (l) => `/${l.id}/panic/`)}
  </div>
</main>
`;

  return shell({
    lang, langs: LANGS, tabs: TABS,
    title: s('panicTitle'),
    description: s('panicHint'),
    body,
    canonical: `https://jackie.nonarkara.org/${lang}/panic/`,
    hreflangs: LANGS.map((l) => ({ lang: l.id, href: `https://jackie.nonarkara.org/${l.id}/panic/` })),
    bodyClass: 'is-panic',
    panic: true,
  });
}

/* ---- sources ---- */
function sourcesPage(lang) {
  const s = (k) => t(STR.strings, lang)[k] ?? t(STR.strings, 'en')[k];
  const domains = [...new Set(BIB.map((e) => e.domain))];
  const groups = domains
    .map((d) => {
      const rows = BIB.filter((e) => e.domain === d)
        .map(
          (e) => `<li id="${esc(e.key)}" class="bib"><span class="bib-cite">${esc(e.cite)}</span>${
            e.url ? ` <a class="bib-url" href="${esc(e.url)}" rel="noopener">${esc(e.url.replace(/^https?:\/\//, '').slice(0, 70))}</a>` : ''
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
  <span class="ident-count">${esc(s('sourcesCount').replace('{n}', BIB.length))}</span>
  ${langSwitch(LANGS, lang, (l) => `/${l.id}/sources/`)}
</header>
<main class="page page-wide">
  <header class="page-head">
    <h1 class="page-title">${esc(s('sourcesTitle'))}</h1>
    <p class="page-lead">${esc(s('sourcesLead'))}</p>
    <nav class="jump">${domains.map((d) => `<a href="#d-${esc(d)}">${esc(t(DOMAIN_LABELS[d] || { en: d }, lang))}</a>`).join('')}</nav>
  </header>
  <div class="page-body">
${groups}
  </div>
</main>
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
  const p = path.join(CONTENT, 'pages', `${name}.${lang}.md`);
  const fb = path.join(CONTENT, 'pages', `${name}.${DEFAULT}.md`);
  const src = read(exists(p) ? p : fb);
  const title = (src.match(/^#\s+(.*)$/m) || [])[1] || name;
  const body = `
<header class="ident">
  <a class="brand" href="/${lang}/">${esc(s('siteName'))}</a>
  <span class="ident-sep" aria-hidden="true">/</span>
  <span class="ident-tab">${esc(title)}</span>
  ${langSwitch(LANGS, lang, (l) => `/${l.id}/${name}/`)}
</header>
<main class="page">
${md(src, { cites: [], sourcesHref: `/${lang}/sources/` })}
</main>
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

/* ------------------------------------------------------------------ emit */

function build() {
  fs.rmSync(DIST, { recursive: true, force: true });
  ensureDir(DIST);

  for (const l of LANGS) {
    const lang = l.id;
    writeFile(path.join(DIST, lang, 'index.html'), homePage(lang));
    writeFile(path.join(DIST, lang, 'panic', 'index.html'), panicPage(lang));
    writeFile(path.join(DIST, lang, 'sources', 'index.html'), sourcesPage(lang));
    writeFile(path.join(DIST, lang, 'about', 'index.html'), prosePage(lang, 'about'));

    for (const tab of TABS) {
      writeFile(path.join(DIST, lang, tab.id, 'index.html'), tabPage(lang, tab));
      const list = cardIndex(tab.id);
      list.forEach((c, i) => {
        if (!isWritten(c, lang)) return;
        writeFile(path.join(DIST, lang, tab.id, c.slug, 'index.html'), cardPage(lang, c, i, list));
      });
    }
  }

  // root: the reader's language, decided by the browser; English without JS
  writeFile(
    path.join(DIST, 'index.html'),
    `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Jackie</title>
<link rel="canonical" href="https://jackie.nonarkara.org/${DEFAULT}/">
${LANGS.map((l) => `<link rel="alternate" hreflang="${l.id}" href="https://jackie.nonarkara.org/${l.id}/">`).join('\n')}
<script>
(function(){
  var want = (navigator.language || 'en').toLowerCase().slice(0,2);
  var map = {en:1, th:1, zh:1, ja:1, ko:1};
  var target = map[want] ? want : '${DEFAULT}';
  if (target !== '${DEFAULT}') location.replace('/' + target + '/');
})();
</script>
</head><body>
<p><a href="/${DEFAULT}/">Jackie</a></p>
<ul>${LANGS.map((l) => `<li><a href="/${l.id}/" lang="${l.id}">${esc(l.native)}</a></li>`).join('')}</ul>
</body></html>`
  );

  // assets
  ensureDir(path.join(DIST, 'assets'));
  for (const f of ['styles.css', 'app.js']) {
    if (exists(path.join(SRC, f))) fs.copyFileSync(path.join(SRC, f), path.join(DIST, 'assets', f));
  }
  const fonts = path.join(ROOT, 'assets', 'fonts');
  if (exists(fonts)) {
    ensureDir(path.join(DIST, 'assets', 'fonts'));
    for (const f of fs.readdirSync(fonts)) fs.copyFileSync(path.join(fonts, f), path.join(DIST, 'assets', 'fonts', f));
  }
  const figs = path.join(ROOT, 'assets', 'figures');
  if (exists(figs)) {
    ensureDir(path.join(DIST, 'assets', 'figures'));
    for (const f of fs.readdirSync(figs)) fs.copyFileSync(path.join(figs, f), path.join(DIST, 'assets', 'figures', f));
  }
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
  writeFile(path.join(DIST, 'robots.txt'), 'User-agent: *\nAllow: /\nSitemap: https://jackie.nonarkara.org/sitemap.xml\n');

  const pages = urls.length;
  console.log(`built ${pages} pages, ${BIB.length} bibliography entries, ${written.size} written cards`);
  return { urls, pages };
}

/* ------------------------------------------------------------------ check */

function check() {
  const problems = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith('.html')) {
        const html = read(p);
        for (const m of html.matchAll(/(?:href|src)="(\/[^"#]*)/g)) {
          const href = m[1];
          if (href.startsWith('/assets/')) {
            if (!exists(path.join(DIST, href.slice(1)))) problems.push(`${path.relative(DIST, p)} -> missing asset ${href}`);
            continue;
          }
          const target = path.join(DIST, href.replace(/\/$/, ''), 'index.html');
          if (!exists(target) && !exists(path.join(DIST, href.slice(1)))) problems.push(`${path.relative(DIST, p)} -> dead link ${href}`);
        }
        for (const m of html.matchAll(/<img [^>]*alt=""/g)) problems.push(`${path.relative(DIST, p)} -> image with empty alt`);
        for (const m of html.matchAll(/\[@([a-z0-9-]+)\]/gi)) problems.push(`${path.relative(DIST, p)} -> unresolved citation ${m[1]}`);
      }
    }
  };
  walk(DIST);

  // every citation key used on a page must resolve to a bibliography entry
  for (const c of CARDS) {
    for (const l of LANGS) {
      const card = loadCard(c.tab, c.slug, l.id);
      if (!card) continue;
      for (const k of card.sources) if (!BIB_BY_KEY.has(k)) problems.push(`card ${c.tab}/${c.slug}.${l.id} -> unknown source key ${k}`);
      for (const k of card.back.matchAll(/\[@([a-z0-9-]+)\]/gi)) {
        if (!BIB_BY_KEY.has(k[1])) problems.push(`card ${c.tab}/${c.slug}.${l.id} -> unknown citation ${k[1]}`);
      }
    }
  }

  if (problems.length) {
    console.error(`\n${problems.length} problem(s):`);
    for (const p of problems.slice(0, 60)) console.error('  ' + p);
    process.exit(1);
  }
  console.log('check: no dead links, no unresolved citations, no empty alt text');
}

const result = build();
if (CHECK) check();
