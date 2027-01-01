# Booca All Sports, checked 1 January 2027

Source: https://github.com/marcohildebrandmh-ops/booca-all-sports
Code: Apache-2.0. Motions, figure, and texts: CC BY 4.0 (`LICENSE-DATA`).
Required credit: Booca All Sports, booca.org.
Not licensed: the Booca name as a brand, the logo, and `promo/booca-all-sports.mp4`.

Booca’s own disclaimer says most motions are hand-built, joint angles were compared with studies for 65 motions only, and the angles should not be used as reference data.

## What was used

One clip was sampled and baked into the 2D run pose:

| Clip | File | Size | Jackie use |
|---|---|---|---|
| `sprint` — Sprint, Laufzyklus, mixed, angle-compared | `app/a/clips/sprint.bin` | 9,120 bytes | Run pose in the 2D rig |

The baked pose is a side view. The 3D figure is not shipped.

## What was checked and not used

| Clip | Size | Why it was not used |
|---|---|---|
| `ju_rueckfall` judo back fall | 47,816 bytes | Hand-built. Ends lying down after a sport breakfall. Jackie says cover the head, get to the side, stand, and run. |
| `judorolle` judo roll | 42,124 bytes | Mixed. A competition roll, not this manual’s advice. |
| `judo` shoulder throw | 88,520 bytes | A throw. Not escape advice. |
| `mu_teep` / `mt_teep` | 39,628 / 54,612 bytes | Hand-built. The sampled mid-frame lifts the foot to about 1.04 m. That is a high kick, not “push off and run”. |
| `la_sturz` football fall and get up | not shipped | Mixed, not angle-checked. The mid-frame is face down with both hands on the ground. |
| `fit_kniestand` | not shipped | A fitness kneel, not getting up after being knocked down. |
| `sup_aufstehen`, `r64wm_aufstehen` | 116,436 / 141,964 bytes | Standing up on a paddleboard or a jet ski. |
| `lf_dauer` easy run | 13,608 bytes | Usable as a run, but `sprint` is the clip whose angles were compared with studies. |

## 3D view

Skipped. A Learn-only viewer would need three.js (about 1.0 MB for the WebGPU build and core), the figure `muskel.glb` (2,438,780 bytes) and its textures (about 1.2 MB), plus a clip. Help now must stay light and offline. The sport clips that exist do not match this manual’s advice closely enough to justify that weight.

## Sizes read

- `app/a/daten.json`: 10,928,046 bytes, 1,928 motions. Muscle values and phase names, not joint tracks.
- `app/a/clips/`: 2,145 files, 184,238,584 bytes.
- Full repository: about 741 MB as reported by GitHub.
