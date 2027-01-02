#!/usr/bin/env node
/**
 * Build content/system.json from the 62 cards, the 100 ways, and the new moves.
 * The generated file is the one taxonomy the three doors read.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));

const OUTLINE = read('content/outline.json');
const AWAY = read('content/away.json');
const NEW = read('content/new-moves.json');

const CARD_CHAPTER = {
  spot: 'spot',
  run: 'avoid',
  strike: 'outmatched',
  women: 'women',
  jungle: 'lost',
  after: 'after',
};

const CARD_OVERRIDE = {
  'run/shouting': 'say',
  'run/crowd-help': 'say',
  'run/wrist-grab': 'hold',
  'run/held-from-behind': 'hold',
  'run/on-the-ground': 'hold',
  'run/public-transport': 'transit',
  'run/taxi': 'transit',
  'run/lift': 'transit',
  'spot/followed': 'spot',
  'spot/group': 'outmatched',
  'spot/weapon-cues': 'outmatched',
};

const WAY_CHAPTER = {
  awareness: 'spot',
  boundaries: 'say',
  distance: 'space',
  place: 'avoid',
  noise: 'say',
  grabs: 'hold',
  ground: 'hold',
  many: 'outmatched',
  transit: 'transit',
  women: 'women',
  jungle: 'lost',
  after: 'after',
};

const DEDUPE = [
  { keep: 'card:spot/followed', also: ['way:trust-the-unease', 'way:cross-the-road', 'way:change-pace'] },
  { keep: 'card:run/wrist-grab', also: ['way:wrist-to-thumb'] },
  { keep: 'new:collar-grab', also: ['way:clothing-grab'] },
  { keep: 'card:run/held-from-behind', also: ['way:bear-hug-behind'] },
  { keep: 'card:run/on-the-ground', also: ['way:cover-the-head'] },
  { keep: 'card:run/public-transport', also: ['way:miss-the-empty-carriage'] },
  { keep: 'new:robbery', also: ['way:leave-property'] },
  { keep: 'new:stick', also: ['way:weapon-changes-choice'] },
  { keep: 'card:spot/group', also: ['way:do-not-stand-and-trade'] },
  { keep: 'card:run/shouting', also: ['way:specific-shout'] },
  { keep: 'card:after/head-injury', also: ['way:head-injury-watch'] },
  { keep: 'card:after/bleeding', also: ['way:pressure-on-bleeding'] },
];

const ANIMATED = {
  'card:spot/followed': 'followed',
  'card:run/wrist-grab': 'wrist',
  'card:run/held-from-behind': 'behind',
  'card:run/public-transport': 'transit',
  'card:spot/pre-attack': 'threat',
  'card:spot/group': 'outnumbered',
  'card:run/on-the-ground': 'ground',
  'card:after/emergency-call': 'after',
  'card:run/shouting': 'shout',
  'new:punched-face': 'punched',
  'new:robbery': 'robbery',
  'new:arms-locked': 'behind',
  'new:stick': 'stick',
  'new:bigger-person': 'bigger',
  'new:collar-grab': 'collar',
  'new:front-choke': 'choke',
};

const HELP_NOW = [
  { id: 'choke', move: 'new:front-choke' },
  { id: 'followed', move: 'card:spot/followed' },
  { id: 'wrist', move: 'card:run/wrist-grab' },
  { id: 'collar', move: 'new:collar-grab' },
  { id: 'behind', move: 'card:run/held-from-behind' },
  { id: 'two', move: 'new:arms-locked' },
  { id: 'transit', move: 'card:run/public-transport' },
  { id: 'threatened', move: 'card:spot/pre-attack' },
  { id: 'punched', move: 'new:punched-face' },
  { id: 'robbed', move: 'new:robbery' },
  { id: 'stick', move: 'new:stick' },
  { id: 'bigger', move: 'new:bigger-person' },
  { id: 'outnumbered', move: 'card:spot/group' },
  { id: 'ground', move: 'card:run/on-the-ground' },
  { id: 'after', move: 'card:after/emergency-call' },
];

const items = [];

for (const card of OUTLINE.cards.filter((c) => c.status === 'ready')) {
  const ref = `${card.tab}/${card.slug}`;
  const id = `card:${ref}`;
  items.push({
    id,
    kind: 'card',
    ref,
    chapter: CARD_OVERRIDE[ref] || CARD_CHAPTER[card.tab],
    animation: ANIMATED[id] || null,
    title: card.title,
  });
}

for (const way of AWAY.ways) {
  const id = `way:${way.slug}`;
  items.push({
    id,
    kind: 'way',
    ref: way.slug,
    chapter: WAY_CHAPTER[way.group],
    animation: ANIMATED[id] || null,
    title: way.title,
  });
}

for (const move of NEW.moves) {
  const id = `new:${move.id}`;
  items.push({
    id,
    kind: 'new',
    ref: move.id,
    chapter: move.chapter,
    animation: move.animation,
    title: move.title,
    helpNow: true,
  });
}

const chapters = [
  { id: 'spot', title: { en: 'Spot it early', th: 'สังเกตแต่เนิ่น', zh: '及早察觉', ja: '早く気づく', ko: '일찍 알아채기' } },
  { id: 'avoid', title: { en: 'Avoid and leave', th: 'หลีกแล้วออกไป', zh: '避开并离开', ja: '避けて離れる', ko: '피하고 떠나기' } },
  { id: 'say', title: { en: 'Say it', th: 'พูดออกไป', zh: '说出来', ja: '言葉にする', ko: '말하기' } },
  { id: 'space', title: { en: 'Make space', th: 'สร้างระยะ', zh: '拉开距离', ja: '距離を取る', ko: '거리 만들기' } },
  { id: 'hold', title: { en: 'Break a hold', th: 'หลุดจากการจับ', zh: '挣脱抓握', ja: 'つかまれたとき', ko: '잡혔을 때 벗어나기' } },
  { id: 'outmatched', title: { en: 'Outnumbered or outmatched', th: 'น้อยกว่าหรือเสียเปรียบ', zh: '人少或处于劣势', ja: '人数や力が劣るとき', ko: '수가 적거나 힘이 밀릴 때' } },
  { id: 'transit', title: { en: 'Transit and vehicles', th: 'รถและยานพาหนะ', zh: '交通与车辆', ja: '交通と乗り物', ko: '교통과 차량' } },
  { id: 'women', title: { en: 'Women', th: 'ผู้หญิง', zh: '女性', ja: '女性', ko: '여성' } },
  { id: 'after', title: { en: 'After', th: 'หลังจากนั้น', zh: '事后', ja: 'そのあと', ko: '그 이후' } },
  { id: 'lost', title: { en: 'If you are lost', th: 'ถ้าหลงทาง', zh: '如果迷路', ja: '道に迷ったとき', ko: '길을 잃었을 때' } },
];

const animated = items.filter((item) => item.animation).map((item) => item.id);
const staticItems = items.filter((item) => !item.animation).map((item) => item.id);

const system = {
  _note: 'One taxonomy for Help now, Help someone, and Learn. Generated by tools/make-system.mjs. Do not keep a second copy of a move for a second door.',
  chapters,
  helpNow: HELP_NOW,
  items,
  dedupe: DEDUPE,
  slots: NEW.slots,
  animation: {
    animated,
    static: staticItems,
    note: 'Help now situations and the seven new moves are animated. Every other item shows a static key-frame strip until it is animated.',
  },
};

fs.writeFileSync(path.join(ROOT, 'content/system.json'), JSON.stringify(system, null, 2) + '\n');
console.log(`system: ${items.length} items, ${animated.length} animated, ${staticItems.length} static, ${chapters.length} chapters`);
