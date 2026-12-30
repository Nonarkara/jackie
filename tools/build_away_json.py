#!/usr/bin/env python3
"""Write content/away.json from the English ways plus translations."""
import json
from pathlib import Path
from away_ways import WAYS
from away_i18n import I18N
import away_i18n_b  # noqa: F401
import away_i18n_c  # noqa: F401
import away_i18n_d  # noqa: F401
import away_i18n_e  # noqa: F401
import away_i18n_f  # noqa: F401
import away_i18n_g  # noqa: F401

ROOT = Path(__file__).resolve().parents[1]
LANGS = ["en", "th", "zh", "ja", "ko"]

def loc(slug, field, en):
    out = {"en": en}
    for lang in LANGS[1:]:
        out[lang] = I18N[slug][lang][field]
    return out

ways = []
for slug, group, tab, source, title, say, a, b, c, why in WAYS:
    sources = [source]
    if slug == "after-assault-care":
        sources = ["usdoj-2024-national-protocol", "acog-2015-emergency-contraception", "tanner-2025-cdc-npep"]
    ways.append({
        "slug": slug,
        "group": group,
        "tab": tab,
        "sources": sources,
        "title": loc(slug, "title", title),
        "say": loc(slug, "say", say),
        "do": {
            lang: [a, b, c] if lang == "en" else I18N[slug][lang]["do"]
            for lang in LANGS
        },
        "why": loc(slug, "why", why),
    })

missing = [w["slug"] for w in ways if w["slug"] not in I18N]
if missing:
    raise SystemExit(f"missing translations: {missing}")
if len(ways) != 100:
    raise SystemExit(f"expected 100 ways, got {len(ways)}")

data = {
    "title": {
        "en": "David vs Goliath: 100 ways to get away",
        "th": "ดาวิดกับโกลิอัท: 100 วิธีเอาตัวรอด",
        "zh": "大卫对歌利亚：100 种脱身办法",
        "ja": "ダビデとゴリアテ：逃げるための100の方法",
        "ko": "다윗과 골리앗: 빠져나가는 100가지 방법",
    },
    "lead": {
        "en": "For a smaller, weaker, or outnumbered person. The aim is to get away safely, not to win a fight.",
        "th": "สำหรับคนที่ตัวเล็กกว่า อ่อนแอกว่า หรือมีจำนวนน้อยกว่า เป้าหมายคือออกไปอย่างปลอดภัย ไม่ใช่ชนะการต่อสู้",
        "zh": "给较小、较弱或寡不敌众的人。目标是安全离开，不是打赢。",
        "ja": "体が小さい、力が弱い、人数が少ない人のため。目的は安全に離れることであり、喧嘩に勝つことではない。",
        "ko": "더 작거나, 약하거나, 수가 적은 사람을 위한 것이다. 목표는 안전하게 벗어나는 것이지 싸워 이기는 것이 아니다.",
    },
    "groups": [
        {"id": "awareness", "label": {"en": "See it early", "th": "เห็นแต่เนิ่น", "zh": "及早察觉", "ja": "早く気づく", "ko": "일찍 알아채기"}},
        {"id": "boundaries", "label": {"en": "Say it and leave", "th": "พูดแล้วจากไป", "zh": "说清楚然后离开", "ja": "伝えて離れる", "ko": "말하고 떠나기"}},
        {"id": "distance", "label": {"en": "Make space", "th": "สร้างระยะ", "zh": "拉开距离", "ja": "距離を取る", "ko": "거리 만들기"}},
        {"id": "place", "label": {"en": "Use the place", "th": "ใช้สถานที่", "zh": "利用环境", "ja": "場所を使う", "ko": "장소 이용하기"}},
        {"id": "noise", "label": {"en": "Noise and calls", "th": "เสียงและการโทร", "zh": "呼救与报警", "ja": "声と通報", "ko": "소리와 신고"}},
        {"id": "grabs", "label": {"en": "Break the hold", "th": "หลุดจากการจับ", "zh": "挣脱抓握", "ja": "つかみを外す", "ko": "붙잡힘에서 벗어나기"}},
        {"id": "ground", "label": {"en": "Get up", "th": "ลุกขึ้น", "zh": "从地上起来", "ja": "起き上がる", "ko": "일어나기"}},
        {"id": "many", "label": {"en": "Outnumbered", "th": "เมื่อมีคนมากกว่า", "zh": "寡不敌众", "ja": "多勢に無勢", "ko": "수가 밀릴 때"}},
        {"id": "transit", "label": {"en": "Vehicles and transit", "th": "รถและการเดินทาง", "zh": "车辆与交通", "ja": "車と交通", "ko": "차량과 교통"}},
        {"id": "women", "label": {"en": "Women", "th": "ผู้หญิง", "zh": "女性", "ja": "女性", "ko": "여성"}},
        {"id": "jungle", "label": {"en": "Outmatched by the place", "th": "เมื่อสถานที่เหนือกว่า", "zh": "环境比人更强", "ja": "場所に勝てないとき", "ko": "장소가 더 강할 때"}},
        {"id": "after", "label": {"en": "After", "th": "หลังจากนั้น", "zh": "事后", "ja": "そのあと", "ko": "그 이후"}},
    ],
    "ways": ways,
}
(ROOT / "content" / "away.json").write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n")
print(f"wrote {len(ways)} ways")
