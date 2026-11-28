"""Garment colour samples of the shipped worn pictures, for test/worn.test.mjs (colourways must move them).

    python3 -I art/worn_samples.py

For every outfit in dist/worn-data.js and the front and left views: 160 garment pixels (the shipped mask,
opaque in the worn picture), picked with a fixed seed, as hex. Written to test/fixtures/worn-garment.json.
Run it again after shipping new worn art (build_worn.py --ship)."""
import json
import re
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"
OUT = ROOT / "test" / "fixtures" / "worn-garment.json"
N = 160


def main():
    data = (DIST / "worn-data.js").read_text()
    out = {}
    for doll in ("adult", "little"):
        block = data.split(f"\n{doll}:{{", 1)[1].split("\nlittle:{", 1)[0]
        out[doll] = {}
        for m in re.finditer(r"'([a-z-]+)':\{front:\{src:'([^']+)',mask:'([^']+)'.*?left:\{src:'([^']+)',mask:'([^']+)'", block):
            o = m.group(1)
            if o in out[doll]:
                break
            out[doll][o] = {}
            for view, src, mask in (("front", m.group(2), m.group(3)), ("left", m.group(4), m.group(5))):
                mk = Image.open(DIST / mask).convert("RGBA")
                w = np.asarray(Image.open(DIST / src).convert("RGBA").resize(mk.size, Image.BILINEAR))
                sel = (np.asarray(mk)[..., 3] > 127) & (w[..., 3] > 250)
                px = w[..., :3][sel]
                idx = np.random.default_rng(7).choice(len(px), size=min(N, len(px)), replace=False)
                out[doll][o][view] = "".join("%02x%02x%02x" % tuple(px[i]) for i in sorted(idx.tolist()))
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(out, indent=0, sort_keys=True) + "\n")
    print(OUT, OUT.stat().st_size, {d: len(v) for d, v in out.items()})


if __name__ == "__main__":
    main()
