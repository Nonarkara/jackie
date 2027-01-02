/**
 * Three-door pages: Help now, Help someone, Learn.
 * Called from build.mjs with the shared helpers.
 */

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
  const CANT = JSON.parse(read(path.join(CONTENT, 'cant-run.json')));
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
      const texts = move.stepPairs ? move.stepPairs[i] : { [lang]: step };
      if (!move.stepPairs && move.item && ITEM_BY_ID.has(move.item.id)) {
        for (const id of ['en', 'th']) {
          if (id !== lang) texts[id] = resolveMove(move.item.id, id).steps[i] || step;
        }
      }
      if (compact) return `<li><button type="button" class="seq-step seq-num" data-rig-step aria-pressed="false"><span class="seq-n">${i + 1}</span></button></li>`;
      return `<li><button type="button" class="seq-step" data-rig-step aria-pressed="false"><span class="seq-n">${i + 1}</span>${sign(lang, texts)}</button></li>`;
    }).join('');
    const current = compact ? `<p class="seq-now" data-rig-now>${sign(lang, (() => { const texts = { [lang]: move.steps[0] }; if (move.item && ITEM_BY_ID.has(move.item.id)) for (const id of ['en','th']) if (id !== lang) texts[id] = resolveMove(move.item.id, id).steps[0]; return texts; })())}</p>` : '';
    const stepPayload = compact ? esc(JSON.stringify(move.steps.map((_, i) => {
      const texts = { [lang]: move.steps[i] };
      if (move.item && ITEM_BY_ID.has(move.item.id)) for (const id of ['en', 'th']) if (id !== lang) texts[id] = resolveMove(move.item.id, id).steps[i];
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
  ${move.item && move.item.id === 'card:run/wrist-grab' ? `<p class="why-rating">${esc(ui(lang, 'evidenceTradition'))}</p>` : ''}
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
    }).join('') + `<li><a class="pick" href="/${lang}/now/bottle/">${ARROW}${sign(lang, { en: 'Hit with a bottle? Cover your head and get away', th: 'โดนขวดฟาดหัว? ป้องหัว แล้วรีบออกไป' })}</a></li>`;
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
    ).join('') + `<li><a class="pick" href="/${lang}/someone/group/">${ARROW}${sign(lang, { en: 'Someone is being attacked by a group', th: 'เห็นคนโดนรุมทำร้าย' })}</a></li>`;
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
    const chapters = [...SYSTEM.chapters, { id: 'why', title: WHY_CHAPTER.title }, { id: 'cant-run', title: CANT.title }, { id: 'body', title: { en: 'Body map', th: 'แผนที่ร่างกาย' } }].map((ch, i) => {
      const n = ch.id === 'why' ? WHY_CHAPTER.principles.length : ch.id === 'cant-run' ? CANT.entries.length : ch.id === 'body' ? 4 : SYSTEM.items.filter((item) => item.chapter === ch.id).length;
      return `<li><a class="pick" href="/${lang}/learn/${esc(ch.id)}/" data-chapter="${esc(ch.id)}"><span class="seq-n">${i + 1}</span>${sign(lang, ch.title)}<span class="learn-count" data-progress-for="${esc(ch.id)}">${n}</span></a></li>`;
    }).join('');
    const body = `
${ident(lang, (id) => `/${id}/learn/`, `/${lang}/`, ui(lang, 'backHome'))}
<main class="page">
  <h1>${sign(lang, uiTexts('learn'))}</h1>
  <ol class="picks learn-chapters">${chapters}</ol>
  <p><a href="/${lang}/prepare/">${esc(s(lang, 'prepTitle'))}</a></p>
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

  function entryBlock(lang, entry) {
    const steps = (entry.steps[lang] || entry.steps.en);
    const move = {
      item: { id: 'cant:' + entry.id },
      title: lang === 'th' ? entry.title.th : entry.title.en,
      say: '',
      steps,
      stepPairs: entry.steps.en.map((en, i) => ({ en, th: entry.steps.th[i], [lang]: steps[i] })),
      animation: entry.animation,
    };
    const why = lang === 'th' ? entry.why.th : entry.why.en;
    const pair = lang === 'th' ? entry.why.en : entry.why.th;
    return `<article class="lesson" id="${esc(entry.id)}">
    <h2>${sign(lang, entry.title)}</h2>
    ${rigBlock(lang, move)}
    <p class="why-rating">${esc(ratingLabel(lang, entry.rating))}</p>
    <p>${citeText(lang, why, entry.sources)}</p>
    <p class="sign-pair" lang="${lang === 'th' ? 'en' : 'th'}">${citeText(lang, pair, entry.sources)}</p>
    ${entry.dont ? `<p class="dont">${esc(lang === 'th' ? entry.dont.th : entry.dont.en)}</p>` : ''}
  </article>`;
  }

  function cantRunPage(lang) {
    const lead = lang === 'th' ? CANT.lead.th : CANT.lead.en;
    const leadPair = lang === 'th' ? CANT.lead.en : CANT.lead.th;
    const law = lang === 'th' ? CANT.law.th : CANT.law.en;
    const body = `
${ident(lang, (id) => `/${id}/learn/cant-run/`, `/${lang}/learn/`, ui(lang, 'backLearn'))}
<main class="page">
  <h1>${sign(lang, CANT.title)}</h1>
  <p>${esc(lead)}</p>
  <p class="sign-pair" lang="${lang === 'th' ? 'en' : 'th'}">${esc(leadPair)}</p>
  ${CANT.entries.map((entry) => entryBlock(lang, entry)).join('\n')}
  <p class="law">${esc(law)}</p>
  <p><a class="way-link" href="/${lang}/learn/why/sources/">${ARROW}${lang === 'th' ? 'ที่มา' : 'Sources'}</a></p>
</main>`;
    return shell({
      lang, langs: LANGS,
      title: `${lang === 'th' ? CANT.title.th : CANT.title.en} · ${s(lang, 'siteName')}`,
      description: CANT.lead.en,
      body,
      canonical: `${ORIGIN}/${lang}/learn/cant-run/`,
      hreflangs: LANGS.map((l) => ({ lang: l.id, href: `${ORIGIN}/${l.id}/learn/cant-run/` })),
      bodyClass: 'is-learn',
      langHref: (l) => `/${l.id}/learn/cant-run/`,
    });
  }

  function bodyFigure() {
    return `<svg class="body-map" viewBox="0 0 220 320" role="img" aria-label="Body map">
      <rect width="220" height="320" fill="#f7f4ec"/>
      <circle cx="110" cy="36" r="22" fill="#0b1b3f"/>
      <rect x="78" y="64" width="64" height="90" fill="#0b1b3f"/>
      <rect x="48" y="70" width="24" height="78" fill="#0b1b3f"/>
      <rect x="148" y="70" width="24" height="78" fill="#0b1b3f"/>
      <rect x="82" y="158" width="24" height="110" fill="#0b1b3f"/>
      <rect x="114" y="158" width="24" height="110" fill="#0b1b3f"/>
      <circle cx="110" cy="36" r="8" fill="#ffe100"/>
      <circle cx="110" cy="68" r="7" fill="#ffe100"/>
      <circle cx="110" cy="100" r="8" fill="#ffe100"/>
      <circle cx="110" cy="128" r="7" fill="#ffe100"/>
      <circle cx="62" cy="108" r="6" fill="#ffe100"/>
      <circle cx="158" cy="108" r="6" fill="#ffe100"/>
      <circle cx="100" cy="168" r="6" fill="#ffe100"/>
      <circle cx="120" cy="168" r="6" fill="#ffe100"/>
    </svg>`;
  }

  function reflexGraphic(kind) {
    const mark = kind === 'shout'
      ? '<path d="M150 40c12 8 12 24 0 32" fill="none" stroke="#ffe100" stroke-width="5"/><path d="M162 32c18 12 18 36 0 48" fill="none" stroke="#ffe100" stroke-width="5"/>'
      : kind === 'thumb'
        ? '<circle cx="150" cy="56" r="16" fill="none" stroke="#8c1d2c" stroke-width="8"/><path d="M166 48l22-10" stroke="#ffe100" stroke-width="5"/>'
        : kind === 'blink'
          ? '<circle cx="168" cy="48" r="10" fill="#ffe100" stroke="#0b1b3f" stroke-width="3"/>'
          : '<path d="M150 70h40" stroke="#ffe100" stroke-width="6"/><path d="M178 58l16 12-16 12" fill="none" stroke="#0b1b3f" stroke-width="4"/>';
    return `<svg class="reflex-graphic" viewBox="0 0 240 110" role="img" aria-label="${kind}">
      <rect width="240" height="110" fill="#f7f4ec"/>
      <circle cx="48" cy="28" r="14" fill="#0b1b3f"/>
      <rect x="34" y="46" width="28" height="40" fill="#0b1b3f"/>
      <circle cx="188" cy="28" r="14" fill="#8c1d2c"/>
      <rect x="174" y="46" width="28" height="40" fill="#8c1d2c"/>
      ${mark}
      <path d="M96 92h48" stroke="#0b1b3f" stroke-width="4"/>
      <path d="M132 82l14 10-14 10" fill="none" stroke="#0b1b3f" stroke-width="4"/>
    </svg>`;
  }

  function reflexCard(lang, kind, title, line, time, note) {
    return `<section class="why-principle">
      <h2>${esc(title)}</h2>
      ${reflexGraphic(kind)}
      <p>${esc(line)}</p>
      <p class="why-rating">${esc(time)}</p>
      <p>${esc(note)}</p>
      <p class="run-cue">${lang === 'th' ? 'แล้วหนี' : 'Then run'}</p>
    </section>`;
  }

  function bodyMapPage(lang) {
    const th = lang === 'th';
    const body = `
${ident(lang, (id) => `/${id}/learn/body/`, `/${lang}/learn/`, ui(lang, 'backLearn'))}
<main class="page">
  <h1>${sign(lang, { en: 'Body map', th: 'แผนที่ร่างกาย' })}</h1>
  <p>${esc(th ? 'รีเฟล็กซ์มีจริงและเร็ว แต่ยังไม่มีงานวิจัยที่แสดงว่าการกระตุ้นรีเฟล็กซ์ในการถูกทำร้ายทำให้หนีได้ ระยะห่าง การหนี และการโทรขอความช่วยเหลือยังมาก่อน' : 'Reflexes are real and fast. No study shows that triggering one in an attack makes escape possible. Distance, running, and calling for help still come first.')}</p>
  ${reflexCard(lang, 'shout', th ? 'ตะโกน' : 'Shout', th ? 'เสียงดังฉับพลันทำให้สะดุ้ง และทำให้คนอื่นหันมาสนใจ' : 'A sudden shout triggers a fast startle and can draw other people.', th ? 'เริ่มราว 65 มิลลิวินาที' : 'Onset about 65 ms', th ? 'ผลต่อการหนียังไม่ได้วัด เป็นแนวทางจากการสอน' : 'The escape effect is not measured. Coaching tradition.')}
  ${reflexCard(lang, 'thumb', th ? 'ด้านนิ้วหัวแม่มือ' : 'Thumb side of a grip', th ? 'บิดไปทางด้านนิ้วหัวแม่มือ และใช้แรงจากลำตัว' : 'Turn toward the thumb side and use your body, not just your arm.', th ? 'แนวทางจากการสอน' : 'Coaching tradition', th ? 'ยังไม่มีงานวิจัยที่วัดการหลุดตามทิศทาง' : 'No study measured escape by direction.')}
  ${reflexCard(lang, 'blink', th ? 'กะพริบตา' : 'Blink', th ? 'ตาหลับเองโดยรีเฟล็กซ์ คู่มือนี้ไม่สอนให้ทำร้ายดวงตา' : 'The eyes close by reflex. This manual does not teach striking the eyes.', th ? 'ราว 10–75 มิลลิวินาที' : 'About 10–75 ms', th ? 'อธิบายเท่านั้น' : 'Explain only.')}
  ${reflexCard(lang, 'withdraw', th ? 'ชักหนี' : 'Withdrawal', th ? 'ความเจ็บทำให้แขนขาชักหนี ไม่ได้แปลว่ามือที่จับจะปล่อย' : 'Pain makes a limb pull away. That does not mean a grip will release.', th ? 'ราว 50–150 มิลลิวินาที' : 'About 50–150 ms', th ? 'อธิบายเท่านั้น' : 'Explain only.')}
  <section class="why-principle">
    <h2>${esc(th ? 'ป้องตัวเอง' : 'Protect yourself')}</h2>
    ${bodyFigure()}
    <p>${esc(th ? 'ศีรษะ คอ ทางเดินหายใจ หลอดเลือดแดงคาโรติด หน้าอก ท้อง ขาหนีบ รักแร้ และหลอดเลือดที่ต้นขาด้านใน' : 'Head, neck, airway, carotid, chest, belly, groin, armpit, and the inner-thigh vessels.')}</p>
    <p>${esc(th ? 'ป้องกันส่วนเหล่านี้ของตัวเอง และไม่ใช้เป็นจุดทำร้ายผู้อื่น' : 'Protect these on yourself. Do not target them on anyone.')}</p>
  </section>
  <section class="why-principle">
    <h2>${esc(th ? 'ไม่สอน' : 'Not taught')}</h2>
    <svg class="reflex-graphic" viewBox="0 0 320 70" role="img" aria-label="${th ? 'ไม่สอน' : 'Not taught'}">
      <rect width="320" height="70" fill="#f7f4ec"/>
      ${['eye','nose','groin','knee','chest','nerve'].map((name, i) => `<g transform="translate(${16 + i * 50} 12)"><circle cx="16" cy="16" r="14" fill="none" stroke="#0b1b3f" stroke-width="3"/><path d="M8 8l16 16M24 8L8 24" stroke="#8c1d2c" stroke-width="3"/></g>`).join('')}
    </svg>
    <p>${esc(th ? 'ตา จมูก ขาหนีบ เข่า ลิ้นปี่ และเส้นประสาทด้านนอกเข่า จุดเหล่านี้อาจทำให้บาดเจ็บถาวร หรือไม่มีหลักฐานว่าช่วยให้หนีได้' : 'Eyes, nose, groin, knee, solar plexus, and the nerve at the outer knee. These can cause lasting harm, or there is no evidence they help you escape.')}</p>
  </section>
  <section class="why-principle">
    <h2>${esc(th ? 'แผนภาพจุดกด' : 'About pressure-point charts')}</h2>
    <p class="why-rating">${esc(ui(lang, 'evidenceTradition'))}</p>
    <p>${esc(th ? 'แผนภาพเส้นลมปราณและจุดคิวโชเป็นระบบตามประเพณี ไม่พบหลักฐานว่าการกดหรือตีจุดเหล่านี้ทำให้หมดสติ และไม่ได้นำภาพแผนภาพของผู้อื่นมาใช้' : 'Meridian charts and kyusho charts are tradition. No evidence was found that striking those points causes a knockout. No third-party chart image is reproduced here.')}</p>
  </section>
  <p><a class="way-link" href="/${lang}/learn/why/sources/">${ARROW}${th ? 'ที่มา' : 'Sources'}</a></p>
</main>`;
    return shell({
      lang, langs: LANGS,
      title: `${th ? 'แผนที่ร่างกาย' : 'Body map'} · ${s(lang, 'siteName')}`,
      description: 'Body map',
      body,
      canonical: `${ORIGIN}/${lang}/learn/body/`,
      hreflangs: LANGS.map((l) => ({ lang: l.id, href: `${ORIGIN}/${l.id}/learn/body/` })),
      bodyClass: 'is-learn',
      langHref: (l) => `/${l.id}/learn/body/`,
    });
  }

  function bottlePage(lang) {
    const th = lang === 'th';
    const steps = th
      ? ['ยกสองแขนบังหัว แล้วขยับออกไปทางข้างและถอยห่าง', 'ใช้โต๊ะ เก้าอี้ หรือประตู กั้น แล้วตะโกน "ช่วยด้วย!"', 'มีช่องเมื่อไร ไปหาผู้คน ถ้าโดนที่หัว ให้ไปพบแพทย์']
      : ['Cover your head with both arms and move away, to the side and back.', 'Put a table, chair, or door between you. Shout "Help!"', 'When there is a gap, go to people. If you were hit on the head, see a doctor.'];
    const move = { item: { id: 'new:bottle' }, title: th ? 'โดนขวดฟาดหัว? ป้องหัว แล้วรีบออกไป' : 'Hit with a bottle? Cover your head and get away', say: th ? 'ช่วยด้วย!' : 'Help!', steps, animation: 'bottle' };
    const why = th
      ? 'ขวดทำร้ายได้แม้ยังไม่แตก และถ้าแตกก็บาดได้ เป้าหมายคือบังศีรษะและออกไปให้พ้นระยะ [S54] การหมุนของศีรษะเป็นปัจจัยหลักของการบาดเจ็บที่สมอง [S21][S22] ระยะห่างช่วยให้มีเวลา [S33][S34] การพุ่งเข้าหาและการต่อยสวนเป็นความเชื่อตามการสอน'
      : 'A bottle can hurt even if it does not break, and a broken one can cut. The aim is to cover your head and get out of reach [S54]. Head rotation drives brain injury [S21][S22]. Distance buys time [S33][S34]. Rushing in and punching back are coaching tradition.';
    const body = `
${ident(lang, (id) => `/${id}/now/bottle/`, `/${lang}/now/`, ui(lang, 'backNow'))}
<main class="now now-answer">
  <article class="lesson lesson-urgent">
    <h1 class="lesson-title">${sign(lang, { en: 'Hit with a bottle? Cover your head and get away', th: 'โดนขวดฟาดหัว? ป้องหัว แล้วรีบออกไป' })}</h1>
    ${rigBlock(lang, move, { compact: true })}
    <blockquote class="say-line">${sign(lang, { en: 'Help!', th: 'ช่วยด้วย!' })}</blockquote>
    ${callRow(lang, ['1300'])}
    <p class="dont">${esc(th ? 'อย่าพุ่งเข้าไปแย่งขวด และอย่าทำร้ายตอบโต้ อย่ายืนนิ่งกุมหัวอยู่กับที่' : "Don't rush in to grab the bottle, and don't hit back. Don't stand still holding your head.")}</p>
    <section class="why-works" id="why-it-works">
      <h2>${sign(lang, uiTexts('whyWorks'))}</h2>
      <p class="why-rating">${esc(ui(lang, 'evidenceModerate'))}</p>
      <p>${citeText(lang, why, ['S54', 'S21', 'S22', 'S33', 'S34'])}</p>
    </section>
    <section class="why-works">
      <h2>${esc(th ? 'หลังจากนั้น' : 'After')}</h2>
      <p>${esc(th ? 'ถ้าโดนที่หัว ให้ไปพบแพทย์แม้จะรู้สึกว่าไม่เป็นอะไร ถ้าหมดสติ ปลุกไม่ตื่น ชัก อาเจียนซ้ำ หรืออ่อนแรง ให้โทร 1669' : 'If you were hit on the head, see a doctor even if you feel fine. If the person was knocked out, cannot stay awake, has a seizure, vomits repeatedly, or has new weakness, call 1669.')}</p>
      <p>${esc(th ? 'ถ้ามีเศษแก้วปักคา อย่าดึงออก และอย่ากดลงบนเศษแก้วนั้น ให้กดรอบ ๆ ถ้าเลือดไม่หยุด ให้โทร 1669' : "If glass is stuck in the wound, don't pull it out and don't press on it. Press around it. If bleeding will not stop, call 1669.")}</p>
    </section>
  </article>
</main>`;
    return shell({
      lang, langs: LANGS,
      title: `${move.title} · ${ui(lang, 'helpNow')}`,
      description: move.say,
      body,
      canonical: `${ORIGIN}/${lang}/now/bottle/`,
      hreflangs: LANGS.map((l) => ({ lang: l.id, href: `${ORIGIN}/${l.id}/now/bottle/` })),
      bodyClass: 'is-now',
      panic: true,
      langHref: (l) => `/${l.id}/now/bottle/`,
    });
  }

  function groupPage(lang) {
    const th = lang === 'th';
    const steps = th
      ? ['ชี้ไปที่คนใกล้ตัวหนึ่งคน ขอให้เขาโทร 191', 'ใช้เสียงจากระยะที่ปลอดภัย อย่าเข้าไปคนเดียว', 'อยู่กับผู้บาดเจ็บ แล้วโทร 1669']
      : ['Point at one person and ask them to call 191.', 'Use your voice from a distance. Never go in alone.', 'Stay with the victim and call 1669.'];
    const move = { item: { id: 'someone:group' }, title: th ? 'เห็นคนโดนรุมทำร้าย' : 'Someone is being attacked by a group', say: '', steps, animation: 'group' };
    const body = `
${ident(lang, (id) => `/${id}/someone/group/`, `/${lang}/someone/`, ui(lang, 'backSomeone'))}
<main class="page">
  <h1>${sign(lang, { en: 'Someone is being attacked by a group', th: 'เห็นคนโดนรุมทำร้าย' })}</h1>
  <p class="page-lead">${esc(t(SOMEONE.safety, lang))}</p>
  ${rigBlock(lang, move)}
  <p class="dont">${esc(th ? 'อย่าตะโกนว่า "ใครก็ได้ช่วยที!" อย่าเข้าไปสู้ และอย่าเข้าไปคนเดียว ถ้ามีอาวุธ ให้อยู่ห่างไว้' : 'Don\'t shout "someone help!" Don\'t go in to fight, and never go in alone. If there is a weapon, stay back.')}</p>
  <section class="why-works">
    <h2>${sign(lang, uiTexts('whyWorks'))}</h2>
    <p class="why-rating">${esc(ui(lang, 'evidenceModerate'))}</p>
    <p>${citeText(lang, th ? 'ในเหตุทะเลาะในที่สาธารณะ 219 เหตุ มีคนช่วยอย่างน้อยหนึ่งคนใน 9 ใน 10 เหตุ [S75] การขอคนใดคนหนึ่งชัดเจนกว่าการตะโกนรวม ๆ [S81] การเข้าไปคนเดียวเสี่ยงกว่า' : 'In 219 recorded public conflicts, at least one bystander helped in 9 of 10 cases [S75]. Asking one person is clearer than a general shout [S81]. Going in alone is the higher risk.', ['S75', 'S81'])}</p>
  </section>
  ${callRow(lang)}
</main>`;
    return shell({
      lang, langs: LANGS,
      title: `${move.title} · ${s(lang, 'siteName')}`,
      description: move.title,
      body,
      canonical: `${ORIGIN}/${lang}/someone/group/`,
      hreflangs: LANGS.map((l) => ({ lang: l.id, href: `${ORIGIN}/${l.id}/someone/group/` })),
      bodyClass: 'is-someone',
      langHref: (l) => `/${l.id}/someone/group/`,
    });
  }

  function collectSources() {
    const keys = new Set();
    for (const move of NEW.moves) for (const key of move.sources) keys.add(key);
    for (const place of SOMEONE.places) for (const key of place.sources) keys.add(key);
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
      writeFile(path.join(DIST, lang, 'learn', 'why', 'sources', 'index.html'), whySourcesPage(lang));
      writeFile(path.join(DIST, lang, 'learn', 'cant-run', 'index.html'), cantRunPage(lang));
      writeFile(path.join(DIST, lang, 'learn', 'body', 'index.html'), bodyMapPage(lang));
      writeFile(path.join(DIST, lang, 'now', 'bottle', 'index.html'), bottlePage(lang));
      writeFile(path.join(DIST, lang, 'someone', 'group', 'index.html'), groupPage(lang));
      for (const item of SYSTEM.items) {
        writeFile(path.join(DIST, lang, 'learn', 'm', lessonSlug(item.id), 'index.html'), learnLesson(lang, item));
      }
    }
  }

  return { SYSTEM, NEW, SOMEONE, collectSources, emit, resolveMove, homePage };
}
