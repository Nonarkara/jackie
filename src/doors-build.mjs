/**
 * Three-door pages: Help now, Help someone, Learn.
 * Called from build.mjs with the shared helpers.
 */

import { mechanicsPlate } from './figures/mechanics.mjs';

export function attachDoors(ctx) {
  const {
    STR, LANGS, ORIGIN, CONTENT, VIDEOS, AWAY, CARDS,
    read, path, esc, t, md, shell, langSwitch, sourcesBlock, BIB_BY_KEY,
  } = ctx;

  const SYSTEM = JSON.parse(read(path.join(CONTENT, 'system.json')));
  const NEW = JSON.parse(read(path.join(CONTENT, 'new-moves.json')));
  const SOMEONE = JSON.parse(read(path.join(CONTENT, 'someone.json')));
  const UI = JSON.parse(read(path.join(CONTENT, 'ui.json')));
  const WHY = JSON.parse(read(path.join(CONTENT, 'why.json')));
  const WHY_SOURCES = JSON.parse(read(path.join(CONTENT, 'why-sources.json')));
  const WHY_CHAPTER = JSON.parse(read(path.join(CONTENT, 'why-chapter.json')));
  const MECH = JSON.parse(read(path.join(CONTENT, 'mechanics.json')));
  const WHY_BY_ID = new Map(WHY_SOURCES.map((row) => [row.id, row]));
  const NEW_BY_ID = new Map(NEW.moves.map((m) => [m.id, m]));
  const ITEM_BY_ID = new Map(SYSTEM.items.map((item) => [item.id, item]));
  const ui = (lang, key) => UI[lang]?.[key] ?? UI.en[key];
  const s = (lang, key) => STR.strings[lang][key] ?? STR.strings.en[key];

  const lessonSlug = (id) => id.replace(':', '-').replace('/', '-');
  const lessonHref = (lang, id) => `/${lang}/learn/m/${lessonSlug(id)}/`;

  function parseCardFile(tab, slug, lang) {
    const text = read(path.join(CONTENT, 'cards', tab, `${slug}.${lang}.card`));
    const sections = {};
    let name = null;
    let buf = [];
    for (const line of text.split('\n')) {
      const m = line.match(/^%%(\w+)\s*$/);
      if (m) {
        if (name) sections[name] = buf.join('\n');
        name = m[1];
        buf = [];
      } else if (name) buf.push(line);
    }
    if (name) sections[name] = buf.join('\n');
    const front = { do: [] };
    let list = null;
    for (const line of (sections.front || '').split('\n')) {
      const listItem = line.match(/^\s*-\s+(.*)$/);
      const kv = line.match(/^(\w+):\s*(.*)$/);
      if (listItem && list) { list.push(listItem[1].trim()); continue; }
      if (kv) {
        if (kv[1] === 'do') { list = []; front.do = list; }
        else { front[kv[1]] = kv[2].trim(); list = null; }
      }
    }
    return {
      front,
      back: sections.back || '',
      sources: (sections.sources || '').split('\n').map((l) => l.replace(/^\s*-\s*/, '').trim()).filter(Boolean),
    };
  }

  function resolveMove(id, lang) {
    const item = ITEM_BY_ID.get(id);
    if (!item) throw new Error(`Unknown move ${id}`);
    if (item.kind === 'new') {
      const move = NEW_BY_ID.get(item.ref);
      return {
        item,
        title: t(move.title, lang),
        say: t(move.say, lang),
        steps: move.do[lang] || move.do.en,
        dont: t(move.dont, lang),
        why: t(move.why, lang),
        law: t(move.law, lang),
        after: t(move.after, lang),
        sources: move.sources,
        animation: move.animation,
        extraCalls: move.extraCalls || [],
        fullHref: null,
        videos: [],
      };
    }
    if (item.kind === 'card') {
      const [tab, slug] = item.ref.split('/');
      const card = parseCardFile(tab, slug, lang);
      return {
        item,
        title: card.front.title || t(item.title, lang),
        say: card.front.say || '',
        steps: (card.front.do || []).slice(0, 3),
        dont: '',
        why: card.front.run || '',
        law: '',
        after: '',
        sources: card.sources,
        animation: item.animation,
        extraCalls: [],
        fullHref: `/${lang}/${tab}/${slug}/`,
        videos: VIDEOS.filter((video) => video.cards.includes(item.ref)),
      };
    }
    const way = AWAY.ways.find((w) => w.slug === item.ref);
    return {
      item,
      title: t(way.title, lang),
      say: t(way.say, lang),
      steps: way.do[lang] || way.do.en,
      dont: '',
      why: t(way.why, lang),
      law: '',
      after: '',
      sources: way.sources,
      animation: item.animation,
      extraCalls: [],
      fullHref: `/${lang}/away/${way.slug}/`,
      videos: VIDEOS.filter((video) => video.cards.includes(`away/${way.slug}`)),
    };
  }

  const ARROW = '<svg class="way-arrow" viewBox="0 0 24 16" aria-hidden="true"><path d="M1 8h16M12 2l8 6-8 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square"/></svg>';

  function sign(lang, texts, tag = 'span') {
    const primaryLang = lang;
    const primary = texts[lang] || texts.en;
    const pairs = [];
    if (lang !== 'th' && texts.th) pairs.push(['th', texts.th]);
    if (lang !== 'en' && texts.en) pairs.push(['en', texts.en]);
    return `<${tag} class="sign"><span class="sign-primary" lang="${primaryLang}">${esc(primary)}</span>${pairs.map(([id, text]) => `<span class="sign-pair" lang="${id}">${esc(text)}</span>`).join('')}</${tag}>`;
  }

  function uiTexts(key) {
    return Object.fromEntries(LANGS.map(({ id }) => [id, ui(id, key)]));
  }

  function ident(lang, here, backHref, backLabel) {
    const back = backHref ? `<a class="ident-back" href="${backHref}">${esc(backLabel)}</a>` : '';
    return `<header class="ident">
  <a class="brand" href="/${lang}/">${ARROW}${esc(s(lang, 'siteName'))}</a>
  ${back}
  ${langSwitch(LANGS, lang, (l) => here(l.id))}
</header>`;
  }

  function callRow(lang, extra = []) {
    const th = STR.emergency.countries.find((c) => c.id === 'th');
    const nums = th.numbers.map((n) => ({
      num: n.num,
      label: t(n.label, lang),
      labels: n.label,
    }));
    if (extra.includes('1300')) {
      nums.push({
        num: '1300',
        label: {
          en: 'Violence support',
          th: 'ความรุนแรง',
          zh: '暴力支援',
          ja: '暴力の相談',
          ko: '폭력 지원',
        }[lang] || 'Violence support',
        labels: {
          en: 'Violence support',
          th: 'ความรุนแรง',
          zh: '暴力支援',
          ja: '暴力の相談',
          ko: '폭력 지원',
        },
      });
    }
    return `<div class="call-strip">
  ${nums.map((n) => `<a class="call" href="tel:${esc(n.num)}"><span class="call-num">${esc(n.num)}</span><span class="call-label">${sign(lang, n.labels || { [lang]: n.label })}</span></a>`).join('\n  ')}
</div>
<p class="call-note">${esc(ui(lang, 'giveLocation'))} <a href="/${lang}/panic/numbers/">${esc(ui(lang, 'moreNumbers'))}</a></p>`;
  }

  function rigBlock(lang, move, { compact = false } = {}) {
    const scene = move.animation || 'still';
    const pending = !move.animation;
    const steps = move.steps.map((step, i) => {
      const texts = { [lang]: step };
      if (move.item) {
        for (const id of ['en', 'th']) {
          if (id !== lang) texts[id] = resolveMove(move.item.id, id).steps[i] || step;
        }
      }
      if (compact) return `<li><button type="button" class="seq-step seq-num" data-rig-step aria-pressed="false"><span class="seq-n">${i + 1}</span></button></li>`;
      return `<li><button type="button" class="seq-step" data-rig-step aria-pressed="false"><span class="seq-n">${i + 1}</span>${sign(lang, texts)}</button></li>`;
    }).join('');
    const current = compact ? `<p class="seq-now" data-rig-now>${sign(lang, (() => { const texts = { [lang]: move.steps[0] }; if (move.item) for (const id of ['en','th']) if (id !== lang) texts[id] = resolveMove(move.item.id, id).steps[0]; return texts; })())}</p>` : '';
    const stepPayload = compact ? esc(JSON.stringify(move.steps.map((_, i) => {
      const texts = { [lang]: move.steps[i] };
      if (move.item) for (const id of ['en', 'th']) if (id !== lang) texts[id] = resolveMove(move.item.id, id).steps[i];
      return texts;
    }))) : '';
    return `<section class="rig-box" data-rig data-scene="${esc(scene)}" data-label="${esc(move.title)}"${compact ? ` data-steps="${stepPayload}" data-lang="${lang}"` : ''}>
  <div class="rig-stage" data-rig-stage></div>
  <p class="legend"><span class="legend-you"></span>${sign(lang, uiTexts('legendYou'))} <span class="legend-other"></span>${sign(lang, uiTexts('legendOther'))} <button type="button" class="rig-pause" data-rig-pause data-pause="${esc(ui(lang, 'pause'))}" data-play="${esc(ui(lang, 'play'))}">${esc(ui(lang, 'pause'))}</button></p>
  <ol class="seq${compact ? ' seq-compact' : ''}">${steps}</ol>
  ${current}
  ${pending ? `<p class="rig-note">${esc(ui(lang, 'animationPending'))}</p>` : ''}
  <noscript><p>${esc(ui(lang, 'staticNote'))}</p></noscript>
</section>`;
  }

  function videoBits(lang, videos) {
    if (!videos.length) return '';
    return videos.map((video) => `<figure class="demo demo-${esc(video.aspect)}" data-demo>
  <p class="demo-label">${esc(ui(lang, 'watchDemo'))}</p>
  <div class="demo-stage">
    <button type="button" class="demo-play" data-demo-play data-embed="${esc(video.embed)}" data-title="${esc(video.title)}">${esc(s(lang, 'videoPlay'))}</button>
    <noscript><p><a class="demo-fallback" href="${esc(video.source)}">${esc(s(lang, 'videoOpen'))}</a></p></noscript>
  </div>
  <figcaption class="demo-credit">${esc(s(lang, 'videoCredit'))}: ${esc(video.uploader)}. <a class="demo-source" href="${esc(video.source)}">${esc(s(lang, 'videoSource'))}</a></figcaption>
  <p class="demo-caption">${esc(t(video.caption, lang))}</p>
</figure>`).join('\n');
  }

  function moveArticle(lang, move, { urgent = false } = {}) {
    const citationCounts = new Map();
    const whyHtml = move.why ? md(move.why, { cites: move.sources, citationCounts, sourcesHref: `/${lang}/sources/` }) : '';
    const sayTexts = { [lang]: move.say };
    if (move.say && move.item) {
      for (const id of ['en', 'th']) if (id !== lang) sayTexts[id] = resolveMove(move.item.id, id).say;
    }
    const titleTexts = { [lang]: move.title };
    if (move.item) {
      for (const id of ['en', 'th']) if (id !== lang) titleTexts[id] = resolveMove(move.item.id, id).title;
    }
    const say = move.say ? `<blockquote class="say-line">${sign(lang, sayTexts)}</blockquote>` : '';
    return `<article class="lesson${urgent ? ' lesson-urgent' : ''}">
  <h1 class="lesson-title">${sign(lang, titleTexts, 'span')}</h1>
  ${rigBlock(lang, move, { compact: urgent })}
  ${say}
  ${urgent ? callRow(lang, move.extraCalls) : ''}
  ${urgent ? `<ol class="seq seq-read">${move.steps.map((step, i) => {
    const texts = { [lang]: step };
    if (move.item) for (const id of ['en', 'th']) if (id !== lang) texts[id] = resolveMove(move.item.id, id).steps[i];
    return `<li><span class="seq-n">${i + 1}</span>${sign(lang, texts)}</li>`;
  }).join('')}</ol>` : ''}
  ${move.dont ? `<p class="dont">${esc(move.dont)}</p>` : ''}
  ${whyWorksBlock(lang, move)}
  ${move.why ? `<section class="why"><h2>${esc(ui(lang, 'whyThis'))}</h2>${whyHtml}</section>` : ''}
  ${move.law ? `<p class="law">${esc(move.law)}</p>` : ''}
  ${move.after ? `<p class="after">${esc(move.after)}</p>` : ''}
  ${move.fullHref ? `<p><a class="way-link" href="${esc(move.fullHref)}">${ARROW}${esc(move.item.kind === 'card' ? ui(lang, 'fullCard') : ui(lang, 'fullWay'))}</a></p>` : ''}
  ${videoBits(lang, move.videos)}
  ${sourcesBlock(lang, move.sources, citationCounts)}
</article>`;
  }

  function homePage(lang) {
    const body = `
${ident(lang, (id) => `/${id}/`)}
<main class="doors">
  <h1 class="doors-title">${sign(lang, Object.fromEntries(LANGS.map(({ id }) => [id, s(id, 'heroHeadline')])))}</h1>
  <section class="rig-box home-demo" data-rig data-scene="away" data-label="${esc(s(lang, 'heroHeadline'))}">
    <div class="rig-stage" data-rig-stage></div>
    <noscript><p>${esc(ui(lang, 'staticNote'))}</p></noscript>
  </section>
  <nav class="door-list" aria-label="${esc(s(lang, 'siteName'))}">
    <a class="door door-now" href="/${lang}/now/">
      ${ARROW}<span class="door-name">${sign(lang, uiTexts('helpNow'))}</span>
    </a>
    <a class="door" href="/${lang}/someone/">
      ${ARROW}<span class="door-name">${sign(lang, uiTexts('helpSomeone'))}</span>
    </a>
    <a class="door" href="/${lang}/learn/">
      ${ARROW}<span class="door-name">${sign(lang, uiTexts('learn'))}</span>
    </a>
  </nav>
</main>
<footer class="foot">
  <a href="/${lang}/sources/">${sign(lang, Object.fromEntries(LANGS.map(({ id }) => [id, s(id, 'sourcesTitle')])))}</a>
  <a href="/${lang}/about/">${sign(lang, Object.fromEntries(LANGS.map(({ id }) => [id, s(id, 'aboutTitle')])))}</a>
  <p class="preview-note">${esc(s(lang, 'previewNote'))}</p>
</footer>`;
    return shell({
      lang, langs: LANGS,
      title: `${s(lang, 'siteName')} · ${s(lang, 'tagline')}`,
      description: s(lang, 'heroLead'),
      body,
      canonical: `${ORIGIN}/${lang}/`,
      hreflangs: LANGS.map((l) => ({ lang: l.id, href: `${ORIGIN}/${l.id}/` })),
      bodyClass: 'is-doors',
      langHref: (l) => `/${l.id}/`,
    });
  }

  function nowIndex(lang) {
    const rows = SYSTEM.helpNow.map((sit) => {
      const move = resolveMove(sit.move, lang);
      const titles = { [lang]: move.title };
      for (const id of ['en', 'th']) if (id !== lang) titles[id] = resolveMove(sit.move, id).title;
      return `<li><a class="pick" href="/${lang}/now/${esc(sit.id)}/">${ARROW}${sign(lang, titles)}</a></li>`;
    }).join('');
    const body = `
${ident(lang, (id) => `/${id}/now/`, `/${lang}/`, ui(lang, 'backHome'))}
<main class="now">
  <h1 class="now-title">${sign(lang, uiTexts('pickSituation'))}</h1>
  <ol class="picks">${rows}</ol>
  ${callRow(lang)}
  <div class="now-tools">
    <button type="button" class="dim-toggle" data-dim data-on="${esc(ui(lang, 'dimOn'))}" data-off="${esc(ui(lang, 'dimOff'))}">${esc(ui(lang, 'dimOn'))}</button>
  </div>
</main>`;
    return shell({
      lang, langs: LANGS,
      title: `${ui(lang, 'helpNow')} · ${s(lang, 'siteName')}`,
      description: ui(lang, 'helpNowLead'),
      body,
      canonical: `${ORIGIN}/${lang}/now/`,
      hreflangs: LANGS.map((l) => ({ lang: l.id, href: `${ORIGIN}/${l.id}/now/` })),
      bodyClass: 'is-now',
      panic: true,
      langHref: (l) => `/${l.id}/now/`,
    });
  }

  function nowSituation(lang, sit) {
    const move = resolveMove(sit.move, lang);
    const body = `
${ident(lang, (id) => `/${id}/now/${sit.id}/`, `/${lang}/now/`, ui(lang, 'backNow'))}
<main class="now now-answer">
  ${moveArticle(lang, move, { urgent: true })}
  <div class="now-tools">
    <button type="button" class="dim-toggle" data-dim data-on="${esc(ui(lang, 'dimOn'))}" data-off="${esc(ui(lang, 'dimOff'))}">${esc(ui(lang, 'dimOn'))}</button>
  </div>
</main>`;
    return shell({
      lang, langs: LANGS,
      title: `${move.title} · ${ui(lang, 'helpNow')}`,
      description: move.say || move.title,
      body,
      canonical: `${ORIGIN}/${lang}/now/${sit.id}/`,
      hreflangs: LANGS.map((l) => ({ lang: l.id, href: `${ORIGIN}/${l.id}/now/${sit.id}/` })),
      bodyClass: 'is-now',
      panic: true,
      langHref: (l) => `/${l.id}/now/${sit.id}/`,
    });
  }

  function someoneIndex(lang) {
    const places = SOMEONE.places.map((place) =>
      `<li><a class="pick" href="/${lang}/someone/${esc(place.id)}/">${ARROW}${sign(lang, place.title)}</a></li>`
    ).join('');
    const body = `
${ident(lang, (id) => `/${id}/someone/`, `/${lang}/`, ui(lang, 'backHome'))}
<main class="page">
  <h1>${sign(lang, uiTexts('helpSomeone'))}</h1>
  <p class="page-lead">${esc(t(SOMEONE.safety, lang))}</p>
  <ol class="picks">${places}</ol>
</main>`;
    return shell({
      lang, langs: LANGS,
      title: `${ui(lang, 'helpSomeone')} · ${s(lang, 'siteName')}`,
      description: ui(lang, 'helpSomeoneLead'),
      body,
      canonical: `${ORIGIN}/${lang}/someone/`,
      hreflangs: LANGS.map((l) => ({ lang: l.id, href: `${ORIGIN}/${l.id}/someone/` })),
      bodyClass: 'is-someone',
      langHref: (l) => `/${l.id}/someone/`,
    });
  }

  function someonePlace(lang, place) {
    const citationCounts = new Map();
    const ds = SOMEONE.ds.map((d, i) => `<section class="d-block" id="${esc(d.id)}">
  <h2><span class="seq-n">${i + 1}</span>${sign(lang, d.title)}</h2>
  <blockquote class="say-line">${sign(lang, d.say)}</blockquote>
  <ol class="do-list">${(d.do[lang] || d.do.en).map((step) => `<li>${esc(step)}</li>`).join('')}</ol>
  <p class="dont">${esc(t(d.dont, lang))}</p>
</section>`).join('\n');
    const body = `
${ident(lang, (id) => `/${id}/someone/${place.id}/`, `/${lang}/someone/`, ui(lang, 'backSomeone'))}
<main class="page">
  <h1>${sign(lang, place.title)}</h1>
  <p class="page-lead">${esc(t(SOMEONE.safety, lang))}</p>
  <p>${esc(t(place.lead, lang))}</p>
  <h2>${sign(lang, uiTexts('fiveDs'))}</h2>
  ${ds}
  ${callRow(lang)}
  ${sourcesBlock(lang, place.sources, citationCounts)}
</main>`;
    return shell({
      lang, langs: LANGS,
      title: `${t(place.title, lang)} · ${s(lang, 'siteName')}`,
      description: t(place.lead, lang),
      body,
      canonical: `${ORIGIN}/${lang}/someone/${place.id}/`,
      hreflangs: LANGS.map((l) => ({ lang: l.id, href: `${ORIGIN}/${l.id}/someone/${place.id}/` })),
      bodyClass: 'is-someone',
      langHref: (l) => `/${l.id}/someone/${place.id}/`,
    });
  }

  function learnIndex(lang) {
    const chapters = [...SYSTEM.chapters, { id: 'why', title: WHY_CHAPTER.title }, { id: 'balance', title: MECH.title }].map((ch, i) => {
      const n = ch.id === 'balance' ? MECH.plates.length : ch.id === 'why' ? WHY_CHAPTER.principles.length : SYSTEM.items.filter((item) => item.chapter === ch.id).length;
      return `<li><a class="pick" href="/${lang}/learn/${esc(ch.id)}/" data-chapter="${esc(ch.id)}"><span class="seq-n">${i + 1}</span>${sign(lang, ch.title)}<span class="learn-count" data-progress-for="${esc(ch.id)}">${n}</span></a></li>`;
    }).join('');
    const body = `
${ident(lang, (id) => `/${id}/learn/`, `/${lang}/`, ui(lang, 'backHome'))}
<main class="page">
  <h1>${sign(lang, uiTexts('learn'))}</h1>
  <a class="practice-feature" href="/${lang}/practice/"><img src="/assets/rehearsals/lobby.webp" alt="${esc(s(lang, 'practiceLabel'))}"><span>${sign(lang, Object.fromEntries(LANGS.map(({ id }) => [id, s(id, 'practiceLabel')])))}</span></a>
  <ol class="picks learn-chapters">${chapters}</ol>
  <p><a class="way-link" href="/${lang}/prepare/">${esc(s(lang, 'prepTitle'))}</a></p>
</main>`;
    return shell({
      lang, langs: LANGS,
      title: `${ui(lang, 'learn')} · ${s(lang, 'siteName')}`,
      description: ui(lang, 'learnLead'),
      body,
      canonical: `${ORIGIN}/${lang}/learn/`,
      hreflangs: LANGS.map((l) => ({ lang: l.id, href: `${ORIGIN}/${l.id}/learn/` })),
      bodyClass: 'is-learn',
      langHref: (l) => `/${l.id}/learn/`,
    });
  }

  function learnChapter(lang, chapter) {
    const items = SYSTEM.items.filter((item) => item.chapter === chapter.id);
    const deduped = new Set(SYSTEM.dedupe.flatMap((row) => row.also));
    const list = items.map((item) => {
      const title = t(item.title, lang);
      const extra = deduped.has(item.id) ? ` <span class="same-move">${esc(ui(lang, 'sameMove'))}</span>` : '';
      const titles = { [lang]: title };
      for (const id of ['en', 'th']) if (id !== lang) titles[id] = t(item.title, id);
      return `<li><a class="pick" href="${lessonHref(lang, item.id)}" data-lesson="${esc(item.id)}">${ARROW}${sign(lang, titles)}${extra}</a></li>`;
    }).join('');
    const body = `
${ident(lang, (id) => `/${id}/learn/${chapter.id}/`, `/${lang}/learn/`, ui(lang, 'backLearn'))}
<main class="page">
  <h1>${sign(lang, chapter.title)}</h1>
  <ol class="picks">${list}</ol>
</main>`;
    return shell({
      lang, langs: LANGS,
      title: `${t(chapter.title, lang)} · ${s(lang, 'siteName')}`,
      description: t(chapter.title, lang),
      body,
      canonical: `${ORIGIN}/${lang}/learn/${chapter.id}/`,
      hreflangs: LANGS.map((l) => ({ lang: l.id, href: `${ORIGIN}/${l.id}/learn/${chapter.id}/` })),
      bodyClass: 'is-learn',
      langHref: (l) => `/${l.id}/learn/${chapter.id}/`,
    });
  }

  function ratingLabel(lang, rating) {
    const key = rating === 'tradition' ? 'evidenceTradition' : `evidence${rating[0].toUpperCase()}${rating.slice(1)}`;
    return ui(lang, key);
  }

  function citeText(lang, text, keys) {
    const order = [];
    const html = esc(text).replace(/\[(S\d+)\]/g, (_, id) => {
      if (!order.includes(id)) order.push(id);
      const n = order.indexOf(id) + 1;
      return ` <a class="why-cite" href="/${lang}/learn/why/sources/#${id}">[${n}]</a>`;
    });
    return html;
  }

  function whyWorksBlock(lang, move) {
    const row = move.item ? WHY.moves[move.item.id] : null;
    if (!row) {
      return `<section class="why-works" id="why-it-works">
    <h2>${sign(lang, uiTexts('whyWorks'), 'span')}</h2>
    <p>${esc(ui(lang, 'whyPending'))}</p>
  </section>`;
    }
    const texts = { en: row.en, th: row.th };
    const primary = lang === 'th' ? row.th : row.en;
    const pair = lang === 'th' ? row.en : row.th;
    const pairLang = lang === 'th' ? 'en' : 'th';
    const diagram = move.item.id === 'card:run/wrist-grab' ? gripDiagram(lang) : '';
    return `<section class="why-works" id="why-it-works">
    <h2>${sign(lang, uiTexts('whyWorks'), 'span')}</h2>
    <p class="why-rating">${esc(ratingLabel(lang, row.rating))}</p>
    ${diagram}
    <p lang="${lang === 'th' ? 'th' : 'en'}">${citeText(lang, primary, row.sources)}</p>
    <p class="sign-pair" lang="${pairLang}">${citeText(lang, pair, row.sources)}</p>
  </section>`;
  }

  function gripDiagram(lang) {
    const caption = lang === 'th'
      ? 'ดึงกลับตรง ๆ สู้แรงบีบ หมุนออกจากวงของการจับ'
      : 'Pulling straight back fights the grip. Turning steps out of the loop.';
    return `<figure class="why-diagram">
    <svg viewBox="0 0 320 120" role="img" aria-label="${esc(caption)}">
      <rect width="320" height="120" fill="#f7f4ec"/>
      <circle cx="70" cy="60" r="28" fill="none" stroke="#0b1b3f" stroke-width="8"/>
      <path d="M98 48c18-16 28-8 22 8" fill="none" stroke="#8c1d2c" stroke-width="8" stroke-linecap="round"/>
      <path d="M118 60h70" stroke="#0b1b3f" stroke-width="4"/>
      <path d="M176 48l16 12-16 12" fill="none" stroke="#0b1b3f" stroke-width="4"/>
      <circle cx="240" cy="60" r="28" fill="none" stroke="#0b1b3f" stroke-width="8"/>
      <path d="M268 48c18-16 28-8 22 8" fill="none" stroke="#8c1d2c" stroke-width="8" stroke-linecap="round"/>
      <path d="M240 28a32 32 0 0 1 28 20" fill="none" stroke="#0b1b3f" stroke-width="4"/>
      <path d="M262 40l8 12-14 2" fill="none" stroke="#0b1b3f" stroke-width="4"/>
    </svg>
    <figcaption>${esc(caption)}</figcaption>
  </figure>`;
  }

  function whySourcesPage(lang) {
    const items = WHY_SOURCES.map((row) => `<li id="${esc(row.id)}">
      <p>${esc(row.citation)}</p>
      <p><a href="${esc(row.url)}">${esc(row.url)}</a></p>
      <p class="why-rating">${esc(ratingLabel(lang, row.strength))}</p>
    </li>`).join('\n');
    const body = `
${ident(lang, (id) => `/${id}/learn/why/sources/`, `/${lang}/learn/why/`, lang === 'th' ? 'เล็กชนะใหญ่ได้อย่างไร' : 'Why small beats strong')}
<main class="page">
  <h1>${sign(lang, { en: 'Sources for why it works', th: 'ที่มาของคำอธิบายว่าทำไมจึงได้ผล', zh: 'Sources for why it works', ja: 'Sources for why it works', ko: 'Sources for why it works' })}</h1>
  <ol class="why-source-list">${items}</ol>
</main>`;
    return shell({
      lang, langs: LANGS,
      title: `Sources · ${s(lang, 'siteName')}`,
      description: 'Sources for the why-it-works notes.',
      body,
      canonical: `${ORIGIN}/${lang}/learn/why/sources/`,
      hreflangs: LANGS.map((l) => ({ lang: l.id, href: `${ORIGIN}/${l.id}/learn/why/sources/` })),
      bodyClass: 'is-learn',
      langHref: (l) => `/${l.id}/learn/why/sources/`,
    });
  }

  function whyChapterPage(lang) {
    const principles = WHY_CHAPTER.principles.map((p, i) => {
      const body = lang === 'th' ? p.body.th : p.body.en;
      const pair = lang === 'th' ? p.body.en : p.body.th;
      return `<section class="why-principle">
      <h2><span class="seq-n">${i + 1}</span>${sign(lang, p.title)}</h2>
      ${p.diagram === 'grip' ? gripDiagram(lang) : ''}
      <p>${citeText(lang, body, p.sources || [])}</p>
      <p class="sign-pair" lang="${lang === 'th' ? 'en' : 'th'}">${citeText(lang, pair, p.sources || [])}</p>
    </section>`;
    }).join('\n');
    const arts = WHY_CHAPTER.arts.map((art) => {
      const body = lang === 'th' ? art.body.th : art.body.en;
      const pair = lang === 'th' ? art.body.en : art.body.th;
      return `<section class="why-principle">
      <h2>${sign(lang, art.title)}</h2>
      <p>${citeText(lang, body, art.sources || [])}</p>
      <p class="sign-pair" lang="${lang === 'th' ? 'en' : 'th'}">${citeText(lang, pair, art.sources || [])}</p>
    </section>`;
    }).join('\n');
    const lead = lang === 'th' ? WHY_CHAPTER.lead.th : WHY_CHAPTER.lead.en;
    const leadPair = lang === 'th' ? WHY_CHAPTER.lead.en : WHY_CHAPTER.lead.th;
    const artsLead = lang === 'th' ? WHY_CHAPTER.artsLead.th : WHY_CHAPTER.artsLead.en;
    const artsPair = lang === 'th' ? WHY_CHAPTER.artsLead.en : WHY_CHAPTER.artsLead.th;
    const body = `
${ident(lang, (id) => `/${id}/learn/why/`, `/${lang}/learn/`, ui(lang, 'backLearn'))}
<main class="page">
  <h1>${sign(lang, WHY_CHAPTER.title)}</h1>
  <p>${citeText(lang, lead, ['S42'])}</p>
  <p class="sign-pair" lang="${lang === 'th' ? 'en' : 'th'}">${citeText(lang, leadPair, ['S42'])}</p>
  ${principles}
  <h2>${sign(lang, WHY_CHAPTER.artsTitle)}</h2>
  <p>${esc(artsLead)}</p>
  <p class="sign-pair" lang="${lang === 'th' ? 'en' : 'th'}">${esc(artsPair)}</p>
  ${arts}
  <p><a class="way-link" href="/${lang}/learn/why/sources/">${ARROW}${lang === 'th' ? 'ที่มา' : 'Sources'}</a></p>
</main>`;
    return shell({
      lang, langs: LANGS,
      title: `${lang === 'th' ? WHY_CHAPTER.title.th : WHY_CHAPTER.title.en} · ${s(lang, 'siteName')}`,
      description: WHY_CHAPTER.lead.en,
      body,
      canonical: `${ORIGIN}/${lang}/learn/why/`,
      hreflangs: LANGS.map((l) => ({ lang: l.id, href: `${ORIGIN}/${l.id}/learn/why/` })),
      bodyClass: 'is-learn',
      langHref: (l) => `/${l.id}/learn/why/`,
    });
  }

  function balancePage(lang) {
    const plates = MECH.plates.map((p) => {
      const { svg, numbers } = mechanicsPlate(p.plate, { label: t(p.head, lang) });
      const fill = (text) => esc(text.replace(/\{(\w+)\}/g, (_, k) => {
        if (numbers[k] == null) throw new Error(`content/mechanics.json: plate ${p.plate} does not compute "${k}"`);
        return String(numbers[k]);
      }));
      return `<section class="mech-plate" id="${esc(p.id)}">
  <figure class="mech-figure">${svg}</figure>
  <div><h2>${esc(t(p.head, lang))}</h2>
  <p>${fill(t(p.body, lang))}</p>
  <p class="mech-take">${esc(t(p.say, lang))}</p></div>
</section>`;
    }).join('\n');
    const href = (id) => `/${id}/learn/balance/`;
    const body = `
${ident(lang, href, `/${lang}/learn/`, ui(lang, 'backLearn'))}
<main class="page">
  <h1>${sign(lang, MECH.title)}</h1>
  <p>${esc(t(MECH.standfirst, lang))}</p>
  ${plates}
  <p class="mech-limits">${esc(t(MECH.limits, lang))}</p>
  ${sourcesBlock(lang, mechSources(), new Map(), { notes: false })}
</main>`;
    return shell({
      lang, langs: LANGS,
      title: `${t(MECH.title, lang)} · ${s(lang, 'siteName')}`,
      description: t(MECH.standfirst, lang),
      body,
      canonical: `${ORIGIN}${href(lang)}`,
      hreflangs: LANGS.map((l) => ({ lang: l.id, href: `${ORIGIN}${href(l.id)}` })),
      bodyClass: 'is-learn',
      langHref: (l) => href(l.id),
    });
  }

  const mechSources = () => [...new Set(MECH.plates.flatMap((x) => x.sources))];

  function learnLesson(lang, item) {
    const move = resolveMove(item.id, lang);
    const chapter = SYSTEM.chapters.find((ch) => ch.id === item.chapter);
    const body = `
${ident(lang, (id) => lessonHref(id, item.id), `/${lang}/learn/${item.chapter}/`, t(chapter.title, lang))}
<main class="page">
  ${moveArticle(lang, move)}
  <p><button type="button" class="mark-read" data-mark-read data-lesson="${esc(item.id)}" data-done="${esc(ui(lang, 'markedRead'))}">${esc(ui(lang, 'markRead'))}</button></p>
</main>`;
    return shell({
      lang, langs: LANGS,
      title: `${move.title} · ${s(lang, 'siteName')}`,
      description: move.say || move.title,
      body,
      canonical: `${ORIGIN}${lessonHref(lang, item.id)}`,
      hreflangs: LANGS.map((l) => ({ lang: l.id, href: `${ORIGIN}${lessonHref(l.id, item.id)}` })),
      bodyClass: 'is-learn',
      langHref: (l) => lessonHref(l.id, item.id),
    });
  }

  function collectSources() {
    const keys = new Set();
    for (const move of NEW.moves) for (const key of move.sources) keys.add(key);
    for (const place of SOMEONE.places) for (const key of place.sources) keys.add(key);
    for (const key of mechSources()) keys.add(key);
    return keys;
  }

  function emit(writeFile, DIST) {
    for (const { id: lang } of LANGS) {
      writeFile(path.join(DIST, lang, 'index.html'), homePage(lang));
      writeFile(path.join(DIST, lang, 'now', 'index.html'), nowIndex(lang));
      for (const sit of SYSTEM.helpNow) {
        writeFile(path.join(DIST, lang, 'now', sit.id, 'index.html'), nowSituation(lang, sit));
      }
      writeFile(path.join(DIST, lang, 'someone', 'index.html'), someoneIndex(lang));
      for (const place of SOMEONE.places) {
        writeFile(path.join(DIST, lang, 'someone', place.id, 'index.html'), someonePlace(lang, place));
      }
      writeFile(path.join(DIST, lang, 'learn', 'index.html'), learnIndex(lang));
      for (const chapter of SYSTEM.chapters) {
        writeFile(path.join(DIST, lang, 'learn', chapter.id, 'index.html'), learnChapter(lang, chapter));
      }
      writeFile(path.join(DIST, lang, 'learn', 'why', 'index.html'), whyChapterPage(lang));
      writeFile(path.join(DIST, lang, 'learn', 'balance', 'index.html'), balancePage(lang));
      writeFile(path.join(DIST, lang, 'learn', 'why', 'sources', 'index.html'), whySourcesPage(lang));
      for (const item of SYSTEM.items) {
        writeFile(path.join(DIST, lang, 'learn', 'm', lessonSlug(item.id), 'index.html'), learnLesson(lang, item));
      }
    }
  }

  return { SYSTEM, NEW, SOMEONE, collectSources, emit, resolveMove, homePage, ui };
}
