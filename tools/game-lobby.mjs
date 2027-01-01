// Mission order follows PRACTICE_PLATES. The first mission has its own cover.
const scene = { spot: 2, exit: 2, help: 2, call: 2 };
const controls = {
  en: ['Choose a mission', 'Start mission'],
  th: ['เลือกภารกิจ', 'เริ่มภารกิจ'],
  zh: ['选择任务', '开始任务'],
  ja: ['ミッションを選ぶ', 'ミッション開始'],
  ko: ['미션 선택', '미션 시작'],
};

const choices = {
  en: { spot: 'Notice', exit: 'Find people', help: 'Ask', call: 'Call' },
  th: { spot: 'สังเกต', exit: 'ไปหาคน', help: 'ขอความช่วยเหลือ', call: 'โทร' },
  zh: { spot: '观察', exit: '找人', help: '求助', call: '打电话' },
  ja: { spot: '気づく', exit: '人を探す', help: '助けを求める', call: '電話する' },
  ko: { spot: '살피기', exit: '사람 찾기', help: '도움 요청', call: '전화하기' },
};

export function gameLobby({ done, lang, cards, plates, href, sceneCaption, esc }) {
  const [choose, start] = controls[lang];
  const missions = Object.entries(plates).map(([route, key]) => {
    const card = cards.find(c => route === `${c.tab}/${c.slug}`);
    const file = `${key}-${scene[key]}.webp`;

    return {
      label: esc(choices[lang][key]),
      title: esc(card.title[lang]),
      caption: esc(sceneCaption(card, key)),
      key, image: `/assets/rehearsals/${file}`,
      url: `${href(lang, card)}#rehearsal-start`,
    };
  });
  return `<section class="lobby" aria-labelledby="mission-label">
    <h1 id="mission-label">${esc(choose)}</h1>
    <div class="mission-picker" role="radiogroup" aria-labelledby="mission-label">
      ${missions.map(({ key, label, title, caption, image, url }, i) => `
        <div class="mission" data-story="${key}">
          <label class="mission-thumb">
            <input type="radio" name="mission"${i === 0 ? ' checked' : ''}>
            <img alt="${label}" aria-hidden="true" src="${image}">
            <span>${label}</span>
          </label>
          <div class="mission-scene">
            <img alt="${caption}" src="${i === 0 ? '/assets/rehearsals/lobby.webp' : image}"${i === 0 ? ' fetchpriority="high"' : ''}>
            <h2>${title}</h2><span class="mission-done" hidden>✓ ${done}</span>
          </div>
          <a class="mission-launch" href="${url}" aria-label="${esc(start)} · ${title}">
            <span aria-hidden="true"></span>${esc(start)}
          </a>
        </div>`).join('')}
    </div>
  </section>`;
}
