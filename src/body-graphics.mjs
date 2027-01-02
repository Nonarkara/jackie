/**
 * Body-map diagrams. Line figures, cream fill, navy stroke.
 * Thai awaits native review.
 */

const INK = '#0b1b3f';
const CREAM = '#f7f4ec';
const RED = '#8c1d2c';

function silhouette(x, back) {
  const face = back
    ? ''
    : `<path d="M${x + 34} 28c2 2 6 2 8 0" fill="none" stroke="${INK}" stroke-width="1.4"/>`;
  return `<g fill="${CREAM}" stroke="${INK}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">
    <ellipse cx="${x + 38}" cy="28" rx="15" ry="18"/>
    <path d="M${x + 32} 44c-1 8 13 8 12 0"/>
    <path d="M${x + 18} 58c6-8 34-8 40 0l8 10-6 6v46c0 10-4 16-8 18h-28c-4-2-8-8-8-18V74l-6-6z"/>
    <path d="M${x + 16} 66c-8 4-12 16-12 30l2 28c0 6 6 8 8 2l4-26"/>
    <path d="M${x + 60} 66c8 4 12 16 12 30l-2 28c0 6-6 8-8 2l-4-26"/>
    <path d="M${x + 24} 138c-2 28-4 52-6 78 0 8 8 10 12 4l8-46"/>
    <path d="M${x + 52} 138c2 28 4 52 6 78 0 8-8 10-12 4l-8-46"/>
    ${face}
  </g>`;
}

function zone(cx, cy, rx, ry, fill) {
  return `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fill}" stroke="${INK}" stroke-width="1"/>`;
}

export function mirrorMap(lang) {
  const th = lang === 'th';
  const zones = [
    { n: 1, y: 28, label: th ? 'ศีรษะ' : 'Head', why: th ? 'สมอง การหมุนทำให้สมองบาดเจ็บ' : 'Brain. Rotation drives brain injury.', src: 'S21 S22' },
    { n: 2, y: 52, label: th ? 'คอ คาโรติด ทางเดินหายใจ' : 'Neck, carotid, airway', why: th ? 'หลอดเลือดและทางเดินหายใจอยู่ใกล้ผิว' : 'Vessels and the airway sit near the surface.', src: 'S52 S68' },
    { n: 3, y: 86, label: th ? 'หน้าอก หัวใจ ปอด' : 'Chest, heart, lungs', why: th ? 'หน้าอกซ้ายบาดเจ็บบ่อยในชุดคดีหนึ่ง' : 'Left chest was the most injured area in one series.', src: 'S52' },
    { n: 4, y: 112, label: th ? 'ท้อง ตับ' : 'Belly, liver', why: th ? 'เลือดออกภายใน' : 'Internal bleeding.', src: 'S52' },
    { n: 5, y: 78, label: th ? 'รักแร้' : 'Armpit', why: th ? 'หลอดเลือดรักแร้อยู่ใกล้ผิว ห้ามเลือดยาก' : 'Axillary vessels are near the surface. Bleeding is hard to control.', src: 'S55' },
    { n: 6, y: 148, label: th ? 'ขาหนีบและต้นขาด้านใน' : 'Groin and inner thigh', why: th ? 'หลอดเลือดต้นขาอยู่ใกล้ผิว' : 'Femoral vessels are near the surface.', src: 'S55' },
  ];
  const leaders = zones.map((z, i) => {
    const fromX = i === 4 ? 58 : 118;
    return `<path d="M${fromX} ${z.y} H168" fill="none" stroke="${INK}" stroke-width="1"/>
      <circle cx="178" cy="${z.y}" r="8" fill="${CREAM}" stroke="${INK}" stroke-width="1"/>
      <text x="174" y="${z.y + 4}" font-size="10" fill="${INK}">${z.n}</text>`;
  }).join('');
  const list = zones.map((z) => `<li><strong>${z.label}.</strong> ${z.why} ${z.src}</li>`).join('');
  return `<figure class="mirror-map">
    <svg viewBox="0 0 200 250" role="img" aria-label="${th ? 'แผนที่ป้องตัวเอง' : 'Protect yourself map'}">
      <defs>
        <pattern id="hatch" width="5" height="5" patternUnits="userSpaceOnUse">
          <path d="M0 5L5 0" stroke="${INK}" stroke-width="0.8"/>
        </pattern>
      </defs>
      <rect width="200" height="250" fill="${CREAM}"/>
      ${silhouette(8, false)}
      ${silhouette(78, true)}
      ${zone(46, 28, 12, 14, 'url(#hatch)')}
      ${zone(46, 52, 10, 7, '#d9e2ef')}
      ${zone(46, 86, 16, 12, 'url(#hatch)')}
      ${zone(46, 112, 14, 10, '#d9e2ef')}
      ${zone(24, 78, 6, 8, 'url(#hatch)')}
      ${zone(46, 148, 12, 8, '#d9e2ef')}
      ${leaders}
      <text x="28" y="236" font-size="11" fill="${INK}">${th ? 'ด้านหน้า' : 'Front'}</text>
      <text x="98" y="236" font-size="11" fill="${INK}">${th ? 'ด้านหลัง' : 'Back'}</text>
    </svg>
    <ol class="zone-why">${list}</ol>
    <figcaption>${th ? 'ป้องกันส่วนเหล่านี้ของตัวเอง และไม่ใช้เป็นจุดทำร้ายผู้อื่น' : 'Protect these on yourself. Do not target them on anyone.'}</figcaption>
  </figure>`;
}

function panel(title, inner) {
  return `<div class="reflex-panel"><p class="reflex-kicker">${title}</p>${inner}</div>`;
}

export function reflexStrip(lang, kind) {
  const th = lang === 'th';
  const you = th ? 'สิ่งที่คุณทำ' : 'What you do';
  const body = th ? 'สิ่งที่ร่างกายทำ' : 'What the body does';
  const time = th ? 'เวลา' : 'Time';
  const strips = {
    shout: {
      onset: '65 ms',
      evidence: th ? 'หลักฐาน: ปานกลาง' : 'Evidence: moderate',
      do: `<svg viewBox="0 0 110 230" aria-hidden="true">${silhouette(4, false)}<text x="72" y="24" font-size="12" fill="${INK}">${th ? 'ช่วยด้วย' : 'Help'}</text></svg>`,
      mech: `<svg viewBox="0 0 160 90" aria-hidden="true">
        <path class="mech-wave" d="M8 28c8 6 8 18 0 24" fill="none" stroke="${INK}" stroke-width="2"/>
        <path class="mech-wave" d="M16 22c12 10 12 26 0 36" fill="none" stroke="${INK}" stroke-width="2"/>
        <circle cx="48" cy="40" r="8" fill="none" stroke="${INK}" stroke-width="2"/>
        <path class="mech-arc" d="M56 40c18 0 22 16 40 16" fill="none" stroke="${INK}" stroke-width="2"/>
        <rect x="96" y="46" width="28" height="16" rx="4" fill="none" stroke="${INK}" stroke-width="2"/>
        <text x="100" y="58" font-size="9" fill="${INK}">${th ? 'ก้านสมอง' : 'brainstem'}</text>
      </svg>`,
      note: th ? 'รีเฟล็กซ์สะดุ้ง ผลต่อการหนียังไม่ได้วัด' : 'Startle reflex. Escape effect not measured.',
    },
    thumb: {
      onset: th ? 'ยังไม่วัด' : 'not measured',
      evidence: th ? 'หลักฐาน: แนวทางจากการสอน' : 'Evidence: coaching tradition',
      do: `<svg viewBox="0 0 120 90" aria-hidden="true"><circle cx="40" cy="40" r="16" fill="none" stroke="${RED}" stroke-width="6"/><path d="M54 30c8-8 14 2 8 12" fill="none" stroke="${RED}" stroke-width="4"/><path d="M28 52h-10" stroke="${INK}" stroke-width="6"/></svg>`,
      mech: `<svg viewBox="0 0 160 90" aria-hidden="true">
        <circle cx="70" cy="46" r="22" fill="none" stroke="${RED}" stroke-width="7"/>
        <path d="M88 30c12-10 20 4 10 16" fill="none" stroke="${RED}" stroke-width="5"/>
        <path d="M52 58c-8 8-18 4-16-6" fill="none" stroke="${INK}" stroke-width="5"/>
        <path class="mech-turn" d="M70 18a28 28 0 0 1 24 16" fill="none" stroke="${INK}" stroke-width="2"/>
        <text x="96" y="28" font-size="10" fill="${INK}">${th ? 'ช่องนิ้วโป้ง' : 'thumb gap'}</text>
      </svg>`,
      note: th ? 'หมุนไปทางช่องที่นิ้วโป้งปิดไว้' : 'Turn toward the gap closed by the thumb.',
    },
    blink: {
      onset: '10–75 ms',
      evidence: th ? 'หลักฐาน: หนักแน่น' : 'Evidence: strong',
      do: `<svg viewBox="0 0 120 90" aria-hidden="true"><circle cx="60" cy="40" r="18" fill="none" stroke="${INK}" stroke-width="2"/><circle cx="60" cy="40" r="6" fill="${INK}"/></svg>`,
      mech: `<svg viewBox="0 0 160 90" aria-hidden="true">
        <ellipse cx="80" cy="44" rx="28" ry="16" fill="none" stroke="${INK}" stroke-width="2"/>
        <path class="mech-lid" d="M52 44c8-16 48-16 56 0" fill="none" stroke="${INK}" stroke-width="3"/>
        <circle cx="80" cy="44" r="6" fill="${INK}"/>
      </svg>`,
      note: th ? 'เปลือกตาปิดเอง ไม่สอนให้ทำร้ายตา' : 'The eyelid closes by reflex. Eye strikes are not taught.',
    },
    withdraw: {
      onset: '50–150 ms',
      evidence: th ? 'หลักฐาน: ปานกลาง' : 'Evidence: moderate',
      do: `<svg viewBox="0 0 120 90" aria-hidden="true"><path d="M20 60h50" stroke="${INK}" stroke-width="8" stroke-linecap="round"/><circle cx="78" cy="60" r="6" fill="${RED}"/></svg>`,
      mech: `<svg viewBox="0 0 160 90" aria-hidden="true">
        <path d="M16 64h36" stroke="${INK}" stroke-width="6" stroke-linecap="round"/>
        <path class="mech-nerve" d="M52 64c16 0 20-24 40-24" fill="none" stroke="${INK}" stroke-width="2"/>
        <rect x="92" y="28" width="22" height="28" rx="4" fill="none" stroke="${INK}" stroke-width="2"/>
        <path class="mech-nerve" d="M92 48c-16 8-20 20-40 20" fill="none" stroke="${INK}" stroke-width="2"/>
        <text x="94" y="46" font-size="9" fill="${INK}">${th ? 'ไขสันหลัง' : 'cord'}</text>
      </svg>`,
      note: th ? 'แขนขาชักหนี ไม่ได้แปลว่ามือที่จับจะปล่อย' : 'The limb pulls away. A grip may not release.',
    },
  };
  const s = strips[kind];
  return `<div class="reflex-strip">
    ${panel(you, s.do)}
    ${panel(body, s.mech)}
    ${panel(time, `<p class="onset">${s.onset}</p><p class="why-rating">${s.evidence}</p><p>${s.note}</p><p class="run-cue">${th ? 'แล้วหนี' : 'Then run'}</p>`)}
  </div>`;
}

export function notTaughtMap(lang) {
  const th = lang === 'th';
  const rows = [
    [th ? 'ตา' : 'Eyes', th ? 'บาดเจ็บถาวรได้' : 'Injury can be permanent.'],
    [th ? 'จมูก' : 'Nose', th ? 'กระดูกหักได้' : 'The bone can break.'],
    [th ? 'ขาหนีบ' : 'Groin', th ? 'อาจฉีกขาด และไม่มีหลักฐานว่าช่วยให้หนี' : 'Can rupture. No evidence it helps escape.'],
    [th ? 'เข่า' : 'Knee', th ? 'เอ็นฉีกได้' : 'A ligament can tear.'],
    [th ? 'ลิ้นปี่' : 'Solar plexus', th ? 'อวัยวะภายในบาดเจ็บได้' : 'Internal organs can be injured.'],
    [th ? 'เส้นประสาทนอกเข่า' : 'Outer-knee nerve', th ? 'เส้นประสาทบาดเจ็บค้างได้' : 'Nerve injury can last.'],
  ];
  return `<figure class="mirror-map">
    <svg viewBox="0 0 200 240" role="img" aria-label="${th ? 'ไม่สอน' : 'Not taught'}">
      <rect width="200" height="240" fill="${CREAM}"/>
      ${silhouette(62, false)}
      <circle cx="100" cy="28" r="5" fill="${RED}"/>
      <circle cx="100" cy="40" r="4" fill="${RED}"/>
      <circle cx="100" cy="148" r="6" fill="${RED}"/>
      <circle cx="86" cy="168" r="5" fill="${RED}"/>
      <circle cx="100" cy="108" r="6" fill="${RED}"/>
      <circle cx="78" cy="168" r="5" fill="${RED}"/>
    </svg>
    <ol class="zone-why">${rows.map(([name, why]) => `<li><strong>${name}.</strong> ${why}</li>`).join('')}</ol>
  </figure>`;
}
