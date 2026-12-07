#!/usr/bin/env python3
# ============================================================
# Regenerates the MrDesign.md favicon set from the official mark.
#
# The source of truth is scripts/assets/mr-mark.png - the exact
# "mr" logo art supplied by the owner (white monoline script on
# pure black, 42x42 with the ink at ~90% width). Since the
# "circular favicon" request the icon canvas is a black DISC on
# transparent corners - the tab renders a round badge instead of
# a square tile. The script lifts the ink out of the owner's
# square, scales it to the largest size that still fits inside
# the disc, centers it and downsamples to every shipped
# tab/Apple icon:
#
#   src/app/icon.png        32x32 (Next App Router file convention)
#   src/app/icon.ico        16 + 32 + 48
#   src/app/apple-icon.png  180x180 (opaque RGB, iOS home screen)
#   public/favicon.ico      16 + 32 + 48 (legacy /favicon.ico hits)
#
# Sizing is measured, not guessed: a reference pass finds the
# farthest ink pixel from the canvas center, and the final scale
# is solved so that pixel sits RIM_MARGIN inside the disc edge.
# For the wide ~2.7:1 mark the rim (not the canvas) is the
# binding constraint, so the ink shrinks a little vs the old
# square tile - the price of the round silhouette.
#
# Edge quality: a 42px source upscaled ~24x goes soft, so the ink
# passes through a smoothstep luminance curve (g -> g^2(3-2g))
# which tightens the antialiased edge profile without moving any
# geometry - the mark keeps the owner's exact strokes. The disc
# itself is drawn at 4x and downsampled for a clean rim at 16px.
#
# Run from the repo root:  python3 scripts/make-favicon.py
# ============================================================

from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

REPO = Path(__file__).resolve().parent.parent
MARK = REPO / "scripts" / "assets" / "mr-mark.png"
MASTER = 1024
# Fraction of the canvas kept ink-free inside the disc rim, so the
# white strokes never touch the round edge (where they would bleed
# into a light tab bar and break the circle silhouette).
RIM_MARGIN = 0.04
INK_THRESHOLD = 60
FIT_THRESHOLD = 115  # luminance counted as ink during the rim fit
INK_PAD = 1  # px of source black kept around the ink bbox


def build_master() -> Image.Image:
    src = Image.open(MARK).convert("L")
    ink_box = src.point(lambda p: 255 if p > INK_THRESHOLD else 0).getbbox()
    left = max(0, ink_box[0] - INK_PAD)
    top = max(0, ink_box[1] - INK_PAD)
    right = min(src.width, ink_box[2] + INK_PAD)
    bottom = min(src.height, ink_box[3] + INK_PAD)
    ink = src.crop((left, top, right, bottom))

    # --- rim fit: solve the ink width from the actual pixel geometry ---
    # Reference pass at 80% width, then scale so the farthest ink pixel
    # lands RIM_MARGIN inside the rim (distances scale linearly).
    w_ref = round(MASTER * 0.80)
    h_ref = round(ink.height * w_ref / ink.width)
    ref = ink.resize((w_ref, h_ref), Image.LANCZOS)
    arr = np.asarray(ref, float) / 255.0
    ys, xs = np.nonzero(arr > FIT_THRESHOLD / 255.0)
    cx, cy = (w_ref - 1) / 2, (h_ref - 1) / 2
    r_max = float(np.sqrt((xs - cx) ** 2 + (ys - cy) ** 2).max())
    rim = MASTER / 2 * (1 - RIM_MARGIN)
    scale = rim / r_max
    ink_w = max(64, min(round(w_ref * scale), round(MASTER * 0.95)))
    ink_h = round(ink.height * ink_w / ink.width)

    # Exact-pixel upscale to the solved size, then tighten edges.
    ink = ink.resize((ink_w, ink_h), Image.LANCZOS)
    g = np.asarray(ink, float) / 255.0
    ink = Image.fromarray((g * g * (3 - 2 * g) * 255).astype("uint8"))

    # --- circular canvas: black disc, antialiased rim, transparent corners ---
    ss = 4
    mask = Image.new("L", (MASTER * ss, MASTER * ss), 0)
    ImageDraw.Draw(mask).ellipse((0, 0, MASTER * ss - 1, MASTER * ss - 1), fill=255)
    disc = mask.resize((MASTER, MASTER), Image.LANCZOS)

    master = Image.new("RGBA", (MASTER, MASTER), (0, 0, 0, 0))
    master.paste(Image.new("RGB", (MASTER, MASTER), (0, 0, 0)), (0, 0), disc)

    # Ink as white-with-alpha over the black disc - same pixels the
    # owner's white-on-black art carries, minus a hard rectangle edge.
    white = Image.new("RGBA", ink.size, (255, 255, 255, 0))
    white.putalpha(ink)
    master.alpha_composite(white, ((MASTER - ink_w) // 2, (MASTER - ink_h) // 2))
    return master


def main() -> None:
    master = build_master()

    # Next.js 16 decodes file-convention icons itself and REJECTS ICO
    # entries whose embedded PNG is not RGBA ("Format error decoding
    # Ico: The PNG is not in RGBA format!"), so the tab icons ship RGBA
    # (transparent corners ride along fine). The apple icon is
    # composited over black and saved opaque - iOS masks its own
    # rounded silhouette and renders transparency as black anyway.
    icon_png = master.resize((32, 32), Image.LANCZOS)
    icon_png.save(REPO / "src" / "app" / "icon.png")

    apple = Image.new("RGB", (180, 180), (0, 0, 0))
    apple_small = master.resize((180, 180), Image.LANCZOS)
    apple.paste(apple_small, (0, 0), apple_small)
    apple.save(REPO / "src" / "app" / "apple-icon.png")

    ico_sizes = [(16, 16), (32, 32), (48, 48)]
    master.save(REPO / "src" / "app" / "icon.ico", format="ICO", sizes=ico_sizes)
    master.save(REPO / "public" / "favicon.ico", format="ICO", sizes=ico_sizes)

    print("favicon set written: icon.png(32) icon.ico(16/32/48) apple-icon.png(180) favicon.ico(16/32/48)")


if __name__ == "__main__":
    main()
