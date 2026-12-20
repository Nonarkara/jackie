#!/usr/bin/env python3
"""
Subset the source fonts to the characters this site actually uses, and write
src/fonts.css with an exact unicode-range per face.

Why subset: a full Noto Sans SC is ~10 MB per weight; the site needs a few
hundred glyphs. Why exact unicode-range: Chinese, Japanese and Korean share the
CJK ideograph block, so without a per-face range the browser would render
Japanese kanji with the Chinese face.

Coverage model: every page's font stack lists its own script face first and the
other script faces after it, so a stray Chinese citation on a Japanese page is
rendered by a shipped face rather than silently falling back to a system font.
This script is also the gate for that: if any character used anywhere on the
site is not covered by at least one shipped face, it exits non-zero.

    python3 tools/subset-fonts.py
"""

import re
import sys
import html as htmllib
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"
SRC_FONTS = ROOT / "assets" / "fonts-src"
OUT_FONTS = ROOT / "assets" / "fonts"
CSS_OUT = ROOT / "src" / "fonts.css"

# each face must carry the name of its own language, because the language
# switch shows every language in its own script on every page
OWN_NAME = {
    "Jost": "English",
    "Prompt": "ไทย",
    "Noto Sans SC": "中文",
    "Noto Sans JP": "日本語",
    "Noto Sans KR": "한국어",
}

# characters no face should be asked to render
SKIP = set("\n\r\t\f\v") | {chr(c) for c in range(0x00, 0x20)} | {chr(0x7F)}


def is_thai(c):
    return 0x0E00 <= ord(c) <= 0x0E7F


def is_latin(c):
    o = ord(c)
    return (
        o < 0x0250
        or 0x2000 <= o <= 0x206F
        or o in (0x20AC, 0x2122, 0x2190, 0x2191, 0x2192, 0x2193, 0x2212, 0x2215)
    )


def page_text(path: Path) -> str:
    raw = path.read_text(encoding="utf-8", errors="ignore")
    raw = re.sub(r"<script\b.*?</script>", " ", raw, flags=re.S)
    raw = re.sub(r"<style\b.*?</style>", " ", raw, flags=re.S)
    labels = []
    for tag in re.findall(r"<[^>]+>", raw):
        labels.extend(re.findall(
            r'\s(?:alt|aria-label|placeholder|data-(?:locating|denied|unavailable|timeout|notes-unavailable|clear-unavailable))="([^"]*)"',
            tag,
        ))
    body = re.sub(r"<[^>]+>", " ", raw)
    return htmllib.unescape(" ".join([body, *labels]))


def collect():
    """characters used, per language"""
    if not DIST.exists():
        sys.exit("dist/ not found — run `node build.mjs` first")
    per_lang = {}
    for langdir in sorted(p for p in DIST.iterdir() if p.is_dir() and (p / "index.html").exists()):
        chars = set()
        for html in langdir.rglob("*.html"):
            chars |= set(page_text(html))
        per_lang[langdir.name] = {c for c in chars if c not in SKIP}
    return per_lang


def to_ranges(codepoints):
    cps = sorted(codepoints)
    ranges = []
    start = prev = None
    for cp in cps:
        if start is None:
            start = prev = cp
        elif cp == prev + 1:
            prev = cp
        else:
            ranges.append((start, prev))
            start = prev = cp
    if start is not None:
        ranges.append((start, prev))
    return ", ".join(f"U+{a:04X}" if a == b else f"U+{a:04X}-{b:04X}" for a, b in ranges)


def do_subset(src: Path, dst: Path, text: str):
    """returns (missing code points in the source face, covered code points in the output)"""
    font = TTFont(str(src))
    missing = {ord(c) for c in text if ord(c) not in font.getBestCmap()}

    opts = subset.Options()
    opts.flavor = "woff2"
    opts.layout_features = ["*"]
    opts.notdef_outline = True
    opts.name_IDs = ["*"]
    sub = subset.Subsetter(options=opts)
    sub.populate(text=text)
    sub.subset(font)

    OUT_FONTS.mkdir(parents=True, exist_ok=True)
    font.flavor = "woff2"
    font.save(str(dst))
    covered = set(TTFont(str(dst)).getBestCmap().keys())
    font.close()
    return missing, covered


def main():
    per_lang = collect()
    allchars = set().union(*per_lang.values())

    sources = {
        "Jost": SRC_FONTS / "Jost[wght].ttf",
        "Prompt": SRC_FONTS / "Prompt-Regular.ttf",
        "Noto Sans SC": SRC_FONTS / "NotoSansSC[wght].ttf",
        "Noto Sans JP": SRC_FONTS / "NotoSansJP[wght].ttf",
        "Noto Sans KR": SRC_FONTS / "NotoSansKR[wght].ttf",
    }
    missing_src = [n for n, p in sources.items() if not p.exists()]
    if missing_src:
        sys.exit("missing source fonts (%s) — run `node tools/fetch-fonts.mjs`" % ", ".join(missing_src))

    # what each face could draw, if we asked it to
    can = {}
    for fam, p in sources.items():
        f = TTFont(str(p))
        can[fam] = set(f.getBestCmap().keys())
        f.close()

    # Assign each character to the faces that should carry it. Latin goes to
    # Jost and Thai to Prompt when those faces have the glyph; everything else
    # goes to every CJK face that can draw it, so that any page's stack can
    # render a citation written in another script.
    assign = {fam: set() for fam in sources}
    unplaced = set()
    for lang, chars in per_lang.items():
        for c in chars:
            o = ord(c)
            if is_latin(c) and o in can["Jost"]:
                assign["Jost"].add(c)
            elif is_thai(c) and o in can["Prompt"]:
                assign["Prompt"].add(c)
            else:
                hits = [fam for fam in ("Noto Sans SC", "Noto Sans JP", "Noto Sans KR") if o in can[fam]]
                if not hits:
                    hits = [fam for fam in sources if o in can[fam]]
                if hits:
                    for fam in hits:
                        assign[fam].add(c)
                else:
                    unplaced.add(c)

    jobs = [
        ("Jost", "jost.woff2", "400 700"),
        ("Prompt", "prompt-400.woff2", "400"),
        ("Prompt", "prompt-700.woff2", "700"),
        ("Noto Sans SC", "notosanssc.woff2", "400 700"),
        ("Noto Sans JP", "notosansjp.woff2", "400 700"),
        ("Noto Sans KR", "notosanskr.woff2", "400 700"),
    ]
    src_of = {
        "jost.woff2": "Jost[wght].ttf",
        "prompt-400.woff2": "Prompt-Regular.ttf",
        "prompt-700.woff2": "Prompt-Bold.ttf",
        "notosanssc.woff2": "NotoSansSC[wght].ttf",
        "notosansjp.woff2": "NotoSansJP[wght].ttf",
        "notosanskr.woff2": "NotoSansKR[wght].ttf",
    }

    faces = []
    problems = []
    covered_all = set()

    for family, out_name, weight in jobs:
        chars = assign[family]
        if not chars:
            problems.append(f"no characters assigned to {family}")
            continue
        # Sara am (U+0E33) is decomposed by the font's own shaping into nikhahit
        # (U+0E4D) + sara aa (U+0E32). The site text never contains U+0E4D, so a
        # text-only subset drops it and the browser draws "ำ" in a fallback face.
        if "\u0e33" in chars:
            chars = chars | {"\u0e4d", "\u0e32"}
        text = "".join(sorted(chars))
        dst = OUT_FONTS / out_name
        missing, covered = do_subset(SRC_FONTS / src_of[out_name], dst, text)
        covered_all |= covered
        if missing:
            problems.append(f"{family} source lacks: {''.join(sorted(chr(c) for c in missing))[:80]}")
        faces.append(
            f"""@font-face {{
  font-family: "{family}";
  font-style: normal;
  font-weight: {weight};
  font-display: swap;
  src: url("/assets/fonts/{out_name}") format("woff2");
  unicode-range: {to_ranges(covered)};
}}"""
        )
        print(f"{family:14s} {len(chars):5d} chars -> {out_name} ({dst.stat().st_size / 1024:.0f} KB)")

    CSS_OUT.write_text(
        "/* generated by tools/subset-fonts.py — do not edit by hand */\n" + "\n\n".join(faces) + "\n",
        encoding="utf-8",
    )

    # the gate: nothing on the site may fall back to a system font
    uncovered = {c for c in allchars if ord(c) not in covered_all}
    if unplaced:
        problems.append("no source face can draw: " + "".join(sorted(unplaced))[:120])
    if uncovered:
        problems.append("characters with no shipped face: " + "".join(sorted(uncovered))[:120])

    if problems:
        print("\nPROBLEMS:")
        for p in problems:
            print("  " + p)
        sys.exit(1)
    print(f"\nfonts.css written; all {len(allchars)} distinct characters on the site are covered by a shipped face")


if __name__ == "__main__":
    main()
