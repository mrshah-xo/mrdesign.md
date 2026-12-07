#!/usr/bin/env python3
# ============================================================
# Regenerates the MrDesign.md favicon set from the official mark.
#
# The source of truth is scripts/assets/mr-mark.png - the exact
# "mr" logo art supplied by the owner (white monoline script on
# pure black, 42x42 with the ink at ~90% width). The script lifts
# the ink out of that square, scales it to fill ~96% of the icon
# canvas (as large as the wide ~2.7:1 mark can sit on a square
# without distortion), centers it and downsamples to every
# shipped tab/Apple icon:
#
#   src/app/icon.png        32x32 (Next App Router file convention)
#   src/app/icon.ico        16 + 32 + 48
#   src/app/apple-icon.png  180x180 (solid RGB, iOS home screen)
#   public/favicon.ico      16 + 32 + 48 (legacy /favicon.ico hits)
#
# Edge quality: a 42px source upscaled 24x goes soft, so the master
# passes through a smoothstep luminance curve (g -> g^2(3-2g)) which
# tightens the antialiased edge profile without moving any geometry -
# the mark keeps the owner's exact strokes.
#
# Run from the repo root:  python3 scripts/make-favicon.py
# ============================================================

from pathlib import Path

import numpy as np
from PIL import Image

REPO = Path(__file__).resolve().parent.parent
MARK = REPO / "scripts" / "assets" / "mr-mark.png"
MASTER = 1024
# Ink fills 96% of the canvas width - the maximum a ~2.7:1 wide mark
# can occupy on a square icon while keeping hairline breathing room
# at 16px. (The owner's own framing carried ~4.8% side margins.)
FILL = 0.96
INK_THRESHOLD = 60
INK_PAD = 1  # px of source black kept around the ink bbox


def build_master() -> Image.Image:
    src = Image.open(MARK).convert("L")
    ink_box = src.point(lambda p: 255 if p > INK_THRESHOLD else 0).getbbox()
    left = max(0, ink_box[0] - INK_PAD)
    top = max(0, ink_box[1] - INK_PAD)
    right = min(src.width, ink_box[2] + INK_PAD)
    bottom = min(src.height, ink_box[3] + INK_PAD)
    ink = src.crop((left, top, right, bottom))

    # Exact-pixel upscale to the fill width, then tighten edges.
    ink_w = round(MASTER * FILL)
    ink_h = round(ink.height * ink_w / ink.width)
    ink = ink.resize((ink_w, ink_h), Image.LANCZOS)
    a = np.asarray(ink, float) / 255.0
    ink = Image.fromarray((a * a * (3 - 2 * a) * 255).astype("uint8"))

    canvas = Image.new("RGB", (MASTER, MASTER), (0, 0, 0))  # pure black ground
    canvas.paste(ink, ((MASTER - ink_w) // 2, (MASTER - ink_h) // 2))
    return canvas


def main() -> None:
    master = build_master()

    # Next.js 16 decodes file-convention icons itself and REJECTS ICO
    # entries whose embedded PNG is not RGBA ("Format error decoding
    # Ico: The PNG is not in RGBA format!"), so the tab icons ship RGBA.
    # The apple icon stays plain RGB - that format served fine before.
    master_rgba = master.convert("RGBA")

    icon_png = master.resize((32, 32), Image.LANCZOS).convert("RGBA")
    icon_png.save(REPO / "src" / "app" / "icon.png")

    apple = master.resize((180, 180), Image.LANCZOS).convert("RGB")
    apple.save(REPO / "src" / "app" / "apple-icon.png")

    ico_sizes = [(16, 16), (32, 32), (48, 48)]
    master_rgba.save(REPO / "src" / "app" / "icon.ico", format="ICO", sizes=ico_sizes)
    master_rgba.save(REPO / "public" / "favicon.ico", format="ICO", sizes=ico_sizes)

    print("favicon set written: icon.png(32) icon.ico(16/32/48) apple-icon.png(180) favicon.ico(16/32/48)")


if __name__ == "__main__":
    main()
