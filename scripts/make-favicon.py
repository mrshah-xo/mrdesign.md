#!/usr/bin/env python3
# ============================================================
# Regenerates the MrDesign.md favicon set from the brand mark.
#
# The mark is the lowercase script "mr" rendered in Sacramento -
# the same identity font the header wordmark and the landing
# headline use (src/app/layout.tsx loads it via next/font).
# This script draws it white-on-black at 1024px and downsamples
# to every shipped tab/Apple icon:
#
#   src/app/icon.png        32x32 (Next App Router file convention)
#   src/app/icon.ico        16 + 32 + 48
#   src/app/apple-icon.png  180x180 (solid RGB, iOS home screen)
#   public/favicon.ico      16 + 32 + 48 (legacy /favicon.ico hits)
#
# Run from the repo root:  python3 scripts/make-favicon.py
#
# Font provenance: scripts/assets/Sacramento.ttf, Google Fonts,
# SIL Open Font License 1.1 (redistribution permitted).
# ============================================================

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

REPO = Path(__file__).resolve().parent.parent
FONT = REPO / "scripts" / "assets" / "Sacramento.ttf"
MASTER = 1024
# The mark spans ~72% of the canvas width, matching the uploaded
# reference art (script glyphs are wide: bbox aspect is ~3:1).
FILL = 0.72
INK = (0, 0, 0)  # pure black, same ground as the reference mark
FOREGROUND = (255, 255, 255)


def build_master() -> Image.Image:
    canvas = Image.new("RGB", (MASTER, MASTER), INK)
    # Oversized transparent layer first, then crop to the ink's true
    # bounding box so the mark is centered optically, not by baseline.
    probe = ImageFont.truetype(str(FONT), 220)
    probe_layer = Image.new("RGBA", (220 * 6, 220 * 4), (0, 0, 0, 0))
    probe_draw = ImageDraw.Draw(probe_layer)
    probe_draw.text((50, 50), "mr", font=probe, fill=FOREGROUND + (255,))
    l, t, r, b = probe_layer.getbbox()
    glyph_w, glyph_h = r - l, b - t

    size = int(MASTER * FILL / (glyph_w / 220))
    layer = Image.new("RGBA", (MASTER, MASTER), (0, 0, 0, 0))
    draw = ImageDraw.Draw(layer)
    font = ImageFont.truetype(str(FONT), size)
    draw.text((50, 50), "mr", font=font, fill=FOREGROUND + (255,))
    l, t, r, b = layer.getbbox()
    glyph = layer.crop((l, t, r, b))
    canvas.paste(
        glyph,
        ((MASTER - glyph.width) // 2, (MASTER - glyph.height) // 2),
        glyph,
    )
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
