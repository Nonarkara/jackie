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

  function ident(lang, here, backHref, backLabel) {
    const back = backHref ? `<a class="ident-back" href="${backHref}">${esc(backLabel)}</a>` : '';
    return `<header class="ident">
  <a class="brand" href="/${lang}/">${esc(s(lang, 'siteName'))}</a>
  ${back}
  ${langSwitch(LANGS, lang, (l) => here(l.id))}
</header>`;
  }

  function callRow(lang, extra = []) {
    const th = STR.emergency.countries.find((c) => c.id === 'th');
    const nums = th.numbers.map((n) => ({
      num: n.num,
      label: t(n.label, lang),
    }));
    if (extra.includes('1300')) {
      nums.push({
        num: '1300',
        label: {
          en: 'Violence support',
          th: 'ช่วยเหลือผู้ถูกกระทำความรุนแรง',
          zh: '暴力支援',
          ja: '暴力の相談',
          ko: '폭력 지원',
        }[lang] || 'Violence support',
      });
    }
    return `<div class="calls">
  ${nums.map((n) => `<a class="call" href="tel:${esc(n.num)}"><span class="call-num">${esc(n.num)}</span> ${esc(n.label)}</a>`).join('\n  ')}
  <p class="call-note">${esc(ui(lang, 'giveLocation'))} <a href="/${lang}/panic/numbers/">${esc(ui(lang, 'moreNumbers'))}</a></p>
</div>`;
  }

  function rigBlock(lang, move) {
    const scene = move.animation || 'still';
    const pending = !move.animation;
    return `<section class="rig-box" data-rig data-scene="${esc(scene)}" data-label="${esc(move.title)}">
  <div class="rig-stage" data-rig-stage></div>
  <div class="rig-controls">
    <button type="button" class="rig-pause" data-rig-pause data-pause="${esc(ui(lang, 'pause'))}" data-play="${esc(ui(lang, 'play'))}">${esc(ui(lang, 'pause'))}</button>
    ${[1, 2, 3].map((n) => `<button type="button" class="rig-step" data-rig-step aria-pressed="false">${esc(ui(lang, 'step'))} ${n}</button>`).join('')}
  </div>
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
    const steps = `<div class="do">
    <p class="lesson-kicker">${esc(ui(lang, 'threeSteps'))}</p>
    <ol class="do-list">${move.steps.map((step) => `<li>${esc(step)}</li>`).join('')}</ol>
  </div>`;
    const say = move.say ? `<p class="say"><span class="lesson-kicker">${esc(ui(lang, 'sayThis'))}</span><span class="say-line">${esc(move.say)}</span></p>` : '';
    return `<article class="lesson${urgent ? ' lesson-urgent' : ''}">
  <h1 class="lesson-title">${esc(move.title)}</h1>
  ${rigBlock(lang, move)}
  ${steps}
  ${say}
  ${urgent ? callRow(lang, move.extraCalls) : ''}
  ${move.dont ? `<p class="dont"><span class="lesson-kicker">${esc(ui(lang, 'dontThis'))}</span> ${esc(move.dont)}</p>` : ''}
  ${move.why ? `<section class="why"><h2>${esc(ui(lang, 'whyThis'))}</h2>${whyHtml}</section>` : ''}
  ${move.law ? `<p class="law">${esc(move.law)}</p>` : ''}
  ${move.after ? `<p class="after">${esc(move.after)}</p>` : ''}
  ${move.fullHref ? `<p><a href="${esc(move.fullHref)}">${esc(move.item.kind === 'card' ? ui(lang, 'fullCard') : ui(lang, 'fullWay'))}</a></p>` : ''}
  ${videoBits(lang, move.videos)}
  ${sourcesBlock(lang, move.sources, citationCounts)}
</article>`;
  }

  function homePage(lang) {
    const body = `
${ident(lang, (id) => `/${id}/`)}
<main class="doors">
  <p class="doors-lead">${esc(s(lang, 'heroLead'))}</p>
  <h1 class="doors-title">${esc(s(lang, 'heroHeadline'))}</h1>
  <section class="rig-box home-demo" data-rig data-scene="away" data-label="${esc(s(lang, 'heroHeadline'))}">
    <div class="rig-stage" data-rig-stage></div>
    <noscript><p>${esc(ui(lang, 'staticNote'))}</p></noscript>
  </section>
  <nav class="door-list" aria-label="${esc(s(lang, 'siteName'))}">
    <a class="door door-now" href="/${lang}/now/">
      <span class="door-name">${esc(ui(lang, 'helpNow'))}</span>
      <span class="door-lead">${esc(ui(lang, 'helpNowLead'))}</span>
    </a>
    <a class="door" href="/${lang}/someone/">
      <span class="door-name">${esc(ui(lang, 'helpSomeone'))}</span>
      <span class="door-lead">${esc(ui(lang, 'helpSomeoneLead'))}</span>
    </a>
    <a class="door" href="/${lang}/learn/">
      <span class="door-name">${esc(ui(lang, 'learn'))}</span>
      <span class="door-lead">${esc(ui(lang, 'learnLead'))}</span>
    </a>
  </nav>
</main>
<footer class="foot">
  <a href="/${lang}/sources/">${esc(s(lang, 'sourcesTitle'))}</a>
  <a href="/${lang}/about/">${esc(s(lang, 'aboutTitle'))}</a>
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
      return `<li><a class="pick" href="/${lang}/now/${esc(sit.id)}/">${esc(move.title)}</a></li>`;
    }).join('');
    const body = `
${ident(lang, (id) => `/${id}/now/`, `/${lang}/`, ui(lang, 'backHome'))}
<main class="now">
  <div class="now-tools">
    <button type="button" class="dim-toggle" data-dim data-on="${esc(ui(lang, 'dimOn'))}" data-off="${esc(ui(lang, 'dimOff'))}">${esc(ui(lang, 'dimOn'))}</button>
  </div>
  <h1 class="now-title">${esc(ui(lang, 'pickSituation'))}</h1>
  <ol class="picks">${rows}</ol>
  ${callRow(lang)}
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
      `<li><a class="pick" href="/${lang}/someone/${esc(place.id)}/">${esc(t(place.title, lang))}</a></li>`
    ).join('');
    const body = `
${ident(lang, (id) => `/${id}/someone/`, `/${lang}/`, ui(lang, 'backHome'))}
<main class="page">
  <h1>${esc(ui(lang, 'helpSomeone'))}</h1>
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
    const ds = SOMEONE.ds.map((d) => `<section class="d-block" id="${esc(d.id)}">
  <h2>${esc(t(d.title, lang))}</h2>
  <p class="say"><span class="lesson-kicker">${esc(ui(lang, 'sayThis'))}</span><span class="say-line">${esc(t(d.say, lang))}</span></p>
  <ol class="do-list">${(d.do[lang] || d.do.en).map((step) => `<li>${esc(step)}</li>`).join('')}</ol>
  <p class="dont">${esc(t(d.dont, lang))}</p>
</section>`).join('\n');
    const body = `
${ident(lang, (id) => `/${id}/someone/${place.id}/`, `/${lang}/someone/`, ui(lang, 'backSomeone'))}
<main class="page">
  <h1>${esc(t(place.title, lang))}</h1>
  <p class="page-lead">${esc(t(SOMEONE.safety, lang))}</p>
  <p>${esc(t(place.lead, lang))}</p>
  <h2>${esc(ui(lang, 'fiveDs'))}</h2>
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
    const chapters = SYSTEM.chapters.map((ch, i) => {
      const n = SYSTEM.items.filter((item) => item.chapter === ch.id).length;
      return `<li><a class="pick" href="/${lang}/learn/${esc(ch.id)}/" data-chapter="${esc(ch.id)}"><span>${i + 1}. ${esc(t(ch.title, lang))}</span><span class="learn-count" data-progress-for="${esc(ch.id)}">${n}</span></a></li>`;
    }).join('');
    const body = `
${ident(lang, (id) => `/${id}/learn/`, `/${lang}/`, ui(lang, 'backHome'))}
<main class="page">
  <h1>${esc(ui(lang, 'learn'))}</h1>
  <p class="page-lead">${esc(ui(lang, 'learnLead'))}</p>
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
      return `<li><a class="pick" href="${lessonHref(lang, item.id)}" data-lesson="${esc(item.id)}">${esc(title)}${extra}</a></li>`;
    }).join('');
    const body = `
${ident(lang, (id) => `/${id}/learn/${chapter.id}/`, `/${lang}/learn/`, ui(lang, 'backLearn'))}
<main class="page">
  <h1>${esc(t(chapter.title, lang))}</h1>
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
      for (const item of SYSTEM.items) {
        writeFile(path.join(DIST, lang, 'learn', 'm', lessonSlug(item.id), 'index.html'), learnLesson(lang, item));
      }
    }
  }

  return { SYSTEM, NEW, SOMEONE, collectSources, emit, resolveMove, homePage };
}
