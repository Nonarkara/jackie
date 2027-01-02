/**
 * Body-map diagrams. Line figures, cream fill, navy stroke.
 * Thai awaits native review.
 */

const INK = '#0b1b3f';
const CREAM = '#f7f4ec';
const RED = '#8c1d2c';
const TINT = '#d9e2ef';

/** About 7.5 heads tall. Head height 32, figure height 240. Arms clear of the torso. */
function silhouette(x, y, back) {
  const face = back
    ? `<path d="M36 52v62" fill="none" stroke="${INK}" stroke-width="1"/>`
    : `<path d="M30 19c2.5 2.2 9.5 2.2 12 0" fill="none" stroke="${INK}" stroke-width="1.2"/>
       <path d="M36 24v5" fill="none" stroke="${INK}" stroke-width="1.1"/>`;
  return `<g transform="translate(${x} ${y})" fill="${CREAM}" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round">
    <ellipse cx="36" cy="16" rx="10.5" ry="16"/>
    <path d="M32 31.5c.2 5.5 7.6 5.5 8 0"/>
    <path d="M31 37.5c-1 3-2 5-8 7.5-5 2-8 5-8 8 3 .6 6 1 8 1.2V78c0 12 1.2 22 3.2 30h19.6c2-8 3.2-18 3.2-30V55.2c2-.2 5-.6 8-1.2 0-3-3-6-8-8-6-2.5-7-4.5-8-7.5"/>
    <path d="M14 58c-4 12-5 28-3.5 42 .4 8 1.2 16 2.2 22 .6 3.4 4.2 3.6 5 .4.8-8 .4-18 .2-28 .6-12 1.6-24 3.4-34-2.2-1.6-5-2.2-7.3-2.4z"/>
    <path d="M58 58c4 12 5 28 3.5 42-.4 8-1.2 16-2.2 22-.6 3.4-4.2 3.6-5 .4-.8-8-.4-18-.2-28-.6-12-1.6-24-3.4-34 2.2-1.6 5-2.2 7.3-2.4z"/>
    <path d="M24.5 108c-.6 20-1.4 46-1.6 68-.1 12 .2 24 .6 34 .4 5 5.4 5.4 6.6.6 1.2-14 1.8-34 2.2-52 .4-16 .8-34 1.2-50.6z"/>
    <path d="M47.5 108c.6 20 1.4 46 1.6 68 .1 12-.2 24-.6 34-.4 5-5.4 5.4-6.6.6-1.2-14-1.8-34-2.2-52-.4-16-.8-34-1.2-50.6z"/>
    ${face}
  </g>`;
}

function zone(cx, cy, rx, ry, fill) {
  return `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fill}" stroke="${INK}" stroke-width="1"/>`;
}

export function mirrorMap(lang) {
  const th = lang === 'th';
  const frontX = 132;
  const backX = 214;
  const top = 6;
  const fx = frontX + 36;
  const zones = [
    { n: 1, side: 'front', zx: fx, zy: top + 16, label: th ? 'ศีรษะ' : 'Head', why: th ? 'สมอง การหมุนทำให้สมองบาดเจ็บ' : 'Brain. Rotation drives brain injury.', src: 'S21 S22' },
    { n: 2, side: 'front', zx: fx, zy: top + 42, label: th ? 'คอ' : 'Neck', full: th ? 'คอ คาโรติด ทางเดินหายใจ' : 'Neck, carotid, airway', why: th ? 'หลอดเลือดและทางเดินหายใจอยู่ใกล้ผิว' : 'Vessels and the airway sit near the surface.', src: 'S52 S68' },
    { n: 3, side: 'front', zx: fx, zy: top + 78, label: th ? 'หน้าอก' : 'Chest', full: th ? 'หน้าอก หัวใจ ปอด' : 'Chest, heart, lungs', why: th ? 'หน้าอกซ้ายบาดเจ็บบ่อยในชุดคดีหนึ่ง' : 'Left chest was the most injured area in one series.', src: 'S52' },
    { n: 4, side: 'front', zx: fx, zy: top + 108, label: th ? 'ท้อง' : 'Belly', full: th ? 'ท้อง ตับ' : 'Belly, liver', why: th ? 'เลือดออกภายใน' : 'Internal bleeding.', src: 'S52' },
    { n: 6, side: 'front', zx: fx, zy: top + 136, label: th ? 'ขาหนีบ' : 'Groin', full: th ? 'ขาหนีบและต้นขาด้านใน' : 'Groin and inner thigh', why: th ? 'หลอดเลือดต้นขาอยู่ใกล้ผิว' : 'Femoral vessels are near the surface.', src: 'S55' },
    { n: 5, side: 'back', zx: backX + 58, zy: top + 64, label: th ? 'รักแร้' : 'Armpit', why: th ? 'หลอดเลือดรักแร้อยู่ใกล้ผิว ห้ามเลือดยาก' : 'Axillary vessels sit near the surface. Bleeding is hard to control.', src: 'S55' },
    { n: 6, side: 'back', zx: backX + 36, zy: top + 150, label: th ? 'ต้นขาด้านใน' : 'Inner thigh', why: th ? 'หลอดเลือดต้นขาอยู่ใกล้ผิว' : 'Femoral vessels are near the surface.', src: 'S55' },
  ];
  const marks = zones.map((z) => {
    if (z.side === 'front') {
      return `${zone(z.zx, z.zy, z.n === 1 ? 9 : 8, z.n === 1 ? 11 : 6, z.n % 2 ? 'url(#hatch-protect)' : TINT)}
        <path d="M72 ${z.zy} H${z.zx - 11}" fill="none" stroke="${INK}" stroke-width="1"/>
        <text x="4" y="${z.zy + 4}" font-size="12" fill="${INK}">${z.n} ${z.label}</text>`;
    }
    return `${zone(z.zx, z.zy, 6, 6, TINT)}
      <path d="M${z.zx + 7} ${z.zy} H290" fill="none" stroke="${INK}" stroke-width="1"/>
      <text x="296" y="${z.zy + 4}" font-size="12" fill="${INK}">${z.n} ${z.label}</text>`;
  }).join('');
  const ordered = [1, 2, 3, 4, 5, 6].map((n) => zones.find((z) => z.n === n && z.side === 'front') || zones.find((z) => z.n === n));
  const rows = ordered.map((z) => `<li><strong>${z.full || z.label}.</strong> ${z.why} ${z.src}</li>`).join('');
  return `<figure class="mirror-map">
    <svg viewBox="0 0 390 262" role="img" aria-label="${th ? 'แผนที่ป้องตัวเอง' : 'Protect yourself map'}">
      <defs>
        <pattern id="hatch-protect" width="5" height="5" patternUnits="userSpaceOnUse">
          <path d="M0 5L5 0" stroke="${INK}" stroke-width="0.8"/>
        </pattern>
      </defs>
      <rect width="390" height="262" fill="${CREAM}"/>
      ${silhouette(frontX, top, false)}
      ${silhouette(backX, top, true)}
      ${marks}
      <text x="146" y="256" font-size="12" fill="${INK}">${th ? 'ด้านหน้า' : 'Front'}</text>
      <text x="228" y="256" font-size="12" fill="${INK}">${th ? 'ด้านหลัง' : 'Back'}</text>
    </svg>
    <ol class="zone-why">${rows}</ol>
    <figcaption>${th ? 'ป้องกันส่วนเหล่านี้ของตัวเอง และไม่ใช้เป็นจุดทำร้ายผู้อื่น' : 'Protect these on yourself. Do not target them on anyone.'}</figcaption>
  </figure>`;
}

function panel(inner) {
  return `<div class="reflex-panel">${inner}</div>`;
}

export function reflexStrip(lang, kind) {
  const th = lang === 'th';
  const strips = {
    shout: {
      onset: '65 ms',
      evidence: th ? 'หลักฐาน: ปานกลาง' : 'Evidence: moderate',
      do: `<svg viewBox="0 0 120 120" aria-hidden="true">
        <path d="M18 28c6 34 18 52 42 58 24-6 36-24 42-58" fill="${CREAM}" stroke="${INK}" stroke-width="2"/>
        <path d="M40 62c6-8 14-8 20 0 6-8 14-8 20 0-6 10-14 14-20 14s-14-4-20-14z" fill="${CREAM}" stroke="${INK}" stroke-width="2"/>
        <path d="M46 66h28" fill="none" stroke="${INK}" stroke-width="1.5"/>
        <path class="mech-wave" d="M86 52c8 6 8 16 0 22" fill="none" stroke="${INK}" stroke-width="2"/>
        <path class="mech-wave" d="M96 44c12 10 12 28 0 38" fill="none" stroke="${INK}" stroke-width="2"/>
      </svg>`,
      mech: `<svg viewBox="0 0 120 120" aria-hidden="true">
        <path class="mech-wave" d="M6 28c5 4 5 10 0 14" fill="none" stroke="${INK}" stroke-width="2"/>
        <path d="M22 22c10 2 14 10 12 20-2 8-8 12-14 10" fill="none" stroke="${INK}" stroke-width="2"/>
        <path d="M36 40h18" stroke="${INK}" stroke-width="1.5"/>
        <circle cx="62" cy="40" r="7" fill="${INK}"/>
        <path d="M62 47v12" stroke="${INK}" stroke-width="1.5"/>
        <path class="mech-flinch" d="M40 96c10-8 30-8 42 2" fill="none" stroke="${INK}" stroke-width="2"/>
        <circle cx="60" cy="72" r="8" fill="${CREAM}" stroke="${INK}" stroke-width="1.6"/>
        <path d="M52 82h16v18H52z" fill="${CREAM}" stroke="${INK}" stroke-width="1.6"/>
        <path d="M52 86l-10 8M68 86l10 8" fill="none" stroke="${INK}" stroke-width="1.6"/>
      </svg>`,
      note: th ? 'รีเฟล็กซ์สะดุ้ง ผลต่อการหนียังไม่ได้วัด' : 'Startle reflex. Escape effect not measured.',
    },
    thumb: {
      onset: th ? 'ยังไม่วัด' : 'not measured',
      evidence: th ? 'หลักฐาน: แนวทางจากการสอน' : 'Evidence: coaching tradition',
      do: `<svg viewBox="0 0 120 120" aria-hidden="true">
        <rect x="8" y="52" width="46" height="18" rx="9" fill="${CREAM}" stroke="${INK}" stroke-width="2"/>
        <path d="M50 48c10-2 16 6 14 16-2 8-10 10-16 6" fill="${CREAM}" stroke="${INK}" stroke-width="2"/>
        <path d="M78 28c16 8 22 24 14 40-12 6-24-2-26-14" fill="${CREAM}" stroke="${RED}" stroke-width="2"/>
        <path d="M70 46c-12 2-16 12-8 18" fill="none" stroke="${RED}" stroke-width="4" stroke-linecap="round"/>
        <path d="M86 40c2 10 0 18-6 22M96 46c1 9-1 16-6 20M104 54c0 8-2 14-6 16" fill="none" stroke="${RED}" stroke-width="3.5" stroke-linecap="round"/>
        <path d="M62 58c6 2 8 8 4 12" fill="none" stroke="${INK}" stroke-width="1.2" stroke-dasharray="2 2"/>
        <path d="M48 24c14-10 32-6 40 8" fill="none" stroke="${INK}" stroke-width="1.8"/>
        <path d="M84 24l8 8-10 3" fill="none" stroke="${INK}" stroke-width="1.8"/>
      </svg>`,
      mech: `<svg viewBox="0 0 120 120" aria-hidden="true">
        <rect x="14" y="58" width="42" height="16" rx="8" fill="${CREAM}" stroke="${INK}" stroke-width="2"/>
        <path d="M52 54c9-1 14 6 12 14" fill="${CREAM}" stroke="${INK}" stroke-width="2"/>
        <path d="M74 32c14 6 18 22 10 36" fill="none" stroke="${RED}" stroke-width="4" stroke-linecap="round"/>
        <path d="M66 48c-10 2-12 12-4 16" fill="none" stroke="${RED}" stroke-width="4" stroke-linecap="round"/>
        <path d="M58 56h10" stroke="${INK}" stroke-width="1.2" stroke-dasharray="2 2"/>
        <path class="mech-turn" d="M46 40c8-16 28-18 40-4" fill="none" stroke="${INK}" stroke-width="2"/>
        <path d="M82 28l8 8-10 2" fill="none" stroke="${INK}" stroke-width="1.8"/>
      </svg>`,
      note: th ? 'หมุนไปทางช่องที่นิ้วโป้งปิดไว้ ไม่มีงานวิจัยวัดการหนีตามทิศ' : 'Turn toward the gap closed by the thumb. No study measured escape by direction.',
    },
    blink: {
      onset: '10–75 ms',
      evidence: th ? 'หลักฐาน: หนักแน่น' : 'Evidence: strong',
      do: `<svg viewBox="0 0 120 120" aria-hidden="true">
        <path d="M16 64c14-24 74-24 88 0-14 24-74 24-88 0z" fill="${CREAM}" stroke="${INK}" stroke-width="2"/>
        <circle cx="60" cy="64" r="12" fill="${INK}"/>
        <circle cx="64" cy="60" r="3.5" fill="${CREAM}"/>
      </svg>`,
      mech: `<svg viewBox="0 0 120 120" aria-hidden="true">
        <path d="M16 68c14-22 74-22 88 0" fill="none" stroke="${INK}" stroke-width="2"/>
        <path d="M16 68c14 20 74 20 88 0" fill="none" stroke="${INK}" stroke-width="2"/>
        <circle cx="60" cy="68" r="11" fill="${INK}"/>
        <path class="mech-lid" d="M16 68c14-22 74-22 88 0v2H16z" fill="${CREAM}" stroke="${INK}" stroke-width="2"/>
      </svg>`,
      note: th ? 'เปลือกตาปิดเอง ไม่สอนให้ทำร้ายตา' : 'The eyelid closes by reflex. Eye strikes are not taught.',
    },
    withdraw: {
      onset: '50–150 ms',
      evidence: th ? 'หลักฐาน: ปานกลาง' : 'Evidence: moderate',
      do: `<svg viewBox="0 0 120 120" aria-hidden="true">
        <path d="M10 74c16-4 28-2 40 4 8 4 14 4 20 0 4 8-2 16-12 16H18c-6-2-10-10-8-20z" fill="${CREAM}" stroke="${INK}" stroke-width="2"/>
        <circle cx="96" cy="78" r="5" fill="${RED}"/>
        <path d="M62 52l-18-14" fill="none" stroke="${INK}" stroke-width="1.6"/>
        <path d="M48 36l-8 4 6 6" fill="none" stroke="${INK}" stroke-width="1.6"/>
      </svg>`,
      mech: `<svg viewBox="0 0 120 120" aria-hidden="true">
        <path d="M8 92h26" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>
        <circle cx="38" cy="92" r="4" fill="${RED}"/>
        <path class="mech-nerve" d="M42 88c12-18 20-30 30-40" fill="none" stroke="${INK}" stroke-width="1.6"/>
        <rect x="68" y="22" width="20" height="36" rx="3" fill="${CREAM}" stroke="${INK}" stroke-width="1.6"/>
        <path d="M78 28v24" stroke="${INK}" stroke-width="1.2"/>
        <path class="mech-nerve" d="M68 50c-14 12-18 24-30 32" fill="none" stroke="${INK}" stroke-width="1.6"/>
        <path d="M22 104c10 8 24 8 34-2" fill="none" stroke="${INK}" stroke-width="2"/>
      </svg>`,
      note: th ? 'แขนขาชักหนี ไม่ได้แปลว่ามือที่จับจะปล่อย' : 'The limb pulls away. A grip may not release.',
    },
  };
  const s = strips[kind];
  const long = s.onset.length > 8 ? ' onset-long' : '';
  return `<div class="reflex-strip">
    ${panel(s.do)}
    ${panel(s.mech)}
    ${panel(`<p class="onset${long}">${s.onset}</p><p class="why-rating">${s.evidence}</p><p class="run-cue">${th ? 'แล้วหนี' : 'Then run'}</p>`)}
  </div>
  <p class="reflex-note">${s.note}</p>`;
}

export function notTaughtMap(lang) {
  const th = lang === 'th';
  const ox = 108;
  const oy = 8;
  const marks = [
    { n: 1, x: ox + 36, y: oy + 16, side: 'left', label: th ? 'ตา' : 'Eyes', why: th ? 'บาดเจ็บถาวรได้' : 'Injury can be permanent.' },
    { n: 2, x: ox + 36, y: oy + 26, side: 'left', label: th ? 'จมูก' : 'Nose', why: th ? 'กระดูกหักได้' : 'The bone can break.' },
    { n: 3, x: ox + 36, y: oy + 96, side: 'left', label: th ? 'ลิ้นปี่' : 'Solar plexus', why: th ? 'อวัยวะภายในบาดเจ็บได้' : 'Internal organs can be injured.' },
    { n: 4, x: ox + 36, y: oy + 136, side: 'right', label: th ? 'ขาหนีบ' : 'Groin', why: th ? 'อาจฉีกขาด และไม่มีหลักฐานว่าช่วยให้หนี' : 'Can rupture. No evidence it helps escape.' },
    { n: 5, x: ox + 28, y: oy + 176, side: 'left', label: th ? 'เข่า' : 'Knee', why: th ? 'เอ็นฉีกได้' : 'A ligament can tear.' },
    { n: 6, x: ox + 50, y: oy + 176, side: 'right', label: th ? 'นอกเข่า' : 'Outer knee', why: th ? 'เส้นประสาทบาดเจ็บค้างได้' : 'Nerve injury can last.' },
  ];
  const labelY = { 1: 18, 2: 40, 3: 104, 4: 144, 5: 184, 6: 184 };
  const drawn = marks.map((m) => {
    const ly = labelY[m.n];
    const dot = `<circle cx="${m.x}" cy="${m.y}" r="3.5" fill="${RED}"/>`;
    if (m.side === 'left') {
      return `${dot}<path d="M${m.x - 6} ${m.y} H100 V${ly} H92" fill="none" stroke="${INK}" stroke-width="1"/>
        <text x="4" y="${ly + 4}" font-size="12" fill="${INK}">${m.n} ${m.label}</text>`;
    }
    return `${dot}<path d="M${m.x + 6} ${m.y} H184 V${ly} H190" fill="none" stroke="${INK}" stroke-width="1"/>
      <text x="194" y="${ly + 4}" font-size="12" fill="${INK}">${m.n} ${m.label}</text>`;
  }).join('');
  return `<figure class="mirror-map">
    <svg viewBox="0 0 300 256" role="img" aria-label="${th ? 'ไม่สอน' : 'Not taught'}">
      <rect width="300" height="256" fill="${CREAM}"/>
      ${silhouette(ox, oy, false)}
      ${drawn}
    </svg>
    <ol class="zone-why">${marks.map((m) => `<li><strong>${m.label}.</strong> ${m.why}</li>`).join('')}</ol>
  </figure>`;
}
