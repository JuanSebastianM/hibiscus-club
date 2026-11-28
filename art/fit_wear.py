"""Fit the second wardrobe's shoes on the base dolls in all four views, and ship the game-size sprites.

The outfits of this wardrobe are dressed-doll art now (art/build_worn.py, dist/worn.js): their flat sprites,
fits and card pictures were removed, and main() writes and ships only the shoes. The outfit fitting below
(CONFIG, build, gen_piece and its helpers) is kept for reference only; nothing runs it.

Usage (from the repo root):
    python3 -I art/fit_wear.py            write the generated block in dist/catalog.js
    python3 -I art/fit_wear.py --ship     also write the game-size sprites and thumbnails to dist/assets/wear/

Sources: the full-resolution slices in art/sprites/pack2 (art/slice_pack2.py) and art/sprites/round2
(art/slice_round2.py), each with a manifest. The sheets were drawn on these dolls' proportions, so an
outfit is placed by registration rather than drawn into place: every view of an item comes from one
sheet row at one drawing scale (manifest scaleRef / source.box), so one scale `k` (doll px per sprite
px) and the doll y of the sprite's top (`top`, front view) place all four views; the other views follow
from where their boxes sit on the sheet (`dtop` corrects a view by a few px where the art differs).
k and top were read by matching the garment's shoulders, waist, hem and cuffs to the doll's (see the
overlay contact sheets in art/lab.html?sheet=wear), then corrected by eye.

Each row of the sprite is then warped onto the body:
* hug [(dollY0, dollY1, m0, m1)]: inside these doll rows the garment's own span is stretched onto the
  doll's span plus margins (m0 outer-left / m1 outer-right, doll px). Front and back: the span through
  the body's centre line (the torso without the arms below the armpits; at the legs, both legs); the
  garment's span is the one through its own centre line (sleeves apart; `gc` = garment centre column).
  Side views: the silhouette without the near arm (drawn over the outfit), the garment's whole width.
* rows outside the hug ranges keep the drawing scale (`loose` * k) about the centre of the nearest
  hugged row, easing over `blend` doll px, so skirts, sleeves and hems keep their drawn shape.
* cover (front/back: (m0, m1) or side): rows only ever widen so the garment covers the body plus
  margins inside `cover_rows` (no bodysuit can show at the sides of a fitted garment).
Pieces: stacked garments (a top over trousers, leg warmers) are separate pieces with their own k/top,
drawn in order; rect pieces (`rect`: x, y, w) are placed whole (the leg warmers on the calves).
Hand-written extras per view (skin regions, parts behind the body, the near arm's clip line in side
views, sleeves cut out and mapped onto the arms) are in EXTRA and copied into the fit; the right view
mirrors the left view's extras (x -> MIRROR - x) unless given.

Output: the block between `/* @generated wear (art/fit_wear.py) */` and `/* @end wear */` in
dist/catalog.js: WEAR[id] = {cat, doll, s (game sprite scale), files: {view: {part: [w, h]}}, fit: {view: fit}}.
With --ship: dist/assets/wear/<id>-<view>[-<part>].webp at scale s (premultiplied LANCZOS, WebP q86),
and dist/assets/wear/thumbs/<id>.webp (160 px, the studio card picture).
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"
P2 = ROOT / "art" / "sprites" / "pack2"
R2 = ROOT / "art" / "sprites" / "round2"
MAN = {"p": json.load(open(P2 / "manifest.json"))["items"], "r": json.load(open(R2 / "manifest.json"))["items"]}
OUTDIR = DIST / "assets" / "wear"
VIEWS = ("front", "left", "right", "back")
STEP = 6
MIRROR = {"adult": 181, "little": 207}
# doll-local x of the body's centre line per view (DOLL_CANVAS centroid minus the view's origin)
CENTRE = {"adult": {"front": 198.8, "back": 198.1}, "little": {"front": 201.3, "back": 201.4}}


# ------------------------------------------------------------------ configuration
def hugf(y0, y1, m=2):
    return (y0, y1, m, m)


# default hug: side views from the shoulders to the top of the thighs; front and back are placed as drawn
# (uniform), only widened to cover the torso from the armpits down (COVER_ROWS)
HUG = {"adult": {"fb": [], "side": [hugf(176, 500, 2)]},
       "little": {"fb": [], "side": [hugf(216, 545, 2)]}}
THIGHS = {"adult": {"y0": 430, "y1": 499}, "little": {"y0": 492, "y1": 567}}
COVER_ROWS ={"adult": (286, 495), "little": (352, 540)}
# bodysuit repainted as skin wherever the outfit lets it show (only lilac pixels change)
SKIN = {"adult": {"front": [{"rect": [0, 165, 397, 345]}], "left": [{"rect": [0, 140, 182, 580]}],
                  "right": [{"rect": [0, 140, 182, 580]}], "back": [{"rect": [0, 140, 397, 580]}]},
        "little": {"front": [{"rect": [0, 205, 403, 355]}], "left": [{"rect": [0, 180, 209, 500]}],
                   "right": [{"rect": [0, 180, 209, 500]}], "back": [{"rect": [0, 180, 403, 500]}]}}

CONFIG = {
    # id: src (p = pack2, r = round2), k, top, and per view / piece options
    "sarong-swimsuit": dict(src="p", k=.70, top=166),
    "tankini-board-shorts": dict(src="p", k=.71, top=170),
    # front and back: widened over her shoulders (the cap sleeves cover the deltoid) and down to the hem
    # (no thigh shows beside it); side views: the arm through the sleeve, the mannequin seen in the
    # opening erased (catalog EXTRA below)
    "crochet-cover-up": dict(src="p", k=.69, top=175, armY=282, cover_rows=(176, 560), cover=(1, 1),
                             # the mannequin seen through the mesh becomes a coral swimsuit
                             recolor=dict(hue=(340, 32), minSat=.17, to=352, sat=1.6)),
    "aqua-velour-tracksuit": dict(src="r", k=1.2, top=142, armY=465, sideHug=[hugf(176, 792, 2)],
                                  front=dict(fill=[dict(keep=[[30, 30], [110, 15], [110, 70], [30, 90]], dy=-8)]),
                                  back=dict(fill=[dict(keep=[[30, 30], [110, 15], [110, 70], [30, 90]], dy=-8)])),
    "tennis-dress": dict(src="p", k=.77, top=134, armY=300, skirtY=348),
    "baby-tee-cargo": dict(src="p", k=.92, top=166, armY=296, pieces=[dict(part="capris"), dict(part="top",
        front=dict(fill=[dict(keep=[[10, 25], [100, 5], [100, 60], [10, 80]], dy=-8)]),
        back=dict(fill=[dict(keep=[[10, 25], [100, 5], [100, 60], [10, 80]], dy=-8)]))]),
    "sequin-halter-dress": dict(src="p", k=.74, top=141),
    "butterfly-satin-skirt": dict(src="p", k=.88, top=158, armY=300, skirtY=342),
    "puffer-vest-slip-dress": dict(src="r", k=.86, top=132),
    "plaid-knit-vest-set": dict(src="p", k=.70, top=135),
    "hoodie-dress-leg-warmers": dict(src="p", k=1.0, top=156, vmap=[(0, 146), (130, 280), (575, 731)], armY=468, pieces=[
        dict(part="legwarmers-left", left=dict(part="legwarmers"), right=dict(part="legwarmers")),
        dict(part="legwarmers-right", left=dict(skip=True), right=dict(skip=True)),
        dict(part="dress", front=dict(fill=[dict(keep=[[30, 55], [128, 38], [128, 95], [30, 105]], dy=-12)]),
             back=dict(fill=[dict(keep=[[30, 55], [128, 38], [128, 95], [30, 105]], dy=-12)]))],
        front=dict(behind=[{"poly": [[160, 110], [240, 110], [236, 182], [164, 182]]}])),
    "denim-overall-dress": dict(src="p", k=.73, top=177, armY=300, skirtY=372),
    # ----- Little Me -----
    "ruffle-swimsuit": dict(src="p", k=.67, top=193),
    "rash-guard-set": dict(src="p", k=.72, top=178, armY=335),
    # the hood is worn up, over her hair (catalog.js HOOD: the face opening and the hair tucked under it)
    "beach-poncho": dict(src="p", k=.87, top=-12, thighs=False, suit={"color": "#7fcabd", "y0": 400}),
    "rainbow-tutu-tee": dict(src="p", k=.70, top=177, armY=330, skirtY=364),
    "dino-romper": dict(src="p", k=.72, top=175, armY=330),
    "tulle-party-dress": dict(src="p", k=.75, top=175, armY=300, skirtY=374),
    "raincoat-set": dict(src="r", k=1.08, top=185, armY=495, sideHug=[hugf(216, 830, 2)],
                         front=dict(fill=[dict(keep=[[40, 40], [100, 25], [100, 90], [40, 100]], dy=-14, dx=-3)]),
                         back=dict(fill=[dict(keep=[[40, 40], [100, 25], [100, 90], [40, 100]], dy=-14, dx=-3)])),
    "bear-onesie": dict(src="r", k=1.1, top=170, armY=495, sideHug=[hugf(216, 830, 2)]),
    "ballet-wrap-set": dict(src="r", k=.83, top=200, armY=492),
}
def sleeve_hole(cx, cy, rx, ry, rim, feather=2.5):
    """Side views, short sleeves: the near arm passes through the sleeve. It is drawn over the outfit
    inside the opening (the ellipse of the sleeve's dark inside, doll px, left view) and below the
    sleeve's lower rim (doll y `rim`), so the arm comes out of the sleeve instead of out of the bodice
    under it; the rim's front lip stays over the arm."""
    return {"left": {"armClip": [{"ellipse": [cx, cy, rx, ry], "feather": feather},
                                 {"poly": [[-80, rim], [300, rim], [300, 950], [-80, 950]], "feather": feather}]}}


def front_puff(poly, s0, s1, d0, d1, kx, srcW):
    """A side-view puff sleeve taken from the front view's sprite (game px; the sleeve from its shoulder s0
    to its hem s1) and mapped onto the near arm (doll px d0 at the shoulder, d1 at the hem), drawn over
    the arm: the side sprite draws the sleeve end-on as a ring round an opening, which no arm can come
    out of."""
    sv = (s1[0] - s0[0], s1[1] - s0[1]); dv = (d1[0] - d0[0], d1[1] - d0[1])
    ky = float(np.hypot(*dv) / np.hypot(*sv))
    rot = float(np.degrees(np.arctan2(dv[1], dv[0]) - np.arctan2(sv[1] * ky, sv[0] * kx)))
    return {"poly": poly, "pivot": list(s0), "to": list(d0), "rot": round(rot, 2), "scale": [kx, round(ky, 4)],
            "over": True, "view": "front", "srcW": srcW}


def cuff_hole(cx, cy, rx, ry, rot, feather=1.5):
    """Side views, long sleeves: the cuff's opening is a tilted ellipse (seen a little from below). The
    hand comes out of it: the arm is drawn inside the opening and everywhere below the line through its
    centre along its tilt (the hand hangs in front of the cuff's front lip), so the cuff edge stays
    clean and the dark inside of the cuff never shows beside the wrist."""
    import math
    t = math.tan(math.radians(rot))
    line = [[-80, cy - (cx + 80) * t], [300, cy + (300 - cx) * t]]
    return {"left": {"armClip": [{"ellipse": [cx, cy, rx + 1, ry + 1, rot], "feather": feather},
                                                  {"poly": line + [[300, 950], [-80, 950]], "feather": feather}]}}


EXTRA = {
    # side views: the bodysuit under the mesh is the coral swimsuit (tintSuit), so what shows in the cap
    # sleeve's opening, where the mannequin patch is erased, is her arm in front of the swimsuit's side
    "crochet-cover-up": {"left": {**sleeve_hole(95, 262, 36, 28, 286)["left"], "erase": [{"ellipse": [92, 262, 40, 31], "feather": 2}],
                                  "suit": {"color": "#e8707e", "y0": 0}}},
    # the poncho drapes over her shoulder: the arm comes out of its side opening (the front panel over it)
    # and hangs below its edge
    "beach-poncho": {"left": {"suit": {"color": "#7fcabd", "y0": 0}, "skin": [{"rect": [0, 180, 209, 250]}], "armClip": [
        {"poly": [[102, 300], [110, 280], [128, 268], [150, 268], [162, 282], [170, 330], [174, 400], [176, 470], [98, 470], [97, 400], [99, 340]], "feather": 2.5},
        {"poly": [[-80, 466], [300, 466], [300, 950], [-80, 950]], "feather": 3}]}},
    "tennis-dress": sleeve_hole(105, 268, 26, 9, 285),
    "baby-tee-cargo": sleeve_hole(101, 273, 27, 12, 292),
    "butterfly-satin-skirt": sleeve_hole(109, 244, 28, 8, 257),
    "denim-overall-dress": sleeve_hole(104, 276, 27, 8, 290),
    "rash-guard-set": sleeve_hole(124, 314, 33, 11, 330),
    "rainbow-tutu-tee": sleeve_hole(121, 284, 36, 13, 304),
    "dino-romper": sleeve_hole(122, 297, 35, 14, 318),
    # the side sprite draws the puff sleeve end-on, a ring round an opening with the mannequin inside: the
    # opening is closed with the satin either side of it (patch), and the front view's puff sleeve is laid
    # over the near arm, which comes out of its hem (front_puff)
    "tulle-party-dress": {"left": {"patch": [{"shape": {"ellipse": [128, 270, 33, 25], "feather": 4}}],
                                   "armClip": [{"poly": [[-80, 262], [300, 262], [300, 950], [-80, 950]], "feather": 3}],
                                   "pieceExtra": {"0": {"parts": [front_puff([[58, 44], [66, 24], [86, 12], [106, 12], [114, 26], [115, 104], [96, 106], [56, 70]],
                                                                               [104, 28], [82, 83], [130, 234], [122, 290], 1.5, 398)]}}},
                          "right": {"pieceExtra": {"0": {"parts": [front_puff([[398 - x, y] for x, y in [[58, 44], [66, 24], [86, 12], [106, 12], [114, 26], [115, 104], [96, 106], [56, 70]]],
                                                                                [398 - 104, 28], [398 - 82, 83], [207 - 130, 234], [207 - 122, 290], 1.5, 398)]}}}},
    # long sleeves from the side: the hand comes out of the cuff's opening, with a soft edge
    "raincoat-set": cuff_hole(100, 490, 28, 7, 25),
    "bear-onesie": cuff_hole(110, 499, 28, 10, 28),
    "ballet-wrap-set": cuff_hole(113, 469, 18, 4, 25),
}


# ------------------------------------------------------------------ helpers
def entry(src, iid, view):
    return MAN[src][iid]["views"][view]


def sprite_file(src, iid, view, part=None):
    e = entry(src, iid, view)
    base = P2 if src == "p" else R2
    if part and part != "main":
        return base / e["parts"][part]["file"], e["parts"][part]["offset"]
    return base / e["file"], [0, 0]


def load_rgba(p):
    return np.array(Image.open(p).convert("RGBA"))


def close(mask, r=3):
    """Morphological closing (square, radius r): lace and mesh count as cloth for the spans."""
    def dil(m, r):
        o = m.copy()
        for d in range(1, r + 1):
            o[d:] |= m[:-d]; o[:-d] |= m[d:]
        p = o.copy()
        for d in range(1, r + 1):
            p[:, d:] |= o[:, :-d]; p[:, :-d] |= o[:, d:]
        return p
    return ~dil(~dil(mask, r), r)


def runs(row):
    xs = np.nonzero(row)[0]
    if not len(xs):
        return []
    g = np.nonzero(np.diff(xs) > 3)[0]
    return list(zip([int(xs[0])] + [int(xs[i + 1]) for i in g], [int(xs[i]) + 1 for i in g] + [int(xs[-1]) + 1]))


def centre_span(row, c, legs=True):
    """The run through column c; where c falls in a gap (between the legs), the outer extent of the
    nearest runs either side."""
    rs = runs(row)
    if not rs:
        return None
    hit = [r for r in rs if r[0] <= c < r[1]]
    if hit:
        return hit[0]
    if not legs:
        return None
    lft = [r for r in rs if r[1] <= c]
    rgt = [r for r in rs if r[0] > c]
    if lft and rgt:
        return (lft[-1][0], rgt[0][1])
    return None


def catalog_arm(doll):
    src = (DIST / "catalog.js").read_text()
    m = re.search(doll + r":\{rightOrigin:.*?arm:(\[\[.*?\]\])\}", src, re.S)
    return json.loads(m.group(1))


_body = {}


def body_spans(doll, view):
    key = (doll, view)
    if key in _body:
        return _body[key]
    a = load_rgba(DIST / f"assets/dolls/{doll}-{view}.webp")[..., 3] > 100
    if view in ("left", "right"):
        arm = catalog_arm(doll)
        if view == "right":
            arm = [[MIRROR[doll] - x, y] for x, y in arm]
        m = Image.new("L", (a.shape[1], a.shape[0]), 0)
        ImageDraw.Draw(m).polygon([tuple(p) for p in arm], fill=255)
        a = a & ~(np.array(m) > 0)
        out = []
        for y in range(a.shape[0]):
            rs = runs(a[y])
            out.append((rs[0][0], rs[-1][1]) if rs else None)
    else:
        c = int(round(CENTRE[doll][view]))
        out = [centre_span(a[y], c) for y in range(a.shape[0])]
    # smooth over a few rows (fingers and toes do not kink a hem)
    sm = []
    for y in range(len(out)):
        w = [s for s in out[max(0, y - 3):y + 4] if s]
        sm.append(None if not out[y] else (float(np.mean([s[0] for s in w])), float(np.mean([s[1] for s in w]))))
    _body[key] = sm
    return sm


def smooth(vals, r=2):
    out = []
    for i, v in enumerate(vals):
        win = [w for w in vals[max(0, i - r):i + r + 1] if w is not None]
        out.append(None if v is None or not win else tuple(np.mean([w[j] for w in win]) for j in range(2)))
    return out


def view_top(cfg, src, iid, view, part=None):
    """Doll y of the sprite's top in this view: the front's `top`, moved by where this view's box sits on
    the sheet relative to the front's (one drawing scale per row), plus the part's offset."""
    ef, ev = entry(src, iid, "front"), entry(src, iid, view)
    k = cfg["k"]
    top = cfg["top"] + (ev["source"]["box"][1] - ef["source"]["box"][1]) * k
    if part:
        top += ev["parts"][part]["offset"][1] * k  # the part inside the whole sprite (k, top: the whole sprite)
    return top + cfg.get("dtop", {}).get(view, 0)


def gen_piece(iid, doll, view, cfg, src):
    part = cfg.get("part")
    path, _ = sprite_file(src, iid, view, part)
    rgba = load_rgba(path)
    H, W = rgba.shape[:2]
    alpha = rgba[..., 3] > 100
    cl = close(alpha, cfg.get("closeR", 3))
    if cfg.get("core"):  # sprite polygons (sleeves) left out of the measured spans
        m = Image.new("L", (W, H), 0)
        for poly in cfg["core"]:
            ImageDraw.Draw(m).polygon([tuple(p) for p in poly], fill=255)
        cl = cl & ~(np.array(m) > 0)
    k = cfg["k"]
    top = view_top(cfg, src, iid, view)  # the whole sprite's top in this view
    offy = entry(src, iid, view)["parts"][part]["offset"][1] if part else 0
    vmap = cfg.get("vmap")  # [(whole-sprite y, doll y)] for the front view, piecewise linear

    def dolly(sy):
        if vmap:
            return float(np.interp(sy + offy, [p[0] for p in vmap], [p[1] for p in vmap])) + (top - cfg["top"])
        return top + (sy + offy) * k

    side = view in ("left", "right")
    gc = cfg.get("gc", {}).get(view)
    if gc is None:  # the garment's centre column: mean of the upper half (shoulders, chest) of the whole
        # view sprite, so stacked parts (a top and trousers, leg warmers) keep their places in the drawing
        whole, _ = sprite_file(src, iid, view)
        wa = load_rgba(whole)[..., 3] > 100
        ys, xs = np.nonzero(wa[: max(1, wa.shape[0] // 2)])
        gc = (float(xs.mean()) if len(xs) else wa.shape[1] / 2) - (entry(src, iid, view)["parts"][part]["offset"][0] if part else 0)
    if side:
        gs = [(rs[0][0], rs[-1][1]) if (rs := runs(cl[y])) else None for y in range(H)]
    else:
        gs = [centre_span(cl[y], int(round(gc))) for y in range(H)]
    body = body_spans(doll, view)
    hug = cfg.get("hug", [])
    rows = sorted(set(list(range(0, H, STEP)) + [H - 1]))
    # the garment's own spans are not smoothed: at a curved hem they narrow fast, and averaging them
    # with the rows above would stretch the hem out sideways
    src_sp = [gs[y] for y in rows]
    tgt = []
    for sy in rows:
        y = dolly(sy)
        h = next((h for h in hug if h[0] <= y <= h[1]), None)
        yi = int(round(y))
        b = body[yi] if h and 0 <= yi < len(body) else None
        tgt.append((b[0] - h[2], b[1] + h[3]) if b else None)
    tgt = smooth(tgt)
    tr = [None] * len(rows)
    for i, (s, t) in enumerate(zip(src_sp, tgt)):
        # hug only rows where the garment spans most of the body there (not a halter tie, a strap, the
        # last row of a hem): a narrow row stretched to the body's width would fly out
        if s and t and (s[1] - s[0]) * k > cfg.get("hugMin", .6) * (t[1] - t[0]):
            kx = (t[1] - t[0]) / (s[1] - s[0])
            tr[i] = (kx, t[0] - s[0] * kx)
    known = [i for i, t in enumerate(tr) if t]
    loose = cfg.get("loose", 1.0) * k
    blend = cfg.get("blend", 60)
    cx_doll = cfg.get("cx", {}).get(view)
    out = []
    for i, sy in enumerate(rows):
        if tr[i]:
            kx, o = tr[i]
        elif known:
            j = min(known, key=lambda q: abs(q - i))
            kj, oj = tr[j]
            s = src_sp[j] or (0, W)
            c_s = (s[0] + s[1]) / 2
            c_d = oj + c_s * kj
            t = 1 if not blend else min(1, abs(dolly(sy) - dolly(rows[j])) / blend)
            kl = kj + (loose - kj) * t
            kx, o = kl, c_d - c_s * kl
        else:  # no hugged rows: uniform, centred on cx (doll) at the sprite centre gc
            kx, o = loose, (cx_doll if cx_doll is not None else body_centre(doll, view)) - gc * loose
        cover = cfg.get("cover")
        y = int(round(dolly(sy)))
        lim = cfg.get("cover_rows", (-1e9, 1e9))
        if cover is not None and lim[0] <= y <= lim[1]:
            b = body[y] if 0 <= y < len(body) else None
            s = src_sp[i]
            # (not the last short runs of a scalloped or curved hem: stretched across the legs they
            # would draw out into streaks)
            if b and s and s[1] - s[0] > 4 and (s[1] - s[0]) * kx > .55 * (b[1] - b[0]):
                d0, d1 = o + s[0] * kx, o + s[1] * kx
                n0, n1 = min(d0, b[0] - cover[0]), max(d1, b[1] + cover[1])
                kx = (n1 - n0) / (s[1] - s[0])
                o = n0 - s[0] * kx
        o += cfg.get("dx", {}).get(view, 0) if isinstance(cfg.get("dx"), dict) else cfg.get("dx", 0)
        out.append((sy, dolly(sy), o, o + W * kx))
    if side and cfg.get("skirtY") is not None:
        out = hang_skirt(out, src_sp, body, W, cfg)
    for _ in range(4):  # a run of two or three wide rows comes down one pass at a time
        out = despike(out, W, src_sp)
    out = hem_tail(out, W, src_sp)
    return {"part": part or "main", "rows": out, "W": W, "H": H}


def hem_tail(out, W, spans):
    """Below the garment's last full-width row (the bottom of the hem), the short runs left (fringe,
    strands of tulle, the briefs under a poncho) keep that row's scale: widened to the body like the
    rows above they would be drawn out sideways into whiskers."""
    full = [i for i, s in enumerate(spans) if s and (s[1] - s[0]) >= .75 * max((q[1] - q[0]) for q in spans[max(0, i - 12):i + 1] if q)]
    if not full:
        return out
    j = full[-1]
    kj = (out[j][3] - out[j][2]) / W
    res = list(out[:j + 1])
    for sy, dy, a, b in out[j + 1:]:
        k = (b - a) / W
        if k > kj * 1.03:
            c = (a + b) / 2
            a, b = c - kj * W / 2, c + kj * W / 2
        res.append((sy, dy, a, b))
    return res


def despike(out, W, spans, r=3, lim=1.2):
    """A single row stretched far wider than the rows round it (a hem's last short run, a strap or the
    briefs under a poncho measured as the garment's span and widened to the body) draws its faint
    pixels out into a long horizontal whisker. Such a row takes the median scale of its neighbours,
    about its own centre."""
    ks = [(b - a) / W for _, _, a, b in out]
    res = []
    for i, (sy, dy, a, b) in enumerate(out):
        med = float(np.median(ks[max(0, i - r):i + r + 1]))
        # only rows whose own run is short (a hem's last bit, a strap): a full row widened to cover the
        # hips or the seat stays as it is
        sp = [q[1] - q[0] for q in spans[max(0, i - r):i + r + 1] if q]
        short = not spans[i] or (spans[i][1] - spans[i][0]) < .75 * float(np.median(sp or [1]))
        if ks[i] > lim * med and short:
            c = (a + b) / 2
            a, b = c - med * W / 2, c + med * W / 2
        res.append((sy, dy, a, b))
    return res


def hang_skirt(out, src_sp, body, W, cfg):
    """Side views of skirts and dresses: below the waist seam (doll y `skirtY`) the rows are not hugged
    onto the body one by one (that bends the pleats into waves and the hem into a mermaid flare); the
    skirt hangs from the waist as drawn, with the waist row's scale and offset, and is only widened
    where the body (hips, seat) would show beside it. The widening never shrinks again further down
    (a running maximum, smoothed), so the skirt falls from the widest point of the hips like a cone."""
    m = cfg.get("skirtM", 3)
    i0 = next((i for i, r in enumerate(out) if r[1] >= cfg["skirtY"]), None)
    if not i0:
        return out
    _, _, a, b = out[i0 - 1]
    kx0, o0 = (b - a) / W, a
    need = []
    for i in range(i0, len(out)):
        s = src_sp[i]
        y = int(round(out[i][1]))
        bd = body[y] if 0 <= y < len(body) else None
        if not s or not bd:
            need.append((0.0, 0.0))
            continue
        d0, d1 = o0 + s[0] * kx0, o0 + s[1] * kx0
        need.append((max(0.0, d0 - (bd[0] - m)), max(0.0, (bd[1] + m) - d1)))
    run, acc = [], (0.0, 0.0)
    for nl, nr in need:
        acc = (max(acc[0], nl), max(acc[1], nr))
        run.append(acc)
    # ease the widening in over the rows above where it is first needed (no kink at the seat)
    r = cfg.get("skirtEase", 4)
    sm = [tuple(float(np.mean([q[j] for q in run[max(0, i - r):i + r + 1]])) for j in range(2)) for i in range(len(run))]
    sm = [(max(x[0], y[0]), max(x[1], y[1])) for x, y in zip(sm, run)]  # never less than the body needs
    res = out[:i0]
    # the last rows of a curved hem are short runs: widening them as much as the rows above would draw
    # them out into a streak, so rows much narrower than the skirt keep the waist row's scale
    widest = 1
    for k, i in enumerate(range(i0, len(out))):
        s = src_sp[i]
        sy, dy, _, _ = out[i]
        kx, o = kx0, o0
        if s:
            widest = max(widest, s[1] - s[0])  # the widest row so far (the skirt only grows to its hem)
        if s and s[1] - s[0] > .6 * widest:
            n0 = o0 + s[0] * kx0 - sm[k][0]
            n1 = o0 + s[1] * kx0 + sm[k][1]
            kx = (n1 - n0) / (s[1] - s[0])
            o = n0 - s[0] * kx
        res.append((sy, dy, o, o + W * kx))
    return res


def body_centre(doll, view):
    if view in CENTRE[doll]:
        return CENTRE[doll][view]
    a = load_rgba(DIST / f"assets/dolls/{doll}-{view}.webp")[..., 3] > 100
    return float(np.nonzero(a)[1].mean())


def mirror_shapes(shapes, M):
    out = []
    for s in shapes:
        s = dict(s)
        if "poly" in s:
            s["poly"] = [[M - x, y] for x, y in s["poly"]]
        if "rect" in s:
            x, y, w, h = s["rect"]
            s["rect"] = [M - x - w, y, w, h]
        if "ellipse" in s:
            x, y, rx, ry, *r = s["ellipse"]
            s["ellipse"] = [M - x, y, rx, ry] + ([-r[0]] if r else [])
        out.append(s)
    return out


def item_conf(iid):
    c = CONFIG[iid]
    src = c["src"]
    doll = MAN[src][iid]["category"].split("-")[1] if iid in MAN[src] else None
    return c, src, doll


def view_cfg(c, view, piece=None):
    """Merge: item defaults < item per-view < piece < piece per-view."""
    base = {k: v for k, v in c.items() if k not in VIEWS and k != "pieces"}
    base.update(c.get(view, {}))
    if piece:
        base.update({k: v for k, v in piece.items() if k not in VIEWS})
        base.update(piece.get(view, {}))
    side = view in ("left", "right")
    if side and "sideHug" in base:
        base.setdefault("hug", base["sideHug"])
    base.setdefault("hug", HUG[c["_doll"]]["side" if side else "fb"])
    if not side:  # front/back: drawn on the doll, so placed as drawn; rows only widen to cover the torso
        base.setdefault("cover", (2, 2))
        base.setdefault("cover_rows", COVER_ROWS[c["_doll"]])
    return base


def scale_for(c):
    ks = [p.get("k", c.get("k")) for p in c.get("pieces", [])] or [c["k"]]
    return min(1.0, max(ks) * c.get("res", 1.0))


def build():
    wear = {}
    for iid, c in CONFIG.items():
        src = c["src"]
        cat = MAN[src][iid]["category"] if iid in MAN[src] else MAN["p"][iid]["category"]
        doll = cat.split("-")[1]
        c["_doll"] = doll
        s = scale_for(c)
        files, fits = {}, {}
        for view in VIEWS:
            pieces = c.get("pieces") or [None]
            fpieces = []
            for pc in pieces:
                cfg = view_cfg(c, view, pc)
                if cfg.get("skip"):
                    continue
                part = cfg.get("part")
                path, _ = sprite_file(src, iid, view, part)
                im = Image.open(path)
                Ws, Hs = max(1, round(im.width * s)), max(1, round(im.height * s))
                files.setdefault(view, {})[part or "main"] = [Ws, Hs]
                if cfg.get("rect"):
                    x, y, w = cfg["rect"]
                    fpieces.append({"part": part or "main", "x": x, "y": y, "w": w})
                    continue
                g = gen_piece(iid, doll, view, cfg, src)
                sx, sy_ = Ws / g["W"], Hs / g["H"]
                warp = [[round(sy * sy_, 2), round(dy, 1), 0, round(a, 1), Ws, round(b, 1)] for sy, dy, a, b in g["rows"]]
                if cfg.get("slip"):  # an opaque lining drawn first, so the doll never shows through lace or tulle
                    files[view]["slip"] = [Ws, Hs]
                    fpieces.append({"part": "slip", "warp": warp})
                # fills: copies of strips of the garment moved by (dx, dy) doll px and drawn under it, to close a
                # dip where the doll would show (between a hood and a dropped shoulder); `keep` is a sprite
                # polygon (full-res px, viewer-left side; mirrored for the other side unless mirror=False)
                for fl in cfg.get("fill", []):
                    polys = [fl["keep"]] + ([[[g["W"] - x, y] for x, y in fl["keep"]]] if fl.get("mirror", True) else [])
                    for j, poly in enumerate(polys):
                        dxs = fl.get("dx", 0) * (1 if j == 0 else -1)
                        fpieces.append({"part": part or "main", "keep": [[[round(x * sx, 1), round(y * sx, 1)] for x, y in poly]],
                                        "warp": [[r[0], round(r[1] + fl.get("dy", 0), 1), 0, round(r[3] + dxs, 1), Ws, round(r[5] + dxs, 1)] for r in warp]})
                piece = {"part": part or "main", "warp": warp}
                if cfg.get("sleeve") and view in ("front", "back"):
                    piece["parts"] = sleeve_limbs(cfg, doll, view, g["W"], g["H"], sx, s)
                if cfg.get("cut"):
                    piece["cut"] = [[[round(x * sx, 1), round(y * sx, 1)] for x, y in poly] for poly in cfg["cut"]]
                fpieces.append(piece)
            fit = {"pieces": fpieces}
            vc = view_cfg(c, view)
            if view in ("left", "right") and vc.get("armY") is not None:
                y = vc["armY"]
                y0, y1 = (y, y) if not isinstance(y, list) else y
                clip = [{"poly": [[-80, y0], [300, y1], [300, 950], [-80, 950]], "feather": 3}]
                fit["armClip"] = clip if view == "left" else mirror_shapes(clip, MIRROR[doll])
            if view in ("left", "right") and vc.get("arm") == "hidden":
                fit["arm"] = "hidden"
            if vc.get("behind"):
                fit["behind"] = vc["behind"] if view != "right" or "right" in c else mirror_shapes(vc["behind"], MIRROR[doll])
            if vc.get("shoesOver"):
                fit["shoesOver"] = True
            ex = EXTRA.get(iid, {})
            vx = ex.get(view)
            if vx is None and view == "right" and ex.get("left"):
                vx = mirror_extra(ex["left"], MIRROR[doll])
            if vx:
                for key, v in vx.items():
                    if key == "pieceExtra":
                        for i, pe in v.items():
                            fit["pieces"][int(i)].update(pe)
                    else:
                        fit[key] = v
            if "skin" not in fit:
                fit["skin"] = SKIN[doll][view]
            if c.get("suit") and "suit" not in fit:  # the bodysuit's legs recoloured as swim shorts (portrait.js tintSuit)
                fit["suit"] = c["suit"]
            if c.get("thighs", True):  # the bodysuit's short legs redrawn as bare thighs (portrait.js bareThighs)
                th = dict(THIGHS[doll])
                if view in CENTRE[doll]:
                    th["c"] = CENTRE[doll][view]
                fit["thighs"] = th
            fits[view] = fit
        wear[iid] = {"cat": cat, "doll": doll, "s": round(s, 4), "files": files, "fit": fits}
    return wear


# the doll's arms per view: (shoulder joint, wrist) for the viewer-left and viewer-right arm, doll px
ARMS = {"adult": {"front": [[[94, 196], [28, 470]], [[306, 196], [372, 470]]],
                  "back": [[[100, 194], [38, 455]], [[296, 194], [358, 455]]]},
        "little": {"front": [[[104, 230], [31, 470]], [[298, 230], [371, 470]]],
                   "back": [[[96, 230], [36, 466]], [[307, 230], [367, 466]]]}}


def limb(poly, s0, s1, d0, d1, kx, extra):
    """As catalog.js limb(): the cut-out from sprite points s0 -> s1 onto doll points d0 -> d1."""
    sv = (s1[0] - s0[0], s1[1] - s0[1]); dv = (d1[0] - d0[0], d1[1] - d0[1])
    ky = float(np.hypot(*dv) / np.hypot(*sv))
    rot = float(np.degrees(np.arctan2(dv[1], dv[0]) - np.arctan2(sv[1] * ky, sv[0] * kx)))
    r = lambda pts: [[round(x, 1), round(y, 1)] for x, y in pts]
    return {"poly": r(poly), "pivot": r([s0])[0], "to": r([d0])[0], "rot": round(rot, 2),
            "scale": [round(kx, 4), round(ky, 4)], **extra}


def sleeve_limbs(cfg, doll, view, W, H, sx, s):
    """Long sleeves in the front and back views: each sleeve (the sprite left of `seam` for the viewer-left
    one, mirrored for the other) is cut from the body and mapped from its shoulder s0 and cuff s1 onto the
    doll's arm (ARMS, nudged by `arm` [[dx0, dy0], [dx1, dy1]], outward positive), drawn under the body
    piece. Sprite coordinates are full resolution; the result is in game-sprite px (sx)."""
    sl = cfg["sleeve"]
    out = []
    for i, (d0, d1) in enumerate(ARMS[doll][view]):
        seam, s0, s1 = sl["seam"], sl["s0"], sl["s1"]
        if i == 1:
            m = lambda pts: [[W - x, y] for x, y in pts]
            seam, s0, s1 = m(seam), m([s0])[0], m([s1])[0]
            edge = W + 20
        else:
            edge = -20
        poly = [[edge, seam[0][1]]] + [list(p) for p in seam] + [[edge, seam[-1][1]]]
        nd = sl.get("arm", [[0, 0], [0, 0]])
        sgn = -1 if i == 0 else 1
        D0 = [d0[0] + sgn * nd[0][0], d0[1] + nd[0][1]]
        D1 = [d1[0] + sgn * nd[1][0], d1[1] + nd[1][1]]
        S = lambda pts: [[x * sx, y * sx] for x, y in pts]
        kx = cfg["k"] / sx * sl.get("kx", 1.0)
        out.append(limb(S(poly), S([s0])[0], S([s1])[0], D0, D1, kx, {"under": True}))
    return out


def mirror_extra(vx, M):
    out = {}
    for key, v in vx.items():
        if key in ("skin", "behind", "front", "armClip", "overRegion", "erase", "cutDoll"):
            out[key] = mirror_shapes(v, M)
        elif key == "patch":
            out[key] = [{**q, **({"from": [-q["from"][0], q["from"][1]]} if "from" in q else {}), "shape": mirror_shapes([q["shape"]], M)[0]} for q in v]
        elif key == "pieceExtra":
            continue  # sprite-space: given per view
        else:
            out[key] = v
    return out


def write_block(wear):
    lines = ["const WEAR={"]
    for iid, w in wear.items():
        lines.append(json.dumps(iid) + ":" + json.dumps(w, separators=(",", ":")) + ",")
    lines.append("};")
    block = "\n".join(lines)
    path = DIST / "catalog.js"
    src = path.read_text()
    a, b = "/* @generated wear (art/fit_wear.py) */\n", "\n/* @end wear */"
    i, j = src.index(a) + len(a), src.index(b)
    path.write_text(src[:i] + block + src[j:])


def premul_resize(im, size):
    a = np.array(im.convert("RGBA")).astype(np.float32)
    al = a[..., 3:4] / 255
    pm = np.concatenate([a[..., :3] * al, a[..., 3:4]], -1)
    chans = [Image.fromarray(pm[..., i]).resize(size, Image.LANCZOS) for i in range(4)]
    r = np.stack([np.array(c) for c in chans], -1)
    alpha = np.clip(r[..., 3], 0, 255)
    rgb = np.where(alpha[..., None] > .5, r[..., :3] * 255 / np.maximum(alpha[..., None], 1e-3), 0)
    return Image.fromarray(np.dstack([np.clip(rgb, 0, 255), alpha]).round().astype(np.uint8), "RGBA")


def recolor(im, opt):
    """Hue-shift the pixels of one hue band (e.g. the mannequin's skin seen through a crochet mesh) to
    `to` degrees, saturation times `sat`: what shows through the holes reads as a swimsuit."""
    a = np.array(im.convert("RGBA")).astype(np.float32) / 255
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    mx, mn = a[..., :3].max(-1), a[..., :3].min(-1)
    d = np.maximum(mx - mn, 1e-6)
    h = np.where(mx == r, ((g - b) / d) % 6, np.where(mx == g, (b - r) / d + 2, (r - g) / d + 4)) * 60
    s = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1e-6), 0)
    lo, hi = opt["hue"]
    inband = ((h - lo) % 360) <= ((hi - lo) % 360)
    w = np.clip((s - opt.get("minSat", .18)) / .08, 0, 1) * inband
    nh = np.full_like(h, opt["to"]) / 60
    ns = np.clip(s * opt.get("sat", 1.0), 0, 1)
    v = mx
    c = v * ns
    x = c * (1 - abs(nh % 2 - 1))
    z = np.zeros_like(c)
    i = nh.astype(int) % 6
    rgb = np.select([i[..., None] == j for j in range(6)],
                    [np.stack(t, -1) for t in ((c, x, z), (x, c, z), (z, c, x), (z, x, c), (x, z, c), (c, z, x))])
    rgb = rgb + (v - c)[..., None]
    out = a.copy()
    out[..., :3] = a[..., :3] * (1 - w[..., None]) + rgb * w[..., None]
    return Image.fromarray((out * 255).round().astype(np.uint8), "RGBA")


def slip_image(im, opt):
    """A plain lining in the garment's own outline (holes of the lace closed, `inset` px inside its edge,
    only from sprite row `from` down), softly shaded, for see-through garments."""
    from PIL import ImageFilter
    a = np.array(im.convert("RGBA"))[..., 3] > 60
    a = close(a, opt.get("close", 10))
    m = Image.fromarray((a * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(2 * opt.get("inset", 3) + 1))
    m = np.array(m).astype(np.float32)
    m[: int(opt.get("from", 0) * m.shape[0])] = 0
    soft = np.array(Image.fromarray(m.astype(np.uint8)).filter(ImageFilter.GaussianBlur(6))).astype(np.float32) / 255
    col = np.array([int(opt["color"][i:i + 2], 16) for i in (1, 3, 5)], np.float32)
    shade = (.8 + .2 * soft)[..., None]
    rgb = np.clip(col * shade, 0, 255)
    return Image.fromarray(np.dstack([rgb, m]).astype(np.uint8), "RGBA")


FORCE = "--force" in sys.argv


def prep(iid, im):
    c = CONFIG.get(iid) or SHOES[iid]
    return recolor(im, c["recolor"]) if c.get("recolor") else im


def ship(wear):
    OUTDIR.mkdir(parents=True, exist_ok=True)
    (OUTDIR / "thumbs").mkdir(exist_ok=True)
    keep = set()
    for iid, w in wear.items():
        conf = CONFIG.get(iid) or SHOES[iid]
        src = conf["src"]
        for view, parts in w["files"].items():
            for part, (Ws, Hs) in parts.items():
                if part == "slip":
                    name = f"{iid}-{view}-slip.webp"
                    keep.add(name)
                    path, _ = sprite_file(src, iid, view)
                    premul_resize(slip_image(Image.open(path), CONFIG[iid]["slip"]), (Ws, Hs)).save(
                        OUTDIR / name, "WEBP", quality=80, method=6)
                    continue
                path = SRCMAP.get((iid, view, part)) or sprite_file(src, iid, view, None if part == "main" else part)[0]
                name = f"{iid}-{view}" + ("" if part == "main" else "-" + part) + ".webp"
                keep.add(name)
                dst = OUTDIR / name
                if not FORCE and dst.exists() and dst.stat().st_mtime > path.stat().st_mtime and Image.open(dst).size == (Ws, Hs):
                    continue  # up to date (--force redoes it, e.g. after a recolour changed)
                premul_resize(prep(iid, Image.open(path)), (Ws, Hs)).save(OUTDIR / name, "WEBP", quality=86, method=6)
                keep.add(name)
        # card picture: the whole front sprite, fitted into 160 px
        path, _ = sprite_file("p" if iid in SHOES else src, iid, "front")
        im = prep(iid, Image.open(path))
        f = 160 / max(im.size)
        premul_resize(im, (max(1, round(im.width * f)), max(1, round(im.height * f)))).save(
            OUTDIR / "thumbs" / f"{iid}.webp", "WEBP", quality=88, method=6)
    for p in OUTDIR.glob("*.webp"):
        if p.name not in keep:
            p.unlink()


# ------------------------------------------------------------------ shoes
# Where the bare feet are (doll-local, measured on the base pictures): floor = lowest foot pixel; front and
# back: the centre of each foot (viewer-left, viewer-right); side (left view, facing viewer-left): the toe
# tip and heel x. The right view mirrors the left one (MIRROR).
FEET = {"adult": {"floor": 866, "front": (137.5, 258.5), "back": (141, 254.5), "toe": 5, "heel": 134},
        "little": {"floor": 856, "front": (135.5, 265.5), "back": (134, 267), "toe": 14, "heel": 157}}
SRCMAP = {}  # (id, view, part) -> full-resolution source file, for shipping

# id: src, k (doll px per sheet px, one drawing scale for all views), per view nudges dx/dy (doll px,
# viewer-left shoe; the other is mirrored), and the fit extras merged into SHOE_FIT-style fields
# (foot bed, trim, collar, keep / open / over polygons). `open`: the round 2 under/over layers.
SHOES = {
    "jelly-sandals": dict(src="r", k=.265),
    "flower-flip-flops": dict(src="r", k=.265, trimDy=64),  # no heel strap: the whole heel shows over the sole
    "wedge-sandals": dict(src="r", k=.265, lift=14),
    "platform-boots": dict(src="p", k=.31),
    "fuzzy-slippers": dict(src="p", k=.265),
    "ribbon-ballet-flats": dict(src="p", k=.265),
    "toddler-sandals": dict(src="r", k=.265, bedDy=11, sx=.94, lift=11),
    "jelly-shoes": dict(src="r", k=.265, bedDy=11, sx=.94, lift=11),
    "bunny-slippers": dict(src="p", k=.30, left=dict(dx=6), right=dict(dx=6)),  # heel back over hers
    "light-up-sneakers": dict(src="p", k=.295),
    "cowboy-boots": dict(src="p", k=.30),
    "ballet-slippers": dict(src="p", k=.295),
}


def alpha_box(path):
    a = load_rgba(path)[..., 3] > 60
    ys, xs = np.nonzero(a)
    return int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1, a.shape[1], a.shape[0]


def shoe_parts(iid, c, view):
    """[(part name, file, sheet top-left)] of the sprites for this view: open shoes under + over
    (per foot in front/back), closed shoes the pair parts or the side sprite."""
    if c["src"] == "r":
        e = MAN["r"][iid]["views"][view]
        out = []
        for layer in ("under", "over"):
            le = e[layer]
            bx, by = le["source"]["box"][:2]
            if view in ("front", "back"):
                for side in ("left", "right"):
                    p = le["parts"][side]
                    out.append((f"{layer}-{side}", R2 / p["file"], (bx + p["offset"][0], by + p["offset"][1])))
            else:
                out.append((layer, R2 / le["file"], (bx, by)))
        return out
    e = MAN["p"][iid]["views"][view]
    if view in ("front", "back"):
        return [(side, P2 / e["parts"][side]["file"], tuple(e["parts"][side]["offset"])) for side in ("left", "right")]
    return [("main", P2 / e["file"], (0, 0))]


FOOT_TOP = {"adult": {"front": 800, "back": 800, "side": 780}, "little": {"front": 790, "back": 790, "side": 770}}


def foot_bed(doll, view, fit, P, k, c):
    """The bare foot set on the open shoe's footbed (portrait.js fitFeet). Side views: the bed line is the
    top edge of the under layer (the insole as drawn), sampled every 6 doll px, `bedDy` below it; front and
    back: a level bed `lift` px above the floor (the sole's thickness where the toes rest)."""
    F = FEET[doll]
    if view == "front":
        # the toes rest on the sole's front edge, above its rim (`lift` px over the floor)
        y = F["floor"] - c.get("lift", 7)
        return {"top": FOOT_TOP[doll][view], "bed": [[0, y], [400, y]]}
    if view == "back":
        # from behind the heel sits on the heel end of the footbed: as high over the floor as the side view's
        # bed is under the heel (measured there, `backDy` lower: the insole is seen from above), each foot
        y = round(F["floor"] - c["_heelLift"] + c.get("backDy", 3), 1)
        top = min(FOOT_TOP[doll][view], round(y - 90))
        return {"top": top, "bed": [[0, y], [400, y]]}
    f = fit["near"]
    a = load_rgba(P["under"][0])[..., 3] > 128
    H, W = a.shape
    pts = []
    x = f["x"]
    while x <= f["x"] + W * k:
        col = int((x - f["x"]) / k)
        if 0 <= col < W:
            ys = np.nonzero(a[:, col])[0]
            if len(ys):
                pts.append([round(x, 1), round(f["y"] + ys[0] * k + c.get("bedDy", 1.5), 1)])
        x += 6
    heel = F["heel"] if view == "left" else MIRROR[doll] - F["heel"]
    if view == "left":  # how high the heel stands: the bed over the back of the heel (not the cup's rim)
        hb = [y for x, y in pts if F["heel"] - 40 <= x <= F["heel"] - 12]
        c["_heelLift"] = round(F["floor"] - float(np.median(hb)), 1)
    return {"top": FOOT_TOP[doll]["side"], "bed": pts, "ramp": 40, "cx": heel, "sx": c.get("sx", 1.0)}


def build_shoe(iid, c, doll):
    F = FEET[doll]
    k = c["k"]
    files, fits = {}, {}
    for view in VIEWS:
        parts = shoe_parts(iid, c, view)
        files[view] = {}
        for name, path, _ in parts:
            w, h = Image.open(path).size
            files[view][name] = [max(1, round(w * min(1.0, k))), max(1, round(h * min(1.0, k)))]
            SRCMAP[(iid, view, name)] = path
        vc = {**c.get("all", {}), **c.get(view, {})}
        dx, dy = vc.get("dx", 0), vc.get("dy", 0)
        P = {n: (p, o) for n, p, o in parts}

        def rect(name, anchor_x, side_sign=1):
            """placement {x,y,w} of a sprite: its sole's bottom on the floor (+dy), x so the sprite's
            alpha box anchor (centre for front/back, toe tip for sides) lands on anchor_x (+dx)"""
            path, _ = P[name]
            x0, y0, x1, y1, W, H = alpha_box(path)
            ref = (x0 + x1) / 2 if view in ("front", "back") else (x0 if side_sign > 0 else x1)
            return {"x": round(anchor_x - ref * k + dx * side_sign, 1), "y": round(F["floor"] - y1 * k + dy, 1), "w": round(W * k, 1)}

        def over_of(base, under_name, over_name):
            (_, uo), (_, oo) = P[under_name], P[over_name]
            return {"part": over_name, "x": round(base["x"] + (oo[0] - uo[0]) * k, 1), "y": round(base["y"] + (oo[1] - uo[1]) * k, 1),
                    "w": round(Image.open(P[over_name][0]).size[0] * k, 1)}

        fit = {}
        if view in ("front", "back"):
            for i, side in enumerate(("left", "right")):
                sgn = 1 if i == 0 else -1
                ax = F[view][i]
                if c["src"] == "r":
                    f = rect(f"under-{side}", ax, sgn)
                    f["part"] = f"under-{side}"
                    f["over"] = over_of(f, f"under-{side}", f"over-{side}")
                else:
                    f = rect(side, ax, sgn)
                    f["part"] = side
                fit[side] = f
        else:
            sgn = 1 if view == "left" else -1
            toe = F["toe"] if view == "left" else MIRROR[doll] - F["toe"]
            if c["src"] == "r":
                f = rect("under", toe, sgn)
                f["part"] = "under"
                f["over"] = over_of(f, "under", "over")
            else:
                f = rect("main", toe, sgn)
                f["part"] = "main"
            fit["near"] = f
        for key, v in vc.items():
            if key in ("dx", "dy"):
                continue
            if key in ("left", "right", "near") and isinstance(v, dict):
                fit[key].update(v)
            else:
                fit[key] = v
        if c["src"] == "r" and "foot" not in vc:
            fit["foot"] = foot_bed(doll, view, fit, P, k, c)
        if c["src"] == "r" and view in ("left", "right") and "trim" not in vc:
            # from the side the foot is kept inside the shoe's filled outline (portrait.js shoeLayers) from
            # just under the ankle strap down
            fit["trim"] = FOOT_TOP[doll]["side"] + c.get("trimDy", 36)
        if view == "right":  # extras given for the left view, mirrored
            lv = {**c.get("all", {}), **c.get("left", {})}
            if "foot" in lv and "foot" not in c.get("right", {}):
                ft = dict(lv["foot"])
                ft["bed"] = [[MIRROR[doll] - x, y] for x, y in lv["foot"]["bed"]][::-1]
                if "cx" in ft:
                    ft["cx"] = MIRROR[doll] - ft["cx"]
                fit["foot"] = ft
            for key in ("trim", "collar"):
                if key in lv and key not in c.get("right", {}):
                    fit[key] = lv[key]
            if "near" in lv and "near" not in c.get("right", {}):
                fl = lambda polys: [[[1 - u, v] for u, v in p] for p in polys]
                fit["near"].update({kk: fl(vv) for kk, vv in lv["near"].items() if kk in ("keep", "open", "over")})
        fits[view] = fit
    return {"cat": MAN[c["src"]][iid]["category"], "doll": doll, "s": round(min(1.0, k), 4), "files": files, "fit": fits}


def main(argv):
    wear = {}  # outfits: dressed-doll art only (art/build_worn.py); build() is no longer run
    for iid, c in SHOES.items():
        cat = MAN[c["src"]][iid]["category"]
        wear[iid] = build_shoe(iid, c, cat.split("-")[1])
    write_block(wear)
    if "--ship" in argv:
        ship(wear)
    print("wrote", len(wear), "items", file=sys.stderr)


if __name__ == "__main__":
    main(sys.argv[1:])
