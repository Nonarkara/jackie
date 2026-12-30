#!/usr/bin/env python3
"""Original group diagrams. Not traced from any video."""
from pathlib import Path

OUT = Path(__file__).resolve().parents[1] / "assets" / "figures"
INK = "#10182b"
PAPER = "#fbfaf7"
CORAL = "#e4572e"
TEAL = "#1b7a72"
MUTED = "#5a6072"

def cat(x, y):
    return f'''<g transform="translate({x} {y})" fill="none" stroke="{INK}" stroke-width="3" stroke-linejoin="round">
      <path d="M8 28 L14 8 L22 22 L34 8 L40 28 Z" fill="{PAPER}"/>
      <circle cx="24" cy="34" r="14" fill="{PAPER}"/>
      <circle cx="18" cy="32" r="2" fill="{INK}" stroke="none"/>
      <circle cx="30" cy="32" r="2" fill="{INK}" stroke="none"/>
      <path d="M24 8 V-6 M8 -6 H40" />
      <path d="M8 -6 Q24 -22 40 -6" />
    </g>'''

def robot(x, y):
    return f'''<g transform="translate({x} {y})" fill="none" stroke="{INK}" stroke-width="3">
      <rect x="4" y="10" width="28" height="24" fill="{PAPER}"/>
      <rect x="10" y="0" width="16" height="10" fill="{PAPER}"/>
      <circle cx="13" cy="20" r="2" fill="{INK}" stroke="none"/>
      <circle cx="23" cy="20" r="2" fill="{INK}" stroke="none"/>
      <path d="M12 28 H24"/>
    </g>'''

def person(x, y, scale, color):
    return f'''<g transform="translate({x} {y}) scale({scale})" fill="none" stroke="{color}" stroke-width="3" stroke-linecap="round">
      <circle cx="0" cy="0" r="8"/>
      <path d="M0 8 V28 M0 16 H-12 M0 16 H12 M0 28 L-8 46 M0 28 L8 46"/>
    </g>'''

SCENES = {
    "awareness": f'{person(70, 70, 1, INK)}<path d="M110 70 H170" stroke="{TEAL}" stroke-width="4"/><path d="M160 60 L176 70 L160 80" fill="none" stroke="{TEAL}" stroke-width="4"/>{person(210, 78, 1.25, CORAL)}',
    "boundaries": f'<path d="M40 120 H280" stroke="{INK}" stroke-width="2"/><path d="M150 40 V120" stroke="{CORAL}" stroke-width="4"/>{person(90, 70, 1, INK)}{person(220, 64, 1.3, MUTED)}',
    "distance": f'{person(60, 80, 1, INK)}<path d="M90 90 H200" stroke="{TEAL}" stroke-width="4" stroke-dasharray="8 8"/><path d="M190 80 L208 90 L190 100" fill="none" stroke="{TEAL}" stroke-width="4"/>{person(250, 70, 1.3, CORAL)}',
    "place": f'<rect x="40" y="36" width="150" height="100" fill="none" stroke="{INK}" stroke-width="3"/><path d="M150 86 H190" stroke="{TEAL}" stroke-width="6"/><path d="M178 74 L196 86 L178 98" fill="none" stroke="{TEAL}" stroke-width="4"/>{person(90, 78, 1, INK)}{person(250, 70, 1.25, CORAL)}',
    "noise": f'{person(80, 78, 1, INK)}<path d="M110 50 Q140 70 110 90" fill="none" stroke="{CORAL}" stroke-width="3"/><path d="M124 40 Q164 70 124 100" fill="none" stroke="{CORAL}" stroke-width="3"/>{person(230, 70, 1.2, MUTED)}',
    "grabs": f'{person(120, 70, 1, INK)}<path d="M150 86 H190" stroke="{CORAL}" stroke-width="4"/>{person(230, 64, 1.3, CORAL)}<path d="M70 110 H40" stroke="{TEAL}" stroke-width="4"/><path d="M52 100 L36 110 L52 120" fill="none" stroke="{TEAL}" stroke-width="4"/>',
    "ground": f'<path d="M30 130 H290" stroke="{INK}" stroke-width="2"/><g transform="translate(70 100)" fill="none" stroke="{INK}" stroke-width="3"><circle cx="0" cy="0" r="8"/><path d="M8 4 H40 M20 4 V-16 M40 4 L58 -8"/></g>{person(220, 62, 1.3, CORAL)}',
    "many": f'{person(70, 80, 1, INK)}{person(200, 50, 1.15, CORAL)}{person(240, 78, 1.2, CORAL)}{person(200, 108, 1.1, CORAL)}<path d="M100 90 H150" stroke="{TEAL}" stroke-width="4"/><path d="M140 80 L156 90 L140 100" fill="none" stroke="{TEAL}" stroke-width="4"/>',
    "transit": f'<rect x="36" y="48" width="170" height="70" fill="none" stroke="{INK}" stroke-width="3"/><circle cx="70" cy="128" r="10" fill="none" stroke="{INK}" stroke-width="3"/><circle cx="170" cy="128" r="10" fill="none" stroke="{INK}" stroke-width="3"/>{person(90, 78, 0.8, INK)}<path d="M210 84 H270" stroke="{TEAL}" stroke-width="4"/><path d="M258 74 L274 84 L258 94" fill="none" stroke="{TEAL}" stroke-width="4"/>',
    "women": f'{person(80, 74, 1, INK)}<path d="M120 40 V120" stroke="{TEAL}" stroke-width="4"/>{person(210, 70, 1.2, MUTED)}',
    "jungle": f'<path d="M40 120 L90 50 L140 120 Z" fill="none" stroke="{INK}" stroke-width="3"/><path d="M120 120 L180 40 L240 120" fill="none" stroke="{INK}" stroke-width="3"/>{person(160, 96, 0.8, INK)}<path d="M200 70 H250" stroke="{TEAL}" stroke-width="4"/>',
    "after": f'{person(80, 74, 1, INK)}<rect x="140" y="48" width="70" height="50" fill="none" stroke="{INK}" stroke-width="3"/><path d="M175 58 V88 M160 73 H190" stroke="{CORAL}" stroke-width="4"/>',
}

def svg(group):
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180" width="320" height="180" role="img">
  <rect width="320" height="180" fill="{PAPER}"/>
  {SCENES[group]}
  {cat(8, 128)}
  {robot(276, 136)}
</svg>
'''

OUT.mkdir(parents=True, exist_ok=True)
for group in SCENES:
    (OUT / f"away-{group}.svg").write_text(svg(group))
print("drew", len(SCENES), "diagrams")
